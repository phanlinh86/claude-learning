// Fizz's Candy Planets — extra playtest sections (report-only: never edits game/).
//   node tests/sim/extra.js [section ...] [--var=a,b,...] [--n=K]
// sections: feel adapt meteors hearts exploits loops first humans
// --var: variant names from tests/sim/patch.js DATA (or 'current', 'patch'); each section runs once per variant.
'use strict';
const L = require('./lib.js');
const { DATA, combine, PATCH } = require('./patch.js');
const { variant, play, MODELS, Human, BotPlayer, pullAt, q, mean, pct, f, table, DEG, clamp } = L;

const args = process.argv.slice(2);
const N = +((args.find(a => a.startsWith('--n=')) || '').slice(4)) || 1;
const VN = ((args.find(a => a.startsWith('--var=')) || '--var=current').slice(6)).split(',');
let secs = args.filter(a => !a.startsWith('--'));
if (!secs.length) secs = ['feel', 'adapt', 'meteors', 'hearts', 'exploits', 'loops'];
const ZN = ['sprinkle', 'gumdrop', 'cocoa', 'nebula'];
const DIFFS = ['easy', 'normal', 'hard'];
const out = s => process.stdout.write(s + '\n');
const mkH = (m) => (F, w, s) => new Human(F, w, typeof m === 'string' ? MODELS[m] : m, s);
const mkB = sk => (F, w, s) => new BotPlayer(F, w, sk, s);
function getVar(nm) {
  if (nm === 'current') return {};
  if (nm === 'patch') return PATCH;
  return combine(nm.split('+').map(k => { if (!DATA[k]) throw new Error('unknown variant ' + k); return DATA[k]; }));
}
function runs(KCP, n, o, base) { const r = []; for (let s = 1; s <= n; s++) r.push(play(KCP, Object.assign({ seed: (base || 3000) + s }, o))); return r; }

// ---------- custom players ----------
/** adapts by results only (ignores the dots): starts each planet with the previous planet's gravity in mind,
 *  after every shot re-fits its gravity guess from where Fizz really came down (smoothing a). */
class Adapt {
  constructor(KCP, w, seed, a) {
    this.KCP = KCP; this.w = w; this.r = new KCP.RNG(seed * 31 + 9); this.a = a === undefined ? 0.7 : a;
    this.st = 'think'; this.tt = 0; this.zone = w.zone; this.gEst = KCP.World.levelGK(Math.max(0, w.level - 1));
    this.levelSeen = w.level;
  }
  landX(L, ang, gK) {
    const W = this.KCP.World, C = W.CONFIG, p = pullAt(ang, L), v = W.launchVelocity(p.x, p.y, gK);
    return W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, C.DOCK_TOP, C.G * gK).x;
  }
  step(dt) {
    const w = this.w, W = this.KCP.World, C = W.CONFIG, r = this.r;
    if (w.level !== this.levelSeen) { this.levelSeen = w.level; /* keeps gEst: muscle memory from the last planet */ }
    if (w.phase === 'aim') {
      if (this.st === 'fly') this.st = 'think';
      this.tt += dt;
      if (this.st === 'think' && this.tt > 1.2) {
        const ang = r.range(38, 52) * DEG, X = w.dock.x + 0.5 * (W.dockX(w.dock, w.dock.t + 1.7) - w.dock.x) + r.gauss() * 0.4;
        let lo = C.PULL_MIN, hi = C.PULL_MAX;
        for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (this.landX(m, ang, this.gEst) < X) lo = m; else hi = m; }
        const Lp = clamp(lo * (1 + r.gauss() * 0.025), C.PULL_MIN + 0.01, C.PULL_MAX);
        this.shot = { L: Lp, ang: ang + r.gauss() * 2 * DEG };
        const p = pullAt(this.shot.ang, Lp); w.aim(p.x, p.y); w.release();
        this.st = 'fly'; this.tt = 0;
      }
    } else if (w.phase === 'fly') { this.st = 'fly'; this.lastX = w.fizz.x; }
  }
  /** called by the runner on an outcome: re-fit gEst from the true landing x (pad height) */
  learn(trueX) {
    let lo = 0.3, hi = 2;   // bigger gK → shorter (pull stays ∝ gK^-.3)
    for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (this.landX(this.shot.L, this.shot.ang, m) > trueX) lo = m; else hi = m; }
    this.gEst = this.gEst + this.a * (lo - this.gEst);
  }
}

/** scripted exploit players */
class Script {
  constructor(KCP, w, seed, kind) { this.KCP = KCP; this.w = w; this.r = new KCP.RNG(seed * 17 + 3); this.kind = kind; this.tt = 0; }
  step(dt) {
    const w = this.w, C = this.KCP.World.CONFIG, r = this.r, k = this.kind;
    if (w.phase === 'aim') {
      this.tt += dt;
      const wait = k === 'idle' ? 1e9 : k === 'waitlong' ? 30 : 0.25;
      if (this.tt < wait) return;
      this.tt = 0;
      let p;
      if (k === 'maxpull') p = pullAt(r.range(20, 80) * DEG, C.PULL_MAX);
      else if (k === 'weak' || k === 'weakzoom') p = pullAt(r.range(20, 80) * DEG, r.range(C.PULL_MIN + 0.01, 0.6));
      else if (k === 'waitlong') p = w.solution ? w.solution.pull : pullAt(45 * DEG, 1);   // the gem arc, but 30 s late
      else if (k === 'solnow') p = w.solution ? w.solution.pull : pullAt(45 * DEG, 1);
      w.aim(p.x, p.y); w.release();
    } else if (w.phase === 'fly') {
      if (k === 'weakzoom' || k === 'maxpull') w.puff();
    }
  }
}

// ---------- sections ----------
const S = {};

S.feel = (KCP, tag) => {
  const W = KCP.World, C = W.CONFIG;
  out('\n### Is the gravity change felt? (' + tag + ') — the SAME pull on every planet');
  const rows = [];
  for (const [Lp, a] of [[0.85, 45], [1.03, 45], [1.2, 45], [1.03, 60]]) {
    const cells = [0, 1, 2, 3].map(z => {
      const gK = W.levelGK(z), p = pullAt(a * DEG, Lp), v = W.launchVelocity(p.x, p.y, gK);
      const b = W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, C.DOCK_TOP, C.G * gK);
      return f(b.x, 1) + ' u, ' + f(b.T, 2) + ' s, apex ' + f(b.apex, 1);
    });
    rows.push([f(Lp, 2) + ' u @ ' + a + '°'].concat(cells));
  }
  out(table(['pull', 'Sprinkle 0.85', 'Gumdrop 0.6', 'Cocoa 1.3', 'Nebula 1.0'], rows));
  out('Pad half-widths (normal): ' + [0, 1, 2, 3].map(z => f(new W({ seed: 1, difficulty: 'normal', level: z }).P.hw, 2)).join(' / ') +
    ' u, easy: ' + [0, 1, 2, 3].map(z => f(new W({ seed: 1, difficulty: 'easy', level: z }).P.hw, 2)).join(' / ') + ' u.');
};

S.adapt = (KCP, tag) => {
  out('\n### Do players adapt? (' + tag + ') — result-only learner (ignores dots, starts each planet with the last planet\'s gravity, re-fits after each shot), normal, immortal; land rate by shot # on the planet');
  const rows = [];
  for (const a of [0, 0.7]) {
    const by = {};   // zone → shot idx → [land, n]
    for (let s = 1; s <= 30 * N; s++) {
      let pl;
      const r = play(KCP, { seed: 4000 + s, diff: 'normal', maxT: 300, immortal: true, untilLevel: 4,
        mk: (F, w, sd) => (pl = new Adapt(F, w, sd, a)),
        hook: (w, e) => { if (e.type === 'land' || e.type === 'plop') pl.learn(e.type === 'land' ? w.fizz.x : estTrue(KCP, w, pl)); } });
      r.shots.filter(x => x.type !== 'flop').forEach(x => {
        const z = x.zone, i = Math.min(x.lvShot, 4);
        by[z] = by[z] || [[0, 0], [0, 0], [0, 0], [0, 0], [0, 0]]; by[z][i][1]++; if (x.type === 'land') by[z][i][0]++;
      });
    }
    for (const z of [0, 1, 2, 3]) if (by[z]) rows.push([a ? 'learns (0.7)' : 'never learns', ZN[z]].concat(by[z].map(c => c[1] ? pct(c[0], c[1]) : '—')));
  }
  out(table(['player', 'planet', 'shot 1', 'shot 2', 'shot 3', 'shot 4', 'shot 5+'], rows));
};
/** where a missed shot would have crossed pad height (what the player "saw"): replay the body flight */
function estTrue(KCP, w, pl) {
  const W = KCP.World, C = W.CONFIG, p = pullAt(pl.shot.ang, pl.shot.L), v = W.launchVelocity(p.x, p.y, w.gK);
  return W.bodyLand(C.SLING.x + p.x, C.SLING.y + p.y, v.vx, v.vy, C.DOCK_TOP, w.g).x;
}

S.meteors = (KCP, tag) => {
  out('\n### Meteor bumps (' + tag + ') — immortal 480 s; bumps per 100 shots on meteor planets (cocoa / nebula), and what a bumped shot becomes');
  const rows = [];
  for (const [nm, mk] of [['kid', mkH('kid')], ['adult', mkH('adult')], ['bot 0.85', mkB(0.85)], ['bot 1', mkB(1)]]) for (const d of DIFFS) {
    let shotsZ = [0, 0, 0, 0], bumpsZ = [0, 0, 0, 0], bumpedShots = 0, bumpedLand = 0, bumpedFlag = false;
    runs(KCP, 8 * N, { diff: d, maxT: 480, immortal: true, mk, hook: (w, e) => {
      if (e.type === 'bump') { bumpsZ[w.zone]++; bumpedFlag = true; }
      if (e.type === 'land' || e.type === 'plop' || e.type === 'flop') { shotsZ[w.zone]++; if (bumpedFlag) { bumpedShots++; if (e.type === 'land') bumpedLand++; } bumpedFlag = false; }
    } });
    rows.push([nm, d, f(100 * bumpsZ[2] / Math.max(1, shotsZ[2]), 1), f(100 * bumpsZ[3] / Math.max(1, shotsZ[3]), 1),
      f(100 * (bumpsZ[0] + bumpsZ[1]) / Math.max(1, shotsZ[0] + shotsZ[1]), 1), bumpedShots + ' (' + pct(bumpedLand, bumpedShots) + ' still land)']);
  }
  out(table(['player', 'diff', 'cocoa', 'nebula', 'sprinkle+gumdrop (loops)', 'bumped shots'], rows));
};

S.hearts = (KCP, tag) => {
  out('\n### Hearts economy (' + tag + ') — mortal, cap 900 s: hearts lost / gained per game, gems per shot, % of games capped (never die)');
  const rows = [];
  for (const [nm, mk] of [['kid', mkH('kid')], ['kid4', mkH('kid4')], ['adult', mkH('adult')], ['bot 0.85', mkB(0.85)], ['bot 0.6', mkB(0.6)]]) for (const d of DIFFS) {
    const rs = runs(KCP, 12 * N, { diff: d, maxT: 900, mk });
    const sh = rs.flatMap(r => r.shots);
    rows.push([nm, d, f(mean(rs.map(r => r.hearts.lost)), 1), f(mean(rs.map(r => r.hearts.gained)), 1),
      f(mean(sh.map(s => s.gems)), 2), f(60 * mean(rs.map(r => r.hearts.gained / r.t)), 2) + ' / ' + f(60 * mean(rs.map(r => r.hearts.lost / r.t)), 2),
      pct(rs.filter(r => !r.over).length, rs.length), f(q(rs.map(r => r.t), 0.5)), f(q(rs.map(r => r.level), 0.5))]);
  }
  out(table(['player', 'diff', 'hearts lost', 'hearts gained', 'gems/shot', 'gain / loss per min', 'never die (900 s)', 'survive med s', 'level med'], rows));
};

S.exploits = (KCP, tag) => {
  out('\n### Exploit scripts (' + tag + ') — 600 s each, mortal unless noted');
  const rows = [];
  for (const k of ['maxpull', 'weak', 'weakzoom', 'idle', 'solnow', 'waitlong']) for (const d of ['easy', 'hard']) {
    const rs = runs(KCP, 6 * N, { diff: d, maxT: 600, mk: (F, w, s) => new Script(F, w, s, k) });
    const sh = rs.flatMap(r => r.shots);
    const bad = rs.flatMap(r => r.bad), w = rs[0].w;
    rows.push([k, d, f(q(rs.map(r => r.t), 0.5)), f(mean(rs.map(r => r.score)), 0), f(mean(rs.map(r => r.level)), 1),
      sh.length ? pct(sh.filter(s => s.type === 'land').length, sh.length) + ' / ' + pct(sh.filter(s => s.type === 'flop').length, sh.length) + ' / ' + pct(sh.filter(s => s.type === 'plop').length, sh.length) : '—',
      f(mean(sh.map(s => s.gems)), 2), bad.length, w.phase + (isFinite(w.dock.x) ? '' : ' NaN')]);
  }
  out(table(['script', 'diff', 'survive med s', 'score mean', 'level mean', 'land / flop / plop', 'gems/shot', 'bad', 'end phase'], rows));
};

S.loops = (KCP, tag) => {
  out('\n### Loops after planet 4 (' + tag + ') — immortal adult & bot 0.85, normal, until level 16; land rate and s per planet by loop');
  const rows = [];
  for (const [nm, mk] of [['adult', mkH('adult')], ['bot 0.85', mkB(0.85)]]) {
    const rs = runs(KCP, 8 * N, { diff: 'normal', maxT: 1500, immortal: true, untilLevel: 16, mk });
    for (let lp = 0; lp < 4; lp++) {
      const sh = rs.flatMap(r => r.shots).filter(s => Math.floor(s.level / 4) === lp && s.type !== 'flop');
      const lv = rs.flatMap(r => r.levels).filter(l => Math.floor(l.level / 4) === lp);
      const zl = [0, 1, 2, 3].map(z => { const a = sh.filter(s => s.zone === z); return a.length ? f(100 * a.filter(s => s.type === 'land').length / a.length) : '—'; });
      rows.push([nm, lp, pct(sh.filter(s => s.type === 'land').length, sh.length), zl.join(' / '), f(q(lv.map(l => l.t), 0.5))]);
    }
  }
  out(table(['player', 'loop', 'land', 'land % spr/gum/coc/neb', 's/planet med'], rows));
};

S.first = (KCP, tag) => {
  out('\n### Planet 1 for kids (' + tag + ') — first planet only, ' + 100 * N + ' games each');
  const rows = [];
  for (const name of ['kid', 'kid4']) for (const d of ['easy', 'normal']) {
    const rs = runs(KCP, 100 * N, { diff: d, maxT: 600, untilLevel: 1, mk: mkH(name) }, 7000);
    const done = rs.filter(r => r.level >= 1), dead = rs.filter(r => r.over);
    rows.push([name, d, pct(done.length, rs.length), pct(dead.length, rs.length), f(q(done.map(r => r.t), 0.5)) + ' (' + f(q(done.map(r => r.t), 0.9)) + ')',
      pct(rs.flatMap(r => r.shots).filter(s => s.type === 'land').length, rs.flatMap(r => r.shots).filter(s => s.type !== 'flop').length)]);
  }
  out(table(['model', 'diff', 'finishes planet 1', 'game over on planet 1', 's to finish med (p90)', 'land'], rows));
};

S.humans = (KCP, tag) => {
  out('\n### Whole game (' + tag + ') — mortal, cap 900 s, ' + 16 * N + ' games');
  const rows = [];
  for (const [nm, d] of [['kid', 'easy'], ['kid4', 'easy'], ['adult', 'easy'], ['adult', 'normal'], ['adult', 'hard']]) {
    const rs = runs(KCP, 16 * N, { diff: d, maxT: 900, mk: mkH(nm) }, 8000);
    const lvT = rs.flatMap(r => r.levels.filter(l => l.level < 4)).map(l => l.t);
    rows.push([nm, d, f(q(rs.map(r => r.t), 0.5)), f(q(rs.map(r => r.score), 0.5)), f(q(rs.map(r => r.level), 0.5)),
      pct(rs.filter(r => r.level >= 3).length, rs.length) + ' / ' + pct(rs.filter(r => r.level >= 4).length, rs.length), f(q(lvT, 0.5)), pct(rs.filter(r => !r.over).length, rs.length)]);
  }
  out(table(['model', 'diff', 'survive med s', 'score med', 'level med', 'reached nebula / finished it', 's/planet med (1st loop)', 'never die (900 s)'], rows));
};

S.pace = (KCP, tag) => {
  out('\n### Adult pacing (' + tag + ') — immortal adult, 720 s, s per planet median (p10–p90)');
  const rows = [];
  for (const d of DIFFS) {
    const rs = runs(KCP, 12 * N, { diff: d, maxT: 720, immortal: true, mk: mkH('adult') }, 9000);
    rows.push([d].concat([0, 1, 2, 3].map(z => { const a = rs.flatMap(r => r.levels.filter(l => l.level % 4 === z)).map(x => x.t); return f(q(a, 0.5)) + ' (' + f(q(a, 0.1)) + '–' + f(q(a, 0.9)) + ')'; })));
  }
  out(table(['diff'].concat(ZN), rows));
};

for (const sec of secs) for (const vn of VN) {
  if (!S[sec]) { process.stderr.write('unknown section ' + sec + '\n'); continue; }
  const t0 = Date.now(); const KCP = variant(getVar(vn));
  S[sec](KCP, vn);
  process.stderr.write(sec + ' ' + vn + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s\n');
}
