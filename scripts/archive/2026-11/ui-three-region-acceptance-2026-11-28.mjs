/**
 * 2026-11-28 三区域对照返修：真实编辑器一站式验收。
 *
 * 自动启动并关闭独立 Vite 与 headless Chrome；通过真实控件完成：
 * - 三物理 × 左防 0…3 × 召唤 0…2，以及混合攻击 × 左防 0…3；
 * - 正／负声誉 × 派系／蛛网 × 双召唤；
 * - 1／2／3 项攻击能力、作者 59 同类及防御／奖励跨区组合；
 * - 关键组合通过界面实际导出 378 PNG；
 * - 保存真实 461 画布、整页截图、几何与运行时报告，删除临时卡。
 *
 * 用法：node scripts/archive/2026-11/ui-three-region-acceptance-2026-11-28.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import net from 'node:net';
import { CDP } from '../../cdp.mjs';

const PROJECT = path.resolve('.');
const OUT = path.join(PROJECT, 'docs/00_冲压预览/2026-11-28_三区域对照返修/UI验收');
// Chrome 配置不能放在 Vite 项目监听目录内，否则大量锁文件会中断开发服务。
const PROFILE = 'F:/dsh/MK/_analysis/card_generator/ui-three-region-chrome-profile';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
const STORAGE_KEY = 'mk-odyssey-card-generator/project-v1';
const ATTACK_ABILITY_IDS = [
  'ability.fast', 'ability.assassinate', 'ability.brutal', 'ability.timid',
  'ability.steal', 'ability.evolve', 'ability.heavy',
  'ability.vampire', 'ability.paralyse', 'ability.incite',
  'ability.poison', 'def.barrier',
];
const LEFT_DEFENCE_IDS = ['def.greed', 'def.selfDestruct', 'def.nightChild'];
const RESIST_IDS = ['resist.ice', 'resist.fire', 'resist.physical'];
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
  // 独立临时 Chrome 配置即是干净冷启动；无需再刷新打断 Vite 首次依赖优化。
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
    elementSelects() {
      return [...document.querySelectorAll('select')].filter((item) => [...item.options].some((option) => option.value === 'coldfire'));
    },
    setAttack(index, element, value) {
      const select = this.elementSelects()[index];
      if (!select) throw new Error('attack not found: ' + index);
      this.setSelect(select, element);
      this.setInput(select.closest('.row').querySelector('input[type=number]'), value);
    },
    removeAttack(index) {
      const select = this.elementSelects()[index];
      if (!select) throw new Error('attack not found: ' + index);
      const button = [...select.closest('.row').querySelectorAll('button')].find((item) => item.textContent.trim() === '移除');
      button.click();
    },
    summonSelects() {
      return [...document.querySelectorAll('select')].filter((item) => [...item.options].some((option) => option.value === 'green:1'));
    },
    setSummon(index, value) {
      const select = this.summonSelects()[index];
      if (!select) throw new Error('summon not found: ' + index);
      this.setSelect(select, value);
    },
    removeLastSummon() {
      const select = this.summonSelects().at(-1);
      if (!select) return false;
      const button = [...select.closest('.row').querySelectorAll('button')].find((item) => item.textContent.trim() === '移除');
      button.click();
      return true;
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

  async function click(text) { await cdp.evaluate(`window.__ui.click(${JSON.stringify(text)})`); await sleep(100); }
  async function setInput(label, value) {
    await cdp.evaluate(`window.__ui.setByLabel(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
    await sleep(100);
  }
  async function setSelect(label, value) {
    await cdp.evaluate(`window.__ui.selectByLabel(${JSON.stringify(label)}, ${JSON.stringify(value)})`);
    await sleep(100);
  }
  async function setChip(id, selected) {
    await cdp.evaluate(`window.__ui.setChip(${JSON.stringify(id)}, ${selected})`);
    await sleep(100);
  }
  async function setChips(ids, selected) { for (const id of ids) await setChip(id, selected); }
  async function setCheckbox(label, checked) {
    await cdp.evaluate(`window.__ui.setCheckbox(${JSON.stringify(label)}, ${checked})`);
    await sleep(100);
  }
  async function setAttack(index, element, value) {
    await cdp.evaluate(`window.__ui.setAttack(${index}, ${JSON.stringify(element)}, ${value})`);
    await sleep(120);
  }
  async function setSummons(count) {
    let current = await cdp.evaluate('window.__ui.summonSelects().length');
    while (current > count) {
      await cdp.evaluate('window.__ui.removeLastSummon()');
      await sleep(100);
      current -= 1;
    }
    while (current < count) {
      await click('+ 添加召唤');
      current += 1;
    }
    if (count > 0) await cdp.evaluate('window.__ui.setSummon(0, "green:0")');
    if (count > 1) await cdp.evaluate('window.__ui.setSummon(1, "blue:1")');
    await sleep(180);
  }

  await click('+ 新建');
  const created = await cdp.evaluate(`(() => {
    const project = JSON.parse(localStorage.getItem(${JSON.stringify(STORAGE_KEY)}));
    return project.records.at(-1);
  })()`);
  assert(created?.id, '临时卡创建失败');
  await cdp.evaluate(`window.__tempId = ${JSON.stringify(created.id)}`);
  const base = {
    ...created,
    number: 'UI3', name: '三区域真实界面验收', templateId: 'enemy-v1',
    armour: { value: 4, variant: 'none' },
    attacks: [0, 1, 2].map(() => ({ element: 'physical', value: 2, abilities: [] })),
    attackAbilities: [], defence: { resistances: [], abilities: [] },
    rewards: { renown: 2 }, summons: [],
    art: { assetId: 'enemy/base/01_ghost.png' }, overrides: undefined,
  };
  await cdp.evaluate(`window.__ui.applyJson(${JSON.stringify(base)})`);
  await sleep(400);
  await setCheckbox('参考线', false);

  async function readLayout() {
    return cdp.evaluate(`(async () => {
      const [{ buildEnemyViewModel }, geometry, ability, bottom] = await Promise.all([
        import('/src/types/enemy/adapter.ts'), import('/src/core/geometry.ts'),
        import('/src/types/enemy/ability-geometry.ts'), import('/src/types/enemy/bottom-profiles.ts'),
      ]);
      const record = window.__ui.tempRecord();
      if (!record) throw new Error('临时卡未保存到 localStorage');
      const { vm } = buildEnemyViewModel(record);
      const inspected = vm.placements.filter((placement) =>
        /^(attack\\.\\d+|attackAbility\\.|def\\.|fakeCity\\.|resist\\.|reputation|sect|web)/.test(placement.key));
      const outside = inspected.filter((placement) => {
        const shape = geometry.visibleBoundsOf(placement.iconId, placement);
        return shape && !geometry.isInsideSafeCircle(shape);
      }).map((placement) => placement.key);
      const placements = inspected.map((placement) => {
        const shape = geometry.visibleBoundsOf(placement.iconId, placement);
        return {
          key: placement.key, iconId: placement.iconId, x: placement.x, y: placement.y,
          width: placement.width, height: placement.height, z: placement.z,
          center: shape?.center, rect: shape?.rect,
          reference: ability.ABILITY_REFERENCE[placement.iconId],
        };
      });
      const reputation = vm.placements.find((placement) => placement.key === 'reputation');
      const companion = vm.placements.find((placement) => placement.key === 'sect' || placement.key === 'web');
      let companionAnchor;
      if (reputation && companion) {
        const shape = geometry.visibleBoundsOf(companion.iconId, companion);
        companionAnchor = {
          center: shape?.center,
          anchor: Number(reputation.value) > 0
            ? bottom.REPUTATION_COMPANION_ANCHORS.positive : bottom.REPUTATION_COMPANION_ANCHORS.negative,
          reputationZ: reputation.z, companionZ: companion.z,
        };
      }
      return {
        issues: vm.layoutIssues ?? [], outside, placements, companionAnchor,
        attacks: record.attacks.map((attack) => attack.element),
        summons: record.summons.length,
        leftDefence: record.defence.abilities.filter((id) => ${JSON.stringify(LEFT_DEFENCE_IDS)}.includes(id)).length,
        attackAbilities: record.attackAbilities,
        warnings: window.__ui.warnings(), missing: window.__ui.missing(),
      };
    })()`);
  }

  async function capture(label, slug) {
    await click('保存到列表');
    await sleep(260);
    const layout = await readLayout();
    assert(layout.issues.length === 0, `${label}：${layout.issues.map((issue) => issue.reason).join('；')}`);
    assert(layout.outside.length === 0, `${label}：图标越出安全圆 ${layout.outside.join(',')}`);
    if (layout.missing) {
      const probe = await cdp.evaluate(`(async () => {
        const response = await fetch('/assets/enemy/base/01_ghost.png');
        return {
          href: location.href, status: response.status, type: response.headers.get('content-type'),
          bytes: (await response.arrayBuffer()).byteLength,
          resources: performance.getEntriesByType('resource').filter((item) => item.name.includes('/assets/')).slice(0, 8)
            .map((item) => ({ name: item.name, duration: item.duration, transferSize: item.transferSize })),
        };
      })()`);
      throw new Error(`${label}：素材加载失败 ${JSON.stringify(probe)}；${layout.missing.slice(0, 240)}`);
    }
    const dataUrl = await cdp.evaluate('window.__ui.canvasData()');
    const file = `${slug}_461.png`;
    fs.writeFileSync(path.join(OUT, file), Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64'));
    checks.push({ label, file, ...layout });
    console.log('PASS', label);
    return layout;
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

  // 1. 左防不得推动攻击列；召唤变化只允许真实底部障碍触发整组避让。
  for (const summons of [0, 1, 2]) {
    await setSummons(summons);
    let baseline;
    for (let left = 0; left <= 3; left += 1) {
      await setChips(LEFT_DEFENCE_IDS, false);
      for (const id of LEFT_DEFENCE_IDS.slice(0, left)) await setChip(id, true);
      const layout = await capture(`三物理｜召唤${summons}｜左防${left}`, `LEFT_召唤${summons}_左防${left}`);
      assert(layout.summons === summons && layout.leftDefence === left, `左防／召唤控件状态不符：${summons}/${left}`);
      const signature = JSON.stringify(layout.placements.filter((p) => /^attack\.\d+$/.test(p.key))
        .map((p) => [p.x, p.y, p.width, p.height].map(round)));
      if (!baseline) baseline = signature;
      assert(signature === baseline, `三物理｜召唤${summons}｜左防${left} 推动了攻击列`);
      if (summons === 0 && left === 3) {
        await cdp.screenshot(path.join(OUT, '整页_三物理_无召唤_左防3.png'));
      }
    }
  }

  await setSummons(0);
  await setAttack(0, 'physical', 2);
  await setAttack(1, 'fire', 1);
  await setAttack(2, 'physical', 3);
  let mixedBaseline;
  for (let left = 0; left <= 3; left += 1) {
    await setChips(LEFT_DEFENCE_IDS, false);
    for (const id of LEFT_DEFENCE_IDS.slice(0, left)) await setChip(id, true);
    const layout = await capture(`混合攻击｜无召唤｜左防${left}`, `MIXED_无召唤_左防${left}`);
    const signature = JSON.stringify(layout.placements.filter((p) => /^attack\.\d+$/.test(p.key))
      .map((p) => [p.x, p.y, p.width, p.height].map(round)));
    if (!mixedBaseline) mixedBaseline = signature;
    assert(signature === mixedBaseline, `混合攻击｜左防${left} 推动了攻击列`);
  }

  // 2. 正负声誉与派系／蛛网：夹角、层级、双召唤及真实导出。
  await setChips(LEFT_DEFENCE_IDS, false);
  await setSummons(2);
  for (const reputation of [1, -1]) {
    for (const companion of ['sect', 'web']) {
      await setInput('声誉', reputation);
      await setCheckbox('蜘蛛网', false);
      await setSelect('派系', '');
      if (companion === 'sect') await setSelect('派系', 'sect.element');
      else await setCheckbox('蜘蛛网', true);
      const slug = `REWARD_声誉${reputation}_${companion === 'sect' ? '派系' : '蛛网'}`;
      const layout = await capture(`声誉${reputation}｜${companion}｜双召唤`, slug);
      const metric = layout.companionAnchor;
      assert(metric, `声誉${reputation}/${companion} 缺少伴生图标`);
      assert(metric.reputationZ > metric.companionZ, `声誉${reputation}/${companion} 层级错误`);
      assert(metric.center.x <= 290, `声誉${reputation}/${companion} 被放到拇指上`);
      assert(Math.abs(metric.center.x - metric.anchor.x) <= 4 && Math.abs(metric.center.y - metric.anchor.y) <= 4,
        `声誉${reputation}/${companion} 未落在手腕夹角`);
      if ((reputation === 1 && companion === 'sect') || (reputation === -1 && companion === 'web')) {
        await exportCut(`声誉${reputation}/${companion}`, slug);
      }
    }
  }

  // 3. 清空奖励，依次点击 1／2／3 项能力；数量本身不得缩小。
  await setInput('声誉', '');
  await setCheckbox('蜘蛛网', false);
  await setSelect('派系', '');
  await setSummons(0);
  await setChips(ATTACK_ABILITY_IDS, false);
  async function checkAbilitySequence(reputation, slug) {
    await setInput('声誉', reputation);
    await setCheckbox('蜘蛛网', false);
    await setSelect('派系', '');
    await setChips(ATTACK_ABILITY_IDS, false);
    const sequence = ['ability.fast', 'ability.assassinate', 'ability.brutal'];
    let previous = [];
    for (let count = 1; count <= 3; count += 1) {
      await setChip(sequence[count - 1], true);
      const layout = await capture(`声誉${reputation || '无'}｜攻击能力${count}项`, `${slug}_${count}项`);
      const abilities = layout.placements.filter((p) => p.key.startsWith('attackAbility.'));
      assert(abilities.length === count, `声誉${reputation}：攻击能力${count}项数量错误`);
      const signature = abilities.map((p) => [p.iconId, p.x, p.y, p.width, p.height].map(
        (value) => typeof value === 'number' ? round(value) : value,
      ));
      assert(JSON.stringify(signature.slice(0, -1)) === JSON.stringify(previous),
        `声誉${reputation}：新增第${count}项改变了已有图标的位置或尺寸`);
      previous = signature;
      const middle = abilities.find((p) => p.key === 'attackAbility.0');
      assert(Math.abs(middle.center.y - 230.5) <= 0.5, `声誉${reputation}：攻击能力${count}项中槽偏轴`);
      if (count > 1) assert(abilities[1].center.y > middle.center.y, '第二项未放在下槽');
      if (count > 2) assert(abilities[2].center.y < middle.center.y, '第三项未放在上槽');
      for (const item of abilities) {
        assert(item.reference && item.width >= item.reference.width * 0.7 - 0.01 &&
          item.width <= item.reference.width + 0.01, `${item.iconId} 超出允许缩放范围`);
      }
      if (count === 3) await exportCut(`声誉${reputation || '无'}｜三项攻击能力`, `${slug}_3项`);
    }
  }

  // 无奖励与作者实际负声誉状态都必须逐项锁定前槽，不能只测无奖励。
  await checkAbilitySequence('', 'ABILITY_无声誉');
  await checkAbilitySequence(-1, 'ABILITY_负声誉_迅捷刺杀残暴');

  // 4. 作者 59 同类：火焰／寒冰双攻击 + 偷窃／进化／刺杀。
  await setChips(ATTACK_ABILITY_IDS, false);
  await cdp.evaluate('window.__ui.removeAttack(2)');
  await sleep(150);
  await setAttack(0, 'fire', 2);
  await setAttack(1, 'ice', 2);
  for (const id of ['ability.steal', 'ability.evolve', 'ability.assassinate']) await setChip(id, true);
  const author59 = await capture('作者59同类｜偷窃进化刺杀', 'AUTHOR59_偷窃进化刺杀');
  assert(author59.placements.filter((p) => p.key.startsWith('attackAbility.'))
    .every((p) => Math.abs(p.width - p.reference.width) < 0.01), '作者59同类能力被缩小');
  await exportCut('作者59同类', 'AUTHOR59_偷窃进化刺杀');

  // 5. 三能力同时接触顶部防御与底部奖励，校验跨区避障。
  await setChips(ATTACK_ABILITY_IDS, false);
  await setChips(RESIST_IDS, false);
  await setInput('名望', 1);
  await setInput('声誉', 1);
  await setSelect('派系', 'sect.element');
  await setChips(RESIST_IDS.slice(0, 2), true);
  await setInput('守卫', 2);
  for (const id of ['ability.fast', 'ability.assassinate', 'ability.brutal']) await setChip(id, true);
  await capture('三能力＋三右防＋正声誉派系', 'CROSS_三能力三右防正声誉派系');
  await exportCut('跨区组合', 'CROSS_三能力三右防正声誉派系');
  await setCheckbox('参考线', true);
  await sleep(250);
  await cdp.screenshot(path.join(OUT, '整页_跨区组合_参考线.png'));
  await setCheckbox('参考线', false);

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
  clean, runtimeStopped, checks: checks.length, exports378,
  consoleErrors, pageErrors, httpErrors,
  failure: failure ? String(failure.stack ?? failure) : undefined,
  scope: '真实控件操作；左防/召唤组合、声誉夹角、能力尺寸与中轴、跨区组合、实际378导出',
};
fs.writeFileSync(path.join(OUT, '浏览器验收.json'), JSON.stringify(report, null, 2));
console.log(JSON.stringify({ ...report, checks: checks.length }, null, 2));
if (failure) throw failure;
assert(runtimeStopped, '临时开发服务或 Chrome 未完全停止');
console.log('UI three-region acceptance done');
