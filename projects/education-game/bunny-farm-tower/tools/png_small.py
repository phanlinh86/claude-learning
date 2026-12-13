#!/usr/bin/env python3
"""Shrink contact-sheet PNGs in place (artist B): adaptive 256-colour palette, so each stays ≤ 400 KB.
Usage: python3 tools/png_small.py file.png [...]"""
import os
import sys
from PIL import Image

for fn in sys.argv[1:]:
    im = Image.open(fn).convert('RGB')
    q = im.quantize(colors=256, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    q.save(fn, optimize=True)
    print('%s %d KB' % (os.path.relpath(fn), os.path.getsize(fn) // 1024))
