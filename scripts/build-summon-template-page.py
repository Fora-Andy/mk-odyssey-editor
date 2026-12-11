"""
把作者的模板 PDF 渲染成 300 DPI 的整页 PNG，供分层 PSD 的「00 模板原图」图层使用。

来源：`F:\\dsh\\MK\\mk民间扩展\\奥德赛\\召唤板块\\模板.pdf`
输出：`public/assets/summon/template-page.png`（3665×2527，白底，RGB）

要求：Python 3 + PyMuPDF（`pip install pymupdf`）+ Pillow（可选，用于压缩 PNG）。

用法（在仓库根目录）：
    python scripts/build-summon-template-page.py
    python scripts/build-summon-template-page.py <模板.pdf> <输出.png>

校验：
  - 页面尺寸必须是 3665×2527（与 template.ts 的 SUMMON_PAGE / page.ts 的 PAGE 一致）；
  - 四角必须是纯白（模板页白底，正片叠底时白色为中性）。
"""
import os
import sys

import pymupdf

EXPECTED = (3665, 2527)
DEFAULT_SRC = r"F:\dsh\MK\mk民间扩展\奥德赛\召唤板块\模板.pdf"
DEFAULT_DST = os.path.join("public", "assets", "summon", "template-page.png")


def main() -> int:
    src = sys.argv[1] if len(sys.argv) > 1 else DEFAULT_SRC
    dst = sys.argv[2] if len(sys.argv) > 2 else DEFAULT_DST
    if not os.path.exists(src):
        print(f"找不到模板 PDF：{src}", file=sys.stderr)
        return 1

    doc = pymupdf.open(src)
    if doc.page_count < 1:
        print("模板 PDF 没有页面", file=sys.stderr)
        return 1
    page = doc[0]
    rect = page.rect
    print(f"页面 {rect.width:.3f}×{rect.height:.3f} pt = {rect.width / 72 * 25.4:.2f}×{rect.height / 72 * 25.4:.2f} mm")

    pix = page.get_pixmap(dpi=300, alpha=False)
    if (pix.width, pix.height) != EXPECTED:
        print(f"渲染尺寸 {pix.width}×{pix.height} ≠ 期望 {EXPECTED[0]}×{EXPECTED[1]}", file=sys.stderr)
        return 1

    os.makedirs(os.path.dirname(dst) or ".", exist_ok=True)
    try:
        from PIL import Image

        image = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        corners = [image.getpixel((0, 0)), image.getpixel((image.width - 1, 0)),
                   image.getpixel((0, image.height - 1)), image.getpixel((image.width - 1, image.height - 1))]
        if any(corner != (255, 255, 255) for corner in corners):
            print(f"四角不是纯白：{corners}", file=sys.stderr)
            return 1
        image.save(dst, optimize=True)
    except ImportError:
        pix.save(dst)

    print(f"已写出 {dst}（{pix.width}×{pix.height}，{os.path.getsize(dst) / 1024:.0f} KB）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
