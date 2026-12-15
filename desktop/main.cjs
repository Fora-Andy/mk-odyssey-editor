/**
 * 奥德赛卡牌生成器桌面壳（Electron）。
 *
 * 目标：双击 EXE 打开独立窗口，不依赖外部浏览器；界面仍是原来的 Vite 静态前端。
 * - 通过固定的自定义协议 `odyssey://app/` 加载 dist，保证 localStorage / IndexedDB
 *   有稳定 origin，关闭再开数据还在；
 * - 只读当前安装目录里的 dist，不启动本地 HTTP 服务、不打开浏览器；
 * - Windows 导出走系统“另存为”，用户可以选择保存位置。
 */
'use strict';

const { app, BrowserWindow, Menu, dialog, protocol, screen, session, shell } = require('electron');
const fs = require('node:fs/promises');
const fsSync = require('node:fs');
const path = require('node:path');

const APP_NAME = 'OdysseyEditor';
const APP_TITLE = '奥德赛卡牌生成器 1.0';
const APP_PROTOCOL = 'odyssey';
const APP_HOST = 'app';
const APP_URL = `${APP_PROTOCOL}://${APP_HOST}/`;

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.wasm': 'application/wasm',
};

/** 可在测试时重定向；正式使用时固定到 %APPDATA%\OdysseyEditor，方便升级保留数据。 */
const userDataDir = process.env.ODYSSEY_USER_DATA_DIR
  ? path.resolve(process.env.ODYSSEY_USER_DATA_DIR)
  : path.join(app.getPath('appData'), APP_NAME);

app.setName(APP_NAME);
app.setPath('userData', userDataDir);
if (process.platform === 'win32') app.setAppUserModelId('com.mkodyssey.editor');

protocol.registerSchemesAsPrivileged([
  {
    scheme: APP_PROTOCOL,
    privileges: {
      standard: true,
      secure: true,
      supportFetchAPI: true,
      corsEnabled: true,
      stream: true,
    },
  },
]);

let mainWindow = null;

function distRoot() {
  return path.resolve(app.getAppPath(), 'dist');
}

async function serveDist(request) {
  try {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }
    const url = new URL(request.url);
    if (url.host !== APP_HOST) return new Response('Not Found', { status: 404 });

    let pathname = decodeURIComponent(url.pathname);
    if (!pathname || pathname === '/') pathname = '/index.html';
    if (pathname.endsWith('/')) pathname += 'index.html';

    const root = distRoot();
    const filePath = path.resolve(root, `.${pathname}`);
    if (filePath !== root && !filePath.startsWith(root + path.sep)) {
      return new Response('Forbidden', { status: 403 });
    }

    let content;
    try {
      content = await fs.readFile(filePath);
    } catch {
      return new Response('Not Found', { status: 404 });
    }

    const headers = {
      'content-type': MIME[path.extname(filePath).toLowerCase()] ?? 'application/octet-stream',
      'cache-control': 'no-cache',
    };
    return new Response(request.method === 'HEAD' ? null : content, { status: 200, headers });
  } catch {
    return new Response('Internal Error', { status: 500 });
  }
}

function openExternalSafely(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      void shell.openExternal(url);
    }
  } catch {
    /* 不是合法 URL 时忽略 */
  }
}

/**
 * 首页的规则书是本地 PDF，target=_blank 会走到 setWindowOpenHandler。
 * 把它用系统默认 PDF 阅读器打开；文档在打包时解包到 app.asar.unpacked。
 */
function openLocalDocumentSafely(url) {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== `${APP_PROTOCOL}:` || parsed.host !== APP_HOST) return false;
    if (path.extname(decodeURIComponent(parsed.pathname)).toLowerCase() !== '.pdf') return false;

    const root = distRoot();
    const candidate = path.resolve(root, `.${decodeURIComponent(parsed.pathname)}`);
    if (candidate !== root && !candidate.startsWith(root + path.sep)) return false;
    const unpacked = candidate.replace(
      `${path.sep}app.asar${path.sep}`,
      `${path.sep}app.asar.unpacked${path.sep}`,
    );
    const filePath = fsSync.existsSync(unpacked) ? unpacked : candidate;
    if (!fsSync.existsSync(filePath)) return false;
    void shell.openPath(filePath);
    return true;
  } catch {
    return false;
  }
}

function registerDownloadSaving() {
  session.defaultSession.on('will-download', (event, item) => {
    const fileName = item.getFilename() || 'export.bin';
    const testDir = process.env.ODYSSEY_DOWNLOAD_DIR;
    if (testDir) {
      const targetDir = path.resolve(testDir);
      fsSync.mkdirSync(targetDir, { recursive: true });
      item.setSavePath(path.join(targetDir, fileName));
      return;
    }

    const defaultPath = path.join(app.getPath('downloads'), fileName);
    const options = {
      title: '保存导出文件',
      defaultPath,
      buttonLabel: '保存',
    };
    const savePath = mainWindow
      ? dialog.showSaveDialogSync(mainWindow, options)
      : dialog.showSaveDialogSync(options);
    if (!savePath) {
      event.preventDefault();
      return;
    }
    item.setSavePath(savePath);
  });
}

function createWindow() {
  const display = screen.getPrimaryDisplay();
  const work = display.workAreaSize;
  const width = Math.min(1600, Math.max(1024, work.width - 60));
  const height = Math.min(1000, Math.max(680, work.height - 60));

  mainWindow = new BrowserWindow({
    width,
    height,
    minWidth: Math.min(1024, work.width),
    minHeight: Math.min(680, work.height),
    show: false,
    title: APP_TITLE,
    backgroundColor: '#191511',
    icon: path.join(__dirname, 'icon.png'),
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      spellcheck: false,
      devTools: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });
  // 页面 document.title 不覆盖桌面包标题（保留版本号）。
  mainWindow.on('page-title-updated', (event) => {
    event.preventDefault();
  });
  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (!openLocalDocumentSafely(url)) openExternalSafely(url);
    return { action: 'deny' };
  });
  mainWindow.webContents.on('will-navigate', (event, url) => {
    if (!url.startsWith(APP_URL)) {
      event.preventDefault();
      openExternalSafely(url);
    }
  });

  // 测试版留一个方便排错的入口；不会影响正常使用。
  mainWindow.webContents.on('before-input-event', (event, input) => {
    if (input.type !== 'keyDown') return;
    if (input.key === 'F5') {
      event.preventDefault();
      mainWindow?.webContents.reload();
    } else if (input.key === 'F12') {
      event.preventDefault();
      mainWindow?.webContents.toggleDevTools();
    } else if (input.key === 'F11') {
      event.preventDefault();
      mainWindow?.setFullScreen(!mainWindow.isFullScreen());
    }
  });

  mainWindow.webContents.on('did-fail-load', (_event, code, description, url) => {
    console.error(`[odyssey] load failed: ${code} ${description} ${url}`);
  });

  void mainWindow.loadURL(APP_URL);
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (!mainWindow) return;
    if (mainWindow.isMinimized()) mainWindow.restore();
    mainWindow.focus();
  });

  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    registerDownloadSaving();
    protocol.handle(APP_PROTOCOL, serveDist);
    createWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) createWindow();
    });
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') app.quit();
  });
}
