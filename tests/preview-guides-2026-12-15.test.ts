/** 卡牌预览参考线：行动 / 部队 / 神器共用，参考线只在预览绘制、不进入导出。 */
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { drawPreviewGuides } from '../src/core/preview-guides';

const SIZE = { width: 400, height: 400 };
const TRIM = { x: 50, y: 50, width: 300, height: 300 };
const FADE = { start: 180, end: 200, center: 190 };

function guideCanvas(fade?: typeof FADE) {
  const canvas = createCanvas(SIZE.width, SIZE.height);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  drawPreviewGuides(ctx, { size: SIZE, trim: TRIM, fade });
  return canvas;
}

function colorCounts(canvas: ReturnType<typeof guideCanvas>) {
  const data = canvas.getContext('2d').getImageData(0, 0, SIZE.width, SIZE.height).data;
  const counts = { red: 0, magenta: 0, yellow: 0 };
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i], data[i + 1], data[i + 2], data[i + 3]];
    if (a < 80) continue;
    if (r > 200 && g < 80 && b < 80) counts.red += 1;
    else if (r > 200 && g < 80 && b > 150) counts.magenta += 1;
    else if (r > 200 && g > 150 && b < 120) counts.yellow += 1;
  }
  return counts;
}

describe('卡牌预览参考线（2026-12-15）', () => {
  it('画裁切线、出血线与渐隐带三条黄线', () => {
    const counts = colorCounts(guideCanvas(FADE));
    expect(counts.red).toBeGreaterThan(100);
    expect(counts.magenta).toBeGreaterThan(100);
    expect(counts.yellow).toBeGreaterThan(100);
  });

  it('没有渐隐带时只画裁切线 / 出血线（神器暂不画插画线）', () => {
    const counts = colorCounts(guideCanvas());
    expect(counts.red).toBeGreaterThan(100);
    expect(counts.magenta).toBeGreaterThan(100);
    expect(counts.yellow).toBe(0);
  });
});
