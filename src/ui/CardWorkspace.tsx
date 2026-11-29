import { useEffect, useMemo, useRef, useState } from 'react';
import { ImageAssetStore } from '../core/assets';
import { downloadText } from '../core/batch';
import { withPngDpiDataUrl } from '../core/png-dpi';
import { renderArtifactCard, renderCardTrim, renderSpellCard, renderUnitCard } from '../core/cards/renderer';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../core/cards/samples';
import {
  CARD_LEVELS,
  LEVEL_BADGE_ASSET,
  PORTRAIT_SIZE,
  PORTRAIT_TRIM,
  SPELL_CATEGORY_LABEL,
  SPELL_COLORS,
  SPELL_SIZE,
  SPELL_TRIM,
  TIMING_LABEL,
  UNIT_LEVEL_LABEL,
  UNIT_TIER_LABEL,
  spellColorLabel,
} from '../core/cards/template';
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
  if (kind !== 'unit') return record;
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
      timing: 'combat',
      bodyText: '',
    };
  }
  if (kind === 'artifact') {
    return {
      schemaVersion: 1,
      id: `artifact-${Date.now()}`,
      number: `R${String(index).padStart(2, '0')}`,
      title: lang === 'en' ? 'New artifact' : '新神器',
      hand: true,
      combat: false,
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
  const levelStore = useMemo(() => new ImageAssetStore(), []);
  const [levelReady, setLevelReady] = useState(kind !== 'unit');
  const previewRef = useRef<HTMLCanvasElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    if (kind !== 'unit') {
      setLevelReady(true);
      return () => {
        alive = false;
      };
    }
    setLevelReady(false);
    void levelStore.load(Object.values(LEVEL_BADGE_ASSET)).then(() => {
      if (alive) setLevelReady(true);
    });
    return () => {
      alive = false;
    };
  }, [kind, levelStore]);

  const config = useMemo(() => {
    if (kind === 'spell') {
      return {
        label: LABEL.spell,
        size: SPELL_SIZE,
        trim: SPELL_TRIM,
        render: (r: AnyCard, c: (w: number, h: number) => any) => renderSpellCard(r as SpellRecord, c),
      };
    }
    if (kind === 'artifact') {
      return {
        label: LABEL.artifact,
        size: PORTRAIT_SIZE,
        trim: PORTRAIT_TRIM,
        render: (r: AnyCard, c: (w: number, h: number) => any) => renderArtifactCard(r as ArtifactRecord, c),
      };
    }
    return {
      label: LABEL.unit,
      size: PORTRAIT_SIZE,
      trim: PORTRAIT_TRIM,
      render: (r: AnyCard, c: (w: number, h: number) => any) => renderUnitCard(r as UnitRecord, c, levelStore),
    };
  }, [kind, levelStore]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE[kind], JSON.stringify(records));
    } catch {
      /* ignore quota */
    }
  }, [kind, records]);

  useEffect(() => {
    if (!previewRef.current) return;
    if (kind === 'unit' && !levelReady) return;
    const canvas = previewRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const rendered = config.render(draft, createCanvas);
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(rendered.canvas, 0, 0);
    setWarnings(rendered.warnings);
  }, [config, draft, kind, levelReady]);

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

  const exportCard = (mode: 'trim' | 'bleed') => {
    if (mode === 'trim') {
      const result = renderCardTrim(kind, draft, createCanvas, levelStore);
      const link = document.createElement('a');
      link.href = result.dataUrl;
      link.download = `${draft.number}_${draft.title}_${mode}_${result.size}.png`;
      link.click();
      setMessage(lang === 'en' ? `Exported ${mode} (${result.size}px)` : `已导出成品（${result.size}px）`);
      return;
    }
    const result = config.render(draft, createCanvas);
    const link = document.createElement('a');
    link.href = withPngDpiDataUrl(result.canvas.toDataURL('image/png'));
    link.download = `${draft.number}_${draft.title}_bleed_${config.size.width}.png`;
    link.click();
    setMessage(lang === 'en' ? `Exported bleed (${config.size.width}px)` : `已导出出血（${config.size.width}px）`);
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
        ? 'Landscape 1050×750. Left rail = timing + color medallion(s); title; parchment body; number.'
        : '横版 1050×750。左栏＝时机图标＋颜色徽章；顶部标题牌；羊皮纸正文；右下编号。';
    }
    if (kind === 'artifact') {
      return lang === 'en'
        ? 'Portrait 822×1122. Top = artwork placeholder; title; two effect blocks; top-left hand/swords icons.'
        : '竖版 822×1122。上＝插画占位；标题牌；两段效果；左上＝手/剑使用图标；右下编号。';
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
            ? 'Prototype: all frames, art windows and medallions are drawn in code. No real assets are loaded.'
            : '验收原型：牌框、插画窗口、颜色徽章全部由程序绘制，不加载实际素材。'}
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
            {config.size.width} × {config.size.height} · {lang === 'en' ? 'trim' : '成品'} {config.trim.width} × {config.trim.height}
          </span>
        </div>
        <div className="canvas-wrap">
          <canvas
            ref={previewRef}
            width={config.size.width}
            height={config.size.height}
            className={`preview ${kind === 'spell' ? 'landscape' : ''}`}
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
            </div>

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
                  <label className="field">
                    <span>{lang === 'en' ? 'Timing' : '时机'}</span>
                    <select
                      value={spellDraft.timing}
                      onChange={(e) => update((r) => ((r as SpellRecord).timing = e.target.value as TimingIcon))}
                    >
                      {(Object.keys(TIMING_LABEL) as TimingIcon[]).map((timing) => (
                        <option key={timing} value={timing}>
                          {TIMING_LABEL[timing][lang]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <p className="hint">
                  {lang === 'en'
                    ? 'Night spells allow red/green/blue/white. Dual-color spells allow red-white, red-green, blue-white, blue-green. Holy spells have no color.'
                    : '黑夜法术只允许红/绿/蓝/白；双色法术只允许红白、红绿、蓝白、蓝绿；神圣法术不允许选择颜色。'}
                </p>
                <label className="field">
                  <span>{lang === 'en' ? 'Spell text' : '法术效果'}</span>
                  <textarea rows={6} value={spellDraft.bodyText} onChange={(e) => update((r) => ((r as SpellRecord).bodyText = e.target.value))} />
                </label>
              </>
            )}

            {kind === 'artifact' && (
              <>
                <div className="row">
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={artifactDraft.hand}
                      onChange={(e) => update((r) => ((r as ArtifactRecord).hand = e.target.checked))}
                    />
                    {lang === 'en' ? 'Hand icon' : '手牌图标'}
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={artifactDraft.combat}
                      onChange={(e) => update((r) => ((r as ArtifactRecord).combat = e.target.checked))}
                    />
                    {lang === 'en' ? 'Combat icon' : '战斗图标'}
                  </label>
                </div>
                <label className="field">
                  <span>{lang === 'en' ? 'Basic effect' : '基础效果'}</span>
                  <textarea rows={4} value={artifactDraft.basicText} onChange={(e) => update((r) => ((r as ArtifactRecord).basicText = e.target.value))} />
                </label>
                <label className="field">
                  <span>{lang === 'en' ? 'Powerful effect' : '强化效果'}</span>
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
                  ? 'Zones: timing badge (top-left), title plaque, color medallion(s) on the left rail, body parchment, category pill, number.'
                  : '分区：左上时机徽章、标题牌、左栏颜色徽章（双色两枚/神圣金色）、羊皮纸正文、类别胶囊、右下编号。'
              )}
              {kind === 'artifact' && (
                lang === 'en'
                  ? 'Zones: artwork placeholder (top), title plaque, two effect blocks, hand/swords badges, number.'
                  : '分区：顶部插画占位、标题牌、上下两段效果、手/剑使用图标、右下编号。'
              )}
              {kind === 'unit' && (
                lang === 'en'
                  ? 'Zones: artwork, cost circle, rank, vertical banner, defence shield, title plaque, body, number.'
                  : '分区：插画、费用圆、等级、左竖幅、右盾防御、标题牌、正文、右下编号。'
              )}
            </p>
            <p className="hint">
              {lang === 'en'
                ? 'Current frames are code-drawn placeholders; no external art is loaded so layout can be reviewed before asset production.'
                : '当前牌框为程序绘制占位；不加载外部素材，便于在素材制作前先确认排版。'}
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
