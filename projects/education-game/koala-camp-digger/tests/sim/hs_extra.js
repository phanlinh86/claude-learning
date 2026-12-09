#!/usr/bin/env node
// Lala's Little Digger — extra high-speed playtest (report-only; never edits game/js). Child models on top of lib.js:
//   typical, spammer, diggerTapper (typical, but ≈ 35 % of its taps — and 1 tap/s while the digger works — land on the toy
//   digger itself), rotator (typical; in ≈ 40 % of digs the device is rotated mid-dig: portrait ↔ landscape of the same device),
//   slow3.
// Per model × age: session / chapter / round s, stuck rounds, NaN, unfinished; the round split into
//   CHILD (ask → first dig tap), DIG (tap → reveal), SHOW-STEP (reveal → next ask / cheer: judge + lift + float + askGap),
//   PARTY (cheer), CLEAR + ENTER (clear → ask); the party share of the session; honk taps / min; digger taps that hit a mound;
//   after a rotation: digger box off the safe screen frames, mounds outside the safe screen, the dig finishes (reveal) or not.
//   node tests/sim/hs_extra.js [--n 60] [--ages 3,4,5] [--models …] [--config '{…}'] [--tag x]
'use strict';
const fs = require('fs'), path = require('path');
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 60), config = JSON.parse(get('config', '{}')), TAG = get('tag', 'x');
const MODELS = get('models', 'typical,slow3,spammer,diggerTapper,rotator').split(','), AGES = get('ages', '3,4,5').split(',').map(Number);
const DT = 1 / 30;
const ROT = { iphoneP: 'iphoneL', iphoneL: 'iphoneP', ipadL: 'ipadP', ipadP: 'ipadL', ipadAir: 'ipadP' };
const VPS = Object.keys(L.VIEWPORTS);
const inScreen = (b, Ly) => b.x >= Ly.ins.left - 0.5 && b.x + b.w <= Ly.W - Ly.ins.right + 0.5 && b.y >= Ly.ins.top - 0.5 && b.y + b.h <= Ly.H - Ly.ins.bottom + 0.5;

function runOne(o) {
  let vpName = o.vp;
  const w = L.mkWorld({ vp: vpName, age: o.age, lang: o.lang, seed: o.seed, config });
  const base = o.model === 'diggerTapper' || o.model === 'rotator' ? 'typical' : o.model;
  const kid = L.makeModel(base, w, o.age, o.seed * 7 + 1), r = new L.KD.RNG(o.seed * 13 + 5);
  w.newSession();
  const S = { t: 0, done: false, nan: false, rounds: [], chapters: [], child: [], dig: [], show: [], party: [], clr: [], stepWait: [],
    honkTaps: 0, dTaps: 0, dTapMound: 0, rot: 0, rotOff: 0, rotMoundOff: 0, rotDigOk: 0, rotDigs: 0, rotCrash: 0, frozen: 0, frames: 0, partyT: 0 };
  let rT = 0, cT = 0, askT = -1, firstTap = false, digT = -1, revT = -1, cheerT = -1, clearT = -1, rotPending = null, rotWatch = 0, ftap = null;
  while (w.state !== 'sessionDone' && S.t < 1500) {
    // extra fingers of the special models (only when the lib kid's finger is free)
    if (o.model === 'diggerTapper' && w.state === 'round' && !kid.f.busy && r.chance(w.dig ? 1 * DT : 0.5 * DT)) {
      const b = w._diggerBodyBox(), x = b.x + b.w * r.float(0.25, 0.75), y = b.y + b.h * r.float(0.3, 0.8);
      const res = w.tap(x, y); S.dTaps++;
      if (res === 'digger') S.honkTaps++; else if (res === 'dig' || res === 'busy' || res === 'already') S.dTapMound++;
    }
    if (o.model === 'rotator' && ((w.dig && w.dig.phase !== 'rise') || w.flying.length) && rotPending == null && r.chance(0.4 * DT / 1.2)) rotPending = w.dig ? w.dig.id : -1;
    if (rotPending != null) {
      vpName = ROT[vpName]; const v = L.VIEWPORTS[vpName]; kid.f.cancel(); try { w.setViewport(v.W, v.H, v.ins); } catch (err) { S.rotCrash++; }
      S.rot++; if (rotPending !== -1 && ftap !== rotPending) { S.rotDigs++; ftap = rotPending; } rotWatch = 4; rotPending = null;
      for (const m of w.mounds) { const ok = m.x > w.layout.ins.left && m.x < w.layout.W - w.layout.ins.right && m.y < w.layout.H - w.layout.ins.bottom && m.y > w.layout.ins.top; if (!ok) S.rotMoundOff++; }
    }
    kid.step(DT); try { w.update(DT); } catch (err) { S.frozen++; break; } S.t += DT; S.frames++;
    if (rotWatch > 0) { rotWatch -= DT; if (!inScreen(w.diggerBox(), w.layout)) S.rotOff++; }
    for (const e of w.drainEvents()) {
      if (kid.onEvent) kid.onEvent(e);
      switch (e.type) {
        case 'level': cT = S.t; break;
        case 'levelDone': S.chapters.push(S.t - cT); break;
        case 'round': rT = S.t; if (clearT >= 0) { /* clear → round */ } break;
        case 'ask': if (clearT >= 0) { S.clr.push(S.t - clearT); clearT = -1; } if (revT >= 0) { S.stepWait.push(S.t - revT); revT = -1; } askT = S.t; firstTap = false; break;
        case 'dig': if (!e.again) { if (!firstTap && askT >= 0) { S.child.push(S.t - askT); firstTap = true; } digT = S.t; } break;
        case 'reveal': if (digT >= 0) { S.dig.push(S.t - digT); digT = -1; } revT = S.t; if (ftap === e.id) { S.rotDigOk++; ftap = null; } break;
        case 'roundDone': S.rounds.push(S.t - rT); if (revT >= 0) { S.show.push(S.t - revT); revT = -1; } cheerT = S.t; break;
        case 'clear': if (cheerT >= 0) { S.party.push(S.t - cheerT); S.partyT += S.t - cheerT; cheerT = -1; } clearT = S.t; break;
        case 'talk': clearT = -1; break;
      }
    }
    if (revT >= 0 && S.t - revT > 0 && w.state === 'round' && w.phase === 'dig' && !w._stepDone && w.interactive) { S.show.push(S.t - revT); revT = -1; }
    const d = w.digger;
    if (!['x', 'y', 'reachX', 'reachY', 'tilt', 'bounce'].every(k => Number.isFinite(d[k]))) { S.nan = true; break; }
  }
  S.done = w.state === 'sessionDone'; S.stuck = S.rounds.filter(x => x > 120).length;
  return S;
}

const M = L.mean, P = L.pct, f = L.f1, out = [];
out.push(`# hs_extra ${TAG} — ${N} sessions per model × age, config ${JSON.stringify(config)}\n`);
out.push('| model | age | done % | NaN | stuck | session min (p90) | chapter s [p10–p90] | round s | child: ask → 1st dig s | dig: tap → reveal s | after reveal → next answerable s | party (cheer) s | clear+enter → ask s | party share of session % | honk taps / min | digger taps hitting a mound % | rotations | digger off screen ≤ 4 s after rot (frames) | mounds off screen after rot | rotated digs finished % | setViewport threw | sessions frozen (update throws) |');
out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
let bad = 0;
for (const model of MODELS) for (const age of AGES) {
  const R = [];
  for (let i = 0; i < N; i++) R.push(runOne({ model, age, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', seed: 5000 + i * 37 + age * 11 }));
  const all = k => [].concat(...R.map(x => x[k])), sum = k => R.reduce((s, x) => s + x[k], 0);
  const ses = R.filter(x => x.done).map(x => x.t / 60), ch = all('chapters');
  const done = R.filter(x => x.done).length, nan = R.filter(x => x.nan).length, stuck = sum('stuck');
  if (done < N || nan || stuck || sum('rotOff') || sum('rotCrash')) bad++;
  const tMin = R.reduce((s, x) => s + x.t, 0) / 60;
  out.push(`| ${model} | ${age} | ${f(done / N * 100)} | ${nan} | ${stuck} | ${f(M(ses))} (${f(P(ses, 0.9))}) | ${f(M(ch))} [${f(P(ch, 0.1))}–${f(P(ch, 0.9))}] | ${f(M(all('rounds')))} | ${M(all('child')).toFixed(2)} | ${M(all('dig')).toFixed(2)} (p90 ${P(all('dig'), 0.9).toFixed(2)}) | ` +
    `${M(all('stepWait').concat(all('show'))).toFixed(2)} | ${M(all('party')).toFixed(2)} (max ${Math.max(0, ...all('party')).toFixed(2)}) | ${M(all('clr')).toFixed(2)} | ${f(sum('partyT') / R.reduce((s, x) => s + x.t, 0) * 100)} | ` +
    `${(sum('honkTaps') / tMin).toFixed(1)} | ${f(sum('dTapMound') / Math.max(1, sum('dTaps')) * 100)} | ${sum('rot')} | ${sum('rotOff')} | ${sum('rotMoundOff')} | ${sum('rotDigs') ? f(sum('rotDigOk') / sum('rotDigs') * 100) : '—'} | ${sum('rotCrash')} | ${sum('frozen')} |`);
  process.stderr.write('.');
}
process.stderr.write('\n');
const md = out.join('\n') + '\n';
console.log(md);
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'extra_' + TAG + '.md'), md);
process.exit(bad ? 1 : 0);
