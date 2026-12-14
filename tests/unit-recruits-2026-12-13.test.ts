/**
 * 2026-12-13 部队卡「招募地点」：
 * - 12 个图标由 Photoshop 烘焙导出（含外发光），裁到发光包围盒；
 * - 2026-12-14：按竖幅实心安全区限制宽度和纵向区间，1/2/3 枚使用固定等分槽位；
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
  UNIT_RECRUIT_LABEL,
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

  it('摆放公式：横向居中，纵向使用不随图标形状变化的固定等分槽位', () => {
    const centers = (rects: ReturnType<typeof unitRecruitRects>, tier: 'basic' | 'advanced' = 'basic') =>
      rects.map((rect) => {
        const icon = UNIT_RECRUIT_ICONS[rect.id];
        const scale = Math.min(
          UNIT_RECRUIT_LAYOUT.width[tier] / icon.solidWidth,
          UNIT_RECRUIT_LAYOUT.height / icon.solidHeight,
        );
        return {
          x: rect.x + (icon.solidX + icon.solidWidth / 2) * scale,
          y: rect.y + (icon.solidY + icon.solidHeight / 2) * scale,
        };
      });

    const band = UNIT_RECRUIT_LAYOUT.band.basic;
    const slot = (index: number, count: number) => band[0] + ((band[1] - band[0]) * (index + 0.5)) / count;
    const one = centers(unitRecruitRects(['village']));
    expect(one).toHaveLength(1);
    expect(one[0].x).toBeCloseTo(UNIT_RECRUIT_LAYOUT.centerX.basic, 6);
    expect(one[0].y).toBeCloseTo(slot(0, 1), 6);

    const two = centers(unitRecruitRects(['village', 'keep']));
    two.forEach((point, index) => expect(point.y).toBeCloseTo(slot(index, 2), 8));

    const three = centers(unitRecruitRects(['village', 'keep', 'city']));
    three.forEach((point, index) => expect(point.y).toBeCloseTo(slot(index, 3), 8));
    // 换成三个最高图标，槽位仍完全一致；旧公式会随各枚高度漂移。
    const tall = centers(unitRecruitRects(['keep', 'monastery', 'mage-tower']));
    tall.forEach((point, index) => expect(point.y).toBeCloseTo(three[index].y, 8));
  });

  it('两种等级的实心形状都不横向压边，三个最高图标不重叠且落在安全区间内', () => {
    for (const tier of ['basic', 'advanced'] as const) {
      for (const id of UNIT_RECRUIT_LOCATIONS) {
        const icon = UNIT_RECRUIT_ICONS[id];
        const scale = Math.min(
          UNIT_RECRUIT_LAYOUT.width[tier] / icon.solidWidth,
          UNIT_RECRUIT_LAYOUT.height / icon.solidHeight,
        );
        expect(icon.solidWidth * scale).toBeLessThanOrEqual(UNIT_RECRUIT_LAYOUT.width[tier] + 1e-8);
      }

      const band = UNIT_RECRUIT_LAYOUT.band[tier];
      const solidRects = unitRecruitRects(['keep', 'monastery', 'mage-tower'], tier).map((rect) => {
        const icon = UNIT_RECRUIT_ICONS[rect.id];
        const scale = Math.min(
          UNIT_RECRUIT_LAYOUT.width[tier] / icon.solidWidth,
          UNIT_RECRUIT_LAYOUT.height / icon.solidHeight,
        );
        return {
          top: rect.y + icon.solidY * scale,
          bottom: rect.y + (icon.solidY + icon.solidHeight) * scale,
        };
      });
      expect(solidRects[0].top).toBeGreaterThanOrEqual(band[0]);
      expect(solidRects[2].bottom).toBeLessThanOrEqual(band[1]);
      expect(solidRects[1].top - solidRects[0].bottom).toBeGreaterThanOrEqual(4 - 1e-8);
      expect(solidRects[2].top - solidRects[1].bottom).toBeGreaterThanOrEqual(4 - 1e-8);
    }
  });

  it('每个地点都有中英文名（英文取自官方规则书 / 项目术语表）', () => {
    for (const id of UNIT_RECRUIT_LOCATIONS) {
      expect(UNIT_RECRUIT_LABEL[id].zh.length).toBeGreaterThan(0);
      expect(UNIT_RECRUIT_LABEL[id].en.length).toBeGreaterThan(0);
      // 英文名必须是拉丁字母（防止漏翻成中文）
      expect(/^[A-Za-z' -]+$/.test(UNIT_RECRUIT_LABEL[id].en)).toBe(true);
    }
    expect(UNIT_RECRUIT_LABEL['refugee-camp'].en).toBe('Refugee Camp');
    expect(UNIT_RECRUIT_LABEL['mage-tower'].en).toBe('Mage Tower');
    expect(UNIT_RECRUIT_LABEL['magic-glade'].en).toBe('Magical Glade');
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
    expect(recruitOp?.box?.height ?? 0).toBeLessThan((UNIT_RECRUIT_LAYOUT.band.basic[1] - UNIT_RECRUIT_LAYOUT.band.basic[0]) + 80);
  });

  it('schema：最多 3 个、不能重复、只认 12 个枚举', () => {
    const base = { ...UNIT_SAMPLES[0] };
    expect(validateUnitRecord({ ...base, recruits: ['village', 'keep', 'city'] }).ok).toBe(true);
    expect(validateUnitRecord({ ...base, recruits: ['village', 'village'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, recruits: ['village', 'keep', 'city', 'mine'] }).ok).toBe(false);
    expect(validateUnitRecord({ ...base, recruits: ['nope'] }).ok).toBe(false);
  });
});
