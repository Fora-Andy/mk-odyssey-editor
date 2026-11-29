/** 共享时机图标绘制：战斗 / 治疗 / 影响力 / 移动力 / 特殊。 */
import type { TimingIcon } from './cards/types';
import { TIMING_ASSET } from './cards/template';

export interface TimingAssetStore {
  get(path: string): unknown;
}

export interface TimingStackLayout {
  x: number;
  y: number;
  box: number;
  gap: number;
}

function drawContained(
  ctx: CanvasRenderingContext2D,
  image: { width: number; height: number },
  cx: number,
  cy: number,
  box: number,
): void {
  const scale = box / Math.max(image.width, image.height);
  const width = image.width * scale;
  const height = image.height * scale;
  ctx.drawImage(image as never, cx - width / 2, cy - height / 2, width, height);
}

export function drawTimingAt(
  ctx: CanvasRenderingContext2D,
  timing: TimingIcon,
  cx: number,
  cy: number,
  box: number,
  assets: TimingAssetStore,
  warnings?: string[],
): void {
  const asset = TIMING_ASSET[timing];
  const image = assets.get(asset) as { width: number; height: number } | undefined;
  if (!image || !image.width || !image.height) {
    warnings?.push(`缺少时机素材：${asset}`);
    return;
  }
  drawContained(ctx, image, cx, cy, box);
}

/** 左上角纵向时机列；按数组顺序从上到下。 */
export function drawTimingStack(
  ctx: CanvasRenderingContext2D,
  timings: readonly TimingIcon[] | undefined,
  layout: TimingStackLayout,
  assets: TimingAssetStore,
  warnings?: string[],
): void {
  for (let index = 0; index < (timings?.length ?? 0); index += 1) {
    const timing = timings![index];
    drawTimingAt(
      ctx,
      timing,
      layout.x + layout.box / 2,
      layout.y + layout.box / 2 + index * (layout.box + layout.gap),
      layout.box,
      assets,
      warnings,
    );
  }
}
