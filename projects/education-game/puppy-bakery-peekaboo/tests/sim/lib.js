// Pudi's Peekaboo Bakery — headless playtest harness (report-only; never edits game code).
//   const L = require('./lib'); const w = L.mkWorld({ age, lang, vp, seed, config }); const kid = L.makeModel('typical', w, age, seed);
//   each frame: kid.step(dt); w.update(dt); for (const e of w.drainEvents()) kid.onEvent(e);
// Loads rng / content / world / bot into node and drives ONLY the public input API (pointerDown / pointerMove / pointerUp,
// cancelDrag, talkAnswer) like a finger: a tap = press + lift; a swipe = press, touchmove events along a wobbly path at ≈ 60 Hz, lift.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { resolve } = require('../unit/load');

function loadCC() {
  // runInThisContext (not a vm sandbox): ≈ 2× faster for long sims; the sim process owns its global scope
  globalThis.window = globalThis;
  for (const f of ['rng.js', 'content.js', 'world.js', 'weather.js', 'bot.js']) { const p = resolve(f); vm.runInThisContext(fs.readFileSync(p, 'utf8'), { filename: path.basename(p) }); }
  return globalThis.PB;
}
const PB = loadCC();

/* Playtest P1-1 ("judge the core, brush the rim") is now the world's default behaviour (CONFIG.fairSwipe = true);
 * `--config '{"fairSwipe":false}'` replays the old "first contact on the hit circle is judged" rule for comparison. */

// Logical viewports (short side 720) with safe-area insets converted from CSS px.
const VIEWPORTS = {
  iphoneP: { W: 720, H: 1561, ins: { top: 108, right: 0, bottom: 62, left: 0 } },
  iphoneL: { W: 1561, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 } },
  ipadL:   { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 } },
  ipadP:   { W: 720, H: 1036, ins: { top: 21, right: 0, bottom: 18, left: 0 } },
  ipadAir: { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 } }
};
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const f1 = x => (+x).toFixed(1);

function mkWorld(o) {
  const vp = VIEWPORTS[o.vp || 'ipadL'];
  const w = new PB.World({ seed: o.seed, age: o.age, lang: o.lang || 'en', config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  if (o.proto) applyProto(w, o.proto);
  return w;
}

/** SIM-ONLY prototypes of proposed game changes that have no CONFIG key yet (`--proto '{…}'`; never touches game/js):
 *   beatListen s — beats on the big drum in the first s seconds after a beat ask boom but do not count (Pudi finishes saying
 *                  the number first; ≈ the prompt length). Models the proposed `CONFIG.beatListen` (or "count from the end of
 *                  the prompt" in main.js). */
function applyProto(w, P) {
  // targetStayAge / warmGentle / upTime[3] (QA playtest P1-1, P2-1, P2-2) are real CONFIG now (CONFIG.peek.targetStayAge 4,
  // CONFIG.peek.warmGentle true, CONFIG.peek.upTime[3] 6): the old --proto keys only map onto the config for comparisons.
  if (P.targetStayAge !== undefined || P.warmGentle !== undefined || P.warmRhythm !== undefined) {
    const pk = Object.assign({}, w.cfg.peek);
    if (P.targetStayAge !== undefined) pk.targetStayAge = +P.targetStayAge;
    if (P.warmGentle !== undefined || P.warmRhythm !== undefined) pk.warmGentle = !!(P.warmGentle || P.warmRhythm);
    w.cfg.peek = pk;
  }
  // chapterCap s — PREDICTIVE chapter end (proposal): after ≥ chapterMinRounds rounds, start another round only when the time
  // so far + the mean round length of THIS chapter stays ≤ chapterCap (instead of "stop once the chapter passed 75 s").
  if (P.chapterCap) {
    w._nextRound = function () {
      const cfg = this.cfg;
      this._surprisesLeave(); this._clearRound(true); this.cur = null;
      this.round++;
      const el = this.time - this.levelStartTime, avg = (el - cfg.introTime) / Math.max(1, this.round);
      const long = this.round >= cfg.chapterMinRounds && el + avg > P.chapterCap;
      if (this.round < this.roundsPerLevel && !long) this._beginRound();
      else { if (this.round < this.roundsPerLevel) this.roundsPerLevel = this.round; this._startTalk(); }
    };
  }
  if (P.beatListen) {
    const ask = w._ask, hit = w._beatHit;
    w._ask = function (first) { this._pAskT = this.time; return ask.call(this, first); };
    w._beatHit = function (c, dir, str, swipe, from, x, y) {
      if (from === undefined && this.time - (this._pAskT || 0) < P.beatListen) {   // listening: a soft boom, not a count
        const st = this._strike(c, dir, 0.6, 'brush');
        this._emit({ type: 'ring', id: c.id, thing: c.thing, note: this._noteOf(c), x: c.cx, y: c.cy, strength: st, judged: false, brush: true, swipe: !!swipe, beat: true, listen: true });
        return 'drum';
      }
      return hit.call(this, c, dir, str, swipe, from, x, y);
    };
  }
}

/** One finger. gesture(x0, y0, x1, y1, T, hold) presses at once (→ the pointerDown result), slides on a slightly curved path
 *  (sampled at ≈ 60 Hz with a little tremor) for T s, holds `hold` s and lifts. T = 0 → a tap. */
class Finger {
  constructor(w, r) { this.w = w; this.r = r; this.g = null; }
  get busy() { return !!this.g; }
  gesture(x0, y0, x1, y1, T, hold, o) {
    o = o || {};
    const d = this.w.pointerDown(x0, y0);
    const dx = x1 - x0, dy = y1 - y0, len = Math.max(1, Math.hypot(dx, dy)), bend = (o.bend || 0) * (this.r.chance(0.5) ? 1 : -1);
    this.g = { x0, y0, x1, y1, cx: (x0 + x1) / 2 - dy / len * bend, cy: (y0 + y1) / 2 + dx / len * bend, T: Math.max(0, T), hold: hold || 0,
      t: 0, mt: 0, trem: o.tremor || 0, slipAt: o.slip ? this.r.float(0.3, 0.8) * Math.max(T, 0.1) : -1, x: x0, y: y0 };
    return d || 'none';
  }
  cancel() { if (this.g) { this.w.cancelDrag(); this.g = null; } }
  step(dt) {
    const g = this.g;
    if (!g) return null;
    g.t += dt; g.mt += dt;
    if (g.T > 0) {
      const u = clamp(g.t / g.T, 0, 1), a = (1 - u) * (1 - u), b = 2 * (1 - u) * u, c = u * u;
      const x = a * g.x0 + b * g.cx + c * g.x1 + this.r.float(-g.trem, g.trem), y = a * g.y0 + b * g.cy + c * g.y1 + this.r.float(-g.trem, g.trem);
      if (g.mt >= 1 / 60 - 1e-9 && g.t <= g.T + 1 / 60) { g.mt = 0; g.x = x; g.y = y; this.w.pointerMove(x, y); }
    }
    if (g.slipAt >= 0 && g.t >= g.slipAt) { this.cancel(); return 'slip'; }
    if (g.t < g.T + g.hold) return null;
    this.g = null;
    return this.w.pointerUp(g.x, g.y) || 'none';
  }
}

/* ---------------------------------------------------------------- child models
 * After an `ask` the kid listens to Pudi (prompt ≈ 2.4 s) and thinks U(think) s; between tries U(between) s. Sometimes looks
 * away U(distract) s (p = pDistract). Picks the asked drum with p = skill (a glowing hint: p = followHint), else another drum.
 * Touch: a tap at the drum centre ± aim × r (sometimes a finger too far → empty sky = a soft press), held U(hold) s; with
 * p = pSwipe a swipe that starts beside the drum and runs through it (its first contact may be a neighbour when the start is
 * sloppy). Curiosity: p = pPoke presses Pudi / the sky. Beat mode (count at ages ≤ 4): beats the big drum with U(beatGap)
 * s gaps, sometimes looks away mid-count (p = pBeatPause, U(beatPause) s → Pudi's beatNudge), sometimes double-taps faster than
 * the world's beatGap (p = pBeatDouble). Song: swipes across the drum band (p = pSongSwipe) after U(songT) s, else taps a
 * drum, else waits for the auto wave. Surprises: taps them with p = pSurprise. Talk: answers after U(talk) s. */
const SKILL = { 3: 0.72, 4: 0.82, 5: 0.86, 6: 0.9, 7: 0.92 };
const THINK = { 3: [1.6, 3.2], 4: [1.3, 2.6], 5: [1.1, 2.3], 6: [1.0, 2.0], 7: [0.9, 1.8] };
const BETWEEN = { 3: [0.9, 1.9], 4: [0.8, 1.6], 5: [0.7, 1.4], 6: [0.6, 1.2], 7: [0.5, 1.1] };
const AIM = { 3: 0.75, 4: 0.6, 5: 0.5, 6: 0.4, 7: 0.35 };   // × hit radius
function typicalProfile(age) {
  return { skill: SKILL[age], think: THINK[age], between: BETWEEN[age], aim: AIM[age], hold: [0.04, 0.3], tremor: age <= 3 ? 3 : 1.5,
    followHint: 0.92, pDistract: age <= 4 ? 0.07 : 0.04, distract: [3, 9], pSwipe: age <= 4 ? 0.2 : 0.25, swipeSloppy: age <= 4 ? 0.35 : 0.2,
    pPoke: age <= 4 ? 0.06 : 0.03, pSlip: age <= 3 ? 0.03 : 0.015, pSurprise: 0.7, talk: [3, 6], talkRight: Math.min(0.95, SKILL[age] + 0.05),
    prompt: 2.4, pSongSwipe: 0.7, pSongTap: 0.2, songT: [0.8, 3.0],
    pKnock: age <= 3 ? 0.35 : 0.2, remember: age <= 3 ? 0.5 : 0.75, waitLook: [0.3, 0.8],
    beatGap: age <= 3 ? [0.45, 1.0] : [0.35, 0.8], pBeatPause: age <= 3 ? 0.12 : 0.07, beatPause: [2, 6], pBeatDouble: 0.08,
    // reach s: the finger lands this long after the child DECIDED (eye → hand; it saw the friend up at the decision)
    reach: age <= 3 ? [0.35, 0.8] : age <= 4 ? [0.3, 0.65] : [0.25, 0.55] };
}
function slowProfile() {
  return Object.assign(typicalProfile(3), { skill: 0.6, think: [2.8, 6], between: [1.6, 3.4], aim: 1.0, hold: [0.1, 0.8], tremor: 5, followHint: 0.8,
    pDistract: 0.15, distract: [4, 12], pSwipe: 0.1, swipeSloppy: 0.6, pPoke: 0.12, pSlip: 0.06, talk: [4, 9], talkRight: 0.6, pSongSwipe: 0.4, pSongTap: 0.3, songT: [1.5, 5],
    pKnock: 0.4, remember: 0.4, waitLook: [0.5, 1.2], reach: [1.5, 3.0],   // taps LATE: 1.5–3 s from seeing the friend to the touch
    beatGap: [0.6, 1.4], pBeatPause: 0.2, beatPause: [3, 8], pBeatDouble: 0.12 });
}
function perfectProfile(age) {
  return Object.assign(typicalProfile(age), { skill: 1, think: [0.8, 1.2], between: [0.4, 0.7], aim: 0.1, hold: [0.04, 0.08], tremor: 0, followHint: 1,
    pDistract: 0, pSwipe: 0, pPoke: 0, pSlip: 0, talk: [1, 2], talkRight: 1, pSongSwipe: 1, songT: [0.6, 0.9], beatGap: [0.3, 0.45], pBeatPause: 0, pBeatDouble: 0, pKnock: 0, waitLook: [0.1, 0.2], reach: [0.15, 0.25] });
}

class Kid {
  constructor(w, prof, seed) {
    this.w = w; this.p = prof; this.r = new PB.RNG(seed); this.f = new Finger(w, this.r);
    this.t = -1; this.talkT = -1; this.key = ''; this.surp = {}; this.songKey = ''; this.songT = -1; this.songMode = '';
    this.stats = { taps: 0, swipes: 0, pokes: 0, slips: 0, surprise: 0, songSwipes: 0, songTaps: 0, songWaits: 0, beats: 0, beatPauses: 0, beatDoubles: 0,
      aimUp: 0, aimUpT: 0, reachGone: 0, reachGoneT: 0, reachDucking: 0, reachDuckingT: 0, hiddenTaps: 0, popTaps: 0 };
    this.pend = null;   // a reach in flight: { c, sw, o, t, target }
    this.intents = [];   // fairness: { kind 'tap'|'swipe'|'sloppy', id (aimed drum), want (asked drum), judged (id|null), assisted }
    this.intent = null;
  }
  /** fairness bookkeeping: a new aimed gesture closes the previous one */
  _intent(o) { if (this.intent) this.intents.push(this.intent); this.intent = o; }
  flushIntent() { if (this.intent) this.intents.push(this.intent); this.intent = null; }
  rf(a) { return this.r.float(a[0], a[1]); }
  onEvent(e) {
    const it = this.intent;
    if (it && e.type === 'ring' && e.judged && it.judged === undefined) it.judged = e.id;
    if (it && e.type === 'assist') it.assisted = true;
    if (it && e.type === 'wrong' && it.judged === e.id && e.id !== it.id && it.want === it.id) it.unfairMiss = true;
    if (e.type === 'ask') { this.t = this.p.prompt + this.rf(this.p.think); if (this.p.pLapse && e.first && this.r.chance(this.p.pLapse)) { this.lapseT = this.rf(this.p.lapse); this.stats.lapses = (this.stats.lapses || 0) + 1; } }
    if (e.type === 'idle' || e.type === 'hint' || e.type === 'wrong' || e.type === 'beatNudge') this.t = Math.min(this.t, this.p.prompt * 0.6 + this.rf(this.p.between));   // Pudi speaks again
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
  /** Friends that are up now (a child taps what it sees). */
  hanging() { return this.w.drums.filter(c => c.state === 'stand' && c.up >= 0.6 && c.pk !== 'duck'); }
  /** Pots whose friend is hidden (not found yet). */
  hiddenPots() { return this.w.drums.filter(c => c.state === 'stand' && !c.done && c.up < 0.4); }
  tap(x, y) { this.stats.taps++; return this.f.gesture(x, y, x, y, 0, this.rf(this.p.hold), { slip: this.r.chance(this.p.pSlip) }); }
  /** Tap drum c (aim error ± aim × r). */
  tapDrum(c) {
    // aimLag s: the finger goes where the child SAW the drum aimLag s ago (eye → hand latency; the floe keeps bobbing meanwhile)
    let h = this.w.drumHit(c.id); const r = this.r;
    if (this.p.aimLag && this.hist && this.hist[c.id]) { const hs = this.hist[c.id], tt = this.w.time - this.p.aimLag; let q = hs[0]; for (const e of hs) if (e.t <= tt) q = e; h = { x: q.x, y: q.y, r: h.r }; }
    // rimK [a, b]: the finger lands on the rim annulus a..b × hit r (outside the judged core) — a "rim / brush" tapper
    let d, ang = r.float(0, Math.PI * 2);
    if (this.p.rimK) d = r.float(this.p.rimK[0], this.p.rimK[1]) * h.r; else d = this.p.aim * h.r * Math.sqrt(r.next());
    return this.tap(h.x + Math.cos(ang) * d, h.y + Math.sin(ang) * d);
  }
  /** per-drum history of hit centres (last 1 s) for aimLag */
  track() {
    if (!this.p.aimLag) return;
    const w = this.w; this.hist = this.hist || {};
    for (const c of w.drums) { if (c.state !== 'stand') continue; const a = this.hist[c.id] = this.hist[c.id] || []; a.push({ t: w.time, x: c.cx, y: c.cy }); while (a.length && a[0].t < w.time - 1) a.shift(); }
  }
  /** A swipe through drum c from one side (sloppy: it starts further out, maybe on the neighbour). */
  swipeDrum(c, o) {
    // realistic start: just beside the VISIBLE body (bw / 2 + 5–45 px), sloppy: 45–100 px beyond it (maybe on the neighbour)
    const w = this.w, r = this.r, h = w.drumHit(c.id), dir = r.chance(0.5) ? 1 : -1, sloppy = r.chance(this.p.swipeSloppy), hw = (c.bw || c.size * 0.86) / 2;
    if (o && sloppy) o.kind = 'sloppy';
    const off = hw + (sloppy ? r.float(45, 100) : r.float(5, 45));
    const x0 = h.x - dir * off, y0 = h.y + r.float(-0.4, 0.4) * h.r, x1 = h.x + dir * (hw + r.float(10, 90)), y1 = y0 + r.float(-30, 30);
    this.stats.swipes++;
    return this.f.gesture(x0, y0, x1, y1, r.float(0.12, 0.35), 0, { bend: r.float(0, 20), tremor: this.p.tremor, slip: r.chance(this.p.pSlip) });
  }
  swipeBand() {
    const w = this.w, r = this.r, B = w.layout.band, y = w._drumMidY() + r.float(-50, 50), ltr = r.chance(0.8);
    const xa = B.x + r.float(-20, 40), xb = B.x + B.w - r.float(-20, 40);
    return this.f.gesture(ltr ? xa : xb, y, ltr ? xb : xa, y + r.float(-40, 40), r.float(0.3, 0.9), 0, { bend: r.float(0, 40), tremor: this.p.tremor });
  }
  surprises() {
    const w = this.w, r = this.r, p = this.p, key = w.level + ':' + w.round;
    if (key !== this.key) { this.key = key; this.surp = { lamb: r.chance(p.pSurprise), bird: r.chance(p.pSurprise), firefly: r.chance(p.pSurprise) }; }
    for (const [k, fn] of [['lamb', 'lambHit'], ['bird', 'birdHit'], ['firefly', 'fireflyHit']]) {
      const h = w[fn]();
      if (this.surp[k] && h && r.chance(0.12)) { this.surp[k] = false; this.stats.surprise++; this.tap(h.x + r.float(-0.5, 0.5) * h.r, h.y + r.float(-0.5, 0.5) * h.r); return true; }
    }
    return false;
  }
  song(dt) {
    const w = this.w, r = this.r, p = this.p, key = w.level + ':' + w.round;
    if (this.songKey !== key) {
      this.songKey = key; this.songT = this.rf(p.songT);
      const u = r.next(); this.songMode = u < p.pSongSwipe ? 'swipe' : u < p.pSongSwipe + p.pSongTap ? 'tap' : 'wait';
      if (this.songMode === 'wait') this.stats.songWaits++;
    }
    if (this.songMode === 'wait') return;
    this.songT -= dt;
    if (this.songT > 0) return;
    this.songT = 99;
    if (this.songMode === 'swipe') { this.stats.songSwipes++; this.swipeBand(); }
    else { const hs = w.drums.filter(c => c.state === 'stand'); if (hs.length) { this.stats.songTaps++; this.tapDrum(r.pick(hs)); } }
  }
  act() {
    const w = this.w, r = this.r, p = this.p, a = w.answer();
    if (!a || !a.drum) return;
    const glow = !!w.hintHand || !!w.assistId;
    if (a.wait) {   // the asked friend is hidden: knock on a pot (p = pKnock: its own pot when the child remembers it) or wait a moment
      if (r.chance(p.pKnock)) {
        this.stats.knocks = (this.stats.knocks || 0) + 1;
        const hp = this.hiddenPots(), mine = w.drumById(a.drum);
        const c = r.chance(p.remember) || !hp.length ? mine : r.pick(hp);
        this._intent({ id: c.id, want: a.drum, judged: undefined, assisted: false, glow, kind: 'knock' });
        this.tapDrum(c); return;
      }
      this.t = this.rf(p.waitLook); this.stats.waitLooks = (this.stats.waitLooks || 0) + 1;
      return;
    }
    if (!glow && r.chance(p.pPoke)) {   // presses Pudi or the sky
      this.stats.pokes++;
      const L = w.layout;
      if (r.chance(0.5)) { const b = w.pudiHit(); this.tap(b.cx, b.cy); }
      else { const y0 = L.bubble.y + L.bubble.h + 10; this.tap(r.float(L.ins.left + 20, L.W - L.ins.right - 200), r.float(y0, Math.max(y0 + 1, L.band.y - 10))); }
      return;
    }
    let c = w.drumById(a.drum);
    const st = w.stepInfo;
    if (st && st.mode === 'beat') {   // beat the big drum: human gaps, sometimes a pause (looks away), sometimes a too-fast double tap
      this._intent({ id: c.id, want: a.drum, judged: undefined, assisted: false, glow, kind: 'beat' });
      this.stats.beats++; this.tapDrum(c);
      this.t = this.rf(p.beatGap);
      if (r.chance(p.pBeatPause)) { this.stats.beatPauses++; this.t = this.rf(p.beatPause); }
      else if (r.chance(p.pBeatDouble)) { this.stats.beatDoubles++; this.t = r.float(0.06, 0.15); }
      return;
    }
    if (!r.chance(glow ? p.followHint : p.skill)) { const o = this.hanging().filter(q => q.id !== c.id && !q.done); if (o.length) c = r.pick(o); }
    if (c.state !== 'stand') return;
    this.reachFor(c, a.drum, glow);
  }
  /** Decide now on friend c (seen up), touch it after U(reach) s. Probes: did it duck away before the finger landed? */
  reachFor(c, want, glow, seen, t) {
    const p = this.p, wasUp = seen || (c.up >= 0.6 && c.pk !== 'duck' && c.pk !== 'hidden');
    if (wasUp) { this.stats.aimUp++; if (c.id === want) this.stats.aimUpT++; }
    this.pend = { c, want, glow: !!glow, t: t != null ? t : p.reach ? this.rf(p.reach) : 0, wasUp };
    if (this.pend.t <= 0) this.landReach();
  }
  landReach() {
    const P = this.pend, c = P.c, w = this.w, r = this.r; this.pend = null;
    if (c.state !== 'stand') return;
    if (P.wasUp && !c.done) {
      const T = c.id === P.want;
      if (c.up < w.cfg.tapUpMin) { this.stats.reachGone++; if (T) this.stats.reachGoneT++; }   // ducked away: the touch is a knock
      else if (c.pk === 'duck') { this.stats.reachDucking++; if (T) this.stats.reachDuckingT++; }   // caught mid-duck (still judged)
    }
    const sw = r.chance(this.p.pSwipe), o = { id: c.id, want: P.want, judged: undefined, assisted: false, glow: P.glow };
    this._intent(o);
    if (sw) { o.kind = 'swipe'; this.swipeDrum(c, o); } else { o.kind = 'tap'; this.tapDrum(c); }
  }
  step(dt) {
    const w = this.w, p = this.p;
    this.track();
    if (this.lapseT > 0) { this.lapseT -= dt; this.f.cancel(); return; }   // 'lapse': looks away, touches nothing
    if (w.state === 'talk') { this.f.cancel(); return this.talk(dt); }
    this.talkT = -1;
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); return; }
    if (this.f.busy) { if (this.f.step(dt) === 'slip') this.stats.slips++; return; }
    if (this.pend) { if (!w.interactive) { this.pend = null; } else { this.pend.t -= dt; if (this.pend.t <= 0) this.landReach(); return; } }
    if (this.surprises()) return;   // surprises stay through the song now
    const a = w.answer();
    if (a && a.song) return this.song(dt);
    if (!w.interactive) return;
    if (this.t < 0) this.t = this.rf(p.between);
    this.t -= dt;
    if (this.t > 0) return;
    if (this.r.chance(p.pDistract) && !w._beat) { this.t = this.rf(p.distract); return; }
    this.t = this.rf(p.between);
    this.act();
  }
}

/** Random tapper: presses random points (half on the drum band, half anywhere) every U(0.6, 1.8) s; often a short random slide. */
class Tapper extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.6, 1.8);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.6, 1.8);
    const L = w.layout, B = L.band, hs = this.hanging();
    let x, y;
    const pots = w.drums.filter(c => c.state === 'stand');
    if (pots.length && r.chance(0.35)) { const h = w.drumHit(r.pick(pots).id); x = h.x + r.float(-1, 1) * h.r; y = h.y + r.float(-1, 1) * h.r; }
    else if (r.chance(0.5)) { x = r.float(B.x, B.x + B.w); y = r.float(B.y, B.y + B.h); }
    else { x = r.float(L.ins.left, L.W - L.ins.right); y = r.float(L.ins.top, L.H - L.ins.bottom); }
    const slide = r.chance(0.4);
    this.stats.taps++;
    this.f.gesture(x, y, x + (slide ? r.float(-250, 250) : 0), y + (slide ? r.float(-120, 120) : 0), slide ? r.float(0.2, 0.7) : 0, r.float(0.03, 0.2), { tremor: 3 });
  }
}
/** Swiper: never aims — strums the whole row every U(1, 2.5) s (random direction / height in the band); the first drum the
 *  strum meets is its answer. Progress comes from the hint, the 2nd idle hint and the assist. */
class Swiper extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(1, 2.5);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(1, 2.5);
    this.stats.swipes++;
    this.swipeBand();
  }
}
/** Spammer: 6 presses per second on random drums / the drum band (tiny slides), never waits for Pudi. */
class Spammer extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.14, 0.19);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.14, 0.19);
    const hs = w.drums.filter(c => c.state === 'stand'), B = w.layout.band;
    let x, y;
    if (hs.length && r.chance(0.7)) { const h = w.drumHit(r.pick(hs).id); x = h.x + r.float(-20, 20); y = h.y + r.float(-20, 20); }
    else { x = r.float(B.x, B.x + B.w); y = r.float(B.y, B.y + B.h); }
    this.stats.taps++;
    this.f.gesture(x, y, x + r.float(-8, 8), y + r.float(-8, 8), r.float(0.02, 0.06), 0);
  }
}
/** "Taps the stage": the clouds under the drums look touchable, so this child presses the stage line (the cushions and the
 *  gaps between them) every U(0.8, 2) s and, with p = 0.2, a drum at random; never aims. Progress = the hint + the assist (a
 *  press anywhere in the band strikes the asked drum) — checks that a stage-tapper is not stuck. (Model name 'beam' kept.) */
class StageTapper extends Kid {
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round' && w.state !== 'roundDone') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.8, 2);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.8, 2);
    const B = w.stageHit(), hs = this.hanging();
    this.stats.taps++;
    if (hs.length && r.chance(0.2)) { this.tapDrum(r.pick(hs)); return; }
    const x = r.float(B.x0 + 10, B.x1 - 10), y = B.y + r.float(-10, 70);
    this.f.gesture(x, y, x, y, 0, r.float(0.05, 0.25));
  }
}
/** "Taps fast / drums wildly": a typical child in find rounds (a bit hastier), but on the big drum it DRUMS: it starts
 *  0.2–1.0 s after the ask (does not wait for the prompt to end), bursts of 4–10 beats 0.09–0.30 s apart, short 0.3–1.5 s
 *  breaks, and it keeps drumming through the gap after a finished count, the song and the next ask (it never listens for n).
 *  Checks beat-mode over-counting (count done before the number was even heard), "ignored" taps (too fast → boom, no count). */
class WildDrummer extends Kid {
  constructor(w, prof, seed) { super(w, Object.assign(prof, { think: [0.6, 1.4], pSwipe: 0.35, prompt: 1.2, hold: [0.03, 0.08] }), seed); this.burst = 0; this.bt = 0.5; }
  beatRound() { const w = this.w; return w.state === 'round' && w.cur && w.cur.steps[0].mode === 'beat'; }
  onEvent(e) { super.onEvent(e); if (e.type === 'ask' && e.mode === 'beat') this.bt = this.r.float(0.2, 1.0); }
  step(dt) {
    const w = this.w, r = this.r;
    if (!this.beatRound()) return super.step(dt);
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.surprises()) return;
    this.bt -= dt; if (this.bt > 0) return;
    const c = w.drums.find(q => q.state === 'stand');
    if (!c) return;
    if (this.burst <= 0) this.burst = r.int ? r.int(4, 10) : Math.floor(r.float(4, 11));
    this.burst--; this.stats.beats++;
    this._intent({ id: c.id, want: c.id, judged: undefined, assisted: false, kind: 'beat' });
    this.tapDrum(c);
    this.bt = this.burst > 0 ? r.float(0.09, 0.30) : r.float(0.3, 1.5);
  }
}
/** "Stops halfway through a count": a typical child that, in a beat step with n ≥ 2, stops (p = pStop) after k = 1 … n−1 beats
 *  and just looks at Pudi. It resumes only when Pudi speaks to it (beatNudge / hint): with p = pResume per nudge, U(1.2, 2.5) s
 *  later. pResume 0 = never resumes (measures the nudge cadence of a frozen child). */
class Stopper extends Kid {
  constructor(w, prof, seed, o) { super(w, prof, seed); this.o = Object.assign({ pStop: 0.7, pResume: 0.75 }, o || {}); this.sk = ''; this.stopAt = 0; this.waiting = false; }
  onEvent(e) {
    if (this.waiting && (e.type === 'beatNudge' || e.type === 'hint' || e.type === 'idle')) {
      if (this.r.chance(this.o.pResume)) { this.waiting = false; this.stopAt = 1e9; this.t = this.r.float(1.2, 2.5); }
      return;
    }
    if (this.waiting) return;
    super.onEvent(e);
  }
  act() {
    const w = this.w, st = w.stepInfo;
    if (!(st && st.mode === 'beat')) return super.act();
    const k = w.level + ':' + w.round + ':' + w.step;
    if (k !== this.sk) { this.sk = k; this.waiting = false; this.stopAt = st.need >= 2 && this.r.chance(this.o.pStop) ? 1 + Math.floor(this.r.next() * (st.need - 1)) : 1e9; }
    if (this.waiting) { this.t = 1e9; return; }
    if (w._beat && w._beat.i >= this.stopAt) { this.waiting = true; this.stats.beatPauses++; this.t = 1e9; return; }
    const c = w.drumById(st.targets[0]);
    this._intent({ id: c.id, want: c.id, judged: undefined, assisted: false, kind: 'beat' });
    this.stats.beats++; this.tapDrum(c);
    this.t = this.rf(this.p.beatGap);
  }
  step(dt) { if (this.waiting) { const w = this.w; if (!(w.stepInfo && w.stepInfo.mode === 'beat') || w.state !== 'round') this.waiting = false; } return super.step(dt); }
}
/** "Taps hidden pots": a typical child that is fascinated by the pots — with p = pHide per action it knocks on a random pot
 *  whose friend is hidden (any friend, asked or not) instead of answering; otherwise typical. */
class HiddenTapper extends Kid {
  act() {
    const w = this.w, hp = this.hiddenPots();
    if (hp.length && this.r.chance(this.p.pHide)) { this.stats.hiddenTaps++; const c = this.r.pick(hp); this._intent({ id: c.id, want: (w.answer() || {}).drum, judged: undefined, assisted: false, kind: 'knock' }); this.tapDrum(c); return; }
    return super.act();
  }
  step(dt) {   // also knocks while Pudi is still talking (it does not wait for the ask to end)
    const w = this.w;
    if (w.interactive && !this.f.busy && !this.pend && w.state === 'round') {
      this.ht = (this.ht == null ? this.rf([0.8, 2.0]) : this.ht) - dt;
      if (this.ht <= 0) { this.ht = this.rf([0.8, 2.0]); const hp = this.hiddenPots(); if (hp.length && this.r.chance(0.5)) { this.stats.hiddenTaps++; this.tapDrum(this.r.pick(hp)); return; } }
    }
    return super.step(dt);
  }
}
/** Impatient: taps the FIRST friend that pops up (any peekUp during play, asked or not) after U(reach) s, and does not wait
 *  for Pudi's prompt (prompt 0.5 s, think 0.3–0.9 s). With no pop to chase it plays like an eager typical child. */
class Impatient extends Kid {
  onEvent(e) {
    super.onEvent(e);
    const w = this.w;
    if (e.type === 'peekUp' && w.interactive && !this.pend && !this.f.busy && this.r.chance(0.85)) {
      const c = w.drumById(e.id);
      if (c && !c.done && c.state === 'stand') { this.stats.popTaps++; this.reachFor(c, (w.answer() || {}).drum, false, true, this.rf([0.25, 0.5])); }
    }
  }
}
/** Never touches the screen: a round waits for the child (no fail state, no auto-play in play); the song plays by itself;
 *  idle nudges + hints must keep coming at 12 → 18 → 27 → 30 s and nothing may break. */
class Absent { constructor(w) { this.w = w; this.stats = {}; } step() {} onEvent() {} }
class BotModel {
  constructor(w, skill, seed) { this.b = new PB.Bot(w, { skill, seed }); this.stats = this.b.stats; }
  step(dt) { this.b.step(dt); } onEvent(e) { this.b.onEvent(e); }
}

function makeModel(name, w, age, seed) {
  if (name === 'typical') return new Kid(w, typicalProfile(age), seed);
  if (name === 'slow3') return new Kid(w, slowProfile(), seed);
  if (name === 'perfect') return new Kid(w, perfectProfile(age), seed);
  if (name === 'tapper') return new Tapper(w, typicalProfile(age), seed);
  if (name === 'swiper') return new Swiper(w, typicalProfile(age), seed);
  if (name === 'spammer') return new Spammer(w, typicalProfile(age), seed);
  if (name === 'absent') return new Absent(w);
  if (name === 'hidden') return new HiddenTapper(w, Object.assign(typicalProfile(age), { pHide: 0.5 }), seed);
  if (name === 'impatient') return new Impatient(w, Object.assign(typicalProfile(age), { prompt: 0.5, think: [0.3, 0.9], skill: Math.max(0.6, SKILL[age] - 0.1) }), seed);
  if (name === 'beam' || name === 'stage') return new StageTapper(w, typicalProfile(age), seed);
  if (name === 'swipey') return new Kid(w, Object.assign(typicalProfile(age), { pSwipe: 0.8 }), seed);   // a typical child who mostly swipes AT the drum
  if (name === 'eager') return new Kid(w, Object.assign(typicalProfile(age), { prompt: 0.6, think: [0.4, 1.2] }), seed);   // acts while Pudi is still talking
  if (name === 'drummer') return new WildDrummer(w, typicalProfile(age), seed);
  if (name === 'stopper') return new Stopper(w, typicalProfile(age), seed);
  if (name === 'frozen') return new Stopper(w, typicalProfile(age), seed, { pStop: 1, pResume: 0 });   // stops mid-count, never resumes
  if (name === 'rim') return new Kid(w, Object.assign(typicalProfile(age), { rimK: [0.72, 1.0], pSwipe: 0 }), seed);   // always taps the rim (outside the core): judged on release
  if (name === 'lag') return new Kid(w, Object.assign(typicalProfile(age), { aimLag: 0.3 }), seed);   // aims where the drum was 0.3 s ago
  if (name === 'lagrim') return new Kid(w, Object.assign(typicalProfile(age), { aimLag: 0.3, rimK: [0.72, 1.0], pSwipe: 0 }), seed);
  if (name === 'lapse') return new Kid(w, Object.assign(typicalProfile(age), { pLapse: 0.25, lapse: [20, 70] }), seed);   // at a round's first ask (p .25) stops touching for 20–70 s
  if (/^bot/.test(name)) return new BotModel(w, +name.slice(3) || 0.8, seed);
  throw new Error('unknown model ' + name);
}

module.exports = { PB, VIEWPORTS, mkWorld, makeModel, Finger, Kid, clamp, mean, pct, f1, typicalProfile, slowProfile, perfectProfile };
