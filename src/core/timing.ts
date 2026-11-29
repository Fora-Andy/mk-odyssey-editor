/** 共享时机图标绘制：回合行动 / 战斗 / 治疗 / 影响力 / 移动力 / 特殊。 */
import type { TimingIcon } from './cards/types';
import { TIMING_ASSET } from './cards/template';

export interface TimingAssetStore {
  get(path: string): unknown;
}

export interface TimingStackLayout {
  x: number;
  y: number;
  /** 纵向列宽；图标按原始尺寸居中，不做缩放。 */
  width: number;
  gap: number;
}

function drawNative(
  ctx: CanvasRenderingContext2D,
  image: { width: number; height: number },
  cx: number,
  cy: number,
): void {
  ctx.drawImage(image as never, cx - image.width / 2, cy - image.height / 2, image.width, image.height);
}

export function drawTimingAt(
  ctx: CanvasRenderingContext2D,
  timing: TimingIcon,
  cx: number,
  cy: number,
  assets: TimingAssetStore,
  warnings?: string[],
): void {
  const asset = TIMING_ASSET[timing];
  const image = assets.get(asset) as { width: number; height: number } | undefined;
  if (!image || !image.width || !image.height) {
    warnings?.push(`缺少时机素材：${asset}`);
    return;
  }
  // 作者卡牌上的时机图标就是素材原始像素尺寸（80×78 等），不能再缩成 54。
  drawNative(ctx, image, cx, cy);
}

/** 左上角纵向时机列；按数组顺序从上到下，每个图标保持素材原始尺寸。 */
export function drawTimingStack(
  ctx: CanvasRenderingContext2D,
  timings: readonly TimingIcon[] | undefined,
  layout: TimingStackLayout,
  assets: TimingAssetStore,
  warnings?: string[],
): void {
  let top = layout.y;
  for (const timing of timings ?? []) {
    const asset = TIMING_ASSET[timing];
    const image = assets.get(asset) as { width: number; height: number } | undefined;
    if (!image || !image.width || !image.height) {
      warnings?.push(`缺少时机素材：${asset}`);
      continue;
    }
    drawTimingAt(
      ctx,
      timing,
      layout.x + layout.width / 2,
      top + image.height / 2,
      assets,
      warnings,
    );
    top += image.height + layout.gap;
  }
}
