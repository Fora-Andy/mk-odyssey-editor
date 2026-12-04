/**
 * 本地预览构建产物（不需要任何依赖，也不需要联网）。
 *
 * 用途：验证 `npm run build` 出来的 dist/ 能不能直接在静态托管上跑；
 * 也方便把 dist 丢到内网/NAS/同事电脑上直接开。
 *
 * 用法：
 *   node scripts/serve-dist.mjs                 # http://127.0.0.1:8080/
 *   node scripts/serve-dist.mjs 9000            # 换端口
 *   node scripts/serve-dist.mjs 9000 /mk/       # 模拟放在子路径（GitHub Pages 的 /repo/）
 */
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defaultPrivateDir, readManifest, readPrivateJson } from './private-import.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.argv[2] ?? 8080);
const PREFIX = (process.argv[3] ?? '/').replace(/\/*$/, '/');
/** 仓库外的个人数据（本地预览时自动提供给编辑器，线上部署没有这个目录） */
const PRIVATE_DIR = defaultPrivateDir(ROOT);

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
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.psd': 'application/octet-stream',
  '.pdf': 'application/pdf',
  '.wasm': 'application/wasm',
};

if (!fs.existsSync(path.join(DIST, 'index.html'))) {
  console.error('dist/index.html 不存在，先跑 `npm run build`');
  process.exit(1);
}

const server = http.createServer((req, res) => {
  const url = decodeURIComponent((req.url ?? '/').split('?')[0]);
  if (!url.startsWith(PREFIX)) {
    res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`请加前缀访问：http://127.0.0.1:${PORT}${PREFIX}`);
    return;
  }
  let rel = url.slice(PREFIX.length);
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';

  // 仓库外的个人数据：只有本地预览提供，线上静态站点不存在这些路由
  if (rel === 'import/manifest.json') {
    const manifest = readManifest(PRIVATE_DIR);
    if (manifest) {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(JSON.stringify(manifest));
      return;
    }
  }
  if (rel.startsWith('import/') && rel.endsWith('.json')) {
    const body = readPrivateJson(PRIVATE_DIR, rel.slice('import/'.length));
    if (body) {
      res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
      res.end(body);
      return;
    }
  }

  const file = path.join(DIST, path.normalize(rel).replace(/^([/\\])+/, ''));
  if (!file.startsWith(DIST)) {
    res.writeHead(403).end('forbidden');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      // 单页应用兜底：找不到的路径都回 index.html
      fs.readFile(path.join(DIST, 'index.html'), (err2, html) => {
        if (err2) {
          res.writeHead(404).end('not found');
          return;
        }
        res.writeHead(200, { 'content-type': MIME['.html'] });
        res.end(html);
      });
      return;
    }
    res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' });
    res.end(data);
  });
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`dist 预览： http://127.0.0.1:${PORT}${PREFIX}`);
});
