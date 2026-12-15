#!/usr/bin/env node
// Bon's Treasure Trails — HIGH-SPEED headless playtest with child models (report-only; never edits game/js).
//   node tests/sim/hs_playtest.js [--n 40] [--ages 3,4,5,6,7] [--models typical,slow3,...] [--config '{…}'] [--jobs 2] [--tag name]
// Every session is simulated at full speed through the real input API at 1/30 s frames: taps (press, a few frames of hold +
// wobble, lift), TRACES (press on a start raindrop, slide along the dots with a wobble, sometimes off the path / lifting) and
// WRONG tries (a slide along a wrong path). Models (tests/sim/lib.js): typical, slow3 (slow 3-year-old), perfect, wobbly
// (finger wobble ≈ tol, many excursions), wrongstart (skill 0.5: starts on a wrong path half of the time), tapper (random taps,
// never slides), absent (never touches), bot<skill> (DT.Bot).
// Output: markdown tables on stdout + tests/sim/out/hs_<tag>.md (+ .json, git-ignored).
// Targets: typical age-4 session ≈ 5–8 min; no step (ask → traceDone) > 40 s for any engaged model (wobbly included);
// 0 stuck states (no change for 200 s), 0 NaN.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), config = JSON.parse(get('config', '{}')), VPCONFIG = JSON.parse(get('vpconfig', '{}'));   // --vpconfig '{"iphoneP":{…}}': per-viewport overrides
const ALL = 'typical,slow3,wobbly,wrongstart,tapper,perfect,bot0.8,absent';
const MODELS = get('models', ALL).split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = get('vps', 'iphoneP,iphoneL,ipadL,ipadP,ipadAir').split(','), BY_VP = args.includes('--byvp');

function finiteWorld(w) {
  const D = w.drop, f = w.flyer;
  if (![D.x, D.y, D.s, D.squash, w.stars, w.bon.jump].every(Number.isFinite)) return false;
  if (f && ![f.x, f.y, f.size].every(Number.isFinite)) return false;
  const F = w.bon.fly, B = w.bon.breath;
  if (F && ![F.x, F.y, F.vx, F.vy, F.tilt, F.flap, F.s, B.x0, B.y0, B.x1, B.y1, B.on].every(Number.isFinite)) return false;
  return w.paths.every(p => Number.isFinite(p.pop) && Number.isFinite(p.wob)) && w.sprouts.every(s => Number.isFinite(s.grow)) &&
    w.goals.every(g => Number.isFinite(g.open) && Number.isFinite(g.hop)) && w.planted.every(q => Number.isFinite(q.s) && Number.isFinite(q.bounce));
}

function runOne(o) {
  const w = L.mkWorld(o);
  const d = L.makeModel(o.model, w, o.age, o.seed + 1);
  const quiet = o.model === 'absent';
  const S = { vp: o.vp, model: o.model, age: o.age, done: false, nan: false, time: 0, stuckState: false, rounds: [], chapters: [], steps: [], talks: 0, talkRight: 0, talkAuto: 0,
    topics: null, idles: [], dropOff: 0 };
  w.newSession();
  const dt = 1 / 30, cap = o.cap || (quiet ? 300 : 1800);
  let R = null, chap = null, t = 0, lastChange = 0, sig = '', St = null;
  while (w.state !== 'sessionDone' && t < cap) {
    d.step(dt); w.update(dt); t += dt;
    if (!finiteWorld(w)) { S.nan = true; break; }
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.step + ':' + (w.rightPath ? w.rightPath.st.total.toFixed(2) : '');
    if (s2 !== sig) { sig = s2; lastChange = t; } else if (!quiet && t - lastChange > 200) { S.stuckState = s2; break; }
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      switch (e.type) {
        case 'session': S.topics = e.levels; break;
        case 'level': chap = { topic: e.topic, t0: w.time, rounds: 0 }; break;
        case 'round': R = { topic: w.topic, ri: e.round, t0: w.time, wrong: 0, nameTap: 0, offTap: 0, offPath: 0, hint: 0, hintIdle: 0, magic: 0, idle: 0, surprise: e.surprise }; break;
        case 'ask': St = { topic: w.topic, age: o.age, t0: w.time, wrong: 0, hint: 0, magic: false, n: e.n, hr: {}, firstTouch: -1, warm: w.round === 0 && e.step === 0 }; break;
        case 'wrong': if (R) R.wrong++; if (St) St.wrong++; break;
        case 'traceStart': if (St && St.firstTouch < 0) St.firstTouch = w.time - St.t0; break;
        case 'nameTap': if (R) R.nameTap++; break;
        case 'offTap': if (R) R.offTap++; break;
        case 'offPath': if (R) R.offPath++; break;
        case 'traceDone': if (St) { St.dur = w.time - St.t0; St.magic = !!e.magic; S.steps.push(St); St = null; } break;
        case 'idle': if (R) R.idle++; if (quiet) S.idles.push(+(w.time).toFixed(1)); break;
        case 'hint': if (R) { R.hint++; if (e.idle) R.hintIdle++; }
          if (St) { St.hint++; const why = !w._touched ? 'pre' : w.stepMisses >= w.cfg.hintAfterMisses ? 'miss' : w._noProg >= w.cfg.hintAfterNoProg ? 'noprog' : 'time'; St.hr[why] = (St.hr[why] || 0) + 1; if (St.hint === 1) St.firstHintT = w.time - St.t0; } break;
        case 'assist': if (R) R.magic++; break;
        case 'roundDone':
          if (R) { R.dur = w.time - R.t0; R.stars = e.stars; S.rounds.push(R); if (chap) chap.rounds++; }
          R = null; break;
        case 'talk': S.talks++; break;
        case 'talkResult': if (e.correct) S.talkRight++; if (e.auto) S.talkAuto++; break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; chap.cut = chap.rounds < 4; S.chapters.push(chap); } chap = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
  }
  if (St && quiet) { St.dur = w.time - St.t0; St.open = true; S.steps.push(St); }
  S.time = w.time;
  S.kid = d.stats;
  return S;
}

function summarize(list) {
  const by = {};
  const keyOf = s => s.model + '|' + s.age + (BY_VP ? '|' + s.vp : '');
  for (const s of list) (by[keyOf(s)] = by[keyOf(s)] || []).push(s);
  const rows = [], topicRows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age, vp] = k.split('|');
    const logs = {};
    for (const s2 of ss) for (const lg of [s2.kid && s2.kid.tapLog, s2.kid && s2.kid.strokeLog]) if (lg) for (const q of Object.keys(lg)) logs[q] = (logs[q] || 0) + lg[q];
    const rounds = ss.flatMap(s => s.rounds), chaps = ss.flatMap(s => s.chapters), done = ss.filter(s => s.done), steps = ss.flatMap(s => s.steps.filter(x => !x.open));
    const st = [3, 2, 1].map(n => rounds.filter(r => r.stars === n).length / Math.max(1, rounds.length) * 100);
    rows.push({ model: model + (vp ? '@' + vp : ''), age: +age, n: ss.length, logs, chap1: L.mean(ss.map(s => s.chapters[0] && s.chapters[0].dur).filter(Boolean)),
      missStep: L.mean(steps.map(x => x.wrong)), hintStep: steps.filter(x => x.hint > 0).length / Math.max(1, steps.length) * 100,
      stall25: steps.filter(x => x.dur > 25).length / Math.max(1, steps.length) * 100,
      hr: ['pre', 'time', 'miss', 'noprog'].map(k => steps.filter(x => x.hr && x.hr[k]).length / Math.max(1, steps.length) * 100),
      preReveal: steps.filter(x => x.n > 1 && x.hr && x.hr.pre && !x.wrong).length / Math.max(1, steps.filter(x => x.n > 1).length) * 100,
      firstOk: steps.filter(x => x.n > 1 && !x.wrong).length / Math.max(1, steps.filter(x => x.n > 1).length) * 100, done: done.length / ss.length * 100,
      sess: L.mean(done.map(s => s.time)) / 60, sessP90: L.pct(done.map(s => s.time), 0.9) / 60,
      chap: L.mean(chaps.map(c => c.dur)), chapP10: L.pct(chaps.map(c => c.dur), 0.1), chapP90: L.pct(chaps.map(c => c.dur), 0.9),
      cut: chaps.filter(c => c.cut).length / Math.max(1, chaps.length) * 100,
      round: L.mean(rounds.map(r => r.dur)), roundP90: L.pct(rounds.map(r => r.dur), 0.9),
      step: L.mean(steps.map(x => x.dur)), stepP90: L.pct(steps.map(x => x.dur), 0.9), stepMax: Math.max(0, ...steps.map(x => x.dur)),
      stall40: steps.filter(x => x.dur > 40).length,
      st3: st[0], st2: st[1], st1: st[2], wrong: L.mean(rounds.map(r => r.wrong)), nameTap: L.mean(rounds.map(r => r.nameTap)),
      offTap: L.mean(rounds.map(r => r.offTap)), offPath: L.mean(rounds.map(r => r.offPath)), hint: L.mean(rounds.map(r => r.hint)), idle: L.mean(rounds.map(r => r.idle)),
      magicSteps: steps.filter(x => x.magic).length / Math.max(1, steps.length) * 100,
      talkRight: ss.reduce((a, s) => a + s.talkRight, 0) / Math.max(1, ss.reduce((a, s) => a + s.talks, 0)) * 100,
      nan: ss.filter(s => s.nan).length, stuckState: ss.filter(s => s.stuckState).length,
      idles: model === 'absent' ? (ss[0].idles || []).slice(0, 6).join(' ') : '' });
    if (model !== 'absent') {
      const tp = {};
      for (const c of chaps) (tp[c.topic] = tp[c.topic] || []).push(c.dur);
      for (const t of Object.keys(tp)) {
        const sx = steps.filter(x => x.topic === t);
        topicRows.push({ model: model + (vp ? '@' + vp : ''), age: +age, topic: t, n: tp[t].length, mean: L.mean(tp[t]), p90: L.pct(tp[t], 0.9),
          round: L.mean(rounds.filter(r => r.topic === t).map(r => r.dur)), step: L.mean(sx.map(x => x.dur)), stepMax: Math.max(0, ...sx.map(x => x.dur)),
          magic: sx.filter(x => x.magic).length / Math.max(1, sx.length) * 100 });
      }
    }
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
  topicRows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age || a.topic.localeCompare(b.topic));
  return { rows, topicRows };
}

function table(rows, topicRows) {
  const f = L.f1, out = [];
  out.push('| model | age | n | done % | session min (p90) | chapter s mean [p10–p90] | cut % | round s (p90) | step s mean (p90, max) | steps > 40 s | stars 3/2/1 % | wrong / nameTap / offTap / offPath per round | hints / idle per round | magic-rain steps % | talk right % | NaN / stuck |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.n} | ${f(r.done)} | ${f(r.sess)} (${f(r.sessP90)}) | ${f(r.chap)} [${f(r.chapP10)}–${f(r.chapP90)}] | ${f(r.cut)} | ${f(r.round)} (${f(r.roundP90)}) | ${f(r.step)} (${f(r.stepP90)}, ${f(r.stepMax)}) | ${r.stall40} | ${f(r.st3)}/${f(r.st2)}/${f(r.st1)} | ${r.wrong.toFixed(2)} / ${r.nameTap.toFixed(2)} / ${r.offTap.toFixed(2)} / ${r.offPath.toFixed(2)} | ${r.hint.toFixed(2)} / ${r.idle.toFixed(2)} | ${f(r.magicSteps)} | ${f(r.talkRight)} | ${r.nan} / ${r.stuckState}${r.idles ? ' · idle at ' + r.idles : ''} |`);
  out.push('', '### Per step and touch classification (intent:outcome counts from the child model)', '', '| model | age | misses / step | steps with a hint % | steps > 25 s % | tap→wrong % | tap→offPath % | trace→wrong % (misread) | hint steps % by cause pre-touch / 8 s no progress / 2 misses / 2 no-progress | choice steps: no miss % (answer shown before any touch %) | trace outcomes | tap outcomes |', '|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) {
    const lg = r.logs || {}, sum = re => Object.keys(lg).filter(k => re.test(k)).reduce((a, k) => a + lg[k], 0);
    const taps = sum(/^(tap|spam)[A-Za-z]*:/), tW = sum(/^(tap|spam)[A-Za-z]*:wrong$/), tO = sum(/^(tap|spam)[A-Za-z]*:offPath$/);
    const tr = sum(/^trace:/), trW = sum(/^trace:wrong$/);
    const top = re => Object.keys(lg).filter(k => re.test(k)).sort((a, b) => lg[b] - lg[a]).slice(0, 6).map(k => k.split(':')[0].replace(/^(tap|spam|flick)/, '$1') + '→' + k.split(':')[1] + ' ' + lg[k]).join(', ');
    out.push(`| ${r.model} | ${r.age} | ${r.missStep.toFixed(2)} | ${f(r.hintStep)} | ${f(r.stall25)} | ${taps ? (tW / taps * 100).toFixed(2) : '–'} | ${taps ? (tO / taps * 100).toFixed(1) : '–'} | ${tr ? (trW / tr * 100).toFixed(2) : '–'} | ${r.hr.map(f).join(' / ')} | ${f(r.firstOk)} (${f(r.preReveal)}) | ${top(/^trace:/)} | ${top(/^(tap|spam|flick)/)} |`);
  }
  out.push('', '| model | age | topic | chapters | chapter s mean | p90 | round s | step s (max) | magic % |', '|---|---|---|---|---|---|---|---|---|');
  for (const t of topicRows) out.push(`| ${t.model} | ${t.age} | ${t.topic} | ${t.n} | ${f(t.mean)} | ${f(t.p90)} | ${f(t.round)} | ${f(t.step)} (${f(t.stepMax)}) | ${f(t.magic)} |`);
  return out.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); res.push({ model: j.model, age: j.age, failed: String(e), rounds: [], chapters: [], steps: [] }); } }
    process.send(res, () => process.exit(0));
  });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < (model === 'absent' ? Math.min(N, 4) : N); i++)
    jobs.push({ model, age, seed: 1000 + i * 37 + age * 7 + (+get('seedoff', 0)), vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config: Object.assign({}, config, VPCONFIG[VPS[i % VPS.length]] || {}) });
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
    const head = `# hs_playtest ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)}${Object.keys(VPCONFIG).length ? ' vpconfig ' + JSON.stringify(VPCONFIG) : ''}${process.env.SIM_PATCH ? ' patch ' + process.env.SIM_PATCH : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    console.log(head + md);
    const dir = path.join(__dirname, 'out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'hs_' + TAG + '.md'), head + md + '\n');
    fs.writeFileSync(path.join(dir, 'hs_' + TAG + '.json'), JSON.stringify({ config, rows, topicRows }, null, 1));
    if (failed.length) process.exit(1);
  });
}
