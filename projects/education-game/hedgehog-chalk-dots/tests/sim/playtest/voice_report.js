#!/usr/bin/env node
// Voice pacing report for tests/sim/playtest/out/voice_<tag>.json (tests/sim/playtest/voice.js: virtual clock + fake TTS at
// ≈ 15 chars/s). Per session: utterances / min (mean and the busiest 60 s), speech share, lines cut (and by what), lines that
// waited > 1.5 s in the queue, lines shown but never spoken, the count word heard in seq rounds (all / the last one), the
// reveal line naming the picture (spoken / heard fully / lag), the longest silent stretch while a round is on.
//   node tests/sim/playtest/voice_report.js <tag>
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
global.window = global;
for (const f of ['rng.js', 'i18n.js']) vm.runInThisContext(fs.readFileSync(path.join(__dirname, '../../../game/js', f), 'utf8'));
const I = global.TC.I18N;
const tag = process.argv[2] || 'pt';
const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'voice_' + tag + '.json'), 'utf8'));
const heard = u => u && (u.how === 'end' || (u.end != null && (u.end - u.start) / u.dur > 0.85));
const rows = [], cutTexts = {};
for (const s of data) {
  const U = s.ulog, ev = s.ev;
  if (!U.length || !ev.length) { rows.push(`| ${s.age} ${s.lang} | no speech (ok=${s.ok}, errors ${s.errors.length}) |`); continue; }
  const t0 = ev[0].v, t1 = ev[ev.length - 1].v, min = (t1 - t0) / 60000;
  const speech = U.reduce((a, u) => a + ((u.end != null ? u.end : u.start + u.dur) - u.start), 0) / 1000;
  let peak = 0; for (const u of U) peak = Math.max(peak, U.filter(x => x.q >= u.q && x.q < u.q + 60000).length);
  const cut = U.filter(u => u.how === 'cut');
  cut.forEach(u => { const k = u.text.slice(0, 30); cutTexts[k] = (cutTexts[k] || 0) + 1; });
  const waited = U.filter(u => u.start - u.q > 1500).length;
  // match every logged line (TC.Voice.log, written when main.js asks to speak) to the utterance that voiced it (the Voice
  // queue may start it later; MAXQ / stale rules may drop it): normalized text, in order, within 15 s
  const norm = t => String(t).toLowerCase().replace(/tô bi/g, 'tobi').replace(/[^\p{L}\p{N} ]/gu, '').trim();
  const LG = s.log, off = LG.length ? LG[0].t - U[0].q : 0, used = new Set();
  let dropped = 0;
  for (const l of LG) {
    l.v = l.t - off; const n = norm(l.text);
    l.u = U.find(x => !used.has(x) && x.q >= l.v - 60 && x.q <= l.v + 15000 && (norm(x.text) === n || norm(x.text).includes(n.slice(0, 12)) || n.includes(norm(x.text).slice(0, 12)))) || null;
    if (l.u) used.add(l.u); else dropped++;
  }
  // count words (seq connects): the line logged at the connect
  const seqC = ev.filter(e => e.type === 'connect' && e.mode === 'seq');
  let cwH = 0, cwN = 0, lastH = 0, lastN = 0;
  for (const c of seqC) {
    const l = LG.find(x => Math.abs(x.v - c.v) < 60), u = l && l.u;
    cwN++; if (heard(u)) cwH++;
    if (c.last) { lastN++; if (heard(u)) lastH++; }
  }
  // reveal line names the picture
  const rev = ev.filter(e => e.type === 'reveal');
  let rN = 0, rSpoken = 0, rHeard = 0; const lag = [];
  for (const r of rev) {
    rN++;
    const nm = I.name(s.lang, 'pic', r.name);
    const u = U.find(x => x.q >= r.v - 20 && x.q <= r.v + 4000 && x.text.toLowerCase().includes(String(nm).toLowerCase()));
    if (u) { rSpoken++; lag.push((u.start - r.v) / 1000); if (heard(u)) rHeard++; }
  }
  // the longest silence while a round runs (enter / draw), and silences > 12 s
  const rounds = []; let r0 = null;
  for (const e of ev) { if (e.type === 'round') r0 = e.v; if (e.type === 'roundDone' && r0 != null) { rounds.push([r0, e.v]); r0 = null; } }
  let maxSil = 0, sil12 = 0;
  for (const [a, b] of rounds) {
    let t = a;
    const us = U.filter(u => u.start < b && (u.end || u.start + u.dur) > a).sort((x, y) => x.start - y.start);
    for (const u of us) { const g = (u.start - t) / 1000; if (g > maxSil) maxSil = g; if (g > 12) sil12++; t = Math.max(t, u.end || u.start + u.dur); }
    const g = (b - t) / 1000; if (g > maxSil) maxSil = g;
  }
  rows.push(`| ${s.age} ${s.lang} | ${min.toFixed(1)} | ${(U.length / min).toFixed(1)} (peak ${peak}) | ${(speech / (min * 60) * 100).toFixed(0)} | ${cut.length} (${(cut.length / U.length * 100).toFixed(0)} %) | ${waited} · dropped ${dropped} | ${cwN ? (cwH / cwN * 100).toFixed(0) : '–'} % of ${cwN} (last ${lastN ? (lastH / lastN * 100).toFixed(0) : '–'} %) | ${rSpoken}/${rN} spoken, ${rHeard} fully, lag ${lag.length ? (lag.reduce((a, b) => a + b, 0) / lag.length).toFixed(2) : '–'} s | ${maxSil.toFixed(1)} s (${sil12} > 12 s) | ${s.errors.length} |`);
}
console.log('| age lang | min | lines/min (busiest 60 s) | speech % | cut lines | waited > 1.5 s · logged, never spoken | seq count word heard | reveal names the picture | longest silence in a round | errors |');
console.log('|---|---|---|---|---|---|---|---|---|---|');
console.log(rows.join('\n'));
console.log('\nMost cut lines: ' + Object.entries(cutTexts).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => `${n}× "${k}…"`).join('; '));
