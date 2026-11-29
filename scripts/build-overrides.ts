/**
 * 从 PSD 布局生成逐卡 overrides（图标位置）。
 * 用法：npx vite-node scripts/build-overrides.ts <fact.csv> data/psd-layouts.json src/data/overrides.json
 */
import fs from 'node:fs';
import { importFactTable } from '../src/core/import/factTable';
import type { PlacementOverride } from '../src/core/types';

interface Layer {
  name: string;
  group: string | null;
  kind: string;
  hidden: boolean;
  x: number;
  y: number;
  w: number;
  h: number;
  source: string | null;
  quad?: { x: number; y: number; w: number; h: number };
}

interface Layout {
  number: string;
  file: string;
  layers: Layer[];
}

const SOURCE_ICON: Record<string, string> = {
  'Armour.psd': 'armour',
  'Attack - Physical.psd': 'attack.physical',
  'Attack - Ice.psd': 'attack.ice',
  'Attack - ColdFire.png': 'attack.coldfire',
  'Attack - Poison.png': 'attack.poison',
  '精神攻击.psd': 'attack.mental',
  '火焰攻击.psd': 'attack.fire',
  '瘴气攻击.psd': 'attack.poison',
  'Fast.png': 'ability.fast',
  'Brutal.png': 'ability.brutal',
  'Brutal (2).png': 'ability.brutal',
  'Assasination.png': 'ability.assassinate',
  'Vamp.psd': 'ability.vampire',
  'Paralise.png': 'ability.paralyse',
  '偷窃.png': 'ability.steal',
  '煽动.psd': 'ability.incite',
  '进化.psd': 'ability.evolve',
  '笨重.png': 'ability.heavy',
  '屏障.psd': 'def.barrier',
  'Night Rules Apply.png': 'def.nightChild',
  '耐药性.png': 'def.resistant',
  '城防.png': 'def.city',
  'Fortified.png': 'def.city',
  'Cross.png': 'def.cross',
  '宗派.png': 'sect.dark',
  '宗派2.png': 'sect.element',
  // 旧 PSD 的“宗派标记”实际是 ? 图标；2026-11-29 起映射到 sect.unknown。
  '宗派标记.png': 'sect.unknown',
  'Resistence - Physical.png': 'resist.physical',
  'Resistence - Blue.png': 'resist.ice',
  'Resistence - Red.png': 'resist.fire',
  'Thumbs - up.psd': 'reward.reputation',
};

const RESIST_SOURCE: Record<string, string> = {
  'Resistence - Physical.png': 'physical',
  'Resistence - Blue.png': 'ice',
  'Resistence - Red.png': 'fire',
};

const box = (l: Layer) => l.quad ?? { x: l.x, y: l.y, w: l.w, h: l.h };

const [csvPath, layoutsPath, outPath] = process.argv.slice(2);
if (!csvPath || !layoutsPath || !outPath) {
  console.error('用法：npx vite-node scripts/build-overrides.ts <fact.csv> <layouts.json> <out.json>');
  process.exit(1);
}

const records = importFactTable(fs.readFileSync(csvPath, 'utf8')).records;
const layouts = new Map<string, Layout>(
  (JSON.parse(fs.readFileSync(layoutsPath, 'utf8')) as Layout[]).map((l) => [l.number.padStart(2, '0'), l]),
);

const result: Record<string, { number: string; overrides: PlacementOverride[]; unresolved: string[] }> = {};

for (const record of records) {
  const layout = layouts.get(record.number);
  if (!layout) continue;
  const layers = layout.layers;
  const overrides: PlacementOverride[] = [];
  const unresolved: string[] = [];

  // 护甲：可见的 Armour 图层，按 x 排序；遁逸/弱点取两枚
  const armours = layers
    .filter((l) => !l.hidden && l.source === 'Armour.psd')
    .sort((a, b) => box(a).x - box(b).x);
  if (armours[0]) {
    const b = box(armours[0]);
    overrides.push({ key: 'armour', x: b.x, y: b.y, width: b.w, height: b.h });
  }
  if (record.armour.variant !== 'none') {
    if (armours[1]) {
      const b = box(armours[1]);
      overrides.push({ key: 'armour.second', x: b.x, y: b.y, width: b.w, height: b.h, opacity: 0.6 });
    } else {
      unresolved.push('第二枚护甲');
    }
  }

  // 攻击：按元素匹配，再按 y 顺序补位
  const attackLayers = layers
    .filter(
      (l) =>
        !l.hidden &&
        (l.source?.startsWith('Attack - ') ||
          l.source === '精神攻击.psd' ||
          l.source === '火焰攻击.psd' ||
          l.source === '瘴气攻击.psd' ||
          l.source?.startsWith('序列') ||
          l.name.startsWith('属性攻击')),
    )
    .filter((l) => l.source !== 'Attack - Poison.png' || !record.attackAbilities.includes('ability.poison'))
    .sort((a, b) => box(a).y - box(b).y);
  const usedAttack = new Set<number>();
  record.attacks.forEach((attack, i) => {
    const wanted = attack.element;
    let idx = attackLayers.findIndex((l, j) => !usedAttack.has(j) && SOURCE_ICON[l.source ?? ''] === `attack.${wanted}`);
    if (idx < 0) idx = attackLayers.findIndex((l, j) => !usedAttack.has(j) && (l.name.startsWith('属性攻击') || !SOURCE_ICON[l.source ?? '']));
    if (idx >= 0) {
      usedAttack.add(idx);
      const b = box(attackLayers[idx]);
      overrides.push({ key: `attack.${i}`, x: b.x, y: b.y, width: b.w, height: b.h });
    } else {
      unresolved.push(`攻击段 ${i + 1}`);
    }
  });

  // 抗性：按 x 顺序匹配
  const resistLayers = layers
    .filter((l) => !l.hidden && RESIST_SOURCE[l.source ?? ''])
    .sort((a, b) => box(a).x - box(b).x);
  const usedResist = new Set<number>();
  record.defence.resistances.forEach((res, i) => {
    const idx = resistLayers.findIndex((l, j) => !usedResist.has(j) && RESIST_SOURCE[l.source ?? ''] === res);
    if (idx >= 0) {
      usedResist.add(idx);
      const b = box(resistLayers[idx]);
      overrides.push({ key: `resist.${i}`, x: b.x, y: b.y, width: b.w, height: b.h });
    } else {
      unresolved.push(`抗性 ${res}`);
    }
  });

  // 名望（横幅固定在 189,330；资产带 20px 内边距）
  const banner = layers.find((l) => l.name === '图层 1' && l.w === 79 && l.h === 82);
  if (record.rewards.renown != null && banner) {
    overrides.push({ key: 'renown', x: 169, y: 310, width: 119, height: 122 });
  }

  // 召唤六角：57x49 或 0/1.psb，按 x 排序
  const hexes = layers
    .filter((l) => !l.hidden && ((l.w === 57 && l.h === 49) || l.source === '0.psb' || l.source === '1.psb'))
    .sort((a, b) => box(a).x - box(b).x);
  record.summons.forEach((_, i) => {
    const l = hexes[i];
    if (l) {
      const b = box(l);
      overrides.push({ key: `summon.${i}`, x: b.x, y: b.y, width: b.w, height: b.h });
    } else {
      unresolved.push(`召唤 ${i + 1}`);
    }
  });

  // 声誉（+N 图标带 10px 内边距）
  if ((record.rewards.reputation ?? 0) > 0) {
    const thumbs = layers.find((l) => l.source === 'Thumbs - up.psd');
    if (thumbs) {
      const b = box(thumbs);
      overrides.push({ key: 'reputation', x: b.x - 10, y: b.y - 10, width: 94, height: 96 });
    } else {
      unresolved.push('声誉');
    }
  }

  // 宗派
  if (record.rewards.sect) {
    const sect = layers.find((l) => !l.hidden && (l.source ?? '').startsWith('宗派'));
    if (sect) {
      const b = box(sect);
      overrides.push({ key: 'sect', x: b.x, y: b.y, width: b.w, height: b.h });
    } else {
      unresolved.push('宗派');
    }
  }

  // 虚设城防：新版无城防单图（原 PSD 为城墙+红叉两张）
  if (record.defence.fakeCityDefence) {
    const wall = layers.find((l) => !l.hidden && (l.source === '城防.png' || l.source === 'Fortified.png'));
    if (wall) {
      const b = box(wall);
      const size = 74;
      overrides.push({
        key: 'fakeCity.noCity',
        x: Math.round(b.x + (b.w - size) / 2),
        y: Math.round(b.y + (b.h - size) / 2),
        width: size,
        height: size,
      });
    } else unresolved.push('城防墙');
  }

  // 攻击能力：按图标 id 匹配图层
  const usedAbility = new Set<Layer>();
  record.attackAbilities.forEach((iconId, i) => {
    const accepts = (source: string | null) => {
      if (!source) return false;
      if (SOURCE_ICON[source] === iconId) return true;
      // 剧毒能力复用 Attack - Poison 图标
      return iconId === 'ability.poison' && source === 'Attack - Poison.png';
    };
    const l = layers.find((layer) => !layer.hidden && !usedAbility.has(layer) && accepts(layer.source));
    if (l) {
      usedAbility.add(l);
      const b = box(l);
      overrides.push({ key: `attackAbility.${i}`, x: b.x, y: b.y, width: b.w, height: b.h });
    } else {
      unresolved.push(`攻击能力 ${iconId}`);
    }
  });

  result[record.id] = { number: record.number, overrides, unresolved };
}

const total = Object.values(result).reduce((n, r) => n + r.overrides.length, 0);
fs.writeFileSync(outPath, JSON.stringify(result, null, 1), 'utf8');
console.log('cards', Object.keys(result).length, 'overrides', total);
const unresolvedCount = Object.values(result).reduce((n, r) => n + r.unresolved.length, 0);
console.log('unresolved', unresolvedCount);
for (const [id, r] of Object.entries(result)) {
  if (r.unresolved.length) console.log(' ', id, r.number, r.unresolved.join('、'));
}
