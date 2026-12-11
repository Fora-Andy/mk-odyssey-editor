/**
 * 底部组合登记表：名望/声誉/召唤/宗派/蛛网。
 *
 * 2026-11-27 WP3：登记表不再只负责报警，也提供该组合的底部框；
 * 双召唤按 03 寒冰蜘蛛的纵向组合整体求解（两枚同 x、同基准宽度、上下排列）。
 */

import {
  boxForVisibleCenter,
  isInsideSafeCircle,
  unionBounds,
  visibleBoundsOf,
  type Box,
  type Point,
} from '../../core/geometry';

export interface BottomProfile {
  id: string;
  types: string[];
  summons?: number;
  source: string;
  /** 该已登记组合的底部框（未登记的组合不猜） */
  placements?: Record<string, Box>;
}

/** 单个召唤：沿用已验收位置（01 等）。 */
export const SINGLE_SUMMON_BOX: Box = { x: 133, y: 330, width: 57, height: 49 };

/** 双召唤：03 寒冰蜘蛛，两枚同 x、同宽、上下排列。 */
export const SUMMON_PAIR_BOXES: Box[] = [
  { x: 135, y: 309, width: 57, height: 49 },
  { x: 135, y: 354, width: 57, height: 50 },
];

/** 已登记组合的底部参考框（名望横幅 / 声誉 / 宗派 / 蛛网 / 召唤）。 */
const RENOWN_BOX: Box = { x: 169, y: 310, width: 119, height: 122 };
const REPUTATION_BOX: Box = { x: 260.5, y: 314, width: 71, height: 78 };
const SECT_BOX: Box = { x: 235, y: 293, width: 112, height: 112 };
/** 03 PSD 宗派2 的 quad（比 SECT_BOX 高 8px） */
const SECT_BOX_03: Box = { x: 234, y: 285, width: 112, height: 112 };
const WEB_BOX: Box = { x: 256, y: 345, width: 70, height: 69 };

export const BOTTOM_PROFILES: BottomProfile[] = [
  {
    id: 'renown+sect+web+summon2',
    types: ['renown', 'sect', 'web', 'summon'],
    summons: 2,
    source: '03 寒冰蜘蛛（PSD：宗派2 (234,285)、蛛网、上下双召唤）',
    placements: {
      renown: RENOWN_BOX,
      sect: SECT_BOX_03,
      web: WEB_BOX,
      'summon.0': SUMMON_PAIR_BOXES[0],
      'summon.1': SUMMON_PAIR_BOXES[1],
    },
  },
  {
    id: 'renown+summon1',
    types: ['renown', 'summon'],
    summons: 1,
    source: '01 鬼魂',
    placements: {
      renown: RENOWN_BOX,
      'summon.0': SINGLE_SUMMON_BOX,
    },
  },
  {
    id: 'renown+summon2',
    types: ['renown', 'summon'],
    summons: 2,
    source: '13 双头骷髅兵 / 03 寒冰蜘蛛（03 式上下排列）',
    placements: {
      renown: RENOWN_BOX,
      'summon.0': SUMMON_PAIR_BOXES[0],
      'summon.1': SUMMON_PAIR_BOXES[1],
    },
  },
  {
    id: 'renown+reputation',
    types: ['renown', 'reputation'],
    source: '18 恶饿鹅',
    placements: {
      renown: RENOWN_BOX,
      reputation: REPUTATION_BOX,
    },
  },
  {
    id: 'renown+sect+web',
    types: ['renown', 'sect', 'web'],
    source: '50 圣水蜘蛛',
    placements: {
      renown: RENOWN_BOX,
      sect: SECT_BOX,
      web: WEB_BOX,
    },
  },
  {
    id: 'renown+reputation+web',
    types: ['renown', 'reputation', 'web'],
    source: '59 护法',
    placements: {
      renown: RENOWN_BOX,
      reputation: REPUTATION_BOX,
      web: WEB_BOX,
    },
  },
];

/** 按实际集合匹配档位；返回 undefined 表示未登记。 */
export function matchBottomProfile(types: string[], summonCount: number): BottomProfile | undefined {
  return BOTTOM_PROFILES.find((p) => {
    const profileTypes = [...p.types].filter((t) => t !== 'summon');
    const actualTypes = types.filter((t) => t !== 'summon');
    if ([...profileTypes].sort().join('+') !== [...actualTypes].sort().join('+')) return false;
    if (p.types.includes('summon')) return (p.summons ?? 1) === summonCount;
    return true;
  });
}

/**
 * 声誉伴生图标使用手腕与拇指形成的左侧夹角，不追求把图标叠到拇指上。
 * 正声誉在手腕上方，负声誉在手腕下方；两者都在拇指列左侧。
 * 声誉本身由 adapter 置于更高图层，边缘相接时也不会遮住手部主体。
 */
export const REPUTATION_COMPANION_ANCHORS = {
  positive: { x: 286, y: 328 },
  negative: { x: 286, y: 380 },
} satisfies Record<string, Point>;
const REPUTATION_ENVELOPE_TOP = SUMMON_PAIR_BOXES[0].y;
const REPUTATION_ENVELOPE_BOTTOM = SUMMON_PAIR_BOXES[1].y + SUMMON_PAIR_BOXES[1].height;
const COMPANION_THUMB_LEFT_LIMIT = 290;

function solveReputationCompanion(
  iconId: string,
  positive: boolean,
  web = false,
): Box | undefined {
  const reputationId = `reward.reputation.${positive ? 1 : -1}`;
  const reputation = visibleBoundsOf(reputationId, REPUTATION_BOX);
  if (!reputation) return undefined;
  const target = positive
    ? REPUTATION_COMPANION_ANCHORS.positive
    : REPUTATION_COMPANION_ANCHORS.negative;
  const maximum = web ? 70 : 96;
  const minimum = web ? 54 : 72;

  // 尺寸优先；只允许在夹角锚点附近微调，不再用重叠率把图标拉向拇指。
  for (let size = maximum; size >= minimum; size -= 2) {
    let best: { box: Box; score: number } | undefined;
    for (let dx = -4; dx <= 4; dx += 2) {
      for (let dy = -4; dy <= 4; dy += 2) {
        const center = { x: target.x + dx, y: target.y + dy };
        if (center.x > COMPANION_THUMB_LEFT_LIMIT) continue;
        const box = boxForVisibleCenter(iconId, {
          width: size,
          height: web ? 69 * size / 70 : size,
        }, center);
        const companion = box && visibleBoundsOf(iconId, box);
        if (!box || !companion || !isInsideSafeCircle(companion)) continue;
        const union = unionBounds([reputation.rect, companion.rect]);
        if (!union || union.y < REPUTATION_ENVELOPE_TOP ||
          union.y + union.height > REPUTATION_ENVELOPE_BOTTOM ||
          union.height > REPUTATION_ENVELOPE_BOTTOM - REPUTATION_ENVELOPE_TOP) continue;
        const score = dx * dx + dy * dy;
        if (!best || score < best.score) best = { box, score };
      }
    }
    if (best) return best.box;
  }
  return undefined;
}

/** 按实际集合匹配底部组件；声誉组合由可见轮廓求解，不逐卡登记坐标。 */
export function resolveBottomProfile(
  types: string[],
  summonCount: number,
  reputation?: number,
  sectId?: string,
): BottomProfile | undefined {
  const has = (type: string) => types.includes(type);
  const rightCount = ['reputation', 'sect', 'web'].filter(has).length;
  if (rightCount > 2) return undefined;
  if (has('infamy')) return matchBottomProfile(types, summonCount);

  const placements: Record<string, Box> = {};
  if (has('renown')) placements.renown = RENOWN_BOX;
  if (has('reputation')) placements.reputation = REPUTATION_BOX;
  if (has('sect')) placements.sect = SECT_BOX;
  if (has('web')) placements.web = WEB_BOX;

  if (has('reputation') && (has('sect') || has('web'))) {
    const positive = (reputation ?? 0) > 0;
    const anchor = positive
      ? REPUTATION_COMPANION_ANCHORS.positive
      : REPUTATION_COMPANION_ANCHORS.negative;
    if (has('sect')) {
      const id = sectId ?? 'sect.element';
      placements.sect = solveReputationCompanion(id, positive)
        ?? centeredFallback(SECT_BOX, 72, anchor);
    }
    if (has('web')) {
      placements.web = solveReputationCompanion('web', positive, true)
        ?? centeredFallback(WEB_BOX, 54, anchor);
    }
    return {
      id: `auto:${types.join('+')}:${positive ? 'positive' : 'negative'}`,
      types,
      summons: summonCount || undefined,
      source: '2026-11-28 声誉手腕／拇指左夹角与双召唤 95px 包络（自动布局）',
      placements,
    };
  }

  const registered = matchBottomProfile(types, summonCount);
  if (registered) return registered;

  // 派系＋蛛网保留 03 的上下复合关系；有双召唤时上面的 registered 已命中完整 03 档。
  if (has('sect') && has('web')) placements.sect = SECT_BOX_03;

  const supported = types.every((type) =>
    ['renown', 'reputation', 'sect', 'web', 'summon'].includes(type),
  );
  if (!supported) return undefined;
  return {
    id: `auto:${types.join('+')}`,
    types,
    summons: summonCount || undefined,
    source: '2026-11-27 底部固定槽／派系蛛网复合布局',
    placements,
  };
}

function centeredFallback(template: Box, size: number, center: Point): Box {
  return {
    x: center.x - size / 2,
    y: center.y - size / 2,
    width: size,
    height: template.height * (size / template.width),
  };
}
