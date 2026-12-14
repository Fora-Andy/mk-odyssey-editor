/**
 * 2026-12-13 验收：法术卡「卡面拖选」生成瘴气符文框。
 * 用 CDP 派发真实鼠标事件，在预览画布上横向拖动，检查高亮列表是否新增区间。
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node scripts/archive/2026-12/ui-card-drag-highlight-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_卡面拖选瘴气框');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const record = {
  schemaVersion: 1,
  id: 'spell-drag-ui',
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
const errors = [];

try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', (p) => errors.push(`exception: ${p.exceptionDetails.text}`));
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1684, height: 1005, deviceScaleFactor: 1, mobile: false });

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
  await cdp.waitFor(`[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '法术卡')`, { timeout: 15000 });
  await cdp.evaluate(`([...document.querySelectorAll('button')].find((b) => b.textContent.trim() === '法术卡'))?.click()`);
  await cdp.waitFor(
    `(() => { const c = document.querySelector('canvas.preview'); return !!c && c.width === 822; })()`,
    { timeout: 30000 },
  );
  await wait(2200);

  // 设计坐标 → 屏幕坐标
  const rect = await cdp.evaluate(`(() => {
    const c = document.querySelector('canvas.preview');
    const r = c.getBoundingClientRect();
    return { left: r.left, top: r.top, width: r.width, height: r.height };
  })()`);
  const toScreen = (x, y) => ({
    x: Math.round(rect.left + (x / 822) * rect.width),
    y: Math.round(rect.top + (y / 1122) * rect.height),
  });

  // 基本效果文字块：cx=450, 单行中线 y≈319
  const from = toScreen(384, 319);
  const to = toScreen(516, 319);
  console.log('拖选屏幕坐标:', from, '→', to);

  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: from.x, y: from.y, button: 'left', clickCount: 1 });
  await wait(80);
  for (let step = 1; step <= 6; step += 1) {
    await cdp.send('Input.dispatchMouseEvent', {
      type: 'mouseMoved',
      x: Math.round(from.x + ((to.x - from.x) * step) / 6),
      y: to.y,
      button: 'left',
      buttons: 1,
    });
    await wait(40);
  }
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: to.x, y: to.y, button: 'left', clickCount: 1 });
  await wait(900);

  const state = await cdp.evaluate(`(() => {
    const tools = [...document.querySelectorAll('div.field')].find((d) => (d.textContent || '').includes('行内图标 / 瘴气符文'));
    return { text: (tools?.textContent ?? '').replace(/\\s+/g, ' ') };
  })()`);
  console.log('拖选后工具栏:', state.text.slice(0, 160));
  await cdp.screenshot(path.join(OUT, '01_配图_卡面拖选瘴气框.png'));

  fs.writeFileSync(path.join(OUT, '02_浏览器验收.json'), `${JSON.stringify({ from, to, state, errors }, null, 2)}\n`, 'utf8');

  if (!/基本\s*\d+–\d+/.test(state.text)) throw new Error(`拖选后没有生成高亮：${state.text}`);
  if (errors.length) throw new Error(`控制台错误：${errors.join(' | ')}`);
  console.log('卡面拖选验收通过');
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
