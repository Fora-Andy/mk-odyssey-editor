/** 召唤板块记录：一侧版面（尖顶预览、平顶导出）。 */

export type SummonTileColor = 'blue' | 'green' | 'brown' | 'purple' | 'gray' | 'red' | 'white';

export interface SummonTileArt {
  /** 素材 id（浏览器里是 `summon-art:<id>`，也可能直接是 public/assets 下的路径） */
  assetId: string;
  /** 导入的图片本体（IndexedDB 里也存一份，这里存 dataUrl 以便导出项目） */
  dataUrl?: string;
  offsetX?: number;
  offsetY?: number;
  scale?: number;
}

export interface SummonTileRecord {
  schemaVersion: 1;
  id: string;
  number: string;
  title: string;
  /** 独立板块所属颜色（蓝色独立板块 / 绿色独立板块 ...） */
  color: SummonTileColor;
  art?: SummonTileArt;
  /** 导出时旋转角度（默认 60° 对齐印刷模板；可按板块微调） */
  rotation?: number;
  notes?: string;
}
