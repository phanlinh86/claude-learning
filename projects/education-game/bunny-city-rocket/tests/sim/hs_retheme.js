#!/usr/bin/env node
// Bibo's City Rocket — re-theme checks (report-only; never edits game/js). Typical child sessions on every viewport, en / vi:
//   node tests/sim/hs_retheme.js [--n 60] [--ages 3,4,5,6,7] [--model typical] [--config '{…}']
// Measures what the city re-theme changed:
//   * winter snowflake swirl: lifetime, phases it lives through (finale / wipe), swarm-hit vs isle-hit overlap px, share of isle hit
//     area that a press would give to the snowflakes, real taps aimed at an isle that became 'snowflakes', flakes over isle bodies /
//     the bubble + HUD / the rocket box / off screen, and the 'in' fly-in path (starts 140 px below the spot)
//   * autumn wind: wind range, gusts, lantern swing, lanterns / puffs / trail / flyer off screen
//   * rocket box vs the bubble / HUD (keep boxes) and the isles' hit circles, by rocket state
//   * season wipe timing (roundDone → wipe → next rise → ask)
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 60), AGES = get('ages', '3,4,5,6,7').split(',').map(Number), MODEL = get('model', 'typical'), config = JSON.parse(get('config', '{}'));
const W_ = L.BC.World, VPS = Object.keys(L.VIEWPORTS);
const hyp = Math.hypot;
const inBox = (b, x, y) => x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
const boxOver = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
const off = (Lw, x, y, m) => x < Lw.ins.left - m || x > Lw.W - Lw.ins.right + m || y < Lw.ins.top - m || y > Lw.H - Lw.ins.bottom + m;

const A = { sessions: 0, snow: [], snowStolen: 0, snowTapsAimed: 0, isleTaps: 0, windMin: 1e9, windMax: -1e9, gusts: 0, autumnT: 0, swingMax: 0,
  lanternOff: 0, puffOff: 0, trailOff: 0, flyerOff: 0, rocketKeep: {}, rocketKeepFrames: {}, rocketIsle: {}, framesBy: {}, wipe: [], wipeToAsk: [],
  doneToWipe: [], wipeL: [], flakeByState: {}, gustUp: 0, lastGust: 0, rocketKeepVp: {}, surpriseInFlight: 0, pigeonOff: 0, squirrelOff: 0, autumnLeftEdge: 0 };

function run(o) {
  const w = L.mkWorld(o), kid = L.makeModel(MODEL, w, o.age, o.seed + 1);
  // wrap pointerDown: a press that lands in a tappable isle's hit circle but goes to the snowflakes = a stolen tap
  const pd = w.pointerDown.bind(w);
  w.pointerDown = function (x, y) {
    const mt = w.interactive ? w._isleAt(x, y) : null, r = pd(x, y);
    if (mt) { A.isleTaps++; if (r === 'snowflakes') A.snowStolen++; }
    if (w.snowflakes && mt) A.snowTapsAimed++;
    return r;
  };
  w.newSession(); A.sessions++;
  const dt = 1 / 30; let t = 0, cur = null, doneT = -1, wipeT = -1, riseT = -1;
  while (w.state !== 'sessionDone' && t < 1500) {
    kid.step(dt); w.update(dt); t += dt;
    const Lw = w.layout, r = w.rocket, rb = w.rocketBox(), keep = Lw.keep;
    for (const e of w.drainEvents()) {
      if (kid.onEvent) kid.onEvent(e);
      if (e.type === 'snowflakes') { cur = { t0: w.time, phase0: w.phase, flight0: w.flight, phases: new Set(), maxOverlap: -1e9, stealFrac: 0, frames: 0, flakeIsle: 0, flakeKeep: 0, flakeRocket: 0, flakeOff: 0, inIsle: 0, life: 0, round: w.round, vp: o.vp }; A.snow.push(cur); }
      if (e.type === 'roundDone') doneT = w.time;
      if (e.type === 'wipe') { wipeT = w.time; if (doneT >= 0) A.doneToWipe.push(wipeT - doneT); }
      if (e.type === 'round' && wipeT >= 0) { (e.round === 0 ? A.wipeL : A.wipe).push(w.time - wipeT); riseT = w.time; }
      if (e.type === 'ask' && riseT >= 0 && e.first !== undefined) { if (!e.first) A.wipeToAsk.push(w.time - wipeT); riseT = -1; wipeT = -1; }
      if (e.type === 'gust') A.gusts++;
    }
    // gust events come from the WindModel inside the world: count by gust going up from 0
    if (w.gust > 0 && !A.lastGust) A.gustUp++; A.lastGust = w.gust;
    if (w.weather === 2 && w.state === 'round') { A.autumnT += dt; A.windMin = Math.min(A.windMin, w.wind); A.windMax = Math.max(A.windMax, w.wind); }
    for (const q of w.garland) { A.swingMax = Math.max(A.swingMax, Math.abs(q.swing)); if (Number.isFinite(q.x) && off(Lw, q.x, q.y, 0)) A.lanternOff++; }
    for (const p of w.puffs) if (off(Lw, p.x, p.y, 40)) A.puffOff++;
    for (const tr of w.trail) for (const p of tr.pts) if (off(Lw, p.x, p.y, 0)) A.trailOff++;
    if (w.flyer && Number.isFinite(w.flyer.x) && off(Lw, w.flyer.x, w.flyer.y, 0)) A.flyerOff++;
    if (w.pigeon && w.pigeon.state === 'perch' && off(Lw, w.pigeon.x, w.pigeon.y, 0)) A.pigeonOff++;
    if (w.squirrel && w.squirrel.state === 'hang' && off(Lw, w.squirrel.bx, w.squirrel.by, 0)) A.squirrelOff++;
    // rocket box vs keep boxes / isles, by state
    if (w.state === 'round' || w.state === 'roundDone') {
      const s = r.state; A.framesBy[s] = (A.framesBy[s] || 0) + 1;
      for (const k of keep) { const ov = boxOver(rb, k); if (ov > 0) { const key = s + ':' + k.kind; if (s === 'parked' || s === 'docked') { const kv = o.vp + ':' + k.kind + ':' + s; A.rocketKeepVp[kv] = Math.max(A.rocketKeepVp[kv] || 0, +(ov / (rb.w * rb.h) * 100).toFixed(1)); } A.rocketKeepFrames[key] = (A.rocketKeepFrames[key] || 0) + 1; A.rocketKeep[key] = Math.max(A.rocketKeep[key] || 0, ov / (rb.w * rb.h)); } }
      for (const m of w.isles) if (w._tappable(m) && m.id !== r.on) {
        const p = w._hitPt(m), dx = Math.max(rb.x - p.x, 0, p.x - rb.x - rb.w), dy = Math.max(rb.y - p.y, 0, p.y - rb.y - rb.h);
        if (hyp(dx, dy) < 0.5 * Lw.S) { A.rocketIsle[s] = (A.rocketIsle[s] || 0) + 1; }
      }
    }
    // snowflakes
    const F = w.snowflakes;
    if (F && cur) {
      cur.life = w.time - cur.t0; cur.phases.add(w.state + '/' + w.phase);
      if (r.state === 'fly' || r.state === 'loop') cur.flying = true;
      const R = w.cfg.fireflyR;
      for (const m of w.isles) if (w._tappable(m)) {
        const p = w._hitPt(m), d = hyp(p.x - F.x, p.y - F.y);
        if (F.state !== 'out') cur.maxOverlap = Math.max(cur.maxOverlap, R + Lw.hitR - d);
        // share of the isle's hit circle (off its body) that a press would give to the snowflakes
        if (F.state !== 'out' && F.a >= 0.3 && R + Lw.hitR - d > 0) {
          let tot = 0, st = 0;
          for (let gx = -Lw.hitR; gx <= Lw.hitR; gx += 6) for (let gy = -Lw.hitR; gy <= Lw.hitR; gy += 6) {
            const dd = hyp(gx, gy); if (dd > Lw.hitR) continue; tot++;
            if (dd > 0.5 * Lw.S && hyp(p.x + gx - F.x, p.y + gy - F.y) <= R) st++;
          }
          cur.stealFrac = Math.max(cur.stealFrac, st / tot);
        }
      }
      cur.frames++;
      let fi = 0, fk = 0, fr = 0, fo = 0;
      for (const q of F.flies) {
        if (q.a < 0.15) continue; const rr = 1.2 * q.r;
        for (const m of w.isles) if (m.state !== 'gone' && m.state !== 'hidden') { const f = m.state === 'stone' ? W_.stoneFoot(Lw, m.x, m.y) : W_.isleFoot(Lw, m.x, m.y); if (inBox({ x: f.x - rr, y: f.y - rr, w: f.w + 2 * rr, h: f.h + 2 * rr }, q.x, q.y)) fi = 1; }
        for (const k of keep) if (inBox(k, q.x, q.y)) fk = 1;
        if (inBox(rb, q.x, q.y)) fr = 1;
        if (off(Lw, q.x, q.y, 0)) fo = 1;
      }
      if (F.state === 'in') cur.inIsle += fi;
      else { cur.flakeIsle += fi; }
      if (fk || fo) { const kk = F.state + (fk ? ':keep' : '') + (fo ? ':off' : ''); A.flakeByState[kk] = (A.flakeByState[kk] || 0) + 1; }
      cur.flakeKeep += fk; cur.flakeRocket += fr; cur.flakeOff += fo;
    } else if (!F && cur) cur = null;
  }
}

let i = 0;
for (const age of AGES) for (let k = 0; k < N; k++, i++) run({ age, seed: 5000 + i * 31, vp: VPS[i % VPS.length], lang: i % 2 ? 'vi' : 'en', config });

const mean = L.mean, pct = L.pct, f = x => (+x).toFixed(2);
const S = A.snow;
console.log(`# hs_retheme — ${A.sessions} sessions (${MODEL}, ages ${AGES}), config ${JSON.stringify(config)}\n`);
console.log(`## Winter snowflakes (${S.length} swarms)`);
console.log(`- lifetime s mean ${f(mean(S.map(s => s.life)))} max ${f(Math.max(...S.map(s => s.life)))}; spawned in phase: ${JSON.stringify(S.reduce((a, s) => (a[s.phase0] = (a[s.phase0] || 0) + 1, a), {}))}`);
console.log(`- alive during a flight ${S.filter(s => s.flying).length}; alive into the finale ${S.filter(s => [...s.phases].some(p => /finale/.test(p))).length}; into roundDone ${S.filter(s => [...s.phases].some(p => /^roundDone/.test(p))).length}; into the wipe ${S.filter(s => [...s.phases].some(p => /wipe/.test(p))).length}`);
console.log(`- swarm hit (r ${L.BC.World ? '' : ''}70) vs a tappable isle hit circle: max overlap px ${f(Math.max(...S.map(s => s.maxOverlap)))}; swarms with any overlap ${S.filter(s => s.maxOverlap > 0).length}; max share of an isle's hit area (off body) given to the flakes ${(100 * Math.max(...S.map(s => s.stealFrac))).toFixed(1)} %`);
console.log(`- real presses in an isle hit circle while the flakes were up ${A.snowTapsAimed}; turned into 'snowflakes' ${A.snowStolen} (of ${A.isleTaps} isle-circle presses overall)`);
console.log(`- frames with a flake over an isle / stone footprint: swarm+heart+out ${S.reduce((a, s) => a + s.flakeIsle, 0)} (${S.filter(s => s.flakeIsle).length} swarms), during the fly-in ${S.reduce((a, s) => a + s.inIsle, 0)} (${S.filter(s => s.inIsle).length} swarms) of ${S.reduce((a, s) => a + s.frames, 0)} frames`);
console.log(`- frames with a flake on the bubble / HUD ${S.reduce((a, s) => a + s.flakeKeep, 0)} (${S.filter(s => s.flakeKeep).length} swarms), on the rocket box ${S.reduce((a, s) => a + s.flakeRocket, 0)} (${S.filter(s => s.flakeRocket).length}), off screen ${S.reduce((a, s) => a + s.flakeOff, 0)} (${S.filter(s => s.flakeOff).length}); by state ${JSON.stringify(A.flakeByState)}`);
console.log(`\n## Autumn wind`);
console.log(`- wind px/s² in autumn rounds: ${f(A.windMin)} … ${f(A.windMax)}; gusts seen ${A.gustUp} in ${f(A.autumnT)} s; lantern swing max ${f(A.swingMax)} rad`);
console.log(`- off screen frames: lanterns ${A.lanternOff}, puffs (40 px margin) ${A.puffOff}, trail points ${A.trailOff}, flyer ${A.flyerOff}, perched pigeon ${A.pigeonOff}, hanging squirrel ${A.squirrelOff}`);
console.log(`\n## Rocket box (layout.rocketS on the last viewport ${f(0)})`);
console.log(`- frames by rocket state ${JSON.stringify(A.framesBy)}`);
console.log(`- rocket box ∩ bubble / HUD: frames ${JSON.stringify(A.rocketKeepFrames)}; max share of the box covered ${JSON.stringify(Object.fromEntries(Object.entries(A.rocketKeep).map(([k, v]) => [k, +(v * 100).toFixed(1)])))} %`);
console.log(`- parked / docked rocket box ∩ keep, max % of the box, by viewport ${JSON.stringify(A.rocketKeepVp)}`);
console.log(`- rocket box within an isle body radius of another tappable isle's hit point (frames) ${JSON.stringify(A.rocketIsle)}`);
console.log(`\n## Season wipe`);
console.log(`- roundDone → wipe s mean ${f(mean(A.doneToWipe))} [${f(pct(A.doneToWipe, 0.1))}–${f(pct(A.doneToWipe, 0.9))}]; wipe → next round (rise) ${f(mean(A.wipe))} [${f(pct(A.wipe, 0.1))}–${f(pct(A.wipe, 0.9))}]; wipe → next round 0 (chapter change) ${f(mean(A.wipeL))} [${f(pct(A.wipeL, 0.1))}–${f(pct(A.wipeL, 0.9))}]; wipe → ask (same chapter) ${f(mean(A.wipeToAsk))} [${f(pct(A.wipeToAsk, 0.1))}–${f(pct(A.wipeToAsk, 0.9))}]`);
