import { useRef, useState } from 'react';
import { putArt } from '../../core/art-db';
import type { ImageAssetStore } from '../../core/assets';
import {
  CARD_LEVELS,
  MAX_UNIT_EFFECTS,
  UNIT_ACTION_ICONS,
  UNIT_ACTION_LABEL,
  UNIT_LEVEL_LABEL,
  UNIT_MAGIC_COLORS,
  UNIT_MAGIC_LABEL,
  UNIT_RECRUIT_LABEL,
  UNIT_RECRUIT_LAYOUT,
  UNIT_RECRUIT_LOCATIONS,
  UNIT_RESISTANCE_LABEL,
  UNIT_RESISTANCE_LAYOUT,
  UNIT_RESISTANCES,
  UNIT_STATUS_LABEL,
  UNIT_STATUS_MARKERS,
  UNIT_TIER_LABEL,
} from '../../core/cards/template';
import type { UnitActionIcon, UnitMagicColor, UnitRecord } from '../../core/cards/types';
import type { TextHighlight } from '../../core/cards/highlight';
import { splitUnitEffectsForUi, unitEffectEntries, updateUnitEffectHighlights } from '../../core/cards/unit-effects';
import type { Lang } from '../i18n';
import { cardArtPrefix } from './art-keys';
import type { UpdateCard } from './model';
import { UnitInlineIconRow } from './text-tools';

/** 只替换 highlights；全部删空时移掉字段，和录入时的可选字段保持一致。 */
function assignUnitHighlights(target: UnitRecord, highlights: TextHighlight[] | undefined): void {
  if (highlights && highlights.length > 0) target.highlights = highlights;
  else delete target.highlights;
}

export default function UnitFields({
  lang,
  unit,
  assetStore,
  update,
  setMessage,
}: {
  lang: Lang;
  unit: UnitRecord;
  assetStore: ImageAssetStore;
  update: UpdateCard;
  setMessage: (message: string) => void;
}) {
  const unitArtRef = useRef<HTMLInputElement>(null);
  const unitEffectRefs = useRef<Array<HTMLTextAreaElement | null>>([]);
  const [activeEffect, setActiveEffect] = useState(0);

  const currentUnitEffects = () => {
    return unit.effects && unit.effects.length > 0
      ? [...unit.effects]
      : splitUnitEffectsForUi(unit.bodyText);
  };
  const currentUnitMagic = () => {
    const effects = currentUnitEffects();
    return effects.map((_, index) => unit.effectMagic?.[index] ?? null);
  };
  const currentUnitActions = () => {
    const effects = currentUnitEffects();
    return effects.map((_, index) => unit.effectActions?.[index] ?? null);
  };
  const setUnitEffects = (
    effects: string[],
    magic: Array<UnitMagicColor | null> = currentUnitMagic(),
    actions: Array<UnitActionIcon | null> = currentUnitActions(),
    adjustHighlights?: (target: UnitRecord) => void,
  ) => {
    const next = effects.slice(0, MAX_UNIT_EFFECTS);
    const nextMagic = next.map((_, index) => magic[index] ?? null);
    const nextActions = next.map((_, index) => actions[index] ?? null);
    update((record) => {
      const target = record as UnitRecord;
      target.effects = next;
      target.effectMagic = nextMagic;
      target.effectActions = nextActions;
      target.bodyText = next.filter((effect) => effect.trim()).join('\n\n');
      adjustHighlights?.(target);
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
    const oldEffects = currentUnitEffects();
    const effects = [...oldEffects];
    const effectIndex = Math.min(activeEffect, effects.length - 1);
    const textarea = unitEffectRefs.current[effectIndex] ?? null;
    const current = effects[effectIndex] ?? '';
    const token = `{${id}}`;
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? start;
    const nextText = current.slice(0, start) + token + current.slice(end);
    effects[effectIndex] = nextText;
    setUnitEffects(effects, currentUnitMagic(), currentUnitActions(), (target) => {
      assignUnitHighlights(
        target,
        updateUnitEffectHighlights(target.highlights, oldEffects, effectIndex, nextText),
      );
    });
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
        const key = `${cardArtPrefix('unit')}${unit.id}:${Date.now()}`;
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

  const updateUnitEffect = (index: number, value: string) => {
    const oldEffects = currentUnitEffects();
    const effects = [...oldEffects];
    effects[index] = value;
    setUnitEffects(effects, currentUnitMagic(), currentUnitActions(), (target) => {
      assignUnitHighlights(
        target,
        updateUnitEffectHighlights(target.highlights, oldEffects, index, value),
      );
    });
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
    const oldEffects = currentUnitEffects();
    const effects = [...oldEffects];
    if (effects.length <= 1) return;
    const magic = currentUnitMagic();
    const actions = currentUnitActions();
    effects.splice(index, 1);
    magic.splice(index, 1);
    actions.splice(index, 1);
    setUnitEffects(effects, magic, actions, (target) => {
      assignUnitHighlights(
        target,
        updateUnitEffectHighlights(target.highlights, oldEffects, index, ''),
      );
    });
    setActiveEffect((current) => Math.max(0, Math.min(current, effects.length - 1)));
  };

  const unitBodyParagraphs = () => unitEffectEntries(unit).map((entry) => entry.text);

  const unitEffectsForUi = currentUnitEffects();
  const unitMagicForUi = currentUnitMagic();
  const unitActionForUi = currentUnitActions();

  return (
    <>
      <div className="row">
        <label className="field">
          <span>{lang === 'en' ? 'Unit kind' : '部队类型'}</span>
          <select
            value={unit.tier}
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
            value={unit.cost}
            onChange={(e) => update((r) => ((r as UnitRecord).cost = Math.max(1, Math.min(99, Number(e.target.value) || 1))))}
          />
        </label>
        <label className="field">
          <span>{lang === 'en' ? 'Level' : '等级'}</span>
          <select
            value={unit.level}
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
            value={unit.armour ?? unit.defence ?? 1}
            onChange={(e) => update((r) => ((r as UnitRecord).armour = Math.max(1, Math.min(29, Number(e.target.value) || 1))))}
          />
        </label>
        <div className="field">
          <span>{lang === 'en' ? 'Special markers (multi)' : '特殊标记（可多选）'}</span>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {UNIT_STATUS_MARKERS.map((marker) => {
              const current =
                unit.statusMarkers ?? (unit.statusMarker ? [unit.statusMarker] : []);
              const selected = current.includes(marker);
              return (
                <label key={marker} className="check">
                  <input
                    type="checkbox"
                    checked={selected}
                    onChange={(event) => {
                      const checked = event.target.checked;
                      update((record) => {
                        const target = record as UnitRecord;
                        const list0 = target.statusMarkers ?? (target.statusMarker ? [target.statusMarker] : []);
                        const next = new Set(list0);
                        if (checked) next.add(marker);
                        else next.delete(marker);
                        // 保持固定顺序（从左到右），旧字段清掉
                        const list = UNIT_STATUS_MARKERS.filter((item) => next.has(item));
                        delete target.statusMarker;
                        if (list.length) target.statusMarkers = list;
                        else delete target.statusMarkers;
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
      <div className="field" style={{ marginTop: 8 }}>
        <label className="check">
          <input
            type="checkbox"
            checked={unit.odysseyUnit === true}
            onChange={(event) => {
              const checked = event.target.checked;
              update((record) => {
                const target = record as UnitRecord;
                if (checked) target.odysseyUnit = true;
                else delete target.odysseyUnit;
              });
            }}
          />
          <span>{lang === 'en' ? 'Odyssey unit' : '奥德赛部队'}</span>
        </label>
        <span className="hint">
          {lang === 'en'
            ? 'When checked, the editor shows the back beside the front. The back currently uses the generic unit card background as a placeholder; detailed content and the dedicated image will follow.'
            : '勾选后，编辑器会把背面和正面并排显示。背面目前先用通用部队卡背景占位；具体内容与专用背面图后续再补。'}
        </span>
      </div>
      <div className="field">
        <span>{lang === 'en' ? 'Resistances (max 3)' : '抗性（最多 3 个）'}</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {UNIT_RESISTANCES.map((id) => {
            const selected = (unit.resistances ?? []).includes(id);
            const full = (unit.resistances ?? []).length >= UNIT_RESISTANCE_LAYOUT.max;
            return (
              <label key={id} className="check">
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={!selected && full}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    update((record) => {
                      const target = record as UnitRecord;
                      const next = new Set(target.resistances ?? []);
                      if (checked) {
                        if (next.size < UNIT_RESISTANCE_LAYOUT.max) next.add(id);
                      } else {
                        next.delete(id);
                      }
                      const list = UNIT_RESISTANCES.filter((item) => next.has(item));
                      if (list.length) target.resistances = [...list];
                      else delete target.resistances;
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
          ? 'Regular units load the silver PSD layers, elite units the gold ones; armour 1–29 uses the enemy-token armour images. Units have 1–4 effects; the author divider separates adjacent effects and text shrinks when needed.'
          : '普通部队载入作者银色 PSD 图层，精英部队载入金色图层；护甲 1–29 使用敌人图标的护甲渲染图。部队效果 1–4 条，自动用作者「效果分割线」隔开；文本过高时自动缩小。'}
      </p>
      <div className="field">
        <span>{lang === 'en' ? 'Recruit locations (max 3)' : '招募地点（最多 3 个）'}</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
          {UNIT_RECRUIT_LOCATIONS.map((id) => {
            const selected = (unit.recruits ?? []).includes(id);
            const full = (unit.recruits ?? []).length >= UNIT_RECRUIT_LAYOUT.max;
            return (
              <label key={id} className="check">
                <input
                  type="checkbox"
                  checked={selected}
                  disabled={!selected && full}
                  onChange={(event) => {
                    const checked = event.target.checked;
                    update((record) => {
                      const target = record as UnitRecord;
                      const next = new Set(target.recruits ?? []);
                      if (checked) {
                        if (next.size < UNIT_RECRUIT_LAYOUT.max) next.add(id);
                      } else {
                        next.delete(id);
                      }
                      const list = UNIT_RECRUIT_LOCATIONS.filter((x) => next.has(x));
                      if (list.length) target.recruits = list;
                      else delete target.recruits;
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
        {unit.art ? (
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
                  {UNIT_ACTION_ICONS.map((action) => (
                    <option key={action} value={action}>
                      {UNIT_ACTION_LABEL[action][lang]}
                    </option>
                  ))}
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
      <UnitInlineIconRow lang={lang} onInsert={insertInlineIcon} />
      <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span className="hint" style={{ flexBasis: '100%' }}>
          {lang === 'en'
            ? 'Shift+drag across the text in the preview to add a miasma-rune highlight box (stored as a paragraph/character range, so it re-flows with the text).'
            : 'Shift+在预览图上拖选文字即可添加「瘴气符文」高亮框（按段内字符记录，文字换行会自动拆框）。'}
        </span>
        {(unit.highlights ?? []).map((highlight, index) => {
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
                    const target = record as UnitRecord;
                    target.highlights = (target.highlights ?? []).filter((_, itemIndex) => itemIndex !== index);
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
  );
}
