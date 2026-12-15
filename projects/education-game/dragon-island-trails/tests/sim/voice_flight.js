#!/usr/bin/env node
// Bon's Treasure Trails — voice pacing around Bon's flight and the round-end loop (report-only). Reads tests/sim/out/voice_<tag>.json
// from hs_voice_browser.js (virtual clock + fake iOS-like speechSynthesis) and classifies every line Bon was ASKED to say by the
// game event that triggered it (same virtual ms ± 40): ask (prompt), count (count word), countDone, splash (the loop praise),
// roundDone (praise), traceDone, wrong, hint, idle, … For each class: asked, spoken, heard fully (≥ 90 % of its duration), cut
// (by what: the next line's interrupt), dropped (queued but never spoken: MAXQ / stale), mean wait in the queue.
// Also: speech overlap is impossible (one synth) — "overlap" = a line had to WAIT > 0.3 s behind another one.
//   node tests/sim/voice_flight.js <tag> [<tag2> …]
'use strict';
const fs = require('fs'), path = require('path');
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0);
const tok = x => new Set(String(x).toLowerCase().replace(/[.,!?;:’'"“”—–\-]/g, ' ').split(/\s+/).filter(Boolean));
const sim = (a, b) => { const A = tok(a), B = tok(b); let n = 0; for (const x of A) if (B.has(x)) n++; return n / Math.max(1, Math.min(A.size, B.size)); };
// events are stamped one virtual frame (STEP 100 ms) after the line main.js logs for them: the trigger = the nearest
// meaningful event within [−110, +160] ms of the line
const NOISE = new Set(['bonFly', 'sprout', 'traceProgress', 'pathPop', 'tracePause', 'offPath', 'strokeDone', 'fly', 'molehill', 'bloom', 'pond', 'critter', 'session']);
function trigOf(ev, t) { let b = null; for (const e of ev) { if (e.v < t - 110) continue; if (e.v > t + 160) break; if (NOISE.has(e.type)) continue; if (!b || Math.abs(e.v - t) < Math.abs(b.v - t)) b = e; } return b; }
const CLASSES = ['ask', 'count', 'countDone', 'traceDone', 'splash', 'roundDone', 'wrong', 'nameTap', 'hint', 'assist', 'idle', 'level', 'talk', 'other'];
for (const tag of process.argv.slice(2)) {
  const data = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'voice_' + tag + '.json'), 'utf8'));
  const agg = {}, by = {};
  let mins = 0, waits = 0, lines = 0, loopTop = [], nextAskAfterSplash = [];
  for (const s of data) {
    const U = s.ulog, Lg = s.log, ev = s.ev;
    if (!U.length || !Lg.length || !ev.length) continue;
    mins += (ev[ev.length - 1].v - ev[0].v) / 60000;
    // Voice.log uses Date.now() (= base + virtual ms); the first line (the chapter title) is logged ON the first `level` event
    const lv = ev.find(e => e.type === 'level'), off = Lg[0].t - (lv ? lv.v : ev[0].v);
    for (const l of Lg) l.t -= off;
    let j = 0;
    for (const l of Lg) {
      l.u = null;
      for (let i = j; i < Math.min(U.length, j + 6); i++) if (U[i].q >= l.t - 150 && U[i].q <= l.t + 7000 && sim(U[i].text, l.text) >= 0.5) { l.u = U[i]; j = i + 1; break; }
      // trigger: the latest game event at (≈) the same virtual time
      const trig = trigOf(ev, l.t);
      let c = trig ? trig.type : 'other'; if (!CLASSES.includes(c)) c = 'other';
      const A = agg[c] = agg[c] || { asked: 0, spoken: 0, heard: 0, cut: 0, dropped: 0, wait: [], cutBy: {} };
      A.asked++; lines++;
      if (!l.u) { A.dropped++; continue; }
      A.spoken++;
      const dur = (l.u.end != null ? l.u.end : l.u.start + l.u.dur) - l.u.start, full = l.u.how === 'end' || dur / l.u.dur > 0.9;
      if (full) A.heard++; else {
        A.cut++;
        const nx = Lg.find(x => x.t >= (l.u.end || 0) - 200 && x.t <= (l.u.end || 0) + 150 && x !== l && x.t > l.t);
        let by2 = 'other';
        if (nx) { const tg = trigOf(ev, nx.t); by2 = tg ? tg.type : 'other'; }
        A.cutBy[by2] = (A.cutBy[by2] || 0) + 1;
      }
      const wq = (l.u.start - 40) - l.t; A.wait.push(wq / 1000); if (wq > 300) waits++;
      if (c === 'splash') {
        const nxAsk = ev.find(e => e.v > l.t && (e.type === 'ask' || e.type === 'talk'));
        if (nxAsk) nextAskAfterSplash.push({ gap: (nxAsk.v - l.t) / 1000, need: l.u.dur / 1000 + wq / 1000 });
      }
    }
    // the loop timeline: splash → roundDone → next ask
    ev.forEach((e, i) => { if (e.type === 'splash') { const rd = ev.slice(i).find(x => x.type === 'roundDone'), na = ev.slice(i).find(x => x.type === 'ask' || x.type === 'talk'); if (rd && na) loopTop.push([(rd.v - e.v) / 1000, (na.v - e.v) / 1000]); } });
    by[s.age + ' ' + s.lang] = (by[s.age + ' ' + s.lang] || 0) + 1;
  }
  const f = x => (x * 100).toFixed(0);
  console.log(`\n## voice ${tag} — ${data.length} sessions (${Object.keys(by).join(', ')}), ${mins.toFixed(1)} min, ${lines} lines asked, ${(lines / Math.max(1e-9, mins)).toFixed(1)} / min, ${waits} lines waited > 0.3 s behind another\n`);
  console.log('| trigger | asked | spoken % | heard fully % | cut (by) | dropped | queue wait s mean (max) |');
  console.log('|---|---|---|---|---|---|---|');
  for (const c of CLASSES) { const A = agg[c]; if (!A) continue; console.log(`| ${c} | ${A.asked} | ${f(A.spoken / A.asked)} | ${f(A.heard / A.asked)} | ${A.cut} (${Object.entries(A.cutBy).map(([k, n]) => k + ' ' + n).join(', ')}) | ${A.dropped} | ${mean(A.wait).toFixed(2)} (${Math.max(0, ...A.wait).toFixed(2)}) |`); }
  console.log(`\nLoop: splash → roundDone ${mean(loopTop.map(x => x[0])).toFixed(2)} s, splash → next ask/talk ${mean(loopTop.map(x => x[1])).toFixed(2)} s; loop line needs ${mean(nextAskAfterSplash.map(x => x.need)).toFixed(2)} s (max ${Math.max(0, ...nextAskAfterSplash.map(x => x.need)).toFixed(2)}), ` +
    `${nextAskAfterSplash.filter(x => x.need > x.gap).length} / ${nextAskAfterSplash.length} longer than the gap to the next prompt`);
}
