// Smidge's Castle Flip — high-speed playtest harness (headless, node). Report-only: never edits game/.
// Runs whole games of SF.World with a "player" (SF.Bot or the human-like models in players.js) at a fixed
// frame dt and records pacing / pressure / scoring / exploit metrics from the event stream.
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');

/**
 * Fresh SF namespace. opts.worldSrc: a replacement world.js source (to test a patched copy);
 * opts.overrides: CONFIG values deep-merged in ({zones: {0: {speed: 2.8}}} merges arrays by index).
 */
function makeRF(opts) {
  opts = opts || {};
  const sb = { console }; sb.window = sb; vm.createContext(sb);
  for (const f of ['rng.js', 'world.js', 'bot.js']) {
    const src = f === 'world.js' && opts.worldSrc ? opts.worldSrc : fs.readFileSync(path.join(JS, f), 'utf8');
    vm.runInContext(src, sb, { filename: f });
  }
  const SF = sb.SF;
  if (opts.overrides) merge(SF.World.CONFIG, opts.overrides);
  return SF;
}
function merge(dst, src) {
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (v && typeof v === 'object' && !Array.isArray(v) && dst[k] && typeof dst[k] === 'object') merge(dst[k], v);
    else dst[k] = JSON.parse(JSON.stringify(v));
  }
}

/**
 * Play one game. player: { attach(w, seed), step(dt, w, t) } (called before world.update every frame).
 * opts: { diff, seed, maxTime (s), dt, width, height, level, trace (record flip step indices) }
 */
function runGame(SF, player, opts) {
  const dt = opts.dt || 1 / 60, maxTime = opts.maxTime || 600;
  const w = new SF.World({ seed: opts.seed, difficulty: opts.diff, width: opts.width || 960, height: opts.height || 540, level: opts.level || 0 });
  if (player.attach) player.attach(w, opts.seed);
  const u = w.layout.unit;
  const m = {
    diff: opts.diff, seed: opts.seed, over: false, time: 0, score: 0, levels: 0,
    firstPointT: null, firstHitT: null, levelT: [], heartsAtFinish: [], hitsByLevel: {}, ptsByLevel: {},
    bumps: 0, falls: 0, caught: 0, missed: 0, flips: 0, taps: 0, lampsOn: 0,
    multCatch: [0, 0, 0, 0, 0, 0, 0], maxMult: 1, maxCombo: 0, comboBreaks: 0,
    // the firefly lantern: comboDrop events, "starved" drops (no firefly at all passed Smidge in the last window:
    // the lantern died from lack of fireflies, not from missing them), lit time, time-weighted mult, max mult per
    // chapter, and the gaps between fireflies passing Smidge (caught or missed) per chapter
    drops: 0, starved: 0, outs: 0, litT: 0, multT: 0, runT: 0, maxMultCh: [1, 1, 1, 1], gaps: [[], [], [], []],
    nanBad: 0, outOfBounds: 0, maxRescue: 0, stall: 0, finalHash: null
  };
  const seen = new Set(), passed = new Set(), passT = [];
  let t = 0, lastLevelT = 0, resc = 0, lastDist = 0, lastPass = null, lastPassLv = -1;
  const origFlip = w.flip.bind(w);
  w.flip = function () { m.taps++; if (opts.trace) opts.trace.push(Math.round(w.time / SF.World.CONFIG.step)); return origFlip(); };
  while (t < maxTime) {
    player.step(dt, w, t);
    w.update(dt);
    t += dt;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'flip': m.flips++; break;
        case 'catch':
          m.caught++; m.multCatch[e.mult]++; m.maxMult = Math.max(m.maxMult, e.mult);
          m.maxMultCh[w.zone] = Math.max(m.maxMultCh[w.zone], e.mult);
          m.ptsByLevel[w.level] = (m.ptsByLevel[w.level] || 0) + e.points;
          if (m.firstPointT === null) m.firstPointT = t; break;
        case 'lampsOn': m.lampsOn++; break;
        case 'comboBreak': m.comboBreaks++; break;
        case 'comboDrop': {
          m.drops++; if (e.combo === 0) m.outs++;
          const win = w.comboWindow; let n = 0;
          for (let k = passT.length - 1; k >= 0 && passT[k] >= w.time - win; k--) n++;
          if (n === 0) m.starved++;
          break;
        }
        case 'bump': case 'fall':
          if (e.type === 'bump') m.bumps++; else m.falls++;
          m.hitsByLevel[w.level] = (m.hitsByLevel[w.level] || 0) + 1;
          if (m.firstHitT === null) m.firstHitT = t; break;
        case 'finish': m.heartsAtFinish.push(null); break;      // hearts left BEFORE the door's +1 (set below)
        case 'heartGain': { const k = m.heartsAtFinish.length - 1; if (k >= 0 && m.heartsAtFinish[k] === null) m.heartsAtFinish[k] = e.hearts - 1; break; }
        case 'levelUp': m.levels++; m.levelT.push(t - lastLevelT); lastLevelT = t; break;
        case 'gameOver': m.over = true; break;
      }
    }
    for (let k = 0; k < m.heartsAtFinish.length; k++) if (m.heartsAtFinish[k] === null) m.heartsAtFinish[k] = w.maxHearts;  // full: no gain event
    // leaves that scrolled past Ollie still fluttering: missed
    const hx = w.hero.x;
    // fireflies passing Smidge's x (caught or not): the supply the lantern lives on
    for (const f of w.leaves) {
      if (passed.has(f.id) || f.baseX > hx) continue;
      passed.add(f.id); passT.push(w.time);
      if (passT.length > 400) passT.splice(0, 200);
      if (!w.comboPaused) {
        if (lastPass !== null && lastPassLv === w.level) m.gaps[w.zone].push(w.time - lastPass);
        lastPass = w.time; lastPassLv = w.level;
      }
    }
    if (w.comboPaused) lastPass = null;                    // gaps only over running-timer stretches
    if (w.phase === 'run') { m.runT += dt; if (w.combo > 0) m.litT += dt; m.multT += dt * w.mult; }
    for (const f of w.leaves) {
      if (f.state === 'fly' && f.x < hx - 0.6 * u && !seen.has(f.id)) { seen.add(f.id); m.missed++; }
      else if (f.state !== 'fly') seen.add(f.id);
    }
    const h = w.hero;
    if (!isFinite(h.x) || !isFinite(h.y) || !isFinite(w.speed) || !isFinite(w.score) || !isFinite(w.cam.x)) m.nanBad++;
    if (h.grounded && (h.y < w.layout.ceilY - 1 || h.y > w.layout.floorY + 1)) m.outOfBounds++;
    if (h.state === 'rescue') { resc += dt; m.maxRescue = Math.max(m.maxRescue, resc); } else resc = 0;
    if (w.phase === 'run' && w.distance <= lastDist) m.stall++;
    lastDist = w.distance;
    if (w.phase === 'over') break;
  }
  m.time = t; m.score = w.score; m.maxCombo = w.maxCombo;
  m.gapsQ = m.gaps.map(g => g.length ? [q(g, 0.5), q(g, 0.9), Math.max(...g), g.filter(x => x > w.comboWindow).length, g.length] : null);
  delete m.gaps;
  m.hearts = w.hearts;
  m.finalHash = [w.time.toFixed(6), w.score, w.hearts, w.hero.y.toFixed(4), w.cam.x.toFixed(4), w.stats.flips, w.stats.caught].join('|');
  m.pstats = player.stats ? JSON.parse(JSON.stringify(player.stats)) : null;
  return m;
}

// ---------- stats helpers ----------
function q(arr, p) { if (!arr.length) return NaN; const s = arr.slice().sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1) + 0.5))]; }
function mean(arr) { return arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : NaN; }
function sum(ms, k) { return ms.reduce((a, m) => a + (typeof k === 'function' ? k(m) : m[k]), 0); }
function f(v, d) { return v === null || v === undefined || Number.isNaN(v) ? '—' : (+v).toFixed(d === undefined ? 1 : d); }

/** Summarise a list of game metrics into one row. */
function summarise(ms) {
  const n = ms.length, mins = sum(ms, 'time') / 60;
  const reach = k => 100 * ms.filter(m => m.levels >= k).length / n;
  const lv = [[], [], [], []];
  ms.forEach(m => m.levelT.forEach((x, i) => { if (i < 4) lv[i].push(x); }));
  const fp = ms.map(m => m.firstPointT).filter(x => x !== null);
  const fh = ms.map(m => m.firstHitT === null ? m.time : m.firstHitT);   // censored at the end of the game
  const dawnHearts = ms.filter(m => m.heartsAtFinish.length >= 1).map(m => m.heartsAtFinish[0]);
  const noonHearts = ms.filter(m => m.heartsAtFinish.length >= 2).map(m => m.heartsAtFinish[1]);
  const caught = sum(ms, 'caught'), all = caught + sum(ms, 'missed');
  const mc = [0, 0, 0, 0, 0, 0, 0]; ms.forEach(m => m.multCatch.forEach((v, i) => { mc[i] += v; }));
  return {
    n, overPct: 100 * ms.filter(m => m.over).length / n,
    surv10: q(ms.map(m => m.time), 0.1), surv50: q(ms.map(m => m.time), 0.5), surv90: q(ms.map(m => m.time), 0.9),
    score10: q(ms.map(m => m.score), 0.1), score50: q(ms.map(m => m.score), 0.5), score90: q(ms.map(m => m.score), 0.9),
    lv50: q(ms.map(m => m.levels), 0.5), lvMax: Math.max(...ms.map(m => m.levels)),
    reach1: reach(1), reach2: reach(2), reach3: reach(3), reach4: reach(4),
    floorHearts: [0, 1, 2, 3].map(k => q(ms.filter(m => m.heartsAtFinish.length > k).map(m => m.heartsAtFinish[k]), 0.5)),
    floorMin: [0, 1, 2, 3].map(k => q(lv[k], 0.1)), floorMax: [0, 1, 2, 3].map(k => q(lv[k], 0.9)),
    dawnHearts50: q(dawnHearts, 0.5), noonHearts50: q(noonHearts, 0.5),
    dawnT: q(lv[0], 0.5), noonT: q(lv[1], 0.5), sunsetT: q(lv[2], 0.5), nightT: q(lv[3], 0.5),
    firstPt: q(fp, 0.5), firstHit: q(fh, 0.5), firstHit10: q(fh, 0.1),
    hitsPerMin: (sum(ms, 'bumps') + sum(ms, 'falls')) / mins,
    bumpShare: 100 * sum(ms, 'bumps') / Math.max(1, sum(ms, 'bumps') + sum(ms, 'falls')),
    dawnHits: mean(ms.map(m => m.hitsByLevel[0] || 0)),
    catchRate: 100 * caught / Math.max(1, all),
    ptsPerMin: sum(ms, m => m.score) / mins,
    multShare: 100 * (caught - mc[1]) / Math.max(1, caught),
    mult5: 100 * ms.filter(m => m.maxMult >= 5).length / n, maxMult50: q(ms.map(m => m.maxMult), 0.5),
    mult6: 100 * ms.filter(m => m.maxMult >= 6).length / n,
    maxMultCh: [0, 1, 2, 3].map(k => q(ms.filter(m => m.levels >= k).map(m => m.maxMultCh[k]), 0.5)),
    avgMult: sum(ms, 'multT') / Math.max(1e-9, sum(ms, 'runT')), litPct: 100 * sum(ms, 'litT') / Math.max(1e-9, sum(ms, 'runT')),
    dropsPerMin: sum(ms, 'drops') / mins, outsPerMin: sum(ms, 'outs') / mins, starvedPerMin: sum(ms, 'starved') / mins,
    starvedPct: 100 * sum(ms, 'starved') / Math.max(1, sum(ms, 'drops')),
    gapCh: [0, 1, 2, 3].map(k => { const g = ms.map(m => m.gapsQ && m.gapsQ[k]).filter(Boolean);
      if (!g.length) return null;
      return { p50: q(g.map(x => x[0]), 0.5), p90: q(g.map(x => x[1]), 0.5), max: Math.max(...g.map(x => x[2])),
        overPct: 100 * g.reduce((a, x) => a + x[3], 0) / Math.max(1, g.reduce((a, x) => a + x[4], 0)) }; }),
    tapsPerMin: sum(ms, 'taps') / mins, flipsPerMin: sum(ms, 'flips') / mins,
    nanBad: sum(ms, 'nanBad'), oob: sum(ms, 'outOfBounds'), stall: sum(ms, 'stall'), maxRescue: Math.max(...ms.map(m => m.maxRescue))
  };
}

const pct = v => f(v, 0);
const COLS = {
  survival: [
    ['n', 'n', 0], ['over%', 'overPct', 0], ['surv p10/50/90 s', r => f(r.surv10, 0) + '/' + f(r.surv50, 0) + '/' + f(r.surv90, 0)],
    ['score p10/50/90', r => f(r.score10, 0) + '/' + f(r.score50, 0) + '/' + f(r.score90, 0)],
    ['levels p50 (max)', r => f(r.lv50, 0) + ' (' + r.lvMax + ')'],
    ['clear floor 1/2/3/4 %', r => [r.reach1, r.reach2, r.reach3, r.reach4].map(pct).join('/')],
    ['hearts left at door 1/2 p50', r => f(r.dawnHearts50, 0) + '/' + f(r.noonHearts50, 0)],
    ['hits/min', 'hitsPerMin', 2], ['Dawn hits', 'dawnHits', 2], ['1st hit p10/p50 s', r => f(r.firstHit10, 0) + '/' + f(r.firstHit, 0)]
  ],
  scoring: [
    ['1st pt s', 'firstPt', 1], ['pts/min', 'ptsPerMin', 0], ['leaves caught %', 'catchRate', 0],
    ['catches at ×2+ %', 'multShare', 0], ['reach ×6 % games', 'mult6', 0],
    ['taps/min', 'tapsPerMin', 0], ['flips/min', 'flipsPerMin', 0], ['bump share %', 'bumpShare', 0]
  ],
  pacing: [
    ['Boot Room (dawn) s', 'dawnT', 1], ['Greenhouse (noon) s', 'noonT', 1], ['Map Library (sunset) s', 'sunsetT', 1], ['Lantern Deck (night) s', 'nightT', 1]
  ],
  floors: [1, 2, 3, 4].map(k => ['floor ' + k + ': clear % · s p10/50/90 · hearts left',
    r => pct(r['reach' + k]) + ' · ' + f(r.floorMin[k - 1], 0) + '/' + f(r[['dawnT', 'noonT', 'sunsetT', 'nightT'][k - 1]], 0) + '/' + f(r.floorMax[k - 1], 0) + ' · ' + f(r.floorHearts[k - 1], 0)]),
  lantern: [
    ['max × p50 (Ch1/2/3/4)', r => r.maxMultCh.map(x => f(x, 0)).join('/')], ['avg ×', 'avgMult', 2], ['lit % time', 'litPct', 0],
    ['drops/min', 'dropsPerMin', 2], ['outs/min', 'outsPerMin', 2], ['starved drops/min (share)', r => f(r.starvedPerMin, 2) + ' (' + f(r.starvedPct, 0) + ' %)'],
    ['firefly gap p50/p90/max s (Ch1)', r => r.gapCh[0] ? f(r.gapCh[0].p50, 2) + '/' + f(r.gapCh[0].p90, 1) + '/' + f(r.gapCh[0].max, 1) : '—'],
    ['gaps > window % (Ch1/2/3/4)', r => r.gapCh.map(g => g ? f(g.overPct, 1) : '—').join('/')]
  ],
  health: [['NaN frames', 'nanBad', 0], ['out-of-corridor frames', 'oob', 0], ['stall frames', 'stall', 0], ['longest rescue s', 'maxRescue', 2]]
};
function table(rows, labelHead, cols) {
  const head = '| ' + labelHead + ' | ' + cols.map(c => c[0]).join(' | ') + ' |';
  const sep = '|' + '---|'.repeat(cols.length + 1);
  const body = rows.map(([label, r]) => '| ' + label + ' | ' + cols.map(c => typeof c[1] === 'function' ? c[1](r) : f(r[c[1]], c[2])).join(' | ') + ' |');
  return [head, sep].concat(body).join('\n');
}

module.exports = { makeRF, merge, runGame, summarise, table, COLS, q, mean, f };
