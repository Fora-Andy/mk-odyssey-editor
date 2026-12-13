import { z } from 'zod';
import { hasUniqueTimings, textHighlightSchema, timingIconSchema } from '../cards/schema';

const colorSetSchema = z.enum([
  'green',
  'blue',
  'white',
  'red',
  'blue-green',
  'blue-white',
  'red-white',
  'red-green',
]);

const artSchema = z.object({
  assetId: z.string().min(1),
  dataUrl: z.string().optional(),
  offsetX: z.number().optional(),
  offsetY: z.number().optional(),
  scale: z.number().positive().optional(),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
});

const badgeSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('none'),
  }),
  z.object({
    kind: z.literal('character'),
    character: z.enum([
      'arythea', 'goldyx', 'norowas', 'tovak', 'wolfhawk', 'krang', 'braevalar', 'coral',
      'AAA', 'BBB', 'CCC', 'DDD',
    ]),
  }),
  z.object({
    kind: z.literal('level'),
    level: z.union([z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
  }),
]);

export const actionRecordSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  number: z.string().min(1),
  title: z.string().min(1),
  colorSet: colorSetSchema,
  rank: z.enum(['I', 'II']),
  badge: badgeSchema.optional(),
  /** 左上角时机，最多 5 个，从上到下排列。 */
  timings: z.array(timingIconSchema).max(5).default([]),
  tier: z.enum(['basic', 'advanced']).optional(),
  basicText: z.string(),
  powerText: z.string(),
  /** 2026-12-13 瘴气符文：文本高亮区间。 */
  highlights: z.array(textHighlightSchema).optional(),
  quantity: z.number().int().min(1).max(99).optional(),
  art: artSchema.optional(),
  icons: z
    .array(
      z.object({
        assetId: z.string().min(1),
        x: z.number(),
        y: z.number(),
        width: z.number().positive(),
        height: z.number().positive(),
      }),
    )
    .optional(),
  notes: z.string().optional(),
}).superRefine((value, ctx) => {
  if (!hasUniqueTimings(value.timings)) {
    ctx.addIssue({ code: 'custom', path: ['timings'], message: '时机不能重复' });
  }
});

export type ActionRecordInput = z.infer<typeof actionRecordSchema>;

export function validateActionRecord(value: unknown) {
  const parsed = actionRecordSchema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false as const,
      issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
    };
  }
  return { ok: true as const, value: parsed.data };
}
