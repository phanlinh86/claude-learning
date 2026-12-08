#!/usr/bin/env node
// Coco's Coconut Rocket — playtester sim: pacing, dead time and AIM SLIPS (report-only; never edits game/js).
//   node tests/sim/hs_slip.js [--n 30] [--ages 3,4,5,6,7] [--models typical,sling,shaky,forward,short,slow3,tapper,spammer,bot0.5,bot0.8,bot1]
//                            [--config '{…}'] [--patch file.json] [--jobs 2] [--tag x]
// --patch = a CR_PATCH file ({"world.js": [[old, new], …]}) applied IN MEMORY to the source (a logic experiment; game files untouched).
// Per model × age: session / chapter / round s, stuck rounds (> 120 s) / stuck states (no change 200 s), stars, hints / assists, plops,
// and per slingshot launch WHAT THE CHILD MEANT (the model's intent) vs where the rocket went:
//   slip  = meant the RIGHT island, the arc had snapped to a WRONG one → a wrong landing that is not a wrong answer
//   wrongA = meant a wrong island (a real wrong answer) and landed there;  rescued = meant a wrong island, landed on the right one
// + the aim dwell at release (s the arc was snapped on that island), the bearing gap target ↔ slipped island,
// + dead time: launch → dock (flight), dock → next play (collect + home + rise + ask), wrong launch → play again (bounce), ask/next → play.
// Output: tests/sim/out/slip_<tag>.md + .json.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
if (get('patch')) process.env.CR_PATCH = path.resolve(get('patch'));
const L = require('./lib');

const N = +get('n', 30), config = JSON.parse(get('config', '{}'));
const MODELS = get('models', 'typical,sling,shaky,forward,short,slow3,tapper,spammer,bot0.5,bot0.8,bot1').split(',');
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number), TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);
const DEG = 180 / Math.PI;

function runOne(o) {
  const w = L.mkWorld(o), d = L.makeModel(o.model, w, o.age, o.seed + 1);
  const S = { model: o.model, age: o.age, done: false, time: 0, stuckState: false, rounds: [], chapters: [], nan: false,
    pullLaunch: 0, pullRightMeant: 0, slip: 0, wrongA: 0, rescued: 0, slipWrong: 0, tapWrong: 0, plops: 0, plopMeantRight: 0,
    dwellSlip: [], dwellWrongA: [], dwellRight: [], gapSlip: [], gapAll: [], deadRight: [], deadBounce: [], flightT: [], askToPlay: [],
    dockToPlay: [], deadEnd: [], homeT: [], pouchToPlay: [], askWait: [], hintR: 0, assistR: 0 };
  // timestamp aim changes as they happen (inside pointerMove / pointerUp)
  let aimId = null, aimT = 0;
  const emit = w._emit.bind(w);
  w._emit = e => { if (e.type === 'aimChange') { aimId = e.id; aimT = w.time; } return emit(e); };
  w.newSession();
  const dt = 1 / 30, cap = 1800;
  let t = 0, sig = '', last = 0, R = null, chap = null, prevR = null, wasPlay = false;
  let tLaunch = -1, launchWrong = false, tDock = -1, tPouch = -1, tAsk = -1, endFlight = false;
  while (w.state !== 'sessionDone' && t < cap) {
    d.step(dt); w.update(dt); t += dt;
    if (!Number.isFinite(w.rocket.x + w.rocket.y)) { S.nan = true; break; }
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.flight;
    if (s2 !== sig) { sig = s2; last = t; } else if (t - last > 200) { S.stuckState = s2; break; }
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      const it = d.intent;
      switch (e.type) {
        case 'level': chap = { t0: w.time, rounds: 0 }; break;
        case 'round': R = { t0: w.time, wrong: 0, slip: 0, plop: 0, hint: 0, assist: 0, stars: 0 }; break;
        case 'ask': case 'next': tAsk = w.time; break;
        case 'launch': {
          tLaunch = w.time; launchWrong = e.wrong; endFlight = false;
          if (e.tap) break;
          S.pullLaunch++;
          const T = w.isleById(e.id), tgt = w._target ? w._target() : null;
          const dwell = (aimId === e.id || aimId === null) ? w.time - aimT : 0;
          if (it && it.kind === 'pull' && w.time - it.t < 6) {
            if (it.right) {
              S.pullRightMeant++;
              if (e.wrong) {
                S.slip++; if (R) R.slip++; S.dwellSlip.push(dwell);
                if (tgt && T) { const p = w.layout.pad, a1 = Math.atan2(T.y - p.y, T.x - p.x), a2 = Math.atan2(tgt.y - p.y, tgt.x - p.x); let g = Math.abs(a1 - a2) * DEG; if (g > 180) g = 360 - g; S.gapSlip.push(g); }
              } else S.dwellRight.push(dwell);
            } else if (e.id === it.id && e.wrong) { S.wrongA++; S.dwellWrongA.push(dwell); }
            else if (!e.wrong) S.rescued++;
            else S.slipWrong++;
          }
          break;
        }
        case 'plop': S.plops++; if (R) R.plop++; if (it && it.kind === 'pull' && it.right && w.time - it.t < 6) S.plopMeantRight++; break;
        case 'wrong': if (R) R.wrong++; if (!e.landed) S.tapWrong++; break;
        case 'dock': tDock = w.time; if (tLaunch >= 0) S.flightT.push(w.time - tLaunch); break;
        case 'home': if (tDock >= 0) S.homeT.push(w.time - tDock); break;
        case 'pouch': tPouch = w.time; break;
        case 'finale': endFlight = true; break;
        case 'hint': if (R) R.hint++; break;
        case 'assist': if (R) R.assist++; break;
        case 'roundDone': if (R) { R.stars = e.stars; prevR = R; } break;
        case 'levelDone': endFlight = 'chapter';   // the chapter break (Talk time, levelDone) is not dead time of a round
          if (chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); } chap = null; break;
        case 'sessionDone': S.done = true; break;
      }
      if ((e.type === 'round' || e.type === 'talk') && prevR) { prevR.dur = w.time - prevR.t0; S.rounds.push(prevR); if (chap) chap.rounds++; prevR = null; }
    }
    const play = w.interactive;
    if (play && !wasPlay) {
      if (tLaunch >= 0 && endFlight) { if (endFlight === true) S.deadEnd.push(w.time - tLaunch); }
      else if (tLaunch >= 0) { (launchWrong ? S.deadBounce : S.deadRight).push(w.time - tLaunch); if (!launchWrong && tDock >= tLaunch) S.dockToPlay.push(w.time - tDock); if (tPouch >= tLaunch && !launchWrong) S.pouchToPlay.push(w.time - tPouch); }
      if (tAsk >= 0) S.askToPlay.push(w.time - tAsk);
      tLaunch = -1; tAsk = -1;
    }
    wasPlay = play;
  }
  S.time = w.time;
  return S;
}

const cat = (ss, k) => ss.flatMap(s => s[k]);
const sum = (ss, k) => ss.reduce((a, s) => a + s[k], 0);
function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|'), rounds = ss.flatMap(s => s.rounds), chaps = ss.flatMap(s => s.chapters), nR = Math.max(1, rounds.length);
    const done = ss.filter(s => s.done), st = [3, 2, 1].map(n => rounds.filter(r => r.stars === n).length / nR * 100);
    const pm = Math.max(1, sum(ss, 'pullRightMeant')), pl = Math.max(1, sum(ss, 'pullLaunch'));
    rows.push({ model, age: +age, n: ss.length, done: done.length / ss.length * 100,
      sess: L.mean(done.map(s => s.time)) / 60, sessP90: L.pct(done.map(s => s.time), 0.9) / 60, sessMax: Math.max(0, ...done.map(s => s.time)) / 60,
      chap: L.mean(chaps.map(c => c.dur)), chapP10: L.pct(chaps.map(c => c.dur), 0.1), chapP90: L.pct(chaps.map(c => c.dur), 0.9),
      round: L.mean(rounds.map(r => r.dur)), roundP90: L.pct(rounds.map(r => r.dur), 0.9), maxRound: Math.max(0, ...rounds.map(r => r.dur)),
      stuck: rounds.filter(r => r.dur > 120).length, stuckState: ss.filter(s => s.stuckState).length, nan: ss.filter(s => s.nan).length,
      st3: st[0], st2: st[1], st1: st[2], wrong: L.mean(rounds.map(r => r.wrong)), plopR: L.mean(rounds.map(r => r.plop)),
      hintR: rounds.filter(r => r.hint > 0).length / nR * 100, assistR: rounds.filter(r => r.assist > 0).length / nR * 100,
      slipR: L.mean(rounds.map(r => r.slip)), slipPct: sum(ss, 'slip') / pm * 100, slipOfWrongLand: sum(ss, 'slip') / Math.max(1, sum(ss, 'slip') + sum(ss, 'wrongA') + sum(ss, 'slipWrong')) * 100,
      wrongA: sum(ss, 'wrongA') / pl * 100, rescued: sum(ss, 'rescued') / Math.max(1, sum(ss, 'rescued') + sum(ss, 'wrongA') + sum(ss, 'slipWrong')) * 100,
      plopMeant: sum(ss, 'plopMeantRight') / pm * 100,
      dwellSlip: L.pct(cat(ss, 'dwellSlip'), 0.5), dwellSlip90: L.pct(cat(ss, 'dwellSlip'), 0.9), dwellWrongA: L.pct(cat(ss, 'dwellWrongA'), 0.5), dwellRight: L.pct(cat(ss, 'dwellRight'), 0.5),
      gapSlip: L.pct(cat(ss, 'gapSlip'), 0.5), gapSlip10: L.pct(cat(ss, 'gapSlip'), 0.1),
      flightT: L.mean(cat(ss, 'flightT')), deadRight: L.mean(cat(ss, 'deadRight')), deadRightP90: L.pct(cat(ss, 'deadRight'), 0.9), dockToPlay: L.mean(cat(ss, 'dockToPlay')),
      homeT: L.mean(cat(ss, 'homeT')), pouchToPlay: L.mean(cat(ss, 'pouchToPlay')), deadBounce: L.mean(cat(ss, 'deadBounce')), askToPlay: L.mean(cat(ss, 'askToPlay')), deadEnd: L.mean(cat(ss, 'deadEnd')), askToPlayMax: Math.max(0, ...cat(ss, 'askToPlay')) });
  }
  rows.sort((a, b) => MODELS.indexOf(a.model) - MODELS.indexOf(b.model) || a.age - b.age);
  return rows;
}
function table(rows) {
  const f = L.f1, f2 = x => (+x).toFixed(2), out = [];
  out.push('| model | age | n | session min (p90, max) | chapter s [p10–p90] | round s (p90, max) | stuck rounds / states / NaN | stars 3/2/1 % | wrong / round | plops / round | hint % · assist % rounds |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.n} | ${f(r.sess)} (${f(r.sessP90)}, ${f(r.sessMax)}) | ${f(r.chap)} [${f(r.chapP10)}–${f(r.chapP90)}] | ${f(r.round)} (${f(r.roundP90)}, ${f(r.maxRound)}) | ${r.stuck} / ${r.stuckState} / ${r.nan} | ${f(r.st3)}/${f(r.st2)}/${f(r.st1)} | ${f2(r.wrong)} | ${f2(r.plopR)} | ${f(r.hintR)} · ${f(r.assistR)} |`);
  out.push('', '| model | age | SLIPS / round | slip % of pulls meant right | slips % of wrong landings | real wrong answers % of pulls · rescued % | plop % of right pulls | dwell s at release: slip / wrong-answer / right (median) · slip p90 | bearing gap of a slip ° (median, p10) |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${f2(r.slipR)} | ${f(r.slipPct)} | ${f(r.slipOfWrongLand)} | ${f(r.wrongA)} · ${f(r.rescued)} | ${f(r.plopMeant)} | ${f2(r.dwellSlip)} / ${f2(r.dwellWrongA)} / ${f2(r.dwellRight)} · ${f2(r.dwellSlip90)} | ${f(r.gapSlip)} (${f(r.gapSlip10)}) |`);
  out.push('', '| model | age | flight s | mid-round right launch → play again s (p90) | dock → play s | dock → home flight starts s | pouch → play s | wrong launch → play again s | last launch → next round play s | ask/next → play s (max) |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${f2(r.flightT)} | ${f2(r.deadRight)} (${f2(r.deadRightP90)}) | ${f2(r.dockToPlay)} | ${f2(r.homeT)} | ${f2(r.pouchToPlay)} | ${f2(r.deadBounce)} | ${f2(r.deadEnd)} | ${f2(r.askToPlay)} (${f2(r.askToPlayMax)}) |`);
  return out.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); res.push({ failed: String(e), model: j.model, age: j.age }); } }
    process.send(res, () => process.exit(0));
  });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) {
    if (model === 'slow3' && age > 4) continue;
    const n = /^(tapper|spammer)$|^bot/.test(model) ? Math.max(4, Math.round(N / 2)) : N;
    for (let i = 0; i < n; i++) jobs.push({ model, age, seed: 5000 + i * 41 + age * 13, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
  }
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
    const head = `# hs_slip ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)}${get('patch') ? ', patch ' + path.basename(get('patch')) : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    const md = head + table(rows);
    console.log(md);
    const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'slip_' + TAG + '.md'), md + '\n');
    fs.writeFileSync(path.join(dir, 'slip_' + TAG + '.json'), JSON.stringify({ config, patch: get('patch') || null, rows }, null, 1));
    const bad = rows.filter(r => r.stuckState || r.nan || (r.stuck && r.model !== 'slow3'));
    if (failed.length || bad.length) { console.log('\nFAIL: ' + failed.length + ' failed; ' + bad.map(r => r.model + '/' + r.age).join(', ')); process.exit(1); }
  }).catch(e => { console.error(e); process.exit(1); });
}
