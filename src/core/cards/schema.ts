import { z } from 'zod';
import { SPELL_COLORS, UNIT_ACTION_ICONS } from './template';

const spellColorSchema = z.enum([
  'red',
  'green',
  'blue',
  'white',
  'red-white',
  'red-green',
  'blue-white',
  'blue-green',
]);

export const timingIconSchema = z.enum(['round', 'combat', 'heal', 'influence', 'movement', 'special']);

export function hasUniqueTimings(timings: readonly string[]): boolean {
  return new Set(timings).size === timings.length;
}

export const textHighlightSchema = z.object({
  field: z.enum(['bodyText', 'basicText', 'powerText']),
  paragraph: z.number().int().min(0),
  start: z.number().int().min(0),
  end: z.number().int().min(0),
});

export const spellRecordSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().min(1),
    number: z.string().min(1),
    title: z.string().min(1),
    powerTitle: z.string().optional(),
    category: z.enum(['night', 'dual', 'holy']),
    color: spellColorSchema.optional(),
    /** 基本效果左侧时机，最多 2 个。 */
    timings: z.array(timingIconSchema).max(2).default([]),
    /** 强力效果左侧时机，最多 2 个。 */
    powerTimings: z.array(timingIconSchema).max(2).default([]),
    /** @deprecated 旧版基本时机。 */
    timing: timingIconSchema.optional(),
    /** @deprecated 旧版强力时机。 */
    powerTiming: timingIconSchema.optional(),
    basicText: z.string().default(''),
    powerText: z.string().default(''),
    /** @deprecated 旧版单段正文；只为兼容旧项目。 */
    bodyText: z.string().optional(),
    /** 2026-12-13 瘴气符文：文本高亮区间（每张卡各自记录）。 */
    highlights: z.array(textHighlightSchema).optional(),
    notes: z.string().optional(),
    quantity: z.number().int().min(1).max(99).optional(),
  })
  .superRefine((value, ctx) => {
    if (!hasUniqueTimings(value.timings)) {
      ctx.addIssue({ code: 'custom', path: ['timings'], message: '时机不能重复' });
    }
    if (!hasUniqueTimings(value.powerTimings)) {
      ctx.addIssue({ code: 'custom', path: ['powerTimings'], message: '时机不能重复' });
    }
    const options = SPELL_COLORS[value.category];
    if (value.category === 'holy') {
      if (value.color != null) {
        ctx.addIssue({
          code: 'custom',
          path: ['color'],
          message: '神圣法术不允许选择颜色',
        });
      }
      return;
    }
    if (!value.color) {
      ctx.addIssue({ code: 'custom', path: ['color'], message: '该法术必须选择颜色' });
      return;
    }
    if (!(options as readonly string[]).includes(value.color)) {
      ctx.addIssue({
        code: 'custom',
        path: ['color'],
        message: value.category === 'night' ? '黑夜法术只允许红/绿/蓝/白' : '双色法术只允许红白/红绿/蓝白/蓝绿',
      });
    }
  });

export const artifactRecordSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().min(1),
    number: z.string().min(1),
    title: z.string().min(1),
    /** 最多 5 个，从上到下排列。 */
    timings: z.array(timingIconSchema).max(5).default([]),
    /** @deprecated 旧版手图标；载入时迁移到 timings。 */
    hand: z.boolean().optional(),
    /** @deprecated 旧版剑图标；载入时迁移到 timings。 */
    combat: z.boolean().optional(),
    basicText: z.string(),
    powerText: z.string(),
    /** 2026-12-13：神器双效果（默认）/ 单效果模板。 */
    effectMode: z.enum(['dual', 'single']).optional(),
    /** 2026-12-15：神器插画。 */
    art: z
      .object({
        assetId: z.string().min(1),
        dataUrl: z.string().optional(),
        offsetX: z.number().optional(),
        offsetY: z.number().optional(),
        scale: z.number().positive().optional(),
        x: z.number().optional(),
        y: z.number().optional(),
        width: z.number().positive().optional(),
        height: z.number().positive().optional(),
      })
      .optional(),
    /** 2026-12-13 瘴气符文：文本高亮区间。 */
    highlights: z.array(textHighlightSchema).optional(),
    notes: z.string().optional(),
    quantity: z.number().int().min(1).max(99).optional(),
  })
  .superRefine((value, ctx) => {
    if (!hasUniqueTimings(value.timings)) {
      ctx.addIssue({ code: 'custom', path: ['timings'], message: '时机不能重复' });
    }
  });

export const unitRecordSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  number: z.string().min(1),
  title: z.string().min(1),
  tier: z.enum(['basic', 'advanced']),
  cost: z.number().int().min(1).max(99),
  level: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  defence: z.number().int().min(0).max(20).optional(),
  /** 护甲 1–29（与敌人图标护甲一致；旧记录用 defence 兼容） */
  armour: z.number().int().min(1).max(29).optional(),
  /** 2026-12-14：部队抗性最多 3 项，含扩展的耐药性 / 城防。 */
  resistances: z.array(z.enum(['physical', 'ice', 'fire', 'resistant', 'city'])).max(3).optional(),
  art: z
    .object({
      assetId: z.string().min(1),
      dataUrl: z.string().optional(),
      offsetX: z.number().optional(),
      offsetY: z.number().optional(),
      scale: z.number().positive().optional(),
    })
    .optional(),
  bodyText: z.string(),
  effects: z.array(z.string()).min(1).max(4).optional(),
  effectMagic: z
    .array(z.union([z.enum(['red', 'white', 'green', 'blue', 'gold', 'black']), z.null()]))
    .max(4)
    .optional(),
  /** 2026-12-14 晚：与 effects 平行的行动图标（最多 4 项、可为 null）。 */
  effectActions: z
    .array(z.union([z.enum(UNIT_ACTION_ICONS), z.null()]))
    .max(4)
    .optional(),
  statusMarker: z
    .enum([
      'cannot-recruit',
      'x2',
      'plus-minus',
      'mana-recruit-red',
      'mana-recruit-white',
      'mana-recruit-green',
      'mana-recruit-blue',
      'mana-recruit-gold',
      'mana-recruit-black',
      'mana-recruit-all',
    ])
    .optional(),
  /** 2026-12-14：特殊标记可多选（最多 3 个、不重复）；按顺序从左往右排。 */
  statusMarkers: z
    .array(
      z.enum([
        'cannot-recruit',
        'x2',
        'plus-minus',
        'mana-recruit-red',
        'mana-recruit-white',
        'mana-recruit-green',
        'mana-recruit-blue',
        'mana-recruit-gold',
        'mana-recruit-black',
        'mana-recruit-all',
      ]),
    )
    .max(3)
    .optional(),
  notes: z.string().optional(),
  quantity: z.number().int().min(1).max(99).optional(),
  /** 2026-12-16 奥德赛部队：勾选后正背面同屏显示。 */
  odysseyUnit: z.boolean().optional(),
  /** 2026-12-06 瘴气符文：文本高亮区间 */
  highlights: z.array(textHighlightSchema).optional(),
  /** 2026-12-13 招募地点：最多 3 个、互不重复。 */
  recruits: z
    .array(
      z.enum([
        'occupation',
        'tomb',
        'keep',
        'monastery',
        'magic-glade',
        'refugee-camp',
        'oasis',
        'mine',
        'city',
        'dungeon',
        'mage-tower',
        'village',
      ]),
    )
    .max(3)
    .optional(),
})
  .superRefine((value, ctx) => {
    if (value.recruits && new Set(value.recruits).size !== value.recruits.length) {
      ctx.addIssue({ code: 'custom', path: ['recruits'], message: '招募地点不能重复' });
    }
    if (value.statusMarkers && new Set(value.statusMarkers).size !== value.statusMarkers.length) {
      ctx.addIssue({ code: 'custom', path: ['statusMarkers'], message: '特殊标记不能重复' });
    }
    if (value.resistances && new Set(value.resistances).size !== value.resistances.length) {
      ctx.addIssue({ code: 'custom', path: ['resistances'], message: '抗性不能重复' });
    }
  });

export function validateSpellRecord(value: unknown) {
  const parsed = spellRecordSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false as const, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
  }
  return { ok: true as const, value: parsed.data };
}

export function validateArtifactRecord(value: unknown) {
  const parsed = artifactRecordSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false as const, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
  }
  return { ok: true as const, value: parsed.data };
}

export function validateUnitRecord(value: unknown) {
  const parsed = unitRecordSchema.safeParse(value);
  if (!parsed.success) {
    return { ok: false as const, issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })) };
  }
  return { ok: true as const, value: parsed.data };
}
