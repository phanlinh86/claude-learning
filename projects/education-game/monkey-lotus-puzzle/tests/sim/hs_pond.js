#!/usr/bin/env node
// Tibu's Lotus Pond Puzzle — POND GEOMETRY + ENTER TIMING playtest (report-only; never edits game/js).
//   SIM_VPS=all node tests/sim/hs_pond.js [--n 40] [--ages 3,4,5,6,7] [--models typical,slow3,high,spammer,taponly,tapper,bot0.8] [--config '{…}'] [--jobs 2] [--tag x]
// Every frame (1/30 s) of every session it checks, per viewport:
//   leaves: NaN, two leaves of a row overlapping (< 0 px of water; < leafGapPx counted apart), a leaf off the safe area / under the
//           rock / over Tibu's box, |fy| > bobMax;
//   pieces: a standing piece's tipped box out of the safe area, over Tibu, reaching into the board drop zone (top < zone bottom),
//           two standing pieces' boxes overlapping, a standing piece more than 1 px off its leaf, NaN;
//   enter:  world.interactive (a grab possible) before every row has sent `parked`, a pointerDown returning 'grab' during the enter,
//           round start → first ask, last parked → ask, last pieceLand → ask;
//   speech-free time budget per round: enter share, alive + turn share.
// Output: tests/sim/out/pond_<tag>.md + .json.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), config = JSON.parse(get('config', '{}'));
const MODELS = get('models', 'typical,slow3,high,spammer,taponly,tapper,bot0.8').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const VPS = Object.keys(L.VIEWPORTS);

const ov = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
function standBox(p) {   // axis-aligned box of the tipped piece box about its base
  const hw = p.boxW / 2, hh = p.boxH / 2, c = Math.cos(p.th || 0), s = Math.sin(p.th || 0);
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [lx, ly] of [[-hw, -p.L - hh], [hw, -p.L - hh], [-hw, -p.L + hh], [hw, -p.L + hh]]) {
    const X = p.base.x + lx * c - ly * s, Y = p.base.y + lx * s + ly * c;
    x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y);
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function runOne(o) {
  const w = L.mkWorld(o), d = L.makeModel(o.model, w, o.age, o.seed + 1);
  const cfg = w.cfg;
  const S = { model: o.model, age: o.age, vp: o.vp, done: false, time: 0, nan: 0,
    leafOverlap: 0, leafTight: 0, leafMinGap: 1e9, leafOff: 0, leafRock: 0, leafTibu: 0, leafBob: 0,
    pOff: 0, pTibu: 0, pPad: 0, pZone: 0, pOverlap: 0, pOffLeaf: 0, pMinZoneGap: 1e9,
    interEarly: 0, grabEnter: 0, asks: [], parkToAsk: [], landToAsk: [], rounds: 0, enterT: 0, aliveT: 0, turnT: 0, playT: 0, talkT: 0, otherT: 0,
    examples: [] };
  const pd = w.pointerDown.bind(w);
  w.pointerDown = (x, y) => { const ph = w.state === 'round' ? w.phase : '', r = pd(x, y); if (ph === 'enter' && r === 'grab') S.grabEnter++; return r; };
  const ex = s => { if (S.examples.length < 4) S.examples.push(o.vp + ' a' + o.age + ' t' + w.time.toFixed(1) + ' ' + s); };
  w.newSession();
  const dt = 1 / 30;
  let t = 0, R = null;
  while (w.state !== 'sessionDone' && t < 1800) {
    d.step(dt); w.update(dt); t += dt;
    const k = w.state === 'round' ? (w.phase === 'enter' ? 'enterT' : 'playT') : w.state === 'roundDone' ? (w.phase === 'alive' ? 'aliveT' : 'turnT') : w.state === 'talk' ? 'talkT' : 'otherT';
    S[k] += dt;
    const Lw = w.layout, ins = Lw.ins, M = Lw.tibuBox;
    // ---- leaves
    for (const lf of w.leaves) {
      if (![lf.x, lf.y, lf.w, lf.fy, lf.rock].every(Number.isFinite)) { S.nan++; ex('leaf NaN'); continue; }
      const ln = w.lines[lf.line];
      if (Math.abs(lf.fy) > cfg.bobMax + 1e-6) S.leafBob++;
      if (lf.sink >= 0.999) continue;
      if (lf.x - lf.w / 2 < ins.left - 0.5 || lf.x + lf.w / 2 > Lw.W - ins.right + 0.5) { S.leafOff++; ex('leaf off screen'); }
      if (ln && ln.tractor && lf.x + lf.w / 2 > ln.tractor.x - 2 + 0.5) { S.leafRock++; ex('leaf under rock'); }
      const box = { x: lf.x - lf.w / 2, y: lf.y - cfg.leafHK * lf.w / 2, w: lf.w, h: cfg.leafHK * lf.w };
      if (ov(box, M)) { S.leafTibu++; ex('leaf over Tibu'); }
    }
    for (const a of w.leaves) for (const b of w.leaves) if (a !== b && a.line === b.line && a.x < b.x && a.sink < 0.999 && b.sink < 0.999) {
      const g = b.x - b.w / 2 - (a.x + a.w / 2);
      S.leafMinGap = Math.min(S.leafMinGap, g);
      if (g < 0) { S.leafOverlap++; ex('leaves overlap ' + g.toFixed(1)); } else if (g < cfg.leafGapPx - 0.01) S.leafTight++;
    }
    // ---- standing pieces
    const zone = w.boardZone ? w.boardZone() : null;
    const st = w.pieces.filter(p => p.state === 'rest' && p.pop > 0.999 && p.base);
    for (const p of st) {
      if (![p.x, p.y, p.th, p.base.x, p.base.y].every(Number.isFinite)) { S.nan++; continue; }
      const b = standBox(p);
      if (b.x < ins.left - 2 || b.x + b.w > Lw.W - ins.right + 2 || b.y + b.h > Lw.H + 2) { S.pOff++; ex('piece off screen'); }
      if (ov(b, { x: M.x + cfg.tibuPad, y: M.y + cfg.tibuPad, w: M.w - 2 * cfg.tibuPad, h: M.h - 2 * cfg.tibuPad })) { S.pTibu++; ex('piece over Tibu body'); } else if (ov(b, M)) S.pPad++;
      if (zone && b.x < zone.x + zone.w && b.x + b.w > zone.x) { const gap = b.y - (zone.y + zone.h); S.pMinZoneGap = Math.min(S.pMinZoneGap, gap); if (gap < 0) { S.pZone++; ex('piece in drop zone ' + gap.toFixed(0)); } }
      const lf = w.leaves.find(q => q.pieceOf === p.id);
      if (lf && Math.hypot(lf.x - p.base.x, lf.y - p.base.y) > 1) { S.pOffLeaf++; ex('piece off its leaf ' + Math.hypot(lf.x - p.base.x, lf.y - p.base.y).toFixed(1)); }
    }
    for (let i = 0; i < st.length; i++) for (let j = i + 1; j < st.length; j++) if (st[i].line === st[j].line) {
      const a = standBox(st[i]), b = standBox(st[j]);
      if (ov({ x: a.x + 3, y: a.y + 3, w: a.w - 6, h: a.h - 6 }, { x: b.x + 3, y: b.y + 3, w: b.w - 6, h: b.h - 6 })) { S.pOverlap++; ex('pieces overlap'); }
    }
    for (const e of w.drainEvents()) {
      if (d.onEvent) d.onEvent(e);
      switch (e.type) {
        case 'round': R = { t0: w.time, parked: 0, lastPark: -1, lastLand: -1, asked: false }; S.rounds++; break;
        case 'pieceLand': if (R) R.lastLand = w.time; break;
        case 'parked': if (R) { R.parked++; R.lastPark = w.time; } break;
        case 'ask': if (R && !R.asked) { R.asked = true; S.asks.push(w.time - R.t0); if (R.lastPark >= 0) S.parkToAsk.push(w.time - R.lastPark); if (R.lastLand >= 0) S.landToAsk.push(w.time - R.lastLand); } break;
        case 'sessionDone': S.done = true; break;
      }
    }
    // ---- enter gate (after this frame's events: parked + ask may come in the same frame)
    if (R && w.interactive && R.parked < w.lines.length) { S.interEarly++; ex('interactive before parked ' + R.parked + '/' + w.lines.length); }
  }
  S.time = w.time;
  return S;
}

function summarize(list) {
  const by = {}, rows = [];
  const keyOf = s => s.model + '|' + s.age;
  for (const s of list) (by[keyOf(s)] = by[keyOf(s)] || []).push(s);
  const vpRows = {};
  for (const s of list) { const v = vpRows[s.vp] = vpRows[s.vp] || { n: 0, leafOverlap: 0, leafOff: 0, leafRock: 0, leafTibu: 0, pOff: 0, pTibu: 0, pPad: 0, pZone: 0, pOverlap: 0, pOffLeaf: 0, leafMinGap: 1e9, pMinZoneGap: 1e9, asks: [] };
    v.n++; for (const k of ['leafOverlap', 'leafOff', 'leafRock', 'leafTibu', 'pOff', 'pTibu', 'pZone', 'pOverlap', 'pOffLeaf']) v[k] += s[k];
    v.leafMinGap = Math.min(v.leafMinGap, s.leafMinGap); v.pMinZoneGap = Math.min(v.pMinZoneGap, s.pMinZoneGap); v.asks.push(...s.asks); }
  const sum = (ss, k) => ss.reduce((a, s) => a + s[k], 0);
  for (const key of Object.keys(by)) {
    const ss = by[key], [model, age] = key.split('|');
    const asks = ss.flatMap(s => s.asks), p2a = ss.flatMap(s => s.parkToAsk), l2a = ss.flatMap(s => s.landToAsk), T = sum(ss, 'time');
    rows.push({ model, age: +age, n: ss.length, done: ss.filter(s => s.done).length, rounds: sum(ss, 'rounds'),
      ask: L.mean(asks), askP90: L.pct(asks, 0.9), askMax: Math.max(0, ...asks), p2a: L.mean(p2a), l2a: L.mean(l2a),
      share: ['enterT', 'playT', 'aliveT', 'turnT', 'talkT', 'otherT'].map(k => sum(ss, k) / T * 100),
      bugs: ['nan', 'leafOverlap', 'leafOff', 'leafRock', 'leafTibu', 'leafBob', 'pOff', 'pTibu', 'pPad', 'pZone', 'pOverlap', 'pOffLeaf', 'interEarly', 'grabEnter'].map(k => sum(ss, k)),
      leafTight: sum(ss, 'leafTight'), leafMinGap: Math.min(...ss.map(s => s.leafMinGap)), pMinZoneGap: Math.min(...ss.map(s => s.pMinZoneGap)), examples: ss.flatMap(s => s.examples).slice(0, 4) });
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
  return { rows, vpRows };
}

function table({ rows, vpRows }) {
  const f = x => (+x).toFixed(2), out = [];
  out.push('| model | age | n (done) | rounds | round → first ask s mean (p90, max) | last parked → ask | last pieceLand → ask | time share % enter / play / alive / turn / talk / other | BUGS NaN / leaf overlap / leaf off / leaf under rock / leaf over Tibu / bob>max / piece off / piece over Tibu body / frames tipped into Tibu pad (10 px) / piece in zone / pieces overlap / piece off leaf / interactive before parked / grab in enter | leaf gap < 4 px frames (min gap px) | min piece-top → zone gap px |');
  out.push('|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) out.push(`| ${r.model} | ${r.age} | ${r.n} (${r.done}) | ${r.rounds} | ${f(r.ask)} (${f(r.askP90)}, ${f(r.askMax)}) | ${f(r.p2a)} | ${f(r.l2a)} | ${r.share.map(x => x.toFixed(1)).join(' / ')} | ${r.bugs.join(' / ')} | ${r.leafTight} (${f(r.leafMinGap)}) | ${f(r.pMinZoneGap)} |`);
  out.push('', '| viewport | sessions | first ask mean (max) s | leaf overlap / off / rock / Tibu | piece off / Tibu / zone / overlap / off leaf | min leaf gap px | min piece-top → zone px |', '|---|---|---|---|---|---|---|');
  for (const [k, v] of Object.entries(vpRows)) out.push(`| ${k} | ${v.n} | ${f(L.mean(v.asks))} (${f(Math.max(0, ...v.asks))}) | ${v.leafOverlap} / ${v.leafOff} / ${v.leafRock} / ${v.leafTibu} | ${v.pOff} / ${v.pTibu} / ${v.pZone} / ${v.pOverlap} / ${v.pOffLeaf} | ${f(v.leafMinGap)} | ${f(v.pMinZoneGap)} |`);
  const exs = rows.flatMap(r => r.examples.map(e => r.model + ': ' + e));
  if (exs.length) out.push('', 'Examples:', ...exs.slice(0, 20).map(e => '- ' + e));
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
    jobs.push({ model, age, seed: 9000 + i * 61 + age * 13, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, ['--worker']); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), failed = list.filter(s => s.failed), md = table(summarize(list.filter(s => !s.failed)));
    const head = `# hs_pond ${TAG} — ${list.length} sessions (${failed.length} failed), viewports ${VPS.join(',')}, config ${JSON.stringify(config)} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n`;
    console.log(head + md);
    const dir = path.join(__dirname, 'out');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'pond_' + TAG + '.md'), head + md + '\n');
  }).catch(e => { console.error(e); process.exit(1); });
}
