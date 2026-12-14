/** 浏览器端素材路径拼装（纯函数，不依赖 DOM / IndexedDB，Node 也可安全导入）。 */
export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}assets/${path}`;
}
