/**
 * 2026-12-09 部队「魔力」图标：红/白/绿/蓝 四色证据。
 *
 * 输出：docs/00_冲压预览/2026-12-09_魔力图标/
 *  - 01_魔力_四色_部队预览.png
 *  - 02_魔力_四色素材.png
 *  - 00_验收报告.json
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-magic-2026-12-09.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import '../../../tests/setup-fonts';
import { loadCardStore } from '../../../tests/enemy-card-fixtures';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';
import { unitCardOps } from '../../../src/core/cards/renderer';
import {
  UNIT_MAGIC_COLORS,
  UNIT_MAGIC_LABEL,
  UNIT_MAGIC_LAYOUT,
  unitMagicAsset,
  unitPsdLayerAssets,
} from '../../../src/core/cards/template';

const OUT = 'docs/00_冲压预览/2026-12-09_魔力图标';
fs.mkdirSync(OUT, { recursive: true });
const store = await loadCardStore(unitPsdLayerAssets());
const effects = [
  '移动力2。本回合中森林、丘陵和沼泽的移动费用降低1点，最低至0。',
  '格挡3。相邻的友方部队获得格挡+1，持续到本回合结束。',
  '攻击时若目标有护甲，改为造成火焰伤害。',
  '重整：弃置一张创伤卡牌，然后摸一张牌。',
];
const record = {
  ...UNIT_SAMPLES[0],
  effects,
  effectMagic: ['red', 'white', 'green', 'blue'],
  bodyText: '',
};
const { ops, warnings } = unitCardOps(record, (w, h) => createCanvas(w, h), store);
const canvas = createCanvas(822, 1122);
const ctx = canvas.getContext('2d');
for (const op of ops) op.draw(ctx);
fs.writeFileSync(path.join(OUT, '01_魔力_四色_部队预览.png'), canvas.toBuffer('image/png'));

const iconSheet = createCanvas(4 * 120 + 24, 150);
const ictx = iconSheet.getContext('2d');
ictx.fillStyle = '#14151a';
ictx.fillRect(0, 0, iconSheet.width, iconSheet.height);
ictx.fillStyle = '#f5d98b';
ictx.font = 'bold 16px "Microsoft YaHei", sans-serif';
ictx.fillText('作者 PSD 魔力图层（x=145，86×85）', 12, 24);
for (const [index, color] of UNIT_MAGIC_COLORS.entries()) {
  const image = await loadImage(path.join('public/assets', unitMagicAsset(color)));
  const x = 16 + index * 120;
  ictx.drawImage(image, x, 42);
  ictx.fillStyle = '#9aa0ae';
  ictx.font = '14px "Microsoft YaHei", sans-serif';
  ictx.fillText(`${UNIT_MAGIC_LABEL[color].zh} · ${color}`, x, 142);
}
fs.writeFileSync(path.join(OUT, '02_魔力_四色素材.png'), iconSheet.toBuffer('image/png'));

const report = {
  date: '2026-12-09',
  warnings,
  layout: UNIT_MAGIC_LAYOUT,
  magic: ops
    .filter((op) => op.key.startsWith('magic.'))
    .map((op) => ({ key: op.key, name: op.name, box: op.box })),
};
fs.writeFileSync(path.join(OUT, '00_验收报告.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
console.log(`写出 ${OUT}；warnings ${warnings.length}`);
for (const op of ops.filter((item) => item.key.startsWith('magic.'))) console.log(op.key, op.name, op.box);
