/**
 * PSD 文本层的字体选择：尽量用和 Canvas 渲染一致的字体名。
 * Photoshop 缺字体时会自行替换；用户仍可在文本层里改字体。
 */
import { FONT_FAMILIES, getFontLang } from '../fonts';

export function psTitleFont(lang: 'zh' | 'en' = getFontLang()): string {
  return lang === 'en' ? FONT_FAMILIES.bangle : 'STSong';
}

export function psBodyFont(lang: 'zh' | 'en' = getFontLang()): string {
  return lang === 'en' ? FONT_FAMILIES.moolboran : 'SimHei';
}

/** 费用 / 防御 / 等级等数字：和卡面数字一致，用 Bangle。 */
export function psNumeralFont(): string {
  return FONT_FAMILIES.bangle;
}

/** 右下角卡号：Canvas 侧用的是 Segoe UI / Microsoft YaHei 小字。 */
export function psCardNumberFont(): string {
  return 'Segoe UI';
}
