import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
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
  },
});


