// Tinker's Puddle Fling — tuning re-simulation (report-only): runs one floor at a time for a model with runtime patches.
//   node tests/sim/tune.js <job> [--n=K]
// jobs: miss (why kids miss on Easy pond/roof), roof (candidate Easy patches), umbrella (tap-spam candidates)
'use strict';
const L = require('./lib.js');
const { variant, play, MODELS, Human, BotPlayer, q, mean, pct, f, table } = L;
const args = process.argv.slice(2);
const N = +((args.find(a => a.startsWith('--n=')) || '').slice(4)) || 1;
const job = args.filter(a => !a.startsWith('--'))[0] || 'roof';
const out = s => process.stdout.write(s + '\n');
const mkH = m => (F, w, s) => new Human(F, w, typeof m === 'string' ? MODELS[m] : m, s);
const mkB = sk => (F, w, s) => new BotPlayer(F, w, sk, s);

/** play floor `lv` only (start there, stop when it is cleared), immortal; returns {t (median s), land, bumps/shot, short/long misses} */
function floor(PGF, lv, diff, mk, n) {
  const T = [], sh = [];
  let bumps = 0;
  for (let s = 1; s <= n; s++) {
    const r = play(PGF, { seed: 3000 + s, diff, level: lv, untilLevel: lv + 1, immortal: true, maxT: 600, mk, hook: (w, e) => {
      if (e.type === 'bump') bumps++;
      if (e.type === 'plop') sh.push(w.tinker.x < w.dock.x ? 'short' : 'long');
      if (e.type === 'land') sh.push('land');
    } });
    T.push(r.level > lv ? r.t : 600);
  }
  const land = sh.filter(x => x === 'land').length;
  return { t: q(T, 0.5), t90: q(T, 0.9), land: land / sh.length, short: sh.filter(x => x === 'short').length / sh.length,
    long: sh.filter(x => x === 'long').length / sh.length, bumps: bumps / sh.length, shots: sh.length / n };
}
const cell = r => f(r.t) + ' s (p90 ' + f(r.t90) + '), land ' + f(100 * r.land) + ' %';

/** the best fixed Easy-roof pull from extra.js exploits (27.5°, 1.20) */
class FixedPullP {
  constructor(F, w) { this.w = w; this.t = 0; const a = 27.5 * Math.PI / 180; this.p = { x: -Math.cos(a) * 1.2, y: -Math.sin(a) * 1.2 }; }
  step(dt) { const w = this.w; if (w.phase === 'aim') { this.t += dt; w.aim(this.p.x, this.p.y); if (this.t > 1) { w.release(); this.t = 0; } } }
}

const PATCH = {
  base: {},
  noRoofCloud: { DIFF: { easy: { cloudletK: -2 } } },
  easyAmp03: { DIFF: { easy: { ampK: 0.3 } } },
  roofHw13: { LEVELS: [null, null, null, { hw: 1.3 }] },
  pondRoofHw: { LEVELS: [null, null, { hw: 1.45 }, { hw: 1.3 }] },
  easyHw155: { DIFF: { easy: { hwK: 1.55 } } },
  combo: { DIFF: { easy: { ampK: 0.3, hwK: 1.55 } } },
  combo2: { DIFF: { easy: { ampK: 0.3 } }, LEVELS: [null, null, { hw: 1.45 }, { hw: 1.3 }] },
  combo3: { DIFF: { easy: { ampK: 0.3, cloudletK: -2 } }, LEVELS: [null, null, null, { hw: 1.3 }] },
  E1: { DIFF: { easy: { hwK: 1.5 } } },
  E2: { DIFF: { easy: { hwK: 1.5, cloudletK: -2 } } },
  E3: { DIFF: { easy: { cloudletK: -2 } } },
  gate0: { src: [['world.js', 'if (n.vy > vy) return false;', 'if (n.vy > 0) return false;'], ['world.js', '!puffed && ft >= puffAt && f.vy <= pv', '!puffed && ft >= puffAt && f.vy <= 0']] },
  gate0vy24: { CONFIG: { PUFF_VY: 2.4 }, src: [['world.js', 'if (n.vy > vy) return false;', 'if (n.vy > 0) return false;'], ['world.js', '!puffed && ft >= puffAt && f.vy <= pv', '!puffed && ft >= puffAt && f.vy <= 0']] },
  normal10: { DIFF: { normal: { landings: 10 } } },
  puffDrag16: { CONFIG: { PUFF_DRAG: 1.6 } },
  puffVy26: { CONFIG: { PUFF_VY: 2.6 } },
  puffVy26d12: { CONFIG: { PUFF_VY: 2.6, PUFF_DRAG: 1.2 } },
  puffT03: { CONFIG: { PUFF_T: 0.3, PUFF_DRAG: 1.6 } },
};
const pick = (args.find(a => a.startsWith('--p=')) || '').slice(4).split(',').filter(Boolean);

if (job === 'miss' || job === 'roof') {
  const names = pick.length ? pick : (job === 'miss' ? ['base'] : ['base', 'noRoofCloud', 'easyAmp03', 'roofHw13', 'easyHw155', 'combo', 'combo2', 'combo3']);
  const rows = [];
  for (const nm of names) {
    const PGF = variant(PATCH[nm]);
    const cells = [];
    for (const [mn, mk] of [['kid', mkH('kid')], ['kid4', mkH('kid4')]]) for (const lv of [1, 2, 3]) {
      const r = floor(PGF, lv, 'easy', mk, 12 * N);
      cells.push(job === 'miss' ? mn + ' L' + lv + ': ' + cell(r) + ', short ' + f(100 * r.short) + ' % / long ' + f(100 * r.long) + ' %, bumps/shot ' + f(r.bumps, 2) : cell(r));
    }
    // guard: Normal/Hard adult on the roof (patches on LEVELS touch every difficulty)
    const an = floor(PGF, 3, 'normal', mkH('adult'), 8 * N), ah = floor(PGF, 3, 'hard', mkH('adult'), 8 * N);
    const fx = floor(PGF, 3, 'easy', (F, w) => new FixedPullP(F, w), 8 * N);
    rows.push([nm].concat(cells, [cell(an), cell(ah), f(100 * fx.land) + ' %']));
  }
  out(table(['patch', 'kid fern', 'kid pond', 'kid roof', 'kid4 fern', 'kid4 pond', 'kid4 roof', 'adult Normal roof', 'adult Hard roof', 'fixed-pull Easy roof land'], rows));
}

if (job === 'umbrella') {
  const names = pick.length ? pick : ['base', 'puffDrag16', 'puffVy26', 'puffVy26d12', 'puffT03'];
  const kidSpam = Object.assign({}, MODELS.kid4, { tap: 0, spam: true }), kidNo = Object.assign({}, MODELS.kid4, { tap: 0 });
  const adNo = Object.assign({}, MODELS.adult, { smart: 0 }), adSmart = Object.assign({}, MODELS.adult, { smart: 1 }), adSpam = Object.assign({}, MODELS.adult, { smart: 0, spam: true });
  const rows = [];
  for (const nm of names) {
    const PGF = variant(PATCH[nm]);
    const c = [];
    for (const [d, lv, mk] of [['easy', 1, mkH(kidNo)], ['easy', 1, mkH(kidSpam)], ['easy', 3, mkH(kidNo)], ['easy', 3, mkH(kidSpam)],
      ['normal', 2, mkH(adNo)], ['normal', 2, mkH(adSmart)], ['normal', 2, mkH(adSpam)], ['normal', 3, mkH(adNo)], ['normal', 3, mkH(adSmart)], ['normal', 3, mkH(adSpam)], ['normal', 3, mkB(0.85)]])
      c.push(f(100 * floor(PGF, lv, d, mk, 8 * N).land) + ' %');
    rows.push([nm].concat(c));
  }
  out(table(['patch', 'kid4 Easy fern: never taps', 'taps spam', 'kid4 Easy roof: never', 'spam', 'adult Normal pond: never', 'smart', 'spam', 'adult Normal roof: never', 'smart', 'spam', 'bot 0.85 Normal roof'], rows));
}
