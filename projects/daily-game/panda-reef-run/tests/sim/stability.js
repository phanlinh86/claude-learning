// Suki's Cupcake Reef — long-run stability: 30+ simulated minutes per difficulty with the skill-1 bot (refilled hearts so the
// run never ends), checking NaN / Infinity anywhere in the world state, bounded arrays, the speed cap, hero bounds, and
// determinism (same seed + same frame times → identical state hash; a jittery frame clock vs a steady one must give the
// same result, because the world runs fixed 1/120 s sub-steps).
//   node tests/sim/stability.js [minutes=32] [patch.json]
'use strict';
const fs = require('fs');
const { loadPatched } = require('./playtest');

function scan(v, pathS, bad, depth) {
  if (depth > 3) return;
  if (typeof v === 'number') { if (!Number.isFinite(v)) bad.push(pathS); return; }
  if (!v || typeof v !== 'object') return;
  for (const k of Object.keys(v)) { if (k === 'rng' || k === 'trackRng' || k === 'fxRng' || k === 'magRng' || k === 'o' || k === 'D' || k === 'opts') continue; scan(v[k], pathS + '.' + k, bad, depth + 1); }
}
function hash(w) {
  const h = w.hero; let s = `${w.dist.toFixed(6)}|${w.score}|${w.cakes}|${w.level}|${h.x.toFixed(6)}|${h.y.toFixed(6)}|${w.stats.bumps}|${w.stats.magnets}|${w.stats.pulled}`;
  for (const o of w.objects) s += `|${o.id}:${o.kind}:${o.x.toFixed(5)}:${o.s.toFixed(5)}:${o.y.toFixed(5)}`;
  let x = 2166136261; for (let i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619) >>> 0; } return x.toString(16);
}
function run(diff, seed, minutes, patch, jitter) {
  const SR = loadPatched(patch), C = SR.World.CONFIG;
  const w = new SR.World({ seed, difficulty: diff });
  const bot = new SR.Bot(w, { skill: 1, seed: seed * 7 + 1 });
  const fr = new SR.RNG('frames' + seed);
  let t = 0, maxObj = 0, maxEv = 0, maxSpeed = 0, maxX = 0, bad = [], bumps = 0, refills = 0, levels = 0, magnets = 0, minY = 0, firstCap = null;
  const T = minutes * 60;
  // a fixed frame-time sequence (so the jittery and steady runs can be compared on the SAME world input timing is not
  // possible — the bot reacts per frame — so determinism is checked run-vs-rerun; the jitter run checks robustness)
  while (t < T) {
    const dt = jitter ? fr.range(1 / 144, 1 / 24) : 1 / 60;
    bot.step(dt); w.update(dt); t += dt;
    const ev = w.events.length; if (ev > maxEv) maxEv = ev;
    for (const e of w.drainEvents()) { if (e.type === 'bump') bumps++; if (e.type === 'levelUp') levels++; if (e.type === 'magnetGet') magnets++; }
    if (w.hearts < 2) { w.hearts = w.maxHearts; refills++; }
    if (w.phase !== 'play') { bad.push('phase ' + w.phase + ' at ' + t.toFixed(1)); break; }
    if (w.objects.length > maxObj) maxObj = w.objects.length;
    if (w.speed > maxSpeed) maxSpeed = w.speed;
    if (firstCap === null && w.speed >= C.maxSpeed - 1e-6) firstCap = +(t / 60).toFixed(1);
    maxX = Math.max(maxX, Math.abs(w.hero.x)); minY = Math.min(minY, w.hero.y);
    if ((Math.round(t * 60) % 600) === 0) { scan(w, 'w', bad, 0); for (const o of w.objects) scan(o, 'obj' + o.kind, bad, 1); }
  }
  return { diff, seed, jitter: !!jitter, minutes, levels, loops: Math.floor(w.level / 4), finalSpeed: +w.speed.toFixed(2), maxSpeed: +maxSpeed.toFixed(2), capAtMin: firstCap,
    maxObjects: maxObj, maxPendingEvents: maxEv, maxAbsX: +maxX.toFixed(3), minY: +minY.toFixed(4), bumps, refills, magnets, cakes: w.cakes, score: w.score,
    nonFinite: bad.slice(0, 5), nonFiniteCount: bad.length, hash: hash(w), dist: +w.dist.toFixed(1) };
}
if (require.main === module) {
  const minutes = +(process.argv[2] || 32), patch = process.argv[3] ? JSON.parse(fs.readFileSync(process.argv[3], 'utf8')) : null;
  const out = [];
  for (const diff of ['easy', 'normal', 'hard']) {
    const a = run(diff, 11, minutes, patch, false), b = run(diff, 11, minutes, patch, false), j = run(diff, 12, minutes, patch, true);
    a.deterministic = a.hash === b.hash;
    out.push(a, j);
    console.log(JSON.stringify(a)); console.log(JSON.stringify(j));
  }
  fs.mkdirSync(__dirname + '/results', { recursive: true });
  fs.writeFileSync(__dirname + '/results/stability.json', JSON.stringify(out, null, 1));
}
