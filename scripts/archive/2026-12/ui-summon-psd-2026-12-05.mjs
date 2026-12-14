/**
 * 2026-12-05 真实浏览器验收：召唤板块「导出分层 PSD（模板整页版）」。
 *
 * 验收内容（施工单 §5.3 / §8 + 作者追加要求）：
 *  1. 按钮位置正确：裁切对照 → 导出分层 PSD → 批量 ZIP；中英文标签正确。
 *  2. 点击后进入 busy，所有导出按钮禁用；连点两次只下载一个文件。
 *  3. 下载的不是空文件：Node 侧用 ag-psd 重新读回，核对 3665×2527、300 PPI、模板层置顶正片叠底。
 *  4. 全元素记录 = 5 组 + 模板层 = 10 图层；旧版整图记录 = 模板 + 旧版整图 = 2 图层。
 *  5. 失败路径：缺摆放数据时给出「PSD 导出失败」提示，且不产生新下载。
 *  6. 控制台错误 / 失败请求为 0。
 *
 * 前置：dist 已在 5199 提供服务、headless Chrome CDP 在 9333。
 * 用法：node scripts/archive/2026-12/ui-summon-psd-2026-12-05.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { initializeCanvas, readPsd } from 'ag-psd';
import { createCanvas, ImageData as CanvasImageData } from '@napi-rs/canvas';
import { CDP, newPage } from '../../cdp.mjs';

initializeCanvas(createCanvas, (w, h) => new CanvasImageData(w, h));

const OUT = 'docs/00_冲压预览/2026-12-05_召唤板块分层PSD';
const DL = 'tmp/ui-psd-downloads-2026-12-05';
const STORAGE_KEY = 'mk-odyssey-card-generator/summon-tiles-v2';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(DL, { recursive: true, force: true });
fs.mkdirSync(DL, { recursive: true });

const FULL_RECORD = {
  schemaVersion: 1, id: 'summon-psd-full', number: '8', title: '全元素', color: 'blue',
  terrain: 'forest', location: '法术要塞',
  edges: [{ wall: 'wall' }, { wall: 'ice' }, { wall: 'fire' }, { wall: 'wind' }, { marker: 'blue1' }, { marker: 'brown1' }],
  traits: { pursuit: true },
};
const LEGACY_RECORD = {
  schemaVersion: 1, id: 'summon-psd-legacy', number: '9', title: '旧整图', color: 'green',
  art: { assetId: 'summon/tiles/1.png' },
};
const INVALID_RECORD = {
  schemaVersion: 1, id: 'summon-psd-invalid', number: '10', title: '缺摆放', color: 'green',
  terrain: 'unknown-terrain', edges: [null, null, null, null, null, null], traits: {},
};

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const consoleErrors = [];
const failedRequests = [];
const report = {};

// 下载目录由浏览器目标设置（页面 session 不接收 Browser 域命令）
const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
await browserCdp.send('Browser.setDownloadBehavior', {
  behavior: 'allow',
  downloadPath: path.resolve(DL),
  eventsEnabled: true,
});

const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

function psdFiles() {
  return fs
    .readdirSync(DL)
    .filter((name) => name.endsWith('.psd'))
    .map((name) => ({ name, size: fs.statSync(path.join(DL, name)).size }));
}

async function waitForDownload(previous, timeout = 60000) {
  const started = Date.now();
  let lastSize = -1;
  while (Date.now() - started < timeout) {
    const files = psdFiles().filter((file) => !previous.includes(file.name));
    const pending = fs.readdirSync(DL).some((name) => name.endsWith('.crdownload'));
    if (files.length > 0 && !pending) {
      if (files.every((file) => file.size > 0 && file.size === lastSize)) return files;
      lastSize = files[0].size;
    }
    await wait(200);
  }
  throw new Error('等待 PSD 下载超时');
}

async function openEditor() {
  await cdp.waitFor(
    'document.querySelector("nav button") !== null || document.body.innerText.includes("进入编辑器") || document.body.innerText.includes("Enter editor")',
    { timeout: 30000 },
  );
  await cdp.evaluate(
    `([...document.querySelectorAll('button, a')].find((b) => ['进入编辑器', 'Enter editor'].includes(b.textContent.trim())))?.click()`,
  );
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
}

async function openSummonTab(records) {
  // 上一轮可能停在英文界面：先切回中文，避免按中文页签名找不到入口
  await cdp.evaluate(`([...document.querySelectorAll('.lang button')].find((b) => b.textContent.trim() === '中文')?.click())`);
  await wait(300);
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(JSON.stringify(records))})`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(
    `([...document.querySelectorAll('nav button')].find((b) => ['召唤板块', 'Summon tiles'].includes(b.textContent.trim())))?.click()`,
  );
  await cdp.waitFor('document.querySelector("canvas.summon-preview") !== null', { timeout: 30000 });
  await wait(1200);
}

const buttonLabels = () =>
  cdp.evaluate(`[...document.querySelectorAll('.stage-controls > button')].map((b) => b.textContent.trim())`);

const readPsdInfo = (file) => {
  const bytes = fs.readFileSync(path.join(DL, file));
  const psd = readPsd(bytes, { skipThumbnail: true });
  // PSD children 原顺序 = 图层记录从底到顶；Photoshop 面板显示时反向
  const storageLayers = [];
  const storageGroups = [];
  for (const node of psd.children ?? []) {
    if (node.children) {
      storageGroups.push(node.name);
      for (const child of node.children) storageLayers.push(`${node.name}/${child.name}`);
    } else {
      storageLayers.push(node.name);
    }
  }
  // 存储顺序最后一项 = Photoshop 面板最上面的模板原图
  const templateNode = [...(psd.children ?? [])].at(-1);
  return {
    file,
    bytes: bytes.length,
    width: psd.width,
    height: psd.height,
    colorMode: psd.colorMode,
    bitsPerChannel: psd.bitsPerChannel,
    resolution: psd.imageResources?.resolutionInfo ?? null,
    hasComposite: !!psd.canvas,
    /** 面板从上到下（= 存储顺序反向） */
    groups: [...storageGroups].reverse(),
    layers: [...storageLayers].reverse(),
    layerCount: storageLayers.length,
    templateLayer: templateNode
      ? {
          name: templateNode.name,
          blendMode: templateNode.blendMode,
          left: templateNode.left,
          top: templateNode.top,
          right: templateNode.right,
          bottom: templateNode.bottom,
        }
      : null,
  };
};

const isTemplateTop = (info) =>
  !!info.templateLayer &&
  info.layers[0] === '00 模板原图' &&
  info.templateLayer.blendMode === 'multiply' &&
  info.templateLayer.left === 0 &&
  info.templateLayer.top === 0 &&
  info.templateLayer.right === 3665 &&
  info.templateLayer.bottom === 2527;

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

  report.browser = await cdp.evaluate('navigator.userAgent');

  // 1. 按钮位置与中文标签
  await openEditor();
  await openSummonTab([FULL_RECORD]);
  report.buttons = { zh: await buttonLabels() };
  await cdp.screenshot(path.join(OUT, '10_界面_导出按钮.png'));

  const index = report.buttons.zh.indexOf('导出分层 PSD');
  report.buttonPlacement = {
    afterCut: index > 0 && report.buttons.zh[index - 1] === '裁切对照',
    beforeBatch: index >= 0 && report.buttons.zh[index + 1] === '批量 ZIP',
  };

  // 2. 全元素：连点两次（busy 锁），只应下载一个 PSD
  let before = psdFiles().map((file) => file.name);
  report.busy = await cdp.evaluate(`(async () => {
    const button = [...document.querySelectorAll('.stage-controls > button')].find((b) => b.textContent.trim() === '导出分层 PSD');
    button.click();
    button.click();
    await new Promise((resolve) => requestAnimationFrame(() => setTimeout(resolve, 0)));
    return {
      exportButtons: [...document.querySelectorAll('.stage-controls > button')].map((b) => ({ label: b.textContent.trim(), disabled: b.disabled })),
      message: document.querySelector('.stage-controls .message')?.textContent ?? '',
    };
  })()`);
  await cdp.waitFor(`(document.querySelector('.stage-controls .message')?.textContent ?? '').includes('已导出分层 PSD')`, { timeout: 60000 });
  report.fullMessage = await cdp.evaluate(`document.querySelector('.stage-controls .message').textContent`);
  let downloaded = await waitForDownload(before);
  await wait(600);
  const duplicate = psdFiles().filter((file) => !before.includes(file.name));
  report.fullDownloads = duplicate;
  report.full = readPsdInfo(downloaded[0].name);
  await cdp.screenshot(path.join(OUT, '11_界面_导出成功提示.png'));

  // 3. 旧版整图：模板 + 单个旧版整图
  before = psdFiles().map((file) => file.name);
  await openSummonTab([LEGACY_RECORD]);
  await cdp.evaluate(`([...document.querySelectorAll('.stage-controls > button')].find((b) => b.textContent.trim() === '导出分层 PSD')).click()`);
  await cdp.waitFor(`(document.querySelector('.stage-controls .message')?.textContent ?? '').includes('已导出分层 PSD')`, { timeout: 60000 });
  downloaded = await waitForDownload(before);
  report.legacyMessage = await cdp.evaluate(`document.querySelector('.stage-controls .message').textContent`);
  report.legacy = readPsdInfo(downloaded[0].name);
  await cdp.screenshot(path.join(OUT, '12_界面_旧版整图导出成功.png'));

  // 4. 失败路径：缺摆放数据（未知地形）→ 明确提示，不产生新文件
  before = psdFiles().map((file) => file.name);
  await openSummonTab([INVALID_RECORD]);
  await cdp.evaluate(`([...document.querySelectorAll('.stage-controls > button')].find((b) => b.textContent.trim() === '导出分层 PSD')).click()`);
  await cdp.waitFor(`(document.querySelector('.stage-controls .message')?.textContent ?? '').includes('PSD 导出失败')`, { timeout: 30000 });
  report.failureMessage = await cdp.evaluate(`document.querySelector('.stage-controls .message').textContent`);
  await wait(800);
  report.failureNewDownloads = psdFiles().filter((file) => !before.includes(file.name));
  await cdp.screenshot(path.join(OUT, '13_界面_导出失败提示.png'));

  // 5. 英文标签
  await openSummonTab([FULL_RECORD]);
  await cdp.evaluate(`([...document.querySelectorAll('.lang button')].find((b) => b.textContent.trim() === 'EN')?.click())`);
  await wait(700);
  report.buttons.en = await buttonLabels();
  await cdp.screenshot(path.join(OUT, '14_界面_英文按钮.png'));
  await cdp.evaluate(`([...document.querySelectorAll('.lang button')].find((b) => b.textContent.trim() === '中文')?.click())`);
  await wait(400);

  report.consoleErrors = consoleErrors;
  report.failedRequests = failedRequests;

  const checks = {
    buttonPlacement: report.buttonPlacement.afterCut && report.buttonPlacement.beforeBatch,
    busyLocked:
      report.busy.exportButtons.length >= 3 && report.busy.exportButtons.every((button) => button.disabled),
    singleDownload: duplicate.length === 1,
    fullDoc: report.full.width === 3665 && report.full.height === 2527 && report.full.bytes > 1_000_000,
    fullResolution:
      report.full.resolution?.horizontalResolution === 300 && report.full.resolution?.verticalResolution === 300,
    fullGroups:
      JSON.stringify(report.full.groups) ===
      JSON.stringify(['05 地点特性', '04 下侧墙', '03 地点与左右墙', '02 召唤标记', '01 地形']),
    fullLayerCount: report.full.layerCount === 10,
    fullTemplateTop: isTemplateTop(report.full),
    fullComposite: report.full.hasComposite,
    legacyTemplateTop: isTemplateTop(report.legacy),
    legacyLayers: report.legacy.layerCount === 2 && report.legacy.layers.includes('旧版整图'),
    legacyNoGroups: report.legacy.groups.length === 0,
    failureNoDownload: report.failureNewDownloads.length === 0,
    failureMessage: report.failureMessage.includes('PSD 导出失败'),
    englishLabel: report.buttons.en.includes('Export layered PSD'),
    fileName: /^8_全元素_layers_3665x2527\.psd$/.test(report.full.file),
    noConsoleErrors: consoleErrors.length === 0,
    noFailedRequests: failedRequests.length === 0,
  };
  report.checks = checks;
  fs.writeFileSync(path.join(OUT, '15_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  console.log(`按钮：${report.buttons.zh.join(' / ')}`);
  console.log(`全元素下载 ${report.full.file}（${(report.full.bytes / 1024 / 1024).toFixed(2)} MB，${report.full.layerCount} 图层，顶层 ${report.full.layers[0]}）`);
  console.log(`旧版整图下载 ${report.legacy.file}（${report.legacy.layerCount} 图层，顶层 ${report.legacy.layers[0]}）`);
  console.log(`失败提示：${report.failureMessage}`);
  console.log(`控制台错误 ${consoleErrors.length} 条；失败请求 ${failedRequests.length} 条`);
  for (const [name, ok] of Object.entries(checks)) {
    if (!ok) console.error(`FAIL ${name}`);
  }
  if (Object.values(checks).some((ok) => !ok)) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
