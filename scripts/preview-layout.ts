import path from 'node:path';
import fs from 'node:fs';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderDesign } from '../src/core/render-canvas';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import type { EnemyRecord } from '../src/core/types';
import type { AssetStore } from '../src/core/renderer';

GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'), 'Bangle Normal');

const root = path.resolve('public/assets');
const images = new Map<string, unknown>();
const create = (w: number, h: number) => createCanvas(w, h);
const store: AssetStore = { get: (p) => images.get(p) as never };

const paths = new Set<string>(Object.values(ICONS).map((i) => i.asset));
for (const p of allBakedAssets()) paths.add(p);
for (const p of allRenownAssets()) paths.add(p);
for (const p of paths) { try { images.set(p, await loadImage(path.join(root, p))); } catch {} }

const record: EnemyRecord = {
  schemaVersion: 1, id: 'synthetic', number: '999', name: '多图标测试', kind: 'enemy',
  color: 'green', templateId: 'enemy.base', templateVersion: 1,
  armour: { value: 5, variant: 'none' },
  attacks: [
    { element: 'fire', value: 2, abilities: [] },
    { element: 'ice', value: 3, abilities: [] },
    { element: 'poison', value: 2, abilities: [] },
  ],
  attackAbilities: ['ability.fast', 'ability.brutal', 'ability.heavy'],
  defence: { resistances: ['resist.ice', 'resist.fire'], abilities: ['def.barrier', 'def.perseverance'] },
  rewards: { renown: 3, reputation: -1 },
  summons: [{ color: 'green', count: 0 }, { color: 'blue', count: 1 }],
};

const { canvas, warnings } = renderDesign(record, store, create);
fs.writeFileSync(path.resolve('tests/output/synthetic_layout.png'), canvas.toBuffer('image/png'));
console.log('warnings', warnings);
