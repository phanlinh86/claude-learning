#!/usr/bin/env node
// Coco's Oasis Dots — HIGH-SPEED headless playtest with child models (report-only; never edits game/js).
//   node tests/sim/hs_playtest.js [--n 60] [--ages 3,4,5,6,7] [--models typical,slow3,...] [--config '{…}'] [--jobs 4] [--tag name]
// Every session is simulated at full speed through the real input API (a tap = press, a few frames of hold + finger wobble,
// lift; a drawing = press on the pen dot + a wobbly stroke at a child's speed; 1/30 s frames). Models (tests/sim/lib.js):
// typical, slow3 (slow 3-year-old), perfect, drawer (draws ≈ every connection, chains seq dots), tapper (random taps
// anywhere), spammer (3–4 taps/s on random dots), absent (never touches), bot<skill> (OD.Bot, 30 % drawings).
// Output: markdown tables on stdout + tests/sim/out/hs_<tag>.md (+ .json).
// Targets: typical / drawer chapter 60–100 s (Talk time excluded), session ≤ 8 min (p90); 0 stuck rounds (> 120 s) for an
// engaged model, 0 stuck states (no change for 200 s) for any model, 0 NaN; every 2nd miss in a step hinted (unless the 6 s
// hint cooldown is running).
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 60), config = JSON.parse(get('config', '{}'));
const ALL = 'typical,slow3,perfect,drawer,tapper,spammer,bot1,bot0.8,bot0.5,absent';
const MODELS = get('models', ALL).split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'base'), JOBS = +get('jobs', 4);
const VPS = Object.keys(L.VIEWPORTS);

function finiteWorld(w) {
  const P = w.pic, K = w.chalk;
  if (![P.x, P.y, P.rot, P.sx, P.sy, P.wig, K.x, K.y, K.angle, K.hop || 0, K.dart || 0, w.stars, w.wipe, w.reveal, w.sway || 0].every(Number.isFinite)) return false;
  if (Math.abs(w.sway || 0) > w.cfg.swayMax + 1e-9) return false;
  if (w.bug && ![w.bug.x, w.bug.y, w.bug.rot, w.bug.sq, w.bug.look || 0, w.bug.hh || 0].every(Number.isFinite)) return false;
  if (w.pigeon && ![w.pigeon.x, w.pigeon.y, w.pigeon.rot, w.pigeon.flap, w.pigeon.flare || 0].every(Number.isFinite)) return false;
  return w.dots.every(d => Number.isFinite(d.pop) && Number.isFinite(d.jig)) && w.lines.every(l => Number.isFinite(l.t));
}

function runOne(o) {
  const w = L.mkWorld(o);
  const d = L.makeModel(o.model, w, o.age, o.seed + 1);
  const quiet = o.model === 'absent';
  const S = { model: o.model, age: o.age, done: false, nan: false, time: 0, stuckState: false, rounds: [], chapters: [], talks: 0, talkRight: 0, talkAuto: 0,
    miss2NoHint: 0, offScreen: 0, topics: null, idles: [], stats: null };
  w.newSession();
  const dt = 1 / 30, cap = o.cap || (quiet ? 300 : 1800);
  let R = null, chap = null, t = 0, lastChange = 0, sig = '';
  while (w.state !== 'sessionDone' && t < cap) {
    d.step(dt); w.update(dt); t += dt;
    if (!finiteWorld(w)) { S.nan = true; break; }
    const K = w.chalk; if (K.x < -60 || K.x > w.layout.W + 60 || K.y < -60 || K.y > w.layout.H + 60) S.offScreen++;
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.step + ':' + w.lines.length;
    if (s2 !== sig) { sig = s2; lastChange = t; } else if (!quiet && t - lastChange > 200) { S.stuckState = s2; break; }
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      switch (e.type) {
        case 'session': S.topics = e.levels; break;
        case 'level': chap = { topic: e.topic, t0: w.time, rounds: 0, talkT: 0 }; break;
        case 'round': R = { topic: w.topic, ri: e.round, t0: w.time, N: e.dots, mode: e.mode, wrong: 0, notYet: 0, already: 0, dragCancel: 0, drags: 0, byDrag: 0,
          hintMiss: 0, hintIdle: 0, assist: 0, idle: 0, connects: 0, surprise: e.surprise, firstAsk: 0, drawT: 0, pend2: null, stepMiss: 0, lastProg: w.time, maxGap: 0 }; break;
        case 'ask': if (R) { if (e.first) R.firstAsk = w.time; R.stepMiss = 0; R.pend2 = null; } break;
        case 'wrong':   // a 2nd miss in a step must show a hint unless one is glowing or the 6 s cooldown runs
          if (R) { R.wrong++; R.stepMiss++; if (R.stepMiss === 2 && !w._glowing() && w.time - w._lastHintT > w.cfg.hintCooldown + 0.05) S.miss2NoHint++; }   // + one frame: the tap came before the update
          break;
        case 'notYet': if (R) R.notYet++; break;
        case 'already': if (R) R.already++; break;
        case 'dragStart': if (R) R.drags++; break;
        case 'dragCancel': if (R) R.dragCancel++; break;
        case 'assist': if (R) R.assist++; break;
        case 'connect': if (R) { R.connects++; if (e.byDrag) R.byDrag++; R.maxGap = Math.max(R.maxGap, w.time - R.lastProg); R.lastProg = w.time; } break;
        case 'close': if (R) R.drawT = w.time - R.firstAsk; break;
        case 'idle': if (R) R.idle++; if (quiet) S.idles.push(+(w.time).toFixed(1)); break;
        case 'hint': if (R) { if (e.idle) R.hintIdle++; else R.hintMiss++; R.pend2 = null; } break;
        case 'roundDone':
          if (R) {
            R.dur = w.time - R.t0; R.stars = e.stars;
            S.rounds.push(R); if (chap) chap.rounds++;
          }
          R = null; break;
        case 'talk': S.talks++; if (chap) chap.talkT = w.time; break;
        case 'talkResult': if (e.correct) S.talkRight++; if (e.auto) S.talkAuto++; break;
        case 'levelDone': if (chap) { chap.dur = (chap.talkT || w.time) - chap.t0; chap.cut = chap.rounds < 4; S.chapters.push(chap); } chap = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
  }
  S.time = w.time;
  S.stats = d.stats || null;
  return S;
}

function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [], topicRows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|');
    const rounds = ss.flatMap(s => s.rounds), chaps = ss.flatMap(s => s.chapters), done = ss.filter(s => s.done), nr = Math.max(1, rounds.length);
    const st = [3, 2, 1].map(n => rounds.filter(r => r.stars === n).length / nr * 100);
    const sum = f => ss.reduce((a, s) => a + ((s.stats && s.stats[f]) || 0), 0);
    rows.push({ model, age: +age, n: ss.length, done: done.length / ss.length * 100,
      sess: mean(done.map(s => s.time)) / 60, sessP90: L.pct(done.map(s => s.time), 0.9) / 60,
      chap: mean(chaps.map(c => c.dur)), chapP10: L.pct(chaps.map(c => c.dur), 0.1), chapP90: L.pct(chaps.map(c => c.dur), 0.9),
      inBand: chaps.filter(c => c.dur >= 60 && c.dur <= 100).length / Math.max(1, chaps.length) * 100,
      cut: chaps.filter(c => c.cut).length / Math.max(1, chaps.length) * 100,
      round: mean(rounds.map(r => r.dur)), roundP90: L.pct(rounds.map(r => r.dur), 0.9), draw: mean(rounds.map(r => r.drawT)),
      stuck: rounds.filter(r => r.dur > 120).length, maxRound: Math.max(0, ...rounds.map(r => r.dur)),
      gap60: rounds.filter(r => r.maxGap > 60).length, maxGap: Math.max(0, ...rounds.map(r => r.maxGap)),
      st3: st[0], st2: st[1], st1: st[2], wrong: mean(rounds.map(r => r.wrong)), notYet: mean(rounds.map(r => r.notYet)), already: mean(rounds.map(r => r.already)),
      dragShare: rounds.reduce((a, r) => a + r.byDrag, 0) / Math.max(1, rounds.reduce((a, r) => a + r.connects, 0)) * 100,
      dragCancel: mean(rounds.map(r => r.dragCancel)), accidental: sum('accidental') / Math.max(1, sum('strokes')) * 100,
      hintMiss: mean(rounds.map(r => r.hintMiss)), hintIdle: mean(rounds.map(r => r.hintIdle)), assist: mean(rounds.map(r => r.assist)), idle: mean(rounds.map(r => r.idle)),
      hintRounds: rounds.filter(r => r.hintMiss + r.hintIdle > 0).length / nr * 100,
      talkRight: ss.reduce((a, s) => a + s.talkRight, 0) / Math.max(1, ss.reduce((a, s) => a + s.talks, 0)) * 100,
      nan: ss.filter(s => s.nan).length, stuckState: ss.filter(s => s.stuckState).length, off: ss.reduce((a, s) => a + s.offScreen, 0),
      m2: ss.reduce((a, s) => a + s.miss2NoHint, 0), idles: model === 'absent' ? (ss[0].idles || []).slice(0, 6).join(' ') : '' });
    if (model === 'typical' || model === 'slow3' || model === 'drawer') {
      const tp = {};
      for (const c of chaps) (tp[c.topic] = tp[c.topic] || []).push(c.dur);
      for (const t of Object.keys(tp)) {
        const rr = rounds.filter(r => r.topic === t);
        topicRows.push({ model, age: +age, topic: t, n: tp[t].length, mean: mean(tp[t]), p90: L.pct(tp[t], 0.9), round: mean(rr.map(r => r.dur)), N: mean(rr.filter(r => r.ri > 0).map(r => r.N)) });
      }
    }
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
  topicRows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age || a.topic.localeCompare(b.topic));
  return { rows, topicRows };
}
function mean(a) { return L.mean(a.filter(Number.isFinite)); }

function table(rows, topicRows) {
  const f = L.f1, out = [];
  out.push('| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] (in 60–100 %) | cut % | round s (p90) | draw s | rounds > 120 s (max s) | no progress > 60 s | stars 3/2/1 % | wrong / notYet / already per round | drawn % · dragCancel/round · accidental % | hints miss/idle per round (rounds with a hint %) · assist/round | idle/round | talk right % | NaN / stuck / off / 2nd-miss-no-hint |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.n} | ${f(r.done)} | ${f(r.sess)} (${f(r.sessP90)}) | ${f(r.chap)} [${f(r.chapP10)}–${f(r.chapP90)}] (${f(r.inBand)}) | ${f(r.cut)} | ${f(r.round)} (${f(r.roundP90)}) | ${f(r.draw)} | ${r.stuck} (${f(r.maxRound)}) | ${r.gap60} (${f(r.maxGap)}) | ${f(r.st3)}/${f(r.st2)}/${f(r.st1)} | ${r.wrong.toFixed(2)} / ${r.notYet.toFixed(2)} / ${r.already.toFixed(2)} | ${f(r.dragShare)} · ${r.dragCancel.toFixed(2)} · ${f(r.accidental)} | ${r.hintMiss.toFixed(2)}/${r.hintIdle.toFixed(2)} (${f(r.hintRounds)}) · ${r.assist.toFixed(2)} | ${r.idle.toFixed(2)} | ${f(r.talkRight)} | ${r.nan} / ${r.stuckState} / ${r.off} / ${r.m2}${r.idles ? ' · idle at ' + r.idles : ''} |`);
  out.push('', '| model | age | topic | chapters | mean s | p90 s | round s | dots (rounds 1–3) |', '|---|---|---|---|---|---|---|---|');
  for (const t of topicRows) out.push(`| ${t.model} | ${t.age} | ${t.topic} | ${t.n} | ${f(t.mean)} | ${f(t.p90)} | ${f(t.round)} | ${f(t.N)} |`);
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
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < (model === 'absent' ? Math.min(N, 4) : N); i++)
    jobs.push({ model, age, seed: 1000 + i * 37 + age * 7, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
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
    const head = `# hs_playtest ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    console.log(head + md);
    const dir = path.join(__dirname, 'out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'hs_' + TAG + '.md'), head + md + '\n');
    fs.writeFileSync(path.join(dir, 'hs_' + TAG + '.json'), JSON.stringify({ config, rows, topicRows }, null, 1));
    const bad = rows.filter(r => r.nan || r.stuckState || (r.model !== 'absent' && r.done < 100));
    if (failed.length || bad.length) { console.log('\nPROBLEMS: ' + bad.map(r => r.model + '/' + r.age).join(', ')); process.exit(1); }
  });
}
