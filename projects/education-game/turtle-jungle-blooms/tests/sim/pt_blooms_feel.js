#!/usr/bin/env node
// Bin's Jungle Blooms — feel probes at 1/120 s (report-only): bloom timings, mismatch readability (patient / fastest third tap),
// round start-up breakdown (scroll → sprout → peek → hide → play), absent child idle nudges, Play-again topic variety,
// repeated round card sets.   node tests/sim/pt_blooms_feel.js [--config '{…}']
'use strict';
const L = require('./lib'), JB = L.JB;
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const config = JSON.parse(get('config', '{}'));
const H = 1 / 120, FACE = 0.75;
const f = (x, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : '–');

function world(age, vp, seed) {
  const w = new JB.World({ seed, age, lang: 'en', config }); const V = L.VIEWPORTS[vp]; w.setViewport(V.W, V.H, V.ins); w.newSession(); return w;
}
function toPlay(w, log) {
  let n = 0; while (!(w.state === 'round' && w.phase === 'play')) { w.update(H); const ev = w.drainEvents(); if (log) for (const e of ev) log(e, w.time); if (++n > 120 * 60) throw new Error('no play'); }
}
function step(w, s, cb) { const n = Math.round(s / H); for (let i = 0; i < n; i++) { w.update(H); const ev = w.drainEvents(); if (cb) cb(ev, w.time); } }

// 1. bloom: tap → open ≥ 0.75 / ≥ 0.95 / peak / bubbles / land
function bloom() {
  const w = world(4, 'ipadL', 3); toPlay(w); w.drainEvents();
  const c = w.cards[0], t0 = w.time; w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y);
  const r = { t75: null, t95: null, peak: 0, tPeak: 0, bubbles: null, land: null };
  step(w, 0.8, (ev, t) => {
    if (r.t75 === null && c.open >= FACE) r.t75 = t - t0;
    if (r.t95 === null && c.open >= 0.95) r.t95 = t - t0;
    if (c.open > r.peak) { r.peak = c.open; r.tPeak = t - t0; }
    for (const e of ev) { if (e.type === 'bubbles' && r.bubbles === null) r.bubbles = t - t0; if (e.type === 'land' && e.kind === 'over') r.land = t - t0; }
  });
  return r;
}

// 2. mismatch readability: second tap → check → shiver → drop → faces < 0.75 → clack; patient vs fastest third tap
function mismatch(age, thirdAt) {
  for (let seed = 1; seed < 200; seed++) {
    const w = world(age, 'ipadL', seed); toPlay(w); w.drainEvents();
    const a = w.cards[0], b = w.cards.find(c => c.key !== a.key), third = w.cards.find(c => c !== a && c !== b && c.key !== a.key && c.key !== b.key) || w.cards.find(c => c !== a && c !== b);
    if (!b || !third) continue;
    w.pointerDown(a.x, a.y); step(w, 1.0); w.drainEvents();
    const t0 = w.time; w.pointerDown(b.x, b.y);
    const r = { age, thirdAt, bFace: null, check: null, shiver: null, endA: null, endB: null, clackA: null, clackB: null };
    let tapped = false;
    step(w, 3.5, (ev, t) => {
      if (r.bFace === null && b.open >= FACE) r.bFace = t - t0;
      for (const e of ev) {
        if (e.type === 'mismatch') r.check = t - t0;
        if (e.type === 'clack' && e.id === a.id && r.clackA === null) r.clackA = t - t0;
        if (e.type === 'clack' && e.id === b.id && r.clackB === null) r.clackB = t - t0;
      }
      if (r.shiver === null && (a.wiggle !== 0)) r.shiver = t - t0;
      if (r.bFace !== null && r.endB === null && b.open < FACE) r.endB = t - t0;
      if (r.endA === null && a.open < FACE) r.endA = t - t0;
      if (thirdAt !== null && !tapped && r.check !== null) {
        // the earliest third tap that works: keep tapping every frame from check + thirdAt
        if (t - t0 >= r.check + thirdAt) { const res = w.pointerDown(third.x, third.y); if (res === third.id && third.state === 'up') { tapped = true; r.thirdOk = t - t0; } }
      }
    });
    r.bothReadable = Math.min(r.endA, r.endB) - r.bFace;
    return r;
  }
}

// 3. round start-up breakdown per viewport / bud count (age 4, all four chapters, 1 session per viewport)
function startup() {
  const out = [];
  for (const vp of Object.keys(L.VIEWPORTS)) for (const age of [3, 4, 5, 7]) {
    const w = new JB.World({ seed: 11, age, lang: 'en', config }); const V = L.VIEWPORTS[vp]; w.setViewport(V.W, V.H, V.ins);
    const bot = new JB.Bot(w, { skill: 1, seed: 5 }); w.newSession();
    let rd = null;
    while (w.state !== 'sessionDone' && w.time < 900) {
      bot.step(H); w.update(H);
      for (const e of w.drainEvents()) {
        const t = w.time;
        if (e.type === 'round') { rd = { vp, age, n: e.pairs * 2, round: t, first: e.round === 0 }; out.push(rd); }
        if (!rd) continue;
        if (e.type === 'dealStart') rd.dealStart = t;
        if (e.type === 'land' && e.kind === 'deal') rd.lastLand = t;
        if (e.type === 'peek') rd.peek = t;
        if (e.type === 'hide') rd.hide = t;
        if (e.type === 'play') rd.play = t;
      }
    }
  }
  return out;
}

// 4. absent child: idle nudge times over 6 min in one round
function absent() {
  const w = world(4, 'ipadL', 9); toPlay(w); w.drainEvents(); const t0 = w.time, idles = [], hints = [];
  step(w, 360, (ev, t) => { for (const e of ev) { if (e.type === 'idle') idles.push(+(t - t0).toFixed(1)); if (e.type === 'hint') hints.push(+(t - t0).toFixed(1)); } });
  return { idles, hints };
}

// 5. Play again: 30 consecutive sessions in one world per age (the world rotates lastTopics like main.js storage)
function variety() {
  const out = {};
  for (const age of [3, 4, 5, 6, 7]) {
    const w = new JB.World({ seed: 77 + age, age, lang: 'en', config }); w.setViewport(960, 720, {});
    const seqs = [];
    for (let s = 0; s < 30; s++) { w.newSession(); seqs.push(w.levels.join(',')); w.drainEvents(); }
    let sameAsLast = 0, sameFirst = 0, sameAs2 = 0; const topicsSeen = new Set(), counts = {};
    for (let i = 0; i < seqs.length; i++) {
      seqs[i].split(',').forEach(t => { topicsSeen.add(t); counts[t] = (counts[t] || 0) + 1; });
      if (i && seqs[i] === seqs[i - 1]) sameAsLast++;
      if (i > 1 && seqs[i] === seqs[i - 2]) sameAs2++;
      if (i && seqs[i].split(',')[0] === seqs[i - 1].split(',')[0]) sameFirst++;
    }
    out[age] = { distinct: new Set(seqs).size, sameAsLast, sameAs2, sameFirst, pool: [...topicsSeen].length, counts, first5: seqs.slice(0, 5) };
  }
  return out;
}

// 6. repeated card sets inside a chapter (bot1 sessions, many seeds)
function repeats() {
  const byTopic = {}; let tot = 0, rep = 0, consec = 0;
  for (const age of [3, 4, 5, 6, 7]) for (let seed = 1; seed <= 40; seed++) {
    const w = new JB.World({ seed: 500 + seed * 7 + age, age, lang: 'en', config }); w.setViewport(960, 720, {});
    const bot = new JB.Bot(w, { skill: 1, seed }); w.newSession();
    let chap = [], lvl = -1;
    while (w.state !== 'sessionDone' && w.time < 900) {
      bot.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) if (e.type === 'play') {
        if (w.level !== lvl) { lvl = w.level; chap = []; }
        const k = w.cards.map(c => c.key).sort().join(','); tot++;
        const T = byTopic[age + ':' + w.topic] = byTopic[age + ':' + w.topic] || { n: 0, rep: 0 }; T.n++;
        if (chap.includes(k)) { rep++; T.rep++; if (chap[chap.length - 1] === k) consec++; }
        chap.push(k);
      }
    }
  }
  return { tot, rep, consec, byTopic: Object.fromEntries(Object.entries(byTopic).filter(([, v]) => v.rep)) };
}

const h = bloom();
console.log(`## Bloom (age 4): tap → face readable (open ≥ 0.75) ${f(h.t75, 3)} s · ≥ 0.95 ${f(h.t95, 3)} s · peak ${f(h.peak, 3)} at ${f(h.tPeak, 3)} s · bubbles ${f(h.bubbles, 3)} s · hop touchdown ${f(h.land, 3)} s`);
console.log('\n## Mismatch readability (t = 0 at the second tap)\n| age | third tap | B face | check | shiver | A face off | B face off | clack A / B | both readable | third tap accepted |\n|---|---|---|---|---|---|---|---|---|---|');
for (const age of [3, 4, 5, 7]) for (const th of [null, 0]) {
  const r = mismatch(age, th);
  console.log(`| ${age} | ${th === null ? 'patient' : 'earliest'} | ${f(r.bFace)} | ${f(r.check)} | ${f(r.shiver)} | ${f(r.endA)} | ${f(r.endB)} | ${f(r.clackA)} / ${f(r.clackB)} | **${f(r.bothReadable)}** | ${f(r.thirdOk)} |`);
}
const S = startup();
const agg = {};
for (const r of S) { if (r.play == null) continue; const k = r.vp + ' ' + r.n + ' buds'; const A = agg[k] = agg[k] || { n: 0, scroll: 0, sprout: 0, land2peek: 0, peek: 0, hide: 0, tot: 0, sproutMax: 0 };
  A.n++; A.scroll += r.dealStart - r.round; A.sprout += r.lastLand - r.dealStart; A.sproutMax = Math.max(A.sproutMax, r.lastLand - r.dealStart); A.land2peek += r.peek - r.lastLand; A.peek += r.hide - r.peek; A.hide += r.play - r.hide; A.tot += r.play - r.round; }
console.log('\n## Round start-up (round event → play), mean s\n| viewport · buds | n | scroll+settle | sprout (dealStart → last land) | → peek | peek wave + hold | hide → play | total |\n|---|---|---|---|---|---|---|---|');
for (const k of Object.keys(agg).sort()) { const A = agg[k]; console.log(`| ${k} | ${A.n} | ${f(A.scroll / A.n)} | ${f(A.sprout / A.n)} (max ${f(A.sproutMax)}) | ${f(A.land2peek / A.n)} | ${f(A.peek / A.n)} | ${f(A.hide / A.n)} | **${f(A.tot / A.n)}** |`); }
const ab = absent();
console.log(`\n## Absent child (one round, 6 min): idle nudges at ${ab.idles.join(', ')} s (${ab.idles.length}); hints at ${ab.hints.join(', ')}`);
const V = variety();
console.log('\n## Play again ×30 (same world)\n| age | distinct lists | same as last | same as 2 ago | same chapter-1 topic as last | topics used | topic counts |\n|---|---|---|---|---|---|---|');
for (const a in V) console.log(`| ${a} | ${V[a].distinct} | ${V[a].sameAsLast} | ${V[a].sameAs2} | ${V[a].sameFirst} | ${V[a].pool} | ${Object.entries(V[a].counts).map(([k, v]) => k + ' ' + v).join(', ')} |`);
console.log('first 5 lists age 4: ' + V[4].first5.join(' / '));
const R = repeats();
console.log(`\n## Same card set twice in one chapter: ${R.rep} / ${R.tot} rounds (back-to-back ${R.consec}) — by age:topic ${JSON.stringify(R.byTopic)}`);
