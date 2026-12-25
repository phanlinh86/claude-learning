// Tinker's Puddle Fling — playtest simulation library (report-only: never edits game code).
// Ported from the fox game's sim. A "variant" = a fresh PGF namespace (its own vm sandbox) with CONFIG / DIFF /
// LEVELS overrides and optional in-memory source replacements, so before/after runs never leak into each other.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');

const DEG = Math.PI / 180;
const JS = path.join(__dirname, '..', '..', 'game', 'js');

/** load rng/world/bot into a fresh sandbox, applying source replacements [[file, from, to], …] in memory */
function loadSrc(src) {
  const sandbox = { console }; sandbox.window = sandbox; vm.createContext(sandbox);
  for (const fname of ['rng.js', 'world.js', 'bot.js']) {
    let code = fs.readFileSync(path.join(JS, fname), 'utf8');
    for (const [file, from, to] of src || []) if (file === fname) {
      if (code.indexOf(from) < 0) throw new Error('patch miss in ' + file + ': ' + from.slice(0, 70));
      code = code.replace(from, to);
    }
    vm.runInContext(code, sandbox, { filename: fname });
  }
  return sandbox.PGF;
}

/** fresh PGF with a patch: { CONFIG, DIFF: {easy: {...}}, LEVELS: [ {...}|null ], src: [...] } */
function variant(patch) {
  patch = patch || {};
  const PGF = loadSrc(patch.src);
  const W = PGF.World;
  if (patch.CONFIG) for (const k in patch.CONFIG) {
    const v = patch.CONFIG[k];
    if (v && typeof v === 'object' && !Array.isArray(v)) Object.assign(W.CONFIG[k], v); else W.CONFIG[k] = v;
  }
  if (patch.DIFF) for (const d in patch.DIFF) Object.assign(W.DIFF[d], patch.DIFF[d]);
  if (patch.LEVELS) patch.LEVELS.forEach((o, i) => { if (o) Object.assign(W.LEVELS[i], o); });
  return PGF;
}

function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
function pullAt(ang, L) { return { x: -Math.cos(ang) * L, y: -Math.sin(ang) * L }; }

// ---------- human player models ----------
// A human looks at the dotted preview (the game's own w.preview(), exactly what is on screen).
//  * if the dots reach the outcome (they stop on the pot / in the puddle) the human reads the landing x off the last dot;
//  * otherwise they EXTRAPOLATE the visible arc: 'naive' = a plain parabola with g = G (fine now: 1 g on every floor),
//    'fit' = gravity estimated from the curvature of the last dots (an adult reading the arc).
// They pick an angle (random range, or along the shell arc; when a magnet bubble is out they aim through it with
// probability magAim — kids love bubbles), choose the pull whose estimated landing hits their target (pot now, partly
// led toward where it drifts), then add hand error (target σ, power σ, angle σ). Shots 1–3 are clumsier (learn[]).
// Flight: random umbrella taps, smart rescue umbrella, or umbrella spam every frame.
const MODELS = {
  // ≈ 5–6 years: slow, coarse, often lets go a bit early, rarely zooms, ignores the planet's gravity when extrapolating
  kid: { think: [2, 4.5], drag: [0.8, 1.6], ang: [25, 62], solAng: 0, magAim: 0.5, sig: 1.0, learn: [1.7, 1.35, 1.1, 1], lead: 0,
    angSig: 6, powSig: 0.07, extrap: 'naive', weak: 0.12, weakK: [0.6, 0.85], tap: 0.12, smart: 0, cancel: 0.05 },
  // a younger / clumsier kid (≈ 4): sensitivity check
  kid4: { think: [2.5, 5.5], drag: [0.9, 1.9], ang: [20, 66], solAng: 0, magAim: 0.3, sig: 1.35, learn: [1.8, 1.4, 1.15, 1], lead: 0,
    angSig: 8, powSig: 0.1, extrap: 'naive', weak: 0.2, weakK: [0.5, 0.85], tap: 0.2, smart: 0, cancel: 0.08 },
  // casual adult: quick, follows the shell arc half the time, half-leads the drifting pad, rescues with a zoom
  adult: { think: [0.8, 1.8], drag: [0.4, 0.8], ang: [30, 60], solAng: 0.5, magAim: 0.85, sig: 0.45, learn: [1.4, 1.1, 1], lead: 0.5,
    angSig: 2, powSig: 0.025, extrap: 'fit', weak: 0, weakK: [1, 1], tap: 0, smart: 0.6, cancel: 0 },
  // spam exploiter: no thinking, drags fast, releases at once, hammers the screen in every flight
  spam: { think: [0.15, 0.3], drag: [0.12, 0.25], ang: [35, 55], solAng: 0, sig: 0.7, learn: [1, 1], lead: 0.3,
    angSig: 4, powSig: 0.05, extrap: 'fit', weak: 0, weakK: [1, 1], tap: 0, smart: 0, spam: true, cancel: 0 },
  // adult who never looks at the dots (plain parabola in the head): how much the preview helps
  blind: { think: [0.8, 1.8], drag: [0.4, 0.8], ang: [30, 60], solAng: 0, sig: 0.45, learn: [1, 1], lead: 0.5,
    angSig: 2, powSig: 0.025, extrap: 'prev', weak: 0, weakK: [1, 1], tap: 0, smart: 0, cancel: 0 }
};

/** where the human THINKS this pull lands, from what the preview shows. Leaves w.pull as it was.
 *  mode 'prev' = ignores the dots, plain parabola (no shells / cloudlets / drift in the head). */
function estLanding(PGF, w, pull, mode) {
  const C = PGF.World.CONFIG, keep = w.pull, kp = w._pulled;
  if (mode === 'prev') {
    const gK = PGF.World.levelGK(Math.max(0, w.level - 1)), v = PGF.World.launchVelocity(pull.x, pull.y, gK);
    const r = PGF.World.bodyLand(C.SLING.x + pull.x, C.SLING.y + pull.y, v.vx, v.vy, C.DOCK_TOP, C.G * gK);
    return { x: r.x, seen: false };
  }
  w.pull = { x: pull.x, y: pull.y };
  const n = w.previewCount(), pts = w.preview(n);
  w.pull = keep; w._pulled = kp;
  const every = Math.max(1, Math.round(C.PREVIEW_DT / C.STEP)), dt = every * C.STEP;
  if (!pts.length) return { x: C.SLING.x, seen: true };
  const last = pts[pts.length - 1];
  if (pts.length < n) return { x: last.x, seen: true };                     // dots end at the outcome
  if (pts.length < 3) return { x: last.x, seen: false };
  const a = pts[pts.length - 3], b = pts[pts.length - 2], c = last;
  let g = C.G;
  if (mode === 'fit') g = clamp(-(c.y - 2 * b.y + a.y) / (dt * dt), 3, 16);
  const vx = (c.x - b.x) / dt, vy = (c.y - b.y) / dt - 0.5 * w.gravity() * dt;   // true velocity at the last dot
  const yc = C.DOCK_TOP + C.FOOT;                                            // bottom touches the pad top
  const disc = vy * vy + 2 * g * (c.y - yc);
  if (disc < 0) return { x: c.x, seen: false };
  const T = (vy + Math.sqrt(disc)) / g;
  return { x: c.x + vx * T, seen: false, T };
}

/** pull length along ang whose ESTIMATED landing (estLanding) is closest to X (coarse grid + local bisection) */
function pullForTarget(PGF, w, ang, X, mode) {
  const C = PGF.World.CONFIG;
  let best = null;
  for (let L = C.PULL_MIN + 0.02; L <= C.PULL_MAX + 1e-9; L += 0.1) {
    const e = estLanding(PGF, w, pullAt(ang, L), mode), d = Math.abs(e.x - X);
    if (!best || d < best.d) best = { L, d, e };
  }
  let lo = Math.max(C.PULL_MIN, best.L - 0.1), hi = Math.min(C.PULL_MAX, best.L + 0.1);
  for (let i = 0; i < 9; i++) {
    const m = (lo + hi) / 2, e = estLanding(PGF, w, pullAt(ang, m), mode);
    if (Math.abs(e.x - X) < best.d) best = { L: m, d: Math.abs(e.x - X), e };
    if (e.x < X) lo = m; else hi = m;
  }
  return best;
}

class Human {
  constructor(PGF, w, model, seed) {
    this.PGF = PGF; this.w = w; this.m = model; this.r = new PGF.RNG(seed * 13 + 5);
    this.st = 'think'; this.tt = 0; this.shot = 0; this.taps = []; this.flT = 0; this._chk = 0;
    this.lastSeen = []; this.newThink();
  }
  newThink() { const r = this.r, m = this.m; this.think = r.range(m.think[0], m.think[1]); this.drag = r.range(m.drag[0], m.drag[1]); }
  plan(final) {
    const PGF = this.PGF, w = this.w, C = PGF.World.CONFIG, m = this.m, r = this.r;
    if (!final) {                                      // decide angle + personal errors once per shot
      const learn = m.learn[Math.min(this.shot, m.learn.length - 1)];
      const bub = w.magnetBubble && w.solution && r.chance(m.magAim || 0);
      this.ang = bub ? w.solution.angle + r.gauss() * 2 * DEG
        : w.solution && r.chance(m.solAng) ? w.solution.angle + r.gauss() * 4 * DEG : r.range(m.ang[0], m.ang[1]) * DEG;
      this.aimBubble = !!bub;
      this.err = { x: r.gauss() * m.sig * learn, p: r.gauss() * m.powSig * learn, a: r.gauss() * m.angSig * DEG * learn,
        weak: r.chance(m.weak) ? r.range(m.weakK[0], m.weakK[1]) : 1 };
    }
    const wg = w.dock, future = PGF.World.dockX(wg, wg.t + 1.7);
    // aiming through the bubble: the shot that also lands on the pot along the shell arc
    const X = (this.aimBubble ? wg.baseX : wg.x + (future - wg.x) * m.lead) + this.err.x;
    const b = pullForTarget(PGF, w, this.ang, X, m.extrap);
    this.seen = b.e.seen;
    const L = clamp(b.L * (1 + this.err.p) * this.err.weak, 0.05, C.PULL_MAX);
    return pullAt(this.ang + this.err.a, L);
  }
  step(dt) {
    const w = this.w, m = this.m, r = this.r;
    if (w.phase === 'aim') {
      this.tt += dt;
      if (this.st !== 'think' && this.st !== 'drag') { this.st = 'think'; this.tt = 0; this.newThink(); }
      if (this.st === 'think' && this.tt >= this.think) { this.pull = this.plan(false); this.st = 'drag'; this.tt = 0; }
      if (this.st === 'drag') {
        const k = Math.min(1, this.tt / this.drag);
        w.aim(this.pull.x * k, this.pull.y * k);
        if (k >= 1) {
          if (r.chance(m.cancel)) { w.cancelAim(); this.st = 'think'; this.tt = 0; this.newThink(); return; }
          const p = this.plan(true);                   // final adjustment with what the preview shows now
          w.aim(p.x, p.y);
          this.relSeen = this.seen;
          if (!w.release()) { this.st = 'think'; this.tt = 0; this.newThink(); return; }
          this.st = 'fly'; this.flT = 0; this._chk = 0;
          this.taps = r.chance(m.tap) ? [r.range(0.2, 1.6)] : [];
        }
      }
    } else if (w.phase === 'fly') {
      this.flT += dt;
      if (m.spam) w.puff();
      for (const t of this.taps) if (this.flT >= t) w.puff();
      if (m.smart > 0 && !w.puffed) {
        this._chk -= dt;
        if (this._chk <= 0) {
          this._chk = 0.15;
          if (w.tinker.vy < 0.5) {
            const now = w.predictShot(null, 0);
            if (now.type !== 'land' && now.off < 0) { const fl = w.predictShot(null, 0, 0); if (fl.type === 'land' && r.chance(m.smart)) w.puff(); }
          }
        }
      }
    } else if (this.st === 'fly') { this.st = 'done'; this.shot++; }
  }
}

/** PGF.Bot wrapped to the same interface */
class BotPlayer {
  constructor(PGF, w, skill, seed) { this.w = w; this.b = new PGF.Bot(w, { skill, seed: seed * 7 + 1 }); }
  step(dt) { this.b.step(dt); }
}

// ---------- the game runner ----------
/** play one game; opts: diff, seed, maxT, immortal, level, mk(PGF, w, seed) → player, untilLevel, hook(w, e) */
function play(PGF, opts) {
  const w = new PGF.World({ seed: opts.seed, difficulty: opts.diff, level: opts.level || 0 });
  if (opts.immortal) w.hearts = w.maxHearts = 1e6;
  const pl = opts.mk(PGF, w, opts.seed);
  const dt = 1 / 60, maxT = opts.maxT || 900;
  let t = 0, lastLv = 0, firstPoint = null, lvShots = 0, flyStart = 0, aimStart = 0, flopRun = 0, maxFlopRun = 0;
  const shots = [], levels = [], hearts = { lost: 0, gained: 0 }, bad = [];
  let flying = false, shotFlies = 0, nextCheck = 0, shotMag = false, shotBubble = false, shotPulled = 0;
  while (w.phase !== 'over' && t < maxT) {
    pl.step(dt); w.update(dt); t += dt;
    if (w.phase === 'fly' && w.phaseT > PGF.World.CONFIG.MAX_FLIGHT + 1) bad.push('fly>' + PGF.World.CONFIG.MAX_FLIGHT + 's t=' + t.toFixed(1));
    if (t >= nextCheck) {
      nextCheck = t + 0.5;
      const n = w.tinker;
      if (![n.x, n.y, n.vx, n.vy, n.squash, w.dock.x, w.score].every(isFinite)) bad.push('NaN t=' + t.toFixed(1));
    }
    for (const e of w.drainEvents()) {
      if (opts.hook) opts.hook(w, e);
      if ((e.type === 'fly' || e.type === 'land') && firstPoint === null) firstPoint = t;
      if (e.type === 'fly') {
        if (!flying && shots.length) { const ls = shots[shots.length - 1]; ls.shells++; if (e.pulled) ls.pulled++; }   // pulled shells arriving after the outcome
        else { shotFlies++; if (e.pulled) shotPulled++; }
      }
      if (e.type === 'launch') { flying = true; flyStart = t; shotMag = !!e.magnet; shotBubble = !!w.magnetBubble; }
      if (e.type === 'magnet') shotMag = true;
      if (e.type === 'land' || e.type === 'plop' || e.type === 'flop') {
        flying = false;
        shots.push({ type: e.type, bull: !!e.bull, t, level: w.level, zone: w.zone, lvShot: lvShots++, shells: shotFlies,
          flightT: t - flyStart, seen: pl.relSeen, idx: shots.length, mag: shotMag, bubble: shotBubble, pulled: shotPulled });
        shotFlies = 0; shotPulled = 0;
        if (e.type === 'flop') { flopRun++; maxFlopRun = Math.max(maxFlopRun, flopRun); } else flopRun = 0;
      }
      if (e.type === 'levelUp') { levels.push({ level: e.level - 1, t: t - lastLv, shots: lvShots }); lastLv = t; lvShots = 0; }
      if (e.type === 'heartLost') hearts.lost++;
      if (e.type === 'heartGain') hearts.gained++;
    }
    if (opts.untilLevel !== undefined && w.level >= opts.untilLevel) break;
  }
  return { t, over: w.phase === 'over', score: w.score, level: w.level, landings: w.stats.landings, stats: w.stats,
    shots, levels, hearts, firstPoint, bad, maxFlopRun, w };
}

// ---------- stats ----------
function q(arr, p) { if (!arr.length) return NaN; const a = arr.slice().sort((x, y) => x - y); return a[Math.min(a.length - 1, Math.floor(p * (a.length - 1) + 0.5))]; }
function mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; }
function pct(n, d) { return d ? (100 * n / d).toFixed(0) + ' %' : '—'; }
function f(x, d) { return isFinite(x) ? x.toFixed(d === undefined ? 0 : d) : '—'; }
function table(head, rows) {
  return '| ' + head.join(' | ') + ' |\n|' + head.map(() => '---').join('|') + '|\n' + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n';
}

module.exports = { variant, loadSrc, play, MODELS, Human, BotPlayer, estLanding, pullForTarget, pullAt,
  q, mean, pct, f, table, DEG, clamp };
