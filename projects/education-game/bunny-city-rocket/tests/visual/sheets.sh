#!/bin/bash
# Contact sheets of the visual QA screenshots (ImageMagick montage) → tests/out/visual/sheets/<dev>-<lang>-m<mood>.png
cd "$(dirname "$0")/../out/visual" || exit 1
mkdir -p sheets
for d in ${DEVS:-ip il ap al}; do for l in en vi; do for m in 0 1 2 3; do
  files=""
  for s in rise play surprise aim flight brake dock-sink stones finale loop wipe fail; do
    f="$d-$l-m$m-$s.png"; [ -f "$f" ] && files="$files $f"
  done
  [ -z "$files" ] && continue
  case $d in ip|ap) t=6x2;; *) t=4x3;; esac
  montage $files -tile $t -geometry +3+3 "sheets/$d-$l-m$m.png"
done; done; done
for d in ${DEVS:-ip il ap al}; do
  files=""; for l in en vi; do for s in title settings talk done; do f="$d-$l-$s.png"; [ -f "$f" ] && files="$files $f"; done; done
  montage $files -tile 4x2 -geometry +3+3 "sheets/$d-screens.png"
done
