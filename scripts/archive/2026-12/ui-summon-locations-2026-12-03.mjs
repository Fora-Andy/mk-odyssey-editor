/**
 * 2026-12-03 召唤板块地点摆放：真实浏览器界面验收。
 *
 * 逐个切换 28 个地点，截图预览画布，同时收集控制台错误与资源 404，
 * 并检查每个地点的预览是否真的不同（证明走的是新的作者坐标）。
 *
 * 前置：生产构建已在 5199 提供服务（node scripts/serve-dist.mjs 5199 /），headless Chrome CDP 在 9333。
 * 用法：node scripts/archive/2026-12/ui-summon-locations-2026-12-03.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'docs/00_冲压预览/2026-12-03_召唤板块地点摆放';
fs.mkdirSync(OUT, { recursive: true });

const LOCATIONS = [
  '修道院', '地下城', '塔庙', '墓地', '墓穴', '巢穴',
  '智慧之书-刺杀', '智慧之书-剧毒', '智慧之书-残忍', '智慧之书-迅捷',
  '村庄', '法术塔', '法术要塞', '瘴气喷涌点',
  '矿山-白', '矿山-红', '矿山-绿', '矿山-蓝', '红白矿', '绿洲', '蓝绿矿',
  '要塞', '迷城', '迷宫', '遗迹', '金字塔', '难民营', '魔法林地',
];

const consoleErrors = [];
const failedRequests = [];

const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Network.enable');
await cdp.send('Log.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', {
  width: 1684,
  height: 1005,
  deviceScaleFactor: 1,
  mobile: false,
});

cdp.on('Runtime.consoleAPICalled', (params) => {
  if (params.type === 'error') {
    consoleErrors.push(params.args.map((a) => a.value ?? a.description ?? a.type).join(' '));
  }
});
cdp.on('Runtime.exceptionThrown', (params) => {
  consoleErrors.push(`exception: ${params.exceptionDetails.text} ${params.exceptionDetails.exception?.description ?? ''}`);
});
cdp.on('Log.entryAdded', (params) => {
  if (params.entry.level === 'error') consoleErrors.push(`log: ${params.entry.text} ${params.entry.url ?? ''}`);
});
cdp.on('Network.loadingFailed', (params) => {
  failedRequests.push(`${params.errorText} ${params.type}`);
});
cdp.on('Network.responseReceived', (params) => {
  if (params.response.status >= 400) failedRequests.push(`HTTP ${params.response.status} ${params.response.url}`);
});

await cdp.waitFor('document.body.innerText.includes("进入编辑器")', { timeout: 30000 });
await cdp.evaluate(`(() => {
  const enter = [...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器');
  if (!enter) throw new Error('enter button not found');
  enter.click();
  return true;
})()`);
await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
// 清掉上一版示例记录（旧数据里还留着已删除的「蜘蛛巢穴」），让验收从干净的示例开始
await cdp.evaluate('localStorage.clear()');
await cdp.send('Page.reload', { ignoreCache: true });
await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 600));

// 切到召唤板块页签（预览画布只在这个页签里）
await cdp.evaluate(`(() => {
  const tab = [...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === '召唤板块');
  if (!tab) throw new Error('summon tab not found');
  tab.click();
  return true;
})()`);
await cdp.waitFor('document.querySelector("canvas.summon-preview") !== null', { timeout: 30000 });
await new Promise((r) => setTimeout(r, 900));

const selectInfo = await cdp.evaluate(`(() =>
  [...document.querySelectorAll('select')].map((s, i) => ({ i, options: [...s.options].map((o) => o.textContent.trim()) }))
)()`);
const locationSelect = selectInfo.find((s) => s.options.includes('瘴气喷涌点') && s.options.includes('魔法林地'));
if (!locationSelect) throw new Error(`地点下拉框没找到：${JSON.stringify(selectInfo.map((s) => s.options.slice(0, 4)))}`);
console.log(`地点下拉框 index=${locationSelect.i}，${locationSelect.options.length} 个选项`);

const results = [];
for (const name of LOCATIONS) {
  const ok = await cdp.evaluate(`(() => {
    const s = [...document.querySelectorAll('select')][${locationSelect.i}];
    const opt = [...s.options].find((o) => o.textContent.trim() === ${JSON.stringify(name)});
    if (!opt) return false;
    s.value = opt.value;
    s.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  })()`);
  if (!ok) {
    results.push({ name, error: 'option not found' });
    continue;
  }
  await new Promise((r) => setTimeout(r, 280));
  const stats = await cdp.evaluate(`(() => {
    const c = document.querySelector('canvas.summon-preview');
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum = (sum * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7 + d[i + 3]) % 2147483647;
    return { hash: sum, w: c.width, h: c.height };
  })()`);
  results.push({ name, ...stats });
}

await cdp.screenshot(path.join(OUT, 'UI_召唤板块_地点摆放.png'));

const hashes = new Set(results.filter((r) => r.hash !== undefined).map((r) => r.hash));
const missing = results.filter((r) => r.error);
console.log(`\n切换 ${results.length} 个地点，画布 ${results[0]?.w}×${results[0]?.h}，不同画面 ${hashes.size} 种（应为 ${results.length}）`);
if (missing.length) console.log('选项缺失：', missing.map((m) => m.name).join('、'));
console.log(`控制台错误 ${consoleErrors.length} 条`);
for (const e of consoleErrors.slice(0, 10)) console.log(`  - ${e}`);
console.log(`失败请求 ${failedRequests.length} 条`);
for (const e of failedRequests.slice(0, 10)) console.log(`  - ${e}`);

fs.writeFileSync(path.join(OUT, '03_浏览器验收.json'), `${JSON.stringify({ results, consoleErrors, failedRequests }, null, 2)}\n`, 'utf8');

await cdp.close();
process.exit(missing.length || consoleErrors.length || failedRequests.length ? 1 : 0);
