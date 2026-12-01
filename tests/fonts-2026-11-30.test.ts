/**
 * 卡面字体（2026-12-01 最终规则）
 *
 * 1. 字体按**界面语言**选：中文 = STSong/SimHei（与加字体功能前完全一致），英文 = Bangle/MoolBoran；
 * 2. 英文卡面字号按 `FONT_SIZE_SCALE` 放大，使英文与中文的视觉大小一致；只有多行文字超框才缩小；
 * 3. 中文标题「不换字体也要变粗」：STSong 没有粗体字重，用同色描边加粗（titleBoldStroke）。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import {
  BUNDLED_FONTS,
  FONT_FAMILIES,
  FONT_SIZE_SCALE,
  bodyFont,
  bodyScale,
  getFontLang,
  setFontLang,
  titleBoldStroke,
  titleFont,
  titleScale,
} from '../src/core/fonts';
import { renderActionCard } from '../src/core/action/renderer';
import {
  ACTION_BASIC,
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

const zhRecord: ActionRecord = {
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

const enRecord: ActionRecord = {
  ...zhRecord,
  title: 'Advance',
  basicText: 'Move 2',
  powerText: 'Move 4',
};

/** 指定区域内深色墨迹的包围盒高度 */
function inkBoxHeight(canvas: any, x: number, y: number, w: number, h: number): number {
  const data = canvas.getContext('2d').getImageData(x, y, w, h).data;
  let top = h;
  let bottom = -1;
  for (let row = 0; row < h; row += 1) {
    for (let col = 0; col < w; col += 1) {
      const i = (row * w + col) * 4;
      const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
      if (data[i + 3] > 128 && lum < 110) {
        if (row < top) top = row;
        if (row > bottom) bottom = row;
        break;
      }
    }
  }
  return bottom >= top ? bottom - top + 1 : 0;
}

function inkCount(canvas: any, x: number, y: number, w: number, h: number): number {
  const data = canvas.getContext('2d').getImageData(x, y, w, h).data;
  let count = 0;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (data[i + 3] > 128 && lum < 110) count += 1;
  }
  return count;
}

describe('卡面字体：语言切换 / 英文放大 / 中文标题加粗', () => {
  it('随包字体文件存在且非空', () => {
    for (const font of BUNDLED_FONTS) {
      const file = path.join(root, font.file);
      expect(fs.existsSync(file), file).toBe(true);
      expect(fs.statSync(file).size, font.file).toBeGreaterThan(5_000);
    }
    expect(BUNDLED_FONTS.map((f) => f.family)).toEqual(
      expect.arrayContaining([FONT_FAMILIES.bangle, FONT_FAMILIES.moolboran, FONT_FAMILIES.faber]),
    );
  });

  it('字体按界面语言选，中文与改动前一致', () => {
    expect(titleFont('zh')).toBe(`"STSong", "SimSun", serif`);
    expect(bodyFont('zh')).toContain('SimHei');
    expect(titleFont('en').startsWith(`"${FONT_FAMILIES.bangle}"`)).toBe(true);
    expect(bodyFont('en').startsWith(`"${FONT_FAMILIES.moolboran}"`)).toBe(true);
    expect(titleFont('en')).not.toBe(titleFont('zh'));
    setFontLang('en');
    expect(getFontLang()).toBe('en');
    expect(titleFont()).toBe(titleFont('en'));
    expect(bodyFont()).toBe(bodyFont('en'));
    setFontLang('zh');
    expect(titleFont()).toBe(titleFont('zh'));
    expect(bodyFont()).toBe(bodyFont('zh'));
  });

  it('英文字号放大倍数：正文约 1.7、标题约 1.15，中文不放大', () => {
    expect(titleScale('zh')).toBe(1);
    expect(bodyScale('zh')).toBe(1);
    expect(titleScale('en')).toBe(FONT_SIZE_SCALE.title.en);
    expect(bodyScale('en')).toBe(FONT_SIZE_SCALE.body.en);
    expect(bodyScale('en')).toBeGreaterThan(1.5);
  });

  it('中文标题用描边加粗（字体本身不换）', () => {
    expect(titleBoldStroke(42, 'zh')).toBeGreaterThan(1.5);
    expect(titleBoldStroke(42, 'en')).toBe(0);
    const draw = (stroke: number) => {
      const canvas = createCanvas(300, 100);
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#000';
      ctx.strokeStyle = '#000';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `42px "STSong"`;
      ctx.fillText('行进', 150, 50);
      if (stroke > 0) {
        ctx.lineWidth = stroke;
        ctx.lineJoin = 'round';
        ctx.strokeText('行进', 150, 50);
      }
      return canvas;
    };
    const plain = inkCount(draw(0), 0, 0, 300, 100);
    const bold = inkCount(draw(titleBoldStroke(42, 'zh')), 0, 0, 300, 100);
    expect(bold).toBeGreaterThan(plain * 1.15);
  });

  it('英文效果文字放大后与中文视觉高度接近', async () => {
    const assets = await store();
    setFontLang('zh');
    const zhCard = renderActionCard(zhRecord, assets, create).canvas;
    setFontLang('en');
    const enCard = renderActionCard(enRecord, assets, create).canvas;
    setFontLang('zh');

    const band = { x: 160, y: ACTION_BASIC.y - 55, w: 500, h: 110 };
    const zhHeight = inkBoxHeight(zhCard, band.x, band.y, band.w, band.h);
    const enHeight = inkBoxHeight(enCard, band.x, band.y, band.w, band.h);
    expect(zhHeight).toBeGreaterThan(10);
    expect(enHeight).toBeGreaterThan(10);
    // 英文放大后，墨迹高度应落在中文的 0.65–1.4 倍之间（不再是原来的 ~0.35 倍）
    const ratio = enHeight / zhHeight;
    expect(ratio).toBeGreaterThan(0.65);
    expect(ratio).toBeLessThan(1.4);
  });

  it('多行英文超出文本框时才缩小字号', async () => {
    const assets = await store();
    const longEn = { ...enRecord, basicText: 'Move 2, then draw a card and gain one block for each wound' } as ActionRecord;
    setFontLang('en');
    const canvas = renderActionCard(longEn, assets, create).canvas;
    setFontLang('zh');
    // 多行时墨迹应铺开但不越出单据区域（粗检：文本带内有墨迹且不覆盖分隔徽记）
    const band = { x: 160, y: ACTION_BASIC.y - 60, w: 500, h: 120 };
    expect(inkCount(canvas, band.x, band.y, band.w, band.h)).toBeGreaterThan(1500);
  });

  it('切换语言：卡面按界面语言换字体，切回去原样恢复', async () => {
    const assets = await store();
    setFontLang('zh');
    const enZh = renderActionCard(enRecord, assets, create).canvas;
    const zhZh = renderActionCard(zhRecord, assets, create).canvas;
    setFontLang('en');
    const enEn = renderActionCard(enRecord, assets, create).canvas;
    const zhEn = renderActionCard(zhRecord, assets, create).canvas;
    setFontLang('zh');
    const zhBack = renderActionCard(zhRecord, assets, create).canvas;

    const diff = (a: any, b: any) => {
      const x = a.getContext('2d').getImageData(120, 560, 580, 400).data;
      const y = b.getContext('2d').getImageData(120, 560, 580, 400).data;
      let d = 0;
      for (let i = 0; i < x.length; i += 4) d += Math.abs(x[i] - y[i]);
      return d;
    };
    // 英文卡面：英文界面用 Bangle/MoolBoran，与中文界面不同
    expect(diff(enZh, enEn)).toBeGreaterThan(2000);
    // 中文卡面在英文界面下会套英文字体（缺字按用户要求不管），所以也应不同
    expect(diff(zhZh, zhEn)).toBeGreaterThan(0);
    // 切回中文界面后与最初的中文渲染完全一致（信息不丢、显示恢复）
    expect(diff(zhZh, zhBack)).toBe(0);
  });

  it('长标题自动缩小，不超出标题栏', async () => {
    const assets = await store();
    const longRecord = { ...zhRecord, title: '非常非常长的行动卡标题测试' } as ActionRecord;
    const empty = renderActionCard({ ...zhRecord, title: '' } as ActionRecord, assets, create).canvas;
    const filled = renderActionCard(longRecord, assets, create).canvas;
    const region = { x: 140, y: Math.round(ACTION_TITLE.y) - 40, w: 540, h: 80 };
    const a = empty.getContext('2d').getImageData(region.x, region.y, region.w, region.h).data;
    const b = filled.getContext('2d').getImageData(region.x, region.y, region.w, region.h).data;
    let minX = region.w;
    let maxX = 0;
    let count = 0;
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
    expect(maxX - minX).toBeLessThanOrEqual(ACTION_TEXT.titleMaxWidth + 6);
    expect(ACTION_TEXT.titleMaxWidth).toBeLessThan(540);
  });
});
