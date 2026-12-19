// Functional QA (Nunu's Camp Peekaboo; forked from the bakery — internal names: drum = peeker, cushion/pot = hole, lantern = bunting flag, cymbal = camp triangle, lamb = chipmunk, bird = bluebird, fireflies = summer fireflies) — Playwright, isMobile + hasTouch contexts on iPhone / iPad, portrait + landscape.
// Every tap / swipe is a REAL CDP touch sequence (Input.dispatchTouchEvent → pointer events → CP.Input → World): the bot
// bypasses the input layer, so this suite is the proof that fingers work.
// Peekaboo semantics (docs/MECHANICS.md §2/§5): answer() → {drum} (the asked friend is up: tap now) | {wait: true, drum}
// (it is hidden / peeking / ducking: wait, ≤ targetDownMax) | {song: true} (the party waits). A tap on a hidden pot = 'peekTap'
// (neutral: it pops up, never a miss, never no-progress). The rhythm (ducking) is off in a chapter's warm-up round 0 and at age 3.
//   node tests/e2e/functional.js                          (all: 4 devices + 10 bot sessions)
//   ONLY=iphone-portrait node tests/e2e/functional.js     (one device, no bot sessions)
//   TESTS=tap_right,peek_tap_hidden node tests/e2e/functional.js   (a subset of the per-device tests)
//   SKIP_BOT=1 node tests/e2e/functional.js               (skip the full bot sessions)
//   BOT_ONLY=1 node tests/e2e/functional.js               (only the 10 bot sessions, ages 3–7 × EN/VI)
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
const BOT_RUNS = [];
[3, 4, 5, 6, 7].forEach((age, i) => ['en', 'vi'].forEach((lang, j) => BOT_RUNS.push({ age, lang, dev: (i + j) % 4 })));
const BOT_SPEED = +process.env.BOT_SPEED || 8, BOT_PAR = +process.env.BOT_PAR || 4;
const VI_CHARS = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;
// leftovers of the ice-band fork that must never be spoken / shown (VOICE.md: no word of the ice-band game left)
// + leftovers of the bakery (cookies, pots, cupcakes, the bell, the puppy, hedgehog, sparrow); winter snow (tuyết) is allowed now
const BANNED = /\b(penguins?|seals?|puffins?|ice|drums?|floes?|lanterns?|walrus|arctic|cymbal|boom|cookies?|bakery|cupcakes?|frosting|hedgehogs?|sparrows?|pupp(y|ies)|oven)\b|(^|[^\p{L}])(cánh cụt|hải cẩu|trống|băng|bùm|xoảng|bánh quy|tiệm bánh|nhím|chim sẻ|cún)(?=$|[^\p{L}])/iu;
const MOODS = ['spring', 'summer', 'autumn', 'winter'];
const REQ_ASSETS = ['chipmunk', 'chipmunk_cheeks', 'bluebird', 'bluebird_sing', 'sun', 'cloud_a', 'cloud_b', 'petal', 'leaf', 'flake', 'butterfly', 'firefly', 'mote', 'dust', 'sparkle', 'pstar', 'confetti_a', 'confetti_b', 'dot', 'note']
  .concat(...['far', 'mid', 'ground'].map(l => MOODS.map(m => l + '_' + m)));
// a raw i18n key, an unfilled {param}, or a JS hole in a spoken line
const RAW = /\{|\}|undefined|NaN|\bnull\b|\[object|\b(ui|p|talk|topic|weather|right|wrong|surprise|lamb|bird|firefly|nunu|count|name|idle|session|peekTap|leap)\.[a-z0-9]/i;

const results = [];
function record(device, test, ok, detail) {
  results.push({ device, test, ok, detail: detail || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${device.padEnd(16)} ${test}${ok ? '' : '  — ' + detail}`);
}
class Fail extends Error {}
const check = (cond, msg) => { if (!cond) throw new Fail(msg); };

// test-only instrumentation: every prompt the game builds and every line it sends to the voice (uncapped), and a
// page-side helper for finding safe touch points + per-update samplers (hidden cap, target up at every ask, leap motion)
const INIT = () => {
  window.__asks = []; window.__said = []; window.__ev = []; window.__upd = [];
  const CP = window.CP = window.CP || {};
  let i18n, voice;
  Object.defineProperty(CP, 'I18N', { configurable: true, get: () => i18n, set: v => {
    i18n = v;
    if (v && v.ask && !v.ask.__wrapped) { const o = v.ask; v.ask = function (lang, key) { const r = o.apply(this, arguments); window.__asks.push({ lang, key, text: r }); return r; }; v.ask.__wrapped = true; }
  } });
  Object.defineProperty(CP, 'Voice', { configurable: true, get: () => voice, set: v => {
    voice = v;
    if (v && v.say && !v.say.__wrapped) { const o = v.say; v.say = function (text, opts) { window.__said.push({ text: String(text), lang: (opts && opts.lang) || v._lang, t: performance.now() }); return o.apply(this, arguments); }; v.say.__wrapped = true; }
  } });
  window.__qa = {
    // full world events (CP.debug.events keeps only type + id): wrap world._emit once per world; and world.update for samplers
    hook() {
      const w = CP.debug.world;
      if (!w || w.__qa) return;
      const o = w._emit, ou = w.update; w.__qa = true;
      w._emit = function (e) {
        const c = {}; for (const k in e) { const v = e[k]; c[k] = (v && typeof v === 'object') ? JSON.parse(JSON.stringify(v)) : v; }
        c._t = w.time; window.__ev.push(c);
        if (e.type === 'ask') w.__askChk = true;
        return o.call(this, e);
      };
      w.update = function () { const r = ou.apply(this, arguments); for (const f of window.__upd) { try { f(w); } catch (err) { /* sampler */ } } return r; };
    },
    // hidden cap (≤ floor(open / 2) hidden or ducking while the rhythm runs) + the asked friend up (rise / up) right after every ask
    capSampler() {
      const C = window.__cap = { n: 0, bad: [], asks: 0, askBad: [], maxHid: 0, waits: 0 };
      window.__upd.push(w => {
        if (w.__askChk) {
          w.__askChk = false;
          const c = w._askedDrum ? w._askedDrum() : null;
          if (c && w.interactive) { C.asks++; if (c.pk !== 'rise' && c.pk !== 'up') C.askBad.push(`r${w.round} s${w.step} ${c.id} pk ${c.pk} up ${c.up.toFixed(2)}`); }
        }
        if (!w._rhythmOn || !w._rhythmOn()) return;
        const open = w.drums.filter(c => c.state === 'stand' && !c.done), hid = open.filter(c => c.pk === 'hidden' || c.pk === 'duck').length;
        C.n++; C.maxHid = Math.max(C.maxHid, hid);
        const a = w.answer && w.answer(); if (a && a.wait) C.waits++;
        if (hid > Math.floor(open.length / 2) && C.bad.length < 20) C.bad.push(`t ${w.time.toFixed(2)} r${w.round} hidden ${hid} of ${open.length} open`);
      });
    },
    // the motion of one friend's leap (max |spin|, max hop, front seen)
    track(id) {
      const T = window.__trk = { spin: 0, hop: 0, front: false, pks: [] };
      window.__upd.push(w => { const c = w.drumById(id); if (!c) return; T.spin = Math.max(T.spin, Math.abs(c.spin || 0)); T.hop = Math.max(T.hop, c.hop || 0); T.front = T.front || !!c.front; if (T.pks[T.pks.length - 1] !== c.pk) T.pks.push(c.pk); });
    },
    v() { return CP.debug.view(); },
    toL(x, y) { const v = CP.debug.view(); return { x: (x - v.left) / v.s, y: (y - v.top) / v.s }; },
    // a CSS-px point on the bare canvas (no DOM above it), clear of every pot + friend (+ a margin), Nunu, the bell and the
    // surprises; inBand: inside the pot band (true → soft 'stage') / outside it (false → 'sky') / either
    softPoint(inBand) {
      const w = CP.debug.world, L = w.layout, band = L.band, kb = L.nunuBox, cb = L.cymbalBox;
      const inBox = (b, x, y, m = 0) => x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m;
      for (const M of [60, 30, 12]) {
        const cands = [];
        for (let gx = 0.03; gx < 0.98; gx += 0.02) for (let gy = 0.05; gy < 0.95; gy += 0.02) {
          const cx = innerWidth * gx, cy = innerHeight * gy, p = this.toL(cx, cy);
          if (p.x < 10 || p.y < 10 || p.x > L.W - 10 || p.y > L.groundY - 10) continue;
          const el = document.elementFromPoint(cx, cy); if (!el || el.id !== 'game') continue;
          if (inBand === true && !inBox(band, p.x, p.y)) continue;
          if (inBand === false && inBox(band, p.x, p.y)) continue;
          if (inBox(kb, p.x, p.y, 20) || (cb && inBox(cb, p.x, p.y, 20))) continue;
          if (w.drums.some(c => c.state !== 'gone' && (Math.hypot(p.x - c.hx, p.y - c.hy) <= w._hitR(c) + M || Math.hypot(p.x - c.cx, p.y - c.cy) <= w._hitR(c) + M || inBox(w._cushionBox(c), p.x, p.y, M / 2)))) continue;
          if (w._drumAt(p.x, p.y)) continue;
          if (!w._clearOfKeep(p.x, p.y, 48)) continue;   // the bubble / HUD boxes (even while the DOM bubble is hidden)
          const s = [w.lambHit(), w.birdHit(), w.fireflyHit()].filter(Boolean);
          if (s.some(c => Math.hypot(p.x - c.x, p.y - c.y) < c.r + 40)) continue;
          if (w.fireflies && w.fireflies.some(f => Math.hypot(p.x - f.x, p.y - f.y) < 60)) continue;
          cands.push({ x: Math.round(cx), y: Math.round(cy) });
        }
        if (cands.length) return cands[Math.floor(cands.length / 2)];
      }
      return null;
    },
    hang() { return CP.debug.world.drums.filter(c => c.state === 'stand'); },
    // a CSS-px point on friend id's RIM zone (between its core and its hit circle), not on any other pot, on the bare canvas
    rimPoint(id) {
      const w = CP.debug.world, c = w.drumById(id), rc = w._coreR(c), rh = w._hitR(c), d = (rc + rh) / 2;
      for (let k = 0; k < 24; k++) {
        const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12;   // below the hit centre first, then around
        const x = c.hx + Math.cos(a) * d, y = c.hy + Math.sin(a) * d;
        if (w._drumAt(x, y) !== c) continue;
        if (w.drums.some(q => q !== c && q.state !== 'gone' && Math.hypot(x - q.hx, y - q.hy) <= w._hitR(q) + 6)) continue;
        if (!w._clearOfKeep(x, y, 20)) continue;
        const sp = CP.debug.toScreen(x, y), el = document.elementFromPoint(sp.x, sp.y);
        if (!el || el.id !== 'game') continue;
        return { x: Math.round(sp.x), y: Math.round(sp.y), dist: Math.hypot(x - c.hx, y - c.hy), rc, rh, s: CP.debug.view().s };
      }
      return null;
    },
    // every standing friend's body (circle at its centre, r = 0.45 size) and its pot + shelf inside the CSS viewport?
    outside() {
      const w = CP.debug.world, v = CP.debug.view(), out = [];
      for (const c of w.drums) {
        if (c.state === 'gone' || c.state === 'out') continue;
        const p = CP.debug.toScreen(c.cx, c.cy), r = Math.min(c.bw || c.size, c.bh || c.size) * 0.45 * v.s;
        if (p.x - r < -1 || p.y - r < -1 || p.x + r > innerWidth + 1 || p.y + r > innerHeight + 1) out.push(`${c.id} ${c.state}/${c.pk} at ${Math.round(p.x)},${Math.round(p.y)} r ${Math.round(r)}`);
        const sw = Math.max(c.cushionW, c.shelfW || 0);
        const a = CP.debug.toScreen(c.padX - sw / 2, c.padY - 0.11 * c.cushionW), b = CP.debug.toScreen(c.padX + sw / 2, c.padY + c.cushionH);
        if (a.x < -1 || a.y < -1 || b.x > innerWidth + 1 || b.y > innerHeight + 1) out.push(`${c.id} pot ${Math.round(a.x)},${Math.round(a.y)}…${Math.round(b.x)},${Math.round(b.y)}`);
      }
      return out;
    }
  };
};

/* ---------------------------------------------------------------- touch helpers (CDP) */
const tp = (x, y, id = 1) => ({ x: Math.round(x), y: Math.round(y), id, radiusX: 8, radiusY: 8, force: 1 });
async function touchStart(cdp, pts) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pts }); }
async function touchMove(cdp, pts) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: pts }); }
async function touchEnd(cdp, pts = []) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: pts }); }
/** a real finger: press at a, n moves in a straight line (plus an optional bow) to b, lift */
async function swipe(cdp, page, a, b, { n = 16, ms = 450, bow = 0, hold = 40 } = {}) {
  await touchStart(cdp, [tp(a.x, a.y)]);
  await page.waitForTimeout(50);
  for (let i = 1; i <= n; i++) {
    const u = i / n, bw = Math.sin(u * Math.PI) * bow;
    await touchMove(cdp, [tp(a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u - bw)]);
    await page.waitForTimeout(ms / n);
  }
  await page.waitForTimeout(hold);
  await touchEnd(cdp);
}
async function tap(cdp, page, p, hold = 80) {
  await touchStart(cdp, [tp(p.x, p.y)]);
  await page.waitForTimeout(hold);
  await touchEnd(cdp);
}
async function tapEl(page, sel) {
  // wait until the element stopped moving (panels pop in with a 0.32 s scale animation)
  let b = null;
  for (let k = 0; k < 12; k++) {
    const b1 = await page.locator(sel).first().boundingBox();
    await page.waitForTimeout(80);
    b = await page.locator(sel).first().boundingBox();
    if (b1 && b && Math.abs(b1.x - b.x) < 0.5 && Math.abs(b1.y - b.y) < 0.5 && Math.abs(b1.width - b.width) < 0.5) break;
  }
  check(b, 'element not visible: ' + sel);
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
}
const evLen = page => page.evaluate(() => window.__ev.length);
const evSince = (page, n0) => page.evaluate(n => window.__ev.slice(n), n0);
const types = evs => evs.map(e => e.type + (e.type === 'ring' ? (e.judged ? '!' : e.brush ? '~' : '') + e.id : (e.id ? ':' + e.id : ''))).join(',');
const visible = (page, id) => page.evaluate(i => !document.getElementById(i).classList.contains('hidden'), id);
const said = (page, n0) => page.evaluate(n => window.__said.slice(n).map(s => s.text), n0);
const saidLen = page => page.evaluate(() => window.__said.length);

/* ---------------------------------------------------------------- setup */
async function newPage(browser, d, errors) {
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
  await ctx.addInitScript(INIT);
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
  await page.waitForFunction(() => window.CP && CP.debug && CP.debug.mode === 'title' && CP.debug.world, null, { timeout: 20000 });
  await page.evaluate(() => window.__qa.hook());
  await page.waitForTimeout(250);
}
/** a fresh chapter of `topic` (level `level`) at `age`; waits for the first open ask with the asked friend UP */
async function setupRound(page, url, { topic = 'colors', age = 4, seed = 3, lang = '', level = 0, prep = null } = {}) {
  await gotoTitle(page, `${url}?mute=1&seed=${seed}&age=${age}${lang ? '&lang=' + lang : ''}`);
  await page.evaluate(([t, lv, prep]) => {
    CP.debug.startGame(); const w = CP.debug.world; w.levels[lv] = t; w.startLevel(lv);
    if (prep) (new Function('w', prep))(w);
    CP.debug.setSpeed(4);
  }, [topic, level, prep]);
  await waitAsk(page);
}
/** an open ask whose friend is UP (answer() = {drum}, not {wait}); every pot standing */
async function waitAsk(page, timeout = 20000) {
  await page.evaluate(() => CP.debug.setSpeed(4));
  await page.waitForFunction(() => { const w = CP.debug.world, a = CP.debug.answer(); return w.interactive && a && a.drum != null && !a.wait && w.drums.every(c => c.state === 'stand'); }, null, { timeout, polling: 'raf' });
  await page.evaluate(() => CP.debug.setSpeed(1));
  await page.waitForTimeout(350);   // the pop settles
  await page.waitForFunction(() => { const a = CP.debug.answer(); return a && a.drum != null && !a.wait; }, null, { timeout: 5000, polling: 'raf' });
}
/** finish the current round with the bot (fast), stop the bot at the next round's first ask */
async function botToNextRound(page, timeout = 60000) {
  const r0 = await page.evaluate(() => CP.debug.world.round);
  await page.evaluate(() => { CP.debug.setBot(true, 1); CP.debug.setSpeed(6); });
  await page.waitForFunction(r => { const w = CP.debug.world; return w.state === 'round' && w.round !== r && w.phase === 'enter'; }, r0, { timeout, polling: 'raf' });
  await page.evaluate(() => CP.debug.setBot(false));
  await waitAsk(page);
}
// the asked friend + the other friends that are UP and will stay up a while (a tap on them is judged)
async function info(page) {
  return page.evaluate(() => {
    const w = CP.debug.world, a = CP.debug.answer();
    const hang = w.drums.filter(c => c.state === 'stand');
    const upLong = c => c.up >= 0.6 && c.pk === 'up' && !(c._upLeft < 0.8) && !(c._wrongT >= 0);
    const others = hang.filter(c => c.id !== a.drum && !c.done && upLong(c)).map(c => ({ id: c.id, at: CP.debug.drumScreen(c.id) }));
    return { a: a.drum, wait: !!a.wait, at: CP.debug.drumScreen(a.drum), others, all: hang.map(c => ({ id: c.id, at: CP.debug.drumScreen(c.id), done: c.done, pk: c.pk })), misses: w.misses, round: w.round };
  });
}
async function shot(page, d, name) { try { await page.screenshot({ path: path.join(OUT, `${d.name}-${name}.png`) }); } catch (e) { /* ignore */ } }
async function finishRoundByTaps(cdp, page) {
  for (let k = 0; k < 20; k++) {
    try { await page.waitForFunction(() => CP.debug.world.state === 'roundDone' || (CP.debug.world.interactive && CP.debug.answer() && CP.debug.answer().drum != null && !CP.debug.answer().wait), null, { timeout: 8000 }); } catch (e) { /* retry */ }
    if (await page.evaluate(() => CP.debug.world.state === 'roundDone')) return true;
    await page.waitForTimeout(200);
    const at = await page.evaluate(() => { const a = CP.debug.answer(); return CP.debug.world.interactive && a && a.drum != null && !a.wait ? CP.debug.drumScreen(a.drum) : null; });
    if (at) { await tap(cdp, page, at); await page.waitForTimeout(600); }
  }
  return page.evaluate(() => CP.debug.world.state === 'roundDone');
}
/** run the world fast until pred(w) holds (page-side source), then slow it right down so the test has time to touch */
async function runUntil(page, pred, { speed = 4, slow = 0.25, timeout = 30000 } = {}) {
  await page.evaluate(s => CP.debug.setSpeed(s), speed);
  // the predicate slows the world down in the same frame it becomes true (no round trip at speed 4)
  await page.waitForFunction(([src, sl]) => { const f = (0, eval)('(' + src + ')'); if (f(CP.debug.world)) { CP.debug.setSpeed(sl); return true; } return false; }, [String(pred), slow], { timeout, polling: 'raf' });
}

/* ---------------------------------------------------------------- tests */
const T = {};
T.boot_title = async ({ page, url, d, errors }) => {
  const e0 = errors.length;
  await gotoTitle(page, url + '?mute=1&seed=3');
  await page.waitForTimeout(800);
  await shot(page, d, '0-title');
  check(/Nunu/.test(await page.title()) && /Camp Peekaboo/.test(await page.title()), 'document title: ' + await page.title());
  check(await visible(page, 'scrTitle'), 'title screen hidden');
  check(!(await visible(page, 'loading')), 'loading screen still shown');
  const pb = await page.locator('#btnPlay').boundingBox();
  check(pb && pb.width >= 44 && pb.height >= 44, 'play button too small / missing: ' + JSON.stringify(pb));
  check(pb.x >= 0 && pb.y >= 0 && pb.x + pb.width <= d.viewport.width && pb.y + pb.height <= d.viewport.height, 'play button off screen');
  const gb = await page.locator('#btnParents').boundingBox();
  check(gb && gb.width >= 40 && gb.x + gb.width <= d.viewport.width && gb.y >= 0, 'gear button: ' + JSON.stringify(gb));
  const logo = await page.evaluate(() => document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent);
  check(/Nunu/.test(logo) && !BANNED_RE().test(logo), 'logo: ' + logo);
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => CP.debug.mode === 'play', null, { timeout: 5000 });
  await page.waitForFunction(() => CP.debug.world.state === 'round', null, { timeout: 15000 });
  check(await visible(page, 'hud'), 'HUD not shown in play');
  await page.waitForTimeout(1500);
  check(errors.length === e0, 'boot errors: ' + errors.slice(e0).join(' | '));
  const as = await page.evaluate(req => ({ missing: CP.Assets.missing.slice(), loaded: CP.Assets.loaded, total: CP.Assets.total, absent: req.filter(n => !CP.Assets.files[n] || !CP.Assets.has(n)),
    bad: Object.keys(CP.Assets.images).filter(n => CP.Assets.images[n] && !(CP.Assets.images[n].naturalWidth > 0)),
    leftovers: Object.keys(CP.Assets.files).filter(n => /seal|puffin|penguin|lumi|hedgehog|sparrow|moon|mist|morning|noon|sunset|night/i.test(n)) }), REQ_ASSETS);
  check(as.missing.length === 0, 'CP.Assets.missing: ' + as.missing.join(', '));
  check(as.absent.length === 0, 'required camp assets not loaded: ' + as.absent.join(', '));
  check(as.bad.length === 0 && as.loaded === as.total && as.total > 0, 'assets with zero size / not all loaded: ' + JSON.stringify(as));
  check(as.leftovers.length === 0, 'ice-band / bakery asset names still registered: ' + as.leftovers.join(', '));
};
// the BANNED regexp inside page.evaluate-free code paths (a function so it can be referenced before its line)
function BANNED_RE() { return BANNED; }

T.tap_right = async ({ page, cdp, url, d }) => {
  // a real tap on the asked friend while it is up → right; it leaps out, somersaults (|spin| ≈ 2π), lands, ducks, its pot
  // sparkles; the frosting dollop reaches cupcake 0
  await setupRound(page, url);
  const i = await info(page);
  check(!i.wait, 'answer() is {wait} at the first ask of the warm-up');
  await page.evaluate(id => window.__qa.track(id), i.a);
  const n0 = await evLen(page);
  await tap(cdp, page, i.at);
  await page.waitForTimeout(450);
  await shot(page, d, '1-leap');
  await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'land' && e.id === id), [n0, i.a], { timeout: 6000, polling: 'raf' }).catch(() => {});
  await page.waitForTimeout(1300);
  await shot(page, d, '1-right');
  const evs = await evSince(page, n0);
  const st = await page.evaluate(id => { const c = CP.debug.world.drumById(id); return { done: c.done, pk: c.pk, up: c.up, sparkle: c.sparkle, lit: CP.debug.world.lanterns.map(l => l.lit), trk: window.__trk }; }, i.a);
  check(evs.some(e => e.type === 'ring' && e.judged && e.id === i.a && !e.dull), 'no judged ring on the asked friend: ' + types(evs));
  check(evs.some(e => e.type === 'right' && e.id === i.a), 'no right event: ' + types(evs));
  check(!evs.some(e => e.type === 'wrong' || e.type === 'peekTap'), 'a wrong / peekTap event on the right tap: ' + types(evs));
  const li = evs.findIndex(e => e.type === 'leap' && e.id === i.a), la = evs.findIndex(e => e.type === 'land' && e.id === i.a);
  check(li >= 0 && la > li, 'no leap → land of the found friend: ' + types(evs));
  check(evs.some(e => e.type === 'lantern'), 'no lantern (bunting flag) event: ' + types(evs));
  check(st.trk.spin > 6.0 && st.trk.spin < 6.6, 'somersault |spin| max ' + st.trk.spin.toFixed(2) + ' (want ≈ 2π)');
  check(st.trk.hop > 15 && st.trk.front, 'leap hop ' + st.trk.hop.toFixed(0) + ' px, front ' + st.trk.front);
  check(st.done && st.lit[0] > 0.9, 'friend not done / flag 0 not painted: ' + JSON.stringify(st));
  check(st.pk === 'hidden' && st.up < 0.05 && st.sparkle > 0.5, 'the found friend did not duck away with a sparkle: ' + JSON.stringify(st));
  console.log(`      tap_right ${d.name}: leap hop ${st.trk.hop.toFixed(0)} px, spin ${st.trk.spin.toFixed(2)}, pk ${st.trk.pks.join('>')}`);
};
T.tap_wrong = async ({ page, cdp, url, d }) => {
  // warm-up round: a wrong friend giggles (face giggle, dull ring) and does NOT duck (no rhythm in round 0); no fail state
  await setupRound(page, url);
  let i = await info(page);
  if (!i.others.length) { await botToNextRound(page); i = await info(page); }
  check(i.others.length, 'no other up friend to tap');
  const n0 = await evLen(page), stars0 = await page.evaluate(() => CP.debug.world.stars);
  await tap(cdp, page, i.others[0].at);
  await page.waitForTimeout(250);
  // read the state BEFORE the screenshot: a dpr-3 screenshot stalls the frame loop and the next frame's dt (capped at 1 s)
  // can run the 1 s giggle face out
  const s = await page.evaluate(([id]) => { const w = CP.debug.world, c = w.drumById(id); return { misses: w.misses, state: w.state, phase: w.phase, inter: w.interactive, done: c.done, face: c.face, ans: CP.debug.answer(), round: w.round }; }, [i.others[0].id]);
  await shot(page, d, '2-wrong');
  const evs = await evSince(page, n0);
  check(evs.some(e => e.type === 'wrong' && e.id === i.others[0].id), 'no wrong event: ' + types(evs));
  check(evs.some(e => e.type === 'ring' && e.judged && e.dull), 'the wrong ring is not dull: ' + types(evs));
  check(!evs.some(e => e.type === 'right'), 'right on a wrong friend');
  check(s.face === 'giggle', 'the wrong friend does not giggle: face ' + s.face);
  check(s.misses === 1 && s.state === 'round' && s.phase === 'play' && s.inter && !s.done && s.ans && s.ans.drum === i.a, 'after one wrong tap: ' + JSON.stringify(s));
  const n1 = await evLen(page);
  await page.waitForTimeout(1200);
  const e1 = await evSince(page, n1);
  // playtest #3 (warmGentle): the warm-up round has the rhythm too — a giggling wrong friend may duck; the asked one never does
  if (s.round === 0) check(!e1.some(e => e.type === 'peekDown' && e.id === i.a), 'the asked friend ducked in the warm-up round: ' + types(e1));
  // the right friend still works, and the round's stars just drop to 2
  await waitAsk(page);
  const j = await info(page);
  await tap(cdp, page, j.at);
  await page.waitForTimeout(300);
  const ev2 = await evSince(page, n0);
  check(ev2.some(e => e.type === 'right' && e.id === j.a), 'the right friend after a wrong one: ' + types(ev2));
  const ok = await finishRoundByTaps(cdp, page);
  check(ok, 'round did not finish');
  const rd = (await evSince(page, n0)).find(e => e.type === 'roundDone');
  check(rd && rd.stars === 2 && rd.misses === 1, 'round stars after one miss: ' + JSON.stringify(rd));
  check(await page.evaluate(() => CP.debug.world.stars) === stars0 + 2, 'stars did not go up by 2');
};
T.wrong_giggle_duck = async ({ page, cdp, url, d }) => {
  // rhythm round (round 1, age 5): a wrong friend giggles, then ducks ≈ 0.7 s later (when the hidden cap allows it) and
  // stays hidden ≥ 1.5 s (unless a found friend shrinks the cap)
  await setupRound(page, url, { age: 5, seed: 31 });
  await botToNextRound(page);
  let i = await info(page);
  for (let k = 0; k < 6 && !i.others.length; k++) { await page.waitForTimeout(400); i = await info(page); }
  check(i.others.length, 'no other up friend in round 1');
  const o = i.others[0];
  await page.evaluate(id => { window.__capAt = null; window.__upd.push(w => { const c = w.drumById(id); if (window.__capAt == null && c && c._wrongT < 0 && c.face === 'giggle') { const open = w.drums.filter(q => q.state === 'stand' && !q.done); window.__capAt = { hid: open.filter(q => q.id !== id && (q.pk === 'hidden' || q.pk === 'duck')).length, open: open.length, pk: c.pk }; } }); }, o.id);
  const n0 = await evLen(page);
  await tap(cdp, page, o.at);
  await page.waitForTimeout(200);
  const f = await page.evaluate(id => CP.debug.world.drumById(id).face, o.id);
  check(f === 'giggle', 'wrong friend face ' + f);
  await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'peekDown' && e.id === id), [n0, o.id], { timeout: 3000, polling: 'raf' }).catch(() => {});
  let evs = await evSince(page, n0);
  const w = evs.find(e => e.type === 'wrong' && e.id === o.id), pd = evs.find(e => e.type === 'peekDown' && e.id === o.id);
  check(w, 'no wrong event: ' + types(evs));
  if (!pd) {
    const cap = await page.evaluate(() => window.__capAt);
    check(cap && cap.hid + 1 > Math.floor(cap.open / 2), 'the wrong friend did not duck and the hidden cap was not full: ' + JSON.stringify(cap) + ' ' + types(evs));
    console.log(`      wrong_giggle_duck ${d.name}: duck blocked by the hidden cap ${JSON.stringify(cap)}`);
    return;
  }
  const dt = pd._t - w._t;
  check(dt > 0.6 && dt < 1.0, `the giggle → duck took ${dt.toFixed(2)} s (want ≈ 0.7 + 0.07)`);
  await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'peekUp' && e.id === id), [n0, o.id], { timeout: 6000, polling: 'raf' }).catch(() => {});
  evs = await evSince(page, n0);
  const pu = evs.find(e => e.type === 'peekUp' && e.id === o.id && e._t > pd._t);
  const rightBetween = evs.some(e => e.type === 'right' && e._t > pd._t && pu && e._t < pu._t);
  check(pu, 'the wrong friend never came back up: ' + types(evs));
  // hidden ≥ 1.5 s: from the end of the 0.2 s fall to the start of the peek phase (peekIn + peekHold ≈ 0.53 s before the pop)
  const hid = pu._t - pd._t;
  check(hid >= 1.5 + 0.2 || rightBetween, `the wrong friend was down only ${hid.toFixed(2)} s (peekDown → peekUp, want ≥ 1.7)`);
  check(await page.evaluate(() => CP.debug.world.misses) === 1, 'misses after one wrong tap');
  console.log(`      wrong_giggle_duck ${d.name}: duck ${dt.toFixed(2)} s after the giggle, down ${hid.toFixed(2)} s`);
};
T.peek_tap_hidden = async ({ page, cdp, url, d }) => {
  // a real tap on a pot whose friend is HIDDEN → peekTap, it pops up (quick), never judged, never a miss, no hint progress
  await setupRound(page, url, { age: 5, seed: 32 });
  await botToNextRound(page);
  const pred = w => { const a = w.answer && w.answer(); if (!w.interactive || !a) return false; return w.drums.some(c => c.state === 'stand' && !c.done && c.id !== a.drum && c.pk === 'hidden' && c._downLeft > 0.4); };
  await runUntil(page, pred, { slow: 0.25 });
  const h = await page.evaluate(() => { const w = CP.debug.world, a = CP.debug.answer(); const c = w.drums.find(q => q.state === 'stand' && !q.done && q.id !== a.drum && q.pk === 'hidden'); return { id: c.id, at: CP.debug.drumScreen(c.id), np: w._noProg, m: w.misses, up: c.up, ask: a.drum }; });
  await shot(page, d, 'p-hidden');
  const n0 = await evLen(page);
  await tap(cdp, page, h.at, 70);
  await page.waitForTimeout(250);   // at speed 0.25: ≈ 0.06 s world
  await page.evaluate(() => CP.debug.setSpeed(1));
  await page.waitForTimeout(450);
  await shot(page, d, 'p-peeked');
  const evs = await evSince(page, n0);
  const s = await page.evaluate(id => { const w = CP.debug.world, c = w.drumById(id); return { pk: c.pk, up: c.up, np: w._noProg, m: w.misses, hint: !!w.hintHand, ask: CP.debug.answer() }; }, h.id);
  check(evs.some(e => e.type === 'peekTap' && e.id === h.id), 'no peekTap on the hidden pot: ' + types(evs));
  check(evs.some(e => e.type === 'peekUp' && e.id === h.id && e.quick), 'the hidden friend did not pop up (quick peekUp): ' + types(evs));
  check(!evs.some(e => ['wrong', 'right', 'hint', 'assistArmed', 'soft'].includes(e.type) || (e.type === 'ring' && e.judged)), 'a peek tap was judged / soft / progressed: ' + types(evs));
  check(s.m === h.m && s.np === h.np, `misses ${h.m}→${s.m}, no-progress ${h.np}→${s.np} after a peek tap`);
  check((s.pk === 'up' || s.pk === 'rise') && s.up > 0.8, 'the knocked friend is not up 0.7 s later: ' + JSON.stringify(s));
  // the hidden ASKED friend: knock on its pot while answer() is {wait} → peekTap (not right), then it is {drum} → tap → right
  const pw = w => { const a = w.answer && w.answer(); if (!a || !a.wait) return false; const c = w.drumById(a.drum); return c && c.pk === 'hidden'; };
  await runUntil(page, pw, { slow: 0.25, timeout: 40000 });
  const t = await page.evaluate(() => { const w = CP.debug.world, a = CP.debug.answer(); return { id: a.drum, wait: a.wait, at: CP.debug.drumScreen(a.drum), m: w.misses, np: w._noProg }; });
  const n1 = await evLen(page);
  await tap(cdp, page, t.at, 70);
  await page.waitForTimeout(200);
  await page.evaluate(() => CP.debug.setSpeed(1));
  await page.waitForFunction(() => { const a = CP.debug.answer(); return a && a.drum != null && !a.wait; }, null, { timeout: 3000, polling: 'raf' }).catch(() => {});
  let e1 = await evSince(page, n1);
  const s1 = await page.evaluate(() => ({ m: CP.debug.world.misses, np: CP.debug.world._noProg, a: CP.debug.answer() }));
  check(t.wait && e1.some(e => e.type === 'peekTap' && e.id === t.id), 'no peekTap on the hidden asked friend: ' + types(e1));
  check(!e1.some(e => e.type === 'right' || e.type === 'wrong'), 'a knock on the hidden asked friend was judged: ' + types(e1));
  check(s1.m === t.m && s1.np === t.np, 'misses / no-progress changed by a knock on the asked pot: ' + JSON.stringify([t, s1]));
  check(s1.a && s1.a.drum === t.id && !s1.a.wait, 'the knocked asked friend is not aimable: ' + JSON.stringify(s1.a));
  await page.waitForTimeout(150);
  await tap(cdp, page, t.at);
  await page.waitForTimeout(300);
  e1 = await evSince(page, n1);
  check(e1.some(e => e.type === 'right' && e.id === t.id), 'the knocked-up asked friend did not ring right: ' + types(e1));
};
T.wait_answer = async ({ page, cdp, url, d }) => {
  // answer() → {wait: true, drum} while the asked friend is down; it is back up within targetDownMax (1.2 s world)
  await setupRound(page, url, { age: 6, seed: 33 });
  await botToNextRound(page);
  await page.evaluate(() => {
    window.__wt = { segs: [], cur: null };
    window.__upd.push(w => { const a = w.answer && w.answer(), W = window.__wt; const on = !!(a && a.wait);
      if (on && !W.cur) W.cur = { t0: w.time, id: a.drum, minUp: 9 };
      if (on && W.cur) W.cur.minUp = Math.min(W.cur.minUp, w.drumById(a.drum).up);
      if (!on && W.cur) { W.cur.dt = w.time - W.cur.t0; W.segs.push(W.cur); W.cur = null; } });
  });
  await runUntil(page, w => { const a = w.answer && w.answer(); return !!(a && a.wait); }, { slow: 1, timeout: 40000 });
  const s0 = await page.evaluate(() => { const a = CP.debug.answer(), c = CP.debug.world.drumById(a.drum); return { a, up: c.up, pk: c.pk }; });
  check(s0.up < 0.6 || (s0.pk !== 'up' && s0.pk !== 'rise'), '{wait} with the asked friend up: ' + JSON.stringify(s0));
  await page.waitForFunction(() => { const a = CP.debug.answer(); return a && !a.wait; }, null, { timeout: 5000, polling: 'raf' });
  // let a few more waits happen at speed 3 (rounds keep going: the test taps whenever {drum})
  await page.evaluate(() => CP.debug.setSpeed(3));
  for (let k = 0; k < 8; k++) {
    const a = await page.evaluate(() => CP.debug.answer());
    if (a && a.drum != null && !a.wait && Math.random() < 0.3) { const at = await page.evaluate(id => CP.debug.drumScreen(id), a.drum); await tap(cdp, page, at); }
    await page.waitForTimeout(700);
  }
  await page.evaluate(() => CP.debug.setSpeed(1));
  const W = await page.evaluate(() => window.__wt.segs);
  const tdm = await page.evaluate(() => CP.CONFIG.peek.targetDownMax);
  const long = W.filter(x => x.dt > tdm + 0.27 + 0.15);   // + the duck (0.07 windup + 0.2 fall) before it is "hidden" + the pop to up 0.6
  check(W.length >= 1, 'no {wait} segment recorded');
  check(long.length === 0, `the asked friend was out of reach longer than targetDownMax ${tdm} s (+ duck): ` + JSON.stringify(long.slice(0, 3)));
  console.log(`      wait_answer ${d.name}: ${W.length} waits, max ${Math.max(...W.map(x => x.dt)).toFixed(2)} s`);
};
T.hidden_cap_and_ask = async ({ page, url, d }) => {
  // a whole chapter with the bot (skill 0.6: wrongs, knocks): never more than floor(open/2) hidden or ducking at once, and
  // the asked friend is rising / up right after every ask
  await setupRound(page, url, { age: 4 + (d.name.length % 3), seed: 34 });
  await page.evaluate(() => { window.__qa.capSampler(); CP.debug.setBot(true, 0.6); CP.debug.setSpeed(4); });
  await page.waitForFunction(() => { const w = CP.debug.world; return w.state === 'talk' || w.level > 0 || w.round >= 4; }, null, { timeout: 150000, polling: 500 });
  await page.evaluate(() => { CP.debug.setBot(false); CP.debug.setSpeed(1); });
  const C = await page.evaluate(() => window.__cap);
  check(C.n > 500, 'too few rhythm samples: ' + C.n);
  check(C.bad.length === 0, 'hidden cap broken: ' + C.bad.slice(0, 4).join('; '));
  check(C.asks >= 6, 'too few asks sampled: ' + C.asks);
  check(C.askBad.length === 0, 'the asked friend was not up at the ask: ' + C.askBad.slice(0, 4).join('; '));
  check(C.maxHid >= 1, 'nobody ever hid in a whole chapter (rhythm off?)');
  console.log(`      hidden_cap_and_ask ${d.name}: ${C.n} samples, max hidden ${C.maxHid}, ${C.asks} asks, wait samples ${C.waits}`);
};
T.swipe_from_right = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 4 });
  let i = await info(page);
  if (!i.others.length) { await botToNextRound(page); i = await info(page); }
  // start ON the asked friend, swipe straight through the farthest other friend (and every one in between)
  const far = i.others.slice().sort((p, q) => Math.abs(q.at.x - i.at.x) - Math.abs(p.at.x - i.at.x))[0];
  const dx = far.at.x - i.at.x, dy = far.at.y - i.at.y, k = 1 + (far.at.r * 0.6) / Math.hypot(dx, dy);
  const end = { x: Math.max(4, Math.min(d.viewport.width - 4, i.at.x + dx * k)), y: i.at.y + dy * k };
  const n0 = await evLen(page);
  await swipe(cdp, page, i.at, end, { n: 18, ms: 500 });
  await page.waitForTimeout(400);
  await shot(page, d, '3-swipe');
  const evs = await evSince(page, n0);
  const judged = evs.filter(e => e.type === 'ring' && e.judged), brush = evs.filter(e => e.type === 'ring' && e.brush);
  check(judged.length === 1 && judged[0].id === i.a, 'judged rings: ' + types(evs));
  check(evs.some(e => e.type === 'right' && e.id === i.a), 'no right for the first contact: ' + types(evs));
  check(!evs.some(e => e.type === 'wrong'), 'a later friend of the swipe was judged wrong: ' + types(evs));
  check(brush.some(e => e.id === far.id), 'the swipe did not brush the far friend ' + far.id + ': ' + types(evs));
  check(await page.evaluate(() => CP.debug.world.misses) === 0, 'misses after a right swipe');
};
T.rim_tap = async ({ page, cdp, url, d }) => {
  // fairSwipe: a press on the asked friend's rim zone only "toks"; released without sliding it is judged as a tap on it
  await setupRound(page, url, { seed: 19 });
  let i = await info(page);
  let p = await page.evaluate(id => window.__qa.rimPoint(id), i.a);
  check(p, 'no rim point on the asked friend');
  let n0 = await evLen(page);
  await touchStart(cdp, [tp(p.x, p.y)]);
  await page.waitForTimeout(90);
  const mid = await evSince(page, n0);
  await touchEnd(cdp);
  await page.waitForTimeout(350);
  let evs = await evSince(page, n0);
  check(mid.some(e => e.type === 'ring' && e.brush && e.id === i.a) && !mid.some(e => e.type === 'right' || e.type === 'wrong'), 'rim press (finger still down) was not just a tok: ' + types(mid));
  check(evs.some(e => e.type === 'ring' && e.judged && e.id === i.a) && evs.some(e => e.type === 'right' && e.id === i.a), 'rim tap not judged right on release: ' + types(evs));
  // a rim press on ANOTHER friend that slides away into empty wall: a tok only, never a mistake
  await waitAsk(page);
  i = await info(page);
  if (!i.others.length) return;
  const o = i.others[0];
  p = await page.evaluate(id => window.__qa.rimPoint(id), o.id);
  check(p, 'no rim point on another friend');
  const away = await page.evaluate(([px, py, id]) => {
    const w = CP.debug.world, c = w.drumById(id), q = window.__qa.toL(px, py);
    const dx = q.x - c.hx, dy = q.y - c.hy, n = Math.hypot(dx, dy) || 1;
    for (let k = 40; k <= 90; k += 10) { const x = q.x + dx / n * k, y = q.y + dy / n * k; if (!w._drumAt(x, y) && !w.drums.some(z => z.state !== 'gone' && Math.hypot(x - z.hx, y - z.hy) <= w._coreR(z) + 4)) { const s = CP.debug.toScreen(x, y); return { x: s.x, y: s.y }; } }
    return null;
  }, [p.x, p.y, o.id]);
  if (!away) return;
  n0 = await evLen(page);
  await swipe(cdp, page, p, away, { n: 6, ms: 150 });
  await page.waitForTimeout(300);
  evs = await evSince(page, n0);
  check(!evs.some(e => e.type === 'wrong' || e.type === 'right' || (e.type === 'ring' && e.judged)), 'a rim press that slid off was judged: ' + types(evs));
  check(evs.some(e => e.type === 'ring' && e.brush && e.id === o.id), 'the rim press did not tok its pot: ' + types(evs));
  check(await page.evaluate(() => CP.debug.world.misses) === 0, 'a rim slide counted as a miss');
};
T.tap_sky_soft = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  for (const band of [false, true]) {
    const p = await page.evaluate(b => window.__qa.softPoint(b), band);
    check(p, 'no empty ' + (band ? 'band' : 'wall') + ' point found');
    const n0 = await evLen(page);
    await tap(cdp, page, p, 70);
    await page.waitForTimeout(300);
    const evs = await evSince(page, n0);
    check(evs.length && evs[0].type === 'soft' && evs.every(e => ['soft', 'hint', 'assistArmed'].includes(e.type)), `tap on empty ${band ? 'band' : 'wall'} at ${p.x},${p.y}: ` + types(evs));
    check(evs[0].kind === (band ? 'stage' : 'sky'), 'soft kind: ' + evs[0].kind + ' (want ' + (band ? 'stage' : 'sky') + ')');
  }
  const s = await page.evaluate(() => ({ m: CP.debug.world.misses, st: CP.debug.world.state, ph: CP.debug.world.phase }));
  check(s.m === 0 && s.st === 'round' && s.ph === 'play', 'after soft taps: ' + JSON.stringify(s));
};
T.two_misses_hint = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { age: 5, topic: 'animals', seed: 6 });   // age 5: assist only after 6
  let i = await info(page);
  if (!i.others.length) { await botToNextRound(page); i = await info(page); }
  const L0 = await saidLen(page);
  const n0 = await evLen(page);
  await tap(cdp, page, i.others[0].at); await page.waitForTimeout(500);
  let evs = await evSince(page, n0);
  check(!evs.some(e => e.type === 'hint'), 'hint after one miss: ' + types(evs));
  const p = await page.evaluate(() => window.__qa.softPoint(true));
  check(p, 'no soft point');
  await tap(cdp, page, p); await page.waitForTimeout(500);   // a soft press is the 2nd "no progress"
  evs = await evSince(page, n0);
  const h = evs.find(e => e.type === 'hint');
  const a = await page.evaluate(() => CP.debug.answer());
  check(h && h.id === a.drum, 'no hint on the asked friend after a miss + a soft press: ' + types(evs));
  await shot(page, d, '4-hint');
  const g = await page.evaluate(id => ({ glow: CP.debug.world.drumById(id).glow, hand: !!CP.debug.world.hintHand, m: CP.debug.world.misses }), h.id);
  check(g.hand && g.m === 1, 'hint hand / misses: ' + JSON.stringify(g));
  const lines = await said(page, L0);
  check(lines.length >= 2, 'no wrong + hint lines spoken: ' + JSON.stringify(lines));
  check(!evs.some(e => e.type === 'assistArmed'), 'assist armed at age 5 after 2 no-progress presses');
};
T.hint_hidden_target = async ({ page, cdp, url, d }) => {
  // the asked friend is HIDDEN when the hint comes: the ghost hand aims at its pot rim, the pot glows (potGlow); the friend
  // then pops up and stays up while the hint is on
  await setupRound(page, url, { age: 5, seed: 35 });
  await botToNextRound(page);
  await runUntil(page, w => { const a = w.answer && w.answer(); if (!a || !a.wait) return false; const c = w.drumById(a.drum); return c.pk === 'hidden' && c._hiddenT < 0.2; }, { slow: 0.15, timeout: 40000 });
  const id = await page.evaluate(() => CP.debug.answer().drum);
  const n0 = await evLen(page);
  for (let k = 0; k < 2; k++) { const p = await page.evaluate(() => window.__qa.softPoint(true) || window.__qa.softPoint(null)); check(p, 'no soft point'); await tap(cdp, page, p, 50); await page.waitForTimeout(60); }
  await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'hint'), n0, { timeout: 3000, polling: 'raf' }).catch(() => {});
  // ≈ 0.2 s of world time for the glow to fade in and the hand to glide in (it starts 70 / 110 px off its spot)
  const t0 = await page.evaluate(() => CP.debug.world.time);
  await page.waitForFunction(t => CP.debug.world.time >= t + 0.2, t0, { timeout: 5000, polling: 'raf' });
  const s = await page.evaluate(id => { const w = CP.debug.world, c = w.drumById(id), H = w.hintHand, sp = w._hintSpot(c); return { pk: c.pk, up: c.up, potGlow: c.potGlow, glow: c.glow, hand: H && { id: H.id, x: H.x, y: H.y, alpha: H.alpha }, spot: sp, pad: { x: c.padX, y: c.padY }, body: { x: c.cx, y: c.cy } }; }, id);
  await shot(page, d, 'h-hint-hidden');
  const evs = await evSince(page, n0);
  check(evs.some(e => e.type === 'hint' && e.id === id), 'no hint while the asked friend hid: ' + types(evs));
  check(s.up < 0.5, 'the asked friend was already up at the hint check (test timing): ' + JSON.stringify(s));
  check(s.hand && s.hand.id === id && Math.hypot(s.spot.x - s.pad.x, s.spot.y - s.pad.y) < 2 && Math.hypot(s.hand.x - s.pad.x, s.hand.y - s.pad.y) < 140, 'the hint hand does not aim at the hidden friend\'s pot rim: ' + JSON.stringify(s));
  check(s.potGlow > 0.2, 'the pot of the hidden asked friend does not glow: ' + JSON.stringify(s));
  await page.evaluate(() => CP.debug.setSpeed(1));
  await page.waitForTimeout(1500);
  const s2 = await page.evaluate(id => { const c = CP.debug.world.drumById(id); return { pk: c.pk, up: c.up, hand: !!CP.debug.world.hintHand }; }, id);
  check(s2.pk === 'up' || s2.pk === 'rise', 'the hinted friend did not come up / ducked while the hint was on: ' + JSON.stringify(s2));
};
T.assist_young = async ({ page, cdp, url }) => {
  await setupRound(page, url, { age: 4, seed: 7 });
  const n0 = await evLen(page);
  const i = await info(page);
  for (let k = 0; k < 3; k++) {
    const p = await page.evaluate(() => window.__qa.softPoint(true));
    check(p, 'no soft band point');
    await tap(cdp, page, p, 60); await page.waitForTimeout(350);
  }
  let evs = await evSince(page, n0);
  check(evs.some(e => e.type === 'hint'), 'no hint after soft presses: ' + types(evs));
  check(evs.some(e => e.type === 'assistArmed' && e.id === i.a), 'no assistArmed after 3 no-progress presses at age 4: ' + types(evs));
  const p = await page.evaluate(() => window.__qa.softPoint(true));
  const n1 = await evLen(page);
  await tap(cdp, page, p, 60); await page.waitForTimeout(400);
  evs = await evSince(page, n1);
  check(evs.some(e => e.type === 'assist' && e.id === i.a) && evs.some(e => e.type === 'right' && e.id === i.a), 'the assisted press did not find the asked friend: ' + types(evs));
  check(await page.evaluate(() => CP.debug.world.misses) === 0, 'soft presses counted as misses');
  const n2 = await evLen(page);
  check(await finishRoundByTaps(cdp, page), 'assisted round did not finish');
  const rd = (await evSince(page, n2)).find(e => e.type === 'roundDone');
  check(rd && rd.stars <= 2, 'an assisted round gave ' + (rd && rd.stars) + ' stars (want ≤ 2)');
};
T.count_dots = async ({ page, cdp, url, d }) => {
  // counting at age 4 = find mode with chocolate-chip cookies (dots); never beat mode / a big drum / a number card.
  // right → right {count {n}} then the chips light one by one (count i = 1..n), then the leap
  await setupRound(page, url, { topic: 'count', age: 4, seed: 8 });
  for (let rr = 0; rr < 2; rr++) {
    if (rr > 0) await botToNextRound(page);
    const st = await page.evaluate(() => { const w = CP.debug.world, live = w.drums.filter(c => c.state !== 'gone'); return { mode: w.stepInfo.mode, need: w.stepInfo.need, kinds: [...new Set(live.map(c => c.thing.kind))], ns: live.map(c => c.thing.n), n: live.length, card: w.card, big: live.some(c => c.thing.kind === 'big'), steps: w.cur.steps.length }; });
    check(st.mode === 'find' && st.kinds.length === 1 && st.kinds[0] === 'dots' && !st.card && !st.big, 'not a find round of moles with acorns (dots): ' + JSON.stringify(st));
    check(new Set(st.ns).size === st.ns.length, 'two log slices with the same acorn count: ' + JSON.stringify(st.ns));
    const i = await info(page);
    const want = await page.evaluate(id => CP.debug.world.drumById(id).thing.n, i.a);
    const n0 = await evLen(page);
    await tap(cdp, page, i.at);
    await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'leap' && e.id === id), [n0, i.a], { timeout: 8000, polling: 'raf' }).catch(() => {});
    if (rr === 1) await shot(page, d, '5-count');
    const evs = await evSince(page, n0);
    const r = evs.find(e => e.type === 'right'), counts = evs.filter(e => e.type === 'count' && e.id === i.a), li = evs.findIndex(e => e.type === 'leap');
    check(r && r.id === i.a && r.count && r.count.n === want, 'right with count {n}: ' + JSON.stringify(r));
    check(counts.length === want && counts.every((e, k) => e.i === k + 1 && e.n === want), `chips lit ${counts.map(e => e.i).join(',')} of ${want}: ` + types(evs));
    check(li > evs.findIndex(e => e === counts[counts.length - 1]), 'the leap came before the last chip lit: ' + types(evs));
    check(!evs.some(e => e.type === 'beatNudge' || (e.type === 'count' && e.beat)), 'beat-mode events: ' + types(evs));
    console.log(`      count_dots ${d.name} round ${rr}: chips ${JSON.stringify(st.ns)}, asked ${want}`);
  }
};
T.song_swipe = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 9 });
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  await page.waitForFunction(() => { const a = CP.debug.answer(); return a && a.song; }, null, { timeout: 8000 });
  await page.waitForTimeout(500);
  const B = await page.evaluate(() => { const w = CP.debug.world, y = w._drumMidY(); const b = w.layout.band; return { a: CP.debug.toScreen(b.x + 6, y), b: CP.debug.toScreen(b.x + b.w - 6, y), n: w.drums.filter(c => c.state === 'stand').length }; });
  // a party swipe starts on the wall beside the pots and crosses them
  const n0 = await evLen(page);
  await swipe(cdp, page, B.a, B.b, { n: 20, ms: 500 });
  await page.waitForTimeout(400 + 160 * B.n + 900);
  await shot(page, d, '6-song');
  const evs = await evSince(page, n0);
  const notes = evs.filter(e => e.type === 'songNote'), done = evs.find(e => e.type === 'songDone');
  check(notes.length === B.n, `songNotes ${notes.length} for ${B.n} friends: ` + types(evs));
  check(notes.every((e, k) => e.i === k), 'cascade order: ' + notes.map(e => e.i).join(','));
  check(done && done.auto === false, 'songDone after a real swipe: ' + JSON.stringify(done));
  check(!evs.some(e => e.type === 'wrong'), 'wrong during the party');
  await checkCymbal(page, evs);
};
async function checkCymbal(page, evs) {
  const cd = await page.evaluate(() => CP.CONFIG.cymbalDelay);
  const notes = evs.filter(e => e.type === 'songNote'), cy = evs.filter(e => e.type === 'cymbal'), done = evs.find(e => e.type === 'songDone');
  check(cy.length === 1, 'triangle (cymbal) events in the party: ' + cy.length + ' — ' + types(evs));
  const last = notes[notes.length - 1];
  check(last && cy[0]._t > last._t && (!done || done._t > cy[0]._t), 'the triangle is not between the last party pop and songDone: ' + types(evs));
  check(Math.abs(cy[0]._t - last._t - cd) < 0.05, `cymbal ${(cy[0]._t - last._t).toFixed(3)} s after the last note (want CONFIG.cymbalDelay ${cd})`);
}
T.song_tap = async ({ page, cdp, url, d }) => {
  // the peekaboo party: a plain tap on ANY pot (its friend hidden after its leap) starts the wave — every friend pops up
  // left → right with a hop, then the service bell; never judged
  await setupRound(page, url, { seed: 21 });
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  await page.waitForFunction(() => { const a = CP.debug.answer(); return a && a.song; }, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const t = await page.evaluate(() => { const c = window.__qa.hang()[0]; return { id: c.id, pk: c.pk, at: CP.debug.drumScreen(c.id), n: window.__qa.hang().length }; });
  const n0 = await evLen(page);
  await tap(cdp, page, t.at, 70);
  await page.waitForTimeout(400 + 180 * t.n + 300);
  await shot(page, d, '6-party');
  await page.waitForTimeout(800);
  const evs = await evSince(page, n0);
  const notes = evs.filter(e => e.type === 'songNote'), done = evs.find(e => e.type === 'songDone');
  const pops = evs.filter(e => e.type === 'peekUp' && e.quick);
  check(pops.length >= t.n - 1, `party: only ${pops.length} quick pop-ups for ${t.n} friends: ` + types(evs));
  check(notes.length === t.n && notes.every((e, k) => e.i === k), `tap in song time: songNotes ${notes.map(e => e.i).join(',')} of ${t.n}: ` + types(evs));
  const xs = notes.map(e => e.x);
  check(xs.every((x, k) => k === 0 || x >= xs[k - 1] - 1), 'the wave is not left → right: ' + xs.map(Math.round).join(','));
  check(done && done.auto === false, 'songDone after a tap: ' + JSON.stringify(done));
  check(!evs.some(e => e.type === 'wrong' || e.type === 'right' || (e.type === 'ring' && e.judged)), 'a judged ring in song time: ' + types(evs));
  await checkCymbal(page, evs);
};
T.cymbal_tap = async ({ page, cdp, url, d }) => {
  // the service bell beside Nunu: a tap is a soft ding (cymbalTap), never soft / progress / a miss; also during a
  // rhythm round with a friend hidden
  await setupRound(page, url, { seed: 22, age: 5 });
  const c = await page.evaluate(() => { const k = CP.debug.cymbalScreen(), p = window.__qa.toL(k.x, k.y), el = document.elementFromPoint(k.x, k.y); return { k, onDrum: !!CP.debug.world._drumAt(p.x, p.y), el: el && el.id, nunu: (() => { const b = CP.debug.world.layout.nunuBox; return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; })() }; });
  check(c.k && c.k.x > 0 && c.k.y > 0 && c.k.x < d.viewport.width && c.k.y < d.viewport.height, 'triangle off screen: ' + JSON.stringify(c.k));
  check(!c.onDrum && c.el === 'game' && !c.nunu, 'the triangle centre is covered: ' + JSON.stringify(c));
  const n0 = await evLen(page), ans = await page.evaluate(() => CP.debug.answer().drum);
  for (let k = 0; k < 3; k++) { await tap(cdp, page, { x: c.k.x, y: c.k.y }, 60); await page.waitForTimeout(250); }
  const evs = await evSince(page, n0);
  const ring = await page.evaluate(() => ({ ring: CP.debug.world.cymbal.ring, tilt: CP.debug.world.cymbal.tilt }));
  check(evs.filter(e => e.type === 'cymbalTap').length === 3, 'cymbalTap events: ' + types(evs));
  check(!evs.some(e => ['soft', 'ring', 'wrong', 'hint', 'assistArmed'].includes(e.type)), 'a triangle tap counted as soft / no-progress / a judged tap: ' + types(evs));
  check(ring.ring > 0, 'the triangle does not ring after a tap: ' + JSON.stringify(ring));
  check(await page.evaluate(() => CP.debug.world.misses) === 0, 'triangle taps counted as misses');
  const i = await info(page);
  check(i.a === ans, 'the asked friend changed after triangle taps');
  const n1 = await evLen(page);
  await tap(cdp, page, i.at); await page.waitForTimeout(300);
  check((await evSince(page, n1)).some(e => e.type === 'right' && e.id === i.a), 'asked friend after triangle taps');
};
T.song_band_press = async ({ page, cdp, url, d }) => {
  // a press on the empty pot band in party time starts the party (the left → right wave)
  await setupRound(page, url, { seed: 20 });
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  await page.waitForFunction(() => { const a = CP.debug.answer(); return a && a.song; }, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const p = await page.evaluate(() => window.__qa.softPoint(true));
  check(p, 'no empty band point in song time');
  const n = await page.evaluate(() => window.__qa.hang().length);
  const n0 = await evLen(page);
  await tap(cdp, page, p, 70);
  await page.waitForTimeout(400 + 160 * n + 900);
  const evs = await evSince(page, n0);
  const notes = evs.filter(e => e.type === 'songNote'), done = evs.find(e => e.type === 'songDone');
  check(notes.length === n, `band press in song time: songNotes ${notes.length} of ${n}: ` + types(evs));
  check(done && done.auto === false, 'songDone after a band press: ' + JSON.stringify(done));
  check(!evs.some(e => e.type === 'soft'), 'the band press was also a soft press: ' + types(evs));
  await checkCymbal(page, evs);
};
T.song_auto = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 10 });
  const n0 = await evLen(page);   // before the last tap: songAsk comes 0.5 s after roundDone (a slow poll can miss it)
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'songDone'), n0, { timeout: 20000 });
  const evs = await evSince(page, n0);
  const ask = evs.find(e => e.type === 'songAsk'), note = evs.find(e => e.type === 'songNote'), done = evs.find(e => e.type === 'songDone');
  check(ask && note, 'no songAsk / songNote: ' + types(evs));
  check(done.auto === true, 'songDone without a touch is not auto: ' + JSON.stringify(done));
  await checkCymbal(page, evs);
  const dt = note._t - ask._t;   // world seconds (a slow headless frame rate stretches wall time: dt is capped per frame)
  const sw = await page.evaluate(() => CP.CONFIG.songWait);
  check(dt > sw - 0.2 && dt < sw + 0.3, `auto cascade ${dt.toFixed(2)} s (world) after songAsk (want CONFIG.songWait ${sw} s)`);
};
T.nunu_repeat = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 11 });
  await page.waitForTimeout(3400);   // a Nunu tap repeats only after the prompt had its 3 s
  const prompt = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  const v0 = await page.evaluate(() => CP.debug.voiceLog.length), n0 = await evLen(page);
  const k = await page.evaluate(() => CP.debug.nunuScreen());
  // tap Nunu's body (the tap box centre); a drum under the finger would win, so make sure there is none
  const onDrum = await page.evaluate(([x, y]) => { const p = window.__qa.toL(x, y); return !!CP.debug.world._drumAt(p.x, p.y); }, [k.x, k.y]);
  check(!onDrum, 'Nunu\'s centre is under a pot');
  await tap(cdp, page, { x: k.x, y: k.y }, 90);
  await page.waitForTimeout(300);
  const evs = await evSince(page, n0);
  const log = await page.evaluate(n => CP.debug.voiceLog.slice(n).map(x => x.text), v0);
  check(evs.some(e => e.type === 'pokeNunu'), 'no pokeNunu on a Nunu tap: ' + types(evs));
  check(log.includes(prompt), 'Nunu tap did not repeat the prompt in voiceLog: ' + JSON.stringify({ prompt, log }));
  check(!evs.some(e => e.type === 'ring' || e.type === 'soft'), 'Nunu tap rang / softed: ' + types(evs));
  check(await page.evaluate(() => CP.debug.world.misses) === 0, 'Nunu tap counted as a miss');
  // tapping the speech bubble also repeats it (and never reaches the canvas)
  const v1 = await page.evaluate(() => CP.debug.voiceLog.length), n1 = await evLen(page);
  await tapEl(page, '#bubble');
  await page.waitForTimeout(300);
  const log2 = await page.evaluate(n => CP.debug.voiceLog.slice(n).map(x => x.text), v1);
  check(log2.includes(prompt), 'bubble tap did not repeat the prompt: ' + JSON.stringify(log2));
  check(!(await evSince(page, n1)).some(e => e.type === 'soft' || e.type === 'ring'), 'bubble tap reached the canvas');
};
T.talk_time_tap = async ({ page, url, d }) => {
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 12 });
  await page.evaluate(() => { CP.debug.setBot(true, 1); CP.debug.setSpeed(8); });
  // switch the bot off in the same frame Talk opens (at speed 8 on a busy box it would otherwise answer first)
  await page.waitForFunction(() => { if (CP.debug.world.state === 'talk') { CP.debug.setBot(false); CP.debug.setSpeed(1); return true; } return false; }, null, { timeout: 120000, polling: 'raf' });
  await page.evaluate(() => { CP.debug.setBot(false); CP.debug.setSpeed(1); });
  await page.waitForTimeout(700);
  const t = await page.evaluate(() => ({ answered: CP.debug.world.talkAnswered, answer: CP.debug.world.talk.answer, n: document.querySelectorAll('#talkChoices button').length, mode: CP.debug.mode, q: document.getElementById('talkQ').textContent }));
  check(!t.answered, 'bot answered Talk before the test could');
  check(t.mode === 'talk' && await visible(page, 'scrTalk'), 'Talk screen not shown: ' + t.mode);
  check(t.n >= 2 && t.n <= 3, 'Talk choices: ' + t.n);
  check(t.q && !RAW.test(t.q), 'Talk question text: ' + t.q);
  await shot(page, d, '7-talk');
  const s0 = await page.evaluate(() => ({ r: CP.debug.stats.talkRight, st: CP.debug.world.stars }));
  await tapEl(page, `#talkChoices button[data-id="${t.answer}"]`);
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ right: CP.debug.stats.talkRight, st: CP.debug.world.stars, cls: document.querySelector('#talkChoices .right') ? 1 : 0 }));
  check(r.right === s0.r + 1 && r.cls && r.st === s0.st + 1, 'tap on the right Talk answer not counted: ' + JSON.stringify(r));
  await page.waitForFunction(() => CP.debug.world.state !== 'talk', null, { timeout: 20000 });
  await page.waitForFunction(() => CP.debug.mode === 'play' && CP.debug.world.state === 'round', null, { timeout: 20000 });
  check(!(await visible(page, 'scrTalk')), 'Talk screen still shown after the answer');
};
T.pause_resume = async ({ page, url }) => {
  await setupRound(page, url);
  await tapEl(page, '#btnPause');
  await page.waitForTimeout(200);
  check(await page.evaluate(() => CP.debug.mode) === 'paused' && await visible(page, 'scrPause'), 'pause did not open');
  const t0 = await page.evaluate(() => CP.debug.world.time);
  await page.waitForTimeout(700);
  const t1 = await page.evaluate(() => CP.debug.world.time);
  check(t1 === t0, 'world kept running while paused');
  const L0 = await saidLen(page);
  await tapEl(page, '#btnResume');
  await page.waitForFunction(n => window.__said.length > n, L0, { timeout: 4000 }).catch(() => {});   // main repeats it 0.3 s after resume
  await page.waitForTimeout(200);
  const s = await page.evaluate(n => ({ mode: CP.debug.mode, t: CP.debug.world.time, said: window.__said.slice(n).map(x => x.text), bubble: document.getElementById('bubbleText').textContent }), L0);
  check(s.mode === 'play' && s.t > t1, 'resume did not continue: ' + JSON.stringify(s));
  check(!(await visible(page, 'scrPause')), 'pause screen still shown');
  check(s.said.includes(s.bubble), 'prompt not repeated after resume: ' + JSON.stringify(s.said));
};
T.visibility_pause = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 13 });
  const i = await info(page);
  const p = await page.evaluate(() => window.__qa.softPoint(null));
  // a finger is down on empty sky when the page is hidden
  await touchStart(cdp, [tp(p.x, p.y)]);
  await page.waitForTimeout(80);
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'hidden' }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(200);
  let s = await page.evaluate(() => ({ mode: CP.debug.mode, g: !!CP.debug.world._g, down: CP.debug.world.finger.down }));
  check(s.mode === 'paused', 'hidden page did not pause: ' + s.mode);
  check(!s.g && !s.down, 'the gesture was not cancelled when hidden: ' + JSON.stringify(s));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  const n0 = await evLen(page);
  await touchMove(cdp, [tp(i.at.x, i.at.y)]);
  await touchEnd(cdp);
  await page.waitForTimeout(300);
  s = await page.evaluate(() => ({ mode: CP.debug.mode }));
  const evs = await evSince(page, n0);
  check(s.mode === 'paused' && !evs.some(e => e.type === 'ring'), 'after becoming visible: ' + JSON.stringify(s) + ' ' + types(evs));
  check(await visible(page, 'scrPause'), 'pause screen not shown after returning');
  await tapEl(page, '#btnResume');
  await page.waitForTimeout(400);
  check(await page.evaluate(() => CP.debug.mode) === 'play', 'resume after visibility pause failed');
  await waitAsk(page);
  const j = await info(page);
  const n1 = await evLen(page);
  await tap(cdp, page, j.at);
  await page.waitForTimeout(300);
  check((await evSince(page, n1)).some(e => e.type === 'right'), 'tap after visibility pause did not ring right');
};
T.rotate_mid_round = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 14, age: 5 });
  const p = await page.evaluate(() => window.__qa.softPoint(false));
  check(p, 'no sky point');
  const n0 = await evLen(page);
  await touchStart(cdp, [tp(p.x, p.y)]);
  await page.waitForTimeout(80);
  await touchMove(cdp, [tp(p.x + 6, p.y + 4)]);
  await page.waitForTimeout(40);
  check(await page.evaluate(() => !!CP.debug.world._g), 'gesture not active before rotating');
  const rot = { width: d.viewport.height, height: d.viewport.width };
  await page.setViewportSize(rot);
  await page.waitForTimeout(500);
  const g1 = await page.evaluate(() => ({ g: !!CP.debug.world._g, W: CP.debug.view().W, H: CP.debug.view().H }));
  // keep moving the same finger straight across every pot of the new layout: nothing may ring / peek
  const pts = await page.evaluate(() => window.__qa.hang().map(c => CP.debug.drumScreen(c.id)));
  for (const c of pts) { await touchMove(cdp, [tp(c.x, c.y)]); await page.waitForTimeout(40); }
  await touchEnd(cdp);
  await page.waitForTimeout(800);
  await shot(page, d, '8-rotated');
  const evs = await evSince(page, n0);
  const out = await page.evaluate(() => window.__qa.outside());
  check(!g1.g, 'gesture not cancelled by the rotation: ' + JSON.stringify(g1));
  check(!evs.some(e => e.type === 'ring' || e.type === 'right' || e.type === 'wrong' || e.type === 'peekTap'), 'the cancelled gesture still touched a pot: ' + types(evs));
  check(out.length === 0, 'outside the screen after rotation: ' + out.join('; '));
  // fingers work in the new orientation
  await waitAsk(page);
  const j = await info(page);
  const n1 = await evLen(page);
  await tap(cdp, page, j.at);
  await page.waitForTimeout(400);
  const ev2 = await evSince(page, n1);
  // and back: the pots stay inside the original screen too
  await page.setViewportSize(d.viewport);
  await page.waitForTimeout(500);
  const out2 = await page.evaluate(() => window.__qa.outside());
  check(ev2.some(e => e.type === 'right' && e.id === j.a), 'tap after rotation: ' + types(ev2));
  check(out2.length === 0, 'outside the screen after rotating back: ' + out2.join('; '));
};
T.rotate_leap = async ({ page, cdp, url, d }) => {
  // a found friend leaps + somersaults, and the screen rotates mid-leap (and back): every body + pot stays on screen in every
  // settled frame, the leap still lands
  await setupRound(page, url, { seed: 15, age: 6 });
  const i = await info(page);
  await page.evaluate(() => { window.__out = []; window.__fresh = 0; const f = () => { const v = CP.debug.view(), fresh = (v.W > v.H) === (innerWidth > innerHeight) && Math.abs(v.cssW - Math.min(innerWidth, innerHeight * v.W / v.H)) < 2;
    if (fresh) window.__fresh++;
    const o = fresh ? window.__qa.outside() : []; if (o.length) window.__out.push(o.join('; ')); window.__raf = requestAnimationFrame(f); }; f(); });
  const n0 = await evLen(page);
  await tap(cdp, page, i.at);
  await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'leap' && e.id === id), [n0, i.a], { timeout: 4000, polling: 'raf' });
  await page.evaluate(() => CP.debug.setSpeed(0.3));   // keep it in the air through the resize
  await page.setViewportSize({ width: d.viewport.height, height: d.viewport.width });
  await page.waitForTimeout(700);
  await shot(page, d, 'c-leap-rotated');
  await page.setViewportSize(d.viewport);
  await page.waitForTimeout(700);
  await page.evaluate(() => CP.debug.setSpeed(1));
  await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'land' && e.id === id), [n0, i.a], { timeout: 6000, polling: 'raf' }).catch(() => {});
  const o = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__out.slice(0, 3); });
  const fresh = await page.evaluate(() => window.__fresh || 0);
  const evs = await evSince(page, n0);
  check(fresh >= 10, 'too few settled frames checked: ' + fresh);
  check(o.length === 0, 'a leaping friend / pot left the screen around a rotation: ' + o.join(' | '));
  check(evs.some(e => e.type === 'land' && e.id === i.a), 'the leap never landed after the rotation: ' + types(evs));
};
T.second_finger_ignored = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 16 });
  const i = await info(page);
  const p = await page.evaluate(() => window.__qa.softPoint(null));
  const n0 = await evLen(page);
  await touchStart(cdp, [tp(p.x, p.y, 1)]);
  await page.waitForTimeout(80);
  await touchStart(cdp, [tp(p.x, p.y, 1), tp(i.at.x, i.at.y, 2)]);   // a second finger lands on the asked drum
  await page.waitForTimeout(80);
  await touchMove(cdp, [tp(p.x, p.y, 1)]);   // finger 2 lifts
  await page.waitForTimeout(60);
  await touchEnd(cdp);
  await page.waitForTimeout(300);
  const evs = await evSince(page, n0);
  check(!evs.some(e => e.type === 'ring' || e.type === 'peekTap'), 'a second finger touched a pot: ' + types(evs));
};
T.language_switch = async ({ page, url, d }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, url + '?mute=1&seed=5&age=4');
  await tapEl(page, '.title-top [data-lang="vi"]');
  await page.waitForTimeout(200);
  let s = await page.evaluate(() => ({ html: document.documentElement.lang, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, play: document.getElementById('btnPlay').getAttribute('aria-label'), age: document.getElementById('titleAge').textContent, title: document.title, saved: CP.debug.getState().settings.lang }));
  check(s.html === 'vi' && /Chơi Ú\sÒa Ở Trại/.test(s.logo) && /Voi Nunu/.test(s.logo) && s.play === 'Chơi' && s.saved === 'vi', 'VI not applied on title: ' + JSON.stringify(s));
  check(/Voi Nunu|Ú Òa Ở Trại/.test(s.title), 'VI document title: ' + s.title);
  await shot(page, d, 'a-title-vi');
  await tapEl(page, '#btnPlay');
  await page.evaluate(() => window.__qa.hook());
  await page.evaluate(() => { const w = CP.debug.world; w.levels[0] = 'colors'; w.startLevel(0); });
  await waitAsk(page);
  await shot(page, d, 'b-vi-round');
  const vb = await page.evaluate(() => ({ bubble: document.getElementById('bubbleText').textContent, last: window.__asks.slice(-1)[0], said: window.__said.slice(-4) }));
  check(VI_CHARS.test(vb.bubble) && /chuột chũi|mũ|bé/i.test(vb.bubble), 'bubble not Vietnamese / not a mole-in-a-hat prompt: ' + vb.bubble);
  check(vb.last && vb.last.lang === 'vi', 'ask built in ' + (vb.last && vb.last.lang));
  check(vb.said.some(x => x.text === vb.bubble), 'the VI prompt was not sent to the voice: ' + JSON.stringify(vb.said));
  // back to English through pause → home
  await tapEl(page, '#btnPause');
  await page.waitForFunction(() => CP.debug.mode === 'paused');
  check(await page.evaluate(() => document.querySelector('#scrPause h2').textContent) !== 'Paused', 'pause title not translated');
  await tapEl(page, '#btnHome');
  await page.waitForFunction(() => CP.debug.mode === 'title');
  await tapEl(page, '.title-top [data-lang="en"]');
  await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ html: document.documentElement.lang, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, play: document.getElementById('btnPlay').getAttribute('aria-label'), saved: CP.debug.getState().settings.lang }));
  check(s.html === 'en' && /Nunu/.test(s.logo) && /Camp Peekaboo/.test(s.logo) && s.play === 'Play' && s.saved === 'en', 'EN not restored: ' + JSON.stringify(s));
  check(/Camp Peekaboo/.test(await page.title()), 'EN document title: ' + await page.title());
  await tapEl(page, '#btnPlay');
  await waitAsk(page, 25000);
  const eb = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  check(!VI_CHARS.test(eb) && eb.length > 3 && /mole|hat|who|find|tap|where/i.test(eb), 'bubble not English after switching back: ' + eb);
  const all = await page.evaluate(() => window.__said.map(x => x.text).concat(CP.debug.voiceLog.map(x => x.text), [document.getElementById('bubbleText').textContent]));
  const banned = all.filter(t => BANNED.test(t));
  check(banned.length === 0, 'ice-band leftovers spoken: ' + JSON.stringify(banned.slice(0, 4)));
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
  // the real hold time in the page (CDP + a busy page can stretch a 1.2 s wait past 2 s): record pointerdown → up
  await page.evaluate(() => { const g = document.getElementById('btnParents'); window.__hold = []; g.addEventListener('pointerdown', () => window.__hold.push(performance.now()), true); g.addEventListener('pointerup', () => window.__hold.push(performance.now()), true); });
  for (let k = 0; k < 3; k++) {
    await page.evaluate(() => { window.__hold = []; });
    await tap(cdp, page, c, 1200 - k * 300);
    await page.waitForTimeout(300);
    const held = await page.evaluate(() => window.__hold.length >= 2 ? window.__hold[1] - window.__hold[0] : -1);
    const open = await visible(page, 'scrSettings');
    if (held >= 1950) { if (open) { await tapEl(page, '#btnSettingsDone'); await page.waitForTimeout(200); } continue; }   // inconclusive: retry shorter
    check(!open, `a ${Math.round(held)} ms hold opened settings`);
    break;
  }
  // a hold that slides off the gear must not open it either
  await touchStart(cdp, [tp(c.x, c.y)]); await page.waitForTimeout(300);
  await touchMove(cdp, [tp(c.x - 160, c.y + 200)]); await page.waitForTimeout(2000); await touchEnd(cdp);
  await page.waitForTimeout(300);
  const slid = await visible(page, 'scrSettings');
  if (slid) { await tapEl(page, '#btnSettingsDone'); await page.waitForTimeout(200); }
  check(!slid, 'a hold that slid off the gear opened settings');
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
  for (const id of ['optMusic', 'optSfx']) await page.evaluate(i => { const e = document.getElementById(i); e.checked = false; e.dispatchEvent(new Event('change', { bubbles: true })); }, id);
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '40'; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
  await tapEl(page, '#btnSettingsDone');
  await page.waitForTimeout(200);
  check(await visible(page, 'scrTitle'), 'Done did not return to the title');
  const keys = await page.evaluate(() => Object.keys(localStorage));
  check(keys.includes('cp:settings') && keys.every(k => k.startsWith('cp:')), 'storage keys not under cp: — ' + keys.join(','));
  await gotoTitle(page, url + '?mute=1');
  let s = await page.evaluate(() => ({ st: CP.debug.getState().settings, age: document.getElementById('titleAge').textContent, html: document.documentElement.lang, vol: document.getElementById('optVolume').value, music: document.getElementById('optMusic').checked, sfx: document.getElementById('optSfx').checked, name: document.getElementById('inpName').value }));
  check(s.st.age === 6 && s.st.lang === 'vi' && s.st.name === 'Mầm' && Math.abs(s.st.volume - 0.4) < 1e-6 && s.st.music === false && s.st.sfx === false, 'settings not kept across reload: ' + JSON.stringify(s.st));
  check(/6/.test(s.age) && s.html === 'vi' && s.vol === '40' && !s.music && !s.sfx && s.name === 'Mầm', 'reloaded UI does not show the saved settings: ' + JSON.stringify(s));
  // the name reaches the lines ({child})
  check(await page.evaluate(() => { for (let k = 0; k < 60; k++) if (/Mầm/.test(CP.I18N.t('vi', 'great', {}))) return true; return false; }), 'child name never used by t("great")');
  // URL flags are session-only: they apply but are never saved — even when a setting is changed while they are active
  await gotoTitle(page, url + '?mute=1&age=3&lang=en&speed=2&seed=4');
  s = await page.evaluate(() => ({ age: document.getElementById('titleAge').textContent, html: document.documentElement.lang, wage: CP.debug.world.age }));
  check(/3/.test(s.age) && s.html === 'en', 'URL flags not applied: ' + JSON.stringify(s));
  await tap(cdp, page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 2300);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '55'; v.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.fill('#inpName', 'Mam');
  await tapEl(page, '#btnSettingsDone');
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => CP.debug.world.state === 'intro' || CP.debug.world.state === 'round', null, { timeout: 15000 });
  const playAge = await page.evaluate(() => CP.debug.world.age);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('cp:settings')));
  check(playAge === 3, '?age=3 not played: ' + playAge);
  check(stored.age === 6 && stored.lang === 'vi' && stored.speed === undefined && stored.mute === undefined, 'URL flags leaked into saved settings: ' + JSON.stringify(stored));
  check(Math.abs(stored.volume - 0.55) < 1e-6 && stored.name === 'Mam', 'settings changed under URL flags not saved: ' + JSON.stringify(stored));
  await gotoTitle(page, url + '?mute=1');
  s = await page.evaluate(() => ({ st: CP.debug.getState().settings, html: document.documentElement.lang, age: document.getElementById('titleAge').textContent, speed: CP.debug.getState().speed }));
  check(s.st.age === 6 && s.html === 'vi' && /6/.test(s.age) && s.speed === 1, 'flags stuck after reload without them: ' + JSON.stringify(s));
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
};
T.audio_chain_volume = async ({ page, url }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, url + '?seed=3&novoice=1');
  await tapEl(page, '#btnPlay');   // the unlock gesture
  await page.waitForTimeout(400);
  let a = await page.evaluate(() => { const A = CP.debug.audio(); return A.ctx ? { state: A.ctx.state, master: A.master.gain.value, user: A.user.gain.value, thr: A.comp && A.comp.threshold.value, ratio: A.comp && A.comp.ratio.value, sfx: A.sfx.gain.value, vol: A.volume, chain: !!(A.master && A.comp && A.user && A.sfx && A.music && A.amb) } : null; });
  check(a && a.chain, 'audio chain missing: ' + JSON.stringify(a));
  check(a.thr <= -12 && a.ratio >= 2, 'compressor not set: ' + JSON.stringify(a));
  check(Math.abs(a.user - 1.6) < 0.05 && Math.abs(a.master - 1) < 0.05, 'loud makeup gain not applied: ' + JSON.stringify(a));
  await page.waitForFunction(() => CP.debug.world.state === 'round', null, { timeout: 15000 });
  await tapEl(page, '#btnPause');
  await page.waitForTimeout(200);
  for (let k = 0; k < 3; k++) { await tapEl(page, '#btnVolDown'); await page.waitForTimeout(120); }
  await page.waitForTimeout(400);
  a = await page.evaluate(() => ({ user: CP.debug.audio().user.gain.value, vol: CP.debug.getState().settings.volume, label: document.getElementById('volLevel').textContent, stored: JSON.parse(localStorage.getItem('cp:settings') || '{}').volume }));
  check(Math.abs(a.vol - 0.7) < 1e-6 && Math.abs(a.stored - 0.7) < 1e-6 && a.label === '70%', 'pause − did not set / save 70 %: ' + JSON.stringify(a));
  check(Math.abs(a.user - 0.7 * 1.6) < 0.08, 'user gain does not follow the volume: ' + JSON.stringify(a));
  // the settings slider: 30 % → user gain 0.48, saved
  await tapEl(page, '#btnHome');
  await page.waitForFunction(() => CP.debug.mode === 'title');
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '30'; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  a = await page.evaluate(() => ({ user: CP.debug.audio().user.gain.value, stored: JSON.parse(localStorage.getItem('cp:settings') || '{}').volume }));
  check(Math.abs(a.stored - 0.3) < 1e-6 && Math.abs(a.user - 0.48) < 0.06, 'slider 30 %: ' + JSON.stringify(a));
  await gotoTitle(page, url + '?seed=3&novoice=1');
  await tapEl(page, '#btnPlay');
  await page.waitForTimeout(500);
  a = await page.evaluate(() => ({ user: CP.debug.audio().user.gain.value, vol: CP.debug.getState().settings.volume, slider: document.getElementById('optVolume').value }));
  check(Math.abs(a.vol - 0.3) < 1e-6 && Math.abs(a.user - 0.48) < 0.06 && a.slider === '30', 'volume not restored after reload: ' + JSON.stringify(a));
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
};
T.release_over_hud = async ({ page, cdp, url }) => {
  // a swipe that ends over the pause button must not pause (the finger is captured by the canvas)
  await setupRound(page, url, { seed: 18 });
  const i = await info(page);
  const pb = await page.locator('#btnPause').boundingBox();
  const n0 = await evLen(page);
  await swipe(cdp, page, i.at, { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2 }, { n: 12, ms: 300 });
  await page.waitForTimeout(400);
  const evs = await evSince(page, n0);
  check(evs.some(e => e.type === 'right'), 'swipe from the asked friend: ' + types(evs));
  check(await page.evaluate(() => CP.debug.mode) === 'play', 'releasing a swipe over the pause button paused the game');
  // and a tap on the HUD never reaches the canvas
  const n1 = await evLen(page);
  const hb = await page.locator('#hudStars').boundingBox();
  await tap(cdp, page, { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 });
  await page.waitForTimeout(200);
  check(!(await evSince(page, n1)).some(e => e.type === 'soft' || e.type === 'ring'), 'a HUD tap reached the canvas');
};
T.url_age_shown = async ({ page, url }) => {
  const bad = [];
  for (const [q, want] of [['2', 3], ['4.5', 5], ['9', 7]]) {
    await gotoTitle(page, `${url}?mute=1&age=${q}`);
    const s = await page.evaluate(() => ({ title: document.getElementById('titleAge').textContent }));
    await page.evaluate(() => { CP.debug.startGame(); });
    const played = await page.evaluate(() => CP.debug.world.age);
    const shown = (s.title.match(/[\d.]+\+?/) || [''])[0];
    if (played !== want || shown.replace('+', '') !== String(want)) bad.push(`?age=${q}: plays ${played}, title shows "${s.title.trim()}"`);
  }
  check(bad.length === 0, 'the title age differs from the age played: ' + bad.join('; '));
};
T.animal_prompt = async ({ page, cdp, url, d }) => {
  // "Who says hoo-hoo? … owl!" / "Ai kêu cú cú? … con cú" — find an owl ask (seeded), check the bubble + voice, tap it (right line
  // "Hoo-hoo! The owl!" / "Cú cú! Con cú!")
  const LANGS = [['en', /hoo-hoo/i, /owl/i], ['vi', /cú cú/i, /con cú/i]];
  for (const [lang, snd, nm] of LANGS) {
    let found = null; const tried = [];
    for (let seed = 30; seed < 60 && !found; seed++) {
      await setupRound(page, url, { topic: 'animals', age: 4, seed, lang });
      for (let k = 0; k < 5; k++) {
        const a = await page.evaluate(() => { const w = CP.debug.world, an = CP.debug.answer(); const c = an && an.drum != null && !an.wait ? w.drumById(an.drum) : null; return c ? { id: c.id, animal: c.thing.animal, bubble: document.getElementById('bubbleText').textContent, at: CP.debug.drumScreen(c.id) } : null; });
        if (!a) break;
        tried.push(a.animal);
        if (a.animal === 'owl') { found = a; break; }
        await tap(cdp, page, a.at); await page.waitForTimeout(300);
        if (await page.evaluate(() => CP.debug.world.state !== 'round')) break;
        try { await waitAsk(page, 8000); } catch (e) { break; }
      }
    }
    check(found, `[${lang}] no owl asked in 30 seeds: ` + tried.join(','));
    const log0 = await page.evaluate(() => CP.debug.voiceLog.slice(-6).map(x => x.text));
    check(snd.test(found.bubble) && nm.test(found.bubble), `[${lang}] the owl prompt does not name the sound + the cow: ` + found.bubble);
    check(log0.includes(found.bubble), `[${lang}] the owl prompt is not in the voice log: ` + JSON.stringify({ bubble: found.bubble, log0 }));
    console.log(`      animal_prompt ${d.name} [${lang}]: "${found.bubble}"`);
    const v1 = await page.evaluate(() => CP.debug.voiceLog.length), n0 = await evLen(page);
    await tap(cdp, page, found.at);
    await page.waitForTimeout(600);
    const evs = await evSince(page, n0);
    const log = await page.evaluate(n => CP.debug.voiceLog.slice(n).map(x => x.text), v1);
    check(evs.some(e => e.type === 'right' && e.id === found.id), `[${lang}] tap on the owl: ` + types(evs));
    check(log.some(t => snd.test(t) && (nm.test(t) || /\bcú\b/i.test(t))), `[${lang}] no "Hoo-hoo! The owl!" right line: ` + JSON.stringify(log));
  }
};
T.surprise_lamb = async (ctx) => surpriseTest(ctx, 'lamb', 0);
T.surprise_bird = async (ctx) => surpriseTest(ctx, 'bird', 2);
T.surprise_fireflies = async (ctx) => surpriseTest(ctx, 'fireflies', 1);
T.surprise_winter = async (ctx) => surpriseTest(ctx, 'bird', 3);
T.fireflies_summer_only = async ({ page, url }) => {
  // DESIGN §0.2: fireflies are the summer chapter's (chapter 2, level 1) surprise only; every other chapter → chipmunk / bluebird
  await setupRound(page, url, { seed: 31, level: 0 });
  const r = await page.evaluate(() => { const w = CP.debug.world, out = [];
    for (let lv = 0; lv < 4; lv++) for (let off = 0; off < 2; off++) { w.level = lv; w._surpriseOff = off; out.push({ lv, off, t: w._surpriseType() }); }
    return out; });
  const bad = r.filter(x => (x.lv === 1) !== (x.t === 'fireflies') || !['lamb', 'bird', 'fireflies'].includes(x.t));
  check(bad.length === 0, 'surprise types by chapter: ' + JSON.stringify(r));
};
async function surpriseTest({ page, cdp, url, d }, kind, level) {
  // chapter `level`, the surprise forced into round 1: chipmunk (lamb) / bluebird (bird) / fireflies (summer, level 1)
  const off = ((kind === 'bird' ? 1 : 0) - level % 2 + 2) % 2;   // (level + off) % 2 → 0 chipmunk, 1 bluebird
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 17 + level, level, prep: `w._surpriseRound = 1; w._surpriseOff = ${off};` });
  await botToNextRound(page);
  const sp = await page.evaluate(() => CP.debug.world.surprise);
  check(sp === kind, 'surprise of round 1: ' + sp);
  const fn = { lamb: 'lambScreen', bird: 'birdScreen', fireflies: 'fireflyScreen' }[kind];
  await page.evaluate(() => CP.debug.setSpeed(3));
  // ages ≤ 4: the surprise waits for the first find (playtest P1) — find the asked friend once
  await page.waitForFunction(() => {
    const w = CP.debug.world; if (!w._surpPend) return true;
    const a = CP.debug.answer(); if (!a || !a.drum || a.wait || !w.interactive) return false;
    const c = w.drumById(a.drum); if (!c) return false;
    w.pointerDown(c.hx, c.hy); w.pointerUp(); return !w._surpPend;
  }, null, { timeout: 20000, polling: 100 });
  await page.waitForFunction(f => !!CP.debug[f](), fn, { timeout: 20000, polling: 'raf' });
  await page.evaluate(() => CP.debug.setSpeed(1));
  await page.waitForTimeout(kind === 'fireflies' ? 400 : 200);
  // never blocks a pot: every hit centre still finds its friend, and the surprise circle is clear of the hit centres
  const chk = await page.evaluate(f => {
    const w = CP.debug.world, s = CP.debug[f](), bad = [];
    for (const c of w.drums.filter(c => c.state === 'stand')) {
      if (w._drumAt(c.hx, c.hy) !== c) bad.push('pot ' + c.id + ' not hit at its hit centre');
      const sc = CP.debug.toScreen(c.hx, c.hy);
      if (Math.hypot(sc.x - s.x, sc.y - s.y) < s.r) bad.push('pot ' + c.id + ' hit centre inside the ' + f + ' circle');
    }
    const el = document.elementFromPoint(s.x, s.y);
    if (!el || el.id !== 'game') bad.push('surprise under DOM ' + (el && (el.id || el.className)));
    if (s.x < 0 || s.y < 0 || s.x > innerWidth || s.y > innerHeight) bad.push('surprise off screen');
    return { s, bad };
  }, fn);
  check(chk.bad.length === 0, kind + ': ' + chk.bad.join('; '));
  const env = await page.evaluate(() => CP.debug.weather.ambient.env);
  check(env === MOODS[level], `${kind}: chapter ${level + 1} env ${env} (want ${MOODS[level]})`);
  const want = { lamb: [/chipmunk/i, /sóc chuột/i], bird: [/bluebird/i, /chim xanh/i], fireflies: [/firefl/i, /đom đóm/i] }[kind];
  const tab = await page.evaluate(k => ['en', 'vi'].map(l => [].concat(CP.I18N.raw(l, 'surprise.' + k) || [])), kind);
  check(tab[0].length && tab[0].every(t => want[0].test(t)) && tab[1].length && tab[1].every(t => want[1].test(t)), `${kind}: surprise.${kind} lines do not name the camp friend: ` + JSON.stringify(tab));
  const sl = await page.evaluate(() => CP.debug.voiceLog.slice(-8).map(x => x.text));
  check(!sl.some(t => BANNED.test(t)), `${kind}: ice-band leftovers spoken: ` + JSON.stringify(sl));
  await shot(page, d, '9-' + kind);
  const tapEv = { lamb: 'lambTap', bird: 'birdTap', fireflies: 'fireflyTap' }[kind];
  const s2 = await page.evaluate(f => CP.debug[f](), fn);   // fresh position (it moves)
  check(s2, kind + ' no longer tappable');
  const n0 = await evLen(page);
  await tap(cdp, page, s2, 60);
  await page.waitForTimeout(300);
  let evs = await evSince(page, n0);
  check(evs.some(e => e.type === tapEv), `tap on the ${kind} gave no ${tapEv}: ` + types(evs));
  check(!evs.some(e => e.type === 'ring' || e.type === 'wrong' || e.type === 'peekTap'), `${kind} tap touched a pot: ` + types(evs));
  check(await page.evaluate(() => CP.debug.world.misses) === 0, kind + ' tap counted as a miss');
  // the chipmunk sits up and puffs its cheeks (state 'cheeks', sit → 1, cheeks → 1, then back to its walk / sniff); the
  // bluebird sings (sing 1, singT > 0); a tapped firefly zips off (state 'zip')
  if (kind === 'lamb') {
    const g0 = await page.evaluate(() => { const g = CP.debug.world.lamb; return g && { state: g.state, tapped: g.tapped }; });
    check(g0 && g0.state === 'cheeks' && g0.tapped, 'chipmunk after a tap: ' + JSON.stringify(g0));
    let mx = { sit: 0, cheeks: 0 };
    for (let k = 0; k < 12; k++) { const g = await page.evaluate(() => { const g = CP.debug.world.lamb; return g && { sit: g.sit, cheeks: g.cheeks, state: g.state }; }); if (g) { mx.sit = Math.max(mx.sit, g.sit); mx.cheeks = Math.max(mx.cheeks, g.cheeks); if (k === 3) await shot(page, d, '9-lamb-cheeks'); } await page.waitForTimeout(100); }
    check(mx.sit > 0.9 && mx.cheeks > 0.9, 'chipmunk did not sit up / puff its cheeks: ' + JSON.stringify(mx));
    await page.waitForTimeout(800);
    const g2 = await page.evaluate(() => { const g = CP.debug.world.lamb; return g ? g.state : 'gone'; });
    check(g2 !== 'cheeks', 'chipmunk stuck in the cheeks pose: ' + g2);
  }
  if (kind === 'bird') {
    const b = await page.evaluate(() => { const b = CP.debug.world.bird; return b && { sing: b.sing, singT: b.singT, state: b.state }; });
    check(b && b.sing > 0 && b.singT > 0, 'bluebird does not sing after a tap: ' + JSON.stringify(b));
    const bt = evs.find(e => e.type === 'birdTap');
    check(bt && Number.isFinite(bt.note), 'birdTap without a note: ' + JSON.stringify(bt));
  }
  if (kind === 'fireflies') {
    const z = await page.evaluate(() => CP.debug.world.fireflies.filter(f => f.tapped).map(f => f.state));
    check(z.length >= 1 && z.every(x => x === 'zip'), 'tapped firefly state: ' + JSON.stringify(z));
  }
  await waitAsk(page);
  const i = await info(page);
  const n1 = await evLen(page);
  await tap(cdp, page, i.at);
  await page.waitForTimeout(300);
  evs = await evSince(page, n1);
  check(evs.some(e => e.type === 'right' && e.id === i.a), 'asked friend during the ' + kind + ': ' + types(evs));
}
T.weather_chapters = async ({ page, url, d }) => {
  // chapters 1..4 → spring → summer → autumn → winter, all outdoors in daylight (DESIGN §0.7 / §0.8): no rain / rainbow, no
  // moon / stars, sun up; autumn = the windiest (gusts); winter = snow 1 (only winter); particles per season; every season's
  // far / mid / ground env image loaded (no 404, CP.Assets.missing empty)
  await setupRound(page, url, { seed: 24, level: 0 });
  const got = [];
  const wantParts = { spring: ['petal', 'butterfly'], summer: ['mote', 'butterfly'], autumn: ['leaf'], winter: ['flake'] };
  const winds = [];
  for (let lv = 0; lv < 4; lv++) {
    if (lv > 0) await page.evaluate(l => { const w = CP.debug.world; w.levels[l] = 'colors'; w.startLevel(l); }, lv);
    await page.evaluate(() => CP.debug.setSpeed(4));
    await page.waitForFunction(m => { const a = CP.debug.weather.ambient; return a.env === m && a.envMix >= 0.999; }, MOODS[lv], { timeout: 20000, polling: 'raf' }).catch(() => {});
    await page.waitForTimeout(1500);
    const smp = [];
    for (let k = 0; k < 14; k++) {
      smp.push(await page.evaluate(() => { const W = CP.debug.weather, a = W.ambient, ps = W.particles || []; const cnt = {}; ps.forEach(p => { cnt[p.sprite || p.type] = (cnt[p.sprite || p.type] || 0) + 1; });
        return { env: a.env, mix: a.envMix, wind: a.wind, snow: a.snow, rain: a.rain || 0, rb: a.rainbowA || 0, moonA: a.moonA, starsA: a.starsA, sunA: a.sunA, night: a.night, cnt, n: ps.length, mood: CP.debug.getState().weather }; }));
      await page.waitForTimeout(150);
    }
    await page.evaluate(() => CP.debug.setSpeed(1));
    const last = smp[smp.length - 1], maxW = Math.max(...smp.map(x => Math.abs(x.wind)));
    winds.push(maxW);
    const types_ = Object.keys(smp.reduce((o, x) => Object.assign(o, x.cnt), {}));
    got.push({ env: last.env, wind: +maxW.toFixed(3), snow: last.snow, sun: +last.sunA.toFixed(2), parts: types_.join('/'), n: last.n });
    check(last.env === MOODS[lv] && last.mood === MOODS[lv], `chapter ${lv + 1}: ambient.env ${last.env} / state.weather ${last.mood} (want ${MOODS[lv]})`);
    check(smp.every(x => x.rain === 0 && x.rb === 0), `chapter ${lv + 1}: rain / rainbow: ` + JSON.stringify(last));
    check(smp.every(x => !x.moonA && !x.starsA && !x.night && x.sunA > 0.3), `chapter ${lv + 1}: not daylight (moon / stars / night / no sun): ` + JSON.stringify(last));
    check(lv === 3 ? last.snow > 0.95 : last.snow === 0, `chapter ${lv + 1}: ambient.snow ${last.snow}`);
    check(lv === 3 || !types_.includes('flake'), `chapter ${lv + 1}: snowflakes outside winter: ` + types_.join(','));
    check(lv === 2 || !types_.includes('leaf'), `chapter ${lv + 1}: autumn leaves outside autumn: ` + types_.join(','));
    check(!types_.some(t => ['drop', 'splash', 'mist'].includes(t)), `chapter ${lv + 1}: rain / steam particles: ` + types_.join(','));
    check(last.n <= 120, `chapter ${lv + 1}: ${last.n} particles (cap 120)`);
    const miss = wantParts[MOODS[lv]].filter(t => !types_.includes(t));
    check(miss.length === 0, `chapter ${lv + 1} (${MOODS[lv]}): no ${miss.join(', ')} particles (got ${types_.join(',')})`);
    const ea = await page.evaluate(m => ({ missing: CP.Assets.missing.slice(), bad: ['far', 'mid', 'ground'].map(l => l + '_' + m).filter(n => !CP.Assets.has(n) || !(CP.Assets.images[n] && CP.Assets.images[n].naturalWidth > 0)) }), MOODS[lv]);
    check(ea.missing.length === 0 && ea.bad.length === 0, `chapter ${lv + 1} (${MOODS[lv]}): env assets not loaded: ` + JSON.stringify(ea));
    await shot(page, d, 'w' + lv + '-' + MOODS[lv]);
  }
  check(winds[2] > winds[0] && winds[2] > winds[1] && winds[2] > winds[3] && winds[2] >= 0.4, 'autumn is not the windiest season: ' + winds.map(w => w.toFixed(2)).join('/'));
  console.log(`      weather_chapters ${d.name}: ` + JSON.stringify(got));
};

const CORE = ['boot_title', 'tap_right', 'tap_wrong', 'wrong_giggle_duck', 'peek_tap_hidden', 'wait_answer', 'hidden_cap_and_ask', 'swipe_from_right',
  'rim_tap', 'tap_sky_soft', 'song_tap', 'song_swipe', 'cymbal_tap', 'rotate_mid_round', 'rotate_leap', 'surprise_lamb', 'surprise_bird', 'surprise_fireflies', 'surprise_winter', 'fireflies_summer_only'];
const EXTRA = ['two_misses_hint', 'hint_hidden_target', 'assist_young', 'count_dots', 'animal_prompt', 'song_band_press', 'song_auto', 'nunu_repeat', 'talk_time_tap',
  'pause_resume', 'visibility_pause', 'second_finger_ignored', 'language_switch', 'parent_gate', 'settings_persist', 'audio_chain_volume', 'release_over_hud',
  'url_age_shown', 'weather_chapters'];

async function runDevice(browser, url, d) {
  const errors = [];
  const { ctx, page, cdp } = await newPage(browser, d, errors);
  let list = CORE.concat(d.extra ? EXTRA : []);
  if (process.env.TESTS) { const want = process.env.TESTS.split(','); list = CORE.concat(EXTRA).filter(t => want.includes(t)); }
  for (const name of list) {
    const e0 = errors.length;
    try {
      await T[name]({ page, cdp, url, d, errors });
      const errs = errors.slice(e0);
      record(d.name, name, errs.length === 0, errs.length ? 'console/page errors: ' + errs.slice(0, 3).join(' | ') : '');
    } catch (e) {
      await shot(page, d, 'fail-' + name);
      let st = ''; try { st = JSON.stringify(await page.evaluate(() => { const s = CP.debug.getState(); return { mode: s.mode, state: s.state, phase: s.phase, topic: s.topic, round: s.round, step: s.step, drums: s.drums.map(c => c.id + (c.done ? '*' : '') + ':' + (CP.debug.world.drumById(c.id) || {}).pk), W: s.W, H: s.H }; })); } catch (x) { /* ignore */ }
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
    await page.goto(`${url}?bot=1&speed=${BOT_SPEED}&autostart=1&mute=1&age=${r.age}&lang=${r.lang}&seed=${20 + r.age}`);
    // the chapter moods of a real session: record every distinct weather.ambient.env (morning → noon → sunset → night)
    await page.waitForFunction(() => window.CP && CP.debug && CP.debug.weather && CP.debug.weather.ambient && CP.debug.world, null, { timeout: 30000, polling: 50 });
    await page.evaluate(() => { window.__qa.hook(); window.__qa.capSampler(); window.__ffBad = []; window.__ffLv = []; window.__upd.push(w => { const live = (w.fireflies || []).some(f => f.state !== 'zip'); if (live && w.level !== 1 && window.__ffBad.length < 5) window.__ffBad.push('level ' + w.level + ' round ' + w.round); if (live && !window.__ffLv.includes(w.level)) window.__ffLv.push(w.level); }); window.__envs = []; const f = () => { const a = CP.debug.weather.ambient, e = a && a.envMix >= 0.999 ? a.env : null; if (e && window.__envs[window.__envs.length - 1] !== e) window.__envs.push(e); if (CP.debug.mode !== 'done') requestAnimationFrame(f); }; f(); });
    await page.waitForFunction(() => window.CP && CP.debug && CP.debug.mode === 'done', null, { timeout: 600000, polling: 500 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `bot-age${r.age}-${r.lang}-done.png`) });
    const res = await page.evaluate(() => ({ stats: CP.debug.stats, levels: CP.debug.world.levels, age: CP.debug.world.age, asks: window.__asks, said: window.__said.map(x => ({ text: x.text, lang: x.lang })), log: CP.debug.voiceLog.slice(), doneVisible: !document.getElementById('scrDone').classList.contains('hidden'), doneTitle: document.getElementById('doneTitle').textContent, stars: CP.debug.world.stars, cap: window.__cap,
      kinds: [...new Set(window.__ev.filter(e => e.type === 'round').map(e => e.mode))], evTypes: [...new Set(window.__ev.map(e => e.type))] }));
    const s = res.stats;
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    check(res.age === r.age, 'played age ' + res.age);
    const envs = await page.evaluate(() => window.__envs.slice());
    check(/spring,summer,autumn,winter/.test(envs.join(',')), 'chapter season sequence: ' + envs.join(' → '));
    const ff = await page.evaluate(() => ({ bad: window.__ffBad, lv: window.__ffLv, taps: window.__ev.filter(e => e.type === 'fireflyTap').length, sp: window.__ev.filter(e => e.type === 'level').map(e => e.level) }));
    check(ff.bad.length === 0, 'fireflies outside the summer chapter: ' + ff.bad.join('; '));
    check(res.evTypes.includes('cymbal'), 'no triangle (cymbal) in the whole session: ' + res.evTypes.join(','));
    check(res.doneVisible && res.doneTitle && !RAW.test(res.doneTitle) && !BANNED.test(res.doneTitle), 'done screen: ' + JSON.stringify(res.doneTitle));
    check(s.rounds >= 12 && s.correct >= 24 && s.talks >= 4 && s.songs >= 12, 'session too short: ' + JSON.stringify(s));
    check(res.cap.bad.length === 0, 'hidden cap broken in the session: ' + res.cap.bad.slice(0, 3).join('; '));
    check(res.cap.askBad.length === 0, 'the asked friend was not up at an ask: ' + res.cap.askBad.slice(0, 3).join('; '));
    check(!res.evTypes.includes('splash') && !res.evTypes.includes('beatNudge'), 'ice-band events in the session: ' + res.evTypes.join(','));
    const saidSet = new Set(res.said.map(x => x.lang + '|' + x.text));
    const missing = res.asks.filter(a => !saidSet.has(a.lang + '|' + a.text));
    check(res.asks.length >= 24, 'too few prompts built: ' + res.asks.length);
    check(res.asks.every(a => a.lang === r.lang), 'prompts in the wrong language: ' + JSON.stringify(res.asks.filter(a => a.lang !== r.lang).slice(0, 2)));
    check(missing.length === 0, `${missing.length}/${res.asks.length} prompts never reached the voice: ` + JSON.stringify(missing.slice(0, 2)));
    const raw = res.said.filter(x => !x.text || RAW.test(x.text));
    check(raw.length === 0, 'spoken lines with a raw key / {param} / undefined: ' + JSON.stringify(raw.slice(0, 4)));
    const ban = res.said.concat(res.log).filter(x => BANNED.test(x.text));
    check(ban.length === 0, 'ice-band leftovers spoken (penguin / drum / ice / seal / trống / băng …): ' + JSON.stringify(ban.slice(0, 4).map(x => x.text)));
    check(s.rounds > 0 && res.stars > 0, 'no stars after the session: ' + res.stars);
    check(res.log.length > 0 && res.log.every(x => x.lang === r.lang), 'voice log language: ' + JSON.stringify(res.log.filter(x => x.lang !== r.lang).slice(0, 2)));
    const logSet = new Set(res.log.map(x => x.text));
    const tail = res.asks.slice(-10).filter(a => !logSet.has(a.text));
    check(tail.length === 0, 'CP.debug.voiceLog misses recent prompts: ' + JSON.stringify(tail.slice(0, 2)));
    if (r.lang === 'vi') {
      const notVi = res.said.filter(x => !VI_CHARS.test(x.text));
      check(notVi.length / res.said.length < 0.1, 'VI voice has English-looking lines: ' + JSON.stringify(notVi.slice(0, 6).map(x => x.text)));
    } else {
      const bad = res.said.filter(x => VI_CHARS.test(x.text));
      check(bad.length === 0, 'EN voice has Vietnamese lines: ' + JSON.stringify(bad.slice(0, 3)));
    }
    // the done screen's buttons: odd ages "Play again" (a new session starts), even ages "Home" (back to the title)
    const again = r.age % 2 === 1;
    await tapEl(page, again ? '#btnAgain' : '#btnDoneHome');
    await page.waitForTimeout(600);
    const after = await page.evaluate(() => ({ mode: CP.debug.mode, sessions: CP.debug.stats.sessions, st: CP.debug.world.state, title: !document.getElementById('scrTitle').classList.contains('hidden'), stars: document.getElementById('titleStars').textContent }));
    if (again) check(after.mode === 'play' && after.sessions === 2 && after.st !== 'sessionDone', 'Play again did not start a new session: ' + JSON.stringify(after));
    else check(after.mode === 'title' && after.title && +after.stars > 0, 'Home from the done screen: ' + JSON.stringify(after));
    check(errors.length === 0, 'errors: ' + errors.slice(0, 3).join(' | '));
    record(d.name, name, true, '');
    console.log(`      ${name}: ${secs}s, topics ${res.levels.join('/')}, rounds ${s.rounds}, right ${s.correct}, wrong ${s.wrong}, brushes ${s.brushes}, hints ${s.hints}, assists ${s.assists}, parties ${s.songs} (auto ${s.songAuto}), talks ${s.talks}, surprises ${s.lambTaps}/${s.birdTaps}/${s.fireflyTaps}, prompts ${res.asks.length}, voice lines ${res.said.length}, cap samples ${res.cap.n} (max hidden ${res.cap.maxHid}), asks ${res.cap.asks}`);
  } catch (e) {
    let st = ''; try { st = JSON.stringify(await page.evaluate(() => CP.debug.getState())); } catch (x) { /* ignore */ }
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
    for (const d of devs) await runDevice(browser, srv.url, d);
    const bots = process.env.SKIP_BOT || process.env.ONLY || process.env.TESTS ? [] : BOT_RUNS;
    for (let k = 0; k < bots.length; k += BOT_PAR) await Promise.all(bots.slice(k, k + BOT_PAR).map(r => runBot(browser, srv.url, r)));
  } catch (e) { record('-', 'runner', false, String(e && e.stack)); }
  await browser.close(); srv.close();
  const fails = results.filter(r => !r.ok);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ date: new Date().toISOString(), secs: Math.round((Date.now() - t0) / 1000), results }, null, 1));
  console.log(`\n${results.length - fails.length}/${results.length} passed in ${Math.round((Date.now() - t0) / 1000)} s`);
  if (fails.length) { console.log('FAILED:'); fails.forEach(f => console.log(`  ${f.device} ${f.test}: ${f.detail}`)); }
  process.exit(fails.length ? 1 : 0);
})();
