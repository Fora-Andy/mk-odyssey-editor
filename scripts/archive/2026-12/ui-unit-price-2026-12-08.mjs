/**
 * 2026-12-08 影响力价格 UI 验收：1–9 单数字、10–99 十位+个位，费用输入 1–99。
 *
 * 前置：dist 5199 + headless Chrome 9333。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-unit-price-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';
import { UNIT_SAMPLES } from '../../../src/core/cards/samples';

const OUT = 'docs/00_冲压预览/2026-12-08_影响力价格';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
fs.mkdirSync(OUT, { recursive: true });
const consoleErrors = [];
const failedRequests = [];

const record = {
  ...UNIT_SAMPLES[0],
  id: 'unit-price-ui',
  number: 'P99',
  title: '影响力价格测试',
  cost: 1,
};
const raw = JSON.stringify([record]);

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
const inputScript = `(() => {
  const label = [...document.querySelectorAll('label.field')].find((node) => node.querySelector('span')?.textContent.trim() === '费用');
  return label?.querySelector('input[type=number]') ?? null;
})()`;
const canvasScript = `document.querySelector('canvas.preview')`;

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

  await cdp.evaluate(`localStorage.setItem('mk-odyssey-card-generator/units-v1', ${JSON.stringify(raw)}); localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(500);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '部队卡'))?.click()`);
  await cdp.waitFor(inputScript + ' !== null', { timeout: 30000 });
  await wait(800);

  const initial = await cdp.evaluate(`(() => {
    const input = ${inputScript};
    return { min: input.min, max: input.max, value: input.value, hasCanvas: !!${canvasScript} };
  })()`);

  const setCost = async (cost) => {
    await cdp.evaluate(`(() => {
      const input = ${inputScript};
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
      setter.call(input, ${JSON.stringify(String(cost))});
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    await wait(500);
    return cdp.evaluate(`(() => {
      const canvas = ${canvasScript};
      const data = canvas.getContext('2d').getImageData(60, 70, 100, 110).data;
      let ink = 0;
      for (let i = 0; i < data.length; i += 4) if (data[i] > 180 && data[i + 1] > 180 && data[i + 2] > 180 && data[i + 3] > 0) ink += 1;
      const input = ${inputScript};
      return { value: input.value, ink };
    })()`);
  };

  const samples = [];
  for (const cost of [1, 9, 10, 12, 40, 99]) {
    const result = await setCost(cost);
    samples.push({ cost, ...result });
    if ([1, 12, 99].includes(cost)) await cdp.screenshot(path.join(OUT, `03_费用_${cost}.png`));
  }
  const warningText = await cdp.evaluate('document.body.innerText.includes("缺少影响力价格素材")');
  const report = { initial, samples, warningText, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '04_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('初始:', initial);
  console.log('费用样本:', samples);
  console.log('缺少素材提示:', warningText);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);
  if (initial.min !== '1' || initial.max !== '99') throw new Error(`费用输入范围不对：${initial.min}..${initial.max}`);
  if (samples.some((s) => s.ink < 100)) throw new Error('费用数字没有画出来');
  if (warningText) throw new Error('出现缺少影响力价格素材提示');
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
