/**
 * 卡面字体（2026-11-30）
 *
 * 1. 随包字体都在 `public/assets/fonts/` 且能注册进 canvas（浏览器走 FontFace，Node 走 GlobalFonts）；
 * 2. 字体栈跟编辑器语言绑定：中文标题用 Source Han Serif SC Heavy（之前的 STSong 太细），
 *    英文标题用 Bangle Normal、正文用 MoolBoran（作者《PnP/Fonts.txt》里列的两个免费字体）；
 * 3. 真渲染验证：中文标题比旧 STSong 方案更粗（墨量更多），且切换语言后卡面确实换字体。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  BUNDLED_FONTS,
  FONT_FAMILIES,
  bodyFont,
  getFontLang,
  setFontLang,
  titleFont,
} from '../src/core/fonts';
import { renderActionCard } from '../src/core/action/renderer';
import {
  ACTION_BADGE_ASSET,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ACTION_ICON_ASSETS,
  ACTION_TITLE,
  ACTION_TEXT,
} from '../src/core/action/template';
import { TIMING_ASSET } from '../src/core/cards/template';
import type { ActionRecord } from '../src/core/action/types';

const root = path.resolve('public/assets');
const create = (w: number, h: number) => createCanvas(w, h);

async function store() {
  const map = new Map<string, unknown>();
  const assets = [
    ...Object.values(ACTION_FRAME_BACK_ASSET),
    ...Object.values(ACTION_FRAME_PANEL_ASSET),
    ...ACTION_ICON_ASSETS,
    ...Object.values(ACTION_BADGE_ASSET.character),
    ...Object.values(ACTION_BADGE_ASSET.level),
    ...Object.values(TIMING_ASSET),
  ];
  for (const asset of assets) map.set(asset, await loadImage(path.join(root, asset)));
  return { get: (p: string) => map.get(p) };
}

const record: ActionRecord = {
  schemaVersion: 1,
  id: 'font-test',
  number: 'F01',
  tier: 'basic',
  title: '狂怒',
  colorSet: 'green',
  basicText: '移动力2',
  powerText: '移动力4',
  timings: ['movement'],
  badge: { kind: 'none' },
  notes: '',
} as ActionRecord;

/** 统计标题栏区域的深色墨量（字越粗/越大，墨量越多） */
function titleInk(ctxCanvas: CanvasRenderingContext2D | any): number {
  const left = Math.round(ACTION_TITLE.x - 260);
  const top = Math.round(ACTION_TITLE.y - 34);
  const width = 520;
  const height = 68;
  const image = ctxCanvas.getImageData(left, top, width, height).data;
  let ink = 0;
  for (let i = 0; i < image.length; i += 4) {
    const luminance = 0.299 * image[i] + 0.587 * image[i + 1] + 0.114 * image[i + 2];
    if (image[i + 3] > 128 && luminance < 110) ink += 1;
  }
  return ink;
}

describe('卡面字体：随包 + 语言切换', () => {
  it('四个随包字体文件存在且非空', () => {
    for (const font of BUNDLED_FONTS) {
      const file = path.join(root, font.file);
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.statSync(file).size, font.file).toBeGreaterThan(5_000);
    }
    expect(BUNDLED_FONTS.map((f) => f.family)).toEqual(
      expect.arrayContaining([FONT_FAMILIES.bangle, FONT_FAMILIES.hanSerifHeavy, FONT_FAMILIES.moolboran]),
    );
  });

  it('字体栈跟语言一致', () => {
    expect(titleFont('zh')).toContain(FONT_FAMILIES.hanSerifHeavy);
    expect(titleFont('zh')).toContain('STSong'); // 缺字（空格/中文标点）回退
    expect(titleFont('en')).toContain(FONT_FAMILIES.bangle);
    expect(titleFont('en')).not.toContain(FONT_FAMILIES.hanSerifHeavy);
    expect(bodyFont('en')).toContain(FONT_FAMILIES.moolboran);
    expect(bodyFont('zh')).toContain('SimHei');
    // 默认值随 setFontLang 变
    setFontLang('en');
    expect(getFontLang()).toBe('en');
    expect(titleFont()).toBe(titleFont('en'));
    setFontLang('zh');
    expect(titleFont()).toBe(titleFont('zh'));
  });

  it('中文标题比旧的 STSong 方案更粗（墨量更多）', () => {
    const measure = (family: string) => {
      const canvas = createCanvas(300, 90);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = `700 44px ${family}`;
      ctx.fillText('狂怒', 150, 45);
      const data = ctx.getImageData(0, 0, 300, 90).data;
      let ink = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) ink += 1;
      return ink;
    };
    const oldInk = measure(`'STSong', 'SimSun', serif`);
    const newInk = measure(titleFont('zh'));
    expect(oldInk).toBeGreaterThan(200);
    // 重宋体应在旧宋体基础上明显加粗
    expect(newInk).toBeGreaterThan(oldInk * 1.05);
  });

  it('切换语言后卡面输出不同（字体真的生效）', async () => {
    const assets = await store();
    setFontLang('zh');
    const zh = renderActionCard(record, assets, create).canvas;
    setFontLang('en');
    const en = renderActionCard(record, assets, create).canvas;
    setFontLang('zh');
    const zhInk = titleInk(zh.getContext('2d'));
    const enInk = titleInk(en.getContext('2d'));
    // 同一段中文在 Bangle（无中文字形）与宋体下墨量必然不同
    expect(Math.abs(zhInk - enInk)).toBeGreaterThan(30);
  });

  it('长标题自动缩小，不超出标题栏', async () => {
    const assets = await store();
    const longRecord = { ...record, title: '非常非常长的行动卡标题测试' } as ActionRecord;
    const empty = renderActionCard({ ...record, title: '' } as ActionRecord, assets, create).canvas;
    const filled = renderActionCard(longRecord, assets, create).canvas;
    const region = { x: 140, y: Math.round(ACTION_TITLE.y) - 40, w: 540, h: 80 };
    const a = empty.getContext('2d').getImageData(region.x, region.y, region.w, region.h).data;
    const b = filled.getContext('2d').getImageData(region.x, region.y, region.w, region.h).data;
    let minX = region.w, maxX = 0, count = 0;
    for (let y = 0; y < region.h; y += 1) {
      for (let x = 0; x < region.w; x += 1) {
        const i = (y * region.w + x) * 4;
        const diff = Math.abs(a[i] - b[i]) + Math.abs(a[i + 1] - b[i + 1]) + Math.abs(a[i + 2] - b[i + 2]);
        if (diff > 60) {
          count += 1;
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    expect(count).toBeGreaterThan(1500);
    // 标题墨迹必须落在标题栏内沿以内（titleMaxWidth 460 左右）
    expect(maxX - minX).toBeLessThanOrEqual(ACTION_TEXT.titleMaxWidth + 6);
    expect(ACTION_TEXT.titleMaxWidth).toBeLessThan(540);
  });
});
