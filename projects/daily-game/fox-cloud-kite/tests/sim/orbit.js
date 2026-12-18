#!/usr/bin/env node
// Fen's Kite Kingdom — "finger on the gem" probe (touch steering = setTarget on the gem itself).
// For every difficulty × level × lap: one gem, Fen starts at a random spot/heading, the finger holds the gem
// exactly where it is NOW (the most natural thing a child does; the wind keeps blowing, so the gem drifts away from
// the finger a little). Measures how often she never gets it (orbits it).
//   node tests/sim/orbit.js [N]        VARIANTS=file.json → {label: {diff: overrides}}
'use strict';
const fs = require('fs');
const { load } = require('../unit/load');
const FK = load(['rng.js', 'world.js']);
const N = +process.argv[2] || 400;
const variants = Object.assign({ current: {} }, process.env.VARIANTS ? JSON.parse(fs.readFileSync(process.env.VARIANTS, 'utf8')) : {});
const rows = [];
for (const label in variants) for (const diff of ['easy', 'normal', 'hard']) {
  if (label !== 'current' && !variants[label][diff]) continue;
  for (const place of ['open', 'bank']) for (const lap of [0, 1, 2, 3]) for (const lv of [0, 3]) {
    const cfg = Object.assign({}, FK.DIFFICULTY[diff], (variants[label] || {})[diff] || {}, { notesOnField: 0 });
    let miss = 0, times = [];
    const rng = new FK.RNG(123);
    for (let k = 0; k < N; k++) {
      const w = new FK.World({ seed: 77 + k, config: cfg });
      w.setArena(28, 76, 932, 516, []);
      w.reset(); w.startLevel(lv + 4 * lap);
      while (w.state !== 'playing') w.update(1 / 60);
      w.notes.length = 0;
      const s = w.hero, A = w.arena;
      // gem somewhere in the open sky (spawn margin), Fen 40–220 px away with any heading
      let sx = rng.range(A.x0 + 60, A.x1 - 60), sy = rng.range(A.y0 + 60, A.y1 - 60);
      if (place === 'bank') {                     // 40–80 px from one bank (spawnEdge is 40): legal spawn spots
        const side = rng.int(0, 3), e = rng.range(40, 80);
        if (side === 0) sx = A.x0 + e; else if (side === 1) sx = A.x1 - e; else if (side === 2) sy = A.y0 + e; else sy = A.y1 - e;
      }
      const a = rng.range(0, Math.PI * 2), d = rng.range(40, 220);
      s.x = Math.min(A.x1 - 20, Math.max(A.x0 + 20, sx + Math.cos(a) * d)); s.y = Math.min(A.y1 - 20, Math.max(A.y0 + 20, sy + Math.sin(a) * d));
      s.heading = rng.range(-Math.PI, Math.PI); s.speed = w._baseSpeed;
      w.notes.push({ id: 9999, x: sx, y: sy, kind: 0, worth: 1, t: 1, state: 'idle', life: 0, vx: 0, vy: 0, z: 0, vz: 0, heading: 0, _px: sx, _py: sy });
      let t = 0, got = false;
      while (t < 10) {
        w.setTarget(sx, sy); w.update(1 / 60); t += 1 / 60;
        if (!w.notes.some(n => n.id === 9999)) { got = true; break; }
      }
      if (got) times.push(t); else miss++;
    }
    times.sort((x, y) => x - y);
    const v = Math.min(cfg.speedMax || FK.CONFIG.speedMax, ((cfg.speed0 || FK.CONFIG.speed0) + (cfg.speedPerBiome || FK.CONFIG.speedPerBiome) * lv) * Math.pow(cfg.speedLapMul || FK.CONFIG.speedLapMul, lap));
    const tr = cfg.turnRate || FK.CONFIG.turnRate, td = cfg.targetDead || FK.CONFIG.targetDead;
    rows.push(`| ${label} | ${diff} | ${place} | lap ${lap + 1} level ${lv + 1} | ${v.toFixed(0)} | ${(v / tr).toFixed(0)} / ${td} | ${(100 * miss / N).toFixed(1)} % | ${times.length ? times[times.length >> 1].toFixed(2) : '–'} / ${times.length ? times[Math.floor(times.length * 0.9)].toFixed(2) : '–'} |`);
  }
}
const md = `# Finger-on-the-gem probe (${N} starts per row, 10 s limit)\n\n| Variant | Diff | Gem | Level | Speed px/s (no tail) | Turn radius / targetDead px | Never reached in 10 s | Reach s p50 / p90 |\n|---|---|---|---|---|---|---|---|\n` + rows.join('\n') + '\n';
fs.mkdirSync(__dirname + '/results', { recursive: true });
fs.writeFileSync(__dirname + '/results/orbit' + (process.env.VARIANTS ? '-variants' : '') + '.md', md);
console.log(md);
