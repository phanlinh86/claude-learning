#!/usr/bin/env node
// Nutmeg's Oasis Orbit — high-speed playtest runner (report-only: never edits game/).
// Run from projects/daily-game/snail-oasis-flight:
//   node tests/sim/run.js                       # base + rec (tests/sim/proposed.json), all players, all difficulties
//   node tests/sim/run.js --quick               # fewer seeds (≈1/4)
//   node tests/sim/run.js --tags=base           # only the current game
//   node tests/sim/run.js --tags=base --diffs=easy --nh=100   # subset (--nh/--ne/--nb = seeds per human/exploit/bot)
//   node tests/sim/run.js --from=tests/sim/out/raw-base.json   # re-summarise saved rounds without replaying
//   node tests/sim/run.js --reach               # also the exact no-hit reachability proof (slow)
// Writes tests/sim/out/raw-<tags>.json and summary-<tags>.md (tables used by docs/reports/playtest.md).
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const os = require('os');

const OUT = path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const arg = k => { const a = process.argv.find(s => s.startsWith('--' + k)); return a === undefined ? undefined : (a.includes('=') ? a.split('=')[1] : true); };
const QUICK = !!arg('quick');
const TAGS = (arg('tags') || 'base,rec').split(',');
const DIFFS = (arg('diffs') || 'easy,normal,hard').split(',');
const CAP = +(arg('cap') || 300);   // s: Honey Dune → Rosy Rock → Ringed Sand → Twin-Moon → Honey Dune (round 2)
const REACH_S = 240;

/* the recommended changes (World `config` overrides per difficulty), see docs/reports/playtest.md */
const REC = JSON.parse(fs.readFileSync(path.join(__dirname, 'proposed.json'), 'utf8'));
const CONFIGS = { base: { easy: {}, normal: {}, hard: {} }, rec: REC };
const HUMANS = ['kid4', 'kid6', 'adult'];
const EXPLOITS = ['spam', 'ceiling', 'hover', 'reckless', 'idle'];
const BOTS = ['bot0.3', 'bot0.5', 'bot0.7', 'bot0.85', 'bot1'];
const NS = { human: +(arg('nh') || (QUICK ? 30 : 100)), exploit: +(arg('ne') || (QUICK ? 15 : 40)), bot: +(arg('nb') || (QUICK ? 8 : 20)) };

const jobs = [];
for (const tag of TAGS) for (const diff of DIFFS) {
  const config = (CONFIGS[tag] || {})[diff] || {};
  for (const p of HUMANS) for (let s = 1; s <= NS.human; s++) jobs.push({ type: 'round', tag, diff, seed: s, player: p, cap: CAP, config });
  for (const p of EXPLOITS) for (let s = 1; s <= NS.exploit; s++) jobs.push({ type: 'round', tag, diff, seed: s, player: p, cap: CAP, config });
  for (const p of BOTS) for (let s = 1; s <= NS.bot; s++) jobs.push({ type: 'round', tag, diff, seed: 1000 + s, player: p, cap: CAP, config });
  for (let s = 1; s <= (QUICK ? 30 : 100); s++) jobs.push({ type: 'first', tag, diff, seed: s, config });
  if (arg('reach')) for (let s = 1; s <= (QUICK ? 2 : 4); s++) jobs.push({ type: 'reach', tag, diff, seed: 500 + s, config, secs: REACH_S });
}
const cost = j => j.type === 'reach' ? 1e6 : j.type === 'first' ? 1 : (j.player.startsWith('bot') || j.player === 'reckless' ? 100 : HUMANS.includes(j.player) ? 60 : 5);
jobs.sort((a, b) => cost(b) - cost(a));

function runPool(list, script) {
  return new Promise(resolve => {
    const nW = Math.max(1, Math.min(os.cpus().length, 8)), results = [];
    let next = 0, live = 0, done = 0;
    const t0 = Date.now();
    for (let i = 0; i < nW; i++) {
      const wk = fork(script || path.join(__dirname, 'harness.js'), ['worker']);
      live++;
      const feed = () => { const c = list.slice(next, next + (next < list.length && list[next].type === 'reach' ? 1 : 4)); next += c.length; if (c.length) wk.send({ cmd: 'jobs', jobs: c }); else wk.send({ cmd: 'exit' }); };
      wk.on('message', m => {
        if (m.cmd !== 'done') return;
        results.push(...m.out); done += m.out.length;
        if (done % 200 < m.out.length) process.stderr.write(`  ${done}/${list.length} jobs, ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
        feed();
      });
      wk.on('exit', () => { if (--live === 0) resolve(results); });
      feed();
    }
  });
}

/* ------------------------------------------------------------------ stats helpers (also used by sweep.js) */
const q = (a, p) => { if (!a.length) return NaN; const b = [...a].sort((x, y) => x - y); return b[Math.min(b.length - 1, Math.floor(p * b.length))]; };
const med = a => q(a, 0.5);
const pct = (n, d) => d ? (100 * n / d).toFixed(0) + ' %' : '–';
const f0 = v => (isFinite(v) ? v.toFixed(0) : '–'), f1 = v => (isFinite(v) ? v.toFixed(1) : '–');
const wilsonLo = (k, n) => { if (!n) return NaN; const z = 1.96, p = k / n, d = 1 + z * z / n; return 100 * (p + z * z / (2 * n) - z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / d; };

function agg(rs) {
  const n = rs.length, mins = rs.reduce((s, r) => s + r.t, 0) / 60, sum = f => rs.reduce((s, r) => s + f(r), 0);
  const fl = rs.map(r => r.firstLeaf).filter(v => v !== null);
  const reachM = k => rs.filter(r => r.maxMult >= k).length / n;
  const tFirst = k => med(rs.map(r => r.firstMult[k]).filter(v => v !== null));
  const leafPts = sum(r => r.ptsLeafBase + r.ptsLeafBonus);
  const playT = sum(r => r.multT.reduce((a, b) => a + b, 0));
  return {
    n, mins,
    tMed: med(rs.map(r => r.t)), tP10: q(rs.map(r => r.t), 0.1), tP90: q(rs.map(r => r.t), 0.9),
    sMed: med(rs.map(r => r.score)), sP10: q(rs.map(r => r.score), 0.1), sP90: q(rs.map(r => r.score), 0.9),
    clear1: rs.filter(r => r.level >= 1).length, z: [1, 2, 3, 4].map(L => rs.filter(r => r.level >= L).length / n),
    fl: med(fl), lpm: sum(r => r.leaves) / mins, catch: sum(r => r.leaves) / Math.max(1, sum(r => r.leaves + r.missed)),
    bpm: sum(r => r.bumps.length) / mins, bat: sum(r => r.batteryGains) / mins, fpm: sum(r => r.flaps) / mins,
    ceil: sum(r => r.ceilingT) / (mins * 60), floor: sum(r => r.floorT) / (mins * 60),
    m: [2, 3, 4, 5].map(reachM), mZ0: [2, 3, 5].map(k => rs.filter(r => r.maxMultZ0 >= k).length / n),
    tm: [2, 3, 5].map(tFirst), mt: [1, 2, 3, 4, 5].map(k => sum(r => r.multT[k]) / Math.max(1e-9, playT)),
    bonusShare: sum(r => r.ptsLeafBonus) / Math.max(1, sum(r => r.score)), leafShare: leafPts / Math.max(1, sum(r => r.score)),
    downMissPm: sum(r => r.downMiss) / mins, downBumpPm: sum(r => r.downBump) / mins, upPm: sum(r => r.multUps) / mins,
    bestRun: med(rs.map(r => r.bestRun)),
    diedZ: [0, 1, 2, 3].map(z => rs.filter(r => r.died && r.level === z).length / n), surv: rs.filter(r => !r.died).length / n,
    d1: med(rs.filter(r => r.died && r.level === 0).map(r => r.t))
  };
}
function causes(rs) {
  const all = rs.flatMap(r => r.bumps), n = all.length, by = {};
  for (const b of all) { const k = b.kind === 'counter' ? 'sand' : b.kind === 'stack' ? (b.rel === 'top' ? 'stack top' : 'stack side') : b.kind === 'hang' ? (b.part === 'head' ? (b.rel === 'under' ? 'hanger under' : 'hanger side/top') : 'chain/handle') : 'fountain'; by[k] = (by[k] || 0) + 1; }
  return { n, by, lapse: all.filter(b => b.paused).length / (n || 1) };
}

module.exports = { agg, causes, q, med, pct, f0, f1, wilsonLo, runPool };
if (require.main !== module) return;

(async () => {
  const t0 = Date.now();
  const LABEL = require('./harness.js').PLAYERS;
  process.stderr.write(`${jobs.length} jobs on ${os.cpus().length} cores (${QUICK ? 'quick' : 'full'})\n`);
  let res;
  if (arg('from')) res = JSON.parse(fs.readFileSync(arg('from'), 'utf8'));
  else { res = await runPool(jobs); fs.writeFileSync(path.join(OUT, `raw-${TAGS.join('-')}.json`), JSON.stringify(res)); }
  const L = [], line = s => L.push(s);
  line(`# Playtest simulation summary\n\nGenerated by \`node tests/sim/run.js ${process.argv.slice(2).join(' ')}\` in ${((Date.now() - t0) / 1000).toFixed(0)} s. Cap ${CAP} s per round.\n`);
  if (TAGS.includes('rec')) line('Recommended config (tag `rec`, tests/sim/proposed.json):\n```json\n' + JSON.stringify(REC) + '\n```\n');
  for (const tag of TAGS) for (const diff of DIFFS) {
    const rounds = res.filter(r => r.type === 'round' && r.tag === tag && r.diff === diff);
    if (!rounds.length) continue;
    const by = p => rounds.filter(r => r.player === p);
    line(`\n## ${tag} / ${diff} (${rounds.length} rounds)\n`);
    line('| player | n | survival med (p10–p90) s | clears planet 1 (95 % low) | reach planet 2 / 3 / 4 / round 2 | score med (p10–p90) | 1st leaf s | leaves/min | catch rate | bumps/min | hearts back/min | taps/min | at ceiling | near sand |');
    line('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const p of [...HUMANS, ...BOTS, ...EXPLOITS]) {
      const rs = by(p); if (!rs.length) continue;
      const a = agg(rs);
      line(`| ${LABEL[p].label} | ${a.n} | ${f0(a.tMed)} (${f0(a.tP10)}–${f0(a.tP90)}) | ${pct(a.clear1, a.n)} (${f0(wilsonLo(a.clear1, a.n))} %) | ${a.z.map(v => (100 * v).toFixed(0)).join(' / ')} % | ${f0(a.sMed)} (${f0(a.sP10)}–${f0(a.sP90)}) | ${f1(a.fl)} | ${f0(a.lpm)} | ${pct(a.catch * 1000, 1000)} | ${f1(a.bpm)} | ${f1(a.bat)} | ${f0(a.fpm)} | ${(100 * a.ceil).toFixed(0)} % | ${(100 * a.floor).toFixed(0)} % |`);
    }
    line('\nCombo meter: share of rounds that ever reach ×2 / ×3 / ×4 / ×5; reach ×2 / ×3 / ×5 within planet 1; median time to first ×2 / ×3 / ×5; share of play time at ×1…×5; share of the score that is multiplier bonus (leaf points above ×1) and from leaves at all; step changes per minute.\n');
    line('| player | ever ×2 / ×3 / ×4 / ×5 | in planet 1: ×2 / ×3 / ×5 | 1st ×2 / ×3 / ×5 s | time at ×1/×2/×3/×4/×5 | bonus share | leaf share | ups/min | downs/min miss / bump | best run med |');
    line('|---|---|---|---|---|---|---|---|---|---|');
    for (const p of [...HUMANS, ...BOTS, 'hover', 'reckless']) {
      const rs = by(p); if (!rs.length) continue;
      const a = agg(rs);
      line(`| ${LABEL[p].label} | ${a.m.map(v => (100 * v).toFixed(0)).join(' / ')} % | ${a.mZ0.map(v => (100 * v).toFixed(0)).join(' / ')} % | ${a.tm.map(f0).join(' / ')} | ${a.mt.map(v => (100 * v).toFixed(0)).join('/')} % | ${(100 * a.bonusShare).toFixed(0)} % | ${(100 * a.leafShare).toFixed(0)} % | ${f1(a.upPm)} | ${f1(a.downMissPm)} / ${f1(a.downBumpPm)} | ${f0(a.bestRun)} |`);
    }
    line('\nWhere rounds end (round 1) and bump causes:\n');
    line('| player | ends in planet 1 / 2 / 3 / 4 | survives cap | median death t in planet 1 | bumps | sand | stack top | stack side | hanger under | hanger side/top | chain/handle | fountain | in/after a lapse |');
    line('|---|---|---|---|---|---|---|---|---|---|---|---|---|');
    for (const p of [...HUMANS, 'bot0.5', 'bot1', ...EXPLOITS]) {
      const rs = by(p); if (!rs.length) continue;
      const a = agg(rs), c = causes(rs), g = k => c.by[k] || 0;
      line(`| ${LABEL[p].label} | ${a.diedZ.map(v => (100 * v).toFixed(0)).join(' / ')} % | ${pct(a.surv * 100, 100)} | ${f0(a.d1)} | ${c.n} | ${['sand', 'stack top', 'stack side', 'hanger under', 'hanger side/top', 'chain/handle', 'fountain'].map(k => pct(g(k), c.n)).join(' | ')} | ${LABEL[p].kind === 'human' ? pct(c.lapse * c.n, c.n) : '–'} |`);
    }
    const st = rounds.reduce((a, r) => { for (const k in r.stuck) a[k] = (a[k] || 0) + r.stuck[k]; return a; }, {});
    const leavesAll = rounds.reduce((a, r) => a + r.leaves + r.missed, 0);
    line(`\nStuck-state checks (${rounds.length} rounds): NaN frames ${st.nan}, Nutmeg x outside 150–360 px ${st.xOut} frames, powered down > 20 s ${st.downLong}, leaves that ever overlapped a solid ${st.leafInside} of ${leavesAll} decided.\n`);
    const fv = res.filter(r => r.type === 'first' && r.tag === tag && r.diff === diff);
    if (fv.length) line(`First obstacle on screen (${fv.length} seeds): 16:9 min ${Math.min(...fv.map(r => r.t960)).toFixed(2)} s (median ${med(fv.map(r => r.t960)).toFixed(2)} s); 2.2:1 phone min ${Math.min(...fv.map(r => r.tWide)).toFixed(2)} s. First leaf reaches Nutmeg's x at ${med(fv.map(r => r.tLeaf)).toFixed(2)} s (median).\n`);
    const rc = res.filter(r => r.type === 'reach' && r.tag === tag && r.diff === diff);
    if (rc.length) line(`No-hit path exists for the first ${REACH_S} s on ${rc.filter(r => r.ok).length}/${rc.length} seeds; fewest safe states ${Math.min(...rc.map(r => r.minAlive))}; narrowest free band for the centre ${Math.min(...rc.map(r => r.minFree))} px.\n`);
  }
  fs.writeFileSync(path.join(OUT, `summary-${TAGS.join('-')}.md`), L.join('\n') + '\n');
  console.log(L.join('\n'));
  process.stderr.write(`done in ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);
})();
