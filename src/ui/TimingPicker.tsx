import { assetUrl } from '../core/assets';
import { TIMING_ASSET, TIMING_ICONS, TIMING_LABEL } from '../core/cards/template';
import type { TimingIcon } from '../core/cards/types';
import type { Lang } from './i18n';

interface Props {
  lang: Lang;
  value: TimingIcon[];
  max: number;
  onChange: (value: TimingIcon[]) => void;
}

/** 时机勾选器：最多 max 个，勾选顺序即从上到下的排列顺序。 */
export default function TimingPicker({ lang, value, max, onChange }: Props) {
  const selected = value.slice(0, max);
  return (
    <div className="timing-picker">
      {TIMING_ICONS.map((timing) => {
        const checked = selected.includes(timing);
        const disabled = !checked && selected.length >= max;
        return (
          <label
            key={timing}
            className={`timing-choice ${checked ? 'on' : ''} ${disabled ? 'disabled' : ''}`}
            title={TIMING_LABEL[timing][lang]}
          >
            <input
              type="checkbox"
              checked={checked}
              disabled={disabled}
              onChange={(e) => {
                if (e.target.checked) {
                  if (!checked && selected.length < max) onChange([...selected, timing]);
                } else {
                  onChange(selected.filter((item) => item !== timing));
                }
              }}
            />
            <img src={assetUrl(TIMING_ASSET[timing])} alt={TIMING_LABEL[timing][lang]} />
            <span>{TIMING_LABEL[timing][lang]}</span>
          </label>
        );
      })}
      <span className="timing-count">
        {selected.length}/{max}
      </span>
    </div>
  );
}
