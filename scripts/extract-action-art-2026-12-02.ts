/**
 * 从作者已导出的成品卡图里裁出「行动卡插画区」，供编辑器复现卡面（2026-12-02）
 *
 * 背景：行动卡牌框（`action/frames/{color}-back.png`）是通用底纹，**没有每张卡的插画**；
 * 作者导出的成品卡（`大卡png/正面/N.png`）上半部就是插画+牌框。
 * 这里把每张卡的 0..546 区域裁下来，作为 `record.art` 的图片写进私用数据，
 * 同时导出 colorSet 让编辑器按同一套牌框渲染——渲染器会先画牌框、再画插画、
 * 最后盖回文本框，So 只要插画区与牌框对齐，成品就与原卡几乎一致。
 *
 * 产物：`F:\dsh\MK\odyssey-private\import\action-art.json`
 *   { "action-art:action-60": "data:image/jpeg;base64,...", ... }
 * 由 `/import/` 页面写进 IndexedDB（db=mk-odyssey-card-generator, store=art）。
 *
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/extract-action-art-2026-12-02.ts
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const FACE_DIR = 'F:/dsh/MK/mk民间扩展/奥德赛/卡牌/卡牌导出/大卡png/正面';
const ACTIONS = 'F:/dsh/MK/odyssey-private/import/actions.json';
const OUT = 'F:/dsh/MK/odyssey-private/import/action-art.json';

/** 插画区高度：标题牌上沿（ACTION_TEXT_BOX_TOP） */
const ART_HEIGHT = 546;
const CARD_WIDTH = 822;
const CARD_HEIGHT = 1122;
const JPEG_QUALITY = 88;

const actions = JSON.parse(fs.readFileSync(ACTIONS, 'utf8')) as { number: string; title: string; id: string }[];
const result: Record<string, string> = {};
const missing: string[] = [];

for (const record of actions) {
  const file = path.join(FACE_DIR, `${Number(record.number)}.png`);
  if (!fs.existsSync(file)) {
    missing.push(`${record.number} ${record.title}`);
    continue;
  }
  const img = await loadImage(file);
  const canvas = createCanvas(CARD_WIDTH, ART_HEIGHT);
  const ctx = canvas.getContext('2d');
  // 原卡 822×1122，上半部直接 1:1 裁切
  ctx.drawImage(img, 0, 0, CARD_WIDTH, ART_HEIGHT, 0, 0, CARD_WIDTH, ART_HEIGHT);
  const dataUrl = canvas.toDataURL('image/jpeg', JPEG_QUALITY / 100);
  result[`action-art:${record.id}`] = dataUrl;
}

fs.writeFileSync(OUT, JSON.stringify(result, null, 0));
const sizeMB = (Buffer.byteLength(JSON.stringify(result)) / 1048576).toFixed(1);
console.log(JSON.stringify({ extracted: Object.keys(result).length, missing, out: OUT, sizeMB: Number(sizeMB), artHeight: ART_HEIGHT, cardHeight: CARD_HEIGHT }, null, 2));
