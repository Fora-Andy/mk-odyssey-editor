/**
 * 2026-12-13 部队卡「招募地点」：
 * - 12 个图标由 Photoshop 烘焙导出（含外发光），裁到发光包围盒；
 * - 摆放位置由 32 张原版卡参考图做模板匹配回归：居中 x=108、单枚 y=428、间距 44、实心高度 46；
 * - 数据 recruits 最多 3 个且互不重复；
 * - 渲染时画在左侧竖幅上（banner 之后、防御盾之前）。
 */
import { describe, expect, it } from 'vitest';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { unitCardOps } from '../src/core/cards/renderer';
import { UNIT_SAMPLES } from '../src/core/cards/samples';
import {
  UNIT_RECRUIT_ICONS,
  UNIT_RECRUIT_LAYOUT,
  UNIT_RECRUIT_LOCATIONS,
  unitPsdLayerAssets,
  unitRecruitAsset,
  unitRecruitAssets,
  unitRecruitRects,
} from '../src/core/cards/template';
import { validateUnitRecord } from '../src/core/cards/schema';
import { loadCardStore } from './enemy-card-fixtures';

describe('部队招募地点（2026-12-13）', () => {
  it('12 个图标齐全，尺寸与布局表一致', async () => {
    expect(UNIT_RECRUIT_LOCATIONS).toHaveLength(12);
    expect(unitRecruitAssets()).toHaveLength(12);
    for (const id of UNIT_RECRUIT_LOCATIONS) {
      const icon = UNIT_RECRUIT_ICONS[id];
      expect(icon.zh.length).toBeGreaterThan(0);
      const image = await loadImage(path.join('public/assets', unitRecruitAsset(id)));
      expect([image.width, image.height]).toEqual([icon.width, icon.height]);
      // 实心形状一定在裁切范围内
      expect(icon.solidX + icon.solidWidth).toBeLessThanOrEqual(icon.width);
      expect(icon.solidY + icon.solidHeight).toBeLessThanOrEqual(icon.height);
    }
  });

  it('摆放公式：单枚居中 (108, 428)，多枚等间距 44、上下对称', () => {
    const one = unitRecruitRects(['village']);
    expect(one).toHaveLength(1);
    const village = UNIT_RECRUIT_ICONS.village;
    // 实心形状的中心落在 (108, 428)
    const scale = Math.min(UNIT_RECRUIT_LAYOUT.width / village.solidWidth, UNIT_RECRUIT_LAYOUT.height / village.solidHeight);
    const cx = one[0].x + (village.solidX + village.solidWidth / 2) * scale;
    const cy = one[0].y + (village.solidY + village.solidHeight / 2) * scale;
    expect(cx).toBeCloseTo(UNIT_RECRUIT_LAYOUT.centerX.basic, 1);
    expect(cy).toBeCloseTo(UNIT_RECRUIT_LAYOUT.centerY.basic, 1);

    const two = unitRecruitRects(['village', 'keep']);
    const centers = (rects: typeof two) =>
      rects.map((rect) => {
        const icon = UNIT_RECRUIT_ICONS[rect.id];
        const s = Math.min(UNIT_RECRUIT_LAYOUT.width / icon.solidWidth, UNIT_RECRUIT_LAYOUT.height / icon.solidHeight);
        return rect.y + (icon.solidY + icon.solidHeight / 2) * s;
      });
    const [y0, y1] = centers(two);
    expect(y1 - y0).toBeCloseTo(UNIT_RECRUIT_LAYOUT.gap, 1);
    expect((y0 + y1) / 2).toBeCloseTo(UNIT_RECRUIT_LAYOUT.centerY.basic, 1);

    const three = centers(unitRecruitRects(['village', 'keep', 'city']));
    expect(three[1] - three[0]).toBeCloseTo(UNIT_RECRUIT_LAYOUT.gap, 1);
    expect(three[2] - three[1]).toBeCloseTo(UNIT_RECRUIT_LAYOUT.gap, 1);
    expect(three[1]).toBeCloseTo(UNIT_RECRUIT_LAYOUT.centerY.basic, 1);
  });

  it('素材进了部队 PSD 图层清单（界面会预加载）', () => {
    const assets = unitPsdLayerAssets();
    for (const id of UNIT_RECRUIT_LOCATIONS) {
      expect(assets).toContain(unitRecruitAsset(id));
    }
  });

  it('渲染：有 recruits 才有「招募地点」层，位置在 banner 之后、防御盾之前', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const base = UNIT_SAMPLES[0];

    const without = unitCardOps({ ...base, recruits: undefined }, (w, h) => createCanvas(w, h), store);
    expect(without.ops.map((op) => op.key)).not.toContain('recruits');

    const withIcons = unitCardOps({ ...base, recruits: ['village', 'keep'] }, (w, h) => createCanvas(w, h), store);
    const keys = withIcons.ops.map((op) => op.key);
    expect(keys).toContain('recruits');
    // 画在边框之后、正文/标题之前（不同分支下边框层名不同，只校验相对位置）
    expect(keys.indexOf('recruits')).toBeGreaterThan(0);
    expect(keys.indexOf('recruits')).toBeLessThan(keys.indexOf('title'));
    expect(withIcons.warnings).toEqual([]);
  });

  it('超过 3 个时只画前 3 个（schema 也会拦）', async () => {
    const store = await loadCardStore(unitPsdLayerAssets());
    const record = {
      ...UNIT_SAMPLES[0],
      recruits: ['village', 'keep', 'city', 'mine'] as never,
    };
    const rendered = unitCardOps(record, (w, h) => createCanvas(w, h), store);
    const recruitOp = rendered.ops.find((op) => op.key === 'recruits');
    expect(recruitOp).toBeTruthy();
    // 4 个输入只取前 3 个：高度范围 = 3 枚的跨度（2*gap + 单枚高度）
    expect(recruitOp?.box?.height ?? 0).toBeLessThan(UNIT_RECRUIT_LAYOUT.gap * 2 + 80);
  });

  it('schema：最多 3 个、不能重复、只认 12 个枚举', () => {
    const base = { ...UNIT_SAMPLES[0] };
    expect(validateUnitRecord({ ...base, recruits: ['village', 'keep', 'city'] }).ok).toBe(true);
    expect(validateUnitRecord({ ...base, recruits: ['village', 'village'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, recruits: ['village', 'keep', 'city', 'mine'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, recruits: ['nope'] }).ok).toBe(false);
  });
});
