/**
 * 2026-12-15：导出内容全量语言检查（中文 / 英文）。
 *
 * 覆盖程序生成的导出文字，而不是作者录入的卡面内容：
 *  - 分层 PSD 的图层名 / 组名 / 隐藏栅格备份名（含动态层）；
 *  - 卡面兜底占位文字；
 *  - 正反面 / 敌人 / 召唤 ZIP 文件夹与 manifest.folders；
 *  - 卡牌表格 CSV 的表头与枚举值。
 */
import { afterEach, beforeAll, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { createCanvas } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../src/data/actions';
import { PROLIFERATION_SAMPLES } from '../src/data/proliferation';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples';
import { ENEMIES, GHOST } from '../src/data/enemies';
import { setFontLang } from '../src/core/fonts';
import { INLINE_ICONS } from '../src/core/cards/inline-icons';
import { actionCardOps } from '../src/core/action/renderer';
import {
  artifactCardOps,
  spellCardOps,
  unitCardOps,
} from '../src/core/cards/renderer';
import { buildActionPsd, buildUnitPsd } from '../src/core/cards/export-psd';
import {
  CARD_TEMPLATE_LAYER_NAME,
  CARD_TEMPLATE_PAGE_ASSET,
} from '../src/core/cards/export-psd';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { enemyDrawOps } from '../src/core/renderer';
import { ENEMY_TEMPLATE_LAYER_NAME } from '../src/core/enemy-psd';
import { SUMMON_TEMPLATE_LAYER_NAME } from '../src/core/summon/export-psd';
import { summonLayerSpecs, summonPsdLayerTree } from '../src/core/summon/layers';
import type { SummonTileRecord } from '../src/core/summon/types';
import type { UnitRecord } from '../src/core/cards/types';
import {
  localizeLayerLabel,
  localizePlaceholder,
} from '../src/core/psd/layer-labels';
import { buildFrontBackZip, frontBackFolders, pairFileNames } from '../src/core/export-pair';
import { exportRelPath } from '../src/core/export';
import { cardTableHeaders, exportCardTableCsv } from '../src/core/import/card-table';
import { drawHolyMedallion } from '../src/core/cards/draw';
import { ICONS } from '../src/core/icons';
import { ICON_LABEL_EN } from '../src/ui/i18n';
import { loadCardStore, type Store } from './enemy-card-fixtures';

const CJK = /[\u4e00-\u9fff]/;
const create = (w: number, h: number) => createCanvas(w, h);

let cardStore: Store;

function namesOf(ops: Array<{ name: string; group?: string }>): string[] {
  return ops
    .flatMap((op) => [op.name, op.group ?? ''])
    .filter(Boolean)
    .map((name) => localizeLayerLabel(name));
}

function withoutCjk(names: Iterable<string>): string[] {
  return [...names].filter((name) => CJK.test(name));
}

/** 含全部动态层：抗性 / 魔力 / 行动 / 特殊标记 / 分割线 / 效果魔法等。 */
const FULL_UNIT: UnitRecord = {
  ...UNIT_SAMPLES[0],
  id: 'unit-i18n-audit',
  number: 'U99',
  title: 'Test Unit',
  bodyText: 'Move.',
  effects: ['Move.', 'Attack.', 'Block.'],
  effectMagic: ['red', 'blue', null],
  effectActions: ['attack', 'move', null],
  statusMarkers: ['cannot-recruit', 'mana-recruit-red', 'x2'],
  resistances: ['physical', 'ice', 'fire'],
};

const FULL_SUMMON: SummonTileRecord = {
  schemaVersion: 1,
  id: 'summon-i18n-audit',
  number: 'S99',
  title: 'Test Tile',
  color: 'blue',
  terrain: 'forest',
  location: 'Test Location',
  edges: [
    { wall: 'wall' },
    { wall: 'ice' },
    { wall: 'fire' },
    { wall: 'wind' },
    { marker: 'blue1' },
    { marker: 'brown1' },
  ],
  traits: { pursuit: true },
};

const DUMMY_ASSETS = { get: () => ({ width: 100, height: 100 }) };

beforeAll(async () => {
  cardStore = await loadCardStore(INLINE_ICONS.map((icon) => icon.asset));
});

afterEach(() => {
  setFontLang('zh');
});

describe('导出内容中英文（2026-12-15 全量检查）', () => {
  it('英文：行动 / 法术 / 神器 / 部队的图层名与组名无中文（含动态层）', () => {
    setFontLang('en');

    const action = actionCardOps(ACTION_SAMPLES[1], cardStore, create);
    expect(withoutCjk(namesOf(action.ops))).toEqual([]);
    expect(namesOf(action.ops)).toContain('Card icon 1');
    expect(namesOf(action.ops)).toContain('Card icons');

    for (const sample of SPELL_SAMPLES) {
      const spell = spellCardOps(sample, create, cardStore);
      expect(withoutCjk(namesOf(spell.ops)), sample.id).toEqual([]);
    }
    const spellNames = SPELL_SAMPLES.flatMap((sample) => namesOf(spellCardOps(sample, create, cardStore).ops));
    expect(spellNames).toContain('Background (template)');
    expect(spellNames).toContain('Background (base colour)');

    for (const sample of ARTIFACT_SAMPLES) {
      const artifact = artifactCardOps(sample, create, cardStore);
      expect(withoutCjk(namesOf(artifact.ops)), sample.id).toEqual([]);
    }

    const unitOps = unitCardOps(FULL_UNIT, create, cardStore);
    const unitNames = namesOf(unitOps.ops);
    expect(withoutCjk(unitNames)).toEqual([]);
    expect(unitNames).toContain('Physical Resistance');
    expect(unitNames).toContain('Magic background Red (effect 1)');
    expect(unitNames).toContain('Magic background Blue (effect 2)');
    expect(unitNames).toContain('Magic Red (effect 1)');
    expect(unitNames).toContain('Action Attack (effect 1)');
    expect(unitNames).toContain('Effect divider 1');
    expect(unitNames).toContain('Cannot special recruit');
    expect(unitNames).toContain('Mana Recruit (Red)');

    const actionBuild = buildActionPsd(ACTION_SAMPLES[1], cardStore, create);
    expect(withoutCjk(actionBuild.entries.map((entry) => entry.name))).toEqual([]);
    expect(withoutCjk(actionBuild.groups)).toEqual([]);

    const unitBuild = buildUnitPsd(FULL_UNIT, cardStore, create);
    expect(withoutCjk(unitBuild.entries.map((entry) => entry.name))).toEqual([]);
    expect(withoutCjk(unitBuild.groups)).toEqual([]);
    expect(unitBuild.entries.some((entry) => entry.hidden && entry.name === 'Body (raster backup)')).toBe(true);
  });

  it('英文：敌人 / 召唤的动态层名、组名与模板层名', () => {
    setFontLang('en');

    for (const record of ENEMIES) {
      const enemyOps = enemyDrawOps(
        buildEnemyViewModel(record).vm,
        DUMMY_ASSETS as never,
        { createCanvas: create },
      );
      expect(withoutCjk(namesOf(enemyOps.ops)), record.number).toEqual([]);
    }
    const enemyOps = enemyDrawOps(
      buildEnemyViewModel(ENEMIES[0]).vm,
      DUMMY_ASSETS as never,
      { createCanvas: create },
    );
    expect(namesOf(enemyOps.ops).some((name) => /\(.+\.\d+\)$/.test(name))).toBe(true);
    for (const icon of Object.values(ICONS)) {
      if (CJK.test(icon.label)) expect(ICON_LABEL_EN[icon.id], icon.id).toBeTruthy();
    }

    const summon = summonLayerSpecs(FULL_SUMMON, DUMMY_ASSETS as never);
    expect(withoutCjk(summon.layers.map((layer) => layer.name))).toEqual([]);
    expect(summon.layers.map((layer) => layer.name)).toEqual(
      expect.arrayContaining([
        'Right · City wall',
        'Terrain · Forest',
        'Location · Test Location',
        'Pursuit',
      ]),
    );
    const groups = summonPsdLayerTree(summon.layers).groups.map((group) => localizeLayerLabel(group.name));
    expect(withoutCjk(groups)).toEqual([]);

    const templates = [CARD_TEMPLATE_LAYER_NAME, ENEMY_TEMPLATE_LAYER_NAME, SUMMON_TEMPLATE_LAYER_NAME].map(
      (name) => localizeLayerLabel(name),
    );
    expect(withoutCjk(templates)).toEqual([]);
    expect(localizeLayerLabel('标题（栅格备份）')).toBe('Title (raster backup)');
    // 导出目录 / manifest 文件夹名也必须区分语言
    expect(frontBackFolders()).toEqual({ front: 'Front', back: 'Back' });
    expect(pairFileNames(1)).toEqual({ front: 'Front/001.jpg', back: 'Back/001.jpg' });
    expect(exportRelPath({ ...GHOST, name: 'Ghost' }, { mode: 'cut', dpi: 300 })).toBe(
      'Enemies/Green/01_Ghost_cut_378.png',
    );
    // 同时确认模板资产路径常量不参与名字翻译（仅防止误改）。
    expect(CARD_TEMPLATE_PAGE_ASSET).toBe('cards/template-page.png');
  });

  it('英文：卡面占位文字使用英文，不把兜底中文带上卡', () => {
    setFontLang('en');
    const spell = spellCardOps(
      { ...SPELL_SAMPLES[0], title: '', basicText: '', powerText: '', powerTitle: '' },
      create,
      cardStore,
    );
    const title = spell.ops.find((op) => op.key === 'title1');
    expect(title?.text?.content).toBe('Spell');
    expect(spell.ops.find((op) => op.key === 'text1')?.text?.content).toBe('Basic effect (placeholder)');
    expect(spell.ops.find((op) => op.key === 'text2')?.text?.content).toBe('Strong effect (placeholder)');

    const unit = unitCardOps({ ...UNIT_SAMPLES[0], bodyText: '', effects: [] }, create, cardStore);
    expect(unit.ops.find((op) => op.key === 'body')?.text?.content).toBe('Unit ability text (placeholder)');
    expect(localizePlaceholder('普通部队插画占位')).toBe('Regular Unit artwork placeholder');
    expect(localizePlaceholder('精英部队插画占位')).toBe('Elite Unit artwork placeholder');

    // 运行期直接绘制的中文兜底：部队插画占位标签、神圣/无色徽章字。
    const canvas = createCanvas(822, 1122);
    const ctx = canvas.getContext('2d');
    const drawCtx = ctx as unknown as CanvasRenderingContext2D;
    const texts: string[] = [];
    const text = ctx.fillText.bind(ctx);
    (ctx as unknown as { fillText: typeof ctx.fillText }).fillText = ((value: string, ...args: unknown[]) => {
      texts.push(String(value));
      return (text as (...a: unknown[]) => void)(value, ...args);
    }) as typeof ctx.fillText;
    const fallback = unitCardOps({ ...UNIT_SAMPLES[0], bodyText: '', effects: [], art: undefined }, create, undefined);
    const art = fallback.ops.find((op) => op.key === 'art');
    expect(art).toBeTruthy();
    art!.draw(drawCtx);
    expect(texts.some((value) => value.includes('Regular Unit artwork placeholder'))).toBe(true);
    drawHolyMedallion(drawCtx, 200, 200, 54);
    expect(texts).toContain('Holy');
    expect(texts.some((value) => value === '圣')).toBe(false);
  });

  it('中文：动态层名与兜底仍保持中文', () => {
    setFontLang('zh');
    const actionNames = actionCardOps(ACTION_SAMPLES[1], cardStore, create).ops.flatMap((op) => [op.name, op.group ?? '']);
    expect(actionNames).toContain('卡面图标 1');
    expect(actionNames).toContain('卡面图标');

    const unitNames = unitCardOps(FULL_UNIT, create, cardStore).ops.flatMap((op) => [op.name, op.group ?? '']);
    expect(unitNames).toContain('抗性·物理抗性');
    expect(unitNames).toContain('魔力底色 红（效果 1）');
    expect(unitNames).toContain('行动 攻击（效果 1）');
    expect(unitNames).toContain('无法特殊招募');

    const spellNames = SPELL_SAMPLES.flatMap((sample) =>
      spellCardOps(sample, create, cardStore).ops.flatMap((op) => [op.name, op.group ?? '']),
    );
    expect(spellNames).toContain('背景（模板）');
    expect(spellNames).toContain('背景（底色）');

    const summon = summonLayerSpecs(FULL_SUMMON, DUMMY_ASSETS as never);
    expect(summon.layers.map((layer) => layer.name)).toContain('右 · 城墙');
    expect(localizePlaceholder('普通部队插画占位')).toBe('普通部队插画占位');
  });

  it('英文：正反面 ZIP / manifest.folders 与敌人分色目录', async () => {
    setFontLang('en');
    const dataUrl = 'data:image/jpeg;base64,aGk=';
    const zip = await buildFrontBackZip([{ number: '01', title: 'Test', frontDataUrl: dataUrl, backDataUrl: dataUrl }]);
    expect(zip.files.map((file) => file.frontPath)).toEqual(['Front/001.jpg']);
    expect(zip.files.map((file) => file.backPath)).toEqual(['Back/001.jpg']);
    const archive = await JSZip.loadAsync(zip.data);
    const manifest = JSON.parse(await archive.file('manifest.json')!.async('string')) as {
      folders: { front: string; back: string };
    };
    expect(manifest.folders).toEqual({ front: 'Front', back: 'Back' });
    expect(withoutCjk(Object.values(manifest.folders))).toEqual([]);
  });

  it('英文：卡牌表格 CSV 的表头与枚举值全英文', () => {
    for (const kind of ['action', 'spell', 'artifact', 'unit', 'proliferation'] as const) {
      expect(withoutCjk(cardTableHeaders(kind, 'en')), kind).toEqual([]);
    }
    const proliferationCsv = exportCardTableCsv(
      'proliferation',
      [
        {
          ...PROLIFERATION_SAMPLES[0],
          title: 'Test',
          quantity: 1,
          reward: 'reputation+3',
          punishment: 'reputation-3',
        },
      ],
      'en',
    );
    expect(withoutCjk([proliferationCsv])).toEqual([]);
    expect(proliferationCsv).toContain('Reputation +3');
    expect(proliferationCsv).toContain('Reputation -3');
    const actionCsv = exportCardTableCsv(
      'action',
      [{ ...ACTION_SAMPLES[0], title: 'Move', basicText: 'Move 2', powerText: '', notes: '' }],
      'en',
    );
    expect(withoutCjk([actionCsv])).toEqual([]);
    const unitCsv = exportCardTableCsv(
      'unit',
      [
        {
          ...UNIT_SAMPLES[0],
          title: 'Ranger',
          bodyText: '',
          effects: ['Move.'],
          effectMagic: ['red'],
          effectActions: ['attack'],
          statusMarkers: ['mana-recruit-red'],
          notes: '',
        },
      ],
      'en',
    );
    expect(withoutCjk([unitCsv])).toEqual([]);
    expect(unitCsv).toContain('Type,Cost,Level');
    expect(unitCsv).toContain('Mana Recruit (Red)');
  });
});
