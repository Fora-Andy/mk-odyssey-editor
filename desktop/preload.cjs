'use strict';

const { contextBridge, ipcRenderer } = require('electron');

const ZOOM_EVENT = 'odyssey:zoom-changed';

/**
 * 桌面版公开的最小 API：目前只有界面缩放。
 * 不暴露 Node、文件系统或任意 IPC 通道，渲染层仍按原来的网页应用运行。
 */
contextBridge.exposeInMainWorld('odysseyDesktop', {
  zoom: {
    get: () => ipcRenderer.invoke('odyssey:zoom:get'),
    set: (factor) => ipcRenderer.invoke('odyssey:zoom:set', factor),
    onChange: (listener) => {
      if (typeof listener !== 'function') return () => {};
      const handler = (_event, factor) => listener(factor);
      ipcRenderer.on(ZOOM_EVENT, handler);
      return () => ipcRenderer.removeListener(ZOOM_EVENT, handler);
    },
  },
});
