// Tutu's Mushroom Band — DESIGN §T.3 back-garden invariant check (node, headless; replaces the kitchen band's check_kitchen.js):
//   for every listed viewport × insets (0 / notch 47) × age 3..7 × round seed, for 3- and 5-mushroom rounds and beat mode:
//     every stump is above the lawn bottom:                stump bottom (pad + cushion h + bob) ≤ L.groundY
//     every stump stands ON the lawn (not in the sky):     stump bottom ≥ E.lawnY (the fence base line) − 10
//     every mushroom is below the bluebell vine + 40:      mushroom top (0.86 × size above the pad) ≥ garland.y + 40
//     the sun is fully on screen, above the bluebell vine (never behind the bells), above the hills and its disc clear of the
//     speech bubble and the HUD pills, in every mood
//     the rainbow's feet are hidden behind the hills and its arc top is on screen
//     Tutu, the watering-can crook and the hedgehog stand on the lawn:  E.lawnY ≤ feet y ≤ E.lawn.y1 (bottom safe edge)
//     at least one flower bed (E.sinks, the butterflies' start) is on screen
// Pads come from TB.World.padsFor(layout, n) on (a) the layout of `new TB.World(...)` + setViewport (the between-rounds layout),
// (b) World.computeLayout for exactly n mushrooms (the in-round layout) and (c) the beat layout (one big mushroom).
// Usage: node tools/check_garden.js        (exit code 1 on any violation)
'use strict';
const path = require('path');
const { load } = require(path.join(__dirname, '..', 'tests', 'unit', 'load.js'));
const TB = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']);
const envLayout = TB.Renderer.envLayout;
const MOODS = TB.Renderer.MOODS || ['sunny', 'breezy', 'rain', 'rainbow'];

// CSS viewports; 852×393 (a phone in landscape) → logical 1561×720; 1600×720 = the widest logical landscape
const VIEWPORTS = [[1556, 720], [1180, 820], [960, 720], [1600, 720], [852, 393], [720, 1556], [720, 1180], [720, 960]];
const INSETS = (portrait, notch) => !notch ? { top: 0, left: 0, right: 0, bottom: 0 }
  : portrait ? { top: 47, bottom: 34, left: 0, right: 0 } : { top: 0, bottom: 21, left: 47, right: 47 };
const AGES = [3, 4, 5, 6, 7], NS = [3, 5], SEEDS = 40;
const LAWN_SLACK = 10, VINE_CLEAR = 40;
const MUSH_H = 0.86;
// the real HUD pills (stars + progress + pause) are wider than world's hud box: ≈ 300 CSS px → 330 logical landscape, 490 portrait
const HUD_W = (portrait) => portrait ? 490 : 330;   // mushroom cap + stalk height (DESIGN §T.2), × size

let fails = 0, checks = 0; const rows = [];
const fail = msg => { fails++; if (fails <= 25) console.log('FAIL ' + msg); };
for (const [cw, ch] of VIEWPORTS) {
  const { W, H } = TB.World.logicalSize(cw, ch), portrait = H > W;
  for (const notch of [0, 47]) {
    const ins = INSETS(portrait, notch), E = envLayout(W, H, ins), lawnY = E.lawnY, lawnBot = E.lawn.y1, tag0 = `${W}x${H} ins ${notch}`;
    checks++; if (!(E.panes && E.panes.length === 0 && E.sconces && E.sconces.length === 0)) fail(`${tag0}: panes / sconces must be empty outdoors`);
    checks++; if (!E.sinks.length) fail(`${tag0}: no flower bed on screen`);
    checks++; if (Math.abs(E.sea.shore - lawnY) > 0.5) fail(`${tag0}: sea.shore ${E.sea.shore} is not the lawn line ${lawnY}`);
    // the rainbow: feet behind the hills, arc top on screen
    const R = E.rainbow, rbBase = R.y + 286 * R.h / 300, rbTop = R.y + 24 * R.h / 300;
    checks++; if (rbBase < E.far.hill + 20 || rbBase > lawnY) fail(`${tag0}: rainbow feet y ${Math.round(rbBase)} not behind the hills ${E.far.hill}…${lawnY}`);
    checks++; if (rbTop < 0) fail(`${tag0}: rainbow top ${Math.round(rbTop)} off screen`);
    let lowStump = -Infinity, highStump = Infinity, highMush = Infinity, why = '', whyHi = '', whyTop = '', vine = Infinity;
    for (const age of AGES) {
      const world = new TB.World({ width: W, height: H, ins, age, seed: 1 });
      world.setViewport(W, H, ins);
      const bob = world.cfg.bobAmp;
      const layouts = [['world', world.layout, null]];
      for (const n of NS) layouts.push(['n=' + n, TB.World.computeLayout(W, H, ins, {}, age, null, n, 1, false), n]);
      layouts.push(['beat', TB.World.computeLayout(W, H, ins, {}, age, null, 1, 1, true), 1]);
      for (const [tag, L, n0] of layouts) {
        vine = Math.min(vine, L.garland.y);
        // Tutu, the crook, the hedgehog (world._lambY = groundY − 8) stand on the lawn
        for (const [who, y] of [['Tutu', L.tutu.y], ['crook', L.cymbal.y], ['hedgehog', L.groundY - 8]]) {
          checks++; if (y < lawnY || y > lawnBot) fail(`${tag0} age ${age} ${tag}: ${who} feet y ${Math.round(y)} not on the lawn ${lawnY}…${lawnBot}`);
        }
        // the sun: on screen, above the vine (not behind the bells), above the hills
        for (const m of MOODS) {
          const s = E.sun[m]; checks++;
          if (s.x - 0.25 * s.size < 0 || s.x + 0.25 * s.size > W || s.y - 0.25 * s.size < 0) fail(`${tag0} ${m}: the sun is off screen`);
          else if (s.y + 0.4 * s.size > L.garland.y - 4) fail(`${tag0} age ${age} ${tag} ${m}: the sun (bottom ${Math.round(s.y + 0.4 * s.size)}) is behind the bluebell vine ${Math.round(L.garland.y)}`);
          else if (s.y + 0.4 * s.size > E.far.hill) fail(`${tag0} ${m}: the sun sinks behind the hills`);
          else for (const [nm, b] of [['speech bubble', L.bubble], ['HUD', { x: W - ins.right - HUD_W(portrait, W), y: 0, w: HUD_W(portrait, W) + ins.right, h: ins.top + 96 }]]) {
            const r = 0.22 * s.size, nx = Math.max(b.x, Math.min(s.x, b.x + b.w)), ny = Math.max(b.y, Math.min(s.y, b.y + b.h));
            if (Math.hypot(s.x - nx, s.y - ny) < r) fail(`${tag0} age ${age} ${tag} ${m}: the sun's disc is hidden behind the ${nm}`);
          }
        }
        const ns = n0 ? [n0] : NS;
        for (const n of ns) for (let seed = 1; seed <= SEEDS; seed++) {
          const pads = TB.World.padsFor(L, n, {}, seed), size = L.beat ? L.beat.size : L.maxSize, cushH = L.beat ? world.cfg.cushionHK * L.beat.size : L.cushion.h;
          for (const pd of pads) {
            const bottom = pd.y + cushH + bob, top = pd.y - MUSH_H * size - bob, at = `age ${age} ${tag} n ${n} seed ${seed}`;
            checks += 3;
            if (bottom > lowStump) { lowStump = bottom; why = at; }
            if (bottom < highStump) { highStump = bottom; whyHi = at; }
            if (top < highMush) { highMush = top; whyTop = at; }
            if (bottom > L.groundY) fail(`${tag0} ${at}: stump bottom ${Math.round(bottom)} below the lawn bottom ${L.groundY}`);
            if (bottom < lawnY - LAWN_SLACK) fail(`${tag0} ${at}: stump bottom ${Math.round(bottom)} above the fence base ${lawnY} − ${LAWN_SLACK} (floats in the sky)`);
            if (top < L.garland.y + VINE_CLEAR) fail(`${tag0} ${at}: mushroom top ${Math.round(top)} < vine ${Math.round(L.garland.y)} + ${VINE_CLEAR}`);
          }
        }
      }
    }
    rows.push(`${(W + 'x' + H).padEnd(9)} (css ${cw}x${ch}) ins ${String(notch).padStart(2)}: lawn ${lawnY}…${lawnBot}; stump bottoms ${Math.round(highStump)}…${Math.round(lowStump)} ` +
      `(on-lawn margin ${Math.round(highStump - lawnY + LAWN_SLACK)} [${whyHi}]); highest mushroom ${Math.round(highMush)} vs vine ${Math.round(vine)} (margin ${Math.round(highMush - vine - VINE_CLEAR)}) [${whyTop}]`);
  }
}
console.log(rows.join('\n'));
console.log(`${checks} checks — ${fails ? fails + ' FAILED' : 'garden invariant OK'}`);
process.exit(fails ? 1 : 0);
