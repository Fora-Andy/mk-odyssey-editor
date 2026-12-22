/**
 * 2026-12-22 作者反馈：法术卡正文行首的“队”字左耳被裁掉。
 *
 * 根因是中文标点不单独起行时允许行尾标点轻微超出 maxWidth，
 * 但文字裁剪框仍只按 maxWidth 裁，超出的部分（以及边缘抗锯齿）就被切掉。
 * 这里锁定：裁剪框至少覆盖实际最宽行，并留 2px 字形余量。
 */
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { computeCenteredLayout, drawCenteredText } from '../src/core/cards/draw';
import { hashCanvas } from './enemy-card-fixtures';

const create = (width: number, height: number) => createCanvas(width, height);
const FONT = 'SimHei';
const SIZE = 24;
const MAX_WIDTH = 200;
const TEXT = '一二三四五六七八，九十';

function render(clip: boolean) {
  const canvas = create(822, 1122);
  const ctx = canvas.getContext('2d');
  drawCenteredText(
    ctx as unknown as CanvasRenderingContext2D,
    TEXT,
    411,
    20,
    MAX_WIDTH,
    500,
    FONT,
    '#000',
    SIZE,
    SIZE,
    '400',
    { clip, lineHeight: 1.43 },
  );
  return canvas;
}

describe('居中文字裁剪框（2026-12-22）', () => {
  it('标点收尾行会轻微超出 maxWidth，裁剪框必须覆盖实际最宽行', () => {
    const ctx = create(8, 8).getContext('2d') as unknown as CanvasRenderingContext2D;
    const layout = computeCenteredLayout(ctx, TEXT, 20, MAX_WIDTH, 500, FONT, SIZE, SIZE, '400', 1.43);
    expect(layout.lines[0].text).toBe('一二三四五六七八，');
    ctx.font = `400 ${SIZE}px ${FONT}`;
    expect(ctx.measureText(layout.lines[0].text).width).toBeGreaterThan(MAX_WIDTH);
  });

  it('开启裁剪与不裁剪的画面完全一致，行首/行尾字不再被切', () => {
    expect(hashCanvas(render(true))).toBe(hashCanvas(render(false)));
  });
});
