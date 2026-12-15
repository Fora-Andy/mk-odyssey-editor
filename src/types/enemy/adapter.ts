/** 敌人记录 → 渲染视图模型（图标放置与数值）。 */

import { COLOR_HEX, DESIGN_SIZE } from '../../core/design';
import { getIcon } from '../../core/icons';
import { normalizeResistances } from '../../core/resistance';
import {
  numberBoundsOf,
  rectCoveredRatio,
  visibleBoundsOf,
  type Box,
} from '../../core/geometry';
import { renownDigitRect } from '../../core/renown';
import { normalizeReputation } from '../../core/reputation';
import type { AttackElement, Placement, EnemyRecord, EnemyViewModel } from '../../core/types';
import { ENEMY_TEMPLATE, columnLayout, type SlotBox } from './template';
import {
  ESCAPE_MAIN_ANCHOR,
  ESCAPE_SECOND_ANCHOR,
  RESIST_ANCHORS,
  type LayoutIssue,
} from './layout';
import { buildDefenceLayout, visibleTargetBox } from './defence-layout';
import {
  attackIconId,
  ATTACK_ICON_SCALE_FACTOR,
  fitAttackLayoutToCircle,
  genericAttackLayout,
  type AttackLayoutInput,
} from './attack-geometry';
import {
  auditRightAbilityFrames,
  solveRightAbilityLayout,
} from './ability-geometry';
import {
  layoutRightDefenceCluster,
  layoutRightDefenceFallback,
  RIGHT_DEFENCE_VISIBLE_SIZE,
  type RightDefenceEntry,
} from './right-cluster';
import { findAttackSignature } from './signature-profiles';
import {
  resolveBottomProfile,
  SINGLE_SUMMON_BOX,
  SUMMON_PAIR_BOXES,
  type BottomProfile,
} from './bottom-profiles';

const SUMMON_COLORS = ['green', 'brown', 'blue'];

/** 名望数字被遮挡的判定：可见形状与数字区的交集占形状面积的比例。 */
const RENOWN_DIGIT_OVERLAP = 0.01;
/** 右侧能力最终终审的跨区对象；求解器障碍与最终终审必须使用同一集合。 */
const CROSS_REGION_KEY = /^(?:armour(?:\.second)?|def\.\d+|fakeCity\..+|resist\.\d+|renown|infamy|reputation|sect|web)$/;
const RIGHT_ABILITY_KEY = /^attackAbility\.\d+$/;

function slot(key: string): SlotBox {
  const found = ENEMY_TEMPLATE.slots[key];
  if (found) return found;
  // 未知槽位给一个居中兜底，渲染时会报 warning
  return { x: 180, y: 180, width: 100, height: 100 };
}

/** 攻击图标的整体视觉倍率：在图标当前 renderScale 基础上再乘作者选定的倍率。 */
function attackPlacementRenderScale(element: AttackElement, iconId: string): number | undefined {
  const factor = ATTACK_ICON_SCALE_FACTOR[element];
  if (factor == null || factor === 1) return undefined;
  // summon 沿用图标的 0.8 原生缩放：0.8 × 1.25 = 1.0；其余图标从 1.0 起算。
  return (getIcon(iconId)?.renderScale ?? 1) * factor;
}

export interface AdapterResult {
  vm: EnemyViewModel;
  warnings: string[];
}

/** 1／2 枚召唤的纵向组合；3 枚以上返回 undefined（未标定，显式报告）。 */
export function summonBoxes(count: number): Box[] | undefined {
  if (count === 0) return [];
  if (count === 1) return [{ ...SINGLE_SUMMON_BOX }];
  if (count === 2) return SUMMON_PAIR_BOXES.map((box) => ({ ...box }));
  return undefined;
}

/** 3 枚以上召唤的手工兜底：同 x 向下续排。 */
function summonFallbackBoxes(count: number): Box[] {
  const base = SUMMON_PAIR_BOXES[0];
  return Array.from({ length: count }, (_, i) => ({
    x: base.x,
    y: base.y + i * 45,
    width: base.width,
    height: i === 0 ? base.height : SUMMON_PAIR_BOXES[1].height,
  }));
}

/**
 * 残骸（wreckage）：没有护甲/防御；攻击占「护甲位 + 左侧 3 个防御位」，攻击能力占
 * 「护甲右侧 3 个防御位」，名望在正下方中央（1/0/-1）。背景用共享渐变图。
 */
function buildWreckageViewModel(
  record: EnemyRecord,
  warnings: string[],
  layoutIssues: LayoutIssue[],
): AdapterResult {
  // 1) 常规布局（左右侧的攻击/攻击能力）：颜色换成绿色避免递归进入残骸分支。
  //    残骸的奖励区域仍使用常规敌人名望右侧的奖励位置，因此声誉/派系/蛛网不能从
  //    base 里滤掉；只删除随后会被替换的护甲、防御、名望与假城防槽位。
  const base = buildEnemyViewModel(
    {
      ...record,
      color: 'green',
      rewards: { ...record.rewards, renown: record.rewards.renown ?? 0 },
    },
    { skipRightCluster: true },
  );
  const placements = base.vm.placements.filter(
    (p) => !/^(armour|armour\.second|def\.\d+|resist\.\d+|renown|reward\.renown|fakeCity)/.test(p.key),
  );
  // 2) 残骸名望：蓝旗，底部中央，1/0/-1
  placements.push({
    key: 'renown',
    iconId: 'reward.renown.wreckage',
    x: 180,
    y: 327,
    width: 101,
    height: 99,
    value: String(record.rewards.renown ?? 0),
    z: 10,
  });
  // 3) 上方攻击/攻击能力（独立字段）：
  //    - 攻击能力全部在右侧，沿用原本右侧防御能力的 3 个位置（按数量自适应）；
  //    - 攻击数值放在中间和左边，尺寸尽量接近，按段数自适应。
  const topAttacks = (record.topAttacks ?? []).slice(0, 2);
  // 上方攻击只占上方空位（左上 + 中上），最多 2 段；左侧主位留给原本攻击
  const topAttackBoxes: Box[] = topAttacks.length >= 2
    ? [
        { x: 135, y: 60, width: 75, height: 91 },
        { x: 199, y: 42, width: 75, height: 91 },
      ]
    : [
        { x: 189, y: 48, width: 83, height: 88 },
      ];
  topAttacks.forEach((attack, index) => {
    const iconId = attackIconId(attack);
    const box = topAttackBoxes[index];
    if (!iconId || !box) return;
    const renderScale = attackPlacementRenderScale(attack.element, iconId);
    placements.push({
      key: `topAttack.${index}`,
      iconId,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      value: attack.element === 'summon' ? undefined : String(attack.value ?? 0),
      ...(renderScale === undefined ? {} : { renderScale }),
      z: 11,
    });
  });
  const topAbilities = (record.topAbilities ?? []).slice(0, 3);
  const topAbilityBoxes = RESIST_ANCHORS[topAbilities.length] ?? RESIST_ANCHORS[3];
  topAbilities.forEach((ability, index) => {
    const box = topAbilityBoxes[index];
    if (!box) return;
    if (!getIcon(ability)) {
      warnings.push(`缺少图标定义：${ability}（上方攻击能力 ${index}）`);
      return;
    }
    placements.push({
      key: `topAbility.${index}`,
      iconId: ability,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      z: 12,
    });
  });  return {
    vm: {
      ...base.vm,
      backgroundColor: COLOR_HEX.wreckage,
      backgroundAsset: 'enemy/wreckage/design.png',
      placements: placements.sort((a, b) => a.z - b.z),
      layoutIssues,
    },
    // 普通名望已被残骸蓝旗替换；base 中针对普通名望数字的保护提示不再适用。
    warnings: [...base.warnings.filter((w) => !w.includes('遮挡名望数字')), ...warnings],
  };
}
export interface BuildEnemyViewModelOptions {
  /** 残骸内部复用常规布局时关闭右侧防御簇统一排布，避免顶栏能力被误移。 */
  skipRightCluster?: boolean;
}

export function buildEnemyViewModel(
  record: EnemyRecord,
  options: BuildEnemyViewModelOptions = {},
): AdapterResult {
  const warnings: string[] = [];
  const layoutIssues: LayoutIssue[] = [];
  if (record.color === 'wreckage') {
    return buildWreckageViewModel(record, warnings, layoutIssues);
  }
  const issueKeys = new Set<string>();
  const manualLayout = record.layoutMode === 'manual';
  const pushIssue = (issue: LayoutIssue) => {
    const key = `${issue.key}|${issue.combination}|${issue.reason}`;
    if (issueKeys.has(key)) return;
    issueKeys.add(key);
    layoutIssues.push(issue);
  };
  const placements: Placement[] = [];
  /** 右侧防御簇（抗性／守卫／其它右防御）的 key；左侧城防与左侧能力不在其中。 */
  const rightDefenceKeys = new Set<string>();

  const add = (
    key: string,
    defaultIconId: string,
    box: Box,
    value?: string,
    z?: number,
    opacity?: number,
  ) => {
    const iconId = record.slotIcons?.[key] ?? defaultIconId;
    const icon = getIcon(iconId);
    if (!icon) {
      warnings.push(`缺少图标定义：${iconId}（槽位 ${key}）`);
      return;
    }
    if (icon.bakedValue != null && value != null && value !== icon.bakedValue) {
      warnings.push(
        `图标 ${iconId} 的数值已烘焙为 ${icon.bakedValue}，但记录为 ${value}（槽位 ${key}）`,
      );
    }
    // 布局只输出参考框；最终保比例尺寸统一由渲染器按素材实际宽高计算
    const placement: Placement = {
      key,
      iconId,
      x: box.x,
      y: box.y,
      width: box.width,
      height: box.height,
      value,
      opacity,
      z: z ?? 0,
    };
    placements.push(placement);
    return placement;
  };

  // 护甲（普通 / 遁逸；弱点仅用于旧数据读取）
  const isEscape = record.armour.variant === 'escape';
  add(
    'armour',
    'armour',
    isEscape ? ESCAPE_MAIN_ANCHOR : slot('armour'),
    String(record.armour.value),
    10,
  );
  if (record.armour.variant !== 'none') {
    if (record.armour.second == null) {
      warnings.push('遁逸/旧弱点数据缺少第二个护甲值');
    } else if (isEscape) {
      add(
        'armour.second',
        'armour',
        ESCAPE_SECOND_ANCHOR,
        String(record.armour.second),
        10,
        0.6,
      );
    } else {
      const hasOverride = record.overrides?.some((o) => o.key === 'armour.second');
      if (hasOverride) {
        add('armour.second', 'armour', slot('armour.second'), String(record.armour.second), 10);
      } else {
        pushIssue({
          key: 'armour.second',
          reason: '弱点双甲未标定（作者草稿不作为基准）',
          combination: 'weakness',
        });
        warnings.push('弱点双甲未标定，进入显式手工模式');
      }
    }
  }

  // 护甲两侧统一使用三角防御簇。右侧抗性、守卫、其它右防御共享队列，
  // 遁逸使用独立双槽和容量；黑夜之子与屏障继续按新归类迁移。
  const normalizedDefence: EnemyRecord['defence'] = {
    ...record.defence,
    resistances: normalizeResistances(record.defence.resistances),
    abilities: [...new Set([
      ...record.defence.abilities.filter((id) => id !== 'def.barrier'),
      ...record.attackAbilities.filter((id) => id === 'def.nightChild'),
    ])],
  };
  const effectiveBox = (key: string, base: Box): Box => {
    const override = record.overrides?.find((item) => item.key === key);
    return {
      x: override?.x ?? base.x,
      y: override?.y ?? base.y,
      width: override?.width ?? base.width,
      height: override?.height ?? base.height,
    };
  };
  const mainArmourBase = isEscape ? ESCAPE_MAIN_ANCHOR : slot('armour');
  const mainArmourOverride = record.overrides?.find((item) => item.key === 'armour');
  const mainArmourBox =
    record.layoutMode === 'manual'
      ? effectiveBox('armour', mainArmourBase)
      : isEscape
        ? effectiveBox('armour', mainArmourBase)
        : {
            // 普通护甲必须严格水平居中；纵坐标/尺寸沿用 PSD 规范化后的记录
            x: (461 - (mainArmourOverride?.width ?? mainArmourBase.width)) / 2,
            y: mainArmourOverride?.y ?? mainArmourBase.y,
            width: mainArmourOverride?.width ?? mainArmourBase.width,
            height: mainArmourOverride?.height ?? mainArmourBase.height,
          };
  const secondArmourBox = effectiveBox('armour.second', ESCAPE_SECOND_ANCHOR);
  const mainArmourNumber = numberBoundsOf(
    'armour',
    mainArmourBox,
    String(record.armour.value),
  );
  const secondArmourNumber = isEscape && record.armour.second != null
    ? numberBoundsOf('armour', secondArmourBox, String(record.armour.second))
    : undefined;
  const defenceLayout = buildDefenceLayout(normalizedDefence, {
    armourVariant: record.armour.variant,
    protectedNumbers: {
      left: mainArmourNumber ? [mainArmourNumber] : [],
      right: [
        ...(isEscape && mainArmourNumber ? [mainArmourNumber] : []),
        ...(secondArmourNumber ? [secondArmourNumber] : []),
      ],
    },
  });
  defenceLayout.issues.forEach((issue) => {
    pushIssue(issue);
    warnings.push(issue.reason);
  });
  defenceLayout.placements.forEach((placement) => {
    add(
      placement.key,
      placement.iconId,
      placement.box,
      placement.value,
      placement.z,
    );
    if (placement.side === 'right') rightDefenceKeys.add(placement.key);
  });

  // 屏障始终归入右侧全局攻击能力；待奖励框确定后再连同真实障碍一起求解。
  const attackAbilityIds = [...new Set([
    ...record.attackAbilities.filter((id) => id !== 'def.nightChild'),
    ...(record.defence.abilities.includes('def.barrier') ? ['def.barrier'] : []),
  ])];

  // 奖励
  if (record.rewards.renown != null) {
    add('renown', 'reward.renown', slot('renown'), String(record.rewards.renown), 60);
  }
  if (record.rewards.infamy != null) {
    add('infamy', 'reward.renown', slot('infamy'), String(record.rewards.infamy), 60);
  }
  const reputation = normalizeReputation(record.rewards.reputation);
  if (reputation != null) {
    const value = String(reputation);
    const variant = `reward.reputation.${value}`;
    if (getIcon(variant)) {
      // 声誉在派系／蛛网上层，伴生图标只能借夹角，不能覆盖手部主体。
      add('reputation', variant, slot('reputation'), value, 80);
    } else {
      warnings.push(`声誉 ${value} 缺少图片素材，已跳过`);
    }
  }
  if (record.rewards.sect) {
    // 派系高于蛛网、低于声誉。
    add('sect', record.rewards.sect, slot('sect'), undefined, 75);
  }
  if (record.rewards.spiderWebs != null) {
    add('web', 'web', slot('web'), undefined, 65);
  }

  // 卡片专属装饰/复合图标
  record.decorations?.forEach((d, i) => {
    const icon = getIcon(d.iconId);
    if (!icon) {
      warnings.push(`缺少装饰图标定义：${d.iconId}`);
      return;
    }
    placements.push({
      key: `decor.${i}`,
      iconId: d.iconId,
      x: d.x,
      y: d.y,
      width: d.width,
      height: d.height,
      value: d.value,
      opacity: d.opacity,
      z: 45,
    });
  });

  // 召唤：双召唤按 03 式纵向组合整体求解，不再读旧 summon.1 横向槽
  const summonCount = record.summons.length;
  const pairBoxes = summonBoxes(summonCount);
  if (summonCount > 2) {
    pushIssue({
      key: 'summon',
      reason: `召唤 ${summonCount} 枚：超出已标定的 1／2 枚组合`,
      combination: record.summons.map((s) => `${s.color}:${s.count}`).join('+'),
    });
    warnings.push(`召唤 ${summonCount} 枚：该组合未标定，按竖向续排兜底`);
  }
  const fallbackSummons = summonCount > 2 ? summonFallbackBoxes(summonCount) : undefined;
  record.summons.forEach((summon, i) => {
    const colorOk = SUMMON_COLORS.includes(summon.color);
    const countOk = summon.count === 0 || summon.count === 1;
    if (!colorOk || !countOk) {
      pushIssue({
        key: `summon.${i}`,
        reason: `召唤标记 ${summon.color}${summon.count} 不在 6 种白名单`,
        combination: `${summon.color}:${summon.count}`,
      });
      warnings.push(`召唤标记 ${summon.color}${summon.count} 不在 6 种白名单，已跳过`);
      return;
    }
    const box = pairBoxes?.[i] ?? fallbackSummons?.[i] ?? SINGLE_SUMMON_BOX;
    add(`summon.${i}`, `summon.token.${summon.color}.${summon.count}`, box, undefined, 70);
  });

  // 底部组合登记表：已登记组合提供实际框；未登记的集合显式报告
  const bottomTypes = [
    record.rewards.renown != null ? 'renown' : null,
    record.rewards.infamy != null ? 'infamy' : null,
    reputation != null ? 'reputation' : null,
    record.rewards.sect ? 'sect' : null,
    record.rewards.spiderWebs ? 'web' : null,
    ...record.summons.map(() => 'summon'),
  ].filter((x): x is string => !!x);
  const nonSummonBottom = bottomTypes.filter((t) => t !== 'summon');
  const needsBottomProfile = nonSummonBottom.length > 0 && bottomTypes.length > 1;
  const rightRewardCount = ['reputation', 'sect', 'web']
    .filter((type) => bottomTypes.includes(type)).length;
  const bottomProfile: BottomProfile | undefined = needsBottomProfile
    ? resolveBottomProfile(bottomTypes, summonCount, reputation, record.rewards.sect)
    : undefined;
  const combo = `${bottomTypes.join('+')}${summonCount ? `(summon×${summonCount})` : ''}`;
  if (rightRewardCount > 2) {
    const reason = `名望右侧 ${rightRewardCount} 项：声誉／派系／蛛网最多两项，禁止三项同时存在`;
    pushIssue({ key: 'bottom', reason, combination: combo });
    warnings.push(reason);
  } else if (needsBottomProfile && !bottomProfile) {
    pushIssue({ key: 'bottom', reason: `底部组合 ${combo} 未登记`, combination: combo });
    warnings.push(`底部组合 ${combo} 未登记`);
  }

  // 只有底部组件的数字区会约束攻击列；护甲、左右防御和右侧能力不属攻击障碍。
  // 这样左上 0／1／2／3 枚防御不会推动攻击，召唤等真实底部冲突仍可整组避让。
  const ignite = record.defence.abilities.includes('def.ignite');
  const byKey = new Map(record.overrides?.map((o) => [o.key, o]) ?? []);
  const resolvedBox = (p: Placement): Box => {
    const override = byKey.get(p.key);
    const base = bottomProfile?.placements?.[p.key] ?? p;
    return {
      x: override?.x ?? base.x,
      y: override?.y ?? base.y,
      width: override?.width ?? base.width,
      height: override?.height ?? base.height,
    };
  };

  // 右侧能力使用作者固定对称模板（倾斜第一项 + ±28°、全组同尺度、固定安全区）。
  const rightLayout = solveRightAbilityLayout(attackAbilityIds);
  rightLayout.issues.forEach(pushIssue);
  rightLayout.placements.forEach((placement) => {
    // 2026-11-28 作者新规则：安全区边缘允许被防御／奖励遮住一点点，能力图层放在防御之下。
    add(`attackAbility.${placement.index}`, placement.iconId, placement.box, undefined, 35);
  });

  const attackObstacles = placements.flatMap((p) => {
    if (!/^(summon\.\d+|renown|infamy|reputation|sect|web)$/.test(p.key)) return [];
    const override = byKey.get(p.key);
    if (override?.hidden) return [];
    const box = resolvedBox(p);
    const bounds = visibleBoundsOf(p.iconId, box);
    if (!bounds) return [];
    const digit = p.key === 'renown' || p.key === 'infamy'
      ? renownDigitRect(p.value, box)
      : numberBoundsOf(p.iconId, box, p.value ?? getIcon(p.iconId)?.bakedValue);
    return [{
      key: p.key,
      iconId: p.iconId,
      box,
      bounds,
      value: /^summon\.\d+$/.test(p.key) ? getIcon(p.iconId)?.bakedValue : undefined,
      numbers: digit ? [digit] : [],
    }];
  });

  // 攻击段：签名提供尺寸和起始位置；所有无覆盖 1／2／3 段仍须通过
  // 双段可见中心共线、真实凸包安全圆、重叠、数字保护及跨组件避障检查。
  const count = record.attacks.length;
  const attackSignature = findAttackSignature(record);
  const combination = record.attacks.map((a) => a.element).join('+');
  const attackInputs: AttackLayoutInput[] = record.attacks.map((a) => ({
    element: a.element,
    value: a.value,
  }));
  let attackBoxes: (Box | undefined)[] = [];
  const hasFullAttackOverride = count >= 1 && count <= 3 && record.attacks.every((_, i) => {
    const override = byKey.get(`attack.${i}`);
    return override && [override.x, override.y, override.width, override.height]
      .every((value) => typeof value === 'number');
  });

  if (hasFullAttackOverride) {
    // 完整的作者旧卡坐标是显式手工通道，不能因自动避障不适用而阻止旧卡导出。
    attackBoxes = record.attacks.map((_, i) => {
      const override = byKey.get(`attack.${i}`)!;
      return { x: override.x!, y: override.y!, width: override.width!, height: override.height! };
    });
  } else if (attackSignature) {
    const signatureBoxes = record.attacks.map((_, i) => attackSignature.boxes[i]);
    if (attackSignature.boxes.length < count) {
      pushIssue({
        key: 'attack',
        reason: `攻击签名 ${attackSignature.id} 的框数少于攻击段数`,
        combination,
      });
    }
    if (count >= 1 && count <= 3) {
      const fitted = fitAttackLayoutToCircle(attackInputs, signatureBoxes, { obstacles: attackObstacles });
      attackBoxes = fitted.boxes;
      fitted.issues.forEach(pushIssue);
    } else {
      attackBoxes = signatureBoxes;
    }
  } else if (count >= 1 && count <= 3) {
    const generic = genericAttackLayout(attackInputs, { obstacles: attackObstacles });
    attackBoxes = generic.boxes;
    generic.issues.forEach(pushIssue);
  } else if (count >= 4) {
    pushIssue({
      key: 'attack',
      reason: `攻击 ${count} 段组合未标定`,
      combination,
    });
    warnings.push(`攻击 ${count} 段：该组合未标定，全部保留，需手工布局`);
    const fallback = columnLayout(
      count,
      { x: 40, y: 130, width: 140, height: 240 },
      { width: 101, height: 123 },
    );
    attackBoxes = fallback;
  }

  record.attacks.forEach((atk, i) => {
    const iconId = attackIconId(atk);
    if (!iconId) {
      warnings.push(`未知攻击元素：${atk.element}（未标定该元素的单段锚点）`);
      return;
    }
    const box = attackBoxes[i];
    if (!box) return;
    const placed = add(`attack.${i}`, iconId, box, atk.value == null ? undefined : String(atk.value), 20);
    if (placed) {
      const renderScale = attackPlacementRenderScale(atk.element, placed.iconId);
      if (renderScale !== undefined) placed.renderScale = renderScale;
    }
    atk.abilities.forEach((ability, j) => {
      add(`attack.${i}.ability.${j}`, ability, slot(`attackAbility.${j}`), undefined, 50);
    });
  });

  // 2026-12-11 第一步：右侧防御簇（1～3 枚抗性/守卫/其它右防）固定可见尺寸，
  // 只允许整簇平移；攻击能力 attackAbility.* 完全不参与、不移动、不缩放。
  // 固定尺寸 + 参考位置放不下时必须报 LayoutIssue，不能再静默换成另一套框。
  let clusterBoxes = new Map<string, Box>();
  if (!options.skipRightCluster && !manualLayout && record.armour.variant === 'none') {
    const isHidden = (key: string) => byKey.get(key)?.hidden === true;
    const rightDefence = placements
      .filter((p) => rightDefenceKeys.has(p.key) && !isHidden(p.key))
      .flatMap((p) => {
        const bounds = visibleBoundsOf(p.iconId, p);
        return bounds ? [{ placement: p, bounds }] : [];
      })
      .sort((a, b) => a.bounds.center.y - b.bounds.center.y);
    const rightAbilities = placements
      .filter((p) => RIGHT_ABILITY_KEY.test(p.key) && !isHidden(p.key));
    if (rightDefence.length >= 1 && rightDefence.length <= 3) {
      const abilityBounds = rightAbilities.flatMap((p) => {
        const bounds = visibleBoundsOf(p.iconId, p);
        return bounds ? [{ key: p.key, bounds }] : [];
      });
      const entries: RightDefenceEntry[] = rightDefence.map(({ placement, bounds }) => ({
        key: placement.key,
        iconId: placement.iconId,
        center: bounds.center,
      }));
      const cluster = layoutRightDefenceCluster(entries, {
        armour: visibleBoundsOf(record.slotIcons?.armour ?? 'armour', mainArmourBox),
        abilities: abilityBounds,
        obstacles: attackObstacles.map((obstacle) => ({ key: obstacle.key, bounds: obstacle.bounds })),
      });
      if (cluster) {
        clusterBoxes = new Map(cluster.placements.map((placement) => [placement.key, placement.box]));
      } else {
        // 预览仍用固定尺寸 + 参考位置，避免出现 76/85/44 的第二种尺寸；
        // 但 layoutIssues 必须保留，导出/PSD/批量会因此中止。
        const fallback = layoutRightDefenceFallback(entries);
        if (fallback) {
          clusterBoxes = new Map(fallback.placements.map((placement) => [placement.key, placement.box]));
        }
        const reason = `右侧防御簇在固定可见尺寸 ${RIGHT_DEFENCE_VISIBLE_SIZE}px 下无法同时满足安全圆、区域和攻击能力避让`;
        pushIssue({
          key: 'defence.right',
          reason,
          combination: rightDefence.map(({ placement }) => placement.iconId).join('+'),
        });
        warnings.push(reason);
      }
    }
  }

  // 显式覆盖（最后应用；旧卡兼容只能走这里）
  //
  // 2026-11-28 WP1：自动模式下 attackAbility.* 的显式坐标一律不参与最终画面。
  // 求解器按自动框避障、override 又按另一套框渲染，会造成静默分裂；旧坐标保留在
  // 记录里不删除，切换 layoutMode='manual' 后才会生效并接受最终终审。
  const abilityOverrides = record.overrides?.filter((o) => RIGHT_ABILITY_KEY.test(o.key)) ?? [];
  if (abilityOverrides.some((o) => !o.hidden)) {
    if (manualLayout) {
      warnings.push('手工布局：右侧能力使用 attackAbility.* 显式坐标，未经过自动避障求解');
    } else {
      warnings.push('自动布局忽略 attackAbility.* 的显式坐标（需要旧卡坐标请在表单勾选手工布局）');
    }
  }
  const filtered = placements
    .filter((p) => !byKey.get(p.key)?.hidden)
    .map((p) => {
      const isAbility = RIGHT_ABILITY_KEY.test(p.key);
      const o = isAbility && !manualLayout ? undefined : byKey.get(p.key);
      const profileBox = bottomProfile?.placements?.[p.key];
      const base = profileBox ?? p;
      // 自动模式下，右侧防御簇统一排布优先于旧的 resist/def/ability 覆盖坐标；
      // 手工模式保留显式坐标（clusterBoxes 只在自动模式生成）。
      const clusterBox = clusterBoxes.get(p.key);
      const igniteArmour = ignite && p.key === 'armour';
      const styleOverride = record.numberStyleOverrides?.[p.key];
      const icon = getIcon(p.iconId);
      const guardNegative = p.iconId === 'def.guard'
        && p.value != null
        && Number(p.value) < 0;
      const numberStyle = styleOverride && icon?.number
        ? { ...icon.number, ...styleOverride }
        : guardNegative && icon?.number
          // 2026-12-10：错误烘焙版删除后，负数守卫仍保持点燃红 #FB493B。
          ? { ...icon.number, color: '#FB493B' }
          : undefined;
      const width = clusterBox?.width ?? o?.width ?? base.width;
      const height = clusterBox?.height ?? o?.height ?? base.height;
      const centerArmour = p.key === 'armour' && !isEscape && !manualLayout;
      const x = centerArmour ? (461 - width) / 2 : (clusterBox?.x ?? o?.x ?? base.x);
      const y = clusterBox?.y ?? o?.y ?? base.y;
      // 城防/无城防的旧卡 override 可能沿用城墙 99×99；统一按可见大小 70 归一，保留中心。
      const cityBox = p.iconId === 'def.city' || p.iconId === 'def.noCity'
        ? visibleTargetBox(p.iconId, { x: x + width / 2, y: y + height / 2 })
        : undefined;
      return {
        ...p,
        iconId: igniteArmour ? 'armour.ignite' : p.iconId,
        x: cityBox?.x ?? x,
        y: cityBox?.y ?? y,
        width: cityBox?.width ?? width,
        height: cityBox?.height ?? height,
        opacity: o?.opacity ?? p.opacity,
        numberStyle,
      };
    });

  // ---- 底部：名望数字保护 + 组合重叠 ----
  const renown = filtered.find((p) => p.key === 'renown');
  const digitRect = renown ? renownDigitRect(renown.value, renown) : undefined;
  if (renown && digitRect) {
    for (const p of filtered) {
      const isSummon = /^summon\.\d+$/.test(p.key);
      const isAbility = /^attackAbility\.\d+$/.test(p.key);
      const isRightReward = p.key === 'reputation' || p.key === 'sect' || p.key === 'web';
      if (!isSummon && !isAbility && !isRightReward) continue;
      const bounds = visibleBoundsOf(p.iconId, p);
      if (!bounds) continue;
      if (rectCoveredRatio(bounds, digitRect) > RENOWN_DIGIT_OVERLAP) {
        pushIssue({
          key: 'bottom',
          reason: `${p.key} 遮挡名望数字 ${renown.value}`,
          combination: `${renown.value}|${p.key}`,
        });
        warnings.push(`${p.key} 遮挡名望数字 ${renown.value}`);
      }
    }
  }

  // 底部组合：已知层叠保留；名望与召唤交给数字区判定，其余未登记重叠明确报告
  const BOTTOM_KEY = /^(renown|infamy|reputation|sect|web|summon\.\d+)$/;
  const BOTTOM_OVERLAP_WHITELIST = new Set([
    'renown|reputation',
    'renown|sect',
    'sect|web',
    'renown|web',
    'reputation|sect',
    'reputation|web',
  ]);
  const bottom = filtered.filter((p) => BOTTOM_KEY.test(p.key));
  for (let i = 0; i < bottom.length; i += 1) {
    for (let j = i + 1; j < bottom.length; j += 1) {
      const a = bottom[i];
      const b = bottom[j];
      const pair = [a.key, b.key].sort().join('|');
      if (BOTTOM_OVERLAP_WHITELIST.has(pair)) continue;
      // 名望 + 召唤：只按数字区判定（横幅边缘的合理遮挡允许保留）
      if (a.key === 'renown' && b.key.startsWith('summon.')) continue;
      if (b.key === 'renown' && a.key.startsWith('summon.')) continue;
      const ix = Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x));
      const iy = Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
      const inter = ix * iy;
      if (inter <= 0) continue;
      if (inter <= Math.min(a.width * a.height, b.width * b.height) * 0.25) continue;
      const combo = `${a.key}+${b.key}`;
      pushIssue({ key: 'bottom', reason: `底部组合 ${combo} 未标定`, combination: combo });
      warnings.push(`底部组合 ${combo} 未标定，存在重叠`);
    }
  }

  // ---- 右侧能力：对**最终生效框**做统一终审（中轴、顺序、红圈、相互、跨区）----
  // 自动模式下最终框由求解器产生；手工模式下可能来自 overrides。两者都必须在这里复检，
  // 不得只检查求解器输出而渲染另一套坐标。
  const rightAbilities = filtered.filter((p) => RIGHT_ABILITY_KEY.test(p.key));
  const crossTargets = filtered.filter((p) => CROSS_REGION_KEY.test(p.key));
  const finalAbilityIssues = auditRightAbilityFrames(
    rightAbilities.map((p) => ({
      key: p.key,
      iconId: p.iconId,
      index: Number(p.key.slice('attackAbility.'.length)),
      box: { x: p.x, y: p.y, width: p.width, height: p.height },
    })),
    {
      obstacles: crossTargets.flatMap((target) => {
        const bounds = visibleBoundsOf(target.iconId, target);
        return bounds ? [{ key: target.key, bounds }] : [];
      }),
      combination: rightAbilities.map((p) => p.iconId).join('+'),
    },
  );
  for (const issue of finalAbilityIssues) {
    pushIssue(issue);
    if (!warnings.includes(issue.reason)) warnings.push(issue.reason);
  }

  return {
    vm: {
      size: DESIGN_SIZE,
      backgroundColor: COLOR_HEX[record.color],
      baseAssetId: record.art?.assetId,
      baseRect: { x: 0, y: 0, width: DESIGN_SIZE, height: DESIGN_SIZE },
      baseTransform: record.art
        ? {
            offsetX: record.art.offsetX ?? 0,
            offsetY: record.art.offsetY ?? 0,
            scale: record.art.scale ?? 1,
            feather: record.art.feather ?? 0,
          }
        : undefined,
      placements: filtered.sort((a, b) => a.z - b.z),
      layoutIssues,
    },
    warnings,
  };
}
