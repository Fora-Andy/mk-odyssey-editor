/**
 * 2026-12-13 验收：行动卡预览尺寸与其它卡牌统一（原来 48vh，其它 56vh）。
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node scripts/archive/2026-12/ui-preview-size-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_神器外发光与预览尺寸');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
const errors = [];

const measure = (selector) =>
  cdp.evaluate(`(() => {
    const canvas = document.querySelector('${selector}');
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    return { width: Math.round(rect.width * 10) / 10, height: Math.round(rect.height * 10) / 10 };
  })()`);

try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1684, height: 1005, deviceScaleFactor: 1, mobile: false });
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', (p) => errors.push(`exception: ${p.exceptionDetails.text}`));

  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(600);

  // 法术卡（基准）
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '功能牌'))?.click()`);
  await wait(400);
  await cdp.evaluate(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '法术卡'))?.click()`);
  await cdp.waitFor(`document.querySelector('canvas.preview') !== null`, { timeout: 30000 });
  await wait(900);
  const spell = await measure('canvas.preview');
  await cdp.screenshot(path.join(OUT, '01_配图_法术卡预览尺寸.png'));

  // 行动卡
  await cdp.evaluate(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '行动卡'))?.click()`);
  await cdp.waitFor(`document.querySelector('canvas.preview') !== null`, { timeout: 30000 });
  await wait(1200);
  const action = await measure('canvas.preview');
  await cdp.screenshot(path.join(OUT, '02_配图_行动卡预览尺寸.png'));

  console.log('法术卡预览:', spell);
  console.log('行动卡预览:', action);
  fs.writeFileSync(
    path.join(OUT, '03_预览尺寸.json'),
    `${JSON.stringify({ spell, action, errors }, null, 2)}\n`,
    'utf8',
  );

  if (!spell || !action) throw new Error('没找到预览画布');
  if (Math.abs(spell.width - action.width) > 2) {
    throw new Error(`预览宽度不一致：法术 ${spell.width} vs 行动 ${action.width}`);
  }
  if (errors.length) throw new Error(`控制台错误：${errors.join(' | ')}`);
  console.log('预览尺寸统一，验收通过');
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
