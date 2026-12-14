/**
 * 敌人分层 PSD（1791×1199 出血页）。
 *
 * 作者 2026-12-06 要求：把召唤板块的分层 PSD 方案也用到全部敌人。
 *  - 页面与现有 JPG「出血页」一致：整页底色 + 圆心圆形敌人内容（裁在 Ø373 内）；
 *  - 底色 / 底图 / 每个图标分别是独立图层；
 *  - `00 模板原图`（`Template-Circle Tiles 1.26.psd` 的隐藏整页 `模板` 层）置顶、正片叠底。
 */

import type { Layer } from 'ag-psd';
import type { EnemyRecord } from './types';
import { COLOR_HEX } from './design';
import { CIRCLE_CUT_CLIP_RADIUS, CIRCLE_TEMPLATE } from './template-bleed';
import { buildEnemyViewModel } from '../types/enemy/adapter';
import { enemyDrawOps, type AssetStore } from './renderer';
import { renderBleedPage } from './render-canvas';
import {
  buildPsdFromOps,
  psdFileName,
  writePsdBytes,
  type BuiltPsd,
  type DrawOp,
  type PsdWriterModule,
} from './psd/layers';
import { localizeLayerLabel } from './psd/layer-labels';

export const ENEMY_PSD_PAGE = {
  width: CIRCLE_TEMPLATE.width,
  height: CIRCLE_TEMPLATE.height,
} as const;
export const ENEMY_TEMPLATE_PAGE_ASSET = 'enemy/template-page.png';
export const ENEMY_TEMPLATE_LAYER_NAME = '00 模板原图';

const ORIGIN = CIRCLE_TEMPLATE.designOrigin;

function circleClip(ctx: CanvasRenderingContext2D): void {
  ctx.beginPath();
  ctx.arc(CIRCLE_TEMPLATE.center.x, CIRCLE_TEMPLATE.center.y, CIRCLE_CUT_CLIP_RADIUS, 0, Math.PI * 2);
  ctx.clip();
}

/** 把设计画布坐标的 draw-op 包成页面坐标：圆裁切 + 平移到圆心 */
function wrapDesignOp(op: DrawOp): DrawOp {
  const box = op.box
    ? {
        x: op.box.x + ORIGIN.x,
        y: op.box.y + ORIGIN.y,
        width: op.box.width,
        height: op.box.height,
      }
    : { x: 0, y: 0, width: ENEMY_PSD_PAGE.width, height: ENEMY_PSD_PAGE.height };
  return {
    ...op,
    box,
    draw: (ctx) => {
      ctx.save();
      circleClip(ctx);
      ctx.translate(ORIGIN.x, ORIGIN.y);
      op.draw(ctx);
      ctx.restore();
    },
  };
}

export interface EnemyPsdBuild extends BuiltPsd {
  warnings: string[];
}

/**
 * 构造敌人 PSD 对象（不写字节）。
 *
 * 布局未标定（且未勾选手工布局）、缺素材、缺模板原图时抛错，绝不生成缺层文件。
 */
export function buildEnemyPsd(record: EnemyRecord, assets: AssetStore, createCanvas: (w: number, h: number) => any): EnemyPsdBuild {
  const { vm, warnings: adapterWarnings } = buildEnemyViewModel(record);
  const issues = vm.layoutIssues ?? [];
  if (issues.length > 0 && record.layoutMode !== 'manual') {
    throw new Error(`PSD 导出中止：未标定布局（${issues.map((issue) => issue.reason).join('；')}）`);
  }

  const template = assets.get(ENEMY_TEMPLATE_PAGE_ASSET) as { width: number; height: number } | undefined;
  if (!template) throw new Error(`PSD 导出中止：缺少模板原图素材（${ENEMY_TEMPLATE_PAGE_ASSET}）`);

  const { ops: designOps, warnings: designWarnings } = enemyDrawOps(vm, assets, { createCanvas });
  const bleed = renderBleedPage(record, assets, createCanvas);
  const warnings = [...new Set([...adapterWarnings, ...designWarnings, ...bleed.warnings])];
  if (warnings.length > 0) {
    throw new Error(`PSD 导出中止：${warnings.join('；')}`);
  }

  const pageBackground: DrawOp = {
    key: 'page-background',
    name: localizeLayerLabel('底色'),
    group: '底色',
    required: true,
    box: { x: 0, y: 0, width: ENEMY_PSD_PAGE.width, height: ENEMY_PSD_PAGE.height },
    draw: (ctx) => {
      ctx.fillStyle = COLOR_HEX[record.color] ?? COLOR_HEX.green;
      ctx.fillRect(0, 0, ENEMY_PSD_PAGE.width, ENEMY_PSD_PAGE.height);
    },
  };

  const ops: DrawOp[] = [
    pageBackground,
    ...designOps.filter((op) => op.key !== 'background').map(wrapDesignOp),
  ];

  const built = buildPsdFromOps({
    width: ENEMY_PSD_PAGE.width,
    height: ENEMY_PSD_PAGE.height,
    ops,
    template: { name: localizeLayerLabel(ENEMY_TEMPLATE_LAYER_NAME), image: template, blendMode: 'multiply' },
    composite: bleed.canvas,
    createCanvas,
  });
  return { ...built, warnings };
}

export function enemyPsdFileName(record: EnemyRecord): string {
  return psdFileName(record.number, record.name, ENEMY_PSD_PAGE.width, ENEMY_PSD_PAGE.height);
}

export function writeEnemyPsd(build: EnemyPsdBuild, module: PsdWriterModule): Uint8Array {
  return writePsdBytes(build, module);
}

/** PSD 里的模板层（测试/报告用） */
export function enemyTemplateLayer(build: EnemyPsdBuild): Layer | undefined {
  return (build.psd.children ?? []).at(-1);
}
