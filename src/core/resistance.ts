/** 抗性字段归一：记录里存 `ice / fire / physical / arcane`，图标 id 才是 `resist.*`。
 *
 * 2026-12-10 修复：旧 UI 把 `resist.ice` 直接写进了 `defence.resistances`，导致
 *   - 已有抗性的 chip 显示为未选中；
 *   - 再点一次会追加同义项，右侧出现重复图标 / 数量虚高。
 * 载入项目时统一把 `resist.*` 还原成短名并去重。
 */

const RESISTANCE_ALIASES: Record<string, string> = {
  'resist.ice': 'ice',
  'resist.fire': 'fire',
  'resist.physical': 'physical',
  'resist.arcane': 'arcane',
};

export function normalizeResistanceId(id: string): string {
  return RESISTANCE_ALIASES[id] ?? id;
}

export function normalizeResistances(list: readonly string[] | undefined): string[] {
  const out: string[] = [];
  for (const item of list ?? []) {
    const normalized = normalizeResistanceId(item);
    if (!out.includes(normalized)) out.push(normalized);
  }
  return out;
}
