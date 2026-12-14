/**
 * 2026-11-29 行动卡大图渐隐（面板下层）：真实界面截图验收。
 *
 * 前置：vite dev 起在 5199；headless Chrome CDP 在 9333。
 * 用法：node scripts/archive/2026-11/ui-action-art-fade-2026-11-29.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-29_行动大图羽化与出血线');
const ART = path.join(OUT, '素材示例_蘑菇.png');
fs.mkdirSync(OUT, { recursive: true });

const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('DOM.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 1684,
  height: 1005,
  deviceScaleFactor: 1,
  mobile: false,
});

const log = (...args) => console.log(...args);

await cdp.waitFor('document.body.innerText.includes("进入编辑器")', { timeout: 20000 });
await cdp.evaluate(`(() => {
  const enter = [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器');
  if (!enter) throw new Error('enter button not found');
  enter.click();
  return true;
})()`);
await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
await cdp.evaluate('localStorage.clear()');
await cdp.send('Page.reload', { ignoreCache: true });
await cdp.waitFor('document.body.innerText.includes("进入编辑器")', { timeout: 20000 });
await cdp.evaluate(`(() => {
  const enter = [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器');
  enter.click();
  return true;
})()`);
await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 1200));

// 切到行动卡页签
await cdp.evaluate(`(() => {
  const tab = [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '行动卡');
  if (!tab) throw new Error('action tab not found');
  tab.click();
  return true;
})()`);
await cdp.waitFor('document.querySelector("canvas.action-preview") !== null', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 800));

// 选“行进”这张样本，导入蘑菇大图
await cdp.evaluate(`(() => {
  const row = [...document.querySelectorAll('*')].find((el) => el.textContent.trim() === 'A01 行进');
  return true;
})()`);

const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
const { nodeId } = await cdp.send('DOM.querySelector', {
  nodeId: root.nodeId,
  selector: 'input[type=file][accept="image/*"]',
});
if (!nodeId) throw new Error('art file input not found');
await cdp.send('DOM.setFileInputFiles', { nodeId, files: [ART] });
await cdp.waitFor(
  `document.body.innerText.includes('插画已导入') || document.querySelector('canvas.action-preview') !== null`,
  { timeout: 15000 },
);
await new Promise((r) => setTimeout(r, 1500));

// 页面截图（参考线打开，黄线=渐隐中线）
await cdp.screenshot(path.join(OUT, 'UI_行动_大图_面板下层_参考线.png'));

// 预览画布本身（含参考线，822×1122）
const dataUrl = await cdp.evaluate(
  `document.querySelector('canvas.action-preview').toDataURL('image/png')`,
);
fs.writeFileSync(
  path.join(OUT, '预览画布_822_含参考线.png'),
  Buffer.from(String(dataUrl).split(',')[1], 'base64'),
);

const state = await cdp.evaluate(`(() => {
  const canvas = document.querySelector('canvas.action-preview');
  return { width: canvas.width, height: canvas.height, hint: document.querySelector('.hint')?.textContent?.trim() ?? '' };
})()`);
log(JSON.stringify({ out: OUT, state }, null, 2));
await cdp.close();
