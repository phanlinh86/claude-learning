# Character artist A — Coco, coconut rocket, surprises, icon

Generator `tools/art_coco.py` (100 % original SVG, deterministic); sheets `node tools/coco_sheet.js` → `docs/art/coco_{ride,rocket,extras}.png`
(in-game + 3× on sand, turquoise sea, sunny sky, grey rain sky; 3 review rounds: flowerpot rocket → round coconut, flat hat → clear
tricorne, shark-like dolphin → chubby dolphin with beak, title slingshot moved out from behind Coco). Icons re-rendered (180/192/512).

**Files**: `characters/coco_ride_{idle,blink,talk,happy,cheer,think,oops,wave,giggle,look}.svg`, `coco_{stand,dance,title}.svg`,
`rocket_back/front.svg`, `flame.svg`, `parrot(.svg|_call.svg)`, `dolphin(.svg|_flip.svg)`, `fish.svg`, `flag.svg`, `icon.svg`,
`game/js/coco_points.js`. Deleted: `bobo_*`, `toucan*`, `gibbon*` svgs, `bobo_points.js`, `art_bobo.py`, `bobo_sheet.js`.

**Points** (`coco_points.js`, `CR.BOBO_POINTS = CR.COCO_POINTS`):
- COCO: waist [100,188], box [24,6,182,196], head [108,88], hatTop [106,10], stand feet [150,290], box [72,16,236,292]
- ROCKET: nozzle [80,276], seat [80,163], nose [80,8] (hat top, was 16), bodyTop 106, com [80,196], rim 146, w 116, boboScale 0.868

**Integrator must**:
- script list: `bobo_points.js` → `coco_points.js`; assets.js / render.js keys `bobo_*` → `coco_*`, `toucan*` → `parrot*`,
  `gibbon_swing` → `dolphin_flip`; add `fish`, `flag`.
- render consts: PARROT = {w 160, h 140, ax 80, ay 136} (same as the toucan, faces LEFT); DOLPHIN = {w 220, h 140, ax 110, ay 70}
  (CENTRE anchor, faces RIGHT; the gibbon's hang-point (90,6) no longer applies); fish 60×40 centre (30,20), faces right;
  flag 60×90, pole bottom (10,88).
- `coco_title.svg` already contains the slingshot + rocket at its left (don't draw another one next to it on the title).
