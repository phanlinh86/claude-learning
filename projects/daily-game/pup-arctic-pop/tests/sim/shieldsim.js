#!/usr/bin/env node
// Sprocket's Aurora Pop — SHIELD BALANCE SIM (report-only: never edits game/js).
//
//   node tests/sim/shieldsim.js [--n 40] [--cap 20] [--tag baseline] [--overrides tests/sim/overrides/proposed.json]
//                               [--models bot0.4,...] [--diffs easy,normal,hard] [--workers 2]
//
// Same player models as players.js (they act only through setTarget / setMove / action) plus:
//   bot0.4 / bot0.6        extra bot skills
//   tank                   casual player who NEVER dodges snowballs (relies on the shield: "shield-tank" exploit)
// Extra metrics: shield uptime (share of 'playing' time with the shield on), shields earned / absorbed per minute,
// shield-bonus share of score, snowball contacts per minute, share absorbed, time to the first lost heart,
// deaths per lap, first-loop survival, level pacing per lap.
//
// Overrides JSON: { all:{}, easy:{}, normal:{}, hard:{}, patch:{} }. CONFIG keys go in all/easy/normal/hard.
// `patch` prototypes mechanics that do NOT exist in world.js yet (needs a code change, listed separately in the report):
//   patch.shieldResetOnUse  true  the shield meter (count) goes back to 0 when the shield pops
//   patch.shieldCooldown  s   after an absorb, popped gems don't count toward the next shield for this long
// Writes tests/sim/results/shield_<tag>.md and .json.
'use strict';
const fs = require('fs');
const path = require('path');
const { fork } = require('child_process');
const { load } = require('../unit/load');
const P = require('./players');

const HUMANS = Object.assign({}, P.HUMANS, {
  tank: Object.assign({}, P.HUMANS.casual, { dodge: 0 })
});
const MODELS = ['bot0.4', 'bot0.6', 'bot0.8', 'bot1.0', 'kid4', 'kid6', 'casual', 'spamJump', 'tank'];

function patchWorld(AP, patch) {
  if (!patch) return;
  const W = AP.World.prototype;
  if (patch.shieldResetOnUse) {        // the meter empties when the shield pops (the next one needs a full shieldEvery gems)
    const bonk = W._bonk;
    W._bonk = function (it) { const was = this.shield.on; bonk.call(this, it); if (was && !this.shield.on) this.shield.count = 0; };
  }
  if (patch.shieldCooldown) {
    const tick = W._shieldTick, bonk = W._bonk;
    W._bonk = function (it) { const was = this.shield.on; bonk.call(this, it); if (was && !this.shield.on) this._shCool = this.time + patch.shieldCooldown; };
    W._shieldTick = function () { if (this._shCool && this.time < this._shCool) { this._emit({ type: 'shieldcount', count: this.shield.count }); return; } tick.call(this); };
  }
}

function runGame(job) {
  const AP = load(['rng.js', 'world.js', 'bot.js']);
  const ov = job.overrides || {};
  patchWorld(AP, ov.patch);
  const config = Object.assign({}, AP.DIFFICULTY[job.diff], ov.all || {}, ov[job.diff] || {});
  const w = new AP.World({ seed: job.seed, config });
  const player = job.model.startsWith('bot') ? new P.BotP(AP, w, +job.model.slice(3), job.seed * 13 + 5)
    : new P.Human(w, HUMANS[job.model], job.seed * 31 + 7, AP);
  const dt = 1 / 60, maxT = job.cap * 60;
  const r = { t: 0, dead: false, deadLap: null, deadLevel: null, score: 0, level: 0, firstPop: null, firstHeart: null, firstAbsorb: null,
    lvT: [], playT: 0, shieldT: 0, earned: 0, used: 0, bonus: 0, bonusPts: 0, bonks: 0, gems: 0,
    lapT: [0, 0, 0, 0, 0, 0], lapBonks: [0, 0, 0, 0, 0, 0], lapAbs: [0, 0, 0, 0, 0, 0], carry: 0, levels: 0 };
  let levelStart = 0, go = null;
  while (w.state !== 'dead' && w.time < maxT) {
    player.step(dt); w.update(dt);
    const lap = Math.min(5, w.lap);
    if (w.state === 'playing') { r.playT += dt; if (w.shield.on) r.shieldT += dt; }
    r.lapT[lap] += dt;
    for (const e of w.drainEvents()) {
      const t = w.time - (go || 0);
      if (e.type === 'zone') { levelStart = w.time; r.levels++; if (w.shield.on && e.level > 0) r.carry++; }
      else if (e.type === 'go') { if (go === null) go = w.time; }
      else if (e.type === 'pop') { if (r.firstPop === null) r.firstPop = +t.toFixed(2); }
      else if (e.type === 'bonk') { r.lapBonks[lap]++; if (r.firstHeart === null) r.firstHeart = +t.toFixed(1); }
      else if (e.type === 'shieldpop') { r.lapAbs[lap]++; if (r.firstAbsorb === null) r.firstAbsorb = +t.toFixed(1); }
      else if (e.type === 'shieldbonus') { r.bonus++; r.bonusPts += e.points; }
      else if (e.type === 'cleared') r.lvT[e.level] = +(w.time - levelStart).toFixed(1);
    }
  }
  r.t = +w.time.toFixed(1); r.dead = w.state === 'dead'; r.score = w.score; r.level = w.level;
  if (r.dead) { r.deadLap = w.lap; r.deadLevel = w.level; }
  r.earned = w.shieldsEarned; r.used = w.shieldsUsed; r.bonks = w.bonks; r.gems = w.gems;
  r.lapT = r.lapT.map(v => +v.toFixed(1)); r.playT = +r.playT.toFixed(1); r.shieldT = +r.shieldT.toFixed(1);
  return r;
}

/* ------------------------------------------------------------------ summary */
const q = (a, p) => { a = a.filter(v => v !== null && v !== undefined && isFinite(v)).sort((x, y) => x - y); return a.length ? a[Math.min(a.length - 1, Math.floor(p * a.length))] : NaN; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const sum = a => a.reduce((x, y) => x + y, 0);
const f = (v, d) => isFinite(v) ? v.toFixed(d || 0) : '–';
const pct = v => isFinite(v) ? (100 * v).toFixed(0) + '%' : '–';

function summarize(rs, cap) {
  const s = { n: rs.length }, mins = rs.map(r => r.t / 60), M = sum(mins);
  s.surv = [0.1, 0.5, 0.9].map(p => q(mins, p));
  s.died = mean(rs.map(r => r.dead ? 1 : 0));
  s.died10 = mean(rs.map(r => r.dead && r.t <= 600 ? 1 : 0));
  s.diedLoop1 = mean(rs.map(r => r.dead && r.deadLap === 0 ? 1 : 0));          // lost before finishing winter of loop 1
  s.diedSpring = mean(rs.map(r => r.dead && r.deadLevel === 0 ? 1 : 0));
  s.deathLap = [0, 1, 2, 3].map(L => mean(rs.map(r => r.dead && Math.min(3, r.deadLap) === L ? 1 : 0)));
  s.score = [0.1, 0.5, 0.9].map(p => q(rs.map(r => r.score), p));
  s.level = q(rs.map(r => r.level), 0.5);
  s.clear1 = mean(rs.map(r => r.lvT[0] !== undefined ? 1 : 0));
  s.loop1 = mean(rs.map(r => r.lvT[3] !== undefined ? 1 : 0));
  s.lvMed = [0, 1, 2, 3].map(L => q(rs.map(r => r.lvT[L]), 0.5));
  s.lv2Med = [4, 5, 6, 7].map(L => q(rs.map(r => r.lvT[L]), 0.5));
  s.firstPop = q(rs.map(r => r.firstPop), 0.5);
  s.firstHeart = q(rs.map(r => r.firstHeart === null ? Infinity : r.firstHeart), 0.5);   // Infinity = never lost one
  s.noHeartLost = mean(rs.map(r => r.firstHeart === null ? 1 : 0));
  s.uptime = sum(rs.map(r => r.shieldT)) / Math.max(1, sum(rs.map(r => r.playT)));
  s.earnMin = sum(rs.map(r => r.earned)) / M;
  s.usedMin = sum(rs.map(r => r.used)) / M;
  s.bonkMin = sum(rs.map(r => r.bonks)) / M;
  s.absShare = sum(rs.map(r => r.used)) / Math.max(1, sum(rs.map(r => r.used + r.bonks)));
  s.bonusShare = sum(rs.map(r => r.bonusPts)) / Math.max(1, sum(rs.map(r => r.score)));
  s.carry = sum(rs.map(r => r.carry)) / Math.max(1, sum(rs.map(r => r.levels - 1)));
  s.lapHits = [0, 1, 2, 3].map(L => { const T = sum(rs.map(r => r.lapT[L])) / 60; return T > 0.5 ? sum(rs.map(r => r.lapBonks[L] + r.lapAbs[L])) / T : NaN; });
  s.lapBonks = [0, 1, 2, 3].map(L => { const T = sum(rs.map(r => r.lapT[L])) / 60; return T > 0.5 ? sum(rs.map(r => r.lapBonks[L])) / T : NaN; });
  s.scoreMin = sum(rs.map(r => r.score)) / M;
  return s;
}

function tables(S, models, diffs, title) {
  const each = fn => { let o = ''; for (const d of diffs) for (const m of models) { const s = S[m + '|' + d]; if (s) o += fn(m, d, s); } return o; };
  let md = `# ${title}\n\n## Survival and score\n\n`;
  md += '| Model | Diff | Survival min p10/med/p90 | Died ≤10 min / ≤cap | Died in loop 1 (in spring) | 1st heart lost med s (never) | Score p10/med/p90 | Level med | Clear spring / loop 1 |\n|---|---|---|---|---|---|---|---|---|\n';
  md += each((m, d, s) => `| ${m} | ${d} | ${s.surv.map(v => f(v, 1)).join(' / ')} | ${pct(s.died10)} / ${pct(s.died)} | ${pct(s.diedLoop1)} (${pct(s.diedSpring)}) | ${isFinite(s.firstHeart) ? f(s.firstHeart) : 'never'} (${pct(s.noHeartLost)}) | ${s.score.map(v => f(v)).join(' / ')} | ${f(s.level)} | ${pct(s.clear1)} / ${pct(s.loop1)} |\n`);
  md += '\n## Shield economy\n\n| Model | Diff | Uptime | Earned/min | Absorbed/min | Bonks/min | Hits absorbed | Bonus share of score | Levels started shielded |\n|---|---|---|---|---|---|---|---|---|\n';
  md += each((m, d, s) => `| ${m} | ${d} | ${pct(s.uptime)} | ${f(s.earnMin, 2)} | ${f(s.usedMin, 2)} | ${f(s.bonkMin, 2)} | ${pct(s.absShare)} | ${pct(s.bonusShare)} | ${pct(s.carry)} |\n`);
  md += '\n## Laps: snowball contacts/min → hearts lost/min, and share of runs that died in lap L\n\n| Model | Diff | Lap 1 | Lap 2 | Lap 3 | Lap 4+ | Died lap 1 / 2 / 3 / 4+ |\n|---|---|---|---|---|---|---|\n';
  md += each((m, d, s) => `| ${m} | ${d} | ${[0, 1, 2, 3].map(L => f(s.lapHits[L], 2) + ' → ' + f(s.lapBonks[L], 2)).join(' | ')} | ${s.deathLap.map(pct).join(' / ')} |\n`);
  md += '\n## Pacing: median s per level — loop 1 (spring/summer/autumn/winter) · loop 2\n\n| Model | Diff | Loop 1 | Loop 2 | 1st pop s |\n|---|---|---|---|---|\n';
  md += each((m, d, s) => `| ${m} | ${d} | ${s.lvMed.map(v => f(v)).join(' / ')} | ${s.lv2Med.map(v => f(v)).join(' / ')} | ${f(s.firstPop, 1)} |\n`);
  return md;
}

/* ------------------------------------------------------------------ parallel runner */
function runAll(jobs, workers, done) {
  const out = new Array(jobs.length);
  let next = 0, fin = 0;
  const nW = Math.max(1, Math.min(workers || require('os').cpus().length, 4, jobs.length));
  for (let k = 0; k < nW; k++) {
    const ch = fork(__filename, ['--worker']);
    const feed = () => { if (next < jobs.length) { ch.send({ i: next, job: jobs[next] }); next++; } else ch.send('exit'); };
    ch.on('message', (m) => { out[m.i] = m.r; if (++fin === jobs.length) done(out); feed(); });
    feed();
  }
}

if (process.argv[2] === '--worker') {
  process.on('message', (m) => { if (m === 'exit') process.exit(0); process.send({ i: m.i, r: runGame(m.job) }); });
} else if (require.main === module) {
  const arg = (k, d) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
  const N = +arg('n', 40), cap = +arg('cap', 20), tag = arg('tag', 'baseline');
  const models = arg('models', MODELS.join(',')).split(','), diffs = arg('diffs', 'easy,normal,hard').split(',');
  const ovPath = arg('overrides', null), overrides = ovPath ? JSON.parse(fs.readFileSync(ovPath, 'utf8')) : null;
  const jobs = [];
  for (const model of models) for (const diff of diffs) for (let k = 0; k < N; k++) jobs.push({ model, diff, seed: 1000 + k * 7919, cap, overrides });
  const t0 = Date.now();
  runAll(jobs, +arg('workers', 0), (out) => {
    const C = {}, S = {};
    jobs.forEach((j, i) => { (C[j.model + '|' + j.diff] = C[j.model + '|' + j.diff] || []).push(out[i]); });
    for (const k in C) S[k] = summarize(C[k], cap);
    const md = tables(S, models, diffs, `Shield sim — ${tag} — ${N} rounds per cell, ${cap} min cap${ovPath ? ' — ' + path.basename(ovPath) : ''}`) +
      `\n${jobs.length} runs in ${((Date.now() - t0) / 1000).toFixed(0)} s.\n`;
    console.log(md);
    const dir = path.join(__dirname, 'results');
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, `shield_${tag}.md`), md);
    fs.writeFileSync(path.join(dir, `shield_${tag}.json`), JSON.stringify({ tag, N, cap, overrides, summary: S }));
  });
}
module.exports = { runGame, summarize, tables, MODELS, HUMANS };
