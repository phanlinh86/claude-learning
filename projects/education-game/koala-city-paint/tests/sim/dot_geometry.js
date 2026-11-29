#!/usr/bin/env node
// Kiki Paints the City — paint-dot tap geometry (report-only). For every 'parts' template: does a tap anywhere on the 24-px
// paint dot hit the dotted part, and how much of each part (its own hit shape) is "stolen" by a smaller overlapping part?
// Also: the share of the board (600×400) that is empty (no part within hitPad) = taps that only count toward hint / assist.
//   node tests/sim/dot_geometry.js
'use strict';
const L = require('./lib'), KC = L.KC, P = KC.Pictures;
const pad = KC.CONFIG.hitPad, rows = [];
for (const id of P.list('parts')) {
  const pic = P.build(id, {});
  let empty = 0, tot = 0;
  for (let y = 2; y < 400; y += 4) for (let x = 2; x < 600; x += 4) { tot++; if (!P.hit(pic, x, y, pad)) empty++; }
  for (const p of pic.parts.filter(q => q.role === 'part')) {
    let dotMiss = 0, dotN = 0;
    for (let a = 0; a < 24; a++) for (const rr of [6, 12, 18, 24]) { dotN++; const x = p.cx + rr * Math.cos(a / 24 * 2 * Math.PI), y = p.cy + rr * Math.sin(a / 24 * 2 * Math.PI); if (P.hit(pic, x, y, pad) !== p.id) dotMiss++; }
    let own = 0, stolen = 0; const by = {};
    const solo = { parts: [p] };
    for (let y = 2; y < 400; y += 4) for (let x = 2; x < 600; x += 4) if (P.hit(solo, x, y, 0) === p.id) { own++; const h = P.hit(pic, x, y, 0); if (h !== p.id) { stolen++; by[h] = (by[h] || 0) + 1; } }
    rows.push({ id, part: p.id, name: p.nameValue, dotMiss: dotMiss / dotN * 100, stolen: stolen / Math.max(1, own) * 100, by: Object.keys(by).join(','), empty: empty / tot * 100 });
  }
}
console.log('| template | part | dot taps missing the part % | own hit area owned by a smaller part % (by) | empty board % |\n|---|---|---|---|---|');
for (const r of rows) console.log(`| ${r.id} | ${r.part} (${r.name}) | ${r.dotMiss.toFixed(1)} | ${r.stolen.toFixed(1)}${r.by ? ' (' + r.by + ')' : ''} | ${r.empty.toFixed(0)} |`);
