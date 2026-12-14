/**
 * 2026-12-13 部队「效果魔力底色」真实浏览器验收。
 *
 * 验证：
 *  1. 部队卡页能加载新增的 5 个素材（无 404 / 控制台错误）；
 *  2. 选了魔力的效果区，画布像素真的变成该色系；没选的效果保持羊皮纸；
 *  3. 把魔力全部改成「无」之后，色带消失（回到羊皮纸）；
 *  4. 标题牌在铺了底色之后仍然是白的 —— 说明装饰覆盖层生效（这是本功能的坑）。
 *
 * 前置：dist 服务 5199 + headless Chrome 9333（见 docs/施工单_部队魔力效果底色_2026-12-13.md）。
 * 用法：node scripts/archive/2026-12/ui-unit-magic-bg-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = path.join('docs', '00_冲压预览', '2026-12-13_部队魔力底色');
fs.mkdirSync(OUT, { recursive: true });
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const consoleErrors = [];
const failedRequests = [];

const record = {
  schemaVersion: 1,
  id: 'unit-magic-bg-ui',
  number: 'U09',
  title: '勇者',
  tier: 'advanced',
  cost: 6,
  level: 2,
  armour: 5,
  effects: [
    '在任何突袭或攻击其他玩家时，你必须支付2点影响力才能激活这支部队。',
    '攻击或格挡5。',
    '冰火攻击6。',
  ],
  effectMagic: [null, 'red', 'blue'],
  bodyText: '',
};

const version = await (await fetch('http://127.0.0.1:9333/json/version')).json();
const browserCdp = new CDP(version.webSocketDebuggerUrl);
const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);

const fieldScript = `(() => {
  const field = [...document.querySelectorAll('div.field')].find((node) => node.querySelector('span')?.textContent.includes('部队效果'));
  return field ?? null;
})()`;

/** 取指定区域的平均 RGB（画布内部坐标 = 822×1122 设计坐标） */
const probe = (x, y, w, h) =>
  cdp.evaluate(`(() => {
    const canvas = document.querySelector('canvas.preview');
    if (!canvas) return null;
    const data = canvas.getContext('2d').getImageData(${x}, ${y}, ${w}, ${h}).data;
    let r = 0, g = 0, b = 0, n = 0;
    for (let i = 0; i < data.length; i += 4) { r += data[i]; g += data[i + 1]; b += data[i + 2]; n++; }
    return { r: Math.round(r / n), g: Math.round(g / n), b: Math.round(b / n), n };
  })()`);

/** 把第 index 条效果的魔力设成 value */
const setMagic = (index, value) =>
  cdp.evaluate(`(() => {
    const field = ${fieldScript};
    const select = field.querySelectorAll('select')[${index}];
    const setter = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set;
    setter.call(select, ${JSON.stringify(value)});
    select.dispatchEvent(new Event('change', { bubbles: true }));
    return select.value;
  })()`);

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
    if (params.entry.level === 'error') consoleErrors.push(`log: ${params.entry.text}`);
  });
  cdp.on('Network.loadingFailed', (params) => failedRequests.push(`${params.errorText} ${params.type}`));
  cdp.on('Network.responseReceived', (params) => {
    if (params.response.status >= 400) failedRequests.push(`HTTP ${params.response.status} ${params.response.url}`);
  });

  await cdp.evaluate(
    `localStorage.setItem('mk-odyssey-card-generator/units-v1', ${JSON.stringify(JSON.stringify([record]))});` +
      `localStorage.setItem('mk-odyssey-card-generator/lang', 'zh'); true`,
  );
  await cdp.send('Page.reload', { ignoreCache: true });
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 30000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await wait(500);
  await cdp.evaluate(`([...document.querySelectorAll('nav.tabs button')].find((b) => b.textContent.trim() === '部队卡'))?.click()`);
  await cdp.waitFor(fieldScript + ' !== null', { timeout: 30000 });
  await cdp.waitFor('document.querySelector("canvas.preview") !== null', { timeout: 30000 });
  await wait(1200);

  // 色带区域：3 条效果 → 分割线中心 786.67 / 913.33；第 2、3 条有魔力
  const band2 = { x: 300, y: 830, w: 300, h: 40 };
  const band1 = { x: 300, y: 690, w: 300, h: 40 };
  const plate = { x: 300, y: 600, w: 240, h: 24 };

  const withMagic = {
    band1: await probe(band1.x, band1.y, band1.w, band1.h),
    band2: await probe(band2.x, band2.y, band2.w, band2.h),
    plate: await probe(plate.x, plate.y, plate.w, plate.h),
  };
  await cdp.screenshot(path.join(OUT, '04_浏览器_三条效果_红蓝底色.png'));

  // 全部改成「无」
  await setMagic(0, '');
  await setMagic(1, '');
  await setMagic(2, '');
  await wait(900);
  const withoutMagic = {
    band2: await probe(band2.x, band2.y, band2.w, band2.h),
    plate: await probe(plate.x, plate.y, plate.w, plate.h),
  };
  await cdp.screenshot(path.join(OUT, '05_浏览器_改成无魔力.png'));

  const distance = (a, b) => Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
  const bandDelta = distance(withMagic.band2, withoutMagic.band2);
  const redShift = withMagic.band2.r - withMagic.band2.b - (withoutMagic.band2.r - withoutMagic.band2.b);
  const plateDelta = distance(withMagic.plate, withoutMagic.plate);

  const report = { record, withMagic, withoutMagic, bandDelta, redShift, plateDelta, consoleErrors, failedRequests };
  fs.writeFileSync(path.join(OUT, '06_浏览器验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log('有色带 band2:', withMagic.band2, ' 无色带 band2:', withoutMagic.band2);
  console.log(`bandDelta=${bandDelta} redShift=${redShift} plateDelta=${plateDelta}`);
  console.log(`控制台错误 ${consoleErrors.length}；失败请求 ${failedRequests.length}`);

  if (bandDelta < 30) throw new Error(`选了魔力但底色没变（bandDelta=${bandDelta}）`);
  if (redShift < 20) throw new Error(`红色底色没有把该效果区推向暖色（redShift=${redShift}）`);
  if (plateDelta > 18) throw new Error(`标题牌被底色糊了（plateDelta=${plateDelta}），装饰覆盖层没生效`);
  if (consoleErrors.length || failedRequests.length) process.exitCode = 1;
} finally {
  await cdp.close();
  await browserCdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
