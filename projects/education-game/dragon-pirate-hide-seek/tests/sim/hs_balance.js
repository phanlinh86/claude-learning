#!/usr/bin/env node
// Kai's Pirate Island Hide & Seek — answer BALANCE inside real sessions (report-only; never edits game/js).
//   node tests/sim/hs_balance.js [--n 400] [--ages 3,4,5,6,7] [--model bot0.8] [--config '{…}']
// Unlike content_stats.js (one topic at a time) this plays whole sessions through PK.World (topic rotation, surprise rounds,
// swaps) and counts, per age: chapter topics, answer values per clue kind (hat/flag colours, sign counts, badge values,
// size animal, ears/animals), which friend animal IS the answer vs merely appears (monkey / parrot / goat included),
// hiding-place kinds, answer slot by place count, surprise kinds, identical rounds and repeated answer values in a row.
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const HR = require('./hs_rules');
const PK = L.PK;
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 400), config = JSON.parse(get('config', '{}')), MODEL = get('model', 'bot0.8'), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const VPS = Object.keys(L.VIEWPORTS);
const inc = (o, k, v) => { o[k] = (o[k] || 0) + (v || 1); };
function dist(o) {
  const e = Object.entries(o).sort((a, b) => b[1] - a[1]), t = e.reduce((s, x) => s + x[1], 0);
  return { t, n: e.length, ratio: e.length ? e[0][1] / e[e.length - 1][1] : 0, str: e.map(([k, v]) => `${k} ${(100 * v / t).toFixed(0)}`).join(' · ') };
}

let md = `## Answer balance in real sessions — ${N} sessions per age (${MODEL})${Object.keys(config).length ? ' · config ' + JSON.stringify(config) : ''}\n`;
const t0 = Date.now();
for (const age of AGES) {
  const C = { topic: {}, ansFriend: {}, friend: {}, spot: {}, surprise: {}, sameRound: 0, rounds: 0, sameAnsRow: 0, asks: 0, byKind: {}, slot: {}, talkAns: {} };
  for (let k = 0; k < N; k++) {
    const vp = L.VIEWPORTS[VPS[k % VPS.length]];
    const w = new PK.World({ seed: 70000 + k * 61 + age, age, lang: k % 2 ? 'vi' : 'en', config });
    w.setViewport(vp.W, vp.H, vp.ins);
    const d = HR.makeModel(MODEL, w, age, 70000 + k * 61 + age + 1);
    w.newSession();
    let t = 0, sigs = new Set(), last = null;
    while (w.state !== 'sessionDone' && t < 1500) {
      d.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) {
        if (e.type === 'level') { inc(C.topic, e.topic); sigs = new Set(); }
        if (e.type === 'round') {
          C.rounds++; if (e.surprise) inc(C.surprise, e.surprise);
          const r = w.cur;
          for (const p of r.places) { inc(C.friend, p.friend); }
          for (const p of w.places) inc(C.spot, p.kind);
          const sig = r.topic + '|' + r.places.map(p => p.friend + ':' + PK.Content.clueKey(p.clue)).sort().join(',');
          if (sigs.has(sig)) C.sameRound++; sigs.add(sig);
        }
        if (e.type === 'ask') {
          C.asks++;
          const f = w.friendById(e.friendId), cl = f.clue, key = PK.Content.clueKey(cl);
          inc(C.ansFriend, f.animal || f.kind || (w.cur.places.find(p => p.clue === cl) || {}).friend || '?');
          const kind = w.topic + '/' + cl.kind;
          C.byKind[kind] = C.byKind[kind] || {};
          inc(C.byKind[kind], cl.kind === 'size' ? cl.size + ' ' + cl.animal : String(cl.kind === 'hat' ? cl.color || cl.value : cl.value));
          if (key === last && e.promptKey !== 'p.countUp') C.sameAnsRow++; last = key;
          const ps = w.places.filter(p => !p.leaving).sort((p, q) => p.x - q.x);
          inc(C.slot, ps.length + ':' + ps.indexOf(w.placeById(e.answerId)));
        }
        if (e.type === 'talk' && w.talk) { const a = w.talk.choices.find(c => c.id === w.talk.answerId); inc(C.talkAns, w.topic + ':' + a.value); }
      }
    }
  }
  md += `\n### Age ${age} — ${C.rounds} rounds, ${C.asks} asks\n\n`;
  md += `- **chapter topics**: ${dist(C.topic).str}\n`;
  const af = dist(C.ansFriend), fr = dist(C.friend);
  md += `- **answer friend** (max/min ${af.ratio.toFixed(2)}): ${af.str}\n- **friends appearing** (max/min ${fr.ratio.toFixed(2)}): ${fr.str}\n`;
  md += `- **hiding places**: ${dist(C.spot).str}\n- **surprise**: ${dist(C.surprise).str}\n`;
  md += `- identical rounds in a chapter: ${C.sameRound}/${C.rounds} · same answer value twice in a row (incl. across rounds, not countUp): ${C.sameAnsRow} (${(100 * C.sameAnsRow / C.asks).toFixed(1)} %)\n`;
  for (const n of [2, 3, 4, 5, 6]) { const a = []; for (let i = 0; i < n; i++) a.push(C.slot[n + ':' + i] || 0); const s = a.reduce((x, y) => x + y, 0); if (s) md += `- answer slot L→R with ${n} places (n=${s}): ${a.map(x => (100 * x / s).toFixed(0)).join('/')}\n`; }
  md += '\n| topic / clue | values | max/min | distribution % |\n|---|---|---|---|\n';
  for (const [k, o] of Object.entries(C.byKind).sort()) { const ds = dist(o); md += `| ${k} | ${ds.n} | ${ds.ratio.toFixed(2)} | ${ds.str} |\n`; }
  const ta = dist(C.talkAns); md += `\nTalk answers (${ta.t}, ${ta.n} values, max/min ${ta.ratio.toFixed(2)}): ${ta.str}\n`;
}
md += `\n_${((Date.now() - t0) / 1000).toFixed(0)} s wall_\n`;
fs.mkdirSync(path.join(__dirname, 'out'), { recursive: true });
fs.writeFileSync(path.join(__dirname, 'out', 'hs_balance.md'), md);
console.log(md);
