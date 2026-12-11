/**
 * 召唤板块**模板整页**（3665×2527）版面。
 *
 * 作者 2026-12-05 追加要求：
 *  - PSD 按模板页导出：3665×2527，设计画布转 +30° 居中（与 JPG「导出版面」同一个角度/位置）；
 *  - 页面底色透明（不铺白底）；
 *  - 模板原图（`模板.pdf` 300 DPI 渲染）放在图层最上方、正片叠底（Multiply）。
 *
 * 设计画布 → 页面的唯一变换：
 *   page = T(页面中心) · R(+30°) · T(−设计画布中心) · design
 * 与 `renderSummonExport` 里「裁出血六边形 → 转 +30° → 居中放进模板页」是同一个映射。
 */

import { SUMMON_PAGE, SUMMON_PREVIEW_ROTATION_DEG } from './template';
import { CX, CY, DESIGN, clipToHex, drawTransform } from './geometry';
import {
  legacyArtImage,
  summonLayerSpecs,
  summonLegacyLayer,
  type SummonAssetStore,
  type SummonLayerSpec,
} from './layers';
import { renderSummonDesign } from './renderer';

export const SUMMON_PAGE_ROTATION_DEG = SUMMON_PREVIEW_ROTATION_DEG >= 0 ? 30 : -30;
/** 模板整页尺寸（与 `template.ts` 的 SUMMON_PAGE 一致） */
export const PAGE = { width: SUMMON_PAGE.width, height: SUMMON_PAGE.height } as const;
export const PAGE_CX = PAGE.width / 2;
export const PAGE_CY = PAGE.height / 2;
/** 模板原图素材：`模板.pdf` 按 300 DPI 渲染的整页 PNG（3665×2527） */
export const SUMMON_TEMPLATE_PAGE_ASSET = 'summon/template-page.png';

type CreateCanvas = (w: number, h: number) => any;

interface ImageLike {
  width: number;
  height: number;
}

/** 在页面坐标系里执行设计画布坐标的绘制 */
export function withPageTransform(ctx: CanvasRenderingContext2D, draw: () => void): void {
  ctx.save();
  ctx.translate(PAGE_CX, PAGE_CY);
  ctx.rotate((SUMMON_PAGE_ROTATION_DEG * Math.PI) / 180);
  ctx.translate(-CX, -CY);
  draw();
  ctx.restore();
}

/** 设计画布坐标 → 页面坐标（顺时针 +30° 后居中） */
export function designPointToPage(x: number, y: number): { x: number; y: number } {
  const rad = (SUMMON_PAGE_ROTATION_DEG * Math.PI) / 180;
  const dx = x - CX;
  const dy = y - CY;
  return {
    x: PAGE_CX + Math.cos(rad) * dx - Math.sin(rad) * dy,
    y: PAGE_CY + Math.sin(rad) * dx + Math.cos(rad) * dy,
  };
}

/** 页面坐标 → 设计画布坐标（`designPointToPage` 的逆变换） */
export function pagePointToDesign(x: number, y: number): { x: number; y: number } {
  const rad = (-SUMMON_PAGE_ROTATION_DEG * Math.PI) / 180;
  const dx = x - PAGE_CX;
  const dy = y - PAGE_CY;
  return {
    x: CX + Math.cos(rad) * dx - Math.sin(rad) * dy,
    y: CY + Math.sin(rad) * dx + Math.cos(rad) * dy,
  };
}

/** 把一个「设计画布坐标」的图层（含 clip 前的原始素材/占位色）画到页面画布上 */
export function drawDesignLayerOnPage(ctx: CanvasRenderingContext2D, layer: SummonLayerSpec): void {
  withPageTransform(ctx, () => {
    if (layer.fill) {
      ctx.fillStyle = layer.fill;
      ctx.fillRect(0, 0, DESIGN.width, DESIGN.height);
    } else if (layer.image) {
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
    }
  });
}

/**
 * 整页「只有板块」的透明底画面（不含模板原图），供对照 / 测试用。
 * 旧版整图同样按出血六边形裁切后转 +30° 放进页面。
 */
export function renderSummonPage(
  record: Parameters<typeof summonLayerSpecs>[0],
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const legacy = legacyArtImage(record, assets);
  let designCanvas: any;
  let warnings: string[] = [];

  if (legacy) {
    designCanvas = createCanvas(DESIGN.width, DESIGN.height);
    const dctx = designCanvas.getContext('2d') as CanvasRenderingContext2D;
    dctx.clearRect(0, 0, DESIGN.width, DESIGN.height);
    const legacyLayer = summonLegacyLayer(record, assets);
    if (legacyLayer) {
      dctx.save();
      clipToHex(dctx);
      drawTransform(
        dctx,
        legacyLayer.image as ImageLike,
        legacyLayer.x,
        legacyLayer.y,
        legacyLayer.width,
        legacyLayer.height,
        0,
        false,
      );
      dctx.restore();
    }
  } else {
    const composed = renderSummonDesign(record, assets, createCanvas);
    designCanvas = composed.canvas;
    warnings = composed.warnings;
  }

  const canvas = createCanvas(PAGE.width, PAGE.height);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, PAGE.width, PAGE.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  withPageTransform(ctx, () => {
    // 设计画布像素 (0,0) 对应设计坐标 (0,0)；页面变换已经包含 -设计中心 的平移
    ctx.drawImage(designCanvas, 0, 0);
  });
  return { canvas, warnings };
}

/** 模板原图素材（整页 3665×2527） */
export function templatePageImage(assets: SummonAssetStore): ImageLike | undefined {
  return assets.get(SUMMON_TEMPLATE_PAGE_ASSET) as ImageLike | undefined;
}

/**
 * PSD 合成图：整页透明底 + 板块图层 + 模板原图（正片叠底，放在最上层）。
 * 与 Photoshop 里「模板图层置顶 + Multiply」的显示一致。
 */
export function renderSummonPsdComposite(
  record: Parameters<typeof summonLayerSpecs>[0],
  assets: SummonAssetStore,
  createCanvas: CreateCanvas,
): { canvas: any; warnings: string[] } {
  const page = renderSummonPage(record, assets, createCanvas);
  const template = templatePageImage(assets);
  if (!template) throw new Error(`PSD 导出中止：缺少模板原图素材（${SUMMON_TEMPLATE_PAGE_ASSET}）`);
  if (template.width !== PAGE.width || template.height !== PAGE.height) {
    throw new Error(
      `PSD 导出中止：模板原图尺寸应为 ${PAGE.width}×${PAGE.height}，实际 ${template.width}×${template.height}`,
    );
  }
  const ctx = page.canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.save();
  ctx.globalCompositeOperation = 'multiply';
  ctx.drawImage(template as never, 0, 0, PAGE.width, PAGE.height);
  ctx.restore();
  return page;
}
