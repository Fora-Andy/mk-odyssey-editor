/**
 * 召唤板块几何：来自作者 `召唤板块/模板.pdf`（整页模板，六边形在页面正中）。
 *
 * 作者规则（2026-12-02 晚 更正）：
 *  - **导出页 = 模板页**：310.30 × 213.95 mm（pdf 879.598 × 606.479 pt），
 *    整页原样输出（含四周大片空白）；模板图层不画进导出，只是白底。
 *  - 模板的六边形在**页面正中**；出血六边形 57.71 × 50.44 mm（682 × 596 px @300 DPI），
 *    裁切六边形按实测比例 51.6 × 45.0 mm（609 × 531 px）。
 *  - 板块图（作者 PSD 里的板块本体）居中放进这个六边形，不旋转、不裁页。
 */

export const SUMMON_DPI = 300;
export const MM_PER_INCH = 25.4;

function ptToPx(pt: number, dpi: number = SUMMON_DPI): number {
  return Math.round((pt / 72) * dpi);
}

export function mmToPx(mm: number, dpi: number = SUMMON_DPI): number {
  return Math.round((mm / MM_PER_INCH) * dpi);
}

/** 模板页（PDF 单页，300 DPI） */
export const SUMMON_PAGE = {
  width: ptToPx(879.598),
  height: ptToPx(606.479),
} as const;

/** 页面正中 = 六边形中心 */
export const SUMMON_TILE_CENTER = {
  x: SUMMON_PAGE.width / 2,
  y: SUMMON_PAGE.height / 2,
} as const;

/** 六边形（PDF 实测 163.64 × 143.01 pt；裁切按出血内缩 3.05mm 的比例） */
export const SUMMON_HEX = {
  bleedWidth: ptToPx(163.64),
  bleedHeight: ptToPx(143.01),
  cutWidth: mmToPx(51.6),
  cutHeight: mmToPx(45.0),
} as const;

/** 毫米口径（文档/参考线说明用） */
export const SUMMON_MM = {
  page: { width: 310.3, height: 213.95 },
  bleed: { width: 57.71, height: 50.44 },
  cut: { width: 51.6, height: 45.0 },
  margin: 3.05,
} as const;

/**
 * 预览角度：版面里板块是模板方向（平顶），用户视角要转成正向（尖顶，伏击标记在正下方），
 * 实测 +30° 正好对应作者给的 伏击示意图.png。导出不转，保持模板方向。
 */
export const SUMMON_PREVIEW_ROTATION_DEG = 30;

/**
 * 预览：只截板块周围一块（页面仍是整页，导出不受影响），
 * 让板块在预览里足够大，方便看方向和参考线。
 */
export const SUMMON_PREVIEW_SCALE = 1.2;
export const SUMMON_PREVIEW = {
  width: 1120,
  height: 1080,
} as const;
