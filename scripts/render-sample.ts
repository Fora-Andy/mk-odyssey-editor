import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import fs from 'node:fs';
import path from 'node:path';
import { ENEMIES } from '../src/data/enemies';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { renderEnemy } from '../src/core/renderer';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import { DESIGN_SIZE } from '../src/core/design';
import { drawPunch, punchSizePx } from '../src/core/punch';
import type { AssetStore } from '../src/core/renderer';

const assetRoot = path.resolve('public/assets');
const images = new Map<string, unknown>();

GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);

async function loadStore(): Promise<AssetStore> {
  const paths = new Set<string>(Object.values(ICONS).map((i) => i.asset));
  for (const p of allBakedAssets()) paths.add(p);
  for (const p of allRenownAssets()) paths.add(p);
  for (const e of ENEMIES) if (e.art?.assetId) paths.add(e.art.assetId);
  for (const p of paths) images.set(p, await loadImage(path.join(assetRoot, p)));
  return { get: (p) => images.get(p) as never };
}

const outDir = path.resolve('tests/output');
fs.mkdirSync(outDir, { recursive: true });

const store = await loadStore();

for (const record of ENEMIES) {
  const { vm, warnings } = buildEnemyViewModel(record);
  const design = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
  const dctx = design.getContext('2d');
  const renderResult = renderEnemy(dctx as unknown as CanvasRenderingContext2D, vm, store);
  const allWarnings = [...warnings, ...renderResult.warnings];
  console.log(record.number, record.name, 'placements', vm.placements.length, 'warnings', allWarnings);
  fs.writeFileSync(path.join(outDir, `${record.number}_design_461.png`), design.toBuffer('image/png'));

  for (const mode of ['cut', 'bleed'] as const) {
    const size = punchSizePx(mode, 300);
    const out = createCanvas(size, size);
    drawPunch(out.getContext('2d') as unknown as CanvasRenderingContext2D, design as unknown as CanvasImageSource, {
      mode,
      dpi: 300,
    });
    fs.writeFileSync(path.join(outDir, `${record.number}_${mode}_${size}.png`), out.toBuffer('image/png'));
  }
}
console.log('written to', outDir);
