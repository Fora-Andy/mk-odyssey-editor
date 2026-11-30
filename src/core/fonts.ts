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
export type FontLang = 'zh' | 'en';

export const FONT_FAMILIES = {
  /** 拉丁标题（作者的免费替代，ITC Benguiat Pro Book 是商业字体） */
  bangle: 'Bangle Normal',
  /** 中文标题：Source Han Serif SC Heavy（OFL） */
  hanSerifHeavy: 'Source Han Serif SC Heavy',
  /** 英文正文：MoolBoran（作者卡面正文用的就是它） */
  moolboran: 'MoolBoran',
  /** 英文强调/小字：FaberSansPro-Halbfett 的精简子集 */
  faber: 'Faber Sans Pro 85',
} as const;

export interface BundledFont {
  family: string;
  /** 相对 public/assets 的路径 */
  file: string;
}

/** 随应用打包的字体文件；浏览器与 Node 共用这一份清单。 */
export const BUNDLED_FONTS: BundledFont[] = [
  { family: FONT_FAMILIES.bangle, file: 'fonts/Bangle-Normal.ttf' },
  { family: FONT_FAMILIES.hanSerifHeavy, file: 'fonts/SourceHanSerifSC-Heavy.ttf' },
  { family: FONT_FAMILIES.moolboran, file: 'fonts/MoolBoran-Regular.ttf' },
  { family: FONT_FAMILIES.faber, file: 'fonts/FaberSansPro-85.otf' },
];

let currentLang: FontLang = 'zh';

/** 由编辑器语言切换调用（右上角 中文/EN）。 */
export function setFontLang(lang: FontLang): void {
  currentLang = lang;
}

export function getFontLang(): FontLang {
  return currentLang;
}

const TITLE_ZH = `"${FONT_FAMILIES.hanSerifHeavy}", "STSong", "SimSun", serif`;
const TITLE_EN = `"${FONT_FAMILIES.bangle}", "STSong", serif`;
const BODY_ZH = `"SimHei", "Microsoft YaHei", "Noto Sans SC", sans-serif`;
const BODY_EN = `"${FONT_FAMILIES.moolboran}", "${FONT_FAMILIES.faber}", "Segoe UI", sans-serif`;
const EMPHASIS_EN = `"${FONT_FAMILIES.faber}", "${FONT_FAMILIES.moolboran}", sans-serif`;

/** 卡牌标题（行动/法术/神器/部队）：中文重宋体，英文 Bangle。 */
export function titleFont(lang: FontLang = currentLang): string {
  return lang === 'en' ? TITLE_EN : TITLE_ZH;
}

/** 卡面正文/效果文字：中文黑体，英文 MoolBoran。 */
export function bodyFont(lang: FontLang = currentLang): string {
  return lang === 'en' ? BODY_EN : BODY_ZH;
}

/** 卡面强调小字（英文用 FaberSansPro，中文仍用黑体）。 */
export function emphasisFont(lang: FontLang = currentLang): string {
  return lang === 'en' ? EMPHASIS_EN : BODY_ZH;
}

/** 数字/徽记：两种语言都用 Bangle（作者自己的卡面数字就是它）。 */
export function numeralFont(): string {
  return `"${FONT_FAMILIES.bangle}", "Arial Black", serif`;
}

let webFontsPromise: Promise<void> | null = null;

/**
 * 浏览器端注册随包字体。必须在画第一帧之前 await（否则 canvas 会先用回退字体画）。
 * Node 端调用时直接 resolve（测试用 fonts-node.ts）。
 */
export function loadWebFonts(): Promise<void> {
  if (webFontsPromise) return webFontsPromise;
  webFontsPromise = (async () => {
    if (typeof document === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) return;
    // 延迟 import，避免 Node 测试把浏览器模块带进来
    const { assetUrl } = await import('./assets');
    await Promise.all(
      BUNDLED_FONTS.map(async ({ family, file }) => {
        try {
          const face = new FontFace(family, `url(${assetUrl(file)})`);
          await face.load();
          document.fonts.add(face);
        } catch {
          /* 单个字体失败不阻塞渲染，回退字体继续用 */
        }
      }),
    );
  })();
  return webFontsPromise;
}
