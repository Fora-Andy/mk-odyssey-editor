import { assetUrl } from '../../core/assets';
import {
  ACTION_BADGE_ASSET,
  ACTION_BADGE_KIND_LABEL,
  ACTION_CHARACTERS,
  ACTION_CHARACTER_LABEL,
  ACTION_HEROES,
  ACTION_HERO_LABEL,
  ACTION_LEVELS,
  ACTION_LEVEL_LABEL,
} from '../../core/action/template';
import type { ActionBadge, ActionRecord } from '../../core/action/types';
import type { Lang } from '../i18n';

interface Props {
  lang: Lang;
  badge: ActionBadge;
  update: (mutate: (r: ActionRecord) => void) => void;
}

/** 基础行动的右上角标选择（无 / 角色 / 等级）。 */
export default function ActionBadgeFieldset({ lang, badge, update }: Props) {
  return (
    <fieldset>
      <legend>{lang === 'en' ? 'Top-right badge' : '右上角标'}</legend>
      <div className="row">
        <label className="field">
          <span>{lang === 'en' ? 'Badge type' : '大类'}</span>
          <select
            value={badge.kind}
            onChange={(e) => {
              const kind = e.target.value as ActionBadge['kind'];
              update((r) => {
                r.badge = kind === 'none'
                  ? { kind: 'none' }
                  : kind === 'character'
                    ? { kind: 'character', character: 'arythea' }
                    : { kind: 'level', level: 2 };
              });
            }}
          >
            <option value="none">{ACTION_BADGE_KIND_LABEL.none[lang]}</option>
            <option value="character">{ACTION_BADGE_KIND_LABEL.character[lang]}</option>
            <option value="level">{ACTION_BADGE_KIND_LABEL.level[lang]}</option>
          </select>
        </label>
        <span className="hint" style={{ alignSelf: 'center' }}>
          {lang === 'en'
            ? 'None = no badge; Character = hero shield or your own AAA–DDD shield; Level = shared 2–5.'
            : '无＝不显示角标；角色＝英雄盾徽或自定角色 AAA–DDD；等级＝2–5级共用卡。'}
        </span>
      </div>
      {badge.kind === 'none' && (
        <p className="hint">
          {lang === 'en'
            ? 'No badge will be drawn in the top-right corner.'
            : '右上角不绘制任何角标。'}
        </p>
      )}
      {badge.kind === 'character' && (
        <>
          <div className="badge-choices hero-badge-choices">
            {ACTION_HEROES.map((hero) => (
              <button
                type="button"
                key={hero}
                className={`badge-choice ${badge.character === hero ? 'on' : ''}`}
                onClick={() => update((r) => { r.badge = { kind: 'character', character: hero }; })}
              >
                <img src={assetUrl(ACTION_BADGE_ASSET.character[hero])} alt={ACTION_HERO_LABEL[hero][lang]} />
                <span>{ACTION_HERO_LABEL[hero][lang]}</span>
              </button>
            ))}
          </div>
          <div className="field" style={{ marginTop: 10 }}>
            <span>{lang === 'en' ? 'Custom characters' : '自定角色'}</span>
          </div>
          <div className="badge-choices">
            {ACTION_CHARACTERS.map((character) => (
              <button
                type="button"
                key={character}
                className={`badge-choice ${badge.character === character ? 'on' : ''}`}
                title={lang === 'en' ? ACTION_CHARACTER_LABEL[character].hintEn : ACTION_CHARACTER_LABEL[character].hint}
                onClick={() => update((r) => { r.badge = { kind: 'character', character }; })}
              >
                <img
                  src={assetUrl(ACTION_BADGE_ASSET.character[character])}
                  alt={ACTION_CHARACTER_LABEL[character][lang]}
                />
                <span>{ACTION_CHARACTER_LABEL[character][lang]}</span>
              </button>
            ))}
          </div>
          <p className="hint">
            {lang === 'en'
              ? 'Custom characters AAA–DDD are your own placeholder shields (AAA red/axe, BBB white/eagle, CCC blue/snake, DDD green/tree).'
              : '自定角色 AAA–DDD 是作者自用的占位盾徽（AAA 红／巨斧、BBB 白鹰／弓箭、CCC 蓝蛇／水波、DDD 绿树）。'}
          </p>
        </>
      )}
      {badge.kind === 'level' && (
        <div className="badge-choices">
          {ACTION_LEVELS.map((level) => (
            <button
              type="button"
              key={level}
              className={`badge-choice ${badge.level === level ? 'on' : ''}`}
              onClick={() => update((r) => { r.badge = { kind: 'level', level }; })}
            >
              <img src={assetUrl(ACTION_BADGE_ASSET.level[level])} alt={`Lv.${level}`} />
              <span>{ACTION_LEVEL_LABEL[level][lang]}</span>
            </button>
          ))}
        </div>
      )}
      <p className="hint">
        {lang === 'en'
          ? 'None, character and level are mutually exclusive; character = the eight official hero shields plus your own AAA–DDD.'
          : '无、角色、等级三者互斥；角色＝官方 8 位英雄盾徽 + 自定角色 AAA–DDD。'}
      </p>
    </fieldset>
  );
}
