/**
 * 行动卡牌框拆层 + 大图渐隐：
 * 渲染顺序是 底色 → 大图 → 下部 UI 文本框 → 文字，大图真正夹在中间；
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
  ACTION_BADGE_ASSET,
  ACTION_FRAME_ASSET,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ACTION_PANEL_OFFSET,
  ACTION_SIZE,
  ACTION_TITLE,
} from '../src/core/action/template';
import { TIMING_ASSET } from '../src/core/cards/template';

GlobalFonts.registerFromPath('public/assets/fonts/Bangle-Normal.ttf', 'Bangle Normal');
try { GlobalFonts.registerFromPath('C:/Windows/fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
const create = (w: number, h: number) => createCanvas(w, h);
const FRAMES = 'public/assets';

async function assets(withArt: boolean, withLayers = true) {
  const map = new Map<string, unknown>();
  const list = [
    ...Object.values(ACTION_FRAME_ASSET),
    ...Object.values(TIMING_ASSET),
    ...Object.values(ACTION_BADGE_ASSET.character),
    ...(withLayers ? [...Object.values(ACTION_FRAME_BACK_ASSET), ...Object.values(ACTION_FRAME_PANEL_ASSET)] : []),
  ];
  for (const asset of list) {
    map.set(asset, await loadImage(path.join(FRAMES, asset)));
  }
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

describe('行动卡牌框拆层', () => {
  it('8 套底色 + 文本框按偏移合回去 ≈ 原牌框', async () => {
    for (const color of Object.keys(ACTION_FRAME_BACK_ASSET) as (keyof typeof ACTION_FRAME_BACK_ASSET)[]) {
      const back = await loadImage(path.join(FRAMES, ACTION_FRAME_BACK_ASSET[color]));
      const panel = await loadImage(path.join(FRAMES, ACTION_FRAME_PANEL_ASSET[color]));
      const frame = await loadImage(path.join(FRAMES, ACTION_FRAME_ASSET[color]));
      const merged = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
      const mctx = merged.getContext('2d');
      mctx.drawImage(back, 0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
      const offset = ACTION_PANEL_OFFSET[color];
      mctx.drawImage(panel, offset.x, offset.y, panel.width, panel.height);
      const a = mctx.getImageData(0, 0, ACTION_SIZE.width, ACTION_SIZE.height).data;
      const ref = createCanvas(ACTION_SIZE.width, ACTION_SIZE.height);
      ref.getContext('2d').drawImage(frame, 0, 0, ACTION_SIZE.width, ACTION_SIZE.height);
      const b = ref.getContext('2d').getImageData(0, 0, ACTION_SIZE.width, ACTION_SIZE.height).data;
      let sum = 0;
      let n = 0;
      for (let i = 0; i < a.length; i += 4) {
        for (let k = 0; k < 3; k++) {
          sum += Math.abs(a[i + k] - b[i + k]);
          n += 1;
        }
      }
      const mean = sum / n;
      expect(mean, `${color} 拆层合回误差`).toBeLessThan(1);
    }
  });
});

describe('行动卡完整插画层（2026-12-05）', () => {
  it('带 x/y/width/height 时按图层边界 1:1 摆放，不再铺满全卡', async () => {
    const base = await assets(false);
    const art = createCanvas(300, 200);
    const actx = art.getContext('2d');
    actx.fillStyle = '#20d040';
    actx.fillRect(0, 0, 300, 200);
    const store = { get: (p: string) => (p === 'layer-art' ? art : base.get(p)) };
    const record = {
      ...ACTION_SAMPLES[0],
      art: { assetId: 'layer-art', x: 100, y: 60, width: 300, height: 200 },
    };
    const { canvas } = renderActionCard(record, store as never, create);

    // 图层内：纯色插画
    const inside = pixel(canvas, 250, 160);
    expect(Math.abs(inside[0] - 0x20) + Math.abs(inside[1] - 0xd0) + Math.abs(inside[2] - 0x40)).toBeLessThan(12);
    // 图层外：仍是牌框，不是插画色
    const outside = pixel(canvas, 600, 160);
    expect(difference(outside, inside)).toBeGreaterThan(60);
  });
});
describe('行动卡大图羽化', () => {
  it('大图铺满全卡、位于文本框下层，渐隐以标题牌中线对称', async () => {
    const base = { ...ACTION_SAMPLES[0], art: { assetId: 'test-art', scale: 1 } };
    const withArt = renderActionCard(base, await assets(true), create).canvas;
    const noArt = renderActionCard({ ...base, art: undefined }, await assets(false), create).canvas;

    // 上半部整张覆盖：左右到边（出血内 x=10 也应有大图）。
    expect(difference(pixel(withArt, 10, 120), pixel(noArt, 10, 120))).toBeGreaterThan(20);
    expect(difference(pixel(withArt, 812, 120), pixel(noArt, 812, 120))).toBeGreaterThan(20);
    expect(difference(pixel(withArt, 200, 200), pixel(noArt, 200, 200))).toBeGreaterThan(20);

    // 文本框下层：贴到标题牌上沿之前一直接着大图（不再有“面板外一圈底色”）。
    expect(artAlpha(withArt, noArt, 6, 570)).toBeGreaterThan(0.9);
    expect(artAlpha(withArt, noArt, 200, 540)).toBeGreaterThan(0.9);

    // 不遮挡文本框：标题牌、正文绒面内都不出现大图。
    expect(difference(pixel(withArt, ACTION_TITLE.x, ACTION_TITLE.y), pixel(noArt, ACTION_TITLE.x, ACTION_TITLE.y))).toBeLessThan(8);
    expect(difference(pixel(withArt, 200, 800), pixel(noArt, 200, 800))).toBeLessThan(8);

    // 渐隐：中线=标题牌中心（作者红线），上下对称；主图区域保持不透明。
    expect(ACTION_ART_FADE_CENTER).toBe(ACTION_TITLE.y);
    expect((ACTION_ART_FADE.start + ACTION_ART_FADE.end) / 2).toBe(ACTION_ART_FADE_CENTER);
    expect(artAlpha(withArt, noArt, 6, 300)).toBeGreaterThan(0.97);
    expect(artAlpha(withArt, noArt, 6, ACTION_ART_FADE.start - 8)).toBeGreaterThan(0.97);
    const atCenter = artAlpha(withArt, noArt, 6, ACTION_ART_FADE_CENTER);
    expect(atCenter).toBeGreaterThan(0.35);
    expect(atCenter).toBeLessThan(0.65);
    expect(artAlpha(withArt, noArt, 6, ACTION_ART_FADE.end + 20)).toBeLessThan(0.05);
  });

  it('缺拆层素材时退回合并牌框，文字框仍不被大图遮挡', async () => {
    const base = { ...ACTION_SAMPLES[0], art: { assetId: 'test-art', scale: 1 } };
    const withArt = renderActionCard(base, await assets(true, false), create).canvas;
    const noArt = renderActionCard({ ...base, art: undefined }, await assets(false, false), create).canvas;
    expect(difference(pixel(withArt, 10, 120), pixel(noArt, 10, 120))).toBeGreaterThan(20);
    expect(difference(pixel(withArt, 200, 800), pixel(noArt, 200, 800))).toBeLessThan(8);
    expect(difference(pixel(withArt, ACTION_TITLE.x, ACTION_TITLE.y), pixel(noArt, ACTION_TITLE.x, ACTION_TITLE.y))).toBeLessThan(8);
  });
});
