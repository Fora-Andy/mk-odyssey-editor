import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../src/data/actions';
import { renderActionCard, renderActionExport } from '../src/core/action/renderer';
import { buildActionBatch } from '../src/core/action/batch';
import {
  ACTION_FRAME_ASSET,
  ACTION_FRAME_BACK_ASSET,
  ACTION_FRAME_PANEL_ASSET,
  ADVANCED_ACTION_PANEL_ASSET,
  ACTION_ICON_ASSETS,
  ACTION_SIZE,
  ACTION_TRIM,
  ACTION_BADGE_ASSET,
} from '../src/core/action/template';
import { TIMING_ASSET } from '../src/core/cards/template';
import { INLINE_ICONS } from '../src/core/cards/inline-icons';
import { CARD_BACK_ASSET } from '../src/core/export-pair';
import { actionBatchAssetPaths } from '../src/ui/action/action-assets';
import { validateActionRecord } from '../src/core/action/schema';
import { readJpegDpiDataUrl } from '../src/core/export-jpeg';

const root = path.resolve('public/assets');
GlobalFonts.registerFromPath(path.join(root, 'fonts/Bangle-Normal.ttf'), 'Bangle Normal');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
try {
  GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun');
} catch {
  /* 允许缺字体 */
}

const create = (w: number, h: number) => createCanvas(w, h);

async function store() {
  const map = new Map<string, unknown>();
  for (const asset of Object.values(ACTION_FRAME_ASSET)) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  for (const asset of ACTION_ICON_ASSETS) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  for (const asset of [...Object.values(ACTION_BADGE_ASSET.character), ...Object.values(ACTION_BADGE_ASSET.level)]) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  for (const asset of Object.values(TIMING_ASSET)) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  return { get: (p: string) => map.get(p) };
}

describe('行动卡', () => {
  it('批量 JPG 预载全部颜色/等级牌框、时机、角标、行内图标和卡背', () => {
    const paths = new Set(actionBatchAssetPaths(ACTION_SAMPLES));
    for (const asset of Object.values(ACTION_FRAME_ASSET)) expect(paths.has(asset), asset).toBe(true);
    for (const asset of Object.values(ACTION_FRAME_BACK_ASSET)) expect(paths.has(asset), asset).toBe(true);
    for (const asset of Object.values(ACTION_FRAME_PANEL_ASSET)) expect(paths.has(asset), asset).toBe(true);
    for (const asset of Object.values(ADVANCED_ACTION_PANEL_ASSET)) expect(paths.has(asset), asset).toBe(true);
    for (const asset of Object.values(TIMING_ASSET)) expect(paths.has(asset), asset).toBe(true);
    for (const asset of ACTION_ICON_ASSETS) expect(paths.has(asset), asset).toBe(true);
    for (const icon of INLINE_ICONS) expect(paths.has(icon.asset), icon.asset).toBe(true);
    for (const group of Object.values(ACTION_BADGE_ASSET)) {
      for (const asset of Object.values(group)) expect(paths.has(asset), asset).toBe(true);
    }
    expect(paths.has(CARD_BACK_ASSET)).toBe(true);
  });

  it('示例记录通过 schema', () => {
    for (const record of ACTION_SAMPLES) {
      expect(validateActionRecord(record).ok, record.title).toBe(true);
    }
  });

  it('渲染 822×1122，导出成品 750×1050', async () => {
    const assets = await store();
    const { canvas } = renderActionCard(ACTION_SAMPLES[0], assets, create);
    expect(canvas.width).toBe(ACTION_SIZE.width);
    expect(canvas.height).toBe(ACTION_SIZE.height);
    const trim = renderActionExport(ACTION_SAMPLES[0], assets, 'trim', create);
    expect(trim.canvas.width).toBe(ACTION_TRIM.width);
    expect(trim.canvas.height).toBe(ACTION_TRIM.height);
    expect(readJpegDpiDataUrl(trim.dataUrl)).toBe(300);
    const bleed = renderActionExport(ACTION_SAMPLES[0], assets, 'bleed', create);
    expect(bleed.canvas.width).toBe(ACTION_SIZE.width);
    expect(readJpegDpiDataUrl(bleed.dataUrl)).toBe(300);
  });

  it('写出样张供人工检查', async () => {
    const assets = await store();
    const outDir = path.resolve('tests/output');
    fs.mkdirSync(outDir, { recursive: true });
    for (const record of ACTION_SAMPLES) {
      const { canvas } = renderActionCard(record, assets, create);
      fs.writeFileSync(path.join(outDir, `action_${record.number}.png`), canvas.toBuffer('image/png'));
    }
    expect(fs.existsSync(path.join(outDir, 'action_A01.png'))).toBe(true);
  });

  it('批量 ZIP 两条记录 + manifest', async () => {
    const assets = await store();
    const result = await buildActionBatch(ACTION_SAMPLES, assets, 'trim', create);
    expect(result.manifest.records).toHaveLength(2);
    expect(result.manifest.skipped).toEqual([]);
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(result.data);
    const jpgs = Object.keys(zip.files).filter((n) => n.endsWith('.jpg'));
    // 两点记录 × （正面 + 背面）
    expect(jpgs).toHaveLength(4);
    expect(jpgs).toEqual(
      expect.arrayContaining(['正面/001.jpg', '背面/001.jpg', '正面/002.jpg', '背面/002.jpg']),
    );
    expect(jpgs.every((n) => /^(正面|背面)\/\d{3}\.jpg$/.test(n))).toBe(true);
    expect(zip.file('manifest.json')).toBeTruthy();
  });
});
