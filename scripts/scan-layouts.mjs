/**
 * 扫描敌人 PSD 的图层布局（不写出内嵌源）。
 * 用法：node scripts/scan-layouts.mjs <out.json> <enemyDir>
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
    const linked = new Map((psd.linkedFiles || []).map((x) => [x.id, x.name]));
    const layers = [];
    const walk = (ls, group) => {
      for (const l of ls || []) {
        const rec = {
          name: l.name,
          group: group ?? null,
          kind: l.text ? 'text' : l.placedLayer ? 'smart' : 'raster',
          hidden: !!l.hidden,
          x: l.left,
          y: l.top,
          w: l.right - l.left,
          h: l.bottom - l.top,
          source: l.placedLayer ? linked.get(l.placedLayer.id) ?? null : null,
        };
        const t = l.placedLayer?.transform;
        if (t && t.length === 8) {
          const xs = [t[0], t[2], t[4], t[6]];
          const ys = [t[1], t[3], t[5], t[7]];
          rec.quad = {
            x: Math.min(...xs),
            y: Math.min(...ys),
            w: Math.max(...xs) - Math.min(...xs),
            h: Math.max(...ys) - Math.min(...ys),
          };
        }
        if (l.text) rec.text = l.text.text;
        layers.push(rec);
        if (l.children) walk(l.children, l.name);
      }
    };
    walk(psd.children, null);
    const base = path.basename(file, '.psd');
    const m = base.match(/^(\d+)/);
    result.push({ number: m ? m[1] : base, file: path.relative(root, file), layers });
    console.log('ok', base, layers.length);
  } catch (e) {
    console.log('ERR', path.basename(file), e.message);
  }
}
fs.writeFileSync(outJson, JSON.stringify(result, null, 1), 'utf8');
console.log('wrote', outJson, result.length);
