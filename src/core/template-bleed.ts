/**
 * 出血页几何：1791×1199 @300 DPI。
 *
 * 尺寸/圆心来自 Board Game Maker `Template-Circle Tiles 1.26` 的版式；
 * **不再输出模板图层**（没有标题、步骤、logo、黑色裁切圈、品红出血圈）。
 * 页面只保留：敌人底色 + 位于圆心的圆形敌人内容。
 *
 * 实测圆心/半径：
 *   圆心 (895,551)；
 *   设计内容按旧黑色裁切圈内边缘裁剪，半径 186.5。
 * 461 设计图放在 (664.5,320.5)。
 */

export const CIRCLE_TEMPLATE = {
  id: 'Template-Circle Tiles 1.26',
  version: 1.26,
  width: 1791,
  height: 1199,
  dpi: 300,
  center: { x: 895, y: 551 },
  /** 旧黑色裁切圈内边缘（只用于内容裁剪，不绘制） */
  innerRadius: 187,
  /** 旧品红出血圈外边缘（仅记录版式，不绘制） */
  bleedRadius: 226,
  /** 设计图 461×461 的左上角（圆心对齐） */
  designOrigin: { x: 664.5, y: 320.5 },
} as const;

/** 内容裁剪半径：略小于旧黑圈内边缘，保证内容不越出交付圆。 */
export const CIRCLE_CUT_CLIP_RADIUS = 186.5;
