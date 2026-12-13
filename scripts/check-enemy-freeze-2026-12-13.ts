/**
 * 敌人部分冻结校验（2026-12-13）。
 *
 * 冻结点：commit 6214c15 / tag v2026-12-11-stable；本脚本 + 清单在同日交接提交中固化，
 * 之后如无作者明确要求，不应再改敌人素材、布局、基线。
 *
 * 校验内容：
 *   1. public/assets/enemy/** 全部素材的 sha256（增删改都会报）；
 *   2. 敌人像素基线 JSON 的 sha256；
 *   3. 5 张公开样本（01/13/18/50/89）的最终 placements / layoutIssues；
 *   4. 关键常量：右侧防御 62px、攻击能力槽位顺序。
 *
 * 用法：
 *   npm run check:enemy-freeze
 *   node node_modules/vite-node/vite-node.mjs scripts/check-enemy-freeze-2026-12-13.ts
 *
 * 只有作者明确确认并书面提出修改时，才允许：
 *   - 更新清单：给脚本加 --update（会重写 tests/baseline/enemy-freeze-2026-12-13.json）
 *   - 重新捕获像素基线
 *   - 更新 docs/敌人部分冻结_2026-12-13.md
 */
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execSync } from 'node:child_process';
import { ENEMIES } from '../src/data/enemies';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import {
  RIGHT_ABILITY_SLOT_ORDER,
} from '../src/types/enemy/ability-geometry';
import { RIGHT_DEFENCE_VISIBLE_SIZE } from '../src/types/enemy/right-cluster';

const ROOT = process.cwd();
const ASSET_ROOT = path.join(ROOT, 'public', 'assets');
const ENEMY_ASSET_ROOT = path.join(ASSET_ROOT, 'enemy');
// 2026-12-13 拆分：只监控敌人基线；卡牌基线在 cards-design-2026-12-06.json，不在冻结范围内。
const BASELINE = 'tests/baseline/enemies-design-2026-12-06.json';
const MANIFEST = 'tests/baseline/enemy-freeze-2026-12-13.json';
const UPDATE = process.argv.includes('--update');

const round = (value: number, digits = 2) => Math.round(value * 10 ** digits) / 10 ** digits;

function sha256(file: string): string {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(full));
    else if (entry.isFile()) out.push(full);
  }
  return out.sort();
}

function collectAssets(): Record<string, string> {
  const assets: Record<string, string> = {};
  for (const file of walk(ENEMY_ASSET_ROOT)) {
    const key = path.relative(ASSET_ROOT, file).replace(/\\/g, '/');
    assets[key] = sha256(file);
  }
  return assets;
}

function goldenLayouts() {
  const golden: Record<string, unknown> = {};
  for (const record of ENEMIES) {
    const { vm, warnings } = buildEnemyViewModel(record);
    golden[record.number] = {
      id: record.id,
      warnings,
      layoutIssues: vm.layoutIssues ?? [],
      placements: vm.placements.map((placement) => {
        const result: Record<string, unknown> = {
          key: placement.key,
          iconId: placement.iconId,
          x: round(placement.x),
          y: round(placement.y),
          width: round(placement.width),
          height: round(placement.height),
          z: placement.z,
        };
        if (placement.value != null) result.value = placement.value;
        if (placement.opacity != null) result.opacity = round(placement.opacity, 3);
        if (placement.numberStyle) result.numberStyle = placement.numberStyle;
        return result;
      }),
    };
  }
  return golden;
}

function currentState() {
  return {
    env: {
      RIGHT_DEFENCE_VISIBLE_SIZE,
      RIGHT_ABILITY_SLOT_ORDER: [...RIGHT_ABILITY_SLOT_ORDER],
    },
    assets: collectAssets(),
    enemyBaselineSha256: sha256(path.join(ROOT, BASELINE)),
    golden: goldenLayouts(),
  };
}

function gitHead(): string {
  try {
    return execSync('git rev-parse HEAD', { cwd: ROOT, encoding: 'utf8' }).trim();
  } catch {
    return 'unknown';
  }
}

const state = currentState();

if (UPDATE) {
  const previous = fs.existsSync(path.join(ROOT, MANIFEST))
    ? JSON.parse(fs.readFileSync(path.join(ROOT, MANIFEST), 'utf8'))
    : {};
  const manifest = {
    frozenAt: new Date().toISOString(),
    commit: gitHead(),
    tag: previous.tag ?? 'v2026-12-13-enemy-freeze',
    expected: previous.expected ?? { testFiles: 60, tests: 581 },
    note: '敌人部分冻结清单；变化会由 npm run check:enemy-freeze 报出。只有作者书面确认后才能 --update。',
    ...state,
  };
  fs.writeFileSync(path.join(ROOT, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`已写入 ${MANIFEST}`);
  console.log(`素材 ${Object.keys(state.assets).length} 个；样本 ${Object.keys(state.golden).length} 张；commit ${manifest.commit}`);
  process.exit(0);
}

if (!fs.existsSync(path.join(ROOT, MANIFEST))) {
  console.error(`缺少冻结清单 ${MANIFEST}；首次生成请运行 --update（需作者同意）。`);
  process.exit(2);
}

const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, MANIFEST), 'utf8'));
const problems: string[] = [];

for (const [key, value] of Object.entries(manifest.env ?? {})) {
  const current = (state.env as Record<string, unknown>)[key];
  if (JSON.stringify(current) !== JSON.stringify(value)) {
    problems.push(`常量 ${key} 变化：清单 ${JSON.stringify(value)} → 当前 ${JSON.stringify(current)}`);
  }
}

const currentAssets = state.assets;
const expectedAssets = manifest.assets ?? {};
for (const key of Object.keys(expectedAssets).sort()) {
  if (!(key in currentAssets)) problems.push(`素材缺失：${key}`);
  else if (currentAssets[key] !== expectedAssets[key]) problems.push(`素材被修改：${key}`);
}
for (const key of Object.keys(currentAssets).sort()) {
  if (!(key in expectedAssets)) problems.push(`新增素材：${key}`);
}

if (state.enemyBaselineSha256 !== manifest.enemyBaselineSha256) {
  problems.push(`${BASELINE} 被修改（像素基线被重捕？）`);
}

for (const number of Object.keys(manifest.golden ?? {})) {
  const expected = JSON.stringify(manifest.golden[number]);
  const current = JSON.stringify((state.golden as Record<string, unknown>)[number]);
  if (current !== expected) problems.push(`样本 ${number} 的 placements/layoutIssues 与冻结点不一致`);
}

if (problems.length > 0) {
  console.error(`敌人冻结校验失败（${problems.length} 项）：`);
  for (const problem of problems) console.error(`  - ${problem}`);
  console.error('\n如属作者确认过的修改：更新冻结点清单（--update）、重捕基线、更新冻结文档后重新提交。');
  process.exit(1);
}

console.log('敌人冻结校验通过：素材、基线、关键常量与 5 张公开样本均与冻结点一致。');
console.log(`素材 ${Object.keys(expectedAssets).length} 个；基线 sha256 ${manifest.enemyBaselineSha256.slice(0, 12)}…`);
