# Sora's Sky Nest — Performance report

Date: 2026-11-30 · Scope: `game/js/{render,assets,world,main,weather}.js` + the new SVG art · Report-only: the fixes are in
`docs/reports/perf.patch` (checked with `git apply --check` from the repo root; not applied).

## How this was measured

- `tests/perf/perf.js` (rewritten from the kitten-gem-factory harness): Playwright + headless Chromium, game served by
  `python3 -m http.server`, bot playing (`?bot=1&skill=0.8&autostart=1&seed=7`). It wraps `SSN.Game.frame` and records
  per real rAF frame the **interval** (what the child sees), the game's own **simulate+draw JS time**, and every **SVG
  rasterization that happens inside a frame, by sprite key** (rasters in idle callbacks are counted separately), plus
  background layers *built* inside a frame and `longtask` entries. Tests: `load`, `frames` (4 seasons × 8 viewports),
  `shield` (bubble up → spring → wobble → pop, ×4), `portrait`, `resize` (desktop + iPhone rotation), `profile` (CDP CPU
  profile, 4× throttle, shield up), `judder`, `memory` (90 s at `speed=8`, autorestart).
- `tests/perf/micro.js`: isolated costs (shield sprite per size vs. fixed, scale-change burst, bottom band, bench plate, HUD).
- Before/after: the same harness run against a scratch copy of `game/` (orig) and the patched copy (fix).

**Caveat.** Headless Chromium rasterizes canvas on a 2-core CPU; a real iPhone/iPad composites on the GPU. Absolute
milliseconds — especially unthrottled 1440p/4K and anything at 4× throttle — are pessimistic and **noisy** (± 2× run to
run, and adaptive quality changes the backing store mid-run). Trust the **structural counts** (in-frame rasters, layers
built in a frame, cache entries) and the micro-benchmarks; read the percentiles as direction, not as device numbers.

## Load

| | |
|---|---|
| Time to interactive title | **740 ms** (DCL 261 ms, first paint 172 ms, FCP 484 ms) |
| Bytes / requests | **704 KB / 54 requests**, of which **40 SVGs = 481 KB** |
| Largest | outside SVGs: autumn 79 KB, summer 72 KB, spring 71 KB, winter 64 KB; room wall 43 KB; **egg_hexagon 16 KB** (other eggs ~4 KB) |
| Deferred | summer/autumn/winter outside SVGs stream in behind the title (unchanged, good) |

Transfer is trivial (9–50 ms each). Raster cost of the art at the sizes drawn (new canvas each time = what a new
sprite-cache key costs; median of 5, 1× CPU):

| art | drawn at (logical) | 720p (px 1.33) | iPhone (px 3) |
|---|---|---|---|
| outside_spring / autumn | 960×540 | 26 / 27 ms | 78 / 107 ms |
| room_wall | 1200×540 | 39 ms | 110 ms |
| **shield** (new, 2 gradients, 7 shapes) | 104×104 | 0.8 ms | 2.0 ms (6 ms first) |
| shield | 124.8 (overshoot) | 1.0 ms | 2.6 ms |
| egg_hexagon / egg_star | 70×70 | 1.2 / 0.8 ms | 1.8 / 1.2 ms |
| dragon_0 / puffle_idle | 84×77 / 128×176 | 1.1 / 1.5 ms | 1.4 / 3.0 ms |

A single shield raster is cheap — **the problem is how often it happened** (below). The heavier new art is fine as a
one-time cost; egg_hexagon is 4× the bytes of its siblings but rasters within 50 % of them.

## Problems found

### 1. Shield bubble re-rasterized every frame while it animates + sprite-cache leak (HIGH)
`_shield` drew the sprite at `d = 104 · shieldScale · small`. `shieldScale` springs 0 → 1.16 → 1 on every shield-up and
falls linearly to 0 on a pop, and `small` toggles 1 ↔ 0.8 as Sora crosses the board edge — so **every animated frame was
a new sprite-cache key = a fresh SVG rasterization**, and every key stayed in the cache forever.

| shield test (4 up/pop cycles) | before | after |
|---|---|---|
| in-frame `shield` rasters, 1280×720 | **87** | **0** |
| in-frame `shield` rasters, 1280×720 4× / iPhone 4× | **81 / 57** | **1 / 2** |
| shield sprite-cache keys after test, 1280×720 | 1 → **88** | 3 → **3** |
| iPhone 844×390@3: cache keys | 1 → **47** (≈ 0.5 MB each at 375×375 px → ~20 MB) | 3 → 3 |
| shield-frame JS work p99 / max, 1280×720 4× | **222 / 312 ms** | **33 / 35 ms** |
| shield-frame JS work max, iPhone 4× | **263 ms** | **38 ms** |
| micro, per frame while springing (720p 4×) | 3.3 ms median (151 ms / 40 frames) | 0.2–0.7 ms |

The HUD shield/dragon icons are fixed sizes (46/40/30 px) — they rasterize once and are fine; the pulse is a transform.

**Fix:** draw one 104 px shield sprite and apply `shieldScale · small` through the transform (same as the flyer fix in
kitten-gem-factory). Pixel diff of a deterministic frame with the shield at 0.83 scale: **0 % of pixels differ by > 40,
0.02 % by > 10** — visually identical (side-by-side crop checked).

### 2. Every scale change re-rasterizes the whole frame's art at once (HIGH on phones)
`Assets.setScale()` **cleared** the sprite cache and `resize()` threw away all background layers. Scale changes happen
on rotation, window resize and — on a slow phone — **every adaptive-quality step**. The next frame then rasterized
~15–25 sprites (all eggs, Sora, Puffle, gears, particles, HUD icons) **plus three full-screen SVG layers**, synchronously.
In the 4-season runs this showed up as raster bursts in the *steady* windows (e.g. 1280×720 4×: 51 in-frame rasters,
season-2 work p99 173 ms; iPad 4×: work p99 355 ms).

| resize / rotation (in-frame) | before | after |
|---|---|---|
| sprite rasters per resize | **14–51** | **0** |
| full-screen layers built per resize | **3–6** | **0** |
| max frame JS work, desktop 1× | 41–122 ms | 5–15 ms |
| max frame JS work, desktop 4× | 213–411 ms | 35–100 ms |
| max frame JS work, iPhone rotate 4× | 203 / 384 ms | 74 / 64 ms |
| micro: scale-change burst (23 sprites) | 48–80 ms in one frame (4×) | spread over idle callbacks |

**Fix:** keep the previous scale's sprites and layers as **stand-ins** (drawn scaled — slightly soft for a moment) and
re-warm the new ones in idle time; stand-ins are dropped once the warm queues are empty (≥ 2 s, at most 20 s).
`renderer.prewarm()` now also warms the characters, Puffle, gears, the shield (104/46/40) and HUD icons, so they come
back after every scale change. A stand-in gem is never blitted 1:1 on a resting card (it takes the scaled path).
Remaining cost: rebuilding a big layer in idle is still one long task (~150–250 ms at 4×) — it no longer lands inside a
frame, but on a very slow device it can still delay the next frame once.

### 3. Things missing from the season prewarm (MEDIUM)
- The **bench plate** was warmed at the default board width, but the bench hugs the grid (`gridW + 44`), so the real
  plate was always built inside the first frame after the deal slide (micro: **11–19 ms** in-frame at 4×). Now warmed at
  the right width.
- The new **`bubble` particle** was not in the particle prewarm list (first shield block rasterized it in-frame). Added.
- Season transitions at 1280×720: transition long tasks **109 / 0 / 0 / 153 ms → 0 / 0 / 0 / 0 ms**; in-frame rasters
  2 → 0.

### 4. Cloud-floor band redrawn every frame on tall screens (LOW–MEDIUM)
`_bandBottom` built a gradient and ~60–100 ellipse paths every frame in portrait (iPhone portrait: 584 logical px of band).
Micro at 4×: **1.6 ms → 0.2–0.3 ms** per frame with a cached plate (one ~2 MB canvas on iPhone portrait, rebuilt only
on resize; screen shake moves the blit, not the key). Pixel diff in portrait: 0 % > 40, 0.2 % > 10 (rounding at the
band edge). `_bandTop` is the same pattern and could get the same treatment (not done).

### 5. Judder: springs and flips not interpolated (LOW, visible on 120 Hz iPads)
`world.js` steps at fixed 1/120 s with an accumulator; Sora, flyers and the deal slide are interpolated with
`w.alpha`, but **card flip/lift, `shieldScale`, `shieldWob` and Puffle's `squash`** were drawn raw. `perf.js --only
judder` drives a real World at 60/120 Hz with ±0.7 ms rAF jitter and measures the |second difference| of what is drawn
(px; smooth motion → small):

| at 120 Hz, p99 (px) | raw (before) | interpolated (after) |
|---|---|---|
| shield size (104 · scale) | 2.17 | 0.78 |
| card flip width | 27.8 (p95 16.1) | 21.5 (p95 10.0) |
| Puffle squash | 0.54 | 0.22 |
| shield wobble | 0.71 | 0.50 |
| (reference: Sora x, already interpolated) | 2.82 raw | 0.56 |

At a steady 60 Hz the difference is small (2 steps per frame); at 120 Hz (ProMotion) a jittery frame takes 0 or 2 steps
and raw values visibly stall/jump. **Fix:** `world.js` saves `prevFlip/prevLift`, `prevShieldScale/prevShieldWob` and
`puffle.prevSquash` at the start of each step; `render.js` reads them through the existing `ip()` helper. Wing-beat hover
(3 px) is left raw — 0.34 px p95, not worth it.

## Frame time with the bot playing (steady state, after the 1.6 s transition window; 4 seasons, ms)

| viewport (canvas) | before rAF p50 / p95 / p99 | after rAF p50 / p95 / p99 | before JS p99 (worst season) | after |
|---|---|---|---|---|
| 1280×720 1× | 16.7 / 16.7–33 / 17–67 | 16.7 / 16.7 / 16.8 | 15.2 | 11.0 |
| 1920×1080 1× (orig ran adapted to 1229×691, fix at full 1920×1080) | 16.7–33 / 17–100 / 67–267 | 16.7 / 33–83 / 83–183 | 87.9 | 27.1 |
| 2560×1440 1× | 17–33 / 67–117 / 183–517 | 17–33 / 50–67 / 67–83 | 290 | 24.8 |
| 3840×2160 1× | 67 / 150–217 / 217–250 | 33–83 / 50–133 / 67–217 | 179 | 62 |
| 1280×720 4× | 17–33 / 33–183 / 50–267 | 33 / 33–83 / 50–150 | 173 | 37.5 |
| 1920×1080 4× | 33–67 / 100–267 / 150–433 | 50–67 / 100–133 / 133–233 | 41.5 | 192 (one season, noise) |
| iPhone 844×390@3 4× | 33–50 / 83–333 / 200–383 | 33–67 / 83–117 / 117–267 | 321 | 46 |
| iPad 1180×820@2 4× | 67–83 / 100–233 / 250–450 | 50–67 / 100–117 / 133–183 | 355 | 41 |
| iPhone portrait 390×844@3 4× | 50–67 / 67–133 / 100–333 | 50–67 / 67–133 / 67–250 | 22.9 | 171 (one season, noise) |
| iPad portrait 820×1180@2 4× | 50–100 / 83–383 / 117–500 | 50–150 / 117–250 / 150–283 | 162 | 62 |

Read: at 720p the game holds 60 fps and the fix removes the remaining dropped frames; the big JS p99 spikes (170–355 ms)
on throttled phones/tablets were scale-change raster bursts and are gone in most runs. Remaining frame time at 4× is
the CPU compositor rasterizing a 1.3–1.7 MP canvas, which a phone GPU does not pay. Two "after" cells got worse in one
season each; both are single outliers on this noisy 2-core box (their other seasons are ≤ 30 ms).

### CPU profile (4×, shield up, 6 s)

`(program)` — native canvas raster/compositing — is 70–90 % of samples everywhere; no JS function is hot. Of the JS,
`drawImage` dropped sharply with the fix (the shield/sprite rasters were happening inside it):

| viewport | drawImage self time before → after | frames rendered in 6 s | JS work p99 |
|---|---|---|---|
| 1280×720 | 420 → 94 ms | 115 → 199 | 44.8 → 23.0 ms |
| 2560×1440 (canvas 1536×864) | 614 → 74 ms | 86 → 98 | 461 → 54 ms |
| 3840×2160 (canvas 1536×864) | 616 → 131 ms | 41 → 98 | 367 → 40 ms |
| iPhone 844×390@3 | 200 → 68 ms | 56 → 97 | 101 → 35 ms |

The backing-store cap (≈ 1920×1080 device px) and the interval-aware adaptive quality from kitten-gem-factory are
present and working (4K renders at ≤ 1536×864 here after adapting).

## Memory (90 s at speed 8, levels 0 → 43)

| | before | after |
|---|---|---|
| sprite cache | 61 → 70 entries, **shield keys 10 → 16 and growing with each shield** | 58 → 60 (flat), shield keys **3** |
| plate cache | 12 plates / 15.3 MB | 10 plates / 10.9 MB (no wrong-width bench plates) |
| background layers | 6 / 18.7 MB | 6 / 18.7 MB |
| JS heap | ~2.5 MB stable | ~2.5 MB stable |
| in-frame rasters (whole run) | 34 (16 of them shield) | 15 (start-up only) |

The bot at speed 8 rarely earns shields; a child who earns one every minute on an iPhone would have added ~0.5 MB per
animated frame size before the fix (≈ 20 MB after four shield cycles in the shield test).

## Regression checks (patched copy)

- `tests/unit/run.js`: **40 passed, 0 failed**. `tests/e2e/smoke.js`: **SMOKE PASSED**, zero console errors (bot reached
  level 30). `node --check` clean on all files.
- Deterministic frame pixel diff (same World, same renderer time) desktop / iPhone landscape / iPhone portrait:
  **0 % of pixels differ by > 40/255**; ≤ 0.2 % by > 10 (band-plate edge rounding).

## What the patch changes (`docs/reports/perf.patch`, 3 files)

- `render.js`: shield drawn from one fixed 104 px sprite scaled by the transform; prewarm adds characters/Puffle/gears/
  shield/HUD icons, the `bubble` particle and the bench at the real grid width; old-scale layers kept as stand-ins on
  resize (scaled tile path); `_bandBottom` cached as a plate; flip/lift, shield scale/wobble and Puffle squash
  interpolated with `w.alpha`; a stand-in gem never takes the 1:1 resting-card blit.
- `assets.js`: `setScale()` keeps the old sprites as stand-ins (`_stale`) until the idle warm-ups finish; `sprite()`
  returns a stand-in and queues the real raster; sprites remember their raster scale (`_sc`); custom-picture changes
  clear the stand-ins too.
- `world.js`: saves `prevFlip/prevLift`, `prevShieldScale/prevShieldWob`, `puffle.prevSquash` each step.

## Not done / follow-ups

- `_bandTop` (portrait, above the factory) is still drawn with paths every frame — same plate treatment would apply.
- Rebuilding a full-screen layer in idle is a single 150–250 ms task at 4×; splitting the outside/wall raster into
  tiles across several idle callbacks would remove the last resize/adapt hitch on slow phones.
- Not verified on a real iPhone/iPad (GPU canvas); the numbers above are worst-case CPU-raster numbers.

## Reproduce

```
node tests/perf/perf.js                       # all tests, writes tests/out/perf/perf.json
node tests/perf/perf.js --only shield,resize  # the two biggest findings
node tests/perf/perf.js --root <patched game dir> --only shield
node tests/perf/micro.js --throttle 4
```
