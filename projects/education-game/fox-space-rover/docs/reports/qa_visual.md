# Visual QA — Rin's Moon Rover (2026-12-16)

Report-only pass. 478 Playwright screenshots (isMobile + hasTouch, DPR 1, notch insets emulated with `--sa-*`):
iPhone 393×852 / 852×393, iPad 820×1180 / 1180×820 × EN/VI × title, title without insets, settings, 2 chapter banners, play
for ages 3/4/5/7 on all 4 planets (16 per device and language), colours on every planet, age-5 mixed-colour shapes on every
planet, build / load / wrong / reverse / hint / drive / arrive / deliver / party / wipe / pause, robot, shooting star and snow
(spawned and tapped), Talk time (count, age-3 colours, age-7 add), session done. Plus DPR-2 close-ups of the rover in every
facing on all 4 planets (`detail-*`).
Scripts: `tests/visual/shots.js` (the full matrix), `tests/visual/rover_detail.js` (close-ups), `tests/visual/montage.js`
(contact sheets). Output: `tests/out/visual/`, sheets in `tests/out/vm/`. Key frames are copied to `docs/art/qa_*.png`.
Run with no console errors, and no dome under the bubble or HUD in any of the 478 frames.

## P1 (fix before release)

**P1-1 The rover antenna is scaled by k twice, so it is a sub-pixel hairline floating in the wrong place.**
`docs/art/qa_antenna_detached.png`, `qa_rover_facing_left.png`. `render.js _antenna()` runs inside `pose()`, which already
did `g.scale(k, k)` (k = 0.534). It then translates by `root * k`, draws length `70 * k` and line width `3.4 * k`. Result:
the root is at cart (48, 14) instead of (90, 26), so it floats above the tray and not on the solar panel. The length is
10.9 CSS px on iPhone / 22.8 on iPad (should be 20.4 / 42.6). The line is **0.53 CSS px** on iPhone / 1.11 on iPad, the
ball r 2 px. The springy wobble from §0.4 can't be seen at all.
Fix (`game/js/render.js`, `_antenna`): drop every `* k`: `g.translate(root[0], root[1])`, `quadraticCurveTo(bend,
-L*0.55, 0, -L)`, `lineWidth = 3.4` (better 5 so it reads on phones), glow r 12 → 14, ball r 7 → 9, ball stroke 2.

**P1-2 Title: the ▶ Play button covers Rin (iPad landscape, and iPhone landscape with less overlap).**
`docs/art/qa_title_play_over_rin.png`, `ipad-landscape-en-00-title.png`. On 1180×820 the Play button (Ø ≈ 200 px, x
490–690, y 365–565) sits on top of Rin's head and right arm (Rin ≈ x 415–555, y 440–640). The star/age chip (y 580–620)
covers her belly. The hero character is half-hidden on the first screen.
Fix (`render.js _titleScene`): put Rin left of the rover, or push the whole start group left/down. Clamp `tx` so Rin's box
(`300*tk2` wide, `360*tk2` tall) stays out of `this.titleKeep` (the Play/info DOM rects main.js measures), e.g.
`tx = min(tx, playRect.x - 160*tk2)`. Or add Rin's box to the keep list used by `_scene` so the map shifts.

## P2 (should fix)

**P2-1 Cargo on the rover is too small on phones. You can't read the tiles or count the stars.**
`docs/art/qa_cargo_tiny_phone.png`, `qa_count_tray_robot.png`. The cargo is `96*k` art units = **28 CSS px** on iPhone (58 on
iPad). A dome sign is 51 px. "7+3" is about 9 px tall glyphs. "P" and the 5 stars on the navy "night tray" look like a dark
blob: 5 stars of about 5 px on `#2E3570`-ish. The count topic depends on these stars.
Fix (`render.js _cart`, cargo block): on phones (`L.phone` or `view.s < 0.7`) draw the cargo at `96*k*1.5`. Also, or
instead, in `house_art.js drawCookies` swap the dark navy tray for a light cream plate (`#F3EEDF`, outline `#8E88A8`) so the
golden stars `#FFD86B` and their dark outline stand out. For `tile` cargo, raise it 10 px more so it clears the solar panel.

**P2-2 Title logo contrast on the light moon ground.**
`qa_title_portrait_ghost_dome.png`, `iphone-portrait-*-00-title.png`. Logo fill vs ground `#ECE6DA`: line 1 `#FFF8EA`
**1.18:1**, line 2 `#FFD987` **1.09:1**. It reads only through a 2 px `#6B4229` stroke and a 4 px shadow (the bakery brown,
`--lilac-d`). On the iPad portrait title, "Rin's" sits half over the blossom horizon and half over the ground.
Fix (`game/css/style.css`, "Rin's Moon Rover" block): `.logo { -webkit-text-stroke: 4px #2E2A5A; text-shadow: 0 5px 0
#2E2A5A, 0 10px 18px rgba(31,37,80,.35); }`, `#logo2 { color: #FFD86B }`. Or put the logo on a soft dark-sky pill
`rgba(31,37,80,.55)`. Also rename `--lilac-d` to an actual lilac/navy (it is brown, a leftover).

**P2-3 iPad portrait title: a dome peeks out from behind the logo and tagline, with no road.**
`docs/art/qa_title_portrait_ghost_dome.png` (faint dome at x ≈ 240–310, y ≈ 290–375 behind "Moon" / the tagline).
Same in VI. In portrait `_titleScene` places the second (blue) dome at `by - hs*2.35`, which lands under the DOM logo. It also
sets `S.map = null`, so both title domes float with no road on every portrait title (iPhone too).
Fix (`render.js _titleScene` portrait branch): drop the second dome, or place it at `by - hs*1.2` left of centre. Draw a
short lamp road from the base to the red dome (e.g. `MR.World.genMap` for a 1-house map in the lower 40 % of the screen).

**P2-4 The driven "trail" sheen on a wrong branch looks like the hint glow.**
`docs/art/qa_trail_on_wrong_branch.png` (after the wrong yellow dome the trunk and the yellow branch are washed pale with
bright dots, the right purple branch is dark). The warm-up demo hint uses a similar pale wash (iPhone portrait age-4
blossom). A 3-year-old can read "the bright road = go here". Fix (`table_art.js drawRoads` trail): only draw the trail for the
current order's *successful* drive (or not at all after a `wrong`). Make the hint clearly different: a warm gold `#FFD86B`
halo + moving chevrons instead of the cream wash.

**P2-5 Settings on a landscape phone is clipped at the top and scrolls.**
`docs/art/qa_settings_phone_land.png`. Measured: panel top y = −2, scrollHeight 376 > 369 (EN and VI). The parents' voice
tip is hidden below the fold, and the title "Settings" touches the screen edge.
Fix (`style.css`, `@media (orientation: landscape) and (max-height: 430px)`): `.settings-panel { padding: 10px 16px; gap: 6px;
max-height: calc(100dvh - 16px - var(--sa-t) - var(--sa-b)); margin-top: calc(8px + var(--sa-t)); } .settings-panel h2 {
font-size: 20px; margin: 0 }`. Put the age chips and the language on one row.

## P3 (polish)

- **P3-1 Leftover bakery art: the chapter banner is a gingerbread board.** `docs/art/qa_banner_gingerbread.png`.
  `render.js _banner` lines 452–456: `#C98A52` board (HSL 28°, 0.52 — next to the orange answer hue 31°), `#7E4E2A`
  outline, "piped icing" beads. Fix: a night-sky board `#2E3570` with outline `#A9A3C4` and cream lamp dots `#FFF4D6` (like
  the road edges), a white inner panel kept. Also name the planet: `ui.chapter` + "· Blossom Planet / Hành tinh Hoa".
  The banner also shows before the planet crossfade ends (chapter 3 banner over the spring ground, `qa_*banner-leafy`).
  Start `weather.setWeather(level, {instant:true})` at `level` or delay the banner 0.5 s.
- **P3-2 Other bakery leftovers:** `README.md` (whole file is "Rin's Bakery Delivery", play link points to
  `elephant-bakery-delivery`); project `CLAUDE.md` (title, goal, "baby elephant baker", "icing road"); `index.html`
  `apple-mobile-web-app-title="Rin Delivery"` → "Rin Rover"; `style.css` `#loading` gradient `#CFE6F5 → #F6F1E4` (pale bakery
  sky; with the `#1F2550` theme colour it flashes) → `linear-gradient(#1F2550, #3B4280)`; CSS comments "Nim's River Hop",
  "Nim's mustard"; `render.js` header comments ("bakery table town", "gingham", "cupcake", "trunk fountain"); the wipe
  comment "flour" (the wipe's grey pebbles and white puffs read fine as moon dust).
- **P3-3 The shooting star never rests in the sky band.** `docs/art/qa_star_on_ground.png`. On every device the sky band
  is fully covered by the bubble + HUD, so `_birdSpot` falls back to the ground (`L.play.y0 + bh + 10`). The star sits on
  the moon dust next to the road (iPhone landscape x≈460, y≈148). It still reads as a star, but it looks like a pickup.
  Fix: allow the free sky between the bubble's right end and the HUD (iPad landscape x 830–870 is free; iPhone portrait has
  none). Or keep the ground spot and add a little sparkle trail to make it look like it has just landed.
- **P3-4 The crater robot is tiny on phones** (≈ 22×20 CSS px, iPhone portrait `qa_count_tray_robot.png`), and its tap
  burst scatters full-saturation answer-colour confetti (red/blue/green/yellow) on the ground next to the domes.
  Fix: `cfg.mouseS` × 1.4 on phones; tap burst `kind: 'stardust'` / pastel sparkles (§0.3 ≤ 0.5 saturation).
- **P3-5 Session done (landscape): a road branch dead-ends under the done panel** (`qa_done_deadend_road.png`: 3 branches,
  2 domes; the third is hidden by `_hideKeep`). Fix (`_doneScene`): build the map with `n` = the domes that will show (2 on
  landscape phones), or hide the edge too. In portrait, the bottoms of the hidden domes peek out under the panel.
- **P3-6 VI Talk mic button wraps with an orphan "nhé!"** on iPhone portrait (`qa_talk_vi_wrap.png`, "Bé chạm hoặc nói đáp án
  / nhé!"). Fix: `#micLabel { text-wrap: balance }` (in `#btnMic`) or VI text "Bé chạm hoặc nói nhé!".
- **P3-7 When the rover faces left, the cargo overlaps the back of Rin's helmet** (`qa_rover_facing_left.png`; the cargo is
  drawn over the front half, 22·k above the tray). Raise the cargo 8 more units, or shift it `+12*k` toward the tail in
  cart space.
- **P3-8 The rover overlaps the dome base on arrive / party** (by about 15–30 px, `ipad-landscape-en-29-party.png`,
  `22-wrong`). OK for the bump, but on a party it parks *inside* the dome ring. Stop the branch end `0.15*houseS` earlier.
- **P3-9 The title rover carries a red gem next to a red dome, while Rin holds the neutral lilac gem.** Use the lilac gem
  `#B9B0E0` as the title cargo (`_titleScene` `cargo: … color: 'red'`) so the first screen shows no "answer".
- **P3-10 iPad portrait: the bubble is only 407 world px wide** (x 24–431) next to the HUD. Prompts wrap to 3 lines in EN
  and VI (`ipad-portrait-vi-10-play-age7-snowy-oddeven.png`). Fine, but the bubble could widen to `W - hud.w - 60`.

## Checked and OK

- **Answer colours vs every planet ground** (contrast vs spring `#ECE6DA` / summer `#F1E6CB` / autumn `#EBDCC9` / winter
  `#E1E6EC`): red 3.1/3.1/2.8/3.0, blue 2.7/2.7/2.5/2.7, purple 4.7/4.7/4.4/4.7, green 1.8/1.8/1.7/1.8, orange
  1.7/1.7/1.6/1.7, pink 1.7/1.7/1.6/1.7, yellow **1.16/1.16/1.07/1.15**. Yellow is low in luminance, but every coloured
  element (blob, stripe, door, gem) has its dark outline (`#C99A12`, 2.1:1 on sand), and hue + chroma separate it clearly
  in all 4 planets. Yellow vs the autumn ground is the weakest (1.07), still readable. The ground, roads (`#5F5C82`, 4.7–5.1:1
  vs the ground), the dome glass and ring, the base and the rover are never an answer colour. No CVD-banned pairs below age 5
  in any frame (pink appears only at age 5 shapes).
- **Rin vs orange:** fur `#D8B48C` has the same hue as orange (32° vs 31°) but HSV saturation 0.35 vs 0.82 and is much
  lighter. Next to an orange dome, an orange gem and an orange square cargo (`qa_orange_next_to_rin.png`,
  `iphone-landscape-en-41-mouse-tap-blossom.png`) she reads as fawn/tan. Pass. (The DESIGN says "HSL sat ≤ 0.45"; the
  spec's own hex is HSL 0.49. Read the rule as HSV.)
- **Signs:** 51 CSS px on iPhone, 106 on iPad. Letters, numerals, dots, odd/even ("odd/even", "lẻ/chẵn"), animals and
  shapes are readable at arm's length on iPad. On phones they are readable but small (see P2-1 for the cargo).
- **Vietnamese:** bubble, buttons, Talk cards, pause, done and settings all fit (no clipping in any VI frame except the
  shared P2-5). The logo "Cáo Rin / Lái Xe Vũ Trụ" fits on every device and the diacritics are not clipped.
- **Notch insets:** the HUD, the bubble, the rover, the base and the domes stay inside the safe area on all 4 devices. Only
  decorations (flag, plant pot) sit under the iPhone-landscape side notch, which is fine.
- **Sky band:** the bubble is opaque `#FFFDF7`, so the sky behind it never affects its text. The horizon of every planet
  shows between the bubble and the ground (blossom / gold dunes / amber trees / snowy hills) and reads well.
- **Rover composition:** cart_back → Rin → cart_front → wheels → cargo layer correctly in all 4 facings: right, left on the
  way back / in portrait, up, and down. The lean and squash look good. The antenna (P1-1) and the cargo overlap (P3-7) are
  the only problems.
- Pause, wipe, party, Talk (all 4 devices) and done look clean and on-theme. Wheels, the solar panel and the rocket base
  are not answer colours.
