#!/usr/bin/env node
// High-speed playtest (report-only): ages × drivers × viewports × langs on all cores, on top of lib.runSession, plus an
// event tap (drainEvents is wrapped inside the sim only) for Talk accuracy, hint sources, peek / mismatch-show times,
// surprise frequency and chapter-by-index durations. Optional CONFIG overrides for before/after evidence.
//   node tests/sim/pt_speed.js --n 30 --name base
//   node tests/sim/pt_speed.js --n 30 --name prop --config '{"pairsByAge":{"4":[3,3,3,4]}}' --ages 3,4 --drivers typical,slow3
'use strict';
const path = require('path');
const fs = require('fs');
const os = require('os');
const { Worker, isMainThread, parentPort } = require('worker_threads');

const DRIVERS = ['bot0.3', 'bot0.6', 'bot0.9', 'typical', 'careful4', 'slow3', 'tapper', 'spammer', 'absent'];
const VPS = ['iphoneP', 'iphoneL', 'ipadL', 'ipadP'];

function compact(m) {
  return {
    age: m.age, lang: m.lang, vp: m.vp, driver: m.driver, seed: m.seed, done: m.done, endState: m.endState,
    sessionTime: m.sessionTime, simTime: m.simTime, stars: m.stars,
    chapters: m.chapters.map(c => ({ topic: c.topic, dur: c.end !== null ? c.end - c.start : null, stars: c.stars, rounds: c.rounds })),
    rounds: m.rounds.map(r => ({ l: r.level, r: r.round, topic: r.topic, dur: r.end !== null ? r.end - r.start : null, ia: r.interactiveAt,
      n: r.cards, sp: r.surprise, wrong: r.wrong, hints: r.hints, idles: r.idles, stars: r.stars })),
    hints: m.hints, idles: m.idles, idleGaps: m.idleGaps, wrongs: m.wrongs, corrects: m.corrects, talkAsks: m.talkAsks,
    stuck: m.stuck.length, stuckKinds: m.stuck.slice(0, 3), slow: m.slow.length, invariant: m.invariant.length, errors: m.errors.slice(0, 2),
    offscreen: m.offscreen, homesSeen: m.homesSeen, packShrinkMin: m.packShrinkMin, packFail: m.packFail, critters: m.critters, critterTaps: m.critterTaps,
    content: m.content.length ? m.content : undefined
  };
}

function runOne(j) {
  const L = require('./lib'), BS = L.BS, P = BS.World.prototype;
  if (!P._ptWrapped) {
    const orig = P.drainEvents;
    P.drainEvents = function () { const ev = orig.call(this); if (this._ptSink) this._ptSink(ev, this); return ev; };
    P._ptWrapped = true;
  }
  const x = { talk: [], hintSrc: { streak: 0, idle: 0, other: 0 }, peek: [], misShow: [], surpriseRounds: 0, rounds: 0, firstTap: [] };
  let peekT = null, misT = null, playT = null, tapped = false;
  P._ptSink = function (ev, w) {
    const types = ev.map(e => e.type);
    for (const e of ev) {
      if (e.type === 'round') { x.rounds++; if (e.surprise) x.surpriseRounds++; tapped = false; }
      if (e.type === 'peek') peekT = w.time;
      if (e.type === 'hide' && peekT !== null) { x.peek.push(w.time - peekT); peekT = null; }
      if (e.type === 'play') playT = w.time;
      if (e.type === 'flip' && !tapped && playT !== null) { tapped = true; x.firstTap.push(w.time - playT); }
      if (e.type === 'mismatch') misT = w.time;
      if (e.type === 'talkResult') x.talk.push(e.correct ? 1 : 0);
      if (e.type === 'hint') x.hintSrc[types.includes('mismatch') ? 'streak' : types.includes('idle') ? 'idle' : 'other']++;
    }
    // mismatch show: from the mismatch to the first stone turning back (open target 0 → 'clack' landing comes later; use clack)
    if (misT !== null && types.includes('clack')) { x.misShow.push(w.time - misT); misT = null; }
  };
  const m = L.runSession(j);
  const c = compact(m); c.x = x; c.cfgKey = j.cfgKey;
  return c;
}

function jobs(o) {
  const J = []; let seed = o.seed0;
  for (const driver of o.drivers) for (const age of o.ages) {
    const n = driver === 'absent' ? Math.max(2, Math.round(o.n / 6)) : o.n;
    for (let k = 0; k < n; k++) J.push({ age, driver, lang: k % 2 ? 'vi' : 'en', vp: VPS[k % 4], seed: seed++, config: o.config,
      maxTime: driver === 'absent' ? 600 : 1800 });
  }
  return J;
}

if (isMainThread && require.main === module) {
  const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
  const o = { n: +get('n', 20), config: JSON.parse(get('config', '{}')), drivers: get('drivers', DRIVERS.join(',')).split(','),
    ages: get('ages', '3,4,5,6,7').split(',').map(Number), seed0: +get('seed0', 20000) };
  const name = get('name', 'speed'), J = jobs(o), t0 = Date.now(), res = [];
  const nw = Math.min(os.cpus().length, J.length); let next = 0, left = nw;
  for (let k = 0; k < nw; k++) {
    const wk = new Worker(__filename);
    const feed = () => wk.postMessage(next < J.length ? J[next++] : null);
    wk.on('message', (r) => {
      if (r === 'bye') { if (--left === 0) done(); return; }
      res.push(r); feed();
    });
    wk.on('error', (e) => { console.error(e); process.exit(1); });
    feed();
  }
  function done() {
    const out = path.join(__dirname, 'out'); fs.mkdirSync(out, { recursive: true });
    fs.writeFileSync(path.join(out, 'speed_' + name + '.json'), JSON.stringify({ name, config: o.config, sessions: res }));
    console.log(`${res.length} sessions in ${((Date.now() - t0) / 1000).toFixed(0)} s → tests/sim/out/speed_${name}.json`);
  }
} else if (!isMainThread) {
  parentPort.on('message', (j) => {
    if (j === null) { parentPort.postMessage('bye'); parentPort.close(); return; }
    parentPort.postMessage(runOne(j));
  });
}
