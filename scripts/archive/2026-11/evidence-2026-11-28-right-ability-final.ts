/**
 * 2026-11-28 二期证据：作者新规则（统一缩放 + 倾斜第一项 + 对称 ±28° + 安全区）。
 *
 * 作者第二张截图状态：护甲 1、冰抗＋物抗（2 枚防御）、刺杀→迅捷→残暴、无底部、无底图。
 * 保存真实记录 JSON、求解器输出、最终 VM、461／378、凸包调试图、与作者截图的同裁切对照，
 * 以及 1／2／3 项的整体缩放、自动／手工 overrides 边界。
 *
 * 用法：npx vite-node scripts/archive/2026-11/evidence-2026-11-28-right-ability-final.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign, renderPunch } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS, getIcon } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import {
  circleGapOfBounds,
  containRect,
  CUT_RADIUS,
  DESIGN_CENTER,
  shapeCoveredRatio,
  shapeOverlapRatio,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import {
  ABILITY_CONTENT_OCCLUSION,
  ABILITY_PAIR_OVERLAP,
  ABILITY_REFERENCE,
  RIGHT_ABILITY_HALF_ANGLE,
  RIGHT_ABILITY_SAFE_ZONE,
  solveRightAbilityLayout,
} from '../../../src/types/enemy/ability-geometry';
import type { Box } from '../../../src/core/geometry';
import type { EnemyRecord, Placement } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = path.resolve('.');
const ROOT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-28_右侧能力续修施工');
const OUT = path.join(ROOT, '05_二期统一尺度');
const AUTHOR_SHOT = path.join(ROOT, '作者反馈_二期_2026-11-28.png');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');

const images = new Map<string, unknown>();
for (const asset of new Set([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
])) {
  try { images.set(asset, await loadImage(path.join(PROJECT, 'public/assets', asset))); } catch { /* 渲染器报告 */ }
}
const store: AssetStore = { get: (asset) => images.get(asset) as never };
const factory = (width: number, height: number) => createCanvas(width, height);
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;
const round = (value: number) => Math.round(value * 1000) / 1000;
const boxOf = (p: Box) => ({ x: round(p.x), y: round(p.y), width: round(p.width), height: round(p.height) });

/** 作者第二张截图可读状态：2 枚防御（冰/物抗）、刺杀→迅捷→残暴。 */
function authorState(options: { overrides?: EnemyRecord['overrides']; layoutMode?: EnemyRecord['layoutMode'] } = {}): EnemyRecord {
  return {
    ...clone(GHOST),
    id: 'author-state-2026-11-28-b',
    number: '—',
    name: '作者二期状态',
    armour: { value: 1, variant: 'none' },
    attacks: [{ element: 'physical', value: 2, abilities: [] }],
    attackAbilities: ['ability.assassinate', 'ability.fast', 'ability.brutal'],
    defence: { resistances: ['ice', 'physical'], abilities: [] },
    rewards: {},
    summons: [],
    overrides: options.overrides,
    layoutMode: options.layoutMode,
    art: undefined,
  };
}

function rightAbilities(vm: { placements: Placement[] }): Placement[] {
  return vm.placements
    .filter((p) => /^attackAbility\.\d+$/.test(p.key))
    .sort((a, b) => Number(a.key.slice(14)) - Number(b.key.slice(14)));
}

async function alphaOf(iconId: string, target: Box): Promise<Uint8ClampedArray | undefined> {
  const icon = getIcon(iconId);
  if (!icon) return undefined;
  const img = await loadImage(path.join(PROJECT, 'public/assets', icon.asset));
  const canvas = createCanvas(461, 461);
  const ctx = canvas.getContext('2d');
  const draw = containRect({ width: img.width, height: img.height }, target);
  ctx.drawImage(img, draw.x, draw.y, draw.width, draw.height);
  return ctx.getImageData(0, 0, 461, 461).data;
}
async function opaqueStats(a: Placement, b: Placement) {
  const alphaA = await alphaOf(a.iconId, a);
  const alphaB = await alphaOf(b.iconId, b);
  if (!alphaA || !alphaB) return undefined;
  let pixels = 0, soft = 0, ge96 = 0, ge160 = 0, maxMin = 0;
  for (let k = 3; k < alphaA.length; k += 4) {
    if (!alphaA[k] || !alphaB[k]) continue;
    pixels += 1;
    const min = Math.min(alphaA[k], alphaB[k]);
    if (min < 64) soft += 1;
    if (min >= 96) ge96 += 1;
    if (min >= 160) ge160 += 1;
    if (min > maxMin) maxMin = min;
  }
  return {
    shapeOverlap: round(shapeOverlapRatio(
      visibleBoundsOf(a.iconId, a)!,
      visibleBoundsOf(b.iconId, b)!,
    )),
    overlapPixels: pixels,
    softUnder64: soft,
    minAlphaGE96: ge96,
    minAlphaGE160: ge160,
    maxMinAlpha: maxMin,
  };
}

interface CaseResult {
  record: EnemyRecord;
  finalPlacements: Placement[];
  solver: ReturnType<typeof solveRightAbilityLayout>;
  vmIssues: NonNullable<ReturnType<typeof buildEnemyViewModel>['vm']['layoutIssues']>;
  warnings: string[];
  metrics: Record<string, unknown>;
  canvas: ReturnType<typeof createCanvas>;
}

async function analyze(record: EnemyRecord): Promise<CaseResult> {
  const { vm, warnings } = buildEnemyViewModel(record);
  const finals = rightAbilities(vm);
  const solver = solveRightAbilityLayout(record.attackAbilities);
  const shapes = finals.map((p) => ({ p, bounds: visibleBoundsOf(p.iconId, p)! }));
  const scales = finals.map((p) => round(p.width / ABILITY_REFERENCE[p.iconId].width));
  const pairs: Record<string, number> = {};
  const opaque: Record<string, unknown> = {};
  for (let i = 0; i < shapes.length; i += 1) {
    for (let j = i + 1; j < shapes.length; j += 1) {
      const key = `${shapes[i].p.key}+${shapes[j].p.key}`;
      pairs[key] = round(shapeOverlapRatio(shapes[i].bounds, shapes[j].bounds));
      if (i === 0) opaque[`${shapes[i].p.iconId}+${shapes[j].p.iconId}`] = await opaqueStats(shapes[i].p, shapes[j].p);
    }
  }
  const safeZone = Math.max(0, ...shapes.map(({ bounds }) =>
    Math.max(0, ...RIGHT_ABILITY_SAFE_ZONE.map((o) => shapeCoveredRatio(bounds, o.bounds)))));
  const actualOcclusion = (() => {
    const targets = vm.placements.filter((p) => /^(?:armour(?:\.second)?|def\.\d+|fakeCity\..+|resist\.\d+|renown|infamy|reputation|sect|web)$/.test(p.key));
    let max = 0;
    for (const { bounds } of shapes) {
      for (const target of targets) {
        const targetBounds = visibleBoundsOf(target.iconId, target);
        if (targetBounds) max = Math.max(max, shapeCoveredRatio(bounds, targetBounds));
      }
    }
    return round(max);
  })();
  const design = renderDesign(record, store, factory);
  return {
    record,
    finalPlacements: finals,
    solver,
    vmIssues: vm.layoutIssues ?? [],
    warnings: [...new Set([...warnings, ...design.warnings])],
    metrics: {
      scales,
      uniformScale: scales.every((s) => Math.abs(s - scales[0]) < 1e-6),
      angles: solver.placements.map((p) => p.angle),
      centers: shapes.map(({ bounds }) => ({ x: round(bounds.center.x), y: round(bounds.center.y) })),
      circleGaps: shapes.map(({ bounds }) => round(circleGapOfBounds(bounds))),
      pairs,
      opaque,
      safeZoneOcclusion: round(safeZone),
      actualOcclusion,
      solverEqualsFinal: solver.placements.every((p, i) => finals[i] && ['x', 'y', 'width', 'height'].every((key) =>
        Math.abs((p.box as unknown as Record<string, number>)[key] - (finals[i] as unknown as Record<string, number>)[key]) < 1e-6)),
      z: finals.map((p) => p.z),
    },
    canvas: design.canvas,
  };
}

function saveCanvas(canvas: ReturnType<typeof createCanvas>, file: string) {
  fs.writeFileSync(path.join(OUT, file), canvas.toBuffer('image/png'));
}

function hullOverlay(result: CaseResult) {
  const canvas = createCanvas(461, 461);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(result.canvas, 0, 0);
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.setLineDash([6, 4]);
  ctx.beginPath(); ctx.moveTo(0, DESIGN_CENTER); ctx.lineTo(461, DESIGN_CENTER); ctx.stroke();
  ctx.setLineDash([]);
  ctx.strokeStyle = 'rgba(255,60,60,0.95)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.arc(DESIGN_CENTER, DESIGN_CENTER, CUT_RADIUS, 0, Math.PI * 2); ctx.stroke();
  for (const p of result.finalPlacements) {
    const bounds = visibleBoundsOf(p.iconId, p);
    if (!bounds) continue;
    ctx.strokeStyle = 'rgba(255,220,0,0.95)'; ctx.lineWidth = 1;
    ctx.strokeRect(bounds.rect.x, bounds.rect.y, bounds.rect.width, bounds.rect.height);
    ctx.strokeStyle = 'rgba(0,255,220,0.95)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    bounds.hull.forEach((point, index) => { if (index === 0) ctx.moveTo(point.x, point.y); else ctx.lineTo(point.x, point.y); });
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = 'rgba(0,0,0,0.65)'; ctx.fillRect(bounds.rect.x + 3, bounds.rect.y + 3, 80, 18);
    ctx.fillStyle = '#fff'; ctx.font = '12px "Microsoft YaHei"';
    ctx.fillText(`${p.key} ${p.iconId.replace('ability.', '')}`, bounds.rect.x + 5, bounds.rect.y + 16);
  }
  ctx.restore();
  return canvas;
}

/** 作者第二张截图：品红圆拟合 center=(157.34,361.5)，半径 360.87。 */
const AUTHOR_SCALE = 360.87 / 226;
const AUTHOR_CX = 157.34;
const AUTHOR_CY = 361.5;
function authorCrop(design: ReturnType<typeof createCanvas>) {
  const canvas = createCanvas(542, 756);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1b1b1c'; ctx.fillRect(0, 0, 542, 756);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    design,
    AUTHOR_CX - AUTHOR_SCALE * DESIGN_CENTER,
    AUTHOR_CY - AUTHOR_SCALE * DESIGN_CENTER,
    461 * AUTHOR_SCALE,
    461 * AUTHOR_SCALE,
  );
  return canvas;
}

const authorAuto = await analyze(authorState());
const legacyOverride = [{ key: 'attackAbility.0', x: 311, y: 237, width: 100, height: 103 }];
const authorLegacyAuto = await analyze(authorState({ overrides: legacyOverride }));
const authorLegacyManual = await analyze(authorState({ overrides: legacyOverride, layoutMode: 'manual' }));
const punch = renderPunch(authorState(), store, { mode: 'cut', dpi: 300 }, factory);

// 1／2／3 项整体缩放（作者选择的“按数量放大”）
const countScales: { count: number; scale: number; angles: number[]; centers: unknown[] }[] = [];
for (const count of [1, 2, 3]) {
  const record = authorState();
  record.attackAbilities = ['ability.assassinate', 'ability.fast', 'ability.brutal'].slice(0, count);
  const { vm } = buildEnemyViewModel(record);
  const abilities = rightAbilities(vm);
  countScales.push({
    count,
    scale: round(abilities[0].width / ABILITY_REFERENCE[abilities[0].iconId].width),
    angles: solveRightAbilityLayout(record.attackAbilities).placements.map((p) => p.angle),
    centers: abilities.map((p) => visibleBoundsOf(p.iconId, p)?.center),
  });
}

const report = {
  authorStateRead: {
    armour: 1, resistances: ['ice', 'physical'],
    attackAbilities: ['ability.assassinate', 'ability.fast', 'ability.brutal'],
    bottom: '作者第二张截图裁切内无名望／声誉／派系／召唤；按空处理',
    art: '无底图',
    source: '作者第二张截图（作者反馈_二期_2026-11-28.png）',
  },
  standard: {
    halfAngle: RIGHT_ABILITY_HALF_ANGLE,
    safeZoneObstacles: RIGHT_ABILITY_SAFE_ZONE.length,
    pairLimit: ABILITY_PAIR_OVERLAP,
    contentOcclusion: ABILITY_CONTENT_OCCLUSION,
    countScales,
  },
  noOverride: {
    metrics: authorAuto.metrics,
    solver: {
      scale: authorAuto.solver.scale,
      issues: authorAuto.solver.issues,
      placements: authorAuto.solver.placements.map((p) => ({ iconId: p.iconId, angle: p.angle, mode: p.mode, ...boxOf(p.box) })),
    },
    finalPlacements: authorAuto.finalPlacements.map((p) => ({ key: p.key, iconId: p.iconId, z: p.z, ...boxOf(p) })),
    vmIssues: authorAuto.vmIssues,
    warnings: authorAuto.warnings,
  },
  legacyOverrideAuto: {
    metrics: authorLegacyAuto.metrics,
    vmIssues: authorLegacyAuto.vmIssues,
    warnings: authorLegacyAuto.warnings,
  },
  legacyOverrideManual: {
    metrics: authorLegacyManual.metrics,
    vmIssues: authorLegacyManual.vmIssues,
    warnings: authorLegacyManual.warnings,
  },
  punch: { size: punch.canvas.width, warnings: punch.warnings },
};

fs.writeFileSync(path.join(OUT, '作者二期状态_记录.json'), JSON.stringify(authorState(), null, 2));
fs.writeFileSync(path.join(OUT, '作者二期状态_带旧覆盖_自动记录.json'), JSON.stringify(authorState({ overrides: legacyOverride }), null, 2));
fs.writeFileSync(path.join(OUT, '作者二期状态_带旧覆盖_手工记录.json'), JSON.stringify(authorState({ overrides: legacyOverride, layoutMode: 'manual' }), null, 2));
fs.writeFileSync(path.join(OUT, '作者二期状态_求解与最终VM.json'), JSON.stringify(report, null, 2));

saveCanvas(authorAuto.canvas, '作者二期状态_461.png');
saveCanvas(hullOverlay(authorAuto), '作者二期状态_凸包调试.png');
saveCanvas(punch.canvas, '作者二期状态_378.png');
saveCanvas(authorLegacyAuto.canvas, '作者二期状态_带旧覆盖_自动_461.png');
saveCanvas(authorLegacyManual.canvas, '作者二期状态_带旧覆盖_手工_461.png');

const crop = authorCrop(authorAuto.canvas);
saveCanvas(crop, '作者二期状态_同裁切_当前.png');
const shot = await loadImage(AUTHOR_SHOT);
const compare = createCanvas(shot.width * 2 + 12, shot.height);
const cctx = compare.getContext('2d');
cctx.fillStyle = '#111214'; cctx.fillRect(0, 0, compare.width, compare.height);
cctx.drawImage(shot, 0, 0);
cctx.drawImage(crop, shot.width + 12, 0);
cctx.fillStyle = 'rgba(0,0,0,0.62)'; cctx.fillRect(0, 0, 270, 30); cctx.fillRect(shot.width + 12, 0, 270, 30);
cctx.fillStyle = '#fff'; cctx.font = '16px "Microsoft YaHei"';
cctx.fillText('作者第二张截图', 8, 21);
cctx.fillText('统一尺度 + 倾斜对称模板', shot.width + 20, 21);
saveCanvas(compare, '对照_作者二期截图与当前.png');

console.log(JSON.stringify({
  standard: report.standard,
  noOverride: {
    scale: authorAuto.metrics.scales,
    angles: authorAuto.metrics.angles,
    centers: authorAuto.metrics.centers,
    pairs: authorAuto.metrics.pairs,
    opaque: authorAuto.metrics.opaque,
    safeZoneOcclusion: authorAuto.metrics.safeZoneOcclusion,
    actualOcclusion: authorAuto.metrics.actualOcclusion,
    solverEqualsFinal: authorAuto.metrics.solverEqualsFinal,
    issues: authorAuto.vmIssues.length,
    warnings: authorAuto.warnings,
  },
  legacyAuto: { issues: authorLegacyAuto.vmIssues.length, warnings: authorLegacyAuto.warnings },
  legacyManual: { issues: authorLegacyManual.vmIssues.map((i) => i.reason), warnings: authorLegacyManual.warnings },
  output: OUT,
}, null, 2));
