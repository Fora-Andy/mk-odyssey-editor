/**
 * 2026-12-15：敌人冻结区（src/types/enemy/**）里的诊断/布局原因目前是中文，
 * 不在冻结期内改这些文件，而是在英文界面展示时按模板翻译。
 * 任何未匹配的提示原样返回，方便后续补充。
 */
import type { Lang } from './i18n';

type Rule = [RegExp, (match: string, ...args: string[]) => string];

const RULES: Rule[] = [
  // adapter warnings / layout reasons
  [/缺少图标定义：(.+?)（上方攻击能力 (\d+)）/g, (_, id, index) => `Missing icon definition: ${id} (top attack ability ${index})`],
  [/缺少图标定义：(.+?)（槽位 (.+?)）/g, (_, id, slot) => `Missing icon definition: ${id} (slot ${slot})`],
  [
    /图标 (.+?) 的数值已烘焙为 (.+?)，但记录为 (.+?)（槽位 (.+?)）/g,
    (_, icon, baked, value, slot) =>
      `Icon ${icon} has a baked value of ${baked}, but the record has ${value} (slot ${slot})`,
  ],
  [/遁逸\/弱点缺少第二个护甲值/g, () => 'Escape/Weakness is missing the second armor value'],
  [
    /弱点双甲未标定（作者草稿不作为基准）/g,
    () => 'Weakness double armor is not calibrated (the author draft is not a baseline)',
  ],
  [
    /弱点双甲未标定，进入显式手工模式/g,
    () => 'Weakness double armor is not calibrated; using explicit manual mode',
  ],
  [/信誉 (.+?) 缺少图片素材，已跳过/g, (_, value) => `Reputation ${value} has no image asset; skipped`],
  [/声誉 (.+?) 缺少图片素材，已跳过/g, (_, value) => `Reputation ${value} has no image asset; skipped`],
  [/缺少装饰图标定义：(.+)/g, (_, id) => `Missing decoration icon definition: ${id}`],
  [
    /召唤 (\d+) 枚：超出已标定的 1／2 枚组合/g,
    (_, count) => `Summons: ${count} exceeds the calibrated 1/2-token combinations`,
  ],
  [
    /召唤 (\d+) 枚：该组合未标定，按竖向续排兜底/g,
    (_, count) => `Summons: ${count}-token combination is not calibrated; falling back to vertical stacking`,
  ],
  [
    /召唤标记 (.+?) 不在 6 种白名单，已跳过/g,
    (_, marker) => `Summon marker ${marker} is not in the six-color whitelist; skipped`,
  ],
  [
    /召唤标记 (.+?) 不在 6 种白名单$/g,
    (_, marker) => `Summon marker ${marker} is not in the six-color whitelist`,
  ],
  [
    /名望右侧 (\d+) 项：声誉／派系／蛛网最多两项，禁止三项同时存在/g,
    (_, count) =>
      `Right of Fame: ${count} items; reputation / sect / spider web allow at most two, never all three`,
  ],
  [
    /底部组合 (.+?) 未标定，存在重叠/g,
    (_, combo) => `Bottom combination ${combo} is not calibrated and overlaps`,
  ],
  [/底部组合 (.+?) 未登记/g, (_, combo) => `Bottom combination ${combo} is not registered`],
  [/底部组合 (.+?) 未标定/g, (_, combo) => `Bottom combination ${combo} is not calibrated`],
  [
    /攻击签名 (.+?) 的框数少于攻击段数/g,
    (_, id) => `Attack signature ${id} has fewer boxes than attack segments`,
  ],
  [/攻击 (\d+) 段组合未标定/g, (_, count) => `Attack combination with ${count} segments is not calibrated`],
  [
    /攻击 (\d+) 段：该组合未标定，全部保留，需手工布局/g,
    (_, count) => `Attack: ${count} segments; combination is not calibrated, all kept, manual layout required`,
  ],
  [
    /未知攻击元素：(.+?)（未标定该元素的单段锚点）/g,
    (_, element) => `Unknown attack element: ${element} (no calibrated single-segment anchor)`,
  ],
  [
    /右侧防御簇在固定可见尺寸 (\d+)px 下无法同时满足安全圆、区域和攻击能力避让/g,
    (_, size) =>
      `Right defence cluster at fixed visible size ${size}px cannot satisfy the safety circle, region, and ability avoidance at the same time`,
  ],
  [
    /手工布局：右侧能力使用 attackAbility\.\* 显式坐标，未经过自动避障求解/g,
    () =>
      'Manual layout: right abilities use explicit attackAbility.* coordinates without automatic avoidance solving',
  ],
  [
    /自动布局忽略 attackAbility\.\* 的显式坐标（需要旧卡坐标请在表单勾选手工布局）/g,
    () =>
      'Automatic layout ignores explicit attackAbility.* coordinates (check manual layout in the form to use old card coordinates)',
  ],
  [/^(.+) 遮挡名望数字 (\d+)$/g, (_, key, value) => `${key} covers the Fame number ${value}`],
  [
    /右侧能力 (.+?) 缺少可见形状，无法终审/g,
    (_, id) => `Right ability ${id} has no visible shape; final check impossible`,
  ],
  [
    /右侧能力 (.+?) 越出裁切红圈（最外点超出 (\d+(?:\.\d+)?)px）/g,
    (_, id, gap) => `Right ability ${id} extends outside the red crop circle (outermost point exceeds by ${gap}px)`,
  ],
  [
    /单项右侧能力偏离水平中轴（可见中心 y=([\d.]+)）/g,
    (_, y) => `Single right ability is off the horizontal center axis (visible center y=${y})`,
  ],
  [
    /第一项偏离水平中线（可见中心 y=([\d.]+)，期望 230\.5…280）/g,
    (_, y) => `First item is off the horizontal center line (visible center y=${y}, expected 230.5…280)`,
  ],
  [
    /槽位次序异常（期望 下>中>上）：(.+)/g,
    (_, values) => `Slot order anomaly (expected bottom > middle > top): ${values}`,
  ],
  [
    /右侧能力 (.+?) 与 (.+?) 可见形状重叠过多（([\d.]+)% > (\d+)%）/g,
    (_, a, b, overlap, limit) => `Right abilities ${a} and ${b} overlap too much (${overlap}% > ${limit}%)`,
  ],
  [
    /右侧能力 (.+?) 被 (.+?) 遮挡过多（([\d.]+)% > (\d+)%）/g,
    (_, a, blocker, occlusion, limit) => {
      const who = blocker === '预留内容' ? 'reserved content' : blocker;
      return `Right ability ${a} is occluded too much by ${who} (${occlusion}% > ${limit}%)`;
    },
  ],
  [
    /右侧能力在 55% 尺度下限内无可行布局，需手工布局/g,
    () => 'No feasible layout for right abilities at the 55% scale floor; manual layout required',
  ],
  [
    /右侧能力在 55% 尺度下限内无完全可行布局，已使用最小重叠兜底（超出约 ([\d.]+)%），需人工确认/g,
    (_, violation) =>
      `No fully feasible layout for right abilities at the 55% scale floor; using the minimum-overlap fallback (exceeds by about ${violation}%), manual confirmation required`,
  ],
  [
    /攻击能力 (\d+) 项：超出中\/下\/上三槽位，未标定/g,
    (_, count) => `Attack abilities: ${count} items exceed the middle/bottom/top slots; not calibrated`,
  ],
  [
    /攻击能力 (.+?) 无法完整放入裁切圆/g,
    (_, id) => `Attack ability ${id} cannot fit completely inside the crop circle`,
  ],
  [/攻击能力 (.+?) 缺少参考尺寸/g, (_, id) => `Attack ability ${id} is missing reference dimensions`],
  [
    /攻击 (\d+) 段（(.+?)）在统一槽位、整组平移与整组缩放后仍无法满足安全圆、解叠、数字保护或组件避让/g,
    (_, count, combo) =>
      `Attack: ${count} segments (${combo}) still cannot satisfy the safety circle, overlap removal, number protection, or component avoidance after unified slots, group translation and group scaling`,
  ],
  [
    /攻击 (\d+) 段通用布局未标定/g,
    (_, count) => `Generic layout for ${count} attack segments is not calibrated`,
  ],
  [/攻击 (\d+) 段安全校正不适用/g, (_, count) => `Safety correction for ${count} attack segments does not apply`],
  [
    /攻击段 (\d+) 缺少安全校正度量/g,
    (_, index) => `Attack segment ${index} is missing safety correction metrics`,
  ],
  [
    /护甲左侧防御 (\d+) 项，超出三个三角槽位/g,
    (_, count) => `Armor-left defence has ${count} items; exceeds the three triangle slots`,
  ],
  [
    /护甲右侧共有 (\d+) 项（含抗性、守卫、其它防御），(遁逸时)?最多 (\d+) 项/g,
    (_, count, escape, limit) =>
      `Armor-right defence has ${count} items (resistances, guard, other defence)${escape ? ' with Escape' : ''}; at most ${limit} items`,
  ],
  [
    /城防与无城防互斥，不能同时占用左槽/g,
    () => 'Fortified city and Unfortified are mutually exclusive; they cannot both occupy the left slot',
  ],
  [
    /护甲(左|右)侧三角簇无法同时满足安全圆与护甲数字保护/g,
    (_, side) => `Armor-${side === '左' ? 'left' : 'right'} triangle cluster cannot satisfy both the safety circle and armor-number protection`,
  ],
  [/^预留内容$/g, () => 'reserved content'],

  // enemy PSD export errors (from src/core/enemy-psd.ts)
  [
    /PSD 导出中止：缺少模板原图素材（(.+)）/g,
    (_, asset) => `PSD export aborted: missing template-page asset (${asset})`,
  ],
  [/PSD 导出中止：未标定布局（(.+)）/g, (_, reasons) => `PSD export aborted: uncalibrated layout (${reasons})`],
  [/PSD 导出中止：(.+)/g, (_, reason) => `PSD export aborted: ${reason}`],
];

/** 把敌人区域的中文诊断消息按当前语言呈现；英文界面下只翻译已知模板。 */
export function localizeEnemyDiagnostic(message: string, lang: Lang): string {
  if (lang !== 'en' || !/[\u4e00-\u9fff]/.test(message)) return message;
  let result = message;
  for (const [pattern, replacer] of RULES) result = result.replace(pattern, replacer);
  return result
    .replace(/；/g, '; ')
    .replace(/（/g, '(')
    .replace(/）/g, ')');
}
