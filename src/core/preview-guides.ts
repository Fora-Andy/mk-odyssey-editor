/**
 * 卡牌预览参考线（仅编辑器预览显示，不进入 PNG / PSD 导出）。
 *
 * 风格与行动卡 2026-11-29 起的参考线一致：
 * - 红色虚线：成品裁切线；
 * - 品红虚线：出血外边界；
 * - 黄色虚线：插画渐隐带（行动 / 部队）；神器暂无插画与渐隐带，只画前两项。
 */

export interface PreviewGuideRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface PreviewGuideSpec {
  size: { width: number; height: number };
  trim: PreviewGuideRect;
  fade?: { start: number; end: number; center: number };
}

export function drawPreviewGuides(ctx: CanvasRenderingContext2D, spec: PreviewGuideSpec): void {
  const { size, trim, fade } = spec;
  ctx.save();
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 6]);
  // 成品裁切线
  ctx.strokeStyle = 'rgba(255, 0, 0, 0.9)';
  ctx.strokeRect(trim.x, trim.y, trim.width, trim.height);
  // 出血外边界
  ctx.strokeStyle = 'rgba(255, 0, 200, 0.8)';
  ctx.strokeRect(1, 1, size.width - 2, size.height - 2);
  if (fade) {
    // 大图渐隐带：中线 = 标题牌中心，两侧为渐隐起止
    ctx.setLineDash([2, 8]);
    ctx.strokeStyle = 'rgba(255, 214, 64, 0.55)';
    for (const y of [fade.start, fade.end]) {
      ctx.beginPath();
      ctx.moveTo(0, y + 0.5);
      ctx.lineTo(size.width, y + 0.5);
      ctx.stroke();
    }
    ctx.setLineDash([4, 8]);
    ctx.strokeStyle = 'rgba(255, 214, 64, 0.95)';
    ctx.beginPath();
    ctx.moveTo(0, fade.center + 0.5);
    ctx.lineTo(size.width, fade.center + 0.5);
    ctx.stroke();
  }
  ctx.restore();
}
