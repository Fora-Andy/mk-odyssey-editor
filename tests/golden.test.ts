import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ENEMIES } from '../src/data/enemies';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import { renderDesign, renderPunch } from '../src/core/render-canvas';
import { buildBatch } from '../src/core/batch';
import { validateEnemyCollection, validateEnemyRecord } from '../src/core/schema';
import type { AssetStore } from '../src/core/renderer';

GlobalFonts.registerFromPath('C:/Windows/Fonts/ariblk.ttf', 'Arial Black');
GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei');
GlobalFonts.registerFromPath(
  path.join(process.env.LOCALAPPDATA ?? '', 'Microsoft/Windows/Fonts/Bangle-Normal.ttf'),
  'Bangle Normal',
);

const assetRoot = path.resolve('public/assets');
const create = (w: number, h: number) => createCanvas(w, h);

async function loadRealStore(): Promise<AssetStore> {
  const map = new Map<string, unknown>();
  const paths = new Set<string>([...Object.values(ICONS).map((i) => i.asset), ...allBakedAssets(), ...allRenownAssets()]);
  for (const e of ENEMIES) if (e.art?.assetId) paths.add(e.art.assetId);
  for (const p of paths) map.set(p, await loadImage(path.join(assetRoot, p)));
  return { get: (p) => map.get(p) as never };
}

describe('黄金样本回归（真实资产）', () => {
  it('5 张样本的 schema 全部合法且编号唯一', () => {
    for (const record of ENEMIES) {
      const result = validateEnemyRecord(record);
      expect(result.ok, `${record.name}`).toBe(true);
    }
    expect(validateEnemyCollection(ENEMIES)).toEqual([]);
  });

  it('5 张样本渲染无警告、尺寸正确', async () => {
    const store = await loadRealStore();
    for (const record of ENEMIES) {
      const { canvas, warnings } = renderDesign(record, store, create);
      expect(warnings.filter((w) => !w.includes('未标定')), record.name).toEqual([]);
      expect(canvas.width).toBe(461);
      expect(canvas.height).toBe(461);
    }
  });

  it('同输入重复渲染结果一致（确定性）', async () => {
    const store = await loadRealStore();
    const first = renderDesign(ENEMIES[0], store, create).canvas.toBuffer('image/png');
    const second = renderDesign(ENEMIES[0], store, create).canvas.toBuffer('image/png');
    expect(Buffer.compare(first, second)).toBe(0);
  });

  it('冲压导出为 378 圆且圆外透明', async () => {
    const store = await loadRealStore();
    const { canvas } = renderPunch(ENEMIES[0], store, { mode: 'cut', dpi: 300 }, create);
    expect(canvas.width).toBe(378);
    const ctx = canvas.getContext('2d');
    const corner = ctx.getImageData(0, 0, 1, 1).data[3];
    const center = ctx.getImageData(189, 189, 1, 1).data[3];
    expect(corner).toBe(0);
    expect(center).toBe(255);
  });

  it('5 张样本批量 ZIP 含正反两面 JPG + manifest', async () => {
    const store = await loadRealStore();
    const result = await buildBatch(ENEMIES, store, { mode: 'cut', dpi: 300 }, create);
    expect(result.items).toHaveLength(5);
    expect(result.manifest.skipped).toEqual([]);
    const JSZip = (await import('jszip')).default;
    const zip = await JSZip.loadAsync(result.data);
    const jpgs = Object.keys(zip.files).filter((n) => n.endsWith('.jpg'));
    // 5 个样本里鬼魂数量为 2，所以按数量展开是 6 组
    const fronts = jpgs.filter((n) => n.startsWith('正面/'));
    const backs = jpgs.filter((n) => n.startsWith('背面/'));
    expect(fronts).toHaveLength(6);
    expect(backs).toHaveLength(6);
    expect(zip.file('manifest.json')).toBeTruthy();
    expect(fs.existsSync(path.join(assetRoot, 'enemy/base/01_ghost.png'))).toBe(true);
  });
});

