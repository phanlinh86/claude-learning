#!/usr/bin/env node
// Tibu's Lotus Pond Puzzle — the LEAVES + JUMP-ON enter playtest (report-only; never edits game/js). (File name kept from the toy
// chest; "chest" below = the mossy rock at the row's right end, `mouth` = its top centre; "pop-out" = the leaves rising + pieces jumping on.)
//   node tests/sim/hs_chest.js [--n 40] [--ages 3,4,5,6,7] [--models typical,landgrab,popspam,high,tapper,bot0.8] [--config '{…}'] [--jobs 2] [--tag x]
// Extra child models (on top of tests/sim/lib.js):
//   landgrab — an eager child: the moment a piece touches down on the rug (`pieceLand`) she presses it (0–0.15 s reaction, a real
//              press-move-release with a 40 px drag); after the first ask she grabs within 0.05–0.3 s (then plays like `typical`).
//   popspam  — taps EVERYTHING ≈ 8×/s: during the pop-out the flying pieces at their current centre (and the chest, the mouth,
//              Tibu), short drags too; while playing every piece in any state (standing, flying home, wrong-shaking, snapping).
// Per round it measures: round start → first ask, → first / last pieceLand, how long each landed piece stands before it can be
// grabbed (its pieceLand → the ask), the pointerDown results during the pop-out (anything but early / tibu / chick / bubble /
// null is a BUG: a flying piece must never be grabbed), held pieces or odd states during enter, at the ask: every piece standing
// (rest, pop 1, air 0) and none in / over the chest, flying pieces above the screen top / off the sides, NaN.
// Output: tests/sim/out/chest_<tag>.md + .json.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');
const LP = L.LP;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), config = JSON.parse(get('config', '{}'));
const MODELS = get('models', 'typical,landgrab,popspam,high,tapper,bot0.8').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);

class LandGrab extends L.Kid {
  constructor(w, prof, seed) { super(w, prof, seed); this.q = []; this.res = {}; this.firstGrab = []; this._askT = -1; }
  onEvent(e) {
    super.onEvent(e);
    if (e.type === 'pieceLand') this.q.push({ id: e.id, at: this.w.time + this.r.float(0, 0.15) });
    if (e.type === 'ask' && e.first) { this.t = this.rf([0.05, 0.3]); this._askT = this.w.time; }
  }
  step(dt) {
    const w = this.w;
    if (this.q.length && !this.f.busy && w.state === 'round') {
      const j = this.q[0];
      if (w.time >= j.at) {
        this.q.shift();
        const p = w.pieceById(j.id);
        if (p) {
          const x = p.x + this.r.float(-12, 12), y = p.y + this.r.float(-12, 12);
          const d = this.f.gesture(x, y, x + this.r.float(-40, 40), y - 40, 0.25, 0.05, { tremor: 2 });
          const k = d === null ? (this.f.g && this.f.g.down) || 'grab' : d;
          this.res[w.phase + ':' + k] = (this.res[w.phase + ':' + k] || 0) + 1;
          if (d === 'none' || d === 'early' || d === 'soft' || d === 'chick' || d === 'bubble') { /* nothing to lift */ }
          return;
        }
      }
    }
    if (this._askT >= 0 && w.held) { this.firstGrab.push(w.time - this._askT); this._askT = -1; }
    super.step(dt);
  }
}

class PopSpam extends L.Kid {
  constructor(w, prof, seed) { super(w, prof, seed); this.res = {}; }
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') return this.talk(dt);
    if (w.state !== 'round') { this.f.cancel(); return; }
    if (this.f.busy) { this.f.step(dt); return; }
    if (this.t < 0) this.t = r.float(0.1, 0.16);
    this.t -= dt; if (this.t > 0) return;
    this.t = r.float(0.1, 0.16);
    const live = w.pieces.filter(p => p.state !== 'gone' && p.state !== 'placed' && p.pop > 0);
    const fly = w.pieces.filter(p => p.state === 'drop' && p.pop > 0);
    let x, y, tag;
    const B = w.layout.board, ln = w.lines[r.int ? r.int(0, Math.max(0, w.lines.length - 1)) : 0] || w.lines[0];
    if (w.phase === 'enter' && fly.length && r.chance(0.75)) { const p = r.pick(fly); x = p.x + r.float(-15, 15); y = p.y + r.float(-15, 15); tag = 'fly'; }
    else if (w.phase === 'enter' && ln && r.chance(0.5)) { x = ln.mouth.x + r.float(-30, 30); y = ln.mouth.y + r.float(-10, 40); tag = 'chest'; }
    else if (live.length && r.chance(0.75)) { const p = r.pick(live); x = p.x + r.float(-15, 15); y = p.y + r.float(-15, 15); tag = p.state; }
    else { x = r.float(B.x, B.x + B.w); y = r.float(B.y, B.y + B.h); tag = 'board'; }
    const drag = r.chance(0.3);
    const d = this.f.gesture(x, y, x + (drag ? r.float(-150, 150) : r.float(-6, 6)), y + (drag ? r.float(-250, 20) : r.float(-6, 6)), drag ? r.float(0.2, 0.5) : r.float(0.04, 0.1), 0, { tremor: 3 });
    const k = w.phase + ':' + tag + ':' + (d === null ? this.f.g ? this.f.g.down : 'grab' : d);
    this.res[k] = (this.res[k] || 0) + 1;
    if (d !== null && d !== 'none') w.pointerUp(x, y);
    this.stats.taps++;
  }
}

function mkModel(name, w, age, seed) {
  if (name === 'landgrab') return new LandGrab(w, L.typicalProfile(age), seed);
  if (name === 'popspam') return new PopSpam(w, L.typicalProfile(age), seed);
  return L.makeModel(name, w, age, seed);
}

function runOne(o) {
  const w = L.mkWorld(o), d = mkModel(o.model, w, o.age, o.seed + 1);
  const S = { model: o.model, age: o.age, done: false, nan: false, rounds: [], enterTotal: 0, time: 0, chapters: [],
    earlyRes: {}, heldInEnter: 0, oddState: 0, notStanding: 0, inChest: 0, overChest: 0, offTop: 0, offSide: 0, flights: [], talks: 0, talkRight: 0, talkAuto: 0, stuck: 0 };
  // record every pointerDown result during the pop-out (enter) — whatever model makes it
  const pd = w.pointerDown.bind(w);
  w.pointerDown = (x, y) => { const ph = w.state === 'round' ? w.phase : w.state, r = pd(x, y); if (ph === 'enter') S.earlyRes[r] = (S.earlyRes[r] || 0) + 1; return r; };
  w.newSession();
  const dt = 1 / 30;
  let R = null, chap = null, lands = {}, t = 0;
  while (w.state !== 'sessionDone' && t < 1800) {
    d.step(dt); w.update(dt); t += dt;
    const Lw = w.layout;
    if (w.state === 'round' && w.phase === 'enter') {
      S.enterTotal += dt;
      if (w.held) S.heldInEnter++;
      for (const p of w.pieces) {
        if (p.state !== 'drop' && p.state !== 'rest') S.oddState++;
        if (!Number.isFinite(p.x) || !Number.isFinite(p.y) || !Number.isFinite(p.rot)) S.nan = true;
        if (p.state === 'drop' && p.pop > 0) {
          const hh = p.size / 2 * p.pop;
          if (p.y - hh < Lw.ins.top - 1) S.offTop++;
          if (p.x - hh < -2 || p.x + hh > Lw.W + 2) S.offSide++;
        }
      }
    }
    if (S.nan) break;
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      switch (e.type) {
        case 'level': chap = { t0: w.time, rounds: 0 }; break;
        case 'round': R = { t0: w.time, n: w.pieces.length, rows: w.lines.length, firstLand: -1, lastLand: -1, ask: -1, waits: [], vp: o.vp }; lands = {}; break;
        case 'piecePop': S.flights.push(e.T); break;
        case 'pieceLand': if (R) { const tt = w.time - R.t0; if (R.firstLand < 0) R.firstLand = tt; R.lastLand = tt; lands[e.id] = w.time; } break;
        case 'ask':
          if (R && e.first) {
            R.ask = w.time - R.t0;
            for (const id of Object.keys(lands)) R.waits.push(w.time - lands[id]);
            for (const p of w.pieces) {
              if (p.state !== 'rest' || p.pop < 0.999 || p.air) S.notStanding++;
              const ln = w.lines[p.line];
              if (ln && ln.tractor) {
                const tr = ln.tractor, hw = (p.boxW || p.size) / 2;
                if (p.base.x >= tr.x && p.base.x <= tr.x + tr.w) S.inChest++;
                else if (p.base.x + hw > tr.x + 1 && p.base.x - hw < tr.x + tr.w - 1) S.overChest++;
              }
            }
          }
          break;
        case 'roundDone': if (R) { R.dur = w.time - R.t0; S.rounds.push(R); if (chap) chap.rounds++; } R = null; break;
        case 'levelDone': if (chap) { chap.dur = w.time - chap.t0; S.chapters.push(chap); } chap = null; break;
        case 'talk': S.talks++; break;
        case 'talkResult': if (e.correct) S.talkRight++; if (e.auto) S.talkAuto++; break;
        case 'sessionDone': S.done = true; break;
      }
    }
  }
  S.time = w.time;
  if (!S.done) S.stuck = 1;
  S.modelRes = d.res || null; S.firstGrab = d.firstGrab || null;
  return S;
}

function summarize(list) {
  const by = {}, rows = [];
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const sum = (ss, k) => ss.reduce((a, s) => a + s[k], 0);
  const mergeObj = objs => { const o = {}; for (const x of objs) if (x) for (const k of Object.keys(x)) o[k] = (o[k] || 0) + x[k]; return o; };
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|'), rs = ss.flatMap(s => s.rounds), done = ss.filter(s => s.done);
    const asks = rs.filter(r => r.ask >= 0).map(r => r.ask), waits = rs.flatMap(r => r.waits), byN = {};
    for (const r of rs) (byN[r.n + 'p' + r.rows + 'r'] = byN[r.n + 'p' + r.rows + 'r'] || []).push(r.ask);
    rows.push({ model, age: +age, n: ss.length, done: done.length / ss.length * 100, sess: L.mean(done.map(s => s.time)) / 60,
      enterPerSess: L.mean(ss.map(s => s.enterTotal)), enterShare: L.mean(done.map(s => s.enterTotal / s.time)) * 100,
      ask: L.mean(asks), askP10: L.pct(asks, 0.1), askP90: L.pct(asks, 0.9), askMax: Math.max(0, ...asks),
      firstLand: L.mean(rs.map(r => r.firstLand)), lastLand: L.mean(rs.map(r => r.lastLand)),
      wait: L.mean(waits), waitP90: L.pct(waits, 0.9), waitMax: Math.max(0, ...waits),
      byN: Object.fromEntries(Object.keys(byN).sort().map(q => [q, { n: byN[q].length, mean: L.mean(byN[q]), max: Math.max(...byN[q]) }])),
      flight: L.mean(ss.flatMap(s => s.flights)), flightMax: Math.max(0, ...ss.flatMap(s => s.flights)),
      early: mergeObj(ss.map(s => s.earlyRes)), heldInEnter: sum(ss, 'heldInEnter'), oddState: sum(ss, 'oddState'), notStanding: sum(ss, 'notStanding'),
      inChest: sum(ss, 'inChest'), overChest: sum(ss, 'overChest'), offTop: sum(ss, 'offTop'), offSide: sum(ss, 'offSide'), nan: ss.filter(s => s.nan).length, stuck: sum(ss, 'stuck'),
      talkRight: sum(ss, 'talkRight') / Math.max(1, sum(ss, 'talks')) * 100, talkAuto: sum(ss, 'talkAuto') / Math.max(1, sum(ss, 'talks')) * 100,
      rpc: L.mean(ss.flatMap(s => s.chapters.map(c => c.rounds))), pics: L.mean(done.map(s => s.rounds.length)),
      chap: L.mean(ss.flatMap(s => s.chapters.map(c => c.dur))), chapP90: L.pct(ss.flatMap(s => s.chapters.map(c => c.dur)), 0.9), sessP90: L.pct(done.map(s => s.time), 0.9) / 60,
      roundDur: L.mean(rs.map(r => r.dur)),
      modelRes: mergeObj(ss.map(s => s.modelRes)), firstGrab: L.mean(ss.flatMap(s => s.firstGrab || [])) });
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
  return rows;
}

function table(rows) {
  const f = L.f1, f2 = x => (+x).toFixed(2), out = [];
  out.push('| model | age | n | done % | session min | pop-out s / session (% of session) | round → first ask s mean [p10–p90] max | → first / last pieceLand s | landed → grabbable s mean (p90, max) | flight s mean (max) | presses during pop-out (result: count) | BUGS held-in-enter / odd state / not standing at ask / in chest / over chest / off top / off side / NaN / unfinished | talk right % (auto %) |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.n} | ${f(r.done)} | ${f(r.sess)} | ${f(r.enterPerSess)} (${f(r.enterShare)}) | ${f2(r.ask)} [${f2(r.askP10)}–${f2(r.askP90)}] ${f2(r.askMax)} | ${f2(r.firstLand)} / ${f2(r.lastLand)} | ${f2(r.wait)} (${f2(r.waitP90)}, ${f2(r.waitMax)}) | ${f2(r.flight)} (${f2(r.flightMax)}) | ${Object.entries(r.early).map(([k, v]) => k + ': ' + v).join(', ') || '—'} | ${r.heldInEnter} / ${r.oddState} / ${r.notStanding} / ${r.inChest} / ${r.overChest} / ${r.offTop} / ${r.offSide} / ${r.nan} / ${r.stuck} | ${f(r.talkRight)} (${f(r.talkAuto)}) |`);
  out.push('', '| model | age | session min (p90) | chapter s mean (p90) | rounds / chapter | pictures / session | round s |', '|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${f(r.sess)} (${f(r.sessP90)}) | ${f(r.chap)} (${f(r.chapP90)}) | ${f2(r.rpc)} | ${f(r.pics)} | ${f(r.roundDur)} |`);
  out.push('', '| model | age | first ask by pieces × rows: n · mean s (max) |', '|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${Object.entries(r.byN).map(([k, v]) => `${k}: ${v.n} · ${f2(v.mean)} (${f2(v.max)})`).join('; ')} |`);
  out.push('', '| model | age | model press log (phase:target:result) | first grab after the first ask s |', '|---|---|---|---|');
  for (const r of rows) if (Object.keys(r.modelRes).length) out.push(`| ${r.model} | ${r.age} | ${Object.entries(r.modelRes).sort((a, b) => b[1] - a[1]).map(([k, v]) => k + ' ' + v).join(', ')} | ${f2(r.firstGrab)} |`);
  return out.join('\n');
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
    jobs.push({ model, age, seed: 5000 + i * 53 + age * 11, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker']); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed), rows = summarize(list.filter(s => !s.failed)), md = table(rows);
    const head = `# hs_chest ${TAG} — ${list.length} sessions (${failed.length} failed), config ${JSON.stringify(config)} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    console.log(head + md);
    const dir = path.join(__dirname, 'out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'chest_' + TAG + '.md'), head + md + '\n');
    fs.writeFileSync(path.join(dir, 'chest_' + TAG + '.json'), JSON.stringify({ config, rows }, null, 1));
    const bad = rows.filter(r => r.heldInEnter || r.oddState || r.notStanding || r.inChest || r.overChest || r.offTop || r.offSide || r.nan);
    if (failed.length || bad.length) { console.log('\nFAIL: ' + failed.length + ' failed; ' + bad.map(r => r.model + '/' + r.age).join(', ')); process.exit(1); }
  }).catch(e => { console.error(e); process.exit(1); });
}
void LP;
