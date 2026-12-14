import { ICONS, SECT_IDS } from '../core/icons';
import { formatReputation, normalizeReputation, REPUTATION_VALUES } from '../core/reputation';
import { normalizeResistances } from '../core/resistance';
import type { EnemyRecord, AttackElement, SummonAttackType, SummonColor } from '../core/types';
import { COLOR_LABEL, ELEMENT_LABEL, SUMMON_ATTACK_TYPE_LABEL, iconLabel, type Lang } from './i18n';
import {
  ATTACK_ABILITY_LIMIT,
  ATTACK_ABILITY_OPTIONS,
  attackAbilityLimitReached,
} from './attack-ability-limit';
import {
  defenceRightLimit,
  defenceSelectionCounts,
  LEFT_DEFENCE_ABILITIES,
  RIGHT_DEFENCE_ABILITIES,
} from '../types/enemy/defence-layout';

const ATTACK_ABILITIES = ATTACK_ABILITY_OPTIONS;

const RESISTANCES = ['ice', 'fire', 'physical'];
const ELEMENTS: AttackElement[] = ['physical', 'ice', 'fire', 'poison', 'mental', 'coldfire', 'summon', 'vokar'];
const SUMMON_ATTACK_TYPES: SummonAttackType[] = ['contraption', 'green', 'brown', 'purple', 'gray', 'red', 'white'];
const COLORS = ['green', 'brown', 'purple', 'gray', 'red', 'wreckage'] as const;
const SECTS = SECT_IDS;
/** 召唤板块只有 6 种固定标记，不允许自由填数字 */
const SUMMON_TOKENS = [
  { value: 'green:0', label: '绿 0', en: 'Green 0' },
  { value: 'green:1', label: '绿 1', en: 'Green 1' },
  { value: 'brown:0', label: '棕 0', en: 'Brown 0' },
  { value: 'brown:1', label: '棕 1', en: 'Brown 1' },
  { value: 'blue:0', label: '蓝 0', en: 'Blue 0' },
  { value: 'blue:1', label: '蓝 1', en: 'Blue 1' },
];

interface Props {
  record: EnemyRecord;
  lang: Lang;
  t: (key: string) => string;
  update: (mutate: (r: EnemyRecord) => void) => void;
  onArtFile: (file: File) => void;
}

function Num({
  label,
  value,
  onChange,
  min,
  max,
  step,
  disabled,
  title,
}: {
  label: string;
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  title?: string;
}) {
  return (
    <label className="field" title={title}>
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={value ?? ''}
        disabled={disabled}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') return onChange(undefined);
          const n = Number(raw);
          onChange(Number.isFinite(n) ? n : undefined);
        }}
      />
    </label>
  );
}

function Chips({
  ids,
  selected,
  lang,
  onToggle,
  limitReached = false,
  limitTitle,
  iconIdOf,
}: {
  ids: readonly string[];
  selected: string[];
  lang: Lang;
  onToggle: (id: string) => void;
  limitReached?: boolean;
  limitTitle?: string;
  /** 记录字段值与图标 id 不同名时（如抗性 ice → resist.ice）做映射。 */
  iconIdOf?: (id: string) => string;
}) {
  return (
    <div className="chips">
      {ids.map((id) => {
        const icon = ICONS[iconIdOf ? iconIdOf(id) : id];
        if (!icon) return null;
        const active = selected.includes(id);
        const disabled = !active && limitReached;
        const label = iconLabel(icon, lang);
        return (
          <button
            key={id}
            type="button"
            className={`chip ${active ? 'on' : ''}`}
            disabled={disabled}
            onClick={() => onToggle(id)}
            title={
              disabled
                ? (limitTitle ??
                  (lang === 'en' ? `${label} (this side’s triangle slots are full)` : `${label}（本侧三角槽位已满）`))
                : label
            }
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

export default function EnemyForm({ record, lang, t, update, onArtFile }: Props) {
  // 结构变化时丢弃对应位置覆盖，否则旧卡覆盖会掩盖自适应布局
  const dropOverrides = (r: EnemyRecord, pattern: RegExp) => {
    if (r.overrides) r.overrides = r.overrides.filter((o) => !pattern.test(o.key));
  };
  const defenceCounts = defenceSelectionCounts(record.defence);
  const rightDefenceLimit = defenceRightLimit(record.armour.variant);
  const isWreckage = record.color === 'wreckage';
  const attackLimitReached = attackAbilityLimitReached(record);
  const reputationValue = normalizeReputation(record.rewards.reputation);
  const rightRewardCount = [
    reputationValue != null,
    !!record.rewards.sect,
    !!record.rewards.spiderWebs,
  ].filter(Boolean).length;
  return (
    <div className="form">
      <fieldset>
        <legend>{t('form.identity')}</legend>
        <div className="row">
          <label className="field">
            <span>{t('form.number')}</span>
            <input
              value={record.number}
              onChange={(e) => update((r) => (r.number = e.target.value))}
            />
          </label>
          <label className="field grow">
            <span>{t('form.name')}</span>
            <input value={record.name} onChange={(e) => update((r) => (r.name = e.target.value))} />
          </label>
        </div>
        <div className="row">
          <label className="field">
            <span>{t('form.color')}</span>
            <select
              value={record.color}
              onChange={(e) =>
                update((r) => {
                  r.color = e.target.value as EnemyRecord['color'];
                  // 只有红/棕/绿可以带蜘蛛网，其它颜色切过去就清掉
                  if (!['red', 'brown', 'green'].includes(r.color)) delete r.rewards.spiderWebs;
                  // 残骸名望只有 1 / 0 / -1
                  if (r.color === 'wreckage' && ![1, 0, -1].includes(r.rewards.renown ?? 0)) {
                    r.rewards.renown = 0;
                  }
                })
              }
            >
              {COLORS.map((c) => (
                <option key={c} value={c}>
                  {COLOR_LABEL[c][lang]}
                </option>
              ))}
            </select>
          </label>
          <Num
            label={t('form.quantity')}
            value={record.quantity}
            min={0}
            onChange={(v) => update((r) => (r.quantity = v))}
          />
        </div>
      </fieldset>

      <fieldset>
        <legend>{t('form.combat')}</legend>
        {!isWreckage && (
        <div className="row">
          <Num
            label={t('form.armour')}
            value={record.armour.value}
            min={0}
            onChange={(v) => update((r) => (r.armour.value = v ?? 0))}
          />
          <label className="field">
            <span>{t('form.armourVariant')}</span>
            <select
              value={record.armour.variant}
              onChange={(e) => {
                const variant = e.target.value as EnemyRecord['armour']['variant'];
                update((r) => {
                  r.armour.variant = variant;
                  if (variant === 'none') r.armour.second = undefined;
                  // 遁逸会同时改变主／副护甲和左右防御簇，旧坐标不能继续压住自动布局。
                  dropOverrides(r, /^(armour|def\.|fakeCity\.|resist\.)/);
                });
              }}
            >
              <option value="none">{lang === 'en' ? 'Single' : '单甲'}</option>
              <option value="escape">{lang === 'en' ? 'Escape' : '遁逸'}</option>
              <option value="weakness">{lang === 'en' ? 'Weakness' : '弱点'}</option>
            </select>
          </label>
          {record.armour.variant !== 'none' && (
            <Num
              label={t('form.armourSecond')}
              value={record.armour.second}
              min={0}
              onChange={(v) => update((r) => (r.armour.second = v))}
            />
          )}
        </div>
        )}

        <div className="subhead">{t('form.attacks')}</div>
        {record.attacks.map((attack, i) => (
          <div className="row" key={i}>
            <label className="field">
              <span>{t('form.element')}</span>
              <select
                value={attack.element}
                onChange={(e) =>
                  update((r) => {
                    const next = e.target.value as AttackElement;
                    const current = r.attacks[i];
                    current.element = next;
                    if (next === 'summon') {
                      current.value = 0;
                      current.summonType = current.summonType ?? 'contraption';
                    } else if (next === 'vokar') {
                      // 沃卡里攻击没有数值，也不挂任何附加内容
                      delete current.value;
                      delete current.summonType;
                      delete current.modifier;
                      current.abilities = [];
                    } else {
                      delete current.summonType;
                      if (current.value == null || current.value === 0) current.value = 1;
                    }
                    delete current.summonColor;
                    delete current.summonKind;
                    dropOverrides(r, /^attack\./);
                  })
                }
              >
                {ELEMENTS.map((el) => (
                  <option key={el} value={el}>
                    {ELEMENT_LABEL[el][lang]}
                  </option>
                ))}
              </select>
            </label>
            {attack.element === 'summon' ? (
              <label className="field">
                <span>{lang === 'en' ? 'Type' : '类型'}</span>
                <select
                  value={attack.summonType ?? 'contraption'}
                  onChange={(e) =>
                    update((r) => {
                      r.attacks[i].summonType = e.target.value as SummonAttackType;
                      dropOverrides(r, /^attack\./);
                    })
                  }
                >
                  {SUMMON_ATTACK_TYPES.map((type) => (
                    <option key={type} value={type}>{SUMMON_ATTACK_TYPE_LABEL[type][lang]}</option>
                  ))}
                </select>
              </label>
            ) : attack.element === 'vokar' ? (
              <div className="hint" style={{ flex: 1 }}>
                {lang === 'en'
                  ? 'Vokar attack: no value and no secondary options.'
                  : '沃卡里攻击：无数值、无二级选项（攻击能力由骰子决定）。'}
              </div>
            ) : (
              <Num
                label={t('form.value')}
                value={attack.value}
                min={0}
                onChange={(v) => update((r) => (r.attacks[i].value = v ?? 0))}
              />
            )}
            <button
              type="button"
              className="mini danger"
              onClick={() =>
                update((r) => {
                  r.attacks.splice(i, 1);
                  dropOverrides(r, /^attack\./);
                  dropOverrides(r, /^attackAbility\./);
                })
              }
            >
              {t('form.remove')}
            </button>
          </div>
        ))}
        <button
          type="button"
          className="mini"
          disabled={record.attacks.length >= 3}
          onClick={() =>
            update((r) => {
              if (r.attacks.length >= 3) return;
              r.attacks.push({ element: 'physical', value: 1, abilities: [] });
              dropOverrides(r, /^attack\./);
              dropOverrides(r, /^attackAbility\./);
            })
          }
        >
          + {t('form.addAttack')}
        </button>
        {record.attacks.length >= 3 && (
          <div className="hint">{lang === 'en' ? 'At most 3 attack segments' : '攻击最多 3 段'}</div>
        )}

        <div className="subhead">{t('form.abilities')}</div>
        <Chips
          ids={ATTACK_ABILITIES}
          selected={[
            ...record.attackAbilities,
            ...record.defence.abilities.filter((id) => id === 'def.barrier'),
          ]}
          lang={lang}
          limitReached={attackLimitReached}
          limitTitle={lang === 'en' ? 'Attack abilities: up to 3' : '攻击能力最多 3 项'}
          onToggle={(id) =>
            update((r) => {
              if (id === 'def.barrier') {
                const active = r.attackAbilities.includes(id) || r.defence.abilities.includes(id);
                if (!active && attackLimitReached) return;
                r.attackAbilities = r.attackAbilities.filter((x) => x !== id);
                r.defence.abilities = r.defence.abilities.filter((x) => x !== id);
                if (!active) r.attackAbilities.push(id);
                dropOverrides(r, /^def\./);
              } else {
                if (!r.attackAbilities.includes(id) && attackLimitReached) return;
                r.attackAbilities = toggle(r.attackAbilities, id);
              }
              dropOverrides(r, /^attackAbility\./);
            })
          }
        />
        {attackLimitReached && (
          <div className="hint">
            {lang === 'en' ? `Attack abilities: up to ${ATTACK_ABILITY_LIMIT}` : `攻击能力最多 ${ATTACK_ABILITY_LIMIT} 项`}
          </div>
        )}
      </fieldset>

      {isWreckage && (
        <fieldset>
          <legend>{lang === 'en' ? 'Top attacks (wreckage)' : '上方攻击（残骸）'}</legend>
          <div className="subhead">{lang === 'en' ? 'Top attack power' : '上方攻击力'}</div>
          {(record.topAttacks ?? []).map((attack, i) => (
            <div className="row" key={i}>
              <label className="field">
                <span>{t('form.element')}</span>
                <select
                  value={attack.element}
                  onChange={(e) => update((r) => {
                    const element = e.target.value as AttackElement;
                    const list = [...(r.topAttacks ?? [])];
                    list[i] = { ...list[i], element, value: element === 'summon' ? 0 : list[i].value ?? 1 };
                    r.topAttacks = list;
                  })}
                >
                  {ELEMENTS.map((el) => (
                    <option key={el} value={el}>{ELEMENT_LABEL[el][lang]}</option>
                  ))}
                </select>
              </label>
              <Num
                label={lang === 'en' ? 'Value' : '数值'}
                value={attack.value}
                min={0}
                onChange={(v) => update((r) => {
                  const list = [...(r.topAttacks ?? [])];
                  list[i] = { ...list[i], value: v ?? 0 };
                  r.topAttacks = list;
                })}
              />
              <button onClick={() => update((r) => { r.topAttacks = (r.topAttacks ?? []).filter((_, j) => j !== i); })}>
                {lang === 'en' ? 'Remove' : '移除'}
              </button>
            </div>
          ))}
          <button onClick={() => update((r) => { if ((r.topAttacks ?? []).length >= 2) return; r.topAttacks = [...(r.topAttacks ?? []), { element: 'physical', value: 1, abilities: [] }]; })} disabled={(record.topAttacks ?? []).length >= 2}>
            {lang === 'en' ? '+ Add top attack' : '+ 添加上方攻击'}
          </button>
          <div className="subhead">{lang === 'en' ? 'Top attack abilities' : '上方攻击能力'}</div>
          <div className="row" style={{ flexWrap: 'wrap' }}>
            {ATTACK_ABILITIES.map((id) => {
              const checked = (record.topAbilities ?? []).includes(id);
              const disabled = !checked && (record.topAbilities ?? []).length >= ATTACK_ABILITY_LIMIT;
              return (
                <label key={id} className="check">
                  <input
                    type="checkbox"
                    checked={checked}
                    disabled={disabled}
                    onChange={(e) => update((r) => {
                      const list = new Set(r.topAbilities ?? []);
                      if (e.target.checked) {
                        if (list.size >= ATTACK_ABILITY_LIMIT) return;
                        list.add(id);
                      } else list.delete(id);
                      r.topAbilities = [...list];
                    })}
                  />
                  {iconLabel(ICONS[id], lang)}
                </label>
              );
            })}
          </div>
          {(record.topAbilities ?? []).length >= ATTACK_ABILITY_LIMIT && (
            <div className="hint">
              {lang === 'en' ? `Top attack abilities: up to ${ATTACK_ABILITY_LIMIT}` : `上方攻击能力最多 ${ATTACK_ABILITY_LIMIT} 项`}
            </div>
          )}
        </fieldset>
      )}

      {!isWreckage && (
      <fieldset>
        <legend>{t('form.defence')}</legend>
        <div className="row">
          <Num
            label={t('form.guard')}
            value={record.defence.guard}
            min={-9}
            max={9}
            disabled={(record.defence.guard == null || record.defence.guard === 0) && defenceCounts.right >= rightDefenceLimit}
            title={t('form.defenceLimit')}
            onChange={(v) => update((r) => {
              const next = v === 0 ? undefined : v;
              const hasGuard = r.defence.guard != null && r.defence.guard !== 0;
              if (next != null && !hasGuard && defenceSelectionCounts(r.defence).right >= rightDefenceLimit) return;
              if (next == null) delete r.defence.guard;
              else r.defence.guard = next;
              // 守卫与抗性共享右簇，增删都要重排；清空也不得留下幽灵图标。
              dropOverrides(r, /^(def\.|resist\.)/);
            })}
          />
          <label className="check">
            <input
              type="checkbox"
              checked={record.defence.cityDefence != null}
              disabled={
                !!record.defence.fakeCityDefence ||
                (record.defence.cityDefence == null && defenceCounts.left >= 3)
              }
              onChange={(e) => update((r) => {
                if (e.target.checked) {
                  r.defence.cityDefence = 1;
                  delete r.defence.fakeCityDefence;
                } else delete r.defence.cityDefence;
                dropOverrides(r, /^(def\.|fakeCity\.)/);
              })}
            />
            {t('form.city')}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={!!record.defence.fakeCityDefence}
              disabled={
                record.defence.cityDefence != null ||
                (!record.defence.fakeCityDefence && defenceCounts.left >= 3)
              }
              onChange={(e) => update((r) => {
                if (e.target.checked) {
                  r.defence.fakeCityDefence = true;
                  delete r.defence.cityDefence;
                } else delete r.defence.fakeCityDefence;
                dropOverrides(r, /^(def\.|fakeCity\.)/);
              })}
            />
            {t('form.fakeCity')}
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={record.defence.abilities.includes('def.ignite')}
              onChange={(e) =>
                update((r) => {
                  const set = new Set(r.defence.abilities);
                  if (e.target.checked) set.add('def.ignite');
                  else set.delete('def.ignite');
                  r.defence.abilities = [...set];
                })
              }
            />
            {t('form.ignite')}
          </label>
        </div>
        <div className="subhead">{t('form.resistances')}{lang === 'en' ? ' (right ' : '（右侧 '}{defenceCounts.right}/{rightDefenceLimit}{lang === 'en' ? ')' : '）'}</div>
        <Chips
          ids={RESISTANCES}
          selected={normalizeResistances(record.defence.resistances)}
          lang={lang}
          iconIdOf={(id) => `resist.${id}`}
          limitReached={defenceCounts.right >= rightDefenceLimit}
          onToggle={(id) =>
            update((r) => {
              if (!normalizeResistances(r.defence.resistances).includes(id)
                && defenceSelectionCounts(r.defence).right >= rightDefenceLimit) return;
              r.defence.resistances = normalizeResistances(
                toggle(normalizeResistances(r.defence.resistances), id),
              );
              dropOverrides(r, /^(def\.|resist\.)/);
            })
          }
        />
        <div className="subhead">{t('form.leftDefence')}{lang === 'en' ? ' (' : '（'}{defenceCounts.left}/3{lang === 'en' ? ')' : '）'}</div>
        <Chips
          ids={LEFT_DEFENCE_ABILITIES}
          selected={[
            ...record.defence.abilities,
            ...record.attackAbilities.filter((id) => id === 'def.nightChild'),
          ]}
          lang={lang}
          limitReached={defenceCounts.left >= 3}
          onToggle={(id) =>
            update((r) => {
              const active = r.defence.abilities.includes(id) || r.attackAbilities.includes(id);
              if (!active && defenceSelectionCounts(r.defence).left >= 3) return;
              r.defence.abilities = r.defence.abilities.filter((x) => x !== id);
              r.attackAbilities = r.attackAbilities.filter((x) => x !== id);
              if (!active) r.defence.abilities.push(id);
              dropOverrides(r, /^def\./);
              dropOverrides(r, /^attackAbility\./);
            })
          }
        />
        <div className="subhead">{t('form.rightDefence')}{lang === 'en' ? ' (' : '（'}{defenceCounts.right}/{rightDefenceLimit}{lang === 'en' ? ')' : '）'}</div>
        <Chips
          ids={RIGHT_DEFENCE_ABILITIES}
          selected={record.defence.abilities}
          lang={lang}
          limitReached={defenceCounts.right >= rightDefenceLimit}
          onToggle={(id) =>
            update((r) => {
              if (!r.defence.abilities.includes(id) && defenceSelectionCounts(r.defence).right >= rightDefenceLimit) return;
              r.defence.abilities = toggle(r.defence.abilities, id);
              dropOverrides(r, /^(def\.|resist\.)/);
            })
          }
        />
        <div className="hint">{t('form.defenceLimit')}</div>
      </fieldset>
      )}

      <fieldset>
        <legend>{t('form.rewards')}</legend>
        <div className="row">
          {isWreckage ? (
            <label className="field">
              <span>{t('form.renown')}</span>
              <select
                value={String(record.rewards.renown ?? 0)}
                onChange={(e) =>
                  update((r) => {
                    r.rewards.renown = Number(e.target.value);
                    dropOverrides(r, /^renown$/);
                  })
                }
              >
                <option value="1">1</option>
                <option value="0">0</option>
                <option value="-1">-1</option>
              </select>
            </label>
          ) : (
            <Num
              label={t('form.renown')}
              value={record.rewards.renown}
              min={1}
              onChange={(v) =>
                update((r) => {
                  r.rewards.renown = v == null || v < 1 ? 1 : v;
                  dropOverrides(r, /^renown$/);
                })
              }
            />
          )}
          <label className="field" title={t('form.rewardLimit')}>
            <span>{t('form.reputation')}</span>
            <select
              value={reputationValue ?? ''}
              disabled={reputationValue == null && rightRewardCount >= 2}
              onChange={(e) => {
                const next = e.target.value === '' ? undefined : (Number(e.target.value) as 1 | 2 | 3 | -1 | -2 | -3);
                update((r) => {
                  if (next == null) delete r.rewards.reputation;
                  else r.rewards.reputation = next;
                  dropOverrides(r, /^(reputation|sect|web)$/);
                });
              }}
            >
              <option value="">{t('form.reputationNone')}</option>
              {REPUTATION_VALUES.map((value) => (
                <option key={value} value={value}>
                  {formatReputation(value)}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={!!record.rewards.spiderWebs}
              disabled={
                !['red', 'brown', 'green'].includes(record.color) ||
                (!record.rewards.spiderWebs && rightRewardCount >= 2)
              }
              title={
                ['red', 'brown', 'green'].includes(record.color)
                  ? undefined
                  : lang === 'en'
                    ? 'Spider web is only for red / brown / green enemies'
                    : '只有红 / 棕 / 绿敌人可以勾选蜘蛛网'
              }
              onChange={(e) =>
                update((r) => {
                  if (e.target.checked) r.rewards.spiderWebs = 1;
                  else delete r.rewards.spiderWebs;
                  dropOverrides(r, /^(reputation|sect|web)$/);
                })
              }
            />
            {t('form.webs')}
          </label>
        </div>
        <label className="field">
          <span>{t('form.sect')}</span>
          <select
            value={record.rewards.sect ?? ''}
            disabled={!record.rewards.sect && rightRewardCount >= 2}
            onChange={(e) =>
              update((r) => {
                r.rewards.sect = e.target.value || undefined;
                dropOverrides(r, /^(reputation|sect|web)$/);
              })
            }
          >
            <option value="">—</option>
            {SECTS.map((id) => (
              <option key={id} value={id}>
                {iconLabel(ICONS[id], lang)}
              </option>
            ))}
          </select>
        </label>
        <div className="hint">{t('form.rewardLimit')}{lang === 'en' ? ' (' : '（'}{rightRewardCount}/2{lang === 'en' ? ')' : '）'}</div>
      </fieldset>

      {!isWreckage && (
      <fieldset>
        <legend>{t('form.summons')}</legend>
        {record.summons.map((summon, i) => {
          const current = `${summon.color}:${summon.count}`;
          const known = SUMMON_TOKENS.some((tok) => tok.value === current);
          return (
            <div className="row" key={i}>
              <label className="field">
                <span>{t('form.summonColor')}</span>
                <select
                  value={current}
                  onChange={(e) => {
                    const [color, count] = e.target.value.split(':');
                    if (!color || count == null) return;
                    update((r) => {
                      r.summons[i] = {
                        ...r.summons[i],
                        color: color as SummonColor,
                        count: Number(count),
                      };
                      dropOverrides(r, /^summon\./);
                    });
                  }}
                >
                  {!known && (
                    <option value={current} disabled>
                      {lang === 'en' ? `Legacy value ${current} (please reselect)` : `旧数据 ${current}（请重新选择）`}
                    </option>
                  )}
                  {SUMMON_TOKENS.map((tok) => (
                    <option key={tok.value} value={tok.value}>
                      {lang === 'en' ? tok.en : tok.label}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="mini danger"
                onClick={() =>
                  update((r) => {
                    r.summons.splice(i, 1);
                    dropOverrides(r, /^summon\./);
                  })
                }
              >
                {t('form.remove')}
              </button>
            </div>
          );
        })}
        <button
          type="button"
          className="mini"
          disabled={record.summons.length >= 2}
          onClick={() =>
            update((r) => {
              if (r.summons.length >= 2) return;
              r.summons.push({ color: 'green', count: 0 });
              dropOverrides(r, /^summon\./);
            })
          }
        >
          + {t('form.addSummon')}
        </button>
        {record.summons.length >= 2 && <div className="hint">{t('form.summonLimit')}</div>}
      </fieldset>
      )}

      <fieldset>
        <legend>{t('form.notes')}</legend>
        <div className="row">
          <label className="field grow">
            <span>{t('form.art')}</span>
            <input
              value={record.art?.assetId ?? ''}
              placeholder="enemy/base/imported/xx.png"
              onChange={(e) =>
                update((r) => {
                  const v = e.target.value.trim();
                  if (v) r.art = { ...(r.art ?? {}), assetId: v };
                  else delete r.art;
                })
              }
            />
          </label>
          <label className="mini file-btn">
            {t('form.uploadArt')}
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) onArtFile(f);
                e.target.value = '';
              }}
            />
          </label>
        </div>
        {record.art && (
          <>
            <label className="field">
              <span>
                {t('form.feather')}: {record.art.feather ?? 0}px
              </span>
              <input
                type="range"
                min={0}
                max={200}
                value={record.art.feather ?? 0}
                onChange={(e) =>
                  update((r) => {
                    if (r.art) r.art.feather = Number(e.target.value);
                  })
                }
              />
            </label>
            <p className="hint">{t('form.dragHint')}</p>
          </>
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={record.layoutMode === 'manual'}
            onChange={(e) => update((r) => (r.layoutMode = e.target.checked ? 'manual' : undefined))}
          />
          {lang === 'en' ? 'Allow manual layout export (uncalibrated combinations)' : '允许手工布局导出（未标定组合）'}
        </label>
        <p className="hint">
          {lang === 'en' ? 'Manual layout keeps explicit override coordinates such as attackAbility.*; automatic layout ignores the old right-side ability coordinates and reports layout problems against the final render.' : '手工布局会保留 attackAbility.* 等显式覆盖坐标；自动布局会忽略右侧能力的旧坐标，并按最终生效框报告布局问题。'}
        </p>
        <button
          type="button"
          className="mini"
          onClick={() =>
            update((r) => {
              r.overrides = undefined;
            })
          }
        >
          {lang === 'en' ? 'Clear layout overrides (re-fit automatically)' : '清除布局覆盖（重新自适应）'}
        </button>
        <label className="field">
          <span>{t('form.notes')}</span>
          <textarea
            rows={2}
            value={record.notes ?? ''}
            onChange={(e) => update((r) => (r.notes = e.target.value || undefined))}
          />
        </label>
      </fieldset>
    </div>
  );
}





