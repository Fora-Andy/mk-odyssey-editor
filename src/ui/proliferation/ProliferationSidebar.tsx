import { PROLIFERATION_COLOR_LABEL } from '../../core/proliferation/template';
import type { ProliferationRecord } from '../../core/proliferation/types';
import type { Lang } from '../i18n';

interface Props {
  lang: Lang;
  t: (key: string) => string;
  records: ProliferationRecord[];
  selectedId: string;
  onCreate: () => void;
  onSelect: (id: string) => void;
}

/** 增生卡侧栏：记录列表与新建。 */
export default function ProliferationSidebar({ lang, t, records, selectedId, onCreate, onSelect }: Props) {
  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <h2>{lang === 'en' ? 'Proliferation cards' : '增生'}</h2>
        <div className="row">
          <button className="mini" onClick={onCreate}>
            + {t('list.new')}
          </button>
        </div>
      </div>
      <ul className="record-list">
        {records.map((record) => (
          <li
            key={record.id}
            className={record.id === selectedId ? 'active' : ''}
            onClick={() => onSelect(record.id)}
          >
            <span className="num">{record.number}</span>
            <span className="name">{record.title}</span>
            <span className="muted">{PROLIFERATION_COLOR_LABEL[record.colorSet][lang]}</span>
          </li>
        ))}
      </ul>
      <p className="hint">
        {lang === 'en'
          ? 'Four color frames and backgrounds from the author; all records share one universal proliferation back. The title uses the Onryou font in pure red.'
          : '四色牌框与背景来自作者提供的增生素材；所有记录共用一张增生通用背面；标题使用「怨霊」字体、纯红色。'}
      </p>
    </aside>
  );
}
