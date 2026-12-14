from pathlib import Path
from PIL import Image, ImageChops

root = Path(__file__).resolve().parents[1]
base = root / "public" / "assets" / "enemy"
blank = Image.open(base / "icons" / "armour_blank.png").convert("RGBA")
boxes = []
for value in range(1, 30):
    image = Image.open(base / "baked" / "armour" / f"{value}.png").convert("RGBA")
    diff = ImageChops.difference(image, blank)
    # Ignore tiny encoding/resampling noise; retain actual number pixels.
    mask = diff.convert("L").point(lambda p: 255 if p > 20 else 0)
    box = mask.getbbox()
    if box:
        boxes.append((value, box))
print("blank", blank.size)
print("first", boxes[:3])
print("last", boxes[-3:])
union = (min(b[0] for _, b in boxes), min(b[1] for _, b in boxes), max(b[2] for _, b in boxes), max(b[3] for _, b in boxes))
print("union source", union)
scale = 147 / 90
origin_x = 627 - 5 * scale
origin_y = 433 - 7 * scale
print("union design", (origin_x + union[0] * scale, origin_y + union[1] * scale, origin_x + union[2] * scale, origin_y + union[3] * scale))
