/**
 * 2026-12-05 功能牌下拉：悬停修复验收。
 *
 * 修复内容：按钮与下拉菜单之间有 6px 空隙，鼠标穿过去时会触发 mouseleave 导致菜单立刻收起；
 * 现在给菜单加了透明「悬停桥」（.tab-menu::before）并加 180ms 收起延迟，
 * 所以「悬停展开 → 移动到菜单内」不会收起，只有离开按钮和菜单整体后才收起；点击固定仍然保留。
 *
 * 验收：
 *  1. 悬停「功能牌」→ 菜单出现；
 *  2. 从按钮沿垂直方向逐步移动到菜单内（穿过 6px 空隙）→ 菜单始终存在，且在菜单内停留 320ms 后仍在；
 *  3. 移到菜单外 → 180ms 延迟后收起；
 *  4. 点击「功能牌」固定 → 移出后仍展开；点击页面其它位置 → 收起；
 *  5. 悬停后点菜单项「行动卡」→ 切到行动卡工作台，菜单收起。
 *
 * 前置：生产构建在 5199 提供服务（node scripts/serve-dist.mjs 5199），headless Chrome CDP 在 9333。
 * 用法：node scripts/archive/2026-12/ui-cards-dropdown-2026-12-05.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { CDP, newPage } from '../../cdp.mjs';

const OUT = 'docs/00_冲压预览/2026-12-05_功能牌下拉悬停';
fs.mkdirSync(OUT, { recursive: true });
const consoleErrors = [];
const failedRequests = [];
const report = {};

const page = await newPage('http://127.0.0.1:5199/');
const cdp = new CDP(page.webSocketDebuggerUrl);
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const move = (x, y) => cdp.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y, button: 'none', buttons: 0 });
const clickAt = async (x, y) => {
  await cdp.send('Input.dispatchMouseEvent', { type: 'mousePressed', x, y, button: 'left', buttons: 1, clickCount: 1 });
  await cdp.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x, y, button: 'left', buttons: 0, clickCount: 1 });
};
const menuOpen = () => cdp.evaluate(`!!document.querySelector('.tab-menu')`);
const rectOf = (expr) =>
  cdp.evaluate(`(() => {
    const el = ${expr};
    if (!el) return null;
    const r = el.getBoundingClientRect();
    return { x: r.x, y: r.y, w: r.width, h: r.height, cx: r.x + r.width / 2, cy: r.y + r.height / 2 };
  })()`);

try {
  await cdp.send('Page.enable');
  await cdp.send('Runtime.enable');
  await cdp.send('Network.enable');
  await cdp.send('Log.enable');
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });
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

  await cdp.waitFor('document.body.innerText.includes("进入编辑器")', { timeout: 40000 });
  await cdp.evaluate(`([...document.querySelectorAll('button, a')].find((b) => b.textContent.trim() === '进入编辑器'))?.click()`);
  await cdp.waitFor('document.querySelector("nav button") !== null', { timeout: 40000 });
  await wait(1200);

  const button = await rectOf(`[...document.querySelectorAll('nav button')].find((b) => b.textContent.trim() === '功能牌')`);
  if (!button) throw new Error('找不到「功能牌」按钮');

  // 1. 悬停展开
  await move(button.cx, button.cy);
  await wait(260);
  const openedOnHover = await menuOpen();
  const menu = await rectOf(`document.querySelector('.tab-menu')`);
  report.geometry = {
    buttonBottom: Number((button.y + button.h).toFixed(1)),
    menuTop: Number(menu.y.toFixed(1)),
    gap: Number((menu.y - (button.y + button.h)).toFixed(1)),
  };
  await cdp.screenshot(path.join(OUT, '01_悬停展开.png'));

  // 2. 逐步穿过空隙进入菜单
  let closedDuringTravel = null;
  for (let step = 1; step <= 8; step += 1) {
    const x = button.cx + (menu.cx - button.cx) * (step / 8);
    const y = button.cy + (menu.cy - button.cy) * (step / 8);
    await move(x, y);
    await wait(45);
    if (!(await menuOpen())) {
      closedDuringTravel = { step, x: Number(x.toFixed(1)), y: Number(y.toFixed(1)) };
      break;
    }
  }
  await wait(320);
  const openInsideMenu = await menuOpen();
  await cdp.screenshot(path.join(OUT, '02_鼠标在菜单内.png'));

  const item = await rectOf(`document.querySelector('.tab-menu button[role=menuitem]')`);
  await move(item.cx, item.cy);
  await wait(320);
  const openOnItem = await menuOpen();

  // 3. 离开按钮与菜单 → 收起
  await move(20, 760);
  await wait(320);
  const closedAfterLeave = !(await menuOpen());

  // 4. 点击固定
  await move(button.cx, button.cy);
  await wait(140);
  await clickAt(button.cx, button.cy);
  await wait(220);
  const pinnedOpen = await menuOpen();
  await move(20, 760);
  await wait(320);
  const staysPinned = await menuOpen();
  await cdp.screenshot(path.join(OUT, '03_点击固定_移出后仍展开.png'));
  await clickAt(700, 820);
  await wait(260);
  const closedByOutsideClick = !(await menuOpen());

  // 5. 悬停后点菜单项
  await move(button.cx, button.cy);
  await wait(220);
  const item2 = await rectOf(`document.querySelector('.tab-menu button[role=menuitem]')`);
  await clickAt(item2.cx, item2.cy);
  await wait(600);
  const tabSwitched = await cdp.evaluate(`document.body.innerText.includes('行动卡') && !!document.querySelector('.record-list')`);
  const menuClosedAfterPick = !(await menuOpen());
  await cdp.screenshot(path.join(OUT, '04_选择行动卡后收起.png'));

  report.result = {
    openedOnHover,
    closedDuringTravel,
    openInsideMenu,
    openOnItem,
    closedAfterLeave,
    pinnedOpen,
    staysPinned,
    closedByOutsideClick,
    tabSwitched,
    menuClosedAfterPick,
  };
  report.consoleErrors = consoleErrors;
  report.failedRequests = failedRequests;
  fs.writeFileSync(path.join(OUT, '05_验收.json'), `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const ok =
    openedOnHover &&
    closedDuringTravel === null &&
    openInsideMenu &&
    openOnItem &&
    closedAfterLeave &&
    pinnedOpen &&
    staysPinned &&
    closedByOutsideClick &&
    tabSwitched &&
    menuClosedAfterPick &&
    report.geometry.gap > 0 &&
    consoleErrors.length === 0 &&
    failedRequests.length === 0;
  console.log(
    `悬停展开 ${openedOnHover}；穿越间隙不收起 ${closedDuringTravel === null}；菜单内保持 ${openInsideMenu && openOnItem}；` +
      `离开收起 ${closedAfterLeave}；点击固定 ${pinnedOpen}，移出仍展开 ${staysPinned}；点外部收起 ${closedByOutsideClick}；` +
      `选行动卡切页 ${tabSwitched} 且收起 ${menuClosedAfterPick}；按钮/菜单间距 ${report.geometry.gap}px；` +
      `控制台错误 ${consoleErrors.length} 条；失败请求 ${failedRequests.length} 条`,
  );
  if (!ok) process.exitCode = 1;
} finally {
  await cdp.close();
  await fetch(`http://127.0.0.1:9333/json/close/${page.id}`).catch(() => undefined);
}
