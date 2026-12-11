# 2026-12-11：重烤「点燃」护甲红字 0–29（与白色护甲数字同一套 Photoshop 烘焙方式）
#
# 背景：旧 `enemy/baked/armour.ignite/*.png` 是把白色烘焙数字整块填红，笔画边缘会留下
# 浅色/白色噪点。本脚本打开作者 Armour.psd（智能对象内的护甲 + 文字层），只把文字层
# 颜色改成 #FB493B，保留原字体（Arial Black）、字号（1 位 62.67 / 2 位 47）、
# 80% 不透明度、投影层样式，再逐值导出 PNG。
#
# 依赖：
#   - Windows + Adobe Photoshop（2021 已验证，COM ProgID: Photoshop.Application）
#   - `tmp/embedded/` 下已解包的 Armour.psd（由 PSD 扫描脚本产生，不进仓库）
#   - 已安装 Arial Black（作者文字层字体）
#
# 用法：
#   powershell -ExecutionPolicy Bypass -File scripts/bake-ignite-armour-2026-12-11.ps1
#
# 注意：
#   - 脚本会通过 COM 连接当前 Photoshop；若 Photoshop 里已有打开的文档会直接中止，
#     不会关闭或修改作者正在编辑的文件。
#   - 输出覆盖 `public/assets/enemy/baked/armour.ignite/0.png … 29.png`。
#   - 每个值的文字位置 = 白色烘焙版的数字包围盒中心（已按 0–29 校准，见数组）。

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (-not (Test-Path (Join-Path $root 'src\core\icons.ts'))) {
  throw "找不到项目根目录（应从 odyssey-editor/scripts 运行）"
}
$root = $root.Replace('\', '/')
$logJs = (Join-Path $env:TEMP 'bake-ignite-armour.log').Replace('\', '/')

$jsx = @"
#target photoshop
app.displayDialogs = DialogModes.NO;
function log(text) {
  var f = new File('$logJs');
  f.open('a'); f.writeln(text); f.close();
}
function findText(doc) {
  for (var i = 0; i < doc.artLayers.length; i++) {
    if (doc.artLayers[i].kind == LayerKind.TEXT) return doc.artLayers[i];
  }
  return null;
}
try {
  if (app.documents.length > 0) throw new Error('Photoshop 里有打开的文档；请先关闭，避免影响作者文件');
  var OUT = '$root/public/assets/enemy/baked/armour.ignite/';
  var ONE = '$root/tmp/embedded/cd97267b8b1b86ac_Armour.psd';
  var TWO = '$root/tmp/embedded/a757faf68cdb096a_Armour.psd';
  var BASE_X_ONE = 31.9304207119741;
  var BASE_X_TWO = 21.9304207119741;
  var BASE_Y = 70.6587301587302;
  // 与白色烘焙数字包围盒中心对齐的逐值偏移（dx, dy）。
  var ONE_DELTAS = [
    [0,0],[2.5,1],[0,1],[-1,0],[0,1],[-0.5,0],[-0.5,0],[0,1],[-0.5,0],[0,0]
  ];
  var TWO_DELTAS = [
    [0,0],[3.5,1],[0.5,1],[0,0],[-0.5,1],[-0.5,0],[0.5,0],[0,1],[0.5,0],[-1,0],
    [0,0],[4.5,0.5],[1.5,1],[1,0],[2,1],[0.5,0],[1.5,0],[1,1],[1,0],[0,0]
  ];
  var png = new PNGSaveOptions(); png.compression = 9;
  var doc1 = app.open(new File(ONE));
  var layer1 = findText(doc1);
  var ti1 = layer1.textItem;
  ti1.color = (function(){ var c = new SolidColor(); c.rgb.red = 251; c.rgb.green = 73; c.rgb.blue = 59; return c; })();
  for (var v = 0; v <= 9; v++) {
    var d1 = ONE_DELTAS[v];
    ti1.contents = String(v);
    ti1.position = [BASE_X_ONE + d1[0], BASE_Y + d1[1]];
    doc1.saveAs(new File(OUT + v + '.png'), png, true, Extension.LOWERCASE);
  }
  doc1.close(SaveOptions.DONOTSAVECHANGES);
  log('one-digit done');
  var doc2 = app.open(new File(TWO));
  var layer2 = findText(doc2);
  var ti2 = layer2.textItem;
  ti2.color = (function(){ var c = new SolidColor(); c.rgb.red = 251; c.rgb.green = 73; c.rgb.blue = 59; return c; })();
  for (var w = 10; w <= 29; w++) {
    var d2 = TWO_DELTAS[w - 10];
    ti2.contents = String(w);
    ti2.position = [BASE_X_TWO + d2[0], BASE_Y + d2[1]];
    doc2.saveAs(new File(OUT + w + '.png'), png, true, Extension.LOWERCASE);
  }
  doc2.close(SaveOptions.DONOTSAVECHANGES);
  log('two-digit done');
} catch (e) {
  log('ERR ' + e.message + ' line ' + e.line);
}
"@

$tmp = Join-Path $env:TEMP 'bake-ignite-armour-2026-12-11.jsx'
Set-Content -LiteralPath $tmp -Value $jsx -Encoding UTF8
$log = Join-Path $env:TEMP 'bake-ignite-armour.log'
Remove-Item -LiteralPath $log -ErrorAction SilentlyContinue

$ps = New-Object -ComObject Photoshop.Application
$ps.DoJavaScript([IO.File]::ReadAllText($tmp)) | Out-Null
Start-Sleep -Seconds 2

if (Test-Path -LiteralPath $log) {
  Get-Content -LiteralPath $log
  $errors = Get-Content -LiteralPath $log | Where-Object { $_ -like 'ERR *' }
  if ($errors) { throw "Photoshop 烘焙失败：$errors" }
}
Write-Host "已写入 $root/public/assets/enemy/baked/armour.ignite/0..29.png"
