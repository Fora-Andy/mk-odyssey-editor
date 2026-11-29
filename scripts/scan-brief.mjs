/**
 * 轻量扫描：只记录图层名与内嵌源名，不写出源文件。
 * 用法：node scripts/scan-brief.mjs <out.json> <dir>
 */
import fs from 'node:fs';
import path from 'node:path';
import { readPsd } from 'ag-psd';

const outJson = path.resolve(process.argv[2]);
const root = path.resolve(process.argv[3]);
const files = [];
const walkDir = (d) => {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walkDir(p);
    else if (e.name.toLowerCase().endsWith('.psd')) files.push(p);
  }
};
walkDir(root);

const result = [];
for (const file of files) {
  try {
    const psd = readPsd(fs.readFileSync(file), {
      skipThumbnail: true,
      skipLayerImageData: true,
      skipCompositeImageData: true,
    });
    if (psd.width !== 461 || psd.height !== 461) continue;
    const layers = [];
    const sources = new Set();
    const walk = (ls) => {
      for (const l of ls || []) {
        layers.push(l.name);
        if (l.placedLayer) {
          const src = (psd.linkedFiles || []).find((x) => x.id === l.placedLayer.id);
          if (src?.name) sources.add(src.name);
        }
        if (l.children) walk(l.children);
      }
    };
    walk(psd.children);
    result.push({
      file: path.relative(root, file),
      layers,
      sources: [...sources],
    });
    console.log('ok', path.basename(file), layers.length, sources.size);
  } catch (e) {
    console.log('ERR', path.basename(file), e.message);
  }
}
fs.writeFileSync(outJson, JSON.stringify(result, null, 1), 'utf8');
console.log('wrote', outJson, result.length);
