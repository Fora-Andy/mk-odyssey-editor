import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import { renderEnemy } from '../src/core/renderer';
import { ICONS } from '../src/core/icons';
import { DESIGN_SIZE } from '../src/core/design';
import { drawPunch, punchSizePx } from '../src/core/punch';
import type { AssetStore } from '../src/core/renderer';

function solid(width: number, height: number, color: string) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

function makeStore(): AssetStore {
  const map = new Map<string, CanvasImageSource>();
  for (const icon of Object.values(ICONS)) {
    map.set(icon.asset, solid(icon.width, icon.height, '#884422') as unknown as CanvasImageSource);
  }
  map.set('enemy/base/01_ghost.png', solid(DESIGN_SIZE, DESIGN_SIZE, '#223344') as unknown as CanvasImageSource);
  return { get: (path) => map.get(path) };
}

describe('渲染核心', () => {
  it('461 画布铺满底色（不画底图时四角为底色）', () => {
    const canvas = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const ctx = canvas.getContext('2d');
    const { vm } = buildEnemyViewModel(GHOST);
    renderEnemy(ctx as unknown as CanvasRenderingContext2D, vm, makeStore(), { drawBase: false });
    const data = ctx.getImageData(0, 0, DESIGN_SIZE, DESIGN_SIZE).data;
    expect([data[0], data[1], data[2], data[3]]).toEqual([0xbf, 0xca, 0x64, 255]);
  });

  it('底图与图标被绘制（中心不再是底色）', () => {
    const canvas = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const ctx = canvas.getContext('2d');
    const { vm } = buildEnemyViewModel(GHOST);
    renderEnemy(ctx as unknown as CanvasRenderingContext2D, vm, makeStore());
    const data = ctx.getImageData(230, 230, 1, 1).data;
    expect([data[0], data[1], data[2]]).not.toEqual([0xbf, 0xca, 0x64]);
  });

  it('缺资产会返回警告而不是静默出图', () => {
    const canvas = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const ctx = canvas.getContext('2d');
    const { vm } = buildEnemyViewModel(GHOST);
    const empty: AssetStore = { get: () => undefined };
    const { warnings } = renderEnemy(ctx as unknown as CanvasRenderingContext2D, vm, empty);
    expect(warnings.length).toBeGreaterThan(0);
    expect(warnings.some((w) => w.includes('缺少底图'))).toBe(true);
  });

  it('渲染结果可直接冲压成 378 圆', () => {
    const design = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const dctx = design.getContext('2d');
    const { vm } = buildEnemyViewModel(GHOST);
    renderEnemy(dctx as unknown as CanvasRenderingContext2D, vm, makeStore());

    const size = punchSizePx('cut', 300);
    const out = createCanvas(size, size);
    const octx = out.getContext('2d');
    drawPunch(octx as unknown as CanvasRenderingContext2D, design as unknown as CanvasImageSource, {
      mode: 'cut',
      dpi: 300,
    });
    const data = octx.getImageData(0, 0, size, size).data;
    expect(data[3]).toBe(0); // 左上角在圆外 → 透明
    expect(data[(size * size - 1) * 4 + 3]).toBe(0); // 右下角同样透明
  });
});
import { containRect } from '../src/core/renderer';

describe('保比例内容框', () => {
  it('宽图在方框内上下留白', () => {
    expect(containRect({ width: 200, height: 100 }, { x: 10, y: 20, width: 100, height: 100 })).toEqual({
      x: 10,
      y: 45,
      width: 100,
      height: 50,
    });
  });

  it('高图在方框内左右留白', () => {
    expect(containRect({ width: 100, height: 200 }, { x: 0, y: 0, width: 100, height: 100 })).toEqual({
      x: 25,
      y: 0,
      width: 50,
      height: 100,
    });
  });
});
