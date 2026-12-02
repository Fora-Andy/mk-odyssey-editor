/**
 * 召唤板块几何：来自作者 `召唤板块/模板.pdf` 与 `模板.psd`（Board Game Maker 六角模板）。
 *
 * 实测：
 *  - 出血六边形（洋红线）57.23 × 50.21 mm；裁切六边形（黑线）51.14 × 44.79 mm；单边出血 3 mm。
 *  - 模板里六边形是「平顶」（左右两个尖角，上下是平边）。
 *  - 作者预览（示例.png）与设计稿是「尖顶」（上下两个尖角）——两者相差 60°。
 *  所以：预览按尖顶（正向用户），导出按平顶（匹配模板），中间转 60°。
 */

export const SUMMON_MM = {
  /** 平顶（模板）出血尺寸：宽 × 高 */
  bleed: { width: 57.23, height: 50.21 },
  /** 平顶（模板）裁切尺寸 */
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

/** 预览画布：与导出同尺寸（作者 PSD 里的平顶正向） */
export const SUMMON_PREVIEW = {
  width: SUMMON_EXPORT.width,
  height: SUMMON_EXPORT.height,
} as const;

/** 导出时按模板旋转的角度（默认 +60°，可按板块覆盖） */
export const SUMMON_ROTATION_DEG = 60;

/** 裁切线在导出画布里的位置（居中） */
export const SUMMON_CUT_RECT = {
  x: (SUMMON_EXPORT.width - SUMMON_EXPORT.cutWidth) / 2,
  y: (SUMMON_EXPORT.height - SUMMON_EXPORT.cutHeight) / 2,
  width: SUMMON_EXPORT.cutWidth,
  height: SUMMON_EXPORT.cutHeight,
} as const;
