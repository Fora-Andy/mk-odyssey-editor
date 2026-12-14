<#
  用 Photoshop 烘焙导出「召唤攻击图标」PSD 的 7 个图层（含浮雕 + 投影），2026-12-14。

  为什么必须走 Photoshop：浮雕（bevel）与投影（dropShadow）是图层效果，
  ag-psd 的 layer.canvas 不含效果，裸导出会丢。
  文档被作者改过：画布 108×105，图标内容仍在左上 92×94，多出来的 16×11 是给投影的。

  安全：若作者正开着该 PSD，先复制文档再操作，不动原窗口；复制文档用完即关。

  输出：tmp/summon-baked/<图层名>.png（108×105，透明底）
  用法：powershell -ExecutionPolicy Bypass -File scripts\export-summon-attack-icons-baked-2026-12-14.ps1
#>
param(
  [string]$Psd = 'F:\dsh\MK\mk民间扩展\奥德赛\物料\召唤攻击图标_2026-12-14.psd',
  [string]$Out = 'F:\dsh\MK\odyssey-editor\tmp\summon-baked'
)

$ErrorActionPreference = 'Stop'
$psdPath = ($Psd -replace '\\', '/')
$outPath = ($Out -replace '\\', '/')
$logPath = (Join-Path (Split-Path $Out -Parent) 'summon-baked-log.txt') -replace '\\', '/'

$jsx = @"
(function () {
  var psdFile = new File("$psdPath");
  if (!psdFile.exists) throw new Error("PSD not found: $psdPath");
  var outDir = new Folder("$outPath");
  if (!outDir.exists) outDir.create();

  var source = null;
  for (var i = 0; i < app.documents.length; i++) {
    if (app.documents[i].fullName.fsName === psdFile.fsName) { source = app.documents[i]; break; }
  }
  var doc = source ? source.duplicate("summon-baked-tmp") : app.open(psdFile);
  if (source) app.activeDocument = doc;

  var pngOpts = new PNGSaveOptions(); pngOpts.compression = 9; pngOpts.interlaced = false;
  var log = [];
  var layers = [];
  for (var k = 0; k < doc.layers.length; k++) layers.push(doc.layers[k]);

  for (var n = 0; n < layers.length; n++) {
    for (var m = 0; m < layers.length; m++) layers[m].visible = (m === n);
    var name = layers[n].name;
    var file = new File(outDir + "/" + name + ".png");
    doc.saveAs(file, pngOpts, true, Extension.LOWERCASE);
    log.push("saved " + name + " -> " + file.fsName);
  }

  // 恢复可见性再关（复制文档本身会丢弃，但保险）
  for (var r = 0; r < layers.length; r++) layers[r].visible = true;
  doc.close(SaveOptions.DONOTSAVECHANGES);
  if (source) app.activeDocument = source;
  var f = new File("$logPath"); f.encoding = "UTF8"; f.open("w"); f.write(log.join("\n")); f.close();
})();
"@

$app = New-Object -ComObject Photoshop.Application
$null = $app.DoJavaScript($jsx)
Write-Host "导出完成：$Out"
