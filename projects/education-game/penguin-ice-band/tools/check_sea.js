// Lumi's Ice Band — DESIGN §0.2 sea invariant check (node, headless):
//   for every listed viewport × insets (0 / notch 47) × age 3..7 × round seed, for 3- and 5-drum rounds:
//     horizon E.sea.y0 ≤ (highest floe top among the pads) − 1.15 × item      (drums stand on open sea, below the horizon)
//     the sea covers every pad: E.sea.y0 ≤ pad top and pad bottom (floe top + cushion h + bob) ≤ E.sea.y1
//   Info (not failing): floes that reach below the shore line (E.sea.shore) — they would overlap the snowy shore.
// Pads come from IB.World.padsFor(layout, n) on (a) the layout of `new IB.World(...)` + setViewport (the between-rounds
// layout) and (b) World.computeLayout for exactly n drums (the in-round layout, item sized for n).
// Usage: node tools/check_sea.js        (exit code 1 on any violation)
'use strict';
const path = require('path');
const { load } = require(path.join(__dirname, '..', 'tests', 'unit', 'load.js'));
const IB = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'render.js']);
const envLayout = IB.Renderer.envLayout;

const VIEWPORTS = [[1556, 720], [1180, 820], [960, 720], [852, 393], [720, 1556], [720, 1180], [720, 960]];
const INSETS = (portrait, notch) => !notch ? { top: 0, left: 0, right: 0, bottom: 0 }
  : portrait ? { top: 47, bottom: 34, left: 0, right: 0 } : { top: 0, bottom: 21, left: 47, right: 47 };
const AGES = [3, 4, 5, 6, 7], NS = [3, 5], SEEDS = 40, K = 1.15;

let fails = 0, checks = 0; const info = [], rows = [];
for (const [cw, ch] of VIEWPORTS) {
  const { W, H } = IB.World.logicalSize(cw, ch), portrait = H > W;
  for (const notch of [0, 47]) {
    const ins = INSETS(portrait, notch), E = envLayout(W, H, ins), sea = E.sea;
    let worst = Infinity, worstWhy = '', lowBottom = -Infinity;
    for (const age of AGES) {
      const world = new IB.World({ width: W, height: H, ins, age, seed: 1 });
      world.setViewport(W, H, ins);
      for (const n of NS) {
        const layouts = [['world', world.layout], ['n=' + n, IB.World.computeLayout(W, H, ins, {}, age, null, n, 1, false)]];
        for (const [tag, L] of layouts) {
          for (let seed = 1; seed <= SEEDS; seed++) {
            const pads = IB.World.padsFor(L, n, {}, seed);
            const top = Math.min(...pads.map(p => p.y));
            const bot = Math.max(...pads.map(p => p.y + L.cushion.h + world.cfg.bobAmp));
            const margin = top - K * L.item - sea.y0;   // ≥ 0 required
            checks++;
            if (margin < worst) { worst = margin; worstWhy = `age ${age} n ${n} ${tag} seed ${seed} item ${L.item} floeTop ${Math.round(top)}`; }
            lowBottom = Math.max(lowBottom, bot);
            const covers = pads.every(p => p.y >= sea.y0 && p.y + L.cushion.h + world.cfg.bobAmp <= sea.y1);
            if (margin < 0 || !covers) {
              fails++;
              if (fails <= 20) console.log(`FAIL ${W}x${H} ins ${notch} ${worstWhy}: horizon ${sea.y0} need ≤ ${Math.round(top - K * L.item)}${covers ? '' : ' (sea does not cover a pad)'}`);
            }
          }
        }
      }
    }
    if (lowBottom > sea.shore) info.push(`${W}x${H} ins ${notch}: lowest floe bottom ${Math.round(lowBottom)} > shore ${sea.shore} (floe overlaps the shore edge by ${Math.round(lowBottom - sea.shore)} px)`);
    rows.push(`${(W + 'x' + H).padEnd(9)} (css ${cw}x${ch}) ins ${String(notch).padStart(2)}: horizon ${sea.y0}, shore ${sea.shore}, sea y1 ${sea.y1}; min margin ${Math.round(worst)} px [${worstWhy}]; lowest floe bottom ${Math.round(lowBottom)}`);
  }
}
console.log(rows.join('\n'));
if (info.length) console.log('info:\n  ' + info.join('\n  '));
console.log(`${checks} layouts checked — ${fails ? fails + ' FAILED' : 'sea invariant OK'}`);
process.exit(fails ? 1 : 0);
