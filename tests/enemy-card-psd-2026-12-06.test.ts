/**
 * 2026-12-06 敌人 / 卡牌分层 PSD 回读专项。
 *
 * 用真实 ag-psd 写出再读回：
 *  - 敌人 1791×1199 出血页：模板层置顶正片叠底、底色/底图/每个图标独立图层、圆裁切；
 *  - 四类卡 822×1122：模板线稿置顶正片叠底、各组件独立图层；
 *  - 反向合成 = PSD 合成图（明确容差）；缺模板 / 缺素材中止；
 *  - 批量 ZIP：每条一个 PSD + manifest。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { initializeCanvas, readPsd, writePsdUint8Array, type Layer, type Psd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';
import JSZip from 'jszip';
import { loadCardStore, loadEnemyStore, type Store } from './enemy-card-fixtures';
import { ENEMIES } from '../src/data/enemies';
import { ACTION_SAMPLES } from '../src/data/actions';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  ENEMY_PSD_PAGE,
  ENEMY_TEMPLATE_LAYER_NAME,
  ENEMY_TEMPLATE_PAGE_ASSET,
  buildEnemyPsd,
  enemyPsdFileName,
  writeEnemyPsd,
} from '../src/core/enemy-psd';
import {
  CARD_PSD_PAGE,
  CARD_TEMPLATE_LAYER_NAME,
  CARD_TEMPLATE_PAGE_ASSET,
  buildActionPsd,
  buildCardPsd,
  cardPsdFileName,
  writeCardPsd,
} from '../src/core/cards/export-psd';
import { buildPsdZip } from '../src/core/psd/batch';
import { setFontLang } from '../src/core/fonts';
import { CIRCLE_CUT_CLIP_RADIUS, CIRCLE_TEMPLATE } from '../src/core/template-bleed';
import { unitPsdLayerAssets } from '../src/core/cards/template';
import type { EnemyRecord } from '../src/core/types';
import type { ArtifactRecord, SpellRecord, UnitRecord } from '../src/core/cards/types';
import type { ActionRecord } from '../src/core/action/types';

initializeCanvas(
  createCanvas as unknown as (w: number, h: number) => HTMLCanvasElement,
  ((w: number, h: number) => new CanvasImageData(w, h)) as unknown as (w: number, h: number) => ImageData,
);

const create = (w: number, h: number) => createCanvas(w, h);
const COMPOSITE_MEAN_RGB_TOLERANCE = 0.5;
const COMPOSITE_MAX_ALPHA_TOLERANCE = 2;

let enemyStore: Store;
let cardStore: Store;

interface FlatLayer {
  group?: string;
  layer: Layer;
}

function flatten(psd: Psd): FlatLayer[] {
  const out: FlatLayer[] = [];
  for (const node of psd.children ?? []) {
    if (node.children) {
      for (const child of node.children) out.push({ group: node.name, layer: child });
    } else {
      out.push({ layer: node });
    }
  }
  return out;
}

function rgba(canvas: any): Uint8ClampedArray {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
}

function alphaBounds(layer: Layer): { left: number; top: number; right: number; bottom: number } {
  const image = layer.imageData!;
  const { width, height, data } = image;
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] === 0) continue;
      if (x < left) left = x;
      if (x > right) right = x;
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  }
  return { left, top, right, bottom };
}

function reverseComposite(psd: Psd): any {
  const canvas = create(psd.width, psd.height);
  const ctx = canvas.getContext('2d') as unknown as CanvasRenderingContext2D;
  for (const { layer } of flatten(psd)) {
    if (!layer.canvas || layer.hidden) continue;
    ctx.globalCompositeOperation = layer.blendMode === 'multiply' ? 'multiply' : 'source-over';
    ctx.drawImage(layer.canvas as never, layer.left as number, layer.top as number);
  }
  ctx.globalCompositeOperation = 'source-over';
  return canvas;
}

function compare(a: any, b: any): { meanRgbDiff: number; maxAlphaDiff: number; count: number } {
  const A = rgba(a);
  const B = rgba(b);
  let sum = 0;
  let count = 0;
  let maxAlphaDiff = 0;
  for (let i = 0; i < A.length; i += 4) {
    maxAlphaDiff = Math.max(maxAlphaDiff, Math.abs(A[i + 3] - B[i + 3]));
    if (Math.max(A[i + 3], B[i + 3]) < 8) continue;
    sum += Math.abs(A[i] - B[i]) + Math.abs(A[i + 1] - B[i + 1]) + Math.abs(A[i + 2] - B[i + 2]);
    count += 3;
  }
  return { meanRgbDiff: count ? sum / count : 0, maxAlphaDiff, count };
}

function readBack(bytes: Uint8Array): { psd: Psd; psdCanvas: Psd } {
  return {
    psd: readPsd(Buffer.from(bytes), { useImageData: true, skipThumbnail: true }),
    psdCanvas: readPsd(Buffer.from(bytes)),
  };
}

function panelNames(psd: Psd): string[] {
  return [...flatten(psd)]
    .reverse()
    .map(({ group, layer }) => (group ? `${group}/${layer.name ?? ''}` : (layer.name ?? '')));
}

function expectLayerBounds(layer: Layer): void {
  const bounds = alphaBounds(layer);
  expect(layer.imageData?.width, layer.name).toBe(bounds.right - bounds.left + 1);
  expect(layer.imageData?.height, layer.name).toBe(bounds.bottom - bounds.top + 1);
  expect(bounds.left, layer.name).toBe(0);
  expect(bounds.top, layer.name).toBe(0);
  expect(layer.right, layer.name).toBe((layer.left as number) + (layer.imageData?.width as number));
  expect(layer.bottom, layer.name).toBe((layer.top as number) + (layer.imageData?.height as number));
}

let enemyBuild!: ReturnType<typeof buildEnemyPsd>;
let enemyBytes: Uint8Array;
let enemyRead!: { psd: Psd; psdCanvas: Psd };

beforeAll(async () => {
  enemyStore = await loadEnemyStore();
  cardStore = await loadCardStore(unitPsdLayerAssets());
  enemyBuild = buildEnemyPsd(ENEMIES[0], enemyStore, create);
  enemyBytes = writeEnemyPsd(enemyBuild, { writePsdUint8Array });
  enemyRead = readBack(enemyBytes);
}, 600000);

describe('敌人分层 PSD（1791×1199 出血页）', () => {
  it('文档 1791×1199、300 PPI；面板最上为模板原图（正片叠底）', () => {
    const { psd } = enemyRead;
    expect(psd.width).toBe(1791);
    expect(psd.height).toBe(1199);
    expect(psd.colorMode).toBe(3);
    expect(psd.bitsPerChannel).toBe(8);
    expect(psd.imageResources?.resolutionInfo?.horizontalResolution).toBe(300);
    expect(psd.imageResources?.resolutionInfo?.verticalResolution).toBe(300);
    const names = panelNames(psd);
    expect(names[0]).toBe(ENEMY_TEMPLATE_LAYER_NAME);
    const template = flatten(psd).at(-1)!.layer;
    expect(template.name).toBe(ENEMY_TEMPLATE_LAYER_NAME);
    expect(template.blendMode).toBe('multiply');
  });

  it('图层树：底色 / 底图 / 每个图标独立；顺序与构建报告一致', () => {
    const { psd } = enemyRead;
    expect(enemyBuild.groups).toEqual(['图标', '底图', '底色']);
    const names = panelNames(psd);
    expect(names[0]).toBe(ENEMY_TEMPLATE_LAYER_NAME);
    expect(names.slice(1)).toEqual(
      [...enemyBuild.entries].slice(1).map((entry) => (entry.group ? `${entry.group}/${entry.name}` : entry.name)),
    );
    expect(names.filter((name) => name.startsWith('图标/')).length).toBeGreaterThan(3);
    expect(names).toContain('底色/底色');
    expect(names).toContain('底图/底图');
  });

  it('每个图层的边界 = 页面上的实际 alpha 边界', () => {
    for (const { layer } of flatten(enemyRead.psd)) expectLayerBounds(layer);
  });

  it('板块图层全部裁在圆心 Ø373 内（底色与模板除外）', () => {
    const { psd } = enemyRead;
    const radius = CIRCLE_CUT_CLIP_RADIUS;
    for (const { layer } of flatten(psd)) {
      if (layer.name === ENEMY_TEMPLATE_LAYER_NAME || layer.name === '底色') continue;
      const image = layer.imageData!;
      const { width, height, data } = image;
      let outside = 0;
      for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
          if (data[(y * width + x) * 4 + 3] === 0) continue;
          const px = (layer.left as number) + x + 0.5;
          const py = (layer.top as number) + y + 0.5;
          const distance = Math.hypot(px - CIRCLE_TEMPLATE.center.x, py - CIRCLE_TEMPLATE.center.y);
          if (distance > radius + 1) outside += 1;
        }
      }
      expect(outside, layer.name).toBe(0);
    }
  });

  it('按图层树 + 混合模式反向合成与 PSD 合成图一致', () => {
    const actual = reverseComposite(enemyRead.psdCanvas);
    const diff = compare(enemyRead.psdCanvas.canvas, actual);
    expect(diff.count).toBeGreaterThan(1_000_000);
    expect(diff.meanRgbDiff).toBeLessThan(COMPOSITE_MEAN_RGB_TOLERANCE);
    expect(diff.maxAlphaDiff).toBeLessThanOrEqual(COMPOSITE_MAX_ALPHA_TOLERANCE);
  });

  it('文件名与缺模板中止', () => {
    expect(enemyPsdFileName(ENEMIES[0])).toBe(`${ENEMIES[0].number}_${ENEMIES[0].name}_layers_1791x1199.psd`);
    const withoutTemplate: Store = {
      get: (path: string) => (path === ENEMY_TEMPLATE_PAGE_ASSET ? undefined : enemyStore.get(path)),
    };
    expect(() => buildEnemyPsd(ENEMIES[0], withoutTemplate, create)).toThrow(/缺少模板原图素材/);
  });
});

describe.each([
  ['行动卡', ACTION_SAMPLES[0] as ActionRecord, 'action'] as const,
  ['法术卡', SPELL_SAMPLES[0] as SpellRecord, 'spell'] as const,
  ['神器卡', ARTIFACT_SAMPLES[0] as ArtifactRecord, 'artifact'] as const,
  ['部队卡', UNIT_SAMPLES[0] as UnitRecord, 'unit'] as const,
])('%s 分层 PSD（822×1122）', (_label, record, kind) => {
  let build!: ReturnType<typeof buildCardPsd>;
  let read!: { psd: Psd; psdCanvas: Psd };
  const buildWith = (assets: Store) =>
    kind === 'action'
      ? buildActionPsd(record as ActionRecord, assets, create)
      : buildCardPsd(kind as 'spell' | 'artifact' | 'unit', record as SpellRecord | ArtifactRecord | UnitRecord, assets, create);
  beforeAll(() => {
    build = buildWith(cardStore) as ReturnType<typeof buildCardPsd>;
    read = readBack(writeCardPsd(build, { writePsdUint8Array }));
  }, 300000);

  it('文档 822×1122 / 300 PPI；模板原图置顶正片叠底', () => {
    const { psd } = read;
    expect(psd.width).toBe(CARD_PSD_PAGE.width);
    expect(psd.height).toBe(CARD_PSD_PAGE.height);
    expect(psd.imageResources?.resolutionInfo?.horizontalResolution).toBe(300);
    const names = panelNames(psd);
    expect(names[0]).toBe(CARD_TEMPLATE_LAYER_NAME);
    const template = flatten(psd).at(-1)!.layer;
    expect(template.blendMode).toBe('multiply');
  });

  it('图层边界 = 实际 alpha 边界；反向合成 = PSD 合成图', () => {
    for (const { layer } of flatten(read.psd)) expectLayerBounds(layer);
    const actual = reverseComposite(read.psdCanvas);
    const diff = compare(read.psdCanvas.canvas, actual);
    expect(diff.count).toBeGreaterThan(500_000);
    expect(diff.meanRgbDiff).toBeLessThan(COMPOSITE_MEAN_RGB_TOLERANCE);
    expect(diff.maxAlphaDiff).toBeLessThanOrEqual(COMPOSITE_MAX_ALPHA_TOLERANCE);
  });

  it('图层名 / 组名与构建报告一致；缺模板中止', () => {
    const names = panelNames(read.psd);
    expect(names.slice(1)).toEqual(
      [...build.entries].slice(1).map((entry) => (entry.group ? `${entry.group}/${entry.name}` : entry.name)),
    );
    expect(names.length).toBeGreaterThanOrEqual(7);
    const withoutTemplate: Store = {
      get: (path: string) => (path === CARD_TEMPLATE_PAGE_ASSET ? undefined : cardStore.get(path)),
    };
    expect(() => buildWith(withoutTemplate)).toThrow(/缺少模板原图素材/);
    expect(cardPsdFileName('S01', '火焰箭')).toBe('S01_火焰箭_layers_822x1122.psd');
  });

  it('文字是可编辑文本层，原文字层作为隐藏栅格备份保留', () => {
    const layers = flatten(read.psd);
    const textLayers = layers.filter(({ layer }) => !!layer.text);
    const backups = layers.filter(({ layer }) => !!layer.hidden && layer.name?.endsWith('（栅格备份）'));
    expect(textLayers.length).toBeGreaterThanOrEqual(3);
    expect(backups.length).toBe(textLayers.length);
    for (const { layer } of textLayers) {
      expect(layer.hidden, layer.name).toBe(false);
      expect(layer.text?.text.length, layer.name).toBeGreaterThan(0);
      expect(layer.text?.style?.font?.name, layer.name).toBeTruthy();
      expect(layer.text?.style?.fontSize, layer.name).toBeGreaterThan(0);
      expect(layer.text?.transform?.length, layer.name).toBe(6);
    }
    for (const { layer } of backups) {
      expect(layer.hidden, layer.name).toBe(true);
      expect(layer.text, layer.name).toBeUndefined();
    }
    const title = textLayers.find(({ layer }) => (layer.name ?? '').includes('标题'));
    expect(title).toBeTruthy();
    expect(title!.layer.text!.text.replace(/\r/g, '')).toContain(record.title);
  });
});

describe('英文界面 / 通用字体回退', () => {
  it('英文界面导出的文本层写 Bangle / MoolBoran；字体缺失由 Photoshop 替换', () => {
    setFontLang('en');
    try {
      const build = buildActionPsd(ACTION_SAMPLES[0], cardStore, create);
      const psd = readPsd(Buffer.from(writeCardPsd(build, { writePsdUint8Array })), { skipThumbnail: true });
      const textLayers = flatten(psd).filter(({ layer }) => !!layer.text);
      const fonts = textLayers.map(({ layer }) => layer.text!.style!.font!.name);
      expect(fonts).toContain('Bangle Normal');
      expect(fonts).toContain('MoolBoran');
      // 2026-12-14：英文界面下程序生成的图层名也走英文（标题 → Title）
      const titleLayer = textLayers.find(({ layer }) => layer.name === 'Title')!.layer;
      expect(titleLayer.text!.text).toContain(ACTION_SAMPLES[0].title);
    } finally {
      setFontLang('zh');
    }
  }, 120000);
});

describe('分层 PSD 批量 ZIP', () => {
  it('两个敌人 → 两个 PSD + manifest；失败的记录写入 skipped', async () => {
    const records: EnemyRecord[] = ENEMIES.slice(0, 2);
    let built = 0;
    const result = await buildPsdZip({
      kind: 'enemy',
      page: ENEMY_PSD_PAGE,
      records,
      describe: (record) => ({ number: record.number, title: record.name }),
      build: (record) => {
        built += 1;
        return {
          fileName: enemyPsdFileName(record),
          bytes:
            built === 1
              ? enemyBytes
              : writeEnemyPsd(buildEnemyPsd(record, enemyStore, create), { writePsdUint8Array }),
        };
      },
    });
    expect(result.files).toHaveLength(2);
    expect(result.skipped).toHaveLength(0);
    const zip = await JSZip.loadAsync(result.data);
    const psdFiles = Object.keys(zip.files).filter((name) => name.endsWith('.psd'));
    expect(psdFiles).toHaveLength(2);
    const manifest = JSON.parse(await zip.file('manifest.json')!.async('string'));
    expect(manifest).toMatchObject({ format: 'psd', dpi: 300, kind: 'enemy', page: ENEMY_PSD_PAGE, count: 2 });
    expect(manifest.files.sort()).toEqual(result.files.map((file) => file.fileName).sort());
  }, 300000);
});
