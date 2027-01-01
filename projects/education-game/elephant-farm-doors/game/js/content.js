/* Toto's Barn Doors — FD.PALETTE, FD.FARM, FD.FARM_HOMES (= FD.ARCTIC* / FD.JUNGLE* / FD.SEA* aliases), FD.ANIMALS, FD.HOMES, FD.THINGS, FD.AGE_TOPICS, FD.WORDS, FD.Content
 * (pure + deterministic; DESIGN §5, docs/MECHANICS.md §3)
 *
 *   Farm friends (DESIGN §5): topics animals / size / homes use FD.FARM and FD.FARM_HOMES (sprites animal_<a>, home_<h>);
 *   the letter topics (initial) keep the land FD.ANIMALS / FD.WORDS; FD.HOMES / FD.HOME_LIST (land) stay for old callers.
 *
 *   FD.Content.makeRound(topic, { age, lang, rng, roundIndex, history, pairs?, peek? }) → round
 *        history (optional) = the summaries (round.sum) of the earlier rounds of THIS chapter, oldest first; the world
 *        passes it so no two consecutive rounds show the same set of faces. pairs / peek override the age tables
 *        (FD.CONFIG.pairsByAge / peekByAge, playtest tuning).
 *   FD.Content.makeTalk(topic,  { age, lang, rng })  → talk
 *   FD.Content.validate(round)  → null | 'reason'     (self-check, called by makeRound: every round is solvable)
 *   FD.Content.topicsFor(age)   → the 4 chapter topics (age ≥ 7 uses 7, < 3 uses 3)
 *
 * round = { topic, promptKey:'p.<topic>', params:{ n (pairs) }, pairs:N, peek (s),
 *   cards:[{ id:'c0'…, key, face, nameKind, nameValue, size?, word?, obj? }],   // 2·N stones, shuffled = grid slot order
 *   pairInfo:{ <key>: { nameKind, nameValue, parity?, animal?, home?, word?, text?, lower?, obj? } },
 *   seed (uint32), sum:{ set, values } }
 *
 * Faces (what FD.DoorArt draws in the hay nook behind the open barn doors):
 *   color  {kind, value:c, color:c, obj}                 → FD.DoorArt.drawThing(obj, c): tractor bucket boot ball kite can
 *   shape  {kind, value:s, shape:s, color:c}             → a shape (circle square triangle star heart rect)
 *   animal {kind, value:a, sprite:'animal_<a>', scale:1|0.6, size?:'big'|'small'}
 *   home   {kind, value:h, sprite:'home_<h>', animal:a}  → the farm friend's home (homes topic: FD.FARM_HOMES)
 *   dots   {kind, value:n, n, parity?}                   → n round lights in a dice layout (≤ 12)
 *   number {kind, value:n, n, text:'7', parity?}         → numeral   (parity 'odd'|'even' → coloured geode ring, oddeven only)
 *   letter {kind, value:'A', text:'A'}                    text {kind, value:'2 + 3', text:'2 + 3'}
 * Door names (what Toto says when a hatch's doors swing open): color/color (+ card.obj: "a red tractor"), shape/shape, animal/animal
 *   (+ card.size 'big'|'small' in size rounds), home/home, dots/dots (n — "one, two, three"), number/number, letter/letter
 *   (as shown: 'a' on a small-letter stone), sum/'2 + 3', diff/'5 − 2'. pairInfo names the PAIR for the match line
 *   (count: number n; initial: letter + animal …; homes: animal + home; colors: + obj when both stones show the same thing).
 */
(function (FD) {
  'use strict';

  FD.PALETTE = {
    red:    { fill: '#E84A4A', dark: '#A8282E' },
    blue:   { fill: '#3C8DE8', dark: '#1F5BA8' },
    yellow: { fill: '#FFD23F', dark: '#C99A12' },
    green:  { fill: '#4CC26B', dark: '#2A8343' },
    orange: { fill: '#FF9A2E', dark: '#C4650C' },
    purple: { fill: '#9B6BE0', dark: '#6840A8' },
    pink:   { fill: '#FF8FC0', dark: '#C9558A' }     // an answer colour from age 5 (DESIGN §3)
  };
  var COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'];
  var COLORS5 = COLORS.concat(['pink']);

  FD.ANIMALS = ['dog', 'cat', 'bird', 'fish', 'bee', 'rabbit', 'duck', 'hen', 'spider'];
  // homes topic (age 4–5; ported from Gigi's windows): every animal has exactly one home and every home belongs to exactly one animal
  FD.HOMES = { dog: 'kennel', cat: 'basket', bird: 'nest', fish: 'bowl', bee: 'hive', rabbit: 'hutch', duck: 'pond', hen: 'coop', spider: 'web' };
  FD.HOME_LIST = FD.ANIMALS.map(function (a) { return FD.HOMES[a]; });
  // farm friends (DESIGN §5): the animals / size / homes topics. Every farm friend has exactly one home and every home belongs
  // to exactly one friend (validate() re-checks it). dog / rabbit / duck / hen are also land words (letter topics) — same sprites.
  FD.FARM = ['cow', 'pig', 'hen', 'duck', 'dog', 'rabbit'];
  FD.FARM_HOMES = { cow: 'barn', pig: 'mud', hen: 'coop', duck: 'pond', dog: 'kennel', rabbit: 'hutch' };
  FD.FARM_HOME_LIST = FD.FARM.map(function (a) { return FD.FARM_HOMES[a]; });
  // old names (Yuki's / Bin's / Suri's code and tests): the SAME objects, so a change to one is a change to the others
  FD.ARCTIC = FD.FARM; FD.ARCTIC_HOMES = FD.FARM_HOMES; FD.ARCTIC_HOME_LIST = FD.FARM_HOME_LIST;
  FD.JUNGLE = FD.FARM; FD.JUNGLE_HOMES = FD.FARM_HOMES; FD.JUNGLE_HOME_LIST = FD.FARM_HOME_LIST;
  FD.SEA = FD.FARM; FD.SEA_HOMES = FD.FARM_HOMES; FD.SEA_HOME_LIST = FD.FARM_HOME_LIST;
  // colour things (drawn by FD.DoorArt.drawThing in an answer colour); 'can' = a watering can
  FD.THINGS = ['tractor', 'bucket', 'boot', 'ball', 'kite', 'can'];

  FD.AGE_TOPICS = {
    3: ['colors', 'shapes', 'size', 'animals'],
    4: ['colors', 'shapes', 'count', 'homes'],
    5: ['shapes', 'count', 'letters', 'homes'],
    6: ['lower', 'initial', 'add', 'count'],
    7: ['initial', 'add', 'sub', 'oddeven']
  };
  var ALL_TOPICS = ['colors', 'size', 'shapes', 'count', 'animals', 'homes', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
  // every age has a POOL of ≥ 5 topics; a session plays 4 of them (rotating, so "Play again" differs)
  FD.AGE_POOLS = {
    3: ['colors', 'shapes', 'size', 'animals', 'count'],
    4: ['colors', 'shapes', 'count', 'homes', 'animals', 'size'],
    5: ['shapes', 'count', 'letters', 'homes', 'animals', 'colors'],
    6: ['lower', 'initial', 'add', 'count', 'shapes'],   // 'letters' (capital ↔ picture) is the age-5 twin of 'initial'
    7: ['initial', 'add', 'sub', 'oddeven', 'count']
  };
  // easiest first (a chapter list is always sorted by this)
  var DIFFICULTY = ['colors', 'animals', 'size', 'shapes', 'letters', 'count', 'homes', 'lower', 'initial', 'add', 'sub', 'oddeven'];

  // ---- tables (DESIGN §5.1)
  var PAIRS = { 3: [2, 2, 3, 3], 4: [2, 3, 4, 4], 5: [3, 4, 5, 5], 6: [3, 4, 5, 6], 7: [3, 4, 5, 6] };   // pairs per round
  var PEEK = { 3: 3.5, 4: 2.5, 5: 2.0, 6: 1.5, 7: 1.5 };            // s all cards stay face up at the round start
  var MAX_PAIRS = 6;                                                // ≤ 12 cards (DESIGN §8)
  var SMALL_SCALE = 0.72;                                            // 'size' topic: the small animal is 0.6× the big one
  var COUNT_RANGE = { 3: [1, 4], 4: [1, 5], 5: [1, 10], 6: [1, 12], 7: [1, 12] };
  var WARM_COUNT_MAX = 3;                                           // warm-up count round (ages ≤ 4) uses 1–3 only
  var ODDEVEN_MAX = 12;
  var ADD_MAX = { 6: 10, 7: 20 };                                   // sums within 10 (age 6) / 20 (age 7)
  var SUB_MAX = 10;                                                 // take away within 10
  var SHAPES = ['circle', 'square', 'triangle', 'star', 'heart'];   // + 'rect' from age 5
  var LETTER_POOL = { en: 'ABCDEFGHIKLMNOPRSTUW', vi: 'ABCDEGHIKLMNOPSTUVXY' };
  var LOWER_SKIP = 'IL';                                            // capital I and small l look alike: neither in 'lower'
  var MINUS = '−';

  function Wd(word, animal, initial) { return { word: word, sprite: 'animal_' + animal, animal: animal, initial: initial }; }
  FD.WORDS = {
    en: [Wd('dog', 'dog', 'D'), Wd('cat', 'cat', 'C'), Wd('bird', 'bird', 'B'), Wd('fish', 'fish', 'F'), Wd('bee', 'bee', 'B'),
      Wd('rabbit', 'rabbit', 'R'), Wd('duck', 'duck', 'D'), Wd('hen', 'hen', 'H'), Wd('spider', 'spider', 'S')],
    // VN kindergartens teach ch / th / nh as their own sounds: chó, chim, thỏ, nhện are left out (DESIGN §6.1).
    vi: [Wd('mèo', 'cat', 'M'), Wd('cá', 'fish', 'C'), Wd('ong', 'bee', 'O'), Wd('vịt', 'duck', 'V'), Wd('gà', 'hen', 'G')]
  };

  /* Colour-blind / toddler safety: up to age 5 (COLOR_SAFE_MAX_AGE) never blue+purple, red+green, yellow+orange or
   * green+orange in one round, and no pink (QA visual P3-10: blue+purple ΔE00 1.2 under deuteranopia at age 5). */
  var COLOR_SAFE_MAX_AGE = 5;
  var SAME_THING_MAX_AGE = 4;   // colours: up to age 4 both stones of a pair show the same thing, from 5 two different things
  var CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange']];
  function clash(cs) {
    for (var i = 0; i < CLASH.length; i++) if (cs.indexOf(CLASH[i][0]) >= 0 && cs.indexOf(CLASH[i][1]) >= 0) return true;
    return false;
  }
  var SAFE_SETS = (function () {     // every largest clash-free set (6 sets of 3 colours)
    var sets = [], best = 0;
    for (var m = 1; m < 64; m++) {
      var cs = COLORS.filter(function (c, i) { return m & (1 << i); });
      if (clash(cs)) continue;
      if (cs.length > best) { best = cs.length; sets = []; }
      if (cs.length === best) sets.push(cs);
    }
    return sets;
  })();
  var SAFE_MAX = SAFE_SETS[0].length;   // 3: a colour round below age 5 has at most 3 pairs
  // age ≤ 3 (TODDLER_MAX_AGE): red + orange never together either (QA P3: the striped ball / kite look alike in red and orange)
  var TODDLER_MAX_AGE = 3, CLASH3 = CLASH.concat([['red', 'orange']]);
  function clash3(cs) { for (var i = 0; i < CLASH3.length; i++) if (cs.indexOf(CLASH3[i][0]) >= 0 && cs.indexOf(CLASH3[i][1]) >= 0) return true; return false; }
  var SAFE_SETS3 = SAFE_SETS.filter(function (set) { return !clash3(set); });   // 4 sets of 3 colours
  function safeSets(age) { return age <= TODDLER_MAX_AGE ? SAFE_SETS3 : SAFE_SETS; }

  function ageOf(a) { a = Math.round(+a || 4); return a < 3 ? 3 : a > 7 ? 7 : a; }
  function langOf(l) { return l === 'vi' ? 'vi' : 'en'; }
  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
  function shapesFor(age) { return age >= 5 ? SHAPES.concat(['rect']) : SHAPES.slice(); }
  function letterPool(lang, topic) {
    var P = LETTER_POOL[langOf(lang)].split('');
    return topic === 'lower' ? P.filter(function (c) { return LOWER_SKIP.indexOf(c) < 0; }) : P;
  }
  function parityOf(n) { return n % 2 ? 'odd' : 'even'; }
  /** Distinct initials available for 'initial' in a language (one word per initial in a round). */
  function initialsOf(lang) { var s = []; FD.WORDS[langOf(lang)].forEach(function (w) { if (s.indexOf(w.initial) < 0) s.push(w.initial); }); return s; }

  /** The most pairs a topic can hold at an age / language (colour safety, word lists). */
  function maxPairs(topic, age, lang) {
    if (topic === 'colors') return age <= COLOR_SAFE_MAX_AGE ? SAFE_MAX : COLORS5.length;
    if (topic === 'shapes') return shapesFor(age).length;
    // initial: at least one word stays out of every round, so consecutive rounds can differ (vi: 5 words → ≤ 4 pairs)
    if (topic === 'initial' || topic === 'letters') return Math.min(initialsOf(lang).length, FD.WORDS[langOf(lang)].length - 1);
    if (topic === 'size' || topic === 'animals' || topic === 'homes') return FD.SEA.length;
    return MAX_PAIRS;
  }
  function pairsFor(topic, age, lang, ri, tbl) {
    var t = (tbl && tbl[age]) || PAIRS[age];
    var n = t[Math.min(ri, t.length - 1)];
    return Math.max(2, Math.min(n, MAX_PAIRS, maxPairs(topic, age, lang)));
  }

  /** Prefer values the previous round did not show (variety), filling up with the rest. */
  function freshSample(rng, pool, n, prevVals) {
    var fresh = rng.shuffle(pool.filter(function (v) { return prevVals.indexOf(v) < 0; }));
    var old = rng.shuffle(pool.filter(function (v) { return prevVals.indexOf(v) >= 0; }));
    // keep ~1/3 of a round's values from the previous one when the pool is small, so sets still differ
    return fresh.concat(old).slice(0, n);
  }

  function card(key, face, nameKind, nameValue, extra) {
    var c = { id: null, key: key, face: face, nameKind: nameKind, nameValue: nameValue };
    if (extra) for (var k in extra) c[k] = extra[k];
    return c;
  }

  function makeRound(topic, o) {
    o = o || {};
    var age = ageOf(o.age), lang = langOf(o.lang), rng = o.rng || new FD.RNG(1), ri = o.roundIndex || 0, hist = o.history || [];
    if (ALL_TOPICS.indexOf(topic) < 0) throw new Error('FD.Content: unknown topic ' + topic);
    var prev = hist.length ? hist[hist.length - 1] : null;
    var N = o.pairs ? Math.max(2, Math.min(o.pairs, MAX_PAIRS, maxPairs(topic, age, lang))) : pairsFor(topic, age, lang, ri, o.pairsByAge);
    var r = null;
    // re-roll until the faces differ from EVERY earlier round of this chapter (QA P3); after 40 tries at least from the previous one
    var seen = function (q) { for (var k = 0; k < hist.length; k++) if (hist[k].set === q.sum.set) return true; return false; }, fallback = null;
    for (var attempt = 0; attempt < 40; attempt++) {
      r = build(topic, age, lang, rng, ri, N, prev);
      if (!seen(r)) break;
      if (!fallback && (!prev || r.sum.set !== prev.set)) fallback = r;
      if (attempt === 39 && fallback) r = fallback;
    }
    r.age = age;
    r.peek = o.peek !== undefined ? o.peek : (o.peekByAge && o.peekByAge[age] !== undefined ? o.peekByAge[age] : PEEK[age]);
    var err = validate(r);
    if (err) throw new Error('FD.Content: invalid round (' + topic + '): ' + err);
    return r;
  }

  function build(topic, age, lang, rng, ri, N, prev) {
    var cards = [], info = {}, i, warm = ri === 0;
    var pv = prev ? prev.values : [];
    var add = function (c) { cards.push(c); };
    switch (topic) {
      case 'colors': {
        // the clash-free set sharing the fewest colours with the previous round (playtest P2-5: colours repeated too often)
        var pool;
        if (age <= COLOR_SAFE_MAX_AGE) {
          var sets = rng.shuffle(safeSets(age).slice()), bestN = 99;
          for (var si = 0; si < sets.length; si++) {
            var shared = sets[si].filter(function (v) { return pv.indexOf(v) >= 0; }).length;
            if (shared < bestN) { bestN = shared; pool = sets[si].slice(); }
          }
        } else pool = COLORS5.slice();
        var cs = freshSample(rng, pool, N, pv);
        // ages ≤ 4: ONE thing for the whole round (both stones of a pair show it; the colour is the only cue);
        // age 5+: the two stones of a pair show two DIFFERENT things of the same colour.
        var prevObj = prev && prev.obj, things = rng.shuffle(FD.THINGS.filter(function (t) { return t !== prevObj; })), one = things[0];
        for (i = 0; i < N; i++) {
          var c = cs[i], k = 'c:' + c, oa, ob;
          if (age <= SAME_THING_MAX_AGE) { oa = ob = one; }
          else { var tw = rng.sample(FD.THINGS, 2); oa = tw[0]; ob = tw[1]; }
          add(card(k, { kind: 'color', value: c, color: c, obj: oa }, 'color', c, { obj: oa }));
          add(card(k, { kind: 'color', value: c, color: c, obj: ob }, 'color', c, { obj: ob }));
          info[k] = { nameKind: 'color', nameValue: c };
          if (oa === ob) info[k].obj = oa;
        }
        break;
      }
      case 'shapes': {
        var sp = freshSample(rng, shapesFor(age), N, pv);
        var cols = rng.shuffle((age >= 5 ? COLORS5 : COLORS).slice());
        for (i = 0; i < N; i++) {
          var s = sp[i], ks = 's:' + s, ca, cb;
          if (age <= 4) { ca = cb = cols[i % cols.length]; }       // every shape its own colour, the pair shares it
          else {                                                   // real shape matching: the two cards differ in colour
            ca = cols[(2 * i) % cols.length]; cb = cols[(2 * i + 1) % cols.length];
            if (rng.chance(0.5)) { var tmp = ca; ca = cb; cb = tmp; }
          }
          add(card(ks, { kind: 'shape', value: s, shape: s, color: ca }, 'shape', s));
          add(card(ks, { kind: 'shape', value: s, shape: s, color: cb }, 'shape', s));
          info[ks] = { nameKind: 'shape', nameValue: s };
        }
        break;
      }
      case 'size':
      case 'animals': {
        var an = freshSample(rng, FD.SEA, N, pv);
        for (i = 0; i < N; i++) {
          var a = an[i], ka = (topic === 'size' ? 'z:' : 'a:') + a, spr = 'animal_' + a;
          if (topic === 'size') {
            add(card(ka, { kind: 'animal', value: a, sprite: spr, scale: 1, size: 'big' }, 'animal', a, { size: 'big' }));
            add(card(ka, { kind: 'animal', value: a, sprite: spr, scale: SMALL_SCALE, size: 'small' }, 'animal', a, { size: 'small' }));
          } else {
            for (var u = 0; u < 2; u++) add(card(ka, { kind: 'animal', value: a, sprite: spr, scale: 1 }, 'animal', a));
          }
          info[ka] = { nameKind: 'animal', nameValue: a };
        }
        break;
      }
      case 'homes': {
        // the farm friend ↔ its home (cow ↔ barn …); homes are empty pictures so the pair is a real match
        var ah = freshSample(rng, FD.SEA, N, pv);
        for (i = 0; i < N; i++) {
          var an2 = ah[i], hm = FD.SEA_HOMES[an2], kh = 'h:' + an2;
          add(card(kh, { kind: 'animal', value: an2, sprite: 'animal_' + an2, scale: 1 }, 'animal', an2));
          add(card(kh, { kind: 'home', value: hm, sprite: 'home_' + hm, animal: an2 }, 'home', hm));
          info[kh] = { nameKind: 'animal', nameValue: an2, animal: an2, home: hm };
        }
        break;
      }
      case 'count':
      case 'oddeven': {
        var lo = 1, hi = topic === 'oddeven' ? ODDEVEN_MAX : COUNT_RANGE[age][1];
        if (topic === 'count' && warm && age <= 4) hi = Math.min(hi, WARM_COUNT_MAX);
        var nums;
        if (topic === 'oddeven') {        // both parities in every round
          var odd = rng.shuffle(range(lo, hi).filter(function (v) { return v % 2; })), even = rng.shuffle(range(lo, hi).filter(function (v) { return !(v % 2); }));
          var nOdd = Math.max(1, Math.min(N - 1, rng.int(Math.floor(N / 2), Math.ceil(N / 2))));
          nums = freshSample(rng, odd, nOdd, pv).concat(freshSample(rng, even, N - nOdd, pv));
        } else nums = freshSample(rng, range(lo, Math.max(hi, lo + N - 1)), N, pv);
        for (i = 0; i < N; i++) {
          var n = nums[i], kn = 'n:' + n, ex = topic === 'oddeven' ? { parity: parityOf(n) } : null;
          var fn = { kind: 'number', value: n, n: n, text: String(n) }, fd = { kind: 'dots', value: n, n: n };
          if (ex) { fn.parity = fd.parity = ex.parity; }
          add(card(kn, fn, 'number', n));
          add(card(kn, fd, 'dots', n));
          info[kn] = { nameKind: 'number', nameValue: n };
          if (ex) info[kn].parity = ex.parity;
        }
        break;
      }
      case 'lower': {
        var ls = freshSample(rng, letterPool(lang, topic), N, pv);
        for (i = 0; i < N; i++) {
          var L = ls[i], kl = 'L:' + L;
          add(card(kl, { kind: 'letter', value: L, text: L }, 'letter', L));
          var L2 = topic === 'lower' ? L.toLowerCase() : L;
          add(card(kl, { kind: 'letter', value: L2, text: L2 }, 'letter', L2));
          info[kl] = { nameKind: 'letter', nameValue: L };
          if (topic === 'lower') info[kl].lower = L2;
        }
        break;
      }
      case 'letters':     // age 5 (REQUIREMENT): a capital letter ↔ a picture whose word starts with it
      case 'initial': {
        // one word per initial: pick N initials, then a word for each
        var W = FD.WORDS[lang], inits = freshSample(rng, initialsOf(lang), N, pv);
        for (i = 0; i < N; i++) {
          var I = inits[i], wd = rng.pick(W.filter(function (w) { return w.initial === I; })), ki = 'I:' + I;
          add(card(ki, { kind: 'letter', value: I, text: I }, 'letter', I));
          add(card(ki, { kind: 'animal', value: wd.animal, sprite: wd.sprite, scale: 1 }, 'animal', wd.animal, { word: wd.word }));
          info[ki] = { nameKind: 'letter', nameValue: I, animal: wd.animal, word: wd.word };
        }
        break;
      }
      case 'add':
      case 'sub': {
        var isAdd = topic === 'add', top = isAdd ? ADD_MAX[age] || 10 : SUB_MAX;
        var answers = isAdd ? range(2, top) : range(0, top - 1);
        if (warm) answers = answers.filter(function (v) { return isAdd ? v <= 6 : v <= 4; });
        var ans = freshSample(rng, answers, N, pv);
        for (i = 0; i < N; i++) {
          var v = ans[i], x, y;
          if (isAdd) { x = rng.int(1, v - 1); y = v - x; }
          else { x = rng.int(Math.max(v + 1, warm ? 2 : 3), warm ? Math.min(top, v + 4) : top); if (x <= v) x = v + 1; y = x - v; }
          var txt = x + (isAdd ? ' + ' : ' ' + MINUS + ' ') + y, kv = 'v:' + v;
          add(card(kv, { kind: 'text', value: txt, text: txt }, isAdd ? 'sum' : 'diff', txt));
          add(card(kv, { kind: 'number', value: v, n: v, text: String(v) }, 'number', v));
          info[kv] = { nameKind: 'number', nameValue: v, text: txt };
        }
        break;
      }
    }
    rng.shuffle(cards);
    for (i = 0; i < cards.length; i++) cards[i].id = 'c' + i;
    var keys = Object.keys(info).sort();
    var values = keys.map(function (k) { return info[k].nameValue; });
    var set = topic + ':' + cards.map(function (c) { return c.key + '/' + JSON.stringify(c.face); }).sort().join('|');
    return { topic: topic, promptKey: 'p.' + topic, params: { n: N }, pairs: N, peek: 0, cards: cards, pairInfo: info,
      seed: (rng.next() * 4294967296) >>> 0, sum: { set: set, values: values, obj: topic === 'colors' && age <= SAME_THING_MAX_AGE && cards.length ? cards[0].face.obj : null } };
  }

  // ---------------- self-check ----------------
  var FACE_KINDS = ['color', 'shape', 'dots', 'number', 'letter', 'text', 'animal', 'home'];
  var NAME_KINDS = ['color', 'shape', 'animal', 'home', 'dots', 'number', 'letter', 'sum', 'diff'];
  var WORD_INIT = {};
  (function () { for (var l in FD.WORDS) { WORD_INIT[l] = {}; FD.WORDS[l].forEach(function (w) { WORD_INIT[l][w.animal + '|' + w.word] = w.initial; }); } })();
  function evalText(t) {
    var m = /^(\d+) ([+−]) (\d+)$/.exec(t); if (!m) return NaN;
    return m[2] === '+' ? +m[1] + +m[3] : +m[1] - +m[3];
  }
  /** Do two faces really "go together" for the topic? Independent re-derivation from the faces alone. */
  function facesMatch(topic, a, b) {
    var A = a.face, B = b.face;
    switch (topic) {
      case 'colors': return A.kind === 'color' && B.kind === 'color' && A.color === B.color && FD.THINGS.indexOf(A.obj) >= 0 && FD.THINGS.indexOf(B.obj) >= 0;
      case 'homes': {
        var an = A.kind === 'animal' ? A : B.kind === 'animal' ? B : null, ho = an === A ? B : A;
        return !!an && ho.kind === 'home' && FD.SEA_HOMES[an.value] === ho.value && ho.animal === an.value;
      }
      case 'shapes': return A.kind === 'shape' && B.kind === 'shape' && A.shape === B.shape;
      case 'animals': return A.kind === 'animal' && B.kind === 'animal' && FD.SEA.indexOf(A.value) >= 0 && A.sprite === B.sprite && A.scale === B.scale;
      case 'size': return A.kind === 'animal' && B.kind === 'animal' && FD.SEA.indexOf(A.value) >= 0 && A.sprite === B.sprite && A.scale !== B.scale;
      case 'count': case 'oddeven': {
        var num = A.kind === 'number' ? A : B.kind === 'number' ? B : null, dot = A.kind === 'dots' ? A : B.kind === 'dots' ? B : null;
        if (!num || !dot || num.n !== dot.n || +num.text !== num.n) return false;
        return topic === 'count' || (num.parity === parityOf(num.n) && dot.parity === num.parity);
      }
      case 'lower': {
        if (A.kind !== 'letter' || B.kind !== 'letter') return false;
        var up = A.text === A.text.toUpperCase() ? A : B, lo = up === A ? B : A;
        return up.text !== lo.text && lo.text === up.text.toLowerCase() && LOWER_SKIP.indexOf(up.text) < 0;
      }
      case 'letters':
      case 'initial': {
        var le = A.kind === 'letter' ? a : B.kind === 'letter' ? b : null, pic = le === a ? b : a;
        if (!le || pic.face.kind !== 'animal') return false;
        for (var l in WORD_INIT) if (WORD_INIT[l][pic.face.value + '|' + pic.word] === le.face.text) return true;
        return false;
      }
      case 'add': case 'sub': {
        var tx = A.kind === 'text' ? A : B.kind === 'text' ? B : null, nb = tx === A ? B : A;
        return !!tx && nb.kind === 'number' && evalText(tx.text) === nb.n && evalText(tx.text) >= 0;
      }
    }
    return false;
  }

  /** Static self-check of the farm tables: every farm friend has one home, every home is unique (DESIGN §5). */
  function seaTablesOk() {
    var seen = {};
    for (var i = 0; i < FD.SEA.length; i++) {
      var h = FD.SEA_HOMES[FD.SEA[i]];
      if (!h || seen[h]) return false;
      seen[h] = 1;
    }
    return Object.keys(FD.SEA_HOMES).length === FD.SEA.length;
  }
  function validate(r) {
    if (!seaTablesOk()) return 'farm homes not unique';
    if (!r || !r.cards || !r.cards.length) return 'no cards';
    if (r.cards.length !== 2 * r.pairs) return 'cards ≠ 2·pairs';
    if (r.cards.length > 2 * MAX_PAIRS) return 'too many cards';
    if (r.pairs < 2) return 'fewer than 2 pairs';
    if (!(r.peek > 0)) return 'no peek time';
    var ids = {}, byKey = {}, i, c;
    for (i = 0; i < r.cards.length; i++) {
      c = r.cards[i];
      if (!c.id || ids[c.id]) return 'bad / duplicate id';
      ids[c.id] = 1;
      if (!c.key) return 'no key';
      if (!c.face || FACE_KINDS.indexOf(c.face.kind) < 0) return 'bad face kind';
      if (c.face.value === undefined || c.face.value === null) return 'face without value';
      if (c.face.color && !FD.PALETTE[c.face.color]) return 'bad colour ' + c.face.color;
      if (c.face.kind === 'animal' && ((r.topic === 'initial' || r.topic === 'letters' ? FD.ANIMALS : FD.SEA).indexOf(c.face.value) < 0 || c.face.sprite !== 'animal_' + c.face.value)) return 'bad animal';
      if (c.face.kind === 'home' && (FD.SEA_HOME_LIST.indexOf(c.face.value) < 0 || c.face.sprite !== 'home_' + c.face.value)) return 'bad home';
      if (c.face.kind === 'color' && FD.THINGS.indexOf(c.face.obj) < 0) return 'colour face without a thing';
      if (c.face.kind === 'dots' && !(c.face.n >= 1 && c.face.n <= 12)) return 'dots out of 1–12';
      if (NAME_KINDS.indexOf(c.nameKind) < 0 || c.nameValue === undefined || c.nameValue === null) return 'no name';
      (byKey[c.key] = byKey[c.key] || []).push(c);
    }
    var keys = Object.keys(byKey);
    if (keys.length !== r.pairs) return 'keys ≠ pairs';
    for (i = 0; i < keys.length; i++) {
      var pr = byKey[keys[i]];
      if (pr.length !== 2) return 'key ' + keys[i] + ' on ' + pr.length + ' cards';
      if (!facesMatch(r.topic, pr[0], pr[1])) return 'pair ' + keys[i] + ' does not match';
      if (!r.pairInfo[keys[i]] || NAME_KINDS.indexOf(r.pairInfo[keys[i]].nameKind) < 0) return 'no pair info';
      // no card may also match a card of another pair (every pair is unambiguous)
      for (var j = 0; j < keys.length; j++) if (j !== i) {
        var q = byKey[keys[j]];
        for (var x = 0; x < 2; x++) for (var y = 0; y < 2; y++) if (facesMatch(r.topic, pr[x], q[y])) return 'ambiguous ' + keys[i] + '/' + keys[j];
      }
    }
    if (r.topic === 'colors') {
      var cs = keys.map(function (k) { return r.pairInfo[k].nameValue; });
      if (r.age <= COLOR_SAFE_MAX_AGE && (clash(cs) || cs.indexOf('pink') >= 0)) return 'colour clash';
      if (r.age <= TODDLER_MAX_AGE && clash3(cs)) return 'colour clash (toddler: red + orange)';
      for (i = 0; i < keys.length; i++) {
        var pp = byKey[keys[i]], same = pp[0].face.obj === pp[1].face.obj;
        if (r.age <= SAME_THING_MAX_AGE ? !same : same) return 'colour pair things (' + keys[i] + ')';
      }
    }
    return null;
  }

  // ---------------- Talk time ----------------
  function choicesFrom(rng, kind, answer, pool, count) {
    var vals = [answer], p2 = rng.shuffle(pool.filter(function (v) { return v !== answer; }));
    for (var i = 0; vals.length < count && i < p2.length; i++) if (vals.indexOf(p2[i]) < 0) vals.push(p2[i]);
    rng.shuffle(vals);
    var ch = [], ans = null;
    for (var j = 0; j < vals.length; j++) { ch.push({ id: 'c' + j, kind: kind, value: vals[j] }); if (vals[j] === answer) ans = 'c' + j; }
    return { choices: ch, answerId: ans };
  }
  function numberDistractors(ans, lo, hi) {
    var d = [], c = [ans - 1, ans + 1, ans - 2, ans + 2, ans + 3, ans - 3];
    for (var i = 0; i < c.length; i++) if (c[i] >= lo && c[i] <= hi) d.push(c[i]);
    return d;
  }

  /* talk = { topic, promptKey:'talk.<topic>', params, show: a card face (or null), choices:[{id, kind, value}], answerId }
   *   colors   show color face → which colour?        shapes  show shape face → which shape?
   *   size     show a big / small animal → big or small? (kind 'size')
   *   count    show dots face (k ≤ 5 at ages ≤ 4) → how many?      oddeven show number face → odd or even? (kind 'parity')
   *   animals  "Where is the {animal}?" params {animal}, show null, 3 animal picture choices
   *   homes    "Where does the {animal} live?" params {animal, home}, show the animal face, 3 home choices (kind 'home', sprite)
   *   letters  show capital → which letter? (rounds: capital ↔ picture)   lower show small letter → which capital?   initial show animal, params {word, animal}
   *   add/sub  show text face → which number? */
  function makeTalk(topic, o) {
    o = o || {};
    var age = ageOf(o.age), lang = langOf(o.lang), rng = o.rng || new FD.RNG(1);
    var show = null, params = {}, ch, a, k;
    switch (topic) {
      case 'colors': {
        var pool = age <= COLOR_SAFE_MAX_AGE ? rng.pick(safeSets(age)) : COLORS5;
        a = rng.pick(pool); show = { kind: 'color', value: a, color: a, obj: rng.pick(FD.THINGS) };
        params = { obj: show.obj };
        ch = choicesFrom(rng, 'color', a, pool, 3);
        ch.choices.forEach(function (c) { c.obj = show.obj; });   // visual QA P3: the choices show the SAME thing in other colours
        break;
      }
      case 'shapes': {
        var sp = shapesFor(age); a = rng.pick(sp); show = { kind: 'shape', value: a, shape: a, color: rng.pick(COLORS) };
        ch = choicesFrom(rng, 'shape', a, sp, 3); break;
      }
      case 'size': {
        a = rng.pick(['big', 'small']); var an = rng.pick(FD.SEA);
        show = { kind: 'animal', value: an, sprite: 'animal_' + an, scale: a === 'big' ? 1 : SMALL_SCALE, size: a };
        params = { animal: an };
        ch = choicesFrom(rng, 'size', a, ['big', 'small'], 2);
        // QA P2-5: the choice icons show the SAME animal (big 1.0 / small 0.6)
        ch.choices.forEach(function (c) { c.sprite = show.sprite; c.scale = c.value === 'big' ? 1 : SMALL_SCALE; });
        break;
      }
      case 'animals': {
        a = rng.pick(FD.SEA); params = { animal: a };
        ch = choicesFrom(rng, 'animal', a, FD.SEA, 3); break;
      }
      case 'homes': {
        // "Where does the {animal} live?" — show the animal, 3 home pictures
        var an3 = rng.pick(FD.SEA); a = FD.SEA_HOMES[an3];
        show = { kind: 'animal', value: an3, sprite: 'animal_' + an3, scale: 1 }; params = { animal: an3, home: a };
        ch = choicesFrom(rng, 'home', a, FD.SEA_HOME_LIST, 3);
        ch.choices.forEach(function (c) { c.sprite = 'home_' + c.value; });
        break;
      }
      case 'count': {
        var rr = { 3: [1, 4], 4: [1, 5], 5: [2, 8], 6: [3, 10], 7: [3, 10] }[age];
        a = rng.int(rr[0], rr[1]); show = { kind: 'dots', value: a, n: a };
        ch = choicesFrom(rng, 'number', a, numberDistractors(a, 1, Math.max(rr[1], a + 2)), 3); break;
      }
      case 'letters':
      case 'lower': {
        var P = letterPool(lang, topic); a = rng.pick(P);
        var shown = topic === 'lower' ? a.toLowerCase() : a;
        show = { kind: 'letter', value: shown, text: shown };
        ch = choicesFrom(rng, 'letter', a, P, 3); break;
      }
      case 'initial': {
        var inits = initialsOf(lang); a = rng.pick(inits);
        var w0 = rng.pick(FD.WORDS[lang].filter(function (w) { return w.initial === a; }));
        show = { kind: 'animal', value: w0.animal, sprite: w0.sprite, scale: 1 }; params = { word: w0.word, animal: w0.animal };
        var lp = LETTER_POOL[lang].split('').concat(inits.filter(function (x) { return LETTER_POOL[lang].indexOf(x) < 0; }));
        // distractors are never another listed word's initial for the same picture
        ch = choicesFrom(rng, 'letter', a, lp, 3); break;
      }
      case 'add': {
        var hi = ADD_MAX[age] || 10; a = rng.int(age >= 7 ? 4 : 2, hi); k = rng.int(1, a - 1);
        var t1 = k + ' + ' + (a - k); show = { kind: 'text', value: t1, text: t1 };
        ch = choicesFrom(rng, 'number', a, numberDistractors(a, 0, hi + 2), 3); break;
      }
      case 'sub': {
        a = rng.int(0, 9); k = rng.int(1, 10 - a);
        var t2 = (a + k) + ' ' + MINUS + ' ' + k; show = { kind: 'text', value: t2, text: t2 };
        ch = choicesFrom(rng, 'number', a, numberDistractors(a, 0, 10), 3); break;
      }
      case 'oddeven': {
        var nn = rng.int(1, 20); a = parityOf(nn);
        show = { kind: 'number', value: nn, n: nn, text: String(nn) };
        ch = choicesFrom(rng, 'parity', a, ['odd', 'even'], 2); break;
      }
      default: throw new Error('FD.Content: unknown topic ' + topic);
    }
    return { topic: topic, promptKey: 'talk.' + topic, params: params, show: show, choices: ch.choices, answerId: ch.answerId };
  }

  /** 4 chapter topics for a session. Without rng: the fixed FD.AGE_TOPICS list (tests / old callers).
   * With rng: chapter 1 = the easiest pool topic that was not chapter 1 last time; chapters 2–4 = 3 of the others, sorted easiest
   * first (DIFFICULTY). Among all 3-of-the-rest choices: most topics left out of `last` first, then never the same list as
   * `last` or `last2` (the session before last — QA: small pools alternated A, B, A, B), then the fewest shared with `last2`;
   * the rest is random. */
  function topicsFor(age, rng, last, last2) {
    age = ageOf(age);
    if (!rng) return FD.AGE_TOPICS[age].slice();
    var pool = FD.AGE_POOLS[age].slice().sort(function (a, b) { return DIFFICULTY.indexOf(a) - DIFFICULTY.indexOf(b); });
    last = Array.isArray(last) ? last : []; last2 = Array.isArray(last2) ? last2 : [];
    var byDiff = function (a, b) { return DIFFICULTY.indexOf(a) - DIFFICULTY.indexOf(b); };
    var firsts = pool.filter(function (t) { return t !== last[0]; });
    var best = null, bestS = -1e9;
    // chapter 1 stays "the easiest not first last time" unless that forces a repeat of last2 (then the next easiest may lead)
    for (var fi = 0; fi < Math.min(2, firsts.length); fi++) {
      var first = firsts[fi], rest = pool.filter(function (t) { return t !== first; });
      for (var a = 0; a < rest.length; a++) for (var b = a + 1; b < rest.length; b++) for (var c = b + 1; c < rest.length; c++) {
        var L = [first].concat([rest[a], rest[b], rest[c]].sort(byDiff)), key = L.join(',');
        var fresh = L.slice(1).filter(function (t) { return last.indexOf(t) < 0; }).length;
        var shared2 = L.filter(function (t) { return last2.indexOf(t) >= 0; }).length;
        var sc = 100 * fresh - (key === last.join(',') ? 1000 : 0) - (key === last2.join(',') ? 500 : 0) - 10 * shared2 - 300 * fi + rng.next();
        if (sc > bestS) { bestS = sc; best = L; }
      }
    }
    return best;
  }

  FD.Content = {
    makeRound: makeRound, makeTalk: makeTalk, validate: validate, facesMatch: facesMatch,
    topicsFor: topicsFor, DIFFICULTY: DIFFICULTY, COLOR_SAFE_MAX_AGE: COLOR_SAFE_MAX_AGE, SAME_THING_MAX_AGE: SAME_THING_MAX_AGE,
    HOMES: FD.HOMES, HOME_LIST: FD.HOME_LIST, THINGS: FD.THINGS,
    FARM: FD.FARM, FARM_HOMES: FD.FARM_HOMES, FARM_HOME_LIST: FD.FARM_HOME_LIST, farmTablesOk: seaTablesOk,
    ARCTIC: FD.ARCTIC, ARCTIC_HOMES: FD.ARCTIC_HOMES, ARCTIC_HOME_LIST: FD.ARCTIC_HOME_LIST, arcticTablesOk: seaTablesOk,
    JUNGLE: FD.JUNGLE, JUNGLE_HOMES: FD.JUNGLE_HOMES, JUNGLE_HOME_LIST: FD.JUNGLE_HOME_LIST, jungleTablesOk: seaTablesOk,
    SEA: FD.SEA, SEA_HOMES: FD.SEA_HOMES, SEA_HOME_LIST: FD.SEA_HOME_LIST, seaTablesOk: seaTablesOk,
    pairsFor: pairsFor, maxPairs: maxPairs,
    TOPICS: ALL_TOPICS, COLORS: COLORS, COLORS5: COLORS5, SHAPES: SHAPES.concat(['rect']), ANIMALS: FD.ANIMALS,
    PAIRS: PAIRS, PEEK: PEEK, MAX_PAIRS: MAX_PAIRS, SMALL_SCALE: SMALL_SCALE, COUNT_RANGE: COUNT_RANGE, LETTER_POOL: LETTER_POOL,
    CLASH: CLASH, SAFE_SETS: SAFE_SETS, SAFE_SETS3: SAFE_SETS3, CLASH3: CLASH3, clash3: clash3, TODDLER_MAX_AGE: TODDLER_MAX_AGE, ageOf: ageOf, clash: clash, shapesFor: shapesFor, initialsOf: initialsOf, parityOf: parityOf
  };
})(window.FD = window.FD || {});
