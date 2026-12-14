import { describe, expect, it } from 'vitest';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { CIRCLE_CUT_CLIP_RADIUS, CIRCLE_TEMPLATE } from '../src/core/template-bleed';
import { COLOR_HEX, DESIGN_SIZE } from '../src/core/design';
import { drawEnemyBackCanvas, enemyBackAsset, isSpiderBackColor } from '../src/core/enemy-back';
import { attackIconId } from '../src/types/enemy/attack-geometry';
import { ICONS } from '../src/core/icons';
import { validateEnemyRecord } from '../src/core/schema';
import { GHOST } from '../src/data/enemies';

const create = (w: number, h: number) => createCanvas(w, h);

/** 读 PNG 里某点的像素 */
function pixelAt(canvas: any, x: number, y: number): [number, number, number, number] {
  const data = canvas.getContext('2d').getImageData(x, y, 1, 1).data;
  return [data[0], data[1], data[2], data[3]];
}

describe('敌人背面：按颜色 + 蜘蛛标记选图', () => {
  it('普通颜色用通用背面，红/棕/绿勾蜘蛛用专用背面', () => {
    expect(enemyBackAsset('green', false)).toBe('back/enemy/green.png');
    expect(enemyBackAsset('green', true)).toBe('back/enemy/green-spider.png');
    expect(enemyBackAsset('brown', true)).toBe('back/enemy/brown-spider.png');
    expect(enemyBackAsset('red', true)).toBe('back/enemy/red-spider.png');
  });

  it('灰 / 紫 / 白没有蜘蛛背面，即使误勾也回落通用背面', () => {
    expect(enemyBackAsset('gray', true)).toBe('back/enemy/gray.png');
    expect(enemyBackAsset('purple', true)).toBe('back/enemy/purple.png');
    expect(enemyBackAsset('white', true)).toBe('back/enemy/white.png');
    expect(isSpiderBackColor('gray')).toBe(false);
    expect(isSpiderBackColor('red')).toBe(true);
  });

  it('蜘蛛标记只允许红/棕/绿，其它颜色 schema 直接拒绝', () => {
    const bad = { ...GHOST, color: 'purple' as const, rewards: { ...GHOST.rewards, spiderWebs: 1 } };
    expect(validateEnemyRecord(bad).ok).toBe(false);
    const good = { ...GHOST, color: 'red' as const, rewards: { ...GHOST.rewards, spiderWebs: 1 } };
    expect(validateEnemyRecord(good).ok).toBe(true);
  });
});

describe('敌人背面：与正面同一套几何', () => {
  it('出血页填底色 + 画背面方块（不透明）', () => {
    const back = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const bctx = back.getContext('2d');
    bctx.fillStyle = '#123456';
    bctx.fillRect(0, 0, DESIGN_SIZE, DESIGN_SIZE);
    const canvas = drawEnemyBackCanvas(
      create,
      { color: 'green' },
      'bleed',
      300,
      back as never,
    );
    expect(canvas.width).toBe(CIRCLE_TEMPLATE.width);
    expect(canvas.height).toBe(CIRCLE_TEMPLATE.height);
    // 圆心处是背面图，角落是敌人底色
    expect(pixelAt(canvas, CIRCLE_TEMPLATE.center.x, CIRCLE_TEMPLATE.center.y).slice(0, 3)).toEqual([0x12, 0x34, 0x56]);
    const corner = pixelAt(canvas, 10, 10);
    const expected = COLOR_HEX.green;
    const hex = [parseInt(expected.slice(1, 3), 16), parseInt(expected.slice(3, 5), 16), parseInt(expected.slice(5, 7), 16)];
    expect(corner.slice(0, 3)).toEqual(hex);
  });

  it('剪裁圆之外的背面内容被裁掉', () => {
    const back = createCanvas(DESIGN_SIZE, DESIGN_SIZE);
    const bctx = back.getContext('2d');
    bctx.fillStyle = '#ff0000';
    bctx.fillRect(0, 0, DESIGN_SIZE, DESIGN_SIZE);
    const canvas = drawEnemyBackCanvas(create, { color: 'gray' }, 'bleed', 300, back as never);
    const outside = pixelAt(
      canvas,
      CIRCLE_TEMPLATE.center.x + CIRCLE_CUT_CLIP_RADIUS + 12,
      CIRCLE_TEMPLATE.center.y,
    );
    expect(outside.slice(0, 3)).not.toEqual([255, 0, 0]);
  });
});

describe('召唤攻击图标：按类型取图', () => {
  it('控偶仍用齿轮，其它颜色用圆形图标', () => {
    expect(attackIconId({ element: 'summon', summonType: 'contraption' })).toBe('def.contraption');
    expect(attackIconId({ element: 'summon', summonType: 'white' })).toBe('attack.summon.white');
    expect(attackIconId({ element: 'summon', summonType: 'brown' })).toBe('attack.summon.brown');
    expect(attackIconId({ element: 'physical' })).toBe('attack.physical');
  });

  it('六个颜色图标都有素材与注册', () => {
    for (const color of ['green', 'brown', 'purple', 'gray', 'red', 'white']) {
      const icon = ICONS[`attack.summon.${color}`];
      expect(icon, color).toBeTruthy();
      expect(icon.asset).toBe(`enemy/icons/summon_${color}.png`);
      // 2026-12-14：为放投影画布扩大为 108×105，本体（content）仍是 92×94
      expect(icon.width).toBe(108);
      expect(icon.height).toBe(105);
      expect(icon.content).toEqual({ x: 0, y: 0, width: 92, height: 94 });
    }
  });

  it('图标素材：本体 92×94 区域四角透明、中心不透明，外圈是投影', async () => {
    const img = await loadImage('public/assets/enemy/icons/summon_green.png');
    expect(img.width).toBe(108);
    expect(img.height).toBe(105);
    const canvas = createCanvas(img.width, img.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const alphaAt = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3];
    // 本体四角透明（圆形切角）
    expect(alphaAt(0, 0)).toBe(0);
    expect(alphaAt(91, 0)).toBe(0);
    expect(alphaAt(0, 93)).toBe(0);
    expect(alphaAt(91, 93)).toBe(0);
    // 中心不透明
    expect(alphaAt(46, 47)).toBe(255);
    // 投影：外圈有半透明像素（浮雕/投影烘进素材）
    let soft = 0;
    for (let y = 0; y < img.height; y += 1) {
      for (let x = 0; x < img.width; x += 1) {
        const a = alphaAt(x, y);
        if (a > 0 && a < 255) soft += 1;
      }
    }
    expect(soft).toBeGreaterThan(300);
  });
});
