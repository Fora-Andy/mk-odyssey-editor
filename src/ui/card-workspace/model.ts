import { adjustHighlightsForTextEdit } from '../../core/cards/highlight';
import type { TextHighlight } from '../../core/cards/highlight';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../../core/cards/samples';
import {
  MAX_UNIT_EFFECTS,
  SPELL_CATEGORY_LABEL,
  UNIT_ACTION_ICONS,
  UNIT_LEVEL_LABEL,
  UNIT_MAGIC_COLORS,
  UNIT_RESISTANCE_LAYOUT,
  UNIT_RESISTANCES,
  UNIT_STATUS_MARKERS,
  UNIT_TIER_LABEL,
  normalizeSpellTimings,
  spellColorLabel,
} from '../../core/cards/template';
import { splitUnitEffects } from '../../core/cards/unit-effects';
import type {
  ArtifactRecord,
  CardKind,
  SpellRecord,
  TimingIcon,
  UnitActionIcon,
  UnitMagicColor,
  UnitRecord,
} from '../../core/cards/types';
import type { Lang } from '../i18n';

export type AnyCard = SpellRecord | ArtifactRecord | UnitRecord;
export type CardTextField = 'basicText' | 'powerText';
export type UpdateCard = (mutate: (record: AnyCard) => void) => void;

const STORAGE = {
  spell: 'mk-odyssey-card-generator/spells-v1',
  artifact: 'mk-odyssey-card-generator/artifacts-v1',
  unit: 'mk-odyssey-card-generator/units-v1',
} as const;

export function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function createCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

function samplesFor(kind: CardKind): AnyCard[] {
  if (kind === 'spell') return clone(SPELL_SAMPLES);
  if (kind === 'artifact') return clone(ARTIFACT_SAMPLES);
  return clone(UNIT_SAMPLES);
}

export function normalizeRecord(kind: CardKind, record: AnyCard): AnyCard {
  if (kind === 'spell') {
    const spell = record as SpellRecord & {
      bodyText?: string;
      basicText?: string;
      powerText?: string;
      powerTitle?: string;
      powerTiming?: TimingIcon;
    };
    if (spell.basicText == null || spell.powerText == null) {
      const old = spell.bodyText ?? '';
      const [first, ...rest] = old.split('\n');
      spell.basicText = spell.basicText ?? first ?? '';
      spell.powerText = spell.powerText ?? rest.join('\n');
      delete spell.bodyText;
    }
    if (!Array.isArray(spell.timings)) {
      spell.timings = [];
    }
    if (!Array.isArray(spell.powerTimings)) {
      // 旧数据：一条共享列表（第 1 个=基本、第 2 个=强力），或更旧的两个单值字段。
      const { basic, power } = normalizeSpellTimings(spell);
      spell.timings = basic;
      spell.powerTimings = power;
    }
    delete spell.timing;
    delete spell.powerTiming;
    return spell;
  }
  if (kind === 'artifact') {
    const artifact = record as ArtifactRecord & {
      hand?: boolean;
      combat?: boolean;
      timings?: TimingIcon[];
    };
    if (!Array.isArray(artifact.timings)) {
      const legacy: TimingIcon[] = [];
      if (artifact.hand) legacy.push('heal');
      if (artifact.combat) legacy.push('combat');
      artifact.timings = legacy;
    }
    delete artifact.hand;
    delete artifact.combat;
    return artifact;
  }
  const unit = record as UnitRecord & { rank?: string };
  // 2026-12-08：影响力价格支持 1–99；旧记录 0/越界在这里归一化。
  unit.cost = Math.max(1, Math.min(99, Math.round(Number(unit.cost) || 1)));
  // 2026-12-08：部队效果 1–4 条；旧 bodyText 按空行拆成 effects，之后 effects 为准。
  if (!Array.isArray(unit.effects) || unit.effects.length === 0) {
    const parsed = splitUnitEffects(unit.bodyText);
    unit.effects = parsed.length > 0 ? parsed : [''];
  }
  unit.effects = unit.effects.slice(0, MAX_UNIT_EFFECTS);
  unit.bodyText = unit.effects.filter((effect) => effect.trim()).join('\n\n');
  // 2026-12-09：魔力颜色与 effects 平行；非法/缺省 = null（无）
  const magicSource = Array.isArray(unit.effectMagic) ? unit.effectMagic : [];
  unit.effectMagic = unit.effects.map((_, index) => {
    const color = magicSource[index];
    return UNIT_MAGIC_COLORS.includes(color as UnitMagicColor) ? (color as UnitMagicColor) : null;
  });
  // 2026-12-14 晚：行动图标与 effects 平行；非法/缺省 = null（无）
  const actionSource = Array.isArray(unit.effectActions) ? unit.effectActions : [];
  unit.effectActions = unit.effects.map((_, index) => {
    const action = actionSource[index];
    return UNIT_ACTION_ICONS.includes(action as UnitActionIcon) ? (action as UnitActionIcon) : null;
  });
  if (unit.statusMarker && !UNIT_STATUS_MARKERS.includes(unit.statusMarker)) {
    delete unit.statusMarker;
  }
  if (unit.odysseyUnit !== true) delete unit.odysseyUnit;
  // 旧草稿可能含非法或重复项；只保留五个已知抗性，按固定顺序最多三项。
  if (Array.isArray(unit.resistances)) {
    const source = unit.resistances;
    const list = UNIT_RESISTANCES.filter((id) => source.includes(id)).slice(0, UNIT_RESISTANCE_LAYOUT.max);
    if (list.length) unit.resistances = [...list];
    else delete unit.resistances;
  }
  if (unit.level == null) {
    return { ...unit, level: unit.rank === 'II' ? 2 : 1 } as UnitRecord;
  }
  return record;
}

export function loadRecords(kind: CardKind): AnyCard[] {
  try {
    const raw = localStorage.getItem(STORAGE[kind]);
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return (parsed as AnyCard[]).map((record) => normalizeRecord(kind, record));
      }
    }
  } catch {
    /* ignore */
  }
  return samplesFor(kind);
}

/** 把当前列表写入 localStorage（容量不足等错误忽略）。 */
export function persistRecords(kind: CardKind, records: AnyCard[]): void {
  try {
    localStorage.setItem(STORAGE[kind], JSON.stringify(records));
  } catch {
    /* ignore quota */
  }
}

/** 支持 ?record=S09 深链，便于验收截图；缺省选第一条。 */
export function preferredRecord(records: AnyCard[]): AnyCard {
  if (typeof window !== 'undefined') {
    const wanted = new URLSearchParams(window.location.search).get('record');
    const found = wanted ? records.find((record) => record.number === wanted) : undefined;
    if (found) return found;
  }
  return records[0];
}

export function newRecord(kind: CardKind, index: number, lang: Lang): AnyCard {
  if (kind === 'spell') {
    return {
      schemaVersion: 1,
      id: `spell-${Date.now()}`,
      number: `S${String(index).padStart(2, '0')}`,
      title: lang === 'en' ? 'New spell' : '新法术',
      category: 'night',
      color: 'red',
      timings: [],
      basicText: '',
      powerText: '',
    };
  }
  if (kind === 'artifact') {
    return {
      schemaVersion: 1,
      id: `artifact-${Date.now()}`,
      number: `R${String(index).padStart(2, '0')}`,
      title: lang === 'en' ? 'New artifact' : '新神器',
      timings: [],
      basicText: '',
      powerText: '',
    };
  }
  return {
    schemaVersion: 1,
    id: `unit-${Date.now()}`,
    number: `U${String(index).padStart(2, '0')}`,
    title: lang === 'en' ? 'New unit' : '新部队',
    tier: 'basic',
    cost: 1,
    level: 1,
    armour: 1,
    bodyText: '',
    effects: [''],
    effectMagic: [null],
    effectActions: [null],
  };
}

export function tagOf(kind: CardKind, record: AnyCard, lang: Lang): string {
  if (kind === 'spell') {
    const spell = record as SpellRecord;
    return `${SPELL_CATEGORY_LABEL[spell.category][lang]} · ${spellColorLabel(spell.color, lang)}`;
  }
  if (kind === 'unit') return `${UNIT_TIER_LABEL[(record as UnitRecord).tier][lang]} · ${UNIT_LEVEL_LABEL[(record as UnitRecord).level][lang]}`;
  return lang === 'zh' ? '神器' : 'Artifact';
}

export function titleOf(record: AnyCard): string {
  return record.title;
}

export function cardTextFieldValue(
  record: AnyCard | { basicText?: string; powerText?: string },
  field: CardTextField,
): string {
  const fields = record as { basicText?: string; powerText?: string };
  return (field === 'basicText' ? fields.basicText : fields.powerText) ?? '';
}

/**
 * 写入法术/神器的 basicText / powerText，同时把瘴气符文区间跟着文字编辑一起平移/收缩。
 * 没有这一步时，在已有高亮前插入文字，旧的字符下标仍不变，框会跑到其它字上。
 */
export function setCardTextField(record: AnyCard, field: CardTextField, value: string): void {
  const before = cardTextFieldValue(record, field);
  (record as unknown as Record<string, string>)[field] = value;
  const target = record as { highlights?: TextHighlight[] };
  const adjusted = adjustHighlightsForTextEdit(target.highlights, field, 0, before, value);
  if (adjusted && adjusted.length > 0) target.highlights = adjusted;
  else delete target.highlights;
}
