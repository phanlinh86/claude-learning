// Suki's Cupcake Reef — magnet forensics (playtest): is every magnet reachable and safe, does the pull behave?
//   node tests/sim/magnet.js [seeds=40] [maxT=300] [patch.json]
// For each difficulty, runs `bot` skill 1 (the "eyes" for spawn bookkeeping) and per magnet:
//   1. reachable: from the moment it spawns, a beam search over inputs (every 0.1 s: none/left/right/jump/left+jump/
//      right+jump) looks for ANY sequence that takes it with no bump until 1.5 s after it passed Suki;
//   2. landing check: Suki teleported into the magnet's lane when it is 1 u ahead (on the ground, not blinking) and
//      then doing NOTHING for magnetAfter + 0.4 s — does a tower / log / pufferfish hit her right after the pickup?
//   3. pull geometry: every sub-step, each pulled cake is tested against tower / log boxes ("pulled through an
//      obstacle" — purely visual, cakes never collide) and its speed / time-to-catch is recorded;
//   4. cadence: play time between magnet arrivals (spawn retries can stretch the gap).
'use strict';
const fs = require('fs');
const path = require('path');
const { loadPatched } = require('./playtest');
const { cloneWorld } = require('./oracle');

const ACTS = [[0, 0], [-1, 0], [1, 0], [0, 1], [-1, 1], [1, 1]];
function keyOf(w) { const h = w.hero; return `${h.lane}|${h.x.toFixed(1)}|${h.y.toFixed(1)}|${h.queued}|${w.stats.magnets}`; }

function reachable(w0, magId, beam) {
  let frontier = [w0]; const b0 = w0.stats.bumps, m0 = w0.stats.magnets;
  for (let s = 0; s < 120; s++) {
    const next = [], seen = new Set();
    for (const w of frontier) for (const [mv, jp] of ACTS) {
      const c = cloneWorld(w); if (mv) c.move(mv); if (jp) c.jump(); c.update(0.1);
      if (c.stats.bumps > b0 || c.phase !== 'play') continue;
      const mo = c.objects.find(o => o.id === magId);
      const took = c.stats.magnets > m0;
      if (!took && (!mo || mo.z < -0.6)) continue;                       // passed it
      if (took && c._tookAt === undefined) c._tookAt = c.time;
      if (took && c.time - c._tookAt > 1.5) return { ok: true };
      const k = keyOf(c); if (seen.has(k)) continue; seen.add(k); next.push(c);
    }
    if (!next.length) return { ok: false, step: s };
    frontier = next.length > beam ? next.filter((_, i) => i % Math.ceil(next.length / beam) === 0) : next;
  }
  return { ok: false, step: 'horizon' };
}

function landing(w, mag, C) {
  const c = cloneWorld(w); c.setLane(mag.x); c.hero.y = 0; c.hero.vy = 0; c.hero.onGround = true; c.hero.invuln = 0; c.hero.buffer = 0;
  const b0 = c.stats.bumps, t0 = c.time; let first = null;
  const evs = [];
  while (c.time - t0 < 1 / Math.max(c.speed, 1) + C.magnetAfter + 0.4 && c.phase === 'play') {
    c.update(1 / 60);
    for (const e of c.drainEvents()) if (e.type === 'bump' && !first) first = { kind: e.kind, dt: +(c.time - t0).toFixed(2) };
    if (c.stats.bumps > b0) break;
  }
  return first;
}

function run(diff, seed, maxT, patch, out) {
  const SR = loadPatched(patch), C = SR.World.CONFIG;
  if (process.env.CODEFIX && !SR.World.prototype._magFixed) {   // proposed world.js fix, applied in this vm only: plan with the target speed
    const orig = SR.World.prototype._magnetSpawn; SR.World.prototype._magFixed = true;
    SR.World.prototype._magnetSpawn = function () { const s = this.speed; this.speed = Math.max(s, this._targetSpeed()); try { orig.call(this); } finally { this.speed = s; } };
  }
  const w = new SR.World({ seed, difficulty: diff });
  const bot = new SR.Bot(w, { skill: 1, seed: seed * 7 + 1 });
  const seenMag = new Set(), checked = new Set(), pullInfo = new Map();
  let t = 0, lastArr = null;
  const dt = 1 / 60;
  while (w.phase === 'play' && t < maxT) {
    bot.step(dt); w.update(dt); t += dt;
    for (const o of w.objects) {                      // pull geometry, sampled every frame (1/60 s)
      if (o.kind !== 'cake' || !o.pulled || o.state !== 'live') continue;
      let inf = pullInfo.get(o.id); if (!inf) { inf = { through: null, vmax: 0, x0: o.x }; pullInfo.set(o.id, inf); }
      const vv = Math.hypot(o.vx, o.vy, o.vs - w.speed); if (vv > inf.vmax) inf.vmax = vv;
      if (!inf.through) for (const b of w.objects) {
        if ((b.kind !== 'tower' && b.kind !== 'blocks') || b.state !== 'live') continue;
        if (Math.abs(b.x - o.x) < b.w + 0.15 && Math.abs(b.s - o.s) < b.d + 0.15 && o.y - 0.15 < b.h) { inf.through = b.kind; break; }
      }
    }
    for (const e of w.drainEvents()) {
      if (e.type === 'magnetGet') { out.arrivals.push({ diff, gap: lastArr === null ? null : +(w.playT - lastArr).toFixed(2), first: lastArr === null ? +w.playT.toFixed(2) : null }); lastArr = w.playT; }
      if (e.type === 'cake' && e.pulled) {
        const inf = pullInfo.get(e.o.id) || {};
        out.pulls.push({ diff, pullT: +e.o.pullT.toFixed(3), vmax: +(inf.vmax || 0).toFixed(2), through: inf.through || null, lanes: Math.abs((inf.x0 || 0) - w.hero.x) > 0.5 });
      }
    }
    for (const o of w.objects) {
      if (o.kind !== 'magnet' || o.state !== 'live') continue;
      if (!seenMag.has(o.id)) {
        seenMag.add(o.id);
        const r = process.env.NOREACH ? { ok: true } : reachable(cloneWorld(w), o.id, out.beam);
        // nearest obstacle in ANY lane, in s
        let near = 1e9, nearK = null; for (const b of w.objects) if (b.kind !== 'cake' && b.kind !== 'magnet' && b.state === 'live') { const d = Math.abs(b.s - o.s); if (d < near) { near = d; nearK = b.kind; } }
        out.mags.push({ diff, seed, t: +t.toFixed(2), zone: w.zone, lane: o.x, z: +o.z.toFixed(1), reachable: r.ok, near: +near.toFixed(2), nearK });
      }
      if (!process.env.NOREACH && !checked.has(o.id) && o.z < 1.0) { checked.add(o.id); const l = landing(w, o, C); out.land.push({ diff, seed, t: +t.toFixed(2), zone: w.zone, hit: l }); }
    }
  }
}

if (require.main === module) {
  const [seeds = 40, maxT = 300, pf] = process.argv.slice(2);
  const patch = pf ? JSON.parse(fs.readFileSync(pf, 'utf8')) : null;
  const res = {};
  for (const diff of ['easy', 'normal', 'hard']) {
    const out = { beam: +(process.env.BEAM || 24), mags: [], land: [], pulls: [], arrivals: [] };
    for (let s = 1; s <= +seeds; s++) run(diff, s, +maxT, patch, out);
    const q = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.floor((s.length - 1) * p)]; };
    const unreach = out.mags.filter(m => !m.reachable), lhit = out.land.filter(l => l.hit);
    const lk = {}; lhit.forEach(l => { const k = l.hit.kind + '@' + ['dawn', 'noon', 'sunset', 'night'][l.zone]; lk[k] = (lk[k] || 0) + 1; });
    const gaps = out.arrivals.map(a => a.gap).filter(g => g !== null), firsts = out.arrivals.map(a => a.first).filter(g => g !== null);
    const through = {}; out.pulls.forEach(p => { if (p.through) through[p.through] = (through[p.through] || 0) + 1; });
    res[diff] = { magnets: out.mags.length, unreachable: unreach.length, unreachList: unreach.slice(0, 10),
      landingChecks: out.land.length, landingHits: lhit.length, landingByKind: lk, landingDt: lhit.map(l => l.hit.dt).slice(0, 20),
      firstArrival: { p10: q(firsts, 0.1), p50: q(firsts, 0.5), p90: q(firsts, 0.9) }, gap: { min: q(gaps, 0), p10: q(gaps, 0.1), p50: q(gaps, 0.5), p90: q(gaps, 0.9), max: q(gaps, 1) },
      pulls: out.pulls.length, pullT: { p50: q(out.pulls.map(p => p.pullT), 0.5), p99: q(out.pulls.map(p => p.pullT), 0.99), max: q(out.pulls.map(p => p.pullT), 1) },
      relSpeedMax: q(out.pulls.map(p => p.vmax), 1), throughObstacle: through, throughPct: +(100 * out.pulls.filter(p => p.through).length / Math.max(1, out.pulls.length)).toFixed(1),
      nearestObstacle: { p10: q(out.mags.map(m => m.near), 0.1), min: q(out.mags.map(m => m.near), 0) } };
    console.log(diff, JSON.stringify(res[diff]));
  }
  fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'results', 'magnet' + (pf ? '-' + path.basename(pf, '.json') : '') + '.json'), JSON.stringify(res, null, 1));
}
module.exports = { run };
