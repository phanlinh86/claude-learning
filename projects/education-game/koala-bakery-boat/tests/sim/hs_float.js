#!/usr/bin/env node
// Bubu's Teacup Boat — HIGH-SPEED playtest of the FLOATING feel + fork choice (replaces hs_moon.js; report-only, never edits game/js).
//   node tests/sim/hs_float.js [--part micro,fork,sessions] [--n 30] [--ages 3,4,5,6,7] [--models typical,slow3,early,dropoff,...]
//                              [--config '{…}'] [--jobs 2] [--tag x]
// Parts:
//   micro    — scripted drags on real maps (6 shapes × ages × finger speeds 200/400/600/900 px/s × seeds): the finger slides along the
//              canal and STOPS (held): lag behind the finger at the stop (road px), overshoot past the finger's point, reverse bobs,
//              settling time (|D| < 1 px and v < 4 px/s), and a lift while moving (coast shortfall: how far behind the finger the boat
//              ends); plus "chase" — a quick child who stops pointing 0.25 s after the finger reaches the door: did the boat arrive?
//   fork     — every house of every forked map (≈ 6 shapes × 5 ages × seeds), the finger (a) follows the canal with ± 0–0.45·roadW
//              wobble, (b) cuts the corner (from 40 px before the fork straight to the house's door), (c) cuts the corner from the
//              start point — at 300 / 650 px/s: which branch does the boat take at each fork (landscape vs portrait)?
//   sessions — whole sessions per model × age with a per-sub-step probe (P._stepCart wrapped IN THIS PROCESS ONLY): |heave|, |roll|,
//              |lean|, |lean + roll|, finger→boat lag while held (share of held time > 120 / 200 px), overshoots, swirls (per delivery,
//              ≤ 1 s apart = spin dithering), wake puffs alive (max) / per 100 px, bumps with a splash, flag |antennaRot| while
//              driving / resting (p50 / p95 / max, pinned at the clamp), fork passes against the child's intent, wrong houses the child
//              did NOT mean, events off screen.
// Output: tests/sim/out/float_<tag>.md / .json
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');
const KB = L.KB;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 30), config = JSON.parse(get('config', '{}'));
const PARTS = get('part', 'micro,fork,sessions').split(',');
const MODELS = get('models', 'typical,slow3,early,dropoff,offroad,tapper,spammer,botT0.8,bot1').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);
const isPortrait = vp => L.VIEWPORTS[vp].H > L.VIEWPORTS[vp].W;
const NON_POS = ['session', 'talkAsk', 'talkResult', 'levelDone', 'sessionDone', 'talk'];

/* ---------------------------------------------------------------- helpers */
function chainTo(roads, hid) { const out = []; let e = roads.edges.find(q => q.id === 'to_' + hid); while (e) { out.unshift(e.id); const from = e.from; e = roads.edges.find(q => q.to === from); } return out; }
function dirTo(w) {   // D (road px from the boat to the finger's point) and d0 (+1 / −1 the way the path starts along the boat's edge)
  const c = w.cart; if (!c.tgt || !w.roads) return { D: 0, d0: 0 };
  const e1 = w._edge(c.edge), e2 = w._edge(c.tgt.edge); if (!e1 || !e2) return { D: 0, d0: 0 };
  const p = KB.Roads.path(w.roads, e1, c.s, e2, c.tgt.s), sg = p.segs[0];
  const d0 = sg.b > sg.a + 1e-9 ? 1 : sg.b < sg.a - 1e-9 ? -1 : (p.segs[1] ? (p.segs[1].b >= p.segs[1].a ? 1 : -1) : 0);
  return { D: p.len, d0 };
}
/** Deep copy keeping prototypes + shared references (the world holds no closures: a clone steps exactly like the original). */
function deepClone(o, m) {
  m = m || new Map();
  if (o === null || typeof o !== 'object') return o;
  if (m.has(o)) return m.get(o);
  let c;
  if (Array.isArray(o)) { c = []; m.set(o, c); for (let i = 0; i < o.length; i++) c[i] = deepClone(o[i], m); return c; }
  c = Object.create(Object.getPrototypeOf(o)); m.set(o, c);
  for (const k of Object.keys(o)) c[k] = deepClone(o[k], m);
  return c;
}
/* ---------------------------------------------------------------- --patch aim (a PROPOSED world.js change, applied to the world
 * INSTANCE only): while the boat is held and the finger is more than roadW/2 + AIMPAD px off every canal, the finger is projected only
 * onto the canals that lead to the house nearest the finger (a child cutting across the counter towards a house means THAT house).
 * --patch aimdir: the same, but the house is the one the finger is HEADING for (its door direction from the boat within ≈ 45° of the
 * boat → finger direction); pointing at no house keeps the plain projection.
 * --patch commit: a held boat only moors at a house when the finger is at that house too (else it waits before the pier).
 * --patch offwait: while the finger is more than roadW/2 + AIMPAD off every canal it never picks a NEW branch — it only moves the boat
 * along its own edge and the edges back to the jug (the boat waits at the fork); a finger ON a house (its hit box) makes that house's mooring point the target. */
let PATCH = get('patch', ''), AIMPAD = +get('aimpad', 30);   // workers get them with each job
function applyPatch(w) {
  if (w && /commit/.test(PATCH)) {
    // commit: while the finger HOLDS the boat it only knocks at a house when the finger is at that house too (its hit box, or ≤ 160 px
    // from the boat); otherwise the boat waits just before the pier and follows the finger back out (world.js update() 'play' + _arrive)
    const a0 = KB.World.prototype._arrive;
    w._arrive = function (h) {
      const c = this.cart, f = this.finger;
      if (c.state === 'drag' && f.down) {
        const b = this.houseHit(h.id), inBox = b && f.x >= b.x0 && f.x <= b.x1 && f.y >= b.y0 && f.y <= b.y1, ch = this.cartHit();
        if (!inBox && Math.hypot(f.x - ch.x, f.y - ch.y) > 160) { const e = this._edge(c.edge); c.s = Math.min(c.s, e.stopS - this.cfg.arriveTol - 0.5); c.spd = 0; this._placeCart(); return; }
      }
      return a0.call(this, h);
    };
  }
  if (!w || !/aim|offwait/.test(PATCH)) return w;
  const R = KB.Roads, pm = KB.World.prototype.pointerMove;
  w.pointerMove = function (x, y) {
    const g = this._g, c = this.cart;
    if (!(g && g.kind === 'cart' && c.state === 'drag' && this.roads)) return pm.call(this, x, y);
    g.maxD = Math.max(g.maxD, Math.hypot(x - g.x0, y - g.y0)); this.finger.x = x; this.finger.y = y; g.x = x; g.y = y;
    let p = R.project(this.roads, x, y, this._dragEdge, this.cfg.grabHyst);
    if (p && p.d > this.layout.roadW / 2 + AIMPAD && this.houses.length) {
      let best = null, bd = 1e9;
      if (/offwait/.test(PATCH)) {   // off the canal: never pick a NEW branch — only the boat's own edge and the edges back to the jug
        const hh = this._houseAt(x, y);   // … unless the finger is ON a house: then that house's mooring point is the target
        if (hh) { const he = this._edge('to_' + hh.id); if (he) { this._dragEdge = he; c.tgt = { edge: he.id, s: he.stopS, house: null }; return; } }
        const ids = [], byId = id => this.roads.edges.find(q => q.id === id);
        let e = byId(c.edge); while (e) { ids.push(e.id); const from = e.from; e = this.roads.edges.find(q => q.to === from); }
        const pa = R.project({ edges: this.roads.edges.filter(q => ids.includes(q.id)) }, x, y);
        if (pa) { this._dragEdge = pa.e; c.tgt = { edge: pa.e.id, s: this._clampS(pa.e, pa.s), house: null }; }
        return;
      }
      if (/aimdir/.test(PATCH)) {   // the house the finger is HEADING for: door direction from the boat closest to boat → finger
        const fx = x - c.x, fy = y - c.y, fl = Math.hypot(fx, fy) || 1;
        for (const h of this.houses) { const hx = h.x - c.x, hy = h.y - 0.4 * h.S - c.y, hl = Math.hypot(hx, hy) || 1, cos = (fx * hx + fy * hy) / (fl * hl); if (-cos < bd) { bd = -cos; best = h; } }
        if (-bd < 0.7) best = null;   // pointing at no house in particular: keep the plain projection
      } else for (const h of this.houses) { const d = Math.hypot(x - h.x, y - (h.y - 0.4 * h.S)); if (d < bd) { bd = d; best = h; } }
      const ids = best ? chainTo(this.roads, best.id) : [], sub = { edges: this.roads.edges.filter(e => ids.includes(e.id)) };
      const pa = sub.edges.length ? R.project(sub, x, y) : null;
      if (pa) p = pa;
    }
    if (p && p.d <= this.layout.roadW / 2 + this.cfg.projectR + (p.d > this.layout.roadW / 2 + AIMPAD ? 400 : 0)) { this._dragEdge = p.e; c.tgt = { edge: p.e.id, s: this._clampS(p.e, p.s), house: null }; }
  };
  return w;
}
const SNAP = new Map();
/** Play the session with the quick bot until an interactive moment (cart waiting, nothing held) after `skipDel` deliveries
 *  (cached per job: later calls get a fresh deep copy of the same moment). */
function reachPlay(o, skipDel) {
  const key = [o.seed, o.vp, o.age, skipDel, JSON.stringify(o.config)].join('|');
  if (!SNAP.has(key)) { SNAP.clear(); SNAP.set(key, reachPlay0(o, skipDel)); }
  const w = SNAP.get(key); return w ? applyPatch(deepClone(w)) : null;
}
function reachPlay0(o, skipDel) {
  const w = L.mkWorld(o), bot = new KB.Bot(w, { skill: 1, seed: o.seed + 3, pace: 'quick' });
  w.newSession();
  let del = 0, t = 0;
  while (t < 600 && w.state !== 'sessionDone') {
    if (del >= skipDel && w.interactive && w.cart.state === 'wait' && !w._g && w.answer() && w.roads) { return w; }
    bot.step(1 / 30); w.update(1 / 30); t += 1 / 30;
    for (const e of w.drainEvents()) { bot.onEvent(e); if (e.type === 'right') del++; }
    if (del >= skipDel && w._g && w.cart.state === 'wait') { /* bot holding: let it finish */ }
  }
  return null;
}
/** Slide a finger along pts at `speed` px/s (moves every 1/60 s, world stepped 1/120), wobble ± wob across; returns the frames. */
function slide(w, pts, speed, o) {
  o = o || {};
  const fr = [], H = 1 / 120;
  let x = pts[0][0], y = pts[0][1], i = 0, mt = 0, t = 0, cum = 0, ph = o.ph || 0;
  const kind = w.pointerDown(x, y);
  if (kind !== 'cart') return { kind, fr };
  const total = pts.reduce((a, p, k) => a + (k ? Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1]) : 0), 0), stopAt = (o.stopAt || 2) * total;
  let held = 0, lifted = false, tStop = null;
  while (t < 30) {
    t += H; mt += H;
    if (mt >= 1 / 60 - 1e-9 && i < pts.length - 1 && cum < stopAt) {
      let left = speed * mt; mt = 0;
      while (left > 0 && i < pts.length - 1) {
        const [bx, by] = pts[i + 1], d = Math.hypot(bx - x, by - y);
        if (d <= left) { left -= d; cum += d; i++; x = bx; y = by; } else { x += (bx - x) * left / d; y += (by - y) * left / d; cum += left; left = 0; }
      }
      const j = Math.min(pts.length - 1, i + 1), tx = pts[j][0] - x, ty = pts[j][1] - y, tl = Math.hypot(tx, ty) || 1, wb = (o.wob || 0) * Math.sin(ph + cum / 55);
      w.pointerMove(x - ty / tl * wb, y + tx / tl * wb);
    } else if (!(i < pts.length - 1 && cum < stopAt)) {
      if (tStop === null) tStop = t;
      held += H;
      if (!lifted && held >= (o.hold !== undefined ? o.hold : 2)) { lifted = true; w.pointerUp(x, y); }
    }
    w.update(H);
    const c = w.cart, dd = dirTo(w);
    fr.push({ t, stopped: tStop !== null, lifted, spd: c.spd, mdir: c.mdir, D: dd.D, d0: dd.d0, s: c.s, edge: c.edge, state: c.state, x: c.x, y: c.y, fx: x, fy: y, phase: w.phase, heave: c.heave });
    if (lifted && (c.state !== 'coast' || (c.spd < 0.5)) && t - tStop > (o.hold || 0) + 0.2) break;
    if (w.phase !== 'play') break;
    if (o.until && o.until(w, t, tStop)) break;
  }
  return { kind, fr, tStop };
}

/* ---------------------------------------------------------------- part: micro (stop / overshoot / settle / lag / coast) */
function microOne(o) {
  const res = [];
  for (const speed of [200, 400, 600, 900]) {
    // A: slide 0.6 of the way to the right house (≤ 420 px), stop and hold 2 s
    let w = reachPlay(o, o.skip);
    if (!w) continue;
    const id = w.answer().houseId, rt = w.route(id), ch = w.cartHit();
    let tot = 0; for (let k = 1; k < rt.length; k++) tot += Math.hypot(rt[k][0] - rt[k - 1][0], rt[k][1] - rt[k - 1][1]);
    const frac = Math.min(0.6, 420 / Math.max(1, tot));
    const pts = [[ch.x, ch.y]].concat(rt);
    const r = slide(w, pts, speed, { stopAt: frac, hold: 2 });
    if (r.kind !== 'cart' || r.tStop === null) continue;
    const fr = r.fr, i0 = fr.findIndex(f => f.stopped), atStop = fr[i0];
    // the finger has stopped: overshoot = D while the boat is past the point (moving away / d0 against mdir); settle = last frame with |D| ≥ 1 or v ≥ 4
    let over = 0, revs = 0, lastMd = atStop.mdir, settle = null, lagMax = 0;
    for (let k = 0; k < i0; k++) if (fr[k].t > 0.3) lagMax = Math.max(lagMax, fr[k].D);
    for (let k = i0; k < fr.length; k++) {
      const f = fr[k]; if (f.lifted) break;
      if (f.spd > 0.5 && f.d0 && f.d0 !== f.mdir) over = Math.max(over, f.D);
      if (f.spd > 0.5 && f.mdir !== lastMd) { revs++; lastMd = f.mdir; }
      if (f.D >= 1 || f.spd >= 4) settle = f.t - atStop.t;
    }
    // B: the same, lifted 0.05 s after the stop… and C: lifted while still moving at full speed (finger never stops)
    let w2 = reachPlay(o, o.skip), short = null, coastEnd = null;
    if (w2) {
      const ch2 = w2.cartHit(), id2 = w2.answer().houseId, rt2 = w2.route(id2);
      const r2 = slide(w2, [[ch2.x, ch2.y]].concat(rt2), speed, { stopAt: frac, hold: 0 });
      if (r2.kind === 'cart' && r2.tStop !== null) {
        const last = r2.fr[r2.fr.length - 1], f0 = r2.fr.find(f => f.stopped);
        short = f0 ? f0.D : null; coastEnd = last.state === 'auto' ? -1 : last.D;   // −1 = it auto-rolled into the house
      }
    }
    res.push({ vp: o.vp, age: o.age, speed, lagAtStop: atStop.D, lagMax, over, revs, settle: settle === null ? 0 : settle, liftLag: short, liftEnd: coastEnd });
  }
  // D: "chase": a quick child slides the whole way to the door at 900 px/s and lifts 0.25 s after reaching it
  for (const speed of [600, 900]) {
    const w = reachPlay(o, o.skip); if (!w) continue;
    const id = w.answer().houseId, ch = w.cartHit(), rt = w.route(id);
    const r = slide(w, [[ch.x, ch.y]].concat(rt), speed, { hold: 0.25, until: (ww) => ww.phase !== 'play' || ww.cart.state === 'arrive' });
    if (r.kind !== 'cart') continue;
    // let it run 3 s more without a finger
    let arrived = w.phase !== 'play' || w.cart.state === 'auto' || w.cart.state === 'arrive';
    for (let k = 0; k < 360 && !arrived; k++) { w.update(1 / 120); for (const e of w.drainEvents()) if (e.type === 'right' || e.type === 'wrong') arrived = true; if (w.cart.state === 'auto') arrived = true; }
    const lagEnd = r.fr.find(f => f.stopped);
    res.push({ vp: o.vp, age: o.age, speed, chase: true, arrived, lagAtDoor: lagEnd ? lagEnd.D : 0 });
  }
  return res;
}

/* ---------------------------------------------------------------- part: fork choice */
function forkOne(o) {
  const out = [];
  const base = reachPlay(o, o.skip);
  if (!base || !base.roads || base.roads.forks < 1) return out;
  const R = base.roads, forks = R.nodes.filter(n => n.kind === 'fork');
  for (const h of base.houses) for (const how of ['road', 'corner', 'chord']) for (const speed of [300, 650]) {
    const w = reachPlay(o, o.skip); if (!w || !w.roads) continue;
    const want = chainTo(w.roads, h.id), ch = w.cartHit();
    let pts;
    const rt = w.route(h.id);
    if (how === 'road') pts = [[ch.x, ch.y]].concat(rt);
    else if (how === 'chord') pts = [[ch.x, ch.y], [h.x, h.y - 0.35 * h.S]];
    else {   // follow the canal until 40 px before the first fork, then straight at the door
      const f1 = forks[0]; let k = rt.findIndex(p => Math.hypot(p[0] - f1.x, p[1] - f1.y) < 50);
      if (k < 0) k = 0;
      pts = [[ch.x, ch.y]].concat(rt.slice(0, k + 1)).concat([[h.x, h.y - 0.35 * h.S]]);
    }
    const wob = how === 'road' ? (o.seed % 4) * 0.15 * w.layout.roadW : 0;
    const seen = [], r = slide(w, pts, speed, { wob, hold: 1.5, ph: o.seed, until: ww => ww.phase !== 'play' });
    if (r.kind !== 'cart') continue;
    const deep = {};
    for (const f of r.fr) { if (!seen.length || seen[seen.length - 1] !== f.edge) seen.push(f.edge); deep[f.edge] = Math.max(deep[f.edge] || 0, f.s); }
    // let a release roll on
    let result = null;
    for (let k = 0; k < 600 && w.phase === 'play' && w.cart.state !== 'wait'; k++) { w.update(1 / 120); if (!seen.includes(w.cart.edge)) seen.push(w.cart.edge); }
    for (const e of w.drainEvents()) if (e.type === 'right' || e.type === 'wrong') result = e.houseId === h.id || e.type === 'right' && e.houseId === h.id ? 'meant' : 'other';
    if (!result && w.phase !== 'play') result = (w.cur && w.cart.edge === 'to_' + h.id) ? 'meant' : 'other';
    // the first branch the boat entered after each fork vs the meant one
    let wrongBranch = 0, passes = 0, wrongDeep = 0;
    for (const f of forks) {
      const kids = w.roads.edges.filter(e => e.from === f.id).map(e => e.id), firstKid = seen.find(id => kids.includes(id));
      if (!firstKid) continue;
      const wantKid = kids.find(id => want.includes(id));
      if (!wantKid) continue;   // this fork is not on the way
      passes++; if (firstKid !== wantKid) { wrongBranch++; if ((deep[firstKid] || 0) > 30) wrongDeep++; }
    }
    const endEdge = w.cart.edge;
    out.push({ vp: o.vp, portrait: isPortrait(o.vp), age: o.age, how, speed, passes, wrongBranch, wrongDeep, onWay: want.includes(endEdge), arrived: result, n: w.houses.length, forks: w.roads.forks });
  }
  return out;
}

/* ---------------------------------------------------------------- part: sessions with a sub-step probe */
let PROBE = null;
const P = KB.World.prototype, _stepCart = P._stepCart;
P._stepCart = function (h) {
  const q = PROBE, mine = q && this === q.w;
  const r = _stepCart.call(this, h);
  if (!mine || this.state !== 'round') return r;
  const c = this.cart, cfg = this.cfg;
  if (c.alpha <= 0) return r;
  q.maxHeave = Math.max(q.maxHeave, Math.abs(c.heave)); q.maxRoll = Math.max(q.maxRoll, Math.abs(c.roll));
  q.maxLean = Math.max(q.maxLean, Math.abs(c.lean)); q.maxTilt = Math.max(q.maxTilt, Math.abs(c.lean + c.roll));
  const drv = c.spd > 40, a = Math.abs(c.antennaRot);
  if (drv) { q.drvT += h; q.antDrv.push(a); } else if (c.spd < 1) { q.restT += h; if ((q.k++ & 7) === 0) q.antRest.push(a); }
  if (a >= cfg.antennaMax - 1e-3) q.pinT += h;
  if (c.state === 'drag' && this.finger.down && c.tgt && (q.k2++ & 3) === 0) {
    const dd = dirTo(this);
    q.held += 4 * h; q.lags.push(dd.D);
    if (dd.D > 120) q.far120 += 4 * h; if (dd.D > 200) q.far200 += 4 * h;
    const tk = c.tgt.edge + ':' + Math.round(c.tgt.s);
    if (tk !== q.tk) { q.tk = tk; q.tkT = this.time; }
    if (this.time - q.tkT > 0.15 && c.spd > 0.5 && dd.d0 && dd.d0 !== c.mdir) q.over = Math.max(q.over, dd.D), q.overT += 4 * h;
  }
  let nw = 0; for (const p of this.puffs) if (p.kind === 'wake') nw++;
  q.maxWake = Math.max(q.maxWake, nw); q.maxPuffs = Math.max(q.maxPuffs, this.puffs.length);
  if (c.spd > 2) q.dist += c.spd * h;
  return r;
};
const W0 = P._wake; P._wake = function () { if (PROBE && this === PROBE.w) PROBE.wakes++; return W0.apply(this, arguments); };
let inBump = false;
const S0 = P._splash; if (S0) P._splash = function () { if (PROBE && this === PROBE.w && inBump) PROBE.splashes++; return S0.apply(this, arguments); };
const B0 = P._bump; P._bump = function (e, s) { if (PROBE && this === PROBE.w) { PROBE.bumps++; if (this.cart.spd > 80) PROBE.bumpsFast++; } inBump = true; try { return B0.call(this, e, s); } finally { inBump = false; } };

function sessionOne(o) {
  const w = applyPatch(L.mkWorld(o)), kid = L.makeModel(o.model, w, o.age, o.seed + 1);
  // remember what the child MEANT (the house of the drag / tap it planned)
  let intent = null;
  if (kid.act) { const a0 = kid.act.bind(kid); kid.act = function () { a0(); const q = this.pending; if (q && q.kind === 'drag') intent = q.id; else if (q && q.kind === 'tap') { const hh = w._houseAt(q.x, q.y); intent = hh ? hh.id : null; } else intent = null; }; }
  const q = PROBE = { w, maxHeave: 0, maxRoll: 0, maxLean: 0, maxTilt: 0, drvT: 0, restT: 0, antDrv: [], antRest: [], pinT: 0, k: 0, k2: 0, held: 0, lags: [], far120: 0, far200: 0,
    over: 0, overT: 0, maxWake: 0, maxPuffs: 0, dist: 0, wakes: 0, splashes: 0, bumps: 0, bumpsFast: 0 };
  const S = { model: o.model, age: o.age, vp: o.vp, portrait: isPortrait(o.vp), done: false, rounds: [], chapters: [], swirls: 0, swirlDither: 0, dels: 0, wrong: 0, unmeant: 0,
    forkPass: 0, forkAgainst: 0, forkDeep: 0, offEv: 0, hints: 0, assists: 0, stars: [], fingerFail: 0, dragRightOnly: 0 };
  w.newSession();
  let t = 0, lastSw = -9, R = null, chap = null, prevEdge = null, rightDrags = 0;
  const dt = 1 / 30;
  while (w.state !== 'sessionDone' && t < 1800) {
    kid.step(dt); w.update(dt); t += dt;
    const c = w.cart;
    // fork passes while the child holds the boat with a known intent
    if (w.roads && c.edge !== prevEdge) {
      const e = w._edge(c.edge), from = e && w._node(e.from);
      if (c.state === 'drag' && from && from.kind === 'fork' && intent && w.houseById(intent) && prevEdge && w._edge(prevEdge) && w._edge(prevEdge).to === from.id) {
        const want = chainTo(w.roads, intent), kids = w.roads.edges.filter(x => x.from === from.id).map(x => x.id);
        if (kids.some(id => want.includes(id))) { S.forkPass++; if (!want.includes(c.edge)) { S.forkAgainst++; S._watch = c.edge; } }
      }
      prevEdge = c.edge;
    }
    if (S._watch) { if (c.edge !== S._watch) S._watch = null; else if (c.s > 30) { S.forkDeep++; S._watch = null; } }
    for (const e of w.drainEvents()) {
      if (kid.onEvent) kid.onEvent(e);
      if (!NON_POS.includes(e.type) && (e.x === undefined || e.x < 0 || e.y < 0 || e.x > w.layout.W || e.y > w.layout.H)) S.offEv++;
      switch (e.type) {
        case 'level': chap = { t0: w.time }; break;
        case 'round': R = { t0: w.time }; break;
        case 'grab': if (intent && w.answer() && intent === w.answer().houseId) rightDrags++; break;
        case 'swirl': S.swirls++; if (w.time - lastSw < 1.0) S.swirlDither++; lastSw = w.time; break;
        case 'wrong': S.wrong++; if (intent && intent === e.want.houseId) S.unmeant++; break;
        case 'right': S.dels++; if (rightDrags >= 3) S.fingerFail++; rightDrags = 0; break;
        case 'hint': if (!e.demo) S.hints++; break;
        case 'assist': S.assists++; break;
        case 'roundDone': if (R) { R.dur = w.time - R.t0; R.stars = e.stars; S.rounds.push(R); S.stars.push(e.stars); } break;
        case 'levelDone': if (chap) S.chapters.push(w.time - chap.t0); break;
        case 'sessionDone': S.done = true; break;
      }
    }
  }
  PROBE = null;
  S.time = w.time;
  const srt = a => a.slice().sort((x, y) => x - y), pc = (a, p) => a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : 0;
  const ad = srt(q.antDrv), ar = srt(q.antRest), lg = srt(q.lags);
  S.p = { maxHeave: q.maxHeave, maxRoll: q.maxRoll, maxLean: q.maxLean, maxTilt: q.maxTilt, antDrv50: pc(ad, 0.5), antDrv95: pc(ad, 0.95), antMax: ad.length ? ad[ad.length - 1] : 0,
    antRest50: pc(ar, 0.5), antRest95: pc(ar, 0.95), pinShare: q.pinT / Math.max(1e-6, q.drvT + q.restT), held: q.held, lag50: pc(lg, 0.5), lag90: pc(lg, 0.9), lag99: pc(lg, 0.99),
    far120: q.far120, far200: q.far200, over: q.over, overT: q.overT, maxWake: q.maxWake, maxPuffs: q.maxPuffs, wakePer100: q.wakes / Math.max(1, q.dist) * 100,
    bumps: q.bumps, bumpsFast: q.bumpsFast, splashes: q.splashes, dist: q.dist };
  return S;
}

/* ---------------------------------------------------------------- summaries */
const f1 = x => (+x).toFixed(1), f2 = x => (+x).toFixed(2), M = L.mean, pct = L.pct;
function sumMicro(list) {
  const out = ['### Micro: finger slides along the canal, then stops (held 2 s) / lifts', '',
    '| finger px/s | n | lag at the stop road px mean (p90) | max lag while sliding p90 | overshoot past the finger px mean (p90, max) | reverse bobs mean | settle s mean (p90, max) | lift right at the stop: lag → boat ends px behind the finger mean (p90) | lift → auto-rolled % |',
    '|---|---|---|---|---|---|---|---|---|'];
  for (const sp of [200, 400, 600, 900]) {
    const r = list.filter(x => x.speed === sp && !x.chase); if (!r.length) continue;
    const lifts = r.filter(x => x.liftEnd !== null && x.liftEnd !== undefined);
    out.push(`| ${sp} | ${r.length} | ${f1(M(r.map(x => x.lagAtStop)))} (${f1(pct(r.map(x => x.lagAtStop), 0.9))}) | ${f1(pct(r.map(x => x.lagMax), 0.9))} | ${f1(M(r.map(x => x.over)))} (${f1(pct(r.map(x => x.over), 0.9))}, ${f1(Math.max(...r.map(x => x.over)))}) | ${f2(M(r.map(x => x.revs)))} | ${f2(M(r.map(x => x.settle)))} (${f2(pct(r.map(x => x.settle), 0.9))}, ${f2(Math.max(...r.map(x => x.settle)))}) | ${f1(M(lifts.filter(x => x.liftEnd >= 0).map(x => x.liftEnd)))} (${f1(pct(lifts.filter(x => x.liftEnd >= 0).map(x => x.liftEnd), 0.9))}) | ${f1(lifts.filter(x => x.liftEnd < 0).length / Math.max(1, lifts.length) * 100)} |`);
  }
  const ch = list.filter(x => x.chase);
  out.push('', '| chase (slide to the door, lift 0.25 s after) px/s | n | boat lag when the finger reached the door px mean (p90) | boat still reached the house % |', '|---|---|---|---|');
  for (const sp of [600, 900]) { const r = ch.filter(x => x.speed === sp); if (r.length) out.push(`| ${sp} | ${r.length} | ${f1(M(r.map(x => x.lagAtDoor)))} (${f1(pct(r.map(x => x.lagAtDoor), 0.9))}) | ${f1(r.filter(x => x.arrived).length / r.length * 100)} |`); }
  return out.join('\n');
}
function sumFork(list) {
  const out = ['### Fork choice (every house of forked maps)', '', '| finger | screen | px/s | drags | fork passes | entered the other branch % (> 30 px in %) | ended on the meant way % | reached the meant house % |', '|---|---|---|---|---|---|---|---|'];
  for (const how of ['road', 'corner', 'chord']) for (const po of [false, true]) for (const sp of [300, 650]) {
    const r = list.filter(x => x.how === how && x.portrait === po && x.speed === sp); if (!r.length) continue;
    const passes = r.reduce((a, x) => a + x.passes, 0), wb = r.reduce((a, x) => a + x.wrongBranch, 0), wd = r.reduce((a, x) => a + x.wrongDeep, 0);
    out.push(`| ${how} | ${po ? 'portrait' : 'landscape'} | ${sp} | ${r.length} | ${passes} | ${f1(wb / Math.max(1, passes) * 100)} (${f1(wd / Math.max(1, passes) * 100)}) | ${f1(r.filter(x => x.onWay).length / r.length * 100)} | ${f1(r.filter(x => x.arrived === 'meant').length / r.length * 100)} |`);
  }
  return out.join('\n');
}
function sumSess(list) {
  const by = {}; for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = Object.keys(by).map(k => {
    const ss = by[k], [model, age] = k.split('|'), p = ss.map(s => s.p), sum = f => ss.reduce((a, s) => a + f(s), 0), dels = Math.max(1, sum(s => s.dels));
    const rounds = ss.flatMap(s => s.rounds), st = ss.flatMap(s => s.stars), held = Math.max(1e-6, sum(s => s.p.held));
    return { model, age: +age, n: ss.length, done: ss.filter(s => s.done).length / ss.length * 100, sess: M(ss.map(s => s.time)) / 60, sessP90: pct(ss.map(s => s.time), 0.9) / 60,
      chap: M(ss.flatMap(s => s.chapters)), round: M(rounds.map(r => r.dur)), maxRound: Math.max(0, ...rounds.map(r => r.dur)), stuck: rounds.filter(r => r.dur > 120).length + ss.filter(s => !s.done).length,
      st3: st.filter(x => x === 3).length / Math.max(1, st.length) * 100, st1: st.filter(x => x === 1).length / Math.max(1, st.length) * 100,
      heave: Math.max(...p.map(x => x.maxHeave)), roll: Math.max(...p.map(x => x.maxRoll)), lean: Math.max(...p.map(x => x.maxLean)), tilt: Math.max(...p.map(x => x.maxTilt)),
      lag50: M(p.map(x => x.lag50)), lag90: M(p.map(x => x.lag90)), lag99: pct(p.map(x => x.lag99), 0.9), far120: sum(s => s.p.far120) / held * 100, far200: sum(s => s.p.far200) / held * 100,
      over: pct(p.map(x => x.over), 0.9), overMax: Math.max(...p.map(x => x.over)),
      swirlPerDel: sum(s => s.swirls) / dels, swirlDither: sum(s => s.swirlDither) / Math.max(1, sum(s => s.swirls)) * 100,
      maxWake: Math.max(...p.map(x => x.maxWake)), maxPuffs: Math.max(...p.map(x => x.maxPuffs)), wakePer100: M(p.map(x => x.wakePer100)),
      splashShare: sum(s => s.p.splashes) / Math.max(1, sum(s => s.p.bumpsFast)) * 100, bumpsFastShare: sum(s => s.p.bumpsFast) / Math.max(1, sum(s => s.p.bumps)) * 100,
      antDrv50: M(p.map(x => x.antDrv50)), antDrv95: M(p.map(x => x.antDrv95)), antMax: Math.max(...p.map(x => x.antMax)), antRest95: M(p.map(x => x.antRest95)), pin: M(p.map(x => x.pinShare)) * 100,
      forkPass: sum(s => s.forkPass), forkAgainst: sum(s => s.forkAgainst) / Math.max(1, sum(s => s.forkPass)) * 100, forkDeep: sum(s => s.forkDeep) / Math.max(1, sum(s => s.forkPass)) * 100,
      wrongPerDel: sum(s => s.wrong) / dels, unmeantPerDel: sum(s => s.unmeant) / dels, fingerFail: sum(s => s.fingerFail) / dels * 100,
      hintPerRound: sum(s => s.hints) / Math.max(1, rounds.length), assistPerRound: sum(s => s.assists) / Math.max(1, rounds.length), offEv: sum(s => s.offEv) };
  });
  rows.sort((a, b) => MODELS.indexOf(a.model) - MODELS.indexOf(b.model) || a.age - b.age);
  const out = ['### Sessions with the floating probe', '',
    '| model | age | n | session min (p90) | chapter s | round s (max) | stuck | stars 3 / 1 % | hints / assists per round | wrong / delivery (not meant) | deliveries needing ≥ 3 right grabs % | fork passes held (into the other branch %, > 30 px %) | events off screen |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.n} | ${f1(r.sess)} (${f1(r.sessP90)}) | ${f1(r.chap)} | ${f1(r.round)} (${f1(r.maxRound)}) | ${r.stuck} | ${f1(r.st3)} / ${f1(r.st1)} | ${f2(r.hintPerRound)} / ${f2(r.assistPerRound)} | ${f2(r.wrongPerDel)} (${f2(r.unmeantPerDel)}) | ${f1(r.fingerFail)} | ${r.forkPass} (${f1(r.forkAgainst)}, ${f1(r.forkDeep)}) | ${r.offEv} |`);
  out.push('', '| model | age | max heave px / roll / lean / lean+roll rad | held lag road px p50 / p90 / p99 | held time lag > 120 / > 200 px % | overshoot with the finger still p90 (max) px | swirls / delivery (≤ 1 s apart %) | wake alive max / per 100 px; puffs max | fast bumps % (with a splash %) | flag rad driving p50 / p95 / max; resting p95; pinned % |',
    '|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${f2(r.heave)} / ${f2(r.roll)} / ${f2(r.lean)} / ${f2(r.tilt)} | ${f1(r.lag50)} / ${f1(r.lag90)} / ${f1(r.lag99)} | ${f1(r.far120)} / ${f1(r.far200)} | ${f1(r.over)} (${f1(r.overMax)}) | ${f2(r.swirlPerDel)} (${f1(r.swirlDither)}) | ${r.maxWake} / ${f2(r.wakePer100)}; ${r.maxPuffs} | ${f1(r.bumpsFastShare)} (${f1(r.splashShare)}) | ${f2(r.antDrv50)} / ${f2(r.antDrv95)} / ${f2(r.antMax)}; ${f2(r.antRest95)}; ${f2(r.pin)} |`);
  return { md: out.join('\n'), rows };
}

/* ---------------------------------------------------------------- driver */
function runJob(j) { return j.part === 'micro' ? microOne(j) : j.part === 'fork' ? forkOne(j) : [sessionOne(j)]; }
if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { PATCH = j.patch || ''; AIMPAD = j.aimPad || 30; try { for (const r of runJob(j)) res.push(Object.assign(r, { part: j.part })); } catch (e) { console.error('job failed', JSON.stringify(j), e.stack); } }
    process.send(res, () => process.exit(0));
  });
} else {
  const jobs = [];
  if (PARTS.includes('micro')) for (const age of AGES) for (let i = 0; i < N; i++) jobs.push({ part: 'micro', age, seed: 700 + i * 31 + age, vp: VPS[i % VPS.length], skip: i % 4, config });
  if (PARTS.includes('fork')) for (const age of AGES) for (let i = 0; i < N; i++) jobs.push({ part: 'fork', age, seed: 900 + i * 29 + age, vp: VPS[i % VPS.length], skip: 1 + (i % 5), config });
  if (PARTS.includes('sessions')) for (const model of MODELS) for (const age of AGES) {
    if (model === 'slow3' && age > 4) continue;
    const n = /^bot|spammer|tapper/.test(model) ? Math.min(N, 12) : N;
    for (let i = 0; i < n; i++) jobs.push({ part: 'sessions', model, age, seed: 3000 + i * 43 + age * 11, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
  }
  jobs.forEach(j => { j.patch = PATCH; j.aimPad = AIMPAD; });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker']); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), md = [`# hs_float ${TAG} — ${jobs.length} jobs, config ${JSON.stringify(config)}${PATCH ? ' patch ' + PATCH + ' aimpad ' + AIMPAD : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)`, ''];
    let srows = null;
    if (PARTS.includes('micro')) md.push(sumMicro(list.filter(x => x.part === 'micro')), '');
    if (PARTS.includes('fork')) md.push(sumFork(list.filter(x => x.part === 'fork')), '');
    if (PARTS.includes('sessions')) { const s = sumSess(list.filter(x => x.part === 'sessions')); md.push(s.md, ''); srows = s.rows; }
    const text = md.join('\n');
    console.log(text);
    const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'float_' + TAG + '.md'), text + '\n');
    fs.writeFileSync(path.join(dir, 'float_' + TAG + '.json'), JSON.stringify({ config, micro: list.filter(x => x.part === 'micro'), fork: list.filter(x => x.part === 'fork'), sessions: srows }, null, 1));
  }).catch(e => { console.error(e); process.exit(1); });
}
