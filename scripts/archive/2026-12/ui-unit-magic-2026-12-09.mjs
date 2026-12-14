/**
 * 2026-12-09 部队「魔力」UI 验收：
 * 每条效果一个魔力下拉（无/红/白/绿/蓝 + 后续功能暂缺图）；
 * 选择后自动在对应效果区中间画图标。
 *
 * 前置：dist 5199 + headless Chrome 9333。
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';

const OUT = 'docs/00_冲压预览/2026-12-09_魔力图标';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const consoleErrors = [];
const failedRequests = [];

const record = {
  ...UNIT_SAMPLES[0],
  id: 'unit-magic-ui',
  number: 'M4',
  title: '魔力图标测试',
  effects: [
    '移动力2。本回合中森林、丘陵和沼泽的移动费用降低1点，最低至0。',
    '格挡3。相邻的友方部队获得格挡+1，持续到本回合结束。',
    '攻击时若目标有护甲，改为造成火焰伤害。',
    '重整：弃置一张创伤卡牌，然后摸一张牌。',
  ],
  effectMagic: ['red', 'white', 'green', 'blue'],
  bodyText: '',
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
  await wait(900);

  const state = () =>
    cdp.evaluate(`(() => {
      const field = ${fieldScript};
      const selects = [...field.querySelectorAll('select')];
      return {
        count: selects.length,
        values: selects.map((s) => s.value),
        options: selects.map((s) => [...s.options].map((o) => ({ value: o.value, text: o.textContent, disabled: o.disabled }))),
      };
    })()`);

  const initial = await state();
  await cdp.screenshot(path.join(OUT, '03_魔力_四色_编辑器.png'));

  // 把第一条改成蓝色，验证下拉与预览联动
  await cdp.evaluate(`(() => {
    const field = ${fieldScript};
    const select = field.querySelectorAll('select')[0];
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(select, 'blue');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await wait(700);
  const changed = await state();
  await cdp.screenshot(path.join(OUT, '04_魔力_第一条改成蓝色.png'));

  const report = { initial, changed, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '05_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('初始:', { count: initial.count, values: initial.values });
  console.log('选项:', initial.options[0]);
  console.log('改成蓝色:', changed.values);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);
  if (initial.count !== 4) throw new Error(`魔力下拉数量 ${initial.count} ≠ 4`);
  if (JSON.stringify(initial.values) !== JSON.stringify(['red', 'white', 'green', 'blue'])) throw new Error('初始魔力颜色不对');
  if (changed.values[0] !== 'blue') throw new Error('魔力下拉没有联动');
  const firstOptions = initial.options[0];
  if (!firstOptions.some((option) => option.value === 'red' && option.text.includes('红'))) throw new Error('缺少红色选项');
  if (!firstOptions.some((option) => option.value === 'future' && option.disabled && option.text.includes('暂缺图'))) {
    throw new Error('缺少禁用的后续功能选项');
  }
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
