/**
 * 行动卡大图：铺满整卡、位于下半部 UI 面板下层（不遮标题牌/正文），
 * 渐隐以标题牌中线（作者红线 y=604）为基准上下对称。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../src/data/actions';
import { renderActionCard } from '../src/core/action/renderer';
import {
  ACTION_ART_FADE,
  ACTION_ART_FADE_CENTER,
  ACTION_FRAME_ASSET,
  ACTION_BADGE_ASSET,
  ACTION_PANEL_MASK,
  ACTION_TITLE,
  ACTION_TEXT_BOX_TOP,
} from '../src/core/action/template';
import { TIMING_ASSET } from '../src/core/cards/template';

GlobalFonts.registerFromPath('public/assets/fonts/Bangle-Normal.ttf', 'Bangle Normal');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
const create = (w: number, h: number) => createCanvas(w, h);

async function assets(withArt: boolean, withPanelMask = true) {
  const map = new Map<string, unknown>();
  for (const asset of [...Object.values(ACTION_FRAME_ASSET), ...Object.values(TIMING_ASSET), ...Object.values(ACTION_BADGE_ASSET.character)]) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  if (withPanelMask) map.set(ACTION_PANEL_MASK, await loadImage(path.join('public/assets', ACTION_PANEL_MASK)));
  if (withArt) {
    const art = createCanvas(1200, 800);
    const actx = art.getContext('2d');
    actx.fillStyle = '#d04020';
    actx.fillRect(0, 0, 1200, 800);
    actx.fillStyle = '#2040d0';
    actx.fillRect(0, 0, 600, 800);
    map.set('test-art', art);
  }
  return { get: (p: string) => map.get(p) };
}

function pixel(canvas: ReturnType<typeof createCanvas>, x: number, y: number): [number, number, number, number] {
  const d = canvas.getContext('2d').getImageData(x, y, 1, 1).data;
  return [d[0], d[1], d[2], d[3]];
}

function difference(a: [number, number, number, number], b: [number, number, number, number]): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]);
}

describe('行动卡大图羽化', () => {
  it('大图铺满全卡、位于 UI 面板下层，渐隐以标题牌中线对称', async () => {
    const base = { ...ACTION_SAMPLES[0], art: { assetId: 'test-art', scale: 1 } };
    const withArt = renderActionCard(base, await assets(true), create).canvas;
    const noArt = renderActionCard({ ...base, art: undefined }, await assets(false), create).canvas;

    // 上半部整张覆盖：左右到边（出血内 x=10 也应有大图）。
    expect(difference(pixel(withArt, 10, 120), pixel(noArt, 10, 120))).toBeGreaterThan(20);
    expect(difference(pixel(withArt, 812, 120), pixel(noArt, 812, 120))).toBeGreaterThan(20);
    expect(difference(pixel(withArt, 200, 200), pixel(noArt, 200, 200))).toBeGreaterThan(20);

    // 面板下层：大图从面板镂空处（卡面最外 6px 边）透出，一直到渐隐终点前都还在。
    expect(difference(pixel(withArt, 6, 600), pixel(noArt, 6, 600))).toBeGreaterThan(12);

    // 不遮挡文本框：标题牌内、正文绒面内都不出现大图。
    expect(difference(pixel(withArt, ACTION_TITLE.x, ACTION_TITLE.y), pixel(noArt, ACTION_TITLE.x, ACTION_TITLE.y))).toBeLessThan(8);
    expect(difference(pixel(withArt, 200, 800), pixel(noArt, 200, 800))).toBeLessThan(8);

    // 渐隐：中线落在标题牌中心（作者红线），上下对称；越往下越淡，终点之后完全消失。
    expect(ACTION_ART_FADE_CENTER).toBe(ACTION_TITLE.y);
    expect(ACTION_ART_FADE.start).toBe(ACTION_TEXT_BOX_TOP);
    expect((ACTION_ART_FADE.start + ACTION_ART_FADE.end) / 2).toBe(ACTION_ART_FADE_CENTER);
    const atTop = difference(pixel(withArt, 6, 560), pixel(noArt, 6, 560));
    const atCenter = difference(pixel(withArt, 6, ACTION_ART_FADE_CENTER), pixel(noArt, 6, ACTION_ART_FADE_CENTER));
    const atEnd = difference(pixel(withArt, 6, ACTION_ART_FADE.end + 20), pixel(noArt, 6, ACTION_ART_FADE.end + 20));
    expect(atTop).toBeGreaterThan(atCenter);
    expect(atCenter).toBeGreaterThan(atEnd);
    expect(atEnd).toBeLessThan(8);
  });

  it('缺面板遮罩时退回整块盖回，文字框仍不被大图遮挡', async () => {
    const base = { ...ACTION_SAMPLES[0], art: { assetId: 'test-art', scale: 1 } };
    const withArt = renderActionCard(base, await assets(true, false), create).canvas;
    const noArt = renderActionCard({ ...base, art: undefined }, await assets(false, false), create).canvas;
    expect(difference(pixel(withArt, 10, 120), pixel(noArt, 10, 120))).toBeGreaterThan(20);
    expect(difference(pixel(withArt, 200, 800), pixel(noArt, 200, 800))).toBeLessThan(8);
    expect(difference(pixel(withArt, ACTION_TITLE.x, ACTION_TITLE.y), pixel(noArt, ACTION_TITLE.x, ACTION_TITLE.y))).toBeLessThan(8);
  });
});
