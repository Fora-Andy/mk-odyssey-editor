/** 真实浏览器：双段顺序切换、三段混合、参考线、实际导出与清理。 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'F:/dsh/MK/生成器/卡牌图片生成器/docs/00_冲压预览/2026-11-27_双段共线与圆界返修/UI验收';
fs.mkdirSync(OUT, { recursive: true });
const page = await newPage('http://localhost:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
const consoleErrors = [];
const pageErrors = [];
const httpErrors = [];
const checks = [];
cdp.on('Runtime.consoleAPICalled', (event) => {
  if (event.type === 'error') consoleErrors.push(event.args.map((arg) => arg.value ?? arg.description).join(' '));
});
cdp.on('Runtime.exceptionThrown', (event) => pageErrors.push(event.exceptionDetails));
cdp.on('Network.responseReceived', (event) => {
  if (event.response.status >= 400) httpErrors.push({ status: event.response.status, url: event.response.url });
});
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Network.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 1100, deviceScaleFactor: 1, mobile: false });
await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
await cdp.evaluate('localStorage.clear()');
await cdp.send('Page.reload', { ignoreCache: true });
await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 20000 });
await new Promise((resolve) => setTimeout(resolve, 1200));

await cdp.evaluate(`
window.__ui = {
  click(text) {
    const button = [...document.querySelectorAll('button')].find((x) => x.textContent.trim() === text);
    if (!button) throw new Error('button not found: ' + text);
    button.click();
  },
  setInput(el, value) {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, 'value').set.call(el, String(value));
    el.dispatchEvent(new Event('input', { bubbles: true }));
  },
  setSelect(el, value) {
    Object.getOwnPropertyDescriptor(window.HTMLSelectElement.prototype, 'value').set.call(el, value);
    el.dispatchEvent(new Event('change', { bubbles: true }));
  },
  inputByLabel(text) {
    const label = [...document.querySelectorAll('label.field')].find((l) => l.querySelector('span')?.textContent.trim() === text);
    return label?.querySelector('input');
  },
  setByLabel(text, value) {
    const input = this.inputByLabel(text);
    if (!input) throw new Error('input not found: ' + text);
    this.setInput(input, value);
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
  removeAttack(index) {
    const select = this.elementSelects()[index];
    if (!select) throw new Error('attack remove select not found: ' + index);
    const button = [...select.closest('.row').querySelectorAll('button')].find((b) => b.textContent.trim() === '移除');
    if (!button) throw new Error('attack remove button not found: ' + index);
    button.click();
  },
  setCheckbox(text, checked) {
    const label = [...document.querySelectorAll('label.check')].find((l) => l.textContent.trim() === text);
    const input = label?.querySelector('input');
    if (!input) throw new Error('checkbox not found: ' + text);
    if (input.checked !== checked) input.click();
  },
  canvasData() { return document.querySelector('canvas.preview').toDataURL('image/png'); },
  recordCount() { return document.querySelectorAll('.record-list li').length; },
  message() { return document.querySelector('.message')?.textContent ?? ''; },
  warnings() { return [...document.querySelectorAll('.warnings li')].map((li) => li.textContent.trim()); },
  attackCount() { return this.elementSelects().length; },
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
window.__readLastDownload = () => window.__lastDownload ? {
  name: window.__lastDownload.name,
  base64: window.__lastDownload.href.startsWith('data:') ? window.__lastDownload.href.slice(window.__lastDownload.href.indexOf(',') + 1) : null,
} : null;
true;
`);
const settle = (ms = 400) => new Promise((resolve) => setTimeout(resolve, ms));
async function canvas(name) {
  const data = await cdp.evaluate('window.__ui.canvasData()');
  fs.writeFileSync(path.join(OUT, `${name}.png`), Buffer.from(data.slice(data.indexOf(',') + 1), 'base64'));
}
async function screenshot(name) {
  await cdp.screenshot(path.join(OUT, `${name}.png`));
}
async function check(label) {
  await settle();
  const warnings = await cdp.evaluate('window.__ui.warnings()');
  const message = await cdp.evaluate('window.__ui.message()');
  checks.push({ label, warnings, message });
  if (warnings.some((warning) => /攻击.*(无法|越界|未标定)|安全圆|解叠/.test(warning))) {
    throw new Error(`${label}: ${warnings.join('；')}`);
  }
}

let clean = false;
try {
  await cdp.evaluate('window.__ui.click("+ 新建")');
  await settle();
  await cdp.evaluate('window.__ui.setByLabel("名称", "UI验收-双段共线圆界")');
  await cdp.evaluate('window.__ui.setByLabel("编号", "UXA")');
  await cdp.evaluate('window.__ui.setCheckbox("参考线", true)');
  await cdp.evaluate('window.__ui.click("+ 添加攻击")');
  await settle(150);
  await cdp.evaluate('window.__ui.click("+ 添加攻击")');
  await settle();

  const triples = [
    ['physical', 'fire', 'ice'],
    ['fire', 'coldfire', 'ice'],
    ['fire', 'ice', 'physical'],
    ['physical', 'physical', 'physical'],
  ];
  for (let i = 0; i < triples.length; i += 1) {
    const elements = triples[i];
    for (let j = 0; j < 3; j += 1) {
      await cdp.evaluate(`window.__ui.setAttack(${j}, ${JSON.stringify(elements[j])}, ${[2, 1, 4][j]})`);
    }
    await check(`三段_${elements.join('+')}`);
    await canvas(`UI_T${i + 1}_${elements.join('+')}_参考线`);
  }

  await cdp.evaluate('window.__ui.removeAttack(2)');
  await settle();
  if (await cdp.evaluate('window.__ui.attackCount()') !== 2) throw new Error('移除第三段失败');

  const doubles = [
    ['fire', 'ice'], ['ice', 'fire'],
    ['physical', 'fire'], ['fire', 'physical'],
    ['physical', 'ice'], ['ice', 'physical'],
    ['coldfire', 'ice'], ['ice', 'ice'],
  ];
  for (let i = 0; i < doubles.length; i += 1) {
    const elements = doubles[i];
    await cdp.evaluate(`window.__ui.setAttack(0, ${JSON.stringify(elements[0])}, 2)`);
    await cdp.evaluate(`window.__ui.setAttack(1, ${JSON.stringify(elements[1])}, 1)`);
    await check(`双段_${elements.join('+')}`);
    await canvas(`UI_D${i + 1}_${elements.join('+')}_参考线`);
    if (elements.join('+') === 'ice+ice') await screenshot('UI_双冰_整页与参考线');
  }

  await cdp.evaluate('window.__ui.setCheckbox("参考线", false)');
  await settle();
  await canvas('UI_双冰_正式预览461');
  await cdp.evaluate('window.__ui.click("保存到列表")');
  await settle();
  await cdp.evaluate('window.__ui.click("导出 PNG (裁切 378)")');
  await settle(1800);
  const exported = await cdp.evaluate('window.__readLastDownload()');
  const exportMessage = await cdp.evaluate('window.__ui.message()');
  if (!exported?.base64) throw new Error(`界面未导出裁切 PNG：${exportMessage}`);
  fs.writeFileSync(path.join(OUT, 'UI_双冰_实际导出_裁切378.png'), Buffer.from(exported.base64, 'base64'));
  checks.push({ label: '实际导出双冰378', file: exported.name, message: exportMessage });

  await cdp.evaluate('window.__ui.click("删除")');
  await settle(600);
  const finalCount = await cdp.evaluate('window.__ui.recordCount()');
  if (finalCount !== 5) throw new Error(`临时记录未删除干净：${finalCount}`);
  checks.push({ label: '清理临时记录', finalCount });
  clean = true;
} finally {
  if (!clean) {
    try {
      if (await cdp.evaluate('window.__ui.recordCount()') > 5) {
        await cdp.evaluate('window.__ui.click("删除")');
        await settle(500);
      }
    } catch { /* 保留原始错误 */ }
  }
  fs.writeFileSync(path.join(OUT, '浏览器验收.json'), JSON.stringify({ checks, consoleErrors, pageErrors, httpErrors, clean }, null, 2));
  await cdp.close();
}

if (!clean) throw new Error('UI 验收未完成');
if (consoleErrors.length || pageErrors.length || httpErrors.length) {
  throw new Error(`浏览器错误：console=${consoleErrors.length} page=${pageErrors.length} http=${httpErrors.length}`);
}
console.log(JSON.stringify({ checks: checks.length, consoleErrors: 0, pageErrors: 0, httpErrors: 0, clean }, null, 2));
console.log('UI attack alignment acceptance done');
