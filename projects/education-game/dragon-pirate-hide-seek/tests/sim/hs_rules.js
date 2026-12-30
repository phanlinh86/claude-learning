#!/usr/bin/env node
// Kai's Pirate Island Hide & Seek — HIGH-SPEED rule audit (report-only; never edits game/js).
//   node tests/sim/hs_rules.js [--n 200] [--ages 3,4,5,6,7] [--models …] [--config '{…}'] [--jobs 4] [--tag base]
// Every session is checked against the Education rules (SKILL.md) + DESIGN §5.2; every violation keeps its repro seed:
//   timing   chapter 60–100 s (toddler target), chapter limit → Talk once > limit after ≥ 3 rounds, session ≤ 480 s, asks > 60 s
//   help     2nd miss always glows · idle hint ≥ 6 s after the previous hint · idle nudges 12 → ×1.5 → ≤ 30 s
//   talk     re-ask every 12 s, glow from the 2nd re-ask, ≤ 3 spoken re-asks
//   surprise exactly one surprise round per chapter, ≤ 1 swap / ≤ 1 crab per chapter
//   content  no identical rounds in a session, no consecutive asks with the same answer value, colour-blind pairs < age 5,
//            exactly one hidden match per ask (re-checked live after swaps), Content.validate
//   voice    main.js speech emulated (which events speak, the 1.5 s wrong/empty throttles, idle ≤ 4, talkAsk ≤ 3):
//            lines / min, densest 5 s, praise lines < 1.2 s after the previous praise
// Models: bot0.3 bot0.6 bot0.9 typical slow3 tapper spammer kaiSand walkAway (+ any of hs_models.js).
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');
const HM = require('./hs_models');
const PK = L.PK;
const PATCH = require('./patches').apply(PK, (process.argv.includes('--patch') ? process.argv[process.argv.indexOf('--patch') + 1] : ''));

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 200), config = JSON.parse(get('config', '{}')), TAG = get('tag', 'base'), JOBS = +get('jobs', 4);
const MODELS = get('models', 'bot0.3,bot0.6,bot0.9,typical,slow3,tapper,spammer,kaiSand,walkAway').split(',');
const AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const VPS = Object.keys(L.VIEWPORTS);
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange']];

/** Kai-and-sand child: every 1–2.5 s taps Kai (50 %) or the grass / sky (50 %); never a hiding place unless one glows
 *  (then it taps the glowing place with p = 0.5). Measures whether help reaches a child who ignores the hiding places. */
class KaiSand {
  constructor(w, seed) { this.w = w; this.r = new PK.RNG(seed); this.t = 1; this.talkT = -1; this.stats = { taps: 0 }; }
  step(dt) {
    const w = this.w, r = this.r;
    if (w.state === 'talk') { if (w.talkAnswered) return; if (this.talkT < 0) this.talkT = r.float(3, 6); if ((this.talkT -= dt) <= 0) { this.talkT = -1; w.talkAnswer(r.pick(w.talk.choices).id); } return; }
    this.talkT = -1;
    if (w.state !== 'round') return;
    if ((this.t -= dt) > 0) return;
    this.t = r.float(1, 2.5);
    let x, y;
    const g = w.phase === 'ask' ? L.hiddenPlaces(w).find(p => p.glow > 0.3) : null;
    if (g && r.chance(0.5)) { const h = w.placeHit(g.id); x = h.x; y = h.y; }
    else if (r.chance(0.5)) { const h = w.pipHit(); x = h.x + r.float(-0.2, 0.2) * h.w; y = h.y + r.float(-0.2, 0.2) * h.h; }
    else { for (let i = 0; i < 40; i++) { x = r.float(0, w.layout.W); y = r.float(0, w.layout.H); if (!w._hit(x, y)) break; } }
    this.stats.taps++;
    L.tapAt(w, x, y);
  }
}
/** Walk-away child: plays like a typical child of the age, then at U(20, 240) s puts the iPad down for good. */
class WalkAway {
  constructor(w, age, seed) { this.k = new L.Kid(w, L.typicalProfile(age), seed); this.w = w; this.leaveAt = new PK.RNG(seed + 7).float(20, 240); this.stats = this.k.stats; this.gone = false; }
  step(dt) { if (this.w.time >= this.leaveAt) { this.gone = true; return; } this.k.step(dt); }
}
function makeModel(name, w, age, seed) {
  if (name === 'kaiSand' || name === 'kemGrass') return new KaiSand(w, seed);
  if (name === 'walkAway') return new WalkAway(w, age, seed);
  return HM.makeModel(name, w, age, seed);
}

/* ------------------------------------------------------------- main.js speech emulation (what would be SAID) */
function voiceFor(e, V, w) {
  const say = (kind, prio) => V.lines.push({ t: w.time, kind });
  switch (e.type) {
    case 'level': say('chapter'); say('weather'); break;
    case 'gather': say('gather'); break;
    case 'countNum': say('count'); break;
    case 'ask': say('prompt'); if (w.surprise === 'critter' && V.surpriseLine) { say('surprise'); V.surpriseLine = false; } V.idleSaid = 0; break;
    case 'round': V.idleSaid = 0; V.surpriseLine = !!e.surprise; break;
    case 'found': say('praise'); break;
    case 'wrong': if (w.time - V.lastWrong > 1.5) { V.lastWrong = w.time; say('wrong'); } break;
    case 'hint': if (!e.idle) say('hint'); break;
    case 'idle': if (++V.idleSaid <= 4) say('idle'); else if (V.idleSaid >= 5) V.autoPause = true; break;
    case 'empty': if (w.time - V.lastGrab > 1.5) { V.lastGrab = w.time; say('empty'); } break;
    case 'pokePip': V.pokePip++; say('repeat'); break;   // main.js: case 'pokePip' → repeatPrompt() (tap on Kai)
    case 'swap': if (V.surpriseLine) { say('surprise'); V.surpriseLine = false; } break;
    case 'critter': if (V.surpriseLine) { say('surprise'); V.surpriseLine = false; } break;
    case 'critterTap': say('critterTap'); break;
    case 'roundDone': say('party'); break;
    case 'talk': say('talkIntro'); break;
    case 'talkAsk': if (e.n <= 3) say('talkReask'); if (e.n >= 4) V.autoPause = true; break;
    case 'talkResult': say(e.correct ? 'talkRight' : 'talkWrong'); break;
    case 'sessionDone': say('done'); break;
  }
}
const PRAISE = { praise: 1, party: 1, talkRight: 1 };

function runOne(o) {
  const vp = L.VIEWPORTS[o.vp];
  const w = new PK.World({ seed: o.seed, age: o.age, lang: o.lang, config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  const d = makeModel(o.model, w, o.age, o.seed + 1);
  const cfg = w.cfg, S = { model: o.model, age: o.age, seed: o.seed, lang: o.lang, vp: o.vp, done: false, nan: false, time: 0,
    chapters: [], rounds: [], asks: [], viol: {}, hints: 0, hintsIdle: 0, hintsMiss: 0, hintsSoft: 0, idles: 0, talks: [], surprises: [],
    voice: null, pausedAt: null, pauseWhy: null, leaveAt: d.leaveAt || null, linesAfterLeave: 0, crossSame: 0, asksN: 0, activePause: 0 };
  const V = { lines: [], idleSaid: 0, lastWrong: -9, lastGrab: -9, surpriseLine: false, autoPause: false, pokePip: 0 };
  const viol = (k, info) => { const v = S.viol[k] || (S.viol[k] = { n: 0, ex: null }); v.n++; if (!v.ex) v.ex = Object.assign({ seed: o.seed, age: o.age, model: o.model, lang: o.lang, vp: o.vp, t: +w.time.toFixed(2) }, info || {}); };
  w.newSession();
  const dt = 1 / 30, cap = 1500, sigs = new Set();
  let t = 0, chapT0 = 0, roundsInChap = 0, roundT0 = 0, chapSurp = 0, chapSwap = 0, chapCrit = 0, ask = null, lastHintT = -1e9,
    resetT = 0, askClock = 0, idleSinceReset = 0, talkT0 = 0, lastAnsKey = null, roundMisses = 0, lastActive = 0;
  const leaveT = () => (d.leaveAt != null ? d.leaveAt : Infinity);
  while (w.state !== 'sessionDone' && t < cap) {
    const wasAsk = w.state === 'round' && w.phase === 'ask';
    d.step(dt); w.update(dt); t += dt;
    if (wasAsk) askClock += dt;
    if (w.friends.some(f => !isFinite(f.x) || !isFinite(f.y))) { S.nan = true; viol('NaN'); break; }
    for (const e of w.drainEvents()) {
      voiceFor(e, V, w);
      if (w.time > leaveT() && ['prompt', 'idle', 'talkReask', 'talkIntro', 'praise', 'party'].includes((V.lines[V.lines.length - 1] || {}).kind) && V.lines[V.lines.length - 1].t === w.time) S.linesAfterLeave++;
      switch (e.type) {
        case 'level': chapT0 = w.time; roundsInChap = 0; chapSurp = 0; chapSwap = 0; chapCrit = 0; break;
        case 'round': {
          roundT0 = w.time; roundMisses = 0;
          if (e.surprise) { chapSurp++; S.surprises.push(e.surprise); }
          const r = w.cur, bad = PK.Content.validate(r);
          if (bad) viol('validate', { why: bad });
          const sig = r.topic + '|' + r.places.map(p => p.friend + ':' + PK.Content.clueKey(p.clue)).sort().join(',') + '|' + r.asks.map(a => PK.Content.clueKey(r.places[a.answer].clue)).join(',');
          if (sigs.has(sig)) viol('identicalRound', { round: e.round, level: w.level }); sigs.add(sig);
          if (o.age < 5) {
            const cs = [...new Set(r.places.map(p => p.clue.color).filter(Boolean))];
            for (const [a, b] of CLASH) if (cs.includes(a) && cs.includes(b)) viol('colourClash', { topic: r.topic, colours: cs.join('+') });
          }
          break;
        }
        case 'ask': {
          S.asksN++;
          ask = { t0: w.time, misses: 0, hinted: false };
          askClock = 0; idleSinceReset = 0; lastActive = w.time;
          const A = w._answerF(), key = PK.Content.clueKey(A.clue);
          // exactly one hidden friend matches (asks follow the friends, so this holds after a swap too)
          const hits = w.friends.filter(f => !f.found && f.state === 'hidden' && PK.Content.matches(e, f.clue, w.lang)).length;
          if (hits !== 1) viol('notOneMatch', { hits, promptKey: e.promptKey, params: e.params });
          if (e.ask > 0 && key === lastAnsKey) viol('sameValueConsecutive', { promptKey: e.promptKey, params: e.params });
          if (e.ask === 0 && key === lastAnsKey && e.promptKey !== 'p.countUp') S.crossSame++;
          lastAnsKey = key;
          break;
        }
        case 'peek': askClock = 0; idleSinceReset = 0; lastActive = w.time; break;
        case 'critterTap': askClock = 0; idleSinceReset = 0; break;
        case 'wrong': {
          roundMisses++; if (ask) ask.misses++;
          if (e.misses === cfg.hintAfterMisses) { const A = w._answerF(), p = A && w.placeById(A.home); if (!p || !(p._glowT > 0)) viol('miss2NoGlow'); }
          break;
        }
        case 'hint':
          S.hints++; if (ask) ask.hinted = true;
          if (e.idle) { S.hintsIdle++; if (w.time - lastHintT < cfg.hintCooldown - 1e-6) viol('idleHintCooldown', { gap: +(w.time - lastHintT).toFixed(2) }); }
          else if (ask && ask.misses >= cfg.hintAfterMisses) S.hintsMiss++; else S.hintsSoft++;
          lastHintT = w.time; break;
        case 'idle': {
          S.idles++;
          const k = idleSinceReset++, want = Math.min(cfg.idleMax, cfg.idleTime * Math.pow(cfg.idleBackoff, k)), gap = askClock;
          if (Math.abs(gap - want) > 0.1) viol('idleBackoff', { k, gap: +gap.toFixed(2), want });
          if (gap > cfg.idleMax + 0.05) viol('idleOver30', { gap });
          askClock = 0;
          if (V.idleSaid === 5 && w.time - lastActive < 40 && w.time < leaveT()) S.activePause++;   // auto-pause while the child IS tapping
          break;
        }
        case 'found': if (ask) { const du = w.time - ask.t0; S.asks.push(du); if (du > 60) viol('askOver60', { dur: +du.toFixed(1), hinted: ask.hinted }); ask = null; } break;
        case 'roundDone': {
          roundsInChap++; S.rounds.push({ dur: w.time - roundT0, stars: e.stars });
          const want = roundMisses === 0 ? 3 : roundMisses === 1 ? 2 : 1;
          if (e.stars !== want) viol('stars', { stars: e.stars, misses: roundMisses });
          break;
        }
        case 'swap': chapSwap++; break;
        case 'critter': chapCrit++; break;
        case 'talk': {
          talkT0 = w.time;
          const age = w.time - chapT0;
          if (roundsInChap < cfg.roundsPerLevel && !(roundsInChap >= cfg.chapterMinRounds && age > cfg.chapterTimeLimit)) viol('talkEarly', { rounds: roundsInChap, age });
          S.talks.push({ reasks: 0, glowAt: null, ok: null });
          break;
        }
        case 'talkAsk': {
          const T = S.talks[S.talks.length - 1]; T.reasks = e.n;
          const want = talkT0 + cfg.talkAskTime * e.n;
          if (Math.abs(w.time - want) > 0.05) viol('talkReaskTiming', { n: e.n, t: w.time - talkT0 });
          if (!!e.glowAnswer !== (e.n >= cfg.talkGlowAfterAsks)) viol('talkGlow', { n: e.n, glow: e.glowAnswer });
          if (e.glowAnswer && T.glowAt == null) T.glowAt = e.n;
          break;
        }
        case 'talkResult': S.talks[S.talks.length - 1].ok = e.correct; break;
        case 'levelDone': {
          const dur = w.time - chapT0;
          S.chapters.push({ dur, rounds: roundsInChap });
          if (roundsInChap >= cfg.chapterMinRounds + 1 - 1 && roundsInChap < cfg.roundsPerLevel && false) { /* ok */ }
          if (chapSurp !== 1) viol('surprisePerChapter', { n: chapSurp, rounds: roundsInChap, level: w.level });
          if (chapSwap > 1 || chapCrit > 1) viol('surpriseRepeat', { swaps: chapSwap, critters: chapCrit });
          break;
        }
      }
    }
    // a round that started after the chapter limit (≥ min rounds) = the limit was not applied
    if (V.autoPause) { S.pausedAt = w.time; S.pauseWhy = 'auto'; break; }
  }
  S.done = w.state === 'sessionDone'; S.time = w.time; S.stars = w.stars;
  if (!S.done && !S.pausedAt && !S.nan) viol('stuckSession', { state: w.state, phase: w.phase });
  if (S.done && S.time > 480) viol('sessionOver8min', { time: +S.time.toFixed(0) });
  // voice
  const ls = V.lines, praise = ls.filter(l => PRAISE[l.kind]);
  let pFast = 0; for (let i = 1; i < praise.length; i++) if (praise[i].t - praise[i - 1].t < 1.2) pFast++;
  let dense = 0; for (let i = 0, j = 0; i < ls.length; i++) { while (ls[i].t - ls[j].t > 5) j++; dense = Math.max(dense, i - j + 1); }
  S.voice = { n: ls.length, perMin: ls.length / Math.max(1, w.time / 60), praise: praise.length, praiseFast: pFast, dense5: dense, pokePip: V.pokePip,
    repeat: ls.filter(l => l.kind === 'repeat').length };
  if (pFast) viol('praiseUnder1_2s', { n: pFast });
  S.taps = d.stats ? d.stats.taps : 0;
  return S;
}

function runSlice(pairs) {
  const out = [];
  for (const [age, model] of pairs) for (let k = 0; k < N; k++)
    out.push(runOne({ age, model, seed: 20000 + k * 41 + age * 13, lang: k % 2 ? 'vi' : 'en', vp: VPS[k % VPS.length], config }));
  return out;
}

function summarize(S) {
  const by = {};
  for (const s of S) (by[s.age + '|' + s.model] = by[s.age + '|' + s.model] || []).push(s);
  const rows = [], violAll = {};
  for (const k of Object.keys(by)) {
    const A = by[k], [age, model] = k.split('|'), done = A.filter(s => s.done), cat = f => [].concat(...A.map(f));
    const ch = cat(s => s.done ? s.chapters : []), cd = ch.map(c => c.dur), rd = cat(s => s.rounds), asks = cat(s => s.asks), ses = done.map(s => s.time);
    const talks = cat(s => s.talks), vo = A.map(s => s.voice), asksN = A.reduce((a, s) => a + s.asksN, 0);
    const viol = {}; for (const s of A) for (const [v, x] of Object.entries(s.viol)) { (viol[v] = viol[v] || { n: 0, sessions: 0, ex: x.ex }).n += x.n; viol[v].sessions++; (violAll[v] = violAll[v] || []).push(x.ex); }
    rows.push({ age: +age, model, n: A.length, done: done.length, paused: A.filter(s => s.pausedAt).length, pauseAt: L.mean(A.filter(s => s.pausedAt).map(s => s.pausedAt)),
      afterLeave: L.mean(A.filter(s => s.leaveAt != null && s.pausedAt).map(s => s.pausedAt - s.leaveAt)), linesAfterLeave: L.mean(A.filter(s => s.leaveAt != null).map(s => s.linesAfterLeave)),
      chap: L.mean(cd), chapP10: L.pct(cd, 0.1), chapP90: L.pct(cd, 0.9), chapIn: cd.length ? 100 * cd.filter(x => x >= 60 && x <= 100).length / cd.length : 0,
      cut: ch.length ? 100 * ch.filter(c => c.rounds < 4).length / ch.length : 0,
      ses: L.mean(ses), sesP90: L.pct(ses, 0.9), sesMax: ses.length ? Math.max(...ses) : 0, over8: ses.filter(x => x > 480).length,
      round: L.mean(rd.map(r => r.dur)), roundP90: L.pct(rd.map(r => r.dur), 0.9), ask: L.mean(asks), askP90: L.pct(asks, 0.9), askMax: asks.length ? Math.max(...asks) : 0,
      s3: rd.length ? 100 * rd.filter(r => r.stars === 3).length / rd.length : 0, s2: rd.length ? 100 * rd.filter(r => r.stars === 2).length / rd.length : 0, s1: rd.length ? 100 * rd.filter(r => r.stars === 1).length / rd.length : 0,
      hintPerAsk: A.reduce((a, s) => a + s.hints, 0) / Math.max(1, asksN), hintIdle: A.reduce((a, s) => a + s.hintsIdle, 0) / Math.max(1, asksN), hintMiss: A.reduce((a, s) => a + s.hintsMiss, 0) / Math.max(1, asksN),
      hintSoft: A.reduce((a, s) => a + s.hintsSoft, 0) / Math.max(1, asksN), idlePerAsk: A.reduce((a, s) => a + s.idles, 0) / Math.max(1, asksN), activePause: A.reduce((a, s) => a + s.activePause, 0),
      talkN: talks.length, talkReask: talks.length ? 100 * talks.filter(x => x.reasks > 0).length / talks.length : 0, talkGlow: talks.length ? 100 * talks.filter(x => x.glowAt).length / talks.length : 0,
      talkOk: talks.length ? 100 * talks.filter(x => x.ok).length / talks.length : 0,
      surpSwap: cat(s => s.surprises).filter(x => x === 'swap').length, surpCrit: cat(s => s.surprises).filter(x => x === 'critter').length,
      crossSame: asksN ? 100 * A.reduce((a, s) => a + s.crossSame, 0) / asksN : 0,
      vPerMin: L.mean(vo.map(v => v.perMin)), vDense: Math.max(...vo.map(v => v.dense5)), vPraiseFast: vo.reduce((a, v) => a + v.praiseFast, 0), vPraise: vo.reduce((a, v) => a + v.praise, 0),
      pokePip: vo.reduce((a, v) => a + v.pokePip, 0), repeat: vo.reduce((a, v) => a + v.repeat, 0), viol });
  }
  rows.sort((a, b) => a.age - b.age || MODELS.indexOf(a.model) - MODELS.indexOf(b.model));
  return { rows, violAll };
}

function table(rows) {
  const f = x => (+x).toFixed(1), p = x => (+x).toFixed(0);
  let md = '| age | model | done/n (auto-paused @s) | chapter mean p10–p90 (s) · in 60–100 % · cut % | session mean/p90/max (s) · >8 min | round mean/p90 | ask mean/p90/max | ★★★/★★/★ % | hints/ask (miss·idle·soft) | idle/ask · active auto-pauses | Talk n · re-asked % · glowed % · right % | surprise swap/critter | voice lines/min · max in 5 s · praise <1.2 s / praise | Kai taps (pokePip) → repeats spoken | violations |\n';
  md += '|' + Array(15).fill('---').join('|') + '|\n';
  for (const r of rows) {
    const v = Object.entries(r.viol).map(([k, x]) => `${k} ${x.n}`).join(', ') || '–';
    md += `| ${r.age} | ${r.model} | ${r.done}/${r.n}${r.paused ? ` (${r.paused} @${p(r.pauseAt)}${r.afterLeave ? `, ${p(r.afterLeave)} s after leaving, ${f(r.linesAfterLeave)} lines` : ''})` : ''} | ${f(r.chap)} ${p(r.chapP10)}–${p(r.chapP90)} · ${p(r.chapIn)} · ${p(r.cut)} | ${p(r.ses)}/${p(r.sesP90)}/${p(r.sesMax)} · ${r.over8} | ${f(r.round)}/${f(r.roundP90)} | ${f(r.ask)}/${f(r.askP90)}/${p(r.askMax)} | ${p(r.s3)}/${p(r.s2)}/${p(r.s1)} | ${r.hintPerAsk.toFixed(2)} (${r.hintMiss.toFixed(2)}·${r.hintIdle.toFixed(2)}·${r.hintSoft.toFixed(2)}) | ${r.idlePerAsk.toFixed(2)} · ${r.activePause} | ${r.talkN} · ${p(r.talkReask)} · ${p(r.talkGlow)} · ${p(r.talkOk)} | ${r.surpSwap}/${r.surpCrit} | ${f(r.vPerMin)} · ${r.vDense} · ${r.vPraiseFast}/${r.vPraise} | ${r.pokePip} → ${r.repeat} | ${v} |\n`;
  }
  return md;
}

module.exports = { runOne, summarize, table, makeModel };
if (require.main !== module) { /* library */ } else if (args.includes('--worker')) {
  process.on('message', m => { process.send(runSlice(m.pairs), () => process.exit(0)); });
} else {
  const t0 = Date.now(), slices = [];
  for (let j = 0; j < JOBS; j++) slices.push([]);
  const pairs = []; for (const a of AGES) for (const m of MODELS) pairs.push([a, m]);
  pairs.forEach((pm, i) => slices[i % JOBS].push(pm));
  Promise.all(slices.filter(s => s.length).map(sl => new Promise((res, rej) => {
    const c = fork(__filename, [...args, '--worker']), parts = [];
    c.on('message', r => parts.push(...r));
    c.on('exit', code => (code ? rej(new Error('worker ' + code)) : res(parts)));
    c.send({ pairs: sl });
  }))).then(parts => {
    const S = [].concat(...parts), { rows, violAll } = summarize(S);
    let md = `## Rule audit "${TAG}" — ${S.length} sessions${PATCH.length ? ' · patch ' + PATCH.join(',') : ''}${Object.keys(config).length ? ' · config ' + JSON.stringify(config) : ''}\n\n` + table(rows);
    md += '\n### Violations (first repro per kind)\n\n';
    for (const [k, ex] of Object.entries(violAll)) md += `- **${k}** in ${ex.length} sessions · e.g. ${JSON.stringify(ex[0])}\n`;
    md += `\n_${((Date.now() - t0) / 1000).toFixed(0)} s wall_\n`;
    const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'hs_rules_' + TAG + '.md'), md);
    fs.writeFileSync(path.join(out, 'hs_rules_' + TAG + '.json'), JSON.stringify(rows, null, 1));
    console.log(md);
  });
}
