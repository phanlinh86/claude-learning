#!/usr/bin/env node
// Juni's Rooftop Serenade — high-speed headless playtest.
//   node tests/sim/run.js [--tuning shipped|a,b] [--n 200] [--nx 60] [--out tests/sim/results]
// Plays thousands of rounds (bots × difficulties, a 4-year-old, a casual adult, exploit players), using the real
// game/js/{rng,world,bot}.js in a vm with a fake window. Tuning candidates are passed in through
// new FRN.World({ config, diff }) — game/ is never modified. Writes <out>/<tuning>.json and prints tables.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const os = require('os');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
function load() {
  const ctx = { console, Math, Date, JSON };
  ctx.window = ctx;
  vm.createContext(ctx);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), ctx, { filename: f });
  return ctx.FRN;
}

/* ============================== tunings ==============================
 * 'shipped' = the game as it is in game/js. Candidates (tests/sim/sweep.js, or JSON files) pass
 * config → FRN.CONFIG keys and diff[difficulty] → FRN.DIFFICULTY[difficulty] keys (merged over the shipped preset). */
const TUNINGS = {
  shipped: { config: {}, diff: { easy: {}, normal: {}, hard: {} } }
};

const DT = 1 / 60;

/* ============================== one round ============================== */
function makePlayer(FRN, P, w, model, seed) {
  if (model.startsWith('bot')) return new FRN.Bot(w, { skill: +model.slice(3), seed: seed * 7 + 1 });
  if (P.PRESETS[model]) return new P.Human(FRN, w, Object.assign({ seed: seed * 13 + 5 }, P.PRESETS[model]));
  return new P.Scripted(FRN, w, model, seed * 3 + 1);
}

function playRound(FRN, P, job) {
  const tun = TUNINGS[job.tuning];
  const diff = Object.assign({}, tun.diff[job.difficulty] || {}, job.noCocoa ? { cocoaEvery: [1e9, 1e9] } : {});
  const w = new FRN.World({ seed: job.seed, difficulty: job.difficulty, config: tun.config, diff });
  const p = makePlayer(FRN, P, w, job.model, job.seed);
  const maxZones = job.maxZones || 4, maxT = job.maxT || 900;
  const zones = [];
  let cur = null, t = 0, playT = 0;
  const startZone = () => { cur = { level: w.level, playT: 0, cleared: false, pinches: 0, notes: 0, air: 0, hoots: 0, hootNotes: 0, firstNote: null, cocoaPop: 0, cocoa: 0, heartsIn: w.hearts, score0: w.score }; };
  startZone();
  while (t < maxT) {
    p.step(DT); w.update(DT); t += DT;
    if (w.phase === 'playing') { cur.playT += DT; playT += DT; }
    let stop = false;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'note': cur.notes++; if (e.air) cur.air++; if (e.helper) cur.hootNotes++; if (cur.firstNote === null) cur.firstNote = cur.playT; break;
        case 'pinch': cur.pinches++; break;
        case 'hootIn': cur.hoots++; break;
        case 'cocoaPop': cur.cocoaPop++; break;
        case 'cocoa': cur.cocoa++; break;
        case 'levelClear': cur.cleared = true; cur.score = w.score - cur.score0; zones.push(cur); if (zones.length >= maxZones) stop = true; break;
        case 'intro': if (e.level > 0) startZone(); break;
        case 'gameOver': cur.score = w.score - cur.score0; zones.push(cur); stop = true; break;
      }
    }
    if (stop) break;
  }
  if (!zones.includes(cur)) { cur.score = w.score - cur.score0; cur.timeout = true; zones.push(cur); }
  return { model: job.model, difficulty: job.difficulty, seed: job.seed, noCocoa: !!job.noCocoa, over: w.phase === 'over',
    score: w.score, t, playT, cleared: zones.filter(s => s.cleared).length, zones };
}

/* ============================== aggregation ============================== */
function q(a, p) { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; }
function mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; }
function f(x, d) { return isNaN(x) ? '–' : x.toFixed(d === undefined ? 0 : d); }
function pct(x) { return isNaN(x) ? '–' : Math.round(x * 100) + ' %'; }

function aggregate(rounds) {
  const out = {};
  const groups = {};
  for (const r of rounds) { const k = r.model + '|' + r.difficulty + (r.noCocoa ? '|nococoa' : ''); (groups[k] = groups[k] || []).push(r); }
  for (const k in groups) {
    const g = groups[k], n = g.length, S = [0, 1, 2, 3].map(i => ({ reached: 0, cleared: 0, times: [], hoots: 0, hootNotes: 0, notes: 0, air: 0, pinch: 0, play: 0, first: [] }));
    let cocoaPop = 0, cocoa = 0, totalPlay = 0, pinches = 0, notes = 0, air = 0, hoots = 0, hootNotes = 0, zonesPlayed = 0;
    for (const r of g) {
      r.zones.forEach((s, i) => {
        if (i > 3) return;
        const A = S[i]; A.reached++; if (s.cleared) { A.cleared++; A.times.push(s.playT); }
        A.hoots += s.hoots; A.hootNotes += s.hootNotes; A.notes += s.notes; A.air += s.air; A.pinch += s.pinches; A.play += s.playT;
        if (s.firstNote !== null) A.first.push(s.firstNote);
        cocoaPop += s.cocoaPop; cocoa += s.cocoa; totalPlay += s.playT; pinches += s.pinches; notes += s.notes; air += s.air; hoots += s.hoots; hootNotes += s.hootNotes; zonesPlayed++;
      });
    }
    out[k] = {
      n, model: g[0].model, difficulty: g[0].difficulty, noCocoa: g[0].noCocoa,
      zones: S.map(A => ({ reached: A.reached, clearRate: A.reached ? A.cleared / A.reached : NaN, absClear: A.cleared / n,
        tMed: q(A.times, 0.5), tP10: q(A.times, 0.1), tP90: q(A.times, 0.9), firstNoteMed: q(A.first, 0.5),
        hootsPerZone: A.reached ? A.hoots / A.reached : NaN, airShare: A.notes ? A.air / A.notes : NaN,
        pinchPerMin: A.play ? A.pinch / (A.play / 60) : NaN })),
      yearRate: g.filter(r => r.cleared >= 4).length / n,
      score: { p10: q(g.map(r => r.score), 0.1), med: q(g.map(r => r.score), 0.5), p90: q(g.map(r => r.score), 0.9) },
      scorePerMin: mean(g.map(r => r.score / Math.max(1, r.playT / 60))),
      survivalMed: q(g.map(r => r.playT), 0.5),
      overRate: g.filter(r => r.over).length / n,
      pinchPerMin: totalPlay ? pinches / (totalPlay / 60) : NaN,
      hootsPerZone: zonesPlayed ? hoots / zonesPlayed : NaN,
      hootShare: notes ? hootNotes / notes : NaN,
      airShare: notes ? air / notes : NaN,
      cocoaPopPerRun: cocoaPop / n, cocoaEatenPerRun: cocoa / n, cocoaEatRate: cocoaPop ? cocoa / cocoaPop : NaN,
      firstNoteMed: q(g.map(r => r.zones[0] && r.zones[0].firstNote).filter(x => x !== null && x !== undefined), 0.5)
    };
  }
  return out;
}

function tables(tag, agg) {
  const L = [];
  const keys = Object.keys(agg).filter(k => !k.endsWith('nococoa'));
  const order = ['bot0', 'bot0.4', 'bot0.8', 'bot1', 'kid4', 'adult'];
  const D = ['easy', 'normal', 'hard'];
  L.push('### ' + tag + ' — players × difficulty (one loop = 4 seasons, run stops at game over)');
  L.push('| player | diff | n | spring clear | summer | autumn | winter | loop cleared | s/season med (sp/su/au/wi) | first note (s) | bump/min | Hoot visits/season | Hoot notes | air catches | score p10/med/p90 | cocoa eaten/run |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of order) for (const d of D) {
    const a = agg[m + '|' + d]; if (!a) continue;
    const s = a.zones;
    L.push(`| ${m} | ${d} | ${a.n} | ${pct(s[0].clearRate)} | ${pct(s[1].clearRate)} | ${pct(s[2].clearRate)} | ${pct(s[3].clearRate)} | ${pct(a.yearRate)} | ${s.map(x => f(x.tMed)).join(' / ')} | ${f(a.firstNoteMed, 1)} | ${f(a.pinchPerMin, 2)} | ${f(a.hootsPerZone, 2)} | ${pct(a.hootShare)} | ${pct(a.airShare)} | ${f(a.score.p10)} / ${f(a.score.med)} / ${f(a.score.p90)} | ${f(a.cocoaEatenPerRun, 2)} |`);
  }
  L.push('');
  L.push('### ' + tag + ' — season length spread for the target players (cleared zones, p10–median–p90 s)');
  L.push('| player | diff | spring | summer | autumn | winter |');
  L.push('|---|---|---|---|---|---|');
  for (const [m, d] of [['kid4', 'easy'], ['kid4', 'normal'], ['adult', 'easy'], ['adult', 'normal'], ['adult', 'hard'], ['bot0.8', 'normal'], ['bot1', 'hard']]) {
    const a = agg[m + '|' + d]; if (!a) continue;
    L.push(`| ${m} | ${d} | ${a.zones.map(x => f(x.tP10) + '–' + f(x.tMed) + '–' + f(x.tP90)).join(' | ')} |`);
  }
  L.push('');
  const nm = Object.keys(agg).filter(k => k.endsWith('nococoa'));
  if (nm.length) {
    L.push('### ' + tag + ' — cocoa usefulness (same seeds with cocoas switched off)');
    L.push('| player | diff | cocoa pops/run | eaten/run | eaten % | loop cleared with | without | game-over with | without | spring clear with | without |');
    L.push('|---|---|---|---|---|---|---|---|---|---|---|');
    for (const k of nm) {
      const b = agg[k], a = agg[k.replace('|nococoa', '')]; if (!a) continue;
      L.push(`| ${a.model} | ${a.difficulty} | ${f(a.cocoaPopPerRun, 2)} | ${f(a.cocoaEatenPerRun, 2)} | ${pct(a.cocoaEatRate)} | ${pct(a.yearRate)} | ${pct(b.yearRate)} | ${pct(a.overRate)} | ${pct(b.overRate)} | ${pct(a.zones[0].clearRate)} | ${pct(b.zones[0].clearRate)} |`);
    }
    L.push('');
  }
  const ex = ['idle', 'corner', 'spout', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag'];
  L.push('### ' + tag + ' — exploit / spam players (300 s cap)');
  L.push('| strategy | diff | n | spring clear | zones cleared med | survival med (s) | game over | bump/min | score med | score/min | Hoot notes |');
  L.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const m of ex) for (const d of D) {
    const a = agg[m + '|' + d]; if (!a) continue;
    L.push(`| ${m} | ${d} | ${a.n} | ${pct(a.zones[0].clearRate)} | ${f(a._zonesMed)} | ${f(a.survivalMed)} | ${pct(a.overRate)} | ${f(a.pinchPerMin, 2)} | ${f(a.score.med)} | ${f(a.scorePerMin)} | ${pct(a.hootShare)} |`);
  }
  L.push('');
  return L.join('\n');
}

/* ============================== driver ============================== */
function jobsFor(tuning, N, NX) {
  const J = [];
  const D = process.env.DIFFS ? process.env.DIFFS.split(',') : ['easy', 'normal', 'hard'];
  for (const m of ['bot0', 'bot0.4', 'bot0.8', 'bot1', 'kid4', 'adult']) for (const d of D) for (let s = 1; s <= N; s++) J.push({ tuning, model: m, difficulty: d, seed: 1000 + s });
  for (const m of ['kid4', 'adult', 'bot0.4']) for (const d of D) for (let s = 1; s <= N; s++) J.push({ tuning, model: m, difficulty: d, seed: 1000 + s, noCocoa: true });
  for (const m of ['idle', 'corner', 'spout', 'hugRock', 'circleTight', 'circleWide', 'spam', 'zigzag']) for (const d of D) for (let s = 1; s <= NX; s++) J.push({ tuning, model: m, difficulty: d, seed: 5000 + s, maxT: 300 });
  return J;
}

if (!isMainThread) {
  const FRN = load(), P = require('./players.js');
  parentPort.postMessage(workerData.jobs.map(j => playRound(FRN, P, j)));
} else if (require.main === module) {
  const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const which = arg('tuning', 'shipped'), N = +arg('n', 200), NX = +arg('nx', 60);
  const outDir = path.resolve(arg('out', path.join(__dirname, 'results')));
  fs.mkdirSync(outDir, { recursive: true });
  const tunings = which.split(',');
  (async () => {
    let md = '';
    for (const tun of tunings) {
      const jobs = jobsFor(tun, N, NX), W = Math.max(1, os.cpus().length), t0 = Date.now();
      const parts = Array.from({ length: W }, (_, i) => jobs.filter((_, j) => j % W === i));
      const res = (await Promise.all(parts.map(p => new Promise((ok, bad) => {
        const wk = new Worker(__filename, { workerData: { jobs: p } }); wk.on('message', ok); wk.on('error', bad);
      })))).flat();
      const agg = aggregate(res);
      for (const k in agg) {
        const g = res.filter(r => (r.model + '|' + r.difficulty + (r.noCocoa ? '|nococoa' : '')) === k);
        agg[k]._zonesMed = q(g.map(r => r.cleared), 0.5);
      }
      const simT = res.reduce((a, r) => a + r.t, 0);
      fs.writeFileSync(path.join(outDir, tun + '.json'), JSON.stringify({ tuning: tun, tuningDef: TUNINGS[tun], N, NX, aggregate: agg, rounds: res.map(r => ({ ...r, zones: r.zones.map(s => ({ c: s.cleared ? 1 : 0, t: +s.playT.toFixed(2), p: s.pinches, n: s.notes, a: s.air, hv: s.hoots, hn: s.hootNotes, m: s.cocoa, sc: s.score })) })) }));
      const tb = tables(tun, agg);
      fs.writeFileSync(path.join(outDir, tun + '.md'), tb);
      md += tb + '\n';
      console.log(tb);
      console.log(`[${tun}] ${res.length} rounds, ${(simT / 3600).toFixed(1)} simulated hours in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
    }
  })().catch(e => { console.error(e); process.exit(1); });
}

module.exports = { TUNINGS, playRound, load };
