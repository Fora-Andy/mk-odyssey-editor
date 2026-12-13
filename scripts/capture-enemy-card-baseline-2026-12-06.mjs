/**
 * 2026-12-06 敌人 / 卡牌分层 PSD 施工第 1 步：在重构渲染器之前固化逐像素基线。
 *
 * 2026-12-13 起**拆成两份**（卡牌改动不再影响敌人冻结清单）：
 *  - tests/baseline/enemies-design-2026-12-06.json（敌人；冻结校验监控这一份）
 *  - tests/baseline/cards-design-2026-12-06.json（卡牌）
 *  - tests/output/enemy-card-baseline-2026-12-06/*.png（不进仓库，人工对照）
 *
 * 用法：
 *   node node_modules/vite-node/vite-node.mjs scripts/capture-enemy-card-baseline-2026-12-06.mjs --cards
 *   node node_modules/vite-node/vite-node.mjs scripts/capture-enemy-card-baseline-2026-12-06.mjs --enemies
 *   （不带参数 = 两份都重捕）
 *
 * **敌人部分已冻结：没有作者书面同意，不要跑 `--enemies` 或不带参数。**
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import '../tests/setup-fonts';
import {
  CARD_SAMPLES,
  hashCanvas,
  loadCardStore,
  loadEnemyStore,
} from '../tests/enemy-card-fixtures';
import { ENEMIES } from '../src/data/enemies';
import { renderBleedPage, renderDesign, renderPunch } from '../src/core/render-canvas';
import { renderActionCard, renderActionExport } from '../src/core/action/renderer';
import { renderArtifactCard, renderCardTrim, renderSpellCard, renderUnitCard } from '../src/core/cards/renderer';

const OUT_ENEMIES = 'tests/baseline/enemies-design-2026-12-06.json';
const OUT_CARDS = 'tests/baseline/cards-design-2026-12-06.json';
const OUT_DIR = 'tests/output/enemy-card-baseline-2026-12-06';
const create = (w, h) => createCanvas(w, h);
const ONLY_ENEMIES = process.argv.includes('--enemies');
const ONLY_CARDS = process.argv.includes('--cards');
const DO_ENEMIES = ONLY_ENEMIES || !ONLY_CARDS;
const DO_CARDS = ONLY_CARDS || !ONLY_ENEMIES;
fs.mkdirSync(OUT_DIR, { recursive: true });

function capture(name, canvas, warnings) {
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), canvas.toBuffer('image/png'));
  return { width: canvas.width, height: canvas.height, sha256: hashCanvas(canvas), warnings };
}

const enemyStore = await loadEnemyStore(ENEMIES);
const cardStore = await loadCardStore();

const enemyBaseline = {
  date: '2026-12-06',
  purpose:
    '敌人分层 PSD 重构前的逐像素基线；把渲染器拆成共享 draw-ops 后必须完全一致。' +
    '敌人部分已冻结，只有作者书面同意才允许重跑本脚本的 --enemies。',
  hash: 'sha256（RGBA 字节，含 alpha）',
  enemies: [],
};

const cardBaseline = {
  date: '2026-12-06',
  purpose:
    '卡牌（行动/法术/神器/部队）逐像素基线；有意改视觉后可用 --cards 只重捕这一份。',
  hash: 'sha256（RGBA 字节，含 alpha）',
  cards: { action: [], spell: [], artifact: [], unit: [] },
};

if (DO_ENEMIES) {
for (const record of ENEMIES) {
  const design = renderDesign(record, enemyStore, create);
  const bleed = renderBleedPage(record, enemyStore, create);
  const punch = renderPunch(record, enemyStore, { mode: 'cut', dpi: 300 }, create);
  enemyBaseline.enemies.push({
    id: record.id,
    number: record.number,
    name: record.name,
    record,
    renders: {
      design: capture(`${record.number}_design`, design.canvas, design.warnings),
      bleed: capture(`${record.number}_bleed`, bleed.canvas, bleed.warnings),
      punch: capture(`${record.number}_punch`, punch.canvas, punch.warnings),
    },
  });
  console.log(`enemy ${record.number} ${record.name}: design ${design.warnings.length} / bleed ${bleed.warnings.length} / punch ${punch.warnings.length} warnings`);
}
}

if (DO_CARDS) {
for (const record of CARD_SAMPLES.action) {
  const design = renderActionCard(record, cardStore, create);
  const trim = renderActionExport(record, cardStore, 'trim', create);
  cardBaseline.cards.action.push({
    id: record.id,
    number: record.number,
    title: record.title,
    record,
    renders: {
      design: capture(`action_${record.number}_design`, design.canvas, design.warnings),
      trim: capture(`action_${record.number}_trim`, trim.canvas, trim.warnings),
    },
  });
  console.log(`action ${record.number} ${record.title}: ${design.warnings.length} warnings`);
}
}

if (DO_CARDS) {
for (const record of CARD_SAMPLES.spell) {
  const design = renderSpellCard(record, create, cardStore);
  const trim = renderCardTrim('spell', record, create, cardStore);
  cardBaseline.cards.spell.push({
    id: record.id,
    number: record.number,
    title: record.title,
    record,
    renders: {
      design: capture(`spell_${record.number}_design`, design.canvas, design.warnings),
      trim: capture(`spell_${record.number}_trim`, trim.canvas, trim.warnings),
    },
  });
}
}

if (DO_CARDS) {
for (const record of CARD_SAMPLES.artifact) {
  const design = renderArtifactCard(record, create, cardStore);
  const trim = renderCardTrim('artifact', record, create, cardStore);
  cardBaseline.cards.artifact.push({
    id: record.id,
    number: record.number,
    title: record.title,
    record,
    renders: {
      design: capture(`artifact_${record.number}_design`, design.canvas, design.warnings),
      trim: capture(`artifact_${record.number}_trim`, trim.canvas, trim.warnings),
    },
  });
}
}

if (DO_CARDS) {
for (const record of CARD_SAMPLES.unit) {
  const design = renderUnitCard(record, create, cardStore);
  const trim = renderCardTrim('unit', record, create, cardStore);
  cardBaseline.cards.unit.push({
    id: record.id,
    number: record.number,
    title: record.title,
    record,
    renders: {
      design: capture(`unit_${record.number}_design`, design.canvas, design.warnings),
      trim: capture(`unit_${record.number}_trim`, trim.canvas, trim.warnings),
    },
  });
}
}

if (DO_ENEMIES) {
  fs.writeFileSync(OUT_ENEMIES, `${JSON.stringify(enemyBaseline, null, 2)}\n`, 'utf8');
  console.log(`敌人基线写入 ${OUT_ENEMIES}（${enemyBaseline.enemies.length} 条）`);
}
if (DO_CARDS) {
  fs.writeFileSync(OUT_CARDS, `${JSON.stringify(cardBaseline, null, 2)}\n`, 'utf8');
  console.log(
    `卡牌基线写入 ${OUT_CARDS}（行动 ${cardBaseline.cards.action.length} / 法术 ${cardBaseline.cards.spell.length} / 神器 ${cardBaseline.cards.artifact.length} / 部队 ${cardBaseline.cards.unit.length}）`,
  );
}
