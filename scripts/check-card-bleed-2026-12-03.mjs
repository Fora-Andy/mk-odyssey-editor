import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples.ts';
import { renderArtifactCard, renderCardTrim, renderSpellCard, renderUnitCard } from '../src/core/cards/renderer.ts';
import { CARD_LEVELS, LEVEL_BADGE_ASSET, PORTRAIT_SIZE, SPELL_BACKGROUND_ASSET, SPELL_SIZE, TIMING_ASSET } from '../src/core/cards/template.ts';
import { ACTION_SAMPLES } from '../src/data/actions.ts';
import { renderActionCard } from '../src/core/action/renderer.ts';
import { ACTION_SIZE } from '../src/core/action/template.ts';
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch {}
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch {}
const create = (w, h) => createCanvas(w, h);
const map = new Map();
for (const level of CARD_LEVELS) map.set(LEVEL_BADGE_ASSET[level], await loadImage(path.join('public/assets', LEVEL_BADGE_ASSET[level])));
for (const a of Object.values(SPELL_BACKGROUND_ASSET)) map.set(a, await loadImage(path.join('public/assets', a)));
for (const a of Object.values(TIMING_ASSET)) map.set(a, await loadImage(path.join('public/assets', a)));
const assets = { get: (p) => map.get(p) };

function edgeReport(canvas) {
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;
  const px = (x, y) => { const d = ctx.getImageData(x, y, 1, 1).data; return [d[0], d[1], d[2], d[3]]; };
  const ring = [];
  for (let x = 0; x < W; x += 8) ring.push(px(x, 0), px(x, H - 1));
  for (let y = 0; y < H; y += 8) ring.push(px(0, y), px(W - 1, y));
  const opaque = ring.filter((p) => p[3] > 250).length;
  const white = ring.filter((p) => p[3] > 250 && p[0] > 250 && p[1] > 250 && p[2] > 250).length;
  const transparent = ring.filter((p) => p[3] < 8).length;
  return { samples: ring.length, opaque, white, transparent };
}
const report = [];
const spell = SPELL_SAMPLES.find((s) => s.category === 'dual') ?? SPELL_SAMPLES[0];
const r1 = renderSpellCard(spell, create, assets);
report.push(['法术卡', r1.canvas.width, r1.canvas.height, edgeReport(r1.canvas)]);
const r2 = renderArtifactCard(ARTIFACT_SAMPLES[0], create, assets);
report.push(['神器卡', r2.canvas.width, r2.canvas.height, edgeReport(r2.canvas)]);
const r3 = renderUnitCard(UNIT_SAMPLES[0], create, assets);
report.push(['部队卡', r3.canvas.width, r3.canvas.height, edgeReport(r3.canvas)]);
const action = ACTION_SAMPLES[0];
const r4 = renderActionCard(action, assets, create);
report.push(['行动卡', r4.canvas.width, r4.canvas.height, edgeReport(r4.canvas)]);
const trim = renderCardTrim('spell', spell, create, assets);
report.push(['法术卡裁切', trim.canvas.width, trim.canvas.height, edgeReport(trim.canvas)]);
for (const [name, w, h, edge] of report) console.log(name, `${w}x${h}`, `边缘采样 ${edge.samples}: 不透明 ${edge.opaque} / 纯白 ${edge.white} / 透明 ${edge.transparent}`);

