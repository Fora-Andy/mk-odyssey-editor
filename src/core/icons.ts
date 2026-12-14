/** 图标库：干净底图 +（可选）数字样式。
 *
 * 数字样式统一以“卡面像素”为单位，并用 refWidth（校准时的放置宽度）换算：
 *   实际字号 = fontSize × 放置宽度 / refWidth
 * offsetX/offsetY 是相对图标中心、已含 baseline 修正的锚点偏移，同样按 refWidth 缩放。
 */

export interface NumberShadow {
  color: string;
  blur: number;
  dx: number;
  dy: number;
}

export interface NumberGradient {
  stops: { offset: number; color: string }[];
  angle?: number;
}

export interface NumberStyle {
  fontFamily: string;
  /** 卡面像素字号（在 refWidth 下） */
  fontSize: number;
  /** 校准放置宽度（卡面像素） */
  refWidth: number;
  color?: string;
  gradient?: NumberGradient;
  /** 文字描边（如火焰/寒冰攻击的白色外沿） */
  stroke?: { color: string; width: number };
  offsetX?: number;
  offsetY?: number;
  shadow?: NumberShadow;
  glow?: { color: string; blur: number };
}

export interface IconDef {
  id: string;
  label: string;
  /** public/assets 下的相对路径 */
  asset: string;
  /** 资产原生像素尺寸 */
  width: number;
  height: number;
  /**
   * 2026-12-14：资产里「图标本体」的矩形（默认整张图）。
   * 召唤攻击图标为放投影把画布扩大到 108×105，本体仍是左上 92×94；
   * 排版按本体对齐，投影面积允许溢出/被遮挡。
   */
  content?: { x: number; y: number; width: number; height: number };
  number?: NumberStyle;
  /** 资产内已烘焙的数值；与记录值不一致时适配器会告警 */
  bakedValue?: string;
  /** 整枚图标的外发光（近似 PSD 父层图层样式） */
  glow?: { color: string; blur: number };
  /** 相对 placement 框的绘制缩放（1 = 填满；用于个别图标大小校准） */
  renderScale?: number;
}

/** 金色名望数字（13/89 等卡面的渐变） */
const GOLD: NumberGradient = {
  stops: [
    { offset: 0, color: '#f3d27a' },
    { offset: 0.45, color: '#e2a23c' },
    { offset: 1, color: '#b9661f' },
  ],
  angle: 90,
};

/** 派系（宗派）选项顺序：？宗派必须最后。 */
export const SECT_IDS = [
  'sect.element',
  'sect.dark',
  'sect.council',
  'sect.apocalypse',
  'sect.unknown',
] as const;
export type SectId = (typeof SECT_IDS)[number];

export const ICONS: Record<string, IconDef> = {
  armour: {
    id: 'armour',
    label: '护甲',
    asset: 'enemy/icons/armour_blank.png',
    width: 106,
    height: 102,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 72.9,
      refWidth: 123,
      color: '#ffffff',
      offsetX: -0.6,
      offsetY: 3.0,
      shadow: { color: 'rgba(0,0,0,0.95)', blur: 2.6, dx: 0, dy: 3.5 },
    },
  },
  'armour.ignite': {
    id: 'armour.ignite',
    label: '护甲（点燃）',
    asset: 'enemy/icons/armour_blank.png',
    width: 106,
    height: 102,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 72.9,
      refWidth: 123,
      // 2026-12-11：点燃红字改为 Photoshop 烘焙的红色字体贴图（0–29）；
      // 这里只作为超出烘焙范围时的代码兜底，颜色与烘焙一致。
      color: '#FB493B',
      offsetX: -0.6,
      offsetY: 3.0,
      shadow: { color: 'rgba(0,0,0,0.95)', blur: 2.6, dx: 0, dy: 3.5 },
    },
  },
  'attack.physical': {
    id: 'attack.physical',
    label: '物理攻击',
    asset: 'enemy/icons/attack_physical_blank.png',
    width: 76,
    height: 93,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 76.2,
      refWidth: 101,
      color: '#141414',
      offsetX: 0,
      offsetY: -1.9,
      glow: { color: 'rgba(255,255,255,0.95)', blur: 3.6 },
    },
  },
  'attack.fire': {
    id: 'attack.fire',
    label: '火焰攻击',
    asset: 'enemy/icons/attack_fire_blank.png',
    width: 425,
    height: 438,
    glow: { color: 'rgba(255,255,255,0.85)', blur: 4 },
    number: {
      fontFamily: 'Arial Black',
      fontSize: 50,
      refWidth: 127,
      color: '#141414',
      stroke: { color: '#ffffff', width: 1.5 },
      offsetX: -6.8,
      offsetY: -1.4,
      glow: { color: 'rgba(255,255,255,0.7)', blur: 2 },
    },
  },
  'attack.ice': {
    id: 'attack.ice',
    label: '寒冰攻击',
    asset: 'enemy/icons/attack_ice_blank.png',
    width: 425,
    height: 438,
    glow: { color: 'rgba(255,255,255,0.85)', blur: 4 },
    number: {
      fontFamily: 'Arial Black',
      fontSize: 50,
      refWidth: 127,
      color: '#141414',
      stroke: { color: '#ffffff', width: 1.5 },
      offsetX: -6.8,
      offsetY: -1.4,
      glow: { color: 'rgba(255,255,255,0.95)', blur: 3.2 },
    },
  },
  'attack.poison': {
    id: 'attack.poison',
    label: '瘴气攻击',
    asset: 'enemy/icons/attack_poison_base.png',
    width: 743,
    height: 800,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 22,
      refWidth: 62,
      color: '#8b4fd6',
      offsetX: 0,
      offsetY: 2,
      stroke: { color: '#2a0b3d', width: 1.4 },
      glow: { color: 'rgba(139,79,214,0.5)', blur: 2 },
    },
  },
  'attack.mental': {
    id: 'attack.mental',
    label: '精神攻击',
    asset: 'enemy/icons/attack_mental.png',
    width: 289,
    height: 286,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 50,
      refWidth: 101,
      color: '#141414',
      stroke: { color: '#ffffff', width: 1.5 },
      offsetX: 0,
      offsetY: 0,
      glow: { color: 'rgba(255,255,255,0.7)', blur: 2 },
    },
  },
  'attack.summon.green': {
    id: 'attack.summon.green',
    label: '召唤攻击（绿）',
    asset: 'enemy/icons/summon_green.png',
    width: 108,
    height: 105,
    // 2026-12-14 作者要求：以圆心为基准缩小 20%
    renderScale: 0.8,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  'attack.summon.brown': {
    id: 'attack.summon.brown',
    label: '召唤攻击（棕）',
    asset: 'enemy/icons/summon_brown.png',
    width: 108,
    height: 105,
    // 2026-12-14 作者要求：以圆心为基准缩小 20%
    renderScale: 0.8,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  'attack.summon.purple': {
    id: 'attack.summon.purple',
    label: '召唤攻击（紫）',
    asset: 'enemy/icons/summon_purple.png',
    width: 108,
    height: 105,
    // 2026-12-14 作者要求：以圆心为基准缩小 20%
    renderScale: 0.8,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  'attack.summon.gray': {
    id: 'attack.summon.gray',
    label: '召唤攻击（灰）',
    asset: 'enemy/icons/summon_gray.png',
    width: 108,
    height: 105,
    // 2026-12-14 作者要求：以圆心为基准缩小 20%
    renderScale: 0.8,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  'attack.summon.red': {
    id: 'attack.summon.red',
    label: '召唤攻击（红）',
    asset: 'enemy/icons/summon_red.png',
    width: 108,
    height: 105,
    // 2026-12-14 作者要求：以圆心为基准缩小 20%
    renderScale: 0.8,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  'attack.summon.white': {
    id: 'attack.summon.white',
    label: '召唤攻击（白）',
    asset: 'enemy/icons/summon_white.png',
    width: 108,
    height: 105,
    // 2026-12-14 作者要求：以圆心为基准缩小 20%
    renderScale: 0.8,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  'attack.vokar': {
    id: 'attack.vokar',
    label: '沃卡里攻击',
    asset: 'enemy/icons/attack_vokar.png',
    width: 157,
    height: 161,
  },
  'attack.coldfire': {
    id: 'attack.coldfire',
    label: '冰火攻击',
    asset: 'enemy/icons/attack_coldfire.png',
    width: 425,
    height: 438,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 50,
      refWidth: 101,
      color: '#141414',
      stroke: { color: '#ffffff', width: 1.5 },
      offsetX: 0,
      offsetY: 0,
      glow: { color: 'rgba(255,255,255,0.7)', blur: 2 },
    },
  },
  'def.contraption': {
    id: 'def.contraption',
    label: '控偶',
    asset: 'enemy/icons/contraption_gear.png',
    width: 108,
    height: 105,
    // 2026-12-14 作者要求：以圆心为基准缩小 20%
    renderScale: 0.8,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  web: {
    id: 'web',
    label: '蜘蛛网',
    asset: 'enemy/icons/web.png',
    width: 70,
    height: 69,
  },
  arrow: {
    id: 'arrow',
    label: '箭头',
    asset: 'enemy/icons/arrow.png',
    width: 36,
    height: 46,
  },
  'ability.poison': {
    id: 'ability.poison',
    label: '剧毒',
    asset: 'enemy/icons/ability_poison_raw.png',
    width: 178,
    height: 279,
  },
  'def.nightChild': {
    id: 'def.nightChild',
    label: '黑夜之子',
    asset: 'enemy/icons/ability_nightchild.png',
    width: 350,
    height: 350,
  },
  'def.arcaneImmunity': {
    id: 'def.arcaneImmunity',
    label: '奥术免疫',
    asset: 'enemy/icons/def_arcaneimmunity.png',
    width: 253,
    height: 256,
  },
  'ability.paralyse': {
    id: 'ability.paralyse',
    label: '瘫痪',
    asset: 'enemy/icons/ability_paralyse.png',
    width: 283,
    height: 345,
  },
  'ability.incite': {
    id: 'ability.incite',
    label: '煽动',
    asset: 'enemy/icons/ability_incite.png',
    width: 400,
    height: 348,
  },
  'sect.dark': {
    id: 'sect.dark',
    label: '黑暗远征军',
    asset: 'enemy/icons/sect_dark.png',
    width: 256,
    height: 256,
  },
  'sect.council': {
    id: 'sect.council',
    label: '虚空议会',
    asset: 'enemy/icons/sect_council.png',
    width: 256,
    height: 171,
  },
  'sect.apocalypse': {
    id: 'sect.apocalypse',
    label: '天启',
    asset: 'enemy/icons/sect_apocalypse.png',
    width: 256,
    height: 256,
  },
  'sect.unknown': {
    id: 'sect.unknown',
    label: '？',
    asset: 'enemy/icons/sect_unknown.png',
    width: 256,
    height: 171,
  },
  'ability.vampire': {
    id: 'ability.vampire',
    label: '吸血',
    asset: 'enemy/icons/ability_vampire.png',
    width: 175,
    height: 288,
  },
  'ability.steal': {
    id: 'ability.steal',
    label: '偷窃',
    asset: 'enemy/icons/ability_steal.png',
    width: 256,
    height: 256,
  },
  'ability.evolve': {
    id: 'ability.evolve',
    label: '进化',
    asset: 'enemy/icons/ability_evolve.png',
    width: 256,
    height: 256,
  },
  'ability.heavy': {
    id: 'ability.heavy',
    label: '笨重',
    asset: 'enemy/icons/ability_heavy.png',
    width: 143,
    height: 144,
  },
  'def.barrier': {
    id: 'def.barrier',
    label: '屏障',
    asset: 'enemy/icons/def_barrier.png',
    renderScale: 0.75,
    width: 178,
    height: 170,
  },
  'def.perseverance': {
    id: 'def.perseverance',
    label: '毅力',
    asset: 'enemy/icons/def_perseverance.png',
    width: 329,
    height: 400,
  },
  'def.sense': {
    id: 'def.sense',
    label: '感知',
    asset: 'enemy/icons/def_sense.png',
    width: 91,
    height: 78,
  },
  'def.greed': {
    id: 'def.greed',
    label: '贪婪',
    asset: 'enemy/icons/def_greed.png',
    width: 70,
    height: 81,
  },
  'def.selfDestruct': {
    id: 'def.selfDestruct',
    label: '自毁',
    asset: 'enemy/icons/def_selfdestruct.png',
    width: 108,
    height: 105,
    content: { x: 0, y: 0, width: 92, height: 94 },
  },
  'def.scarcity': {
    id: 'def.scarcity',
    label: '稀缺',
    asset: 'enemy/icons/def_scarcity.png',
    width: 107,
    height: 50,
  },
  'resist.ice': {
    id: 'resist.ice',
    label: '冰抗',
    asset: 'enemy/icons/resist_ice.png',
    width: 195,
    height: 179,
  },
  'resist.fire': {
    id: 'resist.fire',
    label: '火抗',
    asset: 'enemy/icons/resist_fire.png',
    width: 229,
    height: 220,
  },
  'resist.physical': {
    id: 'resist.physical',
    label: '物抗',
    asset: 'enemy/icons/resist_physical.png',
    width: 195,
    height: 191,
  },
  'ability.fast': {
    id: 'ability.fast',
    label: '迅捷',
    asset: 'enemy/icons/ability_fast.png',
    width: 282,
    height: 290,
  },
  'ability.assassinate': {
    id: 'ability.assassinate',
    label: '刺杀',
    asset: 'enemy/icons/ability_assassinate.png',
    width: 299,
    height: 317,
  },
  'ability.brutal': {
    id: 'ability.brutal',
    label: '残暴',
    asset: 'enemy/icons/ability_brutal.png',
    width: 350,
    height: 350,
  },
  'ability.timid': {
    id: 'ability.timid',
    label: '胆小',
    asset: 'enemy/icons/ability_timid.png',
    width: 112,
    height: 94,
  },
  'def.guard': {
    id: 'def.guard',
    label: '守卫',
    asset: 'enemy/icons/def_guard.png',
    width: 52,
    height: 62,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 26,
      refWidth: 34,
      color: '#ffffff',
      offsetX: 0.5,
      offsetY: 2.0,
      shadow: { color: 'rgba(0,0,0,0.9)', blur: 1.5, dx: 0, dy: 1.5 },
    },
  },
  'def.city': {
    id: 'def.city',
    label: '城防',
    asset: 'enemy/icons/def_city.png',
    width: 350,
    height: 350,
  },
  'def.noCity': {
    id: 'def.noCity',
    label: '无城防',
    asset: 'enemy/icons/def_no_city.png',
    width: 52,
    height: 72,
  },
  'def.cross': {
    id: 'def.cross',
    label: '虚设城防叉',
    asset: 'enemy/icons/def_cross.png',
    width: 66,
    height: 67,
  },
  'def.resistant': {
    id: 'def.resistant',
    label: '耐药性',
    asset: 'enemy/icons/def_resistant.png',
    width: 512,
    height: 512,
  },
  'sect.element': {
    id: 'sect.element',
    label: '元素之力',
    asset: 'enemy/icons/sect_element.png',
    width: 256,
    height: 256,
  },
  wound: {
    id: 'wound',
    label: '创伤',
    asset: 'enemy/icons/wound.png',
    width: 207,
    height: 289,
  },
  'summon.hex': {
    id: 'summon.hex',
    label: '召唤（六角·绿）',
    asset: 'enemy/icons/summon_hex_blank.png',
    width: 57,
    height: 49,
    number: {
      fontFamily: 'Bangle Normal, Arial Black',
      fontSize: 30,
      refWidth: 57,
      color: '#ffffff',
      offsetX: 1,
      offsetY: 3,
      shadow: { color: 'rgba(0,0,0,0.9)', blur: 1.5, dx: 0, dy: 1.5 },
    },
  },
  'summon.hex.green': {
    id: 'summon.hex.green',
    label: '召唤（六角·绿）',
    asset: 'enemy/icons/summon_hex_blank.png',
    width: 57,
    height: 49,
  },
  'summon.hex.brown': {
    id: 'summon.hex.brown',
    label: '召唤（六角·棕）',
    asset: 'enemy/icons/summon_hex_blank.png',
    width: 57,
    height: 49,
  },
  'summon.hex.blue': {
    id: 'summon.hex.blue',
    label: '召唤（六角·蓝）',
    asset: 'enemy/icons/summon_hex_blue.png',
    width: 57,
    height: 49,
    number: {
      fontFamily: 'Bangle Normal, Arial Black',
      fontSize: 30,
      refWidth: 57,
      color: '#ffffff',
      offsetX: 1,
      offsetY: 3,
      shadow: { color: 'rgba(0,0,0,0.9)', blur: 1.5, dx: 0, dy: 1.5 },
    },
  },
  // 召唤板块只有 6 种固定标记（颜色 × 0/1），数字已烘焙在素材里
  ...Object.fromEntries(
    (['brown', 'green', 'blue'] as const).flatMap((color) =>
      (['0', '1'] as const).map((n) => [
        `summon.token.${color}.${n}`,
        {
          id: `summon.token.${color}.${n}`,
          label: `召唤标记（${color}·${n}）`,
          asset: `enemy/summons/${color}-${n}.png`,
          width: 57,
          height: 49,
          bakedValue: n,
          // 烘焙数字也需要保护区；有字形的值使用真实像素，缺图值保守回退此区域。
          number: {
            fontFamily: 'Bangle Normal, Arial Black',
            fontSize: 30,
            refWidth: 57,
            offsetX: 1,
            offsetY: 3,
          },
        },
      ]),
    ),
  ),
  'reward.renown.wreckage': {
    id: 'reward.renown.wreckage',
    label: '残骸名望',
    asset: 'enemy/wreckage/renown.png',
    width: 101,
    height: 99,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 52,
      refWidth: 101,
      gradient: GOLD,
      offsetX: 0,
      offsetY: 3,
      shadow: { color: 'rgba(0,20,40,0.9)', blur: 2.5, dx: 0, dy: 3 },
    },
  },
  'reward.renown': {
    id: 'reward.renown',
    label: '名望',
    asset: 'enemy/icons/renown_banner.png',
    width: 119,
    height: 122,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 62,
      refWidth: 119,
      gradient: GOLD,
      offsetX: 0,
      offsetY: 3.5,
      shadow: { color: 'rgba(60,25,0,0.9)', blur: 2.5, dx: 0, dy: 3 },
    },
  },
  'reward.renown.gold': {
    id: 'reward.renown.gold',
    label: '名望（金）',
    asset: 'enemy/icons/renown_banner.png',
    width: 119,
    height: 122,
    number: {
      fontFamily: 'Arial Black',
      fontSize: 62,
      refWidth: 119,
      gradient: GOLD,
      offsetX: 0,
      offsetY: 3.5,
      shadow: { color: 'rgba(60,25,0,0.9)', blur: 2.5, dx: 0, dy: 3 },
    },
  },
  'reward.reputation': {
    id: 'reward.reputation',
    label: '声誉 +2（图片）',
    asset: 'enemy/icons/reputation_plus2.png',
    width: 75,
    height: 77,
    bakedValue: '2',
  },
  'reward.reputation.1': {
    id: 'reward.reputation.1',
    label: '声誉 +1（图片）',
    asset: 'enemy/icons/reputation_plus1.png',
    width: 75,
    height: 77,
    bakedValue: '1',
  },
  'reward.reputation.2': {
    id: 'reward.reputation.2',
    label: '声誉 +2（图片）',
    asset: 'enemy/icons/reputation_plus2.png',
    width: 75,
    height: 77,
    bakedValue: '2',
  },
  'reward.reputation.3': {
    id: 'reward.reputation.3',
    label: '声誉 +3（图片）',
    asset: 'enemy/icons/reputation_plus3.png',
    width: 75,
    height: 77,
    bakedValue: '3',
  },
  'reward.reputation.-1': {
    id: 'reward.reputation.-1',
    label: '声誉 -1（图片）',
    asset: 'enemy/icons/reputation_minus1.png',
    width: 75,
    height: 82,
    bakedValue: '-1',
  },
  'reward.reputation.-2': {
    id: 'reward.reputation.-2',
    label: '声誉 -2（图片）',
    asset: 'enemy/icons/reputation_minus2.png',
    width: 75,
    height: 82,
    bakedValue: '-2',
  },
  'reward.reputation.-3': {
    id: 'reward.reputation.-3',
    label: '声誉 -3（图片）',
    asset: 'enemy/icons/reputation_minus3.png',
    width: 75,
    height: 82,
    bakedValue: '-3',
  },
};

export function getIcon(id: string): IconDef | undefined {
  return ICONS[id];
}



