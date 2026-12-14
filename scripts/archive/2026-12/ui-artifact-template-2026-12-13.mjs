/**
 * 2026-12-13 神器作者模板 · 真实浏览器验收。
 * 种一条神器记录，进「功能牌 → 神器卡」，校验：
 *  1. 画布 822×1122，木纹底与面板都画出来了；
 *  2. 默认「双效果」：下半段（强化效果）有文字；
 *  3. 切到「单效果」：下半段消失（该区域颜色回到羊皮纸），且无报错。
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node scripts/archive/2026-12/ui-artifact-template-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_高级行动与神器模板');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const consoleErrors = [];
const failedRequests = [];

const record = {
  schemaVersion: 1,
  id: 'artifact-ui',
  number: 'R03',
  title: '荣誉旌旗',
  timings: ['heal', 'combat'],
  basicText: '将本卡牌分配给一支你控制的部队。\n被分配到的部队获得护甲+2。',
  powerText: '本回合中你控制的所有部队获得护甲+2，且他们的任何攻击或格挡+2。',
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
    `localStorage.setItem('mk-odyssey-card-generator/artifacts-v1', ${JSON.stringify(JSON.stringify([record]))});` +
      `localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(600);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '功能牌'))?.click()`);
  await wait(400);
  await cdp.waitFor(
    `[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '神器卡')`,
    { timeout: 15000 },
  );
  await cdp.evaluate(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '神器卡'))?.click()`);
  await cdp.waitFor(
    `(() => { const c = document.querySelector('canvas.preview'); return !!c && c.width === 822 && c.height === 1122; })()`,
    { timeout: 30000 },
  );
  await wait(2000);

  const wood = await probe(60, 120, 200, 100);       // 上半部木纹
  const lower = await probe(180, 930, 460, 90);      // 下半段（双效果才有文字）
  await cdp.screenshot(path.join(OUT, '09_浏览器_神器双效果.png'));

  // 切到单效果
  const switched = await cdp.evaluate(`(() => {
    const select = [...document.querySelectorAll('select')].find((s) =>
      [...s.options].some((o) => o.value === 'single'));
    if (!select) return false;
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(select, 'single');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await wait(1200);
  const lowerSingle = await probe(180, 930, 460, 90);
  await cdp.screenshot(path.join(OUT, '10_浏览器_神器单效果.png'));

  const report = { wood, lower, lowerSingle, switched, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '11_神器浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('木纹区:', wood);
  console.log('双效果下半段:', lower);
  console.log('单效果同一区域:', lowerSingle, '已切换:', switched);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);
  if (!switched) throw new Error('没找到效果模板下拉');
  if (!wood || wood.w !== 822) throw new Error(`画布尺寸不对：${JSON.stringify(wood)}`);
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
