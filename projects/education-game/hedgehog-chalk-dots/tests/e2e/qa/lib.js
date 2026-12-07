// QA helpers (functional QA, report-only). REAL touch via CDP Input.dispatchTouchEvent on isMobile/hasTouch contexts.
// TC.debug is used only to READ state (where is the right dot, what phase is it) or to jump to a chapter topic.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../serve');

const OUT = path.join(__dirname, '..', '..', 'out', 'qa'); fs.mkdirSync(OUT, { recursive: true });
const DEV = {
  iphoneP: { viewport: { width: 393, height: 852 }, dpr: 3 }, iphoneL: { viewport: { width: 852, height: 393 }, dpr: 3 },
  ipadP: { viewport: { width: 820, height: 1180 }, dpr: 2 }, ipadL: { viewport: { width: 1180, height: 820 }, dpr: 2 }
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const VI_RE = /[ăâđêôơưàáạảãèéẹẻẽìíịỉĩòóọỏõùúụủũầấậẩẫềếệểễồốộổỗờớợởỡừứựửữằắặẳẵ]/i;
const BAD_RE = /[{}]|undefined|NaN|\bnull\b|\[object/;

let srv = null, browser = null;
async function up() { if (!srv) srv = await serve(); if (!browser) browser = await chromium.launch(); return { srv, browser }; }
async function down() { if (browser) await browser.close(); if (srv) srv.close(); browser = null; srv = null; }

/** results: {id, pri:'P1'|'P2'|'P3'|'info', ok, name, detail} */
function makeChecker(suite) {
  const results = [];
  const check = (pri, name, ok, detail) => {
    results.push({ suite, pri, name, ok: ok === null ? null : !!ok, detail: ok ? undefined : detail });
    const tag = ok === null ? 'SKIP' : ok ? 'PASS' : 'FAIL';
    console.log(`  ${tag} [${pri}] ${name}${ok || ok === null ? '' : '  ' + JSON.stringify(detail === undefined ? '' : detail).slice(0, 400)}`);
  };
  const info = (name, detail) => { results.push({ suite, pri: 'info', name, ok: true, detail }); console.log(`  INFO ${name} ${JSON.stringify(detail).slice(0, 600)}`); };
  return { results, check, info };
}

async function newCtx(dev, extra) {
  return browser.newContext(Object.assign({ viewport: dev.viewport, deviceScaleFactor: dev.dpr, isMobile: true, hasTouch: true, locale: 'en-US' }, extra || {}));
}
async function attach(ctx, page) {
  const P = { ctx, page, errors: [], warnings: [] };
  page.on('console', m => { if (m.type() === 'error') P.errors.push(m.text()); else if (m.type() === 'warning') P.warnings.push(m.text()); });
  page.on('pageerror', e => P.errors.push('pageerror: ' + String(e)));
  page.on('response', r => { if (r.status() >= 400) P.errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  P.cdp = await ctx.newCDPSession(page);
  return P;
}
async function instrument(P) {
  await P.page.waitForFunction(() => window.TC && TC.debug && (TC.debug.mode === 'title' || TC.debug.mode === 'play'), null, { timeout: 20000 });
  await P.page.evaluate(() => {
    if (window.__qaInst) return; window.__qaInst = true;
    const w = TC.debug.world; window.__ev = [];
    const o = w.drainEvents.bind(w);
    w.drainEvents = function () { const e = o(); for (const x of e) window.__ev.push(Object.assign({ t: performance.now(), wt: w.time }, x, { talk: undefined, gallery: undefined })); return e; };
    // stars only go up + "stuck" monitor + longest stretch without meaningful input, all in world time
    window.__drops = []; let prevH = 0, prevW = 0, sess = TC.debug.stats.sessions;
    window.__gap = { max: 0, where: null, cur: 0, last: null, list: [] };
    let lastT = w.time, lastCh = performance.now(), lastSig = '';
    window.__stuck = [];
    setInterval(() => {
      const m = TC.debug.mode, s = TC.debug.stats.sessions;
      if (s !== sess || m === 'title') { sess = s; prevH = 0; prevW = 0; }
      else {
        const h = +document.getElementById('hudStars').textContent || 0, ws = TC.debug.world.stars || 0;
        if (h < prevH || ws < prevW) window.__drops.push({ m, h, prevH, ws, prevW });
        prevH = Math.max(prevH, h); prevW = Math.max(prevW, ws);
      }
      // input possible = the round is interactive, or Talk time waits for an answer, or a menu is open
      const W = TC.debug.world, t = W.time, dt = Math.max(0, t - lastT); lastT = t;
      const can = m !== 'play' || W.interactive || (W.state === 'talk' && !W.talkAnswered);
      if (can) { if (window.__gap.cur > 0) window.__gap.list.push({ d: +window.__gap.cur.toFixed(2), where: window.__gap.where }); window.__gap.cur = 0; }
      else { const here = W.state + '/' + W.phase; if (window.__gap.cur === 0) window.__gap.where = here; else if (!window.__gap.where.split(' → ').includes(here)) window.__gap.where += ' → ' + here; window.__gap.cur += dt; if (window.__gap.cur > window.__gap.max) { window.__gap.max = window.__gap.cur; window.__gap.maxWhere = window.__gap.where; } }
      // stuck: in play, the world clock runs but state/phase/step/lines unchanged for > 40 s world time while not interactive
      const sig = [m, W.state, W.phase, W.step, W.lines.length, W.round, W.level].join('|');
      if (sig !== lastSig) { lastSig = sig; window.__sigT = t; }
      else if (m === 'play' && !can && t - window.__sigT > 40) window.__stuck.push(sig);
    }, 100);
  });
}
async function open(dev, q = 'mute=1', extra) {
  const ctx = await newCtx(dev, extra); const page = await ctx.newPage();
  const P = await attach(ctx, page);
  if (extra && extra.initScript) await page.addInitScript(extra.initScript);
  await page.goto(srv.url + '?' + q);
  await instrument(P);
  return P;
}
const until = (P, fn, arg, t = 30000) => P.page.waitForFunction(fn, arg, { timeout: t, polling: 30 });
const untilOk = (P, fn, arg, t) => until(P, fn, arg, t).then(() => true, () => false);
async function touch(P, type, pts) { await P.cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' || type === 'touchCancel' ? [] : pts }); }
async function tap(P, p, hold = 70) { await touch(P, 'touchStart', [{ x: p.x, y: p.y, id: 1 }]); await sleep(hold); await touch(P, 'touchEnd'); await sleep(50); }
async function stroke(P, a, b, { steps = 14, lift = true, endHold = 40, dt = 16 } = {}) {
  await touch(P, 'touchStart', [{ x: a.x, y: a.y, id: 1 }]); await sleep(30);
  for (let i = 1; i <= steps; i++) { const u = i / steps; await touch(P, 'touchMove', [{ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, id: 1 }]); await sleep(dt); }
  await sleep(endHold);
  if (lift) { await touch(P, 'touchEnd'); await sleep(50); }
}
/** a stroke through several way points */
async function path3(P, pts, { steps = 10, dt = 16 } = {}) {
  await touch(P, 'touchStart', [{ x: pts[0].x, y: pts[0].y, id: 1 }]); await sleep(30);
  for (let k = 1; k < pts.length; k++) {
    const a = pts[k - 1], b = pts[k];
    for (let i = 1; i <= steps; i++) { const u = i / steps; await touch(P, 'touchMove', [{ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u, id: 1 }]); await sleep(dt); }
  }
  await sleep(40); await touch(P, 'touchEnd'); await sleep(50);
}
const center = (P, sel) => P.page.evaluate(s => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height }; }, sel);
async function tapEl(P, sel, hold) { const c = await center(P, sel); if (!c || !c.w) throw new Error('no visible ' + sel); await tap(P, c, hold); }
async function holdEl(P, sel, ms) { const c = await center(P, sel); await touch(P, 'touchStart', [{ x: c.x, y: c.y, id: 1 }]); await sleep(ms); await touch(P, 'touchEnd'); await sleep(250); }
const W = (P, fn, arg) => P.page.evaluate(fn, arg);
const evs = (P, type) => W(P, t => window.__ev.filter(e => e.type === t), type);
const evTypes = P => W(P, () => window.__ev.map(e => e.type));
const clearEv = P => W(P, () => { window.__ev.length = 0; });
const vlog = (P, from = 0) => W(P, f => TC.debug.voiceLog.slice(f).map(x => ({ lang: x.lang, text: x.text })), from);
const vlen = P => W(P, () => TC.debug.voiceLog.length);
const answerPt = P => W(P, () => TC.debug.answer());
const dotPt = (P, id) => W(P, x => TC.debug.dotScreen(x), id);
const penPt = P => W(P, () => TC.debug.penScreen());
const waitInteractive = (P, t = 15000) => untilOk(P, () => TC.debug.world.interactive, null, t);
async function startTopic(P, topic, lvl = 0, setup, keepSurprise) {
  await W(P, ({ topic, lvl, setup, keepSurprise }) => {
    TC.debug.startGame(); const w = TC.debug.world;
    if (!keepSurprise) w.cfg.surpriseTypes = [];
    if (setup) (new Function('w', setup))(w);
    w.levels[lvl] = topic; w.startLevel(lvl);
    if (setup) (new Function('w', setup))(w);
    TC.debug.setSpeed(5);
  }, { topic, lvl, setup: setup || null, keepSurprise: !!keepSurprise });
  await until(P, () => TC.debug.world.interactive);
  await W(P, () => TC.debug.setSpeed(1));
  await sleep(150);
}
const st = P => W(P, () => { const w = TC.debug.world; return { mode: TC.debug.mode, s: w.state, ph: w.phase, step: w.step, pen: w.pen, misses: w.misses, stars: w.stars, lines: w.lines.length, inter: w.interactive, drag: !!w.drag, level: w.level, round: w.round }; });
const info = P => W(P, () => {
  const w = TC.debug.world, s = w.stepInfo;
  return { mode: w.cur && w.cur.mode, target: s && s.target, decoys: s ? s.decoys.slice() : [], pen: w.pen, misses: w.misses, step: w.step, steps: w.cur ? w.cur.steps.length : 0,
    dots: w.dots.map(d => ({ id: d.id, x: d.x, y: d.y, state: d.state, role: d.role, order: d.order, label: d.label })) };
});
/** an empty board point (CSS px) far from every live dot */
const emptyBoardPt = P => W(P, () => {
  const w = TC.debug.world, D = w.dots.filter(d => d.state !== 'gone');
  let best = null;
  for (let x = 60; x <= 540; x += 30) for (let y = 60; y <= 340; y += 30) {
    const m = Math.min(...D.map(d => Math.hypot(d.x - x, d.y - y)));
    if (!best || m > best.m) best = { x, y, m };
  }
  const p = w.boardToScreen(best.x, best.y); return Object.assign(TC.debug.toScreen(p.x, p.y), { m: best.m });
});
/** board px → CSS px */
const b2s = (P, x, y) => W(P, ({ x, y }) => { const w = TC.debug.world, p = w.boardToScreen(x, y); return TC.debug.toScreen(p.x, p.y); }, { x, y });

module.exports = { up, down, makeChecker, DEV, sleep, VI_RE, BAD_RE, newCtx, attach, instrument, open, until, untilOk, touch, tap, stroke, path3, center, tapEl, holdEl, W, evs, evTypes, clearEv, vlog, vlen, answerPt, dotPt, penPt, waitInteractive, startTopic, st, info, emptyBoardPt, b2s, OUT, get srv() { return srv; }, get browser() { return browser; } };
