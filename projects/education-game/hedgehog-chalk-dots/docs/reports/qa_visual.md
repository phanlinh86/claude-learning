# Visual QA — Tobi's Chalk Dots (2026-12-07)

Report only: no game files were edited. Script: `tests/visual/qa_visual.js`. Screenshots: `docs/reports/visual/`.

**What was captured.** 4 viewports × EN/VI × 54 screens = 432 shots at @1, plus 6 hero shots (`hero-*`, @3 iPhone / @2 iPad). The viewports were iPhone 393×852 and 852×393, and iPad 820×1180 and 1180×820, all with `isMobile` and `hasTouch` on. Notch insets were emulated through the `--sa-*` CSS overrides that `#safeProbe` reads:

| Viewport | Insets |
|---|---|
| `ip-p` | top 59, bottom 34 |
| `ip-l` | left 59, right 59, bottom 21 |
| `pad-*` | top 24, bottom 20 |

**Screens per run:** title, gear hold, settings (reached through a real 2.2 s hold), chapter banner, all 11 topics mid-draw (step 2, decoys visible, a real finger held halfway), hint glow + ghost hand, wrong-dot wobble, pause, the 4 moods, reveal mid-wipe, and alive frames at 0.45 s and 1.2 s for:

- drive (bus)
- float (balloon, kite)
- glow (house, tree)
- hop and fly (forced onto car and kite, because no `parts` template uses hop or fly, so real play only shows drive, float and glow)

Then ladybug + ladybug flying, pigeon + pigeon loop, Talk time for all 11 topics, Talk answered, and session done.

**Checks run:**
- `geometry-*.json`: bubble / HUD / board / Tobi / dot rects for every shot. No bubble↔board or bubble↔HUD overlap and no dot outside the board in any shot.
- Pixel contrast sampled from the PNGs.
- Grep for leftover Kiki / koala / paint / brush / easel text. Nothing is user-visible. Only internal names remain: the `'paint'` Tobi frame, the `P.brush` getter and comments.

**Files:** naming is `<dev>-<lang>-NN-<screen>.png`. The folder is 164 MB, so commit only the shots this report cites, or re-run at need.

---

## P1 — broken / covering

### P1-1 Session done: the parade is hard-clipped in the middle of the street (landscape)
- **Shots:** `pad-l-en-54-done.png`, `ip-l-vi-54-done.png`
- **What you see:** the next parade picture is cut by a vertical line at x ≈ 752 px (iPad landscape), right under the done card's left edge. The card ends at y ≈ 455, but the parade runs at y 600–740. On iPhone landscape (VI) the house is cut at x ≈ 437.
- **Cause:** `render.js` `_doneScene`, landscape branch: `fx1 = panel ? panel.x - 14 : W*0.58`, and `px1 = fx1` is used as the clip rect for the whole parade band.
- **Fix:** in landscape, clip at the screen edge when the panel does not reach down into the parade band:
  ```js
  const bandTop = gy - 8 - ph - 26;
  fx1 = (panel && panel.y + panel.h > bandTop) ? panel.x - 14 : W - (ins.right||0) - 12;
  ```
  Also fade the two parade ends (a 40 px alpha ramp) instead of a hard `clip()`.

### P1-2 Pigeon flies straight across the dots on iPhone landscape
- **Shots:** `ip-l-en-40-pigeon.png`, `ip-l-vi-40-pigeon.png`, `ip-l-*-41-pigeon-loop.png`
- **Measured:**
  - Bubble bottom 77 px and board top 85.2 px, so the free band is 8 px (the lane needs `fishLaneBandLand` 120).
  - `fishLane()` therefore falls back to `canvas.y + 0.13·canvas.h` ≈ y 118 CSS px, and the pigeon sprite covers y ≈ 98–140.
  - The pen dot (344, 135) and the target circle dot (610, 135), r 19.8, both sit in that band. The pigeon is drawn after the dots (`render.js`: dots → picture → ladybug → `_pigeon`), so it covers the target while it crosses.
- **Fix, option (a):** when the band is too small, don't offer the pigeon. In `World._beginRound`, if `L.fishY > L.canvas.y`, use `'ladybug'` instead.
- **Fix, option (b):** draw the pigeon before `_boardContent` when its lane is on the board, at alpha 0.85, so the dots stay on top.

No other P1: no text clipping, no HUD/bubble overlap, no dot outside the board, no JS errors in any run.

---

## P2 — ugly / confusing for a 4-year-old

### P2-1 The revealed "full-colour" picture is washed-out pastel
- **Shots:** `*-23-reveal.png`, `*-24…37-alive-*.png`, `*-54-done.png`
- **What you see:** bus `#F3D9A4` body, roof `#F2EEE6`; car `#BFD7EA`; house wall `#F6E6CC`, roof `#E8B8A0`; tree leaves `#CFE6C0`; balloon peach/cream; kite pale pink. These are Kiki's *unpainted* defaults (`world.js:395` `color: q.def`), so the "bloom into full colour" reward reads as beige on the dark board.
- **Fix:** add a `vivid` colour per part in `pictures.js` (the `D[...]` pieces) and use `color: q.vivid || q.def` in `world.js:395`. Suggested values:

  | Picture | Part colours |
  |---|---|
  | bus | body `#FFD23F`, roof `#F4F1E8`, door `#3C8DE8`, wheels `#4A4F5C` |
  | car | body `#E84A4A` |
  | fire truck | `#E84A4A` / cab `#FF9A2E` |
  | house | roof `#E84A4A`, wall `#FFEB9C`, door `#8C5A30` |
  | tree | leaves `#4CC26B`, trunk `#A86B3C` |
  | balloon | `#FF8FC0` / `#FFD23F` |
  | kite | `#3C8DE8` |
  | tram | `#4CC26B` |

### P2-2 Purple (and red) answer dots have low contrast on the charcoal board
- **Shots:** `pad-l-en-05-topic-colors.png`, `*-mood-*.png`
- **Measured from the screenshots** (dot centre vs board 14 px outside the dot):

  | Dot | Contrast |
  |---|---|
  | purple | **1.75 : 1** |
  | blue | 3.6–3.9 |
  | green | 4.2–5.0 |
  | yellow | 5.9–7.1 |

  Night is the worst mood (board glow lifts it to rgb 55–72). By the hex values: purple `#8E44AD` vs `#2B3236` = 2.22, red 3.42. The white ring keeps the disc visible, but the purple hue reads as "dark dot".
- **Fix:** in `chalk_art.js` `drawDot`, kind `'color'`, add an inner light-tone rim before the white ring:
  ```js
  roughRing(ctx, R0 - rimW*1.5, 3*s, seed+5, c.light, 0.9)
  ```
  And raise the top-left bloom (`addColorStop(0, rgba(c.light, 0.55))` → 0.8) for purple and red. Talk-time colour blobs are fine: they sit on white.

### P2-3 Animal stickers are too small and too pale on iPhone
- **Shots:** `ip-p-en-11-topic-animals.png`, `ip-l-en-38-ladybug.png`
- **Measured:** dotR = 20 CSS px on iPhone (both orientations, `canvas.s·dotR`), so the sticker disc is about 36 px. The pastel animal (cat / mouse / rabbit / squirrel, all cream-beige-grey) sits on a cream `#ECE6D8` disc, with a luminance contrast of about 1.1–1.3 : 1 between body and disc. Mouse vs rabbit vs cat are hard to tell apart at this size. On iPad (dotR 41.4–41.8) they read fine.
- **Fix** (`chalk_art.js` case `'animal'`):
  - Change the disc fill `#ECE6D8` to a mid-tone per animal, or a darker slate `#46525A` with the white sticker rim kept.
  - Raise the icon size `70*s` → `82*s`.
  - Pass a thicker outline (2×) to `drawIcon` when `R0 < 26` screen px.

### P2-4 "Circle" in shapes looks just like a plain chalk dot
- **Shots:** `*-40-pigeon.png` ("Find the circle!"), `ip-l-vi-40-pigeon.png`
- **What you see:** the circle glyph is a pale filled disc (r = 22·s, about 13 CSS px on iPhone) inside the white ring, which is the same look as the start / pen dot.
- **Fix:** in `chalk_art.js` case `'shape'`, when `l.value === 'circle'`, draw a ring: `ctx.arc(0,0,17*s)`, `lineWidth 7*s`, no fill. Also raise every shape glyph 22·s → 26·s; the 13 px glyphs are small on iPhone.

### P2-5 Portrait iPhone: big empty sky above the board, tiny Tobi below it
- **Shots:** `ip-p-en-05-topic-colors.png` (all `ip-p-*` play shots)
- **Measured:**
  - Bubble bottom 200.7 → board top 336.7: **136 px of empty sky** (16 % of the screen).
  - Board bottom 590 → screen bottom 852: 262 px, where Tobi is only 82 × 115 px.
- **Fix** (`world.js` CONFIG): `tobiHPort 210 → 280` (Tobi about 153 CSS px tall) and `portBias 0.6 → 0.3`. This moves the board about 60 px up, closer to the bubble that asks the question, and gives Tobi presence. iPad portrait has the same imbalance (`pad-p-*`: 324 px under the board, Tobi 172 × 239); the same constants help there.

### P2-6 Talk time "How many balloons?": the balloons are pale cream discs
- **Shots:** `*-46-talk-count.png`
- **What you see:** the count picture shows 2 cream circles with no string or colour. They don't read as balloons, and "count the circles" is ambiguous.
- **Fix:** in `ui.js` / talk `show.kind === 'dots'` (`content.js:648`), draw real balloons: answer-palette colours cycling red / blue / yellow / green, a string, and a highlight.

---

## P3 — polish

1. **Tobi's nose touches the A-frame leg in landscape** (`pad-l-en-05`, `ip-l-en-05`). The layout box keeps a gap of 4.5 px (iPhone) and 9.1 px (iPad), but the snout pokes out of the box by about that much (measured nose tip ≈ x 312 vs leg ≈ 310–314 on iPad). Fix: `CONFIG.tobiGap 8 → 18`.
2. **The bubble tail points at nothing.** `.bubble::before/::after` use a fixed `left: 38/41px`, which points at the sky / sun. Tobi is below-right (landscape: head at x ≈ 240) or far below (portrait). Fix: set `--tail-x` from `placeBubble()` to Tobi's head x (clamped to the bubble), or hide the tail in portrait.
3. **VI title wraps to 3 lines with an orphan "Phấn"** (`ip-p-vi-01-title.png`, `hero-ip-p-vi-title.png`). Diacritics are not clipped. Fix: a `&nbsp;` between "Chấm" and "Phấn" in the VI logo2 string, or `font-size: clamp(…, 11vw, …)` for `.logo` on narrow portrait.
4. **The VI mic button wraps "nhé!" onto a second line** on iPhone portrait (`ip-p-vi-42…52-talk-*.png`). Fix: `.mic-btn { white-space: nowrap; font-size: clamp(15px, 4.2vw, 20px) }`, or shorten the string to "Bé chạm hoặc nói nhé!".
5. **Bubble text orphans.** Examples: "…xanh dương / nào!" (`hero-ip-p-vi-draw.png`) and "Draw a line to / it!" (`ip-p-en-09`). Fix: `text-wrap: balance` on `#bubbleText`.
6. **The iPad bubble has a fixed 638–765 px width** for one-line prompts, so half of it is empty white (`pad-l-en-16`, `pad-p-en-04`). Fix: `width: fit-content; max-width: <current>`.
7. **Number pips are hard to see on iPhone.** They are 3.2·s ≈ 1.9 CSS px dots under the numerals (`ip-p-en-12-topic-count.png`). Fix: `pr = 4.5*s`, `gap = 10*s`.
8. **The ladybug is small on iPhone** (`ip-p-en-38-ladybug.png`, about 20 px on the top rail). Fix: scale `bugSize` by `max(1, 30/(bugSize·canvas.s·view.s))`.
9. **The pigeon loop brushes the bubble bottom in iPhone portrait** (`ip-p-en-41-pigeon-loop.png`: pigeon top ≈ 205 vs bubble bottom 200.7). Fix: clamp the loop top to `keepTop + 6`, as alive does.
10. **The done "Our pictures" label is about 13 px on iPhone landscape** and sits over the café string lights (`ip-l-*-54-done.png`). Fix: min font 22 → 18 px but put it on a dark pill, or hide it when `ph < 100`.
11. **iPad portrait done card is small** relative to the 820 px width (`pad-p-*-54-done.png`). Fix: `#scrDone .card { min-width: min(520px, 80vw) }` for tablets.
12. **Small size dots for age 3 are tiny on iPhone** (`ip-p-en-10-topic-size.png`, small heart disc ≈ 28 px across). Consider a minimum visual radius of 16 CSS px for `size:'small'`.
13. **Icon** (`game/assets/icons/icon-512.png`): appealing Tobi, but the chalk drawing on the board reads as a zigzag plus loose rings rather than a half-drawn star. Fix: in `tools/art_tobi.py`, draw 3 of the 5 star edges as a clean polyline through 5 visible dots.
14. **Hop / fly alive kinds are never used by any `parts` template** (forced shots `*-34…37` look fine). Either add a bird or cat template (DESIGN §4.2 optional) or drop them from docs.

## What looks good
- Title (all four viewports, both languages): warm sunset street, waving Tobi, finished star board, big play button.
- Chapter banner, pause and settings cards.
- Talk cards (EN/VI fit; diacritics clean at @3).
- Hint glow + ghost hand.
- Seq numerals and letters: numerals are 28 CSS px on iPhone.
- Decoys are always ≥ 1 dot-diameter apart and never on the drawn line.
- Night string lights.
- Reveal wipe with sparkle edge.
- Alive pictures never pass under the bubble or HUD.
- No leftover koala / paint text anywhere.
