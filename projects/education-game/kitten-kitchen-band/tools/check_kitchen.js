// Miu's Kitchen Band — DESIGN §K.3 kitchen invariant check (node, headless; replaces the ice band's check_sea.js):
//   for every listed viewport × insets (0 / notch 47) × age 3..7 × round seed, for 3- and 5-pot rounds and beat mode:
//     every shelf plank (pad + cushion h + bob) is above the counter top − 20:  bottom ≤ E.counter.top − 20
//     every pot (lid included, at its biggest size) is below the cookie-light cord + 40:  pot top ≥ garland.y + 40
//     the sun is inside a fully visible window pane in every mood; at least one full pane is visible
//     Miu, the frying-pan stand and the chick stand on the counter top:  E.counter.top ≤ feet y ≤ E.counter.lip
// Pads come from KB.World.padsFor(layout, n) on (a) the layout of `new KB.World(...)` + setViewport (the between-rounds layout),
// (b) World.computeLayout for exactly n pots (the in-round layout) and (c) the beat layout (one big stock pot).
// Usage: node tools/check_kitchen.js        (exit code 1 on any violation)
'use strict';
const path = require('path');
const { load } = require(path.join(__dirname, '..', 'tests', 'unit', 'load.js'));
const KB = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']);
const envLayout = KB.Renderer.envLayout;

// CSS viewports; 852×393 (a phone in landscape) → logical 1561×720; 1600×720 = the widest logical landscape
const VIEWPORTS = [[1556, 720], [1180, 820], [960, 720], [1600, 720], [852, 393], [720, 1556], [720, 1180], [720, 960]];
const INSETS = (portrait, notch) => !notch ? { top: 0, left: 0, right: 0, bottom: 0 }
  : portrait ? { top: 47, bottom: 34, left: 0, right: 0 } : { top: 0, bottom: 21, left: 47, right: 47 };
const AGES = [3, 4, 5, 6, 7], NS = [3, 5], SEEDS = 40;
const SHELF_CLEAR = 20, CORD_CLEAR = 40;
const POT_H = 0.62 + 0.22;   // pot body + lid (DESIGN §K.2), × size

let fails = 0, checks = 0; const rows = [];
const fail = msg => { fails++; if (fails <= 25) console.log('FAIL ' + msg); };
for (const [cw, ch] of VIEWPORTS) {
  const { W, H } = KB.World.logicalSize(cw, ch), portrait = H > W;
  for (const notch of [0, 47]) {
    const ins = INSETS(portrait, notch), E = envLayout(W, H, ins), top = E.counter.top, lip = E.counter.lip, tag0 = `${W}x${H} ins ${notch}`;
    // the window panes and the sun
    const full = E.panes.filter(p => p.full);
    checks++; if (!full.length) fail(`${tag0}: no fully visible window pane`);
    for (const m of KB.Renderer.MOODS || ['sunny', 'breezy', 'rain', 'rainbow']) {
      const s = E.sun[m], p = E.panes[s.pane]; checks++;
      if (!p || !p.full || Math.abs(s.x - p.cx) + s.size * 0.3 > p.r || s.y - s.size * 0.3 < p.top || s.y > p.bot) fail(`${tag0}: the ${m} sun is not inside a full pane`);
    }
    let lowShelf = -Infinity, highPot = Infinity, why = '', whyTop = '', cord = 0;
    for (const age of AGES) {
      const world = new KB.World({ width: W, height: H, ins, age, seed: 1 });
      world.setViewport(W, H, ins);
      const bob = world.cfg.bobAmp;
      const layouts = [['world', world.layout, null, 1]];
      for (const n of NS) layouts.push(['n=' + n, KB.World.computeLayout(W, H, ins, {}, age, null, n, 1, false), n, 1]);
      layouts.push(['beat', KB.World.computeLayout(W, H, ins, {}, age, null, 1, 1, true), 1, 1]);
      for (const [tag, L, n0] of layouts) {
        cord = L.garland.y;
        // Miu, the frying-pan stand, the chick (world._lambY = groundY − 8) stand on the counter top
        for (const [who, y] of [['Miu', L.miu.y], ['pan stand', L.cymbal.y], ['chick', L.groundY - 8]]) {
          checks++; if (y < top || y > lip) fail(`${tag0} age ${age} ${tag}: ${who} feet y ${Math.round(y)} not on the counter top ${top}…${lip}`);
        }
        const ns = n0 ? [n0] : NS;
        for (const n of ns) for (let seed = 1; seed <= SEEDS; seed++) {
          const pads = KB.World.padsFor(L, n, {}, seed), size = L.beat ? L.beat.size : L.maxSize, cushH = L.beat ? world.cfg.cushionHK * L.beat.size : L.cushion.h;
          for (const pd of pads) {
            const bottom = pd.y + cushH + bob, potTop = pd.y - POT_H * size - bob;
            checks++;
            if (bottom > lowShelf) { lowShelf = bottom; why = `age ${age} ${tag} n ${n} seed ${seed}`; }
            if (potTop < highPot) { highPot = potTop; whyTop = `age ${age} ${tag} n ${n} seed ${seed}`; }
            if (bottom > top - SHELF_CLEAR) fail(`${tag0} age ${age} ${tag} n ${n} seed ${seed}: shelf bottom ${Math.round(bottom)} > counter top ${top} − ${SHELF_CLEAR}`);
            if (potTop < L.garland.y + CORD_CLEAR) fail(`${tag0} age ${age} ${tag} n ${n} seed ${seed}: pot top ${Math.round(potTop)} < cord ${Math.round(L.garland.y)} + ${CORD_CLEAR}`);
          }
        }
      }
    }
    rows.push(`${(W + 'x' + H).padEnd(9)} (css ${cw}x${ch}) ins ${String(notch).padStart(2)}: counter ${top}…${lip}, panes ${E.panes.length} (full ${full.length}); ` +
      `lowest shelf ${Math.round(lowShelf)} (margin ${Math.round(top - SHELF_CLEAR - lowShelf)}) [${why}]; highest pot ${Math.round(highPot)} vs cord ${Math.round(cord)} (margin ${Math.round(highPot - cord - CORD_CLEAR)}) [${whyTop}]`);
  }
}
console.log(rows.join('\n'));
console.log(`${checks} checks — ${fails ? fails + ' FAILED' : 'kitchen invariant OK'}`);
process.exit(fails ? 1 : 0);
