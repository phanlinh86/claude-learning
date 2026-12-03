# contact sheet: python3 sheet.py out.png W img1 img2 ...  (each image fitted to W px wide, in a row grid of N per row)
import sys
from PIL import Image
out, W, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); fs = sys.argv[4:]
ims = []
for f in fs:
    im = Image.open(f).convert('RGB'); r = W / im.width; ims.append(im.resize((W, int(im.height * r))))
rows = [ims[i:i+cols] for i in range(0, len(ims), cols)]
H = sum(max(i.height for i in r) for r in rows) + 6 * len(rows)
S = Image.new('RGB', (W * cols + 6 * (cols - 1), H), 'white'); y = 0
for r in rows:
    x = 0
    for i in r: S.paste(i, (x, y)); x += W + 6
    y += max(i.height for i in r) + 6
S.save(out)
