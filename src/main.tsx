import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { seedPrivateArt, seedPrivateData } from './core/private-seed';
import './index.css';

/**
 * 本机个人数据自动装载：先补 localStorage 草稿，再渲染；插画（约 7MB）放后台写 IndexedDB。
 * 线上没有 `/import/manifest.json`，`seedPrivateData` 直接返回 null，行为与以前一致。
 */
async function boot() {
  let manifest = null;
  try {
    const result = await seedPrivateData();
    manifest = result.manifest;
  } catch {
    /* 个人数据装载失败不影响编辑器启动 */
  }
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
  if (manifest) {
    void seedPrivateArt(manifest).catch(() => {
      /* 插画装载失败时仍可编辑文字 */
    });
  }
}

void boot();
