#!/usr/bin/env node
// Nunu's Camp Peekaboo — targeted HIGH-SPEED probes (report-only; never edits game/js). Headless world + child models (lib.js).
//   node tests/sim/hs_probe.js [--n 40] [--ages 3,4,5,6,7] [--models typical,slow3,perfect,bot0.8,tapper] [--config '{…}'] [--jobs 2] [--tag x]
// Measures per model × age:
//   - asked friend hidden (up < 0.4) in the frame BEFORE the ask (the ask quick-pops it) and seconds of the open step it was down
//   - how long friends stay up per pop (distractors vs the asked friend), down times; rhythm pops per minute
//   - a typical child's "catch window": the asked friend's up stretch that contains the child's decision
//   - leap heights (px and × size) per viewport × layout mode × row
//   - surprises: when they spawn relative to the first ask, whether Nunu is still saying the prompt (estimated with main.js's
//     lineMs = 600 + 95 ms × chars of the real I18N prompt), whether the child's first touch had already happened, and when the
//     queued surprise line (sayWhenFree) would be spoken; how often a surprise tap happens BEFORE the step's answer
//   - fireflies outside summer (fault), surprises per chapter, peekTap / hint / stars per round
// Writes tests/sim/out/probe_<tag>.json + .md.
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const { fork } = require('child_process');
const L = require('./lib');
const { resolve } = require('../unit/load');
if (!L.CP.I18N) vm.runInThisContext(fs.readFileSync(resolve('i18n.js'), 'utf8'), { filename: 'i18n.js' });
const CP = L.CP;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const proto = JSON.parse(get('proto', '{}'));
const N = +get('n', 40), config = JSON.parse(get('config', '{}')), TAG = get('tag', 'probe'), JOBS = +get('jobs', 2);
const MODELS = get('models', 'typical,slow3,perfect,bot0.8,tapper').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const VPS = Object.keys(L.VIEWPORTS);
const lineMs = t => 600 + 95 * (t || '').length;   // main.js's estimate (rate 0.9)

function runOne(o) {
  const w = L.mkWorld(o), d = L.makeModel(o.model, w, o.age, o.seed + 1);
  w.newSession();
  let pendSurp = null;
  const P = o.proto || {};
  const S = { model: o.model, age: o.age, vp: o.vp, asks: 0, hidAtAsk: 0, stepDown: [], upDur: { t: [], d: [] }, downDur: [], leaps: [], surp: [], ffBad: 0, ffEv: [0, 0, 0, 0],
    rounds: [], chapters: [], peekTaps: 0, hints: 0, catchWin: [], pops: 0, playT: 0, done: false, time: 0, nan: 0 };
  const dt = 1 / 30; let t = 0, prevUp = {}, upAt = {}, downAt = {}, leap = {}, step = null, R = null, chap = null, lastAsk = null, promptEnd = 0, speakFree = 0;
  while (w.state !== 'sessionDone' && t < 1800) {
    d.step(dt); w.update(dt); t += dt;
    if (w.state === 'round' && w.phase === 'play') S.playT += dt;
    if (w.fireflies.length && w.level !== 1 && w.fireflies.some(f => f.state !== 'zip')) S.ffBad++;
    for (const c of w.drums) {
      if (!Number.isFinite(c.up) || !Number.isFinite(c.hop)) S.nan++;
      if (leap[c.id]) leap[c.id].peak = Math.max(leap[c.id].peak, c.hop);
    }
    if (step && w.interactive) { const a = w.answer(); if (a && a.wait) step.down += dt; }
    const evs = w.drainEvents();
    for (const e of evs) {
      if (d.onEvent) d.onEvent(e);
      const inPlay = w.state === 'round' && w.phase === 'play';
      switch (e.type) {
        case 'level': chap = { level: e.level, t0: w.time, rounds: 0, surprises: [] }; break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); } chap = null; break;
        case 'round': R = { t0: w.time, stars: 0, hints: 0, peekTaps: 0, surprise: e.surprise, ri: e.round, level: w.level, firstTouch: -1, rightAt: [] }; break;
        case 'roundDone': if (R) R.stars = e.stars; if (step) { S.stepDown.push(step.down); step = null; } break;
        case 'drumsOut': if (R) { pendSurp = null; R.dur = w.time - R.t0; S.rounds.push(R); if (chap) chap.rounds++; } R = null; break;
        case 'ask': {
          S.asks++;
          if (step) S.stepDown.push(step.down);
          step = { down: 0 };
          const a = w.answer(), id = a && a.drum;
          if (id != null && (prevUp[id] === undefined || prevUp[id] < 0.4)) S.hidAtAsk++;
          let txt = '';
          try { txt = CP.I18N.ask(o.lang, e.promptKey, Object.assign({ child: 'Mia' }, e.params || {}), { next: !e.first && e.step > 0 }); } catch (err) { txt = 'x'.repeat(40); }
          lastAsk = { t: w.time, first: e.first, id, len: txt.length };
          promptEnd = Math.max(promptEnd, w.time) + lineMs(txt) / 1000;   // queued behind whatever is playing (approx.)
          if (R && e.first) R.firstAskT = w.time;
          if (P.afterStep != null && e.first && w.age <= w.cfg.surpriseYoungAge && w.surprise) {   // PROPOSAL (sim only)
            const k = { lamb: '_lambNext', bird: '_birdNext', fireflies: '_firefliesNext' }[w.surprise];
            if (k && w[k] >= 0) { w[k] = -1; pendSurp = k; }
          }
          break;
        }
        case 'stepDone': {
          if (pendSurp && !e.last) { w[pendSurp] = P.spawnDelay != null ? P.spawnDelay : 0.3; w._waitAsk += P.afterStep; pendSurp = null; }
          else if (pendSurp && e.last) { w[pendSurp] = 0.1; pendSurp = null; }
          break;
        }
        case 'ring': if (R && e.judged && R.firstTouch < 0) R.firstTouch = w.time; break;
        case 'right': if (R) R.rightAt.push(w.time); promptEnd = w.time + 2.2; break;   // praise ≈ 2 s
        case 'peekTap': S.peekTaps++; if (R) R.peekTaps++; break;
        case 'hint': S.hints++; if (R) R.hints++; break;
        case 'peekUp': if (inPlay) { upAt[e.id] = w.time; if (!e.quick) S.pops++; if (downAt[e.id] != null) { S.downDur.push(w.time - downAt[e.id]); downAt[e.id] = null; } } break;
        case 'peekDown':
          if (inPlay && upAt[e.id] != null) {
            const c = w.drumById(e.id), isT = c && w._isTarget && w._isTarget(c);
            if (c && !c.done && c._wrongT < 0) (isT ? S.upDur.t : S.upDur.d).push(w.time - upAt[e.id]);
            upAt[e.id] = null; downAt[e.id] = w.time;
          }
          break;
        case 'leap': { const c = w.drumById(e.id); leap[e.id] = { peak: 0, size: c.size, row: c.row, mode: w.layout.mode, n: w.drums.length, plan: c.leapPeak, port: w.layout.portrait }; break; }
        case 'land': if (leap[e.id]) { S.leaps.push(leap[e.id]); delete leap[e.id]; } break;
        case 'lamb': case 'bird': case 'fireflies': {
          if (e.type === 'fireflies') S.ffEv[w.level % 4]++;
          const sinceAsk = lastAsk ? w.time - lastAsk.t : -1;
          S.surp.push({ type: e.type, level: w.level, step: w.step, sinceAsk, firstStep: !!(lastAsk && lastAsk.first && w.step === 0),
            duringPrompt: w.time < promptEnd, lineAt: Math.max(w.time, promptEnd) - (lastAsk ? lastAsk.t : w.time),
            beforeTouch: !!(R && R.firstTouch < 0), roundRef: R });
          break;
        }
        case 'lambTap': case 'birdTap': case 'fireflyTap': {
          const s = S.surp[S.surp.length - 1];
          if (s && s.tapT === undefined) { s.tapT = w.time; s.tapBeforeRight = !!(R && R.rightAt.length === 0); }
          break;
        }
        case 'sessionDone': S.done = true; break;
      }
    }
    for (const c of w.drums) prevUp[c.id] = c.up;
  }
  for (const s of S.surp) { const r = s.roundRef; s.answerDelay = r && r.rightAt.length && r.firstAskT != null ? r.rightAt[0] - r.firstAskT : null; delete s.roundRef; }
  S.time = w.time;
  return S;
}

const mean = L.mean, pct = L.pct, f1 = L.f1;
function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by).sort()) {
    const ss = by[k], [model, age] = k.split('|'), R = ss.flatMap(s => s.rounds), C = ss.flatMap(s => s.chapters), sp = ss.flatMap(s => s.surp);
    const ud = ss.flatMap(s => s.upDur.d), ut = ss.flatMap(s => s.upDur.t), dd = ss.flatMap(s => s.downDur), sd = ss.flatMap(s => s.stepDown);
    const nR = Math.max(1, R.length);
    rows.push({ model, age: +age, n: ss.length, done: ss.filter(s => s.done).length, nan: ss.reduce((a, s) => a + s.nan, 0),
      sess: mean(ss.map(s => s.time)) / 60, sessP90: pct(ss.map(s => s.time), 0.9) / 60, chap: mean(C.map(c => c.dur)), chapP10: pct(C.map(c => c.dur), 0.1), chapP90: pct(C.map(c => c.dur), 0.9),
      round: mean(R.map(r => r.dur)), stuck: R.filter(r => r.dur > 120).length,
      st: [3, 2, 1].map(x => R.filter(r => r.stars === x).length / nR * 100), hintsR: R.reduce((a, r) => a + r.hints, 0) / nR, hintRounds: R.filter(r => r.hints).length / nR * 100,
      peekTapR: R.reduce((a, r) => a + r.peekTaps, 0) / nR,
      asks: ss.reduce((a, s) => a + s.asks, 0), hidAtAsk: ss.reduce((a, s) => a + s.hidAtAsk, 0) / Math.max(1, ss.reduce((a, s) => a + s.asks, 0)) * 100,
      stepDownAny: sd.filter(x => x > 0.05).length / Math.max(1, sd.length) * 100, stepDownMean: mean(sd), stepDownP90: pct(sd, 0.9),
      upD: { n: ud.length, mean: mean(ud), p10: pct(ud, 0.1), p50: pct(ud, 0.5), p90: pct(ud, 0.9) }, upT: { n: ut.length, mean: mean(ut), p10: pct(ut, 0.1) },
      down: { mean: mean(dd), p90: pct(dd, 0.9) }, popsMin: ss.reduce((a, s) => a + s.pops, 0) / Math.max(1e-9, ss.reduce((a, s) => a + s.playT, 0) / 60),
      surp: { n: sp.length, perChap: sp.length / Math.max(1, C.length), firstStep: sp.filter(s => s.firstStep).length / Math.max(1, sp.length) * 100,
        sinceAsk: mean(sp.map(s => s.sinceAsk)), duringPrompt: sp.filter(s => s.duringPrompt).length / Math.max(1, sp.length) * 100,
        beforeTouch: sp.filter(s => s.beforeTouch).length / Math.max(1, sp.length) * 100, lineAt: mean(sp.map(s => s.lineAt)),
        tapBeforeRight: sp.filter(s => s.tapBeforeRight).length / Math.max(1, sp.length) * 100,
        answerDelay: mean(sp.filter(s => s.answerDelay != null).map(s => s.answerDelay)),
        answerDelayNo: mean(R.filter(r => !r.surprise && r.ri > 0 && r.rightAt.length && r.firstAskT != null).map(r => r.rightAt[0] - r.firstAskT)) },
      ffBad: ss.reduce((a, s) => a + s.ffBad, 0), ffEv: [0, 1, 2, 3].map(i => ss.reduce((a, s) => a + s.ffEv[i], 0)) });
  }
  return rows;
}
function leapTable(list) {
  const g = {};
  for (const s of list) for (const l of s.leaps) { const k = s.vp + ' ' + l.mode + ' n' + l.n + ' row' + l.row; (g[k] = g[k] || []).push(l); }
  const out = ['| viewport layout | leaps | peak px min / p10 / mean / max | × size min / mean | planned == flown |', '|---|---|---|---|---|'];
  for (const k of Object.keys(g).sort()) { const a = g[k], p = a.map(l => l.peak), r = a.map(l => l.peak / l.size);
    out.push(`| ${k} | ${a.length} | ${Math.min(...p).toFixed(0)} / ${pct(p, 0.1).toFixed(0)} / ${mean(p).toFixed(0)} / ${Math.max(...p).toFixed(0)} | ${Math.min(...r).toFixed(2)} / ${mean(r).toFixed(2)} | ${(a.filter(l => Math.abs(l.peak - l.plan) < 3).length / a.length * 100).toFixed(0)} % |`); }
  const all = list.flatMap(s => s.leaps.map(l => Object.assign({ vp: s.vp }, l)));
  const low = all.filter(l => l.peak < 50).length, low35 = all.filter(l => l.peak / l.size < 0.35).length;
  out.push('', `leaps < 50 px: ${(low / Math.max(1, all.length) * 100).toFixed(1)} % · < 0.35 size: ${(low35 / Math.max(1, all.length) * 100).toFixed(1)} % (n ${all.length})`);
  return out.join('\n');
}
function table(rows) {
  const o = ['| model | age | sess min (p90) | chapter s mean [p10–p90] | round s | stuck | 3/2/1★ % | hints/round (rounds %) | peekTaps/round | asked hidden at ask % | steps with a wait % (mean / p90 s) | distractor up s mean [p10 p50 p90] (n) | asked up s mean / p10 | down s mean / p90 | pops/min | NaN | fireflies off-summer frames · ff events by season |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${f1(r.sess)} (${f1(r.sessP90)}) | ${f1(r.chap)} [${f1(r.chapP10)}–${f1(r.chapP90)}] | ${f1(r.round)} | ${r.stuck} | ${r.st.map(f1).join('/')} | ${r.hintsR.toFixed(2)} (${f1(r.hintRounds)}) | ${r.peekTapR.toFixed(2)} | ${f1(r.hidAtAsk)} | ${f1(r.stepDownAny)} (${r.stepDownMean.toFixed(2)} / ${r.stepDownP90.toFixed(2)}) | ${r.upD.mean.toFixed(2)} [${r.upD.p10.toFixed(2)} ${r.upD.p50.toFixed(2)} ${r.upD.p90.toFixed(2)}] (${r.upD.n}) | ${r.upT.n ? r.upT.mean.toFixed(2) + ' / ' + r.upT.p10.toFixed(2) : '— (never ducks)'} | ${r.down.mean.toFixed(2)} / ${r.down.p90.toFixed(2)} | ${f1(r.popsMin)} | ${r.nan} | ${r.ffBad} · ${r.ffEv.join('/')} |`);
  o.push('', '| model | age | surprises | /chapter | in step 1 % | spawn s after ask | during prompt % | before 1st judged touch % | surprise line would start s after ask | tapped before the step\'s answer % | 1st answer s after 1st ask: surprise rounds / other rounds 2–4 |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) { const s = r.surp; o.push(`| ${r.model} | ${r.age} | ${s.n} | ${s.perChap.toFixed(2)} | ${f1(s.firstStep)} | ${s.sinceAsk.toFixed(2)} | ${f1(s.duringPrompt)} | ${f1(s.beforeTouch)} | ${s.lineAt.toFixed(2)} | ${f1(s.tapBeforeRight)} | ${s.answerDelay.toFixed(2)} / ${s.answerDelayNo.toFixed(2)} |`); }
  return o.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => { const res = []; for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('fail', JSON.stringify(j), e.stack); } } process.send(res, () => process.exit(0)); });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < N; i++) if (!/^slow/.test(model) || age <= 4)
    jobs.push({ model, age, seed: 5000 + i * 41 + age * 13, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config, proto });
  const parts = Array.from({ length: JOBS }, () => []); jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => { const c = fork(__filename, ['--worker']); c.on('message', res); c.on('error', rej); c.send(p); })))
    .then(rs => {
      const list = rs.flat(), rows = summarize(list);
      const md = `# hs_probe ${TAG} — ${list.length} sessions, config ${JSON.stringify(config)} proto ${JSON.stringify(proto)} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n` + table(rows) + '\n\n**Leaps** (flown peak hop px; all models)\n\n' + leapTable(list) + '\n';
      console.log(md);
      const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, 'probe_' + TAG + '.md'), md);
      fs.writeFileSync(path.join(dir, 'probe_' + TAG + '.json'), JSON.stringify({ config, rows }, null, 1));
    });
}
