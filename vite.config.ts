import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { defineConfig } from 'vitest/config';
import type { Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { defaultPrivateDir, readManifest, readPrivateJson } from './scripts/private-import.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

/**
 * 本地载入仓库外的个人数据（`F:\dsh\MK\odyssey-private\import\*.json`）。
 *
 * 只在 dev / preview 服务上提供 `/import/manifest.json` 与 5 个 JSON；
 * 线上部署是静态文件，没有这些路由，前端 fetch 404 后自动跳过（公开版仍是示例数据）。
 * 数据不会进 dist，也不会进仓库。
 */
function privateImport(): Plugin {
  const dir = defaultPrivateDir(ROOT);
  const handler = (req: any, res: any, next: () => void) => {
    const url = String(req.url ?? '').split('?')[0];
    const json = (body: unknown) => {
      res.setHeader('content-type', 'application/json; charset=utf-8');
      res.end(JSON.stringify(body));
    };
    if (url === '/import/manifest.json') {
      const manifest = readManifest(dir);
      if (!manifest) return next();
      return json(manifest);
    }
    const match = /^\/import\/([^/]+\.json)$/.exec(url);
    if (!match) return next();
    const body = readPrivateJson(dir, match[1]);
    if (!body) return next();
    res.setHeader('content-type', 'application/json; charset=utf-8');
    res.end(body);
  };
  return {
    name: 'mk-private-import',
    configureServer(server) {
      server.middlewares.use(handler);
    },
    configurePreviewServer(server) {
      server.middlewares.use(handler);
    },
  };
}

export default defineConfig({
  // 相对基址：构建产物可以放在任意子路径（GitHub Pages 的 /repo/、Netlify 根目录、
  // 甚至别人自己丢到 NAS 的子目录）都能直接跑，不需要为每个托管方改配置。
  base: './',
  plugins: [react(), privateImport()],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          // JSZip 被敌人 / 卡牌 / 召唤多个工作区共用；单独成块，避免 Rollup 把它和
          // 仅敌人使用的布局 JSON（约 900KB）合并成同一个共享 chunk，导致其它页签也加载敌人数据。
          if (id.includes('node_modules/jszip')) return 'jszip';
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    strictPort: false,
    // vitest 会在 tests/ 下写临时文件，Windows 上会被文件监视器锁住导致 dev server 崩溃；
    // tmp/ 同样只放临时脚本/截图/日志，不能进入 Vite 的 watch 图。
    watch: {
      ignored: ['**/tests/**', '**/dist/**', '**/tmp/**', '**/.*.tmpdir/**', '**/*.tmp'],
    },
  },
  test: {
    environment: 'node',
    include: ['tests/**/*.test.ts'],
    // 统一注册随包字体 + Windows 中文字体，避免各测试文件漏注册导致静默回退
    setupFiles: ['tests/setup-fonts.ts'],
  },
});
