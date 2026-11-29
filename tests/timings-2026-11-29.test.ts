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
    expect(validateSpellRecord({ ...spellBase, timings: ['combat', 'heal'] }).ok).toBe(true);
    expect(validateSpellRecord({ ...spellBase, timings: ['combat', 'heal', 'special'] }).ok).toBe(false);
    expect(validateSpellRecord({ ...spellBase, timings: ['combat', 'combat'] }).ok).toBe(false);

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
    expect(areaHash(actionAll, ACTION_TIMING.x, ACTION_TIMING.y, ACTION_TIMING.box, ACTION_TIMING.box * 5 + ACTION_TIMING.gap * 4))
      .not.toBe(areaHash(actionNone, ACTION_TIMING.x, ACTION_TIMING.y, ACTION_TIMING.box, ACTION_TIMING.box * 5 + ACTION_TIMING.gap * 4));

    const artifactBase = ARTIFACT_SAMPLES[0];
    const artifactNone = renderArtifactCard({ ...artifactBase, timings: [] }, create, assets).canvas;
    const artifactAll = renderArtifactCard({ ...artifactBase, timings: TIMING_ICONS.slice(0, 5) }, create, assets).canvas;
    expect(
      areaHash(
        artifactAll,
        ARTIFACT_LAYOUT.icons.x,
        ARTIFACT_LAYOUT.icons.y,
        ARTIFACT_LAYOUT.icons.box,
        ARTIFACT_LAYOUT.icons.box * 5 + ARTIFACT_LAYOUT.icons.gap * 4,
      ),
    ).not.toBe(
      areaHash(
        artifactNone,
        ARTIFACT_LAYOUT.icons.x,
        ARTIFACT_LAYOUT.icons.y,
        ARTIFACT_LAYOUT.icons.box,
        ARTIFACT_LAYOUT.icons.box * 5 + ARTIFACT_LAYOUT.icons.gap * 4,
      ),
    );

    const spellBase = SPELL_SAMPLES[0];
    const spellNone = renderSpellCard({ ...spellBase, timings: [] }, create, assets).canvas;
    const spellTwo = renderSpellCard({ ...spellBase, timings: ['combat', 'heal'] }, create, assets).canvas;
    const spellBox = { x: 72, y: 70, width: 70, height: 520 };
    expect(areaHash(spellTwo, spellBox.x, spellBox.y, spellBox.width, spellBox.height))
      .not.toBe(areaHash(spellNone, spellBox.x, spellBox.y, spellBox.width, spellBox.height));
    expect(SPELL_LAYOUT.timing1.x).toBe(105);
    expect(SPELL_LAYOUT.timing2.y).toBe(626);
  });
});
