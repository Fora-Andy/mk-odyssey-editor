/** 技术校验（施工单 §5.3）：只查结构、必填、枚举、范围，不做设计/平衡判断。 */

import { z } from 'zod';
import type { EnemyRecord } from './types';
import { normalizeRecordReputation } from './reputation';

export const enemyColorSchema = z.enum(['green', 'brown', 'purple', 'gray', 'red', 'wreckage']);
export const summonColorSchema = z.enum(['green', 'brown', 'purple', 'gray', 'red', 'blue', 'white']);
export const summonAttackTypeSchema = z.enum(['contraption', 'green', 'brown', 'purple', 'gray', 'red', 'white']);
/** @deprecated 旧两字段模型；仅用于载入旧项目。 */
export const summonAttackColorSchema = z.enum(['green', 'brown', 'purple', 'gray', 'red', 'white']);
export const summonAttackKindSchema = z.enum(['contraption']);
export const attackElementSchema = z.enum(['physical', 'ice', 'fire', 'poison', 'mental', 'attribute', 'coldfire', 'summon', 'vokar']);
export const armourVariantSchema = z.enum(['none', 'escape', 'weakness']);

const attackSchema = z.object({
  element: attackElementSchema,
  /** 沃卡里攻击没有数值；其余攻击必须有 */
  value: z.number().int().min(0).optional(),
  abilities: z.array(z.string()).default([]),
  modifier: z.string().optional(),
  summonType: summonAttackTypeSchema.optional(),
  summonColor: summonAttackColorSchema.optional(),
  summonKind: summonAttackKindSchema.optional(),
}).superRefine((value, ctx) => {
  if (value.element === 'vokar') {
    if (value.value != null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '沃卡里攻击没有数值', path: ['value'] });
    }
    if (value.abilities.length > 0) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '沃卡里攻击不挂攻击能力', path: ['abilities'] });
    }
    if (value.modifier) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '沃卡里攻击不允许附加说明', path: ['modifier'] });
    }
    if (value.summonType) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '沃卡里攻击不是召唤攻击', path: ['summonType'] });
    }
    return;
  }
  if (value.value == null) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, message: '除沃卡里攻击外都必须有数值', path: ['value'] });
  }
});

const armourSchema = z
  .object({
    value: z.number().int().min(0),
    variant: armourVariantSchema,
    second: z.number().int().min(0).optional(),
  })
  .superRefine((value, ctx) => {
    if (value.variant !== 'none' && value.second == null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '遁逸/弱点必须提供第二个护甲值', path: ['second'] });
    }
    if (value.variant === 'none' && value.second != null) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, message: '单甲不应提供第二个护甲值', path: ['second'] });
    }
  });

const defenceSchema = z.object({
  resistances: z.array(z.string()).default([]),
  cityDefence: z.number().int().min(0).optional(),
  fakeCityDefence: z.boolean().optional(),
  guard: z.number().int().min(-9).max(9).optional(),
  abilities: z.array(z.string()).default([]),
});

const rewardsSchema = z.object({
  renown: z.number().int().optional(),
  reputation: z
    .number()
    .int()
    .min(-3)
    .max(3)
    .refine((value) => value !== 0, { message: '声誉没有 0，只能是 -3 / -2 / -1 / +1 / +2 / +3' })
    .optional(),
  infamy: z.number().int().optional(),
  sect: z.string().optional(),
  spiderWebs: z.number().int().min(0).optional(),
});

const summonSchema = z.object({
  color: summonColorSchema,
  count: z.number().int().min(0),
});

const overrideSchema = z.object({
  key: z.string().min(1),
  x: z.number().optional(),
  y: z.number().optional(),
  width: z.number().positive().optional(),
  height: z.number().positive().optional(),
  hidden: z.boolean().optional(),
});

const artSchema = z.object({
  assetId: z.string().min(1),
  dataUrl: z.string().optional(),
  offsetX: z.number().optional(),
  offsetY: z.number().optional(),
  scale: z.number().positive().optional(),
  feather: z.number().min(0).max(400).optional(),
});

export const enemyRecordSchema = z.object({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  number: z.string().min(1),
  name: z.string().min(1),
  kind: z.literal('enemy'),
  color: enemyColorSchema,
  templateId: z.string().min(1),
  templateVersion: z.number().int().positive(),
  quantity: z.number().int().min(0).optional(),
  armour: armourSchema,
  attacks: z.array(attackSchema).default([]),
  attackAbilities: z.array(z.string()).default([]),
  topAttacks: z.array(attackSchema).optional(),
  topAbilities: z.array(z.string()).optional(),
  defence: defenceSchema,
  rewards: rewardsSchema,
  summons: z.array(summonSchema).default([]),
  art: artSchema.optional(),
  overrides: z.array(overrideSchema).optional(),
  output: z
    .object({
      fileName: z.string().optional(),
      enabled: z.boolean(),
    })
    .optional(),
  notes: z.string().optional(),
  layoutMode: z.enum(['auto', 'manual']).optional(),
}).superRefine((value, ctx) => {
  // 蜘蛛网（蜘蛛标记）只允许红 / 棕 / 绿三色，其它颜色一律不允许勾选
  if (value.rewards.spiderWebs && !['red', 'brown', 'green'].includes(value.color)) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: '只有红 / 棕 / 绿敌人可以勾选蜘蛛网',
      path: ['rewards', 'spiderWebs'],
    });
  }
});

export interface ValidationIssue {
  path: string;
  message: string;
}

export function validateEnemyRecord(input: unknown): { ok: true; value: EnemyRecord } | { ok: false; issues: ValidationIssue[] } {
  const parsed = enemyRecordSchema.safeParse(normalizeRecordReputation(input));
  if (parsed.success) {
    return { ok: true, value: parsed.data as EnemyRecord };
  }
  return {
    ok: false,
    issues: parsed.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
  };
}

/** 集合级校验：编号与稳定 id 不得重复。 */
export function validateEnemyCollection(records: EnemyRecord[]): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const ids = new Map<string, number>();
  const numbers = new Map<string, number>();
  records.forEach((r, index) => {
    if (ids.has(r.id)) issues.push({ path: `[${index}].id`, message: `id 重复：${r.id}` });
    ids.set(r.id, index);
    if (numbers.has(r.number)) issues.push({ path: `[${index}].number`, message: `编号重复：${r.number}` });
    numbers.set(r.number, index);
  });
  return issues;
}

