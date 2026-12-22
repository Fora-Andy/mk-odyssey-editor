/**
 * 卡面字体的唯一出处。
 *
 * 作者在《PnP/Fonts.txt》里列的字体：
 * - 标题：ITC Benguiat Pro Book（商业字体，用不了）/ **Bangle Normal**（免费，作者自己用的就是它）
 * - 正文：**MoolBoran Regular**（免费）/ FaberSansPro-Halbfett（免费，作者卡面里的小字/强调）
 * - 中文标题：官方中文卡是「较重的宋体」，原方案回退到 STSong 但在 canvas 里不合成粗体，
 *   所以渲染出来偏细。这里打包 **Source Han Serif SC Heavy**（OFL）做中文标题，
 *   缺字（空格、中文标点）自动回退到 STSong/SimSun。
 *
 * 字体文件都在 `public/assets/fonts/`，随仓库一起走：
 * - 浏览器：`loadWebFonts()` 用 FontFace 注册（按 BASE_URL 拼路径，支持子路径部署）
 * - Node（测试/脚本）：`fonts-node.ts` 的 `registerNodeFonts()` 用 GlobalFonts 注册
 *
 * 语言跟编辑器右上角语言一致：`setFontLang(lang)` 后，所有 renderer 都按当前语言取字体栈。
 */
import { assetUrl } from './asset-url';

type FontLang = 'zh' | 'en';

export const FONT_FAMILIES = {
  /** 拉丁标题（作者的免费替代，ITC Benguiat Pro Book 是商业字体） */
  bangle: 'Bangle Normal',
  /** 中文标题：Source Han Serif SC Heavy（OFL） */
  hanSerifHeavy: 'Source Han Serif SC Heavy',
  /** 英文正文：MoolBoran（作者卡面正文用的就是它） */
  moolboran: 'MoolBoran',
  /** 英文强调/小字：FaberSansPro-Halbfett 的精简子集 */
  faber: 'Faber Sans Pro 85',
  /** 增生卡标题：作者指定「怨霊」字体（PSD 内部名 onryou） */
  onryou: 'onryou',
} as const;

interface BundledFont {
  family: string;
  /** 相对 public/assets 的路径 */
  file: string;
}

/** 随应用打包的字体文件；浏览器与 Node 共用这一份清单。 */
export const BUNDLED_FONTS: BundledFont[] = [
  { family: FONT_FAMILIES.bangle, file: 'fonts/Bangle-Normal.ttf' },
  { family: FONT_FAMILIES.moolboran, file: 'fonts/MoolBoran-Regular.ttf' },
  { family: FONT_FAMILIES.faber, file: 'fonts/FaberSansPro-85.otf' },
];

/** 增生卡按需加载的字体；不跟着通用卡面字体一起预载，避免 14MB 字体拖慢其它工作区。 */
export const PROLIFERATION_FONT: BundledFont = {
  family: FONT_FAMILIES.onryou,
  file: 'fonts/onryou.ttf',
};

/** Node 端注册用：所有随包字体（含增生标题字体）。 */
export const ALL_BUNDLED_FONTS: BundledFont[] = [...BUNDLED_FONTS, PROLIFERATION_FONT];

let currentLang: FontLang = 'zh';

/** 由编辑器语言切换调用（右上角 中文/EN）。 */
export function setFontLang(lang: FontLang): void {
  currentLang = lang;
}

export function getFontLang(): FontLang {
  return currentLang;
}

/**
 * 中文保持原字体（STSong / SimHei），不随语言变化；
 * 英文模式只在字体栈最前面加英文字体，中文仍逐字回退到原来的中文字体。
 */
const TITLE_ZH = `"STSong", "SimSun", serif`;
const TITLE_EN = `"${FONT_FAMILIES.bangle}", "STSong", "SimSun", serif`;
const BODY_ZH = `"SimHei", "Microsoft YaHei", "Noto Sans SC", sans-serif`;
const BODY_EN = `"${FONT_FAMILIES.moolboran}", "${FONT_FAMILIES.faber}", "SimHei", "Microsoft YaHei", sans-serif`;

/**
 * 字体完全按**界面语言**选（2026-12-01 修订）：
 * - 中文界面：STSong / SimHei，和加字体功能之前完全一致；
 * - 英文界面：Bangle / MoolBoran。英文界面里输入中文会显示方框或缺字，属于预期，
 *   数据本身保存原文，切回中文界面即恢复显示。
 */
export function titleFont(lang: FontLang = currentLang): string {
  return lang === 'en' ? TITLE_EN : TITLE_ZH;
}

/** 增生卡标题固定使用「怨霊」；缺字时回退到宋体。 */
export function proliferationTitleFont(): string {
  return `"${FONT_FAMILIES.onryou}", "STSong", "SimSun", serif`;
}

/** 怨霊字体没有（或映射为空字形）的个别汉字，逐字回退到宋体。 */
export function proliferationTitleFallbackFont(): string {
  return `"STSong", "SimSun", serif`;
}

/** 卡面正文/效果文字：中文 SimHei，英文 MoolBoran。 */
export function bodyFont(lang: FontLang = currentLang): string {
  return lang === 'en' ? BODY_EN : BODY_ZH;
}

/** 数字/徽记：两种语言都用 Bangle（作者自己的卡面数字就是它）。 */
export function numeralFont(): string {
  return `"${FONT_FAMILIES.bangle}", "Arial Black", serif`;
}

/**
 * 英文卡面的字号放大倍数。
 *
 * Bangle / MoolBoran 的字面（ascent）比中文小很多：同样 29px，
 * SimHei 的「移动力」高约 23px，而 MoolBoran 的「move」只有 13px（≈0.57）。
 * 所以英文默认字号按倍数放大，再在超出文本框时逐级缩小（见 renderer 的 fit 逻辑）。
 */
export const FONT_SIZE_SCALE = {
  title: { zh: 1, en: 1.15 },
  body: { zh: 1, en: 1.7 },
} as const;

export function titleScale(lang: FontLang = currentLang): number {
  return lang === 'en' ? FONT_SIZE_SCALE.title.en : 1;
}

export function bodyScale(lang: FontLang = currentLang): number {
  return lang === 'en' ? FONT_SIZE_SCALE.body.en : 1;
}

/**
 * 中文标题的伪粗体描边宽度（相对字号）。
 * STSong 没有粗体字重，直接用同色描边加粗，字体本身不换。
 */
export function titleBoldStroke(size: number, lang: FontLang = currentLang): number {
  if (lang === 'en') return 0;
  return Math.max(0.8, size * 0.05);
}
const webFontPromises = new Map<string, Promise<void>>();

function loadWebFont({ family, file }: BundledFont): Promise<void> {
  const cached = webFontPromises.get(family);
  if (cached) return cached;
  const promise = (async () => {
    if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return;
    try {
      const face = new FontFace(family, `url(${assetUrl(file)})`);
      await face.load();
      document.fonts.add(face);
    } catch {
      /* 单个字体失败不阻塞渲染，回退字体继续用 */
    }
  })();
  webFontPromises.set(family, promise);
  return promise;
}

/**
 * 浏览器端注册随包字体。必须在画第一帧之前 await（否则 canvas 会先用回退字体画）。
 * Node 端调用时直接 resolve（测试用 fonts-node.ts）。
 */
export function loadWebFonts(): Promise<void> {
  return Promise.all(BUNDLED_FONTS.map(loadWebFont)).then(() => undefined);
}

/** 增生卡专用标题字体按需加载。 */
export function loadProliferationFont(): Promise<void> {
  return loadWebFont(PROLIFERATION_FONT);
}
