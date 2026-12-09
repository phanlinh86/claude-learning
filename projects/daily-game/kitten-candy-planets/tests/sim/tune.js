// Fizz's Candy Planets — quick A/B of tuning variants (report-only).
//   node tests/sim/tune.js [variantName ...] [--n=K]
'use strict';
const L = require('./lib.js');
const { DATA, combine, PATCH } = require('./patch.js');
const { variant, play, MODELS, Human, BotPlayer, q, mean, f, table } = L;

const VARIANTS = {
  current: {},
  vexp0: combine([DATA.vexp0]),
  vexp35: combine([DATA.vexp35]),
  gentler: combine([DATA.gentler]),
  stronger: combine([DATA.stronger]),
  patch: PATCH
};
const args = process.argv.slice(2);
const N = +((args.find(a => a.startsWith('--n=')) || '').slice(4)) || 1;
let names = args.filter(a => !a.startsWith('--')); if (!names.length) names = Object.keys(VARIANTS);

const PL = [
  ['kid easy', 'easy', (F, w, s) => new Human(F, w, MODELS.kid, s)],
  ['adult normal', 'normal', (F, w, s) => new Human(F, w, MODELS.adult, s)],
  ['blind normal', 'normal', (F, w, s) => new Human(F, w, MODELS.blind, s)],
  ['bot .85 normal', 'normal', (F, w, s) => new BotPlayer(F, w, 0.85, s)]
];
const rows = [];
for (const nm of names) {
  const KCP = variant(VARIANTS[nm]);
  for (const [pn, d, mk] of PL) {
    const lv = [], z = [[0, 0], [0, 0], [0, 0], [0, 0]], ft = [[], [], [], []];
    let land = 0, sh = 0, score = 0, T = 0;
    for (let s = 1; s <= 8 * N; s++) {
      const r = play(KCP, { seed: 500 + s, diff: d, maxT: 480, immortal: true, mk });
      const a = r.shots.filter(x => x.type !== 'flop'); sh += a.length; land += a.filter(x => x.type === 'land').length;
      for (const x of a) { z[x.zone][1]++; z[x.zone][0] += x.type === 'land'; ft[x.zone].push(x.flightT); }
      score += r.score; T += r.t; lv.push(...r.levels.map(x => x.t));
    }
    rows.push([nm, pn, f(100 * land / sh) + ' %', z.map(a => f(100 * a[0] / Math.max(1, a[1]))).join(' / '), ft.map(a => f(q(a, 0.5), 2)).join(' / '),
      f(q(lv, 0.5)) + ' (' + f(q(lv, 0.1)) + '–' + f(q(lv, 0.9)) + ')', f(60 * score / T)]);
  }
}
process.stdout.write(table(['variant', 'player', 'land', 'land spr/gum/coc/neb %', 'flight s spr/gum/coc/neb', 's/planet med (p10–p90)', 'pts/min'], rows));
