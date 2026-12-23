import { useRef, useState } from 'react';
import { assetUrl } from '../../core/assets';
import type { ImageAssetStore } from '../../core/assets';
import { putArt } from '../../core/art-db';
import { adjustHighlightsForTextEdit } from '../../core/cards/highlight';
import { INLINE_ICONS } from '../../core/cards/inline-icons';
import type { ActionRecord } from '../../core/action/types';
import type { Lang } from '../i18n';
import { ART_PREFIX } from './action-records';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  draft: ActionRecord;
  update: (mutate: (r: ActionRecord) => void) => void;
  store: ImageAssetStore;
  setMessage: (message: string) => void;
}

/** 写入行动卡正文，同时让已有瘴气符文框跟随本次文字/图标编辑。 */
function applyActionTextEdit(record: ActionRecord, field: 'basicText' | 'powerText', value: string): void {
  const before = record[field] ?? '';
  record[field] = value;
  const adjusted = adjustHighlightsForTextEdit(record.highlights, field, 0, before, value);
  if (adjusted && adjusted.length > 0) record.highlights = adjusted;
  else delete record.highlights;
}

/** 行动卡效果区：正文、行内图标/瘴气符文、插画字段与导入、备注。 */
export default function ActionEffectsFieldset({ lang, t, draft, update, store, setMessage }: Props) {
  // 2026-12-13 行内图标 / 瘴气符文（与法术/神器同一套能力）
  const actionTextRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [activeText, setActiveText] = useState<'basicText' | 'powerText'>('basicText');
  const artRef = useRef<HTMLInputElement>(null);

  const insertIconIntoActionText = (id: string) => {
    const token = `{${id}}`;
    const textarea = actionTextRefs.current[activeText] ?? null;
    const current = (activeText === 'basicText' ? draft.basicText : draft.powerText) ?? '';
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? start;
    update((r) => {
      const before = r[activeText] ?? '';
      applyActionTextEdit(r, activeText, before.slice(0, start) + token + before.slice(end));
    });
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      const position = start + token.length;
      textarea.setSelectionRange(position, position);
    });
  };
  const addHighlightFromSelection = () => {
    const textarea = actionTextRefs.current[activeText] ?? null;
    const start = textarea?.selectionStart ?? 0;
    const end = textarea?.selectionEnd ?? 0;
    if (end <= start) {
      setMessage(lang === 'en' ? 'Select text in the effect box first' : '先在效果框里选中要加框的文字');
      return;
    }
    update((r) => {
      r.highlights = [...(r.highlights ?? []), { field: activeText, paragraph: 0, start, end }];
    });
    setMessage(lang === 'en' ? 'Miasma rune added' : '已加瘴气符文框');
  };
  const removeHighlight = (index: number) => {
    update((r) => {
      const list = [...(r.highlights ?? [])];
      list.splice(index, 1);
      if (list.length) r.highlights = list;
      else delete r.highlights;
    });
  };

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
        update((r) => {
          r.art = { assetId: key, offsetX: 0, offsetY: 0, scale: 1 };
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
    <fieldset>
      <legend>{lang === 'en' ? 'Effects' : '效果'}</legend>
      <label className="field">
        <span>{lang === 'en' ? 'Basic effect' : '基础效果'}</span>
        <textarea
          rows={3}
          value={draft.basicText}
          ref={(el) => {
            actionTextRefs.current.basicText = el;
          }}
          onFocus={() => setActiveText('basicText')}
          onChange={(e) => {
            const value = e.target.value;
            update((r) => applyActionTextEdit(r, 'basicText', value));
          }}
        />
      </label>
      <label className="field">
        <span>{lang === 'en' ? 'Strong effect' : '强力效果'}</span>
        <textarea
          rows={3}
          value={draft.powerText}
          ref={(el) => {
            actionTextRefs.current.powerText = el;
          }}
          onFocus={() => setActiveText('powerText')}
          onChange={(e) => {
            const value = e.target.value;
            update((r) => applyActionTextEdit(r, 'powerText', value));
          }}
        />
      </label>
      <div className="field">
        <span>{lang === 'en' ? 'Inline icons / miasma rune' : '行内图标 / 瘴气符文'}</span>
        <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
          {INLINE_ICONS.map((icon) => (
            <button
              key={icon.id}
              type="button"
              className="mini"
              title={`${lang === 'en' ? icon.en : icon.zh} {${icon.id}}`}
              onClick={() => insertIconIntoActionText(icon.id)}
              style={{ padding: '2px 6px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
            >
              <img
                src={assetUrl(icon.asset)}
                alt={lang === 'en' ? icon.en : icon.zh}
                style={{ height: 16 }}
              />
              {lang === 'en' ? icon.en : icon.zh}
            </button>
          ))}
        </div>
        <span className="hint" style={{ flexBasis: '100%' }}>
          {lang === 'en'
            ? 'Drag across the text in the preview to add a miasma-rune box; or select text in the box below and click the button.'
            : '在预览图上拖选文字即可加「瘴气符文」框；也可以在下面文本框里选中文字后点按钮。'}
        </span>
        <div className="row" style={{ gap: 6, alignItems: 'center' }}>
          <button type="button" className="mini" onClick={addHighlightFromSelection}>
            {lang === 'en' ? 'Highlight selection' : '给选中文字加框'}
          </button>
          <span className="hint">
            {lang === 'en' ? 'Text field: ' : '作用于：'}
            {activeText === 'basicText'
              ? lang === 'en'
                ? 'basic'
                : '基础效果'
              : lang === 'en'
                ? 'power'
                : '强力效果'}
          </span>
        </div>
        {(draft.highlights ?? []).map((highlight, index) => {
          const source = (highlight.field === 'basicText' ? draft.basicText : draft.powerText) ?? '';
          const excerpt = source.slice(highlight.start, highlight.end);
          return (
            <span key={`${highlight.field}-${highlight.start}-${highlight.end}-${index}`} className="chip">
              {excerpt || `#${index + 1}`}
              <button className="mini" type="button" style={{ marginLeft: 6 }} onClick={() => removeHighlight(index)}>
                ×
              </button>
            </span>
          );
        })}
      </div>
      <div className="row">
        <label className="field grow">
          <span>{lang === 'en' ? 'Art asset' : '插画资产'}</span>
          <input
            value={draft.art?.assetId ?? ''}
            placeholder="action/art/xx.png"
            onChange={(e) =>
              update((r) => {
                const v = e.target.value.trim();
                if (v) r.art = { ...(r.art ?? {}), assetId: v };
                else delete r.art;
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
              const f = e.target.files?.[0];
              if (f) importArt(f);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="hint">
        {lang === 'en'
          ? 'Drag to move; scroll to zoom. The image covers the whole card and sits under the lower UI panel, so it never covers the text boxes. It stays fully opaque down to the title-bar edge and only fades 578->630 around the title-bar centre (y=604, the yellow guide). Guides are preview-only.'
          : '拖动移动、滚轮缩放；大图铺满整卡、放在下半部 UI 面板下层，不会盖住标题牌和正文。主图一直接到标题牌上沿（578）都是 100% 不透明，只在 578→630 之间、以标题牌中线 y=604（黄线）为基准对称淡出。参考线仅预览显示，不会导出。'}
      </p>
      <label className="field">
        <span>{t('form.notes')}</span>
        <textarea rows={2} value={draft.notes ?? ''} onChange={(e) => update((r) => (r.notes = e.target.value || undefined))} />
      </label>
    </fieldset>
  );
}
