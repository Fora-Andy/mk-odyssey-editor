import { useRef } from 'react';
import type { ImageAssetStore } from '../../core/assets';
import { putArt } from '../../core/art-db';
import {
  PROLIFERATION_COLOR_LABEL,
  PROLIFERATION_PUNISHMENT_LABEL,
  PROLIFERATION_REWARD_LABEL,
} from '../../core/proliferation/template';
import type {
  ProliferationColorSet,
  ProliferationPunishment,
  ProliferationRecord,
  ProliferationReward,
} from '../../core/proliferation/types';
import {
  PROLIFERATION_COLOR_SETS,
  PROLIFERATION_PUNISHMENTS,
  PROLIFERATION_REWARDS,
} from '../../core/proliferation/types';
import type { Lang } from '../i18n';
import RecordActions from '../RecordActions';
import { ART_PREFIX } from './proliferation-records';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  draft: ProliferationRecord;
  update: (mutate: (record: ProliferationRecord) => void) => void;
  save: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  deleteDisabled: boolean;
  store: ImageAssetStore;
  setMessage: (message: string) => void;
}

/** 增生卡属性面板：身份、四色牌框、奖励/惩罚、插画。 */
export default function ProliferationPropertiesPanel({
  lang,
  t,
  draft,
  update,
  save,
  onDuplicate,
  onDelete,
  deleteDisabled,
  store,
  setMessage,
}: Props) {
  const artRef = useRef<HTMLInputElement>(null);

  const importArt = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMessage(lang === 'en' ? 'Not an image file' : '不是图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        const key = `${ART_PREFIX}${draft.id}:${Date.now()}`;
        store.put(key, img);
        void putArt(key, dataUrl);
        update((record) => {
          record.art = { assetId: key, offsetX: 0, offsetY: 0, scale: 1 };
        });
        setMessage(
          lang === 'en'
            ? 'Art imported — drag in the preview to position'
            : '插画已导入，可在预览里拖动定位',
        );
      };
      img.onerror = () => setMessage(lang === 'en' ? 'Image decode failed' : '图片解码失败');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{lang === 'en' ? 'Properties' : '属性'}</h2>
        <RecordActions
          lang={lang}
          t={t}
          recordLabel={`${draft.number} ${draft.title}`}
          deleteDisabled={deleteDisabled}
          onSave={save}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </div>
      <div className="form">
        <fieldset>
          <legend>{lang === 'en' ? 'Identity' : '身份'}</legend>
          <div className="row">
            <label className="field">
              <span>{t('form.number')}</span>
              <input value={draft.number} onChange={(e) => update((record) => (record.number = e.target.value))} />
            </label>
            <label className="field grow">
              <span>{lang === 'en' ? 'Title' : '标题'}</span>
              <input value={draft.title} onChange={(e) => update((record) => (record.title = e.target.value))} />
            </label>
            <label className="field">
              <span>{lang === 'en' ? 'Copies' : '份数'}</span>
              <input
                type="number"
                min={1}
                max={99}
                value={draft.quantity ?? 1}
                onChange={(e) =>
                  update((record) => (record.quantity = Math.max(1, Math.min(99, Number(e.target.value) || 1))))
                }
              />
            </label>
          </div>
          <label className="field">
            <span>{lang === 'en' ? 'Color set' : '颜色套'}</span>
            <select
              value={draft.colorSet}
              onChange={(e) => update((record) => (record.colorSet = e.target.value as ProliferationColorSet))}
            >
              {PROLIFERATION_COLOR_SETS.map((color) => (
                <option key={color} value={color}>
                  {PROLIFERATION_COLOR_LABEL[color][lang]}
                </option>
              ))}
            </select>
          </label>
        </fieldset>

        <fieldset>
          <legend>{lang === 'en' ? 'Reward & punishment' : '奖励与惩罚'}</legend>
          <div className="row">
            <label className="field grow">
              <span>{lang === 'en' ? 'Reward (front, above chest)' : '奖励（正面左下，宝箱上方）'}</span>
              <select
                value={draft.reward ?? ''}
                onChange={(e) => {
                  const value = e.target.value as ProliferationReward | '';
                  update((record) => {
                    if (value) record.reward = value;
                    else delete record.reward;
                  });
                }}
              >
                <option value="">{lang === 'en' ? 'None' : '无'}</option>
                {PROLIFERATION_REWARDS.map((id) => (
                  <option key={id} value={id}>
                    {PROLIFERATION_REWARD_LABEL[id][lang]}
                  </option>
                ))}
              </select>
            </label>
            <label className="field grow">
              <span>{lang === 'en' ? 'Punishment (back, above trap)' : '惩罚（背面右下，陷阱上方）'}</span>
              <select
                value={draft.punishment ?? ''}
                onChange={(e) => {
                  const value = e.target.value as ProliferationPunishment | '';
                  update((record) => {
                    if (value) record.punishment = value;
                    else delete record.punishment;
                  });
                }}
              >
                <option value="">{lang === 'en' ? 'None' : '无'}</option>
                {PROLIFERATION_PUNISHMENTS.map((id) => (
                  <option key={id} value={id}>
                    {PROLIFERATION_PUNISHMENT_LABEL[id][lang]}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="hint">
            {lang === 'en'
              ? 'The reward sits above the chest at the front lower-left; the punishment sits above the trap at the back lower-right.'
              : '奖励显示在正面左下角宝箱上方；惩罚显示在背面右下角陷阱上方。'}
          </p>
        </fieldset>

        <fieldset>
          <legend>{lang === 'en' ? 'Art' : '插画'}</legend>
          <div className="row">
            <label className="field grow">
              <span>{lang === 'en' ? 'Art asset' : '插画资产'}</span>
              <input
                value={draft.art?.assetId ?? ''}
                placeholder="proliferation/art/xx.png"
                onChange={(e) =>
                  update((record) => {
                    const value = e.target.value.trim();
                    if (value) record.art = { ...(record.art ?? {}), assetId: value };
                    else delete record.art;
                  })
                }
              />
            </label>
            <label className="file-btn">
              {lang === 'en' ? 'Import image' : '导入图片'}
              <input
                ref={artRef}
                type="file"
                accept="image/*"
                hidden
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) importArt(file);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          <p className="hint">
            {lang === 'en'
              ? 'Drag to move, scroll to zoom. The image sits under the lower UI panel and fades around the title.'
              : '拖动移动、滚轮缩放；大图在牌框下层，在标题附近向下淡出。'}
          </p>
        </fieldset>

        <p className="hint">
          {lang === 'en'
            ? 'Proliferation frames and backgrounds come from the author-provided red/green/blue/white assets; all records share the universal proliferation back. The title uses the Onryou font in pure red.'
            : '增生牌框与背景来自作者提供的红／绿／蓝／白素材；所有记录共用增生通用背面；标题使用「怨霊」字体、纯红色。'}
        </p>
      </div>
    </section>
  );
}
