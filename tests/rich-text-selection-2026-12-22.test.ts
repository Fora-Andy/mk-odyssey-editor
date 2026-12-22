/**
 * 2026-12-22 作者反馈：124 狂怒强力效果里加入吸血图标后，
 * 卡面拖选会选中一大段，且瘴气符文框没有按行内图标/逐行行高自适应。
 *
 * 这里锁定：行动卡含图标时使用富文本布局；拖选命中按富文本下标；
 * 文字与图标连续成框，框高包含图标，并只画一份（不再用旧断行重画）。
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { actionCardOps, measureActionBodyText } from '../src/core/action/renderer';
import { ACTION_SAMPLES } from '../src/data/actions';
import { HIGHLIGHT_STYLE } from '../src/core/cards/highlight';
import {
  INLINE_ICONS,
  hitTestRichTextCentered,
  richTextRectsCentered,
} from '../src/core/cards/inline-icons';
import { loadCardStore } from './enemy-card-fixtures';

const TEXT = '去除伤害分配阶段中加入手牌的第一张创伤卡牌，若此你在攻击阶段中获得吸血{vampire}攻击2。';
const START = TEXT.indexOf('吸血');
const END = START + '吸血{vampire}'.length;
const create = (width: number, height: number) => createCanvas(width, height);
let store: Awaited<ReturnType<typeof loadCardStore>>;

beforeAll(async () => {
  store = await loadCardStore(INLINE_ICONS.map((icon) => icon.asset));
});

function measure() {
  const ctx = createCanvas(8, 8).getContext('2d');
  const info = measureActionBodyText('powerText', TEXT, ctx as unknown as CanvasRenderingContext2D);
  if (!info) throw new Error('powerText 没有排版结果');
  if (!info.hasInlineIcons) throw new Error('含 {vampire} 的正文没有进入富文本布局');
  return info;
}

describe('行动卡富文本拖选与瘴气符文（2026-12-22）', () => {
  it('含图标正文走富文本布局，图标行行框按图标高度撑开', () => {
    const info = measure();
    expect(info.rich.layout.hasIcons).toBe(true);
    const iconLine = info.rich.layout.lines.findIndex((line) =>
      line.items.some((item) => item.kind === 'icon'),
    );
    expect(iconLine).toBeGreaterThanOrEqual(0);
    expect(info.rich.lineBoxes[iconLine].height).toBe(info.rich.layout.iconHeight);
    expect(info.rich.lineBoxes[iconLine].height).toBeGreaterThan(info.lineHeight);
  });

  it('拖选“吸血 + 图标”命中原文字符 33..44，不再映射到旧断行的大段', () => {
    const info = measure();
    const iconLineIndex = info.rich.layout.lines.findIndex((line) =>
      line.items.some((item) => item.kind === 'icon'),
    );
    const line = info.rich.layout.lines[iconLineIndex];
    const box = info.rich.lineBoxes[iconLineIndex];
    const lineLeft = info.cx - line.width / 2;
    const first = line.items.find((item) => item.text === '吸');
    const icon = line.items.find((item) => item.kind === 'icon');
    expect(first).toBeDefined();
    expect(icon).toBeDefined();
    if (!first || !icon) return;
    const y = info.blockTop + box.top + box.height / 2;
    const anchor = hitTestRichTextCentered(
      info.rich.layout,
      info.rich.lineBoxes,
      lineLeft + first.x + first.width * 0.25,
      y,
      { centerX: info.cx, top: info.blockTop },
    );
    const focus = hitTestRichTextCentered(
      info.rich.layout,
      info.rich.lineBoxes,
      lineLeft + icon.x + icon.width + 1,
      y,
      { centerX: info.cx, top: info.blockTop },
    );
    expect(anchor).toBe(START);
    expect(focus).toBe(END);
    expect(TEXT.slice(anchor ?? 0, focus ?? 0)).toBe('吸血{vampire}');
  });

  it('“吸血 + 图标”合成一个框，框高取图标行行框高度；文字部分左右贴合', () => {
    const info = measure();
    const iconLineIndex = info.rich.layout.lines.findIndex((line) =>
      line.items.some((item) => item.kind === 'icon'),
    );
    const line = info.rich.layout.lines[iconLineIndex];
    const box = info.rich.lineBoxes[iconLineIndex];
    const lineLeft = info.cx - line.width / 2;
    const first = line.items.find((item) => item.text === '吸');
    const icon = line.items.find((item) => item.kind === 'icon');
    expect(first).toBeDefined();
    expect(icon).toBeDefined();
    if (!first || !icon) return;
    const rects = richTextRectsCentered(info.rich.layout, START, END, {
      centerX: info.cx,
      top: info.blockTop,
      lineHeight: info.lineHeight,
      lineBoxes: info.rich.lineBoxes,
      fontSize: info.size,
      padX: HIGHLIGHT_STYLE.padX,
    });
    expect(rects).toHaveLength(1);
    expect(rects[0].height).toBe(box.height);
    expect(rects[0].x).toBeCloseTo(lineLeft + first.x - HIGHLIGHT_STYLE.padX, 3);
    expect(rects[0].width).toBeCloseTo(
      icon.x + icon.width - first.x + HIGHLIGHT_STYLE.padX * 2,
      3,
    );
    expect(rects[0].y).toBeCloseTo(info.blockTop + box.top, 3);
  });

  it('只选“吸血”两字时只包住文字，不会带到后面的图标', () => {
    const info = measure();
    const iconLineIndex = info.rich.layout.lines.findIndex((line) =>
      line.items.some((item) => item.kind === 'icon'),
    );
    const line = info.rich.layout.lines[iconLineIndex];
    const first = line.items.find((item) => item.text === '吸');
    const icon = line.items.find((item) => item.kind === 'icon');
    if (!first || !icon) return;
    const rects = richTextRectsCentered(info.rich.layout, START, START + 2, {
      centerX: info.cx,
      top: info.blockTop,
      lineHeight: info.lineHeight,
      lineBoxes: info.rich.lineBoxes,
      fontSize: info.size,
      padX: HIGHLIGHT_STYLE.padX,
    });
    expect(rects).toHaveLength(1);
    expect(rects[0].width).toBeCloseTo(icon.x - first.x + HIGHLIGHT_STYLE.padX * 2, 3);
    expect(rects[0].height).toBe(Math.round(info.size * HIGHLIGHT_STYLE.heightRatio));
  });

  it('渲染只画一份高亮，所有高亮像素都落在富文本预期框内', () => {
    const info = measure();
    const record = {
      ...ACTION_SAMPLES[0],
      id: 'action-124-repro',
      number: '124',
      title: '狂怒',
      powerText: TEXT,
      highlights: [{ field: 'powerText' as const, paragraph: 0, start: START, end: END }],
    };
    const { ops } = actionCardOps(record, store, create);
    const power = ops.find((op) => op.key === 'power');
    expect(power).toBeDefined();
    if (!power) return;
    const canvas = createCanvas(822, 1122);
    const ctx = canvas.getContext('2d');
    power.draw(ctx as never);
    const rects = richTextRectsCentered(info.rich.layout, START, END, {
      centerX: info.cx,
      top: info.blockTop,
      lineHeight: info.lineHeight,
      lineBoxes: info.rich.lineBoxes,
      fontSize: info.size,
      padX: HIGHLIGHT_STYLE.padX,
    });
    const data = ctx.getImageData(0, 0, 822, 1122).data;
    let greenPixels = 0;
    const margin = 4;
    for (let y = 0; y < 1122; y += 1) {
      for (let x = 0; x < 822; x += 1) {
        const index = (y * 822 + x) * 4;
        const [r, g, b, a] = [data[index], data[index + 1], data[index + 2], data[index + 3]];
        if (!(a > 0 && g > r + 10 && g > b + 10 && g > 80)) continue;
        greenPixels += 1;
        const inside = rects.some(
          (rect) =>
            x >= rect.x - margin &&
            x <= rect.x + rect.width + margin &&
            y >= rect.y - margin &&
            y <= rect.y + rect.height + margin,
        );
        if (!inside) {
          throw new Error(`高亮像素 (${x},${y}) 落在预期框外，可能又用旧断行重画了一份`);
        }
      }
    }
    expect(greenPixels).toBeGreaterThan(300);
  });
});
