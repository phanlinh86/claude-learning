#!/usr/bin/env node
// Drizzle's Deep Orchard — functional QA suite (Playwright, game served over http by tests/e2e/serve.js like GitHub Pages).
// Run:   node tests/e2e/functional.js            (add --quick to shorten the 60 s bot soak to 15 s)
// Prints PASS/FAIL per check, a summary, and exits 1 on any failure. Screenshots: tests/out/functional_*.png.
// Uses the DDO.debug hooks (DESIGN §6) to set up boards, and REAL input (mouse, keyboard, touch) to act.
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');

const ROOT = path.resolve(__dirname, '../..');
const OUT = path.join(ROOT, 'tests/out'); fs.mkdirSync(OUT, { recursive: true });
const QUICK = process.argv.includes('--quick');
let GAME = '', browser;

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
const allKeys = new Set();   // every storage key the game wrote

const TOUCH = { hasTouch: true, isMobile: true };
/** fresh context (own localStorage) + page, booted; spies installed. */
async function open(q = 'mute=1&seed=7', opts = {}) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts));
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  p.on('pageerror', e => errs.push('pageerror: ' + e));
  p.on('requestfailed', r => errs.push('requestfailed: ' + r.url()));
  p.on('response', r => { if (r.status() >= 400) errs.push('HTTP ' + r.status() + ' ' + r.url()); });
  await p.goto(GAME + (q ? '?' + q : ''));
  await booted(p);
  return { ctx, p, errs };
}
async function booted(p) {
  await p.waitForFunction(() => window.DDO && DDO.debug && (DDO.debug.mode === 'title' || DDO.debug.mode === 'playing'), null, { timeout: 15000 });
  await p.evaluate(() => {
    const G = DDO.Game;
    if (G._spied) return;
    G._spied = true; window._starts = 0; window._ev = []; window._keys = [];
    const sg = G.startGame; G.startGame = function () { window._starts++; return sg.apply(this, arguments); };
    const he = G.handleEvents; G.handleEvents = function (e) { if (window._ev.length < 8000) window._ev.push(...e.map(x => Object.assign({}, x))); return he.apply(this, arguments); };
    const S = DDO.Storage, ss = S.set, sd = S.del;
    S.set = function (k) { window._keys.push(k); return ss.apply(this, arguments); };
    S.del = function (k) { window._keys.push(k); return sd.apply(this, arguments); };
  });
}
async function close(o, label) {
  try { (await o.p.evaluate(() => window._keys || [])).forEach(k => allKeys.add(k)); } catch (_) {}
  const st = await o.p.evaluate(() => DDO.debug.stats.errors).catch(() => []);
  check(label + ': zero console errors / failed requests', o.errs.length === 0 && st.length === 0, [...o.errs, ...st].slice(0, 3).join(' | '));
  await o.ctx.close();
}
const W = (p, fn, arg) => p.evaluate(fn, arg);
const mode = p => W(p, () => DDO.debug.mode);
const cur = p => W(p, () => DDO.UI.current);
const hidden = (p, id) => W(p, id => document.getElementById(id).classList.contains('hidden'), id);
const drops = p => W(p, () => DDO.debug.world.stats.drops);
const settle = (p, ms = 12000) => p.waitForFunction(() => DDO.debug.world.phase === 'aim' && !DDO.debug.world.drop, null, { timeout: ms });
const cell = (p, c, r) => W(p, ([c, r]) => DDO.debug.cellToClient(c, r), [c, r]);
const clearEv = p => W(p, () => { window._ev = []; });
const events = (p, type) => W(p, t => window._ev.filter(e => e.type === t), type);
/** set the piece Drizzle holds */
const hold = (p, kind, tier = 0) => W(p, ([k, t]) => { const w = DDO.debug.world; w.current = { id: 90000 + ((Math.random() * 1e5) | 0), kind: k, tier: t, born: w.time }; }, [kind, tier]);
/** board from a list [[c, r, kind, tier], …] on an empty grid */
const board = (p, list) => W(p, l => { DDO.debug.clear(); l.forEach(([c, r, k, t]) => DDO.debug.set(c, r, k, t || 0)); }, list);
const gridCode = (p, c, r) => W(p, ([c, r]) => { const q = DDO.debug.world.grid[r][c]; return q ? q.kind + q.tier : null; }, [c, r]);
const filled = p => W(p, () => { const o = []; const g = DDO.debug.world.grid; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) if (g[r][c]) o.push(c + ',' + r); return o; });
// the game ignores a board press within 450 ms of a press on a button (a double click on Play / Resume): wait like a person
const uiQuiet = p => p.waitForFunction(() => performance.now() - ((DDO.Game && DDO.Game._uiDownAt) || -1e9) > 460, null, { timeout: 3000 }).catch(() => {});
async function clickCell(p, c, r) { await uiQuiet(p); const [x, y] = await cell(p, c, r); await p.mouse.click(x, y); }
async function tapCell(p, c, r) { await uiQuiet(p); const [x, y] = await cell(p, c, r); await p.touchscreen.tap(x, y); }
/** plant through a real click and wait for the resolve to finish */
async function plantAt(p, c, r, kind, tier) { if (kind) await hold(p, kind, tier); await clickCell(p, c, r); await settle(p); }
/** a piece that will NOT merge when planted at (c, r) */
const safeKind = (p, c, r) => W(p, ([c, r]) => {
  const w = DDO.debug.world, opts = [['pebble', 0], ['plant', 2], ['plant', 1], ['plant', 0]];
  for (const [k, t] of opts) { w.current = { id: 80000 + t, kind: k, tier: t, born: w.time }; if (!w.previewMerge(c, r)) return [k, t]; }
  return null;
}, [c, r]);
const freeCell = p => W(p, () => { const w = DDO.debug.world; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) if (!w.grid[r][c]) return [c, r]; return null; });
async function playing(q = 'mute=1&seed=7&autostart=1&diff=easy', opts) {
  const o = await open(q, opts);
  await o.p.waitForFunction(() => DDO.debug.mode === 'playing');
  await o.p.mouse.move(2, 2);
  return o;
}
/** full board → game over (Hard has no Mo) */
async function forceOver(p, score) {
  if (score != null) await W(p, s => { DDO.debug.world.score = s; }, score);
  await p.waitForFunction(() => DDO.debug.world.phase === 'aim', null, { timeout: 8000 });
  await W(p, () => { DDO.debug.world.rescues = 0; DDO.debug.fill(1); });
  const f = await freeCell(p);
  const k = await safeKind(p, f[0], f[1]);
  await clickCell(p, f[0], f[1]);
  await p.waitForFunction(() => DDO.debug.mode === 'over', null, { timeout: 15000 });
}
/** a picture made in the browser: returns a Buffer */
async function makeImage(p, w, h, type, kind) {
  const b64 = await p.evaluate(([w, h, type, kind]) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
    if (kind === 'cutout') { g.fillStyle = '#ff4fa0'; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) * 0.4, 0, 7); g.fill(); }
    else if (kind[0] === '#') { g.fillStyle = kind; g.fillRect(0, 0, w, h); }
    else { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3060c0'); gr.addColorStop(1, '#f0c040'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 60; i++) { g.fillStyle = 'hsl(' + (i * 37) + ',70%,60%)'; g.fillRect((i * 97) % w, (i * 53) % h, w / 9, h / 9); } }
    return c.toDataURL(type, 0.92).split(',')[1];
  }, [w, h, type, kind]);
  return Buffer.from(b64, 'base64');
}
async function pickFile(p, slotIdx, file) {
  await W(p, () => { const t = document.getElementById('toast'); t.classList.add('hidden'); t.textContent = ''; });
  const [fc] = await Promise.all([
    p.waitForEvent('filechooser', { timeout: 5000 }),
    p.locator('#slotGrid .slot').nth(slotIdx).locator('[data-act=pick]').click()
  ]);
  await fc.setFiles(file);
  await p.waitForFunction(() => { const t = document.getElementById('toast'); return !t.classList.contains('hidden') && t.textContent && !/Saving/.test(t.textContent); }, null, { timeout: 20000 });
  return W(p, () => document.getElementById('toast').textContent);
}
const SLOT = { hero: 0, apple: 1, bg_orchard: 2, bg_burrow: 3, bg_cellar: 4, bg_grotto: 5 };
const ls = (p, k) => W(p, k => localStorage.getItem(k), k);

(async () => {
  const srv = await serve(); GAME = srv.url;
  browser = await chromium.launch();

  // ================================================================== boot + menus
  await section('boot, title and menus (desktop 1280×720)', async () => {
    const o = await open('mute=1&seed=7'); const p = o.p;
    check('boots to the title screen', (await mode(p)) === 'title' && (await cur(p)) === 'scrTitle');
    check('document title', (await p.title()) === "Drizzle's Deep Orchard");
    check('HUD hidden on the title', await hidden(p, 'hud'));
    check('title demo bot is running', await W(p, () => !!DDO.Game.bot));
    await sleep(1500);
    check('title demo world advances', await W(p, () => DDO.debug.world.time > 0.5));
    await p.screenshot({ path: OUT + '/functional_title.png' });
    // How to Play
    await p.click('#btnHow'); check('How to Play opens (button)', (await cur(p)) === 'scrHow' && !(await hidden(p, 'scrHow')));
    await p.keyboard.press('Escape'); check('How to Play closes (Esc)', (await cur(p)) === 'scrTitle');
    await p.click('#btnHow'); await p.click('#scrHow .btn-back'); check('How to Play closes ("OK, let\'s play!")', (await cur(p)) === 'scrTitle');
    // Settings
    await p.click('#btnSettings'); check('Settings opens', (await cur(p)) === 'scrSettings');
    await p.click('label:has(#setSfx) .tog');
    check('sound effects toggle off (state + saved)', await W(p, () => DDO.Game.settings.sfx === false && JSON.parse(localStorage.getItem('ddo:settings')).sfx === false));
    await p.click('label:has(#setMusic) .tog');
    check('music toggle off (state + saved)', await W(p, () => DDO.Game.settings.music === false && JSON.parse(localStorage.getItem('ddo:settings')).music === false));
    await p.click('label:has(#setSfx) .tog'); await p.click('label:has(#setMusic) .tog');
    check('sound + music toggle back on', await W(p, () => DDO.Game.settings.sfx && DDO.Game.settings.music && DDO.Audio && true));
    await p.click('#setDifficulty [data-v=hard]');
    check('difficulty → Hard (highlighted + saved)', await W(p, () => DDO.Game.settings.difficulty === 'hard' && document.querySelector('#setDifficulty .on').dataset.v === 'hard' && JSON.parse(localStorage.getItem('ddo:settings')).difficulty === 'hard'));
    await p.click('#setDifficulty [data-v=easy]');
    const fsVisible = await W(p, () => !document.getElementById('rowFull').classList.contains('hidden'));
    if (fsVisible) {
      await p.click('label:has(#setFull) .tog'); await sleep(400);
      const on = await W(p, () => DDO.Game.fullscreen);
      await p.click('label:has(#setFull) .tog').catch(() => {}); await sleep(400);
      const off = await W(p, () => DDO.Game.fullscreen);
      check('full screen toggles on and off', on === true && off === false, 'on ' + on + ' off ' + off);
    } else check('full screen row present', false, 'hidden');
    await W(p, () => { DDO.Storage.set('best_easy', '321'); DDO.Storage.set('best_hard', '654'); });
    await p.click('#btnResetBest');
    check('Reset best: first tap only arms ("Sure?")', (await p.textContent('#btnResetBest')) === 'Sure?' && (await ls(p, 'ddo:best_easy')) === '321');
    await p.click('#btnResetBest');
    check('Reset best: second tap clears every difficulty', (await ls(p, 'ddo:best_easy')) === null && (await ls(p, 'ddo:best_hard')) === null && (await p.textContent('#btnResetBest')) === 'Reset');
    await p.keyboard.press('Escape'); check('Settings closes (Esc)', (await cur(p)) === 'scrTitle');
    check('title best line shows 0 after reset', (await p.textContent('#bestTitle')) === '0');
    await p.click('#btnSettings'); await p.click('#scrSettings .btn-back'); check('Settings closes (Done)', (await cur(p)) === 'scrTitle');
    // Change Pictures
    await p.click('#btnCustomize'); check('Change Pictures opens with 6 slots', (await cur(p)) === 'scrCustom' && (await p.locator('#slotGrid .slot').count()) === 6);
    await p.keyboard.press('Escape'); check('Change Pictures closes (Esc)', (await cur(p)) === 'scrTitle');
    await p.click('#btnCustomize'); await p.click('#scrCustom .btn-back'); check('Change Pictures closes (Done)', (await cur(p)) === 'scrTitle');
    check('Quit button hidden in a browser', await hidden(p, 'btnQuit'));
    // Play
    await p.click('#btnPlay'); await sleep(100);
    check('Play starts the game (HUD shown, screens hidden)', (await mode(p)) === 'playing' && !(await hidden(p, 'hud')) && (await cur(p)) === null);
    check('a player game has no bot', await W(p, () => DDO.Game.bot === null));
    // pause / resume
    await p.click('#btnPause'); check('pause button pauses', (await mode(p)) === 'paused' && (await cur(p)) === 'scrPause');
    const t0 = await W(p, () => DDO.debug.world.time); await sleep(500);
    check('world is frozen while paused', (await W(p, () => DDO.debug.world.time)) === t0);
    await p.click('#btnResume'); check('Resume button resumes', (await mode(p)) === 'playing' && (await hidden(p, 'scrPause')));
    await p.keyboard.press('Escape'); check('Esc pauses', (await mode(p)) === 'paused');
    await p.keyboard.press('Escape'); check('Esc resumes', (await mode(p)) === 'playing');
    await p.keyboard.press('KeyP'); check('P pauses', (await mode(p)) === 'paused');
    await p.keyboard.press('KeyP'); check('P resumes', (await mode(p)) === 'playing');
    await p.keyboard.press('Escape'); await p.click('#btnPauseSettings');
    check('Settings from pause', (await cur(p)) === 'scrSettings');
    await p.keyboard.press('Escape'); check('Esc in Settings returns to the pause panel (not the title)', (await cur(p)) === 'scrPause' && (await mode(p)) === 'paused');
    await p.click('#btnPauseSettings'); await p.click('#scrSettings .btn-back'); check('Done in Settings returns to the pause panel', (await cur(p)) === 'scrPause');
    // restart
    await p.click('#btnResume'); await board(p, []); await plantAt(p, 0, 0, 'plant', 0);
    const w1 = await W(p, () => { window._w1 = DDO.debug.world; return DDO.debug.world.stats.drops; });
    await p.keyboard.press('Escape'); await p.click('#btnRestart');
    check('Restart gives a fresh run', (await mode(p)) === 'playing' && await W(p, () => DDO.debug.world !== window._w1 && DDO.debug.world.stats.drops === 0 && DDO.debug.world.score === 0) && w1 === 1);
    await p.keyboard.press('Escape'); await p.click('#btnPauseMenu');
    check('Main Menu returns to the title', (await mode(p)) === 'title' && (await cur(p)) === 'scrTitle' && (await hidden(p, 'hud')));
    // blur / visibility → auto-pause
    await p.click('#btnPlay'); await sleep(100);
    await W(p, () => window.dispatchEvent(new Event('blur')));
    check('window blur auto-pauses', (await mode(p)) === 'paused' && (await cur(p)) === 'scrPause');
    await p.click('#btnResume');
    await W(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    check('tab hidden auto-pauses', (await mode(p)) === 'paused');
    await W(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    check('tab visible again stays paused until the child resumes', (await mode(p)) === 'paused');
    await close(o, 'menus');
  });

  // ================================================================== game over + restart lock
  await section('game over, Play Again, Enter lock', async () => {
    const o = await playing('mute=1&seed=7&autostart=1&diff=hard'); const p = o.p;
    await forceOver(p, 500);
    const starts0 = await W(p, () => window._starts);
    check('game over screen shows', (await cur(p)) === 'scrOver' && (await hidden(p, 'hud')));
    check('game over score shown', (await p.textContent('#overScore')) === '500');
    await p.keyboard.press('Enter');
    await sleep(100);
    check('Enter right away (inside the 0.7 s lock) does NOT restart', (await mode(p)) === 'over' && (await W(p, () => window._starts)) === starts0);
    await p.screenshot({ path: OUT + '/functional_over.png' });
    await sleep(800);
    await p.keyboard.press('Enter'); await sleep(150);
    check('Enter after the lock restarts exactly once', (await mode(p)) === 'playing' && (await W(p, () => window._starts)) === starts0 + 1, 'starts +' + ((await W(p, () => window._starts)) - starts0));
    await forceOver(p); await sleep(800);
    const s1 = await W(p, () => window._starts);
    await p.click('#btnAgain'); await sleep(150);
    check('Play Again button restarts exactly once', (await mode(p)) === 'playing' && (await W(p, () => window._starts)) === s1 + 1);
    await forceOver(p); await p.click('#btnAgain'); await sleep(100);
    check('Play Again inside the lock is ignored', (await mode(p)) === 'over');
    await sleep(800); await p.click('#btnOverMenu');
    check('Menu button on game over goes to the title', (await mode(p)) === 'title');
    await close(o, 'game over');
  });

  // ================================================================== planting input
  await section('planting: mouse, keyboard, HUD, hover preview', async () => {
    const o = await playing(); const p = o.p;
    await board(p, []); await hold(p, 'plant', 0);
    const d0 = await drops(p);
    await clickCell(p, 2, 2); await settle(p);
    check('click on an empty square plants there', (await gridCode(p, 2, 2)) === 'plant0' && (await drops(p)) === d0 + 1);
    await board(p, [[4, 3, 'pebble']]); await hold(p, 'plant', 0);
    await clickCell(p, 4, 3); await sleep(250);
    check('click on a filled square does nothing', (await drops(p)) === d0 + 1 && (await gridCode(p, 4, 3)) === 'pebble0' && (await W(p, () => DDO.debug.world.phase)) === 'aim');
    // clicks off the board
    const [bx0, by0] = await W(p, () => { const R = DDO.Game.renderer, b = R.canvas.getBoundingClientRect(); return [b.left + (R.bx - 40) / R.VW * b.width, b.top + (R.by + R.C) / R.VH * b.height]; });
    await p.mouse.click(bx0, by0); await sleep(200);
    check('click beside the board does nothing', (await drops(p)) === d0 + 1);
    // keyboard
    await board(p, []); await hold(p, 'plant', 0);
    await W(p, () => DDO.debug.world.setCursor(0, 0));
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowUp');
    check('arrows move the cursor', JSON.stringify(await W(p, () => DDO.debug.world.cursor)) === '{"c":2,"r":1}');
    await p.keyboard.press('Space'); await settle(p);
    check('Space plants at the cursor', (await gridCode(p, 2, 1)) === 'plant0' && (await drops(p)) === d0 + 2);
    for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowLeft');
    for (let i = 0; i < 9; i++) await p.keyboard.press('ArrowUp');
    check('cursor clamps to the board (0, 4)', JSON.stringify(await W(p, () => DDO.debug.world.cursor)) === '{"c":0,"r":4}');
    await p.keyboard.press('KeyD'); await p.keyboard.press('KeyS'); await hold(p, 'plant', 0);
    await p.keyboard.press('Enter'); await settle(p);
    check('WASD + Enter plant too', (await gridCode(p, 1, 3)) === 'plant0');
    // held Space repeat must not plant twice
    await hold(p, 'plant', 0); await W(p, () => DDO.debug.world.setCursor(5, 0));
    const d2 = await drops(p);
    await p.keyboard.down('Space'); await sleep(700); await p.keyboard.up('Space'); await settle(p);
    check('holding Space (key repeat) plants once', (await drops(p)) === d2 + 1, 'drops +' + ((await drops(p)) - d2));
    // HUD buttons never plant
    const d3 = await drops(p);
    await p.click('#btnMuteHud'); await sleep(200);
    check('clicking the sound button does not plant', (await drops(p)) === d3);
    await p.click('#btnMuteHud'); await sleep(100);
    await p.click('#btnPause'); await sleep(200);
    check('clicking the pause button does not plant', (await drops(p)) === d3 && (await mode(p)) === 'paused');
    await p.click('#btnResume');
    // hover preview
    await board(p, [[1, 1, 'plant', 0], [3, 1, 'plant', 0]]); await hold(p, 'plant', 0);
    let [x, y] = await cell(p, 2, 1); await p.mouse.move(x, y); await sleep(500);
    const pv = await W(p, () => { const w = DDO.debug.world, R = DDO.Game.renderer; return { pm: w.previewMerge(2, 1), hover: R.hover, dx: w.drizzle.x }; });
    check('hover lights the square (renderer.hover)', pv.hover && pv.hover.c === 2 && pv.hover.r === 1);
    check('hover: previewMerge shows the 3-piece group', pv.pm && pv.pm.cells.length === 3 && pv.pm.result.tier === 1, JSON.stringify(pv.pm));
    check('hover glides Drizzle over the column', Math.abs(pv.dx - 2.5) < 0.15, pv.dx);
    await p.screenshot({ path: OUT + '/functional_hover.png' });
    [x, y] = await cell(p, 5, 4); await p.mouse.move(x, y); await sleep(200);
    check('hover elsewhere: no preview', await W(p, () => DDO.debug.world.previewMerge(5, 4) === null && DDO.Game.renderer.hover.c === 5));
    // clicks while a drop is in the air are ignored
    await board(p, []); await hold(p, 'plant', 0);
    await clickCell(p, 0, 0); await clickCell(p, 5, 4); await settle(p);
    check('a second click during the drop is ignored', JSON.stringify(await filled(p)) === '["0,0"]');
    await close(o, 'planting');
  });

  await section('planting: touch (phone 844×390)', async () => {
    const o = await playing('mute=1&seed=3&autostart=1&diff=easy', Object.assign({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 }, TOUCH)); const p = o.p;
    check('touch device detected (isTouch)', await W(p, () => DDO.Game.isTouch));
    await sleep(2600);   // let the zone banner pass
    await board(p, []); await hold(p, 'plant', 0);
    await tapCell(p, 4, 1); await settle(p);
    check('tap on an empty square plants', JSON.stringify(await filled(p)) === '["4,1"]');
    const d0 = await drops(p);
    await tapCell(p, 4, 1); await sleep(300);
    check('tap on a filled square does nothing', (await drops(p)) === d0);
    // double tap on an empty square plants once
    await hold(p, 'plant', 0);
    const [x, y] = await cell(p, 1, 3);
    await p.touchscreen.tap(x, y); await sleep(60); await p.touchscreen.tap(x, y); await settle(p);
    check('double tap plants only once', (await drops(p)) === d0 + 1, 'drops +' + ((await drops(p)) - d0));
    // slide: finger down on one square, slide, lift on another → plants where lifted
    await board(p, []); await hold(p, 'plant', 0);
    const cdp = await o.ctx.newCDPSession(p);
    const [ax, ay] = await cell(p, 0, 0), [bx, by] = await cell(p, 3, 2);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ax, y: ay }] });
    for (let i = 1; i <= 6; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ax + (bx - ax) * i / 6, y: ay + (by - ay) * i / 6 }] });
    await sleep(150);
    const mid = await W(p, () => ({ h: DDO.Game.renderer.hover, d: DDO.debug.world.stats.drops }));
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await settle(p);
    check('slide shows the hover under the finger before lifting', mid.h && mid.h.c === 3 && mid.h.r === 2 && mid.d === d0 + 1, JSON.stringify(mid));
    check('slide then lift plants where the finger was lifted', JSON.stringify(await filled(p)) === '["3,2"]');
    // HUD pause via touch
    const d1 = await drops(p);
    await p.locator('#btnPause').tap(); await sleep(200);
    check('tapping Pause pauses and does not plant', (await mode(p)) === 'paused' && (await drops(p)) === d1);
    await p.locator('#btnResume').tap(); await sleep(150);
    check('tapping Resume resumes', (await mode(p)) === 'playing');
    await close(o, 'touch planting');
  });

  // ================================================================== rules end to end
  await section('rules through the UI', async () => {
    const o = await playing(); const p = o.p;
    await sleep(2500); await W(p, () => DDO.debug.setSpeed(3));
    // 3 seeds → sprout at the planted square
    await board(p, [[1, 0, 'plant', 0], [3, 0, 'plant', 0]]); await clearEv(p);
    await plantAt(p, 2, 0, 'plant', 0);
    check('3 seeds in a row → a sprout at the planted square', (await gridCode(p, 2, 0)) === 'plant1' && JSON.stringify(await filled(p)) === '["2,0"]');
    const hops = await events(p, 'hop');
    check('the two neighbours hop to the planted square', hops.length === 2 && hops.every(h => h.tc === 2 && h.tr === 0));
    // L-shape
    await board(p, [[3, 2, 'plant', 0], [3, 3, 'plant', 0]]);
    await plantAt(p, 2, 2, 'plant', 0);
    check('L-shaped group merges at the planted square', (await gridCode(p, 2, 2)) === 'plant1' && JSON.stringify(await filled(p)) === '["2,2"]');
    // no merge with only two
    await board(p, [[0, 4, 'plant', 1]]);
    await plantAt(p, 1, 4, 'plant', 1);
    check('two of a kind do not merge', JSON.stringify(await filled(p)) === '["0,4","1,4"]');
    // cascade to an apple tree + harvest + mult up + rainbow gift
    await board(p, [[0, 2, 'plant', 0], [1, 2, 'plant', 0], [2, 3, 'plant', 1], [2, 4, 'plant', 1], [3, 2, 'plant', 2], [4, 2, 'plant', 2]]);
    await W(p, () => { const w = DDO.debug.world; w.combo = 0; w.mult = 1; w.dry = 0; w.apples = 0; w.goal = 99; });   // zone 1's goal is 5: keep the basket from filling here
    await clearEv(p);
    const sc0 = await W(p, () => DDO.debug.world.score);
    await plantAt(p, 2, 2, 'plant', 0);
    const st = await W(p, () => DDO.debug.getState());
    const merges = await events(p, 'merge'), harv = await events(p, 'harvest');
    check('cascade seed → sprout → sapling → apple tree (chain 3)', merges.length === 3 && merges[2].chain === 3 && merges[2].result && merges[2].result.tier === 3, JSON.stringify(merges.map(m => [m.tier, m.chain])));
    check('apple tree harvests 5 apples and empties its square', harv.length === 1 && harv[0].apples === 5 && st.apples === 5 && st.totalApples === 5 && JSON.stringify(await filled(p)) === '[]');
    check('score rises', st.score > sc0);
    check('combo vine: 3 merges → ×2 (multUp event)', st.combo === 3 && st.mult === 2 && (await events(p, 'multUp')).length === 1);
    check('a new flower gives a rainbow drop (Drizzle now holds it)', (await events(p, 'gift')).length === 1 && st.current && st.current.kind === 'rainbow');
    // rainbow joins the best group
    await board(p, [[0, 0, 'plant', 1], [1, 0, 'plant', 1], [3, 0, 'plant', 0], [4, 0, 'plant', 0]]); await clearEv(p);
    await plantAt(p, 2, 0, 'rainbow', 0);
    const rb = await events(p, 'rainbow');
    check('rainbow becomes the highest tier that merges (sprout) and joins', rb.length === 1 && rb[0].as.tier === 1 && (await gridCode(p, 2, 0)) === 'plant2', JSON.stringify(rb));
    check('…and the seeds next to it stay', (await gridCode(p, 3, 0)) === 'plant0' && (await gridCode(p, 4, 0)) === 'plant0');
    await W(p, () => DDO.debug.gift());
    check('debug gift(): next is a rainbow', await W(p, () => DDO.debug.world.next.kind === 'rainbow'));
    // pebbles → crystal → pop
    await board(p, [[0, 1, 'pebble'], [1, 1, 'pebble']]); await clearEv(p);
    const sc1 = await W(p, () => DDO.debug.world.score);
    await plantAt(p, 2, 1, 'pebble', 0);
    const cr = await events(p, 'crystal');
    check('3 pebbles → a crystal that pops (square empties, bonus points)', cr.length === 1 && JSON.stringify(await filled(p)) === '[]' && (await W(p, () => DDO.debug.world.score)) - sc1 >= 150 + 45, JSON.stringify(cr));
    // wilt after 3 dry plantings
    await board(p, []); await W(p, () => { const w = DDO.debug.world; w.combo = 4; w.mult = 2; w.dry = 0; });
    await clearEv(p);
    await plantAt(p, 0, 0, 'plant', 0); const dry1 = await W(p, () => DDO.debug.world.dry);
    await plantAt(p, 5, 0, 'plant', 0); const dry2 = await W(p, () => DDO.debug.world.dry);
    await plantAt(p, 0, 4, 'plant', 0);
    const wst = await W(p, () => DDO.debug.getState());
    check('dry counts 1, 2 on plantings without a merge', dry1 === 1 && dry2 === 2);
    check('3rd dry planting wilts a flower (combo −3, ×2 → ×1, dry reset)', wst.combo === 1 && wst.mult === 1 && wst.dry === 0 && (await events(p, 'wilt')).length === 1, JSON.stringify([wst.combo, wst.mult, wst.dry]));
    // a merge resets dry
    await board(p, [[2, 2, 'plant', 0], [3, 2, 'plant', 0]]); await W(p, () => { DDO.debug.world.dry = 2; });
    await plantAt(p, 4, 2, 'plant', 0);
    check('a merge resets dry to 0', (await W(p, () => DDO.debug.world.dry)) === 0);
    // regrowing a wilted flower does not give another rainbow
    await W(p, () => { const w = DDO.debug.world; w.combo = 5; w.mult = 2; w._giftMult = 3; });
    await board(p, [[0, 3, 'plant', 0], [1, 3, 'plant', 0]]); await clearEv(p);
    await plantAt(p, 2, 3, 'plant', 0);
    check('re-opening a flower already earned this zone gives no second rainbow', (await events(p, 'multUp')).length === 1 && (await events(p, 'gift')).length === 0);
    await W(p, () => DDO.debug.setSpeed(1));
    await close(o, 'rules');
  });

  await section('zone clear → dig → next zone', async () => {
    const o = await playing(); const p = o.p;
    await sleep(2500); await W(p, () => DDO.debug.setSpeed(2));
    await board(p, [[0, 2, 'plant', 2], [1, 2, 'plant', 2], [5, 4, 'pebble'], [5, 0, 'plant', 1]]);
    await W(p, () => { const w = DDO.debug.world; w.apples = w.goal - 5; });
    await clearEv(p);
    await hold(p, 'plant', 2); await clickCell(p, 2, 2);
    await p.waitForFunction(() => DDO.debug.world.phase === 'clear', null, { timeout: 15000 });
    check('basket full → phase clear + levelClear event', (await events(p, 'levelClear')).length === 1);
    const n0 = await W(p, () => DDO.Game.stats.errors.length);
    await W(p, () => DDO.debug.setSpeed(1)); await sleep(1300);
    await p.screenshot({ path: OUT + '/functional_dig.png' });
    const d0 = await drops(p); await clickCell(p, 3, 3); await sleep(150);
    check('no planting during the clear celebration', (await drops(p)) === d0);
    await p.waitForFunction(() => DDO.debug.world.level === 1 && DDO.debug.world.phase === 'aim', null, { timeout: 10000 });
    const st = await W(p, () => DDO.debug.getState());
    const left = await filled(p);
    check('level 2 = zone 1 (Rabbit Burrows), apples reset, new goal', st.level === 1 && st.zone === 1 && st.apples === 0 && st.goal > 0 && (await events(p, 'levelUp')).length === 1);
    check('fresh board: old pieces gone, only a few starter pieces', left.length > 0 && left.length <= 6 && !(left.includes('5,4') && (await gridCode(p, 5, 4)) === 'pebble0' && left.includes('5,0') && (await gridCode(p, 5, 0)) === 'plant1'), JSON.stringify(left));
    await sleep(2400);
    check('scene shows zone 1 after the dig', await W(p, () => DDO.debug.getState().scene === 1 && !DDO.debug.getState().descend));
    check('Drizzle holds a piece in the new zone', !!st.current);
    await plantAt(p, ...(await freeCell(p)), 'plant', 0).catch(() => {});
    check('planting works in the new zone', (await drops(p)) === d0 + 1, (await drops(p)) - d0);
    check('no errors through the dig', (await W(p, () => DDO.Game.stats.errors.length)) === n0);
    await close(o, 'zone clear');
  });

  await section('Mo rescue (Easy) and game over (Hard)', async () => {
    let o = await playing('mute=1&seed=7&autostart=1&diff=easy'); let p = o.p;
    await sleep(2500);
    check('Easy starts with 1 rescue', (await W(p, () => DDO.debug.world.rescues)) === 1);
    await W(p, () => DDO.debug.fill(1)); await clearEv(p);
    let f = await freeCell(p); await safeKind(p, f[0], f[1]);
    await clickCell(p, f[0], f[1]);
    await p.waitForFunction(() => window._ev.some(e => e.type === 'rescue'), null, { timeout: 8000 });
    const rs = (await events(p, 'rescue'))[0];
    check('a full board on Easy → Mo rescues (≤ 5 squares)', rs && rs.cells.length > 0 && rs.cells.length <= 5 && (await W(p, () => !!DDO.debug.world.mole)));
    await settle(p);
    const after = await W(p, () => ({ e: DDO.debug.world.emptyCount(), r: DDO.debug.world.rescues, m: DDO.debug.mode }));
    check('after the rescue the squares are free and play goes on', after.e === rs.cells.length && after.r === 0 && after.m === 'playing', JSON.stringify(after));
    await W(p, () => DDO.debug.gotoLevel(1)); await sleep(100);
    check('Easy: Mo comes back in the next zone', (await W(p, () => DDO.debug.world.rescues)) === 1);
    await W(p, () => { DDO.debug.world.rescues = 0; DDO.debug.fill(0); });
    await p.waitForFunction(() => DDO.debug.mode === 'over', null, { timeout: 8000 }).catch(() => {});
    check('Easy with the rescue used: full board → game over', (await mode(p)) === 'over');
    await close(o, 'rescue easy');
    o = await playing('mute=1&seed=7&autostart=1&diff=normal'); p = o.p;
    check('Normal: 1 rescue per game', (await W(p, () => DDO.debug.world.rescues)) === 1);
    await W(p, () => DDO.debug.gotoLevel(1));
    await W(p, () => { DDO.debug.world.rescues = 0; DDO.debug.gotoLevel(2); });
    check('Normal: no new rescue in the next zone', (await W(p, () => DDO.debug.world.rescues)) === 0);
    await close(o, 'rescue normal');
    o = await playing('mute=1&seed=7&autostart=1&diff=hard'); p = o.p;
    check('Hard: no rescues', (await W(p, () => DDO.debug.world.rescues)) === 0);
    await clearEv(p);
    await forceOver(p, 777);
    check('Hard: full board → gameOver event and the game over screen', (await events(p, 'gameOver')).length === 1 && (await cur(p)) === 'scrOver');
    check('no Mo on Hard', (await events(p, 'rescue')).length === 0);
    check('medal line + stats filled', (await p.textContent('#medalName')).length > 5 && /Apples/.test(await p.textContent('#overStats')));
    await close(o, 'game over hard');
  });

  // ================================================================== persistence
  await section('settings + best score persistence', async () => {
    let o = await open('mute=1&seed=7'); let p = o.p;
    await p.click('#btnSettings');
    await p.click('label:has(#setSfx) .tog'); await p.click('#setDifficulty [data-v=normal]');
    await p.keyboard.press('Escape');
    await p.reload(); await booted(p);
    check('settings survive a reload (sfx off, Normal)', await W(p, () => DDO.Game.settings.sfx === false && DDO.Game.settings.difficulty === 'normal'));
    await p.click('#btnSettings');
    check('Settings screen shows the saved values', await W(p, () => !document.getElementById('setSfx').checked && document.querySelector('#setDifficulty .on').dataset.v === 'normal'));
    await p.keyboard.press('Escape');
    const keys = await W(p, () => Object.keys(localStorage));
    check('every localStorage key starts with ddo:', keys.length > 0 && keys.every(k => k.startsWith('ddo:')), keys.join());
    check('?mute=1 is not saved as muted', await W(p, () => !JSON.parse(localStorage.getItem('ddo:settings')).muted && DDO.Game.urlMute === true));
    await o.ctx.close();
    // ?diff= is a test flag: never saved, even when other settings are saved
    o = await open('mute=1&seed=7&diff=hard'); p = o.p;
    await p.click('#btnSettings'); await p.click('label:has(#setMusic) .tog'); await p.keyboard.press('Escape');
    check('?diff=hard plays Hard but is never saved', await W(p, () => DDO.Game.difficulty() === 'hard' && JSON.parse(localStorage.getItem('ddo:settings')).difficulty === 'easy'));
    // M key while ?mute=1: unmute for this session, nothing saved as muted
    await p.keyboard.press('KeyM');
    check('M with ?mute=1 unmutes the session without saving muted', await W(p, () => DDO.Game.urlMute === false && !JSON.parse(localStorage.getItem('ddo:settings')).muted));
    await p.keyboard.press('KeyM');
    check('M again mutes and saves muted', await W(p, () => JSON.parse(localStorage.getItem('ddo:settings')).muted === true));
    await p.keyboard.press('KeyM');
    // best per difficulty
    await p.click('#btnPlay'); await sleep(200);
    await forceOver(p, 400);
    check('best score saved for Hard', (await ls(p, 'ddo:best_hard')) === '400' && (await ls(p, 'ddo:best_easy')) === null);
    check('NEW! badge on a new best', !(await hidden(p, 'newBest')));
    await sleep(800); await p.keyboard.press('Enter'); await sleep(200);
    await forceOver(p, 150);
    check('a lower score does not overwrite the best', (await ls(p, 'ddo:best_hard')) === '400' && (await p.textContent('#overBest')) === '400' && (await hidden(p, 'newBest')));
    await o.ctx.close();
    // bot runs never save a best
    o = await open('mute=1&seed=7&diff=hard&autostart=1&bot=1'); p = o.p;
    await W(p, () => DDO.debug.setBot(false));
    await W(p, () => DDO.debug.setBot(true));
    await W(p, () => { DDO.debug.world.score = 99999; DDO.debug.fill(0); });
    await p.waitForFunction(() => DDO.debug.mode === 'over', null, { timeout: 15000 });
    check('a bot run (?bot=1) never writes a best score', (await ls(p, 'ddo:best_hard')) === null);
    await o.ctx.close();
    o = await playing('mute=1&seed=7&diff=hard&autostart=1'); p = o.p;
    await W(p, () => DDO.Storage.set('best_hard', '50'));
    await W(p, () => { DDO.debug.setBot(true, 1); DDO.debug.world.score = 88888; DDO.debug.fill(0); });
    await p.waitForFunction(() => DDO.debug.mode === 'over', null, { timeout: 15000 });
    check('setBot(true) mid-run: the best is not overwritten', (await ls(p, 'ddo:best_hard')) === '50');
    await o.ctx.close();
    // a child's run on Hard after the title shows the right best
    o = await open('mute=1&seed=7'); p = o.p;
    await W(p, () => { DDO.Storage.set('best_easy', '11'); DDO.Storage.set('best_hard', '22'); DDO.Game.setSetting('difficulty', 'hard'); });
    await p.click('#btnSettings'); await p.keyboard.press('Escape');
    check('title best follows the chosen difficulty', (await p.textContent('#bestTitle')) === '22');
    await close(o, 'persistence');
  });

  // ================================================================== Change Pictures
  await section('Change Pictures', async () => {
    const o = await open('mute=1&seed=7'); const p = o.p;
    const imgDir = path.join(OUT, 'func_imgs'); fs.mkdirSync(imgDir, { recursive: true });
    const cut = path.join(imgDir, 'cutout.png'); fs.writeFileSync(cut, await makeImage(p, 300, 300, 'image/png', 'cutout'));
    const green = path.join(imgDir, 'green.png'); fs.writeFileSync(green, await makeImage(p, 400, 300, 'image/png', '#00c800'));
    const huge = path.join(imgDir, 'huge.png'); fs.writeFileSync(huge, await makeImage(p, 4000, 3000, 'image/png', 'photo'));
    const mag = path.join(imgDir, 'magenta.png'); fs.writeFileSync(mag, await makeImage(p, 800, 450, 'image/png', '#ff00ff'));
    const txt = path.join(imgDir, 'notes.txt'); fs.writeFileSync(txt, 'not a picture');
    await p.click('#btnCustomize');
    let msg = await pickFile(p, SLOT.hero, cut);
    check('hero: a PNG cut-out is saved', /saved/i.test(msg) && (await W(p, () => !!localStorage.getItem('ddo:img_hero'))), msg);
    check('hero card shows "Your picture" + Reset enabled', await W(p, () => { const s = document.querySelectorAll('#slotGrid .slot')[0]; return /Your picture/.test(s.querySelector('.tag').textContent) && !s.querySelector('[data-act=reset]').disabled; }));
    check('a cut-out keeps the "Whole picture" shape', (await ls(p, 'ddo:shape_hero')) === 'fit');
    msg = await pickFile(p, SLOT.apple, txt);
    check('a non-image file shows an error and saves nothing', /picture file/i.test(msg) && (await ls(p, 'ddo:img_apple')) === null, msg);
    msg = await pickFile(p, SLOT.bg_orchard, huge);
    const bgDim = await W(p, () => new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight, localStorage.getItem('ddo:img_bg_orchard').length]); i.onerror = () => res(null); i.src = localStorage.getItem('ddo:img_bg_orchard'); }));
    check('a huge 4000×3000 background is downscaled to ≤ 1600 px', bgDim && Math.max(bgDim[0], bgDim[1]) <= 1600 && bgDim[0] / bgDim[1] > 1.3, JSON.stringify(bgDim));
    msg = await pickFile(p, SLOT.apple, huge);
    const apDim = await W(p, () => new Promise(res => { const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight]); i.src = localStorage.getItem('ddo:img_apple'); }));
    check('a huge picture for a character is downscaled to ≤ 512 px', Math.max(...apDim) <= 512, JSON.stringify(apDim));
    check('an opaque photo becomes a round sticker', (await ls(p, 'ddo:shape_apple')) === 'circle');
    await p.locator('#slotGrid .slot').nth(SLOT.apple).locator('.shape [data-shape=fit]').click();
    check('shape buttons switch to "Whole picture"', (await ls(p, 'ddo:shape_apple')) === 'fit');
    await p.locator('#slotGrid .slot').nth(SLOT.apple).locator('[data-act=reset]').click();
    check('Reset on one card removes that picture only', (await ls(p, 'ddo:img_apple')) === null && (await ls(p, 'ddo:img_hero')) !== null && await W(p, () => !DDO.Assets.hasCustom('apple')));
    await p.click('#btnResetAll');
    check('Reset all removes every picture', await W(p, () => DDO.Assets.SLOTS.every(s => !DDO.Assets.hasCustom(s.id) && localStorage.getItem('ddo:img_' + s.id) === null)));
    // a custom hero and background render in game
    await p.click('#scrCustom .btn-back'); await p.click('#btnPlay'); await sleep(800);
    const count = (col) => W(p, col => {
      const R = DDO.Game.renderer, w = DDO.debug.world, k = R.px, X = R.sx(w.drizzle.x), Y = R.sy(DDO.World.CONFIG.DRIZZLE_Y);
      const half = 0.5 * R.C, d = R.ctx.getImageData(Math.round((X - half) * k), Math.round((Y - half * 0.6) * k), Math.round(2 * half * k), Math.round(1.2 * half * k)).data;
      let n = 0; for (let i = 0; i < d.length; i += 4) if (col === 'g' ? (d[i + 1] > 170 && d[i] < 60 && d[i + 2] < 60) : (d[i] > 220 && d[i + 2] > 220 && d[i + 1] < 60)) n++;
      return n;
    }, col);
    const g0 = await count('g');
    await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await p.click('#btnCustomize');
    await pickFile(p, SLOT.hero, green);
    await pickFile(p, SLOT.bg_orchard, mag);
    await p.click('#scrCustom .btn-back'); await p.click('#btnPlay'); await sleep(1200);
    const g1 = await count('g');
    check('custom hero picture renders in game (green pixels where Drizzle is)', g1 > 200 && g1 > g0 * 5 + 50, 'before ' + g0 + ' after ' + g1);
    const magN = await W(p, () => { const R = DDO.Game.renderer, k = R.px; const d = R.ctx.getImageData(Math.round(R.VW * 0.02 * k), Math.round(R.VH * 0.25 * k), Math.round(R.VW * 0.08 * k), Math.round(R.VH * 0.1 * k)).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 150 && d[i + 2] > 150 && d[i + 1] < 80) n++; return n; });
    check('custom Sunny Orchard background renders in game', magN > 100, magN);
    await p.screenshot({ path: OUT + '/functional_custom.png' });
    await p.reload(); await booted(p);
    check('custom pictures survive a reload', await W(p, () => DDO.Assets.hasCustom('hero') && DDO.Assets.hasCustom('bg_orchard')));
    await p.click('#btnCustomize'); await p.click('#btnResetAll'); await p.click('#scrCustom .btn-back');
    await close(o, 'pictures');
  });

  // ================================================================== layout
  const VIEWS = [
    ['desktop 1280×720', { viewport: { width: 1280, height: 720 } }],
    ['desktop 1920×1080', { viewport: { width: 1920, height: 1080 } }],
    ['iPad landscape 1024×768', Object.assign({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 }, TOUCH)],
    ['phone landscape 844×390', Object.assign({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 }, TOUCH)],
    ['phone portrait 390×844', Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }, TOUCH)],
    ['iPad Pro landscape 1366×1024', Object.assign({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2 }, TOUCH)],
    ['iPad portrait 768×1024', Object.assign({ viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2 }, TOUCH)]
  ];
  for (const [name, opts] of VIEWS) {
    await section('layout ' + name, async () => {
      const o = await playing('mute=1&seed=3&autostart=1&diff=easy', opts); const p = o.p;
      const touch = !!opts.hasTouch;
      await sleep(2700);
      await W(p, () => { DDO.debug.world.score = 123456; DDO.debug.world.combo = 7; DDO.debug.world.mult = 3; });
      await sleep(150);
      const L = await W(p, () => {
        const R = DDO.Game.renderer, Lx = R.L, C = R.C, g = R.ctx, b = R.canvas.getBoundingClientRect();
        const toC = (x, y) => [b.left + x / R.VW * b.width, b.top + y / R.VH * b.height];
        const board = { x: R.bx, y: R.by, w: 6 * C, h: 5 * C };
        const dz = { x: R.bx - 0.3 * C, y: R.sy(6.71), w: 6.6 * C, h: R.sy(5.55) - R.sy(6.71) };   // Drizzle's lane
        const s = R.portrait ? 1.3 : Math.max(1, Math.min(1.35, 0.95 / (R.cssScale || 1)));
        g.save(); g.font = '900 ' + (24 * s).toFixed(1) + 'px sans-serif'; const tw = g.measureText(String(DDO.debug.world.score)).width; g.restore();
        const pill = { x: Lx.score.x, y: Lx.score.y, w: tw + 52 * s, h: 38 * s };
        const B = Lx.basket, ts = R.portrait ? 30 : 26;
        const basket = { x: B.x - B.s / 2, y: B.y - 0.39 * B.s, w: B.s, h: 0.75 * B.s + ts * 1.55 };
        const N = Lx.next, next = { x: N.x - N.r, y: N.y - N.r - 22, w: 2 * N.r, h: 2 * N.r + 22 };
        const mo = Lx.mo.x > 0 ? { x: Lx.mo.x - 27, y: Lx.mo.y - 50, w: 54, h: 80 } : null;
        const zone = { x: Lx.zone.x - 80, y: Lx.zone.y - 18, w: 160, h: 36 };
        let vx0 = 1e9, vy0 = 1e9, vx1 = -1e9, vy1 = -1e9;
        for (let i = 0; i <= 20; i++) { const [x, y] = R.vinePt(i / 20); vx0 = Math.min(vx0, x - 6); vx1 = Math.max(vx1, x + 6); vy0 = Math.min(vy0, y - 6); vy1 = Math.max(vy1, y + 6); }
        for (let i = 0; i < 12; i++) { const [x, y] = R.leafPos(i), e = i % 3 === 2 ? 14 : 12; vx0 = Math.min(vx0, x - e); vx1 = Math.max(vx1, x + e); vy0 = Math.min(vy0, y - e); vy1 = Math.max(vy1, y + e); }
        const vine = { x: vx0, y: vy0, w: vx1 - vx0, h: vy1 - vy0 };
        const badge = { x: Lx.badge.x - 31, y: Lx.badge.y - 31, w: 62, h: 62 };
        const hud = document.getElementById('hud').getBoundingClientRect();
        const hudL = { x: (hud.left - b.left) / b.width * R.VW, y: (hud.top - b.top) / b.height * R.VH, w: hud.width / b.width * R.VW, h: hud.height / b.height * R.VH };
        return { VW: R.VW, VH: R.VH, portrait: R.portrait, C, board, dz, pill, basket, next, mo, zone, vine, badge, hudL, hud: { l: hud.left, t: hud.top, r: hud.right, b: hud.bottom }, win: [innerWidth, innerHeight], canvas: { l: b.left, t: b.top, r: b.right, b: b.bottom } };
      });
      const inside = (a) => a.x >= -0.5 && a.y >= -0.5 && a.x + a.w <= L.VW + 0.5 && a.y + a.h <= L.VH + 0.5;
      const ov = (a, b) => a && b && a.x + 2 < b.x + b.w && b.x + 2 < a.x + a.w && a.y + 2 < b.y + b.h && b.y + 2 < a.y + a.h;
      const r = a => a ? [a.x, a.y, a.w, a.h].map(v => Math.round(v)).join(',') : 'none';
      check(name + ': board fully inside the canvas (C ' + L.C + ')', inside(L.board) && L.C >= 40, r(L.board) + ' in ' + L.VW + '×' + L.VH);
      check(name + ': canvas inside the window', L.canvas.l >= -0.5 && L.canvas.t >= -0.5 && L.canvas.r <= L.win[0] + 0.5 && L.canvas.b <= L.win[1] + 0.5);
      check(name + ': HUD buttons inside the window', L.hud.l >= 0 && L.hud.t >= 0 && L.hud.r <= L.win[0] + 0.5 && L.hud.b <= L.win[1] + 0.5 && L.hud.r - L.hud.l >= 88);
      check(name + ': score pill (6 digits) inside the canvas, not over the board or Drizzle', inside(L.pill) && !ov(L.pill, L.board) && !ov(L.pill, L.dz), 'pill ' + r(L.pill) + ' board ' + r(L.board) + ' lane ' + r(L.dz));
      check(name + ': pause/sound buttons not over the board', !ov(L.hudL, L.board), 'hud ' + r(L.hudL) + ' board ' + r(L.board));
      check(name + ': pause/sound buttons not over Drizzle\'s lane', !ov(L.hudL, L.dz), 'hud ' + r(L.hudL) + ' lane ' + r(L.dz));
      check(name + ': pause/sound buttons not over the score pill', !ov(L.hudL, L.pill));
      const panels = { basket: L.basket, next: L.next, mo: L.mo, zone: L.zone, vine: L.vine, badge: L.badge };
      const bad = Object.entries(panels).filter(([k, a]) => a && (!inside(a) || ov(a, L.board))).map(([k, a]) => k + ' ' + r(a));
      check(name + ': basket / next / Mo / zone / vine / ×N inside the canvas and off the board', bad.length === 0, bad.join('; ') + ' | board ' + r(L.board));
      const bad2 = Object.entries(panels).filter(([k, a]) => a && ov(a, L.dz) && L.portrait).map(([k, a]) => k + ' ' + r(a));
      check(name + ': vine / ×N / panels clear of Drizzle (portrait)', bad2.length === 0, bad2.join('; ') + ' | lane ' + r(L.dz));
      const bad3 = Object.entries(panels).filter(([k, a]) => a && ov(a, L.hudL)).map(([k, a]) => k + ' ' + r(a));
      check(name + ': panels not under the pause/sound buttons', bad3.length === 0, bad3.join('; ') + ' | hud ' + r(L.hudL));
      const bad4 = [['basket', 'next'], ['next', 'mo'], ['zone', 'basket'], ['badge', 'vine', true]].filter(([a, b, skip]) => !skip && ov(panels[a], panels[b])).map(x => x.slice(0, 2).join('/'));
      check(name + ': basket, next, Mo, zone name do not overlap each other', bad4.length === 0, bad4.join(', '));
      await p.screenshot({ path: OUT + '/functional_layout_' + name.replace(/\W+/g, '_') + '.png' });
      // corner cells: exactly that cell
      const wrong = [];
      for (const [c, rr] of [[0, 0], [5, 0], [0, 4], [5, 4]]) {
        await board(p, []); await hold(p, 'plant', 0);
        if (touch) await tapCell(p, c, rr); else await clickCell(p, c, rr);
        await settle(p).catch(() => {});
        const f = await filled(p);
        if (JSON.stringify(f) !== JSON.stringify([c + ',' + rr])) wrong.push(c + ',' + rr + '→' + f.join('|'));
      }
      check(name + ': ' + (touch ? 'tapping' : 'clicking') + ' each corner cell plants exactly that cell', wrong.length === 0, wrong.join(' '));
      // panels fit
      const fits = [];
      for (const [scr, open] of [['scrPause', () => W(p, () => DDO.Game.pause())], ['scrSettings', () => W(p, () => DDO.UI.open('scrSettings', 'scrPause'))], ['scrCustom', () => W(p, () => DDO.UI.open('scrCustom', 'scrPause'))], ['scrHow', () => W(p, () => DDO.UI.open('scrHow', 'scrPause'))]]) {
        await open(); await sleep(550);   // after the 'pop' entry animation (it overshoots for ~0.3 s)
        const fr = await W(p, id => { const pn = document.querySelector('#' + id + ' .panel').getBoundingClientRect(), btns = [...document.querySelectorAll('#' + id + ' .panel button')].filter(b => b.offsetParent);
          const pe = document.querySelector('#' + id + ' .panel'); const scroll = pe.scrollHeight > pe.clientHeight + 2;
          const out = pn.left < -0.5 || pn.top < -0.5 || pn.right > innerWidth + 0.5 || pn.bottom > innerHeight + 0.5;
          const btnOut = scroll ? 0 : btns.filter(b => { const r = b.getBoundingClientRect(); return r.right > pn.right + 1 || r.left < pn.left - 1 || r.bottom > pn.bottom + 1; }).length;
          return { out, btnOut, scroll };
        }, scr);
        if (fr.out || fr.btnOut) fits.push(scr + JSON.stringify(fr));
      }
      await W(p, () => { DDO.UI.show('scrPause'); DDO.Game.resume(); });
      await W(p, () => { DDO.debug.world.score = 5; }); await forceOver(p); await sleep(300);
      const fo = await W(p, () => { const pn = document.querySelector('#scrOver .panel').getBoundingClientRect(); return pn.left >= -0.5 && pn.top >= -0.5 && pn.right <= innerWidth + 0.5 && pn.bottom <= innerHeight + 0.5; });
      if (!fo) fits.push('scrOver');
      check(name + ': pause / settings / pictures / how-to / game-over panels fit the screen', fits.length === 0, fits.join(' '));
      await close(o, 'layout ' + name);
    });
  }

  // ================================================================== focus / double-trigger
  await section('focus and double-trigger', async () => {
    let o = await open('mute=1&seed=7'); let p = o.p;
    await sleep(200);
    check('Play is focused on the title', await W(p, () => document.activeElement && document.activeElement.id === 'btnPlay'));
    await p.keyboard.press('Space'); await sleep(250);
    check('Space on the focused Play button starts exactly once', (await W(p, () => window._starts)) === 1 && (await mode(p)) === 'playing', 'starts ' + (await W(p, () => window._starts)));
    // Space with the sound button focused (after a mouse click) must plant, not also toggle sound
    await sleep(2500);
    await board(p, []); await hold(p, 'plant', 0);
    await p.click('#btnMuteHud'); await sleep(100);
    const m0 = await W(p, () => !!(DDO.Game.settings.muted || DDO.Game.urlMute));
    const focusId = await W(p, () => document.activeElement && document.activeElement.id);
    await W(p, () => DDO.debug.world.setCursor(2, 2));
    const d0 = await drops(p);
    await p.keyboard.press('Space'); await sleep(250); await settle(p);
    const m1 = await W(p, () => !!(DDO.Game.settings.muted || DDO.Game.urlMute));
    check('Space after clicking the sound button plants once and does not toggle sound again', (await drops(p)) === d0 + 1 && m0 === m1, 'focus ' + focusId + ' drops +' + ((await drops(p)) - d0) + ' muted ' + m0 + '→' + m1);
    await p.click('#btnMuteHud');
    // pause with the mouse, Space on the focused Resume → resume once
    await p.click('#btnPause'); await sleep(150);
    await p.keyboard.press('Space'); await sleep(200);
    check('Space on the focused Resume button resumes (and does not plant)', (await mode(p)) === 'playing' && (await drops(p)) === d0 + 1);
    // Space on the game over screen after the lock
    await W(p, () => DDO.debug.world.rescues = 0);
    await forceOver(p); await sleep(800);
    const s0 = await W(p, () => window._starts);
    await p.keyboard.press('Space'); await sleep(250);
    check('Space on the focused Play Again restarts exactly once', (await W(p, () => window._starts)) === s0 + 1, 'starts +' + ((await W(p, () => window._starts)) - s0));
    await o.ctx.close();
    // double click on Play: one start, no stray planting
    o = await open('mute=1&seed=7'); p = o.p;
    await p.dblclick('#btnPlay'); await sleep(400);
    check('double click on Play: one start, nothing planted', (await W(p, () => window._starts)) === 1 && (await drops(p)) === 0, 'starts ' + (await W(p, () => window._starts)) + ' drops ' + (await drops(p)));
    await o.ctx.close();
    // double tap on Play (phone): one start, no stray planting
    for (const [nm, vp] of [['phone landscape', { width: 844, height: 390 }], ['phone portrait', { width: 390, height: 844 }], ['iPad', { width: 1024, height: 768 }]]) {
      o = await open('mute=1&seed=7', Object.assign({ viewport: vp, deviceScaleFactor: 2 }, TOUCH)); p = o.p;
      const bb = await p.locator('#btnPlay').boundingBox();
      await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await sleep(90);
      await p.touchscreen.tap(bb.x + bb.width / 2, bb.y + bb.height / 2); await sleep(900);
      check(nm + ': double tap on Play → one start, nothing planted', (await W(p, () => window._starts)) === 1 && (await drops(p)) === 0, 'starts ' + (await W(p, () => window._starts)) + ' drops ' + (await drops(p)));
      // double tap on Pause → stays paused (the 2nd tap must not hit Resume underneath)
      await sleep(2000);
      const pb = await p.locator('#btnPause').boundingBox();
      await p.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2); await sleep(90);
      await p.touchscreen.tap(pb.x + pb.width / 2, pb.y + pb.height / 2); await sleep(300);
      check(nm + ': double tap on Pause leaves the game paused', (await mode(p)) === 'paused', 'mode ' + (await mode(p)));
      await close(o, nm + ' double tap');
    }
  });

  // ================================================================== long bot soak
  await section('bot soak ?speed=16&bot=1&autorestart=1', async () => {
    const o = await open('mute=1&seed=5&autostart=1&bot=1&autorestart=1&speed=16&diff=normal'); const p = o.p;
    const secs = QUICK ? 15 : 60;
    let maxP = 0, maxFx = 0, maxLv = 0, bad = 0, zones = new Set();
    let forced = null;
    for (let i = 0; i < secs; i++) {
      await sleep(1000);
      if (i === Math.floor(secs / 2)) {   // make sure autorestart is exercised: force a full board (no Mo)
        forced = await p.evaluate(async () => { for (let k = 0; k < 400; k++) { const w = DDO.debug.world; if (w.phase === 'aim') { const g = DDO.Game.stats.games; w.rescues = 0; DDO.debug.fill(0); return g; } await new Promise(r => setTimeout(r, 4)); } return DDO.Game.stats.games; });   // wait for a moment the bot is aiming
      }
      const s = await W(p, () => { const s = DDO.debug.getState(); return { p: s.particles, fx: s.fx, lv: s.level, z: s.zone, ok: isFinite(s.score) && s.score >= 0, hops: s.hops.length }; });
      maxP = Math.max(maxP, s.p); maxFx = Math.max(maxFx, s.fx); maxLv = Math.max(maxLv, s.lv); zones.add(s.z); if (!s.ok) bad++;
    }
    const st = await W(p, () => DDO.debug.stats);
    console.log('   soak ' + secs + ' s: games ' + st.games + ', scores ' + st.scores.slice(0, 8).join(',') + ', levels ' + st.levels.slice(0, 8).join(',') + ', max particles ' + maxP + ', max fx ' + maxFx + ', zones ' + [...zones].join(','));
    check('soak: game over → autorestart → playing again', st.games >= 1 && st.games > (forced || 0) && (await mode(p)) === 'playing', 'games ' + st.games + ' mode ' + (await mode(p)));
    check('soak: the bot reaches zone 2 or deeper', maxLv >= 1 || st.levels.some(l => l >= 1), maxLv);
    check('soak: weather particles bounded (≤ 70)', maxP <= 70, maxP);
    check('soak: fx (texts, rings, flyers, apples) bounded (≤ 150)', maxFx <= 150, maxFx);
    check('soak: score always a finite number', bad === 0);
    check('soak: no runtime errors', st.errors.length === 0, st.errors[0]);
    check('soak: bot runs never saved a best score', await W(p, () => !Object.keys(localStorage).some(k => k.startsWith('ddo:best_'))));
    await close(o, 'soak');
  });

  // ================================================================== Windows wrapper (static review)
  await section('app/main.go wrapper review', async () => {
    const go = fs.readFileSync(path.join(ROOT, 'app/main.go'), 'utf8');
    const js = ['storage.js', 'main.js', 'ui.js', 'extras.js'].map(f => fs.readFileSync(path.join(ROOT, 'game/js', f), 'utf8')).join('\n');
    const bound = [...go.matchAll(/w\.Bind\("(\w+)"/g)].map(m => m[1]).sort();
    const used = [...new Set([...js.matchAll(/window\.(dd[A-Z]\w+)/g)].map(m => m[1]))].sort();
    check('Go binds every bridge the game calls', used.length === 5 && used.every(n => bound.includes(n)), 'bound ' + bound.join() + ' used ' + used.join());
    check('server listens on loopback only', /net\.Listen\("tcp", "127\.0\.0\.1:"/.test(go) && !/0\.0\.0\.0/.test(go));
    check('fixed-port fallback then any free port', /127\.0\.0\.1:0/.test(go));
    const myPorts = (go.match(/\[\]string\{([^}]*)\}/) || [, ''])[1].match(/\d+/g) || [];
    const others = [];
    const dg = path.resolve(ROOT, '..');
    for (const d of fs.readdirSync(dg)) {
      const f = path.join(dg, d, 'app/main.go');
      if (d === path.basename(ROOT) || !fs.existsSync(f)) continue;
      const m = fs.readFileSync(f, 'utf8').match(/\[\]string\{([^}]*)\}/); if (m) (m[1].match(/\d+/g) || []).forEach(x => others.push(x + ' ' + d));
    }
    const clash = others.filter(x => myPorts.includes(x.split(' ')[0]));
    check('ports ' + myPorts.join('/') + ' are not used by another daily game', myPorts.length > 0 && clash.length === 0, clash.join(', '));
    check('window title, data folder, mutex are this game', /Title:\s+"Drizzle's Deep Orchard"/.test(go) && /"DrizzlesDeepOrchard"/.test(go) && /DrizzlesDeepOrchard\.SingleInstance/.test(go) && !/hedgehog|pirate|Pip/i.test(go));
    check('storage keys validated before touching the disk (Set/Del)', /func \(s \*store\) Set[\s\S]{0,80}keyRe\.MatchString/.test(go) && /func \(s \*store\) Del[\s\S]{0,80}keyRe\.MatchString/.test(go));
    check('atomic write (tmp + rename)', /\.tmp"/.test(go) && /os\.Rename/.test(go));
    const keyRe = /^[a-zA-Z0-9_\-]{1,64}$/, keys = [...allKeys];
    check('every storage key the game wrote passes the Go key rule (' + keys.length + ' keys)', keys.length > 0 && keys.every(k => keyRe.test(k)), keys.filter(k => !keyRe.test(k)).join());
    check('app mode detected from ?app=1 or the bridge', /params\.get\('app'\) === '1' \|\| typeof window\.ddStoreSet === 'function'/.test(js));
    const md = fs.readFileSync(path.join(ROOT, 'CLAUDE.md'), 'utf8');
    check('project CLAUDE.md documents this game and its ports (' + myPorts[0] + ')', md.includes(myPorts[0]) && !/brick-breaker|Pip the hedgehog/i.test(md), 'CLAUDE.md still describes the hedgehog pirate brick-breaker (port 50013)');
  });

  await browser.close(); srv.close();
  const fail = results.filter(r => !r.ok);
  console.log('\n' + (results.length - fail.length) + ' passed, ' + fail.length + ' failed (of ' + results.length + ')');
  if (fail.length) { console.log('FAILED:\n' + fail.map(f => ' - ' + f.name + (f.detail != null ? ' — ' + f.detail : '')).join('\n')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(2); });
