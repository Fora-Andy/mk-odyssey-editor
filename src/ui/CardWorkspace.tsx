import { useEffect, useMemo, useRef, useState } from 'react';
import type { PointerEvent as ReactPointerEvent } from 'react';
import type { WheelEvent as ReactWheelEvent } from 'react';
import { ImageAssetStore, assetUrl } from '../core/assets';
import { getAllArt, putArt } from '../core/art-db';
import { downloadText, downloadBlob } from '../core/download';
import { applyCardTable, exportCardTableCsv, parseCardTableText, parseCardTableXlsx } from '../core/import/card-table';
import { CARD_BACK_ASSET, backDataUrl, buildFrontBackZip, drawBackCanvas } from '../core/export-pair';
import { canvasToJpegDataUrl } from '../core/export-jpeg';
import { bodyFont, bodyScale, loadWebFonts, setFontLang } from '../core/fonts';
import { renderArtifactCard, renderCardTrim, renderSpellCard, renderUnitCard } from '../core/cards/renderer';
import { artifactTextBlock, spellTextBlock } from '../core/cards/renderer';
import { computeCenteredLayout } from '../core/cards/draw';
import { buildCardPsd, CARD_PSD_PAGE, CARD_TEMPLATE_PAGE_ASSET, cardPsdFileName, writeCardPsd } from '../core/cards/export-psd';
import { PSD_MIME } from '../core/psd/layers';
import { buildPsdZip } from '../core/psd/batch';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../core/cards/samples';
import {
  CARD_LEVELS,
  LEVEL_BADGE_ASSET,
  MAX_UNIT_EFFECTS,
  PORTRAIT_SIZE,
  PORTRAIT_TRIM,
  SPELL_CATEGORY_LABEL,
  SPELL_BACKGROUND_ASSET,
  SPELL_COLORS,
  SPELL_SIZE,
  SPELL_TRIM,
  TIMING_ASSET,
  TIMING_LIMIT,
  UNIT_ACTION_ICONS,
  UNIT_ACTION_LABEL,
  UNIT_ACTION_PENDING,
  UNIT_EFFECT_DIVIDER,
  UNIT_LEVEL_LABEL,
  UNIT_MAGIC_COLORS,
  UNIT_MAGIC_LABEL,
  UNIT_PSD_ASSET,
  UNIT_PSD_LAYOUT,
  UNIT_RECRUIT_LABEL,
  UNIT_RECRUIT_LAYOUT,
  UNIT_RECRUIT_LOCATIONS,
  UNIT_RESISTANCE_LABEL,
  UNIT_RESISTANCE_LAYOUT,
  UNIT_RESISTANCES,
  UNIT_STATUS_LABEL,
  UNIT_STATUS_MARKERS,
  UNIT_TIER_LABEL,
  normalizeSpellTimings,
  unitEffectTextColumn,
  unitPsdLayerAssets,
  artifactPsdLayerAssets,
  spellBaseAssets,
  spellNightAssets,
  spellColorLabel,
} from '../core/cards/template';
import { layoutUnitEffects, splitUnitEffects, splitUnitEffectsForUi, unitEffectEntries } from '../core/cards/unit-effects';
import { HIGHLIGHT_STYLE, highlightRectsCentered, hitTestCentered, selectionRange } from '../core/cards/highlight';
import { INLINE_ICONS, richTextRects } from '../core/cards/inline-icons';
import type { TextHighlight } from '../core/cards/highlight';
import TimingPicker from './TimingPicker';
import type {
  ArtifactRecord,
  CardKind,
  SpellCategory,
  SpellColorChoice,
  SpellRecord,
  TimingIcon,
  UnitActionIcon,
  UnitMagicColor,
  UnitRecord,
} from '../core/cards/types';
import type { Lang } from './i18n';

type AnyCard = SpellRecord | ArtifactRecord | UnitRecord;

const STORAGE = {
  spell: 'mk-odyssey-card-generator/spells-v1',
  artifact: 'mk-odyssey-card-generator/artifacts-v1',
  unit: 'mk-odyssey-card-generator/units-v1',
} as const;

const LABEL = {
  spell: { zh: '法术卡', en: 'Spell Cards' },
  artifact: { zh: '神器卡', en: 'Artifact Cards' },
  unit: { zh: '部队卡', en: 'Unit Cards' },
} as const;

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function createCanvas(w: number, h: number) {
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

function normalizeRecord(kind: CardKind, record: AnyCard): AnyCard {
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

function loadRecords(kind: CardKind): AnyCard[] {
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

/** 支持 ?record=S09 深链，便于验收截图；缺省选第一条。 */
function preferredRecord(records: AnyCard[]): AnyCard {
  if (typeof window !== 'undefined') {
    const wanted = new URLSearchParams(window.location.search).get('record');
    const found = wanted ? records.find((record) => record.number === wanted) : undefined;
    if (found) return found;
  }
  return records[0];
}

function newRecord(kind: CardKind, index: number, lang: Lang): AnyCard {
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

function tagOf(kind: CardKind, record: AnyCard, lang: Lang): string {
  if (kind === 'spell') {
    const spell = record as SpellRecord;
    return `${SPELL_CATEGORY_LABEL[spell.category][lang]} · ${spellColorLabel(spell.color, lang)}`;
  }
  if (kind === 'unit') return `${UNIT_TIER_LABEL[(record as UnitRecord).tier][lang]} · ${UNIT_LEVEL_LABEL[(record as UnitRecord).level][lang]}`;
  return lang === 'zh' ? '神器' : 'Artifact';
}

function titleOf(record: AnyCard): string {
  return record.title;
}

interface Props {
  kind: CardKind;
  lang: Lang;
  t: (key: string) => string;
}

export default function CardWorkspace({ kind, lang, t }: Props) {
  const [records, setRecords] = useState<AnyCard[]>(() => loadRecords(kind));
  const [selectedId, setSelectedId] = useState(() => preferredRecord(records).id);
  const [draft, setDraft] = useState<AnyCard>(() => clone(preferredRecord(records)));
  const [message, setMessage] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const assetStore = useMemo(() => new ImageAssetStore(), []);
  const [assetsReady, setAssetsReady] = useState(false);
  const [unitArtNonce, setUnitArtNonce] = useState(0);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const tableRef = useRef<HTMLInputElement>(null);
  const unitArtRef = useRef<HTMLInputElement>(null);
  const unitEffectRefs = useRef<Array<HTMLTextAreaElement | null>>([]);
  const [activeEffect, setActiveEffect] = useState(0);

  useEffect(() => {
    setFontLang(lang);
  }, [lang]);

  useEffect(() => {
    let alive = true;
    const timingAssets = Object.values(TIMING_ASSET);
    const assets = kind === 'unit'
      ? [
          ...Object.values(LEVEL_BADGE_ASSET),
          ...unitPsdLayerAssets(),
          ...Array.from({ length: 29 }, (_, index) => `enemy/baked/armour/${index + 1}.png`),
          ...INLINE_ICONS.map((icon) => icon.asset),
          CARD_BACK_ASSET,
          CARD_TEMPLATE_PAGE_ASSET,
        ]
      : kind === 'spell'
        ? [...Object.values(SPELL_BACKGROUND_ASSET), ...spellBaseAssets(), ...spellNightAssets(), ...timingAssets, ...INLINE_ICONS.map((icon) => icon.asset), CARD_BACK_ASSET, CARD_TEMPLATE_PAGE_ASSET]
        : kind === 'artifact'
          ? [...artifactPsdLayerAssets(), ...timingAssets, ...INLINE_ICONS.map((icon) => icon.asset), CARD_BACK_ASSET, CARD_TEMPLATE_PAGE_ASSET]
          : [...timingAssets, ...INLINE_ICONS.map((icon) => icon.asset), CARD_BACK_ASSET, CARD_TEMPLATE_PAGE_ASSET];
    if (!assets.length) {
      void loadWebFonts().then(() => {
        if (alive) setAssetsReady(true);
      });
      return () => {
        alive = false;
      };
    }
    setAssetsReady(false);
    void Promise.all([assetStore.load(assets), loadWebFonts()]).then(() => {
      if (alive) setAssetsReady(true);
    });
    return () => {
      alive = false;
    };
  }, [kind, assetStore]);

  const config = useMemo(() => {
    if (kind === 'spell') {
      return {
        label: LABEL.spell,
        size: SPELL_SIZE,
        trim: SPELL_TRIM,
        render: (r: AnyCard, c: (w: number, h: number) => any) => renderSpellCard(r as SpellRecord, c, assetStore),
      };
    }
    if (kind === 'artifact') {
      return {
        label: LABEL.artifact,
        size: PORTRAIT_SIZE,
        trim: PORTRAIT_TRIM,
        render: (r: AnyCard, c: (w: number, h: number) => any) => renderArtifactCard(r as ArtifactRecord, c, assetStore),
      };
    }
    return {
      label: LABEL.unit,
      size: PORTRAIT_SIZE,
      trim: PORTRAIT_TRIM,
      render: (r: AnyCard, c: (w: number, h: number) => any) => renderUnitCard(r as UnitRecord, c, assetStore),
    };
  }, [kind, assetStore]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE[kind], JSON.stringify(records));
    } catch {
      /* ignore quota */
    }
  }, [kind, records]);

  // 2026-12-06 瘴气符文：预览图拖选文本 → 段内字符区间高亮（按段记录，换行自动拆框）
  const [selection, setSelection] = useState<{ paragraph: number; start: number; end: number } | null>(null);
  // 2026-12-13 法术/神器的卡面拖选（提交后变成瘴气符文框）
  const [cardSelection, setCardSelection] = useState<{ field: 'basicText' | 'powerText'; start: number; end: number } | null>(null);
  const dragRef = useRef<{ paragraph: number; anchor: number; focus: number } | null>(null);
  const measureCtx = useMemo(() => {
    if (typeof document === 'undefined') return null;
    return document.createElement('canvas').getContext('2d');
  }, []);

  const unitBodyEntries = () => unitEffectEntries(draft as UnitRecord);
  const unitBodyParagraphs = () => unitBodyEntries().map((entry) => entry.text);
  const measureBodyText = (value: string, fontSize: number) => {
    if (!measureCtx) return value.length * fontSize * 0.92;
    measureCtx.font = `400 ${fontSize}px ${bodyFont()}`;
    return measureCtx.measureText(value).width;
  };
  const unitBodyLayout = () => {
    const entries = unitBodyEntries();
    const columns = entries.map((entry) => unitEffectTextColumn(entry));
    return layoutUnitEffects(
      entries.map((entry) => entry.text),
      {
        width: (index) => columns[index]?.width ?? UNIT_PSD_LAYOUT.text.width,
        left: (index) => columns[index]?.left ?? UNIT_PSD_LAYOUT.text.x,
        top: UNIT_PSD_LAYOUT.text.y,
        maxHeight: UNIT_PSD_LAYOUT.text.height,
        startSize: Math.round(26 * bodyScale()),
        startLineHeight: Math.round(35 * bodyScale()),
        dividerHeight: UNIT_EFFECT_DIVIDER.height,
        measure: measureBodyText,
      },
    );
  };
  const unitSelectionRects = () => {
    if (!selection) return [];
    const layout = unitBodyLayout();
    const effect = layout.effects[selection.paragraph];
    if (!effect) return [];
    return richTextRects(effect.layout, selection.start, selection.end, {
      left: effect.left,
      top: effect.top,
      lineHeight: layout.lineHeight,
      fontSize: layout.fontSize,
      padX: HIGHLIGHT_STYLE.padX,
    });
  };
  const unitHitTest = (x: number, y: number) => {
    const layout = unitBodyLayout();
    for (let index = 0; index < layout.effects.length; index += 1) {
      const effect = layout.effects[index];
      if (y < effect.top - 4 || y > effect.top + effect.height + 4) continue;
      const lineIndex = Math.max(0, Math.min(effect.layout.lines.length - 1, Math.floor((y - effect.top) / layout.lineHeight)));
      const line = effect.layout.lines[lineIndex];
      let indexAt = line ? line.end : 0;
      if (line) {
        // 行内 item.x 是「行内坐标」，必须先减掉该段落的左边（由 unitEffectTextColumn 随图标动态计算），
        // 否则命中点会整体往右偏一截（2026-12-13 修复的「选区漂移」）。
        const localX = x - effect.left;
        for (const item of line.items) {
          if (localX < item.x + item.width / 2) {
            indexAt = item.start;
            break;
          }
        }
      }
      return { paragraph: index, index: indexAt };
    }
    return null;
  };
  const unitPsdReady =
    kind === 'unit' && Boolean(assetStore.get(UNIT_PSD_ASSET.background[(draft as UnitRecord).tier]));
  useEffect(() => {
    if (!previewRef.current) return;
    if (!assetsReady) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rendered = config.render(draft, createCanvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered.canvas, 0, 0);
    // 拖选中的临时选区（提交后由渲染器画成瘴气符文框）
    if (kind === 'unit' && selection) {
      const rects = unitSelectionRects();
      ctx.save();
      ctx.fillStyle = 'rgba(72, 128, 216, 0.30)';
      for (const rect of rects) ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
      ctx.restore();
    }
    // 法术 / 神器：卡面拖选时的临时选区
    if ((kind === 'spell' || kind === 'artifact') && cardSelection) {
      const info = cardTextLayout(cardSelection.field);
      if (info && measureCtx) {
        measureCtx.font = `${info.block.weight} ${info.layout.size}px ${info.block.fontFamily}`;
        const rects = highlightRectsCentered(info.layout.lines, cardSelection.start, cardSelection.end, {
          centerX: info.block.cx,
          blockTop: info.layout.blockTop,
          lineHeight: info.layout.lineHeight,
          fontSize: info.layout.size,
          measure: (value) => measureCtx.measureText(value).width,
        });
        ctx.save();
        ctx.fillStyle = 'rgba(72, 128, 216, 0.30)';
        for (const rect of rects) ctx.fillRect(rect.x, rect.y, rect.width, rect.height);
        ctx.restore();
      }
    }
    setWarnings(rendered.warnings);
  }, [config, draft, kind, assetsReady, lang, selection, cardSelection, unitArtNonce]);

  // 2026-12-13 行内图标 / 瘴气符文：法术与神器共用一套工具
  const cardTextRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [activeText, setActiveText] = useState<'basicText' | 'powerText'>('basicText');
  const cardTextFieldValue = (field: 'basicText' | 'powerText') => {
    const record = draft as { basicText?: string; powerText?: string };
    return (field === 'basicText' ? record.basicText : record.powerText) ?? '';
  };
  const insertIconIntoCardText = (id: string) => {
    const token = `{${id}}`;
    const textarea = cardTextRefs.current[activeText] ?? null;
    const current = cardTextFieldValue(activeText);
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? start;
    update((record) => {
      (record as unknown as Record<string, string>)[activeText] = current.slice(0, start) + token + current.slice(end);
    });
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      const position = start + token.length;
      textarea.setSelectionRange(position, position);
    });
  };
  const addHighlightFromSelection = () => {
    const textarea = cardTextRefs.current[activeText] ?? null;
    const start = textarea?.selectionStart ?? 0;
    const end = textarea?.selectionEnd ?? 0;
    if (end <= start) {
      setMessage(lang === 'en' ? 'Select text in the effect box first' : '先在效果框里选中要加框的文字');
      return;
    }
    update((record) => {
      const target = record as { highlights?: TextHighlight[] };
      target.highlights = [
        ...(target.highlights ?? []),
        { field: activeText, paragraph: 0, start, end },
      ];
    });
    setMessage(lang === 'en' ? 'Miasma rune added' : '已加瘴气符文框');
  };
  const removeHighlight = (index: number) => {
    update((record) => {
      const target = record as { highlights?: TextHighlight[] };
      const list = [...(target.highlights ?? [])];
      list.splice(index, 1);
      if (list.length) target.highlights = list;
      else delete target.highlights;
    });
  };
  const richTextTools = (langCode: 'zh' | 'en') => (
    <div className="field">
      <span>{langCode === 'en' ? 'Inline icons / miasma rune' : '行内图标 / 瘴气符文'}</span>
      <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
        {INLINE_ICONS.map((icon) => (
          <button
            key={icon.id}
            type="button"
            className="mini"
            title={`${icon.zh} {${icon.id}}`}
            onClick={() => insertIconIntoCardText(icon.id)}
            style={{ padding: '2px 6px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <img src={assetUrl(icon.asset)} alt={icon.zh} style={{ height: 16 }} />
            {langCode === 'en' ? icon.en : icon.zh}
          </button>
        ))}
      </div>
      <span className="hint" style={{ flexBasis: '100%' }}>
        {langCode === 'en'
          ? 'Drag across the text in the preview to add a miasma-rune box; or select text in the box below and click the button.'
          : '在预览图上拖选文字即可加「瘴气符文」框；也可以在下面文本框里选中文字后点按钮。'}
      </span>
      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
        <button type="button" className="mini" onClick={addHighlightFromSelection}>
          {langCode === 'en' ? 'Highlight selection' : '给选中文字加框'}
        </button>
        <span className="hint">
          {langCode === 'en' ? 'Text field: ' : '作用于：'}
          {activeText === 'basicText' ? (langCode === 'en' ? 'basic' : '基本效果') : langCode === 'en' ? 'power' : '强力效果'}
        </span>
      </div>
      {((draft as { highlights?: TextHighlight[] }).highlights ?? []).map((highlight, index) => {
        const excerpt = cardTextFieldValue(highlight.field === 'powerText' ? 'powerText' : 'basicText').slice(
          highlight.start,
          highlight.end,
        );
        return (
          <span key={`${highlight.field}-${highlight.start}-${highlight.end}-${index}`} className="chip">
            {excerpt || `#${index + 1}`}
            <button className="mini" type="button" style={{ marginLeft: 6 }} onClick={() => removeHighlight(index)}>
              ×
            </button>
          </span>
        );
      })}
    </div>
  );

  const update = (mutate: (record: AnyCard) => void) => {
    setDraft((previous) => {
      const next = clone(previous);
      mutate(next);
      return next;
    });
    setMessage('');
  };

  // 部队插画存在 IndexedDB（unit-art:*），进部队页时载入到 assetStore
  useEffect(() => {
    if (kind !== 'unit') return undefined;
    let alive = true;
    void getAllArt().then(async (entries) => {
      const loads: Promise<boolean>[] = [];
      for (const [id, dataUrl] of Object.entries(entries)) {
        if (id.startsWith('unit-art:')) loads.push(assetStore.loadDataUrl(id, dataUrl));
      }
      if (!alive || !loads.length) return;
      await Promise.all(loads);
      if (alive) setUnitArtNonce((n) => n + 1);
    });
    return () => {
      alive = false;
    };
  }, [kind, assetStore]);

  const currentUnitEffects = () => {
    const unit = draft as UnitRecord;
    return unit.effects && unit.effects.length > 0
      ? [...unit.effects]
      : splitUnitEffectsForUi(unit.bodyText);
  };
  const currentUnitMagic = () => {
    const unit = draft as UnitRecord;
    const effects = currentUnitEffects();
    return effects.map((_, index) => unit.effectMagic?.[index] ?? null);
  };
  const currentUnitActions = () => {
    const unit = draft as UnitRecord;
    const effects = currentUnitEffects();
    return effects.map((_, index) => unit.effectActions?.[index] ?? null);
  };
  const setUnitEffects = (
    effects: string[],
    magic: Array<UnitMagicColor | null> = currentUnitMagic(),
    actions: Array<UnitActionIcon | null> = currentUnitActions(),
  ) => {
    const next = effects.slice(0, MAX_UNIT_EFFECTS);
    const nextMagic = next.map((_, index) => magic[index] ?? null);
    const nextActions = next.map((_, index) => actions[index] ?? null);
    update((record) => {
      const unit = record as UnitRecord;
      unit.effects = next;
      unit.effectMagic = nextMagic;
      unit.effectActions = nextActions;
      unit.bodyText = next.filter((effect) => effect.trim()).join('\n\n');
    });
  };

  const setUnitEffectMagic = (index: number, color: UnitMagicColor | null) => {
    const magic = currentUnitMagic();
    magic[index] = color;
    setUnitEffects(currentUnitEffects(), magic);
  };

  const setUnitEffectAction = (index: number, action: UnitActionIcon | null) => {
    const actions = currentUnitActions();
    actions[index] = action;
    setUnitEffects(currentUnitEffects(), currentUnitMagic(), actions);
  };

  const insertInlineIcon = (id: string) => {
    const effects = currentUnitEffects();
    const effectIndex = Math.min(activeEffect, effects.length - 1);
    const textarea = unitEffectRefs.current[effectIndex] ?? null;
    const current = effects[effectIndex] ?? '';
    const token = `{${id}}`;
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? start;
    effects[effectIndex] = current.slice(0, start) + token + current.slice(end);
    setUnitEffects(effects);
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      const position = start + token.length;
      textarea.setSelectionRange(position, position);
    });
  };

  const importUnitArt = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMessage(lang === 'en' ? 'Not an image file' : '不是图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        const key = `unit-art:${unitDraft.id}:${Date.now()}`;
        assetStore.put(key, img);
        void putArt(key, dataUrl);
        update((r) => {
          (r as UnitRecord).art = { assetId: key, offsetX: 0, offsetY: 0, scale: 1 };
        });
        setMessage(lang === 'en' ? 'Art imported — drag in the preview to position' : '插画已导入，可在预览里拖动定位');
      };
      img.onerror = () => setMessage(lang === 'en' ? 'Image decode failed' : '图片解码失败');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  const toPreviewDesignPoint = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * canvas.width,
      y: ((event.clientY - rect.top) / rect.height) * canvas.height,
    };
  };
  const unitArtDragRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  // 2026-12-13 卡面拖选生成瘴气框（法术 / 神器）——与渲染器共用同一份排版参数，避免错位
  const cardDragRef = useRef<{ field: 'basicText' | 'powerText'; anchor: number; focus: number } | null>(null);
  const cardTextBlock = (field: 'basicText' | 'powerText') => {
    if (kind === 'spell') return spellTextBlock(field);
    if (kind === 'artifact') return artifactTextBlock(field, (draft as ArtifactRecord).effectMode ?? 'dual');
    return null;
  };
  const cardTextLayout = (field: 'basicText' | 'powerText') => {
    const block = cardTextBlock(field);
    if (!block || !measureCtx) return null;
    const text = cardTextFieldValue(field).trim();
    if (!text) return null;
    const layout = computeCenteredLayout(
      measureCtx,
      text,
      block.top,
      block.maxWidth,
      block.maxHeight,
      block.fontFamily,
      block.startSize,
      block.minSize,
      block.weight,
      block.lineHeightFactor,
    );
    return { block, layout, text };
  };
  const cardHitTest = (x: number, y: number) => {
    if (kind !== 'spell' && kind !== 'artifact') return null;
    if (!measureCtx) return null;
    const single = kind === 'artifact' && ((draft as ArtifactRecord).effectMode ?? 'dual') === 'single';
    const fields: Array<'basicText' | 'powerText'> = single ? ['basicText'] : ['basicText', 'powerText'];
    for (const field of fields) {
      const info = cardTextLayout(field);
      if (!info) continue;
      const { block, layout } = info;
      if (y < block.top || y > block.top + block.maxHeight) continue;
      if (x < block.cx - block.maxWidth / 2 || x > block.cx + block.maxWidth / 2) continue;
      measureCtx.font = `${block.weight} ${layout.size}px ${block.fontFamily}`;
      const index = hitTestCentered(layout.lines, x, y, {
        centerX: block.cx,
        blockTop: layout.blockTop,
        lineHeight: layout.lineHeight,
        measure: (value) => measureCtx.measureText(value).width,
      });
      if (index !== null) return { field, index };
    }
    return null;
  };
  const onPreviewPointerDown = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    if ((kind === 'spell' || kind === 'artifact') && event.button === 0) {
      const { x, y } = toPreviewDesignPoint(event);
      const hit = cardHitTest(x, y);
      if (!hit) return;
      cardDragRef.current = { field: hit.field, anchor: hit.index, focus: hit.index };
      setCardSelection(null);
      event.currentTarget.setPointerCapture(event.pointerId);
      event.preventDefault();
      return;
    }
    if (kind !== 'unit' || event.button !== 0) return;
    const unit = draft as UnitRecord;
    if (unit.art && !event.shiftKey) {
      const { x, y } = toPreviewDesignPoint(event);
      unitArtDragRef.current = { sx: x, sy: y, ox: unit.art.offsetX ?? 0, oy: unit.art.offsetY ?? 0 };
      event.currentTarget.setPointerCapture(event.pointerId);
      return;
    }
    if (!unitPsdReady || !event.shiftKey) return;
    const { x, y } = toPreviewDesignPoint(event);
    const hit = unitHitTest(x, y);
    if (!hit) return;
    dragRef.current = { paragraph: hit.paragraph, anchor: hit.index, focus: hit.index };
    setSelection(null);
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };
  const onPreviewPointerMove = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const artDrag = unitArtDragRef.current;
    if (artDrag) {
      const { x, y } = toPreviewDesignPoint(event);
      update((record) => {
        const unit = record as UnitRecord;
        if (!unit.art) return;
        unit.art.offsetX = Math.round(artDrag.ox + x - artDrag.sx);
        unit.art.offsetY = Math.round(artDrag.oy + y - artDrag.sy);
      });
      return;
    }
    const cardDrag = cardDragRef.current;
    if (cardDrag) {
      const { x, y } = toPreviewDesignPoint(event);
      const hit = cardHitTest(x, y);
      if (!hit || hit.field !== cardDrag.field) return;
      cardDrag.focus = hit.index;
      const range = selectionRange(cardDrag.anchor, hit.index);
      setCardSelection({ field: cardDrag.field, start: range.start, end: range.end });
      return;
    }
    const drag = dragRef.current;
    if (!drag) return;
    const { x, y } = toPreviewDesignPoint(event);
    const hit = unitHitTest(x, y);
    if (!hit || hit.paragraph !== drag.paragraph) return;
    drag.focus = hit.index;
    const range = selectionRange(drag.anchor, hit.index);
    setSelection({ paragraph: drag.paragraph, start: range.start, end: range.end });
  };
  const onPreviewPointerUp = (event: ReactPointerEvent<HTMLCanvasElement>) => {
    const cardDrag = cardDragRef.current;
    if (cardDrag) {
      cardDragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      const range = selectionRange(cardDrag.anchor, cardDrag.focus);
      setCardSelection(null);
      if (range.end > range.start) {
        update((record) => {
          const target = record as { highlights?: TextHighlight[] };
          target.highlights = [
            ...(target.highlights ?? []),
            { field: cardDrag.field, paragraph: 0, start: range.start, end: range.end },
          ];
        });
      }
      return;
    }
    if (unitArtDragRef.current) {
      unitArtDragRef.current = null;
      if (event.currentTarget.hasPointerCapture(event.pointerId)) {
        event.currentTarget.releasePointerCapture(event.pointerId);
      }
      return;
    }
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) return;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const range = selectionRange(drag.anchor, drag.focus);
    setSelection(null);
    if (range.end > range.start) {
      update((record) => {
        const unit = record as UnitRecord;
        unit.highlights = [
          ...(unit.highlights ?? []),
          { field: 'bodyText', paragraph: drag.paragraph, start: range.start, end: range.end },
        ];
      });
    }
  };
  const onPreviewWheel = (event: ReactWheelEvent<HTMLCanvasElement>) => {
    if (kind !== 'unit') return;
    const unit = draft as UnitRecord;
    if (!unit.art) return;
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.05 : 1 / 1.05;
    update((record) => {
      const target = record as UnitRecord;
      if (!target.art) return;
      target.art.scale = Math.min(5, Math.max(0.2, (target.art.scale ?? 1) * factor));
    });
  };
  const select = (id: string) => {
    const found = records.find((record) => record.id === id);
    if (!found) return;
    setSelectedId(id);
    setDraft(clone(found));
    setMessage('');
  };

  const save = () => {
    setRecords((previous) => previous.map((record) => (record.id === draft.id ? clone(draft) : record)));
    setMessage(lang === 'en' ? 'Saved' : '已保存到列表');
  };

  const create = () => {
    const next = newRecord(kind, records.length + 1, lang);
    setRecords((previous) => [...previous, next]);
    setSelectedId(next.id);
    setDraft(clone(next));
    setMessage('');
  };

  const updateUnitEffect = (index: number, value: string) => {
    const effects = currentUnitEffects();
    effects[index] = value;
    setUnitEffects(effects);
  };

  const addUnitEffect = () => {
    const effects = currentUnitEffects();
    if (effects.length >= MAX_UNIT_EFFECTS) return;
    const magic = currentUnitMagic();
    const actions = currentUnitActions();
    effects.push('');
    magic.push(null);
    actions.push(null);
    setUnitEffects(effects, magic, actions);
    const next = effects.length - 1;
    setActiveEffect(next);
    requestAnimationFrame(() => unitEffectRefs.current[next]?.focus());
  };

  const removeUnitEffect = (index: number) => {
    const effects = currentUnitEffects();
    if (effects.length <= 1) return;
    const magic = currentUnitMagic();
    const actions = currentUnitActions();
    effects.splice(index, 1);
    magic.splice(index, 1);
    actions.splice(index, 1);
    setUnitEffects(effects, magic, actions);
    setActiveEffect((current) => Math.max(0, Math.min(current, effects.length - 1)));
  };

  const unitEffectsForUi = currentUnitEffects();
  const unitMagicForUi = currentUnitMagic();
  const unitActionForUi = currentUnitActions();

  const exportCard = async (mode: 'trim' | 'bleed') => {
    const face =
      mode === 'trim'
        ? renderCardTrim(kind, draft, createCanvas, assetStore)
        : config.render(draft, createCanvas);
    const canvas =
      mode === 'trim'
        ? (face as { canvas: any }).canvas
        : (face as { canvas: any }).canvas;
    const size = { width: canvas.width, height: canvas.height };
    const frontData = canvasToJpegDataUrl(canvas);
    const back = assetStore.get(CARD_BACK_ASSET) as unknown as { width: number; height: number } | undefined;
    const backData = back ? backDataUrl(drawBackCanvas(createCanvas, size, back as never)) : frontData;
    const zip = await buildFrontBackZip([
      {
        number: draft.number,
        title: draft.title,
        frontDataUrl: frontData,
        backDataUrl: backData,
        copies: (draft as { quantity?: number }).quantity ?? 1,
      },
    ]);
    downloadBlob(zip.data, `${draft.number}_${draft.title}_${mode}_jpg.zip`);
    setMessage(lang === 'en' ? `Exported ${mode} jpg (${size.width}px)` : `已导出${mode === 'trim' ? '成品' : '出血'}（${size.width}px，JPG 正反面）`);
  };

  const exportLayeredPsd = async () => {
    setBusy(true);
    try {
      const agPsd = await import('ag-psd');
      const build = buildCardPsd(kind, draft, assetStore, createCanvas);
      downloadBlob(writeCardPsd(build, agPsd), cardPsdFileName(draft.number, draft.title), PSD_MIME);
      setMessage(
        lang === 'en'
          ? `Exported layered PSD (${build.entries.length} layers, ${build.entries.filter((entry) => entry.text).length} editable text layers, 822×1122, 300 DPI)`
          : `已导出分层 PSD（${build.entries.length} 个图层，其中 ${build.entries.filter((entry) => entry.text).length} 个可编辑文本层，822×1122，300 DPI）`,
      );
    } catch (e) {
      setMessage(`PSD export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportPsdBatch = async () => {
    setBusy(true);
    setMessage(lang === 'en' ? 'Exporting layered PSDs…' : '批量导出分层 PSD 中…');
    try {
      await assetStore.load([
        ...Object.values(TIMING_ASSET),
        ...Object.values(SPELL_BACKGROUND_ASSET),
        ...Object.values(LEVEL_BADGE_ASSET),
        CARD_TEMPLATE_PAGE_ASSET,
      ]);
      const agPsd = await import('ag-psd');
      const result = await buildPsdZip({
        kind,
        page: CARD_PSD_PAGE,
        records,
        describe: (record) => ({ number: record.number, title: record.title }),
        build: (record) => ({
          fileName: cardPsdFileName(record.number, record.title),
          bytes: writeCardPsd(buildCardPsd(kind, record, assetStore, createCanvas), agPsd),
        }),
        onProgress: (done, total, label) =>
          setMessage(lang === 'en' ? `Layered PSD ${done}/${total} (${label})` : `分层 PSD ${done}/${total}（${label}）`),
        yieldToUi: () => new Promise((resolve) => setTimeout(resolve, 0)),
      });
      downloadBlob(result.data, `odyssey-${kind}_psd_${CARD_PSD_PAGE.width}x${CARD_PSD_PAGE.height}.zip`);
      setMessage(
        lang === 'en'
          ? `Exported ${result.files.length} layered PSDs (${result.skipped.length} skipped)${result.skipped[0] ? `; first reason: ${result.skipped[0].reason}` : ''}`
          : `已导出 ${result.files.length} 个分层 PSD（跳过 ${result.skipped.length} 个）${result.skipped[0] ? `；首个原因：${result.skipped[0].reason}` : ''}`,
      );
    } catch (e) {
      setMessage(`PSD batch export failed: ${(e as Error).message}`);
    } finally {
      setBusy(false);
    }
  };

  const exportProject = () => {
    downloadText(
      JSON.stringify(records, null, 2),
      `odyssey-${kind}-project.json`,
      'application/json',
    );
  };

  // 2026-12-14 表格导入 / 导出（双语表头；中英文取值都能识别）
  const exportTable = () => {
    const csv = exportCardTableCsv(kind, records, lang);
    downloadText(csv, `odyssey-${kind}-table-${lang}.csv`, 'text/csv');
  };
  const importTable = async (file: File) => {
    try {
      const parsed = /\.(xlsx|xls)$/i.test(file.name)
        ? await parseCardTableXlsx(kind, await file.arrayBuffer())
        : parseCardTableText(kind, await file.text());
      const applied = applyCardTable(kind, parsed.rows, records);
      setRecords(applied.records as AnyCard[]);
      const firstTouched = applied.records.find((record) =>
        parsed.rows.some((row) => row.number === String((record as { number: string }).number)),
      );
      if (firstTouched) {
        setSelectedId(firstTouched.id);
        setDraft(clone(firstTouched));
      }
      setMessage(
        lang === 'en'
          ? `Table imported: ${applied.created} added, ${applied.updated} updated${applied.issues.length ? `, ${applied.issues.length} issue(s)` : ''}`
          : `表格导入完成：新增 ${applied.created}、更新 ${applied.updated}${applied.issues.length ? `，${applied.issues.length} 条问题` : ''}`,
      );
      if (applied.issues.length) console.warn('表格导入问题', applied.issues);
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Table import failed' : '表格导入失败'}：${(error as Error).message}`);
    }
  };

  const loadProject = async (file: File) => {    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      if (!Array.isArray(parsed) || parsed.length === 0) throw new Error('empty');
      const normalized = (parsed as AnyCard[]).map((record) => normalizeRecord(kind, record));
      setRecords(normalized);
      setSelectedId(normalized[0].id);
      setDraft(clone(normalized[0]));
      setMessage(lang === 'en' ? 'Project loaded' : '项目已载入');
    } catch (error) {
      setMessage(`${lang === 'en' ? 'Invalid project' : '项目文件无效'}：${(error as Error).message}`);
    }
  };

  const hint = (() => {
    if (kind === 'spell') {
      return lang === 'en'
        ? 'Portrait 822×1122. Dual-color/holy use the author background plates; basic and strong effects each have a title, a text box with outer glow, and their own up-to-2 timing stack on the left. Night uses the programmatic fallback.'
        : '竖版 822×1122。双色/神圣使用作者背景板；基本效果和强力效果各有一套标题、文字框（带外发光）和各自的时机列（每段最多 2 个，左侧自上而下）；黑夜法术暂时使用程序绘制底。';
    }
    if (kind === 'artifact') {
      return lang === 'en'
        ? 'Portrait 822×1122. Top = artwork placeholder; title; two effect blocks; up to 5 timings at the top-left.'
        : '竖版 822×1122。上＝插画占位；标题牌；两段效果；左上角最多 5 个时机；右下编号。';
    }
    return lang === 'en'
      ? 'Portrait 822×1122. Top = artwork; cost circle; rank; banner; defence shield; title; body.'
      : '竖版 822×1122。上＝插画；左上费用圆、右上等级、左竖幅、右盾防御；标题牌；正文。';
  })();

  const spellDraft = draft as SpellRecord;
  const artifactDraft = draft as ArtifactRecord;
  const unitDraft = draft as UnitRecord;
  const colorOptions = kind === 'spell' ? SPELL_COLORS[spellDraft.category] : [];

  return (
    <div className="workspace">
      <aside className="sidebar">
        <div className="sidebar-head">
          <h2>{config.label[lang]}</h2>
          <div className="row">
            <button className="mini" onClick={create}>
              + {t('list.new')}
            </button>
          </div>
        </div>
        <ul className="record-list">
          {records.map((record) => (
            <li
              key={record.id}
              className={record.id === selectedId ? 'active' : ''}
              onClick={() => select(record.id)}
            >
              <span className="num">{record.number}</span>
              <span className="name">{titleOf(record)}</span>
              <span className="muted">{tagOf(kind, record, lang)}</span>
            </li>
          ))}
        </ul>
        <div className="toolbar">
          <button onClick={exportProject}>{lang === 'en' ? 'Export project' : '导出项目'}</button>
          <button onClick={() => fileRef.current?.click()}>{lang === 'en' ? 'Load project' : '载入项目'}</button>
        </div>
        <div className="toolbar">
          <button onClick={exportTable} title={lang === 'en' ? 'Export CSV (current language)' : '导出 CSV（按当前语言）'}>
            {lang === 'en' ? 'Export table' : '导出表格'}
          </button>
          <button onClick={() => tableRef.current?.click()} title={lang === 'en' ? 'Import CSV / XLSX' : '导入 CSV / XLSX'}>
            {lang === 'en' ? 'Import table' : '导入表格'}
          </button>
        </div>
        <input
          ref={tableRef}
          type="file"
          accept=".csv,.xlsx,.xls"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void importTable(file);
            e.target.value = '';
          }}
        />
        <p className="hint">{hint}</p>
        <p className="hint">
          {lang === 'en'
            ? 'Text boxes follow the author card: title at y=62 / y=586; body at y=164 / y=680; body uses SimHei 29 with 41.67 leading (1.43).'
            : '正文按作者卡牌排版：标题中心 y≈91 / 615，正文中心 y≈319 / 843；正文使用 SimHei 29、行高 41.67（1.43）。'}
        </p>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file) void loadProject(file);
            e.target.value = '';
          }}
        />
      </aside>

      <main className="stage">
        <div className="stage-head">
          <h2>{t('preview.title')}</h2>
          <span className="muted">
            {config.size.width} × {config.size.height} · {lang === 'en' ? 'trim' : '成品'} {config.trim.width} × {config.trim.height} · 300 DPI
          </span>
        </div>
        <div className="canvas-wrap">
          <canvas
            ref={previewRef}
            width={config.size.width}
            height={config.size.height}
            className="preview"
            onPointerDown={onPreviewPointerDown}
            onPointerMove={onPreviewPointerMove}
            onPointerUp={onPreviewPointerUp}
            onPointerCancel={onPreviewPointerUp}
            onWheel={onPreviewWheel}
          />
        </div>
        <div className="stage-controls">
          <button onClick={() => exportCard('trim')}>
            {lang === 'en' ? `Export trim ${config.trim.width}×${config.trim.height}` : `导出成品 ${config.trim.width}×${config.trim.height}`}
          </button>
          <button onClick={() => exportCard('bleed')}>
            {lang === 'en' ? `Export bleed ${config.size.width}×${config.size.height}` : `导出出血 ${config.size.width}×${config.size.height}`}
          </button>
          <button disabled={!assetsReady || busy} onClick={() => void exportLayeredPsd()}>
            {lang === 'en' ? 'Export layered PSD' : '导出分层 PSD'}
          </button>
          <button disabled={!assetsReady || busy} onClick={() => void exportPsdBatch()}>
            {lang === 'en' ? 'Batch layered PSD' : '批量分层 PSD'}
          </button>
          <span className="spacer" />
          <span className="muted">{message}</span>
        </div>
        {warnings.length > 0 && (
          <ul className="warnings">
            {warnings.map((warning) => (
              <li key={warning}>{warning}</li>
            ))}
          </ul>
        )}
      </main>

      <section className="panel">
        <div className="panel-head">
          <h2>{lang === 'en' ? 'Properties' : '属性'}</h2>
          <button onClick={save}>{lang === 'en' ? 'Save' : '保存到列表'}</button>
        </div>
        <div className="form">
          <fieldset>
            <legend>{lang === 'en' ? 'Identity' : '身份'}</legend>
            <div className="row">
              <label className="field">
                <span>{t('form.number')}</span>
                <input value={draft.number} onChange={(e) => update((r) => (r.number = e.target.value))} />
              </label>
              <label className="field grow">
                <span>{lang === 'en' ? 'Title' : '标题'}</span>
                <input value={draft.title} onChange={(e) => update((r) => (r.title = e.target.value))} />
              </label>
              <label className="field">
                <span>{lang === 'en' ? 'Copies' : '份数'}</span>
                <input
                  type="number"
                  min={1}
                  max={99}
                  value={(draft as { quantity?: number }).quantity ?? 1}
                  onChange={(e) =>
                    update((r) => {
                      (r as { quantity?: number }).quantity = Math.max(1, Math.min(99, Number(e.target.value) || 1));
                    })
                  }
                />
              </label>
            </div>

            {kind === 'spell' && (
              <div className="row">
                <label className="field grow">
                  <span>{lang === 'en' ? 'Strong title' : '强力效果标题'}</span>
                  <input
                    value={spellDraft.powerTitle ?? ''}
                    placeholder={spellDraft.title}
                    onChange={(e) => update((r) => ((r as SpellRecord).powerTitle = e.target.value || undefined))}
                  />
                </label>
              </div>
            )}

            {kind === 'spell' && (
              <>
                <div className="row">
                  <label className="field">
                    <span>{lang === 'en' ? 'Spell kind' : '法术类型'}</span>
                    <select
                      value={spellDraft.category}
                      onChange={(e) => {
                        const category = e.target.value as SpellCategory;
                        update((r) => {
                          const spell = r as SpellRecord;
                          spell.category = category;
                          spell.color = SPELL_COLORS[category][0];
                        });
                      }}
                    >
                      {(Object.keys(SPELL_CATEGORY_LABEL) as SpellCategory[]).map((category) => (
                        <option key={category} value={category}>
                          {SPELL_CATEGORY_LABEL[category][lang]}
                        </option>
                      ))}
                    </select>
                  </label>
                  {spellDraft.category !== 'holy' ? (
                    <label className="field">
                      <span>{lang === 'en' ? 'Color' : '颜色'}</span>
                      <select
                        value={spellDraft.color ?? ''}
                        onChange={(e) => update((r) => ((r as SpellRecord).color = e.target.value as SpellColorChoice))}
                      >
                        {colorOptions.map((color) => (
                          <option key={color} value={color}>
                            {spellColorLabel(color, lang)}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="field">
                      <span>{lang === 'en' ? 'Color' : '颜色'}</span>
                      <input value={lang === 'en' ? 'Colorless' : '无色（神圣）'} readOnly />
                    </label>
                  )}
                </div>
                <p className="hint">
                  {lang === 'en'
                    ? 'Night spells allow red/green/blue/white. Dual-color spells allow red-white, red-green, blue-white, blue-green. Holy spells have no color.'
                    : '黑夜法术只允许红/绿/蓝/白；双色法术只允许红白、红绿、蓝白、蓝绿；神圣法术不允许选择颜色。'}
                </p>
                <div className="field">
                  <span>{lang === 'en' ? 'Timings · basic effect (max 2)' : '时机 · 基本效果（最多 2 个）'}</span>
                  <TimingPicker
                    lang={lang}
                    value={spellDraft.timings ?? []}
                    max={TIMING_LIMIT.spell}
                    onChange={(timings) => update((r) => ((r as SpellRecord).timings = timings))}
                  />
                </div>
                <div className="field">
                  <span>{lang === 'en' ? 'Timings · strong effect (max 2)' : '时机 · 强力效果（最多 2 个）'}</span>
                  <TimingPicker
                    lang={lang}
                    value={spellDraft.powerTimings ?? []}
                    max={TIMING_LIMIT.spell}
                    onChange={(timings) => update((r) => ((r as SpellRecord).powerTimings = timings))}
                  />
                </div>
                <p className="hint">
                  {lang === 'en'
                    ? 'Basic and strong effects each pick up to 2 timings; they stack top-down at the left of their own effect block.'
                    : '基本效果、强力效果各自最多 2 个时机；分别在各自效果区左侧从上到下排列。'}
                </p>
                <label className="field">
                  <span>{lang === 'en' ? 'Basic effect' : '基本效果'}</span>
                  <textarea
                    rows={4}
                    value={spellDraft.basicText}
                    ref={(el) => {
                      cardTextRefs.current.basicText = el;
                    }}
                    onFocus={() => setActiveText('basicText')}
                    onChange={(e) => update((r) => ((r as SpellRecord).basicText = e.target.value))}
                  />
                </label>
                <label className="field">
                  <span>{lang === 'en' ? 'Strong effect' : '强力效果'}</span>
                  <textarea
                    rows={4}
                    value={spellDraft.powerText}
                    ref={(el) => {
                      cardTextRefs.current.powerText = el;
                    }}
                    onFocus={() => setActiveText('powerText')}
                    onChange={(e) => update((r) => ((r as SpellRecord).powerText = e.target.value))}
                  />
                </label>
                {richTextTools(lang)}
              </>
            )}

            {kind === 'artifact' && (
              <>
                <label className="field">
                  <span>{lang === 'en' ? 'Template' : '效果模板'}</span>
                  <select
                    value={artifactDraft.effectMode ?? 'dual'}
                    onChange={(e) =>
                      update((r) => {
                        const artifact = r as ArtifactRecord;
                        const mode = e.target.value as 'dual' | 'single';
                        if (mode === 'single') artifact.effectMode = 'single';
                        else delete artifact.effectMode;
                      })
                    }
                  >
                    <option value="dual">{lang === 'en' ? 'Two effects (divider, darker bottom)' : '双效果（中间分界线、下半更深）'}</option>
                    <option value="single">{lang === 'en' ? 'Single effect (uniform)' : '单效果（整段统一）'}</option>
                  </select>
                </label>
                <div className="field">
                  <span>{lang === 'en' ? 'Timing (max 5)' : '时机（最多 5 个）'}</span>
                  <TimingPicker
                    lang={lang}
                    value={artifactDraft.timings ?? []}
                    max={TIMING_LIMIT.artifact}
                    onChange={(timings) => update((r) => ((r as ArtifactRecord).timings = timings))}
                  />
                </div>
                <p className="hint">
                  {lang === 'en'
                    ? 'Check up to 5 timings; they are stacked at the top-left in check order.'
                    : '勾选最多 5 个时机；按勾选顺序在左上角从上到下排列。'}
                </p>
                <label className="field">
                  <span>{lang === 'en' ? 'Basic effect' : '基础效果'}</span>
                  <textarea
                    rows={4}
                    value={artifactDraft.basicText}
                    ref={(el) => {
                      cardTextRefs.current.basicText = el;
                    }}
                    onFocus={() => setActiveText('basicText')}
                    onChange={(e) => update((r) => ((r as ArtifactRecord).basicText = e.target.value))}
                  />
                </label>
                <label className="field">
                  <span>{lang === 'en' ? 'Strong effect' : '强化效果'}</span>
                  <textarea
                    rows={4}
                    value={artifactDraft.powerText}
                    ref={(el) => {
                      cardTextRefs.current.powerText = el;
                    }}
                    onFocus={() => setActiveText('powerText')}
                    onChange={(e) => update((r) => ((r as ArtifactRecord).powerText = e.target.value))}
                  />
                </label>
                {richTextTools(lang)}
              </>
            )}

            {kind === 'unit' && (
              <>
                <div className="row">
                  <label className="field">
                    <span>{lang === 'en' ? 'Unit kind' : '部队类型'}</span>
                    <select
                      value={unitDraft.tier}
                      onChange={(e) => update((r) => ((r as UnitRecord).tier = e.target.value as 'basic' | 'advanced'))}
                    >
                      <option value="basic">{UNIT_TIER_LABEL.basic[lang]}</option>
                      <option value="advanced">{UNIT_TIER_LABEL.advanced[lang]}</option>
                    </select>
                  </label>
                  <label className="field">
                    <span>{lang === 'en' ? 'Cost' : '费用'}</span>
                    <input
                      type="number"
                      min={1}
                      max={99}
                      value={unitDraft.cost}
                      onChange={(e) => update((r) => ((r as UnitRecord).cost = Math.max(1, Math.min(99, Number(e.target.value) || 1))))}
                    />
                  </label>
                  <label className="field">
                    <span>{lang === 'en' ? 'Level' : '等级'}</span>
                    <select
                      value={unitDraft.level}
                      onChange={(e) =>
                        update((r) => ((r as UnitRecord).level = Number(e.target.value) as 1 | 2 | 3 | 4 | 5))
                      }
                    >
                      {CARD_LEVELS.map((level) => (
                        <option key={level} value={level}>
                          {UNIT_LEVEL_LABEL[level][lang]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="field">
                    <span>{lang === 'en' ? 'Armour' : '护甲'}</span>
                    <input
                      type="number"
                      min={1}
                      max={29}
                      value={unitDraft.armour ?? unitDraft.defence ?? 1}
                      onChange={(e) => update((r) => ((r as UnitRecord).armour = Math.max(1, Math.min(29, Number(e.target.value) || 1))))}
                    />
                  </label>
                  <div className="field">
                    <span>{lang === 'en' ? 'Special markers (multi)' : '特殊标记（可多选）'}</span>
                    <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                      {UNIT_STATUS_MARKERS.map((marker) => {
                        const current =
                          unitDraft.statusMarkers ?? (unitDraft.statusMarker ? [unitDraft.statusMarker] : []);
                        const selected = current.includes(marker);
                        return (
                          <label key={marker} className="check">
                            <input
                              type="checkbox"
                              checked={selected}
                              onChange={(event) => {
                                const checked = event.target.checked;
                                update((record) => {
                                  const unit = record as UnitRecord;
                                  const list0 = unit.statusMarkers ?? (unit.statusMarker ? [unit.statusMarker] : []);
                                  const next = new Set(list0);
                                  if (checked) next.add(marker);
                                  else next.delete(marker);
                                  // 保持固定顺序（从左到右），旧字段清掉
                                  const list = UNIT_STATUS_MARKERS.filter((item) => next.has(item));
                                  delete unit.statusMarker;
                                  if (list.length) unit.statusMarkers = list;
                                  else delete unit.statusMarkers;
                                });
                              }}
                            />
                            <span>{UNIT_STATUS_LABEL[marker][lang]}</span>
                          </label>
                        );
                      })}
                    </div>
                    <span className="hint">
                      {lang === 'en'
                        ? 'First marker keeps its fixed spot; each extra one is placed to the right at the same height.'
                        : '第 1 枚用固定位置，之后每多勾一个就往右排、纵坐标不变。'}
                    </span>
                  </div>
                </div>
                <div className="field">
                  <span>{lang === 'en' ? 'Resistances (max 3)' : '抗性（最多 3 个）'}</span>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    {UNIT_RESISTANCES.map((id) => {
                      const selected = (unitDraft.resistances ?? []).includes(id);
                      const full = (unitDraft.resistances ?? []).length >= UNIT_RESISTANCE_LAYOUT.max;
                      return (
                        <label key={id} className="check">
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={!selected && full}
                            onChange={(event) => {
                              const checked = event.target.checked;
                              update((record) => {
                                const unit = record as UnitRecord;
                                const next = new Set(unit.resistances ?? []);
                                if (checked) {
                                  if (next.size < UNIT_RESISTANCE_LAYOUT.max) next.add(id);
                                } else {
                                  next.delete(id);
                                }
                                const list = UNIT_RESISTANCES.filter((item) => next.has(item));
                                if (list.length) unit.resistances = [...list];
                                else delete unit.resistances;
                              });
                            }}
                          />
                          <span>{UNIT_RESISTANCE_LABEL[id][lang]}</span>
                        </label>
                      );
                    })}
                  </div>
                  <span className="hint">
                    {lang === 'en'
                      ? 'Fixed template slots (middle → left → right) taken from the author PSD; positions and sizes no longer change with the count. Potion Resistance and Fortified City are included.'
                      : '按作者 PSD 的固定槽位定位（中 → 左 → 右），位置和尺寸不随数量变化；包含耐药性与城防。'}
                  </span>
                </div>
                <p className="hint">
                  {lang === 'en'
                    ? 'Basic units load the silver PSD layers, advanced the gold ones; armour 1–29 uses the enemy-token armour images. Units have 1–4 effects; the author divider separates adjacent effects and text shrinks when needed.'
                    : '基本部队载入作者银色 PSD 图层，高级部队载入金色图层；护甲 1–29 使用敌人图标的护甲渲染图。部队效果 1–4 条，自动用作者「效果分割线」隔开；文本过高时自动缩小。'}
                </p>
                <div className="field">
                  <span>{lang === 'en' ? 'Recruit locations (max 3)' : '招募地点（最多 3 个）'}</span>
                  <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                    {UNIT_RECRUIT_LOCATIONS.map((id) => {
                      const selected = (unitDraft.recruits ?? []).includes(id);
                      const full = (unitDraft.recruits ?? []).length >= UNIT_RECRUIT_LAYOUT.max;
                      return (
                        <label key={id} className="check">
                          <input
                            type="checkbox"
                            checked={selected}
                            disabled={!selected && full}
                            onChange={(event) => {
                              const checked = event.target.checked;
                              update((record) => {
                                const unit = record as UnitRecord;
                                const next = new Set(unit.recruits ?? []);
                                if (checked) {
                                  if (next.size < UNIT_RECRUIT_LAYOUT.max) next.add(id);
                                } else {
                                  next.delete(id);
                                }
                                const list = UNIT_RECRUIT_LOCATIONS.filter((x) => next.has(x));
                                if (list.length) unit.recruits = list;
                                else delete unit.recruits;
                              });
                            }}
                          />
                          <span>{UNIT_RECRUIT_LABEL[id]?.[lang] ?? id}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                  <span className="hint" style={{ flexBasis: '100%' }}>
                    {lang === 'en'
                      ? 'Artwork: import an image, drag it in the preview to move, scroll to zoom; it fades out at the title-plate centre. Shift+drag selects text for the miasma-rune box.'
                      : '插画：导入后可在预览里拖动、滚轮缩放；插画在标题牌中线往下淡出（与行动卡同一套渐隐线）。Shift+拖动选文字可加「瘴气符文」框。'}
                  </span>
                  <button onClick={() => unitArtRef.current?.click()}>{lang === 'en' ? 'Import art' : '导入图片'}</button>
                  {unitDraft.art ? (
                    <button
                      onClick={() =>
                        update((record) => {
                          delete (record as UnitRecord).art;
                        })
                      }
                    >
                      {lang === 'en' ? 'Remove art' : '移除插画'}
                    </button>
                  ) : null}
                  <input
                    ref={unitArtRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) importUnitArt(file);
                      e.target.value = '';
                    }}
                  />
                </div>
                <div className="field">
                  <span>{lang === 'en' ? 'Unit effects' : '部队效果'}（1–{MAX_UNIT_EFFECTS}）</span>
                  {unitEffectsForUi.map((effect, index) => (
                    <div key={index} style={{ marginTop: 8 }}>
                      <div className="row" style={{ alignItems: 'flex-end', gap: 6 }}>
                        <span className="hint" style={{ width: 44, paddingBottom: 6 }}>
                          {lang === 'en' ? `#${index + 1}` : `效果 ${index + 1}`}
                        </span>
                        <label className="field" style={{ width: 92, gap: 2 }}>
                          <span className="hint">{lang === 'en' ? 'Magic' : '魔力'}</span>
                          <select
                            value={unitMagicForUi[index] ?? ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              setUnitEffectMagic(index, value ? (value as UnitMagicColor) : null);
                            }}
                          >
                            <option value="">{lang === 'en' ? 'None' : '无'}</option>
                            {UNIT_MAGIC_COLORS.map((color) => (
                              <option key={color} value={color}>
                                {UNIT_MAGIC_LABEL[color][lang]}
                              </option>
                            ))}
                          </select>
                        </label>
                        <label className="field" style={{ flex: 1, minWidth: 0, gap: 2 }}>
                          <span className="hint">{lang === 'en' ? 'Action' : '行动'}</span>
                          <select
                            value={unitActionForUi[index] ?? ''}
                            onChange={(e) => {
                              const value = e.target.value;
                              setUnitEffectAction(index, value ? (value as UnitActionIcon) : null);
                            }}
                          >
                            <option value="">{lang === 'en' ? 'None' : '无'}</option>
                            {UNIT_ACTION_ICONS.map((action) => {
                              const pending = UNIT_ACTION_PENDING.includes(action);
                              return (
                                <option key={action} value={action} disabled={pending}>
                                  {UNIT_ACTION_LABEL[action][lang]}
                                  {pending ? (lang === 'en' ? ' (art pending)' : '（待补图）') : ''}
                                </option>
                              );
                            })}
                          </select>
                        </label>
                        <button
                          className="mini"
                          disabled={unitEffectsForUi.length <= 1}
                          onClick={() => removeUnitEffect(index)}
                          title={lang === 'en' ? 'Remove effect' : '移除此效果'}
                        >
                          ×
                        </button>
                      </div>
                      <textarea
                        ref={(element) => {
                          unitEffectRefs.current[index] = element;
                        }}
                        rows={3}
                        value={effect}
                        onFocus={() => setActiveEffect(index)}
                        onChange={(e) => updateUnitEffect(index, e.target.value)}
                        style={{ width: '100%', marginTop: 4 }}
                      />
                    </div>
                  ))}
                  <div className="row" style={{ marginTop: 6 }}>
                    <button
                      className="mini"
                      disabled={unitEffectsForUi.length >= MAX_UNIT_EFFECTS}
                      onClick={addUnitEffect}
                    >
                      {lang === 'en' ? '+ Add effect' : '+ 添加效果'}
                    </button>
                    <span className="hint">
                      {lang === 'en'
                        ? 'Up to 4 effects; each effect is separated by the author divider.'
                        : '最多 4 条；相邻效果之间自动画作者的效果分割线。'}
                    </span>
                  </div>
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
                  <span className="hint" style={{ flexBasis: '100%' }}>
                    {lang === 'en'
                      ? 'Inline icons: click to insert at the caret; they sit inside the text and wrap with it.'
                      : '行内图标：点击插入到光标处；图标参与断行，会跟着文字一起排。'}
                  </span>
                  {INLINE_ICONS.map((icon) => (
                    <button
                      key={icon.id}
                      className="mini"
                      title={`${icon.zh} {${icon.id}}`}
                      onClick={() => insertInlineIcon(icon.id)}
                      style={{ padding: '2px 6px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
                    >
                      <img src={assetUrl(icon.asset)} alt={icon.zh} style={{ height: 16 }} />
                      {icon.zh}
                    </button>
                  ))}
                </div>
                <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                  <span className="hint" style={{ flexBasis: '100%' }}>
                    {lang === 'en'
                      ? 'Shift+drag across the text in the preview to add a miasma-rune highlight box (stored as a paragraph/character range, so it re-flows with the text).'
                      : 'Shift+在预览图上拖选文字即可添加「瘴气符文」高亮框（按段内字符记录，文字换行会自动拆框）。'}
                  </span>
                  {(unitDraft.highlights ?? []).map((highlight, index) => {
                    const paragraph = unitBodyParagraphs()[highlight.paragraph] ?? '';
                    const excerpt = paragraph.slice(highlight.start, highlight.end);
                    return (
                      <span key={`${highlight.paragraph}-${highlight.start}-${highlight.end}-${index}`} className="chip">
                        {excerpt || `#${index + 1}`}
                        <button
                          className="mini"
                          style={{ marginLeft: 6 }}
                          onClick={() =>
                            update((record) => {
                              const unit = record as UnitRecord;
                              unit.highlights = (unit.highlights ?? []).filter((_, itemIndex) => itemIndex !== index);
                            })
                          }
                        >
                          ×
                        </button>
                      </span>
                    );
                  })}
                </div>
              </>
            )}
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Layout notes' : '排版说明'}</legend>
            <p className="hint">
              {kind === 'spell' && (
                lang === 'en'
                  ? 'Zones: two title plaques, each effect block has its own left timing column (up to 2 each, top-down), two effect windows following the author text layers, number. Dual-color/holy use the author background plates; night uses the code fallback.'
                  : '分区：上下两个标题牌、两段各自最多 2 个时机图标（各自左侧时机列、自上而下）、按作者文字层摆放的两个效果框、编号；双色/神圣使用作者背景板，黑夜为程序占位。'
              )}
              {kind === 'artifact' && (
                lang === 'en'
                  ? 'Zones: author wood-texture plate, up to 5 timings at the top-left, title plaque and one or two effect blocks (both baked into the author panel), number.'
                  : '分区：作者木纹底 + 文本框面板（雕花角 / 标题牌 / 分隔线都已烘焙在面板里）、左上角最多 5 个时机、右下编号；双效果模板有上下两段，单效果模板整段一块。'
              )}
              {kind === 'unit' && (
                lang === 'en'
                  ? 'Zones: artwork, cost circle, rank, vertical banner, defence shield, title plaque, body, number.'
                  : '分区：作者新部队 PSD 的背景 / 牌框 / 费用徽章 / 护甲 / 等级图层，编辑器在上面绘制标题、正文、费用数字与编号。'
              )}
            </p>
            <p className="hint">
              {lang === 'en'
                ? 'Spell cards use the author 822×1122 plates; night spells = shared purple base + per-colour panel (all four colours). Text is clipped to the effect windows and uses an outer glow.'
                : '法术卡用作者 822×1122 背景板；黑夜法术 = 通用紫底 + 四色面板。正文按效果框裁切并带外发光。'}
            </p>
          </fieldset>

          <fieldset>
            <legend>{lang === 'en' ? 'Notes' : '备注'}</legend>
            <label className="field">
              <span>{t('form.notes')}</span>
              <textarea rows={2} value={draft.notes ?? ''} onChange={(e) => update((r) => (r.notes = e.target.value || undefined))} />
            </label>
          </fieldset>
        </div>
      </section>
    </div>
  );
}
