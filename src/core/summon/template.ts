/**
 * 召唤板块几何：来自作者 `召唤板块/模板.pdf`、`模板.psd` 与 `蓝色独立板块/*.psd`。
 *
 * 作者规则（2026-12-02 更正）：
 *  - **不裁剪**：每一张 PSD 的整张画布就是版面（3226×2435 @300 DPI，含大量空白），
 *    和敌人 token 的出血页一样，导出就是整页，板块按 PSD 里的位置摆放。
 *  - 模板页（`模板.psd` / `模板.pdf`）只用来量裁切线/出血线：
 *    出血六边形 57.23×50.21 mm、裁切 51.14×44.79 mm、单边出血 3.05 mm。
 *  - 板块在版面里的位置（PSD 实测）：内容 691×601 px @ (1487, 964)，
 *    中心 (1832.5, 1264.5)，下面用 SUMMON_TILE_CENTER 表示。
 */

export const SUMMON_DPI = 300;
export const MM_PER_INCH = 25.4;

/** 版面（整张 PSD 画布） */
export const SUMMON_PAGE = {
  width: 3226,
  height: 2435,
} as const;

/** 模板六边形（仅用于参考线与裁切导出，不用于裁版面） */
export const SUMMON_MM = {
  bleed: { width: 57.23, height: 50.21 },
  cut: { width: 51.14, height: 44.79 },
  margin: 3.05,
} as const;

export function mmToPx(mm: number, dpi: number = SUMMON_DPI): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

/** 模板六边形的像素尺寸（300 DPI） */
export const SUMMON_HEX = {
  bleedWidth: mmToPx(SUMMON_MM.bleed.width),
  bleedHeight: mmToPx(SUMMON_MM.bleed.height),
  cutWidth: mmToPx(SUMMON_MM.cut.width),
  cutHeight: mmToPx(SUMMON_MM.cut.height),
} as const;

/** 模板线层（洋红=出血、黑=裁切），与版面同尺寸的叠加图，供预览核对 */
export const SUMMON_TEMPLATE_LINES = {
  asset: 'summon/template-lines.png',
  width: 725,
  height: 630,
  offsetX: 1469,
  offsetY: 945,
} as const;

/** 板块在版面里的中心（作者 PSD 实测，平顶六边形） */
export const SUMMON_TILE_CENTER = { x: 1832.5, y: 1264.5 } as const;

/** 预览画布：版面的一半大小（清晰又不至于太吃内存） */
export const SUMMON_PREVIEW_SCALE = 0.5;
export const SUMMON_PREVIEW = {
  width: Math.round(SUMMON_PAGE.width * SUMMON_PREVIEW_SCALE),
  height: Math.round(SUMMON_PAGE.height * SUMMON_PREVIEW_SCALE),
} as const;
