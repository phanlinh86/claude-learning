#!/usr/bin/env node
// Lala's Little Digger — TOY DIGGER / LIFT / PARTY high-speed headless playtest (report-only; never edits game/js).
// Child models from lib.js (typical, taponly, rubber, slow3, tapper, spammer, perfect, bot<skill>) on the 5 lib viewports,
// EN / VI, 1/30 s frames. Per model × age:
//   * pace: session min, chapter s, round s (p90, max), stuck rounds (> 120 s), unfinished sessions, NaN;
//   * dig: tap → reveal s split by how the child dug (one tap alone / tapping along / rubbing), mean + p90; drive px (mean, max);
//   * digger: frames with its box (body + arm + bucket) off the safe screen or over the bubble / HUD (= 0), parked frames over
//     Lala (= 0), frames where a waiting / resting digger covers a buried mound's clue (cover score > coverMax), max sand bits
//     (≤ 80), clods per dump;
//   * lift: lifts per right find (= 1), lift height px (mean, min), lifts clamped under the bunting %, the riding find ever
//     inside the bunting (= 0), saplings grown per right find (= 1);
//   * party: rides per round (= 1), honks per ride (= 2), frames with Lala's pose off screen / over the bubble (= 0).
//   node tests/sim/hs_digger.js [--n 20] [--ages 3,4,5,6,7] [--models typical,taponly,rubber,slow3,tapper,spammer,bot0.8]
//                              [--config '{…}'] [--tag x]
// Output: markdown on stdout + tests/sim/out/digger_<tag>.md. Exit 1 on a stuck round, an unfinished session, NaN, the digger
// off screen / over the bubble, or Lala's pose off screen.
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 20), config = JSON.parse(get('config', '{}')), TAG = get('tag', 'base');
const MODELS = get('models', 'typical,taponly,rubber,slow3,tapper,spammer,bot0.8').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const VPS = Object.keys(L.VIEWPORTS), DT = 1 / 30;
const inScreen = (b, Ly) => b.x >= Ly.ins.left - 1e-6 && b.x + b.w <= Ly.W - Ly.ins.right + 1e-6 && b.y >= Ly.ins.top - 1e-6 && b.y + b.h <= Ly.H - Ly.ins.bottom + 1e-6;
const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;

function runOne(o) {
  const w = L.mkWorld({ vp: o.vp, age: o.age, lang: o.lang, seed: o.seed, config });
  const kid = L.makeModel(o.model, w, o.age, o.seed * 7 + 1);
  w.newSession();
  const cfg = w.cfg;
  const S = { done: false, nan: false, t: 0, rounds: [], chapters: [], digs: [], drives: [], jets: [], lifts: 0, oases: 0, found: 0, clamped: 0, inBunting: 0,
    digOff: 0, digBubble: 0, onLala: 0, covers: 0, parkedFrames: 0, maxSand: 0, dumps: 0, bigClods: 0, rides: 0, honks: 0, roundsDone: 0, offScreen: 0, overBubble: 0 };
  let rT = 0, cT = 0, dig = null, maxR = 0;
  while (w.state !== 'sessionDone' && S.t < 1500) {
    kid.step(DT); w.update(DT); S.t += DT;
    for (const e of w.drainEvents()) {
      if (kid.onEvent) kid.onEvent(e);
      switch (e.type) {
        case 'level': cT = S.t; break;
        case 'levelDone': S.chapters.push(S.t - cT); break;
        case 'round': rT = S.t; break;
        case 'roundDone': S.rounds.push(S.t - rT); maxR = Math.max(maxR, S.t - rT); S.roundsDone++; break;
        case 'dig': if (!e.again) dig = { t0: S.t, how: e.rub ? 'rub' : 'tap', assist: e.assist }; else if (dig && e.added && dig.how === 'tap') dig.how = e.rub ? 'rub' : 'along'; break;
        case 'drive': if (e.then === 'dig') S.drives.push(e.dist); break;
        case 'reveal': if (dig) { S.digs.push({ how: dig.how, s: S.t - dig.t0 }); dig = null; } break;
        case 'found': S.found++; break;
        case 'dump': S.dumps++; break;
        case 'clodLand': if (e.big) S.bigClods++; break;
        case 'fountain': { S.lifts++; S.jets.push(e.h); if (e.h < cfg.liftH - 1e-6) S.clamped++; break; }
        case 'oasis': S.oases++; break;
        case 'pounce': S.rides++; break;
        case 'honk': if (!e.tap) S.honks++; break;
      }
    }
    const Ly = w.layout, sh = Ly.shelf, d = w.digger;
    S.maxSand = Math.max(S.maxSand, w.sand.length);
    const db = w.diggerBox();
    if (!inScreen(db, Ly)) S.digOff++;
    if (overlap(db, Ly.bubble) || overlap(db, Ly.hud)) S.digBubble++;
    if (d.state === 'wait' || d.state === 'home' || d.state === 'dig' || d.state === 'lift') {
      if (!w._party && overlap(w._diggerBodyBox(), w._bunBox())) S.onLala++;
      if ((d.state === 'wait' || d.state === 'home') && w.state === 'round' && w.phase === 'dig' && !w.mounds.some(m => m.after === 'down')) {   // (it waits while a find floats off)
        S.parkedFrames++;
        let sc = 0;
        for (const m of w.mounds) if (m.state === 'buried') { const mb = w._clueBox(m), b = w._diggerBodyBox(); const ow = Math.min(b.x + b.w, mb.x + mb.w) - Math.max(b.x, mb.x), oh = Math.min(b.y + b.h, mb.y + mb.h) - Math.max(b.y, mb.y); if (ow > 0 && oh > 0) sc = Math.max(sc, ow * oh / (mb.w * mb.h)); }
        if (sc > 0.25) S.covers++;
      }
    }
    for (const m of w.mounds) {
      if (!Number.isFinite(m.thingY) || !Number.isFinite(m.thingX) || !Number.isFinite(m.jetY) || !Number.isFinite(m.oasis)) S.nan = true;
      if (m.state === 'found' && m.hasThing && m.jet > 0 && m.thingY - m.size < sh.y + sh.h) S.inBunting++;
    }
    if (w.bun.slide > 0) { const b = w.pounceBox(); if (!inScreen(b, Ly)) S.offScreen++; if (overlap(b, Ly.bubble)) S.overBubble++; }
    if (!['x', 'y', 'reachX', 'reachY', 'tilt', 'bounce', 'wheel', 'curl'].every(k => Number.isFinite(d[k])) || !Number.isFinite(w.bun.jumpY)) S.nan = true;
    if (S.nan) break;
  }
  S.done = w.state === 'sessionDone'; S.stuck = S.rounds.filter(x => x > 120).length; S.maxR = maxR;
  return S;
}

const out = [];
const P = (a, p) => L.pct(a, p), M = L.mean, f = L.f1;
out.push(`# hs_digger ${TAG} — ${N} sessions per model × age (viewports ${VPS.join(', ')}, EN / VI), config ${JSON.stringify(config)}\n`);
out.push('| model | age | done % | NaN | session min (p90) | chapter s [p10–p90] | round s (p90, max) | stuck | tap alone → reveal s (p90, max) | tapping along | rubbing | rub / along / alone % | drive px mean (max) | digger off screen / over bubble·HUD frames | parked on Lala | resting over a clue (> 25 %) % | max sand | big clods / dump | lifts / find | lift px mean (min) | lifts clamped % | find in the bunting frames | saplings / find | rides / round | honks / ride | Lala off screen / over bubble frames |');
out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
let bad = 0;
for (const model of MODELS) for (const age of AGES) {
  const R = [];
  for (let i = 0; i < N; i++) R.push(runOne({ model, age, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', seed: 1000 + i * 31 + age * 7 }));
  const all = k => [].concat(...R.map(r => r[k])), sum = k => R.reduce((s, r) => s + r[k], 0);
  const digs = all('digs'), by = h => digs.filter(d => d.how === h).map(d => d.s);
  const alone = by('tap'), along = by('along'), rub = by('rub'), nD = Math.max(1, digs.length);
  const done = R.filter(r => r.done).length, nan = R.filter(r => r.nan).length, stuck = sum('stuck');
  if (done < R.length || nan || stuck || sum('digOff') || sum('digBubble') || sum('offScreen') || sum('overBubble') || sum('inBunting')) bad++;
  const ses = R.filter(r => r.done).map(r => r.t / 60), ch = all('chapters'), rd = all('rounds'), jets = all('jets'), dr = all('drives');
  out.push(`| ${model} | ${age} | ${f(done / R.length * 100)} | ${nan} | ${f(M(ses))} (${f(P(ses, 0.9))}) | ${f(M(ch))} [${f(P(ch, 0.1))}–${f(P(ch, 0.9))}] | ${f(M(rd))} (${f(P(rd, 0.9))}, ${f(Math.max(0, ...rd))}) | ${stuck} | ` +
    `${alone.length ? (M(alone).toFixed(2) + ' (' + P(alone, 0.9).toFixed(2) + ', ' + Math.max(...alone).toFixed(2) + ')') : '—'} | ${along.length ? M(along).toFixed(2) : '—'} | ${rub.length ? M(rub).toFixed(2) : '—'} | ` +
    `${f(rub.length / nD * 100)} / ${f(along.length / nD * 100)} / ${f(alone.length / nD * 100)} | ${f(M(dr))} (${f(dr.length ? Math.max(...dr) : 0)}) | ${sum('digOff')} / ${sum('digBubble')} | ${sum('onLala')} | ` +
    `${f(sum('covers') / Math.max(1, sum('parkedFrames')) * 100)} | ${Math.max(...R.map(r => r.maxSand))} | ${(sum('bigClods') / Math.max(1, sum('dumps'))).toFixed(2)} | ` +
    `${(sum('lifts') / Math.max(1, sum('found'))).toFixed(2)} | ${f(M(jets))} (${f(jets.length ? Math.min(...jets) : 0)}) | ${f(sum('clamped') / Math.max(1, jets.length) * 100)} | ${sum('inBunting')} | ` +
    `${(sum('oases') / Math.max(1, sum('found'))).toFixed(2)} | ${(sum('rides') / Math.max(1, sum('roundsDone'))).toFixed(2)} | ${(sum('honks') / Math.max(1, sum('rides'))).toFixed(2)} | ${sum('offScreen')} / ${sum('overBubble')} |`);
  process.stderr.write('.');
}
process.stderr.write('\n');
const md = out.join('\n') + '\n';
console.log(md);
const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'digger_' + TAG + '.md'), md);
process.exit(bad ? 1 : 0);
