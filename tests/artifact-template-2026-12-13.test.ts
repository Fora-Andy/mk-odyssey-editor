/**
 * 2026-12-13 神器改用作者模板：
 * - 木纹底 + 面板都来自 `卡牌模板.psd`「神器」组，整张 822×1122；
 * - 两种模板：`dual`（默认，中间分界线 + 下半更深，两段文字）与 `single`（整段一块）；
 * - 雕花角、白标题牌、分隔线都烘焙在面板里，编辑器只画文字；
 * - 版面按作者面板实测：标题牌 173,564 479×43（中心 412,585）。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { artifactCardOps } from '../src/core/cards/renderer';
import { artifactRecordSchema } from '../src/core/cards/schema';
import { ARTIFACT_SAMPLES } from '../src/core/cards/samples';
import {
  ARTIFACT_PSD_ASSET,
  ARTIFACT_PSD_LAYOUT,
  ARTIFACT_TITLE,
  TIMING_ASSET,
  artifactPanelAsset,
  artifactPsdLayerAssets,
} from '../src/core/cards/template';
import type { ArtifactRecord } from '../src/core/cards/types';

async function loadStore() {
  const map = new Map<string, unknown>();
  for (const file of [...artifactPsdLayerAssets(), ...Object.values(TIMING_ASSET)]) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (key: string) => map.get(key) };
}

const base = ARTIFACT_SAMPLES[0] as ArtifactRecord;

describe('神器作者模板（2026-12-13）', () => {
  it('三件素材齐全，都是整张 822×1122', async () => {
    expect(artifactPsdLayerAssets()).toHaveLength(3);
    for (const file of artifactPsdLayerAssets()) {
      const image = await loadImage(path.join('public/assets', file));
      expect([image.width, image.height]).toEqual([822, 1122]);
    }
    expect(artifactPanelAsset('dual')).toBe(ARTIFACT_PSD_ASSET.panelDual);
    expect(artifactPanelAsset('single')).toBe(ARTIFACT_PSD_ASSET.panelSingle);
    expect(artifactPanelAsset()).toBe(ARTIFACT_PSD_ASSET.panelDual);
  });

  it('版式按作者面板：标题牌 173,564 479×43（中心 412,585），正文水平居中于 412', () => {
    expect(ARTIFACT_PSD_LAYOUT.title).toMatchObject({ x: 173, y: 564, width: 479, height: 43 });
    expect(ARTIFACT_PSD_LAYOUT.title.x + ARTIFACT_PSD_LAYOUT.title.width / 2).toBe(412.5);
    for (const box of [ARTIFACT_PSD_LAYOUT.text1, ARTIFACT_PSD_LAYOUT.text2, ARTIFACT_PSD_LAYOUT.single]) {
      expect(box.x + box.width / 2).toBe(412);
    }
    // 双效果：上段在下段之上，且两段不重叠
    expect(ARTIFACT_PSD_LAYOUT.text1.y + ARTIFACT_PSD_LAYOUT.text1.height).toBeLessThan(
      ARTIFACT_PSD_LAYOUT.text2.y,
    );
  });

  it('默认（未填 effectMode）= 双效果：有上下两段，没有单独的分隔线图层', async () => {
    const store = await loadStore();
    const { ops, warnings } = artifactCardOps({ ...base }, (w, h) => createCanvas(w, h), store);
    expect(warnings).toEqual([]);
    expect(ops.map((op) => op.key)).toEqual([
      'frame',
      'panel',
      'timings',
      'title',
      'text1',
      'text2',
      'number',
    ]);
    expect(ops.find((op) => op.key === 'panel')?.name).toBe('文本框（双效果）');
    // 分隔线烘焙在面板里，不再单独出层
    expect(ops.map((op) => op.key)).not.toContain('divider');
  });

  it("effectMode='single'：只有一段文字，用单效果面板", async () => {
    const store = await loadStore();
    const { ops, warnings } = artifactCardOps(
      { ...base, effectMode: 'single' },
      (w, h) => createCanvas(w, h),
      store,
    );
    expect(warnings).toEqual([]);
    expect(ops.map((op) => op.key)).toEqual(['frame', 'panel', 'timings', 'title', 'text1', 'number']);
    expect(ops.find((op) => op.key === 'panel')?.name).toBe('文本框（单效果）');
  });

  it('标题字号与行动卡 / 法术卡统一为 42（不再被标题牌高度压小）', async () => {
    const store = await loadStore();
    const titleOf = async (title: string) => {
      const { ops } = artifactCardOps({ ...base, title }, (w, h) => createCanvas(w, h), store);
      return ops.find((op) => op.key === 'title')?.text?.fontSize;
    };
    // 行动卡/法术卡都是 42；神器此前被 measureCenteredText 按高度压到 26
    expect(await titleOf('荣誉旌旗')).toBe(42);
    // 长标题按宽度缩字，但不低于下限
    const longSize = (await titleOf('非常非常非常长的神器标题测试用例')) ?? 0;
    expect(longSize).toBeLessThanOrEqual(42);
    expect(longSize).toBeGreaterThanOrEqual(ARTIFACT_TITLE.minSize);
  });

  it('缺素材时告警，不会静默画错', async () => {
    const { warnings } = artifactCardOps({ ...base }, (w, h) => createCanvas(w, h), {
      get: () => undefined,
    });
    expect(warnings.some((w) => w.includes('缺少神器底纹素材'))).toBe(true);
    expect(warnings.some((w) => w.includes('缺少神器面板素材'))).toBe(true);
  });

  it('schema 接受 dual/single/缺省，拒绝未知值', () => {
    expect(artifactRecordSchema.safeParse({ ...base }).success).toBe(true);
    expect(artifactRecordSchema.safeParse({ ...base, effectMode: 'dual' }).success).toBe(true);
    expect(artifactRecordSchema.safeParse({ ...base, effectMode: 'single' }).success).toBe(true);
    expect(artifactRecordSchema.safeParse({ ...base, effectMode: 'triple' }).success).toBe(false);
  });
});
