/**
 * 2026-11-27 续修：真实界面（Chrome headless + CDP）快速验收。
 *
 * - 新建无覆盖临时记录；
 * - 左侧设置 物理2+火焰1+寒冰4（当前失败组合之一），右侧 迅捷/残暴/笨重；
 * - 保存 461 预览、整页截图、界面实际导出的 378 PNG；
 * - 删除临时记录，恢复 5 条样本。
 *
 * 用法：先 npm run dev -- --port 5199 --strictPort，并启动 headless Chrome 9333。
 *   node scripts/archive/2026-11/ui-axis-acceptance-2026-11-27.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'F:/dsh/MK/生成器/卡牌图片生成器/docs/00_冲压预览/2026-11-27_混合攻击与中轴续修/UI验收';
fs.mkdirSync(OUT, { recursive: true });
const log = (...args) => console.log(...args);

const page = await newPage('http://localhost:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');

await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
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
  setInput(el, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set;
    setter.call(el, String(value));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  },
  setSelect(el, value) {
    const setter = Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set;
    setter.call(el, value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
  },
  inputByLabel(text) {
    const label = [...document.querySelectorAll('label.field')].find((l) => l.querySelector('span')?.textContent.trim() === text);
    return label ? label.querySelector('input') : null;
  },
  setByLabel(text, value) {
    const el = this.inputByLabel(text);
    if (!el) throw new Error('input not found: ' + text);
    this.setInput(el, value);
  },
  elementSelects() {
    return [...document.querySelectorAll('select')].filter((s) => [...s.options].some((o) => o.value === 'coldfire'));
  },
  setAttack(index, element, value) {
    const select = this.elementSelects()[index];
    if (!select) throw new Error('attack select not found: ' + index);
    this.setSelect(select, element);
    const number = select.closest('.row').querySelector('input[type=number]');
    if (number) this.setInput(number, value);
  },
  setCheckbox(labelText, checked) {
    const label = [...document.querySelectorAll('label.check')].find((l) => l.textContent.trim() === labelText);
    const input = label.querySelector('input');
    if (input.checked !== checked) input.click();
  },
  canvasData() { return document.querySelector('canvas.preview').toDataURL('image/png'); },
  recordCount() { return document.querySelectorAll('.record-list li').length; },
  message() { return document.querySelector('.message')?.textContent ?? ''; },
};
window.__lastDownload = null;
const __origAnchorClick = HTMLAnchorElement.prototype.click;
HTMLAnchorElement.prototype.click = function () {
  if (this.download) { window.__lastDownload = { name: this.download, href: this.href }; return; }
  return __origAnchorClick.call(this);
};
window.__readLastDownload = () => window.__lastDownload
  ? { name: window.__lastDownload.name, base64: window.__lastDownload.href.slice(window.__lastDownload.href.indexOf(',') + 1) }
  : null;
true;
`;
await cdp.evaluate(HELPERS);
const settle = (ms = 350) => new Promise((r) => setTimeout(r, ms));

async function saveCanvas(name) {
  const dataUrl = await cdp.evaluate('window.__ui.canvasData()');
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(dataUrl.split(',')[1], 'base64'));
  log('canvas →', name);
}

// 新建临时记录
await cdp.evaluate('window.__ui.click("+ 新建")');
await settle();
await cdp.evaluate('window.__ui.setByLabel("名称", "UI验收-混合攻击与中轴")');
await cdp.evaluate('window.__ui.setByLabel("编号", "UX1")');
await settle();
await cdp.evaluate('window.__ui.setCheckbox("参考线", false)');
await settle();

// 左侧：物理2 + 火焰1 + 寒冰4
await cdp.evaluate('window.__ui.setAttack(0, "physical", 2)');
await cdp.evaluate('window.__ui.click("+ 添加攻击")');
await settle();
await cdp.evaluate('window.__ui.click("+ 添加攻击")');
await settle();
await cdp.evaluate('window.__ui.setAttack(0, "physical", 2)');
await cdp.evaluate('window.__ui.setAttack(1, "fire", 1)');
await cdp.evaluate('window.__ui.setAttack(2, "ice", 4)');
await settle(600);
await saveCanvas('UI_01_混合攻击_物理火焰寒冰');

// 右侧：迅捷 / 残暴 / 笨重
await cdp.evaluate('window.__ui.click("迅捷")');
await cdp.evaluate('window.__ui.click("残暴")');
await cdp.evaluate('window.__ui.click("笨重")');
await settle(600);
await saveCanvas('UI_02_混合攻击_三能力');

// 参考线（裁切圆/出血圆）截图
await cdp.evaluate('window.__ui.setCheckbox("参考线", true)');
await settle(400);
await cdp.screenshot(path.join(OUT, 'UI_03_整页_参考线.png'));
log('screenshot → UI_03_整页_参考线');
await cdp.evaluate('window.__ui.setCheckbox("参考线", false)');
await settle(400);

// 保存 + 实际导出 378
await cdp.evaluate('window.__ui.click("保存到列表")');
await settle();
await cdp.evaluate('window.__ui.click("导出 PNG (裁切 378)")');
await settle(2000);
const exported = await cdp.evaluate('window.__readLastDownload()');
log('export:', exported?.name, await cdp.evaluate('window.__ui.message()'));
if (!exported?.base64) throw new Error('界面未导出 PNG');
fs.writeFileSync(path.join(OUT, 'UI_04_实际导出_裁切378.png'), Buffer.from(exported.base64, 'base64'));

// 删除临时记录
await cdp.evaluate('window.__ui.click("删除")');
await settle(600);
const count = await cdp.evaluate('window.__ui.recordCount()');
log('record count after delete:', count);
if (count !== 5) throw new Error(`临时记录未删除干净：${count}`);
await cdp.screenshot(path.join(OUT, 'UI_05_删除后.png'));
log('UI axis acceptance done');
await cdp.close();
