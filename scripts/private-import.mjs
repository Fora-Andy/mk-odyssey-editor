/**
 * 个人数据（仓库外）的读取逻辑，dev / preview / serve-dist 三处共用。
 *
 * 数据目录默认 `F:\dsh\MK\odyssey-private\import`（可用环境变量 MK_PRIVATE_IMPORT_DIR 覆盖）。
 * 只暴露 5 个固定文件名，避免把任意路径读出去；文件不存在时返回 null，让调用方回退到静态文件。
 */
import fs from 'node:fs';
import path from 'node:path';

export const PRIVATE_IMPORT_FILES = [
  'enemies-project.json',
  'actions.json',
  'spells.json',
  'units.json',
  'action-art.json',
];

/** 默认数据目录：仓库根目录的上一级 / odyssey-private / import */
export function defaultPrivateDir(rootDir) {
  if (process.env.MK_PRIVATE_IMPORT_DIR) return path.resolve(process.env.MK_PRIVATE_IMPORT_DIR);
  return path.resolve(rootDir, '..', 'odyssey-private', 'import');
}

function statFile(file) {
  try {
    const stat = fs.statSync(file);
    return stat.isFile() ? stat : null;
  } catch {
    return null;
  }
}

/** 生成清单（名字 / 大小 / 修改时间）；目录不存在或没有数据文件时返回 null */
export function readManifest(dir, files = PRIVATE_IMPORT_FILES) {
  const entries = [];
  for (const name of files) {
    const file = path.join(dir, name);
    const stat = statFile(file);
    if (!stat) continue;
    entries.push({ name, size: stat.size, mtime: new Date(stat.mtimeMs).toISOString() });
  }
  if (!entries.length) return null;
  return { files: entries };
}

/** 读取清单里允许的文件；不存在返回 null */
export function readPrivateJson(dir, name, files = PRIVATE_IMPORT_FILES) {
  if (!files.includes(name)) return null;
  const file = path.join(dir, name);
  const stat = statFile(file);
  if (!stat) return null;
  return fs.readFileSync(file);
}
