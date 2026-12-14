/**
 * 2026-12-08 声誉图标 UI 验收：下拉只有 -3..-1 / +1..+3 + 无，旧 0 载入后显示“无”。
 *
 * 前置：dist 已构建、5199 服务、headless Chrome 9333。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-reputation-2026-12-08.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';
import { GHOST } from '../../../src/data/enemies';

const OUT = 'docs/00_冲压预览/2026-12-08_声誉图标';
const DL = 'tmp/ui-reputation-2026-12-08';
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(DL, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const consoleErrors = [];
const failedRequests = [];

const raw = JSON.stringify({
  version: 1,
  savedAt: new Date().toISOString(),
  records: [
    {
      ...GHOST,
      id: 'enemy-01-reputation-ui',
      number: 'R1',
      name: '声誉测试',
      rewards: { renown: 2, reputation: 0 },
    },
  ],
});

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
const selectScript = `(() => {
  const label = [...document.querySelectorAll('label.field')].find((node) => node.querySelector('span')?.textContent.trim() === '声誉');
  return label?.querySelector('select') ?? null;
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

  await cdp.evaluate(`localStorage.setItem('mk-odyssey-card-generator/project-v1', ${JSON.stringify(raw)}); localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(500);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '敌人'))?.click()`);
  await cdp.waitFor(`(() => {
    const label = [...document.querySelectorAll('label.field')].find((node) => node.querySelector('span')?.textContent.trim() === '声誉');
    return !!label?.querySelector('select');
  })()`, { timeout: 30000 });
  await wait(500);
  await cdp.evaluate(`(() => {
    const label = [...document.querySelectorAll('label.field')].find((node) => node.querySelector('span')?.textContent.trim() === '声誉');
    label?.scrollIntoView({ block: 'center' });
    return true;
  })()`);
  await wait(300);

  const initial = await cdp.evaluate(`(() => {
    const select = ${selectScript};
    return { value: select.value, options: [...select.options].map((o) => ({ value: o.value, text: o.textContent.trim() })), disabled: select.disabled };
  })()`);
  await cdp.screenshot(path.join(OUT, '03_声誉下拉_旧0显示无.png'));

  const setValue = async (value) => {
    await cdp.evaluate(`(() => { const select = ${selectScript}; select.value = ${JSON.stringify(value)}; select.dispatchEvent(new Event('change', { bubbles: true })); return true; })()`);
    await wait(500);
  };
  await setValue('3');
  const positive = await cdp.evaluate(`(() => { const select = ${selectScript}; return { value: select.value, text: select.options[select.selectedIndex].textContent.trim() }; })()`);
  await cdp.screenshot(path.join(OUT, '04_声誉_+3.png'));

  await setValue('-3');
  const negative = await cdp.evaluate(`(() => { const select = ${selectScript}; return { value: select.value, text: select.options[select.selectedIndex].textContent.trim() }; })()`);
  await cdp.screenshot(path.join(OUT, '05_声誉_-3.png'));

  await setValue('');
  const cleared = await cdp.evaluate(`(() => { const select = ${selectScript}; return { value: select.value }; })()`);
  await cdp.screenshot(path.join(OUT, '06_声誉_无.png'));

  const report = { initial, positive, negative, cleared, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '07_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('初始：', initial);
  console.log('+3：', positive, ' -3：', negative, ' 清空：', cleared);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);
  if (initial.options.some((o) => o.value === '0' || o.text === '0')) throw new Error('下拉里出现了 0');
  if (initial.value !== '') throw new Error('旧数据 0 没有归一化为空');
  if (negative.value !== '-3' || positive.value !== '3' || cleared.value !== '') throw new Error('下拉选择值不对');
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
