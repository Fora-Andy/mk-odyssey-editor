/**
 * 2026-11-30 法术时机：基本效果 / 强力效果各自最多 2 个（各自左侧一列）。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-11/render-spell-timings-2026-11-30.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderSpellCard } from '../../../src/core/cards/renderer';
import { SPELL_BACKGROUND_ASSET, TIMING_ASSET } from '../../../src/core/cards/template';
import { SPELL_SAMPLES } from '../../../src/core/cards/samples';
import { withPngDpiBytes } from '../../../src/core/png-dpi';
import type { CardAssetStore } from '../../../src/core/cards/renderer';
import type { TimingIcon } from '../../../src/core/cards/types';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-30_法术两段时机');
fs.mkdirSync(OUT, { recursive: true });

GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch { /* 可选 */ }
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
GlobalFonts.registerFromPath('public/assets/fonts/Bangle-Normal.ttf', 'Bangle Normal');

const assets = new Map<string, unknown>();
for (const asset of [...Object.values(SPELL_BACKGROUND_ASSET), ...Object.values(TIMING_ASSET)]) {
  try { assets.set(asset, await loadImage(path.join(ROOT, 'public/assets', asset))); } catch { /* 渲染器报告 */ }
}
const store: CardAssetStore = { get: (p) => assets.get(p) as never };
const factory = (w: number, h: number) => createCanvas(w, h);

const cases: { file: string; sample: number; basic: TimingIcon[]; power: TimingIcon[] }[] = [
  { file: '法术_基本2_强力2_红白_822.png', sample: 4, basic: ['combat', 'movement'], power: ['combat', 'special'] },
  { file: '法术_基本1_强力1_红白_822.png', sample: 4, basic: ['combat'], power: ['special'] },
  { file: '法术_基本2_强力1_黑夜_822.png', sample: 0, basic: ['combat', 'heal'], power: ['combat'] },
];

const report: unknown[] = [];
for (const item of cases) {
  const record = { ...SPELL_SAMPLES[item.sample], timings: item.basic, powerTimings: item.power };
  const result = renderSpellCard(record, factory, store);
  fs.writeFileSync(path.join(OUT, item.file), withPngDpiBytes(result.canvas.toBuffer('image/png'), 300));
  report.push({ file: item.file, warnings: result.warnings, basic: item.basic, power: item.power });
}

console.log(JSON.stringify({ out: OUT, cases: report }, null, 2));
