import type { EnemyRecord } from '../core/types';

/**
 * 首批种子数据（黄金样本）。
 * 数据权威：作者最新修订 > 事实表快照（2026-11-17）> PSD 卡面。
 * 01 鬼魂：作者 2026-11-25 口述——护甲 4（事实表 5）、名望 2（事实表 3）。
 * 13/18/89：按事实表；PSD 卡面与事实表不一致处写在备注里，待作者裁定。
 *
 * 2026-11-28 WP1：attackAbility.* 的旧 PSD 坐标不再覆盖自动布局（否则求解器按 A 框
 * 避障、最终按 B 框渲染）。旧坐标仍完整保留在 src/data/overrides.json，需要时把记录
 * 设为 layoutMode='manual' 再显式选用；种子记录只保留与右侧能力无关的覆盖。
 */
export const GHOST: EnemyRecord = {
  schemaVersion: 1,
  id: 'enemy-01',
  number: '01',
  name: '鬼魂',
  kind: 'enemy',
  color: 'green',
  templateId: 'enemy-v1',
  templateVersion: 1,
  quantity: 2,
  armour: { value: 4, variant: 'none' },
  attacks: [{ element: 'physical', value: 2, abilities: [] }],
  attackAbilities: ['ability.fast'],
  defence: { resistances: ['ice', 'fire'], abilities: [] },
  rewards: { renown: 2 },
  summons: [{ color: 'green', count: 0 }],
  art: { assetId: 'enemy/base/01_ghost.png' },
  overrides: [
    { key: 'armour', x: 166, y: 39, width: 123, height: 118 },
    { key: 'attack.0', x: 45, y: 173, width: 101, height: 123 },
    { key: 'resist.0', x: 248, y: 64, width: 82, height: 75 },
    { key: 'resist.1', x: 277, y: 79, width: 91, height: 87 },
    { key: 'renown', x: 169, y: 310, width: 119, height: 122 },
    { key: 'summon.0', x: 133, y: 330, width: 57, height: 49 },
  ],
  output: { fileName: '01_鬼魂.png', enabled: true },
  notes: '作者修订：护甲 4、名望 2；卡面六角=绿0召唤；迅捷=展翼飞鸟；双抗=冰/火。',
};

export const SKELETON_TWINS: EnemyRecord = {
  schemaVersion: 1,
  id: 'enemy-13',
  number: '13',
  name: '双头骷髅兵',
  kind: 'enemy',
  color: 'green',
  templateId: 'enemy-v1',
  templateVersion: 1,
  armour: { value: 6, variant: 'none' },
  attacks: [
    { element: 'fire', value: 1, abilities: [] },
    { element: 'ice', value: 1, abilities: [] },
  ],
  attackAbilities: [],
  defence: { resistances: [], fakeCityDefence: true, abilities: [] },
  rewards: { renown: 4 },
  summons: [{ color: 'blue', count: 0 }],
  art: { assetId: 'enemy/base/13.png' },
  overrides: [
    { key: 'armour', x: 166, y: 39, width: 123, height: 118 },
    { key: 'attack.0', x: 33, y: 131, width: 127, height: 131 },
    { key: 'attack.1', x: 34, y: 212, width: 127, height: 131 },
    { key: 'fakeCity.noCity', x: 142, y: 71, width: 74, height: 74 },
    { key: 'renown', x: 169, y: 310, width: 119, height: 122 },
    { key: 'summon.0', x: 134, y: 330, width: 57, height: 49 },
  ],
  slotIcons: { renown: 'reward.renown.gold' },
  output: { fileName: '13_双头骷髅兵.png', enabled: true },
  notes: '事实表护甲 6；PSD 卡面数字为 5，待作者裁定。攻击自上而下=火焰1、寒冰1；红叉城墙=虚设城防。',
};

export const HUNGRY_GOOSE: EnemyRecord = {
  schemaVersion: 1,
  id: 'enemy-18',
  number: '18',
  name: '恶饿鹅',
  kind: 'enemy',
  color: 'green',
  templateId: 'enemy-v1',
  templateVersion: 1,
  armour: { value: 2, variant: 'none' },
  attacks: [
    { element: 'physical', value: 2, abilities: [] },
    { element: 'physical', value: 2, abilities: [] },
    { element: 'physical', value: 2, abilities: [] },
  ],
  attackAbilities: ['ability.brutal', 'ability.assassinate'],
  defence: { resistances: [], guard: 2, abilities: [] },
  rewards: { renown: 2, reputation: 2 },
  summons: [],
  art: { assetId: 'enemy/base/18.png' },
  overrides: [
    { key: 'armour', x: 166, y: 39, width: 123, height: 118 },
    { key: 'attack.0', x: 63, y: 113, width: 80, height: 98 },
    { key: 'attack.1', x: 40, y: 189, width: 80, height: 98 },
    { key: 'attack.2', x: 66, y: 265, width: 80, height: 98 },
    { key: 'def.0', x: 271, y: 101, width: 34, height: 44 },
    { key: 'renown', x: 169, y: 310, width: 119, height: 122 },
    { key: 'reputation', x: 257, y: 310, width: 94, height: 96 },
  ],
  slotIcons: { renown: 'reward.renown.gold' },
  output: { fileName: '18_恶饿鹅.png', enabled: true },
  notes: '作者裁定：promo 特例，全数值 2（甲2/攻2×3/名望2/守卫2/声誉+2），不补召唤。声誉图标暂为烘焙 +2。',
};

export const NEWBIE: EnemyRecord = {
  schemaVersion: 1,
  id: 'enemy-89',
  number: '89',
  name: '菜鸟',
  kind: 'enemy',
  color: 'gray',
  templateId: 'enemy-v1',
  templateVersion: 1,
  armour: { value: 6, variant: 'none' },
  attacks: [{ element: 'physical', value: 2, abilities: [] }],
  attackAbilities: ['ability.timid'],
  defence: { resistances: ['physical'], abilities: [] },
  rewards: { renown: 4 },
  summons: [],
  art: { assetId: 'enemy/base/89.png' },
  overrides: [
    { key: 'armour', x: 169, y: 35, width: 123, height: 118 },
    { key: 'attack.0', x: 40, y: 181, width: 101, height: 123 },
    { key: 'resist.0', x: 268, y: 71, width: 63, height: 62 },
    { key: 'renown', x: 169, y: 310, width: 119, height: 122 },
  ],
  slotIcons: { renown: 'reward.renown.gold' },
  output: { fileName: '89_菜鸟.png', enabled: true },
  notes: '作者定稿：甲 7→6、名望 5→4（事实表 6/4）；PSD 卡面护甲显示 4，待作者裁定。',
};

export const HOLY_WATER_SPIDER: EnemyRecord = {
  schemaVersion: 1,
  id: 'enemy-50',
  number: '50',
  name: '圣水蜘蛛',
  kind: 'enemy',
  color: 'brown',
  templateId: 'enemy-v1',
  templateVersion: 1,
  armour: { value: 6, variant: 'escape', second: 12 },
  attacks: [{ element: 'poison', value: 1, abilities: [] }],
  attackAbilities: [],
  defence: { resistances: ['fire'], abilities: ['def.resistant'] },
  rewards: { renown: 3, sect: 'sect.element', spiderWebs: 1 },
  summons: [],
  art: { assetId: 'enemy/base/50.png' },
  overrides: [
    { key: 'armour', x: 145, y: 39, width: 123, height: 118 },
    { key: 'armour.second', x: 224, y: 64, width: 84, height: 81, opacity: 0.6 },
    { key: 'attack.0', x: 35, y: 114, width: 145, height: 155 },
    { key: 'resist.0', x: 279, y: 81, width: 66, height: 64 },
    { key: 'def.0', x: 308, y: 84, width: 67, height: 67 },
    { key: 'renown', x: 169, y: 310, width: 119, height: 122 },
    { key: 'sect', x: 235, y: 293, width: 112, height: 112 },
    { key: 'web', x: 256, y: 345, width: 70, height: 69 },
  ],
  decorations: [
    { iconId: 'def.contraption', x: 63, y: 263, width: 82, height: 84 },
    { iconId: 'wound', x: 55, y: 200, width: 38, height: 53 },
    { iconId: 'arrow', x: 38, y: 180, width: 36, height: 46 },
  ],
  slotIcons: { renown: 'reward.renown.gold' },
  numberStyleOverrides: {
    // 50 的 Armour 文本层比 01 小；按卡面实测收小
    armour: { fontSize: 64.4 },
    'armour.second': { fontSize: 64.4 },
  },
  output: { fileName: '50_圣水蜘蛛.png', enabled: true },
  notes:
    '遁逸 6/12（第二枚盾 0.6 透明）；火抗 + 耐药性；瘴气攻击 1 目前为烘焙图标（含紫色 1）；控偶齿轮、创伤+箭头、元素宗派、蜘蛛网为装饰/复合图标。',
};

export const ENEMIES: EnemyRecord[] = [GHOST, SKELETON_TWINS, HUNGRY_GOOSE, HOLY_WATER_SPIDER, NEWBIE];

