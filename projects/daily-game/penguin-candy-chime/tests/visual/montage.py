# Contact sheet of screenshots: python3 tests/visual/montage.py OUT.png W COLS img1 img2 ...   (labels = file names)
import sys
from PIL import Image, ImageDraw
out, W, cols, files = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), sys.argv[4:]
ims = []
for f in files:
    im = Image.open(f).convert('RGB'); k = W / im.width
    ims.append((f.rsplit('/', 1)[-1][:-4], im.resize((W, int(im.height * k)), Image.LANCZOS)))
rows = [ims[i:i + cols] for i in range(0, len(ims), cols)]
H = sum(max(im.height for _, im in r) + 18 for r in rows)
sheet = Image.new('RGB', (cols * (W + 4), H), (34, 34, 34)); d = ImageDraw.Draw(sheet); y = 0
for r in rows:
    for i, (n, im) in enumerate(r):
        sheet.paste(im, (i * (W + 4), y + 16)); d.text((i * (W + 4) + 3, y + 2), n, fill=(0, 255, 0))
    y += max(im.height for _, im in r) + 18
sheet.save(out)
