// Drizzle's Deep Orchard — high-speed headless playtest (report-only; does not touch game/).
// Run from projects/daily-game/cloud-orchard-merge:
//   node tests/sim/playtest.js                 baseline CONFIG, all players
//   node tests/sim/playtest.js --patch rec     with the recommended CONFIG patch (monkey-patched in the vm only)
//   node tests/sim/playtest.js --games 200 --cap 600 --only kid
// Output: one table per run (plain text) and, with --json FILE, the raw aggregates.
'use strict';
const fs = require('fs');
const { load } = require('../unit/load.js');

// ---------------- args ----------------
const argv = process.argv.slice(2);
const arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : d; };
const GAMES = +arg('--games', 150), CAP = +arg('--cap', 600), ONLY = arg('--only', ''), PATCH = arg('--patch', 'base');
const JSON_OUT = arg('--json', ''), DIFF = arg('--diff', '');
const TAP_S = 2.5;                       // human seconds per placement (thinking + tapping)

// ---------------- CONFIG patches (applied to DDO.World.CONFIG inside the sandbox) ----------------
const PATCHES = {
  base: () => {},
  rec: (C) => {
    C.GOAL.easy = [5, 10, 10, 10];                 // was [10, 10, 10, 10]: a quick first basket (one tree)
    C.GOAL.normal = [5, 10, 10, 10];               // was [10, 10, 10, 10]
    C.GOAL.hard = [10, 10, 10, 10];                // was [12, 12, 12, 12]: two trees, not two and a half
    C.SPAWN.normal = [[50, 32, 18, 0], [50, 30, 13, 7], [49, 29, 12, 10], [48, 28, 12, 12]];   // was 58/30/12 … 53/27/8/12
    C.SPAWN.hard = [[54, 30, 16, 0], [51, 28, 11, 10], [50, 26, 10, 14], [48, 26, 10, 16]];    // was 58/30/12 … 50/26/8/16
    C.STRAY.normal = [0, 0.75, 1, 1];              // was [0, 0.55, 0.8, 1]: pays back the easier spawn
    C.STARTER_PEBBLES.normal = 2;                  // was 1
  }
};

// --set '{"GOAL.normal":[7,7,7,7],"WILT":2}' applies extra key paths on top of --patch (for sweeps)
const SET = JSON.parse(arg('--set', '{}'));
function mkDDO(patch) {
  const DDO = load(), C = DDO.World.CONFIG;
  (PATCHES[patch] || PATCHES.base)(C);
  for (const k of Object.keys(SET)) { const ks = k.split('.'); let o = C; while (ks.length > 1) o = o[ks.shift()]; o[ks[0]] = SET[k]; }
  return DDO;
}

// ---------------- player models ----------------
// each: (w, DDO, rng) => {c, r}  (only called in phase 'aim' with ≥ 1 empty square)
function empties(w) { const out = []; const cd = w.codes(); for (let i = 0; i < cd.length; i++) if (cd[i] === -1) out.push(i); return out; }
function nbrs(i, COLS, ROWS) {
  const c = i % COLS, r = (i / COLS) | 0, n = [];
  if (c > 0) n.push(i - 1); if (c < COLS - 1) n.push(i + 1); if (r > 0) n.push(i - COLS); if (r < ROWS - 1) n.push(i + COLS);
  return n;
}
const cr = (i, COLS) => ({ c: i % COLS, r: (i / COLS) | 0 });

const PLAYERS = {
  // the game's own bot
  bot: (skill) => ({ init: (w, DDO, seed) => new DDO.Bot(w, { skill, seed }), pick: (w, DDO, rng, st) => st.choose() }),
  // the game's own 5-year-old model (40 % matching / 45 % adjacent / 15 % anywhere)
  kidBot: () => ({ init: (w, DDO, seed) => new DDO.Bot(w, { kid: true, seed }), pick: (w, DDO, rng, st) => st.choose() }),
  // (a) a 4–6-year-old written here: often next to a matching piece, sometimes anywhere, ignores next.
  //     Weaker than kidBot: 55 % matching (if any), 15 % next to any piece, 30 % anywhere; a rainbow is just "a piece".
  kid: () => ({ pick: (w, DDO, rng) => {
    const W = DDO.World, COLS = W.COLS, ROWS = W.ROWS, cd = w.codes(), cur = W.codeOf(w.current), E = empties(w);
    const match = [], adj = [];
    for (const i of E) {
      let m = false, a = false;
      for (const j of nbrs(i, COLS, ROWS)) if (cd[j] !== -1) { a = true; if (cd[j] === cur) m = true; }
      if (m) match.push(i); if (a) adj.push(i);
    }
    const x = rng.next();
    const i = (x < 0.55 && match.length) ? rng.pick(match) : (x < 0.7 && adj.length) ? rng.pick(adj) : rng.pick(E);
    return cr(i, COLS);
  } }),
  // (b) casual adult: greedy one step. Best immediate merge (apples, then merges, then points); else next to the most
  //     equal pieces; else a random empty square touching something. Ignores 'next'.
  casual: () => ({ pick: (w, DDO, rng) => {
    const W = DDO.World, COLS = W.COLS, ROWS = W.ROWS, cd = w.codes(), cur = W.codeOf(w.current), E = empties(w);
    let best = null, bv = -1;
    for (const i of E) {
      const p = cr(i, COLS), s = W.simulate(cd, p.c, p.r, cur, w.combo);
      if (!s.merges) continue;
      const v = s.apples * 1000 + s.merges * 100 + s.points * 0.01 + rng.next() * 0.001;
      if (v > bv) { bv = v; best = p; }
    }
    if (best) return best;
    let eq = [], be = 0;
    for (const i of E) {
      let n = 0; for (const j of nbrs(i, COLS, ROWS)) if (cd[j] === cur) n++;
      if (n > be) { be = n; eq = [i]; } else if (n === be && n > 0) eq.push(i);
    }
    if (eq.length) return cr(rng.pick(eq), COLS);
    return cr(rng.pick(E), COLS);
  } }),
  // (c1) spam: always the first empty square (bottom-left, row by row)
  spam: () => ({ pick: (w, DDO) => cr(empties(w)[0], DDO.World.COLS) }),
  // (d) careless child: fills from the top row down, random column within the topmost row that has room
  top: () => ({ pick: (w, DDO, rng) => {
    const W = DDO.World, COLS = W.COLS, E = empties(w);
    const topR = Math.max(...E.map(i => (i / COLS) | 0));
    return cr(rng.pick(E.filter(i => ((i / COLS) | 0) === topR)), COLS);
  } }),
  // (c2) rainbow hoarder: plays like the perfect bot, but whenever the vine is at its peak (mult ≥ 2) it deliberately
  //      plants DRY_LIMIT non-merging pieces to wilt a flower, hoping the re-grown flower gifts another rainbow.
  hoard: () => ({ init: (w, DDO, seed) => ({ bot: new DDO.Bot(w, { skill: 1, seed }), wilting: 0 }), pick: (w, DDO, rng, st) => {
    const W = DDO.World, COLS = W.COLS, cd = w.codes(), cur = W.codeOf(w.current);
    if (!st.wilting && w.mult >= 2 && w.dry === 0 && w.emptyCount() > 8) st.wilting = W.CONFIG.DRY_LIMIT;
    if (st.wilting) {
      const E = empties(w).filter(i => { const p = cr(i, COLS); return !W.simulate(cd, p.c, p.r, cur, w.combo).merges; });
      st.wilting--;
      if (E.length) return cr(rng.pick(E), COLS);
    }
    return st.bot.choose();
  } }),
  // (c3) no-harvest farmer: merges only seeds and sprouts (never makes a tree), to farm points without progressing
  farm: () => ({ pick: (w, DDO, rng) => {
    const W = DDO.World, COLS = W.COLS, cd = w.codes(), cur = W.codeOf(w.current), E = empties(w);
    let best = null, bv = -1e9;
    for (const i of E) {
      const p = cr(i, COLS), s = W.simulate(cd, p.c, p.r, cur, w.combo);
      const v = (s.apples ? -1000 : 0) + s.merges * 50 + s.points * 0.05 + s.crystals * 30 + rng.next();
      if (v > bv) { bv = v; best = p; }
    }
    return best;
  } })
};

// ---------------- one game ----------------
function play(DDO, diff, model, seed) {
  const W = DDO.World, C = W.CONFIG;
  const w = new W({ seed, difficulty: diff });
  const rng = new DDO.RNG(seed * 7919 + 13);
  const st = model.init ? model.init(w, DDO, seed * 7 + 1) : null;
  const g = {
    zones: [], first: -1, score: 0, level: 0, over: false, rescues: 0, rainbows: 0, gifts: 0, crystals: 0, merges: 0,
    multMerges: [0, 0, 0, 0, 0, 0], placeAtMult2: 0, near3: false, near3Places: 0, strays: [0, 0, 0, 0], straysZone: [],
    bugs: [], placements: 0, animT: 0, maxScoreStep: 0, wilts: 0
  };
  let zoneStart = { p: 0, t: 0, strays: 0 }, evScore = 0, lastScore = 0;
  const bug = (m) => { if (g.bugs.length < 5) g.bugs.push(m); };
  while (w.phase !== 'over' && g.placements < CAP) {
    if (w.phase !== 'aim') { bug('not aim before place: ' + w.phase); break; }
    const E = w.emptyCount();
    if (E === 0) { bug('full board in aim (zone ' + w.zone + ')'); break; }
    if (E <= 3) { g.near3 = true; g.near3Places++; }
    if (w.mult >= 2) g.placeAtMult2++;
    const p = model.pick(w, DDO, rng, st);
    if (!p || !w.place(p.c, p.r)) { bug('place refused ' + JSON.stringify(p)); break; }
    g.placements++;
    const t0 = w.time; let seen = { place: 0, dropStart: 0, land: 0 }, guard = 0;
    while (w.phase !== 'aim' && w.phase !== 'over') {
      w.update(0.1);
      if (++guard > 1200) { bug('stuck in phase ' + w.phase + ' for 120 s'); break; }
      for (const e of w.drainEvents()) {
        if (e.type in seen) seen[e.type]++;
        switch (e.type) {
          case 'merge': g.merges++; g.multMerges[e.mult]++; evScore += e.points; if (g.first < 0) g.first = g.placements; break;
          case 'harvest': evScore += e.points; break;
          case 'crystal': evScore += e.points; g.crystals++; break;
          case 'rainbow': g.rainbows++; break;
          case 'gift': g.gifts++; break;
          case 'wilt': g.wilts++; break;
          case 'rescue': g.rescues++; if (!e.cells.length) bug('rescue with no cells'); break;
          case 'stray': g.strays[w.zone]++; zoneStart.strays++; break;
          case 'levelClear': {
            // the zone's time = placements × TAP_S + world time from its first place to levelUp
            g._clearAt = { p: g.placements, zone: e.zone };
            break;
          }
          case 'levelUp': {
            const zp = g.placements - zoneStart.p, zt = w.time - zoneStart.t;
            g.zones.push({ p: zp, human: zp * TAP_S + zt, anim: zt, strays: zoneStart.strays });
            zoneStart = { p: g.placements, t: w.time, strays: 0 };
            break;
          }
          case 'gameOver': if (w.phase !== 'over') bug('gameOver but phase ' + w.phase); break;
        }
      }
    }
    if (g.bugs.length && /stuck/.test(g.bugs[g.bugs.length - 1])) break;
    if (seen.place !== 1 || seen.dropStart !== 1 || seen.land !== 1) bug('events per planting ' + JSON.stringify(seen));
    g.animT += w.time - t0;
    if (w.score < lastScore) bug('score went down');
    g.maxScoreStep = Math.max(g.maxScoreStep, w.score - lastScore); lastScore = w.score;
    if (w.phase === 'over' && w.emptyCount() !== 0) bug('game over with ' + w.emptyCount() + ' empty');
  }
  if (evScore !== w.score) bug('score ' + w.score + ' != sum of event points ' + evScore);
  if (w.stats.merges !== g.merges) bug('stats.merges mismatch');
  if (st && st.error) bug('bot error ' + st.error);
  if (st && st.bot && st.bot.error) bug('bot error ' + st.bot.error);
  g.score = w.score; g.level = w.level; g.over = w.phase === 'over';
  return g;
}

// ---------------- aggregate ----------------
const q = (a, p) => { if (!a.length) return NaN; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
const mean = a => a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN;
const pct = (n, d) => d ? Math.round(100 * n / d) : NaN;

function run(patch, name, diff, model) {
  const DDO = mkDDO(patch), rs = [];
  for (let s = 1; s <= GAMES; s++) rs.push(play(DDO, diff, model, s));
  const zr = rs.map(r => r.level + 1);
  const zonesP = [0, 1, 2, 3].map(z => mean(rs.filter(r => r.zones.length > z).map(r => r.zones[z].p)));
  const zonesH = [0, 1, 2, 3].map(z => mean(rs.filter(r => r.zones.length > z).map(r => r.zones[z].human)));
  const strayZ = [0, 1, 2, 3].map(z => mean(rs.filter(r => r.zones.length > z).map(r => r.zones[z].strays)));
  const merges = rs.reduce((a, r) => a + r.merges, 0), mm = [0, 1, 2, 3, 4, 5].map(k => rs.reduce((a, r) => a + r.multMerges[k], 0));
  const places = rs.reduce((a, r) => a + r.placements, 0);
  const bugs = {}; rs.forEach(r => r.bugs.forEach(b => { const k = b.replace(/\d+/g, '#'); bugs[k] = (bugs[k] || 0) + 1; }));
  return {
    name, diff, patch, games: GAMES,
    first3: pct(rs.filter(r => r.first > 0 && r.first <= 3).length, GAMES), firstMed: q(rs.map(r => r.first < 0 ? 999 : r.first), 0.5),
    z1: pct(rs.filter(r => r.level >= 1).length, GAMES), z2: pct(rs.filter(r => r.level >= 2).length, GAMES),
    zMed: q(zr, 0.5), zP90: q(zr, 0.9), alive: pct(rs.filter(r => !r.over).length, GAMES),
    scoreMed: q(rs.map(r => r.score), 0.5), scoreP90: q(rs.map(r => r.score), 0.9),
    ptsPerPlace: mean(rs.map(r => r.score / Math.max(1, r.placements))),
    plMed: q(rs.map(r => r.placements), 0.5),
    zonesP, zonesH, strayZ,
    near3: pct(rs.filter(r => r.near3).length, GAMES), near3Share: pct(rs.reduce((a, r) => a + r.near3Places, 0), places),
    rescues: mean(rs.map(r => r.rescues)),
    rainbow100: 100 * rs.reduce((a, r) => a + r.rainbows, 0) / places, gift100: 100 * rs.reduce((a, r) => a + r.gifts, 0) / places,
    crystal100: 100 * rs.reduce((a, r) => a + r.crystals, 0) / places,
    mult2Merges: pct(mm[2] + mm[3] + mm[4] + mm[5], merges), mult3Merges: pct(mm[3] + mm[4] + mm[5], merges),
    mult2Places: pct(rs.reduce((a, r) => a + r.placeAtMult2, 0), places),
    multDist: mm.slice(1).map(x => pct(x, merges)), wilt100: 100 * rs.reduce((a, r) => a + r.wilts, 0) / places,
    animPerPlace: rs.reduce((a, r) => a + r.animT, 0) / places,
    bugs
  };
}

const CONF = [
  ['kidBot', 'easy', PLAYERS.kidBot()], ['kid', 'easy', PLAYERS.kid()], ['kid', 'normal', PLAYERS.kid()],
  ['casual', 'easy', PLAYERS.casual()], ['casual', 'normal', PLAYERS.casual()], ['casual', 'hard', PLAYERS.casual()],
  ['top', 'easy', PLAYERS.top()], ['spam', 'easy', PLAYERS.spam()], ['spam', 'normal', PLAYERS.spam()],
  ['hoard', 'normal', PLAYERS.hoard()], ['farm', 'easy', PLAYERS.farm()]
];
for (const sk of [0.3, 0.6, 0.8, 1.0]) for (const d of ['easy', 'normal', 'hard']) CONF.push(['bot ' + sk.toFixed(1), d, PLAYERS.bot(sk)]);

const f0 = x => isNaN(x) ? '-' : Math.round(x).toString(), f1 = x => isNaN(x) ? '-' : x.toFixed(1);
const out = [];
const T0 = Date.now();
console.log(`patch=${PATCH} set=${JSON.stringify(SET)} games=${GAMES} cap=${CAP} placements, human = ${TAP_S} s/placement + animation`);
console.log('player    diff   fm≤3 fmMed  z1%  z2% zMed zP90 alive scoreMed  p90     pts/pl  pl/zone z1-z4        s/zone z1-z4         stray/zone z2-z4  ≤3free(g%/pl%) Mo/g  rb/100 gift/100 cry/100  merges×2+ ×3+ pl@×2+ wilt/100 anim/pl');
for (const [name, diff, model] of CONF) {
  if (ONLY && !name.startsWith(ONLY)) continue;
  if (DIFF && diff !== DIFF) continue;
  const r = run(PATCH, name, diff, model); out.push(r);
  console.log([name.padEnd(9), diff.padEnd(6), (r.first3 + '%').padStart(4), String(r.firstMed).padStart(5), (r.z1 + '%').padStart(4), (r.z2 + '%').padStart(4),
    String(r.zMed).padStart(4), String(r.zP90).padStart(4), (r.alive + '%').padStart(5), String(r.scoreMed).padStart(8), String(r.scoreP90).padStart(7),
    f1(r.ptsPerPlace).padStart(7), ' ' + r.zonesP.map(f0).join('/').padEnd(14), r.zonesH.map(f0).join('/').padEnd(20), r.strayZ.slice(1).map(f1).join('/').padEnd(17),
    (r.near3 + '%/' + r.near3Share + '%').padEnd(15), f1(r.rescues).padStart(4), f1(r.rainbow100).padStart(7), f1(r.gift100).padStart(8), f1(r.crystal100).padStart(8),
    (r.mult2Merges + '%').padStart(9), (r.mult3Merges + '%').padStart(4), (r.mult2Places + '%').padStart(6), f1(r.wilt100).padStart(8), r.animPerPlace.toFixed(2).padStart(7),
    Object.keys(r.bugs).length ? ' BUGS ' + JSON.stringify(r.bugs) : ''].join(' '));
}
console.log('(' + ((Date.now() - T0) / 1000).toFixed(1) + ' s)');
if (JSON_OUT) fs.writeFileSync(JSON_OUT, JSON.stringify(out, null, 1));
