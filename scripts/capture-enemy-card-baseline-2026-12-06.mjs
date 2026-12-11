/**
 * 2026-12-06 敌人 / 卡牌分层 PSD 施工第 1 步：在重构渲染器之前固化逐像素基线。
 *
 * 产物：
 *  - tests/baseline/enemy-card-design-2026-12-06.json（进仓库，sha256 + 记录本身）
 *  - tests/output/enemy-card-baseline-2026-12-06/*.png（不进仓库，人工对照）
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/capture-enemy-card-baseline-2026-12-06.mjs
 *
 * 只有在确认视觉变化是有意为之以后才允许重跑本脚本覆盖基线。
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

const OUT_JSON = 'tests/baseline/enemy-card-design-2026-12-06.json';
const OUT_DIR = 'tests/output/enemy-card-baseline-2026-12-06';
const create = (w, h) => createCanvas(w, h);
fs.mkdirSync(OUT_DIR, { recursive: true });

function capture(name, canvas, warnings) {
  fs.writeFileSync(path.join(OUT_DIR, `${name}.png`), canvas.toBuffer('image/png'));
  return { width: canvas.width, height: canvas.height, sha256: hashCanvas(canvas), warnings };
}

const enemyStore = await loadEnemyStore(ENEMIES);
const cardStore = await loadCardStore();

const baseline = {
  date: '2026-12-06',
  purpose:
    '敌人/卡牌分层 PSD 重构前的逐像素基线；把渲染器拆成共享 draw-ops 后必须完全一致。' +
    '只有确认视觉变化是有意为之，才允许重跑 scripts/capture-enemy-card-baseline-2026-12-06.mjs 覆盖。',
  hash: 'sha256（RGBA 字节，含 alpha）',
  enemies: [],
  cards: { action: [], spell: [], artifact: [], unit: [] },
};

for (const record of ENEMIES) {
  const design = renderDesign(record, enemyStore, create);
  const bleed = renderBleedPage(record, enemyStore, create);
  const punch = renderPunch(record, enemyStore, { mode: 'cut', dpi: 300 }, create);
  baseline.enemies.push({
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

for (const record of CARD_SAMPLES.action) {
  const design = renderActionCard(record, cardStore, create);
  const trim = renderActionExport(record, cardStore, 'trim', create);
  baseline.cards.action.push({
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

for (const record of CARD_SAMPLES.spell) {
  const design = renderSpellCard(record, create, cardStore);
  const trim = renderCardTrim('spell', record, create, cardStore);
  baseline.cards.spell.push({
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

for (const record of CARD_SAMPLES.artifact) {
  const design = renderArtifactCard(record, create, cardStore);
  const trim = renderCardTrim('artifact', record, create, cardStore);
  baseline.cards.artifact.push({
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

for (const record of CARD_SAMPLES.unit) {
  const design = renderUnitCard(record, create, cardStore);
  const trim = renderCardTrim('unit', record, create, cardStore);
  baseline.cards.unit.push({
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

fs.writeFileSync(OUT_JSON, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
console.log(`基线写入 ${OUT_JSON}`);
console.log(
  `样本：敌人 ${baseline.enemies.length}，行动 ${baseline.cards.action.length}，法术 ${baseline.cards.spell.length}，神器 ${baseline.cards.artifact.length}，部队 ${baseline.cards.unit.length}`,
);
