/**
 * 召唤板块的**唯一图层清单**（display list）。
 *
 * 数组顺序 = Canvas 从底到顶的绘制顺序；`group` 决定它在 PSD 里的根组，
 * PSD 图层树由 `summonPsdLayerTree` 按同一份数组反转得到（见 export-psd.ts）。
 *
 * 这里集中了地形 / 地点 / 墙 / 召唤标记 / 特性的**元素选择、坐标、尺寸、旋转和顺序**。
 * 渲染器（`renderer.ts`）与 PSD 导出（`export-psd.ts`）都只遍历本清单，
 * 禁止在别处再抄一套地点坐标、墙坐标、标记公式或特性参数——
 * 否则会出现「编辑器显示一个位置、PSD 又是另一个位置」的双轨问题。
 */

import type { SummonTileRecord } from './types';
import { getFontLang } from '../fonts';
import { fallbackLocationScale, locationPlacement, locationPlacementAsset } from './location-layout';
import {
  MARKER_ASSET,
  MARKER_LABEL,
  TERRAIN_ASSET,
  TERRAIN_LABEL,
  TRAIT_ASSET,
  WALL_LABEL,
  cityWallPlacement,
  edgeKind,
  elementWallPlacement,
  isSummonMarkerId,
  locationAsset,
  normalizeWallId,
  terrainPlacement,
  traitPlacement,
  type MarkerId,
  type TerrainId,
  type TraitId,
} from './elements';
import { CX, CY, DESIGN, HEX_SIZE, markerDrawRect } from './geometry';

export interface SummonAssetStore {
  get(path: string): unknown;
}

/** 图片只需要宽高（Canvas 与 @napi-rs/canvas 的图片都满足） */
interface ImageLike {
  width: number;
  height: number;
}

/** PSD 根组的 id；`SUMMON_LAYER_GROUPS` 的数组顺序就是从 05 到 01（PSD 面板从上到下）。 */
type SummonLayerGroupId = 'trait' | 'lower' | 'middle' | 'marker' | 'terrain';

interface SummonLayerGroupDef {
  id: SummonLayerGroupId;
  /** Photoshop 里的根组名（含序号） */
  name: string;
  /** PSD 面板里从上到下的组序号（0 = 最上层） */
  psdIndex: number;
}

const SUMMON_LAYER_GROUPS: readonly SummonLayerGroupDef[] = [
  { id: 'trait', name: '05 地点特性', psdIndex: 0 },
  { id: 'lower', name: '04 下侧墙', psdIndex: 1 },
  { id: 'middle', name: '03 地点与左右墙', psdIndex: 2 },
  { id: 'marker', name: '02 召唤标记', psdIndex: 3 },
  { id: 'terrain', name: '01 地形', psdIndex: 4 },
];

/** 设计画布上的边的图层名前缀（与界面一致：0=右，顺时针） */
const EDGE_LAYER_PREFIX = {
  zh: ['右', '右下', '左下', '左', '左上', '右上'] as const,
  en: ['Right', 'Lower right', 'Lower left', 'Left', 'Upper left', 'Upper right'] as const,
};
function edgeLayerPrefix(edgeIndex: number): string {
  const names = getFontLang() === 'en' ? EDGE_LAYER_PREFIX.en : EDGE_LAYER_PREFIX.zh;
  return names[edgeIndex] ?? names[0];
}

/** 一个可独立光栅化的图层。`group` 为空 = 直接放 PSD 根（旧版整图）。 */
export interface SummonLayerSpec {
  /** 稳定 key（测试、报告、日志用） */
  key: string;
  /** PSD 图层名 */
  name: string;
  /** 所属 PSD 根组 */
  group?: SummonLayerGroupId;
  /** 素材路径（assets.get 的键） */
  asset: string;
  /** 已解析的素材；缺素材时 undefined */
  image?: ImageLike;
  /** 素材原始像素尺寸 */
  imageWidth: number;
  imageHeight: number;
  /** 绘制中心（设计画布坐标） */
  x: number;
  y: number;
  /** 绘制尺寸（设计画布像素） */
  width: number;
  height: number;
  /** 顺时针旋转角度（度） */
  rotationDeg: number;
  /** 水平镜像（现有素材都不需要，保留给渲染器同一套变换） */
  mirror: boolean;
  /** 素材缺失时的编辑器占位底色（只有地形会用到；PSD 导出遇到它会中止） */
  fill?: string;
  /** 旧版整图：整条记录只有这一层 */
  legacy?: boolean;
}

interface SummonLayerList {
  /** Canvas 从底到顶的绘制顺序 */
  layers: SummonLayerSpec[];
  warnings: string[];
}

function resolveImage(asset: string, assets: SummonAssetStore): ImageLike | undefined {
  return assets.get(asset) as ImageLike | undefined;
}

function terrainLabel(id: string): string {
  const label = TERRAIN_LABEL[id as TerrainId];
  if (!label) return id;
  return getFontLang() === 'en' ? label.en : label.zh;
}

/**
 * 把当前记录展开成全套图层。
 *
 * 只包含记录**实际选择**的元素：没选的地形以外内容不会生成空图层；
 * 已选择却缺素材 / 缺摆放数据时仍然给出与旧渲染器完全相同的 warnings（PSD 导出据此中止）。
 */
export function summonLayerSpecs(record: SummonTileRecord, assets: SummonAssetStore): SummonLayerList {
  const warnings: string[] = [];
  const layers: SummonLayerSpec[] = [];
  const useEnglish = getFontLang() === 'en';

  const pushWall = (edgeIndex: number) => {
    const edge = record.edges?.[edgeIndex];
    if (!edge?.wall) return;
    const wallId = normalizeWallId(edge.wall);
    const placement = wallId
      ? wallId === 'wall'
        ? cityWallPlacement(edgeIndex)
        : elementWallPlacement(wallId, edgeIndex)
      : undefined;
    if (!wallId || edgeKind(edgeIndex) !== 'wall' || !placement) {
      warnings.push(`不支持的墙或边：${edge.wall} / ${edgeIndex}`);
      return;
    }
    const wall = resolveImage(placement.asset, assets);
    if (!wall) {
      warnings.push(`缺少墙素材：${edge.wall}`);
      return;
    }
    layers.push({
      key: `edge-${edgeIndex}-wall`,
      name: `${edgeLayerPrefix(edgeIndex)} · ${useEnglish ? WALL_LABEL[wallId].en : WALL_LABEL[wallId].zh}`,
      group: edgeIndex === 1 || edgeIndex === 2 ? 'lower' : 'middle',
      asset: placement.asset,
      image: wall,
      imageWidth: wall.width,
      imageHeight: wall.height,
      // 城墙和元素墙均使用作者 PSD 原图、原始尺寸与坐标，禁止再次缩放、旋转或镜像。
      x: placement.x,
      y: placement.y,
      width: wall.width,
      height: wall.height,
      rotationDeg: 0,
      mirror: false,
    });
  };

  const pushMarker = (edgeIndex: number) => {
    const edge = record.edges?.[edgeIndex];
    if (!edge?.marker) return;
    if (edgeKind(edgeIndex) !== 'summon' || !isSummonMarkerId(edge.marker)) {
      warnings.push(`不支持的召唤标记或边：${edge.marker} / ${edgeIndex}`);
      return;
    }
    const asset = MARKER_ASSET[edge.marker as MarkerId];
    const marker = resolveImage(asset, assets);
    if (!marker) {
      warnings.push(`缺少标记素材：${edge.marker}`);
      return;
    }
    const rect = markerDrawRect(edgeIndex, marker.width, marker.height);
    layers.push({
      key: `edge-${edgeIndex}-marker`,
      name: `${edgeLayerPrefix(edgeIndex)} · ${useEnglish ? MARKER_LABEL[edge.marker as MarkerId].en : MARKER_LABEL[edge.marker as MarkerId].zh}`,
      group: 'marker',
      asset,
      image: marker,
      imageWidth: marker.width,
      imageHeight: marker.height,
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      rotationDeg: rect.rotate,
      mirror: false,
    });
  };

  const pushEdge = (edgeIndex: number) => {
    pushWall(edgeIndex);
    pushMarker(edgeIndex);
  };

  // 1 地形：作者 PSD「地形」组图层原样 1:1 摆放，只按出血六边形裁剪（禁止再次缩放/对齐）
  const terrainId = record.terrain ?? 'plain';
  const placementInfo = terrainPlacement(terrainId);
  const terrainAsset = TERRAIN_ASSET[terrainId as TerrainId] ?? TERRAIN_ASSET.plain;
  const terrain = resolveImage(terrainAsset, assets);
  if (!terrain) {
    warnings.push('缺少地形素材');
    layers.push({
      key: 'terrain',
      name: useEnglish ? `Terrain · ${terrainLabel(terrainId)}` : `地形 · ${terrainLabel(terrainId)}`,
      group: 'terrain',
      asset: terrainAsset,
      imageWidth: 0,
      imageHeight: 0,
      x: CX,
      y: CY,
      width: DESIGN.width,
      height: DESIGN.height,
      rotationDeg: 0,
      mirror: false,
      fill: '#7d8f4a',
    });
  } else if (placementInfo) {
    layers.push({
      key: 'terrain',
      name: useEnglish ? `Terrain · ${terrainLabel(terrainId)}` : `地形 · ${terrainLabel(terrainId)}`,
      group: 'terrain',
      asset: terrainAsset,
      image: terrain,
      imageWidth: terrain.width,
      imageHeight: terrain.height,
      x: placementInfo.x,
      y: placementInfo.y,
      width: terrain.width * (placementInfo.scale ?? 1),
      height: terrain.height * (placementInfo.scale ?? 1),
      rotationDeg: placementInfo.rotate ?? 0,
      mirror: false,
    });
  } else {
    // 没有作者数据时才兜底 cover 贴合，保证六边形不露白边
    warnings.push(`地形「${terrainId}」没有作者摆放数据，按覆盖贴合占位`);
    const scale = Math.max(HEX_SIZE.width / terrain.width, HEX_SIZE.height / terrain.height);
    layers.push({
      key: 'terrain',
      name: useEnglish ? `Terrain · ${terrainLabel(terrainId)}` : `地形 · ${terrainLabel(terrainId)}`,
      group: 'terrain',
      asset: terrainAsset,
      image: terrain,
      imageWidth: terrain.width,
      imageHeight: terrain.height,
      x: CX,
      y: CY,
      width: terrain.width * scale,
      height: terrain.height * scale,
      rotationDeg: 0,
      mirror: false,
    });
  }

  // 2 上方两边：只放召唤标记（蓝1/绿1/棕1），画在地点与墙的下层。
  pushEdge(5);
  pushEdge(4);

  // 3 地点 + 左右墙
  if (record.location) {
    const placement = locationPlacement(record.location);
    const assetPath = locationPlacementAsset(record.location, locationAsset(record.location));
    const loc = resolveImage(assetPath, assets);
    if (!loc) {
      warnings.push(`缺少地点素材：${record.location}`);
    } else {
      // 地点只认作者最终 PSD 的「地点」组：图层原图 1:1，x/y 直接取图层边界中心。
      // 禁止换回物料 PNG 后重新适配或反推缩放；locationOffset 仅是单张记录的显式微调。
      const offset = record.locationOffset ?? {};
      if (!placement) warnings.push(`地点「${record.location}」没有作者摆放数据，按居中占位`);
      const scale = (placement?.scale ?? fallbackLocationScale(loc, HEX_SIZE)) * (offset.scale ?? 1);
      layers.push({
        key: 'location',
        name: useEnglish ? `Location · ${record.location}` : `地点 · ${record.location}`,
        group: 'middle',
        asset: assetPath,
        image: loc,
        imageWidth: loc.width,
        imageHeight: loc.height,
        x: (placement?.x ?? CX) + (offset.dx ?? 0),
        y: (placement?.y ?? CY) + (offset.dy ?? 0),
        width: loc.width * scale,
        height: loc.height * scale,
        rotationDeg: placement?.rotate ?? 0,
        mirror: false,
      });
    }
  }
  pushEdge(0);
  pushEdge(3);

  // 4 左下 / 右下墙
  pushEdge(1);
  pushEdge(2);

  // 5 地点特性：完整使用作者 PSD「能力」组的原始像素、尺寸和中心坐标，不做二次变换。
  const traitId: TraitId | null = record.traits?.ambush ? 'ambush' : record.traits?.pursuit ? 'pursuit' : null;
  if (traitId) {
    const placement = traitPlacement(traitId);
    const asset = TRAIT_ASSET[traitId];
    const trait = resolveImage(asset, assets);
    if (!trait) {
      warnings.push('缺少特性素材');
    } else {
      layers.push({
        key: 'trait',
        name: useEnglish ? (traitId === 'ambush' ? 'Ambush' : 'Pursuit') : traitId === 'ambush' ? '伏击' : '追击',
        group: 'trait',
        asset,
        image: trait,
        imageWidth: trait.width,
        imageHeight: trait.height,
        x: placement.x,
        y: placement.y,
        width: trait.width,
        height: trait.height,
        rotationDeg: 0,
        mirror: false,
      });
    }
  }

  return { layers, warnings };
}

/** 旧版整图素材（记录里 `art.assetId` 指向的图片）；没有则 undefined。 */
export function legacyArtImage(record: SummonTileRecord, assets: SummonAssetStore): ImageLike | undefined {
  return record.art?.assetId ? resolveImage(record.art.assetId, assets) : undefined;
}

/**
 * 旧版整图：无法可靠拆回地形、地点、墙等原始组件，只生成一个 `旧版整图` 光栅图层。
 * 适配方式与编辑器预览相同（等比完整适配、居中），但不补白底（PSD 六边形外保持透明）。
 */
export function summonLegacyLayer(record: SummonTileRecord, assets: SummonAssetStore): SummonLayerSpec | undefined {
  const image = legacyArtImage(record, assets);
  if (!image || !record.art?.assetId) return undefined;
  const scale = Math.min(DESIGN.width / image.width, DESIGN.height / image.height);
  return {
    key: 'legacy',
    name: '旧版整图',
    asset: record.art.assetId,
    image,
    imageWidth: image.width,
    imageHeight: image.height,
    x: CX,
    y: CY,
    width: image.width * scale,
    height: image.height * scale,
    rotationDeg: 0,
    mirror: false,
    legacy: true,
  };
}

interface SummonPsdGroupPlan {
  /** PSD 根组名（含序号） */
  name: string;
  /**
   * 组内图层，**PSD 图层记录顺序 = 从底到顶**（Photoshop 面板显示时会反向，
   * 数组最后一项出现在面板最上面）。也就是 Canvas 的绘制顺序。
   */
  layers: SummonLayerSpec[];
}

interface SummonPsdLayerTree {
  /** 写进 PSD 的根组顺序 = 图层记录顺序 = 从底到顶（01 地形 → 05 地点特性） */
  groups: SummonPsdGroupPlan[];
  /** 没有 group 的图层（旧版整图）；同样是存储顺序 */
  ungrouped: SummonLayerSpec[];
  /** Photoshop 面板从上到下的扁平顺序（报告、测试、对照图用） */
  panelOrder: SummonLayerSpec[];
}

/**
 * PSD 图层树（**存储顺序**）。
 *
 * 作者 2026-12-05 用 Photoshop 实测纠正了之前的误判：
 * PSD / `ag-psd` 的 `children` 数组 = 图层记录顺序 = **从底到顶**，
 * 数组最后一项显示在 Photoshop 面板最上面（Photoshop 显示时会反向）。
 *
 * 因此这里必须直接沿用 Canvas 的绘制顺序（从底到顶），**不要反转**：
 * 根组 = 01 地形 → 05 地点特性，组内 = 先画的在下。
 * 需要「面板从上到下」时用 `panelOrder`（它是存储顺序的整体反向）。
 */
export function summonPsdLayerTree(layers: SummonLayerSpec[]): SummonPsdLayerTree {
  const groups = [...SUMMON_LAYER_GROUPS]
    .reverse()
    .map((group) => ({
      name: group.name,
      // 组内顺序 = Canvas 从底到顶 = PSD 存储顺序
      layers: layers.filter((layer) => layer.group === group.id),
    }))
    .filter((group) => group.layers.length > 0);
  const ungrouped = layers.filter((layer) => !layer.group);
  // 面板顺序 = 存储顺序整体反向；ungrouped 在 children 末尾 = 面板最上面
  const panelOrder = [...ungrouped].reverse().concat(
    [...groups].reverse().flatMap((group) => [...group.layers].reverse()),
  );
  return { groups, ungrouped, panelOrder };
}

/** 组 id → PSD 根组名（报告 / 测试用） */
export function summonLayerGroupName(id: SummonLayerGroupId): string {
  return SUMMON_LAYER_GROUPS.find((group) => group.id === id)?.name ?? id;
}
