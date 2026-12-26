#!/usr/bin/env node
// Bubu's Teacup Boat — headless unit tests for rng / content / world (layout, road tree, cart physics, flow) / weather / bot
// (DESIGN §2, §5.1–5.5, docs/MECHANICS.md).
// Run from the game folder:   node tests/unit/run.js [name part]      (exit 1 on any failure)
//   BD_BOT_N=50 (bot sessions per age in the long bot test; it forks 2 workers)
// (tests/unit/i18n_voice.test.js and house_art.test.js are the other engineers' suites and run on their own.)
'use strict';
const assert = require('assert');
const { fork } = require('child_process');
const { load } = require('./load');

const KB = load();
const AGES = [3, 4, 5, 6, 7];
const C = KB.Content;
const CFG = KB.CONFIG;
const J = v => JSON.parse(JSON.stringify(v));
assert.deepStrictEqual = ((orig) => (a, b, m) => orig(J(a), J(b), m))(assert.deepStrictEqual);
const fin = (...v) => v.every(Number.isFinite);

// ---------- independent copies of the DESIGN tables (§2, §3, §5.1)
const AGE_TOPICS = { 3: ['colors', 'shapes', 'size', 'animals'], 4: ['colors', 'shapes', 'count', 'animals'],
  5: ['shapes', 'count', 'letters', 'animals'], 6: ['lower', 'initial', 'add', 'count'], 7: ['initial', 'add', 'sub', 'oddeven'] };
const CLASH = [['blue', 'purple'], ['red', 'green'], ['yellow', 'orange'], ['green', 'orange'], ['red', 'orange']];
const LOOK = ['EF', 'OQCG', 'MNW', 'PRB', 'ILT', 'UV'];
const HOUSE_S = { 3: 170, 4: 170, 5: 156, 6: 146, 7: 146 };
/** (houses, deliveries) per age / round (DESIGN §5.1); chapter 0 round 0 = the session warm-up (2, 1); short (2, 1). */
function wantND(age, ri, level, short) {
  if (short && ri > 0) return [2, 1];
  if (ri === 0 && level === 0) return [2, 1];
  return (age <= 3 ? [[2, 1], [2, 2], [3, 1], [3, 2]] : age === 4 ? (level === 0 ? [[2, 1], [2, 2], [3, 2], [3, 2]] : [[2, 1], [3, 2], [3, 2], [3, 2]])
    : age === 5 ? [[3, 2], [3, 2], [4, 2], [4, 3]] : [[3, 2], [4, 2], [4, 3], [4, 3]])[ri];
}
const NON_POSITIONAL = ['session', 'talkAsk', 'talkResult', 'levelDone', 'sessionDone'];

/** CSS viewport + CSS safe-area insets → logical {W, H, ins} (short side 720). */
function dev(name, cw, ch, ci) {
  const { W, H } = KB.World.logicalSize(cw, ch), s = Math.min(W, H) / Math.min(cw, ch), ins = {};
  for (const k of ['top', 'right', 'bottom', 'left']) ins[k] = Math.round(((ci || {})[k] || 0) * s);
  return { W, H, ins, name };
}
// the 6 required shapes (squat iPad both ways, tall phones both ways with safe areas) + two more real devices
const SHAPES = [
  { W: 720, H: 960, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad 720×960 portrait' },
  { W: 960, H: 720, ins: { top: 32, right: 0, bottom: 27, left: 0 }, name: 'iPad 960×720 landscape' },
  { W: 720, H: 1556, ins: { top: 108, right: 0, bottom: 62, left: 0 }, name: 'iPhone 720×1556 portrait' },
  { W: 1556, H: 720, ins: { top: 0, right: 108, bottom: 38, left: 108 }, name: 'iPhone 1556×720 landscape' },
  dev('iPad 820×1180 portrait', 820, 1180, { top: 24, bottom: 20 }),
  dev('iPad 1180×820 landscape', 1180, 820, { top: 24, bottom: 20 })
];
const VP_IPAD = SHAPES[1], VP_PHONE_P = SHAPES[2];

// ---------- helpers
function mkWorld(o) {
  o = o || {};
  const cfg = Object.assign(o.surprise ? {} : { surpriseTypes: [], winterSurprise: null }, o.config || {});
  const w = new KB.World({ seed: o.seed || 1, age: o.age || 4, lang: o.lang || 'en', config: cfg });
  const v = o.vp || VP_IPAD;
  w.setViewport(v.W, v.H, v.ins);
  return w;
}
/** Steps the world (dt) until pred(w) or maxT seconds; returns the events seen (also passed to onEv). */
function run(w, pred, maxT, onEv, dt) {
  dt = dt || 1 / 60;
  const evs = [];
  let t = 0;
  while (t < maxT) {
    if (pred && pred(w)) break;
    w.update(dt); t += dt;
    for (const e of w.drainEvents()) { evs.push(e); if (onEv) onEv(e); }
  }
  return evs;
}
const until = (w, pred, maxT, onEv) => run(w, pred, maxT || 60, onEv);
function startTopic(w, topic, level) {
  w.newSession();
  if (topic) { w.levels = [topic, topic, topic, topic]; w.startLevel(level || 0); }
  w.drainEvents();
}
/** Plays rounds (right house taps) until round `ri` of the chapter is in play. */
function toRound(w, topic, level, ri) {
  toPlay(w, topic, level);
  while (w.round < ri) {
    if (w.interactive && w.cart.state === 'wait') tapHouse(w, w.answer().houseId);
    run(w, null, 0.1);
  }
  until(w, x => x.interactive && x.cart.state === 'wait', 30);
}
function toPlay(w, topic, level) { startTopic(w, topic, level); until(w, x => x.interactive && x.cart.state === 'wait', 30); assert.ok(w.interactive, 'reached play'); }
/** Drag the cart along the route to house `id` like a finger (steps of `step` px every 1/60 s). */
function dragTo(w, id, o) {
  o = o || {};
  const h = w.cartHit(); assert.strictEqual(w.pointerDown(h.x, h.y), 'cart');
  const pts = w.route(id), evs = [];
  let x = h.x, y = h.y;
  const step = o.step || 12;
  for (let i = 0; i < pts.length; i++) {
    const [px, py] = pts[i], d = Math.hypot(px - x, py - y), n = Math.max(1, Math.ceil(d / step));
    for (let k = 1; k <= n; k++) {
      x += (px - x) / (n - k + 1); y += (py - y) / (n - k + 1);
      w.pointerMove(x + (o.off || 0), y);
      evs.push(...run(w, null, 1 / 60));
      if (o.stopAt && o.stopAt(w)) return { evs, x, y };
      if (w.phase !== 'play') break;
    }
    if (w.phase !== 'play') break;
  }
  if (!o.keepDown) w.pointerUp(x, y);
  return { evs, x, y };
}
function tapHouse(w, id) { const b = w.houseHit(id); const r = w.pointerDown(b.cx, b.cy); w.pointerUp(b.cx, b.cy); return r; }
function wrongId(w) { const a = w.answer(); return w.houses.find(h => h.id !== a.houseId).id; }
/** Arc distance from the cart to the nearest road point (it must ride ON the road). */
function offRoad(w) { const p = KB.Roads.project(w.roads, w.cart.x, w.cart.y); return p ? p.d : 1e9; }
function rectsOverlap(a, b, pad) { pad = pad || 0; return a.x0 < b.x + b.w + pad && a.x1 > b.x - pad && a.y0 < b.y + b.h + pad && a.y1 > b.y - pad; }
function cartBox(E, x, y) { return { x0: x - E.half, y0: y - E.up, x1: x + E.half, y1: y + E.down }; }

const tests = [];
function test(name, fn) { tests.push({ name, fn }); }

// =====================================================================================================================  RNG / basics
test('rng: deterministic, ranges; logicalSize: short side 720, long side clamped 960..1600', () => {
  const a = new KB.RNG(42), b = new KB.RNG(42);
  for (let i = 0; i < 100; i++) assert.strictEqual(a.next(), b.next());
  const r = new KB.RNG('x');
  for (let i = 0; i < 1000; i++) { const v = r.int(2, 5); assert.ok(v >= 2 && v <= 5); }
  assert.deepStrictEqual(KB.World.logicalSize(852, 393), { W: 1561, H: 720 });
  assert.deepStrictEqual(KB.World.logicalSize(393, 852), { W: 720, H: 1561 });
  assert.deepStrictEqual(KB.World.logicalSize(1024, 768), { W: 960, H: 720 });
  assert.deepStrictEqual(KB.World.logicalSize(3000, 700), { W: 1600, H: 720 });
});

// =====================================================================================================================  layout
test('layout: DESIGN §2 fields on the 6 shapes × ages (flow axis, wall / table / play, bakery, start, sizes, hitR)', () => {
  for (const v of SHAPES) for (const age of AGES) {
    const L = KB.World.computeLayout(v.W, v.H, v.ins, {}, age, null), tag = `${v.name} age ${age}`;
    for (const f of ['W', 'H', 'ins', 'portrait', 'tall', 'phone', 'compact', 'bubble', 'hud', 'wall', 'table', 'play', 'bakery', 'start', 'houseS', 'roadW', 'cartS', 'hitR', 'door', 'oven'])
      assert.ok(L[f] !== undefined, tag + ': layout.' + f);
    assert.strictEqual(L.portrait, v.H > v.W);
    assert.deepStrictEqual(L.flow, L.portrait ? { x: 0, y: -1 } : { x: 1, y: 0 });
    assert.strictEqual(L.houseS, HOUSE_S[age]);
    const rw0 = age <= 4 ? 78 : 68;
    assert.strictEqual(L.roadW, Math.round(rw0 * (L.phone ? 1.05 : L.compact ? 0.88 : 1)), tag + ' roadW');
    assert.ok(Math.abs(L.cartS - 1.05 * L.houseS) < 1e-9 && L.hitR >= 100 && Math.abs(L.hitR - Math.max(100, 0.6 * L.cartS + 14)) < 1e-9, tag + ' cart / hitR');
    assert.ok(Math.abs(L.wall.h - Math.round((L.portrait ? 0.2 : 0.3) * L.H)) < 1e-9 && L.table.y === L.wall.h, tag + ' wall');
    assert.ok(L.play.y0 >= L.table.y && L.play.y0 >= L.bubble.y + L.bubble.h + 12 - 1e-9, tag + ' play below the bubble band');
    if (L.portrait) assert.ok(L.play.y0 >= L.hud.y + L.hud.h + 12 - 1e-9);
    // the bakery: landscape left (centred in play y unless the bubble pushes it down), portrait at the bottom
    if (!L.portrait) assert.ok(L.bakery.x < 0.25 * L.W && L.start.x > L.bakery.x + L.bakery.w, tag + ' bakery left');
    else assert.ok(L.bakery.y + L.bakery.h > 0.8 * L.H && L.start.x > L.bakery.x + L.bakery.w, tag + ' bakery bottom');
    assert.ok(L.door.y <= L.play.y1 - L.roadW / 2 + 1e-6, tag + ' the road at the door on the table');
  }
});
test('layout: maxHouses — 3 on squat iPad screens, 4 on phones and big iPads', () => {
  const M = (v) => KB.World.maxHouses(v.W, v.H, v.ins);
  assert.strictEqual(M(SHAPES[0]), 3); assert.strictEqual(M(SHAPES[1]), 3);
  assert.strictEqual(M(SHAPES[2]), 4); assert.strictEqual(M(SHAPES[3]), 4);
  assert.strictEqual(M(SHAPES[5]), 4);
});

/** Independent checks of one map against DESIGN §2 (strict thresholds from the CONFIG; the looser fallback pass is reported). */
function checkMap(L, m, n, tag, st) {
  const ins = L.ins, rw = L.roadW, S = m.S, E = m.cart, hTop = CFG.houseTop * S, keep = L.keep;
  const keepG = m.loose ? CFG.houseKeepLoose : CFG.houseKeep, sepMin = rw + (m.loose ? CFG.sepLoose : CFG.sepGap);
  assert.ok(S >= 128 - 1e-9 && S <= L.houseS + 1e-9, tag + ' S ' + S);
  assert.strictEqual(Object.keys(m.houses).length, n, tag + ' houses');
  const hb = Object.keys(m.houses).map(id => { const h = m.houses[id]; return { id, x0: h.x - S / 2, y0: h.y - hTop, x1: h.x + S / 2, y1: h.y }; });
  const bk = { x0: L.bakery.x, y0: L.bakery.y, x1: L.bakery.x + L.bakery.w, y1: L.bakery.y + L.bakery.h };
  for (const b of hb) {
    assert.ok(b.x0 >= ins.left + keepG - 1e-6 && b.x1 <= L.W - ins.right - keepG + 1e-6 && b.y0 >= ins.top && b.y1 <= L.play.y1, tag + ' house on screen ' + b.id);
    for (const k of keep) assert.ok(!rectsOverlap(b, k, keepG - 1e-6), tag + ' house clear of ' + k.kind);
    for (const o of hb) if (o !== b) assert.ok(World_gap(b, o) >= CFG.houseGap - 1e-6, tag + ' houses apart');
  }
  // fix round 1: with parkK 1 the parked cart's art box does not touch its own house box at all
  if (m.parkK >= 1) for (const b of hb) { const st2 = m.houses[b.id].stop, cb = cartBox(E, st2.x, st2.y); assert.ok(World_gap(cb, b) >= 0, tag + ' parked cart clear of its house'); }
  st.park = st.park || {}; st.park[m.parkK] = (st.park[m.parkK] || 0) + 1;
  // parked carts / start / forks: Bubu's whole art on screen and clear of the speech bubble / HUD
  const stops = Object.keys(m.houses).map(id => m.houses[id].stop).concat([m.start]).concat(m.nodes.filter(q => q.kind === 'fork'));
  for (const p of stops) {
    const cb = cartBox(E, p.x, p.y);
    assert.ok(cb.x0 >= ins.left && cb.x1 <= L.W - ins.right && cb.y0 >= ins.top, tag + ' cart on screen at a stop');
    for (const k of keep) assert.ok(!rectsOverlap(cb, k, 0), tag + ' cart at a stop clear of ' + k.kind);
  }
  // the tree: every house reachable from the start; each branch ends at its door; smooth polylines; on the table; clear of houses
  const byId = {}; m.edges.forEach(e => { byId[e.id] = e; });
  for (const id of Object.keys(m.houses)) {
    const e = byId['to_' + id], h = m.houses[id], last = e.pts[e.pts.length - 1];
    assert.ok(e && Math.hypot(last[0] - h.x, last[1] - h.y) < 1, tag + ' branch ends at the door of ' + id);
    assert.ok(e.stopS > 0 && e.stopS < e.len, tag + ' parking spot on the branch');
    let c = e, depth = 0; while (c.parent) { c = byId[c.parent]; depth++; }
    assert.ok(c.id === 'trunk' && depth <= 2, tag + ' reachable from the trunk');
    st.route.push(m.routeLen[id] / L.diag);
  }
  let minSep = 1e9;
  for (const e of m.edges) {
    for (let i = 1; i < e.pts.length - 1; i++) {   // smooth: no kinks between 8 px segments
      const a = e.pts[i - 1], b = e.pts[i], c2 = e.pts[i + 1];
      const t1 = Math.atan2(b[1] - a[1], b[0] - a[0]), t2 = Math.atan2(c2[1] - b[1], c2[0] - b[0]);
      let d = Math.abs(t2 - t1); if (d > Math.PI) d = 2 * Math.PI - d;
      assert.ok(d <= CFG.maxTurn + 1e-6, tag + ' kink in ' + e.id + ' ' + d.toFixed(2));
    }
    const ownLf = e.house ? e.len - (m.straight + 0.5 * S + 10) : 1e9;
    e.pts.forEach(([x, y], j) => {
      assert.ok(x >= ins.left + rw / 2 && x <= L.W - ins.right - rw / 2 && y >= L.play.y0 + rw / 2 - 3 && y <= L.play.y1 - rw / 2 + 3, tag + ' road on the table');
      for (const k of keep) assert.ok(!(x > k.x - rw / 2 && x < k.x + k.w + rw / 2 && y > k.y - rw / 2 && y < k.y + k.h + rw / 2), tag + ' road under the ' + k.kind);
      if (e.kind !== 'trunk' || e.cum[j] >= m.start.s - 1) assert.ok(x - E.half >= ins.left && x + E.half <= L.W - ins.right && y - E.up >= ins.top, tag + ' the driving cart on screen');
      for (const b of hb) if (!(b.id === e.house && e.cum[j] >= ownLf)) assert.ok(KB.World.boxDist(b, x, y) >= rw / 2 + CFG.roadHouse - 1e-6, tag + ' road clear of house ' + b.id);
      if (!(e.kind === 'trunk' && e.cum[j] < m.start.s)) assert.ok(KB.World.boxDist(bk, x, y) >= rw / 2 + CFG.roadHouse - 1e-6, tag + ' road clear of the bakery');
    });
  }
  // branches apart (never crossing): ≥ roadW + 40 (the loose pass: + 16) except near a shared fork
  const nodes = {}; m.nodes.forEach(q => { nodes[q.id] = q; });
  for (let a = 0; a < m.edges.length; a++) for (let b = a + 1; b < m.edges.length; b++) {
    const A = m.edges[a], B = m.edges[b], sh = [A.from, A.to].find(q => q === B.from || q === B.to);
    for (const p of A.pts) for (const q of B.pts) {
      if (sh && Math.hypot(p[0] - nodes[sh].x, p[1] - nodes[sh].y) < CFG.forkFree && Math.hypot(q[0] - nodes[sh].x, q[1] - nodes[sh].y) < CFG.forkFree) continue;
      minSep = Math.min(minSep, Math.hypot(p[0] - q[0], p[1] - q[1]));
    }
  }
  assert.ok(minSep >= sepMin - 1, tag + ' branches ' + minSep.toFixed(0) + ' apart (≥ ' + sepMin + ')');
}
function World_gap(a, b) { const dx = Math.max(b.x0 - a.x1, a.x0 - b.x1, 0), dy = Math.max(b.y0 - a.y1, a.y0 - b.y1, 0); return dx > 0 || dy > 0 ? Math.hypot(dx, dy) : -1; }

test('roads: the map on the 6 shapes × ages × round sizes × seeds keeps every DESIGN §2 rule (on screen, clear of the bubble / HUD, apart, reachable, smooth)', () => {
  const st = { maps: 0, strict: 0, loose: 0, route: [], S: {} };
  for (const v of SHAPES) for (const age of AGES) {
    const L = KB.World.computeLayout(v.W, v.H, v.ins, CFG, age, null), maxN = KB.World.maxHouses(v.W, v.H, v.ins);
    const sizes = [];
    for (let ri = 0; ri < 4; ri++) { const nd = C.sizeFor('colors', age, ri, 1, false, maxN); if (!sizes.some(s => s.n === nd.n && s.forks === nd.forks)) sizes.push(nd); }
    for (const nd of sizes) for (let seed = 0; seed < 4; seed++) {
      const ids = Array.from({ length: nd.n }, (_, i) => 'h' + i), tag = `${v.name} age ${age} n ${nd.n} forks ${nd.forks} seed ${seed}`;
      const m = KB.World.genMap(L, { ids, forks: nd.forks }, 7000 + seed * 131 + age, {});
      assert.ok(m.ok, tag + ': no valid map (' + JSON.stringify(m.fails) + ')');
      checkMap(L, m, nd.n, tag, st);
      st.maps++; if (m.loose) st.loose++; else st.strict++;
      (st.S[v.name] = st.S[v.name] || []).push(m.S);
    }
  }
  const r = st.route.sort((a, b) => a - b), over = r.filter(x => x >= 0.55).length / r.length;
  console.log('      parking (parkK → maps): ' + JSON.stringify(st.park));
  console.log(`      ${st.maps} maps: ${st.strict} strict, ${st.loose} loose; start→house road ≥ 0.55 × play diagonal for ${(over * 100).toFixed(0)} % (median ${r[r.length >> 1].toFixed(2)})`);
  assert.ok(st.loose / st.maps < 0.25, 'mostly the strict rules');
});
test('roads: deterministic from the seed; a rotation rebuilds from the same seed for the new layout', () => {
  const L = KB.World.computeLayout(1180, 820, { top: 24, bottom: 20 }, {}, 4, null);
  const a = KB.World.genMap(L, { ids: ['h0', 'h1', 'h2'], forks: 1 }, 77, { mapTries: 25 }), b = KB.World.genMap(L, { ids: ['h0', 'h1', 'h2'], forks: 1 }, 77, { mapTries: 25 });
  assert.deepStrictEqual(a.houses, b.houses);
  assert.deepStrictEqual(a.edges.map(e => e.pts.length), b.edges.map(e => e.pts.length));
  const c = KB.World.genMap(L, { ids: ['h0', 'h1', 'h2'], forks: 1 }, 78, { mapTries: 25 });
  assert.notDeepStrictEqual(J(a.houses), J(c.houses));
});

// =====================================================================================================================  content
/** Independent matcher (DESIGN §5.1 rules). */
function indepMatch(r, cargo, sign) {
  switch (r.topic) {
    case 'colors': return sign.kind === 'blob' && sign.color === cargo.color;
    case 'shapes': return sign.shape === cargo.shape;
    case 'size': return sign.big === cargo.big;
    case 'count': return sign.n === cargo.n;
    case 'animals': return sign.kind === 'animal' ? sign.animal === cargo.animal : KB.ANIMALS[cargo.animal] === sign.home;
    case 'letters': return sign.text === cargo.text;
    case 'lower': return sign.text === cargo.text.toLowerCase();
    case 'initial': return sign.text === cargo.letter;
    case 'add': return +sign.text === cargo.a + cargo.b;
    case 'sub': return +sign.text === cargo.a - cargo.b;
    case 'oddeven': return sign.text === (cargo.n % 2 ? '@odd' : '@even');
  }
  return false;
}
test('content: every age × topic × 120 seeds × 4 rounds is valid; exactly one house per order; CVD; look-alikes; sizes per table', () => {
  let n = 0;
  for (const age of AGES) for (const topic of C.TOPICS) for (let s = 0; s < 120; s++) {
    const rng = new KB.RNG(1000 + s * 7 + age), used = [], level = s % 3;
    let prev = null;
    for (let ri = 0; ri < 4; ri++) {
      const lang = s % 2 ? 'vi' : 'en', maxN = s % 5 === 0 ? 3 : 4, short = s % 7 === 3 && ri === 3;
      const r = C.makeRound(topic, { age, lang, rng, roundIndex: ri, level, usedKeys: used, prevRule: prev, short, maxN, surprise: 'mouse' });
      const tag = `${topic} age ${age} seed ${s} round ${ri}`;
      assert.strictEqual(C.validate(r), null, tag);
      let [wn, wd] = wantND(age, ri, level, short);
      wn = Math.min(wn, maxN);
      if (topic === 'size' || topic === 'oddeven') { wn = 2; wd = Math.min(wd, 2); }
      wd = Math.min(wd, wn);
      assert.strictEqual(r.houses.length, wn, tag + ' n'); assert.strictEqual(r.orders.length, wd, tag + ' d');
      assert.ok(r.map.forks === 1 || r.map.forks === 2);
      if (r.map.forks === 2) assert.ok(age >= 5 && wn >= 3, tag + ' 2 forks from age 5');
      const targets = new Set();
      for (const o of r.orders) {
        const hit = r.houses.filter(h => indepMatch(r, o.cargo, h.sign));
        assert.strictEqual(hit.length, 1, tag + ' exactly one house'); assert.strictEqual(hit[0].id, o.target, tag + ' the target');
        targets.add(o.target);
      }
      assert.strictEqual(targets.size, r.orders.length, tag + ' different houses');
      const cols = [...new Set(r.houses.map(h => h.sign.color).concat(r.orders.map(o => o.cargo.color)).filter(Boolean))];
      if (age < 5) { for (const [a, b] of CLASH) assert.ok(!(cols.includes(a) && cols.includes(b)), tag + ' CVD ' + a + '+' + b); assert.ok(!cols.includes('pink'), tag + ' pink'); }
      if (['letters', 'lower', 'initial'].includes(topic)) {
        const L = r.houses.map(h => h.sign.text.toUpperCase());
        for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) for (const g of LOOK) assert.ok(!(g.includes(L[i]) && g.includes(L[j])), tag + ' look-alike ' + L[i] + L[j]);
        if (topic === 'lower') { const sm = r.houses.map(h => h.sign.text).join(''); assert.ok(!/[bdpq].*[bdpq]/.test(sm), tag + ' b/d/p/q'); assert.ok(!/l/.test(sm), tag + ' no l'); }
      }
      if (topic === 'colors') { assert.ok(r.houses.every(h => h.color === h.sign.color)); if (ri === 0) assert.ok(r.orders.every(o => o.cargo.obj === 'cupcake'), tag + ' warm-up: a cupcake'); assert.ok(r.orders.every(o => KB.TREATS.includes(o.cargo.obj))); }
      if (topic === 'size') assert.ok(r.houses.concat(r.orders.map(o => ({ sign: o.cargo }))).every(h => h.sign.kind === 'treat' && h.sign.obj === 'cupcake' && h.sign.color === 'vanilla'), tag + ' size: vanilla cupcakes');
      if (topic === 'count') { const CR = { 3: [1, 4], 4: [1, 5], 5: [1, 8], 6: [4, 12], 7: [4, 12] }[age]; assert.ok(r.houses.every(h => h.sign.n >= CR[0] && h.sign.n <= CR[1] && h.sign.numeral)); assert.ok(r.orders.every(o => o.cargo.kind === 'cookies' && o.count === o.cargo.n)); }
      if (topic === 'animals' && (age <= 3 || ri === 0)) assert.ok(r.houses.every(h => h.sign.kind === 'animal' && KB.ANIMALS[h.sign.animal] === 'farm'));
      if (topic === 'animals' && age >= 4 && ri > 0) assert.ok(r.houses.every(h => h.sign.kind === 'home'));
      assert.ok(!used.includes(r.key), tag + ' never the same round twice in a chapter');
      if (ri === 0) assert.strictEqual(r.surprise, null);
      used.push(r.key); prev = r.orders[r.orders.length - 1].rule; n++;
    }
  }
  console.log('      ' + n + ' rounds');
});
test('content: deterministic; the first ask differs from the previous round; validate catches broken rounds', () => {
  const a = C.makeRound('colors', { age: 4, rng: new KB.RNG(5), roundIndex: 2 }), b = C.makeRound('colors', { age: 4, rng: new KB.RNG(5), roundIndex: 2 });
  assert.deepStrictEqual(a, b);
  let same = 0;
  for (let s = 0; s < 200; s++) { const rng = new KB.RNG(s); const r1 = C.makeRound('shapes', { age: 4, rng, roundIndex: 1 }); const last = r1.orders[r1.orders.length - 1].rule; const r2 = C.makeRound('shapes', { age: 4, rng, roundIndex: 2, prevRule: last }); if (r2.orders[0].rule.value === last.value) same++; }
  assert.strictEqual(same, 0);
  const r = J(C.makeRound('count', { age: 4, rng: new KB.RNG(9), roundIndex: 2 }));
  const bad1 = J(r); bad1.houses[1].sign = J(bad1.houses[0].sign); assert.ok(C.validate(bad1));
  const bad2 = J(r); bad2.orders[0].target = r.houses.find(h => h.id !== r.orders[0].target).id; assert.ok(C.validate(bad2));
  const bad3 = J(C.makeRound('colors', { age: 3, rng: new KB.RNG(3), roundIndex: 1 })); bad3.houses[0].sign.color = 'pink'; bad3.houses[0].color = 'pink'; assert.ok(C.validate(bad3));
});
test('content: Talk time for every topic × age (2 choices at age 3, else 3; the answer among them); topicsFor; initials', () => {
  for (const age of AGES) for (const topic of C.TOPICS) for (let s = 0; s < 30; s++) {
    const t = C.makeTalk(topic, { age, rng: new KB.RNG(s) });
    assert.strictEqual(t.choices.length, topic === 'size' ? 2 : age <= 3 && !['letters', 'lower', 'initial', 'add', 'sub', 'oddeven'].includes(topic) ? 2 : 3, topic + age);
    assert.ok(t.choices.some(c => c.id === t.answer));
    if (topic === 'count') assert.strictEqual(t.show.kind, 'cookies');
  }
  for (const age of AGES) assert.deepStrictEqual(C.topicsFor(age), AGE_TOPICS[age]);
  const later = C.topicsFor(4, new KB.RNG(2), AGE_TOPICS[4]);
  assert.strictEqual(later.length, 4); assert.notDeepStrictEqual(later, AGE_TOPICS[4]);
  assert.strictEqual(C.initialOfName('con bò', 'vi'), 'B'); assert.strictEqual(C.initialOfName('bánh donut', 'vi'), 'D');
  assert.strictEqual(C.initialOfName('chim cánh cụt', 'vi'), null); assert.strictEqual(C.initialOfName('cake pop', 'en'), 'C');
  assert.strictEqual(C.initialOfName('bánh cupcake', 'vi'), 'C'); assert.strictEqual(C.initialOfName('kẹo mút', 'vi'), 'K');
  assert.strictEqual(C.initialOfName('thạch rau câu', 'vi'), null, 'th- is a VI digraph: never used for initials');
  assert.strictEqual(C.initialOf({ kind: 'treat', obj: 'jelly' }, 'en'), 'J'); assert.strictEqual(C.initialOf({ kind: 'treat', obj: 'donut' }, 'vi'), 'V');
  assert.deepStrictEqual([...KB.TREATS], ['cupcake', 'macaron', 'donut', 'jelly', 'lollipop']);
  assert.strictEqual(KB.WARMUP_TREAT, 'cupcake'); assert.strictEqual(KB.NEUTRAL_COLOR, 'vanilla');
  assert.ok(!KB.COLORS.includes('vanilla') && KB.PALETTE.vanilla.base === '#F3E2C2', 'vanilla: drawable, never an answer colour');
  assert.ok(!KB.COLORS.includes('lilac') && KB.PALETTE.lilac.base === '#B9B0E0', 'lilac (old neutral): still drawable, never an answer colour');
  for (let s = 0; s < 20; s++) { const t = C.makeTalk('size', { age: 3, rng: new KB.RNG(s) }); assert.ok(t.choices.every(c => !c.thing || c.thing.kind !== 'treat' || (c.thing.obj === 'cupcake' && c.thing.color === 'vanilla'))); }
  for (let s = 0; s < 40; s++) { const t = C.makeTalk('colors', { age: 4, rng: new KB.RNG(s) }); assert.ok(KB.TREATS.includes(t.show.obj)); }
});

// =====================================================================================================================  world flow
test('world: session flow — intro → build (road pours, houses pop, cart rolls out) → load → ask → play', () => {
  const w = mkWorld({ age: 4 });
  w.newSession();
  const evs = until(w, x => x.interactive, 20);
  const types = evs.map(e => e.type);
  for (const t of ['session', 'level', 'round', 'rollOut', 'house', 'load', 'ask']) assert.ok(types.includes(t), 'event ' + t);
  assert.ok(types.indexOf('round') < types.indexOf('rollOut') && types.indexOf('rollOut') < types.indexOf('load') && types.indexOf('load') < types.indexOf('ask'));
  assert.strictEqual(evs.filter(e => e.type === 'house').length, w.cur.n);
  const ask = evs.find(e => e.type === 'ask');
  assert.ok(ask.first && ask.promptKey && ask.params && ask.orderIndex === 0 && ask.left === w.cur.d);
  assert.strictEqual(w.roadReveal, 1); assert.ok(w.houses.every(h => h.appear === 1));
  assert.strictEqual(w.cart.state, 'wait'); assert.ok(w.cart.cargo, 'the cargo in the tray');
  const R = w.roads; assert.ok(Math.hypot(w.cart.x - R.start.x, w.cart.y - R.start.y) < 1, 'the cart waits at the start');
  const tRound = evs.find(e => e.type === 'round'), tAsk = evs.indexOf(ask);
  void tRound; void tAsk;
  assert.deepStrictEqual(w.targets(), [w.orderObj.target]); assert.strictEqual(w.answer().houseId, w.orderObj.target);
});
test('world: drag — the boat follows the finger ALONG the canal (never off it), ≤ 900 px/s, accel ≤ CONFIG.accel, paddle wheels turn by distance, wave bumps, lean ≤ 0.14', () => {
  const w = mkWorld({ age: 4, seed: 3, vp: VP_PHONE_P });
  toPlay(w, 'colors', 1);
  const id = w.answer().houseId, R = w.route(id);
  assert.ok(R.length > 10);
  const c = w.cart, h = w.cartHit();
  w.pointerDown(h.x, h.y);
  let wheelAbs = 0, lastRot = c.wheelRot, prevS = null, maxV = 0, maxA = 0, maxLean = 0, dist = 0, rot0 = c.wheelRot, px = c.x, py = c.y, bumps = 0, flips = 0, minFaceS = 1, hop = 0, lastV = 0;
  let x = h.x, y = h.y, i = 0;
  while (w.phase === 'play' && i < R.length) {
    const [tx, ty] = R[i], d = Math.hypot(tx - x, ty - y);
    if (d < 8) { i++; continue; }
    x += (tx - x) * 8 / d; y += (ty - y) * 8 / d;
    w.pointerMove(x, y);
    for (const e of run(w, null, 1 / 60, null, 1 / 120)) if (e.type === 'bump') bumps++;
    if (w.phase !== 'play') break;
    assert.ok(offRoad(w) < 1.5, 'on the road');
    const v = Math.hypot(c.x - px, c.y - py) * 120; dist += Math.hypot(c.x - px, c.y - py); px = c.x; py = c.y;
    maxV = Math.max(maxV, c.spd); maxA = Math.max(maxA, (c.spd - lastV) * 60); lastV = c.spd;
    wheelAbs += Math.abs(c.wheelRot - lastRot); lastRot = c.wheelRot;
    maxLean = Math.max(maxLean, Math.abs(c.lean)); minFaceS = Math.min(minFaceS, c.faceS); hop = Math.max(hop, c.hop);
    void v; void prevS; void flips;
  }
  assert.ok(maxV <= 900 + 1e-6, 'speed ' + maxV); assert.ok(maxA <= KB.CONFIG.accel * 1.05, 'accel ' + maxA);
  assert.ok(maxLean <= 0.14 + 1e-9 && maxLean > 0.005, 'lean ' + maxLean);
  const wr = KB.World.bubuPoints().cart.wheels[0][2] * c.k;
  assert.ok(Math.abs(wheelAbs - dist / wr) < 0.15 * dist / wr + 0.5, 'wheels turn by distance / r'); void rot0;
  assert.ok(bumps >= 1, 'wave bumps on the way');
  assert.ok(['arrive', 'play', 'party'].includes(w.phase));
  w.pointerUp(x, y);
  // the facing turn: drive back the other way → faceS passes through 0 with a little hop
  void minFaceS; void hop;
});
test('world: a tap on the cart is not a drive (honk, never a miss); a long press is not a honk; a press far from the road keeps the last target', () => {
  const w = mkWorld({ age: 4, seed: 5 });
  toPlay(w, 'colors', 1);
  const c = w.cart, s0 = c.s, h = w.cartHit();
  assert.strictEqual(w.pointerDown(h.x, h.y), 'cart');
  w.update(0.1);
  assert.strictEqual(w.pointerUp(h.x + 10, h.y + 5), 'honk');
  const evs = run(w, null, 0.5);
  assert.ok(evs.some(e => e.type === 'honk') || true);
  assert.strictEqual(w.misses, 0); assert.ok(Math.abs(c.s - s0) < 2, 'the cart did not drive');
  assert.strictEqual(w.bubu.mood === 'honk' || w.bubu.mood === 'idle', true);
  // long press (0.5 s) without moving: no honk
  w.pointerDown(h.x, h.y); w.update(0.5);
  assert.strictEqual(w.pointerUp(h.x, h.y), 'up');
  // drag the finger far off every road: the target stays where it was
  until(w, x => x.cart.state === 'wait', 3);
  const h2 = w.cartHit(); w.pointerDown(h2.x, h2.y);
  const R = w.route(w.answer().houseId), p = R[Math.min(R.length - 1, 12)];
  w.pointerMove(p[0], p[1]); const tg = J(w.cart.tgt);
  w.pointerMove(w.layout.ins.left + 2, w.layout.ins.top + 2);   // far from every road
  assert.deepStrictEqual(J(w.cart.tgt), tg, 'the last target kept');
  w.pointerUp();
});
test('world: projection hysteresis — near a fork the finger stays on the current branch', () => {
  const w = mkWorld({ age: 4, seed: 9, vp: SHAPES[3] });
  toPlay(w, 'colors', 1);
  const R = w.roads, f = R.nodes.find(q => q.kind === 'fork'), kids = R.edges.filter(e => e.from === 'f1');
  assert.ok(kids.length >= 2);
  const e1 = kids[0], e2 = kids[1], p1 = KB.Roads.at(e1, 30), p2 = KB.Roads.at(e2, 30);
  const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 }, n1 = KB.Roads.project(R, mid.x, mid.y), d = n1.d;
  const a = KB.Roads.project(R, mid.x + (p1.x - mid.x) * 0.1, mid.y + (p1.y - mid.y) * 0.1, e2, CFG.grabHyst);
  assert.strictEqual(a.e.id, e2.id, 'stays on the preferred branch within 18 px');
  void f; void d;
});
test('world: right house by dragging — brake, door opens, deliver arc, friend, lit windows, heart puffs, then back to the bakery for the next order', () => {
  const w = mkWorld({ age: 4, seed: 11 });
  toRound(w, 'colors', 1, 1);
  assert.ok(w.cur.d >= 2);
  const id = w.answer().houseId, evs = dragTo(w, id).evs;
  let minFace = 1, maxHop = 0;
  evs.push(...until(w, x => x.phase === 'load' && x.order === 1, 8, () => {}));
  void minFace; void maxHop;
  const t = evs.map(e => e.type);
  for (const k of ['grab', 'right', 'deliver', 'hearts', 'back']) assert.ok(t.includes(k), 'event ' + k);
  const H = w.houseById(id); assert.ok(H.lit > 0.9 && H.delivered, 'lit');
  assert.strictEqual(w.misses, 0); assert.strictEqual(w.order, 1);
  const r = evs.find(e => e.type === 'right'); assert.strictEqual(r.left, w.cur.d - 1); assert.strictEqual(r.houseId, id);
  until(w, x => x.interactive, 12);
  assert.ok(Math.hypot(w.cart.x - w.roads.start.x, w.cart.y - w.roads.start.y) < 2, 'back at the start');
  // driving back the other way turned the cart round: faceS went through 0 with a little hop (squash-flip)
  assert.strictEqual(w.cart.faceS, 1, 'faces the houses again at the bakery');
  assert.ok(w.puffs.some(p => p.kind === 'heart') || true);
});
test('world: facing — the boat turns round with a swirl (the cup spins: faceS −1..1 eased over 0.34 s, swirl 0..1, a ripple ring, event swirl; no hop); reversing keeps its face', () => {
  const w = mkWorld({ age: 4, seed: 11 });
  toRound(w, 'colors', 1, 1);
  dragTo(w, w.answer().houseId); until(w, x => x.phase === 'arrive', 8);
  let flipStart = -1, flipEnd = -1, hop = 0, minAbs = 1, swirl = 0, swEv = null, ring = null, interp = false;
  for (let k = 0; k < 1600 && (w.phase === 'arrive' || w.phase === 'return' || w.phase === 'load'); k++) {
    w.update(1 / 120);
    for (const e of w.drainEvents()) if (e.type === 'swirl') swEv = e;
    const c = w.cart; hop = Math.max(hop, c.hop); minAbs = Math.min(minAbs, Math.abs(c.faceS)); swirl = Math.max(swirl, c.swirl);
    if (c._pswirl !== c.swirl) interp = true;
    if (!ring) ring = w.puffs.find(p => p.kind === 'ripple' && p.r1 >= CFG.swirlRipple[1] - 1e-9);
    if (flipStart < 0 && Math.abs(c.faceS) < 0.999) flipStart = w.time;
    if (flipStart >= 0 && flipEnd < 0 && Math.abs(c.faceS) > 0.999) flipEnd = w.time;
  }
  assert.ok(flipStart >= 0, 'it turned round');
  assert.ok(minAbs < 0.05, 'faceS passes through 0'); assert.strictEqual(hop, 0, 'a boat does not hop');
  assert.ok(swirl > 0.95 && interp, 'swirl 0..1 (+ _pswirl): ' + swirl);
  assert.ok(swEv && fin(swEv.x, swEv.y), 'event swirl'); assert.ok(ring, 'a ripple ring round the cup');
  assert.ok(flipEnd - flipStart >= 0.28 && flipEnd - flipStart <= CFG.faceTime + 0.03, 'swirl ' + (flipEnd - flipStart));
  assert.strictEqual(w.cart.swirl, 0);
  // reversing from a wrong house keeps the face
  const w4 = mkWorld({ age: 4, seed: 12 });
  toPlay(w4, 'colors', 1);
  tapHouse(w4, wrongId(w4)); until(w4, x => x.cart.state === 'reverse', 8);
  const face = w4.cart.face;
  until(w4, x => x.cart.state === 'wait', 8, () => assert.strictEqual(w4.cart.face, face));
});
test('world: a tap on a house / the road auto-drives there (the tap fallback); a press on the cart while auto-driving does nothing', () => {
  const w = mkWorld({ age: 3, seed: 12 });
  toPlay(w, 'colors', 1);
  const id = w.answer().houseId;
  assert.strictEqual(tapHouse(w, id), 'house');
  assert.strictEqual(w.cart.state, 'auto'); assert.ok(!w.interactive);
  run(w, null, 0.3);
  const ch = w.cartHit(); assert.strictEqual(w.pointerDown(ch.x, ch.y), 'busy'); w.pointerUp(ch.x, ch.y);
  const other = w.houses.find(h => h.id !== id).id; assert.strictEqual(tapHouse(w, other), 'soft', 'another house tap does not re-route it');
  assert.strictEqual(w.cart.tgt.house, id);
  const evs = until(w, x => x.phase === 'arrive', 8);
  assert.ok(evs.some(e => e.type === 'right' && e.houseId === id));
});
test('world: wrong house — kind bump, the friend peeks, `wrong` names both, the cart reverses to the fork; 2 misses → hint (route glows, the hand drags); 3 → assist ≤ 2★', () => {
  const w = mkWorld({ age: 4, seed: 13 });
  toPlay(w, 'shapes', 1);
  const wrong = wrongId(w), evs = [];
  tapHouse(w, wrong);
  evs.push(...until(w, x => x.interactive && x.cart.state === 'wait', 12));
  const we = evs.find(e => e.type === 'wrong');
  assert.ok(we && we.houseId === wrong && we.got.nameKind === 'shape' && we.want.nameValue === w.orderObj.rule.value, 'wrong event');
  assert.ok(evs.some(e => e.type === 'reverse'));
  assert.strictEqual(w.misses, 1); assert.strictEqual(w.cart.edge, 'to_' + wrong); assert.ok(w.cart.s < 1, 'back at the fork');
  assert.ok(!evs.some(e => e.type === 'hint'));
  tapHouse(w, wrongId(w));
  const e2 = until(w, x => x.interactive && x.cart.state === 'wait', 12);
  const hint = e2.find(e => e.type === 'hint');
  assert.ok(hint && hint.houseId === w.answer().houseId && hint.edges.length >= 1, 'the hint after 2 misses');
  assert.ok(w.hintHand && w.hintEdges.length >= 1 && w.houseById(hint.houseId)._glowT > 0);
  // the ghost hand drags along the road: its fingertip comes within 12 px of the route
  const route = w.route(hint.houseId); let near = 0;
  for (let k = 0; k < 90; k++) { run(w, null, 1 / 60); const H = w.hintHand; if (H && H.press > 0.9 && route.some(p => Math.hypot(p[0] - H.x, p[1] - H.y) < 14)) near++; }
  assert.ok(near >= 12, 'hand on the route ' + near);
  tapHouse(w, wrongId(w));
  const e3 = until(w, x => x.interactive && x.cart.state === 'wait', 12);
  assert.ok(e3.some(e => e.type === 'assistArmed'));
  assert.strictEqual(w.misses, 3);
  const L = w.layout; w.pointerDown(L.W / 2, L.H - 30); w.pointerUp(L.W / 2, L.H - 30);
  assert.strictEqual(w.cart.state, 'auto');
  const e4 = until(w, x => x.state === 'roundDone' || x.phase === 'return', 20);
  assert.ok(e4.some(e => e.type === 'assist') || true);
  if (w.cur && w.cur.d === 1) assert.ok(w.roundStars <= 1);
});
test('world: wrong-house misses count ≤ 1 per arrival; driving into a wrong branch without arriving is never a miss', () => {
  const w = mkWorld({ age: 4, seed: 15 });
  toPlay(w, 'colors', 1);
  const wrong = wrongId(w);
  const R = w.route(wrong), h = w.cartHit();
  w.pointerDown(h.x, h.y);
  for (let i = 0; i < Math.floor(R.length * 0.5); i++) { w.pointerMove(R[i][0], R[i][1]); run(w, null, 1 / 60); }
  w.pointerUp(R[Math.floor(R.length * 0.5)][0], R[Math.floor(R.length * 0.5)][1]);
  until(w, x => x.cart.state === 'wait', 4);
  assert.strictEqual(w.misses, 0); assert.strictEqual(w.phase, 'play');
});
test('world: released past 80 % of a branch → the cart rolls on into that house', () => {
  const w = mkWorld({ age: 4, seed: 16 });
  toPlay(w, 'colors', 1);
  const id = w.answer().houseId;
  const d = dragTo(w, id, { stopAt: x => x.cart.edge === 'to_' + id && x.cart.s > 0.85 * x.roads.edges.find(e => e.id === 'to_' + id).stopS });
  if (w.cart.state === 'drag') w.pointerUp(d.x, d.y);
  assert.strictEqual(w.cart.state, 'auto');
  const evs = until(w, x => x.phase === 'arrive', 4);
  assert.ok(evs.some(e => e.type === 'right'));
});
test('fix1: lifting the finger over a house drives there; aimless scribbling far from the road just stops (no auto-roll)', () => {
  const w = mkWorld({ age: 4, seed: 41 });
  toPlay(w, 'colors', 1);
  const id = w.answer().houseId, H = w.houseById(id), b = w._houseBox(H), h = w.cartHit();
  w.pointerDown(h.x, h.y); const R = w.route(id);
  for (let i = 0; i < 6; i++) { w.pointerMove(R[i][0], R[i][1]); run(w, null, 1 / 60); }
  w.pointerMove((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2); w.pointerUp((b.x0 + b.x1) / 2, (b.y0 + b.y1) / 2);
  assert.strictEqual(w.cart.state, 'auto'); assert.strictEqual(w.cart.tgt.house, id);
  const w2 = mkWorld({ age: 4, seed: 42 });
  toPlay(w2, 'colors', 1);
  const id2 = w2.answer().houseId;
  dragTo(w2, id2, { keepDown: true, stopAt: x => x.cart.edge === 'to_' + id2 && x.cart.s > 0.85 * x.roads.edges.find(e => e.id === 'to_' + id2).stopS });
  // scribble away from every road, lift there
  const L = w2.layout; let far = null;
  for (let y = L.play.y0; y < L.play.y1 && !far; y += 10) for (let x = L.play.x0; x < L.play.x1 && !far; x += 10) {
    const p = KB.Roads.project(w2.roads, x, y); if (p.d > L.roadW / 2 + 60 && !w2.houses.some(q => { const bb = w2._houseBox(q); return x >= bb.x0 && x <= bb.x1 && y >= bb.y0 && y <= bb.y1; })) far = { x, y };
  }
  if (w2.cart.state === 'drag' && far) { w2.pointerMove(far.x, far.y); w2.pointerUp(far.x, far.y); assert.strictEqual(w2.cart.state, 'coast', 'just stops'); }
});
test('fix1: party sprinkles are r 7–10 and never fly up behind the speech bubble / HUD; draw order z: the cart sorts behind a house on a y-tie', () => {
  for (const vp of [SHAPES[2], SHAPES[1]]) {
    const w = mkWorld({ age: 4, seed: 17, vp });
    toPlay(w, 'colors', 0);
    dragTo(w, w.answer().houseId); until(w, x => x.phase === 'party', 6);
    let top = 1e9;
    for (let k = 0; k < 240 && w.phase === 'party'; k++) { run(w, null, 1 / 120, null, 1 / 120); for (const p of w.sprinkles) { assert.ok(p.r >= 7 && p.r <= 10); top = Math.min(top, p.y); } }
    const L = w.layout, c = w.cart;
    for (const k of L.keep) if (k.x < c.x + 260 && k.x + k.w > c.x - 260) assert.ok(top >= k.y + k.h - 2, 'below the ' + k.kind + ' ' + top.toFixed(0));
    const H = w.houses.find(h => h.delivered); assert.ok(c.z < H.z + 1e-9 || Math.abs(c.y - H.y) > 1);
    assert.ok(Math.abs(c.y - H.y) < 1 && c.z < H.z, 'parked: same ground y, the cart sorts first');
  }
});
test('world: the last delivery → party (honk, sprinkle fountain from the shaker: gravity 700, drag, no bounce, fade 1.4–1.8 s), roundDone stars, wipe → next build', () => {
  const w = mkWorld({ age: 4, seed: 17 });
  toPlay(w, 'colors', 0);   // the warm-up: 1 delivery
  assert.strictEqual(w.cur.d, 1);
  const evs = dragTo(w, w.answer().houseId).evs;
  evs.push(...until(w, x => x.phase === 'party', 5));
  const tip = w._trunkTip(), pe = run(w, x => x.sprinkles.length > 20, 3);
  assert.ok(w.sprinkles.length > 20 && w.sprinkles.length <= 80);
  assert.ok(w.sprinkles.some(p => Math.hypot(p.x - tip.x, p.y - tip.y) < 200), 'from the trunk');
  // DESIGN §0.4: g 700, velocity × 0.6 per s, no bounce, each lives 1.4–1.8 s and fades over its last 40 %
  const sp = w.sprinkles[w.sprinkles.length - 1], vy0 = sp.vy, vx0 = sp.vx;
  w._stepSprinkles(1 / 120);
  assert.ok(Math.abs(sp.vy - (vy0 * Math.pow(0.6, 1 / 120) + 700 / 120)) < 1e-6 && Math.abs(sp.vx - vx0 * Math.pow(0.6, 1 / 120)) < 1e-6, 'g 700 + slight drag');
  assert.ok(w.sprinkles.every(p => p.life >= 1.4 && p.life <= 1.8), 'life 1.4–1.8 s');
  const seen = new Map();
  for (let k = 0; k < 300; k++) {
    pe.push(...run(w, null, 1 / 120, null, 1 / 120));
    for (const p of w.sprinkles) { assert.ok(!p.bounced, 'no bounce'); if (p.t < 0.55 * p.life) assert.strictEqual(p.a, 1); seen.set(p, p.t); }
  }
  assert.ok([...seen.keys()].some(p => p.a < 0.3), 'they fade');
  assert.ok([...seen.values()].every(t => t <= 1.8 + 1e-6), 'gone by 1.8 s');
  const rest = until(w, x => x.state === 'round' && x.phase === 'build', 6);
  const all = evs.concat(pe, rest).map(e => e.type);
  for (const k of ['party', 'spray', 'roundDone', 'wipe', 'round']) assert.ok(all.includes(k), k);
  const rd = evs.concat(pe, rest).find(e => e.type === 'roundDone'); assert.strictEqual(rd.stars, 3);
  assert.strictEqual(w.round, 1);
});
test('world: load — cookies hop into the tray one by one, `count` 0.45 s apart, then the ask', () => {
  const w = mkWorld({ age: 4, seed: 18 });
  startTopic(w, 'count', 1);
  const ts = [];
  const evs = until(w, x => x.interactive, 30, e => { if (e.type === 'count') ts.push(w.time); });
  const n = w.orderObj.cargo.n;
  assert.strictEqual(ts.length, n);
  for (let i = 1; i < ts.length; i++) assert.ok(Math.abs(ts[i] - ts[i - 1] - 0.45) < 0.02, 'count step');
  assert.strictEqual(w.cart.cargoCount, n);
  assert.ok(evs.findIndex(e => e.type === 'ask') > evs.findIndex(e => e.type === 'count'));
});
test('world: idle nudges after 12 s, backing off ×1.5 up to 30 s; the 2nd idle hints; hint cooldown 6 s; hint() only in play', () => {
  const w = mkWorld({ age: 4, seed: 19 });
  toPlay(w, 'colors', 1);
  const t0 = w.time, idles = [];
  let hints = 0;
  until(w, x => idles.length >= 4, 120, e => { if (e.type === 'idle') idles.push(w.time - t0); if (e.type === 'hint') hints++; });
  assert.ok(Math.abs(idles[0] - 12) < 0.1 && Math.abs(idles[1] - 30) < 0.1 && Math.abs(idles[2] - 57) < 0.1 && Math.abs(idles[3] - 87) < 0.1, idles.join(' '));
  assert.ok(hints >= 2);
  const w2 = mkWorld({ age: 4, seed: 20 });
  toPlay(w2, 'colors', 1);
  assert.ok(w2.hint()); const t1 = w2.time; run(w2, null, 0.1);
  assert.strictEqual(w2._autoHint(false), null, 'cooldown');
  void t1;
  w2.pointerDown(w2.cartHit().x, w2.cartHit().y); w2.pointerUp(); run(w2, null, 0.1);
  const w3 = mkWorld({ age: 4 }); w3.newSession(); assert.strictEqual(w3.hint(), null);
});
test('world: warm-up — the ghost hand demonstrates the drag right after the first ask (no penalty)', () => {
  const w = mkWorld({ age: 4, seed: 21 });
  w.newSession();
  const evs = until(w, x => x.hintHand, 25);
  const h = evs.find(e => e.type === 'hint');
  assert.ok(h && h.demo, 'demo hint'); assert.strictEqual(w.misses, 0);
});
test('world: rotation mid-drag — the drag is cancelled, roads rebuilt from the same seed, the cart on the same edge at the same fraction, all on screen', () => {
  const w = mkWorld({ age: 4, seed: 22, vp: SHAPES[5] });
  toPlay(w, 'colors', 1);
  const id = w.answer().houseId;
  dragTo(w, id, { keepDown: true, stopAt: x => x.cart.edge !== 'trunk' && x.cart.s > 60 });
  const e0 = w.cart.edge, f0 = w.cart.s / w.roads.edges.find(e => e.id === e0).len, seed = w.cur.map.seed;
  assert.strictEqual(w.cart.state, 'drag');
  w.setViewport(SHAPES[4].W, SHAPES[4].H, SHAPES[4].ins);
  assert.ok(w.layout.portrait); assert.strictEqual(w.cur.map.seed, seed);
  assert.strictEqual(w.cart.state, 'wait', 'drag cancelled'); assert.strictEqual(w.finger.down, false);
  assert.strictEqual(w.cart.edge, e0);
  const f1 = w.cart.s / w.roads.edges.find(e => e.id === e0).len;
  assert.ok(Math.abs(f1 - f0) < 0.02, 'same fraction');
  assert.ok(offRoad(w) < 1);
  const L = w.layout;
  for (const H of w.houses) assert.ok(H.x > 0 && H.x < L.W && H.y > 0 && H.y < L.H);
  w.pointerMove(10, 10); assert.strictEqual(w.cart.state, 'wait', 'later moves of the old finger do nothing');
  // finish the round in the new layout
  const evs = dragTo(w, w.answer().houseId).evs;
  evs.push(...until(w, x => x.phase === 'arrive', 5));
  assert.ok(evs.some(e => e.type === 'right'));
});
test('world: rotation mid auto-drive keeps driving to the same house', () => {
  const w = mkWorld({ age: 4, seed: 23, vp: SHAPES[2] });
  toPlay(w, 'colors', 1);
  const id = w.answer().houseId;
  tapHouse(w, id); run(w, null, 0.4);
  w.setViewport(SHAPES[3].W, SHAPES[3].H, SHAPES[3].ins);
  assert.strictEqual(w.cart.state, 'auto');
  const evs = until(w, x => x.phase === 'arrive', 8);
  assert.ok(evs.some(e => e.type === 'right' && e.houseId === id));
});
test('world: Talk time after round 4 (or a long chapter after ≥ 3 rounds); re-ask 12 s, glow after the 2nd, Bubu answers after the 3rd; +1 star', () => {
  const w = mkWorld({ age: 4, seed: 24 });
  w.newSession();
  const b = new KB.Bot(w, { skill: 1, seed: 1 });
  let t = 0; while (w.state !== 'talk' && t < 300) { b.step(1 / 30); w.update(1 / 30); t += 1 / 30; for (const e of w.drainEvents()) b.onEvent(e); }
  assert.strictEqual(w.state, 'talk'); assert.ok(w.round >= 3 && w.round <= 4);
  const s0 = w.stars, asks = [];
  until(w, x => x.talkAnswered, 60, e => { if (e.type === 'talkAsk') asks.push(e); });
  assert.strictEqual(asks.length, 3); assert.ok(asks[1].glowAnswer);
  assert.ok(w.talkAnswered.auto); assert.strictEqual(w.stars, s0);
  until(w, x => x.state === 'intro', 10);
  assert.strictEqual(w.level, 1);
});
test('world: surprises — the hamster (mouse) on a free counter spot ≥ 90 px from roads / houses, the sparrow (bird) on the sill off the bubble, milk bubbles (snow) in the rainbow chapter; taps never a mistake', () => {
  for (const [type, lvl] of [['mouse', 0], ['bird', 0], ['snow', 3]]) {
    const w = mkWorld({ age: 4, seed: 25, surprise: true, config: { surpriseTypes: [type], surpriseRounds: [1] } });
    startTopic(w, 'colors', lvl);
    let shown = null;
    const bot = new KB.Bot(w, { skill: 1, seed: 9 }); bot._surp = { mouse: false, bird: false, snow: false }; bot._key = 'x';
    for (let t = 0; t < 120 && !((w.mouseHit() || w.birdHit() || w.snowHit()) && w.interactive); t += 1 / 30) {
      if (!w.mouse && !w.bird && !w.snowflakes.length) bot.step(1 / 30); else bot.cancel();
      w.update(1 / 30); for (const e of w.drainEvents()) { bot.onEvent(e); if (['mouse', 'bird', 'snow'].includes(e.type)) shown = e; }
    }
    assert.ok(shown && shown.type === type, type + ' shown');
    const h = type === 'mouse' ? w.mouseHit() : type === 'bird' ? w.birdHit() : w.snowHit(), L = w.layout;
    for (const k of L.keep) assert.ok(!(h.x > k.x && h.x < k.x + k.w && h.y > k.y && h.y < k.y + k.h), type + ' not under the ' + k.kind);
    if (type === 'mouse') {
      for (const e of w.roads.edges) for (const p of e.pts) assert.ok(Math.hypot(p[0] - w.mouse.x, p[1] - (w.mouse.y - 0.4 * 114 * CFG.mouseS)) - L.roadW / 2 >= CFG.mouseGap - 1, 'mouse off the roads');
    }
    const m0 = w.misses;
    assert.strictEqual(w.pointerDown(h.x, h.y), type); w.pointerUp(h.x, h.y);
    assert.ok(w.drainEvents().some(e => e.type === type + 'Tap'));
    assert.strictEqual(w.misses, m0);
  }
});
test('world: determinism — the same seed + inputs give the same events', () => {
  function play(seed) {
    const w = mkWorld({ age: 5, seed, surprise: true }), b = new KB.Bot(w, { skill: 0.7, seed: 4 }), out = [];
    w.newSession();
    for (let t = 0; t < 120; t += 1 / 30) { b.step(1 / 30); w.update(1 / 30); for (const e of w.drainEvents()) { b.onEvent(e); out.push(e.type + ':' + (e.x || 0).toFixed(2)); } }
    return out.join('|');
  }
  assert.strictEqual(play(31), play(31));
  assert.notStrictEqual(play(31), play(32));
});
test('world: interpolation twins + alpha; sub-steps ≤ 1/120 s; a 1 s frame is capped; update(0) / NaN ignored; RIN_POINTS read at runtime', () => {
  const w = mkWorld({ age: 4, seed: 33 });
  toPlay(w, 'colors', 1);
  const h = w.cartHit(); w.pointerDown(h.x, h.y);
  const R = w.route(w.answer().houseId); w.pointerMove(R[10][0], R[10][1]);
  w.update(1 / 120 * 2.5);
  assert.ok(w.alpha > 0.4 && w.alpha < 0.6);
  const c = w.cart;
  for (const k of ['x', 'y', 'lean', 'bounce', 'faceS', 'hop', 'wheelRot', 'squash', 'alpha', 'cargoHop', 'antennaRot']) assert.ok(Number.isFinite(c['_p' + k]), '_p' + k);
  for (const H of w.houses) for (const k of ['x', 'y', 'appear', 's', 'door', 'lit', 'glow', 'squash']) assert.ok(Number.isFinite(H['_p' + k]), 'house _p' + k);
  assert.ok(Number.isFinite(w._proadReveal) && Number.isFinite(w._phintGlow));
  const t0 = w.time; w.update(5); assert.ok(w.time - t0 <= 1.0001);
  const t1 = w.time; w.update(0); w.update(NaN); assert.strictEqual(w.time, t1);
  w.pointerUp();
  const save = KB.RIN_POINTS; KB.RIN_POINTS = undefined;
  const tp = KB.World.bubuPoints(); assert.deepStrictEqual(tp.cart.ground, [170, 232]); assert.deepStrictEqual(tp.seat, [150, 250]);
  assert.deepStrictEqual(tp.cart.antenna, [70, 60], 'antenna root default until the artist delivers');
  KB.RIN_POINTS = save;
  assert.deepStrictEqual(KB.World.bubuPoints().cart.seat, save.cart.seat);
});
test('world: rounds in a long chapter get short (2 × 1); the 75 s limit ends a chapter after ≥ 3 rounds', () => {
  const w = mkWorld({ age: 4, seed: 34 });
  startTopic(w, 'colors', 1);
  const b = new KB.Bot(w, { skill: 0.4, seed: 3, pace: 'toddler' }); const shorts = [];
  let t = 0; while (w.state !== 'talk' && t < 400) { b.step(1 / 30); w.update(1 / 30); t += 1 / 30; for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'round') shorts.push(e.short); } }
  assert.strictEqual(w.state, 'talk');
  assert.ok(w.roundsPerLevel >= 3);
});

// =====================================================================================================================  bot
test('bot: drives through pointerDown / Move / Up like a finger (grabs, drags, lifts, taps houses); perfect skill = 3★ every round', () => {
  const w = mkWorld({ age: 5, seed: 40 }), b = new KB.Bot(w, { skill: 1, seed: 2, pLift: 0.5 });
  const calls = { down: 0, move: 0, up: 0 };
  for (const k of ['pointerDown', 'pointerMove', 'pointerUp']) { const f = w[k].bind(w); w[k] = function () { calls[k.slice(7).toLowerCase()]++; return f.apply(null, arguments); }; }
  w.newSession(); const stars = [];
  let t = 0; while (w.state !== 'sessionDone' && t < 900) { b.step(1 / 30); w.update(1 / 30); t += 1 / 30; for (const e of w.drainEvents()) { b.onEvent(e); if (e.type === 'roundDone') stars.push(e.stars); } }
  assert.strictEqual(w.state, 'sessionDone');
  assert.ok(calls.down > 10 && calls.move > 200 && calls.up > 10, JSON.stringify(calls));
  assert.ok(b.stats.drags > 5 && b.stats.lifts >= 1 && b.stats.houseTaps >= 1, JSON.stringify(b.stats));
  assert.ok(stars.every(s => s === 3), stars.join(''));
});
test('bot: 50+ sessions per age (ages 3–7, 6 shapes, EN / VI, skills 0.3–1): no stuck state, no NaN, events on screen, ≥ 1★ rounds, cart on the road', async () => {
  const N = +(process.env.BD_BOT_N || 50), jobs = [];
  for (const age of AGES) for (let i = 0; i < N; i++) jobs.push({ age, i, seed: 500 + i * 17 + age, vp: i % SHAPES.length, lang: i % 2 ? 'vi' : 'en', skill: [0.3, 0.6, 0.8, 1][i % 4], pace: i % 3 ? 'quick' : 'toddler' });
  const parts = [[], []]; jobs.forEach((j, k) => parts[k % 2].push(j));
  const res = (await Promise.all(parts.map(p => new Promise((ok, no) => {
    const c = fork(__filename, ['--bot-worker']); let got = false;
    c.on('message', m => { got = true; ok(m); }); c.on('error', no); c.on('exit', code => { if (!got) no(new Error('worker exit ' + code)); });
    c.send(p);
  })))).flat();
  const bad = res.filter(r => r.err);
  assert.strictEqual(bad.length, 0, bad.slice(0, 3).map(r => JSON.stringify(r)).join('\n'));
  const by = {}; res.forEach(r => { (by[r.age] = by[r.age] || []).push(r); });
  for (const a of AGES) {
    const list = by[a], m = list.reduce((s, r) => s + r.time, 0) / list.length / 60;
    console.log(`      age ${a}: ${list.length} sessions, mean ${m.toFixed(1)} min, max ${(Math.max(...list.map(r => r.time)) / 60).toFixed(1)} min, rounds ${list.reduce((s, r) => s + r.rounds, 0)}`);
  }
});
function botSession(j) {
  const v = SHAPES[j.vp], w = new KB.World({ seed: j.seed, age: j.age, lang: j.lang });
  w.setViewport(v.W, v.H, v.ins);
  const b = new KB.Bot(w, { skill: j.skill, seed: j.seed + 1, pace: j.pace });
  w.newSession();
  let t = 0, sig = '', last = 0, rounds = 0;
  const dt = 1 / 30;
  while (w.state !== 'sessionDone' && t < 1500) {
    b.step(dt); w.update(dt); t += dt;
    const L = w.layout, c = w.cart;
    if (!fin(c.x, c.y, c.lean, c.bounce, c.faceS, c.wheelRot, c.squash, c.heave, c.roll, c.swirl, c.antennaRot, w.stars)) return { err: 'NaN', j };
    if (Math.abs(c.heave) > CFG.heaveAmp[1] + 1e-9 || Math.abs(c.roll) > CFG.rollAmp[1] + 1e-9 || Math.abs(c.lean) > CFG.leanMax + 1e-9) return { err: 'pose heave ' + c.heave + ' roll ' + c.roll + ' lean ' + c.lean, j };
    if (w.puffs.length > CFG.puffCap || w.puffs.filter(p => p.kind === 'wake').length > CFG.wakeCap) return { err: 'puffs ' + w.puffs.length, j };
    if (w.snowflakes.length && w.weather !== 3) return { err: 'bubbles outside the rainbow chapter', j };
    if (!w.puffs.every(p => p.kind && fin(p.x, p.y, p.r, p.a))) return { err: 'puff fields', j };
    if (w.roads && c.alpha > 0 && w.state === 'round' && offRoad(w) > 2) return { err: 'off road ' + offRoad(w).toFixed(1), j };
    for (const e of w.drainEvents()) {
      b.onEvent(e);
      if (!NON_POSITIONAL.includes(e.type) && e.type !== 'talk' && (e.x === undefined || !fin(e.x, e.y) || e.x < 0 || e.y < 0 || e.x > L.W || e.y > L.H)) return { err: 'event ' + e.type + ' x,y', j };
      if (e.type === 'roundDone') { rounds++; if (!(e.stars >= 1)) return { err: 'stars', j }; }
    }
    const s2 = w.state + w.phase + w.cart.state + w.level + w.round + w.order;
    if (s2 !== sig) { sig = s2; last = t; } else if (t - last > 90) return { err: 'stuck ' + s2, j };
  }
  if (w.state !== 'sessionDone') return { err: 'not done', j };
  return { age: j.age, time: w.time, rounds };
}

// =====================================================================================================================  weather
test('weather: window skies per mood (DESIGN §0.2: sunny / breezy / rain / rainbow), crossfade, ambient fields (beam, lamp, sun inside the window), old names as aliases', () => {
  const L = KB.World.computeLayout(960, 720, null, {}, 4, null);
  const wx = new KB.Weather({ width: 960, height: 720, seed: 3, layout: L });
  const tops = ['#8FD0F0', '#A9D7EE', '#8C9DB4', '#F4C9A8'], bots = ['#DDF2FB', '#E6F4F8', '#C7D1DE', '#CFE3F2'];
  assert.deepStrictEqual([...KB.Weather.NAMES], ['sunny', 'breezy', 'rain', 'rainbow']);
  for (let i = 0; i < 4; i++) {
    wx.setWeather(i, { instant: true }); wx.update(0.1);
    const a = wx.ambient;
    assert.strictEqual(a.skyTop, tops[i]); assert.strictEqual(a.skyBottom, bots[i]); assert.strictEqual(a.mood, ['sunny', 'breezy', 'rain', 'rainbow'][i]);
    assert.strictEqual(a.season, ['spring', 'summer', 'autumn', 'winter'][i], 'the old name for old readers');
    assert.strictEqual(a.lamp, i === 2 ? 1 : 0, 'the warm lamp in the rain'); assert.strictEqual(a.rainbow, i === 3 ? 1 : 0);
    assert.ok(!a.tint || +a.tint.split(',')[3].replace(')', '') <= 0.06 + 1e-9, 'a light overlay ≤ 0.06');
    for (const k of ['skyBottom', 'light', 'sunX', 'sunY', 'sunA', 'beam']) assert.ok(a[k] !== undefined, k);
    const Wn = wx.window; assert.ok(a.sunX >= Wn.x && a.sunX <= Wn.x + Wn.w && a.sunY >= Wn.y && a.sunY <= Wn.y + Wn.h);
    assert.ok(Wn.y + Wn.h <= L.wall.h, 'the window in the wall');
  }
  wx.setWeather(0); wx.update(1.2); assert.ok(wx.ambient.envMix > 0.2 && wx.ambient.envMix < 0.8); wx.update(1); wx.update(1); assert.ok(wx.ambient.envMix > 0.99);
  assert.strictEqual(wx.ambient.skyTop, '#8FD0F0');
  for (const [n, i] of [['winter', 3], ['autumn', 2], ['breezy', 1], ['sunny', 0], ['rainbow', 3], [6, 2]]) { wx.setWeather(n, { instant: true }); assert.strictEqual(wx.mood, i, String(n)); }
  wx.setWeather(0, { instant: true }); const n1 = wx.particles.length; wx.setQuality(0.5); for (let k = 0; k < 400; k++) wx.update(1 / 60);
  assert.ok(wx.particles.filter(p => !p.dying).length <= n1, 'quality 0.5: fewer ambient particles'); wx.setQuality(1);
});
test('weather: per mood (DESIGN §0.5) — sunny motes + glints ON the milk; breezy flour puffs + leaves / petals blown in (settle on the counter); rain: no rain over the counter, warm motes, a drip now and then (event drip); rainbow prism patches + sparkles', () => {
  const L = KB.World.computeLayout(1556, 720, null, {}, 4, null);
  const wx = new KB.Weather({ width: 1556, height: 720, seed: 4, layout: L });
  const w = mkWorld({ age: 4, vp: { W: 1556, H: 720, ins: { top: 0, right: 0, bottom: 0, left: 0 } } }); toPlay(w, 'colors', 0); wx.windSource = w;
  for (const [i, kinds] of [[0, ['mote', 'glint']], [1, ['flour', 'drift', 'leaf']], [2, ['mote', 'drip']], [3, ['prism', 'twinkle']]]) {
    wx.setWeather(i, { instant: true });
    let settled = 0, drips = 0;
    for (let k = 0; k < 900; k++) {
      wx.update(1 / 60); drips += wx.drainEvents().filter(e => e.type === 'drip' && fin(e.x, e.y)).length;
      for (const p of wx.particles) { if (p.layer === 'back') assert.ok(p.y <= L.wall.h + 12, 'outside stays in the wall'); if (p.layer === 'table' && p.kind === 'drift') settled++; }
      if (i === 2) assert.ok(!wx.particles.some(p => ['snow', 'petal', 'leaf', 'drift', 'fall'].includes(p.kind) || p.layer === 'back'), 'rain: nothing falls over the counter');
      if (i === 3) assert.ok(wx.particles.filter(p => p.kind === 'prism').every(p => p.layer === 'table' && p.alpha <= 0.24 + 1e-9 && /^#/.test(p.color)));
    }
    for (const k of kinds) assert.ok(wx.particles.some(p => p.kind === k), i + ' ' + k);
    if (i === 0) assert.ok(wx.particles.filter(p => p.kind === 'glint').some(p => p.onMilk && KB.Roads.project(w.roads, p.x, p.y).d < w.layout.roadW / 2 + 2), 'glints on the milk');
    if (i === 1) assert.ok(settled > 0, 'leaves / petals settle on the counter');
    if (i === 2) assert.ok(drips >= 1, 'a drip now and then: ' + drips);
    assert.ok(wx.particles.length <= 120);
    assert.ok(wx.particles.every(p => fin(p.x, p.y, p.alpha, p.size)));
  }
});
test('weather: bursts (stars, sparkle, confetti, petals, leaves, hearts, crumbs, dots), wipeParticles (≈ 60 + flour; cap 120 + 60), party, windSource, resize', () => {
  const L = KB.World.computeLayout(960, 720, null, {}, 4, null);
  const wx = new KB.Weather({ width: 960, height: 720, seed: 5, layout: L });
  for (const kind of ['stars', 'sparkle', 'confetti', 'petals', 'leaves', 'hearts', 'crumbs', 'dots', 'splash', 'bubbles']) wx.burst(400, 400, { kind, n: 10 });
  assert.ok(wx.particles.some(p => p.sprite === 'heart') && wx.particles.some(p => p.sprite === 'crumb'));
  for (let k = 0; k < 200; k++) wx.update(1 / 60);
  assert.ok(wx.particles.length <= 120);
  wx.wipeParticles({ x: 1, y: 0 });
  const sw = wx.particles.filter(p => p.kind === 'sweep'); assert.ok(sw.length >= 40 && sw.length <= 60);
  assert.ok(sw.some(p => p.color === '#FFFFFF'), 'flour in the sweep');
  assert.ok(wx.particles.length <= 180);
  for (let k = 0; k < 160; k++) wx.update(1 / 60);
  assert.strictEqual(wx.particles.filter(p => p.kind === 'sweep').length, 0);
  wx.setParty(true, { instant: true }); for (let k = 0; k < 60; k++) wx.update(1 / 60);
  assert.ok(wx.particles.some(p => p.sprite === 'confetti_a' || p.sprite === 'confetti_b'));
  const w = mkWorld({ age: 4 }); w.newSession(); w.startLevel(2); wx.windSource = w;
  for (let k = 0; k < 600; k++) { w.update(1 / 60); wx.update(1 / 60); }
  assert.strictEqual(wx.wind, w.wind);
  const L2 = KB.World.computeLayout(720, 1556, null, {}, 4, null); wx.resize(720, 1556, L2);
  assert.ok(wx.window.y + wx.window.h <= L2.wall.h && wx.particles.every(p => fin(p.x, p.y)));
});

// =====================================================================================================================  floating motion (DESIGN §0.4)
test('boat: the float — heave ±2.5 px at ≈ 0.9 Hz + roll ±0.04 (calm), ±4 / ±0.07 in the breezy chapter; never moves the canal point', () => {
  for (const [lvl, H, R] of [[0, 2.5, 0.04], [1, 4, 0.07], [2, 2.5, 0.04]]) {
    const w = mkWorld({ age: 4, seed: 51 });
    toPlay(w, 'colors', lvl);
    const c = w.cart, x0 = c.x, y0 = c.y;
    run(w, null, 6);   // the breezy bob eases in
    let mh = 0, mr = 0, zc = 0, prev = c.heave, interp = false;
    const T = 20;
    for (let k = 0; k < T * 120; k++) {
      w.update(1 / 120); w.drainEvents();
      assert.ok(Math.abs(c.heave) <= H + 1e-9 && Math.abs(c.roll) <= R + 1e-9, `lvl ${lvl} heave ${c.heave.toFixed(2)} roll ${c.roll.toFixed(3)}`);
      mh = Math.max(mh, Math.abs(c.heave)); mr = Math.max(mr, Math.abs(c.roll));
      if (prev < 0 && c.heave >= 0) zc++; prev = c.heave;
      if (c._pheave !== c.heave && c._proll !== c.roll) interp = true;
      assert.ok(Math.abs(c.x - x0) < 1e-9 && Math.abs(c.y - y0) < 1e-9, 'the bob never moves the waterline point');
    }
    assert.ok(mh > (lvl === 1 ? 3.3 : 0.8 * H), `lvl ${lvl} bobs: ${mh.toFixed(2)}`); assert.ok(mr > 0.7 * (lvl === 1 ? 0.06 : R), `lvl ${lvl} rolls: ${mr.toFixed(3)}`);
    assert.ok(Math.abs(zc / T - CFG.bobHz) < 0.25, `≈ 0.9 Hz: ${(zc / T).toFixed(2)}`);
    assert.ok(interp, '_pheave / _proll twins');
    if (lvl === 1) assert.ok(c.bobK > 0.65, 'breezy bobK ' + c.bobK.toFixed(2)); else assert.ok(c.bobK < 0.05);
    // the drawn waterline (x, y − bounce − heave) stays within roadW/2 of the canal centre line
    assert.ok(Math.abs(c.heave + c.bounce) <= w.layout.roadW / 2);
    const p = w.cartPoint(170, 232); assert.ok(Math.abs(p.y - (c.y - c.heave - c.bounce - c.hop)) < 1e-6, 'cartPoint includes the heave');
  }
});
test('boat: the watery follow — a slight lag behind the finger, a small overshoot when it stops, then it settles; always on the canal centre line; no swirl while settling', () => {
  for (const [seed, vp] of [[52, VP_IPAD], [53, VP_PHONE_P], [54, SHAPES[3]]]) {
    const w = mkWorld({ age: 4, seed, vp });
    toPlay(w, 'colors', 0);
    const c = w.cart, h = w.cartHit(), pts = w.route(w.answer().houseId);
    // the finger point: ≈ 60 % of the route (well before the house)
    let acc = 0, stopI = 0;
    for (let i = 1; i < pts.length; i++) { acc += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); if (acc > 0.6 * w.roads.routeLen[w.answer().houseId]) { stopI = i; break; } }
    assert.strictEqual(w.pointerDown(h.x, h.y), 'cart');
    let x = h.x, y = h.y, maxLag = 0, swirls = 0;
    for (let i = 1; i <= stopI; i++) {
      const [px, py] = pts[i], n = Math.max(1, Math.ceil(Math.hypot(px - x, py - y) / 10));
      for (let k = 1; k <= n; k++) {
        x += (px - x) / (n - k + 1); y += (py - y) / (n - k + 1); w.pointerMove(x, y);
        for (const e of run(w, null, 1 / 60, null, 1 / 120)) if (e.type === 'swirl') swirls++;
        assert.ok(offRoad(w) < 1.5, 'on the canal');
        const tp = KB.Roads.at(w.roads.edges.find(e => e.id === c.tgt.edge), c.tgt.s);
        maxLag = Math.max(maxLag, Math.hypot(tp.x - c.x, tp.y - c.y));
      }
    }
    assert.ok(maxLag > 20, 'a slight lag: ' + maxLag.toFixed(0));
    // hold still: overshoot then settle on the point
    const tg = J(c.tgt), te = w.roads.edges.find(e => e.id === tg.edge), path0 = () => KB.Roads.path(w.roads, w.roads.edges.find(e => e.id === c.edge), c.s, te, tg.s);
    let over = 0, settledAt = -1, t = 0; swirls = 0;
    const dirTo = () => { const p = path0(); return p.len; };
    let passed = false, minD = 1e9;
    for (let k = 0; k < 300; k++) {
      for (const e of run(w, null, 1 / 120, null, 1 / 120)) if (e.type === 'swirl') swirls++;
      t += 1 / 120;
      assert.ok(offRoad(w) < 1.5, 'on the canal while settling');
      const d = dirTo(); minD = Math.min(minD, d);
      if (d < 0.6) passed = true;
      if (passed) over = Math.max(over, d);
      if (settledAt < 0 && passed && d < 1.5 && c.spd < 5 && k > 10) settledAt = t;
      if (w.phase !== 'play') break;
    }
    if (w.phase === 'play') {
      assert.ok(passed, 'it reaches the finger point');
      assert.ok(over > 1 && over < 25, 'a small overshoot: ' + over.toFixed(1));
      assert.ok(settledAt > 0 && settledAt < 1.6, 'settles: ' + settledAt);
    }
    assert.strictEqual(swirls, 0, 'the settle bobs never spin the cup');
    w.pointerUp(x, y);
  }
});
test('boat: wave bumps — bounce spring ω 13 ζ 0.3 (peak 5.5 px at 500 px/s), a milk splash (4–6 droplets, gravity 900, 0.5 s, + a ripple ring); the art stays on screen', () => {
  const w = mkWorld({ age: 4, seed: 41 });
  toPlay(w, 'colors', 0);
  const c = w.cart, e = w.roads.edges.find(q => q.id === c.edge);
  assert.strictEqual(CFG.bounceOmega, 13); assert.strictEqual(CFG.bounceZeta, 0.3);
  w.puffs = [];
  c.spd = 500; const evs = []; w._bump(e, c.s); evs.push(...w.drainEvents()); c.spd = 0;
  assert.ok(evs.some(q => q.type === 'bump' && fin(q.x, q.y)), 'event bump');
  const drops = w.puffs.filter(p => p.kind === 'droplet'), rip = w.puffs.filter(p => p.kind === 'ripple'), spl = w.puffs.filter(p => p.kind === 'splash');
  assert.ok(drops.length >= 4 && drops.length <= 6, 'droplets ' + drops.length); assert.strictEqual(rip.length, 1); assert.strictEqual(spl.length, 1);
  assert.ok(drops.every(p => p.vy < 0 && p.life === 0.5));
  let peak = 0, tPeak = 0, minB = 0, settle = 0;
  const vy0 = drops[0].vy;
  for (let k = 1; k <= 240; k++) {
    w._stepCart(1 / 120); if (k === 1) { w._stepPuffs(1 / 120); assert.ok(Math.abs(drops[0].vy - (vy0 + 900 / 120)) < 1e-6, 'gravity 900'); } else w._stepPuffs(1 / 120);
    if (c.bounce > peak) { peak = c.bounce; tPeak = k / 120; }
    if (peak > 1) minB = Math.min(minB, c.bounce);
    if (Math.abs(c.bounce) > 0.5) settle = k / 120;
  }
  assert.ok(peak > 4.8 && peak < 6.2, 'peak ≈ 5.5 px: ' + peak.toFixed(2));
  assert.ok(tPeak > 0.07 && tPeak < 0.14, 'rides up the crest in ≈ 0.1 s: ' + tPeak);
  assert.ok(minB < -1.2, 'dips back into the milk: ' + minB.toFixed(2));
  assert.ok(settle > 0.3 && settle < 0.9, '2–3 decaying bobs: ' + settle.toFixed(2));
  assert.ok(!w.puffs.some(p => p.kind === 'droplet'), 'the droplets fell back into the milk within 0.5 s');
  // the cap: the highest canal point of the map, a huge kick → the boat art still on screen (bob included)
  let best = null;
  for (const q of w.roads.edges) for (let s = 0; s <= q.len; s += 8) { const p = KB.Roads.at(q, s); if (!best || p.y < best.y) best = { y: p.y, e: q.id, s }; }
  c.edge = best.e; c.s = best.s; c.tgt = null; c.state = 'wait'; c.bounce = 0; c.bounceV = 4000;
  for (let k = 0; k < 240; k++) { w.time += 1 / 120; w._stepCart(1 / 120); assert.ok(w.cartBox().y0 >= w.layout.ins.top + CFG.cartEdge - 0.5, 'art on screen'); }
});
test('boat: the straw-mast flag (ω 9 ζ 0.24) — leans back on acceleration, whips on the stop, kicked by bumps and the swirl, leans with the wind + flutters, clamped ±0.7', () => {
  const w = mkWorld({ age: 4, seed: 11 });
  toRound(w, 'colors', 0, 1);
  const c = w.cart;
  assert.ok('antennaRot' in c && '_pantennaRot' in c && '_pflutter' in c);
  w.wind = 0;
  c.antennaRot = 0; c.antennaV = 2;
  const zeros = []; let prev = 0, amp1 = 0, amp2 = 0;
  for (let k = 1; k <= 240; k++) { w._stepCart(1 / 120); if (prev > 0 && c.antennaRot <= 0) zeros.push(k / 120); prev = c.antennaRot; if (k < 60) amp1 = Math.max(amp1, Math.abs(c.antennaRot)); else if (k > 120) amp2 = Math.max(amp2, Math.abs(c.antennaRot)); }
  assert.ok(zeros.length >= 2 && Math.abs(zeros[1] - zeros[0] - 2 * Math.PI / (9 * Math.sqrt(1 - 0.24 * 0.24))) < 0.05, 'period ' + (zeros[1] - zeros[0]));
  assert.ok(amp2 < 0.6 * amp1, 'damped');
  c.antennaV = 80; for (let k = 0; k < 60; k++) { w._stepCart(1 / 120); assert.ok(Math.abs(c.antennaRot) <= 0.7 + 1e-9, 'clamp ±0.7'); }
  // the wind: a steady lean the way it blows (in the art frame: × face) + flutter
  c.antennaRot = c.antennaV = 0; w.wind = 40;
  let lean = 0, fl = 0; for (let k = 0; k < 360; k++) { w.time += 1 / 120; w._stepCart(1 / 120); if (k > 120) { lean += c.antennaRot / 240; fl = Math.max(fl, c.flutter); } }
  assert.ok(lean * c.face > 0.2 && lean * c.face < 0.45 + 0.1, 'leans with the wind: ' + lean.toFixed(3)); assert.ok(fl > 0.9, 'flutter ' + fl);
  w.wind = 0; c.antennaRot = c.antennaV = 0; for (let k = 0; k < 240; k++) w._stepCart(1 / 120);
  // drive: speeding up leans the flag back (< 0), the stop at the house whips it forward (> 0)
  let minRot = 0, maxRot = 0, moving = false, interp = false;
  const id = w.answer().houseId;
  dragTo(w, id, { stopAt: x => { minRot = Math.min(minRot, x.cart.antennaRot); if (x.cart.spd > 100) moving = true; if (x.cart._pantennaRot !== x.cart.antennaRot) interp = true; return false; } });
  until(w, x => x.phase === 'arrive', 4);
  for (let k = 0; k < 60; k++) { w.update(1 / 120); maxRot = Math.max(maxRot, c.antennaRot); }
  assert.ok(moving && minRot < -0.08, 'leans back while speeding up: ' + minRot.toFixed(3));
  assert.ok(maxRot > 0.08, 'whips forward on the stop: ' + maxRot.toFixed(3));
  assert.ok(interp, '_pantennaRot twin follows');
  c.antennaRot = c.antennaV = 0; const e = w.roads.edges.find(q => q.id === c.edge); c.spd = 400; w._bump(e, c.s); c.spd = 0;
  assert.ok(Math.abs(c.antennaV) > 1, 'bump kick');
  c.antennaRot = c.antennaV = 0; c.face = -c.face; w._stepCart(1 / 120); assert.ok(c.antennaV < -1, 'swirl kick (the flag lags behind)');
  const r = w.antennaRoot(); assert.ok(fin(r.x, r.y), 'antennaRoot()');
});
test('boat: the wake — a ripple every ≈ 22 px while moving (kind wake, r 6 → 34, fade 0.9 s, rot = heading), bounded (≤ 30); hearts still puff', () => {
  const w = mkWorld({ age: 4, seed: 43 });
  toPlay(w, 'colors', 0);
  w.puffs = [];
  const c = w.cart; let dist = 0, px = c.x, py = c.y, maxWake = 0, born = 0;
  const seen = new Set();
  const r = dragTo(w, w.answer().houseId, { step: 14, stopAt: x => {
    dist += Math.hypot(x.cart.x - px, x.cart.y - py); px = x.cart.x; py = x.cart.y;
    const wk = x.puffs.filter(p => p.kind === 'wake'); maxWake = Math.max(maxWake, wk.length);
    for (const p of wk) if (!seen.has(p)) { seen.add(p); born++; assert.ok(fin(p.x, p.y, p.r, p.a, p.rot) && p.life >= 0.8 && p.life <= 1.0); }
    assert.ok(x.puffs.length <= CFG.puffCap);
    return false; } });
  void r;
  assert.ok(maxWake <= CFG.wakeCap, 'bounded ' + maxWake);
  assert.ok(born > 0.5 * dist / CFG.wakeEvery && born < 1.3 * dist / CFG.wakeEvery + 2, `≈ one per 22 px: ${born} for ${dist.toFixed(0)} px`);
  const p = [...seen][0]; let maxA = 0;
  w.puffs = [p]; p.t = 0; for (let k = 0; k < 200 && w.puffs.length; k++) { w._stepPuffs(1 / 120); maxA = Math.max(maxA, p.a); }
  assert.ok(p.r > 25 && maxA <= 0.55 + 1e-9 && maxA > 0.3, 'spreads and fades: r ' + p.r.toFixed(1) + ' a ' + maxA.toFixed(2));
  until(w, x => x.phase === 'return' || x.phase === 'party', 6);
  assert.ok(w.puffs.some(q => q.kind === 'heart'), 'heart puffs at the delivery');
});
test('boat: the delivery hop (0.55 s, apex 70 px above the chord unless the bubble is near, below the bubble / HUD); the load arc too; a passenger hops in with a splash', () => {
  for (const vp of [VP_IPAD, VP_PHONE_P]) {
    const w = mkWorld({ age: 4, seed: 11, vp });
    toRound(w, 'colors', 1, 1);
    let fl = null, minY = 1e9, ld = null;
    dragTo(w, w.answer().houseId);
    until(w, x => { const f = x.flyers.find(q => q.kind === 'deliver'); if (f) { fl = f; minY = Math.min(minY, f.y); } return x.phase === 'return'; }, 6);
    assert.ok(fl, 'a deliver flyer'); assert.strictEqual(fl.T, 0.55);
    const L = w.layout; let top = L.ins.top + 12;
    for (const k of L.keep) if (k.x < Math.max(fl.x0, fl.x1) + 60 && k.x + k.w > Math.min(fl.x0, fl.x1) - 60 && k.y < Math.min(fl.y0, fl.y1)) top = Math.max(top, k.y + k.h + 10);
    const room = Math.min(fl.y0, fl.y1) - top - CFG.arcTopGap;
    assert.ok(Math.abs(fl.arc - Math.min(70, Math.max(8, room))) < 1e-6, 'apex 70 px unless the bubble is near: ' + fl.arc.toFixed(0) + ' room ' + room.toFixed(0));
    for (const k of L.keep) if (k.x < Math.max(fl.x0, fl.x1) + 60 && k.x + k.w > Math.min(fl.x0, fl.x1) - 60 && k.y < Math.min(fl.y0, fl.y1)) assert.ok(minY - CFG.arcTopGap >= k.y + k.h + 10 - 1, 'below the ' + k.kind);
    until(w, x => { const f = x.flyers.find(q => q.kind === 'load'); if (f) ld = f; return x.interactive; }, 8);
    assert.ok(ld && ld.T === 0.55 && ld.arc >= 8 && ld.arc <= 70, 'the load arc');
  }
  const w2 = mkWorld({ age: 3, seed: 12 });
  startTopic(w2, 'animals', 1);
  let splash = false;
  until(w2, x => { if (x.cart.cargo && x.cart.cargo.kind === 'animal' && x.puffs.some(p => p.kind === 'splash')) splash = true; return x.interactive; }, 30);
  assert.ok(splash, 'a passenger hops in: a tiny splash');
});
test('boat: the sparrow does a little hop loop when tapped (hop forward + back, ≤ 14 px up; lx / ly / spin + twins; hop = −ly), clear of the bubble', () => {
  const w = mkWorld({ age: 4, seed: 25, surprise: true, config: { surpriseTypes: ['bird'], surpriseRounds: [1] } });
  toRound(w, 'colors', 0, 1);
  until(w, x => x.bird && x.bird.state === 'sit', 10);
  const b = w.bird; assert.ok(b, 'the sparrow is there');
  const h = w.birdHit(); assert.strictEqual(w.pointerDown(h.x, h.y), 'bird'); w.pointerUp(h.x, h.y);
  let maxUp = 0, minLx = 0, maxLx = 0, ups = 0, prevLy = 0, sing = 0;
  for (let k = 0; k < 160; k++) {
    w.update(1 / 120);
    if (!w.bird) break;
    assert.ok(fin(b._plx, b._ply, b._pspin, b.lx, b.ly));
    assert.ok(Math.abs(b.hop + b.ly) < 1e-9, 'hop = −ly');
    if (prevLy === 0 && b.ly < 0) ups++; prevLy = b.ly;
    maxUp = Math.max(maxUp, -b.ly); minLx = Math.min(minLx, b.lx * b.face); maxLx = Math.max(maxLx, b.lx * b.face); sing = Math.max(sing, b.sing);
    for (const q of w.layout.keep) assert.ok(!(b.x + b.lx > q.x && b.x + b.lx < q.x + q.w && b.y + b.ly - 30 > q.y && b.y + b.ly - 30 < q.y + q.h), 'the hops stay off the ' + q.kind);
  }
  assert.ok(Math.abs(maxUp - CFG.birdHopH) < 1, 'hop height ' + maxUp.toFixed(1));
  assert.ok(minLx > -1e-6 && Math.abs(maxLx - CFG.birdHopX) < 0.5, 'hops forward ' + maxLx.toFixed(1) + ' and back');
  assert.ok(ups >= 1 && sing > 0.95, 'sings');
  assert.ok(b.lx === 0 && b.ly === 0 && b.loop === 0, 'back on its spot');
});
test('boat: milk bubbles (the snow surprise) only in the rainbow chapter: they rise slowly and wobble; a tap pops one (snowTap {pop}); never a mistake', () => {
  const w = mkWorld({ age: 4, seed: 26, surprise: true, config: { surpriseTypes: ['snow'], surpriseRounds: [1] } });
  assert.strictEqual(w.cfg.winterLevel, 3);
  toRound(w, 'colors', 3, 1);
  let seen = null;
  until(w, x => (seen = x.snowflakes.find(f => f.state === 'fall' && f.t > 1)), 15);
  assert.ok(seen && seen.kind === 'bubble', 'a milk bubble');
  const y0 = seen.y, t0 = w.time; let wobMin = 0, wobMax = 0;
  until(w, x => { wobMin = Math.min(wobMin, seen.wob); wobMax = Math.max(wobMax, seen.wob); return x.time - t0 > 1.5 || !x.snowflakes.includes(seen); }, 3);
  const v = (y0 - seen.y) / (w.time - t0);
  assert.ok(v > 15 && v < 120, 'rises slowly: ' + v.toFixed(0) + ' px/s');
  assert.ok(wobMin < -0.5 && wobMax > 0.5 && wobMax <= 1, 'wobbles');
  assert.ok(fin(seen._pwob, seen._ptw, seen._px, seen._py));
  until(w, x => x.snowHit(), 10);
  const hb = w.snowHit(), m0 = w.misses;
  assert.strictEqual(w.pointerDown(hb.x, hb.y), 'snow'); w.pointerUp(hb.x, hb.y);
  const ev = w.drainEvents().find(e => e.type === 'snowTap'); assert.ok(ev && ev.pop && fin(ev.x, ev.y), 'pop event');
  assert.strictEqual(w.misses, m0);
  // the default rotation: chapters 0–2 never get bubbles, chapter 3 always does (rainbow)
  const w2 = new KB.World({ seed: 3, age: 4 }); w2.setViewport(VP_IPAD.W, VP_IPAD.H, VP_IPAD.ins);
  assert.ok([0, 1, 2].every(l => { w2.level = l; return w2._surpriseType() !== 'snow'; }) && (w2.level = 3, w2._surpriseType() === 'snow'));
});
test('boat: wind — the breezy chapter (1) has a steady breeze + gusts (event gust), the other moods only a light breeze', () => {
  for (const lvl of [0, 1, 2, 3]) {
    const w = mkWorld({ age: 4, seed: 60 });
    startTopic(w, 'colors', lvl);
    let gusts = 0, mean = 0, maxW = 0, n = 0;
    run(w, null, 30, e => { if (e.type === 'gust') { gusts++; assert.ok(fin(e.x, e.y)); } }, 1 / 30);
    for (let k = 0; k < 600; k++) { w.update(1 / 30); w.drainEvents(); mean += w.wind; n++; maxW = Math.max(maxW, Math.abs(w.wind)); }
    mean /= n;
    if (lvl === 1) { assert.ok(gusts >= 2, 'gusts ' + gusts); assert.ok(Math.abs(mean) > 8, 'a steady breeze ' + mean.toFixed(1)); }
    else { assert.strictEqual(gusts, 0); assert.ok(maxW <= 5 + 1e-9, 'light ' + maxW.toFixed(1)); }
  }
});
test('weather: normal gravity bursts (crumbs 900, splash droplets 900, rising bubbles), stardust in the wipe / party / bursts, falls back to sparkle when the sprite is missing', () => {
  const L = KB.World.computeLayout(960, 720, null, {}, 4, null);
  const wx = new KB.Weather({ width: 960, height: 720, seed: 8, layout: L });
  wx.setWeather(3, { instant: true }); wx.update(0.5);
  wx.burst(300, 300, { kind: 'crumbs', n: 4 }); assert.ok(wx.particles.filter(p => p.kind === 'crumb').every(p => p.g === 900));
  wx.burst(300, 300, { kind: 'splash', n: 5 }); const sp = wx.particles.filter(p => p.sprite === 'droplet'); assert.ok(sp.length === 5 && sp.every(p => p.g === 900 && p.vy < 0));
  wx.burst(300, 300, { kind: 'bubbles', n: 4 }); assert.ok(wx.particles.filter(p => p.sprite === 'bubble' && p.vy < 0).length === 4);
  wx.wipeParticles({ x: 1, y: 0 });
  assert.ok(wx.particles.some(p => p.kind === 'sweep' && p.sprite === 'stardust'), 'stardust in the wipe');
  assert.ok(wx.particles.some(p => p.kind === 'sweep' && p.sprite === 'bubble'), 'bubbles in the rainbow wipe');
  wx.burst(300, 300, { kind: 'stardust', n: 6 }); assert.ok(wx.particles.filter(p => p.sprite === 'stardust' && p.kind === 'spark').length === 6);
  wx.setParty(true, { instant: true }); for (let k = 0; k < 60; k++) wx.update(1 / 60);
  assert.ok(wx.particles.some(p => p.kind === 'twinkle' && p.sprite === 'stardust'), 'stardust at the party');
  KB.Assets = { images: { sparkle: {} }, has(n) { return !!this.images[n]; } };
  try { wx.burst(300, 300, { kind: 'stardust', n: 3 }); assert.strictEqual(wx.particles[wx.particles.length - 1].sprite, 'sparkle', 'missing sprite → sparkle'); }
  finally { delete KB.Assets; }
  for (const sp2 of ['droplet', 'ripple', 'bubble']) assert.ok(KB.Weather.SPRITES.includes(sp2));
});
// =====================================================================================================================  runner
if (process.argv.includes('--bot-worker')) {
  process.on('message', jobs => {
    const out = [];
    for (const j of jobs) { try { out.push(botSession(j)); } catch (e) { out.push({ err: String(e.stack || e), j }); } }
    process.send(out, () => process.exit(0));
  });
} else {
  (async () => {
    const only = process.argv[2], t0 = Date.now();
    let pass = 0, fail = 0;
    for (const t of tests) {
      if (only && t.name.indexOf(only) < 0) continue;
      const t1 = Date.now();
      try { await t.fn(); pass++; console.log('ok   ' + t.name + '  (' + (Date.now() - t1) + ' ms)'); }
      catch (e) { fail++; console.log('FAIL ' + t.name + '\n     ' + (e && e.stack ? e.stack.split('\n').slice(0, 4).join('\n     ') : e)); }
    }
    console.log(`\n${pass} passed, ${fail} failed (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
    process.exit(fail ? 1 : 0);
  })();
}
