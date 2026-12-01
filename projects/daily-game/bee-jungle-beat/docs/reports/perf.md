# Performance report: Zuzu's Treehouse Beat (2026-12-01)

Role: performance engineer, report-only. Game code was **not** edited in place. All fixes were prototyped and measured on a scratch copy and are delivered as **`docs/reports/perf.patch`**. Paths in the patch are relative to the repo root. `git apply --check` passes from `/home/claude/claude-learning` against HEAD `abcf2e5`. The patch touches `game/js/render.js`, `game/js/assets.js` and `game/js/weather.js`.

```
cd /home/claude/claude-learning
git apply projects/daily-game/bee-jungle-beat/docs/reports/perf.patch
```

## How it was measured
- Playwright with Chromium 158 (headless, `--allow-file-access-from-files`). The game ran from `file://` with `?mute=1&autostart=1&bot=1&skill=1&seed=3`.
- The script played floors 1→4 with `JB.debug.gotoLevel`, sampling 5 s of play on each floor after the count-in. It then resized to another size and back, and changed floor once more after the resize.
- **Scenarios**
  - `d720`: 1280×720 at DPR 1. Backing store 1280×720, px 1.33.
  - `d1080`: 1920×1080 at DPR 1. Backing store 1920×1080, px 2.
  - `phone`: 844×390 at DPR 3 with touch and CPU throttling ×4 (CDP `Emulation.setCPUThrottlingRate 4`). Backing store 2532×1170 (2.96 MP).
  - `phoneA`: the same as `phone` with `&adaptive=0`, so the pixel ratio stays fixed and before/after are comparable.
- **Metrics**
  - **work** is the main-thread time inside `Game.frame` (sim + draw), in ms, reported as p50/p95/p99/max.
  - **interval** is the rAF interval. Frames with an interval above 25 ms count as "long".
  - **in-frame rasters** are `JB.Assets._raster` calls made *inside* a frame. Idle-time warm-up does not count.
  - **grads** is the number of `createRadialGradient`/`createLinearGradient` calls.
- Each row is the mean of 2 runs. Harness and raw JSON are in the scratch dir, `…/scratchpad/perf/` (`bench.js`, `load.js`, `vis.js`, `judder.js`, `res/`).
- **Caveat:** headless Chromium composites in software. On the throttled phone the rAF interval is dominated by compositing a 3 MP canvas, even when the frame's JS work is only about 3 ms. The interval numbers are therefore noisy. Rasterization counts, gradient counts and hitch work times are the reliable signals. None of this was checked on a real iPhone or iPad.

## Top findings (before → after the patch)

### 1. Sprites were re-rasterized from SVG inside frames (P1)
`Assets.sprite(key, w, h)` caches by logical size rounded to ¼ px. Several sprites are requested at a size that **animates**, so most frames asked for a size not yet in the cache and rasterized a fresh SVG copy:
- `drawPads`: `spr('pad', PW*sc, PH*sc)` and `pad_glow`. Here `sc = 1 + 0.03·pulse` changes on every frame of every beat.
- `drawFly`: coins flying to the jar shrink from 1 to 0.45, which gave a new `coin`/`coin_sun` size on each frame.
- Weather particles: stars twinkle (0.4–1.2×), fireflies pulse (≤ 1.12×), sparkles and splashes grow, and every particle has its own random `size0`.
- After every floor change and resize, the new floor's sizes were rasterized on demand inside frames. Wing, Zuzu and Bongo sprites have constant sizes and were fine.

**Fix**
- Pads, glow and coins are rasterized at the **rest size** and scaled at draw time.
- Particles use a **size bucket**: the next 2^(1/8) step at or above the size, so the downscale is at most 9%. They are drawn at their exact size.
- `Renderer.warmSprites([floor, next])` warms this floor's and the next floor's sprites in idle time. That covers the static sprites plus the particle buckets from `JB.Weather.TODS` emitter ranges. It runs at a floor change and at a resize.

| | base | patched |
|---|---|---|
| total rasterizations per run (d720 / d1080) | 911 / 913 | 479 / 479 (all idle-time after boot) |
| in-frame rasters at a floor change 0→1 / 1→2 / 2→3 (d720) | 61 / 132 / 83 | 0 / 0.5 / 0 |
| in-frame rasters during a resize there / back (d720) | 162 / 158 | 0 / 0 |
| in-frame rasters, floor 1 sample, phone ×4 | 149 | 9 |
| sprite cache after 4 floors (d1080) | 444 entries, 9.1 MB | 200 entries, 2.1 MB |
| sprite cache after 4 floors (phoneA) | 459 entries, 10.8 MB | 200 entries, 2.5 MB |

Steady-state work per floor at d720, as p99 / max in ms:

| Floor | base | patched |
|---|---|---|
| 1 | 8.0 / 13.1 | 4.5 / 6.5 |
| 2 | 12.0 / 19.4 | 3.7 / 5.0 |
| 3 | 7.2 / 8.1 | 5.9 / 30.1 (one outlier) |
| 4 | 8.0 / 41.5 | 8.4 / 17.4 |

Long frames on floor 1 at d720 went from 10.5 to 0. At d1080 the floor-1 max went from 46.8 to 18.3 ms.

### 2. A resize lost the next floor's prewarm (P1)
`Renderer.resize()` clears `_bg`, but nothing re-queued `prewarm(next)`. The **first floor change after any resize** therefore built the full-screen background synchronously inside a frame. This happens after a rotation, a Safari toolbar change or an adaptive-quality step.

**Fix:** after a real change, `resize()` re-queues `prewarm(cur+1)` and `warmSprites`. It also skips the backing-store reallocation and the `_bg.clear()` entirely when the size, px and insets are unchanged. iOS fires resize and visualViewport events that don't change the layout.

Worst frame work at the floor change after a resize:

| Scenario | base | patched |
|---|---|---|
| d720 | 27.4 ms | 8.6 ms |
| d1080 | 48.3 ms | 9.8 ms |
| phoneA ×4 | **291 ms** | **31 ms** |
| phone ×4 (adaptive on) | 93 ms | 17 ms |

In-frame background builds per run went from 4 to 3 on desktop and from 9 to 6–7 on phone. The ones left are the first frame and the resize frames, which must be built then (see open item A).

### 3. A new radial gradient was created per coin per frame for the glow (P2)
`drawCoin` called `createRadialGradient` for every coin on every frame whenever `ambient.glow > 0`. That is Rain Deck (glow 0.05) and Moon Lookout (glow 1). The count was **372 / 948 gradients per 5 s** on floors 3 and 4 at d720, and 352 / 918 at d1080.

**Fix:** the same gradient is baked once per radius and px into a small canvas (`_glowSprite`, at most 8 entries) and drawn with `globalAlpha × glow`. It now makes **0 gradients per frame**.

### 4. Weather particles were not interpolated (P2, smoothness)
`JB.Weather` runs fixed 1/60 s steps, and the renderer drew particles at the last step's position. On a 120 Hz iPad or iPhone, particles therefore moved every other frame. At 60 Hz with rAF jitter, some frames ran 0 steps and froze. This broke the rule to interpolate between fixed sim steps. Coins and Zuzu were already interpolated.

**Fix:** `Weather._step` stores `_px/_py` (and `resize` resets them). `drawParticles` draws `lerp(prev, cur, _acc/stepH)` and skips the blend on teleports over 48 px. The simulation is unchanged, and the unit test "deterministic for any dt partition" still passes.

Per-frame movement of a front raindrop on Rain Deck, as mean / sd / min / max in px:

| Frame timing | base | patched |
|---|---|---|
| 120 Hz | 4.45 / **4.59** / **0** / 9.9 (alternating 0 and 9.9) | 4.55 / **0.32** / 3.4 / 5.0 |
| 60 Hz ±2 ms jitter | 10.6 / 1.84 / **0** (frozen frames) / 11.3 | 10.8 / 0.92 / 9.2 / 12.5 |

### 5. The load waterfall blocked on every floor's art (P2)
In `Assets.loadAll`, the "stream the upper floors later" filter still used the fork's names (`/^(ferns|nests|sky)_/`), so it matched nothing. All 48 SVGs, about 360 KB, blocked the first frame. That includes the 9 SVGs for floors 2–4, about 169 KB.

**Fix:** the filter now uses `/^(vines|rain|moon)_/`. `background(b)` now also refuses to bake floors 2–4 until `restDone`. Before, it only checked the wallpaper, so the patched code could otherwise have cached a floor with its window or deck missing.

Median of 4–5 runs, 1280×720:

| | base | patched |
|---|---|---|
| CPU ×4: `loadAll` | 699 ms | 395 ms |
| CPU ×4: first frame | 1236 ms | 868 ms |
| CPU ×1 | about 284 ms | about 284 ms (file:// loads are instant here; a real network should gain more) |

### 6. Idle warm-up starved on a busy phone (P3, found while fixing #1)
`Assets._pump` processed one sprite per `requestIdleCallback` whenever it hit the 250 ms timeout, which is common on a busy phone. A floor's warm list therefore took tens of seconds, and its sprites fell back to in-frame rasterization.

**Fix:** each callback now spends up to about 4 ms, or keeps going while `timeRemaining() > 6`.

On a scale change, the old-scale sprite cache is kept as a stand-in until the new sprites are warmed. The stand-in has the right logical size at the old resolution, for a frame or two. This is why a resize no longer rasterizes about 160 sprites in one frame. Custom-picture changes clear the stand-in.

## Visual check: unchanged
I ran a deterministic A/B: rAF stubbed, `Math.random` seeded, the same frame sequence for both builds, and 7 frames across all 4 floors at 1280×720 and at 2532×1170. For the comparison the one-step interpolation lag was neutralised.

| Measure | Result |
|---|---|
| Mean per-pixel difference | 0.07–0.14 out of 255 |
| Pixels differing by more than 8 levels | ≤ 0.49% |
| Pixels differing by more than 32 levels | ≤ 0.004% |

The differences come from bilinear resampling of the bucketed and rest-size sprites at sub-pixel edges. Side-by-side screenshots look identical, including the Moon Lookout coin glow. They are in `res/vis-{base,fix}-*.png` in the scratch dir.

## Tests on the patched copy

| Suite | Result |
|---|---|
| Unit | 28/28. One run under heavy parallel benchmark load hit the "10 min sim < 2 s" budget (1917 ms) and failed. It passes when the machine is idle. |
| Smoke | OK, no console errors |
| Functional | 336 passed, 7 failed, **identical to unpatched**. The failures are pre-existing or come from my environment: 390×844 over-panel overflow 370>368; iPad rotated Moon apex y 52 under the HUD band (76); the game-over Enter/Space on the focused Menu / Score Card button; and the wrapper section, which needs `tools/build.sh`, missing in the scratch mirror. |
| Mobile | Crashes after 20/20 passes with `TypeError … reading '0'`. It does the **same on unpatched code**. This is pre-existing, for the test owner. |

## Open items (not in the patch: they change visuals or need a team decision)

**A. The resize/rotation hitch is still dominated by rebuilding the background.**
- The rule "full-screen layers pixel-exact" requires the current floor to be rebuilt at the new size in the frame after a resize.
- The worst frame is still about 26–29 ms at d720, about 51–93 ms at d1080, and **about 310–370 ms on the ×4 phone** (before: 410 ms).
- Most of it is the deferred rasterization of the freshly baked canvas, which lands on the first `drawImage`: 150–215 ms on the ×4 phone.
- Cost breakdown on the ×4 phone, with flushes:

| Part | Cost |
|---|---|
| Wallpaper (solid fill, then pattern fill) | about 90 ms |
| Window SVG with `shadowBlur` | 23–127 ms |
| Vignette radial gradient | 28–58 ms |
| Vines | 13–70 ms |
| Deck, props, branch | 10–20 ms each |

- Ideas:
  - Skip the solid `fillRect(info.wall)` under the opaque wallpaper pattern.
  - Bake the window with its shadow once per floor and size.
  - Draw the vignette at low resolution and upscale it. It is a smooth gradient, so it is visually the same, but it touches the pixel-exact rule.

**B. Adaptive quality ratchets down early and never comes back.**
- On the ×4 phone it stepped px 2.17 → 1.62 → 1.22 → 1.0 within the first 12 s (7 resizes per run).
- The first step triggers during the boot warm-up.
- Each step is a full resize hitch, and it never steps back up.
- Suggestion:
  - Ignore about 3 s after start, a resize or a floor change.
  - Judge on frame work, not only the rAF interval.
  - Add a step-up after a long stretch of headroom.
- Tune this on a real device. Headless software compositing exaggerates it.

**C. The touch backing-store cap is 3.2 MP, but the rule says about 1920×1080 (2.07 MP).**
- An iPhone at 844×390 @3x gets 2532×1170 = 2.96 MP, 43% more pixels to fill and composite every frame. The 1.82 px cap is about 2.09 MP.
- Headless numbers at `maxpx=1.82` were not decisive, because compositor noise dominates.
- This is a sharpness versus fill-rate trade-off. Either align the cap with the rule or document the exception.

**D. Small per-frame allocations remain.**
- `w.notePos` returns a new object per coin per frame.
- `fx`, `fly` and `texts` use `.filter` every frame.
- `Weather._updateAmbient` allocates arrays, an `rgba()` string and a `shafts` array on every 1/60 s step. `ambient.shafts` is never read by the renderer.
- No GC pauses were attributable to these in the traces. Low priority.

**E. The sprite cache has no size cap.** Bucketing now bounds it at about 200 entries (2–2.5 MB). An LRU cap of about 300 entries would make that bound explicit.
