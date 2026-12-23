import { useRef } from 'react';
import { putArt } from '../../core/art-db';
import type { ImageAssetStore } from '../../core/assets';
import { TIMING_LIMIT } from '../../core/cards/template';
import type { ArtifactRecord } from '../../core/cards/types';
import type { Lang } from '../i18n';
import TimingPicker from '../TimingPicker';
import { cardArtPrefix } from './art-keys';
import { setCardTextField, type UpdateCard } from './model';
import { CardTextEditorFields, type CardTextToolsApi } from './text-tools';

export default function ArtifactFields({
  lang,
  artifact,
  assetStore,
  update,
  setMessage,
  textTools,
}: {
  lang: Lang;
  artifact: ArtifactRecord;
  assetStore: ImageAssetStore;
  update: UpdateCard;
  setMessage: (message: string) => void;
  textTools: CardTextToolsApi;
}) {
  const artifactArtRef = useRef<HTMLInputElement>(null);

  const importArtifactArt = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setMessage(lang === 'en' ? 'Not an image file' : '不是图片文件');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result ?? '');
      const img = new Image();
      img.onload = () => {
        const key = `${cardArtPrefix('artifact')}${artifact.id}:${Date.now()}`;
        assetStore.put(key, img);
        void putArt(key, dataUrl);
        update((record) => {
          (record as ArtifactRecord).art = { assetId: key, offsetX: 0, offsetY: 0, scale: 1 };
        });
        setMessage(lang === 'en' ? 'Art imported — drag in the preview to position' : '插画已导入，可在预览里拖动定位');
      };
      img.onerror = () => setMessage(lang === 'en' ? 'Image decode failed' : '图片解码失败');
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  };

  return (
    <>
      <div className="field">
        <span>{lang === 'en' ? 'Artwork' : '插画'}</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
          <button type="button" onClick={() => artifactArtRef.current?.click()}>
            {lang === 'en' ? 'Import art' : '导入图片'}
          </button>
          {artifact.art ? (
            <button
              type="button"
              onClick={() =>
                update((record) => {
                  delete (record as ArtifactRecord).art;
                })
              }
            >
              {lang === 'en' ? 'Remove art' : '移除插画'}
            </button>
          ) : null}
          <input
            ref={artifactArtRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) importArtifactArt(file);
              e.target.value = '';
            }}
          />
        </div>
        <span className="hint">
          {lang === 'en'
            ? 'The artwork covers the full card, sits under the text panel, and fades around the title plaque. Drag it in the preview to move, scroll to zoom; select text to add a miasma-rune box.'
            : '插画铺满整卡，放在正文面板下层，并在标题牌附近渐隐。在预览里拖动可移动、滚轮缩放；拖选正文可加「瘴气符文」框。'}
        </span>
      </div>
      <label className="field">
        <span>{lang === 'en' ? 'Template' : '效果模板'}</span>
        <select
          value={artifact.effectMode ?? 'dual'}
          onChange={(e) =>
            update((r) => {
              const target = r as ArtifactRecord;
              const mode = e.target.value as 'dual' | 'single';
              if (mode === 'single') target.effectMode = 'single';
              else delete target.effectMode;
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
          value={artifact.timings ?? []}
          max={TIMING_LIMIT.artifact}
          onChange={(timings) => update((r) => ((r as ArtifactRecord).timings = timings))}
        />
      </div>
      <p className="hint">
        {lang === 'en'
          ? 'Check up to 5 timings; they are stacked at the top-left in check order.'
          : '勾选最多 5 个时机；按勾选顺序在左上角从上到下排列。'}
      </p>
      <CardTextEditorFields
        lang={lang}
        basicLabel={lang === 'en' ? 'Basic effect' : '基础效果'}
        powerLabel={lang === 'en' ? 'Strong effect' : '强化效果'}
        basicText={artifact.basicText}
        powerText={artifact.powerText}
        highlights={artifact.highlights}
        textTools={textTools}
        onChangeBasic={(value) => update((r) => setCardTextField(r, 'basicText', value))}
        onChangePower={(value) => update((r) => setCardTextField(r, 'powerText', value))}
      />
    </>
  );
}
