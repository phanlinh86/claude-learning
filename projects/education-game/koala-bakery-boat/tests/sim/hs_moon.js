#!/usr/bin/env node
// Bubu's Teacup Boat — HIGH-SPEED playtest of the motion feel (flag spring, bounce, float) + pacing (was the Moon Rover's low-gravity sim) (report-only; never edits game/js).
//   node tests/sim/hs_moon.js [--n 40] [--ages 3,4,5,6,7] [--models typical,slow3,early,tapper,spammer,botT] [--skills 0.5,0.8,1]
//                             [--config '{…}'] [--jobs 2] [--tag x]
// Grid: model × skill (the child's chance to pick the right dome; tapper / spammer: Talk answers only) × age.
// Extra model on top of tests/sim/lib.js:
//   early — "drops / lifts early": typical, but 85 % of drags are lifted after only 10–55 % of the way (then re-grabs).
//   botT  — the toddler-paced KB.Bot at the given skill.
// Measured per sub-step (P._stepCart is wrapped in THIS process only, for measuring): the antenna (|antennaRot| percentiles while
// driving, time pinned at the ±antennaMax clamp, clamp entries per driving minute, tip reversals / s), the float (max bounce, time the
// on-screen cap is engaged, rover art box above the safe top), and per round the time spent in each phase (build / load / thinking +
// driving / right-dome ceremony / wrong / reverse / return / party / wipe), orders whose ask → right took > 40 s ("stuck"), hints,
// assists, stars, NaN / off-road / off-screen.
// Output: tests/sim/out/moon_<tag>.md / .json
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');
const KB = L.KB;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), config = JSON.parse(get('config', '{}'));
const MODELS = get('models', 'typical,slow3,early,tapper,spammer,botT').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const SKILLS = get('skills', '0.5,0.8,1').split(',').map(Number);
const TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);
const STUCK = 40;

/* ---------------------------------------------------------------- per-sub-step probe (measurement only) */
let PROBE = null;
const P = KB.World.prototype, _stepCart = P._stepCart;
P._stepCart = function (h) {
  const r = _stepCart.call(this, h);
  const q = PROBE; if (!q || this !== q.w) return r;
  const c = this.cart, cfg = this.cfg, Lw = this.layout;
  if (c.alpha > 0 && this.state === 'round') {
    const drv = c.spd > 40;
    const a = Math.abs(c.antennaRot), pin = a >= cfg.antennaMax - 1e-3;
    if (drv) { q.drvT += h; q.antH[Math.min(61, Math.floor(a * 100))] += h; if (pin) q.pinT += h; }
    q.antT += h; if (pin) q.pinAll += h;
    if (pin && !q.wasPin) q.pinHits++;
    q.wasPin = pin;
    const sg = Math.sign(c.antennaV);
    if (sg && q.lastSg && sg !== q.lastSg && a > 0.05) q.revs++;
    if (sg) q.lastSg = sg;
    if (c.bounce > q.maxB) q.maxB = c.bounce;
    if (c.bounce > 0.5) q.floatT += h;
    const bMax = Math.max(0, c.y - c.hop - this.cartExt().up - Lw.ins.top - cfg.cartEdge);
    if (c.bounce > 0.5 && c.bounce >= bMax - 1e-6) q.capT += h;
    const top = c.y - c.bounce - c.hop - this.cartExt().up * (1 + Math.max(0, -c.squash));
    if (top < Lw.ins.top - 2) q.offTop++;
    if (top < q.minTopGap + Lw.ins.top) q.minTopGap = top - Lw.ins.top;
  }
  return r;
};

/* ---------------------------------------------------------------- --patch forkfix (a proposed world.js change, simulated in-process)
 * At a fork the drag hysteresis (grabHyst 48) keeps the finger on the current edge even when the finger is already on a child branch
 * whose park spot is < 48 px past the fork (portrait loose maps, parkK 0.55): the rover never enters the branch. Patch: once the
 * current edge's projection is clamped to one of its END nodes (the finger is past the fork), the nearest edge wins (no hysteresis):
 * hysteresis only while the finger projects onto the interior of the current branch. */
const PATCHES = (get('patch', '') || '').split(',');
if (PATCHES.includes('forkfix')) {
  const pm = P.pointerMove;
  P.pointerMove = function (x, y) {
    pm.call(this, x, y);
    const g = this._g, cur = this._dragEdge;
    if (!g || g.kind !== 'cart' || this.cart.state !== 'drag' || !this.roads || !cur) return;
    const best = KB.Roads.project(this.roads, x, y), onCur = KB.Roads.project({ edges: [cur] }, x, y);
    if (best && onCur && best.e !== cur && (onCur.s >= cur.len - 1 || onCur.s <= 1) && best.d < onCur.d && best.d <= this.layout.roadW / 2 + this.cfg.projectR) {
      this._dragEdge = best.e;
      this.cart.tgt = { edge: best.e.id, s: this._clampS(best.e, best.s), house: null };
    }
  };
}

/* ---------------------------------------------------------------- models */
class Early extends L.Kid {
  act() {
    super.act();
    if (this.pending && this.pending.kind === 'drag') this.pending.stop = this.r.chance(0.85) ? this.r.float(0.1, 0.55) : 2;
  }
}
function makeModel(name, w, age, skill, seed) {
  if (name === 'botT') return L.makeModel('botT' + skill, w, age, seed);
  if (name === 'early') return new Early(w, Object.assign(L.typicalProfile(age), { skill, talkRight: Math.min(0.95, skill) }), seed);
  if (name === 'slow3') { const k = L.makeModel('slow3', w, age, seed); k.p = Object.assign({}, k.p, { skill: skill * 0.75, talkRight: skill * 0.75 }); return k; }
  const k = L.makeModel(name, w, age, seed);
  k.p = Object.assign({}, k.p, { skill, talkRight: Math.min(0.95, skill) });
  return k;
}

function hq(H, p) { const T = H.reduce((a, b) => a + b, 0); let c = 0; for (let i = 0; i < H.length; i++) { c += H[i]; if (c >= p * T) return (i + 0.5) / 100; } return 0; }
function finiteWorld(w) {
  const c = w.cart;
  if (![c.x, c.y, c.lean, c.bounce, c.faceS, c.wheelRot, c.squash, c.antennaRot, c.spd, w.stars].every(Number.isFinite)) return false;
  return w.sprinkles.every(p => Number.isFinite(p.x + p.y)) && w.puffs.every(p => Number.isFinite(p.x + p.y));
}

function runOne(o) {
  const w = L.mkWorld(o);
  const d = makeModel(o.model, w, o.age, o.skill, o.seed + 1);
  const q = PROBE = { w, drvT: 0, antH: new Array(62).fill(0), pinT: 0, pinAll: 0, antT: 0, pinHits: 0, wasPin: false, revs: 0, lastSg: 0, maxB: 0, floatT: 0, capT: 0, offTop: 0, minTopGap: 1e9 };
  const S = { model: o.model, skill: o.skill, age: o.age, vp: o.vp, seed: o.seed, lang: o.lang, done: false, nan: false, time: 0, rounds: [], chapters: [], offRoad: 0, offEv: 0, stuckState: false, wrongBy: 0 };
  w.newSession();
  const dt = 1 / 30, cap = 1800;
  let R = null, chap = null, t = 0, lastArr = '', sig = '', lastChange = 0;
  const NON_POS = ['session', 'talkAsk', 'talkResult', 'levelDone', 'sessionDone', 'talk'];
  while (w.state !== 'sessionDone' && t < cap) {
    d.step(dt); w.update(dt); t += dt;
    if (!finiteWorld(w)) { S.nan = true; break; }
    const c = w.cart, Lw = w.layout;
    if (w.roads && w.state === 'round' && c.alpha > 0) {
      const p = KB.Roads.project(w.roads, c.x, c.y);
      if (!p || p.d > 2) S.offRoad++;
      const E = w.cartExt();
      if (c.x - E.half < Lw.ins.left - 2 || c.x + E.half > Lw.W - Lw.ins.right + 2 || c.y > Lw.H) S.offRoad++;
    }
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.order + ':' + c.state;
    if (s2 !== sig) { sig = s2; lastChange = t; } else if (t - lastChange > 200) { S.stuckState = s2; break; }
    if (R && (w.state === 'round' || w.state === 'roundDone')) {
      let k = w.phase || w.state;
      if (k === 'arrive') k = lastArr === 'wrong' ? 'wrongBump' : 'rightSeq';
      else if (k === 'play') k = c.state === 'reverse' ? 'reverse' : w.interactive ? 'interactive' : 'autoDrive';
      R.ph[k] = (R.ph[k] || 0) + dt;
    }
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      if (!NON_POS.includes(e.type) && (e.x === undefined || e.x < 0 || e.y < 0 || e.x > Lw.W || e.y > Lw.H)) S.offEv++;
      switch (e.type) {
        case 'level': chap = { t0: w.time, rounds: 0 }; break;
        case 'round':
          if (R && !R.closed) { R.dur = w.time - R.t0; S.rounds.push(R); if (chap) chap.rounds++; }
          R = { minStop: w.roads ? Math.min(...w.roads.edges.filter(x => x.stopS !== undefined).map(x => x.stopS)) : 999, t0: w.time, n: e.n, d: e.d, short: e.short, ph: {}, wrong: 0, hint: 0, assist: 0, stuckOrders: 0, maxOrder: 0, askT: -1, stars: 0 }; break;
        case 'ask': if (R && R.askT < 0) R.askT = w.time; break;
        case 'right': lastArr = 'right'; if (R && R.askT >= 0) { const g = w.time - R.askT; R.maxOrder = Math.max(R.maxOrder, g); if (g > STUCK) R.stuckOrders++; R.askT = -1; } break;
        case 'wrong': lastArr = 'wrong'; if (R) R.wrong++; break;
        case 'hint': if (R && !e.demo) R.hint++; break;
        case 'assist': if (R) R.assist++; break;
        case 'roundDone': if (R) R.stars = e.stars; break;
        case 'talk': if (R && !R.closed) { R.dur = w.time - R.t0; S.rounds.push(R); R.closed = true; if (chap) chap.rounds++; } break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); } chap = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
    if (R && R.askT >= 0 && w.time - R.askT > STUCK && !R._flag) { R._flag = true; }
  }
  if (R && !R.closed && S.done === false) { R.dur = w.time - R.t0; R.unfinished = true; S.rounds.push(R); }
  S.time = w.time;
  S.ant = { drvT: q.drvT, pinT: q.pinT, pinHits: q.pinHits, revs: q.revs, antT: q.antT,
    p50: hq(q.antH, 0.5), p95: hq(q.antH, 0.95), p99: hq(q.antH, 0.99) };
  S.bnc = { maxB: q.maxB, floatT: q.floatT, capT: q.capT, offTop: q.offTop, minTopGap: q.minTopGap };
  PROBE = null;
  return S;
}

function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.skill + '|' + s.age] = by[s.model + '|' + s.skill + '|' + s.age] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, skill, age] = k.split('|');
    const rounds = ss.flatMap(s => s.rounds), chaps = ss.flatMap(s => s.chapters), done = ss.filter(s => s.done), nR = Math.max(1, rounds.length);
    const ph = {}; for (const r of rounds) for (const [a, b] of Object.entries(r.ph)) ph[a] = (ph[a] || 0) + b;
    for (const a of Object.keys(ph)) ph[a] /= nR;
    const sum = (f) => ss.reduce((a, s) => a + f(s), 0);
    const drv = sum(s => s.ant.drvT);
    rows.push({ model, skill: +skill, age: +age, n: ss.length, done: done.length / ss.length * 100,
      sess: L.mean(done.map(s => s.time)) / 60, sessP90: L.pct(done.map(s => s.time), 0.9) / 60, sessMax: Math.max(0, ...done.map(s => s.time)) / 60,
      chap: L.mean(chaps.map(c => c.dur)), chapP10: L.pct(chaps.map(c => c.dur), 0.1), chapP90: L.pct(chaps.map(c => c.dur), 0.9),
      round: L.mean(rounds.map(r => r.dur)), roundP90: L.pct(rounds.map(r => r.dur), 0.9), maxRound: Math.max(0, ...rounds.map(r => r.dur)),
      stuckR: rounds.filter(r => r.stuckOrders > 0).length / nR * 100, stuckN: rounds.filter(r => r.stuckOrders > 0).length, maxOrder: Math.max(0, ...rounds.map(r => r.maxOrder)),
      hintR: rounds.filter(r => r.hint > 0).length / nR * 100, hintPer: L.mean(rounds.map(r => r.hint)), assistR: rounds.filter(r => r.assist > 0).length / nR * 100,
      wrong: L.mean(rounds.map(r => r.wrong)), shortBr: rounds.filter(r => r.minStop < 48).length / nR * 100, shortBrStuck: rounds.filter(r => r.minStop < 48 && r.stuckOrders).length,
      st3: rounds.filter(r => r.stars === 3).length / nR * 100, st2: rounds.filter(r => r.stars === 2).length / nR * 100, st1: rounds.filter(r => r.stars === 1).length / nR * 100,
      ph, cere: ['build', 'load', 'rightSeq', 'return', 'party', 'wipe'].reduce((a, k2) => a + (ph[k2] || 0), 0),
      nan: ss.filter(s => s.nan).length, stuckState: ss.filter(s => s.stuckState).length, off: sum(s => s.offRoad), offEv: sum(s => s.offEv),
      pinPct: drv ? sum(s => s.ant.pinT) / drv * 100 : 0, pinPerMin: drv ? sum(s => s.ant.pinHits) / (drv / 60) : 0, revPerS: drv ? sum(s => s.ant.revs) / sum(s => s.ant.antT) : 0,
      antP50: L.mean(ss.map(s => s.ant.p50)), antP95: L.mean(ss.map(s => s.ant.p95)), antP99: Math.max(...ss.map(s => s.ant.p99)),
      maxB: Math.max(...ss.map(s => s.bnc.maxB)), floatPct: drv ? sum(s => s.bnc.floatT) / sum(s => s.ant.antT) * 100 : 0,
      capPct: sum(s => s.bnc.capT) / Math.max(1e-9, sum(s => s.bnc.floatT)) * 100, offTop: sum(s => s.bnc.offTop), minTopGap: Math.min(...ss.map(s => s.bnc.minTopGap)) });
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.skill - b.skill || a.age - b.age);
  return rows;
}
function table(rows) {
  const f = L.f1, o = [];
  o.push('| model | skill | age | n | done % | session min (p90, max) | chapter s [p10–p90] | round s (p90, max) | stuck rounds % (n, max ask→right s) | short-branch rounds % (stuck n) | hint rounds % (per round) | assist % | wrong / round | stars 3/2/1 % | NaN / stuck state / off-road / off-ev |');
  o.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.skill} | ${r.age} | ${r.n} | ${f(r.done)} | ${f(r.sess)} (${f(r.sessP90)}, ${f(r.sessMax)}) | ${f(r.chap)} [${f(r.chapP10)}–${f(r.chapP90)}] | ${f(r.round)} (${f(r.roundP90)}, ${f(r.maxRound)}) | ${f(r.stuckR)} (${r.stuckN}, ${f(r.maxOrder)}) | ${f(r.shortBr || 0)} (${r.shortBrStuck || 0}) | ${f(r.hintR)} (${r.hintPer.toFixed(2)}) | ${f(r.assistR)} | ${r.wrong.toFixed(2)} | ${f(r.st3)}/${f(r.st2)}/${f(r.st1)} | ${r.nan} / ${r.stuckState} / ${r.off} / ${r.offEv} |`);
  o.push('', '| model | skill | age | phase s per round: build / load / interactive / autoDrive / rightSeq / wrongBump / reverse / return / party / wipe | ceremony s (share of round) | antenna |rot| p50 / p95 / max p99 | pinned at ±max % of driving | pin entries / drive-min | tip reversals / s | max bounce px | floating % of on-screen time | cap engaged % of float | rover above safe top (frames) | min top gap px |');
  o.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  const K = ['build', 'load', 'interactive', 'autoDrive', 'rightSeq', 'wrongBump', 'reverse', 'return', 'party', 'wipe'];
  for (const r of rows) o.push(`| ${r.model} | ${r.skill} | ${r.age} | ${K.map(k => (r.ph[k] || 0).toFixed(1)).join(' / ')} | ${f(r.cere)} (${f(r.cere / Math.max(1e-9, r.round) * 100)} %) | ${r.antP50.toFixed(2)} / ${r.antP95.toFixed(2)} / ${r.antP99.toFixed(2)} | ${f(r.pinPct)} | ${f(r.pinPerMin)} | ${r.revPerS.toFixed(2)} | ${f(r.maxB)} | ${f(r.floatPct)} | ${f(r.capPct)} | ${r.offTop} | ${f(r.minTopGap)} |`);
  return o.join('\n');
}

if (require.main !== module) {
  module.exports = { runOne, makeModel };
} else if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); res.push({ failed: String(e), model: j.model }); } }
    process.send(res, () => process.exit(0));
  });
} else if (get('merge')) {
  const list = get('merge').split(',').flatMap(t => JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'moon_' + t + '.raw.json'), 'utf8')));
  const md = table(summarize(list.filter(s => !s.failed)));
  const head = `# hs_moon ${TAG} (merged ${get('merge')}) — ${list.length} sessions\n\n`;
  console.log(head + md);
  fs.writeFileSync(path.join(__dirname, 'out', 'moon_' + TAG + '.md'), head + md + '\n');
} else {
  const jobs = [];
  for (const model of MODELS) for (const skill of SKILLS) for (const age of AGES) {
    const n = /^(tapper|spammer)$/.test(model) ? Math.max(4, Math.round(N / 2)) : N;
    for (let i = 0; i < n; i++) jobs.push({ model, skill, age, seed: +get('seed0', 5000) + i * 41 + age * 7 + Math.round(skill * 100), vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
  }
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, process.argv.slice(2).concat(['--worker'])); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).catch(e => { console.error(e); process.exit(1); }).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed), rows = summarize(list.filter(s => !s.failed)), md = table(rows);
    const head = `# hs_moon ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    console.log(head + md);
    const dir = path.join(__dirname, 'out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'moon_' + TAG + '.md'), head + md + '\n');
    fs.writeFileSync(path.join(dir, 'moon_' + TAG + '.json'), JSON.stringify({ config, rows }, null, 1));
    fs.writeFileSync(path.join(dir, 'moon_' + TAG + '.raw.json'), JSON.stringify(list));
  });
}
