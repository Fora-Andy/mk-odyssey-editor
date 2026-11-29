import type { AssetStore } from './renderer';

export function assetUrl(path: string): string {
  return `${import.meta.env.BASE_URL}assets/${path}`;
}

/** 浏览器端图片资产库：按需加载并缓存。 */
export class ImageAssetStore implements AssetStore {
  private images = new Map<string, HTMLImageElement>();

  get(path: string): CanvasImageSource | undefined {
    return this.images.get(path);
  }

  /** 直接放入已解码的图片（用于上传的插画） */
  put(id: string, image: CanvasImageSource): void {
    this.images.set(id, image as unknown as HTMLImageElement);
  }

  /** 从 dataURL 解码并缓存（上传插画重载项目时用） */
  loadDataUrl(id: string, dataUrl: string): Promise<boolean> {
    return new Promise((resolve) => {
      if (this.images.has(id)) return resolve(true);
      const img = new Image();
      img.onload = () => {
        this.images.set(id, img);
        resolve(true);
      };
      img.onerror = () => resolve(false);
      img.src = dataUrl;
    });
  }

  async load(paths: string[]): Promise<string[]> {
    const unique = [...new Set(paths)];
    const failed: string[] = [];
    await Promise.all(
      unique.map(
        (path) =>
          new Promise<void>((resolve) => {
            if (this.images.has(path)) return resolve();
            const img = new Image();
            img.onload = () => {
              this.images.set(path, img);
              resolve();
            };
            img.onerror = () => {
              failed.push(path);
              resolve();
            };
            img.src = assetUrl(path);
          }),
      ),
    );
    return failed;
  }
}
