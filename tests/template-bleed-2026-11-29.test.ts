import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign, renderPunch, renderBleedPage } from '../src/core/render-canvas';
import { CIRCLE_TEMPLATE } from '../src/core/template-bleed';
import { COLOR_HEX } from '../src/core/design';
import { readJpegDpiDataUrl } from '../src/core/export-jpeg';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import { GHOST } from '../src/data/enemies';
import type { AssetStore } from '../src/core/renderer';

GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch { /* 可选 */ }
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }

const create = (w: number, h: number) => createCanvas(w, h);

async function makeStore(): Promise<AssetStore> {
  const map = new Map<string, unknown>();
  const assets = new Set([
    ...Object.values(ICONS).map((icon) => icon.asset),
    ...allBakedAssets(),
    ...allRenownAssets(),
    ...(GHOST.art?.assetId ? [GHOST.art.assetId] : []),
  ]);
  for (const asset of assets) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  return { get: (asset) => map.get(asset) as never };
}

function rgba(canvas: any, x: number, y: number): number[] {
  return [...canvas.getContext('2d').getImageData(x, y, 1, 1).data];
}

describe('2026-11-29 出血页（无模板图层）', () => {
  it('模板图层资源已移除，不再进入导出', () => {
    expect(fs.existsSync(path.join('public/assets/enemy/template/circle-tiles-1.26.png'))).toBe(false);
  });

  it('出血页 1791×1199、300 DPI，只有敌人底色和圆形敌人内容', async () => {
    const store = await makeStore();
    const design = renderDesign(GHOST, store, create);
    const result = renderBleedPage(GHOST, store, create);

    expect(result.canvas.width).toBe(1791);
    expect(result.canvas.height).toBe(1199);
    expect(result.warnings).toEqual([]);
    expect(readJpegDpiDataUrl(result.dataUrl)).toBe(300);

    // 页面底色（无模板层）
    expect(rgba(result.canvas, 2, 2)).toEqual([191, 202, 100, 255]);
    expect(COLOR_HEX[GHOST.color]).toBe('#BFCA64');

    // 卡片中心与设计图中心一致
    const designCenter = rgba(design.canvas, 230, 230);
    const outputCenter = rgba(result.canvas, CIRCLE_TEMPLATE.center.x, CIRCLE_TEMPLATE.center.y);
    expect(outputCenter[3]).toBe(255);
    for (let i = 0; i < 3; i += 1) expect(Math.abs(outputCenter[i] - designCenter[i])).toBeLessThanOrEqual(12);

    // 461 方图四角在圆外：只能是底色，不能有卡片内容
    expect(rgba(result.canvas, 670, 325)).toEqual([191, 202, 100, 255]);
    expect(rgba(result.canvas, 1120, 775)).toEqual([191, 202, 100, 255]);

    // 旧模板的黑色裁切圈 / 品红出血圈 / 标题都不再绘制
    expect(rgba(result.canvas, CIRCLE_TEMPLATE.center.x + 188, CIRCLE_TEMPLATE.center.y)).toEqual([191, 202, 100, 255]);
    expect(rgba(result.canvas, CIRCLE_TEMPLATE.center.x + 225, CIRCLE_TEMPLATE.center.y)).toEqual([191, 202, 100, 255]);
    expect(rgba(result.canvas, 60, 20)).toEqual([191, 202, 100, 255]);
  });

  it('裁切图 378×378 也写入 300 DPI', async () => {
    const store = await makeStore();
    const cut = renderPunch(GHOST, store, { mode: 'cut', dpi: 300 }, create);
    expect(cut.canvas.width).toBe(378);
    expect(cut.canvas.height).toBe(378);
    expect(readJpegDpiDataUrl(cut.dataUrl)).toBe(300);
  });
});
