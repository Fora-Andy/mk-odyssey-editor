/**
 * 2026-12-13 三种功能牌（行动 / 法术 / 神器）的行内图标与瘴气符文：
 * - 正文里写 `{iconId}` 时图标真的画成图片（富文本排版，图标参与断行）；
 * - 没有标记时继续走原路径（像素不变，见既有基线测试）；
 * - highlights 画成作者样式的虚线圆角框。
 */
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { drawCenteredText, drawRichCenteredText } from '../src/core/cards/draw';
import { INLINE_ICONS, layoutRichText, parseRichText } from '../src/core/cards/inline-icons';
import { renderActionCard } from '../src/core/action/renderer';
import { ACTION_SAMPLES } from '../src/data/actions';
import { renderArtifactCard, renderSpellCard } from '../src/core/cards/renderer';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES } from '../src/core/cards/samples';
import { actionPreviewAssetPaths } from '../src/ui/action/action-assets';
import { hashCanvas, loadCardStore } from './enemy-card-fixtures';

const create = (w: number, h: number) => createCanvas(w, h);
const ctx2d = (canvas: { getContext(type: '2d'): unknown }) =>
  canvas.getContext('2d') as unknown as CanvasRenderingContext2D;

/** 用一个纯色小方块当图标图（drawImage 需要真 canvas，不能是 {width,height} 字面量） */
function iconImage(w = 20, h = 20) {
  const canvas = createCanvas(w, h);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#c03030';
  ctx.fillRect(0, 0, w, h);
  return canvas;
}

describe('行内图标 / 瘴气符文（功能牌，2026-12-13）', () => {
  it('parseRichText 把 {iconId} 拆成图标段，未知 token 保持原文', () => {
    const segments = parseRichText('造成剧毒{poison}伤害{nope}');
    const icons = segments.filter((s) => s.kind === 'icon');
    expect(icons).toHaveLength(1);
    expect(icons[0].icon?.id).toBe('poison');
    expect(segments.some((s) => s.text.includes('{nope}'))).toBe(true);
  });

  it('layoutRichText 把图标当成不可拆的整体，宽度按字号比例', () => {
    const layout = layoutRichText('一二三{poison}四五', {
      maxWidth: 200,
      fontSize: 20,
      measure: (text) => text.length * 20,
    });
    const iconItem = layout.lines.flatMap((line) => line.items).find((item) => item.kind === 'icon');
    expect(iconItem).toBeTruthy();
    const ratio = INLINE_ICONS.find((i) => i.id === 'poison')!.ratio;
    expect(iconItem!.width).toBeCloseTo(layout.iconHeight * ratio, 3);
  });

  it('只有含图标的行加高，四行文本仍可按原字号放下', () => {
    const canvas = createCanvas(600, 300);
    const size = drawRichCenteredText(
      ctx2d(canvas),
      '第一行\n第二行{poison}\n第三行\n第四行',
      300,
      0,
      500,
      170,
      'Microsoft YaHei',
      '#000',
      26,
      16,
      '400',
      { icon: () => iconImage() },
    );
    expect(size).toBe(26);
  });

  it('drawCenteredText 只给 icon 取图器时才切富文本；否则保持原路径', () => {
    const withIcon = createCanvas(400, 200);
    const sizeRich = drawCenteredText(
      ctx2d(withIcon),
      '剧毒{poison}攻击',
      200,
      20,
      360,
      160,
      'Microsoft YaHei',
      '#000',
      24,
      12,
      '400',
      { icon: () => iconImage() },
    );
    expect(sizeRich).toBeGreaterThan(0);

    const plain = createCanvas(400, 200);
    const sizePlain = drawCenteredText(
      ctx2d(plain),
      '剧毒{poison}攻击',
      200,
      20,
      360,
      160,
      'Microsoft YaHei',
      '#000',
      24,
      12,
      '400',
    );
    expect(sizePlain).toBeGreaterThan(0);
    expect(hashCanvas(withIcon)).not.toBe(hashCanvas(plain));
  });

  it('drawRichCenteredText 会画出高亮框（有 highlights 与无 highlights 的像素不同）', () => {
    const a = createCanvas(400, 200);
    drawRichCenteredText(ctx2d(a), '剧毒{poison}攻击', 200, 20, 360, 160, 'Microsoft YaHei', '#000', 24, 12, '400', {
      icon: () => iconImage(),
    });
    const b = createCanvas(400, 200);
    drawRichCenteredText(ctx2d(b), '剧毒{poison}攻击', 200, 20, 360, 160, 'Microsoft YaHei', '#000', 24, 12, '400', {
      icon: () => iconImage(),
      highlights: [{ start: 0, end: 2 }],
    });
    expect(hashCanvas(a)).not.toBe(hashCanvas(b));
  });

  it('法术卡：正文带 {iconId} 时渲染结果变化，且不产生 warning', async () => {
    const store = await loadCardStore(INLINE_ICONS.map((icon) => icon.asset));
    const base = SPELL_SAMPLES[0];
    const plain = renderSpellCard({ ...base, basicText: '火焰箭攻击4。' }, create, store);
    const withIcon = renderSpellCard({ ...base, basicText: '火焰{fire}箭攻击4。' }, create, store);
    expect(withIcon.warnings).toEqual([]);
    expect(hashCanvas(plain.canvas)).not.toBe(hashCanvas(withIcon.canvas));
  });

  it('行动卡：行内图标预载后画成图片，而不是空白；工作区预载清单包含全部图标', async () => {
    const store = await loadCardStore(INLINE_ICONS.map((icon) => icon.asset));
    const base = ACTION_SAMPLES[0];
    const plain = renderActionCard({ ...base, basicText: '移动力2' }, store, create);
    const withIcon = renderActionCard({ ...base, basicText: '移动力2{fast}' }, store, create);
    expect(withIcon.warnings).toEqual([]);
    expect(hashCanvas(plain.canvas)).not.toBe(hashCanvas(withIcon.canvas));
    const paths = actionPreviewAssetPaths(ACTION_SAMPLES[0], '');
    for (const icon of INLINE_ICONS) expect(paths).toContain(icon.asset);
  });

  it('神器卡：带 highlights 时渲染结果变化，且不产生 warning', async () => {
    const store = await loadCardStore();
    const base = ARTIFACT_SAMPLES[0];
    const plain = renderArtifactCard({ ...base, basicText: '每回合获得一点魔力。' }, create, store);
    const highlighted = renderArtifactCard(
      {
        ...base,
        basicText: '每回合获得一点魔力。',
        highlights: [{ field: 'basicText', paragraph: 0, start: 0, end: 3 }],
      },
      create,
      store,
    );
    expect(highlighted.warnings).toEqual([]);
    expect(hashCanvas(plain.canvas)).not.toBe(hashCanvas(highlighted.canvas));
  });
});
