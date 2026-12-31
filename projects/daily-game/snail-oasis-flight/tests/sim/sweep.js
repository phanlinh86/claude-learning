#!/usr/bin/env node
// Nutmeg's Oasis Orbit — config sweep (report-only; never edits game/).
// Plays harness.js rounds for each candidate config (World `config` override) on the SAME seeds as the
// baseline and prints one row per candidate × difficulty × player, so a proposed change can be shown before/after.
//   node tests/sim/sweep.js --cfgfile=tests/sim/candidates.json --diffs=easy --players=kid4,kid6 --n=100 --name=easy
//   (the tag "base" = the shipped game is always included; --tags=a,b picks candidates)
// candidates.json: { "<tag>": { "easy": {key: value}, "normal": {...} }, ... }
'use strict';
const fs = require('fs');
const path = require('path');

const arg = k => { const a = process.argv.find(s => s.startsWith('--' + k)); return a === undefined ? undefined : (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true); };
const H = require('./harness.js');
const R = require('./run.js');

const CFG = Object.assign({ base: {} }, arg('cfgfile') ? JSON.parse(fs.readFileSync(arg('cfgfile'), 'utf8')) : {});
const ONLY = arg('tags') ? ['base', ...arg('tags').split(',').filter(t => t !== 'base')] : Object.keys(CFG);
const DIFFS = (arg('diffs') || 'easy,normal').split(',');
const PL = (arg('players') || 'kid4,kid6,adult').split(',');
const N = +(arg('n') || 100), CAP = +(arg('cap') || 300);

const jobs = [];
for (const tag of ONLY) for (const diff of DIFFS) {
  const config = (CFG[tag] || {})[diff];
  if (tag !== 'base' && !config) continue;
  for (const p of PL) for (let s = 1; s <= N; s++) jobs.push({ type: 'round', tag, diff, player: p, seed: (H.PLAYERS[p].kind === 'bot' ? 1000 : 0) + s, cap: CAP, config: config || {} });
}
const t0 = Date.now();
R.runPool(jobs).then(res => {
  const { agg, pct, f0, f1, wilsonLo } = R;
  const L = [`sweep: ${process.argv.slice(2).join(' ')} — ${((Date.now() - t0) / 1000).toFixed(0)} s, cap ${CAP} s, n ${N}/cell\n`,
    '| tag | diff | player | clears planet 1 (95 % low) | reach 2 / 3 / 4 / round 2 | survival med (p10–p90) s | score med (p10–p90) | catch | bumps/min | ever ×2 / ×3 / ×5 | planet 1 ×2 / ×3 | time at ×5 | bonus share | taps/min |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const tag of ONLY) for (const diff of DIFFS) for (const p of PL) {
    const rs = res.filter(r => r.tag === tag && r.diff === diff && r.player === p);
    if (!rs.length) continue;
    const a = agg(rs);
    L.push(`| ${tag} | ${diff} | ${H.PLAYERS[p].label} | ${pct(a.clear1, a.n)} (${f0(wilsonLo(a.clear1, a.n))} %) | ${a.z.map(v => (100 * v).toFixed(0)).join(' / ')} % | ${f0(a.tMed)} (${f0(a.tP10)}–${f0(a.tP90)}) | ${f0(a.sMed)} (${f0(a.sP10)}–${f0(a.sP90)}) | ${(100 * a.catch).toFixed(0)} % | ${f1(a.bpm)} | ${[0, 1, 3].map(i => (100 * a.m[i]).toFixed(0)).join(' / ')} % | ${a.mZ0.slice(0, 2).map(v => (100 * v).toFixed(0)).join(' / ')} % | ${(100 * a.mt[4]).toFixed(0)} % | ${(100 * a.bonusShare).toFixed(0)} % | ${f0(a.fpm)} |`);
  }
  const txt = L.join('\n') + '\n';
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', `sweep-${arg('name') || 'last'}.md`), txt);
  fs.writeFileSync(path.join(__dirname, 'out', `sweep-${arg('name') || 'last'}.json`), JSON.stringify(res));
  console.log(txt);
});
