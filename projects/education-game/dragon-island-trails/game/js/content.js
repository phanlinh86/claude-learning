/* Bon's Treasure Trails — DT.PALETTE, DT.WATER, DT.SHAPES, DT.ANIMALS, DT.ANIMAL_CLUE, DT.AGE_TOPICS, DT.AGE_POOLS,
 * DT.ANIMAL_WORDS, DT.Content (pure data + deterministic; DESIGN §5.2). Needs DT.RNG + DT.Trace. No art module.
 *
 *   DT.Content.makeRound(topic, { age, lang, rng, roundIndex, level?, surprise?, prev? }) → round (self-checked)
 *   DT.Content.makeTalk(topic,  { age, lang, rng }) → talk
 *   DT.Content.validate(round) → null | 'reason'
 *   DT.Content.topicsFor(age, rng?, lastTopics?) → the 4 chapter topics (easiest first)
 *
 * ALL positions / sizes are BED PICTURE px (600 × 400 box, y down).
 * round = { topic, age, lang, roundIndex, level, surprise, key, seed, answers: [values asked this round], steps: [step ×2] }
 * step  = { layout: 'rows'|'cols', paths: [path], answer (path id), promptKey ('p.<topic>' | 'p1.<topic>' with ONE path),
 *           params, nameKind, nameValue, what, count (count topic: N flowers, else 0), flower (palette key of the flower that
 *           is planted in the flower box), picture: null | {kind:'animal', animal, x, y (bottom-centre), size} (initial topic:
 *           the word's picture, drawn on the bed) }
 * path  = { id ('s<step>p<i>'), spec (DT.Trace spec), what 'stroke'|'shape'|'number'|'letter'|'road', color (palette key |
 *           null = water blue), label {kind, value, shape?, size?} (what it IS), goal null | {kind:'bud', color, x, y, size} |
 *           {kind:'animal', animal, x, y, size} (x, y = the BOTTOM-CENTRE anchor; the goal's body is centred on the row),
 *           nameKind, nameValue, right (bool), slot {x0, y0, x1, y1} (the path stays ≥ SLOT_MARGIN inside it) }
 * Prompt params: p.colors {color, stroke} · p.shapes {shape} · p.size {size, shape} · p.count {n} · p.animals {animal, clue
 *   'sound'|'trait'} · p.letters {letter} · p.lower {letter (capital), small} · p.initial {word (= animal key), animal, letter} ·
 *   p.add {a, b} · p.sub {a, b} · p.oddeven {parity}.  Every params object also has `n` = paths on the bed only when the topic
 *   has no n of its own (count uses n = N).
 */
(function (DT) {
  'use strict';

  // DESIGN §3 answer palette (exact hex)
  DT.PALETTE = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }      // an answer colour from age 5
  };
  for (var pk in DT.PALETTE) DT.PALETTE[pk].fill = DT.PALETTE[pk].base;
  /** Water / rain blue: the guide + water colour of every non-colour path. */
  DT.WATER = { base: '#4FB3E8', dark: '#2A7DB8', light: '#BDE6FA', fill: '#4FB3E8' };
  var COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'];
  var COLORS5 = COLORS.concat(['pink']);
  DT.SHAPES = ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  DT.ANIMALS = ['parrot', 'monkey', 'seal', 'dolphin', 'turtle', 'octopus', 'whale', 'pelican'];
  /** How an island animal is asked: by its sound (parrot "Hello! Hello!", monkey ooh-ooh aah-aah, seal ar-ar-ar, dolphin
   *  eee-eee) or by a trait (turtle: carries its shell; octopus: eight arms; whale: spouts water; pelican: beak pouch). */
  DT.ANIMAL_CLUE = { parrot: 'sound', monkey: 'sound', seal: 'sound', dolphin: 'sound', turtle: 'trait', octopus: 'trait', whale: 'trait', pelican: 'trait' };
  DT.AGE_TOPICS = {
    3: ['colors', 'shapes', 'size', 'animals'],
    4: ['colors', 'shapes', 'count', 'animals'],
    5: ['shapes', 'count', 'letters', 'animals'],
    6: ['lower', 'initial', 'add', 'count'],
    7: ['initial', 'add', 'sub', 'oddeven']
  };
  /* Every age has a POOL of 5 topics in difficulty order; a session plays 4 of them (rotating between sessions). */
  DT.AGE_POOLS = {
    3: ['colors', 'shapes', 'size', 'animals', 'count'],
    4: ['colors', 'size', 'shapes', 'count', 'animals'],
    5: ['colors', 'shapes', 'count', 'letters', 'animals'],
    6: ['letters', 'lower', 'initial', 'add', 'count'],
    7: ['count', 'initial', 'add', 'sub', 'oddeven']
  };
  var ALL_TOPICS = ['colors', 'shapes', 'size', 'animals', 'count', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
  /* 'initial' words for the 8 island animals. VI without the classifier; words starting with a digraph (kh, ch, th) or a
   * marked vowel letter (ê, ô) are left out, so the first letter is always a plain A–Z glyph the child can trace
   * (VI: vẹt V, hải cẩu H, cá heo C, rùa R, bạch tuộc B, cá voi C, bồ nông B; khỉ is left out). */
  DT.ANIMAL_WORDS = {
    en: { parrot: 'parrot', monkey: 'monkey', seal: 'seal', dolphin: 'dolphin', turtle: 'turtle', octopus: 'octopus', whale: 'whale', pelican: 'pelican' },
    vi: { parrot: 'vẹt', monkey: 'khỉ', seal: 'hải cẩu', dolphin: 'cá heo', turtle: 'rùa', octopus: 'bạch tuộc', whale: 'cá voi', pelican: 'bồ nông' }
  };
  var VI_NO_INITIAL = { monkey: 1 };

  // ---- tables
  var STROKES_BASE = ['line', 'wave', 'zigzag', 'arc'];   // + loop from age 5 when the rows are ≥ LOOP_GAP apart
  var SHAPES4 = ['circle', 'square', 'triangle', 'star', 'heart'];   // ages ≤ 4; all 8 from age 5
  var EASY_SHAPES = { 3: ['circle', 'square'], 4: ['circle', 'square'], 5: ['circle', 'square', 'oval', 'rect'] };
  var SIZE_SHAPES = ['circle', 'square', 'heart', 'star', 'triangle'];
  var LETTER_POOL = { en: 'ABCDEFGHIJKLMNOPRSTUVWYZ', vi: 'ABCDEGHIKLMNOPQRSTUVXY' };
  var ONE_STROKE_CAPS = 'CGLOSUVWZ', ONE_STROKE_SMALL = 'abcdeghmnopqrsuvwz';
  var LOWER_SKIP = 'IL';                                             // capital I and small l look alike
  var ADD_MAX = { 3: 10, 4: 10, 5: 10, 6: 10, 7: 20 }, SUB_MAX = 10, ODDEVEN_MAX = { 3: 10, 4: 10, 5: 10, 6: 12, 7: 20 };
  var COLOR_SAFE_BELOW = 5;
  var CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange']];

  // ---- bed placements (picture px, DESIGN §5.2)
  var BED_W = 600, BED_H = 400;
  var ROWS = { 1: [200], 2: [120, 280], 3: [75, 200, 325], 4: [55, 152, 248, 345] };   // row starts ≥ 72 apart (4 rows: arc / zigzag start h/2 low)
  var ROW_X0 = 50, ROW_X1 = 470, GOAL_X = 530, GOAL_MAX = 110, GOAL_MIN = 60, ROW_AMP = 0.42, ROW_H1 = 120, LOOP_GAP = 120;
  /* columns: centres, glyph height, max width (inside the slot with SLOT_MARGIN; neighbours ≥ PATH_GAP apart) */
  var COLS = {
    1: { cx: [300], h: 280, w: 300, slot: 600 },
    2: { cx: [160, 440], h: 250, w: 232, slot: 300 },
    3: { cx: [100, 300, 500], h: 210, w: 160, slot: 200 },
    4: { cx: [75, 225, 375, 525], h: 150, w: 110, slot: 150 }
  };
  var COL_Y = 200, SIZE_BIG = 240, SIZE_SMALL = 140;
  var INITIAL_COL_Y = 240, INITIAL_H = 180, INITIAL_PIC = { x: 300, y: 122, size: 100 };
  var SLOT_MARGIN = 16, PATH_GAP = 40, HEAD_GAP = 60, ROW_HEAD_GAP = 72, MIN_STROKE = 40, VALIDATE_TOL = 34;
  var COUNT_FLOWER_MAX = 46, COUNT_FLOWER_MIN = 24;

  function clash(cs) {
    for (var i = 0; i < CLASH.length; i++) if (cs.indexOf(CLASH[i][0]) >= 0 && cs.indexOf(CLASH[i][1]) >= 0) return true;
    return false;
  }
  function safeSetsOf(n) {
    var out = [];
    for (var m = 1; m < 64; m++) {
      var cs = COLORS.filter(function (c, i) { return m & (1 << i); });
      if (cs.length === n && !clash(cs)) out.push(cs);
    }
    return out;
  }
  var SAFE = { 1: safeSetsOf(1), 2: safeSetsOf(2), 3: safeSetsOf(3) };   // no clash-free set of 4 exists (4 paths only from age 5)
  function ageOf(a) { a = Math.round(+a || 4); return a < 3 ? 3 : a > 7 ? 7 : a; }
  function langOf(l) { return l === 'vi' ? 'vi' : 'en'; }
  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
  function parityOf(n) { return n % 2 ? 'odd' : 'even'; }
  function shapesFor(age) { return age >= 5 ? DT.SHAPES.slice() : SHAPES4.slice(); }
  function strokesFor(age) { return age >= 5 ? STROKES_BASE.concat(['loop']) : STROKES_BASE.slice(); }
  function letterPool(lang, topic) {
    var P = LETTER_POOL[langOf(lang)].split('');
    return topic === 'lower' ? P.filter(function (c) { return LOWER_SKIP.indexOf(c) < 0; }) : P;
  }
  function initialOf(animal, lang) {
    lang = langOf(lang);
    if (lang === 'vi' && VI_NO_INITIAL[animal]) return null;
    var w = DT.ANIMAL_WORDS[lang][animal];
    return w ? w.charAt(0).normalize('NFD').charAt(0).toUpperCase() : null;
  }
  function hexOf(color) { return color && DT.PALETTE[color] ? DT.PALETTE[color].base : DT.WATER.base; }
  /** k distinct colours; below age 5 a clash-free set (k ≤ 3), never pink. */
  function colourSet(rng, age, k, must) {
    if (age < COLOR_SAFE_BELOW) {
      var sets = SAFE[Math.min(3, k)].filter(function (s) { return !must || s.indexOf(must) >= 0; });
      return rng.shuffle(rng.pick(sets).slice()).slice(0, k);
    }
    var rest = rng.sample(COLORS5.filter(function (c) { return c !== must; }), must ? k - 1 : k);
    return rng.shuffle(must ? [must].concat(rest) : rest);
  }
  function flowerColour(rng, age, avoid) {
    var pool = (age < COLOR_SAFE_BELOW ? COLORS : COLORS5).filter(function (c) { return !avoid || avoid.indexOf(c) < 0; });
    return rng.pick(pool.length ? pool : COLORS);
  }
  /** Pick from pool avoiding `prev` values when possible. */
  function pickFresh(rng, pool, prev) {
    var f = pool.filter(function (v) { return !prev || prev.indexOf(v) < 0; });
    return rng.pick(f.length ? f : pool);
  }
  /** Paths on the bed: warm-up round 0 = 1 then 2; else by topic × age (DESIGN §5.2). */
  function pathCount(topic, age, ri, si) {
    if (ri === 0) return si === 0 ? 1 : 2;
    switch (topic) {
      case 'colors': case 'shapes': return age <= 3 ? 2 : age === 4 ? 3 : 4;
      case 'size': return 2;
      case 'count': return age <= 3 ? 2 : age === 4 ? (ri >= 2 ? 3 : 2) : 3;   // playtest P2: not a 50/50 at age 4
      case 'animals': return age <= 3 ? 2 : 3;
      default: return 3;
    }
  }
  /** N of the count topic: round 0 1–2, round 1 2–3, later ages 3–4: 3–5, age 5: 4–10, age 6+: 5–12. */
  function countRange(age, ri) {
    if (ri === 0) return [1, 2];
    if (ri === 1) return [2, 3];
    return age <= 4 ? [3, 5] : age === 5 ? [4, 10] : [5, 12];
  }
  function countN(rng, age, ri) { var R = countRange(age, ri); return rng.int(R[0], R[1]); }
  function countHi(age) { return age <= 4 ? 6 : age === 5 ? 10 : 12; }
  /** k distinct numbers ≠ ans in [lo, hi], preferring ans ± 1, ± 2 (then ± 3, then anything). */
  function nearNums(ans, lo, hi, k, rng, ok) {
    ok = ok || function () { return true; };
    var out = [];
    [2, 3, 99].forEach(function (d) {
      if (out.length >= k) return;
      var c = rng.shuffle(range(lo, hi).filter(function (x) { return x !== ans && Math.abs(x - ans) <= d && out.indexOf(x) < 0 && ok(x); }));
      out = out.concat(c.slice(0, k - out.length));
    });
    return out;
  }

  // ---- geometry
  function rowGap(n) { return n === 1 ? 400 : ROWS[n][1] - ROWS[n][0]; }
  function rowSlot(n, i) {
    var ys = ROWS[n], y0 = i === 0 ? 0 : (ys[i - 1] + ys[i]) / 2, y1 = i === n - 1 ? BED_H : (ys[i] + ys[i + 1]) / 2;
    return { x0: 0, y0: y0, x1: GOAL_X - 20, y1: y1 };
  }
  function colSlot(n, i) { var C = COLS[n], hw = C.slot / 2; return { x0: C.cx[i] - hw, y0: 0, x1: C.cx[i] + hw, y1: BED_H }; }
  function goalSize(n) { return Math.max(GOAL_MIN, Math.min(GOAL_MAX, 0.9 * rowGap(n))); }
  /** The colour stroke of a row (peak-to-peak h ≤ ROW_AMP × row gap). */
  function rowStroke(id, n, i) {
    var y = ROWS[n][i], gap = rowGap(n), h = n === 1 ? ROW_H1 : Math.floor(ROW_AMP * gap);
    if (id === 'line') h = 0;
    // an arc spans [cy − h/2, cy + h/2]; a loop too; zigzag / wave ±h/2
    return { kind: 'stroke', id: id, cx: (ROW_X0 + ROW_X1) / 2, cy: y, w: ROW_X1 - ROW_X0, h: Math.max(1, h) };
  }
  /** An animal road for a row: 1–2 gentle bumps, centred on the row. */
  function rowRoad(rng, n, i, bumps) {
    // peak-to-peak height pp ≤ ROW_AMP × row gap (≤ 60): one bump offsets A·sin(πu) ∈ [0, A] → A = pp, the road is moved
    // down by A/2 so it is centred on the row; two bumps offset 0.8·A·sin(2πu) ∈ ±0.8A → A = pp / 1.6
    var y = ROWS[n][i], pp = Math.min(60, n === 1 ? 90 : Math.floor(ROW_AMP * rowGap(n))), sg = rng.chance(0.5) ? 1 : -1;
    var A = Math.round(sg * (bumps === 1 ? pp : pp / 1.6)), cy = bumps === 1 ? y + A / 2 : y;
    return { kind: 'road', from: { x: ROW_X0, y: cy }, to: { x: ROW_X1, y: cy }, bumps: bumps, amp: A };
  }
  function glyphSpec(text, n, i, cy, hOverride) {
    var C = COLS[n], two = String(text).length > 1, h = hOverride || C.h;
    return { kind: 'glyph', text: String(text), cx: C.cx[i], cy: cy || COL_Y, h: Math.round(two ? 0.86 * h : h), maxW: C.w };
  }
  function shapeSpec(shape, n, i, size) {
    var C = COLS[n];
    return { kind: 'shape', shape: shape, cx: C.cx[i], cy: COL_Y, size: Math.round(size || Math.min(C.h, C.w)) };
  }

  // ---- step builders
  function P(id, spec, what, color, label, goal, nameKind, nameValue, slot) {
    return { id: id, spec: spec, what: what, color: color || null, label: label, goal: goal || null, nameKind: nameKind, nameValue: nameValue, right: false, slot: slot };
  }
  function finishStep(si, topic, layout, paths, rightIdx, params, nameKind, nameValue, what, extra) {
    paths.forEach(function (p, i) { p.right = i === rightIdx; });
    var s = { layout: layout, paths: paths, answer: paths[rightIdx].id, promptKey: (paths.length === 1 ? 'p1.' : 'p.') + topic, params: params,
      nameKind: nameKind, nameValue: nameValue, what: what, count: 0, flower: null, picture: null };
    if (extra) for (var k in extra) s[k] = extra[k];
    return s;
  }
  /** Glyph columns: values (the asked one first), shuffled into columns. */
  function glyphStep(rng, si, topic, values, what, nameKind, params, extra, cy, h) {
    var n = values.length, order = rng.shuffle(range(0, n - 1)), paths = [], right = -1;
    for (var c = 0; c < n; c++) {
      var v = values[order[c]];
      if (order[c] === 0) right = c;
      paths.push(P('s' + si + 'p' + c, glyphSpec(v, n, c, cy, h), what, null, { kind: what === 'number' ? 'number' : 'letter', value: v }, null, nameKind, v, colSlot(n, c)));
    }
    return finishStep(si, topic, 'cols', paths, right, params, nameKind, values[0], what, extra);
  }

  function buildStep(topic, age, lang, rng, ri, si, prev, used) {
    var n = pathCount(topic, age, ri, si), i, c, paths = [], order, right = -1;
    var avoid = (prev || []).concat(used);
    switch (topic) {
      case 'colors': {
        var asked = pickFresh(rng, age < COLOR_SAFE_BELOW ? COLORS : COLORS5, avoid);
        var cols = colourSet(rng, age, n, asked);
        var pool = strokesFor(age).filter(function (s) { return s !== 'loop' || rowGap(n) >= LOOP_GAP; });
        var strokes = ri === 0 && si === 0 ? ['line'] : rng.sample(pool, Math.min(n, pool.length));
        while (strokes.length < n) strokes.push(rng.pick(pool));
        var gs = goalSize(n);
        for (i = 0; i < n; i++) {
          c = cols[i];
          if (c === asked) right = i;
          paths.push(P('s' + si + 'p' + i, rowStroke(strokes[i], n, i), 'stroke', c, { kind: 'color', value: c, stroke: strokes[i] },
            { kind: 'bud', color: c, x: GOAL_X, y: ROWS[n][i] + gs / 2, size: gs }, 'color', c, rowSlot(n, i)));
        }
        return finishStep(si, topic, 'rows', paths, right, { color: asked, stroke: strokes[right] }, 'color', asked, 'stroke', { flower: asked });
      }
      case 'shapes': {
        var spool = shapesFor(age), ans = ri === 0 && si === 0 ? pickFresh(rng, EASY_SHAPES[Math.min(5, age)], avoid) : pickFresh(rng, spool, avoid);
        var vals = [ans].concat(rng.sample(spool.filter(function (s) { return s !== ans; }), n - 1));
        order = rng.shuffle(range(0, n - 1));
        for (c = 0; c < n; c++) {
          var sh = vals[order[c]];
          if (order[c] === 0) right = c;
          paths.push(P('s' + si + 'p' + c, shapeSpec(sh, n, c), 'shape', null, { kind: 'shape', value: sh }, null, 'shape', sh, colSlot(n, c)));
        }
        return finishStep(si, topic, 'cols', paths, right, { shape: ans }, 'shape', ans, 'shape', { flower: flowerColour(rng, age, avoid) });
      }
      case 'size': {
        var shp = pickFresh(rng, SIZE_SHAPES, avoid), sz = ri === 0 && si === 0 ? 'big' : rng.pick(['big', 'small']);
        if (used.indexOf(sz) >= 0 && rng.chance(0.6)) sz = sz === 'big' ? 'small' : 'big';
        var sizes = n === 1 ? [sz] : rng.shuffle(['big', 'small']);
        for (c = 0; c < n; c++) {
          if (sizes[c] === sz) right = c;
          paths.push(P('s' + si + 'p' + c, shapeSpec(shp, n, c, sizes[c] === 'big' ? SIZE_BIG : SIZE_SMALL), 'shape', null, { kind: 'size', value: sizes[c], shape: shp }, null,
            'size', sizes[c], colSlot(n, c)));
        }
        return finishStep(si, topic, 'cols', paths, right, { size: sz, shape: shp }, 'size', sz, 'shape', { flower: flowerColour(rng, age, avoid), shape: shp });
      }
      case 'count': {
        var NR = countRange(age, ri), N = pickFresh(rng, range(NR[0], NR[1]).filter(function (x) { return used.indexOf(x) < 0; }), prev);
        var nv = [N].concat(nearNums(N, 1, Math.max(countHi(age), N + 2), n - 1, rng));
        return glyphStep(rng, si, topic, nv, 'number', 'number', { n: N }, { count: N, flower: flowerColour(rng, age, avoid) });
      }
      case 'animals': {
        var an = pickFresh(rng, DT.ANIMALS, avoid), others = rng.sample(DT.ANIMALS.filter(function (a) { return a !== an; }), n - 1);
        var list = rng.shuffle([an].concat(others)), gA = goalSize(n);
        for (i = 0; i < n; i++) {
          if (list[i] === an) right = i;
          var bumps = ri === 0 ? 1 : rng.int(1, 2);
          paths.push(P('s' + si + 'p' + i, rowRoad(rng, n, i, bumps), 'road', null, { kind: 'animal', value: list[i] },
            { kind: 'animal', animal: list[i], x: GOAL_X, y: ROWS[n][i] + gA / 2, size: gA }, 'animal', list[i], rowSlot(n, i)));
        }
        return finishStep(si, topic, 'rows', paths, right, { animal: an, clue: DT.ANIMAL_CLUE[an] }, 'animal', an, 'road', { flower: flowerColour(rng, age, avoid) });
      }
      case 'letters': case 'lower': {
        var LP = letterPool(lang, topic), first = ri === 0 && si === 0;
        var pl = first ? LP.filter(function (x) { return (topic === 'lower' ? ONE_STROKE_SMALL : ONE_STROKE_CAPS).indexOf(topic === 'lower' ? x.toLowerCase() : x) >= 0; }) : LP;
        var L = pickFresh(rng, pl.length ? pl : LP, avoid), lv = [L].concat(rng.sample(LP.filter(function (x) { return x !== L; }), n - 1));
        if (topic === 'letters') return glyphStep(rng, si, topic, lv, 'letter', 'letter', { letter: L }, { flower: flowerColour(rng, age, avoid) });
        var small = L.toLowerCase();
        var st = glyphStep(rng, si, topic, lv.map(function (x) { return x.toLowerCase(); }), 'letter', 'letter', { letter: L, small: small }, { flower: flowerColour(rng, age, avoid) });
        st.answerValue = L;
        return st;
      }
      case 'initial': {
        var cand = DT.ANIMALS.filter(function (a) { return initialOf(a, lang); });
        var fresh = cand.filter(function (a) { return avoid.indexOf(initialOf(a, lang)) < 0; });
        var a0 = pickFresh(rng, fresh.length ? fresh : cand, avoid), I0 = initialOf(a0, lang);
        var LP2 = letterPool(lang, 'letters').filter(function (x) { return x !== I0; });
        var iv = [I0].concat(rng.sample(LP2, n - 1));
        return glyphStep(rng, si, topic, iv, 'letter', 'letter', { word: a0, animal: a0, letter: I0 },
          { flower: flowerColour(rng, age, avoid), picture: { kind: 'animal', animal: a0, x: INITIAL_PIC.x, y: INITIAL_PIC.y, size: INITIAL_PIC.size }, word: a0 }, INITIAL_COL_Y, INITIAL_H);
      }
      case 'add': case 'sub': {
        var a, b, res, tries = 0;
        do {
          if (topic === 'add') { var top = ADD_MAX[age], hi = ri === 0 ? Math.min(6, top) : top; res = rng.int(2, hi); a = rng.int(1, res - 1); b = res - a; }
          else { res = rng.int(0, ri === 0 ? 5 : SUB_MAX - 1); b = rng.int(1, SUB_MAX - res); a = res + b; }
        } while (avoid.indexOf(res) >= 0 && ++tries < 20);
        var hiN = topic === 'add' ? ADD_MAX[age] : SUB_MAX;
        return glyphStep(rng, si, topic, [res].concat(nearNums(res, topic === 'add' ? 1 : 0, hiN, n - 1, rng)), 'number', 'number', { a: a, b: b },
          { flower: flowerColour(rng, age, avoid), a: a, b: b });
      }
      case 'oddeven': {
        var par = rng.pick(['odd', 'even']), hiO = ODDEVEN_MAX[age];
        var rightN = pickFresh(rng, range(1, hiO).filter(function (x) { return parityOf(x) === par; }), avoid);
        var wrong = rng.sample(range(1, hiO).filter(function (x) { return parityOf(x) !== par; }), n - 1);
        return glyphStep(rng, si, topic, [rightN].concat(wrong), 'number', 'number', { parity: par }, { flower: flowerColour(rng, age, avoid), parity: par });
      }
      default: throw new Error('DT.Content: unknown topic ' + topic);
    }
  }

  function buildRound(topic, age, lang, rng, ri, prev) {
    var steps = [], used = [], answers = [];
    for (var si = 0; si < 2; si++) {
      var s = buildStep(topic, age, lang, rng, ri, si, prev, used);
      steps.push(s);
      var v = topic === 'size' ? s.nameValue : s.answerValue || s.nameValue;
      used.push(v); if (s.flower) used.push(s.flower);
      if (s.word) { used.push(s.word); answers.push(s.word); }
      if (topic === 'size') used.push(s.shape);
      answers.push(v);
      if (topic === 'size') answers.push(s.shape);
      if (topic === 'colors') answers.push(s.params.stroke);
    }
    var r = { topic: topic, age: age, lang: lang, roundIndex: ri, surprise: null, steps: steps, answers: answers };
    r.key = roundKey(r);
    return r;
  }
  function roundKey(r) {
    return r.topic + '#' + r.steps.map(function (s) { return s.nameValue + ':' + s.paths.map(function (p) { return p.nameValue + (p.color ? '/' + p.color : ''); }).join('+'); }).join(',');
  }

  /**
   * makeRound(topic, { age, lang, rng, roundIndex, level?, surprise?, prev? }) → round.
   * `prev` = the previous round's `answers` (values not to ask again back to back). Up to 40 attempts, each validated.
   */
  function makeRound(topic, o) {
    o = o || {};
    var age = ageOf(o.age), lang = langOf(o.lang), rng = o.rng || new DT.RNG(1), ri = o.roundIndex || 0;
    if (ALL_TOPICS.indexOf(topic) < 0) throw new Error('DT.Content: unknown topic ' + topic);
    var r = null, err = null;
    for (var attempt = 0; attempt < 40; attempt++) {
      try { r = buildRound(topic, age, lang, rng, ri, attempt < 25 ? o.prev : null); err = validate(r); }
      catch (e) { r = null; err = e.message; }
      if (!err) break;
    }
    if (err) throw new Error('DT.Content: invalid round (' + topic + ', age ' + age + ', round ' + ri + '): ' + err);
    r.level = o.level === undefined || o.level === null ? null : o.level | 0;
    r.surprise = ri === 0 ? null : (o.surprise || null);
    r.seed = (rng.next() * 4294967296) >>> 0;
    return r;
  }

  // ---------------- self-check ----------------
  var PATH_OK = {}, PATH_N = 0;
  function inBox(b, box, m) { return b.x0 >= box.x0 + m - 1e-6 && b.y0 >= box.y0 + m - 1e-6 && b.x1 <= box.x1 - m + 1e-6 && b.y1 <= box.y1 - m + 1e-6; }
  /** null when the spec builds, stays inside its slot (≥ 16 px margin) and the bed, every stroke ≥ 40 px, and a finger
   *  following the dots completes it at the strictest tolerance (34 px). */
  function pathCheck(spec, slot) {
    var key = JSON.stringify(spec) + '|' + (slot ? [slot.x0, slot.y0, slot.x1, slot.y1].join(',') : '');
    if (PATH_OK[key] !== undefined) return PATH_OK[key] || null;
    var err = '';
    try {
      var p = DT.Trace.path(spec);
      if (!(p.len > 0)) err = 'empty path';
      else if (!inBox(p.box, { x0: 0, y0: 0, x1: BED_W, y1: BED_H }, SLOT_MARGIN)) err = 'path outside the bed margin';
      else if (slot && !inBox(p.box, slot, SLOT_MARGIN)) err = 'path outside its slot';
      else {
        for (var i = 0; i < p.strokes.length && !err; i++) if (p.strokes[i].len < MIN_STROKE) err = 'stroke ' + i + ' shorter than ' + MIN_STROKE + ' px';
        if (!err && !DT.Trace.follow(p, { tol: VALIDATE_TOL }).complete) err = 'a finger following the dots does not complete it';
      }
    } catch (e) { err = 'path: ' + e.message; }
    if (++PATH_N > 5000) { PATH_OK = {}; PATH_N = 1; }
    PATH_OK[key] = err;
    return err || null;
  }
  var GAP_CACHE = {}, GAP_N = 0;
  function pathGap(a, b) {
    var k = JSON.stringify(a) + '|' + JSON.stringify(b);
    if (GAP_CACHE[k] === undefined) { if (++GAP_N > 20000) { GAP_CACHE = {}; GAP_N = 1; } GAP_CACHE[k] = DT.Trace.minDist(DT.Trace.path(a), DT.Trace.path(b)); }
    return GAP_CACHE[k];
  }
  function startOf(spec) { var p = DT.Trace.path(spec), q = p.strokes[0].pts[0]; return { x: q[0], y: q[1] }; }
  /** null when the round is completable and follows every rule (DESIGN §5.2 / §3), else the reason. */
  function validate(r) {
    if (!r || !r.steps || r.steps.length !== 2) return 'a round has 2 steps';
    var i, j, s, asked = [];
    for (var si = 0; si < r.steps.length; si++) {
      s = r.steps[si];
      var n = s.paths ? s.paths.length : 0, want = pathCount(r.topic, r.age, r.roundIndex, si);
      if (n !== want) return 'step ' + si + ': ' + n + ' paths, want ' + want;
      if (!s.promptKey || !s.params || s.promptKey !== (n === 1 ? 'p1.' : 'p.') + r.topic) return 'step prompt';
      if (s.layout !== (r.topic === 'colors' || r.topic === 'animals' ? 'rows' : 'cols')) return 'layout ' + s.layout;
      var ids = {}, right = s.paths.filter(function (p) { return p.id === s.answer; });
      if (right.length !== 1 || !right[0].right || s.paths.filter(function (p) { return p.right; }).length !== 1) return 'exactly one right path';
      for (i = 0; i < n; i++) { if (ids[s.paths[i].id]) return 'duplicate path id'; ids[s.paths[i].id] = 1; }
      // what each path IS: distinct, and exactly one is the asked thing
      var vals = s.paths.map(function (p) { return String(p.nameValue); });
      if (vals.filter(function (v, k) { return vals.indexOf(v) !== k; }).length) return 'two paths are the same ' + s.nameKind;
      if (r.topic === 'oddeven') {
        if (s.paths.filter(function (p) { return parityOf(+p.nameValue) === s.params.parity; }).length !== 1) return 'oddeven: not exactly one ' + s.params.parity;
        if (parityOf(+right[0].nameValue) !== s.params.parity) return 'oddeven answer';
      } else if (vals.filter(function (v) { return v === String(s.nameValue); }).length !== 1 || String(right[0].nameValue) !== String(s.nameValue)) return 'the asked ' + s.nameKind + ' ' + s.nameValue;
      if (r.topic === 'add' && s.params.a + s.params.b !== +s.nameValue) return 'add';
      if (r.topic === 'sub' && (s.params.a - s.params.b !== +s.nameValue || s.params.a > SUB_MAX || +s.nameValue < 0)) return 'sub';
      if (r.topic === 'initial' && initialOf(s.params.animal, r.lang) !== s.nameValue) return 'initial letter';
      if (r.topic === 'lower' && s.paths.some(function (p) { return /[il]/.test(String(p.nameValue)); })) return 'lower-case i / l';
      if (r.topic === 'count' && (s.count !== +s.nameValue || !(s.count >= 1 && s.count <= 12))) return 'count N';
      if (r.topic !== 'count' && s.count) return 'count on a ' + r.topic + ' step';
      if (!s.flower || !DT.PALETTE[s.flower]) return 'flower colour';
      if (r.age < COLOR_SAFE_BELOW && s.flower === 'pink') return 'pink flower below 5';
      // geometry: every path fits its slot and completes; paths ≥ 40 px apart; starts apart
      var cols = [];
      for (i = 0; i < n; i++) {
        var p = s.paths[i];
        if (!p.spec || !p.slot) return 'path without spec / slot';
        var pe = pathCheck(p.spec, p.slot);
        if (pe) return pe + ' (' + JSON.stringify(p.spec) + ')';
        if (p.color) { if (!DT.PALETTE[p.color]) return 'colour ' + p.color; cols.push(p.color); }
        if (s.layout === 'rows') {
          var g = p.goal;
          if (!g || !(g.size > 0) || g.x + g.size / 2 > BED_W + 1e-6 || g.y > BED_H + 1e-6 || g.y - g.size < -1e-6) return 'goal outside the bed';
          if (g.kind !== (r.topic === 'colors' ? 'bud' : 'animal')) return 'goal kind';
          if (g.kind === 'bud' && g.color !== p.color) return 'bud colour ≠ path colour';
          if (g.kind === 'animal' && g.animal !== p.nameValue) return 'animal goal';
        } else if (p.goal) return 'a column with a goal';
        for (j = 0; j < i; j++) {
          var d = pathGap(p.spec, s.paths[j].spec);
          if (d < PATH_GAP) return 'paths ' + j + '/' + i + ' only ' + d.toFixed(0) + ' px apart';
          var A = startOf(p.spec), B = startOf(s.paths[j].spec), hd = Math.hypot(A.x - B.x, A.y - B.y);
          if (hd < (s.layout === 'rows' ? ROW_HEAD_GAP : HEAD_GAP)) return 'starts only ' + hd.toFixed(0) + ' px apart';
        }
      }
      if (r.topic === 'colors' && right[0].color !== s.params.color) return 'colour answer';
      if (r.age < COLOR_SAFE_BELOW) {
        if (clash(cols) || cols.indexOf('pink') >= 0) return 'colour clash in ' + cols.join('+');
      }
      if (s.picture && (s.picture.y > s.paths.reduce(function (m, p) { return Math.min(m, DT.Trace.path(p.spec).box.y0); }, 1e9) - 10)) return 'picture over the paths';
      asked.push(String(r.topic === 'size' ? s.nameValue + s.shape : s.nameValue));
    }
    if (asked[0] === asked[1]) return 'the same thing asked twice';
    // warm-up: the easiest
    if (r.roundIndex === 0) {
      var w0 = r.steps[0];
      if (r.topic === 'colors' && w0.paths[0].spec.id !== 'line') return 'colours warm-up is not a line';
      if (r.topic === 'count' && w0.count > 2) return 'count warm-up N ' + w0.count;
      if (r.topic === 'shapes' && EASY_SHAPES[Math.min(5, r.age)].indexOf(w0.nameValue) < 0) return 'shapes warm-up ' + w0.nameValue;
      if (r.topic === 'size' && w0.nameValue !== 'big') return 'size warm-up';
      if ((r.topic === 'letters' || r.topic === 'lower') && w0.paths[0].spec && DT.Trace.path(w0.paths[0].spec).strokes.length !== 1) return 'letter warm-up has more than one stroke';
    }
    if (r.topic === 'count') {
      for (i = 0; i < 2; i++) {
        var Nn = r.steps[i].count, ri = r.roundIndex;
        if (ri === 1 && (Nn < 2 || Nn > 3)) return 'count round 1 N ' + Nn;
        if (ri >= 2 && r.age <= 4 && (Nn < 3 || Nn > 5)) return 'count N ' + Nn + ' at age ' + r.age;
      }
    }
    if (r.topic === 'shapes') {
      var pool = shapesFor(r.age);
      for (i = 0; i < 2; i++) if (r.steps[i].paths.some(function (p) { return pool.indexOf(p.nameValue) < 0; })) return 'shape not for age ' + r.age;
    }
    if (r.topic === 'colors') {
      var sp = strokesFor(r.age);
      for (i = 0; i < 2; i++) if (r.steps[i].paths.some(function (p) { return sp.indexOf(p.spec.id) < 0; })) return 'stroke not for age ' + r.age;
    }
    return null;
  }

  /** Count flowers of a count step: N points evenly along the whole numeral (picture px) + the flower size. */
  function countSpots(spec, N) {
    var p = DT.Trace.path(spec), out = [], gap = p.len / Math.max(1, N), size = Math.max(COUNT_FLOWER_MIN, Math.min(COUNT_FLOWER_MAX, 0.8 * gap));
    for (var k = 0; k < N; k++) { var q = DT.Trace.along(p, (k + 0.5) * gap); out.push({ i: k + 1, x: q.x, y: q.y, size: size }); }
    return out;
  }

  // ---------------- Talk time ----------------
  function choicesFrom(rng, answer, pool, count, mk) {
    var vals = [answer], p2 = rng.shuffle(pool.filter(function (v) { return v !== answer; }));
    for (var i = 0; vals.length < count && i < p2.length; i++) if (vals.indexOf(p2[i]) < 0) vals.push(p2[i]);
    rng.shuffle(vals);
    var ch = [], ans = null;
    for (var j = 0; j < vals.length; j++) { ch.push({ id: 'c' + j, thing: mk(vals[j]), value: vals[j] }); if (vals[j] === answer) ans = 'c' + j; }
    return { choices: ch, answer: ans };
  }
  /**
   * makeTalk(topic, { age, lang, rng }) → { topic, promptKey 'talk.<topic>', params, show, choices [{id, thing, value}], answer, answerId }
   *   things (GardenArt.drawIcon): color{color} · shape{shape, color} · size{size, shape} · animal{animal} · number{n} ·
   *   letter{text} · flowers{n} · sum{a, b, op '+'|'-'}
   *   colors "Which one is {color}?" · shapes "Where is the {shape}?" · size "Which {shape} is {size}?" · animals "Who says
   *   {sound}?" / trait {animal, clue} (choices animals) · count "How many flowers?" {n} (show flowers) · letters "Where is the
   *   letter {letter}?" · lower "Find small {small}" (show the capital) · initial "Which letter does {word} start with?" {word,
   *   animal, letter} (show the animal) · add / sub {a, b} (show sum) · oddeven "Which number is {parity}?". 2 choices at age 3, else 3.
   */
  function makeTalk(topic, o) {
    o = o || {};
    var age = ageOf(o.age), lang = langOf(o.lang), rng = o.rng || new DT.RNG(1);
    var show = null, params = {}, ch, a, nC = age <= 3 ? 2 : 3;
    switch (topic) {
      case 'colors': { var set = colourSet(rng, age, 3); a = set[0]; params = { color: a }; ch = choicesFrom(rng, a, set, nC, function (c) { return { kind: 'color', color: c }; }); break; }
      case 'shapes': { var col = rng.pick(COLORS); a = rng.pick(shapesFor(age)); params = { shape: a }; ch = choicesFrom(rng, a, shapesFor(age), nC, function (s) { return { kind: 'shape', shape: s, color: col }; }); break; }
      case 'size': { var shp = rng.pick(SIZE_SHAPES); a = rng.pick(['big', 'small']); params = { size: a, shape: shp }; ch = choicesFrom(rng, a, ['big', 'small'], 2, function (s) { return { kind: 'size', size: s, shape: shp }; }); break; }
      case 'animals': {
        a = rng.pick(DT.ANIMALS); params = { animal: a, clue: DT.ANIMAL_CLUE[a] };
        ch = choicesFrom(rng, a, DT.ANIMALS, nC, function (x) { return { kind: 'animal', animal: x }; }); break;
      }
      case 'count': {
        var rr = { 3: [1, 4], 4: [1, 5], 5: [2, 8], 6: [3, 10], 7: [3, 10] }[age];
        a = rng.int(rr[0], rr[1]); params = { n: a }; show = { kind: 'flowers', n: a };
        ch = choicesFrom(rng, a, range(Math.max(1, a - 3), a + 3).filter(function (x) { return x !== a; }), 3, function (x) { return { kind: 'number', n: x }; }); break;
      }
      case 'letters': case 'lower': {
        var LP = letterPool(lang, topic); a = rng.pick(LP);
        if (topic === 'lower') { params = { letter: a, small: a.toLowerCase() }; show = { kind: 'letter', text: a }; } else params = { letter: a };
        ch = choicesFrom(rng, a, LP, 3, function (x) { return { kind: 'letter', text: topic === 'lower' ? x.toLowerCase() : x }; }); break;
      }
      case 'initial': {
        var an2 = rng.pick(DT.ANIMALS.filter(function (x) { return initialOf(x, lang); })); a = initialOf(an2, lang);
        show = { kind: 'animal', animal: an2 }; params = { word: an2, animal: an2, letter: a };
        ch = choicesFrom(rng, a, letterPool(lang, 'letters').filter(function (x) { return x !== a; }), 3, function (x) { return { kind: 'letter', text: x }; }); break;
      }
      case 'add': { var hi = ADD_MAX[age], k; a = rng.int(age >= 7 ? 4 : 2, hi); k = rng.int(1, a - 1); params = { a: k, b: a - k }; show = { kind: 'sum', a: k, b: a - k, op: '+' };
        ch = choicesFrom(rng, a, nearNums(a, 1, hi + 2, 4, rng), 3, function (x) { return { kind: 'number', n: x }; }); break; }
      case 'sub': { a = rng.int(0, 9); var kk = rng.int(1, 10 - a); params = { a: a + kk, b: kk }; show = { kind: 'sum', a: a + kk, b: kk, op: '-' };
        ch = choicesFrom(rng, a, nearNums(a, 0, 10, 4, rng), 3, function (x) { return { kind: 'number', n: x }; }); break; }
      case 'oddeven': {
        var par = rng.pick(['odd', 'even']), hiO = ODDEVEN_MAX[age]; params = { parity: par };
        a = rng.pick(range(1, hiO).filter(function (x) { return parityOf(x) === par; }));
        ch = choicesFrom(rng, a, range(1, hiO).filter(function (x) { return parityOf(x) !== par; }), 3, function (x) { return { kind: 'number', n: x }; }); break;
      }
      default: throw new Error('DT.Content: unknown topic ' + topic);
    }
    return { topic: topic, promptKey: 'talk.' + topic, params: params, show: show, choices: ch.choices, answer: ch.answer, answerId: ch.answer };
  }

  /** 4 chapter topics for a session, easiest first. Without rng or `last`: DT.AGE_TOPICS (the first session). With both:
   *  chapter 1 = the pool topic left out last time (else the easiest one that did not open last time); chapters 2–4 =
   *  3 of the others (preferring topics left out of `last`), in pool (difficulty) order. */
  function topicsFor(age, rng, last) {
    age = ageOf(age);
    last = Array.isArray(last) ? last : [];
    if (!rng || !last.length) return DT.AGE_TOPICS[age].slice();
    var pool = DT.AGE_POOLS[age].slice(), ord = function (a, b) { return pool.indexOf(a) - pool.indexOf(b); };
    var unused = pool.filter(function (t) { return last.indexOf(t) < 0; });
    var first = unused.length ? unused[0] : pool[0];
    if (!unused.length) for (var i = 0; i < pool.length; i++) if (pool[i] !== last[0]) { first = pool[i]; break; }
    var rest = pool.filter(function (t) { return t !== first; });
    var fresh = rng.shuffle(rest.filter(function (t) { return last.indexOf(t) < 0; }));
    var old = rng.shuffle(rest.filter(function (t) { return last.indexOf(t) >= 0; }));
    return [first].concat(fresh.concat(old).slice(0, 3)).sort(ord);
  }

  DT.Content = {
    makeRound: makeRound, makeTalk: makeTalk, validate: validate, roundKey: roundKey, topicsFor: topicsFor, ageOf: ageOf, langOf: langOf,
    clash: clash, safeSetsOf: safeSetsOf, shapesFor: shapesFor, strokesFor: strokesFor, parityOf: parityOf, letterPool: letterPool,
    initialOf: initialOf, countN: countN, pathCount: pathCount, pathCheck: pathCheck, countSpots: countSpots, hexOf: hexOf,
    TOPICS: ALL_TOPICS, COLORS: COLORS, COLORS5: COLORS5, SHAPES4: SHAPES4, SIZE_SHAPES: SIZE_SHAPES, LETTER_POOL: LETTER_POOL, CLASH: CLASH,
    COLOR_SAFE_BELOW: COLOR_SAFE_BELOW, ADD_MAX: ADD_MAX, SUB_MAX: SUB_MAX, ODDEVEN_MAX: ODDEVEN_MAX,
    PLACE: { BED_W: BED_W, BED_H: BED_H, ROWS: ROWS, ROW_X0: ROW_X0, ROW_X1: ROW_X1, GOAL_X: GOAL_X, COLS: COLS, COL_Y: COL_Y, SIZE_BIG: SIZE_BIG,
      SIZE_SMALL: SIZE_SMALL, SLOT_MARGIN: SLOT_MARGIN, PATH_GAP: PATH_GAP, HEAD_GAP: HEAD_GAP, ROW_HEAD_GAP: ROW_HEAD_GAP, MIN_STROKE: MIN_STROKE,
      VALIDATE_TOL: VALIDATE_TOL, INITIAL_PIC: INITIAL_PIC }
  };
})(window.DT = window.DT || {});
