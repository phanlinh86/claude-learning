/* Coco's Oasis Dots — OD.PALETTE, OD.AGE_TOPICS, OD.AGE_POOLS, OD.ANIMAL_WORDS, OD.Content (pure + deterministic; DESIGN §5.1)
 *
 *   OD.Content.makeRound(topic, { age, lang, rng, roundIndex, surprise, prevPics?, short? }) → round   (self-checked)
 *   OD.Content.makeTalk(topic,  { age, lang, rng }) → talk
 *   OD.Content.validate(round) → null | 'reason'
 *   OD.Content.topicsFor(age, rng?, lastTopics?) → the 4 chapter topics (easiest first)
 *   OD.Content.outlineOf(templateId) → the template's outline [[x, y]…] (pictures.js `outline`, else a fallback hull)
 *   OD.Content.simplify(outline, n) → OD.Pictures.simplify when present, else the local Visvalingam–Whyatt copy
 *
 * round = { topic, age, lang, roundIndex, surprise null|'pigeon'|'ladybug', templateId, pic, name (pic name key), mode
 *           'seq'|'pick', N (outline dots), dots: [dot], steps: [step], key, seed, short }
 * dot   = { id (index), x, y (picture px), role 'outline'|'decoy', order (0..N-1 along the outline | -1), step (decoy: the
 *           step index it belongs to | -1), label: {kind 'plain'|'color'|'shape'|'number'|'letter'|'animal', value, color?,
 *           size?, pips?} }
 *   Dots 0..N-1 are the outline dots in drawing order (clockwise, dot 0 = the top-most-left vertex = the start / pen);
 *   decoys follow, grouped by step.
 * step  = { target (dot id), decoys: [dot id], promptKey, params, nameKind, nameValue, relaxed? ('band'|'segment') }
 *   Step k (k = 0..N-2) connects the pen to dot k+1; the closing line N-1 → 0 draws itself (world phase 'close').
 */
(function (OD) {
  'use strict';

  // DESIGN §3 answer palette (exact hex)
  OD.PALETTE = {
    red:    { base: '#E84A4A', dark: '#A8282E', light: '#F7A0A0' },
    blue:   { base: '#3C8DE8', dark: '#1F5BA8', light: '#A6CCF5' },
    yellow: { base: '#FFD23F', dark: '#C99A12', light: '#FFEB9C' },
    green:  { base: '#4CC26B', dark: '#2A8343', light: '#A8E6B8' },
    orange: { base: '#FF9A2E', dark: '#C4650C', light: '#FFCB8E' },
    purple: { base: '#8E44AD', dark: '#6840A8', light: '#D2BDF3' },
    pink:   { base: '#FF8FC0', dark: '#C9558A', light: '#FFCCE2' }      // an answer colour from age 5
  };
  for (var pk in OD.PALETTE) OD.PALETTE[pk].fill = OD.PALETTE[pk].base;
  var COLORS = ['red', 'blue', 'yellow', 'green', 'orange', 'purple'];
  var COLORS5 = COLORS.concat(['pink']);
  OD.SHAPES = OD.SHAPES || ['circle', 'square', 'triangle', 'star', 'heart', 'rect', 'diamond', 'oval'];
  // DESIGN §00 desert animals (pictures.js animalIcon draws all 8; i18n.js has their names + clues). Authoritative here.
  OD.OASIS_ANIMALS = ['camel', 'fennec', 'lizard', 'tortoise', 'meerkat', 'frog', 'duck', 'bird'];

  OD.AGE_TOPICS = {
    3: ['colors', 'shapes', 'size', 'animals'],
    4: ['colors', 'shapes', 'count', 'animals'],
    5: ['shapes', 'count', 'letters', 'animals'],
    6: ['lower', 'initial', 'add', 'count'],
    7: ['initial', 'add', 'sub', 'oddeven']
  };
  /* Every age has a POOL of 5 topics in difficulty order; a session plays 4 of them (rotating between sessions). */
  OD.AGE_POOLS = {
    3: ['colors', 'shapes', 'size', 'animals', 'count'],
    4: ['colors', 'size', 'shapes', 'count', 'animals'],
    5: ['colors', 'shapes', 'count', 'letters', 'animals'],
    6: ['letters', 'lower', 'initial', 'add', 'count'],
    7: ['count', 'initial', 'add', 'sub', 'oddeven']
  };
  var ALL_TOPICS = ['colors', 'shapes', 'size', 'animals', 'count', 'letters', 'lower', 'initial', 'add', 'sub', 'oddeven'];
  var SEQ_TOPICS = ['count', 'letters'];

  // ---- tables (DESIGN §5.1)
  var SHAPES4 = ['circle', 'square', 'triangle', 'star', 'heart'];   // ages ≤ 4; all 8 from age 5
  var LETTER_POOL = { en: 'ABCDEFGHIKLMNOPRSTUW', vi: 'ABCDEGHIKLMNOPSTUVXY' };
  var ALPHABET = { en: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ', vi: 'ABCDEGHIKLMNOPQRSTUVXY' };   // seq letter runs (VI: no diacritic letters)
  var NO_SHOW = 'I';                                                 // capital I is never shown (looks like small l)
  var LOWER_SKIP = 'IL';                                             // lower: capital I / small l look alike
  var ADD_MAX = { 5: 10, 6: 10, 7: 20 }, SUB_MAX = 10, ODDEVEN_MAX = { 5: 10, 6: 12, 7: 20 };
  var COUNT_TOP = { 3: 5, 4: 5, 5: 10, 6: 12, 7: 20 };
  var MAX_N = 12, MAX_STEPS = MAX_N - 1;

  // ---- geometry (picture px of the 600 × 400 board; DESIGN §4.2 / §5.1)
  var GEO = {
    outlineBox: [40, 40, 560, 360], outlineMinD: 96,
    decoyBox: [48, 48, 552, 352], decoyDotD: 100, decoyDecoyD: 100, decoySegD: 40, decoySegRelaxed: 24,
    decoyOwnSegD: 72,          // ≥ this far from its own step's line (pen → target): a straight stroke never grazes it
    bandLo: 110, bandHi: 220, grid: 8
  };

  /* 'initial' words (oasis animals = OD.OASIS_ANIMALS; older ones kept for any caller). VI without the classifier "con".
   * Initials EN C F L T M F D B, VI L C T R C Ê V C (i18n WORD_LIST) (fennec / frog share F, and cáo / cầy / chim share C: every step asks ONE
   * animal and its decoy letters never include that initial, so a step still has exactly one right answer). */
  OD.ANIMAL_WORDS = {
    en: { camel: 'camel', fennec: 'fennec fox', lizard: 'lizard', tortoise: 'tortoise', meerkat: 'meerkat', frog: 'frog', duck: 'duck', bird: 'bird',
      bear: 'bear', owl: 'owl', deer: 'deer', squirrel: 'squirrel', rabbit: 'rabbit', cat: 'cat', dog: 'dog', mouse: 'mouse' },
    vi: { camel: 'lạc đà', fennec: 'cáo sa mạc', lizard: 'thằn lằn', tortoise: 'rùa', meerkat: 'cầy meerkat', frog: 'ếch', duck: 'vịt', bird: 'chim',
      bear: 'gấu', owl: 'cú', deer: 'nai', squirrel: 'sóc', rabbit: 'thỏ', cat: 'mèo', dog: 'chó', mouse: 'chuột' }
  };
  /** The first LETTER of a word, upper case: Vietnamese letter marks kept (ê ô ơ ư ă â: ếch → Ê), tone marks dropped. */
  function firstLetter(w) {
    var d = w.charAt(0).normalize('NFD'), out = d.charAt(0);
    for (var i = 1; i < d.length; i++) { var c = d.charCodeAt(i); if (c === 0x302 || c === 0x306 || c === 0x31B) out += d.charAt(i); }
    return out.normalize('NFC').toUpperCase();
  }
  // voice matching for the 'initial' topic (i18n.js default OD.WORDS): add any oasis animal it lacks, never replace an entry
  (function () {
    if (!OD.WORDS) return;
    ['en', 'vi'].forEach(function (l) {
      var list = OD.WORDS[l];
      if (!Array.isArray(list)) return;
      OD.OASIS_ANIMALS.forEach(function (a) {
        if (list.some(function (e) { return e && (e.animal === a || e.id === a); })) return;
        var w = OD.ANIMAL_WORDS[l][a];
        if (w) list.push({ id: a, word: w, animal: a, initial: firstLetter(w) });
      });
    });
  })();
  function initialOf(animal, lang) {
    var w = OD.ANIMAL_WORDS[langOf(lang)][animal];
    return w ? firstLetter(w) : null;
  }

  /* Colour-blind / toddler safety (DESIGN §3): below age 5 the choices of one step never hold blue+purple, red+green,
   * yellow+orange or green+orange, and no pink. */
  var COLOR_SAFE_BELOW = 5;
  var CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange']];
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
  var SAFE = { 1: safeSetsOf(1), 2: safeSetsOf(2), 3: safeSetsOf(3), 4: safeSetsOf(4) };

  function ageOf(a) { a = Math.round(+a || 4); return a < 3 ? 3 : a > 7 ? 7 : a; }
  function langOf(l) { return l === 'vi' ? 'vi' : 'en'; }
  function range(a, b) { var r = []; for (var i = a; i <= b; i++) r.push(i); return r; }
  function shapesFor(age) { return age >= 5 ? OD.SHAPES.slice() : SHAPES4.slice(); }
  function letterPool(lang, topic) {
    var P = LETTER_POOL[langOf(lang)].split('');
    return P.filter(function (c) { return (topic === 'lower' ? LOWER_SKIP : NO_SHOW).indexOf(c) < 0; });
  }
  function parityOf(n) { return n % 2 ? 'odd' : 'even'; }
  /** k distinct colours; below age 5 a clash-free set (k ≤ 3). */
  function colourSet(rng, age, k) {
    if (age < COLOR_SAFE_BELOW) return rng.shuffle(rng.pick(SAFE[Math.min(3, k)]).slice()).slice(0, k);
    return rng.sample(COLORS5, k);
  }
  function Pics() { if (!OD.Pictures) throw new Error('OD.Content: OD.Pictures (pictures.js) is not loaded'); return OD.Pictures; }
  function hyp(x, y) { return Math.sqrt(x * x + y * y); }
  function segDist(px, py, ax, ay, bx, by) {
    var dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy, u = L ? ((px - ax) * dx + (py - ay) * dy) / L : 0;
    u = u < 0 ? 0 : u > 1 ? 1 : u;
    return hyp(px - ax - u * dx, py - ay - u * dy);
  }
  function cross(o, a, b) { return (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]); }
  function segsCross(a, b, c, d) {
    var d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
    return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
  }
  /** true when the closed polygon has no two non-adjacent edges crossing. */
  function simplePoly(p) {
    var n = p.length;
    if (n < 3) return false;
    for (var i = 0; i < n; i++) for (var j = i + 1; j < n; j++) {
      if (j === i + 1 || (i === 0 && j === n - 1)) continue;
      if (segsCross(p[i], p[(i + 1) % n], p[j], p[(j + 1) % n])) return false;
    }
    return true;
  }
  function shoelace(p) { var a = 0; for (var i = 0; i < p.length; i++) { var q = p[(i + 1) % p.length]; a += p[i][0] * q[1] - q[0] * p[i][1]; } return a / 2; }

  // ---------------- outlines (DESIGN §4.2) ----------------
  /** Visvalingam–Whyatt: repeatedly drop the vertex whose triangle with its neighbours has the smallest area (ties → the
   *  lowest index) until n remain. Local copy used only when OD.Pictures.simplify is missing. */
  function simplifyLocal(outline, n) {
    var p = outline.map(function (q) { return [q[0], q[1]]; });
    while (p.length > Math.max(3, n)) {
      var best = -1, ba = Infinity;
      for (var i = 0; i < p.length; i++) {
        var A = p[(i - 1 + p.length) % p.length], B = p[i], C = p[(i + 1) % p.length];
        var ar = Math.abs(cross(A, B, C)) / 2;
        if (ar < ba - 1e-9) { ba = ar; best = i; }
      }
      p.splice(best, 1);
    }
    return p;
  }
  function simplify(outline, n) {
    if (OD.Pictures && typeof OD.Pictures.simplify === 'function') return OD.Pictures.simplify(outline, n).map(function (q) { return [q[0], q[1]]; });
    return simplifyLocal(outline, n);
  }
  function partBox(p) {
    if (p.bbox) return p.bbox;
    var b = [1e9, 1e9, -1e9, -1e9];
    (function walk(h) {
      if (!h) return;
      if (h.type === 'ellipse') { b[0] = Math.min(b[0], h.cx - h.rx); b[1] = Math.min(b[1], h.cy - h.ry); b[2] = Math.max(b[2], h.cx + h.rx); b[3] = Math.max(b[3], h.cy + h.ry); }
      else if (h.type === 'multi') (h.list || []).forEach(walk);
      else (h.pts || []).forEach(function (q) { b[0] = Math.min(b[0], q[0]); b[1] = Math.min(b[1], q[1]); b[2] = Math.max(b[2], q[0]); b[3] = Math.max(b[3], q[1]); });
    })(p.hit);
    return b;
  }
  function hull(pts) {
    pts = pts.slice().sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; });
    var lo = [], up = [], i;
    for (i = 0; i < pts.length; i++) { while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], pts[i]) <= 0) lo.pop(); lo.push(pts[i]); }
    for (i = pts.length - 1; i >= 0; i--) { while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], pts[i]) <= 0) up.pop(); up.push(pts[i]); }
    lo.pop(); up.pop();
    return lo.concat(up);
  }
  function minPairD(p) { var m = Infinity; for (var i = 0; i < p.length; i++) for (var j = i + 1; j < p.length; j++) m = Math.min(m, hyp(p[i][0] - p[j][0], p[i][1] - p[j][1])); return m; }
  /** Fallback outline (pictures.js without `outline`): convex hull of the parts' bbox corners (clamped into the outline
   *  box), resampled at equal perimeter steps to 10 vertices (fewer while two would be < 96 px apart), clockwise. */
  function fallbackOutline(pic) {
    var B = GEO.outlineBox, c = [];
    pic.parts.forEach(function (p) {
      var b = partBox(p);
      [[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]].forEach(function (q) {
        c.push([Math.min(B[2], Math.max(B[0], q[0])), Math.min(B[3], Math.max(B[1], q[1]))]);
      });
    });
    var h = hull(c);
    if (shoelace(h) < 0) h.reverse();   // clockwise on screen (y down) = positive shoelace
    var per = 0, segs = [];
    for (var i = 0; i < h.length; i++) { var a = h[i], b2 = h[(i + 1) % h.length], L = hyp(b2[0] - a[0], b2[1] - a[1]); segs.push({ a: a, b: b2, L: L, at: per }); per += L; }
    for (var n = 10; n >= 3; n--) {
      var out = [];
      for (var k = 0; k < n; k++) {
        var s = per * k / n, sg = segs[0];
        for (var j = 0; j < segs.length; j++) if (segs[j].at <= s + 1e-9) sg = segs[j];
        var u = sg.L ? (s - sg.at) / sg.L : 0;
        out.push([Math.round(sg.a[0] + (sg.b[0] - sg.a[0]) * u), Math.round(sg.a[1] + (sg.b[1] - sg.a[1]) * u)]);
      }
      if (minPairD(out) >= GEO.outlineMinD) return out;
    }
    return h.slice(0, 3);
  }
  var OUTL = {};
  function outlineOf(tid, pic) {
    var T = Pics().TEMPLATES[tid] || {};
    var o = (pic && pic.outline) || T.outline;
    if (o && o.length >= 3) return o;
    if (!OUTL[tid]) OUTL[tid] = fallbackOutline(pic || Pics().build(tid, {}));
    return OUTL[tid];
  }
  /** The most outline dots a template takes: ≤ its outline's vertex count and ≤ MAX_N, and only as far as every n from 3 up
   *  keeps the dots ≥ outlineMinD apart in a simple polygon (an artist's outline with two close vertices then simply
   *  caps the template at the largest n that still reads — validate() would reject those rounds anyway). Cached per outline. */
  var MAXD = {};
  function maxDots(tid) {
    var o = outlineOf(tid), key = tid + '#' + o.length + '#' + (o[0] ? o[0][0] + ',' + o[0][1] : '');
    if (MAXD[key] != null) return MAXD[key];
    var m = Math.min(MAX_N, o.length), best = Math.min(3, m);
    for (var n = 4; n <= m; n++) {
      var d = outlineDots(tid, null, n);
      if (d.length !== n || !simplePoly(d) || minPairD(d) < GEO.outlineMinD - 1e-6) break;
      best = n;
    }
    return (MAXD[key] = best);
  }
  /** The N outline dots of a template: simplify(outline, N) rotated so dot 0 is the top-most-left vertex (min x + y). */
  function outlineDots(tid, pic, N) {
    var p = simplify(outlineOf(tid, pic), N), k = 0;
    for (var i = 1; i < p.length; i++) if (p[i][0] + p[i][1] < p[k][0] + p[k][1] - 1e-9) k = i;
    return p.slice(k).concat(p.slice(0, k));
  }

  // ---------------- templates ----------------
  function partsTemplates() { return Pics().list('parts'); }
  /** `prev` = template ids used so far this session (oldest first): the unused ones (with ≥ n outline vertices; the readable
   *  ones for n first) when there are any, else the least-recently used half (never the one just played when the pool has ≥ 2). */
  function minDotsOf(id) { var T = Pics().TEMPLATES[id]; return (T && T.minDots) || 3; }
  function templatesFor(n, prev, warm) {
    var all = partsTemplates().filter(function (id) { return maxDots(id) >= n; });
    if (!warm) {   // the warm-up-only shapes (pictures.js `warmUp: true`, e.g. tent, mountain, pennant) stay for the warm-ups while there is other choice
      var T = Pics().TEMPLATES, rest = all.filter(function (id) { return !(T[id] && T[id].warmUp); });
      if (rest.length >= 4) all = rest;
    }
    if (warm) {   // the warm-up (3 dots): a template whose 3-dot outline reads as the thing (pictures.js `minDots` ≤ 3)
      var easy = all.filter(function (id) { return minDotsOf(id) <= n; });
      if (easy.length >= 2) {
        if (!prev || !prev.length) return easy;
        var freshE = easy.filter(function (id) { return prev.indexOf(id) < 0; });
        if (freshE.length) return freshE;
        var last = prev[prev.length - 1];
        var lr = easy.filter(function (id) { return id !== last; }).sort(function (a, b) { return prev.lastIndexOf(a) - prev.lastIndexOf(b); });
        return lr.slice(0, Math.max(1, Math.ceil(lr.length / 2)));
      }
    }
    if (!prev || !prev.length || all.length < 2) {
      var ok = all.filter(function (id) { return minDotsOf(id) <= n + 1; });   // a session's first picture: some variety
      return ok.length ? ok : all;
    }
    // readable first (pictures.js `minDots`: the smallest N whose outline still reads as the thing): unused templates with
    // minDots ≤ n, then ≤ n + 1, then any unused one
    for (var slack = 0; slack <= 1; slack++) {
      var tier = all.filter(function (id) { return prev.indexOf(id) < 0 && minDotsOf(id) <= n + slack; });
      if (tier.length) return tier;
    }
    var fresh = all.filter(function (id) { return prev.indexOf(id) < 0; });
    if (fresh.length) return fresh;
    var used = all.map(function (id, i) { return { id: id, at: prev.lastIndexOf(id), i: i }; });
    used.sort(function (a, b) { return a.at - b.at || a.i - b.i; });
    return used.slice(0, Math.max(1, Math.min(used.length - 1, Math.ceil(used.length / 2)))).map(function (u) { return u.id; });
  }
  function maxDotsAll() { var m = 3; partsTemplates().forEach(function (id) { m = Math.max(m, maxDots(id)); }); return m; }

  // ---------------- dot counts (DESIGN §5.1) ----------------
  /** Outline dots N for a round: warm-up 3; else by age / mode / topic, low end when `short`, ≤ what the outlines hold. */
  function dotsFor(topic, age, ri, short, rng, cap) {
    if (ri === 0) return 3;
    var lo, hi, n;
    if (topic === 'count') {
      if (age <= 3) { lo = 3; hi = 4; }
      else if (age === 4) { lo = 5; hi = 5; }   // playtest: 5 pebbles read the pictures far better than 4
      else if (age === 5) { n = [3, 6, 8, 10][Math.min(3, ri)]; return Math.min(cap, short ? 6 : n); }   // 1–10 in steps
      else if (age === 6) { lo = 6; hi = 10; }
      else { lo = 5; hi = 7; }
    } else if (topic === 'letters') {
      if (age <= 5) { lo = 5; hi = 7; } else if (age === 6) { lo = 6; hi = 8; } else { lo = 5; hi = 7; }
    } else {   // pick mode: every dot is an ask with decoys — the low end of the DESIGN bands keeps chapters ≈ 60–100 s;
      // a ramp: rounds 1–2 take the low end, round 3 anywhere in the band (playtest: pick chapters ran ≈ 100 s)
      lo = PICK_N[age][0]; hi = PICK_N[age][1];
      if (ri <= 2) hi = lo;
    }
    hi = Math.min(hi, cap); lo = Math.min(lo, hi);
    return short ? lo : rng.int(lo, hi);
  }
  var PICK_N = { 3: [3, 4], 4: [4, 5], 5: [5, 6], 6: [5, 6], 7: [5, 6] };   // age 6 was [6, 7]: half its chapters were cut
  function decoysFor(topic, age, rng) {
    if (topic === 'size') return 1;
    return age <= 3 ? 1 : age === 4 ? 2 : rng.int(2, 3);
  }

  // ---------------- labels ----------------
  function L(kind, value, extra) { var l = { kind: kind, value: value }; if (extra) for (var k in extra) l[k] = extra[k]; return l; }
  /** The name of what a label shows (i18n `name()`): {nameKind, nameValue}. */
  function nameOfLabel(l) {
    switch (l.kind) {
      case 'color': return { nameKind: 'color', nameValue: l.value };
      case 'shape': return l.size ? { nameKind: 'size', nameValue: l.size, shape: l.value } : { nameKind: 'shape', nameValue: l.value, color: l.color || null };
      case 'animal': return { nameKind: 'animal', nameValue: l.value };
      case 'letter': return { nameKind: 'letter', nameValue: l.value };
      case 'number': return { nameKind: 'number', nameValue: l.value };
      default: return { nameKind: 'plain', nameValue: null };
    }
  }
  /** Does label `l` answer the step's question? (the self-check's single source of truth) */
  function answers(topic, q, l, lang) {
    switch (topic) {
      case 'colors': return l.kind === 'color' && l.value === q.color;
      case 'shapes': return l.kind === 'shape' && !l.size && l.value === q.shape && (q.color || null) === (l.color || null);
      case 'size': return l.kind === 'shape' && l.size === q.size && l.value === q.shape;
      case 'animals': return l.kind === 'animal' && l.value === q.animal;
      case 'lower': return l.kind === 'letter' && l.value === q.small;
      case 'initial': return l.kind === 'letter' && l.value === initialOf(q.animal, lang);
      case 'add': return l.kind === 'number' && l.value === q.a + q.b;
      case 'sub': return l.kind === 'number' && l.value === q.a - q.b;
      case 'oddeven': return l.kind === 'number' && parityOf(l.value) === q.parity;
      default: return false;
    }
  }
  /** One pick-mode question: { params, target label, decoy labels, nameKind, nameValue, key (for "not twice in a row") }. */
  function pickQuestion(topic, age, lang, rng, nd, prevKey, avoidParity) {
    for (var tries = 0; tries < 40; tries++) {
      var q = pickQ(topic, age, lang, rng, nd);
      if (q.key !== prevKey && !(avoidParity && q.params && q.params.parity === avoidParity)) return q;
    }
    return q;
  }
  function pickQ(topic, age, lang, rng, nd) {
    var t, dec = [], params, nm, key, i, pool;
    switch (topic) {
      case 'colors': {
        var set = colourSet(rng, age, nd + 1);
        t = set[0]; dec = set.slice(1);
        params = { color: t }; key = t;
        return { params: params, target: L('color', t), decoys: dec.map(function (c) { return L('color', c); }), nameKind: 'color', nameValue: t, key: key };
      }
      case 'shapes': {
        var shp = shapesFor(age);
        if (age < 5) {
          var ss = rng.sample(shp, nd + 1); t = ss[0];
          return { params: { shape: t }, target: L('shape', t), decoys: ss.slice(1).map(function (s) { return L('shape', s); }), nameKind: 'shape', nameValue: t, key: t };
        }
        // age 5+: coloured chalk shapes, ask "the RED STAR": decoys share the shape OR the colour when possible
        var col = rng.pick(COLORS5), sh = rng.pick(shp), seen = {}, out = [];
        seen[sh + '|' + col] = 1;
        var cand = [];
        COLORS5.forEach(function (c) { if (c !== col) cand.push([sh, c, 0]); });
        shp.forEach(function (s) { if (s !== sh) cand.push([s, col, 1]); });
        rng.shuffle(cand);
        var want = [0, 1];   // one same-shape, one same-colour first
        for (i = 0; i < want.length && out.length < nd; i++) for (var j = 0; j < cand.length; j++) if (cand[j][2] === want[i] && !seen[cand[j][0] + '|' + cand[j][1]]) { seen[cand[j][0] + '|' + cand[j][1]] = 1; out.push(cand[j]); break; }
        for (j = 0; j < cand.length && out.length < nd; j++) if (!seen[cand[j][0] + '|' + cand[j][1]]) { seen[cand[j][0] + '|' + cand[j][1]] = 1; out.push(cand[j]); }
        return { params: { shape: sh, color: col }, target: L('shape', sh, { color: col }), decoys: out.map(function (q) { return L('shape', q[0], { color: q[1] }); }),
          nameKind: 'shape', nameValue: sh, key: sh + '|' + col };
      }
      case 'size': {
        var s1 = rng.pick(SHAPES4), sz = rng.pick(['big', 'small']), other = sz === 'big' ? 'small' : 'big';
        return { params: { size: sz, shape: s1 }, target: L('shape', s1, { size: sz }), decoys: [L('shape', s1, { size: other })], nameKind: 'size', nameValue: sz, key: sz };
      }
      case 'animals': {
        pool = OD.OASIS_ANIMALS.slice();
        var an = rng.sample(pool, nd + 1);
        if (age <= 4 && an.indexOf('bird') >= 0 && an.indexOf('duck') >= 0) {   // look alike in chalk
          var rest = pool.filter(function (a) { return an.indexOf(a) < 0; });
          an[an.indexOf(an[0] === 'duck' ? 'bird' : 'duck')] = rng.pick(rest);
        }
        t = an[0];
        return { params: { animal: t }, target: L('animal', t), decoys: an.slice(1).map(function (a) { return L('animal', a); }), nameKind: 'animal', nameValue: t, key: t };
      }
      case 'lower': {
        var lp = rng.sample(letterPool(lang, 'lower'), nd + 1), sm = lp.map(function (c) { return c.toLowerCase(); });
        return { params: { letter: lp[0], small: sm[0] }, target: L('letter', sm[0]), decoys: sm.slice(1).map(function (c) { return L('letter', c); }), nameKind: 'letter', nameValue: sm[0], key: sm[0] };
      }
      case 'initial': {
        var a0 = rng.pick(OD.OASIS_ANIMALS), I = initialOf(a0, lang);
        var others = letterPool(lang, 'initial').filter(function (c) { return c !== I; });
        var dl = rng.sample(others, nd);
        return { params: { animal: a0, word: OD.ANIMAL_WORDS[langOf(lang)][a0], letter: I }, target: L('letter', I), decoys: dl.map(function (c) { return L('letter', c); }),
          nameKind: 'letter', nameValue: I, key: a0 };
      }
      case 'add': case 'sub': {
        var a, b, res, hi;
        if (topic === 'add') { hi = ADD_MAX[age] || 10; res = rng.int(age >= 7 ? 4 : 2, hi); a = rng.int(1, res - 1); b = res - a; }
        else { hi = SUB_MAX; res = rng.int(0, SUB_MAX - 1); b = rng.int(1, SUB_MAX - res); a = res + b; }
        var lo2 = topic === 'add' ? 1 : 0, near = rng.shuffle(range(lo2, hi).filter(function (x) { return x !== res && Math.abs(x - res) <= 3; }));
        if (near.length < nd) near = near.concat(rng.shuffle(range(lo2, hi).filter(function (x) { return x !== res && near.indexOf(x) < 0; })));
        return { params: { a: a, b: b }, target: L('number', res), decoys: near.slice(0, nd).map(function (x) { return L('number', x); }), nameKind: 'number', nameValue: res, key: String(res) };
      }
      case 'oddeven': {
        var par = rng.pick(['odd', 'even']), hiO = ODDEVEN_MAX[age] || 12;
        var right = rng.pick(range(1, hiO).filter(function (x) { return parityOf(x) === par; }));
        var wrong = rng.sample(range(1, hiO).filter(function (x) { return parityOf(x) !== par; }), nd);
        return { params: { parity: par }, target: L('number', right), decoys: wrong.map(function (x) { return L('number', x); }), nameKind: 'parity', nameValue: par, key: String(right) };
      }
    }
    throw new Error('OD.Content: unknown pick topic ' + topic);
  }

  // ---------------- seq labels ----------------
  function seqLabels(topic, age, lang, rng, ri, N) {
    var out = [], i;
    if (topic === 'count') {
      var top = COUNT_TOP[age] || 10, start = 1;
      if (age >= 6 && ri >= 2) start = rng.int(1, Math.max(1, top - N + 1));
      top = Math.max(top, N);
      for (i = 0; i < N; i++) { var v = start + i, l = L('number', v); if (age <= 4 && v <= 5) l.pips = true; out.push(l); }
      return out;
    }
    var A = ALPHABET[langOf(lang)], runs = [];
    for (var s = 0; s + N <= A.length; s++) { var run = A.substr(s, N); if (run.indexOf(NO_SHOW) < 0) runs.push(run); }
    var r0 = age <= 5 || ri <= 1 ? A.substr(0, N) : rng.pick(runs);
    if (r0.indexOf(NO_SHOW) >= 0) r0 = runs[0];
    for (i = 0; i < N; i++) out.push(L('letter', r0.charAt(i)));
    return out;
  }

  // ---------------- decoy placement ----------------
  function placeDecoys(rng, outline, target, n, cands) {
    var chosen = [], relaxed = null;
    function pickFrom(list) {
      var ok = list.filter(function (c) {
        for (var i = 0; i < chosen.length; i++) if (hyp(c[0] - chosen[i][0], c[1] - chosen[i][1]) < GEO.decoyDecoyD) return false;
        return true;
      });
      return ok.length ? ok[Math.floor(rng.next() * ok.length)] : null;
    }
    var tiers = [
      { list: cands.strict, band: true }, { list: cands.strict, band: false, why: 'band' },
      { list: cands.relaxed, band: false, why: 'segment' }, { list: cands.any, band: false, why: 'segment' }];
    while (chosen.length < n) {
      var got = null;
      for (var t = 0; t < tiers.length && !got; t++) {
        var T = tiers[t], list = T.band ? T.list.filter(function (c) { var d = hyp(c[0] - target[0], c[1] - target[1]); return d >= GEO.bandLo && d <= GEO.bandHi; }) : T.list;
        got = pickFrom(list);
        if (got && T.why && (relaxed !== 'segment')) relaxed = T.why;
      }
      if (!got) return null;
      chosen.push(got);
    }
    return { pts: chosen, relaxed: relaxed };
  }
  var CANDS = {};   // per template × N (outline dots are a pure function of both)
  function candidates(outline) {
    var B = GEO.decoyBox, g = GEO.grid, strict = [], relaxed = [], any = [], n = outline.length;
    for (var y = B[1]; y <= B[3] + 1e-9; y += g) for (var x = B[0]; x <= B[2] + 1e-9; x += g) {
      var ok = true, sd = Infinity, i;
      for (i = 0; i < n && ok; i++) if (hyp(x - outline[i][0], y - outline[i][1]) < GEO.decoyDotD) ok = false;
      if (!ok) continue;
      for (i = 0; i < n; i++) { var a = outline[i], b = outline[(i + 1) % n]; sd = Math.min(sd, segDist(x, y, a[0], a[1], b[0], b[1])); }
      any.push([x, y]);
      if (sd >= GEO.decoySegRelaxed) relaxed.push([x, y]);
      if (sd >= GEO.decoySegD) strict.push([x, y]);
    }
    return { strict: strict, relaxed: relaxed, any: any };
  }

  // ---------------- rounds ----------------
  function buildRound(topic, age, lang, rng, ri, prev, short) {
    var mode = SEQ_TOPICS.indexOf(topic) >= 0 ? 'seq' : 'pick';
    var N = dotsFor(topic, age, ri, short, rng, maxDotsAll());
    var ids = templatesFor(N, prev, ri === 0);
    if (!ids.length) throw new Error('no parts template with ' + N + ' outline vertices');
    var tid = rng.pick(ids), pic = Pics().build(tid, {}), T = Pics().TEMPLATES[tid] || {};
    var pts = outlineDots(tid, pic, N);
    N = pts.length;
    var dots = [], steps = [], i;
    for (i = 0; i < N; i++) dots.push({ id: i, x: pts[i][0], y: pts[i][1], role: 'outline', order: i, step: -1, label: L('plain', null) });
    if (mode === 'seq') {
      var labs = seqLabels(topic, age, lang, rng, ri, N);
      for (i = 0; i < N; i++) dots[i].label = labs[i];
      for (i = 1; i < N; i++) {
        var lb = labs[i];
        steps.push({ target: i, decoys: [], promptKey: 'p.seq', params: { kind: lb.kind, value: lb.value, prev: labs[i - 1].value, first: i === 1, start: labs[0].value },
          nameKind: lb.kind, nameValue: lb.value });
      }
    } else {
      var ck = tid + ':' + N, cands = CANDS[ck] || (CANDS[ck] = candidates(pts)), prevKey = null, parRun = [];
      for (i = 1; i < N; i++) {
        // odd / even: the same parity twice in a row at most once per round (never three in a row; "Find an odd number!"
        // again and again sounds stuck)
        var reps = 0; for (var pr = 1; pr < parRun.length; pr++) if (parRun[pr] === parRun[pr - 1]) reps++;
        var avoid = reps >= 1 && parRun.length ? parRun[parRun.length - 1] : null;
        var nd = decoysFor(topic, age, rng), q = pickQuestion(topic, age, lang, rng, nd, prevKey, avoid);
        prevKey = q.key;
        if (q.params && q.params.parity) parRun.push(q.params.parity);
        dots[i].label = q.target;
        var A0 = pts[i - 1], B0 = pts[i], own = function (c) { return segDist(c[0], c[1], A0[0], A0[1], B0[0], B0[1]) >= GEO.decoyOwnSegD; };
        var pl = placeDecoys(rng, pts, pts[i], q.decoys.length, { strict: cands.strict.filter(own), relaxed: cands.relaxed.filter(own), any: cands.any.filter(own) });
        if (!pl) throw new Error('no room for ' + q.decoys.length + ' decoys');
        var dIds = [];
        for (var k = 0; k < q.decoys.length; k++) {
          var id = dots.length;
          dots.push({ id: id, x: pl.pts[k][0], y: pl.pts[k][1], role: 'decoy', order: -1, step: i - 1, label: q.decoys[k] });
          dIds.push(id);
        }
        var st = { target: i, decoys: dIds, promptKey: 'p.' + topic, params: q.params, nameKind: q.nameKind, nameValue: q.nameValue };
        if (pl.relaxed) st.relaxed = pl.relaxed;
        steps.push(st);
      }
    }
    var r = { topic: topic, age: age, lang: lang, roundIndex: ri, surprise: null, templateId: tid, pic: pic, name: T.name || tid, alive: pic.alive,
      mode: mode, N: N, dots: dots, steps: steps, short: !!short };
    r.key = roundKey(r);
    return r;
  }
  function roundKey(r) {
    return r.templateId + '#' + r.N + '#' + r.dots.map(function (d) { return d.x + ',' + d.y + ':' + d.label.kind + '=' + d.label.value + (d.label.color || '') + (d.label.size || ''); }).join(';');
  }

  /**
   * makeRound(topic, { age, lang, rng, roundIndex, surprise, prevPics?, short? }) → round. `prevPics` = template ids used so
   * far this session, oldest first (unused templates first, else the least-recently used; never back-to-back when the pool
   * allows; so never a repeat inside a 4-round chapter). `short` (the world sets it when the chapter runs long): the low end
   * of the dot band.
   */
  function makeRound(topic, o) {
    o = o || {};
    var age = ageOf(o.age), lang = langOf(o.lang), rng = o.rng || new OD.RNG(1), ri = o.roundIndex || 0;
    if (ALL_TOPICS.indexOf(topic) < 0) throw new Error('OD.Content: unknown topic ' + topic);
    var r = null, err = null, prev = o.prevPics || null;
    for (var attempt = 0; attempt < 40; attempt++) {
      try { r = buildRound(topic, age, lang, rng, ri, attempt < 30 ? prev : null, !!o.short); err = validate(r); }
      catch (e) { r = null; err = e.message; }
      if (!err) break;
    }
    if (err) throw new Error('OD.Content: invalid round (' + topic + ', age ' + age + ', round ' + ri + '): ' + err);
    r.surprise = ri === 0 ? null : (o.surprise === 'pigeon' || o.surprise === 'ladybug' ? o.surprise : null);
    r.seed = (rng.next() * 4294967296) >>> 0;
    return r;
  }

  // ---------------- self-check ----------------
  /** null when the round is completable and follows every rule (DESIGN §5.1 / §3), else the reason. */
  function validate(r) {
    if (!r || !r.pic || !r.dots || !r.steps) return 'no picture / dots / steps';
    if (r.pic.kind !== 'parts') return 'picture kind ' + r.pic.kind;
    var N = r.N, i, j, D = r.dots, OB = GEO.outlineBox, DB = GEO.decoyBox;
    if (!(N >= 3) || N > MAX_N) return 'N ' + N;
    if (r.roundIndex === 0 && N !== 3) return 'warm-up with ' + N + ' dots';
    if (r.mode !== (SEQ_TOPICS.indexOf(r.topic) >= 0 ? 'seq' : 'pick')) return 'mode ' + r.mode;
    if (r.steps.length !== N - 1) return r.steps.length + ' steps for ' + N + ' dots';
    var out = D.slice(0, N), pts = out.map(function (d) { return [d.x, d.y]; });
    for (i = 0; i < D.length; i++) if (D[i].id !== i) return 'dot id ' + i;
    for (i = 0; i < N; i++) {
      var d = out[i];
      if (d.role !== 'outline' || d.order !== i) return 'outline dot ' + i;
      if (d.x < OB[0] || d.x > OB[2] || d.y < OB[1] || d.y > OB[3]) return 'outline dot ' + i + ' outside the box';
      for (j = i + 1; j < N; j++) if (hyp(d.x - out[j].x, d.y - out[j].y) < GEO.outlineMinD - 1e-6) return 'outline dots ' + i + ',' + j + ' < ' + GEO.outlineMinD + ' px';
    }
    if (!simplePoly(pts)) return 'outline polygon not simple';
    for (i = 1; i < N; i++) if (pts[i][0] + pts[i][1] < pts[0][0] + pts[0][1] - 1e-9) return 'dot 0 is not the top-most-left';
    var stepOf = {};
    for (i = N; i < D.length; i++) {
      var q = D[i];
      if (q.role !== 'decoy' || q.order !== -1 || !(q.step >= 0 && q.step < N - 1)) return 'decoy ' + i;
      if (q.x < DB[0] || q.x > DB[2] || q.y < DB[1] || q.y > DB[3]) return 'decoy ' + i + ' outside the box';
      for (j = 0; j < N; j++) if (hyp(q.x - pts[j][0], q.y - pts[j][1]) < GEO.decoyDotD - 1e-6) return 'decoy ' + i + ' near outline dot ' + j;
      if (stepOf[i] !== undefined) return 'decoy ' + i + ' twice';
    }
    var seen = {};
    for (i = 0; i < r.steps.length; i++) {
      var s = r.steps[i];
      if (s.target !== i + 1) return 'step ' + i + ' target ' + s.target;
      if (!s.promptKey || !s.params || s.nameKind == null) return 'step ' + i + ' prompt';
      if (r.mode === 'seq') {
        if (s.decoys.length) return 'seq step with decoys';
        if (s.promptKey !== 'p.seq') return 'seq prompt';
        continue;
      }
      if (s.promptKey !== 'p.' + r.topic) return 'prompt key ' + s.promptKey;
      var nd = s.decoys.length, want = r.topic === 'size' ? 1 : r.age <= 3 ? 1 : r.age === 4 ? 2 : -1;
      if (want > 0 ? nd !== want : (nd < 2 || nd > 3)) return 'step ' + i + ': ' + nd + ' decoys';
      var choices = [D[s.target].label], vals = [];
      for (j = 0; j < nd; j++) {
        var dc = D[s.decoys[j]];
        if (!dc || dc.role !== 'decoy' || dc.step !== i) return 'step ' + i + ' decoy ' + s.decoys[j];
        stepOf[dc.id] = i;
        choices.push(dc.label);
        for (var k = 0; k < j; k++) { var o2 = D[s.decoys[k]]; if (hyp(dc.x - o2.x, dc.y - o2.y) < GEO.decoyDecoyD - 1e-6) return 'step ' + i + ' decoys too close'; }
        var sd = Infinity;
        if (segDist(dc.x, dc.y, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]) < GEO.decoyOwnSegD - 1e-6) return 'decoy ' + dc.id + ' near its own line';
        for (k = 0; k < N; k++) { var a = pts[k], b = pts[(k + 1) % N]; sd = Math.min(sd, segDist(dc.x, dc.y, a[0], a[1], b[0], b[1])); }
        if (sd < GEO.decoySegD - 1e-6 && s.relaxed !== 'segment') return 'decoy ' + dc.id + ' ' + sd.toFixed(0) + ' px from a line';
      }
      // exactly one right answer among the step's choices
      var right = choices.filter(function (l) { return answers(r.topic, s.params, l, r.lang); }).length;
      if (right !== 1 || !answers(r.topic, s.params, choices[0], r.lang)) return 'step ' + i + ': ' + right + ' right answers';
      // the same value never twice in one step
      choices.forEach(function (l) { vals.push(l.kind + '|' + l.value + '|' + (l.color || '') + '|' + (l.size || '')); });
      for (j = 0; j < vals.length; j++) if (vals.indexOf(vals[j]) !== j) return 'step ' + i + ' repeats ' + vals[j];
      if (r.topic === 'colors' && r.age < COLOR_SAFE_BELOW) {
        var cs = choices.map(function (l) { return l.value; });
        if (clash(cs) || cs.indexOf('pink') >= 0) return 'colour clash in ' + cs.join('+');
      }
      if (r.topic === 'shapes' && r.age >= 5 && !s.params.color) return 'age-5 shapes without a colour';
      if (r.topic === 'shapes' || r.topic === 'size') for (j = 0; j < choices.length; j++) if (shapesFor(r.age).indexOf(choices[j].value) < 0) return 'shape ' + choices[j].value + ' at age ' + r.age;
      if (r.topic === 'animals' && r.age <= 4) { var an = choices.map(function (l) { return l.value; }); if (an.indexOf('bird') >= 0 && an.indexOf('duck') >= 0) return 'bird + duck together'; }
      if (r.topic === 'lower') for (j = 0; j < choices.length; j++) if (/[il]/.test(choices[j].value)) return 'lower-case i / l';
      if (r.topic === 'add' && (s.params.a + s.params.b > (ADD_MAX[r.age] || 10) || s.params.a < 1 || s.params.b < 1)) return 'add range';
      if (r.topic === 'sub' && (s.params.a > SUB_MAX || s.params.a - s.params.b < 0 || s.params.b < 1)) return 'sub range';
      if (i > 0) {   // no value asked twice in a row
        var pv = r.steps[i - 1];
        var same = r.topic === 'initial' ? pv.params.animal === s.params.animal : r.topic === 'size' ? false :
          String(D[pv.target].label.value) + (D[pv.target].label.color || '') === String(D[s.target].label.value) + (D[s.target].label.color || '');
        if (same) return 'step ' + i + ' asks the same as step ' + (i - 1);
      }
    }
    for (i = N; i < D.length; i++) if (stepOf[i] === undefined) return 'decoy ' + i + ' of no step';
    // labels: shown letters never I (capital) / l (small); seq labels unique + consecutive
    for (i = 0; i < D.length; i++) {
      var lb = D[i].label;
      if (lb.kind === 'letter' && (lb.value === 'I' || lb.value === 'l')) return 'shows ' + lb.value;
      if (r.mode === 'pick' && i === 0 && lb.kind !== 'plain') return 'start dot labelled';
    }
    if (r.mode === 'seq') {
      var sv = out.map(function (d2) { return d2.label.value; });
      for (i = 0; i < N; i++) if (sv.indexOf(sv[i]) !== i) return 'seq label twice';
      for (i = 1; i < N; i++) {
        if (r.topic === 'count' && sv[i] !== sv[i - 1] + 1) return 'count not consecutive';
        if (r.topic === 'letters') { var A = ALPHABET[r.lang]; if (A.indexOf(sv[i]) !== A.indexOf(sv[i - 1]) + 1) return 'letters not consecutive'; }
      }
      if (r.topic === 'count' && sv[N - 1] > Math.max(COUNT_TOP[r.age] || 10, N)) return 'count beyond ' + COUNT_TOP[r.age];
      if (r.topic === 'count' && r.age <= 4) for (i = 0; i < N; i++) if (sv[i] <= 5 && !out[i].label.pips) return 'no pips at age ' + r.age;
    }
    return null;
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
  function nearNums(ans, lo, hi, k, rng) {
    var c = rng.shuffle(range(lo, hi).filter(function (x) { return x !== ans && Math.abs(x - ans) <= 4; }));
    if (c.length < k) c = c.concat(rng.shuffle(range(lo, hi).filter(function (x) { return x !== ans && c.indexOf(x) < 0; })));
    return c.slice(0, k);
  }
  /**
   * makeTalk(topic, { age, lang, rng }) → { topic, promptKey 'talk.<topic>', params, show, choices [{id, thing, value}], answer }
   *   thing = PaintArt.drawIcon kinds: {kind:'blob', color} · {kind:'shape', shape, color} · {kind:'animal', animal} ·
   *           {kind:'number', n} · {kind:'letter', text} · {kind:'dots', n} · {kind:'size', size, animal, color}
   */
  function makeTalk(topic, o) {
    o = o || {};
    var age = ageOf(o.age), lang = langOf(o.lang), rng = o.rng || new OD.RNG(1);
    var show = null, params = {}, ch, a, nC = age <= 3 ? 2 : 3;
    switch (topic) {
      case 'colors': {
        var set = colourSet(rng, age, 3); a = set[0]; params = { color: a };
        ch = choicesFrom(rng, a, set, nC, function (c) { return { kind: 'blob', color: c }; }); break;
      }
      case 'shapes': {
        var col = rng.pick(COLORS); a = rng.pick(shapesFor(age)); params = { shape: a };
        ch = choicesFrom(rng, a, shapesFor(age), nC, function (s) { return { kind: 'shape', shape: s, color: col }; }); break;
      }
      case 'size': {
        var an = rng.pick(OD.OASIS_ANIMALS), c2 = rng.pick(COLORS); a = rng.pick(['big', 'small']); params = { size: a, animal: an };
        ch = choicesFrom(rng, a, ['big', 'small'], 2, function (s) { return { kind: 'size', size: s, animal: an, color: c2 }; }); break;
      }
      case 'animals': {
        a = rng.pick(OD.OASIS_ANIMALS); params = { animal: a };
        ch = choicesFrom(rng, a, OD.OASIS_ANIMALS, nC, function (x) { return { kind: 'animal', animal: x }; }); break;
      }
      case 'count': {
        var rr = { 3: [1, 4], 4: [1, 5], 5: [2, 8], 6: [3, 10], 7: [3, 10] }[age];
        a = rng.int(rr[0], rr[1]); params = { n: a, spot: 'balloon' }; show = { kind: 'dots', n: a, spot: 'balloon' };
        var near = range(Math.max(1, a - 3), a + 3).filter(function (x) { return x !== a; });
        ch = choicesFrom(rng, a, near, 3, function (x) { return { kind: 'number', n: x }; }); break;
      }
      case 'letters': case 'lower': {
        var P = letterPool(lang, topic); a = rng.pick(P);
        if (topic === 'lower') { params = { letter: a, small: a.toLowerCase() }; show = { kind: 'letter', text: a }; }
        else params = { letter: a };
        ch = choicesFrom(rng, a, P, 3, function (x) { return { kind: 'letter', text: topic === 'lower' ? x.toLowerCase() : x }; }); break;
      }
      case 'initial': {
        var an2 = rng.pick(OD.OASIS_ANIMALS); a = initialOf(an2, lang);
        show = { kind: 'animal', animal: an2 }; params = { animal: an2, letter: a, word: OD.ANIMAL_WORDS[lang][an2] };
        var lp = letterPool(lang, 'initial').filter(function (x) { return x !== a; });
        ch = choicesFrom(rng, a, lp, 3, function (x) { return { kind: 'letter', text: x }; }); break;
      }
      case 'add': {
        var hi = ADD_MAX[age] || 10, k;
        a = rng.int(age >= 7 ? 4 : 2, hi); k = rng.int(1, a - 1); params = { a: k, b: a - k };
        ch = choicesFrom(rng, a, nearNums(a, 1, hi + 2, 4, rng), 3, function (x) { return { kind: 'number', n: x }; }); break;
      }
      case 'sub': {
        a = rng.int(0, 9); var kk = rng.int(1, 10 - a); params = { a: a + kk, b: kk };
        ch = choicesFrom(rng, a, nearNums(a, 0, 10, 4, rng), 3, function (x) { return { kind: 'number', n: x }; }); break;
      }
      case 'oddeven': {
        var par = rng.pick(['odd', 'even']); params = { parity: par };
        var hiO = ODDEVEN_MAX[age] || 12;
        a = rng.pick(range(1, hiO).filter(function (x) { return parityOf(x) === par; }));
        var others = range(1, hiO).filter(function (x) { return parityOf(x) !== par; });
        ch = choicesFrom(rng, a, others, 3, function (x) { return { kind: 'number', n: x }; }); break;
      }
      default: throw new Error('OD.Content: unknown topic ' + topic);
    }
    return { topic: topic, promptKey: 'talk.' + topic, params: params, show: show, choices: ch.choices, answer: ch.answer, answerId: ch.answer };
  }

  /** 4 chapter topics for a session, easiest first. Without rng or `last`: OD.AGE_TOPICS (the first session). With both:
   *  chapter 1 = the pool topic left out last time (else the easiest one that did not open last time); chapters 2–4 =
   *  3 of the others (preferring topics left out of `last`), in pool (difficulty) order. */
  function topicsFor(age, rng, last) {
    age = ageOf(age);
    last = Array.isArray(last) ? last : [];
    if (!rng || !last.length) return OD.AGE_TOPICS[age].slice();
    var pool = OD.AGE_POOLS[age].slice(), ord = function (a, b) { return pool.indexOf(a) - pool.indexOf(b); };
    var unused = pool.filter(function (t) { return last.indexOf(t) < 0; });
    var first = unused.length ? unused[0] : pool[0];
    if (!unused.length) for (var i = 0; i < pool.length; i++) if (pool[i] !== last[0]) { first = pool[i]; break; }
    var rest = pool.filter(function (t) { return t !== first; });
    var fresh = rng.shuffle(rest.filter(function (t) { return last.indexOf(t) < 0; }));
    var old = rng.shuffle(rest.filter(function (t) { return last.indexOf(t) >= 0; }));
    return [first].concat(fresh.concat(old).slice(0, 3).sort(ord));
  }

  OD.Content = {
    makeRound: makeRound, makeTalk: makeTalk, validate: validate, roundKey: roundKey, topicsFor: topicsFor, ageOf: ageOf, langOf: langOf,
    clash: clash, safeSetsOf: safeSetsOf, shapesFor: shapesFor, parityOf: parityOf, letterPool: letterPool, initialOf: initialOf,
    templatesFor: templatesFor, outlineOf: outlineOf, outlineDots: outlineDots, simplify: simplify, simplifyLocal: simplifyLocal,
    fallbackOutline: fallbackOutline, simplePoly: simplePoly, segDist: segDist, answers: answers, nameOfLabel: nameOfLabel,
    dotsFor: dotsFor, maxDots: maxDots, minDotsOf: minDotsOf,
    /** No paint cans in this game (layout planning compatibility). */
    maxShells: function () { return 0; },
    TOPICS: ALL_TOPICS, SEQ_TOPICS: SEQ_TOPICS, COLORS: COLORS, COLORS5: COLORS5, SHAPES4: SHAPES4, LETTER_POOL: LETTER_POOL, ALPHABET: ALPHABET,
    CLASH: CLASH, COLOR_SAFE_BELOW: COLOR_SAFE_BELOW, MAX_N: MAX_N, MAX_STEPS: MAX_STEPS, ADD_MAX: ADD_MAX, SUB_MAX: SUB_MAX,
    ODDEVEN_MAX: ODDEVEN_MAX, COUNT_TOP: COUNT_TOP, PICK_N: PICK_N, GEO: GEO
  };
})(window.OD = window.OD || {});
