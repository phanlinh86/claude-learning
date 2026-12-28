# Bonbon's Candy Chime Tower — Mechanics

Code: `game/js/world.js` (`BCC.World`, `BCC.World.CONFIG`), `game/js/weather.js` (`BCC.Weather`), `game/js/bot.js` (`BCC.Bot`), `game/js/rng.js`.
Contract: `docs/DESIGN.md` §1, §3, §6. Tests and sims: §8.

Units are logical px (y **down**) and seconds. Every length, speed and acceleration in CONFIG is given for `layout.unit = 100` (a 960×540 view) and multiplied by `u = unit/100` at use, so an iPhone plays exactly like a desktop. The world runs in fixed 1/120 s steps: same seed + same `drop()` times → the same game at any frame rate.

Internal names (DESIGN §3): `saucer` = Bonbon's gondola, `crate` = candy block, `apple` = musical note, `pie` = Encore (+1 heart), `ghost` = Trill the songbird, `lantern` = jingle bell, zones = seasons `spring`/`summer`/`autumn`/`winter`, `planet` = the current season's parameters.

The stacking physics (swing, fall, landing, pivot, topple, sway, camera, goal show) is the proven kitten-apple-castle / panda-rooftop-stack model, unchanged. **Removed:** the scaffold's magnet power-up (no `magnetList`, `magnet`, `giveMagnet`, magnetic crates, `applePull`, `CONFIG.magnet`, `magnetApplePoints`, `lights.magnet`, `mrng`) and the old day-to-night light (`world.light ≡ 1`).

## 1. Rules (what the player sees)
- Bonbon's gondola slides left and right on the candy-cane rail (`x = cx + swingA·sin φ`, `φ += swingW·dt`): fastest in the middle, easing at the ends like a pendulum. The block hangs from her hook on a spring (ω 18 rad/s, ζ 0.6).
- One tap releases the block. It falls with the season's gravity and keeps `inherit × gondola.vx` sideways (×difficulty).
- `dx` = block x − (top x + sway at the top): `|dx| ≤ perfectTol·w` → **Perfect** (snaps to centre, combo +1, a jingle bell is hung, the tower barely sways); `|dx| ≤ w_top/2` → **Edge** (stays, combo resets, sway kick, the hook's assist slides it part-way back); otherwise **miss** (pivots on the corner and tumbles off).
- **Centre of mass:** after each block that stays, every joint from the plinth up is checked; the lowest joint whose upper COM is past its support's edge topples everything above it (one heart).
- Miss or topple = −1 heart (one per drop). 0 hearts → the tumble finishes → game over.
- **Melody:** every block that stays rings the next note of the season's song: the `land` event carries `note` = `world.songIdx` (0, 1, 2 … = blocks that stayed in this level before it), `songIdx` +1 per stay, reset to 0 at every level start. A miss (air miss or corner pivot) never advances it (its `land` event, from a pivot, has `stay: false, note: −1`). A block that stays and then topples has already rung its note: the index is not rolled back. Audio maps `k` onto the 16-note melody (`k % 16`).
- **Notes:** each new block may bring 1–2 floating notes (≤ 3 alive) in the gap between the hanging block and the tower top. A falling block catches any it touches: **+5** (event `apple`).
- **Encore:** every 10 notes → +1 heart up to max (event `pie`, `gained`). The remainder carries over (`pieApples`).
- **Golden note** (the twist, §2): +25 and 5 notes toward the Encore.
- **Score:** stay +10; Perfect +10 × min(combo, 5); note +5; golden note +25; goal 100 × (zone + 1) × (loop + 1).
- **Goal** (10/12/13/15 blocks, +1 per loop) → lollipop flag + Trill's show (3.0 s) → travel (1.2 s) → next season, +1 heart. After winter: spring again, swing +12 %/loop (cap ×1.6), g +6 %, perfect zone −6 % (floor ×0.8).

## 2. The golden note
### State
`world.goldList[]` holds `{id, x, y, prevX, prevY, ax, ay, sy, r, t, ph, th, rot, prevRot, life, state, fade, st, y0, onPath}`; at most one is `float`.
States: `'float'` (catchable) → `'caught'` (0.35 s: zips up, `fade` 1 → 0) or `'leaving'` (0.8 s: floats up, `fade` 1 → 0) → `'gone'` (removed from the list the same step). `fade` is 1 while floating. The renderer lerps `prevX/prevY → x/y` with `world.alpha`, and `prevRot → rot`.

### Spawning (own RNG stream `world.grng = rng.fork('gold')`)
- A counter `_goldN` counts **placed blocks while no golden note is floating**. When it reaches `_goldNext` = round(randInt(6, 8) × `difficulty.goldEvery`), ≥ 3 (Easy ×0.7 → 4–6, Normal 6–8, Hard ×1.15 → 7–9), the next new block brings one, but never while the first 2 blocks of a level are being placed (`placed ≥ noFirst`). Both reset at every level start (a new `_goldNext` is drawn), so the first one of a season comes with the 7th–9th block on Normal (5th–7th on Easy).
- Anchor `ax` (x) and `sy` (its height in screen space, inside the note band `[band.top + ½Ay, band.bot]`):
  - 65 % **on the drop path**: `ax = top x ± 0.5 block` → a good drop usually catches it;
  - 35 % **beside it**: `ax = top x ± [0.9 block, 0.8·swingA]`, so only the inner turn of the loop comes within reach of a near-centre drop: it takes timing. (Tuning: with the spec's "anywhere on the swing", an adult who ignored it still caught 86 %; see §7.)
  - `ax` is clamped so the whole figure-8 stays inside the swing (`cx ± (swingA − Ax)`); 10 tries to keep `minGap` (0.65 unit) from every floating note, measured to the figure-8's horizontal path (notes spawned later avoid that path too). If no spot is found, it tries again with the next block.
- Event `goldSpawn {gold, x, y}`. `stats.goldSpawns++`. Notes use the main stream, so spawning a golden note never shifts the block/note sequence (when one floats, notes may need more placement tries — still deterministic per seed).

### Motion: a lazy figure-8 that banks
```
θ   = ph + ω·t                    ω = 2π / 3.4 s × difficulty.goldSpeed   (Easy 0.7 → a 4.9 s loop)
x   = ax + Ax·sin θ               Ax = 0.45 unit
y   = ay + Ay·sin 2θ              Ay = 0.18 unit   (Lissajous 1:2 = "∞": it dips twice per loop)
rot = 0.18·cos θ                  ∝ vx: it leans into the direction it flies, level at the turn-arounds
ay ← ay + (camTarget + sy − ay)·(1 − e^(−3h))   the anchor follows the tower up like the notes
```
- Peak speed Ax·ω ≈ 83 px/s at unit 100 (58 on Easy): a child can follow it with the eyes. A block falls in ≈ 0.4–0.55 s, during which the note moves ≈ ±0.4 unit, so the tap must match the loop as well as the tower.
- It never sinks into the tower top: if `y > topY − r` the anchor is pushed up (it rides on the block).

### Catching
- A falling block whose rectangle overlaps the circle `r = 0.26 unit` (the glyph body; the drawing is 0.55 unit) catches it, tested every physics step during the fall. Reach from the block centre = w/2 + r (0.81 unit on Normal, 1.06 unit on Easy's wide blocks).
- Effects in this order: `state 'caught'`, `golds++`, `stats.golds++`, `apples += 5`, `score += 25`, event **`gold {gold, x, y, points: 25, notes: 5, total}`**, then `pieApples += 5` → zero or one `pie` event (at most one with +5 and pieEvery 10). So `gold` always comes before its `pie`, and both come before the block's `land`.
- Caught animation: it zips up `0.55 unit` with an ease-out cubic (fast at once, then stops) over 0.35 s while spinning a little faster (+6 rad/s) and `fade` 1 → 0. The renderer bursts `weather.burst('gold', x, y)` at the event.
- `predictLanding()` replays the note's figure-8 during the predicted fall and returns `gold: true` when the drop would catch it (and `notes: n` for floating notes), so the drop guide can glow gold and the bot can aim.

### Leaving
- Each new block ages it by one (`life`); when `life` reaches 2 (it was there for 2 drops) — or at the goal — it starts leaving: event **`goldGone {gold, x, y}`** at the start, `state 'leaving'`, `stats.goldGone++`. No penalty.
- Leaving: it keeps its figure-8 sway and floats up `1 unit` with a smoothstep (C¹ from rest: no jerk) over 0.8 s while `fade` 1 → 0; then `gone` and removed.
- `world.spawnGold()` (debug/test, `BCC.debug.spawnGold()`): spawns one now over the drop path (returns it, or `null` if one is already floating); the cadence restarts from it.

## 3. Physics model (kept from the scaffold)
- **Fall:** `vx0 = inherit·gondola.vx`, exact for constant g (`y += vy·h + ½gh²`), exact exponential drag on vx; tiny cosmetic spin `vx·0.0006`.
- **Squash** `clamp(vy/900u, 0.15, 0.65)`, decays 7/s. Perfect snap / assist slide 28/s (95 % in 0.11 s).
- **Pivot:** rigid body about the corner, `α = g·Σm·x_arm/Σm(k² + r²)`, ω₀ = 0.55·v·arm/(k² + r²), released at 0.6 rad with Ω×r + 60u px/s push. **Tumble:** ballistic + spin, plinth/ground contacts with one soft bounce (e 0.3), rest, fade.
- **Sway:** `sway'' = −ω²sway − 2ζω sway'`, ω 3.4, ζ 0.34, kick 1.3·dx (×0.25 perfect) + 0.06·vx, ×min(1, n/4) × difficulty, clamp ±0.32 unit; shape `((groundY − y)/H)^1.5`. Jingle bells are damped pendulums (ω 5.8, ζ 0.12) driven by the hook's sideways acceleration.
- **Camera:** critically damped (ω 5) to `min(0, topY − blockH − topLine)`, guard keeps the top at/below topLine. **Travel** (after the goal) now glides with a C¹ smoothstep straight onto the fresh tower's target `min(0, base.top − blockH − topLine)` (it used to glide to 0 and then spring: at 960×540 the empty plinth sat above topLine for one step and the guard jumped 22 px).
- **Notes:** anchored where the camera is heading (`baseY` follows at 3/s), bob `0.06 unit·sin(φ + 2.6t)`, rock `0.14·cos(φ + 2.6t)` (a quarter period ahead: hanging from a string).
- **Light:** `light = 1`; `dayT = zone + eased progress`; `lightTint = zone key`. `lights()` = halo list `[{x, y, r, a, kind}]`, kinds `bonbon` (was `tofu`), `held`, `falling`, `lantern`, `apple`, `gold` (a × fade), `flag`, `ghost`.

## 4. CONFIG (world.js)
### Changed / new keys
| Key | Value | Why |
|---|---|---|
| applePoints | 5 | a note |
| pieEvery | 10 | an Encore every 10 notes (DESIGN §6.1) |
| gold.every / minEvery / noFirst | [6, 8] / 3 / 2 | ≈ 1.2–1.4 golden notes per level on Normal, ≈ 1.9 on Easy |
| gold.points / notes | 25 / 5 | "worth 5 notes" |
| gold.r | 0.26 unit | the glyph body of the 0.55-unit drawing |
| gold.life | 2 new blocks | REQUIREMENT |
| gold.onPath / pathW / offMin | 0.65 / 0.5 block / 0.9 block | most are an easy grab; the rest need timing (§7) |
| gold.Ax / Ay / period / bank | 0.45 / 0.18 unit / 3.4 s / 0.18 rad | DESIGN figure-8 |
| gold.follow | 3 /s | anchor follows the tower like the notes |
| gold.caughtTime / caughtUp | 0.35 s / 0.55 unit | the "zip and burst" |
| gold.leaveTime / leaveUp | 0.8 s / 1.0 unit | DESIGN |
| lights.* | bonbon 2.0/1, held 1.1/0.6, falling 0.9/0.45, lantern 1.5/0.9, apple 0.55/0.5, gold 0.8/0.7, flag 1.2/1, ghost 1.1/0.55 | halo radii (unit) / strength, renderer only |
| difficulty.*.goldEvery | easy 0.7, normal 1.0, hard 1.15 | DESIGN |
| difficulty.*.goldSpeed | easy 0.7, normal 1.0, hard 1.0 | Easy's loop is 30 % slower |

**Removed:** `magnet`, `magnetApplePoints`, `lights.magnet`, `lights.tofu` (→ `bonbon`), `difficulty.*.magnetEvery`, `zones[].magnetEvery`.

### Seasons
| zone | key | g (u px/s²) | swingW (rad/s) | drag (1/s) | note chance | goal |
|---|---|---|---|---|---|---|
| 0 | spring | 760 | 1.75 | 0 | 0.55 | 10 |
| 1 | summer | 980 | 1.95 | 0.1 | 0.6 | 12 |
| 2 | autumn | 1120 | 2.2 | 0.15 | 0.6 | 13 |
| 3 | winter | 1220 | 2.35 | 0.1 | 0.65 | 15 |

`planet.goldOmega` = the figure-8's ω for the current difficulty.

### Difficulty
| | swing × | block × | perfectTol | hearts | inherit × | sway × | assist | goldEvery | goldSpeed |
|---|---|---|---|---|---|---|---|---|---|
| easy | 0.45 | 1.45 | 0.22 | 6 | 0.5 | 0.65 | 0.6 | 0.7 | 0.7 |
| normal | 1.0 | 1.0 | 0.15 | 3 | 1.0 | 1.0 | 0.5 | 1.0 | 1.0 |
| hard | 1.22 | 0.9 | 0.11 | 3 | 1.15 | 1.25 | 0.35 | 1.15 | 1.0 |

## 5. Weather (`BCC.Weather`)
Same API: `setLevel(zone, {instant})`, `resize(w, h)`, `update(dt, camY)`, `burst(...)`, `particles[]`, `ambient {tint}`, plus `wind` (autumn gust, read-only) and `Weather.SPRITES`.
Particle fields: `sprite` (= `particles/<sprite>.svg`, renderer key `'p_' + sprite`), `x`, `y`, `size`, `rot`, `flipX`, `alpha`, `layer` ('back'|'front'), `world` (true → world coords, draw at y − camY), `glow` (additive), `tint` (css colour or null). Sprites used: `star sparkle puff heart crumb petal bubble leaf snow goldspark notep` (`spark` in raw bursts only).

| season | ambient (960×540, ×area 0.85–1.35) | motion |
|---|---|---|
| spring | 30 `petal` (35 % front, a few pink `tint`s), 8 twinkle `sparkle` (glow) | linear drag to a terminal fall 30–46 u px/s (`vy += drag·(vt − vy)·dt`), pendulum sway `x = A sin φ` (A 14–26), rotation `rot0 + tilt·cos φ` = banks with the sway velocity; a touch slower at the swing ends |
| summer | 26 `bubble` (30 % front), 10 twinkles | buoyancy vs drag → terminal rise 26–44 u px/s, fast small wobble (A 3–7 at 4–7 rad/s), size "breathes" ±6 %; pops (kind `pop`: a `sparkle` that grows and fades in 0.28 s, ≤ 10 at once) at a random height in the top 4–35 % or after 6–14 s, then a new one rises from the bottom |
| autumn | 26 `leaf` (35 % front, 6 orange/red/yellow `tint`s), 4 twinkles | pendulum fall: `x = A sin φ`, `y = by + ½B cos 2φ` (lowest mid-swing, lifted at the ends), phase speed ∝ 0.7 + 0.3 cos²φ (lingers at the ends), rotation along the arc `atan(−2B sin φ / A)`; 1 in 4 tumble (spin 2–3.5 rad/s); a **gust** every 6–11 s (sin² envelope over 1.4–2.4 s, peak ±45–80 u px/s × depth) pushes them sideways and spins the tumblers faster |
| winter | 54 `snow` in 3 depth bands, 7 `star`s (glow) in the top 30 % | snow far/mid/near: size 4–6/7–10/11–15 (×1.4), fall 16–22/26–34/40–52, alpha 0.35–0.5/0.55–0.72/0.78–0.95, sway 5–18, parallax 0.25/0.55/1, only the near band in front; stars twinkle softly with a sharp slow "glint" (+35 % size) |

Ambient particles drift with a little parallax when the camera moves. Front-layer ambient particles never sit in `cx ± 1.6 unit` (drawn on the back layer there). Total < 140 always (cap 139; 10 reserved for pops; bursts never starve the ambient set).

**Bursts** (world coords) `burst(kind, x, y[, {scale, tint}])`:
| kind | pieces |
|---|---|
| `land` | puff ×6 up + sugar crumb ×4 |
| `perfect` | sparkle ×10 + star ×6 (glow) |
| `miss` | puff ×8 + star ×4 |
| `apple` | `notep` ×5 rising (pass `{tint}` = the block colour) + sparkle ×4 |
| `pie` | heart ×8 rising + star ×8 + notep ×4 |
| `goal` | star ×16 + sparkle ×12 + notep ×8 |
| `gold` | `goldspark` ×18: bursts up and out at 280 u px/s, then **falls with gravity 520** and spins ±7 rad/s, glow; + a ring of sparkle ×8 |
| `goldGone` | goldspark ×4 + sparkle ×3, slow and drifting up (a twinkle) |

The raw form `burst(sprite, x, y, n, opts)` still works.

## 6. Bot (`BCC.Bot`)
- Timing error τ ~ N(0, (1 − skill)·0.12 s), aim error N(0, (1 − skill)·0.12·w), skilled bots lean against the tower's drift, casual ones let chances pass (0.55·(1 − skill), halving).
- Priorities: never miss > golden note > Perfect > notes.
- **Golden note:** per block, with probability 0.3 + 0.6·skill it goes for it: for up to `1 s + (0.3 + 0.6·skill) × swing period` it taps as soon as `predictLanding()` says the drop catches it **and** `|dx| ≤ 0.3 × top width` (a safe stay, never a miss); its finger is late by |N(0, (1 − skill)·0.09 s)|, so slow players sometimes just miss the loop. After the patience it plays normally.
- **Notes:** with probability 0.2 + 0.4·skill it takes an early tap when the drop is a Perfect that also catches a note.
- Magnet logic removed. Stats: `drops, thinks, passes, giveUps, goldHunts, goldTaps, noteTaps`.

## 7. Sim results (`node tests/sim/playtest.js --seeds 20 --time 600`, 960×540, 23 s wall)
Bots tap fast (0.3–0.8 s think), so the human-like models (`kid` ≈ 4–5 y with random/double taps, `kid6` ≈ a 6-year-old, `adult` casual) are the pacing reference. Only the bots hunt golden notes; the human models catch them by chance.

| diff / player | game over % | spring clear % | spring hearts lost | level time p50 s spring / summer / autumn / winter | Perfect % | golden / level | caught % | notes / level | Encores / level |
|---|---|---|---|---|---|---|---|---|---|
| easy bot0.35 | 0 | 100 | 0.1 | 53 / 54 / 54 / 57 | 83 | 1.86 | 77 | 7.4 | 1.42 |
| easy bot0.9 | 0 | 100 | 0.0 | 45 / 51 / 48 / 54 | 91 | 1.95 | 83 | 7.7 | 1.55 |
| easy kid | 100 (p50 185 s) | 75 | 3.6 | 85 / 97 / 80 / — | 33 | 1.25 | 80 | 7.0 | 0.91 |
| easy kid6 | 10 | 100 | 0.8 | 65 / 72 / 87 / 101 | 53 | 1.72 | 71 | 7.5 | 1.30 |
| easy adult | 0 | 100 | 0.0 | 53 / 54 / 51 / 57 | 92 | 1.85 | 72 | 7.3 | 1.37 |
| normal bot0.5 | 95 | 100 | 0.6 | 29 / 36 / 42 / 51 | 46 | 1.24 | 83 | 7.9 | 1.22 |
| normal bot0.9 | 0 | 100 | 0.0 | 23 / 26 / 25 / 27 | 83 | 1.37 | 82 | 7.6 | 1.29 |
| normal kid6 | 100 | 30 | 2.8 | 61 / — | 21 | 0.46 | 67 | 4.7 | 0.31 |
| normal adult | 75 (p50 520 s) | 100 | 0.3 | 45 / 49 / 46 / 54 | 41 | 1.44 | 79 | 8.3 | 1.34 |
| hard bot0.9 | 0 | 100 | 0.0 | 20 / 26 / 35 / 38 | 57 | 1.11 | 89 | 7.6 | 1.24 |
| hard adult | 100 (p50 161 s) | 95 | 0.9 | 40 / 44 / 45 / 53 | 29 | 1.13 | 82 | 7.8 | 1.12 |

Reading it:
- **Pacing:** people take 45–101 s per level (Normal adult 45–54 s, Easy adult 51–57 s, Easy kid6 65–101 s); fast bots 20–57 s. In the 45–90 s target for a typical player; winter on Easy is slow for a 6-year-old (101 s, 15 blocks), which suits a longer final season.
- **Spring on Easy is easy for a 6-year-old:** kid6 clears it in 100 % of games (p50 65 s), losing 0.8 of 6 hearts; 10 % game overs in 10 minutes. Even the 4–5-year-old model with random taps clears spring 75 % of the time. Spring on Normal is not for small children (kid6 30 %): Easy is their mode.
- **Golden notes:** ≈ 1.2–1.4 spawn per level on Normal, ≈ 1.9 on Easy, ≈ 1.1 on Hard. Caught by chance 71–80 % (the on-path 65 % nearly always, the beside-the-path ones about a third of the time), by golden-note hunters 77–89 %. The figure-8 + the beside-the-path anchors were the lever: with "anywhere on the swing" chance catches were 85–86 %.
- **Hearts:** ≈ 7–8 notes + 5 per golden note → ≈ 1.2–1.5 Encores per level, plus +1 heart per season: generous, as intended for children.
- **Melody index:** 0 errors in all rows (every `land.note` of a stay counts 0, 1, 2 … within the level).

`node tests/sim/run.js` (the scaffold's big grid: bot skills × human models × device layouts × timing windows × endless pace; `--seeds`, `--time`, `--proposal`, `--compare`) still runs and now reports `gold caught%` and `golds/level`. Results go to `tests/sim/results/` (generated, do not commit).

## 8. Tests
- `node tests/unit/run.js` — 34 tests, ≈ 3 s: RNG, layout, determinism (seed + frame rate), gondola swing, fall arcs (½gt², drag), predictLanding purity/accuracy (+ `gold`, `notes` fields), perfect/edge/miss/pivot, COM topple, scoring (+5 note, +25 golden, goal), notes, Encore (10 notes → +1 heart, remainder carried), light ≡ 1, bells, lights(), goal show (camera glides onto the fresh target), seasons (keys, goals, loop), game over, drop buffer, sway, setLayout (golden note re-anchored), camera, **melody** (note index on stays only, reset per level), **golden note** (determinism incl. gold, cadence per difficulty, not on the first 2 blocks, ≤ 1 alive, own RNG stream; figure-8 bounds, banking, smoothness, follows the tower, 65 % on path; catch → +25 / +5 notes / `gold` before `pie` / caught zip + fade; `goldGone` after 2 blocks, float-up + fade, leaves at the goal; minGap to notes), weather (sprite names, < 140 for every season × 6 screen sizes, column, bursts incl. `gold` gravity + spin), weather motion (petal banking + terminal speed, bubbles rise/wobble/pop, leaf arc rotation + gusts, snow depth, stars twinkle), bot (skill 1 clears spring on every difficulty, catches ≥ 60 % of golden notes, 0 misses), first level easy (Easy bot 0.35: 20/20 clear, ≈ 54 s; Normal bot 0.5 clears spring), 10 simulated minutes with weather in ≈ 0.2 s.
- `node tests/sim/playtest.js [--seeds N] [--time S] [--set gold.offMin=1.1]` — the main playtest (§7), ≈ 23 s for 20 seeds × 600 s; `--set` overrides any CONFIG path in memory for tuning.
- `node tests/sim/run.js [--seeds N] [--time S]` — the big grid (minutes at the default 40 seeds).
