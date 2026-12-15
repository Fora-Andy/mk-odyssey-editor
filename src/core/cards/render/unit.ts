/** 部队卡 draw-ops 与渲染。 */

import { localizePlaceholder } from '../../psd/layer-labels';
import { bodyFont, bodyScale, getFontLang, numeralFont, titleFont, titleScale } from '../../fonts';
import type { DrawOp, PsdTextSpec } from '../../psd/layers';
import { psBodyFont, psCardNumberFont, psNumeralFont, psTitleFont } from '../../psd/text';
import {
  PORTRAIT_SIZE,
  UNIT_ACTION_LABEL,
  UNIT_ACTION_LAYOUT,
  UNIT_ARMOUR_BOX,
  UNIT_ART_FADE,
  UNIT_EFFECT_DIVIDER,
  UNIT_LAYOUT,
  UNIT_MAGIC_BG,
  UNIT_MAGIC_BG_FADE,
  UNIT_MAGIC_LABEL,
  UNIT_MAGIC_LAYOUT,
  UNIT_PRICE_LAYOUT,
  UNIT_PSD_ASSET,
  UNIT_PSD_LAYOUT,
  UNIT_RECRUIT_LAYOUT,
  UNIT_RESISTANCE_LABEL,
  UNIT_STATUS_LABEL,
  UNIT_STATUS_MAX,
  UNIT_TIER_FRAME,
  enemyArmourAsset,
  levelBadgeAsset,
  unitActionAsset,
  unitArmourDrawRect,
  unitEffectTextColumn,
  unitMagicAsset,
  unitMagicBgAsset,
  unitPriceAsset,
  unitRecruitAsset,
  unitRecruitRects,
  unitResistanceRects,
  unitStatusMarkerLayers,
} from '../template';
import {
  drawCenteredText,
  drawDivider,
  drawLeftText,
  drawParchment,
  drawPlaceholderArt,
  measureCenteredText,
  measureLeftText,
  readableOn,
  shade,
  shieldPath,
  strokeRoundRect,
} from '../draw';
import { layoutUnitEffects, unitEffectEntries, unitMagicBgBands } from '../unit-effects';
import { drawHighlightRect, HIGHLIGHT_STYLE } from '../highlight';
import { richTextLineBoxes, richTextRects } from '../inline-icons';
import type { UnitRecord } from '../types';
import { drawFrame, paddedBox, PAGE_FULL_BOX } from './shared';
import type { CanvasFactory, CardAssetStore, CardRenderResult } from './shared';

function drawUnitBanner(ctx: CanvasRenderingContext2D, metal: string): void {
  const { x, y, width, height } = UNIT_LAYOUT.banner;
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(x + width / 2, y);
  ctx.lineTo(x + width, y + 26);
  ctx.lineTo(x + width, y + height - 30);
  ctx.lineTo(x + width / 2, y + height);
  ctx.lineTo(x, y + height - 30);
  ctx.lineTo(x, y + 26);
  ctx.closePath();
  const gradient = ctx.createLinearGradient(x, y, x + width, y);
  gradient.addColorStop(0, shade(metal, -0.2));
  gradient.addColorStop(0.45, shade(metal, 0.18));
  gradient.addColorStop(1, shade(metal, -0.28));
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,24,18,0.75)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 房屋图标（占位）
  const cx = x + width / 2;
  const cy = y + height - 66;
  ctx.fillStyle = 'rgba(28,24,20,0.75)';
  ctx.beginPath();
  ctx.moveTo(cx - 18, cy);
  ctx.lineTo(cx, cy - 16);
  ctx.lineTo(cx + 18, cy);
  ctx.lineTo(cx + 12, cy);
  ctx.lineTo(cx + 12, cy + 18);
  ctx.lineTo(cx - 12, cy + 18);
  ctx.lineTo(cx - 12, cy);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawUnitDefenceShield(ctx: CanvasRenderingContext2D, metal: string): void {
  const { x, y, radius } = UNIT_LAYOUT.defence;
  ctx.save();
  shieldPath(ctx, x, y, radius * 1.45, radius * 1.85);
  const gradient = ctx.createLinearGradient(x - radius, y - radius, x + radius, y + radius);
  gradient.addColorStop(0, shade(metal, 0.12));
  gradient.addColorStop(1, shade(metal, -0.3));
  ctx.fillStyle = gradient;
  ctx.fill();
  ctx.strokeStyle = 'rgba(30,24,18,0.8)';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();
}

function drawUnitDefenceNumber(ctx: CanvasRenderingContext2D, value: number, metal: string): void {
  const { x, y, radius } = UNIT_LAYOUT.defence;
  ctx.save();
  ctx.fillStyle = readableOn(metal);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `700 ${Math.round(radius * 0.95)}px ${numeralFont()}`;
  ctx.fillText(String(value), x, y + 2);
  ctx.restore();
}

/**
 * 部队插画：铺满全卡，按作者标题牌中线（UNIT_ART_FADE）向下淡出；
 * 之后由 PSD 牌框的羊皮纸盖住下半部，和行动卡同一套渐隐做法。
 */
function drawFadedUnitArt(
  ctx: CanvasRenderingContext2D,
  record: UnitRecord,
  assets: CardAssetStore | undefined,
  createCanvas: CanvasFactory,
  warnings: string[],
): boolean {
  const art = assets?.get(record.art?.assetId ?? '') as { width: number; height: number } | undefined;
  if (!art || !art.width || !art.height) {
    if (record.art?.assetId) warnings.push(`缺少插画资产：${record.art.assetId}`);
    return false;
  }
  const scale = record.art?.scale ?? 1;
  const offsetX = record.art?.offsetX ?? 0;
  const offsetY = record.art?.offsetY ?? 0;
  const cover = Math.max(PORTRAIT_SIZE.width / art.width, PORTRAIT_SIZE.height / art.height) * scale;
  const width = art.width * cover;
  const height = art.height * cover;
  const layer = createCanvas(PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
  lctx.drawImage(
    art as never,
    (PORTRAIT_SIZE.width - width) / 2 + offsetX,
    (PORTRAIT_SIZE.height - height) / 2 + offsetY,
    width,
    height,
  );
  const mask = createCanvas(PORTRAIT_SIZE.width, PORTRAIT_SIZE.height);
  const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
  const { start, end } = UNIT_ART_FADE;
  mctx.fillStyle = '#000';
  mctx.fillRect(0, 0, PORTRAIT_SIZE.width, start);
  const gradient = mctx.createLinearGradient(0, start, 0, end);
  gradient.addColorStop(0, 'rgba(0,0,0,1)');
  gradient.addColorStop(1, 'rgba(0,0,0,0)');
  mctx.fillStyle = gradient;
  mctx.fillRect(0, start, PORTRAIT_SIZE.width, end - start);
  lctx.globalCompositeOperation = 'destination-in';
  lctx.drawImage(mask as never, 0, 0);
  lctx.globalCompositeOperation = 'source-over';
  ctx.drawImage(layer, 0, 0);
  return true;
}
/**
 * 作者 `影响力价格` 组：1–9 用 `single` 居中大数字；10–99 用 `tens` + `units`。
 * 每个数字按 PSD 图层 left/top 原样绘制，不做缩放或重新居中。
 */
function unitPricePaths(cost: number): string[] {
  if (!Number.isInteger(cost) || cost < 1 || cost > 99) return [];
  if (cost < 10) return [unitPriceAsset('single', cost)];
  return [unitPriceAsset('tens', Math.floor(cost / 10)), unitPriceAsset('units', cost % 10)];
}

function drawUnitPrice(
  ctx: CanvasRenderingContext2D,
  cost: number,
  get: (path: string) => { width: number; height: number } | undefined,
): boolean {
  const paths = unitPricePaths(cost);
  if (paths.length === 0) return false;
  const drawPart = (part: 'single' | 'tens' | 'units', digit: number): boolean => {
    const rect = UNIT_PRICE_LAYOUT[part][String(digit)];
    const image = get(unitPriceAsset(part, digit));
    if (!rect || !image) return false;
    ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height);
    return true;
  };
  if (cost < 10) return drawPart('single', cost);
  return drawPart('tens', Math.floor(cost / 10)) && drawPart('units', cost % 10);
}

/**
 * 部队抗性：普通渲染与 PSD 导出共用；每枚图标独立成层，便于后续编辑。
 * 层叠顺序：越早出现的抗性越在上层（中间 → 左 → 右）。draw-ops 与 PSD `children`
 * 都是「从底到顶」，所以这里要倒序 push：先右、再左、最后中。
 */
function unitResistanceOps(record: UnitRecord, assets?: CardAssetStore): { ops: DrawOp[]; warnings: string[] } {
  const ops: DrawOp[] = [];
  const warnings: string[] = [];
  const useEnglish = getFontLang() === 'en';
  for (const rect of [...unitResistanceRects(record.resistances ?? [])].reverse()) {
    const image = assets?.get(rect.asset) as { width: number; height: number } | undefined;
    if (!image) {
      warnings.push(`缺少部队抗性素材：${rect.asset}`);
      continue;
    }
    const label = UNIT_RESISTANCE_LABEL[rect.id];
    ops.push({
      key: `resistance.${rect.id}`,
      name: useEnglish ? label.en : `抗性·${label.zh}`,
      group: '抗性',
      box: paddedBox(rect, 4),
      draw: (ctx) => ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height),
    });
  }
  return { ops, warnings };
}

/**
 * 2026-12-06：作者新部队 PSD（`新部队/新基础部队.psd`）的完整图层版式。
 * 背景 / 牌框 / 费用 / 护甲 / 等级五层都是 822×1122 整张画布，按 PSD 坐标 1:1 叠放；
 * 文字（标题、正文、编号）由编辑器动态绘制，费用数字用作者 2026-12-08 新增的
 * `影响力价格` 组（1–9 单数字 / 10–99 十位+个位）叠加在费用徽章的人头上。
 */
function unitPsdCardOps(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { ops: DrawOp[]; warnings: string[] } {
  const warnings: string[] = [];
  const ops: DrawOp[] = [];
  const useEnglish = getFontLang() === 'en';
  const get = (path: string) => assets?.get(path) as { width: number; height: number } | undefined;
  const measureCanvas = createCanvas(8, 8);
  const measureCtx = measureCanvas.getContext('2d') as CanvasRenderingContext2D;

  // 正文分段要**先算**：魔力底色色带以效果分割线为界，和正文/分割线共用同一份布局
  const text = UNIT_PSD_LAYOUT.text;
  const effectEntries = unitEffectEntries(record);
  const effects = effectEntries.map((entry) => entry.text);
  const effectColumns = effectEntries.map((entry) => unitEffectTextColumn(entry));
  const bodyLayout = layoutUnitEffects(effects.length > 0 ? effects : [localizePlaceholder('部队能力文字（占位）')], {
    width: (index) => effectColumns[index]?.width ?? text.width,
    left: (index) => effectColumns[index]?.left ?? text.x,
    top: text.y,
    maxHeight: text.height,
    startSize: Math.round(26 * bodyScale()),
    startLineHeight: Math.round(35 * bodyScale()),
    dividerHeight: UNIT_EFFECT_DIVIDER.height,
    measure: (value, size) => {
      measureCtx.font = `400 ${size}px ${bodyFont()}`;
      return measureCtx.measureText(value).width;
    },
  });

  const background = UNIT_PSD_ASSET.background[record.tier];
  const frameAsset = UNIT_PSD_ASSET.frame[record.tier];
  ops.push({
    key: 'psd-bg',
    name: '部队背景（PSD）',
    group: '牌框',
    required: true,
    box: PAGE_FULL_BOX,
    draw: (ctx) => {
      const image = get(background);
      if (!image) {
        warnings.push(`缺少部队图层：${background}`);
        return;
      }
      ctx.drawImage(image as never, 0, 0);
    },
  });
  if (record.art?.assetId) {
    ops.push({
      key: 'art',
      name: '插画',
      group: '插画',
      box: PAGE_FULL_BOX,
      draw: (ctx) => {
        if (!drawFadedUnitArt(ctx, record, assets, createCanvas, warnings)) {
          warnings.push(`缺少插画资产：${record.art?.assetId}`);
        }
      },
    });
  }
  ops.push({
    key: 'psd-frame',
    name: '部队牌框（PSD）',
    group: '牌框',
    required: true,
    box: PAGE_FULL_BOX,
    draw: (ctx) => {
      for (const path of [frameAsset, UNIT_PSD_ASSET.cost[record.tier], UNIT_PSD_ASSET.level[record.level]]) {
        const image = get(path);
        if (!image) {
          warnings.push(`缺少部队图层：${path}`);
          continue;
        }
        ctx.drawImage(image as never, 0, 0);
      }
    },
  });

  // 2026-12-13：效果魔力底色。每条选了魔力的效果，用它所在的纵向色带整块换底。
  // 色带边界 = 第一条取对话框顶、最后一条取对话框底，中间以**效果分割线中心**为界，
  // 所以「只有一条效果」时整块对话框都会被铺满（= 作者的单一效果样张）。
  //
  // 渐隐：上一条在分割线前 fade 内淡出、下一条向上多铺 fade 当不透明底，
  // 因此**必须从下往上画**（后画的盖住先画的），否则下一条的实心区会盖掉上一条的渐隐。
  const magicFlags = effectEntries.map((entry) => Boolean(entry.magic));
  const magicBands = unitMagicBgBands(
    bodyLayout,
    UNIT_MAGIC_BG.box,
    magicFlags,
    UNIT_MAGIC_BG_FADE.length,
    UNIT_MAGIC_BG_FADE.maxRatio,
  );
  let magicBandCount = 0;
  for (let index = effectEntries.length - 1; index >= 0; index -= 1) {
    const entry = effectEntries[index];
    if (!entry.magic) continue;
    const band = magicBands[index];
    if (!band) continue;
    const path = unitMagicBgAsset(entry.magic);
    const image = get(path);
    if (!image) {
      warnings.push(`缺少魔力底色素材：${path}`);
      continue;
    }
    magicBandCount += 1;
    const drawTop = band.drawTop;
    const bandHeight = Math.max(1, Math.ceil(band.drawBottom - band.drawTop));
    ops.push({
      key: `magic-bg.${index}`,
      name: useEnglish
        ? `Magic background ${UNIT_MAGIC_LABEL[entry.magic].en} (effect ${index + 1})`
        : `魔力底色 ${UNIT_MAGIC_LABEL[entry.magic].zh}（效果 ${index + 1}）`,
      group: '魔力底色',
      box: { x: 0, y: drawTop, width: PAGE_FULL_BOX.width, height: bandHeight },
      draw: (ctx) => {
        // 与插画渐隐同一套做法：先画纹理，再用「实心区 + 线性渐变」的 mask 做 destination-in
        const layer = createCanvas(PAGE_FULL_BOX.width, bandHeight);
        const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
        lctx.drawImage(image as never, 0, -drawTop);
        if (band.fadeIn || band.fadeOut) {
          const local = (y: number) => y - drawTop;
          const mask = createCanvas(PAGE_FULL_BOX.width, bandHeight);
          const mctx = mask.getContext('2d') as CanvasRenderingContext2D;
          mctx.fillStyle = '#000';
          const solidStart = band.fadeIn ? band.fadeIn.end : drawTop;
          const solidEnd = band.fadeOut ? band.fadeOut.start : band.drawBottom;
          if (solidEnd > solidStart) {
            mctx.fillRect(0, local(solidStart), PAGE_FULL_BOX.width, solidEnd - solidStart);
          }
          if (band.fadeIn && band.fadeIn.end > band.fadeIn.start) {
            const gradient = mctx.createLinearGradient(
              0, local(band.fadeIn.start),
              0, local(band.fadeIn.end),
            );
            gradient.addColorStop(0, 'rgba(0,0,0,0)');
            gradient.addColorStop(1, 'rgba(0,0,0,1)');
            mctx.fillStyle = gradient;
            mctx.fillRect(
              0, local(band.fadeIn.start),
              PAGE_FULL_BOX.width, band.fadeIn.end - band.fadeIn.start,
            );
          }
          if (band.fadeOut && band.fadeOut.end > band.fadeOut.start) {
            const gradient = mctx.createLinearGradient(
              0, local(band.fadeOut.start),
              0, local(band.fadeOut.end),
            );
            gradient.addColorStop(0, 'rgba(0,0,0,1)');
            gradient.addColorStop(1, 'rgba(0,0,0,0)');
            mctx.fillStyle = gradient;
            mctx.fillRect(
              0, local(band.fadeOut.start),
              PAGE_FULL_BOX.width, band.fadeOut.end - band.fadeOut.start,
            );
          }
          lctx.globalCompositeOperation = 'destination-in';
          lctx.drawImage(mask as never, 0, 0);
          lctx.globalCompositeOperation = 'source-over';
        }
        ctx.drawImage(layer as never, 0, drawTop);
      },
    });
  }
  // 底色盖住了牌框里的装饰（藤蔓 / 标题牌 / 横幅），按作者 `普通部队 拷贝` 的镂空把本 tier 牌框盖回去
  if (magicBandCount > 0) {
    const ornamentPath = UNIT_MAGIC_BG.ornaments;
    const ornamentMask = get(ornamentPath);
    if (!ornamentMask) {
      warnings.push(`缺少牌框装饰镂空素材：${ornamentPath}`);
    } else {
      ops.push({
        key: 'magic-bg-ornaments',
        name: '牌框装饰覆盖',
        group: '魔力底色',
        required: true,
        box: PAGE_FULL_BOX,
        draw: (ctx) => {
          const frame = get(frameAsset);
          if (!frame) {
            warnings.push(`缺少部队图层：${frameAsset}`);
            return;
          }
          const layer = createCanvas(PAGE_FULL_BOX.width, PAGE_FULL_BOX.height);
          const lctx = layer.getContext('2d') as CanvasRenderingContext2D;
          lctx.drawImage(frame as never, 0, 0);
          lctx.globalCompositeOperation = 'destination-in';
          lctx.drawImage(ornamentMask as never, 0, 0);
          lctx.globalCompositeOperation = 'source-over';
          ctx.drawImage(layer as never, 0, 0);
        },
      });
    }
  }

  // 招募地点：实心形状限制在竖幅安全区，纵向槽位由 unitRecruitRects 统一计算
  const recruitIds = (record.recruits ?? []).slice(0, UNIT_RECRUIT_LAYOUT.max);
  if (recruitIds.length > 0) {
    const rects = unitRecruitRects(recruitIds, record.tier);
    const missing = rects.filter((rect) => !get(unitRecruitAsset(rect.id)));
    for (const rect of missing) warnings.push(`缺少招募地点素材：${unitRecruitAsset(rect.id)}`);
    if (missing.length < rects.length) {
      const minX = Math.min(...rects.map((r) => r.x));
      const minY = Math.min(...rects.map((r) => r.y));
      const maxX = Math.max(...rects.map((r) => r.x + r.width));
      const maxY = Math.max(...rects.map((r) => r.y + r.height));
      ops.push({
        key: 'recruits',
        name: '招募地点',
        group: '招募地点',
        box: { x: minX - 4, y: minY - 4, width: maxX - minX + 8, height: maxY - minY + 8 },
        draw: (ctx) => {
          for (const rect of rects) {
            const image = get(unitRecruitAsset(rect.id));
            if (!image) continue;
            ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height);
          }
        },
      });
    }
  }

  const armourValue = record.armour ?? record.defence ?? 0;
  ops.push({
    key: 'armour',
    name: '护甲',
    group: '护甲',
    box: {
      x: UNIT_ARMOUR_BOX.x - 30,
      y: UNIT_ARMOUR_BOX.y - 30,
      width: UNIT_ARMOUR_BOX.width + 60,
      height: UNIT_ARMOUR_BOX.height + 60,
    },
    draw: (ctx) => {
      const armourRect = unitArmourDrawRect();
      const enemyArmour = armourValue >= 1 && armourValue <= 29 ? get(enemyArmourAsset(armourValue)) : undefined;
      if (enemyArmour) {
        ctx.drawImage(enemyArmour as never, armourRect.x, armourRect.y, armourRect.width, armourRect.height);
        return;
      }
      const psdArmour = get(UNIT_PSD_ASSET.armour);
      if (psdArmour) {
        ctx.drawImage(psdArmour as never, 0, 0);
        return;
      }
      warnings.push(`缺少护甲图：${armourValue}`);
    },
  });

  // 抗性画在护甲之后：按作者 PSD「护甲」组的 3 个绝对槽位（中/左/右）叠放。
  const psdResistances = unitResistanceOps(record, assets);
  ops.push(...psdResistances.ops);
  warnings.push(...psdResistances.warnings);

  const cost = UNIT_PSD_LAYOUT.cost;
  const pricePaths = unitPricePaths(record.cost);
  const priceMissing = pricePaths.filter((path) => !get(path));
  const usePrice = pricePaths.length > 0 && priceMissing.length === 0;
  if (!usePrice) {
    if (pricePaths.length === 0) warnings.push(`费用 ${record.cost} 不在 1–99 的影响力价格范围`);
    else warnings.push(`缺少影响力价格素材：${priceMissing.join('、')}`);
  }
  ops.push({
    key: 'cost',
    name: '费用',
    group: '费用与等级',
    box: { x: 60, y: 70, width: 100, height: 110 },
    draw: (ctx) => {
      if (usePrice && drawUnitPrice(ctx, record.cost, get)) return;
      // 素材缺失 / 非法费用时才回退到代码文字，保证仍能看到数值
      ctx.save();
      ctx.fillStyle = '#f4efe2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 52px ${numeralFont()}`;
      ctx.fillText(String(record.cost), cost.x, cost.y + 2);
      ctx.restore();
    },
  });

  // 2026-12-14 特殊标记可多选：第 1 枚用固定坐标，之后往右排（纵坐标仍各自固定）
  const statusMarkers = (record.statusMarkers ?? (record.statusMarker ? [record.statusMarker] : [])).slice(0, UNIT_STATUS_MAX);
  if (statusMarkers.length > 0) {
    const layers = unitStatusMarkerLayers(statusMarkers, record.tier);
    layers.forEach((layer, index) => {
      const marker = statusMarkers[index];
      const image = get(layer.asset);
      if (!image) {
        warnings.push(`缺少部队特殊标记素材：${layer.asset}`);
        return;
      }
      ops.push({
        key: index === 0 ? 'status-marker' : `status-marker.${index}`,
        name: useEnglish ? UNIT_STATUS_LABEL[marker].en : UNIT_STATUS_LABEL[marker].zh,
        group: '费用与等级',
        box: { x: layer.x - 4, y: layer.y - 4, width: layer.width + 8, height: layer.height + 8 },
        draw: (ctx) => {
          ctx.drawImage(image as never, layer.x, layer.y, layer.width, layer.height);
        },
      });
    });
  }

  const title = UNIT_PSD_LAYOUT.title;
  // 2026-12-14 与其它卡牌统一：标题字号 42（原来 34 会在标题牌里显得小一圈）。
  // 标题牌只有 50 高，而 drawCenteredText 的换行约束是 lineHeight=1.38×字号，
  // 所以这里用一个更高的绘制框（以牌面中心为基准）保住 42 号字不被自动缩小。
  const unitTitleSize = Math.round(42 * titleScale());
  ops.push({
    key: 'title',
    name: '标题',
    group: '标题',
    box: { x: title.x + 10, y: title.y + 4, width: title.width - 20, height: title.height - 8 },
    text: {
      content: record.title,
      fontName: psTitleFont(),
      fontSize: unitTitleSize,
      lineHeight: Math.round(unitTitleSize * 1.2),
      color: '#2b2118',
      align: 'center',
      anchorX: title.x + title.width / 2,
      anchorY: title.y + title.height / 2 + unitTitleSize * 0.36,
      fauxBold: getFontLang() === 'zh',
    },
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.title,
        title.x + title.width / 2,
        title.y + title.height / 2 - 32,
        title.width - 20,
        64,
        titleFont(),
        '#2b2118',
        unitTitleSize,
        unitTitleSize,
        getFontLang() === 'zh' ? '400' : '700',
        { boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  const bodyContent = bodyLayout.effects.map((effect) => effect.text).join('\n\n');
  const dividerMissing = bodyLayout.dividers.length > 0 && !get(UNIT_EFFECT_DIVIDER.asset);
  if (dividerMissing) warnings.push(`缺少效果分割线素材：${UNIT_EFFECT_DIVIDER.asset}`);
  ops.push({
    key: 'body',
    name: '正文',
    group: '正文',
    box: { x: text.x - 10, y: text.y - 10, width: text.width + 20, height: text.height + 40 },
    text: {
      content: bodyContent,
      fontName: psBodyFont(),
      fontSize: bodyLayout.fontSize,
      lineHeight: bodyLayout.lineHeight,
      color: '#2a2119',
      align: 'left',
      anchorX: text.x,
      anchorY: bodyLayout.effects[0].top + bodyLayout.lineHeight / 2 + bodyLayout.fontSize * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      const highlights = (record.highlights ?? []).filter((highlight) => highlight.field === 'bodyText');
      bodyLayout.effects.forEach((effect, paragraphIndex) => {
        const size = bodyLayout.fontSize;
        const baseLineHeight = bodyLayout.lineHeight;
        const lineBoxes = richTextLineBoxes(effect.layout, baseLineHeight);
        ctx.font = `400 ${size}px ${bodyFont()}`;
        ctx.fillStyle = '#2a2119';
        ctx.imageSmoothingQuality = 'high';
        for (const highlight of highlights) {
          if (highlight.paragraph !== paragraphIndex) continue;
          const rects = richTextRects(effect.layout, highlight.start, highlight.end, {
            left: effect.left,
            top: effect.top,
            lineHeight: baseLineHeight,
            lineBoxes,
            fontSize: size,
            padX: HIGHLIGHT_STYLE.padX,
          });
          for (const rect of rects) {
            if (rect.width > 0) drawHighlightRect(ctx, rect);
          }
        }
        effect.layout.lines.forEach((line, lineIndex) => {
          const lineBox = lineBoxes[lineIndex];
          const lineTop = effect.top + lineBox.top;
          for (const item of line.items) {
            if (item.kind === 'text') {
              ctx.fillText(item.text, effect.left + item.x, lineTop + lineBox.height / 2);
              continue;
            }
            if (!item.icon) continue;
            const image = get(item.icon.asset);
            if (!image) {
              warnings.push(`缺少行内图标：${item.icon.asset}`);
              continue;
            }
            ctx.drawImage(
              image as never,
              effect.left + item.x,
              lineTop + (lineBox.height - effect.layout.iconHeight) / 2,
              item.width,
              effect.layout.iconHeight,
            );
          }
        });
      });
      ctx.restore();
    },
  });
  if (bodyLayout.dividers.length > 0) {
    const divider = get(UNIT_EFFECT_DIVIDER.asset);
    if (divider) {
      bodyLayout.dividers.forEach((position, index) => {
        ops.push({
          key: `effect-divider.${index}`,
          name: useEnglish ? `Effect divider ${index + 1}` : `效果分割线 ${index + 1}`,
          group: '正文',
          box: {
            x: UNIT_EFFECT_DIVIDER.x - 4,
            y: position.y - 4,
            width: UNIT_EFFECT_DIVIDER.width + 8,
            height: UNIT_EFFECT_DIVIDER.height + 8,
          },
          draw: (ctx) => {
            ctx.drawImage(
              divider as never,
              UNIT_EFFECT_DIVIDER.x,
              position.y,
              UNIT_EFFECT_DIVIDER.width,
              UNIT_EFFECT_DIVIDER.height,
            );
          },
        });
      });
    }
  }

  // 2026-12-09：每条效果的魔力图标；x 固定，y 取该效果文字块的正中心
  effectEntries.forEach((entry, index) => {
    if (!entry.magic) return;
    const effect = bodyLayout.effects[index];
    if (!effect) return;
    const image = get(unitMagicAsset(entry.magic));
    if (!image) {
      warnings.push(`缺少魔力素材：${unitMagicAsset(entry.magic)}`);
      return;
    }
    const y = effect.regionTop + effect.regionHeight / 2 - UNIT_MAGIC_LAYOUT.height / 2;
    ops.push({
      key: `magic.${index}`,
      name: useEnglish
        ? `Magic ${UNIT_MAGIC_LABEL[entry.magic].en} (effect ${index + 1})`
        : `魔力 ${UNIT_MAGIC_LABEL[entry.magic].zh}（效果 ${index + 1}）`,
      group: '正文',
      box: {
        x: UNIT_MAGIC_LAYOUT.x - 4,
        y: y - 4,
        width: UNIT_MAGIC_LAYOUT.width + 8,
        height: UNIT_MAGIC_LAYOUT.height + 8,
      },
      draw: (ctx) => {
        ctx.drawImage(
          image as never,
          UNIT_MAGIC_LAYOUT.x,
          y,
          UNIT_MAGIC_LAYOUT.width,
          UNIT_MAGIC_LAYOUT.height,
        );
      },
    });
  });

  // 2026-12-14 晚：每条效果的行动图标；x 用 PSD 固定值，y 与魔力图标一样取该效果区域中心。
  // 放在魔力图标之后入栈，二者重叠时行动图标在上层。
  effectEntries.forEach((entry, index) => {
    if (!entry.action) return;
    const effect = bodyLayout.effects[index];
    if (!effect) return;
    const layer = UNIT_ACTION_LAYOUT[entry.action];
    const image = get(unitActionAsset(entry.action));
    if (!image) {
      warnings.push(`缺少行动图标素材：${layer.asset}`);
      return;
    }
    const y = effect.regionTop + effect.regionHeight / 2 - layer.height / 2;
    ops.push({
      key: `action.${index}`,
      name: useEnglish
        ? `Action ${UNIT_ACTION_LABEL[entry.action].en} (effect ${index + 1})`
        : `行动 ${UNIT_ACTION_LABEL[entry.action].zh}（效果 ${index + 1}）`,
      group: '正文',
      box: {
        x: layer.x - 4,
        y: y - 4,
        width: layer.width + 8,
        height: layer.height + 8,
      },
      draw: (ctx) => {
        ctx.drawImage(image as never, layer.x, y, layer.width, layer.height);
      },
    });
  });

  const number = UNIT_PSD_LAYOUT.number;
  ops.push({
    key: 'number',
    name: '编号',
    group: '编号',
    box: { x: number.x - 100, y: number.y - 24, width: 110, height: 48 },
    text: {
      content: record.number,
      fontName: psCardNumberFont(),
      fontSize: 16,
      lineHeight: 21,
      color: 'rgba(240, 226, 190, 0.7)',
      align: 'right',
      anchorX: number.x,
      anchorY: number.y + 16 * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
      ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(record.number, number.x, number.y);
      ctx.restore();
    },
  });

  return { ops, warnings };
}

/** 部队卡的共享 draw-ops：牌框 / 插画 / 费用与等级 / 横幅与防御 / 标题 / 正文 / 编号。 */
export function unitCardOps(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): { ops: DrawOp[]; warnings: string[] } {
  // 作者新部队 PSD 的图层就位后走 PSD 版式；缺素材时退回程序绘制，保证旧测试/离线可用。
  if (assets?.get(UNIT_PSD_ASSET.background[record.tier]) && assets?.get(UNIT_PSD_ASSET.frame[record.tier])) {
    return unitPsdCardOps(record, createCanvas, assets);
  }
  const warnings: string[] = [];
  const ops: DrawOp[] = [];
  const frame = UNIT_TIER_FRAME[record.tier];

  ops.push({
    key: 'frame',
    name: '牌框',
    group: '牌框',
    required: true,
    box: PAGE_FULL_BOX,
    draw: (ctx) =>
      drawFrame(
        ctx,
        822,
        1122,
        record.tier === 'advanced' ? '#2a2218' : '#23262b',
        frame.edge,
        frame.metal,
      ),
  });

  ops.push({
    key: 'art',
    name: '插画占位',
    group: '插画',
    box: paddedBox(UNIT_LAYOUT.art, 4),
    draw: (ctx) =>
      drawPlaceholderArt(
        ctx,
        UNIT_LAYOUT.art.x,
        UNIT_LAYOUT.art.y,
        UNIT_LAYOUT.art.width,
        UNIT_LAYOUT.art.height,
        UNIT_LAYOUT.art.radius,
        record.tier === 'advanced' ? '#6d5626' : '#445064',
        localizePlaceholder(record.tier === 'advanced' ? '精英部队插画占位' : '普通部队插画占位'),
      ),
  });

  // 费用圆（圆底与数字拆层，数字是可编辑文本层）
  const cost = UNIT_LAYOUT.cost;
  ops.push({
    key: 'cost-circle',
    name: '费用底',
    group: '费用与等级',
    box: { x: cost.x - cost.radius - 12, y: cost.y - cost.radius - 12, width: cost.radius * 2 + 24, height: cost.radius * 2 + 24 },
    draw: (ctx) => {
      ctx.save();
      const costGradient = ctx.createRadialGradient(cost.x - 16, cost.y - 16, 8, cost.x, cost.y, cost.radius);
      costGradient.addColorStop(0, '#3b3a36');
      costGradient.addColorStop(1, '#141312');
      ctx.fillStyle = costGradient;
      ctx.beginPath();
      ctx.arc(cost.x, cost.y, cost.radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = frame.metal;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(cost.x, cost.y, cost.radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.25)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cost.x, cost.y, cost.radius - 9, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    },
  });
  ops.push({
    key: 'cost',
    name: '费用',
    group: '费用与等级',
    box: { x: cost.x - 70, y: cost.y - 50, width: 140, height: 100 },
    text: {
      content: String(record.cost),
      fontName: psNumeralFont(),
      fontSize: 58,
      lineHeight: 70,
      color: '#f4efe2',
      align: 'center',
      anchorX: cost.x,
      anchorY: cost.y + 3 + 58 * 0.36,
      fauxBold: true,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = '#f4efe2';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = `700 58px ${numeralFont()}`;
      ctx.fillText(String(record.cost), cost.x, cost.y + 3);
      ctx.restore();
    },
  });

  // 等级：使用作者官方 I–V 角标，按原生比例绘制，不拉伸成方形
  const levelAsset = levelBadgeAsset(record.level);
  const levelImage = assets?.get(levelAsset) as { width: number; height: number } | undefined;
  if (levelImage && levelImage.width > 0 && levelImage.height > 0) {
    ops.push({
      key: 'level',
      name: '等级',
      group: '费用与等级',
      box: {
        x: UNIT_LAYOUT.level.x - UNIT_LAYOUT.level.maxWidth / 2 - 10,
        y: UNIT_LAYOUT.level.y - UNIT_LAYOUT.level.height / 2 - 10,
        width: UNIT_LAYOUT.level.maxWidth + 20,
        height: UNIT_LAYOUT.level.height + 20,
      },
      draw: (ctx) => {
        const scale = UNIT_LAYOUT.level.height / levelImage.height;
        const w = levelImage.width * scale;
        const h = levelImage.height * scale;
        ctx.drawImage(
          levelImage as never,
          UNIT_LAYOUT.level.x - w / 2,
          UNIT_LAYOUT.level.y - h / 2,
          w,
          h,
        );
      },
    });
  } else {
    warnings.push(`缺少部队等级角标：${levelAsset}`);
  }

  ops.push({
    key: 'banner',
    name: '横幅',
    group: '横幅与防御',
    box: paddedBox(UNIT_LAYOUT.banner, 4),
    draw: (ctx) => drawUnitBanner(ctx, frame.metal),
  });
  // 招募地点：普通渲染与 PSD 导出共用同一套竖幅安全区和固定槽位
  {
    const recruitIds = (record.recruits ?? []).slice(0, UNIT_RECRUIT_LAYOUT.max);
    if (recruitIds.length > 0) {
      const rects = unitRecruitRects(recruitIds, record.tier);
      const missing = rects.filter((rect) => !assets?.get(unitRecruitAsset(rect.id)));
      for (const rect of missing) warnings.push(`缺少招募地点素材：${unitRecruitAsset(rect.id)}`);
      if (missing.length < rects.length) {
        const minX = Math.min(...rects.map((r) => r.x));
        const minY = Math.min(...rects.map((r) => r.y));
        const maxX = Math.max(...rects.map((r) => r.x + r.width));
        const maxY = Math.max(...rects.map((r) => r.y + r.height));
        ops.push({
          key: 'recruits',
          name: '招募地点',
          group: '招募地点',
          box: { x: minX - 4, y: minY - 4, width: maxX - minX + 8, height: maxY - minY + 8 },
          draw: (ctx) => {
            for (const rect of rects) {
              const image = assets?.get(unitRecruitAsset(rect.id));
              if (!image) continue;
              ctx.drawImage(image as never, rect.x, rect.y, rect.width, rect.height);
            }
          },
        });
      }
    }
  }
  ops.push({
    key: 'defence-shield',
    name: '防御盾',
    group: '横幅与防御',
    box: { x: UNIT_LAYOUT.defence.x - 90, y: UNIT_LAYOUT.defence.y - 100, width: 180, height: 200 },
    draw: (ctx) => drawUnitDefenceShield(ctx, frame.metal),
  });
  ops.push({
    key: 'defence',
    name: '防御',
    group: '横幅与防御',
    box: { x: UNIT_LAYOUT.defence.x - 70, y: UNIT_LAYOUT.defence.y - 50, width: 140, height: 100 },
    text: {
      content: String(record.armour ?? record.defence ?? 0),
      fontName: psNumeralFont(),
      fontSize: Math.round(UNIT_LAYOUT.defence.radius * 0.95),
      lineHeight: 56,
      color: readableOn(frame.metal),
      align: 'center',
      anchorX: UNIT_LAYOUT.defence.x,
      anchorY: UNIT_LAYOUT.defence.y + 2 + Math.round(UNIT_LAYOUT.defence.radius * 0.95) * 0.36,
      fauxBold: true,
    },
    draw: (ctx) => drawUnitDefenceNumber(ctx, record.armour ?? record.defence ?? 0, frame.metal),
  });

  // 标题
  const unitMeasure = createCanvas(8, 8).getContext('2d') as CanvasRenderingContext2D;
  // 2026-12-14 与其它卡牌统一：标题 42 号（原 38 偏小）。标题牌 64 高，按中心给 64 的绘制框。
  const unitCardTitleSize = Math.round(42 * titleScale());
  const unitTitleLayout = measureCenteredText(
    unitMeasure,
    record.title,
    UNIT_LAYOUT.title.width - 40,
    64,
    titleFont(),
    unitCardTitleSize,
    unitCardTitleSize,
    getFontLang() === 'zh' ? '400' : '700',
  );
  const unitTitleText: PsdTextSpec = {
    content: unitTitleLayout.lines.join('\n'),
    fontName: psTitleFont(),
    fontSize: unitTitleLayout.size,
    lineHeight: unitTitleLayout.lineHeight,
    color: '#2b2118',
    align: 'center',
    anchorX: UNIT_LAYOUT.title.x + UNIT_LAYOUT.title.width / 2,
    anchorY:
      UNIT_LAYOUT.title.y + UNIT_LAYOUT.title.height / 2 - 32 + unitTitleLayout.top + unitTitleLayout.lineHeight / 2 + unitTitleLayout.size * 0.36,
    fauxBold: getFontLang() === 'zh',
  };
  ops.push({
    key: 'title-parchment',
    name: '标题底',
    group: '标题',
    box: paddedBox(UNIT_LAYOUT.title, 4),
    draw: (ctx) => {
      drawParchment(ctx, UNIT_LAYOUT.title.x, UNIT_LAYOUT.title.y, UNIT_LAYOUT.title.width, UNIT_LAYOUT.title.height, 8);
      strokeRoundRect(ctx, UNIT_LAYOUT.title.x, UNIT_LAYOUT.title.y, UNIT_LAYOUT.title.width, UNIT_LAYOUT.title.height, 8, frame.edge, 2);
    },
  });
  // 程序兜底也复用同一布局；放在标题底之后，避免下半部被标题牌盖住。
  const fallbackResistances = unitResistanceOps(record, assets);
  ops.push(...fallbackResistances.ops);
  warnings.push(...fallbackResistances.warnings);
  ops.push({
    key: 'title',
    name: '标题',
    group: '标题',
    box: paddedBox(UNIT_LAYOUT.title, 30),
    text: unitTitleText,
    draw: (ctx) => {
      drawCenteredText(
        ctx,
        record.title,
        UNIT_LAYOUT.title.x + UNIT_LAYOUT.title.width / 2,
        UNIT_LAYOUT.title.y + UNIT_LAYOUT.title.height / 2 - 32,
        UNIT_LAYOUT.title.width - 40,
        64,
        titleFont(),
        '#2b2118',
        unitCardTitleSize,
        unitCardTitleSize,
        getFontLang() === 'zh' ? '400' : '700',
        { boldStrokeFactor: getFontLang() === 'zh' ? 0.05 : undefined },
      );
    },
  });

  // 正文
  ops.push({
    key: 'body-parchment',
    name: '正文底',
    group: '正文',
    box: paddedBox(UNIT_LAYOUT.body, 4),
    draw: (ctx) =>
      drawParchment(ctx, UNIT_LAYOUT.body.x, UNIT_LAYOUT.body.y, UNIT_LAYOUT.body.width, UNIT_LAYOUT.body.height, 10),
  });
  const paragraphs = record.bodyText
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const unitBodySize = Math.round(26 * bodyScale());
  const unitBodyLineHeight = Math.round(35 * bodyScale());
  const unitBodyContent =
    (paragraphs.length > 0 ? paragraphs : [localizePlaceholder('部队能力文字（占位）')]).map((p) => `◆ ${p}`).join('\n\n');
  const unitBodyText: PsdTextSpec = {
    content: unitBodyContent,
    fontName: psBodyFont(),
    fontSize: unitBodySize,
    lineHeight: unitBodyLineHeight,
    color: '#2a2119',
    align: 'left',
    anchorX: UNIT_LAYOUT.text.x - 28,
    anchorY: UNIT_LAYOUT.text.y + unitBodyLineHeight / 2 + unitBodySize * 0.36,
  };
  const firstParagraphLines = measureLeftText(
    unitMeasure,
    paragraphs[0] ?? localizePlaceholder('部队能力文字（占位）'),
    UNIT_LAYOUT.text.width,
    bodyFont(),
    unitBodySize,
  );
  const firstParagraphEndY =
    UNIT_LAYOUT.text.y + firstParagraphLines.length * unitBodyLineHeight + unitBodyLineHeight / 2;
  const unitDividerY = Math.max(firstParagraphEndY + 28, 846);
  ops.push({
    key: 'body',
    name: '正文',
    group: '正文',
    box: { x: UNIT_LAYOUT.text.x - 50, y: UNIT_LAYOUT.text.y - 20, width: UNIT_LAYOUT.text.width + 70, height: UNIT_LAYOUT.text.height + 50 },
    text: unitBodyText,
    draw: (ctx) => {
      const left = UNIT_LAYOUT.text.x;
      const width = UNIT_LAYOUT.text.width;
      const top = UNIT_LAYOUT.text.y;
      const bottom = top + UNIT_LAYOUT.text.height;
      ctx.save();
      ctx.fillStyle = 'rgba(120, 88, 42, 0.85)';
      ctx.font = '22px "Microsoft YaHei", "SimHei", sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('◆', left - 28, top + 22);
      ctx.restore();
      let y = drawLeftText(
        ctx,
        paragraphs[0] ?? localizePlaceholder('部队能力文字（占位）'),
        left,
        top,
        width,
        bodyFont(),
        '#2a2119',
        Math.round(26 * bodyScale()),
        Math.round(35 * bodyScale()),
      );
      if (paragraphs.length > 1) {
        let bottomY = Math.max(y + 56, 878);
        ctx.save();
        ctx.fillStyle = 'rgba(120, 88, 42, 0.85)';
        ctx.font = '22px "Microsoft YaHei", "SimHei", sans-serif';
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('◆', left - 28, bottomY + 22);
        ctx.restore();
        for (const paragraph of paragraphs.slice(1)) {
          bottomY = drawLeftText(
            ctx,
            paragraph,
            left,
            bottomY,
            width,
            bodyFont(),
            '#2a2119',
            Math.round(26 * bodyScale()),
            Math.round(35 * bodyScale()),
          );
          if (bottomY > bottom + 34) break;
        }
      }
    },
  });

  if (paragraphs.length > 1) {
    ops.push({
      key: 'body-divider',
      name: '正文分隔线',
      group: '正文',
      box: { x: UNIT_LAYOUT.text.x - 4, y: unitDividerY - 12, width: UNIT_LAYOUT.text.width + 8, height: 24 },
      draw: (ctx) => drawDivider(ctx, UNIT_LAYOUT.text.x + 20, unitDividerY, UNIT_LAYOUT.text.width - 40),
    });
  }

  ops.push({
    key: 'number',
    name: '编号',
    group: '编号',
    box: { x: UNIT_LAYOUT.number.x - 100, y: UNIT_LAYOUT.number.y - 24, width: 110, height: 48 },
    text: {
      content: record.number,
      fontName: psCardNumberFont(),
      fontSize: 16,
      lineHeight: 21,
      color: 'rgba(240, 226, 190, 0.7)',
      align: 'right',
      anchorX: UNIT_LAYOUT.number.x,
      anchorY: UNIT_LAYOUT.number.y + 16 * 0.36,
    },
    draw: (ctx) => {
      ctx.save();
      ctx.fillStyle = 'rgba(240, 226, 190, 0.7)';
      ctx.font = '600 16px "Segoe UI", "Microsoft YaHei", sans-serif';
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(record.number, UNIT_LAYOUT.number.x, UNIT_LAYOUT.number.y);
      ctx.restore();
    },
  });

  return { ops, warnings };
}

/** 部队卡：竖版 822×1122；基本银 / 高级金；等级角标使用官方 I–V 素材。 */
export function renderUnitCard(
  record: UnitRecord,
  createCanvas: CanvasFactory,
  assets?: CardAssetStore,
): CardRenderResult {
  const { ops, warnings } = unitCardOps(record, createCanvas, assets);
  const canvas = createCanvas(822, 1122);
  const ctx = canvas.getContext('2d') as CanvasRenderingContext2D;
  ctx.clearRect(0, 0, 822, 1122);
  for (const op of ops) op.draw(ctx);
  return { canvas, warnings };
}
