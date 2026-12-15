/**
 * 2026-12-14 PSD 导出的图层名 / 组名 / 占位文字按界面语言本地化。
 *
 * 卡面文字本身是作者录入的内容，不翻译；这里只翻译**由程序生成的**名字：
 * 图层名、组名、占位文字（如「基本效果（占位）」）、动态生成的层名（如状态标记名）。
 * 语言取自 `getFontLang()`（界面语言设置时同步写入）。
 */
import { getFontLang } from '../fonts';

/** 中文层名 → 英文（导出 PSD 时只有界面为英文才会替换） */
const EN: Record<string, string> = {
  // 组名
  背景: 'Background',
  '背景（模板）': 'Background (template)',
  '背景（底色）': 'Background (base colour)',
  编号: 'Number',
  标题: 'Title',
  插画: 'Artwork',
  底色: 'Base colour',
  底图: 'Base image',
  费用与等级: 'Cost & level',
  横幅与防御: 'Banner & defence',
  护甲: 'Armour',
  卡面图标: 'Card icons',
  抗性: 'Resistances',
  魔力底色: 'Magic backgrounds',
  牌框: 'Frame',
  牌框与插画: 'Frame & artwork',
  时机: 'Timings',
  时机与角标: 'Timings & badge',
  图标: 'Icons',
  文字: 'Text',
  招募地点: 'Recruit locations',
  正文: 'Body',
  // 图层名
  '背景（黑夜底纹）': 'Background (night base)',
  '背景（黑夜面板）': 'Background (night plate)',
  标题底: 'Title plate',
  '部队背景（PSD）': 'Unit background (PSD)',
  '部队牌框（PSD）': 'Unit frame (PSD)',
  插画占位: 'Artwork placeholder',
  '普通部队插画占位': 'Regular Unit artwork placeholder',
  '精英部队插画占位': 'Elite Unit artwork placeholder',
  法术: 'Spell',
  等级: 'Level',
  防御: 'Defence',
  防御盾: 'Defence shield',
  费用: 'Cost',
  费用底: 'Cost plate',
  横幅: 'Banner',
  基本标题: 'Basic title',
  '基本效果（占位）': 'Basic effect (placeholder)',
  基本效果: 'Basic effect',
  角标: 'Badge',
  旧版整图: 'Legacy full image',
  '牌框装饰覆盖': 'Frame ornament overlay',
  强化效果: 'Strong effect',
  '强化效果（占位）': 'Strong effect (placeholder)',
  强力标题: 'Strong title',
  强力效果: 'Strong effect',
  '强力效果（占位）': 'Strong effect (placeholder)',
  '基础效果（占位）': 'Basic effect (placeholder)',
  文本框: 'Text box',
  正文底: 'Body plate',
  正文分隔线: 'Body divider',
  '部队能力文字（占位）': 'Unit ability text (placeholder)',
  '底纹（PSD）': 'Base texture (PSD)',
  // 状态标记
  '无法特殊招募': 'Cannot special recruit',
  x2: 'x2',
  '+-': '+-',
  '魔力招募（红）': 'Mana Recruit (Red)',
  '魔力招募（白）': 'Mana Recruit (White)',
  '魔力招募（绿）': 'Mana Recruit (Green)',
  '魔力招募（蓝）': 'Mana Recruit (Blue)',
  '魔力招募（金）': 'Mana Recruit (Gold)',
  '魔力招募（黑）': 'Mana Recruit (Black)',
  '魔力招募（全魔力）': 'Mana Recruit (All Mana)',
  // 召唤板块组名
  '01 地形': '01 Terrain',
  '02 召唤标记': '02 Summon markers',
  '03 地点与左右墙': '03 Site & side walls',
  '04 下侧墙': '04 Bottom walls',
  '05 地点特性': '05 Site trait',
  '基础效果': 'Basic effect',
  '基本时机': 'Basic timings',
  '强力时机': 'Strong timings',
  '文本框（双效果）': 'Text box (dual effect)',
  '文本框（单效果）': 'Text box (single effect)',
  '效果（单段）': 'Effect (single)',
  '00 模板原图': '00 Template original',
};

function isEnglish(): boolean {
  return getFontLang() === 'en';
}

/** 把一个程序生成的图层名/组名按当前语言本地化（未收录的保持原样） */
export function localizeLayerLabel(name: string): string {
  if (!isEnglish()) return name;
  if (EN[name]) return EN[name];
  // 「xxx（栅格备份）」这类后缀
  if (name.endsWith('（栅格备份）')) {
    const head = name.slice(0, -'（栅格备份）'.length);
    return `${EN[head] ?? head} (raster backup)`;
  }
  return name;
}

/** 把占位文字按当前语言本地化（用于卡面文字为空时的兜底） */
export function localizePlaceholder(text: string): string {
  if (!isEnglish()) return text;
  return EN[text] ?? text;
}
