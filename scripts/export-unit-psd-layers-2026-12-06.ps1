<#
  导出作者「新部队」PSD 里的指定图层（含图层效果），供编辑器 1:1 叠放（2026-12-06）。

  做法：用 Photoshop COM 打开 PSD，逐个图层关掉其它所有层、只留目标层（连同父组），
  把当前可见结果 SaveAs 成 PNG。因此导出的 PNG：
    - 是整张 822×1122 画布，图层内容保持 PSD 里的相对坐标；
    - 已经烘焙图层效果（投影 / 外发光 / 斜面等），不是裸图层像素。

  用法（PowerShell）：
    .\scripts\export-unit-psd-layers-2026-12-06.ps1
    .\scripts\export-unit-psd-layers-2026-12-06.ps1 -Psd "D:\x\新基础部队.psd" -Out "public\assets\unit\psd"

  产物文件名与 `src/core/cards/template.ts` 的 UNIT_PSD_ASSET 对应：
    基础部队背景→base-bg.png、高级部队背景→advanced-bg.png、
    基础部队→base-frame.png、高级部队→advanced-frame.png、
    普通影响力→cost-normal.png、高级影响力→cost-advanced.png、
    Armour→armour.png、I..V→level-1..5.png。
  另导出一张当前保存状态的合成图 psd-composite.png 作视觉参照。
#>
param(
  [string]$Psd = 'F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd',
  [string]$Out = 'F:\dsh\MK\odyssey-editor\tmp\unit-export'
)

$ErrorActionPreference = 'Stop'
$psdPath = ($Psd -replace '\\', '/')
$outPath = ($Out -replace '\\', '/')
$logPath = (Join-Path (Split-Path $Out -Parent) 'unit-export-log.txt') -replace '\\', '/'

$jsx = @"
(function () {
  var psd = new File("$psdPath");
  if (!psd.exists) { throw new Error("PSD not found: $psdPath"); }
  var outDir = new Folder("$outPath");
  if (!outDir.exists) outDir.create();
  var doc = app.open(psd);
  var pngOpts = new PNGSaveOptions(); pngOpts.compression = 9; pngOpts.interlaced = false;
  var log = [];
  function eachLayer(container, fn) { for (var i = 0; i < container.layers.length; i++) { var l = container.layers[i]; fn(l); if (l.typename === "LayerSet") eachLayer(l, fn); } }
  function hideAll() { eachLayer(doc, function (l) { l.visible = false; }); }
  function findLayer(name) { var f = null; eachLayer(doc, function (l) { if (!f && l.name === name && l.typename === "ArtLayer") f = l; }); return f; }
  function showChain(l) { l.visible = true; var p = l.parent; while (p && p.typename === "LayerSet") { p.visible = true; p = p.parent; } }
  function saveAs(file) { doc.saveAs(file, pngOpts, true, Extension.LOWERCASE); log.push("saved " + file.fsName); }

  saveAs(new File(outDir + "/psd-composite.png"));
  var targets = [
    ["基础部队背景", "base-bg"], ["高级部队背景", "advanced-bg"],
    ["基础部队", "base-frame"], ["高级部队", "advanced-frame"],
    ["普通影响力", "cost-normal"], ["高级影响力", "cost-advanced"],
    ["Armour", "armour"],
    ["I", "level-1"], ["II", "level-2"], ["III", "level-3"], ["IV", "level-4"], ["V", "level-5"]
  ];
  for (var t = 0; t < targets.length; t++) {
    hideAll();
    var layer = findLayer(targets[t][0]);
    if (!layer) { log.push("MISSING " + targets[t][0]); continue; }
    showChain(layer);
    saveAs(new File(outDir + "/" + targets[t][1] + ".png"));
  }
  doc.close(SaveOptions.DONOTSAVECHANGES);
  var f = new File("$logPath"); f.encoding = "UTF8"; f.open("w"); f.write(log.join("\n")); f.close();
})();
"@

$app = New-Object -ComObject Photoshop.Application
$null = $app.DoJavaScript($jsx)
Write-Host "导出完成：$Out"
