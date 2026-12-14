/**
 * 从 Photoshop 烘焙导出的招募地点图标（tmp/recruit-export/*.png）生成正式素材：
 *  - 裁到 alpha 包围盒（**保留外发光**，不裁掉柔和边）；
 *  - 写到 public/assets/unit/psd/recruit/{id}.png；
 *  - 生成 src/data/unit-recruit-layout.json（每个图标裁切后的原始尺寸 + 摆放规则）。
 *
 * 上游：scripts/export-recruit-locations-2026-12-13.ps1（必须用 Photoshop 烘焙，ag-psd 裸图层不带外发光）。
 *
 * 用法：
 *   1) powershell -ExecutionPolicy Bypass -File scripts\export-recruit-locations-2026-12-13.ps1
 *   2) node node_modules/vite-node/vite-node.mjs scripts/build-unit-recruit-assets-2026-12-13.mjs
 */
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage } from '@napi-rs/canvas';

const SRC_DIR = path.join('tmp', 'recruit-export');
const OUT_DIR = path.join('public', 'assets', 'unit', 'psd', 'recruit');
const META = path.join('src', 'data', 'unit-recruit-layout.json');

/** PSD 图层名 → 图标 id（英文 id 给数据用） */
const IDS = {
  侵占地点: 'occupation',
  墓穴: 'tomb',
  要塞: 'keep',
  修道院: 'monastery',
  魔法林地: 'magic-glade',
  难民营: 'refugee-camp',
  绿洲: 'oasis',
  矿山: 'mine',
  城市: 'city',
  地下城: 'dungeon',
  法师塔: 'mage-tower',
  乡村: 'village',
};

/**
 * 摆放规则：以**作者 PSD 卡的左侧竖幅**为准（实测竖幅 x 169–212、中心 191、宽 44–47），
 * 不再用原版参考卡的坐标（两者竖幅位置差约 83px）。
 */
const LAYOUT = {
  /** 横向中心（作者卡竖幅金属色实测：基础 116–154 中心 135；高级 117–147 中心 132） */
  centerX: { basic: 135, advanced: 132 },
  /**
   * 纵向可摆放区间 = 竖幅上下装饰之间的直段（作者在原图上用红线标出）。
   * 图标在这个区间内均分：1 枚居中，2/3 枚首尾各留半枚高度。
   */
  band: { basic: [312, 502], advanced: [312, 502] },
  /** 实心宽度上限（竖幅宽 39/31 留边） */
  width: 72,
  /** 实心高度上限 */
  height: 92,
  /** 最多几个 */
  max: 3,
};

if (!fs.existsSync(SRC_DIR)) {
  console.error(`找不到烘焙导出目录：${SRC_DIR}`);
  console.error('请先跑：powershell -ExecutionPolicy Bypass -File scripts\\export-recruit-locations-2026-12-13.ps1');
  process.exitCode = 1;
} else {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const icons = {};
  let count = 0;
  for (const [layerName, id] of Object.entries(IDS)) {
    const file = path.join(SRC_DIR, `${layerName}.png`);
    if (!fs.existsSync(file)) {
      console.warn(`⚠ 缺少烘焙素材：${file}`);
      continue;
    }
    const img = await loadImage(file);
    const c = createCanvas(img.width, img.height);
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, img.width, img.height).data;
    let x0 = img.width, y0 = img.height, x1 = -1, y1 = -1;
    // 实心形状的包围盒（用来定「绘制高度」的基准，避免被外发光撑大）
    let sx0 = img.width, sy0 = img.height, sx1 = -1, sy1 = -1;
    for (let y = 0; y < img.height; y += 1) {
      for (let x = 0; x < img.width; x += 1) {
        const a = data[(y * img.width + x) * 4 + 3];
        // 阈值放低一点，保住外发光的柔和边
        if (a > 4) {
          if (x < x0) x0 = x;
          if (x > x1) x1 = x;
          if (y < y0) y0 = y;
          if (y > y1) y1 = y;
        }
        if (a >= 200) {
          if (x < sx0) sx0 = x;
          if (x > sx1) sx1 = x;
          if (y < sy0) sy0 = y;
          if (y > sy1) sy1 = y;
        }
      }
    }
    if (x1 < 0) {
      console.warn(`⚠ ${layerName} 全透明，跳过`);
      continue;
    }
    const w = x1 - x0 + 1;
    const h = y1 - y0 + 1;
    const out = createCanvas(w, h);
    out.getContext('2d').drawImage(c, x0, y0, w, h, 0, 0, w, h);
    fs.writeFileSync(path.join(OUT_DIR, `${id}.png`), out.toBuffer('image/png'));
    icons[id] = {
      zh: layerName,
      width: w,
      height: h,
      // 实心形状相对裁切原点的偏移与尺寸：绘制时按 solidHeight 缩放到目标高度
      solidX: sx1 < 0 ? 0 : sx0 - x0,
      solidY: sy1 < 0 ? 0 : sy0 - y0,
      solidWidth: sx1 < 0 ? w : sx1 - sx0 + 1,
      solidHeight: sy1 < 0 ? h : sy1 - sy0 + 1,
    };
    count += 1;
    console.log(`${layerName} → ${id}.png  裁切 ${w}x${h}　实心 ${icons[id].solidWidth}x${icons[id].solidHeight}`);
  }

  const meta = {
    source: 'F:\\dsh\\MK\\mk民间扩展\\奥德赛\\卡牌\\新部队\\新基础部队.psd',
    pipeline: [
      'scripts/export-recruit-locations-2026-12-13.ps1（Photoshop 烘焙，含外发光）',
      'scripts/build-unit-recruit-assets-2026-12-13.mjs（裁切 + 布局表）',
    ],
    note: '摆放位置由 32 张原版卡参考图做模板匹配回归得到，不采用 PSD 里的作者随手位置；斥候（多枚特殊摆放）不参与回归。',
    layout: LAYOUT,
    icons,
  };
  fs.writeFileSync(META, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  console.log(`\n写出 ${count} 个图标 → ${OUT_DIR}`);
  console.log(`写出布局表 ${META}`);
}
