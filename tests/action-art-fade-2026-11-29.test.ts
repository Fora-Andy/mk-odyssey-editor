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

/** 测试大图在 x<411 一侧是纯色 #2040d0；用它反推该像素上的大图不透明度。 */
function artAlpha(
  withArt: ReturnType<typeof createCanvas>,
  noArt: ReturnType<typeof createCanvas>,
  x: number,
  y: number,
): number {
  const a = pixel(withArt, x, y);
  const b = pixel(noArt, x, y);
  const art = [0x20, 0x40, 0xd0];
  const ratios: number[] = [];
  for (let i = 0; i < 3; i++) {
    const denom = art[i] - b[i];
    if (Math.abs(denom) > 24) ratios.push((a[i] - b[i]) / denom);
  }
  if (!ratios.length) return Number.NaN;
  return ratios.reduce((sum, r) => sum + r, 0) / ratios.length;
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

    // 渐隐：中线=标题牌中心（作者红线），上下对称。
    expect(ACTION_ART_FADE_CENTER).toBe(ACTION_TITLE.y);
    expect((ACTION_ART_FADE.start + ACTION_ART_FADE.end) / 2).toBe(ACTION_ART_FADE_CENTER);

    // 主图区域（渐隐起点以上）必须是 100% 不透明，不能再出现半透明。
    expect(artAlpha(withArt, noArt, 6, 300)).toBeGreaterThan(0.97);
    expect(artAlpha(withArt, noArt, 6, 520)).toBeGreaterThan(0.97);
    expect(artAlpha(withArt, noArt, 6, ACTION_ART_FADE.start - 8)).toBeGreaterThan(0.97);
    // 中线处约一半，终点之后彻底透明。
    expect(artAlpha(withArt, noArt, 6, ACTION_ART_FADE_CENTER)).toBeGreaterThan(0.35);
    expect(artAlpha(withArt, noArt, 6, ACTION_ART_FADE_CENTER)).toBeLessThan(0.65);
    expect(artAlpha(withArt, noArt, 6, ACTION_ART_FADE.end + 20)).toBeLessThan(0.05);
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
