import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  // 相对基址：构建产物可以放在任意子路径（GitHub Pages 的 /repo/、Netlify 根目录、
  // 甚至别人自己丢到 NAS 的子目录）都能直接跑，不需要为每个托管方改配置。
  base: './',
  plugins: [react()],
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


