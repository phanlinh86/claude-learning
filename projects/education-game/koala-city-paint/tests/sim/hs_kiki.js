#!/usr/bin/env node
// Kiki Paints the City — extra high-speed playtest (report-only; never edits game/js). 2026-11-29 playtest round.
//   node tests/sim/hs_kiki.js [--n 200] [--ages 3,4,5] [--models typical,partAim,edgeMix,edgeOnly,tapper,slow3,spammer]
//                             [--config '{…}'] [--content '{…}'] [--jobs 2] [--tag x]
// Models (besides lib.js ones):
//   partAim  — a typical child who taps the RIGHT part anywhere inside it (a uniform point of the part's visible hit shape),
//              not at the paint dot / safe point (typical aims at the dot ± jitter)
//   edgeMix  — typical, but 30 % of taps land on the board's wooden edge, the empty board, or an undotted / non-target part
//   edgeOnly — only ever taps the board edge / empty board / undotted parts (never a target): relies on hints + assist
// Metrics: durations (chapter in-band 60–100 s), help (hint / assist per round), stars, choices left at each colour / animal
// ask (how often the last step is a forced or 50/50 pick), part-aim misfires, NaN / exceptions.
// --content (SIM-ONLY, wraps KC.Content.makeRound): {"colorMaxSteps": {"4": 2}} cap colour-round steps per age (keeps one
//   extra dot as a distractor on the last step); {"colorDotsMin": {"3": 3}} not applied (needs 3 parts) — documented only.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');
const KC = L.KC;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 200), config = JSON.parse(get('config', '{}')), CONTENT = JSON.parse(get('content', '{}'));
const MODELS = get('models', 'typical,partAim,edgeMix,edgeOnly,tapper,slow3,spammer').split(','), AGES = get('ages', '3,4,5').split(',').map(Number);
const TAG = get('tag', 'kiki'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);

if (CONTENT.colorMaxSteps) {
  const mk = KC.Content.makeRound.bind(KC.Content);
  KC.Content.makeRound = function (topic, opt) {
    const r = mk(topic, opt), cap = CONTENT.colorMaxSteps[opt.age];
    if (topic === 'colors' && cap && r.steps.length > cap) r.steps = r.steps.slice(0, cap);
    return r;
  };
}
if (CONTENT.animalMaxSteps) {
  const mk = KC.Content.makeRound.bind(KC.Content);
  KC.Content.makeRound = function (topic, opt) {
    const r = mk(topic, opt), cap = CONTENT.animalMaxSteps[opt.age];
    if (topic === 'animals' && cap && r.steps.length > cap) r.steps = r.steps.slice(0, cap);
    return r;
  };
}

// {"colorSpare": true}: every colour ask keeps ≥ 2 unpainted dots (one spare dot = a real choice on the last step): when the
// steps use every dot, add a dot to an undotted part with a clash-free extra colour; if none fits, drop the last step.
if (CONTENT.colorSpare) {
  const mk = KC.Content.makeRound.bind(KC.Content), CL = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange']];
  const ok = cs => !CL.some(([a, b]) => cs.includes(a) && cs.includes(b));
  KC.Content.makeRound = function (topic, opt) {
    const r = mk(topic, opt);
    if (topic !== 'colors' || !r.dots) return r;
    const used = Object.values(r.dots);
    if (r.steps.length < used.length) return r;
    const free = r.pic.parts.filter(p => p.role === 'part' && !r.dots[p.id]);
    const pool = (opt.age >= 5 ? ['red', 'blue', 'yellow', 'green', 'orange', 'purple', 'pink'] : ['red', 'blue', 'yellow', 'green', 'orange', 'purple'])
      .filter(c => !used.includes(c) && (opt.age >= 5 || ok(used.concat([c]))));
    if (free.length && pool.length) { r.dots[opt.rng.pick(free).id] = opt.rng.pick(pool); return r; }
    if (r.steps.length > 1) r.steps = r.steps.slice(0, r.steps.length - 1);
    return r;
  };
}

// {"animalSpare": true}: ages ≤ 4 the scene gets one more animal than now (3 at age 3, 4 at age 4) and the steps stay ≤ the
// animals − 1, so the last animal asked is still a choice of ≥ 2 (built as age + 1, then the step count / colours of the real age).
if (CONTENT.animalSpare) {
  const mk = KC.Content.makeRound.bind(KC.Content), SAFE3 = [['red', 'blue', 'yellow'], ['red', 'yellow', 'purple'], ['blue', 'yellow', 'green'], ['red', 'blue', 'orange'], ['red', 'yellow', 'blue']];
  KC.Content.makeRound = function (topic, opt) {
    if (topic !== 'animals' || opt.age > 4) return mk(topic, opt);
    const r = mk(topic, Object.assign({}, opt, { age: opt.age + 1 }));
    r.age = opt.age;
    const nA = r.pic.parts.filter(p => p.role === 'animal').length, maxS = opt.age <= 3 ? 2 : 3;
    let k = Math.min(r.steps.length, nA - 1, maxS);
    if (opt.roundIndex === 0) k = 1;
    r.steps = r.steps.slice(0, Math.max(1, k));
    const cols = opt.rng.shuffle(opt.rng.pick(SAFE3).slice());
    r.steps.forEach((s, i) => { s.color = cols[i % 3]; s.params = Object.assign({}, s.params, { color: s.color }); });
    return r;
  };
}

// --------------------------------------------------------------- geometry helpers
const gridCache = new WeakMap();
/** Picture-px grid points (step 5) inside part `p`'s own hit shape (pad 0), split into visible (the world's hit gives p) / hidden. */
function partGrid(pic, p) {
  let m = gridCache.get(pic); if (!m) { m = {}; gridCache.set(pic, m); }
  if (m[p.id]) return m[p.id];
  const solo = { parts: [p] }, vis = [], hid = [];
  for (let y = 2; y < 400; y += 5) for (let x = 2; x < 600; x += 5) if (KC.Pictures.hit(solo, x, y, 0) === p.id) (KC.Pictures.hit(pic, x, y, 0) === p.id ? vis : hid).push([x, y]);
  return (m[p.id] = { vis, hid });
}
function emptyGrid(pic) {
  let m = gridCache.get(pic); if (!m) { m = {}; gridCache.set(pic, m); }
  if (m.__empty) return m.__empty;
  const e = [];
  for (let y = 4; y < 400; y += 8) for (let x = 4; x < 600; x += 8) if (!KC.Pictures.hit(pic, x, y, KC.CONFIG.hitPad)) e.push([x, y]);
  return (m.__empty = e);
}

/** Typical child who taps the right part at a random visible point of it. */
class PartAim extends L.Kid {
  aim() {
    const w = this.w, a = w.answer(), self = this;
    if (!a || a.shell) return super.aim();
    const own = w.partTap;
    w.partTap = function (id) {
      const p = w.st[id];
      if (id === a.part && p && w.picture) {
        const g = partGrid(w.picture, w.picture.parts.find(q => q.id === id));
        if (g.vis.length) { const q = self.r.pick(g.vis); self.stats.partAim = (self.stats.partAim || 0) + 1; const s = w.picToScreen(q[0], q[1]); self._noJit = true; return s; }
      }
      return own.call(w, id);
    };
    try { const pt = super.aim(); return pt; } finally { delete w.partTap; this._noJit = false; }
  }
  jit(pt) { return this._noJit ? { x: pt.x, y: pt.y } : super.jit(pt); }
}
/** A board-edge / empty-board / undotted-part tap point, or null. */
function offPoint(w, r) {
  const C = w.layout.canvas, F = w.layout.frame, k = r.next();
  if (k < 0.34) {   // the wooden edge of the board (inside the frame ring)
    const side = r.int(0, 3), u = r.next(), d = r.float(2, F - 2);
    if (side === 0) return { x: C.x + u * C.w, y: C.y - d };
    if (side === 1) return { x: C.x + u * C.w, y: C.y + C.h + d };
    if (side === 2) return { x: C.x - d, y: C.y + u * C.h };
    return { x: C.x + C.w + d, y: C.y + u * C.h };
  }
  const s = w.stepInfo;
  if (k < 0.67 && w.picture) {
    const und = w.parts.filter(q => !q.painted && (s.mode === 'matchDot' ? !q.dot : s.targets.indexOf(q.id) < 0 && q.role !== s.role));
    if (und.length) return w.partTap(r.pick(und).id);
  }
  if (!w.picture) return null;
  const e = emptyGrid(w.picture);
  if (!e.length) return null;
  const q = r.pick(e); return w.picToScreen(q[0], q[1]);
}
class EdgeMix extends L.Kid {
  aim() {
    const w = this.w;
    if (!w.hintHand && this.r.chance(this.pOff)) { const p = offPoint(w, this.r); if (p) { this.stats.off = (this.stats.off || 0) + 1; return p; } }
    return super.aim();
  }
}
function makeModel(name, w, age, seed) {
  if (name === 'partAim') return new PartAim(w, L.typicalProfile(age), seed);
  if (name === 'edgeMix') { const k = new EdgeMix(w, L.typicalProfile(age), seed); k.pOff = 0.3; return k; }
  if (name === 'edgeOnly') { const k = new EdgeMix(w, Object.assign(L.typicalProfile(age), { pDistract: 0 }), seed); k.pOff = 1; return k; }
  return L.makeModel(name, w, age, seed);
}

// --------------------------------------------------------------- one session
function finite(w) {
  const P = w.pic, B = w.brush;
  return [P.x, P.y, P.rot, P.sx, P.sy, P.wig, B.x, B.y, B.angle].every(Number.isFinite) && w.parts.every(p => Number.isFinite(p.t) && Number.isFinite(p.wob));
}
function runOne(o) {
  const w = L.mkWorld(o), d = makeModel(o.model, w, o.age, o.seed + 1);
  const S = { model: o.model, age: o.age, done: false, nan: false, time: 0, rounds: [], chapters: [], asks: [], stuck: false, partMis: 0, partTaps: 0 };
  w.newSession();
  const dt = 1 / 30, cap = 1800;
  let R = null, chap = null, t = 0, sig = '', lastChange = 0, stepT = 0, stepLast = 0, stepGap = 0;
  while (w.state !== 'sessionDone' && t < cap) {
    d.step(dt); w.update(dt); t += dt;
    if (!finite(w)) { S.nan = true; break; }
    const s2 = w.state + ':' + w.phase + ':' + w.level + ':' + w.round + ':' + w.step + ':' + w.parts.filter(p => p.painted).length;
    if (s2 !== sig) { sig = s2; lastChange = t; } else if (t - lastChange > 200) { S.stuck = s2; break; }
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      switch (e.type) {
        case 'level': chap = { topic: e.topic, level: e.level, t0: w.time, rounds: 0 }; break;
        case 'round': R = { topic: w.topic, t0: w.time, steps: e.steps, wrong: 0, notThis: 0, hint: 0, hintIdle: 0, assist: 0, idle: 0, already: 0, maxGap: 0 }; break;
        case 'ask':
          if (!e.follow && R) {
            const s = w.stepInfo; let choices = 0;
            if (s && s.mode === 'matchDot') choices = w.parts.filter(p => p.dot && !p.painted).length;
            else if (s && s.mode === 'tapPart') choices = w.parts.filter(p => p.role === s.role && !p.painted).length;
            if (choices) S.asks.push({ topic: w.topic, mode: s.mode, choices, step: e.step, steps: e.steps });
            stepT = w.time; stepLast = w.time;
          }
          break;
        case 'paint': if (R) { R.maxGap = Math.max(R.maxGap, w.time - stepLast); stepLast = w.time; } break;
        case 'wrong': if (R) R.wrong++; break;
        case 'notThis': if (R) R.notThis++; break;
        case 'already': if (R) R.already++; break;
        case 'hint': if (R) { if (e.idle) R.hintIdle++; else R.hint++; } break;
        case 'assist': if (R) R.assist++; break;
        case 'idle': if (R) R.idle++; break;
        case 'roundDone': if (R) { R.dur = w.time - R.t0; R.stars = e.stars; S.rounds.push(R); if (chap) chap.rounds++; } R = null; break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); } chap = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
  }
  S.time = w.time;
  if (d.stats) S.kidStats = d.stats;
  return S;
}

// --------------------------------------------------------------- summary
const mean = L.mean, pct = L.pct, f1 = L.f1;
function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|'), rounds = ss.flatMap(s => s.rounds), chaps = ss.flatMap(s => s.chapters), asks = ss.flatMap(s => s.asks), nr = Math.max(1, rounds.length);
    const done = ss.filter(s => s.done), ct = top => chaps.filter(c => c.topic === top).map(c => c.dur);
    const ca = asks.filter(a => a.mode === 'matchDot'), aa = asks.filter(a => a.topic === 'animals');
    rows.push({ model, age: +age, n: ss.length, done: done.length / ss.length * 100, stuck: ss.filter(s => s.stuck).length, nan: ss.filter(s => s.nan).length,
      sess: mean(done.map(s => s.time)) / 60, sessP90: pct(done.map(s => s.time), 0.9) / 60, sessMax: Math.max(0, ...ss.map(s => s.time)) / 60,
      chap: mean(chaps.map(c => c.dur)), chapP10: pct(chaps.map(c => c.dur), 0.1), chapP90: pct(chaps.map(c => c.dur), 0.9),
      inBand: chaps.filter(c => c.dur >= 60 && c.dur <= 100).length / Math.max(1, chaps.length) * 100,
      colors: mean(ct('colors')), animals: mean(ct('animals')), cut: chaps.filter(c => c.rounds < 4).length / Math.max(1, chaps.length) * 100,
      round: mean(rounds.map(r => r.dur)), roundP90: pct(rounds.map(r => r.dur), 0.9), stuckR: rounds.filter(r => r.dur > 120).length, maxR: Math.max(0, ...rounds.map(r => r.dur)),
      gap30: rounds.filter(r => r.maxGap > 30).length / nr * 100,
      st3: rounds.filter(r => r.stars === 3).length / nr * 100, st2: rounds.filter(r => r.stars === 2).length / nr * 100, st1: rounds.filter(r => r.stars === 1).length / nr * 100,
      wrong: mean(rounds.map(r => r.wrong)), notThis: mean(rounds.map(r => r.notThis)),
      hint: mean(rounds.map(r => r.hint)), hintIdle: mean(rounds.map(r => r.hintIdle)), hintR: rounds.filter(r => r.hint + r.hintIdle > 0).length / nr * 100,
      assist: mean(rounds.map(r => r.assist)), assistR: rounds.filter(r => r.assist > 0).length / nr * 100, idle: mean(rounds.map(r => r.idle)),
      cChoices: mean(ca.map(a => a.choices)), cForced: ca.filter(a => a.choices === 1).length / Math.max(1, ca.length) * 100, cHalf: ca.filter(a => a.choices === 2).length / Math.max(1, ca.length) * 100,
      aChoices: mean(aa.map(a => a.choices)), aForced: aa.filter(a => a.choices === 1).length / Math.max(1, aa.length) * 100 });
  }
  rows.sort((a, b) => MODELS.indexOf(a.model) - MODELS.indexOf(b.model) || a.age - b.age);
  return rows;
}
function tables(rows) {
  const o = [];
  o.push('| model | age | n | done % | NaN/stuck | session min (p90, max) | chapter s [p10–p90] | in 60–100 % | cut % | colours / animals ch. s | round s (p90) | > 120 s (max) | rounds w/ > 30 s gap % |', '|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.n} | ${f1(r.done)} | ${r.nan}/${r.stuck} | ${f1(r.sess)} (${f1(r.sessP90)}, ${f1(r.sessMax)}) | ${f1(r.chap)} [${f1(r.chapP10)}–${f1(r.chapP90)}] | ${f1(r.inBand)} | ${f1(r.cut)} | ${f1(r.colors)} / ${f1(r.animals)} | ${f1(r.round)} (${f1(r.roundP90)}) | ${r.stuckR} (${f1(r.maxR)}) | ${f1(r.gap30)} |`);
  o.push('', '| model | age | stars 3/2/1 % | wrong / notThis per round | hints miss/idle per round (rounds %) | assist per round (rounds %) | idle nudges | colour ask: choices mean, forced 1 %, 50/50 % | animal ask: choices, forced % |', '|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${f1(r.st3)}/${f1(r.st2)}/${f1(r.st1)} | ${r.wrong.toFixed(2)} / ${r.notThis.toFixed(2)} | ${r.hint.toFixed(2)}/${r.hintIdle.toFixed(2)} (${f1(r.hintR)}) | ${r.assist.toFixed(2)} (${f1(r.assistR)}) | ${r.idle.toFixed(2)} | ${r.cChoices.toFixed(2)}, ${f1(r.cForced)}, ${f1(r.cHalf)} | ${r.aChoices.toFixed(2)}, ${f1(r.aForced)} |`);
  return o.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); res.push({ failed: String(e), model: j.model, age: j.age }); } }
    process.send(res, () => process.exit(0));
  });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < N; i++)
    jobs.push({ model, age, seed: 9000 + i * 43 + age * 13, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker', ...args]); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed), rows = summarize(list.filter(s => !s.failed));
    const md = `# hs_kiki ${TAG} — ${list.length} sessions (${failed.length} failed / exceptions), config ${JSON.stringify(config)} content ${JSON.stringify(CONTENT)} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n` + tables(rows);
    console.log(md);
    const dir = path.join(__dirname, 'out'); fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'kiki_' + TAG + '.md'), md + '\n');
  }).catch(e => { console.error(e); process.exit(1); });
}
