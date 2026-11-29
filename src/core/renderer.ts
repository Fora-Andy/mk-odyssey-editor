/** 纯 Canvas 2D 渲染核心：敌人卡（设计画布 461 × 461）。 */

import { getIcon, type NumberStyle } from './icons';
import { getBakedAsset } from './baked';
import { getRenownAsset, renownHeight } from './renown';
import { CUT_DIAMETER_PX } from './punch';
import { containRect } from './geometry';
import type { EnemyViewModel } from './types';

export { containRect } from './geometry';

export interface AssetStore {
  get(path: string): CanvasImageSource | undefined;
}

export interface RenderResult {
  warnings: string[];
}

function quoteFamily(family: string): string {
  return family
    .split(',')
    .map((f) => `"${f.trim()}"`)
    .join(', ');
}

function drawNumber(
  ctx: CanvasRenderingContext2D,
  style: NumberStyle | undefined,
  text: string,
  centerX: number,
  centerY: number,
  placementWidth: number,
): void {
  if (!style) return;
  const scale = placementWidth / style.refWidth;
  const size = style.fontSize * scale;
  if (!Number.isFinite(size) || size <= 0) return;

  ctx.save();
  ctx.font = `${size}px ${quoteFamily(style.fontFamily)}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  if (style.gradient) {
    const g = ctx.createLinearGradient(0, centerY - size * 0.55, 0, centerY + size * 0.55);
    for (const stop of style.gradient.stops) g.addColorStop(stop.offset, stop.color);
    ctx.fillStyle = g;
  } else {
    ctx.fillStyle = style.color ?? '#ffffff';
  }

  if (style.glow) {
    ctx.shadowColor = style.glow.color;
    ctx.shadowBlur = style.glow.blur * scale * 2;
    ctx.shadowOffsetX = 0;
    ctx.shadowOffsetY = 0;
  }
  if (style.shadow) {
    ctx.shadowColor = style.shadow.color;
    ctx.shadowBlur = style.shadow.blur * scale;
    ctx.shadowOffsetX = style.shadow.dx * scale;
    ctx.shadowOffsetY = style.shadow.dy * scale;
  }
  const x = centerX + (style.offsetX ?? 0) * scale;
  const y = centerY + (style.offsetY ?? 0) * scale;
  if (style.stroke) {
    ctx.strokeStyle = style.stroke.color;
    ctx.lineWidth = style.stroke.width * scale;
    ctx.lineJoin = 'round';
    ctx.strokeText(text, x, y);
  }
  ctx.fillText(text, x, y);
  ctx.restore();
}

export interface RenderOptions {
  /** 是否绘制底图（默认 true） */
  drawBase?: boolean;
  /** 离屏画布工厂（羽化遮罩需要；浏览器/Node 传入） */
  createCanvas?: (width: number, height: number) => any;
}

export function renderEnemy(
  ctx: CanvasRenderingContext2D,
  vm: EnemyViewModel,
  assets: AssetStore,
  options: RenderOptions = {},
): RenderResult {
  const warnings: string[] = [];
  const size = vm.size;

  ctx.save();
  ctx.clearRect(0, 0, size, size);
  ctx.fillStyle = vm.backgroundColor;
  ctx.fillRect(0, 0, size, size);

  if ((options.drawBase ?? true) && vm.baseAssetId) {
    const base = assets.get(vm.baseAssetId);
    if (base) {
      const img = base as unknown as { width: number; height: number };
      const t = vm.baseTransform;
      let x = vm.baseRect.x;
      let y = vm.baseRect.y;
      let w = vm.baseRect.width;
      let h = vm.baseRect.height;
      if (t && img.width > 0 && img.height > 0) {
        const cover = Math.max(size / img.width, size / img.height) * t.scale;
        w = img.width * cover;
        h = img.height * cover;
        x = (size - w) / 2 + t.offsetX;
        y = (size - h) / 2 + t.offsetY;
      }
      if (t && t.feather > 0 && options.createCanvas) {
        const tmp = options.createCanvas(size, size);
        const tctx = tmp.getContext('2d');
        if (tctx) {
          tctx.drawImage(base, x, y, w, h);
          tctx.globalCompositeOperation = 'destination-in';
          const cx = size / 2;
          const cy = size / 2;
          const outer = CUT_DIAMETER_PX / 2;
          const inner = Math.max(0, outer - t.feather);
          const grad = tctx.createRadialGradient(cx, cy, inner, cx, cy, outer);
          grad.addColorStop(0, 'rgba(0,0,0,1)');
          grad.addColorStop(0.55, 'rgba(0,0,0,1)');
          grad.addColorStop(0.82, 'rgba(0,0,0,0.6)');
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          tctx.fillStyle = grad;
          tctx.fillRect(0, 0, size, size);
          ctx.drawImage(tmp, 0, 0);
        }
      } else {
        ctx.drawImage(base, x, y, w, h);
      }
    } else {
      warnings.push(`缺少底图资产：${vm.baseAssetId}`);
    }
  }

  for (const p of vm.placements) {
    const icon = getIcon(p.iconId);
    if (!icon) {
      warnings.push(`缺少图标定义：${p.iconId}（${p.key}）`);
      continue;
    }
    // 优先使用 Photoshop 从原智能对象烘焙的“图标+数字”贴图
    const bakedPath = p.skipBaked ? undefined : getBakedAsset(p.iconId, p.value);
    if (bakedPath) {
      const bakedImg = assets.get(bakedPath);
      if (bakedImg) {
        ctx.save();
        if (p.opacity != null && p.opacity < 1) ctx.globalAlpha = p.opacity;
        const r = containRect(bakedImg as unknown as { width: number; height: number }, p);
        ctx.drawImage(bakedImg, r.x, r.y, r.width, r.height);
        ctx.restore();
        continue;
      }
      warnings.push(`缺少烘焙贴图：${bakedPath}（${p.key}），回退到代码绘制`);
    }
    const img = assets.get(icon.asset);
    if (!img) {
      warnings.push(`缺少图标资产：${icon.asset}（${p.key}）`);
      continue;
    }
    const contentRect = containRect(img as unknown as { width: number; height: number }, p);
    ctx.save();
    if (p.opacity != null && p.opacity < 1) ctx.globalAlpha = p.opacity;
    if (icon.glow) {
      const s = contentRect.width / icon.width;
      ctx.shadowColor = icon.glow.color;
      ctx.shadowBlur = icon.glow.blur * s;
      ctx.shadowOffsetX = 0;
      ctx.shadowOffsetY = 0;
    }
    ctx.drawImage(img, contentRect.x, contentRect.y, contentRect.width, contentRect.height);
    ctx.restore();

    // 名望数字是绝版字体的图片（只有一套金色浮雕版），居中覆盖在横幅上
    const isRenown = p.iconId === 'reward.renown' || p.iconId === 'reward.renown.gold';
    if (isRenown && p.value != null) {
      const renownPath = getRenownAsset(p.value);
      if (renownPath) {
        const renownImg = assets.get(renownPath);
        if (renownImg) {
          const h = renownHeight();
          const target = renownImg as unknown as { width: number; height: number };
          const w = (h * target.width) / target.height;
          ctx.save();
          if (p.opacity != null && p.opacity < 1) ctx.globalAlpha = p.opacity;
          ctx.drawImage(renownImg, p.x + p.width / 2 - w / 2, p.y + p.height / 2 - h / 2, w, h);
          ctx.restore();
          continue;
        }
        warnings.push(`缺少名望数字图：${renownPath}（${p.value}）`);
      } else {
        warnings.push(`名望数字 ${p.value} 缺少图片，已回退到代码绘制`);
      }
    }

    if (p.value != null && p.value !== '') {
      drawNumber(
        ctx,
        p.numberStyle ?? icon.number,
        p.value,
        contentRect.x + contentRect.width / 2,
        contentRect.y + contentRect.height / 2,
        contentRect.width,
      );
    }
  }

  ctx.restore();
  return { warnings };
}

