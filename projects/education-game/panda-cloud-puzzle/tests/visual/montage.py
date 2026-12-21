# usage: python3 montage.py out.png maxw img1 img2 ...   (grid of labelled thumbnails)
import sys, math
from PIL import Image, ImageDraw
out, maxw, files = sys.argv[1], int(sys.argv[2]), sys.argv[3:]
ims = [Image.open(f).convert('RGB') for f in files]
cols = min(len(ims), int(sys.argv[2]) and (3 if ims[0].width < ims[0].height else 2))
cw = maxw // cols
th = [Image.Image.resize(i, (cw, int(i.height * cw / i.width))) for i in ims]
rows = math.ceil(len(th) / cols); rh = max(t.height for t in th) + 18
M = Image.new('RGB', (cw * cols, rh * rows), 'white'); d = ImageDraw.Draw(M)
for k, (t, f) in enumerate(zip(th, files)):
    x, y = (k % cols) * cw, (k // cols) * rh
    M.paste(t, (x, y + 18)); d.text((x + 4, y + 3), f.split('/')[-1], fill='black')
M.save(out)
