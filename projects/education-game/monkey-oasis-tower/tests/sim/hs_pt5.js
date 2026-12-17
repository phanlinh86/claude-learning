#!/usr/bin/env node
// Mimo's Oasis Tower — high-speed playtester sim #5 (report-only; never edits game/js). Focus: the PALM SEESAW loop.
//   node tests/sim/hs_pt5.js [--n 30] [--ages 3,4,5,6,7] [--models typical,slow3,…] [--config '{…}'] [--jobs 2] [--tag x] [--fps 60]
// Per session (real input API through the child models of hs_models.js, no voice / ask gate = speed mode):
//   · every send: tap → pad → cocoFall → thunk → launch → land | wrong bonk (+ home), per phase; "waiting" = tap → launch
//   · off-tower: a right block whose contact is > landWithin·LW from the block below; a wrong bonk farther than 1·LW from the top
//   · off-screen: any flying / bouncing / homing block whose box leaves the screen (and the safe area), the flying coconut
//     (while alpha > 0.3) leaving the screen
//   · spammer economics: presses that do nothing (locked / null) per accepted send, time from a land to the next open ask
//   · content: wrong answers per topic (+ chance level 1 − 1/k), choices per ask, identical towers in a session (roundSig),
//     the same answer block twice in a row, the same prompt (promptKey + params) twice in a row, the answer's slot spread
//   · Talk: duration (talk → levelDone), re-asks, right %; hints per ask; stars; chapter / tower / session time
// Output: tests/sim/out/pt5_<tag>.md + .json (git-ignored).
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const L = require('./lib');
const M = require('./hs_models');
const OT = L.OT;

const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +get('n', 30), config = JSON.parse(get('config', '{}'));
const MODELS = get('models', 'typical,slow3,dropHigh,dragger,spammer,tapper,bot0.5,bot1').split(','), AGES = get('ages', '3,4,5,6,7').split(',').map(Number);
const TAG = get('tag', 'pt5'), JOBS = +get('jobs', 2), DT = 1 / +get('fps', 60);
const VPS = Object.keys(L.VIEWPORTS);

function runOne(o) {
  const vp = L.VIEWPORTS[o.vp];
  const w = new OT.World({ seed: o.seed, age: o.age, lang: o.lang, config: o.config || {} });
  w.setViewport(vp.W, vp.H, vp.ins);
  const d = M.makeModel(o.model, w, o.age, o.seed + 1);
  const S = { model: o.model, age: o.age, vp: o.vp, sends: [], asks: [], rounds: [], chapters: [], talks: [], presses: 0, dead: 0,
    offScreen: 0, offLift: 0, cocoOver: 0, offSafe: 0, offTop: 0, cocoOff: 0, offTower: 0, bonkFar: 0, landToAsk: [], sigs: {}, dupRounds: 0, sameAns: 0, samePrompt: 0,
    asksN: 0, hints: 0, done: false, time: 0, nan: false, lockedEv: 0, seesawBusy: 0, askOpen: 0 };
  // count presses: wrap pointerDown (every press of the child; 'locked' / null on a block = a dead press)
  const pd = w.pointerDown.bind(w);
  w.pointerDown = (x, y) => { const r = pd(x, y); if (w.state === 'round') { S.presses++; if (r === 'locked' || r === null) S.dead++; } return r; };
  w.newSession();
  const live = {}; let ask = null, roundT0 = 0, chapT0 = 0, nr = 0, talkT0 = -1, talkAsks = 0, lastLand = -1, prevAns = null, prevPrompt = null, t = 0;
  const flagged = {};
  while (w.state !== 'sessionDone' && t < 1500) {
    w.setBreeze(Math.min(1, 0.03 + Math.abs(w.wind)));
    d.step(DT); w.update(DT); t += DT;
    if (w.pieces.some(p => !isFinite(p.x) || !isFinite(p.y))) { S.nan = true; break; }
    const Ly = w.layout, ins = Ly.ins;
    if (w.state === 'round' && w.seesaw && w.seesaw.pieceId) S.seesawBusy += DT;
    if (w.state === 'round' && w.phase === 'ask') S.askOpen += DT;
    // off-screen checks for moving blocks
    for (const p of w.pieces) {
      if (!['lift', 'fall', 'bounce', 'home'].includes(p.state)) continue;
      const hw = p.bw / 2 * 1.08, hh = p.bh / 2 * 1.08, f = flagged[p.id] = flagged[p.id] || {};
      if (!f.s && (p.x - hw < 0 || p.x + hw > Ly.W || p.y + hh > Ly.H || p.y - hh < 0)) { f.s = 1; S.offScreen++; if (p.y - hh < 0) S.offTop++; if (p.state === 'lift') S.offLift++; }
      if (!f.i && (p.x - hw < ins.left || p.x + hw > Ly.W - ins.right || p.y - hh < ins.top || p.y + hh > Ly.H - ins.bottom)) { f.i = 1; S.offSafe++; }
    }
    const K = w.seesaw && w.seesaw.coco;
    if (K && K.state !== 'gone' && K.a > 0.3 && !K._ov && w.pieces.some(p => (p.state === 'in' || p.state === 'rest') && Math.abs(p.x - K.x) < p.bw / 2 + K.r && Math.abs(p.y - K.y) < p.bh / 2 + K.r)) { K._ov = 1; S.cocoOver++; }
    if (K && K.state !== 'gone' && K.a > 0.3 && !K._flag && (K.x - K.r < 0 || K.x + K.r > Ly.W || K.y + K.r > Ly.H)) { K._flag = 1; S.cocoOff++; }
    for (const e of w.drainEvents()) {
      const now = w.time;
      switch (e.type) {
        case 'level': chapT0 = now; nr = 0; break;
        case 'round': roundT0 = now; break;
        case 'ask': {
          S.asksN++;
          const k = w.pieces.filter(p => p.askIdx === w.ask).length;
          const ps = w.pieces.filter(p => p.askIdx === w.ask).sort((a, b) => a.x - b.x), a = w.pieceById(e.answerId);
          ask = { t0: now, topic: w.topic, key: e.promptKey, k, wrong: 0, slot: ps.indexOf(a), hint: false };
          const ans = a ? OT.Content.blockKey(a.block) : null, pr = e.promptKey + JSON.stringify(e.params);
          if (ans && ans === prevAns) S.sameAns++;
          if (pr === prevPrompt) S.samePrompt++;
          prevAns = ans; prevPrompt = pr;
          if (lastLand >= 0) { S.landToAsk.push(now - lastLand); lastLand = -1; }
          break;
        }
        case 'round_sig': break;
        case 'drop': if (e.via || e.assisted) live[e.pieceId] = { t0: now, via: e.via || 'assist', right: e.right }; break;
        case 'pad': if (live[e.pieceId]) live[e.pieceId].pad = now; break;
        case 'cocoFall': { const s = live[w.seesaw.pieceId]; if (s) s.coco = now; break; }
        case 'thunk': { const s = live[w.seesaw.pieceId]; if (s) s.thunk = now; break; }
        case 'launch': if (live[e.pieceId]) { live[e.pieceId].launch = now; live[e.pieceId].vy = e.vy; } break;
        case 'land': {
          const s = live[e.pieceId]; if (s) { s.end = now; s.kind = 'land'; S.sends.push(s); delete live[e.pieceId]; }
          const top = w.tower.blocks[e.n - 1], below = w.tower.blocks[e.n - 2];
          if (top && Math.abs(top.dx - (below ? below.dx : 0)) > w.cfg.landWithin * Ly.LW + 0.5) S.offTower++;
          if (w.cur && e.n < w.cur.n) lastLand = now; break;
        }
        case 'wrong': {
          if (ask) ask.wrong++;
          const s = live[e.pieceId]; if (s) { s.end = now; s.kind = 'wrong'; S.sends.push(s); delete live[e.pieceId]; }
          if (Math.abs(e.x - w.towerTop().x) > Ly.LW) S.bonkFar++;
          break;
        }
        case 'locked': S.lockedEv++; break;
        case 'hint': S.hints++; if (ask) ask.hint = true; break;
        case 'stack': if (ask) { ask.dur = now - ask.t0; S.asks.push(ask); ask = null; } break;
        case 'roundDone': {
          nr++; S.rounds.push({ dur: now - roundT0, stars: e.stars });
          break;
        }
        case 'talk': talkT0 = now; talkAsks = 0; break;
        case 'talkAsk': talkAsks++; break;
        case 'talkResult': S.talks.push({ right: e.correct, answerAt: now - talkT0, reasks: talkAsks }); break;
        case 'levelDone': if (S.talks.length) S.talks[S.talks.length - 1].dur = now - talkT0; S.chapters.push({ dur: now - chapT0, rounds: nr }); break;
      }
    }
    // a round's signature (identical tower within the SESSION, across chapters)
    if (w.cur && w.cur !== S._cur) {
      S._cur = w.cur; const sg = OT.Content.roundSig(w.cur);
      if (S.sigs[sg]) S.dupRounds++; S.sigs[sg] = 1;
    }
  }
  delete S._cur; S.nRounds = Object.keys(S.sigs).length; delete S.sigs;
  S.done = w.state === 'sessionDone'; S.time = w.time;
  return S;
}

function runSlice(pairs) {
  const out = [];
  for (const [age, model] of pairs) for (let k = 0; k < N; k++)
    out.push(runOne({ age, model, seed: 9100 + k * 37 + age * 11, lang: k % 2 ? 'vi' : 'en', vp: VPS[k % VPS.length], config }));
  return out;
}

const mean = L.mean, pct = L.pct, f1 = L.f1, f2 = x => (+x).toFixed(2), p0 = x => (+x).toFixed(0);
function summarize(all) {
  const by = {};
  for (const s of all) (by[s.age + '|' + s.model] = by[s.age + '|' + s.model] || []).push(s);
  const rows = [];
  for (const key of Object.keys(by)) {
    const A = by[key], [age, model] = key.split('|');
    const sends = [].concat(...A.map(s => s.sends)), right = sends.filter(s => s.kind === 'land'), tapR = right.filter(s => s.via === 'tap');
    const tl = tapR.map(s => s.end - s.t0), wait = sends.filter(s => s.launch).map(s => s.launch - s.t0);
    const hop = sends.filter(s => s.pad).map(s => s.pad - s.t0), fall = sends.filter(s => s.thunk && s.coco).map(s => s.thunk - s.coco), fly = right.filter(s => s.launch).map(s => s.end - s.launch);
    const asks = [].concat(...A.map(s => s.asks)), chaps = [].concat(...A.filter(s => s.done).map(s => s.chapters)), rounds = [].concat(...A.map(s => s.rounds));
    const talks = [].concat(...A.map(s => s.talks)), ses = A.filter(s => s.done).map(s => s.time);
    const topics = {};
    for (const a of asks) { const T = topics[a.topic] = topics[a.topic] || { n: 0, w: 0, wrongAny: 0, k: 0 }; T.n++; T.w += a.wrong; T.wrongAny += a.wrong ? 1 : 0; T.k += a.k; }
    const sum = f => A.reduce((a, s) => a + f(s), 0);
    const st = v => rounds.length ? 100 * rounds.filter(r => r.stars === v).length / rounds.length : 0;
    const k3 = asks.filter(a => a.k === 3), slot = i => k3.length ? 100 * k3.filter(a => a.slot === i).length / k3.length : 0;
    rows.push({ age: +age, model, n: A.length, done: A.filter(s => s.done).length, nan: A.filter(s => s.nan).length,
      sends: sends.length, tapRight: tl.length, tl: mean(tl), tlP50: pct(tl, 0.5), tlP90: pct(tl, 0.9), tlMax: tl.length ? Math.max(...tl) : 0,
      over17: tl.length ? 100 * tl.filter(x => x > 1.7).length / tl.length : 0,
      hop: mean(hop), fall: mean(fall), fly: mean(fly), wait: mean(wait), waitMax: wait.length ? Math.max(...wait) : 0,
      offTower: sum(s => s.offTower), bonkFar: sum(s => s.bonkFar), offScreen: sum(s => s.offScreen), offLift: sum(s => s.offLift), offTop: sum(s => s.offTop), offSafe: sum(s => s.offSafe), cocoOff: sum(s => s.cocoOff), cocoOver: sum(s => s.cocoOver), cocoOffP: sum(s => L.VIEWPORTS[s.vp].H > L.VIEWPORTS[s.vp].W ? s.cocoOff : 0),
      presses: sum(s => s.presses), dead: sum(s => s.dead), landToAsk: mean([].concat(...A.map(s => s.landToAsk))),
      busyShare: 100 * sum(s => s.seesawBusy) / Math.max(1, sum(s => s.time)), askShare: 100 * sum(s => s.askOpen) / Math.max(1, sum(s => s.time)),
      ses: mean(ses), sesP90: pct(ses, 0.9), sesMax: ses.length ? Math.max(...ses) : 0,
      chap: mean(chaps.map(c => c.dur)), chapP90: pct(chaps.map(c => c.dur), 0.9), cut: chaps.length ? 100 * chaps.filter(c => c.rounds < 4).length / chaps.length : 0,
      round: mean(rounds.map(r => r.dur)), roundMax: rounds.length ? Math.max(...rounds.map(r => r.dur)) : 0,
      ask: mean(asks.map(a => a.dur)), askP90: pct(asks.map(a => a.dur), 0.9), askMax: asks.length ? Math.max(...asks.map(a => a.dur)) : 0, stuck: asks.filter(a => a.dur > 60).length,
      wrong: mean(asks.map(a => a.wrong)), hints: sum(s => s.hints) / Math.max(1, asks.length),
      s3: st(3), s2: st(2), s1: st(1), slot0: slot(0), slot1: slot(1), slot2: slot(2),
      dup: sum(s => s.dupRounds), nRounds: sum(s => s.nRounds), sameAns: 100 * sum(s => s.sameAns) / Math.max(1, sum(s => s.asksN)), samePrompt: 100 * sum(s => s.samePrompt) / Math.max(1, sum(s => s.asksN)),
      talkDur: mean(talks.filter(x => x.dur).map(x => x.dur)), talkP90: pct(talks.filter(x => x.dur).map(x => x.dur), 0.9), talkRight: talks.length ? 100 * talks.filter(x => x.right).length / talks.length : 0,
      talkReask: talks.length ? 100 * talks.filter(x => x.reasks).length / talks.length : 0,
      topics: Object.fromEntries(Object.entries(topics).map(([k, T]) => [k, { n: T.n, wrong: T.w / T.n, anyWrong: 100 * T.wrongAny / T.n, k: T.k / T.n }])) });
  }
  rows.sort((a, b) => a.age - b.age || MODELS.indexOf(a.model) - MODELS.indexOf(b.model));
  return rows;
}

function tables(rows) {
  let md = '### Seesaw sends (tap → land of the RIGHT block; wait = tap → launch, i.e. hop + coconut)\n\n| age | model | sends | tap→land mean / p50 / p90 / max s | > 1.7 s % | hop / coconut fall / launch→land s | wait (tap→launch) mean / max s | land → next ask open (inside a tower) s | seesaw busy % of session | ask open % | presses / dead presses (locked·null) | off tower / bonk far | block off screen (top; on the seesaw) / off safe area | coconut off screen | coconut (α > 0.3) over a dealt / resting block |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const r of rows) md += `| ${r.age} | ${r.model} | ${r.sends} | ${f2(r.tl)} / ${f2(r.tlP50)} / ${f2(r.tlP90)} / ${f2(r.tlMax)} | ${f1(r.over17)} | ${f2(r.hop)} / ${f2(r.fall)} / ${f2(r.fly)} | ${f2(r.wait)} / ${f2(r.waitMax)} | ${f2(r.landToAsk)} | ${p0(r.busyShare)} | ${p0(r.askShare)} | ${r.presses} / ${r.dead} (${p0(100 * r.dead / Math.max(1, r.presses))} %) | ${r.offTower} / ${r.bonkFar} | ${r.offScreen} (${r.offTop}; seesaw ${r.offLift}) / ${r.offSafe} | ${r.cocoOff} (portrait ${r.cocoOffP}) | ${r.cocoOver} |\n`;
  md += '\n### Time, help, stars, content\n\n| age | model | done/n | session mean / p90 / max s | chapter mean / p90 s | 4th tower cut % | tower mean / max s | ask mean / p90 / max s | ask > 60 s | wrong / ask | hints / ask | ★★★/★★/★ % | slot L/M/R % (3 choices) | identical towers in a session / towers | same answer block twice in a row % | same prompt twice in a row % | Talk mean / p90 s, right %, re-asked % |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n';
  for (const r of rows) md += `| ${r.age} | ${r.model} | ${r.done}/${r.n}${r.nan ? ' NaN ' + r.nan : ''} | ${p0(r.ses)} / ${p0(r.sesP90)} / ${p0(r.sesMax)} | ${f1(r.chap)} / ${f1(r.chapP90)} | ${p0(r.cut)} | ${f1(r.round)} / ${p0(r.roundMax)} | ${f1(r.ask)} / ${f1(r.askP90)} / ${p0(r.askMax)} | ${r.stuck} | ${f2(r.wrong)} | ${f2(r.hints)} | ${p0(r.s3)}/${p0(r.s2)}/${p0(r.s1)} | ${p0(r.slot0)}/${p0(r.slot1)}/${p0(r.slot2)} | ${r.dup} / ${r.nRounds} | ${f1(r.sameAns)} | ${f1(r.samePrompt)} | ${f1(r.talkDur)} / ${f1(r.talkP90)}, ${p0(r.talkRight)}, ${p0(r.talkReask)} |\n`;
  md += '\n### Wrong answers per topic (wrong / ask, asks with ≥ 1 wrong %, choices per ask; chance for a random tap ≈ 1 − 1/k)\n\n| age | model | topics |\n|---|---|---|\n';
  for (const r of rows) md += `| ${r.age} | ${r.model} | ${Object.entries(r.topics).map(([k, T]) => `${k} ${f2(T.wrong)} / ${p0(T.anyWrong)} % / k ${f1(T.k)}`).join(' · ')} |\n`;
  return md;
}

module.exports = { runOne, summarize, tables };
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
    const all = [].concat(...parts), rows = summarize(all);
    const md = `## hs_pt5 "${TAG}" — ${all.length} sessions (${N} per age × model, fps ${Math.round(1 / DT)})${Object.keys(config).length ? ' · config ' + JSON.stringify(config) : ''}\n\n` +
      tables(rows) + `\n_${((Date.now() - t0) / 1000).toFixed(0)} s wall · tests/sim/hs_pt5.js_\n`;
    const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'pt5_' + TAG + '.json'), JSON.stringify(rows, null, 1));
    fs.writeFileSync(path.join(out, 'pt5_' + TAG + '.md'), md);
    console.log(md);
  });
}
