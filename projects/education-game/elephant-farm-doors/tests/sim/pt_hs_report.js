// Tables for tests/sim/pt_hs.js (report-only).   node tests/sim/pt_hs_report.js tests/sim/out/pt_hs_base.json
'use strict';
const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '–');
const P = x => (Number.isFinite(x) ? (100 * x).toFixed(0) + '%' : '–');

function report(D) {
  const S = D.sessions; let md = `## ${D.name} — ${S.length} sessions${Object.keys(D.config || {}).length ? ' · config ' + JSON.stringify(D.config) : ''}\n\n`;
  const groups = {};
  for (const s of S) (groups[s.driver + '|' + s.age] = groups[s.driver + '|' + s.age] || []).push(s);
  md += '| driver | age | n | done | session mean / p90 / max | chapter mean (p10–p90) | ch.1 | rounds/ch | round mean / p90 | stuck | mm/round | hints/round (strk/same/idle/man) | first hint p50 | hint gap min | 3★/2★/1★ | ★ down | talk asks/talk | speech lines/min · max/10 s · busy |\n|' + '---|'.repeat(18) + '\n';
  const keys = Object.keys(groups).sort((a, b) => { const [da, aa] = a.split('|'), [db, ab] = b.split('|'); return da === db ? aa - ab : 0; });
  const order = []; for (const s of S) if (!order.includes(s.driver)) order.push(s.driver);
  keys.sort((a, b) => order.indexOf(a.split('|')[0]) - order.indexOf(b.split('|')[0]) || a.split('|')[1] - b.split('|')[1]);
  for (const k of keys) {
    const g = groups[k], [drv, age] = k.split('|'), done = g.filter(s => s.done);
    const ses = done.map(s => s.ses), chs = [], ch1 = [], rpc = [], rds = [];
    let mm = 0, nr = 0, h = { streak: 0, same: 0, idle: 0, manual: 0, other: 0 }, st = [0, 0, 0, 0], down = 0, stuck = 0;
    const gaps = [], fh = [], asks = [];
    let lines = 0, time = 0, busy = 0, mx = 0;
    for (const s of g) {
      s.chapters.forEach((c, i) => { if (c.end !== null) { chs.push(c.end - c.start); rpc.push(c.rounds); if (i === 0) ch1.push(c.end - c.start); } });
      for (const r of s.rounds) { if (r.end !== null) { rds.push(r.end - r.start); st[r.stars]++; } mm += r.mm; nr++; }
      for (const q in h) h[q] += s.hints[q];
      gaps.push(...s.hintGaps); fh.push(...s.firstHint); down += s.starsDown; stuck += s.stuck;
      for (const t of s.talks) asks.push(t.asks.length);
      lines += s.speech.lines; time += s.simTime || 0; busy += s.speech.busy; mx = Math.max(mx, s.speech.max10);
    }
    const ns = st[1] + st[2] + st[3] || 1;
    md += `| ${drv} | ${age} | ${g.length} | ${done.length} | ${f(mean(ses), 0)} / ${f(pct(ses, 0.9), 0)} / ${f(Math.max(...ses), 0)} | ${f(mean(chs), 0)} (${f(pct(chs, 0.1), 0)}–${f(pct(chs, 0.9), 0)}) | ${f(mean(ch1), 0)} | ${f(mean(rpc), 2)} | ${f(mean(rds))} / ${f(pct(rds, 0.9))} | ${stuck} | ${f(mm / nr, 2)} | ${f((h.streak + h.same + h.idle + h.manual + h.other) / nr, 2)} (${f(h.streak / nr, 2)}/${f(h.same / nr, 2)}/${f(h.idle / nr, 2)}/${f(h.manual / nr, 2)}) | ${f(pct(fh, 0.5))} | ${f(gaps.length ? Math.min(...gaps) : NaN)} | ${P(st[3] / ns)}/${P(st[2] / ns)}/${P(st[1] / ns)} | ${down} | ${f(mean(asks), 2)} | ${f(lines / (time / 60))} · ${mx} · ${P(busy / time)} |\n`;
  }
  // checks
  const cv = { streak: 0, same: 0, idle: 0, manual: 0, other: 0 }; let miss = 0, chk = 0, down = 0, err = 0, stuck = 0, notDone = 0;
  for (const s of S) { for (const q in cv) cv[q] += s.cooldownViol[q]; miss += s.streakMiss; chk += s.streakChecks; down += s.starsDown; err += s.errors.length; stuck += s.stuck; if (!s.done && s.driver !== 'absent') notDone++; }
  md += `\n**Checks:** hint cooldown (< 6 s inside a round) streak ${cv.streak} · same-bud ${cv.same} · idle ${cv.idle} · manual ${cv.manual} · other ${cv.other}; ` +
    `streak → auto-hint missed ${miss}/${chk}; stars went down ${down}; errors ${err}; stuck rounds ${stuck}; unfinished (non-absent) ${notDone}\n`;
  const F = S.filter(s => s.feel);
  if (F.length) {
    const o = [], pk = [], cl = [], gp = [], sp = {}; let late = 0;
    for (const s of F) { o.push(...s.feel.open95); pk.push(...s.feel.peak); cl.push(...s.feel.clacksPerFold); gp.push(...s.feel.growPeak); late += s.feel.bloomLate; for (const x of s.feel.sprout) (sp[x.n] = sp[x.n] || []).push(x.d); }
    const hist = {}; for (const c of cl) hist[c] = (hist[c] || 0) + 1;
    md += `\n**Feel (dt 1/120, ${F.length} sessions):** bloom tap → open ≥ 0.95: mean ${f(mean(o), 3)} · p99 ${f(pct(o, 0.99), 3)} · max ${f(Math.max(...o), 3)} s (n ${o.length}, never reached within 0.30 s: ${late}) · bloom peak max ${f(Math.max(...pk), 3)} · clacks per full fold ${JSON.stringify(hist)} · grow peak max ${f(Math.max(...gp), 3)} (mean ${f(mean(gp), 3)}) · sprout (dealStart → last grown) by buds ` +
      Object.keys(sp).sort((a, b) => a - b).map(n => `${n}: ${f(Math.max(...sp[n]), 2)} s`).join(', ') + '\n';
  }
  return md;
}
module.exports = { report };
if (require.main === module) console.log(report(require(require('path').resolve(process.argv[2]))));
