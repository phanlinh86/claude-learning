#!/usr/bin/env node
// Bin's Jungle Blooms — high-speed playtest, Dec-24 pass (report-only; never edits game/).
// One runner that taps every world event and checks the kindness / pacing rules and the feel numbers in the same sessions:
//   · round / chapter / session time, stuck rounds (> 180 s), Talk-time cut (chapterTimeLimit)
//   · hints by source (streak / same-bud / idle / manual), gap between hints in a round (cooldown 6 s), first-hint time
//   · mismatch streak ≥ hintAfterStreak with the cooldown free → an auto-hint follows in the same tick (missed = bug)
//   · stars: w.stars never goes down inside a session; 3/2/1★ shares
//   · Talk time: re-asks per Talk, gap between asks
//   · speech: lines main.js would ask Voice to say (its gating copied, with a TTS-length model of ≈ 13 chars/s), lines/min,
//     most lines started in any 10 s window, share of time Bin is talking
//   · feel (dt 1/120 only, --feel): bloom tap → open ≥ 0.95, bloom peak, clacks per fold, sprout duration, grow peak
//   node tests/sim/pt_hs.js --name hs_base [--n 4] [--drivers …] [--ages …] [--config '{…}'] [--feel 1] [--guard 330]
//   --guard S: SIM-ONLY proposal "sessionSoftLimit": once the session passed S s, a chapter goes to Talk time after ≥ 2 rounds
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const DRIVERS = ['bot0.3', 'bot0.6', 'bot1', 'typical', 'careful4', 'weak4', 'toddler', 'slow3', 'impatient4', 'tapper', 'spammer', 'spam4c', 'repeat4', 'stuck1', 'absent'];
const VPS = ['iphoneP', 'iphoneL', 'ipadL', 'ipadP'];

function runOne(PT, j) {
  const JB = PT.JB, L = PT.L, age = j.age, V = PT.VP[j.vp], dt = j.feel ? 1 / 120 : 1 / 30;
  const maxTime = j.driver === 'absent' ? 900 : 1800;
  const w = new JB.World({ seed: j.seed, age, lang: j.lang, config: j.config || {} });
  w.setViewport(V.W, V.H, V.ins);
  const drv = PT.makeDriver(j.driver, w, age, j.seed * 7919 + 13);
  const cfg = w.cfg;
  const m = { age, lang: j.lang, vp: j.vp, driver: j.driver, seed: j.seed, done: false, ses: null, chapters: [], rounds: [],
    hints: { streak: 0, same: 0, idle: 0, manual: 0 }, hintGaps: [], cooldownViol: { streak: 0, same: 0, idle: 0, manual: 0 },
    streakMiss: 0, streakChecks: 0, starsDown: 0, talks: [], speech: { lines: 0, starts: [], busy: 0, byKind: {} }, errors: [],
    feel: j.feel ? { open95: [], peak: [], clacksPerFold: [], sprout: [], growPeak: [], bloomLate: 0 } : null, firstHint: [] };
  let manualFlag = false, sameFlag = false;
  const hint0 = w.hint.bind(w); w.hint = function () { manualFlag = true; const r = hint0(); manualFlag = false; return r; };
  const pd0 = w.pointerDown.bind(w); w.pointerDown = function (x, y) { sameFlag = true; const r = pd0(x, y); sameFlag = false; return r; };
  let lastMisEmit = -1;
  const em0 = w._emit.bind(w); w._emit = function (e) {
    if (e.type === 'mismatch') lastMisEmit = w.time;
    if (e.type === 'hint') e._src = e.idle ? 'idle' : manualFlag ? 'manual' : lastMisEmit === w.time ? 'streak' : sameFlag ? 'same' : 'other';
    return em0(e);
  };
  m.hints.other = 0; m.cooldownViol.other = 0;
  let rd = null, ch = null, lastHintT = -1e9, lastHintRound = -1, talk = null, prevStars = 0;
  // speech model (main.js onEvent gating): speakingUntil = when the current line ends
  let spkUntil = 0, queue = 0;
  const say = (kind, txtLen, how) => {      // how: 'int' interrupts, 'quiet' only when quiet, 'q' queues (≤ 2)
    const t = w.time, speaking = t < spkUntil;
    if (how === 'quiet' && speaking) return;
    if (how === 'q' && speaking) { if (queue >= 2) return; queue++; const d = txtLen / 13 + 0.25; m.speech.busy += d; spkUntil += d; m.speech.lines++; m.speech.starts.push(spkUntil - d); m.speech.byKind[kind] = (m.speech.byKind[kind] || 0) + 1; return; }
    if (how === 'int' && speaking) { m.speech.busy -= (spkUntil - t); queue = 0; }
    const d = txtLen / 13 + 0.25; spkUntil = t + d; m.speech.busy += d; m.speech.lines++; m.speech.starts.push(t);
    m.speech.byKind[kind] = (m.speech.byKind[kind] || 0) + 1;
  };
  let idleSaid = 0;
  // feel state
  const F = m.feel, bl = {};   // per card: { t0, reached, peak, folding, clacks }
  let dealT0 = null, dealLast = null;
  const handle = (e, batch) => {
    switch (e.type) {
      case 'level': ch = { topic: e.topic, start: w.time, end: null, rounds: 0 }; m.chapters.push(ch); say('level', 40, 'int'); break;
      case 'round': rd = { start: w.time, play: null, end: null, mm: 0, hints: 0, stars: 0, pairs: e.pairs }; m.rounds.push(rd); if (ch) ch.rounds++; say('prompt', 30, 'q'); break;
      case 'play': if (rd) rd.play = w.time; break;
      case 'peek': say('peek', 18, 'quiet'); break;
      case 'hide': say('hide', 16, 'quiet'); break;
      case 'swing': if (e.phase === 'leap') say('swing', 50, 'quiet'); break;
      case 'dealStart': if (w.round === 0) say('deal', 30, 'quiet'); if (F) { dealT0 = w.time; dealLast = null; } break;
      case 'cheer': say('cheer', 35, w.round >= 3 ? 'q' : 'quiet'); break;
      case 'flip': say('name', 16, 'quiet'); if (F) bl[e.id] = { t0: w.time, reached: null, peak: 0, clacks: 0, folding: false }; break;
      case 'match': say('match', 30, 'int'); break;
      case 'mismatch': {
        say('mismatch', 35, 'q'); if (rd) rd.mm++;
        if (e.streak >= cfg.hintAfterStreak || batch.some(x => x.type === 'hint')) {
          // the world resets streak after a successful auto-hint; it emits the hint right after the mismatch
          const free = w.time - lastHintT >= cfg.hintCooldown - 1e-9;
          if (free && e.streak >= cfg.hintAfterStreak) { m.streakChecks++; if (!batch.some(x => x.type === 'hint')) { const g = w.cards.some(c => c.glowT > 0); if (!g) m.streakMiss++; } }
        }
        break;
      }
      case 'hint': {
        const src = e._src || 'other';
        m.hints[src]++;
        const ri = m.rounds.length - 1;
        if (ri === lastHintRound) { const g = w.time - lastHintT; m.hintGaps.push(g); if (g < cfg.hintCooldown - 1e-6) m.cooldownViol[src]++; }
        else if (rd && rd.play !== null) m.firstHint.push(w.time - rd.play);
        lastHintT = w.time; lastHintRound = ri; if (rd) rd.hints++;
        if (!e.idle) say('hint', 25, 'q');
        break;
      }
      case 'idle': if (++idleSaid <= 4) say('idle', 45, 'q'); break;
      case 'roundDone': if (rd) { rd.end = w.time; rd.stars = e.stars; } idleSaid = 0; break;
      case 'talk': talk = { start: w.time, asks: [] }; m.talks.push(talk); say('talkQ', 30, 'int'); break;
      case 'talkAsk': if (talk) talk.asks.push(w.time - talk.start); if (e.n <= 3) say('talkAsk', 30, 'q'); break;
      case 'talkResult': say('talkResult', 25, 'int'); if (talk) talk.end = w.time; break;
      case 'levelDone': if (ch) ch.end = w.time; break;
      case 'sessionDone': m.done = true; m.ses = w.time; m.stars = e.stars; say('done', 40, 'int'); break;
      case 'clack': if (F && bl[e.id]) bl[e.id].clacks++; break;
      case 'land': if (F && e.kind === 'deal') dealLast = w.time; break;
    }
  };
  try {
    w.newSession(); { const b = w.drainEvents(); for (const e of b) handle(e, b); }
    let t = 0;
    while (t < maxTime && w.state !== 'sessionDone') {
      if (j.driver === 'absent' && idleSaid >= 5 && w.state === 'round') break;   // main.js pauses at the 5th nudge
      if (j.guard && w.time > j.guard && !w._guardOn) { w._guardOn = true; w.cfg.chapterMinRounds = j.guardRounds || 2; w.cfg.chapterTimeLimit = 0; }   // SIM-ONLY proposal: sessionSoftLimit
      drv.step(dt); w.update(dt); t += dt;
      const b = w.drainEvents(); for (const e of b) handle(e, b);
      if (w.stars < prevStars - 1e-9) m.starsDown++; prevStars = w.stars;
      if (F) {
        if (dealT0 !== null && w.phase !== 'deal') { if (dealLast !== null) F.sprout.push({ n: w.cards.length, d: dealLast - dealT0 }); dealT0 = null; }
        for (const c of w.cards) {
          if (w.phase === 'deal' || w.phase === 'scroll') { c._gp = Math.max(c._gp || 0, c.grow); }
          else if (c._gp !== undefined) { F.growPeak.push(c._gp); c._gp = undefined; }
          const s = bl[c.id]; if (!s) continue;
          s.peak = Math.max(s.peak, c.open);
          if (s.reached === null && c.open >= 0.95) { s.reached = w.time - s.t0; F.open95.push(s.reached); }
          if (s.reached === null && w.time - s.t0 > 0.30 + 1e-6 && !s.late) { s.late = true; s.lateOpen = c.open; }
          if (s.peak > 0.9 && c.open < 0.01 && !s.closed && (w.phase === 'play' || w.phase === 'resolve' || w.phase === 'hide')) { s.closed = true; F.clacksPerFold.push(s.clacks); F.peak.push(s.peak); }
          if (s.closed && c.open > 0.05) delete bl[c.id];
          if (w.phase === 'scroll') delete bl[c.id];
        }
      }
    }
    m.simTime = t; m.end = w.state;
  } catch (err) { m.errors.push(String(err && err.stack || err)); }
  if (F) { for (const id in bl) if (bl[id].late && bl[id].reached === null) F.bloomLate++; }
  const ss = m.speech.starts; let mx = 0; for (let i = 0, k = 0; i < ss.length; i++) { while (ss[i] - ss[k] > 10) k++; mx = Math.max(mx, i - k + 1); }
  m.speech.max10 = mx; delete m.speech.starts;
  m.ledger = null; m.stuck = m.rounds.filter(r => (r.end === null ? (m.simTime || 0) : r.end) - r.start > 180).length;
  return m;
}

if (!isMainThread) {
  const PT = require('./pt_lib');
  parentPort.on('message', (j) => { if (j === null) { parentPort.close(); return; } parentPort.postMessage(runOne(PT, j)); });
} else if (require.main === module) {
  const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const name = get('name', 'hs_base'), config = JSON.parse(get('config', '{}')), feel = +get('feel', 0);
  const drivers = get('drivers', DRIVERS.join(',')).split(','), ages = get('ages', '3,4,5,6,7').split(',').map(Number);
  const n = +get('n', 4), n4 = +get('n4', n * 2);
  const jobs = []; let seed = +get('seed0', 70000);
  for (const driver of drivers) for (const age of ages) for (const lang of ['en', 'vi']) for (const vp of VPS)
    for (let k = 0; k < (age === 4 ? n4 : n); k++) jobs.push({ age, lang, vp, driver, seed: seed++, config, feel, guard: +get('guard', 0) });
  const t0 = Date.now(), res = []; let next = 0; const NW = Math.min(os.cpus().length, jobs.length); let left = NW;
  for (let k = 0; k < NW; k++) {
    const wk = new Worker(__filename);
    const feed = () => wk.postMessage(next < jobs.length ? jobs[next++] : null);
    wk.on('message', (r) => { res.push(r); if (res.length % 500 === 0) console.error(res.length + '/' + jobs.length); feed(); });
    wk.on('exit', () => { if (--left === 0) finish(); });
    wk.on('error', (e) => { console.error(e); process.exit(2); });
    feed();
  }
  function finish() {
    const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'pt_' + name + '.json'), JSON.stringify({ name, config, feel, sessions: res }));
    const md = require('./pt_hs_report').report({ name, config, feel, sessions: res }) + `\n_${res.length} sessions, ${((Date.now() - t0) / 1000).toFixed(0)} s wall_\n`;
    fs.writeFileSync(path.join(out, 'pt_' + name + '.md'), md);
    console.log(md);
  }
}
module.exports = { runOne, DRIVERS, VPS };
