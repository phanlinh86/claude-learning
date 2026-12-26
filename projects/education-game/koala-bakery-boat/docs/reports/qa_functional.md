# Functional QA — Bubu's Teacup Boat (2026-12-26)

Suite: `node tests/e2e/functional.js` (Playwright Chromium, `isMobile + hasTouch`, real CDP touch sequences on the canvas).
Devices: iPhone 393×852@3 portrait / 852×393 landscape, iPad 820×1180 / 1180×820 @2. 22 per-device tests + 6 bot sessions
(ages 3 / 4 / 6 × EN / VI, speed 8). Machine was heavily loaded (load avg 6–10) during the run.

## Test-side changes (re-theme only, no game code touched)
- `tests/e2e/functional.js`: header / names; bot runs now ages 3/4/6 × EN/VI (was 3–7, did not fit the 1500 s budget);
  `space_words` → **`theme_words`**: the forbidden list is now the *moon-rover* era (rover, moon, dome, rocket, crater, planet,
  gem, robot, fox, Rin, spring/summer/autumn/winter, snowflake; VI mái vòm, mặt trăng, vũ trụ, tên lửa, rô-bốt, hành tinh, cáo,
  mùa xuân/hè/thu/đông, bông tuyết) — bakery words are the new theme; collects EN + VI + manifest before failing.
  `parcels`: treats `cupcake/macaron/donut/jelly/lollipop`, round 0 of colours = cupcake. `surprises`: sparrow hop loop per
  MECHANICS (≤ 14 px up, 12 px forward, tilt 0.18) + hamster tap. **New `bubble_pop`**: level 3 = rainbow mood, spawn milk bubbles,
  REAL tap → `snowTap {pop: true}` (payload captured at `world._emit`, since `KB.debug.events` keeps only type/id), bubble state
  `twinkle`, no boat/house event; up to 3 re-aimed taps (rising target under load). Bot sessions: the old-theme word check is
  reported after all other checks so it does not hide them.
- `tests/e2e/screens.js`: `SEASON` → `['sunny','breezy','rain','rainbow']`, header text.

## Results per viewport (full run, 1333 s)
| test | iPhone P | iPhone L | iPad P | iPad L |
|---|---|---|---|---|
| boot_title, language, parent_gate (tap ✗ / 1 s ✗ / 2.3 s ✓), settings_persist (URL flags not saved), volume_chain (KB.debug.audio gains, 0.8 restored) | PASS | PASS | PASS | PASS |
| drag_right, wrong_house (reverse to fork), drag_offroad (0.00 px off canal), tap_cart_honk (tap ≠ drive), tap_house_autodrive | PASS | PASS | PASS | PASS |
| count_chapter (strawberries 1..n + run line), talk_time (tap → +1★), pause_resume, visibility_pause, rotate_mid_drag (drag cancels, houses + boat on screen, new drag ok), second_finger, hud_bubble_taps | PASS | PASS | PASS | PASS |
| parcels, antenna (straw-mast flag spring), surprises (sparrow + hamster) | PASS | PASS | PASS | PASS |
| bubble_pop (rainbow, snowTap) | FAIL* | PASS | PASS | PASS |
| theme_words | **FAIL** | **FAIL** | **FAIL** | **FAIL** |
| zero console / page errors / HTTP ≥ 400 | PASS (all 94) | | | |

\* One miss under heavy CPU load (bubble moved between aim and tap); 3 isolated re-runs pass on the 1st tap; the test now
re-aims up to 3 times (see P3-1).

Per-device: 83/88 pass (4 × theme_words, 1 × bubble_pop flake). Bot sessions: 0/6 pass — **only** because of P2-1; every other
check passes:

| bot | device | topics | rounds | right / wrong | talks | surprises | lines |
|---|---|---|---|---|---|---|---|
| age 3 EN | iPhone P | colors/shapes/size/animals | 16 | 24 / 7 | 4/3 | 4 | 94 |
| age 3 VI | iPhone L | colors/shapes/size/animals | 16 | 24 / 8 | 4/3 | 4 | 95 (0 w/o diacritics) |
| age 4 EN | iPad P | colors/shapes/count/animals | 16 | 26 / 10 | 4/4 | 4 | 119 |
| age 4 VI | iPad L | colors/shapes/count/animals | 16 | 28 / 6 | 4/4 | 4 | 130 (6 "Hai!" — correct VI) |
| age 6 EN | iPhone P | lower/initial/add/count | 15 | 30 / 11 | 4/3 | 4 | 169 |
| age 6 VI | iPhone L | lower/initial/add/count | 16 | 29 / 4 | 4/4 | 4 | 160 |
No voice leaks, no wrong-language lines, storage keys all `kb:`, URL flags never saved, assets 81/81.

## Failures with repro
1. **theme_words / all bot sessions** — `ONLY=iphone-portrait TESTS=theme_words node tests/e2e/functional.js` →
   `{"en":{"title":["Bubu Rover"],…},"vi":{…},"manifest":["\"short_name\": \"Bubu Rover\","]}`. Open `game/index.html`, read
   `<meta name="apple-mobile-web-app-title">`, or Add to Home Screen on iOS: the icon label reads "Bubu Rover".
2. **bubble_pop (flake)** — under load only; `snowScreen()` point → `touchscreen.tap` → no `snowTap`. Not reproducible idle.

## Bugs
| # | sev | what | suspect |
|---|---|---|---|
| P2-1 | P2 | Home-screen app name is the old game's "Bubu Rover" (iOS icon label, PWA short name) | `game/index.html:9`, `game/manifest.webmanifest:3` → e.g. "Bubu Boat" / "Teacup Boat" |
| P3-1 | P3 | Milk-bubble tap target is only the drawn radius: r 36·(0.85–1.1) logical × view.s 0.55 on iPhone portrait ≈ 17–22 CSS px radius (33–43 pt across, below the 44 pt minimum), and it rises ≈ 110 logical px/s on a tall portrait canvas → easy to miss for a 3-year-old | `game/js/world.js:934-940` (`snowHit` returns `r: f.r`; hit test uses it), `world.js:93` (`snowR`, `snowFall`) — pad the hit radius (e.g. max(f.r + 14, 44/view.s/2)) |
| P3-2 | P3 | Leftover space-navy status-bar / splash colour `#1F2550` (old moon theme) instead of the warm bakery palette | `game/index.html:11`, `game/manifest.webmanifest:9-10` |

No P1. Core loop (real-touch drag, wrong house, miss, counting, Talk time, pause / visibility / rotation, surprises incl. bubble
pop) works on all four viewports with zero console errors.
