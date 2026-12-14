<#
  2026-12-14 作者重做了神器面板的阴影 → 用 Photoshop 烘焙导出神器两张 TextBox 面板。
  （行动卡作者还没做，不导出。）

  安全：若作者正开着该 PSD，先复制文档再操作；复制文档用完即关。
  输出：tmp/artifact-baked/{artefact-panel-dual,artefact-panel-single}.png
  用法：powershell -ExecutionPolicy Bypass -File scripts\export-artifact-panels-2026-12-14.ps1
#>
param(
  [string]$Psd = 'F:\dsh\MK\mk民间扩展\奥德赛\卡牌\卡牌模板.psd',
  [string]$Out = 'F:\dsh\MK\odyssey-editor\tmp\artifact-baked'
)

$ErrorActionPreference = 'Stop'
$psdPath = ($Psd -replace '\\', '/')
$outPath = ($Out -replace '\\', '/')
$logPath = (Join-Path (Split-Path $Out -Parent) 'artifact-baked-log.txt') -replace '\\', '/'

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
  var doc = source ? source.duplicate("artifact-baked-tmp") : app.open(psdFile);
  if (source) app.activeDocument = doc;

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
  function findGroup(name) {
    var found = null;
    eachLayer(doc, function (l) { if (!found && l.typename === "LayerSet" && l.name === name) found = l; });
    return found;
  }
  function saveLayer(layer, file) {
    hideAll();
    layer.visible = true;
    var p = layer.parent;
    while (p && p.typename === "LayerSet") { p.visible = true; p = p.parent; }
    doc.saveAs(file, pngOpts, true, Extension.LOWERCASE);
    log.push("saved " + layer.name + " -> " + file.fsName);
  }

  var artifact = findGroup("神器");
  if (!artifact) { log.push("MISSING group 神器"); }
  else {
    for (var a = 0; a < artifact.layers.length; a++) {
      var layer = artifact.layers[a];
      if (layer.typename !== "ArtLayer") continue;
      var name = layer.name;
      if (name.indexOf("TextBox") < 0) continue;
      // 组里有两个同名 Artefact - TextBox：其中一个是 832×1663 的整幅大层（不是面板），
      // 只认 46,544 附近、约 730×532 的面板层。
      var lb = layer.bounds;
      var lw = lb[2].as("px") - lb[0].as("px");
      var lh = lb[3].as("px") - lb[1].as("px");
      if (lw > 800 || lh > 700) continue;
      var isUniform = name.indexOf("Uniform") >= 0;
      saveLayer(layer, new File(outDir + "/artefact-panel-" + (isUniform ? "single" : "dual") + ".png"));
    }
  }

  doc.close(SaveOptions.DONOTSAVECHANGES);
  if (source) app.activeDocument = source;
  var f = new File("$logPath"); f.encoding = "UTF8"; f.open("w"); f.write(log.join("\n")); f.close();
})();
"@

$app = New-Object -ComObject Photoshop.Application
$null = $app.DoJavaScript($jsx)
Write-Host "导出完成：$Out"
