import { z } from 'zod';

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

export const proliferationRecordSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  number: z.string().min(1),
  title: z.string().min(1),
  colorSet: z.enum(['green', 'blue', 'white', 'red']),
  quantity: z.number().int().min(1).max(99).optional(),
  art: artSchema.optional(),
  reward: z.enum(['reputation+3']).optional(),
  punishment: z.enum(['reputation-3']).optional(),
});

export function validateProliferationRecord(value: unknown) {
  const parsed = proliferationRecordSchema.safeParse(value);
  if (!parsed.success) {
    return {
      ok: false as const,
      issues: parsed.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
    };
  }
  return { ok: true as const, value: parsed.data };
}
