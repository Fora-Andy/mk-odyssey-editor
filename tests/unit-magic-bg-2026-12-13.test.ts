/**
 * 2026-12-13 部队「效果魔力底色」：
 * - 每条选了魔力的效果，用它所在的纵向色带整块换底（作者 `基础部队效果魔力蒙版.psd`）；
 * - 色带以效果分割线中心为界；第一条到对话框顶、最后一条到对话框底，
 *   所以「只有一条效果」时整块对话框都会被铺满（= 作者的单一效果样张）；
 * - 分界线处渐隐：上一条淡出、下一条向上多铺一段当不透明底，
 *   **相邻两条都有魔力时不能漏出羊皮纸**（这是本文件最关键的断言）；
 * - 底色铺在牌框之上，但要用 `普通部队 拷贝` 导出的装饰镂空把横幅/标题牌/藤蔓盖回去；
 * - 素材从物料 PSD 导出时，组蒙版在 **RGB 通道**，不能用 alpha（alpha 恒为 255）。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { buildUnitPsd, CARD_TEMPLATE_PAGE_ASSET } from '../src/core/cards/export-psd';
import { unitCardOps } from '../src/core/cards/renderer';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  UNIT_MAGIC_BG,
  UNIT_MAGIC_BG_FADE,
  UNIT_MAGIC_COLORS,
  UNIT_PSD_LAYOUT,
  unitMagicBgAsset,
  unitMagicBgAssets,
  unitPsdLayerAssets,
} from '../src/core/cards/template';
import { layoutUnitEffects, unitMagicBgBands, type UnitMagicBand } from '../src/core/cards/unit-effects';
import type { UnitRecord } from '../src/core/cards/types';

async function loadStore() {
  const map = new Map<string, unknown>();
  for (const file of [...unitPsdLayerAssets(), CARD_TEMPLATE_PAGE_ASSET]) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (key: string) => map.get(key) };
}

const measureCtx = createCanvas(8, 8).getContext('2d');
const measure = (text: string, size: number) => {
  measureCtx.font = `400 ${size}px "SimHei"`;
  return measureCtx.measureText(text).width;
};

function layoutFor(effects: string[]) {
  return layoutUnitEffects(effects, {
    width: UNIT_PSD_LAYOUT.text.width,
    left: UNIT_PSD_LAYOUT.text.x,
    top: UNIT_PSD_LAYOUT.text.y,
    maxHeight: UNIT_PSD_LAYOUT.text.height,
    startSize: 26,
    startLineHeight: 35,
    dividerHeight: 19,
    measure,
  });
}

function bandsFor(count: number, hasMagic: boolean[], fade?: number) {
  const effects = Array.from({ length: count }, (_, i) => `效果${i + 1}`);
  const layout = layoutFor(effects);
  const length = fade ?? UNIT_MAGIC_BG_FADE.length;
  return { layout, bands: unitMagicBgBands(layout, UNIT_MAGIC_BG.box, hasMagic, length, UNIT_MAGIC_BG_FADE.maxRatio) };
}

/** 色带在页面 y 处的 alpha（线性渐隐） */
function alphaAt(band: UnitMagicBand, y: number): number {
  if (y < band.drawTop || y > band.drawBottom) return 0;
  if (band.fadeIn && y < band.fadeIn.end) {
    const span = band.fadeIn.end - band.fadeIn.start;
    return Math.max(0, Math.min(1, (y - band.fadeIn.start) / span));
  }
  if (band.fadeOut && y > band.fadeOut.start) {
    const span = band.fadeOut.end - band.fadeOut.start;
    return Math.max(0, Math.min(1, (band.fadeOut.end - y) / span));
  }
  return 1;
}

/** 按渲染顺序（先下后上）算某个 y 的合成 alpha */
function compositeAlpha(bands: UnitMagicBand[], magic: boolean[], y: number): number {
  let alpha = 0;
  for (let index = bands.length - 1; index >= 0; index -= 1) {
    if (!magic[index]) continue;
    const src = alphaAt(bands[index], y);
    alpha = src + alpha * (1 - src);
  }
  return alpha;
}

function recordWith(effects: string[], effectMagic: Array<string | null>): UnitRecord {
  return {
    ...(UNIT_SAMPLES[0] as UnitRecord),
    effects,
    effectMagic: effectMagic as UnitRecord['effectMagic'],
    bodyText: '',
  };
}

describe('部队效果魔力底色（2026-12-13）', () => {
  it('六色素材（金/黑为当前透明占位）+ 装饰镂空齐全，都是整张 822×1122 画布', async () => {
    expect(UNIT_MAGIC_COLORS).toEqual(['red', 'white', 'green', 'blue', 'gold', 'black']);
    for (const color of UNIT_MAGIC_COLORS) {
      expect(unitMagicBgAsset(color)).toBe(`unit/psd/magic-bg/${color}.png`);
      const image = await loadImage(path.join('public/assets', unitMagicBgAsset(color)));
      expect([image.width, image.height]).toEqual([822, 1122]);
    }
    expect(UNIT_MAGIC_BG.ornaments).toBe('unit/psd/magic-bg/ornaments.png');
    const ornaments = await loadImage(path.join('public/assets', UNIT_MAGIC_BG.ornaments));
    expect([ornaments.width, ornaments.height]).toEqual([822, 1122]);
    expect(unitMagicBgAssets()).toHaveLength(7);
  });

  it('色带盒落在对话框正文区内（比正文框更高，才能铺满整块）', () => {
    expect(UNIT_MAGIC_BG.box.top).toBeLessThan(UNIT_PSD_LAYOUT.text.y);
    expect(UNIT_MAGIC_BG.box.bottom).toBeGreaterThan(
      UNIT_PSD_LAYOUT.text.y + UNIT_PSD_LAYOUT.text.height,
    );
  });

  it('1 条效果：整块对话框一条色带，两端都不渐隐', () => {
    const { bands } = bandsFor(1, [true]);
    expect(bands).toHaveLength(1);
    expect(bands[0].top).toBe(UNIT_MAGIC_BG.box.top);
    expect(bands[0].bottom).toBe(UNIT_MAGIC_BG.box.bottom);
    expect(bands[0].drawTop).toBe(UNIT_MAGIC_BG.box.top);
    expect(bands[0].fadeIn).toBeUndefined();
    expect(bands[0].fadeOut).toBeUndefined();
  });

  it('2 条 / 4 条效果：内部边界正好是分割线中心', () => {
    for (const count of [2, 4]) {
      const { layout, bands } = bandsFor(count, Array.from({ length: count }, () => true));
      expect(bands).toHaveLength(count);
      expect(bands[0].top).toBe(UNIT_MAGIC_BG.box.top);
      expect(bands[count - 1].bottom).toBe(UNIT_MAGIC_BG.box.bottom);
      for (let i = 1; i < count; i += 1) {
        expect(bands[i].top).toBeCloseTo(layout.dividers[i - 1].centerY, 6);
        expect(bands[i - 1].bottom).toBeCloseTo(layout.dividers[i - 1].centerY, 6);
      }
    }
  });

  it('渐隐以分割线为中点：上下各半，且半宽被色带高度压住', () => {
    const { layout, bands } = bandsFor(4, [true, true, true, true]);
    for (let i = 0; i < 3; i += 1) {
      const divider = layout.dividers[i].centerY;
      const fadeOut = bands[i].fadeOut;
      expect(fadeOut).toBeDefined();
      // 作者要求：分割线是渐变的中线
      expect((fadeOut!.start + fadeOut!.end) / 2).toBeCloseTo(divider, 6);
      const half = (fadeOut!.end - fadeOut!.start) / 2;
      expect(half).toBeGreaterThan(0);
      const height = bands[i].bottom - bands[i].top;
      expect(half).toBeLessThanOrEqual(height * UNIT_MAGIC_BG_FADE.maxRatio + 1e-6);
      // 上一条的绘制范围要越过分界线，渐隐才能真正跨在分割线上
      expect(bands[i].drawBottom).toBeCloseTo(fadeOut!.end, 6);
    }
    // 最后一条没有下界，所以不渐隐
    expect(bands[3].fadeOut).toBeUndefined();
  });

  it('相邻两条都有魔力：下一条向上多铺半条渐隐区且不渐隐 → 渐变区合成 alpha 恒为 1（不漏羊皮纸）', () => {
    const { layout, bands } = bandsFor(4, [true, true, true, true]);
    for (let i = 0; i < 3; i += 1) {
      const fadeOut = bands[i].fadeOut!;
      const below = bands[i + 1];
      // 关键：下一条的绘制上界正好接住上一条渐隐的起点，且自己在这一段是实心的
      expect(below.drawTop).toBeCloseTo(fadeOut.start, 6);
      expect(below.fadeIn).toBeUndefined();

      const divider = layout.dividers[i].centerY;
      for (let y = fadeOut.start; y <= fadeOut.end; y += 0.5) {
        expect(alphaAt(below, y)).toBe(1);
        expect(compositeAlpha(bands, [true, true, true, true], y)).toBeCloseTo(1, 9);
      }
      // 分界线处两侧各占一半（视觉平衡）
      expect(alphaAt(bands[i], divider)).toBeCloseTo(0.5, 6);
    }
  });

  it('上方是羊皮纸：下一条从分割线上方就开始渐显（同样以分割线为中点）', () => {
    const { bands } = bandsFor(3, [false, true, false]);
    const band1 = bands[1];
    const half = (band1.fadeIn!.end - band1.fadeIn!.start) / 2;
    expect(band1.fadeIn).toBeDefined();
    expect((band1.fadeIn!.start + band1.fadeIn!.end) / 2).toBeCloseTo(band1.top, 6);
    expect(band1.fadeIn!.start).toBeCloseTo(band1.top - half, 6);
    // 自己也要向上多铺，才能让渐显真正跨在分割线上
    expect(band1.drawTop).toBeCloseTo(band1.fadeIn!.start, 6);
    // 该带只有下界有下一条，因此也有渐隐
    expect(band1.fadeOut).toBeDefined();
  });

  it('没有魔力时不产生任何底色层（旧版面逐层不变）', async () => {
    const store = await loadStore();
    const { ops, warnings } = unitCardOps(
      recordWith(['甲', '乙'], [null, null]),
      (w, h) => createCanvas(w, h),
      store,
    );
    expect(warnings).toEqual([]);
    expect(ops.map((op) => op.key)).toEqual([
      'psd-bg',
      'psd-frame',
      'armour',
      'cost',
      'title',
      'body',
      'effect-divider.0',
      'number',
    ]);
  });

  it('渲染器：从下往上画底色（后画的是上一条），装饰覆盖最后', async () => {
    const store = await loadStore();
    const { ops, warnings } = unitCardOps(
      recordWith(['甲', '乙', '丙'], [null, 'red', 'blue']),
      (w, h) => createCanvas(w, h),
      store,
    );
    expect(warnings).toEqual([]);

    const keys = ops.map((op) => op.key);
    const bands = ops.filter((op) => op.key.startsWith('magic-bg.'));
    // 反序：先画效果 3（下），再画效果 2（上）
    expect(bands.map((op) => op.key)).toEqual(['magic-bg.2', 'magic-bg.1']);
    expect(keys).not.toContain('magic-bg.0');

    const frameAt = keys.indexOf('psd-frame');
    const firstBandAt = keys.indexOf('magic-bg.2');
    const ornamentsAt = keys.indexOf('magic-bg-ornaments');
    const armourAt = keys.indexOf('armour');
    expect(firstBandAt).toBeGreaterThan(frameAt);
    expect(ornamentsAt).toBeGreaterThan(keys.indexOf('magic-bg.1'));
    expect(armourAt).toBeGreaterThan(ornamentsAt);
    expect(bands.every((op) => op.group === '魔力底色')).toBe(true);
    expect(ops.find((op) => op.key === 'magic-bg-ornaments')?.group).toBe('魔力底色');

    // 第 3 条（下）向上多铺，正好接住第 2 条的渐隐起点
    const { layout, bands: model } = bandsFor(3, [false, true, true]);
    const band2 = ops.find((op) => op.key === 'magic-bg.1')!;
    const band3 = ops.find((op) => op.key === 'magic-bg.2')!;
    expect(band2.box?.y).toBeCloseTo(model[1].drawTop, 6);
    expect(band3.box?.y).toBeCloseTo(model[2].drawTop, 6);
    expect(model[2].drawTop).toBeCloseTo(model[1].fadeOut!.start, 6);
    expect((model[1].fadeOut!.start + model[1].fadeOut!.end) / 2).toBeCloseTo(
      layout.dividers[1].centerY,
      6,
    );
  });

  it('像素级证明：相邻两条同色时渐变区与纹理逐像素一致（没漏出羊皮纸）', async () => {
    const store = await loadStore();
    const texture = await loadImage(path.join('public/assets', UNIT_MAGIC_BG.assets.red));
    const texCanvas = createCanvas(texture.width, texture.height);
    const texCtx = texCanvas.getContext('2d');
    texCtx.drawImage(texture, 0, 0);
    const texData = texCtx.getImageData(0, 0, texture.width, texture.height).data;

    const renderPixels = (effectMagic: Array<string | null>) => {
      const record: UnitRecord = {
        ...(UNIT_SAMPLES[0] as UnitRecord),
        effects: ['短', '短'],
        effectMagic: effectMagic as UnitRecord['effectMagic'],
        bodyText: '',
      };
      const { ops } = unitCardOps(record, (w, h) => createCanvas(w, h), store);
      const canvas = createCanvas(822, 1122);
      const ctx = canvas.getContext('2d');
      for (const op of ops) op.draw(ctx as never);
      return ctx.getImageData(0, 0, 822, 1122).data;
    };

    const X = 450; // 短句正文不会覆盖到这里
    const layout = layoutFor(['短', '短']);
    const divider = layout.dividers[0].centerY;
    const half = Math.floor(UNIT_MAGIC_BG_FADE.length / 2);
    // 渐隐区 = 分割线 ± half；再避开分割线笔画本身（素材高 19px）
    const samples: number[] = [];
    for (let y = divider - half + 1; y <= divider + half - 1; y += 1) {
      if (Math.abs(y - divider) < 10) continue;
      samples.push(y);
    }
    expect(samples.length).toBeGreaterThan(4);

    const maxDiff = (data: Uint8ClampedArray) => {
      let worst = 0;
      for (const y of samples) {
        const i = (y * 822 + X) * 4;
        worst = Math.max(
          worst,
          Math.abs(data[i] - texData[i]),
          Math.abs(data[i + 1] - texData[i + 1]),
          Math.abs(data[i + 2] - texData[i + 2]),
        );
      }
      return worst;
    };

    // 两侧都红 = 同一张纹理叠加，合成结果必须还是那张纹理 → 漏羊皮纸就会把颜色拉向奶白
    expect(maxDiff(renderPixels(['red', 'red']))).toBeLessThanOrEqual(2);
    // 反向对照：下一条没颜色时，渐隐区确实淡回羊皮纸（说明上面的断言不是恒真）
    expect(maxDiff(renderPixels(['red', null]))).toBeGreaterThan(10);
  });

  it('分层 PSD：魔力底色组 = 每条底色 + 一张装饰覆盖，文本层仍是 3', async () => {
    const store = await loadStore();
    const build = buildUnitPsd(recordWith(['甲', '乙'], ['red', 'blue']), store, createCanvas);
    expect(build.warnings).toEqual([]);
    const names = build.entries.map((entry) => entry.name);
    expect(names).toContain('魔力底色 红（效果 1）');
    expect(names).toContain('魔力底色 蓝（效果 2）');
    expect(names).toContain('牌框装饰覆盖');
    expect(build.groups).toContain('魔力底色');
    expect(build.entries.filter((entry) => entry.text)).toHaveLength(3);
  });

  it('缺素材时给出 warning，不会静默画错', async () => {
    const map = new Map<string, unknown>();
    for (const file of unitPsdLayerAssets()) {
      if (file.includes('magic-bg/')) continue;
      map.set(file, await loadImage(path.join('public/assets', file)));
    }
    const store = { get: (key: string) => map.get(key) };
    const { warnings } = unitCardOps(recordWith(['甲'], ['red']), (w, h) => createCanvas(w, h), store);
    expect(warnings.some((w) => w.includes('缺少魔力底色素材'))).toBe(true);
  });
});
