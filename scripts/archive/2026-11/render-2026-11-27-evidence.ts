/**
 * 2026-11-27 三区域返修：视觉验收图生成（历史轮次）。
 *
 * ⚠ 本脚本对应“三区域返修”那一轮（中槽 24.2°、通用三段固定同 x）。
 *   2026-11-27 晚的“混合攻击解叠 + 水平中轴”续修已改变这两处行为，
 *   重跑本脚本会用新布局覆盖 `docs/00_冲压预览/2026-11-27_三区域返修/` 的历史证据。
 *   当前行为请用 `scripts/archive/2026-11/render-2026-11-27-axis-evidence.ts`。
 *
 * 输出到 docs/00_冲压预览/2026-11-27_三区域返修/：
 *   - 13／68／75：作者 PSD vs 无覆盖生成（含攻击区 2× 放大）；
 *   - 18／45／59／62：攻击区回归（作者 vs 无覆盖）；
 *   - 59／62：新“中→下→上”自动顺序（并与作者旧图并列，标明 legacy）；
 *   - 03：双召唤 2× 放大 + 名望数字完整；
 *   - 65：屏障＋偷窃跨区无覆盖回归；
 *   - 通用 1／2／3 段攻击与 1／2／3 项能力（含裁切圆/安全圆辅助线）；
 *   - 每张同时给 461 设计图与 378 裁切图。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-2026-11-27-evidence.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { initializeCanvas, readPsd } from 'ag-psd';
import { importFactTable } from '../../../src/core/import/factTable';
import { renderDesign, renderPunch } from '../../../src/core/render-canvas';
import { buildEnemyViewModel } from '../../../src/types/enemy/adapter';
import { GHOST } from '../../../src/data/enemies';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import { CUT_RADIUS, DESIGN_CENTER, SAFE_RADIUS, visibleBoundsOf } from '../../../src/core/geometry';
import { CUT_DIAMETER_PX } from '../../../src/core/punch';
import type { EnemyRecord } from '../../../src/core/types';
import type { AssetStore } from '../../../src/core/renderer';
import psdLayouts from '../../../data/psd-layouts.json';

initializeCanvas(createCanvas);

const PROJECT = 'F:/dsh/MK/生成器/卡牌图片生成器';
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-27_三区域返修');
const CSV = 'F:/dsh/MK/奥德赛/MK敌人数据_事实列_2026-11-17.csv';
const PSD_ROOT = 'F:/dsh/MK/mk民间扩展/奥德赛/敌人';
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
    /* 缺图忽略，渲染会告警 */
  }
}
const store: AssetStore = { get: (p) => images.get(p) as never };

const imported = importFactTable(fs.readFileSync(CSV, 'utf8'));
const importedByNumber = new Map(imported.records.map((r) => [r.number, r]));
const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

function withoutOverrides(record: EnemyRecord): EnemyRecord {
  const copy = clone(record);
  delete copy.overrides;
  return copy;
}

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

function attack(element: EnemyRecord['attacks'][number]['element'], value = 1) {
  return { element, value, abilities: [] };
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

function header(width: number, text: string, height = 40, background = '#1c1a17'): any {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, width, height);
  label(ctx, text, 12, 9, 20);
  return canvas;
}

/** 横向拼接多张图（各格可用不同尺寸），每张带标题。 */
function strip(items: { canvas: any; title: string }[], title: string): any {
  const gap = 12;
  const head = 40;
  const sub = 30;
  const width =
    items.reduce((sum, item) => sum + item.canvas.width, 0) + (items.length - 1) * gap;
  const maxHeight = Math.max(...items.map((item) => item.canvas.height));
  const height = head + sub + maxHeight;
  const canvas = createCanvas(width, height);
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

/** 2× 放大裁剪。 */
function zoom(canvas: any, x: number, y: number, w: number, h: number, scale = 2): any {
  const out = createCanvas(Math.round(w * scale), Math.round(h * scale));
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(canvas, x, y, w, h, 0, 0, out.width, out.height);
  return out;
}

/** 诊断辅助线：裁切圆 + 安全圆 + 右侧能力可见凸包。 */
function withGuides(canvas: any, record: EnemyRecord): any {
  const out = createCanvas(canvas.width, canvas.height);
  const ctx = out.getContext('2d');
  ctx.drawImage(canvas, 0, 0);
  const { vm } = buildEnemyViewModel(record);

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

  for (const p of vm.placements) {
    if (!/^attackAbility\.\d+$/.test(p.key) && !/^attack\.\d+$/.test(p.key)) continue;
    const bounds = visibleBoundsOf(p.iconId, p);
    if (!bounds) continue;
    ctx.save();
    ctx.strokeStyle = /^attackAbility/.test(p.key) ? 'rgba(0,220,255,0.9)' : 'rgba(255,220,0,0.85)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    bounds.hull.forEach((pt, i) => {
      if (i === 0) ctx.moveTo(pt.x, pt.y);
      else ctx.lineTo(pt.x, pt.y);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  return out;
}

/** 作者 PSD 合成预览（只读）。 */
function authorPreview(number: string): any | undefined {
  const layout = (psdLayouts as { number: string; file: string }[]).find((l) => l.number === number);
  if (!layout) return undefined;
  const psd = readPsd(fs.readFileSync(path.join(PSD_ROOT, layout.file)));
  if (!psd.canvas) return undefined;
  if (psd.width === 461 && psd.height === 461) return psd.canvas;
  const out = createCanvas(461, 461);
  const ctx = out.getContext('2d');
  ctx.drawImage(psd.canvas as never, 0, 0, 461, 461);
  return out;
}

function issueText(render: Render): string {
  return render.issues.length ? render.issues.join('；') : '无 LayoutIssue';
}

// ---------------------------------------------------------------------------
// 1) 作者 PSD vs 无覆盖生成：13 / 68 / 75
// ---------------------------------------------------------------------------
const authorCache = new Map<string, any>();
for (const number of ['01', '03', '13', '18', '45', '59', '62', '65', '68', '75']) {
  const author = authorPreview(number);
  if (author) {
    authorCache.set(number, author);
    writePng(author, `作者PSD_${number}.png`);
  }
}

const attackCompare = ['13', '68', '75'];
for (const number of attackCompare) {
  const record = importedByNumber.get(number);
  if (!record) continue;
  const noov = withoutOverrides(record);
  const generated = renderRecord(noov);
  const name = `${number}_${record.name}`;
  writePng(generated.design, `${name}_无覆盖_461.png`);
  writePng(generated.cut, `${name}_无覆盖_裁切378.png`);
  const author = authorCache.get(number);
  if (author) {
    writePng(
      strip(
        [
          { canvas: author, title: '作者 PSD 合成（参考）' },
          { canvas: generated.design, title: `当前无覆盖生成（${issueText(generated)}）` },
        ],
        `${number} ${record.name}：作者参考 vs 无覆盖生成`,
      ),
      `${name}_对照.png`,
    );
    writePng(
      strip(
        [
          { canvas: zoom(author, 0, 60, 230, 380), title: '作者：左区攻击 2×' },
          { canvas: zoom(generated.design, 0, 60, 230, 380), title: '生成：左区攻击 2×' },
        ],
        `${number} 左区攻击放大对照（2×）`,
      ),
      `${name}_攻击放大.png`,
    );
  }
}

// ---------------------------------------------------------------------------
// 2) 攻击区回归：18 / 45 / 59 / 62
// ---------------------------------------------------------------------------
for (const number of ['18', '45', '59', '62']) {
  const record = importedByNumber.get(number);
  if (!record) continue;
  const noov = withoutOverrides(record);
  const generated = renderRecord(noov);
  const name = `${number}_${record.name}`;
  writePng(generated.design, `${name}_无覆盖_461.png`);
  writePng(generated.cut, `${name}_无覆盖_裁切378.png`);
  const author = authorCache.get(number);
  if (author) {
    writePng(
      strip(
        [
          { canvas: author, title: '作者 PSD（参考）' },
          { canvas: generated.design, title: `无覆盖生成（${issueText(generated)}）` },
        ],
        `${number} ${record.name}：攻击区回归`,
      ),
      `${name}_对照.png`,
    );
    writePng(
      strip(
        [
          { canvas: zoom(author, 0, 60, 230, 380), title: '作者：左区攻击 2×' },
          { canvas: zoom(generated.design, 0, 60, 230, 380), title: '生成：左区攻击 2×' },
        ],
        `${number} 左区攻击放大对照（2×）`,
      ),
      `${name}_攻击放大.png`,
    );
  }
}

// ---------------------------------------------------------------------------
// 3) 59 / 62：新“中→下→上”自动顺序（作者旧图为 legacy）
// ---------------------------------------------------------------------------
for (const number of ['59', '62']) {
  const record = importedByNumber.get(number);
  if (!record) continue;
  const noov = withoutOverrides(record);
  const generated = renderRecord(noov);
  const name = `${number}_${record.name}`;
  writePng(generated.design, `${name}_新顺序_无覆盖_461.png`);
  writePng(generated.cut, `${name}_新顺序_无覆盖_裁切378.png`);
  const author = authorCache.get(number);
  if (author) {
    writePng(
      strip(
        [
          { canvas: author, title: '作者旧图（legacy，固定坐标）' },
          { canvas: generated.design, title: '自动布局（第1项中/第2项下/第3项上）' },
        ],
        `${number} ${record.name}：右侧能力新顺序（作者旧图仅作 legacy 对照）`,
      ),
      `${name}_右侧顺序对照.png`,
    );
    writePng(
      strip(
        [
          { canvas: zoom(author, 230, 60, 231, 400), title: '作者旧图：右区 2×' },
          { canvas: zoom(generated.design, 230, 60, 231, 400), title: '自动：右区 2×' },
        ],
        `${number} 右侧能力放大对照（2×）`,
      ),
      `${name}_右侧能力放大.png`,
    );
  }
}

// ---------------------------------------------------------------------------
// 4) 03：双召唤（独立临时记录；事实表 03 语法不在导入白名单）
// ---------------------------------------------------------------------------
const d03: EnemyRecord = {
  ...baseRecord(),
  id: 'diagnostic-03-bottom',
  number: 'D03',
  name: '诊断-03双召唤',
  armour: { value: 2, variant: 'none' },
  defence: { resistances: ['ice'], guard: 2, abilities: [] },
  rewards: { renown: 2, sect: 'sect.element', spiderWebs: 1 },
  summons: [
    { color: 'green', count: 0 },
    { color: 'green', count: 1 },
  ],
  art: { assetId: 'enemy/base/imported/03.png' },
};
{
  const generated = renderRecord(d03);
  writePng(generated.design, '03_双召唤_无覆盖_461.png');
  writePng(generated.cut, '03_双召唤_无覆盖_裁切378.png');
  const author = authorCache.get('03');
  if (author) {
    writePng(
      strip(
        [
          { canvas: author, title: '作者 PSD（03 寒冰蜘蛛）' },
          { canvas: generated.design, title: `无覆盖生成（${issueText(generated)}）` },
        ],
        '03 寒冰蜘蛛：双召唤 03 式上下排列',
      ),
      '03_双召唤_对照.png',
    );
    writePng(
      strip(
        [
          { canvas: zoom(author, 100, 280, 190, 160, 3), title: '作者：底部 3×' },
          { canvas: zoom(generated.design, 100, 280, 190, 160, 3), title: '生成：底部 3×' },
        ],
        '03 底部名望+双召唤放大（3×，检查数字完整）',
      ),
      '03_双召唤_底部放大.png',
    );
  }
}

// ---------------------------------------------------------------------------
// 5) 65：屏障 + 偷窃跨区无覆盖回归
// ---------------------------------------------------------------------------
{
  const record = importedByNumber.get('65');
  if (record) {
    const noov = withoutOverrides(record);
    const generated = renderRecord(noov);
    writePng(generated.design, '65_异魔方_无覆盖_461.png');
    writePng(generated.cut, '65_异魔方_无覆盖_裁切378.png');
    const author = authorCache.get('65');
    writePng(
      strip(
        [
          { canvas: author ?? generated.design, title: '作者 PSD（参考）' },
          { canvas: generated.design, title: `无覆盖生成（${issueText(generated)}）` },
        ],
        '65 异魔方：屏障＋偷窃跨区回归',
      ),
      '65_跨区对照.png',
    );
  }
}

// ---------------------------------------------------------------------------
// 6) 通用：1／2／3 段攻击 + 1／2／3 项能力（含辅助线）
// ---------------------------------------------------------------------------
const genericRecords: { record: EnemyRecord; label: string }[] = [
  {
    label: '通用攻击1段_物理',
    record: { ...baseRecord(), id: 'gen-attack-1', number: 'G01', name: '通用单段物理', attacks: [attack('physical', 2)] },
  },
  {
    label: '通用攻击2段_火冰',
    record: {
      ...baseRecord(),
      id: 'gen-attack-2',
      number: 'G02',
      name: '通用双段火冰',
      attacks: [attack('fire', 2), attack('ice', 2)],
    },
  },
  {
    label: '通用攻击3段_火冰物理',
    record: {
      ...baseRecord(),
      id: 'gen-attack-3a',
      number: 'G03',
      name: '通用三段火冰物理',
      attacks: [attack('fire', 2), attack('ice', 2), attack('physical', 3)],
    },
  },
  {
    label: '通用攻击3段_火冰火冰',
    record: {
      ...baseRecord(),
      id: 'gen-attack-3b',
      number: 'G04',
      name: '通用三段火冰火冰',
      attacks: [attack('fire', 2), attack('coldfire', 2), attack('ice', 2)],
    },
  },
  {
    label: '通用攻击3段_三物理',
    record: {
      ...baseRecord(),
      id: 'gen-attack-3c',
      number: 'G05',
      name: '通用三段三物理',
      attacks: [attack('physical', 2), attack('physical', 2), attack('physical', 2)],
    },
  },
  {
    label: '通用能力1项_迅捷',
    record: { ...baseRecord(), id: 'gen-ability-1', number: 'G11', name: '通用单能力', attackAbilities: ['ability.fast'] },
  },
  {
    label: '通用能力2项_刺杀偷窃',
    record: {
      ...baseRecord(),
      id: 'gen-ability-2',
      number: 'G12',
      name: '通用双能力',
      attackAbilities: ['ability.assassinate', 'ability.steal'],
    },
  },
  {
    label: '通用能力3项_迅捷残暴笨重',
    record: {
      ...baseRecord(),
      id: 'gen-ability-3',
      number: 'G13',
      name: '通用三能力',
      attackAbilities: ['ability.fast', 'ability.brutal', 'ability.heavy'],
    },
  },
  {
    label: '通用能力3项_煽动残暴笨重',
    record: {
      ...baseRecord(),
      id: 'gen-ability-3b',
      number: 'G14',
      name: '通用三能力62组合',
      attackAbilities: ['ability.incite', 'ability.brutal', 'ability.heavy'],
    },
  },
];

for (const item of genericRecords) {
  const { record, label: name } = item;
  const generated = renderRecord(record);
  writePng(generated.design, `${name}_461.png`);
  writePng(generated.cut, `${name}_裁切378.png`);
  writePng(withGuides(generated.design, record), `${name}_辅助线.png`);
}

// 专供“能力 1/2/3 圆内贴边”检查的诊断总图
{
  const items = ['gen-ability-1', 'gen-ability-2', 'gen-ability-3', 'gen-ability-3b'];
  const selected = genericRecords.filter((g) => items.includes(g.record.id));
  writePng(
    strip(
      selected.map((g) => ({
        canvas: withGuides(renderRecord(g.record).design, g.record),
        title: `${g.record.name}（红=裁切圆，粉=安全圆，青=可见凸包）`,
      })),
      '右侧能力通用槽位：圆内完整 + 贴边（辅助线仅诊断用）',
    ),
    '通用能力_圆内贴边诊断.png',
  );
}

// ---------------------------------------------------------------------------
// 7) 旧卡显式覆盖（legacy） vs 无覆盖自动：01／50／89
// ---------------------------------------------------------------------------
for (const number of ['01', '50', '89']) {
  const record = importedByNumber.get(number);
  if (!record) continue;
  const auto = renderRecord(withoutOverrides(record));
  const legacy = renderRecord(record);
  writePng(
    strip(
      [
        { canvas: legacy.design, title: '显式 overrides（旧卡 legacy）' },
        { canvas: auto.design, title: `无覆盖自动（${issueText(auto)}）` },
      ],
      `${number} ${record.name}：旧卡覆盖 vs 无覆盖自动（仅对照，不用覆盖证明自适应）`,
    ),
    `${number}_${record.name}_旧卡覆盖对照.png`,
  );
}

// ---------------------------------------------------------------------------
// 8) 清点
// ---------------------------------------------------------------------------
const files = fs.readdirSync(OUT).filter((f) => f.endsWith('.png'));
console.log(`evidence images: ${files.length}`);
for (const f of files.sort()) console.log(' ', f, fs.statSync(path.join(OUT, f)).size);
