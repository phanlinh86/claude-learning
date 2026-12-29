#!/usr/bin/env node
// Coco's Oasis Dots — headless unit tests for rng / content / world / weather / bot (+ the real pictures.js, or the stub).
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
// (tests/unit/i18n_voice.test.js and tests/unit/pictures.test.js are the voice engineer's / artist's suites.)
'use strict';
const assert = require('assert');
const crypto = require('crypto');
const { load, usingStub } = require('./load');

const OD = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120;
const AGES = [3, 4, 5, 6, 7];
const LANGS = ['en', 'vi'];
const C = OD.Content;
const CFG = OD.CONFIG;
const TOPICS = C.TOPICS;
const J = v => JSON.parse(JSON.stringify(v));   // objects from the vm sandbox have other prototypes
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);

// independent copies of the DESIGN tables (§3, §5.1)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange']];
const HEX = { red: '#E84A4A', blue: '#3C8DE8', yellow: '#FFD23F', green: '#4CC26B', orange: '#FF9A2E', purple: '#8E44AD', pink: '#FF8FC0' };
const SKY = { spring: ['#CDEBF0', '#FFF2D8'], summer: ['#7CC6EE', '#E3F4FB'], autumn: ['#F2B27E', '#FFE6B8'], winter: ['#24305E', '#5A6894'] };   // DESIGN §00
const ALIVE = ['drive', 'hop', 'fly', 'float', 'glow'];
const PARTICLES = ['mote', 'sparkle', 'petal', 'leaf_a', 'leaf_b', 'star', 'butterfly', 'snowflake', 'wisp', 'feather', 'dot', 'splash', 'puff', 'confetti_a', 'confetti_b', 'dust'];
const SEQ = ['count', 'letters'];
const ICON_KINDS = ['blob', 'shape', 'animal', 'number', 'letter', 'dots', 'size'];
const VIEWPORTS = [
  { W: 1556, H: 720, ins: null, name: 'iPhone landscape' },
  { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: 'iPhone landscape notch' },
  { W: 720, H: 1556, ins: null, name: 'iPhone portrait' },
  { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone portrait notch' },
  { W: 960, H: 720, ins: null, name: 'iPad landscape 4:3' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad landscape insets' },
  { W: 720, H: 960, ins: null, name: 'iPad portrait' },
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad portrait insets' },
  { W: 1036, H: 720, ins: { top: 18, right: 0, bottom: 14, left: 0 }, name: 'iPad Air 1180×820' },
  { W: 720, H: 1000, ins: { top: 20, right: 0, bottom: 18, left: 0 }, name: 'iPad 820×1180 portrait' },
  { W: 1280, H: 720, ins: null, name: '16:9' },
  { W: 1600, H: 720, ins: null, name: '1600×720' },
  { W: 720, H: 1600, ins: { top: 44, right: 0, bottom: 34, left: 0 }, name: '720×1600 tall insets' },
  { W: 720, H: 1280, ins: { top: 37, right: 0, bottom: 0, left: 0 }, name: 'iPhone SE portrait' },
  { W: 1280, H: 720, ins: { top: 0, right: 37, bottom: 21, left: 37 }, name: 'iPhone SE landscape' }
];
const ROTATE = [VIEWPORTS[0], VIEWPORTS[4], VIEWPORTS[2], VIEWPORTS[8], VIEWPORTS[6], VIEWPORTS[9]];
const VP = VIEWPORTS[4];

// ---------- helpers ----------
function mkWorld(o) {
  o = o || {};
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [] }, o.config || {});
  const w = new OD.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
  const v = o.vp || VP;
  w.setViewport(v.W, v.H, v.ins);
  w.newSession(); w.drainEvents();
  return w;
}
/** Starts round `ri` of `topic` directly (skips the intro) and runs to the draw phase (first ask). */
function roundOf(w, topic, ri, surprise) {
  w.levels = [topic, topic, topic, topic];
  w.startLevel(0); w.round = ri || 0;
  w._surpriseRound = ri || 0; w.cfg.surpriseTypes = surprise ? [surprise] : [];
  w._beginRound();
  until(w, () => w.interactive);
  return w;
}
function run(w, s, each) { const n = Math.round(s / H); for (let i = 0; i < n; i++) { if (each) each(i); w.update(H); } }
function until(w, fn, max) { let n = 0; while (!fn() && n++ < (max || 36000)) w.update(H); assert.ok(fn(), 'condition not reached (now ' + w.state + '/' + w.phase + ')'); }
function evs(w) { return w.drainEvents(); }
function types(e) { return e.map(x => x.type); }
function tapAt(w, x, y) { const d = w.pointerDown(x, y); const u = w.pointerUp(x, y); return u || (d === 'press' ? null : d); }
function tapDot(w, id) { const p = w.dotScreen(id); return tapAt(w, p.x, p.y); }
/** A finger drawing: press at (x0, y0), moves in ≤ 12 px steps through `pts`, lifts at the last one (one sub-step per move). */
function drawPath(w, pts, opt) {
  opt = opt || {};
  const out = [];
  let x = pts[0].x, y = pts[0].y;
  out.push(w.pointerDown(x, y));
  for (let i = 1; i < pts.length; i++) {
    const T = pts[i], D = Math.hypot(T.x - x, T.y - y), n = Math.max(1, Math.ceil(D / 12));
    const x0 = x, y0 = y;
    for (let k = 1; k <= n; k++) { x = x0 + (T.x - x0) * k / n; y = y0 + (T.y - y0) * k / n; w.pointerMove(x, y); if (opt.step) w.update(H); }
  }
  if (opt.noUp) return out;
  out.push(w.pointerUp(x, y));
  return out;
}
/** Connects the current step right (tap) and waits until the next step is asked / the round leaves the draw phase. */
function solveStep(w) {
  const a = w.answer();
  assert.ok(a, 'no answer while interactive');
  assert.strictEqual(tapAt(w, a.x, a.y), 'connect');
  until(w, () => w.interactive || w.phase !== 'draw' || w.state !== 'round');
}
function solveRound(w) { while (w.state === 'round' && w.phase === 'draw') { if (w.interactive) solveStep(w); else w.update(H); } until(w, () => w.state !== 'round'); }
function finite(w) {
  const P = w.pic, K = w.chalk;
  return [P.x, P.y, P.rot, P.sx, P.sy, P.wig, P.alpha, K.x, K.y, K.angle, K.press, w.stars, w.wipe, w.reveal, w.lineAlpha].every(Number.isFinite) &&
    w.dots.every(d => [d.pop, d.jig, d.glow, d.alpha].every(Number.isFinite)) && w.lines.every(l => Number.isFinite(l.t));
}
function hash(evs) {
  const h = crypto.createHash('sha1');
  for (const e of evs) h.update(JSON.stringify(e, (k, v) => (typeof v === 'number' ? Math.round(v * 1000) / 1000 : v)));
  return h.digest('hex').slice(0, 12);
}
function overlap(a, b, pad) { pad = pad || 0; return a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad; }
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
function segD(p, a, b) { const dx = b[0] - a[0], dy = b[1] - a[1], L = dx * dx + dy * dy, u = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / L)); return Math.hypot(p[0] - a[0] - u * dx, p[1] - a[1] - u * dy); }
function crosses(a, b, c, d) {
  const cr = (o, p, q) => (p[0] - o[0]) * (q[1] - o[1]) - (p[1] - o[1]) * (q[0] - o[0]);
  const d1 = cr(c, d, a), d2 = cr(c, d, b), d3 = cr(a, b, c), d4 = cr(a, b, d);
  return ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0));
}
const parity = n => (n % 2 ? 'odd' : 'even');
const WORDS = { en: { camel: 'camel', fennec: 'fennec fox', lizard: 'lizard', tortoise: 'tortoise', meerkat: 'meerkat', frog: 'frog', duck: 'duck', bird: 'bird' },
  vi: { camel: 'lạc đà', fennec: 'cáo sa mạc', lizard: 'thằn lằn', tortoise: 'rùa', meerkat: 'cầy meerkat', frog: 'ếch', duck: 'vịt', bird: 'chim' } };
const INITIALS = { en: { camel: 'C', fennec: 'F', lizard: 'L', tortoise: 'T', meerkat: 'M', frog: 'F', duck: 'D', bird: 'B' },
  vi: { camel: 'L', fennec: 'C', lizard: 'T', tortoise: 'R', meerkat: 'C', frog: 'Ê', duck: 'V', bird: 'C' } };   // DESIGN §00 / i18n WORD_LIST
const initial = (a, lang) => INITIALS[lang][a];
/** Independent re-implementation of "does this label answer the step?" (DESIGN §5.1). */
function rightFor(topic, q, l, lang) {
  switch (topic) {
    case 'colors': return l.kind === 'color' && l.value === q.color;
    case 'shapes': return l.kind === 'shape' && !l.size && l.value === q.shape && (q.color || null) === (l.color || null);
    case 'size': return l.kind === 'shape' && l.value === q.shape && l.size === q.size;
    case 'animals': return l.kind === 'animal' && l.value === q.animal;
    case 'lower': return l.kind === 'letter' && l.value === q.letter.toLowerCase();
    case 'initial': return l.kind === 'letter' && l.value === initial(q.animal, lang);
    case 'add': return l.kind === 'number' && l.value === q.a + q.b;
    case 'sub': return l.kind === 'number' && l.value === q.a - q.b;
    case 'oddeven': return l.kind === 'number' && parity(l.value) === q.parity;
  }
  return false;
}
const NBAND = {   // outline dots per later round: [lo, hi] (DESIGN §5.1; pick mode uses the low end of the band)
  pick: { 3: [3, 4], 4: [4, 5], 5: [5, 6], 6: [5, 6], 7: [5, 6] },
  count: { 3: [3, 4], 4: [5, 5], 5: [6, 10], 6: [6, 10], 7: [5, 7] },
  letters: { 3: [5, 7], 4: [5, 7], 5: [5, 7], 6: [6, 8], 7: [5, 7] }
};

// ======================================================================= rng
test('rng: deterministic, ranges, sample, fork', () => {
  const a = new OD.RNG(42), b = new OD.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new OD.RNG(7);
  for (let i = 0; i < 2000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); const f = r.float(1, 2); assert.ok(f >= 1 && f < 2); }
  const s = r.sample([1, 2, 3, 4, 5], 3); assert.strictEqual(new Set(s).size, 3);
  const f1 = new OD.RNG(9), f2 = new OD.RNG(9); f1.fork('x'); assert.strictEqual(f1.next(), f2.next());
});

// ======================================================================= content
test('content: every topic × age × lang × 4 rounds × 12 seeds is valid (independent re-checks: geometry, one right answer, colour rule, labels)', () => {
  let n = 0, relaxed = 0, steps = 0;
  for (const topic of TOPICS) for (const age of AGES) for (const lang of LANGS) for (let seed = 1; seed <= 12; seed++) for (let ri = 0; ri < 4; ri++) {
    const r = C.makeRound(topic, { age, lang, rng: new OD.RNG(seed * 97 + ri + age * 13), roundIndex: ri, surprise: ri ? 'ladybug' : 'pigeon' });
    const tag = `${topic} age ${age} ${lang} s${seed} r${ri}`;
    n++;
    assert.strictEqual(C.validate(r), null, tag);
    assert.strictEqual(r.pic.kind, 'parts', tag);
    assert.strictEqual(r.surprise, ri ? 'ladybug' : null, tag + ' surprise never in the warm-up');
    const mode = SEQ.includes(topic) ? 'seq' : 'pick';
    assert.strictEqual(r.mode, mode, tag);
    const N = r.N, D = r.dots, pts = D.slice(0, N).map(d => [d.x, d.y]);
    if (ri === 0) assert.strictEqual(N, 3, tag + ' warm-up = 3 dots');
    else {
      const band = mode === 'pick' ? (ri <= 2 ? [NBAND.pick[age][0], NBAND.pick[age][0]] : NBAND.pick[age]) : topic === 'count' ? NBAND.count[age] : NBAND.letters[age];
      assert.ok(N >= Math.min(band[0], C.maxDots(r.templateId)) && N <= band[1], tag + ' N ' + N);
    }
    assert.ok(typeof r.name === 'string' && r.name.length > 1, tag + ' name');
    assert.strictEqual(r.steps.length, N - 1, tag);
    // outline geometry
    for (let i = 0; i < N; i++) {
      assert.ok(pts[i][0] >= 40 && pts[i][0] <= 560 && pts[i][1] >= 40 && pts[i][1] <= 360, tag + ' outline box');
      for (let j = i + 1; j < N; j++) assert.ok(Math.hypot(pts[i][0] - pts[j][0], pts[i][1] - pts[j][1]) >= 96 - 1e-6, tag + ' dots ≥ 96 px');
      if (i) assert.ok(pts[i][0] + pts[i][1] >= pts[0][0] + pts[0][1], tag + ' dot 0 top-most-left');
    }
    for (let i = 0; i < N; i++) for (let j = i + 2; j < N; j++) { if (i === 0 && j === N - 1) continue; assert.ok(!crosses(pts[i], pts[(i + 1) % N], pts[j], pts[(j + 1) % N]), tag + ' simple polygon'); }
    // labels + steps
    if (mode === 'seq') {
      const v = D.slice(0, N).map(d => d.label.value);
      for (let i = 1; i < N; i++) {
        if (topic === 'count') assert.strictEqual(v[i], v[i - 1] + 1, tag + ' consecutive');
        else { const A = C.ALPHABET[lang]; assert.strictEqual(A.indexOf(v[i]), A.indexOf(v[i - 1]) + 1, tag + ' alphabet run'); }
        assert.deepStrictEqual(r.steps[i - 1].decoys, [], tag);
        assert.strictEqual(r.steps[i - 1].params.value, v[i], tag);
      }
      if (topic === 'letters') assert.ok(!v.includes('I'), tag + ' never capital I');
      if (topic === 'count' && age <= 4) assert.ok(D.slice(0, N).every(d => d.label.pips), tag + ' pips');
      if (topic === 'count' && age <= 5) assert.strictEqual(v[0], 1, tag + ' starts at 1');
      if (topic === 'count') assert.ok(v[N - 1] <= { 3: 5, 4: 5, 5: 10, 6: 12, 7: 20 }[age], tag + ' count range');
      if (topic === 'letters' && age <= 5) assert.strictEqual(v[0], 'A', tag + ' starts at A');
      assert.strictEqual(D.length, N, tag + ' no decoys in seq mode');
    } else {
      assert.strictEqual(D[0].label.kind, 'plain', tag);
      const wantD = topic === 'size' ? [1, 1] : age <= 3 ? [1, 1] : age === 4 ? [2, 2] : [2, 3];
      let prevVal = null;
      r.steps.forEach((s, k) => {
        steps++; if (s.relaxed) relaxed++;
        assert.strictEqual(s.target, k + 1, tag);
        assert.ok(s.decoys.length >= wantD[0] && s.decoys.length <= wantD[1], tag + ' decoys ' + s.decoys.length);
        const ch = [D[s.target]].concat(s.decoys.map(id => D[id]));
        const right = ch.filter(d => rightFor(topic, s.params, d.label, lang));
        assert.strictEqual(right.length, 1, tag + ' exactly one right dot in step ' + k);
        assert.strictEqual(right[0].id, s.target, tag + ' the target is the right one');
        const keys = ch.map(d => JSON.stringify(d.label)); assert.strictEqual(new Set(keys).size, keys.length, tag + ' same value twice');
        if (topic === 'colors' && age < 5) { const cs = ch.map(d => d.label.value); assert.ok(!cs.includes('pink') && !CLASH.some(([a, b]) => cs.includes(a) && cs.includes(b)), tag + ' colour clash ' + cs); }
        if (topic === 'shapes' && age >= 5) assert.ok(s.params.color && D[s.target].label.color === s.params.color, tag + ' coloured shapes at 5');
        if (topic === 'lower') ch.forEach(d => assert.ok(!/[il]/.test(d.label.value), tag + ' i / l'));
        ch.forEach(d => { if (d.label.kind === 'letter') assert.ok(d.label.value !== 'I' && d.label.value !== 'l', tag + ' shows I / l'); });
        const val = JSON.stringify(D[s.target].label);
        if (topic !== 'size' && topic !== 'initial') assert.notStrictEqual(val, prevVal, tag + ' asked twice in a row');
        prevVal = val;
        // decoy geometry
        s.decoys.forEach((id, j) => {
          const d = D[id], p = [d.x, d.y];
          assert.ok(d.x >= 48 && d.x <= 552 && d.y >= 48 && d.y <= 352, tag + ' decoy box');
          pts.forEach(q => assert.ok(Math.hypot(p[0] - q[0], p[1] - q[1]) >= 100 - 1e-6, tag + ' decoy ≥ 100 px from outline dots'));
          s.decoys.slice(0, j).forEach(o => assert.ok(Math.hypot(d.x - D[o].x, d.y - D[o].y) >= 100 - 1e-6, tag + ' decoys ≥ 100 px apart'));
          if (s.relaxed !== 'segment') for (let i = 0; i < N; i++) assert.ok(segD(p, pts[i], pts[(i + 1) % N]) >= 40 - 1e-6, tag + ' decoy ≥ 40 px from the lines');
          assert.strictEqual(d.step, k, tag);
        });
      });
    }
  }
  assert.ok(n >= 2600);
  assert.ok(relaxed / Math.max(1, steps) < 0.12, 'relaxed decoy placements ' + relaxed + ' / ' + steps);
});

test('content: short rounds take the low end; deterministic by seed; consecutive rounds differ; no template twice in a chapter', () => {
  for (const topic of TOPICS) for (const age of AGES) for (let s = 1; s <= 6; s++) {
    const a = C.makeRound(topic, { age, rng: new OD.RNG(s), roundIndex: 2, short: true });
    const band = SEQ.includes(topic) ? (topic === 'count' ? NBAND.count[age] : NBAND.letters[age]) : NBAND.pick[age];
    assert.strictEqual(a.N, Math.min(band[0], C.maxDots(a.templateId)), `${topic} ${age} short N`);
    const b = C.makeRound(topic, { age, rng: new OD.RNG(s), roundIndex: 2, short: true });
    assert.strictEqual(a.key, b.key); assert.strictEqual(a.seed, b.seed);
  }
  for (const topic of TOPICS) for (const age of [3, 5, 7]) for (let s = 1; s <= 8; s++) {
    const rng = new OD.RNG(s * 5 + age), prev = [];
    let last = null;
    for (let ri = 0; ri < 4; ri++) {
      const r = C.makeRound(topic, { age, rng, roundIndex: ri, prevPics: prev.slice() });
      assert.ok(!prev.includes(r.templateId), `${topic} ${age}: template ${r.templateId} twice in a chapter`);
      prev.push(r.templateId);
      if (last) assert.notStrictEqual(r.key, last);
      last = r.key;
    }
  }
});

test('content: outlines — simplify keeps n vertices in order (Visvalingam, ties → lowest index); fallback hull is clockwise, ≥ 96 px', () => {
  const sq = [[0, 0], [100, 0], [200, 0], [200, 100], [200, 200], [100, 200], [0, 200], [0, 100]];
  const s4 = C.simplifyLocal(sq, 4);
  assert.deepStrictEqual(s4, [[0, 0], [200, 0], [200, 200], [0, 200]], 'collinear midpoints go first');
  const tri = C.simplifyLocal([[0, 0], [300, 0], [310, 5], [300, 200], [0, 200]], 3);
  assert.strictEqual(tri.length, 3);
  for (const id of OD.Pictures.list('parts')) {
    const o = C.outlineOf(id);
    assert.ok(o.length >= 3 && o.length <= 14, id + ' outline length');
    let a = 0; for (let i = 0; i < o.length; i++) { const q = o[(i + 1) % o.length]; a += o[i][0] * q[1] - q[0] * o[i][1]; }
    assert.ok(a > 0, id + ' clockwise on screen');
    const mx = C.maxDots(id), T = OD.Pictures.TEMPLATES[id] || {};
    assert.ok(mx >= Math.min(o.length, T.minDots || 3) && mx <= Math.min(12, o.length), id + ' maxDots ' + mx);
    for (let n = 3; n <= mx; n++) {   // content caps a template at the largest n whose dots stay ≥ 96 px apart
      const d = C.outlineDots(id, null, n);
      assert.strictEqual(d.length, n);
      assert.ok(C.simplePoly(d), id + ' simple at n = ' + n);
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) assert.ok(Math.hypot(d[i][0] - d[j][0], d[i][1] - d[j][1]) >= 96 - 1e-6, id + ' 96 px at ' + n);
    }
  }
  assert.ok(OD.Pictures.list('parts').length >= 10, '≥ 10 parts templates');
});

test('content: Talk time for every topic × age × lang (answer in the choices, icon things, one right answer)', () => {
  for (const topic of TOPICS) for (const age of AGES) for (const lang of LANGS) for (let s = 1; s <= 10; s++) {
    const t = C.makeTalk(topic, { age, lang, rng: new OD.RNG(s) });
    assert.strictEqual(t.promptKey, 'talk.' + topic);
    assert.ok(t.choices.length >= 2 && t.choices.length <= 3);
    assert.strictEqual(t.choices.filter(c => c.id === t.answer).length, 1);
    t.choices.forEach(c => assert.ok(ICON_KINDS.includes(c.thing.kind)));
    assert.strictEqual(new Set(t.choices.map(c => JSON.stringify(c.thing))).size, t.choices.length);
  }
});

test('content: oasis animals — the 8 desert animals in animals / initial rounds and Talk; VI initials keep letter marks (ếch → Ê)', () => {
  const A8 = ['camel', 'fennec', 'lizard', 'tortoise', 'meerkat', 'frog', 'duck', 'bird'];
  assert.deepStrictEqual(Array.from(OD.OASIS_ANIMALS), A8);
  const seen = new Set();
  for (let seed = 1; seed <= 30; seed++) for (const age of [3, 4, 5]) {
    const r = OD.Content.makeRound('animals', { age, lang: 'en', rng: new OD.RNG(seed), roundIndex: 1 + (seed % 3) });
    r.dots.forEach(d => { if (d.label.kind === 'animal') { assert.ok(A8.includes(d.label.value), d.label.value); seen.add(d.label.value); } });
    const t = OD.Content.makeTalk('animals', { age, lang: 'vi', rng: new OD.RNG(seed) });
    t.choices.forEach(c => assert.ok(A8.includes(c.thing.animal)));
  }
  assert.strictEqual(seen.size, 8, 'all 8 appear: ' + [...seen].join(','));
  assert.strictEqual(OD.Content.initialOf('frog', 'vi'), 'Ê'); assert.strictEqual(OD.Content.initialOf('tortoise', 'vi'), 'R');
  assert.strictEqual(OD.Content.initialOf('fennec', 'en'), 'F');
});
test('content: topics — AGE_TOPICS first, then the left-out topic opens; 4 distinct pool topics in order', () => {
  for (const age of AGES) {
    assert.deepStrictEqual(C.topicsFor(age), AGE_TOPICS[age]);
    const r = new OD.RNG(age), first = C.topicsFor(age), next = C.topicsFor(age, r, first);
    assert.strictEqual(new Set(next).size, 4);
    assert.ok(!first.includes(next[0]), 'the left-out topic opens');
    const pool = OD.AGE_POOLS[age]; for (let i = 2; i < 4; i++) assert.ok(pool.indexOf(next[i]) > pool.indexOf(next[i - 1]));
  }
});

// ======================================================================= layout
test('layout: every viewport: 3:2 board, nothing under HUD / bubble, legs room, Coco clear of the board, rail + pigeon lane on screen', () => {
  for (const v of VIEWPORTS) {
    const L = OD.World.computeLayout(v.W, v.H, v.ins, {}, { n: 0, pot: false }), ins = L.ins, tag = v.name, B = L.canvas, F = L.frame;
    assert.ok(Math.abs(B.w / B.h - 1.5) < 1e-6 && Math.abs(B.w - 600 * B.s) < 1e-6, tag + ' 3:2');
    const outer = { x: B.x - F, y: B.y - F, w: B.w + 2 * F, h: B.h + 2 * F };
    assert.ok(outer.x >= ins.left + 4 && outer.x + outer.w <= v.W - ins.right - 4, tag + ' board x inside');
    assert.ok(outer.y >= ins.top && outer.y + outer.h <= L.groundY - (v.W > v.H ? CFG.legMinLand - 1e-6 : 0), tag + ' board above the legs');
    assert.ok(!overlap(outer, L.bubble) && !overlap(outer, L.hud), tag + ' board under the bubble / HUD');
    assert.ok(B.s >= 0.85, tag + ' board scale ' + B.s.toFixed(2));
    const N = L.coco, nb = { x: N.x - N.w / 2, y: N.y - N.h, w: N.w, h: N.h };
    assert.ok(!overlap(nb, outer), tag + ' Coco over the board');
    assert.ok(nb.x >= ins.left && nb.y + nb.h <= v.H - ins.bottom, tag + ' Coco on screen');
    assert.ok(N.h >= 170, tag + ' Coco height');
    assert.deepStrictEqual(L.palette.slots, []); assert.strictEqual(L.pot, null);
    assert.ok(L.rail.y > outer.y && L.rail.y < B.y && L.rail.x0 > outer.x && L.rail.x1 < outer.x + outer.w, tag + ' rail on the top frame');
    assert.ok(L.rail.y - CFG.bugSize * 0.42 > L.bubble.y + L.bubble.h - 2, tag + ' the ladybug clears the bubble');
    assert.ok(L.fishY > L.bubble.y + L.bubble.h + 20 && L.fishY < B.y + B.h / 2, tag + ' pigeon lane');
    assert.ok(Number.isFinite(L.brush.x) && Number.isFinite(L.brush.y));
    // a dot anywhere in the outline box is on screen with its whole hit circle inside the board frame
    const s = B.s; assert.ok(CFG.dotHitR * s >= 40, tag + ' hit radius ≥ 40 px');
  }
});

// ======================================================================= world
test('world: phases enter → draw → close → reveal → alive → clear; events in order; ask first after the dot pops', () => {
  const w = mkWorld({ age: 4 });
  w.levels = ['count', 'count', 'count', 'count']; w.startLevel(0);
  const all = [];
  until(w, () => { all.push(...evs(w)); return w.interactive; });
  const t = types(all);
  assert.deepStrictEqual(t.slice(0, 2), ['level', 'round']);
  assert.ok(!t.includes('wipe'), 'nothing to wipe on a fresh board');
  assert.strictEqual(t.filter(x => x === 'dotPop').length, w.cur.N);
  assert.strictEqual(t[t.length - 1], 'ask'); assert.strictEqual(all[all.length - 1].first, true);
  assert.strictEqual(w.dots[0].state, 'pen'); assert.strictEqual(w.pen, 0);
  assert.ok(w.dots.slice(1).every(d => d.state === 'active'), 'seq: every unconnected dot is active');
  const phases = [], E = [];
  let k = 0;
  while (w.state === 'round') {
    if (w.interactive) { const a = w.answer(); tapAt(w, a.x, a.y); }
    w.update(H); if (phases[phases.length - 1] !== w.phase) phases.push(w.phase); E.push(...evs(w));
    assert.ok(k++ < 20000);
  }
  assert.deepStrictEqual(phases.filter(p => p), ['draw', 'close', 'reveal', 'alive', 'clear']);
  const et = types(E);
  ['connect', 'stepDone', 'lineDone', 'dust', 'close', 'reveal', 'alive', 'roundDone'].forEach(x => assert.ok(et.includes(x), x));
  assert.ok(et.indexOf('close') < et.indexOf('reveal') && et.indexOf('reveal') < et.indexOf('alive') && et.indexOf('alive') < et.indexOf('roundDone'));
  assert.strictEqual(E.find(e => e.type === 'reveal').name, w.gallery[0].name);
  assert.strictEqual(et.filter(x => x === 'lineDone').length, 3, 'warm-up: 2 lines + the closing line');
  assert.ok(E.filter(e => e.type === 'connect').every((e, i) => e.n === i + 1 && e.total === 3));
  // next round: the sponge wipes the old outline, then the dots pop
  until(w, () => w.state === 'round');
  assert.ok(w.ghost.length >= 3 && w.wipe === 0, 'ghost of the previous outline');
  const E2 = []; until(w, () => { E2.push(...evs(w)); return w.interactive; });
  const t2 = types(E2); assert.ok(t2.includes('wipe') && t2.indexOf('wipe') < t2.indexOf('dotPop'), 'wipe, then the dots pop'); assert.strictEqual(w.ghost.length, 0); assert.strictEqual(w.wipe, 1);
});

test('world: tap connect / wrong (seq out of order) / already (done, pen) / sidewalk; line grows over lineTime; stars 3 / 2 / 1', () => {
  const w = roundOf(mkWorld({ age: 5, seed: 3 }), 'count', 2);
  evs(w);
  const N = w.cur.N; assert.ok(N >= 6);
  // wrong: tap 4 while 2 is wanted
  assert.strictEqual(tapDot(w, 3), 'wrong');
  let e = evs(w).find(x => x.type === 'wrong');
  assert.deepStrictEqual([e.got.nameKind, e.got.nameValue, e.want.nameValue], ['number', 4, 2]);
  assert.strictEqual(w.misses, 1); run(w, 0.05); assert.ok(Math.abs(w.dots[3].jig) > 0.05, 'the wrong dot jigs');
  // pen tap → already (not a mistake)
  assert.strictEqual(tapDot(w, 0), 'already'); assert.strictEqual(w.misses, 1);
  // connect 2
  assert.strictEqual(tapDot(w, 1), 'connect');
  const E = evs(w), c = E.find(x => x.type === 'connect');
  assert.ok(c && c.dot === 1 && c.n === 1 && c.total === N && !c.byDrag && !c.last);
  assert.deepStrictEqual(types(E).slice(-3), ['connect', 'stepDone', 'ask'], 'seq: the next ask comes at once');
  assert.strictEqual(w.pen, 1); assert.strictEqual(w.dots[0].state, 'done'); assert.strictEqual(w.dots[1].state, 'pen');
  const L0 = w.lines[0]; assert.ok(L0.t === 0 && !L0.done);
  assert.ok(!w.interactive, 'not interactive while the line grows');
  run(w, CFG.lineTime / 2); assert.ok(L0.t > 0.5 && L0.t < 1, 'ease-out growth ' + L0.t);
  run(w, CFG.lineTime / 2 + 2 * H); assert.ok(L0.done && L0.t === 1); assert.ok(types(evs(w)).includes('lineDone'));
  // a tap while a line still grows snaps it and still connects
  assert.strictEqual(tapDot(w, 2), 'connect'); assert.strictEqual(tapDot(w, 3), 'connect'); assert.ok(w.lines[w.lines.length - 2].done);
  assert.strictEqual(tapDot(w, 1), 'already');
  // empty sidewalk: no mistake, counts as no progress
  const np = w._noProg; tapAt(w, w.layout.W - 20, w.layout.groundY - 5); assert.strictEqual(w._noProg, np + 1); assert.strictEqual(w.misses, 1);
  solveRound(w);
  assert.strictEqual(w.roundStars, 2, 'one miss → 2 stars');
  for (const [m, s] of [[0, 3], [1, 2], [2, 1], [5, 1]]) assert.strictEqual(w._starsFor(m), s);
});

test('world: pick mode — specks are notYet, decoys pop in at the ask and puff away on the right dot, wrong decoy, ask gap', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 5 }), 'colors', 2);
  const E0 = evs(w), N = w.cur.N, s0 = w.stepInfo;
  assert.ok(w.dots.slice(2, N).every(d => d.state === 'future'), 'future outline dots are specks');
  assert.strictEqual(w.dots[1].state, 'active');
  assert.deepStrictEqual(s0.decoys.map(id => w.dots[id].state), s0.decoys.map(() => 'decoy'));
  assert.ok(w.dots.filter(d => d.role === 'decoy' && d.step > 0).every(d => d.state === 'gone' && d.pop === 0), 'later decoys hidden');
  assert.strictEqual(E0.filter(e => e.type === 'dotPop' && e.role === 'decoy').length, s0.decoys.length, 'decoys pop in at the first ask');
  run(w, 0.3); assert.ok(w.dots[s0.decoys[0]].pop > 0.95, 'decoys popped');
  let mx = 0; const d0 = w.dots[s0.decoys[0]];
  // notYet on a speck
  assert.strictEqual(tapDot(w, 2), 'notYet'); assert.strictEqual(w.misses, 0);
  const ny = evs(w).find(e => e.type === 'notYet'); assert.ok(ny && ny.want.nameValue === s0.nameValue);
  // wrong decoy
  assert.strictEqual(tapDot(w, s0.decoys[0]), 'wrong'); assert.strictEqual(w.misses, 1);
  const wr = evs(w).find(e => e.type === 'wrong'); assert.strictEqual(wr.got.nameKind, 'color'); assert.strictEqual(wr.got.nameValue, d0.label.value);
  // right
  assert.strictEqual(tapDot(w, 1), 'connect');
  const E1 = evs(w);
  assert.strictEqual(E1.filter(e => e.type === 'dust' && e.kind === 'decoy').length, s0.decoys.length);
  assert.ok(s0.decoys.every(id => w.dots[id].state === 'gone'));
  run(w, 0.15, () => { mx = Math.max(mx, d0.pop); }); assert.ok(d0.pop < 0.5, 'decoy pops out');
  assert.ok(!w.interactive, 'ask gap');
  assert.strictEqual(tapDot(w, 2), null, 'a tap in the ask gap does nothing');
  const E2 = []; until(w, () => { E2.push(...evs(w)); return w.interactive; });
  const ask = E2.find(e => e.type === 'ask'); assert.ok(ask && ask.step === 1 && !ask.first);
  assert.ok(w.time > 0, ''); assert.strictEqual(w.dots[2].state, 'active');
  assert.strictEqual(E2.filter(e => e.type === 'dotPop').length, w.stepInfo.decoys.length);
  run(w, 0.05); assert.ok(w.dots[2].pop > 1.02, 'the speck grows with a kick');
  solveRound(w); assert.strictEqual(w.roundStars, 2);
});

test('world: drag — from the pen dot to the target connects (line starts at 0.7), chained seq drag, wrong ends it, release elsewhere cancels', () => {
  // seq chain: one stroke 1 → 2 → 3 → 4
  const w = roundOf(mkWorld({ age: 5, seed: 8 }), 'count', 2); evs(w);
  const P = [0, 1, 2, 3].map(i => w.dotScreen(i));
  const r = drawPath(w, P);
  const E = evs(w), cs = E.filter(e => e.type === 'connect');
  assert.strictEqual(E[0].type, 'dragStart');
  assert.deepStrictEqual(cs.map(e => [e.dot, e.byDrag]), [[1, true], [2, true], [3, true]]);
  assert.strictEqual(r[1], 'drag', 'lifted on the new pen dot: silent');
  assert.ok(!types(E).includes('dragCancel'));
  assert.strictEqual(w.pen, 3); assert.strictEqual(w.lines.length, 3);
  assert.ok(w.lines.every(l => l.kind === 'drag' && l.t >= CFG.dragLineT0 - 1e-9));
  assert.strictEqual(w.drag, null);
  // drag state + the live line follow the finger
  until(w, () => w.interactive);
  const pen = w.penScreen(), far = { x: pen.x + 90, y: pen.y + 70 };
  assert.ok(!w._dotAt(far.x, far.y, true), 'far from every live dot');
  w.pointerDown(pen.x, pen.y); w.pointerMove(pen.x + 10, pen.y); assert.strictEqual(w.drag, null, '< 18 px: not yet a drag');
  w.pointerMove(far.x, far.y); assert.ok(w.drag && w.drag.from === 3 && w.drag.x === far.x, 'drag');
  run(w, 0.2); assert.strictEqual(w.chalk.state, 'drag'); assert.ok(dist(w.chalk, far) < 6, 'the chalk follows the finger');
  // release on nothing: dragCancel (no mistake, counts as no progress), the live line retracts
  const np = w._noProg; assert.strictEqual(w.pointerUp(far.x, far.y), 'dragCancel');
  assert.ok(types(evs(w)).includes('dragCancel')); assert.strictEqual(w.misses, 0); assert.strictEqual(w._noProg, np + 1);
  assert.ok(w.retract && w.retract.t === 1); run(w, 0.25); assert.strictEqual(w.retract, null);
  // wrong: drawing into 7 while 5 is wanted ends the drag
  const pn = w.penScreen(), Rh = (CFG.dotHitR + 4) * w.layout.canvas.s;
  const CB = w.layout.canvas, mid = { x: CB.x + CB.w / 2, y: CB.y + CB.h / 2 };
  const clear = (a, b, id) => w.dots.every(o => o.id === id || o.state !== 'active' || segD([w.dotScreen(o.id).x, w.dotScreen(o.id).y], [a.x, a.y], [b.x, b.y]) > Rh);
  let way = null;
  const wrongId = w.dots.filter(d => d.state === 'active' && d.id !== w.stepInfo.target).map(d => d.id).find(id => {
    const q = w.dotScreen(id);
    if (clear(pn, q, id)) { way = [pn, q]; return true; }
    if (clear(pn, mid, id) && clear(mid, q, id)) { way = [pn, mid, q]; return true; }
    return false;
  });
  assert.ok(wrongId !== undefined, 'a clear path to a wrong dot');
  drawPath(w, way, { noUp: true });
  const ew = evs(w); assert.ok(types(ew).includes('wrong') && ew.find(e => e.type === 'wrong').byDrag);
  assert.strictEqual(w.drag, null); assert.ok(w.retract); assert.strictEqual(w.misses, 1);
  w.pointerMove(w.dotScreen(4).x, w.dotScreen(4).y); assert.ok(!types(evs(w)).includes('connect'), 'a dead press connects nothing');
  assert.strictEqual(w.pointerUp(w.dotScreen(4).x, w.dotScreen(4).y), null);
  // a sweep that starts off the pen and ends on the right dot counts as a tap there
  const tgt = w.dotScreen(w.stepInfo.target);
  drawPath(w, [{ x: tgt.x - 70, y: tgt.y + 70 }, tgt]);
  assert.ok(types(evs(w)).includes('connect'), 'generous sweep');
  // pick mode: the drag survives the ask gap and goes on from the new pen dot
  const w2 = roundOf(mkWorld({ age: 4, seed: 4 }), 'animals', 2); evs(w2);
  const a1 = w2.dotScreen(1), pen0 = w2.penScreen();
  drawPath(w2, [pen0, a1], { noUp: true });
  assert.ok(types(evs(w2)).includes('connect') && w2.drag && w2.drag.from === 1, 'drag goes on');
  run(w2, 0.1); w2.pointerMove(a1.x + 30, a1.y + 25); assert.ok(w2.drag, 'still drawing in the ask gap');
  until(w2, () => w2.interactive);
  const a2 = w2.dotScreen(2);
  drawPath(w2, [{ x: a1.x + 30, y: a1.y + 25 }, a2], { noUp: true }); w2.pointerDown(0, 0);   // a second press is ignored while one is down
  assert.ok(types(evs(w2)).includes('connect'), 'the second ask connected by the same stroke');
  w2.pointerUp(a2.x, a2.y); assert.strictEqual(w2.drag, null);
  // the drag never passes over a decoy here: a decoy entered = wrong
  until(w2, () => w2.interactive);
  // (a decoy whose straight stroke from the pen never comes near the target — the picture geometry decides which)
  const tg = w2.dotScreen(w2.stepInfo.target), pS = w2.penScreen();
  const segPt = (p, a, b) => segD([p.x, p.y], [a.x, a.y], [b.x, b.y]);
  const dc = w2.stepInfo.decoys.find(id => segPt(tg, pS, w2.dotScreen(id)) > (CFG.dotHitR + 10) * w2.layout.canvas.s);
  if (dc != null) { evs(w2); drawPath(w2, [pS, w2.dotScreen(dc)]); assert.ok(types(evs(w2)).includes('wrong')); }
});

test('world: forgiving input — a long still press on the target connects, a sweep that starts on the asked dot connects, off-pen strokes count toward the hint', () => {
  // a 1.5 s still press on the target (longer than tapTime) is a tap
  const w = roundOf(mkWorld({ age: 4, seed: 3 }), 'colors', 1); evs(w);
  const t = w.dotScreen(w.stepInfo.target);
  assert.strictEqual(w.pointerDown(t.x, t.y), 'press'); run(w, 1.5); assert.strictEqual(w.pointerUp(t.x + 3, t.y - 2), 'connect');
  // a long still press on a decoy is a (wrong) tap too; a long press on the empty board stays a soft pat (no miss)
  until(w, () => w.interactive); evs(w);
  const dc = w.dotScreen(w.stepInfo.decoys[0]);
  w.pointerDown(dc.x, dc.y); run(w, 1.4); assert.strictEqual(w.pointerUp(dc.x, dc.y), 'wrong');
  // drawn backwards: a sweep from the asked dot to the pen dot connects the asked dot
  const w2 = roundOf(mkWorld({ age: 4, seed: 5 }), 'shapes', 1); evs(w2);
  const id2 = w2.stepInfo.target, a2 = w2.dotScreen(id2), pen2 = w2.penScreen();
  assert.ok(Math.hypot(a2.x - pen2.x, a2.y - pen2.y) > CFG.penGrabR + 10, 'target away from the pen');
  drawPath(w2, [a2, pen2]);
  const E2 = evs(w2); assert.ok(E2.some(e => e.type === 'connect' && e.dot === id2), 'backwards sweep connects'); assert.strictEqual(w2.misses, 0);
  // seq: a sweep starting on the next number and going off into the board connects it
  const w3 = roundOf(mkWorld({ age: 5, seed: 8 }), 'count', 1); evs(w3);
  const a3 = w3.dotScreen(w3.stepInfo.target), C3 = w3.layout.canvas;
  drawPath(w3, [a3, { x: C3.x + C3.w / 2 + 3, y: C3.y + C3.h / 2 + 5 }]);
  assert.ok(types(evs(w3)).includes('connect'), 'seq sweep from the next number');
  // a stroke that starts off the pen and off the asked dot and ends on the empty board: soft {offPen}, counts toward the
  // hint (2nd → hint), resets the idle timer, never a mistake
  const w4 = roundOf(mkWorld({ age: 4, seed: 7 }), 'colors', 1); evs(w4);
  const C4 = w4.layout.canvas, B4 = (x, y) => w4.boardToScreen(x, y);
  const empty = [];
  for (let y = 30; y <= 370 && empty.length < 2; y += 20) for (let x = 30; x <= 570 && empty.length < 2; x += 20) {
    const a = B4(x, y), b = B4(x + 40, y + 30), pen = w4.penScreen();
    if (!w4._dotAt(a.x, a.y) && !w4._dotAt(b.x, b.y) && Math.hypot(a.x - pen.x, a.y - pen.y) > CFG.penGrabR + 20 && !empty.some(e => Math.hypot(e[0].x - a.x, e[0].y - a.y) < 150)) empty.push([a, b]);
  }
  assert.strictEqual(empty.length, 2, 'two empty strokes'); void C4;
  run(w4, 8); assert.ok(w4._idleT > 7);
  drawPath(w4, empty[0]);
  let E4 = evs(w4); const sf = E4.find(e => e.type === 'soft');
  assert.ok(sf && sf.kind === 'drag' && sf.offPen, 'soft offPen'); assert.ok(w4._idleT < 0.1, 'activity resets idle');
  assert.strictEqual(w4._noProg, 1); assert.ok(!types(E4).includes('hint'));
  drawPath(w4, empty[1]); E4 = evs(w4);
  assert.ok(types(E4).includes('hint'), '2nd off-pen stroke → hint'); assert.strictEqual(w4.misses, 0);
});

test('content: odd / even repeats a parity twice in a row at most once per round; age 6 pick rounds use 5–6 dots', () => {
  for (let seed = 1; seed <= 300; seed++) {
    const r = C.makeRound('oddeven', { age: 7, lang: 'en', rng: new OD.RNG(seed), roundIndex: 1 + seed % 3 });
    const ps = r.steps.map(s => s.params.parity); let reps = 0;
    for (let i = 1; i < ps.length; i++) if (ps[i] === ps[i - 1]) reps++;
    assert.ok(reps <= 1, 'parities ' + ps.join(','));
  }
  // warm-ups (3 dots) pick a template whose 3-dot outline reads as the thing (minDots 3), fresh ones first
  const easy = OD.Pictures.list('parts').filter(id => C.minDotsOf(id) <= 3);
  assert.ok(easy.length >= 4, 'at least 4 warm-up templates: ' + easy);
  for (let seed = 1; seed <= 40; seed++) {
    const prev = [];
    for (let ch = 0; ch < 4; ch++) for (let ri = 0; ri < 4; ri++) {
      const r = C.makeRound('colors', { age: 4, lang: 'en', rng: new OD.RNG(seed * 7 + ch * 4 + ri), roundIndex: ri, prevPics: prev.slice() });
      const fresh = easy.filter(id => prev.indexOf(id) < 0);
      if (ri === 0) assert.ok(easy.includes(r.templateId) && (!fresh.length || fresh.includes(r.templateId)) && r.templateId !== prev[prev.length - 1], 'warm-up ' + r.templateId + ' after ' + prev);
      else assert.ok(!OD.Pictures.TEMPLATES[r.templateId].warmUp, 'warm-up-only shape in round ' + ri);
      prev.push(r.templateId);
    }
  }
  for (let seed = 1; seed <= 60; seed++) for (const tp of ['lower', 'initial', 'add']) {
    const r = C.makeRound(tp, { age: 6, lang: 'en', rng: new OD.RNG(seed), roundIndex: 1 + seed % 3 });
    assert.ok(r.N >= 5 && r.N <= 6, tp + ' N ' + r.N);
  }
});

test('world: hints after 2 misses (target glows + ghost hand slides pen → target), cooldown 6 s; assist after 6 / 5 no-progress taps', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 2 }), 'colors', 1); evs(w);
  const s = w.stepInfo, dc = s.decoys[0];
  tapDot(w, dc); assert.strictEqual(w.hintHand, null);
  tapDot(w, dc);
  const h = evs(w).find(e => e.type === 'hint'); assert.ok(h && h.dot === s.target && h.target === 'dot');
  assert.ok(w.hintHand && w.hintHand.target === 'dot' && w.hintHand.id === s.target);
  run(w, 0.3); assert.ok(w.dots[s.target].glow > 0.7, 'glows');
  const HH = w.hintHand, P0 = w.penScreen(), T0 = w.dotScreen(s.target); let dmin = 1e9, dmax = 0;
  run(w, CFG.hintCycle, () => { const d = Math.hypot(HH.x - T0.x, HH.y - T0.y); dmin = Math.min(dmin, d); dmax = Math.max(dmax, d); });
  assert.ok(dmin < 10 && dmax > dist(P0, T0) * 0.7, 'the hand travels from the pen to the target');
  tapDot(w, dc); assert.ok(!types(evs(w)).includes('hint'), 'cooldown');
  run(w, CFG.hintCooldown); tapDot(w, dc); assert.ok(types(evs(w)).includes('hint'), 'after the cooldown');
  assert.strictEqual(w.hint().id, s.target, 'manual hint');
  // assist: the next tap anywhere connects
  const w2 = roundOf(mkWorld({ age: 4, seed: 6 }), 'colors', 1); evs(w2);
  for (let i = 0; i < CFG.assistAfter; i++) tapAt(w2, w2.layout.W - 20, w2.layout.groundY - 4);
  assert.strictEqual(w2.misses, 0);
  assert.strictEqual(tapAt(w2, w2.layout.W - 20, w2.layout.groundY - 4), 'assist');
  const E = evs(w2); assert.ok(types(E).includes('assist') && types(E).includes('connect'));
  const w3 = roundOf(mkWorld({ age: 6, seed: 6 }), 'lower', 1); evs(w3);
  for (let i = 0; i < CFG.assistAfterOld; i++) tapDot(w3, w3.stepInfo.decoys[0]);
  assert.strictEqual(tapDot(w3, w3.stepInfo.decoys[1] != null ? w3.stepInfo.decoys[1] : w3.stepInfo.decoys[0]), 'assist');
  assert.strictEqual(w3.misses, CFG.assistAfterOld, 'misses still count');
  assert.strictEqual(mkWorld({ age: 4 }).hint(), null);
});

test('world: idle nudges 12 s → ×1.5 → … ≤ 30 s; the 2nd idle hints; a real tap resets', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'animals', 1); evs(w);
  const times = [], hints = []; const t0 = w.time;
  run(w, 90, () => { for (const e of w.drainEvents()) { if (e.type === 'idle') times.push(w.time - t0); if (e.type === 'hint') hints.push(e); } });
  const gaps = times.map((t, i) => Math.round(t - (i ? times[i - 1] : 0)));
  assert.deepStrictEqual(gaps.slice(0, 4), [12, 18, 27, 30]);
  assert.ok(hints.length >= 1 && hints[0].idle === true);
  const w3 = roundOf(mkWorld({ age: 4 }), 'animals', 1); evs(w3);
  run(w3, 10); tapDot(w3, w3.stepInfo.decoys[0]); run(w3, 11);
  assert.ok(!types(evs(w3)).includes('idle'), 'a tap resets the idle timer');
});

test('world: rotation mid-drag and mid-line — drag cancelled, dots follow the board, answer stays tappable (6 viewports)', () => {
  for (const topic of ['colors', 'count', 'letters', 'add']) {
    const age = topic === 'add' ? 6 : 5;
    const w = roundOf(mkWorld({ age, seed: 11 }), topic, 2);
    let k = 0;
    while (w.state === 'round' && w.phase === 'draw' && k < 60) {
      if (w.interactive) {
        if (k % 2) { const a = w.answer(); tapAt(w, a.x, a.y); }
        else { const pen = w.penScreen(); w.pointerDown(pen.x, pen.y); w.pointerMove(pen.x + 30, pen.y + 20); assert.ok(w.drag); }
      }
      run(w, 0.05 + (k % 3) * 0.1);
      const v = ROTATE[k % ROTATE.length];
      w.setViewport(v.W, v.H, v.ins);
      assert.strictEqual(w.drag, null, 'drag cancelled'); assert.strictEqual(w._press, null);
      w.pointerUp(0, 0);
      assert.ok(finite(w));
      if (w.dots.length) { const d = w.dots[0], p = w.dotScreen(0), C2 = w.layout.canvas; assert.ok(Math.abs(p.x - (C2.x + d.x * C2.s)) < 1e-9); }
      if (w.interactive) { const b = w.answer(); assert.strictEqual(w._dotAt(b.x, b.y).id, b.dot); }
      k++;
    }
    until(w, () => w.state !== 'round');
  }
  // mid-enter
  const w = mkWorld({ age: 4 }); w.levels = ['animals', 'animals', 'animals', 'animals']; w.startLevel(0);
  until(w, () => w.phase === 'enter'); run(w, 0.3); w.setViewport(720, 1556, null); until(w, () => w.interactive);
  const a = w.answer(); assert.strictEqual(tapAt(w, a.x, a.y), 'connect');
});

test('world: Zip — figure-8 hover (± 3–4 px) with a slight rock and side hops every 2.5–4 s; darts along the stream (fast start, the stream tip under it, a slight lift), brakes with an overshoot; spring-follows a drag; darts home at the reveal', () => {
  const w = roundOf(mkWorld({ age: 5, seed: 9 }), 'count', 2);
  run(w, 0.6);
  const K = w.chalk; assert.strictEqual(K.state, 'rest');
  const p0 = w.penScreen();
  // figure-8 hover (no side hop while measuring): x spans ≈ ±3.5 px, y ≈ ±2.5 px around (pen.x, pen.y − 4); y swings twice per x swing
  K._hopWait = 99; run(w, 0.5);
  let xs = [], ys = [], hmin = 1, hmax = -1;
  run(w, CFG.glimHoverPeriod, () => { xs.push(K.x - p0.x - K._hx); ys.push(K.y - p0.y); hmin = Math.min(hmin, K.angle); hmax = Math.max(hmax, K.angle); });
  const span = a => Math.max(...a) - Math.min(...a), mean = a => a.reduce((q, v) => q + v, 0) / a.length;
  assert.ok(span(xs) > 4.5 && span(xs) < 10, 'hover x span ' + span(xs).toFixed(1));
  assert.ok(span(ys) > 2.5 && span(ys) < 8, 'hover y span ' + span(ys).toFixed(1));
  assert.ok(Math.abs(mean(xs)) < 2 && Math.abs(mean(ys) + CFG.glimHoverLift) < 2, 'centred over the pebble');
  const cross = a => { let n = 0, sg = 0; const m = mean(a); for (const v of a) { const q = v - m > 0.7 ? 1 : v - m < -0.7 ? -1 : 0; if (q && sg && q !== sg) n++; if (q) sg = q; } return n; };   // hysteresis (buzz)
  assert.ok(cross(ys) >= cross(xs) + 1, 'figure-8: y crosses ' + cross(ys) + ' vs x ' + cross(xs));
  assert.ok(hmax - hmin > 0.04 && hmax - hmin < 0.3, 'a slight hover rock ' + (hmax - hmin).toFixed(3));
  // a side hop: a quick dart to the other side (± zipHopX) in zipHopTime with a little lift, then a 2.5–4 s wait
  K._hopWait = 0.01; const hx0 = K._hx; let hopMax = 0, t0 = -1;
  run(w, 0.5, () => { hopMax = Math.max(hopMax, K.hop); if (t0 < 0 && K._hopT >= 0) t0 = w.time; });
  assert.ok(hopMax > 0.9 && Math.abs(K._hx - hx0) > CFG.zipHopX - 1e-6 && Math.abs(K._hx) <= CFG.zipHopX + 1e-9, 'side hop ' + hx0.toFixed(1) + ' → ' + K._hx.toFixed(1));
  assert.ok(K._hopT < 0 && K._hopWait >= CFG.zipHopEvery[0] - 0.5 && K._hopWait <= CFG.zipHopEvery[1], 'next hop in ' + K._hopWait.toFixed(2));
  tapDot(w, 1); w.update(H);
  assert.strictEqual(K.state, 'line'); assert.ok(K.press > 0);
  run(w, CFG.lineTime * 0.3);
  assert.ok(w.lines[0].t > 0.6, 'a dart: fast start, t ' + w.lines[0].t.toFixed(2) + ' at 30 % of the time');
  run(w, CFG.lineTime * 0.2);
  const L0 = w.lines[0], a = w.dotScreen(L0.a), b = w.dotScreen(L0.b), tip = { x: a.x + (b.x - a.x) * L0.t, y: a.y + (b.y - a.y) * L0.t };
  assert.ok(dist(K, tip) < CFG.zipLineLiftMax + 3, 'its head on the stream tip ' + dist(K, tip).toFixed(1));
  assert.ok(tip.y - K.y > 0.5, 'a slight lift ' + (tip.y - K.y).toFixed(1));
  // arrival: a small overshoot past the star along the thread, then it settles back to the hover
  { const A = w.dotScreen(L0.a), B = w.dotScreen(L0.b), ux = (B.x - A.x) / dist(A, B), uy = (B.y - A.y) / dist(A, B);
    let over = 0; run(w, 0.5, () => { over = Math.max(over, (K.x - B.x) * ux + (K.y - B.y) * uy); });
    assert.ok(over > 1.5 && over < 14, 'overshoot ' + over.toFixed(1)); }
  until(w, () => w.interactive); run(w, 0.4);
  // fast drag to the right → Glim banks INTO the motion (positive angle), rocks back a little when it stops, settles
  const pen = w.penScreen(); w.pointerDown(pen.x, pen.y);
  let amin = 0, amax = 0;
  for (let i = 1; i <= 20; i++) { w.pointerMove(pen.x + i * 8, pen.y - 60); w.update(H); amax = Math.max(amax, K.angle); }
  assert.ok(amax > 0.15, 'leans into the motion ' + amax.toFixed(2));
  run(w, 1.2, () => { amin = Math.min(amin, K.angle); });
  assert.ok(amin < -0.002, 'rocks back ' + amin.toFixed(3)); assert.ok(Math.abs(K.angle) < 0.05, 'settles');
  // near-critically damped follow: no big overshoot past a finger that stops
  assert.ok(dist(K, { x: pen.x + 160, y: pen.y - 60 }) < 3, 'on the finger');
  w.pointerUp(pen.x + 160, pen.y - 60);
  solveRound(w);
  // at the reveal Zip darts home: a nearly straight dash with a slight lift (fast start: > 55 % of the way in the first
  // 30 % of the time), brakes past the paw a little, then sits in Coco's paw
  const w2 = roundOf(mkWorld({ age: 4, seed: 9 }), 'colors', 0);
  while (w2.phase === 'draw') { if (w2.interactive) solveStep(w2); else w2.update(H); }
  const K2 = w2.chalk, pts = [];
  const rec = () => { if (K2.state === 'fly') pts.push({ x: K2.x, y: K2.y }); };
  until(w2, () => { rec(); return w2.phase === 'alive'; });
  run(w2, 1, rec);
  assert.ok(pts.length > 10, 'darts home'); const B2 = w2.layout.brush, A2 = pts[0], fl = pts[pts.length - 1];
  const chord = (p) => { const dx = fl.x - A2.x, dy = fl.y - A2.y, L = Math.hypot(dx, dy); return ((p.y - A2.y) * dx - (p.x - A2.x) * dy) / L; };
  const dev = Math.max(...pts.map(p => Math.abs(chord(p))));
  assert.ok(dev > 8 && dev < CFG.zipDartLiftMax + 4, 'a slight lift arc ' + dev.toFixed(1));
  const D2 = dist(A2, fl), p30 = pts[Math.floor(pts.length * 0.3)];
  assert.ok(dist(A2, p30) > 0.55 * D2, 'a fast start ' + (dist(A2, p30) / D2).toFixed(2));
  assert.strictEqual(K2.state, 'home'); assert.ok(dist(K2, B2) < 8);
  // …and flies out again to the next round's pen star (an arc too), finite all the way
  let flew2 = false; until(w2, () => { if (w2.chalk.state === 'fly') flew2 = true; assert.ok(Number.isFinite(K2.x + K2.y + K2.angle)); return w2.state === 'round' && w2.interactive; });
  assert.ok(flew2);
});

test('world: tile wall sway — ≈ 0: 0 at rest, a light kick per thread, a bigger one at the close, lightly damped, |sway| ≤ swayMax', () => {
  const w = roundOf(mkWorld({ age: 4, seed: 5 }), 'colors', 1);
  assert.strictEqual(w.sway, 0); assert.strictEqual(w._psway, 0);
  const pv = w.swayPivot(); assert.ok(Math.abs(pv.y - w.layout.rail.y) < 1e-9 && Math.abs(pv.x - (w.layout.canvas.x + w.layout.canvas.w / 2)) < 1e-9);
  let mx = 0, mxClose = 0;
  while (w.phase === 'draw' || w.phase === 'close') {
    if (w.interactive) solveStep(w); else w.update(H);
    assert.ok(Math.abs(w.sway) <= CFG.swayMax + 1e-12);
    if (w.phase === 'draw') mx = Math.max(mx, Math.abs(w.sway));
  }
  run(w, 0.6, () => { mxClose = Math.max(mxClose, Math.abs(w.sway)); });
  assert.ok(mx > 0.0001 && mx < 0.0015, 'thread sway (a tile wall barely moves) ' + mx.toFixed(5));
  assert.ok(CFG.swayMax <= 0.002);
  assert.ok(mxClose > mx * 1.3, 'close sway ' + mxClose.toFixed(4));
  run(w, 8); assert.ok(Math.abs(w.sway) < 0.0001, 'dies out');
});

test('world: close + reveal — the closing line draws itself, dots / lines fade to 0.25, the picture is fully coloured, alive moves', () => {
  const w = roundOf(mkWorld({ age: 3, seed: 2 }), 'shapes', 1);
  while (w.phase === 'draw') { if (w.interactive) solveStep(w); else w.update(H); }
  assert.strictEqual(w.phase, 'close');
  const cl = w.lines[w.lines.length - 1]; assert.ok(cl.kind === 'close' && cl.b === 0 && cl.a === w.cur.N - 1);
  assert.strictEqual(w.tap(w.dotScreen(0).x, w.dotScreen(0).y), null, 'no taps while closing');
  until(w, () => w.phase === 'reveal');
  assert.strictEqual(w.pen, -1); assert.ok(w.dots.slice(0, w.cur.N).every(d => d.state === 'done'));
  Object.values(w.st).forEach(p => assert.ok(p.t === 1 && /^#[0-9A-F]{6}$/i.test(p.color)));
  assert.strictEqual(Object.keys(w.st).length, w.picture.parts.length);
  run(w, CFG.revealTime / 2); assert.ok(w.reveal > 0.3 && w.reveal < 0.7 && w.lineAlpha < 1 && w.lineAlpha > 0.25);
  until(w, () => w.phase === 'alive'); assert.strictEqual(w.reveal, 1); assert.strictEqual(w.lineAlpha, CFG.lineAlphaEnd);
  assert.ok(w.dots.filter(d => d.role === 'outline').every(d => d.alpha === CFG.lineAlphaEnd));
  run(w, 2.0); assert.ok(Math.abs(w.pic.x) + Math.abs(w.pic.y) > 20, 'the picture leaves the board (' + w._alive.kind + ')');
  assert.ok(w.canvasGlow >= 0);
});

test('world: alive kinematics per kind — finite, leave the screen (glow: twinkles out inside the board), never over Coco, fly / float / hop never behind the bubble / HUD', () => {
  for (const kind of ALIVE) for (const v of [VIEWPORTS[0], VIEWPORTS[1], VIEWPORTS[4], VIEWPORTS[2], VIEWPORTS[8], VIEWPORTS[12]]) {
    const w = roundOf(mkWorld({ age: 4, vp: v }), 'animals', 0);
    while (w.phase === 'draw') { if (w.interactive) solveStep(w); else w.update(H); }
    until(w, () => w.phase === 'alive');
    w.picture.alive = kind; w._alive.kind = kind; evs(w);
    const trace = [];
    until(w, () => { trace.push({ x: w.pic.x, y: w.pic.y, rot: w.pic.rot, sx: w.pic.sx, sy: w.pic.sy, a: w.pic.alpha, top: w._picTop(), box: w.picBox() }); return w.state !== 'round'; });
    const C2 = w.layout.canvas, L = w.layout, tag = kind + ' ' + v.name, K = w._cocoBox();
    const mv = trace.filter(p => p.a > 0.01), last = mv[mv.length - 1];
    trace.forEach(p => assert.ok([p.x, p.y, p.rot, p.sx, p.sy].every(Number.isFinite), tag));
    for (const p of mv) { const B = p.box; assert.ok(!(B.x < K.x + K.w && B.x + B.w > K.x && B.y < K.y + K.h && B.y + B.h > K.y), tag + ' over Coco'); }
    if (kind === 'glow') {
      for (const p of mv) { const B = p.box; assert.ok(B.x >= C2.x + 7.5 && B.y >= C2.y + 7.5 && B.x + B.w <= C2.x + C2.w - 7.5 && B.y + B.h <= C2.y + C2.h - 7.5 && p.sx <= 1.08 && p.sy <= 1.08, tag + ' glow off the board ' + JSON.stringify(B)); }
      assert.ok(Math.max(...mv.map(p => p.sy)) > 1.03 && trace[trace.length - 1].a < 0.05, tag + ' glow bounce + fade');
      continue;
    }
    assert.ok(C2.x + last.x > L.W || C2.y + last.y + C2.h < 0 || C2.x + last.x + C2.w < 0, tag + ' still on screen');
    if (kind === 'fly' || kind === 'float' || kind === 'hop') for (const p of mv) assert.ok(p.top >= w._keepTop(C2.x + p.x, C2.x + p.x + C2.w) + CFG.aliveKeepGap - 0.5, tag + ' behind the bubble / HUD');
  }
});

test('world: squirrel on iPhone — ≥ 48 CSS px wide (≤ 2 × bugSize), on the top dowel, the whole body on screen', () => {
  for (const v of [VIEWPORTS[2], VIEWPORTS[1], VIEWPORTS[4]]) {
    const w = roundOf(mkWorld({ age: 4, surprise: true, vp: v }), 'colors', 1, 'ladybug');
    w.cssScale = v.W > 1500 || v.H > 1500 ? 393 / 720 : 1.14;
    until(w, () => w.bug);
    const b = w.bug, R = w.layout.rail, L = w.layout;
    assert.ok(b.size * w.cssScale >= 47.9 && b.size <= 2 * CFG.bugSize + 1e-9, v.name + ' size ' + b.size.toFixed(1));
    run(w, 8, () => {
      if (b.state === 'crawl') assert.ok(Math.abs(b.y - R.y) <= CFG.bugHopH + 0.5, 'on the dowel');
      assert.ok(b.x - b.size / 2 >= L.ins.left && b.x + b.size / 2 <= L.W - L.ins.right, v.name + ' on screen ' + b.x.toFixed(0));
    });
  }
});

test('world: jerboa — bouts of small ballistic hops on the top rail (≈ 37 px/s on average, squash at each landing), pauses to look around + tail twitch, turns at the ends; tap → a boing somersault hop (or a giant swing round the rail with no room above), a soft squash landing', () => {
  const seenVs = new Set();
  for (const v of [VIEWPORTS[4], VIEWPORTS[1], VIEWPORTS[2]]) {
    const w = roundOf(mkWorld({ age: 4, surprise: true, vp: v }), 'colors', 1, 'ladybug'); evs(w);
    until(w, () => w.bug);
    const lb = evs(w).find(e => e.type === 'ladybug'); assert.ok(lb);
    const b = w.bug, R = w.layout.rail;
    assert.ok(Math.abs(b.y - R.y) < 2 && b.x >= R.x0 - 1 && b.x <= R.x1 + 1, 'on the rail');
    // gait: hops ≤ bugHopH (lower only where the bubble hangs over the rail) at ≈ bugHopHz while hopping, a squash at each
    // landing, pauses (tail twitches, looks around, glances back in a long pause), average speed ≈ bugSpeed
    let path = 0, px = b.x, fyMin = 0, hhMax = 0, sat = 0, tail = 0, hops = 0, prevUp = false, runT = 0, sqLand = 1, look = 0, glance = false;
    run(w, 12, () => {
      path += Math.abs(b.x - px); px = b.x; fyMin = Math.min(fyMin, b.y - R.y); hhMax = Math.max(hhMax, b.hh);
      if (b.sit) { sat++; tail = Math.max(tail, b.tail); look = Math.max(look, Math.abs(b.look)); if (b.dir !== b.heading) glance = true; }
      else { runT += H; if (b.y >= R.y - 1e-9) sqLand = Math.min(sqLand, b.sq); }
      const up = R.y - b.y > 0.5 * b.hh; if (up && !prevUp) hops++; prevUp = up;
      assert.ok(b.state === 'crawl' && b.y <= R.y + 0.5 && Number.isFinite(b.sq) && b.hh <= CFG.bugHopH);
    });
    const avg = path / 12;
    assert.ok(avg > 26 && avg < 52, 'average speed ' + avg.toFixed(1));
    assert.ok(fyMin < -hhMax * 0.8 && fyMin >= -CFG.bugHopH - 0.5, 'hops ' + fyMin.toFixed(1) + ' (max ' + hhMax.toFixed(1) + ')');
    assert.ok(sat > 0 && tail > 0.5 && look > 0.5 && glance, 'pauses: tail twitch, looks around, glances back');
    assert.ok(sqLand < 1 - 0.8 * CFG.bugHopSq, 'a squash at each landing ' + sqLand.toFixed(2));
    assert.ok(Math.abs(hops / runT - CFG.bugHopHz) < 0.5, 'hop rate ' + (hops / runT).toFixed(2));
    // turns at the end
    b.sit = false; b.hn = 5; b.ht = 0; b.u = b.dir > 0 ? 0.999 : 0.001; const d0 = b.dir; run(w, 0.2); assert.strictEqual(b.dir, -d0, 'turns');
    assert.ok(types(evs(w)).includes('bugTurn'));
    // tap it (no live dot under it)
    for (let u = 0.1; u <= 0.9; u += 0.05) { b.u = u; run(w, H); if (w.bugHit() && !w._dotAt(b.x, b.y)) break; }
    const bh = w.bugHit();
    assert.ok(bh && bh.r === CFG.bugR);
    const st = w.stars, m = w.misses;
    assert.strictEqual(w.pointerDown(bh.x, bh.y), 'bug'); w.pointerUp(bh.x, bh.y);
    const bt = evs(w).find(e => e.type === 'bugTap'); assert.ok(bt && bt.taps === 1);
    assert.strictEqual(b.state, 'fly'); assert.strictEqual(w.bugHit(), null);
    let wing = 0, rot = 0, ymin = 1e9, ymax = -1e9, sqMin = 1, x1 = b.x;
    run(w, CFG.bugFlyTime + 0.02, () => { wing = Math.max(wing, b.wing); rot = Math.max(rot, Math.abs(b.rot)); ymin = Math.min(ymin, b.y); ymax = Math.max(ymax, b.y); sqMin = Math.min(sqMin, b.sq); });
    assert.ok(wing > 0.8 && rot > 5.5, 'jump frame + one somersault ' + rot.toFixed(2));
    assert.ok(b.jh >= CFG.bugJumpMin && ymax - ymin > 0.9 * b.jh, 'a jump arc of ' + b.jh.toFixed(0) + ' px, got ' + (ymax - ymin).toFixed(0));
    assert.ok(sqMin < 0.85, 'crouch before the jump'); seenVs.add(b.vs);
    if (b.vs > 0) assert.ok(ymin - b.size * 0.42 >= w._keepTop(b.x - 100, b.x + 100) - 1, 'the jump stays under the bubble / HUD');
    assert.ok(Math.abs(b.x - x1) > 10, 'lands further along');
    assert.strictEqual(b.state, 'land');
    let sqL = 1, sqH = 1; run(w, CFG.bugLandTime + 0.05, () => { sqL = Math.min(sqL, b.sq); sqH = Math.max(sqH, b.sq); });
    assert.ok(sqL < 0.82 && sqH > 1.03, 'soft landing squash + spring back ' + sqL.toFixed(2) + ' ' + sqH.toFixed(2));
    assert.strictEqual(b.state, 'crawl'); assert.ok(Math.abs(b.y - R.y) < 2 && b.wing < 0.05 && b.sq === 1, 'back on the rail');
    assert.strictEqual(w.stars, st); assert.strictEqual(w.misses, m);
    // rotation keeps it on the (new) rail
    w.setViewport(VIEWPORTS[6].W, VIEWPORTS[6].H, null); run(w, H);
    assert.ok(Math.abs(w.bug.y - w.layout.rail.y) < CFG.bugHopH + 1);
  }
  assert.ok(seenVs.has(1) && seenVs.has(-1), 'both the jump (portrait) and the swing (landscape)');
  // a live dot under the finger wins over the ladybug
  const w = roundOf(mkWorld({ age: 4, surprise: true }), 'colors', 1, 'ladybug'); until(w, () => w.bug);
  const s = w.stepInfo, t = w.dots[s.target], R = w.layout.rail, L = w.layout.rail;
  w.bug.u = (w.dotScreen(t.id).x - L.x0) / (L.x1 - L.x0); w.bug.u = Math.max(0, Math.min(1, w.bug.u)); run(w, H);
  const p = w.dotScreen(t.id);
  if (w.bugHit() && Math.hypot(w.bug.x - p.x, w.bug.y - p.y) <= CFG.bugR && w._dotAt(w.bug.x, w.bug.y)) assert.strictEqual(w.pointerDown(w.bug.x, w.bug.y), 'press');
  void R;
});

test('world: surprises — one per chapter (never the warm-up), types rotate; pigeon flies, tap → loop; no score change', () => {
  const seen = {};
  for (let seed = 1; seed <= 8; seed++) {
    const w = new OD.World({ seed, age: 4 }), bot = new OD.Bot(w, { skill: 1, seed });
    w.setViewport(720, 1556); w.newSession();   // portrait: a free pigeon lane above the board
    const per = {};
    while (w.state !== 'sessionDone' && w.time < 900) {
      bot.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) if (e.type === 'round' && e.surprise) { per[w.level] = (per[w.level] || []).concat([e.surprise]); assert.ok(e.round > 0); seen[e.surprise] = 1; }
    }
    for (const k in per) assert.strictEqual(per[k].length, 1);
    const kinds = Object.values(per).map(x => x[0]); for (let i = 1; i < kinds.length; i++) assert.notStrictEqual(kinds[i], kinds[i - 1]);
  }
  assert.ok(seen.pigeon && seen.ladybug);
  // every viewport: the owl comes wherever a perch is reachable (iPad landscape too), else the squirrel; whatever it does
  // (glide, brake, perch, leave, a pass, a tapped hop / loop / zoom) its body never covers a dot, Coco or the bubble / HUD
  // (+ owlKeepGap); a pass never crosses the board
  const owlOn = {};
  for (const v of VIEWPORTS) for (let seed = 1; seed <= 3; seed++) {
    const w = new OD.World({ seed, age: 4, config: { surpriseTypes: ['pigeon', 'ladybug'] } }), bot = new OD.Bot(w, { skill: 1, seed });
    w.setViewport(v.W, v.H, v.ins); w.newSession(); let tapped = 0;
    while (w.state !== 'sessionDone' && w.time < 900) {
      bot.step(1 / 30); w.update(1 / 30); w.drainEvents();
      const f = w.pigeon; if (!f) continue;
      owlOn[v.name] = 1;
      const hit = w._owlHits(f.x, f.y, f.size, f.seg === 'pass' && f.state === 'fly');
      assert.ok(f.x < -f.size / 2 || f.x > v.W + f.size / 2 || !hit, v.name + ' owl covers ' + hit + ' (' + f.state + '/' + f.seg + ' ' + f.x.toFixed(0) + ',' + f.y.toFixed(0) + ')');
      const ph = w.pigeonHit();
      if (ph && f.state === 'fly' && tapped < 2 && (f.perch || f.seg === 'glide') && !w._dotAt(ph.x, ph.y) && w._crng.chance(0.03)) {
        tapped++; assert.strictEqual(w.pointerDown(ph.x, ph.y), 'pigeon'); w.pointerUp(ph.x, ph.y);
      }
    }
  }
  ['iPad landscape 4:3', 'iPad landscape insets', 'iPad Air 1180×820', 'iPhone portrait', 'iPhone landscape'].forEach(n => assert.ok(owlOn[n], 'no owl on ' + n));
  const w = roundOf(mkWorld({ age: 4, surprise: true }), 'animals', 1, 'pigeon'); evs(w);
  until(w, () => w.pigeonHit());
  const f = w.pigeon, fh = w.pigeonHit(), st = w.stars;
  let u = fh;
  if (w._dotAt(fh.x, fh.y)) { run(w, 0.4); u = w.pigeonHit() || fh; }
  if (!w._dotAt(u.x, u.y)) {
    assert.strictEqual(w.pointerDown(u.x, u.y), 'pigeon'); w.pointerUp(u.x, u.y);
    assert.ok(types(evs(w)).includes('pigeonTap')); assert.strictEqual(f.state, 'happy');
    let rmax = 0; run(w, CFG.pigeonHopTime + CFG.pigeonLoopTime + 0.04, () => { rmax = Math.max(rmax, Math.abs(f.rot)); }); assert.ok(rmax > 5.5);
  }
  assert.strictEqual(w.stars, st);
  // the owl (portrait iPhone: a free band above the star map): glides in descending, brakes with two flaps, perches on the
  // top dowel with a bob, flies off; never under the bubble / HUD; a tap while perched → a hop, then the loop
  for (const v of [VIEWPORTS.find(q => q.H > q.W)]) {
    const w3 = roundOf(mkWorld({ age: 4, surprise: true, vp: v }), 'animals', 1, 'pigeon'); evs(w3);
    assert.ok(w3.layout.fishFree);
    until(w3, () => w3.pigeon);
    const o = w3.pigeon; assert.strictEqual(o.seg, 'glide');
    const segs = []; let yStart = o.y, flapsBrake = 0, prevF = 0, perchY = [];
    until(w3, () => {
      if (segs[segs.length - 1] !== o.seg) segs.push(o.seg);
      if (o.seg === 'brake') { if (prevF <= 0 && o.flap > 0) flapsBrake++; prevF = o.flap; }
      if (o.seg === 'perch') { perchY.push(o.y); assert.ok(o.perch && o.flap === 0); }
      assert.ok(o.y - 0.375 * o.size >= w3._keepTop(o.x - 40, o.x + 40) - 1, 'under the bubble / HUD');
      assert.ok(Number.isFinite(o.x + o.y + o.rot + o.flap));
      return o.seg === 'leave' || w3.pigeon !== o;
    });
    assert.deepStrictEqual(segs, ['glide', 'brake', 'perch', 'leave']);
    assert.strictEqual(flapsBrake, 2, 'two braking flaps');
    const R3 = w3.layout.rail, py = R3.y - CFG.pigeonPerchDy * o.size;
    assert.ok(yStart < py - 10, 'descends onto the perch');
    assert.ok(Math.max(...perchY) - Math.min(...perchY) > 2 && perchY.every(y => Math.abs(y - py) < 7), 'perch bob');
    // tap while perched
    const w4 = roundOf(mkWorld({ age: 4, surprise: true, vp: v }), 'animals', 1, 'pigeon');
    until(w4, () => w4.pigeon && w4.pigeon.perch);
    const o4 = w4.pigeon, h4 = w4.pigeonHit(); assert.ok(h4);
    if (!w4._dotAt(h4.x, h4.y)) {
      assert.strictEqual(w4.pointerDown(h4.x, h4.y), 'pigeon'); w4.pointerUp(h4.x, h4.y);
      const y4 = o4.y; let up = 0; run(w4, CFG.pigeonHopTime, () => { up = Math.max(up, y4 - o4.y); });
      assert.ok(up > CFG.pigeonHopH * 0.8, 'hop ' + up.toFixed(1));
      let rm = 0; run(w4, CFG.pigeonLoopTime + 0.03, () => { rm = Math.max(rm, Math.abs(o4.rot)); }); assert.ok(rm > 5.5, 'loop');
      until(w4, () => !w4.pigeon);
    }
  }
});

test('world: chapter time limit — after ≥ 3 rounds and > 78 s → Talk; re-ask every 12 s, glow after 2, give up', () => {
  const w = mkWorld({ age: 3 });
  w.levels = ['colors', 'shapes', 'size', 'animals']; w.startLevel(0);
  w.levelStartTime = w.time - 200;
  let rounds = 0;
  while (w.state !== 'talk') { if (w.interactive) solveStep(w); else w.update(H); for (const e of w.drainEvents()) if (e.type === 'roundDone') rounds++; }
  assert.strictEqual(rounds, 3); assert.strictEqual(w.roundsPerLevel, 3);
  evs(w); const asks = [];
  run(w, 12 * 3 + 13, () => { for (const e of w.drainEvents()) { if (e.type === 'talkAsk') asks.push([e.n, e.glowAnswer]); if (e.type === 'talkResult') asks.push(['result', e.auto]); } });
  assert.deepStrictEqual(asks, [[1, false], [2, true], [3, true], ['result', true]]);
  assert.strictEqual(w.levelStars, 9);
  until(w, () => w.state === 'intro'); assert.strictEqual(w.level, 1);
  const w2 = mkWorld({ age: 4 }); let r2 = 0;
  while (w2.state !== 'talk') { if (w2.interactive) solveStep(w2); else w2.update(H); for (const e of w2.drainEvents()) if (e.type === 'roundDone') r2++; }
  assert.strictEqual(r2, 4);
  const st = w2.stars; assert.strictEqual(w2.talkAnswer(w2.talk.answer), true); assert.strictEqual(w2.stars, st + 1);
  assert.strictEqual(w2.talkAnswer(w2.talk.answer), false);
});

test('world: full bot sessions finish for every age (4 viewports, EN + VI, taps + drawings), no stuck rounds, no NaN', () => {
  for (const age of AGES) for (const [i, v] of [VIEWPORTS[0], VIEWPORTS[3], VIEWPORTS[5], VIEWPORTS[7]].entries()) {
    const w = new OD.World({ seed: age * 10 + i, age, lang: LANGS[i % 2] }), bot = new OD.Bot(w, { skill: [1, 0.85, 0.6, 0.4][i], seed: i + 1, drawRate: [0.3, 0.6, 0, 1][i] });
    w.setViewport(v.W, v.H, v.ins); w.newSession();
    let n = 0, roundT = 0, maxRound = 0, rounds = 0;
    while (w.state !== 'sessionDone' && n++ < 120000) {
      bot.step(1 / 30); w.update(1 / 30);
      for (const e of w.drainEvents()) { if (e.type === 'round') roundT = w.time; if (e.type === 'roundDone') { rounds++; maxRound = Math.max(maxRound, w.time - roundT); } }
      if (n % 30 === 0) assert.ok(finite(w), 'NaN');
    }
    assert.strictEqual(w.state, 'sessionDone', `age ${age} ${v.name}`);
    assert.ok(rounds >= 12 && maxRound < 90, `age ${age} ${v.name}: rounds ${rounds}, longest ${maxRound.toFixed(0)} s`);
    if ([0.3, 0.6, 1][i] && i !== 2) assert.ok(bot.stats.drags > 0, 'drew some lines');
  }
});

test('world: a child who only taps the sidewalk still finishes (no-progress taps → hint → assist); a tapper never breaks it', () => {
  const w = mkWorld({ age: 3, seed: 4 });
  let n = 0;
  while (w.state !== 'sessionDone' && n++ < 400000) {
    if (w.state === 'talk' && w.stateTime > 2) w.talkAnswer(w.talk.answer);
    if (w.interactive && n % 50 === 0) tapAt(w, w.layout.W - 10, w.layout.groundY - 4);
    w.update(H);
  }
  assert.strictEqual(w.state, 'sessionDone');
  const r = new OD.RNG(5), w2 = mkWorld({ age: 4, seed: 9 });
  n = 0;
  while (w2.state !== 'sessionDone' && n++ < 500000) {
    if (w2.state === 'talk' && w2.stateTime > 3) w2.talkAnswer(w2.talk.choices[0].id);
    if (n % 40 === 0) { const L = w2.layout; tapAt(w2, r.float(0, L.W), r.float(0, L.H)); }
    w2.update(H);
    if (n % 500 === 0) assert.ok(finite(w2));
  }
  assert.strictEqual(w2.state, 'sessionDone');
});

test('world: determinism — same seed → same events; inputs replayed at 1/30, 1/60, 1/120 s frames → same events', () => {
  function play(dt, seed, log) {
    const w = new OD.World({ seed, age: 5 }); w.setViewport(1556, 720); const bot = log ? null : new OD.Bot(w, { skill: 0.7, seed: 2, drawRate: 0.5 });
    const rec = [], all = [];
    if (bot) for (const k of ['pointerDown', 'pointerMove', 'pointerUp', 'talkAnswer']) { const f = w[k].bind(w); w[k] = (...a) => { rec.push({ t: w.time, k, a }); return f(...a); }; }
    w.newSession();
    let i = 0;
    while (w.state !== 'sessionDone' && w.time < 900) {
      if (bot) bot.step(dt);
      else while (i < log.length && log[i].t <= w.time + 1e-9) { const c = log[i++]; w[c.k](...c.a); }
      const next = log && i < log.length ? log[i].t : Infinity;
      w.update(log ? Math.min(dt, Math.max(H, Math.round((next - w.time) / H) * H)) + 1e-12 : dt);
      all.push(...w.drainEvents());
    }
    return { h: hash(all), rec, state: w.state };
  }
  const a = play(1 / 30, 77), b = play(1 / 30, 77);
  assert.strictEqual(a.state, 'sessionDone'); assert.strictEqual(a.h, b.h);
  assert.strictEqual(play(1 / 120, 77, a.rec).h, a.h, 'replay 1/120');
  assert.strictEqual(play(1 / 60, 77, a.rec).h, a.h, 'replay 1/60');
  assert.notStrictEqual(play(1 / 30, 78).h, a.h);
});

test('world: interpolation twins + alpha; speed mode (dt = 1 s per call) still finishes', () => {
  const w = roundOf(mkWorld({ age: 4 }), 'colors', 1);
  tapDot(w, w.stepInfo.target);
  w.update(H * 2.5);
  assert.ok(w.alpha > 0.45 && w.alpha < 0.55);
  assert.ok(w.lines[0]._pt < w.lines[0].t, 'line twin');
  assert.ok(w.chalk._px !== w.chalk.x || w.chalk._py !== w.chalk.y, 'chalk twin');
  assert.ok(w.dots.some(d => d._pjig !== d.jig), 'jig twin');
  const w2 = new OD.World({ seed: 3, age: 6 }), bot = new OD.Bot(w2, { skill: 0.9, seed: 1 });
  w2.setViewport(960, 720); w2.newSession();
  let n = 0; while (w2.state !== 'sessionDone' && n++ < 3000) { bot.step(1); w2.update(1); }
  assert.strictEqual(w2.state, 'sessionDone');
});

test('world: setAge / setLang apply at the next session; newSession rotates chapter topics; gallery', () => {
  const w = new OD.World({ seed: 4, age: 3 }), bot = new OD.Bot(w, { skill: 1, seed: 4 });
  w.setViewport(960, 720); w.newSession();
  assert.deepStrictEqual(w.levels, AGE_TOPICS[3]);
  w.setAge(6); w.setLang('vi'); assert.strictEqual(w.age, 3);
  let n = 0, done = null; while (w.state !== 'sessionDone' && n++ < 30000) { bot.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) if (e.type === 'sessionDone') done = e; }
  assert.ok(done && done.pictures === w.gallery.length && done.gallery.length >= 12);
  assert.ok(done.gallery.every(g => g.picId && g.name && ALIVE.includes(g.alive) && g.stars >= 1));
  w.newSession(); assert.strictEqual(w.age, 6); assert.strictEqual(w.lang, 'vi');
  const w3 = new OD.World({ seed: 4, age: 4 }); w3.setViewport(960, 720); w3.newSession(); const first = w3.levels.slice();
  w3.newSession({ lastTopics: first }); assert.notStrictEqual(w3.levels[0], first[0]);
});

// ======================================================================= weather
test('weather: seasons (DESIGN §00 skies + §5.3 ambient), crossfade 2.5 s, particles per season, stars, cap 120, droplet sparkles', () => {
  assert.deepStrictEqual(OD.Weather.SPRITES, PARTICLES);
  const keep = [{ x: 1396, y: 0, w: 160, h: 96 }, { x: 24, y: 18, w: 560, h: 122 }];
  const wx = new OD.Weather({ width: 1556, height: 720, seed: 3, groundY: 702, keep });
  const WANT = { spring: { sun: 1, moon: 0, stars: 0, lamps: 0, kinds: ['petal', 'flutter'] }, summer: { sun: 1, moon: 0, stars: 0, lamps: 0, kinds: ['glint', 'shimmer'] },
    autumn: { sun: 1, moon: 0, skyLilac: 1, lamps: 0, kinds: ['leaf'] }, winter: { sun: 0, moon: 1, stars: 1, lamps: 1, kinds: ['twinkle', 'snow'] } };
  ['spring', 'summer', 'autumn', 'winter'].forEach((m, i) => {
    wx.setWeather(i, { instant: true });
    const A = wx.ambient;
    assert.strictEqual(A.mood, m); assert.strictEqual(A.skyTop, SKY[m][0]); assert.strictEqual(A.skyBottom, SKY[m][1]);
    for (const k of ['sun', 'moon', 'stars', 'lamps', 'skyLilac']) if (WANT[m][k] !== undefined) assert.strictEqual(A[k], WANT[m][k], m + ' ' + k);
    const seenWisp = { n: 0 };
    for (let k = 0; k < 600; k++) { wx.update(1 / 60); seenWisp.n += wx.particles.filter(p => p.kind === 'wisp' && p.alpha > 0.05).length; }
    const kinds = new Set(wx.particles.map(p => p.kind));
    WANT[m].kinds.forEach(k => assert.ok(kinds.has(k), m + ' ' + k));
    wx.particles.forEach(p => assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && p.alpha >= 0 && p.alpha <= 1.0001 && PARTICLES.includes(p.type), m + ' ' + p.type));
    assert.ok(!wx.particles.some(p => p.kind === 'ember' || p.kind === 'firefly'), m + ': no camp embers / fireflies');
    if (m !== 'spring') assert.ok(!wx.particles.some(p => p.kind === 'petal' || p.kind === 'flutter'), m + ': petals + butterflies are spring only');
    if (m !== 'winter') assert.ok(!wx.particles.some(p => p.kind === 'snow'), m + ': snow is winter only');
    if (m === 'autumn') {   // sand wisps skim the ground and show on the gusts
      assert.ok(seenWisp.n > 0, 'some wisps visible on gusts');
      wx.particles.filter(p => p.kind === 'wisp').forEach(p => assert.ok(p.y > 702 - 80 && p.y <= 702, 'wisp low ' + p.y.toFixed(0)));
    }
    if (m === 'summer') wx.particles.filter(p => p.kind === 'shimmer').forEach(p => assert.ok(p.alpha <= 0.46 && p.y < 702, 'shimmer faint + above the sand'));
    if (m === 'winter') {   // a few slow snowflakes
      const sn = wx.particles.filter(p => p.kind === 'snow');
      assert.ok(sn.length >= 2 && sn.length <= 9, 'few flakes ' + sn.length);
      const y0 = sn.map(p => p.y); wx.update(1); sn.forEach((p, k) => { if (wx.particles.includes(p)) assert.ok(p.y - y0[k] < 40 && p.y - y0[k] > 5, 'slow fall'); });
    }
  });
  wx.setCampfire(300, 600); wx.setCampfire(null);   // API kept (no-op)
  assert.ok(wx.stars.length >= 30);
  // droplet sparkles: aqua-white, a soft pop out, then they float up a little, twinkle and fade within ≈ 0.8 s
  wx.particles = [];
  wx.addDust(500, 300, 8);
  const d = wx.particles.filter(p => p.kind === 'dust');
  assert.strictEqual(d.length, 8); assert.ok(d.every(p => (p.sprite === 'dust' || p.sprite === 'sparkle') && p.layer === 'front' && /^#(E6FBFF|CFF4F8|F0FCFF)$/.test(p.color)));
  assert.ok(d.some(p => p.sprite === 'sparkle') && d.some(p => p.sprite === 'dust'));
  wx.update(0.25);
  wx.update(0.25); assert.ok(d.every(p => p.vy < -5 && p.vy > -30), 'floats up slowly ' + d.map(p => p.vy.toFixed(0)));
  assert.ok(d.every(p => Math.hypot(p.x - 500, p.y - 300) < 60), 'stays near the line end');
  wx.update(0.5); assert.ok(wx.particles.every(p => p.kind !== 'dust'), 'gone after ≈ 0.8 s');
  for (let k = 0; k < 40; k++) { wx.addDust(400, 300, 10); wx.addPuffs(500, 400, 3); }
  assert.ok(wx.particles.length <= 120);
  wx.particles = []; wx.addFeather(700, 200); assert.strictEqual(wx.particles[0].type, 'feather');
  const a = new OD.Weather({ width: 1280, height: 720, seed: 9 }), b2 = new OD.Weather({ width: 1280, height: 720, seed: 9 });
  for (const q of [a, b2]) { q.setWeather(2); q.addDust(100, 100, 5); for (let k = 0; k < 300; k++) q.update(1 / 60); }
  assert.strictEqual(JSON.stringify(a.particles), JSON.stringify(b2.particles));
});

// ======================================================================= bot
test('bot: drives only the input API; skill 1 makes no mistakes (taps + drawings); skill 0.3 still finishes', () => {
  for (const age of [3, 5, 7]) {
    const w = new OD.World({ seed: age, age }), bot = new OD.Bot(w, { skill: 1, seed: 1, drawRate: 0.5 });
    w.setViewport(960, 720); w.newSession();
    let miss = 0, n = 0, cancel = 0; while (w.state !== 'sessionDone' && n++ < 40000) { bot.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) { if (e.type === 'wrong') miss++; if (e.type === 'dragCancel') cancel++; } }
    assert.strictEqual(w.state, 'sessionDone'); assert.strictEqual(miss, 0, 'age ' + age); assert.strictEqual(cancel, 0);
    assert.ok(bot.stats.drags > 3 && bot.stats.taps > 3);
    const w2 = new OD.World({ seed: age + 9, age }), b2 = new OD.Bot(w2, { skill: 0.3, seed: 2 });
    w2.setViewport(720, 1556); w2.newSession();
    n = 0; while (w2.state !== 'sessionDone' && n++ < 60000) { b2.step(1 / 30); w2.update(1 / 30); w2.drainEvents(); }
    assert.strictEqual(w2.state, 'sessionDone'); assert.ok(b2.stats.wrong > 5);
  }
});

// ======================================================================= run
const only = process.argv[2];
let fail = 0, ran = 0;
const t0 = Date.now();
console.log(`pictures: ${usingStub() ? 'TEST STUB (game/js/pictures.js missing)' : 'game/js/pictures.js'}`);
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  ran++;
  const s = Date.now();
  try { t.fn(); console.log(`✓ ${t.name} (${Date.now() - s} ms)`); }
  catch (e) { fail++; console.log(`✗ ${t.name}\n   ${e && e.message ? e.message.split("\n").slice(0, 6).join(" ") : e}\n   ${e && e.stack ? e.stack.split("\n").filter(l => l.includes("run.js")).slice(0, 2).join(" | ") : ""}`); }
}
console.log(`\n${ran - fail}/${ran} passed in ${((Date.now() - t0) / 1000).toFixed(1)} s`);
process.exit(fail ? 1 : 0);
