/**
 * 统一记录模型（敌人）——施工单 §5.1。
 * 所有字段区分“空值”与显式 0；缺省用 undefined，不用 0 代替。
 */

import type { NumberStyle } from './icons';

export type EnemyColor = 'green' | 'brown' | 'purple' | 'gray' | 'red' | 'wreckage';

/** 召唤物颜色：敌人五色 + 蓝/白 */
export type SummonColor = Exclude<EnemyColor, 'wreckage'> | 'blue' | 'white';

export type AttackElement = 'physical' | 'ice' | 'fire' | 'poison' | 'mental' | 'attribute' | 'coldfire' | 'summon' | 'vokar';

/** 召唤攻击的“类型”是同一层级：控偶 / 绿 / 棕 / 紫 / 灰 / 红 / 白。 */
export type SummonAttackType = 'contraption' | 'green' | 'brown' | 'purple' | 'gray' | 'red' | 'white';
/** @deprecated 旧的“颜色 + 类型”两字段模型，仅用于旧项目迁移。 */
type SummonAttackColor = Exclude<SummonAttackType, 'contraption'>;
/** @deprecated 旧的“颜色 + 类型”两字段模型。 */
type SummonAttackKind = 'contraption';

/** 普通（旧称单甲，none） / 遁逸（高低两值） / 弱点（仅旧数据兼容，编辑器不再提供）。 */
type ArmourVariant = 'none' | 'escape' | 'weakness';

export interface AttackEntry {
  element: AttackElement;
  /** 沃卡里攻击没有数值（攻击能力由骰子决定），此时为 undefined */
  value?: number;
  /** 只作用于本段的攻击能力（icon id） */
  abilities: string[];
  /** 括号内的附加说明（如「去除1手牌创伤」），只作展示/备注 */
  modifier?: string;
  /** 召唤攻击的单一类型；仅 element === 'summon' */
  summonType?: SummonAttackType;
  /** @deprecated 旧模型；载入时迁移到 summonType */
  summonColor?: SummonAttackColor;
  /** @deprecated 旧模型；载入时迁移到 summonType */
  summonKind?: SummonAttackKind;
}

interface ArmourSpec {
  value: number;
  variant: ArmourVariant;
  /** 遁逸/弱点的第二个数值（低值或高值，按卡面语义记录） */
  second?: number;
}

interface DefenceSpec {
  /** 抗性 icon id，有序 */
  resistances: string[];
  cityDefence?: number;
  fakeCityDefence?: boolean;
  guard?: number;
  /** 其他防御能力 icon id（屏障/感知/毅力/耐药性/贪婪/黑夜之子/自毁…） */
  abilities: string[];
}

interface RewardSpec {
  renown?: number;
  reputation?: number;
  infamy?: number;
  /** 宗派 icon id */
  sect?: string;
  spiderWebs?: number;
}

export interface SummonEntry {
  color: SummonColor;
  count: number;
}

interface ArtSpec {
  /** 资产 id（public/assets 下的相对路径，或 upload:<id>） */
  assetId: string;
  /** 上传图片的 dataURL（原型阶段随项目保存） */
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
  /** 边缘羽化宽度（设计像素），0/缺省 = 硬边 */
  feather?: number;
}

/** 对某个图标槽位的显式覆盖（复刻既有卡时使用） */
export interface PlacementOverride {
  key: string;
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  hidden?: boolean;
  opacity?: number;
}

/** 卡片专属装饰/复合图标（如瘴气攻击旁的创伤+箭头） */
interface DecorationSpec {
  iconId: string;
  x: number;
  y: number;
  width: number;
  height: number;
  value?: string;
  opacity?: number;
}

interface OutputSpec {
  fileName?: string;
  enabled: boolean;
}

export interface EnemyRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  name: string;
  kind: 'enemy';
  color: EnemyColor;
  templateId: string;
  templateVersion: number;
  /** 非图面字段 */
  quantity?: number;
  armour: ArmourSpec;
  /** 有序攻击段；不得只存“总攻击” */
  attacks: AttackEntry[];
  /** 作用于全部攻击段的攻击能力（icon id） */
  attackAbilities: string[];
  /** 残骸：位于上方的攻击（与常规 attacks 的结算时点不同） */
  topAttacks?: AttackEntry[];
  /** 残骸：位于上方的攻击能力 */
  topAbilities?: string[];
  defence: DefenceSpec;
  rewards: RewardSpec;
  summons: SummonEntry[];
  art?: ArtSpec;
  overrides?: PlacementOverride[];
  /** 卡片专属装饰/复合图标 */
  decorations?: DecorationSpec[];
  /** 指定槽位使用哪个图标（如名望金色版 reward.renown.gold） */
  slotIcons?: Record<string, string>;
  /** 逐卡微调数字样式（字号/偏移/颜色等），键为放置 key */
  numberStyleOverrides?: Record<string, Partial<NumberStyle>>;
  output?: OutputSpec;
  notes?: string;
  /** auto=未标定组合阻止导出；manual=作者确认后允许导出 */
  layoutMode?: 'auto' | 'manual';
}

/** 渲染视图模型：已展开的图标放置 */
export interface Placement {
  key: string;
  iconId: string;
  /** 目标矩形（设计画布 461 坐标系） */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 图标上的数字文本（无则 undefined） */
  value?: string;
  /** 仅本次放置的视觉缩放覆盖；缺省回退到 IconDef.renderScale（缺省 1） */
  renderScale?: number;
  /** 逐卡覆盖后的数字样式（缺省用图标定义里的） */
  numberStyle?: NumberStyle;
  opacity?: number;
  z: number;
  /** 有烘焙贴图时也强制走代码绘制（例如点燃要红色数字） */
  skipBaked?: boolean;
}

export interface EnemyViewModel {
  size: number;
  backgroundColor: string;
  baseAssetId?: string;
  /** 残骸专用：设计区背景图（渐变），缺省用 backgroundColor 填充 */
  backgroundAsset?: string;
  baseRect: { x: number; y: number; width: number; height: number };
  /** 底图变换（新敌人图片：拖拽/缩放/羽化） */
  baseTransform?: { offsetX: number; offsetY: number; scale: number; feather: number };
  placements: Placement[];
  /** 结构化布局问题（未标定组合、超限等） */
  layoutIssues?: { key: string; iconId?: string; reason: string; combination: string }[];
}

