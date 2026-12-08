// Coco's Coconut Rocket — headless playtest harness (report-only; never edits game code).
//   const L = require('./lib'); const w = L.mkWorld({ age, lang, vp, seed, config }); const kid = L.makeModel('typical', w, age, seed);
//   each frame: kid.step(dt); w.update(dt); for (const e of w.drainEvents()) kid.onEvent(e);
// Loads rng / content / coco_points / world / bot into node and drives ONLY the public input API (pointerDown / pointerMove /
// pointerUp, cancelDrag, talkAnswer) like a finger: a tap = press + lift; a slingshot pull = press on the rocket, slide (≈ 60 Hz moves),
// watch the snapped arc, maybe slide on, lift.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { resolve } = require('../unit/load');

function loadDK() {
  // runInThisContext (not a vm sandbox): ≈ 2× faster for long sims; the sim process owns its global scope
  globalThis.window = globalThis;
  // CR_PATCH=<file.json> (BJ_PATCH accepted) {"world.js": [["old text", "new text"], …]}: a playtest experiment applied to the source IN MEMORY only
  // (the game files are never edited); each old text must occur exactly once. (DK_PATCH is accepted as the old name.)
  const pf = process.env.CR_PATCH || process.env.BJ_PATCH || process.env.DK_PATCH, patch = pf ? JSON.parse(fs.readFileSync(pf, 'utf8')) : {};
  for (const f of ['rng.js', 'content.js', 'coco_points.js', 'world.js', 'bot.js']) {
    const p = resolve(f);
    if (!fs.existsSync(p)) continue;
    let src = fs.readFileSync(p, 'utf8');
    for (const [a, b] of patch[f] || []) {
      if (src.split(a).length !== 2) throw new Error('CR_PATCH: text not found exactly once in ' + f + ': ' + a.slice(0, 60));
      src = src.replace(a, () => b);
    }
    vm.runInThisContext(src, { filename: path.basename(p) });
  }
  return globalThis.CR;
}
const CR = loadDK();

// Logical viewports (short side 720) with safe-area insets converted from CSS px.
const VIEWPORTS = {
  iphoneP: { W: 720, H: 1561, ins: { top: 108, right: 0, bottom: 62, left: 0 } },
  iphoneL: { W: 1561, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 } },
  ipadL:   { W: 1036, H: 720, ins: { top: 21, right: 0, bottom: 18, left: 0 } },
  ipadP:   { W: 720, H: 1036, ins: { top: 21, right: 0, bottom: 18, left: 0 } },
  wide:    { W: 1600, H: 720, ins: null }
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const f1 = x => (+x).toFixed(1);

function mkWorld(o) {
  const vp = VIEWPORTS[o.vp || 'ipadL'];
  const w = new CR.World({ seed: o.seed, age: o.age, lang: o.lang || 'en', config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  return w;
}

/** One finger: gesture(x0, y0, x1, y1, T, hold) presses at once, slides for T s (≈ 60 Hz moves), holds `hold` s and lifts. */
class Finger {
  constructor(w) { this.w = w; this.g = null; }
  get busy() { return !!this.g; }
  gesture(x0, y0, x1, y1, T, hold, onSlideEnd) {
    const d = this.w.pointerDown(x0, y0);
    this.g = { x0, y0, x1, y1, T: Math.max(0, T), hold: hold || 0, t: 0, mt: 0, x: x0, y: y0, onEnd: onSlideEnd || null };
    return d || 'none';
  }
  cancel() { if (this.g) { this.w.cancelDrag(); this.g = null; } }
  step(dt) {
    const g = this.g;
    if (!g) return null;
    g.t += dt; g.mt += dt;
    if (g.T > 0 && g.mt >= 1 / 60 - 1e-9 && g.t <= g.T + 1 / 60) {
      const u = clamp(g.t / g.T, 0, 1); g.mt = 0; g.x = g.x0 + (g.x1 - g.x0) * u; g.y = g.y0 + (g.y1 - g.y0) * u; this.w.pointerMove(g.x, g.y);
    }
    if (g.onEnd && g.t >= g.T) {   // the slide is over: the child looks at the arc; the hook may slide on {x1, y1, T}
      const f = g.onEnd; g.onEnd = null;
      const more = f(g);
      if (more) { g.x0 = g.x; g.y0 = g.y; g.x1 = more.x1; g.y1 = more.y1; g.t = 0; g.T = more.T; g.mt = 0; g.hold = more.hold !== undefined ? more.hold : g.hold; }
    }
    if (g.t < g.T + g.hold) return null;
    this.g = null;
    return this.w.pointerUp(g.x, g.y) || 'none';
  }
}

/* ---------------------------------------------------------------- child models
 * After an `ask` the kid listens to Coco (≈ 2.6 s; the chapter's long first prompt ≈ 3.4 s) and thinks U(think) s; after a `next`
 * (the short reminder ≈ 1.2 s) U(between) s; after a miss Coco talks again (≈ 2.4 s). Sometimes looks away U(distract) s.
 * Picks the target island with p = skill (a glowing hint / assist: p = followHint), else another island of this flight. Then with
 * p = pSling it PULLS the slingshot: the finger lands on the rocket (± grabErr px around its centre), slides U(pullT) s away from the
 * island's bearing ± N(0, pullDeg[age]) degrees, U(pullLen) px; at the end of the slide it looks at the arc: snapped to another
 * island (or nothing) → slides on to the right pull with p = pCorrect[age], else lets go (a wrong landing / a plop). Else it TAPS the
 * island: the finger lands U(react) s after the decision at its CURRENT hit point ± aim × its body radius. Curiosity: p = pPoke presses
 * Coco's rocket / the open sea. Surprises (parrot / dolphin / fish): taps them with p = pSurprise. Talk: answers after U(talk) s. */
const SKILL = { 3: 0.72, 4: 0.82, 5: 0.86, 6: 0.88, 7: 0.9 };
const THINK = { 3: [1.6, 3.2], 4: [1.3, 2.6], 5: [1.1, 2.3], 6: [1.0, 2.2], 7: [1.0, 2.0] };
const BETWEEN = { 3: [1.4, 2.6], 4: [1.2, 2.2], 5: [1.0, 2.0], 6: [0.9, 1.8], 7: [0.8, 1.6] };
const AIM = { 3: 0.75, 4: 0.6, 5: 0.5, 6: 0.4, 7: 0.35 };
const PULL_DEG = { 3: 24, 4: 20, 5: 16, 6: 14, 7: 12 }, CORRECT = { 3: 0.5, 4: 0.6, 5: 0.7, 6: 0.75, 7: 0.8 };
function typicalProfile(age) {
  return { skill: SKILL[age], think: THINK[age], between: BETWEEN[age], aim: AIM[age], react: [0.15, 0.35], hold: [0.04, 0.3],
    followHint: 0.92, pDistract: age <= 4 ? 0.07 : 0.04, distract: [3, 9], pPoke: age <= 4 ? 0.06 : 0.03,
    pSurprise: 0.7, talk: [3, 6], talkRight: Math.min(0.95, SKILL[age] + 0.05), prompt: 2.6, promptFirst: 3.4, next: 1.2, wrongTalk: 2.4,
    pSling: 0.5, pullDeg: PULL_DEG[age], pullLen: [55, 130], pullT: [0.25, 0.7], pCorrect: CORRECT[age], grabErr: 25, learn: 0 };
}
function slowProfile() {
  return Object.assign(typicalProfile(3), { skill: 0.6, think: [2.8, 6], between: [1.8, 3.6], aim: 1.0, react: [0.25, 0.6], hold: [0.1, 0.8], followHint: 0.8,
    pDistract: 0.15, distract: [4, 12], pPoke: 0.12, talk: [4, 9], talkRight: 0.6 });
}
function perfectProfile(age) {
  return Object.assign(typicalProfile(age), { skill: 1, think: [0.8, 1.2], between: [0.5, 0.8], aim: 0.1, react: [0.1, 0.15], hold: [0.04, 0.08], followHint: 1,
    pDistract: 0, pPoke: 0, talk: [1, 2], talkRight: 1, pullDeg: 5, pCorrect: 1 });
}
/** Slingshot-only child (never taps an island). */
function slingProfile(age) { return Object.assign(typicalProfile(age), { pSling: 1 }); }
/** Pulls too short: always pulls, only 12–48 px (most < 36 px → a poke + the demo hand); after each demo it pulls +20 px further
 *  (learns from the hand, ≤ 130), and after 2 failed pulls in a row it taps the island instead with p = 0.5. */
function shortProfile(age) { return Object.assign(typicalProfile(age), { pSling: 1, pullLen: [12, 48], learn: 20 }); }
/** Drags FORWARDS towards the island (the opposite of a slingshot pull; the aim help's forwards fallback catches it). Pulls only. */
function forwardProfile(age) { return Object.assign(typicalProfile(age), { pSling: 1, dir: -1 }); }
/** Shaky aim: pulls only, the direction off by a uniform ±20° (instead of the age's N(0, σ)), never slides on to fix a mis-snap. */
function shakyProfile(age) { return Object.assign(typicalProfile(age), { pSling: 1, pullDeg: 20, noise: 'uniform', pCorrect: 0 }); }

class Kid {
  constructor(w, prof, seed) {
    this.w = w; this.p = prof; this.r = new CR.RNG(seed); this.f = new Finger(w);
    this.t = -1; this.talkT = -1; this.key = ''; this.surp = {}; this.pending = null;
    this.stats = { taps: 0, pulls: 0, fixes: 0, pokes: 0, surprise: 0, lateMiss: 0 };
    this.lenAdd = 0; this.failed = 0;
  }
  rf(a) { return this.r.float(a[0], a[1]); }
  onEvent(e) {
    const p = this.p;
    if (e.type === 'ask') this.t = (e.first ? p.promptFirst : p.prompt) + this.rf(p.think);
    if (e.type === 'next') this.t = p.next + this.rf(p.between);
    if (e.type === 'wrong' || e.type === 'idle' || e.type === 'hint' || e.type === 'plop' || e.type === 'slingHint') this.t = Math.min(this.t < 0 ? 1e9 : this.t, p.wrongTalk * 0.6 + this.rf(p.between));
    if (e.type === 'slingHint' || e.type === 'plop') { this.failed++; if (p.learn) this.lenAdd = Math.min(130 - p.pullLen[1], this.lenAdd + p.learn); }
    if (e.type === 'launch') this.failed = 0;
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
  tap(x, y) { this.stats.taps++; return this.f.gesture(x, y, x, y, 0, this.rf(this.p.hold)); }
  /** The slingshot: grab the rocket, slide away from island `id` (noisy), look at the arc, maybe slide on, let go. */
  pull(id) {
    const w = this.w, r = this.r, p = this.p, f = w.pullFor(id), c = w.rocketHit();
    if (!f || !c) return;
    this.stats.pulls++;
    const ga = r.float(0, Math.PI * 2), gd = p.grabErr * Math.sqrt(r.next()), gx = c.x + Math.cos(ga) * gd, gy = c.y + Math.sin(ga) * gd;
    const g1 = Math.sqrt(-2 * Math.log(1 - r.next() * 0.999999)) * Math.cos(2 * Math.PI * r.next());   // N(0, 1)
    // aim noise: N(0, pullDeg) (default) or uniform ±pullDeg (shaky); dir −1 = drags FORWARDS towards the island
    const noise = p.noise === 'uniform' ? r.float(-1, 1) * p.pullDeg : g1 * p.pullDeg, dir = p.dir || 1;
    const ang = Math.atan2(dir * f.py, dir * f.px) + noise * Math.PI / 180, len = r.float(p.pullLen[0] + this.lenAdd, p.pullLen[1] + this.lenAdd);
    const fl = (Math.hypot(f.px, f.py) || 1) * dir, self = this;
    this.intent = { id, right: !!(w.answer() && w.answer().isle === id), kind: 'pull', t: w.time };
    this.f.gesture(gx, gy, gx + Math.cos(ang) * len, gy + Math.sin(ang) * len, this.rf(p.pullT), r.float(0.05, 0.3), () => {
      const s = w.sling;
      if (!s || !s.grab || s.aimId === id || !r.chance(p.pCorrect)) return null;
      self.stats.fixes++;
      const L2 = Math.max(len, p.learn ? len : 60);
      return { x1: gx + f.px / fl * L2, y1: gy + f.py / fl * L2, T: r.float(0.2, 0.4), hold: r.float(0.05, 0.2) };
    });
  }
  aimAt(m) {
    const r = this.r, h = this.w.isleHit(m.id);
    if (!h) return;
    if (r.chance(this.p.pSling) && !(this.failed >= 2 && this.p.learn && r.chance(0.5))) { this.pending = { pull: m.id, t: this.rf(this.p.react) }; return; }
    this.intent = { id: m.id, right: !!(this.w.answer() && this.w.answer().isle === m.id), kind: 'tap', t: this.w.time };
    const a = this.p.aim * h.own, ang = r.float(0, Math.PI * 2), d = a * Math.sqrt(r.next());
    this.pending = { x: h.x + Math.cos(ang) * d, y: h.y + Math.sin(ang) * d, t: this.rf(this.p.react) };
  }
  surprises() {
    const w = this.w, r = this.r, p = this.p, key = w.level + ':' + w.round;
    if (key !== this.key) { this.key = key; this.surp = { toucan: r.chance(p.pSurprise), gibbon: r.chance(p.pSurprise), fireflies: r.chance(p.pSurprise) }; }
    for (const [k, fn] of [['toucan', 'toucanHit'], ['gibbon', 'gibbonHit'], ['fireflies', 'firefliesHit']]) {
      const h = w[fn]();
      if (this.surp[k] && h && r.chance(0.05)) { this.surp[k] = false; this.stats.surprise++; this.tap(h.x, h.y); return true; }
    }
    return false;
  }
  act() {
    const w = this.w, r = this.r, p = this.p, a = w.answer();
    if (!a || !a.isle) return;
    const glow = !!w.hintHand || !!w.assistId;
    if (!glow && r.chance(p.pPoke)) {   // presses Bobo's rocket or the open sky
      this.stats.pokes++;
      if (r.chance(0.5)) { const b = w.boboHit(); this.tap(b.cx, b.cy); }
      else { const S = w.layout.sky; this.tap(r.float(S.x0 + 10, S.x1 - 10), r.float(S.y0 + 10, S.y1 - 10)); }
      return;
    }
    let m = w.isleById(a.isle);
    if (!r.chance(glow ? p.followHint : p.skill)) {
      const j = w.flight, same = w.isles.filter(q => q.flight === j && !q.target && q.state === 'rest');
      if (same.length) m = r.pick(same);
    }
    if (m && m.state === 'rest') this.aimAt(m);
  }
  step(dt) {
    const w = this.w, p = this.p;
    if (w.state === 'talk') { this.f.cancel(); this.pending = null; return this.talk(dt); }
    this.talkT = -1;
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); this.pending = null; return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.pending) {
      this.pending.t -= dt;
      if (this.pending.t <= 0) {
        const q = this.pending; this.pending = null;
        if (q.pull) { if (w.interactive && w.isleHit(q.pull)) this.pull(q.pull); return; }
        const d = this.tap(q.x, q.y); if (d === 'soft') this.stats.lateMiss++;
      }
      return;
    }
    if (this.surprises()) return;
    if (!w.interactive) return;
    if (this.t < 0) this.t = this.rf(p.between);
    this.t -= dt;
    if (this.t > 0) return;
    if (this.r.chance(p.pDistract)) { this.t = this.rf(p.distract); return; }
    this.t = this.rf(p.between) + 1.2;
    this.act();
  }
}
/** Random tapper: presses random points (a third on islands, the rest anywhere; a slide that starts on the rocket is a pull) every U(0.6, 1.8) s; sometimes a short slide. */
class Tapper extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.6, 1.8);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.6, 1.8);
    const L = w.layout, st = w.isles.filter(m => m.state === 'rest');
    let x, y;
    if (st.length && r.chance(0.35)) { const m = r.pick(st), h = w.isleHit(m.id); x = h.x + r.float(-0.5, 0.5) * h.own; y = h.y + r.float(-0.5, 0.5) * h.own; }
    else { x = r.float(L.ins.left, L.W - L.ins.right); y = r.float(L.ins.top, L.H - L.ins.bottom); }
    const slide = r.chance(0.3);
    this.stats.taps++;
    this.f.gesture(x, y, x + (slide ? r.float(-250, 250) : 0), y + (slide ? r.float(-120, 120) : 0), slide ? r.float(0.1, 0.6) : 0, r.float(0.03, 0.2));
  }
}
/** Spammer: 6 presses per second on random isles / the sky, never waits for Bobo. */
class Spammer extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.14, 0.19);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.14, 0.19);
    const st = w.isles.filter(m => m.state === 'rest'), S = w.layout.sky;
    let x, y;
    if (st.length && r.chance(0.7)) { const m = r.pick(st), h = w.isleHit(m.id); x = h.x + r.float(-20, 20); y = h.y + r.float(-20, 20); }
    else { x = r.float(S.x0, S.x1); y = r.float(S.y0, S.y1); }
    this.stats.taps++;
    this.f.gesture(x, y, x + r.float(-8, 8), y + r.float(-8, 8), r.float(0.02, 0.06), 0);
  }
}
/** "Taps Coco a lot": a typical child who also presses Coco's rocket ≈ every 2.5 s in ANY phase (during flights, the finale …)
 *  and, when deciding, pokes Bobo instead of answering with p = 0.3. */
class BoboFan extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'round' && !this.f.busy && !this.pending && r.chance(dt / 2.5)) { const b = w.boboHit(); if (b) { this.stats.pokes++; this.tap(b.cx, b.cy); return; } }
    super.step(dt);
  }
}
/** Idle child: a typical child who, once per chapter (a random round), stops right after the question for 40 s (looks away,
 *  goes to get a toy), then comes back and plays on. */
class Idle40 extends Kid {
  onEvent(e) {
    super.onEvent(e);
    if (e.type === 'level') this.idleRound = this.r.int(0, 2);
    if (e.type === 'ask' && this.w.round === this.idleRound && !this.gone) { this.gone = true; this.t = 40 + this.t; this.stats.idle40 = (this.stats.idle40 || 0) + 1; }
    if (e.type === 'levelDone') this.gone = false;
  }
}
/** Never touches the screen: a round waits for the child (no fail state, no auto-play in play); idle nudges + hints keep coming. */
class Absent { constructor(w) { this.w = w; this.stats = {}; } step() {} onEvent() {} }
class BotModel {
  constructor(w, skill, seed, pace) {
    this.b = new CR.Bot(w, { skill, seed, pace }); this.stats = this.b.stats;
    // remember what the bot meant to hit (for the aim-slip count); the bot's own code is untouched
    const b = this.b, self = this, pull = b._pullIsle, tap = b._tapIsle;
    b._pullIsle = function (id) { self.intent = { id, right: !!(w.answer() && w.answer().isle === id), kind: 'pull', t: w.time }; return pull.call(b, id); };
    b._tapIsle = function (id) { self.intent = { id, right: !!(w.answer() && w.answer().isle === id), kind: 'tap', t: w.time }; return tap.call(b, id); };
  }
  step(dt) { this.b.step(dt); } onEvent(e) { this.b.onEvent(e); }
}

/** typical · kid<skill> (e.g. kid0.3) · slow3 · perfect · sling (slingshot only) · short (pulls too short) · forward (drags towards the island) · shaky (±20° aim) · tapOnly · tapper · spammer ·
 *  absent · bot<skill> (quick CR.Bot) · botT<skill> (toddler-paced CR.Bot) */
function makeModel(name, w, age, seed) {
  if (name === 'typical') return new Kid(w, typicalProfile(age), seed);
  if (/^kid/.test(name)) return new Kid(w, Object.assign(typicalProfile(age), { skill: +name.slice(3) }), seed);
  if (name === 'slow3') return new Kid(w, slowProfile(), seed);
  if (name === 'sling') return new Kid(w, slingProfile(age), seed);
  if (name === 'short') return new Kid(w, shortProfile(age), seed);
  if (name === 'forward') return new Kid(w, forwardProfile(age), seed);
  if (name === 'shaky') return new Kid(w, shakyProfile(age), seed);
  if (name === 'tapOnly') return new Kid(w, Object.assign(typicalProfile(age), { pSling: 0 }), seed);
  if (name === 'perfect') return new Kid(w, perfectProfile(age), seed);
  if (name === 'tapper') return new Tapper(w, typicalProfile(age), seed);
  if (name === 'spammer') return new Spammer(w, typicalProfile(age), seed);
  if (name === 'absent') return new Absent(w);
  if (name === 'boboFan') return new BoboFan(w, Object.assign(typicalProfile(age), { pPoke: 0.3 }), seed);
  if (name === 'idle40') return new Idle40(w, typicalProfile(age), seed);
  if (/^botT/.test(name)) return new BotModel(w, name.length > 4 && isFinite(+name.slice(4)) ? +name.slice(4) : 0.8, seed, 'toddler');
  if (/^bot/.test(name)) return new BotModel(w, name.length > 3 && isFinite(+name.slice(3)) ? +name.slice(3) : 0.8, seed, 'quick');
  throw new Error('unknown model ' + name);
}

module.exports = { CR, VIEWPORTS, mkWorld, makeModel, Finger, Kid, clamp, mean, pct, f1, typicalProfile, slowProfile, perfectProfile, slingProfile, shortProfile, forwardProfile, shakyProfile };
