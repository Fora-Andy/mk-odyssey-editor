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

- **这些素材不适用 MIT License**，本仓库不对其授予商业使用、单独转载或再分发许可。
- 素材随仓库提供，只是为了 `git clone` 后能直接运行编辑器和测试；仅供个人、非商业的同人制作/学习使用。
- 相关权利归原权利人所有。请勿将素材单独打包售卖、商用、二次上传到其他平台，或用于任何商业产品。
- 如果你要复用本项目的代码，请自行准备你有权使用的素材；不要把本仓库的 `public/assets/` 当作可自由使用的开源素材。
- 如果权利人不希望相关素材被公开，请通过 Gitee Issue 联系，我会尽快移除对应文件；代码部分可继续保留。

## 字体

public/assets/fonts/ 里是卡面用的字体，来源与许可：

| 文件 | 用途 | 许可 |
|---|---|---|
| SourceHanSerifSC-Heavy.ttf | 中文标题（重宋体） | **SIL Open Font License 1.1**（Source Han Serif / 思源宋体） |
| Bangle-Normal.ttf | 英文标题（ITC Benguiat Pro Book 的免费替代） | 免费字体，见 [whatfontis](https://www.whatfontis.com/FF_Bangle-Normal.font)；作者自用卡面也用它 |
| MoolBoran-Regular.ttf | 英文正文 | 免费字体，见 [dafontfree](https://www.dafontfree.net/moolboran-regular-font/f38514.htm) |
| FaberSansPro-85.otf | 英文强调小字 | 免费字体（作者《PnP/Fonts.txt》里列的 FaberSansPro-Halbfett 子集） |

说明：

- 这些字体是**随应用分发**的免费字体，用户不需要自己安装；
- Bangle-Normal.ttf 原始文件会被 Chrome 的字体校验拒绝（FontFace 加载报 NetworkError），
  已用 fontTools 重新编译保存过（字形不变，只重算了表校验），所以文件大小从 59 KB 变为 56 KB；
- FaberSansPro-85.otf 是作者提供的 “reduced” 子集（只含卡面用到的字形），不是完整字体；
- ITC Benguiat Pro Book（官方英文标题字体）和 Bastardre Hand（Fame/Influence）是商业字体，**未打包**。
## 不随仓库发布的开发证据图

`docs/**/*.png` 等开发过程证据图体积较大（约 239 MB），不随仓库发布；对应的 `docs/**/说明.md` 等文字说明仍保留。README 中指向证据图片的链接在公开仓库中可能无法显示。

## 其他

第三方依赖（React、Vite、@napi-rs/canvas、ag-psd、jszip、xlsx、zod 等）遵循各自许可证；本仓库的 MIT 许可不改变这些依赖的许可。
