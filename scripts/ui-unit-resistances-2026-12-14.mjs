/**
 * 2026-12-14 部队抗性浏览器验收：5 个选项、勾满 3 个禁用其余 2 个、预览实际变化。
 * 前置：Vite 5199 + headless Chrome 9333。
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from './cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-14_部队抗性');
const BASE_URL = process.env.UNIT_RESISTANCE_BASE_URL ?? 'http://127.0.0.1:5199/';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const record = {
  schemaVersion: 1,
  id: 'unit-resistance-ui',
  number: 'U01',
  title: '护林人',
  tier: 'basic',
  cost: 5,
  level: 1,
  armour: 29,
  bodyText: '移动力2。\n\n格挡3。',
  effects: ['移动力2。', '格挡3。'],
  effectMagic: [null, null],
  resistances: ['physical'],
};

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
const errors = [];

try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1684, height: 1005, deviceScaleFactor: 1, mobile: false });
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') errors.push(params.args.map((arg) => arg.value ?? arg.description ?? arg.type).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', (params) => errors.push(`exception: ${params.exceptionDetails.text}`));
  await cdp.evaluate(
    `localStorage.setItem('mk-odyssey-card-generator/units-v1', ${JSON.stringify(JSON.stringify([record]))});` +
      `localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(600);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '部队卡'))?.click()`);
  await cdp.waitFor(`(() => { const c = document.querySelector('canvas.preview'); return !!c && c.width === 822; })()`, { timeout: 30000 });
  await wait(2000);

  const groupExpression = `[...document.querySelectorAll('div.field')].find((d) => (d.textContent || '').includes('抗性（最多 3 个）'))`;
  const info = await cdp.evaluate(`(() => {
    const group = ${groupExpression};
    const rows = group ? [...group.querySelectorAll('input[type=checkbox]')] : [];
    return {
      hasGroup: !!group,
      count: rows.length,
      checked: rows.filter((r) => r.checked).length,
      disabled: rows.filter((r) => r.disabled).length,
      names: rows.map((r) => (r.parentElement?.textContent || '').trim()),
    };
  })()`);
  const before = await cdp.evaluate(`document.querySelector('canvas.preview')?.toDataURL()`);
  await cdp.screenshot(path.join(OUT, '04_配图_浏览器_抗性选项.png'));

  await cdp.evaluate(`(() => {
    const group = ${groupExpression};
    const rows = group ? [...group.querySelectorAll('input[type=checkbox]')] : [];
    for (const name of ['耐药性', '城防']) {
      rows.find((r) => (r.parentElement?.textContent || '').includes(name))?.click();
    }
  })()`);
  await wait(1000);
  const state = await cdp.evaluate(`(() => {
    const group = ${groupExpression};
    const rows = group ? [...group.querySelectorAll('input[type=checkbox]')] : [];
    return {
      checked: rows.filter((r) => r.checked).length,
      disabled: rows.filter((r) => r.disabled).length,
      selected: rows.filter((r) => r.checked).map((r) => (r.parentElement?.textContent || '').trim()),
    };
  })()`);
  const after = await cdp.evaluate(`document.querySelector('canvas.preview')?.toDataURL()`);
  const previewChanged = !!before && !!after && before !== after;
  await cdp.screenshot(path.join(OUT, '05_配图_浏览器_勾满3个.png'));
  fs.writeFileSync(path.join(OUT, '06_浏览器验收.json'), `${JSON.stringify({ info, state, previewChanged, errors }, null, 2)}\n`);

  if (!info.hasGroup || info.count !== 5) throw new Error(`抗性选项应为 5 个：${JSON.stringify(info)}`);
  if (state.checked !== 3 || state.disabled !== 2) throw new Error(`勾满 3 个后应禁用 2 个：${JSON.stringify(state)}`);
  if (!previewChanged) throw new Error('勾选抗性后预览画布没有变化');
  if (errors.length) throw new Error(`控制台错误：${errors.join(' | ')}`);
  console.log('浏览器验收通过', { info, state, previewChanged, errors });
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
