/** 敌人模板 v1：默认槽位。既有卡的差异用 record.overrides 覆盖。 */

export interface SlotBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface EnemyTemplateDef {
  id: string;
  version: number;
  size: number;
  slots: Record<string, SlotBox>;
}

/**
 * 默认槽位取自 01 鬼魂 / 18 恶饿鹅 / 13 双头骷髅兵 的实测层位置。
 * 多段攻击、多抗性等按序排列；与既有卡不完全一致时用 overrides 校正。
 */
export const ENEMY_TEMPLATE: EnemyTemplateDef = {
  id: 'enemy-v1',
  version: 1,
  size: 461,
  slots: {
    armour: { x: 166, y: 44, width: 123, height: 113 },
    'armour.second': { x: 224, y: 67, width: 84, height: 78 },

    'resist.0': { x: 248, y: 64, width: 82, height: 75 },
    'resist.1': { x: 277, y: 79, width: 91, height: 87 },

    'attack.0': { x: 45, y: 173, width: 101, height: 123 },
    'attack.1': { x: 40, y: 189, width: 80, height: 98 },
    'attack.2': { x: 66, y: 265, width: 80, height: 98 },

    'def.0': { x: 271, y: 101, width: 34, height: 44 },
    'def.1': { x: 152, y: 70, width: 51, height: 72 },
    'def.2': { x: 322, y: 150, width: 60, height: 70 },

    city: { x: 152, y: 70, width: 51, height: 72 },
    noCity: { x: 152, y: 70, width: 51, height: 72 },
    noCityCross: { x: 151, y: 93, width: 37, height: 38 },

    'fakeCity.wall': { x: 152, y: 70, width: 51, height: 72 },
    'fakeCity.cross': { x: 151, y: 93, width: 37, height: 38 },

    'attackAbility.0': { x: 313, y: 237, width: 98, height: 103 },
    'attackAbility.1': { x: 328, y: 145, width: 84, height: 93 },
    'attackAbility.2': { x: 325, y: 228, width: 85, height: 117 },

    renown: { x: 169, y: 310, width: 119, height: 122 },
    reputation: { x: 268.5, y: 319, width: 71, height: 78 },
    infamy: { x: 133, y: 330, width: 57, height: 49 },
    sect: { x: 235, y: 293, width: 112, height: 112 },
    web: { x: 256, y: 345, width: 70, height: 69 },

    // 单召唤沿用已验收位置；双召唤的纵向组合在 bottom-profiles.ts 整体求解，
    // 旧的 summon.1 (210,344,34,55) 横向错位槽已废止。
    'summon.0': { x: 133, y: 330, width: 57, height: 49 },
  },
};

/** 四个可用区域：以圆心为起点的扇形（角度 0=右、90=下、180=左、-90=上）。 */
export interface Sector {
  start: number;
  end: number;
}

export const SECTORS: Record<'top' | 'right' | 'bottom' | 'left', Sector> = {
  top: { start: -145, end: -35 },
  right: { start: -35, end: 35 },
  bottom: { start: 35, end: 145 },
  left: { start: 145, end: 215 },
};

/** 在某个扇形区域内沿弧线均分图标；marginDeg 控制两端留白。 */
export function sectorLayout(
  count: number,
  sector: Sector,
  radius: number,
  base: { width: number; height: number },
  marginDeg = 6,
) {
  const n = Math.max(1, Math.min(4, count));
  const scale = n === 1 ? 1 : n === 2 ? 1 : 0.95;
  const w = base.width * scale;
  const h = base.height * scale;
  const cx0 = 230.5;
  const cy0 = 230.5;
  const start = sector.start + marginDeg;
  const end = sector.end - marginDeg;
  const step = n === 1 ? 0 : (end - start) / (n - 1);
  const boxes: SlotBox[] = [];
  for (let i = 0; i < n; i += 1) {
    const rad = ((start + i * step) * Math.PI) / 180;
    const cx = cx0 + Math.cos(rad) * radius;
    const cy = cy0 + Math.sin(rad) * radius;
    boxes.push({ x: cx - w / 2, y: cy - h / 2, width: w, height: h });
  }
  return boxes;
}

/** 沿圆形 token 的弧线排布：角度单位为度，0=右、90=下、180=左、-90=上。 */
export function arcLayout(
  count: number,
  options: { cx: number; cy: number; radius: number; angle: number; span: number },
  base: { width: number; height: number },
) {
  const n = Math.max(1, Math.min(4, count));
  const scale = n === 1 ? 1 : n === 2 ? 1 : n === 3 ? 0.92 : 0.85;
  const w = base.width * scale;
  const h = base.height * scale;
  const step = n === 1 ? 0 : options.span / (n - 1);
  const start = options.angle - options.span / 2;
  const boxes: SlotBox[] = [];
  for (let i = 0; i < n; i += 1) {
    const rad = ((start + i * step) * Math.PI) / 180;
    const cx = options.cx + Math.cos(rad) * options.radius;
    const cy = options.cy + Math.sin(rad) * options.radius;
    boxes.push({ x: cx - w / 2, y: cy - h / 2, width: w, height: h });
  }
  return boxes;
}

export interface LayoutArea {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** 按数量把 n 个图标等距排成一列，超出 3 个按上限截断；缩放到不重叠。 */
export function columnLayout(count: number, area: LayoutArea, base: { width: number; height: number }) {
  const n = Math.max(1, Math.min(8, count));
  const scale = n <= 1 ? 1 : n === 2 ? 0.9 : n === 3 ? 0.78 : Math.max(0.45, 0.72 - (n - 4) * 0.06);
  const w = base.width * scale;
  const h = base.height * scale;
  const gap = 6;
  const total = n * h + (n - 1) * gap;
  const startY = area.y + (area.height - total) / 2;
  const boxes: SlotBox[] = [];
  for (let i = 0; i < n; i += 1) {
    boxes.push({ x: area.x + (area.width - w) / 2, y: startY + i * (h + gap), width: w, height: h });
  }
  return boxes;
}

/** 水平等距排一行，按数量缩放到不重叠。 */
export function rowLayout(count: number, area: LayoutArea, base: { width: number; height: number }) {
  const n = Math.max(1, Math.min(8, count));
  const scale = n <= 1 ? 1 : n === 2 ? 0.85 : n === 3 ? 0.72 : Math.max(0.4, 0.62 - (n - 4) * 0.05);
  const w = base.width * scale;
  const h = base.height * scale;
  const gap = 6;
  const total = n * w + (n - 1) * gap;
  const startX = area.x + (area.width - total) / 2;
  const boxes: SlotBox[] = [];
  for (let i = 0; i < n; i += 1) {
    boxes.push({ x: startX + i * (w + gap), y: area.y + (area.height - h) / 2, width: w, height: h });
  }
  return boxes;
}



