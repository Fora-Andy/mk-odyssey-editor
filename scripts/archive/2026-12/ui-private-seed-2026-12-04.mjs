/**
 * 2026-12-04 个人数据自动载入：真实浏览器验收。
 *
 * 场景：
 *  1. 本机 dev/preview/serve-dist 提供 `/import/*.json` 时，全新浏览器打开编辑器应自动出现
 *     敌人 82 / 行动 62 / 法术 40 / 部队 30，行动卡插画 62 张写进 IndexedDB；
 *  2. 不覆盖已有草稿：把一条敌人改名后刷新，改名保留（不会再次装载示例/个人数据）；
 *  3. 线上（没有这些 JSON）时行为不变：`/import/manifest.json` 被拦截，编辑器只显示内置示例
 *     （敌人 5 / 行动 2 / 法术 9 / 部队 2），且控制台无错误。
 *
 * 前置：生产构建在 5199 提供服务（node scripts/serve-dist.mjs 5199），headless Chrome CDP 在 9333。
 * 用法：node scripts/archive/2026-12/ui-private-seed-2026-12-04.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'docs/00_冲压预览/2026-12-04_个人数据自动载入';
fs.mkdirSync(OUT, { recursive: true });
const consoleErrors = [];
const report = {};
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const readList = () =>
  cdp.evaluate(`(() => {
    const list = document.querySelector('.record-list');
    const items = list ? [...list.querySelectorAll('li')] : [];
    return {
      count: items.length,
      first: items[0]?.innerText.replace(/\\n/g, ' '),
      last: items[items.length - 1]?.innerText.replace(/\\n/g, ' '),
    };
  })()`);

async function enterEditor() {
  await cdp.waitFor('document.querySelector("nav button") !== null || document.body.innerText.includes("进入编辑器")', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await wait(1200);
}

async function openTab(label) {
  if (label === '敌人' || label === '部队卡' || label === '召唤板块') {
    await cdp.evaluate(`([...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === '${label}'))?.click()`);
  } else {
    await cdp.evaluate(`([...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === '功能牌'))?.click()`);
    await wait(250);
    await cdp.evaluate(`([...document.querySelectorAll('.tab-menu button')].find((b) => b.textContent.trim() === '${label}'))?.click()`);
  }
  await wait(900);
}

async function artCount() {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const count = await cdp.evaluate(`new Promise((resolve) => {
      const request = indexedDB.open('mk-odyssey-card-generator', 1);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('art')) { db.close(); resolve(0); return; }
        const countRequest = db.transaction('art', 'readonly').objectStore('art').count();
        countRequest.onsuccess = () => { const n = countRequest.result; db.close(); resolve(n); };
        countRequest.onerror = () => { db.close(); resolve(-1); };
      };
      request.onerror = () => resolve(-2);
    })`);
    if (count >= 62) return count;
    await wait(700);
  }
  return cdp.evaluate(`new Promise((resolve) => {
    const request = indexedDB.open('mk-odyssey-card-generator', 1);
    request.onsuccess = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains('art')) { db.close(); resolve(0); return; }
      const countRequest = db.transaction('art', 'readonly').objectStore('art').count();
      countRequest.onsuccess = () => { const n = countRequest.result; db.close(); resolve(n); };
      countRequest.onerror = () => { db.close(); resolve(-1); };
    };
    request.onerror = () => resolve(-2);
  })`);
}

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

  // 场景 1：全新浏览器（清空 localStorage + IndexedDB），有个人数据
  await cdp.waitFor('document.querySelector("nav button") !== null || document.body.innerText.includes("进入编辑器")', { timeout: 30000 });
  await cdp.evaluate('localStorage.clear(); indexedDB.deleteDatabase("mk-odyssey-card-generator");');
  await cdp.send('Page.reload', { ignoreCache: true });
  await enterEditor();
  report.manifestOk = await cdp.evaluate(`fetch('./import/manifest.json', { cache: 'no-store' }).then((r) => r.ok)`);
  const seeded = {};
  for (const [label, file] of [['敌人', '01_敌人_82条'], ['行动卡', '02_行动卡_62条_带插画'], ['法术卡', '03_法术卡_40条'], ['部队卡', '04_部队卡_30条']]) {
    await openTab(label);
    seeded[label] = await readList();
    await cdp.screenshot(path.join(OUT, `${file}.png`));
  }
  seeded.art = await artCount();
  seeded.marker = await cdp.evaluate(`localStorage.getItem('mk-odyssey-card-generator/private-seed-manifest') !== null`);
  report.seeded = seeded;

  // 场景 2：已有草稿不被覆盖（改名后刷新）
  const nameBefore = await cdp.evaluate(`(() => {
    const raw = JSON.parse(localStorage.getItem('mk-odyssey-card-generator/project-v1'));
    raw.records[0].name = '【保留测试】' + raw.records[0].name;
    localStorage.setItem('mk-odyssey-card-generator/project-v1', JSON.stringify(raw));
    return raw.records[0].name;
  })()`);
  await cdp.send('Page.reload', { ignoreCache: true });
  await enterEditor();
  const afterReload = await readList();
  report.keptEdit = {
    expected: nameBefore,
    first: afterReload.first,
    count: afterReload.count,
    kept: String(afterReload.first ?? '').includes('【保留测试】'),
  };
  await openTab('敌人');
  await cdp.screenshot(path.join(OUT, '05_已有草稿不被覆盖.png'));

  // 场景 3：线上没有个人数据（拦截 /import/manifest.json）→ 内置示例
  await cdp.send('Network.setBlockedURLs', { urls: ['*/import/manifest.json', '*/import/enemies-project.json', '*/import/actions.json', '*/import/spells.json', '*/import/units.json', '*/import/action-art.json'] });
  await cdp.evaluate('localStorage.clear(); indexedDB.deleteDatabase("mk-odyssey-card-generator");');
  await cdp.send('Page.reload', { ignoreCache: true });
  await enterEditor();
  const samples = {};
  for (const [label, file] of [['敌人', '06_无个人数据_敌人示例'], ['行动卡', '07_无个人数据_行动示例'], ['法术卡', '08_无个人数据_法术示例'], ['部队卡', '09_无个人数据_部队示例']]) {
    await openTab(label);
    samples[label] = await readList();
    await cdp.screenshot(path.join(OUT, `${file}.png`));
  }
  samples.art = await artCount();
  report.samples = samples;

  report.consoleErrors = consoleErrors;
  fs.writeFileSync(path.join(OUT, '10_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const ok =
    report.manifestOk === true &&
    seeded['敌人'].count === 82 &&
    seeded['行动卡'].count === 62 &&
    seeded['法术卡'].count === 40 &&
    seeded['部队卡'].count === 30 &&
    seeded.art === 62 &&
    seeded.marker === true &&
    report.keptEdit.kept === true &&
    report.keptEdit.count === 82 &&
    samples['敌人'].count === 5 &&
    samples['行动卡'].count === 2 &&
    samples['法术卡'].count === 9 &&
    samples['部队卡'].count === 2 &&
    samples.art === 0 &&
    consoleErrors.length === 0;

  console.log(
    `个人数据：敌人 ${seeded['敌人'].count} / 行动 ${seeded['行动卡'].count} / 法术 ${seeded['法术卡'].count} / 部队 ${seeded['部队卡'].count} / 插画 ${seeded.art}；` +
      `改名保留 ${report.keptEdit.kept}（${report.keptEdit.count} 条）；` +
      `无个人数据时示例：敌人 ${samples['敌人'].count} / 行动 ${samples['行动卡'].count} / 法术 ${samples['法术卡'].count} / 部队 ${samples['部队卡'].count} / 插画 ${samples.art}；` +
      `控制台错误 ${consoleErrors.length} 条`,
  );
  if (!ok) process.exitCode = 1;
} finally {
  await cdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
