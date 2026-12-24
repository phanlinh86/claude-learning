#!/usr/bin/env node
// High-speed playtest v2 (report-only, never touches game/): thousands of headless rounds with bots and
// human-like models, with splash attribution (take-off kind, target kind, day phase, planet, cause),
// planet pacing, glow-note share and hearts economy.
//   node tests/sim/hs.js [--patch tests/sim/patch.json] [--quick] [--only easy:kid4,bot0.3] [--n 20] [--cap 600] [--out f.json]
//   node tests/sim/hs.js --summ tests/sim/out/hs_before.json [tests/sim/out/hs_after.json]
'use strict';
const fs = require('fs'), path = require('path'), os = require('os'), { fork } = require('child_process');
const DT = 1 / 60;

function extraModels(EAH, MODELS, human) {
  // the brief's 4-year-old: big jitter (±0.30 s) and a late bias, 10 % forgets 1–2.5 s, 15 % double taps,
  // a slow "uh-oh" save (0.5–0.7 s reaction, 40 % of the time), plans only with what is lit
  MODELS.kid4slow = (w, rng) => human(w, rng, { jitter: 0.30, bias: 0.05, aware: 0, dbl: 0.15, forget: 0.10, forgetMin: 1, forgetMax: 2.5, save: 'kid', saveP: 0.4, react: [0.5, 0.7] });
  // a younger / sloppier child: ±0.40 s, forgets 15 %
  MODELS.kid3 = (w, rng) => human(w, rng, { jitter: 0.40, bias: 0.05, aware: 0, dbl: 0.2, forget: 0.15, forgetMin: 1, forgetMax: 3, save: 'kid', saveP: 0.3, react: [0.6, 0.8] });
}

function runOne(EAH, MODELS, job) {
  const { diff, seed, model, skill, cap, config } = job;
  const w = new EAH.World({ seed, difficulty: diff, config });
  const rng = new EAH.RNG(seed * 7919 + 17);
  const pl = model === 'bot' ? new EAH.Bot(w, { skill, seed: seed * 7 + 1 }) : MODELS[model](w, rng);
  const R = { t: 0, firstPt: -1, lvlEnd: [], splByLvl: [], timeByLvl: [], heartsGot: 0, heartsLost: 0, freeSpl: 0,
    dayT: { day: 0, dusk: 0, night: 0, dawn: 0 }, dayS: { day: 0, dusk: 0, night: 0, dawn: 0 },
    zpT: {}, zpS: {}, splFrom: {}, splTo: {}, landTo: {}, cause: {}, notes: 0, glow: 0, notesNight: 0, hops: 0, minHearts: w.hearts, unfair: [] };
  let lastPlat = null, groundHop = false, dbl = false, t = 0, prevAir = 0;
  const inc = (o, k) => { o[k] = (o[k] || 0) + 1; };
  while (w.phase !== 'over' && t < cap) {
    const p = w.frog;
    if (p.onGround) { lastPlat = w.platById(p.plat); }
    pl.step(DT);
    if (w.phase === 'playing') { const L = w.level; R.timeByLvl[L] = (R.timeByLvl[L] || 0) + DT; R.dayT[w.day.phase] += DT; const zk = w.zone + (w.day.phase === 'night' ? 'N' : w.day.phase === 'day' ? 'D' : 'T'); R.zpT[zk] = (R.zpT[zk] || 0) + DT; }
    w.update(DT); t += DT;
    for (const e of w.drainEvents()) {
      if (e.type === 'splash') {
        if (!e.cost) { R.freeSpl++; continue; }
        R.heartsLost++;
        R.splByLvl[w.level] = (R.splByLvl[w.level] || 0) + 1; R.dayS[w.day.phase]++; inc(R.zpS, w.zone + (w.day.phase === 'night' ? 'N' : w.day.phase === 'day' ? 'D' : 'T'));
        // target: the first platform whose walkable right edge is ahead of the splash point (not the take-off one)
        let tgt = lastPlat ? w.plats.find(P => P.from === lastPlat.id) : null;
        if (!tgt) for (const P of w.plats) if (P !== lastPlat && P.x + P.halfW > e.x && (!tgt || P.x < tgt.x)) tgt = P;
        const from = lastPlat ? lastPlat.kind + (lastPlat.nap ? '' : '') : 'none';
        inc(R.splFrom, from); inc(R.splTo, tgt ? tgt.kind : 'none');
        let cause;
        if (!groundHop) cause = 'walkedOff';                       // never tapped (forgot / too late)
        else if (tgt && e.x < tgt.x - tgt.halfW) cause = 'short';  // hop came down before the target (tapped late / too soon to reach)
        else cause = 'long';                                       // overshot (tapped too early)
        inc(R.cause, cause + (dbl ? '+flap' : ''));
        groundHop = false; dbl = false;
        if (model === 'bot' && skill >= 1 && R.unfair.length < 5) R.unfair.push({ t: +t.toFixed(2), lvl: w.level, ph: w.day.phase, from, to: tgt && tgt.kind });
      } else if (e.type === 'hop') { if (e.n === 1) groundHop = true; else dbl = true; }
      else if (e.type === 'land') { groundHop = false; dbl = false; if (e.score > 0) inc(R.landTo, e.kind); }
      else if (e.type === 'heart') R.heartsGot++;
      else if (e.type === 'note') { R.notes++; if (e.glow) R.glow++; }
      else if (e.type === 'levelUp' && !e.skip) R.lvlEnd.push(+t.toFixed(1));
      if (R.firstPt < 0 && (e.type === 'note' || (e.type === 'land' && e.score > 0))) R.firstPt = +t.toFixed(2);
    }
    if (w.hearts < R.minHearts) R.minHearts = w.hearts;
  }
  R.t = t; R.over = w.phase === 'over'; R.score = w.score; R.level = w.level;
  R.fallbacks = w.genFallbacks || 0; R.revealMiss = w.revealMiss || 0; R.splashes = R.heartsLost; R.hops = w.stats.hops; R.nights = w.stats.nights;
  return R;
}

// ------------------------------------------------------------ child
if (process.argv[2] === '--child') {
  const EAH = require('./load')(['rng.js', 'world.js', 'bot.js']);
  const M = require('./models');
  // models.js does not export human(); rebuild it from the module source (same file, same code)
  const src = fs.readFileSync(path.join(__dirname, 'models.js'), 'utf8');
  const human = new Function('module', 'require', src + '\nreturn human;')({ exports: {} }, require);
  extraModels(EAH, M.MODELS, human);
  process.on('message', jobs => { const out = jobs.map(j => Object.assign({ id: j.id }, runOne(EAH, M.MODELS, j))); process.send(out, () => process.exit(0)); });
  return;
}

// ------------------------------------------------------------ summary
const q = (a, p) => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * (b.length - 1) + 0.5))]; };
function summ(file) {
  const { byG } = JSON.parse(fs.readFileSync(file, 'utf8')); const out = {};
  for (const g in byG) {
    const R = byG[g], n = R.length, totMin = R.reduce((a, r) => a + r.t, 0) / 60;
    const sum = (f) => R.reduce((a, r) => a + f(r), 0);
    const merge = k => { const o = {}; for (const r of R) for (const x in r[k]) o[x] = (o[x] || 0) + r[k][x]; return o; };
    const spl = [], ttl = [];
    for (let L = 0; L < 6; L++) { let s = 0, tt = 0; for (const r of R) { s += r.splByLvl[L] || 0; tt += r.timeByLvl[L] || 0; } spl.push(tt > 30 ? +(s / tt * 60).toFixed(2) : null); }
    const day = {}; for (const k of ['day', 'dusk', 'night', 'dawn']) { const s = sum(r => r.dayS[k]), tt = sum(r => r.dayT[k]); day[k] = tt > 10 ? +(s / tt * 60).toFixed(2) : null; }
    const dayShare = {}; const allT = sum(r => r.t); for (const k of ['day', 'dusk', 'night', 'dawn']) dayShare[k] = +(sum(r => r.dayT[k]) / allT).toFixed(2);
    const splTo = merge('splTo'), landTo = merge('landTo'), splPerLand = {};
    for (const k in landTo) splPerLand[k] = +(((splTo[k] || 0) / (landTo[k] + (splTo[k] || 0))) * 100).toFixed(1);
    const zpT = merge('zpT'), zpS = merge('zpS'), zp = {};
    for (const k of Object.keys(zpT).sort()) if (zpT[k] > 20) zp[k] = +(((zpS[k] || 0) / zpT[k]) * 60).toFixed(2);
    out[g] = { zp, fallbacks: sum(r => r.fallbacks), revealMiss: sum(r => r.revealMiss),
      n, surv: [q(R.map(r => r.t), .5), q(R.map(r => r.t), .1), q(R.map(r => r.t), .9)].map(x => +x.toFixed(0)),
      lost: +(R.filter(r => r.over).length / n).toFixed(2),
      score: [q(R.map(r => r.score), .5), q(R.map(r => r.score), .1), q(R.map(r => r.score), .9)],
      firstPt: q(R.filter(r => r.firstPt >= 0).map(r => r.firstPt), .5),
      reach: [1, 2, 3, 4, 5].map(k => +(R.filter(r => r.level >= k).length / n).toFixed(2)),   // P(cleared ≥ k planets)
      levelMed: q(R.map(r => r.level + 1), .5),
      planet1End: q(R.filter(r => r.lvlEnd.length).map(r => r.lvlEnd[0]), .5),
      splPerMinByPlanet: spl, splPerMin: +(sum(r => r.splashes) / totMin).toFixed(2),
      splPerMinByPhase: day, phaseShare: dayShare,
      splFrom: merge('splFrom'), splTo, splPctOfArrivals: splPerLand, cause: merge('cause'),
      heartsGotPerMin: +(sum(r => r.heartsGot) / totMin).toFixed(2), heartsLostPerMin: +(sum(r => r.heartsLost) / totMin).toFixed(2),
      minHeartsMed: q(R.map(r => r.minHearts), .5),
      notesPerMin: +(sum(r => r.notes) / totMin).toFixed(1), glowShare: +(sum(r => r.glow) / Math.max(1, sum(r => r.notes))).toFixed(2),
      unfair: [].concat(...R.map(r => r.unfair)).slice(0, 5)
    };
  }
  return out;
}
function line(r) {
  return `n${r.n} surv ${r.surv[0]} [${r.surv[1]}-${r.surv[2]}] lost ${(r.lost * 100).toFixed(0)}% | score ${r.score[0]} [${r.score[1]}-${r.score[2]}] | 1st ${r.firstPt}s | ` +
    `clr≥1/2/4 ${r.reach[0]}/${r.reach[1]}/${r.reach[3]} | spl/min ${r.splPerMin} byPl ${r.splPerMinByPlanet.slice(0, 4).join(' ')} byPh d${r.splPerMinByPhase.day} k${r.splPerMinByPhase.dusk} n${r.splPerMinByPhase.night} w${r.splPerMinByPhase.dawn} | ` +
    `♥+${r.heartsGotPerMin} ♥-${r.heartsLostPerMin} | glow ${r.glowShare}`;
}

const args = process.argv.slice(2);
const arg = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
if (args[0] === '--summ') {
  const fl = args.slice(1).filter(a => !a.startsWith('--')); const A = summ(fl[0]), B = fl[1] ? summ(fl[1]) : null;
  for (const g of Object.keys(A)) { console.log(g.padEnd(18), line(A[g])); if (B && B[g]) console.log(''.padEnd(18), line(B[g])); }
  if (args.includes('--detail')) for (const g of Object.keys(A)) { const x = A[g]; console.log(g, JSON.stringify({ fb: x.fallbacks, rm: x.revealMiss, zp: x.zp, from: x.splFrom, to: x.splTo, pct: x.splPctOfArrivals, cause: x.cause, phase: x.phaseShare, unfair: x.unfair, p1: x.planet1End, minH: x.minHeartsMed, npm: x.notesPerMin })); if (B && B[g]) { const y = B[g]; console.log('  after', JSON.stringify({ fb: y.fallbacks, rm: y.revealMiss, zp: y.zp, from: y.splFrom, to: y.splTo, pct: y.splPctOfArrivals, cause: y.cause, unfair: y.unfair, minH: y.minHeartsMed })); } }
  return;
}

// ------------------------------------------------------------ parent
const quick = args.includes('--quick');
const patch = arg('--patch') ? JSON.parse(fs.readFileSync(arg('--patch'), 'utf8')) : {};
const only = arg('--only');
const outFile = arg('--out', path.join(__dirname, 'out', 'hs_' + (arg('--patch') ? path.basename(arg('--patch'), '.json') : 'before') + '.json'));
const NB = quick ? 6 : 20, NH = quick ? 30 : 100, NX = quick ? 10 : 30;
const groups = [];
for (const diff of ['easy', 'normal', 'hard']) {
  for (const skill of [0.3, 0.5, 0.7, 0.85, 1]) groups.push({ name: `bot${skill}`, diff, model: 'bot', skill, n: NB, cap: 600 });
  for (const m of ['kid4', 'kid4slow', 'kid3']) groups.push({ name: m, diff, model: m, n: diff === 'easy' ? NH : NH >> 1, cap: 600 });
  groups.push({ name: 'adult', diff, model: 'adult', n: NH, cap: 600 });
  for (const m of ['spam15', 'spam30', 'rhythm60']) groups.push({ name: m, diff, model: m, n: NX, cap: 600 });
  groups.push({ name: 'idle', diff, model: 'idle', n: 10, cap: 120 });
}
const sel = groups.filter(g => !only || only.split(',').some(o => o === g.name || o === g.diff + ':' + g.name || o === g.diff));
const nOver = arg('--n'), capOver = arg('--cap');
for (const g of sel) { if (nOver) g.n = +nOver; if (capOver) g.cap = +capOver; }
const jobs = [];
for (const g of sel) for (let s = 1; s <= g.n; s++) jobs.push({ id: jobs.length, g: g.diff + ':' + g.name, diff: g.diff, seed: 1000 + s, model: g.model, skill: g.skill, cap: g.cap, config: patch[g.diff] || {} });
const NC = Math.max(1, Math.min(os.cpus().length, 8));
const parts = Array.from({ length: NC }, () => []); jobs.forEach((j, i) => parts[i % NC].push(j));
const t0 = Date.now();
Promise.all(parts.map(p => new Promise((res, rej) => { const c = fork(__filename, ['--child']); c.on('message', res); c.on('error', rej); c.send(p); }))).then(rs => {
  const res = [].concat(...rs), byG = {};
  for (const r of res) { const j = jobs[r.id]; (byG[j.g] = byG[j.g] || []).push(r); }
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, JSON.stringify({ patch, byG }));
  console.log(`${jobs.length} rounds in ${((Date.now() - t0) / 1000).toFixed(0)} s → ${outFile}`);
});
