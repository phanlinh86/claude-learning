#!/usr/bin/env node
// Tobi's Chalk Dots — high-speed headless playtest (report-only). Thousands of full sessions per age × child model × viewport,
// through the world's real input API (tests/sim/lib.js Finger: press / hold / wobble / lift, strokes one move per frame).
//   node tests/sim/playtest/run.js [--n 100] [--ages 3,4,5,6,7] [--models a,b] [--config '{…}'] [--jobs 2] [--tag base]
// → tests/sim/playtest/out/<tag>.json (per model × age aggregates + per-topic rows) and a markdown table on stdout.
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');
const L = require('../lib'), M = require('./models');
const TC = L.TC;

// The viewports asked for (logical px, short side 720) + the CSS short side (to convert a finger offset in CSS px).
const VPS = {
  iphoneL: { W: 1561, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, css: 393 },
  iphoneP: { W: 720, H: 1559, ins: { top: 108, right: 0, bottom: 62, left: 0 }, css: 393 },
  ipadL:   { W: 960, H: 720, ins: { top: 23, right: 0, bottom: 19, left: 0 }, css: 768 },
  ipadP:   { W: 720, H: 1029, ins: { top: 21, right: 0, bottom: 18, left: 0 }, css: 820 }
};
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 100), CONFIG = JSON.parse(get('config', '{}')), TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const MODELS = get('models', 'typical,slow3,high,tapper,spammer,sloppy,wrongstart,decoyfirst,absent,bot1,bot0.8,bot0.5').split(',');
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
// sim-only overrides of things that are not CONFIG keys: --pickn '{"6":[5,6]}' (TC.Content.PICK_N, content.js) and
// --patch reverse (world.js proposal: a sweep that STARTS on the asked dot counts as a tap on it — a line drawn backwards)
const PICKN = JSON.parse(get('pickn', '{}')), PATCH = get('patch', '');
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0), pct = L.pct;

function patchReverse(w) {
  const pu = w.pointerUp.bind(w);
  w.pointerUp = (x, y) => {
    const p = w._press, s = w.stepInfo;
    if (p && !w.drag && !p.dead && s && w.state === 'round' && w.phase === 'draw' && w._asked && x !== undefined) {
      const d = w.dotScreen(s.target), mv = Math.max(p.maxD, Math.hypot(x - p.x, y - p.y));
      if (Math.hypot(p.x - d.x, p.y - d.y) <= d.r && mv >= w._tapMove()) { w._press = null; return w.tap(p.x, p.y); }
    }
    return pu(x, y);
  };
}
function runOne(o) {
  for (const a in (o.pickn || {})) TC.Content.PICK_N[a] = o.pickn[a];
  const vp = VPS[o.vp];
  const w = new TC.World({ seed: o.seed, age: o.age, lang: o.lang, config: o.config });
  w.setViewport(vp.W, vp.H, vp.ins); w.tapMoveMin = 24;
  const pt = String(o.patch || '').split(',');
  if (pt.includes('reverse')) patchReverse(w);
  if (pt.includes('bias') && vp.css < 600) {   // main.js / input.js proposal: on a phone, the touch point is read 16 CSS px lower
    const b = 16 * 720 / vp.css, d0 = w.pointerDown.bind(w), m0 = w.pointerMove.bind(w), u0 = w.pointerUp.bind(w);
    w.pointerDown = (x, y) => d0(x, y + b); w.pointerMove = (x, y) => m0(x, y + b); w.pointerUp = (x, y) => (x === undefined ? u0() : u0(x, y + b));
  }
  if (pt.includes('warm4') && !TC.Content._warm4) {   // content.js proposal: the warm-up has 4 dots at age 4 (makeRound as round 1, relabelled 0)
    const mk = TC.Content.makeRound; TC.Content._warm4 = true;
    TC.Content.makeRound = (topic, q) => { if (q && q.roundIndex === 0 && TC.Content.ageOf(q.age) === 4) { const r = mk(topic, Object.assign({}, q, { roundIndex: 1, short: true, surprise: null })); r.roundIndex = 0; r.surprise = null; return r; } return mk(topic, q); };
  }
  const kid = M.makeModel(o.model, w, o.age, o.seed + 1, 720 / vp.css);
  const quiet = o.model === 'absent';
  const inputs = [];   // pointerDown times in the draw phase
  const pd = w.pointerDown.bind(w);
  w.pointerDown = (x, y) => { if (w.state === 'round' && w.phase === 'draw') inputs.push(w.time); return pd(x, y); };
  const S = { model: o.model, age: o.age, vp: o.vp, done: false, time: 0, rounds: [], chapters: [], talks: 0, talkRight: 0, topics: null, stuck: false };
  w.newSession();
  const dt = 1 / 30, cap = quiet ? 300 : 1800;
  let R = null, chap = null, t = 0, prevAskKey = null;
  while (w.state !== 'sessionDone' && t < cap) {
    kid.step(dt); w.update(dt); t += dt;
    for (const e of w.drainEvents()) {
      if (kid.onEvent) kid.onEvent(e);
      switch (e.type) {
        case 'session': S.topics = e.levels; break;
        case 'level': chap = { topic: e.topic, t0: w.time, rounds: 0, talkT: 0, roundEnds: [] }; break;
        case 'round':
          R = { topic: w.topic, ri: e.round, t0: w.time, N: e.dots, mode: e.mode, tid: e.templateId, short: e.short, key: w.cur.key, wrong: 0, wrongDrag: 0, notYet: 0, dragCancel: 0,
            hint: 0, hintIdle: 0, assist: 0, idle: 0, connects: 0, byDrag: 0, asks: [], prog: [], firstAsk: 0, surprise: e.surprise, soft: 0 };
          prevAskKey = null; break;
        case 'ask':
          if (R) {
            if (e.first) R.firstAsk = w.time;
            R.prog.push(w.time);
            if (e.mode === 'pick') R.asks.push(JSON.stringify(e.params));
          }
          break;
        case 'wrong': if (R) { R.wrong++; if (e.byDrag) R.wrongDrag++; } break;
        case 'notYet': if (R) R.notYet++; break;
        case 'soft': if (R) R.soft++; break;
        case 'dragCancel': if (R) R.dragCancel++; break;
        case 'assist': if (R) R.assist++; break;
        case 'idle': if (R) R.idle++; break;
        case 'hint': if (R) { if (e.idle) R.hintIdle++; else R.hint++; } break;
        case 'connect': if (R) { R.connects++; if (e.byDrag) R.byDrag++; R.prog.push(w.time); } break;
        case 'close': if (R) { R.drawT = w.time - R.firstAsk; R.closeT = w.time; } break;
        case 'roundDone':
          if (R) {
            R.dur = w.time - R.t0; R.stars = e.stars;
            // longest no-progress gap in the draw phase, and the inputs made inside it
            let gap = 0, gapIn = 0;
            const P = R.prog.concat([R.closeT || w.time]);
            for (let i = 1; i < P.length; i++) {
              const g = P[i] - P[i - 1];
              if (g > gap) { gap = g; gapIn = inputs.filter(x => x > P[i - 1] && x < P[i]).length; }
            }
            R.gap = gap; R.gapIn = gapIn;
            delete R.prog;
            S.rounds.push(R); if (chap) { chap.rounds++; chap.roundEnds.push(w.time - chap.t0); }
          }
          R = null; break;
        case 'talk': S.talks++; if (chap) chap.talkT = w.time; break;
        case 'talkResult': if (e.correct) S.talkRight++; break;
        case 'levelDone': if (chap) { chap.dur = (chap.talkT || w.time) - chap.t0; chap.cut = chap.rounds < 4; S.chapters.push(chap); } chap = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
    if (!quiet && w.state === 'round' && w.phase === 'draw' && R) {   // a live stuck check (no session should ever stall)
      const last = Math.max(R.firstAsk || R.t0, ...(R.prog.length ? [R.prog[R.prog.length - 1]] : [0]));
      if (w.time - last > 240) { S.stuck = true; break; }
    }
  }
  S.time = w.time;
  S.kid = kid.stats || {};
  return S;
}

function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [], topics = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|');
    const rs = ss.flatMap(s => s.rounds), ch = ss.flatMap(s => s.chapters), done = ss.filter(s => s.done), nr = Math.max(1, rs.length);
    const pick = rs.filter(r => r.mode === 'pick' && r.asks.length);
    const warm = rs.filter(r => r.ri === 0), rest = rs.filter(r => r.ri > 0);
    const strokes = ss.reduce((a, s) => a + (s.kid.strokes || 0), 0), acc = ss.reduce((a, s) => a + (s.kid.accidental || 0), 0);
    // variety
    const distinctPics = ss.map(s => new Set(s.rounds.map(r => r.tid)).size), roundsPer = ss.map(s => s.rounds.length);
    const dupKeys = ss.map(s => s.rounds.length - new Set(s.rounds.map(r => r.key)).size);
    const backToBack = ss.map(s => s.rounds.filter((r, i) => i && s.rounds[i - 1].tid === r.tid).length);
    const ch4 = ss.map(s => { let n = 0; for (const c of [0, 1, 2, 3]) { const t = s.rounds.filter(r => r.topic === (s.topics || [])[c]).map(r => r.tid); if (new Set(t).size < t.length) n++; } return n; });
    // asked values
    const rep1 = pick.reduce((a, r) => a + r.asks.filter((x, i) => i && r.asks[i - 1] === x).length, 0);
    const repAny = pick.reduce((a, r) => a + (r.asks.length - new Set(r.asks).size), 0);
    const asksN = pick.reduce((a, r) => a + r.asks.length, 0);
    const warmPics = {}; warm.forEach(r => { warmPics[r.tid] = (warmPics[r.tid] || 0) + 1; });
    rows.push({ model, age: +age, n: ss.length, done: done.length / ss.length * 100, stuckSess: ss.filter(s => s.stuck).length,
      sess: mean(done.map(s => s.time)) / 60, sessP90: pct(done.map(s => s.time), 0.9) / 60, sessMax: Math.max(0, ...done.map(s => s.time)) / 60,
      chap: mean(ch.map(c => c.dur)), chapP10: pct(ch.map(c => c.dur), 0.1), chapP90: pct(ch.map(c => c.dur), 0.9),
      inBand: ch.filter(c => c.dur >= 60 && c.dur <= 100).length / Math.max(1, ch.length) * 100,
      over100: ch.filter(c => c.dur > 100).length / Math.max(1, ch.length) * 100, under60: ch.filter(c => c.dur < 60).length / Math.max(1, ch.length) * 100,
      cut: ch.filter(c => c.cut).length / Math.max(1, ch.length) * 100,
      cutAt: mean(ch.filter(c => c.cut).map(c => c.roundEnds[2] || 0)),
      round: mean(rs.map(r => r.dur)), roundP90: pct(rs.map(r => r.dur), 0.9),
      warm: mean(warm.map(r => r.dur)), warmDraw: mean(warm.map(r => r.drawT)), warm3: warm.filter(r => r.stars === 3).length / Math.max(1, warm.length) * 100,
      warmWrong: mean(warm.map(r => r.wrong)), restDraw: mean(rest.map(r => r.drawT)), rest3: rest.filter(r => r.stars === 3).length / Math.max(1, rest.length) * 100,
      warmPics,
      st3: rs.filter(r => r.stars === 3).length / nr * 100, st2: rs.filter(r => r.stars === 2).length / nr * 100, st1: rs.filter(r => r.stars === 1).length / nr * 100,
      wrong: mean(rs.map(r => r.wrong)), notYet: mean(rs.map(r => r.notYet)), soft: mean(rs.map(r => r.soft)), dragCancel: mean(rs.map(r => r.dragCancel)),
      drawn: rs.reduce((a, r) => a + r.byDrag, 0) / Math.max(1, rs.reduce((a, r) => a + r.connects, 0)) * 100,
      wrongDragShare: rs.reduce((a, r) => a + r.wrongDrag, 0) / Math.max(1, rs.reduce((a, r) => a + r.wrong, 0)) * 100,
      accidental: strokes ? acc / strokes * 100 : 0, strokes,
      hint: mean(rs.map(r => r.hint)), hintIdle: mean(rs.map(r => r.hintIdle)), hintRounds: rs.filter(r => r.hint + r.hintIdle > 0).length / nr * 100,
      assist: mean(rs.map(r => r.assist)), assistRounds: rs.filter(r => r.assist > 0).length / nr * 100, idle: mean(rs.map(r => r.idle)),
      gap30: rs.filter(r => r.gap > 30).length / nr * 100, gap30act: rs.filter(r => r.gap > 30 && r.gapIn >= 3).length / nr * 100, gapMax: Math.max(0, ...rs.map(r => r.gap)),
      gapP99: pct(rs.map(r => r.gap), 0.99),
      rep1, repAnyPct: asksN ? repAny / asksN * 100 : 0, asksN,
      distinctPics: mean(distinctPics), roundsPer: mean(roundsPer), dupKeys: dupKeys.reduce((a, b) => a + b, 0), backToBack: mean(backToBack), chapRepeat: ch4.reduce((a, b) => a + b, 0),
      talkRight: ss.reduce((a, s) => a + s.talkRight, 0) / Math.max(1, ss.reduce((a, s) => a + s.talks, 0)) * 100,
      kidKinds: model === 'wrongstart' ? ss.reduce((a, s) => { for (const q in s.kid.kinds) a[q] = (a[q] || 0) + s.kid.kinds[q]; return a; }, {}) : null });
    const tp = {};
    for (const c of ch) (tp[c.topic] = tp[c.topic] || []).push(c);
    for (const t of Object.keys(tp)) {
      const rr = rs.filter(r => r.topic === t);
      topics.push({ model, age: +age, topic: t, n: tp[t].length, mean: mean(tp[t].map(c => c.dur)), p90: pct(tp[t].map(c => c.dur), 0.9), cut: tp[t].filter(c => c.cut).length / tp[t].length * 100,
        round: mean(rr.map(r => r.dur)), st3: rr.filter(r => r.stars === 3).length / Math.max(1, rr.length) * 100, hintRounds: rr.filter(r => r.hint + r.hintIdle > 0).length / Math.max(1, rr.length) * 100 });
    }
    // per viewport (the high model)
    if (model === 'high' || model === 'typical') {
      for (const v of Object.keys(VPS)) {
        const sv = ss.filter(s => s.vp === v), r2 = sv.flatMap(s => s.rounds);
        if (!r2.length) continue;
        topics.push({ model, age: +age, topic: '@' + v, n: sv.length, mean: mean(sv.flatMap(s => s.chapters).map(c => c.dur)), p90: 0, cut: 0, round: mean(r2.map(r => r.dur)),
          st3: r2.filter(r => r.stars === 3).length / r2.length * 100, hintRounds: r2.filter(r => r.hint + r.hintIdle > 0).length / r2.length * 100,
          assist: mean(r2.map(r => r.assist)), empty: mean(r2.map(r => r.soft)) });
      }
    }
  }
  rows.sort((a, b) => MODELS.indexOf(a.model) - MODELS.indexOf(b.model) || a.age - b.age);
  return { rows, topics };
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('FAILED', JSON.stringify(j), e.stack); res.push({ failed: String(e), model: j.model, age: j.age }); } }
    process.send(res, () => process.exit(0));
  });
} else if (require.main === module) {
  const jobs = [], vk = Object.keys(VPS);
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < (model === 'absent' ? Math.min(N, 8) : N); i++)
    jobs.push({ model, age, seed: 5000 + i * 101 + age * 13, vp: vk[i % vk.length], lang: i % 2 ? 'vi' : 'en', config: CONFIG, pickn: PICKN, patch: PATCH });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker']); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('exit', code => { if (!got) rej(new Error('worker ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed);
    const out = summarize(list.filter(s => !s.failed));
    out.meta = { tag: TAG, config: CONFIG, pickn: PICKN, patch: PATCH, sessions: list.length, failed: failed.length, secs: (Date.now() - t0) / 1000 };
    const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, TAG + '.json'), JSON.stringify(out, null, 1));
    const f = x => (+x).toFixed(1);
    console.log(`# ${TAG}: ${list.length} sessions, ${failed.length} failed, ${out.meta.secs.toFixed(0)} s, config ${JSON.stringify(CONFIG)}`);
    console.log('| model | age | done% | stuckSess | session min mean (p90, max) | chapter s mean [p10–p90] in60–100% / >100% / <60% | cut% | round s (p90) | stars 3/2/1 | hint rounds% · assist/round (rounds%) | gap>30s % (acting %) max | wrong/round · wrong by drag % · accidental % | rep1 · repeat% |');
    for (const r of out.rows) console.log(`| ${r.model} | ${r.age} | ${f(r.done)} | ${r.stuckSess} | ${f(r.sess)} (${f(r.sessP90)}, ${f(r.sessMax)}) | ${f(r.chap)} [${f(r.chapP10)}–${f(r.chapP90)}] ${f(r.inBand)} / ${f(r.over100)} / ${f(r.under60)} | ${f(r.cut)} | ${f(r.round)} (${f(r.roundP90)}) | ${f(r.st3)}/${f(r.st2)}/${f(r.st1)} | ${f(r.hintRounds)} · ${r.assist.toFixed(2)} (${f(r.assistRounds)}) | ${f(r.gap30)} (${f(r.gap30act)}) ${f(r.gapMax)} | ${r.wrong.toFixed(2)} · ${f(r.wrongDragShare)} · ${f(r.accidental)} | ${r.rep1} · ${f(r.repAnyPct)} |`);
    if (failed.length) { console.log('FAILED', failed.slice(0, 3)); process.exit(1); }
  }).catch(e => { console.error(e); process.exit(1); });
}
module.exports = { VPS, runOne };
