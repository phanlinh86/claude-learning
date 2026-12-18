// Functional QA (Tutu's Mushroom Band — DESIGN §T: drum = mushroom, cushion = mossy stump, lamb = hedgehog, bird = robin,
// fireflies = butterflies, cymbal = watering can, lanterns = bluebells; outdoor rain landing on the lawn) — Playwright, isMobile + hasTouch contexts on iPhone / iPad, portrait + landscape.
// Every tap / swipe is a REAL CDP touch sequence (Input.dispatchTouchEvent → pointer events → TB.Input → World): the bot
// bypasses the input layer, so this suite is the proof that fingers work.
//   node tests/e2e/functional.js                          (all: 4 devices + 10 bot sessions)
//   ONLY=iphone-portrait node tests/e2e/functional.js     (one device, no bot sessions)
//   TESTS=tap_right,song_swipe node tests/e2e/functional.js   (a subset of the per-device tests)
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
// a raw i18n key, an unfilled {param}, or a JS hole in a spoken line
// leftovers of the older forks that must never be shown or spoken (unit i18n_voice ban lists + the kitchen surprises): ice band,
// kitchen band (pot / nồi, frying pan / chảo, kitchen / bếp, cookie / bánh quy, kitten / mèo con, bakery, shelf, chef, Miu), its
// chick / soap bubbles, and drum / boom / trống / bùm as a NOUN in a line (a drum is a mushroom now; "drumming" is fine).
// Allowed: cat / mèo, hen / gà mái, owl / Cú, hedgehog / nhím, bluebells / hoa chuông, butterflies / bươm bướm
const BANNED = /\bbibi\b|\bpuppy\b|\bpenguins?\b|\bseals?\b|\bpuffins?\b|\bwalrus\b|\bpolar\b|\bfloes?\b|\bice\b|\bsnowflakes?\b|\barctic\b|\bdrums?\b|\bbooms?\b|\bpots?\b|\bkitchens?\b|\bfrying pans?\b|\bpans?\b|\bcookies?\b|\bkittens?\b|\bbaker(y|ies|s)?\b|\bshel(f|ves)\b|\bchefs?\b|\bmiu\b|\bchicks?\b|\bsoap\b|\bbubbles?\b|\blids?\b|\brecipe\b|(^|[^\p{L}])(cún|cánh cụt|hải cẩu|trống|bùm|băng|bông tuyết|tuyết|đom đóm|nồi|chảo|bếp|bánh quy|mèo con|gà con|bong bóng|xà phòng)(?=$|[^\p{L}])/iu;
const REQ_ASSETS = ['hedgehog', 'hedgehog_ball', 'robin', 'robin_sing', 'butterfly', 'glint', 'mote', 'leaf', 'petal', 'drop', 'drip', 'splash', 'dust', 'sparkle', 'note', 'sun', 'rainbow', 'cloud_a', 'cloud_b'].concat(...['far', 'mid', 'ground'].map(l => ['sunny', 'breezy', 'rain', 'rainbow'].map(m => l + '_' + m)));
const RAW = /\{|\}|undefined|NaN|\bnull\b|\[object|\b(ui|p|talk|topic|weather|right|wrong|surprise|lamb|bird|firefly|tutu|count|name|idle|session)\.[a-z0-9]/i;

const results = [];
function record(device, test, ok, detail) {
  results.push({ device, test, ok, detail: detail || '' });
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${device.padEnd(16)} ${test}${ok ? '' : '  — ' + detail}`);
}
class Fail extends Error {}
const check = (cond, msg) => { if (!cond) throw new Fail(msg); };

// test-only instrumentation: every prompt the game builds and every line it sends to the voice (uncapped), and a
// page-side helper for finding safe touch points
const INIT = () => {
  window.__asks = []; window.__said = []; window.__ev = [];
  const TB = window.TB = window.TB || {};
  let i18n, voice;
  Object.defineProperty(TB, 'I18N', { configurable: true, get: () => i18n, set: v => {
    i18n = v;
    if (v && v.ask && !v.ask.__wrapped) { const o = v.ask; v.ask = function (lang, key) { const r = o.apply(this, arguments); window.__asks.push({ lang, key, text: r }); return r; }; v.ask.__wrapped = true; }
  } });
  Object.defineProperty(TB, 'Voice', { configurable: true, get: () => voice, set: v => {
    voice = v;
    if (v && v.say && !v.say.__wrapped) { const o = v.say; v.say = function (text, opts) { window.__said.push({ text: String(text), lang: (opts && opts.lang) || v._lang, t: performance.now() }); return o.apply(this, arguments); }; v.say.__wrapped = true; }
  } });
  window.__qa = {
    // full world events (TB.debug.events keeps only type + id): wrap world._emit once per world
    hook() {
      const w = TB.debug.world;
      if (!w || w.__qa) return;
      const o = w._emit; w.__qa = true;
      w._emit = function (e) { const c = {}; for (const k in e) { const v = e[k]; c[k] = (v && typeof v === 'object') ? JSON.parse(JSON.stringify(v)) : v; } c._t = w.time; window.__ev.push(c); return o.call(this, e); };
    },
    v() { return TB.debug.view(); },
    toL(x, y) { const v = TB.debug.view(); return { x: (x - v.left) / v.s, y: (y - v.top) / v.s }; },
    // a CSS-px point on the bare canvas (no DOM above it), clear of every drum + cushion (+ a margin for the hop / tilt),
    // Tutu, the cymbal and the surprises; inBand: inside the drum band (true → soft 'stage') / outside it (false → 'sky') / either
    softPoint(inBand) {
      const w = TB.debug.world, L = w.layout, band = L.band, kb = L.tutuBox, cb = L.cymbalBox;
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
          if (w.drums.some(c => c.state !== 'gone' && (Math.hypot(p.x - c.cx, p.y - c.cy) <= w._hitR(c) + M || inBox(w._cushionBox(c), p.x, p.y, M / 2)))) continue;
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
    hang() { return TB.debug.world.drums.filter(c => c.state === 'stand'); },
    // a CSS-px point on drum id's RIM (between its core and its hit circle), not on any other drum, on the bare canvas
    rimPoint(id) {
      const w = TB.debug.world, c = w.drumById(id), rc = w._coreR(c), rh = w._hitR(c), d = (rc + rh) / 2;
      for (let k = 0; k < 24; k++) {
        const a = Math.PI / 2 + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * Math.PI / 12;   // below the body first, then around
        const x = c.cx + Math.cos(a) * d, y = c.cy + Math.sin(a) * d;
        if (w._drumAt(x, y) !== c) continue;
        if (w.drums.some(q => q !== c && q.state !== 'gone' && Math.hypot(x - q.cx, y - q.cy) <= w._hitR(q) + 6)) continue;
        if (!w._clearOfKeep(x, y, 20)) continue;
        const sp = TB.debug.toScreen(x, y), el = document.elementFromPoint(sp.x, sp.y);
        if (!el || el.id !== 'game') continue;
        return { x: Math.round(sp.x), y: Math.round(sp.y), dist: Math.hypot(x - c.cx, y - c.cy), rc, rh, s: TB.debug.view().s };
      }
      return null;
    },
    // every standing drum's body (circle at its centre, r = 0.45 size) and its cushion inside the CSS viewport?
    outside() {
      const w = TB.debug.world, v = TB.debug.view(), out = [];
      for (const c of w.drums) {
        if (c.state === 'gone' || c.state === 'out') continue;
        const p = TB.debug.toScreen(c.cx, c.cy), r = Math.min(c.bw || c.size, c.bh || c.size) * 0.45 * v.s;
        if (p.x - r < -1 || p.y - r < -1 || p.x + r > innerWidth + 1 || p.y + r > innerHeight + 1) out.push(`${c.id} ${c.state} at ${Math.round(p.x)},${Math.round(p.y)} r ${Math.round(r)}`);
        const a = TB.debug.toScreen(c.padX - c.cushionW / 2, c.padY), b = TB.debug.toScreen(c.padX + c.cushionW / 2, c.padY + c.cushionH);
        if (a.x < -1 || a.y < -1 || b.x > innerWidth + 1 || b.y > innerHeight + 1) out.push(`${c.id} cushion ${Math.round(a.x)},${Math.round(a.y)}…${Math.round(b.x)},${Math.round(b.y)}`);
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
  await page.waitForFunction(() => window.TB && TB.debug && TB.debug.mode === 'title' && TB.debug.world, null, { timeout: 20000 });
  await page.evaluate(() => window.__qa.hook());
  await page.waitForTimeout(250);
}
/** a fresh chapter of `topic` (level `level`) at `age`; waits for the first open ask (speed 1 once it is open) */
async function setupRound(page, url, { topic = 'colors', age = 4, seed = 3, lang = '', level = 0, prep = null } = {}) {
  await gotoTitle(page, `${url}?mute=1&seed=${seed}&age=${age}${lang ? '&lang=' + lang : ''}`);
  await page.evaluate(([t, lv, prep]) => {
    TB.debug.startGame(); const w = TB.debug.world; w.levels[lv] = t; w.startLevel(lv);
    if (prep) (new Function('w', prep))(w);
    TB.debug.setSpeed(4);
  }, [topic, level, prep]);
  await waitAsk(page);
}
async function waitAsk(page, timeout = 20000, { listen = true } = {}) {
  await page.evaluate(() => TB.debug.setSpeed(4));
  await page.waitForFunction(() => { const w = TB.debug.world, a = TB.debug.answer(); return w.interactive && a && a.drum != null && w.drums.every(c => c.state === 'stand'); }, null, { timeout, polling: 'raf' });
  await page.evaluate(() => TB.debug.setSpeed(1));
  if (!listen) return;   // beat mode: the caller wants to touch inside the beatListen window
  await page.waitForTimeout(350);   // the drums settle a little
  // beat mode: beats in the first CONFIG.beatListen s after the ask only boom (the child hears the number first)
  await page.waitForFunction(() => { const w = TB.debug.world, B = w._beat; return !B || !w.stepInfo || w.stepInfo.mode !== 'beat' || w.time - B.askT >= TB.CONFIG.beatListen + 0.02; }, null, { timeout: 5000, polling: 'raf' });
}
/** finish the current round with the bot (fast), stop the bot at the next round's first ask */
async function botToNextRound(page, timeout = 60000) {
  const r0 = await page.evaluate(() => TB.debug.world.round);
  await page.evaluate(() => { TB.debug.setBot(true, 1); TB.debug.setSpeed(6); });
  await page.waitForFunction(r => { const w = TB.debug.world; return w.state === 'round' && w.round !== r && w.phase === 'enter'; }, r0, { timeout, polling: 'raf' });
  await page.evaluate(() => TB.debug.setBot(false));
  await waitAsk(page);
}
async function info(page) {
  return page.evaluate(() => {
    const w = TB.debug.world, a = TB.debug.answer();
    const hang = w.drums.filter(c => c.state === 'stand');
    const others = hang.filter(c => c.id !== a.drum && !c.done).map(c => ({ id: c.id, at: TB.debug.drumScreen(c.id) }));
    return { a: a.drum, at: TB.debug.drumScreen(a.drum), others, all: hang.map(c => ({ id: c.id, at: TB.debug.drumScreen(c.id), done: c.done })), misses: w.misses };
  });
}
async function shot(page, d, name) { try { await page.screenshot({ path: path.join(OUT, `${d.name}-${name}.png`) }); } catch (e) { /* ignore */ } }
async function finishRoundByTaps(cdp, page) {
  for (let k = 0; k < 14; k++) {
    try { await page.waitForFunction(() => TB.debug.world.state === 'roundDone' || (TB.debug.world.interactive && TB.debug.answer() && TB.debug.answer().drum != null), null, { timeout: 8000 }); } catch (e) { /* retry */ }
    if (await page.evaluate(() => TB.debug.world.state === 'roundDone')) return true;
    await page.waitForTimeout(250);
    const at = await page.evaluate(() => { const a = TB.debug.answer(); return TB.debug.world.interactive && a && a.drum != null ? TB.debug.drumScreen(a.drum) : null; });
    if (at) { await tap(cdp, page, at); await page.waitForTimeout(600); }
  }
  return page.evaluate(() => TB.debug.world.state === 'roundDone');
}

/* ---------------------------------------------------------------- tests */
const T = {};
T.boot_title = async ({ page, url, d, errors }) => {
  const e0 = errors.length;
  await gotoTitle(page, url + '?mute=1&seed=3');
  await page.waitForTimeout(800);
  await shot(page, d, '0-title');
  check(/Tutu/.test(await page.title()) && /Mushroom Band/.test(await page.title()), 'document title: ' + await page.title());
  check(await visible(page, 'scrTitle'), 'title screen hidden');
  check(!(await visible(page, 'loading')), 'loading screen still shown');
  const pb = await page.locator('#btnPlay').boundingBox();
  check(pb && pb.width >= 44 && pb.height >= 44, 'play button too small / missing: ' + JSON.stringify(pb));
  check(pb.x >= 0 && pb.y >= 0 && pb.x + pb.width <= d.viewport.width && pb.y + pb.height <= d.viewport.height, 'play button off screen');
  const gb = await page.locator('#btnParents').boundingBox();
  check(gb && gb.width >= 40 && gb.x + gb.width <= d.viewport.width && gb.y >= 0, 'gear button: ' + JSON.stringify(gb));
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => TB.debug.mode === 'play', null, { timeout: 5000 });
  await page.waitForFunction(() => TB.debug.world.state === 'round', null, { timeout: 15000 });
  check(await visible(page, 'hud'), 'HUD not shown in play');
  await page.waitForTimeout(1500);
  check(errors.length === e0, 'boot errors: ' + errors.slice(e0).join(' | '));
  const as = await page.evaluate(req => ({ missing: TB.Assets.missing.slice(), loaded: TB.Assets.loaded, total: TB.Assets.total, absent: req.filter(n => !TB.Assets.files[n] || !TB.Assets.has(n)),
    bad: Object.keys(TB.Assets.images).filter(n => TB.Assets.images[n] && !(TB.Assets.images[n].naturalWidth > 0)) }), REQ_ASSETS);
  check(as.missing.length === 0, 'TB.Assets.missing: ' + as.missing.join(', '));
  check(as.absent.length === 0, 'required mushroom-band assets not loaded: ' + as.absent.join(', '));
  check(as.bad.length === 0 && as.loaded === as.total && as.total > 0, 'assets with zero size / not all loaded: ' + JSON.stringify(as));
};
T.tap_right = async ({ page, cdp, url, d }) => {
  await setupRound(page, url);
  const i = await info(page);
  const n0 = await evLen(page);
  await tap(cdp, page, i.at);
  await page.waitForTimeout(1100);   // the note flies 0.7 s to its lantern
  await shot(page, d, '1-right');
  const evs = await evSince(page, n0);
  const st = await page.evaluate(id => ({ done: TB.debug.world.drumById(id).done, lit: TB.debug.world.lanterns.map(l => l.lit) }), i.a);
  check(evs.some(e => e.type === 'ring' && e.judged && e.id === i.a && !e.dull), 'no judged ring on the asked drum: ' + types(evs));
  check(evs.some(e => e.type === 'right' && e.id === i.a), 'no right event: ' + types(evs));
  check(!evs.some(e => e.type === 'wrong'), 'a wrong event on the right tap: ' + types(evs));
  check(evs.some(e => e.type === 'lantern'), 'no lantern event: ' + types(evs));
  check(st.done && st.lit[0] > 0.9, 'drum not done / lantern 0 not lit: ' + JSON.stringify(st));
};
T.tap_wrong = async ({ page, cdp, url, d }) => {
  await setupRound(page, url);
  let i = await info(page);
  if (!i.others.length) { await botToNextRound(page); i = await info(page); }
  check(i.others.length, 'no other drum to tap');
  const n0 = await evLen(page), stars0 = await page.evaluate(() => TB.debug.world.stars);
  await tap(cdp, page, i.others[0].at);
  await page.waitForTimeout(400);
  await shot(page, d, '2-wrong');
  const evs = await evSince(page, n0);
  const s = await page.evaluate(([id]) => { const w = TB.debug.world; return { misses: w.misses, state: w.state, phase: w.phase, inter: w.interactive, done: w.drumById(id).done, ans: TB.debug.answer() }; }, [i.others[0].id]);
  check(evs.some(e => e.type === 'wrong' && e.id === i.others[0].id), 'no wrong event: ' + types(evs));
  check(evs.some(e => e.type === 'ring' && e.judged && e.dull), 'the wrong ring is not dull: ' + types(evs));
  check(!evs.some(e => e.type === 'right'), 'right on a wrong drum');
  check(s.misses === 1 && s.state === 'round' && s.phase === 'play' && s.inter && !s.done && s.ans && s.ans.drum === i.a, 'after one wrong tap: ' + JSON.stringify(s));
  // no fail state: the right drum still works, and the round's stars just drop to 2
  await tap(cdp, page, i.at);
  await page.waitForTimeout(300);
  const ev2 = await evSince(page, n0);
  check(ev2.some(e => e.type === 'right' && e.id === i.a), 'the right drum after a wrong one: ' + types(ev2));
  const ok = await finishRoundByTaps(cdp, page);
  check(ok, 'round did not finish');
  const rd = (await evSince(page, n0)).find(e => e.type === 'roundDone');
  check(rd && rd.stars === 2 && rd.misses === 1, 'round stars after one miss: ' + JSON.stringify(rd));
  check(await page.evaluate(() => TB.debug.world.stars) === stars0 + 2, 'stars did not go up by 2');
};
T.swipe_from_right = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 4 });
  let i = await info(page);
  if (!i.others.length) { await botToNextRound(page); i = await info(page); }
  // start ON the asked drum, swipe straight through the farthest other drum (and every one in between)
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
  check(!evs.some(e => e.type === 'wrong'), 'a later drum of the swipe was judged wrong: ' + types(evs));
  check(brush.some(e => e.id === far.id), 'the swipe did not brush the far drum ' + far.id + ': ' + types(evs));
  check(await page.evaluate(() => TB.debug.world.misses) === 0, 'misses after a right swipe');
};
T.swipe_from_sky = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 5 });
  const s = await page.evaluate(() => {
    const w = TB.debug.world, L = w.layout, y = w._drumMidY();
    const hang = w.drums.filter(c => c.state === 'stand').sort((a, b) => a.cx - b.cx);
    // start left of the leftmost drum's circle on empty sky (not Tutu), end right of the rightmost
    const first = hang[0], lastC = hang[hang.length - 1];
    let x0 = first.cx - w._hitR(first) - 30;
    const inB = (b, x, yy) => b && x >= b.x - 6 && x <= b.x + b.w + 6 && yy >= b.y - 6 && yy <= b.y + b.h + 6, inK = (x, yy) => inB(L.tutuBox, x, yy) || inB(L.cymbalBox, x, yy);
    while (x0 > 8 && (w._drumAt(x0, y) || inK(x0, y))) x0 -= 10;
    x0 = Math.max(8, x0);
    const x1 = Math.min(L.W - 8, lastC.cx + w._hitR(lastC) + 30);
    // expected judged drum (fairSwipe): the first body CORE the straight path enters; margin = how clear the entry is
    const cores = hang.map(c => { const r = w._coreR(c), dy = Math.abs(c.cy - y); return dy < r ? { id: c.id, xin: c.cx - Math.sqrt(r * r - dy * dy), slack: r - dy } : null; }).filter(Boolean).sort((p, q) => p.xin - q.xin);
    const a = TB.debug.toScreen(x0, y), b = TB.debug.toScreen(x1, y);
    const el = document.elementFromPoint(a.x, a.y);
    return { a, b, expect: cores[0] || null, onDrum: !!w._drumAt(x0, y), el: el && el.id, ans: TB.debug.answer().drum };
  });
  check(!s.onDrum && s.el === 'game', 'no empty start point: ' + JSON.stringify(s));
  const n0 = await evLen(page);
  await swipe(cdp, page, s.a, s.b, { n: 24, ms: 700 });
  await page.waitForTimeout(400);
  const evs = await evSince(page, n0);
  const rings = evs.filter(e => e.type === 'ring'), judged = rings.filter(e => e.judged), ji = rings.findIndex(e => e.judged);
  check(evs[0] && evs[0].type === 'soft', 'the press on empty sky gave no soft event first: ' + types(evs));
  check(judged.length <= 1, 'more than one judged ring in one swipe: ' + types(evs));
  check(rings.every((e, k) => e.judged || e.brush), 'a ring that is neither judged nor brush: ' + types(evs));
  console.log(`      swipe_from_sky ${d.name}: expected first core ${s.expect ? s.expect.id + ' (slack ' + s.expect.slack.toFixed(0) + ')' : 'none'}, judged ${judged.map(e => e.id).join(',') || 'none'}, asked ${s.ans}`);
  if (s.expect && s.expect.slack > 12) {
    check(judged.length === 1 && judged[0].id === s.expect.id, `judged ${judged[0] && judged[0].id}, expected the first core entered ${s.expect.id}: ` + types(evs));
    const want = judged[0].id === s.ans ? 'right' : 'wrong';
    check(evs.some(e => e.type === want && e.id === judged[0].id), `the judged drum ${judged[0].id} (asked ${s.ans}) gave no ${want}: ` + types(evs));
    check(rings.slice(0, ji).every(e => e.brush), 'rings before the judged one are not brushes: ' + types(evs));
  }
  check(rings.length >= 2, 'the swipe across the band rang only ' + rings.length + ' drum(s): ' + types(evs));
  const m = await page.evaluate(() => TB.debug.world.misses);
  const wantM = judged.length && judged[0].id !== s.ans ? 1 : 0;
  check(m === wantM, 'misses ' + m + ' (the sky start / rim brushes must not count as a miss)');
  check(!evs.some(e => e.type === 'hint'), 'a hint after one swipe: ' + types(evs));
};
T.rim_tap = async ({ page, cdp, url, d }) => {
  // fairSwipe: a press on the asked drum's rim only brushes; released without sliding it is judged as a tap on that drum
  await setupRound(page, url, { seed: 19 });
  let i = await info(page);
  let p = await page.evaluate(id => window.__qa.rimPoint(id), i.a);
  check(p, 'no rim point on the asked drum');
  let n0 = await evLen(page);
  await touchStart(cdp, [tp(p.x, p.y)]);
  await page.waitForTimeout(90);
  const mid = await evSince(page, n0);
  await touchEnd(cdp);
  await page.waitForTimeout(350);
  let evs = await evSince(page, n0);
  check(mid.some(e => e.type === 'ring' && e.brush && e.id === i.a) && !mid.some(e => e.type === 'right' || e.type === 'wrong'), 'rim press (finger still down) was not just a brush: ' + types(mid));
  check(evs.some(e => e.type === 'ring' && e.judged && e.id === i.a) && evs.some(e => e.type === 'right' && e.id === i.a), 'rim tap not judged right on release: ' + types(evs));
  // a rim press on ANOTHER drum that slides away ≥ 24 px into empty sky: a brush only, never a mistake
  await waitAsk(page);
  i = await info(page);
  if (!i.others.length) return;
  const o = i.others[0];
  p = await page.evaluate(id => window.__qa.rimPoint(id), o.id);
  check(p, 'no rim point on another drum');
  const away = await page.evaluate(([px, py, id]) => {
    const w = TB.debug.world, c = w.drumById(id), v = TB.debug.view(), q = window.__qa.toL(px, py);
    const dx = q.x - c.cx, dy = q.y - c.cy, n = Math.hypot(dx, dy) || 1;
    for (let k = 40; k <= 90; k += 10) { const x = q.x + dx / n * k, y = q.y + dy / n * k; if (!w._drumAt(x, y) && !w.drums.some(z => z.state !== 'gone' && Math.hypot(x - z.cx, y - z.cy) <= w._coreR(z) + 4)) { const s = TB.debug.toScreen(x, y); return { x: s.x, y: s.y }; } }
    void v; return null;
  }, [p.x, p.y, o.id]);
  if (!away) return;   // nowhere empty next to it: the slide case is covered by swipe_from_sky
  n0 = await evLen(page);
  await swipe(cdp, page, p, away, { n: 6, ms: 150 });
  await page.waitForTimeout(300);
  evs = await evSince(page, n0);
  check(!evs.some(e => e.type === 'wrong' || e.type === 'right' || (e.type === 'ring' && e.judged)), 'a rim press that slid off was judged: ' + types(evs));
  check(evs.some(e => e.type === 'ring' && e.brush && e.id === o.id), 'the rim press did not brush its drum: ' + types(evs));
  check(await page.evaluate(() => TB.debug.world.misses) === 0, 'a rim slide counted as a miss');
};
T.tap_sky_soft = async ({ page, cdp, url }) => {
  await setupRound(page, url);
  for (const band of [false, true]) {
    const p = await page.evaluate(b => window.__qa.softPoint(b), band);
    check(p, 'no empty ' + (band ? 'band' : 'sky') + ' point found');
    const n0 = await evLen(page);
    await tap(cdp, page, p, 70);
    await page.waitForTimeout(300);
    const evs = await evSince(page, n0);
    // the 2nd no-progress press may bring the hint (by design); nothing may ring or count as wrong
    check(evs.length && evs[0].type === 'soft' && evs.every(e => ['soft', 'hint', 'assistArmed'].includes(e.type)), `tap on empty ${band ? 'band' : 'sky'} at ${p.x},${p.y}: ` + types(evs));
    check(evs[0].kind === (band ? 'stage' : 'sky'), 'soft kind: ' + evs[0].kind + ' (want ' + (band ? 'stage' : 'sky') + ')');
  }
  const s = await page.evaluate(() => ({ m: TB.debug.world.misses, st: TB.debug.world.state, ph: TB.debug.world.phase }));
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
  check(h && h.id === i.a, 'no hint on the asked drum after a miss + a soft press: ' + types(evs));
  await shot(page, d, '4-hint');
  const g = await page.evaluate(id => ({ glow: TB.debug.world.drumById(id).glow, hand: !!TB.debug.world.hintHand, m: TB.debug.world.misses }), i.a);
  check(g.hand && g.m === 1, 'hint hand / misses: ' + JSON.stringify(g));
  const lines = await said(page, L0);
  check(lines.length >= 2, 'no wrong + hint lines spoken: ' + JSON.stringify(lines));
  check(!evs.some(e => e.type === 'assistArmed'), 'assist armed at age 5 after 2 no-progress presses');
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
  check(evs.some(e => e.type === 'assist' && e.id === i.a) && evs.some(e => e.type === 'right' && e.id === i.a), 'the assisted press did not ring the asked drum: ' + types(evs));
  check(await page.evaluate(() => TB.debug.world.misses) === 0, 'soft presses counted as misses');
  const n2 = await evLen(page);
  check(await finishRoundByTaps(cdp, page), 'assisted round did not finish');
  const rd = (await evSince(page, n2)).find(e => e.type === 'roundDone');
  check(rd && rd.stars <= 2, 'an assisted round gave ' + (rd && rd.stars) + ' stars (want ≤ 2)');
};
T.beat_count = async ({ page, cdp, url, d }) => {
  // age 4 count = beat mode: ONE big drum + a number card; every real tap ≥ 0.2 s after the last counted one is a beat
  await setupRound(page, url, { topic: 'count', age: 4, seed: 8 });
  let doubled = false, fastChecked = 0, listenChecked = false;
  for (let rr = 0; rr < 2; rr++) {   // the warm-up round (n = 1, 2), then a full one (3 steps, one n ≥ 3)
  if (rr > 0) await waitAsk(page, 30000);
  const st0 = await page.evaluate(() => { const w = TB.debug.world, live = w.drums.filter(c => c.state !== 'gone'); return { mode: w.stepInfo.mode, need: w.stepInfo.need, kind: live[0].thing.kind, n: live.length, steps: w.cur.steps.map(s => s.need), card: w.card ? { n: w.card.n, lit: w.card.lit } : null, round: w.round }; });
  check(st0.mode === 'beat' && st0.kind === 'big' && st0.n === 1, 'not a beat round with one big drum: ' + JSON.stringify(st0));
  check(st0.card && st0.card.n === st0.need && st0.card.lit === 0, 'number card at the ask: ' + JSON.stringify(st0));
  const L0 = await page.evaluate(() => TB.debug.voiceLog.length), n0 = await evLen(page);
  // a touch beside the big drum is soft (never a wrong, never a count)
  if (rr === 0) {
  const sp = await page.evaluate(() => window.__qa.softPoint(null));
  check(sp, 'no soft point beside the big drum');
  await tap(cdp, page, sp, 60); await page.waitForTimeout(250);
  const evs = await evSince(page, n0);
  check(evs.length && evs[0].type === 'soft' && !evs.some(e => e.type === 'count' || e.type === 'wrong'), 'tap beside the big drum: ' + types(evs));
  }
  let evs;
  for (let si = 0; si < st0.steps.length; si++) {
    if (si > 0) {
      if (rr === 0 && si === 1) {   // a beat inside CONFIG.beatListen after the ask booms (ring brush beat) but does not count
        await waitAsk(page, 20000, { listen: false });
        const e0 = await evLen(page);
        const q = await page.evaluate(() => { const w = TB.debug.world; return { at: TB.debug.drumScreen(TB.debug.answer().drum), since: w.time - w._beat.askT, listen: TB.CONFIG.beatListen }; });
        check(q.since < q.listen - 0.15, `could not tap inside beatListen (${q.since.toFixed(2)} s after the ask, window ${q.listen})`);
        await tap(cdp, page, q.at, 50); await page.waitForTimeout(60);
        const el = await evSince(page, e0), r = el.filter(e => e.type === 'ring' && e.beat);
        const lt = await page.evaluate(() => ({ lit: TB.debug.world.card.lit, i: TB.debug.world._beat.i }));
        check(r.length === 1 && r[0].brush && !r[0].judged && !el.some(e => e.type === 'count' || e.type === 'right' || e.type === 'wrong') && lt.lit === 0 && lt.i === 0, 'a beat inside beatListen counted / did not boom: ' + types(el) + ' ' + JSON.stringify(lt));
        await page.waitForFunction(() => { const w = TB.debug.world; return w.time - w._beat.askT >= TB.CONFIG.beatListen + 0.02 && w.time - w._beat.lastT >= TB.CONFIG.beatGap; }, null, { timeout: 5000, polling: 'raf' });
        listenChecked = true;
      } else await waitAsk(page);
    }
    const s = await page.evaluate(() => { const w = TB.debug.world; return { need: w.stepInfo.need, mode: w.stepInfo.mode, step: w.step, lit: w.card ? w.card.lit : null, cn: w.card ? w.card.n : null }; });
    check(s.mode === 'beat' && s.lit === 0 && s.cn === s.need, `step ${si} at its ask: ` + JSON.stringify(s));
    const e1 = await evLen(page);
    for (let k = 1; k <= s.need; k++) {
      const at = await page.evaluate(() => TB.debug.drumScreen(TB.debug.answer().drum));
      check(at, `no big drum to beat (step ${si}, beat ${k})`);
      const jx = ((k * 37) % 21 - 10) / 100 * at.r, jy = ((k * 53) % 21 - 10) / 100 * at.r;   // real fingers wander a little
      if (k === 1 && s.need >= 2 && !doubled) {   // a too-fast double tap (2nd touch < 0.2 s later): it booms, it does not count
        doubled = true;
        // both touches go out back to back (CDP keeps the order); a slow headless frame can still put them ≥ 0.2 s apart
        // in world time — then the 2nd one rightly counts, and the double is retried on a later step
        const P = tp(at.x + jx, at.y + jy), Q = tp(at.x, at.y);
        await Promise.all([touchStart(cdp, [P]), touchEnd(cdp), touchStart(cdp, [Q]), touchEnd(cdp)]);
        await page.waitForTimeout(60);
        const ed = await evSince(page, e1);
        const rings = ed.filter(e => e.type === 'ring' && e.beat), counts = ed.filter(e => e.type === 'count' && e.beat);
        check(rings.length === 2, 'a double tap on the big drum gave ' + rings.length + ' beat rings: ' + types(ed));
        const dt = rings[1]._t - rings[0]._t;
        if (dt >= 0.2 - 1e-6) {
          check(counts.length === 2 && rings[1].judged, `two beats ${dt.toFixed(3)} s apart (≥ 0.2) did not both count: ` + types(ed));
          console.log(`      beat_count ${d.name}: double tap was ${dt.toFixed(3)} s apart in world time (slow frame) — retrying later`);
          doubled = false; k++;
        } else { check(rings[1].brush && !rings[1].judged && counts.length === 1, 'a beat < 0.2 s after the last one counted / did not boom: ' + types(ed) + ' dt ' + dt.toFixed(3)); fastChecked++; }
      } else await tap(cdp, page, { x: at.x + jx, y: at.y + jy }, 60);
      await page.waitForTimeout(330);
      const es = await evSince(page, e1);
      const counts = es.filter(e => e.type === 'count' && e.beat), rights = es.filter(e => e.type === 'right');
      const lit = await page.evaluate(() => TB.debug.world.card ? TB.debug.world.card.lit : null);
      check(counts.length === k && counts.every((e, j) => e.i === j + 1 && e.n === s.need), `step ${si}: after ${k} beats, counts ${counts.map(e => e.i).join(',')}: ` + types(es));
      check(lit === k, `card.lit ${lit} after ${k} beats (need ${s.need})`);
      if (k < s.need) check(rights.length === 0, `right after only ${k} of ${s.need} beats: ` + types(es));
      else {
        check(rights.length === 1 && rights[0].beat && rights[0].count && rights[0].count.n === s.need, `no single beat right at the ${s.need}th beat: ` + types(es));
        const ci = es.findIndex(e => e.type === 'count' && e.i === s.need), ri = es.findIndex(e => e.type === 'right');
        check(ci >= 0 && ri > ci, 'right must follow the last count: ' + types(es));
        check(es.some(e => e.type === 'stepDone'), 'no stepDone after the count: ' + types(es));
      }
    }
    if (si === 0 && rr === 1) await shot(page, d, '5-beat');
    // extra beats after the count is complete only boom (the drum is done in the gap)
    const e2 = await evLen(page);
    const at2 = await page.evaluate(() => { const w = TB.debug.world, c = w.drums.find(q => q.state === 'stand'); return c ? TB.debug.drumScreen(c.id) : null; });
    if (at2 && si < st0.steps.length - 1) {
      await tap(cdp, page, at2, 50); await page.waitForTimeout(150);
      const ex = await evSince(page, e2);
      check(!ex.some(e => e.type === 'count' || e.type === 'right' || e.type === 'wrong'), 'a beat in the gap after a complete count was judged: ' + types(ex));
    }
  }
  await page.waitForFunction(() => TB.debug.world.state === 'roundDone', null, { timeout: 8000 });
  evs = await evSince(page, n0);
  check(!evs.some(e => e.type === 'wrong'), 'a wrong event in beat mode: ' + types(evs));
  check(await page.evaluate(() => TB.debug.world.misses) === 0, 'misses in beat mode');
  const rd = evs.find(e => e.type === 'roundDone');
  check(rd && rd.stars === 3, 'beat round stars: ' + JSON.stringify(rd));
  await page.waitForTimeout(400);
  const log = await page.evaluate(n => TB.debug.voiceLog.slice(n).map(x => x.text), L0);
  // playtest R2: a count word is skipped on purpose while the beat prompt's number ("Two times!") is still playing — this test
  // drums right after the ask, so "One!" may be silent; the card dot + boom carry it and the right line says the number
  if (!log.includes('One!')) console.log('      beat_count: "One!" skipped while the prompt number was playing (by design)');
  const maxNeed = Math.max(...st0.steps), word = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'][maxNeed];
  if (maxNeed >= 3 && !log.includes('Two!')) console.log('      beat_count: "Two!" skipped while the prompt number was playing (by design)');
  check(log.some(t => t.startsWith(word + '!') && t.length > word.length + 2), `no beat right line starting "${word}!" in the voice log: ` + JSON.stringify(log));
  check(!log.some(t => RAW.test(t)), 'raw key in the beat lines: ' + JSON.stringify(log));
  console.log(`      beat_count ${d.name} round ${st0.round}: steps ${st0.steps.join('/')}, lines ${JSON.stringify(log.slice(0, 12))}`);
  // the song of a beat round: the big drum three times, then the cymbal
  await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'songDone'), n0, { timeout: 15000 }).catch(() => {});
  const se = (await evSince(page, n0)).filter(e => ['songNote', 'cymbal', 'songDone'].includes(e.type));
  check(se.filter(e => e.type === 'songNote').length === 3 && se.some(e => e.type === 'cymbal'), 'beat song: ' + types(se));
  }
  check(fastChecked >= 1, 'the too-fast double tap was never checked (every try landed ≥ 0.2 s apart)');
  check(listenChecked, 'the beatListen window was never checked');
};
T.rotate_beat = async ({ page, cdp, url, d }) => {
  // beat mode across a rotation: the partial count survives, the big drum + card stay on screen (card above ↔ beside)
  await setupRound(page, url, { topic: 'count', age: 4, seed: 9 });
  await page.waitForFunction(() => TB.debug.world.stepInfo && TB.debug.world.stepInfo.need >= 2 && TB.debug.world.interactive, null, { timeout: 100 }).catch(() => {});
  let need = await page.evaluate(() => TB.debug.world.stepInfo.need);
  if (need < 2) {   // step 0 of the warm-up is n = 1: beat it, wait for the n = 2 step
    const at = await page.evaluate(() => TB.debug.drumScreen(TB.debug.answer().drum));
    await tap(cdp, page, at); await waitAsk(page);
    need = await page.evaluate(() => TB.debug.world.stepInfo.need);
  }
  check(need >= 2, 'no beat step with n ≥ 2');
  const n0 = await evLen(page);
  let at = await page.evaluate(() => TB.debug.drumScreen(TB.debug.answer().drum));
  await tap(cdp, page, at); await page.waitForTimeout(300);
  const inView = () => page.evaluate(() => {
    const w = TB.debug.world, c = w.drums.find(q => q.state === 'stand'), b = TB.debug.cardScreen(), bad = window.__qa.outside();
    if (b && (b.x < -1 || b.y < -1 || b.x + b.w > innerWidth + 1 || b.y + b.h > innerHeight + 1)) bad.push('card ' + JSON.stringify(b));
    if (b && c) { const p = TB.debug.drumScreen(c.id), r = 0.42 * c.size * TB.debug.view().s;   // the card never covers the drum body
      if (p.x + r > b.x + 4 && p.x - r < b.x + b.w - 4 && p.y + r > b.y + 4 && p.y - r < b.y + b.h - 4) bad.push('card overlaps the big drum'); }
    return { bad, lit: w.card && w.card.lit, mode: w.card && w.card.mode, lmode: w.layout.beat && w.layout.beat.mode };
  });
  const s0 = await inView();
  check(s0.bad.length === 0 && s0.lit === 1, 'before rotating: ' + JSON.stringify(s0));
  await page.setViewportSize({ width: d.viewport.height, height: d.viewport.width });
  await page.waitForTimeout(600);
  const s1 = await inView();
  await shot(page, d, 'c-beat-rotated');
  check(s1.bad.length === 0, 'after rotating: ' + s1.bad.join('; '));
  check(s1.lit === 1, 'the partial count was lost on rotation: ' + JSON.stringify(s1));
  for (let k = 2; k <= need; k++) { at = await page.evaluate(() => TB.debug.drumScreen(TB.debug.answer().drum)); await tap(cdp, page, at); await page.waitForTimeout(320); }
  const evs = await evSince(page, n0);
  check(evs.filter(e => e.type === 'count' && e.beat).length === need && evs.some(e => e.type === 'right' && e.beat), `beats after rotation (need ${need}): ` + types(evs));
  await page.setViewportSize(d.viewport);
  await page.waitForTimeout(500);
  const s2 = await inView();
  check(s2.bad.length === 0, 'after rotating back: ' + s2.bad.join('; '));
  console.log(`      rotate_beat ${d.name}: card ${s0.mode} → ${s1.mode} → ${s2.mode}`);
};
T.beat_nudge = async ({ page, cdp, url, d }) => {
  // a partial count and no finger: Tutu nudges after 4 s ("One! One more!"), not the generic idle line
  await setupRound(page, url, { topic: 'count', age: 4, seed: 9 });
  let need = await page.evaluate(() => TB.debug.world.stepInfo.need);
  if (need < 2) { const at = await page.evaluate(() => TB.debug.drumScreen(TB.debug.answer().drum)); await tap(cdp, page, at); await waitAsk(page); need = await page.evaluate(() => TB.debug.world.stepInfo.need); }
  check(need >= 2, 'no beat step with n ≥ 2');
  const at = await page.evaluate(() => TB.debug.drumScreen(TB.debug.answer().drum));
  await tap(cdp, page, at);
  const v0 = await page.evaluate(() => TB.debug.voiceLog.length), n0 = await evLen(page);
  await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'beatNudge'), n0, { timeout: 9000 });
  await page.waitForTimeout(200);
  const evs = await evSince(page, n0), nd = evs.find(e => e.type === 'beatNudge');
  const log = await page.evaluate(n => TB.debug.voiceLog.slice(n).map(x => x.text), v0);
  const dt = nd._t - (await page.evaluate(n => { const c = window.__ev.slice(0, n).reverse().find(e => e.type === 'count'); return c ? c._t : 0; }, n0));
  check(nd.i === 1 && nd.n === need, 'beatNudge payload: ' + JSON.stringify(nd));
  const bn = await page.evaluate(() => TB.CONFIG.beatNudge);
  check(dt > bn - 0.2 && dt < bn + 0.4, `beatNudge ${dt.toFixed(2)} s after the beat (want ${bn})`);
  check(!evs.some(e => e.type === 'idle'), 'a generic idle nudge during a partial count: ' + types(evs));
  check(log.length >= 1 && /one/i.test(log[log.length - 1]) && !RAW.test(log[log.length - 1]), 'beat nudge line: ' + JSON.stringify(log));
  check(await page.evaluate(() => TB.debug.world.card.lit) === 1, 'the nudge reset the card');
};
T.animal_prompt = async ({ page, cdp, url, d }) => {
  // "Who says quack? Tap the duck!" — find a duck ask (seeded), check the bubble / voice log, then tap it
  let found = null, tried = [];
  for (let seed = 30; seed < 60 && !found; seed++) {
    await setupRound(page, url, { topic: 'animals', age: 4, seed });
    for (let k = 0; k < 5; k++) {
      const a = await page.evaluate(() => { const w = TB.debug.world, an = TB.debug.answer(); const c = an && an.drum != null ? w.drumById(an.drum) : null; return c ? { id: c.id, animal: c.thing.animal, bubble: document.getElementById('bubbleText').textContent, at: TB.debug.drumScreen(c.id) } : null; });
      if (!a) break;
      tried.push(a.animal);
      if (a.animal === 'duck') { found = a; break; }
      await tap(cdp, page, a.at); await page.waitForTimeout(300);
      if (await page.evaluate(() => TB.debug.world.state !== 'round')) break;
      try { await waitAsk(page, 8000); } catch (e) { break; }
    }
  }
  check(found, 'no duck asked in 30 seeds: ' + tried.join(','));
  const L0 = await page.evaluate(() => TB.debug.voiceLog.length - 6);
  const log0 = await page.evaluate(n => TB.debug.voiceLog.slice(Math.max(0, n)).map(x => x.text), L0);
  check(/quack/i.test(found.bubble) && /duck/i.test(found.bubble), 'the duck prompt does not name quack + duck: ' + found.bubble);
  check(log0.includes(found.bubble), 'the duck prompt is not in the voice log: ' + JSON.stringify({ bubble: found.bubble, log0 }));
  console.log(`      animal_prompt ${d.name}: "${found.bubble}" (Who says quack: ${/Who says quack/.test(found.bubble)})`);
  const v1 = await page.evaluate(() => TB.debug.voiceLog.length), n0 = await evLen(page);
  await tap(cdp, page, found.at);
  await page.waitForTimeout(500);
  const evs = await evSince(page, n0);
  const log = await page.evaluate(n => TB.debug.voiceLog.slice(n).map(x => x.text), v1);
  check(evs.some(e => e.type === 'right' && e.id === found.id), 'tap on the duck: ' + types(evs));
  check(log.some(t => /quack/i.test(t) && /duck/i.test(t)), 'no "Quack quack! The duck!" right line: ' + JSON.stringify(log));
};
T.song_swipe = async ({ page, cdp, url, d }) => {
  await setupRound(page, url, { seed: 9 });
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  await page.waitForFunction(() => { const a = TB.debug.answer(); return a && a.song; }, null, { timeout: 8000 });
  await page.waitForTimeout(500);
  const B = await page.evaluate(() => { const w = TB.debug.world, y = w._drumMidY(); const b = w.layout.band; return { a: TB.debug.toScreen(b.x + 6, y), b: TB.debug.toScreen(b.x + b.w - 6, y), n: w.drums.filter(c => c.state === 'stand').length }; });
  const n0 = await evLen(page);
  await swipe(cdp, page, B.a, B.b, { n: 20, ms: 500 });
  await page.waitForTimeout(400 + 160 * B.n + 900);
  await shot(page, d, '6-song');
  const evs = await evSince(page, n0);
  const notes = evs.filter(e => e.type === 'songNote'), done = evs.find(e => e.type === 'songDone');
  check(notes.length === B.n, `songNotes ${notes.length} for ${B.n} drums: ` + types(evs));
  check(notes.every((e, k) => e.i === k), 'cascade order: ' + notes.map(e => e.i).join(','));
  check(done && done.auto === false, 'songDone after a real swipe: ' + JSON.stringify(done));
  check(!evs.some(e => e.type === 'wrong'), 'wrong during song');
  await checkCymbal(page, evs);
};
async function checkCymbal(page, evs) {
  const cd = await page.evaluate(() => TB.CONFIG.cymbalDelay);
  const notes = evs.filter(e => e.type === 'songNote'), cy = evs.filter(e => e.type === 'cymbal'), done = evs.find(e => e.type === 'songDone');
  check(cy.length === 1, 'cymbal events in the song: ' + cy.length + ' — ' + types(evs));
  const last = notes[notes.length - 1];
  check(last && cy[0]._t > last._t && (!done || done._t > cy[0]._t), 'cymbal not between the last song note and songDone: ' + types(evs));
  check(Math.abs(cy[0]._t - last._t - cd) < 0.05, `cymbal ${(cy[0]._t - last._t).toFixed(3)} s after the last note (want CONFIG.cymbalDelay ${cd})`);
}
T.song_tap = async ({ page, cdp, url, d }) => {
  // a plain tap on any drum in song time starts the wave (the drum touched just booms; never judged)
  await setupRound(page, url, { seed: 21 });
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  await page.waitForFunction(() => { const a = TB.debug.answer(); return a && a.song; }, null, { timeout: 8000 });
  await page.waitForTimeout(300);
  const t = await page.evaluate(() => { const c = window.__qa.hang()[0]; return { id: c.id, at: TB.debug.drumScreen(c.id), n: window.__qa.hang().length }; });
  const n0 = await evLen(page);
  await tap(cdp, page, t.at, 70);
  await page.waitForTimeout(400 + 180 * t.n + 1100);
  const evs = await evSince(page, n0);
  const notes = evs.filter(e => e.type === 'songNote'), done = evs.find(e => e.type === 'songDone');
  check(notes.length === t.n && notes.every((e, k) => e.i === k), `tap in song time: songNotes ${notes.map(e => e.i).join(',')} of ${t.n}: ` + types(evs));
  const xs = notes.map(e => e.x);
  check(xs.every((x, k) => k === 0 || x >= xs[k - 1] - 1), 'the wave is not left → right: ' + xs.map(Math.round).join(','));
  check(done && done.auto === false, 'songDone after a tap: ' + JSON.stringify(done));
  check(!evs.some(e => e.type === 'wrong' || e.type === 'right' || (e.type === 'ring' && e.judged)), 'a judged ring in song time: ' + types(evs));
  await checkCymbal(page, evs);
};
T.cymbal_tap = async ({ page, cdp, url, d }) => {
  // the cymbal beside Tutu: a tap is a soft crash (cymbalTap), never soft / progress / a miss
  await setupRound(page, url, { seed: 22, age: 5 });
  const c = await page.evaluate(() => { const k = TB.debug.cymbalScreen(), p = window.__qa.toL(k.x, k.y), el = document.elementFromPoint(k.x, k.y); return { k, onDrum: !!TB.debug.world._drumAt(p.x, p.y), el: el && el.id, tutu: (() => { const b = TB.debug.world.layout.tutuBox; return p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h; })() }; });
  check(c.k && c.k.x > 0 && c.k.y > 0 && c.k.x < d.viewport.width && c.k.y < d.viewport.height, 'cymbal off screen: ' + JSON.stringify(c.k));
  check(!c.onDrum && c.el === 'game' && !c.tutu, 'the cymbal centre is covered: ' + JSON.stringify(c));
  const n0 = await evLen(page), ans = await page.evaluate(() => TB.debug.answer().drum);
  // the ring decays in CONFIG.cymRingTime (0.5 → 0 in ≈ 0.6 s): sample its peak per frame (a slow box would miss a late read)
  await page.evaluate(() => { window.__cr = { ring: 0, tilt: 0 }; const f = () => { const y = TB.debug.world.cymbal; window.__cr.ring = Math.max(window.__cr.ring, y.ring); window.__cr.tilt = Math.max(window.__cr.tilt, Math.abs(y.tilt)); window.__crRaf = requestAnimationFrame(f); }; f(); });
  for (let k = 0; k < 3; k++) { await tap(cdp, page, { x: c.k.x, y: c.k.y }, 60); await page.waitForTimeout(250); }
  const evs = await evSince(page, n0);
  const ring = await page.evaluate(() => { cancelAnimationFrame(window.__crRaf); return window.__cr; });
  check(evs.filter(e => e.type === 'cymbalTap').length === 3, 'cymbalTap events: ' + types(evs));
  check(!evs.some(e => ['soft', 'ring', 'wrong', 'hint', 'assistArmed'].includes(e.type)), 'a cymbal tap counted as soft / no-progress / a strike: ' + types(evs));
  check(ring.ring >= 0.4 && ring.tilt > 0.01, 'the watering can does not ring / swing after a tap: ' + JSON.stringify(ring));
  check(await page.evaluate(() => TB.debug.world.misses) === 0, 'cymbal taps counted as misses');
  const i = await info(page);
  check(i.a === ans, 'the asked drum changed after cymbal taps');
  const n1 = await evLen(page);
  await tap(cdp, page, i.at); await page.waitForTimeout(300);
  check((await evSince(page, n1)).some(e => e.type === 'right' && e.id === i.a), 'asked drum after cymbal taps');
};
T.song_band_press = async ({ page, cdp, url, d }) => {
  // a press on the empty drum band in song time plays the song (the left → right wave)
  await setupRound(page, url, { seed: 20 });
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  await page.waitForFunction(() => { const a = TB.debug.answer(); return a && a.song; }, null, { timeout: 8000 });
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
  check(await finishRoundByTaps(cdp, page), 'round not finished');
  const n0 = await evLen(page);
  await page.waitForFunction(n => window.__ev.slice(n).some(e => e.type === 'songDone'), n0, { timeout: 20000 });
  const evs = await evSince(page, n0);
  const ask = evs.find(e => e.type === 'songAsk'), note = evs.find(e => e.type === 'songNote'), done = evs.find(e => e.type === 'songDone');
  check(ask && note, 'no songAsk / songNote: ' + types(evs));
  check(done.auto === true, 'songDone without a touch is not auto: ' + JSON.stringify(done));
  await checkCymbal(page, evs);
  const dt = note._t - ask._t;   // world seconds (a slow headless frame rate stretches wall time: dt is capped per frame)
  const sw = await page.evaluate(() => TB.CONFIG.songWait);
  check(dt > sw - 0.2 && dt < sw + 0.3, `auto cascade ${dt.toFixed(2)} s (world) after songAsk (want CONFIG.songWait ${sw} s)`);
};
T.tutu_repeat = async ({ page, cdp, url }) => {
  await setupRound(page, url, { seed: 11 });
  await page.waitForTimeout(3400);   // a Tutu tap repeats only after the prompt had its 3 s
  const prompt = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  const v0 = await page.evaluate(() => TB.debug.voiceLog.length), n0 = await evLen(page);
  const k = await page.evaluate(() => TB.debug.tutuScreen());
  // tap Tutu's body (the tap box centre); a drum under the finger would win, so make sure there is none
  const onDrum = await page.evaluate(([x, y]) => { const p = window.__qa.toL(x, y); return !!TB.debug.world._drumAt(p.x, p.y); }, [k.x, k.y]);
  check(!onDrum, 'Tutu\'s centre is under a drum');
  await tap(cdp, page, { x: k.x, y: k.y }, 90);
  await page.waitForTimeout(300);
  const evs = await evSince(page, n0);
  const log = await page.evaluate(n => TB.debug.voiceLog.slice(n).map(x => x.text), v0);
  check(evs.some(e => e.type === 'pokeTutu'), 'no pokeTutu on a Tutu tap: ' + types(evs));
  check(log.includes(prompt), 'Tutu tap did not repeat the prompt in voiceLog: ' + JSON.stringify({ prompt, log }));
  check(!evs.some(e => e.type === 'ring' || e.type === 'soft'), 'Tutu tap rang / softed: ' + types(evs));
  check(await page.evaluate(() => TB.debug.world.misses) === 0, 'Tutu tap counted as a miss');
  // tapping the speech bubble also repeats it (and never reaches the canvas)
  const v1 = await page.evaluate(() => TB.debug.voiceLog.length), n1 = await evLen(page);
  await tapEl(page, '#bubble');
  await page.waitForTimeout(300);
  const log2 = await page.evaluate(n => TB.debug.voiceLog.slice(n).map(x => x.text), v1);
  check(log2.includes(prompt), 'bubble tap did not repeat the prompt: ' + JSON.stringify(log2));
  check(!(await evSince(page, n1)).some(e => e.type === 'soft' || e.type === 'ring'), 'bubble tap reached the canvas');
};
T.talk_time_tap = async ({ page, url, d }) => {
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 12 });
  await page.evaluate(() => { TB.debug.setBot(true, 1); TB.debug.setSpeed(8); });
  // switch the bot off in the same frame Talk opens (at speed 8 on a busy box it would otherwise answer first)
  await page.waitForFunction(() => { if (TB.debug.world.state === 'talk') { TB.debug.setBot(false); TB.debug.setSpeed(1); return true; } return false; }, null, { timeout: 120000, polling: 'raf' });
  await page.evaluate(() => { TB.debug.setBot(false); TB.debug.setSpeed(1); });
  await page.waitForTimeout(700);
  const t = await page.evaluate(() => ({ answered: TB.debug.world.talkAnswered, answer: TB.debug.world.talk.answer, n: document.querySelectorAll('#talkChoices button').length, mode: TB.debug.mode, q: document.getElementById('talkQ').textContent }));
  check(!t.answered, 'bot answered Talk before the test could');
  check(t.mode === 'talk' && await visible(page, 'scrTalk'), 'Talk screen not shown: ' + t.mode);
  check(t.n >= 2 && t.n <= 3, 'Talk choices: ' + t.n);
  check(t.q && !RAW.test(t.q), 'Talk question text: ' + t.q);
  await shot(page, d, '7-talk');
  const s0 = await page.evaluate(() => ({ r: TB.debug.stats.talkRight, st: TB.debug.world.stars }));
  await tapEl(page, `#talkChoices button[data-id="${t.answer}"]`);
  await page.waitForTimeout(300);
  const r = await page.evaluate(() => ({ right: TB.debug.stats.talkRight, st: TB.debug.world.stars, cls: document.querySelector('#talkChoices .right') ? 1 : 0 }));
  check(r.right === s0.r + 1 && r.cls && r.st === s0.st + 1, 'tap on the right Talk answer not counted: ' + JSON.stringify(r));
  await page.waitForFunction(() => TB.debug.world.state !== 'talk', null, { timeout: 20000 });
  await page.waitForFunction(() => TB.debug.mode === 'play' && TB.debug.world.state === 'round', null, { timeout: 20000 });
  check(!(await visible(page, 'scrTalk')), 'Talk screen still shown after the answer');
};
T.pause_resume = async ({ page, url }) => {
  await setupRound(page, url);
  await tapEl(page, '#btnPause');
  await page.waitForTimeout(200);
  check(await page.evaluate(() => TB.debug.mode) === 'paused' && await visible(page, 'scrPause'), 'pause did not open');
  const t0 = await page.evaluate(() => TB.debug.world.time);
  await page.waitForTimeout(700);
  const t1 = await page.evaluate(() => TB.debug.world.time);
  check(t1 === t0, 'world kept running while paused');
  const L0 = await saidLen(page);
  await tapEl(page, '#btnResume');
  await page.waitForFunction(n => window.__said.length > n, L0, { timeout: 4000 }).catch(() => {});   // main repeats it 0.3 s after resume
  await page.waitForTimeout(200);
  const s = await page.evaluate(n => ({ mode: TB.debug.mode, t: TB.debug.world.time, said: window.__said.slice(n).map(x => x.text), bubble: document.getElementById('bubbleText').textContent }), L0);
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
  let s = await page.evaluate(() => ({ mode: TB.debug.mode, g: !!TB.debug.world._g, down: TB.debug.world.finger.down }));
  check(s.mode === 'paused', 'hidden page did not pause: ' + s.mode);
  check(!s.g && !s.down, 'the gesture was not cancelled when hidden: ' + JSON.stringify(s));
  await page.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' }); document.dispatchEvent(new Event('visibilitychange')); });
  const n0 = await evLen(page);
  await touchMove(cdp, [tp(i.at.x, i.at.y)]);
  await touchEnd(cdp);
  await page.waitForTimeout(300);
  s = await page.evaluate(() => ({ mode: TB.debug.mode }));
  const evs = await evSince(page, n0);
  check(s.mode === 'paused' && !evs.some(e => e.type === 'ring'), 'after becoming visible: ' + JSON.stringify(s) + ' ' + types(evs));
  check(await visible(page, 'scrPause'), 'pause screen not shown after returning');
  await tapEl(page, '#btnResume');
  await page.waitForTimeout(400);
  check(await page.evaluate(() => TB.debug.mode) === 'play', 'resume after visibility pause failed');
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
  check(await page.evaluate(() => !!TB.debug.world._g), 'gesture not active before rotating');
  const rot = { width: d.viewport.height, height: d.viewport.width };
  await page.setViewportSize(rot);
  await page.waitForTimeout(500);
  const g1 = await page.evaluate(() => ({ g: !!TB.debug.world._g, W: TB.debug.view().W, H: TB.debug.view().H }));
  // keep moving the same finger straight across every drum of the new layout: nothing may ring
  const pts = await page.evaluate(() => window.__qa.hang().map(c => TB.debug.drumScreen(c.id)));
  for (const c of pts) { await touchMove(cdp, [tp(c.x, c.y)]); await page.waitForTimeout(40); }
  await touchEnd(cdp);
  await page.waitForTimeout(800);
  await shot(page, d, '8-rotated');
  const evs = await evSince(page, n0);
  const out = await page.evaluate(() => window.__qa.outside());
  check(!g1.g, 'gesture not cancelled by the rotation: ' + JSON.stringify(g1));
  check(!evs.some(e => e.type === 'ring' || e.type === 'right' || e.type === 'wrong'), 'the cancelled gesture still rang: ' + types(evs));
  check(out.length === 0, 'outside the screen after rotation: ' + out.join('; '));
  // fingers work in the new orientation
  await waitAsk(page);
  const j = await info(page);
  const n1 = await evLen(page);
  await tap(cdp, page, j.at);
  await page.waitForTimeout(400);
  const ev2 = await evSince(page, n1);
  // and back: the drums stay inside the original screen too
  await page.setViewportSize(d.viewport);
  await page.waitForTimeout(500);
  const out2 = await page.evaluate(() => window.__qa.outside());
  check(ev2.some(e => e.type === 'right' && e.id === j.a), 'tap after rotation: ' + types(ev2));
  check(out2.length === 0, 'outside the screen after rotating back: ' + out2.join('; '));
};
T.rotate_bouncing = async ({ page, cdp, url, d }) => {
  // a hard swipe sets every drum hopping, then rotate twice: the bodies + cushions must stay on screen every settled frame
  await setupRound(page, url, { seed: 15, age: 6 });
  const B = await page.evaluate(() => { const w = TB.debug.world, y = w._drumMidY(); const b = w.layout.band; return { a: TB.debug.toScreen(b.x - 30, y), b: TB.debug.toScreen(b.x + b.w + 30, y) }; });
  await swipe(cdp, page, { x: Math.max(3, B.a.x), y: B.a.y }, { x: Math.min(d.viewport.width - 3, B.b.x), y: B.b.y }, { n: 6, ms: 90 });
  await page.evaluate(() => { window.__out = []; const f = () => { const v = TB.debug.view(), fresh = (v.W > v.H) === (innerWidth > innerHeight) && Math.abs(v.cssW - Math.min(innerWidth, innerHeight * v.W / v.H)) < 2;
    if (fresh) window.__fresh = (window.__fresh || 0) + 1;
    const o = fresh ? window.__qa.outside() : []; if (o.length) window.__out.push(o.join('; ')); window.__raf = requestAnimationFrame(f); }; f(); });
  await page.setViewportSize({ width: d.viewport.height, height: d.viewport.width });
  await page.waitForTimeout(900);
  await page.setViewportSize(d.viewport);
  await page.waitForTimeout(900);
  const o = await page.evaluate(() => { cancelAnimationFrame(window.__raf); return window.__out.slice(0, 3); });
  const fresh = await page.evaluate(() => window.__fresh || 0);
  check(fresh >= 10, 'too few settled frames checked: ' + fresh);
  check(o.length === 0, 'a hopping drum left the screen around a rotation: ' + o.join(' | '));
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
  check(!evs.some(e => e.type === 'ring'), 'a second finger rang a drum: ' + types(evs));
};
T.surprise_lamb = async (ctx) => surpriseTest(ctx, 'lamb', 0);
T.surprise_bird = async (ctx) => surpriseTest(ctx, 'bird', 1);
T.surprise_fireflies = async (ctx) => surpriseTest(ctx, 'fireflies', 3);
async function surpriseTest({ page, cdp, url, d }, kind, level) {
  // chapter `level`, the surprise forced into round 1 of type `kind`
  const off = kind === 'lamb' ? (2 - level % 2) % 2 : (3 - level % 2) % 2;   // (level + off) % 2 → 0 lamb, 1 bird
  await setupRound(page, url, { topic: 'colors', age: 4, seed: 17 + level, level, prep: `w._surpriseRound = 1; w._surpriseOff = ${off};` });
  await botToNextRound(page);
  const sp = await page.evaluate(() => TB.debug.world.surprise);
  check(sp === kind, 'surprise of round 1: ' + sp);
  const fn = { lamb: 'lambScreen', bird: 'birdScreen', fireflies: 'fireflyScreen' }[kind];
  // let it arrive (spawn 3–8 s after the first ask) — speed 3 while waiting, then 1
  await page.evaluate(() => TB.debug.setSpeed(3));
  await page.waitForFunction(f => !!TB.debug[f](), fn, { timeout: 20000, polling: 'raf' });
  await page.evaluate(() => TB.debug.setSpeed(1));
  await page.waitForTimeout(kind === 'fireflies' ? 400 : 200);
  // never blocks a drum: every drum centre still strikes the drum, and the surprise circle is clear of drum centres
  const chk = await page.evaluate(f => {
    const w = TB.debug.world, s = TB.debug[f](), v = TB.debug.view(), bad = [];
    for (const c of w.drums.filter(c => c.state === 'stand')) {
      if (w._drumAt(c.cx, c.cy) !== c) bad.push('drum ' + c.id + ' not hit at its centre');
      const sc = TB.debug.toScreen(c.cx, c.cy);
      if (Math.hypot(sc.x - s.x, sc.y - s.y) < s.r) bad.push('drum ' + c.id + ' centre inside the ' + f + ' circle');
    }
    const el = document.elementFromPoint(s.x, s.y);
    if (!el || el.id !== 'game') bad.push('surprise under DOM ' + (el && (el.id || el.className)));
    if (s.x < 0 || s.y < 0 || s.x > innerWidth || s.y > innerHeight) bad.push('surprise off screen');
    void v;
    return { s, bad };
  }, fn);
  check(chk.bad.length === 0, kind + ': ' + chk.bad.join('; '));
  const env = await page.evaluate(() => TB.debug.weather.ambient.env);
  if (kind === 'fireflies') check(env === 'rainbow', 'butterflies outside the rainbow chapter: env ' + env);
  // the surprise lines are optional (spoken only when no prompt is protected) — check the line tables say hedgehog / robin / butterflies
  const want = { lamb: [/hedgehog/i, /nhím/i], bird: [/robin/i, /chim cổ đỏ/i], fireflies: [/butterfl/i, /bươm bướm/i] }[kind];
  const tab = await page.evaluate(k => ['en', 'vi'].map(l => [].concat(TB.I18N.raw(l, 'surprise.' + k) || [])), kind);
  check(tab[0].length && tab[0].every(t => want[0].test(t)) && tab[1].length && tab[1].every(t => want[1].test(t)), `${kind}: surprise.${kind} lines do not name the garden friend: ` + JSON.stringify(tab));
  const sl = await page.evaluate(() => TB.debug.voiceLog.slice(-8).map(x => x.text));
  check(!sl.some(t => BANNED.test(t)), `${kind}: old-fork leftovers spoken: ` + JSON.stringify(sl));
  await shot(page, d, '9-' + kind);
  const tapEv = { lamb: 'lambTap', bird: 'birdTap', fireflies: 'fireflyTap' }[kind];
  const s2 = await page.evaluate(f => TB.debug[f](), fn);   // fresh position (it moves)
  check(s2, kind + ' no longer tappable');
  const n0 = await evLen(page);
  // a per-frame trace (world time) of the hedgehog / the tapped butterfly from the tap on
  await page.evaluate(() => { window.__tr = []; const f = () => { const w = TB.debug.world, g = w.lamb, b = (w.fireflies || []).find(q => q.tapped);
    window.__tr.push({ t: w.time, hit: !!w.lambHit(), g: g ? { st: g.state, ball: g.ball, x: g.x, roll: g.roll, rot: g.rot, bob: g.bob } : null,
      b: b ? { st: b.state, x: b.x, y: b.y, lx: b.lx, ly: b.ly, a: b.alpha, glow: b.glow } : null, nf: (w.fireflies || []).length,
      ntapped: (w.fireflies || []).filter(q => q.tapped).length }); window.__trRaf = requestAnimationFrame(f); }; f(); });
  await tap(cdp, page, s2, 60);
  await page.waitForTimeout(300);
  let evs = await evSince(page, n0);
  check(evs.some(e => e.type === tapEv), `tap on the ${kind} gave no ${tapEv}: ` + types(evs));
  if (kind === 'lamb') {   // MECHANICS §garden: curls (ball 0 → 1 in 0.25 s), rolls ≤ lambRoll px without slipping (Δroll = Δx / lambBodyR), unrolls, walks / sniffs on
    const C = await page.evaluate(() => ({ R: TB.CONFIG.lambRoll, bodyR: TB.CONFIG.lambBodyR, T: TB.CONFIG.lambBallTime + TB.CONFIG.lambRollTime + TB.CONFIG.lambUncurl }));
    await page.waitForFunction(t => { const tr = window.__tr; return tr.length && tr[tr.length - 1].t - tr[0].t > t; }, C.T + 0.4, { timeout: 15000, polling: 'raf' });
    const tr = await page.evaluate(() => { cancelAnimationFrame(window.__trRaf); return window.__tr.filter(x => x.g); });
    const balls = tr.filter(x => x.g.st === 'ball'), t0 = balls.length ? balls[0].t : 0;
    check(balls.length > 3, 'the hedgehog never curled into a ball: ' + JSON.stringify(tr.slice(0, 3)));
    const full = balls.find(x => x.g.ball >= 0.999);
    check(full && full.t - t0 < 0.4, 'the hedgehog did not curl up within ≈ 0.25 s: ' + JSON.stringify(full));
    const b0 = balls[0].g, bl = balls[balls.length - 1].g, dx = bl.x - b0.x, dr = bl.roll - b0.roll;
    check(Math.abs(dx) >= 30 && Math.abs(dx) <= C.R + 1, `hedgehog roll distance ${dx.toFixed(1)} px (want ≤ ${C.R}, a visible roll)`);
    check(Math.abs(dr - dx / C.bodyR) < 0.05 + 0.02 * Math.abs(dx / C.bodyR), `hedgehog slips: Δroll ${dr.toFixed(2)} rad for Δx ${dx.toFixed(1)} px (want Δx / ${C.bodyR} = ${(dx / C.bodyR).toFixed(2)})`);
    check(tr.every(x => x.g.rot === x.g.roll), 'lamb.rot is not an alias of lamb.roll');
    check(balls.every(x => !x.hit), 'the curled hedgehog is still tappable (lambHit while rolling)');
    // the roll slows down (ease-out: a push, then rolling friction)
    const rolling = balls.filter(x => x.t - t0 > 0.27 && x.t - t0 < 0.25 + 1.08);
    if (rolling.length > 6) { const h = Math.floor(rolling.length / 2), v1 = Math.abs(rolling[h].g.x - rolling[0].g.x) / (rolling[h].t - rolling[0].t), v2 = Math.abs(rolling[rolling.length - 1].g.x - rolling[h].g.x) / (rolling[rolling.length - 1].t - rolling[h].t);
      check(v2 < v1, `the roll does not slow down (${v1.toFixed(0)} → ${v2.toFixed(0)} px/s)`); }
    const last = tr[tr.length - 1].g;
    check(last.ball === 0 && ['walk', 'sniff', 'leave'].includes(last.st), 'the hedgehog did not unroll: ' + JSON.stringify(last));
    console.log(`      surprise_lamb ${d.name}: rolled ${dx.toFixed(0)} px, ${dr.toFixed(2)} rad in ${(balls[balls.length - 1].t - t0).toFixed(2)} s → ${last.st}`);
  }
  if (kind === 'fireflies') {   // MECHANICS §garden: 'loop' (a circle loopR above the tap point in loopTime), then 'zip' up and away, then gone
    const C = await page.evaluate(() => ({ loopR: TB.CONFIG.loopR, loopTime: TB.CONFIG.loopTime, away: TB.CONFIG.awayTime }));
    await page.waitForFunction(() => { const tr = window.__tr, l = tr[tr.length - 1]; return l && l.ntapped === 0 && tr.some(x => x.b && x.b.st === 'zip'); }, null, { timeout: 15000, polling: 'raf' }).catch(() => {});
    const tr = await page.evaluate(() => { cancelAnimationFrame(window.__trRaf); return window.__tr; });
    const bs = tr.filter(x => x.b), loops = bs.filter(x => x.b.st === 'loop'), zips = bs.filter(x => x.b.st === 'zip');
    check(bs.length && bs[0].b.st === 'loop', 'the tapped butterfly did not start a loop: ' + JSON.stringify(bs[0]));
    check(loops.length > 3 && zips.length > 3, `butterfly states: ${loops.length} loop frames, ${zips.length} zip frames`);
    const lt = loops[loops.length - 1].t - loops[0].t;
    check(Math.abs(lt - C.loopTime) < 0.15, `loop lasted ${lt.toFixed(2)} s (want ${C.loopTime})`);
    const rr = loops.map(x => Math.hypot(x.b.x - x.b.lx, x.b.y - x.b.ly));
    check(rr.every(r => Math.abs(r - C.loopR) < 10), `the loop is not a circle of r ${C.loopR}: ` + rr.map(Math.round).join(','));
    const ys = loops.map(x => x.b.y), xs = loops.map(x => x.b.x);
    check(Math.max(...ys) - Math.min(...ys) > C.loopR * 1.4 && Math.max(...xs) - Math.min(...xs) > C.loopR * 1.4, 'the loop does not go all the way round');
    check(zips[zips.length - 1].b.y < zips[0].b.y - 80, `the butterfly did not fly up and away (y ${zips[0].b.y.toFixed(0)} → ${zips[zips.length - 1].b.y.toFixed(0)})`);
    const lastT = tr[tr.length - 1];
    check(lastT.ntapped === 0, 'the tapped butterfly never left (still in w.fireflies)');
    check(zips[zips.length - 1].t - zips[0].t <= C.away + 0.2, `fly-away lasted ${(zips[zips.length - 1].t - zips[0].t).toFixed(2)} s (cap awayTime ${C.away})`);
    console.log(`      surprise_fireflies ${d.name}: loop ${lt.toFixed(2)} s r ${Math.min(...rr).toFixed(0)}–${Math.max(...rr).toFixed(0)}, flew away in ${(zips[zips.length - 1].t - zips[0].t).toFixed(2)} s, ${tr[0].nf} → ${lastT.nf} butterflies`);
  }
  if (kind === 'bird') await page.evaluate(() => cancelAnimationFrame(window.__trRaf));
  check(!evs.some(e => e.type === 'ring' || e.type === 'wrong'), `${kind} tap rang a drum: ` + types(evs));
  check(await page.evaluate(() => TB.debug.world.misses) === 0, kind + ' tap counted as a miss');
  // the asked drum still works while the surprise is around
  await waitAsk(page);
  const i = await info(page);
  const n1 = await evLen(page);
  await tap(cdp, page, i.at);
  await page.waitForTimeout(300);
  evs = await evSince(page, n1);
  check(evs.some(e => e.type === 'right' && e.id === i.a), 'asked drum during the ' + kind + ': ' + types(evs));
}
T.language_switch = async ({ page, url, d }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, url + '?mute=1&seed=5&age=4');
  await tapEl(page, '.title-top [data-lang="vi"]');
  await page.waitForTimeout(200);
  let s = await page.evaluate(() => ({ html: document.documentElement.lang, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, play: document.getElementById('btnPlay').getAttribute('aria-label'), age: document.getElementById('titleAge').textContent, title: document.title, saved: TB.debug.getState().settings.lang }));
  check(s.html === 'vi' && /Cú Tutu/.test(s.logo) && /Ban Nhạc Nấm/.test(s.logo) && s.play === 'Chơi' && s.saved === 'vi', 'VI not applied on title: ' + JSON.stringify(s));
  check(/Ban Nhạc Nấm|Cú Tutu/.test(s.title), 'VI document title: ' + s.title);
  await shot(page, d, 'a-title-vi');
  await tapEl(page, '#btnPlay');
  await page.evaluate(() => window.__qa.hook());
  await page.evaluate(() => { const w = TB.debug.world; w.levels[0] = 'colors'; w.startLevel(0); });
  await waitAsk(page);
  await shot(page, d, 'b-vi-round');
  const vb = await page.evaluate(() => ({ bubble: document.getElementById('bubbleText').textContent, last: window.__asks.slice(-1)[0], said: window.__said.slice(-4) }));
  check(VI_CHARS.test(vb.bubble) && /nấm|bé/i.test(vb.bubble), 'bubble not Vietnamese: ' + vb.bubble);
  check(vb.last && vb.last.lang === 'vi', 'ask built in ' + (vb.last && vb.last.lang));
  check(vb.said.some(x => x.text === vb.bubble), 'the VI prompt was not sent to the voice: ' + JSON.stringify(vb.said));
  // back to English through pause → home
  await tapEl(page, '#btnPause');
  await page.waitForFunction(() => TB.debug.mode === 'paused');
  check(await page.evaluate(() => document.querySelector('#scrPause h2').textContent) !== 'Paused', 'pause title not translated');
  await tapEl(page, '#btnHome');
  await page.waitForFunction(() => TB.debug.mode === 'title');
  await tapEl(page, '.title-top [data-lang="en"]');
  await page.waitForTimeout(200);
  s = await page.evaluate(() => ({ html: document.documentElement.lang, logo: document.getElementById('logo1').textContent + ' ' + document.getElementById('logo2').textContent, play: document.getElementById('btnPlay').getAttribute('aria-label'), saved: TB.debug.getState().settings.lang }));
  check(s.html === 'en' && /Tutu/.test(s.logo) && /Mushroom Band/.test(s.logo) && s.play === 'Play' && s.saved === 'en', 'EN not restored: ' + JSON.stringify(s));
  await tapEl(page, '#btnPlay');
  await waitAsk(page, 25000);
  const eb = await page.evaluate(() => document.getElementById('bubbleText').textContent);
  check(!VI_CHARS.test(eb) && eb.length > 3, 'bubble not English after switching back: ' + eb);
  const all = await page.evaluate(() => window.__said.map(x => x.text).concat(TB.debug.voiceLog.map(x => x.text), [document.getElementById('bubbleText').textContent]));
  const banned = all.filter(t => BANNED.test(t));
  check(banned.length === 0, 'old-fork leftovers spoken: ' + JSON.stringify(banned.slice(0, 4)));
};
T.i18n_leftovers = async ({ page, cdp, url, d }) => {
  // every screen's DOM text (+ aria-labels, placeholders, alt, document.title), every i18n string and every spoken line, in
  // BOTH languages: no leftover of the kitchen / ice / drum forks (pots, kitten, cookie, frying pan, nồi, bếp, …)
  const bad = [];
  const grab = (where, lang) => page.evaluate(([w, l]) => {
    const out = [document.title];
    document.querySelectorAll('body *').forEach(el => {
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
      for (const n of el.childNodes) if (n.nodeType === 3 && n.textContent.trim()) out.push(n.textContent.trim());
      for (const at of ['aria-label', 'placeholder', 'alt', 'title']) if (el.getAttribute(at)) out.push(el.getAttribute(at));
    });
    return out.map(t => ({ where: w, lang: l, text: t }));
  }, [where, lang]);
  const scan = (arr) => arr.forEach(x => { if (BANNED.test(x.text) || RAW.test(x.text)) bad.push(`[${x.lang} ${x.where}] ${x.text.slice(0, 90)}`); });
  for (const lang of ['en', 'vi']) {
    await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
    await gotoTitle(page, `${url}?mute=1&seed=31&age=4&lang=${lang}`);
    // the i18n tables themselves
    const tab = await page.evaluate(l => TB.I18N.keys(l).map(k => [].concat(TB.I18N.raw(l, k) || [])
      .map(v => typeof v === 'string' ? v : JSON.stringify(v)).map(t => ({ where: 'i18n ' + k, lang: l, text: t }))).flat(), lang);
    // RAW would flag {params} in templates: only the ban list applies to the tables
    tab.forEach(x => { if (BANNED.test(x.text)) bad.push(`[${x.lang} ${x.where}] ${x.text.slice(0, 90)}`); });
    scan(await grab('title', lang));
    const g = await page.locator('#btnParents').boundingBox();
    await tap(cdp, page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 2300);
    await page.waitForTimeout(300);
    check(await visible(page, 'scrSettings'), lang + ': settings did not open');
    scan(await grab('settings', lang));
    await tapEl(page, '#btnSettingsDone');
    await tapEl(page, '#btnPlay');
    await page.evaluate(() => window.__qa.hook());
    await waitAsk(page, 25000);
    scan(await grab('play', lang));
    await tapEl(page, '#btnPause');
    await page.waitForFunction(() => TB.debug.mode === 'paused');
    scan(await grab('pause', lang));
    await tapEl(page, '#btnResume');
    await page.waitForFunction(() => TB.debug.mode === 'play');
    // run to Talk time with the bot, look at it, then let the bot play through the whole chapter's song + Talk
    await page.evaluate(() => { TB.debug.setBot(true, 1); TB.debug.setSpeed(8); });
    await page.waitForFunction(() => { if (TB.debug.world.state === 'talk' && document.querySelectorAll('#talkChoices button').length) { TB.debug.setSpeed(1); return true; } return false; }, null, { timeout: 180000, polling: 'raf' });
    await page.waitForTimeout(400);
    scan(await grab('talk', lang));
    if (lang === 'vi') await shot(page, d, 'i-talk-vi');
    await page.waitForFunction(() => TB.debug.world.state !== 'talk', null, { timeout: 30000 });
    await page.evaluate(() => TB.debug.setBot(false));
    const lines = await page.evaluate(() => window.__said.map(x => ({ text: x.text, lang: x.lang })).concat(TB.debug.voiceLog.map(x => ({ text: x.text, lang: x.lang }))));
    scan(lines.map(x => ({ where: 'voice', lang: x.lang, text: x.text })));
    check(lines.length > 5, lang + ': too few voice lines: ' + lines.length);
    if (lang === 'vi') check(lines.filter(x => VI_CHARS.test(x.text)).length / lines.length > 0.9, 'VI voice lines not Vietnamese: ' + JSON.stringify(lines.filter(x => !VI_CHARS.test(x.text)).slice(0, 4)));
  }
  check(bad.length === 0, bad.length + ' leftover / raw strings: ' + [...new Set(bad)].slice(0, 8).join(' | '));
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
  check(keys.includes('tb:settings') && keys.every(k => k.startsWith('tb:')), 'storage keys not under tb: — ' + keys.join(','));
  await gotoTitle(page, url + '?mute=1');
  let s = await page.evaluate(() => ({ st: TB.debug.getState().settings, age: document.getElementById('titleAge').textContent, html: document.documentElement.lang, vol: document.getElementById('optVolume').value, music: document.getElementById('optMusic').checked, sfx: document.getElementById('optSfx').checked, name: document.getElementById('inpName').value }));
  check(s.st.age === 6 && s.st.lang === 'vi' && s.st.name === 'Mầm' && Math.abs(s.st.volume - 0.4) < 1e-6 && s.st.music === false && s.st.sfx === false, 'settings not kept across reload: ' + JSON.stringify(s.st));
  check(/6/.test(s.age) && s.html === 'vi' && s.vol === '40' && !s.music && !s.sfx && s.name === 'Mầm', 'reloaded UI does not show the saved settings: ' + JSON.stringify(s));
  // the name reaches the lines ({child})
  check(await page.evaluate(() => { for (let k = 0; k < 60; k++) if (/Mầm/.test(TB.I18N.t('vi', 'great', {}))) return true; return false; }), 'child name never used by t("great")');
  // URL flags are session-only: they apply but are never saved — even when a setting is changed while they are active
  await gotoTitle(page, url + '?mute=1&age=3&lang=en&speed=2&seed=4');
  s = await page.evaluate(() => ({ age: document.getElementById('titleAge').textContent, html: document.documentElement.lang, wage: TB.debug.world.age }));
  check(/3/.test(s.age) && s.html === 'en', 'URL flags not applied: ' + JSON.stringify(s));
  await tap(cdp, page, { x: g.x + g.width / 2, y: g.y + g.height / 2 }, 2300);
  await page.waitForTimeout(300);
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '55'; v.dispatchEvent(new Event('input', { bubbles: true })); });
  await page.fill('#inpName', 'Mam');
  await tapEl(page, '#btnSettingsDone');
  await tapEl(page, '#btnPlay');
  await page.waitForFunction(() => TB.debug.world.state === 'intro' || TB.debug.world.state === 'round', null, { timeout: 15000 });
  const playAge = await page.evaluate(() => TB.debug.world.age);
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('tb:settings')));
  check(playAge === 3, '?age=3 not played: ' + playAge);
  check(stored.age === 6 && stored.lang === 'vi' && stored.speed === undefined && stored.mute === undefined, 'URL flags leaked into saved settings: ' + JSON.stringify(stored));
  check(Math.abs(stored.volume - 0.55) < 1e-6 && stored.name === 'Mam', 'settings changed under URL flags not saved: ' + JSON.stringify(stored));
  await gotoTitle(page, url + '?mute=1');
  s = await page.evaluate(() => ({ st: TB.debug.getState().settings, html: document.documentElement.lang, age: document.getElementById('titleAge').textContent, speed: TB.debug.getState().speed }));
  check(s.st.age === 6 && s.html === 'vi' && /6/.test(s.age) && s.speed === 1, 'flags stuck after reload without them: ' + JSON.stringify(s));
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
};
T.audio_chain_volume = async ({ page, url }) => {
  await page.evaluate(() => { try { localStorage.clear(); } catch (e) {} });
  await gotoTitle(page, url + '?seed=3&novoice=1');
  await tapEl(page, '#btnPlay');   // the unlock gesture
  await page.waitForTimeout(400);
  let a = await page.evaluate(() => { const A = TB.debug.audio(); return A.ctx ? { state: A.ctx.state, master: A.master.gain.value, user: A.user.gain.value, thr: A.comp && A.comp.threshold.value, ratio: A.comp && A.comp.ratio.value, sfx: A.sfx.gain.value, vol: A.volume, chain: !!(A.master && A.comp && A.user && A.sfx && A.music && A.amb) } : null; });
  check(a && a.chain, 'audio chain missing: ' + JSON.stringify(a));
  check(a.thr <= -12 && a.ratio >= 2, 'compressor not set: ' + JSON.stringify(a));
  check(Math.abs(a.user - 1.6) < 0.05 && Math.abs(a.master - 1) < 0.05, 'loud makeup gain not applied: ' + JSON.stringify(a));
  await page.waitForFunction(() => TB.debug.world.state === 'round', null, { timeout: 15000 });
  await tapEl(page, '#btnPause');
  await page.waitForTimeout(200);
  for (let k = 0; k < 3; k++) { await tapEl(page, '#btnVolDown'); await page.waitForTimeout(120); }
  await page.waitForTimeout(400);
  a = await page.evaluate(() => ({ user: TB.debug.audio().user.gain.value, vol: TB.debug.getState().settings.volume, label: document.getElementById('volLevel').textContent, stored: JSON.parse(localStorage.getItem('tb:settings') || '{}').volume }));
  check(Math.abs(a.vol - 0.7) < 1e-6 && Math.abs(a.stored - 0.7) < 1e-6 && a.label === '70%', 'pause − did not set / save 70 %: ' + JSON.stringify(a));
  check(Math.abs(a.user - 0.7 * 1.6) < 0.08, 'user gain does not follow the volume: ' + JSON.stringify(a));
  // the settings slider: 30 % → user gain 0.48, saved
  await tapEl(page, '#btnHome');
  await page.waitForFunction(() => TB.debug.mode === 'title');
  await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = '30'; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.waitForTimeout(400);
  a = await page.evaluate(() => ({ user: TB.debug.audio().user.gain.value, stored: JSON.parse(localStorage.getItem('tb:settings') || '{}').volume }));
  check(Math.abs(a.stored - 0.3) < 1e-6 && Math.abs(a.user - 0.48) < 0.06, 'slider 30 %: ' + JSON.stringify(a));
  await gotoTitle(page, url + '?seed=3&novoice=1');
  await tapEl(page, '#btnPlay');
  await page.waitForTimeout(500);
  a = await page.evaluate(() => ({ user: TB.debug.audio().user.gain.value, vol: TB.debug.getState().settings.volume, slider: document.getElementById('optVolume').value }));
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
  check(evs.some(e => e.type === 'right'), 'swipe from the asked drum: ' + types(evs));
  check(await page.evaluate(() => TB.debug.mode) === 'play', 'releasing a swipe over the pause button paused the game');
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
    await page.evaluate(() => { TB.debug.startGame(); });
    const played = await page.evaluate(() => TB.debug.world.age);
    const shown = (s.title.match(/[\d.]+\+?/) || [''])[0];
    if (played !== want || shown.replace('+', '') !== String(want)) bad.push(`?age=${q}: plays ${played}, title shows "${s.title.trim()}"`);
  }
  check(bad.length === 0, 'the title age differs from the age played: ' + bad.join('; '));
};

T.world_floes = async ({ page, cdp, url, d }) => {
  // DESIGN §T / MECHANICS §garden: every mushroom has rip (dew spray off the mossy stump) + floeTilt (tiny stump settle); a `splash` (landing
  // clatter) follows each `land`; rip = 1 on landing, decays in CONFIG.ripT; floeTilt changes, |floeTilt| ≤ floeTiltAmp (0.01);
  // main calls world.setWind every frame
  await setupRound(page, url, { seed: 23 });
  await page.evaluate(() => { const w = TB.debug.world; if (!w.__sw) { const o = w.setWind; w.__sw = 0; w.setWind = function (v) { w.__sw++; return o.apply(this, arguments); }; } });
  const f0 = await page.evaluate(() => TB.debug.world.drums.filter(c => c.state === 'stand').map(c => ({ id: c.id, rip: c.rip, ft: c.floeTilt, prip: c._prip, pft: c._pfloeTilt })));
  check(f0.length && f0.every(c => typeof c.rip === 'number' && isFinite(c.rip) && typeof c.ft === 'number' && isFinite(c.ft) && typeof c.prip === 'number' && typeof c.pft === 'number'), 'drum fields rip / floeTilt / _prip / _pfloeTilt: ' + JSON.stringify(f0));
  await page.waitForTimeout(900);
  const f1 = await page.evaluate(() => ({ d: TB.debug.world.drums.filter(c => c.state === 'stand').map(c => ({ id: c.id, ft: c.floeTilt })), amp: TB.CONFIG.floeTiltAmp, ripT: TB.CONFIG.ripT, sw: TB.debug.world.__sw }));
  check(f1.d.some(c => Math.abs(c.ft - (f0.find(q => q.id === c.id) || {}).ft) > 1e-4), 'floeTilt does not change (the shelf settle is frozen): ' + JSON.stringify([f0, f1.d]));
  check(f1.d.every(c => Math.abs(c.ft) <= f1.amp + 1e-6), 'floeTilt beyond CONFIG.floeTiltAmp: ' + JSON.stringify(f1));
  check(f1.sw >= 10, 'world.setWind not called every frame (' + f1.sw + ' calls in 0.9 s)');
  // record each drum's rip at the moment of its land / splash event (world time is dt-capped on a slow headless box)
  await page.evaluate(() => { const w = TB.debug.world; window.__rips = []; const o = w._emit; w._emit = function (e) { if (e.type === 'land' || e.type === 'splash') { const c = w.drumById(e.id); window.__rips.push({ type: e.type, id: e.id, rip: c ? c.rip : -1 }); } return o.call(this, e); }; });
  const i = await info(page);
  const n0 = await evLen(page);
  await tap(cdp, page, i.at);
  await page.waitForFunction(([n, id]) => window.__ev.slice(n).some(e => e.type === 'land' && e.id === id), [n0, i.a], { timeout: 5000, polling: 'raf' });
  const rr = await page.evaluate(() => window.__rips.slice());
  check(rr.length && rr.every(x => x.rip === 1), 'rip at land / splash is not 1: ' + JSON.stringify(rr));
  const tl = await page.evaluate(() => TB.debug.world.time);   // world seconds (frames are dt-capped on a slow box)
  await page.waitForFunction(t => TB.debug.world.time >= t, tl + f1.ripT + 0.1, { timeout: 15000, polling: 'raf' });
  const r2 = await page.evaluate(id => { const c = TB.debug.world.drumById(id); return c ? c.rip : 0; }, i.a);
  check(r2 < 0.05, `rip still ${r2} after ${f1.ripT} s`);
  // let a full round finish: every land has its splash (same id, right after), and a splash is never alone
  await finishRoundByTaps(cdp, page);
  const evs = await evSince(page, n0);
  const lands = evs.filter(e => e.type === 'land'), spl = evs.filter(e => e.type === 'splash');
  check(lands.length >= 1, 'no land events: ' + types(evs));
  const bad = [];
  evs.forEach((e, k) => { if (e.type === 'land') { const nx = evs[k + 1]; if (!nx || nx.type !== 'splash' || nx.id !== e.id || Math.abs(nx.x - e.x) > 0.5) bad.push(k + ':' + e.id); } });
  check(bad.length === 0 && spl.length === lands.length, `land → splash pairs (lands ${lands.length}, splashes ${spl.length}, unpaired ${bad.join(',')})`);
  console.log(`      world_floes ${d.name}: ${lands.length} landings, ${spl.length} splashes, setWind ${f1.sw}×/0.9 s`);
};
T.rain_outdoor = async ({ page, cdp, url, d }) => {
  // DESIGN §T.4 / MECHANICS §garden: OUTDOOR rain — drops fall over the WHOLE screen (never flagged pane, never clipped),
  // each lands on the lawn band (weather.setShore ← render env lawn) and leaves a small splash ring there (≤ SPLASH_MAX);
  // no glass beads (ambient drips); a mushroom landing throws a front splash ring + water droplets (kind 'drip', sprite 'drop')
  await setupRound(page, url, { seed: 25, level: 2 });
  await page.evaluate(() => TB.debug.setSpeed(4));
  await page.waitForFunction(() => { const a = TB.debug.weather.ambient; return a.env === 'rain' && a.envMix >= 0.999; }, null, { timeout: 20000, polling: 'raf' });
  await page.evaluate(() => TB.debug.setSpeed(1));
  await page.evaluate(() => {
    const r = TB.debug.render(), g = r.g, W = TB.debug.weather; window.__pq = { clippedDrops: 0, draws: 0, rings: [], maxRings: 0, beads: 0, pane: 0, dropsDrawn: 0 };
    let depth = 0, clipAt = -1;
    const os = g.save, orr = g.restore, oc = g.clip;
    g.save = function () { depth++; return os.apply(this, arguments); };
    g.restore = function () { depth--; if (clipAt > depth) clipAt = -1; return orr.apply(this, arguments); };
    g.clip = function () { if (clipAt < 0) clipAt = depth; return oc.apply(this, arguments); };
    const op = r._particles;
    r._particles = function (list, layer) {
      const q = window.__pq, drawn = (list || []).filter(p => (p.layer || 'back') === layer && p.alpha > 0.01);
      q.draws++;
      const dr = drawn.filter(p => p.type === 'drop' && p.kind !== 'drip').length; q.dropsDrawn += dr;
      if (dr && clipAt >= 0) q.clippedDrops++;
      const ps = W.particles || [], rings = ps.filter(p => p.kind === 'ring' && (p.layer || 'back') === 'back');
      q.maxRings = Math.max(q.maxRings, rings.length);
      rings.forEach(p => { if (q.rings.length < 400 && p.age < 0.05) q.rings.push([p.x, p.y]); });
      q.beads += ps.filter(p => p.kind === 'drip' && (p.layer || 'back') === 'back').length;
      q.pane += ps.filter(p => p.pane).length;
      return op.apply(this, arguments);
    };
  });
  await page.waitForTimeout(2000);
  const q = await page.evaluate(() => {
    const W = TB.debug.weather, ps = W.particles || [], E = TB.debug.render()._env, band = W._shore(), Wd = TB.debug.view().W;
    const drops = ps.filter(p => p.type === 'drop' && p.kind !== 'drip');
    return { pq: window.__pq, band, lawn: E && E.lawn, W: Wd, groundY: TB.debug.world.layout.groundY, nDrop: drops.length,
      left: drops.filter(p => p.x < Wd / 3).length, right: drops.filter(p => p.x > 2 * Wd / 3).length, high: drops.filter(p => p.y < band.y0 * 0.5).length,
      lyOut: drops.filter(p => p.ly < band.y0 - 0.5 || p.ly > band.y1 + 0.5).length, panes: (E && E.panes || []).length, max: TB.debug.weather.constructor.SPLASH_MAX || 14 };
  });
  const ringsOut = q.pq.rings.filter(([x, y]) => y < q.band.y0 - 0.5 || y > q.band.y1 + 0.5);
  check(q.lawn && Math.abs(q.band.y0 - q.lawn.y0) < 1, 'weather lawn band does not follow the env lawn: ' + JSON.stringify({ band: q.band, lawn: q.lawn }));
  check(q.nDrop >= 20, 'rain chapter: only ' + q.nDrop + ' drops');
  check(q.left > 0 && q.right > 0 && q.high > 0, 'rain does not cover the whole garden: ' + JSON.stringify({ left: q.left, right: q.right, high: q.high }));
  check(q.pq.pane === 0 && q.panes === 0, `pane particles / window panes outdoors: ${q.pq.pane} / ${q.panes}`);
  check(q.pq.beads === 0, q.pq.beads + ' ambient glass-bead drips (back layer) outdoors');
  check(q.pq.dropsDrawn > 0 && q.pq.clippedDrops === 0, `rain drawn inside a clip (${q.pq.clippedDrops} of ${q.pq.draws} draws)`);
  check(q.lyOut === 0, q.lyOut + ' drops would land off the lawn band ' + JSON.stringify(q.band));
  check(q.pq.rings.length > 0, 'no splash rings on the lawn in 2 s of rain');
  check(ringsOut.length === 0, 'splash rings off the lawn band: ' + JSON.stringify(ringsOut.slice(0, 4)) + ' band ' + JSON.stringify(q.band));
  check(q.pq.maxRings <= 14, 'more than SPLASH_MAX (14) ambient rings: ' + q.pq.maxRings);
  // a right tap → the mushroom lands → splash event → a front ring + droplets thrown UP (sprite drop, kind drip)
  const i = await info(page);
  await page.evaluate(() => { const W = TB.debug.weather, o = W.burst; window.__bs = []; W.burst = function (x, y, opt) { const n0 = W.particles.length; const r = o.apply(this, arguments);
    if (opt && opt.kind === 'splash') window.__bs.push({ x, y, ps: W.particles.slice(-((opt.n || 8))).map(p => ({ kind: p.kind, sprite: p.sprite, vy: p.vy, layer: p.layer })), n0 }); return r; }; });
  await tap(cdp, page, i.at);
  await page.waitForFunction(() => window.__bs.length > 0, null, { timeout: 5000, polling: 'raf' }).catch(() => {});
  const bs = await page.evaluate(() => window.__bs.slice());
  check(bs.length > 0, 'no splash burst after a mushroom landing');
  if (bs.length) {
    const ps = bs[0].ps, ring = ps.filter(p => p.kind === 'ring' && p.layer === 'front'), dr = ps.filter(p => p.kind === 'drip');
    check(ring.length === 1 && dr.length >= 1 && dr.every(p => p.sprite === 'drop' && p.vy < 0), 'splash burst is not a front ring + upward droplets: ' + JSON.stringify(ps));
  }
  await shot(page, d, 'r-rain-outdoor');
  console.log(`      rain_outdoor ${d.name}: drops ${q.nDrop} (L ${q.left} / R ${q.right} / high ${q.high}), lawn ${q.band.y0.toFixed(0)}–${q.band.y1.toFixed(0)}, new rings ${q.pq.rings.length}, max rings ${q.pq.maxRings}`);
};
T.weather_chapters = async ({ page, url, d }) => {
  // DESIGN §0.4: chapters 1..4 → weather.ambient.env sunny → breezy → rain → rainbow; wind is high in the breezy chapter and
  // reaches the world (world.wind follows ambient.wind); rain drops in the rain chapter; a rainbow in the last one
  await setupRound(page, url, { seed: 24, level: 0 });
  const want = ['sunny', 'breezy', 'rain', 'rainbow'], got = [];
  for (let lv = 0; lv < 4; lv++) {
    if (lv > 0) await page.evaluate(l => { const w = TB.debug.world; w.levels[l] = 'colors'; w.startLevel(l); }, lv);
    await page.evaluate(() => TB.debug.setSpeed(4));
    await page.waitForFunction(m => { const a = TB.debug.weather.ambient; return a.env === m && a.envMix >= 0.999; }, want[lv], { timeout: 20000, polling: 'raf' }).catch(() => {});
    await page.waitForTimeout(500);
    const smp = [];
    for (let k = 0; k < 10; k++) {
      smp.push(await page.evaluate(() => { const W = TB.debug.weather, a = W.ambient, ps = W.particles || []; const cnt = {}; ps.forEach(p => { const ty = p.kind === 'drip' ? 'burst-drip' : p.type; cnt[ty] = (cnt[ty] || 0) + 1; if (p.sprite && p.sprite !== p.type) cnt['@' + p.sprite] = (cnt['@' + p.sprite] || 0) + 1; });
        return { pane: ps.filter(p => p.pane).length, env: a.env, mix: a.envMix, wind: a.wind, wwind: TB.debug.world.wind, rain: a.rain, rb: a.rainbowA, moonA: a.moonA, starsA: a.starsA, cnt, n: ps.length, mood: TB.debug.getState().weather }; }));
      await page.waitForTimeout(120);
    }
    await page.evaluate(() => TB.debug.setSpeed(1));
    const last = smp[smp.length - 1], avgW = smp.reduce((a, b) => a + b.wind, 0) / smp.length, maxDiff = Math.max(...smp.map(x => Math.abs(x.wind - x.wwind)));
    const types_ = Object.keys(smp.reduce((o, x) => Object.assign(o, x.cnt), {}));
    got.push({ env: last.env, wind: +avgW.toFixed(2), rain: +last.rain.toFixed(2), rb: +last.rb.toFixed(2), parts: types_.join('/'), n: last.n });
    check(last.env === want[lv] && last.mood === want[lv], `chapter ${lv + 1}: ambient.env ${last.env} (want ${want[lv]})`);
    check(maxDiff < 0.08, `chapter ${lv + 1}: world.wind does not follow weather.ambient.wind (max diff ${maxDiff.toFixed(3)})`);
    check(last.moonA === 0 && last.starsA === 0, `chapter ${lv + 1}: moon / stars shown: ` + JSON.stringify(last));
    check(last.n <= 120, `chapter ${lv + 1}: ${last.n} particles (cap 120)`);
    if (lv === 1) check(avgW > 0.6, 'breezy chapter wind ' + avgW.toFixed(2) + ' (want ≈ 0.9)');
    if (lv === 0 || lv === 3) check(avgW < 0.45, `chapter ${lv + 1} wind ${avgW.toFixed(2)} (want ≈ 0.15)`);
    if (lv === 2) { check(last.rain > 0.5, 'rain chapter: ambient.rain ' + last.rain); check(types_.includes('drop'), 'rain chapter: no drop particles: ' + types_.join(',')); }
    if (lv !== 2) check(!types_.includes('drop') || lv === 3, `chapter ${lv + 1}: rain drops outside the rain chapter`);
    if (lv === 0) check(types_.includes('glint'), 'sunny chapter: no glint particles: ' + types_.join(','));
    if (lv === 1) check(types_.includes('leaf'), 'breezy chapter: no leaf particles: ' + types_.join(','));
    if (lv === 1) check(types_.includes('petal') || types_.includes('@petal'), 'breezy chapter: no petal particles (sprite petal): ' + types_.join(','));
    if (lv === 2) check(!types_.includes('pane') && !smp.some(x => x.pane), 'rain chapter: pane particles outdoors');
    if (lv === 3) check(last.rb > 0.2, 'rainbow chapter: rainbowA ' + last.rb);
    await shot(page, d, 'w' + lv + '-' + want[lv]);
  }
  // every weather sprite name rasterizes (petal + splash are new in the garden)
  const noSpr = await page.evaluate(() => { const S = (TB.Weather && TB.Weather.SPRITES) || []; return { n: S.length, bad: S.filter(n => !TB.Assets.sprite(n === 'star' ? 'pstar' : n, 32)) }; });
  check(noSpr.n >= 10 && noSpr.bad.length === 0, 'weather sprites that do not load: ' + JSON.stringify(noSpr));
  console.log(`      weather_chapters ${d.name}: ` + JSON.stringify(got));
};

const CORE = ['boot_title', 'tap_right', 'tap_wrong', 'swipe_from_right', 'swipe_from_sky', 'rim_tap', 'tap_sky_soft', 'song_swipe', 'song_band_press', 'rotate_mid_round', 'rotate_bouncing', 'surprise_lamb', 'surprise_bird', 'surprise_fireflies', 'world_floes', 'rain_outdoor'];
const EXTRA = ['two_misses_hint', 'assist_young', 'beat_count', 'beat_nudge', 'rotate_beat', 'animal_prompt', 'cymbal_tap', 'song_tap', 'song_auto', 'tutu_repeat', 'talk_time_tap', 'pause_resume', 'visibility_pause',
  'second_finger_ignored', 'language_switch', 'i18n_leftovers', 'parent_gate', 'settings_persist', 'audio_chain_volume', 'release_over_hud', 'url_age_shown', 'weather_chapters'];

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
      let st = ''; try { st = JSON.stringify(await page.evaluate(() => { const s = TB.debug.getState(); return { mode: s.mode, state: s.state, phase: s.phase, topic: s.topic, round: s.round, step: s.step, drums: s.drums, W: s.W, H: s.H }; })); } catch (x) { /* ignore */ }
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
    // the chapter weather of a real session: record every distinct weather.ambient.env (sunny → breezy → rain → rainbow)
    await page.waitForFunction(() => window.TB && TB.debug && TB.debug.weather && TB.debug.weather.ambient, null, { timeout: 30000, polling: 50 });
    await page.evaluate(() => { window.__envs = []; const f = () => { const a = TB.debug.weather.ambient, e = a && a.envMix >= 0.999 ? a.env : null; if (e && window.__envs[window.__envs.length - 1] !== e) window.__envs.push(e); if (TB.debug.mode !== 'done') requestAnimationFrame(f); }; f(); });
    await page.waitForFunction(() => window.TB && TB.debug && TB.debug.mode === 'done', null, { timeout: 600000, polling: 500 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: path.join(OUT, `bot-age${r.age}-${r.lang}-done.png`) });
    const res = await page.evaluate(() => ({ stats: TB.debug.stats, levels: TB.debug.world.levels, age: TB.debug.world.age, asks: window.__asks, said: window.__said.map(x => ({ text: x.text, lang: x.lang })), log: TB.debug.voiceLog.slice(), doneVisible: !document.getElementById('scrDone').classList.contains('hidden'), doneTitle: document.getElementById('doneTitle').textContent, stars: TB.debug.world.stars, bubbles: [] }));
    const s = res.stats;
    const secs = ((Date.now() - t0) / 1000).toFixed(0);
    check(res.age === r.age, 'played age ' + res.age);
    const envs = await page.evaluate(() => window.__envs.slice());
    check(/sunny,breezy,rain,rainbow/.test(envs.join(',')), 'chapter weather sequence: ' + envs.join(' → '));
    check(res.doneVisible && res.doneTitle && !RAW.test(res.doneTitle), 'done screen: ' + JSON.stringify(res.doneTitle));
    const doneTxt = await page.evaluate(() => document.getElementById('scrDone').textContent.replace(/\s+/g, ' ').trim());
    check(!BANNED.test(doneTxt) && !RAW.test(doneTxt), 'done screen text: ' + doneTxt);
    check(s.rounds >= 12 && s.correct >= 24 && s.talks >= 4 && s.songs >= 12, 'session too short: ' + JSON.stringify(s));
    const saidSet = new Set(res.said.map(x => x.lang + '|' + x.text));
    const missing = res.asks.filter(a => !saidSet.has(a.lang + '|' + a.text));
    check(res.asks.length >= 24, 'too few prompts built: ' + res.asks.length);
    check(res.asks.every(a => a.lang === r.lang), 'prompts in the wrong language: ' + JSON.stringify(res.asks.filter(a => a.lang !== r.lang).slice(0, 2)));
    check(missing.length === 0, `${missing.length}/${res.asks.length} prompts never reached the voice: ` + JSON.stringify(missing.slice(0, 2)));
    const raw = res.said.filter(x => !x.text || RAW.test(x.text));
    check(raw.length === 0, 'spoken lines with a raw key / {param} / undefined: ' + JSON.stringify(raw.slice(0, 4)));
    const ban = res.said.concat(res.log).filter(x => BANNED.test(x.text));
    check(ban.length === 0, 'old-fork leftovers spoken (kitchen / ice / drum words): ' + JSON.stringify(ban.slice(0, 4).map(x => x.text)));
    check(s.rounds > 0 && res.stars > 0, 'no stars after the session: ' + res.stars);
    check(res.log.length > 0 && res.log.every(x => x.lang === r.lang), 'voice log language: ' + JSON.stringify(res.log.filter(x => x.lang !== r.lang).slice(0, 2)));
    const logSet = new Set(res.log.map(x => x.text));
    const tail = res.asks.slice(-10).filter(a => !logSet.has(a.text));
    check(tail.length === 0, 'TB.debug.voiceLog misses recent prompts: ' + JSON.stringify(tail.slice(0, 2)));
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
    const after = await page.evaluate(() => ({ mode: TB.debug.mode, sessions: TB.debug.stats.sessions, st: TB.debug.world.state, title: !document.getElementById('scrTitle').classList.contains('hidden'), stars: document.getElementById('titleStars').textContent }));
    if (again) check(after.mode === 'play' && after.sessions === 2 && after.st !== 'sessionDone', 'Play again did not start a new session: ' + JSON.stringify(after));
    else check(after.mode === 'title' && after.title && +after.stars > 0, 'Home from the done screen: ' + JSON.stringify(after));
    check(errors.length === 0, 'errors: ' + errors.slice(0, 3).join(' | '));
    record(d.name, name, true, '');
    console.log(`      ${name}: ${secs}s, topics ${res.levels.join('/')}, rounds ${s.rounds}, right ${s.correct}, wrong ${s.wrong}, brushes ${s.brushes}, hints ${s.hints}, assists ${s.assists}, songs ${s.songs} (auto ${s.songAuto}), talks ${s.talks}, surprises ${s.lambTaps}/${s.birdTaps}/${s.fireflyTaps}, prompts ${res.asks.length}, voice lines ${res.said.length}`);
  } catch (e) {
    let st = ''; try { st = JSON.stringify(await page.evaluate(() => TB.debug.getState())); } catch (x) { /* ignore */ }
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
