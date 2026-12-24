#!/usr/bin/env node
// High-speed playtest: thousands of headless rounds, bots + human-like models, before/after a config patch.
//   node tests/sim/playtest.js [--patch tests/sim/patch.json] [--quick] [--out tests/sim/out/x.json]
// Uses 2 child processes. Report-only: never touches game/.
'use strict';
const fs = require('fs'), path = require('path'), { fork } = require('child_process');

const DT = 1 / 60;

function runOne(EAH, MODELS, job) {
  const { diff, seed, model, skill, cap, config } = job;
  const w = new EAH.World({ seed, difficulty: diff, config });
  const rng = new EAH.RNG(seed * 7919 + 17);
  let pl;
  if (model === 'bot') pl = new EAH.Bot(w, { skill, seed: seed * 7 + 1 });
  else pl = MODELS[model](w, rng);
  const R = { t: 0, over: false, firstPt: -1, splByLvl: [], timeByLvl: [], hearts: 0, freeSpl: 0, maxFreeChain: 0,
    dayT: { day: 0, dusk: 0, night: 0, dawn: 0 }, dayS: { day: 0, dusk: 0, night: 0, dawn: 0 }, unfair: [] };
  let chain = 0, t = 0;
  const key = () => w.day.phase;
  while (w.phase !== 'over' && t < cap) {
    pl.step(DT);
    if (w.phase === 'playing') {
      const L = w.level; R.timeByLvl[L] = (R.timeByLvl[L] || 0) + DT; R.dayT[key()] += DT;
    }
    w.update(DT); t += DT;
    for (const e of w.drainEvents()) {
      if (e.type === 'splash') {
        if (e.cost) {
          R.splByLvl[w.level] = (R.splByLvl[w.level] || 0) + 1; R.dayS[key()]++; chain = 0;
          if (model === 'bot' && skill >= 1 && R.unfair.length < 5) R.unfair.push({ t: +t.toFixed(2), lvl: w.level, day: w.day.phase + '/' + w.day.light.toFixed(2) });
        } else { R.freeSpl++; chain++; if (chain > R.maxFreeChain) R.maxFreeChain = chain; }
      } else if (e.type === 'land') chain = 0;
      else if (e.type === 'heart') R.hearts++;
      if (R.firstPt < 0 && (e.type === 'note' || (e.type === 'land' && e.score > 0))) R.firstPt = +t.toFixed(2);
    }
  }
  R.t = t; R.over = w.phase === 'over'; R.score = w.score; R.level = w.level; R.notes = w.noteCount;
  R.splashes = R.splByLvl.reduce((a, b) => a + (b || 0), 0); R.hops = w.stats.hops; R.nightNotes = w.stats.nightNotes; R.nights = w.stats.nights;
  return R;
}

// ---------------------------------------------------------------- child
if (process.argv[2] === '--child') {
  const EAH = require('./load')(['rng.js', 'world.js', 'bot.js']);
  const { MODELS } = require('./models');
  process.on('message', jobs => { const out = jobs.map(j => Object.assign({ id: j.id }, runOne(EAH, MODELS, j))); process.send(out, () => process.exit(0)); });
  return;
}

// ---------------------------------------------------------------- parent
const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const quick = args.includes('--quick');
const patch = arg('--patch') ? JSON.parse(fs.readFileSync(arg('--patch'), 'utf8')) : {};
const only = arg('--only');  // comma list of group names
const outFile = arg('--out', path.join(__dirname, 'out', (arg('--patch') ? 'after' : 'before') + '.json'));
const NB = quick ? 6 : 20, NH = quick ? 30 : 100, NX = quick ? 10 : 40;

const groups = [];
for (const diff of ['easy', 'normal', 'hard']) {
  for (const skill of [0.3, 0.5, 0.7, 0.85, 1]) groups.push({ name: `bot${skill}`, diff, model: 'bot', skill, n: NB, cap: 600 });
  groups.push({ name: 'kid4', diff, model: 'kid4', n: NH, cap: 600 });
  groups.push({ name: 'adult', diff, model: 'adult', n: NH, cap: 600 });
  groups.push({ name: 'adult12', diff, model: 'adult12', n: NH >> 1, cap: 600 });
  for (const m of ['adultW', 'adultN']) groups.push({ name: m, diff, model: m, n: NX, cap: 300 });
  for (const m of ['spam15', 'spam30', 'rhythm60']) groups.push({ name: m, diff, model: m, n: NX, cap: 600 });
  groups.push({ name: 'idle', diff, model: 'idle', n: NX, cap: 300 });
}
const sel = groups.filter(g => !only || only.split(',').includes(g.name) || only.split(',').includes(g.diff + ':' + g.name));
const jobs = [];
const nOver = arg('--n'), capOver = arg('--cap');
for (const g of sel) { if (nOver) g.n = +nOver; if (capOver) g.cap = +capOver; }
for (const g of sel) for (let s = 1; s <= g.n; s++) jobs.push({ id: jobs.length, g: g.diff + ':' + g.name, diff: g.diff, seed: 1000 + s, model: g.model, skill: g.skill, cap: g.cap, config: patch[g.diff] || {} });
// interleave so the 2 children get similar loads
const parts = [[], []]; jobs.forEach((j, i) => parts[i % 2].push(j));
const t0 = Date.now();
Promise.all(parts.map(p => new Promise((res, rej) => {
  const c = fork(__filename, ['--child']); c.on('message', res); c.on('error', rej); c.send(p);
}))).then(rs => {
  const res = [].concat(...rs); const byG = {};
  for (const r of res) { const j = jobs[r.id]; (byG[j.g] = byG[j.g] || []).push(r); }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({ patch, byG }));
  console.log(`${jobs.length} rounds in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${outFile}`);
});
