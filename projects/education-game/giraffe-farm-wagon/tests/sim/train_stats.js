#!/usr/bin/env node
// Nana's Hay Wagon Puzzle — train drive-in / wobble / drive-off pacing (report-only; never edits game/js).
//   node tests/sim/train_stats.js [--n 40] [--ages 3,4,5] [--models typical,grabber,spammer] [--lag 0.2] [--config '{…}']
// Per round: round start → wave (train starts) → parked → first possible grab (phase 'play') = first ask; round start → the
// train is STILL (|ox| < 1 px, |vx| < 5 px/s) and → every standing piece is still (|θ| < 1°); |θ| of the pieces at the ask;
// share of play time with a visible wobble (any standing piece |θ| > 3°); roundDone → trainOut → next round (time the
// drive-off costs = only what goes past the page turn + seed); presses during the drive-in ('early' = blocked, Nana says
// nothing new) and how often a press aimed at where a moving / wobbling piece was `lag` s ago grabs it.
// Model `grabber` ("grabs while moving"): a typical child who, as soon as the train appears, keeps pressing the piece it
// likes (where it SAW it `lag` s ago ± 18 px) every 0.25–0.5 s until a grab works, and after every ask presses within
// 0.3–0.8 s (no long thinking) — i.e. it grabs pieces that are still rolling in or wobbling.
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), AGES = get('ages', '3,4,5').split(',').map(Number), MODELS = get('models', 'typical,grabber,spammer').split(',');
const LAG = +get('lag', 0.2), config = JSON.parse(get('config', '{}'));
const VPS = Object.keys(L.VIEWPORTS), DT = 1 / 30;

const Grabber = L.Grabber;

function make(name, w, age, seed) { return name === 'grabber' ? Object.assign(new Grabber(w, L.typicalProfile(age), seed), { lag: LAG }) : L.makeModel(name, w, age, seed); }

const out = [];
for (const model of MODELS) for (const age of AGES) {
  const A = { wave: [], parked: [], ask: [], still: [], calm: [], thAsk: [], wobFrac: [], play: 0, wob: 0, rd2round: [], rd2out: [], outDur: [], early: 0, soft: 0, rounds: 0, sess: [] };
  let G = { early: 0, grab: 0, grabAsked: 0, miss: 0, other: 0, tries: 0, movingTries: 0, movingHit: 0 };
  for (let i = 0; i < N; i++) {
    const w = L.mkWorld({ age, lang: i % 2 ? 'vi' : 'en', vp: VPS[i % VPS.length], seed: 5100 + i * 61 + age, config });
    const kid = make(model, w, age, 5101 + i * 61 + age);
    w.newSession();
    let R = null, rdT = -1, outT = -1;
    for (let t = 0; t < 1800 && w.state !== 'sessionDone'; t += DT) {
      kid.step(DT); w.update(DT);
      if (R) {
        const rt = w.time - R.t0, lines = w.lines || [], rest = w.pieces.filter(p => p.state === 'rest');
        if (R.still < 0 && R.parked >= 0 && lines.every(l => Math.abs(l.ox) < 1 && Math.abs(l.vx) < 5)) R.still = rt;
        if (R.calm < 0 && R.parked >= 0 && rest.length && rest.every(p => Math.abs(p.th) < 0.0175)) R.calm = rt;
        if (w.state === 'round' && w.phase === 'play') { A.play += DT; if (rest.some(p => Math.abs(p.th) > 0.052)) A.wob += DT; }
      }
      if (outT >= 0 && (w.lines || []).every(l => l.mode === 'gone' || !l.a)) { A.outDur.push(w.time - outT); outT = -1; }
      for (const e of w.drainEvents()) {
        kid.onEvent(e);
        switch (e.type) {
          case 'round': if (rdT >= 0) A.rd2round.push(w.time - rdT); rdT = -1; R = { t0: w.time, wave: -1, parked: -1, ask: -1, still: -1, calm: -1 }; A.rounds++; break;
          case 'wave': if (R) R.wave = w.time - R.t0; break;
          case 'parked': if (R && R.parked < 0) R.parked = w.time - R.t0; break;
          case 'ask': if (R && e.first) { R.ask = w.time - R.t0; A.thAsk.push(Math.max(...w.pieces.filter(p => p.state === 'rest').map(p => Math.abs(p.th)), 0) * 57.3); } break;
          case 'soft': A.soft++; if (e.kind === 'early') A.early++; break;
          case 'roundDone': if (R) { A.wave.push(R.wave); A.parked.push(R.parked); A.ask.push(R.ask); if (R.still >= 0) A.still.push(R.still); if (R.calm >= 0) A.calm.push(R.calm); } R = null; rdT = w.time; break;
          case 'trainOut': if (rdT >= 0) A.rd2out.push(w.time - rdT); outT = w.time; break;
          case 'talk': rdT = -1; break;
        }
      }
    }
    A.sess.push(w.time);
    if (kid.res) for (const k in G) G[k] += kid.res[k];
  }
  const m = a => L.mean(a).toFixed(2), p9 = a => L.pct(a, 0.9).toFixed(2);
  out.push(`| ${model} | ${age} | ${A.rounds} | ${m(A.wave)} / ${m(A.parked)} / ${m(A.ask)} (p90 ${p9(A.ask)}) | ${m(A.still)} (p90 ${p9(A.still)}) | ${m(A.calm)} (p90 ${p9(A.calm)}) | ${m(A.thAsk)} (p90 ${p9(A.thAsk)}) | ${(A.wob / Math.max(1e-9, A.play) * 100).toFixed(1)} | ${m(A.rd2out)} / ${m(A.outDur)} / ${m(A.rd2round)} | ${(A.early / A.rounds).toFixed(2)} | ` +
    (model === 'grabber' ? `enter presses ${G.tries ? '' : ''}early ${G.early}, grab ${G.grab}; after ask: intended piece grabbed ${(G.grabAsked / Math.max(1, G.grabAsked + G.miss + G.other) * 100).toFixed(1)} %, missed ${(G.miss / Math.max(1, G.grabAsked + G.miss + G.other) * 100).toFixed(1)} %, moving-target hit ${(G.movingHit / Math.max(1, G.movingTries) * 100).toFixed(1)} % of ${G.movingTries}` : '') + ` | ${(L.mean(A.sess) / 60).toFixed(2)} |`);
}
console.log(`# train_stats n=${N} lag ${LAG}s config ${JSON.stringify(config)}\n\n| model | age | rounds | round → wave / parked / first ask s | → train still s | → pieces still (<1°) s | max |θ| at ask ° | play time with a wobble > 3° % | roundDone → trainOut / drive-off dur / → next round s | early presses / round | grab-while-moving | session min |\n|---|---|---|---|---|---|---|---|---|---|---|---|\n` + out.join('\n'));
