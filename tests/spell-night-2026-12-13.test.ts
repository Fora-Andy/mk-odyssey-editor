/**
 * 2026-12-13 黑夜法术接入作者素材：
 * - `night-base.png` 是所有黑夜法术通用的紫色石纹底；
 * - `night-{color}.png` 是每色面板（透明底，含上下两段雕花边 / 白标题牌 / 魔力徽章），目前只有红色；
 * - 两者与正文/时机沿用同一套 `SPELL_LAYOUT`（作者面板的标题牌、羊皮纸就是按这套版式做的）；
 * - 某色还没有面板素材时，退回原来的程序绘制底（与双色缺板一致，不报 warning）。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { spellCardOps } from '../src/core/cards/renderer';
import { SPELL_SAMPLES } from '../src/core/cards/samples';
import {
  SPELL_BACKGROUND_ASSET,
  SPELL_LAYOUT,
  SPELL_NIGHT_BASE_ASSET,
  SPELL_NIGHT_PLATE_ASSET,
  TIMING_ASSET,
  spellBackgroundAsset,
  spellNightAssets,
  spellNightPlateAsset,
} from '../src/core/cards/template';

async function loadStore() {
  const map = new Map<string, unknown>();
  for (const file of [...spellNightAssets(), ...Object.values(TIMING_ASSET)]) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (key: string) => map.get(key) };
}

const sample = (id: string) => SPELL_SAMPLES.find((s) => s.id === id)!;

describe('黑夜法术作者素材（2026-12-13）', () => {
  it('通用底纹 + 四色面板齐全，都是 822×1122', async () => {
    expect(spellNightAssets()[0]).toBe(SPELL_NIGHT_BASE_ASSET);
    expect(spellNightAssets()).toHaveLength(5);
    for (const file of spellNightAssets()) {
      const image = await loadImage(path.join('public/assets', file));
      expect([image.width, image.height]).toEqual([822, 1122]);
    }
    for (const color of ['red', 'green', 'blue', 'white'] as const) {
      expect(spellNightPlateAsset(color)).toBe(SPELL_NIGHT_PLATE_ASSET[color]);
      expect(SPELL_NIGHT_PLATE_ASSET[color]).toMatch(/^cards\/spells\/night-.*\.png$/);
    }
  });

  it('黑夜不返回单张背景板（用「底纹 + 面板」两段），双色/神圣保持原样', () => {
    expect(spellBackgroundAsset('night', 'red')).toBeUndefined();
    expect(spellBackgroundAsset('holy')).toBe(SPELL_BACKGROUND_ASSET.holy);
    expect(spellBackgroundAsset('dual', 'red-white')).toBe(SPELL_BACKGROUND_ASSET['red-white']);
  });

  it('黑夜·红：先铺通用底纹，再叠面板，之后才是时机/标题/正文', async () => {
    const store = await loadStore();
    const { ops, warnings } = spellCardOps(sample('spell-night-red'), (w, h) => createCanvas(w, h), store);
    expect(warnings).toEqual([]);
    expect(ops.map((op) => op.key)).toEqual([
      'background',
      'night-plate',
      'timing1',
      'timing2',
      'title1',
      'text1',
      'title2',
      'text2',
      'number',
    ]);
    expect(ops[0].name).toBe('背景（黑夜底纹）');
    expect(ops[1].name).toBe('背景（黑夜面板）');
  });

  it('面板素材未加载时退回程序绘制底，不产生 night-plate 层', async () => {
    // 只给时机素材，不给黑夜底纹/面板
    const timingsOnly = new Map<string, unknown>();
    for (const file of Object.values(TIMING_ASSET)) {
      timingsOnly.set(file, await loadImage(path.join('public/assets', file)));
    }
    const store = { get: (key: string) => timingsOnly.get(key) };
    const { ops, warnings } = spellCardOps(sample('spell-night-red'), (w, h) => createCanvas(w, h), store);
    expect(warnings).toEqual([]);
    expect(ops.map((op) => op.key)).not.toContain('night-plate');
    expect(ops[0].name).toBe('背景');
  });

  it('双色 / 神圣不受影响：仍是一层作者背景板', async () => {
    const store = await loadStore();
    for (const id of ['spell-dual-red-white', 'spell-holy']) {
      const { ops } = spellCardOps(sample(id), (w, h) => createCanvas(w, h), store);
      expect(ops.map((op) => op.key)).not.toContain('night-plate');
      expect(ops[0].name).toBe('背景');
    }
  });

  it('文本与时机沿用同一套 SPELL_LAYOUT（作者面板按这套版式做的）', () => {
    // 面板白标题牌实测 y 65..112 / 约 586..640，落在 title1(62..120) / title2(586..644) 内
    expect(SPELL_LAYOUT.title1.y).toBeLessThanOrEqual(65);
    expect(SPELL_LAYOUT.title1.y + SPELL_LAYOUT.title1.height).toBeGreaterThanOrEqual(112);
    expect(SPELL_LAYOUT.timing1).toEqual({ x: 74, y: 69 });
    expect(SPELL_LAYOUT.timing2).toEqual({ x: 74, y: 593 });
  });
});
