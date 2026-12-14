/**
 * 2026-12-09 部队特殊标记 UI 验收：
 * 无 / 无法特殊招募 / x2 / +-；低级、高级感叹号自动换色。
 *
 * 前置：dist 5199 + headless Chrome 9333。
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';

const OUT = 'docs/00_冲压预览/2026-12-09_部队特殊标记';
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const consoleErrors = [];
const failedRequests = [];

const record = {
  ...UNIT_SAMPLES[0],
  id: 'unit-status-ui',
  number: 'S4',
  title: '特殊标记测试',
  statusMarker: 'x2',
};
const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

const fieldScript = `(() => {
  const field = [...document.querySelectorAll('label.field')].find((node) => node.querySelector('span')?.textContent.trim() === '特殊标记');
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
      const select = field?.querySelector('select');
      return {
        value: select?.value ?? null,
        options: select ? [...select.options].map((o) => ({ value: o.value, text: o.textContent, disabled: o.disabled })) : [],
      };
    })()`);

  const setMarker = async (value) => {
    await cdp.evaluate(`(() => {
      const field = ${fieldScript};
      const select = field.querySelector('select');
      const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
      setter.call(select, ${JSON.stringify(value)});
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await wait(500);
  };

  const initial = await state();
  await cdp.screenshot(path.join(OUT, '03_特殊标记_x2.png'));
  await setMarker('cannot-recruit');
  const basic = await state();
  await cdp.screenshot(path.join(OUT, '04_特殊标记_无法特殊招募_低级.png'));
  await setMarker('plus-minus');
  const plus = await state();

  // 切到高级，检查感叹号换色
  await cdp.evaluate(`(() => {
    const label = [...document.querySelectorAll('label.field')].find((node) => node.querySelector('span')?.textContent.trim() === '部队类型');
    const select = label?.querySelector('select');
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(select, 'advanced');
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  await wait(500);
  await setMarker('cannot-recruit');
  const advanced = await state();
  await cdp.screenshot(path.join(OUT, '05_特殊标记_无法特殊招募_高级.png'));

  const report = { initial, basic, plus, advanced, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '06_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('初始:', initial);
  console.log('感叹号低级:', basic);
  console.log('+-:', plus);
  console.log('感叹号高级:', advanced);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);
  if (initial.value !== 'x2') throw new Error('初始特殊标记不是 x2');
  const values = initial.options.map((option) => option.value);
  if (JSON.stringify(values) !== JSON.stringify(['', 'cannot-recruit', 'x2', 'plus-minus'])) throw new Error(`特殊标记选项不对：${values}`);
  if (basic.value !== 'cannot-recruit' || advanced.value !== 'cannot-recruit') throw new Error('无法特殊招募切换失败');
  if (plus.value !== 'plus-minus') throw new Error('+- 切换失败');
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
