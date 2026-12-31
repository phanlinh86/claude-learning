// Functional QA (Tibu's Lotus Pond Puzzle) — Playwright, isMobile + hasTouch contexts on iPhone / iPad, portrait + landscape.
// Every drag is a REAL CDP touch sequence (Input.dispatchTouchEvent → pointer events → LP.Input → World): the bot bypasses
// the input layer, so this suite is the proof that fingers work.
//   node tests/e2e/functional.js                 (all)
//   ONLY=iphone-portrait node tests/e2e/functional.js     (one device for the per-device tests)
//   SKIP_BOT=1 node tests/e2e/functional.js      (skip the full bot sessions)
//   BOT_ONLY=1 node tests/e2e/functional.js      (only the 10 bot sessions: ages 3–7 × EN/VI)
//   BOT_ONLY=1 BOT_RUNS=3en,4vi node tests/e2e/functional.js   (only these bot sessions)
//   TESTS=quick_tap,drag_wrong node tests/e2e/functional.js   (only these per-device tests)
// Writes screenshots + results.json to tests/out/functional/. Exits 1 on any failure.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const OUT = path.join(__dirname, '..', 'out', 'functional'); fs.mkdirSync(OUT, { recursive: true });

const DEVICES = [
  { name: 'iphone-portrait', viewport: { width: 393, height: 852 }, dpr: 3, extra: true },
  { name: 'iphone-landscape', viewport: { width: 852, height: 393 }, dpr: 3 },
  { name: 'ipad-portrait', viewport: { width: 820, height: 1180 }, dpr: 2, extra: true },
  { name: 'ipad-landscape', viewport: { width: 1180, height: 820 }, dpr: 2 }
];
const BOT_RUNS = [
  { age: 3, lang: 'en', dev: 0 }, { age: 4, lang: 'vi', dev: 1 }, { age: 5, lang: 'en', dev: 2 },
  { age: 6, lang: 'vi', dev: 3 }, { age: 7, lang: 'en', dev: 0 },
  // the other language for every age
  { age: 3, lang: 'vi', dev: 2 }, { age: 4, lang: 'en', dev: 3 }, { age: 5, lang: 'vi', dev: 0 },
  { age: 6, lang: 'en', dev: 1 }, { age: 7, lang: 'vi', dev: 2 }
];
const VI_CHARS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

const results = [];
function record(device, test, ok, detail) {
  results.push({ device, test, ok, detail: detail || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${device.padEnd(16)} ${test}${ok ? '' : '  — ' + detail}`);
}
class Fail extends Error {}
const check = (cond, msg) => { if (!cond) throw new Fail(msg); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

// test-only instrumentation: record every prompt the game builds and every line it sends to the voice (uncapped)
const INIT = () => {
  window.__asks = []; window.__said = [];
  const LP = window.LP = window.LP || {};
  let i18n, voice;
  Object.defineProperty(LP, 'I18N', { configurable: true, get: () => i18n, set: v => {
    i18n = v;
    if (v && v.ask && !v.ask.__wrapped) { const o = v.ask; v.ask = function (lang, key) { const r = o.apply(this, arguments); window.__asks.push({ lang, key, text: r }); return r; }; v.ask.__wrapped = true; }
  } });
  Object.defineProperty(LP, 'Voice', { configurable: true, get: () => voice, set: v => {
    voice = v;
    if (v && v.say && !v.say.__wrapped) { const o = v.say; v.say = function (text, opts) { window.__said.push({ text: String(text), lang: (opts && opts.lang) || v._lang }); return o.apply(this, arguments); }; v.say.__wrapped = true; }
  } });
  // every speech-bubble text (bubble-only lines such as `enter`, `alive`, `train.out` never reach the voice)
  window.__bubbles = [];
  let ui;
  Object.defineProperty(LP, 'UI', { configurable: true, get: () => ui, set: v => {
    ui = v;
    if (v && v.say && !v.say.__wrapped) { const o = v.say; v.say = function (text) { if (text) window.__bubbles.push(String(text)); return o.apply(this, arguments); }; v.say.__wrapped = true; }
  } });
};

// old-theme words (Mumu's Cloud Land = the sister game this was re-themed from, the hay-wagon farm, Toto's Rainy Garden / the
// washing line) that must never be shown or spoken any more (DESIGN §D.6). Unicode-aware word boundaries: "tre" must not hit
// "tree" / "street", "mây" not "mấy".
const OLD_EN = /\b(toy ?box|toy ?room|toys?|chests?|teddy|teddies|bears?|nightcaps?|wind-up|wind-up mouse|Gấu Tibu|hippos?|music box|buttons?|rugs?|parade|Lulu|clouds?|cloudy|bamboos?|pandas?|whales?|lambs?|raindrops?|balloons?|rainbows?|Mumu|farms?|giraffes?|hay|wagons?|tractors?|pumpkins?|eggs?|barns?|windmills?|roosters?|piglets?|pigs?|piggy|chicks?|chickens?|cows?|milk|sheep|hens?|pony|goats?|churns?|wheelbarrows?|barrows?|oink|toot-toot|putt-putt|washing[- ]line|snails?|bananas?)\b|Hum-hum/i;
const OLD_VI = /(?<![\p{L}\p{M}])(hộp đồ chơi|phòng đồ chơi|đồ chơi|rương|gấu|mũ ngủ|dây cót|diễu hành|hà mã|hộp nhạc|cúc áo|thảm|mây|tre|măng|cá voi|cừu|giọt mưa|khinh khí cầu|cầu vồng|mầm|bóng bay|nông trại|hươu|rơm|xe chở|máy cày|bí ngô|trứng|kho thóc|chuồng|cối xay|gà trống|gà con|gà mái|con gà|con heo|heo con|lợn|con bò|bình sữa|con dê|cút kít|tút tút|bình bịch|ụt ịt|Ư-ừm|dây phơi|ốc sên|chuối)(?![\p{L}\p{M}])/iu;
// the child's own name may legitimately be "Mầm" (the settings test types it): strip the saved name before scanning
let CHILD_NAMES = [];
const oldWords = t => { let s = String(t || '').normalize('NFC'); for (const n of CHILD_NAMES) s = s.split(n).join(' '); const m = OLD_EN.exec(s) || OLD_VI.exec(s); return m ? m[0] : null; };

/** in-page geometry: resting pieces' rotated boxes, parked trains (tractor + wagons), unfilled slots — all inside the screen;
 *  every standing piece's centre = base + L·(sin θ, −cos θ) on its train's hay top; resting piece corners below the drop zones */
function geoAll({ vw, vh }) {
  const w = LP.debug.world, v = LP.debug.view(), s = v.s, out = [];
  const sc = (x, y) => ({ x: v.left + x * s, y: v.top + y * s });
  const off = (P, m = 1) => P.x < -m || P.y < -m || P.x > vw + m || P.y > vh + m;
  const r1 = n => Math.round(n * 10) / 10;
  for (const p of w.pieces) {
    if (p.state !== 'rest') continue;
    const b = w._box(p.thing, p.size), c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0);
    for (const [u, q] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const P = sc(p.x + u * b.w / 2 * c - q * b.h / 2 * sn, p.y + u * b.w / 2 * sn + q * b.h / 2 * c);
      if (off(P)) { out.push(`piece ${p.id} corner off screen (${r1(P.x)},${r1(P.y)}) rot ${r1(p.rot)}`); break; }
    }
    if (p.base && isFinite(p.L)) {
      const ex = p.base.x + p.L * Math.sin(p.rot), ey = p.base.y - p.L * Math.cos(p.rot);
      if (Math.hypot(ex - p.x, ey - p.y) > 0.75) out.push(`piece ${p.id} not standing on its base (off by ${r1(Math.hypot(ex - p.x, ey - p.y))})`);
      const ln = w.lines[p.line], lf = (w.leaves || []).find(q => q.pieceOf === p.id);
      if (ln && ln.mode === 'park') {
        if (!lf) out.push(`piece ${p.id} stands with no lotus leaf`);
        else if (Math.abs(p.base.y - lf.y) > 1.5 || Math.abs(p.base.x - lf.x) > 1.5) out.push(`piece ${p.id} base (${r1(p.base.x)},${r1(p.base.y)}) not on its leaf (${r1(lf.x)},${r1(lf.y)})`);
        else if (lf.unfurl < 0.999 || lf.sink > 1e-3) out.push(`piece ${p.id} stands on a leaf not flat/up (unfurl ${r1(lf.unfurl)}, sink ${r1(lf.sink)})`);
      }
    }
    if (Math.abs(p.rot) > 0.3 + 1e-3) out.push(`piece ${p.id} tipped ${r1(p.rot * 100) / 100} rad > 0.3`);
  }
  for (const ln of w.lines || []) {
    if (ln.mode !== 'park') continue;
    const T = ln.tractor, pts = [[T.x, T.y + ln.bob], [T.x + T.w, T.y + ln.bob], [T.x + T.w, ln.groundY], [ln.x0, ln.y + ln.bob], [ln.x1, ln.groundY]];
    for (const [x, y] of pts) { const P = sc(x, y); if (off(P)) { out.push(`train row ${ln.row} off screen at (${r1(P.x)},${r1(P.y)}) tractor x ${r1(T.x)} w ${r1(T.w)} W ${r1(w.layout.W)}`); break; } }
    for (const wg of ln.wagons || []) if (wg.x0 < ln.x0 - 0.5 || wg.x1 > ln.x1 + 0.5) out.push(`wagon outside its train row ${ln.row}`);
    if (T.x < ln.x1 - 0.5) out.push(`tractor overlaps its wagons row ${ln.row}`);
  }
  for (const q of w.slots) { const P = sc(q.x, q.y); if (off(P)) out.push('slot ' + q.id + ' off screen'); }
  for (const lf of w.leaves || []) {
    if (lf.state === 'wait' || lf.state === 'furl') continue;
    for (const P of [sc(lf.x - lf.w / 2, lf.y), sc(lf.x + lf.w / 2, lf.y), sc(lf.x, lf.y + 6)]) if (off(P)) { out.push(`leaf ${lf.id} off screen at (${r1(P.x)},${r1(P.y)})`); break; }
    if (!isFinite(lf.x) || !isFinite(lf.y) || !isFinite(lf.w)) out.push(`leaf ${lf.id} NaN`);
  }
  const fl = (w.leaves || []).filter(q => q.state === 'float').sort((a, b) => a.line - b.line || a.x - b.x);
  for (let k = 1; k < fl.length; k++) if (fl[k].line === fl[k - 1].line && fl[k - 1].x + fl[k - 1].w / 2 > fl[k].x - fl[k].w / 2 + 0.5) out.push(`leaves ${fl[k - 1].id} / ${fl[k].id} overlap`);
  if (w.interactive) {
    for (const sl of w.slots) {
      if (sl.filled) continue;
      const z = w.slotZone(sl.id);
      for (const p of w.pieces) {
        if (p.state !== 'rest') continue;
        const b = w._box(p.thing, p.size), c = Math.cos(p.rot || 0), sn = Math.sin(p.rot || 0);
        for (const [u, q] of [[-1, -1], [1, -1], [0, -1]]) {
          const x = p.x + u * b.w / 2 * c - q * b.h / 2 * sn, y = p.y + u * b.w / 2 * sn + q * b.h / 2 * c;
          if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) { out.push(`standing ${p.id} corner inside the drop zone of ${sl.id}`); break; }
        }
      }
    }
  }
  return { out, held: w.held, states: w.pieces.map(p => p.state), modes: (w.lines || []).map(l => l.mode) };
}

/* ---------------------------------------------------------------- touch helpers (CDP) */
const tp = (x, y, id = 1) => ({ x: Math.round(x), y: Math.round(y), id, radiusX: 8, radiusY: 8, force: 1 });
async function touchStart(cdp, pts) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts }); }
async function touchMove(cdp, pts) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts }); }
async function touchEnd(cdp, pts = []) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts }); }
/** a real finger: press at a, n moves along a slight curve to b, hold still, lift */
async function drag(cdp, page, a, b, { n = 14, ms = 600, hold = 160, bow = 24 } = {}) {
  await touchStart(cdp, [tp(a.x, a.y)]);
  await page.waitForTimeout(90);
  for (let i = 1; i <= n; i++) {
    const u = i / n, bw = Math.sin(u * Math.PI) * bow;
    await touchMove(cdp, [tp(a.x + (b.x - a.x) * u + bw * 0.3, a.y + (b.y - a.y) * u - bw)]);
    await page.waitForTimeout(ms / n);
  }
  await page.waitForTimeout(hold);   // the spring-follow settles under the finger
  await touchEnd(cdp);
}
async function tap(cdp, page, p, hold = 80) {
  await touchStart(cdp, [tp(p.x, p.y)]);
  await page.waitForTimeout(hold);
  await touchEnd(cdp);
}
async function tapEl(page, sel) {
  const b = await page.locator(sel).first().boundingBox();
  check(b, 'element not visible: ' + sel);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}
// LP.debug.events is capped at 300 (shift) and keeps only {type, id} → record the FULL world events (kind, x, y …) uncapped in
// window.__evAll by wrapping world.drainEvents (main drains once per frame, in order)
const hookEvents = page => page.evaluate(() => {
  const w = LP.debug.world; if (w.__hooked) return; w.__hooked = true;
  window.__evAll = LP.debug.events.map(e => Object.assign({}, e));
  const o = w.drainEvents; w.drainEvents = function () { const r = o.apply(this, arguments); for (const e of r) window.__evAll.push(e); return r; };
});
const evCount = (page, type, id) => page.evaluate(([t, i]) => window.__evAll.filter(e => e.type === t && (i == null || e.id === i)).length, [type, id]);
const evSince = (page, n0) => page.evaluate(n => window.__evAll.slice(n).map(e => e.type), n0);
const evLen = page => page.evaluate(() => window.__evAll.length);
const visible = (page, id) => page.evaluate(i => !document.getElementById(i).classList.contains('hidden'), id);

/* ---------------------------------------------------------------- setup */
async function newPage(browser, d, errors, init = true) {
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
  if (init) await ctx.addInitScript(INIT);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e)));
  page.on('requestfailed', r => errors.push('requestfailed: ' + r.url() + ' ' + (r.failure() && r.failure().errorText)));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  page.on('crash', () => errors.push('PAGE CRASH'));
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp };
}
async function gotoTitle(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.LP && LP.debug && LP.debug.mode === 'title', null, { timeout: 20000 });
  await hookEvents(page);
  await page.waitForTimeout(300);
}
/** a fresh round of `topic` at `age`, waiting for the first open ask (speed 1 when it is open) */
async function setupRound(page, url, { topic = 'colors', age = 4, seed = 3, lang = '' } = {}) {
  await gotoTitle(page, `${url}?mute=1&seed=${seed}&age=${age}${lang ? '&lang=' + lang : ''}`);
  await page.evaluate(t => { LP.debug.startGame(); const w = LP.debug.world; w.levels[0] = t; w.startLevel(0); LP.debug.setSpeed(4); }, topic);
  await page.waitForFunction(() => LP.debug.world.interactive && LP.debug.answer(), null, { timeout: 20000 });
  await page.evaluate(() => LP.debug.setSpeed(1));
  await page.waitForTimeout(300);
}
const waitInteractive = page => page.waitForFunction(() => LP.debug.world.interactive && LP.debug.answer() &&
  LP.debug.world.pieces.every(p => p.state !== 'home' && p.state !== 'wrong' && p.state !== 'snap'), null, { timeout: 15000 });
async function answerInfo(page) {
  return page.evaluate(() => {
    const a = LP.debug.answer(), w = LP.debug.world;
    const other = w.pieces.find(p => p.state === 'rest' && p.id !== a.piece);
    return { a, from: LP.debug.pieceScreen(a.piece), to: LP.debug.slotScreen(a.slot), other: other ? { id: other.id, from: LP.debug.pieceScreen(other.id) } : null };
  });
}
/** after page.setViewportSize: wait until main.js re-laid the world for the new orientation (resize is debounced 120 ms; a loaded
 *  runner can take longer) */
const waitRelayout = (page, vp) => page.waitForFunction(([w, h]) => { const v = LP.debug.view(); return innerWidth === w && innerHeight === h && (v.W > v.H) === (w > h) && LP.debug.world.layout.W === v.W; }, [vp.width, vp.height], { timeout: 10000, polling: 50 });
/** wait (world-time tolerant) until the drag since event n0 was judged: placed / wrong / nearMiss / home / tapPiece */
const waitOutcome = (page, n0) => page.waitForFunction(n => window.__evAll.slice(n).some(e => /^(placed|wrong|nearMiss|home|tapPiece)$/.test(e.type)), n0, { timeout: 6000 }).catch(() => {});
async function shot(page, d, name) { try { await page.screenshot({ path: path.join(OUT, `${d.name}-${name}.png`) }); } catch (e) { /* ignore */ } }

/* ---------------------------------------------------------------- tests */
const T = {};
T.boot_title = async ({ page, url, d, errors }) => {
  const e0 = errors.length;
  await gotoTitle(page, url + '?mute=1&seed=3');
  await page.waitForTimeout(800);
  await shot(page, d, '0-title');
  check(/Tibu/.test(await page.title()), 'document title: ' + await page.title());
  check(await visible(page, 'scrTitle'), 'title screen hidden');
  check(!(await visible(page, 'loading')), 'loading screen still shown');
  const pb = await page.locator('#btnPlay').boundingBox();
  check(pb && pb.width >= 44 && pb.height >= 44, 'play button too small / missing: ' + JSON.stringify(pb));
  check(pb.x >= 0 && pb.y >= 0 && pb.x + pb.width <= d.viewport.width && pb.y + pb.height <= d.viewport.height, 'play button off screen');
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => LP.debug.mode === 'play', null, { timeout: 5000 });
  await page.waitForFunction(() => LP.debug.world.state === 'round', null, { timeout: 15000 });
  await page.waitForTimeout(1500);
  check(errors.length === e0, 'boot errors: ' + errors.slice(e0).join(' | '));
};
T.drag_correct = async ({ page, cdp, url, d }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  const n0 = await evCount(page, 'placed', i.a.piece);
  await drag(cdp, page, i.from, i.to);
  await page.waitForTimeout(500);
  await shot(page, d, '1-placed');
  const st = await page.evaluate(id => LP.debug.world.pieceById(id).state, i.a.piece);
  check(await evCount(page, 'placed', i.a.piece) === n0 + 1, 'no placed event; piece state ' + st);
  check(st === 'placed', 'piece state after snap: ' + st);
  check(await evCount(page, 'pickup', i.a.piece) >= 1, 'no pickup event');
};
T.drag_wrong = async ({ page, cdp, url, d }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  check(i.other, 'no other piece on the pond');
  const n0 = await evLen(page);
  await drag(cdp, page, i.other.from, i.to);
  await page.waitForTimeout(250);
  await shot(page, d, '2-wrong');
  const evs = await evSince(page, n0);
  check(evs.includes('wrong'), 'no wrong event: ' + evs.join(','));
  check(!evs.includes('placed'), 'wrong piece was placed');
  await page.waitForTimeout(1500);
  const st = await page.evaluate(id => LP.debug.world.pieceById(id).state, i.other.id);
  check(st === 'rest', 'wrong piece did not fly home: ' + st);
  const misses = await page.evaluate(() => LP.debug.world.misses);
  check(misses === 1, 'misses after one wrong drop: ' + misses);
  const back = await page.evaluate(id => window.__evAll.filter(e => (e.type === 'peg' || e.type === 'hayPuff') && e.id === id).map(e => e.type + ':' + e.kind), i.other.id);
  check(back.includes('peg:wrong'), 'no peg {kind:wrong} event when the wrong piece landed back on its leaf: ' + back.join(','));
  check(back.includes('hayPuff:land'), 'no hayPuff {kind:land} when it landed back on its leaf: ' + back.join(','));
  const g = await page.evaluate(geoAll, { vw: d.viewport.width, vh: d.viewport.height });
  check(g.out.length === 0, 'after the wrong drop: ' + g.out.slice(0, 3).join('; '));
};
T.near_miss_then_magnet = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  // the board point farthest from the asked slot's drop zone (logical), in CSS px
  const far = await page.evaluate(sid => {
    const w = LP.debug.world, Z = w.boardZone(), sz = w.slotZone(sid), B = w.layout.board;
    let best = null, bd = -1;
    for (let gx = 0.08; gx <= 0.92; gx += 0.07) for (let gy = 0.1; gy <= 0.9; gy += 0.07) {
      const x = B.x + gx * B.w, y = B.y + gy * B.h;
      const dx = Math.max(sz.x - x, 0, x - (sz.x + sz.w)), dy = Math.max(sz.y - y, 0, y - (sz.y + sz.h)), dd = Math.hypot(dx, dy);
      if (dd > bd) { bd = dd; best = { x, y }; }
    }
    void Z;
    return { pt: LP.debug.toScreen(best.x, best.y), d: bd };
  }, i.a.slot);
  check(far.d > 40, 'board too small for a near-miss point outside the zone (' + far.d + ')');
  const n0 = await evLen(page);
  await drag(cdp, page, i.from, far.pt);
  await page.waitForTimeout(250);
  let evs = await evSince(page, n0);
  check(evs.includes('nearMiss'), 'no nearMiss event: ' + evs.join(','));
  check(!evs.includes('wrong') && !evs.includes('placed'), 'near miss counted as wrong/placed: ' + evs.join(','));
  check(await page.evaluate(() => LP.debug.world.magnet === true && LP.debug.world.misses === 0), 'magnet not set or a miss counted');
  await waitInteractive(page);
  check(await page.evaluate(([n, id]) => window.__evAll.slice(n).some(e => e.type === 'peg' && e.kind === 'near' && e.id === id), [n0, i.a.piece]), 'no peg {kind:near} after the near miss');
  const from2 = await page.evaluate(id => LP.debug.pieceScreen(id), i.a.piece);
  const n1 = await evLen(page);
  await drag(cdp, page, from2, far.pt);
  await page.waitForTimeout(500);
  evs = await evSince(page, n1);
  check(evs.includes('placed'), 'second drop anywhere on the board did not snap (magnet): ' + evs.join(','));
};
T.drop_outside_home = async ({ page, cdp, url, d }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  const pt = await page.evaluate(([vw, vh, from]) => {
    const w = LP.debug.world, Z = w.boardZone(), v = LP.debug.view();
    const toL = (x, y) => ({ x: (x - v.left) / v.s, y: (y - v.top) / v.s });
    const inZ = p => p.x >= Z.x && p.x <= Z.x + Z.w && p.y >= Z.y && p.y <= Z.y + Z.h;
    const c = [[0.5, 0.97], [0.04, 0.5], [0.96, 0.5], [0.08, 0.92], [0.92, 0.92], [0.5, 0.6], [0.92, 0.4], [0.08, 0.4]]
      .map(([a, b]) => ({ x: a * vw, y: b * vh }))
      .filter(p => !inZ(toL(p.x, p.y)) && Math.hypot(p.x - from.x, p.y - from.y) > 80);
    return c[0] || null;
  }, [d.viewport.width, d.viewport.height, i.from]);
  check(pt, 'no point outside the board found');
  const n0 = await evLen(page);
  await drag(cdp, page, i.from, pt);
  await page.waitForTimeout(250);
  const evs = await evSince(page, n0);
  check(evs.includes('home'), 'no home event: ' + evs.join(','));
  check(!evs.some(t => t === 'wrong' || t === 'placed' || t === 'nearMiss'), 'drop outside judged as ' + evs.join(','));
  await page.waitForTimeout(900);
  const st = await page.evaluate(id => LP.debug.world.pieceById(id).state, i.a.piece);
  check(st === 'rest', 'piece not back home: ' + st);
  check(await page.evaluate(([n, id]) => window.__evAll.slice(n).some(e => e.type === 'peg' && e.kind === 'home' && e.id === id), [n0, i.a.piece]), 'no peg {kind:home} when it landed back on its leaf');
  const g = await page.evaluate(geoAll, { vw: d.viewport.width, vh: d.viewport.height });
  check(g.out.length === 0, 'after landing back on its leaf: ' + g.out.slice(0, 3).join('; '));
};
T.quick_tap = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  await page.waitForTimeout(3200);   // let the prompt be spoken (its protection ends) so the tap line may interrupt
  const i = await answerInfo(page);
  const n0 = await evLen(page), L0 = await page.evaluate(() => window.__said.length);
  // a sloppy little tap: ≈ 8 css px of finger wobble, 0.12 s
  await page.evaluate(id => { window.__tapMax = { th: 0, up: 0 }; window.__tapStop = false; const f = () => { const p = LP.debug.world.pieceById(id);
    if (p && p.state === 'rest') { window.__tapMax.th = Math.max(window.__tapMax.th, Math.abs(p.rot || 0)); window.__tapMax.up = Math.max(window.__tapMax.up, p.homeY - p.y); }
    if (!window.__tapStop) requestAnimationFrame(f); }; requestAnimationFrame(f); }, i.a.piece);
  // (no waits between the CDP calls: on a loaded headless machine each call can take a frame of 100+ ms and the world clock
  //  would see a > 0.35 s press — a long press, not a tap)
  //  — and the world clock runs at 0.25× during the press, so a loaded runner cannot turn the tap into a long press)
  await page.evaluate(() => LP.debug.setSpeed(0.25));
  const t0 = await page.evaluate(() => LP.debug.world.time);
  await touchStart(cdp, [tp(i.from.x, i.from.y)]);
  await touchMove(cdp, [tp(i.from.x + 5, i.from.y - 6)]);
  await touchEnd(cdp);
  const tt = await page.evaluate(t => LP.debug.world.time - t, t0);
  await page.evaluate(() => LP.debug.setSpeed(1));
  await page.waitForFunction(id => LP.debug.world.pieceById(id).state === 'rest', i.a.piece, { timeout: 3000 }).catch(() => {});
  // (the sampler records only while the piece stands again on the rug: the wobble peak comes ≈ 0.16 s after the glide back)
  await page.waitForTimeout(900);
  const mx = await page.evaluate(() => { window.__tapStop = true; return window.__tapMax; });
  const evs = await page.evaluate(n => window.__evAll.slice(n).map(e => e.type + (e.kind ? ':' + e.kind : '')), n0);
  check(evs.includes('tapPiece'), `no tapPiece event (press → read ${tt.toFixed(2)} s of world time): ` + evs.join(','));
  check(!evs.some(t => /^(placed|wrong|nearMiss|home)$/.test(t)), 'tap judged as a drop: ' + evs.join(','));
  check(evs.includes('peg:tap'), 'no peg {kind:tap} (the wobble back on its leaf): ' + evs.join(','));
  const s = await page.evaluate(id => ({ st: LP.debug.world.pieceById(id).state, m: LP.debug.world.misses }), i.a.piece);
  check(s.st === 'rest' && s.m === 0, 'after tap: ' + JSON.stringify(s));
  check(mx.th >= 0.12, `the tapped piece did not wobble (max |θ| ${mx.th.toFixed(3)} rad, want ≈ 0.25)`);
  check(mx.up < 4, `the tapped piece hopped ${mx.up.toFixed(1)} px up (a tap = wobble only, no hop)`);
  const said = await page.evaluate(n => window.__said.slice(n).map(s => s.text), L0);
  check(said.length >= 1, 'nothing said on a tap (sayTap names the piece)');
  return `said "${said[0]}", wobble ${mx.th.toFixed(2)} rad, rise ${mx.up.toFixed(1)} px`;
};
T.long_press_not_tap = async ({ page, cdp, url }) => {
  // a press held still > 0.35 s is a drag that ends where it started (off the board): home quietly, never a tap or a miss
  await setupRound(page, url);
  const i = await answerInfo(page);
  const n0 = await evLen(page);
  await tap(cdp, page, i.from, 650);
  await page.waitForTimeout(900);
  const evs = await evSince(page, n0);
  check(!evs.includes('tapPiece') && !evs.some(t => t === 'wrong' || t === 'placed'), 'long press: ' + evs.join(','));
  const s = await page.evaluate(id => ({ st: LP.debug.world.pieceById(id).state, m: LP.debug.world.misses }), i.a.piece);
  check(s.st === 'rest' && s.m === 0, 'long press left the piece away / counted a miss: ' + JSON.stringify(s) + ' ' + evs.join(','));
};
T.drop_high = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  // 85 logical px ABOVE the top edge of the slot's piece box (children let go high: the zone reaches 90 px up)
  const hi = await page.evaluate(sid => {
    const w = LP.debug.world, s = w.slotById(sid), b = w._box(s.thing, s.size);
    return { pt: LP.debug.toScreen(s.x, s.y - b.h / 2 - 85), dy: b.h / 2 + 85 };
  }, i.a.slot);
  const n0 = await evLen(page);
  await drag(cdp, page, i.from, hi.pt, { bow: 0 });
  await page.waitForTimeout(500);
  const evs = await evSince(page, n0);
  check(evs.includes('placed'), `drop ${hi.dy.toFixed(0)} px above the slot centre did not snap: ` + evs.join(','));
};
T.second_finger_ignored = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  check(i.other, 'no other piece');
  const n0 = await evLen(page);
  const a = i.from, b = i.to, o = i.other.from;
  await touchStart(cdp, [tp(a.x, a.y, 1)]);
  await page.waitForTimeout(80);
  const mid = { x: a.x + (b.x - a.x) * 0.3, y: a.y + (b.y - a.y) * 0.3 };
  await touchMove(cdp, [tp(mid.x, mid.y, 1)]);
  await page.waitForTimeout(60);
  // a second finger lands on another tray piece and wiggles; then it lifts first
  await touchStart(cdp, [tp(mid.x, mid.y, 1), tp(o.x, o.y, 2)]);
  await page.waitForTimeout(60);
  await touchMove(cdp, [tp(mid.x, mid.y, 1), tp(o.x + 40, o.y - 60, 2)]);
  await page.waitForTimeout(60);
  const heldMid = await page.evaluate(() => LP.debug.world.held);
  // CDP: a touchEnd always lifts EVERY finger; a touchMove that leaves finger 2 out lifts only finger 2
  await touchMove(cdp, [tp(mid.x, mid.y, 1)]);
  await page.waitForTimeout(60);
  const heldAfter2 = await page.evaluate(() => LP.debug.world.held);
  check(heldAfter2 === i.a.piece, 'lifting the second finger dropped the piece: ' + heldAfter2);
  for (let k = 1; k <= 8; k++) { const u = 0.3 + 0.7 * k / 8; await touchMove(cdp, [tp(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, 1)]); await page.waitForTimeout(40); }
  await page.waitForTimeout(160);
  await touchEnd(cdp);
  await page.waitForTimeout(500);
  const evs = await evSince(page, n0);
  check(heldMid === i.a.piece, 'second finger changed the held piece: ' + heldMid);
  check(evs.filter(t => t === 'pickup').length === 1, 'pickups: ' + evs.join(','));
  check(evs.includes('placed'), 'first finger lost its piece after a second finger: ' + evs.join(','));
};
T.rotate_mid_drag = async ({ page, cdp, url, d }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  const n0 = await evLen(page);
  await touchStart(cdp, [tp(i.from.x, i.from.y)]);
  await page.waitForTimeout(80);
  for (let k = 1; k <= 5; k++) { await touchMove(cdp, [tp(i.from.x + (i.to.x - i.from.x) * k / 10, i.from.y + (i.to.y - i.from.y) * k / 10)]); await page.waitForTimeout(40); }
  check(await page.evaluate(() => LP.debug.world.held) === i.a.piece, 'piece not held before rotating');
  const rot = { width: d.viewport.height, height: d.viewport.width };
  await page.setViewportSize(rot);
  await waitRelayout(page, rot);
  await page.waitForTimeout(150);
  await touchMove(cdp, [tp(Math.min(rot.width - 5, i.to.x), Math.min(rot.height - 5, i.to.y))]);
  await page.waitForTimeout(80);
  await touchEnd(cdp);
  await page.waitForTimeout(1200);
  await shot(page, d, '3-rotated');
  const evs = await evSince(page, n0);
  const s = await page.evaluate(([vw, vh]) => {
    const w = LP.debug.world, v = LP.debug.view(), out = [];
    const bad = (x, y, r) => x - r < -1 || y - r < -1 || x + r > vw + 1 || y + r > vh + 1;
    for (const p of w.pieces) {
      if (p.state === 'gone') continue;
      const c = LP.debug.toScreen(p.x, p.y), r = p.size * 0.45 * v.s;
      if (bad(c.x, c.y, r)) out.push('piece ' + p.id + ' ' + p.state + ' at ' + Math.round(c.x) + ',' + Math.round(c.y));
    }
    for (const q of w.slots) { const c = LP.debug.slotScreen(q.id), r = q.size * 0.45 * v.s; if (bad(c.x, c.y, r)) out.push('slot ' + q.id + ' at ' + Math.round(c.x) + ',' + Math.round(c.y)); }
    const B = LP.debug.boardScreen();
    return { out, held: w.held, states: w.pieces.map(p => p.state), W: v.W, H: v.H, board: B };
  }, [rot.width, rot.height]);
  check(!evs.some(t => t === 'placed' || t === 'wrong' || t === 'nearMiss'), 'the cancelled drag was judged: ' + evs.join(','));
  check(!s.held && !s.states.includes('held'), 'drag not cancelled: ' + JSON.stringify(s.states));
  check(s.out.length === 0, 'outside the screen after rotation: ' + s.out.join('; '));
  const g = await page.evaluate(geoAll, { vw: rot.width, vh: rot.height });
  check(g.out.length === 0, 'pond rows / leaves / standing pieces after rotation: ' + g.out.slice(0, 3).join('; '));
  check(!s.states.includes('home'), 'the cancelled piece is not standing on its leaf: ' + s.states.join(','));
  // (main cancels the drag BEFORE World.setViewport, which then re-stands the gliding piece at its new spot at once: no peg event —
  //  MECHANICS §2 says cancelDrag → peg {kind:'home'}; reported as a P3 note, not a child-facing bug)
  // fingers still work in the new orientation
  await waitInteractive(page);
  const j = await answerInfo(page);
  const n1 = await evLen(page);
  await drag(cdp, page, j.from, j.to);
  await waitOutcome(page, n1);
  await page.waitForTimeout(300);
  const ev2 = await evSince(page, n1);
  await page.setViewportSize(d.viewport);
  await page.waitForTimeout(300);
  check(ev2.includes('placed'), 'drag after rotation did not place: ' + ev2.join(','));
};
T.leaf_enter_and_stand = async ({ page, cdp, url, d }) => {
  // DESIGN §E.3 / §E.8: per spot a furled lotus leaf rises out of the water (wave per row, leafRise per leaf, farthest from the
  // rock first), unfurls flat (unfurl 0 → 1), then the piece JUMPS out of the water (piecePop) in a spinning arc and lands standing
  // on it (pieceLand); the row parks; the first ask comes only after every piece stands. No grab is possible before parked.
  await gotoTitle(page, `${url}?mute=1&seed=4&age=4`);
  const n0 = await evLen(page);
  await page.evaluate(() => { LP.debug.startGame(); const w = LP.debug.world; w.levels[0] = 'colors'; w.startLevel(0); LP.debug.setSpeed(0.5); });
  await page.waitForFunction(() => LP.debug.world.state === 'round', null, { timeout: 20000 });
  await page.evaluate(() => { window.__ent = []; window.__entStop = false; const f = () => { const w = LP.debug.world;
    if (w.lines && w.lines.length) window.__ent.push({ ph: w.phase, ask: !!LP.debug.answer(), it: !!w.interactive, item: w.layout.item,
      lines: w.lines.map(l => ({ mode: l.mode, y: l.y, mx: l.mouth && l.mouth.x })),
      lv: (w.leaves || []).map(l => ({ id: l.id, p: l.pieceOf, st: l.state, u: l.unfurl, s: l.sink, x: l.x, y: l.y, w: l.w })),
      ps: w.pieces.map(p => ({ id: p.id, st: p.state, y: p.y, hy: p.homeY, rot: p.rot, pop: p.pop, air: p.air, ch: p.ch && p.ch.ph, sz: p.size })) });
    if (!window.__entStop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  // no grab before parked: press a piece that already stands on its leaf while the enter still runs (another one still waits/jumps)
  let early = 'not tried';
  const got = await page.waitForFunction(() => { const w = LP.debug.world; if (w.phase !== 'enter') return 'late';
    const p = w.pieces.find(q => q.state === 'rest'), o = w.pieces.some(q => q.state === 'drop');
    if (p && o) { window.__early = { id: p.id, s: LP.debug.toScreen(p.x, p.y) }; return 'ok'; } return false; }, null, { timeout: 20000, polling: 'raf' }).then(h => h.jsonValue()).catch(() => 'timeout');
  if (got === 'ok') {
    const e = await page.evaluate(() => window.__early), m0 = await evLen(page);
    await touchStart(cdp, [tp(e.s.x, e.s.y)]); await page.waitForTimeout(60);
    await touchMove(cdp, [tp(e.s.x + 20, e.s.y - 50)]); await page.waitForTimeout(60);
    const held = await page.evaluate(() => LP.debug.world.held);
    await touchEnd(cdp);
    const ev = await page.evaluate(n => window.__evAll.slice(n).map(x => x.type + (x.kind ? ':' + x.kind : '')), m0);
    check(!held && !ev.some(t => t === 'pickup' || t === 'tapPiece'), 'a piece standing on its leaf was grabbed before the row parked: held ' + held + ' ' + ev.join(','));
    early = 'pressed ' + e.id + ' during the enter: ' + (ev.join(',') || 'nothing');
  }
  await page.evaluate(() => LP.debug.setSpeed(1));
  await page.waitForFunction(() => LP.debug.world.interactive && LP.debug.answer(), null, { timeout: 25000 });
  await page.waitForTimeout(1200);
  const fr = await page.evaluate(() => { window.__entStop = true; return window.__ent; });
  const evs = await page.evaluate(n => window.__evAll.slice(n), n0), ty = evs.map(e => e.type);
  const st = await page.evaluate(() => { const w = LP.debug.world; return { np: w.pieces.length, nl: w.lines.length, modes: w.lines.map(l => l.mode), mouth: w.lines.map(l => ({ row: l.row, x: l.mouth.x })),
    leaves: w.leaves.map(l => ({ id: l.id, p: l.pieceOf, st: l.state, u: l.unfurl, s: l.sink, w: l.w })), sizes: Object.fromEntries(w.pieces.map(p => [p.id, p.size])), leafK: w.cfg && w.cfg.leafK }; });
  const cnt = t => ty.filter(x => x === t).length;
  check(cnt('wave') === st.nl, `wave events ${cnt('wave')} ≠ ${st.nl} pond rows`);
  check(cnt('parked') === st.nl, `parked ${cnt('parked')} ≠ ${st.nl} rows`);
  check(cnt('leafRise') === st.np, `leafRise ${cnt('leafRise')} ≠ ${st.np} pieces (one leaf per spot)`);
  check(cnt('piecePop') === st.np, `piecePop ${cnt('piecePop')} ≠ ${st.np} pieces`);
  check(cnt('pieceLand') === st.np, `pieceLand ${cnt('pieceLand')} ≠ ${st.np} pieces (each lands exactly once)`);
  check(ty.includes('boardIn'), 'no boardIn');
  const iw = ty.indexOf('wave'), ir = ty.indexOf('leafRise'), ilp = ty.lastIndexOf('pieceLand'), ip = ty.lastIndexOf('parked'), ia = ty.indexOf('ask');
  check(iw >= 0 && iw <= ir && ir < ty.indexOf('piecePop') && ilp < ip && ip < ia, `order wave ${iw} → leafRise ${ir} → pop → last pieceLand ${ilp} → parked ${ip} → ask ${ia}`);
  // every piece jumps only after ITS leaf rose; leaves rise farthest from the rock first
  for (const e of evs.filter(x => x.type === 'piecePop')) { const k = evs.findIndex(x => x.type === 'leafRise' && x.piece === e.id); check(k >= 0 && k < evs.indexOf(e), `piece ${e.id} jumped before its leaf rose`); }
  const byRow = {}; for (const e of evs.filter(x => x.type === 'leafRise')) { const m = st.mouth.find(q => q.row === e.row); (byRow[e.row] = byRow[e.row] || []).push(Math.abs(e.x - (m ? m.x : 0))); }
  for (const r in byRow) check(byRow[r].every((v, k) => k === 0 || v <= byRow[r][k - 1] + 0.5), `row ${r}: leaves not risen farthest first: ` + byRow[r].map(v => v.toFixed(0)).join(','));
  // leaves: one per piece, unfurl seen mid-way (furled cone → flat), flat + up at the ask, width ≈ leafK × item
  check(st.leaves.length === st.np && st.np > 0 && st.leaves.every(l => st.sizes[l.p] != null), 'leaves ≠ pieces: ' + JSON.stringify(st.leaves));
  const mids = fr.flatMap(q => q.lv.filter(l => l.u > 0.05 && l.u < 0.95));
  check(mids.length >= 2, 'never saw a leaf unfurling (0 < unfurl < 1): ' + mids.length + ' frames');
  check(fr.some(q => q.lv.some(l => l.st === 'rise' && l.s > 0.2)), 'never saw a leaf rising from under the water (sink > 0.2)');
  check(st.leaves.every(l => l.u === 1 && l.s === 0 && l.st === 'float'), 'leaves not flat / up after parking: ' + JSON.stringify(st.leaves));
  const wr = st.leaves.map(l => l.w / st.sizes[l.p]);
  check(wr.every(r => r > 0.8 && r < 1.4), 'leaf widths not ≈ 1.15 × item: ' + wr.map(r => r.toFixed(2)).join(','));
  // a piece only jumps once its leaf is (nearly) flat; ballistic arc above its rest spot with spin; nothing airborne at the ask
  const fly = fr.flatMap(q => q.ps.filter(p => p.ch === 'fly').map(p => Object.assign({ item: q.item, lf: q.lv.find(l => l.p === p.id) }, p)));
  check(fly.length >= 3, 'too few frames with a piece in flight: ' + fly.length);
  check(fly.every(p => p.lf && p.lf.u > 0.5), 'a piece jumped while its leaf was still furled: ' + JSON.stringify(fly.find(p => !p.lf || p.lf.u <= 0.5)));
  const apex = Math.max(...fly.map(p => (p.hy - p.y) / p.item));
  check(apex > 0.3, `jump apex only ${apex.toFixed(2)} × item above the rest centre`);
  const spin = Math.max(...fly.map(p => Math.abs(p.rot)));
  check(spin > 1, 'pieces did not spin in flight (max |rot| ' + spin.toFixed(2) + ')');
  const firstAsk = fr.find(q => q.ask);
  check(firstAsk && firstAsk.ps.every(p => p.st !== 'drop' && p.pop === 1 && !p.air), 'the first ask came while a piece was still under water / in the air: ' + JSON.stringify(firstAsk && firstAsk.ps.filter(p => p.st === 'drop')));
  check(!fr.some(q => q.it && q.ph === 'enter'), 'world interactive during the enter');
  check(st.modes.every(m => m === 'park'), 'rows not parked: ' + st.modes.join(','));
  // standing pieces: centre = base + L·(sin θ, −cos θ), the hit circle at the CURRENT centre, base = its leaf (rides the bob)
  const smp = [];
  for (let k = 0; k < 6; k++) {
    smp.push(await page.evaluate(() => {
      const w = LP.debug.world, p = w.pieces.find(q => q.state === 'rest'), h = w.pieceHit(p.id), lf = w.leaves.find(l => l.pieceOf === p.id);
      return { id: p.id, x: p.x, y: p.y, hx: h.x, hy: h.y, bx: p.base.x, by: p.base.y, L: p.L, th: p.rot, lx: lf && lf.x, ly: lf && lf.y, q: p.q || 0 };
    }));
    await page.waitForTimeout(140);
  }
  check(smp.every(q => Math.abs(q.x - q.hx) < 1e-6 && Math.abs(q.y - q.hy) < 1e-6), 'hit circle not at the current centre: ' + JSON.stringify(smp[0]));
  check(smp.every(q => Math.hypot(q.bx + q.L * Math.sin(q.th) - q.x, q.by - q.L * Math.cos(q.th) - q.y) < 0.75), 'piece not standing L px above its base: ' + JSON.stringify(smp[0]));
  check(smp.every(q => q.lx != null && Math.abs(q.by - q.ly) < 1.5 && Math.abs(q.bx - q.lx) < 1.5), 'base not on its leaf: ' + JSON.stringify(smp[0]));
  const bobs = smp.map(q => q.ly); check(Math.max(...bobs) - Math.min(...bobs) > 0.3, 'the leaf does not bob (y range ' + (Math.max(...bobs) - Math.min(...bobs)).toFixed(2) + ' px)');
  const g = await page.evaluate(geoAll, { vw: d.viewport.width, vh: d.viewport.height });
  check(g.out.length === 0, 'parked: ' + g.out.slice(0, 3).join('; '));
  // a pickup lifts it off its leaf: hayPuff {kind:'pickup'}, leaf ripple (hay) → 1, the empty leaf stays at its spot
  const i = await answerInfo(page);
  await page.evaluate(id => { window.__pk = { hay: 0, lhay: 0, leaf: true }; window.__pkStop = false; const f = () => { const w = LP.debug.world, p = w.pieceById(id), lf = w.leaves.find(l => l.pieceOf === id);
    if (p) window.__pk.hay = Math.max(window.__pk.hay, p.hay || 0);
    if (lf) window.__pk.lhay = Math.max(window.__pk.lhay, lf.hay || 0); else if (w.held === id) window.__pk.leaf = false;
    if (!window.__pkStop) requestAnimationFrame(f); }; requestAnimationFrame(f); }, i.a.piece);
  const n1 = await evLen(page);
  await touchStart(cdp, [tp(i.from.x, i.from.y)]);
  await page.waitForTimeout(90);
  await touchMove(cdp, [tp(i.from.x + 10, i.from.y - 40)]);
  await page.waitForTimeout(120);
  const pk = await page.evaluate(id => { const lf = LP.debug.world.leaves.find(l => l.pieceOf === id); return { held: LP.debug.world.held, empty: lf && lf.empty, pk: window.__pk }; }, i.a.piece);
  // carry it into its hole: the empty leaf furls and sinks (leafSink {kind:'placed'}) and is gone
  for (let k = 1; k <= 10; k++) { await touchMove(cdp, [tp(i.from.x + 10 + (i.to.x - i.from.x - 10) * k / 10, i.from.y - 40 + (i.to.y - i.from.y + 40) * k / 10)]); await page.waitForTimeout(40); }
  await page.waitForTimeout(160);
  await touchEnd(cdp);
  await page.waitForTimeout(1500);
  await page.evaluate(() => { window.__pkStop = true; });
  const ev1 = await page.evaluate(n => window.__evAll.slice(n).map(e => e.type + (e.kind ? ':' + e.kind : '')), n1);
  const gone = await page.evaluate(id => !LP.debug.world.leaves.some(l => l.pieceOf === id), i.a.piece);
  check(pk.held === i.a.piece, 'piece not picked up');
  check(ev1.includes('hayPuff:pickup'), 'no hayPuff {kind:pickup}: ' + ev1.join(','));
  check(pk.pk.lhay > 0.3 || pk.pk.hay > 0.3, 'no ripple on the leaf at a pickup: ' + JSON.stringify(pk.pk));
  check(pk.pk.leaf && pk.empty === true, 'the leaf did not stay (empty) at its spot while the piece was held: ' + JSON.stringify(pk));
  check(ev1.includes('placed') && ev1.includes('leafSink:placed'), 'no leafSink {kind:placed} after placing: ' + ev1.join(','));
  check(gone, 'the placed piece\'s leaf is still on the pond 1.5 s later');
  return `${early}; flight frames ${fly.length}, apex ${apex.toFixed(2)}×item, spin ${spin.toFixed(2)} rad, unfurl frames ${mids.length}, ${st.np} pieces / ${st.nl} row(s)`;
};
/** slow the game down around the enter phase (the chest pops the pieces out), then press the pieces while they fly / wobble */
async function slowRound(page, url, speed = 0.3, { age = 4, topic = 'colors', seed = 4, round = 0 } = {}) {
  await gotoTitle(page, `${url}?mute=1&seed=${seed}&age=${age}`);
  await page.evaluate(t => { LP.debug.startGame(); const w = LP.debug.world; w.levels[0] = t; w.startLevel(0); LP.debug.setSpeed(4); }, topic);
  if (round > 0) {   // a later (full-size) round: the bot plays the earlier ones fast, then stops at the new round's enter
    await page.evaluate(() => { LP.debug.setBot(true, 1); LP.debug.setSpeed(8); });
    await page.waitForFunction(r => { const w = LP.debug.world; if (w.state === 'talk' && w.talk && !w.talkAnswered) w.talkAnswer(w.talk.answer);
      return w.round >= r && w.state === 'round' && w.phase === 'enter'; }, round, { timeout: 120000, polling: 'raf' });
    await page.evaluate(() => { LP.debug.setBot(false); LP.debug.setSpeed(0.25); });
  }
  await page.waitForFunction(() => LP.debug.world.state === 'round' && LP.debug.world.phase === 'enter', null, { timeout: 20000, polling: 'raf' });
  await page.evaluate(s => LP.debug.setSpeed(s), speed);
}
T.press_while_popping = async ({ page, cdp, url }) => {
  await slowRound(page, url, 0.2);
  // 1) while the pieces fly out of the chest: a press on a flying / bouncing piece is a soft 'early' touch — no pickup, nothing breaks
  await page.waitForFunction(() => { const w = LP.debug.world, v = LP.debug.view(); if (w.phase !== 'enter') return false;
    const nb = w._tibuBox(), ok = p => p.state === 'drop' && p.pop > 0.5 && v.left + p.x * v.s > 30 && p.x < w.layout.W - 20 && !(p.x > nb.x - 40 && p.x < nb.x + nb.w + 40 && p.y > nb.y && p.y < nb.y + nb.h);
    window.__ride = w.pieces.find(ok); return !!window.__ride; }, null, { timeout: 15000, polling: 'raf' });
  const ride = await page.evaluate(() => ({ id: window.__ride.id, s: LP.debug.toScreen(window.__ride.x, window.__ride.y) }));
  let n0 = await evLen(page);
  await tap(cdp, page, ride.s, 60);
  let ev = await page.evaluate(n => window.__evAll.slice(n).map(e => e.type + (e.kind ? ':' + e.kind : '')), n0);
  check(!ev.some(t => t === 'pickup' || t === 'tapPiece'), 'a jumping piece was grabbed during the enter: ' + ev.join(','));
  check(ev.includes('soft:early'), 'no soft {kind:early} for a press during the enter: ' + ev.join(','));
  // 2) the ask comes while the landed pieces still wobble — the hit test must follow the moving piece
  await page.waitForFunction(() => { const w = LP.debug.world; return w.phase === 'play' && LP.debug.answer(); }, null, { timeout: 15000, polling: 'raf' });
  const br = await page.evaluate(() => {
    const w = LP.debug.world, a = LP.debug.answer(), p = w.pieceById(a.piece);
    return { id: p.id, th: p.th, from: LP.debug.pieceScreen(p.id), to: LP.debug.slotScreen(a.slot), self: w._pieceAt(p.x, p.y) === p };
  });
  check(br.self, 'the hit test at the wobbling piece\'s centre does not find it');
  n0 = await evLen(page);
  await touchStart(cdp, [tp(br.from.x, br.from.y)]);
  await page.waitForTimeout(60);
  await touchMove(cdp, [tp(br.from.x, br.from.y - 20)]);
  await page.waitForTimeout(60);
  const held = await page.evaluate(() => LP.debug.world.held);
  await page.evaluate(() => LP.debug.setSpeed(1));
  for (let k = 1; k <= 10; k++) { await touchMove(cdp, [tp(br.from.x + (br.to.x - br.from.x) * k / 10, br.from.y - 20 + (br.to.y - br.from.y + 20) * k / 10)]); await page.waitForTimeout(40); }
  await page.waitForTimeout(160);
  await touchEnd(cdp);
  await page.waitForTimeout(500);
  ev = await evSince(page, n0);
  check(held === br.id, `pressing the asked piece right at the ask (θ ${br.th.toFixed(2)}) grabbed ${held}`);
  check(ev.includes('placed'), 'the piece grabbed at the ask was not placed: ' + ev.join(','));
  return `θ ${br.th.toFixed(2)} rad at the ask`;
};
T.rotate_mid_enter = async (ctx) => rotateMidEnter(ctx, {});
// age 7, 5 pieces: on portrait phones the pieces need two rug rows (two chests) — rotate while both pop
T.rotate_mid_enter_age7 = async (ctx) => rotateMidEnter(ctx, { age: 7, topic: 'add', seed: 12, round: 2 });
async function rotateMidEnter({ page, cdp, url, d }, opt) {
  // rotate while pieces are still flying out of the chest AND some still wait inside it; a finger is down (soft early) during the
  // rotation. Afterwards: nothing in the air or in the chest, every piece stands on the new rug rows, lids shut, each piece landed
  // exactly once, the ask follows, and fingers work.
  await slowRound(page, url, 0.25, opt);
  await page.waitForFunction(() => { const w = LP.debug.world; return w.phase === 'enter' && w.pieces.some(p => p.ch && p.ch.ph === 'fly') && w.pieces.some(p => p.state === 'drop' && p.pop === 0); }, null, { timeout: 20000, polling: 'raf' });
  const before = await page.evaluate(() => ({ fly: LP.debug.world.pieces.filter(p => p.ch && p.ch.ph === 'fly').length, inChest: LP.debug.world.pieces.filter(p => p.state === 'drop' && p.pop === 0).length, n: LP.debug.evAllLen }));
  const n0 = await evLen(page);
  const rnd0 = await page.evaluate(() => window.__evAll.map(e => e.type).lastIndexOf('round'));
  // a finger presses the board area during the enter and stays down through the rotation
  const B = await page.evaluate(() => LP.debug.boardScreen());
  await touchStart(cdp, [tp(B.x + B.w * 0.5, B.y + B.h * 0.5)]);
  await page.waitForTimeout(60);
  const rot = { width: d.viewport.height, height: d.viewport.width };
  await page.setViewportSize(rot);
  await waitRelayout(page, rot);
  await touchMove(cdp, [tp(Math.min(rot.width - 5, B.x + 30), Math.min(rot.height - 5, B.y + 30))]);
  await touchEnd(cdp);
  // right after the rotation (still slow): nothing in the air / in the chest
  const s0 = await page.evaluate(() => { const w = LP.debug.world; return { ph: w.phase, ps: w.pieces.map(p => ({ id: p.id, st: p.state, pop: p.pop, air: p.air, ch: p.ch && p.ch.ph })), lid: w.lines.map(l => l.lid), modes: w.lines.map(l => l.mode), lv: w.leaves.map(l => ({ id: l.id, u: l.unfurl, s: l.sink, st: l.state })) }; });
  await page.evaluate(() => LP.debug.setSpeed(1));
  await page.waitForFunction(() => LP.debug.world.interactive && LP.debug.answer(), null, { timeout: 20000 });
  await page.waitForTimeout(1500);
  const s = await page.evaluate(() => { const w = LP.debug.world, L = w.layout; return { W: L.W, H: L.H, modes: w.lines.map(l => l.mode), lid: w.lines.map(l => l.lid), nl: w.lines.length,
    ps: w.pieces.map(p => ({ id: p.id, st: p.state, pop: p.pop, air: p.air })),
    rowsMatch: w.lines.every(l => L.tray.rows[l.row] && Math.abs(l.y - L.tray.rows[l.row].line) < 0.5 && Math.abs(l.groundY - L.tray.rows[l.row].y) < 0.5) }; });
  const evs = await page.evaluate(([n, r]) => window.__evAll.slice(r), [n0, rnd0]);
  const g = await page.evaluate(geoAll, { vw: rot.width, vh: rot.height });
  await shot(page, d, '3b-rotated-mid-enter');
  const stuck = s0.ps.filter(p => p.st === 'drop' || p.pop < 1 || p.air);
  check(stuck.length === 0, `right after rotating mid-enter (${before.fly} flying, ${before.inChest} under water) pieces still in the air / under water: ` + JSON.stringify(stuck));
  check(s0.lv.length === s0.ps.length && s0.lv.every(l => l.u === 1 && l.s === 0 && l.st === 'float'), 'leaves not all up + flat right after rotating mid-enter: ' + JSON.stringify(s0.lv));
  check(!evs.some(e => e.type === 'pickup' || e.type === 'placed' || e.type === 'wrong'), 'the finger held through the rotation was judged: ' + evs.map(e => e.type).join(','));
  check(s.modes.every(m => m === 'park'), 'rows not parked after a rotation mid-enter: ' + s.modes.join(','));
  check(s.rowsMatch, 'pond rows not on the new layout\'s tray rows after the rotation');
  const land = {}; for (const e of evs) if (e.type === 'pieceLand') land[e.id] = (land[e.id] || 0) + 1;
  const bad = s.ps.filter(p => land[p.id] !== 1);
  check(bad.length === 0, 'pieceLand not exactly once per piece: ' + JSON.stringify(land));
  const ty = evs.map(e => e.type);
  check(ty.filter(t => t === 'wave').length >= 1 && ty.filter(t => t === 'parked').length === s.nl, `wave ${ty.filter(t => t === 'wave').length} / parked ${ty.filter(t => t === 'parked').length} for ${s.nl} rows`);
  check(ty.lastIndexOf('parked') < ty.indexOf('ask'), 'ask before every row parked');
  check(g.out.length === 0, 'after rotating mid-enter: ' + g.out.slice(0, 3).join('; '));
  const j = await answerInfo(page);
  const n1 = await evLen(page);
  await drag(cdp, page, j.from, j.to);
  await waitOutcome(page, n1);
  await page.waitForTimeout(300);
  const ev = await evSince(page, n1);
  await page.setViewportSize(d.viewport);
  await waitRelayout(page, d.viewport);
  await page.waitForTimeout(300);
  const g2 = await page.evaluate(geoAll, { vw: d.viewport.width, vh: d.viewport.height });
  check(ev.includes('placed'), 'drag after a rotation mid-enter did not place: ' + ev.join(','));
  check(g2.out.length === 0, 'after rotating back mid-round: ' + g2.out.slice(0, 3).join('; '));
  return `rotated with ${before.fly} piece(s) jumping, ${before.inChest} under water; ${s.ps.length} pieces / ${s.nl} pond row(s) after`;
}
T.round_done_board_out = async ({ page, cdp, url, d }) => {
  // age 4: the round has a distractor piece, so the round end has a leftover to hop off and a leaf to sink
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 6 });
  // the warm-up round has no distractor: the bot plays it fast, the test takes over in the next round (that has one)
  if (await page.evaluate(() => LP.debug.world.pieces.every(p => p.slot))) {
    await page.evaluate(() => { window.__r0 = LP.debug.world.round; LP.debug.setBot(true, 1); LP.debug.setSpeed(6); });
    await page.waitForFunction(() => { const w = LP.debug.world; return w.round > window.__r0 && w.state === 'round' && w.interactive && LP.debug.answer() && w.pieces.some(p => !p.slot); }, null, { timeout: 60000, polling: 'raf' });
    await page.evaluate(() => { LP.debug.setBot(false); LP.debug.setSpeed(1); });
    await page.waitForTimeout(300);
  }
  const n0 = await evLen(page);
  await page.evaluate(() => { window.__out = []; window.__outStop = false; const f = () => { const w = LP.debug.world;
    window.__out.push({ r: w.round, ph: w.phase, st: w.state, modes: (w.lines || []).map(l => l.mode), nl: (w.leaves || []).length,
      furl: (w.leaves || []).filter(l => l.state === 'furl').map(l => ({ u: l.unfurl, s: l.sink })), left: w.pieces.filter(p => p.state !== 'placed' && p.state !== 'gone').length, outHop: w.pieces.some(p => p.ch && p.ch.ph === 'out') });
    if (!window.__outStop) requestAnimationFrame(f); }; requestAnimationFrame(f); });
  for (let k = 0; k < 6; k++) {
    const st = await page.evaluate(() => LP.debug.world.state);
    if (st !== 'round') break;
    try { await waitInteractive(page); } catch (e) { break; }
    const i = await answerInfo(page);
    await drag(cdp, page, i.from, i.to);
    await page.waitForTimeout(400);
    await page.waitForFunction(() => { const w = LP.debug.world; return w.state !== 'round' || (w.interactive && w.pieces.every(p => p.state !== 'snap' && p.state !== 'fly')); }, null, { timeout: 15000 }).catch(() => {});
    await page.waitForTimeout(900 + 600 * 5);   // count runs / step lines
  }
  await page.waitForFunction(() => window.__evAll.some(e => e.type === 'boardOut'), null, { timeout: 20000 });
  await shot(page, d, '6-pageturn');
  const evs = await evSince(page, n0);
  for (const t of ['placed', 'roundDone', 'alive', 'ooh', 'boardOut']) check(evs.includes(t), 'no ' + t + ' event after finishing the picture: ' + evs.join(','));
  check(!evs.includes('wrong'), 'a correct real-touch drag was judged wrong');
  const r0 = await page.evaluate(() => LP.debug.world.round);
  void r0;
  // the next round (if the chapter ended, Talk time comes first: answer it through the world so the next round starts)
  await page.waitForFunction(() => { const w = LP.debug.world, E = window.__evAll; const ib = E.map(e => e.type).lastIndexOf('boardOut');
    if (w.state === 'talk' && w.talk && !w.talkAnswered) w.talkAnswer(w.talk.answer);
    return E.slice(ib).some(e => e.type === 'round') && w.interactive; }, null, { timeout: 40000, polling: 250 });
  await page.waitForTimeout(300);
  const out = await page.evaluate(() => { window.__outStop = true; return window.__out; });
  const all = await evSince(page, n0);
  const ib = all.lastIndexOf('boardOut'), it = all.indexOf('trainOut', ib), ipl = all.indexOf('plant', ib), ir = all.indexOf('round', ib), iw = all.indexOf('wave', ir), ip = all.indexOf('parked', iw);
  check(it > ib, 'no trainOut after the page turn: ' + all.slice(ib).join(','));
  check(ipl > ib, 'no plant (firefly → new bank flower) after the page turn');
  check(ir > it && iw > ir && ip > iw, `next round: round ${ir} → wave ${iw} → parked ${ip} after trainOut ${it}`);
  // round end (DESIGN §E.3): the leftover pieces hop off into the water (poof splash), every leftover leaf furls + sinks
  // (leafSink {kind:'out'}), trainOut once when the last is gone; the next round raises NEW leaves
  const E = await page.evaluate(n => window.__evAll.slice(n), n0), eb = E.map(e => e.type).lastIndexOf('boardOut'), et = E.map(e => e.type).indexOf('trainOut', eb);
  const sinkOut = E.slice(eb, et).filter(e => e.type === 'leafSink' && e.kind === 'out').length, splash = E.slice(eb, et).filter(e => e.type === 'poof' && e.kind === 'splash').length;
  const outF = out.filter(q => q.modes.includes('out'));
  const turn = out.find(q => q.ph === 'turn'), left0 = turn ? turn.left : -1;
  check(left0 > 0, 'test setup: no leftover piece at the page turn (' + left0 + ')');
  check(outF.length > 0, 'the pond rows never went into their round-end mode (no out frames)');
  check(splash === left0, `leftover pieces ${left0} but ${splash} splash poofs before trainOut`);
  check(sinkOut >= left0 && sinkOut > 0, `leafSink {kind:out} ${sinkOut} for ${left0} leftovers`);
  check(left0 === 0 || outF.some(q => q.outHop), 'no leftover piece hopped off its leaf');
  check(outF.some(q => q.furl.some(l => l.u < 0.9 && l.s < 0.5)) && outF.some(q => q.furl.some(l => l.s > 0.5)), 'never saw a leaf furl (unfurl ↓) and then sink');
  check(E.slice(et).filter(e => e.type === 'trainOut').length === 1, 'trainOut not exactly once');
  const atOut = out.filter(q => q.modes.length && q.modes.every(m => m === 'done'));
  check(atOut.length && atOut.every(q => q.nl === 0), 'leaves still on the pond after trainOut: ' + JSON.stringify(atOut.find(q => q.nl)));
  const nx = await page.evaluate(() => ({ np: LP.debug.world.pieces.length, nl: LP.debug.world.leaves.length, fl: LP.debug.world.leaves.every(l => l.state === 'float' && l.unfurl === 1) }));
  check(nx.np === nx.nl && nx.fl, 'next round: leaves ' + JSON.stringify(nx));
  const bub = await page.evaluate(() => window.__bubbles.slice(-12));
  const g = await page.evaluate(geoAll, { vw: d.viewport.width, vh: d.viewport.height });
  check(g.out.length === 0, 'the next round\'s leaves / pieces: ' + g.out.slice(0, 3).join('; '));
  return 'bubbles: ' + bub.slice(-5).join(' | ');
};
T.surprises_tap = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 8 });
  await page.evaluate(() => { const w = LP.debug.world; w.surprise = 'chick'; w._chickNext = 0.2; });
  await page.waitForFunction(() => LP.debug.chickScreen(), null, { timeout: 15000 });
  await page.waitForTimeout(150);
  const c = await page.evaluate(() => LP.debug.chickScreen());
  check(c.x > 0 && c.x < d.viewport.width && c.y > 0 && c.y < d.viewport.height, 'chick off screen: ' + JSON.stringify(c));
  let n0 = await evLen(page);
  const c2 = await page.evaluate(() => LP.debug.chickScreen()) || c;   // read right before the touch: it scuttles
  await tap(cdp, page, c2, 80);
  await page.waitForTimeout(300);
  let evs = await evSince(page, n0);
  await shot(page, d, '7-chick');
  check(evs.includes('chickTap'), 'tapping the chick did nothing: ' + evs.join(',') + ' at ' + JSON.stringify(c2));
  check(!evs.some(t => t === 'wrong' || t === 'placed' || t === 'soft'), 'chick tap reached the board: ' + evs.join(','));
  await page.evaluate(() => { const w = LP.debug.world; w.surprise = 'bubbles'; w._bubbleNext = 0.2; });
  await page.waitForFunction(() => LP.debug.bubbleScreen(), null, { timeout: 15000 });
  await page.waitForTimeout(250);
  n0 = await evLen(page);
  const b = await page.evaluate(() => LP.debug.bubbleScreen());
  await tap(cdp, page, b, 60);
  await page.waitForTimeout(300);
  evs = await evSince(page, n0);
  await shot(page, d, '8-bubbles');
  check(evs.includes('bubblePop'), 'tapping a bubble did not pop it: ' + evs.join(',') + ' at ' + JSON.stringify(b));
  const fish = await page.evaluate(() => { const f = LP.debug.world.fish, v = LP.debug.view(); return f ? { a: f.a, s: LP.debug.toScreen(f.x, f.y) } : null; });
  check(fish && fish.a > 0, 'no koi peeking up while bubbles rise: ' + JSON.stringify(fish));
  check(fish.s.x > 0 && fish.s.x < d.viewport.width && fish.s.y > 0 && fish.s.y < d.viewport.height, 'koi off screen: ' + JSON.stringify(fish.s));
  check(await page.evaluate(() => LP.debug.world.misses) === 0, 'surprise taps counted as misses');
};

// ---- extra tests (run on the "extra" devices)
T.language_switch = async ({ page, url, d }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, url + '?mute=1&seed=5&age=4');
  await tapEl(page, '.title-top [data-lang="vi"]');
  await page.waitForTimeout(200);
  let s = await page.evaluate(() => ({ html: document.documentElement.lang, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, play: document.getElementById('btnPlay').getAttribute('aria-label'), saved: LP.debug.getState().settings.lang }));
  check(s.html === 'vi' && /Khỉ Tibu/.test(s.logo) && /Ghép Tranh Hồ Sen/.test(s.logo) && !/Gấu|Trúc/.test(s.logo) && s.saved === 'vi', 'VI not applied on title: ' + JSON.stringify(s));
  await tapEl(page, '#btnPlay');
  await page.evaluate(() => { const w = LP.debug.world; w.levels[0] = 'colors'; w.startLevel(0); LP.debug.setSpeed(4); });
  await page.waitForFunction(() => LP.debug.world.interactive, null, { timeout: 20000 });
  await page.evaluate(() => LP.debug.setSpeed(1));
  await page.waitForTimeout(400);
  await shot(page, d, '4-vi-round');
  const vb = await page.evaluate(() => ({ bubble: document.getElementById('bubbleText').textContent, last: window.__asks.slice(-1)[0], said: window.__said.slice(-3) }));
  check(VI_CHARS.test(vb.bubble) && /mảnh|bé/i.test(vb.bubble), 'bubble not Vietnamese: ' + vb.bubble);
  check(vb.last && vb.last.lang === 'vi', 'ask built in ' + (vb.last && vb.last.lang));
  check(vb.said.some(x => x.text === vb.bubble), 'the VI prompt was not sent to the voice: ' + JSON.stringify(vb.said));
  // back to English through pause → home
  await tapEl(page, '#btnPause');
  await page.waitForFunction(() => LP.debug.mode === 'paused');
  await tapEl(page, '#btnHome');
  await page.waitForFunction(() => LP.debug.mode === 'title');
  await tapEl(page, '.title-top [data-lang="en"]');
  await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ html: document.documentElement.lang, logo: document.getElementById('logo2').textContent, saved: LP.debug.getState().settings.lang }));
  check(s.html === 'en' && /Lotus Pond Puzzle/.test(s.logo) && s.saved === 'en', 'EN not restored: ' + JSON.stringify(s));
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => LP.debug.world.interactive, null, { timeout: 25000 });
  const eb = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  check(!VI_CHARS.test(eb), 'bubble not English after switching back: ' + eb);
};
/** visible DOM text + aria labels + document.title (EN title, VI title, a round, pause, settings) carry no old-theme words */
const domText = page => page.evaluate(() => {
  const vis = el => { const r = el.getBoundingClientRect(), cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
  const parts = [document.title, document.body.innerText];
  document.querySelectorAll('[aria-label],[alt],[title],[placeholder]').forEach(el => { if (vis(el)) parts.push(el.getAttribute('aria-label') || '', el.getAttribute('alt') || '', el.getAttribute('title') || '', el.getAttribute('placeholder') || ''); });
  return parts.join(' \n ');
});
T.old_words_dom = async ({ page, cdp, url }) => {
  const bad = [];
  for (const lang of ['en', 'vi']) {
    await gotoTitle(page, `${url}?mute=1&seed=5&age=4&lang=${lang}`);
    let t = await domText(page); let m = oldWords(t); if (m) bad.push(`${lang} title: "${m}"`);
    await tapEl(page, '#btnPlay');
    await page.waitForFunction(() => LP.debug.world.interactive, null, { timeout: 25000 });
    t = await domText(page); m = oldWords(t); if (m) bad.push(`${lang} round: "${m}"`);
    await tapEl(page, '#btnPause'); await page.waitForTimeout(200);
    t = await domText(page); m = oldWords(t); if (m) bad.push(`${lang} pause: "${m}"`);
    await tapEl(page, '#btnHome'); await page.waitForFunction(() => LP.debug.mode === 'title');
    const g = await page.locator('#btnParents').boundingBox();
    await tap(cdp, page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 2300); await page.waitForTimeout(300);
    t = await domText(page); m = oldWords(t); if (m) bad.push(`${lang} settings: "${m}"`);
    const said = await page.evaluate(() => window.__said.map(x => x.text).concat(window.__bubbles));
    for (const x of said) { const k = oldWords(x); if (k) { bad.push(`${lang} spoken/bubble "${k}" in "${x}"`); break; } }
  }
  check(bad.length === 0, 'old-theme words: ' + bad.join('; '));
};
T.old_words_meta = async ({ page, url }) => {
  // what iOS shows outside the canvas: the static <title> before boot, the home-screen name, the share description, the manifest
  const html = await (await page.request.get(url)).text();
  const man = await (await page.request.get(url + 'manifest.webmanifest')).text();
  const bad = [];
  const ttl = (/<title>([^<]*)<\/title>/.exec(html) || [])[1] || '';
  const apple = (/apple-mobile-web-app-title" content="([^"]*)"/.exec(html) || [])[1] || '';
  const desc = (/name="description" content="([^"]*)"/.exec(html) || [])[1] || '';
  for (const [k, v] of [['index.html <title>', ttl], ['apple-mobile-web-app-title', apple], ['meta description', desc], ['manifest', man]]) { const m = oldWords(v); if (m) bad.push(`${k}: "${m}"`); }
  check(bad.length === 0, 'old-theme words outside the game: ' + bad.join('; '));
};
T.parent_gate = async ({ page, cdp, url }) => {
  await gotoTitle(page, url + '?mute=1');
  const g = await page.locator('#btnParents').boundingBox();
  const c = { x: g.x + g.width / 2, y: g.y + g.height / 2 };
  await tap(cdp, page, c, 120);
  await page.waitForTimeout(600);
  check(!(await visible(page, 'scrSettings')), 'a short tap on the gear opened settings');
  await page.touchscreen.tap(c.x, c.y);
  await page.waitForTimeout(400);
  check(!(await visible(page, 'scrSettings')), 'page.touchscreen.tap on the gear opened settings');
  // the page's own clock: a loaded machine stretches waitForTimeout(1200) past 2 s, so measure the real hold and retry
  await page.evaluate(() => { const g = document.getElementById('btnParents'); window.__gh = [];
    g.addEventListener('pointerdown', () => __gh.push({ d: performance.now() })); g.addEventListener('pointerup', () => { const x = __gh[__gh.length - 1]; if (x) x.u = performance.now(); }); });
  let mid = null;
  for (let k = 0; k < 3; k++) {
    await tap(cdp, page, c, 1200);
    await page.waitForTimeout(300);
    const o = await visible(page, 'scrSettings'), h = await page.evaluate(() => __gh[__gh.length - 1]), dur = h && h.u ? h.u - h.d : null;
    mid = { opened: o, dur };
    if (o && dur != null && dur >= 1950) { await tapEl(page, '#btnSettingsDone'); await page.waitForTimeout(300); continue; }
    break;
  }
  check(!mid.opened, 'a short hold (' + Math.round(mid.dur) + ' ms real) opened settings');
  await tap(cdp, page, c, 2300);
  await page.waitForTimeout(300);
  check(await visible(page, 'scrSettings'), 'a 2.3 s hold did not open settings');
};
T.settings_persist = async ({ page, cdp, url }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, url + '?mute=1');
  const g = await page.locator('#btnParents').boundingBox();
  await tap(cdp, page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 2300);
  await page.waitForTimeout(300);
  check(await visible(page, 'scrSettings'), 'settings did not open');
  await tapEl(page, '#ageChips [data-age="6"]');
  await tapEl(page, '#scrSettings [data-lang="vi"]');
  await page.fill('#inpName', 'Mầm');
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '40'; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
  await tapEl(page, '#btnSettingsDone');
  await page.waitForTimeout(200);
  check(await visible(page, 'scrTitle'), 'Done did not return to the title');
  await gotoTitle(page, url + '?mute=1');
  let s = await page.evaluate(() => ({ st: LP.debug.getState().settings, age: document.getElementById('titleAge').textContent, html: document.documentElement.lang, vol: document.getElementById('optVolume').value }));
  check(s.st.age === 6 && s.st.lang === 'vi' && s.st.name === 'Mầm' && Math.abs(s.st.volume - 0.4) < 1e-6, 'settings not kept across reload: ' + JSON.stringify(s.st));
  check(/6/.test(s.age) && s.html === 'vi' && s.vol === '40', 'reloaded UI does not show the saved settings: ' + JSON.stringify(s));
  // URL flags are session-only: they apply but are never saved — even when a setting is changed while they are active
  await gotoTitle(page, url + '?mute=1&age=3&lang=en');
  s = await page.evaluate(() => ({ age: document.getElementById('titleAge').textContent, html: document.documentElement.lang, wage: LP.debug.world.age }));
  check(/3/.test(s.age) && s.html === 'en', 'URL flags not applied: ' + JSON.stringify(s));
  await tap(cdp, page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 2300);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '55'; v.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.fill('#inpName', 'Mam');
  await tapEl(page, '#btnSettingsDone');
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => LP.debug.world.state === 'round', null, { timeout: 15000 });
  const playAge = await page.evaluate(() => LP.debug.world.age);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('lp:settings')));
  check(playAge === 3, '?age=3 not played: ' + playAge);
  check(stored.age === 6 && stored.lang === 'vi', 'URL flags leaked into saved settings: ' + JSON.stringify(stored));
  check(Math.abs(stored.volume - 0.55) < 1e-6 && stored.name === 'Mam', 'settings changed under URL flags not saved: ' + JSON.stringify(stored));
  await gotoTitle(page, url + '?mute=1');
  s = await page.evaluate(() => ({ st: LP.debug.getState().settings, html: document.documentElement.lang, age: document.getElementById('titleAge').textContent }));
  check(s.st.age === 6 && s.html === 'vi' && /6/.test(s.age), 'flags stuck after reload without them: ' + JSON.stringify(s));
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
};
T.count_topic = async ({ page, cdp, url }) => {
  await setupRound(page, url, { topic: 'count', age: 4 });
  // the warm-up round may ask for 1 button: let the bot play on (fast) until an ask wants ≥ 3 buttons, so the run is a real count
  for (let k = 0; k < 6; k++) {
    const n = await page.evaluate(() => { const a = LP.debug.answer(); return a ? LP.debug.world.pieceById(a.piece).thing.n : 0; });
    if (n >= 3) break;
    await page.evaluate(() => { LP.debug.setBot(true, 1); LP.debug.setSpeed(6); });
    await page.waitForFunction(() => { const a = LP.debug.answer(), w = LP.debug.world; return !a || w.state !== 'round' || w.pieces.some(p => p.state === 'snap' || p.state === 'placed'); }, null, { timeout: 30000 });
    await page.waitForFunction(() => { const a = LP.debug.answer(), w = LP.debug.world; return w.state === 'round' && w.interactive && a && LP.debug.world.pieceById(a.piece).thing.n >= 3 && w.pieces.every(p => p.state !== 'snap' && p.state !== 'home'); }, null, { timeout: 40000, polling: 'raf' }).catch(() => {});
    await page.evaluate(() => { LP.debug.setBot(false); LP.debug.setSpeed(1); });
    await page.waitForTimeout(400);
  }
  const i = await answerInfo(page);
  const info = await page.evaluate(id => { const p = LP.debug.world.pieceById(id); return { kind: p.thing.kind, n: p.thing.n, topic: LP.debug.world.topic }; }, i.a.piece);
  check(info.topic === 'count' && info.kind === 'eggs', 'not a mangoes (kind eggs) count round: ' + JSON.stringify(info));
  const n0 = await evLen(page);
  await drag(cdp, page, i.from, i.to);
  await page.waitForTimeout(600 + 700 * info.n);
  // a loaded runner: poll (world time) until the n-th button lit and the run was spoken
  await page.waitForFunction(([n, id, k]) => window.__evAll.slice(n).filter(e => e.type === 'count' && e.id === id).length >= k, [n0, i.a.piece, info.n], { timeout: 15000 }).catch(() => {});
  await page.waitForTimeout(800);
  const evs = await evSince(page, n0);
  const counts = await page.evaluate(([n, id]) => window.__evAll.slice(n).filter(e => e.type === 'count' && e.id === id).length, [n0, i.a.piece]);
  check(evs.includes('placed'), 'count piece not placed: ' + evs.join(','));
  check(counts >= info.n, `count events ${counts} for ${info.n} mangoes`);
  const run = await page.evaluate(() => window.__said.slice(-6).map(s => s.text));
  const NUM = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
  const ci = await page.evaluate(([n, id]) => window.__evAll.slice(n).filter(e => e.type === 'count' && e.id === id).map(e => e.i), [n0, i.a.piece]);
  check(ci.length === info.n && ci.every((v, k) => v === k + 1), 'count events not 1..n in order: ' + ci.join(','));
  const want = new RegExp('^' + NUM.slice(0, info.n).join('[,!.]?\\s+') + '[,!.]?\\s+mango(es)?!?$', 'i');
  const log = await page.evaluate(() => LP.debug.voiceLog.slice(-12).map(x => x.text));
  check(run.some(t => want.test(t.trim())), 'no count run "' + NUM.slice(0, info.n).join(', ') + ' mangoes" in the voice: ' + JSON.stringify(run));
  check(log.some(t => want.test(t.trim())), 'count run missing from LP.debug.voiceLog: ' + JSON.stringify(log));
  return 'count run: ' + run.find(t => want.test(t.trim()));
};
T.talk_time_tap = async ({ page, url, d }) => {
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 9 });
  await page.evaluate(() => { LP.debug.setBot(true, 1); LP.debug.setSpeed(8); });
  await page.waitForFunction(() => LP.debug.world.state === 'talk', null, { timeout: 120000, polling: 'raf' });
  await page.evaluate(() => { LP.debug.setBot(false); LP.debug.setSpeed(1); });
  await page.waitForTimeout(700);
  const t = await page.evaluate(() => ({ answered: LP.debug.world.talkAnswered, answer: LP.debug.world.talk.answer, n: document.querySelectorAll('#talkChoices button').length, mode: LP.debug.mode }));
  check(!t.answered, 'bot answered Talk before the test could');
  check(t.mode === 'talk' && await visible(page, 'scrTalk'), 'Talk screen not shown: ' + t.mode);
  check(t.n >= 2 && t.n <= 3, 'Talk choices: ' + t.n);
  await shot(page, d, '5-talk');
  const right0 = await page.evaluate(() => LP.debug.stats.talkRight);
  await tapEl(page, `#talkChoices button[data-id="${t.answer}"]`);
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ right: LP.debug.stats.talkRight, cls: document.querySelector('#talkChoices .right') ? 1 : 0 }));
  check(r.right === right0 + 1 && r.cls, 'tap on the right Talk answer not counted: ' + JSON.stringify(r));
  await page.waitForFunction(() => LP.debug.world.state !== 'talk', null, { timeout: 20000 });
  await page.waitForFunction(() => LP.debug.mode === 'play' && LP.debug.world.state === 'round', null, { timeout: 20000 });
  check(!(await visible(page, 'scrTalk')), 'Talk screen still shown after the answer');
};
T.tibu_and_bubble_repeat = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  await page.waitForTimeout(3400);   // a Tibu tap repeats only after the prompt had its 3 s
  const prompt = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  const L0 = await page.evaluate(() => window.__said.length);
  const n0 = await evLen(page);
  const pb = await page.evaluate(() => LP.debug.tibuScreen());
  await tap(cdp, page, { x: pb.x, y: pb.y }, 90);
  await page.waitForTimeout(300);
  const evs = await evSince(page, n0);
  const said = await page.evaluate(n => window.__said.slice(n).map(s => s.text), L0);
  check(evs.includes('pokeTibu'), 'no pokeTibu on a Tibu tap: ' + evs.join(','));
  check(said.includes(prompt), 'Tibu tap did not repeat the prompt: ' + JSON.stringify({ prompt, said }));
  check(await page.evaluate(() => !LP.debug.world.held && LP.debug.world.misses === 0), 'Tibu tap had side effects');
  // tapping the speech bubble also repeats it (and never reaches the canvas)
  const L1 = await page.evaluate(() => window.__said.length), n1 = await evLen(page);
  await tapEl(page, '#bubble');
  await page.waitForTimeout(300);
  const said2 = await page.evaluate(n => window.__said.slice(n).map(s => s.text), L1);
  const ev2 = await evSince(page, n1);
  check(said2.includes(prompt), 'bubble tap did not repeat the prompt: ' + JSON.stringify(said2));
  check(!ev2.includes('soft'), 'bubble tap reached the canvas: ' + ev2.join(','));
};
T.pause_resume = async ({ page, url }) => {
  await setupRound(page, url);
  await tapEl(page, '#btnPause');
  await page.waitForTimeout(200);
  check(await page.evaluate(() => LP.debug.mode) === 'paused' && await visible(page, 'scrPause'), 'pause did not open');
  const t0 = await page.evaluate(() => LP.debug.world.time);
  await page.waitForTimeout(700);
  const t1 = await page.evaluate(() => LP.debug.world.time);
  check(t1 === t0, 'world kept running while paused');
  const L0 = await page.evaluate(() => window.__said.length);
  await tapEl(page, '#btnResume');
  await page.waitForTimeout(700);
  // the repeat is a setTimeout(300) after resume: poll for it (a loaded machine delays timers)
  await page.waitForFunction(n => window.__said.slice(n).some(x => x.text === document.getElementById('bubbleText').textContent), L0, { timeout: 4000 }).catch(() => {});
  const s = await page.evaluate(n => ({ mode: LP.debug.mode, t: LP.debug.world.time, said: window.__said.slice(n).map(x => x.text), bubble: document.getElementById('bubbleText').textContent }), L0);
  check(s.mode === 'play' && s.t > t1, 'resume did not continue: ' + JSON.stringify(s));
  check(!(await visible(page, 'scrPause')), 'pause screen still shown');
  check(s.said.includes(s.bubble), 'prompt not repeated after resume: ' + JSON.stringify(s.said));
};
T.visibility_pause = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  // hide the page while a piece is held
  await touchStart(cdp, [tp(i.from.x, i.from.y)]);
  await page.waitForTimeout(80);
  await touchMove(cdp, [tp(i.from.x + 30, i.from.y - 60)]);
  await page.waitForTimeout(60);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(200);
  let s = await page.evaluate(() => ({ mode: LP.debug.mode, held: LP.debug.world.held, ac: LP.debug.audio().ctx && LP.debug.audio().ctx.state }));
  check(s.mode === 'paused', 'hidden page did not pause: ' + s.mode);
  check(!s.held, 'held piece not released when hidden');
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  await touchMove(cdp, [tp(i.to.x, i.to.y)]);
  await touchEnd(cdp);
  await page.waitForTimeout(300);
  s = await page.evaluate(() => ({ mode: LP.debug.mode, placed: LP.debug.events.filter(e => e.type === 'placed').length }));
  check(s.mode === 'paused' && s.placed === 0, 'after becoming visible: ' + JSON.stringify(s));
  check(await visible(page, 'scrPause'), 'pause screen not shown after returning');
  await tapEl(page, '#btnResume');
  await page.waitForTimeout(400);
  check(await page.evaluate(() => LP.debug.mode) === 'play', 'resume after visibility pause failed');
  await waitInteractive(page);
  const j = await answerInfo(page);
  await drag(cdp, page, j.from, j.to);
  await page.waitForTimeout(500);
  check(await evCount(page, 'placed') === 1, 'drag after visibility pause did not place');
};
T.audio_chain_volume = async ({ page, url }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, url + '?seed=3&novoice=1');
  await tapEl(page, '#btnPlay');   // the unlock gesture
  await page.waitForTimeout(400);
  let a = await page.evaluate(() => { const A = LP.debug.audio(); return A.ctx ? { master: A.master.gain.value, user: A.user.gain.value, thr: A.comp && A.comp.threshold.value, ratio: A.comp && A.comp.ratio.value, sfx: A.sfx.gain.value, vol: A.volume, chain: !!(A.master && A.comp && A.user && A.sfx && A.music && A.amb) } : null; });
  check(a && a.chain, 'audio chain missing: ' + JSON.stringify(a));
  check(a.thr <= -12 && a.ratio >= 2, 'compressor not set: ' + JSON.stringify(a));
  check(Math.abs(a.user - 1.6) < 0.05 && Math.abs(a.master - 1) < 0.05, 'loud makeup gain not applied: ' + JSON.stringify(a));
  await page.waitForFunction(() => LP.debug.world.state === 'round', null, { timeout: 15000 });
  await tapEl(page, '#btnPause');
  await page.waitForTimeout(200);
  for (let k = 0; k < 3; k++) { await tapEl(page, '#btnVolDown'); await page.waitForTimeout(120); }
  await page.waitForTimeout(400);
  a = await page.evaluate(() => ({ user: LP.debug.audio().user.gain.value, vol: LP.debug.getState().settings.volume, label: document.getElementById('volLevel').textContent, stored: JSON.parse(localStorage.getItem('lp:settings') || '{}').volume }));
  check(Math.abs(a.vol - 0.7) < 1e-6 && Math.abs(a.stored - 0.7) < 1e-6 && a.label === '70%', 'pause − did not set / save 70 %: ' + JSON.stringify(a));
  check(Math.abs(a.user - 0.7 * 1.6) < 0.08, 'user gain does not follow the volume: ' + JSON.stringify(a));
  await gotoTitle(page, url + '?seed=3&novoice=1');
  await tapEl(page, '#btnPlay');
  await page.waitForTimeout(500);
  a = await page.evaluate(() => ({ user: LP.debug.audio().user.gain.value, vol: LP.debug.getState().settings.volume, slider: document.getElementById('optVolume').value }));
  check(Math.abs(a.vol - 0.7) < 1e-6 && Math.abs(a.user - 1.12) < 0.08 && a.slider === '70', 'volume not restored after reload: ' + JSON.stringify(a));
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
};

T.release_over_hud = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  const i = await answerInfo(page);
  const pb = await page.locator('#btnPause').boundingBox();
  const n0 = await evLen(page);
  await drag(cdp, page, i.from, { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 }, { bow: 0 });
  await page.waitForTimeout(500);
  const evs = await evSince(page, n0);
  check(evs.includes('home') && !evs.includes('wrong'), 'release over the HUD: ' + evs.join(','));
  check(await page.evaluate(() => LP.debug.mode) === 'play', 'releasing a piece over the pause button paused the game');
};
T.soft_taps_hint_assist = async ({ page, cdp, url }) => {
  await setupRound(page, url, { age: 3 });
  const B = await page.evaluate(() => LP.debug.boardScreen());
  const n0 = await evLen(page);
  for (let k = 0; k < 7; k++) { await tap(cdp, page, { x: B.x + B.w * 0.12, y: B.y + B.h * 0.12 }, 60); await page.waitForTimeout(300); }
  await page.waitForTimeout(800);
  const evs = await evSince(page, n0);
  check(evs.includes('hint'), 'no hint after soft taps: ' + evs.join(','));
  check(evs.includes('assist') && evs.includes('placed'), 'no assist (the asked piece flies in) after many soft taps: ' + evs.join(','));
  check(await page.evaluate(() => LP.debug.world.misses) === 0, 'soft taps counted as misses');
};
T.url_age_shown = async ({ page, url }) => {
  const bad = [];
  for (const [q, want] of [['2', 3], ['4.5', 5], ['9', 7]]) {
    await gotoTitle(page, `${url}?mute=1&age=${q}`);
    const s = await page.evaluate(() => ({ title: document.getElementById('titleAge').textContent, chip: (document.querySelector('#ageChips .chip.on') || {}).textContent || null }));
    await page.evaluate(() => { LP.debug.startGame(); });
    const played = await page.evaluate(() => LP.debug.world.age);
    const shown = (s.title.match(/[\d.]+\+?/) || [''])[0];
    if (played !== want || shown.replace('+', '') !== String(want)) bad.push(`?age=${q}: plays ${played}, title shows "${s.title.trim()}", chip ${s.chip}`);
  }
  check(bad.length === 0, 'the title age differs from the age played: ' + bad.join('; '));
};

T.hint_after_two_misses = async ({ page, cdp, url }) => {
  // MECHANICS: 2 wrong drops (no progress) → the asked piece + its hole glow and the hint hand shows the way (`hint {id = asked}`)
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 11 });
  await page.waitForTimeout(400);
  const n0 = await evLen(page);
  const ids = [];
  for (let k = 0; k < 2; k++) {
    await waitInteractive(page);
    const i = await answerInfo(page);
    check(i.other, 'no other piece on the rug');
    ids.push(i.a.piece);
    await drag(cdp, page, i.other.from, i.to);
    await page.waitForTimeout(300);
    const ev = await evSince(page, n0);
    if (k === 0) check(!ev.includes('hint'), 'a hint after only ONE miss: ' + ev.join(','));
  }
  await page.waitForTimeout(400);
  const evs = await page.evaluate(n => window.__evAll.slice(n), n0);
  const ty = evs.map(e => e.type);
  check(ty.filter(t => t === 'wrong').length === 2, 'expected 2 wrong events: ' + ty.join(','));
  const h = evs.find(e => e.type === 'hint');
  check(h, 'no hint after 2 misses: ' + ty.join(','));
  check(h.id === ids[1], `hint on ${h.id}, the asked piece is ${ids[1]}`);
  const s = await page.evaluate(() => { const w = LP.debug.world, a = LP.debug.answer(), p = w.pieceById(a.piece); return { glow: p._glowT > 0, hand: !!w.hintHand, misses: w.misses }; });
  check(s.glow && s.hand, 'hint not visible (glow / hand): ' + JSON.stringify(s));
  check(s.misses === 2, 'misses: ' + s.misses);
  // the hint is spoken (a hint line names the asked piece) — the line after the hint event
  const said = await page.evaluate(() => window.__said.slice(-4).map(x => x.text));
  return 'said after hint: ' + JSON.stringify(said.slice(-2));
};
/** visible text in VI must be Vietnamese: no English UI word left on the title, settings, pause, Talk and round screens */
const EN_UI = /\b(play|again|home|resume|pause|settings|parents?|hold|age|years?|old|language|name|child|sound|effects|music|voice|volume|microphone|answer|talking|done|stars?|the|and|you|your|piece|find|great|good|yes|no|tap|drag|quieter|louder|loading|welcome|hello|let'?s|which|where|what|how|many|morning|night|toys?|puzzle|box|lotus|pond|leaf|leaves|spring|summer|autumn|winter|mangoe?s?|monkey|frog)\b/i;
const visTexts = page => page.evaluate(() => {
  const out = [];
  const vis = el => { for (let e = el; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); if (cs.display === 'none' || cs.visibility === 'hidden' || e.classList.contains('hidden')) return false; } const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const tw = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = tw.nextNode(); n; n = tw.nextNode()) { const t = n.textContent.trim(); if (t && n.parentElement && vis(n.parentElement)) out.push({ t, id: (n.parentElement.closest('[id]') || {}).id || '' }); }
  document.querySelectorAll('[aria-label]').forEach(el => { if (vis(el)) out.push({ t: el.getAttribute('aria-label'), id: el.id || (el.closest('[id]') || {}).id || '', aria: 1 }); });
  return out;
});
T.vi_no_english = async ({ page, cdp, url, d }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, `${url}?mute=1&seed=5&age=4&lang=vi`);
  const bad = [], ariaBad = [];
  const scan = async where => {
    for (const x of await visTexts(page)) {
      const t = x.t.replace(/Tibu|English|Tiếng Việt/g, '');
      const m = EN_UI.exec(t);
      if (m && !VI_CHARS.test(t)) (x.aria ? ariaBad : bad).push(`${where} #${x.id}: "${x.t}"`);
      else if (m && x.aria) ariaBad.push(`${where} #${x.id}: "${x.t}"`);
    }
  };
  await scan('title');
  const g = await page.locator('#btnParents').boundingBox();
  await tap(cdp, page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 2300); await page.waitForTimeout(300);
  check(await visible(page, 'scrSettings'), 'settings did not open');
  await scan('settings');
  await tapEl(page, '#btnSettingsDone'); await page.waitForTimeout(200);
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => LP.debug.world.interactive, null, { timeout: 25000 });
  await page.waitForTimeout(300);
  await scan('round');
  await tapEl(page, '#btnPause'); await page.waitForTimeout(200);
  await scan('pause');
  await tapEl(page, '#btnResume'); await page.waitForTimeout(200);
  // Talk time (bot finishes the chapter fast, the test then scans the Talk screen)
  await page.evaluate(() => { LP.debug.setBot(true, 1); LP.debug.setSpeed(8); });
  await page.waitForFunction(() => LP.debug.world.state === 'talk', null, { timeout: 120000, polling: 'raf' });
  await page.evaluate(() => { LP.debug.setBot(false); LP.debug.setSpeed(1); });
  await page.waitForTimeout(600);
  await scan('talk');
  check(bad.length === 0, 'English text left in Vietnamese mode: ' + bad.slice(0, 8).join('; '));
  return ariaBad.length ? 'NOTE untranslated aria-labels (screen readers only): ' + [...new Set(ariaBad)].slice(0, 8).join('; ') : 'no English left';
};

const CORE = ['boot_title', 'drag_correct', 'drag_wrong', 'near_miss_then_magnet', 'drop_outside_home', 'quick_tap', 'drop_high', 'second_finger_ignored', 'rotate_mid_drag',
  'leaf_enter_and_stand', 'press_while_popping', 'rotate_mid_enter', 'rotate_mid_enter_age7', 'long_press_not_tap', 'surprises_tap'];
const EXTRA = ['old_words_dom', 'old_words_meta', 'language_switch', 'parent_gate', 'settings_persist', 'count_topic', 'talk_time_tap', 'tibu_and_bubble_repeat', 'pause_resume', 'visibility_pause', 'audio_chain_volume',
  'release_over_hud', 'soft_taps_hint_assist', 'hint_after_two_misses', 'vi_no_english', 'url_age_shown', 'round_done_board_out'];

async function runDevice(browser, url, d) {
  const errors = [];
  const { ctx, page, cdp } = await newPage(browser, d, errors);
  const list = CORE.concat(d.extra ? EXTRA : []).filter(n => !process.env.TESTS || process.env.TESTS.split(',').includes(n));
  for (const name of list) {
    const e0 = errors.length;
    try {
      const note = await T[name]({ page, cdp, url, d, errors });
      const errs = errors.slice(e0);
      record(d.name, name, errs.length === 0, errs.length ? 'console/page errors: ' + errs.slice(0, 3).join(' | ') : '');
      if (note && errs.length === 0) console.log('      ' + note);
    } catch (e) {
      await shot(page, d, 'fail-' + name);
      let st = ''; try { st = JSON.stringify(await page.evaluate(() => { const s = LP.debug.getState(); return { mode: s.mode, state: s.state, phase: s.phase, topic: s.topic, held: s.held, pieces: s.pieces }; })); } catch (x) { /* ignore */ }
      record(d.name, name, false, (e instanceof Fail ? '' : 'exception: ') + (e && e.message ? e.message.split('\n')[0] : e) + (st ? '  state ' + st : ''));
      try { await page.setViewportSize(d.viewport); await cdp.send('Input.dispatchTouchEvent', { type: 'touchCancel', touchPoints: [] }); } catch (x) { /* ignore */ }
    }
  }
  await ctx.close();
}

async function runBot(browser, url, r) {
  const d = DEVICES[r.dev], errors = [];
  const name = `bot age ${r.age} ${r.lang}`;
  const { ctx, page } = await newPage(browser, d, errors);
  try {
    const t0 = Date.now();
    await page.goto(`${url}?bot=1&speed=8&autostart=1&mute=1&age=${r.age}&lang=${r.lang}&seed=${20 + r.age}`);
    await page.waitForFunction(() => window.LP && LP.debug && LP.debug.events, null, { timeout: 20000, polling: 'raf' });
    await hookEvents(page);
    // wait for the done screen; fail only when the session stops making progress for 90 s (a loaded runner is slow, not stuck)
    let last = null, lastT = Date.now();
    for (;;) {
      const p = await page.evaluate(() => ({ mode: LP.debug.mode, k: LP.debug.world.level + ':' + LP.debug.world.round + ':' + LP.debug.world.step + ':' + LP.debug.world.state + ':' + LP.debug.world.phase + ':' + (LP.debug.stats.pickups || 0) }));
      if (p.mode === 'done') break;
      if (p.k !== last) { last = p.k; lastT = Date.now(); }
      check(Date.now() - lastT < 90000, 'session stuck for 90 s at ' + p.k);
      check(Date.now() - t0 < 1500000, 'session took > 25 min');
      await page.waitForTimeout(1000);
    }
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `bot-age${r.age}-${r.lang}-done.png`) });
    const ch = await page.evaluate(() => ({ evs: LP.debug.events.map(e => e.type), bloom: LP.debug.world.bloom && { y: LP.debug.world.bloom.y, open: LP.debug.world.bloom.open } }));
    check(ch.evs.includes('bloom') && ch.evs.includes('bloomOpen'), 'no bloom / bloomOpen at session end: ' + ch.evs.slice(-12).join(','));
    check(ch.bloom && ch.bloom.y > 0.99 && ch.bloom.open > 0.5, 'bloom not risen / opened: ' + JSON.stringify(ch.bloom));
    const res = await page.evaluate(() => ({ stats: LP.debug.stats, levels: LP.debug.world.levels, age: LP.debug.world.age, asks: window.__asks, said: window.__said, log: LP.debug.voiceLog.slice(), doneVisible: !document.getElementById('scrDone').classList.contains('hidden'), doneTitle: document.getElementById('doneTitle').textContent }));
    const s = res.stats;
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    check(res.age === r.age, 'played age ' + res.age);
    check(res.doneVisible, 'done screen not visible');
    check(s.rounds >= 12 && s.correct >= 24 && s.talks >= 4, 'session too short: ' + JSON.stringify(s));
    const saidSet = new Set(res.said.map(x => x.lang + '|' + x.text));
    const missing = res.asks.filter(a => !saidSet.has(a.lang + '|' + a.text));
    check(res.asks.length >= 24, 'too few prompts built: ' + res.asks.length);
    check(res.asks.every(a => a.lang === r.lang), 'prompts in the wrong language: ' + JSON.stringify(res.asks.filter(a => a.lang !== r.lang).slice(0, 2)));
    check(missing.length === 0, `${missing.length}/${res.asks.length} prompts never reached the voice: ` + JSON.stringify(missing.slice(0, 2)));
    check(res.log.length > 0 && res.log.every(x => x.lang === r.lang), 'voice log language: ' + JSON.stringify(res.log.filter(x => x.lang !== r.lang).slice(0, 2)));
    const logSet = new Set(res.log.map(x => x.text));
    const tail = res.asks.slice(-10).filter(a => !logSet.has(a.text));
    check(tail.length === 0, 'LP.debug.voiceLog misses recent prompts: ' + JSON.stringify(tail.slice(0, 2)));
    if (r.lang === 'vi') {
      const viShare = res.log.filter(x => VI_CHARS.test(x.text)).length / res.log.length;
      check(viShare > 0.8, 'VI voice log has English-looking lines: ' + (viShare * 100).toFixed(0) + '% VI ' + JSON.stringify(res.log.filter(x => !VI_CHARS.test(x.text)).slice(0, 5).map(x => x.text)));
    } else {
      const bad = res.log.filter(x => VI_CHARS.test(x.text.replace(/Mầm/g, '')));
      check(bad.length === 0, 'EN voice log has Vietnamese lines: ' + JSON.stringify(bad.slice(0, 3)));
    }
    // the lotus pond events happened, and nothing shown or spoken uses an old-theme word
    const ev = await page.evaluate(() => { const c = {}; for (const e of window.__evAll) c[e.type] = (c[e.type] || 0) + 1; return c; });
    for (const t of ['wave', 'leafRise', 'leafSink', 'parked', 'pieceLand', 'hayPuff', 'trainOut', 'plant', 'boardOut']) check(ev[t] > 0, 'no ' + t + ' event in a whole session');
    check(ev.trainOut >= s.rounds - 1, `trainOut ${ev.trainOut} for ${s.rounds} rounds`);
    check(ev.wave >= ev.round, `wave ${ev.wave} < round ${ev.round} (one per chest per round)`);
    check(ev.piecePop === ev.pieceLand, `piecePop ${ev.piecePop} ≠ pieceLand ${ev.pieceLand}`);
    check(ev.leafRise === ev.piecePop, `leafRise ${ev.leafRise} ≠ piecePop ${ev.piecePop} (one leaf per piece per round)`);
    if (s.wrong + s.nearMiss + s.home > 0) check(ev.peg > 0, 'wrong / near / home drops but no peg (back on its leaf) event');
    check(!ev.drip && !ev.splash, 'removed events still emitted: drip ' + ev.drip + ' splash ' + ev.splash);
    const texts = res.log.map(x => x.text).concat(res.said.map(x => x.text), await page.evaluate(() => window.__bubbles), [await page.evaluate(() => document.title + ' ' + document.body.innerText)]);
    const oldHit = texts.map(t => [oldWords(t), t]).filter(x => x[0]);
    check(oldHit.length === 0, 'old-theme words spoken / shown: ' + JSON.stringify(oldHit.slice(0, 3)));
    // the done screen's buttons: odd ages "Play again" (a new session starts), even ages "Home" (back to the title)
    const again = r.age % 2 === 1;
    await tapEl(page, again ? '#btnAgain' : '#btnDoneHome');
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => ({ mode: LP.debug.mode, sessions: LP.debug.stats.sessions, st: LP.debug.world.state, title: !document.getElementById('scrTitle').classList.contains('hidden'), stars: document.getElementById('titleStars').textContent }));
    if (again) check(after.mode === 'play' && after.sessions === 2 && after.st !== 'sessionDone', 'Play again did not start a new session: ' + JSON.stringify(after));
    else check(after.mode === 'title' && after.title && +after.stars > 0, 'Home from the done screen: ' + JSON.stringify(after));
    check(errors.length === 0, 'errors: ' + errors.slice(0, 3).join(' | '));
    record(d.name, name, true, '');
    console.log(`      ${name}: ${secs}s, topics ${res.levels.join('/')}, rounds ${s.rounds}, placed ${s.correct}, wrong ${s.wrong}, near ${s.nearMiss}, hints ${s.hints}, assists ${s.assists}, talks ${s.talks}, prompts ${res.asks.length}, voice lines ${res.said.length}`);
  } catch (e) {
    let st = ''; try { st = JSON.stringify(await page.evaluate(() => LP.debug.getState())); } catch (x) { /* ignore */ }
    record(d.name, name, false, (e && e.message ? e.message.split('\n')[0] : e) + (st ? '  state ' + st.slice(0, 400) : ''));
  }
  await ctx.close();
}

(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const t0 = Date.now();
  try {
    const devs = process.env.BOT_ONLY ? [] : DEVICES.filter(d => !process.env.ONLY || d.name === process.env.ONLY);
    const bots = process.env.SKIP_BOT || process.env.ONLY ? [] : BOT_RUNS.filter(r => !process.env.BOT_RUNS || process.env.BOT_RUNS.split(',').includes(r.age + r.lang));
    // per-device suites first (timing-sensitive real touches), then the bot sessions BOT_PAR at a time (default 3)
    for (const d of devs) await runDevice(browser, srv.url, d);
    const P = +process.env.BOT_PAR || 3;
    for (let k = 0; k < bots.length; k += P) await Promise.all(bots.slice(k, k + P).map(r => runBot(browser, srv.url, r)));
  } catch (e) { record('-', 'runner', false, String(e && e.stack)); }
  await browser.close(); srv.close();
  const fails = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ date: new Date().toISOString(), secs: Math.round((Date.now() - t0) / 1000), results }, null, 1));
  console.log(`\n${results.length - fails.length}/${results.length} passed in ${Math.round((Date.now() - t0) / 1000)} s`);
  if (fails.length) { console.log('FAILED:'); fails.forEach(f => console.log(`  ${f.device} ${f.test}: ${f.detail}`)); }
  process.exit(fails.length ? 1 : 0);
})();
