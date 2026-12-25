// Tinker's Puddle Fling — high-speed playtest (report-only: never edits game/).
//   node tests/sim/playtest.js [section ...] [--patch] [--after] [--n=K]
// sections: bots humans first gravity reach preview exploits pacing (default: all)
// --after runs only the patched game. --patch runs each section on the current game AND on the recommended patch
// (tests/sim/patch.js): before → after.
'use strict';
const L = require('./lib.js');
const { PATCH } = require('./patch.js');
const { variant, play, MODELS, Human, BotPlayer, estLanding, pullAt, q, mean, pct, f, table, DEG } = L;

const args = process.argv.slice(2);
const N = +((args.find(a => a.startsWith('--n=')) || '').slice(4)) || 1;
let secs = args.filter(a => !a.startsWith('--'));
if (!secs.length || secs.includes('all')) secs = ['bots', 'humans', 'first', 'gravity', 'reach', 'preview', 'exploits', 'pacing'];
const VARS = args.includes('--after') ? [['after', PATCH]] : args.includes('--patch') ? [['before', {}], ['after', PATCH]] : [['current', {}]];
const DIFFS = ['easy', 'normal', 'hard'];
const ZN = ['sprinkle', 'gumdrop', 'cocoa', 'nebula'];
const out = s => process.stdout.write(s + '\n');
const mkH = name => (F, w, s) => new Human(F, w, MODELS[name], s);
const mkB = skill => (F, w, s) => new BotPlayer(F, w, skill, s);

function runs(PGF, n, o) { const r = []; for (let s = 1; s <= n; s++) r.push(play(PGF, Object.assign({ seed: 1000 + s }, o))); return r; }
function summ(rs) {
  const sh = rs.flatMap(r => r.shots), land = sh.filter(s => s.type === 'land').length;
  const fp = rs.map(r => r.firstPoint).filter(x => x !== null);
  const lvT = rs.flatMap(r => r.levels.filter(l => l.level < 4).map(l => l.t));
  const zone = [0, 1, 2, 3].map(z => { const a = sh.filter(s => s.zone === z && s.type !== 'flop'); return a.length >= 10 ? pct(a.filter(s => s.type === 'land').length, a.length) : '—'; });
  const bad = rs.flatMap(r => r.bad);
  return { T: rs.map(r => r.t), S: rs.map(r => r.score), lv: rs.map(r => r.level), land: land / Math.max(1, sh.filter(s => s.type !== 'flop').length),
    flop: sh.filter(s => s.type === 'flop').length / Math.max(1, sh.length), fp, lvT, zone, bad, capped: rs.filter(r => !r.over).length, n: rs.length,
    gain: mean(rs.map(r => r.hearts.gained)) };
}
const tri = a => f(q(a, 0.1)) + ' / ' + f(q(a, 0.5)) + ' / ' + f(q(a, 0.9));

// ---------------- sections ----------------
const S = {};

S.bots = (PGF, tag) => {
  out('\n### Bots (' + tag + ') — mortal games, cap 900 s, ' + 12 * N + ' seeds each');
  const rows = [];
  for (const sk of [1, 0.85, 0.6]) for (const d of DIFFS) {
    const s = summ(runs(PGF, 12 * N, { diff: d, maxT: 900, mk: mkB(sk) }));
    rows.push([sk, d, (100 * s.land).toFixed(0) + ' %', s.zone.join(' / '), tri(s.T) + (s.capped ? ' (' + s.capped + ' capped)' : ''), tri(s.S), f(q(s.lv, 0.5)),
      f(q(s.lvT, 0.5)), f(q(s.fp, 0.5), 1), s.bad.length]);
  }
  out(table(['skill', 'diff', 'land', 'land spr/gum/coc/neb', 'survive s p10/50/90', 'score p10/50/90', 'level med', 's/planet med', '1st pt s', 'bad'], rows));
};

S.humans = (PGF, tag) => {
  out('\n### Human models (' + tag + ') — mortal games, cap 900 s');
  const rows = [];
  for (const name of ['kid', 'kid4', 'adult', 'spam', 'blind']) for (const d of DIFFS) {
    const s = summ(runs(PGF, 14 * N, { diff: d, maxT: 900, mk: mkH(name) }));
    const ppm = mean(s.S.map((x, i) => 60 * x / s.T[i]));
    rows.push([name, d, (100 * s.land).toFixed(0) + ' %', s.zone.join(' / '), tri(s.T) + (s.capped ? ' (' + s.capped + ' cap)' : ''), tri(s.S), f(ppm),
      f(q(s.lv, 0.5)), f(q(s.lvT, 0.5)), f(q(s.fp, 0.5), 1), (100 * s.flop).toFixed(0) + ' %', s.bad.length]);
  }
  out(table(['model', 'diff', 'land', 'land spr/gum/coc/neb', 'survive s p10/50/90', 'score p10/50/90', 'pts/min', 'level med', 's/planet', '1st pt s', 'flops', 'bad'], rows));
};

S.first = (PGF, tag) => {
  out('\n### Sprinkle Moon for a 5–6-year-old (' + tag + ') — kid models, first planet only');
  const rows = [];
  for (const name of ['kid', 'kid4']) for (const d of ['easy', 'normal']) {
    const rs = runs(PGF, 60 * N, { diff: d, maxT: 600, untilLevel: 1, mk: mkH(name) });
    const done = rs.filter(r => r.level >= 1), dead = rs.filter(r => r.over);
    const by = [0, 1, 2, 3, 4, 5].map(i => { const a = rs.map(r => r.shots.filter(s => s.type !== 'flop')[i]).filter(Boolean); return a.length ? pct(a.filter(s => s.type === 'land').length, a.length) : '—'; });
    const lost = rs.map(r => r.hearts.lost - r.hearts.gained);
    rows.push([name, d, pct(done.length, rs.length), pct(dead.length, rs.length), f(q(done.map(r => r.t), 0.5)) + ' (' + f(q(done.map(r => r.t), 0.9)) + ')',
      by.join(' / '), f(mean(lost), 1), f(q(rs.map(r => r.firstPoint || 999), 0.5), 1)]);
  }
  out(table(['model', 'diff', 'finishes planet 1', 'game over on planet 1', 'time to finish med (p90) s', 'land shot 1/2/3/4/5/6', 'net hearts lost', '1st point s'], rows));
};

S.gravity = (PGF, tag) => {
  const W = PGF.World, C = W.CONFIG;
  out('\n### Gravity twist (' + tag + ') — per planet: g, launch speed, pull & flight time to a mid pad (x 10.5, 45°), flight time in play, landing rates');
  const rows = [];
  for (let lv = 0; lv < 8; lv++) {
    const gK = W.levelGK(lv), s = W.solveSpeed(45 * DEG, 10.5, C.DOCK_TOP, gK);
    // in play: immortal adult + bot 0.85 starting on this planet, until it changes
    const cells = [['adult', mkH('adult')], ['kid', mkH('kid')], ['blind', mkH('blind')], ['bot .85', mkB(0.85)]].map(([nm, mk]) => {
      const rs = runs(PGF, 8 * N, { diff: 'normal', level: lv, maxT: 240, immortal: true, untilLevel: lv + 1, mk });
      const sh = rs.flatMap(r => r.shots).filter(x => x.type !== 'flop' && x.level === lv);
      return pct(sh.filter(x => x.type === 'land').length, sh.length);
    });
    const ft = runs(PGF, 6 * N, { diff: 'normal', level: lv, maxT: 120, immortal: true, untilLevel: lv + 1, mk: mkB(1) }).flatMap(r => r.shots).map(x => x.flightT);
    rows.push([lv + ' ' + ZN[lv % 4], f(gK, 2) + ' (' + W.LEVELS[lv % 4].gravName + ')', f(C.G * gK, 2), f(W.vmaxFor(gK), 2), f(Math.hypot(s.pull.x, s.pull.y), 2), f(s.T, 2),
      f(q(ft, 0.5), 2)].concat(cells));
  }
  out(table(['level', 'gK', 'g u/s²', 'VMAX_eff', 'pull to x 10.5', 'T to x 10.5 s', 'bot flight med s', 'adult land', 'kid land', 'blind (prev-planet aim) land', 'bot .85 land'], rows));
};

S.reach = (PGF, tag) => {
  const W = PGF.World, C = W.CONFIG;
  out('\n### Reach and shell arcs (' + tag + ')');
  const rows = [];
  for (const d of DIFFS) for (let lv = 0; lv < 8; lv++) {
    const w = new W({ seed: 1, difficulty: d, level: lv }), P = w.P;
    let best = -1e9, minR = -1e9;
    for (let a = 15; a <= 80; a++) for (const Lp of [C.PULL_MAX, C.PULL_MIN]) {
      const ang = a * DEG, p = { x: -Math.cos(ang) * Lp, y: Math.max(-Math.sin(ang) * Lp, -C.PULL_DOWN) }, v = W.launchVelocity(p.x, p.y, P.gK);
      const r = W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, C.DOCK_TOP, P.g);
      if (Lp === C.PULL_MAX) best = Math.max(best, r.x); else minR = Math.max(minR, r.x);
    }
    const near = W.solveSpeed(45 * DEG, P.xmin, C.DOCK_TOP, P.gK), far = W.solveSpeed(45 * DEG, P.xmax, C.DOCK_TOP, P.gK);
    rows.push([d, lv + ' ' + P.key, f(P.gK, 2), f(P.xmin, 1) + '–' + f(P.xmax, 1), f(best, 1), f(minR, 1), f(Math.hypot(near.pull.x, near.pull.y), 2) + ' / ' + f(Math.hypot(far.pull.x, far.pull.y), 2)]);
  }
  out(table(['diff', 'level', 'gK', 'pad centre range', 'full-pull reach (pad top)', 'min-pull reach', 'pull near / far pad at 45°'], rows));
  const rows2 = [];
  for (const d of ['easy', 'hard']) {
    let fb = 0, n = 0, perfect = 0, perfectLate = 0, nf = 0, bump = 0, nm = 0;
    for (let seed = 1; seed <= 40 * N; seed++) for (let lv = 0; lv < 8; lv++) {
      const w = new W({ seed: seed * 10 + lv, difficulty: d, level: lv }); n++;
      if (!w.shells.length) { fb++; continue; }
      const sol = w.solution, arc = w.shells.filter(l => !l.bonus).length; nf += arc;
      const ctx = w._ctxCopy(null, true); ctx.cloudlets = [];
      const p1 = w._simulate(ctx, sol.pull, sol.wait), p2 = w.predictShot(sol.pull, 4);
      if (p1.type === 'land' && p1.shells >= arc) perfect++;
      if (p2.type === 'land' && p2.shells >= arc) perfectLate++;
      if (w.cloudlets.length) { nm++; if (w.predictShot(sol.pull, sol.wait).bumps) bump++; }
    }
    rows2.push([d, pct(fb, n), f(nf / Math.max(1, n - fb), 1), pct(perfect, n - fb), pct(perfectLate, n - fb), pct(bump, nm)]);
  }
  out(table(['diff', 'shots with NO shells (fallback)', 'arc shells/shot', 'solution collects all + lands (parked pad)', 'same pull released at 4 s, drifting pad', 'solution bumps a cloudlet'], rows2));
};

S.preview = (PGF, tag) => {
  const W = PGF.World, C = W.CONFIG;
  out('\n### Is the preview misleading? (' + tag + ') — random pulls that land 7–15 u, |estimated − true landing| in u');
  const rows = [];
  for (const d of ['easy', 'hard']) for (let z = 0; z < 4; z++) {
    const errN = [], errF = [], seenA = [];
    const r = new PGF.RNG(z * 100 + 7);
    for (let i = 0; i < 120 * N; i++) {
      const w = new W({ seed: i + 1, difficulty: d, level: z }); w.shells = [];
      const pull = pullAt(r.range(30, 60) * DEG, r.range(0.6, 1.8));
      const v = w.launchVelocity(pull.x, pull.y), bl = W.bodyLand(C.SLING.x + pull.x, C.SLING.y + pull.y, v.vx, v.vy, C.DOCK_TOP, w.gravity());
      if (bl.x < 7 || bl.x > 15) continue;
      w.cloudlets = []; w.dock.hw = 100; w.dock.amp = 0;   // an endless pad: the dots stop exactly at pad height
      const a = estLanding(PGF, w, pull, 'naive'), b = estLanding(PGF, w, pull, 'fit');
      errN.push(Math.abs(a.x - bl.x)); errF.push(Math.abs(b.x - bl.x)); seenA.push(a.seen ? 1 : 0);
    }
    rows.push([d, ZN[z], f(new W({ seed: 1, difficulty: d, level: z }).P.preview), pct(seenA.filter(x => x).length, seenA.length),
      f(mean(errN), 2) + ' (p90 ' + f(q(errN, 0.9), 2) + ')', f(mean(errF), 2)]);
  }
  out(table(['diff', 'planet', 'dots', 'landing visible', 'normal-g extrapolation error (kid)', 'curvature-fit error (adult)'], rows));
};

S.exploits = (PGF, tag) => {
  out('\n### Exploits (' + tag + ')');
  const rows = [];
  const noPuff = Object.assign({}, MODELS.adult, { smart: 0 }), spamAdult = Object.assign({}, MODELS.adult, { smart: 0, spam: true });
  for (const d of DIFFS) {
    const c = [['adult (smart zoom)', mkH('adult')], ['adult, never zooms', (F, w, s) => new Human(F, w, noPuff, s)], ['adult + zoom spam', (F, w, s) => new Human(F, w, spamAdult, s)],
      ['spam model', mkH('spam')]].map(([nm, mk]) => { const s = summ(runs(PGF, 12 * N, { diff: d, mk, immortal: true, maxT: 600 })); return nm + ': ' + (100 * s.land).toFixed(0) + ' %'; });
    rows.push([d].concat(c));
  }
  out('Zoom use (immortal 600 s; landing rate)');
  out(table(['diff', 'a', 'b', 'c', 'd'], rows));
  // flop farming is pointless now (no growth): a flop just retries the same shot
  const C = PGF.World.CONFIG;
  out('Flop on the hill = free retry of the same shot, no reward (nothing grows). Zoom lift ' + f(C.PUFF_VY * C.PUFF_VY / (2 * C.G), 2) + ' u on every planet.');
};

S.pacing = (PGF, tag) => {
  out('\n### Planet pacing (' + tag + ') — immortal, 720 s, s per planet (median, p10–p90) and shots per planet');
  const rows = [];
  for (const [nm, mk] of [['kid', mkH('kid')], ['kid4', mkH('kid4')], ['adult', mkH('adult')], ['bot 0.85', mkB(0.85)], ['bot 0.6', mkB(0.6)]]) for (const d of DIFFS) {
    const rs = runs(PGF, 10 * N, { diff: d, maxT: 720, immortal: true, mk });
    const cells = [0, 1, 2, 3].map(z => { const a = rs.flatMap(r => r.levels.filter(l => l.level % 4 === z)); return a.length ? f(q(a.map(x => x.t), 0.5)) + ' (' + f(q(a.map(x => x.t), 0.1)) + '–' + f(q(a.map(x => x.t), 0.9)) + ', ' + f(mean(a.map(x => x.shots)), 1) + ' sh)' : '—'; });
    rows.push([nm, d].concat(cells));
  }
  out(table(['player', 'diff'].concat(ZN), rows));
};

for (const sec of secs) for (const [tag, p] of VARS) {
  const PGF = variant(p); PGF.__patch = p;
  const t0 = Date.now();
  if (!S[sec]) { process.stderr.write('unknown section ' + sec + '\n'); continue; }
  S[sec](PGF, tag);
  process.stderr.write(sec + ' ' + tag + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s\n');
}
