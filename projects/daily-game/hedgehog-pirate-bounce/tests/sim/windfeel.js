#!/usr/bin/env node
// Pip's Windy Treasure — "is the wind actually felt?" (report-only; never edits game/).
//   node tests/sim/windfeel.js [--n 30] [--cap 300] [--diffs easy,normal,hard] [--models bot0.5,kid4]
//                              [--set 'DIFF.easy.windK=0.7,ZONE_WIND.2.max=1.0,ITEM_WIND_K=5'] [--out f.json]
// Plays games and, at EVERY launch (sail bounce, serve, compass release, rope-net), replays that launch twice
// off-line from the same state: once in the wind the world will really blow (current ease + the pending change, as
// Bot.windAt), once in a dead calm. It records
//   · dLand  — how far the wind moves where the ball comes back down to Pip's line (first block bounce included)
//              vs. Pip's width (the sail, DIFF.paddleW) and vs. his reach (w/2 + r: a still Pip would miss);
//   · block  — whether the wind changes WHICH crate the ball hits first (or hit ↔ no hit);
//   · coins  — the sideways distance a coin drifts in the wind over its fall from where it spawned.
// At every serve and compass hold it also runs the AIM-ARC test: for each target crate (lowest live crate of
// each column) find the Pip x where the dotted arc (previewArc) says the ball will hit it — once with the arc the
// game shows (wind-bent), once with a calm arc (what a player who ignores the wind would aim with) — and fly both
// in the real wind: how often does each hit the target?
'use strict';
const fs = require('fs');
const { load } = require('../unit/load');
const { botPlayer, kid5 } = require('./players');

function arg(name, def) { const i = process.argv.indexOf('--' + name); return i > 0 ? process.argv[i + 1] : def; }
const N = +arg('n', 30), CAP = +arg('cap', 300);
function setPath(obj, path, val) { const ks = path.split('.'); let o = obj; for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]]; o[ks[ks.length - 1]] = val; }
function fresh(sets) {
  const PWT = load(), W = PWT.World, C = W.CONFIG;
  for (const kv of (sets || '').split(',').filter(Boolean)) {
    const [k, v] = kv.split('='), val = isNaN(+v) ? v : +v;
    if (k === 'WINDx') { for (const z of W.ZONE_WIND) z.max *= val; continue; }          // scale every biome
    if (k.startsWith('ZONE_WIND.') || k.startsWith('LAYOUTS.')) setPath(W, k, val); else setPath(C, k, val);
  }
  return PWT;
}
const M = Math, clamp = (v, a, b) => v < a ? a : v > b ? b : v;

/** fly (x,y,vx,vy) with wind function wf: the first live block it touches (id) and where, or the landing on the
 *  sail line if it hits nothing first. Exact constant-acceleration steps ≤ 1/240 s and ≤ 0.08 u. */
function firstContact(PWT, w, x, y, vx, vy, wf) {
  const C = PWT.World.CONFIG, r = C.BALL_R, g = w.gravity.g, line = C.PADDLE_Y + r, top = C.CEIL - r, R = C.FIELD_W - r;
  const list = w.bricks.filter(k => k.alive);
  let t = 0;
  for (let n = 0; n < 4000; n++) {
    let h = 1 / 240; const sp = M.abs(vx) + M.abs(vy); if (sp * h > 0.08) h = 0.08 / sp;
    const ax = wf(t + h / 2);
    x += vx * h + 0.5 * ax * h * h; vx += ax * h; y += vy * h - 0.5 * g * h * h; vy -= g * h; t += h;
    if (x < r && vx < 0) { x = 2 * r - x; vx = -vx; }
    if (x > R && vx > 0) { x = 2 * R - x; vx = -vx; }
    x = clamp(x, r, R);
    if (y > top && vy > 0) { y = 2 * top - y; vy = -vy; }
    for (const k of list) {
      const hw = k.w / 2, hh = k.h / 2;
      if (M.abs(x - k.x) > hw + r || M.abs(y - k.y) > hh + r) continue;
      const qx = clamp(x, k.x - hw, k.x + hw), qy = clamp(y, k.y - hh, k.y + hh);
      if ((x - qx) ** 2 + (y - qy) ** 2 < r * r) return { id: k.id, x, y, t };
    }
    if (vy < 0 && y <= line) return { id: null, x, y, t };
  }
  return { id: null, x, y, t };
}

function windFn(PWT, w) {
  const wd = JSON.parse(JSON.stringify(w.wind)), E = PWT.World.CONFIG.WIND_EASE;
  return t => PWT.Bot.windAt(wd, t, E);
}

/** Pip x that makes previewArc(off) hit block k; the preview is computed with wind ax `axOverride` (null = real) */
function aimFor(w, k, off, axOverride) {
  const C = w.constructor.CONFIG, hw = w.paddle.w / 2, save = w.wind.ax;
  if (axOverride !== null) w.wind.ax = axOverride;
  let best = null, bs = 1e9;
  for (let x = hw; x <= C.FIELD_W - hw + 1e-9; x += 0.1) {
    const pts = w.previewArc(off, 2.5, x), q = pts[pts.length - 1];
    const hit = M.abs(q.x - k.x) <= k.w / 2 + C.BALL_R + 0.03 && M.abs(q.y - k.y) <= k.h / 2 + C.BALL_R + 0.03;
    if (!hit) continue;
    const s = M.abs(q.x - k.x) + 0.02 * M.abs(x - w.paddle.x);     // the middle of the crate, close to where Pip is
    if (s < bs) { bs = s; best = x; }
  }
  w.wind.ax = save;
  return best;
}

function play(PWT, model, diff, seed, acc) {
  const C = PWT.World.CONFIG, w = new PWT.World({ seed, difficulty: diff });
  const mk = model.startsWith('bot') ? botPlayer(PWT, +model.slice(3)) : kid5(PWT, { delay: 0.65, over: 0.45, noise: 0.6 });
  const step = mk(w, seed), dt = 1 / 60;
  const emit = w._emit.bind(w), Z = acc.zones;
  w._emit = function (e) {
    if ((e.type === 'paddle' || e.type === 'serve' || e.type === 'release' || e.type === 'net') && w.ball) {
      const b = w.ball, wf = windFn(PWT, w), calm = () => 0, z = Z[w.zone];
      const Lw = PWT.Bot.landBlocks(b.x, b.y, b.vx, b.vy, w.gravity.g, C, w.bricks, wf);
      const Lc = PWT.Bot.landBlocks(b.x, b.y, b.vx, b.vy, w.gravity.g, C, w.bricks, calm);
      const d = M.abs(Lw.x - Lc.x), reach = w.paddle.w / 2 + C.BALL_R;
      const Fw = firstContact(PWT, w, b.x, b.y, b.vx, b.vy, wf), Fc = firstContact(PWT, w, b.x, b.y, b.vx, b.vy, calm);
      z.launches++; z.dSum += d; z.ds.push(d);
      if (d > 1) z.gt1++;
      if (d > w.paddle.w / 2) z.gtHalf++;
      if (d > w.paddle.w) z.gtW++;
      if (d > reach) z.gtReach++;
      if (Fw.id !== Fc.id) z.blockChanged++;
    }
    if (e.type === 'gemSpawn') acc.coinSpawnX.set(e.id, e.x);
    if (e.type === 'gemCatch' || e.type === 'gemMiss') { /* drift measured below via ids */ }
    return emit(e);
  };
  // aim-arc test at each serve / hold (once per serve)
  let aimedFor = null;
  let t = 0;
  while (w.phase !== 'over' && t < CAP) {
    const b = w.ball;
    const key = b && b.onPaddle ? (w.phase + ':' + w.stats.serves + ':' + w.stats.catches) : null;
    if (key && key !== aimedFor && M.abs(w.wind.ax) > 1e-6) {
      aimedFor = key;
      const z = Z[w.zone], low = {};
      { // what the child SEES: how far the shown (wind-bent) dotted arc leans from the calm one, at its last common point
        const a = w.previewArc(b.stuckOff, 1.6), save = w.wind.ax; w.wind.ax = 0; const c = w.previewArc(b.stuckOff, 1.6); w.wind.ax = save;
        const n = M.min(a.length, c.length) - 1; z.arcLean.push(M.abs(a[n].x - c[n].x)); z.arcLen.push(n * 0.05);
      }
      for (const k of w.bricks) if (k.alive && (!low[k.col] || k.y < low[k.col].y)) low[k.col] = k;
      for (const c in low) {
        const k = low[c], xw = aimFor(w, k, b.stuckOff, null), xc = aimFor(w, k, b.stuckOff, 0);
        const fly = x => {
          if (x === null) return false;
          const x0 = clamp(x + b.stuckOff, C.BALL_R, C.FIELD_W - C.BALL_R), y0 = C.PADDLE_Y + C.BALL_R;
          const v = w._launch(x0, y0, clamp(b.stuckOff / (w.paddle.w / 2 + C.BALL_R), -1, 1), 0, w.phase !== 'serve');
          return firstContact(PWT, w, x0, y0, v.vx, v.vy, windFn(PWT, w)).id === k.id;
        };
        z.aimTries++;
        if (xw !== null) z.aimWindOk += fly(xw) ? 1 : 0; else z.aimWindNone++;
        if (xc !== null) z.aimCalmOk += fly(xc) ? 1 : 0; else z.aimCalmNone++;
        if (xw !== null && xc !== null) z.aimShift.push(M.abs(xw - xc));
      }
    }
    // coin drift: track each live coin's x relative to spawn when it reaches the catch band
    for (const g of w.gems) if (!g._seen && g.y < 1.8) { g._seen = 1; const x0 = acc.coinSpawnX.get(g.id); if (x0 !== undefined) Z[w.zone].coinDrift.push(M.abs(g.x - x0)); }
    step(dt); w.update(dt); t += dt; w.drainEvents();
  }
}

const sets = arg('set', ''), PWT = fresh(sets);
const DIFFS = arg('diffs', 'easy,normal,hard').split(','), MODELS = arg('models', 'bot0.5,kid4').split(',');
const q = (a, p) => { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); return s[M.min(s.length - 1, M.floor(p * s.length))]; };
const pc = (a, b) => b ? (100 * a / b).toFixed(0) + '%' : '-';
const ZN = ['beach', 'jungle', 'cliffs', 'frost'];
const out = [];
console.log(`\n### Wind felt? (${sets || 'shipped'}, n=${N}, cap ${CAP} s; Pip width = sail width)\n`);
console.log('| model | diff | biome | launches | landing moved p50/p90 u | > 1 u | > ½ Pip | > 1 Pip | > reach (still Pip misses) | first crate changed | coin drift p50/p90 u | aim: wind arc hits / calm arc hits | aim x shift p50 u | dotted-arc lean p50/p90 u (arc length p50 s) |');
console.log('|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|---:|');
for (const model of MODELS) for (const diff of DIFFS) {
  const acc = { coinSpawnX: new Map(), zones: ZN.map(() => ({ launches: 0, dSum: 0, ds: [], gt1: 0, gtHalf: 0, gtW: 0, gtReach: 0, blockChanged: 0,
    aimTries: 0, aimWindOk: 0, aimCalmOk: 0, aimWindNone: 0, aimCalmNone: 0, aimShift: [], coinDrift: [], arcLean: [], arcLen: [] })) };
  for (let s = 1; s <= N; s++) play(PWT, model, diff, s * 1009 + 7, acc);
  acc.zones.forEach((z, i) => {
    console.log(`| ${model} | ${diff} | ${ZN[i]} | ${z.launches} | ${q(z.ds, 0.5).toFixed(2)}/${q(z.ds, 0.9).toFixed(2)} | ${pc(z.gt1, z.launches)} | ${pc(z.gtHalf, z.launches)} | ${pc(z.gtW, z.launches)} | ${pc(z.gtReach, z.launches)} | ${pc(z.blockChanged, z.launches)} | ${q(z.coinDrift, 0.5).toFixed(2)}/${q(z.coinDrift, 0.9).toFixed(2)} | ${pc(z.aimWindOk, z.aimTries)} / ${pc(z.aimCalmOk, z.aimTries)} | ${q(z.aimShift, 0.5).toFixed(2)} | ${q(z.arcLean, 0.5).toFixed(2)}/${q(z.arcLean, 0.9).toFixed(2)} (${q(z.arcLen, 0.5).toFixed(2)}) |`);
    out.push({ model, diff, zone: ZN[i], launches: z.launches, d50: q(z.ds, 0.5), d90: q(z.ds, 0.9), gt1: z.gt1 / z.launches, gtHalf: z.gtHalf / z.launches,
      gtW: z.gtW / z.launches, gtReach: z.gtReach / z.launches, blockChanged: z.blockChanged / z.launches, coin50: q(z.coinDrift, 0.5), coin90: q(z.coinDrift, 0.9),
      aimWind: z.aimWindOk / z.aimTries, aimCalm: z.aimCalmOk / z.aimTries, aimShift50: q(z.aimShift, 0.5), lean50: q(z.arcLean, 0.5), lean90: q(z.arcLean, 0.9) });
  });
  process.stderr.write('.');
}
process.stderr.write('\n');
const o = arg('out', ''); if (o) fs.writeFileSync(o, JSON.stringify({ sets, N, CAP, out }));
