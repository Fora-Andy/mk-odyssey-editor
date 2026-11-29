import fs from 'node:fs';
import path from 'node:path';
import { ICONS } from '../src/core/icons';
import { ENEMIES } from '../src/data/enemies';

const root = path.resolve('public/assets');
const missing: string[] = [];
for (const icon of Object.values(ICONS)) {
  if (!fs.existsSync(path.join(root, icon.asset))) missing.push(`icon: ${icon.asset}`);
}
for (const e of ENEMIES) {
  if (e.art?.assetId && !fs.existsSync(path.join(root, e.art.assetId))) missing.push(`base: ${e.art.assetId}`);
}
console.log('icons', Object.keys(ICONS).length, 'records', ENEMIES.length, 'missing', missing);
if (missing.length) process.exitCode = 1;
