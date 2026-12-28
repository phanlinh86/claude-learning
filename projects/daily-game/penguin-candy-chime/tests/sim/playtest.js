// Bonbon's Candy Chime Tower — the main high-speed playtest (headless, report-only: never edits game/).
//   node tests/sim/playtest.js                 → prints the tables and writes results/playtest.md
//   --seeds N (default 20)  --time S (default 600)  --set path=value (CONFIG override, repeatable, e.g. --set gold.pathW=0.4)
// Rows = difficulty × player model. Per row: pacing per season (first loop), spring clear rate, survival, golden-note
// spawns / catches, notes and Encores, hearts lost, Perfect %, and the melody check (land.note must count 0, 1, 2 … per level).
'use strict';
const fs = require('fs');
const path = require('path');
const L = require('./lib');
const P = require('./players');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf(k); return i >= 0 ? args[i + 1] : d; };
const SEEDS = +opt('--seeds', 20), TIME = +opt('--time', 600);
const OUT = path.join(__dirname, 'results');
const ZN = ['spring', 'summer', 'autumn', 'winter'];

// --set a.b=v overrides
const overrides = {};
args.forEach((a, i) => {
  if (a !== '--set') return;
  const [k, v] = args[i + 1].split('='); const ks = k.split('.'); let o = overrides;
  ks.slice(0, -1).forEach(x => { o = o[x] = o[x] || {}; });
  o[ks[ks.length - 1]] = JSON.parse(v);
});

const kidOpts = { name: 'kid', react: [0.45, 0.95], k: 0.8, kSd: 0.13, aimSd: 0.24, random: 0.1, late: 0.15, pass: 0.25, double: 0.12, distract: 0.1 };
const PLAYERS = {
  'bot0.35': (BCC) => P.botPlayer(BCC, 0.35),
  'bot0.5': (BCC) => P.botPlayer(BCC, 0.5),
  'bot0.7': (BCC) => P.botPlayer(BCC, 0.7),
  'bot0.9': (BCC) => P.botPlayer(BCC, 0.9),
  kid: (BCC, s) => P.kidPlayer(BCC, s, kidOpts),                    // 4–6 y: late, noisy, random + double taps, distracted
  kid6: (BCC, s) => P.kidPlayer(BCC, s, { name: 'kid6', react: [0.35, 0.65], k: 0.86, kSd: 0.1, aimSd: 0.16, random: 0.05, late: 0.08, distract: 0.05 }),
  adult: (BCC, s) => P.adultPlayer(BCC, s),
  spam: (BCC, s) => P.spamPlayer(BCC, s),
  appleGreed: (BCC, s) => P.appleGreed(BCC, s)
};
const ROWS = [];
for (const d of ['easy', 'normal', 'hard']) for (const p of Object.keys(PLAYERS)) {
  if (d === 'hard' && /kid|bot0.35/.test(p)) continue;
  ROWS.push([d, p]);
}

function play(BCC, diff, pname, seed) {
  const w = new BCC.World({ seed, difficulty: diff, width: 960, height: 540 });
  const pl = PLAYERS[pname](BCC, seed); if (pl.attach) pl.attach(w, seed);
  const g = { over: false, t: 0, score: 0, levels: [], songBad: 0 };
  const newLv = (t) => ({ zone: w.zone, loop: w.loop, t0: t, t: null, cleared: false, drops: 0, perfect: 0, lost: 0, notes: 0, golds: 0, goldSpawns: 0, pies: 0 });
  let lv = newLv(0), t = 0, song = 0; const dt = 1 / 60;
  while (t < TIME) {
    pl.step(dt, w, t); w.update(dt); t += dt;
    for (const e of w.drainEvents()) {
      switch (e.type) {
        case 'drop': lv.drops++; break;
        case 'land': if (e.stay) { if (e.note !== song) g.songBad++; song++; } break;
        case 'perfect': lv.perfect++; break;
        case 'heartLost': lv.lost++; break;
        case 'apple': lv.notes++; break;
        case 'gold': lv.golds++; break;
        case 'goldSpawn': lv.goldSpawns++; break;
        case 'pie': lv.pies++; break;
        case 'levelUp': lv.t = t - lv.t0; lv.cleared = true; g.levels.push(lv); lv = newLv(t); song = 0; break;
        case 'gameOver': g.over = true; break;
      }
    }
    if (w.phase === 'over') break;
  }
  if (!lv.cleared) { lv.t = t - lv.t0; g.levels.push(lv); }
  g.t = t; g.score = w.score;
  return g;
}

const q = L.q, f = L.f, sum = (a, fn) => a.reduce((s, x) => s + fn(x), 0);
function agg(games) {
  const all = [].concat(...games.map(g => g.levels));
  const first = games.map(g => g.levels[0]);
  const r = {
    n: games.length, over: 100 * games.filter(g => g.over).length / games.length, surv: q(games.map(g => g.t), 0.5),
    score: q(games.map(g => g.score), 0.5),
    springClear: 100 * first.filter(l => l.cleared).length / games.length,
    springLost: sum(first, l => l.lost) / games.length,
    levels: q(games.map(g => g.levels.filter(l => l.cleared).length), 0.5),
    goldSpawns: sum(all, l => l.goldSpawns), golds: sum(all, l => l.golds),
    goldsPerLv: sum(all, l => l.golds) / (all.length || 1), spawnsPerLv: sum(all, l => l.goldSpawns) / (all.length || 1),
    notesPerLv: sum(all, l => l.notes) / (all.length || 1), piesPerLv: sum(all, l => l.pies) / (all.length || 1),
    lostPerLv: sum(all, l => l.lost) / (all.length || 1),
    perfect: 100 * sum(all, l => l.perfect) / (sum(all, l => l.drops) || 1),
    songBad: sum(games, g => g.songBad)
  };
  r.goldCatch = 100 * r.golds / (r.goldSpawns || 1);
  for (let z = 0; z < 4; z++) {
    const ls = all.filter(l => l.loop === 0 && l.zone === z && l.cleared).map(l => l.t);
    r['t' + z] = q(ls, 0.5); r['t' + z + 'p90'] = q(ls, 0.9);
  }
  return r;
}

function tbl(head, rows) {
  return ['| ' + head.join(' | ') + ' |', '|' + '---|'.repeat(head.length)].concat(rows.map(r => '| ' + r.join(' | ') + ' |')).join('\n');
}

const BCC = L.makeAC({ overrides });
const t0 = Date.now(), res = {};
for (const [d, p] of ROWS) {
  const games = [];
  for (let s = 1; s <= SEEDS; s++) games.push(play(BCC, d, p, s));
  res[d + ' ' + p] = agg(games);
}
const secs = (Date.now() - t0) / 1000;
const rows1 = Object.entries(res).map(([k, r]) => [k, f(r.over, 0), f(r.surv, 0), f(r.score, 0), f(r.levels, 0), f(r.springClear, 0), f(r.springLost, 1),
  ZN.map((z, i) => f(r['t' + i], 0) + ' (' + f(r['t' + i + 'p90'], 0) + ')').join(' / '), f(r.perfect, 0), f(r.lostPerLv, 2)]);
const rows2 = Object.entries(res).map(([k, r]) => [k, f(r.spawnsPerLv, 2), f(r.goldsPerLv, 2), f(r.goldCatch, 0), f(r.notesPerLv, 1), f(r.piesPerLv, 2), r.songBad]);
const md = ['# Bonbon\'s Candy Chime Tower — playtest (' + SEEDS + ' seeds × ' + TIME + ' s cap, 960×540; ' + secs.toFixed(0) + ' s wall)',
  Object.keys(overrides).length ? '\nOverrides: `' + JSON.stringify(overrides) + '`' : '', '',
  '## Pacing', tbl(['diff player', 'game over %', 'survival p50 s', 'score p50', 'seasons cleared p50', 'spring clear %', 'spring hearts lost', 'level time p50 (p90) s spring / summer / autumn / winter', 'Perfect %', 'hearts lost / level'], rows1), '',
  '## Golden note, notes, Encores, melody', tbl(['diff player', 'golden spawns / level', 'golden caught / level', 'golden caught %', 'notes / level', 'Encores / level', 'melody index errors'], rows2), ''].join('\n');
fs.mkdirSync(OUT, { recursive: true });
fs.writeFileSync(path.join(OUT, 'playtest.md'), md);
console.log(md);
