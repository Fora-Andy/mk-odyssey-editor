/** 地点图标的度量（由素材 PNG 的透明区域算出）与单独摆放参数。
 *
 * 度量：w/h = 图片尺寸，bw/bh = 可见内容尺寸，cx/cy = 内容视觉重心（像素）。
 * 摆放：默认让视觉重心落在六边形中心；每个地点可以单独用 overrides 调 dx/dy/scale。
 * 需要逐格微调时，只改 LOCATION_OVERRIDES 即可，其它逻辑不用动。
 */

export interface LocationMetric {
  w: number;
  h: number;
  bw: number;
  bh: number;
  cx: number;
  cy: number;
}

export const LOCATION_METRICS: Record<string, LocationMetric> = {
  '修道院': { w: 537, h: 596, bw: 494, bh: 519, cx: 263, cy: 381 },
  '地下城': { w: 452, h: 462, bw: 399, bh: 400, cx: 211, cy: 244 },
  '塔庙': { w: 585, h: 465, bw: 555, bh: 393, cx: 296, cy: 239 },
  '墓地': { w: 512, h: 512, bw: 390, bh: 364, cx: 247, cy: 250 },
  '墓穴': { w: 486, h: 494, bw: 419, bh: 380, cx: 252, cy: 259 },
  '巢穴': { w: 316, h: 408, bw: 310, bh: 389, cx: 146, cy: 199 },
  '智慧之书-刺杀': { w: 681, h: 785, bw: 377, bh: 676, cx: 331, cy: 504 },
  '智慧之书-剧毒': { w: 681, h: 785, bw: 377, bh: 652, cx: 331, cy: 512 },
  '智慧之书-残忍': { w: 681, h: 785, bw: 377, bh: 728, cx: 331, cy: 465 },
  '智慧之书-迅捷': { w: 681, h: 785, bw: 377, bh: 698, cx: 332, cy: 496 },
  '村庄': { w: 587, h: 554, bw: 513, bh: 454, cx: 275, cy: 314 },
  '法术塔': { w: 627, h: 738, bw: 257, bh: 566, cx: 294, cy: 431 },
  '法术要塞': { w: 1024, h: 1536, bw: 858, bh: 1378, cx: 519, cy: 815 },
  '瘴气喷涌点': { w: 517, h: 538, bw: 370, bh: 449, cx: 216, cy: 230 },
  '矿山-白': { w: 546, h: 427, bw: 489, bh: 382, cx: 251, cy: 213 },
  '矿山-红': { w: 546, h: 427, bw: 489, bh: 382, cx: 251, cy: 214 },
  '矿山-绿': { w: 546, h: 427, bw: 489, bh: 382, cx: 251, cy: 214 },
  '矿山-蓝': { w: 546, h: 427, bw: 497, bh: 387, cx: 253, cy: 216 },
  '红白矿': { w: 571, h: 567, bw: 525, bh: 549, cx: 288, cy: 306 },
  '绿洲': { w: 605, h: 441, bw: 563, bh: 410, cx: 276, cy: 224 },
  '蓝绿矿': { w: 571, h: 567, bw: 525, bh: 549, cx: 290, cy: 312 },
  '蜘蛛巢穴': { w: 681, h: 785, bw: 564, bh: 475, cx: 412, cy: 344 },
  '要塞': { w: 511, h: 537, bw: 391, bh: 481, cx: 278, cy: 263 },
  '迷城': { w: 487, h: 509, bw: 457, bh: 505, cx: 239, cy: 283 },
  '迷宫': { w: 598, h: 574, bw: 538, bh: 529, cx: 301, cy: 286 },
  '遗迹': { w: 591, h: 528, bw: 550, bh: 503, cx: 317, cy: 252 },
  '金字塔': { w: 581, h: 418, bw: 533, bh: 399, cx: 268, cy: 224 },
  '难民营': { w: 607, h: 550, bw: 580, bh: 513, cx: 310, cy: 294 },
  '魔法林地': { w: 392, h: 312, bw: 345, bh: 286, cx: 189, cy: 160 },
};

export interface LocationOverride {
  /** 设计画布像素偏移（正数 = 右/下） */
  dx?: number;
  dy?: number;
  /** 相对默认大小的倍率 */
  scale?: number;
  /** 旋转角度（度，顺时针） */
  rotate?: number;
  /** 素材内的定位点（像素）；设置后代替视觉重心定位 */
  anchor?: { x: number; y: number };
  /** 定位点要对齐的六边形顶点 */
  anchorTarget?: 'topVertex';
}

/** 每个地点单独的摆放微调（默认空 = 视觉重心居中） */
export const LOCATION_OVERRIDES: Record<string, LocationOverride> = {
  // 瘴气：素材回正 30°，烟柱拐角贴正上顶点，泉眼自然落在格子中央。
  '瘴气喷涌点': {
    scale: 1.52,
    rotate: 30,
    anchor: { x: 120, y: 95 },
    anchorTarget: 'topVertex',
  },
};

export function locationMetric(id: string): LocationMetric | undefined {
  return LOCATION_METRICS[id];
}
