/**
 * 将作者「时机」图标复制为共享 PNG 素材。
 *
 * 用法：npx vite-node scripts/import-timing-icons-2026-11-29.ts
 */
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve('.');
const OUT = path.join(ROOT, 'public/assets/timings');
const SRC = 'F:/dsh/MK/mk民间扩展/奥德赛/物料/时机';
fs.mkdirSync(OUT, { recursive: true });

const MAP: Record<string, string> = {
  round: '回合行动.png',
  combat: '战斗.png',
  heal: '治疗.png',
  influence: '影响力.png',
  movement: '移动力.png',
  special: '特殊.png',
};

for (const [id, file] of Object.entries(MAP)) {
  const source = path.join(SRC, file);
  if (!fs.existsSync(source)) throw new Error(`missing timing icon: ${source}`);
  const output = path.join(OUT, `${id}.png`);
  fs.copyFileSync(source, output);
  console.log(`${file} -> ${output}`);
}
