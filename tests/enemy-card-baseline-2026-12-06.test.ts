/**
 * 2026-12-06 敌人 / 卡牌分层 PSD 施工：渲染器拆分 draw-ops 之前的逐像素基线。
 *
 * 基线由 `scripts/capture-enemy-card-baseline-2026-12-06.mjs` 生成：
 * 敌人（5）的设计稿 / 出血页 / 冲压圆，行动（2）的设计稿 / 成品，
 * 法术（9）/ 神器（2）/ 部队（2）的设计稿 / 成品。
 * 拆分共享 draw-ops 后必须逐像素一致；有意的视觉改动才允许重跑基线脚本。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { hashCanvas, loadCardStore, loadEnemyStore, type Store } from './enemy-card-fixtures';
import { renderBleedPage, renderDesign, renderPunch } from '../src/core/render-canvas';
import { renderActionCard, renderActionExport } from '../src/core/action/renderer';
import { renderArtifactCard, renderCardTrim, renderSpellCard, renderUnitCard } from '../src/core/cards/renderer';
import type { EnemyRecord } from '../src/core/types';
import type { ActionRecord } from '../src/core/action/types';
import type { ArtifactRecord, SpellRecord, UnitRecord } from '../src/core/cards/types';

// 2026-12-13 拆分：敌人与卡牌各一份，卡牌基线更新不再触碰敌人冻结清单监控的文件。
const ENEMIES_BASELINE_PATH = 'tests/baseline/enemies-design-2026-12-06.json';
const CARDS_BASELINE_PATH = 'tests/baseline/cards-design-2026-12-06.json';
const DIFF_DIR = 'tests/output/enemy-card-baseline-2026-12-06/diff';

interface RenderBaseline {
  width: number;
  height: number;
  sha256: string;
  warnings: string[];
}

interface CardSample<T> {
  id: string;
  number: string;
  title: string;
  record: T;
  renders: Record<string, RenderBaseline>;
}

interface Baseline {
  enemies: { id: string; number: string; name: string; record: EnemyRecord; renders: Record<string, RenderBaseline> }[];
  cards: {
    action: CardSample<ActionRecord>[];
    spell: CardSample<SpellRecord>[];
    artifact: CardSample<ArtifactRecord>[];
    unit: CardSample<UnitRecord>[];
  };
}

const enemyBaseline = JSON.parse(fs.readFileSync(ENEMIES_BASELINE_PATH, 'utf8')) as Pick<Baseline, 'enemies'>;
const cardBaseline = JSON.parse(fs.readFileSync(CARDS_BASELINE_PATH, 'utf8')) as Pick<Baseline, 'cards'>;
const baseline: Baseline = { enemies: enemyBaseline.enemies, cards: cardBaseline.cards };
const create = (w: number, h: number) => createCanvas(w, h);

let enemyStore: Store;
let cardStore: Store;

beforeAll(async () => {
  enemyStore = await loadEnemyStore();
  cardStore = await loadCardStore();
}, 300000);

function expectRender(name: string, canvas: any, warnings: string[], expected: RenderBaseline): void {
  expect(canvas.width, `${name} width`).toBe(expected.width);
  expect(canvas.height, `${name} height`).toBe(expected.height);
  expect(warnings, `${name} warnings`).toEqual(expected.warnings);
  const hash = hashCanvas(canvas);
  if (hash !== expected.sha256) {
    fs.mkdirSync(DIFF_DIR, { recursive: true });
    fs.writeFileSync(path.join(DIFF_DIR, `${name}.current.png`), canvas.toBuffer('image/png'));
    throw new Error(`${name} 与拆分前基线逐像素不一致；当前画面已写 ${DIFF_DIR}/${name}.current.png`);
  }
}

describe('敌人 / 卡牌：拆分共享 draw-ops 前的逐像素基线', () => {
  it('基线覆盖 5 个敌人 + 2 行动 + 9 法术 + 2 神器 + 2 部队', () => {
    expect(baseline.enemies).toHaveLength(5);
    expect(baseline.cards.action).toHaveLength(2);
    expect(baseline.cards.spell).toHaveLength(9);
    expect(baseline.cards.artifact).toHaveLength(2);
    expect(baseline.cards.unit).toHaveLength(2);
  });

  it.each(baseline.enemies.map((sample) => [sample.number, sample] as const))(
    '敌人 %s：设计稿 / 出血页 / 冲压圆与基线一致',
    (number, sample) => {
      const design = renderDesign(sample.record, enemyStore, create);
      expectRender(`${number}_design`, design.canvas, design.warnings, sample.renders.design);
      const bleed = renderBleedPage(sample.record, enemyStore, create);
      expectRender(`${number}_bleed`, bleed.canvas, bleed.warnings, sample.renders.bleed);
      const punch = renderPunch(sample.record, enemyStore, { mode: 'cut', dpi: 300 }, create);
      expectRender(`${number}_punch`, punch.canvas, punch.warnings, sample.renders.punch);
    },
  );

  it.each(baseline.cards.action.map((sample) => [sample.number, sample] as const))(
    '行动卡 %s：设计稿 / 成品与基线一致',
    (number, sample) => {
      const design = renderActionCard(sample.record, cardStore, create);
      expectRender(`action_${number}_design`, design.canvas, design.warnings, sample.renders.design);
      const trim = renderActionExport(sample.record, cardStore, 'trim', create);
      expectRender(`action_${number}_trim`, trim.canvas, trim.warnings, sample.renders.trim);
    },
  );

  it.each(baseline.cards.spell.map((sample) => [sample.number, sample] as const))(
    '法术卡 %s：设计稿 / 成品与基线一致',
    (number, sample) => {
      const design = renderSpellCard(sample.record, create, cardStore);
      expectRender(`spell_${number}_design`, design.canvas, design.warnings, sample.renders.design);
      const trim = renderCardTrim('spell', sample.record, create, cardStore);
      expectRender(`spell_${number}_trim`, trim.canvas, trim.warnings, sample.renders.trim);
    },
  );

  it.each(baseline.cards.artifact.map((sample) => [sample.number, sample] as const))(
    '神器卡 %s：设计稿 / 成品与基线一致',
    (number, sample) => {
      const design = renderArtifactCard(sample.record, create, cardStore);
      expectRender(`artifact_${number}_design`, design.canvas, design.warnings, sample.renders.design);
      const trim = renderCardTrim('artifact', sample.record, create, cardStore);
      expectRender(`artifact_${number}_trim`, trim.canvas, trim.warnings, sample.renders.trim);
    },
  );

  it.each(baseline.cards.unit.map((sample) => [sample.number, sample] as const))(
    '部队卡 %s：设计稿 / 成品与基线一致',
    (number, sample) => {
      const design = renderUnitCard(sample.record, create, cardStore);
      expectRender(`unit_${number}_design`, design.canvas, design.warnings, sample.renders.design);
      const trim = renderCardTrim('unit', sample.record, create, cardStore);
      expectRender(`unit_${number}_trim`, trim.canvas, trim.warnings, sample.renders.trim);
    },
  );
});
