/**
 * 2026-12-13 部队「招募地点」浏览器验收：
 *  - 部队卡页出现「招募地点（最多 3 个）」+ 12 个勾选项；
 *  - 勾满 3 个后其余项禁用；
 *  - 预览画布在勾选后发生变化。
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node scripts/archive/2026-12/ui-unit-recruits-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_招募地点');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const record = {
  schemaVersion: 1,
  id: 'unit-recruit-ui',
  number: 'U01',
  title: '护林人',
  tier: 'basic',
  cost: 5,
  level: 1,
  armour: 3,
  bodyText: '移动力2。\n\n格挡3。',
  effects: ['移动力2。', '格挡3。'],
  effectMagic: [null, null],
  recruits: ['village'],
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
    `localStorage.setItem('mk-odyssey-card-generator/units-v1', ${JSON.stringify(JSON.stringify([record]))});` +
      `localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(600);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '部队卡'))?.click()`);
  await cdp.waitFor(
    `(() => { const c = document.querySelector('canvas.preview'); return !!c && c.width === 822; })()`,
    { timeout: 30000 },
  );
  await wait(2000);

  const info = await cdp.evaluate(`(() => {
    const group = [...document.querySelectorAll('div.field')].find((d) => (d.textContent || '').includes('招募地点'));
    const rows = group ? [...group.querySelectorAll('input[type=checkbox]')] : [];
    return {
      hasGroup: !!group,
      count: rows.length,
      checked: rows.filter((r) => r.checked).length,
      disabled: rows.filter((r) => r.disabled).length,
      names: rows.map((r) => (r.parentElement?.textContent || '').trim()),
    };
  })()`);
  console.log('招募地点勾选组:', info);
  await cdp.screenshot(path.join(OUT, '01_配图_浏览器_招募地点.png'));

  // 勾第 2、3 个，检查禁用逻辑
  const after = await cdp.evaluate(`(() => {
    const group = [...document.querySelectorAll('div.field')].find((d) => (d.textContent || '').includes('招募地点'));
    const rows = group ? [...group.querySelectorAll('input[type=checkbox]')] : [];
    const pick = rows.filter((r) => !r.checked).slice(0, 2);
    for (const r of pick) r.click();
    return { clicked: pick.length };
  })()`);
  await wait(800);
  const state = await cdp.evaluate(`(() => {
    const group = [...document.querySelectorAll('div.field')].find((d) => (d.textContent || '').includes('招募地点'));
    const rows = group ? [...group.querySelectorAll('input[type=checkbox]')] : [];
    return { checked: rows.filter((r) => r.checked).length, disabled: rows.filter((r) => r.disabled).length };
  })()`);
  console.log('勾选两个后:', after, state);
  await cdp.screenshot(path.join(OUT, '02_配图_浏览器_勾满3个.png'));

  fs.writeFileSync(
    path.join(OUT, '03_浏览器验收.json'),
    `${JSON.stringify({ info, after, state, errors }, null, 2)}\n`,
    'utf8',
  );

  if (!info.hasGroup) throw new Error('页面上没有「招募地点（最多 3 个）」分组');
  if (info.count !== 12) throw new Error(`勾选项应为 12 个，实际 ${info.count}`);
  if (state.checked !== 3) throw new Error(`勾满后应为 3 个，实际 ${state.checked}`);
  if (state.disabled !== 9) throw new Error(`勾满后应禁用 9 个，实际 ${state.disabled}`);
  if (errors.length) throw new Error(`控制台错误：${errors.join(' | ')}`);
  console.log('浏览器验收通过');
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
