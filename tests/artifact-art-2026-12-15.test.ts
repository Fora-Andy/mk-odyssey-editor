/**
 * 2026-12-15 神器插画：
 * - 可选 art 字段（导入图 + 拖动/缩放 + 可选整幅定位）；
 * - 铺满全卡、在标题牌附近渐隐、被正文面板盖住；
 * - 缺图会告警；分层 PSD 中插画与牌框/面板同组且连续。
 */
import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { artifactCardOps, renderArtifactCard } from '../src/core/cards/renderer';
import { buildCardPsd } from '../src/core/cards/export-psd';
import { ARTIFACT_PSD_LAYOUT, ARTIFACT_ART_FADE } from '../src/core/cards/template';
import { artifactRecordSchema } from '../src/core/cards/schema';
import { ARTIFACT_SAMPLES } from '../src/core/cards/samples';
import type { ArtifactRecord } from '../src/core/cards/types';
import { loadCardStore } from './enemy-card-fixtures';

const create = (w: number, h: number) => createCanvas(w, h);
const ART_ASSET = 'artifact-art-test';

function testArt() {
  const canvas = createCanvas(1200, 800);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#20d040';
  ctx.fillRect(0, 0, 1200, 800);
  return canvas;
}

function pixel(canvas: ReturnType<typeof createCanvas>, x: number, y: number): number[] {
  return [...canvas.getContext('2d').getImageData(x, y, 1, 1).data];
}

function diff(a: number[], b: number[]): number {
  return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) + Math.abs(a[3] - b[3]);
}

let baseStore: Awaited<ReturnType<typeof loadCardStore>>;
let artCanvas: ReturnType<typeof testArt>;

async function init() {
  if (!baseStore) baseStore = await loadCardStore();
  if (!artCanvas) artCanvas = testArt();
}

function artStore() {
  return { get: (path: string) => (path === ART_ASSET ? artCanvas : baseStore.get(path)) };
}

describe('神器插画（2026-12-15）', () => {
  it('铺满全卡、围绕标题牌渐隐、被标题面板盖住', async () => {
    await init();
    const base = ARTIFACT_SAMPLES[0] as ArtifactRecord;
    const withArt = { ...base, art: { assetId: ART_ASSET, scale: 1 } };
    const store = artStore();
    const a = renderArtifactCard(withArt, create, store as never).canvas;
    const b = renderArtifactCard(base, create, store as never).canvas;

    // 上＝纯插画；中线约 50% 透明；渐隐结束以下插画完全消失。
    expect(pixel(a, 40, 300)[1]).toBeGreaterThan(180);
    expect(diff(pixel(a, 40, 300), pixel(b, 40, 300))).toBeGreaterThan(80);
    expect(diff(pixel(a, 40, Math.round(ARTIFACT_ART_FADE.center)), pixel(b, 40, Math.round(ARTIFACT_ART_FADE.center)))).toBeGreaterThan(20);
    expect(diff(pixel(a, 40, ARTIFACT_ART_FADE.end + 20), pixel(b, 40, ARTIFACT_ART_FADE.end + 20))).toBeLessThan(12);

    // 标题牌内侧：面板压在插画上面，插画不会改变面板像素。
    expect(diff(pixel(a, 410, 580), pixel(b, 410, 580))).toBeLessThan(12);
    expect(ARTIFACT_ART_FADE.center).toBe(ARTIFACT_PSD_LAYOUT.title.y + ARTIFACT_PSD_LAYOUT.title.height / 2);
  });

  it('缺插画资产时告警', async () => {
    await init();
    const base = ARTIFACT_SAMPLES[0] as ArtifactRecord;
    const { warnings } = artifactCardOps(
      { ...base, art: { assetId: 'artifact-art-missing', scale: 1 } },
      create,
      { get: (p: string) => baseStore.get(p) },
    );
    expect(warnings.some((warning) => warning.includes('缺少插画资产'))).toBe(true);
  });

  it('schema 接受插画字段，并拒绝非法缩放/尺寸', async () => {
    await init();
    const base = ARTIFACT_SAMPLES[0] as ArtifactRecord;
    expect(
      artifactRecordSchema.safeParse({
        ...base,
        art: { assetId: ART_ASSET, offsetX: 10, offsetY: -20, scale: 1.25, x: 100, y: 60, width: 300, height: 200 },
      }).success,
    ).toBe(true);
    expect(artifactRecordSchema.safeParse({ ...base, art: { assetId: ART_ASSET, scale: 0 } }).success).toBe(false);
    expect(artifactRecordSchema.safeParse({ ...base, art: { assetId: ART_ASSET, width: 0 } }).success).toBe(false);
  });

  it('分层 PSD：插画独立成层，与牌框/面板同组且组连续', async () => {
    await init();
    const base = ARTIFACT_SAMPLES[0] as ArtifactRecord;
    const build = buildCardPsd(
      'artifact',
      { ...base, art: { assetId: ART_ASSET, scale: 1 } },
      artStore() as never,
      create,
    );
    expect(build.entries.some((entry) => entry.key === 'art')).toBe(true);
    expect(build.entries.find((entry) => entry.key === 'art')?.group).toBe('牌框与插画');
    expect(build.groups).toContain('牌框与插画');
  });
});
