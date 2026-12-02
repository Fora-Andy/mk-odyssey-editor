/**
 * 从成品卡图重建全部基础行动卡（2026-12-02 修订）
 *
 * 之前按「每色 16 张」的假设只导入了 12 张，且编号是顺序编的，与作者导出的卡号对不上。
 * 核对图片后发现真实结构是：
 *
 *   4 套牌框（红 / 白 / 蓝 / 绿）× 3 个行动 × 4 个角色徽章（AAA / BBB / CCC / DDD）
 *   = 48 张唯一卡；导出文件里有 16 个重复槽位（与首个槽位逐像素相同）。
 *
 * 文本取自 PSD 文本层（已在上一轮导入），四色徽章共用同一段文本；
 * 卡号用成品卡的文件号，插画仍然裁上半部（0..546）。
 *
 * 产物：F:\dsh\MK\odyssey-private\import\{actions.json, action-art.json}
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/rebuild-basic-actions-2026-12-02.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const PRIVATE = 'F:/dsh/MK/odyssey-private/import';
const FACE_DIR = 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/卡牌导出/大卡png/正面';
const ART_HEIGHT = 546;
const CARD_WIDTH = 822;
const SCALE = Number((1 / (1122 / ART_HEIGHT)).toFixed(5));
const OFFSET_Y = -Math.round((1122 - ART_HEIGHT) / 2);

type ColorSet = 'red' | 'white' | 'blue' | 'green';
type Character = 'AAA' | 'BBB' | 'CCC' | 'DDD';

/** 图片里每组 4 个槽位 = 同一行动的 4 个角色徽章；重复槽位已剔除（只保留每个角色第一个） */
const GROUPS: {
  color: ColorSet;
  title: string;
  slots: { slot: number; badge: Character }[];
}[] = [
  { color: 'red', title: '狂怒', slots: [{ slot: 60, badge: 'AAA' }, { slot: 62, badge: 'CCC' }, { slot: 64, badge: 'DDD' }, { slot: 66, badge: 'BBB' }] },
  { color: 'red', title: '威胁', slots: [{ slot: 68, badge: 'BBB' }, { slot: 69, badge: 'AAA' }, { slot: 70, badge: 'DDD' }, { slot: 71, badge: 'CCC' }] },
  { color: 'red', title: '随机应变', slots: [{ slot: 72, badge: 'CCC' }, { slot: 73, badge: 'DDD' }, { slot: 74, badge: 'AAA' }, { slot: 75, badge: 'BBB' }] },
  { color: 'white', title: '承诺', slots: [{ slot: 76, badge: 'CCC' }, { slot: 77, badge: 'DDD' }, { slot: 78, badge: 'AAA' }, { slot: 79, badge: 'BBB' }] },
  { color: 'white', title: '敏捷', slots: [{ slot: 80, badge: 'BBB' }, { slot: 81, badge: 'AAA' }, { slot: 82, badge: 'DDD' }, { slot: 83, badge: 'CCC' }] },
  { color: 'white', title: '魔力汲取', slots: [{ slot: 88, badge: 'DDD' }, { slot: 89, badge: 'AAA' }, { slot: 90, badge: 'BBB' }, { slot: 91, badge: 'CCC' }] },
  { color: 'blue', title: '决心', slots: [{ slot: 92, badge: 'CCC' }, { slot: 93, badge: 'DDD' }, { slot: 94, badge: 'AAA' }, { slot: 95, badge: 'BBB' }] },
  { color: 'blue', title: '晶化', slots: [{ slot: 96, badge: 'BBB' }, { slot: 97, badge: 'AAA' }, { slot: 98, badge: 'DDD' }, { slot: 99, badge: 'CCC' }] },
  { color: 'blue', title: '耐力', slots: [{ slot: 100, badge: 'DDD' }, { slot: 101, badge: 'AAA' }, { slot: 102, badge: 'BBB' }, { slot: 103, badge: 'CCC' }] },
  { color: 'green', title: '凝结', slots: [{ slot: 108, badge: 'CCC' }, { slot: 109, badge: 'DDD' }, { slot: 110, badge: 'AAA' }, { slot: 111, badge: 'BBB' }] },
  { color: 'green', title: '宁静', slots: [{ slot: 112, badge: 'BBB' }, { slot: 113, badge: 'AAA' }, { slot: 114, badge: 'DDD' }, { slot: 115, badge: 'CCC' }] },
  { color: 'green', title: '行进', slots: [{ slot: 116, badge: 'CCC' }, { slot: 117, badge: 'DDD' }, { slot: 118, badge: 'AAA' }, { slot: 119, badge: 'BBB' }] },
];

/** 文本来自上一轮 PSD 导入（4 个角色共用） */
const TEXT: Record<string, { basic: string; power: string }> = {};
const previous = JSON.parse(fs.readFileSync(path.join(PRIVATE, 'actions.json'), 'utf8')) as {
  title: string;
  basicText: string;
  powerText: string;
}[];
for (const record of previous) {
  if (!TEXT[record.title]) TEXT[record.title] = { basic: record.basicText, power: record.powerText };
}

const records: any[] = [];
const art: Record<string, string> = {};

for (const group of GROUPS) {
  const text = TEXT[group.title];
  if (!text) throw new Error(`缺少「${group.title}」的文本`);
  for (const { slot, badge } of group.slots) {
    const id = `action-${slot}`;
    const file = path.join(FACE_DIR, `${slot}.png`);
    const img = await loadImage(file);
    const canvas = createCanvas(CARD_WIDTH, ART_HEIGHT);
    canvas.getContext('2d').drawImage(img, 0, 0, CARD_WIDTH, ART_HEIGHT, 0, 0, CARD_WIDTH, ART_HEIGHT);
    art[`action-art:${id}`] = canvas.toDataURL('image/jpeg', 0.88);
    records.push({
      schemaVersion: 1,
      id,
      number: String(slot),
      title: group.title,
      colorSet: group.color,
      rank: 'I',
      badge: { kind: 'character', character: badge },
      timings: [],
      tier: 'basic',
      basicText: text.basic,
      powerText: text.power,
      art: { assetId: `action-art:${id}`, scale: SCALE, offsetY: OFFSET_Y },
      notes: `来源：成品卡 ${slot}.png（${group.color} 框，角色 ${badge}）`,
    });
  }
}

// 强力行动保持原样（文本来自作者表格），插画同样从成品卡裁上半部
for (const record of previous) {
  if (Number(record.number) >= 124) {
    const slot = Number(record.number);
    const img = await loadImage(path.join(FACE_DIR, `${slot}.png`));
    const canvas = createCanvas(CARD_WIDTH, ART_HEIGHT);
    canvas.getContext('2d').drawImage(img, 0, 0, CARD_WIDTH, ART_HEIGHT, 0, 0, CARD_WIDTH, ART_HEIGHT);
    art[`action-art:${record.id}`] = canvas.toDataURL('image/jpeg', 0.88);
    record.art = { assetId: `action-art:${record.id}`, scale: SCALE, offsetY: OFFSET_Y };
    records.push(record);
  }
}

records.sort((a, b) => Number(a.number) - Number(b.number));
fs.writeFileSync(path.join(PRIVATE, 'actions.json'), JSON.stringify(records, null, 2));
fs.writeFileSync(path.join(PRIVATE, 'action-art.json'), JSON.stringify(art));
console.log(JSON.stringify({
  total: records.length,
  basic: records.filter((r) => Number(r.number) < 124).length,
  advanced: records.filter((r) => Number(r.number) >= 124).length,
  art: Object.keys(art).length,
  scale: SCALE,
  offsetY: OFFSET_Y,
}, null, 2));
