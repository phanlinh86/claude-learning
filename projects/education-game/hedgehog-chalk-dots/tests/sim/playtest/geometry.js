#!/usr/bin/env node
// Tobi's Chalk Dots — content geometry / fairness audit (report-only). Generates rounds with TC.Content.makeRound for every
// age × topic of its pool × round index, places them on each asked viewport (TC.World.computeLayout → board scale s) and
// measures distances in board px, logical px and CSS pt (what the finger feels).
//   node tests/sim/playtest/geometry.js [--n 400] → tests/sim/playtest/out/geometry.json + markdown on stdout
'use strict';
const fs = require('fs'), path = require('path');
const L = require('../lib');
const TC = L.TC, C = TC.Content, CFG = TC.CONFIG;
const { VPS } = require('./run');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 400);
const hyp = (a, b) => Math.hypot(a.x - b.x, a.y - b.y), mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const segD = (p, a, b) => C.segDist(p.x, p.y, a.x, a.y, b.x, b.y);

// board scale per viewport
const scale = {};
for (const k of Object.keys(VPS)) { const v = VPS[k], lay = TC.World.computeLayout(v.W, v.H, v.ins, {}); scale[k] = { s: lay.canvas.s, cssK: 720 / v.css, canvas: lay.canvas }; }

const out = { scale, rows: [], warm: {}, seqCrowd: [] };
const rng = new TC.RNG(4242);
for (const age of [3, 4, 5, 6, 7]) for (const topic of TC.AGE_POOLS[age]) {
  const R = { age, topic, rounds: 0, steps: 0, tdMin: [], nearestPen: 0, nearestPenSteps: 0, closestGuess: 0, closestSteps: 0, minPair: [], straightHitsOther: 0, wobHitsOther: 0, seqSteps: 0,
    belowMinDots: 0, N: [], relaxed: 0, tdUnderHit: 0 };
  for (let i = 0; i < N; i++) for (let ri = 0; ri < 4; ri++) {
    const r = C.makeRound(topic, { age, lang: i % 2 ? 'vi' : 'en', rng: new TC.RNG(rng.int(1, 1e9)), roundIndex: ri, prevPics: [] });
    R.rounds++; R.N.push(r.N);
    if (r.N < C.minDotsOf(r.templateId)) R.belowMinDots++;
    if (ri === 0) { const k = age + ' ' + topic; (out.warm[k] = out.warm[k] || {})[r.templateId] = (out.warm[k][r.templateId] || 0) + 1; }
    const D = r.dots, outl = D.slice(0, r.N);
    let mp = Infinity;
    for (let a = 0; a < outl.length; a++) for (let b = a + 1; b < outl.length; b++) mp = Math.min(mp, hyp(outl[a], outl[b]));
    R.minPair.push(mp);
    r.steps.forEach((s, k) => {
      R.steps++;
      const pen = D[k], tgt = D[s.target];
      if (s.relaxed) R.relaxed++;
      if (r.mode === 'pick') {
        const dec = s.decoys.map(id => D[id]);
        const td = Math.min(...dec.map(d => hyp(d, tgt)));
        R.tdMin.push(td);
        if (td < 2 * (CFG.dotHitR + CFG.hitPad)) R.tdUnderHit++;
        // is the right dot simply the live dot nearest to the pen?  (a child could win by "tap the closest one")
        const live = [tgt].concat(dec);
        const near = live.reduce((m, d) => (hyp(d, pen) < hyp(m, pen) ? d : m), live[0]);
        R.nearestPenSteps++; if (near === tgt) R.nearestPen++;
      } else {
        R.seqSteps++;
        const others = outl.filter(d => d.id > s.target);   // still-active numbers ahead
        if (others.some(d => segD(d, pen, tgt) < CFG.dragWrongR)) R.straightHitsOther++;
        if (others.some(d => segD(d, pen, tgt) < CFG.dragWrongR + 30)) R.wobHitsOther++;
      }
    });
    if (r.mode === 'seq' && r.N >= 8) out.seqCrowd.push({ age, topic, N: r.N, tid: r.templateId, minPair: mp });
  }
  const row = { age, topic, mode: C.SEQ_TOPICS.includes(topic) ? 'seq' : 'pick', N: mean(R.N), minPairMin: Math.min(...R.minPair), minPairMean: mean(R.minPair),
    crowd68: R.minPair.filter(x => x < 68).length / R.rounds * 100, crowd96: R.minPair.filter(x => x < 96).length / R.rounds * 100,
    tdMin: R.tdMin.length ? Math.min(...R.tdMin) : null, tdMean: mean(R.tdMin), tdUnderHit: R.nearestPenSteps ? R.tdUnderHit / R.nearestPenSteps * 100 : null,
    nearestPen: R.nearestPenSteps ? R.nearestPen / R.nearestPenSteps * 100 : null,
    seqStraight: R.seqSteps ? R.straightHitsOther / R.seqSteps * 100 : null, seqWob: R.seqSteps ? R.wobHitsOther / R.seqSteps * 100 : null,
    belowMinDots: R.belowMinDots / R.rounds * 100, relaxed: R.relaxed / R.steps * 100 };
  out.rows.push(row);
}
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'geometry.json'), JSON.stringify(out, null, 1));
const f = x => (x === null ? '–' : (+x).toFixed(1));
console.log('scale', JSON.stringify(Object.fromEntries(Object.entries(scale).map(([k, v]) => [k, { s: +v.s.toFixed(3), dotRcss: +(CFG.dotR * v.s / v.cssK).toFixed(1), hitRcss: +((CFG.dotHitR + CFG.hitPad) * v.s / v.cssK).toFixed(1) }]))));
console.log('| age | topic | mode | N | min outline pair px (mean) | rounds pair<68 % / <96 % | target–decoy min px (mean) · <2·hitR % | right dot = nearest live dot to pen % | seq straight stroke crosses a later number % (wobble ±30) | N < minDots % |');
for (const r of out.rows) console.log(`| ${r.age} | ${r.topic} | ${r.mode} | ${f(r.N)} | ${f(r.minPairMin)} (${f(r.minPairMean)}) | ${f(r.crowd68)} / ${f(r.crowd96)} | ${f(r.tdMin)} (${f(r.tdMean)}) · ${f(r.tdUnderHit)} | ${f(r.nearestPen)} | ${f(r.seqStraight)} (${f(r.seqWob)}) | ${f(r.belowMinDots)} |`);
console.log('warm-up pictures', JSON.stringify(out.warm['4 colors']), JSON.stringify(out.warm['4 count']));
