# 历史验收/证据脚本归档索引（2026-12-15）

作者已确认首批 68 个历史验收/证据脚本归档，本目录由 2026-12-15 的执行提交建立。

- 归档位置：`scripts/archive/2026-11/`（37 个）与 `scripts/archive/2026-12/`（31 个）
- 类型：UI 验收 30、Render/证据 27、verify 5、诊断/检查 6
- 未删除任何脚本；活跃的 `package.json` / `AGENTS.md` / tests / `src` 依赖，以及当前 capture / 检查 / 预览 / 素材构建链路都保持在 `scripts/`
- 归档脚本内的相对 import 已按新目录重写；docs 与 `scripts/README.md` 中的 `scripts/<name>` 引用已更新
- 完整「旧路径 → 新路径」映射见 `manifest.json`；第二批 13 个导入/素材提取脚本本次未移动

## 2026-11（37）

```text
scripts/archive/2026-11/diag-2026-11-27.ts
scripts/archive/2026-11/diagnose-2026-11-27-attack-alignment.ts
scripts/archive/2026-11/diagnose-2026-11-27-component-compatibility.ts
scripts/archive/2026-11/evidence-2026-11-28-right-ability-final.ts
scripts/archive/2026-11/inspect-2026-11-27-component-regressions.ts
scripts/archive/2026-11/inspect-2026-11-28-feedback-overlap.ts
scripts/archive/2026-11/render-2026-11-27-attack-alignment-evidence.ts
scripts/archive/2026-11/render-2026-11-27-axis-evidence.ts
scripts/archive/2026-11/render-2026-11-27-component-compatibility-evidence.ts
scripts/archive/2026-11/render-2026-11-27-defence-triangle-evidence.ts
scripts/archive/2026-11/render-2026-11-27-evidence.ts
scripts/archive/2026-11/render-2026-11-27-footprint-evidence.ts
scripts/archive/2026-11/render-2026-11-27-region-rules-evidence.ts
scripts/archive/2026-11/render-2026-11-28-feedback-repro.ts
scripts/archive/2026-11/render-2026-11-28-three-region-evidence.ts
scripts/archive/2026-11/render-action-art-fade-evidence-2026-11-29.ts
scripts/archive/2026-11/render-action-badges-2026-11-28.ts
scripts/archive/2026-11/render-card-tabs-2026-11-28.ts
scripts/archive/2026-11/render-city-no-city-size-evidence-2026-11-29.ts
scripts/archive/2026-11/render-guard-no-city-evidence-2026-11-29.ts
scripts/archive/2026-11/render-sect-icons-2026-11-29.ts
scripts/archive/2026-11/render-selfdestruct-summon-attack-evidence-2026-11-29.ts
scripts/archive/2026-11/render-skill-icon-update-2026-11-29.ts
scripts/archive/2026-11/render-spell-timings-2026-11-30.ts
scripts/archive/2026-11/render-template-bleed-evidence-2026-11-29.ts
scripts/archive/2026-11/ui-acceptance-2026-11-27.mjs
scripts/archive/2026-11/ui-action-art-fade-2026-11-29.mjs
scripts/archive/2026-11/ui-attack-alignment-acceptance-2026-11-27.mjs
scripts/archive/2026-11/ui-axis-acceptance-2026-11-27.mjs
scripts/archive/2026-11/ui-right-ability-final-2026-11-28.mjs
scripts/archive/2026-11/ui-spell-timings-2026-11-30.mjs
scripts/archive/2026-11/ui-three-region-acceptance-2026-11-28.mjs
scripts/archive/2026-11/verify-2026-11-27-attack-alignment.ts
scripts/archive/2026-11/verify-2026-11-27-axis.ts
scripts/archive/2026-11/verify-2026-11-27.ts
scripts/archive/2026-11/verify-2026-11-28-ability-progressive.ts
scripts/archive/2026-11/verify-2026-11-28-left-combinations.ts
```

## 2026-12（31）

```text
scripts/archive/2026-12/render-reputation-2026-12-08.mjs
scripts/archive/2026-12/render-unit-effects-2026-12-08.mjs
scripts/archive/2026-12/render-unit-magic-2026-12-09.mjs
scripts/archive/2026-12/render-unit-magic-bg-2026-12-13.mjs
scripts/archive/2026-12/render-unit-price-2026-12-08.mjs
scripts/archive/2026-12/render-unit-recruit-layout-preview-2026-12-14.mjs
scripts/archive/2026-12/render-unit-resistances-preview-2026-12-14.mjs
scripts/archive/2026-12/render-unit-status-2026-12-09.mjs
scripts/archive/2026-12/ui-action-advanced-2026-12-13.mjs
scripts/archive/2026-12/ui-action-drag-highlight-2026-12-13.mjs
scripts/archive/2026-12/ui-artifact-template-2026-12-13.mjs
scripts/archive/2026-12/ui-card-drag-highlight-2026-12-13.mjs
scripts/archive/2026-12/ui-cards-dropdown-2026-12-05.mjs
scripts/archive/2026-12/ui-preview-size-2026-12-13.mjs
scripts/archive/2026-12/ui-private-seed-2026-12-04.mjs
scripts/archive/2026-12/ui-reputation-2026-12-08.mjs
scripts/archive/2026-12/ui-rich-text-2026-12-13.mjs
scripts/archive/2026-12/ui-spell-night-2026-12-13.mjs
scripts/archive/2026-12/ui-summon-city-walls-2026-12-04.mjs
scripts/archive/2026-12/ui-summon-edges-2026-12-04.mjs
scripts/archive/2026-12/ui-summon-element-walls-2026-12-04.mjs
scripts/archive/2026-12/ui-summon-locations-2026-12-03.mjs
scripts/archive/2026-12/ui-summon-psd-2026-12-05.mjs
scripts/archive/2026-12/ui-summon-traits-2026-12-04.mjs
scripts/archive/2026-12/ui-unit-effects-2026-12-08.mjs
scripts/archive/2026-12/ui-unit-magic-2026-12-09.mjs
scripts/archive/2026-12/ui-unit-magic-bg-2026-12-13.mjs
scripts/archive/2026-12/ui-unit-price-2026-12-08.mjs
scripts/archive/2026-12/ui-unit-recruits-2026-12-13.mjs
scripts/archive/2026-12/ui-unit-resistances-2026-12-14.mjs
scripts/archive/2026-12/ui-unit-status-2026-12-09.mjs
```

## 运行

从仓库根目录运行，命令统一使用下面这类路径：

```powershell
npx vite-node scripts/archive/2026-11/render-2026-11-27-evidence.ts
node scripts/archive/2026-12/ui-reputation-2026-12-08.mjs
```

UI 验收脚本仍按各自文件头注释的说明，需要本地 5199 服务与 9333 headless Chrome；没有提供这些服务的脚本不要直接运行。

## 维护

- 这些是历史验收/证据脚本，不再作为当前布局或视觉行为的唯一判据。
- 如需二次归档或删除，先读 `docs/方案_归档历史脚本_2026-12-15.md` 并重新确认引用关系。
