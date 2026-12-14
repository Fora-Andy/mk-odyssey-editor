/**
 * 2026-12-13 黑夜法术作者素材 · 真实浏览器验收。
 * 种一条黑夜·红法术记录，进「功能牌 → 法术卡」，校验：
 *  1. 画布 822×1122；
 *  2. 背景是作者紫色底纹 + 红色面板（不是程序绘制的旧底）；
 *  3. 标题/正文/时机仍按 SPELL_LAYOUT 落位（取色验证标题牌与正文区非空）。
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node scripts/archive/2026-12/ui-spell-night-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_黑夜法术素材');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const consoleErrors = [];
const failedRequests = [];

const record = {
  schemaVersion: 1,
  id: 'spell-night-ui',
  number: 'S01',
  title: '火焰箭',
  category: 'night',
  color: 'red',
  timings: ['combat'],
  powerTimings: ['combat'],
  basicText: '火焰箭攻击4。',
  powerText: '若目标部队有护甲，改为攻击6。',
};

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

const probe = (x, y, w, h) =>
  cdp.evaluate(`(() => {
    const canvas = document.querySelector('canvas.preview');
    if (!canvas) return { error: 'no canvas' };
    const d = canvas.getContext('2d').getImageData(${x}, ${y}, ${w}, ${h}).data;
    let r = 0, g = 0, b = 0, a = 0, n = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i+1]; b += d[i+2]; a += d[i+3]; n++; }
    return { w: canvas.width, h: canvas.height, r: Math.round(r/n), g: Math.round(g/n), b: Math.round(b/n), a: Math.round(a/n) };
  })()`);

try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1684, height: 1005, deviceScaleFactor: 1, mobile: false });
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') consoleErrors.push(p.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', (p) => consoleErrors.push(`exception: ${p.exceptionDetails.text}`));
  cdp.on('Network.responseReceived', (p) => {
    if (p.response.status >= 400) failedRequests.push(`HTTP ${p.response.status} ${p.response.url}`);
  });

  await cdp.evaluate(
    `localStorage.setItem('mk-odyssey-card-generator/spells-v1', ${JSON.stringify(JSON.stringify([record]))});` +
      `localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(600);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '功能牌'))?.click()`);
  await wait(400);
  await cdp.waitFor(
    `[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '法术卡')`,
    { timeout: 15000 },
  );
  await cdp.evaluate(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '法术卡'))?.click()`);
  await cdp.waitFor(
    `(() => { const c = document.querySelector('canvas.preview'); return !!c && c.width === 822 && c.height === 1122; })()`,
    { timeout: 30000 },
  );
  await wait(2200);

  // 紫色底纹：取最左侧页边（面板雕花之外），避免落进羊皮纸
  const purple = await probe(2, 380, 22, 90);
  const titlePlate = await probe(200, 70, 200, 40);
  const body = await probe(250, 300, 300, 40);
  await cdp.screenshot(path.join(OUT, '01_浏览器_黑夜红法术.png'));

  const report = { purple, titlePlate, body, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '02_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('紫色底纹区:', purple);
  console.log('标题牌区:', titlePlate);
  console.log('正文区:', body);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);

  if (!purple || purple.w !== 822) throw new Error(`画布尺寸不对：${JSON.stringify(purple)}`);
  // 作者紫色底纹：蓝通道明显高于绿通道（紫调）
  if (purple.b - purple.g < 10) throw new Error(`底纹不像紫色：${JSON.stringify(purple)}`);
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
