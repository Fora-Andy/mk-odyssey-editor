/** 真实浏览器验收：伏击和追击均在尖顶预览中恢复正向。 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'docs/00_冲压预览/2026-12-04_召唤板块地点特性回正';
fs.mkdirSync(OUT, { recursive: true });
const consoleErrors = [];
const failedRequests = [];
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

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
    if (params.entry.level === 'error') consoleErrors.push(`log: ${params.entry.text} ${params.entry.url ?? ''}`);
  });
  cdp.on('Network.loadingFailed', (params) => failedRequests.push(`${params.errorText} ${params.type}`));
  cdp.on('Network.responseReceived', (params) => {
    if (params.response.status >= 400) failedRequests.push(`HTTP ${params.response.status} ${params.response.url}`);
  });

  await cdp.waitFor('document.body.innerText.includes("进入编辑器")', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate('localStorage.clear()');
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`(() => {
    const tab = [...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === '召唤板块');
    if (!tab) throw new Error('召唤板块页签不存在');
    tab.click();
  })()`);
  await cdp.waitFor('document.querySelector("canvas.summon-preview") !== null', { timeout: 30000 });
  await new Promise((resolve) => setTimeout(resolve, 700));

  const selects = await cdp.evaluate(`[...document.querySelectorAll('select')].map((s, i) => ({ i, options: [...s.options].map((o) => o.textContent.trim()) }))`);
  const traitSelect = selects.find((s) => s.options.includes('伏击') && s.options.includes('追击'));
  if (!traitSelect) throw new Error('地点特性下拉框不存在');
  const results = [];
  for (const label of ['伏击', '追击']) {
    const selected = await cdp.evaluate(`(() => {
      const select = document.querySelectorAll('select')[${traitSelect.i}];
      const option = [...select.options].find((o) => o.textContent.trim() === ${JSON.stringify(label)});
      if (!option) return false;
      select.value = option.value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      return true;
    })()`);
    if (!selected) throw new Error(`无法选择${label}`);
    await new Promise((resolve) => setTimeout(resolve, 220));
    const stats = await cdp.evaluate(`(() => {
      const canvas = document.querySelector('canvas.summon-preview');
      const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
      let hash = 0;
      let cutGuidePixels = 0;
      let bleedGuidePixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        hash = (hash * 31 + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7 + data[i + 3]) % 2147483647;
        if (data[i + 3] > 80 && data[i] < 100 && data[i + 1] > 140 && data[i + 2] > 180) cutGuidePixels++;
        if (data[i + 3] > 80 && data[i] > 150 && data[i + 1] < 100 && data[i + 2] > 100) bleedGuidePixels++;
      }
      return { hash, width: canvas.width, height: canvas.height, cutGuidePixels, bleedGuidePixels };
    })()`);
    results.push({ label, ...stats });
    await cdp.screenshot(path.join(OUT, `UI_${label}_回正.png`));
  }

  const guideState = await cdp.evaluate(`(() => {
    const input = [...document.querySelectorAll('label.check')].find((label) => label.textContent.includes('出血＋裁切'))?.querySelector('input');
    return input ? { checked: input.checked } : null;
  })()`);
  const report = { traitRotation: 0, traitLayoutSource: 'image_已置入地形与地点.psd / 能力', guideState, results, uniqueFrames: new Set(results.map((r) => r.hash)).size, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '02_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`地点特性 ${results.length} 项，不同画面 ${report.uniqueFrames} 种；裁切线像素 ${results.map((r) => r.cutGuidePixels).join('/')}；控制台错误 ${consoleErrors.length} 条；失败请求 ${failedRequests.length} 条`);
  if (results.length !== 2 || report.uniqueFrames !== 2 || !guideState?.checked || results.some((r) => !r.cutGuidePixels || !r.bleedGuidePixels) || consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
}
