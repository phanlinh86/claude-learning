# Visual QA — Bibi's Rain Trails (report only, nothing under `game/` was edited)

How to reproduce: `node tests/visual/screens.js` (≈ 9 min; `ONLY=ip-p LANGS=en SWEEPS=0` for a quick run).
Output: `docs/reports/visual/<vp>-<lang>-<name>.jpg` + a geometry dump `<vp>-<lang>.json` per viewport/language
(CSS px: DOM bubble/HUD, bed, Bibi box, flower box + slots, molehill, path heads, goals, safe area, on-screen guide sizes,
automatic overlap / safe-area / text-clip flags).
Viewports (dpr 1, emulated insets `--sa-t/r/b/l`): `ip-p` 393×852 (47 top / 34 bottom), `ip-l` 852×393 (59 left + right,
21 bottom), `pad-p` 820×1180 and `pad-l` 1180×820 (24 top / 20 bottom). EN + VI.
Screens 01–21 per viewport × language (title, settings, chapter banner, ask, mid-trace colours/shapes/count/animals, bloom,
flower flying, Bibi's splash, round-end stars, pond, count flowers, animal hop, full flower box, butterfly, mole, Talk time,
pause, session done). Sweeps on `ip-p`, `ip-l`, `pad-l`: `a<age>-<i>-<topic>` = every chapter topic at ages 3–7 mid-trace
(step 2 of a round), and `m0..m3-<mood>-colors5` = the 4-path colour bed (age 5, pink included) in morning / noon / sunset / night.
No console errors in any run.

What is good: every touch target (bed, start drops, Bibi, flower box, molehill) is inside the safe area and clear of the
bubble and HUD on all 4 viewports (probe: 0 flags apart from those below); the sand bed stays light in every mood incl.
night, so all 7 answer colours and the water blue read; the rain streaks are faint over the bed and never hide a path;
settings, pause and banner fit in both languages; Bibi, the animals and the flowers look polished and consistent.

---

## P1 — fix before release

**P1-1 Vietnamese title overflows the screen (title screen, 3 of 4 viewports).**
`ip-p-vi-01-title`, `ip-l-vi-01-title`, `pad-p-vi-01-title`: line 2 "Dẫn Nước Tưới Vườn" is cut at the right edge
("…Tưới Vư"), and the whole logo is shifted right (not centred). On `ip-l-vi` the logo is 164 px tall (font 80.9 px), which
pushes the Play button to the bottom edge and "⭐ 0 · Tuổi 4" off-screen (probe: `text off screen`).
Cause: `style.css` L317–318 — `.logo span { white-space: nowrap }` + `html[lang="vi"] .logo { font-size: clamp(30px, 9.5vw, 96px) }`;
the 18-character line needs ≈ 10.5 em, i.e. > 100 vw at 9.5 vw. The VI rule also beats the landscape/short rules.
Fix: `html[lang="vi"] .logo { font-size: clamp(26px, 6.6vw, 84px) }` and for short landscape
`@media (orientation: landscape) and (max-height: 500px) { html[lang="vi"] .logo, .logo { font-size: min(6vw, 11vh) } }`
(EN one-line logo is fine at 852×393). Keep `max-width: 92vw` and add `overflow-wrap: normal` so the logo centres.

**P1-2 Colour beds: the goal buds form one tall stalk — the child cannot tell which flower ends which path.**
`ip-p-en-m0..m3-*-colors5`, `ip-l-en-m*`, `pad-l-en-m*` (4 paths, age 5) and, milder, `*-04-ask-colors`, `*-17-butterfly`
(3 paths, age 4). All buds stand at the same x (picture x ≈ 535) and each bud is as tall as the row pitch:
ip-p 4 rows: pitch 56 CSS px, goal size 50.5 px (picture 87 px vs row gap 80–100 px); 3 rows: pitch 72 px, size 63.6 px.
Each stem runs down into the next bud, so the column reads as ONE plant with 4 flowers; on `ip-p-en-06-bloom` the opened top
flower also pokes 7 px above the bed's inner edge onto the rim.
Fix (content.js / garden_art.js): goal size ≤ 0.62 × row pitch (4 rows → ≈ 58 picture px, 3 rows → ≈ 75), draw it with
`drawFlower` (short stem) instead of `drawBud`'s tall stem, give each bud its own little soil mound (darker sand ellipse) and
end the path dots 10 px before the mound, so each row is visibly "path → its own flower". Clamp the bud head so
`top ≥ bed.y + 6` when open (open overshoot included).

**P1-3 Two-digit numerals are illegible as choices (ages 6–7, every viewport; worst on iPhone).**
`ip-p-en-a7-1-add` (18 · 19 · 20 reads "1819 20"), `ip-p-en-a7-3-oddeven` (16 · 6 · 17 reads "1 6 6 1 7"),
`ip-p-en-a6-2-add` (10 · 9 · 7 reads "1 09 7"); same on `ip-l-en-a7-*` and `pad-l-en-a7-*`. With 3 columns (cx 105/300/495,
width ≤ 170) the gap between the two digits of one numeral (≈ 45 picture px) is as large as the gap to the next numeral
(≈ 25–40 px), and every numeral uses the same water-blue guide. Start drops + "1/2" badges of the second digit sit in the
gap and make it worse.
Fix: for a step that contains a 2-digit numeral, (a) set digit spacing inside a numeral to 0.12 × h and shrink h so the
inter-numeral gap is ≥ 60 picture px; (b) draw a faint rounded "plate" behind each choice (sand `#E2D1AE` at 0.55 alpha,
radius 24) so the digits group visually; (c) if 3 two-digit numerals still don't fit (age 7 add 18/19/20), use 2 choices on
iPhone portrait (W/H < 0.6) or a `rows` layout (one numeral per row, left → right).

## P2 — should fix

**P2-1 Start drop and guide dots small on iPhone.** Probe: start drop r = 20 × bed.s × view.s = **11.6 CSS px** on `ip-p`
(23 px across; ≈ 28 px drawn incl. glow), 12.3 px on `ip-l`; guide dots r = **4.0 px** (8 px). The hit radius is fine
(32.7 px) but a 3-year-old aims at what she sees. iPad is fine (r 24–26 px).
Fix (render.js → `drawGuide` opts): scale the start drop and dots by `k = max(1, 17 / (20 × bed.s × view.s))` on screen
(→ start r ≈ 17 CSS px, dots ≈ 6 px on iPhone); keep the dot spacing ≥ 2.6 × dot r (thin out dots when k > 1).

**P2-2 Count flowers can be green — they disappear among the green sprouts.** `ip-l-en-13-count-flowers` (5 green flowers +
7 green sprouts on the "5": hard to count). Also the numeral label "5" is drawn across the bed's top rim
(`ip-p-en-13-count-flowers`: label y 300–345 vs inner bed top 313; `ip-l-en-13`, `pad-p-en-13` the same) and overlaps the
first count flower.
Fix: exclude `green` from `s.flower` on count steps (or fade the sprouts to 0.35 alpha when the count starts), and clamp the
label centre to `y ≥ bed.y + 0.6 × labelSize` (or put it left of the numeral's top at x − 0.5 w).

**P2-3 Shapes crowd at 3–4 columns on iPhone; the start drop covers its own outline.**
`ip-p-en-10-trace-shapes`, `ip-p-en-18-mole`, `ip-p-en-a5-0-shapes`: the heart's / square's start drop (r 11.6 px + glow)
sits on the outline and hides 2–3 dots; the 4-shape bed (h 150 picture px → 87 CSS px per shape) reads as a row of dotted
blobs (diamond/triangle/heart hard to tell). Fix: start drop drawn OUTSIDE the outline (offset 0.8 r along the outward normal,
arrow chevron pointing onto the path); at 4 shapes on `W/H < 0.6` use 2×2 (rows of 2, cy 110/290, h 150) instead of 1×4.

**P2-4 Multi-stroke badges overlap each other and the start drop.** `ip-p-en-a6-1-initial` (letter T: badges "2" and "1"
on top of each other at (445, 380)), `ip-p-en-a7-0-initial` (D: "1" and "2" both touch the start drop), `ip-l-en-a7-1-add`.
Fix: when a later stroke starts within 30 picture px of an earlier start, move its badge 1.3 × badge r along its own stroke
direction; never draw a badge inside the start drop's radius (+4 px).

**P2-5 Animal goals reach over the bed rim.** `ip-p-en-14-trace-animals` / `-15` / `-16`: the mouse's tail and the bird's
/ rabbit's sticker border run onto the right and bottom wooden rim (art extends ≈ 10–14 CSS px past the inner bed at
x 370 / y 545); `ip-p-vi-14` the same. The probe's goal box (size × size) is inside — the art is wider than its box.
Fix: draw animals at 0.88 × size on 3-row beds, anchor x at 520 instead of 535, and keep the sticker inside `bed.w − 8`.

**P2-6 Talk time panel slides under the HUD on iPhone landscape.** `ip-l-en-19-talk`, `ip-l-vi-19-talk`: panel top ≈ 48 px,
HUD pills y 10–66 → the star/dots/pause pills sit on the panel's top border (≈ 18 px overlap; the pause button is still
tappable, but it looks broken). Fix: in `@media (max-height: 430px)` give `.talk-panel` `margin-top: calc(var(--sa-t) + 70px)`
or hide `#hud` while `#stage.talking`.

**P2-7 Vietnamese Talk-time text wraps badly on iPhone portrait.** `ip-p-vi-19-talk`: mic button "Bé chạm hoặc nói đáp án / nhé!"
(orphan "nhé!" on line 2) and the choice label "hình tam / giác". Fix: `.mic-btn span { font-size: clamp(14px, 4vw, 18px) }`
plus a shorter VI line ("Chạm hoặc nói nhé!"); choice labels `font-size: 14px; white-space: nowrap` at ≤ 430 px wide.

**P2-8 Butterfly covers a start drop in landscape.** `ip-l-en-17-butterfly`: the butterfly lane `flyY` crosses the bed's top
row and the butterfly sits on the orange start drop (296, 125). Taps still go to the path (head wins), but the child loses
the drop she must press. Fix: `flyY` = between the bubble bottom and the bed top in portrait (already OK), and in landscape
above the bed (`bed.y − 30`) or make the butterfly pass behind the guide layer when it is over the bed.

**P2-9 Session-done composition.** `ip-p-en-21-done`, `ip-p-vi-21-done`: Bibi (y 690–800) covers the centre of the bottom
gallery row; the 33-flower gallery is 3 rows of 11 with heads touching. `pad-l-en-21-done`, `ip-l-en-21-done`: the gallery
becomes 6–7 tall columns of stacked flowers ("totem poles") with "Our flowers" lying on top of one column and Bibi covering
the left column. Fix: lay the gallery out in a rectangle whose aspect follows the free area (cols = ceil(sqrt(n × w/h))),
cap at 4 rows, put Bibi beside (not in front of) the gallery, and the label above the rectangle with 12 px gap.
Title line breaks "48 / stars!": use `text-wrap: balance` on `#doneTitle`.

## P3 — polish

**P3-1 Empty flower box reads as two grey benches.** `ip-p-en-04/05` (portrait: 2 stacked strips 159×~20 px at y 738 / 777),
`pad-l-*` (4 strips). Before the first flower, nothing says "flower box". Fix: soil top `#7A5A3E` visible on every strip and a
tiny sprout in each empty slot (it becomes the flower). Second-row flowers in portrait overlap the first strip's base
(`ip-p-en-16-flower-box-full`, heads at y ≈ 742 over strip 1 bottom 752) — raise row spacing to flowerSize + 6 px.

**P3-2 Planted flowers are small on iPhone.** Probe flowerSize 34.9 CSS px but drawn ≈ 24 px tall; the box (159 px wide) has
room for 4 × 38 px. Fix: draw planted flowers at the full `border.size` (they look ≈ 0.7 × it now — check render's planted-flower scale).

**P3-3 Bubble tail points at the flower box, not Bibi (landscape).** `ip-l-*-05`, `pad-l-*-16`: the tail at x ≈ 125 / 55
points down onto the first planted flower (ip-l VI 3-line bubble bottom 89.5 px touches the slot-1 flower and the bed rim at
85 px by 4 px). Fix: hide the tail when Bibi is > 150 px below the bubble, or move the tail to the bubble's lower-right
corner aimed at Bibi's head; cap the bubble at 2 lines on `ip-l` (font auto-shrink is already there).

**P3-4 Title, landscape: Bibi's umbrella overlaps the tagline.** `ip-l-en-01-title` (umbrella x 175–245 over "Follow …" at
y 160–180), `pad-l-vi-01-title` (umbrella tip on the tagline's left end). Fix: on landscape move the title column right
(`padding-left: 18vw`) or drop Bibi 20 px.

**P3-5 Wasted band in iPhone portrait.** `ip-p-*`: 110 px empty between the bubble (bottom 194) and the bed (top 303), while
Bibi (105 px wide) and the flower box are squeezed at the bottom. Fix: move the bed up by 60 px and give the flower box +
Bibi the freed height (bigger Bibi, flowers ≥ 40 px).

**P3-6 Butterfly looks like a fly on iPhone.** `ip-p-en-17-butterfly`: ≈ 32 px wide, dark body dominates. Spec size 90 logical px would be
≈ 49 CSS px here, so it is drawn smaller than §5.3 says. Fix: draw at the spec size (≥ 50 CSS px on phones), lighter body `#7A6A9A`.

**P3-7 Small orphan wraps.** `pad-p-en-01-title` tagline "…watch the flowers / bloom!"; `ip-p-en-02-settings` "Answer by /
voice". Fix: `text-wrap: balance` on `.tagline`, `.toggle span`.

**P3-8 Yellow paths are the weakest colour on sand** (still readable thanks to the white rim): `ip-p-en-m2-sunset-colors5`,
`pad-l-en-m1-noon-colors5`. Fix: add a 1.5 px `#C99A12` outer stroke to yellow dots only.

**P3-9 The screenshot set is 14 MB (308 files).** Fine for QA, too big to commit; add `docs/reports/visual/` to `.gitignore`
or commit only `SWEEPS=0` (≈ 170 files, ≈ 7 MB).

---

## Summary — top issues
1. **P1-1** Vietnamese title runs off-screen on iPhone portrait/landscape and iPad portrait (font 9.5 vw + nowrap); on iPhone
   landscape it also pushes the star/age line off-screen.
2. **P1-2** Colour-bed buds stack into one column (goal size ≈ row pitch) — which flower belongs to which path is unclear,
   worst with 4 paths at age 5.
3. **P1-3** Two-digit numerals (ages 6–7: add, odd/even, 10) are unreadable as choices — digits of neighbouring numerals blend.
4. **P2-1** Start drop (23 px) and dots (8 px) are small on iPhone; **P2-2** green count flowers vanish among sprouts and the
   count label sits on the bed rim; **P2-3/4** shape start drops and stroke badges overlap the outlines.
5. Layout is otherwise solid: nothing touchable is under the bubble/HUD/notch on any viewport, night/rain keep every colour
   readable, settings/pause/banner fit in both languages.

## Lead follow-up (2026-12-11)
Fixed: P1-1 Vietnamese title size (portrait + short landscape), P1-2 bud height ≤ 0.62 × row spacing with a short stem,
P1-3 two-digit numbers (digit gap 0.05 + a soft plate behind each column choice), P2-1 guide minimum sizes now use the real
CSS scale (start drop r ≥ 13 CSS px, dots ≥ 4.6 — smaller than first proposed so the drop never hides its glyph),
P2-2 count flowers never green + the count label stays below the rim, P2-5 animals 0.88× on 3-row beds, P2-6 HUD hidden
during Talk time on landscape phones, P2-7 VI Talk labels nowrap + a shorter mic line, P2-9 session-done meadow laid out
as a grid beside Bibi. Open: P2-3 (start drop outside the shape outline, 2×2 shapes on narrow phones), P2-4 badge
overlaps, P2-8 butterfly over a start drop, P3 items.
