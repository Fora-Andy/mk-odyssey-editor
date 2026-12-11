/**
 * 2026-11-27 三区域返修：真实 PNG / 烘焙资产的渲染回归。
 *
 * 覆盖施工单 §5.2：
 *   - 右侧能力按真实 alpha 像素检查裁切圆内 + 贴边；
 *   - 461 设计图 / 378 裁切图 / 内部 449 出血圆（出血导出模板 1791×1199）；
 *   - 裁切图不得切掉右侧能力与召唤内容；
 *   - 同一输入重复渲染确定；
 *   - 数字随图标一起移动（用透明底盾牌隔离数字后量质心）。
 */

import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { GHOST } from '../src/data/enemies';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import { renderDesign, renderPunch } from '../src/core/render-canvas';
import { renderEnemy } from '../src/core/renderer';
import { containRect, CUT_RADIUS, DESIGN_CENTER, getIconShape } from '../src/core/geometry';
import { punchGeometry } from '../src/core/punch';
import type { AssetStore } from '../src/core/renderer';
import type { EnemyRecord } from '../src/core/types';

GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);

const assetRoot = path.resolve('public/assets');
const create = (w: number, h: number) => createCanvas(w, h);

const storePromise = (async (): Promise<AssetStore> => {
  const map = new Map<string, unknown>();
  const paths = new Set<string>([
    ...Object.values(ICONS).map((i) => i.asset),
    ...allBakedAssets(),
    ...allRenownAssets(),
  ]);
  map.set('enemy/base/imported/03.png', await loadImage(path.join(assetRoot, 'enemy/base/imported/03.png')));
  for (const p of paths) map.set(p, await loadImage(path.join(assetRoot, p)));
  return { get: (p) => map.get(p) as never };
})();

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v)) as T;

function cleanRecord(): EnemyRecord {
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

interface Point {
  x: number;
  y: number;
}

const alphaCache = new Map<string, Point[]>();

async function alphaPixels(asset: string): Promise<Point[]> {
  const cached = alphaCache.get(asset);
  if (cached) return cached;
  const img = await loadImage(path.join(assetRoot, asset));
  const canvas = createCanvas(img.width, img.height);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0);
  const data = ctx.getImageData(0, 0, img.width, img.height).data;
  const points: Point[] = [];
  for (let y = 0; y < img.height; y += 1) {
    for (let x = 0; x < img.width; x += 1) {
      if (data[(y * img.width + x) * 4 + 3] > 8) points.push({ x, y });
    }
  }
  alphaCache.set(asset, points);
  return points;
}

interface DesignPoint extends Point {
  d: number;
}

/** 把某个 placement 的真实 alpha 像素换算到 461 设计坐标，返回最远点。 */
async function outermostPixel(record: EnemyRecord, key: string): Promise<DesignPoint | undefined> {
  const { vm } = buildEnemyViewModel(record);
  const placement = vm.placements.find((p) => p.key === key);
  if (!placement) return undefined;
  const icon = ICONS[placement.iconId];
  const shape = getIconShape(placement.iconId);
  if (!icon || !shape) return undefined;
  const draw = containRect(shape, placement);
  const points = await alphaPixels(icon.asset);
  let best: DesignPoint = { x: 0, y: 0, d: 0 };
  for (const p of points) {
    const x = draw.x + (p.x / shape.width) * draw.width;
    const y = draw.y + (p.y / shape.height) * draw.height;
    const d = Math.hypot(x - DESIGN_CENTER, y - DESIGN_CENTER);
    if (d > best.d) best = { x, y, d };
  }
  return best;
}

/** 设计坐标 → 冲压输出坐标 */
function toPunch(point: Point, mode: 'cut' | 'bleed'): Point {
  const geo = punchGeometry(mode, 300);
  const drawSize = 461 * geo.scale;
  const offset = (geo.size - drawSize) / 2;
  return { x: offset + point.x * geo.scale, y: offset + point.y * geo.scale };
}

function alphaAt(canvas: any, x: number, y: number): number {
  const ctx = canvas.getContext('2d');
  return ctx.getImageData(Math.round(x), Math.round(y), 1, 1).data[3];
}

const ABILITY_CASES: { label: string; icons: string[] }[] = [
  { label: '1 项', icons: ['ability.fast'] },
  { label: '2 项', icons: ['ability.assassinate', 'ability.steal'] },
  { label: '3 项（18 式）', icons: ['ability.fast', 'ability.brutal', 'ability.heavy'] },
  { label: '3 项（62 式）', icons: ['ability.incite', 'ability.brutal', 'ability.heavy'] },
];

describe('2026-11-27 右侧能力：真实像素贴圆', () => {
  it('1／2／3 项能力的真实 alpha 像素全部在裁切圆内且贴边', async () => {
    for (const testCase of ABILITY_CASES) {
      const record = { ...cleanRecord(), attackAbilities: testCase.icons };
      for (let i = 0; i < testCase.icons.length; i += 1) {
        const outer = await outermostPixel(record, `attackAbility.${i}`);
        expect(outer, testCase.label).toBeDefined();
        const gap = CUT_RADIUS - outer!.d;
        expect(gap, `${testCase.label} ${testCase.icons[i]} 间隙`).toBeGreaterThanOrEqual(2);
        expect(gap, `${testCase.label} ${testCase.icons[i]} 间隙`).toBeLessThanOrEqual(4);
      }
    }
  });

  it('378 裁切图不切掉右侧能力内容', async () => {
    const store = await storePromise;
    const record = {
      ...cleanRecord(),
      attackAbilities: ['ability.fast', 'ability.brutal', 'ability.heavy'],
    };
    const cut = renderPunch(record, store, { mode: 'cut', dpi: 300 }, create);
    expect(cut.canvas.width).toBe(378);
    for (let i = 0; i < 3; i += 1) {
      const outer = await outermostPixel(record, `attackAbility.${i}`);
      expect(outer).toBeDefined();
      const p = toPunch(outer!, 'cut');
      expect(alphaAt(cut.canvas, p.x, p.y), `能力 ${i} 被裁切`).toBeGreaterThan(0);
    }
  });

  it('内部 449 出血圆保留能力内容（不裁切；导出模板见 template-bleed）', async () => {
    const store = await storePromise;
    const record = {
      ...cleanRecord(),
      attackAbilities: ['ability.incite', 'ability.brutal', 'ability.heavy'],
    };
    const bleed = renderPunch(record, store, { mode: 'bleed', dpi: 300 }, create);
    expect(bleed.canvas.width).toBe(449);
    for (let i = 0; i < 3; i += 1) {
      const outer = await outermostPixel(record, `attackAbility.${i}`);
      const p = toPunch(outer!, 'bleed');
      expect(alphaAt(bleed.canvas, p.x, p.y), `能力 ${i} 出血版缺失`).toBeGreaterThan(0);
    }
  });

  it('同一输入重复渲染确定', async () => {
    const store = await storePromise;
    const record = {
      ...cleanRecord(),
      attackAbilities: ['ability.assassinate', 'ability.steal', 'ability.evolve'],
    };
    const first = renderDesign(record, store, create).canvas.toBuffer('image/png');
    const second = renderDesign(record, store, create).canvas.toBuffer('image/png');
    expect(Buffer.compare(first, second)).toBe(0);
  });
});

describe('2026-11-27 双召唤：裁切与名望数字', () => {
  const dualRecord = (): EnemyRecord => ({
    ...cleanRecord(),
    id: 'test-03-dual-summon',
    number: 'D03',
    name: '双召唤测试',
    defence: { resistances: ['ice'], guard: 2, abilities: [] },
    rewards: { renown: 2, sect: 'sect.element', spiderWebs: 1 },
    summons: [
      { color: 'green', count: 0 },
      { color: 'green', count: 1 },
    ],
    art: { assetId: 'enemy/base/imported/03.png' },
  });

  it('378 裁切图保留两枚召唤的外缘像素', async () => {
    const store = await storePromise;
    const record = dualRecord();
    const cut = renderPunch(record, store, { mode: 'cut', dpi: 300 }, create);
    const { vm } = buildEnemyViewModel(record);
    for (const key of ['summon.0', 'summon.1']) {
      const p = vm.placements.find((x) => x.key === key)!;
      const corner = toPunch({ x: p.x + p.width - 2, y: p.y + p.height - 2 }, 'cut');
      expect(alphaAt(cut.canvas, corner.x, corner.y), key).toBeGreaterThan(0);
    }
  });

  it('名望数字在裁切图中可见（未被召唤覆盖）', async () => {
    const store = await storePromise;
    const record = dualRecord();
    const cut = renderPunch(record, store, { mode: 'cut', dpi: 300 }, create);
    const { vm } = buildEnemyViewModel(record);
    const renown = vm.placements.find((p) => p.key === 'renown')!;
    const center = toPunch(
      { x: renown.x + renown.width / 2, y: renown.y + renown.height / 2 },
      'cut',
    );
    const ctx = cut.canvas.getContext('2d');
    const data = ctx.getImageData(Math.round(center.x) - 12, Math.round(center.y) - 12, 24, 24).data;
    let warm = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 128 && data[i] > data[i + 2] && data[i + 1] > data[i + 2]) warm += 1;
    }
    // 金色名望数字：中心附近应有成片暖色像素
    expect(warm).toBeGreaterThan(20);
  });
});

describe('2026-11-27 数字随图标移动', () => {
  it('图标框移动时数字质心同步移动', async () => {
    // 透明底图隔离数字：只画盾牌数字层
    const transparent: AssetStore = {
      get: (p) => {
        if (p === 'enemy/icons/armour_blank.png') {
          const c = createCanvas(106, 102);
          c.getContext('2d').clearRect(0, 0, 106, 102);
          return c as never;
        }
        return undefined;
      },
    };
    const makeRecord = (x: number, y: number): EnemyRecord => ({
      ...cleanRecord(),
      id: `number-${x}`,
      number: 'N',
      name: '数字测试',
      armour: { value: 4, variant: 'none' },
      overrides: [{ key: 'armour', x, y, width: 123, height: 118 }],
      layoutMode: 'manual',
    });

    const centroid = (canvas: any): Point => {
      const ctx = canvas.getContext('2d');
      const data = ctx.getImageData(0, 0, 461, 461).data;
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let y = 0; y < 461; y += 1) {
        for (let x = 0; x < 461; x += 1) {
          const i = (y * 461 + x) * 4;
          if (data[i + 3] > 200) {
            sx += x;
            sy += y;
            n += 1;
          }
        }
      }
      return { x: sx / n, y: sy / n };
    };

    const first = createCanvas(461, 461);
    const second = createCanvas(461, 461);
    const vmFirst = buildEnemyViewModel(makeRecord(100, 100)).vm;
    const vmSecond = buildEnemyViewModel(makeRecord(140, 140)).vm;
    // 透明底色，只留数字像素
    vmFirst.backgroundColor = 'rgba(0,0,0,0)';
    vmSecond.backgroundColor = 'rgba(0,0,0,0)';
    renderEnemy(first.getContext('2d') as never, vmFirst, transparent, { drawBase: false });
    renderEnemy(second.getContext('2d') as never, vmSecond, transparent, { drawBase: false });
    const a = centroid(first);
    const b = centroid(second);
    expect(b.x - a.x).toBeCloseTo(40, 0);
    expect(b.y - a.y).toBeCloseTo(40, 0);
  });
});
