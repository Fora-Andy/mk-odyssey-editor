/**
 * 基础行动右上角标（2026-11-28；2026-11-29 增加英雄盾徽与“无”）。
 *
 * 角标分四类、互斥：
 *   - 无：默认，不绘制；
 *   - 英雄：官方 8 个英雄盾徽；
 *   - 角色：AAA / BBB / CCC / DDD（角色卡默认 1 级）；
 *   - 等级：2 / 3 / 4 / 5（2 级起共用卡）。
 * 所有角标都使用 PNG 素材，渲染器不画字符。
 */
import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas, loadImage, GlobalFonts } from '@napi-rs/canvas';
import { ACTION_SAMPLES } from '../src/data/actions';
import { renderActionCard } from '../src/core/action/renderer';
import {
  ACTION_BADGE_ASSET,
  ACTION_BADGE_BOX,
  ACTION_BADGE_KIND_LABEL,
  ACTION_CHARACTERS,
  ACTION_CHARACTER_LABEL,
  ACTION_HEROES,
  ACTION_HERO_LABEL,
  ACTION_LEVELS,
  ACTION_LEVEL_LABEL,
  DEFAULT_ACTION_BADGE,
  actionBadgeAsset,
  actionBadgeLabel,
} from '../src/core/action/template';
import { validateActionRecord } from '../src/core/action/schema';
import type { ActionBadge, ActionRecord } from '../src/core/action/types';

GlobalFonts.registerFromPath('C:/Windows/Fonts/msyh.ttc', 'Microsoft YaHei');
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simhei.ttf', 'SimHei'); } catch { /* 可选 */ }
try { GlobalFonts.registerFromPath('C:/Windows/Fonts/simsun.ttc', 'SimSun'); } catch { /* 可选 */ }
GlobalFonts.registerFromPath('public/assets/fonts/Bangle-Normal.ttf', 'Bangle Normal');

const root = path.resolve('public/assets');
const create = (w: number, h: number) => createCanvas(w, h);
const base = ACTION_SAMPLES[0];

async function store() {
  const map = new Map<string, unknown>();
  for (const asset of [
    ...Object.values(ACTION_BADGE_ASSET.hero),
    ...Object.values(ACTION_BADGE_ASSET.character),
    ...Object.values(ACTION_BADGE_ASSET.level),
  ]) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  for (const asset of [
    'action/frames/green.png',
    'action/frames/blue.png',
    'action/frames/white.png',
    'action/frames/red.png',
    'action/frames/blue-green.png',
    'action/frames/blue-white.png',
    'action/frames/red-white.png',
    'action/frames/red-green.png',
  ]) {
    map.set(asset, await loadImage(path.join(root, asset)));
  }
  return { get: (p: string) => map.get(p) };
}

function hashBadge(canvas: ReturnType<typeof createCanvas>): string {
  const data = canvas.getContext('2d').getImageData(
    ACTION_BADGE_BOX.x,
    ACTION_BADGE_BOX.y,
    ACTION_BADGE_BOX.width,
    ACTION_BADGE_BOX.height,
  ).data;
  let hash = 2166136261;
  for (let i = 0; i < data.length; i += 7) {
    hash ^= data[i];
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

function hashAll(canvas: ReturnType<typeof createCanvas>): string {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  let hash = 2166136261;
  for (let i = 0; i < data.length; i += 13) {
    hash ^= data[i];
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(16);
}

describe('基础行动右上角标：无 / 英雄 / 角色 / 等级', () => {
  it('英雄盾徽 512×512；角色 96×96；官方等级 I–V 为 93 高、宽 48–124', async () => {
    for (const hero of ACTION_HEROES) {
      const file = path.join(root, ACTION_BADGE_ASSET.hero[hero]);
      expect(fs.existsSync(file), file).toBe(true);
      const image = await loadImage(file);
      expect(image.width, hero).toBe(512);
      expect(image.height, hero).toBe(512);
    }
    for (const key of ACTION_CHARACTERS) {
      const file = path.join(root, ACTION_BADGE_ASSET.character[key]);
      expect(fs.existsSync(file), file).toBe(true);
      const image = await loadImage(file);
      expect(image.width, key).toBe(96);
      expect(image.height, key).toBe(96);
    }
    const expectedWidths: Record<number, number> = { 1: 48, 2: 85, 3: 122, 4: 124, 5: 89 };
    for (const level of [1, 2, 3, 4, 5]) {
      const file = path.join(root, ACTION_BADGE_ASSET.level[level]);
      expect(fs.existsSync(file), file).toBe(true);
      const image = await loadImage(file);
      expect(image.width, String(level)).toBe(expectedWidths[level]);
      expect(image.height, String(level)).toBe(93);
    }
    expect(ACTION_BADGE_KIND_LABEL.none.zh).toBe('无');
    expect(ACTION_BADGE_KIND_LABEL.hero.zh).toBe('英雄');
    expect(ACTION_BADGE_KIND_LABEL.character.zh).toBe('角色');
    expect(ACTION_BADGE_KIND_LABEL.level.zh).toBe('等级');
    for (const key of ACTION_CHARACTERS) expect(ACTION_CHARACTER_LABEL[key].hint.length).toBeGreaterThan(0);
    for (const hero of ACTION_HEROES) expect(ACTION_HERO_LABEL[hero].zh.length).toBeGreaterThan(0);
    for (const level of ACTION_LEVELS) expect(ACTION_LEVEL_LABEL[level].zh).toContain(String(level));
  });

  it('角标资源路径和默认值映射正确', () => {
    expect(actionBadgeAsset({ kind: 'none' })).toBeUndefined();
    expect(actionBadgeAsset({ kind: 'hero', hero: 'arythea' })).toBe('action/badges/hero/arythea.png');
    expect(actionBadgeAsset({ kind: 'character', character: 'AAA' })).toBe('action/badges/character/AAA.png');
    expect(actionBadgeAsset({ kind: 'level', level: 5 })).toBe('action/badges/level/5.png');
    expect(actionBadgeAsset({ kind: 'level', level: 1 as never })).toBe('action/badges/level/1.png');
    expect(actionBadgeAsset()).toBeUndefined();
    expect(actionBadgeLabel({ kind: 'none' }, 'zh')).toBe('无');
    expect(actionBadgeLabel({ kind: 'hero', hero: 'coral' }, 'zh')).toContain('珊瑚');
    expect(actionBadgeLabel({ kind: 'character', character: 'BBB' }, 'zh')).toContain('1 级');
    expect(actionBadgeLabel({ kind: 'level', level: 3 }, 'zh')).toBe('3 级');
    expect(DEFAULT_ACTION_BADGE).toEqual({ kind: 'none' });
  });

  it('schema 接受无/英雄/角色/等级，并拒绝越界', () => {
    const record = (badge: ActionBadge): ActionRecord => ({ ...base, badge });
    expect(validateActionRecord(record({ kind: 'none' })).ok).toBe(true);
    for (const hero of ACTION_HEROES) {
      expect(validateActionRecord(record({ kind: 'hero', hero })).ok, hero).toBe(true);
    }
    for (const character of ACTION_CHARACTERS) {
      expect(validateActionRecord(record({ kind: 'character', character })).ok, character).toBe(true);
    }
    for (const level of ACTION_LEVELS) {
      expect(validateActionRecord(record({ kind: 'level', level })).ok, String(level)).toBe(true);
    }
    expect(validateActionRecord(record({ kind: 'hero', hero: 'bad' as never })).ok).toBe(false);
    expect(validateActionRecord(record({ kind: 'level', level: 1 as never })).ok).toBe(false);
    expect(validateActionRecord(record({ kind: 'level', level: 6 as never })).ok).toBe(false);
    expect(validateActionRecord(record({ kind: 'character', character: 'EEE' as never })).ok).toBe(false);
    expect(validateActionRecord(record({ kind: 'other' } as never)).ok).toBe(false);
  });

  it('渲染器对每个角标都加载 PNG，且 16 个角标像素不同', async () => {
    const assets = await store();
    const hashes = new Map<string, string>();
    for (const hero of ACTION_HEROES) {
      const record: ActionRecord = { ...base, badge: { kind: 'hero', hero } };
      const result = renderActionCard(record, assets, create);
      expect(result.warnings, hero).toEqual([]);
      hashes.set(`hero-${hero}`, hashBadge(result.canvas));
    }
    for (const character of ACTION_CHARACTERS) {
      const record: ActionRecord = { ...base, badge: { kind: 'character', character } };
      const result = renderActionCard(record, assets, create);
      expect(result.warnings, character).toEqual([]);
      hashes.set(`character-${character}`, hashBadge(result.canvas));
    }
    for (const level of ACTION_LEVELS) {
      const record: ActionRecord = { ...base, badge: { kind: 'level', level } };
      const result = renderActionCard(record, assets, create);
      expect(result.warnings, String(level)).toEqual([]);
      hashes.set(`level-${level}`, hashBadge(result.canvas));
    }
    expect(new Set(hashes.values()).size).toBe(16);
  });

  it('基础行动不再绘制旧 rank 字符；默认角标为无', async () => {
    const assets = await store();
    const rankI = renderActionCard({ ...base, rank: 'I', badge: { kind: 'none' } }, assets, create);
    const rankII = renderActionCard({ ...base, rank: 'II', badge: { kind: 'none' } }, assets, create);
    expect(hashAll(rankI.canvas)).toBe(hashAll(rankII.canvas));

    const withoutBadge = renderActionCard({ ...base, badge: undefined }, assets, create);
    const defaultBadge = renderActionCard({ ...base, badge: DEFAULT_ACTION_BADGE }, assets, create);
    expect(hashAll(withoutBadge.canvas)).toBe(hashAll(defaultBadge.canvas));
    expect(withoutBadge.warnings).toEqual([]);
  });

  it('旧牌框仍烘焙白鹰时，渲染器自动清掉白色残留（一劳永逸兜底）', () => {
    const frame = createCanvas(822, 1122);
    const fctx = frame.getContext('2d');
    fctx.fillStyle = '#3f5d2f';
    fctx.fillRect(0, 0, 822, 1122);
    // 模拟旧版 frame 里烘焙的默认白鹰：白色圆盘 + 金色圆环
    fctx.fillStyle = '#f3e5c4';
    fctx.beginPath();
    fctx.arc(722, 106, 45, 0, Math.PI * 2);
    fctx.fill();
    fctx.strokeStyle = '#d4b05a';
    fctx.lineWidth = 6;
    fctx.beginPath();
    fctx.arc(722, 106, 45, 0, Math.PI * 2);
    fctx.stroke();

    const assets = {
      get: (p: string) => {
        if (p === 'action/frames/green.png') return frame;
        // 透明角标，便于只检查牌框上的白鹰是否真的被清掉
        if (p === 'action/badges/level/2.png') return createCanvas(96, 96);
        return undefined;
      },
    };
    const result = renderActionCard(
      { ...base, badge: { kind: 'level', level: 2 } },
      assets,
      create,
    );
    const data = result.canvas.getContext('2d').getImageData(674, 58, 96, 96).data;
    let white = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i + 3] > 200 && data[i] > 185 && data[i + 1] > 165 && data[i + 2] > 135) white += 1;
    }
    expect(white).toBeLessThan(10);
  });
});
