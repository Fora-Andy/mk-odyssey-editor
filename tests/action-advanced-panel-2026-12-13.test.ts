/**
 * 2026-12-13 高级行动改用作者「高级行动」面板：
 * - 8 色面板都是整张 822×1122，落位 (0,0)；
 * - 底色复用基础行动的同源 back（不另出素材）；
 * - tier=advanced 时 panel op 用高级面板，tier=basic 时仍是原来的文本框 + 逐套偏移；
 * - 两种 tier 的标题/正文坐标沿用同一套常量（标题牌实测中心差 ≤1.5px）。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { actionCardOps } from '../src/core/action/renderer';
import type { DrawOp } from '../src/core/psd/layers';
import {
  ACTION_COLOR_LABEL,
  ACTION_FRAME_BACK_ASSET,
  ACTION_PANEL_OFFSET,
  ADVANCED_ACTION_PANEL_ASSET,
  ADVANCED_ACTION_PANEL_OFFSET,
} from '../src/core/action/template';
import { ACTION_SAMPLES } from '../src/data/actions';
import { cardAssetPaths } from '../tests/enemy-card-fixtures';

async function loadStore() {
  const map = new Map<string, unknown>();
  for (const file of [...cardAssetPaths(), ...Object.values(ADVANCED_ACTION_PANEL_ASSET)]) {
    map.set(file, await loadImage(path.join('public/assets', file)));
  }
  return { get: (key: string) => map.get(key) };
}

const COLORS = Object.keys(ADVANCED_ACTION_PANEL_ASSET) as Array<
  keyof typeof ADVANCED_ACTION_PANEL_ASSET
>;

describe('高级行动面板（2026-12-13）', () => {
  it('8 个颜色组齐全，面板都是整张 822×1122', async () => {
    for (const color of COLORS) {
      expect(ACTION_COLOR_LABEL[color]).toBeTruthy();
      const image = await loadImage(path.join('public/assets', ADVANCED_ACTION_PANEL_ASSET[color]));
      expect([image.width, image.height]).toEqual([822, 1122]);
    }
    // 底色不另出：直接复用基础行动的 back
    for (const color of COLORS) {
      expect(ACTION_FRAME_BACK_ASSET[color]).toMatch(/^action\/frames\/.*-back\.png$/);
    }
    expect(ADVANCED_ACTION_PANEL_OFFSET).toEqual({ x: 0, y: 0 });
  });

  it('advanced 用高级面板（落位 0,0），basic 仍用原文本框 + 逐套偏移', async () => {
    const store = await loadStore();
    const sample = ACTION_SAMPLES[0];

    const basic = actionCardOps({ ...sample, tier: 'basic' }, store, (w, h) => createCanvas(w, h));
    const basicPanel = basic.ops.find((op) => op.key === 'panel');
    expect(basic.warnings).toEqual([]);
    expect(basicPanel).toBeDefined();
    expect(basicPanel!.box).toMatchObject({
      x: ACTION_PANEL_OFFSET[sample.colorSet].x,
      y: ACTION_PANEL_OFFSET[sample.colorSet].y,
    });

    const advanced = actionCardOps({ ...sample, tier: 'advanced' }, store, (w, h) => createCanvas(w, h));
    const advancedPanel = advanced.ops.find((op) => op.key === 'panel');
    expect(advanced.warnings).toEqual([]);
    expect(advancedPanel).toBeDefined();
    expect(advancedPanel!.box).toMatchObject({ x: 0, y: 0, width: 822, height: 1122 });
  });

  it('两种 tier 的其它图层序列一致（等级由 rank 单独测试），只有 panel 的落位不同', async () => {
    const store = await loadStore();
    // 本测试只比较面板接线；rank 改为无，避免高级行动额外的等级图层干扰序列比较。
    const sample = { ...ACTION_SAMPLES[0], rank: 'none' as const };
    const basic = actionCardOps({ ...sample, tier: 'basic' }, store, (w, h) => createCanvas(w, h));
    const advanced = actionCardOps({ ...sample, tier: 'advanced' }, store, (w, h) => createCanvas(w, h));
    expect(advanced.ops.map((op) => op.key)).toEqual(basic.ops.map((op) => op.key));
    // 文本层保持同样的锚点（跨 tier 统一）
    const titleOf = (ops: DrawOp[]) => ops.find((op) => op.key === 'title')?.text;
    expect(titleOf(advanced.ops)?.anchorY).toBe(titleOf(basic.ops)?.anchorY);
  });
});
