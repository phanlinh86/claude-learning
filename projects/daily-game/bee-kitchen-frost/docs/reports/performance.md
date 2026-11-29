# Bizzy's Frosty Kitchen — performance report (2026-11-29)

This game is a fork of `panda-volcano-melody`, which was already tuned (see that game's `docs/reports/performance.md`).
This pass looks at what changed today: the new SVG art (more detailed grounds, props and characters), the new particles
(steam, mist, three snow layers, glints, droplets), the shield bubble, and the bee drawn every frame with a 4-frame wing flap.

**Setup.** Headless Chromium (Playwright) on a 2-core Linux box. Other agents were using the same machine during part of
the run (load average 1 to 7), so every table says which run it comes from. The final frame tables were re-run when the load was ≈ 1.
Every frame ends with a 1-px `getImageData` on the game canvas, so the canvas raster cost is counted inside the measured
callback. For frame tables, the bot plays at speed 1 with `adaptive=0`, so quality stays fixed.

**Verdict.** Frame time is within budget unthrottled: p95 is 5 to 12 ms everywhere, against a budget of 16.7 ms. Two new
issues were found and fixed in **`docs/reports/perf.patch`** (3 hunks, `game/js/render.js` only):

1. **The shield bubble rasterizes its SVG inside the frame, every frame, and its cache entries keep piling up.**
2. **The next zone's ground layer is rasterized in one idle task of 20 to 160 ms**, and that task lands during the zone crossfade.

Apply the patch from the repo root:

```
git apply projects/daily-game/bee-kitchen-frost/docs/reports/perf.patch
```

With the patch applied to a scratch copy, `tests/e2e/smoke.js` passes and `tests/e2e/functional.js` passes 398/398.

## Headline

| | before | after (patch) |
|---|---|---|
| Steady play, unthrottled, p95 frame callback (16 configs) | 4.9 – 12.0 ms ✅ | unchanged (the steady draw path is the same) |
| Shield grow-in (1.3 s): SVG rasters inside frames | **17 – 35 (45 – 49 ms)**, max frame 194 – 255 ms | **0**, max frame 13 – 17 ms |
| Shield up, steady wobble (5 s): in-frame rasters | 8 (one per ±0.25 px size step) | 0 |
| Sprite cache after 2 min of bot play at ×8 | 125 canvases, 1.50 Mpx (**77 of them `shield`**), still growing | **50 canvases, 0.58 Mpx, flat from t = 20 s** |
| Longest single prewarm task at a zone change, 1920×1080 @2, CPU 4× | **113 ms** (`ground_icebox`) | **42 ms** (one of its 4 bands) |
| Same, CPU 1× | 50 ms | 13 ms |
| Zone change, unthrottled, max frame interval (busy machine, load ≈ 5) | 33 – 167 ms | **17 – 33 ms** |
| Zone change, unthrottled, max frame interval (quiet machine) | 17 – 33 ms | 17 ms |

## 1. Load and time to first frame (`measure.js --suite load`, cache disabled, local server)

There are 62 requests totalling **412 KB**, down from 497 KB in the panda game, because the new grounds are smaller SVGs (7 to 20 KB
against 37 to 48 KB). Everything is fetched by 477 ms. The largest files are `world.js` (49 KB), `render.js` (40 KB) and `style.css`
(26 KB), then the icebox and freezer grounds (20 and 17 KB). The fridge, freezer and icebox art loads behind the title (`restLoaded`),
and is all done 10 to 90 ms after the title appears.

| viewport | CPU | DOM loaded | title (first game frame) | all art | first 2 s of title: p95 / worst frame |
|---|---|---|---|---|---|
| 1280×720 @1 | 1× | 525 ms | **593 ms** | 604 ms | 13.9 / 72.6 ms |
| 1280×720 @1 | 4× | 1 070 ms | **1 621 ms** | 1 708 ms | 27.4 / 46.2 ms |
| 1024×768 @2 | 4× | 1 399 ms | **2 032 ms** | 2 125 ms | 82.7 / 143 ms |

The worst title frame is the first one. It must rasterize the counter ground before anything can be shown (`_groundNow` falls back
to a synchronous `_ground()` call). That cost is paid once, at load, before the child can do anything, so it is acceptable.
There is no obvious load win left. GitHub Pages gzips the SVGs and JS.

## 2. Frame time per zone (`measure.js --suite quick`)

### Unthrottled (budget: p95 ≤ 16.7 ms). Quiet machine, load ≈ 1.4

| viewport (backing store) | counter | fridge | freezer | icebox |
|---|---|---|---|---|
| 1280×720 @1 (1280×720) p50/p95/p99 | 3.7 / 5.5 / 7.4 | 3.8 / 5.0 / 6.5 | 3.6 / 4.9 / 5.5 | 4.1 / 5.7 / 6.3 |
| 1280×720 @2 (1920×1080) | 7.3 / 11.1 / 15.8 | 7.4 / 11.2 / 12.6 | 6.5 / 10.7 / 11.8 | 8.1 / 12.0 / 13.4 |
| 1920×1080 @1 (1920×1080) | 6.8 / 9.2 / 10.9 | 7.1 / 9.7 / 10.4 | 6.6 / 8.6 / 9.6 | 7.1 / 9.9 / 11.9 |
| 1920×1080 @2 (1920×1080, capped) | 7.0 / 10.1 / 11.6 | 7.2 / 10.2 / 12.6 | 5.5 / 7.8 / 8.5 | 7.3 / 9.8 / 13.5 |

Every configuration ran at 0 frames over 33 ms and an interval p95 of 16.7 ms, so it holds a solid 60 fps. An earlier run of the same
suite on a busy machine (load ≈ 6) showed p95 values up to 52 ms. The ablation showed that those were machine noise: switching off any
stage, even drawing only a clear, did not remove the tail.
That run is kept in `tests/perf/out/frames_cpu1.json` for reference.

### CPU 4× (a phone-like main thread). Load ≈ 2

| viewport | counter | fridge | freezer | icebox |
|---|---|---|---|---|
| 1280×720 @1 p50/p95/p99 | 13.7 / 26.5 / 31.5 | 16.5 / 24.3 / 26.3 | 14.3 / 20.0 / 22.6 | 17.1 / 22.6 / 25.6 |
| 1280×720 @2 | 17.3 / 34.8 / 47.4 | 26.4 / 43.6 / 47.7 | 16.1 / 31.4 / 36.3 | 22.3 / 37.0 / 46.5 |
| 1920×1080 @1 | 25.4 / 42.3 / 48.6 | 25.7 / 51.2 / 61.0 | 25.5 / 39.7 / 41.9 | 27.5 / 46.4 / 53.0 |
| 1920×1080 @2 | 29.9 / 41.8 / 45.9 | 27.8 / 38.1 / 47.2 | 31.0 / 46.9 / 55.0 | 29.3 / 47.3 / 63.9 |

At 4× CPU with a 1920×1080 backing store, the main thread is saturated (CDP TaskDuration ≈ 1 000 ms/s), and the game runs at about
30 fps. This is the same picture as the panda game *after* its patch (p50 ≈ 42 ms there, ≈ 25 to 31 ms here), so the new art did not
make steady play slower. On a weak device, adaptive quality steps the resolution down, as before.
The four zones cost about the same. Icebox (the most particles) is at most about 2 ms above the others at p50.

### Where the time goes (`profile.js`, 1920×1080 @1, 1×)
The baseline p50 is ≈ 7.8 ms, and a plain clear costs 1.5 ms. Removing any single stage (sea, ground, particles, HUD, juice, shadows or
sprites) changed p50 by ≈ 1 ms or less, so no single stage dominates. **0 in-frame sprite rasters** in steady play without the shield.

## 3. What is new today

### Particle counts per zone (`frost.js`, 20 s of bot play, sampled every 100 ms, cap 260)

| zone | mean | max | mean by sprite |
|---|---|---|---|
| counter | 22 | 43 | mote 13.5, steam 2.6, sparkle 2.7, smoke 1.9, spark 1.1 |
| fridge | 17 | 34 | mist 6.8, glint 3.0, sparkle 3.6, smoke 2.0, spark 1.4 |
| freezer | 33 | 48 | snowflake 25.6 (3 depth layers), sparkle 3.2, smoke 2.0 |
| icebox | 50 | 74 | snowflake 36.5, glint 5.0, sparkle 4.5, smoke 2.0 |

The weather uses at most 29 % of the cap. Every particle is a cached sprite blit at one of at most two raster sizes (`partBox`).
In steady play no particle sprite rasterizes inside a frame. The mist (96×48 sprite drawn up to 150 px wide, at α 0.14 to 0.26) is
the largest fill per particle, and the fridge is still the cheapest zone. **No action needed.**

### Bee with a 4-frame wing flap
The cycle is `walk1 → idle → walk2 → idle`, three distinct 72×72 rasters that the `chars` job prewarms. That gives **0 in-frame
rasters** and 6 cached Bizzy canvases in total. **No action needed.**

### SVG rasterization cost of the new ground art (`frost.js --only ground`, quiet machine, one full 960×540 layer, forced, median of 3)

| backing px | CPU | counter | fridge | freezer | icebox | sea tile |
|---|---|---|---|---|---|---|
| 1.333 (1280×720) | 1× | 5 ms | 12 ms | 6 ms | 11 – 16 ms | 0.7 ms |
| 2.0 (1920×1080) | 1× | 12 ms | 30 ms | 14 ms | 29 – 35 ms | 2 ms |
| 1.333 | 4× | 24 – 32 ms | 62 – 70 ms | 28 – 38 ms | 49 – 58 ms | 3.5 ms |
| 2.0 | 4× | 21 – 41 ms | 73 – 89 ms | 41 – 96 ms | **141 – 163 ms** | 6 – 15 ms |
| 1.8 (1180×820 @2, iPad-like) | 4× | 43 – 55 ms | 134 – 140 ms | 55 – 67 ms | 130 – 144 ms | 10 ms |

There are no filters or blurs in the art. Cost tracks the path count: fridge has 157 shapes and icebox 138, against 31 for the counter.
These rasters happen in idle prewarm jobs, never in a steady frame. The problem is that each one is **a single main-thread task**.
`setLevel()` queues the *next* zone's ground right at the zone change, and the idle callback has a 300 ms timeout. So on a busy or slow
device, that 30 to 160 ms task runs in the middle of the 1.2 s crossfade (see §4).

### Shield bubble
`_shield()` called `_draw('shield', …, sw, sh)` with `sw`/`sh = 92 × grow × (1 ± wobble)`. The size changes every frame: grow-in for
0.35 s, a decaying wobble for 1.2 s, then a ±2 % wobble forever. The sprite cache key is the size rounded to ¼ px, so most frames
asked for a **new key, which means a synchronous SVG raster inside the frame and one more canvas in the cache**:
- grow-in, 1.3 s: 17 to 35 in-frame rasters (45 to 49 ms in total), worst frame 194 to 255 ms (1280×720 @2, 1×)
- steady wobble, 5 s: 8 rasters, and the cache keeps gaining shield keys (28 → 45 in 10 s)
- a 2-minute bot run at ×8: **77 shield canvases** of the 125 in the cache. Each is ≈ 60 to 135 KB, so about 5 to 10 MB that is never
  freed and grows with every shield. That matters for the iOS canvas memory budget.

## 4. Hitches

### Zone change (`measure.js --suite hitch`, `gotoLevel` into each zone; `frost.js --only warm` times the idle jobs)

| | longest prewarm task 1280×720 @1, 4× | 1920×1080 @2, 4× | 1920×1080 @2, 1× |
|---|---|---|---|
| before | 87 ms (`ground_icebox`) | **113 ms** (`ground_icebox`) | 50 ms |
| after (4 bands) | 20 ms | **42 ms** | 13 ms |

Frame interval during the 1.8 s after a zone change, max over the 4 changes:

| run | 1280×720 @1, 1× | 1920×1080 @2, 1× | 1280×720 @1, 4× | 1920×1080 @2, 4× |
|---|---|---|---|---|
| before, busy machine (load ≈ 6) | 33 ms | **167 ms** (max callback 116 ms) | 117 ms | 217 ms |
| before, quiet machine (load ≈ 1.3) | 17 ms | 33 ms | 83 ms | 100 ms |
| after, busy machine (load ≈ 4) | **17 ms** | **17 ms** (max callback 19 ms) | — | — |
| after, quiet machine (load ≈ 1.3) | — | — | 50 ms | 83 ms |

- Unthrottled on a quiet machine, the zone change was already smooth. The long ground task fits in real idle time.
  It turns into a visible hitch when the main thread is busy, which is exactly the case on a phone. After the patch, the zone change has
  no frame over 33 ms at 1×, even on the busy machine.
- At 4× CPU, max intervals of 50 to 83 ms remain. Those frames are the crossfade itself. For 1.2 s two full-screen layers are blitted, one
  of them with alpha, on top of a steady frame that is already 25 to 31 ms at 4×. The panda report found the same and left it as an
  inherent design cost. In-frame rasters during 4 zone changes: 1 (0.5 ms) before, 1 after.

### Resize / rotation (`measure.js --suite hitch`, `work.js`)
The panda patch's stand-in sprites and stand-in grounds still work. After a resize, the next frame draws the old-scale canvases, with
0 in-frame sprite rasters and 1 in-frame layer (the 240 px sea tile, 0.6 ms). Unthrottled on the quiet machine, the max interval is
17 to 33 ms (one 83 ms outlier, 1920×1080 → portrait 648×1920, caused by the backing-store reallocation). At 4×, it is 50 to 183 ms. Those
are frames that are already slow at 4×, plus the canvas reallocation, and they are the same with and without the patch. The adaptive-quality
step causes 0 in-frame rasters.

## 5. The patch (`docs/reports/perf.patch`, `game/js/render.js`, 3 hunks)

- **H1 `prewarm()`.** For the default art, the ground job is now `_groundStrip(zone)`. A custom "meadow" photo keeps the old one-shot
  `_ground()` job, because it is composited from the default layer.
- **H2, new `_groundStrip(zone)`.** One idle job draws the ground SVG into the layer canvas one horizontal band at a time (4 bands: clip
  to the band, draw the whole SVG, then a 1-px readback to force the raster). It re-queues itself at the front of `_warmJobs` until all
  4 bands are done. Skia only rasterizes inside the clip, so the 4 bands together cost the same as one whole draw (`strips.js`: icebox,
  1×, px 2: 24.3 ms whole against 4 × ≈ 6 ms), but the longest single task is ¼ as long. The layer goes into `_bgCache` only when it is
  complete, so a frame never shows a half-drawn ground. If a frame needs the ground before it is complete, `_groundNow()` still falls
  back to the synchronous `_ground()`, as before. If the scale changes between bands (resize or quality step), the job starts over at the new scale.
- **H3 `_shield()`.** It always draws the one prewarmed 92×92 raster and applies the grow and wobble with `g.scale(sw / 92, sh / 92)`. This is
  the same fix the panda game needed for its pop-in notes. The bubble looks the same: it is a 92 px raster drawn at 37 to 94 px.

Verified on a scratch copy (`tests/perf/scratch/`): smoke passes, functional 398/398, 0 console errors, 0 in-frame rasters with the shield up,
and a sprite cache that stays flat at 50 canvases.

## 6. Not done / notes

- Safari/WebKit was not measured. Playwright WebKit is not installed, and `playwright install` was not allowed. On iOS the SVG
  rasterization is CPU work too, so the shield and band fixes should matter at least as much there.
- The crossfade blend cost at 4× CPU is a design choice, not a bug. A cheaper option would be to fade only the props and keep a hard
  ground cut, or to crossfade at half resolution.
- The first title frame rasterizes the counter ground synchronously, 30 to 140 ms at load. That is one-time and before any input.
- `Assets.trimZones()` is still never called. After the shield fix, nothing grows without bound, so it is left alone.

## 7. Harness (`tests/perf/`, outputs in `tests/perf/out/`, which is gitignored)

- `measure.js --suite load|frames|quick|hitch|cache|adaptive [--root <game dir>] [--throttle N]`: the full matrix. This run used
  `load`, `quick` at 1× and 4×, `hitch` at 1× and 4×, and `cache`, for both A (`game/`) and B (the scratch copy).
- `profile.js`: per-stage ablation and an in-frame raster count.
- `work.js --b <dir>`: counters that machine load cannot change (pattern px, blit px, in-frame rasters, layers held).
- **New `frost.js [--only particles|ground|inframe|warm]`**: particle counts per zone, ground SVG raster cost, in-frame rasters with the
  shield forced on (grow-in and steady) and in a 4:3 window, and the duration of each idle prewarm job around a zone change.
- **New `strips.js [--throttle N] [--px P]`**: whole-layer against 2- and 4-band rasterization of each ground SVG.
