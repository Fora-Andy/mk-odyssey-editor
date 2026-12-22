import type { RefObject } from 'react';
import { assetUrl } from '../../core/assets';
import { DESIGN, edgeMidpoint } from '../../core/summon/renderer';
import {
  SUMMON_COLORS,
  SUMMON_COLOR_LABEL,
  type SummonTileRecord,
} from '../../core/summon/types';
import {
  EDGE_IDS,
  LOCATION_IDS,
  TERRAIN_ASSET,
  TERRAIN_LABEL,
  TRAIT_ASSET,
  edgeKind,
  locationAsset,
  type SummonMarkerId,
  type WallId,
} from '../../core/summon/elements';
import { locationPlacementAsset } from '../../core/summon/location-layout';
import type { Lang } from '../i18n';
import RecordActions from '../RecordActions';
import { EdgeOptions, EdgeThumb, TERRAINS, edgeLabelOf, edgeTitle } from './shared';

interface Props {
  draft: SummonTileRecord;
  lang: Lang;
  t: (key: string) => string;
  update: (mutate: (record: SummonTileRecord) => void) => void;
  onSave: () => void;
  onDuplicate: () => void;
  onDelete: () => void;
  deleteDisabled: boolean;
  activeEdge: number;
  onSelectEdge: (edge: number) => void;
  edgeSectionRef: RefObject<HTMLFieldSetElement>;
  locationPickerOpen: boolean;
  onToggleLocationPicker: () => void;
  onPickEdgeContent: (patch: { wall: WallId } | { marker: SummonMarkerId } | null) => void;
}

export default function SummonProperties({
  draft,
  lang,
  t,
  update,
  onSave,
  onDuplicate,
  onDelete,
  deleteDisabled,
  activeEdge,
  onSelectEdge,
  edgeSectionRef,
  locationPickerOpen,
  onToggleLocationPicker,
  onPickEdgeContent,
}: Props) {
  const edges = draft.edges ?? [];
  const activeKind = edgeKind(activeEdge);
  const activeContent = edges[activeEdge];
  const trait = draft.traits?.ambush ? 'ambush' : draft.traits?.pursuit ? 'pursuit' : '';
  const location = draft.location;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{lang === 'en' ? 'Tile' : '板块属性'}</h2>
        <RecordActions
          lang={lang}
          t={t}
          recordLabel={`${draft.number} ${draft.title}`}
          saveDisabled={!draft.number}
          deleteDisabled={deleteDisabled}
          onSave={onSave}
          onDuplicate={onDuplicate}
          onDelete={onDelete}
        />
      </div>

      <div className="form">
        <fieldset>
          <legend>{lang === 'en' ? 'Identity' : '身份'}</legend>
          <div className="row">
            <label className="field">
              <span>{lang === 'en' ? 'Number' : '编号'}</span>
              <input value={draft.number} onChange={(e) => update((record) => (record.number = e.target.value))} />
            </label>
            <label className="field grow">
              <span>{lang === 'en' ? 'Title' : '名称'}</span>
              <input
                value={draft.title}
                placeholder={lang === 'en' ? 'e.g. Plains · Magic glade' : '例如：平原 · 魔法林地'}
                onChange={(e) => update((record) => (record.title = e.target.value))}
              />
            </label>
          </div>
          <div className="field">
            <span>{lang === 'en' ? 'Colour' : '颜色'}</span>
            <div className="summon-chips color-chips">
              {SUMMON_COLORS.map((color) => (
                <button
                  type="button"
                  key={color}
                  className={`chip${draft.color === color ? ' on' : ''}`}
                  onClick={() => update((record) => (record.color = color))}
                >
                  <i className={`swatch ${color}`} />
                  {SUMMON_COLOR_LABEL[color][lang]}
                </button>
              ))}
            </div>
          </div>
        </fieldset>

        <fieldset>
          <legend>{lang === 'en' ? 'Terrain' : '地形'}</legend>
          <div className="terrain-picker">
            {TERRAINS.map((id) => (
              <button
                type="button"
                key={id}
                className={`terrain-choice${(draft.terrain ?? 'plain') === id ? ' on' : ''}`}
                onClick={() => update((record) => (record.terrain = id))}
              >
                <img src={assetUrl(TERRAIN_ASSET[id])} alt="" loading="lazy" />
                <span>{lang === 'en' ? TERRAIN_LABEL[id].en : TERRAIN_LABEL[id].zh}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset>
          <legend>{lang === 'en' ? 'Location' : '地点'}</legend>
          <div className="location-current">
            {location ? (
              <>
                <img src={assetUrl(locationPlacementAsset(location, locationAsset(location)))} alt="" />
                <span className="location-current-name">{location}</span>
                <button type="button" className="mini" onClick={onToggleLocationPicker}>
                  {locationPickerOpen ? (lang === 'en' ? 'Close' : '收起') : lang === 'en' ? 'Change' : '更换'}
                </button>
                <button
                  type="button"
                  className="mini danger"
                  onClick={() =>
                    update((record) => {
                      delete record.location;
                      delete record.locationOffset;
                    })
                  }
                >
                  {lang === 'en' ? 'Clear' : '清除'}
                </button>
              </>
            ) : (
              <>
                <span className="location-current-empty">{lang === 'en' ? 'No location' : '未选择地点'}</span>
                <button type="button" className="mini" onClick={onToggleLocationPicker}>
                  {locationPickerOpen ? (lang === 'en' ? 'Close' : '收起') : lang === 'en' ? 'Pick' : '选择地点'}
                </button>
              </>
            )}
          </div>
          {locationPickerOpen && (
            <div className="location-picker">
              <button
                type="button"
                className={`location-choice${location ? '' : ' on'}`}
                onClick={() =>
                  update((record) => {
                    delete record.location;
                    delete record.locationOffset;
                  })
                }
              >
                <span className="location-none">×</span>
                <span>{lang === 'en' ? 'None' : '无'}</span>
              </button>
              {LOCATION_IDS.map((id) => (
                <button
                  type="button"
                  key={id}
                  className={`location-choice${location === id ? ' on' : ''}`}
                  title={id}
                  onClick={() => update((record) => (record.location = id))}
                >
                  <img src={assetUrl(locationPlacementAsset(id, locationAsset(id)))} alt="" loading="lazy" />
                  <span>{id}</span>
                </button>
              ))}
            </div>
          )}
          {location && (
            <div className="location-offset">
              <div className="row">
                <label className="field">
                  <span>dx</span>
                  <input
                    type="number"
                    value={draft.locationOffset?.dx ?? 0}
                    onChange={(e) =>
                      update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), dx: Number(e.target.value) || 0 }))
                    }
                  />
                </label>
                <label className="field">
                  <span>dy</span>
                  <input
                    type="number"
                    value={draft.locationOffset?.dy ?? 0}
                    onChange={(e) =>
                      update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), dy: Number(e.target.value) || 0 }))
                    }
                  />
                </label>
                <label className="field">
                  <span>scale</span>
                  <input
                    type="number"
                    step="0.05"
                    value={draft.locationOffset?.scale ?? 1}
                    onChange={(e) =>
                      update((record) => (record.locationOffset = { ...(record.locationOffset ?? {}), scale: Number(e.target.value) || 1 }))
                    }
                  />
                </label>
                <button type="button" className="mini" onClick={() => update((record) => { delete record.locationOffset; })}>
                  {lang === 'en' ? 'Reset' : '归位'}
                </button>
              </div>
              <p className="hint">
                {lang === 'en'
                  ? 'Position comes from the author PSD; these fields are a per-tile nudge in design px.'
                  : '位置取自作者 PSD「地点」组；这里只是单张板块的微调（设计画布像素）。'}
              </p>
            </div>
          )}
        </fieldset>

        <fieldset>
          <legend>{lang === 'en' ? 'Location trait' : '地点特性'}</legend>
          <div className="summon-chips">
            <button
              type="button"
              className={`chip${trait === '' ? ' on' : ''}`}
              onClick={() => update((record) => (record.traits = {}))}
            >
              {lang === 'en' ? 'None' : '无'}
            </button>
            <button
              type="button"
              className={`chip${trait === 'ambush' ? ' on' : ''}`}
              onClick={() => update((record) => (record.traits = { ambush: true }))}
            >
              <img src={assetUrl(TRAIT_ASSET.ambush)} alt="" />
              {lang === 'en' ? 'Ambush' : '伏击'}
            </button>
            <button
              type="button"
              className={`chip${trait === 'pursuit' ? ' on' : ''}`}
              onClick={() => update((record) => (record.traits = { pursuit: true }))}
            >
              <img src={assetUrl(TRAIT_ASSET.pursuit)} alt="" />
              {lang === 'en' ? 'Pursuit' : '追击'}
            </button>
          </div>
          <p className="hint">
            {lang === 'en' ? 'Ambush and pursuit are mutually exclusive.' : '伏击与追击二选一；都不选即无特性。'}
          </p>
        </fieldset>

        <fieldset ref={edgeSectionRef}>
          <legend>{lang === 'en' ? 'Edges' : '六条边'}</legend>
          <div className="edge-map-wrap">
            <div className="edge-map">
              <svg className="edge-map-hex" viewBox="0 0 604 690" preserveAspectRatio="none" aria-hidden="true">
                <polygon points="302,4 598,174.5 598,515.5 302,686 6,515.5 6,174.5" />
              </svg>
              {EDGE_IDS.map((index) => {
                const content = edges[index];
                const kind = edgeKind(index);
                const mid = edgeMidpoint(index);
                const filled = !!(content?.wall || content?.marker);
                return (
                  <button
                    type="button"
                    key={index}
                    className={[
                      'edge-node',
                      kind ?? '',
                      filled ? 'filled' : 'empty',
                      activeEdge === index ? 'on' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ left: `${(mid.x / DESIGN.width) * 100}%`, top: `${(mid.y / DESIGN.height) * 100}%` }}
                    title={edgeTitle(index, content, lang)}
                    aria-label={edgeTitle(index, content, lang)}
                    onClick={() => onSelectEdge(index)}
                  >
                    <EdgeThumb edge={index} content={content} lang={lang} />
                  </button>
                );
              })}
            </div>
            <div className="edge-map-labels">
              <span><i className="edge-key wall" />{lang === 'en' ? 'Lower 4: walls' : '下方四边：墙'}</span>
              <span><i className="edge-key summon" />{lang === 'en' ? 'Upper 2: summon tokens' : '上方两边：召唤标记'}</span>
            </div>
          </div>
          <div className="edge-editor-head">
            <b>{edgeLabelOf(activeEdge, lang)}</b>
            <span className="muted">
              {activeKind === 'wall'
                ? lang === 'en' ? 'Wall · city / ice / fire / wind' : '墙 · 城墙／冰／火／风'
                : lang === 'en' ? 'Summon token · blue 1 / green 1 / brown 1' : '召唤标记 · 蓝1／绿1／棕1'}
            </span>
          </div>
          <EdgeOptions edge={activeEdge} value={activeContent} lang={lang} onPick={onPickEdgeContent} />
          <p className="hint">
            {activeKind === 'wall'
              ? lang === 'en'
                ? 'Wall art has perspective, so it is only used on the four lower edges.'
                : '墙面素材带立面透视，放在上方两条边会占掉太多画面，所以只在下方四条边使用。'
              : lang === 'en'
                ? 'The upper edges only take the three “1” tokens that summon another hex tile.'
                : '上方两条边只放召唤其他六角格的三个「1」号标记。'}
          </p>
        </fieldset>

        <fieldset>
          <legend>{lang === 'en' ? 'Notes' : '备注'}</legend>
          <label className="field">
            <textarea
              rows={3}
              value={draft.notes ?? ''}
              placeholder={lang === 'en' ? 'Notes for this tile' : '这张板块的备注'}
              onChange={(e) => update((record) => (record.notes = e.target.value))}
            />
          </label>
        </fieldset>
      </div>
    </section>
  );
}
