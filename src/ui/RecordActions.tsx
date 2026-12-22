import { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import type { Lang } from './i18n';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  /** 用于删除确认里显示哪一条记录。 */
  recordLabel: string;
  saveDisabled?: boolean;
  deleteDisabled?: boolean;
  onSave: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

/** 面板标题栏里的 保存 / 复制 / 删除；删除会弹出二级确认。 */
export default function RecordActions({
  lang,
  t,
  recordLabel,
  saveDisabled = false,
  deleteDisabled = false,
  onSave,
  onDuplicate,
  onDelete,
}: Props) {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const titleId = useId();
  const cancelRef = useRef<HTMLButtonElement>(null);
  const label = recordLabel.trim() || (lang === 'en' ? 'this record' : '当前记录');

  useEffect(() => {
    if (!confirmOpen) return undefined;
    cancelRef.current?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        setConfirmOpen(false);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [confirmOpen]);

  return (
    <>
      <div className="panel-actions">
        <button
          type="button"
          onClick={onSave}
          disabled={saveDisabled}
          title={lang === 'en' ? 'Save (Ctrl+S)' : '保存到列表（Ctrl+S）'}
          aria-keyshortcuts="Control+S"
        >
          {t('form.save')}
        </button>
        <button
          type="button"
          className="secondary"
          onClick={onDuplicate}
          title={lang === 'en' ? 'Duplicate below the current record' : '在当前记录下方复制一份'}
        >
          {t('list.duplicate')}
        </button>
        <button
          type="button"
          className="danger"
          onClick={() => setConfirmOpen(true)}
          disabled={deleteDisabled}
          title={
            deleteDisabled
              ? lang === 'en'
                ? 'At least one record must remain'
                : '至少保留一条记录'
              : lang === 'en'
                ? 'Delete current record'
                : '删除当前记录'
          }
        >
          {t('list.delete')}
        </button>
      </div>

      {confirmOpen &&
        createPortal(
          <div
            className="confirm-overlay"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) setConfirmOpen(false);
            }}
          >
            <div
              className="confirm-dialog"
              role="dialog"
              aria-modal="true"
              aria-labelledby={titleId}
              onMouseDown={(event) => event.stopPropagation()}
            >
              <h3 id={titleId}>{lang === 'en' ? 'Delete record?' : '确认删除记录？'}</h3>
              <p>
                {lang === 'en'
                  ? `Delete “${label}”? Later records will shift up and be renumbered. This cannot be undone.`
                  : `确认删除「${label}」？删除后后面的记录会向前补位并重新连续编号，且无法撤销。`}
              </p>
              <div className="confirm-actions">
                <button type="button" ref={cancelRef} onClick={() => setConfirmOpen(false)}>
                  {lang === 'en' ? 'Cancel' : '取消'}
                </button>
                <button
                  type="button"
                  className="danger"
                  onClick={() => {
                    setConfirmOpen(false);
                    onDelete();
                  }}
                >
                  {lang === 'en' ? 'Delete' : '确认删除'}
                </button>
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  );
}
