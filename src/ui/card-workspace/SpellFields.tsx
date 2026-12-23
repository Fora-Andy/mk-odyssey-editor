import {
  SPELL_CATEGORY_LABEL,
  SPELL_COLORS,
  TIMING_LIMIT,
  spellColorLabel,
} from '../../core/cards/template';
import type { SpellCategory, SpellColorChoice, SpellRecord } from '../../core/cards/types';
import type { Lang } from '../i18n';
import TimingPicker from '../TimingPicker';
import { setCardTextField, type UpdateCard } from './model';
import { CardTextEditorFields, type CardTextToolsApi } from './text-tools';

export default function SpellFields({
  lang,
  spell,
  update,
  textTools,
}: {
  lang: Lang;
  spell: SpellRecord;
  update: UpdateCard;
  textTools: CardTextToolsApi;
}) {
  const colorOptions = SPELL_COLORS[spell.category];
  return (
    <>
      <div className="row">
        <label className="field grow">
          <span>{lang === 'en' ? 'Strong title' : '强力效果标题'}</span>
          <input
            value={spell.powerTitle ?? ''}
            placeholder={spell.title}
            onChange={(e) => update((r) => ((r as SpellRecord).powerTitle = e.target.value || undefined))}
          />
        </label>
      </div>
      <div className="row">
        <label className="field">
          <span>{lang === 'en' ? 'Spell kind' : '法术类型'}</span>
          <select
            value={spell.category}
            onChange={(e) => {
              const category = e.target.value as SpellCategory;
              update((r) => {
                const target = r as SpellRecord;
                target.category = category;
                target.color = SPELL_COLORS[category][0];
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
        {spell.category !== 'holy' ? (
          <label className="field">
            <span>{lang === 'en' ? 'Color' : '颜色'}</span>
            <select
              value={spell.color ?? ''}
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
          value={spell.timings ?? []}
          max={TIMING_LIMIT.spell}
          onChange={(timings) => update((r) => ((r as SpellRecord).timings = timings))}
        />
      </div>
      <div className="field">
        <span>{lang === 'en' ? 'Timings · strong effect (max 2)' : '时机 · 强力效果（最多 2 个）'}</span>
        <TimingPicker
          lang={lang}
          value={spell.powerTimings ?? []}
          max={TIMING_LIMIT.spell}
          onChange={(timings) => update((r) => ((r as SpellRecord).powerTimings = timings))}
        />
      </div>
      <p className="hint">
        {lang === 'en'
          ? 'Basic and strong effects each pick up to 2 timings; they stack top-down at the left of their own effect block.'
          : '基本效果、强力效果各自最多 2 个时机；分别在各自效果区左侧从上到下排列。'}
      </p>
      <CardTextEditorFields
        lang={lang}
        basicLabel={lang === 'en' ? 'Basic effect' : '基本效果'}
        powerLabel={lang === 'en' ? 'Strong effect' : '强力效果'}
        basicText={spell.basicText}
        powerText={spell.powerText}
        highlights={spell.highlights}
        textTools={textTools}
        onChangeBasic={(value) => update((r) => setCardTextField(r, 'basicText', value))}
        onChangePower={(value) => update((r) => setCardTextField(r, 'powerText', value))}
      />
    </>
  );
}
