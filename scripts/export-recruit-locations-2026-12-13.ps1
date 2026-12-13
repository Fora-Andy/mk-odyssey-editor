<#
  导出「招募地点」12 个图标（含外发光等图层效果），2026-12-13。

  为什么必须走 Photoshop：
    这 12 层都带 outerGlow（opacity 0.58 / softer），ag-psd 的 layer.canvas 不含图层效果，
    裸导出会丢掉发光。这里用 Photoshop 打开文档 → 只显示目标层（连同父组）→ SaveAs PNG，
    得到的是 Photoshop 渲染后的图层（效果已烘焙）。

  安全措施：
    - 如果作者已经开着这个 PSD，**先复制一份文档**再操作，绝不改动原文档；
    - 复制出来的临时文档用完即关（不保存）。

  输出：tmp/recruit-export/<图层名>.png（整张 822×1122，透明底）
  用法：powershell -ExecutionPolicy Bypass -File scripts\export-recruit-locations-2026-12-13.ps1
#>
param(
  [string]$Psd = 'F:\dsh\MK\mk民间扩展\奥德赛\卡牌\新部队\新基础部队.psd',
  [string]$Out = 'F:\dsh\MK\odyssey-editor\tmp\recruit-export'
)

$ErrorActionPreference = 'Stop'
$psdPath = ($Psd -replace '\\', '/')
$outPath = ($Out -replace '\\', '/')
$logPath = (Join-Path (Split-Path $Out -Parent) 'recruit-export-log.txt') -replace '\\', '/'

$jsx = @"
(function () {
  var psdFile = new File("$psdPath");
  if (!psdFile.exists) { throw new Error("PSD not found: $psdPath"); }
  var outDir = new Folder("$outPath");
  if (!outDir.exists) outDir.create();

  // 作者可能正开着这份 PSD：优先复制一份来改，避免动到他的视图
  var source = null;
  for (var i = 0; i < app.documents.length; i++) {
    if (app.documents[i].fullName.fsName === psdFile.fsName) { source = app.documents[i]; break; }
  }
  var doc;
  var openedByScript = false;
  if (source) {
    doc = source.duplicate("recruit-export-tmp");
    app.activeDocument = doc;
  } else {
    doc = app.open(psdFile);
    openedByScript = true;
  }

  var pngOpts = new PNGSaveOptions(); pngOpts.compression = 9; pngOpts.interlaced = false;
  var log = [];
  function eachLayer(container, fn) {
    for (var i = 0; i < container.layers.length; i++) {
      var l = container.layers[i];
      fn(l);
      if (l.typename === "LayerSet") eachLayer(l, fn);
    }
  }
  function hideAll() { eachLayer(doc, function (l) { l.visible = false; }); }
  function findLayer(name) {
    var f = null;
    eachLayer(doc, function (l) { if (!f && l.name === name && l.typename === "ArtLayer") f = l; });
    return f;
  }
  function showChain(l) {
    l.visible = true;
    var p = l.parent;
    while (p && p.typename === "LayerSet") { p.visible = true; p = p.parent; }
  }
  function saveAs(file) { doc.saveAs(file, pngOpts, true, Extension.LOWERCASE); log.push("saved " + file.fsName); }

  var targets = ["侵占地点", "墓穴", "要塞", "修道院", "魔法林地", "难民营",
                 "绿洲", "矿山", "城市", "地下城", "法师塔", "乡村"];
  for (var t = 0; t < targets.length; t++) {
    hideAll();
    var layer = findLayer(targets[t]);
    if (!layer) { log.push("MISSING " + targets[t]); continue; }
    showChain(layer);
    saveAs(new File(outDir + "/" + targets[t] + ".png"));
  }

  doc.close(SaveOptions.DONOTSAVECHANGES);
  if (openedByScript && source) { app.activeDocument = source; }
  var f = new File("$logPath"); f.encoding = "UTF8"; f.open("w"); f.write(log.join("\n")); f.close();
})();
"@

$app = New-Object -ComObject Photoshop.Application
$null = $app.DoJavaScript($jsx)
Write-Host "导出完成：$Out"
