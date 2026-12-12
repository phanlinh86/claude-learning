// CONFIG variants tested by tests/sim/playtest.js / sweep.js. Each is patched into a fresh in-memory copy of world.js
// (overrides = deep-merge into CONFIG; worldSrc = a source-patched copy). game/js/world.js on disk is never changed.
'use strict';
const fs = require('fs');
const path = require('path');
const SRC = () => fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'world.js'), 'utf8');

/** Floating things are popped by the growing tower only if their ANCHOR (where they are heading: camTarget + sy)
 *  is below the new top, not their lagged position — so an uncaught magnet/cupcake survives a landing elsewhere. */
function floatFix() {
  let s = SRC();
  const a = 'if (m.y > this.tower.topY - m.r) this._magnetPop(m);';
  const b = "if (c.y > this.tower.topY - c.r) { c.state = 'gone'; }";
  if (!s.includes(a) || !s.includes(b)) throw new Error('floatFix: anchor lines not found');
  s = s.replace(a, 'if (this._camTarget() + m.sy > this.tower.topY - m.r) this._magnetPop(m);');
  s = s.replace(b, "if (this._camTarget() + c.sy > this.tower.topY - c.r) { c.state = 'gone'; }");
  return s;
}

module.exports = {
  slow:      { overrides: { difficulty: { easy: { swing: 0.45 } } } },
  wide:      { overrides: { difficulty: { easy: { crate: 1.6 } } } },
  magEasy:   { overrides: { difficulty: { easy: { magnetEvery: 0.4 } } } },
  hearts6:   { overrides: { difficulty: { easy: { hearts: 6 } } } },
  inherit:   { overrides: { difficulty: { easy: { inherit: 0.3 } } } },
  floatFix:  { worldSrc: floatFix },
  // combined proposals
  P1: { overrides: { difficulty: { easy: { swing: 0.45, hearts: 6, magnetEvery: 0.4 } } } },
  P2: { overrides: { difficulty: { easy: { swing: 0.45, hearts: 6, magnetEvery: 0.4, crate: 1.6 } } } },
  P3: { overrides: { difficulty: { easy: { swing: 0.45, hearts: 6, magnetEvery: 0.4 } } }, worldSrc: floatFix }
};
