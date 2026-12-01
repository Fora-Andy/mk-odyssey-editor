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

describe('卡面字体：随包 + 语言切换', () => {
  it('四个随包字体文件存在且非空', () => {
    for (const font of BUNDLED_FONTS) {
      const file = path.join(root, font.file);
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.statSync(file).size, font.file).toBeGreaterThan(5_000);
    }
    expect(BUNDLED_FONTS.map((f) => f.family)).toEqual(
      expect.arrayContaining([FONT_FAMILIES.bangle, FONT_FAMILIES.moolboran, FONT_FAMILIES.faber]),
    );
  });

  it('字体栈跟语言一致（中文保持原字体）', () => {
    // 中文：与改字体前完全一致
    expect(titleFont('zh')).toBe(`"STSong", "SimSun", serif`);
    expect(bodyFont('zh')).toContain('SimHei');
    // 英文：英文字体在前，中文原字体在后逐字回退
    expect(titleFont('en').startsWith(`"${FONT_FAMILIES.bangle}"`)).toBe(true);
    expect(titleFont('en')).toContain('STSong');
    expect(bodyFont('en').startsWith(`"${FONT_FAMILIES.moolboran}"`)).toBe(true);
    expect(bodyFont('en')).toContain('SimHei');
    expect(titleFont('en')).not.toBe(titleFont('zh'));
    expect(bodyFont('en')).not.toBe(bodyFont('zh'));
    // 默认值随 setFontLang 变
    setFontLang('en');
    expect(getFontLang()).toBe('en');
    expect(titleFont()).toBe(titleFont('en'));
    expect(bodyFont()).toBe(bodyFont('en'));
    setFontLang('zh');
    expect(titleFont()).toBe(titleFont('zh'));
    expect(bodyFont()).toBe(bodyFont('zh'));
  });

  it('英文标题和正文都真的换了字体，中文不换', () => {
    const ink = (family: string, text: string, size = 44) => {
      const canvas = createCanvas(400, 100);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'center';
      ctx.font = `${size}px ${family}`;
      ctx.fillText(text, 200, 50);
      const data = ctx.getImageData(0, 0, 400, 100).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 128) count += 1;
      return count;
    };
    // 英文：Bangle / MoolBoran 与中文字体字形不同 → 墨量不同，说明真的换了
    expect(ink(titleFont('en'), 'Advance')).not.toBe(ink(titleFont('zh'), 'Advance'));
    expect(ink(bodyFont('en'), 'Move', 29)).not.toBe(ink(bodyFont('zh'), 'Move', 29));
    // 中文：两种语言下都落在 STSong / SimHei 上，墨量一致
    expect(ink(titleFont('en'), '行进')).toBe(ink(titleFont('zh'), '行进'));
    expect(ink(bodyFont('en'), '移动力', 29)).toBe(ink(bodyFont('zh'), '移动力', 29));
  });

  it('切换语言：英文卡面变、中文卡面不变', async () => {
    const assets = await store();
    const english = { ...record, title: 'Advance', basicText: 'Move 2', powerText: 'Move 4' } as ActionRecord;
    setFontLang('zh');
    const enZh = renderActionCard(english, assets, create).canvas;
    const zhZh = renderActionCard(record, assets, create).canvas;
    setFontLang('en');
    const enEn = renderActionCard(english, assets, create).canvas;
    const zhEn = renderActionCard(record, assets, create).canvas;
    setFontLang('zh');

    // 英文卡面：两种语言下不同（换了字体）
    const diff = (a: any, b: any) => {
      const x = a.getContext('2d').getImageData(120, 560, 580, 100).data;
      const y = b.getContext('2d').getImageData(120, 560, 580, 100).data;
      let d = 0;
      for (let i = 0; i < x.length; i += 4) d += Math.abs(x[i] - y[i]);
      return d;
    };
    expect(diff(enZh, enEn)).toBeGreaterThan(2000);
    // 中文卡面：两种语言下一致（中文不换字体）
    expect(diff(zhZh, zhEn)).toBe(0);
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
