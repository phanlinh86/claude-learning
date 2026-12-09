// Fizz's Candy Planets — the playtest's recommended patch, as data the sims load (report-only: game/ is never touched;
// `src` entries are exact replacements applied to an in-memory copy of game/js/world.js by tests/sim/lib.js).
// Empty for now: the forked growth patches (MIST_CAP, RAIN_KEEP, …) were folded in or removed with the growth twist.
'use strict';

const SRC = {};
const DATA = {
  // examples for tune.js
  vexp0: { CONFIG: { VEXP: 0 } },
  vexp35: { CONFIG: { VEXP: 0.35 } },
  gentler: { LEVELS: [null, { g: 0.7 }, { g: 1.2 }, null] },
  stronger: { LEVELS: [null, { g: 0.5 }, { g: 1.45 }, null] }
};

function combine(parts) {
  const p = { CONFIG: {}, DIFF: {}, LEVELS: [], src: [] };
  for (const x of parts) {
    if (Array.isArray(x)) { p.src = p.src.concat(x); continue; }
    if (x.CONFIG) Object.assign(p.CONFIG, x.CONFIG);
    if (x.DIFF) for (const d in x.DIFF) p.DIFF[d] = Object.assign(p.DIFF[d] || {}, x.DIFF[d]);
    if (x.LEVELS) x.LEVELS.forEach((o, i) => { if (o) p.LEVELS[i] = Object.assign(p.LEVELS[i] || {}, o); });
  }
  return p;
}

const PATCH = combine([]);
module.exports = { PATCH, SRC, DATA, combine };
