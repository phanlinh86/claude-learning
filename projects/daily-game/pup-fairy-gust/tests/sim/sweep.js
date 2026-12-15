#!/usr/bin/env node
// Ziggy's Windy Wood — config sweep (report-only; never edits game/).
// Plays harness.js rounds for each candidate config (World `config` override) and prints one table row per
// candidate × difficulty × player, so a proposed change can be shown before/after on the SAME seeds.
//   node tests/sim/sweep.js --cfgfile=tests/sim/candidates.json --diffs=easy --players=kid4,kid6,reckless --n=200
//   (the tag "base" = the shipped game is always included)
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { fork } = require('child_process');

const arg = k => { const a = process.argv.find(s => s.startsWith('--' + k)); return a === undefined ? undefined : (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true); };

if (process.argv[2] === 'worker') {
  const H = require('./harness.js');
  process.on('message', msg => {
    if (msg.cmd === 'jobs') process.send({ cmd: 'done', out: msg.jobs.map(j => { const r = H.playRound(j); delete r.bumps; delete r.gDrift; return r; }) });
    else process.exit(0);
  });
  return;
}

const H = require('./harness.js');
const CFG = Object.assign({ base: {} }, arg('cfgfile') ? JSON.parse(fs.readFileSync(arg('cfgfile'), 'utf8')) : {});
const ONLY = arg('tags') ? arg('tags').split(',') : Object.keys(CFG);
const DIFFS = (arg('diffs') || 'easy,normal').split(',');
const PL = (arg('players') || 'kid4,kid6,adult').split(',');
const N = +(arg('n') || 100), CAP = +(arg('cap') || 300);

const jobs = [];
for (const tag of ONLY) for (const diff of DIFFS) {
  const config = (CFG[tag] || {})[diff];
  if (tag !== 'base' && !config) continue;
  for (const p of PL) for (let s = 1; s <= N; s++) {
    const j = { tag, diff, player: p, seed: (H.PLAYERS[p].kind === 'bot' ? 1000 : 0) + s, cap: CAP, config: config || {} };
    jobs.push(j);
  }
}
const cost = j => (j.player.startsWith('bot') ? 100 : j.player === 'adult' || j.player === 'reckless' ? 60 : 10);
jobs.sort((a, b) => cost(b) - cost(a));

const nW = Math.max(1, Math.min(os.cpus().length, 8)), res = [];
let next = 0, live = 0;
const t0 = Date.now();
for (let i = 0; i < nW; i++) {
  const wk = fork(__filename, ['worker']); live++;
  const feed = () => { const c = jobs.slice(next, next + 6); next += c.length; if (c.length) wk.send({ cmd: 'jobs', jobs: c }); else wk.send({ cmd: 'exit' }); };
  wk.on('message', m => { res.push(...m.out); if (res.length % 300 < m.out.length) process.stderr.write(`  ${res.length}/${jobs.length} ${((Date.now() - t0) / 1000).toFixed(0)} s\n`); feed(); });
  wk.on('exit', () => { if (--live === 0) report(); });
  feed();
}

function report() {
  const q = (a, p) => { const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
  const pc = (k, n) => (100 * k / n).toFixed(0) + ' %';
  const wl = (k, n) => { const z = 1.96, p = k / n, d = 1 + z * z / n; return (100 * (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d).toFixed(0); };
  const L = [`sweep: ${process.argv.slice(2).join(' ')} — ${((Date.now() - t0) / 1000).toFixed(0)} s, cap ${CAP} s, n ${N}/cell\n`,
    '| tag | diff | player | clears Sunny Glade (95 % low) | reach Rainy / Windy Ridge / Snowy / round 2 | survival med (p10–p90) s | score med (p10–p90) | 1st point med s | taps/min | clean levels / run | gems caught Sunny / Rainy / Windy / Snowy | bumps/min calm / gust |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|'];
  for (const tag of ONLY) for (const diff of DIFFS) for (const p of PL) {
    const rs = res.filter(r => r.tag === tag && r.diff === diff && r.player === p);
    if (!rs.length) continue;
    const n = rs.length, c1 = rs.filter(r => r.level >= 1).length, T = rs.map(r => r.t), S = rs.map(r => r.score);
    const fp = rs.map(r => r.firstPoint).filter(v => v !== null), mins = T.reduce((a, b) => a + b, 0) / 60;
    L.push(`| ${tag} | ${diff} | ${H.PLAYERS[p].label} | ${pc(c1, n)} (${wl(c1, n)} %) | ${[1, 2, 3].map(lv => pc(rs.filter(r => r.level >= lv).length, n)).join(' / ')} / ${pc(rs.filter(r => r.level >= 4).length, n)} | ${q(T, 0.5).toFixed(0)} (${q(T, 0.1).toFixed(0)}–${q(T, 0.9).toFixed(0)}) | ${q(S, 0.5)} (${q(S, 0.1)}–${q(S, 0.9)}) | ${fp.length ? q(fp, 0.5).toFixed(1) : '–'} | ${(rs.reduce((a, r) => a + r.flaps, 0) / mins).toFixed(0)} | ${(rs.reduce((a, r) => a + r.cleanLevels, 0) / n).toFixed(2)} | ${[0, 1, 2, 3].map(z => { const N = rs.reduce((a, r) => a + r.gN[z], 0); return N >= 50 ? (100 * rs.reduce((a, r) => a + r.gC[z], 0) / N).toFixed(0) : '–'; }).join(' / ')} % | ${(60 * rs.reduce((a, r) => a + r.zCalmB.reduce((x, y) => x + y, 0), 0) / rs.reduce((a, r) => a + r.zCalmS.reduce((x, y) => x + y, 0), 0)).toFixed(1)} / ${(60 * rs.reduce((a, r) => a + r.zGustB.reduce((x, y) => x + y, 0), 0) / rs.reduce((a, r) => a + r.zGustS.reduce((x, y) => x + y, 0), 0)).toFixed(1)} |`);
  }
  const txt = L.join('\n') + '\n';
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', `sweep-${(arg('name') || 'last')}.md`), txt);
  console.log(txt);
}
