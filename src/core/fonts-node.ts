/**
 * Node 端（vitest / 证据脚本）字体注册：把 `public/assets/fonts/` 里的随包字体
 * 注册进 @napi-rs/canvas，和浏览器端 `loadWebFonts()` 用同一份清单。
 */
import path from 'node:path';
import { GlobalFonts } from '@napi-rs/canvas';
import { ALL_BUNDLED_FONTS } from './fonts';

let registered = false;

/**
 * @param assetsRoot `public/assets` 的路径（默认按仓库根目录解析）
 */
export function registerNodeFonts(assetsRoot = path.resolve('public/assets')): void {
  if (registered) return;
  registered = true;
  for (const { family, file } of ALL_BUNDLED_FONTS) {
    try {
      GlobalFonts.registerFromPath(path.join(assetsRoot, file), family);
    } catch {
      /* 缺文件时让 canvas 走回退字体，不阻断测试 */
    }
  }
}
