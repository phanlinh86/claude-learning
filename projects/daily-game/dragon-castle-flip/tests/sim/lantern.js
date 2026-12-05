// Smidge's Castle Flip — firefly-lantern sims (headless, all cores). Report-only: never edits game/.
// Player models (kid 4 / kid 4–6 / kid 6, casual adult, bot 0.5, bot 0.9) × Easy/Normal/Hard: survival and time per
// chapter, the multiplier players reach, how often the lantern dims (comboDrop) and how often that happens with NO
// firefly passing Smidge in the whole window ("starved" = the track ran out of fireflies, not the player).
//   node tests/sim/lantern.js [--seeds N=40] [--time S=420]   → stdout + tests/sim/results/lantern.md
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const L = require('./lib');
const P = require('./players');

const PLAYERS = {
  kid4: (SF, s) => P.kidPlayer(SF, s, { name: 'kid4', react: [0.8, 1.1], bias: 0.12, errSd: 0.22, forget: 0.08, randomRate: 0.12, misread: 0.10, double: 0.15 }),
  kid: (SF, s) => P.kidPlayer(SF, s),
  kid6: (SF, s) => P.kidPlayer(SF, s, { name: 'kid6', react: [0.6, 0.8], bias: 0.06, errSd: 0.14, forget: 0.03, randomRate: 0.05, misread: 0.04, double: 0.06 }),
  adult: (SF, s) => P.adultPlayer(SF, s),
  bot05: SF => P.botPlayer(SF, 0.5),
  bot09: SF => P.botPlayer(SF, 0.9)
};
const LABEL = { kid4: 'kid, struggling 4 y', kid: 'kid 4–6 (base)', kid6: 'kid, steady 6 y', adult: 'casual adult', bot05: 'bot skill 0.5', bot09: 'bot skill 0.9' };
const DIFFS = ['easy', 'normal', 'hard'];

if (!isMainThread) {
  const SF = L.makeRF(workerData.overrides ? { overrides: workerData.overrides } : {});
  parentPort.on('message', job => {
    if (job === 'exit') process.exit(0);
    const out = job.seeds.map(s => { const m = L.runGame(SF, PLAYERS[job.player](SF, s), { diff: job.diff, seed: s, maxTime: job.time }); delete m.pstats; return m; });
    parentPort.postMessage({ key: job.player + '|' + job.diff, out });
  });
  return;
}

const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const SEEDS = +arg('--seeds', 40), TIME = +arg('--time', 420);
const overrides = arg('--cfg', null) ? JSON.parse(arg('--cfg')) : null;
const ONLYP = arg('--players', null), ONLYD = arg('--diffs', null);
const PL = ONLYP ? ONLYP.split(',') : Object.keys(PLAYERS), DF = ONLYD ? ONLYD.split(',') : DIFFS;
const queue = [];
for (const d of DF) for (const p of PL) for (let a = 1; a <= SEEDS; a += 10) {
  const seeds = []; for (let s = a; s < a + 10 && s <= SEEDS; s++) seeds.push(s);
  queue.push({ player: p, diff: d, seeds, time: TIME });
}
const res = {}, total = queue.length; let done = 0;
const t0 = Date.now();
const n = Math.max(1, Math.min(os.cpus().length, 8));
for (let k = 0; k < n; k++) {
  const wk = new Worker(__filename, { workerData: { overrides } });
  const next = () => { const j = queue.shift(); if (j) wk.postMessage(j); else wk.postMessage('exit'); };
  wk.on('message', msg => {
    (res[msg.key] = res[msg.key] || []).push(...msg.out);
    if (++done === total) report(); else next();
  });
  next();
}

function report() {
  const out = ['# Firefly lantern sims', '',
    SEEDS + ' rounds × ≤ ' + TIME + ' s per row, 960×540, dt 1/60. ' + (overrides ? 'Overrides: `' + JSON.stringify(overrides) + '`. ' : '') +
    'Generated ' + new Date().toISOString().slice(0, 10) + ' in ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s.', '',
    '"starved" = a comboDrop with no firefly passing Smidge (caught or missed) during the whole lantern window before it. ' +
    'Gaps = time between consecutive fireflies passing Smidge while the timer runs (per chapter; p50/p90 are the median of the per-round values).', ''];
  for (const d of DF) {
    const rows = PL.map(p => [LABEL[p], L.summarise(res[p + '|' + d])]);
    out.push('## ' + d + ' (lantern window ' + ({ easy: 8, normal: 6, hard: 4.5 })[d] + ' s)', '');
    out.push(L.table(rows, 'player', L.COLS.floors.concat([['surv p50 s', 'surv50', 0], ['hits/min', 'hitsPerMin', 2]])), '');
    out.push(L.table(rows, 'player', L.COLS.lantern.concat([['catches at ×2+ %', 'multShare', 0], ['reach ×6 %', 'mult6', 0], ['caught %', 'catchRate', 0]])), '');
  }
  const txt = out.join('\n');
  console.log(txt);
  const dir = path.join(__dirname, 'results'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, arg('--out', 'lantern') + '.md'), txt + '\n');
  process.exit(0);
}
