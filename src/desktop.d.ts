/** 桌面壳（Electron）通过 preload 暴露的最小 API；网页版不存在。 */
export {};

declare global {
  interface Window {
    odysseyDesktop?: {
      zoom: {
        get(): Promise<number>;
        set(factor: number): Promise<number>;
        onChange(listener: (factor: number) => void): () => void;
      };
    };
  }
}
