#!/usr/bin/env node
// Rusty's Acorn Works — "does the wind change the path?" (report-only; never edits game/).
// CLOSED loop: at every gust warning the world AND the player are cloned together; the twin world gets the wind
// switched off (gustStrength 0, no drift, no flutter) and the cloned player keeps playing it with its own eyes.
// Both run to push end + 1 s. Per gust we compare Rusty's height at the same factory position (scroll distance),
// the taps made, and the bumps. A path "changed" when the heights differ by > 20 px somewhere in the window.
//   node tests/sim/windpath.js --diffs=normal --players=adult,bot1,bot0.85 --n=60
//   --control  twin keeps the wind (must give Δ 0: clone check);  --nudge=1  twin keeps the wind but Rusty starts 1 px lower
//              (chaos baseline: how far two runs drift apart from a tiny difference alone)
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { fork } = require('child_process');
const arg = k => { const a = process.argv.find(s => s.startsWith('--' + k)); return a === undefined ? undefined : (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true); };

function cloneAll(roots) {
  const m = new Map();
  const cl = o => {
    if (o === null || typeof o !== 'object') return o;
    if (m.has(o)) return m.get(o);
    const c = Array.isArray(o) ? [] : Object.create(Object.getPrototypeOf(o));
    m.set(o, c);
    for (const k of Object.keys(o)) c[k] = k === 'opts' ? o[k] : cl(o[k]);
    return c;
  };
  return roots.map(cl);
}

function round(job) {
  const H = require('./harness.js');
  const { W, makePlayer } = H;
  const w = new W({ seed: job.seed, difficulty: job.diff, config: job.config || {} });
  const pl = makePlayer(job.player, w, job.seed);
  const dt = 1 / 60, cap = job.cap || 240;
  const gusts = [];
  let g = null, frames = 0;
  const count = (ww, rec) => { for (const e of ww.drainEvents()) { if (e.type === 'flap') rec.taps++; if (e.type === 'bump' || (e.type === 'counter' && e.cost)) rec.bumps++; } };
  while (w.phase !== 'over' && w.t < cap && frames < (cap + 40) * 60) {
    if (g) {
      g.tw.pl.step(dt, g.tw.w); g.tw.w.update(dt); count(g.tw.w, g.b);
      g.b.path.push([g.tw.w.scroll, g.tw.w.fox.y]);
    }
    pl.step(dt, w); w.update(dt); frames++;
    if (g) g.a.path.push([w.scroll, w.fox.y]);
    for (const e of w.drainEvents()) {
      if (g) { if (e.type === 'flap') g.a.taps++; if (e.type === 'bump' || (e.type === 'counter' && e.cost)) g.a.bumps++; }
      if (e.type === 'gustWarn' && w.phase === 'playing' && !g) {
        const [tw, tp] = cloneAll([w, pl]);
        tw.events = []; if (job.nudge) tw.fox.y += job.nudge; else if (!job.control) { tw.cfg.gustStrength = 0; tw.cfg.windDriftMax = 0; tw.cfg.windFlutter = 0; tw.wind.accel = 0; tw.wind.scrollK = 0; }
        g = { dir: e.dir, level: w.level, end: null, tw: { w: tw, pl: tp }, a: { taps: 0, bumps: 0, path: [] }, b: { taps: 0, bumps: 0, path: [] } };
      }
      if (e.type === 'gustEnd' && g && g.end === null) g.end = w.t;
    }
    if (g && (w.phase !== 'playing' || g.tw.w.phase !== 'playing' || (g.end !== null && w.t > g.end + 1))) {
      // compare heights at the same scroll distance (twin interpolated), over the windy run's samples
      const B = g.b.path; let j = 0, maxD = 0, sum = 0, n = 0;
      for (const [s, y] of g.a.path) {
        while (j < B.length - 2 && B[j + 1][0] < s) j++;
        if (B.length < 2 || s < B[0][0] || s > B[B.length - 1][0]) continue;
        const [s0, y0] = B[j], [s1, y1] = B[j + 1], yb = s1 > s0 ? y0 + (y1 - y0) * (s - s0) / (s1 - s0) : y0;
        const d = Math.abs(y - yb); if (d > maxD) maxD = d; sum += d; n++;
      }
      if (g.end !== null && w.phase === 'playing') gusts.push({ dir: g.dir, level: g.level, maxD: +maxD.toFixed(1), meanD: +(n ? sum / n : 0).toFixed(1), tapsA: g.a.taps, tapsB: g.b.taps, bA: g.a.bumps, bB: g.b.bumps });
      g = null;
    }
  }
  return { diff: job.diff, player: job.player, seed: job.seed, tag: job.tag, gusts };
}

if (process.argv[2] === 'worker') {
  process.on('message', m => { if (m.cmd === 'jobs') process.send({ cmd: 'done', out: m.jobs.map(round) }); else process.exit(0); });
  return;
}

const CFG = Object.assign({ base: {} }, arg('cfgfile') ? JSON.parse(fs.readFileSync(arg('cfgfile'), 'utf8')) : {});
const TAGS = (arg('tags') || 'base').split(','), DIFFS = (arg('diffs') || 'normal').split(','), PL = (arg('players') || 'adult,bot0.85,bot1').split(',');
const N = +(arg('n') || 40), CAP = +(arg('cap') || 240);
const jobs = [];
for (const tag of TAGS) for (const diff of DIFFS) for (const p of PL) for (let s = 1; s <= N; s++) jobs.push({ tag, diff, player: p, seed: (p.startsWith('bot') ? 1000 : 0) + s, cap: CAP, config: (CFG[tag] || {})[diff] || {}, control: !!arg('control'), nudge: arg('nudge') ? +arg('nudge') : 0 });
const res = []; let next = 0, live = 0; const t0 = Date.now();
for (let i = 0; i < Math.max(1, Math.min(os.cpus().length, 8)); i++) {
  const wk = fork(__filename, ['worker']); live++;
  const feed = () => { const c = jobs.slice(next, next + 4); next += c.length; wk.send(c.length ? { cmd: 'jobs', jobs: c } : { cmd: 'exit' }); };
  wk.on('message', m => { res.push(...m.out); feed(); });
  wk.on('exit', () => { if (--live === 0) report(); });
  feed();
}
function report() {
  const q = (a, p) => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
  const L = [`windpath: ${process.argv.slice(2).join(' ')} — ${((Date.now() - t0) / 1000).toFixed(0)} s\n`,
    'Closed loop, windy run vs a calm twin (same moment, same player, wind off). Cell: gusts · median max |Δy| px · % of gusts where the path differs > 20 px · mean taps windy − calm · bumps windy − calm per gust\n',
    '| tag | diff | player | dir | gusts | median max Δy | path changed > 20 px | Δ taps / gust | Δ bumps / gust |', '|---|---|---|---|---|---|---|---|---|'];
  for (const tag of TAGS) for (const diff of DIFFS) for (const p of PL) {
    const gs = res.filter(r => r.tag === tag && r.diff === diff && r.player === p).flatMap(r => r.gusts);
    for (const d of ['up', 'down', 'back', 'fwd', 'all']) {
      const a = d === 'all' ? gs : gs.filter(x => x.dir === d); if (!a.length) continue;
      L.push(`| ${tag} | ${diff} | ${p} | ${d} | ${a.length} | ${q(a.map(x => x.maxD), 0.5).toFixed(0)} | ${(100 * a.filter(x => x.maxD > 20).length / a.length).toFixed(0)} % | ${(a.reduce((s, x) => s + x.tapsA - x.tapsB, 0) / a.length).toFixed(2)} | ${(a.reduce((s, x) => s + x.bA - x.bB, 0) / a.length).toFixed(3)} |`);
    }
  }
  const txt = L.join('\n') + '\n';
  fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'out', `windpath-${arg('name') || 'last'}.md`), txt);
  console.log(txt);
}
