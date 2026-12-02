import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { downloadText, downloadBlob } from '../core/batch';
import { CARD_BACK_ASSET, backDataUrl, buildFrontBackZip, drawBackCanvas } from '../core/export-pair';
import { canvasToJpegDataUrl } from '../core/export-jpeg';
import { loadWebFonts, setFontLang } from '../core/fonts';
import { renderArtifactCard, renderCardTrim, renderSpellCard, renderUnitCard } from '../core/cards/renderer';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../core/cards/samples';
import {
  CARD_LEVELS,
  LEVEL_BADGE_ASSET,
  PORTRAIT_SIZE,
  PORTRAIT_TRIM,
  SPELL_CATEGORY_LABEL,
  SPELL_BACKGROUND_ASSET,
  SPELL_COLORS,
  SPELL_SIZE,
  SPELL_TRIM,
  TIMING_ASSET,
  TIMING_LIMIT,
  UNIT_LEVEL_LABEL,
  UNIT_TIER_LABEL,
  normalizeSpellTimings,
  spellColorLabel,
} from '../core/cards/template';
import TimingPicker from './TimingPicker';
import type {
  ArtifactRecord,
  CardKind,
  SpellCategory,
  SpellColorChoice,
  SpellRecord,
  TimingIcon,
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
    defence: 1,
    bodyText: '',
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
  const assetStore = useMemo(() => new ImageAssetStore(), []);
  const [assetsReady, setAssetsReady] = useState(false);
  const previewRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setFontLang(lang);
  }, [lang]);

  useEffect(() => {
    let alive = true;
    const timingAssets = Object.values(TIMING_ASSET);
    const assets = kind === 'unit'
      ? [...Object.values(LEVEL_BADGE_ASSET), CARD_BACK_ASSET]
      : kind === 'spell'
        ? [...Object.values(SPELL_BACKGROUND_ASSET), ...timingAssets, CARD_BACK_ASSET]
        : [...timingAssets, CARD_BACK_ASSET];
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

  useEffect(() => {
    if (!previewRef.current) return;
    if (!assetsReady) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rendered = config.render(draft, createCanvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered.canvas, 0, 0);
    setWarnings(rendered.warnings);
  }, [config, draft, kind, assetsReady, lang]);

  const update = (mutate: (record: AnyCard) => void) => {
    setDraft((previous) => {
      const next = clone(previous);
      mutate(next);
      return next;
    });
    setMessage('');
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

  const exportProject = () => {
    downloadText(
      JSON.stringify(records, null, 2),
      `odyssey-${kind}-project.json`,
      'application/json',
    );
  };

  const loadProject = async (file: File) => {
    try {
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
          />
        </div>
        <div className="stage-controls">
          <button onClick={() => exportCard('trim')}>
            {lang === 'en' ? `Export trim ${config.trim.width}×${config.trim.height}` : `导出成品 ${config.trim.width}×${config.trim.height}`}
          </button>
          <button onClick={() => exportCard('bleed')}>
            {lang === 'en' ? `Export bleed ${config.size.width}×${config.size.height}` : `导出出血 ${config.size.width}×${config.size.height}`}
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
                    onChange={(e) => update((r) => ((r as SpellRecord).basicText = e.target.value))}
                  />
                </label>
                <label className="field">
                  <span>{lang === 'en' ? 'Strong effect' : '强力效果'}</span>
                  <textarea
                    rows={4}
                    value={spellDraft.powerText}
                    onChange={(e) => update((r) => ((r as SpellRecord).powerText = e.target.value))}
                  />
                </label>
              </>
            )}

            {kind === 'artifact' && (
              <>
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
                  <textarea rows={4} value={artifactDraft.basicText} onChange={(e) => update((r) => ((r as ArtifactRecord).basicText = e.target.value))} />
                </label>
                <label className="field">
                  <span>{lang === 'en' ? 'Strong effect' : '强化效果'}</span>
                  <textarea rows={4} value={artifactDraft.powerText} onChange={(e) => update((r) => ((r as ArtifactRecord).powerText = e.target.value))} />
                </label>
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
                      min={0}
                      max={20}
                      value={unitDraft.cost}
                      onChange={(e) => update((r) => ((r as UnitRecord).cost = Math.max(0, Math.min(20, Number(e.target.value) || 0))))}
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
                    <span>{lang === 'en' ? 'Defence' : '防御'}</span>
                    <input
                      type="number"
                      min={0}
                      max={20}
                      value={unitDraft.defence}
                      onChange={(e) => update((r) => ((r as UnitRecord).defence = Math.max(0, Math.min(20, Number(e.target.value) || 0))))}
                    />
                  </label>
                </div>
                <p className="hint">
                  {lang === 'en'
                    ? 'Basic units use the silver placeholder frame; advanced units use gold. Blank line separates the two effect paragraphs.'
                    : '基本部队用银色占位框，高级部队用金色占位框；正文空行分隔两段效果。'}
                </p>
                <label className="field">
                  <span>{lang === 'en' ? 'Unit text' : '部队效果'}</span>
                  <textarea rows={6} value={unitDraft.bodyText} onChange={(e) => update((r) => ((r as UnitRecord).bodyText = e.target.value))} />
                </label>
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
                  ? 'Zones: artwork placeholder (top), up to 5 timings at the top-left, title plaque, two effect blocks, number.'
                  : '分区：顶部插画占位、左上角最多 5 个时机、标题牌、上下两段效果、右下编号。'
              )}
              {kind === 'unit' && (
                lang === 'en'
                  ? 'Zones: artwork, cost circle, rank, vertical banner, defence shield, title plaque, body, number.'
                  : '分区：插画、费用圆、等级、左竖幅、右盾防御、标题牌、正文、右下编号。'
              )}
            </p>
            <p className="hint">
              {lang === 'en'
                ? 'Spell cards now use the author 822×1122 background plates (dual-color/holy); text is clipped to the effect windows and uses an outer glow. Night spells still use the code-drawn fallback.'
                : '法术卡已改用作者 822×1122 背景板（双色/神圣）；正文按效果框裁切并带外发光；黑夜法术暂时使用程序绘制底。'}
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
