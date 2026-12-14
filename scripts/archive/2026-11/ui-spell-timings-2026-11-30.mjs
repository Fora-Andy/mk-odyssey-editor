/**
 * 2026-11-30 法术两段时机：真实界面截图（法术卡页签）。
 *
 * 前置：vite dev 起在 5199；headless Chrome CDP 在 9333。
 * 用法：node scripts/archive/2026-11/ui-spell-timings-2026-11-30.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const ROOT = process.cwd();
const OUT = path.join(ROOT, 'docs/00_冲压预览/2026-11-30_法术两段时机');
fs.mkdirSync(OUT, { recursive: true });

const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 1684,
  height: 1005,
  deviceScaleFactor: 1,
  mobile: false,
});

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
  [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器')?.click();
  return true;
})()`);
await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 1000));

// 切到「法术卡」页签
await cdp.evaluate(`(() => {
  const tab = [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '法术卡');
  if (!tab) throw new Error('spell tab not found');
  tab.click();
  return true;
})()`);
await new Promise((r) => setTimeout(r, 800));

// 选「幻象杀手」（双色红白样本），并把两段时机都勾满 2 个
const state = await cdp.evaluate(`(() => {
  const pickers = [...document.querySelectorAll('.timing-picker')];
  if (pickers.length < 2) return { pickers: pickers.length, error: 'expect 2 timing pickers' };
  const pick = (index, names) => {
    const root = pickers[index];
    for (const name of names) {
      const label = [...root.querySelectorAll('label.timing-choice')].find((l) => l.textContent.trim() === name);
      if (label && !label.querySelector('input').checked) label.click();
    }
  };
  pick(0, ['战斗', '移动力']);
  pick(1, ['战斗', '特殊']);
  return { pickers: pickers.length, labels: [...document.querySelectorAll('.field > span')].map((s) => s.textContent.trim()).slice(0, 12) };
})()`);

await new Promise((r) => setTimeout(r, 1200));
await cdp.screenshot(path.join(OUT, 'UI_法术两段时机.png'));
console.log(JSON.stringify({ out: OUT, state }, null, 2));
await cdp.close();
