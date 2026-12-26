# Visual QA — Bubu's Teacup Boat (2026-12-26)

Report-only pass. Nothing under `game/` was changed.

**How it was run.** `tests/visual/shots.js` (updated to the new mood names, with age 6 in place of 7) was run for 4 viewports
(393×852, 852×393, 820×1180, 1180×820) × EN/VI. That gives 54 screens per run, about 430 PNGs, in `tests/out/visual/`. It
covers the title, settings (gear held 2.3 s), chapter banners, every chapter at ages 3/4/5/6, round phases (build, load,
wrong, reverse, hint, sailing, arrive, deliver, return, party, wipe, pause), surprises (hamster, sparrow, bubbles), Talk time
and the celebration. Notch insets were on, emulated with `--sa-*`. The shots are isMobile + hasTouch at DPR 1.
New helper scripts:
- `tests/visual/closeups.js`: the boat idle, moving, delivering and at a wrong house, per chapter, DPR 2.
- `tests/visual/window_cover.js`: how much of the window glass the bubble and HUD hide.
- `tests/visual/bubble_font.js`: the bubble font size per topic × viewport × language.

Automated checks: 0 page errors. No house is under the bubble or HUD in any shot (`houseUnderBubble`/`houseUnderHud` empty).
No DOM element is off-screen. One DOM clip: the settings panel on iPhone landscape (P3-4).

**What passes.** I checked these by looking at the images.
- Bubu reads clearly as a koala: grey fur with low saturation, big fluffy ears, dark nose, baker's hat and neckerchief. She
  sits inside the cup, and the cup's front wall covers her lower body.
- The teacup has its gold rim, a sage leaf band, the saucer and the biscuit paddle wheels. It looks good.
- The straw mast and paper flag are drawn and lean as they should.
- The roof colour and door are the answer colour. They dominate and are easy to tell apart in all 4 moods, and the
  light overlay does not tint them.
- No round below age 5 broke the colour-pair rules. Pairs seen: yellow+green, yellow+purple, red+yellow, red+blue,
  red+blue+yellow, blue+green.
- The cherry is `#C8475A` with a `#8E2C3E` outline and is 24 css px wide on iPad (≈ 0.126·S). In the colour topic it is
  swapped for the vanilla star, so it never sits next to a red answer.
- Vietnamese diacritics are crisp at every size, including the title "Thuyền Tách Trà".
- The rain chapter has no rain over the counter; only the potted rosemary has droplets.
- The rainbow-chapter milk bubbles look lovely: thin rim, pastel sheen, highlight (`shots/close-ipad-landscape-bubbles.png`).
- Delivery works on screen: the door opens, a friend pops out, the hearts and the sprinkle shaker show
  (`shots/close-ipad-landscape-0-sunny-deliver.png`, `shots/iphone-portrait-en-27-deliver.png`).
- The title screens are polished in both languages (`shots/*-00-title.png`).

---

## P1

### P1-1 — On iPad landscape you can't see the weather in the window: the speech bubble hides the sky
- Shots: `shots/p1-window-ipad-landscape-4moods.png` (from top: breezy, rain, rainbow, sunny) and
  `shots/ipad-landscape-en-11-play-colors-rainbow.png`.
- Measured with `tests/visual/window_cover.js`, bubble rect against `TableArt.wallLayout(L).glass`, in css px:

  | viewport | glass (x0,y0–x1,y1) | bubble covers | HUD covers | glass visible below bubble |
  |---|---|---|---|---|
  | 1180×820 EN | 418,33 – 762,182 | **48 %** | 0 | 64 px |
  | 1180×820 VI | same | **68 %** | 0 | 27 px |
  | 1366×1024 | 468,41 – 898,227 | 43 % | 0 | 103 px |
  | 820×1180 VI | 245,32 – 575,175 | 34–43 % | 6 % | 28–51 px |
  | 393×852 | 77,23 – 316,126 | 44 % | 35 % | 0 (only the strip above the HUD shows, y 23–75) |
  | 852×393 | 498,16 – 663,87 | 0 | 32 % | — |

- What you see: on iPad landscape only the town-roof strip at the bottom of the glass shows. The sun (`RECIPE.SUN.sunny`
  y 112 of 54–296), the racing clouds, the top of the rain and the rainbow arc are all behind the bubble. Sunny and breezy
  look **the same**: blue sky strip plus roofs. Rainbow shows only a peach strip. Rain is told apart only by a darker strip.
  The chapter cue (DESIGN §0.1, "one big window in which the weather plays") fails on the most common iPad orientation.
- Cause: `RECIPE.wallLayout` in `game/js/table_art.js` (and its copy in `tools/env_scenes.js`, which must stay identical)
  only moves the window off-centre when `hud.x − (bubble.x + bubble.w) ≥ 300·k`. On 1180×820 that gap is about 30 logical
  px, so the window falls back to `cx = W/2`, right under the bubble.
- Fix:
  1. In `wallLayout`, landscape branch: when the gap is too small, use the span from the bubble's right edge to `W`
     instead: `cx = (bubble.x + bubble.w + W) / 2`, clamped by `half` as now. The HUD is short (about 50 css px tall), so it
     would hide only about 18 % of the glass height on its side.
     On 1180×820: bubble right ≈ 619 logical, W 1036, k 0.54, so cx ≈ 827. Glass x0 ≈ 676 > 619, so the bubble covers 0 %.
  2. As a safety net, for portrait and phones: move the weather "hero" items into the lower half of the glass.
     `SUN.sunny.y 112 → 200`, `SUN.breezy.y 110 → 190`, rainbow arc apex at about y 180. Add a cloud lane at y 200–260.
     Then the strip that shows under the bubble still tells the chapter.
  3. Re-run `node tests/visual/window_cover.js`. Target: bubble coverage ≤ 20 % on every iPad viewport.

## P2

### P2-1 — Vietnamese bubble text shrinks to 13 px on iPhone (age-5 mixed-colour shapes)
- Shot: `shots/iphone-portrait-vi-11-play-shapes5-sunny.png`.
- `tests/visual/bubble_font.js`: `p.shapes5.first` in VI is 93 characters, so the font drops to **13 px** on 393×852 and on
  852×393. The EN line is 83 characters and gets 16 px. Every other opening line stays at 15–17 px on phones; iPads get
  26–34 px.
- Fix: in `game/js/i18n.js:521`, shorten the VI `p.shapes5.first` to about 70 characters. For example:
  `'Tu tu! {shape} đây! Nhiều màu lắm… bé nhìn hình thôi nhé! Lái đến nhà {shape} nào!'`.
  Optionally raise the floor in `KB.UI._fitBubble` (`game/js/ui.js:120`) from `fs > 13` to `fs > 14.5`.

### P2-2 — On iPhone portrait the house signs are small when a round has 3 houses (ages 5–6)
- Shots: `shots/iphone-portrait-en-10-play-age6-rainbow-count.png` and `shots/iphone-portrait-en-10-play-age5-rainbow-animals.png`.
- In every 3-house round on 393×852, `houseS` squeezes to **128** logical, which is 70 css px at view scale 0.546. The sign
  board (0.55·S) is then about 38 css px, about 6 mm on a real phone. In the count topic the 10 strawberry dots on the "10"
  sign are about 3–4 css px each, hard to count at arm's length. Yet there is a lot of empty counter: the lower-left and
  lower-right quarters of the play rect are bare.
  On 852×393 the same rounds give 128–140.
- Fix, in `game/js/world.js`: for `L.portrait && L.phone && spec.ids.length === 3`, let houses sit on 2 rows, like the age-6
  "add" map already does (one house high, two lower). Raise `houseMin` for that case to 146. The aim is that the shrink loop
  (`genMap`, line 314) does not drop below 146 on phones.
  If that is hard, show dots only up to 6 on the sign and the numeral alone above that (`house_art.js`, dots-sign branch near
  line 503) at S < 140.

### P2-3 — The wake can't be seen on iPhone and is very faint on iPad
- Shots: `shots/close-iphone-portrait-1-breezy-moving.png` (DPR 2, boat moving, no wake visible) and
  `shots/close-ipad-landscape-2-rain-full.png` (faint ring outlines along the diagonal).
- `TableArt.drawSkid` (`game/js/table_art.js:787-792`) draws a white fill at 0.18 alpha, a shade ring
  `rgba(214,198,170,0.55)` with lineWidth `max(1, r·0.1)`, and a `#FFFDF6` ring on top. All of this sits on milk
  `#FFF8EC`, so the contrast is about 1.15:1. At iPhone scale 0.546 the shade line is 0.5–1.9 css px wide.
- Fix: in `drawSkid`, make the shade ring `rgba(184,158,118,0.45)` with lineWidth `max(2, r·0.14)`. Drop the full white fill
  for `'wake'`, or draw it at 0.10. Optionally draw only the rear half-ellipse as a V chevron so it reads as a wake, not a
  bubble. Keep it subtle, alpha × the puff's fade.

## P3

1. **Bird on the counter, not the sill, in portrait.** Shot: `shots/ipad-portrait-vi-40-bird-breezy.png`. On iPad portrait
   the sparrow sits on the counter next to the top house. The wall is 0.20·H, and the bubble covers the sill.
   Fix: in `world.js` `_spawnSurprise('bird')`, take the perch from `wallLayout(L).sill` and fall back to the visible right
   end of the sill (right of `bubble.x + bubble.w`). If neither is visible, skip the bird and use the hamster.
2. **Hint hand covers Bubu's face.** Shot: `shots/iphone-portrait-en-24-hint.png`. When the boat waits at the fork, the hand
   is drawn over her eyes.
   Fix: in `render.js`, offset the hint hand by `+0.45·cartS` along the route direction, or draw it under the cart when
   within `cartS` of it.
3. **Celebration screen is plain.** Shots: `shots/iphone-landscape-en-52-done.png` and `shots/ipad-landscape-vi-52-done.png`.
   It is a small card (642×175 css on iPad) over the last map. Bubu is small (cartS) at the jug and there is no headline.
   Fix: in `ui.js`/`index.html`, add a big headline ("Hooray!" / "Hoan hô!") and a larger Bubu cheering (`bubu_cheer` at
   about 0.35·H) beside the card on the `scrDone` overlay. Darken the map 15 % behind it.
4. **Settings panel on iPhone landscape: the 2nd checkbox row is half hidden under the sticky "Done" button.** Shot:
   `shots/iphone-landscape-vi-01-settings.png`. Measured: scroll 372 > 348 px. The parents' tip is hidden.
   Fix: in `game/css/style.css`, add `@media (max-height: 420px) { .settings-panel .row { margin: 4px 0 } .settings-panel
   h2 { margin: 0 0 4px } }`, or make the checkboxes one row of 4.
5. **Paper flag has low contrast.** The flag `#FFF4D6` is about 12 css px on iPhone and sits on cream milk and wall, so it
   almost disappears (`shots/close-iphone-portrait-1-breezy-moving.png`).
   Fix: `render.js` mast drawing. Give the flag a 1.5 px `#C9A06E` outline, or use a sage-cream fill `#DCE3C8`, which is not
   an answer colour.
6. **Chapter banner names only the topic.** Shot: banner "Chapter 3 · Colour Treats". It does not name the weather.
   Fix: add the weather name line from §0.6 ("Rainy afternoon / Buổi chiều mưa rơi") as a small line under the topic
   (`ui.js` banner and `i18n.js` `chapter.*`).
7. **Decorations collide with the title.** The title subtitle pill on iPad landscape covers a potted herb
   (`shots/ipad-landscape-vi-00-title.png`, leaves peek out behind the pill at about 500,330). On iPhone landscape the
   ▶ button sits on the canal fork (`shots/iphone-landscape-en-00-title.png`).
   Fix: in the title layout (`render.js` title branch), keep decorations out of the logo/subtitle rect + 16 px.
8. **A sieve decoration sits under a house sign.** On iPhone portrait age 6 count, a flour-patch-with-sieve decoration
   shows behind the top-left "10" house (`shots/iphone-portrait-en-10-play-age6-rainbow-count.png`, about 40,265).
   Fix: in `table_art.js` decoration placement, reject spots within `houseS·0.7` of any house box.

## Shots kept (`docs/reports/shots/`, 23 PNG, 128-colour, about 2 MB)
The P1–P3 files are named above. Also kept for reference: `iphone-portrait-en-00-title`, `iphone-portrait-vi-00-title`,
`iphone-portrait-en-10-play-age4-sunny-colors`, `iphone-portrait-en-10-play-age3-rain-size`,
`iphone-portrait-en-27-deliver`, `iphone-portrait-en-31-pause`, `iphone-portrait-vi-50-talk-count`,
`close-ipad-landscape-bubbles`, `close-ipad-landscape-0-sunny-deliver`.
The full set is in `tests/out/visual/`. Regenerate with `node tests/visual/shots.js [device] [en,vi]` and
`node tests/visual/closeups.js <device>`.
