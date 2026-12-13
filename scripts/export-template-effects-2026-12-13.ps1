<#
  用 Photoshop 烘焙导出「神器」与「高级行动」的面板（含外发光），2026-12-13。

  背景：这两组面板层都带 outerGlow。之前用 ag-psd 的 layer.canvas 导出，
  图层效果不在里面，所以成品的柔和边缘丢了。这里改为 Photoshop 渲染后导出。

  安全措施：若作者正开着 卡牌模板.psd，先**复制一份文档**再操作，不动原文档；复制文档用完即关。

  输出：tmp/template-effects-export/{artefact-panel-dual,artefact-panel-single,action-<color>-panel}.png
  用法：powershell -ExecutionPolicy Bypass -File scripts\export-template-effects-2026-12-13.ps1
#>
param(
  [string]$Psd = 'F:\dsh\MK\mk民间扩展\奥德赛\卡牌\卡牌模板.psd',
  [string]$Out = 'F:\dsh\MK\odyssey-editor\tmp\template-effects-export'
)

$ErrorActionPreference = 'Stop'
$psdPath = ($Psd -replace '\\', '/')
$outPath = ($Out -replace '\\', '/')
$logPath = (Join-Path (Split-Path $Out -Parent) 'template-effects-export-log.txt') -replace '\\', '/'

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
  var doc;
  if (source) { doc = source.duplicate("template-effects-tmp"); app.activeDocument = doc; }
  else { doc = app.open(psdFile); }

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
  function showChain(l) {
    l.visible = true;
    var p = l.parent;
    while (p && p.typename === "LayerSet") { p.visible = true; p = p.parent; }
  }
  function bounds(l) { return { w: l.bounds[2].as("px") - l.bounds[0].as("px"), h: l.bounds[3].as("px") - l.bounds[1].as("px"), x: l.bounds[0].as("px"), y: l.bounds[1].as("px") }; }
  function findGroup(name) {
    var found = null;
    eachLayer(doc, function (l) { if (!found && l.typename === "LayerSet" && l.name === name) found = l; });
    return found;
  }
  function saveLayer(layer, file) {
    hideAll();
    showChain(layer);
    doc.saveAs(file, pngOpts, true, Extension.LOWERCASE);
    log.push("saved " + file.fsName);
  }

  /* ---- 神器：两个 TextBox 面板（隐藏层也强制显示后再导）---- */
  var artifact = findGroup("神器");
  if (!artifact) { log.push("MISSING group 神器"); }
  else {
    var doubles = 0;
    for (var a = 0; a < artifact.layers.length; a++) {
      var layer = artifact.layers[a];
      if (layer.typename !== "ArtLayer") continue;
      var name = layer.name;
      if (name.indexOf("TextBox") < 0) continue;
      var isUniform = name.indexOf("Uniform") >= 0;
      if (isUniform && layer.visible === false) continue;
      layer.visible = true;
      var outName = isUniform ? "artefact-panel-single" : "artefact-panel-dual";
      if (!isUniform) {
        doubles += 1;
        if (doubles > 1) continue;
      }
      saveLayer(layer, new File(outDir + "/" + outName + ".png"));
    }
  }

  /* ---- 高级行动：每个颜色组里的面板层（排除整幅的 Back 层，取剩余最大者）---- */
  var advanced = findGroup("高级行动");
  var COLORS = { "红色": "red", "白色": "white", "蓝色": "blue", "绿色": "green",
                 "红白": "red-white", "红绿": "red-green", "蓝白": "blue-white", "蓝绿": "blue-green" };
  if (!advanced) { log.push("MISSING group 高级行动"); }
  else {
    for (var g = 0; g < advanced.layers.length; g++) {
      var group = advanced.layers[g];
      if (group.typename !== "LayerSet") continue;
      var key = COLORS[group.name.replace(/\s/g, "")];
      if (!key) { log.push("unknown color group: [" + group.name + "]"); continue; }
      var panel = null;
      var bestArea = 0;
      for (var c = 0; c < group.layers.length; c++) {
        var candidate = group.layers[c];
        if (candidate.typename !== "ArtLayer") continue;
        var b = bounds(candidate);
        if (b.w >= 810 || b.h >= 1100) continue;   // 整幅 Back 层
        if (b.w < 400 || b.h < 300) continue;      // 小图标/指令牌
        var area = b.w * b.h;
        if (area > bestArea) { bestArea = area; panel = candidate; }
      }
      if (!panel) { log.push("no panel layer in " + group.name); continue; }
      panel.visible = true;
      saveLayer(panel, new File(outDir + "/action-" + key + "-panel.png"));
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
