/**
 * vitest 全局字体注册：把 `public/assets/fonts/` 里的随包字体（Bangle / Source Han Serif Heavy /
 * MoolBoran / FaberSansPro）注册进 @napi-rs/canvas，外加测试里一直用的 Windows 中文字体。
 *
 * 以前每个测试文件各自 registerFromPath，漏注册就会静默回退到别的字体、让断言失真。
 */
import { registerNodeFonts } from '../src/core/fonts-node';

registerNodeFonts();

// 中文正文/回退字体（Windows 自带，测试环境假定存在；缺了也不报错）
const windowsFonts: [string, string][] = [
  ['C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei'],
  ['C:/Windows/Fonts/simhei.ttf', 'SimHei'],
  ['C:/Windows/Fonts/simsun.ttc', 'SimSun'],
  ['C:/Windows/Fonts/STSONG.TTF', 'STSong'],
  ['C:/Windows/Fonts/ariblk.ttf', 'Arial Black'],
];

const { GlobalFonts } = await import('@napi-rs/canvas');
for (const [path, family] of windowsFonts) {
  try {
    GlobalFonts.registerFromPath(path, family);
  } catch {
    /* 可选字体，缺失时让 canvas 回退 */
  }
}
