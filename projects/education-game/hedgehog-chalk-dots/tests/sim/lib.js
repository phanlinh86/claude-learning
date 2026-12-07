// Tobi's Chalk Dots — headless playtest harness (report-only; never edits game code).
//   const L = require('./lib'); const w = L.mkWorld({ age, lang, vp, seed, config }); const kid = L.makeModel('typical', w, age, seed);
//   each frame: kid.step(dt); w.update(dt); for (const e of w.drainEvents()) kid.onEvent(e);
// Loads rng / pictures / content / world / bot into node and drives ONLY the public input API (pointerDown / pointerMove /
// pointerUp, talkAnswer) like a finger: a tap is a press, a hold of a few frames (with a little wobble) and a lift; a drawing
// is a press on the pen dot and a wobbly stroke at a child's speed, one pointerMove per frame.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { resolve } = require('../unit/load');

function loadTC() {
  // runInThisContext (not a vm sandbox): ≈ 2× faster for long sims; the sim process owns its global scope
  globalThis.window = globalThis;
  for (const f of ['rng.js', 'pictures.js', 'content.js', 'world.js', 'bot.js']) { const p = resolve(f); vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: path.basename(p) }); }
  return globalThis.TC;
}
const TC = loadTC();

// Logical viewports (short side 720) with safe-area insets converted from CSS px.
const VIEWPORTS = {
  iphoneP: { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 } },
  iphoneL: { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 } },
  ipadL:   { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 } },
  ipadP:   { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 } },
  ipadAir: { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 } }
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const f1 = x => (+x).toFixed(1);

function mkWorld(o) {
  const vp = VIEWPORTS[o.vp || 'ipadL'];
  const w = new TC.World({ seed: o.seed, age: o.age, lang: o.lang || 'en', config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  w.tapMoveMin = 24;   // what main.js sets on a phone (≥ 24 px)
  return w;
}

/** One finger. tap(): press, hold `hold` s drifting `drift` px, lift. stroke(): press at pts[0], move along the waypoints at
 *  `speed` px/s with a sideways wobble of `wob` px, optionally lift `early` px before the end. step(dt) → the pointerUp
 *  result when the finger lifts (or the press result for the pigeon / ladybug), else null. */
class Finger {
  constructor(w) { this.w = w; this.g = null; }
  get busy() { return !!this.g; }
  tap(x, y, hold, drift, ang) {
    const d = this.w.pointerDown(x, y);
    if (d !== 'press') { this.g = null; return d || 'none'; }
    this.g = { kind: 'tap', x, y, hold: Math.max(1 / 60, hold), drift: drift || 0, ang: ang || 0, t: 0 };
    return null;
  }
  stroke(pts, speed, wob, early, rng) {
    const d = this.w.pointerDown(pts[0].x, pts[0].y);
    if (d !== 'press') { this.g = null; return d || 'none'; }
    this.g = { kind: 'stroke', pts, i: 1, x: pts[0].x, y: pts[0].y, speed, wob: wob || 0, early: early || 0, s: 0, ph: rng ? rng.float(0, 6.28) : 0 };
    return null;
  }
  cancel() { if (this.g) { this.w.cancelDrag(); this.g = null; } }
  step(dt) {
    const g = this.g, w = this.w;
    if (!g) return null;
    if (g.kind === 'tap') {
      g.t += dt;
      const u = clamp(g.t / g.hold, 0, 1), x = g.x + Math.cos(g.ang) * g.drift * u, y = g.y + Math.sin(g.ang) * g.drift * u;
      w.pointerMove(x, y);
      if (g.t < g.hold) return null;
      this.g = null;
      return w.pointerUp(x, y) || 'none';
    }
    const T = g.pts[g.i], dx = T.x - g.x, dy = T.y - g.y, D = Math.hypot(dx, dy), st = g.speed * dt;
    const last = g.i === g.pts.length - 1;
    if (last && D <= g.early) { this.g = null; return w.pointerUp(g.x, g.y) || 'none'; }
    if (D <= st) { g.x = T.x; g.y = T.y; g.i++; } else { g.x += dx / D * st; g.y += dy / D * st; }
    g.s += st;
    const nx = D ? -dy / D : 0, ny = D ? dx / D : 0, wv = g.wob * Math.sin(g.ph + g.s / 40);
    w.pointerMove(g.x + nx * wv, g.y + ny * wv);
    if (g.i >= g.pts.length || !w._press) { this.g = null; return w.pointerUp(g.x, g.y) || 'none'; }
    return null;
  }
}

/* ---------------------------------------------------------------- child models
 * After an `ask` the kid listens to Tobi (pick prompt ≈ 2.4 s; a seq follow-up "Three!" ≈ 0.8 s) and thinks U(think) s
 * (seq: U(seqGap)). Sometimes looks away U(distract) s (p = pDistract). Aims at the right dot with p = skill (a glowing hint:
 * p = followHint), else a plausible wrong one (pick: a decoy; seq: another number / letter). Curiosity: p = pPoke taps a
 * future speck / a done dot / the empty board. Taps hold U(hold) s with a U(0, wobble) px drift, p = pLong holds 1.1–1.6 s
 * (not a tap → soft). Draws instead of tapping with p = pDraw: a straight stroke from the pen dot at U(drawSpeed) px/s with a
 * sideways wobble U(0, drawWob) px (it may run through another dot on the way: counted as `accidental`), lifting early
 * (dragCancel) with p = pLift; in seq mode a stroke chains 1–3 dots with p = pChain. Tap points: the dot centre ± jitter px.
 * Surprises: taps the pigeon / the ladybug with p = pSurprise. Talk: answers after U(talk) s, right with p = talkRight. */
const SKILL = { 3: 0.72, 4: 0.82, 5: 0.86, 6: 0.88, 7: 0.9 };
const THINK = { 3: [1.6, 3.2], 4: [1.3, 2.6], 5: [1.1, 2.3], 6: [1.0, 2.0], 7: [0.9, 1.8] };
const SEQGAP = { 3: [1.0, 1.8], 4: [0.8, 1.5], 5: [0.6, 1.2], 6: [0.5, 1.0], 7: [0.45, 0.9] };
const BETWEEN = { 3: [0.9, 1.9], 4: [0.8, 1.6], 5: [0.7, 1.4], 6: [0.6, 1.2], 7: [0.5, 1.1] };
function typicalProfile(age) {
  return { skill: SKILL[age], think: THINK[age], seqGap: SEQGAP[age], between: BETWEEN[age], hold: [0.06, 0.25], wobble: age <= 3 ? 14 : 8,
    jitter: age <= 4 ? 18 : 12, followHint: 0.92, pDistract: age <= 4 ? 0.07 : 0.04, distract: [3, 9], pPoke: age <= 4 ? 0.06 : 0.03,
    pLong: age <= 3 ? 0.03 : 0.015, pDraw: age <= 3 ? 0.2 : 0.35, drawSpeed: age <= 3 ? [250, 500] : [350, 800], drawWob: age <= 3 ? 18 : 10,
    pLift: age <= 3 ? 0.15 : 0.07, pChain: 0.5, pSurprise: 0.7, talk: [3, 6], talkRight: Math.min(0.95, SKILL[age] + 0.05),
    prompt: 2.4, follow: 0.8 };
}
function slowProfile() {
  return Object.assign(typicalProfile(3), { skill: 0.6, think: [2.8, 6], seqGap: [1.6, 3.2], between: [1.6, 3.4], hold: [0.1, 0.5], wobble: 22,
    jitter: 24, followHint: 0.8, pDistract: 0.15, distract: [4, 12], pPoke: 0.12, pLong: 0.06, pDraw: 0.15, drawSpeed: [180, 380], drawWob: 24,
    pLift: 0.3, talk: [4, 9], talkRight: 0.6 });
}
function perfectProfile(age) {
  return Object.assign(typicalProfile(age), { skill: 1, think: [0.8, 1.2], seqGap: [0.35, 0.6], between: [0.4, 0.7], wobble: 0, jitter: 4,
    pDistract: 0, pPoke: 0, pLong: 0, pDraw: 0, talk: [1, 2], talkRight: 1 });
}
function drawerProfile(age) {
  return Object.assign(typicalProfile(age), { pDraw: 0.95, pChain: 0.8, drawWob: age <= 3 ? 22 : 14, pLift: age <= 3 ? 0.2 : 0.1 });
}

class Kid {
  constructor(w, prof, seed) {
    this.w = w; this.p = prof; this.r = new TC.RNG(seed); this.f = new Finger(w);
    this.t = -1; this.talkT = -1; this.key = ''; this.surp = {};
    this.stats = { taps: 0, strokes: 0, longs: 0, pokes: 0, surprise: 0, accidental: 0, lifts: 0 };
    this._intent = null;
  }
  rf(a) { return this.r.float(a[0], a[1]); }
  onEvent(e) {
    const seq = this.w.cur && this.w.cur.mode === 'seq';
    if (e.type === 'ask') this.t = (e.follow ? this.p.follow : this.p.prompt) + this.rf(seq && !e.first ? this.p.seqGap : this.p.think);
    if (e.type === 'idle' || e.type === 'hint') this.t = Math.min(this.t, this.p.prompt * 0.6 + this.rf(this.p.between));
    // a drawing that touched a dot it did not mean to (a right stroke hitting a wrong dot)
    if (e.type === 'wrong' && e.byDrag && this._intent && this._intent.right) this.stats.accidental++;
  }
  talk(dt) {
    const w = this.w, r = this.r, p = this.p;
    if (w.talkAnswered || !w.talk) return;
    if (this.talkT < 0) this.talkT = this.rf(p.talk);
    this.talkT -= dt;
    if (this.talkT <= 0) {
      this.talkT = -1; const t = w.talk; let pick = t.answer;
      if (!r.chance(t.glowAnswer ? 0.95 : p.talkRight)) { const wr = t.choices.filter(c => c.id !== t.answer); if (wr.length) pick = r.pick(wr).id; }
      w.talkAnswer(pick);
    }
  }
  jit(pt) { const j = this.p.jitter; return { x: pt.x + this.r.float(-j, j), y: pt.y + this.r.float(-j, j) }; }
  /** {id, right} | {pt} (a curious poke) */
  aim() {
    const w = this.w, r = this.r, p = this.p, a = w.answer();
    if (!a) return null;
    const glow = !!w.hintHand;
    if (!glow && r.chance(p.pPoke)) {
      this.stats.pokes++;
      const odd = w.dots.filter(d => d.state === 'future' || d.state === 'done');
      if (odd.length && r.chance(0.6)) return { pt: this.jit(w.dotScreen(r.pick(odd).id)) };
      const C = w.layout.canvas; return { pt: { x: C.x + r.float(0, C.w), y: C.y + r.float(0, C.h) } };
    }
    if (r.chance(glow ? p.followHint : p.skill)) return { id: a.dot, right: true };
    const wrong = w.dots.filter(d => (d.state === 'active' || d.state === 'decoy') && d.id !== a.dot);
    return wrong.length ? { id: r.pick(wrong).id, right: false } : { id: a.dot, right: true };
  }
  doTap(pt) {
    const r = this.r, p = this.p;
    this.stats.taps++;
    let hold = this.rf(p.hold), drift = r.float(0, p.wobble);
    if (r.chance(p.pLong)) { hold = r.float(1.1, 1.6); this.stats.longs++; }
    this.f.tap(pt.x, pt.y, hold, drift, r.float(0, Math.PI * 2));
  }
  doStroke(c) {
    const w = this.w, r = this.r, p = this.p, pen = w.penScreen();
    if (!pen) return false;
    const ids = [c.id];
    if (c.right && w.cur.mode === 'seq' && r.chance(p.pChain)) {
      const more = r.int(1, 2);
      for (let k = 1; k <= more && w.step + k < w.cur.steps.length; k++) ids.push(w.cur.steps[w.step + k].target);
    }
    const pts = [{ x: pen.x + r.float(-8, 8), y: pen.y + r.float(-8, 8) }].concat(ids.map(id => this.jit(w.dotScreen(id))));
    const early = r.chance(p.pLift) ? r.float(80, 160) : 0;
    if (early) this.stats.lifts++;
    this.stats.strokes++;
    this._intent = c;
    this.f.stroke(pts, this.rf(p.drawSpeed), r.float(0, p.drawWob), early, r);
    return true;
  }
  surprises() {
    const w = this.w, r = this.r, p = this.p;
    const key = w.level + ':' + w.round;
    if (key !== this.key) { this.key = key; this.surp = { pigeon: r.chance(p.pSurprise), bug: r.chance(p.pSurprise) }; }
    const fh = w.pigeonHit();
    if (this.surp.pigeon && fh && r.chance(0.04)) { this.surp.pigeon = false; this.stats.surprise++; this.f.tap(fh.x + r.float(-20, 20), fh.y + r.float(-15, 15), 0.1, 0); return true; }
    const bh = w.bugHit();
    if (this.surp.bug && bh && w.interactive && r.chance(0.006)) { this.surp.bug = false; this.stats.surprise++; this.f.tap(bh.x + r.float(-15, 15), bh.y + r.float(-10, 10), 0.1, 0); return true; }
    return false;
  }
  step(dt) {
    const w = this.w, r = this.r, p = this.p;
    if (w.state === 'talk') { this.f.cancel(); return this.talk(dt); }
    this.talkT = -1;
    if (w.state !== 'round') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    this._intent = null;
    if (this.surprises()) return;
    if (!w.interactive) return;
    if (this.t < 0) this.t = this.rf(p.between);
    this.t -= dt;
    if (this.t > 0) return;
    if (r.chance(p.pDistract)) { this.t = this.rf(p.distract); return; }
    const c = this.aim();
    this.t = w.cur.mode === 'seq' ? this.rf(p.seqGap) : this.rf(p.between);
    if (!c) return;
    if (c.pt) return this.doTap(c.pt);
    if (r.chance(p.pDraw) && this.doStroke(c)) return;
    this._intent = c;
    this.doTap(this.jit(w.dotScreen(c.id)));
  }
}

/** Random tapper: taps random points over the board / the sidewalk every U(0.6, 1.8) s (sometimes a long press). */
class Tapper extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round') return;
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.6, 1.8);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.6, 1.8);
    const L = w.layout, C = L.canvas;
    const pt = r.chance(0.7) ? { x: C.x + r.float(0, C.w), y: C.y + r.float(0, C.h) } : { x: r.float(L.ins.left, L.W - L.ins.right), y: r.float(L.ins.top, L.H - L.ins.bottom) };
    this.doTap(pt);
  }
}
/** Spammer: 3–4 taps per second on random visible dots, never waits for Tobi. */
class Spammer extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round') return;
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.25, 0.33);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.25, 0.33);
    const vis = w.dots.filter(d => d.pop > 0.3 && d.state !== 'gone');
    let pt;
    if (vis.length && r.chance(0.85)) pt = this.jit(w.dotScreen(r.pick(vis).id));
    else { const C = w.layout.canvas; pt = { x: C.x + r.float(0, C.w), y: C.y + r.float(0, C.h) }; }
    this.f.tap(pt.x, pt.y, r.float(0.04, 0.1), r.float(0, 8), 0);
    this.stats.taps++;
  }
}
/** Never touches the screen: idle nudges + hints keep coming at 12 → 18 → 27 → 30 s and nothing may break. */
class Absent { constructor(w) { this.w = w; this.stats = {}; } step() {} onEvent() {} }
class BotModel {
  constructor(w, skill, seed, drawRate) { this.b = new TC.Bot(w, { skill, seed, drawRate }); this.stats = this.b.stats; }
  step(dt) { this.b.step(dt); } onEvent() {}
}

function makeModel(name, w, age, seed) {
  if (name === 'typical') return new Kid(w, typicalProfile(age), seed);
  if (name === 'slow3') return new Kid(w, slowProfile(), seed);
  if (name === 'perfect') return new Kid(w, perfectProfile(age), seed);
  if (name === 'drawer') return new Kid(w, drawerProfile(age), seed);
  if (name === 'tapper') return new Tapper(w, typicalProfile(age), seed);
  if (name === 'spammer') return new Spammer(w, typicalProfile(age), seed);
  if (name === 'absent') return new Absent(w);
  if (/^bot/.test(name)) return new BotModel(w, +name.slice(3) || 0.8, seed, 0.3);
  throw new Error('unknown model ' + name);
}

module.exports = { TC, VIEWPORTS, mkWorld, makeModel, Finger, Kid, clamp, mean, pct, f1, typicalProfile, slowProfile, perfectProfile, drawerProfile };
