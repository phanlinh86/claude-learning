// Functional QA helpers (report-only probes; independent of tests/e2e/functional.js).
// Outputs: tests/out/qa/ (git-ignored).
require('fs').mkdirSync(require('path').join(__dirname, '..', 'out', 'qa'), { recursive: true });
// Real CDP touch events, isMobile/hasTouch contexts, an optional fake speech engine with a realistic speaking rate.
const { chromium } = require('playwright');
const serve = require('../e2e/serve');

const DEVICES = {
  'iphone-portrait': { viewport: { width: 393, height: 852 }, dpr: 3 },
  'iphone-landscape': { viewport: { width: 852, height: 393 }, dpr: 3 },
  'ipad-portrait': { viewport: { width: 820, height: 1180 }, dpr: 2 },
  'ipad-landscape': { viewport: { width: 1180, height: 820 }, dpr: 2 }
};

// Fake speechSynthesis: one utterance at a time, onstart after `lat` ms, duration = base + msPerChar * chars / rate.
// Records what was really handed to the engine, what started, ended and was cut.
const FAKE = (cfg) => {
  const C = Object.assign({ base: 250, perChar: 75, lat: 40 }, cfg || {});
  window.__synth = { spoke: [], started: [], ended: [], cut: [] };
  const S = { speaking: false, pending: false, paused: false, _q: [], _cur: null, onvoiceschanged: null };
  const voices = [{ name: 'Samantha', lang: 'en-US', localService: true }, { name: 'Linh', lang: 'vi-VN', localService: true }];
  S.getVoices = () => voices; S.addEventListener = () => {}; S.pause = () => { S.paused = true; }; S.resume = () => { S.paused = false; };
  const next = () => {
    if (S._cur || !S._q.length) { S.speaking = !!S._cur; S.pending = S._q.length > 0; return; }
    const u = S._cur = S._q.shift(); S.speaking = true; S.pending = S._q.length > 0;
    u._t0 = performance.now(); u._dur = C.base + C.perChar * u.text.length / (u.rate || 1);
    u._st = setTimeout(() => { if (S._cur !== u) return; window.__synth.started.push({ text: u.text, t: performance.now(), rate: u.rate, volume: u.volume }); if (u.onstart) u.onstart({}); }, C.lat);
    u._timer = setTimeout(() => { if (S._cur !== u) return; S._cur = null; window.__synth.ended.push({ text: u.text, t: performance.now() }); if (u.onend) u.onend({}); next(); }, C.lat + u._dur);
  };
  S.speak = u => { window.__synth.spoke.push({ text: u.text, t: performance.now() }); if (u.text.trim()) { S._q.push(u); setTimeout(next, 0); } else setTimeout(() => u.onend && u.onend({}), 5); };
  S.cancel = () => {
    const c = S._cur; S._cur = null; const q = S._q; S._q = [];
    if (c) { clearTimeout(c._timer); clearTimeout(c._st); window.__synth.cut.push({ text: c.text, t: performance.now(), el: Math.round(performance.now() - c._t0) }); if (c.onerror) c.onerror({ error: 'interrupted' }); }
    q.forEach(u => u.onerror && u.onerror({ error: 'canceled' }));
    S.speaking = false; S.pending = false;
  };
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, get: () => S });
  window.SpeechSynthesisUtterance = function (t) { this.text = t; this.lang = ''; this.rate = 1; this.pitch = 1; this.volume = 1; };
};

// world-event recorder (hooked once the world exists)
const HOOK = () => {
  window.__ev = [];
  window.__hook = () => {
    const w = BC.debug.world; if (!w || w.__qa2) return;
    const o = w._emit; w.__qa2 = true;
    w._emit = function (e) { const c = {}; for (const k in e) { const v = e[k]; if (v === null || typeof v !== 'object') c[k] = v; } c._t = w.time; c._wall = performance.now(); window.__ev.push(c); return o.call(this, e); };
  };
};

async function launch() { return chromium.launch(); }
async function open(browser, dev, { fake = null, errors = [] } = {}) {
  const d = DEVICES[dev];
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
  if (fake) await ctx.addInitScript(FAKE, fake === true ? {} : fake);
  await ctx.addInitScript(HOOK);
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
  page.on('pageerror', e => errors.push('pageerror: ' + String(e)));
  page.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  const cdp = await ctx.newCDPSession(page);
  return { ctx, page, cdp, errors, d };
}
async function boot(page, url) {
  await page.goto(url);
  await page.waitForFunction(() => window.BC && BC.debug && BC.debug.mode === 'title' && BC.debug.world, null, { timeout: 20000 });
  await page.evaluate(() => window.__hook());
}
const tp = (x, y, id = 1) => ({ x: Math.round(x), y: Math.round(y), id, radiusX: 6, radiusY: 6, force: 1 });
async function tap(cdp, page, p, hold = 70) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [tp(p.x, p.y)] });
  await page.waitForTimeout(hold);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function hold(cdp, page, p, ms) { return tap(cdp, page, p, ms); }
async function elCenter(page, sel) {
  const b = await page.locator(sel).first().boundingBox();
  if (!b) throw new Error('not visible ' + sel);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}
async function tapEl(cdp, page, sel, h = 70) { await page.waitForTimeout(120); return tap(cdp, page, await elCenter(page, sel), h); }
const READY = () => { const w = BC.debug.world, a = BC.debug.answer(); return w.interactive && w.phase === 'play' && a && a.id != null && !!BC.debug.isleScreen(a.id) && w.isles.filter(m => m.flight === w.flight).every(m => m.state === 'rest'); };
async function waitReady(page, { fast = 4, timeout = 40000 } = {}) {
  await page.evaluate(s => BC.debug.setSpeed(s), fast);
  await page.waitForFunction(READY, null, { timeout, polling: 'raf' });
  await page.evaluate(() => BC.debug.setSpeed(1));
  await page.waitForTimeout(150);
}
const evLen = page => page.evaluate(() => window.__ev.length);
const evSince = (page, n) => page.evaluate(n => window.__ev.slice(n), n);
const waitEv = (page, n0, type, timeout = 15000) => page.waitForFunction(([n, t]) => window.__ev.slice(n).some(e => e.type === t), [n0, type], { timeout, polling: 'raf' });
const state = page => page.evaluate(() => { const s = BC.debug.getState(); return { mode: s.mode, state: s.state, phase: s.phase, round: s.round, level: s.level, flight: s.flight, k: s.k, stars: s.stars, misses: s.misses, topic: s.topic, rocket: s.rocket }; });
/** a sky point (CSS px) that is a plain canvas pixel, off every isle, the rocket, the vine, surprises and the bubble / HUD */
const softPoint = page => page.evaluate(() => {
  const w = BC.debug.world, L = w.layout, v = BC.debug.view(), rb = w.rocketBox(), vb = L.vineBox;
  const best = [];
  for (let gx = 0.05; gx < 0.96; gx += 0.03) for (let gy = 0.08; gy < 0.95; gy += 0.03) {
    const cx = innerWidth * gx, cy = innerHeight * gy, x = (cx - v.left) / v.s, y = (cy - v.top) / v.s;
    if (y < L.play.y0 + 20 || y > L.canopyY - 30 || x < L.sky.x0 + 20 || x > L.sky.x1 - 20) continue;
    const el = document.elementFromPoint(cx, cy); if (!el || el.id !== 'game') continue;
    if (rb && x > rb.x - 50 && x < rb.x + rb.w + 50 && y > rb.y - 50 && y < rb.y + rb.h + 50) continue;
    if (vb && x > vb.x - 30 && x < vb.x + vb.w + 30 && y > vb.y - 30 && y < vb.y + vb.h + 30) continue;
    if (w.isles.some(m => m.state !== 'gone' && m.state !== 'hidden' && (Math.hypot(x - m.x, y - m.y) < L.hitR + 60 || Math.hypot(x - m.x, y - m.y + 0.35 * L.itemH) < L.hitR + 60))) continue;
    if ([w.pigeonHit(), w.squirrelHit(), w.snowflakesHit()].filter(Boolean).some(c => Math.hypot(x - c.x, y - c.y) < c.r + 40)) continue;
    best.push({ x: Math.round(cx), y: Math.round(cy) });
  }
  return best[Math.floor(best.length / 2)] || null;
});
async function setupTopic(page, url, { topic = 'colors', age = 4, seed = 5, lang = 'en', level = 0, extra = '' } = {}) {
  await boot(page, `${url}?mute=1&seed=${seed}&age=${age}&lang=${lang}${extra}`);
  await page.evaluate(([t, lv]) => { BC.debug.startGame(); const w = BC.debug.world; w.levels[lv] = t; w.startLevel(lv); }, [topic, level]);
  await waitReady(page);
}
module.exports = { DEVICES, launch, open, boot, serve, tap, hold, tapEl, elCenter, waitReady, READY, evLen, evSince, waitEv, state, softPoint, setupTopic, FAKE };
