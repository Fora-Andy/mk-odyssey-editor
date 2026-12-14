/**
 * 通用分层 PSD 构造：敌人 / 卡牌与召唤板块共用同一套「逐图层光栅化 + alpha 裁剪 + 组树」。
 *
 * 输入是一组 **draw-ops**（数组顺序 = Canvas 从底到顶），每个 op 自报：
 *  - PSD 图层名 / 组名；
 *  - 页面上的绘制范围 `box`（用于只光栅化/扫描这一块，批量导出时避免整页逐像素扫）；
 *  - 自己的 `draw(ctx)`。
 *
 * 规则：
 *  - PSD `children` 是图层记录顺序（从底到顶），最后一项在 Photoshop 面板最上面；
 *    这里直接沿用 ops 顺序，模板层追加在最后，报告 / 测试再反成面板顺序。
 *  - 六边形 / 圆形等裁切由调用方的 draw 烘进 alpha，不使用 Photoshop 剪贴蒙版。
 *  - 每个组必须连续出现；不允许同名组在中间被其他图层打断。
 */

import type { Layer, LayerTextData, Psd } from 'ag-psd';
import { localizeLayerLabel } from './layer-labels';

export const PSD_MIME = 'image/vnd.adobe.photoshop';
export const PSD_DPI = 300;

export interface PsdWriterModule {
  writePsdUint8Array(psd: Psd, options?: { noBackground?: boolean; generateThumbnail?: boolean; invalidateTextLayers?: boolean }): Uint8Array;
}

export interface DrawBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * 可编辑文字层规格（页面像素坐标，字体大小/行高也是像素）。
 *
 * 文字层的栅格缓存仍由 `DrawOp.draw` 画出来（保证初次打开看到的就是当前版面），
 * 同时把同一段文字写成 Photoshop TySh 文本，用户可以在 PS 里直接改字、换字号/字体。
 */
export interface PsdTextSpec {
  /** 文字内容；显式换行用 \n（我们已经在 Canvas 侧算好断行，PS 不再自动重排） */
  content: string;
  /** Photoshop 字体名；缺字体时由 PS 自己替换 */
  fontName: string;
  /** 像素字号（PS 文本层的 FontSize 数值与像素 1:1，不做 pt 换算） */
  fontSize: number;
  /** 像素行高 */
  lineHeight: number;
  /** #rrggbb / rgb() / rgba()，alpha 会被丢弃 */
  color: string;
  align: 'left' | 'center' | 'right';
  /** 文本锚点（第一行基线）；页面像素坐标 */
  anchorX: number;
  anchorY: number;
  fauxBold?: boolean;
  tracking?: number;
}

export interface DrawOp {
  /** 稳定 key（报告 / 测试用） */
  key: string;
  /** PSD 图层名 */
  name: string;
  /** PSD 根组名；不填 = 直接放根 */
  group?: string;
  /** 页面坐标系里的绘制/扫描范围；不填 = 整页。留足阴影/发光余量。 */
  box?: DrawBox;
  /** 混合模式，默认 normal */
  blendMode?: 'normal' | 'multiply';
  /** 图层必须存在（全透明视为错误）；默认 false（空图层跳过） */
  required?: boolean;
  /** 可编辑文字规格；有它时同时生成一个隐藏的栅格备份层 */
  text?: PsdTextSpec;
  draw(ctx: CanvasRenderingContext2D): void;
}

export interface TemplateLayerInput {
  /** 图层名，例如 `00 模板原图` */
  name: string;
  /** 整页模板原图（尺寸必须等于 PSD 页面） */
  image: { width: number; height: number };
  blendMode?: 'normal' | 'multiply';
}

export interface PsdEntry {
  group?: string;
  name: string;
  key: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  blendMode: 'normal' | 'multiply';
  hidden?: boolean;
  /** true = Photoshop 可编辑文本层 */
  text?: boolean;
  /** true = 文字层的隐藏栅格备份 */
  backup?: boolean;
}

export interface BuiltPsd {
  psd: Psd;
  /** Photoshop 面板从上到下（模板层第一） */
  entries: PsdEntry[];
  /** Photoshop 面板从上到下的根组名（不含模板层） */
  groups: string[];
  /** 含模板层正片叠底的整页合成图 */
  composite: any;
}

interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

type CreateCanvas = (w: number, h: number) => any;

function alphaBounds(data: Uint8ClampedArray, width: number, height: number): Bounds | undefined {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  if (right < left || bottom < top) return undefined;
  return { left, top, right, bottom, width: right - left + 1, height: bottom - top + 1 };
}

function clampBox(box: DrawBox | undefined, width: number, height: number): DrawBox {
  if (!box) return { x: 0, y: 0, width, height };
  const x = Math.max(0, Math.floor(box.x));
  const y = Math.max(0, Math.floor(box.y));
  const right = Math.min(width, Math.ceil(box.x + box.width));
  const bottom = Math.min(height, Math.ceil(box.y + box.height));
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

/** 只光栅化 op 的 box 区域，再裁到实际 alpha 边界 */
function rasterizeOp(
  op: DrawOp,
  width: number,
  height: number,
  createCanvas: CreateCanvas,
): { canvas: any; left: number; top: number; width: number; height: number } | undefined {
  const box = clampBox(op.box, width, height);
  if (box.width < 1 || box.height < 1) {
    if (op.required) throw new Error(`PSD 导出中止：图层「${op.name}」绘制范围为空`);
    return undefined;
  }
  const canvas = createCanvas(box.width, box.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, box.width, box.height);
  ctx.translate(-box.x, -box.y);
  op.draw(ctx);
  const imageData = ctx.getImageData(0, 0, box.width, box.height);
  const bounds = alphaBounds(imageData.data, box.width, box.height);
  if (!bounds) {
    if (op.required) throw new Error(`PSD 导出中止：图层「${op.name}」没有可见像素`);
    return undefined;
  }
  const cropped = createCanvas(bounds.width, bounds.height);
  cropped.getContext('2d').putImageData(imageData, -bounds.left, -bounds.top);
  return { canvas: cropped, left: box.x + bounds.left, top: box.y + bounds.top, width: bounds.width, height: bounds.height };
}

function buildThumbnail(composite: any, width: number, height: number, createCanvas: CreateCanvas): any {
  const max = 160;
  const scale = Math.min(max / width, max / height);
  const w = Math.max(1, Math.round(width * scale));
  const h = Math.max(1, Math.round(height * scale));
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(composite, 0, 0, width, height, 0, 0, w, h);
  return canvas;
}

function parseTextColor(color: string): { r: number; g: number; b: number } {
  const value = color.trim();
  const hex = value.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    const raw = hex[1].length === 3 ? hex[1].split('').map((c) => c + c).join('') : hex[1];
    return {
      r: parseInt(raw.slice(0, 2), 16),
      g: parseInt(raw.slice(2, 4), 16),
      b: parseInt(raw.slice(4, 6), 16),
    };
  }
  const rgb = value.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
  if (rgb) {
    return { r: Math.round(Number(rgb[1])), g: Math.round(Number(rgb[2])), b: Math.round(Number(rgb[3])) };
  }
  return { r: 0, g: 0, b: 0 };
}

function textLayerFromOp(op: DrawOp, raster: { canvas: any; left: number; top: number; width: number; height: number }): Layer {
  const spec = op.text!;
  const anchorX = spec.anchorX;
  const anchorY = spec.anchorY;
  const left = raster.left - anchorX;
  const top = raster.top - anchorY;
  const right = left + raster.width;
  const bottom = top + raster.height;
  const units = (value: number) => ({ value, units: 'Pixels' as const });
  const cjkFont = /STSong|SimHei|Source Han|SimSun|YaHei/i.test(spec.fontName);
  const textData: LayerTextData = {
    text: spec.content.replace(/\r?\n/g, '\r'),
    transform: [1, 0, 0, 1, anchorX, anchorY],
    left: 0,
    top: 0,
    right: 0,
    bottom: 0,
    index: 0,
    gridding: 'none',
    antiAlias: 'crisp',
    orientation: 'horizontal',
    warp: { style: 'none', value: 0, perspective: 0, perspectiveOther: 0, rotate: 'horizontal' },
    bounds: { left: units(left), top: units(top), right: units(right), bottom: units(bottom) },
    boundingBox: { left: units(left), top: units(top), right: units(right), bottom: units(bottom) },
    useFractionalGlyphWidths: true,
    superscriptSize: 0.583,
    superscriptPosition: 0.333,
    subscriptSize: 0.583,
    subscriptPosition: 0.333,
    smallCapSize: 0.7,
    shapeType: 'point',
    pointBase: [0, 0],
    paragraphStyle: {
      justification: spec.align,
      autoLeading: 0,
      everyLineComposer: false,
    },
    style: {
      font: { name: spec.fontName, script: cjkFont ? 3 : 0, type: 1, synthetic: 0 },
      fontSize: spec.fontSize,
      fauxBold: !!spec.fauxBold,
      fauxItalic: false,
      autoLeading: false,
      leading: spec.lineHeight,
      horizontalScale: 1,
      verticalScale: 1,
      tracking: spec.tracking ?? 0,
      autoKerning: true,
      kerning: 0,
      baselineShift: 0,
      fontCaps: 0,
      fontBaseline: 0,
      underline: false,
      strikethrough: false,
      ligatures: true,
      fillColor: parseTextColor(spec.color),
      strokeColor: parseTextColor(spec.color),
    },
    // Photoshop 自带点文本会带一个 textPath 占位；ag-psd 读 PSD 时也有这个字段。
    textPath: {
      data: {
        frameMatrix: [1, 0, 0, 1, 0, 0],
        textRange: [-1, -1],
        pathData: { reversed: false, spacing: -1 },
      },
    },
  };
  return {
    name: localizeLayerLabel(op.name),
    left: raster.left,
    top: raster.top,
    right: raster.left + raster.width,
    bottom: raster.top + raster.height,
    opacity: 1,
    blendMode: op.blendMode ?? 'normal',
    hidden: false,
    canvas: raster.canvas as unknown as HTMLCanvasElement,
    text: textData,
  };
}

export interface BuildPsdInput {
  width: number;
  height: number;
  /** Canvas 从底到顶 */
  ops: DrawOp[];
  template: TemplateLayerInput;
  /** 不含模板层的整页合成图 */
  composite: any;
  createCanvas: CreateCanvas;
}

export function buildPsdFromOps(input: BuildPsdInput): BuiltPsd {
  const { width, height, ops, template, composite, createCanvas } = input;
  if (template.image.width !== width || template.image.height !== height) {
    throw new Error(
      `PSD 导出中止：模板原图尺寸应为 ${width}×${height}，实际 ${template.image.width}×${template.image.height}`,
    );
  }

  // 模板层：整页绘制后按实际 alpha 裁剪（敌人的白底模板会保留整页，卡牌的线稿只保留有内容的区域）
  const templateCanvas = createCanvas(width, height);
  const tctx = templateCanvas.getContext('2d') as CanvasRenderingContext2D;
  tctx.clearRect(0, 0, width, height);
  tctx.drawImage(template.image as never, 0, 0, width, height);
  const templateImage = tctx.getImageData(0, 0, width, height);
  const templateBounds = alphaBounds(templateImage.data, width, height);
  if (!templateBounds) throw new Error(`PSD 导出中止：模板原图「${template.name}」没有可见像素`);
  const templateCropped = createCanvas(templateBounds.width, templateBounds.height);
  templateCropped.getContext('2d').putImageData(templateImage, -templateBounds.left, -templateBounds.top);

  const templateLayer: Layer = {
    name: template.name,
    left: templateBounds.left,
    top: templateBounds.top,
    right: templateBounds.right + 1,
    bottom: templateBounds.bottom + 1,
    opacity: 1,
    blendMode: template.blendMode ?? 'normal',
    hidden: false,
    canvas: templateCropped as unknown as HTMLCanvasElement,
  };

  const children: Layer[] = [];
  const storageEntries: PsdEntry[] = [];
  const groupNames: string[] = [];
  const closedGroups = new Set<string>();
  let currentGroup: string | undefined;
  let currentGroupLayer: Layer | undefined;

  const flushGroup = () => {
    if (currentGroupLayer) {
      children.push(currentGroupLayer);
      groupNames.push(currentGroupLayer.name as string);
      closedGroups.add(currentGroupLayer.name as string);
      currentGroupLayer = undefined;
      currentGroup = undefined;
    }
  };

  for (const op of ops) {
    const raster = rasterizeOp(op, width, height, createCanvas);
    if (!raster) continue;

    const addLayer = (layer: Layer, entry: PsdEntry) => {
      if (op.group) {
        if (currentGroup && currentGroup !== op.group) flushGroup();
        if (!currentGroup) {
          if (closedGroups.has(op.group)) {
            throw new Error(`PSD 导出中止：组「${op.group}」的图层不连续，无法保持遮挡顺序`);
          }
          currentGroup = op.group;
          currentGroupLayer = {
            name: localizeLayerLabel(op.group ?? ''),
            children: [],
            opened: true,
            blendMode: 'pass through',
            opacity: 1,
          };
        }
        currentGroupLayer!.children!.push(layer);
      } else {
        flushGroup();
        children.push(layer);
      }
      storageEntries.push(entry);
    };

    const geometry: Omit<PsdEntry, 'name' | 'key'> = {
      group: op.group,
      left: raster.left,
      top: raster.top,
      right: raster.left + raster.width,
      bottom: raster.top + raster.height,
      width: raster.width,
      height: raster.height,
      blendMode: op.blendMode ?? 'normal',
    };

    if (op.text) {
      // 隐藏的栅格备份（在文本层下面）：如果某个 PS 版本拒绝更新文本层，用户还可恢复原样
      addLayer(
        {
          name: localizeLayerLabel(`${op.name}（栅格备份）`),
          left: raster.left,
          top: raster.top,
          right: raster.left + raster.width,
          bottom: raster.top + raster.height,
          opacity: 1,
          blendMode: 'normal',
          hidden: true,
          canvas: raster.canvas as unknown as HTMLCanvasElement,
        },
        { ...geometry, name: localizeLayerLabel(`${op.name}（栅格备份）`), key: `${op.key}.backup`, hidden: true, backup: true },
      );
      addLayer(textLayerFromOp(op, raster), { ...geometry, name: localizeLayerLabel(op.name), key: op.key, text: true });
    } else {
      addLayer(
        {
          name: localizeLayerLabel(op.name),
          left: raster.left,
          top: raster.top,
          right: raster.left + raster.width,
          bottom: raster.top + raster.height,
          opacity: 1,
          blendMode: op.blendMode ?? 'normal',
          hidden: false,
          canvas: raster.canvas as unknown as HTMLCanvasElement,
        },
        { ...geometry, name: localizeLayerLabel(op.name), key: op.key },
      );
    }
  }
  flushGroup();
  children.push(templateLayer);
  storageEntries.push({
    name: template.name,
    key: 'template',
    left: templateBounds.left,
    top: templateBounds.top,
    right: templateBounds.right + 1,
    bottom: templateBounds.bottom + 1,
    width: templateBounds.width,
    height: templateBounds.height,
    blendMode: template.blendMode ?? 'normal',
  });

  // 合成图 = 页面内容 + 模板层（按模板混合模式）
  const compositeCanvas = createCanvas(width, height);
  const cctx = compositeCanvas.getContext('2d') as CanvasRenderingContext2D;
  cctx.clearRect(0, 0, width, height);
  cctx.drawImage(composite, 0, 0);
  cctx.save();
  cctx.globalCompositeOperation = template.blendMode === 'multiply' ? 'multiply' : 'source-over';
  cctx.drawImage(template.image as never, 0, 0, width, height);
  cctx.restore();

  const psd: Psd = {
    width,
    height,
    children,
    canvas: compositeCanvas as unknown as HTMLCanvasElement,
    imageResources: {
      thumbnail: buildThumbnail(compositeCanvas, width, height, createCanvas) as unknown as HTMLCanvasElement,
      resolutionInfo: {
        horizontalResolution: PSD_DPI,
        horizontalResolutionUnit: 'PPI',
        widthUnit: 'Inches',
        verticalResolution: PSD_DPI,
        verticalResolutionUnit: 'PPI',
        heightUnit: 'Inches',
      },
    },
  };

  // 面板顺序 = 存储顺序整体反向；模板层在存储末尾 → 面板最上
  const entries = [...storageEntries].reverse().map((entry) => ({ ...entry }));
  const groups = [...groupNames].reverse();

  return { psd, entries, groups, composite: compositeCanvas };
}

export function writePsdBytes(
  build: BuiltPsd,
  module: PsdWriterModule,
  options: { invalidateTextLayers?: boolean } = {},
): Uint8Array {
  return module.writePsdUint8Array(build.psd, {
    noBackground: true,
    invalidateTextLayers: options.invalidateTextLayers,
  });
}

export function psdFileName(number: string, title: string, width: number, height: number): string {
  return `${number}_${title || 'card'}_layers_${width}x${height}.psd`;
}
