/**
 * 2026-12-05 分层 PSD 施工：重构前的逐像素基线。
 *
 * 基线由 `scripts/capture-summon-psd-baseline-2026-12-05.mjs` 在「提取共享图层清单之前」生成：
 * 9 个代表性样本的 RGBA sha256 固化在 `tests/baseline/summon-design-2026-12-05.json`。
 * 重构后（以及以后每次改召唤板块渲染）都必须逐像素一致；有意的视觉改动才允许重跑脚本覆盖基线。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { DESIGN, renderSummonDesign, renderSummonPreview } from '../src/core/summon/renderer';
import {
  CITY_WALL_ASSETS,
  ELEMENT_WALL_ASSETS,
  LOCATION_IDS,
  MARKER_ASSET,
  TERRAIN_ASSET,
  TRAIT_ASSET,
  locationAsset,
} from '../src/core/summon/elements';
import { locationPlacementAsset } from '../src/core/summon/location-layout';
import type { SummonTileRecord } from '../src/core/summon/types';

const BASELINE_PATH = 'tests/baseline/summon-design-2026-12-05.json';
const DIFF_DIR = 'tests/output/summon-psd-2026-12-05/diff';

interface BaselineSample {
  name: string;
  label: string;
  renderer: 'design' | 'preview';
  canvas: { width: number; height: number };
  warnings: string[];
  sha256: string;
  /** 重构前保存的 PNG（tests/output，仅本地存在；失败时用于人工对照） */
  png: string;
  record: SummonTileRecord;
}

const baseline = JSON.parse(fs.readFileSync(BASELINE_PATH, 'utf8')) as {
  canvas: { width: number; height: number };
  samples: BaselineSample[];
};

const create = (w: number, h: number) => createCanvas(w, h);

/** 与采样脚本相同的素材加载范围；loadImage 结果与渲染时的图片解码一致 */
async function loadStore() {
  const paths = new Set([
    ...Object.values(TERRAIN_ASSET),
    ...CITY_WALL_ASSETS,
    ...ELEMENT_WALL_ASSETS,
    ...Object.values(MARKER_ASSET),
    ...Object.values(TRAIT_ASSET),
    ...LOCATION_IDS.map((id) => locationPlacementAsset(id, locationAsset(id))),
    'summon/tiles/1.png',
  ]);
  const map = new Map<string, unknown>();
  for (const asset of paths) map.set(asset, await loadImage(path.join('public/assets', asset)));
  return { get: (asset: string) => map.get(asset) };
}

function rgba(canvas: any): Uint8ClampedArray {
  return canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
}

describe('召唤板块：提取共享图层清单前的逐像素基线', () => {
  it('基线文件覆盖 9 个代表性样本，画布 = 604×690', () => {
    expect(baseline.canvas).toEqual({ width: 604, height: 690 });
    expect(baseline.samples).toHaveLength(9);
    expect(new Set(baseline.samples.map((sample) => sample.name)).size).toBe(9);
    for (const sample of baseline.samples) {
      expect(sample.canvas, sample.name).toEqual({ width: DESIGN.width, height: DESIGN.height });
      expect(sample.sha256, sample.name).toMatch(/^[0-9a-f]{64}$/);
    }
  });

  it.each(baseline.samples.map((sample) => [sample.name, sample] as const))(
    '%s：渲染结果与重构前基线逐像素一致',
    async (name, sample) => {
      const store = await loadStore();
      const result =
        sample.renderer === 'design'
          ? renderSummonDesign(sample.record, store, create)
          : renderSummonPreview(sample.record, store, create);
      expect(result.warnings, `${name} 警告`).toEqual(sample.warnings);
      const { createHash } = await import('node:crypto');
      const data = rgba(result.canvas);
      const hash = createHash('sha256').update(Buffer.from(data.buffer, data.byteOffset, data.byteLength)).digest('hex');
      if (hash !== sample.sha256) {
        // 失败时把当前画面落盘，和基线 PNG 并排人工对照
        fs.mkdirSync(DIFF_DIR, { recursive: true });
        const current = path.join(DIFF_DIR, `${name}.current.png`);
        fs.writeFileSync(current, result.canvas.toBuffer('image/png'));
        throw new Error(
          `${name} 与基线逐像素不一致。当前画面：${current}；基线 PNG：${sample.png}。` +
            '若视觉改动是有意为之，请重跑 scripts/capture-summon-psd-baseline-2026-12-05.mjs。',
        );
      }
      expect(hash).toBe(sample.sha256);
    },
  );
});
