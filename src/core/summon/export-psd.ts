/**
 * 召唤板块分层 PSD 导出（模板整页）。
 *
 * 口径（施工单 2026-12-05 + 作者当日追加要求）：
 *  - 文档 = 模板整页 **3665×2527**、RGB 8 位、300 PPI；页面底色透明；
 *  - 板块按「设计画布转 +30° 居中」放进页面，与 JPG「导出版面」同一映射；
 *  - 每个已选元素都是独立光栅图层，位置 / 缩放 / 旋转 / 遮挡顺序与编辑器一致；
 *  - 出血六边形裁切烘进各图层透明像素，不依赖 Photoshop 剪贴蒙版；
 *  - **`00 模板原图`**（`模板.pdf` 300 DPI 渲染）放在图层最上方、正片叠底（Multiply）；
 *  - 图层树：PSD / `ag-psd` 的 `children` 是**图层记录顺序（从底到顶）**，
 *    Photoshop 面板显示时会反向（数组最后一项在最上面）；因此直接沿用 Canvas 顺序，
 *    报告 / 测试再用 `summonPsdLayerTree().panelOrder` 反成面板从上到下；
 *  - `psd.canvas` 写入含模板正片叠底的合成图，保证 PSD / Bridge 直接显示正确整体画面。
 *
 * 本文件不静态引用 `ag-psd`：浏览器在点击导出时再动态 import，避免增大首屏包；
 * 测试把 `ag-psd` 模块直接传进来。这样同一套构造逻辑在浏览器和 Node 测试里完全一致。
 */

import type { Layer, Psd } from 'ag-psd';
import type { SummonTileRecord } from './types';
import { DESIGN, clipToHex, drawTransform } from './geometry';
import { localizeLayerLabel } from '../psd/layer-labels';
import {
  legacyArtImage,
  summonLayerGroupName,
  summonLayerSpecs,
  summonLegacyLayer,
  summonPsdLayerTree,
  type SummonAssetStore,
  type SummonLayerSpec,
} from './layers';
import {
  PAGE,
  SUMMON_TEMPLATE_PAGE_ASSET,
  designPointToPage,
  renderSummonPsdComposite,
  templatePageImage,
  withPageTransform,
} from './page';

export const SUMMON_PSD_DPI = 300;
export const SUMMON_PSD_MIME = 'image/vnd.adobe.photoshop';
/** 模板原图图层名（面板最上方） */
export const SUMMON_TEMPLATE_LAYER_NAME = '00 模板原图';

type CreateCanvas = (w: number, h: number) => any;

/** 只依赖写 PSD 所需的那个函数；浏览器传 `await import('ag-psd')`，测试传具名导入。 */
interface PsdWriterModule {
  writePsdUint8Array(
    psd: Psd,
    options?: { noBackground?: boolean; generateThumbnail?: boolean },
  ): Uint8Array;
}

interface SummonPsdEntry {
  /** 所属根组（Photoshop 面板中的组名）；模板原图 / 旧版整图没有组 */
  group?: string;
  name: string;
  /** 元素在共享图层清单里的 key（模板原图为 `template`） */
  key: string;
  /** 裁到非透明像素后的整数 PSD 边界（相对 3665×2527 模板页） */
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
  /** 图层混合模式：元素图层 normal，模板原图 multiply */
  blendMode: 'normal' | 'multiply';
}

interface SummonPsdBuild {
  psd: Psd;
  /** 实际写出的图层，按 **Photoshop 面板从上到下**（PSD 记录本身是从底到顶） */
  entries: SummonPsdEntry[];
  /** 根组名，按 Photoshop 面板从上到下 */
  groups: string[];
  /** 含模板正片叠底的整页合成图 */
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

/** 读取实际 alpha 边界；整层全透明时返回 undefined。 */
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

/** 单元素在设计画布上光栅化：整张设计画布 + 出血六边形裁切，再裁到实际 alpha 边界。 */
function rasterizeDesignLayer(
  layer: SummonLayerSpec,
  createCanvas: CreateCanvas,
): { canvas: any; bounds: Bounds } {
  if (!layer.image) throw new Error(`PSD 导出中止：图层「${layer.name}」缺少素材 ${layer.asset}`);
  const full = createCanvas(DESIGN.width, DESIGN.height);
  const ctx = full.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, DESIGN.width, DESIGN.height);
  ctx.save();
  clipToHex(ctx);
  drawTransform(
    ctx,
    layer.image,
    layer.x,
    layer.y,
    layer.width,
    layer.height,
    layer.rotationDeg,
    layer.mirror,
  );
  ctx.restore();
  // 用 ImageData + putImageData 裁剪，避免再走一次 drawImage 的采样
  const imageData = ctx.getImageData(0, 0, DESIGN.width, DESIGN.height);
  const bounds = alphaBounds(imageData.data, DESIGN.width, DESIGN.height);
  if (!bounds) throw new Error(`PSD 导出中止：图层「${layer.name}」没有可见像素（素材或摆放数据异常）`);
  const cropped = createCanvas(bounds.width, bounds.height);
  cropped.getContext('2d').putImageData(imageData, -bounds.left, -bounds.top);
  return { canvas: cropped, bounds };
}

/** 设计画布上的 alpha 边界转到页面后的扫描范围（含 2px 抗锯齿余量，夹在页面内） */
function pageScanBox(bounds: Bounds): { x: number; y: number; width: number; height: number } {
  const corners = [
    designPointToPage(bounds.left, bounds.top),
    designPointToPage(bounds.right + 1, bounds.top),
    designPointToPage(bounds.left, bounds.bottom + 1),
    designPointToPage(bounds.right + 1, bounds.bottom + 1),
  ];
  const margin = 2;
  const minX = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.x))) - margin);
  const minY = Math.max(0, Math.floor(Math.min(...corners.map((p) => p.y))) - margin);
  const maxX = Math.min(PAGE.width, Math.ceil(Math.max(...corners.map((p) => p.x))) + margin);
  const maxY = Math.min(PAGE.height, Math.ceil(Math.max(...corners.map((p) => p.y))) + margin);
  return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
}

/**
 * 单元素光栅化（页面坐标）：先在设计画布上裁六边形，再转 +30° 放进 3665×2527，
 * 最后按页面上的实际 alpha 边界裁成整数 PSD 图层。
 */
function rasterizePageLayer(
  layer: SummonLayerSpec,
  createCanvas: CreateCanvas,
): { canvas: any; bounds: Bounds } {
  const design = rasterizeDesignLayer(layer, createCanvas);
  const page = createCanvas(PAGE.width, PAGE.height);
  const ctx = page.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, PAGE.width, PAGE.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  withPageTransform(ctx, () => {
    ctx.drawImage(design.canvas, design.bounds.left, design.bounds.top);
  });

  const box = pageScanBox(design.bounds);
  const imageData = ctx.getImageData(box.x, box.y, box.width, box.height);
  const local = alphaBounds(imageData.data, box.width, box.height);
  if (!local) throw new Error(`PSD 导出中止：图层「${layer.name}」在页面内没有可见像素`);
  const bounds: Bounds = {
    left: box.x + local.left,
    top: box.y + local.top,
    right: box.x + local.right,
    bottom: box.y + local.bottom,
    width: local.width,
    height: local.height,
  };
  const cropped = createCanvas(bounds.width, bounds.height);
  cropped.getContext('2d').putImageData(imageData, -local.left, -local.top);
  return { canvas: cropped, bounds };
}

function toPagePsdLayer(
  layer: SummonLayerSpec,
  createCanvas: CreateCanvas,
): { layer: Layer; entry: SummonPsdEntry } {
  const { canvas, bounds } = rasterizePageLayer(layer, createCanvas);
  const localizedName = localizeLayerLabel(layer.name);
  return {
    layer: {
      name: localizedName,
      left: bounds.left,
      top: bounds.top,
      right: bounds.right + 1,
      bottom: bounds.bottom + 1,
      opacity: 1,
      blendMode: 'normal',
      hidden: false,
      canvas: canvas as unknown as HTMLCanvasElement,
    },
    entry: {
      name: localizedName,
      key: layer.key,
      left: bounds.left,
      top: bounds.top,
      right: bounds.right + 1,
      bottom: bounds.bottom + 1,
      width: bounds.width,
      height: bounds.height,
      blendMode: 'normal',
    },
  };
}

/** `00 模板原图`：整页原图，正片叠底，放在图层最上方 */
function rasterizeTemplateLayer(
  image: { width: number; height: number },
  createCanvas: CreateCanvas,
): { layer: Layer; entry: SummonPsdEntry } {
  const canvas = createCanvas(PAGE.width, PAGE.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, PAGE.width, PAGE.height);
  ctx.drawImage(image as never, 0, 0, PAGE.width, PAGE.height);
  const localizedName = localizeLayerLabel(SUMMON_TEMPLATE_LAYER_NAME);
  return {
    layer: {
      name: localizedName,
      left: 0,
      top: 0,
      right: PAGE.width,
      bottom: PAGE.height,
      opacity: 1,
      blendMode: 'multiply',
      hidden: false,
      canvas: canvas as unknown as HTMLCanvasElement,
    },
    entry: {
      name: localizedName,
      key: 'template',
      left: 0,
      top: 0,
      right: PAGE.width,
      bottom: PAGE.height,
      width: PAGE.width,
      height: PAGE.height,
      blendMode: 'multiply',
    },
  };
}

/** PSD 内嵌缩略图（资源 1036）只能是 JPEG、没有 alpha：衬白底，避免透明区域压成黑角。 */
function buildThumbnail(composite: any, createCanvas: CreateCanvas): any {
  const max = 160;
  const scale = Math.min(max / PAGE.width, max / PAGE.height);
  const width = Math.max(1, Math.round(PAGE.width * scale));
  const height = Math.max(1, Math.round(PAGE.height * scale));
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(composite, 0, 0, PAGE.width, PAGE.height, 0, 0, width, height);
  return canvas;
}

/**
 * 构造 PSD 对象（不写字节）。浏览器 / 测试共用。
 *
 * 缺素材、缺摆放数据、缺模板原图或图层没有可见像素时直接抛错并列出问题，绝不静默生成缺层文件。
 */
export function buildSummonPsd(
  record: SummonTileRecord,
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): SummonPsdBuild {
  const template = templatePageImage(assets);
  if (!template) {
    throw new Error(`PSD 导出中止：缺少模板原图素材（${SUMMON_TEMPLATE_PAGE_ASSET}）`);
  }
  if (template.width !== PAGE.width || template.height !== PAGE.height) {
    throw new Error(
      `PSD 导出中止：模板原图尺寸应为 ${PAGE.width}×${PAGE.height}，实际 ${template.width}×${template.height}`,
    );
  }

  const legacy = record.art?.assetId ? legacyArtImage(record, assets) : undefined;
  const isLegacy = !!record.art?.assetId;
  if (isLegacy && !legacy) {
    throw new Error(`PSD 导出中止：旧版整图素材缺失（${record.art?.assetId}）`);
  }

  const templateRaster = rasterizeTemplateLayer(template, createCanvas);
  const children: Layer[] = [];
  const panelEntries: SummonPsdEntry[] = [];
  const groups: string[] = [];

  if (isLegacy) {
    const legacyLayer = summonLegacyLayer(record, assets);
    if (!legacyLayer) throw new Error('PSD 导出中止：旧版整图无法读取');
    const raster = toPagePsdLayer(legacyLayer, createCanvas);
    children.push(raster.layer);
    panelEntries.push(raster.entry);
  } else {
    const { layers, warnings } = summonLayerSpecs(record, assets);
    if (warnings.length > 0) {
      throw new Error(`PSD 导出中止：${warnings.join('；')}`);
    }
    const tree = summonPsdLayerTree(layers);
    // children = PSD 图层记录顺序（从底到顶）；组与组内都不反转
    const rasterized = new Map<string, { layer: Layer; entry: SummonPsdEntry }>();
    for (const group of tree.groups) {
      const groupLayers = group.layers.map((spec) => {
        const raster = toPagePsdLayer(spec, createCanvas);
        rasterized.set(spec.key, raster);
        return raster.layer;
      });
      children.push({
        name: localizeLayerLabel(group.name),
        children: groupLayers,
        opened: true,
        blendMode: 'pass through',
        opacity: 1,
      });
    }
    for (const spec of tree.ungrouped) {
      const raster = toPagePsdLayer(spec, createCanvas);
      rasterized.set(spec.key, raster);
      children.push(raster.layer);
    }
    // 报告按 Photoshop 面板从上到下（存储顺序反向），与作者看到的顺序一致
    groups.push(...[...tree.groups].reverse().map((group) => localizeLayerLabel(group.name)));
    for (const spec of tree.panelOrder) {
      const raster = rasterized.get(spec.key);
      if (!raster) throw new Error(`PSD 导出中止：图层「${spec.name}」未光栅化`);
      panelEntries.push({
        ...raster.entry,
        group: spec.group ? localizeLayerLabel(summonLayerGroupName(spec.group)) : undefined,
      });
    }
  }

  // 模板原图放在存储顺序末尾 = Photoshop 面板最上方
  children.push(templateRaster.layer);
  const entries = [templateRaster.entry, ...panelEntries];

  // 合成图 = 透明整页 + 板块图层 + 模板原图正片叠底
  const composite = renderSummonPsdComposite(record, assets, createCanvas).canvas;

  const psd: Psd = {
    width: PAGE.width,
    height: PAGE.height,
    children,
    canvas: composite as unknown as HTMLCanvasElement,
    imageResources: {
      // 缩略图衬白底；合成图与图层保持页面透明口径
      thumbnail: buildThumbnail(composite, createCanvas) as unknown as HTMLCanvasElement,
      resolutionInfo: {
        horizontalResolution: SUMMON_PSD_DPI,
        horizontalResolutionUnit: 'PPI',
        widthUnit: 'Inches',
        verticalResolution: SUMMON_PSD_DPI,
        verticalResolutionUnit: 'PPI',
        heightUnit: 'Inches',
      },
    },
  };

  return { psd, entries, groups, composite };
}

/** 写出 PSD 字节。优先使用 writePsdUint8Array，少一次大 ArrayBuffer 复制。 */
export function writeSummonPsd(build: SummonPsdBuild, module: PsdWriterModule): Uint8Array {
  return module.writePsdUint8Array(build.psd, { noBackground: true });
}

/** 文件名：`<编号>_<标题或 tile>_layers_3665x2527.psd` */
export function summonPsdFileName(record: { number: string; title?: string }): string {
  return `${record.number}_${record.title || 'tile'}_layers_${PAGE.width}x${PAGE.height}.psd`;
}
