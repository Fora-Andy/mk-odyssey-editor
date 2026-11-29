/** 从旧卡 overrides 派生「多能力组合」候选档位（只输出，不自动写档位表）。 */

import fs from 'node:fs';
import { importFactTable } from '../src/core/import/factTable';

const csvPath = process.argv[2];
if (!csvPath) {
  console.error('usage: vite-node scripts/derive-ability-profiles.ts <csv>');
  process.exit(1);
}
const result = importFactTable(fs.readFileSync(csvPath, 'utf8'));

type Box = { x: number; y: number; width: number; height: number };
const groups = new Map<string, { icons: string[]; boxes: Record<string, Box>; cards: string[] }>();

for (const record of result.records) {
  if (record.attackAbilities.length < 2) continue;
  const ov = record.overrides ?? [];
  const boxes: Record<string, Box> = {};
  record.attackAbilities.forEach((icon, i) => {
    const o = ov.find((x) => x.key === `attackAbility.${i}`);
    if (o && o.x != null && o.y != null && o.width != null && o.height != null) {
      boxes[icon] = { x: o.x, y: o.y, width: o.width, height: o.height };
    }
  });
  if (Object.keys(boxes).length !== record.attackAbilities.length) continue;
  const key = [...record.attackAbilities].sort().join(',');
  const entry = groups.get(key) ?? { icons: [...record.attackAbilities].sort(), boxes, cards: [] };
  entry.cards.push(record.number);
  groups.set(key, entry);
}

for (const [key, g] of groups) {
  console.log(key, 'cards=', g.cards.join(','), JSON.stringify(g.boxes));
}
