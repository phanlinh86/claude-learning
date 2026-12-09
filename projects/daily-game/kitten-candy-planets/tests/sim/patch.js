// Fizz's Candy Planets — the playtest's recommended patch, as data the sims load (report-only: game/ is never touched;
// `src` entries are exact replacements applied to an in-memory copy of game/js/world.js by tests/sim/lib.js).
// PATCH = the playtest's recommendation (docs/reports/playtest.md).
'use strict';

const SRC = {};
const DATA = {
  // examples for tune.js
  vexp0: { CONFIG: { VEXP: 0 } },
  vexp35: { CONFIG: { VEXP: 0.35 } },
  gentler: { LEVELS: [null, { g: 0.7 }, { g: 1.2 }, null] },
  stronger: { LEVELS: [null, { g: 0.5 }, { g: 1.45 }, null] },
  // playtest candidates (docs/reports/playtest.md)
  spr18: { LEVELS: [{ hw: 1.8 }, null, null, null] },
  spr20: { LEVELS: [{ hw: 2.0 }, null, null, null] },
  easyH6: { DIFF: { easy: { hearts: 6 } } },
  easyHE10: { DIFF: { easy: { heartEvery: 10 } } },
  easyHE8: { DIFF: { easy: { heartEvery: 8 } } },
  easyMet: { DIFF: { easy: { meteorK: -1 } } },
  easyMetSlow: { DIFF: { easy: { meteorSpeedK: 0.5 } } },
  norm9: { DIFF: { normal: { landings: 9 } } },
  norm10: { DIFF: { normal: { landings: 10 } } },
  easyHw16: { DIFF: { easy: { hwK: 1.6 } } },
  easyHw15: { DIFF: { easy: { hwK: 1.5 } } },
  easy7: { DIFF: { easy: { landings: 7 } } }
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

// recommended (playtest 2026-12-09): kid-safe Easy + Normal pacing
const PATCH = combine([DATA.spr18, DATA.easyH6, DATA.easyMet, DATA.easyHE8, DATA.norm9]);
module.exports = { PATCH, SRC, DATA, combine };
