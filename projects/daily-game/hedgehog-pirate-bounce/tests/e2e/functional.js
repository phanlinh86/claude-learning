#!/usr/bin/env node
// Pip's Windy Treasure — functional QA suite (Playwright, served over http by tests/e2e/serve.js like GitHub Pages).
// Run from anywhere:   node tests/e2e/functional.js          (add --quick to shorten the long bot soak)
// Prints PASS/FAIL per check, a summary, and exits 1 on any failure. Screenshots go to tests/out/functional_*.png.
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');

const serve = require('./serve');
const ROOT = path.resolve(__dirname, '../..');
let GAME = '';
const OUT = path.join(ROOT, 'tests/out'); fs.mkdirSync(OUT, { recursive: true });
const QUICK = process.argv.includes('--quick');

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (!ok && detail != null ? '  — ' + detail : ''));
}
async function section(name, fn) {
  console.log('\n== ' + name);
  try { await fn(); } catch (e) { check(name + ': section ran to the end', false, String(e && e.message || e).split('\n')[0]); }
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

let browser;
const allKeys = new Set();   // every storage key the game wrote (checked against the Go wrapper's key rule)

/** A fresh context (own localStorage) + page, booted. Returns { ctx, p, errs }. */
async function open(q = 'mute=1&seed=7', opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts));
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e));
  p.on('response', r => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
  await p.goto(GAME + (q ? '?' + q : ''));
  await booted(p);
  return { ctx, p, errs };
}
async function booted(p) {
  await p.waitForFunction(() => window.PWT && PWT.debug && (PWT.debug.mode === 'title' || PWT.debug.mode === 'playing'), null, { timeout: 15000 });
  await p.evaluate(() => {
    // spies: count startGame calls, record events, record storage keys
    const G = PWT.Game;
    if (!G._spied) {
      G._spied = true; window._starts = 0; window._ev = []; window._keys = [];
      const em = PWT.World.prototype._emit; PWT.World.prototype._emit = function (e) { e.t = this.time; return em.call(this, e); };   // stamp game time on every event
      const sg = G.startGame; G.startGame = function () { window._starts++; return sg.apply(this, arguments); };
      const he = G.handleEvents; G.handleEvents = function (e) { if (window._ev.length < 5000) window._ev.push(...e.map(x => Object.assign({}, x))); return he.apply(this, arguments); };
      const S = PWT.Storage, ss = S.set, sd = S.del;
      S.set = function (k) { window._keys.push(k); return ss.apply(this, arguments); };
      S.del = function (k) { window._keys.push(k); return sd.apply(this, arguments); };
    }
  });
}
async function collectKeys(p) { try { (await p.evaluate(() => window._keys || [])).forEach(k => allKeys.add(k)); } catch (_) {} }
async function close(o, label) {
  await collectKeys(o.p);
  const st = await o.p.evaluate(() => PWT.debug.stats.errors).catch(() => []);
  check(label + ': zero console/page errors', o.errs.length === 0 && st.length === 0, [...o.errs, ...st].slice(0, 3).join(' | '));
  await o.ctx.close();
}
const W = (p, fn, arg) => p.evaluate(fn, arg);
const mode = p => W(p, () => PWT.debug.mode);
const phase = p => W(p, () => PWT.debug.world.phase);
const visibleScreen = p => W(p, () => PWT.UI.current);
const isHidden = (p, id) => W(p, id => document.getElementById(id).classList.contains('hidden'), id);
async function waitGameTime(p, sec) {
  const t0 = await W(p, () => PWT.debug.world.time);
  await p.waitForFunction(t => PWT.debug.world.time >= t, t0 + sec, { timeout: 20000 });
}
/** keep the ball on the cap (no auto-serve) — isolates tests from a ball falling by itself */
const holdServe = p => W(p, () => { const w = PWT.debug.world; if (w.phase === 'serve') w.serveT = -1e6; });
/** make the ball drop past Pip right now (from below the bounce line, far from the sail) */
const dropBall = (p, keepNet) => W(p, keep => {
  const w = PWT.debug.world;
  if (w.phase === 'serve') w.serve();
  if (!keep) w.net.saves = 0;
  const b = w.ball; b.x = w.paddle.x > 8 ? 2 : 14; b.y = 0.9; b.px = b.x; b.py = b.y; b.vx = 0; b.vy = -6;
}, !!keepNet);
async function forceGameOver(p) {
  await W(p, () => { PWT.debug.world.hearts = 1; PWT.debug.setSpeed(3); });
  await dropBall(p);
  await p.waitForFunction(() => PWT.debug.mode === 'over', null, { timeout: 15000 });
  await W(p, () => PWT.debug.setSpeed(1));
}
/** a picture made in the browser: returns a Buffer */
async function makeImage(p, w, h, type, kind) {
  const b64 = await p.evaluate(([w, h, type, kind]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    if (kind === 'cutout') {   // transparent corners, a pink blob in the middle
      g.fillStyle = '#ff4fa0'; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * 0.4, 0, 7); g.fill();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(w * 0.42, h * 0.45, w * 0.05, 0, 7); g.arc(w * 0.58, h * 0.45, w * 0.05, 0, 7); g.fill();
    } else if (kind === 'green') {
      g.fillStyle = '#00c800'; g.fillRect(0, 0, w, h);
    } else if (kind[0] === '#') {  // a solid colour (one per biome background, to find it on the canvas)
      g.fillStyle = kind; g.fillRect(0, 0, w, h);
    } else {                   // a "photo": opaque gradient with shapes
      const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3060c0'); gr.addColorStop(1, '#f0c040');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ffffff'; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) / 4, 0, 7); g.fill();
    }
    return c.toDataURL(type, 0.9).split(',')[1];
  }, [w, h, type, kind]);
  return Buffer.from(b64, 'base64');
}
async function pickFile(p, slotIdx, file) {
  const [fc] = await Promise.all([
    p.waitForEvent('filechooser', { timeout: 5000 }),
    p.locator('#slotGrid .slot').nth(slotIdx).locator('[data-act=pick]').click()
  ]);
  await fc.setFiles(file);
  // wait for the toast to report the outcome
  await p.waitForFunction(() => { const t = document.getElementById('toast'); return !t.classList.contains('hidden') && !/Saving/.test(t.textContent); }, null, { timeout: 15000 });
  return W(p, () => document.getElementById('toast').textContent);
}
const SLOT = { hero: 0, ball: 1, gem: 2, bg_beach: 3, bg_jungle: 4, bg_cliffs: 5, bg_frost: 6 };

(async () => {
  const srv = await serve(); GAME = srv.url;
  browser = await chromium.launch();

  // ------------------------------------------------------------------ boot + menus
  await section('boot and menus', async () => {
    const o = await open('mute=1&seed=7'), p = o.p;
    check('boots to the title (mode title, scrTitle shown)', (await mode(p)) === 'title' && (await visibleScreen(p)) === 'scrTitle');
    check('title runs a bot demo (world time advances)', await (async () => { const t = await W(p, () => PWT.debug.world.time); await sleep(400); return (await W(p, () => PWT.debug.world.time)) > t; })());
    check('HUD hidden on title', await isHidden(p, 'hud'));
    check('Quit button hidden in the browser', await isHidden(p, 'btnQuit'));
    // How to Play: open, OK closes
    await p.click('#btnHow');
    check('How to Play opens', (await visibleScreen(p)) === 'scrHow');
    await p.click('#scrHow .btn-back');
    check('How to Play "OK" goes back to the title', (await visibleScreen(p)) === 'scrTitle');
    await p.click('#btnHow'); await p.keyboard.press('Escape');
    check('Esc closes How to Play', (await visibleScreen(p)) === 'scrTitle');
    // Settings
    await p.click('#btnSettings');
    check('Settings opens', (await visibleScreen(p)) === 'scrSettings');
    await p.click('#scrSettings .btn-back');
    check('Settings "Done" goes back to the title', (await visibleScreen(p)) === 'scrTitle');
    await p.click('#btnSettings'); await p.keyboard.press('Escape');
    check('Esc closes Settings', (await visibleScreen(p)) === 'scrTitle');
    // Change pictures
    await p.click('#btnCustomize');
    check('Change Pictures opens with 7 slot cards', (await visibleScreen(p)) === 'scrCustom' && (await p.locator('#slotGrid .slot').count()) === 7);
    await p.keyboard.press('Escape');
    check('Esc closes Change Pictures', (await visibleScreen(p)) === 'scrTitle');
    await p.click('#btnCustomize'); await p.click('#scrCustom .btn-back');
    check('Change Pictures "Done" goes back to the title', (await visibleScreen(p)) === 'scrTitle');
    await p.keyboard.press('Escape');
    check('Esc on the title does nothing', (await visibleScreen(p)) === 'scrTitle' && (await mode(p)) === 'title');
    // Play → pause menu
    await p.click('#btnPlay');
    check('Play starts the game (mode playing, HUD shown, no menu)', (await mode(p)) === 'playing' && !(await isHidden(p, 'hud')) && (await visibleScreen(p)) === null);
    check('focus left the menu buttons after Play', await W(p, () => !document.activeElement || document.activeElement.tagName !== 'BUTTON'));
    await holdServe(p);
    await p.keyboard.press('Escape');
    check('Esc pauses (scrPause, HUD hidden)', (await mode(p)) === 'paused' && (await visibleScreen(p)) === 'scrPause' && (await isHidden(p, 'hud')));
    await p.keyboard.press('Escape');
    check('Esc resumes from pause', (await mode(p)) === 'playing' && (await visibleScreen(p)) === null);
    await p.keyboard.press('KeyP');
    check('P pauses', (await mode(p)) === 'paused');
    await p.click('#btnPauseSettings');
    check('Pause → Settings opens', (await visibleScreen(p)) === 'scrSettings' && (await mode(p)) === 'paused');
    await p.keyboard.press('Escape');
    check('Esc in Settings goes back to the Pause menu (not the title)', (await visibleScreen(p)) === 'scrPause' && (await mode(p)) === 'paused');
    await p.click('#btnPauseSettings'); await p.click('#scrSettings .btn-back');
    check('Settings "Done" from pause goes back to Pause', (await visibleScreen(p)) === 'scrPause');
    await p.click('#btnResume');
    check('Resume button resumes', (await mode(p)) === 'playing');
    await p.keyboard.press('Escape'); await p.click('#btnRestart');
    check('Restart starts a fresh run', (await mode(p)) === 'playing' && (await W(p, () => PWT.debug.world.time)) < 1);
    await p.keyboard.press('Escape'); await p.click('#btnPauseMenu');
    check('Main Menu goes back to the title', (await mode(p)) === 'title' && (await visibleScreen(p)) === 'scrTitle');
    // game over screen
    await p.click('#btnPlay');
    await forceGameOver(p);
    check('game over shows scrOver', (await visibleScreen(p)) === 'scrOver');
    await p.keyboard.press('Escape');
    check('Esc on game over does nothing', (await visibleScreen(p)) === 'scrOver');
    await sleep(800);
    await p.click('#btnOverMenu');
    check('game over "Menu" goes to the title', (await mode(p)) === 'title');
    await p.click('#btnPlay'); await forceGameOver(p); await sleep(800);
    await p.click('#btnAgain');
    check('game over "Play Again" restarts', (await mode(p)) === 'playing');
    await p.screenshot({ path: OUT + '/functional_menus.png' });
    await close(o, 'boot and menus');
  });

  // ------------------------------------------------------------------ focus / double start / restart lock
  await section('focus, keyboard activation, restart lock', async () => {
    let o = await open('mute=1&seed=7'), p = o.p;
    await sleep(200);
    check('Play has focus on the title', await W(p, () => document.activeElement && document.activeElement.id === 'btnPlay'));
    await p.keyboard.press('Space');
    await sleep(150);
    check('Space on the focused Play starts exactly one game', (await W(p, () => window._starts)) === 1 && (await mode(p)) === 'playing');
    check('…and does not also serve the ball', (await phase(p)) === 'serve');
    await W(p, () => PWT.debug.world && PWT.Game.toTitle()); await sleep(200);
    await p.keyboard.press('Enter'); await sleep(150);
    check('Enter on the focused Play starts exactly one game', (await W(p, () => window._starts)) === 2 && (await phase(p)) === 'serve');
    await W(p, () => PWT.Game.toTitle()); await sleep(200);
    await p.focus('#btnSettings'); await p.keyboard.press('Enter'); await sleep(100);
    check('Enter on a focused Settings button opens Settings (no game start)', (await visibleScreen(p)) === 'scrSettings' && (await W(p, () => window._starts)) === 2);
    await p.keyboard.press('Escape');
    // pause menu: Enter on Resume resumes without serving
    await p.click('#btnPlay'); await holdServe(p);
    await p.keyboard.press('Escape'); await sleep(100);
    await p.keyboard.press('Enter'); await sleep(100);
    check('Enter on the focused Resume resumes without serving', (await mode(p)) === 'playing' && (await phase(p)) === 'serve');
    await p.keyboard.press('Escape'); await sleep(100);
    await p.keyboard.press('Space'); await sleep(100);
    check('Space on the focused Resume resumes without serving', (await mode(p)) === 'playing' && (await phase(p)) === 'serve');
    // restart lock
    const n0 = await W(p, () => window._starts);
    await W(p, () => { PWT.debug.world.hearts = 1; PWT.debug.setSpeed(3); });
    await dropBall(p);
    await p.waitForFunction(() => PWT.debug.mode === 'over', null, { timeout: 15000, polling: 'raf' });
    await W(p, () => PWT.debug.setSpeed(1));
    await p.keyboard.press('Enter');
    const lockedEnter = await mode(p);
    await p.click('#btnAgain', { force: true });
    const lockedClick = await mode(p);
    const sinceOver = await W(p, () => performance.now() - PWT.Game.overAt);
    check('Enter right after game over is ignored (0.7 s lock)', lockedEnter === 'over' || sinceOver > 700, 'mode ' + lockedEnter + ' after ' + sinceOver.toFixed(0) + ' ms');
    check('Play Again click inside the 0.7 s lock is ignored', lockedClick === 'over' || sinceOver > 700, 'mode ' + lockedClick);
    await sleep(800);
    await p.keyboard.press('Enter'); await sleep(100);
    check('Enter after the lock restarts exactly once', (await mode(p)) === 'playing' && (await W(p, () => window._starts)) === n0 + 1);
    // Space on focused Play Again
    await forceGameOver(p); await sleep(850);
    const n1 = await W(p, () => window._starts);
    check('Play Again has focus on game over', await W(p, () => document.activeElement && document.activeElement.id === 'btnAgain'));
    await p.keyboard.press('Space'); await sleep(150);
    check('Space on the focused Play Again restarts exactly once and does not serve', (await W(p, () => window._starts)) === n1 + 1 && (await phase(p)) === 'serve');
    // Enter while the Menu button is focused on game over → goes to the menu, not a restart
    await forceGameOver(p); await sleep(850);
    await p.focus('#btnOverMenu'); await p.keyboard.press('Enter'); await sleep(100);
    check('Enter on a focused "Menu" (game over) opens the title', (await mode(p)) === 'title');
    await close(o, 'focus');
  });

  // ------------------------------------------------------------------ input: mouse + keyboard + HUD
  await section('input: mouse, keyboard, HUD buttons, auto-serve', async () => {
    const o = await open('mute=1&seed=7&autostart=1&diff=easy'), p = o.p;
    await holdServe(p);
    await p.mouse.move(250, 400); await sleep(600);
    const xl = await W(p, () => PWT.debug.world.paddle.x);
    await p.mouse.move(1050, 400); await sleep(600);
    const xr = await W(p, () => PWT.debug.world.paddle.x);
    const want = await W(p, () => PWT.Game.renderer.toWorldX(PWT.Game.renderer.toLogical(1050, 400)[0]));
    check('mouse move (no button) steers left', xl < 5, 'x=' + xl.toFixed(2));
    check('mouse move steers right to the pointer', Math.abs(xr - want) < 0.3, 'x=' + xr.toFixed(2) + ' want ' + want.toFixed(2));
    check('mouse move alone does not serve', (await phase(p)) === 'serve');
    // HUD buttons
    const pauseBox = await p.locator('#btnPause').boundingBox();
    const tg0 = await W(p, () => PWT.debug.world.paddle.target);
    await p.mouse.move(pauseBox.x + pauseBox.width / 2, pauseBox.y + pauseBox.height / 2); await sleep(400);
    const xh = await W(p, () => PWT.debug.world.paddle.x), tg1 = await W(p, () => PWT.debug.world.paddle.target);
    check('hovering the HUD Pause button does not steer', tg1 === tg0, 'target ' + tg0 + ' → ' + tg1);
    await p.mouse.down(); await p.mouse.up(); await sleep(100);
    check('clicking HUD Pause pauses and does not serve', (await mode(p)) === 'paused' && (await phase(p)) === 'serve');
    await p.keyboard.press('Escape');
    const muteBox = await p.locator('#btnMuteHud').boundingBox();
    const m0 = await W(p, () => PWT.Game.settings.muted || PWT.Game.urlMute);
    await p.mouse.move(muteBox.x + muteBox.width / 2, muteBox.y + muteBox.height / 2);
    await p.mouse.down(); await p.mouse.up(); await sleep(100);
    const m1 = await W(p, () => PWT.Game.settings.muted || PWT.Game.urlMute);
    check('clicking HUD Mute toggles sound and does not serve or steer', m0 !== m1 && (await phase(p)) === 'serve' && (await mode(p)) === 'playing'
      && Math.abs((await W(p, () => PWT.debug.world.paddle.x)) - xh) < 0.05);
    await p.mouse.down(); await p.mouse.up();   // back on
    // click on the field serves
    await p.mouse.click(640, 400); await sleep(50);
    check('click on the field serves', (await phase(p)) === 'play');
    // keyboard
    await W(p, () => PWT.debug.startGame()); await holdServe(p); await sleep(100);
    for (const [key, dir] of [['ArrowLeft', -1], ['ArrowRight', 1], ['KeyA', -1], ['KeyD', 1]]) {
      await W(p, () => { const w = PWT.debug.world; w.paddle.x = w.paddle.px = 8; w.paddle.vx = 0; });
      const x0 = await W(p, () => PWT.debug.world.paddle.x);
      await p.keyboard.down(key); await sleep(250); await p.keyboard.up(key);
      const x1 = await W(p, () => PWT.debug.world.paddle.x);
      await sleep(350);
      const x2 = await W(p, () => PWT.debug.world.paddle.x), vx = await W(p, () => PWT.debug.world.paddle.vx);
      await sleep(250);
      const x3 = await W(p, () => PWT.debug.world.paddle.x);
      check(key + ' moves Pip ' + (dir < 0 ? 'left' : 'right'), (x1 - x0) * dir > 1, x0.toFixed(2) + ' → ' + x1.toFixed(2));
      // KEY_RESP 22/s: from 20 u/s Pip glides ≈ 0.9 u, then stands still
      check(key + ' stops on keyup (short glide, then still)', Math.abs(x2 - x1) < 1.1 && Math.abs(x3 - x2) < 0.02 && Math.abs(vx) < 0.3, 'glide ' + (x2 - x1).toFixed(2) + ' drift ' + (x3 - x2).toFixed(3) + ' vx ' + vx.toFixed(2));
    }
    // both keys held = stand still; one released = move (from the middle: the last KeyD run can end at the right wall)
    await sleep(300);
    await W(p, () => { const w = PWT.debug.world; w.paddle.target = null; w.paddle.x = w.paddle.px = 8; w.paddle.vx = 0; });
    await p.keyboard.down('ArrowLeft'); await p.keyboard.down('ArrowRight');
    await sleep(200);   // the short glide from the moment only ← was down
    const xb0 = await W(p, () => PWT.debug.world.paddle.x); await sleep(250);
    const xb1 = await W(p, () => PWT.debug.world.paddle.x);
    await p.keyboard.up('ArrowLeft'); await sleep(200);
    const xb2 = await W(p, () => PWT.debug.world.paddle.x);
    await p.keyboard.up('ArrowRight');
    check('← and → held together cancel out; releasing ← moves right', Math.abs(xb1 - xb0) < 0.2 && xb2 - xb1 > 0.5);
    await p.keyboard.press('Space');
    check('Space serves', (await phase(p)) === 'play');
    await W(p, () => PWT.debug.startGame()); await holdServe(p);
    await p.keyboard.press('Enter');
    check('Enter serves', (await phase(p)) === 'play');
    // keys released while paused don't stick
    await W(p, () => PWT.debug.startGame()); await holdServe(p);
    await p.keyboard.down('ArrowLeft'); await p.keyboard.press('Escape'); await p.keyboard.up('ArrowLeft'); await p.keyboard.press('Escape');
    const xs0 = await W(p, () => PWT.debug.world.paddle.x); await sleep(300);
    check('a key released during pause does not keep Pip moving', Math.abs((await W(p, () => PWT.debug.world.paddle.x)) - xs0) < 0.15);
    // auto-serve after 3 s
    await W(p, () => PWT.debug.startGame());
    await p.waitForFunction(() => PWT.debug.world.phase === 'play', null, { timeout: 8000 });
    const tServe = await W(p, () => { const e = window._ev.filter(e => e.type === 'serve').pop(); return PWT.debug.world.time; });
    check('auto-serve after ~3 s without input', tServe >= 2.95 && tServe < 3.4, 'served at t=' + tServe.toFixed(2));
    await close(o, 'input desktop');
  });

  await section('input: touch', async () => {
    const o = await open('mute=1&seed=3&autostart=1&diff=easy', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }), p = o.p;
    check('touch device detected (pointer:coarse)', await W(p, () => PWT.Game.isTouch));
    await holdServe(p);
    const cdp = await o.ctx.newCDPSession(p);
    const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
    // a slow slide: moves, no serve
    await touch('touchStart', 150, 250);
    for (let i = 1; i <= 12; i++) { await touch('touchMove', 150 + i * 45, 250); await sleep(35); }
    await sleep(100);
    await touch('touchEnd');
    await sleep(400);
    const want = await W(p, () => PWT.Game.renderer.toWorldX(PWT.Game.renderer.toLogical(690, 250)[0]));
    const x = await W(p, () => PWT.debug.world.paddle.x);
    check('a finger slide moves Pip to the finger', Math.abs(x - want) < 0.4, 'x=' + x.toFixed(2) + ' want ' + want.toFixed(2));
    check('a slide does not serve', (await phase(p)) === 'serve');
    // a short tap serves
    await p.touchscreen.tap(300, 250); await sleep(100);
    check('a tap serves', (await phase(p)) === 'play');
    // compass on a phone: a held ball aims by sliding, and a tap anywhere lets go without yanking Pip
    await W(p, () => { PWT.debug.giveMagnet(); const w = PWT.debug.world, b = w.ball; w.paddle.target = w.paddle.x = w.paddle.px = 8; w.paddle.vx = 0; b.x = b.px = 8.5; b.y = b.py = 2.4; b.vx = 0; b.vy = -5; });
    await p.waitForFunction(() => PWT.debug.world.ball && PWT.debug.world.ball.stuck, null, { timeout: 3000 }).catch(() => {});
    await W(p, () => { const b = PWT.debug.world.ball; if (b && b.stuck) b.stuckT = 6; });   // time to slide in a slow test browser
    const sx0 = await W(p, () => PWT.debug.world.paddle.x);
    await touch('touchStart', 420, 250);
    for (let i = 1; i <= 6; i++) { await touch('touchMove', 420 - i * 30, 250); await sleep(30); }
    await touch('touchEnd'); await sleep(250);
    const aim = await W(p, () => ({ x: PWT.debug.world.paddle.x, stuck: !!(PWT.debug.world.ball && PWT.debug.world.ball.stuck), ev: window._ev.filter(e => /stick|release|magnet|serve/.test(e.type)).map(e => e.type + (e.auto != null ? ':' + e.auto : '')).join(' ') }));
    check('touch: sliding while the ball is held moves Pip (aims) and keeps it held', aim.stuck && aim.x < sx0 - 0.5, JSON.stringify([sx0, aim]));
    await p.touchscreen.tap(780, 250); await sleep(80);
    const rel = await W(p, () => ({ x: PWT.debug.world.paddle.x, stuck: !!(PWT.debug.world.ball && PWT.debug.world.ball.stuck) }));
    check('touch: a tap lets the held ball go, Pip stays put', !rel.stuck && Math.abs(rel.x - aim.x) < 0.3, JSON.stringify([aim, rel]));
    // HUD buttons via touch
    await W(p, () => PWT.debug.startGame()); await holdServe(p); await sleep(100);
    const xb = await W(p, () => PWT.debug.world.paddle.x);
    const pb = await p.locator('#btnPause').boundingBox();
    await p.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2); await sleep(150);
    check('tapping HUD Pause pauses without serving or steering', (await mode(p)) === 'paused' && (await phase(p)) === 'serve' && Math.abs((await W(p, () => PWT.debug.world.paddle.x)) - xb) < 0.05);
    const rb = await p.locator('#btnResume').boundingBox();
    await p.touchscreen.tap(rb.x + rb.width / 2, rb.y + rb.height / 2); await sleep(700);
    check('tapping Resume resumes and its ghost click does not serve', (await mode(p)) === 'playing' && (await phase(p)) === 'serve');
    const mb = await p.locator('#btnMuteHud').boundingBox();
    await p.touchscreen.tap(mb.x + mb.width / 2, mb.y + mb.height / 2); await sleep(150);
    check('tapping HUD Mute does not serve or steer', (await phase(p)) === 'serve' && Math.abs((await W(p, () => PWT.debug.world.paddle.x)) - xb) < 0.05);
    // second finger taps Pause while the first steers (iOS sends no click for the 2nd finger)
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 250, id: 1 }] });
    await sleep(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 250, id: 1 }, { x: pb.x + pb.width / 2, y: pb.y + pb.height / 2, id: 2 }] });
    await sleep(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: 200, y: 250, id: 1 }] });
    await sleep(50);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await sleep(150);
    check('a second finger can tap Pause while steering', (await mode(p)) === 'paused');
    await p.screenshot({ path: OUT + '/functional_touch.png' });
    await close(o, 'input touch');
  });

  // ------------------------------------------------------------------ rules
  await section('rules', async () => {
    const o = await open('mute=1&seed=7&autostart=1&diff=easy'), p = o.p;
    // block scoring
    const r1 = await W(p, () => {
      const w = PWT.debug.world; w.serve();
      const br = w.bricks.filter(b => b.alive && b.kind === 'block').sort((a, b) => a.y - b.y)[0];
      const s0 = w.score, n0 = w.stats.bricks;
      const b = w.ball; b.x = br.x; b.y = br.y - br.h / 2 - 0.5; b.px = b.x; b.py = b.y; b.vx = 0; b.vy = b.speed;
      return { id: br.id, s0, n0 };
    });
    await sleep(300);
    const r1b = await W(p, id => { const w = PWT.debug.world, br = w.bricks.find(b => b.id === id); return { alive: br.alive, s: w.score, n: w.stats.bricks }; }, r1.id);
    check('a 1-hit block breaks and scores +10', !r1b.alive && r1b.s - r1.s0 === 10 && r1b.n === r1.n0 + 1, JSON.stringify([r1, r1b]));
    // tough block: two hits, +10 each
    const t = await W(p, () => {
      const w = PWT.debug.world;
      let tb = w.bricks.find(b => b.alive && b.kind === 'tough');
      if (!tb) { tb = w.bricks.filter(b => b.alive && b.kind === 'block').sort((a, b) => a.y - b.y)[0]; tb.kind = 'tough'; tb.hp = tb.maxHp = 2; }   // zone 0 on Easy may have none
      w.bricks.forEach(b => { if (b !== tb && b.y < tb.y && Math.abs(b.x - tb.x) < 1.5) b.alive = false; });
      return { id: tb.id, hp: tb.hp };
    });
    const hitFromBelow = id => W(p, id => {
      const w = PWT.debug.world, br = w.bricks.find(b => b.id === id), b = w.ball;
      if (!b) return null;
      const s0 = w.score; w.combo = 0; b.x = br.x; b.y = br.y - br.h / 2 - 0.5; b.px = b.x; b.py = b.y; b.vx = 0; b.vy = b.speed; return s0;
    }, id);
    const s0 = await hitFromBelow(t.id); await sleep(300);
    const t1 = await W(p, id => { const w = PWT.debug.world, br = w.bricks.find(b => b.id === id); return { alive: br.alive, hp: br.hp, s: w.score }; }, t.id);
    check('a tough block survives the 1st hit (+10)', t.hp === 2 && t1.alive && t1.hp === 1 && t1.s - s0 === 10, JSON.stringify([t, t1, s0]));
    const s1 = await hitFromBelow(t.id); await sleep(300);
    const t2 = await W(p, id => { const w = PWT.debug.world, br = w.bricks.find(b => b.id === id); return { alive: br.alive, s: w.score }; }, t.id);
    check('a tough block breaks on the 2nd hit (+10)', !t2.alive && t2.s - s1 === 10, JSON.stringify([t2, s1]));
    // gem block drops a gem; catching it scores +25 and counts
    const sb = await W(p, () => { const w = PWT.debug.world; const k = w.bricks.find(b => b.alive && b.kind === 'gem'); if (!k) return null; w.bricks.forEach(b => { if (b !== k && b.y < k.y && Math.abs(b.x - k.x) < 1.5) b.alive = false; }); return { id: k.id, n: w.gems.length }; });
    check('layout 0 has a treasure chest', !!sb);
    if (sb) {
      await hitFromBelow(sb.id); await sleep(250);
      const st = await W(p, () => PWT.debug.world.gems.length);
      check('a treasure chest drops a falling coin', st > sb.n, 'gems ' + sb.n + ' → ' + st);
    }
    await W(p, () => PWT.debug.drop('gem'));
    const c0 = await W(p, () => { const w = PWT.debug.world, s = w.gems[w.gems.length - 1]; const r = { score: w.score, count: w.gemCount }; if (w.ball) { w.ball.x = 15; w.ball.y = 3; } s.x = s.px = w.paddle.x; s.y = s.py = 1.5; s.vy = -2; return r; });
    await sleep(250);
    const c1 = await W(p, () => ({ score: PWT.debug.world.score, count: PWT.debug.world.gemCount, ev: window._ev.filter(e => e.type === 'gemCatch').pop() }));
    check('catching a coin scores +25 and counts it (gemCatch event)', c1.count === c0.count + 1 && c1.score - c0.score >= 25 && c1.ev && c1.ev.count === c1.count, JSON.stringify([c0, c1]));
    // hearts lost when the ball falls (no vine)
    await W(p, () => PWT.debug.startGame());
    const h0 = await W(p, () => PWT.debug.world.hearts);
    await dropBall(p); await sleep(400);
    const lost = await W(p, () => ({ hearts: PWT.debug.world.hearts, phase: PWT.debug.world.phase, ev: window._ev.filter(e => e.type === 'heartLost').length }));
    check('ball past Pip costs a heart and goes back to serve', lost.hearts === h0 - 1 && lost.phase === 'serve' && lost.ev >= 1, JSON.stringify(lost));
    // Easy rope-net
    await W(p, () => PWT.debug.startGame());
    const n0 = await W(p, () => ({ saves: PWT.debug.world.net.saves, hearts: PWT.debug.world.hearts }));
    const NS = await W(p, () => PWT.World.CONFIG.DIFF.easy.netSaves);
    check('Easy starts with ' + NS + ' net saves (DIFF.easy.netSaves)', n0.saves === NS && NS >= 2);
    await dropBall(p, true); await sleep(400);
    const n1 = await W(p, () => ({ saves: PWT.debug.world.net.saves, hearts: PWT.debug.world.hearts, vy: PWT.debug.world.ball && PWT.debug.world.ball.vy, phase: PWT.debug.world.phase }));
    check('the Easy rope-net saves the ball (no heart lost, ball goes up)', n1.saves === NS - 1 && n1.hearts === n0.hearts && n1.phase === 'play', JSON.stringify(n1));
    for (let i = 1; i <= NS; i++) { await dropBall(p, true); await sleep(400); }
    const n2 = await W(p, () => ({ saves: PWT.debug.world.net.saves, hearts: PWT.debug.world.hearts }));
    check('after all net saves the next fall costs a heart', n2.saves === 0 && n2.hearts === n0.hearts - 1, JSON.stringify(n2));
    check('net saves per difficulty: easy ' + NS + ', normal 1, hard 0', await W(p, n => ['easy', 'normal', 'hard'].map(d => new PWT.World({ seed: 1, difficulty: d }).net.saves).join() === n + ',1,0', NS));
    // the compass: catching the bubble turns it on; coins curve toward Pip; the ball is held; tap/Space releases
    await W(p, () => PWT.debug.startGame()); await holdServe(p); await p.keyboard.press('Space');
    await W(p, () => { window._ev = []; PWT.debug.drop('magnet'); const w = PWT.debug.world, m = w.powerups[w.powerups.length - 1]; m.x = m.px = w.paddle.x; m.y = m.py = 1.6; m.vy = -2; if (w.ball) { w.ball.x = 15; w.ball.y = 6; } });
    await p.waitForFunction(() => window._ev.some(e => e.type === 'magnetGet'), null, { timeout: 5000 }).catch(() => {});
    const mg = await W(p, () => ({ t: PWT.debug.world.magnet.t, max: PWT.debug.world.magnet.max, face: PWT.debug.world.paddle.face, stat: PWT.debug.world.stats.magnets }));
    check('catching a compass bubble turns the compass on (magnetGet, face magnet)', mg.t > 0 && mg.t <= mg.max && mg.stat >= 1, JSON.stringify(mg));
    check('the compass lasts 12 s on Easy (10 Normal, 8 Hard)', Math.abs(mg.max - 12) < 0.01 && await W(p, () => ['normal', 'hard'].map(d => { const w = new PWT.World({ seed: 1, difficulty: d }); w.debugMagnet(); return w.magnet.max; }).join() === '10,8'), JSON.stringify(mg));
    // a gem 4 u to the side is pulled toward Pip (it moves sideways toward the paddle)
    const pull = await W(p, () => { const w = PWT.debug.world; PWT.debug.drop('gem'); const g = w.gems[w.gems.length - 1]; g.x = g.px = Math.max(1, Math.min(15, w.paddle.x + (w.paddle.x > 8 ? -4 : 4))); g.y = g.py = 3.2; g.vx = 0; g.vy = 0; return { id: g.id, d0: Math.abs(g.x - w.paddle.x) }; });
    await sleep(350);
    const pull2 = await W(p, id => { const w = PWT.debug.world, g = w.gems.find(g => g.id === id); return g ? { d: Math.abs(g.x - w.paddle.x), pulled: g.pulled } : { caught: true }; }, pull.id);
    check('the compass pulls a nearby coin toward Pip (smoothly, gem.pulled)', pull2.caught || (pull2.pulled && pull2.d < pull.d0 - 0.2), JSON.stringify([pull, pull2]));
    // the ball is held when it lands on Pip
    await W(p, () => { const w = PWT.debug.world, b = w.ball; b.x = b.px = w.paddle.x + 0.7; b.y = b.py = 2.4; b.vx = 0; b.vy = -5; });
    await p.waitForFunction(() => PWT.debug.world.ball && PWT.debug.world.ball.stuck, null, { timeout: 3000 }).catch(() => {});
    const sk = await W(p, () => { const b = PWT.debug.world.ball; return b && { stuck: b.stuck, onPaddle: b.onPaddle, off: b.stuckOff, t: b.stuckT, ev: window._ev.some(e => e.type === 'stick') }; });
    check('a falling ball is held on the sail (stuck, stick event, offset kept)', sk && sk.stuck && sk.onPaddle && sk.ev && Math.abs(sk.off - 0.7) < 0.35, JSON.stringify(sk));
    await W(p, () => PWT.debug.setPaddle(4)); await sleep(400);
    const follow = await W(p, () => { const w = PWT.debug.world; return { dx: w.ball.x - w.paddle.x, stuck: w.ball.stuck }; });
    check('the held ball follows Pip (aim by sliding)', follow.stuck && Math.abs(follow.dx - sk.off) < 0.05, JSON.stringify(follow));
    await p.keyboard.press('Space'); await sleep(60);
    const rl = await W(p, () => { const b = PWT.debug.world.ball; return { stuck: b.stuck, vy: b.vy, vx: b.vx, ev: window._ev.filter(e => e.type === 'release').pop() }; });
    check('Space releases the held ball upward (release event, auto false)', !rl.stuck && rl.vy > 0 && rl.ev && rl.ev.auto === false, JSON.stringify(rl));
    check('a right-of-centre release goes right', rl.vx > 0, JSON.stringify(rl));
    // auto release after ~1.5 s
    await W(p, () => { const w = PWT.debug.world, b = w.ball; b.x = b.px = w.paddle.x - 0.4; b.y = b.py = 2.4; b.vx = 0; b.vy = -5; });
    await p.waitForFunction(() => PWT.debug.world.ball && PWT.debug.world.ball.stuck, null, { timeout: 3000 }).catch(() => {});
    const ts = await W(p, () => PWT.debug.world.time);
    await p.waitForFunction(() => window._ev.some(e => e.type === 'release' && e.auto), null, { timeout: 5000 }).catch(() => {});
    const tr = await W(p, () => PWT.debug.world.time);
    check('a held ball lets go by itself after ~1.5 s', tr - ts > 1.0 && tr - ts < 2.2 && !(await W(p, () => PWT.debug.world.ball.stuck)), (tr - ts).toFixed(2) + ' s');
    // the compass runs out (warn, end) and a ball held at the end is released at once
    await W(p, () => { PWT.debug.world.magnet.t = 2.2; PWT.debug.setSpeed(2); });
    await p.waitForFunction(() => window._ev.some(e => e.type === 'magnetEnd'), null, { timeout: 8000 }).catch(() => {});
    await W(p, () => PWT.debug.setSpeed(1));
    const me = await W(p, () => ({ warn: window._ev.some(e => e.type === 'magnetWarn'), end: window._ev.some(e => e.type === 'magnetEnd'), t: PWT.debug.world.magnet.t, stuck: !!(PWT.debug.world.ball && PWT.debug.world.ball.stuck) }));
    check('the compass warns at 2 s and ends (magnetWarn, magnetEnd, nothing stuck)', me.warn && me.end && me.t === 0 && !me.stuck, JSON.stringify(me));
    // tap on touch: tested in the touch section; HUD shows the compass timer (drawn when on)
    await W(p, () => { window._drawn = new Set(); const R = PWT.Game.renderer, ds = R.drawSpr; R.drawSpr = function (g, key) { window._drawn.add(key); return ds.apply(this, arguments); }; PWT.debug.giveMagnet(); });
    await sleep(200);
    check('the HUD draws the compass timer and the coin counter while the compass is on', await W(p, () => window._drawn.has('magnet') && window._drawn.has('gem_hud')));
    // zone clear → descend to the next zone (bot finishes the last block)
    await W(p, () => { const R = PWT.Game.renderer, d = R.descend; window._desc = []; R.descend = function (i, dur) { window._desc.push([i, dur]); return d.apply(this, arguments); }; PWT.debug.startGame(); window._ev = []; PWT.debug.clearBricks(1); PWT.debug.setBot(true, 1); PWT.debug.setSpeed(6); });
    await p.waitForFunction(() => window._ev.some(e => e.type === 'levelUp'), null, { timeout: 60000 });
    await W(p, () => PWT.debug.setSpeed(1));
    const lc = await W(p, () => { const c = window._ev.find(e => e.type === 'levelClear'), g = window._ev.find(e => e.type === 'heartGain' && e.why === 'zone'); const w = PWT.debug.world; return { c, g: !!g, level: w.level, zone: w.zone, left: w.bricksLeft(), phase: w.phase, saves: w.net.saves }; });
    check('clearing the last crate → levelClear, the sail transition, then the next island (zone 1)', lc.c && lc.level === 1 && lc.zone === 1 && lc.left > 10, JSON.stringify(lc));
    check('island clear bonus = 100 + 20 per heart, +1 heart', lc.c && lc.c.pts >= 100 && (lc.c.pts - 100) % 20 === 0 && lc.g, JSON.stringify(lc.c));
    check('net saves refill for the new island', lc.saves === NS);
    const gz = await W(p, () => { const i = window._ev.findIndex(e => e.type === 'levelUp'), g = window._ev.slice(i).find(e => e.type === 'wind'); return { g, grav: window._ev.filter(e => e.type === 'gravity').length }; });
    check('a natural island clear emits wind {start: true, zone 1, never calm} right after levelUp', gz.g && gz.g.start === true && gz.g.zone === 1 && gz.g.dir !== 0 && gz.g.label !== 'calm', JSON.stringify(gz));
    check('no "gravity" events any more (the twist is wind)', gz.grav === 0, gz.grav);
    const trot = await W(p, () => ({ scene: PWT.Game.renderer.vis.cur, t: PWT.Game.renderer.vis.t }));
    const desc = await W(p, () => window._desc);
    check('the sail transition starts once on levelClear and lands on the Jungle Cove scene', trot.scene === 1 && desc.length >= 1 && desc[0][0] === 1, JSON.stringify({ trot, desc }));
    await W(p, () => PWT.debug.setBot(false));
    await p.screenshot({ path: OUT + '/functional_zone2.png' });
    // game over at 0 hearts
    await W(p, () => { PWT.debug.startGame(); window._ev = []; PWT.debug.world.hearts = 1; });
    await dropBall(p);
    await p.waitForFunction(() => PWT.debug.world.phase !== 'play', null, { timeout: 5000 }).catch(() => {});
    const go = await W(p, () => ({ phase: PWT.debug.world.phase, hearts: PWT.debug.world.hearts, ev: window._ev.some(e => e.type === 'gameOver') }));
    check('losing the last heart → phase over + gameOver event', go.phase === 'over' && go.hearts === 0 && go.ev, JSON.stringify(go));
    await p.waitForFunction(() => PWT.debug.mode === 'over', null, { timeout: 5000 });
    check('…then the game over screen', (await visibleScreen(p)) === 'scrOver');
    await close(o, 'rules');
  });

  // ------------------------------------------------------------------ the wind twist (DESIGN §5–6)
  await section('wind: constants, start events, setWind, getState fields', async () => {
    const o = await open('mute=1&seed=7&diff=normal'), p = o.p;
    await W(p, () => { window._ev = []; PWT.debug.startGame(); });   // spies are on now: catch the reset event too
    await holdServe(p); await sleep(300);
    const C = await W(p, () => ({ ZW: PWT.World.ZONE_WIND, Z: PWT.World.ZONES, warn: PWT.World.CONFIG.WIND_WARN, ease: PWT.World.CONFIG.WIND_EASE,
      K: PWT.World.CONFIG.ITEM_WIND_K, WW: PWT.Renderer.W_WORD, ZI: PWT.Renderer.ZONE_INFO.map(z => ({ name: z.name, wind: z.wind })),
      zg: typeof PWT.World.ZONE_G, ge: typeof PWT.World.CONFIG.GRAV_EASE, gw: typeof PWT.Renderer.G_WORD, windK: ['easy', 'normal', 'hard'].map(d => PWT.World.CONFIG.DIFF[d].windK) }));
    check('islands are beach/jungle/cliffs/frost', C.Z.join() === 'beach,jungle,cliffs,frost', C.Z.join());
    check('the gravity twist is gone (no ZONE_G, GRAV_EASE, G_WORD)', C.zg === 'undefined' && C.ge === 'undefined' && C.gw === 'undefined', JSON.stringify([C.zg, C.ge, C.gw]));
    const mx = C.ZW.map(z => z.max);
    check('ZONE_WIND: 4 islands, cliffs the windiest, beach the gentlest, every interval > WIND_WARN', C.ZW.length === 4 && Math.max(...mx) === mx[2] && Math.min(...mx) === mx[0] && C.ZW.every(z => z.every[0] > C.warn && z.every[1] >= z.every[0]), JSON.stringify(C.ZW));
    check('WIND_WARN = 1.5 s, WIND_EASE ≈ 1 s', C.warn === 1.5 && Math.abs(C.ease - 1) < 0.01, C.warn + ' / ' + C.ease);
    check('wind is gentler on Easy, stronger on Hard (DIFF.windK)', C.windK[0] < C.windK[1] && C.windK[1] < C.windK[2], C.windK.join());
    const r0 = await W(p, () => ({ wind: window._ev.filter(e => e.type === 'wind'), grav: window._ev.filter(e => e.type === 'gravity').length, st: PWT.debug.getState() }));
    check('reset emits exactly one wind {start: true, zone 0}; Palm Beach starts calm', r0.wind.length === 1 && r0.wind[0].start === true && r0.wind[0].zone === 0 && r0.wind[0].dir === 0 && r0.wind[0].label === 'calm', JSON.stringify(r0.wind));
    check('no gravity event at reset', r0.grav === 0, r0.grav);
    const st = r0.st;
    check('getState has windAx / windDir / windLabel / windNext (numbers + label)', typeof st.windAx === 'number' && [-1, 0, 1].includes(st.windDir) && ['calm', 'breeze', 'gust'].includes(st.windLabel) && typeof st.windNext === 'number' && st.windNext > 0 && !('gLabel' in st), JSON.stringify(st));
    // setWind
    const sw = await W(p, () => {
      const w = PWT.debug.world, out = {}, sc = w._windScale();
      for (const ax of [0.8, -0.8, 0.3, -0.3, 0]) { PWT.debug.setWind(ax); out[ax] = PWT.debug.getState(); }
      out.scale = sc; out.every = PWT.World.ZONE_WIND[w.zone].every[1];
      return out;
    });
    const lab = ax => Math.abs(ax) < 1e-9 ? 'calm' : Math.abs(ax) / sw.scale >= 0.8 - 1e-9 ? 'gust' : 'breeze';
    for (const ax of [0.8, -0.8, 0.3, -0.3, 0]) {
      const s = sw[ax];
      check('setWind(' + ax + '): getState windAx ' + ax + ', windDir ' + Math.sign(ax) + ', label ' + lab(ax) + ', next = a full interval', Math.abs(s.windAx - ax) < 1e-4 && s.windDir === Math.sign(ax) && s.windLabel === lab(ax) && Math.abs(s.windNext - sw.every) < 1e-3, JSON.stringify(s));
    }
    // the wind clock holds while paused
    await W(p, () => PWT.debug.setWind(0.4));
    await p.keyboard.press('Escape');
    const n0 = await W(p, () => PWT.debug.getState().windNext); await sleep(500);
    const n1 = await W(p, () => PWT.debug.getState().windNext);
    await p.keyboard.press('Escape'); await sleep(300);
    const n2 = await W(p, () => PWT.debug.getState().windNext);
    check('the wind clock stops while paused and runs again after resume', n1 === n0 && n2 < n1, [n0, n1, n2].join(' → '));
    // levelUp → wind {start} for every island (+ round 2), never calm, strength 0.5…1 × the island's scale
    for (const lv of [1, 2, 3, 4, 5]) {
      const z = lv % 4;
      const pre = await W(p, lv => {
        const w = PWT.debug.world, prevAx = w.wind.ax, n0 = w.events.length;
        PWT.debug.gotoLevel(lv); w.serveT = -1e6;
        const ev = w.events.slice(n0);   // not drained yet
        return { prevAx, ev: ev.map(e => e.type), wev: ev.filter(e => e.type === 'wind'), scale: w._windScale(), target: w.wind.target, ax: w.wind.ax, easeT: w.wind.easeT };
      }, lv);
      const tag = 'level ' + lv + ' (' + C.ZI[z].name + (lv >= 4 ? ', round 2' : '') + ')';
      const e = pre.wev[0] || {};
      check(tag + ': wind {start: true} right after levelUp, zone ' + z + ', not calm', pre.ev.indexOf('levelUp') >= 0 && pre.ev.indexOf('wind') > pre.ev.indexOf('levelUp') && pre.wev.length === 1 && e.start === true && e.zone === z && e.dir !== 0 && e.label !== 'calm', JSON.stringify(pre));
      const f = Math.abs(e.ax) / pre.scale;
      check(tag + ': start wind strength is 0.5…1 × the island scale and eases in from the old wind', f >= 0.5 - 1e-6 && f <= 1 + 1e-6 && Math.abs(pre.target - e.ax) < 1e-9 && pre.easeT === 0 && Math.abs(pre.ax - pre.prevAx) < 1e-6, JSON.stringify({ f, prevAx: pre.prevAx, ax: pre.ax, target: pre.target }));
    }
    await close(o, 'wind basics');
  });

  await section('wind: windWarn 1.5 s ahead, change, ease, HUD / flag / Gusty / banner', async () => {
    const o = await open('mute=1&seed=7&diff=normal&autostart=1'), p = o.p;
    const C_WW = await W(p, () => PWT.Renderer.W_WORD), C_ZI = await W(p, () => PWT.Renderer.ZONE_INFO.map(z => ({ name: z.name, wind: z.wind })));
    await holdServe(p); await sleep(2200);   // past the start banner
    await W(p, () => {
      const R = PWT.Game.renderer, g = R.ctx;
      window._txt = new Set(); window._spr = [];
      if (!g._ft) { g._ft = g.fillText; g.fillText = function (s) { window._txt.add(String(s)); return g._ft.apply(this, arguments); }; }
      const ds = R.drawSpr; R.drawSpr = function (gg, key, x, y, w, h, ax, ay, rot, sx) { if (window._spr.length < 20000 && /^(flag|gusty)/.test(key)) window._spr.push([key, sx == null ? 1 : sx]); return ds.apply(this, arguments); };
      R._errs = 0; ['drawFlag', 'drawGusty', 'drawHud'].forEach(n => { const f = R[n]; R[n] = function () { try { return f.apply(this, arguments); } catch (e) { R._errs++; throw e; } }; });
    });
    // HUD words for each label
    const words = {};
    const SC = await W(p, () => PWT.debug.world._windScale());   // u/s² for a full-strength wind on this island
    for (const [ax, lab] of [[0, 'calm'], [0.6 * SC, 'breeze'], [0.9 * SC, 'gust']]) {
      await W(p, ax => { PWT.debug.setWind(ax); window._txt.clear(); }, ax); await sleep(250);
      words[lab] = await W(p, w => window._txt.has(w), C_WW[lab]);
    }
    check('HUD wind gauge word: Calm / Breeze / Gust! (Renderer.W_WORD)', words.calm && words.breeze && words.gust, JSON.stringify(words));
    // the flag: calm = limp, + = blows right, − = blows left (mirrored)
    const flag = {};
    for (const ax of [0, 0.8, -0.8]) {
      await W(p, ax => PWT.debug.setWind(ax), ax); await sleep(1600);   // the cloth lags ≈ 0.33 s
      await W(p, () => { window._spr = []; }); await sleep(250);
      flag[ax] = await W(p, () => window._spr.filter(s => /^flag/.test(s[0])));
    }
    check('flag hangs limp in a calm (flag_calm)', flag[0].length > 0 && flag[0].every(s => s[0] === 'flag_calm'), JSON.stringify(flag[0].slice(0, 3)));
    check('flag blows right in a +0.8 wind (flag_0/1, not mirrored)', flag[0.8].length > 0 && flag[0.8].every(s => /flag_[01]/.test(s[0]) && s[1] > 0), JSON.stringify(flag[0.8].slice(0, 3)));
    check('flag blows left in a −0.8 wind (mirrored)', flag[-0.8].length > 0 && flag[-0.8].every(s => /flag_[01]/.test(s[0]) && s[1] < 0), JSON.stringify(flag[-0.8].slice(0, 3)));
    check('flag flaps (both frames drawn in a gust)', new Set(flag[0.8].map(s => s[0])).size === 2 || new Set(flag[-0.8].map(s => s[0])).size === 2);
    // a natural change: push the clock to 1.7 s before the change and watch windWarn → wind
    await W(p, () => { PWT.debug.setWind(0.4); window._ev = []; window._txt.clear(); window._spr = []; PWT.debug.world.wind.next = 1.7; });
    await p.waitForFunction(() => window._ev.some(e => e.type === 'windWarn'), null, { timeout: 5000 }).catch(() => {});
    const ww = await W(p, () => { const w = PWT.debug.world, e = window._ev.find(e => e.type === 'windWarn'); return { e, next: w.wind.next, pending: w.wind.pending && Object.assign({}, w.wind.pending), gusty: PWT.Game.renderer.gusty && Object.assign({}, PWT.Game.renderer.gusty) }; });
    check('windWarn fires with {ax, dir, label, in: 1.5, zone}', ww.e && ww.e.in === 1.5 && typeof ww.e.ax === 'number' && [-1, 0, 1].includes(ww.e.dir) && ['calm', 'breeze', 'gust'].includes(ww.e.label) && ww.e.zone === 0, JSON.stringify(ww));
    check('windWarn: wind.pending holds the announced wind', ww.pending && ww.e && Math.abs(ww.pending.ax - ww.e.ax) < 1e-9 && ww.pending.dir === ww.e.dir, JSON.stringify(ww.pending));
    check('windWarn: Gusty appears (renderer.gusty with the new direction)', ww.gusty && ww.e && ww.gusty.dir === ww.e.dir, JSON.stringify(ww.gusty));
    await sleep(500);
    const warnTxt = await W(p, () => [...window._txt]);
    check('HUD shows "Wind coming!" / "Calm soon" during the warning', warnTxt.includes('Wind coming!') || warnTxt.includes('Calm soon'), warnTxt.filter(t => t.length < 16).join('|'));
    await p.waitForFunction(() => window._ev.some(e => e.type === 'wind' && !e.start), null, { timeout: 5000 }).catch(() => {});
    const ch = await W(p, () => { const w = PWT.debug.world, a = window._ev.find(e => e.type === 'windWarn'), b = window._ev.find(e => e.type === 'wind' && !e.start); return { a, b, from: w.wind.from, ax: w.wind.ax, target: w.wind.target, pending: w.wind.pending, next: w.wind.next }; });
    check('the change comes 1.5 s (game time) after windWarn', ch.a && ch.b && Math.abs((ch.b.t - ch.a.t) - 1.5) < 0.03, ch.a && ch.b ? (ch.b.t - ch.a.t).toFixed(3) + ' s' : JSON.stringify(ch));
    check('the change is the announced wind (wind {start:false} = windWarn ax/dir), pending cleared', ch.a && ch.b && Math.abs(ch.b.ax - ch.a.ax) < 1e-6 && ch.b.dir === ch.a.dir && ch.pending === null && ch.next > 1.5, JSON.stringify(ch));
    const t0 = ch.b ? ch.b.t : 0;
    await p.waitForFunction(t => PWT.debug.world.time >= t, t0 + 0.5, { timeout: 5000, polling: 'raf' });
    const mid = await W(p, () => ({ ax: PWT.debug.world.wind.ax, from: PWT.debug.world.wind.from, target: PWT.debug.world.wind.target, easeT: PWT.debug.world.wind.easeT }));
    const lo = Math.min(mid.from, mid.target), hi = Math.max(mid.from, mid.target);
    check('the new wind eases in (between old and new ≈ 0.5 s after the change)', hi - lo < 0.05 || (mid.ax > lo + 0.01 && mid.ax < hi - 0.01), JSON.stringify(mid));
    await p.waitForFunction(t => PWT.debug.world.time >= t, t0 + 1.1, { timeout: 5000, polling: 'raf' });
    const end = await W(p, () => ({ ax: PWT.debug.world.wind.ax, target: PWT.debug.world.wind.target }));
    check('…and reaches it after ≈ 1 s', Math.abs(end.ax - end.target) < 1e-6, JSON.stringify(end));
    const gs = await W(p, () => window._spr.filter(s => /^gusty/.test(s[0])).map(s => s[0]));
    check('Gusty is drawn during the change' + (ch.a && ch.a.dir === 0 ? ' (calm: sleepy idle)' : ' (and puffs)'), gs.length > 0 && (ch.a && ch.a.dir === 0 ? true : gs.includes('gusty_puff')), [...new Set(gs)].join());
    // force a few more warnings including a calm one: renderer never throws
    for (let i = 0; i < 4; i++) {
      await W(p, () => { PWT.debug.world.wind.next = 1.55; }); await sleep(400);
      await W(p, () => PWT.debug.setSpeed(4)); await sleep(600); await W(p, () => PWT.debug.setSpeed(1));
    }
    check('flag / Gusty / HUD drawing never threw', (await W(p, () => PWT.Game.renderer._errs)) === 0);
    // the island banner says the wind word
    await W(p, () => { window._txt.clear(); PWT.debug.gotoLevel(1); PWT.debug.world.serveT = -1e6; }); await sleep(700);
    check('island banner says "' + C_ZI[1].wind + '" on Jungle Cove', await W(p, w => window._txt.has(w), C_ZI[1].wind));
    await p.screenshot({ path: OUT + '/functional_wind.png' });
    await close(o, 'wind warn');
  });

  await section('wind: the aim arc, coins and weather drift downwind', async () => {
    const o = await open('mute=1&seed=7&diff=normal&autostart=1'), p = o.p;
    await holdServe(p); await sleep(300);
    // the preview arc bends with the wind (default args = the pending serve, and a straight-up launch)
    const arc = await W(p, () => {
      const w = PWT.debug.world, out = {};
      w.paddle.vx = 0;
      for (const ax of [0.8, -0.8, 0]) {
        PWT.debug.setWind(ax);
        const d = PWT.debug.world.previewArc(), s = PWT.debug.world.previewArc(0, 1.0);
        const keep = w.bricks; w.bricks = []; let f; try { f = PWT.debug.world.previewArc(0, 1.6); } finally { w.bricks = keep; }   // no crates: the full 1.6 s flight
        out[ax] = { d: d[d.length - 1], dn: d.length, s0: s[0], s: s[s.length - 1], f0: f[0], f: f[f.length - 1], fn: f.length };
      }
      return out;
    });
    check('previewArc() endpoint for setWind(+0.8) is downwind (right) of setWind(−0.8)', arc[0.8].d.x > arc[-0.8].d.x + 0.05, JSON.stringify([arc[0.8].d, arc[-0.8].d]));
    check('previewArc() endpoints differ for ±0.8', Math.hypot(arc[0.8].d.x - arc[-0.8].d.x, arc[0.8].d.y - arc[-0.8].d.y) > 0.05);
    check('a straight-up preview leans right in +0.8, left in −0.8, straight in calm (up to the first crate)', arc[0.8].s.x > arc[0.8].s0.x + 0.01 && arc[-0.8].s.x < arc[-0.8].s0.x - 0.01 && Math.abs(arc[0].s.x - arc[0].s0.x) < 1e-6, JSON.stringify(arc));
    const lean = 0.5 * 0.8 * 1.6 * 1.6;
    check('with no crates, a straight-up 1.6 s preview leans ax·t²/2 = ' + lean.toFixed(2) + ' u downwind', arc[0.8].fn >= 30 && Math.abs((arc[0.8].f.x - arc[0.8].f0.x) - lean) < 0.03 && Math.abs((arc[-0.8].f.x - arc[-0.8].f0.x) + lean) < 0.03, JSON.stringify([arc[0.8].f0, arc[0.8].f, arc[-0.8].f, arc[0.8].fn]));
    // coins drift downwind (world velocity, sway excluded)
    const coin = {};
    for (const ax of [0.8, -0.8]) {
      await W(p, ax => {
        const w = PWT.debug.world; w.magnet.t = 0; w.gems = []; w.paddle.target = w.paddle.x = w.paddle.px = 1.5; w.paddle.vx = 0;
        PWT.debug.setWind(ax); PWT.debug.drop('gem');
        const g = w.gems[w.gems.length - 1]; g.x = g.px = 9; g.y = g.py = 7.5; g.vx = 0; g.vy = 0; window._cid = g.id;
      }, ax);
      const tA = await W(p, () => PWT.debug.world.time);
      await p.waitForFunction(t => PWT.debug.world.time >= t, tA + 1.5, { timeout: 5000, polling: 'raf' });
      coin[ax] = await W(p, () => { const w = PWT.debug.world, g = w.gems.find(g => g.id === window._cid); return g ? { x: g.x, vx: g.vx, y: g.y } : null; });
    }
    const K = await W(p, () => PWT.World.CONFIG.ITEM_WIND_K * 0.8 / (PWT.World.CONFIG.GEM_G / PWT.World.CONFIG.GEM_FALL));
    check('coins drift downwind: +0.8 → vx > 0, −0.8 → vx < 0, ≈ K·ax/k (' + K.toFixed(2) + ' u/s)', coin[0.8] && coin[-0.8] && coin[0.8].vx > 0.6 * K && coin[-0.8].vx < -0.6 * K && coin[0.8].vx < 1.2 * K, JSON.stringify(coin));
    check('coins: the +0.8 coin ends right of the −0.8 coin', coin[0.8] && coin[-0.8] && coin[0.8].x > coin[-0.8].x + 0.4, JSON.stringify(coin));
    // weather particles drift downwind
    const wx = {};
    for (const ax of [0.8, -0.8]) {
      await W(p, ax => PWT.debug.setWind(ax), ax); await sleep(2500);
      wx[ax] = await W(p, () => { const W = PWT.debug.weather, ps = W.particles.filter(q => q.depth > 0); return { drift: W.drift, windAx: W.windAx, n: ps.length, wv: ps.reduce((a, q) => a + q.wv, 0) / Math.max(1, ps.length), k: W.k }; });
    }
    check('weather gets the world wind (weather.windAx = wind.ax)', Math.abs(wx[0.8].windAx - 0.8) < 1e-6 && Math.abs(wx[-0.8].windAx + 0.8) < 1e-6, JSON.stringify(wx));
    check('weather particles drift downwind after setWind (drift and mean particle wind speed follow the sign)', wx[0.8].n > 5 && wx[0.8].drift > 100 * wx[0.8].k && wx[0.8].wv > 20 * wx[0.8].k && wx[-0.8].drift < -100 * wx[-0.8].k && wx[-0.8].wv < -20 * wx[-0.8].k, JSON.stringify(wx));
    check('weather drift ≈ 40 px/s per 0.1 u/s² (×k)', Math.abs(wx[0.8].drift / wx[0.8].k - 320) < 40, (wx[0.8].drift / wx[0.8].k).toFixed(1));
    await close(o, 'wind drift');
  });

  await section('previewArc and the real serve / release', async () => {
    const o = await open('mute=1&seed=11&diff=normal&autostart=1'), p = o.p;
    await holdServe(p);
    // trace every world step after a launch
    await W(p, () => {
      const w = PWT.debug.world;
      const st = w._step; w._step = function (h) { const r = st.call(this, h); if (window._t0 != null && this.ball && window._trace.length < 400) window._trace.push([this.time - window._t0, this.ball.x, this.ball.y, this.phase]); return r; };
      const sv = w.serve; w.serve = function () { const t = this.time, r = sv.apply(this, arguments); if (r) window._t0 = t; return r; };
    });
    const still = () => W(p, () => { const w = PWT.debug.world; w.paddle.target = null; w.keyDir = 0; w.paddle.vx = 0; PWT.Game.keys = {}; });
    const prep = () => W(p, () => { const w = PWT.debug.world; w.paddle.vx = 0; window._trace = []; window._t0 = null; w.noBrickT = 0; const pts = w.previewArc(); window._pts = pts; return { pts, bx: w.ball.x, by: w.ball.y, n: pts.length }; });
    const compare = () => W(p, () => {
      const pts = window._pts, n = pts.length, tr = window._trace, tEnd = Math.min(0.5, 0.05 * (n - 2));
      let maxD = 0, cnt = 0;
      for (const [t, x, y] of tr) {
        if (t <= 0 || t > tEnd) continue;
        const k = Math.min(n - 2, Math.floor(t / 0.05)), f = t / 0.05 - k, q = pts[k], r = pts[k + 1];
        const d = Math.hypot(x - (q.x + (r.x - q.x) * f), y - (q.y + (r.y - q.y) * f)); maxD = Math.max(maxD, d); cnt++;
      }
      return { maxD, cnt, tEnd, n };
    });
    for (const lv of [0, 1, 2, 3]) {
      if (lv) { await W(p, lv => { PWT.debug.gotoLevel(lv); PWT.debug.world.serveT = -1e6; }, lv); await waitGameTime(p, 1.3); }
      await W(p, () => PWT.debug.setWind(0)); await still(); await sleep(150);
      const pr = await prep();
      check('biome ' + lv + ': previewArc returns ≥ 5 points starting at the waiting ball', pr.n >= 5 && Math.abs(pr.pts[0].x - pr.bx) < 1e-6 && Math.abs(pr.pts[0].y - pr.by) < 1e-6, JSON.stringify({ n: pr.n, p0: pr.pts[0], bx: pr.bx, by: pr.by }));
      if (lv === 0) await p.keyboard.press('Space'); else await W(p, () => PWT.debug.serve());
      await sleep(700);
      const c = await compare();
      check('biome ' + lv + ': the real serve' + (lv === 0 ? ' (Space key)' : '') + ' follows the preview within 0.1 u for 0.5 s', c.cnt >= 20 && c.maxD < 0.1, JSON.stringify(c));
    }
    // a windy serve: the preview includes the wind and the real flight follows it
    for (const ax of [0.8, -0.8]) {
      await W(p, () => { PWT.debug.gotoLevel(2); PWT.debug.world.serveT = -1e6; }); await waitGameTime(p, 1.3);
      await W(p, ax => PWT.debug.setWind(ax), ax); await still(); await sleep(150);
      await prep();
      await W(p, () => PWT.debug.serve()); await sleep(700);
      const c = await compare();
      check('Windy Cliffs, setWind(' + ax + '): the real serve follows the wind-bent preview within 0.1 u for 0.5 s', c.cnt >= 20 && c.maxD < 0.1, JSON.stringify(c));
    }
    // compass-held ball: the preview is the release arc
    await W(p, () => { PWT.debug.gotoLevel(0); PWT.debug.world.serveT = -1e6; }); await waitGameTime(p, 1.3);
    await W(p, () => PWT.debug.serve()); await sleep(100);
    await W(p, () => { PWT.debug.giveMagnet(); const w = PWT.debug.world, b = w.ball; w.paddle.target = w.paddle.x = w.paddle.px = 8; w.paddle.vx = 0; b.x = b.px = 8.6; b.y = b.py = 2.4; b.vx = 0; b.vy = -5; });
    await p.waitForFunction(() => PWT.debug.world.ball && PWT.debug.world.ball.stuck, null, { timeout: 3000 }).catch(() => {});
    await W(p, () => { PWT.debug.world.ball.stuckT = 6; }); await still(); await sleep(150);
    await W(p, () => PWT.debug.setWind(0.5));
    const ph = await prep();
    check('held ball: previewArc starts at the held ball', ph.n >= 5 && Math.abs(ph.pts[0].x - ph.bx) < 1e-6, JSON.stringify({ p0: ph.pts[0], bx: ph.bx }));
    await p.keyboard.press('Space'); await sleep(700);
    // a release goes through world.serve() → _release, so the serve() wrapper above sets _t0
    const c2 = await compare();
    check('held ball in a 0.5 wind: the release follows the preview within 0.1 u for 0.5 s', c2.cnt >= 20 && c2.maxD < 0.1, JSON.stringify(c2));
    await close(o, 'previewArc');
  });

  await section('aim arc only during serve / held ball', async () => {
    const o = await open('mute=1&seed=7&autostart=1&diff=easy'), p = o.p;
    await W(p, () => {
      const R = PWT.Game.renderer, da = R.drawAim; window._aim = [];
      R.drawAim = function (g, w) {
        let n = 0; const pa = w.previewArc; w.previewArc = function () { n++; return pa.apply(this, arguments); };
        try { return da.apply(this, arguments); } finally {
          w.previewArc = pa;
          if (window._aim.length < 20000) window._aim.push({ ph: w.phase, stuck: !!(w.ball && w.ball.stuck), banner: !!R.banner, drew: n > 0, mode: PWT.debug.mode });
        }
      };
      PWT.debug.startGame();
    });
    await holdServe(p); await sleep(2400);   // past the 1.9 s banner (the arc waits for it)
    await W(p, () => PWT.debug.serve()); await sleep(800);
    await W(p, () => { PWT.debug.giveMagnet(); const w = PWT.debug.world, b = w.ball; b.x = b.px = w.paddle.x + 0.5; b.y = b.py = 2.4; b.vx = 0; b.vy = -5; });
    await p.waitForFunction(() => PWT.debug.world.ball && PWT.debug.world.ball.stuck, null, { timeout: 3000 }).catch(() => {});
    await sleep(500); await W(p, () => PWT.debug.serve()); await sleep(500);
    await W(p, () => { PWT.debug.world.magnet.t = 0; PWT.debug.clearBricks(1); PWT.debug.setBot(true, 1); PWT.debug.setSpeed(4); });
    await p.waitForFunction(() => window._aim.some(a => a.ph === 'clear'), null, { timeout: 30000 }).catch(() => {});
    await sleep(600); await W(p, () => { PWT.debug.setBot(false); PWT.debug.setSpeed(1); });
    const A = await W(p, () => window._aim.filter(a => a.mode === 'playing'));
    const serveDrew = A.filter(a => a.ph === 'serve' && !a.banner && a.drew).length;
    const heldDrew = A.filter(a => a.ph === 'play' && a.stuck && a.drew).length;
    const flyDrew = A.filter(a => a.ph === 'play' && !a.stuck && a.drew).length;
    const clearDrew = A.filter(a => (a.ph === 'clear' || a.ph === 'over') && a.drew).length;
    const bannerDrew = A.filter(a => a.banner && a.drew).length;
    check('aim arc drawn during serve (after the banner)', serveDrew > 5, serveDrew);
    check('aim arc drawn while the compass holds the ball', heldDrew > 5, heldDrew);
    check('aim arc never drawn while the ball flies', flyDrew === 0 && A.some(a => a.ph === 'play' && !a.stuck), flyDrew);
    check('aim arc never drawn in the island-clear sail transition', clearDrew === 0 && A.some(a => a.ph === 'clear'), clearDrew + ' / clear frames ' + A.filter(a => a.ph === 'clear').length);
    check('aim arc hidden while the biome banner is read (first 1.2 s)', bannerDrew === 0, bannerDrew);
    await close(o, 'aim arc');
  });

  // ------------------------------------------------------------------ best score
  await section('best score per difficulty, bots never save', async () => {
    let o = await open('mute=1&seed=7'), p = o.p;
    await p.click('#btnPlay');
    await W(p, () => { PWT.debug.world.score = 123; });
    await forceGameOver(p);
    const b1 = await W(p, () => ({ ls: localStorage.getItem('pwt:best_easy'), shown: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
    check('a human run saves best_easy (shown with NEW!)', b1.ls === '123' && b1.shown === '123' && b1.nb, JSON.stringify(b1));
    await sleep(800); await p.click('#btnOverMenu');
    check('title shows the Easy best', (await p.textContent('#bestTitle')) === '123');
    await p.click('#btnSettings'); await p.click('#setDifficulty [data-v=normal]'); await p.click('#scrSettings .btn-back');
    check('title shows the Normal best (0) after switching difficulty', (await p.textContent('#bestTitle')) === '0');
    await p.click('#btnPlay');
    check('the run uses the chosen difficulty (normal: the sail narrower than on Easy)', (await W(p, () => PWT.debug.world.difficulty)) === 'normal' && (await W(p, () => PWT.debug.world.paddle.w < PWT.World.CONFIG.DIFF.easy.paddleW || PWT.debug.world.paddle.w < 3.6)));
    await W(p, () => { PWT.debug.world.score = 50; });
    await forceGameOver(p);
    check('best_normal saved separately; best_easy untouched', await W(p, () => localStorage.getItem('pwt:best_normal') === '50' && localStorage.getItem('pwt:best_easy') === '123'));
    // a lower score does not overwrite
    await sleep(800); await p.click('#btnAgain');
    await W(p, () => { PWT.debug.world.score = 20; });
    await forceGameOver(p);
    check('a lower score does not overwrite the best (no NEW!)', await W(p, () => localStorage.getItem('pwt:best_normal') === '50' && document.getElementById('newBest').classList.contains('hidden')));
    // a bot run never overwrites
    await sleep(800); await p.click('#btnAgain');
    await W(p, () => { PWT.debug.setBot(true, 1); PWT.debug.world.score = 99999; });
    await forceGameOver(p);
    check('a bot run never overwrites the best', await W(p, () => localStorage.getItem('pwt:best_normal') === '50' && document.getElementById('overBest').textContent === '50'));
    await W(p, () => PWT.debug.setBot(false));
    // changing difficulty mid-run (Pause → Settings) keeps the run's difficulty for the best score
    await sleep(800); await p.click('#btnAgain');
    await p.keyboard.press('Escape'); await p.click('#btnPauseSettings'); await p.click('#setDifficulty [data-v=hard]');
    await p.click('#scrSettings .btn-back'); await p.click('#btnResume');
    check('difficulty change mid-run does not change the current run', (await W(p, () => PWT.debug.world.difficulty)) === 'normal');
    await W(p, () => { PWT.debug.world.score = 77; });
    await forceGameOver(p);
    check('…and its best is saved under the run difficulty (normal), not the new one', await W(p, () => localStorage.getItem('pwt:best_normal') === '77' && !localStorage.getItem('pwt:best_hard')));
    await sleep(800); await p.click('#btnOverMenu');
    await p.click('#btnSettings'); await p.click('#setDifficulty [data-v=normal]'); await p.click('#scrSettings .btn-back');
    // ?diff= URL flag is never saved as the setting
    await p.goto(GAME + '?mute=1&diff=hard'); await booted(p);
    await p.click('#btnSettings'); await p.click('#setSfx + .tog'); await p.click('#setSfx + .tog');
    check('?diff=hard is not saved into settings', await W(p, () => JSON.parse(localStorage.getItem('pwt:settings')).difficulty === 'normal'));
    // reset best: two taps
    await p.goto(GAME + '?mute=1'); await booted(p);
    await p.click('#btnSettings');
    await p.click('#btnResetBest');
    const armed = await W(p, () => ({ t: document.getElementById('btnResetBest').textContent, e: localStorage.getItem('pwt:best_easy') }));
    check('Reset best: first tap only arms ("Sure?"), nothing deleted', armed.t === 'Sure?' && armed.e === '123', JSON.stringify(armed));
    await sleep(3200);
    check('Reset best disarms itself after 3 s', (await p.textContent('#btnResetBest')) === 'Reset');
    await p.click('#btnResetBest'); await p.click('#btnResetBest');
    check('Reset best: second tap clears every difficulty', await W(p, () => !localStorage.getItem('pwt:best_easy') && !localStorage.getItem('pwt:best_normal')));
    await p.click('#scrSettings .btn-back');
    check('title best shows 0 after reset', (await p.textContent('#bestTitle')) === '0');
    await close(o, 'best score');
  });

  // ------------------------------------------------------------------ pause / blur / visibility
  await section('pause, resume, auto-pause', async () => {
    const o = await open('mute=1&seed=7&autostart=1'), p = o.p;
    await holdServe(p); await p.keyboard.press('Space');
    await p.keyboard.press('Escape');
    const t0 = await W(p, () => PWT.debug.world.time); await sleep(500);
    const t1 = await W(p, () => PWT.debug.world.time);
    check('the world is frozen while paused', t1 === t0);
    const bp = await W(p, () => [PWT.debug.world.ball.x, PWT.debug.world.ball.y]);
    await p.keyboard.press('Escape'); await sleep(300);
    const t2 = await W(p, () => PWT.debug.world.time);
    check('resume continues the same run (time advances, ball kept)', t2 > t1 && t2 - t1 < 0.6 && (await phase(p)) === 'play', (t2 - t1).toFixed(2));
    check('resume has no time jump (paused time not simulated)', t2 - t1 < 0.6);
    await W(p, () => window.dispatchEvent(new Event('blur'))); await sleep(50);
    check('window blur auto-pauses', (await mode(p)) === 'paused' && (await visibleScreen(p)) === 'scrPause');
    await p.keyboard.press('Escape');
    await W(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(50);
    check('page hidden auto-pauses', (await mode(p)) === 'paused');
    await W(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(100);
    check('coming back stays paused (waits for the child)', (await mode(p)) === 'paused');
    await p.keyboard.press('Escape');
    // blur during the game-over fall must not pause
    await W(p, () => { PWT.debug.world.hearts = 1; });
    await dropBall(p);
    await p.waitForFunction(() => PWT.debug.world.phase === 'over', null, { timeout: 5000 });
    await W(p, () => window.dispatchEvent(new Event('blur')));
    check('blur after the last heart is lost (game over pending) does not block game over', await p.waitForFunction(() => PWT.debug.mode === 'over', null, { timeout: 6000 }).then(() => true, () => false));
    await W(p, () => window.dispatchEvent(new Event('blur')));
    check('blur on game over keeps the game over screen', (await mode(p)) === 'over');
    await close(o, 'pause');
  });

  // ------------------------------------------------------------------ settings persistence
  await section('settings persistence', async () => {
    const o = await open('seed=7'), p = o.p;   // no mute flag here
    const def = await W(p, () => ({ ...PWT.Game.settings }));
    check('defaults: sound on, music on, Easy', def.sfx && def.music && !def.muted && def.difficulty === 'easy', JSON.stringify(def));
    await p.click('#btnSettings');
    await p.click('#setSfx + .tog'); await p.click('#setMusic + .tog'); await p.click('#setDifficulty [data-v=hard]');
    check('settings UI changes apply', await W(p, () => !PWT.Game.settings.sfx && !PWT.Game.settings.music && PWT.Game.settings.difficulty === 'hard' && PWT.Audio.sfxOn === false && PWT.Audio.musicOn === false));
    await p.reload(); await booted(p);
    await p.click('#btnSettings');
    const r = await W(p, () => ({ sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, diff: document.querySelector('#setDifficulty .on').dataset.v, audio: [PWT.Audio.sfxOn, PWT.Audio.musicOn] }));
    check('sound, music, difficulty persist across reload (UI + audio)', !r.sfx && !r.music && r.diff === 'hard' && r.audio.join() === 'false,false', JSON.stringify(r));
    await p.click('#scrSettings .btn-back'); await p.click('#btnPlay');
    check('a reload run uses the saved difficulty', (await W(p, () => PWT.debug.world.difficulty)) === 'hard');
    // M mutes and persists; ?mute=1 is never saved
    await p.keyboard.press('KeyM');
    check('M mutes and saves muted', await W(p, () => JSON.parse(localStorage.getItem('pwt:settings')).muted === true && PWT.Audio.muted));
    await p.keyboard.press('KeyM');
    check('M again unmutes and saves', await W(p, () => JSON.parse(localStorage.getItem('pwt:settings')).muted === false && !PWT.Audio.muted));
    await p.goto(GAME + '?mute=1&seed=7'); await booted(p);
    check('?mute=1 mutes audio', await W(p, () => PWT.Audio.muted === true));
    await p.click('#btnSettings'); await p.click('#setSfx + .tog'); await p.click('#setSfx + .tog'); await p.click('#scrSettings .btn-back');
    check('?mute=1 is never written into settings', await W(p, () => JSON.parse(localStorage.getItem('pwt:settings')).muted === false));
    await p.keyboard.press('KeyM');
    check('M under ?mute=1 unmutes for this session without saving muted', await W(p, () => !PWT.Audio.muted && JSON.parse(localStorage.getItem('pwt:settings')).muted === false));
    await p.goto(GAME + '?seed=7'); await booted(p);
    check('after a ?mute=1 visit a normal visit is not muted', await W(p, () => PWT.Audio.muted === false));
    // a corrupt settings value falls back to defaults
    await W(p, () => localStorage.setItem('pwt:settings', '{not json'));
    await p.reload(); await booted(p);
    check('corrupt saved settings fall back to defaults without errors', await W(p, () => PWT.Game.settings.difficulty === 'easy' && PWT.Game.settings.sfx === true));
    await W(p, () => localStorage.setItem('pwt:settings', JSON.stringify({ difficulty: 'nightmare', sfx: false })));
    await p.reload(); await booted(p);
    check('an unknown saved difficulty falls back to Easy', await W(p, () => PWT.Game.settings.difficulty === 'easy'));
    await close(o, 'settings');
  });

  // ------------------------------------------------------------------ custom pictures
  await section('Change Pictures', async () => {
    const o = await open('mute=1&seed=7'), p = o.p;
    const png = await makeImage(p, 300, 300, 'image/png', 'cutout');
    const jpg = await makeImage(p, 640, 480, 'image/jpeg', 'photo');
    const huge = await makeImage(p, 4000, 3000, 'image/jpeg', 'green');
    const huge2 = await makeImage(p, 4000, 3000, 'image/jpeg', 'photo');
    await p.click('#btnCustomize');
    let msg = await pickFile(p, SLOT.hero, { name: 'cutout.png', mimeType: 'image/png', buffer: png });
    const hero = await W(p, () => ({ has: PWT.Assets.hasCustom('hero'), shape: localStorage.getItem('pwt:shape_hero'), tag: document.querySelectorAll('#slotGrid .slot')[0].querySelector('.tag').textContent, thumb: (document.querySelectorAll('#slotGrid .slot')[0].querySelector('.prev img') || {}).src || '' }));
    check('a transparent PNG → hero picture saved, kept whole', /saved/i.test(msg) && hero.has && hero.shape === 'fit', msg + ' ' + JSON.stringify({ ...hero, thumb: hero.thumb.slice(0, 20) }));
    check('the hero card shows "Your picture" and a thumbnail', /Your picture/.test(hero.tag) && hero.thumb.startsWith('data:image'));
    msg = await pickFile(p, SLOT.ball, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpg });
    const ball = await W(p, () => ({ has: PWT.Assets.hasCustom('ball'), shape: localStorage.getItem('pwt:shape_ball'), w: PWT.Assets.custom.ball && PWT.Assets.custom.ball.width, h: PWT.Assets.custom.ball && PWT.Assets.custom.ball.height }));
    check('an opaque JPEG photo → round sticker', ball.has && ball.shape === 'circle' && ball.w === ball.h, JSON.stringify(ball));
    msg = await pickFile(p, SLOT.bg_beach, { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
    const bg = await W(p, () => { const i = PWT.Assets.customSrc.bg_beach; return { has: PWT.Assets.hasCustom('bg_beach'), w: i && i.naturalWidth, h: i && i.naturalHeight, len: (localStorage.getItem('pwt:img_bg_beach') || '').length }; });
    check('a huge 4000×3000 background is downscaled to 1600 px and saved', bg.has && bg.w === 1600 && bg.h === 1200 && bg.len < 1.5e6, JSON.stringify(bg));
    msg = await pickFile(p, SLOT.gem, { name: 'huge2.jpg', mimeType: 'image/jpeg', buffer: huge2 });
    const star = await W(p, () => { const i = PWT.Assets.customSrc.gem; return { has: PWT.Assets.hasCustom('gem'), w: i && i.naturalWidth, h: i && i.naturalHeight }; });
    check('a huge 4000×3000 character picture is downscaled to ≤ 512 px', star.has && Math.max(star.w, star.h) === 512, JSON.stringify(star));
    msg = await pickFile(p, SLOT.bg_jungle, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
    check('a non-image file → friendly error, nothing saved', /picture file/i.test(msg) && !(await W(p, () => PWT.Assets.hasCustom('bg_jungle'))), msg);
    msg = await pickFile(p, SLOT.bg_cliffs, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('this is not really a png') });
    check('a broken image file → friendly error, nothing saved', /could not be opened/i.test(msg) && !(await W(p, () => PWT.Assets.hasCustom('bg_cliffs'))), msg);
    // the other three biome backgrounds (after the error checks, which must not have saved anything there)
    const BGCOL = { bg_jungle: '#c80000', bg_cliffs: '#0000c8', bg_frost: '#c800c8' };
    for (const id of Object.keys(BGCOL)) {
      msg = await pickFile(p, SLOT[id], { name: id + '.png', mimeType: 'image/png', buffer: await makeImage(p, 1200, 700, 'image/png', BGCOL[id]) });
      check('background ' + id + ' saved', /saved/i.test(msg) && await W(p, id => PWT.Assets.hasCustom(id) && !!localStorage.getItem('pwt:img_' + id), id), msg);
    }
    // shape toggle
    await p.locator('#slotGrid .slot').nth(SLOT.hero).locator('[data-shape=circle]').click();
    check('the Round/Whole toggle changes and saves the shape', await W(p, () => localStorage.getItem('pwt:shape_hero') === 'circle' && PWT.Assets.custom.hero.width === 512));
    await p.locator('#slotGrid .slot').nth(SLOT.hero).locator('[data-shape=fit]').click();
    await p.screenshot({ path: OUT + '/functional_custom.png' });
    // reset one
    await p.locator('#slotGrid .slot').nth(SLOT.ball).locator('[data-act=reset]').click();
    check('Reset one: ball back to the original, storage keys removed', await W(p, () => !PWT.Assets.hasCustom('ball') && !localStorage.getItem('pwt:img_ball') && !localStorage.getItem('pwt:shape_ball')));
    check('Reset one leaves the others', await W(p, () => PWT.Assets.hasCustom('hero') && PWT.Assets.hasCustom('bg_beach') && PWT.Assets.hasCustom('gem')));
    await p.locator('#slotGrid .slot').nth(SLOT.ball).locator('[data-act=pick]').evaluate(() => {});
    msg = await pickFile(p, SLOT.ball, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpg });
    await p.click('#scrCustom .btn-back');
    // persist across reload + show in game
    await p.reload(); await booted(p);
    check('all 7 pictures persist after reload (Pip, ball, coin, 4 island backgrounds)', await W(p, () => PWT.Assets.SLOTS.length === 7 && PWT.Assets.SLOTS.every(s => PWT.Assets.hasCustom(s.id))));
    await W(p, () => { window._drawn = new Set(); const R = PWT.Game.renderer, ds = R.drawSpr; R.drawSpr = function (g, key) { window._drawn.add(key); return ds.apply(this, arguments); }; });
    await p.click('#btnPlay'); await holdServe(p);
    await sleep(500);
    const drawn = await W(p, () => [...window._drawn]);
    check('the custom Pip is drawn in game (no Pip art; pup_* = internal Pip keys)', drawn.includes('custom:hero') && !drawn.some(k => /^pup_/.test(k)), drawn.filter(k => /hero|pup/.test(k)).join());
    check('the custom ball is drawn in game', drawn.includes('custom:ball'), drawn.filter(k => /ball/.test(k)).join());
    check('the custom coin is drawn (HUD coin counter)', drawn.includes('custom:gem'));
    await W(p, () => { PWT.debug.drop('gem'); window._drawn.clear(); }); await sleep(200);
    check('the custom coin is drawn for falling coins', await W(p, () => window._drawn.has('custom:gem') && ![...window._drawn].some(k => /^(gem|firefly)_\d/.test(k))));
    // background pixel: our green photo with a pale veil
    const px = await W(p, () => {
      const c = document.getElementById('game'), g = c.getContext('2d');
      const pts = [[0.03, 0.5], [0.97, 0.5], [0.5, 0.92], [0.03, 0.15]];
      return pts.map(([fx, fy]) => Array.from(g.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data));
    });
    const greenish = px.filter(([r, g, b]) => g > r + 15 && g > b + 15).length;   // under the darker photo veil (visual QA P2-7)
    check('the custom Palm Beach background is drawn in game', greenish >= 2, JSON.stringify(px));
    await p.screenshot({ path: OUT + '/functional_custom_ingame.png' });
    // each biome shows its own custom background (after the sail transition)
    const want = { 1: ([r, g, b]) => r > g + 15 && r > b + 15, 2: ([r, g, b]) => b > r + 15 && b > g + 15, 3: ([r, g, b]) => r > g + 15 && b > g + 15 };
    for (const z of [1, 2, 3]) {
      await W(p, z => { PWT.debug.gotoLevel(z); }, z);
      await p.waitForFunction(z => PWT.Game.renderer.vis.cur === z && PWT.Game.renderer.vis.t >= 1, z, { timeout: 8000 }).catch(() => {});
      await holdServe(p); await sleep(250);
      const px2 = await W(p, () => { const c = document.getElementById('game'), g = c.getContext('2d'); return [[0.03, 0.5], [0.97, 0.5], [0.5, 0.92], [0.03, 0.15]].map(([fx, fy]) => Array.from(g.getImageData(Math.round(c.width * fx), Math.round(c.height * fy), 1, 1).data)); });
      check('biome ' + z + ' draws its own custom background', px2.filter(want[z]).length >= 2, JSON.stringify(px2));
    }
    // custom pictures on the title demo too
    await p.keyboard.press('Escape'); await p.click('#btnPauseMenu');
    // reset all
    await p.click('#btnCustomize'); await p.click('#btnResetAll');
    check('Reset all clears every picture', await W(p, () => PWT.Assets.SLOTS.every(s => !PWT.Assets.hasCustom(s.id)) && !Object.keys(localStorage).some(k => /^pwt:(img|shape)_/.test(k))));
    await p.click('#scrCustom .btn-back');
    await p.reload(); await booted(p);
    check('after Reset all + reload the originals are back', await W(p, () => PWT.Assets.SLOTS.every(s => !PWT.Assets.hasCustom(s.id))));
    // storage full → friendly error, nothing half-saved
    await p.click('#btnCustomize');
    await W(p, () => { const si = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/img_/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return si.call(this, k, v); }; });
    msg = await pickFile(p, SLOT.hero, { name: 'cutout.png', mimeType: 'image/png', buffer: png });
    check('storage full → friendly "not enough room" message, nothing kept', /room/i.test(msg) && !(await W(p, () => PWT.Assets.hasCustom('hero'))), msg);
    await close(o, 'custom').catch(() => {});
    o.errs.length = 0;
  });

  // ------------------------------------------------------------------ layout
  const SIZES = [
    { name: '1280x720', viewport: { width: 1280, height: 720 } },
    { name: '1920x1080', viewport: { width: 1920, height: 1080 } },
    { name: '1024x768 iPad', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    { name: '1366x1024 iPad Pro', viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    { name: '768x1024 iPad portrait', viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
    { name: '844x390 phone', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
    { name: '390x844 portrait', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
    { name: '2732x2048 dpr2', viewport: { width: 2732, height: 2048 }, deviceScaleFactor: 2 }
  ];
  for (const S of SIZES) {
    await section('layout ' + S.name, async () => {
      const opts = Object.assign({}, S); delete opts.name;
      const o = await open('mute=1&seed=7', opts), p = o.p;
      const touch = !!S.hasTouch;
      const audit = () => W(p, touch => {
        document.getAnimations().forEach(a => { try { if (a.effect && a.effect.getComputedTiming().iterations !== Infinity) a.finish(); } catch (_) {} });   // the menu 'pop' scale-in
        const vw = innerWidth, vh = innerHeight, id = PWT.UI.current, scr = document.getElementById(id);
        const box = scr.querySelector('.panel') || scr.querySelector('.title-wrap');
        const r = box.getBoundingClientRect();
        const bad = [];
        if (r.left < -1 || r.top < -1 || r.right > vw + 1 || r.bottom > vh + 1) bad.push('panel outside viewport ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
        if (box.scrollHeight > box.clientHeight + 2) bad.push('panel scrolls ' + box.scrollHeight + '>' + box.clientHeight);
        if (document.documentElement.scrollWidth > vw + 1) bad.push('page scrolls sideways');
        const small = [];
        scr.querySelectorAll('button').forEach(b => {
          if (!b.offsetParent || getComputedStyle(b).visibility === 'hidden') return;
          const q = b.getBoundingClientRect();
          if (q.right > vw + 1 || q.bottom > vh + 1 || q.left < -1 || q.top < -1) bad.push('button off-screen: ' + b.textContent.trim().slice(0, 18));
          if (touch && (q.height < 44 - 0.5 || q.width < 44 - 0.5)) small.push((b.id || b.dataset.v || b.dataset.act || b.dataset.shape || b.textContent.trim().slice(0, 14)) + ' ' + Math.round(q.width) + 'x' + Math.round(q.height));
        });
        return { bad, small };
      }, touch);
      const screens = ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom'];
      for (const id of screens) {
        await W(p, id => PWT.UI.open(id, 'scrTitle'), id); await sleep(150);
        const a = await audit();
        check(S.name + ' ' + id + ' fits (no overflow / off-screen)', a.bad.length === 0, a.bad.join('; '));
        if (touch) check(S.name + ' ' + id + ' buttons ≥ 44 px', a.small.length === 0, [...new Set(a.small)].slice(0, 8).join(', '));
        if (id !== 'scrTitle') await p.screenshot({ path: OUT + '/functional_' + S.name.replace(/\W+/g, '_') + '_' + id + '.png' });
      }
      await W(p, () => PWT.UI.show('scrTitle'));
      await W(p, () => PWT.debug.startGame()); await holdServe(p); await sleep(200);
      if (S.name.includes('iPad portrait')) {
        // DESIGN §2: portrait iPads play letterboxed, the "turn your phone" card is for phones only
        check(S.name + ' no rotate card on a portrait iPad', await isHidden(p, 'rotate'));
        const t0 = await W(p, () => PWT.debug.world.time); await sleep(300);
        check(S.name + ' portrait iPad: the game runs', (await W(p, () => PWT.debug.world.time)) > t0);
      } else if (S.name === '390x844 portrait') {
        check('portrait phone: "turn sideways" card shows in game', !(await isHidden(p, 'rotate')));
        const t0 = await W(p, () => PWT.debug.world.time); await sleep(300);
        check('portrait phone: game waits behind the card', (await W(p, () => PWT.debug.world.time)) === t0);
        await p.setViewportSize({ width: 844, height: 390 }); await sleep(500);
        const tl = await W(p, () => PWT.debug.world.time); await sleep(300);
        check('portrait phone turned sideways: the card hides and the game runs', (await isHidden(p, 'rotate')) && (await W(p, () => PWT.debug.world.time)) > tl);
        await p.setViewportSize({ width: 390, height: 844 }); await sleep(500);
        check('turned upright again: the card is back', !(await isHidden(p, 'rotate')));
        const rb = await p.locator('#btnRotateOk').boundingBox();
        check('portrait phone: "Play upright anyway" ≥ 44 px', rb && rb.height >= 44 - 0.5, rb && Math.round(rb.width) + 'x' + Math.round(rb.height));
        await p.screenshot({ path: OUT + '/functional_portrait_rotate.png' });
        await p.locator('#btnRotateOk').tap(); await sleep(300);
        check('portrait phone: "Play upright anyway" dismisses the card and the game runs', (await isHidden(p, 'rotate')) && (await W(p, () => PWT.debug.world.time)) > t0 && (await phase(p)) === 'serve');
      } else {
        check(S.name + ' no rotate card in landscape', await isHidden(p, 'rotate'));
      }
      // the canvas HUD (score pill + island pill with the wind gauge) never runs under the DOM pause / mute buttons,
      // worst case: 5 hearts, a 6-digit score, the compass timer, every island name (+ round 2)
      const hudFail = [], hudInfo = [];
      for (const lv of [0, 1, 2, 3, 5]) {
        const m = await W(p, lv => {
          const R = PWT.Game.renderer, w = PWT.debug.world;
          PWT.debug.gotoLevel(lv); w.serveT = -1e6; w.hearts = w.maxHearts; w.score = 123456; w.gemCount = 9; w.debugMagnet(); w.magnet.t = 9;
          const boxes = [], pill = R.pill, g = R.ctx, ft = g.fillText;
          R.pill = function (gg, x, y, ww, hh, col) { boxes.push([x, y, x + ww, y + hh]); return pill.apply(this, arguments); };
          g.fillText = function (t, x, y) { const mw = g.measureText(t).width; boxes.push([x, y - 8, x + mw, y + 8]); return ft.apply(this, arguments); };
          try { R.drawHud(R.ctx, w); } finally { R.pill = pill; g.fillText = ft; }
          const cr = R.canvas.getBoundingClientRect(), k = cr.width / R.VW;
          const css = boxes.map(([l, t, r, b]) => [cr.left + l * k, cr.top + t * k, cr.left + r * k, cr.top + b * k]);
          const L = Math.min(...css.map(c => c[0])), T = Math.min(...css.map(c => c[1])), Rr = Math.max(...css.map(c => c[2])), B = Math.max(...css.map(c => c[3]));
          const btns = ['btnPause', 'btnMuteHud'].map(id => { const q = document.getElementById(id).getBoundingClientRect(); return [id, q.left, q.top, q.right, q.bottom]; });
          const hits = [];
          for (const [id, l, t, r, b] of btns) for (const c of css) if (c[0] < r && c[2] > l && c[1] < b && c[3] > t) { hits.push(id + ' x ' + c.map(Math.round)); break; }
          let top = 1e9; for (const br of w.bricks) if (br.alive) top = Math.min(top, cr.top + R.sy(br.y + br.h / 2) * k);
          return { lv, hud: [L, T, Rr, B].map(Math.round), btnL: Math.round(Math.min(...btns.map(b => b[1]))), hits, off: L < -1 || T < -1 || Rr > innerWidth + 1, overBricks: Math.round(B - top) };
        }, lv);
        hudInfo.push(m.lv + ':' + m.hud.join(',') + ' btnL ' + m.btnL + ' Δbricks ' + m.overBricks);
        if (m.hits.length || m.off) hudFail.push('level ' + m.lv + ': ' + (m.hits.join('; ') || 'off-screen ' + m.hud));
      }
      check(S.name + ' HUD pills + wind gauge clear of the pause/mute buttons (all biomes, worst case)', hudFail.length === 0, hudFail.join(' | ') + ' || ' + hudInfo.join(' | '));
      console.log('   hud ' + S.name + ': ' + hudInfo.join(' | '));
      await W(p, () => { PWT.debug.gotoLevel(0); PWT.debug.world.serveT = -1e6; PWT.debug.world.magnet.t = 0; });
      const cv = await W(p, () => { const r = document.getElementById('game').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, vw: innerWidth, vh: innerHeight, cw: document.getElementById('game').width, ch: document.getElementById('game').height }; });
      check(S.name + ' canvas fills the screen', cv.l <= 1 && cv.t <= 1 && cv.r >= cv.vw - 1 && cv.b >= cv.vh - 1 && cv.r <= cv.vw + 1 && cv.b <= cv.vh + 1, JSON.stringify(cv));
      const hud = await W(p, touch => ['btnPause', 'btnMuteHud'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.width, r.height, r.right <= innerWidth && r.top >= 0]; }));
      check(S.name + ' HUD buttons on screen' + (touch ? ' and ≥ 44 px' : ''), hud.every(([w, h, on]) => on && (!touch || (w >= 43.5 && h >= 43.5))), JSON.stringify(hud));
      // pointer mapping: the field edges map to x≈0 and x≈16
      const map = await W(p, () => { const R = PWT.Game.renderer, r = R.canvas.getBoundingClientRect(); const toX = cx => R.toWorldX(R.toLogical(cx, r.top + r.height / 2)[0]); return [toX(r.left + R.sx(0) * r.width / R.VW), toX(r.left + R.sx(16) * r.width / R.VW)]; });
      check(S.name + ' pointer → world mapping hits the walls', Math.abs(map[0]) < 0.05 && Math.abs(map[1] - 16) < 0.05, JSON.stringify(map));
      await W(p, () => PWT.Game.pause()); await sleep(100);
      if (!(await isHidden(p, 'rotate'))) await W(p, () => { PWT.Game._rotOk = true; PWT.Game.syncRotate(); });
      let a = await audit();
      check(S.name + ' scrPause fits', a.bad.length === 0, a.bad.join('; '));
      if (touch) check(S.name + ' scrPause buttons ≥ 44 px', a.small.length === 0, a.small.join(', '));
      await W(p, () => PWT.Game.resume());
      await W(p, () => { PWT.debug.world.score = 12345; PWT.debug.world.level = 5; });
      await forceGameOver(p); await sleep(300);
      a = await audit();
      check(S.name + ' scrOver fits', a.bad.length === 0, a.bad.join('; '));
      if (touch) check(S.name + ' scrOver buttons ≥ 44 px', a.small.length === 0, a.small.join(', '));
      await p.screenshot({ path: OUT + '/functional_' + S.name.replace(/\W+/g, '_') + '_over.png' });
      await close(o, 'layout ' + S.name);
    });
  }

  // ------------------------------------------------------------------ long bot soak
  await section('long bot run at speed 16', async () => {
    const o = await open('mute=1&seed=5&bot=1&skill=0.8&autostart=1&autorestart=1&speed=16'), p = o.p;
    const realMs = QUICK ? 8000 : 30000;
    let maxP = 0, maxFx = 0, bad = [], maxSpeed = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < realMs) {
      await sleep(250);
      const s = await W(p, () => PWT.debug.getState());
      maxP = Math.max(maxP, s.particles); maxFx = Math.max(maxFx, s.fx);
      if (s.ball) {
        maxSpeed = Math.max(maxSpeed, s.ball.speed);
        if (!isFinite(s.ball.x) || s.ball.x < -0.5 || s.ball.x > 16.5 || s.ball.y > 9 || s.ball.y < -1.5) bad.push('ball ' + s.ball.x.toFixed(2) + ',' + s.ball.y.toFixed(2));
      }
      if (!isFinite(s.score) || s.score < 0 || s.hearts < 0 || s.hearts > 5) bad.push('score/hearts ' + s.score + '/' + s.hearts);
    }
    const r = await W(p, () => { const st = PWT.debug.stats, w = PWT.debug.world; return { wst: w.stats, games: st.games, scores: st.scores, times: st.times, levels: st.levels, bricks: st.bricks, gems: st.gems, magnets: st.magnets, catches: st.catches, runT: PWT.Game.runT, level: w.level, wb: w.stats.bricks, ws: w.score, best: Object.keys(localStorage).filter(k => /best_/.test(k)) }; });
    const gameTime = r.times.reduce((a, b) => a + b, 0) + (r.runT || 0);
    console.log('   soak: ' + gameTime.toFixed(0) + ' s game time, games ' + r.games + ', scores ' + JSON.stringify(r.scores) + ', levels ' + JSON.stringify(r.levels) + ', current level ' + r.level + ' score ' + r.ws + ', max particles ' + maxP + ', max fx ' + maxFx + ', max ball speed ' + maxSpeed.toFixed(2));
    check('soak covered ≥ ' + (QUICK ? 60 : 180) + ' s of game time', gameTime >= (QUICK ? 60 : 180), gameTime.toFixed(0) + ' s');
    check('soak: weather particles ≤ 90', maxP <= 90, maxP);
    check('soak: juice fx bounded (≤ 260)', maxFx <= 260, maxFx);
    const VMAX = await W(p, () => PWT.World.CONFIG.V_MAX);
    check('soak: ball speed ≤ CONFIG.V_MAX (' + VMAX + ' u/s)', maxSpeed <= VMAX + 0.001, maxSpeed);
    check('soak: ball / score / hearts always sane', bad.length === 0, bad.slice(0, 3).join('; '));
    check('soak: the bot breaks blocks and progresses (bricks > 100 or a zone cleared)', (r.bricks + r.wb) > 100 || r.level > 0 || r.levels.some(l => l > 0), JSON.stringify(r));
    check('soak: bot runs never saved a best score', r.best.length === 0, r.best.join());
    check('soak: the bot catches coins and uses compasses', r.gems + r.wst.gems > 0 && r.magnets + r.wst.magnets > 0, JSON.stringify({ gems: r.gems + r.wst.gems, magnets: r.magnets + r.wst.magnets, catches: r.catches + r.wst.catches }));
    await p.screenshot({ path: OUT + '/functional_soak.png' });
    await close(o, 'soak');
  });

  // ------------------------------------------------------------------ player-facing text: no words from the farm game
  await section('player-facing text has no farm-game words', async () => {
    const OLD = /cogsy|firefl|lantern|gravity|farm|orchard|meadow|pumpkin|duck pond|dandelion|trot|glow-ball|glow ball|hay-net|bounce-mat|robot pup/i;
    const strip = src => src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"\\])\/\/.*$/gm, '$1');
    const hits = [];
    const html = fs.readFileSync(path.join(ROOT, 'game/index.html'), 'utf8').replace(/<!--[\s\S]*?-->/g, '').replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '');
    html.split('\n').forEach((l, i) => { if (OLD.test(l)) hits.push('index.html:' + (i + 1) + ' ' + l.trim().slice(0, 80)); });
    const man = fs.readFileSync(path.join(ROOT, 'game/manifest.webmanifest'), 'utf8');
    if (OLD.test(man)) hits.push('manifest.webmanifest: ' + man.match(OLD)[0]);
    for (const f of fs.readdirSync(path.join(ROOT, 'game/js')).filter(f => f.endsWith('.js'))) {
      const src = fs.readFileSync(path.join(ROOT, 'game/js', f), 'utf8').split('\n');
      src.forEach((line, i) => {
        const code = strip(line);
        for (const m of code.matchAll(/'([^'\\]|\\.)*'|"([^"\\]|\\.)*"|`([^`\\]|\\.)*`/g)) if (OLD.test(m[0])) hits.push(f + ':' + (i + 1) + ' ' + m[0].slice(0, 80));
      });
    }
    check('no farm-game words in index.html, manifest or JS string literals', hits.length === 0, hits.join(' | '));
    // and on screen: the game-over medal line for a run that cleared nothing
    const o = await open('mute=1&seed=7'), p = o.p;
    await p.click('#btnPlay'); await forceGameOver(p);
    const shown = await W(p, () => document.getElementById('scrOver').innerText + ' ' + document.getElementById('scrHow').innerText + ' ' + document.getElementById('scrTitle').innerText);
    check('game over / how to play / title text on screen has no farm-game words', !OLD.test(shown), (shown.match(new RegExp('.{0,30}(' + OLD.source + ').{0,20}', 'i')) || [''])[0]);
    await close(o, 'text');
  });

  // ------------------------------------------------------------------ Windows wrapper (static review)
  await section('app/main.go wrapper review', async () => {
    const go = fs.readFileSync(path.join(ROOT, 'app/main.go'), 'utf8');
    const js = ['storage.js', 'main.js'].map(f => fs.readFileSync(path.join(ROOT, 'game/js', f), 'utf8')).join('\n');
    const bound = [...go.matchAll(/w\.Bind\("(\w+)"/g)].map(m => m[1]).sort();
    const js2 = ['storage.js', 'main.js', 'ui.js'].map(f => fs.readFileSync(path.join(ROOT, 'game/js', f), 'utf8')).join('\n');
    const used = [...new Set([...js2.matchAll(/window\.(pw[A-Z]\w+)/g)].map(m => m[1]))].sort();
    check('Go binds every bridge the game calls (' + used.join(', ') + ')', used.every(n => bound.includes(n)), 'bound ' + bound.join() + ' used ' + used.join());
    check('bridge set is exactly pwStoreAll/pwStoreSet/pwStoreDel/pwFullscreen/pwQuit', bound.join() === 'pwFullscreen,pwQuit,pwStoreAll,pwStoreDel,pwStoreSet', bound.join());
    check('server listens on loopback only', /net\.Listen\("tcp", "127\.0\.0\.1:"/.test(go) && !/0\.0\.0\.0/.test(go));
    check('the game calls exactly the 5 bridge functions', used.join() === 'pwFullscreen,pwQuit,pwStoreAll,pwStoreDel,pwStoreSet', used.join());
    check('port fallback: 50013, 50023, 50033, 50043 in order, then any free port', /\[\]string\{"50013", "50023", "50033", "50043"\}/.test(go) && /127\.0\.0\.1:0/.test(go));
    check('window title / data folder / single-instance name are the new game', /Title:\s+"Pip's Windy Treasure"/.test(go) && /PipsWindyTreasure/.test(go) && !/cogsy|firefly|farm/i.test(go));
    check('storage keys are validated before touching the disk (Set/Del)', /func \(s \*store\) Set[\s\S]{0,80}keyRe\.MatchString/.test(go) && /func \(s \*store\) Del[\s\S]{0,80}keyRe\.MatchString/.test(go));
    const keyRe = /^[a-zA-Z0-9_\-]{1,64}$/;
    const keys = [...allKeys];
    check('every storage key the game wrote passes the Go key rule (' + keys.length + ' keys)', keys.length > 0 && keys.every(k => keyRe.test(k)), keys.filter(k => !keyRe.test(k)).join());
    check('app mode is detected from ?app=1 or the bound bridge', /params\.get\('app'\) === '1' \|\| typeof window\.pwStoreSet === 'function'/.test(js));
  });

  await browser.close(); srv.close();
  const fail = results.filter(r => !r.ok);
  console.log('\n' + (results.length - fail.length) + ' passed, ' + fail.length + ' failed (of ' + results.length + ')');
  if (fail.length) { console.log('FAILED:\n' + fail.map(f => ' - ' + f.name + (f.detail != null ? ' — ' + f.detail : '')).join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(2); });
