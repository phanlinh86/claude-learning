#!/usr/bin/env node
// Bobo's Jungle Rocket — PACING + SPEECH playtest (report-only; never edits game code).
//   node tests/sim/hs_pacing.js [--n 100] [--ages 3,4,5,6,7] [--models typical,slow3,…] [--config '{…}'] [--latency 0.15]
//        [--stale 1000] [--jobs 2] [--tag base] [--vp all|ipadL,…]
// Each session runs the real world (rng / content / world / bot) through the real input API at 1/30 s frames AND the real
// i18n.js + voice.js on a fake clock + fake speechSynthesis (EN 0.07 s / char, VI 0.08 s / char at rate 0.9, scaled by 0.9 / rate;
// onstart latency --latency s), driven by a line-by-line port of main.js's speech policy (tests/sim/voice_sim.js).
// --stale N overrides Voice.LIFTOFF_STALE_MS (in-memory patch of voice.js). VOICE_PATCH=<json> applies other voice.js experiments.
// Measures: round / chapter / session, flights per round, rise → ask, right tap → next possible tap (aim + flight + collect + rise),
// last right → next round's question (finale + wipe + rise), finale, the countdown (dropped %, start after aim, "go!" vs launch /
// dock), the name line, prompt start delays, queue length, speech busy share, repetition (answer position, isle homes, targets).
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { fork } = require('child_process');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 100), config = JSON.parse(get('config', '{}')), LAT = +get('latency', 0.15), STALE = get('stale', '');
const MODELS = get('models', 'typical,slow3,tapper,spammer,boboFan,idle40,bot0.5,bot0.8,bot0.95').split(',');
const EXP = Object.fromEntries(get('exp', '').split(',').filter(Boolean).map(k => [k, true]));
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number), TAG = get('tag', 'base'), JOBS = +get('jobs', 2);

if (STALE && !process.env.VOICE_PATCH) {   // the in-memory LIFTOFF_STALE_MS experiment
  const pf = path.join(os.tmpdir(), 'bj_voice_patch_' + process.pid + '.json');
  fs.writeFileSync(pf, JSON.stringify({ 'voice.js': [['LIFTOFF_STALE_MS = 1000', 'LIFTOFF_STALE_MS = ' + (+STALE)]] }));
  process.env.VOICE_PATCH = pf;
}
const L = require('./lib');
const VS = require('./voice_sim');
const VPS = get('vp', 'all') === 'all' ? Object.keys(L.VIEWPORTS) : get('vp').split(',');

async function runOne(o) {
  const w = L.mkWorld(o);
  const kid = L.makeModel(o.model, w, o.age, o.seed + 1);
  const vs = VS.create(w, { lang: o.lang, latency: o.latency, exp: o.exp });
  const S = { model: o.model, age: o.age, lang: o.lang, vp: o.vp, done: false, time: 0, rounds: [], chapters: [], flights: [], gaps: [], roundGaps: [],
    busy: 0, frames: 0, maxQ: 0, tapsInPrompt: 0, rightTaps: 0, pos: [], homeReuse: [], sameTarget: 0, targetPairs: 0, stuck: false };
  w.newSession();
  const dt = 1 / 30, cap = 1800;
  let t = 0, R = null, chap = null, F = null, lastRight = null, wasPlay = false, prevHomes = null, prevSig = null, lastChange = 0, sig = '';
  const thingSig = th => th ? [th.kind, th.color || '', th.text || th.obj || th.shape || th.animal || (th.n != null ? th.n : ''), th.big === false ? 's' : 'b'].join(':') : '';
  while (w.state !== 'sessionDone' && t < cap) {
    kid.step(dt); w.update(dt); t += dt;
    await vs.advance(w.time);
    const evs = w.drainEvents();
    for (const e of evs) {
      if (kid.onEvent) kid.onEvent(e);
      vs.onEvent(e);
      switch (e.type) {
        case 'level': chap = { t0: w.time, rounds: 0 }; break;
        case 'round': R = { lvl: w.level, t0: w.time, k: e.k, m: e.m, mode: e.mode, ri: e.round, short: e.short, ask: -1, finale0: 0, finale: 0, stars: 0, hints: 0, wrong: 0 }; break;
        case 'ask': if (R && R.ask < 0) R.ask = w.time - R.t0; // fall through
        case 'next': {   // a flight's isles are up: answer position, home reuse vs the previous round's first flight, targets
          const isl = w.isles.filter(m => m.flight === w.flight && m.state === 'rest').sort((a, b) => a.x - b.x);
          const ti = isl.findIndex(m => m.target);
          if (ti >= 0) S.pos.push({ m: isl.length, i: ti });
          if (e.type === 'ask') {
            const homes = isl.map(m => ({ x: m.x, y: m.y }));
            if (prevHomes) S.homeReuse.push(homes.filter(h => prevHomes.some(p => Math.hypot(p.x - h.x, p.y - h.y) < 48)).length / Math.max(1, homes.length));
            prevHomes = homes;
            const tg = isl.find(m => m.target), sg = tg ? thingSig(tg.thing) : '';
            if (prevSig != null && sg) { S.targetPairs++; if (sg === prevSig) S.sameTarget++; }
            prevSig = sg;
          }
          break;
        }
        case 'right': {
          S.rightTaps++;
          const cur = vs.V.currentTag();
          if (cur === 'prompt') S.tapsInPrompt++;
          F = { right: w.time, flight: e.flight, last: e.left === 0, aim: -1, launch: -1, dock: -1, lift: null, name: null };   // fix round 2: the name line comes at the dock
          S.flights.push(F); lastRight = F;
          break;
        }
        case 'aim': if (F) { F.aim = w.time; F.lift = vs.lines[vs.lines.length - 1]; } break;
        case 'launch': if (F) F.launch = w.time; break;
        case 'dock': if (F) { F.dock = w.time; const nl = vs.lines[vs.lines.length - 1]; F.name = nl && nl.tag === 'right' ? nl : null; } break;
        case 'wrong': if (R) R.wrong++; break;
        case 'hint': if (R) R.hints++; break;
        case 'finale': if (R) R.finale0 = w.time; break;
        case 'roundDone': if (R) { R.stars = e.stars; R.finale = w.time - R.finale0; R.done = w.time; S.rounds.push(R); if (chap) chap.rounds++; } break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); } chap = null; lastRight = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
    // the next possible tap: the world becomes interactive again
    const play = w.interactive;
    if (play && !wasPlay && lastRight) {
      const g = w.time - lastRight.right;
      if (lastRight.last) S.roundGaps.push(g); else S.gaps.push(g);
      lastRight = null;
    }
    wasPlay = play;
    if (w.state === 'round') { S.frames++; if (vs.busy()) S.busy++; S.maxQ = Math.max(S.maxQ, vs.queueLen()); }
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.flight;
    if (s2 !== sig) { sig = s2; lastChange = t; } else if (t - lastChange > 200) { S.stuck = s2; break; }
  }
  await vs.advance(w.time + 15);   // let the last lines finish
  S.time = w.time;
  // speech summary (compact: the parent only needs numbers)
  const lines = vs.lines;
  S.lines = lines.length; S.linesSpoken = lines.filter(l => l.start >= 0).length;
  S.byTag = {};
  for (const l of lines) {
    const k = l.tag || 'untagged', b = S.byTag[k] || (S.byTag[k] = { n: 0, spoken: 0, dropped: {}, wait: [], qlen: [] });
    b.n++; if (l.start >= 0) { b.spoken++; b.wait.push((l.start - l.t0) / 1000); } else { const r = l.reason || 'pending'; b.dropped[r] = (b.dropped[r] || 0) + 1; }
    b.qlen.push(l.qlen);
  }
  S.flights = S.flights.map(f => ({ last: f.last, aim: f.aim - f.right, fly: f.dock - f.launch,
    liftStart: f.lift && f.lift.start >= 0 ? f.lift.start / 1000 - f.aim : null, liftEnd: f.lift && f.lift.end >= 0 && f.lift.start >= 0 ? f.lift.end / 1000 : null,
    liftReason: f.lift ? f.lift.reason : 'none', launch: f.launch, dock: f.dock, nameText: f.name && f.name.tag === 'right' ? f.name.text.length : 0,
    nameSpoken: f.name && f.name.tag === 'right' ? f.name.start >= 0 : null }))
    .map(f => Object.assign(f, { goVsLaunch: f.liftEnd != null ? f.liftEnd - f.launch : null, goVsDock: f.liftEnd != null ? f.liftEnd - f.dock : null }));
  return S;
}

const mean = L.mean, pct = L.pct, f1 = L.f1, f2 = x => (+x).toFixed(2);
function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [];
  for (const key of Object.keys(by)) {
    const ss = by[key], [model, age] = key.split('|');
    const rounds = ss.flatMap(s => s.rounds), chaps = ss.flatMap(s => s.chapters), done = ss.filter(s => s.done), fl = ss.flatMap(s => s.flights);
    const lift = fl.filter(f => f.liftReason !== 'none'), liftSp = lift.filter(f => f.liftStart != null);
    const gaps = ss.flatMap(s => s.gaps), rg = ss.flatMap(s => s.roundGaps);
    const tag = k => { const all = ss.map(s => s.byTag[k]).filter(Boolean); const n = all.reduce((a, b) => a + b.n, 0), sp = all.reduce((a, b) => a + b.spoken, 0);
      const w = all.flatMap(b => b.wait); const dr = {}; all.forEach(b => Object.entries(b.dropped).forEach(([r, c]) => { dr[r] = (dr[r] || 0) + c; }));
      return { n, spoken: n ? sp / n * 100 : 0, waitP50: pct(w, 0.5), waitP90: pct(w, 0.9), dropped: dr, q2: all.flatMap(b => b.qlen).filter(q => q >= 2).length / Math.max(1, n) * 100 }; };
    const nR = Math.max(1, rounds.length);
    const pos = ss.flatMap(s => s.pos);
    const posDist = m => { const p = pos.filter(q => q.m === m); return [0, 1, 2].slice(0, m).map(i => p.filter(q => q.i === i).length / Math.max(1, p.length) * 100); };
    rows.push({ model, age: +age, n: ss.length, done: done.length / ss.length * 100, stuck: ss.filter(s => s.stuck).length,
      sess: mean(done.map(s => s.time)) / 60, sessP50: pct(done.map(s => s.time), 0.5) / 60, sessP90: pct(done.map(s => s.time), 0.9) / 60,
      chap: mean(chaps.map(c => c.dur)), chapP50: pct(chaps.map(c => c.dur), 0.5), chapP90: pct(chaps.map(c => c.dur), 0.9), chap4: chaps.filter(c => c.rounds >= 4).length / Math.max(1, chaps.length) * 100,
      chap1: mean(ss.map(s => s.chapters[0] && s.chapters[0].dur).filter(Boolean)),
      ch1St3: rounds.filter(r => r.lvl === 0).filter(r => r.stars === 3).length / Math.max(1, rounds.filter(r => r.lvl === 0).length) * 100,
      ch1Hint: rounds.filter(r => r.lvl === 0).filter(r => r.hints > 0).length / Math.max(1, rounds.filter(r => r.lvl === 0).length) * 100,
      round: mean(rounds.map(r => r.done - r.t0)), roundP90: pct(rounds.map(r => r.done - r.t0), 0.9), roundMax: Math.max(0, ...rounds.map(r => r.done - r.t0)),
      over120: rounds.filter(r => r.done - r.t0 > 120).length,
      k: mean(rounds.map(r => r.k)), m: mean(rounds.map(r => r.m)), rise: mean(rounds.map(r => r.ask)), finale: mean(rounds.map(r => r.finale)),
      gap: mean(gaps), gapP10: pct(gaps, 0.1), gapP90: pct(gaps, 0.9), rgap: mean(rg), rgapP90: pct(rg, 0.9),
      aim: mean(fl.map(f => f.aim)), fly: mean(fl.map(f => f.fly)),
      hintsR: mean(rounds.map(r => r.hints)), hintRounds: rounds.filter(r => r.hints > 0).length / nR * 100,
      st: [3, 2, 1].map(n => rounds.filter(r => r.stars === n).length / nR * 100),
      liftDrop: lift.length ? (lift.length - liftSp.length) / lift.length * 100 : 0,
      liftReasons: (() => { const d = {}; lift.filter(f => f.liftStart == null).forEach(f => { d[f.liftReason] = (d[f.liftReason] || 0) + 1; }); return d; })(),
      liftStartP50: pct(liftSp.map(f => f.liftStart), 0.5), liftStartP90: pct(liftSp.map(f => f.liftStart), 0.9),
      goBeforeLaunch: liftSp.filter(f => Math.abs(f.goVsLaunch) <= 0.35).length / Math.max(1, lift.length) * 100,
      goInFlight: liftSp.filter(f => f.goVsLaunch > 0.35 && f.goVsDock <= 0).length / Math.max(1, lift.length) * 100,
      goAfterDock: liftSp.filter(f => f.goVsDock > 0).length / Math.max(1, lift.length) * 100,
      goVsLaunchP50: pct(liftSp.map(f => f.goVsLaunch), 0.5),
      nameSpoken: fl.filter(f => f.nameSpoken != null).length ? fl.filter(f => f.nameSpoken).length / fl.filter(f => f.nameSpoken != null).length * 100 : 0,
      tapsInPrompt: ss.reduce((a, s) => a + s.tapsInPrompt, 0) / Math.max(1, ss.reduce((a, s) => a + s.rightTaps, 0)) * 100,
      busy: ss.reduce((a, s) => a + s.busy, 0) / Math.max(1, ss.reduce((a, s) => a + s.frames, 0)) * 100,
      maxQ: Math.max(0, ...ss.map(s => s.maxQ)), linesMin: mean(ss.map(s => s.lines / (s.time / 60))),
      prompt: tag('prompt'), right: tag('right'), count: tag('count'), wrong: tag('wrong'), liftoff: tag('liftoff'), lantern: tag('lantern'), idle: tag('idle'), poke: tag('poke'),
      pos2: posDist(2), pos3: posDist(3), homeReuse: mean(ss.flatMap(s => s.homeReuse)) * 100,
      sameTarget: ss.reduce((a, s) => a + s.sameTarget, 0) / Math.max(1, ss.reduce((a, s) => a + s.targetPairs, 0)) * 100 });
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
  return rows;
}
function table(rows) {
  const o = [];
  o.push('### Pacing', '', '| model | age | n | done % / stuck | session min mean (p50, p90) | chapter s mean (p50, p90) · 1st chapter s (3★ %, hint rounds %) | 4-round chapters % | round s mean (p90, max) · > 120 s | flights × isles | rise → ask s | right → next tap s mean [p10–p90] | last right → next question s mean (p90) | finale s | hints / round (rounds with a hint %) | stars 3/2/1 % |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.n} | ${f1(r.done)} / ${r.stuck} | ${f1(r.sess)} (${f1(r.sessP50)}, ${f1(r.sessP90)}) | ${f1(r.chap)} (${f1(r.chapP50)}, ${f1(r.chapP90)}) · ${f1(r.chap1)} (${f1(r.ch1St3)}, ${f1(r.ch1Hint)}) | ${f1(r.chap4)} | ${f1(r.round)} (${f1(r.roundP90)}, ${f1(r.roundMax)}) · ${r.over120} | ${f2(r.k)} × ${f2(r.m)} | ${f2(r.rise)} | ${f2(r.gap)} [${f2(r.gapP10)}–${f2(r.gapP90)}] | ${f1(r.rgap)} (${f1(r.rgapP90)}) | ${f2(r.finale)} | ${f2(r.hintsR)} (${f1(r.hintRounds)}) | ${r.st.map(f1).join('/')} |`);
  o.push('', '### Speech (real voice.js, fake synthesizer)', '', '| model | age | countdown dropped % (reasons) | countdown starts after aim s p50 / p90 | "go!" ends: at launch (±0.35 s) / later in flight / after dock % · p50 vs launch s | name line spoken % · wait p50/p90 s | next/ask prompt wait p50/p90 s · spoken % | count spoken % | right taps during a prompt % | speech busy % · max queue · lines/min | enqueued with ≥ 2 ahead % (prompt / right / liftoff) |', '|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${f1(r.liftDrop)} (${JSON.stringify(r.liftReasons).replace(/"/g, '')}) | ${f2(r.liftStartP50)} / ${f2(r.liftStartP90)} | ${f1(r.goBeforeLaunch)} / ${f1(r.goInFlight)} / ${f1(r.goAfterDock)} · ${f2(r.goVsLaunchP50)} | ${f1(r.nameSpoken)} · ${f2(r.right.waitP50)}/${f2(r.right.waitP90)} | ${f2(r.prompt.waitP50)}/${f2(r.prompt.waitP90)} · ${f1(r.prompt.spoken)} | ${f1(r.count.spoken)} | ${f1(r.tapsInPrompt)} | ${f1(r.busy)} · ${r.maxQ} · ${f1(r.linesMin)} | ${f1(r.prompt.q2)} / ${f1(r.right.q2)} / ${f1(r.liftoff.q2)} |`);
  o.push('', '### Repetition', '', '| model | age | answer position m=2 L/R % | m=3 L/M/R % | first-flight isle homes reused from the previous round % (< 48 px) | first target = previous round\'s first target % |', '|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.pos2.map(f1).join('/')} | ${r.pos3.map(f1).join('/')} | ${f1(r.homeReuse)} | ${f1(r.sameTarget)} |`);
  return o.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', async jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(await runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); res.push({ failed: String(e), model: j.model, age: j.age }); } }
    process.send(res, () => process.exit(0));
  });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) {
    if (model === 'slow3' && age > 4 && !get('models')) continue;
    for (let i = 0; i < N; i++) jobs.push({ model, age, seed: 5000 + i * 41 + age * 7, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config, latency: LAT, exp: EXP });
  }
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker'], { env: process.env }); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed), rows = summarize(list.filter(s => !s.failed));
    // per-language split of the countdown (the VI name lines are longer)
    const langRows = summarize(list.filter(s => !s.failed && /^(typical|bot0.8)$/.test(s.model)).map(s => Object.assign({}, s, { model: s.model + '·' + s.lang })));
    const head = `# hs_pacing ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)}, latency ${LAT}s${STALE ? ', LIFTOFF_STALE_MS ' + STALE : ''}${Object.keys(EXP).length ? ', exp ' + Object.keys(EXP).join('+') : ''}${process.env.VOICE_PATCH && !STALE ? ', VOICE_PATCH ' + process.env.VOICE_PATCH : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    const md = head + table(rows) + '\n\n## By language (typical, bot0.8)\n\n' + table(langRows);
    console.log(md);
    const dir = path.join(__dirname, 'out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'pace_' + TAG + '.md'), md + '\n');
    fs.writeFileSync(path.join(dir, 'pace_' + TAG + '.json'), JSON.stringify({ config, rows, langRows }, null, 1));
    if (failed.length) { console.log('FAIL: ' + failed.length + ' sessions failed'); process.exit(1); }
  }).catch(e => { console.error(e); process.exit(1); });
}
