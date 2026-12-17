# Visual QA — Mimo's Oasis Tower (palm seesaw build, 2026-12-17)

Report only, no game code changed. Tools added under `tests/visual/`:
- `oasis_capture.js`: every screen × 4 viewports × EN/VI at age 4, plus ask frames for ages 3/5/7 × 4 chapters
- `oasis_hop.js`: super hop apex, munch, baby camel
- `oasis_hoppath.js`: hop path from a given tray slot (`VQA_SLOT=0|1|2`)

All three reuse `ot_lib.js` (notch insets emulated through the `--sa-*` overrides, which style.css supports). Run them as
`VQA_OUT=<scratch> node tests/visual/oasis_capture.js`.

I captured about 330 screenshots at deviceScaleFactor 1 (iPhone 393×852 and 852×393, iPad 820×1180 and 1180×820) and
looked at every state through contact sheets. Coordinates below are **logical world px** (the `layout` space) unless
marked CSS. CSS = logical × s, with s = 0.546 on iPhone and 1.139 on iPad.

Automatic checks that passed:
- The parent gate opens after holding the gear 2.2 s.
- No text overflows in the settings, pause, Talk, done or bubble panels, in EN or VI, on any viewport.
- No farm, barn, hoist, crate, carrot, bunny, hen, sunflower or egg words in any visible text (EN and VI).
- Nothing sits under the notch, Dynamic Island or home bar.

## P1 — fix before release

**P1-1 · The hop to the seesaw passes through the tower (portrait, iPhone and iPad).**
- **Where:** in portrait the tray slots are at x = 153 / 360 / 567 (iPhone; iPad 160 / 360 / 560), the tower is at
  x = 371 (iPad 363) and the seesaw pad is at x = 620 (iPad 625). A block from slot 0 or slot 1 has to cross the tower
  column to reach the pad.
- **Why it happens:** `_send` in `world.js` (around line 1036) sets the hop apex to
  `min(p.y, tgt.y) − hopApex(60)` ≈ y 1110 on iPhone. The tower occupies y 990–1187 with 2 blocks and goes up to
  about y 800 with 4.
- **What the child sees:** the block flies through the stone rock and the tower blocks. From slot 1, which is directly
  under the tower, it rises straight up through the rock face. It is drawn in front (z 4), so it looks like it hits the
  tower.
- **How often:** 2 of the 3 slots in every portrait round. Landscape is fine because the tray is on the far side of
  the seesaw.
- **Screenshot:** `vqa_1_hop_crosses_tower_iphoneP.jpg`. Frames are 60 ms apart: slot 0 on the left, slot 1 on the
  right.
- **Fix, either of these:**
  - (a) In `_send`, when `|x − L.tower.x| < (LW + bw)/2` anywhere along the straight path, raise the apex to
    `towerTop().y − bh/2 − 30` and clamp T up to about 0.5 s.
  - (b) Route the portrait hop around the tower: first a hop onto the stand level right of the tower
    (`seesaw.padBox.l`), then onto the pad.

  (a) is the smaller change. Re-check that a 4-block tower still keeps the apex below the HUD/bubble band
  (`L.bubble.b`).

**P1-2 · The coconut is almost invisible on iPhone.**
- **Size:** `palmGeo()` in `world.js` sets the coconut radius to `r = 12 · ps` with palm scale ps ≈ 0.60, so
  r = 7.3 logical. That is **8 CSS px across on iPhone** (16 on iPad), about 15 % of a block's height (LH 98).
- **Colour:** brown `#8A5A34` falling in front of the brown palm trunk and crown.
- **Effect:** in `05b-pad-coconut-falling` it is a dot. A 4-year-old cannot see why the block flies, and the coconut
  is the whole joke of the mechanic.
- **Screenshot:** `vqa_2_coconut_tiny_iphone.jpg`.
- **Fix:** decouple the coconut from the palm scale: `r = max(12·ps, 0.17·LH)` (≈ 17 logical, 9 CSS px radius on
  iPhone). Draw the hanging crown coconuts at the same size (`seesawPose().crown[].r`). In
  `BlockArt.drawCoconut()` add a lighter rim (`#B98A5A`, 2 px) and a cream highlight so it separates from the trunk.
  Optionally add a little squash plus a "thunk" ring fx on `thunk`. Re-check the coconut fall time `cocoMaxFall`,
  because the drop distance shrinks by about 10 px.

## P2 — should fix

**P2-1 · The finale baby camel stops on top of the seesaw (landscape).**
- **Why:** in `render.js` `_emit('hens')` (around line 644) the camel's target is
  `T0.x + LW·0.75 + 70`. That is x 816 on iPhone landscape, inside the seesaw box (l 752 – r 941), and x 588 on iPad
  landscape, inside the seesaw box (l 548 – r 737).
- **Effect:** the camel stands in front of the fulcrum, and the plank pokes through its back.
- **Screenshot:** `vqa_3_camel_on_seesaw_landscape.jpg`.
- **Fix:** target `max(seesaw.box.r + 60, …)` clamped to `W − ins.right − 70`. Or, in landscape, walk it in from the
  left behind Mimo.

**P2-2 · The baby camel is too small to read.**
- It is drawn at h = 100 logical, which is **55 CSS px on iPhone**.
- At that size its one hump and striped blanket read as a **tortoise**, and a tortoise is also an animal sticker in
  this game (`OT.ANIMALS`).
- In portrait it walks into the tray row (y ≈ 1378), where the next round's blocks deal.
- **Fix:** `_drawHen(…, h)` at `≈ 1.25·LH` (≈ 125 logical). Keep it on the ground band between the stand and the tray
  in landscape and below the seesaw in portrait. Consider a longer neck and legs in `characters/camel.svg` (more
  "camel" silhouette at small size).

**P2-3 · The block on the pad hides the seesaw.**
- **Size:** the plank `len` is 178 and the block width LW is 137. While the block sits on the pad (≈ 0.4 s) it covers
  the woven pad and about 75 % of the plank half, so the "seesaw" reads as a stick under a block.
- **Screenshot:** `vqa_2`, frame 05b.
- **Fix:** `layout.seesaw.len ≈ 1.75·LW` (≈ 240) where the layout has room. In landscape there are about 180 px free
  between the seesaw box and slot 0, and in portrait about 50 px to the right inset. Alternatively drop the pad
  0.15·LH lower so the plank end stays visible.

**P2-4 · Night: blue and purple blocks on the night ground are low contrast.**
- The rug/sand at night samples `#7E80A1`.
- Contrast of block fill / dark outline against it:
  - blue `#3C8DE8`: 1.12 / 1.76
  - purple `#8E44AD`: 1.53 / 1.90
  - red: 1.00 / 1.82, but the hue differs so it still reads
- They still read by saturation (see `vqa_4_chapters_iphoneP.jpg`, night), but on a dim iPhone at bedtime the purple
  block blends in.
- **Cause:** `GROUNDFILL.night = '#8F91B1'` in `render.js` plus the night ground art. The ground falls to luminance
  0.21 (day 0.74), which is more than DESIGN §3's "tint ≤ 0.30".
- **Fix:** lighten the night rug band to about `#A9A6C4`, or draw a soft warm lantern pool (`#FFD98A`, α 0.18) under
  the tray slots and the stand at night.

## P3 — polish
- **P3-1 Yellow on sand.** Yellow block fill `#FFD23F` on the day sand `#F0DEBB` has contrast 1.09, and its outline
  `#C99A12` has 1.96. The block is separated from the sand only by its outline and shadow (noon and morning, all
  viewports). Darken the yellow outline in `block_art.js drawBlock` to `#A97E0C` (≥ 2.6:1).
  - Orange `#FF9A2E` at sunset: 1.35 for the fill and 2.56 for the outline, which is fine.
  - Yellow and orange blocks never sit on the sky.
- **P3-2 iPad landscape bubble is narrow.** It is 326 CSS px wide (`L.bubble` w 286 logical) on a 1180 px wide screen,
  so "Where is the yellow block? Tap it!" wraps to 3 lines while the sky is empty. Allow `bubble.w` up to about 0.38·W
  in landscape on tablets.
- **P3-3 Bubble tail in portrait.** The bubble's tail points left at y ≈ 155 CSS (towards the sun), while Mimo is 500
  px below. Hide the tail in portrait, or put it on the bottom-left edge.
- **P3-4 Hop path drawn in front.** A block flying in front of the cloud and mango (05d) or bonking over them (06) is
  fine because it is brief. But the wrong-bonk block covers the mango for about 0.3 s (iPhone portrait, mango at
  205, 460 CSS).
- **P3-5 Title on iPad portrait.** The "★ 0 · Tuổi 4" pill (EN "Age 4") touches the mango cloud (VI pill right edge
  ≈ 455 px, cloud left ≈ 455 px). Give it 12 px more gap or move the title tower 40 px right.
- **P3-6 Awkward line breaks.**
  - iPhone portrait EN tagline: "Mimo!" alone on the second line.
  - Done title: "So many towers! 28 / stars!".
  - Fix: `text-wrap: balance` on `#tagline` and `#doneTitle`.
- **P3-7 Floating stone slabs.** The upper-row tray plates (iPhone landscape slot (1151, 423), iPad landscape (726/935,
  443)) float in mid-air over the tent with no support (inherited from the farm). Add little sandstone legs or a
  short rock under `drawPlate`.
- **P3-8 Leftover farm words in docs and comments (not visible to the child).**
  - The project `CLAUDE.md` still says "Mimo's Farm Tower / little bunny / barn hoist / crate".
  - `render.js` comments: "farm layers", "windmill", "Barn / farmhouse windows", "hens".
  - `content.js:31` "(farm)".
- **P3-9 Leftover petal confetti.** Petal confetti from the previous tower's sprinkles was still visible around the
  mango in ask frames of later rounds. This is mostly a capture artefact (the world was stepped faster than real
  time), but check in real play that the `party()` petals are gone before the next ask (about 2 s).

## What looks good
- **Chapters:** all 4 skies match the spec (morning, noon, sunset, night with moon and stars). Blocks, Mimo and the
  bubble are not darkened at night, and the windows and lantern glow warm.
- **Characters:** Mimo is an original design (straw hat, sage vest), with a clear oops face on a wrong bonk and a lovely
  cheer.
- **Super hop:** Mimo at the apex grabbing the mango over the 1-2-3 count badges reads very well on every viewport.
- **Vietnamese:** text fits everywhere: title "Khỉ Mimo / Xếp Tháp Ốc Đảo", Talk choices ("màu xanh dương" wraps
  cleanly), settings, done panel and banner "Chương 1 · Khối đá sắc màu" (`vqa_6_vietnamese_iphoneL.jpg`).
- **Natural blocks:** the sandstone blocks with numerals, animals, letters and dates have cream panels that stay clear
  at every mood and age (3/5/7).
- **Layout:** the palm crown never covers the goal cloud, HUD or bubble. The seesaw never overlaps a slot, Mimo or the
  drop zone on any of the 4 viewports.
- **Seesaw send in landscape:** looks good from hop to landing (`vqa_5_seesaw_send_iphoneL.jpg`).

## Screenshots in this folder
| file | shows |
|---|---|
| `vqa_1_hop_crosses_tower_iphoneP.jpg` | P1-1: hop from slots 0 and 1 crossing the tower |
| `vqa_2_coconut_tiny_iphone.jpg` | P1-2 / P2-3: 8 px coconut, block hiding the pad |
| `vqa_3_camel_on_seesaw_landscape.jpg` | P2-1 / P2-2: camel on the fulcrum, small |
| `vqa_4_chapters_iphoneP.jpg` | the 4 moods mid-ask (P2-4 night, P3-1 yellow) |
| `vqa_5_seesaw_send_iphoneL.jpg` | full seesaw send + wrong bonk (landscape, OK) |
| `vqa_6_vietnamese_iphoneL.jpg` | VI text fit across screens |

## Fixes applied (lead, 2026-12-17)
- P1-1 hop through the tower: `world.js _send` — a hop whose path crosses the tower column now peaks above the tower top
  (`towerTop − LH/2 − bh/2 − 46`) with `hopTimeOver 0.38 s`.
- P1-2 tiny coconut: `palmGeo` coconut radius `max(12·ps, cocoMinR 0.17·LH)` (≈ 17 px at age 4).
- P2-1/2 camel: `render.js` `'hens'` burst — the camel is 1.25·LH tall and stops right of the seesaw box (or at the right edge).
- P2-4 night contrast: `render.js _trayGlow` — a warm lantern glow under every tray slot at night.
- P2-3 (plank hidden under the block) and the P3 items are left for a later pass.
