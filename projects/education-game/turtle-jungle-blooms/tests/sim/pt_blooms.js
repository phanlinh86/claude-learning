#!/usr/bin/env node
// Bin's Jungle Blooms — high-speed playtest with bloom / sprout feel metrics (report-only; never edits game code).
//   node tests/sim/pt_blooms.js [--n 6] [--name base] [--config '{…}'] [--drivers a,b] [--ages 3,4] [--dt 0.0166]
// Drivers: bot0.5 bot0.8 bot1 (JB.Bot), typical (per-age child), slow3x (slow dreamy 3-year-old + long 6–15 s pauses),
// tapper (random taps), spam5 (5 taps/s on buds + matched + empty), sprouttap (typical child who also hammers buds 3×/s
// whenever the game is not listening: scroll / sprout / peek / hide / cheer), absent (never touches; capped 20 min).
// Per frame it follows every flower's petals: face readable = open ≥ 0.75 (DESIGN: the face shows from open ≥ 0.75).
// Writes tests/sim/out/pt_blooms_<name>.json + .md
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');

const ALL = ['bot0.5', 'bot0.8', 'bot1', 'typical', 'slow3x', 'tapper', 'spam5', 'sprouttap'];

function runOne(j) {
  const L = require('./lib'), JB = L.JB;
  const FACE = 0.75;
  const vp = L.VIEWPORTS[j.vp], dt = j.dt || 1 / 60;
  const w = new JB.World({ seed: j.seed, age: j.age, lang: j.lang, config: j.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  const R = new JB.RNG(j.seed * 31 + 7);
  let drv;
  if (j.driver === 'slow3x') {
    const p = Object.assign({}, L.KID_PROFILES.slow3, { pDistract: 0.45, distract: [6, 15], reaction: [3, 6] });
    drv = new (L.makeDriver('slow3', w, j.age, j.seed).constructor)(w, p, j.seed * 7919 + 13);
  } else if (j.driver === 'spam5') {
    drv = { stats: { taps: 0 }, t: 0.2, step(d) {
      if (w.state === 'talk') { if (!w.talkAnswered) w.talkAnswer(R.pick(w.talk.choices).id); return; }
      this.t -= d; if (this.t > 0) return; this.t += 0.2;
      const Lo = w.layout; let x = R.float(0, Lo.W), y = R.float(0, Lo.H);
      if (w.cards.length && R.chance(0.85)) { const c = R.pick(w.cards); x = c.x + R.float(-0.3, 0.3) * c.w; y = c.y + R.float(-0.3, 0.3) * c.h; }
      this.stats.taps++; w.pointerDown(x, y); w.pointerUp(x, y);
    } };
  } else if (j.driver === 'sprouttap') {
    const kid = L.makeDriver('typical', w, j.age, j.seed * 7919 + 13);
    drv = { stats: kid.stats, t: 0.3, step(d) {
      const locked = w.state === 'round' && !(w.phase === 'play' || w.phase === 'resolve');
      if (locked) { this.t -= d; if (this.t <= 0 && w.cards.length) { this.t += 0.33; const c = R.pick(w.cards); w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); } }
      kid.step(d);
    } };
  } else if (j.driver === 'absent') drv = { stats: {}, step() {} };
  else drv = L.makeDriver(j.driver, w, j.age, j.seed * 7919 + 13);

  const m = { age: j.age, vp: j.vp, lang: j.lang, driver: j.driver, seed: j.seed, done: false, ses: null, stars: 0, maxStars: 0,
    chapters: [], rounds: [], tapToFace: [], misBoth: [], misSecond: [], misFast: 0, misN: 0, clackAfterMis: [], matchOpenHold: [],
    hints: 0, idles: 0, idleGaps: [], lockedFlips: 0, lockedTaps: 0, errors: [], nan: 0, stuck: 0, topics: null, roundKeys: [] };
  const vis = {}, flipT = {}, wantFace = {}, misOf = {}; let rd = null, ch = null, lastIdle = null, lastMis = null;
  const handle = (e) => {
    const t = w.time;
    switch (e.type) {
      case 'session': m.topics = e.levels.slice(); break;
      case 'level': ch = { topic: e.topic, start: t, end: null, rounds: 0 }; m.chapters.push(ch); break;
      case 'round': rd = { l: w.level, r: e.round, pairs: e.pairs, start: t, dealStart: null, lastLand: null, peek: null, hide: null, play: null, end: null, mm: 0, hints: 0, stars: 0, sc: e.surprise || null };
        m.rounds.push(rd); if (ch) ch.rounds++; lastIdle = null; break;
      case 'dealStart': if (rd) rd.dealStart = t; break;
      case 'land': if (e.kind === 'deal' && rd) rd.lastLand = t; break;
      case 'peek': if (rd) rd.peek = t; break;
      case 'hide': if (rd) rd.hide = t; break;
      case 'play': if (rd) { rd.play = t; m.roundKeys.push(w.level + '|' + w.cards.map(c => c.key).sort().join(',')); } break;
      case 'flip': flipT[e.id] = t; wantFace[e.id] = true; if (!(w.state === 'round' && (w.phase === 'play' || w.phase === 'resolve'))) m.lockedFlips++; break;
      case 'mismatch': m.misN++; if (rd) rd.mm++; lastMis = { t, a: e.a, b: e.b, fast: false, clacks: 0 }; misOf[e.a] = misOf[e.b] = lastMis; break;
      case 'clack': { const M = misOf[e.id]; if (M) { m.clackAfterMis.push(t - M.t); delete misOf[e.id]; } break; }
      case 'hint': m.hints++; if (rd) rd.hints++; break;
      case 'idle': m.idles++; if (lastIdle !== null) m.idleGaps.push(+(t - lastIdle).toFixed(2)); else if (rd && rd.play) m.idleGaps.push(+(t - rd.play).toFixed(2)); lastIdle = t; break;
      case 'roundDone': if (rd) { rd.end = t; rd.stars = e.stars; } m.maxStars += 3; break;
      case 'talk': m.maxStars += 1; break;
      case 'levelDone': if (ch) ch.end = t; break;
      case 'sessionDone': m.done = true; m.ses = t; m.stars = e.stars; break;
    }
  };
  // count taps while not listening
  const pd = w.pointerDown.bind(w);
  w.pointerDown = (x, y) => { if (w.state === 'round' && !(w.phase === 'play' || w.phase === 'resolve')) m.lockedTaps++; return pd(x, y); };
  let t = 0; const maxT = j.driver === 'absent' ? 1200 : (j.maxTime || 2400);
  try {
    w.newSession(); for (const e of w.drainEvents()) handle(e);
    let k = 0, lastProgress = 0, progKey = '';
    while (t < maxT && w.state !== 'sessionDone') {
      drv.step(dt); w.update(dt); t += dt;
      for (const e of w.drainEvents()) handle(e);
      if (w.state === 'round') {
        for (const c of w.cards) {
          const v = c.open >= FACE;
          if (v && !vis[c.id]) { vis[c.id] = w.time; if (wantFace[c.id]) { m.tapToFace.push(w.time - flipT[c.id]); wantFace[c.id] = false; } }
          else if (!v && vis[c.id]) {
            const M = (lastMis && (c.id === lastMis.a || c.id === lastMis.b)) ? lastMis : null;
            if (M && !M.done) {
              M['end_' + c.id] = w.time; M['st_' + c.id] = vis[c.id];
              if (M['end_' + M.a] && M['end_' + M.b]) {
                M.done = true;
                const both = Math.min(M['end_' + M.a], M['end_' + M.b]) - Math.max(M['st_' + M.a], M['st_' + M.b]);
                m.misBoth.push(both);
                m.misSecond.push(Math.max(M['end_' + M.a] - M['st_' + M.a], 0) < Math.max(M['end_' + M.b] - M['st_' + M.b], 0) ? M['end_' + M.a] - M['st_' + M.a] : M['end_' + M.b] - M['st_' + M.b]);
                if (Math.min(M['end_' + M.a], M['end_' + M.b]) - M.t < w._mismatchShow() - 1e-3) { m.misFast++; m.misBothFast = m.misBothFast || []; m.misBothFast.push(both); } else { m.misBothCalm = m.misBothCalm || []; m.misBothCalm.push(both); }
              }
            }
            vis[c.id] = 0;
          }
        }
        if ((++k & 15) === 0) {
          for (const c of w.cards) if (!Number.isFinite(c.x + c.y + c.open + c.hop + c.swing + c.squash + c.dealX + c.dealY + c.dealRot + c.wiggle)) { m.nan++; break; }
          const pk = w.level + ':' + w.round + ':' + w.phase + ':' + w.found + ':' + w.mismatches;
          if (pk !== progKey) { progKey = pk; lastProgress = w.time; }
          else if (w.phase !== 'play' && w.phase !== 'resolve' && w.time - lastProgress > 30) { m.stuck++; lastProgress = w.time; }
        }
      } else for (const id in vis) vis[id] = 0;
    }
  } catch (err) { m.errors.push(String(err && err.stack || err).slice(0, 400)); }
  m.end = w.state; m.simT = t;
  m.rounds = m.rounds.map(r => ({ l: r.l, pairs: r.pairs, dur: r.end != null ? r.end - r.start : null,
    toPlay: r.play != null ? r.play - r.start : null, sprout: r.lastLand != null && r.dealStart != null ? r.lastLand - r.dealStart : null,
    sproutToPlay: r.play != null && r.dealStart != null ? r.play - r.dealStart : null, peekHold: r.hide != null && r.peek != null ? r.hide - r.peek : null,
    hideToPlay: r.play != null && r.hide != null ? r.play - r.hide : null, play: r.end != null && r.play != null ? r.end - r.play : null, mm: r.mm, hints: r.hints, stars: r.stars, sc: r.sc }));
  m.chapters = m.chapters.map(c => ({ topic: c.topic, dur: c.end != null ? c.end - c.start : null, rounds: c.rounds }));
  return m;
}

function jobs(o) {
  const J = []; let seed = o.seed0;
  const vps = ['iphoneP', 'iphoneL', 'ipadL', 'ipadP'], langs = ['en', 'vi'];
  for (const driver of o.drivers) for (const age of o.ages) for (let k = 0; k < o.n; k++)
    J.push({ driver, age, vp: vps[k % 4], lang: langs[(k >> 2) % 2], seed: seed++, config: o.config, dt: o.dt });
  return J;
}

function pool(J) {
  return new Promise((res) => {
    const nw = Math.min(os.cpus().length, J.length), out = []; let next = 0, left = nw;
    for (let i = 0; i < nw; i++) {
      const wk = new Worker(__filename, { workerData: {} });
      const feed = () => wk.postMessage(next < J.length ? J[next++] : null);
      wk.on('message', (r) => { if (r === 'bye') { if (--left === 0) res(out); return; } out.push(r); feed(); });
      wk.on('error', (e) => { console.error(e); });
      feed();
    }
  });
}

const mean = a => a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN;
const pct = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; };
const f = (x, d = 1) => (Number.isFinite(x) ? x.toFixed(d) : '–');

function summarize(S, name, config) {
  let md = `## pt_blooms ${name} — ${S.length} sessions · config ${JSON.stringify(config)}\n\n`;
  md += '| driver | age | n | done | session mean / p90 / max | chapter mean (p10–p90) | round | to-play | sprout (dealStart→last land) | sprout→play | peek hold | mm/round | hints/round | stars % | tap→face p50/max | mis both-readable p10/min | fast-reset % | clack after mis p50 |\n|' + '---|'.repeat(18) + '\n';
  const groups = {};
  for (const s of S) (groups[s.driver + '|' + s.age] = groups[s.driver + '|' + s.age] || []).push(s);
  const keys = Object.keys(groups).sort((a, b) => { const [da, aa] = a.split('|'), [db, ab] = b.split('|'); return ALL.indexOf(da) - ALL.indexOf(db) || aa - ab; });
  const rows = {};
  for (const key of keys) {
    const G = groups[key], [d, a] = key.split('|');
    const ses = G.filter(s => s.done).map(s => s.ses), chap = G.flatMap(s => s.chapters.filter(c => c.dur != null).map(c => c.dur));
    const R = G.flatMap(s => s.rounds.filter(r => r.dur != null));
    const misB = G.flatMap(s => s.misBoth), ttf = G.flatMap(s => s.tapToFace), cl = G.flatMap(s => s.clackAfterMis);
    const misN = G.reduce((x, s) => x + s.misN, 0), fast = G.reduce((x, s) => x + s.misFast, 0);
    const r = { n: G.length, done: G.filter(s => s.done).length, ses: mean(ses), sesP90: pct(ses, 0.9), sesMax: Math.max(...ses), chap: mean(chap), chapP10: pct(chap, 0.1), chapP90: pct(chap, 0.9),
      round: mean(R.map(r => r.dur)), toPlay: mean(R.map(r => r.toPlay)), sprout: mean(R.map(r => r.sprout)), sproutMax: Math.max(...R.map(r => r.sprout)), sproutToPlay: mean(R.map(r => r.sproutToPlay)), peekHold: mean(R.map(r => r.peekHold)),
      mm: mean(R.map(r => r.mm)), hints: mean(R.map(r => r.hints)), stars: mean(G.filter(s => s.done).map(s => s.stars / s.maxStars)),
      ttf50: pct(ttf, 0.5), ttfMax: Math.max(...ttf), misB10: pct(misB, 0.1), misBMin: misB.length ? Math.min(...misB) : NaN, fastPct: misN ? fast / misN : 0, cl50: pct(cl, 0.5) };
    rows[key] = r;
    md += `| ${d} | ${a} | ${r.n} | ${r.done} | ${f(r.ses, 0)} / ${f(r.sesP90, 0)} / ${f(r.sesMax, 0)} | ${f(r.chap, 0)} (${f(r.chapP10, 0)}–${f(r.chapP90, 0)}) | ${f(r.round)} | ${f(r.toPlay, 2)} | ${f(r.sprout, 2)} (max ${f(r.sproutMax, 2)}) | ${f(r.sproutToPlay, 2)} | ${f(r.peekHold, 2)} | ${f(r.mm, 2)} | ${f(r.hints, 2)} | ${f(100 * r.stars, 0)} | ${f(r.ttf50, 3)}/${f(r.ttfMax, 3)} | ${f(r.misB10, 2)}/${f(r.misBMin, 2)} | ${f(100 * r.fastPct, 0)} | ${f(r.cl50, 2)} |\n`;
  }
  const tot = { err: S.reduce((x, s) => x + s.errors.length, 0), nan: S.reduce((x, s) => x + s.nan, 0), stuck: S.reduce((x, s) => x + s.stuck, 0),
    lockedFlips: S.reduce((x, s) => x + s.lockedFlips, 0), lockedTaps: S.reduce((x, s) => x + s.lockedTaps, 0), notDone: S.filter(s => !s.done && s.driver !== 'absent').length };
  md += `\n**Totals**: errors ${tot.err}, NaN ${tot.nan}, stuck ${tot.stuck}, unfinished ${tot.notDone}, taps while locked ${tot.lockedTaps} → flips ${tot.lockedFlips}\n`;
  // stars distribution per round (child models)
  const sd = {}; for (const s of S) for (const r of s.rounds) if (r.stars) { const k = s.driver; sd[k] = sd[k] || [0, 0, 0, 0]; sd[k][r.stars]++; }
  md += '\n**Round stars 3★/2★/1★**: ' + Object.keys(sd).map(k => `${k} ${sd[k].slice(1).reverse().map(x => (100 * x / (sd[k][1] + sd[k][2] + sd[k][3])).toFixed(0) + '%').join('/')}`).join(' · ') + '\n';
  // repeated identical rounds inside a session
  let rep = 0, rr = 0; for (const s of S) { const seen = new Set(); for (const k of s.roundKeys) { rr++; if (seen.has(k)) rep++; seen.add(k); } }
  md += `\n**Identical round (same chapter, same card set) repeated within a session**: ${rep} / ${rr}\n`;
  const errs = S.flatMap(s => s.errors).slice(0, 3); if (errs.length) md += '\n```\n' + errs.join('\n---\n') + '\n```\n';
  return { md, rows, tot };
}

if (isMainThread && require.main === module) {
  const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const o = { n: +get('n', 8), config: JSON.parse(get('config', '{}')), drivers: get('drivers', ALL.join(',')).split(','), ages: get('ages', '3,4,5,6,7').split(',').map(Number),
    seed0: +get('seed0', 20000), dt: +get('dt', 1 / 60) };
  const name = get('name', 'base'), t0 = Date.now();
  pool(jobs(o)).then((S) => {
    const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
    const { md } = summarize(S, name, o.config);
    const full = md + `\n_${S.length} sessions, ${((Date.now() - t0) / 1000).toFixed(0)} s wall_\n`;
    fs.writeFileSync(path.join(out, 'pt_blooms_' + name + '.md'), full);
    fs.writeFileSync(path.join(out, 'pt_blooms_' + name + '.json'), JSON.stringify(S.map(s => Object.assign({}, s, { roundKeys: undefined }))));
    console.log(full);
  });
} else if (!isMainThread) {
  parentPort.on('message', (j) => { if (j === null) { parentPort.postMessage('bye'); parentPort.close(); return; } parentPort.postMessage(runOne(j)); });
}
module.exports = { runOne, summarize, ALL };
