#!/usr/bin/env node
// Kiki's Candy Cards — high-speed playtest focused on WAITING vs PLAYING (report-only; game/ is never edited).
// Phase ledger per round (scroll / deal / peek+hide / play), deal cost per round and per session, the wait before the
// child can tap, first-chapter difficulty, spammer taps during the deal and mid-flip, absent child, health.
//   node tests/sim/pt_deal.js --n 3 --name deal_base
//   node tests/sim/pt_deal.js --n 3 --name deal_prop --config '{"dealStagger":0.06}' [--drivers typical,slow3] [--ages 3,4]
'use strict';
const fs = require('fs');
const path = require('path');
const { runJobs, matrixJobs, ALL_DRIVERS } = require('./run_matrix');
const { agg } = require('./summarize');
const { mean, pct, f1, f0, fp } = require('./lib');

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const name = 'pt_' + get('name', 'deal_base'), config = JSON.parse(get('config', '{}'));
const o = { n: +get('n', 3), config, drivers: get('drivers', ALL_DRIVERS.join(',')).split(','), ages: get('ages', '3,4,5,6,7').split(',').map(Number),
  langs: ['en', 'vi'], vps: get('vps', 'iphoneP,iphoneL,ipadL,ipadP').split(','), seed0: +get('seed0', 31000) };
const flat = (a) => [].concat(...a);
const tbl = (h, rows) => '| ' + h.join(' | ') + ' |\n|' + h.map(() => '---').join('|') + '|\n' + rows.map(r => '| ' + r.join(' | ') + ' |').join('\n') + '\n';

(async () => {
  const t0 = Date.now();
  const jobs = matrixJobs(o);
  if (get('absent', '1') === '1') for (const age of o.ages) for (let k = 0; k < 2; k++)
    jobs.push({ age, lang: k ? 'vi' : 'en', vp: 'ipadL', driver: 'absent', seed: 39000 + age * 10 + k, config, maxTime: 600 });
  const S = await runJobs(jobs, 0);
  const drivers = [...new Set(S.map(s => s.driver))];
  let md = `## ${name} — ${S.length} sessions` + (Object.keys(config).length ? ` · config \`${JSON.stringify(config)}\`` : '') + '\n\n';

  // 1. time
  const rows = [], rows2 = [];
  for (const d of drivers) for (const a of o.ages) {
    const G = S.filter(s => s.driver === d && s.age === a); if (!G.length || d === 'absent') continue;
    const g = agg(G), R = flat(G.map(s => s.rounds.filter(r => r.dur !== null)));
    const deal = mean(R.map(r => r.deal)), scroll = mean(R.map(r => r.scroll)), ph = mean(R.map(r => r.ph)), play = mean(R.map(r => r.play));
    const dealSes = mean(G.filter(s => s.done).map(s => s.rounds.reduce((x, r) => x + r.deal, 0)));
    const wait = mean(R.map(r => r.dur - r.play));
    const ch1 = flat(G.map(s => s.chapters.slice(0, 1).map(c => c.dur))).filter(x => x !== null);
    rows.push([d, a, g.done + '/' + g.n, f0(g.ses), f0(g.sesP90), f0(g.sesMax), f0(g.chap), f0(g.chapP10) + '–' + f0(g.chapP90), f0(mean(ch1)),
      f1(g.round), f1(scroll), f1(deal), f1(ph), f1(play), fp(wait / g.round), f0(dealSes)]);
    const R0 = flat(G.map(s => s.rounds.filter(r => r.l === 0 && r.dur !== null)));
    rows2.push([d, a, f1(g.wrongPerRound), f1(mean(R0.map(r => r.wrong))), fp(R0.filter(r => r.stars === 3).length / Math.max(1, R0.length)),
      fp(g.hintRounds), f1(g.hintsPerMin), f1(g.idlesPerMin), `${fp(g.r3)} / ${fp(g.r2)} / ${fp(g.r1)}`, fp(g.cut), f0(g.stars)]);
  }
  md += '### Time (s): session · chapter · round split (scroll / deal / peek+hide / play) · waiting share\n\n';
  md += tbl(['driver', 'age', 'done', 'session', 'p90', 'max', 'chapter', 'p10–p90', 'ch1', 'round', 'scroll', 'deal', 'peek+hide', 'play', 'wait %', 'deal/session'], rows);
  md += '\n### Mistakes, help, stars (ch1 = first chapter)\n\n';
  md += tbl(['driver', 'age', 'mm/round', 'mm/round ch1', '3★ ch1', 'rounds w/ hint', 'hints/min', 'idles/min', '3★/2★/1★', 'cut ≤3', 'stars'], rows2);

  // 2. round size vs deal
  const byN = {};
  for (const s of S) for (const r of s.rounds) if (r.dur !== null) (byN[r.n] = byN[r.n] || []).push(r);
  md += '\n### Deal time by number of cards\n\n' + tbl(['cards', 'rounds', 'deal mean', 'p90', 'scroll+deal+peek+hide (first tap possible)'],
    Object.keys(byN).sort((a, b) => a - b).map(n => [n, byN[n].length, f1(mean(byN[n].map(r => r.deal))), f1(pct(byN[n].map(r => r.deal), 0.9)),
      f1(mean(byN[n].map(r => r.scroll + r.deal + r.ph)))]));

  // 3. spammer
  const sp = S.filter(s => s.driver === 'spammer');
  if (sp.length) {
    const bp = {}; let air = 0, airFlip = 0;
    for (const s of sp) { const st = s.driverStats || {}; air += st.air || 0; airFlip += st.airFlip || 0;
      for (const k in st.byPhase || {}) { const b = bp[k] = bp[k] || { taps: 0, flips: 0, hits: 0 }; for (const f in b) b[f] += st.byPhase[k][f]; } }
    md += '\n### Spammer taps by phase (flips must be 0 in scroll / deal / peek / hide)\n\n' +
      tbl(['phase', 'taps', 'returned a target', 'caused a flip'], Object.keys(bp).map(k => [k, bp[k].taps, bp[k].hits, bp[k].flips]));
    md += `\nTaps on a card that was in the air (hop > 0.5 px): ${air}, of which started a new flip: ${airFlip}\n`;
  }
  // 4. absent
  const ab = S.filter(s => s.driver === 'absent');
  if (ab.length) md += `\n### Absent child (600 s)\n\nidle nudges ${f1(mean(ab.map(s => s.idles)))} / session, min gap ${f0(Math.min(...flat(ab.map(s => s.idleGaps))))} s, ` +
    `max gap ${f0(Math.max(...flat(ab.map(s => s.idleGaps))))} s, end state ${[...new Set(ab.map(s => s.endState))].join(',')}, NaN ${ab.reduce((x, s) => x + s.invariant, 0)}, errors ${ab.reduce((x, s) => x + s.errors.length, 0)}\n`;
  // 5. health
  const all = agg(S.filter(s => s.driver !== 'absent'));
  md += `\n### Health\n\nfinished ${all.done}/${all.n} · stuck ${all.stuck} · rounds > 180 s ${all.slow} · NaN ${all.invariant} · errors ${all.errors} · Kiki keep-out ${all.offscreen}/${all.homes} · smallest card ${all.shrinkMin.toFixed(0)} px\n`;
  // ledger share
  const L = {}; for (const s of S.filter(x => x.driver === 'typical')) for (const k in s.ledger) L[k] = (L[k] || 0) + s.ledger[k];
  const tot = Object.values(L).reduce((a, b) => a + b, 0);
  md += '\n### Typical child, where the session time goes\n\n' + Object.keys(L).sort((a, b) => L[b] - L[a]).map(k => `${k} ${(100 * L[k] / tot).toFixed(1)}%`).join(' · ') + '\n';
  md += `\n_${S.length} sessions, ${((Date.now() - t0) / 1000).toFixed(0)} s wall_\n`;
  const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
  fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ name, config, sessions: S }));
  fs.writeFileSync(path.join(out, name + '.md'), md);
  console.log(md);
})();
