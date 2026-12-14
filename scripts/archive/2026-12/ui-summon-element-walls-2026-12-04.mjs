/** 真实浏览器验收：四个边点、简化菜单、12 种元素墙方向及三种四边组合。 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'docs/00_冲压预览/2026-12-04_召唤板块元素墙';
fs.mkdirSync(OUT, { recursive: true });
const walls = [['ice', '冰墙'], ['fire', '火墙'], ['wind', '风墙']];
const edges = [0, 1, 2, 3];
const edgeNames = ['右', '右下', '左下', '左'];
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
  await cdp.waitFor('document.querySelectorAll("canvas.summon-preview").length === 1', { timeout: 30000 });
  await cdp.waitFor('document.querySelectorAll(".edge-hotspot").length === 4', { timeout: 30000 });
  await new Promise((resolve) => setTimeout(resolve, 700));

  const results = [];
  const menus = [];
  for (const [wall, wallLabel] of walls) {
    for (const edge of edges) {
      await cdp.evaluate(`document.querySelectorAll('.edge-hotspot')[${edge}].click()`);
      await cdp.waitFor('document.querySelector(".edge-menu") !== null');
      const labels = await cdp.evaluate(`[...document.querySelectorAll('.edge-menu button')].map((b) => b.textContent.trim())`);
      if (!menus.some((menu) => menu.edge === edge)) menus.push({ edge, edgeName: edgeNames[edge], labels });
      const clicked = await cdp.evaluate(`(() => {
        const button = [...document.querySelectorAll('.edge-menu button')].find((b) => b.textContent.trim() === ${JSON.stringify(wallLabel)});
        if (!button) return false;
        button.click();
        return true;
      })()`);
      if (!clicked) throw new Error(`${edgeNames[edge]}菜单缺少${wallLabel}`);
      await new Promise((resolve) => setTimeout(resolve, 180));
      const stats = await cdp.evaluate(`(() => {
        const canvas = document.querySelector('canvas.summon-preview');
        const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
        let hash = 0;
        for (let i = 0; i < data.length; i += 4) hash = (hash * 31 + data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7 + data[i + 3]) % 2147483647;
        return { hash, width: canvas.width, height: canvas.height };
      })()`);
      results.push({ wall, wallLabel, edge, edgeName: edgeNames[edge], ...stats });
    }
    await cdp.screenshot(path.join(OUT, `UI_${wallLabel}_四边组合.png`));
  }

  await cdp.evaluate(`document.querySelectorAll('.edge-hotspot')[0].click()`);
  await cdp.waitFor('document.querySelector(".edge-menu") !== null');
  await cdp.screenshot(path.join(OUT, 'UI_四边菜单.png'));
  const summaryCount = await cdp.evaluate(`document.querySelectorAll('.edge-summary li').length`);
  const invalidLabels = menus.flatMap((menu) => menu.labels.filter((label) => /竖|斜/.test(label)).map((label) => ({ edge: menu.edge, label })));
  const missingOptions = menus.flatMap((menu) => ['冰墙', '火墙', '风墙'].filter((label) => !menu.labels.includes(label)).map((label) => ({ edge: menu.edge, label })));
  const uniqueFrames = new Set(results.map((result) => result.hash)).size;
  const report = {
    hotspotCount: 4,
    summaryCount,
    menus,
    results,
    uniqueFrames,
    invalidLabels,
    missingOptions,
    consoleErrors,
    failedRequests,
  };
  fs.writeFileSync(path.join(OUT, '03_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`边点 4 个，摘要 ${summaryCount} 条；菜单 ${menus.length} 个；元素墙画面 ${results.length} 个，不同画面 ${uniqueFrames} 种`);
  console.log(`无效方向选项 ${invalidLabels.length} 个；缺少元素选项 ${missingOptions.length} 个`);
  console.log(`控制台错误 ${consoleErrors.length} 条；失败请求 ${failedRequests.length} 条`);
  if (summaryCount !== 4 || menus.length !== 4 || uniqueFrames !== 12 || invalidLabels.length || missingOptions.length || consoleErrors.length || failedRequests.length) {
    process.exitCode = 1;
  }
} finally {
  await cdp.close();
}
