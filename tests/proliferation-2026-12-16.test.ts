import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import JSZip from 'jszip';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { PROLIFERATION_SAMPLES } from '../src/data/proliferation';
import { PROLIFERATION_FONT, proliferationTitleFont } from '../src/core/fonts';
import {
  proliferationCardOps,
  renderProliferationBack,
  renderProliferationCard,
} from '../src/core/proliferation/renderer';
import {
  PROLIFERATION_BACK_ASSET,
  PROLIFERATION_BACKGROUND_ASSET,
  PROLIFERATION_COLOR_LABEL,
  PROLIFERATION_FRAME_ASSET,
  PROLIFERATION_PUNISHMENT_ASSET,
  PROLIFERATION_PUNISHMENT_BOX,
  PROLIFERATION_REWARD_ASSET,
  PROLIFERATION_REWARD_BOX,
  PROLIFERATION_SIZE,
  PROLIFERATION_TITLE,
} from '../src/core/proliferation/template';
import { PROLIFERATION_COLOR_SETS } from '../src/core/proliferation/types';
import type { ProliferationRecord } from '../src/core/proliferation/types';
import { validateProliferationRecord } from '../src/core/proliferation/schema';
import { buildProliferationBatch } from '../src/core/proliferation/batch';
import { parseProliferationProject } from '../src/ui/proliferation/proliferation-io';

const root = path.resolve('public/assets');
GlobalFonts.registerFromPath(path.join(root, PROLIFERATION_FONT.file), 'onryou');
try {
  GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun');
} catch {
  /* 允许缺字体；测试机上已有随包 onryou */
}

const create = (w: number, h: number) => createCanvas(w, h);

async function loadAssets() {
  const map = new Map<string, unknown>();
  const paths = new Set<string>();
  for (const color of PROLIFERATION_COLOR_SETS) {
    paths.add(PROLIFERATION_FRAME_ASSET[color]);
    paths.add(PROLIFERATION_BACKGROUND_ASSET[color]);
  }
  paths.add(PROLIFERATION_BACK_ASSET);
  for (const asset of [...Object.values(PROLIFERATION_REWARD_ASSET), ...Object.values(PROLIFERATION_PUNISHMENT_ASSET)]) {
    paths.add(asset);
  }
  for (const asset of paths) map.set(asset, await loadImage(path.join(root, asset)));
  return { get: (p: string) => map.get(p) };
}

function diffInBox(a: any, b: any, box: { x: number; y: number; width: number; height: number }): number {
  const da = a.getContext('2d').getImageData(box.x, box.y, box.width, box.height).data;
  const db = b.getContext('2d').getImageData(box.x, box.y, box.width, box.height).data;
  let diff = 0;
  for (let i = 0; i < da.length; i += 4) {
    if (da[i] !== db[i] || da[i + 1] !== db[i + 1] || da[i + 2] !== db[i + 2] || da[i + 3] !== db[i + 3]) diff += 1;
  }
  return diff;
}

function containsRed(canvas: any): boolean {
  const data = canvas
    .getContext('2d')
    .getImageData(
      Math.round(PROLIFERATION_TITLE.x) - 220,
      Math.round(PROLIFERATION_TITLE.y) - 40,
      440,
      80,
    ).data;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i] > 245 && data[i + 1] < 8 && data[i + 2] < 8) return true;
  }
  return false;
}

describe('增生卡（2026-12-16）', () => {
  it('四色牌框、四色背景、通用背面与 Onryou 字体都随包存在', () => {
    expect(fs.statSync(path.join(root, PROLIFERATION_FONT.file)).size).toBeGreaterThan(1_000_000);
    for (const color of PROLIFERATION_COLOR_SETS) {
      expect(fs.existsSync(path.join(root, PROLIFERATION_FRAME_ASSET[color])), color).toBe(true);
      expect(fs.existsSync(path.join(root, PROLIFERATION_BACKGROUND_ASSET[color])), color).toBe(true);
    }
    expect(fs.existsSync(path.join(root, PROLIFERATION_BACK_ASSET))).toBe(true);
    for (const asset of [...Object.values(PROLIFERATION_REWARD_ASSET), ...Object.values(PROLIFERATION_PUNISHMENT_ASSET)]) {
      expect(fs.existsSync(path.join(root, asset)), asset).toBe(true);
    }
    expect(PROLIFERATION_COLOR_SETS).toEqual(['green', 'blue', 'white', 'red']);
    expect(Object.keys(PROLIFERATION_COLOR_LABEL).sort()).toEqual([...PROLIFERATION_COLOR_SETS].sort());
    expect(proliferationTitleFont()).toContain('onryou');
  });

  it('示例记录通过 schema', () => {
    for (const record of PROLIFERATION_SAMPLES) {
      expect(validateProliferationRecord(record).ok, record.title).toBe(true);
    }
  });

  it('四色均可渲染：使用作者同色背景、标题为纯红色、牌框叠在背景上', async () => {
    const assets = await loadAssets();
    for (const color of PROLIFERATION_COLOR_SETS) {
      const record: ProliferationRecord = {
        schemaVersion: 1,
        id: `test-${color}`,
        number: 'PT01',
        title: '小憩',
        colorSet: color,
      };
      const { canvas, warnings } = renderProliferationCard(record, assets, create);
      expect(warnings).toEqual([]);
      expect(canvas.width).toBe(PROLIFERATION_SIZE.width);
      expect(canvas.height).toBe(PROLIFERATION_SIZE.height);
      expect(containsRed(canvas), color).toBe(true);

      // 牌框顶部以上是透明的：左上角应直接露出作者提供的同色背景。
      const background = await loadImage(path.join(root, PROLIFERATION_BACKGROUND_ASSET[color]));
      const bgCanvas = createCanvas(PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
      bgCanvas.getContext('2d').drawImage(background, 0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
      const expected = Array.from(bgCanvas.getContext('2d').getImageData(0, 0, 1, 1).data);
      const actual = Array.from(canvas.getContext('2d').getImageData(0, 0, 1, 1).data);
      expect(actual, color).toEqual(expected);
    }
  });

  it('通用背面 822×1122 可渲染，所有记录共用同一张', async () => {
    const assets = await loadAssets();
    const record: ProliferationRecord = {
      schemaVersion: 1,
      id: 'test-back',
      number: 'PT03',
      title: '小憩',
      colorSet: 'green',
    };
    const { canvas, warnings } = renderProliferationBack(record, assets, create);
    expect(warnings).toEqual([]);
    expect(canvas.width).toBe(PROLIFERATION_SIZE.width);
    expect(canvas.height).toBe(PROLIFERATION_SIZE.height);
    const back = await loadImage(path.join(root, PROLIFERATION_BACK_ASSET));
    const backCanvas = createCanvas(PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
    backCanvas.getContext('2d').drawImage(back, 0, 0, PROLIFERATION_SIZE.width, PROLIFERATION_SIZE.height);
    const expected = Array.from(backCanvas.getContext('2d').getImageData(0, 0, 1, 1).data);
    const actual = Array.from(canvas.getContext('2d').getImageData(0, 0, 1, 1).data);
    expect(actual).toEqual(expected);
  });

  it('奖励声誉+3 显示在正面左下宝箱上方，惩罚声誉-3 显示在背面右下陷阱上方', async () => {
    const assets = await loadAssets();
    const base: ProliferationRecord = {
      schemaVersion: 1,
      id: 'test-reward-punishment',
      number: 'PT04',
      title: '小憩',
      colorSet: 'green',
    };
    expect(validateProliferationRecord({ ...base, reward: 'reputation+3', punishment: 'reputation-3' }).ok).toBe(true);
    expect(validateProliferationRecord({ ...base, reward: 'unknown' }).ok).toBe(false);
    expect(PROLIFERATION_REWARD_BOX).toEqual({ x: 124, y: 904, width: 55, height: 57 });
    expect(PROLIFERATION_PUNISHMENT_BOX).toEqual({ x: 634, y: 897, width: 75, height: 82 });

    const frontPlain = renderProliferationCard(base, assets, create);
    const withReward: ProliferationRecord = { ...base, reward: 'reputation+3' };
    const frontReward = renderProliferationCard(withReward, assets, create);
    expect(frontPlain.warnings).toEqual([]);
    expect(frontReward.warnings).toEqual([]);
    expect(proliferationCardOps(withReward, assets, create).ops.some((op) => op.key === 'reward')).toBe(true);
    expect(diffInBox(frontReward.canvas, frontPlain.canvas, PROLIFERATION_REWARD_BOX)).toBeGreaterThan(100);

    const backPlain = renderProliferationBack(base, assets, create);
    const withPunishment: ProliferationRecord = { ...base, punishment: 'reputation-3' };
    const backPunish = renderProliferationBack(withPunishment, assets, create);
    expect(backPlain.warnings).toEqual([]);
    expect(backPunish.warnings).toEqual([]);
    expect(diffInBox(backPunish.canvas, backPlain.canvas, PROLIFERATION_PUNISHMENT_BOX)).toBeGreaterThan(100);
  });

  it('怨霊空字形（如「增」）逐字回退宋体，标题不丢字', async () => {
    const assets = await loadAssets();
    const record: ProliferationRecord = {
      schemaVersion: 1,
      id: 'test-fallback',
      number: 'PT02',
      title: '增生',
      colorSet: 'green',
    };
    const { canvas } = renderProliferationCard(record, assets, create);
    const data = canvas
      .getContext('2d')
      .getImageData(Math.round(PROLIFERATION_TITLE.x) - 130, Math.round(PROLIFERATION_TITLE.y) - 40, 130, 80).data;
    let red = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] > 245 && data[i + 1] < 8 && data[i + 2] < 8) red += 1;
    }
    expect(red).toBeGreaterThan(20);
  });

  it('批量 JPG：成品 / 出血都含正反面，份数展开后文件名纯编号', async () => {
    const assets = await loadAssets();
    const record: ProliferationRecord = {
      ...PROLIFERATION_SAMPLES[0],
      quantity: 2,
      reward: 'reputation+3',
      punishment: 'reputation-3',
    };
    for (const mode of ['trim', 'bleed'] as const) {
      const result = await buildProliferationBatch([record], assets, mode, create);
      expect(result.manifest.kind).toBe('proliferation');
      expect(result.manifest.records).toHaveLength(2);
      expect(result.manifest.records.map((entry) => entry.frontPath)).toEqual(['正面/001.jpg', '正面/002.jpg']);
      const zip = await JSZip.loadAsync(result.data);
      for (const name of ['正面/001.jpg', '背面/001.jpg', '正面/002.jpg', '背面/002.jpg']) {
        expect(zip.file(name), name).toBeTruthy();
      }
      const front = await loadImage(await zip.file('正面/001.jpg')!.async('nodebuffer'));
      const back = await loadImage(await zip.file('背面/001.jpg')!.async('nodebuffer'));
      expect(front.width).toBe(mode === 'trim' ? 750 : 822);
      expect(front.height).toBe(mode === 'trim' ? 1050 : 1122);
      expect(back.width).toBe(front.width);
      expect(back.height).toBe(front.height);
    }
  });

  it('项目 JSON：可解析并逐条校验增生记录', () => {
    const record: ProliferationRecord = {
      ...PROLIFERATION_SAMPLES[0],
      quantity: 2,
      reward: 'reputation+3',
      punishment: 'reputation-3',
    };
    const parsed = parseProliferationProject(JSON.stringify([record]));
    expect(parsed).toHaveLength(1);
    expect(parsed[0]).toMatchObject({
      id: record.id,
      number: record.number,
      title: record.title,
      colorSet: record.colorSet,
      quantity: 2,
      reward: 'reputation+3',
      punishment: 'reputation-3',
    });
    expect(() => parseProliferationProject('[]')).toThrow('empty');
    expect(() => parseProliferationProject('[{"schemaVersion":1}]')).toThrow();
  });
});
