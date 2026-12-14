/** 标准敌人 CSV 模板（与旧表导入器同一套列与白名单语法）。 */

export const TEMPLATE_HEADERS = [
  '编号',
  '名称',
  '颜色',
  '数量',
  '护甲',
  '双甲类型',
  '双甲高值',
  '攻击段',
  '名望',
  '有效名望',
  '声誉',
  '防御能力列表',
  '攻击能力列表',
  '召唤类型',
  '召唤敌人',
  '派系',
  '蜘蛛网',
  '备注',
  '源PSD',
] as const;

/** 示例行：明确标注，导入前请删除（避免把测试数据当正式设计） */
export const TEMPLATE_ROWS: string[][] = [
  [
    '900',
    '示例_重甲兵',
    '绿',
    '1',
    '4',
    '',
    '',
    '物理2+物理2',
    '3',
    '3',
    '0',
    '冰抗、守卫2',
    '迅捷、残暴',
    '绿0',
    '',
    '元素',
    '否',
    '示例行，导入前请删除',
    '',
  ],
  [
    '901',
    '示例_遁逸者',
    '棕',
    '1',
    '3',
    '遁逸',
    '6',
    '瘴气1(去除1手牌创伤)',
    '2',
    '2',
    '0',
    '遁逸3/6、火抗',
    '—',
    '—',
    '',
    '黑暗',
    '是',
    '示例行，导入前请删除',
    '',
  ],
];

function escapeCell(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function buildTemplateCsv(): string {
  const lines = [TEMPLATE_HEADERS as unknown as string[], ...TEMPLATE_ROWS];
  return '\uFEFF' + lines.map((row) => row.map(escapeCell).join(',')).join('\r\n') + '\r\n';
}

/** 字段字典（应用内展示/文档共用） */
export const FIELD_DICTIONARY: {
  field: string;
  values: string;
  note: string;
  fieldEn: string;
  valuesEn: string;
  noteEn: string;
}[] = [
  {
    field: '颜色',
    values: '绿 / 棕 / 紫 / 灰 / 红',
    note: '决定五色底',
    fieldEn: 'Color',
    valuesEn: 'Green / Brown / Purple / Gray / Red',
    noteEn: 'Sets the five-color base',
  },
  {
    field: '护甲',
    values: '0-99 整数',
    note: '单甲写这一列；遁逸/弱点写低值',
    fieldEn: 'Armor',
    valuesEn: '0–99 integer',
    noteEn: 'Single armor uses this column; for Escape/Weakness write the lower value',
  },
  {
    field: '双甲类型',
    values: '空 / 遁逸 / 弱点',
    note: '非空时必须在双甲高值写第二值',
    fieldEn: 'Double armor type',
    valuesEn: 'Blank / Escape / Weakness',
    noteEn: 'When not blank, the second value must be written in Double armor high value',
  },
  {
    field: '攻击段',
    values: '物理N / 火焰N / 寒冰N / 精神N / 瘴气N / 冰火N / 召唤攻击（控偶/绿/棕/紫/灰/红/白），用 + 连接',
    note: '可带括号修饰，如 瘴气1(去除1手牌创伤)；控偶与六色都只是召唤攻击的类型，同一层级；其它召唤攻击暂不支持',
    fieldEn: 'Attack segments',
    valuesEn:
      'Physical N / Fire N / Ice N / Mental N / Poison N / Cold Fire N / Summon attack (Contraption / Green / Brown / Purple / Gray / Red / White), joined with +',
    noteEn:
      'Parenthetical modifiers are allowed, e.g. Poison 1 (remove 1 Wound from hand). Contraption and the six colors are all summon attack types on the same level; other summon attacks are not supported yet.',
  },
  {
    field: '防御能力列表',
    values: '冰抗 / 火抗 / 物抗 / 城防 / 虚设城防 / 守卫N / 遁逸a/b / 弱点(...) / 自毁',
    note: '多个用 、 分隔；无法识别的值会让整行进入“需要人工整理”',
    fieldEn: 'Defence ability list',
    valuesEn:
      'Ice Resistance / Fire Resistance / Physical Resistance / Fortified city / Fake fortification / Guard N / Escape a/b / Weakness (...) / Self-destruct',
    noteEn:
      'Separate multiple values with commas; unrecognized values flag the whole row as "Need review"',
  },
  {
    field: '攻击能力列表',
    values: '迅捷 / 残暴 / 刺杀 / 胆小 / 剧毒 / 瘫痪 / 吸血 / 偷窃 / 煽动 / 笨重 / 进化 / 屏障 / 黑夜之子',
    note: '作用于全部攻击段；其它召唤攻击暂不支持',
    fieldEn: 'Attack ability list',
    valuesEn:
      'Swift / Brutal / Assassination / Timid / Poison / Paralyze / Vampiric / Steal / Incite / Cumbersome / Evolve / Barrier / Night Rules Apply',
    noteEn: 'Applies to all attack segments; other summon attacks are not supported yet',
  },
  {
    field: '召唤类型',
    values: '绿0 / 蓝1 / 绿1×2，用 + 连接',
    note: '颜色 + 数量；×N 表示重复出现',
    fieldEn: 'Summon type',
    valuesEn: 'Green 0 / Blue 1 / Green 1×2, joined with +',
    noteEn: 'Color + count; ×N means repeated',
  },
  {
    field: '派系',
    values: '元素 / 黑暗 / 议会',
    note: '议会? 需要人工确认',
    fieldEn: 'Sect',
    valuesEn: 'Elemental Force / Dark Expedition / Void Council',
    noteEn: 'Void Council? Needs manual confirmation',
  },
  {
    field: '蜘蛛网',
    values: '是 / 否',
    note: '',
    fieldEn: 'Spider web',
    valuesEn: 'Yes / No',
    noteEn: '',
  },
  {
    field: '声誉',
    values: '整数（可为负）',
    note: '0 不显示图标',
    fieldEn: 'Reputation',
    valuesEn: 'Integer (may be negative)',
    noteEn: '0 hides the icon',
  },
];
