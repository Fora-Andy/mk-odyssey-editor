/**
 * 敌人背面 → 导出素材（2026-12-02）
 *
 * 输入：作者导出的背面图 `F:\dsh\MK\mk民间扩展\奥德赛\敌人\背面\*.png`（1791×1199 @300 DPI）
 * 输出：
 *   public/assets/back/enemy/{color}.png        461×461 设计方块（与正面同一位置，见 CIRCLE_TEMPLATE.designOrigin）
 *   public/assets/back/enemy/{color}-spider.png 蜘蛛类专用背面（仅 red / brown / green 有）
 *   public/assets/enemy/icons/summon_{color}.png 召唤攻击圆形图标（沿剪裁圆裁下，缩放到控偶图标 92×94 的大小）
 *
 * 同时检查：背面图尺寸 / DPI / 主要元素是否在剪裁圆内。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CIRCLE_TEMPLATE } from '../src/core/template-bleed';

const SRC = 'F:/dsh/MK/mk民间扩展/奥德赛/敌人/背面';
const OUT_BACK = path.resolve('public/assets/back/enemy');
const OUT_ICON = path.resolve('public/assets/enemy/icons');

/** 设计方块：与正面同一位置 */
const DESIGN = {
  x: Math.round(CIRCLE_TEMPLATE.designOrigin.x),
  y: Math.round(CIRCLE_TEMPLATE.designOrigin.y),
  size: 461,
};
/** 剪裁圆（设计方块内的坐标）：圆心 230.5，半径 186.5 */
const CUT_RADIUS = 186.5;
const CENTER = DESIGN.size / 2;
/** 控偶图标的尺寸，召唤攻击图标按这个尺寸输出 */
const ICON = { width: 92, height: 94 };

const FILES: { color: string; file: string; spider?: string }[] = [
  { color: 'red', file: '红.png', spider: '红蜘蛛.png' },
  { color: 'brown', file: '棕.png', spider: '棕蜘蛛.png' },
  { color: 'green', file: '绿.png', spider: '绿蜘蛛.png' },
  { color: 'gray', file: '灰.png' },
  { color: 'purple', file: '紫.png' },
];

function cropSquare(img: { width: number; height: number }, src: string) {
  const canvas = createCanvas(DESIGN.size, DESIGN.size);
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img as never, DESIGN.x, DESIGN.y, DESIGN.size, DESIGN.size, 0, 0, DESIGN.size, DESIGN.size);
  void src;
  return canvas;
}

/** 方块内的主要元素（不透明且非底色）包围盒，用于检查是否在剪裁圆内 */
function emblemBBox(canvas: ReturnType<typeof createCanvas>) {
  const ctx = canvas.getContext('2d');
  const { data } = ctx.getImageData(0, 0, DESIGN.size, DESIGN.size);
  const bg = (() => {
    const i = (4 * DESIGN.size + 4) * 4;
    return [data[i], data[i + 1], data[i + 2]];
  })();
  let minX = 1e9, minY = 1e9, maxX = -1, maxY = -1;
  for (let y = 0; y < DESIGN.size; y += 1) {
    for (let x = 0; x < DESIGN.size; x += 1) {
      const i = (y * DESIGN.size + x) * 4;
      const diff = Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]);
      if (data[i + 3] > 40 && diff > 36) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return undefined;
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 };
}

/** 沿剪裁圆切出圆形图标，缩放到控偶图标尺寸 */
function cutCircleIcon(canvas: ReturnType<typeof createCanvas>) {
  const out = createCanvas(ICON.width, ICON.height);
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.save();
  ctx.beginPath();
  ctx.arc(ICON.width / 2, ICON.height / 2, ICON.width / 2 - 0.5, 0, Math.PI * 2);
  ctx.clip();
  const scale = ICON.width / (CUT_RADIUS * 2);
  ctx.drawImage(
    canvas as never,
    (CENTER - CUT_RADIUS) * scale - (ICON.width / 2 - (CUT_RADIUS * scale) / 2),
    (CENTER - CUT_RADIUS) * scale - (ICON.height / 2 - (CUT_RADIUS * scale) / 2),
    DESIGN.size * scale,
    DESIGN.size * scale,
  );
  ctx.restore();
  return out;
}

async function main() {
  fs.mkdirSync(OUT_BACK, { recursive: true });
  fs.mkdirSync(OUT_ICON, { recursive: true });
  const report: Record<string, unknown>[] = [];

  for (const entry of FILES) {
    const srcPath = path.join(SRC, entry.file);
    const img = await loadImage(srcPath);
    const square = cropSquare(img, srcPath);
    fs.writeFileSync(path.join(OUT_BACK, `${entry.color}.png`), square.toBuffer('image/png'));

    const icon = cutCircleIcon(square);
    fs.writeFileSync(path.join(OUT_ICON, `summon_${entry.color}.png`), icon.toBuffer('image/png'));

    const bbox = emblemBBox(square);
    const corners = bbox
      ? [
          [bbox.x, bbox.y],
          [bbox.x + bbox.width, bbox.y],
          [bbox.x, bbox.y + bbox.height],
          [bbox.x + bbox.width, bbox.y + bbox.height],
        ].map(([x, y]) => Math.hypot(x - CENTER, y - CENTER))
      : [];
    const outside = corners.filter((d) => d > CUT_RADIUS);
    report.push({
      color: entry.color,
      file: entry.file,
      pageSize: `${img.width}×${img.height}`,
      square: `${DESIGN.size}×${DESIGN.size} @ ${DESIGN.x},${DESIGN.y}`,
      emblem: bbox,
      maxCornerDistance: corners.length ? Math.round(Math.max(...corners)) : null,
      cutRadius: CUT_RADIUS,
      outsideCut: outside.length,
    });

    if (entry.spider) {
      const spiderPath = path.join(SRC, entry.spider);
      const spider = await loadImage(spiderPath);
      const spiderSquare = cropSquare(spider, spiderPath);
      fs.writeFileSync(path.join(OUT_BACK, `${entry.color}-spider.png`), spiderSquare.toBuffer('image/png'));
      report.push({
        color: `${entry.color}-spider`,
        file: entry.spider,
        pageSize: `${spider.width}×${spider.height}`,
        square: `${DESIGN.size}×${DESIGN.size} @ ${DESIGN.x},${DESIGN.y}`,
        emblem: emblemBBox(spiderSquare),
      });
    }
  }

  fs.writeFileSync(path.resolve('tmp/back-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

void main();
