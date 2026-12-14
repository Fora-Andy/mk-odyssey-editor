# AGENTS：接手本项目先读这里

**当前稳定标记：`v2026-12-14-stable`（代码基线，2026-12-14）；敌人冻结继续用 `v2026-12-13-enemy-freeze`。**

**敌人部分已冻结。** 完整交接：`docs/项目说明与交接_2026-12-11.md`；
敌人冻结与验收标准：`docs/敌人部分冻结_2026-12-13.md`；
下一阶段（卡牌等）交接：`docs/交接_2026-12-13_卡牌等页面阶段.md`；
**当前整体现状（2026-12-14，含本轮素材替换 / 表格导入 / PSD 双语）：`docs/交接_2026-12-14_整体现状.md`。**
**固化与回滚点：`docs/版本固化_2026-12-14.md`（tag `v2026-12-14-stable`，`743a3e0`）。**
**代码瘦身与优化记录：`docs/代码瘦身与优化_2026-12-14.md`。**

## 开工顺序

0. 读 `docs/交接_2026-12-14_整体现状.md`（最新整体现状）；
1. 读 `docs/交接_2026-12-13_卡牌等页面阶段.md`（若做卡牌/召唤）与 `docs/项目说明与交接_2026-12-11.md`；
2. `git status --short`、`git log --oneline -5`；
3. `npm test`（当前 71 文件 / 649 项）；
4. `npm run check:enemy-freeze`（确认敌人素材/布局/基线未被改动）；
5. 只改用户明确要的工作区；先找对应最近 `docs/施工单_*` / `docs/00_冲压预览/.../说明.md`。

## 敌人冻结（2026-12-13）

- **不要修改敌人**：`src/types/enemy/**`、`public/assets/enemy/**`、敌人像素基线、敌人证据；
- **不要缩放、移动、重裁、重上色任何现有敌人图片**；只有作者肉眼确认并提出修改需求才允许；
- 卡牌/召唤任务若碰到共享文件（`icons.ts`、`renderer.ts`、`geometry.ts`、`storage.ts`），改完必须跑
  `npm run check:enemy-freeze` + `npm test`；敌人画面有变化就停下问作者；
- 不要重跑 `scripts/capture-enemy-card-baseline-2026-12-06.mjs`（它同时重捕敌人和卡牌）。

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
npm run check:enemy-freeze
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/render-enemy-card-psd-2026-12-06.mjs
node scripts/ui-enemy-card-psd-2026-12-06.mjs
```

## 最近关键结论

- 敌人：**已冻结**；82 条 private 记录按作者 PSD 核对；普通护甲 66/66 严格居中，遁逸 16/16 按 PSD 145,44；抗性 25/25 按 PSD；右侧防御 1/2/3 枚 62px、2 枚沿切线倾斜；右侧能力 1 中/2 下/3 上；点燃红字 PS 烘焙。
- 攻击：46 尸菇、76 生化怪人 PSD 攻击层与记录差异大，待作者确认（敌人冻结期内不动）。
- 部队：费用 1–99（含 PSD 效果）、1–4 条效果等分、四色魔力、特殊标记 x2/+-/！。
- 部队抗性（2026-12-14 晚）：按作者 PSD 固定三槽（中→左→右，77×70，绝对定位不随数量变化）；
  越早出现的抗性越在上层；耐药性图标缩小到 75%（`UNIT_RESISTANCE_LAYOUT.iconScale`）；
  Armour 图层移到 (611,406) 157×147，`unit/psd/armour.png` 已重导。见 `docs/施工单_部队抗性固定槽位与护甲重定位_2026-12-14.md`。
- 分层 PSD 已覆盖敌人/行动/法术/神器/部队/召唤。
