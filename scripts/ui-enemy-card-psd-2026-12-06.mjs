/**
 * 2026-12-06 真实浏览器验收：敌人 / 行动 / 法术 / 神器 / 部队 的分层 PSD 按钮与批量 ZIP。
 *
 * 前置：dist 已在 5199 服务、headless Chrome CDP 在 9333。
 * 用法：node node_modules/vite-node/vite-node.mjs scripts/ui-enemy-card-psd-2026-12-06.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';
import { CDP, newPage } from './cdp.mjs';
import { ENEMIES } from '../src/data/enemies';
import { ACTION_SAMPLES } from '../src/data/actions';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples';
import { serializeProject } from '../src/core/storage';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const OUT = 'docs/00_冲压预览/2026-12-06_敌人与卡牌分层PSD';
const DL = 'tmp/ui-enemy-card-psd-2026-12-06';
const STORAGE = {
  enemy: 'mk-odyssey-card-generator/project-v1',
  action: 'mk-odyssey-card-generator/actions-v1',
  spell: 'mk-odyssey-card-generator/spells-v1',
  artifact: 'mk-odyssey-card-generator/artifacts-v1',
  unit: 'mk-odyssey-card-generator/units-v1',
};
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const consoleErrors = [];
const failedRequests = [];
const report = {};

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
await browserCdp.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: path.resolve(DL), eventsEnabled: true });
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

const downloadedFiles = () => fs.readdirSync(DL).map((name) => ({ name, size: fs.statSync(path.join(DL, name)).size }));

async function waitForFile(previous, extension, timeout = 90000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const fresh = downloadedFiles().filter((file) => !previous.includes(file.name) && file.name.endsWith(extension));
    const pending = fs.readdirSync(DL).some((name) => name.endsWith('.crdownload'));
    if (fresh.length > 0 && !pending && fresh.every((file) => file.size > 0)) {
      await wait(300);
      return fresh;
    }
    await wait(200);
  }
  throw new Error(`等待 ${extension} 下载超时`);
}

const clickText = async (text, selector = 'button') => {
  const ok = await cdp.evaluate(`(() => {
    const button = [...document.querySelectorAll(${JSON.stringify(selector)})].find((b) => b.textContent.trim() === ${JSON.stringify(text)});
    if (!button) return false;
    button.click();
    return true;
  })()`);
  if (!ok) throw new Error(`找不到按钮：${text}`);
};

async function openTab(label) {
  await clickText(label, 'nav.tabs button');
  await wait(600);
}

async function openCardTab(label) {
  await clickText('功能牌', 'nav.tabs button');
  await cdp.waitFor('document.querySelector(".tab-menu") !== null', { timeout: 10000 });
  await clickText(label, '.tab-menu button');
  await wait(900);
}

async function waitForPsdButton() {
  await cdp.waitFor(
    `[...document.querySelectorAll('button')].some((b) => b.textContent.trim() === '导出分层 PSD')`,
    { timeout: 30000 },
  );
}

const readPsdInfo = (file) => {
  const bytes = fs.readFileSync(path.join(DL, file));
  const psd = readPsd(bytes, { skipThumbnail: true });
  const storage = [];
  const walk = (nodes) => {
    for (const node of nodes ?? []) {
      if (node.children) walk(node.children);
      else storage.push(node);
    }
  };
  walk(psd.children);
  const template = storage.at(-1);
  return {
    file,
    bytes: bytes.length,
    width: psd.width,
    height: psd.height,
    colorMode: psd.colorMode,
    bitsPerChannel: psd.bitsPerChannel,
    layerCount: storage.length,
    textLayers: storage.filter((layer) => !!layer.text).length,
    textContents: storage.filter((layer) => !!layer.text).map((layer) => layer.text.text.replace(/\r/g, ' / ')),
    hiddenBackups: storage.filter((layer) => layer.hidden && layer.name.endsWith('（栅格备份）')).length,
    topLayer: storage.at(-1)?.name,
    templateBlend: template?.blendMode,
    templateBounds: template ? [template.left, template.top, template.right, template.bottom] : null,
    panelTop: storage.at(-1)?.name,
    storageBottom: storage[0]?.name,
  };
};

async function readZipInfo(file) {
  const zip = await JSZip.loadAsync(fs.readFileSync(path.join(DL, file)));
  const psdFiles = Object.keys(zip.files).filter((name) => name.endsWith('.psd'));
  const manifest = zip.file('manifest.json') ? JSON.parse(await zip.file('manifest.json').async('string')) : null;
  return { file, psdFiles: psdFiles.length, manifest };
}

async function exportSingle(key) {
  const before = downloadedFiles().map((file) => file.name);
  await clickText('导出分层 PSD');
  const released = await cdp.evaluate(
    `(() => { const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === '导出分层 PSD'); return b ? b.disabled : null; })()`,
  );
  await cdp.waitFor(`document.body.innerText.includes('已导出分层 PSD')`, { timeout: 90000 });
  const files = await waitForFile(before, '.psd');
  const info = readPsdInfo(files[0].name);
  report[key] = { ...info, releasedAfterClick: released, message: await cdp.evaluate('document.body.innerText.split("\\n").find((line) => line.includes("已导出分层 PSD")) ?? ""') };
  return info;
}

async function exportBatch(key, expected) {
  const before = downloadedFiles().map((file) => file.name);
  await clickText('批量分层 PSD');
  await cdp.waitFor(`document.body.innerText.includes('个分层 PSD')`, { timeout: 180000 });
  const files = await waitForFile(before, '.zip', 120000);
  const info = await readZipInfo(files[0].name);
  report[key] = info;
  if (info.psdFiles !== expected) throw new Error(`${key} 批量 PSD 数量 ${info.psdFiles} ≠ ${expected}`);
  return info;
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
  cdp.on('Network.loadingFailed', (params) => failedRequests.push(`${params.errorText} ${params.type}`));
  cdp.on('Network.responseReceived', (params) => {
    if (params.response.status >= 400) failedRequests.push(`HTTP ${params.response.status} ${params.response.url}`);
  });

  // 种入小样本，避免个人数据（82 敌人 / 60 卡）让批量验收过重；
  // id/title 加后缀，避免被「本地个人数据自动载入」当成未动过的示例覆盖。
  const mark = (record) => ({
    ...record,
    id: `${record.id}-psd-ui`,
    ...(record.name ? { name: `${record.name}（PSD验收）` } : {}),
    ...(record.title ? { title: `${record.title}（PSD验收）` } : {}),
  });
  await cdp.evaluate(
    `(() => {
      const seeds = ${JSON.stringify({
        [STORAGE.enemy]: serializeProject(ENEMIES.slice(0, 2).map(mark)),
        [STORAGE.action]: JSON.stringify(ACTION_SAMPLES.slice(0, 2).map(mark)),
        [STORAGE.spell]: JSON.stringify(SPELL_SAMPLES.slice(0, 2).map(mark)),
        [STORAGE.artifact]: JSON.stringify(ARTIFACT_SAMPLES.slice(0, 2).map(mark)),
        [STORAGE.unit]: JSON.stringify(UNIT_SAMPLES.slice(0, 2).map(mark)),
        'mk-odyssey-card-generator/lang': 'zh',
      })};
      for (const [key, value] of Object.entries(seeds)) localStorage.setItem(key, value);
      return Object.keys(seeds).length;
    })()`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.body.innerText.includes("进入编辑器") || document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });

  // 敌人
  await openTab('敌人');
  await waitForPsdButton();
  await wait(600);
  await cdp.screenshot(path.join(OUT, '10_敌人_分层PSD按钮.png'));
  const enemy = await exportSingle('enemySingle');
  if (enemy.width !== 1791 || enemy.height !== 1199) throw new Error('敌人 PSD 尺寸不对');
  if (enemy.topLayer !== '00 模板原图' || enemy.templateBlend !== 'multiply') throw new Error('敌人模板层不在最上或不是 multiply');
  if (enemy.textLayers !== 0) throw new Error(`敌人 PSD 不应有文本层：${enemy.textLayers}`);
  await cdp.screenshot(path.join(OUT, '11_敌人_分层PSD导出成功.png'));
  await exportBatch('enemyBatch', 2);

  // 行动卡
  await openCardTab('行动卡');
  await waitForPsdButton();
  await wait(600);
  await cdp.screenshot(path.join(OUT, '12_行动卡_分层PSD按钮.png'));
  const action = await exportSingle('actionSingle');
  if (action.width !== 822 || action.height !== 1122) throw new Error('行动卡 PSD 尺寸不对');
  if (action.topLayer !== '00 模板原图') throw new Error('行动卡模板层不在最上');
  if (action.textLayers < 3 || action.hiddenBackups !== action.textLayers) throw new Error(`行动卡文本层/备份数量不对：${action.textLayers}/${action.hiddenBackups}`);
  await exportBatch('actionBatch', 2);

  // 法术
  await openCardTab('法术卡');
  await waitForPsdButton();
  const spell = await exportSingle('spellSingle');
  if (spell.width !== 822 || spell.height !== 1122) throw new Error('法术卡 PSD 尺寸不对');
  if (spell.textLayers < 5 || spell.hiddenBackups !== spell.textLayers) throw new Error(`法术卡文本层/备份数量不对：${spell.textLayers}/${spell.hiddenBackups}`);
  await exportBatch('spellBatch', 2);

  // 神器
  await openCardTab('神器卡');
  await waitForPsdButton();
  const artifact = await exportSingle('artifactSingle');
  if (artifact.width !== 822 || artifact.height !== 1122) throw new Error('神器卡 PSD 尺寸不对');
  if (artifact.textLayers < 4 || artifact.hiddenBackups !== artifact.textLayers) throw new Error(`神器卡文本层/备份数量不对：${artifact.textLayers}/${artifact.hiddenBackups}`);
  await exportBatch('artifactBatch', 2);

  // 部队
  await openTab('部队卡');
  await waitForPsdButton();
  await wait(500);
  const unit = await exportSingle('unitSingle');
  if (unit.width !== 822 || unit.height !== 1122) throw new Error('部队卡 PSD 尺寸不对');
  if (unit.textLayers < 3 || unit.hiddenBackups !== unit.textLayers) throw new Error(`部队卡文本层/备份数量不对：${unit.textLayers}/${unit.hiddenBackups}`);
  await cdp.screenshot(path.join(OUT, '13_部队卡_分层PSD按钮.png'));
  await exportBatch('unitBatch', 2);

  // 英文按钮标签
  await cdp.evaluate(`([...document.querySelectorAll('.lang button')].find((b) => b.textContent.trim() === 'EN'))?.click()`);
  await wait(700);
  report.englishButtons = await cdp.evaluate(`[...document.querySelectorAll('.stage-controls button')].map((b) => b.textContent.trim())`);
  await cdp.screenshot(path.join(OUT, '14_英文按钮.png'));
  await cdp.evaluate(`([...document.querySelectorAll('.lang button')].find((b) => b.textContent.trim() === '中文'))?.click()`);

  report.consoleErrors = consoleErrors;
  report.failedRequests = failedRequests;
  fs.writeFileSync(path.join(OUT, '15_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.log(`敌人 PSD：${report.enemySingle.file}（${report.enemySingle.layerCount} 图层，顶层 ${report.enemySingle.topLayer}）`);
  console.log(`敌人批量：${report.enemyBatch.psdFiles} 个 PSD`);
  console.log(`行动卡 PSD：${report.actionSingle.file}（${report.actionSingle.layerCount} 图层，文本 ${report.actionSingle.textLayers}，备份 ${report.actionSingle.hiddenBackups}）`);
  console.log(`法术/神器/部队 PSD：${report.spellSingle.layerCount}/${report.artifactSingle.layerCount}/${report.unitSingle.layerCount} 图层，文本 ${report.spellSingle.textLayers}/${report.artifactSingle.textLayers}/${report.unitSingle.textLayers}`);
  console.log(`行动卡文本示例：${report.actionSingle.textContents.join(' | ')}`);
  console.log(`批量：敌人 ${report.enemyBatch.psdFiles} / 行动 ${report.actionBatch.psdFiles} / 法术 ${report.spellBatch.psdFiles} / 神器 ${report.artifactBatch.psdFiles} / 部队 ${report.unitBatch.psdFiles} 个 PSD`);
  console.log(`英文按钮：${report.englishButtons.join(' | ')}`);
  console.log(`控制台错误 ${consoleErrors.length} 条；失败请求 ${failedRequests.length} 条`);
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
