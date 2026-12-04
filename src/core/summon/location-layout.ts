/**
 * 地点摆放的唯一默认来源：作者最终 PSD「地点」组逐图层提取的原始像素与坐标。
 *
 * 数据由 `scripts/build-summon-location-layout.mjs` 生成，请勿手工编辑；
 * 作者在 PSD 里调整后，重跑该脚本即可更新。
 *
 * 坐标系与设计画布一致：604 × 690 px、300 DPI、原点左上、六边形中心 (302, 345)。
 *   x, y  = PSD 图层边界中心
 *   scale = 恒为 1，直接使用 PSD 图层的原始像素尺寸
 *   rotate = 恒为 0，作者已在 PSD 内完成的变形包含在导出像素中
 *   asset = 从该 PSD 图层原样导出的 PNG 路径
 *
 * 作者规范（施工单 2026-12-03）：
 *   - 28 个地点全部使用 PSD 图层原图，禁止换回物料 PNG 或重新适配、反推缩放。
 *   - 每个地点单独坐标，不通用，不按视觉重心推导，不按素材自动测量。
 *   - 单张板块记录可以用 `locationOffset` 再微调，但作者基准不变。
 */

import layout from '../../data/summon-location-layout.json';

export interface LocationPlacement {
  /** 图片中心在设计画布中的 x */
  x: number;
  /** 图片中心在设计画布中的 y */
  y: number;
  /** 相对图片原始尺寸的统一缩放 */
  scale: number;
  /** 顺时针旋转角度（度） */
  rotate: number;
  /** 可选：素材覆盖路径（相对 public/assets），来自 PSD 图层的原样导出 */
  asset?: string;
}

interface LocationLayoutFile {
  canvas: { width: number; height: number; dpi: number };
  hexCenter: { x: number; y: number };
  source: string;
  generatedAt: string;
  locations: Record<string, LocationPlacement>;
}

const DATA = layout as unknown as LocationLayoutFile;

/** 设定文件覆盖的设计画布（应与 renderer 的 DESIGN 一致） */
export const LOCATION_LAYOUT_CANVAS = DATA.canvas;
/** 六边形中心（作者 PSD 画布正中） */
export const LOCATION_LAYOUT_HEX_CENTER = DATA.hexCenter;
/** 作者基准：地点 id → 摆放参数 */
export const LOCATION_PLACEMENTS: Record<string, LocationPlacement> = DATA.locations;
/** 数据来源与生成时间（界面/诊断用） */
export const LOCATION_LAYOUT_SOURCE = { file: DATA.source, generatedAt: DATA.generatedAt } as const;

export function locationPlacement(id: string): LocationPlacement | undefined {
  return LOCATION_PLACEMENTS[id];
}

/** 地点实际使用的素材：作者 PSD 原样导出的图层优先，否则用 `物料/地点` 的 PNG */
export function locationPlacementAsset(id: string, defaultAsset: string): string {
  const placement = LOCATION_PLACEMENTS[id];
  return placement?.asset ?? defaultAsset;
}

/** 没有作者数据时的占位缩放：保证整张图不超出六边形 */
export function fallbackLocationScale(
  image: { width: number; height: number },
  hex: { width: number; height: number },
): number {
  return Math.min((hex.width * 0.5) / image.width, (hex.height * 0.6) / image.height);
}
