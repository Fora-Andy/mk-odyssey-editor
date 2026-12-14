/**
 * 2026-11-27 三区域返修：真实界面（Chrome headless + CDP）实操验收。
 *
 * 覆盖施工单 §7：
 *   1. 左侧依次 1/2/3 段：三物理、火+冰、火+冰+物理、火+冰火+冰；
 *   2. 右侧依次添加三项能力，确认第 1 项中、第 2 项下、第 3 项上；
 *   3. 加名望 + 两个召唤，确认上下排列且数字无遮挡；再加宗派/蛛网；
 *   4. 保存预览截图与实际导出 PNG；
 *   5. 删除临时测试记录；
 *   6. 未标定组合单张导出被阻止。
 *
 * 用法：先 npm run dev -- --port 5199 --strictPort，并启动 headless Chrome 9333。
 *   node scripts/archive/2026-11/ui-acceptance-2026-11-27.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'F:/dsh/MK/生成器/卡牌图片生成器/docs/00_冲压预览/2026-11-27_三区域返修/UI验收';
const DOWNLOADS = 'F:/dsh/MK/_analysis/card_generator/fix-2026-11-27/ui-downloads';
fs.mkdirSync(OUT, { recursive: true });
fs.rmSync(DOWNLOADS, { recursive: true, force: true });
fs.mkdirSync(DOWNLOADS, { recursive: true });

const log = (...args) => console.log(...args);

const page = await newPage('http://localhost:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Log.enable');
try {
  await cdp.send('Browser.setDownloadBehavior', {
    behavior: 'allow',
    downloadPath: DOWNLOADS,
    eventsEnabled: true,
  });
} catch (e) {
  log('Browser.setDownloadBehavior failed, try Page.setDownloadBehavior:', e.message);
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOADS });
}

await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
// 从干净的样本状态开始（清掉上一次 UI 验收可能留下的本地草稿）
await cdp.evaluate('localStorage.clear()');
await cdp.send('Page.reload', { ignoreCache: true });
await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
await new Promise((r) => setTimeout(r, 1200));

const HELPERS = `
window.__ui = {
  click(text) {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === text);
    if (!b) throw new Error('button not found: ' + text);
    b.click();
    return true;
  },
  chip(text) { return this.click(text); },
  setInput(el, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(value));
    el.dispatchEvent(new Event('input', { bubbles: true }));
    return true;
  },
  setSelect(el, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return true;
  },
  inputByLabel(text) {
    const label = [...document.querySelectorAll('label.field')].find((l) => l.querySelector('span')?.textContent.trim() === text);
    return label ? label.querySelector('input') : null;
  },
  setByLabel(text, value) {
    const el = this.inputByLabel(text);
    if (!el) throw new Error('input not found: ' + text);
    return this.setInput(el, value);
  },
  elementSelects() {
    return [...document.querySelectorAll('select')].filter((s) => [...s.options].some((o) => o.value === 'coldfire'));
  },
  setAttack(index, element, value) {
    const selects = this.elementSelects();
    const select = selects[index];
    if (!select) throw new Error('attack select not found: ' + index);
    this.setSelect(select, element);
    const row = select.closest('.row');
    const number = row.querySelector('input[type=number]');
    if (number) this.setInput(number, value);
    return true;
  },
  summonSelects() {
    return [...document.querySelectorAll('select')].filter((s) => s.value.includes(':') && [...s.options].some((o) => o.value === 'green:1'));
  },
  setSummon(index, value) {
    const select = this.summonSelects()[index];
    if (!select) throw new Error('summon select not found: ' + index);
    return this.setSelect(select, value);
  },
  setCheckbox(labelText, checked) {
    const label = [...document.querySelectorAll('label.check')].find((l) => l.textContent.trim() === labelText);
    if (!label) throw new Error('checkbox not found: ' + labelText);
    const input = label.querySelector('input');
    if (input.checked !== checked) input.click();
    return true;
  },
  message() { return document.querySelector('.message')?.textContent ?? ''; },
  warnings() { return [...document.querySelectorAll('.warnings li')].map((li) => li.textContent.trim()); },
  recordCount() { return document.querySelectorAll('.record-list li').length; },
  canvasData() { return document.querySelector('canvas.preview').toDataURL('image/png'); },
};
// 拦截 <a download>.click()，拿到界面实际导出的 PNG（headless 下载目录不可靠）
window.__lastDownload = null;
const __origAnchorClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  if (this.download) {
    window.__lastDownload = { name: this.download, href: this.href };
    return;
  }
  return __origAnchorClick.call(this);
};
window.__readLastDownload = () => {
  if (!window.__lastDownload) return null;
  const href = window.__lastDownload.href;
  return {
    name: window.__lastDownload.name,
    base64: href.startsWith('data:') ? href.slice(href.indexOf(',') + 1) : null,
  };
};
true;
`;
await cdp.evaluate(HELPERS);

async function settle(ms = 350) {
  await new Promise((r) => setTimeout(r, ms));
}

async function saveCanvas(name) {
  const dataUrl = await cdp.evaluate('window.__ui.canvasData()');
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(base64, 'base64'));
  log('canvas →', name);
}

async function shot(name) {
  await cdp.screenshot(path.join(OUT, `${name}.png`));
  log('screenshot →', name);
}

// -------------------------------------------------------------------------
// 0. 新建临时记录（无 overrides）
// -------------------------------------------------------------------------
await cdp.evaluate('window.__ui.click("+ 新建")');
await settle();
await cdp.evaluate('window.__ui.setByLabel("名称", "UI验收-三区域")');
await cdp.evaluate('window.__ui.setByLabel("编号", "UI1")');
await settle();
log('record count after create:', await cdp.evaluate('window.__ui.recordCount()'));

// 关掉参考线，得到干净卡面；最后再单独截辅助线图
await cdp.evaluate('window.__ui.setCheckbox("参考线", false)');
await settle();

// -------------------------------------------------------------------------
// 1. 左侧 1 → 2 → 3 段
// -------------------------------------------------------------------------
// 1 段：单物理
await cdp.evaluate('window.__ui.setAttack(0, "physical", 2)');
await settle();
await saveCanvas('UI_01_攻击1段_物理');

// 2 段：火 + 冰
await cdp.evaluate('window.__ui.click("+ 添加攻击")');
await settle();
await cdp.evaluate('window.__ui.setAttack(0, "fire", 2)');
await cdp.evaluate('window.__ui.setAttack(1, "ice", 2)');
await settle();
await saveCanvas('UI_02_攻击2段_火冰');

// 3 段：火 + 冰 + 物理
await cdp.evaluate('window.__ui.click("+ 添加攻击")');
await settle();
await cdp.evaluate('window.__ui.setAttack(0, "fire", 2)');
await cdp.evaluate('window.__ui.setAttack(1, "ice", 2)');
await cdp.evaluate('window.__ui.setAttack(2, "physical", 3)');
await settle();
await saveCanvas('UI_03_攻击3段_火冰物理');

// 3 段：火 + 冰火 + 冰
await cdp.evaluate('window.__ui.setAttack(0, "fire", 2)');
await cdp.evaluate('window.__ui.setAttack(1, "coldfire", 2)');
await cdp.evaluate('window.__ui.setAttack(2, "ice", 2)');
await settle();
await saveCanvas('UI_04_攻击3段_火冰火冰');

// 3 段：三物理
await cdp.evaluate('window.__ui.setAttack(0, "physical", 2)');
await cdp.evaluate('window.__ui.setAttack(1, "physical", 2)');
await cdp.evaluate('window.__ui.setAttack(2, "physical", 2)');
await settle();
await saveCanvas('UI_05_攻击3段_三物理');

// -------------------------------------------------------------------------
// 2. 右侧 1 / 2 / 3 项能力
// -------------------------------------------------------------------------
await cdp.evaluate('window.__ui.chip("迅捷")');
await settle();
await saveCanvas('UI_06_能力1项_迅捷');

await cdp.evaluate('window.__ui.chip("刺杀")');
await settle();
await saveCanvas('UI_07_能力2项_迅捷刺杀');

await cdp.evaluate('window.__ui.chip("残暴")');
await settle();
await saveCanvas('UI_08_能力3项_迅捷刺杀残暴');

// 换成 62 的三项组合，确认已登记组合也遵守新顺序
await cdp.evaluate('window.__ui.chip("迅捷")');
await cdp.evaluate('window.__ui.chip("刺杀")');
await cdp.evaluate('window.__ui.chip("残暴")');
await settle();
await cdp.evaluate('window.__ui.chip("煽动")');
await cdp.evaluate('window.__ui.chip("残暴")');
await cdp.evaluate('window.__ui.chip("笨重")');
await settle();
await saveCanvas('UI_09_能力3项_煽动残暴笨重');

// -------------------------------------------------------------------------
// 3. 底部：名望 + 双召唤 + 宗派 + 蛛网（先记录“明确警告”）
// -------------------------------------------------------------------------
await cdp.evaluate('window.__ui.setByLabel("名望", 2)');
await settle();
await cdp.evaluate('window.__ui.click("+ 添加召唤")');
await settle();
await cdp.evaluate('window.__ui.click("+ 添加召唤")');
await settle();
await cdp.evaluate('window.__ui.setSummon(0, "green:0")');
await cdp.evaluate('window.__ui.setSummon(1, "green:1")');
await settle();
// 派系 + 蛛网
await cdp.evaluate(`(() => {
  const sect = [...document.querySelectorAll('select')].find((s) => [...s.options].some((o) => o.value === 'sect.element'));
  window.__ui.setSelect(sect, 'sect.element');
})()`);
await cdp.evaluate('window.__ui.setCheckbox("蜘蛛网", true)');
await settle();
await saveCanvas('UI_10_底部双召唤名望宗派蛛网');
await shot('UI_10_整页截图');

// 三项能力 + 宗派/蛛网：无法同时满足贴圆与避障 → 必须明确警告并阻止单张导出
await cdp.evaluate('window.__ui.click("导出 PNG (裁切 378)")');
await settle(1200);
const conflictMessage = await cdp.evaluate('window.__ui.message()');
log('3 能力 + 宗派/蛛网导出提示:', conflictMessage);
if (!conflictMessage.includes('跨区重叠')) throw new Error('未出现跨区重叠警告');
await shot('UI_11_三项能力加宗派蛛网_明确警告');

// 移除下面两项能力（第 2、3 项），只留中槽 1 项能力，避开宗派/蛛网
await cdp.evaluate('window.__ui.chip("残暴")');
await cdp.evaluate('window.__ui.chip("笨重")');
await settle(600);
await saveCanvas('UI_12_单能力_底部避障后');

// -------------------------------------------------------------------------
// 4. 保存记录 + 导出 PNG
// -------------------------------------------------------------------------
await cdp.evaluate('window.__ui.click("保存到列表")');
await settle();
const saveMessage = await cdp.evaluate('window.__ui.message()');
log('save message:', saveMessage);

await cdp.evaluate('window.__ui.click("导出 PNG (裁切 378)")');
await settle(2000);
const exportMessage = await cdp.evaluate('window.__ui.message()');
const exported = await cdp.evaluate('window.__readLastDownload()');
log('export message:', exportMessage, 'download:', exported?.name);
if (!exported?.base64) throw new Error('裁切 PNG 未导出');
fs.writeFileSync(
  path.join(OUT, 'UI_13_实际导出_裁切378.png'),
  Buffer.from(exported.base64, 'base64'),
);
log('exported png bytes:', fs.statSync(path.join(OUT, 'UI_13_实际导出_裁切378.png')).size);

// -------------------------------------------------------------------------
// 5. 未标定组合：再加三项能力（共 4 项）→ 单张导出被阻止
// -------------------------------------------------------------------------
await cdp.evaluate('window.__lastDownload = null');
await cdp.evaluate('window.__ui.chip("刺杀")');
await cdp.evaluate('window.__ui.chip("残暴")');
await cdp.evaluate('window.__ui.chip("笨重")');
await settle();
await saveCanvas('UI_14_未标定_4项能力');
await cdp.evaluate('window.__ui.click("导出 PNG (裁切 378)")');
await settle(1200);
const blockedMessage = await cdp.evaluate('window.__ui.message()');
const blockedDownload = await cdp.evaluate('window.__readLastDownload()');
log('blocked message:', blockedMessage, 'download:', blockedDownload);
if (blockedDownload) throw new Error('未标定组合仍然导出了 PNG');
if (!blockedMessage.includes('未标定布局')) throw new Error('未出现未标定布局提示');
await shot('UI_15_未标定组合_阻止导出');

// 移除三项，恢复可导出
await cdp.evaluate('window.__ui.chip("刺杀")');
await cdp.evaluate('window.__ui.chip("残暴")');
await cdp.evaluate('window.__ui.chip("笨重")');
await settle(600);
await cdp.evaluate('window.__ui.click("导出 PNG (裁切 378)")');
await settle(2000);
const restoredDownload = await cdp.evaluate('window.__readLastDownload()');
log('downloads after restored export:', restoredDownload?.name);
if (!restoredDownload?.base64) throw new Error('移除未标定项后仍无法导出');

// 参考线诊断截图
await cdp.evaluate('window.__ui.setCheckbox("参考线", true)');
await settle();
await shot('UI_16_整页_参考线');
await cdp.evaluate('window.__ui.setCheckbox("参考线", false)');
await settle();

// -------------------------------------------------------------------------
// 6. 删除临时记录
// -------------------------------------------------------------------------
await cdp.evaluate('window.__ui.click("删除")');
await settle(600);
const finalCount = await cdp.evaluate('window.__ui.recordCount()');
log('record count after delete:', finalCount);
if (finalCount !== 5) throw new Error(`临时记录未删除干净：${finalCount}`);

await shot('UI_17_删除后');
log('UI acceptance done');
await cdp.close();
