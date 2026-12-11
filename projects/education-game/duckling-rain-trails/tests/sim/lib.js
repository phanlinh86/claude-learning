// Bibi's Rain Trails — headless playtest harness (report-only; never edits game code).
//   const L = require('./lib'); const w = L.mkWorld({ age, lang, vp, seed, config }); const kid = L.makeModel('typical', w, age, seed);
//   each frame: kid.step(dt); w.update(dt); for (const e of w.drainEvents()) kid.onEvent(e);
// Loads rng / trace / content / world / bot into node and drives ONLY the public input API (pointerDown / pointerMove /
// pointerUp, talkAnswer) like a finger: a tap is a press, a hold of a few frames with a little wobble and a lift; a TRACE is a
// press on a path's big start raindrop and a slide along its dots at a child's speed with a smooth wobble (sometimes off the
// path / lifting); a WRONG choice is a slide along a wrong path.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { resolve } = require('../unit/load');

function loadRT() {
  // runInThisContext (not a vm sandbox): ≈ 2× faster for long sims; the sim process owns its global scope
  globalThis.window = globalThis;
  // SIM_PATCH=file.json: [{file: 'content.js', old, new}] string replacements applied in memory (sim only — game files untouched),
  // used to re-simulate proposed content / code changes.
  const patches = process.env.SIM_PATCH ? JSON.parse(fs.readFileSync(process.env.SIM_PATCH, 'utf8')) : [];
  for (const f of ['rng.js', 'trace.js', 'content.js', 'world.js', 'bot.js']) {
    const p = resolve(f); let src = fs.readFileSync(p, 'utf8');
    for (const q of patches) if (q.file === f) { if (src.indexOf(q.old) < 0) throw new Error('SIM_PATCH: text not found in ' + f + ': ' + q.old.slice(0, 60)); src = src.split(q.old).join(q.new); }
    vm.runInThisContext(src, { filename: path.basename(p) });
  }
  return globalThis.RT;
}
const RT = loadRT();

// Logical viewports (short side 720) with safe-area insets converted from CSS px.
const VIEWPORTS = {
  iphoneP: { W: 720, H: 1561, ins: { top: 108, right: 0, bottom: 62, left: 0 } },       // 393×852
  iphoneL: { W: 1561, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 } },     // 852×393
  ipadL:   { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 } },         // 1024×768 / 1366×1024
  ipadP:   { W: 720, H: 1036, ins: { top: 21, right: 0, bottom: 18, left: 0 } },        // 820×1180
  ipadAir: { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 } },        // 1180×820
  // extra (opt-in with --vps): the smallest targets
  iphoneSE: { W: 720, H: 1281, ins: { top: 38, right: 0, bottom: 0, left: 0 } },        // 375×667 @ 163 pt/in
  iphoneSEL: { W: 1281, H: 720, ins: { top: 0, right: 0, bottom: 0, left: 0 } },        // 667×375
  ipadMini: { W: 1096, H: 720, ins: { top: 24, right: 0, bottom: 20, left: 0 } }         // 1133×744 @ 163 pt/in
};
// logical px per physical mm: (720 / CSS short side) × (CSS px per mm). iPhone 15 ≈ 153 pt/in, iPhone SE / iPad mini 163,
// iPad 9th / Air 132 pt/in. Used by the *mm child models (a real finger wobbles in millimetres, not in tolerances).
const LPMM = { iphoneP: 720 / 393 * 153 / 25.4, iphoneL: 720 / 393 * 153 / 25.4, ipadL: 720 / 768 * 132 / 25.4, ipadP: 720 / 820 * 132 / 25.4,
  ipadAir: 720 / 820 * 132 / 25.4, iphoneSE: 720 / 375 * 163 / 25.4, iphoneSEL: 720 / 375 * 163 / 25.4, ipadMini: 720 / 744 * 163 / 25.4 };
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const f1 = x => (+x).toFixed(1);

function mkWorld(o) {
  const vp = VIEWPORTS[o.vp || 'ipadL'];
  const w = new RT.World({ seed: o.seed, age: o.age, lang: o.lang || 'en', config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  w._simLpmm = LPMM[o.vp || 'ipadL'];
  return w;
}

/** One finger. tap(): press, hold `hold` s drifting `drift` px, lift. stroke(): press at pts[0], slide along `pts` at `speed`
 *  px/s with a smooth perpendicular wobble (amp px) + jitter, optional off-path excursions, lift at the end or at `liftAt` px. */
class Finger {
  constructor(w, rng) { this.w = w; this.r = rng; this.g = null; this.s = null; this.tapLog = {}; this.strokeLog = {}; }
  get busy() { return !!(this.g || this.s); }
  tap(x, y, hold, drift, ang, intent) {
    const d = this.w.pointerDown(x, y);
    if (d === 'butterfly' || d === 'mole' || d === null) { this.g = null; return d || 'none'; }
    this.g = { x, y, hold: Math.max(1 / 60, hold), drift: drift || 0, ang: ang || 0, t: 0, intent };
    return null;
  }
  stroke(pts, o) {
    if (!pts || !pts.length) return;
    const cum = [0];
    for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    this.s = Object.assign({ pts, cum, len: cum[cum.length - 1], d: 0, t: 0, ph1: this.r.float(0, 6.28), ph2: this.r.float(0, 6.28), f1: this.r.float(0.8, 1.8), f2: this.r.float(2.5, 4.5),
      exc: null, jit: 0, amp: 0, liftAt: -1, excAt: -1 }, o);
    const p0 = pts[0];
    this.w.pointerDown(p0[0] + (o.startOff ? o.startOff[0] : 0), p0[1] + (o.startOff ? o.startOff[1] : 0));
  }
  cancel() { if (this.g || this.s) { this.w.cancelDrag(); this.g = null; this.s = null; } }
  step(dt) {
    const g = this.g;
    if (g) {
      g.t += dt;
      const u = clamp(g.t / g.hold, 0, 1), x = g.x + Math.cos(g.ang) * g.drift * u, y = g.y + Math.sin(g.ang) * g.drift * u;
      this.w.pointerMove(x, y);
      if (g.t < g.hold) return null;
      this.g = null;
      const res = this.w.pointerUp(x, y) || 'none', k = (g.intent || 'tap') + ':' + res;
      this.tapLog[k] = (this.tapLog[k] || 0) + 1;
      return res;
    }
    const s = this.s;
    if (!s) return null;
    s.t += dt;
    // an excursion: the finger wanders off sideways (the path parameter stops), then comes back
    if (!s.exc && s.excAt >= 0 && s.d >= s.excAt) { s.exc = { t: 0, T: s.excT, amp: s.excAmp }; s.excAt = -1; }
    let off = 0;
    if (s.exc) { s.exc.t += dt; const u = s.exc.t / s.exc.T; off = s.exc.amp * Math.sin(Math.PI * clamp(u, 0, 1)); if (u >= 1) s.exc = null; }
    else s.d = Math.min(s.len, s.d + s.speed * dt);
    let i = 1;
    while (i < s.cum.length - 1 && s.cum[i] < s.d) i++;
    const a = s.pts[i - 1], b = s.pts[Math.min(i, s.pts.length - 1)], seg = (s.cum[i] - s.cum[i - 1]) || 1, u = clamp((s.d - s.cum[i - 1]) / seg, 0, 1);
    const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    const wob = s.amp * (0.75 * Math.sin(s.ph1 + 6.283 * s.f1 * s.t) + 0.25 * Math.sin(s.ph2 + 6.283 * s.f2 * s.t)) * Math.min(1, s.t * 3) + off;
    const x = a[0] + dx * u + nx * wob + this.r.float(-s.jit, s.jit), y = a[1] + dy * u + ny * wob + this.r.float(-s.jit, s.jit);
    this.w.pointerMove(x, y);
    const done = s.d >= s.len && !s.exc;
    if (done || (s.liftAt > 0 && s.d >= s.liftAt) || !this.w.interactive) {
      this.s = null;
      const res = this.w.pointerUp(x, y) || 'none', k = (s.intent || 'stroke') + ':' + res;
      this.strokeLog[k] = (this.strokeLog[k] || 0) + 1;
      return res;
    }
    return null;
  }
}

/* ---------------------------------------------------------------- child models
 * After an `ask` the kid listens to Bibi (prompt ≈ 2.6 s) and thinks U(think) s. Then a TRY: with p = skill (a glowing hint:
 * p = followHint; the try after a `wrong`: p = afterWrong) on the RIGHT path, else on a wrong one (slides U(50, 140) px along
 * it → `wrong`). A right try presses on its start (± startErr·tol) and slides along the dots at U(speed) px/s with a smooth
 * wobble of `wobble`·tol (screen px) + ± jit px noise; p = pLift lifts halfway (and goes on after U(between) s); p = pExc
 * wanders off the path by 1.6 tol for U(0.6, 1.4) s (offPath); p = pWrongStart presses somewhere else on the bed and slides
 * 120 px (offPath); p = pTapStart taps a start instead of sliding (nameTap). Sometimes looks away U(distract) s (p = pDistract).
 * Talk: answers after U(talk) s, right with p = talkRight.
 */
const SKILL = { 3: 0.72, 4: 0.82, 5: 0.86, 6: 0.88, 7: 0.9 };
const THINK = { 3: [1.6, 3.2], 4: [1.3, 2.6], 5: [1.1, 2.3], 6: [1.0, 2.0], 7: [0.9, 1.8] };
const BETWEEN = { 3: [0.8, 1.6], 4: [0.7, 1.4], 5: [0.6, 1.2], 6: [0.5, 1.0], 7: [0.45, 0.9] };
const SPEED = { 3: [140, 240], 4: [170, 280], 5: [200, 320], 6: [230, 360], 7: [250, 400] };
function typicalProfile(age) {
  return { skill: SKILL[age], afterWrong: 0.9, think: THINK[age], between: BETWEEN[age], hold: [0.06, 0.25], tapWobble: age <= 3 ? 14 : 8,
    speed: SPEED[age], wobble: age <= 3 ? 0.42 : age === 4 ? 0.36 : 0.3, jit: age <= 4 ? 4 : 3, startErr: age <= 4 ? 0.5 : 0.35,
    pLift: age <= 4 ? 0.2 : 0.1, pExc: age <= 4 ? 0.12 : 0.06, pWrongStart: age <= 4 ? 0.08 : 0.04, pTapStart: age <= 3 ? 0.08 : 0.04,
    followHint: 0.92, pDistract: age <= 4 ? 0.07 : 0.04, distract: [3, 9], pSurprise: 0.7, talk: [3, 6], talkRight: Math.min(0.95, SKILL[age] + 0.05), prompt: 2.6 };
}
function slowProfile() {
  return Object.assign(typicalProfile(3), { skill: 0.6, afterWrong: 0.75, think: [2.8, 6], between: [1.4, 3.0], hold: [0.1, 0.5], speed: [100, 180],
    wobble: 0.55, jit: 6, startErr: 0.7, pLift: 0.35, pExc: 0.25, pWrongStart: 0.2, pTapStart: 0.15, followHint: 0.8, pDistract: 0.15,
    distract: [4, 12], talk: [4, 9], talkRight: 0.6 });
}
function perfectProfile(age) {
  return Object.assign(typicalProfile(age), { skill: 1, afterWrong: 1, think: [0.8, 1.2], between: [0.3, 0.5], speed: [300, 420], wobble: 0.05, jit: 1,
    startErr: 0.05, pLift: 0, pExc: 0, pWrongStart: 0, pTapStart: 0, pDistract: 0, talk: [1, 2], talkRight: 1 });
}
function wobblyProfile(age) {   // a finger that shakes and leaves the path a lot: big low-frequency wobble ≈ 1 tol + noise, many excursions
  return Object.assign(typicalProfile(age), { wobble: 1.0, jit: 8, startErr: 0.8, pExc: 0.35, pLift: 0.3 });
}
function wrongStarterProfile(age) {   // knows less: starts on a wrong path half of the time
  return Object.assign(typicalProfile(age), { skill: 0.5, afterWrong: 0.6, followHint: 0.85 });
}

// Physical finger (millimetres): peak wobble / start error / excursion / tap drift by age. Studies of preschoolers tracing with a finger
// on tablets report mean deviations of ≈ 2–4 mm; the wobble below is the PEAK of a smooth sway (mean |offset| ≈ 0.55 × peak).
const WOB_MM = { 3: 5.0, 4: 4.2, 5: 3.6, 6: 3.2, 7: 2.8 };
function mmProfile(age) {
  return Object.assign(typicalProfile(age), { wobbleMM: WOB_MM[age], jitMM: 0.6, startErrMM: age <= 4 ? 4 : 3, excMM: 9, tapDriftMM: age <= 3 ? 4 : age <= 4 ? 3 : 2.5, hold: [0.06, 0.3] });
}
function wobblyMMProfile(age) { return Object.assign(mmProfile(age), { wobbleMM: WOB_MM[age] * 1.6, jitMM: 1, startErrMM: 6, pExc: 0.3, pLift: 0.3 }); }
function lifterProfile(age) {   // lifts the finger every 4–11 mm-ish stretch (≈ 50–130 logical px), mm finger
  return Object.assign(mmProfile(age), { pLift: 0.9, liftEvery: [50, 130], between: [0.4, 1.0] });
}

class Kid {
  constructor(w, prof, seed) {
    this.w = w; this.p = prof; this.r = new RT.RNG(seed); this.f = new Finger(w, this.r);
    this.t = -1; this.talkT = -1; this.key = ''; this.surp = {}; this.calm = 0; this.lastWrong = false;
    this.stats = { taps: 0, strokes: 0, wrongTries: 0, wrongStarts: 0, tapStarts: 0, excursions: 0, lifts: 0, surprise: 0, tapLog: this.f.tapLog, strokeLog: this.f.strokeLog };
  }
  /** px for a profile length: `mm` key (physical, per device) when the profile has it, else `k`·tolPx. */
  mmPx(mmKey, k, tolPx) { const v = this.p[mmKey]; return v != null ? v * (this.w._simLpmm || 5) : k * tolPx; }
  rf(a) { return this.r.float(a[0], a[1]); }
  onEvent(e) {
    if (e.type === 'ask') { this.t = (this.p.promptVoice ? (this.w.lang === 'vi' ? 4.4 : 3.7) : this.p.prompt) + this.rf(this.p.think); this.lastWrong = false; }   // promptVoice: measured prompt END after the ask (hs_voice_browser, 13.5 chars/s)
    if (e.type === 'idle' || e.type === 'hint' || e.type === 'assist') this.t = Math.min(this.t, this.p.prompt * 0.6 + this.rf(this.p.between));   // Bibi speaks again → the child looks back
    if (e.type === 'offPath' || e.type === 'offTap') this.calm = 1;   // "Follow the raindrops!" → the next try is a careful one
    if (e.type === 'wrong') { this.lastWrong = true; this.t = Math.max(this.t, 2.4 + this.rf(this.p.between)); }   // Bibi explains
    if (e.type === 'strokeDone') this.t = Math.min(this.t, this.rf(this.p.between) * 0.6);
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
  doTap(pt, intent) {
    this.stats.taps++;
    const drift = this.p.tapDriftMM ? this.r.float(0, this.p.tapDriftMM) * (this.w._simLpmm || 5) : this.r.float(0, this.p.tapWobble);
    this.f.tap(pt.x, pt.y, this.rf(this.p.hold), drift, this.r.float(0, 6.28), intent);
  }
  /** One try in a trace step. */
  traceAttempt() {
    const w = this.w, r = this.r, p = this.p, s = w.layout.bed.s, tolPx = w.tol * s, glow = !!w.hintHand, calm = this.calm || glow;
    this.calm = 0;
    const a = w.answer(), B = w.layout.bed;
    if (!a) return;
    const rp = w.rightPath, started = rp.st.total > 0 || rp.st.stroke > 0;
    const wrongs = w.paths.filter(q => !q.right && q.state === 'idle');
    // which path? (once the water runs on the right one the child keeps to it)
    const pRight = glow ? p.followHint : this.lastWrong ? p.afterWrong : p.skill;
    if (!started && !w.magic && wrongs.length && !r.chance(pRight)) {
      this.stats.wrongTries++;
      const q = r.pick(wrongs), pts = w.pathScreen(q.id);
      if (!calm && r.chance(p.pTapStart)) { this.stats.tapStarts++; this.doTap({ x: pts[0][0], y: pts[0][1] }, 'tapWrongStart'); return; }
      const cut = [], lim = r.float(50, 140);
      let d = 0; cut.push(pts[0]);
      for (let i = 1; i < pts.length && d < lim; i++) { d += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cut.push(pts[i]); }
      this.f.stroke(cut, { speed: this.rf(p.speed), amp: 0.3 * tolPx, jit: p.jit, intent: 'wrongSlide' });
      return;
    }
    this.lastWrong = false;
    if (!calm && !started && r.chance(p.pTapStart)) { this.stats.tapStarts++; this.doTap({ x: a.x + r.float(-8, 8), y: a.y + r.float(-8, 8) }, 'tapRightStart'); return; }
    if (!calm && r.chance(p.pWrongStart)) {   // presses somewhere else on the bed and slides a bit
      this.stats.wrongStarts++;
      const x = B.x + r.float(0.1, 0.9) * B.w, y = B.y + r.float(0.1, 0.9) * B.h, ang = r.float(0, 6.28);
      this.f.stroke([[x, y], [x + 120 * Math.cos(ang), y + 120 * Math.sin(ang)]], { speed: this.rf(p.speed) * 0.6, amp: 4, jit: 2, intent: 'elsewhere' });
      return;
    }
    const pts = a.pts;
    if (!pts.length) { this.doTap({ x: a.x, y: a.y }); return; }
    this.stats.strokes++;
    const len = pts.reduce((sum, q, i) => sum + (i ? Math.hypot(q[0] - pts[i - 1][0], q[1] - pts[i - 1][1]) : 0), 0);
    const se = this.mmPx('startErrMM', p.startErr, tolPx) * (calm ? 0.5 : 1), ang = r.float(0, 6.28);
    const lift = p.liftEvery ? (r.chance(p.pLift) && len > p.liftEvery[1] ? this.rf(p.liftEvery) : -1) : r.chance(p.pLift) && len > 160 ? r.float(0.3, 0.7) * len : -1;
    const exc = !calm && r.chance(p.pExc) && len > 120 ? r.float(0.1, 0.7) * len : -1;
    if (lift > 0) this.stats.lifts++; if (exc > 0) this.stats.excursions++;
    const jit = p.jitMM != null ? p.jitMM * (this.w._simLpmm || 5) : p.jit;
    this.f.stroke(pts, { speed: this.rf(p.speed), amp: this.mmPx('wobbleMM', p.wobble, tolPx) * (calm ? 0.7 : 1), jit, startOff: [se * Math.cos(ang), se * Math.sin(ang)],
      liftAt: lift, excAt: exc, excT: r.float(0.6, 1.4), excAmp: this.mmPx('excMM', 1.6, tolPx) * (r.chance(0.5) ? 1 : -1), intent: 'trace' });
  }
  step(dt) {
    const w = this.w, r = this.r, p = this.p;
    if (w.state === 'talk') { this.f.cancel(); return this.talk(dt); }
    this.talkT = -1;
    if (w.state !== 'round') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    const key = w.level + ':' + w.round;
    if (key !== this.key) { this.key = key; this.surp = { butterfly: r.chance(p.pSurprise), mole: r.chance(p.pSurprise) }; }
    const bh = w.butterflyHit();
    if (this.surp.butterfly && bh && r.chance(0.04)) { this.surp.butterfly = false; this.stats.surprise++; this.f.tap(bh.x + r.float(-20, 20), bh.y + r.float(-15, 15), 0.1, 0); return; }
    const mh = w.moleHit();
    if (this.surp.mole && mh && w.interactive && r.chance(0.006)) { this.surp.mole = false; this.stats.surprise++; this.f.tap(mh.x + r.float(-20, 20), mh.y, 0.1, 0); return; }
    if (!w.interactive) return;
    if (this.t < 0) this.t = this.rf(p.between);
    this.t -= dt;
    if (this.t > 0) return;
    if (r.chance(p.pDistract)) { this.t = this.rf(p.distract); return; }
    this.t = this.rf(p.between);
    this.traceAttempt();
  }
}

/** Random tapper: taps random points over the bed / anywhere every U(0.6, 1.8) s; never slides. */
class Tapper extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round') return;
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.6, 1.8);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.6, 1.8);
    const L = w.layout, T = L.bed, k = r.next();
    let pt;
    if (k < 0.65) pt = { x: T.x + r.float(0, T.w), y: T.y + r.float(0, T.h) };
    else if (k < 0.8 && w.paths.length) { const q = w.headScreen(r.pick(w.paths).id); pt = { x: q.x + r.float(-30, 30), y: q.y + r.float(-30, 30) }; }
    else pt = { x: r.float(L.ins.left, L.W - L.ins.right), y: r.float(L.ins.top, L.H - L.ins.bottom) };
    this.doTap(pt);
  }
}
/** Spammer: many quick actions every U(0.15, 0.5) s — 55 % a quick tap near ANY path start (mm drift), 15 % a tap anywhere on the bed,
 *  15 % a fast flick (5–15 mm) away from a start, 15 % a real trace try (typical, mm finger). */
class Spammer extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (!w.interactive) return;
    if (this.t < 0) this.t = r.float(0.15, 0.5);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.15, 0.5);
    const k = r.next(), T = w.layout.bed, mm = w._simLpmm || 5;
    const live = w.paths.filter(q => q.state === 'idle' || q.state === 'tracing');
    if (k < 0.15 || !live.length) { this.t = r.float(0.8, 1.6); return this.traceAttempt(); }
    const q = r.pick(live), h = w.headScreen(q.id), side = q.right ? 'Right' : 'Wrong';
    if (k < 0.7) return this.doTap({ x: h.x + r.float(-3, 3) * mm, y: h.y + r.float(-3, 3) * mm }, 'spam' + side);
    if (k < 0.85) return this.doTap({ x: T.x + r.float(0, T.w), y: T.y + r.float(0, T.h) }, 'spamBed');
    const ang = r.float(0, 6.28), L = r.float(5, 15) * mm;
    this.f.stroke([[h.x, h.y], [h.x + L * Math.cos(ang), h.y + L * Math.sin(ang)]], { speed: r.float(400, 800), amp: 0, jit: 1, intent: 'flick' + side });
  }
}
/** Never touches the screen: idle nudges + hints must keep coming at 12 → 18 → 27 → 30 s and nothing may break. */
class Absent { constructor(w) { this.w = w; this.stats = {}; } step() {} onEvent() {} }
class BotModel {
  constructor(w, skill, seed) { this.b = new RT.Bot(w, { skill, seed }); this.stats = this.b.stats; }
  step(dt) { this.b.step(dt); } onEvent() {}
}

function makeModel(name, w, age, seed) {
  if (name === 'typical') return new Kid(w, typicalProfile(age), seed);
  if (name === 'slow3') return new Kid(w, slowProfile(), seed);
  if (name === 'perfect') return new Kid(w, perfectProfile(age), seed);
  if (name === 'wobbly') return new Kid(w, wobblyProfile(age), seed);
  if (name === 'wrongstart') return new Kid(w, wrongStarterProfile(age), seed);
  if (name === 'tapper') return new Tapper(w, typicalProfile(age), seed);
  if (name === 'mm') return new Kid(w, mmProfile(age), seed);
  if (name === 'wobblymm') return new Kid(w, wobblyMMProfile(age), seed);
  if (name === 'lifter') return new Kid(w, lifterProfile(age), seed);
  if (name === 'voice') return new Kid(w, Object.assign(mmProfile(age), { promptVoice: true }), seed);
  if (name === 'voicewrong') return new Kid(w, Object.assign(mmProfile(age), { promptVoice: true, skill: 0.5, afterWrong: 0.6, followHint: 0.85 }), seed);
  if (name === 'voiceslow') return new Kid(w, Object.assign(slowProfile(), { promptVoice: true, wobbleMM: 5.5, jitMM: 1, startErrMM: 5, excMM: 10, tapDriftMM: 4 }), seed);
  if (name === 'spammer') return new Spammer(w, mmProfile(age), seed);
  if (name === 'slow3mm') return new Kid(w, Object.assign(slowProfile(), { wobbleMM: 5.5, jitMM: 1, startErrMM: 5, excMM: 10, tapDriftMM: 4 }), seed);
  if (name === 'absent') return new Absent(w);
  if (/^bot/.test(name)) return new BotModel(w, +name.slice(3) || 0.8, seed);
  throw new Error('unknown model ' + name);
}

module.exports = { RT, VIEWPORTS, LPMM, mmProfile, mkWorld, makeModel, Finger, Kid, clamp, mean, pct, f1, typicalProfile, slowProfile, perfectProfile, wobblyProfile, wrongStarterProfile };
