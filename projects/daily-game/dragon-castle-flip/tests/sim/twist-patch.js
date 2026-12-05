// The playtest's proposed generator change for the firefly lantern, as exact text edits of game/js/world.js.
// Report-only: the game files are never written. The sims load the patched SOURCE in a vm (lib.makeRF({worldSrc})),
// and `node tests/sim/twist-patch.js --write-patch` regenerates tests/sim/proposal.patch (a unified diff that
// `git apply` accepts from the repo root).
//
// What the edits do (docs/reports/playtest.md §3):
//  1. SUPPLY RULE (CONFIG.gen.supply): a firefly pattern is guaranteed at least every supply × comboWindow seconds
//     of travel (on EITHER surface, chosen at random), so the lantern can never die from an empty track.
//  2. Lower background density (zones[].line / arc, gen.patternEvery), scaled per difficulty (difficulty.leafK),
//     so the fireflies on the surface you happen to run on no longer keep the lantern lit by themselves: keeping ×6
//     means flipping for the patterns on the other surface / timing the flip arcs (a choice with a risk).
//  3. A shorter lantern window on Normal (6 → 5 s); Easy keeps 8 s, Hard keeps 4.5 s.
//  4. Fireflies get their own RNG stream (leafRng, like lampRng), so firefly tuning never changes a seed's hazards
//     (and before/after sims of the proposal's variants are paired track-for-track).
'use strict';
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const GAME = path.join(__dirname, '..', '..');
const WORLD = path.join(GAME, 'game', 'js', 'world.js');

const EDITS = [
  // ---- CONFIG: lantern windows (Normal / Hard shorter, Easy unchanged)
  ['      window: { easy: 8, normal: 6, hard: 4.5 }   // s  lantern timer, refilled by every catch; at 0 the multiplier\n' +
   '                            //        steps down ONE tier (never a cliff). Easy 8 s: a 4–6-year-old can miss a whole\n' +
   '                            //        pattern and still keep the lantern; Hard 4.5 s ≈ two patterns apart\n',
   '      window: { easy: 8, normal: 5, hard: 4.5 }   // s  lantern timer, refilled by every catch; at 0 the multiplier\n' +
   '                            //        steps down ONE tier (never a cliff). Easy 8 s: a 4–6-year-old can miss a whole\n' +
   '                            //        pattern and still keep the lantern; Normal 5 / Hard 4.5 s: the supply rule\n' +
   '                            //        (gen.supply) brings a pattern every ≤ ½ window, so keeping ×6 = catching them\n'],
  // ---- CONFIG: generator knobs
  ['      patternEvery: 5,      // unit   one line/cluster chance (zone.line) per this much calm track between hazards\n',
   '      patternEvery: 7,      // unit   one line/cluster chance (zone.line × difficulty.leafK) per this much calm track\n' +
   '      supply: 0.5,          // × comboWindow  SUPPLY RULE: a firefly pattern (3 in a line, else 1) passes Smidge at\n' +
   '                            //        least every supply × comboWindow s of travel (surface: difficulty.away) — so the\n' +
   '                            //        lantern never dies from an empty track, only from fireflies left behind\n' +
   '      supplyFrom: 0.6,      // × that gap  a forced pattern lands in the last 40 % of the gap (natural spacing)\n'],
  // ---- CONFIG: per-difficulty background density
  ["extra: [0.8, 2.0], catchK: 1.35, hitK: 0.6,  comboKeep: 0.5, safeStart: 3.0 },",
   "extra: [0.8, 2.0], catchK: 1.35, hitK: 0.6,  comboKeep: 0.5, safeStart: 3.0, leafK: 0.5, away: 0.5 },"],
  ["extra: [0.2, 1.1], catchK: 1.0,  hitK: 1.0,  comboKeep: 0,   safeStart: 2.0 },",
   "extra: [0.2, 1.1], catchK: 1.0,  hitK: 1.0,  comboKeep: 0,   safeStart: 2.0, leafK: 0.3, away: 0.8 },"],
  ["extra: [0.05, 0.8], catchK: 1.0, hitK: 1.05, comboKeep: 0,   safeStart: 2.0 }\n",
   "extra: [0.05, 0.8], catchK: 1.0, hitK: 1.05, comboKeep: 0,   safeStart: 2.0, leafK: 0.3, away: 0.8 }\n"],
  ['    //  safeStart = s of an empty track at the start of a run / after gotoLevel\n',
   '    //  safeStart = s of an empty track at the start of a run / after gotoLevel ·\n' +
   '    //  leafK = × the background firefly chances (zone.arc / zone.line); the supply rule tops it up ·\n' +
   '    //  away = share of supply patterns put on the surface Smidge just dodged a hazard on (costs a flip to catch)\n'],
  // ---- fireflies get their own RNG stream (like the lamps): firefly tuning never changes the hazard layout of a seed
  ["    this.lampRng = this.rng.fork('lamps');           // own stream: lamps never change the track\n",
   "    this.lampRng = this.rng.fork('lamps');           // own stream: lamps never change the track\n" +
   "    this.leafRng = this.rng.fork('leaves');          // own stream: firefly patterns never change the track either\n"],
  ['    var u = this.layout.unit, r = this.genRng, LF = CONFIG.leaf;\n', '    var u = this.layout.unit, r = this.leafRng, LF = CONFIG.leaf;\n'],
  ['    var r = this.genRng, u = this.layout.unit, Z = CONFIG.zones[p.level % 4];\n', '    var r = this.leafRng, u = this.layout.unit, Z = CONFIG.zones[p.level % 4];\n'],
  ['    var u = this.layout.unit, r = this.genRng, n = r.int(3, 5)', '    var u = this.layout.unit, r = this.leafRng, n = r.int(3, 5)'],
  ['    var u = this.layout.unit, r = this.genRng;\n', '    var u = this.layout.unit, r = this.leafRng;\n'],
  // ---- generator: density × leafK, then the supply rule
  ['    if (hz && r.chance(Z.arc)) this._arc(hz, s);              // fireflies along the flip this hazard forces\n' +
   '    var n = 1 + M.floor((e - s) / (CONFIG.gen.patternEvery * u));\n' +
   '    for (var k = 0; k < n; k++) if (r.chance(Z.line)) { if (r.chance(0.72)) this._line(s, e); else this._cluster(s, e); }\n' +
   '  };\n',
   '    var K = this.D.leafK === undefined ? 1 : this.D.leafK;    // background density per difficulty\n' +
   '    if (hz && r.chance(Z.arc * K)) this._arc(hz, s);          // fireflies along the flip this hazard forces\n' +
   '    var n = 1 + M.floor((e - s) / (CONFIG.gen.patternEvery * u));\n' +
   '    for (var k = 0; k < n; k++) if (r.chance(Z.line * K)) { if (r.chance(0.72)) this._line(s, e); else this._cluster(s, e); }\n' +
   '    this._supply(s, e);\n' +
   '  };\n' +
   '\n' +
   '  /** Supply rule (CONFIG.gen.supply, MECHANICS §7): no stretch longer than supply × comboWindow seconds of travel\n' +
   '   *  without a firefly. Looks at the furthest firefly so far and, while the next one is due inside [s, e], drops a\n' +
   '   *  short line of 3 (else a single firefly) on a clear surface in the last (1 − supplyFrom) of the gap. With chance\n' +
   '   *  difficulty.away it goes on the surface Smidge just dodged a hazard on (catching it costs a flip), else random. */\n' +
   '  World.prototype._supply = function (s, e) {\n' +
   '    var Gs = CONFIG.gen.supply, last = -Infinity, xs = [], i, guard = 0;\n' +
   '    if (!Gs || e <= s) return;\n' +
   '    for (i = this.leaves.length - 1; i >= 0 && i >= this.leaves.length - 60; i--) {\n' +
   '      var bx = this.leaves[i].baseX;\n' +
   '      if (bx < s) last = M.max(last, bx); else xs.push(bx);   // before the stretch / placed in it just now\n' +
   '    }\n' +
   '    if (!isFinite(last)) last = s;\n' +
   '    xs.sort(function (p, q) { return p - q; });\n' +
   '    xs.push(Infinity);                                         // the stretch end: fill only what is already due\n' +
   '    for (i = 0; i < xs.length; i++) {\n' +
   '      while (guard++ < 40) {\n' +
   '        var G = Gs * this.comboWindow * this.speedTarget(M.max(last, s));\n' +
   '        if (last + G > M.min(xs[i], e)) break;                 // the next firefly is close enough\n' +
   '        var a = M.max(s, last + CONFIG.gen.supplyFrom * G), b = M.min(e, M.max(a, last + G));\n' +
   '        var x = this._supplyAt(a, b, e);\n' +
   '        last = x === null ? b : x;                             // no room here (rare): try again further on\n' +
   '      }\n' +
   '      if (isFinite(xs[i])) last = M.max(last, xs[i]);\n' +
   '    }\n' +
   '  };\n' +
   '  /** One supply pattern starting in [a, b] (must end before e): 3 in a line, else 1; → furthest x placed | null. */\n' +
   '  World.prototype._supplyAt = function (a, b, e) {\n' +
   '    var u = this.layout.unit, r = this.leafRng, sp = CONFIG.leaf.spacing * u, pad = 0.3 * u;\n' +
   '    var away = this.D.away === undefined ? 0 : this.D.away;\n' +
   '    for (var n = 3; n >= 1; n -= 2) {\n' +
   '      for (var tries = 0; tries < 6; tries++) {\n' +
   '        var x = r.range(a, b), first = r.chance(away) ? this._awaySide(x) : (r.chance(0.5) ? \'floor\' : \'ceil\');\n' +
   '        var len = (n - 1) * sp;\n' +
   '        if (x + len + pad > e) continue;\n' +
   '        for (var t = 0; t < 2; t++) {\n' +
   '          var side = t ? opp(first) : first, y = this.standY(side), ok = this.clearRange(side, x - pad, x + len + pad), i;\n' +
   '          for (i = 0; i < n && ok; i++) ok = this._leafOk(x + i * sp, y);\n' +
   '          if (!ok) continue;\n' +
   '          var kind = this._nextKind();\n' +
   '          for (i = 0; i < n; i++) this._addLeaf(x + i * sp, y, kind);\n' +
   '          return x + len;\n' +
   '        }\n' +
   '      }\n' +
   '    }\n' +
   '    return null;\n' +
   '  };\n' +
   '  /** The surface of the last hazard that ends before x: Smidge had to dodge it, so he runs on the OTHER one —\n' +
   '   *  a firefly placed here costs a flip ("in the hazard\'s shadow"). */\n' +
   '  World.prototype._awaySide = function (x) {\n' +
   '    for (var i = this.hazards.length - 1; i >= 0; i--) if (this.hazards[i].x1 <= x) return this.hazards[i].side;\n' +
   '    return \'ceil\';\n' +
   '  };\n']
];

function patchedSource(src) {
  src = src || fs.readFileSync(WORLD, 'utf8');
  for (const [a, b] of EDITS) {
    const i = src.indexOf(a);
    if (i < 0 || src.indexOf(a, i + 1) >= 0) throw new Error('edit anchor not found exactly once: ' + a.slice(0, 80));
    src = src.slice(0, i) + b + src.slice(i + a.length);
  }
  return src;
}

/** The same edits as CONFIG overrides only — none (the code part can't be expressed as CONFIG). Base values for
 *  sweeps that keep the new code but vary knobs: */
const PROPOSAL_CFG = {
  combo: { window: { easy: 8, normal: 5, hard: 4.5 } },
  gen: { patternEvery: 7, supply: 0.5, supplyFrom: 0.6 },
  difficulty: { easy: { leafK: 0.5, away: 0.5 }, normal: { leafK: 0.3, away: 0.8 }, hard: { leafK: 0.3, away: 0.8 } }
};

module.exports = { patchedSource, PROPOSAL_CFG, EDITS };

if (require.main === module && process.argv.includes('--write-patch')) {
  const os = require('os');
  const repo = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: GAME }).toString().trim();
  const rel = path.relative(repo, WORLD);
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'dcf-'));
  const out = path.join(tmp, 'world.js');
  fs.writeFileSync(out, patchedSource());
  let diff = '';
  try { execFileSync('diff', ['-u', WORLD, out]); } catch (e) { diff = e.stdout.toString(); }
  const lines = diff.split('\n');
  lines[0] = '--- a/' + rel; lines[1] = '+++ b/' + rel;
  const txt = 'diff --git a/' + rel + ' b/' + rel + '\n' + lines.join('\n');
  fs.writeFileSync(path.join(__dirname, 'proposal.patch'), txt);
  console.log('wrote tests/sim/proposal.patch (' + lines.length + ' lines) for ' + rel);
}
