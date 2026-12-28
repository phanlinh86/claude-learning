#!/usr/bin/env node
// Yuki's Snow Globes — high-speed playtest, Dec-28 pass (report-only; never edits game/).
// Thousands of headless sessions per age 3–7 × driver, with every tap classified:
//   accepted (a globe settles / is named / a critter reacts) or SWALLOWED (finger on a globe, the world returns null and
//   nothing happens — main.js gives no feedback for a null tap) + why (deal / peek / hide / pending check / early mismatch
//   < thirdTapAfter / match resolve / solved / cheer) and whether a globe was shaking at that moment.
// Also: mismatch → next ACCEPTED tap (child's own latency, swallowed taps in between), hints by source, stars, Talk answers,
// content checks (every round solvable: each key exactly twice, validate() ok; identical rounds in a session).
//   node tests/sim/pt_yuki.js --name yk_base [--n 100] [--ages 3,4,5,6,7] [--drivers …] [--config '{…}']
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const DRIVERS = ['bot0.3', 'bot0.6', 'bot1', 'typical', 'toddler', 'slow3', 'forgetful', 'tapper', 'spammer'];
const VPS = ['iphoneP', 'iphoneL', 'ipadL', 'ipadP'];

function setup() {
  const PT = require('./pt_lib'), L = PT.L;
  // a forgetful 4-year-old: sees well but forgets within seconds, sometimes taps at random, waits politely
  L.KID_PROFILES.forgetful = Object.assign({}, L.typicalProfile(4), { peekRecall: 0.15, flipRecall: 0.6, tau: 6, pRandom: 0.2, patience: 0.8 });
  return PT;
}

function runOne(PT, j) {
  const YG = PT.YG, V = PT.VP[j.vp], dt = 1 / 30, maxTime = 1800;
  const w = new YG.World({ seed: j.seed, age: j.age, lang: j.lang, config: j.config || {} });
  w.setViewport(V.W, V.H, V.ins);
  const drv = PT.makeDriver(j.driver, w, j.age, j.seed * 7919 + 13);
  const cfg = w.cfg, shk = (c) => c._shk >= 0 && c._shk < cfg.shakeTime + cfg.shakeTail;
  const m = { age: j.age, lang: j.lang, vp: j.vp, driver: j.driver, seed: j.seed, done: false, ses: null, stars: 0,
    chapters: [], rounds: [], taps: { globe: 0, acc: 0, sw: {}, swShake: 0, accShake: 0, tgtShake: 0, tgtShakeAcc: 0 },
    misLat: [], misSw: [], hints: { idle: 0, streak: 0, other: 0 }, talks: [], content: { bad: 0, dupe: 0, consecDupe: 0, rounds: 0, by: {} },
    stuck: 0, slow: 0, errors: [], ledger: {} };
  let rd = null, ch = null, misT = -1, misSwN = 0, seen = {}, lastKeys = '';
  const pd = w.pointerDown.bind(w);
  w.pointerDown = (x, y) => {
    const inRound = w.state === 'round' && w.phase !== 'scroll', c = inRound ? w._hit(x, y) : null;
    const anyShake = c ? w.cards.some(shk) : false, tgt = c ? shk(c) : false;
    let why = null;
    if (c) {
      if (w.solved) why = w.phase === 'cheer' ? 'cheer' : 'solved';
      else if (w.phase !== 'play' && w.phase !== 'resolve') why = w.phase;
      else if (c.state === 'down') {
        if (w.phase === 'resolve' && !w._mis) why = 'matchResolve';
        else if (w.open.length === 2 && !w._mis) why = 'pendingCheck';
        else if (w.open.length === 2 && w._mis && w._mis.t < cfg.thirdTapAfter) why = 'earlyMismatch';
      }
    }
    const n0 = w.events.length, r = pd(x, y);
    if (c) {
      const ev = w.events.slice(n0), ok = ev.some(e => e.type === 'flip' || e.type === 'tap' || e.type === 'critter');
      m.taps.globe++;
      if (tgt) { m.taps.tgtShake++; if (ok) m.taps.tgtShakeAcc++; }
      if (ok) { m.taps.acc++; if (anyShake) m.taps.accShake++; if (misT >= 0 && ev.some(e => e.type === 'flip')) { m.misLat.push(w.time - misT); m.misSw.push(misSwN); misT = -1; } }
      else { const k = why || (r === 'critter' ? 'critter' : 'other'); m.taps.sw[k] = (m.taps.sw[k] || 0) + 1; if (anyShake) m.taps.swShake++; if (misT >= 0) misSwN++; }
    }
    return r;
  };
  const handle = (e, batch) => {
    switch (e.type) {
      case 'level': ch = { topic: e.topic, start: w.time, dur: null, rounds: 0, stars: 0 }; m.chapters.push(ch); seen = {}; lastKeys = ''; break;
      case 'round': {
        rd = { topic: e.topic, pairs: e.pairs, start: w.time, playAt: null, dur: null, mm: 0, hints: 0, stars: 0 }; m.rounds.push(rd); if (ch) ch.rounds++;
        const cnt = {}; w.cards.forEach(c => { cnt[c.key] = (cnt[c.key] || 0) + 1; });
        const okPairs = Object.keys(cnt).length === e.pairs && Object.values(cnt).every(v => v === 2) && w.cards.length === 2 * e.pairs;
        const v = YG.Content.validate ? YG.Content.validate(w.cur) : null;
        m.content.rounds++; { const bk = m.age + ' ' + e.topic + ' ' + e.pairs + 'p'; m.content.by[bk] = (m.content.by[bk] || 0) + 1; } if (!okPairs || v) m.content.bad++;
        const keys = e.topic + ':' + w.cards.map(c => c.key).sort().join(',') + ':' + w.cards.map(c => c.key).join(',');
        const set = e.topic + ':' + w.cards.map(c => c.key).sort().join(',');
        if (seen[set]) { m.content.dupe++; const dk = m.age + ' ' + e.topic + ' ' + e.pairs + 'p'; m.content.dupeBy = m.content.dupeBy || {}; m.content.dupeBy[dk] = (m.content.dupeBy[dk] || 0) + 1; } if (set === lastKeys) m.content.consecDupe++; seen[set] = 1; lastKeys = set;
        break;
      }
      case 'play': if (rd) rd.playAt = w.time; break;
      case 'mismatch': if (rd) rd.mm++; misT = w.time; misSwN = 0; break;
      case 'hint': if (rd) rd.hints++; if (e.idle) m.hints.idle++; else if (batch.some(x => x.type === 'mismatch')) m.hints.streak++; else m.hints.other++; break;
      case 'roundDone': if (rd) { rd.dur = w.time - rd.start; rd.stars = e.stars; if (rd.dur > 180) m.slow++; } if (ch) ch.stars += e.stars; misT = -1; break;
      case 'talk': { const t = e.talk, ids = t.choices.map(c => c.id); m.talks.push({ topic: ch && ch.topic, n: ids.length, distinct: new Set(ids).size === ids.length, inCh: ids.includes(t.answerId), correct: null }); break; }
      case 'talkResult': if (m.talks.length) m.talks[m.talks.length - 1].correct = e.correct; if (ch && e.correct) ch.stars++; break;
      case 'levelDone': if (ch) ch.dur = w.time - ch.start; break;
      case 'sessionDone': m.done = true; m.ses = w.time; m.stars = e.stars; break;
    }
  };
  try {
    w.newSession(); { const b = w.drainEvents(); b.forEach(e => handle(e, b)); }
    let t = 0;
    while (t < maxTime && w.state !== 'sessionDone') {
      const key = w.state === 'round' ? (w._mis ? 'mismatchShow' : w.phase) : w.state;
      m.ledger[key] = (m.ledger[key] || 0) + dt;
      drv.step(dt); w.update(dt); t += dt;
      const b = w.drainEvents(); for (const e of b) handle(e, b);
      if (w.state === 'round' && rd && w.time - rd.start > 300 && !rd.stuck) { rd.stuck = true; m.stuck++; }
    }
  } catch (err) { m.errors.push(String(err && err.stack || err).slice(0, 400)); }
  m.rounds = m.rounds.map(r => ({ topic: r.topic, pairs: r.pairs, dur: r.dur, mm: r.mm, hints: r.hints, stars: r.stars }));
  return m;
}

const mean = a => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);
const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const f = (x, d = 0) => (isFinite(x) ? x.toFixed(d) : '–');
const P = x => (isFinite(x) ? (100 * x).toFixed(1) + '%' : '–');

function report(name, S, wall) {
  let md = `## ${name} — ${S.length} sessions (${wall} s wall)\n\n`;
  const groups = {};
  for (const s of S) (groups[s.driver + '|' + s.age] = groups[s.driver + '|' + s.age] || []).push(s);
  md += '| driver | age | n | done | session mean | p90 | max | chapter mean | ch p10–p90 | round mean | stuck/slow | mm/round | hints/round (idle/streak/other) | stars mean | 3/2/1★ | swallowed taps | of which while a globe shakes | mis→next flip p50/p90 | Talk right |\n|' + '---|'.repeat(20) + '\n';
  for (const k of Object.keys(groups).sort((a, b) => { const [da, aa] = a.split('|'), [db, ab] = b.split('|'); return DRIVERS.indexOf(da) - DRIVERS.indexOf(db) || aa - ab; })) {
    const g = groups[k], [d, a] = k.split('|');
    const ses = g.filter(s => s.done).map(s => s.ses), chs = [].concat(...g.map(s => s.chapters.filter(c => c.dur !== null).map(c => c.dur)));
    const rds = [].concat(...g.map(s => s.rounds.filter(r => r.dur !== null)));
    const st = rds.map(r => r.stars), sw = g.reduce((s, x) => s + Object.values(x.taps.sw).reduce((a, b) => a + b, 0), 0), gl = g.reduce((s, x) => s + x.taps.globe, 0);
    const swS = g.reduce((s, x) => s + x.taps.swShake, 0), lat = [].concat(...g.map(s => s.misLat));
    const H = g.reduce((o, s) => { o.i += s.hints.idle; o.s += s.hints.streak; o.o += s.hints.other; return o; }, { i: 0, s: 0, o: 0 }), nr = rds.length || 1;
    const talks = [].concat(...g.map(s => s.talks)).filter(t => t.correct !== null);
    md += `| ${d} | ${a} | ${g.length} | ${ses.length === g.length ? 'all' : ses.length} | ${f(mean(ses))} | ${f(pct(ses, 0.9))} | ${f(Math.max(...ses))} | ${f(mean(chs))} | ${f(pct(chs, 0.1))}–${f(pct(chs, 0.9))} | ${f(mean(rds.map(r => r.dur)), 1)} | ${g.reduce((s, x) => s + x.stuck, 0)}/${g.reduce((s, x) => s + x.slow, 0)} | ${f(mean(rds.map(r => r.mm)), 2)} | ${f((H.i + H.s + H.o) / nr, 2)} (${f(H.i / nr, 2)}/${f(H.s / nr, 2)}/${f(H.o / nr, 2)}) | ${f(mean(g.map(s => s.stars)), 1)} | ${P(st.filter(x => x === 3).length / st.length)}/${P(st.filter(x => x === 2).length / st.length)}/${P(st.filter(x => x === 1).length / st.length)} | ${P(sw / gl)} | ${P(swS / gl)} | ${f(pct(lat, 0.5), 2)}/${f(pct(lat, 0.9), 2)} | ${P(talks.filter(t => t.correct).length / talks.length)} |\n`;
  }
  // swallowed taps by reason, per driver
  md += '\n### Swallowed globe taps by reason (share of all taps on a globe)\n\n';
  const reasons = new Set(); S.forEach(s => Object.keys(s.taps.sw).forEach(r => reasons.add(r)));
  const R = [...reasons].sort();
  md += '| driver | globe taps | ' + R.join(' | ') + ' | tap on a shaking globe (accepted) |\n|' + '---|'.repeat(R.length + 3) + '\n';
  for (const d of DRIVERS) {
    const g = S.filter(s => s.driver === d); if (!g.length) continue;
    const gl = g.reduce((s, x) => s + x.taps.globe, 0);
    const ts = g.reduce((s, x) => s + x.taps.tgtShake, 0), tsa = g.reduce((s, x) => s + x.taps.tgtShakeAcc, 0);
    md += `| ${d} | ${gl} | ` + R.map(r => P(g.reduce((s, x) => s + (x.taps.sw[r] || 0), 0) / gl)).join(' | ') + ` | ${ts} (${P(tsa / Math.max(1, ts))}) |\n`;
  }
  // ledger (where the time goes) for slow3 / typical at ages 3–4
  md += '\n### Time ledger, ages 3–4 (s per session)\n\n';
  for (const d of ['typical', 'slow3', 'forgetful']) {
    const g = S.filter(s => s.driver === d && s.age <= 4); if (!g.length) continue;
    const keys = {}; g.forEach(s => Object.entries(s.ledger).forEach(([k, v]) => { keys[k] = (keys[k] || 0) + v; }));
    md += `- ${d}: ` + Object.entries(keys).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} ${(v / g.length).toFixed(0)}`).join(' · ') + '\n';
  }
  // content + talk
  const C = S.reduce((o, s) => { o.r += s.content.rounds; o.bad += s.content.bad; o.d += s.content.dupe; o.c += s.content.consecDupe; return o; }, { r: 0, bad: 0, d: 0, c: 0 });
  const DB = {}, BY = {}; S.forEach(s => { Object.entries(s.content.dupeBy || {}).forEach(([k, v]) => DB[k] = (DB[k] || 0) + v); Object.entries(s.content.by).forEach(([k, v]) => BY[k] = (BY[k] || 0) + v); });
  const T = [].concat(...S.map(s => s.talks));
  const tb = T.filter(t => !t.distinct || !t.inCh || t.n < 2 || t.n > 3).length;
  md += `\n### Content / Talk\n\nrounds ${C.r} · unsolvable / validate() fail ${C.bad} · same pair-set again in a chapter ${C.d} (${P(C.d / C.r)}) · back-to-back identical ${C.c} · repeats by age/topic/pairs: ${Object.entries(DB).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, v]) => k + ' ' + P(v / BY[k])).join(', ')} · Talk times ${T.length}, malformed (dup choice / answer missing / n∉2..3) ${tb}\n`;
  const tt = {}; T.forEach(t => { const k = t.topic; tt[k] = tt[k] || { n: 0, ok: 0, ch: 0 }; if (t.correct !== null) { tt[k].n++; if (t.correct) tt[k].ok++; } tt[k].ch += t.n; });
  md += '\nTalk by topic (answered, right, mean choices): ' + Object.entries(tt).map(([k, v]) => `${k} ${v.n} ${P(v.ok / v.n)} ${(v.ch / Math.max(1, v.n)).toFixed(1)}`).join(' · ') + '\n';
  const err = S.filter(s => s.errors.length);
  md += `\nerrors ${err.length}${err.length ? ': ' + err[0].errors[0] : ''} · not finished ${S.filter(s => !s.done).length} · stuck (>300 s round) ${S.reduce((a, s) => a + s.stuck, 0)}\n`;
  return md;
}

if (!isMainThread) {
  const PT = setup();
  parentPort.on('message', (j) => { if (j === null) { parentPort.close(); return; } parentPort.postMessage(runOne(PT, j)); });
} else if (require.main === module) {
  const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const name = 'pt_' + get('name', 'yk_base'), config = JSON.parse(get('config', '{}')), n = +get('n', 20);
  const drivers = get('drivers', DRIVERS.join(',')).split(','), ages = get('ages', '3,4,5,6,7').split(',').map(Number);
  const jobs = []; let seed = +get('seed0', 70000);
  for (const driver of drivers) for (const age of ages) for (let k = 0; k < n; k++)
    jobs.push({ age, lang: k % 2 ? 'vi' : 'en', vp: VPS[k % 4], driver, seed: seed++, config });
  const t0 = Date.now(), res = []; let next = 0, live = 0;
  const nw = Math.min(os.cpus().length, jobs.length);
  for (let k = 0; k < nw; k++) {
    const wk = new Worker(__filename); live++;
    const feed = () => { if (next < jobs.length) wk.postMessage(jobs[next++]); else { wk.postMessage(null); } };
    wk.on('message', (r) => { res.push(r); if (res.length % 500 === 0) console.error(res.length + '/' + jobs.length); feed(); });
    wk.on('exit', () => { if (--live === 0) finish(); });
    wk.on('error', (e) => { console.error(e); process.exit(2); });
    feed();
  }
  function finish() {
    const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
    res.sort((a, b) => a.seed - b.seed);
    fs.writeFileSync(path.join(out, name + '.json'), JSON.stringify({ name, config, sessions: res }));
    const md = report(name, res, ((Date.now() - t0) / 1000).toFixed(0)) + (Object.keys(config).length ? `\nconfig ${JSON.stringify(config)}\n` : '');
    fs.writeFileSync(path.join(out, name + '.md'), md);
    console.log(md);
  }
}
module.exports = { runOne, report, setup, DRIVERS };
