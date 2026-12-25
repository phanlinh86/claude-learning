// Tinker's Puddle Fling — extra high-speed playtest checks (report-only: never edits game/).
//   node tests/sim/extra.js [section ...] [--n=K] [--patch=name[,name]]
// sections: audit (bubble/shell placement), preview (preview vs real flight), stuck (invariants over long games),
//           exploits (max pull, same pull, ignore magnet, magnet farming, flop farming), kid (Easy floor 1 for kids),
//           adult (Normal for an adult), pace (s per floor at human pace), score (score / survival distributions)
// --patch applies a named runtime patch from PATCHES (CONFIG / DIFF / LEVELS overrides in a fresh vm sandbox).
'use strict';
const L = require('./lib.js');
const { variant, play, MODELS, Human, BotPlayer, estLanding, pullAt, q, mean, pct, f, table, DEG, clamp } = L;

const args = process.argv.slice(2);
const N = +((args.find(a => a.startsWith('--n=')) || '').slice(4)) || 1;
const patchNames = ((args.find(a => a.startsWith('--patch=')) || '').slice(8)).split(',').filter(Boolean);
let secs = args.filter(a => !a.startsWith('--'));
const out = s => process.stdout.write(s + '\n');
const DIFFS = ['easy', 'normal', 'hard'];
const ZN = ['shed', 'fern', 'pond', 'roof'];

// ---------- candidate patches (runtime only) ----------
const PATCHES = {
  // Easy roof/pond are long for a 4-year-old; Normal floor 1-2 are quick for an adult
  normal10: { DIFF: { normal: { landings: 10 } } },
  easyroof: { LEVELS: [null, null, null, { hw: 1.3 }] },
  easyamp: { DIFF: { easy: { ampK: 0.35 } } },
  E1: { DIFF: { easy: { hwK: 1.5 } } },
  E2: { DIFF: { easy: { hwK: 1.5, cloudletK: -2 } } },
  // umbrella only once Tinker is falling (vy <= 0) instead of vy <= PUFF_VY: tap-spam no longer pops it while rising
  gate0: { src: [['world.js', 'if (n.vy > vy) return false;', 'if (n.vy > 0) return false;'], ['world.js', '!puffed && ft >= puffAt && f.vy <= pv', '!puffed && ft >= puffAt && f.vy <= 0']] },
};
function mkPatch(names) {
  const p = { CONFIG: {}, DIFF: {}, LEVELS: [null, null, null, null], src: [] };
  for (const n of names) {
    const q0 = PATCHES[n]; if (!q0) throw new Error('unknown patch ' + n);
    Object.assign(p.CONFIG, q0.CONFIG || {}); p.src = p.src.concat(q0.src || []);
    for (const d in q0.DIFF || {}) p.DIFF[d] = Object.assign(p.DIFF[d] || {}, q0.DIFF[d]);
    (q0.LEVELS || []).forEach((o, i) => { if (o) p.LEVELS[i] = Object.assign(p.LEVELS[i] || {}, o); });
  }
  return p;
}
const PGF = variant(mkPatch(patchNames));
const W = PGF.World, C = W.CONFIG;
if (patchNames.length) out('**patch: ' + patchNames.join(' + ') + '** ' + JSON.stringify(mkPatch(patchNames)));

const mkH = (m) => (F, w, s) => new Human(F, w, typeof m === 'string' ? MODELS[m] : m, s);
const mkB = skill => (F, w, s) => new BotPlayer(F, w, skill, s);
function runs(n, o) { const r = []; for (let s = 1; s <= n; s++) r.push(play(PGF, Object.assign({ seed: 1000 + s }, o))); return r; }
const tri = a => f(q(a, 0.1)) + ' / ' + f(q(a, 0.5)) + ' / ' + f(q(a, 0.9));

// ---------- extra player models ----------
/** always the same pull, no thinking, no umbrella (finds nothing: just repeats) */
class FixedPull {
  constructor(F, w, pull) { this.w = w; this.p = pull; this.t = 0; }
  step(dt) { const w = this.w; if (w.phase === 'aim') { this.t += dt; w.aim(this.p.x, this.p.y); if (this.t > 1) { w.release(); this.t = 0; } } }
}
/** always pulls to the max (band at full stretch, clamped by PULL_DOWN) and aims by ANGLE only, reading the dots */
class MaxPull {
  constructor(F, w, seed) { this.F = F; this.w = w; this.r = new F.RNG(seed * 31 + 9); this.t = 0; this.st = 'think'; }
  step(dt) {
    const w = this.w, r = this.r;
    if (w.phase !== 'aim') { this.st = 'think'; this.t = 0; return; }
    this.t += dt;
    if (this.st === 'think' && this.t > 1.2) {
      const X = w.dock.x + r.gauss() * 0.45;
      let best = null;
      for (let a = 15; a <= 89; a += 0.5) {
        const p = pullAt(a * DEG, C.PULL_MAX), e = estLanding(this.F, w, p, 'fit'), d = Math.abs(e.x - X);
        if (!best || d < best.d) best = { a, d };
      }
      const a = (best.a + r.gauss() * 2) * DEG;
      this.pull = pullAt(a, C.PULL_MAX); this.st = 'go';
    }
    if (this.st === 'go') { w.aim(this.pull.x, this.pull.y); if (this.t > 1.8) { w.release(); this.st = 'done'; } }
  }
}

// ======================================================================================
const S = {};

/** bubble / shell placement audit over many due shots */
S.audit = () => {
  out('\n### Placement audit — magnet bubble and shells on ' + 40 * N + ' seeds × 12 levels × 3 diffs (bubble forced due)');
  const rows = [];
  const BR = C.BUBBLE_R, CR = C.CLOUDLET_R;
  for (const d of DIFFS) {
    let n = 0, placed = 0, off = 0, onPot = 0, inCloudNow = 0, cloudCross = 0, cloudAtPass = 0, shellNear = 0, botTake = 0, botLand = 0,
      solTake = 0, solTakeLive = 0, solLandLive = 0, shOff = 0, shInCloud = 0, shTotal = 0, hud = 0, extras = 0, extrasN = 0, fallback = 0;
    const fr = [];
    for (let seed = 1; seed <= 40 * N; seed++) for (let lv = 0; lv < 12; lv++) {
      const w = new W({ seed: seed * 97 + lv, difficulty: d, level: lv });
      w.shotsSinceMagnet = 99; w.magnetShots = 0; w._newShot(false); n++;
      if (!w.shells.length) fallback++;
      for (const l of w.shells) {
        shTotal++;
        if (l.x < 0.4 || l.x > 15.6 || l.y < 0.6 || l.y > 8.4) shOff++;
        for (const g of w.cloudlets) if (Math.hypot(l.x - g.x, l.y - g.y) < CR + C.R_GEM) shInCloud++;
        if (l.magnetBonus) extras++;
      }
      if (!w.magnetBubble) continue;
      placed++; extrasN++;
      const b = w.magnetBubble;
      if (b.x < 0.5 || b.x > 15.5 || b.y < 0.5 || b.y > 8.5) off++;
      if (b.y > 7.4 && (b.x < 3.4 || b.x > 12.6)) hud++;                                     // HUD corners (200×80 of 960×540)
      if (b.y < w.dock.top + 1.2 && Math.abs(b.x - w.dock.baseX) < w.dock.hw + 0.5) onPot++;
      for (const l of w.shells) if (Math.hypot(l.x - b.x, l.y - b.y) < C.SHELL_GAP - 1e-6) { shellNear++; break; }
      // cloudlets vs the (static) bubble: now, any time in the next 6 s, and at the moment the solution passes it
      let now = false, cross = false, atPass = false;
      const tPass = (() => {                                                                  // flight time at the bubble
        const ctx = w._ctxCopy(null, true); ctx.cloudlets = []; const path = [];
        w._simulate(ctx, w.solution.pull, w.solution.wait, null, path);
        let bi = 0, bd = 1e9; path.forEach((p, i) => { const dd = Math.hypot(p.x - b.x, p.y - b.y); if (dd < bd) { bd = dd; bi = i; } });
        fr.push(bi / path.length); return w.solution.wait + (bi + 1) * C.STEP;
      })();
      const p = { x: 0, y: 0 };
      for (const g of w.cloudlets) {
        if (Math.hypot(g.x - b.x, g.y - b.y) < CR + BR) now = true;
        for (let t = 0; t <= 6; t += 0.05) {
          W.prototype.constructor; // (no-op)
          const cp = cloudAt(g, g.t + t, p);
          if (Math.hypot(cp.x - b.x, cp.y - b.y) < CR + BR) { cross = true; if (Math.abs(t - tPass) < 0.25) atPass = true; }
        }
      }
      if (now) inCloudNow++; if (cross) cloudCross++; if (atPass) cloudAtPass++;
      // reachability: parked-pot solution (by construction), the same pull in the live drifting world, and a skill-1 bot plan
      const ctx = w._ctxCopy(null, true); ctx.cloudlets = [];
      if (w._simulate(ctx, w.solution.pull, w.solution.wait).magnet) solTake++;
      const live = w.predictShot(w.solution.pull, w.solution.wait);
      if (live.magnet) solTakeLive++; if (live.type === 'land') solLandLive++;
      const bot = new PGF.Bot(w, { skill: 1, seed: 1 }), plan = bot.solve(0.5);
      if (plan && plan.pred.magnet) { botTake++; if (plan.pred.type === 'land') botLand++; }
    }
    rows.push([d, n, pct(fallback, n), pct(placed, n), pct(off, placed), pct(hud, placed), pct(onPot, placed), pct(shellNear, placed),
      pct(inCloudNow, placed), pct(cloudCross, placed), pct(cloudAtPass, placed), pct(solTake, placed), pct(solTakeLive, placed),
      pct(botTake, placed) + ' (' + pct(botLand, placed) + ' + lands)', f(extras / Math.max(1, extrasN), 2), pct(shOff, shTotal), pct(shInCloud, shTotal)]);
  }
  out(table(['diff', 'due shots', 'no-shell fallback', 'bubble placed', 'bubble off-screen', 'in HUD corner', 'on the pot', 'shell < gap',
    'inside a cloudlet at spawn', 'a cloudlet crosses it (6 s)', 'cloudlet on it when the perfect shot passes', 'perfect shot takes it (parked)',
    'same pull, live drift', 'skill-1 bot plan takes it', 'magnet extras / bubble shot', 'shells off-screen', 'shells inside a cloudlet'], rows));
};
function cloudAt(g, t, out) {            // copy of world.js cloudletPos (pure function of the cloudlet clock)
  const span = C.OUT_R - C.OUT_L + 1; let x = g.x0 + g.vx * t;
  x = C.OUT_L - 0.5 + (((x - (C.OUT_L - 0.5)) % span) + span) % span;
  let y = g.baseY + C.CLOUDLET_BOB * Math.sin(2 * Math.PI * t / C.CLOUDLET_BOB_T + g.ph);
  const k = Math.min(1, Math.max(0, (x - C.CLOUDLET_CLEAR_X) / 1.6)), lift = 1 - k * k * (3 - 2 * k);
  if (lift > 0) y = Math.max(y, y + (C.CLOUDLET_CLEAR_Y - y) * lift);
  out.x = x; out.y = y; return out;
}

/** preview vs real flight, step by step, in real games (adult model, no umbrella) */
S.preview = () => {
  out('\n### Preview vs real flight — the full preview (every sub-step) taken at release vs the live flight');
  const rows = [];
  for (const d of DIFFS) {
    let flights = 0, maxErr = 0, outMis = 0, shellMis = 0, magFl = 0, visMis = 0, dotsReach = [0, 0, 0, 0], dotsN = [0, 0, 0, 0];
    const noPuff = Object.assign({}, MODELS.adult, { smart: 0 });
    for (let s = 1; s <= 4 * N; s++) {
      let pv = null, real = [], res = null, shells0 = 0;
      play(PGF, { seed: 500 + s, diff: d, maxT: 400, immortal: true, mk: (F, w, sd) => {
        const h = new Human(F, w, noPuff, sd), rel = w.release.bind(w);
        w.release = function () {
          if (this.phase === 'aim' && this.pull) {
            pv = { pts: this.preview(100000, C.STEP), res: this.predictShot(this.pull, 0), shells: this.stats.shells, mag: this.magnetShots > 0 || !!this.magnetBubble };
            const vis = this.preview(), z = this.zone; dotsN[z]++;
            if (vis.length < this.previewCount()) dotsReach[z]++;
            // the dots the player sees must be a prefix of the full preview
            for (let i = 0; i < vis.length; i++) { const k = (i + 1) * Math.round(C.PREVIEW_DT / C.STEP) - 1; const q0 = pv.pts[k]; if (!q0 || Math.abs(q0.x - vis[i].x) + Math.abs(q0.y - vis[i].y) > 1e-9) { visMis++; break; } }
          }
          return rel();
        };
        const ups = w._step.bind(w);
        w._step = function (hh) {
          const was = this.phase; ups(hh);
          if (was === 'fly' && pv) {
            const k = Math.round(this.tinker.flightT / C.STEP) - 1, q0 = pv.pts[k];
            if (this.phase === 'fly' && q0) maxErr = Math.max(maxErr, Math.hypot(q0.x - this.tinker.x, q0.y - this.tinker.y));
            if (this.phase !== 'fly') {
              flights++; if (pv.mag) magFl++;
              if (this.phase !== pv.res.type) outMis++;
              pv.outcome = this.phase;
              pv.shellsAtOutcome = this.stats.shells - pv.shells;
              pendingCheck = pv; pv = null;
            }
          }
          if (pendingCheck && this.phase === 'aim') {                   // the shells counted after the outcome too
            if (this.stats.shells - pendingCheck.shells !== pendingCheck.res.shells) shellMis++;
            pendingCheck = null;
          }
        };
        let pendingCheck = null;
        return h;
      } });
    }
    rows.push([d, flights, pct(magFl, flights), f(maxErr * 1e9, 3) + ' nu', outMis, shellMis, visMis, dotsReach.map((x, i) => pct(x, dotsN[i])).join(' / ')]);
  }
  out(table(['diff', 'flights', 'magnetised / bubble', 'max |preview − real| (1e-9 u)', 'outcome mismatches', 'shell-count mismatches', 'drawn dots ≠ preview', 'dots reach the outcome shed/fern/pond/roof'], rows));
};

/** invariants over long fast games: NaN, flights > MAX_FLIGHT, hanging pulled shells, magnet state, bubble during magnet */
S.stuck = () => {
  out('\n### Stuck states — long games, every sub-step checked');
  const rows = [];
  const models = [['bot 1', mkB(1)], ['bot 0.6', mkB(0.6)], ['bot 0.2', mkB(0.2)], ['kid4', mkH('kid4')], ['spam', mkH('spam')]];
  for (const [nm, mk] of models) for (const d of DIFFS) {
    const bad = {}; let steps = 0, games = 0, flights = 0, maxFly = 0, maxShellsLeft = 0, maxAim = 0;
    const B = k => { bad[k] = (bad[k] || 0) + 1; };
    for (let s = 1; s <= 2 * N; s++) {
      games++;
      play(PGF, { seed: 2000 + s, diff: d, maxT: 900, immortal: true, mk: (F, w, sd) => {
        const p = mk(F, w, sd), st = w._step.bind(w);
        w._step = function (h) {
          const was = this.phase; st(h); steps++;
          const n = this.tinker;
          if (![n.x, n.y, n.vx, n.vy, n.rot, n.squash, this.dock.x, this.score].every(isFinite)) B('NaN');
          for (const l of this.shells) if (!isFinite(l.x) || !isFinite(l.y)) B('NaN shell');
          if (this.phase === 'fly') maxFly = Math.max(maxFly, this.phaseT);
          if (this.phase === 'aim') maxAim = Math.max(maxAim, this.phaseT);
          if (this.phase === 'fly' && this.phaseT > C.MAX_FLIGHT + 0.05) B('flight > MAX_FLIGHT');
          if (was !== 'aim' && this.phase === 'aim') {
            flights++;
            if (this.shells.some(l => l.pulled)) B('pulled shell hanging at a new shot');
            maxShellsLeft = Math.max(maxShellsLeft, this.shells.length);
          }
          if (this.magnetShots < 0 || this.magnetShots > C.MAG_SHOTS) B('magnetShots out of range');
          if (this.magnetBubble && this.magnetShots > 0 && this.phase === 'aim') B('bubble out while magnet active');
          if (this.phase === 'aim' && this.magnetOn !== (this.magnetShots > 0)) B('magnetOn ≠ magnetShots>0 while aiming');
          if (this.shells.length > 14) B('too many shells');
          for (const l of this.shells) if (l.pulled && this.phase === 'aim') B('pulled while aiming');
        };
        return p;
      } });
    }
    rows.push([nm, d, games, flights, (steps / 120 / 60).toFixed(0) + ' min', f(maxFly, 2) + ' s', maxShellsLeft, Object.keys(bad).length ? JSON.stringify(bad) : 'none']);
  }
  out(table(['player', 'diff', 'games', 'shots', 'sim time', 'longest flight', 'max shells on screen', 'violations'], rows));
};

/** exploits */
S.exploits = () => {
  out('\n### Exploits');
  // 1. one fixed pull for every shot: the best single pull per floor (grid search over pulls, scored on 60 random shots)
  const rows = [];
  for (const d of DIFFS) {
    const cells = [];
    for (let z = 0; z < 4; z++) {
      const worlds = []; for (let s = 1; s <= 60; s++) { const w = new W({ seed: s * 7 + z, difficulty: d, level: z }); w.shotsSinceMagnet = 0; w._newShot(false); worlds.push(w); }
      let best = null;
      for (let a = 25; a <= 80; a += 2.5) for (let Lp = 0.6; Lp <= 1.8 + 1e-9; Lp += 0.05) {
        const p = pullAt(a * DEG, Lp); let land = 0;
        for (const w of worlds) if (w.predictShot(p, 1.0).type === 'land') land++;
        if (!best || land > best.land) best = { land, a, Lp };
      }
      cells.push(pct(best.land, worlds.length) + ' (' + best.a + '°, ' + best.Lp.toFixed(2) + ')');
    }
    rows.push([d].concat(cells));
  }
  out('**Best single fixed pull** (land rate over 60 random pot spots per floor, release 1 s after the shot appears):');
  out(table(['diff'].concat(ZN), rows));
  // the fixed-pull player in a real game (Easy and Normal, mortal) using the best floor-1 pull
  const r2 = [];
  for (const d of DIFFS) {
    const w0 = new W({ seed: 1, difficulty: d, level: 0 });
    const fp = pullAt(45 * DEG, W.solveSpeed(45 * DEG, 0.5 * (w0.P.xmin + w0.P.xmax), C.DOCK_TOP).pull ? Math.hypot(W.solveSpeed(45 * DEG, 0.5 * (w0.P.xmin + w0.P.xmax), C.DOCK_TOP).pull.x, W.solveSpeed(45 * DEG, 0.5 * (w0.P.xmin + w0.P.xmax), C.DOCK_TOP).pull.y) : 1);
    const rs = runs(6 * N, { diff: d, maxT: 900, mk: (F, w) => new FixedPull(F, w, fp) });
    r2.push([d, 'always the same pull (45°, aimed at the floor-1 pot centre)', tri(rs.map(r => r.t)), tri(rs.map(r => r.score)), f(q(rs.map(r => r.level), 0.5)), pct(rs.reduce((a, r) => a + r.stats.landings, 0), rs.reduce((a, r) => a + r.stats.shots - r.stats.flops, 0))]);
    const rm = runs(6 * N, { diff: d, maxT: 900, mk: (F, w, s) => new MaxPull(F, w, s) });
    r2.push([d, 'always max pull, aims by angle only (steep lobs)', tri(rm.map(r => r.t)), tri(rm.map(r => r.score)), f(q(rm.map(r => r.level), 0.5)), pct(rm.reduce((a, r) => a + r.stats.landings, 0), rm.reduce((a, r) => a + r.stats.shots - r.stats.flops, 0))]);
    const ra = runs(6 * N, { diff: d, maxT: 900, mk: mkH('adult') });
    r2.push([d, 'reference: casual adult', tri(ra.map(r => r.t)), tri(ra.map(r => r.score)), f(q(ra.map(r => r.level), 0.5)), pct(ra.reduce((a, r) => a + r.stats.landings, 0), ra.reduce((a, r) => a + r.stats.shots - r.stats.flops, 0))]);
  }
  out(table(['diff', 'strategy (mortal, cap 900 s)', 'survive s p10/50/90', 'score p10/50/90', 'level med', 'land'], r2));
  // 2. magnet: ignore it vs farm it (immortal 600 s, points per minute)
  const r3 = [];
  const ignore = Object.assign({}, MODELS.adult, { magAim: 0, solAng: 0 });
  const farm = Object.assign({}, MODELS.adult, { magAim: 1, solAng: 1 });
  for (const d of DIFFS) {
    for (const [nm, mk] of [['adult ignores the magnet (never aims at the arc/bubble)', mkH(ignore)], ['adult (default)', mkH('adult')], ['adult farms the magnet (always along the arc/bubble)', mkH(farm)], ['bot 1 (always plans through the bubble)', mkB(1)]]) {
      const rs = runs(5 * N, { diff: d, maxT: 600, immortal: true, mk });
      const sh = rs.flatMap(r => r.shots).filter(s => s.type !== 'flop'), mg = sh.filter(s => s.mag), pl = sh.filter(s => !s.mag);
      const ppm = mean(rs.map(r => 60 * r.score / r.t));
      r3.push([d, nm, f(mean(rs.map(r => r.stats.magnets)), 1), pct(mg.length, sh.length), f(mean(pl.map(s => s.shells)), 2), f(mean(mg.map(s => s.shells)), 2), pct(sh.filter(s => s.type === 'land').length, sh.length), f(ppm, 1), f(mean(rs.map(r => r.stats.magnetShells / Math.max(1, r.stats.shells))) * 100, 0) + ' %']);
    }
  }
  out(table(['diff', 'player (immortal 600 s)', 'pickups / 10 min', 'flights magnetised', 'shells / plain flight', 'shells / magnet flight', 'land', 'points / min', 'shells by magnet'], r3));
  // 3. flop farming: crates flop = free retry (no heart). Can a weak fling onto the crates grab shells or the bubble?
  let flops = 0, flopShells = 0, flopBubble = 0, tried = 0;
  for (const d of DIFFS) for (let s = 1; s <= 30 * N; s++) for (let lv = 0; lv < 4; lv++) {
    const w = new W({ seed: s * 13 + lv, difficulty: d, level: lv }); w.shotsSinceMagnet = 99; w._newShot(false);
    let bestS = 0, bestB = false;
    for (let a = 20; a <= 85; a += 5) for (let Lp = 0.32; Lp <= 1.2; Lp += 0.04) {
      const r = w.predictShot(pullAt(a * DEG, Lp), 0.5); tried++;
      if (r.type !== 'flop') continue; flops++;
      bestS = Math.max(bestS, r.shells); if (r.magnet) bestB = true;
    }
    if (bestS) flopShells++; if (bestB) flopBubble++;
  }
  out('**Flop farming** (weak flings that come down on the crates = free retry): ' + 4 * 3 * 30 * N + ' shots searched (' + flops + ' flop pulls of ' + tried + '); a flop can grab a shell in ' + pct(flopShells, 4 * 3 * 30 * N) + ' of shots and the magnet bubble in ' + pct(flopBubble, 4 * 3 * 30 * N) + '.');
  // 4. umbrella spam on a kid (rarely uses it) vs a kid who spams
  const r4 = [];
  const kidSpam = Object.assign({}, MODELS.kid4, { tap: 0, spam: true }), kidNo = Object.assign({}, MODELS.kid4, { tap: 0 });
  for (const d of ['easy', 'normal']) {
    const c = [['kid4 (taps 20 %)', mkH('kid4')], ['kid4 never taps', mkH(kidNo)], ['kid4 spams the umbrella', mkH(kidSpam)]].map(([nm, mk]) => {
      const rs = runs(5 * N, { diff: d, maxT: 600, immortal: true, mk });
      const sh = rs.flatMap(r => r.shots).filter(s => s.type !== 'flop');
      return nm + ': ' + pct(sh.filter(s => s.type === 'land').length, sh.length);
    });
    r4.push([d].concat(c));
  }
  out(table(['diff', 'a', 'b', 'c'], r4));
};

/** Easy floor 1 for kids (finish rate) and time to first point */
S.kid = () => {
  out('\n### Easy floor 1 for kids — ' + 60 * N + ' games per row, stop at floor 2, cap 600 s');
  const rows = [];
  for (const nm of ['kid', 'kid4']) for (const d of ['easy', 'normal']) {
    const rs = runs(60 * N, { diff: d, maxT: 600, untilLevel: 1, mk: mkH(nm) });
    const done = rs.filter(r => r.level >= 1), sh = rs.flatMap(r => r.shots.filter(s => s.type !== 'flop'));
    rows.push([nm, d, pct(done.length, rs.length), pct(rs.filter(r => r.over).length, rs.length), pct(sh.filter(s => s.type === 'land').length, sh.length),
      tri(done.map(r => r.t)), tri(rs.map(r => r.firstPoint === null ? 999 : r.firstPoint)), f(mean(rs.map(r => r.hearts.lost)), 1), f(q(rs.map(r => r.hearts.lost - r.hearts.gained), 0.9), 0)]);
  }
  out(table(['model', 'diff', 'finishes floor 1', 'game over on floor 1', 'land', 'time to finish p10/50/90 s', 'first point p10/50/90 s', 'hearts lost (mean)', 'net hearts lost p90'], rows));
};

/** pace: seconds per floor at human pace (immortal) + survival on mortal */
S.pace = () => {
  out('\n### Pace — seconds per floor (median, immortal, 900 s) and shots per floor');
  const rows = [];
  for (const [nm, mk, ds] of [['kid', mkH('kid'), ['easy']], ['kid4', mkH('kid4'), ['easy']], ['adult', mkH('adult'), DIFFS]]) for (const d of ds) {
    const rs = runs(6 * N, { diff: d, maxT: 900, immortal: true, mk });
    const sh = rs.flatMap(r => r.shots).filter(x => x.type !== 'flop');
    const cells = [0, 1, 2, 3].map(z => {
      const a = rs.flatMap(r => r.levels.filter(l => l.level % 4 === z && l.level < 4));
      const b = sh.filter(x => x.zone === z && x.level < 4);
      return (a.length ? f(q(a.map(x => x.t), 0.5)) + ' s (' + f(mean(a.map(x => x.shots)), 1) + ' sh)' : '—') + ', ' + pct(b.filter(x => x.type === 'land').length, b.length);
    });
    rows.push([nm, d].concat(cells));
  }
  out(table(['player', 'diff'].concat(ZN.map(z => z + ' (1st loop)')), rows));
};

/** adult on Normal (mortal): fun, not trivial */
S.adult = () => {
  out('\n### Adult on Normal — mortal, cap 900 s, ' + 12 * N + ' games');
  const rows = [];
  for (const d of ['normal', 'hard']) {
    const rs = runs(12 * N, { diff: d, maxT: 900, mk: mkH('adult') });
    const sh = rs.flatMap(r => r.shots).filter(x => x.type !== 'flop');
    const reach = [1, 2, 3, 4].map(k => pct(rs.filter(r => r.level >= k).length, rs.length));
    rows.push([d, pct(sh.filter(s => s.type === 'land').length, sh.length), tri(rs.map(r => r.t)), pct(rs.filter(r => !r.over).length, rs.length), tri(rs.map(r => r.score)), reach.join(' / '), f(mean(rs.map(r => r.hearts.gained)), 1)]);
  }
  out(table(['diff', 'land', 'survive s p10/50/90', 'survive 15 min', 'score p10/50/90', 'reaches floor 2/3/4/5', 'hearts gained'], rows));
};

/** a flop farmer: before every real shot, repeats weak flings onto the crates (free retries) while one of them still
 *  grabs a shell or the bubble (found with predictShot, like reading the dots), then plays like the casual adult */
class FlopFarmer {
  constructor(F, w, seed, model) { this.w = w; this.h = new Human(F, w, model || MODELS.adult, seed); this.st = 'idle'; this.t = 0; this.flops = 0; this.farmed = 0; }
  findFlop() {
    const w = this.w; let best = null;
    for (let a = 20; a <= 88; a += 4) for (let Lp = 0.32; Lp <= 1.25; Lp += 0.05) {
      const p = pullAt(a * DEG, Lp), r = w.predictShot(p, 0.6);
      if (r.type !== 'flop' || (!r.shells && !r.magnet)) continue;
      const sc = r.value + (r.magnet && w.magnetShots === 0 ? 2 : 0);
      if (!best || sc > best.sc) best = { sc, p };
    }
    return best;
  }
  step(dt) {
    const w = this.w;
    if (w.phase === 'aim') {
      if (this.st === 'idle') { const b = this.findFlop(); if (b) { this.st = 'farm'; this.p = b.p; this.t = 0; } else this.st = 'human'; }
      if (this.st === 'farm') { this.t += dt; w.aim(this.p.x * Math.min(1, this.t / 0.4), this.p.y * Math.min(1, this.t / 0.4)); if (this.t >= 0.6) { w.aim(this.p.x, this.p.y); w.release(); this.flops++; this.st = 'farmfly'; } return; }
      if (this.st === 'human') { this.h.step(dt); return; }
    } else {
      if (this.st === 'farmfly') { if (w.phase === 'flop' || w.phase === 'land' || w.phase === 'plop') this.st = 'idle'; return; }
      if (this.st === 'human') this.h.step(dt);
      if (w.phase !== 'fly' && this.st === 'human') { this.h.step(dt); this.st = 'idle'; }
    }
  }
}
S.flopfarm = () => {
  out('\n### Flop farming — free crate retries used to grab shells / the bubble before each real shot');
  const rows = [];
  for (const d of DIFFS) for (const [nm, mk] of [['adult', mkH('adult')], ['adult + flop farming', (F, w, s) => new FlopFarmer(F, w, s)]]) {
    for (const mortal of [false, true]) {
      const rs = runs(5 * N, { diff: d, maxT: 600, immortal: !mortal, mk });
      const fl = rs.reduce((a, r) => a + r.stats.flops, 0), sh = rs.reduce((a, r) => a + r.stats.shots - r.stats.flops, 0);
      rows.push([d, nm, mortal ? 'mortal' : 'immortal', f(mean(rs.map(r => 60 * r.score / r.t)), 1), f(mean(rs.map(r => r.stats.shells / Math.max(1, r.stats.shots - r.stats.flops))), 2),
        f(fl / Math.max(1, sh), 2), tri(rs.map(r => r.t)), f(mean(rs.map(r => r.stats.hearts)), 1)]);
    }
  }
  out(table(['diff', 'player', 'mode', 'points / min', 'shells per real shot', 'flops per real shot', 'survive s p10/50/90 (cap 600)', 'hearts won back'], rows));
};

if (!secs.length) secs =['audit', 'preview', 'stuck', 'exploits', 'kid', 'pace', 'adult'];
for (const sec of secs) {
  const t0 = Date.now();
  if (!S[sec]) { process.stderr.write('unknown section ' + sec + '\n'); continue; }
  S[sec]();
  process.stderr.write(sec + ' ' + ((Date.now() - t0) / 1000).toFixed(1) + ' s\n');
}
