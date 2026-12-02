/**
 * 召唤板块几何：来自作者 `召唤板块/模板.pdf` 与 `模板.psd`（Board Game Maker 六角模板）。
 *
 * 实测：
 *  - 出血六边形（洋红线）57.23 × 50.21 mm；裁切六边形（黑线）51.14 × 44.79 mm；单边出血 3.05 mm。
 *  - 印刷模板里的六边形是「平顶」（左右两个尖角，上下平边），作者 PSD 素材也是这个方向。
 *  - 作者确认的**正向**是「尖顶」（上下两个尖角，左右竖边，同 `伏击示意图.png`）：
 *    预览把素材转 +30° 成正向（伏击标记落到正下方，与作者参考图一致）；导出保持模板方向（平顶）出图。
 */

export const SUMMON_MM = {
  /** 模板（平顶）出血尺寸：宽 × 高 */
  bleed: { width: 57.23, height: 50.21 },
  /** 模板（平顶）裁切尺寸 */
  cut: { width: 51.14, height: 44.79 },
  /** 单边出血余量 */
  margin: 3.05,
} as const;

export const SUMMON_DPI = 300;

export const MM_PER_INCH = 25.4;

export function mmToPx(mm: number, dpi: number = SUMMON_DPI): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

/** 导出画布（平顶，匹配模板） */
export const SUMMON_EXPORT = {
  width: mmToPx(SUMMON_MM.bleed.width),
  height: mmToPx(SUMMON_MM.bleed.height),
  cutWidth: mmToPx(SUMMON_MM.cut.width),
  cutHeight: mmToPx(SUMMON_MM.cut.height),
} as const;

/** 预览画布（尖顶正向）：宽 = 出血高，高 = 出血宽 */
export const SUMMON_PREVIEW = {
  width: SUMMON_EXPORT.height,
  height: SUMMON_EXPORT.width,
} as const;

/** 预览时把素材从模板方向（平顶）转成正向（尖顶）的角度 */
export const SUMMON_PREVIEW_ROTATION_DEG = 30;

/** 导出角度：素材本身就是模板方向，默认 0°；可按板块覆盖 */
export const SUMMON_ROTATION_DEG = 0;

/** 裁切线在导出画布里的位置（居中） */
export const SUMMON_CUT_RECT = {
  x: (SUMMON_EXPORT.width - SUMMON_EXPORT.cutWidth) / 2,
  y: (SUMMON_EXPORT.height - SUMMON_EXPORT.cutHeight) / 2,
  width: SUMMON_EXPORT.cutWidth,
  height: SUMMON_EXPORT.cutHeight,
} as const;
