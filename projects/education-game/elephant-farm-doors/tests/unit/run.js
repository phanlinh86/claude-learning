#!/usr/bin/env node
// Toto's Barn Doors — headless unit tests for rng / content (farm friends) / world (doors open, swing shut + wobble, clap, pop-up) / weather (farm weathers) / bot.
// Run from projects/education-game/elephant-farm-doors:   node tests/unit/run.js   (or: node tests/unit/run.js swing)
// (tests/unit/i18n_voice.test.js is the voice engineer's suite and runs on its own.)
'use strict';
const assert = require('assert');
const { load } = require('./load');

const FD = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const J = v => JSON.parse(JSON.stringify(v));
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);
assert.notDeepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.notDeepStrictEqual);
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const AGES = [3, 4, 5, 6, 7];
const LANGS = ['en', 'vi'];
const TOPICS = FD.Content.TOPICS;
const CFG = FD.CONFIG;

// 12 logical viewports (short side 720; insets already in logical px)
const VIEWPORTS = [
  { W: 1556, H: 720, ins: null, name: 'iPhone landscape' },
  { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: 'iPhone landscape notch' },
  { W: 720, H: 1556, ins: null, name: 'iPhone portrait' },
  { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone portrait notch' },
  { W: 960, H: 720, ins: null, name: 'iPad landscape 4:3' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad landscape insets' },
  { W: 720, H: 960, ins: null, name: 'iPad portrait' },
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad portrait insets' },
  { W: 1280, H: 720, ins: null, name: '16:9' },
  { W: 1600, H: 720, ins: null, name: '1600×720 (long cap)' },
  { W: 720, H: 1600, ins: { top: 44, right: 0, bottom: 34, left: 0 }, name: '720×1600 tall insets' },
  { W: 1080, H: 720, ins: { top: 24, right: 44, bottom: 20, left: 44 }, name: 'iPad Pro landscape insets' }
];

// ---------- helpers ----------
function mkWorld(o) {
  o = o || {};
  // surprises are off unless asked for (o.surprise), so the flow tests see a plain round
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [] }, o.config || {});
  const w = new FD.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
  const v = o.vp || VIEWPORTS[8];
  w.setViewport(v.W, v.H, v.ins);
  return w;
}
/** Starts round `ri` of `topic` directly (skips the intro). */
function roundOf(w, topic, ri) {
  w.levels = [topic, topic, topic, topic];
  w.startLevel(0);
  w.round = ri || 0;
  w._beginRound();
  return w;
}
function run(w, s, each) { const n = Math.round(s / H); for (let i = 0; i < n; i++) { if (each) each(i); w.update(H); } }
/** Steps until phase `ph` — at most `max` sub-steps (default 6000 = 50 s), then fails loudly instead of hanging. */
function untilPhase(w, ph, max) {
  const cap = max || 6000; let n = 0;
  while (w.phase !== ph && n < cap) { w.update(H); n++; }
  assert.strictEqual(w.phase, ph, 'untilPhase: no phase "' + ph + '" after ' + n + ' sub-steps (stuck in ' + w.state + ' / ' + w.phase + ')');
}
function tap(w, c) { const id = w.pointerDown(c.x, c.y); w.pointerUp(c.x, c.y); return id; }
function pairOf(w, key) { return w.cards.filter(c => c.key === key); }
function downCards(w) { return w.cards.filter(c => c.state === 'down'); }
function twoDifferent(w) { const d = downCards(w); const a = d[0]; const b = d.find(c => c.key !== a.key); return [a, b]; }
function waitOpen(w, c) { let n = 0; while (c.open < 0.95 && n++ < 400) w.update(H); }
function solveRound(w) {
  let g = 0;
  while (w.state === 'round' && g++ < 20000) {
    if (w.phase === 'play' && w.open.length === 1) { const o = w.cardById(w.open[0]); const p = pairOf(w, o.key).find(c => c !== o); if (p.state === 'down') tap(w, p); }
    else if (w.phase === 'play' && !w.open.length) { const d = downCards(w); if (d.length) { const p = pairOf(w, d[0].key); tap(w, p[0]); tap(w, p[1]); } }
    w.update(H * 4);
  }
}
const ev = (w) => w.drainEvents();
function rectsOverlap(a, b) { return a.x < b.x + b.w - 1e-6 && b.x < a.x + a.w - 1e-6 && a.y < b.y + b.h - 1e-6 && b.y < a.y + a.h - 1e-6; }
function insideR(a, b) { return a.x >= b.x - 1e-6 && a.y >= b.y - 1e-6 && a.x + a.w <= b.x + b.w + 1e-6 && a.y + a.h <= b.y + b.h + 1e-6; }
function grow(R, m) { return { x: R.x - m, y: R.y - m, w: R.w + 2 * m, h: R.h + 2 * m }; }
function playSession(seed, age, skill, opts) {
  opts = opts || {};
  const w = new FD.World({ seed, age, lang: opts.lang || 'en', config: opts.config });
  const v = opts.vp || VIEWPORTS[8];
  w.setViewport(v.W, v.H, v.ins);
  const bot = new FD.Bot(w, { skill, seed: seed * 3 + 1 });
  w.newSession();
  const dt = opts.dt || 1 / 30, evs = [];
  let t = 0;
  while (w.state !== 'sessionDone' && t < 3000) {
    bot.step(dt); w.update(dt);
    const e = w.drainEvents();
    if (opts.keep) for (const x of e) evs.push(x);
    if (opts.each) opts.each(w, e, t);
    t += dt;
  }
  return { w, bot, t, events: evs };
}
function chapter(topic, age, lang, seed) {
  const rng = new FD.RNG(seed), hist = [], out = [];
  for (let ri = 0; ri < 4; ri++) { const r = FD.Content.makeRound(topic, { age, lang, rng, roundIndex: ri, history: hist }); hist.push(r.sum); out.push(r); }
  return out;
}
const smooth = u => { u = Math.max(0, Math.min(1, u)); return u * u * (3 - 2 * u); };
/** Bao checks: no leaf within 16 px of baoRect (outside the scroll), her hop / flip stays off the leaves, the head box on
 * screen, the hand never in a leaf; while she swings on the vine: on screen, under the HUD, above the floor. */
function baoOk(w, tag) {
  const L = w.layout, g = w.bao, hb = FD.World.baoHead(w);
  assert.ok(Number.isFinite(hb.x + hb.y + g.lean + g.armA + g.armLen + g.hop + g.squash + g.flipRot + g.dx), tag + ' Bao NaN');
  assert.ok(insideR(hb, L.safe), tag + ' head on screen ' + JSON.stringify(hb));
  if (L.grid && !(w.state === 'round' && w.phase === 'scroll')) {
    const R = L.baoRect, up = { x: R.x, y: R.y - g.hop, w: R.w, h: R.h };
    for (const c of w.cards) {
      assert.ok(!rectsOverlap(w.cardRect(c), grow(R, 16)), tag + ' leaf within 16 px of Bao');
      assert.ok(!rectsOverlap(FD.World.leafBounds(c), up), tag + ' swung leaf / hop on Bao');
      const hx = g.shX + Math.cos(g.armA) * g.armLen, hy = g.shY + Math.sin(g.armA) * g.armLen;
      assert.ok(!(Math.abs(hx - c.x) < c.w / 2 && Math.abs(hy - c.y) < c.h / 2), tag + ' hand in a leaf');
    }
  }
  if (g.hang && g.vine) {
    const V = g.vine, Hh = L.bao.h;
    assert.ok(V.hy >= L.ins.top + CFG.hudH - 1e-6 && V.hy + CFG.hangBottomK * Hh <= L.groundY + 24 + 1e-6, tag + ' swing y ' + V.hy);
    assert.ok(V.hx - 0.36 * Hh >= L.ins.left - 1e-6 && V.hx + 0.36 * Hh <= L.W - L.ins.right + 1e-6, tag + ' swing x ' + V.hx);
  }
}
/** Finds every pair and runs until the cheer phase starts. */
function solveUntilCheer(w) {
  const keys = [...new Set(w.cards.map(c => c.key))];
  for (const k of keys) { const p = pairOf(w, k); tap(w, p[0]); tap(w, p[1]); run(w, 0.7); }
  let n = 0; while (w.phase !== 'cheer' && n++ < 2000) w.update(H);
  assert.strictEqual(w.phase, 'cheer');
}

// ======================================================= RNG
test('rng: deterministic, ranges, shuffle is a permutation', () => {
  const a = new FD.RNG(42), b = new FD.RNG(42), c = new FD.RNG(43);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 500; i++) { sa.push(a.next()); sb.push(b.next()); sc.push(c.next()); }
  assert.deepStrictEqual(sa, sb); assert.notDeepStrictEqual(sa, sc);
  assert.ok(sa.every(v => v >= 0 && v < 1));
  const r = new FD.RNG('x');
  for (let i = 0; i < 1000; i++) { const k = r.int(2, 5); assert.ok(k >= 2 && k <= 5 && k === Math.floor(k)); const f = r.float(-1, 1); assert.ok(f >= -1 && f < 1); }
  const arr = [1, 2, 3, 4, 5, 6, 7, 8]; const sh = r.shuffle(arr.slice());
  assert.deepStrictEqual(sh.slice().sort(), arr);
  assert.strictEqual(new Set(r.sample(arr, 5)).size, 5);
});

// ======================================================= content
test('content: palette, farm friends + their homes (DESIGN §5; FD.ARCTIC* / FD.JUNGLE* / FD.SEA* aliases), land animals / homes for the letter topics, colour things, age topics / pools, pairs and peek tables', () => {
  assert.strictEqual(FD.PALETTE.red.fill, '#E84A4A'); assert.strictEqual(FD.PALETTE.pink.dark, '#C9558A');
  assert.strictEqual(FD.PALETTE.yellow.fill, '#FFD23F'); assert.strictEqual(FD.PALETTE.purple.dark, '#6840A8');
  assert.deepStrictEqual(FD.FARM, ['cow', 'pig', 'hen', 'duck', 'dog', 'rabbit']);
  assert.deepStrictEqual(FD.FARM_HOMES, { cow: 'barn', pig: 'mud', hen: 'coop', duck: 'pond', dog: 'kennel', rabbit: 'hutch' });
  assert.deepStrictEqual(FD.FARM_HOME_LIST, ['barn', 'mud', 'coop', 'pond', 'kennel', 'hutch']);
  for (const [al, k] of [['ARCTIC', 'FARM'], ['ARCTIC_HOMES', 'FARM_HOMES'], ['ARCTIC_HOME_LIST', 'FARM_HOME_LIST'], ['JUNGLE', 'FARM'], ['JUNGLE_HOMES', 'FARM_HOMES'], ['JUNGLE_HOME_LIST', 'FARM_HOME_LIST'], ['SEA', 'FARM'], ['SEA_HOMES', 'FARM_HOMES'], ['SEA_HOME_LIST', 'FARM_HOME_LIST']])
    assert.strictEqual(FD[al], FD[k], 'alias ' + al);
  assert.strictEqual(FD.Content.FARM, FD.FARM); assert.strictEqual(FD.Content.FARM_HOMES, FD.FARM_HOMES); assert.strictEqual(FD.Content.farmTablesOk(), true);
  assert.strictEqual(new Set(Object.values(FD.FARM_HOMES)).size, 6, 'one home per farm friend'); assert.strictEqual(FD.Content.seaTablesOk(), true); assert.strictEqual(FD.Content.jungleTablesOk(), true); assert.strictEqual(FD.Content.arcticTablesOk(), true);
  assert.strictEqual(FD.Content.ARCTIC, FD.ARCTIC); assert.strictEqual(FD.Content.ARCTIC_HOMES, FD.ARCTIC_HOMES); assert.strictEqual(FD.Content.JUNGLE, FD.JUNGLE); assert.strictEqual(FD.Content.SEA, FD.SEA); assert.strictEqual(FD.Content.SEA_HOMES, FD.SEA_HOMES);
  assert.deepStrictEqual(FD.ANIMALS, ['dog', 'cat', 'bird', 'fish', 'bee', 'rabbit', 'duck', 'hen', 'spider'], 'land animals stay for the letter topics');
  assert.deepStrictEqual(FD.HOMES, { dog: 'kennel', cat: 'basket', bird: 'nest', fish: 'bowl', bee: 'hive', rabbit: 'hutch', duck: 'pond', hen: 'coop', spider: 'web' });
  assert.deepStrictEqual(FD.HOME_LIST, ['kennel', 'basket', 'nest', 'bowl', 'hive', 'hutch', 'pond', 'coop', 'web']);
  assert.strictEqual(new Set(Object.values(FD.HOMES)).size, 9, 'one home per animal');
  assert.strictEqual(FD.FOODS, undefined, 'no food left'); assert.strictEqual(FD.Content.FOODS, undefined); assert.strictEqual(FD.Content.HOMES, FD.HOMES);
  assert.deepStrictEqual(FD.THINGS, ['tractor', 'bucket', 'boot', 'ball', 'kite', 'can']);
  // DESIGN header ban list: no banned word may be a user-visible content name (animals, homes, things, words)
  const BANNED = ['yuki', 'kitten', 'globe', 'snow', 'frost', 'ice', 'icy', 'icicle', 'iceberg', 'igloo', 'arctic', 'polar', 'penguin', 'whale', 'seal',
    'hare', 'puffin', 'goose', 'scarf', 'beanie', 'mitten', 'sled', 'bin', 'turtle', 'jungle', 'bud', 'bloom', 'petal', 'pollen', 'hornbill', 'liana',
    'monkey', 'parrot', 'tiger', 'gecko', 'hummingbird', 'fern', 'hedgehog', 'clam', 'reef', 'coral', 'manta', 'pearl', 'card', 'candy', 'dino',
    'valley', 'spring', 'summer', 'autumn', 'winter', 'season'];
  const visible = [].concat(FD.FARM, FD.FARM_HOME_LIST, FD.THINGS, FD.ANIMALS, FD.WORDS.en.map(w => w.word), FD.WORDS.vi.map(w => w.word));
  visible.forEach(v => assert.ok(!BANNED.includes(String(v).toLowerCase()), 'banned word in content: ' + v));
  assert.deepStrictEqual(FD.AGE_TOPICS, { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'homes'], 5: ['shapes', 'count', 'letters', 'homes'],
    6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] });
  assert.ok(TOPICS.includes('homes') && !TOPICS.includes('food'));
  assert.deepStrictEqual(FD.Content.PAIRS, { 3: [2, 2, 3, 3], 4: [2, 3, 4, 4], 5: [3, 4, 5, 5], 6: [3, 4, 5, 6], 7: [3, 4, 5, 6] });
  assert.deepStrictEqual(FD.Content.PEEK, { 3: 3.5, 4: 2.5, 5: 2.0, 6: 1.5, 7: 1.5 });
  assert.deepStrictEqual(FD.Content.topicsFor(2), FD.AGE_TOPICS[3]); assert.deepStrictEqual(FD.Content.topicsFor(9), FD.AGE_TOPICS[7]);
  for (const a of AGES) { assert.ok(FD.AGE_POOLS[a].length >= 5, 'pool ' + a); FD.AGE_TOPICS[a].forEach(t => assert.ok(FD.AGE_POOLS[a].includes(t))); }
  assert.deepStrictEqual(FD.AGE_POOLS[4], ['colors', 'shapes', 'count', 'homes', 'animals', 'size']);
  assert.deepStrictEqual(FD.AGE_POOLS[5], ['shapes', 'count', 'letters', 'homes', 'animals', 'colors']);
  assert.deepStrictEqual(FD.AGE_POOLS[6], ['lower', 'initial', 'add', 'count', 'shapes'], 'age 6: no letters (= the age-5 twin of initial)');
  assert.deepStrictEqual(FD.Content.SAFE_SETS3.map(x => x.join()).sort(), ['blue,yellow,green', 'red,blue,yellow', 'red,yellow,purple', 'yellow,green,purple'].sort());
  assert.strictEqual(CFG.thirdTapAfter, 1.45, 'playtest 2027-01-01 (was 1.25)');
  for (const a of AGES) if (FD.AGE_POOLS[a].includes('homes')) assert.strictEqual(CFG.pairsByAge[a][0], 2, 'homes warm-up 2 pairs in the game');
  for (const l of LANGS) for (const w of FD.WORDS[l]) { assert.ok(FD.ANIMALS.includes(w.animal)); assert.strictEqual(w.sprite, 'animal_' + w.animal);
    assert.strictEqual(w.word[0].toUpperCase().normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC'), w.initial, w.word); }
  assert.deepStrictEqual(FD.WORDS.en.map(w => w.word + w.initial), ['dogD', 'catC', 'birdB', 'fishF', 'beeB', 'rabbitR', 'duckD', 'henH', 'spiderS']);
  assert.deepStrictEqual(FD.WORDS.vi.map(w => w.word + w.initial), ['mèoM', 'cáC', 'ongO', 'vịtV', 'gàG']);
  assert.ok(!FD.WORDS.vi.some(w => /^(th|nh|ch)/.test(w.word)), 'vi skips digraph words');
});

test('content: every topic × age 3–7 × en/vi × 200 seeds → valid, solvable chapters within the rules', () => {
  const COLORS = FD.Content.COLORS;
  let rounds = 0, repeats = 0;
  for (const topic of TOPICS) for (const age of AGES) for (const lang of LANGS) for (let s = 0; s < 200; s++) {
    const ch = chapter(topic, age, lang, s * 7919 + age * 13 + (lang === 'vi' ? 5 : 0));
    let prevSet = null;
    ch.forEach((r, ri) => {
      rounds++;
      const tag = `${topic}/${age}/${lang}/${s}/${ri}`;
      assert.strictEqual(FD.Content.validate(r), null, tag);
      assert.strictEqual(r.cards.length, 2 * r.pairs, tag);
      assert.ok(r.cards.length <= 12, tag);
      const want = Math.max(2, Math.min(FD.Content.PAIRS[age][ri], FD.Content.maxPairs(topic, age, lang)));
      assert.strictEqual(r.pairs, want, tag + ' pairs');
      assert.strictEqual(r.peek, FD.Content.PEEK[age], tag + ' peek');
      assert.strictEqual(r.promptKey, 'p.' + topic); assert.strictEqual(r.params.n, r.pairs);
      const keys = {}; r.cards.forEach(c => { keys[c.key] = (keys[c.key] || 0) + 1; });
      assert.ok(Object.values(keys).every(v => v === 2), tag + ' every key on exactly 2 leaves');
      assert.strictEqual(new Set(r.cards.map(c => c.id)).size, r.cards.length);
      assert.notStrictEqual(r.sum.set, prevSet, tag + ' identical consecutive rounds'); prevSet = r.sum.set;
      if (ch.slice(0, ri).some(q => q.sum.set === r.sum.set)) repeats++;
      const info = r.pairInfo, ks = Object.keys(info);
      const pairs = ks.map(k => r.cards.filter(c => c.key === k));
      switch (topic) {
        case 'colors': {
          const cs = ks.map(k => info[k].nameValue);
          if (age <= 5) { assert.ok(!FD.Content.clash(cs), tag + ' colour clash ' + cs); assert.ok(cs.every(c => COLORS.includes(c)), 'no pink up to 5'); }
          if (age <= 3) assert.ok(!(cs.includes('red') && cs.includes('orange')), tag + ' age 3: never red + orange');
          r.cards.forEach(c => { assert.ok(FD.THINGS.includes(c.face.obj), tag + ' thing'); assert.strictEqual(c.obj, c.face.obj); });
          if (age <= 4) { pairs.forEach(p => assert.strictEqual(p[0].face.obj, p[1].face.obj, tag + ' same thing ≤ 4'));
            assert.strictEqual(new Set(r.cards.map(c => c.face.obj)).size, 1, tag + ' one thing per round: the colour is the only cue');
            ks.forEach(k => assert.ok(info[k].obj)); }
          else pairs.forEach(p => assert.notStrictEqual(p[0].face.obj, p[1].face.obj, tag + ' different things at 5+'));
          break;
        }
        case 'shapes':
          if (age <= 4) {
            pairs.forEach(p => assert.strictEqual(p[0].face.color, p[1].face.color, tag + ' pair shares colour'));
            assert.strictEqual(new Set(pairs.map(p => p[0].face.color)).size, pairs.length, tag + ' each shape its own colour');
            assert.ok(!r.cards.some(c => c.face.shape === 'rect'));
          } else pairs.forEach(p => assert.notStrictEqual(p[0].face.color, p[1].face.color, tag + ' age 5: real shape matching'));
          break;
        case 'size': pairs.forEach(p => { assert.deepStrictEqual(p.map(c => c.face.scale).sort(), [0.72, 1]); assert.ok(FD.FARM.includes(p[0].face.value), tag + ' farm friend'); }); break;
        case 'animals': pairs.forEach(p => { assert.ok(FD.FARM.includes(p[0].face.value), tag + ' farm friend'); assert.strictEqual(p[0].face.sprite, 'animal_' + p[0].face.value); }); break;
        case 'homes': pairs.forEach(p => {
          const A = p.find(c => c.face.kind === 'animal'), F = p.find(c => c.face.kind === 'home');
          assert.ok(A && F, tag); assert.ok(FD.FARM.includes(A.face.value), tag + ' farm friend'); assert.strictEqual(FD.FARM_HOMES[A.face.value], F.face.value); assert.strictEqual(F.face.sprite, 'home_' + F.face.value);
          assert.strictEqual(A.face.sprite, 'animal_' + A.face.value); assert.strictEqual(F.face.animal, A.face.value);
          assert.strictEqual(F.nameKind, 'home'); assert.strictEqual(A.nameKind, 'animal'); assert.strictEqual(F.nameValue, F.face.value);
          assert.strictEqual(info[A.key].animal, A.face.value); assert.strictEqual(info[A.key].home, F.face.value); assert.strictEqual(A.key, 'h:' + A.face.value);
          assert.strictEqual(info[A.key].nameKind, 'animal'); assert.strictEqual(info[A.key].nameValue, A.face.value);
        }); break;
        case 'count': case 'oddeven': {
          const hi = topic === 'oddeven' ? 12 : FD.Content.COUNT_RANGE[age][1];
          pairs.forEach(p => { const n = p[0].face.n; assert.ok(n >= 1 && n <= hi, tag + ' n ' + n); assert.deepStrictEqual(p.map(c => c.face.kind).sort(), ['dots', 'number']); });
          if (topic === 'count' && ri === 0 && age <= 4) assert.ok(pairs.every(p => p[0].face.n <= 3), 'warm-up 1–3');
          if (topic === 'oddeven') {
            const par = pairs.map(p => p[0].face.parity);
            assert.ok(par.includes('odd') && par.includes('even'), tag + ' both parities');
            r.cards.forEach(c => assert.strictEqual(c.face.parity, c.face.n % 2 ? 'odd' : 'even'));
          }
          break;
        }
        case 'lower': r.cards.forEach(c => assert.ok(!/[IilL]/.test(c.face.text), tag + ' no I/l')); break;
        case 'letters': pairs.forEach(p => { const Lt = p.find(c => c.face.kind === 'letter'), A = p.find(c => c.face.kind === 'animal');   // REQUIREMENT age 5: capital ↔ picture
          assert.ok(Lt && A, tag + ' letter ↔ picture'); assert.strictEqual(Lt.face.text, Lt.face.text.toUpperCase()); assert.strictEqual(FD.WORDS[lang].find(w => w.word === A.word).initial, Lt.face.text);
          assert.strictEqual(info[Lt.key].word, A.word); assert.strictEqual(info[Lt.key].animal, A.face.value); assert.strictEqual(info[Lt.key].nameKind, 'letter'); }); break;
        case 'initial': pairs.forEach(p => { const L = p.find(c => c.face.kind === 'letter'), A = p.find(c => c.face.kind === 'animal');
          assert.ok(L && A); assert.strictEqual(FD.WORDS[lang].find(w => w.word === A.word).initial, L.face.text); }); break;
        case 'add': case 'sub': pairs.forEach(p => { const T = p.find(c => c.face.kind === 'text'), N = p.find(c => c.face.kind === 'number');
          const m = /^(\d+) ([+−]) (\d+)$/.exec(T.face.text); const v = m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3];
          assert.strictEqual(v, N.face.n); assert.ok(topic === 'add' ? v <= (age >= 7 ? 20 : 10) : (v >= 0 && +m[1] <= 10)); }); break;
      }
    });
  }
  assert.ok(rounds >= 96000, rounds);
  console.log('      rounds repeating an earlier set of their chapter: ' + repeats + ' / ' + rounds);
  assert.ok(repeats < 0.002 * rounds, 'a chapter does not repeat a card set (fallback only when the pool is tiny) ' + repeats);
});

test('content: topic rotation — 4 of the ≥ 5 pool topics, chapter 1 = easiest not first last time, 2–4 easiest first, prefer topics left out last time', () => {
  const D = FD.Content.DIFFICULTY, di = t => D.indexOf(t);
  for (const age of AGES) {
    let last = null; const seen = new Set(), firsts = new Set();
    for (let s = 0; s < 200; s++) {
      const L = FD.Content.topicsFor(age, new FD.RNG(s * 13 + age), last);
      assert.strictEqual(L.length, 4); assert.strictEqual(new Set(L).size, 4);
      L.forEach(t => { assert.ok(FD.AGE_POOLS[age].includes(t)); seen.add(t); });
      const pool = FD.AGE_POOLS[age].slice().sort((a, b) => di(a) - di(b));
      const want1 = pool.find(t => !last || t !== last[0]); assert.strictEqual(L[0], want1, 'chapter 1');
      for (let i = 2; i < 4; i++) assert.ok(di(L[i]) > di(L[i - 1]), 'easiest first');
      if (last && FD.AGE_POOLS[age].length === 5) { const leftOut = FD.AGE_POOLS[age].filter(t => !last.includes(t) && t !== L[0]); leftOut.forEach(t => assert.ok(L.includes(t), 'left-out topic comes back')); }
      if (last) assert.notDeepStrictEqual(L, last);
      firsts.add(L[0]); last = L;
    }
    assert.strictEqual(seen.size, FD.AGE_POOLS[age].length, 'every pool topic is played'); assert.ok(firsts.size >= 2);
  }
  // the session before last is never repeated either (QA: ages 3 / 6 alternated A, B, A, B)
  for (const age of AGES) { let l = null, l2 = null; const r = new FD.RNG(age * 101);
    for (let i = 0; i < 300; i++) { const L = FD.Content.topicsFor(age, r, l, l2); if (l) assert.notDeepStrictEqual(L, l); if (l2) assert.notDeepStrictEqual(L, l2, 'age ' + age + ' repeats 2 sessions ago'); l2 = l; l = L; } }
  const ww = mkWorld({ age: 3 }); const seenL = []; for (let i = 0; i < 6; i++) { ww.newSession(); seenL.push(ww.levels.join()); }
  for (let i = 2; i < 6; i++) assert.notStrictEqual(seenL[i], seenL[i - 2], 'Play again in one world rotates');
  const wl = mkWorld({ age: 3 }); wl.newSession({ lastTopics: seenL[1].split(','), lastTopics2: seenL[0].split(',') }); assert.notStrictEqual(wl.levels.join(), seenL[0]);
  const w = mkWorld({ age: 4 }); w.newSession({ lastTopics: ['colors', 'shapes', 'count', 'homes'] });
  assert.strictEqual(w.levels[0], 'animals'); assert.ok(w.levels.includes('size'));
  const w2 = mkWorld({ age: 4 }); w2.lastTopics = w.levels.slice(); w2.newSession(); assert.notStrictEqual(w2.levels[0], w.levels[0]);
});

test('content: bounded pools — colours ≤ 3 pairs up to age 5, initial en 6 (≤ 12 clams) / vi 4 (one word always left out), farm friends / homes 6', () => {
  assert.strictEqual(FD.Content.maxPairs('colors', 4, 'en'), 3);
  assert.strictEqual(FD.Content.maxPairs('colors', 5, 'en'), 3);
  assert.strictEqual(FD.Content.maxPairs('colors', 6, 'en'), 7);
  assert.strictEqual(FD.Content.maxPairs('initial', 7, 'vi'), 4);
  assert.strictEqual(FD.Content.maxPairs('initial', 7, 'en'), 7);
  assert.strictEqual(FD.Content.pairsFor('initial', 7, 'en', 3), 6);
  assert.strictEqual(FD.Content.maxPairs('homes', 5, 'en'), 6); assert.strictEqual(FD.Content.maxPairs('animals', 7, 'en'), 6); assert.strictEqual(FD.Content.maxPairs('size', 3, 'vi'), 6);
  assert.strictEqual(FD.Content.pairsFor('homes', 5, 'vi', 3), 5);
  assert.strictEqual(FD.Content.SAFE_SETS.length, 6);
});

test('content: validate() rejects broken rounds (self-check works)', () => {
  const r = FD.Content.makeRound('count', { age: 4, rng: new FD.RNG(3), roundIndex: 2 });
  assert.strictEqual(FD.Content.validate(r), null);
  const bad1 = J(r); bad1.cards[0].key = bad1.cards[1].key === bad1.cards[0].key ? bad1.cards[2].key : bad1.cards[1].key; assert.ok(FD.Content.validate(bad1));
  const bad2 = J(r); const d = bad2.cards.find(c => c.face.kind === 'dots'); d.face.n = d.face.n === 5 ? 4 : d.face.n + 1; assert.ok(FD.Content.validate(bad2), 'dots ≠ numeral');
  const bad3 = J(r); bad3.cards.pop(); assert.ok(FD.Content.validate(bad3));
  const bad4 = J(FD.Content.makeRound('colors', { age: 3, rng: new FD.RNG(1), roundIndex: 3 }));
  bad4.cards[0].face.color = 'teal'; assert.ok(FD.Content.validate(bad4));
  const bad5 = J(FD.Content.makeRound('lower', { age: 6, rng: new FD.RNG(1), roundIndex: 1 }));
  const lo = bad5.cards.find(c => c.face.text === c.face.text.toLowerCase()); lo.face.text = lo.face.text.toUpperCase(); assert.ok(FD.Content.validate(bad5), 'lower pair = 2 capitals');
  const hm = FD.Content.makeRound('homes', { age: 4, rng: new FD.RNG(2), roundIndex: 2 }); assert.strictEqual(FD.Content.validate(hm), null);
  const bad6 = J(hm); const h6 = bad6.cards.find(c => c.face.kind === 'home'); const other = FD.HOME_LIST.find(x => x !== h6.face.value);
  h6.face.value = other; h6.face.sprite = 'home_' + other; assert.ok(FD.Content.validate(bad6), 'wrong home');
  const bad6b = J(hm); bad6b.cards.find(c => c.face.kind === 'home').face.animal = 'nobody'; assert.ok(FD.Content.validate(bad6b), 'home belongs to its animal');
  const bad6c = J(hm); bad6c.cards.find(c => c.face.kind === 'home').face.sprite = 'food_honey'; assert.ok(FD.Content.validate(bad6c), 'home sprite');
  const bad6d = J(hm); const a6 = bad6d.cards.find(c => c.face.kind === 'animal'); const h6d = bad6d.cards.find(c => c.key === a6.key && c.face.kind === 'home');
  a6.face.value = 'cat'; a6.face.sprite = 'animal_cat'; h6d.face.value = 'basket'; h6d.face.sprite = 'home_basket'; h6d.face.animal = 'cat'; assert.ok(FD.Content.validate(bad6d), 'land animal + land home in a farm homes round');
  const an = J(FD.Content.makeRound('animals', { age: 3, rng: new FD.RNG(2), roundIndex: 1 })); assert.strictEqual(FD.Content.validate(an), null);
  an.cards.filter(c => c.key === an.cards[0].key).forEach(c => { c.face.value = 'cat'; c.face.sprite = 'animal_cat'; }); assert.ok(FD.Content.validate(an), 'a land animal in a farm round');
  const sz = J(FD.Content.makeRound('size', { age: 3, rng: new FD.RNG(2), roundIndex: 1 })); assert.strictEqual(FD.Content.validate(sz), null);
  sz.cards.filter(c => c.key === sz.cards[0].key).forEach(c => { c.face.value = 'bee'; c.face.sprite = 'animal_bee'; }); assert.ok(FD.Content.validate(sz), 'a land animal in a farm size round');
  const keep = FD.FARM_HOMES.cow; FD.FARM_HOMES.cow = 'mud';
  try { assert.strictEqual(FD.Content.validate(hm), 'farm homes not unique'); } finally { FD.FARM_HOMES.cow = keep; }
  assert.strictEqual(FD.Content.farmTablesOk(), true, 'restored'); assert.strictEqual(FD.Content.arcticTablesOk(), true);
  assert.strictEqual(FD.Content.validate(hm), null);
  const bad7 = J(FD.Content.makeRound('colors', { age: 4, rng: new FD.RNG(4), roundIndex: 2 })); bad7.cards[0].face.obj = bad7.cards[0].face.obj === 'tractor' ? 'kite' : 'tractor';
  assert.ok(FD.Content.validate(bad7), 'age 4: a pair shows the same thing');
  const bad8 = J(FD.Content.makeRound('colors', { age: 6, rng: new FD.RNG(4), roundIndex: 2 })); delete bad8.cards[0].face.obj; assert.ok(FD.Content.validate(bad8), 'colour face needs a thing');
});

test('content: deterministic (same seed → same round and talk)', () => {
  for (const t of TOPICS) {
    assert.deepStrictEqual(FD.Content.makeRound(t, { age: 5, rng: new FD.RNG(9), roundIndex: 2 }), FD.Content.makeRound(t, { age: 5, rng: new FD.RNG(9), roundIndex: 2 }));
    assert.deepStrictEqual(FD.Content.makeTalk(t, { age: 5, rng: new FD.RNG(9) }), FD.Content.makeTalk(t, { age: 5, rng: new FD.RNG(9) }));
  }
});

test('talk: every topic × age × lang × 300 seeds → distinct choices incl. the answer; homes "Where does the {animal} live?" (3 home pictures)', () => {
  for (const t of TOPICS) for (const age of AGES) for (const lang of LANGS) for (let s = 0; s < 300; s++) {
    const k = FD.Content.makeTalk(t, { age, lang, rng: new FD.RNG(s * 31 + age) });
    assert.strictEqual(k.promptKey, 'talk.' + t);
    const vals = k.choices.map(c => c.value);
    assert.strictEqual(new Set(vals).size, vals.length, t);
    assert.ok(k.choices.length >= 2 && k.choices.length <= 3);
    const ans = k.choices.find(c => c.id === k.answerId); assert.ok(ans, 'answer present');
    if (t === 'animals') { assert.strictEqual(k.show, null); assert.strictEqual(k.params.animal, ans.value); assert.strictEqual(k.choices.length, 3); assert.ok(vals.every(v => FD.FARM.includes(v)), 'farm friends'); }
    else assert.ok(k.show && k.show.kind, t + ' shows a face');
    if (t === 'homes') { assert.strictEqual(k.show.kind, 'animal'); assert.strictEqual(k.show.sprite, 'animal_' + k.show.value); assert.strictEqual(k.params.animal, k.show.value);
      assert.ok(FD.FARM.includes(k.show.value)); assert.strictEqual(ans.value, FD.SEA_HOMES[k.show.value]); assert.strictEqual(k.params.home, ans.value);
      assert.strictEqual(k.choices.length, 3); k.choices.forEach(c => { assert.strictEqual(c.kind, 'home'); assert.strictEqual(c.sprite, 'home_' + c.value); assert.ok(FD.SEA_HOME_LIST.includes(c.value)); }); }
    if (t === 'colors') { assert.ok(FD.THINGS.includes(k.show.obj)); assert.strictEqual(k.params.obj, k.show.obj); if (age <= 5) assert.ok(!FD.Content.clash(vals) && !vals.includes('pink'), 'talk colours safe'); }
    if (t === 'count') assert.strictEqual(k.show.n, ans.value);
    if (t === 'oddeven') assert.strictEqual(ans.value, k.show.n % 2 ? 'odd' : 'even');
    if (t === 'size') { assert.strictEqual(ans.value, k.show.size); assert.ok(FD.FARM.includes(k.show.value)); k.choices.forEach(c => { assert.strictEqual(c.sprite, k.show.sprite); }); }
    if (t === 'initial') assert.strictEqual(FD.WORDS[lang].find(w => w.word === k.params.word).initial, ans.value);
  }
});

// ======================================================= layout / grid / tree
test('layout: §2 formulas (groundY, Bao seat, baoRect 1.25h × 1.15h, anchors, bubble, boards, short-side rule)', () => {
  const L = FD.World.computeLayout(1280, 720, null);
  assert.strictEqual(L.groundY, 630); assert.deepStrictEqual(L.bao, { x: 110, y: 640, h: 150 });
  assert.deepStrictEqual(L.baoRect, { x: 110 - 93.75, y: 640 - 172.5, w: 187.5, h: 172.5 }); assert.strictEqual(L.deeRect, L.baoRect);
  assert.ok(Math.abs(L.baoShoulder.x - (110 + 24 / 256 * 150)) < 1e-9 && Math.abs(L.baoShoulder.y - (640 - 108 / 256 * 150)) < 1e-9, 'shoulder (152, 136)');
  assert.ok(Math.abs(L.baoSocket.x - 110) < 1e-9 && Math.abs(L.baoSocket.y - (640 - 126 / 256 * 150)) < 1e-9, 'socket (128, 118)');
  assert.deepStrictEqual(L.bubble, { x: 24, y: 20, w: 640, h: 122 });
  assert.strictEqual(L.board.x, 240); assert.strictEqual(L.board.y, 166); assert.strictEqual(L.board.y + L.board.h, 616);
  assert.strictEqual(L.floor.trikeY, 682); assert.strictEqual(L.floor.frogY, 682, 'old name');
  assert.strictEqual(L.neckBase, undefined, 'no neck');
  const P = FD.World.computeLayout(720, 1556, { top: 108, bottom: 62 });
  assert.strictEqual(P.groundY, 1556 - 62 - 90); assert.deepStrictEqual(P.bao, { x: 120, y: P.groundY + 12, h: 170 }, 'tall phone: a bigger Bao');
  assert.ok(P.baoRect.x >= 12, 'her box on screen');
  const Q = FD.World.computeLayout(720, 960, { top: 32, bottom: 27 }); assert.deepStrictEqual(Q.bao, { x: 100, y: Q.groundY + 12, h: 140 }, 'iPad portrait');
  assert.strictEqual(Q.boards.length, 3); assert.ok(Q.boards[2].bao && Q.boards[2].x === Q.boards[0].x && Q.boards[2].y + Q.boards[2].h === Q.groundY - 14, 'board C: full');
  assert.strictEqual(P.bubble.y, 108 + 96 + 24); assert.strictEqual(P.bubble.h, 124); assert.strictEqual(P.bubble.w, 640);
  assert.strictEqual(P.boards.length, 3); assert.ok(Math.abs(P.boards[0].y + P.boards[0].h - (P.baoRect.y - 46)) < 1e-9, 'board A above Bao (16 keep-out + 30 hop room)');
  assert.ok(P.boards[1].x >= P.baoRect.x + P.baoRect.w + 40 - 1e-9);
  assert.deepStrictEqual(FD.World.logicalSize(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(FD.World.logicalSize(393, 852), { W: 720, H: 1561 });
  assert.deepStrictEqual(FD.World.logicalSize(1024, 768), { W: 960, H: 720 });
  assert.deepStrictEqual(FD.World.logicalSize(3000, 700), { W: 1600, H: 720 });
});

test('grid + dig site: 12 viewports × 2–6 pairs × ages → stones (aspect 1) ≥ the age minimum, inside board + screen, clear of HUD/bubble (even at the top of a hop), ≥ 16 px from baoRect (even tilted ±0.10), gaps x ≥ 18 / y ≥ 30; site ⊇ grid, inside the safe area; one ledge per row under its stones; pivot = bottom contact point, no stem; no door', () => {
  const rows = []; let n0 = 0;
  for (const v of VIEWPORTS) for (const age of AGES) for (let pairs = 2; pairs <= 6; pairs++) {
    const n = 2 * pairs, L = FD.World.computeLayout(v.W, v.H, v.ins), g = FD.World.chooseGrid(L, n, age);
    const tag = `${v.name} age ${age} ${pairs} pairs`;
    n0++;
    assert.ok(g.cols * g.rows >= n && g.cols * g.rows - n <= 2, tag + ' at most two empty slots');
    const lastN = n - (g.rows - 1) * g.cols; assert.ok(lastN >= 2 || lastN === g.cols || g.board.bao, tag + ' last row ≥ 2 leaves');
    assert.ok(Math.abs(g.ch - g.cw) < 1e-9, 'aspect 1');
    assert.ok(g.gap >= 18 - 1e-9 && Math.abs(g.gap - Math.max(18, 0.16 * g.cw)) < 1e-9, tag + ' gap x');
    assert.ok(Math.abs(g.gapY - Math.max(30, 0.26 * g.cw)) < 1e-9, tag + ' gap y');
    if (pairs <= Math.max(...CFG.pairsByAge[age])) assert.ok(g.cw >= CFG.cardMin[age] - 1e-9, tag + ' leaf ' + g.cw.toFixed(1) + ' < ' + CFG.cardMin[age]);
    assert.ok(g.cw <= (L.tall ? CFG.cardMaxTall : CFG.cardMax) + 1e-9);
    const R = g.slots.map(s => ({ x: s.x - g.cw / 2, y: s.y - g.ch / 2, w: g.cw, h: g.ch }));
    const B = g.building;
    R.forEach((r, i) => {
      assert.ok(insideR(r, g.board), tag + ' inside board'); assert.ok(insideR(r, L.safe), tag + ' inside the safe screen');
      assert.ok(!rectsOverlap(r, L.hud) && !rectsOverlap(r, L.bubble), tag + ' clear of HUD/bubble');
      assert.ok(!rectsOverlap(r, grow(L.baoRect, 16)), tag + ' leaf within 16 px of Bao');
      assert.ok(r.y + r.h <= L.groundY - 14 + 1e-6);
      // the stone rests on its row's ledge: pivot = the bottom contact point, no stem
      const s = g.slots[i], row = B.rows[s.row];
      assert.ok(s.px === s.x && Math.abs(s.py - (s.y + g.ch / 2)) < 1e-9 && s.stem === 0, tag + ' pivot at the bottom');
      assert.ok(Math.abs(FD.World.vineY(row, s.x) - s.py) < 1e-9, tag + ' on the ledge');
      // rocked to ±0.12 rad about the contact point, the stone still keeps clear of Bao's box
      const c = { x: s.x, y: s.y, w: g.cw, h: g.ch, px: s.px, py: s.py };
      for (const a of [-CFG.swingMax, CFG.swingMax]) assert.ok(!rectsOverlap(FD.World.leafBounds(c, a, 0), L.baoRect), tag + ' rocked stone on Bao');
      // at the top of its highest hop (0.16·h, clamped by the room) it stays clear of the bubble / HUD and on screen
      const room = FD.World.hopRoom(L, g, s, CFG), up = Math.min(CFG.hopOver * g.ch, room);
      assert.ok(room >= 0.2 * g.ch, tag + ' hop room ' + room.toFixed(1));
      const top = { x: r.x, y: r.y - up, w: r.w, h: r.h };
      assert.ok(!rectsOverlap(top, L.hud) && !rectsOverlap(top, L.bubble) && top.y >= L.safe.y, tag + ' hopping stone on the HUD / bubble');
    });
    for (let i = 0; i < R.length; i++) for (let j = i + 1; j < R.length; j++) {
      const sameRow = g.slots[i].row === g.slots[j].row;
      assert.ok(FD.World.rectGap(R[i], R[j]) >= (sameRow ? 18 : 30) - 1e-6, tag + ' stones too close');
      const hi = grow(R[i], 10), cj = g.slots[j]; assert.ok(!(cj.x > hi.x && cj.x < hi.x + hi.w && cj.y > hi.y && cj.y < hi.y + hi.h));
    }
    if (g.cols * g.rows > n) { const last = g.slots.slice((g.rows - 1) * g.cols); const mid = last.reduce((s, q) => s + q.x, 0) / last.length;
      if (g.board.bao) assert.ok(Math.abs(last[last.length - 1].x + g.cw / 2 - (g.rect.x + g.rect.w)) < 1e-6, tag + ' board C: right-aligned');
      else assert.ok(Math.abs(mid - (g.rect.x + g.rect.w / 2)) < 1e-6, tag + ' centred'); }
    // dig site: pad around the grid, down to the floor, inside the board sideways; top band; ledges; no door
    const p = Math.max(26, 0.22 * g.cw);
    assert.ok(Math.abs(B.pad - p) < 1e-9 && Math.abs(B.roofH - 0.30 * g.cw) < 1e-9);
    assert.ok(insideR({ x: B.x, y: B.y, w: B.w, h: L.groundY - B.y }, L.safe) && B.x >= L.safe.x + 24 - 1e-6 && B.x + B.w <= L.safe.x + L.safe.w - 24 + 1e-6, tag + ' tree inside the safe area');
    assert.ok(Math.abs(B.x - (g.rect.x - p)) < 1e-6 && Math.abs(B.y - (g.rect.y - p)) < 1e-6 && Math.abs(B.w - (g.rect.w + 2 * p)) < 1e-6, tag + ' tree pad');
    assert.ok(Math.abs(B.y + B.h - (L.groundY + 4)) < 1e-6, tag + ' down to the floor');
    assert.ok(B.x >= g.board.x - 1e-6 && B.x + B.w <= g.board.x + g.board.w + 1e-6 && B.y >= g.board.y - 1e-6, tag + ' tree in the board');
    assert.strictEqual(B.door, null); assert.strictEqual(B.doorX, null);
    assert.strictEqual(B.rows.length, g.rows);
    B.rows.forEach((row, r) => {
      const top = g.y0 + r * (g.ch + g.gapY);
      assert.ok(Math.abs(row.top - top) < 1e-6 && Math.abs(row.y - (top + g.ch)) < 1e-6, tag + ' ledge top = the stone bottoms');
      assert.ok(row.sag === 0 && row.ye === row.y && Math.abs(row.thick - 0.16 * g.cw) < 1e-9, tag + ' flat ledge');
      assert.ok(row.x0 >= B.x - 1e-6 && row.x1 <= B.x + B.w + 1e-6, tag + ' ledge on the site');
      const inRow = g.slots.filter(q => q.row === r);
      const over = Math.min(0.3 * g.cw, p);   // 0.3·cw past the outer stones, but never off the site (pad 0.22·cw)
      if (inRow.length === g.cols || g.board.bao) assert.ok(Math.abs(Math.min(...inRow.map(q => q.x)) - g.cw / 2 - row.x0 - over) < 1e-6, tag + ' ledge runs past the left stone');
      assert.ok(Math.abs(row.x1 - Math.max(...g.slots.map(q => q.x)) - g.cw / 2 - over) < 1e-6, tag + ' … and past the right one');
      if (g.board.bao && r === g.rows - 1) assert.ok(row.x0 >= L.baoRect.x + L.baoRect.w - 1e-6, tag + ' no ledge over Bao');
      if (r < g.rows - 1) assert.ok(row.y + row.thick <= top + g.ch + g.gapY - 1e-6, tag + ' ledge clear of the row below');
    });
    if (age === 4 && pairs === 3) rows.push(`${v.name}: ${g.cols}×${g.rows} ${g.cw.toFixed(0)} px`);
  }
  console.log('      age 4, 3 pairs: ' + rows.join(' · ')); void n0;
});

test('grid: the tuned game never needs a leaf below the minimum; ties prefer the squarer grid; no single column', () => {
  let smallest = 1e9;
  for (const v of VIEWPORTS) {
    const L = FD.World.computeLayout(v.W, v.H, v.ins);
    for (const age of AGES) for (const p of new Set(CFG.pairsByAge[age])) smallest = Math.min(smallest, FD.World.chooseGrid(L, 2 * p, age).cw);
    for (const n of [4, 6]) { const gv = FD.World.chooseGrid(L, n, 4); assert.ok(gv.cols > 1 && gv.rows < n, v.name + ' no single column'); }
  }
  console.log('      smallest leaf in a tuned round: ' + smallest.toFixed(0) + ' px');
  assert.ok(smallest >= 104 - 1e-9);
  const P = FD.World.computeLayout(720, 1600, null), gp = FD.World.chooseGrid(P, 4, 4);
  assert.ok(P.tall && gp.cw > CFG.cardMax + 20 && gp.cw <= CFG.cardMaxTall, 'big clams on a tall phone ' + gp.cw); assert.strictEqual(gp.cols, 2); assert.strictEqual(gp.boardIndex, 0, 'board A, 2×2');
  // QA P2: a 393×852 iPhone portrait gets clams larger than the old 200 cap (≈ 109 CSS px); iPad / landscape keep 200
  const Lq = FD.World.logicalSize(393, 852), Pq = FD.World.computeLayout(Lq.W, Lq.H, { top: 59 * 720 / 393, right: 0, bottom: 34 * 720 / 393, left: 0 });
  for (const n of [4, 6, 8]) { const gq = FD.World.chooseGrid(Pq, n, 4); assert.ok(gq.cw > 200 + 1e-9 || n === 8, 'iPhone 393×852 ' + n + ' clams ' + gq.cw.toFixed(0)); }
  for (const v of [VIEWPORTS[0], VIEWPORTS[4], VIEWPORTS[6], VIEWPORTS[8]]) assert.ok(FD.World.chooseGrid(FD.World.computeLayout(v.W, v.H, v.ins), 4, 4).cw <= CFG.cardMax + 1e-9, v.name + ' cap 200');
  // QA: 10 leaves on an iPhone portrait fill the width (board C, empty corner over Bao), not a 2×5 column right of her;
  // on an iPad portrait they reach down to the floor beside her instead of leaving it empty
  for (const v of [VIEWPORTS[2], VIEWPORTS[3], VIEWPORTS[10], VIEWPORTS[6], VIEWPORTS[7]]) {
    const L = FD.World.computeLayout(v.W, v.H, v.ins), g = FD.World.chooseGrid(L, 10, 6);
    assert.ok(g.board.bao && g.cols >= 3, v.name + ' 10 leaves on board C: ' + g.cols + '×' + g.rows);
    assert.ok(L.groundY - (g.rect.y + g.rect.h) < 0.6 * g.ch, v.name + ' reaches down beside Bao');
    assert.ok(Math.abs(g.building.x + g.building.w / 2 - L.W / 2) < 30, v.name + ' balanced');
  }
});

test('layout: colour rounds never put a yellow stone within 40 px of Bao (12 viewports × 40 seeds)', () => {
  let swaps = 0;
  for (const v of VIEWPORTS) for (let s = 0; s < 40; s++) for (const age of [3, 4]) {
    const w = mkWorld({ vp: v, seed: s + 1, age });
    roundOf(w, 'colors', s % 4);
    for (const c of w.cards) {
      if (c.face.color === 'yellow') assert.ok(FD.World.rectGap(w.cardRect(c), w.layout.baoRect) >= 40 - 1e-6, v.name + ' yellow near Bao');
      const s0 = w.layout.grid.slots[c.slot]; assert.ok(c.px === s0.px && c.py === s0.py && c.stem === s0.stem && c.x === s0.x, 'swapped leaves take their slot\'s stem');
    }
    if (w.cards.some(c => c.slot !== +c.id.slice(1))) swaps++;
  }
  console.log('      rounds with a yellow swap: ' + swaps);
});

// ======================================================= Bao
test('bao: leans (ω 8, ±0.16) and points (arm angle to the leaf, ω 10) at every leaf that turns on 12 viewports × 2–5 pairs; the hand never enters a leaf; back to rest after 3 s', () => {
  let pointed = 0, total = 0, maxLean = 0;
  for (const v of VIEWPORTS) for (const pairs of [2, 3, 4, 5]) {
    const w = mkWorld({ vp: v, age: 6, config: { pairsByAge: { 6: [pairs, pairs, pairs, pairs] } } });
    roundOf(w, 'add', 0); untilPhase(w, 'play');
    const L = w.layout, g = w.bao;
    for (const c of w.cards.slice()) {
      const tag = `${v.name} ${pairs} pairs ${c.id}`;
      tap(w, c);
      let best = 9;
      for (let i = 0; i < 160; i++) {
        w.update(H);
        maxLean = Math.max(maxLean, Math.abs(g.lean));
        const want = Math.atan2(c.y - g.shY, c.x - g.shX); best = Math.min(best, Math.abs(g.armA - want));
        // the hand (shoulder + armLen along armA) never inside a leaf rect
        const hx = g.shX + Math.cos(g.armA) * g.armLen, hy = g.shY + Math.sin(g.armA) * g.armLen;
        for (const o of w.cards) assert.ok(!(Math.abs(hx - o.x) < o.w / 2 && Math.abs(hy - o.y) < o.h / 2), tag + ' hand in a leaf');
        assert.ok(g.armLen <= 0.55 * L.bao.h + 1e-6 && g.armExt >= 0 && g.armExt <= 1);
      }
      assert.ok(Math.sign(g.lean) === Math.sign(c.x - L.bao.x) || Math.abs(c.x - L.bao.x) < 1, tag + ' leans towards the leaf');
      total++; if (best < 0.03 && g.armExt > 0.9) pointed++;
      run(w, 1.4); if (w.open.length) { w.open.slice().forEach(id => w._close(w.cardById(id))); w.open = []; w._mis = null; w._setPhase('play'); }
      ev(w);
    }
    run(w, 3.6); assert.ok(Math.abs(g.lean) < 0.005 && Math.abs(g.armA - CFG.armRest) < 0.01 && g.armExt < 0.01, v.name + ' back to rest');
  }
  console.log(`      pointed at the leaf: ${pointed} / ${total} · max lean ${maxLean.toFixed(3)}`);
  assert.strictEqual(pointed, total);
  assert.ok(maxLean <= 0.16 * 1.2 && maxLean > 0.14, 'lean ' + maxLean);
});

test('bao: moods hop (happy 14 px), tail curls, blinks; the backflip (−2π, 70 px ballistic, landing squash); baoHead() / tap → "bao"', () => {
  const w2 = mkWorld(); roundOf(w2, 'animals', 1); untilPhase(w2, 'play');
  let mx = 0; const p = pairOf(w2, w2.cards[0].key); tap(w2, p[0]); tap(w2, p[1]);
  const t0 = w2.bao.tail;
  for (let i = 0; i < 160; i++) { w2.update(H); mx = Math.max(mx, w2.bao.hop); }
  assert.ok(Math.abs(mx - 14) < 0.5, 'happy hop ' + mx); assert.strictEqual(w2.dee, w2.bao, 'old alias');
  assert.ok(w2.bao.tail !== t0 && w2.bao.tail >= 0 && w2.bao.tail < 2 * Math.PI, 'tail phase');
  let blinks = 0, prev = 0; run(w2, 12, () => { if (w2.bao.blink && !prev) blinks++; prev = w2.bao.blink; });
  assert.ok(blinks >= 2 && blinks <= 6, 'blinks ' + blinks);
  const L = w2.layout, hb = FD.World.baoHead(w2), m0 = w2.mismatches;
  assert.strictEqual(w2.pointerDown(L.bao.x, L.bao.y - 20), 'bao');
  assert.strictEqual(w2.pointerDown(hb.x + hb.w / 2, hb.y + hb.h / 2), 'bao');
  assert.strictEqual(w2.mismatches, m0);
  assert.ok(Math.abs(hb.w - 0.6 * L.bao.h) < 1e-9 && insideR(hb, grow(L.baoRect, 1)), 'head box inside baoRect at rest');
  // backflip during the cheer: −2π at constant spin over the airtime, apex 70 px (landscape), lands with a squash
  for (const v of [VIEWPORTS[8], VIEWPORTS[3], VIEWPORTS[7]]) {
    const w = mkWorld({ vp: v }); roundOf(w, 'colors', 1); untilPhase(w, 'play'); solveUntilCheer(w);
    let flipE = null, maxHop = 0, minRot = 0, sq = 0, t1 = null, n = 0;
    while (w.phase === 'cheer' && n++ < 400) {
      w.update(H);
      for (const e of ev(w)) if (e.type === 'backflip') { flipE = e; t1 = w.time; }
      maxHop = Math.max(maxHop, w.bao.hop); minRot = Math.min(minRot, w.bao.flipRot); sq = Math.max(sq, w.bao.squash);
      assert.ok(w.bao.flipRot <= 0 && w.bao.flipRot >= -2 * Math.PI);
      const R = w.layout.baoRect, up = { x: R.x, y: R.y - w.bao.hop, w: R.w, h: R.h };
      for (const c of w.cards) assert.ok(!rectsOverlap(up, w.cardRect(c)), v.name + ' the jump stays off the leaves');
    }
    const J = Math.min(70, w.layout.baoRoom);
    assert.ok(flipE && Math.abs(flipE.jump - J) < 1e-9, v.name + ' backflip event');
    assert.ok(Math.abs(maxHop - J) < 0.5, v.name + ' apex ' + maxHop + ' / ' + J);
    if (!w.layout.portrait) assert.ok(Math.abs(flipE.time - 0.7) < 0.01, 'airtime 0.7 s');
    assert.ok(minRot < -2 * Math.PI + 0.1, 'full turn'); assert.ok(sq > 0.1 && sq <= 0.15, 'landing squash ' + sq);
    assert.strictEqual(w.bao.flipRot, 0);
  }
});

// ======================================================= round flow / motion
test('scroll → peek → hide → play: the camera pans W in 1.6 s (smooth-step), old dig site leaves, Bao swings across on the pterosaur\'s rope, new site colours ≠ old; peek wave + hold; hide wave', () => {
  const w = mkWorld({ age: 4 });
  roundOf(w, 'animals', 2);
  assert.strictEqual(w.phase, 'scroll'); assert.strictEqual(w.prevBuilding, null, 'first tree of the chapter just slides in');
  const E0 = ev(w).filter(e => e.type !== 'level'); assert.strictEqual(E0[0].type, 'scroll'); assert.strictEqual(E0[0].first, true);
  const r0 = E0.find(e => e.type === 'round'); assert.strictEqual(r0.pairs, Math.min(2, CFG.pairsByAge[4][2]), 'chapter 1 at age ≤ 4: 2 pairs'); assert.ok(r0.building && r0.building.rock && r0.building.ledge && r0.building.flag && r0.building.bark && r0.building.leaf);
  assert.strictEqual(w.scrollTime, 1.6); assert.strictEqual(E0[0].time, 1.6);
  const W = w.layout.W, s0 = w.scroll; let lastT = 0, n = 0, mid = null, dxs = [], swings = [];
  while (w.phase === 'scroll' && n++ < 1000) {
    w.update(H);
    assert.ok(w.scrollT >= lastT - 1e-12, 'monotonic'); lastT = w.scrollT;
    assert.ok(Math.abs(w.buildingDx - (1 - w.scrollT) * W) < 1e-6);
    if (w.phase === 'scroll' && w.scrollT < 1) assert.strictEqual(w.pointerDown(w.cards[0].x, w.cards[0].y), null, 'no leaf taps while scrolling');
    for (const e of ev(w)) { assert.notStrictEqual(e.type, 'walk', 'no walk events'); if (e.type === 'swing') swings.push(e.phase); }
    if (mid === null && w.phaseTime >= 0.8) mid = w.scrollT;
    dxs.push(w.scrollT);
  }
  assert.ok(Math.abs(w.scroll - s0 - W) < 1e-6, 'scroll += W'); assert.ok(Math.abs(mid - 0.5) < 0.02, 'smooth-step half way ' + mid);
  assert.ok(dxs[1] - dxs[0] < 0.002, 'eases in');
  assert.deepStrictEqual(swings, ['leap', 'grab', 'release', 'land']);
  assert.strictEqual(w.bao.hang, false); assert.strictEqual(w.bao.dx, 0);
  untilPhase(w, 'peek'); ev(w); assert.strictEqual(w.bao.vine, null);
  const nC = w.cards.length, peekAt = w.time; let hideAt = null, playAt = null;
  n = 0;
  while (w.phase !== 'play' && n++ < 20000) { w.update(H); for (const e of ev(w)) { if (e.type === 'hide') hideAt = w.time; if (e.type === 'play') playAt = w.time; } }
  const pk = CFG.peekByAge[4] * (0.6 + 0.1 * nC), hold = hideAt - peekAt;
  assert.ok(hold > pk && hold < pk + 0.6, 'peek ≈ wave + peek time ' + hold);
  assert.ok(w.cards.every(c => c.open < 0.5 && c.state === 'down'));
  assert.ok(playAt - hideAt < 0.8);
  // next round: the old (lit) site scrolls out, the new one has another rock + flag colour
  const old = w.building; solveRound(w); assert.strictEqual(w.state, 'roundDone'); run(w, CFG.roundDoneTime + 0.02);
  assert.strictEqual(w.phase, 'scroll'); assert.ok(w.prevBuilding && w.prevBuilding.building === old);
  assert.ok(w.prevBuilding.cards.every(c => c.state === 'matched' && c.light > 0.99 && c.open > 0.98 && c.hop === 0 && c.squash === 0 && Number.isFinite(c.swing + c.px + c.py + c.stem)), 'old stones stay lit');
  assert.notStrictEqual(w.building.rock, old.rock); assert.notStrictEqual(w.building.flag, old.flag);
  assert.ok(FD.World.ROCKS.some(l => l[0] === w.building.rock && l[1] === w.building.rockDark) && FD.World.LEDGES.some(b => b[0] === w.building.ledge && b[1] === w.building.ledgeDark));
  assert.ok(FD.World.FLAGS.includes(w.building.flag) && FD.World.FERNS.includes(w.building.fern) && FD.World.KINDS.includes(w.building.kind) && w.building.rope === '#B48A5A');
  assert.strictEqual(w.building.bark, w.building.rock, 'old names kept');
  const sw0 = w.prevBuilding.cards.map(c => c.swing); run(w, 0.3); assert.ok(w.prevBuilding.cards.some((c, i) => c.swing !== sw0[i] || c.swing === 0), 'old stones keep rocking');
  run(w, 0.5); assert.ok(Math.abs(w.prevDx + w.scrollT * W) < 1e-6);
  run(w, 1); assert.strictEqual(w.prevBuilding, null);
});

test('bloom: a tap swells the bud (squash +0.06 → stretch −0.06 in 0.1 s, driven sine then a spring), a 0.03·h hop launched at the stretch (exact parabola, land {kind:"over", hard:false} 0.16 s later, soft squash, then a sway by slot parity); the door spring (ω 17, ζ 0.45) starts 0.06 s after the tap → open ≥ 0.95 within 0.25 s, hits the stop (peak 1.08–1.12) and bounces 1–2 times, settles; bubbles {id, x, y, kind:"straw", pollen:true} once from the nook centre when open first passes 0.5; no wobble on the way up; flip = clamp(open)', () => {
  const w = mkWorld(); roundOf(w, 'colors', 1); untilPhase(w, 'play'); run(w, 0.8); ev(w);
  const c = downCards(w)[0];
  assert.strictEqual(c.hop, 0); assert.ok(Math.abs(c.squash) < 0.01); assert.strictEqual(c.stem, 0); assert.strictEqual(c.open, 0); assert.strictEqual(c.droop, 0); assert.strictEqual(c.grow, 1);
  c.squash = 0; c._vsq = 0;
  assert.strictEqual(tap(w, c), c.id);
  assert.strictEqual(c.axis, 'y'); assert.strictEqual(c.fdir, -1);
  c.swing = 0; c.vswing = 0;
  const E = ev(w); assert.strictEqual(E[0].type, 'flip'); assert.strictEqual(E[0].nameKind, 'color'); assert.strictEqual(E[0].nameValue, c.face.color); assert.strictEqual(E[0].obj, c.face.obj);
  const A = Math.min(CFG.hopOver * c.h, c.hopMax), T = CFG.airOver, t0h = CFG.swellTime / 2, g = 8 * A / (T * T), v0 = 4 * A / T;
  let t = 0, maxO = 0, t95 = null, maxHop = 0, tApex = 0, lands = [], bubbles = [], landT = null, maxDev = 0, swBefore = 0, firstSign = 0, prevO = 0, mono = true, peaked = false;
  let sqMin = 0, sqMax = 0, swellDev = 0, openBefore = 0, maxSqAfter = 0;
  while (t < 1.4) {
    w.update(H); t += H;
    for (const e of ev(w)) { if (e.type === 'land') { lands.push(e); landT = t; } if (e.type === 'bubbles') bubbles.push({ e, t, open: c.open, prev: c._popen }); assert.notStrictEqual(e.type, 'shake', 'no shake on a settle'); }
    if (t < 0.75 * CFG.swellTime - 1e-9) swellDev = Math.max(swellDev, Math.abs(c.squash - CFG.swellAmp * Math.sin(2 * Math.PI * t / CFG.swellTime)));
    if (t < CFG.swellTime) { sqMin = Math.min(sqMin, c.squash); sqMax = Math.max(sqMax, c.squash); }
    if (t < CFG.openDelay - 1e-9) openBefore = Math.max(openBefore, c.open);
    if (landT === null) { const tt = t - (t0h - H);   // launched in the sub-step where the stretch begins
      maxDev = Math.max(maxDev, Math.abs(c.hop - (tt <= 0 ? 0 : Math.max(0, v0 * tt - 0.5 * g * tt * tt)))); swBefore = Math.max(swBefore, Math.abs(c.swing)); }
    else { if (!firstSign && Math.abs(c.swing) > 1e-5) firstSign = Math.sign(c.swing); maxSqAfter = Math.max(maxSqAfter, c.squash); }
    if (c.hop > maxHop) { maxHop = c.hop; tApex = t; }
    assert.ok(c.hop >= 0, 'hop ≥ 0'); assert.ok(c.squash >= CFG.squashMin - 1e-12 && c.squash <= 1, 'squash range');
    if (!peaked && c.open < prevO) peaked = true; if (!peaked && c.open < prevO - 1e-12) mono = false; prevO = c.open;
    maxO = Math.max(maxO, c.open); if (t95 === null && c.open >= 0.95) t95 = t;
    assert.strictEqual(c.flip, Math.min(1, Math.max(0, c.open)));
    assert.strictEqual(c.bob, 0, 'no idle bob'); assert.strictEqual(c.droop, 0, 'no droop on a bloom');
  }
  assert.ok(swellDev < 1e-9, 'the swell is a driven sine ' + swellDev);
  assert.ok(Math.abs(sqMax - CFG.swellAmp) < 0.002 && Math.abs(sqMin + CFG.swellAmp) < 0.002, 'squash +0.06 → stretch −0.06 ' + sqMax + ' ' + sqMin);
  assert.strictEqual(openBefore, 0, 'the petals wait for the swell');
  assert.ok(mono, 'the petals open steadily up to the overshoot');
  assert.ok(Math.abs(maxHop - A) < 0.3, 'apex ' + maxHop + ' / ' + A); assert.ok(Math.abs(tApex - (t0h + T / 2)) < 0.02, 'apex at the stretch + T/2 ' + tApex);
  assert.ok(A > 0.029 * c.h, 'the full 0.03·h hop fits'); assert.ok(maxHop <= c.hopMax + 1e-9, 'apex ≤ hopMax');
  assert.ok(maxDev < 1e-6, 'an exact parabola (g = 8A/T²) from the stretch ' + maxDev);
  assert.strictEqual(lands.length, 1, 'one landing');
  const L0 = lands[0];
  assert.strictEqual(L0.id, c.id); assert.strictEqual(L0.i, w.cards.indexOf(c)); assert.strictEqual(L0.hard, false); assert.strictEqual(L0.kind, 'over');
  assert.strictEqual(L0.axis, 'y'); assert.strictEqual(L0.fdir, -1);
  assert.ok(L0.x === c.px && L0.y === c.py && Math.abs(c.py - (c.y + c.h / 2)) < 1e-9, 'lands on the branch (pivot)');
  assert.ok(Math.abs(landT - (t0h + T)) < 0.02, 'touchdown ' + landT);
  assert.strictEqual(bubbles.length, 1, 'straw spray once');
  const B0 = bubbles[0]; assert.strictEqual(B0.e.id, c.id); assert.strictEqual(B0.e.kind, 'straw'); assert.strictEqual(B0.e.pollen, true, 'pollen readers keep working'); assert.ok(B0.prev < 0.5 && B0.open >= 0.5, 'when open first passes 0.5');
  assert.ok(Math.abs(B0.e.x - c.px) < 1e-9 && Math.abs(B0.e.y - (c.py - 0.40 * c.h)) < 1e-9, 'out of the centre disc');
  assert.ok(t95 > 0.14 && t95 <= 0.25, 'open ≥ 0.95 after ' + t95);
  assert.ok(maxSqAfter > 0.015 && maxSqAfter <= CFG.swellAmp, 'soft touchdown squash (+ the swell settling) ' + maxSqAfter); assert.ok(Math.abs(c.squash) < 0.005, 'squash settles');
  assert.strictEqual(swBefore, 0, 'no sway in the air'); assert.strictEqual(firstSign, c.slot % 2 ? 1 : -1, 'sway sign by slot parity');
  assert.ok(maxO >= 1.08 && maxO <= 1.12, 'overshoot ' + maxO);
  assert.ok(Math.abs(c.open - 1) < 0.005, 'settles ' + c.open); assert.strictEqual(c.hop, 0);
  // a matched (open) flower tapped again only speaks
  const w2 = mkWorld(); roundOf(w2, 'colors', 1); untilPhase(w2, 'play'); const d = downCards(w2)[0]; tap(w2, d); run(w2, 0.3); ev(w2);
  tap(w2, d); const E2 = ev(w2); assert.strictEqual(E2[0].type, 'tap'); assert.strictEqual(E2[0].id, d.id);
  assert.strictEqual(CFG.openOmega, 17); assert.strictEqual(CFG.openZeta, 0.45); assert.ok(CFG.openMax >= 1.08 && CFG.openMax <= 1.12);
  // the door bounce (DESIGN §1.1): after the peak 1–2 visible bounces (|open − 1| ≥ 0.004), then it rests
  const w4 = mkWorld(); roundOf(w4, 'colors', 1); untilPhase(w4, 'play'); run(w4, 0.8); const e4 = downCards(w4)[0]; tap(w4, e4);
  const ext = []; let o1 = e4.open, o2 = e4.open; run(w4, 1.2, () => { if ((e4.open - o1) * (o1 - o2) < 0) ext.push(o1); o2 = o1; o1 = e4.open; });
  const bounces = ext.slice(1).filter(v => Math.abs(v - 1) >= 0.004);
  assert.ok(ext[0] >= 1.08 && ext[0] <= 1.12, 'peak ' + ext[0]); assert.ok(bounces.length >= 1 && bounces.length <= 2, 'bounces ' + JSON.stringify(ext));
  assert.ok(ext[1] > 0.93 && ext[1] < 1, 'the first bounce back stays open (face readable) ' + ext[1]);
});

test('swing shut + wobble: after a mismatch both hatches\' doors swing shut with a stiff spring (ω 24, ζ 0.85: faster than they open, open falls steadily, never below 0, no bounce) → clack {id, v} exactly once each when open < 0.02 (≈ 0.15–0.26 s), no land event, squash ≈ 0.05; the WOBBLE (shake {id, x, y, amp 0.07, dir} at the clack): the hatch rocks ±0.07 rad (≥ 0.05 at least twice with alternating sign, first the other way than the settle, ≤ swingMax) for ≈ 0.35 s at ω ≈ 18, then rings down; a tap while closing re-opens it (no clack, no wobble)', () => {
  const w = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999 } }); roundOf(w, 'colors', 1); untilPhase(w, 'play'); run(w, 0.8); ev(w);
  const [c, other] = twoDifferent(w);
  tap(w, c); run(w, 0.5); tap(w, other); ev(w);
  for (const x of [c, other]) { x.swing = 0; x.vswing = 0; }
  const clacks = [], lands = [], shakes = []; let foldT0 = null, minO = 1, rising = 0, prevO = null, sq2 = 0, clackT = null, swMax = 0;
  const peaks = [];   // local extrema of c.swing after the wobble starts: [t since the wobble start, value]
  let shakeT0 = null;
  let s1 = 0, s2 = 0;
  run(w, CFG.mismatchShowByAge[4] + 1.0, () => {
    for (const e of w.events) { if (e.type === 'clack') { clacks.push(e); if (e.id === c.id) { clackT = w.time; assert.ok(c.open < CFG.foldAt && c._popen >= CFG.foldAt, 'at open < 0.02'); } }
      if (e.type === 'land' && e.kind !== 'over') lands.push(e); if (e.type === 'shake') { shakes.push(Object.assign({ t: w.time, vs: w.cardById(e.id).vswing }, e)); if (e.id === c.id) shakeT0 = w.time - H; } }
    w.events.length = 0; minO = Math.min(minO, c.open);
    if (c._lid === 'fold') { if (foldT0 === null) { foldT0 = w.time - H; prevO = c.open; } else { if (c.open > prevO + 1e-12) rising++; prevO = c.open; } }
    if (clackT !== null) sq2 = Math.max(sq2, c.squash);
    if (foldT0 !== null) swMax = Math.max(swMax, Math.abs(c.swing));
    if (shakeT0 !== null && (c.swing - s1) * (s1 - s2) < 0) peaks.push([w.time - shakeT0, s1]);
    s2 = s1; s1 = c.swing;
  });
  assert.strictEqual(minO, 0, 'never below 0'); assert.strictEqual(rising, 0, 'no bounce while folding');
  assert.deepStrictEqual(clacks.map(e => e.id).sort(), [c.id, other.id].sort(), 'one clack per flower');
  assert.ok(clacks.every(e => e.v > 0.1 && e.v < 2), 'soft closing speed ' + clacks.map(e => e.v.toFixed(2)));
  assert.strictEqual(lands.length, 0, 'a fold sends no land');
  assert.ok(clackT - foldT0 > 0.15 && clackT - foldT0 < 0.26, 'shuts in ' + (clackT - foldT0));
  assert.ok(sq2 > 0.035 && sq2 <= 0.065, 'fold squash ' + sq2);
  // the shake
  assert.deepStrictEqual(shakes.map(e => e.id).sort(), [c.id, other.id].sort(), 'one wobble per hatch');
  const S = shakes.find(e => e.id === c.id), dir = c.slot % 2 ? -1 : 1;
  assert.ok(Math.abs(S.t - clackT) < 1e-9, 'at the clack (the doors slam)'); assert.strictEqual(S.amp, CFG.shakeAmp); assert.strictEqual(S.dir, dir, 'the other way than the settle');
  assert.ok(Math.abs(S.x - c.px) < 1e-9 && Math.abs(S.y - c.py) < 1e-9, 'at the pivot');
  assert.ok(Math.abs(S.vs - dir * CFG.shakeAmp * CFG.shakeOmega) < 0.1, 'kick ' + S.vs);
  const big = peaks.filter(p => Math.abs(p[1]) >= 0.05 && p[0] <= CFG.shakeTime + 0.15);
  assert.ok(big.length >= 2, 'peaks ≥ 0.05 at least twice ' + JSON.stringify(peaks.map(p => [+p[0].toFixed(3), +p[1].toFixed(4)])));
  for (let i = 1; i < big.length; i++) assert.ok(Math.sign(big[i][1]) === -Math.sign(big[i - 1][1]), 'alternating sign');
  assert.strictEqual(Math.sign(big[0][1]), dir, 'first rock the other way than the settle');
  assert.ok(big.every(p => Math.abs(p[1]) <= CFG.shakeAmp + 0.005), '≈ ±0.07'); assert.ok(swMax <= CFG.swingMax + 1e-12, 'clamp ' + swMax);
  const halfP = big.length >= 2 ? big[1][0] - big[0][0] : 0; assert.ok(Math.abs(halfP - Math.PI / 18) < 0.03, 'ω ≈ 18: half period ' + halfP);
  const late = peaks.filter(p => p[0] > CFG.shakeTime + CFG.shakeTail + 0.3); assert.ok(late.every(p => Math.abs(p[1]) < 0.02), 'rings down');
  run(w, 0.5); assert.ok(Math.abs(c.swing) < 0.02 && c._shk === -1, 'shake over ' + c.swing + ' ' + c._shk);
  assert.ok(c.open < 1e-3 && c.hop === 0 && c.droop < 1e-3);
  // re-tap while folding: the petals spring open again, keeping their speed, no clack
  const w3 = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999 } }); roundOf(w3, 'colors', 1); untilPhase(w3, 'play'); run(w3, 0.8); ev(w3);
  const [p, q] = twoDifferent(w3); tap(w3, p); run(w3, 0.5); tap(w3, q);
  let n = 0; while (!(p._lid === 'fold' && p.open < 0.6) && n++ < 1000) w3.update(H);
  assert.ok(n < 1000 && p.open > 0.3, 'caught mid-fold'); ev(w3);
  const r = downCards(w3).find(x => x === p); assert.ok(r, 'p is down while folding'); assert.strictEqual(tap(w3, p), p.id);
  assert.ok(p._shk === -1 && !p._shkAmp, 'a re-tap before the clack: no wobble');
  let cl = 0, mx = 0; run(w3, 0.6, () => { cl += w3.events.filter(e => (e.type === 'clack' || e.type === 'shake') && e.id === p.id).length; w3.events.length = 0; mx = Math.max(mx, p.open); });
  assert.strictEqual(cl, 0, 'caught before it closed'); assert.ok(mx > 1 && Math.abs(p.open - 1) < 0.02, 're-blooms ' + mx);
  assert.strictEqual(CFG.foldOmega, 24); assert.strictEqual(CFG.foldZeta, 0.85); assert.strictEqual(CFG.shakeAtClack, true);
  // shut a touch faster than open: peak closing speed > peak opening speed (open-units/s)
  let vo = 0, vc = 0; const w5 = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999 } }); roundOf(w5, 'colors', 1); untilPhase(w5, 'play'); run(w5, 0.8);
  const [f1, f2] = twoDifferent(w5); tap(w5, f1); run(w5, 0.5, () => { vo = Math.max(vo, f1._ov); }); tap(w5, f2); run(w5, 3, () => { if (f1._lid === 'fold') vc = Math.max(vc, -f1._ov); });
  assert.ok(vc > vo, 'shut ' + vc.toFixed(2) + ' vs open ' + vo.toFixed(2));
  // shakeAtClack false = Yuki's timing: the wobble at the start of the fold
  const w6 = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999, shakeAtClack: false } }); roundOf(w6, 'colors', 1); untilPhase(w6, 'play'); run(w6, 0.8);
  const [g1, g2] = twoDifferent(w6); tap(w6, g1); run(w6, 0.5); tap(w6, g2); ev(w6); let tS = null, tF = null;
  run(w6, 3, () => { if (tF === null && g1._lid === 'fold') tF = w6.time; for (const e of w6.events) if (e.type === 'shake' && e.id === g1.id && tS === null) tS = w6.time; w6.events.length = 0; });
  assert.ok(tS !== null && Math.abs(tS - tF) < 2 * H, 'Yuki timing ' + tS + ' ' + tF);
});

test('the bloom ignores the touch point: wherever the bud is touched it blooms the same way (axis y, fdir −1, identical petal / hop motion); the sway sign alternates by slot; fold, peek / hide waves and the hint all keep axis y, fdir −1', () => {
  const cases = [[0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3], [0.25, 0.3], [0.23, -0.3], [0, 0], [-0.4, -0.4], [0.1, 0.52]];
  let ref = null;
  for (const [fx, fy] of cases) {
    const w = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999 } }); roundOf(w, 'colors', 1); untilPhase(w, 'play'); run(w, 1.5); const c = downCards(w)[0];
    const id = w.pointerDown(c.x + fx * c.w, c.y + fy * c.h); w.pointerUp();
    const tag = `touch (${fx}, ${fy})`;
    assert.strictEqual(id, c.id, tag); assert.strictEqual(c.axis, 'y', tag); assert.strictEqual(c.fdir, -1, tag);
    c.swing = 0; c.vswing = 0; let first = 0; const tr = [];
    run(w, 0.6, () => { if (!first && Math.abs(c.swing) > 1e-5) first = Math.sign(c.swing); tr.push(c.open, c.hop, c.squash); });
    assert.strictEqual(first, c.slot % 2 ? 1 : -1, tag + ' sway sign');
    if (!ref) ref = tr; else assert.deepStrictEqual(tr, ref, tag + ' same motion');
  }
  const w = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999 } }); roundOf(w, 'colors', 1); untilPhase(w, 'play'); ev(w);
  const [a, b] = twoDifferent(w);
  w.pointerDown(a.x, a.y - 0.3 * a.h); w.pointerUp(); w.pointerDown(b.x + 0.3 * b.w, b.y); w.pointerUp();
  assert.deepStrictEqual([a.axis, a.fdir, b.axis, b.fdir], ['y', -1, 'y', -1]);
  let n = 0; while (!(a.state === 'down' && a._lid === 'fold') && n++ < 1000) w.update(H);
  assert.ok(n < 1000, 'folds'); assert.deepStrictEqual([a.axis, a.fdir, b.axis, b.fdir], ['y', -1, 'y', -1], 'fold');
  const w2 = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999 } }); roundOf(w2, 'shapes', 3); untilPhase(w2, 'peek'); run(w2, 0.8);
  for (const c of w2.cards) { assert.strictEqual(c.axis, 'y', 'peek slot ' + c.slot); assert.strictEqual(c.fdir, -1); }
  untilPhase(w2, 'play');
  for (const c of w2.cards) { assert.strictEqual(c.axis, 'y'); assert.strictEqual(c.fdir, -1, 'hide'); }
  run(w2, 1); const hid = w2.hint(); assert.ok(hid); run(w2, 0.3);
  const hc = w2.cardById(hid); assert.strictEqual(hc.axis, 'y'); assert.strictEqual(hc.fdir, -1);
  assert.ok(w2.cards.every(c => c.axis === 'y' && c.fdir === -1));
});

test('bloom everywhere: 12 viewports × 3 seeds × whole rounds (sprout / peek / hide / play / mismatch / hint / cheer, incl. impatient re-taps while petals move) → hop ≥ 0 always, apex ≤ hopMax and ≤ 0.04·h, every hop lands at exactly 0, one land per hop, one clack per fold from open (none when a tap catches it), 0 ≤ open ≤ 1.12, 0 ≤ droop ≤ 1, squash −0.12..1, 0 ≤ grow ≤ 1.12; hopH() is a parabola', () => {
  let launches = 0, landsN = 0, worst = 0, bad = 0, deals = 0, clacks = 0, folds = 0, bubbles = 0, yawns = 0, claps = 0, caught = 0, landBack = 0, shakes = 0;
  for (const v of VIEWPORTS) for (let s = 1; s <= 3; s++) {
    const w = mkWorld({ vp: v, seed: s, age: 4, config: { hintAfterStreak: 2 } });
    roundOf(w, 'shapes', 3);
    const orig = w._launch.bind(w);
    // a re-launch mid-air replaces the hop (it counts as its landing when the replaced hop was audible)
    w._launch = function (c, apexK, T, kick, dir, kind, sq, silent) { if (!silent) launches++; if (c._air && !c._air.silent) landsN++; if (kind === 'over') yawns++; if (kind === 'cheer') claps++; return orig(c, apexK, T, kick, dir, kind, sq, silent); };
    const origLand = w._land.bind(w);
    w._land = function (c) { const silent = c._air.silent, n0 = w.events.length; origLand(c); const got = w.events.slice(n0).some(e => e.type === 'land' && e.id === c.id);
      if (c.hop !== 0 || c._air || got === silent) bad++; };
    const origT = w._target.bind(w);
    w._target = function (c, v, k) { if (v === 0 && c.openT === 1 && Math.max(c.open, c._omax || 0) >= 0.1) folds++; if (v === 1 && c.openT !== 1 && c._lid === 'fold' && c._fold) caught++; return origT(c, v, k); };
    const chk = () => {
      for (const e of w.events) {
        if (e.type === 'land') { if (e.kind === 'deal') { deals++; continue; } if (e.kind === 'back') { landBack++; continue; } landsN++; }
        if (e.type === 'clack') clacks++;
        if (e.type === 'shake') shakes++;
        if (e.type === 'bubbles') bubbles++;
      }
      w.events.length = 0;
      for (const c of w.cards) {
        if (c.hop < 0 || !Number.isFinite(c.hop) || c.hop > c.hopMax + 1e-9 || c.open < 0 || c.open > CFG.openMax + 1e-9 || c.droop < 0 || c.droop > 1 ||
          c.squash < CFG.squashMin - 1e-9 || c.squash > 1 || c.grow < 0 || c.grow > CFG.growMax + 1e-9 || !Number.isFinite(c.open + c.squash + c.swing + c.grow + c.dealRot)) bad++;
        worst = Math.max(worst, c.hop / c.h);
      }
    };
    let n = 0; while (w.phase !== 'play' && n++ < 4000) { w.update(H); chk(); }
    assert.strictEqual(w.phase, 'play', v.name + ' reached play');
    for (let k = 0; k < 2; k++) { const [a, b] = twoDifferent(w); tap(w, a); run(w, 0.1, chk); tap(w, b); run(w, CFG.mismatchShowByAge[4] + 0.6, chk); }
    const [a, b] = twoDifferent(w); tap(w, a); run(w, 0.3, chk); tap(w, b); run(w, 0.25, chk); const third = downCards(w).find(x => x !== a && x !== b);
    if (third) { run(w, 1.2, chk); tap(w, third); run(w, 0.1, chk); tap(w, a); } run(w, 2.5, chk);   // the fast reset, then a re-tap on a folding flower
    let g = 0;
    while (w.state === 'round' && g++ < 4000) {
      if (w.phase === 'play' && w.open.length === 1) { const o = w.cardById(w.open[0]); const p = pairOf(w, o.key).find(c => c !== o); if (p.state === 'down') tap(w, p); }
      else if (w.phase === 'play' && !w.open.length) { const d = downCards(w); if (d.length) { const p = pairOf(w, d[0].key); tap(w, p[0]); tap(w, p[1]); } }
      w.update(H); chk();
    }
    assert.ok(g < 4000, v.name + ' round finished');
    run(w, 0.6, chk);
    for (const c of w.cards) if (c.hop !== 0 || c._air) bad++;
  }
  console.log('      ' + launches + ' hops · ' + landsN + ' landings (+ re-launches) · ' + clacks + ' clacks / ' + folds + ' folds (' + shakes + ' shakes, ' + caught + ' caught by a re-tap) · ' + bubbles + ' straw sprays / ' + yawns + ' settles + ' + claps + ' claps · ' + deals + ' pop-ups · highest hop ' + worst.toFixed(3) + '·h');
  assert.strictEqual(bad, 0, 'bad values'); assert.strictEqual(landsN, launches, 'one land per hop (or replaced by a re-launch)');
  assert.strictEqual(landBack, 0, 'no land {back}'); assert.strictEqual(clacks, folds - caught, 'every fold from open ends in one clack unless a tap re-opens it');
  assert.ok(bubbles <= yawns + claps && bubbles > 0.8 * (yawns + claps), 'straw spray per open / clap');
  assert.strictEqual(shakes, clacks, 'every clack (the doors slam shut) starts exactly one wobble');
  assert.ok(worst <= Math.max(CFG.hopOver, CFG.hopSmall) + 1e-9 && worst > 0.025, 'apex ' + worst);
  const a = { h0: 5, v0: 100, g: 1000 };
  assert.strictEqual(FD.World.hopH(a, 0), 5); assert.ok(Math.abs(FD.World.hopH(a, 0.1) - 10) < 1e-9); assert.strictEqual(FD.World.floatH, FD.World.hopH, 'old name');
  let prev = 5; for (let t = 0.002; t <= 0.3; t += 0.002) { const y = FD.World.hopH(a, t); assert.ok(y >= 0); if (t > 0.1 + 1e-9) assert.ok(y <= prev + 1e-9); else assert.ok(y >= prev - 1e-9); prev = y; }
  assert.strictEqual(FD.World.hopH(a, 0.3), 0);
});

test('no idle bob: c.bob and _pbob stay 0 on every card through scroll / deal / peek / hide / play (the card stands on its shelf); frozen old cards 0; CONFIG has no bobAmp', () => {
  const w = mkWorld({ seed: 3 }); roundOf(w, 'colors', 2);
  assert.strictEqual(CFG.bobAmp, undefined); assert.strictEqual(CFG.bobPeriod, undefined);
  let bad = 0; const chk = () => { for (const c of w.cards) if (c.bob !== 0 || c._pbob !== 0) bad++; };
  let n = 0; while (w.phase !== 'play' && n++ < 4000) { w.update(H); chk(); }
  run(w, 5, chk); assert.strictEqual(bad, 0, 'bob');
  for (const c of w.cards) assert.ok(c.hop === 0 && c.deal === 1 && c.grow === 1 && c.dealX === 0 && c.dealY === 0 && c.dealRot === 0, 'at rest on the branch');
  const d = downCards(w)[0]; assert.strictEqual(w._hit(d.x, d.y - d.h / 2 - 8), d); assert.strictEqual(w._hit(d.x, d.y + d.h / 2 + 8), d);
  solveRound(w); n = 0; while (!(w.phase === 'scroll' && w.prevBuilding) && n++ < 4000) w.update(H);
  assert.ok(w.prevBuilding && w.prevBuilding.cards.every(f => f.bob === 0 && f._pbob === 0 && f.deal === 1 && f.grow === 1 && f.droop === 0 && f.dealX === 0), 'frozen cards: bob 0, grown');
});

test('rock on the base: kicked at the LANDING (never at the launch) about the pivot: settle touchdown 0.2 rad/s (sign by slot parity); the clack starts the wobble (swing velocity set to dir·0.07·18 rad/s, the other way); without a shake (shakeAmp 0) the clack kicks 0.72 the other way; ω 9 ζ 0.25 → ≈ 1.4 Hz, |swing| ≤ 0.08, decays; no breeze; hit test on the unrotated rect at rest', () => {
  const w = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999 } }); roundOf(w, 'animals', 3); untilPhase(w, 'play'); run(w, 4); ev(w);
  w.wind = 16;
  for (const c of w.cards) { c.swing = 0; c.vswing = 0; }
  run(w, 1); assert.ok(w.cards.every(c => c.swing === 0), 'no breeze torque (wind 16)');
  const [a, b] = twoDifferent(w), sg = a.slot % 2 ? 1 : -1;
  tap(w, a);
  assert.strictEqual(a.vswing, 0, 'no kick at the tap');
  let kick = null, n = 0;
  while (kick === null && n++ < 200) { w.update(H); if (ev(w).some(e => e.type === 'land' && e.id === a.id)) kick = a.vswing; }
  assert.ok(Math.abs(kick - sg * CFG.swingKick) < 0.02, 'kick at the landing ' + kick);
  let peak = 0, zc = [], prev = a.swing, maxAbs = 0;
  run(w, 4, () => { peak = Math.max(peak, Math.abs(a.swing)); maxAbs = Math.max(maxAbs, ...w.cards.map(c => Math.abs(c.swing)));
    if (prev * a.swing < 0) zc.push(w.time); prev = a.swing; });
  assert.ok(peak > 0.012 && peak <= 0.03, 'peak ' + peak); assert.ok(maxAbs <= CFG.swingMax + 1e-12, 'clamp');
  const period = 2 * (zc[zc.length - 1] - zc[0]) / (zc.length - 1);
  assert.ok(Math.abs(period - 2 * Math.PI / (9 * Math.sqrt(1 - 0.25 * 0.25))) < 0.04, 'period ' + period);
  a.swing = 0.06; a.vswing = 0; let late = 0; run(w, 3); run(w, 1, () => { late = Math.max(late, Math.abs(a.swing)); }); assert.ok(late < 0.003, 'decays ' + late);
  tap(w, b); n = 0; while (!(a.state === 'down' && a._lid === 'fold') && n++ < 1000) w.update(H);
  assert.ok(!ev(w).some(e => e.type === 'shake'), 'no wobble while the doors swing shut');
  let kb = null; n = 0; while (kb === null && n++ < 200) { w.update(H); const E = ev(w); if (E.some(e => e.type === 'clack' && e.id === a.id)) { kb = a.vswing; assert.ok(E.some(e => e.type === 'shake' && e.id === a.id), 'the wobble starts at the clack'); } }
  assert.ok(kb !== null && Math.abs(kb + sg * CFG.shakeAmp * CFG.shakeOmega) < 0.2, 'the wobble velocity is SET at the clack (no extra kick) ' + kb);
  // shakeAmp 0: Bin's plain fold (clack kick 0.72 the other way)
  const w0 = mkWorld({ config: { hintAfterStreak: 99, idleTime: 999, shakeAmp: 0 } }); roundOf(w0, 'animals', 3); untilPhase(w0, 'play'); run(w0, 4); ev(w0);
  const [a0, b0] = twoDifferent(w0), sg0 = a0.slot % 2 ? 1 : -1; tap(w0, a0); run(w0, 0.4); tap(w0, b0);
  n = 0; while (!(a0.state === 'down' && a0._lid === 'fold') && n++ < 1000) w0.update(H);
  assert.ok(!ev(w0).some(e => e.type === 'shake' && e.id === a0.id), 'no shake with shakeAmp 0');
  a0.swing = 0; a0.vswing = 0;
  let kb0 = null; n = 0; while (kb0 === null && n++ < 200) { w0.update(H); if (ev(w0).some(e => e.type === 'clack' && e.id === a0.id)) kb0 = a0.vswing; }
  assert.ok(kb0 !== null && Math.abs(kb0 + sg0 * CFG.swingKickBack) < 0.06, 'fold kick ' + kb0);
  assert.ok([CFG.swingKick, CFG.swingKickBack, CFG.swingKickWave, CFG.swingCheer].every(k => k <= 0.75) && CFG.swingMax === 0.08, 'kicks ≤ 0.75, swing ≤ 0.08');
  const c = downCards(w)[0], bx = FD.World.leafBounds(c, 0.06, 20);
  assert.ok(bx.y < c.y - c.h / 2 - 19 && bx.x + bx.w > c.x + c.w / 2 && bx.y + bx.h <= c.py - 20 + 1e-6 + Math.sin(0.06) * c.w / 2, 'bounds (clockwise: the top leans right)');
  c.swing = 0.06; assert.strictEqual(w._hit(c.x + c.w / 2 + 8, c.y), c);
});

test('sway at play start: the pop-up sway (|dealRot| ≤ 0.18) and the peek / hide waves (the hide wave = one gentle 0.04 rad shake per globe) never reach the 0.08 clamp; hops never reach the HUD / bubble (12 viewports × 4 seeds)', () => {
  let worst = 0, worstRot = 0, hopBad = 0, hops = 0, waveShakes = 0, waveBad = 0, globes = 0;
  for (const v of VIEWPORTS) for (let s = 1; s <= 4; s++) {
    const w = mkWorld({ vp: v, seed: s, age: 6 }); w.wind = 16;
    roundOf(w, 'add', s % 4);
    const L = w.layout;
    const chk = () => { for (const e of w.events) if (e.type === 'shake') { waveShakes++; if (e.amp !== CFG.shakeAmpWave) waveBad++; } w.events.length = 0;
      for (const c of w.cards) { worst = Math.max(worst, Math.abs(c.swing)); worstRot = Math.max(worstRot, Math.abs(c.dealRot)); if (c.hop > 0) { hops++;
      const r = FD.World.leafBounds(c, 0, c.hop); if (rectsOverlap(r, L.hud) || rectsOverlap(r, L.bubble) || r.y < L.safe.y) hopBad++; } } };
    let n = 0; while (w.phase !== 'play' && n++ < 4000) { w.update(H); chk(); }
    assert.strictEqual(w.phase, 'play');
    run(w, 1, chk); globes += w.cards.length;
  }
  assert.strictEqual(waveShakes, globes, 'the hide wave: every globe gives one gentle shake'); assert.strictEqual(waveBad, 0, 'wave shake amp ' + CFG.shakeAmpWave);
  console.log('      largest sway from sprout + peek + hide: ' + worst.toFixed(3) + ' rad · sprout sway ' + worstRot.toFixed(3) + ' · ' + hops + ' hop samples');
  assert.ok(worst < CFG.swingMax - 0.005, 'clamp reached ' + worst);
  assert.ok(worstRot <= CFG.dealRot0 + 1e-9 && worstRot > 0.17, 'sprout sway ' + worstRot);
  assert.strictEqual(hopBad, 0, 'a hopping flower touched the HUD / bubble');
  assert.strictEqual(CFG.swingKickWave, 0.15); assert.strictEqual(CFG.swingKick, 0.2);
});

test('the sprout: after every scroll (also the first round after the intro) phase deal — the buds wait unseen (grow 0, deal 0, no offsets), sprout in a seeded order (dealStart {order}, never plain slot order) every 0.09 s (deal {i, id, x0 = x1, y0 = y1, T, vt 0}); c.grow springs (ω 11, ζ 0.59) up with an overshoot ≤ 1.12, deal = min(1, grow), dealX = dealY = 0; dealRot starts ±0.18 (seeded) and decays; land {kind:"deal", hard:false} when grow first ≥ 0.98; closed during the sprout; taps ignored; peek 0.25 s after the last bud has grown; 8 buds all grown by 1.6 s (12 viewports)', () => {
  const rows = [], orders = new Set();
  for (const v of VIEWPORTS) for (const [topic, ri, age, pairs] of [['colors', 0, 4, 0], ['shapes', 3, 6, 4], ['add', 3, 7, 0]]) {
    const w = mkWorld({ vp: v, age, config: pairs ? { pairsByAge: { [age]: [pairs, pairs, pairs, pairs] } } : {} }); roundOf(w, topic, ri); ev(w);
    const L = w.layout, F = w.dealFrom, tag = v.name + ' ' + topic;
    assert.ok(Math.abs(F.x - (L.baoShoulder.x + 0.22 * L.bao.h)) < 1e-9 && Math.abs(F.y - (L.baoShoulder.y + 0.06 * L.bao.h)) < 1e-9, tag + ' dealFrom kept');
    assert.ok(w.cards.every(c => c.deal === 0 && c.grow === 0 && c.dealX === 0 && c.dealY === 0 && c.dealRot === 0), tag + ' buds unseen during the scroll');
    untilPhase(w, 'deal'); const t0 = w.time, n = w.cards.length;
    const E0 = ev(w); const ds = E0.find(e => e.type === 'dealStart'); assert.ok(ds && ds.n === n && ds.x === F.x && ds.y === F.y, tag + ' dealStart');
    assert.deepStrictEqual(ds.order.slice().sort((p, q) => p - q), [...Array(n).keys()], tag + ' order = a permutation of the slots');
    assert.ok(ds.order.some((s, i) => i > 0 && s < ds.order[i - 1]), tag + ' not plain left-to-right'); orders.add(ds.order.join());
    const launch = {}, landT = {}, S = {}, deals = [], landsE = [];
    let peekT = null, guard = 0, flips = 0;
    while (peekT === null && guard++ < 3000) {
      w.update(H);
      for (const e of ev(w)) {
        if (e.type === 'deal') { deals.push(e); launch[e.id] = w.time; const c = w.cardById(e.id); assert.ok(Math.abs(Math.abs(c.dealRot) - CFG.dealRot0) < 0.01 && Math.abs(c.dealRot0) === CFG.dealRot0 && Math.sign(c.dealRot0) === Math.sign(c.dealRot), tag + ' sway starts at ±0.18 (c.dealRot0)'); }
        if (e.type === 'land') { landsE.push(e); landT[e.id] = w.time; const c = w.cardById(e.id); assert.ok(c.grow >= CFG.growLand && c._pgrow < CFG.growLand, tag + ' land when grow first ≥ 0.98'); assert.strictEqual(c.deal, 1); }
        if (e.type === 'peek') peekT = w.time;
        if (e.type === 'flip' || e.type === 'tap' || e.type === 'bubbles') flips++;
      }
      for (const c of w.cards) {
        assert.ok(c.dealX === 0 && c.dealY === 0, tag + ' grows in place');
        if (launch[c.id] !== undefined) (S[c.id] = S[c.id] || []).push({ g: c.grow, d: c.deal, r: c.dealRot, t: w.time - launch[c.id] });
        else assert.ok(c.grow === 0 && c.deal === 0, tag + ' unseen until it sprouts');
        if (landT[c.id] === undefined && launch[c.id] !== undefined) assert.ok(Math.abs(c.deal - Math.max(0.001, Math.min(1, c.grow))) < 1e-9, tag + ' deal = min(1, grow)');
        if (w.phase === 'deal') assert.strictEqual(c.open, 0, tag + ' closed during the sprout');
      }
      if (w.phase === 'deal') { const c = w.cards[guard % n]; assert.strictEqual(w.pointerDown(c.x, c.y), null, tag + ' no taps during the sprout'); w.pointerUp(); }
    }
    assert.strictEqual(flips, 0);
    assert.deepStrictEqual(deals.map(e => w.cardById(e.id).slot), ds.order, tag + ' sprout order');
    let lastLand = 0;
    for (const c of w.cards) {
      const e = deals.find(q => q.id === c.id), s = S[c.id], k = ds.order.indexOf(c.slot);
      assert.ok(Math.abs(launch[c.id] - t0 - k * CFG.dealStagger) < H + 1e-9, tag + ' a sprout every 0.09 s');
      assert.ok(e.x0 === c.x && e.x1 === c.x && e.y0 === c.y && e.y1 === c.y && e.i === w.cards.indexOf(c) && e.vt === 0, tag + ' deal event');
      const T = landT[c.id] - launch[c.id]; assert.ok(Math.abs(T - e.T) < 2 * H + 1e-6 && T > 0.18 && T < 0.32, tag + ' grows in ' + T);
      lastLand = Math.max(lastLand, landT[c.id]);
      // the grow spring: rises steadily to one peak (≤ 1.12), then settles; the sway decays
      const gs = s.map(p => p.g), pk = Math.max(...gs), ip = gs.indexOf(pk);
      assert.ok(pk > 1.05 && pk <= 1.12, tag + ' overshoot ' + pk);
      for (let i = 1; i <= ip; i++) assert.ok(gs[i] >= gs[i - 1] - 1e-12, tag + ' grows steadily');
      assert.ok(s.every(p => Math.abs(p.r) <= CFG.dealRot0 + 1e-9), tag + ' |sway| ≤ 0.18');
      const zc = s.filter((p, i) => i > 0 && p.r * s[i - 1].r < 0).length; assert.ok(zc >= 1, tag + ' sways to the other side');
    }
    const dl = landsE.filter(e => e.kind === 'deal');
    assert.strictEqual(dl.length, n); assert.ok(dl.every(e => e.hard === false && e.x === w.cardById(e.id).px && e.y === w.cardById(e.id).py), tag + ' land {deal, soft}');
    assert.ok(Math.abs(peekT - lastLand - CFG.dealPeekDelay) < 2 * H + 1e-9, tag + ' peek 0.25 s later');
    if (n <= 8) assert.ok(lastLand - t0 <= 1.6, tag + ' all grown by 1.6 s ' + (lastLand - t0));
    assert.ok(peekT - t0 <= CFG.dealStagger * (n - 1) + 0.32 + CFG.dealPeekDelay + 2 * H, tag + ' whole sprout ' + (peekT - t0));
    // it settles: |grow − 1| < 1 % from 0.6 s after its sprout; the sway is gone 1.5 s after it
    run(w, 1.6); for (const c of w.cards) { assert.ok(Math.abs(c.grow - 1) < 0.01, tag + ' settled ' + c.grow); assert.ok(Math.abs(c.dealRot) < 0.01, tag + ' sway decays ' + c.dealRot); }
    if (v === VIEWPORTS[8] || v === VIEWPORTS[2]) rows.push(v.name + ' ' + topic + ' ' + n + ' buds: last grown ' + (lastLand - t0).toFixed(2) + ' s');
  }
  for (let sd = 1; sd <= 12; sd++) { const wo = mkWorld({ seed: sd, age: 6 }); roundOf(wo, 'shapes', 3); untilPhase(wo, 'deal'); orders.add(wo.dealOrder.join()); }
  assert.ok(orders.size >= 10, 'the order varies between rounds ' + orders.size);
  const GC = FD.World.growCurve(); assert.ok(GC.peak > 1.05 && GC.peak <= 1.12 && GC.t > 0.2 && GC.t < 0.3 && GC.settle < 0.65, 'growCurve ' + JSON.stringify(GC));
  assert.strictEqual(GC.at(0), 0); assert.ok(Math.abs(GC.at(2) - 1) < 1e-3);
  // deterministic: the same round seed gives the same order
  const wa = mkWorld({ seed: 9 }), wb = mkWorld({ seed: 9 }); roundOf(wa, 'colors', 2); roundOf(wb, 'colors', 2); untilPhase(wa, 'deal'); untilPhase(wb, 'deal');
  assert.deepStrictEqual(wa.dealOrder, wb.dealOrder);
  // a new session: intro → scroll → dealStart → deal × n → peek → hide → play
  const ws = new FD.World({ seed: 5, age: 4, config: { surpriseTypes: [] } }); ws.setViewport(1280, 720, null); ws.newSession();
  const order = []; let g = 0; while (ws.phase !== 'play' && g++ < 4000) { ws.update(H); for (const e of ws.drainEvents()) order.push(e.type); }
  const o = order.filter(t => ['scroll', 'round', 'dealStart', 'deal', 'peek', 'hide', 'play'].includes(t));
  assert.deepStrictEqual(o.slice(0, 3), ['scroll', 'round', 'dealStart']); assert.ok(o.indexOf('peek') > o.lastIndexOf('deal') && o.slice(-2).join() === 'hide,play', o.join());
  console.log('      ' + rows.join(' · '));
});

test('resize mid-sprout: every bud is at rest at once (grow = deal = 1, no sway, partners too; no more deal / land events); the peek follows 0.25 s later; buds still waiting during a scroll follow the layout', () => {
  const w = mkWorld(); roundOf(w, 'shapes', 3); untilPhase(w, 'deal'); run(w, 0.15); ev(w);
  assert.ok(w.cards.some(c => c.deal > 0 && c.deal < 1) && w.cards.some(c => c.deal === 0), 'mid-sprout');
  const v = VIEWPORTS[3]; w.setViewport(v.W, v.H, v.ins); const tR = w.time;
  assert.ok(Math.abs(w.dealFrom.x - (w.layout.baoShoulder.x + 0.22 * w.layout.bao.h)) < 1e-9, 'deck re-placed');
  const g = w.layout.grid;
  for (const c of w.cards) {
    assert.ok(c.deal === 1 && c._pdeal === 1 && c.grow === 1 && c._pgrow === 1 && c.dealX === 0 && c.dealY === 0 && c.dealRot === 0 && c._pdealX === 0 && c._pdealY === 0 && c._pdealRot === 0 && !c._dl, 'snapped');
    assert.strictEqual(c.x, g.slots[c.slot].x);
  }
  let peekT = null, bad = 0, n = 0;
  while (peekT === null && n++ < 400) { w.update(H); for (const e of ev(w)) { if (e.type === 'peek') peekT = w.time; if (e.type === 'deal' || (e.type === 'land' && e.kind === 'deal')) bad++; } for (const c of w.cards) if (c.grow !== 1) bad++; }
  assert.strictEqual(bad, 0); assert.ok(Math.abs(peekT - tR - FD.CONFIG.dealPeekDelay) < 2 * H + 1e-9, 'peek ' + (peekT - tR));
  untilPhase(w, 'play'); baoOk(w, 'after the resize');
  const w2 = mkWorld(); roundOf(w2, 'colors', 1); run(w2, 0.5); w2.setViewport(720, 960, null);
  const g2 = w2.layout.grid;
  assert.ok(w2.cards.every(c => c.deal === 0 && c.grow === 0 && c.dealX === 0 && c.dealY === 0 && c.x === g2.slots[c.slot].x), 'waiting buds after a scroll resize');
  untilPhase(w2, 'play');
});

test('match: check at open ≥ 0.95 → match event (homes: animal + home); after 0.25 s the amber glow lights (0.4 s), both ferns unfurl out of the ledge at the stone\'s lower right (bloom {id, x, y}, spring peak ≈ 1.2), the faces hop twice (12 px); stones stay turned + matched', () => {
  const w = mkWorld(); roundOf(w, 'homes', 2); untilPhase(w, 'play'); ev(w);
  const [a, b] = pairOf(w, w.cards[0].key);
  tap(w, a); tap(w, b);
  let matchT = null, blooms = [], maxB = 0, ups = 0, prevB = 0, maxBo = 0, lit = null, n = 0;
  const t0 = w.time;
  while (n++ < 240) {
    w.update(H);
    for (const e of ev(w)) {
      if (e.type === 'match') { matchT = w.time; assert.strictEqual(e.key, a.key); assert.strictEqual(e.found, 1); assert.strictEqual(e.pairs, w.pairs);
        assert.ok(a.open >= 0.95 && b.open >= 0.95); const an = [a, b].find(x => x.face.kind === 'animal'), fo = [a, b].find(x => x.face.kind === 'home');
        assert.strictEqual(e.animal, an.face.value); assert.strictEqual(e.home, FD.SEA_HOMES[an.face.value]); assert.strictEqual(e.nameKind, 'animal');
        assert.strictEqual(e.key, 'h:' + an.face.value); assert.strictEqual(fo.face.animal, an.face.value); assert.strictEqual(e.food, undefined); }
      if (e.type === 'bloom') {
        blooms.push([e.id, w.time - matchT]);
        const c = w.cardById(e.id);
        assert.ok(Math.abs(e.x - (c.px + CFG.bloomDx * c.w)) < 1e-6 && Math.abs(e.y - c.py) < 1e-6, 'on the ledge at the lower right');
        assert.ok(e.x < c.x + c.w / 2 + 1e-6 && e.x > c.x && Math.abs(e.y - (c.y + c.h / 2)) < 1e-9, 'beside the stone, on the ledge top');
      }
    }
    maxB = Math.max(maxB, a.bloom, b.bloom); maxBo = Math.max(maxBo, a.bounce);
    if (a.bounce < prevB && prevB > 6 && a._pbounce <= prevB && !a._wasDown) { ups++; a._wasDown = true; } if (a.bounce > prevB) a._wasDown = false; prevB = a.bounce;
    if (lit === null && a.light >= 0.999) lit = w.time - matchT;
  }
  assert.ok(matchT !== null && matchT - t0 <= 0.25);
  assert.strictEqual(w.phase, 'play');
  assert.ok(Math.abs(lit - (0.25 + 0.4)) < 0.03, 'sunbeam ' + lit);
  assert.deepStrictEqual(blooms.map(x => x[0]).sort(), [a.id, b.id].sort()); assert.ok(blooms.every(x => x[1] >= 0.29 && x[1] <= 0.47), 'pops ' + blooms);
  assert.ok(maxB > 1.15 && maxB <= 1.21, 'bloom peak ' + maxB); assert.ok(Math.abs(a.bloom - 1) < 0.03);
  assert.strictEqual(ups, 2, 'two hops'); assert.ok(Math.abs(maxBo - 12) < 0.5, 'hop ' + maxBo); assert.strictEqual(a.bounce, 0);
  assert.strictEqual(a.state, 'matched'); assert.strictEqual(b.state, 'matched'); assert.ok(a.open > 0.98 && a.light === 1);
  assert.strictEqual(w.cards.length, 2 * w.pairs, 'matched stones stay'); assert.strictEqual(w.rewards.length, 0, 'no rewards');
});

test('mismatch: both hatches stay open 1.6 s (ages 3–4: 1.8 s), then in the last 0.45 s droop (doors sag: c.droop → 1 in ≈ 0.15 s, ≤ 1) and shiver (wiggle ±0.05 rad at 12 Hz) together, then swing shut (droop back to 0) and clack; streak; the third-tap fast reset', () => {
  for (const [age, show] of [[5, CFG.mismatchShow], [4, CFG.mismatchShowByAge[4]], [3, CFG.mismatchShowByAge[3]]]) {
    const w = mkWorld({ age }); roundOf(w, 'animals', 3); untilPhase(w, 'play'); ev(w);
    const [a, b] = twoDifferent(w);
    tap(w, a); tap(w, b);
    let misT = null, downT = null, clackT = null, maxRot = 0, signs = 0, prev = 0, n = 0, wigFrom = null, wigTo = null, earlyWig = 0, earlyDroop = 0, droopFrom = null, droop90 = null, maxDroop = 0, droopAtClack = null;
    while (n++ < 900 && clackT === null) {
      w.update(H);
      for (const e of ev(w)) {
        if (e.type === 'mismatch') { misT = w.time; assert.strictEqual(e.streak, 1); assert.strictEqual(e.nameValueA, a.nameValue); assert.strictEqual(e.nameValueB, b.nameValue); assert.strictEqual(w.phase, 'resolve'); }
        if (e.type === 'clack' && e.id === a.id) { clackT = w.time; droopAtClack = a.droop; }
      }
      if (misT !== null) {
        if (Math.abs(a.wiggle) > 0) { if (wigFrom === null) wigFrom = w.time; wigTo = w.time; }
        maxRot = Math.max(maxRot, Math.abs(a.wiggle)); if (a.wiggle * prev < 0) signs++; prev = a.wiggle || prev;
        assert.strictEqual(a.rot, 0, 'the clam box itself does not rotate (the shiver is c.wiggle)');
        assert.strictEqual(a.wiggle, b.wiggle, 'both shiver together');
        if (downT === null && w.time - misT < show - CFG.shiverTime - 0.02) { earlyWig = Math.max(earlyWig, Math.abs(a.wiggle)); earlyDroop = Math.max(earlyDroop, a.droop); }
        assert.strictEqual(a.droop, b.droop, 'both droop together'); assert.ok(a.droop >= 0 && a.droop <= 1);
        if (a.droop > 0 && droopFrom === null) droopFrom = w.time; if (droop90 === null && a.droop >= 0.9) droop90 = w.time; maxDroop = Math.max(maxDroop, a.droop);
      }
      if (misT !== null && a.state === 'down' && downT === null) downT = w.time;
    }
    assert.ok(Math.abs(downT - misT - show) < 0.02, 'show ' + (downT - misT));
    assert.strictEqual(earlyWig, 0, 'still at first: the child looks at both pictures');
    assert.ok(Math.abs(wigFrom - (downT - CFG.shiverTime)) < 0.02 && Math.abs(wigTo - downT) < 0.03, 'shiver in the last 0.45 s ' + (wigFrom - misT).toFixed(2) + '–' + (wigTo - misT).toFixed(2));
    assert.ok(maxRot > CFG.shiverAmp - 0.005 && maxRot <= CFG.shiverAmp + 1e-4, 'wiggle ' + maxRot); assert.ok(signs >= 8 && signs <= 12, 'shivers ' + signs);
    assert.strictEqual(earlyDroop, 0, 'no droop at first');
    assert.ok(Math.abs(droopFrom - (downT - CFG.shiverTime)) < 0.02, 'droops with the shiver'); assert.ok(droop90 - droopFrom < 0.2, 'droop ≈ 1 in ≈ 0.15 s ' + (droop90 - droopFrom));
    assert.ok(maxDroop > 0.98 && maxDroop <= 1, 'droop ' + maxDroop); assert.ok(droopAtClack < 0.3, 'droop goes back while folding ' + droopAtClack);
    assert.ok(clackT - downT > 0.15 && clackT - downT < 0.26, 'the doors swing shut and clack ' + (clackT - downT));
    assert.strictEqual(w.phase, 'play'); assert.strictEqual(w.mismatches, 1);
  }
  const w = mkWorld({ age: 4 }); roundOf(w, 'animals', 3); untilPhase(w, 'play'); ev(w);
  const [a, b] = twoDifferent(w);
  tap(w, a); tap(w, b); run(w, 0.4); ev(w);
  assert.strictEqual(w.phase, 'resolve');
  const c = downCards(w).find(x => x.id !== a.id && x.id !== b.id);
  assert.strictEqual(tap(w, c), null, 'faces shown < thirdTapAfter: the third tap waits');
  run(w, CFG.thirdTapAfter - 0.4 + 0.3); ev(w);
  assert.strictEqual(tap(w, c), c.id);
  const E = ev(w);
  assert.strictEqual(a.state, 'down'); assert.strictEqual(b.state, 'down'); assert.strictEqual(c.state, 'up'); assert.strictEqual(a._lid, 'fold', 'the flowers fold at once'); assert.strictEqual(a._droopT, 0, 'no droop on a fast reset');
  assert.ok(E.some(e => e.type === 'flip' && e.id === c.id)); assert.ok(!E.some(e => e.type === 'mismatch'), 'counted once');
  assert.strictEqual(w.mismatches, 1); assert.deepStrictEqual(w.open, [c.id]);
  const w2 = mkWorld({ age: 4 }); roundOf(w2, 'animals', 3); untilPhase(w2, 'play'); ev(w2);
  const [a2, b2] = twoDifferent(w2); tap(w2, a2); tap(w2, b2);
  const c2 = downCards(w2).find(x => x !== a2 && x !== b2); assert.strictEqual(tap(w2, c2), null);
  run(w2, 0.4); assert.strictEqual(w2.mismatches, 1); assert.ok(ev(w2).some(e => e.type === 'mismatch')); assert.strictEqual(c2.state, 'down');
  const w3 = mkWorld({ age: 4 }); roundOf(w3, 'animals', 3); untilPhase(w3, 'play');
  const p3 = pairOf(w3, w3.cards[0].key); tap(w3, p3[0]); tap(w3, p3[1]);
  const o3 = downCards(w3)[0]; assert.strictEqual(tap(w3, o3), null); run(w3, 2.2); assert.strictEqual(p3[0].state, 'matched'); assert.strictEqual(w3.found, 1);
});

test('taps: only in play / mismatch resolve; matched → tap; misses → null; just after a match opens wait; hit rect +10 px, nearest wins', () => {
  const w = mkWorld(); roundOf(w, 'animals', 2);
  const c0 = w.cards[0];
  assert.strictEqual(w.pointerDown(c0.hx, c0.hy), null, 'not during the scroll');
  untilPhase(w, 'peek'); assert.strictEqual(w.pointerDown(c0.x, c0.y), null, 'not during the peek');
  untilPhase(w, 'play'); ev(w);
  const g = w.layout.grid;
  assert.strictEqual(w.pointerDown(c0.x + g.cw / 2 + 7, c0.y), c0.id); ev(w);
  assert.strictEqual(w.pointerDown(w.layout.W - 2, w.layout.H / 2), null);
  const [a, b] = pairOf(w, c0.key);
  const other = downCards(w).find(c => c.key !== c0.key);
  tap(w, b); waitOpen(w, a); waitOpen(w, b); w.update(H); ev(w);
  assert.strictEqual(w.phase, 'resolve');
  assert.strictEqual(tap(w, other), null);
  assert.strictEqual(tap(w, a), a.id, 'tap on a matched leaf speaks'); assert.strictEqual(ev(w)[0].type, 'tap');
  run(w, 0.5); assert.strictEqual(w.phase, 'play'); assert.strictEqual(tap(w, other), other.id);
});

test('hints (with the old streak 3 / glow 2.5 config; the game uses 2 / 6 s): 3 mismatches in a row → hint {a, b} (glow 2.5 s + the shut clam\'s lid lifts to ≈ 0.22 and springs back, no bubbles, no hop); cooldown 6 s; manual hint(); idle nudges 12/30/57/87 s, hint from the 2nd', () => {
  const w = mkWorld({ age: 5, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w, 'animals', 3); untilPhase(w, 'play'); ev(w);
  const hints = [];
  for (let k = 0; k < 3; k++) {
    const [a, b] = twoDifferent(w); tap(w, a); tap(w, b); run(w, CFG.mismatchShow + 0.5);
    for (const e of ev(w)) if (e.type === 'hint') hints.push(e);
  }
  assert.strictEqual(hints.length, 1);
  const A = w.cardById(hints[0].a), B = w.cardById(hints[0].b);
  assert.strictEqual(A.key, B.key); assert.strictEqual(w.streak, 0);
  const w2 = mkWorld({ age: 5, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w2, 'animals', 3); untilPhase(w2, 'play'); run(w2, 1); ev(w2);
  assert.ok(w2.hint()); const he = ev(w2).find(e => e.type === 'hint'); const HA = w2.cardById(he.a);
  let maxO = 0, glowSeen = 0, t = 0, maxHop = 0, hb = 0;
  while (t < 3) { w2.update(H); t += H; maxO = Math.max(maxO, HA.open); glowSeen = Math.max(glowSeen, HA.glow); maxHop = Math.max(maxHop, HA.hop); hb += ev(w2).filter(e => (e.type === 'bubbles' || e.type === 'land') && e.id === HA.id).length; }
  assert.ok(maxO > 0.2 && maxO < 0.3, 'lid lift ' + maxO); assert.strictEqual(maxHop, 0, 'no hop'); assert.strictEqual(hb, 0, 'no bubbles / land'); assert.ok(glowSeen > 0.99); assert.strictEqual(HA.glow, 0); assert.ok(HA.open < 0.01);
  assert.strictEqual(HA.state, 'down');
  const w3 = mkWorld({ age: 5, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w3, 'animals', 3); untilPhase(w3, 'play'); ev(w3);
  const hs = [];
  for (let k = 0; k < 8; k++) { const [a, b] = twoDifferent(w3); tap(w3, a); tap(w3, b); run(w3, 1.4 + CFG.mismatchShow - 1); for (const e of ev(w3)) if (e.type === 'hint') hs.push(k); }
  assert.deepStrictEqual(hs, [2, 6], 'cooldown ' + hs);
  const w4 = mkWorld({ age: 4, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w4, 'colors', 2); untilPhase(w4, 'play'); ev(w4);
  const t0 = w4.time, idles = [], ih = [];
  run(w4, 90, () => { for (const e of w4.events) { if (e.type === 'idle') idles.push(+(w4.time - t0).toFixed(2)); if (e.type === 'hint' && e.idle) ih.push(w4.time - t0); } w4.events.length = 0; });
  assert.deepStrictEqual(idles.slice(0, 4).map(Math.round), [12, 30, 57, 87]);
  assert.ok(ih.length >= 2 && Math.round(ih[0]) === 30, 'idle hint from the 2nd nudge');
  const w5 = mkWorld({ age: 4, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w5, 'colors', 2); untilPhase(w5, 'play'); ev(w5);
  run(w5, 10); w5.pointerDown(w5.layout.W / 2, 2); run(w5, 10); assert.ok(!ev(w5).some(e => e.type === 'idle'));
});

test('stars: mismatches ≤ max(1, pairs − 1) → 3, ≤ 2·pairs → 2, else 1; Talk right → +1', () => {
  for (const [m, want] of [[0, 3], [3, 3], [4, 2], [8, 2], [9, 1]]) {
    const w = mkWorld({ age: 5, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w, 'animals', 3); untilPhase(w, 'play'); ev(w);
    assert.strictEqual(w.pairs, 4);
    for (let k = 0; k < m; k++) { const [a, b] = twoDifferent(w); tap(w, a); tap(w, b); run(w, CFG.mismatchShow + 0.5); }
    solveRound(w);
    const rd = ev(w).find(e => e.type === 'roundDone');
    assert.strictEqual(rd.mismatches, m); assert.strictEqual(rd.stars, want, m + ' mismatches');
  }
  const w = mkWorld({ age: 3 }); roundOf(w, 'animals', 0); untilPhase(w, 'play');
  const [a, b] = twoDifferent(w); tap(w, a); tap(w, b); run(w, 2.6); solveRound(w);
  assert.strictEqual(w.roundStars, 3);
});

test('cheer: 0.7 s after the last pair the barn cheers 1.2 s (cheer {x, y} at the top-band centre; each hatch\'s doors clap twice — open 1 → ≈ 0.6 → 1 → ≈ 0.6 → 1, a straw spray on the first re-open — and hops 0.04·h in a wave 0.06 s apart, rocked at each landing, ending matched-open; Toto somersaults) → roundDone 0.8 s → the next scroll', () => {
  const w = mkWorld({ age: 4, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w, 'colors', 2); untilPhase(w, 'play'); ev(w);
  const keys = [...new Set(w.cards.map(c => c.key))];
  let cheerE = null, cheerT = null, doneT = null, hopStart = {}, kickT = {}, n = 0, flips = 0, maxHop = {}, minOpen = {}, bub = {}, clacks = 0;
  for (const k of keys) { const p = pairOf(w, k); tap(w, p[0]); tap(w, p[1]); run(w, 0.7); }
  const vs = {}, po = {}, po2 = {}, dips = {};
  while (w.state !== 'roundDone' && n++ < 2000) {
    for (const c of w.cards) vs[c.id] = c.vswing;
    w.update(H);
    for (const e of ev(w)) { if (e.type === 'cheer') { cheerE = e; cheerT = w.time; } if (e.type === 'roundDone') doneT = w.time; if (e.type === 'backflip') flips++;
      if (e.type === 'bubbles' && cheerT !== null) bub[e.id] = (bub[e.id] || 0) + 1; if (e.type === 'clack' && cheerT !== null) clacks++; }
    if (cheerT !== null) for (const c of w.cards) {
      if (c.hop > 0 && hopStart[c.id] === undefined) hopStart[c.id] = w.time;
      maxHop[c.id] = Math.max(maxHop[c.id] || 0, c.hop); minOpen[c.id] = Math.min(minOpen[c.id] === undefined ? 9 : minOpen[c.id], c.open);
      if (po[c.id] !== undefined && po2[c.id] !== undefined && po[c.id] < po2[c.id] && po[c.id] <= c.open && po[c.id] < 0.8) (dips[c.id] = dips[c.id] || []).push(po[c.id]);
      po2[c.id] = po[c.id]; po[c.id] = c.open;
      if (kickT[c.id] === undefined && c.vswing - vs[c.id] > 0.1) kickT[c.id] = w.time;
    }
    if (w.phase === 'cheer') assert.ok(w.cheer >= 0 && w.cheer <= 1);
  }
  const B = w.layout.grid.building;
  assert.ok(cheerE && Math.abs(cheerE.x - (B.x + B.w / 2)) < 1e-6 && Math.abs(cheerE.y - (B.y - B.roofH / 2)) < 1e-6, 'top-band centre');
  assert.ok(Math.abs(doneT - cheerT - CFG.cheerTime) < 0.02, 'cheer 1.2 s');
  assert.strictEqual(flips, 1, 'one backflip'); assert.strictEqual(clacks, 0, 'a clap never slams shut');
  const order = w.cards.slice().sort((a, b) => a.slot - b.slot);
  for (let i = 1; i < order.length; i++) {
    const dh = hopStart[order[i].id] - hopStart[order[i - 1].id], dk = kickT[order[i].id] - kickT[order[i - 1].id];
    assert.ok(dh > 0.04 && dh < 0.08, 'hop wave'); assert.ok(dk > 0.04 && dk < 0.08, 'rock wave ' + dk);
  }
  for (const c of w.cards) {
    assert.ok(Math.abs(maxHop[c.id] - Math.min(CFG.hopSmall * c.h, c.hopMax)) < 0.4 && Math.abs(kickT[c.id] - hopStart[c.id] - CFG.airSmall) < 0.03, 'cheer hop ' + maxHop[c.id] + ' kick at the landing ' + (kickT[c.id] - hopStart[c.id]));
    assert.ok(minOpen[c.id] > 0.5 && minOpen[c.id] < 0.68, 'clap dip ' + minOpen[c.id]); assert.strictEqual(bub[c.id], 1, 'one straw spray per hatch');
    assert.strictEqual((dips[c.id] || []).length, CFG.cheerClaps, 'two claps ' + JSON.stringify(dips[c.id]));
    assert.ok(c.state === 'matched' && Math.abs(c.open - 1) < 0.02, 'ends matched-open ' + c.open);
  }
  const w2 = mkWorld({ age: 4, config: { hintAfterStreak: 3, hintGlowTime: 2.5 } }); roundOf(w2, 'colors', 2); untilPhase(w2, 'play'); ev(w2);
  const ks = [...new Set(w2.cards.map(c => c.key))];
  for (let i = 0; i < ks.length - 1; i++) { const p = pairOf(w2, ks[i]); tap(w2, p[0]); tap(w2, p[1]); run(w2, 0.7); }
  const pl = pairOf(w2, ks[ks.length - 1]); tap(w2, pl[0]); tap(w2, pl[1]); let mT = null, cT = null; n = 0;
  while (cT === null && n++ < 400) { w2.update(H); for (const e of ev(w2)) { if (e.type === 'match') mT = w2.time; if (e.type === 'cheer') cT = w2.time; } }
  assert.ok(Math.abs(cT - mT - CFG.matchCelebrate) < 0.02, 'celebrate ' + (cT - mT)); assert.strictEqual(w2.bao.mood, 'cheer');
  run(w2, CFG.cheerTime + CFG.roundDoneTime + 0.03); assert.strictEqual(w2.phase, 'scroll'); assert.strictEqual(w2.round, 3);
});

test('manta tow: on 12 viewports Toto leaps up to the kelp rope (ballistic g 980, 0.2 s), the SCREEN-FIXED manta lifts her to the tow height (paws ≥ hudH + 8 under the top, ≤ crest − 20 of both reefs; "low" tow just above her rock on tall portrait screens), glides right toward the incoming reef, dives, lets go at 0.8·T and she drops (ballistic) onto her new rock — on screen, under the HUD, above the floor; the rope stays taut while held; after the release the manta flies off up-right (flyX/flyY = (220, −260)·fly²) with the rope swinging from its feet', () => {
  const rows = [];
  for (const v of VIEWPORTS) {
    const w = mkWorld({ vp: v, age: 4 }); roundOf(w, 'colors', 1); untilPhase(w, 'play'); solveRound(w); run(w, CFG.roundDoneTime + 0.01); ev(w);
    assert.strictEqual(w.phase, 'scroll', v.name);
    const L = w.layout, g = w.bao, Hh = L.bao.h, P = w._plan, T = w.scrollTime;
    assert.ok(P.ok && T === 1.6, v.name + ' plan');
    const crest = Math.min(w.layout.grid.building.y, w.prevBuilding.rect.y);
    const ph = []; let land = null, relT = null, grabT = null, maxDev = 0, held = 0, ropeDev = 0, flyChk = 0, mantaOff = 0, towBad = 0, towOver = 0, grabX = null, relX = null, relM = null;
    const vs = [];
    let scrollGuard = 0;
    while (w.phase === 'scroll') {
      assert.ok(scrollGuard++ < 2000, 'the scroll never ends');
      w.update(H);
      for (const e of ev(w)) if (e.type === 'swing') { ph.push(e.phase); if (e.phase === 'land') land = e; if (e.phase === 'release') { relT = w.phaseTime; relX = g.vine.hx; relM = { x: g.vine.px, y: g.vine.py }; } if (e.phase === 'grab') { grabT = w.phaseTime; grabX = g.vine.hx; } }
      const V = g.vine;
      if (V && relT === null) {
        assert.strictEqual(V.fly, 0);
        if (V.px < -20 || V.px > L.W + 20 || V.py - CFG.towMantaAbove < L.ins.top - CFG.towMantaOff - 1e-6) mantaOff++;
      } else if (V) {
        const q = V.fly / CFG.pteroFlyT; flyChk++;
        assert.ok(Math.abs(V.flyX - 220 * q * q) < 1e-6 && Math.abs(V.flyY + 260 * q * q) < 1e-6 && Math.abs(V.px - relM.x - V.flyX) < 1e-6 && Math.abs(V.py - relM.y - V.flyY) < 1e-6, 'flies off from where it let go');
        if (!V.held) ropeDev = Math.max(ropeDev, Math.abs(Math.hypot(V.ex - V.px, V.ey - V.py) - V.len));
      }
      if (g.hang) {
        assert.ok(V.hy >= L.ins.top + CFG.hudH - 1e-6, v.name + ' under the HUD ' + V.hy);
        assert.ok(V.hy + CFG.hangBottomK * Hh <= L.groundY + 24 + 1e-6, v.name + ' above the floor');
        assert.ok(V.hx - 0.36 * Hh >= L.ins.left - 1e-6 && V.hx + 0.36 * Hh <= L.W - L.ins.right + 1e-6, v.name + ' on screen x ' + V.hx);
        assert.ok(Number.isFinite(V.ang + V.ex + V.ey + V.px));
        if (V.held) { held++; maxDev = Math.max(maxDev, Math.abs(Math.hypot(V.hx - V.px, V.hy - V.py) - V.len)); assert.ok(V.ex === V.hx && V.ey === V.hy && V.py < V.hy, 'held rope, the manta above her paws');
          // towing at height (between the lift and the dive): above the crest
          if (!P.low && w.phaseTime > grabT + CFG.towLiftTime + H && Math.abs(V.hy - P.yT) < 1e-6 && V.hy > crest - CFG.towCrestGap + 1e-6) { towBad++; towOver = Math.max(towOver, V.hy - (crest - CFG.towCrestGap)); } }
        vs.push({ x: V.hx, y: V.hy, f: V.phase, t: w.phaseTime });
      }
    }
    assert.deepStrictEqual(ph, ['leap', 'grab', 'release', 'land'], v.name);
    assert.strictEqual(mantaOff, 0, v.name + ' the manta stays on screen (screen-fixed) while towing');
    // the hornbill must stay fully on screen (visual QA P2-2: towMantaOff 0), which on short landscape screens can keep Toto's paws a
    // little below crest − gap: allowed, but never more than 60 px
    assert.ok(towOver <= 60, v.name + ' the tow clears the reef crest (or stays within 60 px of it when the hornbill limit wins) ' + towBad + ' / ' + towOver);
    assert.ok(Math.abs(relT - CFG.towRelK * T) < 2 * H, v.name + ' release at 0.8·T ' + relT);
    assert.ok(relX > grabX + 20, v.name + ' towed right, toward the new reef');
    assert.ok(flyChk > 20 && ropeDev < 1e-6, v.name + ' the rope stays in the departing manta\'s feet ' + ropeDev);
    assert.ok(held > 60 && maxDev < 1e-6, v.name + ' taut rope ' + maxDev);
    const fly = vs.filter(s => s.f === 'fly').slice(0, -1); let maxAcc = 0;
    for (let i = 2; i < fly.length; i++) { const ay = (fly[i].y - 2 * fly[i - 1].y + fly[i - 2].y) / (H * H), ax = (fly[i].x - 2 * fly[i - 1].x + fly[i - 2].x) / (H * H); maxAcc = Math.max(maxAcc, Math.abs(ay - 980), Math.abs(ax)); }
    assert.ok(fly.length > 5 && maxAcc < 1, v.name + ' ballistic drop ' + maxAcc);
    const leap = vs.filter(s => s.f === 'leap');
    for (let i = 2; i < leap.length; i++) assert.ok(Math.abs((leap[i].y - 2 * leap[i - 1].y + leap[i - 2].y) / (H * H) - 980) < 1, 'leap ballistic');
    assert.ok(Math.abs(leap.length * H - 0.2) < 0.02, 'leap 0.2 s');
    assert.ok(Math.abs(P.landX - P.landSeatX) < 2.5, v.name + ' lands on the new rock ' + (P.landX - P.landSeatX));
    assert.ok(land && Math.abs(land.y - L.bao.y) < 1e-9);
    assert.strictEqual(g.dx, 0); assert.strictEqual(g.hang, false); assert.strictEqual(g.vine, null);
    rows.push(`${v.name} ${P.low ? 'low' : 'high'} ${P.yT.toFixed(0)}`);
  }
  console.log('      ' + rows.join(' · '));
  const w = mkWorld({ vp: VIEWPORTS[8] }); roundOf(w, 'colors', 1); untilPhase(w, 'play'); solveRound(w); run(w, CFG.roundDoneTime + 0.01); ev(w);
  let landDx = null, sq = 0, n = 0;
  while (w.phase === 'scroll' && n++ < 400) { w.update(H); for (const e of ev(w)) if (e.type === 'swing' && e.phase === 'land') landDx = w.bao.dx; sq = Math.max(sq, w.bao.squash); }
  assert.ok(landDx > 0, 'lands before the scroll ends and rides in on the new rock'); assert.ok(sq > 0.1, 'landing squash');
  assert.strictEqual(w.pointerDown(w.layout.bao.x, w.layout.bao.y - 30), 'bao');
});

test('state machine: intro 2.5 → 4 rounds → talk → levelDone → … → sessionDone; chapter limit (80 s) after ≥ 3 rounds; a hard round holds the grid size', () => {
  const w = mkWorld({ age: 4 }); w.newSession();
  const seq = [];
  let n = 0;
  while (w.state !== 'sessionDone' && n++ < 400000) {
    if (w.state === 'round') { if (w.phase === 'play' && !w.open.length) { const d = downCards(w); if (d.length) { const p = pairOf(w, d[0].key); tap(w, p[0]); tap(w, p[1]); } } }
    if (w.state === 'talk' && !w.talkAnswered && w.stateTime > 1) w.talkAnswer(w.talk.answerId);
    w.update(H * 4);
    for (const e of ev(w)) if (['level', 'round', 'talk', 'levelDone', 'sessionDone'].includes(e.type)) seq.push(e.type + (e.type === 'round' ? e.round : ''));
  }
  assert.strictEqual(w.state, 'sessionDone');
  assert.deepStrictEqual(seq.slice(0, 7), ['level', 'round0', 'round1', 'round2', 'round3', 'talk', 'levelDone']);
  assert.strictEqual(seq.filter(s => s === 'level').length, 4);
  assert.strictEqual(w.stars, 4 * (4 * 3 + 1));
  const per = CFG.pairsByAge[4].reduce((a, b) => a + b, 0), first = CFG.pairsByAge[4].reduce((a, b) => a + Math.min(2, b), 0);   // chapter 1: ≤ 2 pairs
  assert.strictEqual(w.collected.length, 3 * per + first);
  const w2 = mkWorld({ age: 4 }); w2.newSession();
  let rounds = 0; n = 0;
  while (w2.state !== 'talk' && n++ < 400000) {
    if (w2.state === 'round' && w2.phase === 'play' && !w2.open.length && w2.phaseTime > 9) { const d = downCards(w2); const p = pairOf(w2, d[0].key); tap(w2, p[0]); tap(w2, p[1]); w2.pointerDown(w2.layout.W / 2, 2); }
    w2.update(H * 4);
    for (const e of ev(w2)) if (e.type === 'round') rounds++;
  }
  assert.strictEqual(rounds, 3); assert.ok(w2.time - w2.levelStartTime > CFG.chapterTimeLimit);
  assert.ok(w2.lastBuilding && w2.lastBuilding.cards.length, 'the lit tree stays behind the Talk panel');
  const w3 = mkWorld({ age: 4 }); w3.newSession(); const pairs = []; n = 0;
  while (w3.level === 0 && w3.state !== 'talk' && n++ < 400000) {
    if (w3.state === 'round' && w3.phase === 'play' && !w3.open.length && w3.phaseTime > (w3.round === 2 ? 42 : 1)) { const d = downCards(w3); const p = pairOf(w3, d[0].key); tap(w3, p[0]); tap(w3, p[1]); w3.pointerDown(w3.layout.W / 2, 2); }
    w3.update(H * 4);
    for (const e of ev(w3)) if (e.type === 'round') pairs.push([e.pairs, e.held]);
  }
  assert.deepStrictEqual(pairs.map(p => p[0]), [2, 2, 2, 2].slice(0, pairs.length), 'age 4 chapter 1: 2 pairs every round (easyFirstMaxAge)');
  const w4 = mkWorld({ age: 5 }); w4.newSession(); w4.levels = ['shapes', 'count', 'letters', 'food']; w4.startLevel(0); const pairs4 = []; n = 0;
  while (w4.level === 0 && w4.state !== 'talk' && n++ < 400000) {
    if (w4.state === 'round' && w4.phase === 'play' && !w4.open.length && w4.phaseTime > (w4.round === 1 ? 42 : 1)) { const d = downCards(w4); const p = pairOf(w4, d[0].key); tap(w4, p[0]); tap(w4, p[1]); w4.pointerDown(w4.layout.W / 2, 2); }
    w4.update(H * 4);
    for (const e of ev(w4)) if (e.type === 'round') pairs4.push([e.pairs, e.held]);
  }
  assert.deepStrictEqual(pairs4.slice(0, 3), [[2, false], [3, false], [3, true]], JSON.stringify(pairs4));
  // the first round after a Talk: the last building of the chapter scrolls out
  const w5 = mkWorld({ age: 4 }); w5.newSession(); n = 0; let sc = [];
  while (w5.level < 1 || w5.state !== 'round') { if (w5.state === 'round' && w5.phase === 'play' && !w5.open.length) { const d = downCards(w5); if (d.length) { const p = pairOf(w5, d[0].key); tap(w5, p[0]); tap(w5, p[1]); } }
    if (w5.state === 'talk' && !w5.talkAnswered) w5.talkAnswer(w5.talk.answerId); w5.update(H * 4); for (const e of ev(w5)) if (e.type === 'scroll') sc.push(e.first); if (n++ > 200000) break; }
  assert.strictEqual(sc[0], true); assert.ok(sc.slice(1).every(f => f === false), 'only the very first tree slides in alone'); assert.ok(w5.prevBuilding);
});

test('talk: re-ask every 12 s without an answer; glowAnswer from the 2nd re-ask; answer → +1 star, levelDone after 2 s', () => {
  const w = mkWorld(); w.levels = ['animals', 'colors', 'shapes', 'food']; w.startLevel(0); w._startTalk(); ev(w);
  const asks = []; run(w, 37, () => { for (const e of w.events) if (e.type === 'talkAsk') asks.push([e.n, e.glowAnswer]); w.events.length = 0; });
  assert.deepStrictEqual(asks, [[1, false], [2, true], [3, true]]);
  const s0 = w.stars; assert.strictEqual(w.talkAnswer(w.talk.answerId), true); assert.strictEqual(w.stars, s0 + 1);
  assert.strictEqual(w.talkAnswer(w.talk.answerId), false, 'only once');
  run(w, 2.05); assert.strictEqual(w.state, 'levelDone');
});

test('resize mid-round: leaves move to the new grid + tree (stems re-hung), open leaves stay open, Bao stays clear; a resize mid-swing puts her on her log', () => {
  const w = mkWorld({ age: 4 }); roundOf(w, 'animals', 2); untilPhase(w, 'play');
  const p = pairOf(w, w.cards[0].key); tap(w, p[0]); tap(w, p[1]); run(w, 1.5);
  const up = downCards(w)[0]; tap(w, up); run(w, 0.3);
  for (const v of [VIEWPORTS[3], VIEWPORTS[5], VIEWPORTS[7], VIEWPORTS[0]]) {
    w.setViewport(v.W, v.H, v.ins);
    const g = w.layout.grid;
    assert.ok(g && g.cw >= 120 && g.building && g.building.rows.length === g.rows);
    for (const c of w.cards) { assert.ok(insideR(w.cardRect(c), g.board)); assert.strictEqual(c.w, g.cw); const s = g.slots[c.slot]; assert.ok(c.py === s.py && c.stem === s.stem); }
    assert.strictEqual(up.state, 'up'); assert.strictEqual(p[0].state, 'matched');
    for (let i = 0; i < 40; i++) { w.update(H); baoOk(w, v.name); }
  }
  run(w, 1); w.round = 0; solveRound(w); assert.strictEqual(w.state, 'roundDone');
  // a rotation mid-swing: she is on the NEW log at once and rides in with it; exactly one 'land' per scroll
  for (const [delay, label] of [[0.5, 'in the air'], [0.03, 'before the leap']]) {
    if (w.state === 'roundDone') run(w, CFG.roundDoneTime - w.stateTime + 0.005);
    ev(w); run(w, delay); if (delay > 0.3) assert.ok(w.bao.hang, 'swinging');
    let lands = ev(w).filter(e => e.type === 'swing' && e.phase === 'land').length;
    const v = w.layout.W === 1280 ? VIEWPORTS[3] : VIEWPORTS[8]; w.setViewport(v.W, v.H, v.ins);
    assert.strictEqual(w.bao.hang, false, label); assert.strictEqual(w.bao.vine, null);
    assert.ok(Math.abs(w.bao.dx - w.buildingDx) < 1e-6, label + ' on the new log');
    let n = 0; while (w.phase === 'scroll' && n++ < 400) { w.update(H); for (const e of ev(w)) if (e.type === 'swing' && e.phase === 'land') lands++; if (w.phase === 'scroll') assert.ok(Math.abs(w.bao.dx - w.buildingDx) < 1e-6, label + ' rides in'); }
    for (const e of w.events) if (e.type === 'swing' && e.phase === 'land') lands++;
    lands += ev(w).filter(e => e.type === 'swing' && e.phase === 'land').length;
    assert.strictEqual(lands, 1, label + ' one land event'); assert.strictEqual(w.bao.dx, 0);
    untilPhase(w, 'play'); baoOk(w, 'after'); w.round = 0; solveRound(w);
  }
});

test('interpolation: _px/_py/_popen/_pflip/_pbloom/_pswing/_phop/_psquash/_pbob (= 0)/_pdeal/_pdealX/_pdealY/_pdealRot/_pgrow/_pdroop, Bao _plean/_parmA/_phop/_pflipRot/_pdx, vine _phx/_phy/_pang/_ppx/_ppy/_pfly/_pflyX/_pflyY, _pscroll are the previous sub-step; alpha in [0,1)', () => {
  const w = mkWorld(); roundOf(w, 'colors', 1); run(w, 0.2);
  const s0 = w.scroll; w.update(H); assert.strictEqual(w._pscroll, s0);
  const V = w.bao.vine, hx = V.hx, hy = V.hy, an = V.ang, px = V.px, py = V.py; w.update(H);
  assert.strictEqual(V._phx, hx); assert.strictEqual(V._phy, hy); assert.strictEqual(V._pang, an); assert.strictEqual(V._ppx, px); assert.strictEqual(V._ppy, py);
  let m = 0; while (V.fly < 0.1 && m++ < 400) w.update(H);
  assert.strictEqual(w.bao.vine, V, 'still flying off');
  const fl = V.fly, fx = V.flyX, fy = V.flyY, py2 = V.py; w.update(H);
  assert.strictEqual(V._pfly, fl); assert.strictEqual(V._pflyX, fx); assert.strictEqual(V._pflyY, fy); assert.strictEqual(V._ppy, py2); assert.ok(V.py < py2, 'flies up');
  w.update(H * 0.4); assert.ok(w.alpha > 0.35 && w.alpha < 0.45);
  untilPhase(w, 'deal'); run(w, 0.2);
  const fc = w.cards.find(q => q.deal > 0 && q.deal < 1); assert.ok(fc, 'a card in flight');
  const dl = fc.deal, dX = fc.dealX, dY = fc.dealY, dR = fc.dealRot, gr = fc.grow; w.update(H);
  assert.strictEqual(fc._pdeal, dl); assert.strictEqual(fc._pdealX, dX); assert.strictEqual(fc._pdealY, dY); assert.strictEqual(fc._pdealRot, dR); assert.strictEqual(fc._pgrow, gr);
  assert.ok(fc.grow !== gr && fc.dealRot !== dR && fc.dealX === 0 && fc.dealY === 0, 'the sprout grows + sways in place');
  untilPhase(w, 'play'); const c = w.cards[0]; tap(w, c); run(w, 0.1);
  const o0 = c.open, f0 = c.flip, sw = c.swing, hp = c.hop, bb = c.bob, g = w.bao, l0 = g.lean, a0 = g.armA, h0 = g.hop, d0 = g.dx; w.update(H);
  assert.strictEqual(c._popen, o0); assert.strictEqual(c._pflip, f0); assert.strictEqual(c._pswing, sw); assert.strictEqual(c._phop, hp); assert.ok(hp > 0 && c.hop !== hp); assert.strictEqual(c._pbob, 0); assert.strictEqual(bb, 0); assert.strictEqual(c.bob, 0);
  assert.strictEqual(g._plean, l0); assert.strictEqual(g._parmA, a0); assert.strictEqual(g._phop, h0); assert.strictEqual(g._pdx, d0);
  run(w, 0.13); w._acc = 0; const sq = c.squash; assert.ok(sq > 0, 'squashed after the bloom touchdown'); w.update(H); assert.strictEqual(c._psquash, sq);
  const dc = downCards(w)[0]; dc._droopT = 1; run(w, 0.05); const dr = dc.droop; assert.ok(dr > 0 && dr < 1); w.update(H); assert.strictEqual(dc._pdroop, dr); assert.ok(dc.droop > dr, 'droop interpolates');
  const hb = FD.World.baoHead(w, 0), hb1 = FD.World.baoHead(w, 1); assert.ok(Number.isFinite(hb.jx + hb1.jy));
});

test('same stone again and again: taps on the one turned stone do not reset idle; 3 of them → auto hint on its partner', () => {
  const w = mkWorld({ age: 4 }); roundOf(w, 'animals', 3); untilPhase(w, 'play'); ev(w);
  const c = downCards(w)[0]; tap(w, c); run(w, 0.4); ev(w);
  run(w, 5); tap(w, c); run(w, 1); tap(w, c);
  assert.ok(w._idleT > 5.9, 'idle timer keeps running ' + w._idleT);
  assert.ok(!ev(w).some(e => e.type === 'hint'));
  tap(w, c); const E = ev(w), h = E.find(e => e.type === 'hint');
  assert.ok(h, '3rd same tap → hint'); assert.ok([w.cardById(h.a), w.cardById(h.b)].every(x => x.key === c.key));
  assert.ok(E.filter(e => e.type === 'tap').length === 1, 'still says the name');
});

// ======================================================= surprises (ptero_baby / trike / dragonfly); no traffic
function surpriseRound(type, o) {
  o = o || {};
  const w = mkWorld({ age: o.age || 4, surprise: true, vp: o.vp, seed: o.seed });
  w.levels = ['animals', 'colors', 'shapes', 'count']; w._surpriseOff = CFG.surpriseTypes.indexOf(type); w.startLevel(0); w.round = 2; w._beginRound();
  assert.strictEqual(w.surprise, type);
  untilPhase(w, 'play'); ev(w);
  let n = 0; while (!w.critter && n++ < 1200) w.update(H);
  assert.ok(w.critter && w.critter.type === type, type + ' appears');
  return w;
}
test('surprise round: round index 2 of every chapter, ptero_baby / trike / dragonfly rotate per chapter from a session-random start', () => {
  const offs = new Set();
  for (let s = 1; s < 30; s++) {
    const w = new FD.World({ seed: s, age: 4 }); w.setViewport(1280, 720, null);
    const bot = new FD.Bot(w, { skill: 1, seed: s }); w.newSession();
    const seen = [];
    let sg = 0;
    while (w.state !== 'sessionDone') { assert.ok(sg++ < 90000, 'session never ends'); bot.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) if (e.type === 'round') { if (e.round === 2) seen.push(e.surprise); else assert.strictEqual(e.surprise, null); } }
    assert.strictEqual(seen.length, 4);
    const T = CFG.surpriseTypes, o = T.indexOf(seen[0]); offs.add(o);
    seen.forEach((t, L) => assert.strictEqual(t, T[(o + L) % 3]));
  }
  assert.deepStrictEqual(CFG.surpriseTypes, ['ptero_baby', 'trike', 'dragonfly']);
  assert.strictEqual(offs.size, 3);
});

test('surprise ptero_baby (puffer fish): flies in on an arc, perches on the reef crest clear of the bubble / HUD / clams (no room: hovers in open water, never over a clam\'s tap area), bobs, flutters to another perch; tap → "critter", flaps off; never a mistake; leaves at the cheer; hit box 0.84 × 0.85 of 96 px', () => {
  const w = surpriseRound('ptero_baby');
  const k = w.critter; assert.strictEqual(k.state, 'fly');
  let landed = null, n = 0, minY = 1e9;
  while (k.state === 'fly' && n++ < 400) { w.update(H); minY = Math.min(minY, k.y); for (const e of ev(w)) if (e.type === 'critter' && e.action === 'land') landed = e; }
  assert.ok(landed && landed.critter === 'ptero_baby' && k.state === 'sit');
  const B = w.layout.grid.building;
  assert.strictEqual(k.perchRow, -1, 'landscape: on the rim'); assert.ok(Math.abs(k.y - B.y) < 1e-9 && k.x >= B.x && k.x <= B.x + B.w, 'on the top rim');
  assert.ok(minY < Math.min(k._bz.y0, k.y) - 10, 'an arc');
  const R0 = w.critterRect(), s = CFG.babySize;
  assert.ok(Math.abs(R0.w - 0.84 * s) < 1e-9 && Math.abs(R0.h - 0.85 * s) < 1e-9 && Math.abs(R0.y + R0.h - k.y) < 1e-9);
  let bobs = 0, pv = 0; run(w, 4, () => { if (k.bob > 0 && pv === 0) bobs++; pv = k.bob; }); assert.ok(bobs >= 1, 'bobs');
  const R = w.critterRect(), m0 = w.mismatches, op = w.open.length;
  assert.strictEqual(w.pointerDown(R.x + R.w / 2, R.y + R.h / 2), 'critter');
  const E = ev(w); assert.ok(E.some(e => e.type === 'critter' && e.critter === 'ptero_baby' && e.action === 'tap'));
  assert.ok(!E.some(e => e.type === 'flip')); assert.strictEqual(w.mismatches, m0); assert.strictEqual(w.open.length, op);
  assert.strictEqual(k.state, 'away'); run(w, 1.4); assert.strictEqual(w.critter, null, 'gone');
  // every viewport × age: a perch box never touches the bubble / HUD / Toto or any clam's tap rect (+10 px); crest first, else water
  const kinds = {};
  for (const vp of VIEWPORTS) for (const age of [3, 4, 6]) {
    const wv = surpriseRound('ptero_baby', { vp, seed: 2, age }), L = wv.layout, Bv = L.grid.building, ps = wv._perches();
    assert.ok(ps.length >= 1, vp.name + ' has a perch');
    for (const p of ps) {
      kinds[p.row] = (kinds[p.row] || 0) + 1;
      const box = { x: p.x - 0.45 * s, y: p.y - 0.92 * s, w: 0.9 * s, h: 0.92 * s };
      assert.ok(!rectsOverlap(box, L.bubble) && !rectsOverlap(box, L.hud) && !rectsOverlap(box, L.baoRect) && box.y >= L.ins.top, vp.name + ' perch clear of the UI');
      assert.ok(!wv.cards.some(c => rectsOverlap(box, grow(wv.cardRect(c), CFG.hitPad))), vp.name + ' perch never over a clam tap rect');
      if (p.row === -1) assert.strictEqual(p.y, Bv.y); else assert.strictEqual(p.row, -2);
    }
  }
  console.log('      perches: crest ' + (kinds[-1] || 0) + ' · open water ' + (kinds[-2] || 0));
  // flutters to another perch every 8–14 s
  const w4 = surpriseRound('ptero_baby', { seed: 11, age: 6 }); let hops = 0; n = 0;
  run(w4, 16, () => { if (w4.critter && w4.critter.state === 'hop' && !w4._h) { hops++; w4._h = 1; } if (w4.critter && w4.critter.state === 'sit') w4._h = 0; });
  assert.ok(hops >= 1, 'flutters along');
  const w3 = surpriseRound('ptero_baby', { seed: 5 }); run(w3, 2);
  const ks = [...new Set(w3.cards.map(q => q.key))]; let left = false;
  for (const kk of ks) { const p = pairOf(w3, kk); tap(w3, p[0]); tap(w3, p[1]); run(w3, 0.7, () => { for (const e of w3.events) if (e.type === 'critter' && e.action === 'leave') left = true; }); }
  run(w3, 1.5, () => { for (const e of w3.events) if (e.type === 'critter' && e.action === 'leave') left = true; });
  assert.ok(left || !w3.critter, 'flies off at the cheer');
});

test('critter vs clam: perches / lanes never share a tap point with a clam; if a critter ever is over a clam (in flight) a turnable clam under the finger wins unless the finger is in the middle 60 % of the puffer / seahorse box', () => {
  // in flight the box may pass over clams: put the critter on a clam and check the priority rule
  for (const type of ['dragonfly', 'ptero_baby']) {
    const w = surpriseRound(type, { seed: 3, age: 6, vp: VIEWPORTS[8] }); const k = w.critter, c = downCards(w)[0];
    k.state = type === 'dragonfly' ? 'rise' : 'sit'; k.x = c.x + 0.3 * c.w; k.y = type === 'dragonfly' ? c.y : c.y + 0.4 * c.h; if (type === 'ptero_baby') { k.sx0 = k.x; k.sy0 = k.y; }
    const R = w.critterRect(), m = 0.2, core = { x: R.x + m * R.w, y: R.y + m * R.h, w: 0.6 * R.w, h: 0.6 * R.h };
    let pt = null;
    for (const [fx, fy] of [[0.05, 0.5], [0.95, 0.5], [0.5, 0.05], [0.5, 0.95], [0.05, 0.05], [0.95, 0.95], [0.05, 0.95], [0.95, 0.05]]) {
      const x = R.x + fx * R.w, y = R.y + fy * R.h, h2 = w._hit(x, y);
      if (h2 && h2.state === 'down' && !(x >= core.x && x <= core.x + core.w && y >= core.y && y <= core.y + core.h)) { pt = [x, y, h2]; break; }
    }
    assert.ok(pt, type + ' an edge point over the clam');
    assert.strictEqual(w.pointerDown(pt[0], pt[1]), pt[2].id, type + ' edge → the clam'); w.pointerUp();
    assert.strictEqual(w.pointerDown(R.x + R.w / 2, R.y + R.h / 2), 'critter', type + ' core → the critter');
  }
  // at rest / on its path the seahorse box never overlaps a clam tap rect (lane beside the clams, or along the sand)
  const modes = {};
  for (const vp of VIEWPORTS) for (const age of [3, 4, 6]) {
    const w = surpriseRound('dragonfly', { vp, seed: 4, age }); const k = w.critter; modes[k.state] = (modes[k.state] || 0) + 1;
    let bad = 0; run(w, 6, () => { const R = w.critterRect(); if (R && (k.state === 'rise' || k.state === 'swim') && w.cards.some(c => rectsOverlap(R, grow(w.cardRect(c), CFG.hitPad)))) bad++; });
    assert.strictEqual(bad, 0, vp.name + ' age ' + age + ' seahorse path over a clam (' + k.state + ')');
  }
  console.log('      seahorse: lane ' + (modes.rise || 0) + ' · sand ' + (modes.swim || 0));
});

test('critters never NaN (QA: iPad portrait 820×1180, age 6, a tall HUD + bubble keep-out left the tree frog no perch → x/y NaN): bot sessions with every critter; with no crest / open-air spot the frog sits on the ground below the buds (row −3); with no spot at all it does not come; a resize that removes its perch sends it away', () => {
  const sz = FD.World.logicalSize(820, 1180), rows = {};
  for (const [hk, types] of [[{ x: 0, y: 0, w: 720, h: 250 }, ['ptero_baby']], [{ x: 0, y: 0, w: 720, h: 250 }, ['trike', 'dragonfly']], [null, ['ptero_baby', 'trike', 'dragonfly']]]) for (let seed = 1; seed <= 4; seed++) {
    const w = new FD.World({ seed, age: 6, lang: 'en', hudKeep: hk, config: { surpriseTypes: types } }); w.setViewport(sz.W, sz.H, seed % 2 ? null : { top: 24, right: 0, bottom: 20, left: 0 });
    const bot = new FD.Bot(w, { skill: 0.8, seed: seed * 3 + 1, critterTaps: 0.5 }); w.newSession(); let t = 0;
    while (w.state !== 'sessionDone' && t < 1500) {
      bot.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) if (e.type === 'critter') { assert.ok(Number.isFinite(e.x + e.y), 'critter event NaN ' + JSON.stringify(e)); if (e.action === 'enter' && w.critter && w.critter.type === 'ptero_baby') rows[w.critter.perchRow] = (rows[w.critter.perchRow] || 0) + 1; }
      const k = w.critter; if (k) { assert.ok(Number.isFinite(k.x + k.y + k._px + k._py + k.rot), 'critter NaN ' + k.type + ' ' + k.state); const R = w.critterRect(); assert.ok(R && Number.isFinite(R.x + R.y)); }
    }
    assert.strictEqual(w.state, 'sessionDone');
  }
  assert.ok(rows[-3] > 0, 'the frog sat on the ground ' + JSON.stringify(rows));
  // perches (ground ones included) stay clear of every bud's tap area, Toto, the HUD keep-out and the screen
  const w = new FD.World({ seed: 1, age: 6, hudKeep: { x: 0, y: 0, w: 720, h: 250 }, config: { surpriseTypes: [] } }); w.setViewport(sz.W, sz.H, null);
  roundOf(w, 'add', 3); untilPhase(w, 'play'); const ps = w._perches(); assert.ok(ps.length, 'a perch exists');
  for (const p of ps) { const box = { x: p.x - 0.45 * CFG.babySize, y: p.y - 0.92 * CFG.babySize, w: 0.9 * CFG.babySize, h: 0.92 * CFG.babySize };
    assert.ok(w.cards.every(c => !rectsOverlap(box, grow(w.cardRect(c), CFG.hitPad))) && !rectsOverlap(box, w.layout.baoRect) && box.y + box.h <= w.layout.H); }
  // nowhere at all: no frog (no enter event, no critter), never a NaN one
  const w2 = new FD.World({ seed: 1, age: 6, hudKeep: { x: 0, y: 0, w: 720, h: 1036 }, config: { surpriseTypes: ['ptero_baby'] } }); w2.setViewport(sz.W, sz.H, null);
  roundOf(w2, 'add', 2); untilPhase(w2, 'play'); ev(w2); run(w2, 6);
  assert.strictEqual(w2.critter, null); assert.ok(!ev(w2).some(e => e.type === 'critter'), 'no frog without a perch');
  // safety net: a critter that ever gets a non-number position is dropped at once
  const w3 = mkWorld({ surprise: true }); roundOf(w3, 'colors', 2); untilPhase(w3, 'play'); run(w3, 6); assert.ok(w3.critter, 'a critter came');
  const st3 = w3._stepCritter; w3._stepCritter = function (h) { st3.call(this, h); this.critter.y = NaN; }; w3.update(H); assert.strictEqual(w3.critter, null, 'dropped');
  w3._stepCritter = st3; run(w3, 1); assert.strictEqual(w3.critter, null);
});

test('surprise trike (cotton-candy lamb, normal gravity g 980): trots in from the left along the street (ballistic steps 40–52 px, apex 9 px, back to back), stops mid-screen 2.5 s nodding, trots off right; tap → a big 90 px hop (hop {big}); card taps still work; hit box 0.9 × 0.9 of 144 × 96', () => {
  const w = surpriseRound('trike');
  const k = w.critter, L = w.layout; assert.ok(k.x < 0 && Math.abs(k.y - (L.groundY + 52)) < 1e-6);
  let steps = [], maxHy = 0, stopT = null, outT = null, n = 0, nods = 0, pc = 0, hopEv = 0, x0 = k.x, airT = 0, groundT = 0;
  while (k.state !== 'out' && n++ < 12000) {
    const air = !!k._hop; w.update(H); maxHy = Math.max(maxHy, k.hy);
    assert.ok(Math.abs(k.y - (L.groundY + 52)) < 1e-6, 'feet on the floor line (hy lifts it)');
    if (k.state === 'in') { if (air) airT++; else groundT++; }
    if (air && !k._hop) { steps.push(k.x - x0); x0 = k.x; }
    for (const e of ev(w)) { if (e.type === 'critter' && e.action === 'hop') hopEv++; else if (e.type === 'critter' && e.action === 'stop') stopT = w.time; }
    if (k.state === 'stop') { if (k.nod > 0 && pc === 0) nods++; pc = k.nod; assert.strictEqual(k.croak, k.nod); }
  }
  outT = w.time;
  assert.ok(Math.abs(maxHy - CFG.trikeApex) < 0.3, 'step apex ' + maxHy); assert.strictEqual(CFG.trikeG, 980); assert.strictEqual(CFG.trikeApex, 9); assert.strictEqual(hopEv, 0, 'no hop events for trot steps');
  assert.ok(steps.length > 5 && steps.slice(1, -1).every(d => d >= CFG.trikeStep[0] - 1e-6 && d <= CFG.trikeStep[1] + 1e-6), 'steps ' + steps.map(d => d.toFixed(0)));
  assert.ok(airT > 8 * groundT, 'trots back to back');
  const R0 = L.baoRect; assert.ok(k.x - 0.45 * CFG.trikeW >= R0.x + R0.w + 40 - 1e-6, 'never stops at Bao\'s feet ' + k.x);
  assert.ok(k.x >= L.W / 2 - 40 - 1e-6 && k.x < Math.max(L.W / 2 - 40, R0.x + R0.w + 40 + 0.45 * CFG.trikeW) + CFG.trikeStep[1] + 1, 'stops mid-screen ' + k.x); assert.ok(Math.abs(outT - stopT - 2.5) < 0.05, 'sits 2.5 s');
  for (const vp of [VIEWPORTS[3], VIEWPORTS[7], VIEWPORTS[4]]) { const wf = surpriseRound('trike', { vp, seed: 3 }); const kf = wf.critter, Rf = wf.layout.baoRect; let m = 0;
    while (kf.state === 'in' && m++ < 20000) wf.update(H); assert.ok(kf.x - 0.45 * CFG.trikeW >= Rf.x + Rf.w + 40 - 1e-6, vp.name + ' trike stop clear of Bao'); }
  assert.ok(nods >= 2 && nods <= 4, 'nods ' + nods);
  const w2 = surpriseRound('trike', { seed: 7 }); const k2 = w2.critter; n = 0; while (k2.state !== 'stop' && n++ < 12000) w2.update(H);
  const R = w2.critterRect(); assert.ok(Math.abs(R.w - 0.9 * 144) < 1e-9 && Math.abs(R.h - 0.9 * 96) < 1e-9);
  assert.strictEqual(w2.pointerDown(R.x + R.w / 2, R.y + R.h / 2), 'critter');
  assert.ok(ev(w2).some(e => e.type === 'critter' && e.critter === 'trike' && e.action === 'tap'));
  let big = 0, bigT = 0; run(w2, 1.6, () => { if (k2.hy > big) { big = k2.hy; bigT = w2.time; } }); assert.ok(Math.abs(big - CFG.trikeBigApex) < 1, 'big hop ' + big);
  const t0 = w2.time - 1.6, rise = bigT - t0;   // the big hop starts at once on the street, or after the current trot step (≤ 0.27 s)
  assert.ok(CFG.trikeBigApex === 90 && rise >= Math.sqrt(2 * 90 / 980) - 0.02 && rise <= Math.sqrt(2 * 90 / 980) + 0.3, 'a real-gravity hop (rise ≈ 0.43 s) ' + rise);
  assert.ok(ev(w2).some(e => e.type === 'critter' && e.critter === 'trike' && e.action === 'hop' && e.big), 'hop {big}');
  n = 0; while (w2.critter && n++ < 40000) w2.update(H); assert.strictEqual(w2.critter, null, 'trotted off');
  const d = downCards(w2)[0]; assert.strictEqual(tap(w2, d), d.id);
});

test('surprise dragonfly (seahorse): rises from the floor at 45 px/s in a free lane beside the clams on a wavy path (≤ ±26 px, 0.5 Hz; no lane → swims along the sand at 60 px/s), wings buzz 24 Hz, a colour not on the round; tap → a loop-the-loop (radius 46, 0.9 s) then up and away fast; gone off the top', () => {
  let w = null;
  for (const vp of VIEWPORTS) for (const age of [3, 4, 6]) { if (w) break; const wv = surpriseRound('dragonfly', { vp, age, seed: 4 }); if (wv.critter.state === 'rise' && wv.critter.sway > 10) w = wv; }
  assert.ok(w, 'some layout has a lane');
  // no lane: along the sand at 60 px/s, under every clam
  { let ws = null; for (const vp of VIEWPORTS) for (const age of [3, 4, 6]) { if (ws) break; const wv = surpriseRound('dragonfly', { vp, age, seed: 4 }); if (wv.critter.state === 'swim') ws = wv; }
    assert.ok(ws, 'some layout swims'); const ks = ws.critter, x0 = ks.x; run(ws, 1); assert.ok(Math.abs(ks.x - x0 - CFG.dflySwim) < 1, 'swims 60 px/s');
    const Rs = ws.critterRect(); assert.ok(ws.cards.every(c => Rs.y > c.y + c.h / 2 + CFG.hitPad), 'under the clams'); }
  const k = w.critter; assert.ok(!w.cards.some(c => Math.abs(k.x - c.x) < c.w / 2 + CFG.dflySize / 2), 'beside the clams'); assert.ok(FD.PALETTE[k.color]);
  assert.ok(!w.cards.some(c => c.face.color === k.color), 'not a colour of the round');
  w.wind = 0;
  const y0 = k.y; let lo = 1e9, hi = -1e9; run(w, 2, () => { w.wind = 0; lo = Math.min(lo, k.x - k.x0); hi = Math.max(hi, k.x - k.x0); });
  assert.ok(Math.abs((y0 - k.y) / 2 - 45) < 1, 'rise 45 px/s'); assert.ok(hi <= k.sway + 1e-6 && lo >= -k.sway - 1e-6 && k.sway <= 26 && (k.sway < 1 || hi - lo > 1.5 * k.sway), 'wavy ' + lo + ' ' + hi);
  const f0 = k.flap; w.update(H); assert.ok(Math.abs(((k.flap - f0 + 2 * Math.PI) % (2 * Math.PI)) - 2 * Math.PI * 24 * H) < 1e-9, 'buzz 24 Hz');
  const R = w.critterRect(); assert.ok(Math.abs(R.w - CFG.dflySize) < 1e-9);
  assert.strictEqual(w.pointerDown(R.x + R.w / 2, R.y + R.h / 2), 'critter'); assert.strictEqual(k.state, 'loop');
  const ax = k.x, ay = k.y; let top = 1e9, dmax = 0;
  assert.notStrictEqual(w.pointerDown(ax, ay - 46), 'critter', 'no second critter tap while looping');
  run(w, 0.9 - H / 2, () => { top = Math.min(top, k.y); dmax = Math.max(dmax, Math.abs(Math.hypot(k.x - ax, k.y - (ay - 46)) - 46)); });
  assert.ok(dmax < 1e-6, 'a circle'); assert.ok(Math.abs(top - (ay - 92)) < 1, 'loop top ' + (ay - top));
  run(w, 0.02); assert.strictEqual(k.state, 'away');
  const y1 = k.y; run(w, 0.5); assert.ok(y1 - k.y > 60, 'fast');
  run(w, 4); assert.strictEqual(w.critter, null);
});

test('traffic: removed — w.traffic stays [] for a whole session', () => {
  const r = playSession(31, 4, 0.6, { each: (w) => assert.deepStrictEqual(w.traffic, []) });
  assert.strictEqual(r.w.state, 'sessionDone');
});

// ======================================================= determinism + bot
test('determinism: same seed + same bot → identical events; the dt split does not matter', () => {
  const hashOf = (dt) => { const r = playSession(77, 5, 0.6, { dt, keep: true, vp: VIEWPORTS[3] }); return JSON.stringify(r.events.map(e => [e.type, e.id || e.a || '', e.round])) + r.w.stars; };
  assert.strictEqual(hashOf(1 / 30), hashOf(1 / 30));
  const w1 = mkWorld({ seed: 4, age: 4, surprise: true }), rec = [], evA = [];
  const bot = new FD.Bot(w1, { skill: 0.5, seed: 9, critterTaps: 1 });
  const orig = w1.pointerDown.bind(w1);
  w1.pointerDown = (x, y) => { rec.push([Math.round(w1.time / CFG.step), x, y]); return orig(x, y); };
  const origT = w1.talkAnswer.bind(w1);
  w1.talkAnswer = (id) => { rec.push([Math.round(w1.time / CFG.step), 'talk', id]); return origT(id); };
  w1.newSession();
  for (let i = 0; i < 30 * 200; i++) { bot.step(1 / 30); w1.update(1 / 30); for (const e of w1.drainEvents()) evA.push(e.type + (e.id || e.a || e.critter || '')); }
  const w2 = mkWorld({ seed: 4, age: 4, surprise: true }), evB = []; w2.newSession();
  let k = 0;
  while (w2.time < w1.time - 1e-9) {
    const s = Math.round(w2.time / CFG.step);
    while (k < rec.length && rec[k][0] <= s) { if (rec[k][1] === 'talk') w2.talkAnswer(rec[k][2]); else w2.pointerDown(rec[k][1], rec[k][2]); k++; }
    w2.update(CFG.step); for (const e of w2.drainEvents()) evB.push(e.type + (e.id || e.a || e.critter || ''));
  }
  assert.deepStrictEqual(evB, evA);
  assert.ok(evA.some(e => e.startsWith('critter')), 'the replay includes critter taps');
});

test('bot: full sessions for every age × lang × 4 viewports × 3 skills reach sessionDone; no stuck round, no NaN; no leaf ever within 16 px of Bao; the vine swing on screen', () => {
  const vps = [VIEWPORTS[1], VIEWPORTS[3], VIEWPORTS[5], VIEWPORTS[7]];
  let k = 0, maxRound = 0, checks = 0;
  for (const age of AGES) for (const lang of LANGS) for (const vp of vps) for (const skill of [0, 0.5, 0.9]) {
    k++;
    let rs = 0;
    const r = playSession(100 + k, age, skill, { lang, vp, each: (w, e) => {
      for (const x of e) { if (x.type === 'round') rs = w.time; if (x.type === 'roundDone') maxRound = Math.max(maxRound, w.time - rs); }
      if ((Math.round(w.time * 30) & 7) === 0) {
        for (const c of w.cards) assert.ok(Number.isFinite(c.x + c.y + c.open + c.flip + c.light + c.bloom + c.bounce + c.wiggle + c.swing + c.px + c.py), 'leaf NaN');
        if (w.critter) assert.ok(Number.isFinite(w.critter.x + w.critter.y + w.critter.rot), 'critter NaN');
        assert.ok(Number.isFinite(w.scroll + w.scrollT), 'scroll NaN');
        baoOk(w, `age ${age} ${vp.name}`); checks++;
      }
    } });
    assert.strictEqual(r.w.state, 'sessionDone', `age ${age} ${lang} skill ${skill}`);
    assert.ok(r.t < 1200, 'session ' + r.t);
  }
  assert.ok(maxRound < 300, 'longest round ' + maxRound);
  console.log('      longest round (skill 0 = no memory at all): ' + maxRound.toFixed(0) + ' s · Bao checks ' + checks);
});

test('bot: perfect memory (skill 1) never mismatches → 3 stars every round; taps hit the leaf it aims at', () => {
  for (const age of AGES) {
    const r = playSession(900 + age, age, 1, { vp: VIEWPORTS[age % 12] });
    assert.strictEqual(r.bot.stats.mismatches, 0); assert.strictEqual(r.bot.stats.misses, 0);
    assert.strictEqual(r.w.stars, 4 * 4 * 3 + 4);
  }
});

test('performance: 10 full sessions simulated in < 6 s', () => {
  const t0 = Date.now();
  for (let i = 0; i < 10; i++) { const r = playSession(500 + i, AGES[i % 5], 0.6); assert.strictEqual(r.w.state, 'sessionDone'); }
  const ms = Date.now() - t0;
  console.log('      10 sessions: ' + ms + ' ms');
  assert.ok(ms < 6000, ms + ' ms');
});

// ======================================================= weather (times of day)
const AMB = [
  { skyTop: '#8FD0F0', skyBottom: '#E8F6E8', horizon: '#E8F6E8', mood: 0, season: 0, name: 'sunny', sun: 1, sunX: 0.24, sunY: 0.10, rays: 0.5, caustics: 0, surface: 0, darkness: 0, moon: 0, stars: 0, night: 0, rain: 0, drips: 0, mist: 0, rainbow: 0 },
  { skyTop: '#A6D8EE', skyBottom: '#EEF5E4', horizon: '#EEF5E4', mood: 1, name: 'breezy', sun: 0.7, sunX: 0.6, sunY: 0.12, rays: 0.2, caustics: 0, surface: 0, darkness: 0, moon: 0, stars: 0, night: 0, rain: 0, mist: 0, rainbow: 0 },
  { skyTop: '#A3B8C2', skyBottom: '#D9E2DA', horizon: '#D9E2DA', mood: 2, name: 'rain', sun: 0.25, rain: 1, drips: 1, wet: 1, darkness: 0.06, night: 0, rays: 0, mist: 0, rainbow: 0 },
  { skyTop: '#A2D8F2', skyBottom: '#F4F6E2', horizon: '#F4F6E2', mood: 3, name: 'rainbow', sun: 0.9, sunX: 0.8, sunY: 0.10, rainbow: 1, wet: 0.4, moon: 0, stars: 0, mist: 0, rain: 0, darkness: 0, night: 0, tint: null }
];
const AMB_KEYS = ['skyTop', 'skyBottom', 'horizon', 'tint', 'raysColor', 'wind', 'current', 'gust', 'windBase', 'sway', 'sun', 'sunX', 'sunY', 'moon', 'moonX', 'moonY', 'stars', 'darkness', 'night',
  'mist', 'rays', 'caustics', 'surface', 'light', 'snow', 'straw', 'rain', 'rainSlant', 'drips', 'rainbow', 'wet', 'cloudSpeed', 'mood', 'season', 'name', 'sunSize'];
/** Relative luminance (0..1) of #RRGGBB. */
const lum = (hx) => { const n = parseInt(hx.slice(1), 16), f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  return 0.2126 * f((n >> 16) & 255) + 0.7152 * f((n >> 8) & 255) + 0.0722 * f(n & 255); };

test('weather: the farm in four weathers (NAMES sunny, breezy, rain, rainbow) — DESIGN §6 skies (the horizon lighter than the top), sun + rays (raysColor), breezy wind ≈ 60 px/s with gusts, rain 1 + drips 1 + wet 1 + darkness 0.06, rainbow 1 only in mood 3, no mist / moon / caustics / surface / stars, clouds in the upper sky (breezy fast, rain grey), 2.5 s crossfade', () => {
  assert.deepStrictEqual(FD.Weather.NAMES, ['sunny', 'breezy', 'rain', 'rainbow']); assert.strictEqual(FD.Weather.SEASONS, FD.Weather.NAMES);
  const wx = new FD.Weather({ width: 1280, height: 720, seed: 1 });
  for (let m = 0; m < 4; m++) {
    wx.setWeather(m, { instant: true });
    const a = wx.ambient, e = AMB[m];
    for (const k of AMB_KEYS) assert.ok(k in a, 'ambient.' + k);
    for (const k in e) assert.strictEqual(a[k], e[k], 'weather ' + m + ' ' + k);
    assert.ok(/^#[0-9A-F]{6}$/.test(a.horizon) && /^#[0-9A-F]{6}$/.test(a.raysColor));
    assert.ok(lum(a.skyBottom) > lum(a.skyTop), 'the horizon is lighter than the top');
    assert.ok(wx.clouds.length >= 1 && wx.clouds.every(c => c.alpha <= 0.9 && c.y <= 0.2 * 720 + 1e-9), 'clouds in the upper sky');
    assert.strictEqual(a.caustics, 0); assert.strictEqual(a.surface, 0); assert.strictEqual(a.stars, 0); assert.strictEqual(a.mist, 0); assert.strictEqual(a.moon, 0);
    assert.strictEqual(a.rainbow, m === 3 ? 1 : 0, 'rainbow only in mood 3');
    assert.strictEqual(a.snow, 0, 'no snow on the farm'); assert.strictEqual(a.straw, m === 1 ? 1 : 0, 'straw blows when breezy');
    assert.ok(a.rain >= 0 && a.rain <= 1 && a.drips >= 0 && a.drips <= 1 && a.wet >= 0 && a.wet <= 1);
    assert.ok(a.rainSlant > 0.08 - 1e-9 && a.rainSlant < 0.2 + 1e-9, 'rain slants ≈ 8° ' + a.rainSlant);
  }
  assert.strictEqual(FD.Weather.MOODS[0].clouds.n, 1); assert.strictEqual(FD.Weather.MOODS[1].clouds.n, 3); assert.strictEqual(FD.Weather.MOODS[2].clouds.n, 3); assert.strictEqual(FD.Weather.MOODS[3].clouds.n, 2);
  assert.ok(FD.Weather.MOODS[2].clouds.grey && !FD.Weather.MOODS[1].clouds.grey);
  assert.ok(FD.Weather.MOODS[1].clouds.speed[0] > 2 * FD.Weather.MOODS[0].clouds.speed[1], 'breezy clouds race');
  assert.ok(Math.abs(FD.Weather.RAIN_SLANT - 8 * Math.PI / 180) < 1e-12);
  const pal = ['#E84A4A', '#3C8DE8', '#FFD23F', '#4CC26B', '#FF9A2E', '#9B6BE0', '#FF8FC0'];
  const chroma = hx => { const n = parseInt(hx.slice(1), 16), r = n >> 16, g = (n >> 8) & 255, b = n & 255; return Math.max(r, g, b) - Math.min(r, g, b); };
  // DESIGN §6 sunny top #8FD0F0 has chroma 97 (0.87 × pink's 112): the top stays < 0.9 ×, the large lower sky < 0.75 ×
  assert.ok(FD.Weather.SKY.every(q => chroma(q.top) < 0.9 * Math.min(...pal.map(chroma)) && chroma(q.bottom) < 0.75 * Math.min(...pal.map(chroma))), 'the sky is calmer than the answer colours');
  assert.ok(FD.Weather.SKY.every(q => lum(q.top) > 0.4 && lum(q.bottom) > 0.6), 'never dark: every weather stays readable');
  const st = new FD.Weather({ width: 1280, height: 720, seed: 1 }); for (let i = 0; i < 60; i++) st.update(1 / 30, { groundY: 630 });
  assert.strictEqual(st.ambient.stars, 0, 'no stars');
  assert.strictEqual(FD.Weather.FADE_TIME, 2.5);
  wx.setWeather(2, { instant: true }); wx.setWeather(3);
  wx.update(0.6, { groundY: 630 }); wx.update(0.65, { groundY: 630 });
  assert.notStrictEqual(wx.ambient.skyTop, '#A3B8C2'); assert.notStrictEqual(wx.ambient.skyTop, '#A2D8F2');
  assert.ok(wx.ambient.rainbow > 0.3 && wx.ambient.rainbow < 0.7 && wx.ambient.rain > 0.3 && wx.ambient.rain < 0.7, 'crossfading ' + wx.ambient.rainbow);
  assert.ok(wx.ambient.raysColor !== '#E8EEEA' && wx.ambient.raysColor !== '#FFF8E0', 'rays colour blends ' + wx.ambient.raysColor);
  wx.update(0.65, { groundY: 630 }); wx.update(0.65, { groundY: 630 }); assert.strictEqual(wx.ambient.skyTop, '#A2D8F2'); assert.strictEqual(wx.ambient.mood, 3); assert.strictEqual(wx.ambient.rainbow, 1); assert.strictEqual(wx.ambient.rain, 0);
  wx.setWeather(2); for (let i = 0; i < 6; i++) wx.update(0.25, { groundY: 630 }); assert.ok(wx.ambient.rain > 0.3 && wx.ambient.rain < 0.9, 'the rain fades in ' + wx.ambient.rain);
  for (let m = 0; m < 4; m++) {
    const w2 = new FD.Weather({ width: 1280, height: 720, seed: 5 + m }); w2.setWeather(m, { instant: true });
    let lo = 1e9, hi = -1e9, sum = 0, n = 0;
    for (let i = 0; i < 1800; i++) { w2.update(1 / 30, { groundY: 630 }); lo = Math.min(lo, w2.ambient.wind); hi = Math.max(hi, w2.ambient.wind); sum += w2.ambient.wind; n++; }
    assert.ok(lo >= 0 && hi <= FD.Weather.WIND_MAX && hi > lo, 'wind ' + m + ' ' + lo + ' ' + hi); assert.strictEqual(w2.ambient.current, w2.ambient.wind);
    if (m === 1) { assert.ok(Math.abs(sum / n - 60) < 12 && hi > 72, 'breezy ≈ 60 px/s with gusts ' + (sum / n) + ' / ' + hi); }
    else assert.ok(hi <= 26, 'a gentle breeze ' + m + ' ' + hi);
  }
});

test('weather: particles per weather (sunny floating glint motes + slow petals; breezy straw strands + tumbling leaves + petals on the wind; rain streaks + drips from the eaves + splash rings; rainbow glints + last drops + air sparkles + petals), hay-dust puff (dust, #F3E2B8 + straw bits), straw + sparkle spray (bubbles / pollen / glitter / straw), petals, splash bursts, cap 140, no birds, deterministic, resize', () => {
  const kinds = [];
  const counts = m => { const w = new FD.Weather({ width: 1280, height: 720, seed: 2 }); w.setWeather(m, { instant: true }); const c = {}; w.particles.forEach(p => { const k = p.kind + ':' + p.sprite; c[k] = (c[k] || 0) + 1; }); return c; };
  assert.deepStrictEqual(counts(0), { 'glint:glint': 10, 'petal:petal': 6 }); assert.deepStrictEqual(counts(1), { 'straw:straw': 19, 'leaf:leaf': 10, 'petal:petal': 6 });
  const c2 = counts(2); assert.ok(c2['rain:rain'] >= 60 && c2['rain:rain'] <= 80 && c2['drip:drip'] === 8 && Object.keys(c2).length === 2, 'rain ' + JSON.stringify(c2));
  assert.deepStrictEqual(counts(3), { 'glint:glint': 12, 'drip:drip': 6, 'glint:sparkle': 8, 'petal:petal': 4 });
  assert.deepStrictEqual(FD.Weather.SPRITES.slice().sort(), ['confetti_a', 'confetti_b', 'dot', 'drip', 'glint', 'leaf', 'petal', 'puff', 'rain', 'ring', 'sparkle', 'star', 'straw'].sort());
  assert.ok(!['snow', 'drift', 'flake'].some(x => FD.Weather.SPRITES.includes(x)), 'no arctic sprites left');
  for (let m = 0; m < 4; m++) {
    const wx = new FD.Weather({ width: 1600, height: 720, seed: 3 }); wx.setWeather(m, { instant: true });
    const seen = {}; let maxN = 0, birds = 0, rainBadAngle = 0, splashes = 0, frontRainMax = 0, groundGlintMoved = 0, moteMove = 0, petalUp = 0, blownMinVx = 1e9, spinning = 0, leafFlip = 0;
    for (let i = 0; i < 900; i++) {
      wx.update(1 / 30, { groundY: 630 });
      if (i % 50 === 0) wx.burst(800, 300, { kind: i % 100 ? 'confetti' : 'petals', n: 30, color: 'red', w: 400 });
      if (i % 50 === 25) { wx.burst(600, 500, { kind: 'dust', w: 120 }); wx.burst(700, 450, { kind: ['bubbles', 'glitter', 'straw', 'pollen'][(i / 50 | 0) % 4] }); }
      maxN = Math.max(maxN, wx.particles.length); birds = Math.max(birds, wx.birds.length);
      for (const p of wx.particles) {
        seen[p.kind] = 1;
        assert.ok(Number.isFinite(p.x + p.y + p.alpha + p.size + p.rot + p.flipX), 'finite ' + p.kind);
        assert.ok(['sky', 'back', 'front'].includes(p.layer));
        assert.ok(FD.Weather.SPRITES.includes(p.sprite), p.sprite);
        assert.ok(p.alpha >= 0 && p.alpha <= 1 + 1e-9, p.kind + ' alpha ' + p.alpha);
        if (p.kind === 'petal') { assert.strictEqual(p.sprite, 'petal'); if (p.age > 0 && p.vy <= 0) petalUp++; assert.ok(p.vy < 40, 'petals drift slowly'); }
        if (p.kind === 'glint') { assert.ok(p.sprite === 'glint' || p.sprite === 'sparkle');
          if (p.float) { if (p.age > 1 && (p.x !== p.hx || p.y !== p.hy)) moteMove++; } else if (p.x !== p.hx || p.y !== p.hy) groundGlintMoved++; }
        if (p.kind === 'straw' || p.kind === 'leaf') { assert.strictEqual(p.sprite, p.kind); if (p.age > 0) blownMinVx = Math.min(blownMinVx, p.vx); if (Math.abs(p.rot) > 1e-6) spinning++; if (p.kind === 'leaf' && p.flipX < 0) leafFlip++; }
        if (p.kind === 'rain') { assert.strictEqual(p.sprite, 'rain'); if (Math.abs(p.rot + wx.ambient.rainSlant) > 1e-9 && p.age > 0) rainBadAngle++; assert.ok(p.vy >= 700 && (p.age === 0 || p.vx > 0), 'falls fast, slanting right');
          if (p.layer === 'front') frontRainMax = Math.max(frontRainMax, p.alpha); }
        if (p.kind === 'drip') assert.strictEqual(p.sprite, 'drip');
        if (p.kind === 'ring') { assert.strictEqual(p.sprite, 'ring'); assert.ok(p.r >= 2 && p.r <= 16); splashes++; }
      }
    }
    assert.ok(maxN <= FD.Weather.CAP, 'cap ' + maxN);
    assert.strictEqual(rainBadAngle, 0, 'rain streaks lean with the slant'); assert.ok(frontRainMax <= 0.5, 'front rain stays light (≤ 0.5, visual QA P2-3) ' + frontRainMax);
    assert.strictEqual(groundGlintMoved, 0, 'ground glints twinkle at fixed spots'); assert.strictEqual(petalUp, 0, 'petals always drift down');
    if (m === 0) assert.ok(moteMove > 0, 'sunny motes float');
    if (m === 1) { assert.ok(blownMinVx > 40, 'straw / leaves blown along the wind ' + blownMinVx); assert.ok(spinning > 0 && leafFlip > 0, 'tumbling'); }
    kinds.push(Object.assign(seen, { birds, splashes }));
  }
  assert.strictEqual(FD.Weather.CAP, 140);
  assert.ok(kinds.every(k => !k.birds && !k.bubble && !k.fish && !k.snow && !k.drift && !k.snowbit && !k.flutter && !k.darter && !k.dew && !k.mist), 'no arctic / jungle things, no birds');
  assert.ok(kinds[0].glint && kinds[0].petal && !kinds[0].rain && !kinds[0].straw && !kinds[0].drip, 'sunny');
  assert.ok(kinds[1].straw && kinds[1].leaf && kinds[1].petal && !kinds[1].glint && !kinds[1].rain, 'breezy');
  assert.ok(kinds[2].rain && kinds[2].drip && kinds[2].ring && kinds[2].droplet && kinds[2].splashes > 0 && !kinds[2].glint && !kinds[2].petal && !kinds[2].straw, 'rain');
  assert.ok(kinds[3].glint && kinds[3].drip && kinds[3].petal && !kinds[3].rain && !kinds[3].straw, 'rainbow');
  assert.ok(kinds.every(k => k.petals && k.confetti && k.puff && k.strawbit && k.bubbles), 'bursts');
  // dust = the hay-dust puff
  assert.strictEqual(FD.Weather.PUFF, '#F3E2B8');
  const sd = new FD.Weather({ width: 1280, height: 720, seed: 2 }); sd.particles.length = 0; sd.burst(400, 500, { kind: 'dust' });
  const dust = sd.particles.filter(p => p.mood === -1); assert.strictEqual(dust.length, 8);
  const puffs = dust.filter(p => p.kind === 'puff'), bits = dust.filter(p => p.kind === 'strawbit');
  assert.ok(puffs.length >= 5 && bits.length >= 2 && bits.length <= 3, 'puffs + 2–3 straw bits');
  assert.ok(puffs.every(p => p.sprite === 'puff' && p.color === '#F3E2B8' && p.layer === 'front' && p.vy < 0 && Math.abs(p.vx) >= 30 && Math.abs(p.vx) <= 90 && p.life >= 0.5 && p.life <= 0.8), 'hay-dust puff');
  assert.ok(bits.every(p => p.sprite === 'straw' && p.vy < 0 && p.rotV !== 0), 'straw bits pop up, spinning');
  const y0 = puffs.map(p => p.y); for (let i = 0; i < 20; i++) sd.update(1 / 60, { groundY: 630 });
  assert.ok(puffs.every((p, i) => p.y < y0[i] && y0[i] - p.y < 20), 'puffs lift slowly');
  for (let i = 0; i < 20; i++) sd.update(1 / 60, { groundY: 630 }); assert.ok(bits.some(p => p.vy > 0), 'the straw bits fall back down');
  for (let i = 0; i < 60; i++) sd.update(1 / 60, { groundY: 630 }); assert.strictEqual(sd.particles.filter(p => p.mood === -1).length, 0, 'gone');
  // bubbles = straw bits + sparkles from the opening doors: spray outward, then fall with light gravity + spin; fade 0.6–0.9 s
  const sb = new FD.Weather({ width: 1280, height: 720, seed: 2 }); sb.particles.length = 0; sb.burst(640, 500, { kind: 'bubbles', n: 9 });
  const bb = sb.particles.filter(p => p.kind === 'bubbles'); assert.strictEqual(bb.length, 9);
  assert.ok(bb.every(p => ['straw', 'sparkle', 'glint'].includes(p.sprite) && p.size >= 4 && p.size <= 12 && p.layer === 'front' && p.life >= 0.6 && p.life <= 0.9 && p.pollen && p.glitter), 'straw + sparkles 4–12 px');
  assert.deepStrictEqual([...new Set(bb.map(p => p.sprite))].sort(), ['glint', 'sparkle', 'straw']);
  assert.ok(bb.every(p => p.straw === (p.sprite === 'straw')));
  const sp0 = bb.map(p => Math.hypot(p.vx, p.vy)); assert.ok(sp0.every(v => v >= 70 && v <= 160), 'sprays out');
  assert.ok(bb.some(p => p.vx < -20) && bb.some(p => p.vx > 20), 'outward to both sides');
  for (let i = 0; i < 30; i++) sb.update(1 / 60, { groundY: 630 });
  const alive = bb.filter(p => sb.particles.includes(p));
  assert.ok(alive.length && alive.every(p => p.vy > 0), 'light gravity: falling after 0.5 s');
  assert.ok(alive.filter(p => p.sprite === 'straw').every(p => Math.abs(p.rotV) >= 5), 'straw spins');
  for (let i = 0; i < 60; i++) sb.update(1 / 60, { groundY: 630 }); assert.strictEqual(sb.particles.filter(p => p.kind === 'bubbles').length, 0, 'faded after their life');
  for (const al of ['pollen', 'glitter', 'straw']) { const sp = new FD.Weather({ width: 1280, height: 720, seed: 2 }); sp.particles.length = 0; sp.burst(640, 500, { kind: al, n: 4 }); assert.strictEqual(sp.particles.filter(p => p.kind === 'bubbles').length, 4, 'alias kind ' + al); }
  // petals = daisy petals + little leaves tossed up
  const sf = new FD.Weather({ width: 1280, height: 720, seed: 2 }); sf.particles.length = 0; sf.burst(640, 300, { kind: 'petals', n: 12 });
  assert.ok(sf.particles.every(p => p.sprite === 'petal' || p.sprite === 'leaf'), 'petals + leaves');
  // splash: a ring growing 2 → ≤ 16 px + 2–3 droplets hopping out
  const ss = new FD.Weather({ width: 1280, height: 720, seed: 2 }); ss.particles.length = 0; ss.burst(300, 640, { kind: 'splash' });
  const ring = ss.particles.find(p => p.kind === 'ring'), drops = ss.particles.filter(p => p.kind === 'droplet');
  assert.ok(ring && ring.r === 2 && drops.length >= 2 && drops.length <= 3 && drops.every(d => d.vy < 0 && d.sprite === 'dot'));
  const r0 = ring.r; for (let i = 0; i < 10; i++) ss.update(1 / 60, { groundY: 630 }); assert.ok(ring.r > r0 && ring.alpha < 0.6, 'the ring grows and fades');
  for (let i = 0; i < 30; i++) ss.update(1 / 60, { groundY: 630 }); assert.strictEqual(ss.particles.filter(p => p.mood === -1).length, 0, 'splash gone');
  // deterministic for any dt split; resize
  for (const m of [1, 2]) {
    const a = new FD.Weather({ width: 1280, height: 720, seed: 4 }), b = new FD.Weather({ width: 1280, height: 720, seed: 4 });
    a.setWeather(m, { instant: true }); b.setWeather(m, { instant: true });
    for (let i = 0; i < 120; i++) a.update(1 / 30, { groundY: 630 });
    for (let i = 0; i < 240; i++) b.update(1 / 60, { groundY: 630 });
    assert.deepStrictEqual(a.particles.map(p => [p.kind, Math.round(p.x * 100)]), b.particles.map(p => [p.kind, Math.round(p.x * 100)]));
    a.resize(720, 1556); assert.strictEqual(a.width, 720);
    for (let i = 0; i < 60; i++) a.update(1 / 30, { groundY: 1404 });
    assert.ok(a.particles.every(p => Number.isFinite(p.x)));
  }
  const c = new FD.Weather({ width: 1280, height: 720, seed: 4 }); c.setWeather(2, { instant: true }); c.setWeather(3);
  for (let i = 0; i < 300; i++) c.update(1 / 30, { groundY: 630 });
  assert.ok(!c.particles.some(p => p.kind === 'rain'), 'the shower stops for the rainbow'); assert.ok(c.particles.filter(p => p.kind === 'glint').length >= 18);
  assert.ok(c.particles.filter(p => p.kind === 'drip').length <= 6, 'only the last drops');
});

// ======================================================= run
(async () => {
  let pass = 0, fail = 0;
  const only = process.argv[2];
  for (const t of tests) {
    if (only && !t.name.includes(only)) continue;
    const t0 = Date.now();
    try { await t.fn(); pass++; console.log('  ✓ ' + t.name + ' (' + (Date.now() - t0) + ' ms)'); }
    catch (e) { fail++; console.log('  ✗ ' + t.name + '\n      ' + (e && e.stack ? e.stack.split("\n").slice(0, 8).join('\n      ') : e)); }
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
