#!/usr/bin/env node
// Bon's Treasure Trails — Bon's FLIGHT playtest (report-only; never edits game/js). High-speed headless sessions with the child
// models of lib.js; every 1/30 s frame it looks at Bon's flight body (w.bon.fly) and measures:
//   · time per round spent in takeoff / ride / hover / home / loop, takeoffs per step, "yo-yo" (home → takeoff again < 1 s),
//     hover episodes (how long, how they end), the round-end tail (traceDone → next ask) and the loop phase, loopWait snaps;
//   · COVER: Bon's drawn sprite (alpha mask of bon_fly/bon_fly2 from flight_mask.js, side = 1.9·fly.h, rotated by tilt,
//     mirrored by dir) over (a) the route AHEAD of the trail end (0–80 px and 0–160 px along the remaining stroke), (b) the
//     fingertip, (c) the trail end (head) while hovering, (d) the other paths' start stars (the choices) while flying,
//     (e) the speech bubble;
//   · INPUT: pointerDown results while Bon is airborne vs a paired run with flight disabled (same seed) — the event timelines
//     (minus bonFly) must be identical except the per-round loop time.
//   node tests/sim/flight_cover.js [--n 40] [--ages 3,4,5,6,7] [--models typical,high,…] [--config '{…}'] [--tag x] [--paired]
// Needs tests/sim/out/bon_fly_mask.json (NODE_PATH=$(npm root -g) node tests/sim/flight_mask.js). SIM_PATCH works as in lib.js.
// Output: stdout + tests/sim/out/flight_<tag>.md / .json.
'use strict';
const fs = require('fs'), path = require('path');
const { fork } = require('child_process');
const L = require('./lib');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), AGES = get('ages', '3,4,5,6,7').split(',').map(Number), TAG = get('tag', 'base'), JOBS = +get('jobs', 2);
const MODELS = get('models', 'typical,high,wobbly,lifter,slow3,spammer,wrongstart,tapper').split(','), CONFIG = JSON.parse(get('config', '{}'));
const VPS = get('vps', 'iphoneP,iphoneL,ipadL,ipadP,ipadAir').split(','), PAIRED = args.includes('--paired');
const MASK = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'bon_fly_mask.json'), 'utf8'));

function covered(F, x, y) {
  const side = 1.9 * F.h, c = Math.cos(-F.tilt), s = Math.sin(-F.tilt), dx = x - F.x, dy = y - (F.y + (F.s ? F.s * 10 : 0));
  let lx = c * dx - s * dy; const ly = s * dx + c * dy;
  lx *= (F.dir || 1);
  const u = Math.floor((lx / side + 0.5) * 100), v = Math.floor((ly / side + 0.5) * 100);
  if (u < 0 || v < 0 || u > 99 || v > 99) return false;
  return MASK[(F.flap || 0) < 0.5 ? 'bon_fly' : 'bon_fly2'][v][u] === '1';
}
/** Points every 8 px along a polyline from its start up to `len` px. */
function along(pts, len) {
  const out = []; if (!pts.length) return out;
  let d = 0, next = 0;
  for (let i = 1; i < pts.length && d <= len; i++) {
    const a = pts[i - 1], b = pts[i], L2 = Math.hypot(b[0] - a[0], b[1] - a[1]);
    while (next <= d + L2 && next <= len) { const u = L2 ? (next - d) / L2 : 0; out.push([a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u]); next += 8; }
    d += L2;
  }
  return out;
}

function makeKid(model, w, age, seed) {
  if (model !== 'high') return L.makeModel(model, w, age, seed);
  // "drops high": a wobbly finger that rides 0.6 tol ABOVE the dashes (towards Bon) and lifts often
  const k = L.makeModel('wobbly', w, age, seed), st = k.f.stroke.bind(k.f);
  k.f.stroke = (pts, o) => { if (o && o.intent === 'trace') { const off = 0.6 * w.tol * w.layout.bed.s; pts = pts.map(q => [q[0], q[1] - off]); o.amp *= 0.5; } return st(pts, o); };
  return k;
}

function runOne(o) {
  const w = L.mkWorld(o), kid = makeKid(o.model, w, o.age, o.seed + 1), F = w.bon.fly;
  // finger position (the last pointer event)
  let finger = null; const pd = w.pointerDown.bind(w), pm = w.pointerMove.bind(w), pu = w.pointerUp.bind(w);
  const S = { model: o.model, age: o.age, vp: o.vp, rounds: [], steps: [], hov: [], downAir: 0, downAirRes: {}, done: false, time: 0, ev: [] };
  w.pointerDown = (x, y) => { finger = { x, y }; const r = pd(x, y); if (F.state !== 'perch') { S.downAir++; S.downAirRes[r] = (S.downAirRes[r] || 0) + 1; } return r; };
  w.pointerMove = (x, y) => { if (finger) { finger.x = x; finger.y = y; } return pm(x, y); };
  w.pointerUp = (x, y) => { finger = null; return pu(x, y); };
  w.newSession();
  const dt = 1 / 30, cap = 1800;
  let t = 0, R = null, St = null, hov = null, lastHome = -9, lastState = 'perch', tdT = -1, splashT = -1, splashWait = 0;
  const acc = () => ({ takeoff: 0, ride: 0, hover: 0, home: 0, loop: 0, ridePlay: 0, fast: 0, fastN: 0, vmax: 0, a80: 0, a160: 0, a80w: 0, a160bad: 0, fing: 0, fingN: 0, headHov: 0, headHovN: 0, other: 0, otherN: 0, bubble: 0, airAsk: 0 });
  while (w.state !== 'sessionDone' && t < cap) {
    kid.step(dt); w.update(dt); t += dt;
    for (const e of w.drainEvents()) {
      if (kid.onEvent) kid.onEvent(e);
      if (PAIRED && e.type !== 'bonFly') S.ev.push(e.type + '@' + w.time.toFixed(3));
      switch (e.type) {
        case 'round': R = Object.assign(acc(), { t0: w.time, steps: 0 }); break;
        case 'ask': St = { t0: w.time, takeoffs: 0, yoyo: 0, airAtAsk: F.state !== 'perch' ? F.state : '' }; if (R && F.state !== 'perch') R.airAsk++;
          if (R && R.tdT >= 0) { (R.tails = R.tails || []).push(w.time - R.tdT); R.tdT = -1; } break;
        case 'traceDone': if (St) { St.dur = w.time - St.t0; S.steps.push(St); St = null; } tdT = w.time; if (R) { R.tdLast = w.time; R.tdT = w.time; } break;
        case 'bonFly':
          if (e.state === 'takeoff' || (e.state === 'ride' && lastState === 'home')) { if (St) { St.takeoffs++; if (w.time - lastHome < 1.0) St.yoyo++; } }
          if (e.state === 'home') lastHome = w.time;
          if (e.state === 'hover') hov = { t0: w.time, it: w.interactive, prog: w.rightPath ? w.rightPath.st.total : 0 };
          else if (hov) { S.hov.push({ dur: w.time - hov.t0, end: e.state, prog: hov.prog, it: hov.it }); hov = null; }
          if (e.state === 'perch' && lastState === 'home' && tdT >= 0) { S.landAfterTD = S.landAfterTD || []; S.landAfterTD.push(w.time - tdT); tdT = -1; }
          lastState = e.state; break;
        case 'splash': if (R) R.splashAt = w.time; break;
        case 'roundDone': if (R) { R.dur = w.time - R.t0; R.tailEnd = R.tdLast != null ? w.time - R.tdLast : 0; R.splashWait = w._splash ? w._splash.wait : 0; S.rounds.push(R); } R = null; break;
        case 'sessionDone': S.done = true; break;
      }
    }
    if (w.state === 'round' && w.phase === 'splash' && R) R.loopPhase = (R.loopPhase || 0) + dt;
    if (!R) continue;
    const st = F.state;
    if (st !== 'perch') R[st] += dt;
    if (st === 'perch') continue;
    if (st === 'ride' || st === 'hover' || st === 'takeoff') { const v = Math.hypot(F.vx, F.vy); if (v > R.vmax) R.vmax = v; if (v > 1200) { R.fast += dt; if (!R._fastOn) R.fastN++; R._fastOn = true; } else R._fastOn = false; }
    const B = w.layout.bubble;
    if (B && covered(F, B.x + B.w * 0.5, B.y + B.h * 0.5)) R.bubble += dt;
    if (!w.interactive) continue;
    const rp = w.rightPath;
    // choices: the start stars of the other (untraced) paths
    for (const q of w.paths) if (!q.right && q.state === 'idle') { const h = w.headScreen(q.id); R.otherN += dt; if (covered(F, h.x, h.y)) R.other += dt; }
    if ((st === 'ride' || st === 'takeoff') && rp) {
      const pts = w.pathScreen(rp.id);
      if (pts.length > 1) {
        const s80 = along(pts, 80), s160 = along(pts, 160);
        const c80 = s80.filter(q => covered(F, q[0], q[1])).length / Math.max(1, s80.length), c160 = s160.filter(q => covered(F, q[0], q[1])).length / Math.max(1, s160.length);
        R.ridePlay += dt; R.a80 += c80 * dt; R.a160 += c160 * dt; if (c160 >= 0.5) R.a160bad += dt; if (c80 >= 0.5) R.a80w += dt;
      }
      if (finger) { R.fingN += dt; if (covered(F, finger.x, finger.y)) R.fing += dt; }
    }
    if (st === 'hover' && rp) { const h = w.headScreen(rp.id); R.headHovN += dt; if (covered(F, h.x, h.y)) R.headHov += dt; }
  }
  S.time = w.time;
  return S;
}

function summarize(list) {
  const by = {};
  for (const s of list) (by[s.model + '|' + s.age] = by[s.model + '|' + s.age] || []).push(s);
  const rows = [];
  for (const k of Object.keys(by)) {
    const ss = by[k], [model, age] = k.split('|'), R = ss.flatMap(s => s.rounds), St = ss.flatMap(s => s.steps), H = ss.flatMap(s => s.hov).filter(h => h.it), Hd = ss.flatMap(s => s.hov).filter(h => !h.it);
    const sum = f => R.reduce((a, r) => a + (r[f] || 0), 0), per = f => sum(f) / Math.max(1, R.length);
    const tails = R.flatMap(r => r.tails || []), land = ss.flatMap(s => s.landAfterTD || []);
    const dA = ss.reduce((a, s) => a + s.downAir, 0), dRes = {};
    for (const s of ss) for (const q in s.downAirRes) dRes[q] = (dRes[q] || 0) + s.downAirRes[q];
    rows.push({ model, age: +age, n: ss.length, rounds: R.length,
      round: L.mean(R.map(r => r.dur)), loopPhase: L.mean(R.map(r => r.loopPhase || 0)), tailEnd: L.mean(R.map(r => r.tailEnd)), stepTail: L.mean(tails), stepTailP90: L.pct(tails, 0.9),
      snaps: R.filter(r => r.splashWait > 0).length, waitMax: Math.max(0, ...R.map(r => r.splashWait)),
      takeoff: per('takeoff'), ride: per('ride'), hover: per('hover'), home: per('home'), loop: per('loop'),
      takeoffs: L.mean(St.map(x => x.takeoffs)), yoyo: St.filter(x => x.yoyo > 0).length / Math.max(1, St.length) * 100,
      airAsk: sum('airAsk') / Math.max(1, St.length) * 100,
      hovDone: L.mean(Hd.map(h => h.dur)), hovN: H.length / Math.max(1, St.length), hovMean: L.mean(H.map(h => h.dur)), hovP90: L.pct(H.map(h => h.dur), 0.9),
      hovHome: H.filter(h => h.end === 'home').length / Math.max(1, H.length) * 100, hovHomeLong: H.filter(h => h.end === 'home' && h.dur > 3).length / Math.max(1, H.length) * 100,
      a80: sum('a80') / Math.max(1e-9, sum('ridePlay')) * 100, a160: sum('a160') / Math.max(1e-9, sum('ridePlay')) * 100,
      a80w: sum('a80w') / Math.max(1e-9, sum('ridePlay')) * 100, a160bad: sum('a160bad') / Math.max(1e-9, sum('ridePlay')) * 100,
      fing: sum('fing') / Math.max(1e-9, sum('fingN')) * 100, headHov: sum('headHov') / Math.max(1e-9, sum('headHovN')) * 100,
      vmax: L.mean(R.map(r => r.vmax)), vmaxP99: L.pct(R.map(r => r.vmax), 0.99), fastN: sum('fastN') / Math.max(1, R.length), fastS: per('fast'), other: sum('other') / Math.max(1e-9, sum('otherN')) * 100, otherS: sum('other') / Math.max(1, St.length), bubble: per('bubble'),
      land: L.mean(land), downAir: dA, downRes: Object.entries(dRes).map(([a, b]) => a + ' ' + b).join(', '), sess: L.mean(ss.filter(s => s.done).map(s => s.time)) / 60 });
  }
  rows.sort((a, b) => a.model.localeCompare(b.model) || a.age - b.age);
  return rows;
}
function table(rows) {
  const f = L.f1, o = [];
  o.push('| model | age | rounds | session min | round s | loop phase s | traceDone→roundDone s (last step) | step tail traceDone→next ask s (p90) | loopWait snaps | airborne s / round: takeoff · ride · hover · home · loop | takeoffs / step | yo-yo steps % | Bon still flying at the next ask % | mid-play hovers / step, mean s (p90), → home % (after > 3 s %) | hover after traceDone s |');
  o.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${r.rounds} | ${f(r.sess)} | ${f(r.round)} | ${r.loopPhase.toFixed(2)} | ${r.tailEnd.toFixed(2)} | ${r.stepTail.toFixed(2)} (${r.stepTailP90.toFixed(2)}) | ${r.snaps} (max wait ${r.waitMax.toFixed(2)}) | ${[r.takeoff, r.ride, r.hover, r.home, r.loop].map(x => x.toFixed(2)).join(' · ')} | ${r.takeoffs.toFixed(2)} | ${f(r.yoyo)} | ${f(r.airAsk)} | ${r.hovN.toFixed(2)}, ${r.hovMean.toFixed(2)} (${r.hovP90.toFixed(2)}), ${f(r.hovHome)} (${f(r.hovHomeLong)}) | ${r.hovDone.toFixed(2)} |`);
  o.push('', '### Cover (time-weighted while Bon flies during play; sprite alpha mask)', '', '| model | age | route ahead hidden 0–80 px % (time ≥ 50 % hidden) | 0–160 px % (time ≥ 50 % hidden) | fingertip under Bon % | trail end hidden while hovering % | other start stars hidden % (s per step) | over the bubble s / round | Bon top speed px/s per round mean (p99) · dashes > 1200 px/s per round (s) | presses while airborne → result |', '|---|---|---|---|---|---|---|---|---|---|');
  for (const r of rows) o.push(`| ${r.model} | ${r.age} | ${f(r.a80)} (${f(r.a80w)}) | ${f(r.a160)} (${f(r.a160bad)}) | ${f(r.fing)} | ${f(r.headHov)} | ${f(r.other)} (${r.otherS.toFixed(2)}) | ${r.bubble.toFixed(2)} | ${Math.round(r.vmax)} (${Math.round(r.vmaxP99)}) · ${r.fastN.toFixed(2)} (${r.fastS.toFixed(2)}) | ${r.downAir}: ${r.downRes} |`);
  return o.join('\n');
}

if (process.argv.includes('--worker')) {
  process.on('message', jobs => {
    const res = [];
    for (const j of jobs) { try { res.push(runOne(j)); } catch (e) { console.error('session failed', JSON.stringify(j), e.stack); } }
    process.send(res, () => process.exit(0));
  });
} else {
  const jobs = [];
  for (const model of MODELS) for (const age of AGES) for (let i = 0; i < N; i++)
    jobs.push({ model, age, seed: 5000 + i * 41 + age * 7, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config: CONFIG });
  const parts = Array.from({ length: JOBS }, () => []);
  jobs.forEach((j, i) => parts[i % JOBS].push(j));
  const t0 = Date.now();
  Promise.all(parts.filter(p => p.length).map(p => new Promise((res, rej) => {
    const c = fork(__filename, process.argv.slice(2).concat(['--worker'])); let got = false;
    c.on('message', m => { got = true; res(m); }); c.on('error', rej);
    c.on('exit', code => { if (!got) rej(new Error('worker exited ' + code)); });
    c.send(p);
  }))).then(rs => {
    const list = rs.flat(), md = `# flight_cover ${TAG} — ${list.length} sessions, config ${JSON.stringify(CONFIG)}${process.env.SIM_PATCH ? ' patch ' + process.env.SIM_PATCH : ''} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n\n` + table(summarize(list));
    console.log(md);
    fs.writeFileSync(path.join(__dirname, 'out', 'flight_' + TAG + '.md'), md + '\n');
    if (PAIRED) fs.writeFileSync(path.join(__dirname, 'out', 'flight_' + TAG + '_ev.json'), JSON.stringify(list.map(s => ({ model: s.model, age: s.age, vp: s.vp, ev: s.ev }))));
  }).catch(e => { console.error(e); process.exit(1); });
}
