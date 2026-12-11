/**
 * 声誉（Reputation）取值范围：-3、-2、-1、+1、+2、+3。
 *
 * 作者 2026-12-08 明确：声誉本身没有 0，界面也不允许选择 0。
 * 旧数据里的 0 视为「没有声誉」，载入时清掉；超出 ±3 的旧值夹到边界。
 */

export const REPUTATION_VALUES = [-3, -2, -1, 1, 2, 3] as const;
export type ReputationValue = (typeof REPUTATION_VALUES)[number];

export function normalizeReputation(value: unknown): ReputationValue | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  if (rounded === 0) return undefined;
  const clamped = Math.max(-3, Math.min(3, rounded));
  if (clamped === 0) return undefined;
  return clamped as ReputationValue;
}

/** 界面上显示为 +1 / +2 / +3 / -1 / -2 / -3 */
export function formatReputation(value: ReputationValue): string {
  return value > 0 ? `+${value}` : String(value);
}

/**
 * 载入旧项目 / 个人数据时，把 `rewards.reputation` 的 0 或越界值归一化。
 * 输入可以是任意 JSON 形态；只认识带 `rewards` 对象的记录。
 */
export function normalizeRecordReputation(input: unknown): unknown {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return input;
  const record = input as Record<string, unknown>;
  const rawRewards = record.rewards;
  if (!rawRewards || typeof rawRewards !== 'object' || Array.isArray(rawRewards)) return input;
  const rewards = rawRewards as Record<string, unknown>;
  if (!('reputation' in rewards)) return input;
  const normalized = normalizeReputation(rewards.reputation);
  const nextRewards = { ...rewards };
  if (normalized == null) delete nextRewards.reputation;
  else nextRewards.reputation = normalized;
  return { ...record, rewards: nextRewards };
}
