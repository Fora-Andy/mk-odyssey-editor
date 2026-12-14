/**
 * 2026-12-13 高级行动面板 · 真实浏览器验收（v2：只种一条高级记录，避免点选）。
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node scripts/archive/2026-12/ui-action-advanced-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_高级行动与神器模板');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const consoleErrors = [];
const failedRequests = [];

const base = {
  schemaVersion: 1,
  colorSet: 'blue',
  rank: 'II',
  badge: { kind: 'none' },
  timings: ['combat'],
  basicText: '攻击2，格挡2。',
  powerText: '治疗并重整你的部队。',
};
const advancedRecord = {
  ...base,
  id: 'action-adv-only',
  number: 'A02',
  title: '决心',
  tier: 'advanced',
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
    `localStorage.setItem('mk-odyssey-card-generator/actions-v1', ${JSON.stringify(JSON.stringify([advancedRecord]))});` +
      `localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(600);
  // 「行动卡」在「功能牌」下拉里：先点开（点击=固定展开），再点「行动卡」
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '功能牌'))?.click()`);
  await wait(400);
  await cdp.waitFor(
    `[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '行动卡')`,
    { timeout: 15000 },
  );
  await cdp.evaluate(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '行动卡'))?.click()`);
  await cdp.waitFor(
    `(() => { const c = document.querySelector('canvas.preview'); return !!c && c.width === 822 && c.height === 1122; })()`,
    { timeout: 30000 },
  );
  await wait(2000);

  const hint = await cdp.evaluate(`(() => document.body.innerText.includes('高级行动使用作者'))()`);
  const plate = await probe(180, 585, 460, 40);      // 白标题牌
  const body = await probe(120, 660, 560, 80);       // 上段正文区
  const medal = await probe(380, 815, 60, 60);       // 徽章
  await cdp.screenshot(path.join(OUT, '07_浏览器_高级行动.png'));

  const report = { hintVisible: hint, plate, body, medal, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '08_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('提示文案:', hint);
  console.log('画布/标题牌:', plate);
  console.log('正文区:', body);
  console.log('徽章:', medal);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);
  if (!hint) throw new Error('没看到高级行动的提示文案');
  if (!plate || plate.w !== 822 || plate.h !== 1122) throw new Error(`画布尺寸不对：${JSON.stringify(plate)}`);
  if (plate.a < 200) throw new Error('标题牌区域几乎透明，画布可能没画出来');
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
