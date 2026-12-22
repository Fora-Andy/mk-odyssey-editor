# 素材声明 / Assets Notice

本仓库是**非官方、非商业同人项目**，与《奥德赛》官方及原作者无隶属关系。

## 代码

`src/`、`scripts/`、`tests/` 等源代码采用 **MIT License**，见 [LICENSE](LICENSE)。

## 素材

`public/assets/` 中的游戏原画、卡图、图标、PSD 导出、烘焙 PNG 等，来自官方/作者素材的抠图、重绘、烘焙与整理；其中也可能包含本项目的自制改色/重绘。

`public/docs/odyssey-rulebook-1.1.pdf` 为《奥德赛》规则书官方文档，仅用于同人制作参考；不属于 MIT。后续如有更新，以仓库中的 PDF 为准。

`public/assets/cards/spells/` 中的双色/神圣法术背景板，由作者额外法术扩 PSD 的最下方背景图层导出；同样不属于 MIT，仅用于本编辑器的同人制卡。

`public/assets/action/badges/hero/` 中的官方 8 英雄盾徽来自作者 PnP 素材；同样不属于 MIT，仅用于行动卡右上角标。

`public/assets/timings/` 中的战斗/治疗/影响力/移动力/特殊时机图标来自作者“时机”素材；同样不属于 MIT，仅用于行动/法术/神器时机勾选。

`public/assets/enemy/icons/reputation_{minus3,minus2,minus1,plus1,plus2,plus3}.png` 来自作者 2026-12-08 重做、2026-12-09 再次更新的“声誉奖励惩罚”素材；同样不属于 MIT，用于敌人卡名望右侧的声誉 -3 ~ +3 图标；2026-12-16 起也用于增生卡的奖励／惩罚标志（当前为声誉+3、声誉-3）。2026-12-09 的 `x2.png` / `+-.png` 是部队素材，不进入敌人图标。

`public/assets/unit/psd/price/` 下的 28 张影响力价格数字，从作者 `新部队/新基础部队.psd` 的 `影响力价格` 组导出（2026-12-11 起含 Photoshop 浮雕/投影/外发光，按效果 alpha 边界裁剪）；同样不属于 MIT，仅用于部队卡费用 1–99。

`public/assets/unit/psd/effect-divider.png` 从同一 PSD 的 `效果分割线` 图层导出（389×19）；不属于 MIT，仅用于分隔部队的 1–4 条效果。

`public/assets/unit/psd/magic/{red,white,green,blue}.png` 从同一 PSD 的 `元素红/白/绿/蓝` 图层导出（86×85）；不属于 MIT，仅用于部队效果的魔力图标。

`public/assets/unit/psd/status/{low-exclaim,high-exclaim,x2,plus-minus}.png` 从同一 PSD 的 `低级部队！/高级部队！/x2/+-` 图层导出；不属于 MIT，仅用于部队特殊标记。

`data/action-sources/mana-gain-{green,red,blue}.png` 是作者提供的魔力收获绿/红/蓝原图（各 1366×1151），仅用于按 PSD 对应智能对象的 transform 缩放生成 `public/assets/unit/psd/action/mana-gain-{green,red,blue}.png`；不属于 MIT。

`public/assets/enemy/template-page.png` 从作者 `敌人/Template-Circle Tiles 1.26.psd` 的隐藏整页 `模板` 图层导出；`public/assets/cards/template-page.png` 从作者 `卡牌/卡牌模板.psd` 最上层 `Layer 1` 导出。两个模板原图仅用于分层 PSD 最上方的正片叠底参考层。

`public/assets/back/unit-regular.png` 与 `public/assets/back/unit-elite.png` 为作者于 2026-12-15 提供的普通部队 / 精英部队卡背，原样保存，不属于 MIT。

`public/assets/proliferation/frames/{green,blue,white,red}.png` 为作者提供的增生四色牌框（822×1122），原样复制，不属于 MIT；仅用于增生卡。

`public/assets/proliferation/backgrounds/{green,blue,white,red}.png` 为作者提供的增生四色背景（822×1122），原样复制；`public/assets/proliferation/back.png` 为作者提供的增生通用背面（822×1122），原样复制。均不属于 MIT，仅用于增生卡。

- **这些素材不适用 MIT License**，本仓库不对其授予商业使用、单独转载或再分发许可。
- 素材随仓库提供，只是为了 `git clone` 后能直接运行编辑器和测试；仅供个人、非商业的同人制作/学习使用。
- 相关权利归原权利人所有。请勿将素材单独打包售卖、商用、二次上传到其他平台，或用于任何商业产品。
- 如果你要复用本项目的代码，请自行准备你有权使用的素材；不要把本仓库的 `public/assets/` 当作可自由使用的开源素材。
- 如果权利人不希望相关素材被公开，请通过 Gitee Issue 联系，我会尽快移除对应文件；代码部分可继续保留。

## 字体

public/assets/fonts/ 里是卡面用的字体，来源与许可：

| 文件 | 用途 | 许可 |
|---|---|---|
| Bangle-Normal.ttf | 英文标题（ITC Benguiat Pro Book 的免费替代） | 免费字体，见 [whatfontis](https://www.whatfontis.com/FF_Bangle-Normal.font)；作者自用卡面也用它 |
| MoolBoran-Regular.ttf | 英文正文 | 免费字体，见 [dafontfree](https://www.dafontfree.net/moolboran-regular-font/f38514.htm) |
| FaberSansPro-85.otf | 英文强调小字 | 免费字体（作者《PnP/Fonts.txt》里列的 FaberSansPro-Halbfett 子集） |
| onryou.ttf | 增生卡标题（作者指定「怨霊」字体） | 作者指定使用；文件版权标注 ankokukoubou.com |

说明：

- 这些字体是**随应用分发**的免费字体，用户不需要自己安装；
- **中文卡面不换字体**：标题用系统 `STSong`、正文用 `SimHei`，与加字体功能之前一致；
  英文字体只在英文界面下、且文字是纯英文时生效；
- 增生卡标题是例外：固定使用随包的 onryou（怨霊）；该字体个别汉字没有字形时逐字回退 `STSong`/`SimSun`；
- Bangle-Normal.ttf 原始文件会被 Chrome 的字体校验拒绝（FontFace 加载报 NetworkError），
  已用 fontTools 重新编译保存过（字形不变，只重算了表校验），所以文件大小从 59 KB 变为 56 KB；
- FaberSansPro-85.otf 是作者提供的 “reduced” 子集（只含卡面用到的字形），不是完整字体；
- ITC Benguiat Pro Book（官方英文标题字体）和 Bastardre Hand（Fame/Influence）是商业字体，**未打包**。
## 不随仓库发布的开发证据图

`docs/**/*.png` 等开发过程证据图体积较大（约 239 MB），不随仓库发布；对应的 `docs/**/说明.md` 等文字说明仍保留。README 中指向证据图片的链接在公开仓库中可能无法显示。

## 其他

第三方依赖（React、Vite、@napi-rs/canvas、ag-psd、jszip、xlsx、zod 等）遵循各自许可证；本仓库的 MIT 许可不改变这些依赖的许可。
