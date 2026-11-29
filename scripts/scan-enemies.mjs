/**
 * 扫描敌人 PSD：导出图层布局 + 内嵌智能对象源文件清单。
 * 只读原 PSD；结果写入 data/enemy-layouts.json 与 tmp/embedded/。
 *
 * 用法：node scripts/scan-enemies.mjs <out.json> <psd1> <psd2> ...
 */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { readPsd } from 'ag-psd';

const ROOT = path.resolve(import.meta.dirname, '..');
const outJson = path.resolve(ROOT, process.argv[2]);
const psdFiles = process.argv.slice(3);
const embeddedDir = path.resolve(ROOT, 'tmp/embedded');
fs.mkdirSync(embeddedDir, { recursive: true });

const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex').slice(0, 16);

function slugify(name) {
  return name
    .replace(/\.(psd|psb|png|jpe?g)$/i, '')
    .replace(/[^A-Za-z0-9\u4e00-\u9fa5]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

const result = { scannedAt: new Date().toISOString(), enemies: [], sources: {} };

for (const file of psdFiles) {
  const base = path.basename(file, '.psd');
  const m = base.match(/^(\d+)/);
  const number = m ? m[1].padStart(2, '0') : '';
  const buf = fs.readFileSync(file);
  const psd = readPsd(buf, {
    skipThumbnail: true,
    skipLayerImageData: true,
    skipCompositeImageData: true,
  });
  const linked = new Map((psd.linkedFiles || []).map((x) => [x.id, x]));
  const layers = [];

  const walk = (nodes, group) => {
    for (const l of nodes || []) {
      const rec = {
        name: l.name,
        kind: l.text ? 'text' : l.placedLayer ? 'smart' : 'raster',
        hidden: !!l.hidden,
        group: group ?? null,
        x: l.left,
        y: l.top,
        w: l.right - l.left,
        h: l.bottom - l.top,
      };
      if (l.placedLayer) {
        const src = linked.get(l.placedLayer.id);
        rec.sourceId = l.placedLayer.id;
        rec.sourceName = src?.name ?? null;
        rec.placed = { width: l.placedLayer.width, height: l.placedLayer.height };
        const t = l.placedLayer.transform;
        if (t && t.length === 8) {
          const xs = [t[0], t[2], t[4], t[6]];
          const ys = [t[1], t[3], t[5], t[7]];
          const qx = Math.min(...xs);
          const qy = Math.min(...ys);
          rec.quad = { x: qx, y: qy, w: Math.max(...xs) - qx, h: Math.max(...ys) - qy };
        }
        if (src?.data) {
          const h = sha(Buffer.from(src.data));
          rec.sourceHash = h;
          const key = `${h}_${slugify(src.name || 'source')}${path.extname(src.name || '') || '.bin'}`;
          const p = path.join(embeddedDir, key);
          if (!fs.existsSync(p)) fs.writeFileSync(p, Buffer.from(src.data));
          result.sources[h] = { hash: h, name: src.name, size: src.data.length, file: path.relative(ROOT, p) };
        }
      }
      if (l.text) {
        rec.text = l.text.text;
        rec.font = {
          name: l.text.style?.font?.name,
          size: l.text.style?.fontSize,
          fill: l.text.style?.fillColor,
        };
        rec.effects = summarizeEffects(l.effects);
      }
      if (l.children) {
        layers.push(rec);
        walk(l.children, l.name);
        continue;
      }
      layers.push(rec);
    }
  };
  result.enemies.push({ number, file: path.relative(ROOT, file), canvas: `${psd.width}x${psd.height}`, layers });
  walk(psd.children, null);
  console.log('scanned', base, layers.length, 'layers,', linked.size, 'linked');
}

function summarizeEffects(effects) {
  if (!effects) return [];
  return Object.entries(effects)
    .filter(([, v]) => v && typeof v === 'object')
    .flatMap(([k, v]) => (Array.isArray(v) ? v : [v]).filter((x) => x && x.enabled !== false).map(() => k));
}

fs.writeFileSync(outJson, JSON.stringify(result, null, 1), 'utf8');
console.log('wrote', outJson, 'sources:', Object.keys(result.sources).length);
