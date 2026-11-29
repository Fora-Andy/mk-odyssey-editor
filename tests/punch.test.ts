import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import {
  BLEED_DIAMETER_PX,
  CUT_DIAMETER_PX,
  MM_PER_DESIGN_PX,
  drawPunch,
  punchGeometry,
  punchSizePx,
} from '../src/core/punch';
import { DESIGN_SIZE } from '../src/core/design';

describe('冲压板几何', () => {
  it('300 dpi 内部尺寸：裁切 378、内部出血圆 449', () => {
    expect(punchSizePx('cut', 300)).toBe(378);
    expect(punchSizePx('bleed', 300)).toBe(449);
  });

  it('600 dpi 输出尺寸按比例翻倍', () => {
    expect(punchSizePx('cut', 600)).toBe(756);
    expect(punchSizePx('bleed', 600)).toBe(898);
  });

  it('461 设计图 ≈ 出血区 38.8 mm', () => {
    expect(DESIGN_SIZE * MM_PER_DESIGN_PX).toBeCloseTo(38.76, 1);
  });

  it('裁切圆/出血圆比例 = 32/38', () => {
    expect(CUT_DIAMETER_PX / BLEED_DIAMETER_PX).toBeCloseTo(32 / 38, 6);
  });

  it('几何比例使 380 px 裁切圆落到 378 px', () => {
    const geo = punchGeometry('cut', 300);
    expect(CUT_DIAMETER_PX * geo.scale).toBeCloseTo(378, 0);
  });
});

describe('drawPunch', () => {
  it('裁切版四角透明、中心不透明', () => {
    const design = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const dctx = design.getContext('2d');
    dctx.fillStyle = '#ff0000';
    dctx.fillRect(0, 0, DESIGN_SIZE, DESIGN_SIZE);

    const size = punchSizePx('cut', 300);
    const out = createCanvas(size, size);
    const octx = out.getContext('2d');
    drawPunch(octx as unknown as CanvasRenderingContext2D, design as unknown as CanvasImageSource, { mode: 'cut' });

    const data = octx.getImageData(0, 0, size, size).data;
    const alphaAt = (x: number, y: number) => data[(y * size + x) * 4 + 3];
    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(size - 1, size - 1)).toBe(0);
    expect(alphaAt(size / 2, size / 2)).toBe(255);
  });

  it('出血版是完整方形（四角不透明）', () => {
    const design = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const dctx = design.getContext('2d');
    dctx.fillStyle = '#00ff00';
    dctx.fillRect(0, 0, DESIGN_SIZE, DESIGN_SIZE);

    const size = punchSizePx('bleed', 300);
    const out = createCanvas(size, size);
    const octx = out.getContext('2d');
    drawPunch(octx as unknown as CanvasRenderingContext2D, design as unknown as CanvasImageSource, { mode: 'bleed' });

    const data = octx.getImageData(0, 0, size, size).data;
    expect(data[3]).toBe(255);
    expect(data[(size - 1) * 4 + 3]).toBe(255);
  });
});
