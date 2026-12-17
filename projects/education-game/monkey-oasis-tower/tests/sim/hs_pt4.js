#!/usr/bin/env node
// Mimo's Farm Tower — high-speed playtester sim #4 (report-only; never edits game/js). Focus: the BARN HOIST, the chapter
// budget (4th tower skipped), content repetition and a VOICE model of the CURRENT main.js (2026-12-13) incl. the ask gate.
//   node tests/sim/hs_pt4.js [--n 60] [--ages 3,4,5,6,7] [--models …] [--config '{…}'] [--jobs 2] [--tag x] [--novoice]
//                            [--cps 12,14] [--lat 0.15] [--child Mia] [--fps 30] [--voice noGreat] [--blocks '{"4":[1,2,3,4],…}']
// --voice noGreat and --blocks are harness-only PROTOTYPES of proposals (main.js 'great' line off; content.js BLOCKS table per age).
// Per session (through the real input API, dt 1/60):
//   · rounds: duration, stars, hints, content signature (identical round in a session? same first ask as the previous round?)
//   · chapters: duration, rounds, why cut (time limit 80 s vs the budget prediction), predicted vs real end of the next tower
//   · every hoist: tap → hookOpen → land/bonk time, peak |φ| (crate swing) in reel/let, |φ| at the release, run length,
//     timeout (hookOpen ≥ hoistMax after the send)
//   · VOICE: OT.Voice's queue (MAXQ 2, stale 5 s, priority, interrupt 50–90 ms re-kick, start latency --lat) + main.js's
//     handlers (prompt guard until spoken, sayName only when quiet, stack praise interrupt, sayTowerDone, first-hoist line,
//     superHop line if quiet, 'great' queued, bird if quiet, …) and world.speechBusy = voice busy → the ask gate (ages ≤ 5)
//     really waits, so chapter times here include it. TTS duration = 0.25 + len / cps (en 12, vi 14 chars/s at rate 0.9).
// Models: typical, slow3, dragger, dropHigh, spammer, tapper, robinTapper (typical + hammers the robin 4×/s while it is on
// screen), rotator (typical + rotates the device 0.05–1.3 s after 50 % of its sends: mid reach / reel / let / fall),
// bot<skill>, plus every hs_models.js model.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { fork } = require('child_process');
const L = require('./lib');
const M = require('./hs_models');
const OT = L.OT;
vm.runInThisContext(fs.readFileSync(path.join(__dirname, '..', '..', 'game', 'js', 'i18n.js'), 'utf8'), { filename: 'i18n.js' });
const I18N = OT.I18N;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 60), config = JSON.parse(get('config', '{}'));
const ALL = 'typical,slow3,dragger,dropHigh,spammer,tapper,robinTapper,rotator,bot0.5,bot0.8,bot1';
const MODELS = get('models', ALL).split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'pt4'), JOBS = +get('jobs', 2), CHILD = get('child', 'Mia'), VOICE = !args.includes('--novoice');
const [CPS_EN, CPS_VI] = get('cps', '12,14').split(',').map(Number), LAT = +get('lat', 0.15);
const VPS = Object.keys(L.VIEWPORTS);
// --voice noGreat: prototype of a main.js proposal — no 'great' line at sprinkles (the towerDone count line already praises)
const VOPT = (get('voice', '') || '').split(',').filter(Boolean);
// --blocks '{"3":[2,2,2,3],…}': harness-only prototype of a content.js BLOCKS table change (blocks per tower by round, per age)
const BLOCKS = JSON.parse(get('blocks', 'null'));
if (BLOCKS) {
  const C = OT.Content, mk = C.makeRound, bf = C.blocksFor;
  C.blocksFor = function (topic, age, ri) { const t = BLOCKS[age]; return t ? t[Math.min(ri, t.length - 1)] : bf.apply(C, arguments); };
  C.makeRound = function (topic, o) { const t = BLOCKS[o && o.age]; if (t && o && o.blocks == null && topic !== undefined) o = Object.assign({}, o, { blocks: t[Math.min(o.roundIndex || 0, t.length - 1)] }); return mk.call(C, topic, o); };
}
const DT = 1 / +get('fps', 30);

/* ---------------------------------------------------------------- extra child models */
class RobinTapper {   // a typical child who taps the robin 4×/s whenever it is on screen (in / sit / aside)
  constructor(w, age, seed) { this.w = w; this.k = new L.Kid(w, L.typicalProfile(age), seed); this.r = new OT.RNG(seed + 3); this.t = 0; this.stats = this.k.stats; this.stats.robin = 0; }
  step(dt) {
    const B = this.w.bird;
    if (B && (B.state === 'in' || B.state === 'sit') && !this.k.f.busy && !this.k.tap) {
      if ((this.t -= dt) <= 0) { this.t = 0.25; this.stats.robin++; L.tapAt(this.w, B.x + this.r.float(-20, 20), B.y + this.r.float(-20, 20)); }
      return;
    }
    this.k.step(dt);
  }
}
class Rotator {   // a typical child whose device is rotated 0.05–1.3 s after half of its sends (mid-hoist / mid-fall)
  constructor(w, age, seed, vp) { this.w = w; this.k = new L.Kid(w, L.typicalProfile(age), seed); this.r = new OT.RNG(seed + 5); this.vp = vp; this.at = -1; this.stats = this.k.stats; this.stats.rot = 0; this.stats.rotPhase = {}; }
  onEvent(e) { if (e.type === 'drop' && this.at < 0 && this.r.chance(0.5)) this.at = this.w.time + this.r.float(0.05, 1.3); }
  step(dt) {
    const w = this.w;
    if (this.at >= 0 && w.time >= this.at) {
      this.at = -1; this.stats.rot++;
      const ph = w.hoist && w.hoist.phase ? 'hoist:' + w.hoist.phase : (w.pieces.some(p => p.state === 'fall') ? 'fall' : (w.mimoHop ? 'hop' : w.state + ':' + w.phase));
      this.stats.rotPhase[ph] = (this.stats.rotPhase[ph] || 0) + 1;
      const v = this.vp; this.vp = { W: v.H, H: v.W, ins: { top: v.ins.left, right: v.ins.top, bottom: v.ins.right, left: v.ins.bottom } };
      w.setViewport(this.vp.W, this.vp.H, this.vp.ins);
    }
    this.k.step(dt);
  }
}
function makeModel(name, w, age, seed, vp) {
  if (name === 'robinTapper') return new RobinTapper(w, age, seed);
  if (name === 'rotator') return new Rotator(w, age, seed, vp);
  return M.makeModel(name, w, age, seed);
}

/* ---------------------------------------------------------------- voice: OT.Voice queue + current main.js */
class VoiceSim {
  constructor(lang) { this.lang = lang; this.q = []; this.cur = null; this.kickAt = 0; this.items = []; this.MAXQ = 2; this.STALE = 5; this.onStart = null; }
  dur(text) { let s = text; try { s = I18N.speech(this.lang, text); } catch (e) { /* display text */ } return 0.25 + s.length / (this.lang === 'vi' ? CPS_VI : CPS_EN); }
  say(now, text, opt, tag, meta) {
    if (!text || !String(text).trim()) return null;
    const it = { text, tag, t: now, priority: !!(opt && opt.priority), dur: this.dur(text), status: 'queued', meta: meta || {} };
    this.items.push(it);
    if (opt && opt.interrupt) {
      for (const x of this.q) { x.status = 'flushed'; x.by = tag; }
      this.q = [];
      if (this.cur) { this.cur.status = 'cut'; this.cur.by = tag; this.cur.end = Math.max(now, this.cur.start); this.cur.heard = Math.max(0, now - this.cur.start) / this.cur.dur; this.cur = null; }
      this.q.push(it); this.kickAt = now + 0.07; return it;
    }
    this.q.push(it);
    while (this.q.length > this.MAXQ) {
      let idx = -1; for (let i = 0; i < this.q.length - 1; i++) if (!this.q[i].priority) { idx = i; break; }
      if (idx < 0) idx = 0;
      const d = this.q.splice(idx, 1)[0]; d.status = 'dropped'; d.by = tag;
    }
    return it;
  }
  speaking() { return !!this.cur; }
  busy() { return !!this.cur || this.q.length > 0; }
  update(now) {
    if (this.cur && now >= this.cur.start + this.cur.dur) { this.cur.status = 'done'; this.cur.end = now; this.cur = null; this.kickAt = now; }
    if (!this.cur && now >= this.kickAt) {
      while (this.q.length) {
        const it = this.q.shift();
        if (!it.priority && now - it.t > this.STALE) { it.status = 'stale'; continue; }
        it.start = now + LAT; it.status = 'speaking'; this.cur = it; if (this.onStart) this.onStart(it, it.start); break;
      }
    }
  }
}
class MainVoice {   // mirrors game/js/main.js onEvent() speech calls (2026-12-13)
  constructor(w, lang, seed) {
    this.w = w; this.lang = lang; this.r = new OT.RNG(seed); this.rf = () => this.r.next(); this.v = new VoiceSim(lang);
    this.promptUntil = 0; this.pending = null; this.promptStart = -1e9; this.lastWrongSay = -1e9; this.lastMissSay = -1e9; this.lastGrabSay = -1e9;
    this.lastName = ''; this.idleSaid = 0; this.lastAsk = null; this.lastPromptText = ''; this.rounds = 0; this.hoistSaid = false;
    this.v.onStart = (it, at) => { if (this.pending && it === this.pending) { this.promptStart = at; this.promptUntil = at + 0.3 + 0.072 * it.text.length; this.pending = null; } };
  }
  T(k, p) { return I18N.t(this.lang, k, Object.assign({ child: CHILD }, p || {}), this.rf); }
  has(k) { return I18N.has ? I18N.has(this.lang, k) : this.T(k) !== k; }
  line(fn, e, fb) {
    const ev = Object.assign({ topic: this.w.topic }, this.lastAsk ? { promptKey: this.lastAsk.promptKey, params: this.lastAsk.params } : {}, e);
    try { const t = I18N[fn](this.lang, ev, this.rf); if (t) return t; } catch (er) { /* fallback */ }
    return fb ? this.T(fb) : '';
  }
  canInt(now) { return now > this.promptUntil; }
  speakPrompt(now, txt, opt, meta) {
    this.promptStart = now; this.promptUntil = now + 6 + 0.072 * (txt || '').length;
    const it = this.v.say(now, txt, opt, 'prompt', meta); this.pending = it; return it;
  }
  sayName(now, txt) {
    if (!txt || this.v.speaking()) return;
    if (now - this.lastGrabSay < 0.7 || (txt === this.lastName && now - this.lastGrabSay < 3)) return;
    this.lastGrabSay = now; this.lastName = txt; this.v.say(now, txt, {}, 'name');
  }
  on(e, now) {
    const w = this.w, v = this.v, T = (k, p) => this.T(k, p), ok = (s, k) => s && s !== k;
    switch (e.type) {
      case 'level': v.say(now, T('ui.chapter', { n: e.level + 1 }) + '. ' + T('topic.' + e.topic), { interrupt: true }, 'chapter'); v.say(now, T('weather.' + e.level), {}, 'weather'); break;
      case 'round': this.rounds++; this.idleSaid = 0; this.lastAsk = null; this.lastPromptText = ''; if (this.rounds === 1) { const d = T('deal'); if (ok(d, 'deal')) v.say(now, d, {}, 'deal'); } break;
      case 'ask': { this.lastAsk = e; this.idleSaid = 0; const txt = T(e.promptKey, e.params || {}); this.lastPromptText = txt; this.speakPrompt(now, txt, { priority: true }, { ask: true, askT: now, waited: e.waited || 0 }); break; }
      case 'grab': this.sayName(now, this.line('sayTap', e, null)); break;
      case 'tapPiece': if (!e.assist) this.sayName(now, this.line('sayTap', e, null)); break;
      case 'hook': if (!this.hoistSaid) { this.hoistSaid = true; if (this.has('hook')) { const hl = T('hook'); if (ok(hl, 'hook')) v.say(now, hl, {}, 'hook'); } } break;
      case 'miss': if (now - this.lastMissSay > 6 && this.has('miss')) { this.lastMissSay = now; v.say(now, T('miss'), { interrupt: this.canInt(now) }, 'miss'); } break;
      case 'stack': {
        this.promptUntil = 0; this.pending = null;
        const last = w.tower && e.n >= (w.tower.n || 99);
        v.say(now, last ? I18N.sayTowerDone(this.lang, e.n, this.rf) : this.line('sayStack', e, 'praise'), { interrupt: true }, last ? 'towerDone' : 'praise', { n: e.n });
        break;
      }
      case 'wrong': if (now - this.lastWrongSay > 1.5) { this.lastWrongSay = now; v.say(now, this.line('sayWrong', e, 'hint'), { interrupt: this.canInt(now) }, 'wrong'); } break;
      case 'hint': if (!e.idle) v.say(now, T('hint'), {}, 'hint'); break;
      case 'idle': if (++this.idleSaid <= 4) v.say(now, T('idle') + ' ' + this.lastPromptText, {}, 'idle'); break;
      case 'pokeMimo': if (now - this.promptStart > 3 && !this.pending && this.lastAsk && w.state === 'round') { this.promptUntil = 0; this.speakPrompt(now, this.lastPromptText, { interrupt: true }, { repeat: true }); } break;
      case 'stillDrag': { const sl = T('stillDrag'); if (ok(sl, 'stillDrag')) v.say(now, sl, { interrupt: this.canInt(now) }, 'stillDrag'); break; }
      case 'superHop': { const bl = T('blow'); if (ok(bl, 'blow') && !v.busy()) v.say(now, bl, {}, 'blow'); break; }
      case 'sprinkles': { if (VOPT.includes('noGreat')) break; const g = T('great'); if (ok(g, 'great')) v.say(now, g, {}, 'great'); break; }
      case 'gust': { const g = T('gust'); if (ok(g, 'gust')) v.say(now, g, { interrupt: this.canInt(now) }, 'gust'); break; }
      case 'bird': { const g = T('bird'); if (ok(g, 'bird') && !v.busy()) v.say(now, g, {}, 'bird'); break; }
      case 'birdTap': v.say(now, T('bird.tap'), { interrupt: this.canInt(now) }, 'birdTap'); break;
      case 'talk': { const tk = e.talk || w.talk; this.speakPrompt(now, T('talk.intro') + ' ' + T(tk.promptKey, tk.params || {}), { priority: true }, { talk: true, askT: now }); break; }
      case 'talkAsk': { const tk = e.talk || w.talk; if (tk && e.n <= 3) v.say(now, T(tk.promptKey, tk.params || {}), { priority: true }, 'talkAsk'); break; }
      case 'talkResult': v.say(now, e.correct ? T('talk.right') : (I18N.talkWrong ? I18N.talkWrong(this.lang, 'x', '') : T('talk.wrong', { answer: '' })), { interrupt: true }, 'talkResult'); break;
      case 'sessionDone': v.say(now, T('party'), { interrupt: true }, 'party'); v.say(now, T('session.done', { stars: e.stars || 0 }), {}, 'sessionDone'); break;
    }
  }
}

/* ---------------------------------------------------------------- one session */
const sig = a => a.promptKey + JSON.stringify(a.params || {}) + '|' + a.choices.map(OT.Content.blockKey).sort().join(',');
function runOne(o) {
  const vp = L.VIEWPORTS[o.vp];
  const w = new OT.World({ seed: o.seed, age: o.age, lang: o.lang, config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  const d = makeModel(o.model, w, o.age, o.seed + 1, vp);
  const mv = VOICE ? new MainVoice(w, o.lang, o.seed + 2) : null;
  if (mv) w.speechBusy = () => mv.v.busy();
  const cfg = w.cfg;
  const S = { model: o.model, age: o.age, lang: o.lang, done: false, nan: false, time: 0, rounds: [], chapters: [], hoists: [], asks: [],
    identical: 0, sameFirst: 0, roundsN: 0, asksN: 0, promptRep: 0, gateWait: [], hintsMiss: 0, hintsIdle: 0, hintsMimo: 0, wrong: 0, birdTaps: 0, birds: 0,
    stuckPiece: 0, towerMismatch: 0, rot: d.stats && d.stats.rot != null ? d.stats : null, predict: [] };
  w.newSession();
  let t = 0, round = null, chap = null, ask = null, firstSig = null, chapPrompts = new Set();
  const seen = new Set(), live = {};   // pieceId → hoist record
  while (w.state !== 'sessionDone' && t < 1500) {
    w.setBreeze(Math.min(1, 0.03 + Math.abs(w.wind)));
    d.step(DT); w.update(DT); t += DT;
    if (mv) mv.v.update(w.time);
    if (w.pieces.some(p => !isFinite(p.x) || !isFinite(p.y)) || !isFinite(w.tower.theta)) { S.nan = true; break; }
    // hoist swing sampling
    const Hs = w.hoist;
    if (Hs && Hs.pieceId && live[Hs.pieceId]) {
      const p = w.pieceById(Hs.pieceId), H = live[Hs.pieceId];
      if (p && p.state === 'lift' && Hs.phase === 'reel') { H.peak = Math.max(H.peak, Math.abs(p.rot)); H.peakPx = Math.max(H.peakPx || 0, Math.abs(Math.sin(p.rot)) * (p.hoist && p.hoist.L ? p.hoist.L : 0)); }
      if (p && p.state === 'lift' && Hs.phase === 'reach') H.reachT = w.time - H.t0;
    }
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      if (mv) mv.on(e, w.time);
      switch (e.type) {
        case 'level': chap = { t0: w.time, rounds: 0, level: e.level, topic: e.topic }; break;
        case 'round': {
          round = { t0: w.time, n: e.n, hints: 0, wrong: 0, surprise: e.surprise, ri: e.round };
          if (w.cur) {
            const s = w.topic + ':' + w.cur.asks.map(sig).join('/');
            if (seen.has(s)) { S.identical++; (S.dups = S.dups || []).push(s); } seen.add(s);
            const ps = w.cur.asks.map(a => sig(a).split('|')[0]);
            if (firstSig === ps[0]) S.sameFirst++; firstSig = ps[ps.length - 1]; S.roundsN++;
            if (e.round === 0) chapPrompts = new Set();
            for (const q of ps) { S.asksN++; if (chapPrompts.has(q)) S.promptRep++; chapPrompts.add(q); }
          }
          if (chap && e.round === 3) {   // the 4th tower was allowed: the world's prediction for its end (same formula as _nextRound)
            const el = w.time - w.levelStartTime, pace = w._chapBlocks ? (el - cfg.introTime) / w._chapBlocks : 0;
            chap.pred4 = el + pace * e.n; chap.at4 = el;
          }
          break;
        }
        case 'ask': ask = { t0: w.time, waited: e.waited || 0, first: null }; if (e.waited) S.gateWait.push(e.waited); break;
        case 'drop': {
          if (ask && ask.first == null) ask.first = w.time - ask.t0;
          if (e.via === 'tap' || e.via === undefined) live[e.pieceId] = { vp: o.vp, t0: w.time, via: e.via || 'drag', peak: 0, right: e.right, open: null, rel: null, land: null, run: 0 };
          break;
        }
        case 'hook': { const H = live[e.pieceId]; if (H) { H.hookT = w.time - H.t0; H.x0 = e.x; } break; }
        case 'hookOpen': {
          const H = live[e.pieceId]; const p = w.pieceById(e.pieceId);
          if (H && H.open == null) { H.open = w.time - H.t0; H.rel = p ? Math.abs(p.rot) : 0; H.run = H.x0 != null ? Math.abs(e.x - H.x0) : 0; H.timeout = H.open >= cfg.hoistMax - 1e-6; }
          break;
        }
        case 'land': { const H = live[e.pieceId]; if (H) { H.land = w.time - H.t0; S.hoists.push(H); delete live[e.pieceId]; } break; }
        case 'wrong': { S.wrong++; if (round) round.wrong++; const H = live[e.pieceId]; if (H) { H.land = w.time - H.t0; S.hoists.push(H); delete live[e.pieceId]; } break; }
        case 'stack': if (ask) { ask.dur = w.time - ask.t0; S.asks.push(ask); ask = null; } break;
        case 'hint': if (round) round.hints++; if (e.idle) S.hintsIdle++; else if (w.askMisses >= 2) S.hintsMiss++; else S.hintsMimo++; break;
        case 'bird': S.birds++; break;
        case 'birdTap': S.birdTaps++; break;
        case 'towerDone': if (round) round.towerDone = w.time - round.t0; break;
        case 'roundDone': if (round) { round.dur = w.time - round.t0; round.stars = e.stars; S.rounds.push(round); } if (chap) chap.rounds++; break;
        case 'talk': if (chap) { chap.talkAt = w.time - chap.t0; if (chap.pred4 != null) chap.real4 = chap.talkAt; chap.lastRoundEnd = S.rounds.length ? S.rounds[S.rounds.length - 1] : null; } break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); } break;
      }
    }
    // a crate stuck on the hook longer than hoistMax + 0.5 s?
    if (Hs && Hs.pieceId && live[Hs.pieceId] && w.time - live[Hs.pieceId].t0 > cfg.hoistMax + 0.5) { S.stuckPiece++; delete live[Hs.pieceId]; }
  }
  S.done = w.state === 'sessionDone'; S.time = w.time; S.stars = w.stars;
  if (d.stats && d.stats.rotPhase) S.rotPhase = d.stats.rotPhase;
  if (d.stats && d.stats.robin != null) S.robinTaps = d.stats.robin;
  if (mv) S.voice = voiceStats(mv.v.items, S.time);
  return S;
}

function voiceStats(items, T) {
  const by = {}, add = (k, st) => { by[k] = by[k] || {}; by[k][st] = (by[k][st] || 0) + 1; };
  let busy = 0, praiseN = 0, praiseClose = 0, lastPraise = -1e9;
  const PRAISE = { praise: 1, towerDone: 1, great: 1, blow: 1, hook: 1, birdTap: 1, talkResult: 1 };
  const pr = { n: 0, heard: 0, cutByStack: 0, cutOther: 0, lost: 0, delay: [], cutFrac: [] };
  for (const it of items) {
    add(it.tag, it.status);
    if (it.start != null) busy += Math.max(0, Math.min((it.end || (it.start + it.dur)), T) - it.start);
    if (PRAISE[it.tag] && it.start != null) { praiseN++; if (it.start - lastPraise < 1.2) praiseClose++; lastPraise = it.start; }
    if (it.tag === 'prompt' && it.meta.ask) {
      pr.n++;
      if (it.start != null) pr.delay.push(it.start - it.t);
      if (it.status === 'done') pr.heard++;
      else if (it.status === 'cut' && (it.by === 'praise' || it.by === 'towerDone')) { pr.cutByStack++; pr.cutFrac.push(it.heard); }
      else if (it.status === 'cut') pr.cutOther++;
      else pr.lost++;
    }
  }
  return { by, busy: busy / T, praiseN, praiseClose, pr, perMin: items.filter(i => i.start != null).length / (T / 60) };
}

function runSlice(pairs) {
  const out = [];
  for (const [age, model] of pairs) for (let k = 0; k < N; k++) {
    out.push(runOne({ age, model, seed: 9000 + k * 37 + age * 11, lang: k % 2 ? 'vi' : 'en', vp: VPS[k % VPS.length], config }));
  }
  return out;
}

/* ---------------------------------------------------------------- report */
const f1 = x => (+x).toFixed(1), f2 = x => (+x).toFixed(2), p0 = x => (+x).toFixed(0), mean = L.mean, pct = L.pct;
function summarize(S) {
  const by = {};
  for (const s of S) (by[s.age + '|' + s.model] = by[s.age + '|' + s.model] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by)) {
    const A = by[k], [age, model] = k.split('|'), done = A.filter(s => s.done);
    const ch = [].concat(...done.map(s => s.chapters)), rd = [].concat(...done.map(s => s.rounds)), hs = [].concat(...A.map(s => s.hoists));
    const taps = hs.filter(h => h.via === 'tap' && h.land != null), sw = taps.filter(h => h.run > 150);
    const cut = ch.filter(c => c.rounds < 4), cutTime = cut.filter(c => c.talkAt > cfgOf().chapterTimeLimit + 2.5);
    const vo = A.map(s => s.voice).filter(Boolean);
    const P = vo.reduce((a, v) => { for (const kk of ['n', 'heard', 'cutByStack', 'cutOther', 'lost']) a[kk] += v.pr[kk]; a.delay.push(...v.pr.delay); return a; }, { n: 0, heard: 0, cutByStack: 0, cutOther: 0, lost: 0, delay: [] });
    const tagSt = (tag, st) => vo.reduce((a, v) => a + ((v.by[tag] || {})[st] || 0), 0), tagN = tag => vo.reduce((a, v) => a + Object.values(v.by[tag] || {}).reduce((x, y) => x + y, 0), 0);
    const r4 = rd.filter(r => r.ri === 3);
    const gw = [].concat(...A.map(s => s.gateWait));
    rows.push({ age: +age, model, n: A.length, done: done.length, nan: A.filter(s => s.nan).length,
      ses: mean(done.map(s => s.time)), sesP90: pct(done.map(s => s.time), 0.9), sesMax: Math.max(0, ...done.map(s => s.time)),
      chap: mean(ch.map(c => c.dur)), chapP90: pct(ch.map(c => c.dur), 0.9), chapMax: Math.max(0, ...ch.map(c => c.dur)),
      cut: ch.length ? 100 * cut.length / ch.length : 0, cutTime: ch.length ? 100 * cutTime.length / ch.length : 0,
      round: mean(rd.map(r => r.dur)), roundP90: pct(rd.map(r => r.dur), 0.9), roundMax: Math.max(0, ...rd.map(r => r.dur)), round4: mean(r4.map(r => r.dur)),
      stuck: rd.filter(r => r.dur > 120).length, stuckHook: A.reduce((a, s) => a + s.stuckPiece, 0),
      hints: rd.length ? mean(rd.map(r => r.hints)) : 0, hintMiss: A.reduce((a, s) => a + s.hintsMiss, 0) / Math.max(1, rd.length), hintIdle: A.reduce((a, s) => a + s.hintsIdle, 0) / Math.max(1, rd.length),
      s3: rd.length ? 100 * rd.filter(r => r.stars === 3).length / rd.length : 0, s2: rd.length ? 100 * rd.filter(r => r.stars === 2).length / rd.length : 0, s1: rd.length ? 100 * rd.filter(r => r.stars === 1).length / rd.length : 0,
      tapLand: mean(taps.map(h => h.land)), tapLandP90: pct(taps.map(h => h.land), 0.9), tapLandMax: Math.max(0, ...taps.map(h => h.land)), tapOpen: mean(taps.map(h => h.open || 0)),
      hoists: taps.length, peak: mean(taps.map(h => h.peak)), peakLong: mean(sw.map(h => h.peak)), longN: sw.length,
      calm: taps.length ? 100 * taps.filter(h => h.peak < 0.05).length / taps.length : 0, calmLong: sw.length ? 100 * sw.filter(h => h.peak < 0.05).length / sw.length : 0,
      wild: taps.length ? 100 * taps.filter(h => h.peak > 0.25).length / taps.length : 0, peakMax: Math.max(0, ...taps.map(h => h.peak)),
      timeout: taps.length ? 100 * taps.filter(h => h.timeout).length / taps.length : 0, relMax: Math.max(0, ...taps.map(h => h.rel || 0)),
      identical: A.reduce((a, s) => a + s.identical, 0), sameFirst: A.reduce((a, s) => a + s.sameFirst, 0), roundsN: A.reduce((a, s) => a + s.roundsN, 0), promptRep: 100 * A.reduce((a, s) => a + s.promptRep, 0) / Math.max(1, A.reduce((a, s) => a + s.asksN, 0)),
      predErr: mean(ch.filter(c => c.real4 != null).map(c => c.pred4 - c.real4)), predN: ch.filter(c => c.real4 != null).length, real4: mean(ch.filter(c => c.real4 != null).map(c => c.real4)),
      gate: gw.length ? mean(gw) : 0, gateN: gw.length, gateMax: gw.length ? Math.max(...gw) : 0,
      birds: A.reduce((a, s) => a + s.birds, 0), birdTaps: A.reduce((a, s) => a + s.birdTaps, 0), robinTaps: A.reduce((a, s) => a + (s.robinTaps || 0), 0),
      rotPhase: model === 'rotator' ? A.reduce((a, s) => { for (const [kk, v] of Object.entries(s.rotPhase || {})) a[kk] = (a[kk] || 0) + v; return a; }, {}) : null,
      pr: P, prDelay: mean(P.delay), prDelayP90: pct(P.delay, 0.9),
      tdHeard: tagSt('towerDone', 'done'), tdN: tagN('towerDone'), tdCut: tagSt('towerDone', 'cut'),
      greatHeard: tagSt('great', 'done'), greatN: tagN('great'), blowHeard: tagSt('blow', 'done'), blowN: tagN('blow'),
      praiseN: vo.reduce((a, v) => a + v.praiseN, 0), praiseClose: vo.reduce((a, v) => a + v.praiseClose, 0),
      busy: mean(vo.map(v => v.busy)), perMin: mean(vo.map(v => v.perMin)),
      dropped: vo.reduce((a, v) => a + Object.values(v.by).reduce((x, b) => x + (b.dropped || 0) + (b.stale || 0), 0), 0), lines: vo.reduce((a, v) => a + Object.values(v.by).reduce((x, b) => x + Object.values(b).reduce((y, z) => y + z, 0), 0), 0),
      byTag: vo.reduce((a, v) => { for (const [tg, b] of Object.entries(v.by)) { a[tg] = a[tg] || {}; for (const [st, c] of Object.entries(b)) a[tg][st] = (a[tg][st] || 0) + c; } return a; }, {})
    });
  }
  rows.sort((a, b) => a.age - b.age || MODELS.indexOf(a.model) - MODELS.indexOf(b.model));
  return rows;
}
function cfgOf() { return Object.assign({}, OT.CONFIG, config); }

let VPH = null;
function tables(rows) {
  let md = '### Time (voice model + ask gate ' + (VOICE ? 'ON' : 'OFF') + ')\n\n| age | model | done/n | session mean/p90/max s | chapter mean/p90/max s | 4th tower cut % (by 80 s limit) | tower mean/p90/max s | 4th tower s | tower >120 s | hook stuck | gate waits (mean/max s) | 4-tower chapters: n / real end s / prediction error s |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const r of rows) md += `| ${r.age} | ${r.model} | ${r.done}/${r.n}${r.nan ? ' **NaN ' + r.nan + '**' : ''} | ${p0(r.ses)} / ${p0(r.sesP90)} / ${p0(r.sesMax)} | ${f1(r.chap)} / ${f1(r.chapP90)} / ${p0(r.chapMax)} | ${p0(r.cut)} (${p0(r.cutTime)}) | ${f1(r.round)} / ${f1(r.roundP90)} / ${p0(r.roundMax)} | ${f1(r.round4)} | ${r.stuck} | ${r.stuckHook} | ${r.gateN} (${f2(r.gate)} / ${f2(r.gateMax)}) | ${r.predN} / ${f1(r.real4)} / ${r.predErr >= 0 ? '+' : ''}${f1(r.predErr)} |\n`;
  md += '\n### Hoist feel (tap sends only)\n\n| age | model | hoists | tap→hookOpen / tap→land mean s | tap→land p90 / max s | peak swing mean rad | long runs >150 px: n / peak mean | barely visible <0.05 rad % (all / long runs) | wild >0.25 rad % | max peak | |φ| at release max | 1.6 s timeout % |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const r of rows) if (r.hoists) md += `| ${r.age} | ${r.model} | ${r.hoists} | ${f2(r.tapOpen)} / ${f2(r.tapLand)} | ${f2(r.tapLandP90)} / ${f2(r.tapLandMax)} | ${f2(r.peak)} | ${r.longN} / ${f2(r.peakLong)} | ${p0(r.calm)} / ${p0(r.calmLong)} | ${f1(r.wild)} | ${f2(r.peakMax)} | ${f2(r.relMax)} | ${f1(r.timeout)} |\n`;
  md += '\n### Help, stars, content\n\n| age | model | hints/tower (2-miss / idle) | ★★★/★★/★ % | identical rounds in a session | next tower opens with the previous tower\'s last ask | asks repeating a prompt already asked in the chapter % | robin shown / tapped (robin taps) |\n|---|---|---|---|---|---|---|---|\n';
  for (const r of rows) md += `| ${r.age} | ${r.model} | ${f2(r.hints)} (${f2(r.hintMiss)} / ${f2(r.hintIdle)}) | ${p0(r.s3)}/${p0(r.s2)}/${p0(r.s1)} | ${r.identical} / ${r.roundsN} | ${r.sameFirst} | ${p0(r.promptRep)} | ${r.birds} / ${r.birdTaps}${r.robinTaps ? ' (' + r.robinTaps + ')' : ''} |\n`;
  if (VOICE) {
    md += '\n### Speech load (model of main.js + OT.Voice)\n\n| age | model | prompts | fully heard % | cut by own answer (stack) % | cut other % | dropped/stale % | prompt start delay mean / p90 s | final count (towerDone) heard / cut / n | "great" heard/n | super-hop line heard/n | praise lines < 1.2 s apart | lines/min | Mimo talking % | lines dropped+stale |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
    for (const r of rows) { const P = r.pr, q = x => P.n ? p0(100 * x / P.n) : '–';
      md += `| ${r.age} | ${r.model} | ${P.n} | ${q(P.heard)} | ${q(P.cutByStack)} | ${q(P.cutOther)} | ${q(P.lost)} | ${f2(r.prDelay)} / ${f2(r.prDelayP90)} | ${r.tdHeard} / ${r.tdCut} / ${r.tdN} | ${r.greatHeard}/${r.greatN} | ${r.blowHeard}/${r.blowN} | ${r.praiseClose}/${r.praiseN} | ${f1(r.perMin)} | ${p0(100 * r.busy)} | ${r.dropped}/${r.lines} |\n`; }
  }
  if (VPH) {
    md += '\n### Hoist swing by viewport (typical + bots, tap sends)\n\n| viewport | hoists | run px mean | peak rad mean / p90 | peak sideways crate travel px mean / p10 / p90 | <0.05 rad % | crate moves < 15 px % | >0.25 rad % |\n|---|---|---|---|---|---|---|---|\n';
    for (const [v, H] of Object.entries(VPH)) { const pk = H.map(h => h.peak), px = H.map(h => h.peakPx || 0);
      md += `| ${v} | ${H.length} | ${p0(mean(H.map(h => h.run)))} | ${f2(mean(pk))} / ${f2(pct(pk, 0.9))} | ${p0(mean(px))} / ${p0(pct(px, 0.1))} / ${p0(pct(px, 0.9))} | ${p0(100 * pk.filter(x => x < 0.05).length / H.length)} | ${p0(100 * px.filter(x => x < 15).length / H.length)} | ${f1(100 * pk.filter(x => x > 0.25).length / H.length)} |\n`; }
  }
  const rot = rows.filter(r => r.rotPhase);
  if (rot.length) md += '\n### Rotations (rotator)\n\n' + rot.map(r => `- age ${r.age}: ${r.done}/${r.n} done, NaN ${r.nan}, hook stuck ${r.stuckHook}, rotated in: ${Object.entries(r.rotPhase).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', ')}`).join('\n') + '\n';
  return md;
}

module.exports = { runOne, summarize, tables, MainVoice, VoiceSim, setVPH: v => { VPH = v; } };
if (require.main !== module) { /* library */ } else if (args.includes('--worker')) {
  process.on('message', m => { process.send(runSlice(m.pairs), () => process.exit(0)); });
} else {
  const t0 = Date.now(), slices = [];
  for (let j = 0; j < JOBS; j++) slices.push([]);
  const pairs = []; for (const a of AGES) for (const m of MODELS) pairs.push([a, m]);
  pairs.forEach((pm, i) => slices[i % JOBS].push(pm));
  Promise.all(slices.filter(s => s.length).map(sl => new Promise((res, rej) => {
    const c = fork(__filename, [...args, '--worker']), parts = [];
    c.on('message', r => parts.push(...r));
    c.on('exit', code => (code ? rej(new Error('worker ' + code)) : res(parts)));
    c.send({ pairs: sl });
  }))).then(parts => {
    const S = [].concat(...parts), rows = summarize(S);
    VPH = {}; for (const s of S) if (s.model === 'typical' || s.model.startsWith('bot')) for (const h of s.hoists) if (h.via === 'tap' && h.land != null) (VPH[h.vp] = VPH[h.vp] || []).push(h);
    const md = `## hs_pt4 "${TAG}" — ${S.length} sessions (${N} per age × model)${Object.keys(config).length ? ' · config ' + JSON.stringify(config) : ''}${BLOCKS ? ' · blocks ' + JSON.stringify(BLOCKS) : ''}${VOPT.length ? ' · voice ' + VOPT.join(',') : ''}\n\n` + tables(rows) +
      `\n_${((Date.now() - t0) / 1000).toFixed(0)} s wall · tests/sim/hs_pt4.js_\n`;
    const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'pt4_' + TAG + '.json'), JSON.stringify(rows.map(r => Object.assign({}, r, { pr: Object.assign({}, r.pr, { delay: undefined }) })), null, 1));
    fs.writeFileSync(path.join(out, 'pt4_' + TAG + '.md'), md);
    console.log(md);
  });
}
