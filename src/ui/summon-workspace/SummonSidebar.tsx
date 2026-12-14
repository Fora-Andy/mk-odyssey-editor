import { SUMMON_COLOR_LABEL, type SummonTileRecord } from '../../core/summon/types';
import { downloadText } from '../../core/download';
import type { Lang } from '../i18n';

interface Props {
  records: SummonTileRecord[];
  draftId: string;
  lang: Lang;
  onCreate: () => void;
  onSelect: (id: string) => void;
  onResetSamples: () => void;
}

export default function SummonSidebar({ records, draftId, lang, onCreate, onSelect, onResetSamples }: Props) {
  return (
    <aside className="sidebar">
      <div className="sidebar-head">
        <h2>{lang === 'en' ? 'Tiles' : '板块'}</h2>
        <div className="row">
          <button className="mini" onClick={onCreate}>
            + {lang === 'en' ? 'New' : '新建'}
          </button>
        </div>
      </div>
      <ul className="record-list">
        {records.map((record) => (
          <li
            key={record.id}
            className={record.id === draftId ? 'active' : ''}
            onClick={() => onSelect(record.id)}
          >
            <span className="num">{record.number}</span>
            <span className="name">{record.title || (lang === 'en' ? 'Untitled' : '未命名')}</span>
            <span className={`dot ${record.color}`} title={SUMMON_COLOR_LABEL[record.color][lang]} />
          </li>
        ))}
      </ul>
      <div className="toolbar">
        <button onClick={() => downloadText(JSON.stringify(records, null, 2), 'odyssey-summon-tiles-project.json', 'application/json')}>
          {lang === 'en' ? 'Export project' : '导出项目'}
        </button>
        <button onClick={onResetSamples}>
          {lang === 'en' ? 'Reset samples' : '恢复示例'}
        </button>
      </div>
      <p className="hint">
        {lang === 'en'
          ? 'Terrain + location + four walls + two summon edges are composed live from the author PSD assets.'
          : '地形、地点、四条边的墙与上方两条边的召唤标记都按作者 PSD 素材实时合成。'}
      </p>
    </aside>
  );
}
