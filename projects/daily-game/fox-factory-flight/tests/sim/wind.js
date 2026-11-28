#!/usr/bin/env node
// Rusty's Acorn Works — wind playtest (report-only; never edits game/).
// Plays headless rounds like harness.js, and for EVERY gust also runs a counterfactual twin of the world that is
// cloned at the gust's warning and gets exactly the same taps, but with the push switched off (no gy/gx, no
// scroll change, no drift, no hanger flutter). Bumps in the gust window [push start, push end + 1 s] that the
// windy world has and the calm twin does not are "caused by the wind".
// Also: a player-independent acorn-reachability scan (ghost world) during gusts vs calm.
//
//   node tests/sim/wind.js                         # base, all models, all difficulties
//   node tests/sim/wind.js --tags=base,rec --quick
//   node tests/sim/wind.js --tags=rec --diffs=easy --players=kid4,kid6 --n=200
// Writes tests/sim/out/wind-<tag>.json and wind-summary-<tags>.md.
'use strict';
const fs = require('fs');
const path = require('path');
const os = require('os');
const { fork } = require('child_process');
const H = require('./harness.js');
const { RAW, W, PLAYERS, makePlayer } = H;

PLAYERS['bot0.6'] = { kind: 'bot', label: 'bot skill 0.6', skill: 0.6 };
PLAYERS.idle.label = 'idle (one tap to start)';

/* ------------------------------------------------------------------ configs under test (World `config` overrides) */
const CONFIGS = {
  base: { easy: {}, normal: {}, hard: {} },
  // the recommended changes (docs/reports/playtest.md §7); each key: old → new
  rec: {
    easy: {
      hurtTime: 3.0,          // 2.5 → 3.0: a 1–2 s lapse costs one battery, not two
      acornsPerBattery: 5,    // 6 → 5: refills a little faster
      gustStrength: 0.75      // 0.6 → 0.75: the wind is felt more (drift 18 → 22 px, push 72 → 90 px/s² in ch.1); no extra bumps
    },
    normal: {},
    hard: {}
  }
};
// optional extra candidate sets from a JSON file: --cfgfile=path  ({ tag: { easy: {...}, normal: {...}, hard: {...} } })
const arg = k => { const a = process.argv.find(s => s.startsWith('--' + k)); return a === undefined ? undefined : (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true); };
if (arg('cfgfile')) Object.assign(CONFIGS, JSON.parse(fs.readFileSync(arg('cfgfile'), 'utf8')));

/* ------------------------------------------------------------------ deep clone of a World (keeps prototypes and shared refs) */
function cloneWorld(w) {
  const m = new Map();
  const cl = o => {
    if (o === null || typeof o !== 'object') return o;
    if (m.has(o)) return m.get(o);
    const c = Array.isArray(o) ? [] : Object.create(Object.getPrototypeOf(o));
    m.set(o, c);
    for (const k of Object.keys(o)) { if (k === 'flap' || k === 'opts') continue; c[k] = cl(o[k]); }
    return c;
  };
  const c = cl(w);
  c.opts = w.opts;
  return c;
}
function calmTwin(w) {
  const t = cloneWorld(w);
  t.events = [];
  t.wind.accel = 0; t.wind.scrollK = 0;
  t.cfg.windDriftMax = 0; t.cfg.windFlutter = 0; t.cfg.gustStrength = 0;
  return t;
}

/* ------------------------------------------------------------------ one round with gust counterfactuals */
const WIN_AFTER = 1.0;   // s after the push ends that still counts as "the gust's" window
function playRound(job) {
  const { diff, seed, player } = job, cap = job.cap || 300;
  const w = new W({ seed, difficulty: diff, config: job.config || {} });
  let flapped = false;
  const orig = W.prototype.flap;
  w.flap = function () { flapped = true; return orig.call(w); };
  const pl = makePlayer(player, w, seed);
  const dt = 1 / 60, maxFrames = Math.round((cap + 40) / dt);
  const L = () => Math.min(w.level, 4);
  const r = {
    diff, seed, player, tag: job.tag, died: false, t: 0, score: 0, acorns: 0, level: 0, firstPoint: null, levelEnd: [],
    // per chapter (level 0..4): seconds and bumps in the gust windows vs calm, acorns in windows vs calm
    ch: [0, 1, 2, 3, 4].map(() => ({ secs: 0, wSecs: 0, bumps: 0, wBumps: 0, acorns: 0, wAcorns: 0, ceil: 0 })),
    gusts: [], deathLevel: -1
  };
  let open = null;   // the gust being tracked {twin, dir, level, warnAt, pushAt, endAt, main, cf, mainBumps[]}
  const close = g => {
    r.gusts.push({ dir: g.dir, level: g.level, main: g.main, cf: g.cf, b: g.mainBumps, cfb: g.cfBumps, cut: !!g.cut });
  };
  let frames = 0;
  while (w.phase !== 'over' && frames < maxFrames) {
    flapped = false;
    pl.step(dt, w);
    if (open && open.twin) {
      if (flapped) orig.call(open.twin);
      open.twin.update(dt);
      for (const e of open.twin.drainEvents()) {
        const inWin = open.pushAt !== null && open.twin.t >= open.pushAt;
        if (!inWin) continue;
        if (e.type === 'bump' || (e.type === 'counter' && e.cost)) { open.cf++; open.cfBumps.push(+(open.twin.t - open.pushAt).toFixed(2)); }
      }
    }
    const wasPlaying = w.phase === 'playing';
    w.update(dt); frames++;
    const lv = L();
    if (wasPlaying && w.phase === 'playing') {
      if (w.t >= cap) break;
      const inWin = w.wind.phase === 'gust' || (open && open.endAt !== null && w.t <= open.endAt + WIN_AFTER);
      r.ch[lv].secs += dt; if (inWin) r.ch[lv].wSecs += dt;
      if (w.fox.y - w.cfg.foxR <= w.cfg.ceilingY + 0.5) r.ch[lv].ceil += dt;
    }
    for (const e of w.drainEvents()) {
      if ((e.type === 'acorn' || e.type === 'pass') && r.firstPoint === null) r.firstPoint = +w.t.toFixed(2);
      if (e.type === 'levelUp') r.levelEnd.push(+w.t.toFixed(2));
      if (e.type === 'down') { r.died = true; r.deathLevel = lv; }
      const winNow = w.wind.phase === 'gust' || (open && open.pushAt !== null && open.endAt === null) || (open && open.endAt !== null && w.t <= open.endAt + WIN_AFTER);
      if (e.type === 'acorn') { r.ch[lv].acorns++; if (winNow) r.ch[lv].wAcorns++; }
      const isBump = e.type === 'bump' || (e.type === 'counter' && e.cost);
      if (isBump) {
        r.ch[lv].bumps++; if (winNow) r.ch[lv].wBumps++;
        if (open && open.pushAt !== null) {
          open.main++;
          open.mainBumps.push({ dt: +(w.t - open.pushAt).toFixed(2), kind: e.type === 'counter' ? 'counter' : e.kind, part: e.type === 'counter' ? 'counter' : e.part,
            rel: e.type === 'counter' ? 'top' : (w._hit.ny < -0.3 ? 'top' : w._hit.ny > 0.3 ? 'under' : 'side') });
        }
      }
      if (e.type === 'gustWarn' && w.phase === 'playing') {
        if (open) close(open);
        open = { twin: calmTwin(w), dir: e.dir, level: lv, warnAt: w.t, pushAt: null, endAt: null, main: 0, cf: 0, mainBumps: [], cfBumps: [] };
      }
      if (e.type === 'gust' && open) open.pushAt = w.t;
      if (e.type === 'gustEnd' && open && open.endAt === null) { open.endAt = w.t; if (w.phase !== 'playing') open.cut = true; }
    }
    if (open && open.endAt !== null && (w.t > open.endAt + WIN_AFTER || w.phase !== 'playing')) { if (open.pushAt !== null) close(open); open = null; }
  }
  if (open && open.pushAt !== null) { open.cut = true; close(open); }
  r.t = +Math.min(w.t, cap).toFixed(2);
  r.score = w.score; r.acorns = w.acornCount; r.level = w.level;
  for (const c of r.ch) for (const k of Object.keys(c)) c[k] = +c[k].toFixed(2);
  return r;
}

/* ------------------------------------------------------------------ acorn reachability (player-independent ghost world)
 * Every acorn is checked once, the step its centre crosses Rusty's x: is there a fox-centre height within
 * pickup range of it that is free of every obstacle (and inside the ceiling/counter band)? Gust = the push is on or
 * ended ≤ 1.5 s ago (acorns take ≈1.5 s to settle). Also counts acorns pinned to the band edges and the drift. */
function acornScan(diff, seed, config, secs) {
  const w = new W({ seed, difficulty: diff, config: Object.assign({}, config || {}, { batteries: 1e9, maxBatteries: 1e9 }) });
  w._collide = () => false; w._pickAcorns = () => {};
  w.flap();
  const c = w.cfg, h = c.step, r = c.foxR - c.hitForgive, R = c.foxR + c.acornR + c.acornForgive - 2;
  const yLo = c.ceilingY + c.foxR, yHi = c.counterY - c.foxR - 1;
  const out = { gust: { n: 0, blocked: 0, edge: 0, drift: 0 }, calm: { n: 0, blocked: 0, edge: 0, drift: 0 }, dir: {} };
  let lastEnd = -1e9;
  const seen = new Set();
  for (let k = 0; k < Math.round(secs / h); k++) {
    w.fox.y = 250; w.fox.vy = 0; w.update(h);
    if (w.wind.phase === 'gust') lastEnd = w.t;
    for (const l of w.acorns) {
      if (l._y0 === undefined) l._y0 = l.baseY;
      if (seen.has(l) || l.x > w.fox.x) continue;
      seen.add(l);
      if (w.t < 3) continue;
      const g = w.wind.phase === 'gust' || w.t - lastEnd <= 1.5;
      const bin = g ? out.gust : out.calm;
      let ok = false;
      for (let y = Math.max(yLo, l.y - R); y <= Math.min(yHi, l.y + R) && !ok; y += 2) if (!W.prototype._collide.call(w, w.fox.x, y, r)) ok = true;
      bin.n++; if (!ok) bin.blocked++;
      if ((l.baseY <= c.acornYMin + 0.5 || l.baseY >= c.acornYMax - 0.5) && Math.abs(l.baseY - l._y0) > 5) bin.edge++;   // blown to the edge
      bin.drift += Math.abs(l.baseY - l._y0);
      if (g) { const d = w.wind.dir || 'after'; out.dir[d] = out.dir[d] || { n: 0, blocked: 0 }; out.dir[d].n++; if (!ok) out.dir[d].blocked++; }
    }
  }
  return out;
}

module.exports = { playRound, acornScan, CONFIGS };

/* ------------------------------------------------------------------ worker */
if (require.main === module && process.argv[2] === 'worker') {
  process.on('message', msg => {
    if (msg.cmd === 'jobs') {
      const out = msg.jobs.map(j => {
        const cfg = j.cfg || (CONFIGS[j.tag] || {})[j.diff] || {};
        if (j.type === 'acorn') return Object.assign({ type: 'acorn', tag: j.tag, diff: j.diff, seed: j.seed }, acornScan(j.diff, j.seed, cfg, j.secs));
        if (j.type === 'reach') return Object.assign({ type: 'reach', tag: j.tag, diff: j.diff, seed: j.seed }, H.reach(j.diff, j.seed, cfg, j.secs));
        return Object.assign({ type: 'round' }, playRound(Object.assign({}, j, { config: cfg })));
      });
      process.send({ cmd: 'done', out });
    } else if (msg.cmd === 'exit') process.exit(0);
  });
  return;
}

/* ------------------------------------------------------------------ main */
if (require.main !== module) return;
const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const QUICK = !!arg('quick');
const TAGS = (arg('tags') || 'base').split(',');
const DIFFS = (arg('diffs') || 'easy,normal,hard').split(',');
const ALL = ['kid4', 'kid6', 'adult', 'bot0.3', 'bot0.6', 'bot0.85', 'bot1', 'spam', 'ceiling', 'idle'];
const PL = (arg('players') || ALL.join(',')).split(',');
const N = arg('n') ? +arg('n') : null;
const nFor = p => N || (PLAYERS[p].kind === 'human' ? (QUICK ? 50 : 200) : PLAYERS[p].kind === 'bot' ? (QUICK ? 12 : 40) : (QUICK ? 20 : 60));
const CAP = +(arg('cap') || 300);

const jobs = [];
for (const tag of TAGS) for (const diff of DIFFS) {
  for (const p of PL) for (let s = 1; s <= nFor(p); s++) jobs.push({ type: 'round', tag, diff, seed: (PLAYERS[p].kind === 'bot' ? 1000 : 0) + s, player: p, cap: CAP });
  if (!arg('noacorn')) for (let s = 1; s <= (QUICK ? 10 : 30); s++) jobs.push({ type: 'acorn', tag, diff, seed: 700 + s, secs: 240 });
  if (arg('reach')) for (let s = 1; s <= +arg('reach'); s++) jobs.push({ type: 'reach', tag, diff, seed: 500 + s, secs: 240 });
}
const cost = j => j.type === 'reach' ? 1e6 : j.type === 'acorn' ? 30 : (j.player.startsWith('bot') ? 100 : j.player === 'adult' ? 60 : 10);
for (const j of jobs) j.cfg = (CONFIGS[j.tag] || {})[j.diff] || {};   // workers do not see --cfgfile
jobs.sort((a, b) => cost(b) - cost(a));

function runPool(list) {
  return new Promise(resolve => {
    const nW = Math.max(1, Math.min(os.cpus().length, 8)), results = [];
    let next = 0, live = 0, done = 0;
    const t0 = Date.now();
    for (let i = 0; i < nW; i++) {
      const wk = fork(__filename, ['worker']);
      live++;
      const feed = () => { const c = []; while (next < list.length && c.length < (list[next].type === 'reach' ? 1 : 6)) { c.push(list[next++]); if (c[0].type === 'reach') break; } if (c.length) wk.send({ cmd: 'jobs', jobs: c }); else wk.send({ cmd: 'exit' }); };
      wk.on('message', m => { if (m.cmd !== 'done') return; results.push(...m.out); done += m.out.length; if (done % 300 < m.out.length) process.stderr.write(`  ${done}/${list.length}, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`); feed(); });
      wk.on('exit', () => { if (--live === 0) resolve(results); });
      feed();
    }
  });
}

const q = (a, p) => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const pc = (n, d) => d ? (100 * n / d).toFixed(0) + ' %' : '–';
const f0 = v => (isFinite(v) ? v.toFixed(0) : '–'), f2 = v => (isFinite(v) ? v.toFixed(3) : '–');
const wilsonLo = (k, n) => { if (!n) return NaN; const z = 1.96, p = k / n, d = 1 + z * z / n; return 100 * (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; };

(async () => {
  const t0 = Date.now();
  process.stderr.write(`${jobs.length} jobs\n`);
  const res = await runPool(jobs);
  const out = [];
  const line = s => out.push(s);
  line(`# Wind playtest summary\n\n\`node tests/sim/wind.js ${process.argv.slice(2).join(' ')}\` — ${((Date.now() - t0) / 1000).toFixed(0)} s, cap ${CAP} s.\n`);
  for (const tag of TAGS) {
    const rounds = res.filter(r => r.type === 'round' && r.tag === tag);
    fs.writeFileSync(path.join(OUT, `wind-${tag}${arg('diffs') ? '-' + arg('diffs').replace(/,/g, '') : ''}.json`), JSON.stringify(res.filter(r => r.tag === tag)));
    for (const diff of DIFFS) {
      const rd = rounds.filter(r => r.diff === diff);
      if (!rd.length) continue;
      line(`\n## ${tag} / ${diff}\n`);
      line('| player | n | survival med (p10–p90) s | finish ch.1 (95 % CI low) | reach ch.2 / 3 / 4 | full book (4 ch.) | score med (p10–p90) | 1st point med s | bumps/min | died in ch. 1/2/3/4/5 |');
      line('|---|---|---|---|---|---|---|---|---|---|');
      for (const p of PL) {
        const rs = rd.filter(r => r.player === p); if (!rs.length) continue;
        const n = rs.length, T = rs.map(r => r.t), S = rs.map(r => r.score), fp = rs.map(r => r.firstPoint).filter(v => v !== null);
        const c1 = rs.filter(r => r.level >= 1).length, mins = T.reduce((a, b) => a + b, 0) / 60;
        const bumps = rs.reduce((s, r) => s + r.ch.reduce((a, c) => a + c.bumps, 0), 0);
        const dl = [0, 1, 2, 3, 4].map(L => rs.filter(r => r.died && r.deathLevel === L).length);
        line(`| ${PLAYERS[p].label} | ${n} | ${f0(q(T, 0.5))} (${f0(q(T, 0.1))}–${f0(q(T, 0.9))}) | ${pc(c1, n)} (${f0(wilsonLo(c1, n))} %) | ${[1, 2, 3].map(L => pc(rs.filter(r => r.level >= L).length, n)).join(' / ')} | ${pc(rs.filter(r => r.level >= 4).length, n)} | ${f0(q(S, 0.5))} (${f0(q(S, 0.1))}–${f0(q(S, 0.9))}) | ${fp.length ? q(fp, 0.5).toFixed(1) : '–'} | ${(bumps / mins).toFixed(1)} | ${dl.join(' / ')} |`);
      }
      line('\nBumps per second in the gust window (push start → push end + 1 s) vs calm, per chapter (all runs that were alive there):\n');
      line('| player | ch.1 gust / calm | ch.2 | ch.3 | ch.4 | acorns/s gust / calm (all ch.) |');
      line('|---|---|---|---|---|---|');
      for (const p of PL) {
        const rs = rd.filter(r => r.player === p); if (!rs.length || PLAYERS[p].kind === 'idle') continue;
        const cells = [0, 1, 2, 3].map(L => {
          const s = k => rs.reduce((a, r) => a + r.ch[L][k], 0);
          const ws = s('wSecs'), cs = s('secs') - ws;
          return ws > 5 ? `${f2(s('wBumps') / ws)} / ${f2((s('bumps') - s('wBumps')) / cs)}` : '–';
        });
        const s = k => rs.reduce((a, r) => a + r.ch.reduce((b, c) => b + c[k], 0), 0);
        line(`| ${PLAYERS[p].label} | ${cells.join(' | ')} | ${(s('wAcorns') / s('wSecs')).toFixed(2)} / ${((s('acorns') - s('wAcorns')) / (s('secs') - s('wSecs'))).toFixed(2)} |`);
      }
      line('\nCounterfactual: bumps added by the wind per gust (windy world − calm twin with the same taps), by chapter × direction. Cell = added per gust (gusts; % of gusts where the wind added ≥ 1 bump):\n');
      line('| player | ch | up | down | back (headwind) | fwd (tailwind) | all |');
      line('|---|---|---|---|---|---|---|');
      for (const p of PL) {
        const rs = rd.filter(r => r.player === p); if (!rs.length || !['human', 'bot'].includes(PLAYERS[p].kind)) continue;
        for (const L of [0, 1, 2, 3]) {
          const gs = rs.flatMap(r => r.gusts.filter(g => g.level === L));
          if (!gs.length) continue;
          const cell = arr => arr.length ? `${(arr.reduce((a, g) => a + g.main - g.cf, 0) / arr.length).toFixed(3)} (${arr.length}; ${pc(arr.filter(g => g.main > g.cf).length, arr.length)})` : '–';
          line(`| ${PLAYERS[p].label} | ${L + 1} | ${['up', 'down', 'back', 'fwd'].map(d => cell(gs.filter(g => g.dir === d))).join(' | ')} | ${cell(gs)} |`);
        }
      }
      // cheap bumps: wind-added gusts, by what was hit and how soon after the push started
      line('\nWind-added bumps (gusts where windy > twin): what was hit and when (s after the push starts):\n');
      line('| player | wind-added gusts | hit: counter / stack top / stack side / hanger under / hanger side-top / chain-handle / vent | ≤ 0.6 s after push | 0.6–1.5 s | > 1.5 s |');
      line('|---|---|---|---|---|---|');
      for (const p of PL) {
        const rs = rd.filter(r => r.player === p); if (!rs.length || !['human', 'bot'].includes(PLAYERS[p].kind)) continue;
        const gs = rs.flatMap(r => r.gusts.filter(g => g.main > g.cf));
        const bs = gs.map(g => g.b[0]).filter(Boolean);
        const k = f => bs.filter(f).length;
        line(`| ${PLAYERS[p].label} | ${gs.length} | ${[b => b.kind === 'counter', b => b.kind === 'stack' && b.rel === 'top', b => b.kind === 'stack' && b.rel !== 'top', b => b.kind === 'hang' && b.part === 'head' && b.rel === 'under', b => b.kind === 'hang' && b.part === 'head' && b.rel !== 'under', b => b.kind === 'hang' && b.part !== 'head', b => b.kind === 'vent'].map(f => pc(k(f), bs.length)).join(' / ')} | ${pc(k(b => b.dt <= 0.6), bs.length)} | ${pc(k(b => b.dt > 0.6 && b.dt <= 1.5), bs.length)} | ${pc(k(b => b.dt > 1.5), bs.length)} |`);
      }
      const ac = res.filter(r => r.type === 'acorn' && r.tag === tag && r.diff === diff);
      if (ac.length) {
        const sum = (b, k) => ac.reduce((a, r) => a + r[b][k], 0);
        const dirs = {}; for (const r of ac) for (const d of Object.keys(r.dir)) { dirs[d] = dirs[d] || { n: 0, blocked: 0 }; dirs[d].n += r.dir[d].n; dirs[d].blocked += r.dir[d].blocked; }
        line(`\nAcorn reachability (${ac.length} ghost seeds × 240 s): calm ${sum('calm', 'n')} acorns, ${pc(sum('calm', 'blocked'), sum('calm', 'n'))} unreachable without a bump, ${pc(sum('calm', 'edge'), sum('calm', 'n'))} at the band edge, mean drift ${(sum('calm', 'drift') / sum('calm', 'n')).toFixed(1)} px; gust ${sum('gust', 'n')} acorns, ${pc(sum('gust', 'blocked'), sum('gust', 'n'))} unreachable, ${pc(sum('gust', 'edge'), sum('gust', 'n'))} at the edge, mean drift ${(sum('gust', 'drift') / sum('gust', 'n')).toFixed(1)} px. By direction: ${Object.keys(dirs).map(d => `${d} ${pc(dirs[d].blocked, dirs[d].n)} of ${dirs[d].n}`).join(', ')}.\n`);
      }
      const rc = res.filter(r => r.type === 'reach' && r.tag === tag && r.diff === diff);
      if (rc.length) line(`No-hit path for 240 s: ${rc.filter(r => r.ok).length}/${rc.length} seeds${rc.some(r => !r.ok) ? ' (dead ends: ' + rc.filter(r => !r.ok).map(r => 'seed ' + r.seed + ' t=' + r.deadAt).join(', ') + ')' : ''}; fewest safe states ${Math.min(...rc.map(r => r.minAlive))}; narrowest free band ${Math.min(...rc.map(r => r.minFree))} px.\n`);
    }
  }
  const name = `wind-summary-${TAGS.join('+')}${arg('diffs') ? '-' + arg('diffs').replace(/,/g, '') : ''}${arg('players') ? '-' + arg('players').replace(/[,.]/g, '') : ''}.md`;
  fs.writeFileSync(path.join(OUT, name), out.join('\n') + '\n');
  console.log(out.join('\n'));
  process.stderr.write(`done in ${((Date.now() - t0) / 1000).toFixed(0)} s → tests/sim/out/${name}\n`);
})();
