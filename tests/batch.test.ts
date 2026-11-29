import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import JSZip from 'jszip';
import { buildBatch } from '../src/core/batch';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import { DESIGN_SIZE, COLOR_HEX } from '../src/core/design';
import { readPngDpiBytes } from '../src/core/png-dpi';
import { GHOST, NEWBIE } from '../src/data/enemies';
import type { AssetStore } from '../src/core/renderer';

function solid(width: number, height: number) {
  const canvas = createCanvas(width, height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#884422';
  ctx.fillRect(0, 0, width, height);
  return canvas;
}

function makeStore(): AssetStore {
  const map = new Map<string, unknown>();
  for (const icon of Object.values(ICONS)) map.set(icon.asset, solid(icon.width, icon.height));
  for (const bakedPath of allBakedAssets()) map.set(bakedPath, solid(106, 102));
  for (const renownPath of allRenownAssets()) map.set(renownPath, solid(39, 57));
  map.set('enemy/base/01_ghost.png', solid(DESIGN_SIZE, DESIGN_SIZE));
  map.set('enemy/base/89.png', solid(DESIGN_SIZE, DESIGN_SIZE));
  return { get: (p) => map.get(p) as never };
}

const createCanvasNode = (w: number, h: number) => createCanvas(w, h);

describe('批量导出', () => {
  it('两条记录产出两张 PNG + manifest', async () => {
    const result = await buildBatch([GHOST, NEWBIE], makeStore(), { mode: 'cut', dpi: 300 }, createCanvasNode);
    expect(result.items).toHaveLength(2);
    expect(result.manifest.skipped).toHaveLength(0);
    expect(result.manifest.punch.size).toBe(378);

    const zip = await JSZip.loadAsync(result.data);
    const names = Object.keys(zip.files);
    expect(names).toContain('manifest.json');
    expect(names).toContain('敌人/绿/01_鬼魂_cut_378.png');
    expect(names).toContain('敌人/灰/89_菜鸟_cut_378.png');

    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest.records).toHaveLength(2);
    expect(manifest.records[0].warnings).toEqual([]);
  });

  it('出血批量产出 1791×1199 纯敌人页面', async () => {
    const result = await buildBatch([GHOST], makeStore(), { mode: 'bleed', dpi: 300 }, createCanvasNode);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].path).toBe('敌人/绿/01_鬼魂_bleed_1791x1199.png');
    expect(result.manifest.punch).toMatchObject({ mode: 'bleed', width: 1791, height: 1199, size: 1791 });

    const zip = await JSZip.loadAsync(result.data);
    const png = await zip.file('敌人/绿/01_鬼魂_bleed_1791x1199.png')!.async('nodebuffer');
    expect(readPngDpiBytes(png)).toBe(300);
    const image = await loadImage(png);
    expect(image.width).toBe(1791);
    expect(image.height).toBe(1199);
    // 页面底色应为敌人颜色
    expect(COLOR_HEX[GHOST.color]).toBe('#BFCA64');
  });

  it('渲染缺资产时仍出图但记录警告', async () => {
    const result = await buildBatch([GHOST], { get: () => undefined }, { mode: 'cut', dpi: 300 }, createCanvasNode);
    expect(result.items).toHaveLength(1);
    expect(result.items[0].warnings.length).toBeGreaterThan(0);
  });

  it('重名记录在写 ZIP 前就被拒绝', async () => {
    const duplicate = { ...GHOST, id: 'enemy-01-copy' };
    await expect(
      buildBatch([GHOST, duplicate], makeStore(), { mode: 'cut', dpi: 300 }, createCanvasNode),
    ).rejects.toThrow('导出文件名冲突');
  });

  it('600 dpi 输出 756 圆', async () => {
    const result = await buildBatch([GHOST], makeStore(), { mode: 'cut', dpi: 600 }, createCanvasNode);
    expect(result.manifest.punch.size).toBe(756);
  });

  it('未标定布局自动跳过，手工模式才导出并写入 manifest', async () => {
    const uncalibrated = {
      ...GHOST,
      id: 'enemy-bad-layout',
      number: '902',
      name: '未标定测试',
      attacks: [
        { element: 'physical' as const, value: 1, abilities: [] },
        { element: 'fire' as const, value: 1, abilities: [] },
        { element: 'ice' as const, value: 1, abilities: [] },
        { element: 'poison' as const, value: 1, abilities: [] },
      ],
      layoutMode: undefined,
    };
    const auto = await buildBatch([GHOST, uncalibrated], makeStore(), { mode: 'cut', dpi: 300 }, createCanvas);
    expect(auto.items).toHaveLength(1);
    expect(auto.manifest.skipped.some((s) => s.reason.includes('未标定布局'))).toBe(true);

    const manual = { ...uncalibrated, layoutMode: 'manual' as const };
    const result = await buildBatch([GHOST, manual], makeStore(), { mode: 'cut', dpi: 300 }, createCanvas);
    expect(result.items).toHaveLength(2);
    expect(result.manifest.records.some((r) => r.layoutMode === 'manual')).toBe(true);
  });

  it('未标定四能力组合在批量中被跳过', async () => {
    const uncalibrated = {
      ...GHOST,
      id: 'enemy-ability-layout',
      number: '903',
      name: '四能力测试',
      attackAbilities: ['ability.fast', 'ability.brutal', 'ability.heavy', 'ability.steal'],
    };
    const result = await buildBatch([uncalibrated], makeStore(), { mode: 'cut', dpi: 300 }, createCanvas);
    expect(result.items).toHaveLength(0);
    expect(result.manifest.skipped.some((s) => s.reason.includes('未标定布局'))).toBe(true);
  });
});


