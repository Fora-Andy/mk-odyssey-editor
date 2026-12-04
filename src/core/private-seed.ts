/**
 * 个人数据自动装载（作者本机专用，线上部署自动跳过）。
 *
 * 数据仍然只放在仓库外：`F:\dsh\MK\odyssey-private\import\*.json`。
 * 本地 dev / preview / `scripts/serve-dist.mjs` 会在 `/import/manifest.json` 与
 * `/import/<文件>.json` 上提供这些文件（见 `vite.config.ts`、`scripts/private-import.mjs`）；
 * 线上是纯静态站点，fetch 404 → 本模块直接跳过，公开版依旧只有示例数据。
 *
 * 装载规则：
 *  - 数据只在 localStorage 为空、或仍然是内置示例时写入；已经编辑过的草稿绝不覆盖；
 *  - 行动卡插画写进 IndexedDB（键 `action-art:<记录 id>`），manifest 没变化就跳过；
 *  - 插画写完派发 `PRIVATE_SEED_EVENT`，行动卡工作台收到后重新读图。
 */
import { ENEMIES } from '../data/enemies';
import { ACTION_SAMPLES } from '../data/actions';
import { SPELL_SAMPLES, UNIT_SAMPLES } from './cards/samples';
import { putArts } from './art-db';

/** 插画载入完成的窗口事件（行动卡工作台监听） */
export const PRIVATE_SEED_EVENT = 'mk-art-updated';
const MANIFEST_URL = `${import.meta.env.BASE_URL}import/manifest.json`;
const ART_MARKER_KEY = 'mk-odyssey-card-generator/private-seed-manifest';

export interface PrivateManifestFile {
  name: string;
  size: number;
  mtime: string;
}

export interface PrivateManifest {
  files: PrivateManifestFile[];
}

interface KindConfig {
  key: string;
  file: string;
  samples: string[];
}

const KINDS = {
  enemies: { key: 'mk-odyssey-card-generator/project-v1', file: 'enemies-project.json', samples: ENEMIES.map((record) => record.id) },
  actions: { key: 'mk-odyssey-card-generator/actions-v1', file: 'actions.json', samples: ACTION_SAMPLES.map((record) => record.id) },
  spells: { key: 'mk-odyssey-card-generator/spells-v1', file: 'spells.json', samples: SPELL_SAMPLES.map((record) => record.id) },
  units: { key: 'mk-odyssey-card-generator/units-v1', file: 'units.json', samples: UNIT_SAMPLES.map((record) => record.id) },
} as const satisfies Record<string, KindConfig>;

export type PrivateKind = keyof typeof KINDS;

function safeGet(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

/** 从已存 JSON 里取记录 id；结构不对返回 null */
export function storedRecordIds(kind: PrivateKind, raw: string | null): string[] | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    const records =
      kind === 'enemies'
        ? data && typeof data === 'object' && Array.isArray((data as { records?: unknown }).records)
          ? (data as { records: unknown[] }).records
          : null
        : Array.isArray(data)
          ? data
          : null;
    if (!records) return null;
    const ids = records.map((record) => (record && typeof record === 'object' ? String((record as { id?: unknown }).id ?? '') : ''));
    return ids.every(Boolean) ? ids : null;
  } catch {
    return null;
  }
}

/** 当前草稿是否仍是内置示例（空 / 损坏 / 示例 id 集合都算“没动过”） */
export function isUntouched(kind: PrivateKind, raw: string | null): boolean {
  if (!raw) return true;
  const ids = storedRecordIds(kind, raw);
  if (!ids) return true;
  const samples = KINDS[kind].samples;
  if (ids.length !== samples.length) return false;
  const sorted = [...ids].sort();
  const expected = [...samples].sort();
  return sorted.every((id, index) => id === expected[index]);
}

/** 校验要写入的 JSON 形态；不对返回 null */
export function validPrivatePayload(kind: PrivateKind, text: string): string | null {
  try {
    const data: unknown = JSON.parse(text);
    if (kind === 'enemies') {
      return data && typeof data === 'object' && Array.isArray((data as { records?: unknown }).records) ? text : null;
    }
    return Array.isArray(data) && data.length > 0 ? text : null;
  } catch {
    return null;
  }
}

async function fetchText(url: string): Promise<string | null> {
  try {
    const response = await fetch(url, { cache: 'no-store' });
    if (!response.ok) return null;
    return await response.text();
  } catch {
    return null;
  }
}

async function fetchManifest(): Promise<PrivateManifest | null> {
  const text = await fetchText(MANIFEST_URL);
  if (!text) return null;
  try {
    const data = JSON.parse(text) as { files?: unknown };
    if (!Array.isArray(data.files) || data.files.length === 0) return null;
    return {
      files: data.files.map((file) => {
        const item = file as Partial<PrivateManifestFile>;
        return { name: String(item.name ?? ''), size: Number(item.size) || 0, mtime: String(item.mtime ?? '') };
      }),
    };
  } catch {
    return null;
  }
}

function manifestKey(manifest: PrivateManifest): string {
  return JSON.stringify(manifest.files.map((file) => [file.name, file.size, file.mtime]));
}

export interface PrivateSeedResult {
  /** 没有个人数据（线上 / 未提供 manifest）时为 null */
  manifest: PrivateManifest | null;
  /** 本次实际写入草稿的类别 */
  seeded: PrivateKind[];
}

/** 第一步：写入敌人 / 行动 / 法术 / 部队草稿（只补“没动过”的类别） */
export async function seedPrivateData(): Promise<PrivateSeedResult> {
  const manifest = await fetchManifest();
  if (!manifest) return { manifest: null, seeded: [] };
  const seeded: PrivateKind[] = [];
  for (const kind of Object.keys(KINDS) as PrivateKind[]) {
    const config = KINDS[kind];
    if (!manifest.files.some((file) => file.name === config.file)) continue;
    const current = safeGet(config.key);
    if (!isUntouched(kind, current)) continue;
    const text = await fetchText(`${import.meta.env.BASE_URL}import/${config.file}`);
    if (!text) continue;
    const payload = validPrivatePayload(kind, text);
    if (!payload) continue;
    try {
      // 覆盖前留一份旧草稿，万一作者在示例上改过东西还能找回
      if (current) localStorage.setItem(`${config.key}:pre-seed-backup`, current);
      localStorage.setItem(config.key, payload);
      seeded.push(kind);
    } catch {
      /* 配额不足等：保持原样 */
    }
  }
  return { manifest, seeded };
}

/** 第二步：把行动卡插画写进 IndexedDB；manifest 没变化就跳过 */
export async function seedPrivateArt(manifest: PrivateManifest): Promise<number> {
  const key = manifestKey(manifest);
  if (safeGet(ART_MARKER_KEY) === key) return 0;
  if (!manifest.files.some((file) => file.name === 'action-art.json')) return 0;
  const text = await fetchText(`${import.meta.env.BASE_URL}import/action-art.json`);
  if (!text) return 0;
  let entries: Record<string, string>;
  try {
    const data: unknown = JSON.parse(text);
    if (!data || typeof data !== 'object' || Array.isArray(data)) return 0;
    entries = data as Record<string, string>;
  } catch {
    return 0;
  }
  const count = await putArts(entries);
  try {
    localStorage.setItem(ART_MARKER_KEY, key);
  } catch {
    /* ignore */
  }
  window.dispatchEvent(new Event(PRIVATE_SEED_EVENT));
  return count;
}
