/** 法术 / 行动 / 神器时机：勾选上限、素材和卡面左上角落位。 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../src/data/actions';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES } from '../src/core/cards/samples';
import { renderActionCard } from '../src/core/action/renderer';
import { renderArtifactCard, renderSpellCard } from '../src/core/cards/renderer';
import { ACTION_ICON_ASSETS, ACTION_FRAME_ASSET, ACTION_TIMING } from '../src/core/action/template';
import {
  ARTIFACT_LAYOUT,
  SPELL_BACKGROUND_ASSET,
  SPELL_LAYOUT,
  TIMING_ASSET,
  TIMING_ICONS,
  TIMING_LABEL,
  normalizeSpellTimings,
} from '../src/core/cards/template';
import { validateActionRecord } from '../src/core/action/schema';
import { validateArtifactRecord, validateSpellRecord } from '../src/core/cards/schema';

GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch { /* 可选 */ }
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
GlobalFonts.registerFromPath('public/assets/fonts/Bangle-Normal.ttf', 'Bangle Normal');

const root = path.resolve('public/assets');
const create = (w: number, h: number) => createCanvas(w, h);

async function cardAssets() {
  const map = new Map<string, unknown>();
  for (const asset of [
    ...Object.values(ACTION_FRAME_ASSET),
    ...ACTION_ICON_ASSETS,
    ...Object.values(SPELL_BACKGROUND_ASSET),
    ...Object.values(TIMING_ASSET),
  ]) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  return { get: (p: string) => map.get(p) };
}

function areaHash(
  canvas: ReturnType<typeof createCanvas>,
  x: number,
  y: number,
  width: number,
  height: number,
): string {
  const data = canvas.getContext('2d').getImageData(x, y, width, height).data;
  let hash = 2166136261;
  for (let i = 0; i < data.length; i += 7) {
    hash ^= data[i];
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

describe('卡牌时机：行动 / 法术 / 神器', () => {
  it('六个时机素材齐全，标签与素材一一对应', async () => {
    expect(TIMING_ICONS).toEqual(['round', 'combat', 'heal', 'influence', 'movement', 'special']);
    for (const timing of TIMING_ICONS) {
      expect(TIMING_LABEL[timing].zh.length).toBeGreaterThan(0);
      const file = path.join(root, TIMING_ASSET[timing]);
      expect(fs.existsSync(file), file).toBe(true);
      const image = await loadImage(file);
      expect(image.width).toBeGreaterThan(0);
      expect(image.height).toBeGreaterThan(0);
    }
  });

  it('上限：行动 5 / 法术 2 / 神器 5，且不能重复', () => {
    const all = [...TIMING_ICONS];
    const five = all.slice(0, 5);
    const actionBase = ACTION_SAMPLES[0];
    expect(validateActionRecord({ ...actionBase, timings: five }).ok).toBe(true);
    expect(validateActionRecord({ ...actionBase, timings: [...all] }).ok).toBe(false);
    expect(validateActionRecord({ ...actionBase, timings: ['combat', 'combat'] }).ok).toBe(false);

    const spellBase = SPELL_SAMPLES[0];
    // 法术：基本效果、强力效果各自最多 2 个
    expect(validateSpellRecord({ ...spellBase, timings: ['combat', 'heal'], powerTimings: ['movement', 'special'] }).ok).toBe(true);
    expect(validateSpellRecord({ ...spellBase, timings: ['combat', 'heal', 'special'] }).ok).toBe(false);
    expect(validateSpellRecord({ ...spellBase, powerTimings: ['combat', 'heal', 'special'] }).ok).toBe(false);
    expect(validateSpellRecord({ ...spellBase, timings: ['combat', 'combat'] }).ok).toBe(false);
    expect(validateSpellRecord({ ...spellBase, powerTimings: ['heal', 'heal'] }).ok).toBe(false);

    const artifactBase = ARTIFACT_SAMPLES[0];
    expect(validateArtifactRecord({ ...artifactBase, timings: five }).ok).toBe(true);
    expect(validateArtifactRecord({ ...artifactBase, timings: [...all] }).ok).toBe(false);
    expect(validateArtifactRecord({ ...artifactBase, timings: ['heal', 'heal'] }).ok).toBe(false);
  });

  it('行动/法术/神器都会把勾选顺序画到左上角', async () => {
    const assets = await cardAssets();

    const actionBase = ACTION_SAMPLES[0];
    const actionNone = renderActionCard({ ...actionBase, timings: [] }, assets, create).canvas;
    const actionAll = renderActionCard({ ...actionBase, timings: TIMING_ICONS.slice(0, 5) }, assets, create).canvas;
    expect(areaHash(actionAll, ACTION_TIMING.x, ACTION_TIMING.y, ACTION_TIMING.width, 500))
      .not.toBe(areaHash(actionNone, ACTION_TIMING.x, ACTION_TIMING.y, ACTION_TIMING.width, 500));

    const artifactBase = ARTIFACT_SAMPLES[0];
    const artifactNone = renderArtifactCard({ ...artifactBase, timings: [] }, create, assets).canvas;
    const artifactAll = renderArtifactCard({ ...artifactBase, timings: TIMING_ICONS.slice(0, 5) }, create, assets).canvas;
    expect(
      areaHash(
        artifactAll,
        ARTIFACT_LAYOUT.icons.x,
        ARTIFACT_LAYOUT.icons.y,
        ARTIFACT_LAYOUT.icons.width,
        500,
      ),
    ).not.toBe(
      areaHash(
        artifactNone,
        ARTIFACT_LAYOUT.icons.x,
        ARTIFACT_LAYOUT.icons.y,
        ARTIFACT_LAYOUT.icons.width,
        500,
      ),
    );

    const spellBase = SPELL_SAMPLES[0];
    const spellNone = renderSpellCard({ ...spellBase, timings: [], powerTimings: [] }, create, assets).canvas;
    const spellTwo = renderSpellCard({ ...spellBase, timings: ['combat', 'heal'], powerTimings: [] }, create, assets).canvas;
    const spellBox = { x: 72, y: 70, width: 70, height: 520 };
    expect(areaHash(spellTwo, spellBox.x, spellBox.y, spellBox.width, spellBox.height))
      .not.toBe(areaHash(spellNone, spellBox.x, spellBox.y, spellBox.width, spellBox.height));
    expect(SPELL_LAYOUT.timing1.x).toBe(74);
    expect(SPELL_LAYOUT.timing2.y).toBe(593);
  });

  it('法术：时机图标按可见左上角落到作者卡的位置', async () => {
    const assets = await cardAssets();
    const base = { ...SPELL_SAMPLES[0], powerTimings: [] };
    const none = renderSpellCard({ ...base, timings: [] }, create, assets).canvas;
    const withBasic = renderSpellCard({ ...base, timings: ['combat'] }, create, assets).canvas;
    const withPower = renderSpellCard({ ...base, timings: [], powerTimings: ['combat'] }, create, assets).canvas;

    const diffBox = (a: ReturnType<typeof createCanvas>, b: ReturnType<typeof createCanvas>, box: { x: number; y: number; width: number; height: number }) => {
      const da = a.getContext('2d').getImageData(box.x, box.y, box.width, box.height).data;
      const db = b.getContext('2d').getImageData(box.x, box.y, box.width, box.height).data;
      let minX = Infinity, minY = Infinity, maxX = -1, maxY = -1;
      for (let y = 0; y < box.height; y++) {
        for (let x = 0; x < box.width; x++) {
          const i = (y * box.width + x) * 4;
          const d = Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]);
          if (d <= 10) continue;
          minX = Math.min(minX, x + box.x);
          minY = Math.min(minY, y + box.y);
          maxX = Math.max(maxX, x + box.x);
          maxY = Math.max(maxY, y + box.y);
        }
      }
      return { minX, minY, maxX, maxY };
    };

    const topBox = { x: 20, y: 20, width: 220, height: 300 };
    const bottomBox = { x: 20, y: 540, width: 220, height: 300 };
    const top = diffBox(withBasic, none, topBox);
    const bottom = diffBox(withPower, none, bottomBox);

    // 可见左上角落在 layout 锚点（作者卡实测 74,69 / 74,593），允许 ±3px 的抗锯齿误差。
    expect(Math.abs(top.minX - SPELL_LAYOUT.timing1.x)).toBeLessThanOrEqual(3);
    expect(Math.abs(top.minY - SPELL_LAYOUT.timing1.y)).toBeLessThanOrEqual(3);
    expect(Math.abs(bottom.minX - SPELL_LAYOUT.timing2.x)).toBeLessThanOrEqual(3);
    expect(Math.abs(bottom.minY - SPELL_LAYOUT.timing2.y)).toBeLessThanOrEqual(3);
  });

  it('法术：基本/强力各自一列，互不影响，每段最多 2 个', async () => {
    const assets = await cardAssets();
    const base = SPELL_SAMPLES[0];
    const top = { x: 60, y: 60, width: 100, height: 200 };
    const bottom = { x: 60, y: 570, width: 100, height: 260 };

    const none = renderSpellCard({ ...base, timings: [], powerTimings: [] }, create, assets).canvas;
    const basicOnly = renderSpellCard({ ...base, timings: ['combat'], powerTimings: [] }, create, assets).canvas;
    const powerOnly = renderSpellCard({ ...base, timings: [], powerTimings: ['special'] }, create, assets).canvas;
    const basicTwo = renderSpellCard({ ...base, timings: ['combat', 'movement'], powerTimings: [] }, create, assets).canvas;

    // 基本段的时机只动上面那列，不动下面那列。
    expect(areaHash(basicOnly, top.x, top.y, top.width, top.height)).not.toBe(areaHash(none, top.x, top.y, top.width, top.height));
    expect(areaHash(basicOnly, bottom.x, bottom.y, bottom.width, bottom.height)).toBe(areaHash(none, bottom.x, bottom.y, bottom.width, bottom.height));

    // 强力段的时机只动下面那列。
    expect(areaHash(powerOnly, bottom.x, bottom.y, bottom.width, bottom.height)).not.toBe(areaHash(none, bottom.x, bottom.y, bottom.width, bottom.height));
    expect(areaHash(powerOnly, top.x, top.y, top.width, top.height)).toBe(areaHash(none, top.x, top.y, top.width, top.height));

    // 同一段放 2 个：第二枚图标画在第一枚下方。
    expect(areaHash(basicTwo, top.x, top.y, top.width, top.height)).not.toBe(areaHash(basicOnly, top.x, top.y, top.width, top.height));
    const secondArea = {
      x: top.x,
      y: SPELL_LAYOUT.timing1.y + 60,
      width: top.width,
      height: SPELL_LAYOUT.timing1.y + 150,
    };
    expect(areaHash(basicTwo, secondArea.x, secondArea.y, secondArea.width, secondArea.height))
      .not.toBe(areaHash(basicOnly, secondArea.x, secondArea.y, secondArea.width, secondArea.height));
  });

  it('法术：旧的两段共享时机列表按位置拆到基本/强力', () => {
    expect(normalizeSpellTimings({ timings: ['combat', 'heal'] })).toEqual({ basic: ['combat'], power: ['heal'] });
    expect(normalizeSpellTimings({ timings: ['combat'] })).toEqual({ basic: ['combat'], power: [] });
    expect(normalizeSpellTimings({ timings: ['combat', 'heal'], powerTimings: ['special'] }))
      .toEqual({ basic: ['combat', 'heal'], power: ['special'] });
    expect(normalizeSpellTimings({ timing: 'movement', powerTiming: 'round' }))
      .toEqual({ basic: ['movement'], power: ['round'] });
  });
});
