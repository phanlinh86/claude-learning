#!/usr/bin/env node
// Pebble's Dino Catch — headless unit tests for rng / world / weather / bot.
// Run from projects/daily-game/frog-dino-catch:   node tests/unit/run.js [filter]
'use strict';
const assert = require('assert');
const { load } = require('./load');

const PD = load();
const tests = [];
function test(name, fn) { tests.push({ name, fn }); }
const H = 1 / 120, H_ = H;
const J = v => JSON.parse(JSON.stringify(v));
const deq = (a, b, m) => assert.deepStrictEqual(J(a), J(b), (m ? m + ': ' : '') + JSON.stringify(a) + ' vs ' + JSON.stringify(b));
const near = (a, b, tol, m) => assert.ok(Math.abs(a - b) <= tol, (m || '') + ' got ' + a + ' want ' + b + ' ±' + tol);

// ---------- helpers ----------
function world(seed, cfg, level) {
  const w = new PD.World({ seed: seed || 1, config: Object.assign({ introDelay: 0 }, cfg) });
  if (level) w.startLevel(level);
  w.update(H * 2);
  assert.strictEqual(w.state, 'playing');
  w.drainEvents();
  return w;
}
function quiet(w) { w._nextDrop = 1e9; w.items.length = 0; }          // no drops
function run(w, seconds, dt, each) {
  dt = dt || 1 / 60;
  const n = Math.round(seconds / dt);
  for (let i = 0; i < n; i++) { if (each && each(i) === false) return; w.update(dt); }
}
// a flying item at (x, y) with vy (defaults: just above the rim, falling), vx = 0
function dropAt(w, kind, x, y, vy) {
  const it = w._newItem(kind || 'star', x);
  it.state = 'fall'; it.t = 0; it.alpha = 1; it.markA = 1;
  it._bx = x; it.x = it._px = x; it._path = null;
  it.y = it._py = y === undefined ? w.snail.rimY - 0.5 : y;
  it.vy = vy === undefined ? 160 : vy;
  w.items.push(it);
  return it;
}
function hold(w, x) { const s = w.snail; s.x = s._px = s.rimX = s._prx = x; s.vx = s.vc = s.vw = 0; s.sway = s.swayV = 0; w.setMove(0); w.setTarget(x); }
function playGame(seed, diff, skill, maxS, stopLevel) {
  const w = new PD.World({ seed, config: PD.DIFFICULTY[diff || 'normal'] });
  const bot = new PD.Bot(w, { skill, seed: seed * 3 + 1 });
  let t = 0; maxS = maxS || 1200;
  while (w.state !== 'dead' && t < maxS && !(stopLevel !== undefined && w.level >= stopLevel)) {
    bot.step(1 / 60); w.update(1 / 60); w.drainEvents(); t += 1 / 60;
  }
  bot.step(1 / 60);
  return { w, t, bot };
}
const rimRest = () => PD.CONFIG.hoverY - PD.CONFIG.rimOff;

// ---------- RNG ----------
test('rng: deterministic, in range, same API as the sister games', () => {
  const a = new PD.RNG(42), b = new PD.RNG(42), c = new PD.RNG(43);
  const sa = [], sb = [], sc = [];
  for (let i = 0; i < 500; i++) { sa.push(a.next()); sb.push(b.next()); sc.push(c.next()); }
  deq(sa, sb); assert.notDeepStrictEqual(sa, sc);
  assert.ok(sa.every(v => v >= 0 && v < 1));
  for (const k of ['range', 'int', 'pick', 'chance', 'sign', 'gauss', 'fork']) assert.strictEqual(typeof a[k], 'function', k);
});

// ---------- contract ----------
test('world: initial state and every DESIGN §5.1 field / method (incl. ship, mark/markA/rising)', () => {
  const w = new PD.World({ seed: 5 });
  assert.strictEqual(w.state, 'ready');
  deq(PD.ZONES, ['sunny', 'rain', 'wind', 'snow']);
  for (const m of ['reset', 'startLevel', 'levelInfo', 'setMove', 'setTarget', 'setPlayRange', 'action', 'update', 'drainEvents', 'snapshot', 'predict', 'itemAt']) assert.strictEqual(typeof w[m], 'function', m);
  for (const k of ['level', 'zone', 'lap', 'time', 'levelTime', 'score', 'hearts', 'heartsMax', 'combo', 'mult', 'bestCombo',
    'jar', 'jarTarget', 'starsTotal', 'goldTotal', 'zaps', 'missed', 'puffsPopped', 'jet', 'wind', 'snail', 'ship', 'items', 'cfg', '_acc']) assert.ok(k in w, k);
  deq([w.level, w.zone, w.lap, w.score, w.hearts, w.heartsMax, w.combo, w.mult, w.jar, w.jarTarget], [0, 0, 0, 0, 3, 3, 0, 1, 0, 18]);
  for (const k of ['charge', 'air', 'cooldown']) assert.ok(k in w.jet, 'jet.' + k);
  for (const k of ['x', 'target', 'warn', 'nextDir', 't']) assert.ok(k in w.wind, 'wind.' + k);
  for (const k of ['x', 'y', 'vx', 'vy', 'hop', 'tilt', 'face', 'frame', 'invuln', 'squash', 'sway', 'rimX', 'rimY', 'flame', '_px', '_py']) assert.ok(k in w.snail, 'snail.' + k);
  for (const k of ['x', 'y', 'dir', 'vx', 'bob', 'roll', 'recoil', 'aim', 'turn', 'muzzleX', 'muzzleY', '_px', 'stride', 'crouch', 'bodyDY']) assert.ok(k in w.ship && isFinite(w.ship[k]), 'ship.' + k);
  deq([w.ship.y, w.ship.muzzleY, w.ship.muzzleX - w.ship.x], [318, 206, -12 * w.ship.dir]);
  for (const k of ['on', 'state', 'x', 'y', 'vx', 'face', 'frame', 't', 'timeLeft', 'cooldown', 'rimX', 'rimY', 'catches', '_px']) assert.ok(k in w.helper, 'helper.' + k);
  deq([w.helper.on, w.helper.state, w.helper.y, w.helper.rimY], [false, 'off', 428, 376]);
  deq([w.snail.x, w.snail.y, w.snail.rimY, w.snail.hop, w.snail.face, w.snail.frame, w.jet.charge, w.jet.air], [480, 430, 391, 0, 1, 'idle', 1, false]);
  deq(w.drainEvents().map(e => e.type), ['start', 'zone']);
  assert.strictEqual(w.cfg.step, 1 / 120);
  const e = new PD.World({ config: PD.DIFFICULTY.easy }), hd = new PD.World({ config: PD.DIFFICULTY.hard });
  deq([e.hearts, e.jarTarget, e.cfg.jetRecharge, e.cfg.peekTime, hd.jarTarget], [5, 14, 2.0, 0.8, 22]);
  const w2 = world(3); const evs = [];
  run(w2, 6, 1 / 60, () => { for (const x of w2.drainEvents()) evs.push(x); });
  assert.ok(w2.items.length > 0);
  for (const it of w2.items) {
    for (const k of ['id', 'kind', 'color', 'value', 'x', 'y', 'vx', 'vy', 'rot', 'spin', 'sway', 'r', 'state', 't', 'alpha', 'mark', 'markA', 'rising', '_px', '_py', 'claim']) assert.ok(k in it, 'item.' + k);
    assert.ok(['star', 'gold', 'puff'].includes(it.kind) && ['peek', 'fall', 'caught', 'ground', 'pop'].includes(it.state));
    assert.ok(it.color >= 0 && it.color <= 2 && it.markA >= 0 && it.markA <= 1 && typeof it.rising === 'boolean');
  }
  // aim = peek (same step), fire = drop (same step)
  const aim = evs.find(x => x.type === 'aim'), fire = evs.find(x => x.type === 'fire');
  for (const k of ['id', 'kind', 'mark']) assert.ok(k in aim, 'aim.' + k);
  for (const k of ['id', 'kind', 'x', 'y']) assert.ok(k in fire, 'fire.' + k);
  const ia = evs.indexOf(aim), ifr = evs.indexOf(fire);
  deq([evs[ia + 1].type, evs[ia + 1].id, evs[ia + 1].x], ['peek', aim.id, aim.mark]);
  deq([evs[ifr + 1].type, evs[ifr + 1].id], ['drop', fire.id]);
  near(fire.y, 206, 1e-9, 'launched from the nest');
  const sn = w2.snapshot();
  for (const k of ['state', 'level', 'zone', 'score', 'hearts', 'jar', 'jarTarget', 'snail', 'ship', 'jet', 'wind', 'time']) assert.ok(k in sn, 'snapshot.' + k);
});
test('world: ~1.4 s intro without drops, then go; each item peeks peekTime (0.6 s; Easy 0.8 s) before it drops', () => {
  for (const [diff, pt] of [['normal', 0.6], ['easy', 0.8]]) {
    const w = new PD.World({ seed: 3, config: PD.DIFFICULTY[diff] });
    w.drainEvents();
    run(w, 1.35);
    assert.strictEqual(w.state, 'ready'); assert.strictEqual(w.items.length, 0);
    run(w, 0.1);
    assert.strictEqual(w.state, 'playing');
    assert.ok(w.drainEvents().some(e => e.type === 'go'));
    const peekAt = {}; let drops = 0;
    run(w, 40, H, () => {
      for (const e of w.drainEvents()) {
        if (e.type === 'peek') { peekAt[e.id] = w.time; assert.ok(e.x >= 80 && e.x <= 880); }
        if (e.type === 'drop') { near(w.time - peekAt[e.id], pt, H * 1.5, 'peek time'); drops++; }
      }
    });
    assert.ok(drops >= 12, 'drops ' + drops);
  }
});

test('world: deterministic for any dt partition', () => {
  function script(dt) {
    const w = new PD.World({ seed: 77 });
    w.startLevel(2);                          // wind level: gusts, jets, everything
    const R = new PD.RNG(9), plan = [];
    for (let k = 0; k < 80; k++) plan.push({ mx: R.range(-1, 1), act: R.chance(0.3), tgt: R.chance(0.4) ? R.range(60, 900) : null });
    let k = -1;
    const total = Math.round(60 / dt);
    for (let i = 0; i < total; i++) {
      const seg = Math.floor(w.steps / 60);
      if (seg !== k && w.steps % 60 === 0) {
        k = seg; const p = plan[seg % plan.length];
        if (p.tgt !== null) { w.setMove(0); w.setTarget(p.tgt); } else { w.setTarget(null); w.setMove(p.mx); }
        if (p.act) w.action();
      }
      w.update(dt);
    }
    const s = w.snail;
    return { snap: w.snapshot(), s: [s.x, s.vx, s.y, s.sway, s.tilt], wind: [w.wind.x, w.wind.target], items: w.items.map(i => [i.id, i.x, i.y, i.state]), steps: w.steps };
  }
  const a = script(1 / 60), b = script(1 / 120), c = script(1 / 30), d = script(1 / 40);
  deq(a, b); deq(a, c); deq(a, d);
  assert.ok(a.steps === 7200);
});

// ---------- fall physics ----------
test('launch: the solver lands every shot on its target (±6 px at rest rim height, no wind) for all zones / difficulties; apex 95–150; flight 2.3–2.8 s on Sunny Normal', () => {
  let worst = 0, n = 0, apexLo = 1e9, apexHi = -1e9;
  for (const diff of ['easy', 'normal', 'hard']) for (const lv of [0, 1, 2, 3, 4]) {
    const w = new PD.World({ seed: 40 + lv, config: Object.assign({ introDelay: 0, windMax: [0, 0, 0, 0] }, PD.DIFFICULTY[diff], { windMax: [0, 0, 0, 0] }) });
    w.startLevel(lv); w.update(H * 2);
    const apex = {};
    run(w, 40, H, () => {
      hold(w, 70);
      for (const it of w.items) if (it.state === 'fall') {
        if (it.vy < 0) apex[it.id] = Math.min(apex[it.id] === undefined ? 1e9 : apex[it.id], it.y);
        else if (apex[it.id] !== undefined && apex[it.id] > 0) { apexLo = Math.min(apexLo, apex[it.id]); apexHi = Math.max(apexHi, apex[it.id]); apex[it.id] = -1; }
        if (it.vy > 0 && it._py < rimRest() && it.y >= rimRest()) {
          const f = (rimRest() - it._py) / (it.y - it._py), cx = it._px + f * (it.x - it._px);
          worst = Math.max(worst, Math.abs(cx - it.tx)); n++;
        }
      }
      w.drainEvents();
    });
  }
  assert.ok(n > 150, 'shots ' + n);
  assert.ok(worst <= 6, 'worst landing error ' + worst);
  assert.ok(apexLo >= 95 && apexHi <= 150, 'apex ' + apexLo + '..' + apexHi);
  const w = world(2);
  const T = k => w._ballistic(k).T;
  assert.ok(T('star') >= 2.3 && T('star') <= 2.8, 'coin flight ' + T('star'));
  assert.ok(T('gold') < T('star') && T('puff') > T('star') + 0.2, 'gold faster, coconut slower ' + T('gold') + ' ' + T('puff'));
  // a factor f scales time by 1/f with the same arc: rain ×1.15 faster, snow ×0.85 slower, Easy slower
  const r = world(2, {}, 1), s = world(2, {}, 3), e = world(2, PD.DIFFICULTY.easy);
  near(T('star') / r._ballistic('star').T, 1.15, 0.01, 'rain');
  assert.ok(s._ballistic('star').T > T('star') + 0.3 && e._ballistic('star').T > T('star') + 0.4, 'snow and Easy are slower');
});

test('flight: gravity + light drag both ways (rising decelerates, falling speeds up), eggs tumble 2–4 rad/s, gold 4–6, pinecones 1.5–2.5; mark = target while aiming', () => {
  const w = world(4); quiet(w); hold(w, 70);
  const it = w._newItem('star', 600); w._planPeek(it); w.items.push(it);
  assert.strictEqual(it.mark, 600); assert.strictEqual(it.state, 'peek');
  near(it.x, w.ship.muzzleX, 1e-9); near(it.y, 206, 1e-9);
  let prevVy = null, peakSeen = false, monoUp = true, monoDown = true, rot0 = it.rot, launched = false;
  run(w, 4, H, () => {
    hold(w, 70);
    for (const e of w.drainEvents()) if (e.type === 'fire' && e.id === it.id) { launched = true; near(w.ship.recoil, 1, 0.05, 'recoil'); }
    if (it.state !== 'fall') return;
    if (prevVy !== null) {
      if (it.vy < 0) { if (it.vy < prevVy - 1e-9) monoUp = false; assert.ok(it.rising); }
      else { peakSeen = true; if (it.vy < prevVy - 1e-9) monoDown = false; assert.ok(!it.rising); }
    }
    prevVy = it.vy;
  });
  assert.ok(launched && peakSeen && monoUp && monoDown, 'smooth arc');
  assert.ok(it.rot !== rot0);
  const sp = { star: [], gold: [], puff: [] };
  for (let k = 0; k < 60; k++) for (const kind of ['star', 'gold', 'puff']) sp[kind].push(Math.abs(w._newItem(kind, 300).spin));
  const inR = (a, lo, hi) => a.every(v => v >= lo && v <= hi);
  assert.ok(inR(sp.star, 2, 4) && inR(sp.gold, 4, 6) && inR(sp.puff, 1.5, 2.5), 'spin ranges');
});

test('predict / itemAt match the sim; in wind the X (mark) slides toward the new landing spot', () => {
  const w = world(4); quiet(w); hold(w, 70);
  const it = w._newItem('star', 650); w._planPeek(it); w.items.push(it);
  const pr = w.predict(it, rimRest()), mid = w.itemAt(it, 1.5);
  let crossT = null, crossX = null, t = 0, at15 = null;
  run(w, 5, H, () => {
    hold(w, 70); t += H;
    if (at15 === null && t >= 1.5 - 1e-9) at15 = { x: it.x, y: it.y };
    if (crossT === null && it.state === 'fall' && it.vy > 0 && it.y >= rimRest()) { crossT = t; crossX = it.x; }
  });
  near(crossT, pr.t, 0.02, 'predicted time'); near(crossX, pr.x, 4, 'predicted x');
  near(at15.x, mid.x, 4, 'itemAt x'); near(at15.y, mid.y, 4, 'itemAt y');
  // wind: launch in calm, then a steady wind blows → the X slides downwind while the coin flies
  const v = world(5, {}, 2); quiet(v); hold(v, 70);
  const c = v._newItem('star', 400); v._planPeek(c); v.items.push(c);
  run(v, 0.7, H, () => { hold(v, 70); v._windNext = 1e9; });
  assert.strictEqual(c.state, 'fall'); near(c.mark, 400, 6, 'calm X');
  v.wind.target = 100; v._windFrom = 0; v._windEase = 0;
  const marks = [];
  run(v, 1.6, H, () => { hold(v, 70); v._windNext = 1e9; marks.push(c.mark); });
  assert.ok(marks[marks.length - 1] > 460, 'X slid right ' + marks[marks.length - 1]);
  let jumps = 0; for (let i = 1; i < marks.length; i++) if (Math.abs(marks[i] - marks[i - 1]) > 25) jumps++;
  assert.strictEqual(jumps, 0, 'the X slides, it never jumps');
  let landX = null;
  run(v, 3, H, () => { hold(v, 70); v._windNext = 1e9; if (landX === null && c.vy > 0 && c.y >= rimRest()) landX = c.x; });
  near(landX, marks[marks.length - 1], 25, 'the X was right');
});
test('items: a missed egg bounces softly (≈ 0.35), rolls a little, settles on its side and fades — never cracks (miss); a pinecone bounces, rolls, stops, fades (puffland)', () => {
  const w = world(2); quiet(w); hold(w, 70);
  const st = dropAt(w, 'star', 700, 300, 250), pf = dropAt(w, 'puff', 300, 300, 200);
  st.vx = 80; pf.vx = 120;
  let apex = 1e9, miss = 0, land = 0, gone = -1, restX = null, pfMaxX = 0, pfApex = 1e9, pfGone = -1, rolled = false, bounceVy = null, landVy = null, lastY = 0, maxDy = 0;
  run(w, 5, H, () => {
    hold(w, 70);
    if (st.state === 'fall') landVy = st.vy;
    if (st.state === 'ground' && bounceVy === null) bounceVy = -st.vy;
    if (st.state === 'ground' && !st._rest) apex = Math.min(apex, st.y);
    if (st.state === 'ground') { maxDy = Math.max(maxDy, Math.abs(st.y - lastY)); if (st._rest && restX === null) restX = st.x; }
    if (w.items.includes(st)) lastY = st.y;
    if (pf.state === 'ground') { pfMaxX = Math.max(pfMaxX, pf.x); if (pf._bounces >= 1 && !pf._rest) pfApex = Math.min(pfApex, pf.y); if (pf._rest && pf.vx !== 0) rolled = true; }
    for (const e of w.drainEvents()) { if (e.type === 'miss') miss++; if (e.type === 'puffland') land++; assert.ok(!/crack|break/.test(e.type)); }
    if (gone < 0 && !w.items.includes(st)) gone = w.time;
    if (pfGone < 0 && !w.items.includes(pf)) pfGone = w.time;
    if (st.state === 'ground' && st._rest) assert.ok(st.y <= w.cfg.groundY, 'lies on the grass (no sinking)');
  });
  deq([miss, land, w.missed, w.puffsPopped], [1, 1, 1, 1]);
  near(bounceVy / landVy, 0.35, 0.02, 'restitution');
  const gy = w.cfg.groundY - st.r * 0.6;
  assert.ok(gy - apex > 2 && gy - apex < 20, 'soft bounce ' + (gy - apex));
  assert.ok(restX > 700 && restX < 760, 'rolled a little ' + restX);
  assert.ok(gone > 0 && pfGone > 0, 'both fade away');
  const pgy = w.cfg.groundY - pf.r * 0.6;
  assert.ok(pgy - pfApex > 5 && pgy - pfApex < 60, 'pinecone bounce ' + (pgy - pfApex));
  assert.ok(rolled && pfMaxX > 330 && pfMaxX < 520, 'pinecone rolled to ' + pfMaxX);
  // a resting egg settles onto its long side (rot → ±π/2 mod π)
  const w2 = world(3); quiet(w2); hold(w2, 70);
  const e2 = dropAt(w2, 'star', 600, 470, 200); e2.rot = 0.3;
  let lastRot = null;
  run(w2, 1.0, H, () => { hold(w2, 70); if (e2._rest && w2.items.includes(e2)) lastRot = e2.rot; });
  const m = ((lastRot - Math.PI / 2) % Math.PI + Math.PI) % Math.PI;
  assert.ok(Math.min(m, Math.PI - m) < 0.15, 'lies on its side ' + lastRot);
});
// ---------- Rivet ----------
test('rivet: keys accelerate to 380 px/s, brake, clamp to 70..890; snow = icy grip (frosty sand: slides ≥ 2.5× further, still controllable)', () => {
  const w = world(1); quiet(w); w.setTarget(null); w.setMove(1);
  run(w, 0.08, H);
  assert.ok(w.snail.vx > 100 && w.snail.vx < 380, 'ramping ' + w.snail.vx);
  run(w, 0.3, H); near(w.snail.vx, 380, 1e-6);
  w.setMove(0); let x0 = w.snail.x; run(w, 0.6, H);
  assert.strictEqual(w.snail.vx, 0); const dry = w.snail.x - x0;
  assert.ok(dry < 35, 'drift ' + dry);
  w.setMove(1); run(w, 3, H); assert.strictEqual(w.snail.x, 890);
  w.setMove(-1); run(w, 4, H); assert.strictEqual(w.snail.x, 70);
  const s = world(1, {}, 3); quiet(s); s.snail.x = 100; s.setTarget(null); s.setMove(1);
  run(s, 0.08, H); const vSnow = s.snail.vx;
  run(s, 1, H); near(s.snail.vx, 380, 1e-6, 'same max speed on snow');
  s.setMove(0); x0 = s.snail.x; run(s, 1.5, H);
  const icy = s.snail.x - x0;
  assert.ok(vSnow < 100, 'slow start on ice ' + vSnow);
  assert.ok(icy > dry * 2.5 && icy < 120, 'slides ' + icy + ' vs ' + dry);
});

test('rivet: pointer-follow reaches the target, stops within 3 px, overshoot < 3 px (dry and icy)', () => {
  for (const lv of [0, 3]) {
    const w = world(1, {}, lv); quiet(w);
    for (const [from, to] of [[100, 860], [860, 120], [480, 520], [300, 310]]) {
      w.snail.x = from; w.snail.vc = w.snail.vx = 0; w.setMove(0); w.setTarget(to);
      let over = 0, vmax = 0; const dir = Math.sign(to - from);
      run(w, 3, H, () => { over = Math.max(over, (w.snail.x - to) * dir); vmax = Math.max(vmax, Math.abs(w.snail.vx)); });
      assert.ok(Math.abs(w.snail.x - to) <= 3, 'arrive ' + w.snail.x + ' → ' + to);
      assert.ok(over < 3, 'overshoot ' + over + ' level ' + lv);
      assert.ok(vmax <= 380 + 1e-9 && Math.abs(w.snail.vx) < 2);
    }
  }
});

test('rivet: tilt eases into motion (≤ 0.22 rad); face has a dead zone; basket sway lags, wobbles and settles (≤ 10 px)', () => {
  const w = world(1); quiet(w); w.snail.x = 100; w.setTarget(null); w.setMove(1);
  let minSway = 0;
  run(w, 0.03, H); const t1 = w.snail.tilt;
  run(w, 0.6, H, () => { minSway = Math.min(minSway, w.snail.sway); });
  assert.ok(t1 > 0 && t1 < 0.15, 'eased tilt ' + t1);
  assert.ok(w.snail.tilt > 0.2 && w.snail.tilt <= 0.22 + 1e-9, 'tilt ' + w.snail.tilt);
  assert.ok(minSway < -4, 'basket lags behind a hard start: ' + minSway);
  assert.strictEqual(w.snail.face, 1);
  w.setMove(0);
  let maxSway = 0, flips = 0, last = 0;
  run(w, 2.5, H, () => {
    const s = w.snail.sway; maxSway = Math.max(maxSway, s);
    if (Math.abs(s) > 0.3 && last !== 0 && Math.sign(s) !== Math.sign(last)) flips++;
    if (Math.abs(s) > 0.3) last = s;
    assert.ok(Math.abs(s) <= 10 + 1e-9);
    near(w.snail.rimX, w.snail.x + s, 1e-9);
  });
  assert.ok(maxSway > 3 && flips >= 1, 'swings forward on the stop and wobbles ' + maxSway + ' / ' + flips);
  assert.ok(Math.abs(w.snail.sway) < 0.2 && Math.abs(w.snail.tilt) < 0.01, 'settles');
  // dead zone: a slow creep left does not flip him
  w.snail.vc = -20; w.update(H); assert.strictEqual(w.snail.face, 1);
  w.setMove(-1); run(w, 0.2, H); assert.strictEqual(w.snail.face, -1);
});

// ---------- rules ----------
test('catch: inside the basket caught, outside missed, rising items never caught (even when a hop rim sweeps past); caught coins sink', () => {
  const w = world(4); quiet(w); hold(w, 400);
  const c = w.cfg, lim = c.catchHalfW + 15 * c.catchRFrac;
  const a = dropAt(w, 'star', 400 + lim - 1), b = dropAt(w, 'star', 400 - lim + 1), o = dropAt(w, 'star', 400 + lim + 2);
  const up = dropAt(w, 'star', 400, w.snail.rimY + 4, -300);
  w.update(H);
  deq([a.state, b.state, o.state, up.state], ['caught', 'caught', 'fall', 'fall']);
  for (let i = 0; i < 20; i++) { hold(w, 400); w.update(H); }
  assert.strictEqual(up.state, 'fall', 'still rising, not caught');
  w.items.splice(w.items.indexOf(up), 1);
  const ev = w.drainEvents(), catches = ev.filter(e => e.type === 'catch');
  assert.strictEqual(catches.length, 2);
  deq([catches[0].points, catches[0].combo, catches[0].mult, catches[0].kind, catches[0].value], [10, 1, 1, 'star', 1]);
  for (const k of ['x', 'y', 'kind', 'value', 'points', 'combo', 'mult']) assert.ok(k in catches[0], 'catch.' + k);
  run(w, 3, H, () => hold(w, 400));
  assert.ok(w.drainEvents().some(e => e.type === 'miss' && e.combo === 2 && 'x' in e && 'y' in e));
  deq([w.combo, w.starsTotal, w.jar, w.missed], [0, 2, 2, 1], 'outside coin landed → combo reset');
  assert.ok(!w.items.includes(a) && !w.items.includes(b), 'removed after sinking');
  // a Spring Hop rim rising past a slowly RISING coin does not catch it
  const v = world(5); quiet(v); hold(v, 400);
  const r = dropAt(v, 'star', 400, v.snail.rimY - 3, -60);
  v.action();
  let caughtRising = false;
  run(v, 0.12, H, () => { hold(v, 400); if (r.state === 'caught' && r.vy <= 0) caughtRising = true; });
  assert.ok(!caughtRising && v.starsTotal === 0, 'rising coin not caught');
});
test('scoring: coin 10×mult, gold doubloon 50×mult (value 5); streak [0,8,20] → ×1..×3 with multup; a miss resets', () => {
  const w = world(4, { jarTargets: [999, 999, 999, 999] }); quiet(w); hold(w, 480);
  const ups = [], pts = [];
  for (let k = 1; k <= 22; k++) {
    dropAt(w, k === 21 ? 'gold' : 'star', 480); w.update(H);
    for (const e of w.drainEvents()) { if (e.type === 'catch') pts.push(e.points); if (e.type === 'multup') ups.push([k, e.mult]); }
  }
  deq(ups, [[8, 2], [20, 3]]);
  deq([pts[6], pts[7], pts[18], pts[19], pts[20], pts[21]], [10, 20, 20, 30, 150, 30]);
  deq([w.goldTotal, w.starsTotal, w.bestCombo, w.mult], [1, 22, 22, 3]);
  dropAt(w, 'star', 800, w.cfg.groundY - 20, 160);
  run(w, 0.3, H, () => hold(w, 480));
  assert.ok(w.drainEvents().some(e => e.type === 'miss' && e.combo === 22));
  deq([w.combo, w.mult, w.bestCombo], [0, 1, 22]);
});

test('coconut: a bonk costs a heart + streak + 1.2 s invuln; coconuts during invuln pop harmlessly; 0 hearts → dead', () => {
  const w = world(6); quiet(w); hold(w, 480);
  for (let k = 0; k < 9; k++) { dropAt(w, 'star', 480); w.update(H); }
  assert.strictEqual(w.mult, 2);
  dropAt(w, 'puff', 480); w.update(H);
  let ev = w.drainEvents();
  assert.ok(ev.some(e => e.type === 'zap' && e.hearts === 2 && 'x' in e));
  deq([w.hearts, w.combo, w.mult, w.zaps], [2, 0, 1, 1]);
  near(w.snail.invuln, 1.2, H * 1.5); assert.strictEqual(w.snail.frame, 'zap');
  dropAt(w, 'puff', 480); w.update(H);
  ev = w.drainEvents();
  assert.ok(!ev.some(e => e.type === 'zap') && ev.some(e => e.type === 'pop'), 'popped harmlessly');
  assert.strictEqual(w.hearts, 2);
  run(w, 1.3, H, () => hold(w, 480));
  dropAt(w, 'puff', 480); w.update(H); run(w, 1.3, H, () => hold(w, 480));
  dropAt(w, 'puff', 480); w.update(H);
  ev = w.drainEvents();
  assert.strictEqual(w.hearts, 0); assert.strictEqual(w.state, 'dead');
  assert.ok(ev.some(e => e.type === 'dead' && e.score === w.score));
  dropAt(w, 'star', 480); w.update(H); assert.strictEqual(w.starsTotal, 9, 'no catching when dead');
  assert.strictEqual(w.action(), false, 'no jet when dead');
});

test('chest full → jarfull, the cannon stops, flying coconuts pop, 1 s grace for flying coins → cleared (+hearts×100) → next weather after ~2.2 s', () => {
  const w = world(8); quiet(w); hold(w, 480);
  w.hearts = 2;
  w.jar = w.jarTarget - 1;
  const pf = dropAt(w, 'puff', 200, 250, 50), late = dropAt(w, 'star', 480, 300, 165);
  const pk = w._newItem('star', 700); w.items.push(pk);
  dropAt(w, 'star', 480); w.update(H);
  let ev = w.drainEvents().map(e => e.type);
  for (const k of ['catch', 'jarfull']) assert.ok(ev.includes(k), k);
  assert.ok(!ev.includes('cleared'), 'grace first');
  assert.strictEqual(pf.state, 'pop'); assert.ok(!w.items.includes(pk), 'peek removed');
  run(w, 0.95, H, () => hold(w, 480));
  assert.strictEqual(late.state === 'caught' || !w.items.includes(late), true, 'late star caught during the grace');
  assert.strictEqual(w.state, 'playing');
  run(w, 0.1, H, () => hold(w, 480));
  ev = w.drainEvents();
  const cl = ev.find(e => e.type === 'cleared');
  deq([cl.bonus, cl.level, w.state], [200, 0, 'cleared']);
  assert.ok(ev.some(e => e.type === 'heal' && e.hearts === 3), 'heal +1 on the first loop');
  assert.ok(w.score >= 20 + 200);
  const combo = w.combo, score = w.score;
  let zoneEv = null;
  run(w, 2.1, H, () => { for (const e of w.drainEvents()) if (e.type === 'zone') zoneEv = e; });
  assert.strictEqual(zoneEv, null, 'still celebrating at 2.1 s');
  run(w, 0.2, H, () => { for (const e of w.drainEvents()) if (e.type === 'zone') zoneEv = e; });
  deq(zoneEv, { type: 'zone', zone: 1, level: 1, lap: 0 });
  deq([w.level, w.zone, w.jar, w.jarTarget, w.combo, w.score, w.items.length], [1, 1, 0, 22, combo, score, 0]);
});

test('levels: zone = i % 4, chest 18/22/26/30 (easy 14/17/20/23, hard 22/26/30/34), loop ramp (+12 % fall, +0.12 puff; easy +0.06) capped', () => {
  const w = new PD.World({ seed: 1 });
  deq([0, 1, 2, 3].map(i => w.levelInfo(i).jarTarget), [18, 22, 26, 30]);
  deq([0, 1, 2, 3].map(i => w.levelInfo(i).zoneName), PD.ZONES);
  const e = new PD.World({ config: PD.DIFFICULTY.easy }), h = new PD.World({ config: PD.DIFFICULTY.hard });
  deq([0, 1, 2, 3].map(i => e.levelInfo(i).jarTarget), [14, 17, 20, 23]);
  deq([0, 1, 2, 3].map(i => h.levelInfo(i).jarTarget), [22, 26, 30, 34]);
  const a = w.levelInfo(0), b = w.levelInfo(4), z = w.levelInfo(80);
  deq([b.zone, b.lap, a.puffDelay, b.puffDelay], [0, 1, 20, 0]);
  near(b.fall / a.fall, 1.12, 1e-9);
  near(b.puffChance - a.puffChance, 0.12, 1e-9);
  near(e.levelInfo(4).puffChance - e.levelInfo(0).puffChance, 0.06, 1e-9);
  deq([w.cfg.puffCap, e.cfg.puffCap, h.cfg.puffCap, w.cfg.puffAim, h.cfg.puffAim], [0.48, 0.30, 0.52, 0.4, 0.6]);
  deq([z.puffChance, e.levelInfo(80).puffChance, h.levelInfo(80).puffChance], [0.48, 0.30, 0.52]);
  assert.ok(b.puffChance > a.puffChance && b.dropGap < a.dropGap);
  assert.ok(z.fall <= w.cfg.fallCap && z.puffChance <= w.cfg.puffCap && z.dropGap >= w.cfg.gapMin);
  assert.ok(e.levelInfo(0).fall < a.fall && h.levelInfo(0).fall > a.fall);
  w.startLevel(5); deq([w.level, w.zone, w.lap], [5, 1, 1]);
  deq([a.windMax, w.levelInfo(1).windMax > 0, w.levelInfo(2).windMax > 0], [0, false, true]);
});

// ---------- Jet Hop ----------
test('spring hop: impulse + gravity arc (apex ≈ 100 px, air ≈ 0.7 s), ×1.35 side speed, soft landing squash, recharge from landing', () => {
  const w = world(1); quiet(w); hold(w, 300);
  assert.strictEqual(w.action(), true);
  assert.strictEqual(w.action(), false, 'not while airborne');
  let apex = 0, t = 0, landed = -1, vmax = 0, flame = 0, frames = new Set();
  const ev0 = w.drainEvents(); assert.ok(ev0.some(e => e.type === 'jet' && e.x === 300));
  w.setTarget(null); w.setMove(1);
  run(w, 1, H, () => {
    apex = Math.max(apex, w.snail.hop); vmax = Math.max(vmax, w.snail.vx); flame = Math.max(flame, w.snail.flame); frames.add(w.snail.frame);
    near(w.snail.rimY, w.snail.y - 39, 1e-9);
    for (const e of w.drainEvents()) if (e.type === 'jetland') { landed = t; assert.ok(w.snail.squash > 0.6, 'landing squash'); }
    t += H;
  });
  near(apex, 100, 3, 'apex'); near(landed, 0.7, 0.03, 'air time');
  assert.ok(vmax > 380 * 1.3 && vmax <= 380 * 1.35 + 1e-9, 'airborne speed ' + vmax);
  assert.ok(flame > 0.9 && frames.has('jet'));
  near(w.snail.vx, 380, 1e-6, 'back to ground max after landing');
  // recharge 2.5 s from landing (jetcharged), cooldown counts down
  assert.ok(w.jet.charge < 1 && w.jet.cooldown > 0);
  let charged = -1;
  run(w, 2.5, H, () => { for (const e of w.drainEvents()) if (e.type === 'jetcharged') charged = t; t += H; });
  near(charged - landed, 2.5, 0.03, 'recharge');
  deq([w.jet.charge, w.jet.cooldown], [1, 0]);
  const e = world(1, PD.DIFFICULTY.easy); quiet(e); e.action(); run(e, 3, H);
  assert.ok(e.drainEvents().some(x => x.type === 'jetcharged'));
  near(e.jet.charge, 1, 0); assert.strictEqual(e.cfg.jetRecharge, 2.0);
});

test('spring hop: the rim rises with Rivet, so a hop catches a falling coin earlier (higher) than waiting', () => {
  const w = world(3); quiet(w); hold(w, 480);
  const st = dropAt(w, 'star', 480, 240, 165);
  w.action();
  let catchY = null;
  run(w, 1, H, () => { hold(w, 480); for (const e of w.drainEvents()) if (e.type === 'catch') catchY = e.y; });
  assert.ok(catchY !== null && catchY < 391 - 40, 'caught high ' + catchY);
  assert.strictEqual(st.state === 'caught' || !w.items.includes(st), true);
});

// ---------- wind ----------
test('wind: telegraph (gustwarn, ≈1.2 s) before every gust; first after 4 s; every 5–8 s; eased; coins drift, gold less; Rivet nudged ≤ 15 %', () => {
  const w = world(10, {}, 2); quiet(w);
  w._nextDrop = 1e9;
  let warnAt = null, gusts = [], firstWarn = null, maxJump = 0, last = w.wind.x;
  run(w, 60, H, () => {
    quiet(w);
    maxJump = Math.max(maxJump, Math.abs(w.wind.x - last)); last = w.wind.x;
    for (const e of w.drainEvents()) {
      if (e.type === 'gustwarn') { assert.strictEqual(warnAt, null); warnAt = w.levelTime; if (firstWarn === null) firstWarn = w.levelTime; assert.ok(e.dir === 1 || e.dir === -1); assert.strictEqual(w.wind.nextDir, e.dir); }
      if (e.type === 'gust') { assert.ok(warnAt !== null, 'gust without telegraph'); near(w.levelTime - warnAt, 1.2, 0.02, 'telegraph'); gusts.push({ t: w.levelTime, dir: e.dir, s: e.strength }); warnAt = null; assert.ok(Math.sign(w.wind.target) === e.dir); }
    }
    if (warnAt !== null) assert.ok(w.wind.warn > 0);
  });
  assert.ok(firstWarn >= 4 - 0.02 && firstWarn < 4.2, 'first warn ' + firstWarn);
  assert.ok(gusts.length >= 7, 'gusts ' + gusts.length);
  for (let i = 1; i < gusts.length; i++) { const d = gusts[i].t - gusts[i - 1].t; assert.ok(d >= 5 - 0.02 && d <= 8 + 0.02, 'gap ' + d); }
  assert.ok(gusts.some(g => g.s > 60) && new Set(gusts.map(g => g.dir)).size === 2);
  assert.ok(maxJump < 6, 'eased (max change per step ' + maxJump + ')');
  // drift: hold a strong wind, compare star vs gold
  const v = world(11, {}, 2); quiet(v); hold(v, 480);
  v.wind.x = v.wind.target = 100; v._windFrom = 100; v._windEase = 1; v._windNext = 1e9;
  const s = dropAt(v, 'star', 300, 120, 0), g = dropAt(v, 'gold', 300, 120, 0);
  run(v, 1.2, H, () => { v._windNext = 1e9; v.setTarget(70); });
  assert.ok(s.x - 300 > 18 && g.x - 300 > 8 && g.x - 300 < (s.x - 300) * 0.7, 'drift coin ' + (s.x - 300) + ' gold ' + (g.x - 300));
  // Rivet nudged a little when not steering, within 15 % of her max speed
  v.setTarget(null); v.setMove(0); v.snail.x = 480; run(v, 2, H, () => { v._windNext = 1e9; });
  assert.ok(v.snail.vx > 20 && v.snail.vx <= 0.15 * 380 + 1e-9, 'nudge ' + v.snail.vx);
  // calm weather has no wind
  const sun = world(1); run(sun, 20, 1 / 60); assert.strictEqual(sun.wind.x, 0);
  assert.ok(!sun.drainEvents().some(e => e.type === 'gust' || e.type === 'gustwarn'));
});

test('wind: coins bounce softly off the play-range sides (they stay where Rivet can reach)', () => {
  const w = world(12, {}, 2); quiet(w); hold(w, 480);
  w.wind.x = w.wind.target = 140; w._windFrom = 140; w._windEase = 1;
  const items = [];
  for (let k = 0; k < 6; k++) items.push(dropAt(w, 'star', 700 + k * 30, 110, 0));
  run(w, 3, H, () => { w._windNext = 1e9; w.setTarget(70); for (const it of items) if (it.state === 'fall') assert.ok(it.x <= 890 + 10.01, 'x ' + it.x); });
});

// ---------- fairness / drops ----------
test('fairness: no coconuts in the first 20 s of sunny; coin chains reachable at fairSpeed (calm < 1 %, wind < 6 %); puffs keep clear of stars; ≥ 1 gold per level', () => {
  let stars = 0, starsWind = 0, unfairWind = 0, unfair = 0, early = 0, conflicts = 0, noGold = 0, puffs = 0;
  for (let seed = 1; seed <= 10; seed++) {
    for (const lv of [0, 1, 2, 3]) {
      const w = world(seed, {}, lv); hold(w, 480);
      const placed = [];
      run(w, 120, 1 / 60, () => {
        hold(w, w.snail.x);
        // collect every star into the jar instantly (no catching needed for this test)
        for (const e of w.drainEvents()) if (e.type === 'peek') {
          const it = w.items.find(i => i.id === e.id);
          placed.push({ kind: it.kind, x: it.tx, t: it.tCross, born: w.levelTime });
          if (it.kind === 'puff' && lv === 0 && w.levelTime < 20) early++;
          if (it.kind !== 'puff') { w.jar = Math.min(w.jarTarget - 1, w.jar + 1); }
        }
        if (w.state !== 'playing') return false;
      });
      const cs = placed.filter(p => p.kind !== 'puff').sort((a, b) => a.t - b.t), ps = placed.filter(p => p.kind === 'puff');
      if (lv === 2) starsWind += cs.length; else stars += cs.length;
      puffs += ps.length;
      if (!cs.some(p => p.kind === 'gold')) noGold++;
      for (let i = 1; i < cs.length; i++) if (Math.abs(cs[i].x - cs[i - 1].x) > w.cfg.fairSlack + w.cfg.fairSpeed * (cs[i].t - cs[i - 1].t) + 1e-6) { if (lv === 2) unfairWind++; else unfair++; }
      for (const r of ps) for (const c of cs) if (Math.abs(r.t - c.t) < w.cfg.puffKeepDt && Math.abs(r.x - c.x) < w.cfg.puffKeepDx - 1e-6) conflicts++;
    }
  }
  assert.strictEqual(early, 0);
  assert.strictEqual(noGold, 0, 'levels without gold');
  assert.ok(puffs > 40, 'puffs ' + puffs);
  assert.ok(unfair / stars < 0.01, 'unfair star pairs ' + unfair + '/' + stars);
  // in wind a later gust can blow an earlier star off its promised spot (that is what Jet Hop is for)
  assert.ok(unfairWind / starsWind < 0.06, 'wind: unfair star pairs ' + unfairWind + '/' + starsWind);
  assert.ok(conflicts <= 2, 'puff-star conflicts ' + conflicts);
});

test('setPlayRange: targets only where Rivet can reach; aiming items re-aimed; ship sails inside; Rivet clamped', () => {
  const w = world(13); hold(w, 480);
  run(w, 3);
  const pk = w._newItem('star', 860); w._planPeek(pk); w.items.push(pk);
  w.snail.x = 880;
  w.setPlayRange(250, 710); w.drainEvents();
  deq([w.cfg.xMin, w.cfg.xMax, w.snail.x], [250, 710, 710]);
  assert.ok(pk.mark <= 700 + 1e-9 && pk.tx <= 700 + 1e-9, 'aim re-aimed ' + pk.mark);
  for (const it of w.items) if (it.state === 'fall') assert.ok(it.x >= 250 && it.x <= 710);
  let n = 0;
  const sr = w._shipRange();
  run(w, 60, 1 / 60, () => {
    for (const e of w.drainEvents()) if (e.type === 'peek') { n++; assert.ok(e.x >= 260 - 1e-9 && e.x <= 700 + 1e-9, 'peek x ' + e.x); }
    for (const it of w.items) if (it.state === 'fall') assert.ok(it.x >= 250 - 1e-9 && it.x <= 710 + 1e-9);
    assert.ok(w.ship.x >= sr[0] - 8 - 1e-9 && w.ship.x <= sr[1] + 8 + 1e-9, 'ship ' + w.ship.x);
    if (w.state !== 'playing') return false;
  });
  assert.ok(n >= 20);
  w.setPlayRange(70, 890); deq([w.cfg.xMin, w.cfg.xMax], [70, 890]);
  w.setPlayRange(400, 420); assert.ok(w.cfg.xMin <= 360 && w.cfg.xMax >= 600, 'minimum width kept');
});

test('mama: walks 22–30 px/s inside her range, eased turnarounds (no snap), stride ≈ strideLen (28 px), bob ≤ shipBob (1.8 px) twice per stride, roll ±0.02, nest launch point', () => {
  const w = world(21); hold(w, 480);
  const sr = w._shipRange(), c = w.cfg;
  let vmax = 0, maxDv = 0, turns = 0, lastDir = w.ship.dir, bobMin = 0, bobMax = -1, rollMax = 0, lastVx = w.ship.vx, xmin = 1e9, xmax = -1e9, fires = 0;
  let dist = 0, strideWraps = 0, fullStrides = 0, lastStride = w.ship.stride, lastX = w.ship.x, bobPeaks = 0, prevBob = 0, rising = false, maxBodyJump = 0;
  const body = s => s.bodyDY;
  let lastBody = body(w.ship);
  run(w, 120, H, () => {
    const s = w.ship;
    vmax = Math.max(vmax, Math.abs(s.vx)); maxDv = Math.max(maxDv, Math.abs(s.vx - lastVx)); lastVx = s.vx;
    if (s.dir !== lastDir) { turns++; assert.ok(Math.abs(s.vx) < 1, 'turns only when stopped'); lastDir = s.dir; }
    bobMin = Math.min(bobMin, s.bob); bobMax = Math.max(bobMax, s.bob); rollMax = Math.max(rollMax, Math.abs(s.roll - 0.03 * s.crouch * s.dir));
    xmin = Math.min(xmin, s.x); xmax = Math.max(xmax, s.x);
    dist += Math.abs(s.x - lastX); lastX = s.x;
    if (s.stride < lastStride) { strideWraps++; if (s.gait > 0.95) fullStrides++; } lastStride = s.stride;
    assert.ok(s.stride >= 0 && s.stride < 1 && s.crouch >= 0 && s.crouch <= 1 && s.recoil >= 0 && s.recoil <= 1);
    if (s.gait > 0.95) { if (s.bob < prevBob) rising = true; else if (s.bob > prevBob && rising) { bobPeaks++; rising = false; } } else rising = false;
    prevBob = s.bob;
    maxBodyJump = Math.max(maxBodyJump, Math.abs(body(s) - lastBody)); lastBody = body(s);
    near(s.muzzleX, s.x - 12 * s.dir, 1e-9); near(s.muzzleY, 206, 1e-9);
    for (const e of w.drainEvents()) if (e.type === 'fire') fires++;
    hold(w, 480);
    if (w.state !== 'playing') { w.jar = 0; }
  });
  assert.ok(vmax >= 22 && vmax <= 30 + 1e-9, 'pace ' + vmax);
  assert.ok(maxDv <= c.shipAccel * H + 1e-9, 'eased (dv/step ' + maxDv + ')');
  assert.ok(turns >= 2, 'turns ' + turns);
  assert.ok(xmin >= sr[0] - 8 && xmax <= sr[1] + 8 && xmax - xmin > (sr[1] - sr[0]) * 0.9, 'range ' + xmin + '..' + xmax);
  near(dist / Math.max(1, strideWraps), c.strideLen, 2, 'stride length');
  near(bobPeaks / fullStrides, 2, 0.1, 'two bobs per stride');
  assert.ok(bobMax <= 1e-9 && bobMin < -c.shipBob * 0.85 && bobMin >= -c.shipBob - 1e-9, 'bob up to shipBob px (negative = up) ' + bobMin);
  assert.ok(rollMax > 0.015 && rollMax <= 0.02 + 1e-9, 'roll ' + rollMax);
  assert.ok(maxBodyJump < 1.15, 'body never snaps (max ' + maxBodyJump.toFixed(2) + ' px per sub-step)');
  assert.ok(fires > 20);
  // crouch eases 0 → 1 during the telegraph (monotonic), releases after the launch; recoil = the *hup* hop
  const v = world(22); quiet(v); hold(v, 480);
  const it = v._newItem('star', 500); v._planPeek(it); v.items.push(it);
  const cr = []; run(v, 0.58, H, () => cr.push(v.ship.crouch));
  assert.ok(cr[0] < 0.05 && cr[cr.length - 1] > 0.9, 'crouch ' + cr[0] + ' → ' + cr[cr.length - 1]);
  for (let i = 1; i < cr.length; i++) assert.ok(cr[i] >= cr[i - 1] - 1e-9);
  near(v.ship.aim, v.ship.crouch, 0.05, 'aim follows the telegraph');
  let fired = false, lift = 0, hopEnd = null, t = 0;
  run(v, 0.6, H, () => {
    t += H;
    for (const e of v.drainEvents()) if (e.type === 'fire') { fired = true; t = 0; near(v.ship.recoil, 1, 0.02, 'recoil = 1 at the launch'); }
    if (fired) { lift = Math.max(lift, -v.ship.bodyDY); if (hopEnd === null && v.ship.recoil === 0) hopEnd = t; }
  });
  assert.ok(fired && lift > 2.5 && lift < 6, 'a small hop ' + lift.toFixed(2) + ' px');
  near(v.ship.bodyDY, v.ship.bob + 6 * v.ship.crouch - 8 * v.ship.recoil * (1 - v.ship.crouch), 1e-9);
  assert.ok(hopEnd > 0.3 && hopEnd < 0.4 && v.ship.crouch < 0.06, 'lands in ≈ 0.34 s ' + hopEnd);
  // standing still → no bob, no sway
  const st = world(23); quiet(st); st.ship.vx = 0; st.cfg.shipSpeed = [0, 0, 0, 0]; st._info.shipSpeed = 0;
  run(st, 1, H); assert.ok(Math.abs(st.ship.bob) < 1e-9 && Math.abs(st.ship.roll) < 1e-9, 'still when standing');
});
// ---------- Sprout the helper (the twist) ----------
// catch n eggs straight into Pebble's basket (instant, one sub-step each)
function feed(w, n) { for (let k = 0; k < n; k++) { dropAt(w, 'star', w.snail.rimX); w.update(H); hold(w, w.snail.x); } }
function evTypes(w, out) { for (const e of w.drainEvents()) out.push(e); return out; }

test('helper: enters at combo 5 from the far side (off-screen, eased walk-in), helps, catches a far egg + a golden egg and scores them like Pebble', () => {
  const w = world(4, { jarTargets: [999, 999, 999, 999] }); quiet(w); hold(w, 200);
  const H = w.helper, c = w.cfg, ev = [];
  feed(w, 4); evTypes(w, ev);
  assert.strictEqual(H.on, false); assert.ok(!ev.some(e => e.type === 'helper'));
  feed(w, 1); evTypes(w, ev);
  const he = ev.find(e => e.type === 'helper');
  assert.ok(he && he.side === 1 && he.x >= c.xMax + 79, 'enters from the right (far from Pebble at x 200) ' + JSON.stringify(he));
  deq([H.on, H.state, w.combo, H.timeLeft > 13.9, H.face], [true, 'enter', 5, true, -1]);
  let lastX = H.x, lastVx = H.vx, maxDv = 0, maxDx = 0;
  const watch = () => { maxDv = Math.max(maxDv, Math.abs(H.vx - lastVx)); maxDx = Math.max(maxDx, Math.abs(H.x - lastX)); lastVx = H.vx; lastX = H.x; };
  run(w, 1.5, H_, () => { hold(w, 200); watch(); });
  assert.strictEqual(H.state, 'help');
  assert.ok(H.x > c.xMax - 120 && H.x <= c.xMax && Math.abs(H.x - w.snail.x) >= c.helperMinGap, 'idles on her side ' + H.x);
  assert.ok(Math.abs(H.vx) < 5 && H.frame === 'idle', 'settled');
  near(H.rimX, H.x + 46 * H.face, 1e-9); near(H.rimY, 376, 1e-9); near(H.y, 428, 1e-9);
  // a far egg: she claims it, walks under it, catches it at her rim
  const it = w._newItem('star', 560); w._planPeek(it); w.items.push(it);
  let claimed = false, caught = null, frames = new Set();
  run(w, 4, H_, () => {
    hold(w, 200); watch(); frames.add(H.frame);
    if (it.claim === 'helper' && it.state !== 'caught') claimed = true;
    for (const e of w.drainEvents()) if (e.type === 'helpercatch') caught = e; else assert.ok(e.type !== 'catch' && e.type !== 'miss', e.type);
    if (caught && it.state === 'caught' && it.t > 0 && w.items.includes(it)) { near(it.x, H.rimX + it._off, 1e-9, 'sinks into her basket'); }
  });
  assert.ok(claimed && caught, 'claimed + caught');
  for (const k of ['id', 'kind', 'x', 'y', 'value', 'points']) assert.ok(k in caught, 'helpercatch.' + k);
  deq([caught.id, caught.kind, caught.value, caught.points, caught.y, w.combo, w.jar, w.starsTotal, H.catches, w.helperCatches, it.claim], [it.id, 'star', 1, 10, 376, 6, 6, 6, 1, 1, 'helper']);
  assert.ok(frames.has('walk') && frames.has('catch'), 'walk + catch frames ' + [...frames]);
  assert.ok(maxDv <= c.helperAccel * H_ + 1e-6, 'eased (dv/step ' + maxDv + ')');
  assert.ok(maxDx <= c.helperSpeed * H_ + 1e-6, 'never faster than 230 px/s');
  // a golden egg far away → 5 × points, and the multiplier counts (combo 7 → ×1 on Normal; push the combo to 8 first)
  feed(w, 1); w.drainEvents();
  const g = w._newItem('gold', 450); w._planPeek(g); w.items.push(g);
  let gc = null, mu = false;
  run(w, 4, H_, () => { hold(w, 200); for (const e of w.drainEvents()) { if (e.type === 'helpercatch') gc = e; if (e.type === 'multup') mu = true; } });
  assert.ok(gc && gc.kind === 'gold' && gc.points === 100 && w.combo === 8 && w.mult === 2 && mu, 'gold 5 × 10 × ×2 ' + JSON.stringify(gc));
  deq([w.goldTotal, w.score], [1, 50 + 10 + 10 + 100]);
});

test('helper: never targets pinecones (a pinecone into her leaf bounces off harmlessly: helperbounce); Pebble always gets an egg both could catch; eggs near Pebble are his', () => {
  const w = world(5, { jarTargets: [999, 999, 999, 999] }); quiet(w); hold(w, 200);
  const H = w.helper; feed(w, 5); run(w, 1.5, H_, () => hold(w, 200)); w.drainEvents();
  // far pinecone: never claimed, she does not walk to it
  const pc = w._newItem('puff', 560); w._planPeek(pc); w.items.push(pc);
  const x0 = H.x;
  run(w, 1.2, H_, () => { hold(w, 200); assert.strictEqual(pc.claim, null); });
  assert.ok(Math.abs(H.x - x0) < 2, 'stays put');
  w.items.length = 0;
  // a pinecone falling straight into her basket bounces off: no heart, no streak loss, counted as popped
  const hearts = w.hearts, combo = w.combo, popped = w.puffsPopped;
  const p = dropAt(w, 'puff', H.rimX, H.rimY - 0.5, 160); w.update(H_);
  const ev = w.drainEvents();
  const b = ev.find(e => e.type === 'helperbounce');
  assert.ok(b && !ev.some(e => e.type === 'zap' || e.type === 'helperleave'), JSON.stringify(ev));
  deq([p.state, w.hearts, w.combo, w.puffsPopped, H.state], ['pop', hearts, combo, popped + 1, 'help']);
  let maxUp = 0; const py = p.y;
  run(w, 0.7, H_, () => { hold(w, 200); if (w.items.includes(p)) maxUp = Math.max(maxUp, py - p.y); });
  assert.ok(maxUp > 5 && !w.items.includes(p), 'a little bounce, then it fades ' + maxUp);
  // an egg near Pebble is never claimed
  const e = w._newItem('star', 300); w._planPeek(e); w.items.push(e);
  run(w, 4, H_, () => { hold(w, 300); assert.strictEqual(e.claim, null); });
  assert.ok(w.drainEvents().some(x => x.type === 'catch' && x.id === e.id));
  // both could catch it: put Sprout's rim right over Pebble's → Pebble gets it ('catch', not 'helpercatch')
  hold(w, 600); H.x = H._px = 600 - 46 * H.face; w._helperRim(); H._prx = H.rimX; H.target = null;
  const both = dropAt(w, 'star', 600, 370, 200);
  run(w, 0.2, H_, () => { hold(w, 600); H.x = H._px = 600 - 46 * H.face; H.vx = 0; w._helperRim(); H._prx = H.rimX; });
  const ev2 = w.drainEvents();
  assert.ok(ev2.some(x => x.type === 'catch' && x.id === both.id) && !ev2.some(x => x.type === 'helpercatch'), 'Pebble first');
});

test('helper: leaves on a miss (streak) and on time-out (14 s; Easy 16, Hard 12) through the nearer side; cooldown helperCooldown (12 s); returns only at the next multiple of 5 (combo 10)', () => {
  const w = world(6, { jarTargets: [999, 999, 999, 999] }); quiet(w); hold(w, 200);
  const H = w.helper, c = w.cfg; feed(w, 5); run(w, 1.5, H_, () => hold(w, 200)); w.drainEvents();
  const claimEgg = w._newItem('star', 600); w._planPeek(claimEgg); w.items.push(claimEgg);
  run(w, 0.2, H_, () => hold(w, 200));
  assert.strictEqual(claimEgg.claim, 'helper');
  // an egg nobody can catch lands → streak broken → she leaves (claims released)
  dropAt(w, 'star', 420, c.groundY - 20, 160);
  let leave = null;
  run(w, 0.3, H_, () => { hold(w, 200); for (const e of w.drainEvents()) if (e.type === 'helperleave') leave = e; });
  assert.ok(leave && leave.reason === 'streak', JSON.stringify(leave));
  deq([H.state, w.combo, claimEgg.claim], ['leave', 0, null]);
  near(H.cooldown, c.helperCooldown - 0.3, 0.3);
  let maxSp = 0;
  run(w, 3, H_, () => { hold(w, 200); maxSp = Math.max(maxSp, Math.abs(H.vx)); });
  deq([H.on, H.state], [false, 'off']);
  assert.ok(maxSp > 280 && maxSp <= 300 + 1e-9, 'trots off at 300 px/s ' + maxSp);
  w.items.length = 0;
  // during the cooldown: combo 5 does not call her
  feed(w, 5); assert.ok(H.cooldown > 0 && !H.on, 'cooldown ' + H.cooldown);
  run(w, c.helperCooldown, H_, () => hold(w, 200)); assert.strictEqual(H.cooldown, 0);
  feed(w, 4); assert.ok(!H.on, 'combo 9: not yet');
  feed(w, 1); assert.ok(H.on && H.state === 'enter' && w.combo === 10, 'back at combo 10');
  // time-out
  w.drainEvents(); let tl = null, t = 0;
  run(w, 16, H_, () => { hold(w, 200); t += H_; for (const e of w.drainEvents()) if (e.type === 'helperleave') tl = { e, t }; });
  assert.ok(tl && tl.e.reason === 'time', 'time-out'); near(tl.t, 14, 0.02);
  const ez = new PD.World({ config: PD.DIFFICULTY.easy }), hd = new PD.World({ config: PD.DIFFICULTY.hard });
  deq([ez.cfg.helperTime, w.cfg.helperTime, hd.cfg.helperTime], [16, 14, 12]);
  // a pinecone bonk on Pebble also breaks the streak → she leaves
  const z = world(7, { jarTargets: [999, 999, 999, 999] }); quiet(z); hold(z, 200); feed(z, 5); run(z, 1.5, H_, () => hold(z, 200)); z.drainEvents();
  dropAt(z, 'puff', z.snail.rimX); z.update(H_);
  assert.ok(z.drainEvents().some(e => e.type === 'helperleave' && e.reason === 'streak'));
});

test('helper: level clear sends her off silently, startLevel / reset remove her; she enters from the left when Pebble is on the right', () => {
  const w = world(8); quiet(w); hold(w, 200);
  const H = w.helper; feed(w, 5); run(w, 1.2, H_, () => hold(w, 200));
  w.jar = w.jarTarget - 1; w.drainEvents();
  feed(w, 1);
  const ev = [];
  run(w, 4, H_, () => { hold(w, 200); evTypes(w, ev); });
  assert.ok(ev.some(e => e.type === 'cleared') && ev.some(e => e.type === 'zone'));
  assert.ok(!ev.some(e => /^helper/.test(e.type)), 'no helper events ' + ev.filter(e => /^helper/.test(e.type)).map(e => e.type));
  deq([H.on, H.state, H.cooldown, w.level], [false, 'off', 0, 1]);
  feed(w, 0);
  const v = world(9); quiet(v); hold(v, 800); feed(v, 5);
  const he = v.drainEvents().find(e => e.type === 'helper');
  assert.ok(he.side === -1 && v.helper.x <= v.cfg.xMin - 79 && v.helper.face === 1, 'from the left');
  v.startLevel(2); deq([v.helper.on, v.helper.state], [false, 'off']);
  feed(v, 5); assert.ok(v.helper.on); v.reset(); deq([v.helper.on, v.helper.state, v.helper.cooldown], [false, 'off', 0]);
});

test('helper: deterministic for any dt partition (she uses no random numbers of her own)', () => {
  function script(dt, helperCombo) {
    const w = new PD.World({ seed: 91, config: { helperCombo, helperCooldown: 1 } });
    const seq = [];
    const total = Math.round(90 / dt);
    for (let i = 0; i < total; i++) {
      if (w.steps % 12 === 0) {                 // a simple deterministic player: go to the soonest egg near the left half
        let best = null;
        for (const it of w.items) {
          if (it.kind === 'puff' || (it.state !== 'peek' && it.state !== 'fall')) continue;
          const pr = w.predict(it, 391);
          if (pr && pr.x < 560 && (!best || pr.t < best.t)) best = pr;
        }
        w.setTarget(best ? best.x : 300);
      }
      w.update(dt);
      for (const e of w.drainEvents()) if (e.type === 'aim') seq.push([e.id, e.kind, +e.mark.toFixed(6)]);
    }
    const H = w.helper;
    return { snap: w.snapshot(), h: [H.state, H.x, H.vx, H.face, H.catches, H.timeLeft, H.cooldown], hc: w.helperCatches, hv: w.helperVisits, seq };
  }
  const a = script(1 / 60, 2), b = script(1 / 120, 2), c = script(1 / 30, 2);
  deq(a, b); deq(a, c);
  assert.ok(a.hc > 0 && a.hv > 1, 'she helped ' + a.hc + ' eggs in ' + a.hv + ' visits');
});

// ---------- bot ----------
test('bot: skill 1 clears the first loop (sunny → snow) on Normal; plays only through the input API', () => {
  let ok = 0, hearts = 0; const N = 10;
  for (let s = 1; s <= N; s++) { const r = playGame(s, 'normal', 1, 600, 4); if (r.w.level >= 4) ok++; hearts += r.w.hearts; }
  assert.ok(ok >= N - 1, 'skill 1 cleared the loop ' + ok + '/' + N);
  const r = playGame(3, 'normal', 1, 200);
  for (const k of ['decisions', 'catches', 'gold', 'misses', 'zaps', 'jets', 'jetCatches', 'levels', 'deaths', 'maxLevel']) assert.ok(k in r.bot.stats, k);
  assert.ok(r.bot.stats.catches > 60 && r.bot.stats.catches / (r.bot.stats.catches + r.bot.stats.misses) > 0.9);
  assert.ok(r.bot.stats.jets > 0 && r.bot.stats.jetCatches > 0, 'uses Jet Hop');
  console.log('      skill 1 Normal loop cleared ' + ok + '/' + N + ', avg hearts ' + (hearts / N).toFixed(1) + '; 200 s: ' + JSON.stringify(r.bot.stats));
});

test('bot: skill 0.5 on Easy clears sunny; a still Rivet misses most coins and eventually loses', () => {
  let ok = 0; const N = 10;
  for (let s = 1; s <= N; s++) if (playGame(s + 50, 'easy', 0.5, 200, 1).w.level >= 1) ok++;
  assert.ok(ok >= N - 1, 'skill 0.5 easy sunny ' + ok + '/' + N);
  const w = new PD.World({ seed: 21 }); let t = 0;
  while (w.state !== 'dead' && t < 3600) { w.setTarget(480); w.update(1 / 30); t += 1 / 30; }
  assert.ok(w.missed > w.starsTotal, 'standing still misses most stars');
  assert.strictEqual(w.state, 'dead', 'standing still must not survive forever (' + t.toFixed(0) + ' s, level ' + w.level + ')');
});

test('bot + helper: the bot leaves Sprout’s eggs to her while she helps; 10 minutes fast (4 games, all difficulties), bounded, no NaN, she helps every game', () => {
  const t0 = process.hrtime.bigint();
  let visits = 0, hcatches = 0, conflicts = 0, checks = 0;
  for (const [seed, diff, skill] of [[41, 'normal', 0.8], [42, 'easy', 0.5], [43, 'hard', 1], [44, 'normal', 0.3]]) {
    const w = new PD.World({ seed, config: PD.DIFFICULTY[diff] }), bot = new PD.Bot(w, { skill, seed }), Hh = w.helper, c = w.cfg;
    let gameVisits = 0, maxI = 0;
    for (let i = 0; i < 60 * 150; i++) {
      const d0 = bot.stats.decisions;
      bot.step(1 / 60);
      if (bot.stats.decisions !== d0 && Hh.on && Hh.state !== 'leave') for (const p of bot.plan) {   // right after a decision
        const it = w.items.find(q => q.id === p.id); checks++;
        if (it && it.claim === 'helper') conflicts++;
      }
      w.update(1 / 60);
      for (const e of w.drainEvents()) if (e.type === 'helper') gameVisits++;
      maxI = Math.max(maxI, w.items.length);
      for (const v of [Hh.x, Hh.vx, Hh.rimX, Hh.rimY, Hh.timeLeft, Hh.cooldown, Hh._px, w.ship.stride, w.ship.crouch, w.ship.bodyDY, w.score]) assert.ok(isFinite(v), 'NaN');
      assert.ok(Hh.x >= c.xMin - c.helperEdge - 12 && Hh.x <= c.xMax + c.helperEdge + 12, 'helper x ' + Hh.x);
      assert.ok(['off', 'enter', 'help', 'leave'].includes(Hh.state) && ['idle', 'walk', 'catch'].includes(Hh.frame));
      assert.ok(Hh.on === (Hh.state !== 'off'));
      assert.ok(Hh.vx * Hh.face >= -c.helperBackSpeed - 1e-6, 'no fast moonwalk: backward ' + (Hh.vx * Hh.face));
      let claims = 0; for (const it of w.items) if (it.claim === 'helper' && (it.state === 'peek' || it.state === 'fall')) claims++;
      assert.ok(claims <= 1, 'one claim at a time');
      if (!Hh.on || Hh.state === 'leave') assert.strictEqual(claims, 0, 'claims released when she leaves');
      if (w.state === 'dead') w.reset();
    }
    assert.ok(gameVisits > 0, diff + ' visits'); assert.ok(maxI <= 12);
    visits += gameVisits; hcatches += w.helperCatches;
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.strictEqual(conflicts, 0, 'bot planned a helper egg ' + conflicts + '/' + checks);
  assert.ok(hcatches > 0, 'helper catches ' + hcatches);
  assert.ok(ms < 6000, 'took ' + ms.toFixed(0) + ' ms');
  console.log('      10 min bot+helper in ' + ms.toFixed(0) + ' ms; visits ' + visits + ', helper catches ' + hcatches);
});

test('first level is easy: Spring on Easy cleared by a weak bot (skill 0.2–0.5) and on Normal by skill 0.5; Sprout helps on the way', () => {
  for (const [diff, skill, need] of [['easy', 0.2, 9], ['easy', 0.5, 10], ['normal', 0.5, 9]]) {
    let ok = 0, helped = 0, hearts = 0;
    for (let s = 1; s <= 10; s++) { const r = playGame(s + 70, diff, skill, 240, 1); if (r.w.level >= 1) ok++; if (r.w.helperVisits > 0) helped++; hearts += r.w.hearts; }
    assert.ok(ok >= need, diff + ' ' + skill + ' cleared Spring ' + ok + '/10');
    assert.ok(helped >= 8, 'Sprout came ' + helped + '/10');
    console.log('      ' + diff + ' skill ' + skill + ': Spring cleared ' + ok + '/10, Sprout came in ' + helped + '/10, avg hearts left ' + (hearts / 10).toFixed(1));
  }
});

// ---------- interpolation ----------
test('interpolation: _px/_py saved at the start of each sub-step for snail, ship, helper and items', () => {
  const w = world(9); hold(w, 480); run(w, 4);
  w._helperEnter();
  w.setTarget(800); w.action();
  const x0 = w.snail.x, y0 = w.snail.y, ys = w.items.map(i => [i, i.y]), sx = w.ship.x, hx = w.helper.x;
  w.update(H);
  assert.strictEqual(w.snail._px, x0); assert.strictEqual(w.snail._py, y0); assert.strictEqual(w.ship._px, sx); assert.strictEqual(w.helper._px, hx);
  assert.ok(w.helper.x !== hx, 'she moved');
  for (const [i, y] of ys) if (w.items.includes(i)) assert.strictEqual(i._py, y);
  assert.ok(w._acc >= 0 && w._acc < w.cfg.step);
});

// ---------- weather ----------
const ENV = (k) => ({ wind: { x: 90 * Math.sin(k / 200), level: Math.abs(Math.sin(k / 200)), warn: (k % 400) < 70 ? 1 : 0, nextDir: 1 },
  snail: { x: 480, y: 400, vx: 100, vy: -200, face: 1, flame: (k % 90) < 30 ? 1 : 0 } });

test('weather: every zone has its ambient life with §4.3 sprite names; bounded < 180 even with fx spam', () => {
  const need = [['petal', 'mote', 'sparkle'], ['rain', 'splash'], ['streak', 'leaf'], ['snowflake']];
  const ok = new Set(PD.Weather.SPRITES);
  for (let z = 0; z < 4; z++) {
    const wx = new PD.Weather({ seed: z + 1 });
    wx.setZone(z, { instant: true });
    let maxN = 0; const seen = new Set();
    for (let k = 0; k < 900; k++) {
      if (k % 20 === 0) { wx.burst('confetti', 480, 300, 20); wx.burst('sparkle', 300, 380, 12); wx.burst('dizzy', 400, 380, 3); wx.burst('cannon', 520, 256, 6, { dir: 1 }); }
      wx.update(1 / 60, ENV(k)); maxN = Math.max(maxN, wx.particles.length);
      for (const p of wx.particles) seen.add(p.sprite);
    }
    assert.ok(maxN < 180, 'zone ' + z + ' max ' + maxN);
    for (const s of need[z].concat(['puff', 'confetti', 'sand', 'dizzy'])) assert.ok(seen.has(s), 'zone ' + z + ' has ' + s);
    for (const p of wx.particles) {
      for (const k of ['sprite', 'x', 'y', 'size', 'rot', 'flipX', 'alpha', 'layer']) assert.ok(k in p && (typeof p[k] === 'string' || isFinite(p[k])), k);
      assert.ok(ok.has(p.sprite), 'sprite ' + p.sprite);
      assert.ok(p.layer === 'back' || p.layer === 'front');
      assert.ok(p.alpha >= 0 && p.alpha <= 1);
      if ('sy' in p) assert.ok(p.sy > 0 && p.sy <= 1);
      if (p.sprite === 'confetti') assert.ok(typeof p.color === 'string');
    }
    assert.ok(typeof wx.ambient.fog === 'number');
  }
  // handover between the two busiest zones + fx still bounded
  const wx = new PD.Weather({ seed: 9 }); wx.setZone(3, { instant: true }); wx.update(1); wx.setZone(1);
  let m = 0; for (let k = 0; k < 120; k++) { wx.burst('confetti', 480, 300, 24); wx.update(1 / 60, ENV(k)); m = Math.max(m, wx.particles.length); }
  assert.ok(m < 180, 'handover max ' + m);
});

test('weather: rain in 2 depth layers with a slant + sand splashes + sea rings; snow in 3 depth layers with pendulum drift', () => {
  const r = new PD.Weather({ seed: 2 }); r.setZone(1, { instant: true });
  const drops = r.particles.filter(p => p.kind === 'rain');
  const back = drops.filter(p => p.layer === 'back'), front = drops.filter(p => p.layer === 'front');
  assert.ok(back.length >= 20 && front.length >= 10);
  assert.ok(Math.max(...back.map(p => p.size)) < Math.min(...front.map(p => p.size)), 'front drops bigger');
  r.update(0.5);
  assert.ok(r.particles.filter(p => p.kind === 'rain').every(p => p.rot < 0), 'slanted');
  const sp = r.particles.filter(p => p.sprite === 'splash' && p.layer === 'front');
  assert.ok(sp.length > 0 && sp.every(p => p.y >= 480 && p.y <= 496), 'splashes on the sand');
  const rings = r.particles.filter(p => p.sprite === 'splash' && p.layer === 'back');
  assert.ok(rings.length > 0 && rings.every(p => p.y >= 398 && p.y <= 432 && p.sy < 0.5), 'flat rings on the stream');
  const s = new PD.Weather({ seed: 3 }); s.setZone(3, { instant: true });
  const depths = new Set(s.particles.filter(p => p.kind === 'flake').map(p => p.depth));
  assert.strictEqual(depths.size, 3);
  const near1 = s.particles.find(p => p.kind === 'flake' && p.depth === 1 && p.y < 180), far = s.particles.find(p => p.kind === 'flake' && p.depth === 0.3 && p.y < 180);
  const xs = [], y0n = near1.y, y0f = far.y;
  for (let k = 0; k < 300; k++) { s.update(1 / 60); xs.push(near1.x - near1.x0); }
  assert.ok(Math.max(...xs) > 4 && Math.min(...xs) < -4, 'pendulum drift');
  assert.ok(near1.y - y0n > (far.y - y0f) * 1.8, 'near flakes fall faster');
});

test('weather: wind streaks + many maple leaves follow wind.x and tumble faster in a gust (preview during the telegraph); spring petals pendulum-fall, sparse, back + front; pollen wanders', () => {
  const wx = new PD.Weather({ seed: 4 }); wx.setZone(2, { instant: true });
  const envR = { wind: { x: 110, level: 1, warn: 0 } };
  wx.update(2, envR);
  const st = wx.particles.filter(p => p.kind === 'streak'), x0 = st.map(p => p.x);
  const pet = wx.particles.filter(p => p.kind === 'leaf'), px0 = pet.map(p => p.x0);
  wx.update(1 / 60, envR);
  assert.ok(st.every((p, i) => p.x > x0[i] || p.age < 0.05) && st.every(p => p.flipX === 1), 'streaks blow right');
  const strongA = st.reduce((a, p) => a + p.alpha, 0);
  wx.update(0.5, envR);
  assert.ok(pet.length >= 15, 'many leaves ' + pet.length);
  assert.ok(pet.filter((p, i) => wx.particles.includes(p) && p.x0 > px0[i]).length >= pet.length * 0.6, 'leaves carried right');
  // leaves spin faster in a strong wind than in calm air
  const spinOf = (wind) => { const q = new PD.Weather({ seed: 14 }); q.setZone(2, { instant: true }); q.update(1.5, { wind }); const L = q.particles.filter(p => p.kind === 'leaf'), r0 = L.map(p => p.rot0); q.update(1, { wind }); return L.reduce((a, p, i) => a + Math.abs(p.rot0 - r0[i]), 0) / L.length; };
  assert.ok(spinOf({ x: 110, level: 1, warn: 0 }) > 1.8 * spinOf({ x: 0, level: 0, warn: 0 }), 'tumble with the wind');
  const calm = new PD.Weather({ seed: 4 }); calm.setZone(2, { instant: true });
  calm.update(2, { wind: { x: 0, level: 0, warn: 0 } });
  const calmA = calm.particles.filter(p => p.kind === 'streak').reduce((a, p) => a + p.alpha, 0);
  assert.ok(strongA > calmA * 2.5, 'streaks show the wind strength ' + strongA.toFixed(2) + ' vs ' + calmA.toFixed(2));
  calm.update(0.3, { wind: { x: 0, level: 0, warn: 1, nextDir: -1 } });
  assert.strictEqual(calm.windDir, -1, 'telegraph previews the new direction');
  const sun = new PD.Weather({ seed: 5 }); sun.setZone(0, { instant: true });
  const m = sun.particles.find(p => p.kind === 'mote'), mx = m.x, my = m.y;
  const pts = sun.particles.filter(p => p.kind === 'petal');
  assert.ok(pts.length >= 6 && pts.length <= 14 && pts.some(p => p.layer === 'back') && pts.some(p => p.layer === 'front'), 'sparse petals, both layers');
  assert.ok(pts.every(p => p.sprite === 'petal'));
  const pk = pts.find(p => p.y < 250), py0 = pk.y, dxs = [], flips = new Set();
  for (let k = 0; k < 240; k++) { sun.update(1 / 60); dxs.push(pk.x - pk.x0); flips.add(Math.sign(pk.flipX)); assert.ok(Math.abs(pk.flipX) >= 0.3 - 1e-9 && Math.abs(pk.flipX) <= 1); }
  assert.ok(Math.max(...dxs) > 5 && Math.min(...dxs) < -5 && flips.size === 2, 'pendulum sway + tumble');
  assert.ok(pk.y - py0 > 30 && pk.y - py0 < 160, 'slow fall ' + (pk.y - py0));
  assert.ok(Math.hypot(m.x - mx, m.y - my) > 2, 'pollen wanders');
  assert.ok(sun.particles.filter(p => p.layer === 'front').length <= 6, 'spring is calm');
  const gl = sun.particles.filter(p => p.kind === 'glint');
  assert.ok(gl.every(p => p.y >= 390 && p.y <= 434), 'glints on the stream');
});

test('weather: Frog Hop grass bits at the feet (auto from snail.flame near the ground, or jet()); the *hup* dust rises + drifts with the wind, straw bits fly; dizzy stars circle', () => {
  const wx = new PD.Weather({ seed: 6, autoJet: true });
  wx.update(0.1, { snail: { x: 400, y: 420, vx: 200, vy: -300, face: 1, flame: 1 } });
  const sd = wx.particles.filter(p => p.zone === -1 && p.sprite === 'sand');
  assert.ok(sd.length >= 2, 'auto sand ' + sd.length);
  assert.ok(sd.every(p => Math.abs(p.x - 400) < 30 && p.y > 470), 'at the feet on the sand');
  assert.ok(sd.some(p => p.vx < 0) && sd.some(p => p.vx > 0), 'kicked to both sides');
  const fresh = new PD.Weather({ seed: 3, autoJet: false }); fresh.jet(400, 492, 1);
  const fs0 = fresh.particles.filter(q => q.sprite === 'sand'), fy0 = fs0.map(q => q.y);
  fresh.update(0.05, {});
  assert.ok(fs0.every((q, i) => q.y < fy0[i]), 'thrown up');
  fresh.update(1.2, {}); assert.ok(fs0.every(q => !fresh.particles.includes(q)), 'gone');
  const high = new PD.Weather({ seed: 6 });
  high.update(0.2, { snail: { x: 400, y: 340, vx: 0, vy: -300, face: 1, flame: 1 } });
  assert.strictEqual(high.particles.filter(q => q.zone === -1).length, 0, 'no sand when high above the beach');
  const b = new PD.Weather({ seed: 7, autoJet: false });
  b.update(0.2, { snail: { x: 400, y: 425, vx: 0, vy: 0, face: 1, flame: 1 } });
  assert.strictEqual(b.particles.filter(q => q.zone === -1).length, 0, 'autoJet:false');
  b.jet(400, 380, 1, { face: -1 });
  assert.ok(b.particles.filter(q => q.sprite === 'sand').every(q => q.y >= 485), 'jet() clamps to the sand');
  // cannon smoke: rises and follows the wind
  const cw = new PD.Weather({ seed: 8 });
  cw.burst('cannon', 500, 206, 6, { dir: 1 });
  const sm = cw.particles.filter(q => q.zone === -1 && q.sprite === 'puff');
  assert.strictEqual(sm.length, 6);
  const straw = cw.particles.filter(q => q.zone === -1 && q.sprite === 'sand');
  assert.ok(straw.length >= 2 && straw.every(q => q.vy < 0), 'straw bits flicked up');
  const sy0 = sm.map(q => q.y), sx0 = sm.map(q => q.x);
  for (let k = 0; k < 40; k++) cw.update(1 / 60, { wind: { x: 110, level: 1, warn: 0 } });
  assert.ok(sm.filter((q, i) => q.y < sy0[i]).length >= 5, 'dust rises');
  assert.ok(sm.filter((q, i) => q.x > sx0[i]).length >= 4, 'dust drifts with the wind ' + sm.map((q, i) => (q.x - sx0[i]).toFixed(1)));
  assert.ok(sm.every(q => q.size > q.size0), 'dust grows');
  // dizzy stars orbit around a centre above the head
  const dz = new PD.Weather({ seed: 9 }); dz.burst('dizzy', 300, 360, 3);
  const st = dz.particles.filter(q => q.sprite === 'dizzy');
  assert.strictEqual(st.length, 3);
  const ang0 = st.map(q => Math.atan2((q.y - q.cy) / 0.35, q.x - q.cx));
  dz.update(0.2);
  st.forEach((q, i) => { assert.ok(Math.hypot(q.x - q.cx, (q.y - q.cy) / 0.35) < 27); assert.ok(Math.abs(Math.atan2((q.y - q.cy) / 0.35, q.x - q.cx) - ang0[i]) > 0.3, 'orbits'); });
  for (const k of ['sparkle', 'twinkle', 'zap', 'dizzy', 'puff', 'cannon', 'splash', 'confetti', 'sand']) {
    const n0 = b.particles.length; b.burst(k, 300, 300, 6); assert.ok(b.particles.length > n0, 'burst ' + k);
  }
});
test('weather: smooth zone hand-over, setSeason alias, deterministic for any dt partition', () => {
  const wx = new PD.Weather({ seed: 2 });
  wx.update(1);
  wx.setSeason(3);
  wx.update(0.5);
  const mix = new Set(wx.particles.filter(p => p.zone >= 0).map(p => p.zone));
  assert.ok(mix.has(0) && mix.has(3), 'both during hand-over');
  wx.update(4);
  assert.ok(wx.particles.every(p => p.zone === 3 || p.zone === -1), 'old zone gone');
  assert.strictEqual(wx.zone, 3); assert.strictEqual(wx.season, 3);
  const sim = (k) => {
    const a = new PD.Weather({ seed: 5 }); let step = 0;
    const env = { wind: { x: 80, level: 0.7, warn: 0 }, snail: { x: 300, y: 390, vx: 50, vy: -100, face: 1, flame: 0.6 } };
    while (step < 900) {
      if (step === 300) a.setZone(1); if (step === 600) a.setZone(2);
      a.update(k / 60, env); step += k;
    }
    return a.particles;
  };
  deq(sim(1), sim(3)); deq(sim(1), sim(5));
});

// ---------- performance ----------
test('performance: 10 minutes of game time (world + bot + weather) in ~2 s, bounded, no NaN', () => {
  const t0 = process.hrtime.bigint();
  const w = new PD.World({ seed: 31 });
  const bot = new PD.Bot(w, { skill: 0.8, seed: 31 });
  const wx = new PD.Weather({ seed: 31 });
  let maxP = 0, maxI = 0, games = 1;
  for (let i = 0; i < 60 * 600; i++) {
    bot.step(1 / 60); w.update(1 / 60);
    for (const e of w.drainEvents()) {
      if (e.type === 'zone') wx.setZone(e.zone);
      else if (e.type === 'catch') wx.burst('sparkle', e.x, e.y, 8);
      else if (e.type === 'zap') wx.burst('dizzy', e.x, e.y - 40, 3);
      else if (e.type === 'fire') wx.burst('cannon', e.x, e.y, 6, { dir: w.ship.dir });
      else if (e.type === 'jetland') wx.jet(w.snail.x, 492, 1);
      else if (e.type === 'cleared') wx.burst('confetti', 480, 300, 24);
      else if (e.type === 'helpercatch') wx.burst('sparkle', e.x, e.y, 8);
      else if (e.type === 'helperbounce') wx.burst('puff', e.x, e.y, 4);
    }
    wx.update(1 / 60, { wind: w.wind, snail: w.snail, world: w });
    maxP = Math.max(maxP, wx.particles.length); maxI = Math.max(maxI, w.items.length);
    const s = w.snail;
    const sh = w.ship;
    for (const v of [s.x, s.vx, s.y, s.tilt, s.sway, s.rimX, s.rimY, s.flame, w.score, w.wind.x, w.jet.charge, sh.x, sh.bob, sh.roll, sh.aim, sh.recoil, sh.stride, sh.crouch, sh.bodyDY, w.helper.x, w.helper.rimX]) assert.ok(isFinite(v), 'NaN');
    if (i % 60 === 0) for (const it of w.items) assert.ok(isFinite(it.x + it.y + it.vx + it.vy + it.alpha + it.rot + it.mark + it.markA), 'item NaN');
    if (w.state === 'dead') { w.reset(); games++; }
  }
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(maxP < 180 && maxI <= 12, 'bounded p' + maxP + ' items' + maxI);
  assert.ok(ms < 5000, 'took ' + ms.toFixed(0) + ' ms');
  console.log('      10 min sim in ' + ms.toFixed(0) + ' ms; games ' + games + ', level ' + w.level + ', max particles ' + maxP + ', items ' + maxI);
});

// ---------- runner ----------
let pass = 0, fail = 0;
const only = process.argv[2];
for (const t of tests) {
  if (only && !t.name.includes(only)) continue;
  try { t.fn(); pass++; console.log('  PASS ' + t.name); }
  catch (e) { fail++; console.log('  FAIL ' + t.name + '\n       ' + (e && e.stack ? e.stack.split('\n').slice(0, 3).join('\n       ') : e)); }
}
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
