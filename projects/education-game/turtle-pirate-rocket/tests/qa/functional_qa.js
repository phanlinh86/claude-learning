// Functional QA (report-only) for Coco's Coconut Rocket — edge cases a real child / parent hits that tests/e2e/* do not.
// Playwright chromium, isMobile + hasTouch contexts, every finger a REAL CDP touch (Input.dispatchTouchEvent).
//   node tests/qa/functional_qa.js                 (everything: 4 devices + iPhone-only extras + 10 bot sessions + headless sweep)
//   ONLY=iphone-portrait node tests/qa/functional_qa.js      TESTS=short_pulls,second_finger …      SKIP_BOT=1      BOT_ONLY=1
// Writes tests/out/qa/functional_qa.json. Exits 1 on any failure.
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'qa'); fs.mkdirSync(OUT, { recursive: true });

const DEVICES = [
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3, extra: true },
  { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2 },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }
];
const VI_CHARS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
const LEFTOVER = /\bbobo\b|lantern|đèn lồng/i;       // the sister game's helper / lanterns
const JUNGLE = /jungle|rừng rậm/i;                    // allowed only as the monkey's home (homes topic)

const results = [];
function record(device, test, ok, detail) {
  results.push({ device, test, ok, detail: detail || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${device.padEnd(16)} ${test}${detail ? '  — ' + String(detail).slice(0, 600) : ''}`);
}
class Fail extends Error {}
const check = (c, msg) => { if (!c) throw new Fail(msg); };
const notes = [];   // observations that are not hard failures
const note = (dev, t, s) => { notes.push({ dev, t, s }); console.log(`NOTE  ${dev.padEnd(16)} ${t}: ${s}`); };

/* ------------------------------------------------------------ page instrumentation */
const INIT = (cfg) => {
  window.__ev = []; window.__said = [];
  const CR = window.CR = window.CR || {};
  let voice;
  Object.defineProperty(CR, 'Voice', { configurable: true, get: () => voice, set: v => {
    voice = v;
    if (v && v.say && !v.say.__w) { const o = v.say; v.say = function (t, op) { window.__said.push({ text: String(t), tag: op && op.tag, t: performance.now() }); return o.apply(this, arguments); }; v.say.__w = true; }
  } });
  window.__hook = () => {
    const w = CR.debug.world; if (!w || w.__qa) return; w.__qa = true;
    const o = w._emit;
    w._emit = function (e) { const c = {}; for (const k in e) { const v = e[k]; if (v === null || typeof v !== 'object') c[k] = v; } c._t = w.time; window.__ev.push(c); return o.call(this, e); };
  };
  // navigator.audioSession (Safari 16.4+) stand-in
  try { Object.defineProperty(navigator, 'audioSession', { configurable: true, value: { type: 'auto' } }); } catch (e) { /* ignore */ }
  if (cfg && cfg.fake) {
    window.__synth = { spoke: [], cut: 0, cancels: 0 };
    const S = { speaking: false, pending: false, paused: false, _cur: null, _q: [] };
    const voices = [{ name: 'Samantha', lang: 'en-US', localService: true, default: true }, { name: 'Linh', lang: 'vi-VN', localService: true }];
    S.getVoices = () => voices; S.addEventListener = () => {}; S.removeEventListener = () => {}; S.pause = () => {}; S.resume = () => {};
    const next = () => {
      if (S._cur || !S._q.length) { S.speaking = !!S._cur; return; }
      const u = S._cur = S._q.shift(); S.speaking = true;
      setTimeout(() => { if (S._cur === u && u.onstart) u.onstart({}); }, 30);
      u._tm = setTimeout(() => { if (S._cur !== u) return; S._cur = null; S.speaking = false; if (u.onend) u.onend({}); next(); }, 300 + 70 * u.text.length);
    };
    S.speak = u => { window.__synth.spoke.push({ text: u.text, volume: u.volume, lang: u.lang }); S._q.push(u); setTimeout(next, 0); };
    S.cancel = () => { window.__synth.cancels++; const c = S._cur; S._cur = null; const q = S._q; S._q = []; S.speaking = false; if (c) { window.__synth.cut++; clearTimeout(c._tm); if (c.onerror) c.onerror({ error: 'interrupted' }); } q.forEach(u => u.onerror && u.onerror({ error: 'canceled' })); };
    Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => S });
    window.SpeechSynthesisUtterance = function (t) { this.text = t; this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; };
  }
};

/* ------------------------------------------------------------ touch helpers (CDP) */
const tp = (x, y, id = 1) => ({ x: Math.round(x), y: Math.round(y), id, radiusX: 8, radiusY: 8, force: 1 });
const tStart = (cdp, pts) => cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts });
const tMove = (cdp, pts) => cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts });
const tEnd = (cdp, pts = []) => cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts });
async function tap(cdp, page, p, hold = 70) { await tStart(cdp, [tp(p.x, p.y)]); await page.waitForTimeout(hold); await tEnd(cdp); }
/** press the rocket, slide to `to` in n moves over ms, hold, (release) */
async function pull(cdp, page, to, { n = 8, ms = 200, hold = 120, release = true, from = null } = {}) {
  const r = from || await page.evaluate(() => CR.debug.rocketScreen());
  check(r, 'no rocketScreen');
  await tStart(cdp, [tp(r.x, r.y)]); await page.waitForTimeout(30);
  for (let i = 1; i <= n; i++) { const u = i / n; await tMove(cdp, [tp(r.x + (to.x - r.x) * u, r.y + (to.y - r.y) * u)]); await page.waitForTimeout(ms / n); }
  await page.waitForTimeout(hold);
  if (release) await tEnd(cdp);
  return r;
}
async function tapEl(page, sel) {
  let b = null;
  for (let k = 0; k < 10; k++) { const b1 = await page.locator(sel).first().boundingBox(); await page.waitForTimeout(70); b = await page.locator(sel).first().boundingBox(); if (b1 && b && Math.abs(b1.x - b.x) < 0.5 && Math.abs(b1.y - b.y) < 0.5) break; }
  check(b, 'not visible: ' + sel);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}
async function holdEl(cdp, page, sel, ms) {
  const b = await page.locator(sel).first().boundingBox(); check(b, 'not visible ' + sel);
  await tap(cdp, page, { x: b.x + b.width / 2, y: b.y + b.height / 2 }, ms);
}
const evLen = page => page.evaluate(() => window.__ev.length);
const evSince = (page, n) => page.evaluate(n => window.__ev.slice(n), n);
const waitEv = (page, n0, type, timeout = 15000) => page.waitForFunction(([n, t]) => window.__ev.slice(n).some(e => e.type === t), [n0, type], { timeout, polling: 'raf' });
const types = evs => evs.map(e => e.type + (e.id ? ':' + e.id : '')).join(',');
const cnt = (evs, t) => evs.filter(e => e.type === t).length;
const visible = (page, id) => page.evaluate(i => !document.getElementById(i).classList.contains('hidden'), id);

async function newPage(browser, d, errors, cfg = {}) {
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
  await ctx.addInitScript(INIT, cfg);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e)));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp };
}
async function gotoTitle(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.CR && CR.debug && CR.debug.mode === 'title' && CR.debug.world, null, { timeout: 20000 });
  await page.evaluate(() => window.__hook());
  await page.waitForTimeout(200);
}
const READY = () => { const w = CR.debug.world, a = CR.debug.answer(); return CR.debug.mode === 'play' && w.interactive && w.phase === 'play' && a && a.id != null && !!CR.debug.isleScreen(a.id) && w.phaseTime > 0.6 && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest') && w.rocket.state === 'parked'; };
async function waitReady(page, timeout = 40000) {
  await page.evaluate(() => CR.debug.setSpeed(4));
  await page.waitForFunction(READY, null, { timeout, polling: 'raf' });
  await page.evaluate(() => CR.debug.setSpeed(1));
  await page.waitForTimeout(200);
}
async function setupRound(page, url, { topic = 'colors', age = 4, seed = 3, lang = 'en', level = 0, extra = '' } = {}) {
  await gotoTitle(page, `${url}?mute=1&seed=${seed}&age=${age}&lang=${lang}${extra}`);
  await page.evaluate(([t, lv]) => { CR.debug.startGame(); const w = CR.debug.world; w.levels[lv] = t; w.startLevel(lv); }, [topic, level]);
  await waitReady(page);
}
/** state after a flight: back in play (ready), or the round moved on */
async function waitSettled(page, timeout = 25000) {
  await page.evaluate(() => CR.debug.setSpeed(3));
  await page.waitForFunction(() => { const w = CR.debug.world, a = CR.debug.answer(); return (w.interactive && w.phase === 'play' && a && CR.debug.isleScreen(a.id) && w.rocket.state === 'parked' && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest')) || w.state !== 'round' || w.phase === 'finale' || w.phase === 'wipe'; }, null, { timeout, polling: 'raf' });
  await page.evaluate(() => CR.debug.setSpeed(1));
  await page.waitForTimeout(150);
}
const info = page => page.evaluate(() => {
  const w = CR.debug.world, a = CR.debug.answer();
  const cur = w.isles.filter(m => m.flight === w.flight && m.state === 'rest');
  return { a: a && a.id, others: cur.filter(m => !m.target).map(m => m.id), all: cur.map(m => m.id), misses: w.misses, stars: w.stars, round: w.round, flight: w.flight, k: w.cur && w.cur.k, phase: w.phase, state: w.state };
});
const ws = page => page.evaluate(() => { const w = CR.debug.world; return { state: w.state, phase: w.phase, mode: CR.debug.mode, rocket: w.rocket.state, grab: w.sling.grab, misses: w.misses, stars: w.stars, inter: w.interactive, round: w.round, flight: w.flight }; });
/** every resting isle and the rocket inside the CSS viewport */
const outside = page => page.evaluate(() => {
  const w = CR.debug.world, v = CR.debug.view(), out = [], S = w.layout.S;
  for (const m of w.isles) {
    if (m.state !== 'rest' && m.state !== 'stone') continue;
    const p = CR.debug.toScreen(m.x, m.y), r = 0.45 * S * (m.scale || 1) * v.s;
    if (p.x - r < -1 || p.y < -1 || p.x + r > innerWidth + 1 || p.y > innerHeight + 1) out.push(`${m.id}@${Math.round(p.x)},${Math.round(p.y)}`);
  }
  const b = w.rocketBox(), a = CR.debug.toScreen(b.x, b.y), c = CR.debug.toScreen(b.x + b.w, b.y + b.h);
  const pad = 8 * v.s + 2;   // rocketBox() is padded 8 logical px for the hit test
  if (a.x < -pad || a.y < -pad || c.x > innerWidth + pad || c.y > innerHeight + pad) out.push(`rocket box ${Math.round(a.x)},${Math.round(a.y)}–${Math.round(c.x)},${Math.round(c.y)}`);
  return out;
});
/** a canvas point on open water, clear of islands / rocket / surprises / DOM */
const softPoint = page => page.evaluate(() => {
  const w = CR.debug.world, L = w.layout, v = CR.debug.view(), K = L.sky, gh = w.rocketHit(), c = [];
  for (let gx = 0.04; gx < 0.97; gx += 0.03) for (let gy = 0.05; gy < 0.96; gy += 0.03) {
    const cx = innerWidth * gx, cy = innerHeight * gy, x = (cx - v.left) / v.s, y = (cy - v.top) / v.s;
    if (x < K.x0 + 20 || x > K.x1 - 20 || y < L.play.y0 + 20 || y > L.canopyY - 20) continue;
    const el = document.elementFromPoint(cx, cy); if (!el || el.id !== 'game') continue;
    if (Math.hypot(x - gh.x, y - gh.y) < gh.r + 40) continue;
    if (w.isles.some(m => m.state !== 'gone' && m.state !== 'hidden' && Math.hypot(x - m.x, y - m.y) < L.hitR + 0.5 * L.S + 30)) continue;
    if ([w.toucanHit(), w.gibbonHit(), w.firefliesHit()].filter(Boolean).some(s => Math.hypot(x - s.x, y - s.y) < s.r + 40)) continue;
    if (w._inSea && !w._inSea(x, y)) continue;
    c.push({ x: Math.round(cx), y: Math.round(cy) });
  }
  return c[Math.floor(c.length / 2)] || null;
});

/* ------------------------------------------------------------ per-device tests */
const T = {};

// rocket tap (quick), short slow pull, 34-px pull: never a launch, never a miss; tap → slingHint + pokeBobo; slow → slingHint only
T.short_pulls = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 11 });
  const r = await page.evaluate(() => CR.debug.rocketScreen());
  let n0 = await evLen(page);
  await tap(cdp, page, r, 60);
  await page.waitForTimeout(200);
  let ev = await evSince(page, n0);
  check(cnt(ev, 'slingHint') === 1 && cnt(ev, 'launch') === 0, 'quick rocket tap: ' + types(ev));
  check(cnt(ev, 'pokeBobo') === 1, 'quick rocket tap should also poke (MECHANICS §0.8): ' + types(ev));
  await page.waitForTimeout(400);
  n0 = await evLen(page);
  const v = await page.evaluate(() => CR.debug.view().s);
  await pull(cdp, page, { x: r.x, y: r.y + 20 * v }, { n: 4, ms: 300, hold: 400 });   // 20 logical px, slow
  await page.waitForTimeout(200);
  ev = await evSince(page, n0);
  check(cnt(ev, 'launch') === 0 && cnt(ev, 'plop') === 0 && cnt(ev, 'slingHint') === 1 && cnt(ev, 'pokeBobo') === 0, 'slow 20-px pull: ' + types(ev));
  n0 = await evLen(page);
  await pull(cdp, page, { x: r.x, y: r.y + 33 * v }, { n: 6, ms: 200, hold: 150 });
  await page.waitForTimeout(300);
  ev = await evSince(page, n0);
  check(cnt(ev, 'launch') === 0 && cnt(ev, 'wrong') === 0, '33-px pull launched: ' + types(ev));
  const s = await ws(page);
  check(s.misses === 0 && s.rocket === 'parked' && !s.grab && s.phase === 'play', 'after short pulls: ' + JSON.stringify(s));
};

// pulling FORWARDS (towards the island): per MECHANICS §3 a forwards drag aims within the same cone → flies to that island
T.forward_pull = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 12 });
  const i = await info(page);
  const r = await page.evaluate(() => CR.debug.rocketScreen());
  const b = await page.evaluate(id => { const w = CR.debug.world, m = w.isleById(id), L = w.layout, dx = m.x - L.pad.x, dy = m.y - L.pad.y, d = Math.hypot(dx, dy); return { x: dx / d, y: dy / d, s: CR.debug.view().s }; }, i.a);
  const n0 = await evLen(page);
  await pull(cdp, page, { x: r.x + b.x * 100 * b.s, y: r.y + b.y * 100 * b.s }, { n: 8, ms: 240, hold: 150 });
  await page.waitForTimeout(300);
  const ev = await evSince(page, n0);
  check(cnt(ev, 'wrong') === 0, 'forward pull judged wrong: ' + types(ev));
  check(cnt(ev, 'launch') === 1 || cnt(ev, 'plop') === 1, 'forward pull: neither launch nor plop: ' + types(ev));
  if (cnt(ev, 'launch')) {
    const l = ev.find(e => e.type === 'launch');
    check(l.id === i.a, `forward pull launched at ${l.id}, finger pointed at ${i.a}`);
  }
  await waitSettled(page);
  const s = await ws(page);
  check(s.misses === 0, 'forward pull cost a miss');
};

// a finger dragged far off the screen (below / left / above): the rocket stays on screen, the release resolves, nothing sticks
T.offscreen_pull = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 13 });
  const W = d.viewport.width, H = d.viewport.height;
  for (const to of [{ x: W / 2, y: H + 400 }, { x: -300, y: H / 2 }, { x: W + 300, y: H + 300 }]) {
    await waitReady(page);
    const n0 = await evLen(page);
    await pull(cdp, page, to, { n: 10, ms: 300, hold: 200, release: false });
    const o = await outside(page);
    const st = await page.evaluate(() => ({ g: CR.debug.world.sling.grab, st: CR.debug.world.sling.stretch, aim: CR.debug.world.sling.aimId }));
    await tEnd(cdp);
    await page.waitForTimeout(300);
    const ev = await evSince(page, n0);
    // the clamp holds the NOZZLE on screen; a strongly tilted rocket can poke its body past the edge: ≤ 30 CSS px = P3 note
    const over = await page.evaluate(() => 0);
    if (o.length) {
      const m = o.join(' ').match(/rocket box (-?\d+),(-?\d+)–(-?\d+),(-?\d+)/);
      const ov = m ? Math.max(-m[1], -m[2], m[3] - W, m[4] - H) : 999;
      if (ov > 30 || o.some(x => !x.startsWith('rocket'))) check(false, `pull to ${JSON.stringify(to)}: off screen ${o.join(' ')}`);
      note(d.name, 'offscreen_pull', `pull to ${JSON.stringify(to)}: the tilted rocket pokes ${Math.round(ov)} CSS px past the screen edge (${o.join(' ')})`);
    }
    void over;
    check(st.g, `pull to ${JSON.stringify(to)} lost the grab`);
    check(cnt(ev, 'launch') + cnt(ev, 'plop') + cnt(ev, 'slingHint') === 1, `pull to ${JSON.stringify(to)} → ` + types(ev));
    await waitSettled(page);
    const s = await ws(page);
    check(!s.grab && (s.rocket === 'parked' || s.state !== 'round' || s.phase !== 'play'), 'stuck after off-screen pull ' + JSON.stringify(s));
    if (s.state !== 'round' || s.phase !== 'play') await setupRound(page, url, { seed: 14 });
  }
};

// a second finger during a pull is ignored (lands on a wrong island, lifts first or last)
T.second_finger = async ({ page, cdp, url }) => {
  for (const order of ['second-up-first', 'first-up-first']) {
    await setupRound(page, url, { seed: 15 });
    const i = await info(page);
    check(i.others.length, 'no wrong island');
    const f = await page.evaluate(id => CR.debug.pullFor(id), i.a);
    const o = await page.evaluate(id => CR.debug.isleScreen(id), i.others[0]);
    const n0 = await evLen(page);
    const r = await pull(cdp, page, f, { release: false });
    await tStart(cdp, [tp(f.x, f.y, 1), tp(o.x, o.y, 2)]);
    await page.waitForTimeout(80);
    await tMove(cdp, [tp(f.x, f.y, 1), tp(o.x + 30, o.y + 30, 2)]);
    await page.waitForTimeout(80);
    const mid = await page.evaluate(() => ({ grab: CR.debug.world.sling.grab, aim: CR.debug.world.sling.aimId }));
    if (order === 'second-up-first') { await tEnd(cdp, [tp(f.x, f.y, 1)]); await page.waitForTimeout(80); await tEnd(cdp, []); }
    else { await tEnd(cdp, [tp(o.x + 30, o.y + 30, 2)]); await page.waitForTimeout(80); await tEnd(cdp, []); }
    await page.waitForTimeout(300);
    const ev = await evSince(page, n0);
    check(mid.grab && mid.aim === i.a, `${order}: second finger broke the pull ${JSON.stringify(mid)}`);
    check(cnt(ev, 'wrong') === 0 && cnt(ev, 'squish') === 0, `${order}: second finger touched an island: ` + types(ev));
    check(cnt(ev, 'launch') === 1 && ev.find(e => e.type === 'launch').id === i.a, `${order}: expected one launch at ${i.a}: ` + types(ev));
    void r;
  }
};

// a pull whose finger is lifted OUTSIDE the viewport top / over the HUD pause button: resolves once, never opens pause, never sticks
T.lift_outside = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 16 });
  const pb = await page.locator('#btnPause').boundingBox();
  const n0 = await evLen(page);
  await pull(cdp, page, { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 }, { n: 10, ms: 300, hold: 150 });
  await page.waitForTimeout(400);
  let ev = await evSince(page, n0);
  check(!(await visible(page, 'scrPause')), 'release over the pause button opened pause');
  check(cnt(ev, 'launch') + cnt(ev, 'plop') + cnt(ev, 'slingHint') === 1, 'release over HUD → ' + types(ev));
  await waitSettled(page);
  if ((await ws(page)).phase !== 'play') await setupRound(page, url, { seed: 17 });
  await waitReady(page);
  const i = await info(page);
  const f = await page.evaluate(id => CR.debug.pullFor(id), i.a);
  const n1 = await evLen(page);
  await pull(cdp, page, f, { release: false });
  await tMove(cdp, [tp(f.x, -40)]);   // leaves the viewport upwards (forwards over the islands)
  await page.waitForTimeout(100);
  await tEnd(cdp);
  await page.waitForTimeout(400);
  ev = await evSince(page, n1);
  check(cnt(ev, 'launch') + cnt(ev, 'plop') + cnt(ev, 'slingHint') <= 1, 'lift above the screen → ' + types(ev));
  await waitSettled(page);
  const s = await ws(page);
  check(!s.grab, 'grab stuck after lifting above the screen ' + JSON.stringify(s));
  void d;
};

// taps and pulls on the islands / rocket during the flight, sink, home flight and the next rise: no extra launch, no miss, no stuck phase
T.spam_transitions = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 18, topic: 'colors' });
  const i = await info(page);
  const n0 = await evLen(page);
  const f = await page.evaluate(id => CR.debug.pullFor(id), i.a);
  await pull(cdp, page, f);
  const t0 = Date.now();
  let k = 0;
  while (Date.now() - t0 < 6000) {
    const pts = await page.evaluate(() => { const w = CR.debug.world; return { isles: w.isles.filter(m => m.state !== 'gone' && m.state !== 'hidden').map(m => CR.debug.toScreen(m.x, m.y)), r: CR.debug.rocketScreen(), ready: (() => { try { return CR.debug.answer() && w.phase === 'play' && w.rocket.state === 'parked'; } catch (e) { return false; } })() }; });
    if (pts.ready && k > 4) break;
    const p = pts.isles[k % Math.max(1, pts.isles.length)] || pts.r;
    if (k % 3 === 2 && pts.r) await pull(cdp, page, { x: pts.r.x - 10, y: pts.r.y + 80 }, { n: 3, ms: 60, hold: 20, from: pts.r });
    else await tap(cdp, page, p, 40);
    k++;
    await page.waitForTimeout(60);
  }
  const ev = await evSince(page, n0);
  // a tap on the NEXT flight's target once it is tappable (rise > 0.6) is a legal answer: count flight 0 only
  const fl = ev.filter(e => e.type === 'launch' && e.flight === 0);
  check(fl.length === 1, `expected exactly 1 launch for the first flight, got ${fl.length}: ` + types(ev).slice(0, 400));
  check(cnt(ev, 'wrong') === 0, 'a spam tap during the transition judged a miss: ' + types(ev).slice(0, 400));
  await waitSettled(page);
  const s = await ws(page);
  check(s.misses === 0 && !s.grab, 'after spam ' + JSON.stringify(s));
  check(s.phase === 'play' || s.phase === 'finale' || s.phase === 'wipe' || s.state !== 'round', 'stuck phase ' + JSON.stringify(s));
};

// rapid spam on the rocket (12 taps in ~1.5 s) and on the right island (8 taps): one launch at most, few spoken lines, nothing stuck
T.rapid_spam = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 19 });
  const r = await page.evaluate(() => CR.debug.rocketScreen());
  let n0 = await evLen(page);
  const v0 = await page.evaluate(() => CR.debug.voiceLog.length);
  for (let k = 0; k < 12; k++) { await tap(cdp, page, r, 30); await page.waitForTimeout(90); }
  await page.waitForTimeout(400);
  let ev = await evSince(page, n0);
  const said = await page.evaluate(v => CR.debug.voiceLog.slice(v).map(x => x.text), v0);
  check(cnt(ev, 'launch') === 0 && cnt(ev, 'wrong') === 0, 'rocket spam → ' + types(ev).slice(0, 300));
  check(said.length <= 4, `rocket spam: ${said.length} voice lines ${JSON.stringify(said)}`);
  const hh = await page.evaluate(() => !!CR.debug.world.hintHand);
  check(hh, 'rocket spam: no demo hand');
  await waitReady(page);
  const i = await info(page);
  const p = await page.evaluate(id => CR.debug.isleScreen(id), i.a);
  n0 = await evLen(page);
  for (let k = 0; k < 8; k++) { await tap(cdp, page, p, 30); await page.waitForTimeout(50); }
  await page.waitForTimeout(400);
  ev = await evSince(page, n0);
  check(cnt(ev, 'right') === 1 && cnt(ev, 'launch') === 1 && cnt(ev, 'wrong') === 0, 'island spam → ' + types(ev).slice(0, 300));
  await waitSettled(page);
  check((await ws(page)).misses === 0, 'island spam made a miss');
};

// rotation mid-pull (springs back, no event, next pull works) and mid-flight (the rocket lands exactly at the island's landPt)
T.rotate_pull_flight = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 20 });
  let i = await info(page);
  const f = await page.evaluate(id => CR.debug.pullFor(id), i.a);
  let n0 = await evLen(page);
  await pull(cdp, page, f, { release: false });
  await page.setViewportSize({ width: d.viewport.height, height: d.viewport.width });
  await page.waitForTimeout(500);
  await tMove(cdp, [tp(f.x + 5, f.y + 5)]);
  await tEnd(cdp);
  await page.waitForTimeout(400);
  let ev = await evSince(page, n0);
  let s = await ws(page);
  check(cnt(ev, 'launch') === 0 && cnt(ev, 'plop') === 0 && cnt(ev, 'wrong') === 0, 'rotate mid-pull → ' + types(ev));
  check(!s.grab && s.rocket === 'parked', 'rotate mid-pull: rocket not back in the pouch ' + JSON.stringify(s));
  let o = await outside(page);
  check(o.length === 0, 'after rotation off screen: ' + o.join(' '));
  await waitReady(page);
  i = await info(page);
  n0 = await evLen(page);
  const f2 = await page.evaluate(id => CR.debug.pullFor(id), i.a);
  await pull(cdp, page, f2);
  await waitEv(page, n0, 'launch', 3000);
  await page.waitForTimeout(250);
  await page.setViewportSize(d.viewport);   // rotate back mid-flight
  await waitEv(page, n0, 'dock', 8000);
  const land = await page.evaluate(id => { const w = CR.debug.world, m = w.isleById(id), p = w.landPt(m); return { dx: w.rocket.x - p.x, dy: w.rocket.y - p.y, st: w.rocket.state }; }, i.a);
  check(Math.hypot(land.dx, land.dy) < 6, 'rotation mid-flight: rocket landed off its landPt by ' + JSON.stringify(land));
  o = await outside(page);
  check(o.length === 0, 'after rotation mid-flight off screen: ' + o.join(' '));
  ev = await evSince(page, n0);
  check(cnt(ev, 'right') === 1 && cnt(ev, 'wrong') === 0, 'rotation mid-flight events ' + types(ev));
};

/* ------------------------------------------------------------ iPhone-portrait-only tests */
// 2 wrong releases → hint; further no-progress → assist; a press in the lagoon then flies to the target
T.hint_assist = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 21, topic: 'colors' });
  let i = await info(page);
  check(i.others.length, 'no wrong island');
  const n0 = await evLen(page);
  for (let k = 0; k < 2; k++) {
    await waitReady(page);
    i = await info(page);
    await pull(cdp, page, await page.evaluate(id => CR.debug.pullFor(id), i.others[0]));
    await waitSettled(page);
  }
  await page.waitForTimeout(300);
  let ev = await evSince(page, n0);
  check(cnt(ev, 'wrong') === 2, '2 wrong releases → ' + types(ev));
  check(cnt(ev, 'hint') >= 1, 'no hint after 2 wrong releases: ' + types(ev));
  const hand = await page.evaluate(() => CR.debug.world.hintHand && { id: CR.debug.world.hintHand.id, drag: CR.debug.world.hintHand.drag });
  check(hand && hand.id === i.a, 'hint hand not on the target ' + JSON.stringify(hand));
  for (let k = 0; k < 2 && !(await evSince(page, n0)).some(e => e.type === 'assistArmed'); k++) {
    await waitReady(page);
    i = await info(page);
    await pull(cdp, page, await page.evaluate(id => CR.debug.pullFor(id), i.others[0]));
    await waitSettled(page);
  }
  ev = await evSince(page, n0);
  check(cnt(ev, 'assistArmed') === 1, 'no assist after 4 misses: ' + types(ev));
  await waitReady(page);
  const sp = await softPoint(page);
  check(sp, 'no soft point');
  const n1 = await evLen(page);
  await tap(cdp, page, sp, 60);
  await page.waitForTimeout(300);
  ev = await evSince(page, n1);
  check(cnt(ev, 'assist') === 1 && cnt(ev, 'right') === 1, 'assist press in the lagoon → ' + types(ev));
};

// stars per round: 0 misses → 3, 1 miss → 2, ≥ 2 misses → 1; plops never cost stars; the total only grows
T.stars = async ({ page, cdp, url }) => {
  const plan = [{ wrong: 0, plops: 0, want: 3 }, { wrong: 1, plops: 0, want: 2 }, { wrong: 2, plops: 0, want: 1 }, { wrong: 0, plops: 2, want: 3 }, { wrong: 0, plops: 4, want: 3 }];
  const got = [];
  for (const p of plan) {
    await setupRound(page, url, { seed: 30 + got.length, topic: 'colors' });
    const n0 = await evLen(page);
    let firstFlight = true, lastStars = 0;
    for (let k = 0; k < 8; k++) {
      const s = await ws(page);
      if (s.state !== 'round' || s.phase !== 'play') break;
      if (s.stars < lastStars) throw new Fail('stars went down ' + lastStars + ' → ' + s.stars);
      lastStars = s.stars;
      const i = await info(page);
      if (firstFlight) {
        for (let q = 0; q < p.plops; q++) {
          const r = await page.evaluate(() => CR.debug.rocketScreen()), v = await page.evaluate(() => CR.debug.view().s);
          // a release pointing at nothing: pull sideways along the beach (aims down into the sea / nowhere)
          await pull(cdp, page, { x: r.x + 110 * v, y: r.y + 10 * v });
          await waitSettled(page);
        }
        for (let q = 0; q < p.wrong && i.others.length; q++) { await waitReady(page); const j = await info(page); await pull(cdp, page, await page.evaluate(id => CR.debug.pullFor(id), j.others[0])); await waitSettled(page); }
        firstFlight = false;
        await waitReady(page);
      }
      const j = await info(page);
      await pull(cdp, page, await page.evaluate(id => CR.debug.pullFor(id), j.a));
      await waitSettled(page);
    }
    await page.evaluate(() => CR.debug.setSpeed(4));
    await waitEv(page, n0, 'roundDone', 30000);
    await page.evaluate(() => CR.debug.setSpeed(1));
    const ev = await evSince(page, n0);
    const rd = ev.find(e => e.type === 'roundDone');
    got.push({ plan: p, stars: rd.stars, misses: rd.misses, assisted: rd.assisted, plops: cnt(ev, 'plop'), soft: cnt(ev, 'soft'), slingHint: cnt(ev, 'slingHint'), armed: cnt(ev, 'assistArmed') });
  }
  const bad = got.filter(g => g.stars !== g.plan.want);
  check(bad.length === 0, 'stars: ' + JSON.stringify(bad));
};

// Talk time: re-ask every 12 s (world time), glow from the 2nd, a real tap on the answer resolves it
T.talk_time = async ({ page, cdp, url }) => {
  await gotoTitle(page, `${url}?mute=1&seed=41&age=4&lang=vi`);
  await page.evaluate(() => { CR.debug.startGame(); CR.debug.setBot(true, 1); CR.debug.setSpeed(10); });
  // stop the bot in the very frame Talk time opens (the bot answers within ~0.2 s real time at speed 10)
  await page.evaluate(() => { const w = CR.debug.world, o = w._setState; w._setState = function (st) { const r = o.apply(this, arguments); if (st === 'talk') { CR.debug.setBot(false); CR.debug.setSpeed(1); } return r; }; });
  await page.waitForFunction(() => CR.debug.world.state === 'talk' && CR.debug.mode === 'talk', null, { timeout: 240000, polling: 'raf' });
  check(!(await page.evaluate(() => CR.debug.world.talkAnswered)), 'talk already answered by the bot');
  await page.evaluate(() => { CR.debug.setBot(false); CR.debug.setSpeed(4); });
  const n0 = await evLen(page);
  await page.waitForFunction(n => window.__ev.slice(n).filter(e => e.type === 'talkAsk').length >= 2, n0, { timeout: 30000, polling: 'raf' });
  await page.evaluate(() => CR.debug.setSpeed(1));
  const ev = await evSince(page, n0);
  const asks = ev.filter(e => e.type === 'talkAsk').map(e => +e._t.toFixed(1));
  const tk = await page.evaluate(() => ({ ans: String(CR.debug.world.talk.answer), q: document.getElementById('talkQ').textContent, glow: [...document.querySelectorAll('#talkChoices button')].map(b => b.className).join('|') }));
  check(asks.length >= 2 && Math.abs(asks[1] - asks[0] - 12) < 0.5, 're-ask gap ' + JSON.stringify(asks));
  check(VI_CHARS.test(tk.q), 'talk question not Vietnamese: ' + tk.q);
  const bb = await page.locator(`#talkChoices button[data-id="${tk.ans}"]`).boundingBox();
  const n1 = await evLen(page);
  await tap(cdp, page, { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }, 70);
  await page.waitForTimeout(400);
  const tr = (await evSince(page, n1)).find(e => e.type === 'talkResult');
  check(tr && tr.correct && !tr.auto, 'talk tap → ' + JSON.stringify(tr));
};

// parent gate: short tap and a 1.2-s hold must NOT open; a 2.3-s hold does
T.parent_gate = async ({ page, cdp, url }) => {
  await gotoTitle(page, `${url}?mute=1`);
  await holdEl(cdp, page, '#btnParents', 80);
  await page.waitForTimeout(300);
  check(!(await visible(page, 'scrSettings')), 'short tap opened settings');
  await holdEl(cdp, page, '#btnParents', 1200);
  await page.waitForTimeout(300);
  check(!(await visible(page, 'scrSettings')), '1.2-s hold opened settings');
  // a hold that slides off the gear
  const b = await page.locator('#btnParents').boundingBox();
  await tStart(cdp, [tp(b.x + b.width / 2, b.y + b.height / 2)]); await page.waitForTimeout(600);
  await tMove(cdp, [tp(b.x + b.width / 2 + 200, b.y + b.height / 2 + 200)]); await page.waitForTimeout(1800); await tEnd(cdp);
  await page.waitForTimeout(300);
  const slid = await visible(page, 'scrSettings');
  if (slid) { note('iphone-portrait', 'parent_gate', 'a 2.4-s hold that slid 280 px off the gear still opened settings'); await tapEl(page, '#btnSettingsDone'); }
  await holdEl(cdp, page, '#btnParents', 2300);
  await page.waitForTimeout(300);
  check(await visible(page, 'scrSettings'), '2.3-s hold did not open settings');
};

// settings persist (age, language, name, volume, music) through a reload; URL flags never saved; pause − / + persists
T.settings_persist = async ({ page, cdp, url }) => {
  await gotoTitle(page, `${url}?mute=1`);
  await page.evaluate(() => localStorage.clear());
  await gotoTitle(page, `${url}?mute=1`);
  await holdEl(cdp, page, '#btnParents', 2300);
  await page.waitForTimeout(300);
  await tapEl(page, '#ageChips [data-age="6"]');
  await tapEl(page, '#scrSettings [data-lang="vi"]');
  await page.locator('#inpName').fill('Mai');
  await page.locator('#inpName').dispatchEvent('input'); await page.locator('#inpName').dispatchEvent('change');
  await page.evaluate(() => { const s = document.getElementById('optVolume'); s.value = 40; s.dispatchEvent(new Event('input', { bubbles: true })); s.dispatchEvent(new Event('change', { bubbles: true })); });
  await tapEl(page, '#optMusic');
  await tapEl(page, '#btnSettingsDone');
  await page.waitForTimeout(200);
  await gotoTitle(page, `${url}?mute=1`);
  let s = (await page.evaluate(() => CR.debug.getState().settings));
  check(s.age === 6 && s.lang === 'vi' && s.name === 'Mai' && Math.abs(s.volume - 0.4) < 0.011 && s.music === false, 'settings after reload ' + JSON.stringify(s));
  const keys = await page.evaluate(() => Object.keys(localStorage));
  check(keys.every(k => k.startsWith('cr:')), 'storage keys without the cr: prefix ' + JSON.stringify(keys));
  // URL flags
  await gotoTitle(page, `${url}?mute=1&age=3&lang=en&speed=2&seed=5&level=2&bot=0`);
  const shown = await page.evaluate(() => ({ age: document.getElementById('titleAge').textContent, html: document.documentElement.lang }));
  await gotoTitle(page, `${url}?mute=1`);
  s = (await page.evaluate(() => CR.debug.getState().settings));
  check(s.age === 6 && s.lang === 'vi', 'URL flags were saved: ' + JSON.stringify(s) + ' shown ' + JSON.stringify(shown));
  // pause − / + volume persists
  await tapEl(page, '#btnPlay');
  await page.waitForTimeout(500);
  await tapEl(page, '#btnPause');
  await tapEl(page, '#btnVolUp'); await page.waitForTimeout(100); await tapEl(page, '#btnVolUp');
  await page.waitForTimeout(150);
  await gotoTitle(page, `${url}?mute=1`);
  s = (await page.evaluate(() => CR.debug.getState().settings));
  check(Math.abs(s.volume - 0.6) < 0.011, 'pause +/+ volume not saved: ' + s.volume);
  await page.evaluate(() => localStorage.clear());
};

// EN → VI mid-session (pause → Home → VI chip → Play): bubble / HUD / pause / talk in Vietnamese; no leftovers anywhere
T.language_switch = async ({ page, cdp, url }) => {
  await gotoTitle(page, `${url}?seed=42&age=4`);
  await page.evaluate(() => localStorage.clear());
  await gotoTitle(page, `${url}?seed=42&age=4`);
  await tapEl(page, '#scrTitle [data-lang="en"]');
  await tapEl(page, '#btnPlay');
  await page.evaluate(() => window.__hook());
  await waitReady(page);
  const enBubble = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  const i = await info(page);
  await pull(cdp, page, await page.evaluate(id => CR.debug.pullFor(id), i.a));
  await page.waitForTimeout(600);
  await tapEl(page, '#btnPause');
  await tapEl(page, '#btnHome');
  await page.waitForTimeout(300);
  const v0 = await page.evaluate(() => CR.debug.voiceLog.length);
  await tapEl(page, '#scrTitle [data-lang="vi"]');
  await page.waitForTimeout(200);
  const titleTxt = await page.evaluate(() => document.getElementById('scrTitle').innerText);
  await tapEl(page, '#btnPlay');
  await page.evaluate(() => window.__hook());
  await waitReady(page);
  await page.waitForTimeout(1500);
  const viBubble = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  await tapEl(page, '#btnPause');
  const pauseTxt = await page.evaluate(() => document.getElementById('scrPause').innerText);
  await tapEl(page, '#btnResume');
  await page.waitForTimeout(600);
  // play the rest of the chapter fast with the bot to collect VI lines incl. stamps / finale / talk
  await page.evaluate(() => { CR.debug.setBot(true, 0.7); CR.debug.setSpeed(8); });
  await page.waitForFunction(() => CR.debug.world.state === 'talk', null, { timeout: 200000, polling: 300 });
  await page.evaluate(() => { CR.debug.setBot(false); CR.debug.setSpeed(1); });
  await page.waitForTimeout(500);
  const talkTxt = await page.evaluate(() => document.getElementById('scrTalk').innerText);
  const log = await page.evaluate(v => CR.debug.voiceLog.slice(v), v0);
  const dom = await page.evaluate(() => document.body.innerText + ' ' + [...document.querySelectorAll('[aria-label],[title]')].map(e => (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '')).join(' ') + ' ' + document.title);
  check(!VI_CHARS.test(enBubble), 'EN bubble has VI: ' + enBubble);
  check(VI_CHARS.test(viBubble), 'VI bubble not Vietnamese: ' + viBubble);
  check(VI_CHARS.test(pauseTxt) && !/\b(Pause|Resume|Home)\b/.test(pauseTxt), 'pause menu: ' + pauseTxt.replace(/\s+/g, ' '));
  check(VI_CHARS.test(talkTxt), 'talk screen: ' + talkTxt.replace(/\s+/g, ' '));
  check(!/\b(Play|Tap|Pull|Chapter)\b/.test(titleTxt + ' ' + talkTxt), 'English leftovers on title / talk: ' + (titleTxt + ' | ' + talkTxt).replace(/\s+/g, ' ').slice(0, 300));
  const wrongLang = log.filter(x => x.lang && x.lang !== 'vi');
  check(wrongLang.length === 0, 'voice lines after the switch not vi: ' + JSON.stringify(wrongLang.slice(0, 3)));
  const notVi = log.filter(x => !VI_CHARS.test(x.text) && !/^(Coco|Cô Cô)?[!.\s]*$/.test(x.text));
  if (notVi.length) note('iphone-portrait', 'language_switch', 'VI voice lines without diacritics: ' + JSON.stringify(notVi.slice(0, 6).map(x => x.text)));
  const left = log.filter(x => LEFTOVER.test(x.text)).map(x => x.text).concat(LEFTOVER.test(dom) ? ['DOM: ' + dom.match(LEFTOVER)[0]] : []);
  check(left.length === 0, 'Bobo / lantern leftovers: ' + JSON.stringify(left.slice(0, 4)));
  const jung = log.filter(x => JUNGLE.test(x.text)).map(x => x.text);
  if (jung.length) note('iphone-portrait', 'language_switch', 'jungle in voice (only OK as the monkey\'s home): ' + JSON.stringify(jung.slice(0, 3)));
};

// pause / resume, and a hidden page: pause, speech cancelled, audio suspended; visible again: still paused until Resume
T.pause_visibility = async ({ page, url }) => {
  await gotoTitle(page, `${url}?seed=43&age=4&lang=en`);
  await tapEl(page, '#btnPlay');
  await page.evaluate(() => window.__hook());
  await page.waitForFunction(() => CR.debug.mode === 'play' && window.speechSynthesis.speaking, null, { timeout: 20000, polling: 'raf' });
  const a0 = await page.evaluate(() => ({ st: CR.Audio.ctx && CR.Audio.ctx.state, c: window.__synth.cancels }));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  const h = await page.evaluate(() => ({ mode: CR.debug.mode, st: CR.Audio.ctx && CR.Audio.ctx.state, speaking: window.speechSynthesis.speaking, c: window.__synth.cancels, pause: !document.getElementById('scrPause').classList.contains('hidden') }));
  check(a0.st === 'running', 'audio not running before hide: ' + a0.st);
  check(h.mode === 'paused' && h.pause, 'hidden page did not pause ' + JSON.stringify(h));
  check(!h.speaking && h.c > a0.c, 'hidden page did not stop speech ' + JSON.stringify(h));
  check(h.st === 'suspended', 'hidden page did not suspend audio: ' + h.st);
  const t0 = await page.evaluate(() => CR.debug.world.time);
  await page.waitForTimeout(800);
  const t1 = await page.evaluate(() => CR.debug.world.time);
  check(Math.abs(t1 - t0) < 0.01, 'world time advanced while paused ' + (t1 - t0));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(400);
  const v = await page.evaluate(() => ({ mode: CR.debug.mode, st: CR.Audio.ctx.state }));
  check(v.mode === 'paused' && v.st === 'running', 'visible again ' + JSON.stringify(v));
  const s0 = await page.evaluate(() => window.__synth.spoke.length);
  await tapEl(page, '#btnResume');
  await page.waitForTimeout(900);
  const r = await page.evaluate(s => ({ mode: CR.debug.mode, said: window.__synth.spoke.slice(s).map(x => x.text) }), s0);
  check(r.mode === 'play', 'resume → ' + r.mode);
  const st = await page.evaluate(() => ({ inter: CR.debug.world.interactive, ph: CR.debug.world.phase, st: CR.debug.world.state }));
  if (st.inter) check(r.said.length >= 1, 'resume in play did not repeat the question ' + JSON.stringify(r));
};

// loud audio chain (skill rule) + navigator.audioSession → 'playback' after the unlock tap; utterance volume follows the setting
T.audio_chain = async ({ page, url }) => {
  await gotoTitle(page, `${url}?seed=44&age=4&lang=en`);
  await page.evaluate(() => { localStorage.removeItem('cr:settings'); });
  await gotoTitle(page, `${url}?seed=44&age=4&lang=en`);
  await tapEl(page, '#btnPlay');
  await page.waitForTimeout(1500);
  const a = await page.evaluate(() => { const A = CR.debug.audio(); return { ok: !!A.ctx, st: A.ctx && A.ctx.state, thr: A.comp && A.comp.threshold.value, knee: A.comp && A.comp.knee.value, ratio: A.comp && A.comp.ratio.value, atk: A.comp && A.comp.attack.value, rel: A.comp && A.comp.release.value, user: A.user && A.user.gain.value, master: A.master && A.master.gain.value, music: A.music && A.music.gain.value, sess: navigator.audioSession.type, vols: window.__synth.spoke.filter(x => x.text && x.text.trim()).map(x => x.volume) }; });
  check(a.ok && a.st === 'running', 'no running AudioContext ' + JSON.stringify(a));
  check(a.thr === -18 && a.knee === 12 && a.ratio === 4 && Math.abs(a.atk - 0.004) < 1e-4 && Math.abs(a.rel - 0.18) < 1e-3, 'compressor ' + JSON.stringify(a));
  check(Math.abs(a.user - 1.6) < 0.01, 'user gain (vol 1 × 1.6) = ' + a.user);
  check(a.sess === 'playback', 'audioSession.type = ' + a.sess);
  check(a.vols.length && a.vols.every(v => Math.abs(v - 1) < 0.01), 'utterance volume ' + JSON.stringify(a.vols));
  await tapEl(page, '#btnPause');
  await tapEl(page, '#btnVolDown'); await page.waitForTimeout(80); await tapEl(page, '#btnVolDown');
  await page.waitForTimeout(300);
  const b = await page.evaluate(() => ({ user: CR.debug.audio().user.gain.value, lvl: document.getElementById('volLevel').textContent }));
  check(Math.abs(b.user - 0.8 * 1.6) < 0.03, 'volume 80 % → user gain ' + JSON.stringify(b));
  const s0 = await page.evaluate(() => window.__synth.spoke.length);
  await tapEl(page, '#btnResume');
  await page.waitForTimeout(900);
  const vols = await page.evaluate(s => window.__synth.spoke.slice(s).filter(x => x.text && x.text.trim()).map(x => x.volume), s0);
  if (vols.length) check(vols.every(v => Math.abs(v - 0.8) < 0.02), 'utterance volume after −− ' + JSON.stringify(vols));
  await page.evaluate(() => localStorage.clear());
};

const CORE = ['short_pulls', 'forward_pull', 'offscreen_pull', 'second_finger', 'lift_outside', 'spam_transitions', 'rapid_spam', 'rotate_pull_flight'];
const EXTRA = ['hint_assist', 'stars', 'talk_time', 'parent_gate', 'settings_persist', 'language_switch', 'pause_visibility', 'audio_chain'];
const NEEDS_FAKE = ['language_switch', 'pause_visibility', 'audio_chain', 'settings_persist'];

async function runDevice(browser, url, d) {
  let list = CORE.concat(d.extra ? EXTRA : []);
  if (process.env.TESTS) { const want = process.env.TESTS.split(','); list = list.filter(t => want.includes(t)); }
  for (const name of list) {
    const errors = [];
    const { ctx, page, cdp } = await newPage(browser, d, errors, { fake: NEEDS_FAKE.includes(name) });
    try {
      await T[name]({ page, cdp, url, d, errors });
      record(d.name, name, errors.length === 0, errors.length ? 'errors: ' + errors.slice(0, 3).join(' | ') : '');
    } catch (e) {
      let st = ''; try { st = JSON.stringify(await ws(page)); } catch (x) { /* ignore */ }
      try { await page.screenshot({ path: path.join(OUT, `fail-${d.name}-${name}.png`) }); } catch (x) { /* ignore */ }
      record(d.name, name, false, (e instanceof Fail ? '' : 'exception: ') + (e && e.message ? e.message.split('\n')[0] : e) + (st ? '  state ' + st : '') + (errors.length ? '  errors: ' + errors.slice(0, 2).join(' | ') : ''));
    }
    await ctx.close();
  }
}

/* ------------------------------------------------------------ full bot sessions (ages 3–7 × EN / VI) */
const BOT_RUNS = [];
[3, 4, 5, 6, 7].forEach((age, i) => ['en', 'vi'].forEach((lang, j) => BOT_RUNS.push({ age, lang, dev: DEVICES[(i + j + 1) % 4] })));
BOT_RUNS.push({ age: 4, lang: 'en', dev: DEVICES[0], toddler: true });
BOT_RUNS.push({ age: 4, lang: 'vi', dev: DEVICES[2], toddler: true });
async function runBot(browser, url, r) {
  const errors = [];
  const name = `bot age ${r.age} ${r.lang}${r.toddler ? ' toddler-pace' : ''}`;
  const { ctx, page } = await newPage(browser, r.dev, errors);
  try {
    if (r.toddler) await ctx.addInitScript(() => { let B; Object.defineProperty(window.CR, 'Bot', { configurable: true, get: () => B, set: v => { B = function (w, o) { return new v(w, Object.assign({}, o, { pace: 'toddler', skill: 0.75 })); }; B.prototype = v.prototype; } }); });
    await page.goto(`${url}?bot=1&speed=10&autostart=1&mute=1&age=${r.age}&lang=${r.lang}&seed=${60 + r.age}`);
    await page.waitForFunction(() => window.CR && CR.debug && CR.debug.world, null, { timeout: 20000 });
    await page.evaluate(() => window.__hook());
    // stars never go down: sampled every 250 ms
    await page.evaluate(() => { window.__starsDown = []; let last = 0; setInterval(() => { const s = CR.debug.world.stars; if (s < last) window.__starsDown.push([last, s]); last = s; }, 250); });
    await page.waitForFunction(() => CR.debug.mode === 'done', null, { timeout: 900000, polling: 500 });
    await page.waitForTimeout(500);
    const res = await page.evaluate(() => {
      const ev = window.__ev, w = CR.debug.world;
      const t0 = (ev.find(e => e.type === 'level') || { _t: 0 })._t, done = ev.find(e => e.type === 'sessionDone');
      const rounds = ev.filter(e => e.type === 'roundDone');
      return { secs: done ? done._t - t0 : null, worldT: w.time, levels: w.levels, rounds: rounds.length, starSum: rounds.reduce((a, e) => a + e.stars, 0), stars: w.stars, talks: ev.filter(e => e.type === 'talkResult').length, down: window.__starsDown,
        log: CR.debug.voiceLog.map(x => ({ text: x.text, lang: x.lang })), doneTitle: document.getElementById('doneTitle').textContent, plopStar: rounds.filter(e => e.misses === 0 && e.stars < 3).map(e => ({ r: e.round, st: e.stars, a: e.assisted })) };
    });
    check(res.rounds >= 12, 'only ' + res.rounds + ' rounds');
    check(res.down.length === 0, 'stars went down ' + JSON.stringify(res.down));
    check(res.log.every(x => !x.lang || x.lang === r.lang), 'voice log language mix');
    const left = res.log.filter(x => LEFTOVER.test(x.text));
    check(left.length === 0, 'leftover words in voice: ' + JSON.stringify(left.slice(0, 3)));
    const jung = res.log.filter(x => JUNGLE.test(x.text) && !/monkey|khỉ/i.test(x.text));
    if (jung.length) note(r.dev.name, name, 'jungle outside the monkey line: ' + JSON.stringify(jung.slice(0, 2)));
    if (r.lang === 'vi') { const nv = res.log.filter(x => !VI_CHARS.test(x.text)); if (nv.length / res.log.length > 0.1) note(r.dev.name, name, `${nv.length}/${res.log.length} VI lines without diacritics: ` + JSON.stringify([...new Set(nv.map(x => x.text))].slice(0, 6))); }
    if (res.plopStar.length) note(r.dev.name, name, 'rounds with 0 misses but < 3 stars (assist from soft presses / plops): ' + JSON.stringify(res.plopStar));
    check(errors.length === 0, 'errors: ' + errors.slice(0, 3).join(' | '));
    const min = res.secs != null ? (res.secs / 60).toFixed(1) : '?';
    if (r.age === 4 && r.toddler) check(res.secs <= 8 * 60, `age-4 toddler-pace session ${min} min > 8 min`);
    record(r.dev.name, name, true, `session ${min} min (world time), topics ${res.levels.join('/')}, rounds ${res.rounds}, stars ${res.stars}, talks ${res.talks}`);
  } catch (e) {
    let st = ''; try { st = JSON.stringify(await page.evaluate(() => CR.debug.getState())).slice(0, 300); } catch (x) { /* ignore */ }
    record(r.dev.name, name, false, (e && e.message ? e.message.split('\n')[0] : e) + (st ? ' state ' + st : '') + (errors.length ? ' errors: ' + errors.slice(0, 2).join(' | ') : ''));
  }
  await ctx.close();
}

/* ------------------------------------------------------------ headless sweep: every round completable (node vm, no browser) */
function sweep() {
  const { load } = require('../unit/load');
  const CR = load(['rng.js', 'content.js', 'world.js', 'weather.js', 'bot.js']);
  let fails = 0, sessions = 0, maxMin = 0;
  const detail = [];
  for (const age of [3, 4, 5, 6, 7]) for (let seed = 1; seed <= 6; seed++) {
    const w = new CR.World({ seed: 1000 * age + seed, age, lang: seed % 2 ? 'en' : 'vi' });
    const bot = new CR.Bot(w, { skill: 0.6, seed });
    w.newSession({});
    let t = 0, done = false, stuck = 0, lastKey = '';
    while (t < 1800) {
      bot.step(1 / 60); w.update(1 / 60); t += 1 / 60;
      for (const e of w.drainEvents()) { bot.onEvent(e); if (e.type === 'sessionDone') done = true; }
      if (done) break;
      const key = w.state + '|' + w.phase + '|' + w.round + '|' + w.flight + '|' + w.level;
      if (key === lastKey) stuck += 1 / 60; else { stuck = 0; lastKey = key; }
      if (stuck > 120) break;
    }
    sessions++;
    if (!done) { fails++; detail.push(`age ${age} seed ${seed}: not done after ${t.toFixed(0)} s at ${lastKey}`); }
    else maxMin = Math.max(maxMin, t / 60);
  }
  return { fails, sessions, maxMin, detail };
}

(async () => {
  const t0 = Date.now();
  if (!process.env.BOT_ONLY && !process.env.ONLY && !process.env.TESTS) {
    try { const s = sweep(); record('node', `headless sweep ${s.sessions} sessions (ages 3–7, skill 0.6)`, s.fails === 0, `max ${s.maxMin.toFixed(1)} min` + (s.detail.length ? '; ' + s.detail.slice(0, 3).join('; ') : '')); }
    catch (e) { record('node', 'headless sweep', false, String(e && e.stack).split('\n').slice(0, 3).join(' ')); }
  }
  const srv = await serve();
  const browser = await chromium.launch();
  try {
    if (!process.env.BOT_ONLY) for (const d of DEVICES.filter(d => !process.env.ONLY || d.name === process.env.ONLY)) await runDevice(browser, srv.url, d);
    if (!process.env.SKIP_BOT && !process.env.ONLY && !process.env.TESTS) for (let k = 0; k < BOT_RUNS.length; k += 4) await Promise.all(BOT_RUNS.slice(k, k + 4).map(r => runBot(browser, srv.url, r)));
  } catch (e) { record('-', 'runner', false, String(e && e.stack)); }
  await browser.close(); srv.close();
  const fails = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(OUT, 'functional_qa.json'), JSON.stringify({ date: new Date().toISOString(), secs: Math.round((Date.now() - t0) / 1000), results, notes }, null, 1));
  console.log(`\n${results.length - fails.length}/${results.length} passed, ${notes.length} notes, ${Math.round((Date.now() - t0) / 1000)} s`);
  if (fails.length) { console.log('FAILED:'); fails.forEach(f => console.log(`  ${f.device} ${f.test}: ${f.detail}`)); }
  process.exit(fails.length ? 1 : 0);
})();
