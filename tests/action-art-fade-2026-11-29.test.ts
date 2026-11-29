/** 行动卡大图：全卡上半部覆盖 + 标题顶部开始羽化，不裁在旧插画窗口/出血内。 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../src/data/actions';
import { renderActionCard } from '../src/core/action/renderer';
import {
  ACTION_ART_FADE,
  ACTION_FRAME_ASSET,
  ACTION_BADGE_ASSET,
} from '../src/core/action/template';
import { TIMING_ASSET } from '../src/core/cards/template';

GlobalFonts.registerFromPath('public/assets/fonts/Bangle-Normal.ttf', 'Bangle Normal');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
const create = (w: number, h: number) => createCanvas(w, h);

async function assets(withArt: boolean) {
  const map = new Map<string, unknown>();
  for (const asset of [...Object.values(ACTION_FRAME_ASSET), ...Object.values(TIMING_ASSET), ...Object.values(ACTION_BADGE_ASSET.character)]) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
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

describe('行动卡大图羽化', () => {
  it('大图完整覆盖上半部、位于文字框背后，渐隐仅文本框高度', async () => {
    const base = { ...ACTION_SAMPLES[0], art: { assetId: 'test-art', scale: 1 } };
    const withArt = renderActionCard(base, await assets(true), create).canvas;
    const noArt = renderActionCard({ ...base, art: undefined }, await assets(false), create).canvas;

    // 上半部整张覆盖：x=10 也应有大图。
    expect(difference(pixel(withArt, 10, 120), pixel(noArt, 10, 120))).toBeGreaterThan(20);
    // 标题文本框顶部之前保持强覆盖
    expect(difference(pixel(withArt, 200, 200), pixel(noArt, 200, 200))).toBeGreaterThan(20);
    // 图片在文本框背后：文本框内部不再显示大图。
    expect(difference(pixel(withArt, 200, 800), pixel(noArt, 200, 800))).toBeLessThan(8);
    // 羽化结束点之后应回到牌框/成品
    expect(difference(pixel(withArt, 200, ACTION_ART_FADE.end + 20), pixel(noArt, 200, ACTION_ART_FADE.end + 20))).toBeLessThan(8);
    expect(ACTION_ART_FADE.start).toBe(546);
    expect(ACTION_ART_FADE.end - ACTION_ART_FADE.start).toBe(84);
  });
});
