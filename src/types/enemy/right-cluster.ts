/**
 * 护甲右侧防御图标：固定可见尺寸 + 整簇平移（2026-12-11，第一步）。
 *
 * 2026-12-10 的版本按数量搜索尺寸（2 枚从 66 往下、3 枚从 60 往下），
 * 并用“最上面攻击能力的可见上沿 −3px”作为整块区域的水平下界；结果是同一枚图标
 * 会随数量/邻居变成 76.3 / 66 / 60 / 44。
 * 本轮把尺寸从求解器里拿出来：
 *   - 1／2／3 枚统一可见主体最长边 `RIGHT_DEFENCE_VISIBLE_SIZE`（初值 62px）；
 *   - 2 枚参考中心使用与左侧镜像的切线倾斜 `(289,101.5)/(322.5,122.5)`（左上→右下、
 *     中心距≈39.5px、斜率≈0.63）；1 枚与 3 枚仍用各自可见中心 / 作者三角，不受影响；
 *   - 只允许整簇平移（dx/dy），不再搜索 scale；
 *   - 与攻击能力的避让改为“真实可见形状重叠 ≤1%”，不再用一条横线把整个右侧切掉；
 *   - 固定尺寸 + 参考位置放不下时返回 undefined，由 adapter 报 LayoutIssue，
 *     不再静默回退到另一套尺寸；
 *   - 失败兜底仍使用固定尺寸 + 参考位置，预览不出现 76/85/44 之类的跳变。
 *
 * 尺寸一律按 `icon-shapes.json` 的真实可见像素（alpha > 8）计算，素材透明边不参与。
 */

import {
  circleGapOfBounds,
  isInsideSafeCircle,
  shapeCoveredRatio,
  shapeOverlapRatio,
  visibleBoundsOf,
  type Box,
  type Point,
  type VisibleBounds,
} from '../../core/geometry';
import { visibleTargetBox } from './defence-layout';

/** 右上角可移动区域（作者 2/3 防三角的并集，略留 1–2px）。 */
export const RIGHT_DEFENCE_AREA = {
  left: 248,
  right: 370,
  top: 48,
  bottom: 172,
};

/** 右侧防御统一可见主体最长边；作者要 60/66 时只改这一个常量。 */
export const RIGHT_DEFENCE_VISIBLE_SIZE = 62;
/** 2 枚防御允许作者原图式叠压；单对可见形状重叠上限。 */
export const RIGHT_DEFENCE_PAIR_OVERLAP = 0.45;
/** 与底部固定素材的可见主体重叠上限。 */
export const RIGHT_DEFENCE_OBSTACLE_OVERLAP = 0.01;
/** 防御压住攻击能力的可见面积上限（以攻击能力自身面积为分母）。 */
export const RIGHT_DEFENCE_ABILITY_OVERLAP = 0.01;
/** 距裁切圆的最小余量。 */
const EDGE_GAP = 2;

/** 只平移，不缩放：相对参考中心的搜索范围。 */
const OFFSET_X_LIMIT = 16;
const OFFSET_Y_UP = 48;
const OFFSET_Y_DOWN = 16;
const OFFSETS: Point[] = (() => {
  const out: Point[] = [];
  for (let dy = -OFFSET_Y_UP; dy <= OFFSET_Y_DOWN; dy += 1) {
    for (let dx = -OFFSET_X_LIMIT; dx <= OFFSET_X_LIMIT; dx += 1) {
      out.push({ x: dx, y: dy });
    }
  }
  // 先试不动的，再试移动最小的；同样距离优先不横移、优先向上。
  out.sort((a, b) => {
    const da = Math.abs(a.x) + Math.abs(a.y);
    const db = Math.abs(b.x) + Math.abs(b.y);
    if (da !== db) return da - db;
    if (Math.abs(a.x) !== Math.abs(b.x)) return Math.abs(a.x) - Math.abs(b.x);
    return a.y - b.y;
  });
  return out;
})();

export interface RightDefenceEntry {
  key: string;
  iconId: string;
  /** 当前可见中心；1／3 枚时作为参考中心。 */
  center: Point;
}

export interface RightDefenceOptions {
  /** 本轮不参与约束；保留给后续“护甲避让/作者 PSD”步骤。 */
  armour?: VisibleBounds;
  /** 右侧攻击能力的实际可见形状；防御簇不能压住它们。 */
  abilities?: { key: string; bounds: VisibleBounds }[];
  /** 底部固定素材（名望等），一般不参与，但保留避让。 */
  obstacles?: { key: string; bounds: VisibleBounds }[];
}

export interface RightDefencePlacement {
  key: string;
  iconId: string;
  box: Box;
  bounds: VisibleBounds;
}

export interface RightDefenceLayout {
  size: number;
  placements: RightDefencePlacement[];
}

const CACHE = new Map<string, RightDefenceLayout | null>();

/**
 * 两枚防御的参考中心：与左侧两枚**镜像对称**的作者排布（左上 → 右下，沿 token 切线倾斜）。
 *
 * 左侧两枚用的是 `RESIST_ANCHORS[2].map(mirror)`，可见中心即
 * `(172,101.5) / (138.5,122.5)`；镜像回右侧就是 `(289,101.5) / (322.5,122.5)`。
 * 中心距约 39.5px、斜率约 21/33.5≈0.63（与左侧相同），既贴着圆边切线又保持紧凑。
 * 2026-12-10 曾用 PSD 20 的同一水平线 `(283.5,115)/(328.5,116)`，用户复查认为
 * 右侧两枚也应像左侧一样自然倾斜，故改为本组参考中心。
 */
const PAIR_CENTERS: Point[] = [
  { x: 289, y: 101.5 },
  { x: 322.5, y: 122.5 },
];

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function cacheKey(entries: RightDefenceEntry[], options: RightDefenceOptions): string {
  const armour = options.armour?.rect;
  return [
    entries.map((entry) => `${entry.key}:${entry.iconId}@${round(entry.center.x)},${round(entry.center.y)}`).join('+'),
    armour ? `${round(armour.x)},${round(armour.y)},${round(armour.width)},${round(armour.height)}` : '-',
    (options.abilities ?? []).map((a) => `${a.key}:${round(a.bounds.rect.x)},${round(a.bounds.rect.y)},${round(a.bounds.rect.width)},${round(a.bounds.rect.height)}`).join('|'),
    (options.obstacles ?? []).map((o) => `${o.key}:${round(o.bounds.rect.x)},${round(o.bounds.rect.y)},${round(o.bounds.rect.width)},${round(o.bounds.rect.height)}`).join('|'),
  ].join('@');
}

function overlapsObstacle(bounds: VisibleBounds, obstacles?: RightDefenceOptions['obstacles']): boolean {
  for (const obstacle of obstacles ?? []) {
    if (shapeOverlapRatio(bounds, obstacle.bounds) > RIGHT_DEFENCE_OBSTACLE_OVERLAP) return true;
  }
  return false;
}

/**
 * 防御不能压住攻击能力：按真实可见形状算，分母是攻击能力自身面积。
 * 不再使用“最上面能力的 y 上沿 −3px”这种横线；横线会把右侧整块切掉，
 * 即使防御与能力在水平方向根本不重叠。
 */
function overlapsAbility(bounds: VisibleBounds, abilities?: RightDefenceOptions['abilities']): boolean {
  for (const ability of abilities ?? []) {
    if (shapeCoveredRatio(ability.bounds, bounds) > RIGHT_DEFENCE_ABILITY_OVERLAP) return true;
  }
  return false;
}

function insideArea(bounds: VisibleBounds): boolean {
  const r = bounds.rect;
  return r.x >= RIGHT_DEFENCE_AREA.left - 0.5
    && r.x + r.width <= RIGHT_DEFENCE_AREA.right + 0.5
    && r.y >= RIGHT_DEFENCE_AREA.top - 0.5
    && r.y + r.height <= RIGHT_DEFENCE_AREA.bottom + 0.5;
}

/** 1／3 枚用各自中心；2 枚用与左侧镜像的倾斜参考中心。 */
function referenceCenters(entries: RightDefenceEntry[]): Point[] {
  if (entries.length === 2) return PAIR_CENTERS;
  return entries.map((entry) => entry.center);
}

function validBounds(
  bounds: VisibleBounds | undefined,
  options: RightDefenceOptions,
): bounds is VisibleBounds {
  if (!bounds) return false;
  return isInsideSafeCircle(bounds)
    && circleGapOfBounds(bounds) >= EDGE_GAP
    && !overlapsObstacle(bounds, options.obstacles)
    && !overlapsAbility(bounds, options.abilities)
    && insideArea(bounds);
}

function layoutAtReferences(
  entries: RightDefenceEntry[],
  references: Point[],
  options: RightDefenceOptions,
): RightDefenceLayout | undefined {
  for (const offset of OFFSETS) {
    const placements: RightDefencePlacement[] = [];
    let ok = true;
    for (let index = 0; index < entries.length; index += 1) {
      const entry = entries[index];
      const reference = references[index];
      if (!reference) {
        ok = false;
        break;
      }
      const box = visibleTargetBox(
        entry.iconId,
        { x: reference.x + offset.x, y: reference.y + offset.y },
        RIGHT_DEFENCE_VISIBLE_SIZE,
      );
      const bounds = visibleBoundsOf(entry.iconId, box);
      if (!validBounds(bounds, options)) {
        ok = false;
        break;
      }
      placements.push({ key: entry.key, iconId: entry.iconId, box, bounds });
    }
    if (!ok) continue;

    // 2 枚允许作者原图式叠压；3 枚保留作者三角叠压，不额外加严。
    if (entries.length === 2) {
      const overlap = shapeOverlapRatio(placements[0].bounds, placements[1].bounds);
      if (overlap > RIGHT_DEFENCE_PAIR_OVERLAP + 1e-9) continue;
    }
    return { size: RIGHT_DEFENCE_VISIBLE_SIZE, placements };
  }
  return undefined;
}

/**
 * 失败兜底：固定尺寸 + 参考位置，不做约束检查。
 * 只用于预览；调用方必须同时 push LayoutIssue，导出会被 layoutIssues 拦住。
 */
export function layoutRightDefenceFallback(
  entries: RightDefenceEntry[],
): RightDefenceLayout | undefined {
  if (entries.length < 1 || entries.length > 3) return undefined;
  const references = referenceCenters(entries);
  const placements: RightDefencePlacement[] = [];
  for (let index = 0; index < entries.length; index += 1) {
    const entry = entries[index];
    const reference = references[index];
    if (!reference) return undefined;
    const box = visibleTargetBox(entry.iconId, reference, RIGHT_DEFENCE_VISIBLE_SIZE);
    const bounds = visibleBoundsOf(entry.iconId, box);
    if (!bounds) return undefined;
    placements.push({ key: entry.key, iconId: entry.iconId, box, bounds });
  }
  return { size: RIGHT_DEFENCE_VISIBLE_SIZE, placements };
}

/**
 * 右侧防御簇统一入口：接受 1～3 枚，固定可见尺寸，只搜索整簇平移。
 * 不包含任何 `attackAbility.*`；攻击能力不参与移动或缩放。
 */
export function layoutRightDefenceCluster(
  entries: RightDefenceEntry[],
  options: RightDefenceOptions = {},
): RightDefenceLayout | undefined {
  if (entries.length < 1 || entries.length > 3) return undefined;
  const key = cacheKey(entries, options);
  const cached = CACHE.get(key);
  if (cached !== undefined) return cached ?? undefined;

  const layout = entries.length === 2
    ? layoutAtReferences(entries, PAIR_CENTERS, options)
    : layoutAtReferences(entries, entries.map((entry) => entry.center), options);
  CACHE.set(key, layout ?? null);
  return layout;
}

/** 单测/调试用：清掉缓存。 */
export function clearRightDefenceCache(): void {
  CACHE.clear();
}
