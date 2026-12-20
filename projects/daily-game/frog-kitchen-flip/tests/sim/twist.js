// Mochi's Snowy Kitchen — high-speed playtest of the TWIST (the firefly lantern), before vs after the proposal.
// Report-only: never edits game/. The proposal's world.js is built in memory from tests/sim/twist-patch.js.
//
//   node tests/sim/twist.js [--variants base,prop] [--players kid,adult,...] [--diffs easy,normal] [--seeds 100]
//                           [--time 330] [--out twist]          → stdout + tests/sim/results/<out>.md / .json
//
// Extra metrics on top of lib.runGame (hooked per world instance):
//  - every lantern drop (comboDrop) is classified by what passed Mochi during the window before it:
//      starved  = no firefly passed at all (the TRACK's fault — must stay ≈ 0 %)
//      skipped  = fireflies passed, but only on the other surface / in the air (the player chose not to flip)
//      missed   = a firefly on Mochi's own surface passed un-caught (mid-flip, hover timing)
//  - "free supply": share of the passing fireflies that were on the surface Mochi was on (caught by just running)
//  - the multiplier over time (time-average × per 30 s of play)
'use strict';
const fs = require('fs');
const os = require('os');
const path = require('path');
const { Worker, isMainThread, parentPort, workerData } = require('worker_threads');
const L = require('./lib');
const P = require('./players');

const PLAYERS = {
  kid3: (MK, s) => P.kidPlayer(MK, s, { name: 'kid3', react: [0.9, 1.3], bias: 0.15, errSd: 0.26, forget: 0.12, distract: 0.12, randomRate: 0.15, misread: 0.12, double: 0.18, chase: 0.45 }),
  kid4: (MK, s) => P.kidPlayer(MK, s, { name: 'kid4', react: [0.8, 1.1], bias: 0.12, errSd: 0.22, forget: 0.08, randomRate: 0.12, misread: 0.10, double: 0.15 }),
  kid: (MK, s) => P.kidPlayer(MK, s),
  kid6: (MK, s) => P.kidPlayer(MK, s, { name: 'kid6', react: [0.6, 0.8], bias: 0.06, errSd: 0.14, forget: 0.03, randomRate: 0.05, misread: 0.04, double: 0.06 }),
  adult: (MK, s) => P.adultPlayer(MK, s),
  careless: (MK, s) => P.hazardOnly(MK, s),
  bot05: MK => P.botPlayer(MK, 0.5),
  bot07: MK => P.botPlayer(MK, 0.7),
  bot09: MK => P.botPlayer(MK, 0.9),
  spam: (MK, s) => P.spamPlayer(MK, s, 250),
  never: () => P.neverTap()
};
const LABEL = {
  kid3: 'kid, 3 y (slowest model)', never: 'never-flip idler',
  kid4: 'kid, struggling 4 y', kid: 'kid 4–6 (base)', kid6: 'kid, steady 6 y', adult: 'casual adult (chases safely)',
  careless: 'careless adult (never flips for fireflies)', bot05: 'bot 0.5 (no optional flips)', bot07: 'bot 0.7', bot09: 'bot 0.9', spam: 'spam tap 4/s'
};
const BASE_SPARSE = { zones: [0, 1, 2, 3].reduce((o, k) => (o[k] = { line: 0.3, arc: 0.3 }, o), {}), gen: { patternEvery: 8 }, combo: { window: { easy: 5, normal: 4, hard: 3 } } };
// variant: { patch: use the proposal's world.js, ov: CONFIG overrides on top }
const VARIANTS = {
  base: { patch: false, ov: null, label: 'BEFORE (current game)' },
  sparse: { patch: false, ov: BASE_SPARSE, label: 'sparse only (MECHANICS §7 sweep: line/arc 0.3, patternEvery 8, windows 5/4/3)' },
  prop: { patch: true, ov: null, label: 'AFTER (proposal.patch)' },
  // the dragon-castle-flip world.js (firefly figure-eight + its smaller hover box + its light curve), same hazard
  // and leaf RNG streams: track-for-track comparison of the snowflake swirl vs the fireflies
  old: { old: true, ov: null, label: 'OLD fireflies (../dragon-castle-flip world.js, same seeds)' },
  propNoSupply: { patch: true, ov: { gen: { supply: 0 } }, label: 'proposal density without the supply rule' }
};
// extra sweep variants: --sweep "name:{json overrides}" (applied on top of the proposal code)
function sweepVariants(arg) {
  if (!arg) return {};
  const o = {};
  for (const part of arg.split(';')) { const i = part.indexOf(':'); o[part.slice(0, i)] = { patch: true, ov: JSON.parse(part.slice(i + 1)), label: part }; }
  return o;
}

/** Wrap a player: hooks the world it is attached to for the drop classification and mult-over-time buckets. */
function instrument(MK, player) {
  const x = { drops: 0, starved: 0, skipped: 0, missed: 0, passOwn: 0, passAll: 0, buckets: [] };
  return {
    x,
    get stats() { return player.stats; },
    attach(w, seed) {
      if (player.attach) player.attach(w, seed);
      const u = w.layout.unit, passes = [], passed = new Set();
      const sideOf = h => h.side || (h.grav === -1 ? 'ceil' : 'floor');
      const upd = w.update.bind(w);
      w.update = function (dt) {
        const before = w.time;
        upd(dt);
        const h = w.hero, hx = h.x, side = sideOf(h), sy = w.standY(side);
        for (const f of w.leaves) {
          if (passed.has(f.id) || f.baseX > hx) continue;
          passed.add(f.id);
          const own = Math.abs(f.baseY - sy) < 0.5 * u;
          passes.push({ t: w.time, f, own });
          if (!w.comboPaused) { x.passAll++; if (own) x.passOwn++; }
        }
        while (passes.length && passes[0].t < w.time - 12) passes.shift();
        if (w.phase === 'run') {
          const b = Math.floor(before / 30);
          const B = x.buckets[b] || (x.buckets[b] = [0, 0]);
          B[0] += (w.time - before) * w.mult; B[1] += w.time - before;
        }
      };
      const step = w._stepLantern.bind(w);
      w._stepLantern = function (dt, run) {
        const d0 = w.stats.drops;
        step(dt, run);
        if (w.stats.drops === d0) return;
        x.drops++;
        const win = passes.filter(p => p.t >= w.time - w.comboWindow);
        if (!win.length) x.starved++;
        else if (win.some(p => p.own && p.f.state === 'fly')) x.missed++;
        else x.skipped++;
      };
    },
    step(dt, w, t) { player.step(dt, w, t); }
  };
}

if (!isMainThread) {
  const cache = {};
  const sfFor = v => {
    if (cache[v.key]) return cache[v.key];
    const o = {};
    // v.patch: the twist patch is merged into world.js (DESIGN §10), so the current source already is the patched one
    if (v.ov) o.overrides = v.ov;
    if (v.old) o.worldSrc = fs.readFileSync(path.join(__dirname, '../../../dragon-castle-flip/game/js/world.js'), 'utf8')
      .replace(/\bSF\b/g, 'MK');
    return (cache[v.key] = L.makeRF(o));
  };
  parentPort.on('message', job => {
    if (job === 'exit') process.exit(0);
    const MK = sfFor(job.v);
    const out = job.seeds.map(s => {
      const ip = instrument(MK, PLAYERS[job.player](MK, s));
      const m = L.runGame(MK, ip, { diff: job.diff, seed: s, maxTime: job.time });
      delete m.pstats; m.x = ip.x; return m;
    });
    parentPort.postMessage({ key: job.v.key + '|' + job.player + '|' + job.diff, out });
  });
  return;
}

const arg = (k, d) => { const i = process.argv.indexOf(k); return i >= 0 ? process.argv[i + 1] : d; };
const SEEDS = +arg('--seeds', 100), TIME = +arg('--time', 330), OUT = arg('--out', 'twist');
Object.assign(VARIANTS, sweepVariants(arg('--sweep', null)));
VARIANTS.base.label = 'CURRENT build (snowflake swirl)';
const VS = arg('--variants', 'base,prop').split(',');
const PL = arg('--players', Object.keys(PLAYERS).join(',')).split(',');
const DF = arg('--diffs', 'easy,normal,hard').split(',');
const queue = [];
for (const vk of VS) for (const d of DF) for (const p of PL) for (let a = 1; a <= SEEDS; a += 10) {
  const seeds = []; for (let s = a; s < a + 10 && s <= SEEDS; s++) seeds.push(s);
  queue.push({ v: Object.assign({ key: vk }, VARIANTS[vk]), player: p, diff: d, seeds, time: TIME });
}
const res = {}, total = queue.length; let done = 0;
const t0 = Date.now();
const n = Math.max(1, Math.min(os.cpus().length, 8));
for (let k = 0; k < n; k++) {
  const wk = new Worker(__filename);
  const next = () => { const j = queue.shift(); if (j) wk.postMessage(j); else wk.postMessage('exit'); };
  wk.on('message', msg => {
    (res[msg.key] = res[msg.key] || []).push(...msg.out);
    if (++done === total) report(); else next();
    if (done % 20 === 0) process.stderr.write('.' );
  });
  next();
}

function extra(ms) {
  const s = k => ms.reduce((a, m) => a + m.x[k], 0), mins = ms.reduce((a, m) => a + m.runT, 0) / 60;
  const drops = s('drops');
  const B = [];
  for (const m of ms) m.x.buckets.forEach((b, i) => { if (!b) return; B[i] = B[i] || [0, 0]; B[i][0] += b[0]; B[i][1] += b[1]; });
  return {
    dropsPerMin: drops / mins, starvedPct: 100 * s('starved') / Math.max(1, drops), skippedPct: 100 * s('skipped') / Math.max(1, drops),
    missedPct: 100 * s('missed') / Math.max(1, drops), freePct: 100 * s('passOwn') / Math.max(1, s('passAll')),
    passPerMin: s('passAll') / mins,
    overTime: B.slice(0, 10).map(b => b && b[1] > 60 ? (b[0] / b[1]).toFixed(1) : '—').join(' ')
  };
}
const f = L.f;
function report() {
  const json = {};
  const out = ['# Firefly-lantern high-speed playtest', '',
    SEEDS + ' rounds × ≤ ' + TIME + ' s per row (960×540, dt 1/60), ' + (Object.keys(res).length * SEEDS) + ' rounds in ' +
    ((Date.now() - t0) / 1000).toFixed(0) + ' s, ' + new Date().toISOString().slice(0, 10) + '. `node tests/sim/twist.js ' + process.argv.slice(2).join(' ') + '`', '',
    'Drop causes: **starved** = no firefly passed Mochi in the window before the drop (the track\'s fault); **skipped** = only fireflies on the other surface / in the air passed (the player chose not to go); **missed** = one on his own surface went by un-caught. "free %" = share of passing fireflies that were on the surface Mochi was running on. "× over time" = time-average multiplier per 30 s of play.', ''];
  for (const vk of VS) {
    out.push('## ' + VARIANTS[vk].label + ' (`' + vk + '`)', '');
    for (const d of DF) {
      out.push('### ' + d, '');
      out.push('| player | clear Ch1/2/3/4 % | surv p50 s | score p10/50/90 | 1st pt s | level s L1/2/3/4 | avg × | max × p50 | reach ×6 % | lit % | drops/min | starved / skipped / missed % | free % | caught % | fireflies/min | hits/min | × over time (30 s buckets) | NaN/oob/stall |');
      out.push('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
      for (const p of PL) {
        const ms = res[vk + '|' + p + '|' + d]; if (!ms) continue;
        const r = L.summarise(ms), e = extra(ms);
        json[vk + '|' + p + '|' + d] = Object.assign({}, r, e);
        out.push('| ' + [LABEL[p], [r.reach1, r.reach2, r.reach3, r.reach4].map(v => f(v, 0)).join('/'), f(r.surv50, 0),
          f(r.score10, 0) + '/' + f(r.score50, 0) + '/' + f(r.score90, 0), f(r.firstPt, 1), [r.dawnT, r.noonT, r.sunsetT, r.nightT].map(v => f(v, 0)).join('/'), f(r.avgMult, 2), f(r.maxMult50, 0), f(r.mult6, 0), f(r.litPct, 0),
          f(e.dropsPerMin, 2), f(e.starvedPct, 1) + ' / ' + f(e.skippedPct, 0) + ' / ' + f(e.missedPct, 0), f(e.freePct, 0), f(r.catchRate, 0), f(e.passPerMin, 0),
          f(r.hitsPerMin, 2), e.overTime, r.nanBad + '/' + r.oob + '/' + r.stall].join(' | ') + ' |');
      }
      out.push('');
    }
  }
  const txt = out.join('\n');
  console.log('\n' + txt);
  const dir = path.join(__dirname, 'results'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, OUT + '.md'), txt + '\n');
  fs.writeFileSync(path.join(dir, OUT + '.json'), JSON.stringify(json));
  process.exit(0);
}
