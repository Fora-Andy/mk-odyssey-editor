/**
 * 2026-12-13 功能牌编辑器验收：行内图标按钮 + 瘴气符文框（法术卡）。
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node scripts/archive/2026-12/ui-rich-text-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_行内图标与瘴气框');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const record = {
  schemaVersion: 1,
  id: 'spell-rich-ui',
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
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1684, height: 1005, deviceScaleFactor: 1, mobile: false });
  cdp.on('Runtime.consoleAPICalled', (p) => {
    if (p.type === 'error') errors.push(p.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', (p) => errors.push(`exception: ${p.exceptionDetails.text}`));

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

  const before = await cdp.evaluate(`(() => {
    const fields = [...document.querySelectorAll('div.field')];
    const tools = fields.find((d) => (d.textContent || '').includes('行内图标 / 瘴气符文'));
    if (!tools) return { hasTools: false };
    const buttons = [...tools.querySelectorAll('button')].map((b) => b.textContent.trim());
    return { hasTools: true, buttons, count: buttons.length };
  })()`);
  console.log('工具栏:', before);

  // 在基础效果框里选中「火焰」两字，然后点「给选中文字加框」
  const highlight = await cdp.evaluate(`(() => {
    const area = [...document.querySelectorAll('textarea')].find((t) => t.value.includes('火焰箭攻击4'));
    if (!area) return { ok: false, reason: 'no textarea' };
    area.focus();
    area.setSelectionRange(0, 2);
    area.dispatchEvent(new Event('focus'));
    const fields = [...document.querySelectorAll('div.field')];
    const tools = fields.find((d) => (d.textContent || '').includes('行内图标 / 瘴气符文'));
    const btn = [...tools.querySelectorAll('button')].find((b) => b.textContent.trim() === '给选中文字加框');
    btn.click();
    return { ok: true };
  })()`);
  await wait(900);
  const afterHighlight = await cdp.evaluate(`(() => {
    const fields = [...document.querySelectorAll('div.field')];
    const tools = fields.find((d) => (d.textContent || '').includes('行内图标 / 瘴气符文'));
    return { text: (tools.textContent || '').replace(/\\s+/g, ' ').slice(0, 160) };
  })()`);
  console.log('加框后:', highlight, afterHighlight);

  // 点一个图标按钮，检查 token 插进了文本框
  const iconInsert = await cdp.evaluate(`(() => {
    const fields = [...document.querySelectorAll('div.field')];
    const tools = fields.find((d) => (d.textContent || '').includes('行内图标 / 瘴气符文'));
    const btn = [...tools.querySelectorAll('button')].find((b) => b.textContent.trim() === '剧毒');
    if (!btn) return { ok: false };
    btn.click();
    return { ok: true };
  })()`);
  await wait(900);
  const text = await cdp.evaluate(`(() => {
    const areas = [...document.querySelectorAll('textarea')].map((t) => t.value);
    return { value: areas.find((v) => v.includes('{poison}')) ?? areas[0] ?? null };
  })()`);
  console.log('插图标后:', iconInsert, text);
  await cdp.screenshot(path.join(OUT, '01_配图_浏览器_行内图标与瘴气框.png'));

  fs.writeFileSync(
    path.join(OUT, '02_浏览器验收.json'),
    `${JSON.stringify({ before, highlight, afterHighlight, iconInsert, text, errors }, null, 2)}\n`,
    'utf8',
  );

  if (!before.hasTools) throw new Error('找不到「行内图标 / 瘴气符文」工具栏');
  if (before.count < 15) throw new Error(`按钮数量异常：${before.count}`);
  if (!text.value?.includes('{poison}')) throw new Error(`图标没有插入到正文：${text.value}`);
  if (!afterHighlight.text.includes('0–2') && !afterHighlight.text.includes('0-2')) {
    throw new Error(`瘴气框没有加到列表：${afterHighlight.text}`);
  }
  if (errors.length) throw new Error(`控制台错误：${errors.join(' | ')}`);
  console.log('浏览器验收通过');
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
