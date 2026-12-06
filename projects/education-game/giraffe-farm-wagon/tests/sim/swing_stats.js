#!/usr/bin/env node
// Nana's Hay Wagon Puzzle — hay-wagon wobble playtest (report-only; never edits game/js).
//   node tests/sim/swing_stats.js [--n 40] [--ages 3,4,5] [--lag 0.2] [--config '{…}'] [--model typical]
// A typical child plays N sessions. Every frame, per mood (0 sunny, 1 breezy, 2 rain, 3 rainbow), for the STANDING pieces (in the hay):
//  * |θ| p50 / p95 / max, how far the centre moved in the last `lag` s (reaction lag of a child's eye → finger);
//  * "lagged grab": a press at where the piece was `lag` s ago (± the child's 22 px finger jitter) → hits it / another piece / nothing;
//  * overlap: two standing pieces on the same train whose rotated boxes intersect (SAT), share of frames + max depth (px).
// Plus per session: plants (flowers), surprises, back-in-the-hay (peg) events.
'use strict';
const L = require('./lib');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 40), AGES = get('ages', '3,4,5').split(',').map(Number), LAG = +get('lag', 0.2), config = JSON.parse(get('config', '{}'));
const MODEL = get('model', 'typical');
const VPS = Object.keys(L.VIEWPORTS);
const DT = 1 / 30, LAGF = Math.round(LAG / DT);

function corners(p) {
  const w = (p.boxW || p.size) * (p.sx || 1) / 2, h = (p.boxH || p.size) * (p.sy || 1) / 2, c = Math.cos(p.rot), s = Math.sin(p.rot);
  return [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => [p.x + x * c - y * s, p.y + x * s + y * c]);
}
/** SAT overlap depth of two convex quads (0 = apart). */
function overlap(A, B) {
  let depth = 1e9;
  for (const P of [A, B]) for (let i = 0; i < 4; i++) {
    const a = P[i], b = P[(i + 1) % 4], nx = -(b[1] - a[1]), ny = b[0] - a[0], l = Math.hypot(nx, ny) || 1;
    const pa = A.map(q => (q[0] * nx + q[1] * ny) / l), pb = B.map(q => (q[0] * nx + q[1] * ny) / l);
    const d = Math.min(Math.max(...pa), Math.max(...pb)) - Math.max(Math.min(...pa), Math.min(...pb));
    if (d <= 0) return 0; depth = Math.min(depth, d);
  }
  return depth;
}

const rows = [];
for (const age of AGES) {
  const M = [0, 1, 2, 3].map(() => ({ th: [], mv: [], tries: 0, hit: 0, other: 0, none: 0, frames: 0, ovF: 0, ovMax: 0, pairF: 0 }));
  const S = { plants: [], surprise: [], peg: 0, drip: 0, rounds: 0, rainR: 0, r4: 0, chaps: 0, maxFlowers: 0, flowerOver: 0 };
  for (let i = 0; i < N; i++) {
    const w = L.mkWorld({ age, lang: i % 2 ? 'vi' : 'en', vp: VPS[i % VPS.length], seed: 9100 + i * 53 + age, config });
    const kid = L.makeModel(MODEL, w, age, 9101 + i * 53 + age);
    w.newSession();
    const hist = new Map();   // id → ring of {x, y}
    let plants = 0, surp = 0, frame = 0;
    for (let t = 0; t < 1800 && w.state !== 'sessionDone'; t += DT, frame++) {
      kid.step(DT); w.update(DT);
      for (const e of w.drainEvents()) {
        kid.onEvent(e);
        if (e.type === 'plant') plants++;
        if (e.type === 'chick' || e.type === 'bubbles') surp++;
        if (e.type === 'peg') S.peg++;
        if (e.type === 'drip') S.drip++;
        if (e.type === 'round') { S.rounds++; if (w.weather === 2) S.rainR++; }
        if (e.type === 'levelDone') { S.chaps++; if (w.round >= 3 || w.roundsPerLevel >= 4) { /* counted below */ } }
        if (e.type === 'roundDone' && e.round === 3) S.r4++;
      }
      S.maxFlowers = Math.max(S.maxFlowers, (w.flowers || []).length);
      const m = M[((w.weather | 0) % 4 + 4) % 4];
      const hang = w.state === 'round' && w.phase === 'play' ? w.pieces.filter(p => p.state === 'rest') : [];
      for (const p of hang) {
        let h = hist.get(p.id); if (!h) hist.set(p.id, h = []);
        h.push({ x: p.x, y: p.y, f: frame }); if (h.length > LAGF + 1) h.shift();
        m.th.push(Math.abs(p.th));
        if (h.length === LAGF + 1 && h[0].f === frame - LAGF) {
          const o = h[0]; m.mv.push(Math.hypot(p.x - o.x, p.y - o.y));
          if (frame % 6 === 0) {   // sample a lagged press (pure geometry, the world is not touched)
            m.tries++;
            const jx = (Math.random() * 2 - 1) * 22, jy = (Math.random() * 2 - 1) * 22, x = o.x + jx, y = o.y + jy;
            const got = w._pieceAt(x, y);
            if (got === p) m.hit++; else if (got) m.other++; else m.none++;
          }
        }
      }
      for (const id of [...hist.keys()]) if (!hang.some(p => p.id === id)) hist.delete(id);
      if (hang.length) {
        m.frames++;
        const C = hang.map(corners); let any = 0;
        for (let a = 0; a < hang.length; a++) for (let b = a + 1; b < hang.length; b++) {
          if (hang[a].row !== hang[b].row) continue;
          m.pairF++;
          const d = overlap(C[a], C[b]); if (d > 0) { any = 1; m.ovMax = Math.max(m.ovMax, d); }
        }
        m.ovF += any;
      }
    }
    S.plants.push(plants); S.surprise.push(surp);
  }
  for (let k = 0; k < 4; k++) {
    const m = M[k];
    rows.push(`| ${age} | ${['sunny', 'breezy', 'rain', 'rainbow'][k]} | ${(L.pct(m.th, 0.5) * 57.3).toFixed(1)} / ${(L.pct(m.th, 0.95) * 57.3).toFixed(1)} / ${(m.th.reduce((a, b) => (b > a ? b : a), 0) * 57.3).toFixed(1)} | ${L.pct(m.mv, 0.5).toFixed(1)} / ${L.pct(m.mv, 0.95).toFixed(1)} | ${m.tries} | ${(m.hit / Math.max(1, m.tries) * 100).toFixed(1)} / ${(m.other / Math.max(1, m.tries) * 100).toFixed(1)} / ${(m.none / Math.max(1, m.tries) * 100).toFixed(1)} | ${(m.ovF / Math.max(1, m.frames) * 100).toFixed(2)} (max ${m.ovMax.toFixed(1)} px) |`);
  }
  rows.push(`| ${age} | session | plants ${L.mean(S.plants).toFixed(1)} (max ${Math.max(...S.plants)}, flowers max ${S.maxFlowers}) · surprises ${L.mean(S.surprise).toFixed(2)} · chapters reaching round 4 ${(S.r4 / Math.max(1, S.chaps) * 100).toFixed(1)} % · peg-backs/round ${(S.peg / S.rounds).toFixed(2)} · drips/rain round ${(S.drip / Math.max(1, S.rainR)).toFixed(1)} | | | | | |`);
}
console.log(`# swing_stats ${MODEL} n=${N} lag ${LAG}s config ${JSON.stringify(config)}\n\n| age | mood | |θ| deg p50 / p95 / max | centre moved in ${LAG}s px p50 / p95 | lagged presses | hit it / other piece / nothing % | frames with an overlap on one rope % |\n|---|---|---|---|---|---|---|\n` + rows.join('\n'));
