// Kitchen re-theme QA (2026-12-20): checks for what is new in Mochi's Snowy Kitchen (forked from dragon-castle-flip).
// theme (no castle words in the DOM or on the canvas during a full ×16 run) · lights (under-shelf lights only under
// shelves, sprite AND glow) · sink (the floor gap renders a basin) · icon (title icon clipped round) · doubles
// (double taps / double clicks never start twice) · storage (test flags never saved, fkf: prefix only).
// Run: node tests/e2e/kitchen_qa.js [section]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');

const ROOT = path.resolve(__dirname, '../..');
const GAME = 'file://' + path.join(ROOT, 'game/index.html');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });

let nPass = 0, nFail = 0; const fails = [];
function check(name, ok, info) {
  ok = !!ok; if (ok) nPass++; else { nFail++; fails.push(name); }
  console.log((ok ? 'PASS  ' : 'FAIL  ') + name + (info !== undefined ? '  (' + (typeof info === 'string' ? info : JSON.stringify(info)) + ')' : ''));
  return ok;
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CASTLE = /\b(castles?|dragons?|firefl(y|ies)|lanterns?|chapters?|Boo|candles?|sconces?|courtyard|gallery|spellbook|library|moonlit|tower|ghosts?|pumpkins?|trapdoors?|chandeliers?|haunted|storybook|rawr|horns?)\b/i;

let browser;
async function open(opts, query) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts || {}));
  // collect every string drawn on any canvas (callouts, banners, HUD, Score Card)
  await ctx.addInitScript(() => {
    window.__txt = new Set();
    const P = CanvasRenderingContext2D.prototype;
    for (const fn of ['fillText', 'strokeText']) { const o = P[fn]; P[fn] = function (t) { try { if (window.__txt.size < 5000) window.__txt.add(String(t)); } catch (e) {} return o.apply(this, arguments); }; }
  });
  const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push(String(e)));
  await page.goto(GAME + (query || '?mute=1'));
  await page.waitForFunction(() => window.MK && MK.debug && MK.Game && MK.Game.mode !== 'boot', null, { timeout: 20000 });
  await page.evaluate(() => { const G = MK.Game; G._starts = 0; const o = G.startGame; G.startGame = function () { this._starts++; return o.apply(this, arguments); }; });
  return { ctx, page, errs };
}
const waitMode = (p, m, t) => p.waitForFunction(m => MK.Game.mode === m, m, { timeout: t || 8000 }).then(() => true, () => false);
const waitUi = (p, u, t) => p.waitForFunction(u => MK.UI.current === u, u, { timeout: t || 4000 }).then(() => true, () => false);

// ======================================================================= theme words in the DOM and on the canvas
async function sTheme() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=3&diff=normal');
  const dom = [];
  const grab = async tag => dom.push(...(await p.evaluate(() => {
    const out = [document.title];
    const body = document.body.cloneNode(true); body.querySelectorAll('script,style').forEach(e => e.remove());
    out.push(...body.textContent.split(/\s{2,}|\n/).map(s => s.trim()).filter(Boolean));
    document.querySelectorAll('[alt],[title],[aria-label],[placeholder]').forEach(e => ['alt', 'title', 'aria-label', 'placeholder'].forEach(a => e.getAttribute(a) && out.push(e.getAttribute(a))));
    return out;
  })).map(t => tag + ': ' + t));
  await grab('title');
  for (const s of ['scrHow', 'scrSettings', 'scrCustom']) { await p.evaluate(s => MK.UI.show(s), s); await sleep(300); await grab(s); }
  await p.evaluate(() => MK.UI.show('scrTitle'));
  // a full ×16 run through the four times of day with every callout: combo tiers up to ×6, bump, fall + rescue, lights on, door
  await p.evaluate(() => { MK.Game.startGame(); MK.debug.setBot(true, 1); MK.debug.setSpeed(16); MK.debug.world.hearts = 99; });
  await p.waitForFunction(() => MK.debug.world.level >= 4 || MK.Game.mode !== 'playing', null, { timeout: 150000 }).catch(() => {});
  const lv = await p.evaluate(() => MK.debug.world.level);
  // force the remaining callouts at ×1 speed: six tiers of snowflakes, a bump, a fall
  await p.evaluate(() => { MK.debug.setSpeed(1); MK.debug.setBot(false); const w = MK.debug.world; w.combo = 0; w._setMult();
    w.setTrack({ leaves: Array.from({ length: 24 }, (_, i) => ({ x: 1 + i * 0.25, side: w.hero.side === 'ceil' ? 'ceil' : 'floor', kind: i % 3, still: true })) }); });
  await p.waitForFunction(() => MK.debug.world.mult >= 6, null, { timeout: 15000 }).catch(() => {});
  await p.evaluate(() => { const w = MK.debug.world; w.hero.invuln = 0; w.setTrack({ obstacles: [{ kind: 'vent', x: 1.2 }, { kind: 'sign', x: 1.2 }] }); });
  await sleep(1500);
  await p.evaluate(() => { const w = MK.debug.world; w.hero.invuln = 0; w.setTrack({ roofs: [[-50, 0.5], [9, 5000]], rails: [[-50, 0.5], [9, 5000]] }); });
  await sleep(4000);
  await p.evaluate(() => { const w = MK.debug.world; w.hearts = 1; w.hero.invuln = 0; w.setTrack({ obstacles: [{ kind: 'vent', x: 1.2 }, { kind: 'sign', x: 1.2 }] }); });
  await waitMode(p, 'over', 10000); await sleep(400);
  await grab('over');
  // the Score Card (extras.js draws its own canvas)
  const sc = await p.$('#btnScoreCard, [data-act=scorecard], #btnCard');
  if (sc) { await sc.click().catch(() => {}); await sleep(800); await grab('card'); }
  const txt = await p.evaluate(() => [...window.__txt]);
  const badDom = [...new Set(dom.filter(t => CASTLE.test(t.replace(/^[^:]+: /, ''))))];
  const badCanvas = txt.filter(t => CASTLE.test(t));
  check('theme: the ×16 run reached Night · Midnight Snack (level ≥ 4) so every banner was drawn', lv >= 4, lv);
  check('theme: the canvas showed the time-of-day banners (Dawn · Breakfast … Night · Midnight Snack) and Puffy\'s thanks', ['Breakfast', 'Baking Time', 'Teatime', 'Midnight Snack'].every(n => txt.some(t => t.includes(n))) && txt.some(t => /Puffy/.test(t)), txt.filter(t => /Breakfast|Baking|Teatime|Midnight|Puffy/.test(t)).slice(0, 8));
  check('theme: no castle / dragon / firefly / lantern / chapter / Boo / candle words in DOM text, titles or alt text', badDom.length === 0, badDom.slice(0, 6));
  check('theme: no castle / dragon / firefly / lantern / chapter / Boo / candle words in any canvas text (callouts, banners, HUD, Score Card)', badCanvas.length === 0, badCanvas.slice(0, 6));
  check('theme: zero console errors over the whole run', errs.length === 0 && await p.evaluate(() => MK.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= under-shelf lights only under shelves
async function sLights() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=5&diff=normal&level=3&autostart=1');
  await waitMode(p, 'playing'); await sleep(600);
  const r = await p.evaluate(async () => {
    const w = MK.debug.world, R = MK.Game.renderer, L = w.layout, u = L.unit; w.hearts = 99;
    MK.debug.setSpeed(0.0001);
    // a shelf gap from +2 u to +6 u ahead; one light in the gap (+4 u), one under the shelf (+8 u)
    w.setTrack({ rails: [[-50, 2], [6, 5000]] });
    w.lamps = [{ id: 9001, x: w.hero.x + 4 * u, side: 'ceil' }, { id: 9002, x: w.hero.x + 8 * u, side: 'ceil' }];
    await new Promise(r => setTimeout(r, 300));
    const camX = R.camX(), g = R.ctx;
    // sprites: record drawImage x while drawLamps runs
    const xs = [], di = g.drawImage; g.drawImage = function (im, a, b, c, d) { if (arguments.length === 5) xs.push(a + c / 2); return di.apply(this, arguments); };
    try { R.drawLamps(g, w, camX); } finally { g.drawImage = di; }
    const sprite = { gap: xs.some(x => Math.abs(x - (w.hero.x + 4 * u)) < 0.3 * u), shelf: xs.some(x => Math.abs(x - (w.hero.x + 8 * u)) < 0.3 * u) };
    // glow: darkness alpha at the lamp spot (a light cuts the darkness there) vs. an empty spot of the same gap
    R.draw('playing');
    const D = R._dark, dk = R._darkK, dg = D.getContext('2d'), da = (x, y) => dg.getImageData(Math.round(x * dk), Math.round(y * dk), 1, 1).data[3] / 255;
    const yL = L.ceilY + 0.1 * u, sx = x => x - camX;
    return { lampK: R.lampK, sprite, darkAtGapLamp: +da(sx(w.hero.x + 4 * u), yL).toFixed(3), darkInGapNoLamp: +da(sx(w.hero.x + 2.6 * u), yL).toFixed(3), darkAtShelfLamp: +da(sx(w.hero.x + 8 * u), yL).toFixed(3), onRail: [R._onRail(w, w.hero.x + 4 * u), R._onRail(w, w.hero.x + 8 * u)] };
  });
  check('lights: night: lights on (lampK 1); a light under a shelf draws its sprite', r.lampK === 1 && r.sprite.shelf, r);
  check('lights: a light over a shelf GAP draws no lamp sprite', !r.sprite.gap, r.sprite);
  check('lights: a light over a shelf GAP casts no glow either (darkness there = an empty spot of the gap)', Math.abs(r.darkAtGapLamp - r.darkInGapNoLamp) < 0.05, { atGapLamp: r.darkAtGapLamp, gapNoLamp: r.darkInGapNoLamp, atShelfLamp: r.darkAtShelfLamp });
  // in real play the generator puts lamps on its own RNG stream (track-independent): how many fall into shelf gaps?
  const stat = await p.evaluate(async () => {
    const w = MK.debug.world, R = MK.Game.renderer; MK.debug.setSpeed(8); MK.debug.setBot(true, 1); w.hearts = 99;
    let n = 0, gap = 0; const seen = new Set();
    for (let i = 0; i < 60; i++) { await new Promise(r => setTimeout(r, 100)); for (const l of w.lamps) if (!seen.has(l.id) && w.rails.length && l.x < w.rails[w.rails.length - 1].x1) { seen.add(l.id); n++; if (!R._onRail(w, l.x)) gap++; } }
    MK.debug.setSpeed(1); return { n, gap };
  });
  check('lights: info — generated lights that land over a shelf gap in 6 s of ×8 play', true, stat);
  check('lights: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= the sink (floor gap) renders
async function sSink() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=5&diff=normal&autostart=1');
  await waitMode(p, 'playing'); await sleep(400);
  const out = [];
  for (const z of [0, 1, 2, 3]) {
    const pts = await p.evaluate(async z => {
      MK.debug.gotoLevel(z); await new Promise(r => setTimeout(r, 2600));
      const w = MK.debug.world, R = MK.Game.renderer, L = w.layout, u = L.unit; w.hearts = 99;
      w.setTrack({ roofs: [[-50, 3], [6, 5000]] }); MK.debug.setSpeed(0.0001);
      R.banner = null; R.hintOn = false; R.texts = [];   // the level banner / hint text sits right over the counter
      await new Promise(r => setTimeout(r, 400));
      const c = R.canvas.getBoundingClientRect(), k = c.width / R.VW, camX = R.camX();
      const css = (x, y) => [c.left + (x - camX) * k, c.top + y * k];
      const gx = w.hero.x + 4.5 * u;
      return { zone: w.zone, basin: css(gx, L.floorY + 0.5 * u), rim: css(w.hero.x + 3 * u + 0.05 * u, L.floorY + 0.5 * u), counter: css(w.hero.x + 1.6 * u, L.floorY + 0.5 * u), hazard: w.hazards.some(h => h.kind === 'gap' && h.side === 'floor' && h.x0 < gx && h.x1 > gx) };
    }, z);
    const png = await p.screenshot();
    const col = await p.evaluate(async ([b64, pts]) => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const s = im.width / innerWidth, at = ([x, y]) => [...g.getImageData(Math.round(x * s), Math.round(y * s), 1, 1).data].slice(0, 3);
      return { basin: at(pts.basin), rim: at(pts.rim), counter: at(pts.counter) };
    }, [png.toString('base64'), pts]);
    await p.evaluate(() => MK.debug.setSpeed(1));
    out.push(Object.assign({ zone: pts.zone, hazard: pts.hazard }, col));
  }
  const lum = c => 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  await p.screenshot({ path: OUT + '/kitchen_sink.png' });
  check('sink: every time of day draws the floor gap as a dark basin (a floor-gap hazard, dark, darker than the counter)', out.every(r => r.hazard && lum(r.basin) < 110 && lum(r.basin) < lum(r.counter) - 10), out.map(r => ({ z: r.zone, basin: r.basin, counter: r.counter })));
  check('sink: the basin has lighter steel sides (rim brighter than the basin middle)', out.every(r => lum(r.rim) > lum(r.basin) + 5), out.map(r => ({ z: r.zone, rim: r.rim, basin: r.basin })));
  check('sink: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= title icon clipped round
async function sIcon() {
  for (const [vp, touch] of [[{ width: 1280, height: 720 }, false], [{ width: 390, height: 844 }, true]]) {
    const { page: p, errs, ctx } = await open({ viewport: vp, deviceScaleFactor: 2, hasTouch: touch, isMobile: touch }, '?mute=1');
    await sleep(1200);
    const st = await p.evaluate(() => { const e = document.querySelector('.title-icon'); const cs = getComputedStyle(e); const r = e.getBoundingClientRect(); return { clip: cs.clipPath, radius: cs.borderRadius, w: r.width, h: r.height, x: r.left, y: r.top }; });
    const png = await p.screenshot({ clip: { x: st.x - 6, y: st.y - 6, width: st.w + 12, height: st.h + 12 } });
    // decode the screenshot in the page: compare the icon box corner with the pixel just outside the box
    const px = await p.evaluate(async b64 => {
      const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const at = (x, y) => [...g.getImageData(Math.round(x), Math.round(y), 1, 1).data].slice(0, 3);
      const s = im.width / (im.width / 2);   // DPR 2
      return { outside: at(2, 2), corner: at(6 * 2 + 3, 6 * 2 + 3), centre: at(im.width / 2, im.height / 2), w: im.width, s };
    }, png.toString('base64'));
    const d = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
    check(`icon ${vp.width}×${vp.height}: the title icon is clipped round (clip-path circle, corner of its box shows the background)`, /circle/.test(st.clip) && d(px.corner, px.outside) < 0.5 * d(px.centre, px.outside) && d(px.centre, px.outside) > 40, { clip: st.clip, radius: st.radius, corner: px.corner, outside: px.outside, centre: px.centre });
    check(`icon ${vp.width}×${vp.height}: square and not tiny (≥ 44 css px)`, Math.abs(st.w - st.h) < 1 && st.w >= 44, st);
    check(`icon ${vp.width}×${vp.height}: no console errors`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }
}

// ======================================================================= double taps / double clicks
async function sDoubles() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, '?mute=1&seed=4&diff=normal');
  await p.dblclick('#btnPlay');
  await waitMode(p, 'playing'); await sleep(500);
  check('doubles: a double click on Play starts exactly once', await p.evaluate(() => MK.Game._starts) === 1, await p.evaluate(() => MK.Game._starts));
  const flips0 = await p.evaluate(() => MK.debug.world.stats.flips);
  check('doubles: … and the second click did not flip Mochi', flips0 === 0, flips0);
  await p.evaluate(() => { MK.debug.world.setTrack({}); MK.debug.world.hearts = 99; });
  await p.tap('#btnPause'); await waitUi(p, 'scrPause');
  { const bb = await p.evaluate(() => { const r = document.getElementById('btnRestart').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await p.touchscreen.tap(bb[0], bb[1]); await sleep(60); await p.touchscreen.tap(bb[0], bb[1]); }
  await sleep(600);
  { const r = await p.evaluate(() => ({ starts: MK.Game._starts, mode: MK.Game.mode, flips: MK.debug.world.stats.flips }));
    check('doubles: two quick taps on Restart start exactly one new run', r.starts === 2 && r.mode === 'playing', r);
    check('doubles: … and the second tap did not flip Mochi in the new run', r.flips === 0, r); }
  // restart lock: game over → hammer Play Again for 0.6 s → nothing; after the lock one tap = one start
  await p.evaluate(() => { const w = MK.debug.world; w.hearts = 1; w.hero.invuln = 0; w.setTrack({ obstacles: [{ kind: 'vent', x: 1.2 }, { kind: 'sign', x: 1.2 }] }); MK.debug.setSpeed(3); });
  await waitMode(p, 'over', 10000); await p.evaluate(() => MK.debug.setSpeed(1));
  const s0 = await p.evaluate(() => MK.Game._starts);
  for (let i = 0; i < 4; i++) { await p.evaluate(() => document.getElementById('btnAgain').click()); await sleep(80); }
  check('doubles: Play Again hammered during the restart lock does nothing', await p.evaluate(() => MK.Game._starts) === s0 && await p.evaluate(() => MK.Game.mode) === 'over');
  await sleep(800);
  await p.dblclick('#btnAgain');   // a real double click: the 2nd click lands wherever is under the pointer after the 1st
  await sleep(400);
  { const r = await p.evaluate(() => ({ starts: MK.Game._starts, flips: MK.debug.world.stats.flips, mode: MK.Game.mode }));
    check('doubles: after the lock a double click on Play Again starts exactly once', r.starts === s0 + 1 && r.mode === 'playing', { starts: r.starts - s0, mode: r.mode });
    check('doubles: … and the second click did not flip Mochi in the new run', r.flips === 0, r.flips); }
  check('doubles: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ======================================================================= storage: prefix and test flags
async function sStorage() {
  const { page: p, errs, ctx } = await open({}, '?mute=1&seed=4&diff=hard&speed=2&level=1&autostart=1');
  await p.evaluate(() => localStorage.clear());
  await waitMode(p, 'playing');
  await p.evaluate(() => { MK.Storage.set('volume', 0.5); });
  await p.evaluate(() => { const w = MK.debug.world; w.score = 4321; w.hearts = 1; w.hero.invuln = 0; w.setTrack({ obstacles: [{ kind: 'vent', x: 1.2 }, { kind: 'sign', x: 1.2 }] }); });
  await waitMode(p, 'over', 12000);
  const ls = await p.evaluate(() => Object.fromEntries(Object.keys(localStorage).map(k => [k, localStorage.getItem(k)])));
  const keys = Object.keys(ls);
  check('storage: every key uses the fkf: prefix (no dcf: / castle prefix left)', keys.length > 0 && keys.every(k => k.startsWith('fkf:')), keys);
  check('storage: a ?seed/?speed/?level/?diff run never writes a best score', !keys.some(k => /best/.test(k)), keys);
  const set = ls['fkf:settings'] ? JSON.parse(ls['fkf:settings']) : {};
  check('storage: test flags are never saved into settings (no hard / seed / speed / level / bot)', set.difficulty !== 'hard' && !['seed', 'speed', 'level', 'bot', 'skill'].some(k => k in set), set);
  check('storage: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

(async () => {
  browser = await chromium.launch();
  const T0 = Date.now(), only = process.argv[2];
  const sections = { sTheme, sLights, sSink, sIcon, sDoubles, sStorage };
  for (const [name, fn] of Object.entries(sections)) {
    if (only && !name.toLowerCase().includes(only.toLowerCase())) continue;
    console.log('\n== ' + name); const t = Date.now();
    try { await fn(); } catch (e) { check(name + ': section ran to the end', false, String(e && e.message || e).split('\n')[0]); }
    console.log(`   (${((Date.now() - t) / 1000).toFixed(1)} s)`);
  }
  await browser.close();
  console.log(`\nRESULT: ${nPass} passed, ${nFail} failed  (${((Date.now() - T0) / 1000).toFixed(0)} s)`);
  if (nFail) console.log('FAILED:\n  ' + fails.join('\n  '));
  process.exit(nFail ? 1 : 0);
})();
