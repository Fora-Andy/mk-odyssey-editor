/**
 * 2026-12-08 部队效果分割线 UI 验收：
 * 效果列表 1–4 条、添加/移除、相邻效果自动分割线、文本自适应。
 *
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-unit-effects-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';

const OUT = 'docs/00_冲压预览/2026-12-08_效果分割线';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const consoleErrors = [];
const failedRequests = [];

const record = {
  ...UNIT_SAMPLES[0],
  id: 'unit-effects-ui',
  number: 'E4',
  title: '效果分割线测试',
  bodyText: '移动力2。本回合中森林、丘陵和沼泽的移动费用降低1点，最低至0。\n\n格挡3。',
};

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

const fieldScript = `(() => {
  const field = [...document.querySelectorAll('div.field')].find((node) => node.querySelector('span')?.textContent.includes('部队效果'));
  return field ?? null;
})()`;

try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1684, height: 1005, deviceScaleFactor: 1, mobile: false });
  cdp.on('Runtime.consoleAPICalled', (params) => {
    if (params.type === 'error') consoleErrors.push(params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', (params) => consoleErrors.push(`exception: ${params.exceptionDetails.text}`));
  cdp.on('Log.entryAdded', (params) => {
    if (params.entry.level === 'error') consoleErrors.push(`log: ${params.entry.text}`);
  });
  cdp.on('Network.loadingFailed', (params) => failedRequests.push(`${params.errorText} ${params.type}`));
  cdp.on('Network.responseReceived', (params) => {
    if (params.response.status >= 400) failedRequests.push(`HTTP ${params.response.status} ${params.response.url}`);
  });

  await cdp.evaluate(`localStorage.setItem('mk-odyssey-card-generator/units-v1', ${JSON.stringify(JSON.stringify([record]))}); localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(500);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '部队卡'))?.click()`);
  await cdp.waitFor(fieldScript + ' !== null', { timeout: 30000 });
  await wait(800);

  const state = () =>
    cdp.evaluate(`(() => {
      const field = ${fieldScript};
      const textareas = [...field.querySelectorAll('textarea')];
      const add = [...field.querySelectorAll('button')].find((b) => b.textContent.includes('添加效果'));
      return {
        count: textareas.length,
        values: textareas.map((t) => t.value),
        addDisabled: add ? add.disabled : null,
      };
    })()`);

  const initial = await state();
  await cdp.screenshot(path.join(OUT, '03_效果分割线_初始2条.png'));

  // 添加两条空效果，到达 4 条上限
  await cdp.evaluate(`(() => { const field = ${fieldScript}; [...field.querySelectorAll('button')].find((b) => b.textContent.includes('添加效果'))?.click(); return true; })()`);
  await wait(250);
  await cdp.evaluate(`(() => { const field = ${fieldScript}; [...field.querySelectorAll('button')].find((b) => b.textContent.includes('添加效果'))?.click(); return true; })()`);
  await wait(400);
  const four = await state();
  await cdp.screenshot(path.join(OUT, '04_效果分割线_4条.png'));
  console.log('四条（填充前）:', four);
  if (four.count !== 4) throw new Error(`四条效果没有生成：${JSON.stringify(four)}`);

  // 填充第 3/4 条，检查文本自适应和分割线
  await cdp.evaluate(`(() => {
    const field = ${fieldScript};
    const textareas = [...field.querySelectorAll('textarea')];
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set;
    setter.call(textareas[2], '攻击时若目标有护甲，改为造成火焰伤害。');
    textareas[2].dispatchEvent(new Event('input', { bubbles: true }));
    setter.call(textareas[3], '重整：弃置一张创伤卡牌，然后摸一张牌。');
    textareas[3].dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  })()`);
  await wait(700);
  const filled = await state();
  await cdp.screenshot(path.join(OUT, '05_效果分割线_4条填充.png'));

  // 删除最后一条，回到 3 条
  await cdp.evaluate(`(() => { const field = ${fieldScript}; const rows = [...field.querySelectorAll('button')].filter((b) => b.textContent.trim() === '×'); rows.at(-1)?.click(); return true; })()`);
  await wait(500);
  const afterRemove = await state();

  const report = { initial, four, filled, afterRemove, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '06_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('初始:', initial);
  console.log('四条:', four);
  console.log('填充:', filled);
  console.log('删除后:', afterRemove);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);
  if (initial.count !== 2) throw new Error(`初始效果数 ${initial.count} ≠ 2`);
  if (four.count !== 4 || !four.addDisabled) throw new Error('添加效果上限没有生效');
  if (filled.count !== 4 || !filled.values[2] || !filled.values[3]) throw new Error('第 3/4 条没有写入');
  if (afterRemove.count !== 3) throw new Error('删除效果没有生效');
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
