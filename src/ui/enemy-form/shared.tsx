import { ICONS, SECT_IDS } from '../../core/icons';
import type { EnemyRecord, AttackElement, SummonAttackType } from '../../core/types';
import { iconLabel, type Lang } from '../i18n';
import { ATTACK_ABILITY_OPTIONS } from '../attack-ability-limit';

export const ATTACK_ABILITIES = ATTACK_ABILITY_OPTIONS;

export const RESISTANCES = ['ice', 'fire', 'physical'];
export const ELEMENTS: AttackElement[] = ['physical', 'ice', 'fire', 'poison', 'mental', 'coldfire', 'summon', 'vokar'];
export const SUMMON_ATTACK_TYPES: SummonAttackType[] = ['contraption', 'green', 'brown', 'purple', 'gray', 'red', 'white'];
export const COLORS = ['green', 'brown', 'purple', 'gray', 'red', 'wreckage'] as const;
export const SECTS = SECT_IDS;
/** 召唤板块只有 6 种固定标记，不允许自由填数字 */
export const SUMMON_TOKENS = [
  { value: 'green:0', label: '绿 0', en: 'Green 0' },
  { value: 'green:1', label: '绿 1', en: 'Green 1' },
  { value: 'brown:0', label: '棕 0', en: 'Brown 0' },
  { value: 'brown:1', label: '棕 1', en: 'Brown 1' },
  { value: 'blue:0', label: '蓝 0', en: 'Blue 0' },
  { value: 'blue:1', label: '蓝 1', en: 'Blue 1' },
];

export type EnemyFormUpdate = (mutate: (r: EnemyRecord) => void) => void;

export interface EnemyFormProps {
  record: EnemyRecord;
  lang: Lang;
  t: (key: string) => string;
  update: EnemyFormUpdate;
  onArtFile: (file: File) => void;
}

export interface EnemySectionProps {
  record: EnemyRecord;
  lang: Lang;
  t: (key: string) => string;
  update: EnemyFormUpdate;
}

export function Num({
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

export function Chips({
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

export function toggle(list: string[], id: string): string[] {
  return list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
}

/** 结构变化时丢弃对应位置覆盖，否则旧卡覆盖会掩盖自适应布局。 */
export function dropOverrides(r: EnemyRecord, pattern: RegExp): void {
  if (r.overrides) r.overrides = r.overrides.filter((o) => !pattern.test(o.key));
}
