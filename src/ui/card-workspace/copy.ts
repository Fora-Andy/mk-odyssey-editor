import type { CardKind } from '../../core/cards/types';
import type { Lang } from '../i18n';

export function workspaceHint(kind: CardKind, lang: Lang): string {
  if (kind === 'spell') {
    return lang === 'en'
      ? 'Portrait 822×1122. Dual-color/holy use the author background plates; basic and strong effects each have a title, a text box with outer glow, and their own up-to-2 timing stack on the left. Night uses the programmatic fallback.'
      : '竖版 822×1122。双色/神圣使用作者背景板；基本效果和强力效果各有一套标题、文字框（带外发光）和各自的时机列（每段最多 2 个，左侧自上而下）；黑夜法术暂时使用程序绘制底。';
  }
  if (kind === 'artifact') {
    return lang === 'en'
      ? 'Portrait 822×1122. Top = optional imported artwork (otherwise wood texture); title; two effect blocks; up to 5 timings at the top-left.'
      : '竖版 822×1122。上＝可选插画（未导入时为木纹）；标题牌；两段效果；左上角最多 5 个时机；右下编号。';
  }
  return lang === 'en'
    ? 'Portrait 822×1122. Top = artwork; cost circle; rank; banner; defence shield; title; body.'
    : '竖版 822×1122。上＝插画；左上费用圆、右上等级、左竖幅、右盾防御；标题牌；正文。';
}

export function layoutZonesNote(kind: CardKind, lang: Lang): string {
  if (kind === 'spell') {
    return lang === 'en'
      ? 'Zones: two title plaques, each effect block has its own left timing column (up to 2 each, top-down), two effect windows following the author text layers, number. Dual-color/holy use the author background plates; night uses the code fallback.'
      : '分区：上下两个标题牌、两段各自最多 2 个时机图标（各自左侧时机列、自上而下）、按作者文字层摆放的两个效果框、编号；双色/神圣使用作者背景板，黑夜为程序占位。';
  }
  if (kind === 'artifact') {
    return lang === 'en'
      ? 'Zones: author wood-texture plate with optional artwork above the panel, up to 5 timings at the top-left, title plaque and one or two effect blocks (both baked into the author panel), number.'
      : '分区：作者木纹底 + 可选插画（在正文面板下方渐隐）、文本框面板（雕花角 / 标题牌 / 分隔线都已烘焙在面板里）、左上角最多 5 个时机、右下编号；双效果模板有上下两段，单效果模板整段一块。';
  }
  return lang === 'en'
    ? 'Zones: artwork, cost circle, rank, vertical banner, defence shield, title plaque, body, number.'
    : '分区：作者新部队 PSD 的背景 / 牌框 / 费用徽章 / 护甲 / 等级图层，编辑器在上面绘制标题、正文、费用数字与编号。';
}

export function layoutPlatesNote(lang: Lang): string {
  return lang === 'en'
    ? 'Spell cards use the author 822×1122 plates; night spells = shared purple base + per-colour panel (all four colours). Text is clipped to the effect windows and uses an outer glow.'
    : '法术卡用作者 822×1122 背景板；黑夜法术 = 通用紫底 + 四色面板。正文按效果框裁切并带外发光。';
}
