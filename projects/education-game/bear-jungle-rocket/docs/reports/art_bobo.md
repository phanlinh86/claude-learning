# Character artist A: Bobo, rocket, surprises, icon

Generator: `tools/art_bobo.py`, which is pure Python writing SVG and gives the same output on every run. Contact sheets: `tools/bobo_sheet.js`, which uses Playwright to write
`docs/art/bobo_ride.png`, `bobo_rocket.png` and `bobo_extras.png`. Icons: `tools/render_icons.js` (only its header comment was renamed),
which rewrites `game/assets/icons/*.png`.
Rebuild with `python3 tools/art_bobo.py && node tools/bobo_sheet.js && node tools/render_icons.js`.

## What was made (`game/assets/default/`)
| File | viewBox | Anchor | Notes |
|---|---|---|---|
| `characters/bobo_ride_{idle,blink,talk,happy,cheer,think,oops,wave,giggle,look}.svg` | 200×200 | waist (100,188) | A sun-bear cub facing RIGHT in ¾ view: cocoa fur, cream muzzle, a cream-gold chest crescent, small round ears poking through a cream aviator cap with a near-side ear flap, round goggles and a dusty-teal scarf. The head and body are identical in every frame (the sheet checks this with a pixel diff on the body region: 0 px, except think and giggle, where the paw crosses the chest). oops tilts the head −7° as the spec asks. idle/blink/talk/look/oops/wave rest their paws on the rim. look pulls the goggles down and blows the scarf back. |
| `characters/bobo_{stand,dance,title}.svg` | 300×300 | feet (150,290) | Full body, built from the same upper body. title waves and has one paw on the bamboo rocket, which stands left and is cropped by the frame. |
| `characters/rocket_back.svg` | 160×280 | nozzle (80,276) | Leaf fins, a bamboo tube in 3 segments with rope lashing, a slim front fin, and a coconut-shell cockpit tub with a cream band. The open dark cockpit sits inside it. |
| `characters/rocket_front.svg` | 160×280 | same | Only what goes in front of Bobo: the tub's outside below the rim line, a cream front rim lip, and the curved leaf windshield (`#DDEFF2` at 0.7) on the front-right of the rim. |
| `characters/flame.svg` | 60×100 | top-centre (30,0) | Cream, peach and warm yellow teardrop layers fading out downwards. |
| `characters/toucan.svg`, `toucan_call.svg` | 160×140 | perch feet (80,136) | Faces LEFT. Round `#3A3230` body, cream bib, bill in a `#F3B27A → #E9C98A` gradient. The call frame opens the bill, tilts the head up and adds sound arcs. |
| `characters/gibbon.svg`, `gibbon_swing.svg` | 180×200 | raised hand (90,6) | Fluffy `#D9C2A0` gibbon with a pale ring around a dark face and long arms. The swing frame tucks the legs, throws the other arm out, shows ^^ eyes and an open smile, and adds motion arcs. |
| `icon.svg` | 512×512 | — | Morning sky with a sun and cloud, misty far jungle, and canopy crowns along the bottom. Bobo (look frame) flies the rocket tilted 40° along a sparkly dotted trail, and a dotted path leads on to a floating sky-isle with a dashed landing ring. No text. |

Style rules followed: outlines ≈ 3–4 px in a darker tone (the darkest is `#4E3226` on Bobo and `#1E1917` on the toucan), one-step cel shading
done with a clip and offset fill, and one soft highlight. No `<text>`, fonts, scripts, external refs, filters or blur. width/height match the viewBox.
Bobo uses no answer colour.

## Points (`game/js/bobo_points.js`, written by the generator)
```js
BJ.BOBO_POINTS = { waist: [100, 188], box: [24, 18, 178, 196], head: [106, 84], hatTop: [96, 30],
  stand: { feet: [150, 290], box: [84, 28, 230, 292] } };
BJ.ROCKET_POINTS = { nozzle: [80, 276], seat: [80, 163], nose: [80, 16], bodyTop: 108, com: [80, 196],
  rim: 146, w: 110, boboScale: 0.868 };
```
The file loads safely in node (it uses `globalThis.BJ`, the same as the old mimi_points.js) and has no `module.exports`.

## How to draw the rocket with Bobo in it (render)
1. Rocket scale: `s = layout.rocketH / 280`. The whole 280-unit box, including Bobo's ears, is the rocket's on-screen height (150, or 165 on phones).
2. Draw everything in one transform: translate to the nozzle, rotate by `rocket.rot` (about `com` if you prefer), scale `s`, then translate `(−80, −276)`.
   Then draw in this order:
   - `flame` (at about 0.9 scale with its top-centre near the nozzle, `(80, 272)`, when thrust > 0)
   - `rocket_back` at (0,0,160,280)
   - the Bobo ride frame, with its waist (100,188) on `seat` (80,163) and scaled by `boboScale` (0.868). That puts the frame's top-left at
     (80 − 86.8, 163 − 163.2) = (−6.8, −0.2) and its size at 173.6 units.
   - `rocket_front` at (0,0,160,280)
3. The ride frame's height on screen is `200·s·0.868 = 0.62·rocketH`, which is `layout.boboH`.
4. Useful y values in rocket units: rim line 146, Bobo's cap top 26, ears 16 (`nose`), windshield tip 108 (`bodyTop`). Width including the fins is about 128 (x 16–144).
   `w: 110` is the nominal width from the DESIGN doc.

`docs/art/bobo_rocket.png` shows the composite at rotations 0, ±0.5 and ±1.2 rad on all 4 skies, at in-game size and at 3×. The paws grip the rim and the
waist stays hidden inside the tub at every angle.

## Deleted
`characters/mimi_*`, `chute*`, `marmot*`, `goat*`, `bird*`, `rocket.svg`, `game/js/mimi_points.js`, `tools/art_mimi.py`,
`tools/mimi_sheet.js`.

## Known issues / notes for the integrator
- **Things that still point at Mimi:** `assets.js` still preloads `characters/mimi_*` and `characters/rocket`. `main.js` and `render.js` use `MIMI_POINTS`.
  `tools/env_scenes.js` uses `mimiHome`. All of these must switch to `bobo_ride_*`, `bobo_{stand,dance,title}`, `rocket_back`, `rocket_front`, `flame`,
  `toucan*`, `gibbon*` and `BJ.BOBO_POINTS` / `BJ.ROCKET_POINTS`. The script order needs `bobo_points.js`.
- **No coconut nose cone on top:** a nose cone above Bobo's head would have hidden him. The coconut shell is the cockpit tub instead, with a cream band,
  and the leaf windshield gives the front its pointed look.
- **No ride frame for dance:** the finale loop can use `cheer`. `bobo_dance` is a full-body standing frame.
- **Small pixel differences in think and giggle:** the near paw goes to the chin or mouth, so it crosses the chest. The body itself is unchanged.
- **Wave pose:** the waving far arm sits partly behind the head. It still reads clearly at about 93 px.
- **Gibbon raised arm:** it comes from the right shoulder past the side of the head. `gibbon_swing` keeps the same hang point.
