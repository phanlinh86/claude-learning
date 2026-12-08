# Environment art: Coco's Coconut Rocket (environment artist)

## Files
- `tools/art_env.js` → `env/{far,mid}_{sunny,breezy,rain,rainbow}.svg`, `env/{sun,cloud_a,cloud_b,cloud_rain,rainbow}.svg`,
  `particles/{mote,sparkle,star,leaf,petal,drop,bubble,shell,dot,confetti_a,confetti_b}.svg`. The jungle files (far/mid
  morning..night, moon, firefly, butterfly, mist, dust) are KEPT because weather.js and assets.js still name them.
  `node tools/art_env.js --clean` deletes them once nothing does.
- `game/js/canopy_art.js` (`CR.CanopyArt`), `tools/env_scenes.js` (RECIPE + scenes), `docs/art/env_*.png` (12 mood scenes,
  2 notch variants, seams, sky sheet). Seams are all OK and placement is clean. Node-safe. About 1.1 ms/frame (1556×720 @2×).

## RECIPE (`tools/env_scenes.js` header; paste envLayout / tileXs / drawEnv + tables)
Tables are `MOODS, SKY, SEA, K {far 1.3, mid 0.7}, SUN, CLOUDS (kinds incl. 'rain' → env/cloud_rain), RAINBOW, PARTICLES, TILES,
ROWS`, plus `RECIPE_TABLES = {SKY, SEA, SUN, CLOUDS, RAINBOW}`. `envLayout` returns horizonY, canopyY, far (bottom on the horizon),
mid (top on the horizon), sea, suns[m], sunX, rainbow {x,y,w,h}, clouds. Tall portrait uses ×1.36 and portrait ×1.15.
`drawEnv` draws sky → sea gradient → sun → rainbow (clipped above the horizon) → clouds → far → mid.

## CanopyArt API
- `drawSea(ctx, L, m, {t, wind, rain, sunX, quality, alpha, fill})` draws a transparent overlay: shallows, drifting waves, glints, whitecaps and rain rings.
- `drawCanopy(ctx, L, m, {t, wind, quality, alpha, dpr})` draws the beach. Landscape has a dune bay in the home column. It adds lapping foam, palms that sway, a hut (portrait), an upturned rowboat and a sandcastle. The static part is cached.
- `drawLianas(ctx, L, m, {t, wind, alpha})` draws palm fronds in the top corners.
- `homeProps`, `keepBoxes` (sling/map/post), `toucanPerch` (palm frond in landscape, hut roof in portrait), `gibbonLiana` → `{x0,x1,y,y0,y1,sag:0}` (dolphin lane), `yAt`, `shoreY(L, x)` (where the map post meets the sand), `COLORS`. Mood is given as sunny..rainbow or 0..3.

## Integrator notes
- Order: drawEnv → drawLianas → drawSea → ripples → … islands → drawCanopy → map → slingshot. drawSea does not refill the sea.
- assets.js: add `env/cloud_rain`, `env/rainbow`, particles `drop bubble shell`. Render: map weather cloud type to kind 'rain' in rain.
- I put a sandcastle where the spec asked for a bucket & spade. A pail on the beach could be mistaken for the pail answer item.
