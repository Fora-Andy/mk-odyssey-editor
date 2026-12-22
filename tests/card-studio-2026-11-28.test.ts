import { describe, expect, it } from 'vitest';
import path from 'node:path';
import JSZip from 'jszip';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import {
  ARTIFACT_SAMPLES,
  SPELL_SAMPLES,
  UNIT_SAMPLES,
} from '../src/core/cards/samples';
import {
  renderArtifactCard,
  renderCardTrim,
  renderSpellCard,
  renderUnitCard,
} from '../src/core/cards/renderer';
import { buildCardBatch } from '../src/core/cards/batch';
import { CARD_BACK_ASSET, UNIT_BACK_ASSETS } from '../src/core/export-pair';
import { INLINE_ICONS } from '../src/core/cards/inline-icons';
import { ODYSSEY_UNIT_BACK_ASSETS } from '../src/core/cards/template';
import { loadCardStore } from './enemy-card-fixtures';
import {
  CARD_LEVELS,
  LEVEL_BADGE_ASSET,
  PORTRAIT_SIZE,
  SPELL_BACKGROUND_ASSET, spellBaseAssets,
  SPELL_COLORS,
  SPELL_LAYOUT,
  SPELL_SIZE,
  spellColorParts,
  TIMING_ASSET,
  artifactPsdLayerAssets,
} from '../src/core/cards/template';
import {
  validateArtifactRecord,
  validateSpellRecord,
  validateUnitRecord,
} from '../src/core/cards/schema';
import { ACTION_SAMPLES } from '../src/data/actions';
import { renderActionCard } from '../src/core/action/renderer';
import { ACTION_SIZE } from '../src/core/action/template';
import { readJpegDpiDataUrl } from '../src/core/export-jpeg';

GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch { /* 可选 */ }
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }

const create = (w: number, h: number) => createCanvas(w, h);

function opaquePixels(canvas: ReturnType<typeof createCanvas>): number {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let count = 0;
  for (let i = 3; i < data.length; i += 4) if (data[i] > 0) count += 1;
  return count;
}

async function levelAssets() {
  const map = new Map<string, unknown>();
  for (const level of CARD_LEVELS) {
    const asset = LEVEL_BADGE_ASSET[level];
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  return { get: (p: string) => map.get(p) };
}

async function spellAssets() {
  const map = new Map<string, unknown>();
  for (const asset of [...Object.values(SPELL_BACKGROUND_ASSET), ...spellBaseAssets()]) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  for (const asset of Object.values(TIMING_ASSET)) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  return { get: (p: string) => map.get(p) };
}

async function timingAssets() {
  const map = new Map<string, unknown>();
  // 2026-12-13 起神器渲染还需要作者模板（木纹底 + 面板）
  for (const asset of [...Object.values(TIMING_ASSET), ...artifactPsdLayerAssets()]) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  return { get: (p: string) => map.get(p) };
}

describe('卡牌工作室：四类卡牌', () => {
  it('法术示例覆盖三类颜色规则', () => {
    expect(SPELL_SAMPLES).toHaveLength(9);
    expect(SPELL_SAMPLES.filter((s) => s.category === 'night')).toHaveLength(4);
    expect(SPELL_SAMPLES.filter((s) => s.category === 'dual')).toHaveLength(4);
    expect(SPELL_SAMPLES.filter((s) => s.category === 'holy')).toHaveLength(1);
    expect(SPELL_SAMPLES.filter((s) => s.category === 'holy').every((s) => s.color == null)).toBe(true);
    for (const sample of SPELL_SAMPLES) {
      expect(validateSpellRecord(sample).ok, `${sample.number} ${sample.title}`).toBe(true);
      expect(sample.basicText.length).toBeGreaterThan(0);
      expect(sample.powerText.length).toBeGreaterThan(0);
      for (const part of spellColorParts(sample.color)) expect(['red', 'green', 'blue', 'white']).toContain(part);
    }
  });

  it('法术颜色选项严格按作者规则，不接受越界组合', () => {
    expect(SPELL_COLORS.night).toEqual(['red', 'green', 'blue', 'white']);
    expect(SPELL_COLORS.dual).toEqual(['red-white', 'red-green', 'blue-white', 'blue-green']);
    expect(SPELL_COLORS.holy).toEqual([]);
    const base = SPELL_SAMPLES[0];
    expect(validateSpellRecord({ ...base, category: 'holy', color: 'red' }).ok).toBe(false);
    expect(validateSpellRecord({ ...base, category: 'holy', color: undefined }).ok).toBe(true);
    expect(validateSpellRecord({ ...base, category: 'night', color: 'red-white' }).ok).toBe(false);
    expect(validateSpellRecord({ ...base, category: 'night', color: undefined }).ok).toBe(false);
    expect(validateSpellRecord({ ...base, category: 'dual', color: 'blue-green' }).ok).toBe(true);
    expect(validateSpellRecord({ ...base, category: 'dual', color: 'red-white' }).ok).toBe(true);
  });

  it('神器/部队示例通过 schema，并且部队分基本/高级、等级 1–5', () => {
    expect(ARTIFACT_SAMPLES).toHaveLength(2);
    for (const sample of ARTIFACT_SAMPLES) expect(validateArtifactRecord(sample).ok).toBe(true);
    expect(UNIT_SAMPLES.map((u) => u.tier)).toEqual(['basic', 'advanced']);
    expect(UNIT_SAMPLES.map((u) => u.level)).toEqual([1, 2]);
    for (const sample of UNIT_SAMPLES) expect(validateUnitRecord(sample).ok).toBe(true);
    expect(validateUnitRecord({ ...UNIT_SAMPLES[0], tier: 'legendary' }).ok).toBe(false);
    for (const level of CARD_LEVELS) {
      expect(validateUnitRecord({ ...UNIT_SAMPLES[0], level }).ok, String(level)).toBe(true);
    }
    expect(validateUnitRecord({ ...UNIT_SAMPLES[0], level: 0 }).ok).toBe(false);
    expect(validateUnitRecord({ ...UNIT_SAMPLES[0], level: 6 }).ok).toBe(false);
  });

  it('法术渲染 822×1122（双色/神圣背景板），神器/部队渲染 822×1122', async () => {
    const unitAssets = await levelAssets();
    const spellBackgrounds = await spellAssets();
    const artifactTimings = await timingAssets();
    for (const sample of SPELL_SAMPLES) {
      const result = renderSpellCard(sample, create, spellBackgrounds);
      expect(result.canvas.width).toBe(SPELL_SIZE.width);
      expect(result.canvas.height).toBe(SPELL_SIZE.height);
      expect(result.warnings).toEqual([]);
      expect(result.canvas.width).toBe(PORTRAIT_SIZE.width);
      expect(opaquePixels(result.canvas)).toBeGreaterThan(SPELL_SIZE.width * SPELL_SIZE.height * 0.8);
    }
    for (const sample of ARTIFACT_SAMPLES) {
      const result = renderArtifactCard(sample, create, artifactTimings);
      expect(result.canvas.width).toBe(PORTRAIT_SIZE.width);
      expect(result.canvas.height).toBe(PORTRAIT_SIZE.height);
      expect(result.warnings).toEqual([]);
      expect(opaquePixels(result.canvas)).toBeGreaterThan(PORTRAIT_SIZE.width * PORTRAIT_SIZE.height * 0.8);
    }
    for (const sample of UNIT_SAMPLES) {
      const result = renderUnitCard(sample, create, unitAssets);
      expect(result.canvas.width).toBe(PORTRAIT_SIZE.width);
      expect(result.canvas.height).toBe(PORTRAIT_SIZE.height);
      expect(result.warnings).toEqual([]);
      expect(opaquePixels(result.canvas)).toBeGreaterThan(PORTRAIT_SIZE.width * PORTRAIT_SIZE.height * 0.8);
    }
    for (const level of CARD_LEVELS) {
      const result = renderUnitCard({ ...UNIT_SAMPLES[0], level }, create, unitAssets);
      expect(result.warnings, String(level)).toEqual([]);
    }
  });

  it('双色/神圣背景板齐全，作者模板文字框不超出成品', async () => {
    expect(Object.keys(SPELL_BACKGROUND_ASSET)).toEqual([
      'red-white', 'red-green', 'blue-white', 'blue-green', 'holy',
    ]);
    for (const asset of [...Object.values(SPELL_BACKGROUND_ASSET), ...spellBaseAssets()]) {
      const img = await loadImage(path.join('public/assets', asset));
      expect(img.width).toBe(822);
      expect(img.height).toBe(1122);
    }
    expect(SPELL_LAYOUT.title1.y).toBe(62);
    expect(SPELL_LAYOUT.title2.y).toBe(586);
    expect(SPELL_LAYOUT.text2.y + SPELL_LAYOUT.text2.height).toBeLessThanOrEqual(1010);
    for (const box of [SPELL_LAYOUT.text1, SPELL_LAYOUT.text2]) {
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.y).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(SPELL_SIZE.width);
      expect(box.y + box.height).toBeLessThanOrEqual(SPELL_SIZE.height);
    }
  });

  it('成品裁切：法术/神器/部队均 750×1050、300 DPI', async () => {
    const unitAssets = await levelAssets();
    const spellBackgrounds = await spellAssets();
    const artifactTimings = await timingAssets();
    for (const sample of SPELL_SAMPLES) {
      const spell = renderCardTrim('spell', sample, create, spellBackgrounds);
      expect(spell.canvas.width).toBe(750);
      expect(spell.canvas.height).toBe(1050);
      expect(spell.dataUrl.startsWith('data:image/jpeg')).toBe(true);
      expect(readJpegDpiDataUrl(spell.dataUrl)).toBe(300);
    }
    const artifact = renderCardTrim('artifact', ARTIFACT_SAMPLES[0], create, artifactTimings);
    expect(artifact.canvas.width).toBe(750);
    expect(artifact.canvas.height).toBe(1050);
    expect(readJpegDpiDataUrl(artifact.dataUrl)).toBe(300);
    const unit = renderCardTrim('unit', UNIT_SAMPLES[0], create, unitAssets);
    expect(unit.canvas.width).toBe(750);
    expect(unit.canvas.height).toBe(1050);
    expect(readJpegDpiDataUrl(unit.dataUrl)).toBe(300);
  });

  it('批量 JPG：法术/神器/部队都含正反面，成品出血尺寸与份数统一', async () => {
    const assets = await loadCardStore([
      CARD_BACK_ASSET,
      ...Object.values(UNIT_BACK_ASSETS),
      ...Object.values(ODYSSEY_UNIT_BACK_ASSETS),
      ...INLINE_ICONS.map((icon) => icon.asset),
    ]);
    const cases = [
      ['spell', SPELL_SAMPLES[0]],
      ['artifact', ARTIFACT_SAMPLES[0]],
      ['unit', UNIT_SAMPLES[0]],
    ] as const;
    for (const [kind, sample] of cases) {
      const record = { ...sample, quantity: 2 };
      for (const mode of ['trim', 'bleed'] as const) {
        const result = await buildCardBatch(kind, [record], assets, mode, create);
        expect(result.manifest.kind).toBe(kind);
        expect(result.manifest.records).toHaveLength(2);
        expect(result.manifest.records[0].frontPath).toBe('正面/001.jpg');
        expect(result.manifest.records[1].backPath).toBe('背面/002.jpg');
        const zip = await JSZip.loadAsync(result.data);
        const front = await zip.file('正面/001.jpg')!.async('nodebuffer');
        const back = await zip.file('背面/001.jpg')!.async('nodebuffer');
        const frontImage = await loadImage(front);
        const backImage = await loadImage(back);
        expect(frontImage.width).toBe(mode === 'trim' ? 750 : 822);
        expect(frontImage.height).toBe(mode === 'trim' ? 1050 : 1122);
        expect(backImage.width).toBe(frontImage.width);
        expect(backImage.height).toBe(frontImage.height);
        expect(Buffer.compare(front, back)).not.toBe(0);
      }
    }
  });

  it('行动卡高级版：与基础行动共用牌框版式（缺素材时仍满版）', () => {
    const advanced = ACTION_SAMPLES.find((sample) => sample.tier === 'advanced');
    expect(advanced).toBeDefined();
    const result = renderActionCard(advanced!, { get: () => undefined }, create);
    expect(result.canvas.width).toBe(ACTION_SIZE.width);
    expect(result.canvas.height).toBe(ACTION_SIZE.height);
    expect(opaquePixels(result.canvas)).toBeGreaterThan(ACTION_SIZE.width * ACTION_SIZE.height * 0.8);
    const basic = ACTION_SAMPLES.find((sample) => (sample.tier ?? 'basic') === 'basic');
    expect(basic).toBeDefined();
    expect((basic!.tier ?? 'basic')).toBe('basic');
  });
});
