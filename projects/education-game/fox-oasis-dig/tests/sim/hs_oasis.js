#!/usr/bin/env node
// Sasa's Oasis Dig — WHIRLWIND / FOUNTAIN / POUNCE high-speed headless playtest (report-only; never edits game/js).
// Replaces the snow game's rub-focused hs_snow.js. Child models from lib.js (typical, taponly, rubber, slow3, tapper,
// spammer, perfect, bot<skill>) on the 5 lib viewports, EN / VI, 1/30 s frames. Per model × age:
//   * pace: session min, chapter s, round s (p90, max), stuck rounds (> 120 s), unfinished sessions, NaN;
//   * dig: tap → reveal s split by how the child dug (one tap alone / tapping along / rubbing), mean + p90;
//   * whirlwind: frames where its tip left the dune top during a gust (should be 0), max sand clumps (≤ 80);
//   * fountain: fountains per right find (= 1), jet height px (mean, min), jets clamped under the carpet %, the riding
//     thing ever inside the carpet (should be 0), oasis pools grown per right find (= 1);
//   * pounce: pounces per round (= 1), dive distance px, apex px, frames with Sasa's pose off screen / over the bubble (= 0).
//   node tests/sim/hs_oasis.js [--n 20] [--ages 3,4,5,6,7] [--models typical,taponly,rubber,slow3,tapper,spammer,bot0.8]
//                              [--config '{…}'] [--tag x]
// Output: markdown on stdout + tests/sim/out/oasis_<tag>.md. Exit 1 on a stuck round, an unfinished session or NaN.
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
  const S = { done: false, nan: false, t: 0, rounds: [], chapters: [], digs: [], jets: [], fountains: 0, oases: 0, found: 0, clamped: 0, inCarpet: 0,
    offDune: 0, maxSand: 0, pounces: 0, roundsDone: 0, pD: [], pA: [], offScreen: 0, overBubble: 0 };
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
        case 'reveal': if (dig) { S.digs.push({ how: dig.how, s: S.t - dig.t0 }); dig = null; } break;
        case 'found': S.found++; break;
        case 'fountain': { S.fountains++; S.jets.push(e.h); if (e.h < w.cfg.fountainH - 1e-6) S.clamped++; break; }
        case 'oasis': S.oases++; break;
        case 'pounce': S.pounces++; S.pD.push(e.dist); S.pA.push(w.bun._apex); break;
      }
    }
    const Ly = w.layout, sh = Ly.shelf;
    S.maxSand = Math.max(S.maxSand, w.sand.length);
    if (w.dig && w.shovel.state === 'scoop') { const m = w.moundById(w.dig.id); if (Math.abs(w.shovel.y - (m.y - m.h0 * (1 - m.dig))) > 1) S.offDune++; }
    for (const m of w.mounds) {
      if (!Number.isFinite(m.thingY) || !Number.isFinite(m.jetY) || !Number.isFinite(m.oasis)) S.nan = true;
      if (m.state === 'found' && m.hasThing && m.jet > 0 && m.thingY - m.size < sh.y + sh.h) S.inCarpet++;
    }
    if (w.bun.slide > 0) { const b = w.pounceBox(); if (!inScreen(b, Ly)) S.offScreen++; if (overlap(b, Ly.bubble)) S.overBubble++; }
    if (!Number.isFinite(w.shovel.x) || !Number.isFinite(w.bun.jumpY)) S.nan = true;
    if (S.nan) break;
  }
  S.done = w.state === 'sessionDone'; S.stuck = S.rounds.filter(x => x > 120).length; S.maxR = maxR;
  return S;
}

const out = [];
const P = (a, p) => L.pct(a, p), M = L.mean, f = L.f1;
out.push(`# hs_oasis ${TAG} — ${N} sessions per model × age (viewports ${VPS.join(', ')}, EN / VI), config ${JSON.stringify(config)}\n`);
out.push('| model | age | done % | NaN | session min (p90) | chapter s [p10–p90] | round s (p90, max) | stuck | tap alone → reveal s (p90) | tapping along | rubbing | rub / along / alone % | whirlwind off the dune frames | max sand | fountains / find | jet px mean (min) | jets clamped % | thing in the carpet frames | oases / find | pounces / round | dive px (min) | apex px (min) | pose off screen / over bubble frames |');
out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
let bad = 0;
for (const model of MODELS) for (const age of AGES) {
  const R = [];
  for (let i = 0; i < N; i++) R.push(runOne({ model, age, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', seed: 1000 + i * 31 + age * 7 }));
  const all = k => [].concat(...R.map(r => r[k])), sum = k => R.reduce((s, r) => s + r[k], 0);
  const digs = all('digs'), by = h => digs.filter(d => d.how === h).map(d => d.s);
  const alone = by('tap'), along = by('along'), rub = by('rub'), nD = Math.max(1, digs.length);
  const done = R.filter(r => r.done).length, nan = R.filter(r => r.nan).length, stuck = sum('stuck');
  if (done < R.length || nan || stuck) bad++;
  const ses = R.filter(r => r.done).map(r => r.t / 60), ch = all('chapters'), rd = all('rounds'), jets = all('jets');
  out.push(`| ${model} | ${age} | ${f(done / R.length * 100)} | ${nan} | ${f(M(ses))} (${f(P(ses, 0.9))}) | ${f(M(ch))} [${f(P(ch, 0.1))}–${f(P(ch, 0.9))}] | ${f(M(rd))} (${f(P(rd, 0.9))}, ${f(Math.max(0, ...rd))}) | ${stuck} | ` +
    `${alone.length ? (M(alone).toFixed(2) + ' (' + P(alone, 0.9).toFixed(2) + ')') : '—'} | ${along.length ? M(along).toFixed(2) : '—'} | ${rub.length ? M(rub).toFixed(2) : '—'} | ` +
    `${f(rub.length / nD * 100)} / ${f(along.length / nD * 100)} / ${f(alone.length / nD * 100)} | ${sum('offDune')} | ${Math.max(...R.map(r => r.maxSand))} | ` +
    `${(sum('fountains') / Math.max(1, sum('found'))).toFixed(2)} | ${f(M(jets))} (${f(jets.length ? Math.min(...jets) : 0)}) | ${f(sum('clamped') / Math.max(1, jets.length) * 100)} | ${sum('inCarpet')} | ` +
    `${(sum('oases') / Math.max(1, sum('found'))).toFixed(2)} | ${(sum('pounces') / Math.max(1, sum('roundsDone'))).toFixed(2)} | ${f(M(all('pD')))} (${f(Math.min(...all('pD')))}) | ${f(M(all('pA')))} (${f(Math.min(...all('pA')))}) | ${sum('offScreen')} / ${sum('overBubble')} |`);
  process.stderr.write('.');
}
process.stderr.write('\n');
const md = out.join('\n') + '\n';
console.log(md);
const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
fs.writeFileSync(path.join(dir, 'oasis_' + TAG + '.md'), md);
process.exit(bad ? 1 : 0);
