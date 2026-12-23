import { useRef, useState } from 'react';
import type { MutableRefObject } from 'react';
import { assetUrl } from '../../core/assets';
import type { TextHighlight } from '../../core/cards/highlight';
import { INLINE_ICONS } from '../../core/cards/inline-icons';
import type { Lang } from '../i18n';
import { cardTextFieldValue, setCardTextField, type AnyCard, type CardTextField } from './model';

export interface CardTextToolsApi {
  cardTextRefs: MutableRefObject<Record<string, HTMLTextAreaElement | null>>;
  activeText: CardTextField;
  setActiveText: (field: CardTextField) => void;
  insertIconIntoCardText: (id: string) => void;
  addHighlightFromSelection: () => void;
  removeHighlight: (index: number) => void;
}

/** 2026-12-13 行内图标 / 瘴气符文：法术与神器共用一套工具。 */
export function useCardTextTools({
  draft,
  lang,
  update,
  setMessage,
}: {
  draft: AnyCard;
  lang: Lang;
  update: (mutate: (record: AnyCard) => void) => void;
  setMessage: (message: string) => void;
}): CardTextToolsApi {
  const cardTextRefs = useRef<Record<string, HTMLTextAreaElement | null>>({});
  const [activeText, setActiveTextState] = useState<CardTextField>('basicText');
  const setActiveText = (field: CardTextField) => setActiveTextState(field);
  const insertIconIntoCardText = (id: string) => {
    const token = `{${id}}`;
    const textarea = cardTextRefs.current[activeText] ?? null;
    const current = cardTextFieldValue(draft, activeText);
    const start = textarea?.selectionStart ?? current.length;
    const end = textarea?.selectionEnd ?? start;
    update((record) => {
      const before = cardTextFieldValue(record, activeText);
      setCardTextField(record, activeText, before.slice(0, start) + token + before.slice(end));
    });
    requestAnimationFrame(() => {
      if (!textarea) return;
      textarea.focus();
      const position = start + token.length;
      textarea.setSelectionRange(position, position);
    });
  };
  const addHighlightFromSelection = () => {
    const textarea = cardTextRefs.current[activeText] ?? null;
    const start = textarea?.selectionStart ?? 0;
    const end = textarea?.selectionEnd ?? 0;
    if (end <= start) {
      setMessage(lang === 'en' ? 'Select text in the effect box first' : '先在效果框里选中要加框的文字');
      return;
    }
    update((record) => {
      const target = record as { highlights?: TextHighlight[] };
      target.highlights = [
        ...(target.highlights ?? []),
        { field: activeText, paragraph: 0, start, end },
      ];
    });
    setMessage(lang === 'en' ? 'Miasma rune added' : '已加瘴气符文框');
  };
  const removeHighlight = (index: number) => {
    update((record) => {
      const target = record as { highlights?: TextHighlight[] };
      const list = [...(target.highlights ?? [])];
      list.splice(index, 1);
      if (list.length) target.highlights = list;
      else delete target.highlights;
    });
  };
  return { cardTextRefs, activeText, setActiveText, insertIconIntoCardText, addHighlightFromSelection, removeHighlight };
}

function CardRichTextTools({
  lang,
  activeText,
  basicText,
  powerText,
  highlights,
  onInsertIcon,
  onAddHighlight,
  onRemoveHighlight,
}: {
  lang: Lang;
  activeText: CardTextField;
  basicText: string;
  powerText: string;
  highlights: TextHighlight[] | undefined;
  onInsertIcon: (id: string) => void;
  onAddHighlight: () => void;
  onRemoveHighlight: (index: number) => void;
}) {
  const langCode: 'zh' | 'en' = lang;
  return (
    <div className="field">
      <span>{langCode === 'en' ? 'Inline icons / miasma rune' : '行内图标 / 瘴气符文'}</span>
      <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
        {INLINE_ICONS.map((icon) => (
          <button
            key={icon.id}
            type="button"
            className="mini"
            title={`${langCode === 'en' ? icon.en : icon.zh} {${icon.id}}`}
            onClick={() => onInsertIcon(icon.id)}
            style={{ padding: '2px 6px', display: 'inline-flex', alignItems: 'center', gap: 4 }}
          >
            <img
              src={assetUrl(icon.asset)}
              alt={langCode === 'en' ? icon.en : icon.zh}
              style={{ height: 16 }}
            />
            {langCode === 'en' ? icon.en : icon.zh}
          </button>
        ))}
      </div>
      <span className="hint" style={{ flexBasis: '100%' }}>
        {langCode === 'en'
          ? 'Drag across the text in the preview to add a miasma-rune box; or select text in the box below and click the button.'
          : '在预览图上拖选文字即可加「瘴气符文」框；也可以在下面文本框里选中文字后点按钮。'}
      </span>
      <div className="row" style={{ gap: 6, alignItems: 'center' }}>
        <button type="button" className="mini" onClick={onAddHighlight}>
          {langCode === 'en' ? 'Highlight selection' : '给选中文字加框'}
        </button>
        <span className="hint">
          {langCode === 'en' ? 'Text field: ' : '作用于：'}
          {activeText === 'basicText' ? (langCode === 'en' ? 'basic' : '基本效果') : langCode === 'en' ? 'power' : '强力效果'}
        </span>
      </div>
      {(highlights ?? []).map((highlight, index) => {
        const excerpt = cardTextFieldValue(
          { basicText, powerText },
          highlight.field === 'powerText' ? 'powerText' : 'basicText',
        ).slice(highlight.start, highlight.end);
        return (
          <span key={`${highlight.field}-${highlight.start}-${highlight.end}-${index}`} className="chip">
            {excerpt || `#${index + 1}`}
            <button className="mini" type="button" style={{ marginLeft: 6 }} onClick={() => onRemoveHighlight(index)}>
              ×
            </button>
          </span>
        );
      })}
    </div>
  );
}

/** 法术 / 神器共用的两段文本输入 + 行内图标 / 瘴气符文工具。 */
export function CardTextEditorFields({
  lang,
  basicLabel,
  powerLabel,
  basicText,
  powerText,
  highlights,
  textTools,
  onChangeBasic,
  onChangePower,
}: {
  lang: Lang;
  basicLabel: string;
  powerLabel: string;
  basicText: string;
  powerText: string;
  highlights: TextHighlight[] | undefined;
  textTools: CardTextToolsApi;
  onChangeBasic: (value: string) => void;
  onChangePower: (value: string) => void;
}) {
  return (
    <>
      <label className="field">
        <span>{basicLabel}</span>
        <textarea
          rows={4}
          value={basicText}
          ref={(el) => {
            textTools.cardTextRefs.current.basicText = el;
          }}
          onFocus={() => textTools.setActiveText('basicText')}
          onChange={(e) => onChangeBasic(e.target.value)}
        />
      </label>
      <label className="field">
        <span>{powerLabel}</span>
        <textarea
          rows={4}
          value={powerText}
          ref={(el) => {
            textTools.cardTextRefs.current.powerText = el;
          }}
          onFocus={() => textTools.setActiveText('powerText')}
          onChange={(e) => onChangePower(e.target.value)}
        />
      </label>
      <CardRichTextTools
        lang={lang}
        activeText={textTools.activeText}
        basicText={basicText}
        powerText={powerText}
        highlights={highlights}
        onInsertIcon={textTools.insertIconIntoCardText}
        onAddHighlight={textTools.addHighlightFromSelection}
        onRemoveHighlight={textTools.removeHighlight}
      />
    </>
  );
}

/** 部队页的行内图标按钮条（点击插入到当前效果光标处）。 */
export function UnitInlineIconRow({ lang, onInsert }: { lang: Lang; onInsert: (id: string) => void }) {
  return (
    <div className="row" style={{ flexWrap: 'wrap', gap: 4 }}>
      <span className="hint" style={{ flexBasis: '100%' }}>
        {lang === 'en'
          ? 'Inline icons: click to insert at the caret; they sit inside the text and wrap with it.'
          : '行内图标：点击插入到光标处；图标参与断行，会跟着文字一起排。'}
      </span>
      {INLINE_ICONS.map((icon) => (
        <button
          key={icon.id}
          className="mini"
          title={`${lang === 'en' ? icon.en : icon.zh} {${icon.id}}`}
          onClick={() => onInsert(icon.id)}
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
  );
}
