#!/usr/bin/env node
// Lala's Little Digger — the "parent's eye" HIGH-SPEED playtest (report-only; never edits game/js).
// Thousands of headless sessions per age × child model, with the speech model of hs_kids.js (main.js policy + voice
// queue). Answers what a parent of a 4-year-old asks: how long is a round / chapter / session, how much of it does my
// child DO something vs WATCH (whirlwind → fountain → float → pounce → clear → enter), does she ever get stuck, how often
// does the game help, how many lines does Lala say per minute, and what happens to the taps made while things animate.
//
// Child models (lib.js / hs_kids.js + new here):
//   typical, slow3, high (taps the peeking thing's top / above the dune), tapper (random), spammer (6 taps/s),
//   sameWrong (always taps the SAME wrong dune of a find step, never follows hints: worst case),
//   sameWrongH (the same, but follows a glowing hint with p 0.5 and the ghost-hand tap demo like a real child),
//   animTap (typical, plus ≈ 1.6 taps/s while nothing is answerable: during the whirlwind, fountain, float, pounce, clear,
//   enter — on the dune it just found, the next target, Lala or the sand), bot0.5, bot0.8.
// Metrics:
//   pace: session min, chapter s, round s, stuck rounds (> 120 s) / aborted sessions (a round > 300 s);
//   help: hints / round, assists / round, % rounds with a hint, stars 3/2/1 %;
//   dig: tap → first gust (first sand flies), tap → reveal (alone), tap → judged;
//   WAIT after the step's last right tap → next step answerable (world.interactive) and → its prompt fully spoken,
//     split "step" (the next step of the same round) / "round" (the next round's first step), + the parts
//     (dig, judge, fountain+float until the step completes, askGap / cheer+clear+enter);
//   watching share: % of round time (state round | roundDone) in which nothing is answerable;
//   taps by phase (answerable, digging, finishing = fountain/float, enter, pounce = cheer, clear, other) and how many of
//     them gave NO feedback at all (no event: pointerDown/Up returned null and emitted nothing) = "ignored";
//   voice: lines asked / min, talk time %, top kinds / min.
//   node tests/sim/hs_parent.js [--n 40] [--ages 3,4,5,6,7] [--models …] [--config '{…}'] [--patch alreadyNoProg=2]
//                               [--jobs 2] [--tag x]
// Output: markdown on stdout + tests/sim/out/parent_<tag>.md (+ .json).
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');
const K = require('./hs_kids');
const KD = L.KD;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), config = JSON.parse(get('config', '{}')), TAG = get('tag', 'base'), JOBS = +get('jobs', 2), PATCH = get('patch', '');
const ALL = 'typical,slow3,high,tapper,spammer,sameWrong,sameWrongH,animTap,bot0.5,bot0.8';
const MODELS = get('models', ALL).split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const VPS = Object.keys(L.VIEWPORTS);

/* ---------------------------------------------------------------- SIM-ONLY proposal patches (never game code)
 * alreadyNoProg=K: from the K-th tap on an already-open / found dune in a step, each such tap also counts as a tap
 *   without progress (→ the hint after hintAfterMisses, the assist after assistAfter: the next tap — even on that open
 *   dune — sends the whirlwind to the right one). Never a miss, never costs a star. Proposal key: CONFIG.alreadyNoProg. */
const AP = /alreadyNoProg=(\d+)/.exec(PATCH);
if (AP) {
  const k = +AP[1], P = KD.World.prototype, tm = P._tapMound, ask = P._ask;
  P._ask = function (first) { this._alreadyN = 0; return ask.call(this, first); };
  P._tapMound = function (m, x, y, o) {
    const pre = this.phase === 'dig' && !this.dig && !this._stepDone && m.state !== 'buried' && !(o && o.rub && o.press && o.press.said.already);
    if (pre && (this._alreadyN || 0) >= k - 1 && this._noProg >= this._assistAfter()) return this._assist(x, y);
    const r = tm.call(this, m, x, y, o);
    if (pre && r === 'already' && ++this._alreadyN >= k) this._noProgress();
    return r;
  };
}

/* ---------------------------------------------------------------- extra child models */
/** Always taps the SAME wrong dune in a find step (first a buried non-target, then the same one, open). */
class SameWrongKid extends L.Kid {
  constructor(w, prof, seed, followHint) { super(w, prof, seed); this.fh = followHint; this.badKey = ''; this.bad = null; }
  aim() {
    const w = this.w, s = w.stepInfo, r = this.r;
    if (!s || s.mode !== 'find') return super.aim();
    const key = w.level + ':' + w.round + ':' + w.step;
    if (key !== this.badKey) {
      this.badKey = key;
      const others = w.mounds.filter(m => s.targets.indexOf(m.id) < 0 && m.state !== 'found');
      this.bad = others.length ? r.pick(others).id : null;
    }
    if (this.bad === null) return super.aim();
    if ((w.hintHand) && r.chance(this.fh)) return this.jit(w.moundTap(w.answer().mound));
    return this.jit(w.moundTap(this.bad));
  }
}
/** A typical child who ALSO taps while nothing is answerable (≈ 1.6 taps/s): the dune it just dug, the next target, Lala, sand. */
class AnimKid extends L.Kid {
  step(dt) {
    const w = this.w, r = this.r;
    const watching = (w.state === 'round' && !w.interactive) || w.state === 'roundDone' || w.state === 'levelDone' || w.state === 'intro';
    if (watching && !this.f.busy) {
      this.at = (this.at === undefined ? r.float(0.3, 0.9) : this.at) - dt;
      if (this.at <= 0) {
        this.at = r.float(0.3, 0.95);
        const u = r.next(); let pt;
        if (w.mounds.length && u < 0.6) {
          const last = w.dig ? w.moundById(w.dig.id) : w.mounds.filter(m => m.state === 'found').pop();
          const m = u < 0.35 && last ? last : r.pick(w.mounds);
          pt = this.jit(w.moundTap(m.id));
        } else if (u < 0.75) { const b = w.bunHit(); pt = { x: b.x, y: b.y }; }
        else { const F = w.layout.field; pt = { x: r.float(F.x0, F.x1), y: w.layout.groundY - r.float(0, 30) }; }
        this.stats.anim = (this.stats.anim || 0) + 1;
        this.f.tap(pt.x, pt.y, r.float(0.05, 0.18), r.float(0, 8), 0);
        return;
      }
    }
    if (w.state !== 'round' && w.state !== 'talk' && this.f.busy) { this.f.step(dt); return; }
    super.step(dt);
  }
}
function makeModel(name, w, age, seed) {
  if (name === 'sameWrong') return new SameWrongKid(w, Object.assign(L.typicalProfile(age), { pPoke: 0, pAlready: 0, pDistract: 0, pRub: 0 }), seed, 0);
  if (name === 'sameWrongH') {
    const k = new SameWrongKid(w, Object.assign(L.typicalProfile(age), { pPoke: 0, pAlready: 0, pRub: 0 }), seed, 0.5);
    return k;
  }
  if (name === 'animTap') return new AnimKid(w, L.typicalProfile(age), seed);
  return K.makeModel(name, w, age, seed);
}

/* ---------------------------------------------------------------- one session */
function phaseOf(w) {
  if (w.state === 'round') {
    if (w.phase === 'enter') return 'enter';
    if (w.interactive) return 'answerable';
    if (w.dig) return 'digging';
    return 'finishing';   // _stepDone: fountain + float + askGap
  }
  if (w.state === 'roundDone') return w.phase === 'cheer' ? 'pounce' : 'clear';
  return 'other';
}
function runOne(o) {
  const w = L.mkWorld(o), kid = makeModel(o.model, w, o.age, o.seed + 1), sp = new K.SpeechSim(w, o.lang, o.seed + 7);
  const S = { model: o.model, age: o.age, done: false, aborted: false, time: 0, rounds: [], chapters: [], waits: [], gust: [], reveal: [], judged: [],
    taps: {}, ign: {}, watchT: 0, roundT: 0, hints: 0, assists: 0, nan: false };
  // tap accounting: wrap the public input API on this instance
  const pd = w.pointerDown.bind(w), pu = w.pointerUp.bind(w); let pressPh = null;
  const count = (ph, fed) => { S.taps[ph] = (S.taps[ph] || 0) + 1; if (!fed) S.ign[ph] = (S.ign[ph] || 0) + 1; };
  w.pointerDown = (x, y) => {
    const ph = phaseOf(w), n0 = w.events.length, r = pd(x, y);
    if (r === 'press') pressPh = ph; else count(ph, r !== null || w.events.length > n0);
    return r;
  };
  w.pointerUp = (x, y) => {
    const ph = pressPh, n0 = w.events.length, r = pu(x, y); pressPh = null;
    if (ph) count(ph, r === 'rub' || w.events.length > n0);
    return r;
  };
  w.newSession();
  const DT = 1 / 30;
  let R = null, cT = 0, digs = {}, pend = null, waitPrompt = null;
  while (w.state !== 'sessionDone' && w.time < 1500) {
    kid.step(DT); w.update(DT);
    if (!Number.isFinite(w.digger.x) || !Number.isFinite(w.bun.jumpY)) { S.nan = true; break; }
    const st = w.state;
    if (st === 'round' || st === 'roundDone') { S.roundT += DT; if (!w.interactive) S.watchT += DT; }
    if (R && w.time - R.t0 > 300) { S.aborted = true; break; }
    for (const e of w.drainEvents()) {
      if (kid.onEvent) kid.onEvent(e);
      sp.onEvent(e);
      const t = w.time;
      switch (e.type) {
        case 'level': cT = t; break;
        case 'levelDone': S.chapters.push(t - cT); break;
        case 'round': R = { t0: t, hint: 0, assist: 0 }; break;
        case 'roundDone': if (R) { R.dur = t - R.t0; R.stars = e.stars; S.rounds.push(R); } R = null; break;
        case 'hint': S.hints++; if (R) R.hint++; break;
        case 'assist': S.assists++; if (R) R.assist++; break;
        case 'dig': if (!e.again) digs[e.id] = { t0: t, along: false, gust: -1, rev: -1 }; else if (digs[e.id] && e.added) digs[e.id].along = true; break;
        case 'scoop': { const d = digs[e.id]; if (d && d.gust < 0) { d.gust = t - d.t0; S.gust.push(d.gust); } break; }
        case 'reveal': { const d = digs[e.id]; if (d) { d.rev = t - d.t0; if (!d.along) S.reveal.push(d.rev); } break; }
        case 'found': case 'wrong': {
          const d = digs[e.id]; if (d) S.judged.push(t - d.t0);
          if (e.type === 'found' && e.last && d) {
            const steps = w.cur ? w.cur.steps.length : 1;
            pend = { kind: e.step < steps - 1 ? 'step' : 'round', tap: d.t0, rev: d.t0 + d.rev, found: t, done: -1, ask: -1, inter: -1, prompt: -1 };
          }
          break;
        }
        case 'stepDone': if (pend && pend.done < 0) pend.done = t; break;
        case 'talk': case 'sessionDone': pend = null; waitPrompt = null; break;
        case 'ask': if (pend) { pend.ask = t; waitPrompt = pend; pend = null; } break;
      }
    }
    sp.tick();
    if (waitPrompt) {
      const q = waitPrompt;
      if (q.inter < 0 && w.interactive) q.inter = w.time;
      if (q.prompt < 0 && sp.cur && sp.cur.kind === 'prompt') q.prompt = sp.cur.end;
      if (q.inter >= 0 && q.prompt >= 0) { S.waits.push(q); waitPrompt = null; }
      else if (w.time - q.ask > 20) { if (q.inter >= 0) { q.prompt = q.inter; S.waits.push(q); } waitPrompt = null; }
    }
  }
  S.done = w.state === 'sessionDone'; S.time = w.time;
  const sst = sp.st; S.voice = { req: sst.req, speakSec: sst.speakSec, byKind: sst.byKind };
  return S;
}

/* ---------------------------------------------------------------- summary */
const f1 = L.f1, mean = L.mean, pct = L.pct, sum = (a, f) => a.reduce((s, x) => s + (f ? f(x) : x), 0);
const PH = ['answerable', 'digging', 'finishing', 'enter', 'pounce', 'clear', 'other'];
function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|'), done = ss.filter(s => s.done), rounds = ss.flatMap(s => s.rounds), ch = ss.flatMap(s => s.chapters);
    const W = ss.flatMap(s => s.waits), ws = W.filter(q => q.kind === 'step'), wr = W.filter(q => q.kind === 'round');
    const part = (a, f) => mean(a.map(f));
    const taps = {}, ign = {}; ss.forEach(s => { for (const p in s.taps) taps[p] = (taps[p] || 0) + s.taps[p]; for (const p in s.ign) ign[p] = (ign[p] || 0) + s.ign[p]; });
    const nT = sum(Object.values(taps)), nI = sum(Object.values(ign));
    const mins = sum(ss, s => s.time) / 60, kinds = {}; ss.forEach(s => { for (const q in s.voice.byKind) kinds[q] = (kinds[q] || 0) + s.voice.byKind[q]; });
    const st = [3, 2, 1].map(n => rounds.filter(r => r.stars === n).length / Math.max(1, rounds.length) * 100);
    rows.push({ model, age: +age, n: ss.length, done: done.length / ss.length * 100, aborted: ss.filter(s => s.aborted).length, nan: ss.filter(s => s.nan).length,
      sess: mean(done.map(s => s.time / 60)), sessP90: pct(done.map(s => s.time / 60), 0.9), sessMax: Math.max(0, ...done.map(s => s.time / 60)),
      chap: mean(ch), chapP10: pct(ch, 0.1), chapP90: pct(ch, 0.9), round: mean(rounds.map(r => r.dur)), roundP90: pct(rounds.map(r => r.dur), 0.9),
      roundMax: Math.max(0, ...rounds.map(r => r.dur)), stuck: rounds.filter(r => r.dur > 120).length,
      hintR: rounds.filter(r => r.hint).length / Math.max(1, rounds.length) * 100, hint: mean(rounds.map(r => r.hint)), assist: mean(rounds.map(r => r.assist)),
      assistR: rounds.filter(r => r.assist).length / Math.max(1, rounds.length) * 100, st,
      gust: mean(ss.flatMap(s => s.gust)), reveal: mean(ss.flatMap(s => s.reveal)), revealP90: pct(ss.flatMap(s => s.reveal), 0.9), judged: mean(ss.flatMap(s => s.judged)),
      wStepI: part(ws, q => q.inter - q.tap), wStepP: part(ws, q => q.prompt - q.tap), wRoundI: part(wr, q => q.inter - q.tap), wRoundP: part(wr, q => q.prompt - q.tap),
      pDig: part(W, q => q.rev - q.tap), pJudge: part(W, q => q.found - q.rev), pFin: part(W, q => q.done - q.found), pAskS: part(ws, q => q.ask - q.done), pAskR: part(wr, q => q.ask - q.done),
      nWs: ws.length, nWr: wr.length,
      watch: sum(ss, s => s.watchT) / Math.max(1e-9, sum(ss, s => s.roundT)) * 100,
      tapsMin: nT / mins, ignPct: nI / Math.max(1, nT) * 100, taps, ign,
      lpm: sum(ss, s => s.voice.req) / mins, talk: sum(ss, s => s.voice.speakSec) / (mins * 60) * 100,
      kinds: Object.entries(kinds).sort((a, b) => b[1] - a[1]).slice(0, 7).map(([q, v]) => q + ' ' + (v / mins).toFixed(1)).join(', ') });
  }
  rows.sort((a, b) => MODELS.indexOf(a.model) - MODELS.indexOf(b.model) || a.age - b.age);
  return rows;
}
function tables(rows) {
  const o = [];
  o.push('### A. Pace, help, stars', '', '| model | age | n | done % | aborted (round > 300 s) | session min (p90, max) | chapter s [p10–p90] | round s (p90, max) | rounds > 120 s | hint rounds % (hints/round) | assist rounds % (/round) | stars 3/2/1 % |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.n} | ${f1(r.done)} | ${r.aborted} | ${f1(r.sess)} (${f1(r.sessP90)}, ${f1(r.sessMax)}) | ${f1(r.chap)} [${f1(r.chapP10)}–${f1(r.chapP90)}] | ${f1(r.round)} (${f1(r.roundP90)}, ${f1(r.roundMax)}) | ${r.stuck} | ${f1(r.hintR)} (${r.hint.toFixed(2)}) | ${f1(r.assistR)} (${r.assist.toFixed(2)}) | ${r.st.map(f1).join('/')} |`);
  o.push('', '### B. Dig + waiting after the step\'s last right tap (s)', '', '| model | age | tap → 1st gust | tap → reveal (alone, p90) | tap → judged | WAIT → next step answerable / its prompt spoken | WAIT → next round answerable / prompt spoken | parts: dig · judge · fountain+float · askGap (step) · cheer+clear+enter (round) | watching % of round time |',
    '|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.gust.toFixed(2)} | ${r.reveal.toFixed(2)} (${r.revealP90.toFixed(2)}) | ${r.judged.toFixed(2)} | ${r.wStepI.toFixed(2)} / ${r.wStepP.toFixed(2)} (n ${r.nWs}) | ${r.wRoundI.toFixed(2)} / ${r.wRoundP.toFixed(2)} (n ${r.nWr}) | ${r.pDig.toFixed(2)} · ${r.pJudge.toFixed(2)} · ${r.pFin.toFixed(2)} · ${r.pAskS.toFixed(2)} · ${r.pAskR.toFixed(2)} | ${f1(r.watch)} |`);
  o.push('', '### C. Taps by phase (count · % with no feedback at all) and voice', '', '| model | age | taps / min | ignored % | ' + PH.join(' | ') + ' | lines / min | talk time % | top line kinds / min |',
    '|---|---|---|---|' + PH.map(() => '---').join('|') + '|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${f1(r.tapsMin)} | ${f1(r.ignPct)} | ${PH.map(p => (r.taps[p] || 0) + ' · ' + f1((r.ign[p] || 0) / Math.max(1, r.taps[p] || 0) * 100)).join(' | ')} | ${f1(r.lpm)} | ${f1(r.talk)} | ${r.kinds} |`);
  return o.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); res.push({ failed: String(e), model: j.model, age: j.age }); } }
    process.send(res, () => process.exit(0));
  });
} else if (require.main === module) {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < N; i++)
    jobs.push({ model, age, seed: 9000 + i * 37 + age * 13, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker', ...args]); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed), rows = summarize(list.filter(s => !s.failed));
    const md = `# hs_parent ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)}, patch '${PATCH}' (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n` + tables(rows);
    console.log(md);
    const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'parent_' + TAG + '.md'), md + '\n');
    fs.writeFileSync(path.join(dir, 'parent_' + TAG + '.json'), JSON.stringify({ config, PATCH, rows }, null, 1));
    if (failed.length) { console.log('FAILED: ' + failed[0].failed); process.exit(1); }
  }).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { runOne, summarize, tables, makeModel };
