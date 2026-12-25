// Tinker's Puddle Fling — high-speed playtest (report-only: never edits game/).
//   node tests/sim/playtest.js [section ...] [--n=K]     (all sections ≈ 15 CPU-min; run sections in parallel, --n=2 doubles the seeds)
// sections: bots humans first magnet floors reach preview exploits (default: all)
// Bots (PGF.Bot at 3 skills) × difficulties and human models (kid ≈ 5–6, kid4 ≈ 4, adult, spam, blind) from lib.js;
// every game is played at 60 fps simulated time, as fast as node runs. Reports landing rate per floor, seconds per
// floor, magnet pickups per game, shells per flight with / without the magnet.
'use strict';
const L = require('./lib.js');
const { variant, play, MODELS, Human, BotPlayer, estLanding, pullAt, q, mean, pct, f, table, DEG } = L;

const args = process.argv.slice(2);
const N = +((args.find(a => a.startsWith('--n=')) || '').slice(4)) || 1;
let secs = args.filter(a => !a.startsWith('--'));
if (!secs.length || secs.includes('all')) secs = ['bots', 'humans', 'first', 'magnet', 'floors', 'reach', 'preview', 'exploits'];
const DIFFS = ['easy', 'normal', 'hard'];
const ZN = ['shed', 'fern', 'pond', 'roof'];
const out = s => process.stdout.write(s + '\n');
const mkH = name => (F, w, s) => new Human(F, w, MODELS[name], s);
const mkB = skill => (F, w, s) => new BotPlayer(F, w, skill, s);

function runs(PGF, n, o) { const r = []; for (let s = 1; s <= n; s++) r.push(play(PGF, Object.assign({ seed: 1000 + s }, o))); return r; }
function summ(rs) {
  const sh = rs.flatMap(r => r.shots), real = sh.filter(s => s.type !== 'flop'), land = real.filter(s => s.type === 'land').length;
  const fp = rs.map(r => r.firstPoint).filter(x => x !== null);
  const lvT = [0, 1, 2, 3].map(z => rs.flatMap(r => r.levels.filter(l => l.level === z).map(l => l.t)));
  const zone = [0, 1, 2, 3].map(z => { const a = real.filter(s => s.zone === z); return a.length >= 10 ? pct(a.filter(s => s.type === 'land').length, a.length) : '—'; });
  const magSh = real.filter(s => s.mag), plain = real.filter(s => !s.mag);
  return { T: rs.map(r => r.t), S: rs.map(r => r.score), lv: rs.map(r => r.level), land: land / Math.max(1, real.length),
    flop: sh.filter(s => s.type === 'flop').length / Math.max(1, sh.length), fp, lvT, zone, bad: rs.flatMap(r => r.bad), capped: rs.filter(r => !r.over).length,
    n: rs.length, magnets: rs.map(r => r.stats.magnets), perMin: mean(rs.map(r => 60 * r.stats.magnets / Math.max(1, r.t))),
    shMag: mean(magSh.map(s => s.shells)), shPlain: mean(plain.map(s => s.shells)), pulled: mean(magSh.map(s => s.pulled)), magFrac: magSh.length / Math.max(1, real.length),
    bubbleTake: (() => { const b = sh.filter(s => s.bubble); return b.length ? pct(b.filter(s => s.mag).length, b.length) : '—'; })(),
    gain: mean(rs.map(r => r.hearts.gained)) };
}
const tri = a => f(q(a, 0.1)) + ' / ' + f(q(a, 0.5)) + ' / ' + f(q(a, 0.9));

const S = {};

S.bots = PGF => {
  out('\n### Bots — mortal games, cap 900 s, ' + 6 * N + ' seeds each');
  const rows = [];
  for (const sk of [1, 0.85, 0.6]) for (const d of DIFFS) {
    const s = summ(runs(PGF, 6 * N, { diff: d, maxT: 900, mk: mkB(sk) }));
    rows.push([sk, d, (100 * s.land).toFixed(0) + ' %', s.zone.join(' / '), tri(s.T) + (s.capped ? ' (' + s.capped + ' capped)' : ''), tri(s.S), f(q(s.lv, 0.5)),
      s.lvT.map(a => f(q(a, 0.5))).join(' / '), f(mean(s.magnets), 1), s.bubbleTake, f(s.shPlain, 2) + ' / ' + f(s.shMag, 2), s.bad.length]);
  }
  out(table(['skill', 'diff', 'land', 'land shed/fern/pond/roof', 'survive s p10/50/90', 'score p10/50/90', 'level med', 's/floor med (1/2/3/4)', 'magnets/game', 'bubbles taken', 'shells/flight plain / magnet', 'bad'], rows));
};

S.humans = PGF => {
  out('\n### Human models — mortal games, cap 900 s');
  const rows = [];
  for (const name of ['kid', 'kid4', 'adult', 'spam', 'blind']) for (const d of DIFFS) {
    const s = summ(runs(PGF, 6 * N, { diff: d, maxT: 900, mk: mkH(name) }));
    const ppm = mean(s.S.map((x, i) => 60 * x / s.T[i]));
    rows.push([name, d, (100 * s.land).toFixed(0) + ' %', s.zone.join(' / '), tri(s.T) + (s.capped ? ' (' + s.capped + ' cap)' : ''), tri(s.S), f(ppm),
      f(q(s.lv, 0.5)), s.lvT.map(a => f(q(a, 0.5))).join(' / '), f(mean(s.magnets), 1), s.bubbleTake, f(s.shPlain, 2) + ' / ' + f(s.shMag, 2), (100 * s.flop).toFixed(0) + ' %', s.bad.length]);
  }
  out(table(['model', 'diff', 'land', 'land shed/fern/pond/roof', 'survive s p10/50/90', 'score p10/50/90', 'pts/min', 'level med', 's/floor med (1/2/3/4)', 'magnets/game', 'bubbles taken', 'shells/flight plain / magnet', 'flops', 'bad'], rows));
};

S.first = PGF => {
  out('\n### Potting Shed (floor 1) for a 4–6-year-old — kid models, first floor only');
  const rows = [];
  for (const name of ['kid', 'kid4']) for (const d of ['easy', 'normal']) {
    const rs = runs(PGF, 50 * N, { diff: d, maxT: 600, untilLevel: 1, mk: mkH(name) });
    const done = rs.filter(r => r.level >= 1), dead = rs.filter(r => r.over);
    const all = rs.flatMap(r => r.shots.filter(s => s.type !== 'flop' && s.level === 0));
    const by = [0, 1, 2, 3, 4, 5].map(i => { const a = rs.map(r => r.shots.filter(s => s.type !== 'flop')[i]).filter(Boolean); return a.length ? pct(a.filter(s => s.type === 'land').length, a.length) : '—'; });
    const lost = rs.map(r => r.hearts.lost - r.hearts.gained);
    rows.push([name, d, pct(all.filter(s => s.type === 'land').length, all.length), pct(done.length, rs.length), pct(dead.length, rs.length),
      f(q(done.map(r => r.t), 0.5)) + ' (' + f(q(done.map(r => r.t), 0.9)) + ')', by.join(' / '), f(mean(lost), 1), f(q(rs.map(r => r.firstPoint || 999), 0.5), 1)]);
  }
  out(table(['model', 'diff', 'land (all floor-1 shots)', 'finishes floor 1', 'game over on floor 1', 'time to finish med (p90) s', 'land shot 1/2/3/4/5/6', 'net hearts lost', '1st point s'], rows));
};

S.magnet = PGF => {
  out('\n### Magnet power-up — immortal 600 s games: bubbles offered / taken, magnetised share of flights, shells per flight');
  const rows = [];
  for (const [nm, mk] of [['kid', mkH('kid')], ['adult', mkH('adult')], ['bot 1', mkB(1)], ['bot 0.6', mkB(0.6)]]) for (const d of DIFFS) {
    const rs = runs(PGF, 5 * N, { diff: d, maxT: 600, immortal: true, mk });
    const s = summ(rs), offered = rs.flatMap(r => r.shots).filter(x => x.bubble).length / rs.length;
    rows.push([nm, d, f(offered, 1), f(mean(s.magnets), 1), s.bubbleTake, f(s.perMin, 2), pct(Math.round(1000 * s.magFrac), 1000), f(s.shPlain, 2), f(s.shMag, 2), f(s.pulled, 2)]);
  }
  out(table(['player', 'diff', 'bubbles offered / 10 min', 'pickups / 10 min', 'taken', 'pickups / min', 'flights magnetised', 'shells / plain flight', 'shells / magnet flight', 'of them pulled'], rows));
  // the pull itself (bot 1, normal): time from magnetPull to collection, and the curve bulge
  const W = PGF.World, w = new W({ seed: 5, difficulty: 'normal' }); w.hearts = 1e6;
  const b = new PGF.Bot(w, { skill: 1, seed: 3 }), st = {}, dur = [];
  for (let i = 0; i < 60 * 300; i++) { b.step(1 / 60); w.update(1 / 60); const t = i / 60; for (const e of w.drainEvents()) { if (e.type === 'magnetPull') st[e.id] = t; if (e.type === 'fly' && e.pulled && st[e.id] !== undefined) dur.push(t - st[e.id]); } }
  out('Pull → collect (bot 1, normal, 5 min): ' + dur.length + ' shells, p10 / median / p90 = ' + [0.1, 0.5, 0.9].map(p => f(q(dur, p), 2)).join(' / ') + ' s');
};

S.floors = PGF => {
  out('\n### Floor pacing — immortal, 900 s: s per floor (median, p10–p90, shots) and landing rate per floor');
  const rows = [];
  for (const [nm, mk] of [['kid', mkH('kid')], ['kid4', mkH('kid4')], ['adult', mkH('adult')], ['bot 0.85', mkB(0.85)], ['bot 0.6', mkB(0.6)]]) for (const d of DIFFS) {
    const rs = runs(PGF, 5 * N, { diff: d, maxT: 900, immortal: true, mk });
    const sh = rs.flatMap(r => r.shots).filter(x => x.type !== 'flop');
    const cells = [0, 1, 2, 3].map(z => {
      const a = rs.flatMap(r => r.levels.filter(l => l.level % 4 === z)), b = sh.filter(x => x.zone === z);
      return (a.length ? f(q(a.map(x => x.t), 0.5)) + ' s (' + f(q(a.map(x => x.t), 0.1)) + '–' + f(q(a.map(x => x.t), 0.9)) + ', ' + f(mean(a.map(x => x.shots)), 1) + ' sh)' : '—') +
        ', land ' + pct(b.filter(x => x.type === 'land').length, b.length);
    });
    rows.push([nm, d].concat(cells));
  }
  out(table(['player', 'diff'].concat(ZN), rows));
};

S.reach = PGF => {
  const W = PGF.World, C = W.CONFIG;
  out('\n### Reach and shell arcs');
  const rows = [];
  for (const d of DIFFS) for (let lv = 0; lv < 8; lv++) {
    const w = new W({ seed: 1, difficulty: d, level: lv }), P = w.P;
    let best = -1e9, minR = -1e9;
    for (let a = 15; a <= 80; a++) for (const Lp of [C.PULL_MAX, C.PULL_MIN]) {
      const ang = a * DEG, p = { x: -Math.cos(ang) * Lp, y: Math.max(-Math.sin(ang) * Lp, -C.PULL_DOWN) }, v = W.launchVelocity(p.x, p.y);
      const r = W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, C.DOCK_TOP, C.G);
      if (Lp === C.PULL_MAX) best = Math.max(best, r.x); else minR = Math.max(minR, r.x);
    }
    const near = W.solveSpeed(45 * DEG, P.xmin, C.DOCK_TOP), far = W.solveSpeed(45 * DEG, P.xmax, C.DOCK_TOP);
    rows.push([d, lv + ' ' + P.key, f(P.xmin, 1) + '–' + f(P.xmax, 1), f(P.hw, 2), f(P.amp, 2), f(P.preview), P.cloudlets, f(best, 1), f(minR, 1),
      f(Math.hypot(near.pull.x, near.pull.y), 2) + ' / ' + f(Math.hypot(far.pull.x, far.pull.y), 2), f(near.T, 2) + ' / ' + f(far.T, 2)]);
  }
  out(table(['diff', 'level', 'pot centre range', 'pot hw', 'drift amp', 'dots', 'cloudlets', 'full-pull reach', 'min-pull reach', 'pull near / far pot at 45°', 'flight s near / far'], rows));
  const rows2 = [];
  for (const d of ['easy', 'hard']) {
    let fb = 0, n = 0, perfect = 0, nf = 0, bump = 0, nm = 0, bub = 0, bubOk = 0;
    for (let seed = 1; seed <= 30 * N; seed++) for (let lv = 0; lv < 8; lv++) {
      const w = new W({ seed: seed * 10 + lv, difficulty: d, level: lv }); n++;
      w.shotsSinceMagnet = 99; w._newShot(false);
      if (!w.shells.length) { fb++; continue; }
      const sol = w.solution, arc = w.shells.filter(l => !l.bonus).length; nf += arc;
      const ctx = w._ctxCopy(null, true); ctx.cloudlets = [];
      const p1 = w._simulate(ctx, sol.pull, sol.wait);
      if (p1.type === 'land' && p1.shells >= arc) perfect++;
      if (w.magnetBubble) { bub++; if (p1.magnet) bubOk++; }
      if (w.cloudlets.length) { nm++; if (w.predictShot(sol.pull, sol.wait).bumps) bump++; }
    }
    rows2.push([d, pct(fb, n), f(nf / Math.max(1, n - fb), 1), pct(perfect, n - fb), pct(bub, n - fb), pct(bubOk, bub), pct(bump, nm)]);
  }
  out(table(['diff', 'shots with NO shells (fallback)', 'arc shells/shot', 'solution collects all + lands (parked pot)', 'bubble placed when due', 'solution picks the bubble', 'solution bumps a cloudlet'], rows2));
};

S.preview = PGF => {
  const W = PGF.World, C = W.CONFIG;
  out('\n### Is the preview enough? — random pulls that land 7–15 u, |estimated − true landing| in u');
  const rows = [];
  for (const d of ['easy', 'hard']) for (let z = 0; z < 4; z++) {
    const errN = [], errF = [], seenA = [];
    const r = new PGF.RNG(z * 100 + 7);
    for (let i = 0; i < 100 * N; i++) {
      const w = new W({ seed: i + 1, difficulty: d, level: z }); w.shells = [];
      const pull = pullAt(r.range(30, 60) * DEG, r.range(0.6, 1.8));
      const v = w.launchVelocity(pull.x, pull.y), bl = W.bodyLand(C.SLING.x + pull.x, C.SLING.y + pull.y, v.vx, v.vy, C.DOCK_TOP, w.gravity());
      if (bl.x < 7 || bl.x > 15) continue;
      w.cloudlets = []; w.dock.hw = 100; w.dock.amp = 0;
      const a = estLanding(PGF, w, pull, 'naive'), b = estLanding(PGF, w, pull, 'fit');
      errN.push(Math.abs(a.x - bl.x)); errF.push(Math.abs(b.x - bl.x)); seenA.push(a.seen ? 1 : 0);
    }
    rows.push([d, ZN[z], f(new W({ seed: 1, difficulty: d, level: z }).P.preview), pct(seenA.filter(x => x).length, seenA.length),
      f(mean(errN), 2) + ' (p90 ' + f(q(errN, 0.9), 2) + ')', f(mean(errF), 2)]);
  }
  out(table(['diff', 'floor', 'dots', 'landing visible', 'parabola extrapolation error (kid)', 'curvature-fit error (adult)'], rows));
};

S.exploits = PGF => {
  out('\n### Exploits — umbrella use (immortal 600 s; landing rate)');
  const rows = [];
  const noPuff = Object.assign({}, MODELS.adult, { smart: 0 }), spamAdult = Object.assign({}, MODELS.adult, { smart: 0, spam: true });
  for (const d of DIFFS) {
    const c = [['adult (smart umbrella)', mkH('adult')], ['adult, never pops', (F, w, s) => new Human(F, w, noPuff, s)], ['adult + umbrella spam', (F, w, s) => new Human(F, w, spamAdult, s)],
      ['spam model', mkH('spam')]].map(([nm, mk]) => { const s = summ(runs(PGF, 5 * N, { diff: d, mk, immortal: true, maxT: 600 })); return nm + ': ' + (100 * s.land).toFixed(0) + ' %'; });
    rows.push([d].concat(c));
  }
  out(table(['diff', 'a', 'b', 'c', 'd'], rows));
  const C = PGF.World.CONFIG;
  out('A flop on the crates = free retry of the same shot (the bubble stays), no reward. Umbrella: vy ' + C.PUFF_VY + ' u/s, drag ' + C.PUFF_DRAG + ' /s for ' + C.PUFF_T + ' s.');
};

const PGF = variant({});
for (const sec of secs) {
  const t0 = Date.now();
  if (!S[sec]) { process.stderr.write('unknown section ' + sec + '\n'); continue; }
  S[sec](PGF);
  process.stderr.write(sec + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s\n');
}
