// Analyse ft_capture output: answer-colour contrast per mood (crate face/top vs the background ring, vs Momo's fur/overalls,
// closest answer pair incl. deutan/protan), night must not darken crates, and layout flags (carrot / cloud / tallest tower /
// sun / trolley / robin under the bubble or HUD, Momo over crates at the apex, paws reach the carrot, bubble overflow).
//   VQA_OUT=docs/reports/visual node tests/visual/ft_analyze.js   → $VQA_OUT/analysis.md
const fs = require('fs'), path = require('path');
const { lab, de00, lin } = require('./colour');
const OUT = process.env.VQA_OUT || path.join(__dirname, '..', '..', 'docs', 'reports', 'visual');
const rd = f => fs.existsSync(f) ? fs.readFileSync(f, 'utf8').trim().split('\n').filter(Boolean).map(JSON.parse) : [];
const Y = c => { const l = lin(c); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const ratio = (a, b) => { const A = Y(a), B = Y(b); return (Math.max(A, B) + 0.05) / (Math.min(A, B) + 0.05); };
const hx = c => c ? '#' + c.map(v => v.toString(16).padStart(2, '0')).join('') : '-';
const lines = [], P = s => { lines.push(s); console.log(s); }, R = Math.round;
const C = rd(path.join(OUT, 'contrast', 'contrast.jsonl'));
P('## Contrast: crate (face / top) vs the background ring around it, and vs Momo');
const byCol = {};
for (const r of C) {
  P(`\n### ${r.dev} · ${r.mood}  (Momo fur ${hx(r.momo.fur)}, overalls ${hx(r.momo.overalls)})`);
  P('| colour | face | top | bg | WCAG face/bg | ΔE00 face/bg | ΔE00 top/bg | ΔE00 face/fur | ΔE00 face/overalls |'); P('|---|---|---|---|---|---|---|---|---|');
  const cols = Object.keys(r.out);
  for (const c of cols) { const o = r.out[c];
    (byCol[r.dev + c] = byCol[r.dev + c] || {})[r.mood] = o.face;
    P(`| ${c} | ${hx(o.face)} | ${hx(o.top)} | ${hx(o.bg)} | ${ratio(o.face, o.bg).toFixed(2)} | ${de00(lab(o.face), lab(o.bg)).toFixed(1)} | ${de00(lab(o.top), lab(o.bg)).toFixed(1)} | ${de00(lab(o.face), lab(r.momo.fur)).toFixed(1)} | ${de00(lab(o.face), lab(r.momo.overalls)).toFixed(1)} |`); }
  for (const sim of [null, 'deut', 'prot']) {
    let worst = [1e9]; const cs = cols.filter(c => c !== 'pine');
    for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
      const d = de00(lab(r.out[cs[i]].face, sim), lab(r.out[cs[j]].face, sim)); if (d < worst[0]) worst = [d, cs[i], cs[j]]; }
    P(`closest answer pair (${sim || 'normal'}): ${worst[1]}/${worst[2]} ΔE00 ${worst[0].toFixed(1)}`);
  }
}
P('\n## Night vs morning crate face (ΔE00; > 3 = night darkens the crates)');
for (const k of Object.keys(byCol)) { const m = byCol[k]; if (m.morning && m.night) P(`- ${k}: morning ${hx(m.morning)} night ${hx(m.night)} ΔE00 ${de00(lab(m.morning), lab(m.night)).toFixed(1)}`); }

const hit = (a, b) => a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
P('\n## Layout flags (logical px)');
const files = ['screens/screens.jsonl', 'screens/nonotch.jsonl', 'moods/moods.jsonl', 'topics/topics.jsonl'];
for (const f of files) for (const r of rd(path.join(OUT, f))) {
  const g = r.g; if (!g) continue;
  const flags = [];
  if (g.bubbleOverflow && (g.bubbleOverflow[0] > 1 || g.bubbleOverflow[1] > 1)) flags.push('bubble overflow ' + g.bubbleOverflow);
  const hud = g.hud && { x: g.hud.x - 4, y: 0, w: g.hud.w + 8, h: g.hud.y + g.hud.h + 4 };
  const bb = g.bubble;
  if (g.cloud) { const c = { x: g.cloud.x - 80 * g.cloud.s, y: g.cloud.y - 30 * g.cloud.s, w: 160 * g.cloud.s, h: 110 * g.cloud.s };
    if (hit(c, bb)) flags.push(`cloud under bubble (cloud top ${R(c.y)}, bubble bottom ${R(bb.y + bb.h)})`); if (hit(c, hud)) flags.push('cloud under HUD'); }
  if (g.carrot) { const c = { x: g.carrot.x - 32, y: g.carrot.y - 72, w: 64, h: 72 };
    if (hit(c, bb)) flags.push(`carrot under bubble (carrot top ${R(c.y)}, bubble bottom ${R(bb.y + bb.h)})`);
    if (hit(c, hud)) flags.push(`carrot under HUD (top ${R(c.y)}, HUD bottom ${R(hud.h)})`); }
  for (let i = 0; i < (g.tower || []).length; i++) { const b = g.tower[i]; if (!b || b.alpha === 0) continue; const box = { x: b.x - b.bw / 2, y: b.y - b.bh / 2, w: b.bw, h: b.bh };
    if (hit(box, bb)) flags.push(`crate ${i + 1} under bubble`); if (hit(box, hud)) flags.push(`crate ${i + 1} under HUD`); }
  for (const p of g.lift || []) { const box = { x: p.x - p.bw / 2, y: p.y - p.bh / 2, w: p.bw, h: p.bh };
    if (hit(box, bb)) flags.push(`hoisted crate under bubble`); if (hit(box, hud)) flags.push('hoisted crate under HUD'); }
  if (g.hoist && g.hoist.beam && bb) { const by = g.hoist.beam.y;
    if (by > bb.y && by < bb.y + bb.h + 10 && g.hoist.x > bb.x && g.hoist.x < bb.x + bb.w) flags.push(`beam y ${R(by)} behind bubble (bubble ${R(bb.y)}–${R(bb.y + bb.h)}); trolley at x ${R(g.hoist.x)} hidden`); }
  if (g.bird && (g.bird.state === 'sit')) { const k = { x: g.bird.x - 48, y: g.bird.y - 40, w: 96, h: 80 }; if (hit(k, bb)) flags.push('robin under bubble'); if (hit(k, hud)) flags.push('robin under HUD'); }
  if (g.jump && g.jump.state === 'air' && g.paw && g.carrot) flags.push(`apex: paw (${R(g.paw.x)},${R(g.paw.y)}) carrot (${R(g.carrot.x)},${R(g.carrot.y)}); tower left ${R(g.towerTop.x - g.LW / 2)}; feet x ${R(g.momo.x + g.jump.dx)}; momo top ${R(g.momo.y + g.jump.dy - g.momo.h)}`);
  for (const p of g.pieces || []) { if (p.state !== 'rest') continue;
    if (p.x - p.bw / 2 < g.ins.left || p.x + p.bw / 2 > g.W - g.ins.right || p.y + p.bh / 2 > g.H - g.ins.bottom) flags.push(`piece ${p.id} outside safe area (${R(p.x)},${R(p.y)})`); }
  if (flags.length) P(`- ${r.tag} ${r.screen || ''}: ${[...new Set(flags)].join('; ')}`);
}
fs.writeFileSync(path.join(OUT, 'analysis.md'), lines.join('\n') + '\n');
