#!/usr/bin/env node
// Pudi's Peekaboo Bakery — HIGH-SPEED headless playtest with child models (report-only; never edits game/js).
//   node tests/sim/hs_playtest.js [--n 120] [--ages 3,4,5,6,7] [--models typical,slow3,...] [--config '{…}'] [--jobs 2] [--tag name]
// Every session is simulated at full speed through the real input API (a tap = press + lift; a swipe = press, touchmove
// events along a wobbly path, lift; 1/30 s frames). Models (tests/sim/lib.js): typical, slow3 (slow 3-year-old), perfect,
// tapper (random presses / slides anywhere), swiper (strums the whole row, never aims), spammer (6 presses/s), absent
// (never touches), bot<skill> (PB.Bot).
// Output: markdown tables on stdout + tests/sim/out/hs_<tag>.md + .json (the whole out/ folder is git-ignored).
// Targets: typical age 3–4 chapter 60–100 s, session ≤ 8 min (p90); 0 stuck rounds (> 120 s) for an engaged model, 0 stuck
// states (no progress for 200 s) for any model, 0 NaN, 0 pots off screen, never more than floor(n/2) open friends hidden;
// every 2 wrong rings in a row (no right answer between) got a hint (unless within the 6 s cooldown).
// Peekaboo probes: how long the asked friend is hidden while the step is open (the child must wait), knocks on hidden pots,
// "ducked as the child reached" (the model decides on a friend it SEES up, the finger lands U(reach) s later: was it gone?),
// the rhythm's liveliness (rhythm ducks per minute of play, % of play time with ≥ 1 open friend down, rounds with no duck).
// Models added for the bakery: impatient (taps the first friend that pops, does not wait for the prompt), hidden (knocks on
// hidden pots half the time), slow3 now reaches 1.5–3 s after it decided.
// --proto '{"warmRhythm":1}' plays the rhythm in the warm-up round too; '{"warmGentle":1}' only distractors duck in the warm-up.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 120), config = JSON.parse(get('config', '{}')), proto = JSON.parse(get('proto', '{}'));
const ALL = 'typical,slow3,impatient,hidden,perfect,tapper,swiper,spammer,beam,rim,lapse,bot0.5,bot0.8,bot1,absent';
const PROMPT_S = +get('prompt', 2.5);   // ≈ how long "Beat the big drum three times!" takes to say (iOS, rate 0.9)
const QUIET = m => m === 'absent' || m === 'frozen';
const MODELS = get('models', ALL).split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);

function finiteWorld(w) {
  if (![w.cymbal.tilt, w.stars, w.pudi.hop].every(Number.isFinite)) return false;
  if (w.card && ![w.card.x, w.card.y, w.card.pop].every(Number.isFinite)) return false;
  if (!Number.isFinite(w.wind)) return false;
  return w.drums.every(c => Number.isFinite(c.cx) && Number.isFinite(c.cy) && Number.isFinite(c.hop) && Number.isFinite(c.sq) && Number.isFinite(c.tilt) && Number.isFinite(c.dent) && Number.isFinite(c.padY) &&
      Number.isFinite(c.up) && c.up >= 0 && c.up < 1.3 && Number.isFinite(c.spin) && Number.isFinite(c.potGlow)) &&
    w.lanterns.every(l => Number.isFinite(l.swing) && Number.isFinite(l.lit)) && w.notes.every(n => Number.isFinite(n.x) && Number.isFinite(n.y)) &&
    w.fireflies.every(f => Number.isFinite(f.x) && Number.isFinite(f.y));
}

function runOne(o) {
  const w = L.mkWorld(o);
  const d = L.makeModel(o.model, w, o.age, o.seed + 1);
  const quiet = QUIET(o.model);
  const S = { model: o.model, age: o.age, done: false, nan: false, time: 0, stuckState: false, rounds: [], chapters: [], talks: 0, talkRight: 0, talkAuto: 0,
    miss2NoHint: 0, offScreen: 0, splashMiss: 0, overHid: 0, waits: [], peekTaps: 0, leapMax: 0, wxBad: 0, maxWind: 0, maxLantern: 0, topics: null, idles: [], maxDrums: 0, keys: [], repKey: 0, maxSwing: 0, beatCounts: 0, beatBrush: 0, beatNudges: 0, beatSteps: [], asks: 0, repAns: 0, firsts: 0, repFirst: 0, nudgeAt: [],
    // ice-band FX probes: the asked drum's displacement from rest at the ask and while interactive; lanterns + weather per mood
    pk: { playT: 0, warmT: 0, downT: 0, warmDownT: 0, ducks: 0, warmDucks: 0, pops: 0, roundsNoDuck: 0, rounds: 0 },
    floe: { askDisp: [], askDispR: [], askDent: [], winMax: [], winSpeed: [], playFrac: 0, playN: 0 },
    wxm: [0, 1, 2, 3].map(() => ({ frames: 0, capHits: 0, over03: 0, over02: 0, maxSwing: 0, maxV: 0, turns: 0, maxP: 0, maxDrops: 0, maxRings: 0, sumRings: 0, atCap: 0, sumP: 0 })) };
  let wIdx = 0, stepW = null; const prevSw = {}, wrongAt = {};
  // the weather runs beside the world as in main.js: setWeather at each chapter, world.setWind(ambient.wind) every frame
  const wx = new L.PB.Weather({ width: w.layout.W, height: w.layout.H, groundY: w.layout.groundY, seed: o.seed + 7 });
  w.newSession();
  const dt = 1 / 30, cap = o.cap || (quiet ? 600 : 1800);
  let R = null, chap = null, t = 0, lastChange = 0, sig = '', B = null, prevAns = null, lastRoundAns = null;
  const closeB = () => { if (B) S.beatSteps.push(B); B = null; };
  const closeStep = () => { if (R && R.stepWrong >= 2 && R.stepHint === 0) S.miss2NoHint++; if (R) { R.stepWrong = 0; R.stepHint = 0; } };
  while (w.state !== 'sessionDone' && t < cap) {
    d.step(dt); wx.update(dt); w.setWind(wx.ambient.wind); w.update(dt); t += dt;
    if (!finiteWorld(w)) { S.nan = true; break; }
    if (!(wx.ambient.wind >= 0 && wx.ambient.wind <= 1) || wx.particles.length > 120 || !wx.particles.every(p => Number.isFinite(p.x) && Number.isFinite(p.y))) S.wxBad++;
    S.maxWind = Math.max(S.maxWind, wx.ambient.wind);
    { // lanterns + weather per mood
      const M = S.wxm[wIdx], cap = w.cfg.lanternSwingMax; M.frames++;
      for (const l of w.lanterns) { const a = Math.abs(l.swing); M.maxSwing = Math.max(M.maxSwing, a); M.maxV = Math.max(M.maxV, Math.abs(l.vswing)); if (a > 0.3) M.over03++; if (a > 0.2) M.over02++;
        const k = w.lanterns.indexOf(l), ps = prevSw[k]; if (ps && a >= cap - 1e-3 && ps.a < cap - 1e-3) M.capHits++; if (ps && Math.sign(l.vswing) !== Math.sign(ps.v) && l.vswing !== 0) M.turns++; prevSw[k] = { a, v: l.vswing }; }
      M.overDen = (M.overDen || 0) + w.lanterns.length;
      const np = wx.particles.length; let drops = 0, rings = 0; for (const p of wx.particles) { if (p.type === 'drop' && p.kind !== 'drip') drops++; if (p.kind === 'ring') rings++; }
      M.maxP = Math.max(M.maxP, np); M.sumP += np; M.maxDrops = Math.max(M.maxDrops, drops); M.maxRings = Math.max(M.maxRings, rings); M.sumRings += rings; if (np >= 120) M.atCap++;
    }
    { // peekaboo: is the asked friend hidden while the step is open (the child has to wait)? the hidden cap
      if (w.interactive) { const a = w.answer(); if (a && a.wait && stepW) stepW.wait += dt; }
      const open = w.drums.filter(c => c.state === 'stand' && !c.done), down = open.filter(c => c.pk === 'hidden' || c.pk === 'duck').length;
      if (w.state === 'round' && down > Math.floor(open.length / 2)) S.overHid++;
      if (w.state === 'round' && w.phase === 'play') {
        const anyDown = open.some(c => c.pk !== 'up' && c.pk !== 'rise' && c.pk !== 'leap');
        if (w.round === 0) { S.pk.warmT += dt; if (anyDown) S.pk.warmDownT += dt; } else { S.pk.playT += dt; if (anyDown) S.pk.downT += dt; }
      }
    }
    for (const l of w.lanterns) S.maxLantern = Math.max(S.maxLantern, Math.abs(l.swing));
    const Lw = w.layout;
    for (const c of w.drums) {   // a standing drum (+ its cushion) must be fully on screen (enter falls from above, out floats away)
      if (c.state !== 'stand') continue;
      const sw = Math.max(c.cushionW, c.shelfW || 0);
      if (c.y - c.bh - (c.spin ? 0.3 * c.size : 0) < 0 || c.padY + c.cushionH > Lw.H || c.padX - sw / 2 < 0 || c.padX + sw / 2 > Lw.W) S.offScreen++;
      S.maxSwing = Math.max(S.maxSwing, c.hop); S.leapMax = Math.max(S.leapMax, c.hop);
    }
    S.maxDrums = Math.max(S.maxDrums, w.drums.length);
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.step + ':' + w.drums.filter(c => c.done).length + ':' + (w.card ? w.card.lit : '');
    if (s2 !== sig) { sig = s2; lastChange = t; } else if (!quiet && t - lastChange > 200) { S.stuckState = s2; break; }
    const evs = w.drainEvents();
    if (evs.some(e => e.type === 'splash')) S.splashMiss++;   // the bakery has no splash events
    for (const e of evs) {
      if (e.type === 'level') { wx.setWeather(e.weather != null ? e.weather : e.level); wIdx = (e.weather != null ? e.weather : e.level) % 4; }
      if (e.type === 'ask') { if (stepW) S.waits.push(stepW.wait); stepW = { wait: 0 }; }
      if (e.type === 'roundDone' && stepW) { S.waits.push(stepW.wait); stepW = null; }
      if (e.type === 'peekTap') S.peekTaps++;
      if (e.type === 'wrong') wrongAt[e.id] = w.time;
      if (e.type === 'peekDown' && w.state === 'round' && w.phase === 'play') {
        const c = w.drumById(e.id);
        if (c && !c.done && !(w.time - (wrongAt[e.id] || -9) < 2.5)) { if (w.round === 0) S.pk.warmDucks++; else S.pk.ducks++; if (R) R.ducks = (R.ducks || 0) + 1; }
      }
      if (e.type === 'peekUp' && !e.quick && w.state === 'round' && w.phase === 'play') S.pk.pops++;
      if (e.type === 'leap' || e.type === 'land') wx.addDust(e.x, e.y, 4);
      if (d.onEvent) d.onEvent(e);
      switch (e.type) {
        case 'session': S.topics = e.levels; break;
        case 'level': chap = { topic: e.topic, t0: w.time, rounds: 0, level: e.level, stars: 0 }; break;
        case 'round':
          R = { topic: w.topic, ri: e.round, t0: w.time, steps: e.steps, drums: e.drums, wrong: 0, brush: 0, soft: 0, right: 0, assist: 0, hintMiss: 0, hintIdle: 0, idle: 0,
            surprise: e.surprise, surpriseTap: 0, firstAsk: 0, playT: 0, lastProg: w.time, maxGap: 0, stepWrong: 0, stepHint: 0, level: w.level, firstAskT: 0, songT0: 0, songAuto: false, songStart: 0 };
          if (S.keys.includes(e.key)) S.repKey++; S.keys.push(e.key); break;
        case 'ask':
          closeB(); S.asks++;
          { const a = w.topic + ':' + e.nameValue; if (a === prevAns) S.repAns++; if (e.first) { S.firsts++; if (a === lastRoundAns) S.repFirst++; } prevAns = a; }
          if (e.mode === 'beat') B = { askT: w.time, n: e.need, counted: 0, early: 0, fast: 0, over: 0, doneT: -1, nudges: [], lastCount: w.time, hints: 0, assist: 0, age: o.age };
          if (R) { closeStep(); if (e.first) { R.firstAsk = w.time; R.firstAskT = w.time - R.t0; R.lastProg = w.time; } } break;
        case 'wrong': if (R) { R.wrong++; R.stepWrong++; } break;
        case 'count': if (e.beat) { S.beatCounts++; if (B) { B.counted++; B.lastCount = w.time; if (w.time - B.askT < (o.promptS || PROMPT_S)) B.early++; } } break;
        case 'ring': if (R && e.brush) R.brush++; if (e.beat && e.brush) S.beatBrush++;
          if (B && B.doneT < 0 && e.beat && e.brush && e.listen) B.listen = (B.listen || 0) + 1; else if (B && B.doneT < 0 && e.beat && e.brush) B.fast++; else if (B && B.doneT >= 0) B.over++; break;
        case 'beatNudge': if (R) R.idle++; S.beatNudges++; if (B) B.nudges.push(+(w.time - B.lastCount).toFixed(2)); if (quiet) S.nudgeAt.push(+(w.time - (B ? B.lastCount : 0)).toFixed(1)); break;
        case 'soft': if (R) R.soft++; break;
        case 'assist': if (R) R.assist++; if (B) B.assist++; break;
        case 'right': if (B && e.beat) B.doneT = w.time;
          if (R) { R.right++; R.maxGap = Math.max(R.maxGap, w.time - R.lastProg); R.lastProg = w.time; R.stepWrong = 0; R.stepHint = 0; } break;
        case 'idle': if (R) R.idle++; if (quiet) S.idles.push(+(w.time).toFixed(1)); break;
        case 'hint': if (B && B.doneT < 0) B.hints++;
          if (R) { if (e.idle) R.hintIdle++; else R.hintMiss++; R.stepHint++; } break;
        case 'lambTap': case 'birdTap': case 'fireflyTap': if (R) R.surpriseTap++; break;
        case 'lamb': case 'bird': case 'fireflies': if (R) { R.surpriseShown = (R.surpriseShown || 0) + 1; R.surpriseAt = w.time - R.firstAsk; } break;
        case 'songAsk': closeB(); break;
        case 'roundDone': lastRoundAns = prevAns; if (R) { closeStep(); R.stars = e.stars; R.playT = w.time - R.firstAsk; R.songT0 = w.time; } break;
        case 'songNote': if (R && e.i === 0) R.songStart = w.time - R.songT0; break;
        case 'songDone': if (R) R.songAuto = e.auto; break;
        case 'drumsOut':
          if (R) { R.dur = w.time - R.t0; S.rounds.push(R); if (R.ri > 0) { S.pk.rounds++; if (!R.ducks) S.pk.roundsNoDuck++; } if (chap) { chap.rounds++; chap.stars += R.stars; } }
          R = null; break;
        case 'talk': S.talks++; break;
        case 'talkResult': if (e.correct) S.talkRight++; if (e.auto) S.talkAuto++; break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; chap.cut = chap.rounds < 4; S.chapters.push(chap); } chap = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
  }
  closeB(); S.time = w.time; S.kid = d.stats || {};
  if (d.flushIntent) {   // gesture fairness: did the judged drum equal the aimed one?
    d.flushIntent();
    const F = {};
    for (const it of d.intents) {
      const k = it.kind, f = F[k] = F[k] || { n: 0, same: 0, other: 0, none: 0, assisted: 0, unfair: 0, aimRight: 0 };
      f.n++; if (it.want === it.id) f.aimRight++;
      if (it.assisted) f.assisted++;
      else if (it.judged === undefined) f.none++;
      else if (it.judged === it.id) f.same++; else f.other++;
      if (it.unfairMiss && !it.assisted) f.unfair++;
    }
    S.fair = F;
  }
  return S;
}

function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [], topicRows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|');
    const rounds = ss.flatMap(s => s.rounds), chaps = ss.flatMap(s => s.chapters), done = ss.filter(s => s.done), nR = Math.max(1, rounds.length);
    const st = [3, 2, 1].map(n => rounds.filter(r => r.stars === n).length / nR * 100);
    const m = f => L.mean(rounds.map(f));
    rows.push({ model, age: +age, n: ss.length, nRounds: rounds.length, wrongTot: rounds.reduce((a, r) => a + r.wrong, 0), done: done.length / ss.length * 100,
      sess: L.mean(done.map(s => s.time)) / 60, sessP90: L.pct(done.map(s => s.time), 0.9) / 60,
      chap: L.mean(chaps.map(c => c.dur)), chapP10: L.pct(chaps.map(c => c.dur), 0.1), chapP90: L.pct(chaps.map(c => c.dur), 0.9),
      cut: chaps.filter(c => c.cut).length / Math.max(1, chaps.length) * 100,
      round: m(r => r.dur), roundP90: L.pct(rounds.map(r => r.dur), 0.9), play: m(r => r.playT),
      stuck: rounds.filter(r => r.dur > 120).length, maxRound: Math.max(0, ...rounds.map(r => r.dur)),
      gap60: rounds.filter(r => r.maxGap > 60).length, maxGap: Math.max(0, ...rounds.map(r => r.maxGap)),
      st3: st[0], st2: st[1], st1: st[2], wrong: m(r => r.wrong), brush: m(r => r.brush), soft: m(r => r.soft), assist: m(r => r.assist),
      assistR: rounds.filter(r => r.assist > 0).length / nR * 100,
      hintMiss: m(r => r.hintMiss), hintIdle: m(r => r.hintIdle), idle: m(r => r.idle),
      hintRounds: rounds.filter(r => r.hintMiss + r.hintIdle > 0).length / nR * 100,
      songAuto: rounds.filter(r => r.songAuto).length / nR * 100, songStart: m(r => r.songStart),
      talkRight: ss.reduce((a, s) => a + s.talkRight, 0) / Math.max(1, ss.reduce((a, s) => a + s.talks, 0)) * 100,
      talkAuto: ss.reduce((a, s) => a + s.talkAuto, 0) / Math.max(1, ss.reduce((a, s) => a + s.talks, 0)) * 100,
      nan: ss.filter(s => s.nan).length, stuckState: ss.filter(s => s.stuckState).length, off: ss.reduce((a, s) => a + s.offScreen, 0),
      splashMiss: ss.reduce((a, s) => a + s.splashMiss, 0), wxBad: ss.reduce((a, s) => a + s.wxBad, 0),
      maxWind: Math.max(...ss.map(s => s.maxWind)), maxLantern: Math.max(...ss.map(s => s.maxLantern)),
      m2: ss.reduce((a, s) => a + s.miss2NoHint, 0), maxDrums: Math.max(...ss.map(s => s.maxDrums)), maxSwing: Math.max(...ss.map(s => s.maxSwing)),
      beatCounts: ss.reduce((a, s) => a + s.beatCounts, 0), beatBrush: ss.reduce((a, s) => a + s.beatBrush, 0), beatNudges: ss.reduce((a, s) => a + s.beatNudges, 0),
      idles: QUIET(model) ? (ss[0].idles || []).slice(0, 6).join(' ') : '',
      repKey: ss.reduce((a, s) => a + s.repKey, 0) / nR * 100,
      surpriseTap: rounds.filter(r => r.surprise).length ? rounds.filter(r => r.surprise && r.surpriseTap).length / rounds.filter(r => r.surprise).length * 100 : 0,
      firstAsk: m(r => r.firstAskT),
      beat: (() => { const bs = ss.flatMap(s => s.beatSteps || []), done = bs.filter(b => b.doneT >= 0), nB = Math.max(1, bs.length), cnt = bs.reduce((a, b) => a + b.counted, 0), fast = bs.reduce((a, b) => a + b.fast, 0), lis = bs.reduce((a, b) => a + (b.listen || 0), 0);
        const first = bs.filter(b => b.nudges.length).map(b => b.nudges[0]);
        return { n: bs.length, dur: L.mean(done.map(b => b.doneT - b.askT)), durP90: L.pct(done.map(b => b.doneT - b.askT), 0.9),
          preDone: done.filter(b => b.doneT - b.askT < PROMPT_S).length / Math.max(1, done.length) * 100, early: bs.reduce((a, b) => a + b.early, 0) / Math.max(1, cnt) * 100,
          ignored: (fast + lis) / Math.max(1, fast + cnt + lis) * 100, lis: lis / Math.max(1, fast + cnt + lis) * 100, over: L.mean(bs.map(b => b.over)), over3: bs.filter(b => b.over >= 3).length / nB * 100,
          nudgeSteps: bs.filter(b => b.nudges.length).length / nB * 100, nudges: L.mean(bs.map(b => b.nudges.length)), nudgeLat: L.mean(first),
          hintSteps: bs.filter(b => b.hints).length / nB * 100, assistSteps: bs.filter(b => b.assist).length / nB * 100,
          nudgeAt: (ss.find(s => (s.nudgeAt || []).length) || {}).nudgeAt || [] }; })(),
      repAns: ss.reduce((a, s) => a + (s.repAns || 0), 0) / Math.max(1, ss.reduce((a, s) => a + (s.asks || 0), 0)) * 100,
      repFirst: ss.reduce((a, s) => a + (s.repFirst || 0), 0) / Math.max(1, ss.reduce((a, s) => a + (s.firsts || 0), 0)) * 100, overhead: m(r => r.dur - r.playT),
      fair: (() => { const F = {}; for (const s of ss) for (const k of Object.keys(s.fair || {})) { const a = F[k] = F[k] || { n: 0, same: 0, other: 0, none: 0, assisted: 0, unfair: 0, aimRight: 0 }; for (const q of Object.keys(a)) a[q] += s.fair[k][q]; } return F; })(),
      floe: (() => { const F = ss.map(s => s.floe).filter(Boolean), cat = k => F.flatMap(f => f[k]);
        return { n: cat('askDisp').length, disp: L.mean(cat('askDisp')), dispP99: L.pct(cat('askDisp'), 0.99), dispMax: Math.max(0, ...cat('askDisp')), dispR: L.pct(cat('askDispR'), 0.99), dent: L.pct(cat('askDent'), 0.99),
          win: L.pct(cat('winMax'), 0.99), speed: L.mean(cat('winSpeed')), speedP99: L.pct(cat('winSpeed'), 0.99), playFrac: F.reduce((a, f) => a + f.playFrac, 0) / Math.max(1, F.reduce((a, f) => a + f.playN, 0)) * 100 }; })(),
      wxm: [0, 1, 2, 3].map(i => { const M = ss.map(s => s.wxm && s.wxm[i]).filter(Boolean), fr = M.reduce((a, m) => a + m.frames, 0), den = M.reduce((a, m) => a + (m.overDen || 0), 0), sec = fr / 30;
        return { sec, capPerMin: M.reduce((a, m) => a + m.capHits, 0) / Math.max(1e-9, sec / 60), over03: M.reduce((a, m) => a + m.over03, 0) / Math.max(1, den) * 100, over02: M.reduce((a, m) => a + m.over02, 0) / Math.max(1, den) * 100,
          maxSwing: Math.max(0, ...M.map(m => m.maxSwing)), maxV: Math.max(0, ...M.map(m => m.maxV)), turnsHz: M.reduce((a, m) => a + m.turns, 0) / Math.max(1, den / 30) / 2,
          maxP: Math.max(0, ...M.map(m => m.maxP)), meanP: M.reduce((a, m) => a + m.sumP, 0) / Math.max(1, fr), maxDrops: Math.max(0, ...M.map(m => m.maxDrops)), maxRings: Math.max(0, ...M.map(m => m.maxRings)),
          meanRings: M.reduce((a, m) => a + m.sumRings, 0) / Math.max(1, fr), atCap: M.reduce((a, m) => a + m.atCap, 0) / Math.max(1, fr) * 100 }; }),
      st3cap: rounds.filter(r => r.stars === 3 && !r.assist).length / nR * 100,
      overHid: ss.reduce((a, s) => a + (s.overHid || 0), 0), leapMax: Math.max(0, ...ss.map(s => s.leapMax || 0)),
      wait: (() => { const W = ss.flatMap(s => s.waits || []); return { n: W.length, mean: L.mean(W), p90: L.pct(W, 0.9), max: Math.max(0, ...W), any: W.filter(x => x > 0.05).length / Math.max(1, W.length) * 100 }; })(),
      peekTaps: ss.reduce((a, s) => a + (s.peekTaps || 0), 0) / nR,
      pk: (() => { const A = {}; for (const s of ss) for (const k of Object.keys(s.pk || {})) A[k] = (A[k] || 0) + s.pk[k]; return A; })(),
      kid: (() => { const A = {}; for (const s of ss) for (const k of Object.keys(s.kid || {})) if (typeof s.kid[k] === 'number') A[k] = (A[k] || 0) + s.kid[k]; return A; })(),
      surpShown: rounds.filter(r => r.surpriseShown).length / nR * 100, surpPerChap: rounds.filter(r => r.surpriseShown).length / Math.max(1, chaps.length),
      surpAt: L.mean(rounds.filter(r => r.surpriseShown).map(r => r.surpriseAt)), surpPlayT: L.mean(rounds.filter(r => r.surpriseShown).map(r => r.playT)),
      surpMissed: rounds.filter(r => r.surpriseShown && !r.surpriseTap).length / Math.max(1, rounds.filter(r => r.surpriseShown).length) * 100,
      ch: [0, 1, 2, 3].map(i => { const cs = chaps.filter(c => c.level === i), rs = rounds.filter(r => r.level === i); return { dur: L.mean(cs.map(c => c.dur)), p90: L.pct(cs.map(c => c.dur), 0.9), st3: rs.filter(r => r.stars === 3).length / Math.max(1, rs.length) * 100, wrong: L.mean(rs.map(r => r.wrong)), cut: cs.filter(c => c.cut).length / Math.max(1, cs.length) * 100 }; }) });
    if (model === 'typical' || model === 'slow3') {
      const tp = {};
      for (const c of chaps) (tp[c.topic] = tp[c.topic] || []).push(c.dur);
      for (const t of Object.keys(tp)) topicRows.push({ model, age: +age, topic: t, n: tp[t].length, mean: L.mean(tp[t]), p90: L.pct(tp[t], 0.9),
        round: L.mean(rounds.filter(r => r.topic === t).map(r => r.dur)), drums: L.mean(rounds.filter(r => r.topic === t).map(r => r.drums)),
        wrong: L.mean(rounds.filter(r => r.topic === t).map(r => r.wrong)), st3: rounds.filter(r => r.topic === t && r.stars === 3).length / Math.max(1, rounds.filter(r => r.topic === t).length) * 100,
        hint: rounds.filter(r => r.topic === t && r.hintMiss + r.hintIdle > 0).length / Math.max(1, rounds.filter(r => r.topic === t).length) * 100 });
    }
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
  topicRows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age || a.topic.localeCompare(b.topic));
  return { rows, topicRows };
}

function table(rows, topicRows) {
  const f = L.f1, out = [];
  out.push('| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | play s | rounds > 120 s (max s) | no right note > 60 s (max gap s) | stars 3/2/1 % | wrong / brush / soft per round | assist rounds % | hints miss/idle per round (rounds with a hint %) | idle/round | song auto % (1st note s) | talk right % (auto %) | NaN / stuck / off / 2-wrong-no-hint | max drums / max hop px | beats counted / fast (brush) / nudges |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.n} | ${f(r.done)} | ${f(r.sess)} (${f(r.sessP90)}) | ${f(r.chap)} [${f(r.chapP10)}–${f(r.chapP90)}] | ${f(r.cut)} | ${f(r.round)} (${f(r.roundP90)}) | ${f(r.play)} | ${r.stuck} (${f(r.maxRound)}) | ${r.gap60} (${f(r.maxGap)}) | ${f(r.st3)}/${f(r.st2)}/${f(r.st1)} | ${r.wrong.toFixed(2)} / ${r.brush.toFixed(2)} / ${r.soft.toFixed(2)} | ${f(r.assistR)} | ${r.hintMiss.toFixed(2)}/${r.hintIdle.toFixed(2)} (${f(r.hintRounds)}) | ${r.idle.toFixed(2)} | ${f(r.songAuto)} (${f(r.songStart)}) | ${f(r.talkRight)} (${f(r.talkAuto)}) | ${r.nan} / ${r.stuckState} / ${r.off} / ${r.m2}${r.idles ? ' · idle at ' + r.idles : ''} | ${r.maxDrums} / ${r.maxSwing.toFixed(1)} | ${r.beatCounts} / ${r.beatBrush} / ${r.beatNudges} |`);
  out.push('', '| model | age | repeated set % | surprise tapped % | per-round overhead s (first ask s) | ch1 s / 3★% / wrong | ch2 | ch3 | ch4 |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) if (r.model !== 'absent') out.push(`| ${r.model} | ${r.age} | ${f(r.repKey)} | ${f(r.surpriseTap)} | ${f(r.overhead)} (${f(r.firstAsk)}) | ` + r.ch.map(c => `${f(c.dur)} (p90 ${f(c.p90)}, cut ${f(c.cut)}%) / ${f(c.st3)} / ${c.wrong.toFixed(2)}`).join(' | ') + ' |');
  out.push('', '| model | age | topic | chapters | mean s | p90 s | round s | drums | wrong / round | 3★ % | hint rounds % |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const t of topicRows) out.push(`| ${t.model} | ${t.age} | ${t.topic} | ${t.n} | ${f(t.mean)} | ${f(t.p90)} | ${f(t.round)} | ${f(t.drums)} | ${t.wrong.toFixed(2)} | ${f(t.st3)} | ${f(t.hint)} |`);
  out.push('', '**Gesture fairness** (aimed gestures of the child models: was the JUDGED drum the one the finger aimed at?). sloppy = a swipe that starts 1.4–2.2 r beside the drum. unfair misses = aimed at the RIGHT drum but another was judged wrong.', '',
    '| model | age | kind | n | judged = aimed % | judged another % | no contact % | assisted % | unfair misses / 100 rounds | share of all wrong % |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) for (const k of Object.keys(r.fair || {}).sort()) { const a = r.fair[k], nR = r.n ? r.nRounds : 1;
    out.push(`| ${r.model} | ${r.age} | ${k} | ${a.n} | ${f(a.same / a.n * 100)} | ${f(a.other / a.n * 100)} | ${f(a.none / a.n * 100)} | ${f(a.assisted / a.n * 100)} | ${f(a.unfair / r.nRounds * 100)} | ${f(a.unfair / Math.max(1, r.wrongTot) * 100)} |`); }
  out.push('', '| model | age | 3★ % now | 3★ % if an assisted round is capped at 2★ |', '|---|---|---|---|');
  for (const r of rows) if (r.model !== 'absent') out.push(`| ${r.model} | ${r.age} | ${f(r.st3)} | ${f(r.st3cap)} |`);
  out.push('', '| model | age | surprise rounds % | surprises / chapter | appears s after 1st ask | play s of those rounds | shown but not tapped % |', '|---|---|---|---|---|---|---|');
  for (const r of rows) if (r.model !== 'absent') out.push(`| ${r.model} | ${r.age} | ${f(r.surpShown)} | ${r.surpPerChap.toFixed(2)} | ${f(r.surpAt)} | ${f(r.surpPlayT)} | ${f(r.surpMissed)} |`);
  out.push('', '**Peekaboo** (wait = seconds per step the asked friend was hidden / peeking / ducking while the step was open: the child had to wait; knocks = taps on hidden pots per round, neutral; hidden cap faults = frames with more than floor(n/2) open friends down)', '',
    '| model | age | steps | wait s mean / p90 / max | steps with a wait % | knocks / round | hidden cap faults | max leap px |', '|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.wait.n} | ${r.wait.mean.toFixed(2)} / ${r.wait.p90.toFixed(2)} / ${r.wait.max.toFixed(2)} | ${f(r.wait.any)} | ${r.peekTaps.toFixed(2)} | ${r.overHid} | ${r.leapMax.toFixed(0)} |`);
  out.push('', '**Peekaboo rhythm & reach** (ducks/min = rhythm ducks (not wrong / found) per minute of play, rounds 2–4; down % = play time with ≥ 1 open friend hidden / peeking / ducking; warm-up = round 1 of each chapter; reach gone = the child decided on a friend it saw UP and it was down (< tapUpMin) when the finger landed → the touch became a knock; mid-duck = caught while ducking, still judged)', '',
    '| model | age | ducks / min (pops / min) | down % of play | rounds 2–4 with no duck % | warm-up ducks / min (down %) | aimed at an up friend | reach gone % (asked friend %) | mid-duck % (asked %) | hidden-pot knocks | pop chases |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) { const P = r.pk || {}, K = r.kid || {}, pm = P.playT / 60 || 1e-9, wm = P.warmT / 60 || 1e-9;
    out.push(`| ${r.model} | ${r.age} | ${f((P.ducks || 0) / pm)} (${f((P.pops || 0) / pm)}) | ${f((P.downT || 0) / (P.playT || 1e-9) * 100)} | ${f((P.roundsNoDuck || 0) / Math.max(1, P.rounds || 0) * 100)} | ${f((P.warmDucks || 0) / wm)} (${f((P.warmDownT || 0) / (P.warmT || 1e-9) * 100)}) | ${K.aimUp || 0} | ${f((K.reachGone || 0) / Math.max(1, K.aimUp || 0) * 100)} (${f((K.reachGoneT || 0) / Math.max(1, K.aimUpT || 0) * 100)}) | ${f((K.reachDucking || 0) / Math.max(1, K.aimUp || 0) * 100)} (${f((K.reachDuckingT || 0) / Math.max(1, K.aimUpT || 0) * 100)}) | ${K.hiddenTaps || 0} | ${K.popTaps || 0} |`); }
  out.push('', '**Weather per mood** (0 morning, 1 noon, 2 sunset, 3 night; particles cap 120)', '', '| model | age | mood | sim s | particles mean / max |', '|---|---|---|---|---|');
  for (const r of rows) for (let i = 0; i < 4; i++) { const M = r.wxm && r.wxm[i]; if (!M || !M.sec) continue; out.push(`| ${r.model} | ${r.age} | ${i} | ${M.sec.toFixed(0)} | ${f(M.meanP)} / ${M.maxP} |`); }
  return out.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); res.push({ model: j.model, age: j.age, failed: String(e), rounds: [], chapters: [] }); } }
    process.send(res, () => process.exit(0));
  });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < (QUIET(model) ? Math.min(N, 4) : N); i++) if (!/^(slow|stopper|drummer|frozen)/.test(model) || age <= 4)   // a slow 3-year-old plays ages 3–4
    jobs.push({ model, age, seed: 1000 + i * 37 + age * 7, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config, proto, promptS: PROMPT_S });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker']); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code + ' without a result')); });
    c.send(p);
  }))).catch(e => { console.error(e); process.exit(1); }).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed), { rows, topicRows } = summarize(list.filter(s => !s.failed)), md = table(rows, topicRows);
    const head = `# hs_playtest ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)}${Object.keys(proto).length ? ' proto ' + JSON.stringify(proto) : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    console.log(head + md);
    const dir = path.join(__dirname, 'out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'hs_' + TAG + '.md'), head + md + '\n');
    fs.writeFileSync(path.join(dir, 'hs_' + TAG + '.json'), JSON.stringify({ config, rows, topicRows }, null, 1));
    const bad = rows.filter(r => r.nan || r.stuckState || r.off || r.splashMiss || r.wxBad || r.overHid || (!QUIET(r.model) && r.stuck));
    console.log('\nBakery invariants: splash events ' + rows.reduce((a, r) => a + r.splashMiss, 0) + ', weather faults ' + rows.reduce((a, r) => a + r.wxBad, 0) +
      ', hidden-cap faults ' + rows.reduce((a, r) => a + r.overHid, 0) + ', max wind ' + Math.max(...rows.map(r => r.maxWind)).toFixed(2));
    if (failed.length || bad.length) { console.log('\nFAIL: ' + (failed.length + ' failed sessions; ') + bad.map(r => r.model + '/' + r.age).join(', ')); process.exit(1); }
  });
}
