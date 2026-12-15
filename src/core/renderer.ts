/** 纯 Canvas 2D 渲染核心：敌人卡（设计画布 461 × 461）。 */

import { getIcon, type IconDef, type NumberStyle } from './icons';
import { getFontLang } from './fonts';
import { ICON_LABEL_EN } from '../ui/i18n';
import { getBakedAsset } from './baked';
import { getRenownAsset, renownHeight } from './renown';
import { CUT_DIAMETER_PX } from './punch';
import { containRect } from './geometry';
import type { EnemyViewModel, Placement } from './types';
import type { DrawOp } from './psd/layers';

export { containRect } from './geometry';

export interface AssetStore {
  get(path: string): CanvasImageSource | undefined;
}

interface RenderResult {
  warnings: string[];
}

type EnemyDrawOp = DrawOp;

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

interface RenderOptions {
  /** 是否绘制底图（默认 true） */
  drawBase?: boolean;
  /** 离屏画布工厂（羽化遮罩需要；浏览器/Node 传入） */
  createCanvas?: (width: number, height: number) => any;
}

function drawBaseArt(
  ctx: CanvasRenderingContext2D,
  vm: EnemyViewModel,
  base: CanvasImageSource,
  size: number,
  createCanvas?: (width: number, height: number) => any,
): void {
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
  if (t && t.feather > 0 && createCanvas) {
    const tmp = createCanvas(size, size);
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
      return;
    }
  }
  ctx.drawImage(base, x, y, w, h);
}

/** 以中心缩放：放置级 renderScale 优先，否则用图标定义里的 renderScale（缺省 1 = 不缩放） */
function scaledPlacement(p: Placement, icon: IconDef | undefined): Placement {
  const scale = p.renderScale ?? icon?.renderScale ?? 1;
  if (scale === 1) return p;
  return {
    ...p,
    x: p.x + (p.width * (1 - scale)) / 2,
    y: p.y + (p.height * (1 - scale)) / 2,
    width: p.width * scale,
    height: p.height * scale,
  };
}
/** 烘焙贴图按整张“图标+数字”画布缩放；不能拿原始图标形状的 visible 尺寸换算。 */
export function bakedIconDrawRect(
  imgW: number,
  imgH: number,
  p: Placement,
  icon: IconDef | undefined,
): { x: number; y: number; width: number; height: number } {
  return containRect({ width: imgW, height: imgH }, scaledPlacement(p, icon));
}

/** 设计画布坐标里的绘制框：留出阴影/发光/数字描边余量 */
function placementBox(placement: Placement, size: number): { x: number; y: number; width: number; height: number } {
  const padding = 72;
  const x = Math.max(0, Math.floor(placement.x - padding));
  const y = Math.max(0, Math.floor(placement.y - padding));
  const right = Math.min(size, Math.ceil(placement.x + placement.width + padding));
  const bottom = Math.min(size, Math.ceil(placement.y + placement.height + padding));
  return { x, y, width: Math.max(0, right - x), height: Math.max(0, bottom - y) };
}

function placementLayerName(placement: Placement, icon: IconDef | undefined): string {
  const english = getFontLang() === 'en';
  const label = icon ? (english ? (ICON_LABEL_EN[icon.id] ?? icon.label) : icon.label) : placement.iconId;
  const value = placement.value ? ` ${placement.value}` : '';
  return english ? `${label}${value} (${placement.key})` : `${label}${value}（${placement.key}）`;
}

/**
 * 把敌人渲染拆成共享 draw-ops：底色 / 底图 / 每个图标一个 op。
 * 数组顺序 = Canvas 从底到顶；`renderEnemy` 与分层 PSD 导出共用同一份。
 */
export function enemyDrawOps(
  vm: EnemyViewModel,
  assets: AssetStore,
  options: RenderOptions = {},
): { ops: EnemyDrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const size = vm.size;
  const ops: EnemyDrawOp[] = [];

  // 底色
  ops.push({
    key: 'background',
    name: '底色',
    group: '底色',
    required: true,
    box: { x: 0, y: 0, width: size, height: size },
    draw: (ctx) => {
      // 残骸：设计区背景用共享渐变图；其余颜色仍用底色填充
      const background = vm.backgroundAsset ? assets.get(vm.backgroundAsset) : undefined;
      if (vm.backgroundAsset && !background) warnings.push(`缺少背景图：${vm.backgroundAsset}`);
      if (background) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(background as never, 0, 0, size, size);
        return;
      }
      ctx.fillStyle = vm.backgroundColor;
      ctx.fillRect(0, 0, size, size);
    },
  });

  // 底图
  if (options.drawBase ?? true) {
    if (vm.baseAssetId) {
      const base = assets.get(vm.baseAssetId);
      if (base) {
        ops.push({
          key: 'base',
          name: '底图',
          group: '底图',
          box: { x: 0, y: 0, width: size, height: size },
          draw: (ctx) => drawBaseArt(ctx, vm, base, size, options.createCanvas),
        });
      } else {
        warnings.push(`缺少底图资产：${vm.baseAssetId}`);
      }
    }
  } else if (vm.baseAssetId) {
    // 预览时手动关闭底图属于显示状态，不是缺素材；不产生警告
  }

  for (const p of vm.placements) {
    const icon = getIcon(p.iconId);
    if (!icon) {
      warnings.push(`缺少图标定义：${p.iconId}（${p.key}）`);
      continue;
    }
    const box = placementBox(p, size);

    // 优先使用 Photoshop 从原智能对象烘焙的“图标+数字”贴图
    const bakedPath = p.skipBaked ? undefined : getBakedAsset(p.iconId, p.value);
    if (bakedPath) {
      const bakedImg = assets.get(bakedPath);
      if (bakedImg) {
        ops.push({
          key: p.key,
          name: placementLayerName(p, icon),
          group: '图标',
          box,
          draw: (ctx) => {
            ctx.save();
            if (p.opacity != null && p.opacity < 1) ctx.globalAlpha = p.opacity;
            // 烘焙贴图是整张“图标+数字”画布（如守卫 208×248），不能再拿原始图标
            // 形状的 visible 尺寸换算，否则会把整张贴图放大好几倍；按 placement 整体缩放。
            const r = bakedIconDrawRect(
              (bakedImg as unknown as { width: number }).width,
              (bakedImg as unknown as { height: number }).height,
              p,
              icon,
            );
            ctx.drawImage(bakedImg, r.x, r.y, r.width, r.height);
            ctx.restore();
          },
        });
        continue;
      }
      warnings.push(`缺少烘焙贴图：${bakedPath}（${p.key}），回退到代码绘制`);
    }

    const img = assets.get(icon.asset);
    if (!img) {
      warnings.push(`缺少图标资产：${icon.asset}（${p.key}）`);
      continue;
    }
    const imgSize = img as unknown as { width: number; height: number };
    // 2026-12-14：带 content 的图标（召唤攻击：为放投影把画布扩大到 108×105）按「本体」对齐，
    // 本体仍落在原来的 92×94 位置，多出来的投影面积允许溢出/被遮挡。
    const contentRect = icon.content
      ? containRect({ width: icon.content.width, height: icon.content.height }, scaledPlacement(p, icon))
      : containRect(imgSize, scaledPlacement(p, icon));

    // 名望数字是绝版字体的图片（只有一套金色浮雕版），居中覆盖在横幅上
    const isRenown = p.iconId === 'reward.renown' || p.iconId === 'reward.renown.gold' || p.iconId === 'reward.renown.wreckage';
    let renownImage: CanvasImageSource | undefined;
    if (isRenown && p.value != null) {
      const renownPath = getRenownAsset(p.value);
      if (renownPath) {
        renownImage = assets.get(renownPath);
        if (!renownImage) warnings.push(`缺少名望数字图：${renownPath}（${p.value}）`);
      } else {
        warnings.push(`名望数字 ${p.value} 缺少图片，已回退到代码绘制`);
      }
    }

    ops.push({
      key: p.key,
      name: placementLayerName(p, icon),
      group: '图标',
      box,
      draw: (ctx) => {
        ctx.save();
        if (p.opacity != null && p.opacity < 1) ctx.globalAlpha = p.opacity;
        if (icon.glow) {
          const s = contentRect.width / (icon.content?.width ?? icon.width);
          ctx.shadowColor = icon.glow.color;
          ctx.shadowBlur = icon.glow.blur * s;
          ctx.shadowOffsetX = 0;
          ctx.shadowOffsetY = 0;
        }
        if (icon.content) {
          const k = contentRect.width / icon.content.width;
          ctx.drawImage(
            img,
            contentRect.x - icon.content.x * k,
            contentRect.y - icon.content.y * k,
            imgSize.width * k,
            imgSize.height * k,
          );
        } else {
          ctx.drawImage(img, contentRect.x, contentRect.y, contentRect.width, contentRect.height);
        }
        ctx.restore();

        if (renownImage && p.value != null) {
          const h = renownHeight();
          const target = renownImage as unknown as { width: number; height: number };
          const w = (h * target.width) / target.height;
          ctx.save();
          if (p.opacity != null && p.opacity < 1) ctx.globalAlpha = p.opacity;
          ctx.drawImage(renownImage, p.x + p.width / 2 - w / 2, p.y + p.height / 2 - h / 2, w, h);
          ctx.restore();
          return;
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
      },
    });
  }

  return { ops, warnings };
}

export function renderEnemy(
  ctx: CanvasRenderingContext2D,
  vm: EnemyViewModel,
  assets: AssetStore,
  options: RenderOptions = {},
): RenderResult {
  const { ops, warnings } = enemyDrawOps(vm, assets, options);
  ctx.save();
  ctx.clearRect(0, 0, vm.size, vm.size);
  for (const op of ops) op.draw(ctx);
  ctx.restore();
  return { warnings };
}
