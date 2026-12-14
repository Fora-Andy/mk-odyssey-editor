/**
 * 敌人 / 卡牌分层 PSD 施工用的共享夹具（基线脚本与测试共用）。
 *
 * 只负责：样本记录、素材按路径加载（@napi-rs/canvas）、RGBA sha256。
 * 渲染调用由脚本/测试自己完成，避免夹具偷偷改变渲染路径。
 */
import path from 'node:path';
import { createHash } from 'node:crypto';
import { createCanvas, loadImage } from '@napi-rs/canvas';
import { ENEMIES } from '../src/data/enemies';
import { ACTION_SAMPLES } from '../src/data/actions';
import { ARTIFACT_SAMPLES, SPELL_SAMPLES, UNIT_SAMPLES } from '../src/core/cards/samples';
import { ICONS } from '../src/core/icons';
import { allBakedAssets } from '../src/core/baked';
import { allRenownAssets } from '../src/core/renown';
import { ACTION_FRAME_ASSET, ACTION_FRAME_BACK_ASSET, ACTION_FRAME_PANEL_ASSET, ADVANCED_ACTION_PANEL_ASSET } from '../src/core/action/template';
import { ACTION_BADGE_ASSET } from '../src/core/action/template';
import { LEVEL_BADGE_ASSET, SPELL_BACKGROUND_ASSET, TIMING_ASSET, artifactPsdLayerAssets, spellBaseAssets, spellNightAssets, unitPsdLayerAssets } from '../src/core/cards/template';
import type { EnemyRecord } from '../src/core/types';
import type { ActionRecord } from '../src/core/action/types';
import type { ArtifactRecord, SpellRecord, UnitRecord } from '../src/core/cards/types';

export interface Store {
  get(path: string): any;
}

const create = (w: number, h: number) => createCanvas(w, h);

async function loadStore(paths: Iterable<string>): Promise<Store> {
  const map = new Map<string, unknown>();
  for (const asset of new Set(paths)) {
    map.set(asset, await loadImage(path.join('public/assets', asset)));
  }
  return { get: (asset: string) => map.get(asset) };
}

export function enemyAssetPaths(records: readonly EnemyRecord[]): string[] {
  const paths = new Set<string>();
  for (const icon of Object.values(ICONS)) paths.add(icon.asset);
  for (const asset of allBakedAssets()) paths.add(asset);
  for (const asset of allRenownAssets()) paths.add(asset);
  for (const record of records) if (record.art?.assetId) paths.add(record.art.assetId);
  // 分层 PSD 的模板原图（由 scripts/build-enemy-template-page.mjs 生成）
  paths.add('enemy/template-page.png');
  return [...paths];
}

export async function loadEnemyStore(records: readonly EnemyRecord[] = ENEMIES): Promise<Store> {
  return loadStore(enemyAssetPaths(records));
}

export function cardAssetPaths(actionRecords: readonly ActionRecord[] = ACTION_SAMPLES): string[] {
  const paths = new Set<string>();
  for (const asset of Object.values(ACTION_FRAME_ASSET)) paths.add(asset);
  for (const asset of Object.values(ACTION_FRAME_BACK_ASSET)) paths.add(asset);
  for (const asset of Object.values(ACTION_FRAME_PANEL_ASSET)) paths.add(asset);
  // 2026-12-14：补高级行动面板（之前夹具没载，高级行动渲染的 panel op 会缺）
  for (const asset of Object.values(ADVANCED_ACTION_PANEL_ASSET)) paths.add(asset);
  for (const group of Object.values(ACTION_BADGE_ASSET)) for (const asset of Object.values(group)) paths.add(asset);
  for (const asset of Object.values(LEVEL_BADGE_ASSET)) paths.add(asset);
  for (const asset of Object.values(SPELL_BACKGROUND_ASSET)) paths.add(asset);
  for (const asset of Object.values(TIMING_ASSET)) paths.add(asset);
  // 2026-12-13 起神器改用作者模板（木纹底 + 双/单效果面板）
  for (const asset of artifactPsdLayerAssets()) paths.add(asset);
  // 2026-12-13 起黑夜法术用作者通用底纹 + 每色面板
  for (const asset of spellNightAssets()) paths.add(asset);
  for (const asset of spellBaseAssets()) paths.add(asset);
  // 2026-12-14 部队基线原本只覆盖程序绘制兜底：把作者 PSD 素材也加载进来，基线才代表真实界面
  for (const asset of unitPsdLayerAssets()) paths.add(asset);
  // 2026-12-14：部队护甲 1–29 实际用敌人烘焙护甲图（CardWorkspace 会按需加载）；
  // 夹具之前漏载，基线与预览都画成了兜底 armour.png（里面是示例数字 2）。
  for (let value = 1; value <= 29; value += 1) paths.add(`enemy/baked/armour/${value}.png`);
  for (const record of actionRecords) {
    for (const icon of record.icons ?? []) paths.add(icon.assetId);
    if (record.art?.assetId) paths.add(record.art.assetId);
  }
  // 分层 PSD 的模板原图（由 scripts/build-card-template-page.mjs 生成）
  paths.add('cards/template-page.png');
  return [...paths];
}

export async function loadCardStore(extraPaths: readonly string[] = []): Promise<Store> {
  return loadStore([...cardAssetPaths(), ...extraPaths]);
}

export interface CardSamples {
  action: readonly ActionRecord[];
  spell: readonly SpellRecord[];
  artifact: readonly ArtifactRecord[];
  unit: readonly UnitRecord[];
}

export const CARD_SAMPLES: CardSamples = {
  action: ACTION_SAMPLES,
  spell: SPELL_SAMPLES,
  artifact: ARTIFACT_SAMPLES,
  unit: UNIT_SAMPLES,
};

export function hashCanvas(canvas: { width: number; height: number; getContext(type: '2d'): any }): string {
  const data = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  return createHash('sha256').update(Buffer.from(data.buffer, data.byteOffset, data.byteLength)).digest('hex');
}

export function createTestCanvas(w: number, h: number): any {
  return create(w, h);
}
