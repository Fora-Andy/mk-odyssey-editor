/**
 * 2026-11-28 WP4：右侧能力最终画面真实浏览器验收。
 *
 * 自动启动并关闭独立 Vite 与 headless Chrome；全程通过真实控件操作：
 * - 「+ 新建」得到无底图、护甲 1 的空白记录（与作者截图可读状态一致）；
 * - 清空底部奖励，点选冰抗／火抗／物抗，再依次点选迅捷、刺杀、残暴；
 * - 每一步保存到列表并读取 buildEnemyViewModel() 的最终生效框，保存真实 461 画布；
 * - 第 3 项通过界面实际导出 378 PNG 并校验尺寸；
 * - 额外验证：带 attackAbility.* 旧覆盖时，自动模式忽略旧坐标、手工模式生效并触发最终终审。
 *
 * 用法：node scripts/archive/2026-11/ui-right-ability-final-2026-11-28.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { CDP } from '../../cdp.mjs';

const PROJECT = path.resolve('.');
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-28_右侧能力续修施工/03_修复后/UI验收');
const PROFILE = 'F:/dsh/MK/_analysis/card_generator/ui-right-ability-final-chrome-profile';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const STORAGE_KEY = 'mk-odyssey-card-generator/project-v1';
const RESIST_IDS = ['resist.ice', 'resist.fire', 'resist.physical'];
const ATTACK_ABILITY_IDS = [
  'ability.fast', 'ability.assassinate', 'ability.brutal', 'ability.timid',
  'ability.steal', 'ability.evolve', 'ability.heavy',
  'ability.vampire', 'ability.paralyse', 'ability.incite',
  'ability.poison', 'def.barrier',
];
const checks = [];
const exports378 = [];
const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];
let clean = false;
let failure;
let vite;
let chrome;
let cdp;
let page;
let viteOutput = '';

fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(PROFILE, { recursive: true, force: true });

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const round = (value) => Math.round(value * 1000) / 1000;

async function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

async function waitHttp(url, timeout = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeout) {
    try {
      const response = await fetch(url);
      if (response.ok) return true;
    } catch { /* 服务尚在启动 */ }
    await sleep(150);
  }
  throw new Error(`服务启动超时：${url}\n${viteOutput}`);
}

function stopTree(child) {
  if (!child?.pid || child.exitCode != null || child.signalCode) return;
  if (process.platform === 'win32') {
    spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
  } else {
    child.kill('SIGTERM');
  }
}

async function closed(url) {
  try { await fetch(url, { signal: AbortSignal.timeout(800) }); return false; } catch { return true; }
}

const vitePort = await freePort();
const debugPort = await freePort();
const appUrl = `http://127.0.0.1:${vitePort}/`;
const debugUrl = `http://127.0.0.1:${debugPort}`;

try {
  vite = spawn(process.execPath, [
    path.join(PROJECT, 'node_modules/vite/bin/vite.js'),
    '--host', '127.0.0.1', '--port', String(vitePort), '--strictPort',
  ], { cwd: PROJECT, stdio: ['ignore', 'pipe', 'pipe'] });
  vite.stdout.on('data', (chunk) => { viteOutput += chunk.toString(); });
  vite.stderr.on('data', (chunk) => { viteOutput += chunk.toString(); });
  await waitHttp(appUrl);

  chrome = spawn(CHROME, [
    '--headless=new', '--disable-gpu', '--disable-dev-shm-usage',
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars',
    `--remote-debugging-port=${debugPort}`, `--user-data-dir=${PROFILE}`,
    '--window-size=1440,1100', 'about:blank',
  ], { stdio: 'ignore' });
  await waitHttp(`${debugUrl}/json/version`);
  const response = await fetch(`${debugUrl}/json/new?${encodeURIComponent(appUrl)}`, { method: 'PUT' });
  assert(response.ok, `新建浏览器页面失败：${response.status}`);
  page = await response.json();
  cdp = new CDP(page.webSocketDebuggerUrl);
  cdp.on('Runtime.consoleAPICalled', (event) => {
    if (event.type === 'error') consoleErrors.push(event.args.map((arg) => arg.value ?? arg.description).join(' '));
  });
  cdp.on('Runtime.exceptionThrown', (event) => pageErrors.push(event.exceptionDetails));
  cdp.on('Network.responseReceived', (event) => {
    if (event.response.status >= 400) httpErrors.push({ status: event.response.status, url: event.response.url });
  });
  cdp.on('Network.loadingFailed', (event) => {
    if (!event.canceled) httpErrors.push({ type: event.type, error: event.errorText, blockedReason: event.blockedReason });
  });
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', {
    width: 1440, height: 1000, deviceScaleFactor: 1, mobile: false,
  });
  await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
  await cdp.evaluate('localStorage.clear()');
  await sleep(1400);

  await cdp.evaluate(`
  window.__ui = {
    click(text) {
      const button = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === text);
      if (!button) throw new Error('button not found: ' + text);
      if (button.disabled) throw new Error('button disabled: ' + text);
      button.click();
    },
    setInput(element, value) {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(element, String(value));
      element.dispatchEvent(new Event('input', { bubbles: true }));
    },
    setSelect(element, value) {
      Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(element, value);
      element.dispatchEvent(new Event('change', { bubbles: true }));
    },
    inputByLabel(text) {
      const label = [...document.querySelectorAll('label.field')].find((item) => item.querySelector('span')?.textContent.trim() === text);
      return label?.querySelector('input');
    },
    setByLabel(text, value) {
      const input = this.inputByLabel(text);
      if (!input) throw new Error('input not found: ' + text);
      if (input.disabled) throw new Error('input disabled: ' + text);
      this.setInput(input, value);
    },
    selectByLabel(text, value) {
      const label = [...document.querySelectorAll('label.field')].find((item) => item.querySelector('span')?.textContent.trim() === text);
      const select = label?.querySelector('select');
      if (!select) throw new Error('select not found: ' + text);
      if (select.disabled) throw new Error('select disabled: ' + text);
      this.setSelect(select, value);
    },
    setChip(id, selected) {
      const chip = [...document.querySelectorAll('button.chip')].find((item) => item.title === id || item.title.startsWith(id + '（'));
      if (!chip) throw new Error('chip not found: ' + id);
      if (chip.classList.contains('on') !== selected) {
        if (chip.disabled) throw new Error('chip disabled: ' + id);
        chip.click();
      }
    },
    setCheckbox(text, checked) {
      const label = [...document.querySelectorAll('label.check')].find((item) => item.textContent.trim() === text);
      const input = label?.querySelector('input');
      if (!input) throw new Error('checkbox not found: ' + text);
      if (input.checked !== checked) {
        if (input.disabled) throw new Error('checkbox disabled: ' + text);
        input.click();
      }
    },
    setSummon(index, value) {
      const select = [...document.querySelectorAll('select')].filter((item) => [...item.options].some((option) => option.value === 'green:1'))[index];
      if (!select) throw new Error('summon not found: ' + index);
      this.setSelect(select, value);
    },
    removeLastSummon() {
      const select = [...document.querySelectorAll('select')].filter((item) => [...item.options].some((option) => option.value === 'green:1')).at(-1);
      if (!select) return false;
      const button = [...select.closest('.row').querySelectorAll('button')].find((item) => item.textContent.trim() === '移除');
      button.click();
      return true;
    },
    summonCount() {
      return [...document.querySelectorAll('select')].filter((item) => [...item.options].some((option) => option.value === 'green:1')).length;
    },
    applyJson(record) {
      const details = document.querySelector('details.advanced');
      details.open = true;
      const textarea = details.querySelector('textarea');
      Object.getOwnPropertyDescriptor(window.HTMLTextAreaElement.prototype, 'value').set.call(textarea, JSON.stringify(record));
      textarea.dispatchEvent(new Event('input', { bubbles: true }));
      this.click('应用 JSON');
    },
    tempRecord() {
      const project = JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}));
      return project.records.find((record) => record.id === window.__tempId);
    },
    canvasData() { return document.querySelector('canvas.preview').toDataURL('image/png'); },
    recordCount() { return document.querySelectorAll('.record-list li').length; },
    message() { return document.querySelector('.message')?.textContent ?? ''; },
    warnings() { return [...document.querySelectorAll('.warnings li')].map((item) => item.textContent.trim()); },
    missing() { return document.querySelector('.error')?.textContent ?? ''; },
  };
  window.__lastDownload = null;
  const originalAnchorClick = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (this.download) {
      window.__lastDownload = { name: this.download, href: this.href };
      return;
    }
    return originalAnchorClick.call(this);
  };
  true;
  `);

  async function click(text) { await cdp.evaluate(`window.__ui.click(${JSON.stringify(text)})`); await sleep(120); }
  async function setInput(label, value) {
    await cdp.evaluate(`window.__ui.setByLabel(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
    await sleep(120);
  }
  async function setSelect(label, value) {
    await cdp.evaluate(`window.__ui.selectByLabel(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
    await sleep(120);
  }
  async function setChip(id, selected) {
    await cdp.evaluate(`window.__ui.setChip(${JSON.stringify(id)}, ${selected})`);
    await sleep(120);
  }
  async function setChips(ids, selected) { for (const id of ids) await setChip(id, selected); }
  async function setCheckbox(label, checked) {
    await cdp.evaluate(`window.__ui.setCheckbox(${JSON.stringify(label)}, ${checked})`);
    await sleep(120);
  }

  async function readVm() {
    return cdp.evaluate(`(async () => {
      const [{ buildEnemyViewModel }, geometry, ability] = await Promise.all([
        import('/src/types/enemy/adapter.ts'), import('/src/core/geometry.ts'),
        import('/src/types/enemy/ability-geometry.ts'),
      ]);
      const record = window.__ui.tempRecord();
      if (!record) throw new Error('临时卡未保存到 localStorage');
      const { vm, warnings } = buildEnemyViewModel(record);
      const abilities = vm.placements
        .filter((placement) => /^attackAbility\\.\\d+$/.test(placement.key))
        .sort((a, b) => Number(a.key.slice(14)) - Number(b.key.slice(14)))
        .map((placement) => {
          const shape = geometry.visibleBoundsOf(placement.iconId, placement);
          return {
            key: placement.key, iconId: placement.iconId,
            box: { x: placement.x, y: placement.y, width: placement.width, height: placement.height },
            center: shape?.center, gap: shape ? geometry.circleGapOfBounds(shape) : undefined,
            reference: ability.ABILITY_REFERENCE[placement.iconId],
          };
        });
      const obstacles = vm.placements.flatMap((placement) => {
        if (!/^(?:armour(?:\\.second)?|def\\.\\d+|fakeCity\\..+|resist\\.\\d+|renown|infamy|reputation|sect|web)$/.test(placement.key)) return [];
        const shape = geometry.visibleBoundsOf(placement.iconId, placement);
        return shape ? [{ key: placement.key, bounds: shape }] : [];
      });
      const solver = ability.solveRightAbilityLayout(record.attackAbilities, { obstacles });
      return {
        record, abilities, warnings,
        adapterWarnings: warnings,
        issues: vm.layoutIssues ?? [],
        solver: solver.placements.map((placement) => ({
          iconId: placement.iconId, mode: placement.mode, box: placement.box,
        })),
        bottom: record.rewards,
        armour: record.armour,
        resistances: record.defence.resistances,
        layoutMode: record.layoutMode,
        overrides: record.overrides,
      };
    })()`);
  }

  async function capture(label, slug, options = {}) {
    const { geometryChecks = true } = options;
    await click('保存到列表');
    await sleep(300);
    const data = await readVm();
    assert(!data.missing, `${label}：素材加载失败 ${data.missing}`);
    const abilities = data.abilities;
    if (geometryChecks && abilities.length) {
      const scales = abilities.map((item) => item.box.width / item.reference.width);
      for (const scale of scales) assert(Math.abs(scale - scales[0]) <= 1e-6, `${label}：全组缩放比例不一致`);
      if (abilities.length === 1) {
        assert(Math.abs(abilities[0].center.y - 230.5) <= 0.5, `${label}：单图标偏离水平中轴`);
        assert(Math.abs(scales[0] - 1) <= 1e-9, `${label}：单图标不是原尺寸`);
      } else {
        assert(abilities[0].center.y >= 230.5 - 0.5 && abilities[0].center.y <= 280, `${label}：第一项偏离中线附近`);
        assert(abilities[1].center.y > abilities[0].center.y, `${label}：第 2 项不在下侧`);
        if (abilities.length > 2) assert(abilities[2].center.y < abilities[0].center.y, `${label}：第 3 项不在上侧`);
      }
      for (const item of abilities) {
        assert(item.gap != null && item.gap >= 2 && item.gap <= 4, `${label}：${item.iconId} 未贴安全圆`);
      }
    }
    const dataUrl = await cdp.evaluate('window.__ui.canvasData()');
    const file = `${slug}_461.png`;
    fs.writeFileSync(path.join(OUT, file), Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
    checks.push({ label, file, ...data });
    console.log('PASS', label, abilities.map((item) => item.iconId).join('+'));
    return data;
  }

  async function exportCut(label, slug) {
    await cdp.evaluate('window.__lastDownload = null');
    await click('导出 PNG (裁切 378)');
    await cdp.waitFor('window.__lastDownload !== null', { timeout: 12000 });
    const exported = await cdp.evaluate(`(() => ({
      name: window.__lastDownload.name,
      base64: window.__lastDownload.href.slice(window.__lastDownload.href.indexOf(',') + 1),
    }))()`);
    const buffer = Buffer.from(exported.base64, 'base64');
    assert(buffer.length > 1000, `${label}：导出文件为空`);
    assert(buffer.readUInt32BE(16) === 378 && buffer.readUInt32BE(20) === 378, `${label}：导出不是 378×378`);
    const file = `${slug}_实际导出378.png`;
    fs.writeFileSync(path.join(OUT, file), buffer);
    exports378.push({ label, file, download: exported.name, bytes: buffer.length });
    console.log('EXPORT', label, buffer.length);
  }

  // ---- 1. 真实控件恢复作者同状态 ----
  await click('+ 新建');
  await sleep(400);
  const created = await cdp.evaluate(`(() => {
    const project = JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}));
    return project.records.at(-1);
  })()`);
  assert(created?.id, '临时卡创建失败');
  await cdp.evaluate(`window.__tempId = ${JSON.stringify(created.id)}`);
  await setCheckbox('参考线', false);
  await setInput('护甲', 1);
  await setInput('名望', '');
  await setInput('声誉', '');
  await setSelect('派系', '');
  await setCheckbox('蜘蛛网', false);
  while (await cdp.evaluate('window.__ui.summonCount()') > 0) {
    await cdp.evaluate('window.__ui.removeLastSummon()');
    await sleep(120);
  }
  await setChips(RESIST_IDS, false);
  for (const id of ['resist.ice', 'resist.physical']) await setChip(id, true);
  await setChips(ATTACK_ABILITY_IDS, false);

  const sequence = ['ability.assassinate', 'ability.fast', 'ability.brutal'];
  const countScales = [];
  for (let count = 1; count <= 3; count += 1) {
    await setChip(sequence[count - 1], true);
    const data = await capture(`作者同状态｜${sequence[count - 1]}（第${count}项）`, `二期_作者同状态_${count}项`);
    assert(data.abilities.length === count, `第 ${count} 项能力数量错误`);
    const scales = data.abilities.map((item) => item.box.width / item.reference.width);
    countScales.push(Math.round(scales[0] * 1000) / 1000);
    if (count === 3) {
      assert(data.issues.length === 0, `作者同状态第 3 项仍有布局问题：${data.issues.map((issue) => issue.reason).join('；')}`);
      assert(data.warnings.length === 0, `作者同状态第 3 项出现告警：${data.warnings.join('；')}`);
      await exportCut('作者同状态三项能力', '二期_作者同状态_3项');
      await setCheckbox('参考线', true);
      await sleep(300);
      await cdp.screenshot(path.join(OUT, '整页_二期作者同状态_参考线.png'));
      await setCheckbox('参考线', false);
    }
  }
  assert(countScales[0] === 1, '单个能力未使用原尺寸');
  assert(countScales[1] >= countScales[2] - 1e-9, '两项整体尺度应不小于三项整体尺度');

  // ---- 2. 旧 overrides 的自动／手工边界（真实界面） ----
  const withOverride = {
    ...created,
    number: '902',
    name: '旧覆盖边界',
    attackAbilities: sequence,
    defence: { resistances: ['ice', 'physical'], abilities: [] },
    overrides: [{ key: 'attackAbility.0', x: 311, y: 237, width: 100, height: 103 }],
  };
  await cdp.evaluate(`window.__ui.applyJson(${JSON.stringify(withOverride)})`);
  await sleep(400);
  const auto = await capture('旧覆盖｜自动模式', '覆盖_自动');
  assert(auto.layoutMode !== 'manual', '自动模式标记错误');
  assert(auto.abilities.length === 3, '自动模式能力数量错误');
  assert(JSON.stringify(auto.solver[0].box) === JSON.stringify(auto.abilities[0].box),
    '自动模式仍在渲染 attackAbility.* 旧坐标');
  assert(auto.warnings.some((w) => w.includes('自动布局忽略')), '自动模式缺少忽略旧坐标的告警');

  await setCheckbox('允许手工布局导出（未标定组合）', true);
  const manual = await capture('旧覆盖｜手工模式', '覆盖_手工', { geometryChecks: false });
  assert(manual.layoutMode === 'manual', '手工模式标记错误');
  assert(JSON.stringify(manual.abilities[0].box) === JSON.stringify({ x: 311, y: 237, width: 100, height: 103 }),
    '手工模式未保留旧坐标');
  const manualReasons = manual.issues.map((issue) => issue.reason).join('；');
  assert(/第一项偏离水平中线/.test(manualReasons), `手工模式未报告第一项偏移：${manualReasons}`);
  assert(/重叠过多/.test(manualReasons), `手工模式未报告重叠问题：${manualReasons}`);
  assert(manual.warnings.some((w) => w.includes('手工布局')), '手工模式缺少风险告警');
  await setCheckbox('允许手工布局导出（未标定组合）', false);

  // ---- 3. 清理 ----
  await click('删除');
  await sleep(500);
  const finalCount = await cdp.evaluate('window.__ui.recordCount()');
  assert(finalCount === 5, `临时卡未清理：剩余 ${finalCount} 条记录`);
  clean = true;
  assert(consoleErrors.length === 0, `浏览器 console 错误：${consoleErrors.join('；')}`);
  assert(pageErrors.length === 0, `浏览器运行时错误 ${pageErrors.length} 条`);
  assert(httpErrors.length === 0, `浏览器 HTTP 错误：${JSON.stringify(httpErrors)}`);
} catch (error) {
  failure = error;
} finally {
  try { await cdp?.close(); } catch { /* 已断开 */ }
  if (page?.id) {
    try { await fetch(`${debugUrl}/json/close/${page.id}`); } catch { /* 浏览器随后整体关闭 */ }
  }
  stopTree(chrome);
  stopTree(vite);
  await sleep(700);
  fs.rmSync(PROFILE, { recursive: true, force: true });
}

const runtimeStopped = await closed(appUrl) && await closed(`${debugUrl}/json/version`);
const report = {
  clean,
  runtimeStopped,
  checks: checks.length,
  exports378,
  consoleErrors,
  pageErrors,
  httpErrors,
  failure: failure ? String(failure.stack ?? failure) : undefined,
  scope: '真实控件恢复作者同状态、逐步 461 画布、实际导出 378、自动/手工 overrides 边界',
  cases: checks.map((check) => ({
    label: check.label,
    abilities: check.abilities,
    warnings: check.warnings,
    issues: check.issues,
    solver: check.solver,
    layoutMode: check.layoutMode,
  })),
};
fs.writeFileSync(path.join(OUT, '浏览器验收.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, cases: undefined, checks: checks.length }, null, 2));
if (failure) throw failure;
assert(runtimeStopped, '临时开发服务或 Chrome 未完全停止');
console.log('UI right-ability final acceptance done');
