import fs from 'node:fs';
import path from 'node:path';
import { shapeOverlapRatio, type VisibleBounds } from '../../../src/core/geometry';

const file = path.resolve('docs/00_冲压预览/2026-11-28_实际反馈复核/当前复核.json');
const report = JSON.parse(fs.readFileSync(file, 'utf8')) as Record<string, {
  placements: { key: string; iconId: string; visible: VisibleBounds }[];
}>;
for (const [id, data] of Object.entries(report)) {
  if (!id.includes('残暴迅捷刺杀') && !id.includes('负声誉_迅捷刺杀')) continue;
  const overlaps: Record<string, number> = {};
  for (let i = 0; i < data.placements.length; i += 1) {
    for (let j = i + 1; j < data.placements.length; j += 1) {
      const a = data.placements[i];
      const b = data.placements[j];
      if (!a.key.startsWith('attackAbility.') && !b.key.startsWith('attackAbility.')) continue;
      overlaps[`${a.iconId} + ${b.iconId}`] = shapeOverlapRatio(a.visible, b.visible);
    }
  }
  console.log(id, JSON.stringify(overlaps, null, 2));
}
