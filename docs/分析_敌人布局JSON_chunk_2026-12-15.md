# 敌人工作区 chunk 与布局 JSON 分析与 RLE 实施记录（2026-12-15）

对应任务看板卡：`5e3b78d5`「拆出敌人布局 JSON 缩小敌人 chunk」。

> 硬门槛：该卡涉及 `src/types/enemy/**`（敌人冻结区）。§1–§5 是最初的只读分析与放行前记录；
> 作者随后于 2026-12-15 放行并选定方案 B（同步 RLE），实施结果见 **§6**。
> 实施过程中没有改布局、像素基线或 `public/assets/enemy/**`。

## 1. 现状（改动前）

`dist/assets/EnemyWorkspace-jpKTCYS3.js`：

- 文件大小：**929,725 字节（907.9 KiB）**
- gzip（level 9）：**122,724 字节**
- 浏览器仅在首次进入 Enemies 页签时懒加载该 chunk；之后保持挂载。

用临时 Vite `generateBundle` 统计（未提交配置）得到的 chunk 内模块贡献（renderedLength）：

| 模块 | renderedLength | 说明 |
| --- | ---: | --- |
| `src/data/attack-digits.json` | 440,418 | 攻击数字/图标 alpha 掩码；仅被冻结区引用 |
| `src/data/icon-alpha.json` | 298,358 | 图标轮廓 alpha 掩码；仅被冻结区引用 |
| `node_modules/zod/v3/*`（7 个模块合计） | 132,830 | 敌人/项目校验 schema + storage；非冻结区 |
| `src/data/overrides.json` | 36,922 | 旧事实表导入覆盖坐标；非冻结区 |
| `src/ui/EnemyWorkspace.tsx` + 表单子组件 | 约 76,000 | 界面代码 |
| `src/types/enemy/*`（含 `adapter` / 几何/布局） | 约 100,000+ | 冻结区代码（不拆数据的话仍需要） |
| `baked.json` / `renown.json` | 5,608 / 504 | 其它敌人运行数据 |

关键事实（与任务卡原始描述的差异）：

1. `attack-digits.json` + `icon-alpha.json` 仍是最大头，合计 **738,776** rendered，约占该 chunk 80%。
2. `icon-shapes.json`（rendered 73,969）在**当前的** `csv-D95EAUga.js`（61.6KB）里，由 EnemyWorkspace 的依赖图加载，**不在 EnemyWorkspace chunk 内**；它由 `src/core/geometry.ts` 使用，因而也被卡牌工作台共享。
3. 该 chunk 还有 **132,830 的 zod**（来自 `src/core/schema.ts` / `storage.ts`）和 **36,922 的 overrides.json**（来自 `core/import/factTable.ts`）。这些不属于冻结区，是另一个可优化的来源，任务卡原本没有提到。
4. EnemyWorkspace 的依赖图还会带入 `jszip`（95.1KB）和 `csv`/icon-shapes（61.6KB）等 chunk；这是“打开敌人页实际拉取的 JS”，不是 `EnemyWorkspace` 单文件的大小。

## 2. 可直接计算的压缩潜力

### 方案 A：把两个 JSON 改成异步加载（需放行冻结区）

- `attack-collision.ts` 目前静态 `import` 两个 JSON；改为 `fetch`/动态 `import` 或在进入敌人页前异步初始化。
- chunk 原始体积可去掉约 **738.8KB**；`attack-digits + icon-alpha` 原文件 gzip 合计约 **65.6KB**，移动后这部分仍要传输，只是从 JS chunk 变成单独资源。
- 需要同步 API 的变通（加载门禁/初始化函数）或改为 async，会影响测试和调用方；测试目前直接同步调用几何函数，需配套改造。
- 收益：chunk raw 明显下降，但总传输不会同比例下降；会增加请求和加载时序控制。

### 方案 B：alpha 掩码改用紧凑 RLE（需放行冻结区，同步 API 不变）

- 两个 JSON 中的 `alpha` 是 base64 编码的原始 alpha 字节：解密后共 548,864 字节（80 个数字掩码 + 54 个图标掩码）。
- 用「值 + varint 连续长度」做 RLE，再 base64：
  - `attack-digits.json`：441,885 → 49,506 字节（原 11.2%）
  - `icon-alpha.json`：299,042 → 119,954 字节（原 40.1%）
  - 合计 740,927 → **169,460 字节（-77%）**
- 但 gzip 后：65,560 → **约 73,242 字节（+约 7.7KB，+11.7%）**；因为 base64 原数据本来就很适合 gzip，而 RLE+base64 反而降低了 gzip 效率。
- 也就是说：**显著缩小 raw chunk / 浏览器解析量，但网络 gzip 体积会略增**；解码需改 `decodeMask` 并同步更新生成脚本。若优先“chunk 原始大小”，这是保持同步 API 的强方案。
- 需放行范围：`src/types/enemy/attack-collision.ts`（解码）＋ `attack-geometry.ts`/`adapter.ts` 若有加载时序调整＋ `src/data/attack-digits.json`、`icon-alpha.json` 及生成脚本 `scripts/measure-*` 相关输出；不动布局坐标、像素与敌人素材。

### 方案 C：压缩数据 + 同步/异步解码

- 把 alpha 数据以 zlib/deflate 压缩后存为 base64，需要一个小型解压实现或依赖（当前未安装 `fflate` 等；浏览器 `DecompressionStream` 是异步的）。
- 原始 chunk 与 gzip 传输都能下降；但需要改冻结区、增加解码库/代码，复杂度最高。**除非作者明确接受新依赖或实现解压器，否则不建议作为第一选择。**

### 不涉及冻结区的机会（需另行批准，不在本卡实施）

- `overrides.json` 只在导入旧事实表时需要：`factTable.ts` 可以动态 import；可移除当前 chunk 的 36.9KB。
- `validateEnemyRecord` / `parseProject` / `serializeProject` 依赖 zod（本 chunk 132.8KB）：可在打开/导入 JSON、载入项目时才动态加载；同时回收 schema/storage 代码。
- 这些改动不动 `src/types/enemy/**`，但需要改 `EnemyWorkspace.tsx`、`core/schema.ts` / `storage.ts` / `factTable.ts`，并验证当前所有敌人页面行为与测试。
- 如果目标是“打开敌人页实际加载体积”，还应单独评估 `jszip`（95KB，只在导出时需要）与 `csv`/icon-shapes 的按需加载，不属于本卡目标 chunk。

## 3. 建议与需要放行的范围

1. 如果作者希望保持同步 API 并显著缩小 enemy chunk，优先考虑 **方案 B（RLE 紧凑格式）**；它把两大数据文件从 740,927 字节降到约 169,460 字节，预计 chunk raw 可减少约 571KB（实际数值以实施后的构建为准）。
2. 如果作者更看重网络传输体积而不是 chunk 原始大小，方案 A（异步资源）与方案 C（压缩+解码）都值得单独评估；方案 A 的总下载量基本不变，方案 C 需要额外解压实现/依赖。
3. 不涉及冻结区的 zod/overrides 懒加载是独立收益（约 170–190KB raw，具体以实施后为准），建议作为单独批准项，与冻结区放行分开记录。
4. 初始分析时尚未实施；作者随后放行并选定方案 B。见 §6。

## 4. 放行与批准记录（2026-12-15）

- [x] 放行修改 `src/types/enemy/**`（限 `attack-collision.ts` 解码代码等）以实施冻结数据压缩。
- [x] 选择 **方案 B**（同步 RLE 紧凑格式）。
- [ ] 非冻结区的 zod/overrides 懒加载：本次未批准、未实施。
- [x] 允许更新对应数据生成脚本及测试夹具，不重捕任何像素基线。

## 5. 复现数据

- 当前 EnemyWorkspace chunk 的模块统计由临时 Vite stats 构建得到（`tmp/enemy-chunk-all-modules.json`、`tmp/enemy-chunk-json-map.json`，不提交）；
- alpha 统计由 `tmp/alpha-stats.mjs`、`tmp/rle-estimate.mjs` 只读计算；
- §1–§5 为放行前只读分析时记录（当时没有改动 `src/types/enemy/**`、`src/data/attack-digits.json`、`icon-alpha.json`、`icon-shapes.json`、`overrides.json`、`public/assets/enemy/**` 或基线）；放行后的改动见 §6。

## 6. 实施结果（2026-12-15）

- 提交：`eb9d25f`（RLE 编码与 chunk 压缩；死代码清理是另一张卡 `6b3fdecf`，提交 `645fbcc` / `abc2632`）。
- 数据结构：
  - `attack-digits.json`：441,885 → **51,777 字节**；
  - `icon-alpha.json`：299,042 → **120,982 字节**；
  - 80 个数字掩码 / 54 个图标掩码；解码后总 327,680 / 221,184 字节；
  - 解码 alpha 的 SHA-256 与压缩前完全一致：`c548e56e…d06d0704`（数字）、`359a20af…ce6f5c17`（图标）。
- 实现：
  - 新 `src/core/alpha-rle.ts`：值 + LEB128 连续长度，base64 存储；严格校验长度；
  - `src/types/enemy/attack-collision.ts`：`StoredMask` 改为 `{ size, rle }`，`decodeMask` 使用 `decodeAlphaRle`；
  - 生成脚本 `measure-attack-digits.ts`、`measure-icon-alpha.ts` 已改为写 RLE；
  - 新增 `tests/enemy-alpha-rle-2026-12-15.test.ts`（3 项：编解码可逆、全部掩码哈希、长度异常拒绝）。
- chunk（构建后）：
  - 改动前：`EnemyWorkspace-jpKTCYS3.js` 929,725 字节，gzip(9) 122,724，brotli 101,827；
  - 改动后：`EnemyWorkspace-Bdhn7uKf.js` **362,256 字节（-61.0% raw）**，gzip(9) **130,501**（+6.3%），brotli 112,752（+10.7%）。
  - `EnemyWorkspace` 仍只在首次进入 Enemies 页时懒加载，首屏加载时机不变。
- 验证：`npx tsc -b`、`npm test`（**75 文件 / 663 项**）、`npm run build`、`npm run check:enemy-freeze` 全部通过；未重捕基线、未改敌人素材/布局。
- 未实施：方案 A/C 与 zod/overrides 懒加载。`icon-shapes.json` 仍在 `csv` 依赖 chunk 中。
