/**
 * 2026-12-15 作者反馈：高级行动“等级”改为 无 / I / II；
 * I、II 与部队等级共用官方等级徽标。
 * 2026-12-21 作者补充：高级行动数字角标统一使用基础行动右上角坐标。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import {
  ACTION_BADGE_BOX,
  ACTION_RANK_ASSET,
  ACTION_RANK_LABEL,
  ACTION_RANK_LAYOUT,
  ACTION_RANKS,
  actionRankAsset,
  actionRankLabel,
} from '../src/core/action/template';
import { actionCardOps, renderActionCard } from '../src/core/action/renderer';
import { validateActionRecord } from '../src/core/action/schema';
import type { ActionRecord } from '../src/core/action/types';
import { ACTION_SAMPLES } from '../src/data/actions';
import { LEVEL_BADGE_ASSET } from '../src/core/cards/template';
import { actionPreviewAssetPaths } from '../src/ui/action/action-assets';
import { hashCanvas, loadCardStore } from './enemy-card-fixtures';

const create = (w: number, h: number) => createCanvas(w, h);
const advanced = ACTION_SAMPLES.find((record) => record.number === 'A02') as ActionRecord;
const basic = ACTION_SAMPLES.find((record) => record.number === 'A01') as ActionRecord;
let store: Awaited<ReturnType<typeof loadCardStore>>;

beforeAll(async () => {
  store = await loadCardStore();
});

describe('高级行动等级（2026-12-15 反馈）', () => {
  it('选项为 无 / I / II，I/II 与部队 1/2 级共用官方徽标', () => {
    expect(ACTION_RANKS).toEqual(['none', 'I', 'II']);
    expect(ACTION_RANK_LABEL.none.zh).toBe('无');
    expect(actionRankLabel('none', 'en')).toBe('None');
    expect(actionRankAsset('none')).toBeUndefined();
    expect(ACTION_RANK_ASSET.I).toBe(LEVEL_BADGE_ASSET[1]);
    expect(ACTION_RANK_ASSET.II).toBe(LEVEL_BADGE_ASSET[2]);
    // 位置/高度统一跟基础行动右上角标：中心和 ACTION_BADGE_BOX 相同，高度 93。
    expect(ACTION_RANK_LAYOUT.x).toBe(ACTION_BADGE_BOX.x + ACTION_BADGE_BOX.width / 2);
    expect(ACTION_RANK_LAYOUT.y).toBe(ACTION_BADGE_BOX.y + ACTION_BADGE_BOX.height / 2);
    expect(ACTION_RANK_LAYOUT.height).toBe(93);
    expect(ACTION_RANK_LAYOUT.maxWidth).toBe(ACTION_BADGE_BOX.width);
  });

  it('schema 接受 无/I/II，拒绝罗马数字 III 等非法值', () => {
    expect(validateActionRecord({ ...advanced, rank: 'none' }).ok).toBe(true);
    expect(validateActionRecord({ ...advanced, rank: 'I' }).ok).toBe(true);
    expect(validateActionRecord({ ...advanced, rank: 'II' }).ok).toBe(true);
    expect(validateActionRecord({ ...advanced, rank: 'III' }).ok).toBe(false);
    expect(validateActionRecord({ ...advanced, rank: 'i' as never }).ok).toBe(false);
  });

  it('高级行动按 rank 绘制等级；无等级时不绘制，且不沿用旧 badge', () => {
    const none = actionCardOps(
      { ...advanced, rank: 'none', badge: { kind: 'level', level: 3 } },
      store,
      create,
    );
    expect(none.warnings).toEqual([]);
    expect(none.ops.some((op) => op.key === 'rank')).toBe(false);
    expect(none.ops.some((op) => op.key === 'badge')).toBe(false);

    const rankI = actionCardOps({ ...advanced, rank: 'I' }, store, create);
    const rankII = actionCardOps({ ...advanced, rank: 'II' }, store, create);
    expect(rankI.warnings).toEqual([]);
    expect(rankII.warnings).toEqual([]);
    const rankIOp = rankI.ops.find((op) => op.key === 'rank');
    const rankIIOp = rankII.ops.find((op) => op.key === 'rank');
    expect(rankIOp?.name).toBe('等级');
    expect(rankIOp?.box).toEqual({
      x: ACTION_RANK_LAYOUT.x - ACTION_RANK_LAYOUT.maxWidth / 2 - 10,
      y: ACTION_RANK_LAYOUT.y - ACTION_RANK_LAYOUT.height / 2 - 10,
      width: ACTION_RANK_LAYOUT.maxWidth + 20,
      height: ACTION_RANK_LAYOUT.height + 20,
    });
    expect(rankIIOp).toBeDefined();
  });

  it('基础行动不受 rank 影响；高级行动的 I/II/无 渲染像素互不相同', () => {
    const basicI = renderActionCard({ ...basic, rank: 'I', badge: { kind: 'none' } }, store, create);
    const basicII = renderActionCard({ ...basic, rank: 'II', badge: { kind: 'none' } }, store, create);
    expect(basicI.warnings).toEqual([]);
    expect(basicII.warnings).toEqual([]);
    expect(hashCanvas(basicI.canvas)).toBe(hashCanvas(basicII.canvas));

    const hashes = (['none', 'I', 'II'] as const).map((rank) => {
      const result = renderActionCard({ ...advanced, rank }, store, create);
      expect(result.warnings).toEqual([]);
      return hashCanvas(result.canvas);
    });
    expect(new Set(hashes).size).toBe(3);
  });

  it('预览资产预载包含当前高级行动等级的徽标', () => {
    expect(actionPreviewAssetPaths({ ...advanced, rank: 'I' }, '')).toContain(LEVEL_BADGE_ASSET[1]);
    expect(actionPreviewAssetPaths({ ...advanced, rank: 'II' }, '')).toContain(LEVEL_BADGE_ASSET[2]);
    expect(actionPreviewAssetPaths({ ...advanced, rank: 'none' }, '')).not.toContain(LEVEL_BADGE_ASSET[1]);
    expect(actionPreviewAssetPaths({ ...advanced, rank: 'none' }, '')).not.toContain(LEVEL_BADGE_ASSET[2]);
  });
});
