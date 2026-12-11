/**
 * 2026-12-11：点燃护甲红字改用 Photoshop 红色字体烘焙（与白色护甲数字同一套烘焙方式），
 * 不再用“把白色数字整块填红”的做法（后者会在笔画边缘留下白色/浅色噪点）。
 *
 * 这里锁住素材结果：0–29 全部存在、106×102、笔画为红色、无近白色残留，
 * 且数字位置与白色烘焙版对齐（同值 diff 包围盒中心差 ≤4px）。
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { bakedValues, getBakedAsset } from '../src/core/baked';
import { getIcon } from '../src/core/icons';

const ASSET_ROOT = path.join('public', 'assets');

interface Pixels {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}

async function pixels(assetPath: string): Promise<Pixels> {
  const image = await loadImage(path.join(ASSET_ROOT, assetPath));
  const canvas = createCanvas(image.width, image.height);
  const context = canvas.getContext('2d');
  context.drawImage(image, 0, 0);
  return {
    width: image.width,
    height: image.height,
    data: context.getImageData(0, 0, image.width, image.height).data,
  };
}

/** 与空白护甲图标做差，得到“数字+阴影”的包围盒。 */
function digitBox(base: Pixels, baked: Pixels): { x0: number; y0: number; x1: number; y1: number } | undefined {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (let y = 0; y < base.height; y += 1) {
    for (let x = 0; x < base.width; x += 1) {
      const i = (y * base.width + x) * 4;
      const diff = Math.abs(base.data[i] - baked.data[i])
        + Math.abs(base.data[i + 1] - baked.data[i + 1])
        + Math.abs(base.data[i + 2] - baked.data[i + 2])
        + Math.abs(base.data[i + 3] - baked.data[i + 3]);
      if (diff <= 30) continue;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return x1 < x0 ? undefined : { x0, y0, x1, y1 };
}

/** 红色笔画的包围盒（R 明显高于 G/B）。 */
function redBox(pixelsValue: Pixels): { x0: number; y0: number; x1: number; y1: number; count: number } {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let count = 0;
  for (let y = 0; y < pixelsValue.height; y += 1) {
    for (let x = 0; x < pixelsValue.width; x += 1) {
      const i = (y * pixelsValue.width + x) * 4;
      const r = pixelsValue.data[i];
      const g = pixelsValue.data[i + 1];
      const b = pixelsValue.data[i + 2];
      const a = pixelsValue.data[i + 3];
      if (a < 128 || r < 140 || r - g < 60 || r - b < 60) continue;
      count += 1;
      x0 = Math.min(x0, x);
      y0 = Math.min(y0, y);
      x1 = Math.max(x1, x);
      y1 = Math.max(y1, y);
    }
  }
  return { x0, y0, x1, y1, count };
}

describe('点燃护甲红字：Photoshop 红色字体烘焙（2026-12-11）', () => {
  it('0–29 全部有烘焙贴图，路径都在 baked.json 里', () => {
    const values = bakedValues('armour.ignite').map(Number).sort((a, b) => a - b);
    expect(values).toEqual(Array.from({ length: 30 }, (_, index) => index));
    for (const value of values) {
      const asset = getBakedAsset('armour.ignite', String(value));
      expect(asset, `${value}`).toBe(`enemy/baked/armour.ignite/${value}.png`);
      expect(fs.existsSync(path.join(ASSET_ROOT, asset!)), asset!).toBe(true);
    }
  });

  it('笔画为红色、没有近白色残留、尺寸与白色烘焙一致', async () => {
    const blank = await pixels('enemy/icons/armour_blank.png');
    for (let value = 0; value <= 29; value += 1) {
      const asset = getBakedAsset('armour.ignite', String(value))!;
      const red = await pixels(asset);
      expect([red.width, red.height], `${value}`).toEqual([106, 102]);
      const box = redBox(red);
      expect(box.count, `${value} 红色像素`).toBeGreaterThan(300);
      // 数字不能贴边：1 位/2 位的包围盒都应在画布中部。
      expect(box.x0, `${value} left`).toBeGreaterThanOrEqual(18);
      expect(box.x1, `${value} right`).toBeLessThanOrEqual(88);
      expect(box.y0, `${value} top`).toBeGreaterThanOrEqual(20);
      expect(box.y1, `${value} bottom`).toBeLessThanOrEqual(80);
      // 旧“整块填红”会在边缘留下近白像素；新烘焙不应有。
      let nearWhite = 0;
      for (let i = 0; i < red.data.length; i += 4) {
        if (red.data[i + 3] < 128) continue;
        if (red.data[i] > 235 && red.data[i + 1] > 235 && red.data[i + 2] > 235) nearWhite += 1;
      }
      expect(nearWhite, `${value} 近白像素`).toBe(0);
      // 与白色烘焙版的位置一致：数字+阴影包围盒中心差 ≤4px。
      const white = await pixels(`enemy/baked/armour/${value}.png`);
      const whiteBox = digitBox(blank, white)!;
      const redBoxValue = digitBox(blank, red)!;
      const dx = Math.abs((whiteBox.x0 + whiteBox.x1) / 2 - (redBoxValue.x0 + redBoxValue.x1) / 2);
      const dy = Math.abs((whiteBox.y0 + whiteBox.y1) / 2 - (redBoxValue.y0 + redBoxValue.y1) / 2);
      expect(dx, `${value} 水平对齐`).toBeLessThanOrEqual(4);
      expect(dy, `${value} 垂直对齐`).toBeLessThanOrEqual(4);
    }
  });

  it('代码兜底颜色与烘焙红一致', () => {
    expect(getIcon('armour.ignite')!.number!.color).toBe('#FB493B');
  });
});
