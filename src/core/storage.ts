/** 项目文件（JSON）与本地草稿保存。 */

import { z } from 'zod';
import { enemyRecordSchema, validateEnemyCollection } from './schema';
import type { EnemyRecord } from './types';

export const PROJECT_VERSION = 1;
export const STORAGE_KEY = 'mk-odyssey-card-generator/project-v1';

/** 2026-11-29 起从攻击能力中删除的误录入项。 */
export const DEPRECATED_ATTACK_ABILITIES = new Set(['ability.heal', 'ability.chase']);

/** 载入旧项目/存档时清掉已废弃的攻击能力，并把守卫 0 归一为“没有守卫”。 */
export function migrateEnemyRecord(record: EnemyRecord): EnemyRecord {
  const abilities = record.attackAbilities ?? [];
  const cleaned = abilities.filter((id) => !DEPRECATED_ATTACK_ABILITIES.has(id));
  const guardZero = record.defence.guard === 0;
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
  if (cleaned.length === abilities.length && !guardZero && !oldWall && !oldCross && !needsSummonMigration) return record;
  return {
    ...record,
    attacks,
    attackAbilities: cleaned,
    defence: guardZero ? { ...record.defence, guard: undefined } : record.defence,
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
  const parsed = fileSchema.safeParse(raw);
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
