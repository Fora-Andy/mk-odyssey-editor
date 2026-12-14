/**
 * 2026-11-29 出血页证据（无模板图层）：1791×1199 @300 DPI。
 *
 * 只保留敌人底色 + 圆形敌人内容；不绘制模板标题/步骤/logo/黑圈/品红圈。
 *
 * 用法：npx vite-node scripts/archive/2026-11/render-template-bleed-evidence-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { renderBleedPage, renderPunch } from '../../../src/core/render-canvas';
import { CIRCLE_TEMPLATE } from '../../../src/core/template-bleed';
import { ICONS } from '../../../src/core/icons';
import { allBakedAssets } from '../../../src/core/baked';
import { allRenownAssets } from '../../../src/core/renown';
import { readPngDpiDataUrl, withPngDpiBytes } from '../../../src/core/png-dpi';
import { GHOST, NEWBIE } from '../../../src/data/enemies';
import type { AssetStore } from '../../../src/core/renderer';
import type { EnemyRecord } from '../../../src/core/types';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_出血页');
fs.mkdirSync(OUT, { recursive: true });
GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');

const assets = new Map<string, unknown>();
const assetIds = new Set([
  ...Object.values(ICONS).map((icon) => icon.asset),
  ...allBakedAssets(),
  ...allRenownAssets(),
  ...[GHOST, NEWBIE].map((r) => r.art?.assetId).filter((x): x is string => !!x),
]);
for (const asset of assetIds) {
  try { assets.set(asset, await loadImage(path.join(ROOT, 'public/assets', asset))); } catch { /* 渲染器报告 */ }
}
const store: AssetStore = { get: (asset) => assets.get(asset) as never };
const factory = (w: number, h: number) => createCanvas(w, h);

function save(record: EnemyRecord, suffix: string) {
  const result = renderBleedPage(record, store, factory);
  fs.writeFileSync(
    path.join(OUT, `出血页_${suffix}_1791x1199.png`),
    withPngDpiBytes(result.canvas.toBuffer('image/png'), 300),
  );
  const crop = createCanvas(520, 520);
  crop.getContext('2d').drawImage(
    result.canvas,
    CIRCLE_TEMPLATE.center.x - 260,
    CIRCLE_TEMPLATE.center.y - 260,
    520,
    520,
    0,
    0,
    520,
    520,
  );
  fs.writeFileSync(path.join(OUT, `敌人局部_${suffix}.png`), withPngDpiBytes(crop.toBuffer('image/png'), 300));
  return { dataUrl: result.dataUrl, warnings: result.warnings };
}

const ghost = save(GHOST, '鬼魂');
const newbie = save(NEWBIE, '菜鸟');

const cut = renderPunch(GHOST, store, { mode: 'cut', dpi: 300 }, factory);
fs.writeFileSync(path.join(OUT, '裁切_鬼魂_378_300dpi.png'), withPngDpiBytes(cut.canvas.toBuffer('image/png'), 300));

fs.writeFileSync(
  path.join(OUT, '验证.json'),
  JSON.stringify(
    {
      page: CIRCLE_TEMPLATE,
      bleed: {
        ghost: { width: 1791, height: 1199, dpi: readPngDpiDataUrl(ghost.dataUrl), warnings: ghost.warnings },
        newbie: { width: 1791, height: 1199, dpi: readPngDpiDataUrl(newbie.dataUrl), warnings: newbie.warnings },
      },
      cut: { width: 378, height: 378, dpi: readPngDpiDataUrl(cut.dataUrl) },
      templateLayer: 'removed',
      sourceLayout: 'F:/dsh/MK/mk民间扩展/奥德赛/敌人/Template-Circle Tiles 1.26.psd',
    },
    null,
    2,
  ),
);

console.log(JSON.stringify({ out: OUT }, null, 2));
