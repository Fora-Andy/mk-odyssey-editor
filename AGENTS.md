# AGENTS：接手本项目先读这里

**当前稳定标记：`v2026-12-11-stable`。完整交接文档：`docs/项目说明与交接_2026-12-11.md`。**

## 开工顺序

1. 读 `docs/项目说明与交接_2026-12-11.md`；
2. `git status --short`、`git log --oneline -5`；大量功能可能仍未提交；
3. `npm test`（当前 60 文件 / 581 项）；
4. 只改用户明确要的工作区；先找对应最近 `docs/施工单_*` / `docs/00_冲压预览/.../说明.md`。

## 绝对不要

- 不要提交 `F:\dsh\MK\odyssey-private` 的个人数据；
- 不要部署 / push，除非用户明确要求；
- 不要用 `ag-psd` 的 `layer.canvas` 直接导出带图层效果（浮雕/投影/外发光）的素材；必须 Photoshop 烘焙；
- 不要把普通敌人护甲移出中心：中心 x=230.5（461 画布，宽 123 时 x=169）；只有遁逸主护甲保留 x=145；
- 不要重排护甲右侧冰/火/飞翼等固定图标；
- 不要删卡牌 TySh 文本层的隐藏栅格备份；
- 不要静默重跑像素基线；有意改视觉才跑 capture，并在文档说明原因。

## 常用命令

```powershell
npm test
npm run build
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/capture-enemy-card-baseline-2026-12-06.mjs
node node_modules/vite-node/vite-node.mjs scripts/render-enemy-card-psd-2026-12-06.mjs
node scripts/ui-enemy-card-psd-2026-12-06.mjs
```

## 最近关键结论

- 敌人：82 条 private 记录按作者 PSD 核对；普通护甲 66/66 严格居中，遁逸 16/16 按 PSD 145,44；抗性 25/25 按 PSD。
- 攻击：46 尸菇、76 生化怪人 PSD 攻击层与记录差异大，待作者确认。
- 部队：费用 1–99（含 PSD 效果）、1–4 条效果等分、四色魔力、特殊标记 x2/+-/！。
- 分层 PSD 已覆盖敌人/行动/法术/神器/部队/召唤。
