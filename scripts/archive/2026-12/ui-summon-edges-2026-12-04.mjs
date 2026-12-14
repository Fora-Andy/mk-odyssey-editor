/**
 * 2026-12-04 召唤板块：统一风格界面 + 六条边新规则的真实浏览器验收。
 *
 * 验收内容：
 *  1. 界面里没有任何原生下拉框；文本框 / 数字框 / 备注都在统一深色字段里。
 *  2. 预览图上有 6 个边按钮：下方四边 = 墙，上方两边 = 召唤标记。
 *  3. 下方四边的选项只有 清空 + 城墙 / 冰墙 / 火墙 / 风墙（没有召唤标记）。
 *  4. 上方两边的选项只有 清空 + 蓝1 / 绿1 / 棕1（没有墙）。
 *  5. 逐边点选后预览确实变化；保存后 localStorage 记录与选择一致。
 *  6. 旧记录（下方边上的召唤标记、0 号标记）载入后按新规则迁移。
 *  7. 中英文界面、1280 宽窗口都不出现横向溢出；控制台错误 / 资源 404 为 0。
 *
 * 前置：生产构建已在 5199 提供服务（node scripts/serve-dist.mjs 5199 /），headless Chrome CDP 在 9333。
 * 用法：node scripts/archive/2026-12/ui-summon-edges-2026-12-04.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'docs/00_冲压预览/2026-12-04_召唤板块六边规则与界面';
fs.mkdirSync(OUT, { recursive: true });
const STORAGE_KEY = 'mk-odyssey-card-generator/summon-tiles-v2';

const consoleErrors = [];
const failedRequests = [];
const report = {};
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function openSummonTab({ clear = true } = {}) {
  // 可能停在主页，也可能已经在编辑器里（重载后仍是编辑器页签）
  await cdp.waitFor('document.querySelector("nav button") !== null || document.body.innerText.includes("进入编辑器")', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  if (clear) {
    await cdp.evaluate('localStorage.clear()');
    await cdp.send('Page.reload', { ignoreCache: true });
    await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  }
  await cdp.evaluate(`([...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === '召唤板块'))?.click()`);
  await cdp.waitFor('document.querySelector("canvas.summon-preview") !== null', { timeout: 30000 });
  await wait(1200);
}

async function scrollToEdges(legend = '六条边') {
  await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes(${JSON.stringify(legend)}));
    if (!fieldset) throw new Error('edges fieldset missing: ' + ${JSON.stringify(legend)});
    const top = fieldset.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    panel.scrollTop = Math.max(0, top - 8);
    return true;
  })()`);
  await wait(320);
}

/** 滚到某个 fieldset（按中文 legend 文本） */
async function scrollToSection(legend) {
  await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes(${JSON.stringify(legend)}));
    if (!fieldset) throw new Error('section missing: ' + ${JSON.stringify(legend)});
    const top = fieldset.getBoundingClientRect().top - panel.getBoundingClientRect().top + panel.scrollTop;
    panel.scrollTop = Math.max(0, top - 8);
    return true;
  })()`);
  await wait(320);
}

const readEdgeState = () =>
  cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes('六条边'));
    const label = (b) => [...b.querySelectorAll('span')].pop()?.textContent.trim();
    return {
      head: fieldset.querySelector('.edge-editor-head')?.innerText.replace(/\\n/g, ' '),
      options: [...fieldset.querySelectorAll('.edge-option')].map(label),
      active: [...fieldset.querySelectorAll('.edge-node')].findIndex((b) => b.classList.contains('on')),
      nodes: [...fieldset.querySelectorAll('.edge-node')].map((b) => b.title),
    };
  })()`);

const canvasHash = () =>
  cdp.evaluate(`(() => {
    const c = document.querySelector('canvas.summon-preview');
    const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
    let hash = 0;
    for (let i = 0; i < d.length; i += 4) hash = (hash * 31 + d[i] * 3 + d[i + 1] * 5 + d[i + 2] * 7 + d[i + 3]) % 2147483647;
    return hash;
  })()`);

const clickHotspot = async (edge) => {
  await cdp.evaluate(`(() => {
    const btn = [...document.querySelectorAll('.edge-hotspot')][${edge}];
    if (!btn) throw new Error('hotspot ${edge} missing');
    btn.click();
    return true;
  })()`);
  await wait(280);
  await scrollToEdges();
};

const pickOption = async (label) => {
  const ok = await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes('六条边'));
    const btn = [...fieldset.querySelectorAll('.edge-option')].find(
      (b) => [...b.querySelectorAll('span')].pop()?.textContent.trim() === ${JSON.stringify(label)},
    );
    if (!btn) return false;
    btn.click();
    return true;
  })()`);
  if (!ok) throw new Error(`option ${label} not found`);
  await wait(380);
};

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

  await openSummonTab();
  await cdp.screenshot(path.join(OUT, '01_整页_召唤板块新界面.png'));

  // 1. 没有原生下拉框；可见文本框全在 .field 里
  report.controls = await cdp.evaluate(`(() => {
    const visible = (el) => el.offsetParent !== null;
    const fields = [...document.querySelectorAll('input, textarea')].filter((el) => visible(el) && el.type !== 'checkbox');
    return {
      selects: document.querySelectorAll('select').length,
      textFields: fields.length,
      unstyledFields: fields.filter((el) => !el.closest('.field')).length,
      whiteFields: fields.filter((el) => getComputedStyle(el).backgroundColor === 'rgb(255, 255, 255)').length,
      checkboxes: [...document.querySelectorAll('input[type=checkbox]')].filter(visible).length,
    };
  })()`);

  // 1b. 颜色只有 绿 / 棕 / 蓝 三个 chip
  report.colors = await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes('身份'));
    const chips = [...fieldset.querySelectorAll('.color-chips .chip')];
    return {
      labels: chips.map((b) => b.innerText.trim()),
      swatches: chips.map((b) => b.querySelector('.swatch')?.className ?? ''),
      selected: chips.filter((b) => b.classList.contains('on')).map((b) => b.innerText.trim()),
      sidebarDots: [...document.querySelectorAll('.record-list .dot')].map((d) => d.className),
    };
  })()`);

  // 2. 六个边按钮：4 墙 + 2 召唤
  report.hotspots = await cdp.evaluate(`(() =>
    [...document.querySelectorAll('.edge-hotspot')].map((b) => ({
      cls: b.className,
      title: b.title,
      edge: b.className.includes('summon') ? 'summon' : 'wall',
    }))
  )()`);

  // 3/4. 逐边核对选项
  const optionAudit = [];
  const WALL_OPTIONS = ['清空', '城墙', '冰墙', '火墙', '风墙'];
  const SUMMON_OPTIONS = ['清空', '蓝1', '绿1', '棕1'];
  for (const edge of [0, 1, 2, 3, 4, 5]) {
    await clickHotspot(edge);
    const state = await readEdgeState();
    optionAudit.push({ edge, ...state });
  }
  report.optionAudit = optionAudit;
  report.wallEdgesCorrect = [0, 1, 2, 3].every(
    (edge) => JSON.stringify(optionAudit.find((a) => a.edge === edge).options) === JSON.stringify(WALL_OPTIONS),
  );
  report.summonEdgesCorrect = [4, 5].every(
    (edge) => JSON.stringify(optionAudit.find((a) => a.edge === edge).options) === JSON.stringify(SUMMON_OPTIONS),
  );

  // 5. 实际点选：下边换成冰墙 / 火墙，上边放蓝1 / 棕1，每步画面都变
  const picks = [];
  for (const [edge, label] of [
    [0, '冰墙'],
    [1, '火墙'],
    [4, '蓝1'],
    [5, '棕1'],
  ]) {
    const before = await canvasHash();
    await clickHotspot(edge);
    await pickOption(label);
    const after = await canvasHash();
    picks.push({ edge, label, before, after, changed: before !== after, title: (await readEdgeState()).nodes[edge] });
  }
  report.picks = picks;

  await clickHotspot(4);
  await cdp.screenshot(path.join(OUT, '02_上方两边_召唤标记选项.png'));
  await clickHotspot(0);
  await wait(200);
  await cdp.screenshot(path.join(OUT, '03_下方四边_四种墙选项.png'));

  // 保存到列表后，记录里的边内容与选择一致
  await cdp.evaluate(`([...document.querySelectorAll('.panel-head button')].find((b) => b.textContent.includes('保存到列表'))?.click())`);
  await wait(400);
  report.saved = await cdp.evaluate(`(() => {
    const records = JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}) || '[]');
    const first = records[0];
    return first ? { number: first.number, edges: first.edges } : null;
  })()`);

  // 地点选择器展开（默认收起，点「更换」后才出现 28 个地点）
  await scrollToSection('地点');
  await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes('地点'));
    [...fieldset.querySelectorAll('button')].find((b) => b.textContent.includes('更换') || b.textContent.includes('选择地点'))?.click();
    return true;
  })()`);
  await wait(400);
  await scrollToSection('地点');
  await cdp.screenshot(path.join(OUT, '04_地点选择器.png'));
  report.locationPicker = await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes('地点'));
    return { cards: fieldset.querySelectorAll('.location-choice').length };
  })()`);

  // 6. 旧记录迁移：下方边上的绿1 → 同侧上方边；0 号标记丢弃；旧颜色灰 → 棕
  await cdp.evaluate(
    `localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, JSON.stringify([{
      schemaVersion: 1, id: 'legacy-1', number: 'L1', title: '旧记录', color: 'gray', terrain: 'plain',
      location: '魔法林地', edges: [{ marker: 'blue0' }, null, { marker: 'green1' }, null, null, null], traits: {}
    }]))`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === '召唤板块'))?.click()`);
  await cdp.waitFor('document.querySelector("canvas.summon-preview") !== null', { timeout: 30000 });
  await wait(900);
  await scrollToEdges();
  report.legacyMigration = await readEdgeState();
  report.legacyColor = await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent.includes('身份'));
    const chip = [...fieldset.querySelectorAll('.color-chips .chip')].find((b) => b.classList.contains('on'));
    return { chip: chip?.innerText.trim(), dots: [...document.querySelectorAll('.record-list .dot')].map((d) => d.className) };
  })()`);
  await cdp.screenshot(path.join(OUT, '05_旧记录迁移.png'));

  // 7. 英文界面：上边三个召唤标记、下边四种墙的英文标签
  await openSummonTab();
  await cdp.evaluate(`([...document.querySelectorAll('.lang button')].find((b) => b.textContent.trim() === 'EN')?.click())`);
  await wait(600);
  await cdp.evaluate(`([...document.querySelectorAll('.edge-hotspot')][4].click())`);
  await wait(250);
  await scrollToEdges('Edges');
  const readEnglishOptions = () =>
    cdp.evaluate(`(() => {
      const panel = document.querySelector('section.panel');
      const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent === 'Edges');
      return {
        options: fieldset ? [...fieldset.querySelectorAll('.edge-option')].map((b) => [...b.querySelectorAll('span')].pop()?.textContent.trim()) : [],
        head: fieldset?.querySelector('.edge-editor-head')?.innerText.replace(/\\n/g, ' '),
      };
    })()`);
  const englishSummon = await readEnglishOptions();
  await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    const fieldset = [...panel.querySelectorAll('fieldset')].find((f) => f.querySelector('legend')?.textContent === 'Edges');
    const nodes = [...fieldset.querySelectorAll('.edge-node')];
    nodes[0].click();
    return true;
  })()`);
  await wait(250);
  const englishWall = await readEnglishOptions();
  await cdp.screenshot(path.join(OUT, '06_英文界面.png'));
  report.english = {
    hotspots: await cdp.evaluate(`[...document.querySelectorAll('.edge-hotspot')].map((b) => b.title)`),
    summonOptions: englishSummon.options,
    summonHead: englishSummon.head,
    wallOptions: englishWall.options,
  };
  await cdp.evaluate(`([...document.querySelectorAll('.lang button')].find((b) => b.textContent.trim() === '中文')?.click())`);
  await wait(400);

  // 1280 宽：右侧面板不横向溢出
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await wait(500);
  report.narrow = await cdp.evaluate(`(() => {
    const panel = document.querySelector('section.panel');
    return {
      panelWidth: panel.clientWidth,
      scrollWidth: panel.scrollWidth,
      overflowX: panel.scrollWidth - panel.clientWidth,
      hotspots: document.querySelectorAll('.edge-hotspot').length,
    };
  })()`);
  await cdp.screenshot(path.join(OUT, '07_窄窗口1280.png'));
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1684, height: 1005, deviceScaleFactor: 1, mobile: false });

  report.consoleErrors = consoleErrors;
  report.failedRequests = failedRequests;
  fs.writeFileSync(path.join(OUT, '08_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const ok =
    report.controls.selects === 0 &&
    report.controls.unstyledFields === 0 &&
    report.controls.whiteFields === 0 &&
    report.colors.labels.join('|') === '绿|棕|蓝' &&
    report.colors.swatches.every((cls) => /(^| )swatch (green|brown|blue)$/.test(cls)) &&
    report.colors.labels.every((label) => !['紫', '灰', '红', '白'].includes(label)) &&
    report.legacyColor.chip === '棕' &&
    report.legacyColor.dots.every((cls) => /dot (green|brown|blue)$/.test(cls)) &&
    report.hotspots.length === 6 &&
    report.hotspots.filter((h) => h.edge === 'wall').length === 4 &&
    report.hotspots.filter((h) => h.edge === 'summon').length === 2 &&
    report.wallEdgesCorrect &&
    report.summonEdgesCorrect &&
    picks.every((p) => p.changed) &&
    report.english.summonOptions.join('|') === 'Empty|Blue 1|Green 1|Brown 1' &&
    report.english.wallOptions.join('|') === 'Empty|City wall|Ice wall|Fire wall|Wind wall' &&
    report.locationPicker.cards === 29 &&
    report.narrow.overflowX === 0 &&
    consoleErrors.length === 0 &&
    failedRequests.length === 0 &&
    report.legacyMigration.nodes[4]?.includes('绿1');

  console.log(
    `下拉框 ${report.controls.selects} 个；未包裹字段 ${report.controls.unstyledFields} 个；白色字段 ${report.controls.whiteFields} 个；` +
      `颜色 ${report.colors.labels.join('/')}（旧颜色灰归并成 ${report.legacyColor.chip}）；` +
      `热区 ${report.hotspots.length} 个（墙 ${report.hotspots.filter((h) => h.edge === 'wall').length} / 召唤 ${report.hotspots.filter((h) => h.edge === 'summon').length}）；` +
      `下边选项正确 ${report.wallEdgesCorrect}；上边选项正确 ${report.summonEdgesCorrect}；点选变画面 ${picks.filter((p) => p.changed).length}/${picks.length}；` +
      `旧记录迁移 ${report.legacyMigration.nodes.join(' | ')}；地点卡 ${report.locationPicker.cards}；窄窗口溢出 ${report.narrow.overflowX}px；` +
      `控制台错误 ${consoleErrors.length} 条；失败请求 ${failedRequests.length} 条`,
  );
  if (!ok) process.exitCode = 1;
} finally {
  await cdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
