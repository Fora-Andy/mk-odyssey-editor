# 脚本说明（资产提取管线）

> 2026-12-15：作者已确认，首批 68 个历史验收/证据脚本已归档到 `scripts/archive/2026-11/` 与 `scripts/archive/2026-12/`。下文中对应命令路径已改为归档路径；完整迁移索引见 `scripts/archive/README.md`（旧→新映射见 `scripts/archive/manifest.json`）。当前 capture / 检查 / 预览 / 素材构建脚本仍在 `scripts/`。

## 1. 扫描 PSD 布局

```powershell
cd "F:\dsh\MK\生成器\卡牌图片生成器"
node scripts/scan-enemies.mjs data/enemy-layouts.json `
  "F:\dsh\MK\mk民间扩展\奥德赛\敌人\绿色敌人\01鬼魂.psd" `
  "F:\dsh\MK\mk民间扩展\奥德赛\敌人\绿色敌人\13双头骷髅兵.psd"
```

输出 `data/enemy-layouts.json`：

- `layers[]`：图层名、类型（smart/text/raster）、包围盒 `x/y/w/h`、智能对象的 `quad`（transform 四角）、内嵌源文件名与 hash、字体信息。
- `sources{}`：按 hash 去重的内嵌源文件清单（已写入 `tmp/embedded/`）。

> **摆放必须用 `quad`（transform 四边形），不要用包围盒**：包围盒是可见内容范围，属性攻击、城防、宗派这类源文件带透明边距，两者差 20–30%。

## 2. 导出干净图标（Photoshop）

思路（Photoshop 2021 COM 自动化，脚本只读打开、不保存原 PSD）：

- **图标底图**：打开 `tmp/embedded/` 里的智能对象源文件，隐藏所有 `LayerKind.TEXT` 图层，`exportDocument(SAVEFORWEB, PNG, transparency)`。
- **整卡底图**：打开原 PSD，隐藏图标层与所有文字层，导出 461×461 PNG。
- **卡片内栅格图标**（如 50 的蜘蛛网、名媛数字）：隐藏全部图层后只显示目标层（及所在组），整页导出后再按 `quad` 裁切。
- 导出的资产统一放到 `public/assets/enemy/icons/` 与 `public/assets/enemy/base/`。

本轮用过的 JSX 模板已固化在 `docs/` 说明里；重新提取时按同样的「隐藏非目标层 → 导出 → 裁切」流程即可。

## 3. 校验资产

```powershell
npx vite-node scripts/check-assets.ts
```

检查 `ICONS` 与 `ENEMIES` 引用的所有文件是否存在；缺失会以非零码退出。

## 4. 离线出样张

```powershell
npx vite-node scripts/render-sample.ts
```

输出到 `tests/output/`：每张卡的 461 设计图、378 裁切、449 出血。

## 5. 旧表导入覆盖率

```powershell
npx vite-node scripts/preview-import.ts <事实表.csv>
```

打印可导入行数、需要人工整理的字段明细、缺图标清单。
`scripts/render-imported.ts <csv> 02 04` 可把导入记录直接渲染成 PNG 冒烟。

## 6. 轻量扫描（不导出源文件）

```powershell
node scripts/scan-brief.mjs data/psd-brief.json "…\敌人"
```

只记录图层名与内嵌源名，用于盘点 82 张卡用到哪些图标。

## 7. 批量导出 82 张底图

对事实表的每一条按 `编号` / `源PSD` 找到 PSD（找不到时按编号前缀兜底），在 Photoshop 里：

1. 隐藏所有 `LayerKind.TEXT` 图层；
2. 保留组（组里可能装插画），逐个图层按包围面积判断：面积 < 40000 px² 视为图标/数字，隐藏；
3. 导出 461×461 PNG 到 `public/assets/enemy/base/imported/<编号>.png`；
4. 关闭不保存。

同时生成 `src/data/imported-bases.json`（供 App 预加载）。这一步只读原 PSD，不改源文件。

## 8. 生成逐卡布局 overrides

```powershell
node scripts/scan-layouts.mjs data/psd-layouts.json "…\敌人"
npx vite-node scripts/build-overrides.ts <事实表.csv> data/psd-layouts.json src/data/overrides.json
```

- `scan-layouts` 只记录坐标、transform 四边形、源名与文字，不导出源文件。
- `build-overrides` 按语义把图层匹配到槽位：护甲（含第二枚）、攻击段（按元素+纵序）、抗性（按横序）、名望横幅、召唤六角、声誉、宗派、虚设城防、攻击能力；输出未解析清单。
- 匹配表在脚本里的 `SOURCE_ICON` / `RESIST_SOURCE`，新增图标时同步维护。

## 9. 数字/名望烘焙

- 数字：用 PS 打开智能对象源（`tmp/embedded/*Armour.psd` 等），按值改文字并导出整枚图标。规则：1 位数用原字号；2 位数 **0.75× 字号、底边对齐、水平居中**（作者原卡做法）。`public/assets/enemy/baked/<图标>/<值>.png`，清单 `src/data/baked.json`。
- 名望：原字体绝版，只能用图片。母版 `F:\dsh\MK\mk民间扩展\PnP\小怪名望用数字.psd`（金版，缺 3/9），缩放统一到高 57px；`src/data/renown.json` 记录白/金两套。
- **注意**：PS COM 自动化可能留下僵尸进程；跑完务必 `Quit()`，若仍残留用 `Get-CimInstance Win32_Process -Filter "Name='Photoshop.exe'" | Invoke-CimMethod -MethodName Terminate` 清理，否则下次启动会报 `CO_E_SERVER_EXEC_FAILURE`。

## 10. 图标可见框 / 凸包（2026-11-27 返回布局用）

```powershell
npx vite-node scripts/measure-icon-shapes.ts
```

读取 `ICONS` 引用的全部 PNG，按 alpha > 8 量出可见外接框与可见像素凸包，写入
`src/data/icon-shapes.json`（按资产路径索引、坐标归一化）。攻击段用它把“参考 quad”
和“实际可见内容”分开；右侧能力用凸包求“完整落在裁切圆内并贴边”的平移量。
换图标素材后必须重跑。

## 11. 三区域返修自检与验收图

```powershell
npx vite-node scripts/archive/2026-11/verify-2026-11-27.ts
npx vite-node scripts/archive/2026-11/render-2026-11-27-evidence.ts
```

- `verify`：按真实 PNG 的 alpha 像素检查右侧能力是否在裁切圆内、贴边间隙、
  图标之间重叠、双召唤是否遮挡名望数字。
- `render-*-evidence`：生成 `docs/00_冲压预览/2026-11-27_三区域返修/` 下的
  作者 PSD 对照图、攻击区放大图、新顺序图、双召唤放大图、通用 1/2/3 段攻击与
  1/2/3 项能力诊断图（含裁切圆/安全圆/可见凸包辅助线）。

`scripts/archive/2026-11/diag-2026-11-27.ts` 只做盘点：从作者 overrides（PSD quad）归纳各元素
参考尺寸、右侧能力尺寸众数与召唤位置，输出到
`F:\dsh\MK\_analysis\card_generator\fix-2026-11-27\author-geometry-summary.json`。

## 12. 真实界面验收（Chrome headless + CDP）

```powershell
# 终端 A
npm run dev -- --port 5199 --strictPort
# 终端 B：启动 headless Chrome（9333）
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --disable-gpu `
  --remote-debugging-port=9333 --user-data-dir="…\chrome-profile" about:blank
# 终端 C
node scripts/archive/2026-11/ui-acceptance-2026-11-27.mjs
```

`scripts/cdp.mjs` 是极简 CDP 客户端（Node 24 自带 WebSocket）。验收脚本会新建无覆盖
临时记录、切换 1/2/3 段攻击与 1/2/3 项能力、加名望+双召唤+宗派/蛛网、拦截
`<a download>.click()` 拿到界面实际导出的 PNG，验证未标定组合阻止导出，最后删除临时记录。
截图与导出件写入 `docs/00_冲压预览/2026-11-27_三区域返修/UI验收/`。

> 该脚本对应 2026-11-27 上一轮三区域返修；续修后中槽/混合攻击行为已变，
> 仅作历史界面验收记录，不要用它判断当前布局。

## 13. 混合攻击解叠 + 水平中轴续修（2026-11-27 第二轮）

```powershell
npx vite-node scripts/archive/2026-11/verify-2026-11-27-axis.ts
npx vite-node scripts/archive/2026-11/render-2026-11-27-axis-evidence.ts
node scripts/archive/2026-11/ui-axis-acceptance-2026-11-27.mjs
```

- `verify-*-axis`：真实 alpha 像素检查五种混合攻击的可见重叠、数字保护区覆盖，
  以及右侧第 1 项的真实像素中心是否在 y=230.5。
- `render-*-axis-evidence`：输出 `docs/00_冲压预览/2026-11-27_混合攻击与中轴续修/`，
  含混合攻击修复前后对照、混合攻击通用求解诊断、1/2/3 项能力中轴辅助线、
  65 中轴/legacy 对照、三物理与 13/68/75 回归。
- `ui-axis-acceptance`：真实界面新建临时记录，设置「物理2+火焰1+寒冰4」与
  迅捷/残暴/笨重，保存预览、整页截图和界面实际导出的 378 PNG，最后删除临时记录。

`scripts/measure-icon-shapes.ts` 现在同时测量**数字保护区**（烘焙数字与空白素材的差异
外接框，逐值 + 0–9 并集）；改 `src/data/icon-shapes.json` 后必须重跑，否则混合攻击的
数字保护会失准。

## 14. 双段共线与安全圆返修（2026-11-27 第三轮）

```powershell
npx vite-node scripts/archive/2026-11/verify-2026-11-27-attack-alignment.ts
npx vite-node scripts/archive/2026-11/render-2026-11-27-attack-alignment-evidence.ts
node scripts/archive/2026-11/ui-attack-alignment-acceptance-2026-11-27.mjs
```

- `verify-*-attack-alignment`：用最终烘焙 PNG 的真实 alpha 像素检查 36 种双段、
  4 种三段和 7 种 1／2／3 段签名回归，输出 `真实像素验收.json`。
- `render-*-attack-alignment-evidence`：生成双段／三段／签名总览、作者 PSD 对照、
  461／378 正式图和辅助线图，输出到
  `docs/00_冲压预览/2026-11-27_双段共线与圆界返修/`。
- `ui-attack-alignment-acceptance`：在真实界面切换 4 组三段和 8 组双段，保存预览，
  实际导出双冰 378 PNG，最后清理临时记录。
- `diagnose-2026-11-27-attack-alignment.ts`：仅在需要定位候选位置、共线或安全圆问题时
  使用的辅助诊断脚本。

UI 脚本需要临时启动 5199 开发服务和 9333 独立 headless Chrome；验收结束后必须停止，
不能留下后台服务。当前施工结果和范围边界见
`docs/施工报告_双段共线与圆界返修_2026-11-27.md`。45 的四段攻击只做渲染回归，
不计入本轮最多三段安全圆验收。

## 15. 跨组件自适应布局返修（2026-11-27 第四轮）

```powershell
npx vite-node scripts/archive/2026-11/diagnose-2026-11-27-component-compatibility.ts
npx vite-node scripts/archive/2026-11/inspect-2026-11-27-component-regressions.ts
npx vite-node scripts/archive/2026-11/render-2026-11-27-component-compatibility-evidence.ts
```

- `diagnose-*-component-compatibility`：复现三段攻击与无／单／双召唤的冲突，输出修复前后图和布局数据。
- `inspect-*-component-regressions`：检查现有样本与复杂签名组合的圆界和召唤重叠。
- `render-*-component-compatibility-evidence`：生成 14 组 461／378 实图、辅助线、组合矩阵和
  `组件兼容验收.json`，输出到 `docs/00_冲压预览/2026-11-27_组件兼容返修/`。
- 当前规则：先确定非攻击组件位置，再按真实凸包与数字区避障；需要移动时同时比较位移和贴圆代价，
  零位移安全解保持不动。不得恢复只检查攻击之间距离的 isolated 布局。
- 当前结果及五张真实页面导出验收见 `docs/施工报告_组件兼容返修_2026-11-27.md`。

## 16. 敌人 Token 区域规则修订（2026-11-27 第五轮）

```powershell
npx vitest run tests/enemy-region-rules-2026-11-27.test.ts tests/adapter.test.ts tests/import.test.ts
npx vite-node scripts/archive/2026-11/render-2026-11-27-region-rules-evidence.ts
npm test
npm run build
npx vite-node scripts/archive/2026-11/verify-2026-11-27-axis.ts
npx vite-node scripts/archive/2026-11/verify-2026-11-27-attack-alignment.ts
```

- `defence-layout.ts`：护甲左右分类白名单、各三个固定槽、真实可见尺寸校准；左侧仅城防／无城防／贪婪／自爆／黑夜之子，其余防御在右。屏障由适配器归一到全局攻击能力，不再放顶部。
- `bottom-profiles.ts`：派系覆盖蛛网；正／负声誉分别利用拇指／手腕弧度放置派系或蛛网。声誉／派系／蛛网允许任意两项复合，禁止三项同时存在。
- 编辑器左右防御、奖励和召唤均限制可选数量；守卫清空必须同时删除 `guard` 与旧 `def.*` 覆盖。
- 证据位于 `docs/00_冲压预览/2026-11-27_区域规则修订/`：18 组 461／378／辅助线图、三页矩阵、`区域规则验收.json`、`页面交互验收.json`。
- 当前完整结果：19 个测试文件／180 条测试通过，TypeScript 与 Vite 构建通过，旧攻击真实像素回归 47 组通过。详见 `docs/施工报告_区域规则修订_2026-11-27.md`。
- 本轮只改生成器及导入器代码，不改原始 PSD、事实表数据或行动卡。



## 17. 防御三角与遁逸返修（2026-11-27 第六轮）

```powershell
npx vitest run tests/enemy-defence-triangle-2026-11-27.test.ts tests/enemy-region-rules-2026-11-27.test.ts tests/adapter.test.ts
npx vite-node scripts/archive/2026-11/render-2026-11-27-defence-triangle-evidence.ts
npm test
npm run build
npx vite-node scripts/archive/2026-11/verify-2026-11-27-axis.ts
npx vite-node scripts/archive/2026-11/verify-2026-11-27-attack-alignment.ts
```

- `defence-layout.ts`：左右三角簇、共享右侧队列与容量、遁逸专用双槽、整簇安全圆／护甲数字约束求解。右侧顺序为抗性 → 守卫 → 其它右防御；普通最多 3 项，遁逸最多 2 项。
- `adapter.ts`：主／副护甲实际数字区进入布局约束；作者显式 overrides 保留。
- `render-2026-11-27-defence-triangle-evidence.ts`：输出 14 组 461／378／辅助线实图、三页矩阵、`防御三角与遁逸验收.json`，目录为 `docs/00_冲压预览/2026-11-27_防御三角与遁逸返修/`。
- 同目录 `浏览器交互验收.json` 记录共享上限、遁逸超员处理、守卫自动换槽画布哈希、切换类型清理旧覆盖及临时卡清理。
- 当前结果：20 个测试文件／189 条测试通过，生产构建通过，旧攻击真实像素回归 47 组通过。详见 `docs/施工报告_防御三角与遁逸返修_2026-11-27.md`。
- 本节取代第 16 节“左右固定槽”的描述；不得恢复右侧能力式圆周散点排列。


## 18. 攻击能力与底部奖励占地返修（2026-11-27 第七轮）

```powershell
npx vitest run tests/enemy-footprint-2026-11-27.test.ts tests/enemy-region-rules-2026-11-27.test.ts
npx vite-node scripts/archive/2026-11/render-2026-11-27-footprint-evidence.ts
npm test
npm run build
npx vite-node scripts/archive/2026-11/verify-2026-11-27-axis.ts
npx vite-node scripts/archive/2026-11/verify-2026-11-27-attack-alignment.ts
```

- `ability-geometry.ts`：1／2／3 项分别采用 1.00／0.88／0.72 基准尺度；以实际可见中心求等距位置，越界或严重遮挡时整组同步收小。中槽 0°、`y=230.5` 不变。
- `bottom-profiles.ts`：声誉与派系／蛛网按实际轮廓在拇指／手腕右侧复合，联合可见范围必须落在双召唤 `y=309…404` 的 95px 包络内。
- `adapter.ts`：右侧攻击能力的跨区冲突检查包含抗性，避免漏检。
- `render-2026-11-27-footprint-evidence.ts`：生成 14 组 461／378／辅助线和局部放大实图，输出 `占地验收.json` 到 `docs/00_冲压预览/2026-11-27_能力与奖励占地返修/`。
- 真实编辑器三／二／一项切换、正负声誉及双召唤截图和清理记录位于同目录。
- 当前结果：21 个测试文件／197 条测试通过，生产构建通过，旧攻击真实像素回归 47 组通过。详见 `docs/施工报告_能力与奖励占地返修_2026-11-27.md`。
- 本节取代前文关于攻击能力“不整组缩小”、声誉组合“低重叠／上下分离”的旧描述；其它防御、召唤和攻击签名规则不变。

## 19. 三区域对照返修与真实编辑器穷举回归（2026-11-28）

```powershell
npx vitest run tests/enemy-footprint-2026-11-27.test.ts tests/enemy-left-defence-independence-2026-11-28.test.ts tests/enemy-region-rules-2026-11-27.test.ts tests/enemy-mixed-axis-2026-11-27.test.ts
npx vite-node scripts/archive/2026-11/render-2026-11-28-three-region-evidence.ts
node scripts/archive/2026-11/ui-three-region-acceptance-2026-11-28.mjs
npm test
npm run build
npx vite-node scripts/archive/2026-11/verify-2026-11-28-left-combinations.ts
npx vite-node scripts/archive/2026-11/verify-2026-11-27-axis.ts
npx vite-node scripts/archive/2026-11/verify-2026-11-27-attack-alignment.ts
```

- `adapter.ts`：护甲及左右防御不再是左侧攻击的障碍；右侧能力在真实底部奖励框确定后求解，接收护甲、防御、名望和奖励轮廓。声誉／派系／蛛网层级为 `80／75／65`。
- `ability-geometry.ts`：第 1／2／3 项仍为中／下／上；中槽 `0°、y=230.5`，下槽首选 `50°`、上槽首选 `-19.3°`。逐级追加且前槽严格锁定：新增项从原尺寸起，在每档尺度先搜索完整允许角度，再以 `2%` 步进缩小至最低 `70%`；不得移动或缩小已有项。真实可见凸包的相互／跨区重叠上限均为 `3%`，完整轮廓在红圈内。
- `bottom-profiles.ts`：正声誉伴生锚点 `(286,328)`，负声誉 `(286,380)`；派系／蛛网位于拇指列左侧的手腕夹角，不放在拇指上，继续受双召唤 `95px` 高度包络约束。
- `adapter.ts`：右侧能力避障与终审使用同一阈值；跨区目标包括护甲、防御、名望及奖励，`fakeCity.wall／cross` 也必须匹配，不能用带整体结尾的 `fakeCity\.` 正则漏检。
- `render-2026-11-28-feedback-repro.ts`：生成当前 18 组反馈同状态复核，以及正负声誉 × 三派系／蛛网；输出 `矩阵_当前复核.png` 和 `当前复核.json`，旧错误图只保留在 `证据_修复前_*`。
- `ui-three-region-acceptance-2026-11-28.mjs`：自动启动并关闭独立 Vite／Chrome，真实操作 28 组状态，界面实际导出 6 张 378 PNG；无声誉、负声誉分别逐项点击迅捷→刺杀→残暴，比较前序坐标和尺寸完全一致。Chrome 配置必须放在 Vite 项目外的 `_analysis` 缓存目录。
- `verify-2026-11-28-ability-progressive.ts`：12 种已标定能力 × 5 种奖励场景，共 7320 个几何／碰撞布局；最终失败 0。该数量不代表逐张人工看图。
- 最终结果：24 个测试文件／212 条测试通过；生产构建通过；真实界面 28 组、6 张导出、临时卡及服务清理全部通过。详见 `docs/施工报告_三区域对照返修_2026-11-28.md`。
- **本节取代第 18 节及本节旧版的数量缩放、整组联动缩放、宽松重叠阈值描述**；左侧数字字形／红圈独立检查、防御三角、遁逸和共享容量规则继续有效。

## 20. 右侧能力统一尺度 + 倾斜对称模板（2026-11-28 二期）

```powershell
npx vite-node scripts/archive/2026-11/evidence-2026-11-28-right-ability-final.ts
npx vite-node scripts/archive/2026-11/verify-2026-11-28-ability-progressive.ts
node scripts/archive/2026-11/ui-right-ability-final-2026-11-28.mjs
npm test
npm run build
```

- 作者二期指令：所有右侧图标**同一整体缩放**；预留右上（2～3 防御）与右下（声誉／蛛网）后的右侧为**安全区**；第一项在水平线附近（可略低于中线），第 2／3 项相对第一项 **±28° 对称**；图标尽量大，允许边缘被内容遮住一点点。
- `ability-geometry.ts`：固定 `RIGHT_ABILITY_SAFE_ZONE`（含 2／3 防御、声誉模板槽、派系、蛛网、名望、双召唤）；第一项 `φ=0…22°`、第 2 项 `φ+28°`、第 3 项 `φ−28°`；每个图标组合搜索**唯一整体尺度**（1 项 100%，2 项 0.76–1.00，3 项 0.69–1.00），组内绝不同尺度；最终审计多图标第一项允许 `230.5…280`，项间 ≤3%，被实际内容遮挡 ≤10%。
- `adapter.ts`：右侧能力 `z=35`，位于防御（40）与奖励（60–80）之下；自动模式忽略 `attackAbility.*` 旧坐标并告警，手工模式保留并终审最终生效框。
- `evidence-2026-11-28-right-ability-final.ts`：按作者二期状态（护甲 1、冰／物抗 2 枚、刺杀→迅捷→残暴、无底图无底部）保存记录、求解/最终框、461／378、凸包调试和同裁切对照；含 1／2／3 项整体尺度与自动/手工 overrides 边界。
- `verify-2026-11-28-ability-progressive.ts`：求解器矩阵 12 图标 × 1／2／3 项共 **1464** 组，失败 0；最终 VM 矩阵顶防 0／1／2／3 × 底部 3 种 × 1464 共 **17568** 组，失败 0、`layoutIssues` 0。二期不再比较 1→2→3 前序尺寸（作者选择“按数量放大”）。
- `ui-right-ability-final-2026-11-28.mjs`：真实控件从「+ 新建」开始，冰抗＋物抗，依次点选刺杀→迅捷→残暴；逐步保存 461、第 3 项界面实际导出 378，并验证自动/手工旧覆盖边界。Chrome 配置放在 `_analysis` 缓存目录并自动清理。
- 关键结果：示例三项同 **85%**、角度 `8°/36°/−20°`、中心 `(385.8,252.3)／(353.6,320.0)／(375.5,177.7)`；项间交叠 0.2%／2.8%／0，均为软阴影（0 个 ≥96 不透明度共同像素）；与固定安全区遮挡 4.9%。
- **本节取代第一节的逐图标缩放、扇区二维搜索、118×118 内收、前两项锁定结论**；也取代第 19/20 节旧版的 `70%`/`3%`/贴弧描述。左侧攻击全组合、防御三角、遁逸和共享容量规则继续有效。
- 最终结果：25 个测试文件／277 条测试通过；生产构建通过；真实界面 5 组、1 张 378 导出、`clean=true`、`runtimeStopped=true`。详见 `docs/施工报告_右侧能力统一尺度二期_2026-11-28.md`。
## 21. 召唤板块（2026-12-02 起）

```powershell
node node_modules/vite-node/vite-node.mjs scripts/build-summon-terrains.mjs
node node_modules/vite-node/vite-node.mjs scripts/build-summon-location-layout.mjs
node node_modules/vite-node/vite-node.mjs scripts/build-summon-element-walls.mjs
node node_modules/vite-node/vite-node.mjs scripts/build-summon-city-walls.mjs
node node_modules/vite-node/vite-node.mjs scripts/build-summon-traits.mjs
node node_modules/vite-node/vite-node.mjs scripts/preview-summon-terrains.mjs
node node_modules/vite-node/vite-node.mjs scripts/preview-summon-locations.mjs
node node_modules/vite-node/vite-node.mjs scripts/preview-summon-element-walls.mjs
node node_modules/vite-node/vite-node.mjs scripts/preview-summon-city-walls.mjs
node node_modules/vite-node/vite-node.mjs scripts/preview-summon-traits.mjs
node node_modules/vite-node/vite-node.mjs scripts/preview-summon-edges.mjs
node scripts/serve-dist.mjs 5199
node scripts/archive/2026-12/ui-summon-locations-2026-12-03.mjs
node scripts/archive/2026-12/ui-summon-element-walls-2026-12-04.mjs
node scripts/archive/2026-12/ui-summon-city-walls-2026-12-04.mjs
node scripts/archive/2026-12/ui-summon-traits-2026-12-04.mjs
node scripts/archive/2026-12/ui-summon-edges-2026-12-04.mjs
```

- `build-summon-*.mjs` 只读作者 PSD：地形/地点/元素墙/城墙/特性各自输出素材与 `src/data/summon-*-layout.json`；地形来自 `image_已置入地形.psd` 的「地形」组（森林、湖是智能对象），其余来自 `image_已置入地形与地点.psd`；**不要**再跑地点提取脚本去读新版同名 PSD（该 PSD 已换成墙工作版本，不含「地点」组）。
- 边规则（2026-12-04）：下方四条边只能放四种墙，上方两条边只能放蓝1/绿1/棕1；规则在 `src/core/summon/elements.ts` 与 `src/core/summon/edge-rules.ts`，渲染器与界面共用。`tests/summon-edges-2026-12-04.test.ts` 覆盖清洗、迁移与上边标记像素。
- `dump-psd-layers.mjs`：通用 PSD 图层坐标导出（层级路径 / left / top / 宽高 / 中心 / 隐藏 / 是否有像素，可 `--json`、`--only 关键词`、`--pixels`）。接到新 PSD 时先跑它看图层摆在哪，再决定读哪一组；不要靠肉眼估坐标。
- 召唤标记位置按**裁切线**计算（`renderer.ts` 的 `CUT_APOTHEM` / `MARKER_TRIM_MARGIN`）：整枚标记必须落在青色冲压线以内；不要改回「从边中点内收固定像素」，作者已因压线返工过一次。
- `ui-summon-edges-2026-12-04.mjs` 是整套召唤板块 UI 的验收脚本：除边规则外，还会检查「没有 `<select>`、没有未包裹/白色原生字段」这项界面约束，改动召唤板块属性面板后必须重跑。
- Chrome 使用独立 profile（放 `_analysis` 缓存目录），验收结束关闭 5199 / 9333 临时服务。

## 22. 个人数据自动装载（2026-12-04）

```powershell
node node_modules/typescript/bin/tsc -b --force
node node_modules/vite/bin/vite.js build
node scripts/serve-dist.mjs 5199
node scripts/archive/2026-12/ui-private-seed-2026-12-04.mjs
```

- 个人数据仍放在仓库外 `F:\dsh\MK\odyssey-private\import\`（`enemies-project.json` / `actions.json` / `spells.json` / `units.json` / `action-art.json`，当前 82 / 62 / 40 / 30 + 62 张插画）。
- `scripts/private-import.mjs`：生成 manifest、只放行这 5 个文件名；`vite.config.ts` 的 `mk-private-import` 插件在 dev / preview 提供 `/import/manifest.json` 与 `/import/<文件>.json`；`scripts/serve-dist.mjs` 在本地预览 dist 时提供同样的路由。线上静态站点没有这些路由。
- `src/core/private-seed.ts` + `src/main.tsx`：渲染前只补「没动过」的草稿（localStorage 为空、仍是内置示例或损坏），已有编辑不覆盖；覆盖前备份到 `<storageKey>:pre-seed-backup`。插画写 IndexedDB 后派发 `mk-art-updated`，行动卡工作台据此重绘。
- `tests/private-seed-2026-12-04.test.ts`：判定逻辑（不覆盖已有草稿、形态校验）。
- `scripts/archive/2026-12/ui-private-seed-2026-12-04.mjs`：真实浏览器三个场景（自动装载 82/62/40/30 + 62 插画；改名后刷新保留；拦截 `/import/*.json` 模拟线上 → 示例 5/2/9/2、插画 0）。证据在 `docs/00_冲压预览/2026-12-04_个人数据自动载入/`。
- 注意：`npm run deploy` 会 build 本机 dist，但个人 JSON 不在 `public/`、不进 dist，不会被带上线；不要把它们复制进 `public/` 或 `src/data/`。

## 23. 召唤板块分层 PSD（2026-12-05）

```powershell
# 模板原图素材：作者 模板.pdf → 300 DPI 整页 PNG（需要 Python + PyMuPDF）
python scripts/build-summon-template-page.py
# 重构前基线（只在确认视觉变化是有意为之以后才重跑覆盖）
node node_modules/vite-node/vite-node.mjs scripts/capture-summon-psd-baseline-2026-12-05.mjs
# PSD 样本（3665×2527 模板整页）+ 图层树/坐标回读报告 + 合成对照
node node_modules/vite-node/vite-node.mjs scripts/render-summon-psd-2026-12-05.mjs
# 自动测试（基线 10 项 + PSD 回读 23 项）
node node_modules/vitest/vitest.mjs run tests/summon-design-baseline-2026-12-05.test.ts tests/summon-psd-2026-12-05.test.ts
# 真实浏览器（先 dist 5199 + headless Chrome 9333）
node scripts/serve-dist.mjs 5199 /
node scripts/archive/2026-12/ui-summon-psd-2026-12-05.mjs
```

- **唯一图层清单**是 `src/core/summon/layers.ts` 的 `summonLayerSpecs`：元素选择、设计坐标、尺寸、旋转、Canvas 从底到顶顺序、PSD 组归属都在这里。`renderer.ts` 和 `export-psd.ts` 只能遍历它；**禁止**在 PSD 导出里另抄地点坐标、墙坐标、标记公式或特性参数，否则会出现「编辑器一个位置、PSD 另一个位置」的双轨问题。
- **图层顺序（作者 2026-12-05 用 Photoshop 纠正过一次）**：`ag-psd` 的 `children` 是 **PSD 图层记录顺序（从底到顶）**，Photoshop 面板显示时反向。所以 `children` 直接沿用 Canvas 顺序（根组 `01 地形 → 05 地点特性`，组内先画的在前），**不要反转**；报告 / 测试 / 对照图用 `summonPsdLayerTree().panelOrder` 反成面板顺序（`00 模板原图 → 05→01`）。改顺序先改 `SUMMON_LAYER_GROUPS` / 清单，不要直接改 `children` 数组。
- **模板整页**：`src/core/summon/page.ts` 提供 `page = T(页面中心)·R(+30°)·T(−设计中心)`、`renderSummonPage`（透明底板块页）、`renderSummonPsdComposite`（加模板正片叠底）。文档 3665×2527，文件名 `_layers_3665x2527.psd`；页面底层透明。
- **模板原图**：`public/assets/summon/template-page.png`（3665×2527、白底，由 `scripts/build-summon-template-page.py` 从 `F:\dsh\MK\mk民间扩展\奥德赛\召唤板块\模板.pdf` 渲染）。PSD 里是根图层 `00 模板原图`，`multiply`、整页、面板最上；缺素材或尺寸不符会中止导出。
- `src/core/summon/geometry.ts` 是设计画布 / 六边形 / `markerDrawRect` / `drawTransform` 的唯一实现，数值来自作者模板与 2026-12-04 标记规则；不要在新文件里复制一份。
- `tests/baseline/summon-design-2026-12-05.json` 存 9 个样本的 RGBA sha256。测试失败时当前画面写到 `tests/output/summon-psd-2026-12-05/diff/`，基线 PNG 在 `tests/output/summon-psd-2026-12-05/baseline/`；确认改动是有意为之才重跑基线脚本。
- 证据目录 `docs/00_冲压预览/2026-12-05_召唤板块分层PSD/`：两份可打开的整页 PSD、`00_验收报告.json`、整页对照图、差异热力图、图层缩略图、浏览器截图与 `15_浏览器验收.json`。`docs/**/*.psd` 与 PNG 一样不进仓库。
- 浏览器验收必须能拿到真实下载文件：脚本用 `Browser.setDownloadBehavior` 把下载目录指到 `tmp/ui-psd-downloads-2026-12-05/`，再用 Node 侧 `ag-psd` 重新读回核对图层树（3665×2527 / 10 图层 / 顶层模板 multiply）；不要只看界面提示。验收结束关闭 5199 / 9333 临时服务。
- Photoshop 人工验收（无修复提示、模板层正片叠底、隐藏模板后透明底 + 30° 板块、图层可单独显隐/移动）仍是作者侧步骤，自动回读不能代替。


## 24. 功能牌下拉悬停（2026-12-05）

```powershell
node node_modules/typescript/bin/tsc -b --force
node node_modules/vite/bin/vite.js build
node scripts/serve-dist.mjs 5199
node scripts/archive/2026-12/ui-cards-dropdown-2026-12-05.mjs
```

- 修复：`.tab-dropdown` 的 `onMouseLeave` 会在鼠标穿过按钮与菜单之间 6px 空隙时触发，导致菜单提前收起；现在 `onMouseLeave` 延迟 180ms 收起，并给 `.tab-menu` 加了透明悬停桥（`::before`）盖住空隙。
- 点击固定 / 取消固定、点菜单项、点页面其它位置、Esc 的行为保持不变；点击固定后移出鼠标仍保持展开。
- `ui-cards-dropdown-2026-12-05.mjs` 覆盖：悬停展开、穿越间隙、菜单内保持、离开收起、点击固定、外部点击收起、选行动卡切页。证据在 `docs/00_冲压预览/2026-12-05_功能牌下拉悬停/`。

## 25. 敌人与卡牌分层 PSD（2026-12-06）

```powershell
# 模板原图层（敌人 Template-Circle 的隐藏「模板」层 / 卡牌模板最上层 Layer 1）
node node_modules/vite-node/vite-node.mjs scripts/build-enemy-template-page.mjs
node node_modules/vite-node/vite-node.mjs scripts/build-card-template-page.mjs
# 拆分 draw-ops 前的逐像素基线（有意视觉改动才重跑）
node node_modules/vite-node/vite-node.mjs scripts/capture-enemy-card-baseline-2026-12-06.mjs
# PSD 样本 + 图层树/坐标 + 对照图
node node_modules/vite-node/vite-node.mjs scripts/render-enemy-card-psd-2026-12-06.mjs
# 自动测试（基线 21 + PSD 回读 24）
node node_modules/vitest/vitest.mjs run tests/enemy-card-baseline-2026-12-06.test.ts tests/enemy-card-psd-2026-12-06.test.ts
# 真实浏览器（五个工作区单张 + 批量；先 dist 5199 + headless Chrome 9333）
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/ui-enemy-card-psd-2026-12-06.mjs
```

- 通用分层 PSD 在 `src/core/psd/layers.ts`：draw-ops → 每层光栅化 / alpha 边界 / 组树 / 模板层 / 合成图 / 300 PPI；带 `text` 的 op 同时生成 TySh 文本层 + 同级隐藏 `（栅格备份）`；`src/core/psd/text.ts` 管字体；`src/core/psd/batch.ts` 负责批量 PSD → ZIP（manifest + skipped + 进度）。
- **共享 draw-ops**：`enemyDrawOps` / `actionCardOps` / `spellCardOps` / `artifactCardOps` / `unitCardOps`。正常 JPG 渲染和 PSD 都遍历同一份 ops；禁止在导出器里另抄坐标、字号或遮挡顺序。拆分前后的逐像素基线：敌人 `tests/baseline/enemies-design-2026-12-06.json`（冻结校验监控）、卡牌 `tests/baseline/cards-design-2026-12-06.json`（2026-12-13 从原合并文件拆分）。
- 卡牌文字是**可编辑文本层**：内容 / 字体 / 像素字号 / 行高 / 颜色 / 对齐 / 基线锚点写在 `PsdTextSpec`；中文 STSong / SimHei，英文 Bangle / MoolBoran，数字 Bangle，卡号 Segoe UI。字体缺失由 Photoshop 自行替换，不做硬依赖；字号按像素值写（300 PPI 实测同尺寸，不做 pt 换算）。
- 文本层旁边有隐藏的 `（栅格备份）`：初次打开显示当前版面栅格，编辑时由 PS 重排；如果 PS 拒绝更新文本层，可取消隐藏备份。ag-psd 写 TySh 在部分 PS 首次打开可能提示更新文本层，点更新即可。
- 敌人页面 1791×1199：整页底色 + 461 设计图放在 (664.5,320.5)，内容层烘入圆心 Ø373 裁切。卡牌页面 822×1122，直接使用现有出血页。
- 模板层统一叫 `00 模板原图`，`multiply`、放存储末尾 = 面板最上。敌人模板是 `Template-Circle Tiles 1.26.psd` 的隐藏 `模板` 层（透明底线稿）；卡牌模板是 `卡牌模板.psd` 最上层 `Layer 1`（裁切线/红虚线）。素材输出到 `public/assets/enemy/template-page.png`、`public/assets/cards/template-page.png`。
- 卡牌模板 PSD 约 635 MB：脚本用 `readPsd(..., { useRawData: true })` + `decodeLayerPixels` 只解码 `Layer 1`，不要整份展开。
- 批量入口在敌人 / 行动 / 法术 / 神器 / 部队五个工作台，各导出本区全部记录；ZIP 内每个 PSD 一个文件 + `manifest.json`，失败的记录写 `skipped` 不生成残缺文件。个人数据整批可能数百 MB，当前整批内存生成，建议按工作区分批。
- 证据目录 `docs/00_冲压预览/2026-12-06_敌人与卡牌分层PSD/`（5 个原始样本 + 2 个 Photoshop 文本编辑验证 PSD + `16_Photoshop文本层验收.txt`）；`docs/**/*.psd`、PNG 不进仓库。Photoshop 人工验收仍是作者侧步骤。

## 26. 声誉图标 -3 ~ +3（2026-12-08）

```powershell
# 证据图：六张图标 + 同一敌人 -3..+3 预览
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-reputation-2026-12-08.mjs
# 自动测试
node node_modules/vitest/vitest.mjs run tests/reputation-2026-12-08.test.ts tests/adapter.test.ts tests/schema.test.ts tests/storage.test.ts
# 浏览器（先 dist 5199 + headless Chrome 9333）
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-reputation-2026-12-08.mjs
```

- 合法值只有 -3/-2/-1/+1/+2/+3；`src/core/reputation.ts` 的 `normalizeReputation` / `normalizeRecordReputation` 负责 0→无、越界→边界。
- 新素材覆盖 `public/assets/enemy/icons/reputation_{minus1,plus1,plus2}.png`，新增 `minus2/minus3/plus3`；`src/data/icon-shapes.json` 只更新这 6 张图的条目。
- 声誉槽位统一 71×78（中心不变）；右能力安全区同步，`tests/enemy-right-ability-baseline-2026-11-28.test.ts` 仍通过。
- 旧项目 / 个人数据的 `reputation: 0` 载入时清成「无」；`tests/reputation-2026-12-08.test.ts` 固定该行为。UI 下拉不再有 0。
- 2026-12-10 已回退全局 `visibleDrawRect`，所有图标恢复按整图 `containRect`；敌人像素基线因此重新固化，不是静默改基线。
- 证据：`docs/00_冲压预览/2026-12-08_声誉图标/`（说明、图标总览、六个取值预览、浏览器截图/JSON）。

## 27. 部队影响力价格 1–99（2026-12-08）

> 2026-12-11：价格数字必须保留 PSD 图层效果（浮雕/投影/外发光）。`build-unit-price-assets-2026-12-08.mjs` 只导裸图层，**不要直接覆盖**已烘焙的素材；请用 Photoshop 导出 `tmp/price-baked/*` 后运行 `crop-unit-price-effects-2026-12-11.mjs`。

```powershell
# 从作者 PSD「影响力价格」组重新导出 28 张数字 + 位置表
node node_modules/vite-node/vite-node.mjs scripts/build-unit-price-assets-2026-12-08.mjs
# 证据图
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-price-2026-12-08.mjs
# 自动测试
node node_modules/vitest/vitest.mjs run tests/unit-psd-layers-2026-12-06.test.ts tests/enemy-card-psd-2026-12-06.test.ts
# 浏览器（先 dist 5199 + headless Chrome 9333）
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-unit-price-2026-12-08.mjs
```

- 来源：`新部队/新基础部队.psd` 的 `影响力价格` 组：`10以内（居中）` 1–9、`十位` 1–9、`个位` 0–9。
- 1–9 使用 single；10–99 使用 tens + units；坐标严格取 PSD 图层 `left/top`，不缩放/不重新居中。
- 素材：`public/assets/unit/psd/price/{single|tens|units}-<digit>.png`；位置：`src/data/unit-price-layout.json`；渲染在 `src/core/cards/renderer.ts` 的 `drawUnitPrice`。
- 低阶/高阶共用数字，只换人头背景 `cost-normal` / `cost-advanced`。
- 费用范围 1–99；schema / UI / 旧记录载入都归一化，0 不是合法费用。
- 部队 PSD 文本层变为 3（标题/正文/编号）；费用层是影响力价格图像。

## 28. 部队效果分割线 1–4 条（2026-12-08）

```powershell
# 从作者 PSD 导出「效果分割线」图层
node node_modules/vite-node/vite-node.mjs scripts/build-unit-effect-divider-2026-12-08.mjs
# 证据图（1–4 条效果）
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-effects-2026-12-08.mjs
# 自动测试
node node_modules/vitest/vitest.mjs run tests/unit-effects-2026-12-08.test.ts tests/unit-psd-layers-2026-12-06.test.ts tests/enemy-card-psd-2026-12-06.test.ts
# 浏览器（先 dist 5199 + headless Chrome 9333）
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-unit-effects-2026-12-08.mjs
```

- 来源：`新部队/新基础部队.psd` 的 `效果分割线`，x=264、389×19 固定；y 自适应。
- 数据：`UnitRecord.effects?: string[]` 1–4 条；旧 `bodyText` 按空行迁移。
- 布局：`src/core/cards/unit-effects.ts` 的 `layoutUnitEffects`；正文 26/35 起，总高超 380px 自动缩到 16。
- 分割线：`public/assets/unit/psd/effect-divider.png`，PSD 里是 `正文` 组下的独立图像层。
- UI：效果列表添加/删除，最多 4 条；行内图标插入当前效果。
- 部队 PSD 样本变为 12 图层 / 3 文本层。

## 29. 部队魔力图标（红/白/绿/蓝，2026-12-09）

```powershell
# 从 PSD 导出 4 个魔力图层
node node_modules/vite-node/vite-node.mjs scripts/build-unit-magic-assets-2026-12-09.mjs
# 证据图
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-magic-2026-12-09.mjs
# 自动测试
node node_modules/vitest/vitest.mjs run tests/unit-magic-2026-12-09.test.ts tests/unit-effects-2026-12-08.test.ts tests/unit-psd-layers-2026-12-06.test.ts
# 浏览器（先 dist 5199 + headless Chrome 9333）
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-unit-magic-2026-12-09.mjs
```

- 来源：`新部队/新基础部队.psd` 的 `元素红/白/绿/蓝`，x=145、86×85。
- 数据：`UnitRecord.effectMagic` 与 `effects` 平行；UI 每条效果一个「魔力」下拉。
- 图标 x 固定；y 取对应效果文字块中心；带图标的效果文字列 left=239/width=514。
- PSD：每枚魔力图标是 `正文` 组下的独立图像层。
- `后续功能（暂缺图）` 是禁用占位，等作者补图。

## 30. 部队特殊标记 / 声誉图标更新（2026-12-09）

```powershell
# 从 PSD 导出 4 个部队特殊标记
node node_modules/vite-node/vite-node.mjs scripts/build-unit-status-assets-2026-12-09.mjs
# 证据
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/render-unit-status-2026-12-09.mjs
# 自动测试
node node_modules/vitest/vitest.mjs run tests/unit-status-2026-12-09.test.ts tests/reputation-2026-12-08.test.ts
# 浏览器（先 dist 5199 + headless Chrome 9333）
node scripts/serve-dist.mjs 5199 /
node node_modules/vite-node/vite-node.mjs scripts/archive/2026-12/ui-unit-status-2026-12-09.mjs
```

- 来源：`新部队/新基础部队.psd` 的 `低级部队！/高级部队！/x2/+-`；感叹号按 tier 换色。
- 数据：`UnitRecord.statusMarker`；UI「特殊标记」下拉（无/无法特殊招募/x2/+-）。
- x2/+- 只作部队素材，不导入敌人；`物料/声誉奖励惩罚` 中同名文件跳过。
- 声誉六图已替换并只更新 6 项 icon-shapes；敌人基线样本 18 重新固化。
