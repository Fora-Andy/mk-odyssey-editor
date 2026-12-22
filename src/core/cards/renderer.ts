/**
 * 法术 / 神器 / 部队卡原型渲染（程序绘制占位，不依赖实际素材）。
 *
 * 保留原有公开导出与函数签名；实现已按自然边界拆分到 `./render/`：
 * `shared.ts`（类型与绘制工具）、`spell.ts`、`artifact.ts`、`unit.ts`、`trim.ts`。
 */
export type { CanvasFactory, CardAssetStore, CardRenderResult, CardTextBlock } from './render/shared';
export { spellTextBlock, spellCardOps, renderSpellCard } from './render/spell';
export { artifactTextBlock, artifactCardOps, renderArtifactCard } from './render/artifact';
export { unitCardOps, renderUnitCard } from './render/unit';
export { renderOdysseyUnitBack } from './render/unit-back';
export { renderCardTrim } from './render/trim';
