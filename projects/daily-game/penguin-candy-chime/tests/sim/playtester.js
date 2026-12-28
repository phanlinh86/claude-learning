// Bonbon's Candy Chime Tower — independent HIGH-SPEED PLAYTESTER (headless node, report-only: never edits game/).
//
//   node tests/sim/playtester.js [--seeds N] [--time S] [--set path=json ...] [--part games|windows|rhythm|endless|layouts|all]
//
// Loads game/js/{rng,world,bot}.js into a vm sandbox with a fake window (like tests/unit/load.js), optionally patches
// BCC.CONFIG in memory (--set gold.every=[5,7]), and plays thousands of whole games at a fixed 1/60 s frame.
// Player models are written here from scratch (not players.js) so the evaluation is independent of the mechanics
// engineer's own sims:
//   bot<s>     the stock BCC.Bot at skill s
//   kid4       a 4-year-old: slow (0.5–1.0 s) finger, little anticipation, ignores the sideways drift, impatient
//              (taps anyway after 2–5 s), 15 % "tap as soon as it appears", 8 % attention lapses
//   kid6       a 6-year-old: 0.35–0.65 s, some anticipation and drift sense, patience 3–7 s, 7 % early taps
//   adult      a casual adult: 0.2–0.35 s, anticipates, knows the drift, patient
//   *Gold      the same person, but when a golden note floats they TRY for it (75 %): they wait for the drop guide to
//              line up with the note and tap with their own reaction lag/jitter (they never risk a miss on purpose)
//   spam       taps every 50–150 ms without looking
//   spamFrame  taps every frame (the fastest possible spam)
//   guideWait  a child on Easy waiting for the guide to turn yellow ("perfect"), finger 0.25–0.5 s late
//   perfect    the superhuman "wait for the perfect moment": frame-perfect on predictLanding().perfect
//   rhythm<d>  taps exactly d s after each new block appears (does a fixed rhythm phase-lock to the swing?)
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const JS = path.join(__dirname, '..', '..', 'game', 'js');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEEDS = +opt('--seeds', 40), TIME = +opt('--time', 600), PART = opt('--part', 'all');
const DT = 1 / 60;
const ZN = ['spring', 'summer', 'autumn', 'winter'];
const M = Math;

// ---------- loading + CONFIG patch ----------
function parseSets() {
  const o = {};
  args.forEach((a, i) => {
    if (a !== '--set') return;
    const s = args[i + 1], eq = s.indexOf('=');
    o[s.slice(0, eq)] = JSON.parse(s.slice(eq + 1));
  });
  return o;
}
function setPath(obj, p, v) {
  const ks = p.split('.'); let o = obj;
  for (let i = 0; i < ks.length - 1; i++) o = o[ks[i]];
  o[ks[ks.length - 1]] = v;
}
function load(sets) {
  const sb = { console }; sb.window = sb; vm.createContext(sb);
  for (const f of ['rng.js', 'world.js', 'bot.js']) vm.runInContext(fs.readFileSync(path.join(JS, f), 'utf8'), sb, { filename: f });
  for (const k of Object.keys(sets || {})) setPath(sb.BCC.World.CONFIG, k, JSON.parse(JSON.stringify(sets[k])));
  return sb.BCC;
}

// ---------- tiny rng for the player models (independent of the game's streams) ----------
function PRNG(seed) {
  let s = (seed >>> 0) || 1;
  const next = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  return {
    next, range: (a, b) => a + (b - a) * next(), chance: p => next() < p,
    gauss: () => { let u = 0; while (u === 0) u = next(); return M.sqrt(-2 * M.log(u)) * M.cos(2 * M.PI * next()); }
  };
}

// Where the held block lands (x) if released `lead` s from now; drift = how much of the sideways carry the person
// accounts for (0 = "it falls straight down", 1 = exact physics).
function landX(w, lead, drift) {
  const c = w.held, L = w.layout, P = w.planet, s = w.saucer;
  const ph = s.phase + P.swingW * lead;
  const sx = L.cx + L.swingA * M.sin(ph), vx = L.swingA * P.swingW * M.cos(ph);
  const g = P.g * L.unit / 100, dist = M.max(1, w.tower.topY - (c.y + c.h / 2));
  const T = M.sqrt(2 * dist / g), v0 = P.inherit * vx, d = P.drag;
  const carry = d > 0 ? v0 * (1 - M.exp(-d * T)) / d : v0 * T;
  return sx + (c.x - s.x) + drift * carry;
}
const goldFloating = w => (w.goldList || []).some(g => g.state === 'float');

// ---------- human model ----------
const HUMANS = {
  kid4:  { look: [0.8, 2.0], lapse: 0.08, react: [0.5, 1.0], k: 0.55, kSd: 0.2, jit: 0.12, aim: 0.25, drift: 0.2, patience: [2, 5], early: 0.15, gTry: 0.6, gK: 0.35, gJit: 0.16 },
  kid6:  { look: [0.6, 1.5], lapse: 0.05, react: [0.35, 0.65], k: 0.75, kSd: 0.14, jit: 0.08, aim: 0.15, drift: 0.5, patience: [3, 7], early: 0.07, gTry: 0.75, gK: 0.55, gJit: 0.11 },
  adult: { look: [0.4, 1.0], lapse: 0.02, react: [0.2, 0.35], k: 0.92, kSd: 0.08, jit: 0.035, aim: 0.06, drift: 0.9, patience: [10, 14], early: 0, gTry: 0.75, gK: 0.8, gJit: 0.06 }
};
function humanPlayer(seed, p, tryGold) {
  const r = PRNG(seed * 7919 + 17);
  const st = { taps: 0, early: 0, impatient: 0, goldTries: 0, goldTryTaps: 0 };
  let held = null, plan = null, pend = -1;
  function newPlan(w) {
    plan = {
      look: r.range(p.look[0], p.look[1]) + (r.chance(p.lapse) ? r.range(2, 6) : 0),
      react: r.range(p.react[0], p.react[1]), k: M.max(0.1, M.min(1.2, p.k + r.gauss() * p.kSd)),
      aim: r.gauss() * p.aim * w.held.w, patience: r.range(p.patience[0], p.patience[1]),
      early: r.chance(p.early), waited: 0, prev: null,
      gold: tryGold && r.chance(p.gTry), goldWait: 0, goldSeen: false
    };
  }
  function fire(w) { st.taps++; w.drop(); }
  return {
    name: p.name, stats: st,
    step(dt, w) {
      if (pend >= 0) { pend -= dt; if (pend < 0) { pend = -1; fire(w); } return; }
      if (w.phase !== 'swing' || !w.held) { held = null; return; }
      if (held !== w.held) { held = w.held; newPlan(w); }
      if (plan.look > 0) { plan.look -= dt; return; }
      if (plan.early) { st.early++; plan.early = false; pend = plan.react * 0.3; return; }
      plan.waited += dt;
      if (plan.waited > plan.patience) { st.impatient++; pend = 0.05; return; }
      // golden-note try: wait for the moment the drop would catch it (the guide crosses the note), finger lags
      if (plan.gold && goldFloating(w) && plan.goldWait < 1 + 2 * M.PI / w.planet.swingW) {
        if (!plan.goldSeen) { plan.goldSeen = true; st.goldTries++; }
        plan.goldWait += dt;
        const pl = w.predictLanding();
        if (pl && pl.gold && pl.ok && M.abs(pl.dx) <= 0.35 * pl.topW) {
          st.goldTryTaps++;
          pend = M.max(0, plan.react * (1 - p.gK) + r.gauss() * p.gJit);
        }
        return;
      }
      const e = landX(w, plan.k * plan.react, p.drift) - (w.tower.topX + w.swayOffset(w.tower.topY) + plan.aim);
      if (plan.prev !== null && (e > 0) !== (plan.prev > 0)) pend = M.max(0, plan.react + r.gauss() * p.jit);
      plan.prev = e;
    }
  };
}
function botPlayer(BCC, seed, skill) {
  let bot = null;
  return { name: 'bot' + skill, attach(w) { bot = new BCC.Bot(w, { skill, seed: seed * 13 + 1 }); }, step(dt) { bot.step(dt); }, get stats() { return bot.stats; } };
}
function spamPlayer(seed, every) {
  const r = PRNG(seed * 31 + 3); let next = 0;
  return { name: 'spam', stats: {}, step(dt, w) { next -= dt; if (next <= 0) { next = every ? every : r.range(0.05, 0.15); w.drop(); } } };
}
function guideWaiter(seed) {
  const r = PRNG(seed * 101 + 9); let pend = -1, held = null, lag = 0;
  return { name: 'guideWait', stats: {}, step(dt, w) {
    if (pend >= 0) { pend -= dt; if (pend < 0) { pend = -1; w.drop(); } return; }
    if (w.phase !== 'swing' || !w.held) { held = null; return; }
    if (held !== w.held) { held = w.held; lag = r.range(0.25, 0.5); }
    const p = w.predictLanding(); if (p && p.perfect) pend = lag;
  } };
}
function perfectPlayer() {
  return { name: 'perfect', stats: {}, step(dt, w) { if (w.phase === 'swing' && w.held) { const p = w.predictLanding(); if (p && p.perfect) w.drop(); } } };
}
function rhythmPlayer(seed, d, jit) {
  const r = PRNG(seed * 57 + 5); let held = null, t = 0, target = 0;
  return { name: 'rhythm' + d, stats: {}, step(dt, w) {
    if (w.phase !== 'swing' || !w.held) { held = null; return; }
    if (held !== w.held) { held = w.held; t = 0; target = d + (jit ? r.gauss() * jit : 0); }
    t += dt; if (t >= target) { w.drop(); target = 1e9; }
  } };
}
function makePlayer(BCC, name, seed) {
  if (name.startsWith('bot')) return botPlayer(BCC, seed, +name.slice(3));
  const gold = name.endsWith('Gold'), base = gold ? name.slice(0, -4) : name;
  if (HUMANS[base]) return humanPlayer(seed, Object.assign({ name }, HUMANS[base]), gold);
  if (name === 'spam') return spamPlayer(seed);
  if (name === 'spamFrame') return spamPlayer(seed, DT * 0.999);
  if (name === 'guideWait') return guideWaiter(seed);
  if (name === 'perfect') return perfectPlayer();
  const m = /^rhythm([\d.]+)(?:j([\d.]+))?$/.exec(name);
  if (m) return rhythmPlayer(seed, +m[1], m[2] ? +m[2] : 0);
  throw new Error('unknown player ' + name);
}

// ---------- one game ----------
function play(BCC, diff, pname, seed, opts) {
  opts = opts || {};
  const w = new BCC.World({ seed, difficulty: diff, width: opts.width || 960, height: opts.height || 540, level: opts.level || 0 });
  const pl = makePlayer(BCC, pname, seed); if (pl.attach) pl.attach(w);
  const g = { over: false, t: 0, score: 0, firstPt: null, levels: [], perfect: 0, drops: 0, topples: 0, misses: 0, maxTower: 0 };
  const nl = t => ({ zone: w.zone, loop: w.loop, t0: t, t: null, cleared: false, h0: w.hearts, h1: null, lost: 0, ranOut: false,
    goldSpawns: 0, golds: 0, pies: 0, pieGained: 0, pieWasted: 0, notes: 0, drops: 0, perfect: 0, minHearts: w.hearts });
  let lv = nl(0), t = 0;
  const maxT = opts.time || TIME;
  while (t < maxT) {
    pl.step(DT, w, t); w.update(DT); t += DT;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'drop': lv.drops++; g.drops++; break;
        case 'land': if (e.stay && g.firstPt === null) g.firstPt = t; break;
        case 'perfect': lv.perfect++; g.perfect++; break;
        case 'miss': g.misses++; break;
        case 'topple': g.topples++; break;
        case 'heartLost': lv.lost++; lv.minHearts = M.min(lv.minHearts, e.hearts); break;
        case 'apple': lv.notes++; break;
        case 'gold': lv.golds++; break;
        case 'goldSpawn': lv.goldSpawns++; break;
        case 'pie': lv.pies++; if (e.gained) lv.pieGained++; else lv.pieWasted++; break;
        case 'levelUp': lv.t = t - lv.t0; lv.cleared = true; lv.h1 = w.hearts; g.levels.push(lv); lv = nl(t); break;
        case 'gameOver': g.over = true; lv.ranOut = true; break;
      }
    }
    if (w.tower.count > g.maxTower) g.maxTower = w.tower.count;
    if (w.phase === 'over') break;
    if (opts.stopLevels && g.levels.length >= opts.stopLevels) break;
  }
  if (!lv.cleared) { lv.t = t - lv.t0; lv.h1 = w.hearts; g.levels.push(lv); }
  g.t = t; g.score = w.score; g.pstats = pl.stats ? JSON.parse(JSON.stringify(pl.stats)) : {};
  return g;
}

// ---------- stats ----------
const q = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[M.min(s.length - 1, M.floor(p * (s.length - 1) + 0.5))]; };
const f = (v, d) => v === null || v === undefined || Number.isNaN(v) ? '—' : (+v).toFixed(d === undefined ? 1 : d);
const sum = (a, fn) => a.reduce((s, x) => s + fn(x), 0);
const pct = (a, b) => b ? 100 * a / b : NaN;
function tbl(head, rows) { return ['| ' + head.join(' | ') + ' |', '|' + '---|'.repeat(head.length)].concat(rows.map(r => '| ' + r.join(' | ') + ' |')).join('\n'); }

function agg(games) {
  const n = games.length, all = [].concat(...games.map(g => g.levels));
  const L0 = z => all.filter(l => l.loop === 0 && l.zone === z);
  const r = {
    n, over: pct(games.filter(g => g.over).length, n), surv: q(games.map(g => g.t), 0.5), survP10: q(games.map(g => g.t), 0.1),
    s10: q(games.map(g => g.score), 0.1), s50: q(games.map(g => g.score), 0.5), s90: q(games.map(g => g.score), 0.9),
    lv50: q(games.map(g => g.levels.filter(l => l.cleared).length), 0.5), lvMax: M.max(...games.map(g => g.levels.filter(l => l.cleared).length)),
    firstPt: q(games.map(g => g.firstPt).filter(x => x !== null), 0.5), firstPtP90: q(games.map(g => g.firstPt).filter(x => x !== null), 0.9),
    noPoint: pct(games.filter(g => g.firstPt === null).length, n),
    perfect: pct(sum(games, g => g.perfect), sum(games, g => g.drops)),
    topplePer100: pct(sum(games, g => g.topples), sum(games, g => g.drops)),
    goldSpawns: sum(all, l => l.goldSpawns), golds: sum(all, l => l.golds), levelsN: all.length,
    clearedN: all.filter(l => l.cleared).length,
    piesPerLv: sum(all, l => l.pies) / (all.length || 1), pieGainedPerLv: sum(all, l => l.pieGained) / (all.length || 1),
    pieWastedPct: pct(sum(all, l => l.pieWasted), sum(all, l => l.pies)),
    notesPerLv: sum(all, l => l.notes) / (all.length || 1),
    goldTries: sum(games, g => g.pstats.goldTries || 0)
  };
  r.goldPerLv = r.goldSpawns / (r.levelsN || 1); r.goldCaughtPerLv = r.golds / (r.levelsN || 1); r.goldCatch = pct(r.golds, r.goldSpawns);
  r.season = [0, 1, 2, 3].map(z => {
    const ls = L0(z), reached = ls.length, cl = ls.filter(l => l.cleared);
    return { reached: pct(reached, n), clear: pct(cl.length, n), ranOut: reached ? pct(ls.filter(l => l.ranOut).length, reached) : NaN,
      t50: q(cl.map(l => l.t), 0.5), t90: q(cl.map(l => l.t), 0.9), lost: reached ? sum(ls, l => l.lost) / reached : NaN };
  });
  const later = all.filter(l => l.loop >= 1);
  r.loopLv = later.length; r.loopRanOut = later.length ? pct(later.filter(l => l.ranOut).length, later.length) : NaN;
  r.loopT = q(later.filter(l => l.cleared).map(l => l.t), 0.5);
  return r;
}

// ---------- parts ----------
const out = [];
const log = s => { out.push(s); console.log(s); };

function partGames(BCC, seeds) {
  const ROWS = [];
  const P = { easy: ['bot0.2', 'bot0.35', 'bot0.5', 'bot0.7', 'bot0.9', 'kid4', 'kid4Gold', 'kid6', 'kid6Gold', 'adult', 'adultGold', 'guideWait', 'spam', 'spamFrame', 'perfect'],
    normal: ['bot0.2', 'bot0.35', 'bot0.5', 'bot0.7', 'bot0.9', 'kid4', 'kid6', 'kid6Gold', 'adult', 'adultGold', 'spam', 'spamFrame', 'perfect'],
    hard: ['bot0.5', 'bot0.7', 'bot0.9', 'kid6', 'adult', 'adultGold', 'spam', 'spamFrame', 'perfect'] };
  const res = {}; let games = 0;
  for (const d of Object.keys(P)) for (const p of P[d]) {
    const gs = []; const ns = /^(perfect|spamFrame)$/.test(p) ? M.min(seeds, 10) : seeds;
    for (let s = 1; s <= ns; s++) gs.push(play(BCC, d, p, s));
    games += gs.length; res[d + ' ' + p] = agg(gs);
  }
  return { res, games };
}
function printGames(res, games) {
  log('### Survival, score, first point (' + games + ' games, ' + TIME + ' s cap, 960×540)');
  log(tbl(['diff player', 'n', 'game over %', 'survival p10 / p50 s', 'score p10 / p50 / p90', 'seasons cleared p50 (max)', 'first point p50 (p90) s', 'Perfect %', 'topples / 100 drops'],
    Object.entries(res).map(([k, r]) => [k, r.n, f(r.over, 0), f(r.survP10, 0) + ' / ' + f(r.surv, 0), f(r.s10, 0) + ' / ' + f(r.s50, 0) + ' / ' + f(r.s90, 0),
      f(r.lv50, 0) + ' (' + r.lvMax + ')', f(r.firstPt, 1) + ' (' + f(r.firstPtP90, 1) + ')', f(r.perfect, 0), f(r.topplePer100, 1)])));
  log('');
  log('### Per season, first year: clear % of all games · time p50 (p90) s of cleared levels · hearts ran out % of those who reached it');
  log(tbl(['diff player'].concat(ZN).concat(['endless (loop ≥ 1): levels · ran out % · time p50']),
    Object.entries(res).map(([k, r]) => [k].concat(r.season.map(s => f(s.clear, 0) + '% · ' + f(s.t50, 0) + ' (' + f(s.t90, 0) + ') · ' + f(s.ranOut, 0) + '%'))
      .concat([r.loopLv + ' · ' + f(r.loopRanOut, 0) + '% · ' + f(r.loopT, 0)]))));
  log('');
  log('### Golden note, notes, Encores (per level played)');
  log(tbl(['diff player', 'golden spawned / level', 'caught / level', 'caught %', 'notes / level', 'Encores / level', 'Encore hearts gained / level', 'Encores wasted at max hearts %'],
    Object.entries(res).map(([k, r]) => [k, f(r.goldPerLv, 2), f(r.goldCaughtPerLv, 2), f(r.goldCatch, 0), f(r.notesPerLv, 1), f(r.piesPerLv, 2), f(r.pieGainedPerLv, 2), f(r.pieWastedPct, 0)])));
  log('');
}

// Model-free timing windows: on a 4-block tower (placed frame-perfectly), sample predictLanding() every frame over
// two full swings: share of time a release stays / is Perfect, and the length of one stay / Perfect window.
function windows(BCC, diff, level, W, H) {
  const w = new BCC.World({ seed: 5, difficulty: diff, width: W || 960, height: H || 540, level });
  const pp = perfectPlayer(); let guard = 0;
  while (w.tower.count < 4 && guard++ < 60 * 120) { pp.step(DT, w); w.update(DT); w.drainEvents(); }
  while (!(w.phase === 'swing' && w.held) && guard++ < 60 * 200) { w.update(DT); w.drainEvents(); }
  for (let i = 0; i < 240; i++) { w.update(DT); w.drainEvents(); }   // let the sway die down a bit (it keeps the block)
  const per = 2 * M.PI / w.planet.swingW, N = M.ceil(2 * per / DT);
  let ok = 0, pf = 0, runOk = 0, runPf = 0; const okRuns = [], pfRuns = [];
  for (let i = 0; i < N; i++) {
    const p = w.predictLanding();
    if (p && p.ok) { ok++; runOk++; } else if (runOk) { okRuns.push(runOk * DT); runOk = 0; }
    if (p && p.perfect) { pf++; runPf++; } else if (runPf) { pfRuns.push(runPf * DT); runPf = 0; }
    w.update(DT); w.drainEvents();
  }
  return { period: per, ok: pct(ok, N), pf: pct(pf, N), okWin: q(okRuns, 0.5), pfWin: q(pfRuns, 0.5) };
}
function partWindows(BCC) {
  log('### Timing windows (model-free, 4-block tower, 960×540): how much timing does a drop need?');
  const rows = [];
  for (const d of ['easy', 'normal', 'hard']) for (const lvl of [0, 1, 2, 3, 4, 8, 16]) {
    const r = windows(BCC, d, lvl);
    rows.push([d, ZN[lvl % 4] + ' loop ' + M.floor(lvl / 4), f(r.period, 1), f(r.ok, 0), f(r.pf, 0), f(r.okWin, 2), f(r.pfWin, 2)]);
  }
  log(tbl(['diff', 'level', 'swing period s', 'stay % of time', 'Perfect % of time', 'one stay window s', 'one Perfect window s'], rows));
  log('');
}
function partLayouts(BCC, seeds) {
  log('### Devices (Easy kid6 / Normal adult, ' + seeds + ' seeds each): does the phone/iPad layout change the game?');
  const rows = [];
  for (const [nm, W, H] of [['desktop 960×540', 960, 540], ['iPhone portrait 390×844', 390, 844], ['iPhone landscape 844×390', 844, 390], ['iPad landscape 1024×768', 1024, 768], ['iPad portrait 768×1024', 768, 1024]]) {
    const wsp = windows(BCC, 'easy', 0, W, H), wn = windows(BCC, 'normal', 0, W, H);
    for (const [d, p] of [['easy', 'kid6'], ['normal', 'adult']]) {
      const gs = []; for (let s = 1; s <= seeds; s++) gs.push(play(BCC, d, p, s, { width: W, height: H, time: 400 }));
      const r = agg(gs), wi = d === 'easy' ? wsp : wn;
      rows.push([nm, d + ' ' + p, f(wi.ok, 0) + ' / ' + f(wi.pf, 0), f(r.over, 0), f(r.season[0].clear, 0), f(r.season[0].t50, 0), f(r.perfect, 0), f(r.goldCatch, 0)]);
    }
  }
  log(tbl(['layout', 'diff player', 'spring stay / Perfect % of time', 'game over % (400 s)', 'spring clear %', 'spring time p50 s', 'Perfect %', 'golden caught %'], rows));
  log('');
}
function partRhythm(BCC, seeds) {
  log('### Rhythm exploit: tap exactly d s after each block appears (no looking). Best d per difficulty, exact and with a human 60 ms jitter');
  const rows = [];
  for (const d of ['easy', 'normal', 'hard']) {
    let best = null;
    for (let x = 0.0; x <= 8.0001; x += 0.05) {
      const nm = 'rhythm' + x.toFixed(2);
      const g = play(BCC, d, nm, 1, { time: 240 });
      const sc = g.levels.filter(l => l.cleared).length * 1000 + g.t;
      if (!best || sc > best.sc) best = { sc, x, g };
    }
    const gj = []; for (let s = 1; s <= seeds; s++) gj.push(play(BCC, d, 'rhythm' + best.x.toFixed(2) + 'j0.06', s, { time: 600 }));
    const rj = agg(gj);
    rows.push([d, f(best.x, 2), best.g.levels.filter(l => l.cleared).length + ' in ' + f(best.g.t, 0) + ' s, Perfect ' + f(pct(best.g.perfect, best.g.drops), 0) + ' %',
      f(rj.over, 0) + ' % over, survival p50 ' + f(rj.surv, 0) + ' s, seasons p50 ' + f(rj.lv50, 0) + ', spring clear ' + f(rj.season[0].clear, 0) + ' %']);
  }
  log(tbl(['diff', 'best d s (sweep 0–8 s)', 'exact rhythm, 240 s', 'same d ± 60 ms jitter, 600 s'], rows));
  log('');
}
function partEndless(BCC, seeds) {
  log('### Endless loop after winter (' + seeds + ' seeds, 2400 s cap): where do strong players stop?');
  const rows = [];
  for (const [d, p] of [['easy', 'adult'], ['easy', 'bot0.9'], ['normal', 'adult'], ['normal', 'bot0.7'], ['normal', 'bot0.9'], ['hard', 'adult'], ['hard', 'bot0.9'], ['normal', 'perfect']]) {
    const gs = []; const ns = p === 'perfect' ? 3 : seeds;
    for (let s = 1; s <= ns; s++) gs.push(play(BCC, d, p, s, { time: 2400 }));
    const lvls = gs.map(g => g.levels.filter(l => l.cleared).length);
    const byLoop = [0, 1, 2, 3, 4, 5].map(L => { const ls = [].concat(...gs.map(g => g.levels.filter(l => l.loop === L))); return ls.length ? f(pct(ls.filter(l => l.ranOut).length, ls.length), 0) : '—'; });
    rows.push([d + ' ' + p, ns, f(pct(gs.filter(g => g.over).length, ns), 0), f(q(gs.map(g => g.t), 0.5), 0), f(q(lvls, 0.5), 0) + ' (' + M.max(...lvls) + ')', byLoop.join(' / ')]);
  }
  log(tbl(['diff player', 'n', 'game over % by 40 min', 'survival p50 s', 'levels cleared p50 (max)', 'ran out % per level in loop 0 / 1 / 2 / 3 / 4 / 5'], rows));
  log('');
}

// ---------- main ----------
if (require.main === module) {
  const sets = parseSets();
  const BCC = load(sets);
  const t0 = Date.now();
  log('## Playtester run: ' + SEEDS + ' seeds, ' + TIME + ' s cap' + (Object.keys(sets).length ? ', CONFIG patch `' + JSON.stringify(sets) + '`' : ', stock CONFIG'));
  log('');
  if (PART === 'all' || PART === 'windows') partWindows(BCC);
  if (PART === 'all' || PART === 'games') { const { res, games } = partGames(BCC, SEEDS); printGames(res, games); }
  if (PART === 'all' || PART === 'layouts') partLayouts(BCC, M.max(10, M.round(SEEDS / 2)));
  if (PART === 'all' || PART === 'rhythm') partRhythm(BCC, M.max(10, M.round(SEEDS / 2)));
  if (PART === 'all' || PART === 'endless') partEndless(BCC, M.max(6, M.round(SEEDS / 4)));
  log('_wall ' + ((Date.now() - t0) / 1000).toFixed(0) + ' s_');
  const dir = path.join(__dirname, 'results'); fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'playtester-' + PART + (Object.keys(sets).length ? '-patched' : '') + '.md'), out.join('\n') + '\n');
}
module.exports = { load, play, agg, windows, HUMANS };
