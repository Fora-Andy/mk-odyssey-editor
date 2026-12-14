/**
 * 2026-11-27 续修：混合攻击解叠 + 右侧水平中轴 视觉验收图。
 *
 * 输出：docs/00_冲压预览/2026-11-27_混合攻击与中轴续修/
 *   - 五种混合攻击：旧通用密排 vs 当前自动（461 + 378），附可见凸包与数字保护区辅助线；
 *   - 签名组合的“通用求解路径”诊断（仅辅助图）；
 *   - 右侧 1／2／3 项能力：y=230.5 中轴线、第 1 项可见中心标记、圆与凸包；
 *   - 65 中轴优先 + 明确 LayoutIssue；旧视觉标记 legacy；
 *   - 三物理、13／68／75 回归。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-2026-11-27-axis-evidence.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { importFactTable } from '../../../src/core/import/factTable';
import { renderDesign, renderPunch } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import {
  boxForVisibleCenter,
  CUT_RADIUS,
  DESIGN_CENTER,
  numberBoundsOf,
  SAFE_RADIUS,
  visibleBoundsOf,
} from '../../../src/core/geometry';
import { ATTACK_ICON, ATTACK_REFERENCE, genericAttackLayout } from '../../../src/types/enemy/attack-geometry';
import { solveRightAbilityLayout } from '../../../src/types/enemy/ability-geometry';
import type { AttackElement, EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_混合攻击与中轴续修');
const CSV = 'F:/dsh/MK/奥德赛/MK敌人数据_事实列_2026-11-17.csv';
const FONT_ZH = 'Microsoft YaHei';

GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', FONT_ZH);
GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);

fs.mkdirSync(OUT, { recursive: true });

const ASSET_ROOT = path.join(PROJECT, 'public/assets');
const images = new Map<string, unknown>();
const assetPaths = new Set<string>([
  ...Object.values(ICONS).map((i) => i.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
  'enemy/base/01_ghost.png',
]);
for (let n = 1; n <= 110; n += 1) assetPaths.add(`enemy/base/imported/${String(n).padStart(2, '0')}.png`);
for (const asset of assetPaths) {
  try {
    images.set(asset, await loadImage(path.join(ASSET_ROOT, asset)));
  } catch {
    /* 缺图忽略 */
  }
}
const store: AssetStore = { get: (p) => images.get(p) as never };

const imported = importFactTable(fs.readFileSync(CSV, 'utf8'));
const importedByNumber = new Map(imported.records.map((r) => [r.number, r]));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function baseRecord(): EnemyRecord {
  const r = clone(GHOST);
  delete r.overrides;
  delete r.slotIcons;
  delete r.decorations;
  r.attacks = [];
  r.attackAbilities = [];
  r.defence = { resistances: [], abilities: [] };
  r.rewards = {};
  r.summons = [];
  return r;
}

interface Render {
  design: any;
  cut: any;
  warnings: string[];
  issues: string[];
}

function renderRecord(record: EnemyRecord): Render {
  const { vm, warnings } = buildEnemyViewModel(record);
  const design = renderDesign(record, store, (w, h) => createCanvas(w, h));
  const cut = renderPunch(record, store, { mode: 'cut', dpi: 300 }, (w, h) => createCanvas(w, h));
  return {
    design: design.canvas,
    cut: cut.canvas,
    warnings: [...warnings, ...design.warnings],
    issues: (vm.layoutIssues ?? []).map((i) => `${i.key}: ${i.reason}`),
  };
}

function writePng(canvas: any, name: string): void {
  fs.writeFileSync(path.join(OUT, name), canvas.toBuffer('image/png'));
}

function label(ctx: any, text: string, x: number, y: number, size = 20, color = '#f2e6c8'): void {
  ctx.save();
  ctx.font = `${size}px "${FONT_ZH}"`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.fillText(text, x, y);
  ctx.restore();
}

function strip(items: { canvas: any; title: string }[], title: string): any {
  const gap = 12;
  const head = 40;
  const sub = 30;
  const width = items.reduce((sum, item) => sum + item.canvas.width, 0) + (items.length - 1) * gap;
  const maxHeight = Math.max(...items.map((item) => item.canvas.height));
  const canvas = createCanvas(width, head + sub + maxHeight);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#1c1a17';
  ctx.fillRect(0, 0, width, head);
  label(ctx, title, 12, 9, 20);
  let x = 0;
  for (const item of items) {
    ctx.fillStyle = '#2a2620';
    ctx.fillRect(x, head, item.canvas.width, sub);
    label(ctx, item.title, x + 10, head + 6, 16, '#e8d9b0');
    ctx.drawImage(item.canvas, x, head + sub);
    x += item.canvas.width + gap;
  }
  return canvas;
}

function zoom(canvas: any, x: number, y: number, w: number, h: number, scale = 2): any {
  const out = createCanvas(Math.round(w * scale), Math.round(h * scale));
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, x, y, w, h, 0, 0, out.width, out.height);
  return out;
}

function drawCircles(ctx: any): void {
  ctx.save();
  ctx.setLineDash([8, 6]);
  ctx.strokeStyle = 'rgba(255,60,60,0.95)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(DESIGN_CENTER, DESIGN_CENTER, CUT_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,60,220,0.9)';
  ctx.beginPath();
  ctx.arc(DESIGN_CENTER, DESIGN_CENTER, SAFE_RADIUS, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function polygon(ctx: any, points: { x: number; y: number }[], color: string, width = 1.5): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  points.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
  ctx.closePath();
  ctx.stroke();
  ctx.restore();
}

function rect(ctx: any, box: { x: number; y: number; width: number; height: number }, color: string, width = 1.5): void {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.strokeRect(box.x, box.y, box.width, box.height);
  ctx.restore();
}

/** 攻击诊断：裁切圆/安全圆 + 可见凸包（青）+ 数字保护区（橙）。 */
function withAttackGuides(canvas: any, record: EnemyRecord): any {
  const out = createCanvas(canvas.width, canvas.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  drawCircles(ctx);
  const { vm } = buildEnemyViewModel(record);
  for (const p of vm.placements) {
    if (!/^attack\.\d+$/.test(p.key)) continue;
    const bounds = visibleBoundsOf(p.iconId, p);
    if (!bounds) continue;
    polygon(ctx, bounds.hull, 'rgba(0,220,255,0.95)');
    const number = numberBoundsOf(p.iconId, p, p.value);
    if (number) rect(ctx, number, 'rgba(255,170,0,0.95)');
  }
  return out;
}

/** 右侧能力诊断：裁切圆/安全圆 + y=230.5 中轴线 + 第 1 项可见中心红十字。 */
function withMiddleAxis(canvas: any, record: EnemyRecord): any {
  const out = createCanvas(canvas.width, canvas.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  drawCircles(ctx);

  ctx.save();
  ctx.setLineDash([10, 5]);
  ctx.strokeStyle = 'rgba(0,255,240,0.95)';
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  ctx.moveTo(20, DESIGN_CENTER);
  ctx.lineTo(441, DESIGN_CENTER);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = 'rgba(0,255,240,0.95)';
  ctx.font = `14px "${FONT_ZH}"`;
  ctx.fillText('y = 230.5（水平中轴）', 24, DESIGN_CENTER - 20);
  ctx.restore();

  const { vm } = buildEnemyViewModel(record);
  const abilities = vm.placements.filter((p) => /^attackAbility\.\d+$/.test(p.key));
  for (const p of abilities) {
    const bounds = visibleBoundsOf(p.iconId, p);
    if (!bounds) continue;
    polygon(ctx, bounds.hull, 'rgba(0,220,255,0.95)');
  }
  const first = abilities[0];
  if (first) {
    const bounds = visibleBoundsOf(first.iconId, first)!;
    const { x, y } = bounds.center;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,40,40,1)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x - 9, y);
    ctx.lineTo(x + 9, y);
    ctx.moveTo(x, y - 9);
    ctx.lineTo(x, y + 9);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,80,80,1)';
    ctx.font = `13px "${FONT_ZH}"`;
    ctx.fillText(`第1项中心 y=${y.toFixed(2)}`, x - 60, y + 12);
    ctx.restore();
  }
  return out;
}

function issueText(render: Render): string {
  return render.issues.length ? render.issues.join('；') : '无 LayoutIssue';
}

// ---------------------------------------------------------------------------
// 1) 五种混合攻击：旧通用密排 vs 当前自动
// ---------------------------------------------------------------------------
const MIXED: { elements: AttackElement[]; id: string; label: string }[] = [
  { elements: ['physical', 'fire', 'ice'], id: 'M1', label: '物理+火焰+寒冰' },
  { elements: ['fire', 'physical', 'ice'], id: 'M2', label: '火焰+物理+寒冰' },
  { elements: ['fire', 'ice', 'physical'], id: 'M3', label: '火焰+寒冰+物理' },
  { elements: ['fire', 'coldfire', 'ice'], id: 'M4', label: '火焰+冰火+寒冰' },
  { elements: ['physical', 'fire', 'coldfire'], id: 'M5', label: '物理+火焰+冰火' },
];

const OLD_Y: Record<number, number[]> = {
  2: [182, 287],
  3: [174, 257, 318],
};

function oldMixedOverrides(elements: AttackElement[]) {
  const n = elements.length;
  return elements.map((element, i) => {
    const iconId = ATTACK_ICON[element]!;
    const ref = ATTACK_REFERENCE[element][n] ?? ATTACK_REFERENCE[element][3];
    const box = boxForVisibleCenter(iconId, ref, { x: 95.5, y: OLD_Y[n][i] })!;
    return { key: `attack.${i}`, x: box.x, y: box.y, width: box.width, height: box.height };
  });
}

function mixedRecord(elements: AttackElement[], id: string, label: string): EnemyRecord {
  return {
    ...baseRecord(),
    id,
    number: id,
    name: label,
    attacks: elements.map((element, i) => ({
      element,
      value: i === 0 ? 2 : i === 1 ? 1 : 4,
      abilities: [],
    })),
  };
}

for (const item of MIXED) {
  const after = mixedRecord(item.elements, `axis-${item.id}`, item.label);
  const afterRender = renderRecord(after);
  const beforeRecord: EnemyRecord = { ...after, id: `${after.id}-old`, overrides: oldMixedOverrides(item.elements) };
  const beforeRender = renderRecord(beforeRecord);

  writePng(afterRender.design, `${item.id}_${item.label}_461.png`);
  writePng(afterRender.cut, `${item.id}_${item.label}_裁切378.png`);
  writePng(withAttackGuides(beforeRender.design, beforeRecord), `${item.id}_${item.label}_修复前_辅助线.png`);
  writePng(withAttackGuides(afterRender.design, after), `${item.id}_${item.label}_修复后_辅助线.png`);

  const panels = [
    { canvas: withAttackGuides(beforeRender.design, beforeRecord), title: '修复前：旧通用密排（x=95.5 同列）' },
    { canvas: withAttackGuides(afterRender.design, after), title: `修复后：当前自动（${issueText(afterRender)}）` },
  ];

  // 命中作者签名的组合，追加“通用求解路径”诊断：把 genericAttackLayout 的框作为
  // 显式 overrides 画出，仅用于证明通用算法也能解叠，不代表自动布局走该路径。
  const generic = genericAttackLayout(item.elements.map((element, i) => ({ element, value: i + 1 })));
  const usesSignature =
    afterRender.issues.length === 0 &&
    generic.boxes.some((box, i) => {
      const { vm } = buildEnemyViewModel(after);
      const placement = vm.placements.find((p) => p.key === `attack.${i}`);
      return placement && box && Math.abs(placement.x - box.x) > 0.5;
    });
  if (usesSignature) {
    const genericRecord: EnemyRecord = {
      ...after,
      id: `${after.id}-generic`,
      overrides: generic.boxes.map((box, i) => ({
        key: `attack.${i}`,
        x: box!.x,
        y: box!.y,
        width: box!.width,
        height: box!.height,
      })),
    };
    panels.push({
      canvas: withAttackGuides(renderRecord(genericRecord).design, genericRecord),
      title: '通用求解路径（诊断，非自动布局）',
    });
  }

  writePng(strip(panels, `${item.id} ${item.label}：混合攻击解叠`), `${item.id}_${item.label}_对照.png`);
}

// ---------------------------------------------------------------------------
// 2) 右侧 1／2／3 项能力：水平中轴
// ---------------------------------------------------------------------------
const ABILITY_CASES: { id: string; label: string; icons: string[] }[] = [
  { id: 'A1', label: '1项_迅捷', icons: ['ability.fast'] },
  { id: 'A2', label: '2项_迅捷+残暴', icons: ['ability.fast', 'ability.brutal'] },
  { id: 'A3', label: '3项_迅捷+残暴+笨重', icons: ['ability.fast', 'ability.brutal', 'ability.heavy'] },
  { id: 'A4', label: '3项_煽动+残暴+笨重', icons: ['ability.incite', 'ability.brutal', 'ability.heavy'] },
  { id: 'A5', label: '3项_刺杀+偷窃+进化', icons: ['ability.assassinate', 'ability.steal', 'ability.evolve'] },
  { id: 'A6', label: '3项_吸血+煽动+偷窃', icons: ['ability.vampire', 'ability.incite', 'ability.steal'] },
];

for (const item of ABILITY_CASES) {
  const record: EnemyRecord = { ...baseRecord(), id: `axis-${item.id}`, number: item.id, name: item.label, attackAbilities: item.icons };
  const render = renderRecord(record);
  writePng(render.design, `${item.id}_${item.label}_461.png`);
  writePng(render.cut, `${item.id}_${item.label}_裁切378.png`);
  writePng(withMiddleAxis(render.design, record), `${item.id}_${item.label}_中轴辅助线.png`);

  // 打印求解结果，供报告引用
  const { placements, issues } = solveRightAbilityLayout(item.icons);
  console.log(
    item.id,
    placements.map((p) => `${p.slot}@${p.angle}° y=${p.center.y.toFixed(2)}`).join(' / '),
    issues.length ? issues : '',
  );
}

writePng(
  strip(
    ABILITY_CASES.slice(0, 3).map((item) => {
      const record: EnemyRecord = {
        ...baseRecord(),
        id: `axis-${item.id}`,
        number: item.id,
        name: item.label,
        attackAbilities: item.icons,
      };
      return {
        canvas: withMiddleAxis(renderRecord(record).design, record),
        title: `${item.label}（红十字=第 1 项可见中心）`,
      };
    }),
    '右侧能力 1／2／3 项：第 1 项严格落在 y=230.5 水平中轴',
  ),
  'A_中轴_1-2-3项.png',
);

writePng(
  strip(
    ABILITY_CASES.slice(3).map((item) => {
      const record: EnemyRecord = {
        ...baseRecord(),
        id: `axis-${item.id}`,
        number: item.id,
        name: item.label,
        attackAbilities: item.icons,
      };
      return {
        canvas: withMiddleAxis(renderRecord(record).design, record),
        title: `${item.label}（让位后中项仍在轴）`,
      };
    }),
    '右侧能力让位组合：上/下承担避让，中项不动',
  ),
  'A_中轴_让位组合.png',
);

// ---------------------------------------------------------------------------
// 3) 65：中轴优先 + 明确 LayoutIssue；旧视觉标 legacy
// ---------------------------------------------------------------------------
{
  const record = importedByNumber.get('65');
  if (record) {
    const auto: EnemyRecord = { ...clone(record) };
    delete auto.overrides;
    const autoRender = renderRecord(auto);
    const legacyRender = renderRecord(record);
    writePng(withMiddleAxis(autoRender.design, auto), '65_自动_中轴辅助线.png');
    writePng(withMiddleAxis(legacyRender.design, record), '65_旧卡legacy_辅助线.png');
    writePng(
      strip(
        [
          {
            canvas: withMiddleAxis(autoRender.design, auto),
            title: `自动：中轴优先（${autoRender.issues.length ? 'LayoutIssue：偷窃与屏障跨区重叠' : '无 LayoutIssue'}）`,
          },
          { canvas: withMiddleAxis(legacyRender.design, record), title: '显式 overrides：旧卡 legacy（偏轴）' },
        ],
        '65 屏障＋偷窃：自动中轴 + 明确跨区冲突；旧视觉仅经 overrides 保留',
      ),
      '65_中轴与legacy对照.png',
    );
  }
}

// ---------------------------------------------------------------------------
// 4) 回归：三物理、13／68／75
// ---------------------------------------------------------------------------
const REGRESSION: { number: string; label: string }[] = [
  { number: '18', label: '三物理' },
  { number: '13', label: '火+冰' },
  { number: '68', label: '火+冰+物理' },
  { number: '75', label: '火+冰火+冰' },
];
for (const item of REGRESSION) {
  const record = importedByNumber.get(item.number);
  if (!record) continue;
  const auto: EnemyRecord = { ...clone(record) };
  delete auto.overrides;
  const render = renderRecord(auto);
  writePng(withAttackGuides(render.design, auto), `R_${item.number}_${item.label}_辅助线.png`);
  writePng(render.cut, `R_${item.number}_${item.label}_裁切378.png`);
}

writePng(
  strip(
    REGRESSION.map((item) => {
      const record = importedByNumber.get(item.number);
      if (!record) return { canvas: createCanvas(461, 461), title: item.label };
      const auto: EnemyRecord = { ...clone(record) };
      delete auto.overrides;
      return {
        canvas: withAttackGuides(renderRecord(auto).design, auto),
        title: `${item.number} ${item.label}`,
      };
    }),
    '回归：三物理与 13／68／75（攻击签名不变）',
  ),
  'R_回归对照.png',
);

const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.png'));
console.log(`evidence images: ${files.length}`);
for (const f of files.sort()) console.log(' ', f, fs.statSync(path.join(OUT, f)).size);
