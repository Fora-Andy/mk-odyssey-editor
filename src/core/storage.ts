/** 项目文件（JSON）与本地草稿保存。 */

import { z } from 'zod';
import { enemyRecordSchema, validateEnemyCollection } from './schema';
import { normalizeRecordReputation, normalizeReputation } from './reputation';
import { normalizeResistances } from './resistance';
import type { EnemyRecord } from './types';
import { PROJECT_VERSION, STORAGE_KEY } from './app-constants';

export { PROJECT_VERSION, STORAGE_KEY };

/** 2026-11-29 起从攻击能力中删除的误录入项。 */
export const DEPRECATED_ATTACK_ABILITIES = new Set(['ability.heal', 'ability.chase']);

/**
 * 2026-12-08 声誉图标统一为 71×78 槽位；更早的逐卡覆盖是 94×96。
 * 旧存档里这类尺寸覆盖会让 +N 图标按 94×96 放大、越过裁切线
 * （18 恶饿鹅在“直接选中”时最明显；改一次声誉下拉会删掉覆盖，所以看起来像是恢复了）。
 * 载入时按原中心换算成 71×78，既保留位置，又不会把旧尺寸带进新画面。
 */
const REPUTATION_BOX = { width: 71, height: 78 };

/** 载入旧项目/存档时清掉已废弃的攻击能力，并把守卫 0 归一为“没有守卫”。 */
export function migrateEnemyRecord(record: EnemyRecord): EnemyRecord {
  const abilities = record.attackAbilities ?? [];
  const cleaned = abilities.filter((id) => !DEPRECATED_ATTACK_ABILITIES.has(id));
  const guardZero = record.defence.guard === 0;
  const resistances = normalizeResistances(record.defence.resistances);
  const resistancesChanged = resistances.length !== record.defence.resistances.length
    || resistances.some((id, index) => id !== record.defence.resistances[index]);
  const reputation = normalizeReputation(record.rewards.reputation);
  const reputationChanged = reputation !== record.rewards.reputation;
  const rewards = reputationChanged
    ? (() => {
        const next = { ...record.rewards };
        if (reputation == null) delete next.reputation;
        else next.reputation = reputation;
        return next;
      })()
    : record.rewards;
  const oldWall = record.overrides?.find((o) => o.key === 'fakeCity.wall');
  const oldCross = record.overrides?.find((o) => o.key === 'fakeCity.cross');
  // 旧召唤攻击是“颜色 + 类型”两字段；新模型只有一个 summonType。
  // 旧 UI 里类型固定为控偶，颜色只是旧字段，因此统一迁移为控偶；只有颜色时颜色即类型。
  let attacks = record.attacks;
  const needsSummonMigration = attacks.some(
    (a) => a.summonColor != null || a.summonKind != null || (a.element === 'summon' && a.summonType == null),
  );
  if (needsSummonMigration) {
    attacks = attacks.map((a) => {
      if (a.element !== 'summon') return a;
      const { summonColor, summonKind, ...rest } = a;
      return {
        ...rest,
        summonType: rest.summonType ?? (summonKind === 'contraption' ? 'contraption' : summonColor ?? 'contraption'),
      };
    });
  }
  let overrides = record.overrides;
  if (oldWall || oldCross) {
    const box = oldWall ?? oldCross!;
    const size = 74;
    const boxX = box.x ?? 0;
    const boxY = box.y ?? 0;
    const boxW = box.width ?? size;
    const boxH = box.height ?? size;
    overrides = [
      ...(record.overrides ?? []).filter(
        (o) => o.key !== 'fakeCity.wall' && o.key !== 'fakeCity.cross',
      ),
      {
        key: 'fakeCity.noCity',
        x: Math.round(boxX + (boxW - size) / 2),
        y: Math.round(boxY + (boxH - size) / 2),
        width: size,
        height: size,
      },
    ];
  }
  const staleReputation = overrides?.some((o) => o.key === 'reputation'
    && o.width != null && o.height != null
    && (o.width !== REPUTATION_BOX.width || o.height !== REPUTATION_BOX.height));
  if (staleReputation && overrides) {
    overrides = overrides.map((o) => {
      if (o.key !== 'reputation' || o.width == null || o.height == null) return o;
      if (o.width === REPUTATION_BOX.width && o.height === REPUTATION_BOX.height) return o;
      return {
        ...o,
        x: o.x == null ? o.x : Math.round((o.x + o.width / 2 - REPUTATION_BOX.width / 2) * 100) / 100,
        y: o.y == null ? o.y : Math.round((o.y + o.height / 2 - REPUTATION_BOX.height / 2) * 100) / 100,
        width: REPUTATION_BOX.width,
        height: REPUTATION_BOX.height,
      };
    });
  }
  if (cleaned.length === abilities.length && !guardZero && !oldWall && !oldCross && !needsSummonMigration && !reputationChanged && !resistancesChanged && !staleReputation) return record;
  return {
    ...record,
    attacks,
    attackAbilities: cleaned,
    rewards,
    defence: guardZero || resistancesChanged
      ? {
          ...record.defence,
          guard: guardZero ? undefined : record.defence.guard,
          resistances,
        }
      : record.defence,
    overrides,
  };
}

export interface ProjectFile {
  version: number;
  savedAt: string;
  records: EnemyRecord[];
}

export function serializeProject(records: EnemyRecord[], savedAt: string = new Date().toISOString()): string {
  const file: ProjectFile = { version: PROJECT_VERSION, savedAt, records: records.map(migrateEnemyRecord) };
  return JSON.stringify(file, null, 2);
}

export type ParseProjectResult =
  | { ok: true; project: ProjectFile }
  | { ok: false; error: string };

export function parseProject(json: string): ParseProjectResult {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch (e) {
    return { ok: false, error: `JSON 解析失败：${(e as Error).message}` };
  }
  const fileSchema = z.object({
    version: z.number().int().positive(),
    savedAt: z.string().optional(),
    records: z.array(enemyRecordSchema).min(1),
  });
  const rawRecords = raw && typeof raw === 'object' && !Array.isArray(raw)
    ? (raw as { records?: unknown }).records
    : undefined;
  const normalizedRaw = raw && typeof raw === 'object' && !Array.isArray(raw) && Array.isArray(rawRecords)
    ? { ...(raw as Record<string, unknown>), records: rawRecords.map(normalizeRecordReputation) }
    : raw;
  const parsed = fileSchema.safeParse(normalizedRaw);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    return { ok: false, error: `项目结构不合法：${first.path.join('.')} ${first.message}` };
  }
  const project = parsed.data as ProjectFile;
  if (project.version > PROJECT_VERSION) {
    return { ok: false, error: `项目版本 ${project.version} 高于当前程序支持的 ${PROJECT_VERSION}` };
  }
  const collectionIssues = validateEnemyCollection(project.records);
  if (collectionIssues.length) {
    return { ok: false, error: `记录集合不合法：${collectionIssues[0].message}` };
  }
  return { ok: true, project: { ...project, records: project.records.map(migrateEnemyRecord), savedAt: project.savedAt ?? new Date().toISOString() } };
}
