import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import {
  EXPORT_DPI,
  withJpegDpiBytes,
  withJpegDpiDataUrl,
  readJpegDpiBytes,
  readJpegDpiDataUrl,
  canvasToJpegDataUrl,
} from '../src/core/export-jpeg';
import { buildFrontBackZip, expandItems, numberedJpgName, pairFileNames } from '../src/core/export-pair';

function jpegBytes(): Uint8Array {
  const canvas = createCanvas(40, 30);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#336699';
  ctx.fillRect(0, 0, 40, 30);
  const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
  return Uint8Array.from(Buffer.from(dataUrl.split(',')[1], 'base64'));
}

describe('JPEG 导出：300 DPI 写死', () => {
  it('canvas 产出的 JPEG 默认不是 300 DPI', () => {
    const bytes = jpegBytes();
    // 浏览器/napi canvas 一般写 72 或 0（仅宽高比）
    expect(readJpegDpiBytes(bytes)).not.toBe(EXPORT_DPI);
  });

  it('写入后能读回 300 DPI，且仍是合法 JPEG', () => {
    const patched = withJpegDpiBytes(jpegBytes());
    expect(patched[0]).toBe(0xff);
    expect(patched[1]).toBe(0xd8);
    expect(readJpegDpiBytes(patched)).toBe(300);
  });

  it('dataUrl 版本同样带 300 DPI', () => {
    const canvas = createCanvas(20, 20);
    const dataUrl = canvasToJpegDataUrl(canvas);
    expect(dataUrl.startsWith('data:image/jpeg;base64,')).toBe(true);
    expect(readJpegDpiDataUrl(dataUrl)).toBe(300);
  });

  it('PNG 不会被改写', () => {
    const png = 'data:image/png;base64,iVBORw0KGgo=';
    expect(withJpegDpiDataUrl(png)).toBe(png);
    expect(readJpegDpiDataUrl(png)).toBeUndefined();
  });
});

describe('正反面导出：编号与展开', () => {
  it('份数展开后编号连续', () => {
    const items = [
      { number: '01', title: '鬼魂', frontDataUrl: 'data:image/jpeg;base64,aGk=', backDataUrl: 'data:image/jpeg;base64,aGk=', copies: 2 },
      { number: '02', title: '巨鼠', frontDataUrl: 'data:image/jpeg;base64,aGk=', backDataUrl: 'data:image/jpeg;base64,aGk=' },
    ];
    const expanded = expandItems(items);
    expect(expanded.map((entry) => entry.index)).toEqual([1, 2, 3]);
    expect(expanded.map((entry) => entry.item.number)).toEqual(['01', '01', '02']);
  });

  it('图片文件名只用「正面/背面 + 三位连续纯编号」，不带标题或字母', () => {
    expect(numberedJpgName(1)).toBe('001.jpg');
    expect(numberedJpgName(12)).toBe('012.jpg');
    expect(numberedJpgName(1000)).toBe('1000.jpg');
    expect(pairFileNames(1)).toEqual({ front: '正面/001.jpg', back: '背面/001.jpg' });
    expect(pairFileNames(12)).toEqual({ front: '正面/012.jpg', back: '背面/012.jpg' });
  });

  it('ZIP 里正反面成对出现且带 manifest；标题/列表编号只留在 manifest', async () => {
    const dataUrl = 'data:image/jpeg;base64,aGk=';
    const zip = await buildFrontBackZip([
      { number: 'A64', title: 'A64 鬼魂', frontDataUrl: dataUrl, backDataUrl: dataUrl, copies: 2 },
    ]);
    expect(zip.total).toBe(2);
    expect(zip.files.map((f) => f.frontPath)).toEqual(['正面/001.jpg', '正面/002.jpg']);
    expect(zip.files.map((f) => f.backPath)).toEqual(['背面/001.jpg', '背面/002.jpg']);
    expect(zip.files.map((f) => f.number)).toEqual(['A64', 'A64']);
    expect(zip.files.map((f) => f.title)).toEqual(['A64 鬼魂', 'A64 鬼魂']);
  });
});
