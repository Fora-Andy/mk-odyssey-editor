import { describe, expect, it } from 'vitest';
import {
  adjustHighlightsForTextEdit,
  type TextHighlight,
} from '../src/core/cards/highlight';
import { SPELL_SAMPLES } from '../src/core/cards/samples';
import { updateUnitEffectHighlights } from '../src/core/cards/unit-effects';
import { clone, setCardTextField } from '../src/ui/card-workspace/model';

const BASE = '去除伤害分配阶段中加入手牌的第一张创伤卡牌，若此你在攻击阶段中获得吸血{vampire}攻击2。';
const START = BASE.indexOf('吸血');
const END = START + '吸血{vampire}'.length;
const HIGHLIGHT: TextHighlight = { field: 'powerText', paragraph: 0, start: START, end: END };

function changed(oldText: string, newText: string, highlights: TextHighlight[] = [HIGHLIGHT]) {
  return adjustHighlightsForTextEdit(highlights, 'powerText', 0, oldText, newText);
}

function excerpt(text: string, highlights: TextHighlight[] | undefined): string {
  const highlight = highlights?.[0];
  return highlight ? text.slice(highlight.start, highlight.end) : '';
}

describe('瘴气符文：文字编辑后区间跟随移动（2026-12-22）', () => {
  it('在高亮内部的「吸血」后加字：框变宽并把新字包进去，不会改框别的文字', () => {
    const insertedAt = START + 2;
    const next = BASE.slice(0, insertedAt) + '新' + BASE.slice(insertedAt);
    const adjusted = changed(BASE, next);
    expect(adjusted).toHaveLength(1);
    expect(adjusted?.[0].start).toBe(START);
    expect(adjusted?.[0].end).toBe(END + 1);
    expect(excerpt(next, adjusted)).toBe('吸血新{vampire}');
  });

  it('在高亮前加字：整个框向后平移，仍框住原来的文字', () => {
    const next = '前缀' + BASE;
    const adjusted = changed(BASE, next);
    expect(adjusted?.[0].start).toBe(START + 2);
    expect(adjusted?.[0].end).toBe(END + 2);
    expect(excerpt(next, adjusted)).toBe('吸血{vampire}');
  });

  it('在高亮后加字：区间不变，新文字不会被误框进来', () => {
    const next = BASE + '后续';
    const adjusted = changed(BASE, next);
    expect(adjusted?.[0]).toMatchObject({ start: START, end: END });
    expect(excerpt(next, adjusted)).toBe('吸血{vampire}');
  });

  it('删除/替换高亮内部文字：框跟随收缩或覆盖新文字；完全删掉则移除框', () => {
    const deleted = BASE.slice(0, START) + '{vampire}' + BASE.slice(END);
    const afterDelete = changed(BASE, deleted);
    expect(afterDelete?.[0].start).toBe(START);
    expect(excerpt(deleted, afterDelete)).toBe('{vampire}');

    const replaced = BASE.slice(0, START) + '替' + BASE.slice(END);
    const afterReplace = changed(BASE, replaced);
    expect(afterReplace?.[0].start).toBe(START);
    expect(excerpt(replaced, afterReplace)).toBe('替');

    const removed = BASE.slice(0, START) + BASE.slice(END);
    expect(changed(BASE, removed)).toBeUndefined();
  });

  it('只调整匹配的字段/段落，其它高亮原样保留', () => {
    const highlights: TextHighlight[] = [
      { field: 'basicText', paragraph: 0, start: 1, end: 3 },
      { field: 'powerText', paragraph: 0, start: START, end: END },
      { field: 'bodyText', paragraph: 1, start: 1, end: 3 },
    ];
    const next = '前缀' + BASE;
    const adjusted = adjustHighlightsForTextEdit(highlights, 'powerText', 0, BASE, next);
    expect(adjusted?.[0]).toBe(highlights[0]);
    expect(adjusted?.[1]).toMatchObject({ start: START + 2, end: END + 2 });
    expect(adjusted?.[2]).toBe(highlights[2]);
  });

  it('多条高亮互不干扰，删除到空时只丢掉被删空的那条', () => {
    const highlights: TextHighlight[] = [
      { field: 'powerText', paragraph: 0, start: START, end: START + 2 },
      { field: 'powerText', paragraph: 0, start: END - 1, end: END },
    ];
    const next = BASE.slice(0, START) + BASE.slice(START + 2);
    const adjusted = adjustHighlightsForTextEdit(highlights, 'powerText', 0, BASE, next);
    expect(adjusted).toHaveLength(1);
    expect(adjusted?.[0].start).toBe(END - 3);
    expect(adjusted?.[0].end).toBe(END - 2);
  });

  it('法术字段写入 helper：文本框与高亮区间一起更新', () => {
    const spell = clone(SPELL_SAMPLES[0]);
    spell.basicText = BASE;
    spell.highlights = [{ ...HIGHLIGHT, field: 'basicText' }];
    const next = '前缀' + BASE;
    setCardTextField(spell, 'basicText', next);
    expect(spell.basicText).toBe(next);
    expect(spell.highlights?.[0]).toMatchObject({
      field: 'basicText',
      paragraph: 0,
      start: START + 2,
      end: END + 2,
    });
  });

  it('部队效果文字编辑：同段落按 trim 后文字平移，其它段落号跟着空段变化', () => {
    const first = '第一效果加入吸血{vampire}攻击2';
    const start = first.indexOf('吸血');
    const end = start + '吸血{vampire}'.length;
    const oldEffects = [first, '第二效果'];
    const highlights: TextHighlight[] = [
      { field: 'bodyText', paragraph: 0, start, end },
      { field: 'bodyText', paragraph: 1, start: 0, end: 2 },
    ];

    const edited = '前缀' + first;
    const moved = updateUnitEffectHighlights(highlights, oldEffects, 0, edited);
    expect(moved).toHaveLength(2);
    expect(moved?.[0]).toMatchObject({ paragraph: 0, start: start + 2, end: end + 2 });
    expect(moved?.[1]).toBe(highlights[1]);

    const emptied = updateUnitEffectHighlights(highlights, oldEffects, 0, '');
    expect(emptied).toHaveLength(1);
    expect(emptied?.[0]).toMatchObject({ paragraph: 0, start: 0, end: 2 });

    const inserted = updateUnitEffectHighlights(
      [{ field: 'bodyText', paragraph: 0, start: 0, end: 2 }],
      ['', '第二效果'],
      0,
      '新第一效果',
    );
    expect(inserted?.[0]).toMatchObject({ paragraph: 1, start: 0, end: 2 });
  });
});
