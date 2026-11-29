import { describe, expect, it } from 'vitest';
import { createCanvas } from '@napi-rs/canvas';
import { renderDesign } from '../src/core/render-canvas';
import { buildEnemyViewModel } from '../src/types/enemy/adapter';
import { COLOR_HEX } from '../src/core/design';
import type { EnemyRecord } from '../src/core/types';
import type { AssetStore } from '../src/core/renderer';

const create = (w: number, h: number) => createCanvas(w, h);

function solid(w: number, h: number, color: string) {
  const c = createCanvas(w, h);
  const ctx = c.getContext('2d');
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, w, h);
  return c;
}

function record(feather?: number): EnemyRecord {
  return {
    schemaVersion: 1,
    id: 'art-test',
    number: '999',
    name: 'Art test',
    kind: 'enemy',
    color: 'green',
    templateId: 'enemy.base',
    templateVersion: 1,
    armour: { value: 1, variant: 'none' },
    attacks: [],
    attackAbilities: [],
    defence: { resistances: [], abilities: [] },
    rewards: {},
    summons: [],
    art: { assetId: 'art:test', scale: 1, feather },
  };
}

const store: AssetStore = { get: (id) => (id === 'art:test' ? (solid(461, 461, '#ff0000') as never) : undefined) };

function pixel(canvas: { getContext: (t: string) => any }, x: number, y: number) {
  const data = canvas.getContext('2d').getImageData(x, y, 1, 1).data;
  return [data[0], data[1], data[2], data[3]];
}

describe('插画羽化', () => {
  it('没有羽化时底图画满', () => {
    const { canvas } = renderDesign(record(0), store, create);
    expect(pixel(canvas, 5, 5)).toEqual([255, 0, 0, 255]);
  });

  it('羽化后边缘融进底色、中心仍是插画', () => {
    const { canvas } = renderDesign(record(100), store, create);
    const bg = COLOR_HEX.green;
    const bgRgb = [parseInt(bg.slice(1, 3), 16), parseInt(bg.slice(3, 5), 16), parseInt(bg.slice(5, 7), 16)];
    const corner = pixel(canvas, 5, 5);
    expect(corner.slice(0, 3)).toEqual(bgRgb);
    const center = pixel(canvas, 230, 230);
    expect(center[0]).toBeGreaterThan(200);
    expect(center[1]).toBeLessThan(60);
  });

  it('baseTransform 由 offset/scale/feather 生成', () => {
    const { vm } = buildEnemyViewModel(record(80));
    expect(vm.baseTransform).toEqual({ offsetX: 0, offsetY: 0, scale: 1, feather: 80 });
  });
});
