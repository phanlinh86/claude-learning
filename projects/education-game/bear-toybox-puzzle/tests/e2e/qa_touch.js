// Independent functional QA (real CDP touch input, isMobile/hasTouch contexts).
//   node tests/e2e/qa_touch.js            (touch tests on 4 devices + geometry/bot sessions)
//   PART=touch | PART=bot node tests/e2e/qa_touch.js
// Writes tests/out/qa/results.json. Exits 1 on any failure.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const OUT = path.join(__dirname, '..', 'out', 'qa'); fs.mkdirSync(OUT, { recursive: true });
const PART = process.env.PART || 'all';

const DEVICES = [
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3 },
  { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2 },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }
];
const GEO_EXTRA = [
  { name: 'iphoneSE-portrait', viewport: { width: 375, height: 667 }, dpr: 2 },
  { name: 'iphoneMax-portrait', viewport: { width: 430, height: 932 }, dpr: 3 },
  { name: 'ipadmini-portrait', viewport: { width: 744, height: 1133 }, dpr: 2 }
];

const results = [];
const record = (dev, test, ok, detail) => { results.push({ dev, test, ok, detail: detail || '' }); console.log(`${ok ? 'PASS' : 'FAIL'} ${dev.padEnd(18)} ${test}${detail ? '  — ' + detail : ''}`); };
class Fail extends Error {}
const check = (c, m) => { if (!c) throw new Fail(m); };

const INIT = () => {
  window.__said = [];
  const TB = window.TB = window.TB || {};
  let voice;
  Object.defineProperty(TB, 'Voice', { configurable: true, get: () => voice, set: v => {
    voice = v;
    if (v && v.say && !v.say.__w) { const o = v.say; v.say = function (t, opts) { window.__said.push(String(t)); return o.apply(this, arguments); }; v.say.__w = true; }
  } });
};
const tp = (x, y, id = 1) => ({ x: Math.round(x), y: Math.round(y), id, radiusX: 8, radiusY: 8, force: 1 });
const T = (cdp, type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
async function drag(cdp, page, a, b, n = 12, ms = 500) {
  await T(cdp, 'touchStart', [tp(a.x, a.y)]); await page.waitForTimeout(80);
  for (let i = 1; i <= n; i++) { const u = i / n; await T(cdp, 'touchMove', [tp(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u)]); await page.waitForTimeout(ms / n); }
  await page.waitForTimeout(150); await T(cdp, 'touchEnd', []);
}
async function tap(cdp, page, p, hold = 80) { await T(cdp, 'touchStart', [tp(p.x, p.y)]); await page.waitForTimeout(hold); await T(cdp, 'touchEnd', []); }
async function tapEl(page, sel) { const b = await page.locator(sel).first().boundingBox(); check(b, 'no ' + sel); await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2); }
const vis = (page, id) => page.evaluate(i => !document.getElementById(i).classList.contains('hidden'), id);
const hook = page => page.evaluate(() => { const E = TB.debug.events; if (E.__m) return; E.__m = 1; window.__ev = E.slice(); const o = E.push; E.push = function () { for (const x of arguments) window.__ev.push(x); return o.apply(this, arguments); }; });
const evLen = page => page.evaluate(() => window.__ev.length);
const evSince = (page, n) => page.evaluate(n => window.__ev.slice(n), n);

async function newPage(browser, d, errors) {
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
  await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + e));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  return { ctx, page, cdp: await ctx.newCDPSession(page) };
}
async function title(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.TB && TB.debug && TB.debug.mode === 'title', null, { timeout: 20000 });
  await hook(page); await page.waitForTimeout(250);
}
const waitPlay = page => page.waitForFunction(() => { const w = TB.debug.world; return w.interactive && TB.debug.answer() && w.pieces.every(p => p.state === 'rest' || p.state === 'placed' || p.state === 'gone'); }, null, { timeout: 20000 });
async function round(page, url, { topic = 'colors', age = 4, seed = 3, level = 1 } = {}) {
  await title(page, `${url}?mute=1&seed=${seed}&age=${age}`);
  await page.evaluate(([t, l]) => { TB.debug.startGame(); const w = TB.debug.world; w.levels[l] = t; w.startLevel(l); TB.debug.setSpeed(4); }, [topic, level]);
  await waitPlay(page);
  await page.evaluate(() => TB.debug.setSpeed(1));
  await page.waitForTimeout(400);
}
const info = page => page.evaluate(() => {
  const a = TB.debug.answer(), w = TB.debug.world, o = w.pieces.find(p => p.state === 'rest' && p.id !== a.piece);
  return { a, from: TB.debug.pieceScreen(a.piece), to: TB.debug.slotScreen(a.slot), other: o && { id: o.id, from: TB.debug.pieceScreen(o.id) } };
});

/* ------------------------------------------------------------------ touch tests */
const TESTS = {};
TESTS.boot_title_play = async ({ page, url }) => {
  await title(page, url + '?mute=1&seed=3');
  check(await vis(page, 'scrTitle'), 'title hidden');
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => TB.debug.world.state === 'round', null, { timeout: 15000 });
};
TESTS.wobble_grab_noon = async ({ page, cdp, url }) => {
  await round(page, url, { level: 1, seed: 5 });
  check(await page.evaluate(() => TB.debug.world.weather === 1 && TB.debug.getState().weather), 'not noon (mood 1, window breeze)');
  // wait for a real wobble / wind lean of the standing piece, then grab at its CURRENT (tipped) centre
  let best = null;
  for (let k = 0; k < 40; k++) {
    const s = await page.evaluate(() => { const a = TB.debug.answer(), p = TB.debug.world.pieceById(a.piece); return { rot: p.rot, dx: p.x - p.base.x }; });
    if (Math.abs(s.rot) > 0.04) { best = s; break; }
    await page.waitForTimeout(100);
  }
  // still grab even if the window breeze was weak; report the angle
  const g = await page.evaluate(() => { const a = TB.debug.answer(), p = TB.debug.world.pieceById(a.piece); return { a, rot: p.rot, from: TB.debug.pieceScreen(a.piece), to: TB.debug.slotScreen(a.slot), still: TB.debug.toScreen(p.base.x, p.base.y - p.L) }; });
  const n0 = await evLen(page);
  await drag(cdp, page, g.from, g.to);
  await page.waitForTimeout(600);
  const ev = (await evSince(page, n0)).map(e => e.type + (e.id ? ':' + e.id : ''));
  check(ev.includes('pickup:' + g.a.piece), `no pickup of the wobbling piece (rot ${g.rot.toFixed(3)}): ` + ev.join(','));
  check(ev.includes('placed:' + g.a.piece), 'not placed: ' + ev.join(','));
  return `rot at grab ${g.rot.toFixed(3)} rad, offset from the upright pos ${Math.hypot(g.from.x - g.still.x, g.from.y - g.still.y).toFixed(1)} css px${best ? '' : ' (wobble never > 0.04)'}`;
};
TESTS.wrong_drop_back_in_hay = async ({ page, cdp, url }) => {
  await round(page, url);
  const i = await info(page); check(i.other, 'no other piece');
  const n0 = await evLen(page);
  await drag(cdp, page, i.other.from, i.to);
  await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'peg' && e.id === id), [n0, i.other.id], { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  const ev = await evSince(page, n0), ty = ev.map(e => e.type);
  check(ty.includes('wrong') && !ty.includes('placed'), 'events: ' + ty.join(','));
  check(ev.some(e => e.type === 'peg' && e.id === i.other.id), 'no peg event: ' + ty.join(','));
  const s = await page.evaluate(id => ({ st: TB.debug.world.pieceById(id).state, m: TB.debug.world.misses }), i.other.id);
  check(s.st === 'rest' && s.m === 1, JSON.stringify(s));
};
TESTS.drop_off_board = async ({ page, cdp, url, d }) => {
  await round(page, url);
  const i = await info(page);
  const pt = await page.evaluate(([vw, vh, f]) => {
    const Z = TB.debug.boardScreen(), pad = 40;
    const c = [[0.5, 0.98], [0.03, 0.55], [0.97, 0.55], [0.03, 0.95], [0.97, 0.95]].map(([a, b]) => ({ x: a * vw, y: b * vh }))
      .filter(p => !(p.x > Z.x - pad && p.x < Z.x + Z.w + pad && p.y > Z.y - pad && p.y < Z.y + Z.h + pad) && Math.hypot(p.x - f.x, p.y - f.y) > 60);
    return c[0];
  }, [d.viewport.width, d.viewport.height, i.from]);
  check(pt, 'no off-board point');
  const n0 = await evLen(page);
  await drag(cdp, page, i.from, pt);
  await page.waitForTimeout(1200);
  const ty = (await evSince(page, n0)).map(e => e.type);
  check(ty.includes('home') && !ty.some(t => ['wrong', 'placed', 'nearMiss'].includes(t)), ty.join(','));
  check(await page.evaluate(id => TB.debug.world.pieceById(id).state === 'rest' && TB.debug.world.misses === 0, i.a.piece), 'not back / miss counted');
};
TESTS.quick_tap = async ({ page, cdp, url }) => {
  await round(page, url, { level: 0 });
  await page.waitForTimeout(3000);   // let the prompt be said
  const i = await info(page);
  const s0 = await page.evaluate(() => window.__said.length);
  const r0 = await page.evaluate(id => TB.debug.world.pieceById(id).rot, i.a.piece);
  const n0 = await evLen(page);
  await tap(cdp, page, i.from, 90);
  let maxRot = 0;
  for (let k = 0; k < 8; k++) { await page.waitForTimeout(60); maxRot = Math.max(maxRot, Math.abs(await page.evaluate(id => TB.debug.world.pieceById(id).rot, i.a.piece))); }
  const ty = (await evSince(page, n0)).map(e => e.type);
  const said = await page.evaluate(n => window.__said.slice(n), s0);
  const m = await page.evaluate(() => TB.debug.world.misses);
  check(ty.includes('tapPiece'), 'no tapPiece: ' + ty.join(','));
  check(!ty.some(t => ['wrong', 'placed', 'nearMiss'].includes(t)) && m === 0, 'judged: ' + ty.join(',') + ' misses ' + m);
  check(maxRot > Math.abs(r0) + 0.03, `piece did not wobble on tap (rot ${r0.toFixed(3)} → max ${maxRot.toFixed(3)})`);
  check(said.length >= 1, 'nothing said on tap');
  return `said "${said[0]}", wobble max ${maxRot.toFixed(2)}`;
};
TESTS.double_touch = async ({ page, cdp, url }) => {
  await round(page, url);
  const i = await info(page); check(i.other, 'no other');
  const n0 = await evLen(page);
  const a = i.from, b = i.to, o = i.other.from;
  await T(cdp, 'touchStart', [tp(a.x, a.y, 1)]); await page.waitForTimeout(80);
  await T(cdp, 'touchMove', [tp(a.x, a.y - 30, 1)]); await page.waitForTimeout(50);
  await T(cdp, 'touchStart', [tp(a.x, a.y - 30, 1), tp(o.x, o.y, 2)]); await page.waitForTimeout(50);
  await T(cdp, 'touchMove', [tp(a.x, a.y - 40, 1), tp(o.x - 50, o.y - 80, 2)]); await page.waitForTimeout(50);
  const h = await page.evaluate(() => TB.debug.world.held);
  await T(cdp, 'touchMove', [tp(a.x, a.y - 40, 1)]); await page.waitForTimeout(50);
  for (let k = 1; k <= 8; k++) { await T(cdp, 'touchMove', [tp(a.x + (b.x - a.x) * k / 8, a.y - 40 + (b.y - a.y + 40) * k / 8, 1)]); await page.waitForTimeout(40); }
  await page.waitForTimeout(150); await T(cdp, 'touchEnd', []); await page.waitForTimeout(500);
  const ev = await evSince(page, n0);
  check(h === i.a.piece, 'held changed to ' + h);
  check(ev.filter(e => e.type === 'pickup').length === 1 && ev.some(e => e.type === 'placed'), ev.map(e => e.type).join(','));
  check(await page.evaluate(id => TB.debug.world.pieceById(id).state === 'rest', i.other.id), 'second piece moved');
};
TESTS.rotate_mid_drag = async ({ page, cdp, url, d }) => {
  await round(page, url, { age: 7, seed: 4, level: 2 });
  const i = await info(page);
  const n0 = await evLen(page);
  await T(cdp, 'touchStart', [tp(i.from.x, i.from.y)]); await page.waitForTimeout(80);
  for (let k = 1; k <= 4; k++) { await T(cdp, 'touchMove', [tp(i.from.x + (i.to.x - i.from.x) * k / 8, i.from.y + (i.to.y - i.from.y) * k / 8)]); await page.waitForTimeout(40); }
  check(await page.evaluate(() => TB.debug.world.held) === i.a.piece, 'not held');
  const rot = { width: d.viewport.height, height: d.viewport.width };
  await page.setViewportSize(rot); await page.waitForTimeout(400);
  await T(cdp, 'touchMove', [tp(rot.width / 2, rot.height / 3)]); await page.waitForTimeout(60);
  await T(cdp, 'touchEnd', []); await page.waitForTimeout(1500);
  const ty = (await evSince(page, n0)).map(e => e.type);
  const g = await page.evaluate(geoCheck, { vw: rot.width, vh: rot.height });
  await page.setViewportSize(d.viewport); await page.waitForTimeout(300);
  check(!ty.some(t => ['placed', 'wrong', 'nearMiss'].includes(t)), 'cancelled drag judged: ' + ty.join(','));
  check(!g.held, 'still held');
  check(g.bad.length === 0, g.bad.slice(0, 4).join('; '));
};
TESTS.count_mode = async ({ page, cdp, url }) => {
  await round(page, url, { topic: 'count', age: 4 });
  const i = await info(page);
  const th = await page.evaluate(id => TB.debug.world.pieceById(id).thing, i.a.piece);
  check(th.kind === 'eggs', 'kind ' + th.kind);
  const s0 = await page.evaluate(() => window.__said.length), n0 = await evLen(page);
  await drag(cdp, page, i.from, i.to);
  await page.waitForTimeout(1200 + 800 * th.n);
  const ev = await evSince(page, n0), said = await page.evaluate(n => window.__said.slice(n), s0);
  const c = ev.filter(e => e.type === 'count').length;
  check(ev.some(e => e.type === 'placed') && c >= th.n, `placed? counts ${c}/${th.n}`);
  check(said.some(t => /one/i.test(t) && /button/i.test(t)), 'no count words: ' + JSON.stringify(said));
  return `${th.n} buttons (kind eggs), said ${JSON.stringify(said.slice(0, 3))}`;
};
TESTS.talk_tap = async ({ page, url }) => {
  await round(page, url, { seed: 9, level: 0 });
  await page.evaluate(() => { TB.debug.setBot(true, 1); TB.debug.setSpeed(8); });
  await page.waitForFunction(() => TB.debug.world.state === 'talk', null, { timeout: 150000, polling: 'raf' });
  await page.evaluate(() => { TB.debug.setBot(false); TB.debug.setSpeed(1); });
  await page.waitForTimeout(800);
  const t = await page.evaluate(() => ({ a: TB.debug.world.talk.answer, n: document.querySelectorAll('#talkChoices button').length, done: TB.debug.world.talkAnswered }));
  check(!t.done && t.n >= 2 && await vis(page, 'scrTalk'), JSON.stringify(t));
  const wrong = await page.evaluate(a => { const b = [...document.querySelectorAll('#talkChoices button')].find(x => x.dataset.id !== String(a)); return b && b.dataset.id; }, t.a);
  const r0 = await page.evaluate(() => TB.debug.stats.talkRight);
  await tapEl(page, `#talkChoices button[data-id="${t.a}"]`);
  await page.waitForTimeout(300);
  check(await page.evaluate(() => TB.debug.stats.talkRight) === r0 + 1, 'right answer not counted');
  await page.waitForFunction(() => TB.debug.mode === 'play' && TB.debug.world.state === 'round', null, { timeout: 25000 });
};
TESTS.pause_resume = async ({ page, url }) => {
  await round(page, url);
  await tapEl(page, '#btnPause'); await page.waitForTimeout(200);
  check(await page.evaluate(() => TB.debug.mode) === 'paused', 'not paused');
  const t0 = await page.evaluate(() => TB.debug.world.time); await page.waitForTimeout(600);
  check(await page.evaluate(() => TB.debug.world.time) === t0, 'time ran while paused');
  await tapEl(page, '#btnResume'); await page.waitForTimeout(500);
  check(await page.evaluate(() => TB.debug.mode) === 'play' && await page.evaluate(() => TB.debug.world.time) > t0, 'did not resume');
};
TESTS.visibility_pause = async ({ page, cdp, url }) => {
  await round(page, url);
  const i = await info(page);
  await T(cdp, 'touchStart', [tp(i.from.x, i.from.y)]); await page.waitForTimeout(80);
  await T(cdp, 'touchMove', [tp(i.from.x, i.from.y - 50)]); await page.waitForTimeout(60);
  const setHidden = h => page.evaluate(h => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => h }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => h ? 'hidden' : 'visible' }); document.dispatchEvent(new Event('visibilitychange')); }, h);
  await setHidden(true); await page.waitForTimeout(200);
  const s = await page.evaluate(() => ({ m: TB.debug.mode, h: TB.debug.world.held }));
  await setHidden(false);
  await T(cdp, 'touchEnd', []); await page.waitForTimeout(300);
  check(s.m === 'paused' && !s.h, JSON.stringify(s));
  check(await vis(page, 'scrPause'), 'no pause screen');
  await tapEl(page, '#btnResume'); await page.waitForTimeout(300);
  await waitPlay(page);
  const j = await info(page); const n0 = await evLen(page);
  await drag(cdp, page, j.from, j.to); await page.waitForTimeout(500);
  check((await evSince(page, n0)).some(e => e.type === 'placed'), 'drag after resume failed');
};
TESTS.shadow_tap = async ({ page, cdp, url }) => {
  // tapping every unfilled shadow must never pick up a piece standing in the hay
  await round(page, url, { age: 7, seed: 2, level: 3 });
  const pts = await page.evaluate(() => { const w = TB.debug.world; return w.slots.filter(s => !s.filled).map(s => { const b = w._box(s.thing, s.size); return [[0, 0], [-0.45, 0.45], [0.45, 0.45], [0, 0.48]].map(([u, v]) => TB.debug.toScreen(s.x + u * b.w, s.y + v * b.h)); }).flat(); });
  const n0 = await evLen(page), bad = [];
  for (const p of pts) { await tap(cdp, page, p, 60); await page.waitForTimeout(120); }
  const ev = await evSince(page, n0);
  ev.filter(e => e.type === 'pickup' || e.type === 'tapPiece').forEach(e => bad.push(e.type + ':' + e.id));
  check(bad.length === 0, 'tap on a shadow hit a standing piece: ' + bad.join(','));
};
// extra (iphone portrait only)
TESTS.language_switch = async ({ page, url }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await title(page, url + '?mute=1&seed=5');
  await tapEl(page, '.title-top [data-lang="vi"]'); await page.waitForTimeout(200);
  let s = await page.evaluate(() => ({ html: document.documentElement.lang, play: document.getElementById('logo2').textContent }));
  check(s.html === 'vi' && /Tranh Đồ Chơi/.test(s.play), JSON.stringify(s));
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => TB.debug.world.interactive, null, { timeout: 40000 });
  const b = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  check(/[ăâđêôơưạảấầ]/i.test(b), 'bubble not VI: ' + b);
  await tapEl(page, '#btnPause'); await tapEl(page, '#btnHome');
  await page.waitForFunction(() => TB.debug.mode === 'title');
  await tapEl(page, '.title-top [data-lang="en"]'); await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ html: document.documentElement.lang, play: document.getElementById('logo2').textContent }));
  check(s.html === 'en' && /Toy Box Puzzle/.test(s.play), JSON.stringify(s));
  return 'VI bubble: ' + b;
};
TESTS.parent_gate = async ({ page, cdp, url }) => {
  await title(page, url + '?mute=1');
  const g = await page.locator('#btnParents').boundingBox(), c = { x: g.x + g.width / 2, y: g.y + g.height / 2 };
  await tap(cdp, page, c, 100); await page.waitForTimeout(500);
  check(!(await vis(page, 'scrSettings')), 'short tap opened');
  for (let k = 0; k < 5; k++) { await tap(cdp, page, c, 40); await page.waitForTimeout(60); }
  await page.waitForTimeout(400);
  check(!(await vis(page, 'scrSettings')), 'rapid taps opened');
  await tap(cdp, page, c, 900); await page.waitForTimeout(400);
  check(!(await vis(page, 'scrSettings')), '0.9 s hold opened');
  // hold then slide finger off the button
  await T(cdp, 'touchStart', [tp(c.x, c.y)]); await page.waitForTimeout(500);
  await T(cdp, 'touchMove', [tp(c.x + 150, c.y + 150)]); await page.waitForTimeout(2000); await T(cdp, 'touchEnd', []);
  await page.waitForTimeout(300);
  const slid = await vis(page, 'scrSettings');
  if (slid) { await tapEl(page, '#btnSettingsDone'); await page.waitForTimeout(300); }
  await tap(cdp, page, c, 2300); await page.waitForTimeout(300);
  check(await vis(page, 'scrSettings'), '2.3 s hold did not open');
  await tapEl(page, '#btnSettingsDone');
  return slid ? 'NOTE: hold + slide 150 px off the gear for 2 s still opened settings' : '';
};
TESTS.settings_persist = async ({ page, cdp, url }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await title(page, url + '?mute=1');
  const g = await page.locator('#btnParents').boundingBox(), c = { x: g.x + g.width / 2, y: g.y + g.height / 2 };
  await tap(cdp, page, c, 2300); await page.waitForTimeout(300);
  await tapEl(page, '#ageChips [data-age="5"]');
  await tapEl(page, '#scrSettings [data-lang="vi"]');
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '30'; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
  await tapEl(page, '#btnSettingsDone');
  await title(page, url + '?mute=1');
  let s = await page.evaluate(() => TB.debug.getState().settings);
  check(s.age === 5 && s.lang === 'vi' && Math.abs(s.volume - 0.3) < 1e-6, 'not kept: ' + JSON.stringify(s));
  await title(page, url + '?mute=1&age=7&lang=en&speed=3&seed=9');
  await tapEl(page, '#btnPlay'); await page.waitForTimeout(800);
  const st = await page.evaluate(() => JSON.parse(localStorage.getItem('tb:settings')));
  check(st.age === 5 && st.lang === 'vi' && !('speed' in st) && !('seed' in st), 'URL flags saved: ' + JSON.stringify(st));
  // audio chain + volume
  const a = await page.evaluate(() => { const A = TB.debug.audio(); return { ctx: !!A.ctx, user: A.user && A.user.gain.value, comp: !!A.comp }; });
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  check(a.ctx && a.comp, 'audio chain: ' + JSON.stringify(a));
  return 'stored ' + JSON.stringify(st) + ' audio ' + JSON.stringify(a);
};

/* ------------------------------------------------------------------ geometry (runs in page) */
function geoCheck({ vw, vh }) {
  const w = TB.debug.world, v = TB.debug.view(), bad = [], s = v.s, L = w.layout;
  const sc = (x, y) => ({ x: v.left + x * s, y: v.top + y * s });
  const out = (p, m = 0) => p.x < -m || p.y < -m || p.x > vw + m || p.y > vh + m;
  for (const p of w.pieces) {
    if (p.state !== 'rest') continue;
    const b = w._box(p.thing, p.size), c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0);
    for (const [u, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const x = p.x + u * b.w / 2 * c - q * b.h / 2 * sn, y = p.y + u * b.w / 2 * sn + q * b.h / 2 * c, P = sc(x, y);
      if (out(P, 0.5)) { bad.push(`piece ${p.id} corner off screen (${P.x.toFixed(1)},${P.y.toFixed(0)}) rot ${(p.rot || 0).toFixed(2)} size ${p.size} box ${b.w.toFixed(0)}x${b.h.toFixed(0)} base.x ${p.base && p.base.x.toFixed(0)} W ${L.W.toFixed(0)} thing ${p.thing.kind || ''}`); break; }
    }
    if ('peg' in p) bad.push(`piece ${p.id} still has a peg`);
    if (p.base) {
      const P = sc(p.base.x, p.base.y); if (out(P)) bad.push(`base ${p.id} off screen`);
      const ex = p.base.x + p.L * Math.sin(p.rot), ey = p.base.y - p.L * Math.cos(p.rot);
      if (Math.hypot(ex - p.x, ey - p.y) > 0.75) bad.push(`piece ${p.id} not standing on its base`);
      const ln = w.lines[p.line];
      if (ln && ln.mode === 'park' && Math.abs(p.base.y - (ln.y + ln.bob)) > 1.5) bad.push(`piece ${p.id} base not on the hay top`);
      if (ln && ln.mode === 'park' && (p.base.x < ln.x0 - 0.5 || p.base.x > ln.x1 + 0.5)) bad.push(`piece ${p.id} base off its wagons`);
      // the row's highest corner (layout.tray.rows[].top) is the bound for every corner of a standing piece
      const row = L.tray.rows[ln ? ln.row : -1];
      if (row && ln.mode === 'park') for (const [u, q] of [[-1, -1], [1, -1]]) { const y = p.y + u * b.w / 2 * sn + q * b.h / 2 * c; if (y < row.top - 1) { bad.push(`piece ${p.id} corner ${(row.top - y).toFixed(1)} px above its row top`); break; } }
    }
  }
  // the trains: parked ones fully on screen; tractor right of the wagons
  for (const ln of w.lines || []) {
    if (ln.mode !== 'park') continue;
    const T = ln.tractor;
    for (const [x, y] of [[T.x, T.y + ln.bob], [T.x + T.w, T.y + ln.bob], [T.x + T.w, ln.groundY], [ln.x0, ln.y + ln.bob], [ln.x1, ln.groundY]]) {
      const P = sc(x, y); if (out(P)) { bad.push(`train row ${ln.row} off screen (${P.x.toFixed(0)},${P.y.toFixed(0)})`); break; }
    }
    if (T.x < ln.x1 - 0.5) bad.push(`tractor overlaps the wagons row ${ln.row}`);
    if (Math.abs(ln.bob) > 9.01) bad.push(`bob ${ln.bob.toFixed(1)} > 9`);
  }
  // trains / rows vs drop zones (board-rest coords == logical when interactive)
  if (w.interactive) {
    for (const sl of w.slots) {
      if (sl.filled) continue;
      const z = w.slotZone(sl.id), inZ = (x, y) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
      for (const ln of w.lines || []) if (ln.mode === 'park' && (inZ(ln.x0, ln.y) || inZ(ln.x1, ln.y) || inZ(ln.tractor.x, ln.tractor.y))) bad.push(`train row ${ln.row} inside the drop zone of ${sl.id}`);
      for (const r of L.tray.rows) if (r.top < z.y + z.h + w.cfg.zoneGap - 1 && r.x1 > z.x && r.x0 < z.x + z.w) bad.push(`row top ${r.top.toFixed(0)} < ${w.cfg.zoneGap} px below the drop zone of ${sl.id} (${(z.y + z.h).toFixed(0)})`);
      // shadow tap: any point of the slot's piece box that grabs a standing piece?
      const b = w._box(sl.thing, sl.size);
      for (let u = -0.5; u <= 0.5; u += 0.125) for (let q = -0.5; q <= 0.5; q += 0.125) {
        const hit = w._pieceAt(sl.x + u * b.w, sl.y + q * b.h);
        if (hit && hit.state === 'rest') { bad.push(`shadow of ${sl.id} at (${u},${q}) grabs standing ${hit.id}`); if (!window.__shadowDump) window.__shadowDump = { sl: { x: sl.x, y: sl.y, b, z }, p: { x: hit.x, y: hit.y, rot: hit.rot, size: hit.size, r: w._hitR(hit), base: hit.base && { x: hit.base.x, y: hit.base.y }, homeX: hit.homeX, homeY: hit.homeY, L: hit.L, vth: hit.vth, state: hit.state }, rows: L.tray.rows, board: Object.assign({}, L.board), vw, vh, s: v.s, others: w.pieces.map(o => [o.id, o.state, Math.round(o.x), Math.round(o.y)]), ev: TB.debug.events.slice(-8).map(e => e.type) }; u = 9; break; }
      }
      // a standing piece's tipped top corners inside the zone
      for (const p of w.pieces) {
        if (p.state !== 'rest') continue;
        const pb = w._box(p.thing, p.size), c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0);
        for (const [u, q] of [[-1, -1], [1, -1], [0, -1]]) { const x = p.x + u * pb.w / 2 * c - q * pb.h / 2 * sn, y = p.y + u * pb.w / 2 * sn + q * pb.h / 2 * c; if (inZ(x, y)) { bad.push(`standing ${p.id} corner inside the drop zone of ${sl.id}`); break; } }
      }
    }
  }
  return { bad, held: w.held, rows: ((L.tray || {}).rows || []).length };
}

/* ------------------------------------------------------------------ bot sessions with continuous geometry sampling */
async function botSession(browser, url, d, age, lang) {
  const errors = [];
  const { ctx, page } = await newPage(browser, d, errors);
  const name = `bot age ${age} ${lang}`;
  try {
    await page.addInitScript(geoCheck.toString().replace(/^function geoCheck/, 'window.__geo = function'));
    await page.goto(`${url}?bot=1&speed=8&autostart=1&mute=1&age=${age}&lang=${lang}&seed=${30 + age}`);
    await page.waitForFunction(() => window.TB && TB.debug && TB.debug.world && TB.debug.events, null, { timeout: 20000 });
    await page.evaluate(([vw, vh]) => {
      window.__bad = {}; window.__fl = []; window.__rows = 0; window.__frames = 0;
      const E = TB.debug.events, o = E.push;
      E.push = function () { for (const e of arguments) if (e.type === 'round' || e.type === 'roundDone' || e.type === 'sessionDone') window.__fl.push([e.type, TB.debug.world.flowers.length]); return o.apply(this, arguments); };
      const f = () => {
        try { const g = window.__geo({ vw, vh }); window.__frames++; window.__rows = Math.max(window.__rows, g.rows);
          for (const b of g.bad) { const k = b.replace(/[-\d.,() ]+/g, '#'); if (!window.__bad[k]) window.__bad[k] = { n: 0, ex: b, topic: TB.debug.world.topic, mood: TB.debug.world.weather, round: TB.debug.world.round }; window.__bad[k].n++; } } catch (e) { window.__bad.err = { n: 1, ex: String(e) }; }
        if (TB.debug.mode !== 'done') requestAnimationFrame(f);
      };
      requestAnimationFrame(f);
    }, [d.viewport.width, d.viewport.height]);
    await page.waitForFunction(() => TB.debug.mode === 'done', null, { timeout: 600000, polling: 1000 });
    await page.waitForFunction(() => TB.debug.world.bloom && TB.debug.world.bloom.open >= 0.99, null, { timeout: 30000 }).catch(() => {});
    const r = await page.evaluate(() => ({ bloom: TB.debug.world.bloom && { open: TB.debug.world.bloom.open, y: TB.debug.world.bloom.y }, fl: window.__fl, bad: window.__bad, frames: window.__frames, rows: window.__rows, flowers: TB.debug.world.flowers.length, stats: TB.debug.stats, dump: window.__shadowDump, ev: TB.debug.events.map(e => e.type).slice(-30), state: TB.debug.world.state }));
    // flowers: at the start of round k (k ≥ 1 within the session), flowers.length == number of rounds done so far
    let done = 0; const flowBad = [];
    for (const [t, n] of r.fl) { if (t === 'roundDone') done++; if (t === 'round' && n !== done) flowBad.push(`round start: flowers ${n}, rounds done ${done}`); }
    const badKeys = Object.values(r.bad);
    check(r.state === 'sessionDone', 'state ' + r.state);
    check(r.bloom && r.bloom.open >= 0.99, 'bloom ' + JSON.stringify(r.bloom));
    check(r.flowers === done, `final flowers ${r.flowers} vs rounds ${done}`);
    check(flowBad.length === 0, flowBad.slice(0, 3).join('; '));
    check(errors.length === 0, errors.slice(0, 3).join(' | '));
    if (r.dump) console.log('SHADOW DUMP', d.name, age, JSON.stringify(r.dump));
    check(badKeys.length === 0, 'geometry: ' + badKeys.map(b => `${b.ex} [${b.n} frames, topic ${b.topic} mood ${b.mood} rnd ${b.round}]`).slice(0, 5).join(' ; '));
    record(d.name, name, true, `rounds ${done}, flowers ${r.flowers}, bloom ${r.bloom.open.toFixed(2)}, rows ${r.rows}, frames ${r.frames}, wrong ${r.stats.wrong}`);
  } catch (e) { record(d.name, name, false, (e.message || String(e)).split('\n')[0]); }
  await ctx.close();
}

(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const t0 = Date.now();
  if (PART !== 'bot') {
    const list = ['boot_title_play', 'wobble_grab_noon', 'wrong_drop_back_in_hay', 'drop_off_board', 'quick_tap', 'double_touch', 'rotate_mid_drag', 'count_mode', 'pause_resume', 'visibility_pause', 'shadow_tap'];
    const extra = ['language_switch', 'parent_gate', 'settings_persist', 'talk_tap'];
    for (const d of DEVICES.filter(d => !process.env.DEV || d.name === process.env.DEV)) {
      const errors = [];
      const { ctx, page, cdp } = await newPage(browser, d, errors);
      for (const n of list.concat(d.name === 'iphone-portrait' ? extra : []).filter(n => !process.env.ONLY || process.env.ONLY.split(',').includes(n))) {
        const e0 = errors.length;
        try { const note = await TESTS[n]({ page, cdp, url: srv.url, d }); const er = errors.slice(e0); record(d.name, n, er.length === 0, er.length ? er.slice(0, 2).join(' | ') : note || ''); }
        catch (e) { record(d.name, n, false, (e.message || String(e)).split('\n')[0]); try { await page.setViewportSize(d.viewport); await T(cdp, 'touchCancel', []); } catch (x) {} }
      }
      await ctx.close();
    }
  }
  if (PART !== 'touch') {
    const jobs = [];
    const devs = DEVICES.concat(GEO_EXTRA);
    const ages = (process.env.AGES || '3,4,5,6,7').split(',').map(Number);
    let k = 0;
    for (const age of ages) for (const d of (process.env.ALLDEV ? devs : [devs[k % devs.length], devs[(k + 3) % devs.length]])) { jobs.push([d, age, (k++ % 2) ? 'vi' : 'en']); }
    const P = +process.env.PAR || 2;
    for (let i = 0; i < jobs.length; i += P) await Promise.all(jobs.slice(i, i + P).map(([d, a, l]) => botSession(browser, srv.url, d, a, l)));
  }
  await browser.close(); srv.close();
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify(results, null, 1));
  const f = results.filter(r => !r.ok).length;
  console.log(`\n${results.length - f}/${results.length} passed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  process.exit(f ? 1 : 0);
})();
