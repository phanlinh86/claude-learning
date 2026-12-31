// Functional QA suite for Nutmeg's Oasis Orbit (Playwright + Chromium, file:// URL).
// Run from the project folder:  node tests/e2e/functional.js        (≈ 7 min; prints PASS/FAIL per check)
// Sections: menus, focus, inputs, doubletap, scoring, settings, pictures, layout, combo, autopause, text, assets, weather, leaves, soak
// Optional: node tests/e2e/functional.js --only=combo,scoring       (run some sections)
//           --soak=60                                               (seconds of the high-speed bot run)
// Exit code 1 when any check fails. The suite never changes the game; it drives it through the
// test hooks of docs/DESIGN.md §6 (URL params + window.NOO.debug) and real input events.
'use strict';
const { chromium, devices } = require('playwright');
const path = require('path');

const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const ARGS = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/, '').split('=')));
const ONLY = ARGS.only ? ARGS.only.split(',') : null;
const SOAK_S = +(ARGS.soak || 60);

let pass = 0, fail = 0;
const failures = [];
function check(name, ok, detail) {
  if (ok) { pass++; console.log('PASS ' + name); }
  else { fail++; failures.push(name + (detail !== undefined ? ' — ' + fmt(detail) : '')); console.log('FAIL ' + name + (detail !== undefined ? ' — ' + fmt(detail) : '')); }
  return ok;
}
const fmt = d => typeof d === 'string' ? d : JSON.stringify(d);
const sleep = ms => new Promise(r => setTimeout(r, ms));

let browser;
async function open(ctxOpts, query) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, ctxOpts || {}));
  const p = await ctx.newPage();
  p.errs = [];
  p.on('console', m => { if (m.type() === 'error') p.errs.push(m.text()); });
  p.on('pageerror', e => p.errs.push(String(e)));
  if (query !== undefined) await load(p, query);
  return p;
}
async function load(p, query) {
  await p.goto(GAME + (query ? '?' + query : ''));
  await p.waitForFunction(() => window.NOO && NOO.debug && NOO.debug.mode && NOO.debug.mode !== 'boot', null, { timeout: 15000 });
  await instrument(p);
}
// count calls of Game.flap / Game.startGame: the world's 50 ms flap cooldown would hide double inputs
async function instrument(p) {
  await p.evaluate(() => {
    const G = NOO.Game; if (G._qa) return; G._qa = true;
    G._flapCalls = 0; G._startCalls = 0;
    const f = G.flap, s = G.startGame;
    G.flap = function () { G._flapCalls++; return f.apply(this, arguments); };
    G.startGame = function () { G._startCalls++; return s.apply(this, arguments); };
  });
}
const mode = p => p.evaluate(() => NOO.debug.mode);
const waitMode = (p, m, t) => p.waitForFunction(m => NOO.debug.mode === m, m, { timeout: t || 8000 }).then(() => true, () => false);
const counts = p => p.evaluate(() => ({ calls: NOO.Game._flapCalls, flaps: NOO.debug.world.stats.flaps, starts: NOO.Game._startCalls, mode: NOO.debug.mode, phase: NOO.debug.world.phase }));
const current = p => p.evaluate(() => NOO.UI.current);
// keep Nutmeg floating still in an empty oasis (no gravity, no obstacles)
const calm = p => p.evaluate(() => {
  const w = NOO.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.leaves.length = 0;
  w.cfg.gravity = 0; w.pup.vy = 0; w.pup.y = 250; w.pup.prevY = 250; w.pup.hurtT = 0; w.batteries = 3;
});
const repose = p => p.evaluate(() => { const w = NOO.debug.world; w.pup.vy = 0; w.pup.y = 250; w.batteries = 3; w.pup.hurtT = 0; });
async function startPlaying(p, query) {
  await load(p, 'mute=1&seed=7&autostart=1' + (query ? '&' + query : ''));
  await waitMode(p, 'ready');
  await p.evaluate(() => NOO.debug.flap());
  await waitMode(p, 'playing');
  await calm(p);
}
// the real path to game over: last battery lost on the counter → down → over
async function forceOver(p) {
  await p.evaluate(() => {
    const w = NOO.debug.world; w.cfg.gravity = 1250; w.noSpawn = true; w.obstacles.length = 0;
    w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 470 - 28 - 1; w.pup.vy = 400;
  });
  return waitMode(p, 'over', 15000);
}
async function section(name, fn) {
  if (ONLY && !ONLY.includes(name)) return;
  console.log('\n== ' + name);
  const t0 = Date.now();
  try { await fn(); } catch (e) { check(name + ': section ran without a test crash', false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
  console.log('   (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)');
}

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });

  // ------------------------------------------------------------------ boot + menus
  await section('menus', async () => {
    const p = await open({}, 'mute=1&seed=7');
    check('boot: mode is title', await mode(p) === 'title');
    check('boot: title screen shown', await current(p) === 'scrTitle');
    await sleep(3000);
    const demo = await p.evaluate(() => ({ phase: NOO.debug.world.phase, bot: !!NOO.Game.bot, t: NOO.debug.world.t }));
    check('title: bot demo is flying', demo.phase === 'playing' && demo.bot && demo.t > 0.5, demo);
    // Assets.loadAll() calls renderer.prewarm(1) when the late zone art arrives; that can run before the first resize()
    const early = await p.evaluate(() => { try { const R = new NOO.Renderer(document.createElement('canvas')); R._layer('room_wall', 1200, 540); return 'ok'; } catch (e) { return String(e); } });
    check('renderer: prewarm/_layer safe before the first resize (boot race)', early === 'ok', early);
    check('title: HUD hidden', await p.evaluate(() => document.getElementById('hud').classList.contains('hidden')));

    for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
      await p.click(btn); await sleep(150);
      check(`title → ${scr} opens`, await current(p) === scr && await p.isVisible('#' + scr));
      await p.click(`#${scr} .btn-back`); await sleep(150);
      check(`${scr} → Back returns to title`, await current(p) === 'scrTitle' && !(await p.isVisible('#' + scr)));
      await p.click(btn); await sleep(150);
      await p.keyboard.press('Escape'); await sleep(150);
      check(`${scr}: Esc closes it`, await current(p) === 'scrTitle');
    }
    check('menus: title bot demo still running', await mode(p) === 'title');

    // Play → ready; pause from ready
    await p.click('#btnPlay'); await sleep(200);
    check('Play button → ready (Get Ready hover)', await mode(p) === 'ready' && await p.evaluate(() => NOO.debug.world.phase) === 'ready');
    check('Play: HUD visible', await p.isVisible('#btnPause') && await p.isVisible('#btnMuteHud'));
    await p.keyboard.press('Escape'); await sleep(150);
    check('Esc in ready → paused', await mode(p) === 'paused' && await current(p) === 'scrPause');
    await p.keyboard.press('Escape'); await sleep(150);
    check('Esc in pause → back to ready', await mode(p) === 'ready' && await current(p) === null);

    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    check('Space → playing', await mode(p) === 'playing');
    await p.keyboard.press('Escape'); await sleep(150);
    const t1 = await p.evaluate(() => NOO.debug.world.t);
    await sleep(500);
    const t2 = await p.evaluate(() => NOO.debug.world.t);
    check('Esc → paused, world frozen', await mode(p) === 'paused' && t1 === t2, { t1, t2 });
    check('pause: HUD hidden while the menu is up', await p.evaluate(() => document.getElementById('hud').classList.contains('hidden')));
    await p.keyboard.press('Escape'); await sleep(150);
    check('Esc again → resumed (playing)', await mode(p) === 'playing');
    await p.keyboard.press('KeyP'); await sleep(150);
    check('P → paused', await mode(p) === 'paused');
    await p.keyboard.press('KeyP'); await sleep(150);
    check('P again → resumed', await mode(p) === 'playing');
    await p.click('#btnPause'); await sleep(150);
    check('HUD pause button → paused', await mode(p) === 'paused');
    await p.click('#btnResume'); await sleep(150);
    check('Resume button → playing', await mode(p) === 'playing');

    await p.click('#btnPause'); await sleep(100);
    await p.click('#btnPauseSettings'); await sleep(150);
    check('pause → Settings opens', await current(p) === 'scrSettings' && await mode(p) === 'paused');
    await p.keyboard.press('Escape'); await sleep(150);
    check('Settings (from pause) Esc → back to pause menu', await current(p) === 'scrPause' && await mode(p) === 'paused');
    await p.click('#btnPauseSettings'); await sleep(150);
    await p.click('#scrSettings .btn-back'); await sleep(150);
    check('Settings (from pause) Done → back to pause menu', await current(p) === 'scrPause');
    const id0 = await p.evaluate(() => NOO.debug.world.seed + ':' + NOO.debug.world.t.toFixed(3));
    await p.click('#btnRestart'); await sleep(150);
    check('pause → Restart → fresh run in ready', await mode(p) === 'ready' && await p.evaluate(() => NOO.debug.world.t) === 0, id0);
    await p.keyboard.press('Escape'); await sleep(100);
    await p.click('#btnPauseMenu'); await sleep(200);
    check('pause → Main Menu → title', await mode(p) === 'title' && await current(p) === 'scrTitle');

    // game over screen
    await p.click('#btnPlay'); await sleep(100);
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    check('game over reached', await forceOver(p));
    check('game over screen shown', await current(p) === 'scrOver' && await p.isVisible('#scrOver'));
    const ot = await p.textContent('#scrOver .over-title');
    check('game over title fits the oasis story (no forest/fairy/factory words from the forks)', !/gem|fairy|fairies|forest|ziggy|wood|kitchen|factory|fox/i.test(ot) && /Nutmeg/.test(ot), ot);
    await sleep(800);
    await p.click('#btnOverMenu'); await sleep(200);
    check('game over → Menu → title', await mode(p) === 'title');
    await p.click('#btnPlay'); await sleep(100);
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await forceOver(p); await sleep(800);
    await p.click('#btnAgain'); await sleep(200);
    check('game over → Play Again → ready', await mode(p) === 'ready');
    check('menus: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ keyboard focus / restart lock
  await section('focus', async () => {
    const p = await open({}, 'mute=1&seed=7');
    await sleep(300);
    check('title: Play button has keyboard focus', await p.evaluate(() => document.activeElement && document.activeElement.id) === 'btnPlay');
    await p.keyboard.press('Space'); await sleep(250);
    let c = await counts(p);
    check('Space on focused Play: starts exactly once, no puff', c.starts === 1 && c.mode === 'ready' && c.phase === 'ready' && c.flaps === 0, c);
    check('after start the focus left the menu button', await p.evaluate(() => !document.activeElement || document.activeElement === document.body));
    await p.keyboard.press('Escape'); await sleep(100); await p.click('#btnPauseMenu'); await sleep(300);
    await p.evaluate(() => { NOO.Game._startCalls = 0; });
    await p.keyboard.press('Enter'); await sleep(250);
    c = await counts(p);
    check('Enter on focused Play: starts exactly once, no puff', c.starts === 1 && c.mode === 'ready' && c.phase === 'ready' && c.flaps === 0, c);
    await p.keyboard.press('Escape'); await sleep(100); await p.click('#btnPauseMenu'); await sleep(300);
    await p.focus('#btnHow');
    await p.evaluate(() => { NOO.Game._startCalls = 0; });
    await p.keyboard.press('Enter'); await sleep(200);
    check('Enter on focused How to Play opens it (no game start)', await current(p) === 'scrHow' && (await counts(p)).starts === 0);
    await p.keyboard.press('Escape'); await sleep(100);
    await p.focus('#btnSettings');
    await p.keyboard.press('Space'); await sleep(200);
    check('Space on focused Settings opens it (no game start)', await current(p) === 'scrSettings' && (await counts(p)).starts === 0);
    await p.keyboard.press('Escape'); await sleep(100);

    // restart lock on game over
    await p.keyboard.press('Enter'); await sleep(100);
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await p.evaluate(() => NOO.debug.setSpeed(1));
    await p.evaluate(() => {
      const w = NOO.debug.world; w.cfg.gravity = 1250; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 441; w.pup.vy = 400;
      // react the instant the Game Over screen appears
      window._overSeen = 0; const id = setInterval(() => { if (NOO.debug.mode === 'over') { window._overSeen = performance.now(); clearInterval(id); } }, 1);
    });
    await waitMode(p, 'over', 15000);
    await p.evaluate(() => { NOO.Game._startCalls = 0; });
    for (const k of ['Enter', 'Space', 'Enter', 'Space']) { await p.keyboard.press(k); await sleep(40); }
    await p.click('#btnAgain');
    const lock = await p.evaluate(() => ({ m: NOO.debug.mode, s: NOO.Game._startCalls, dt: performance.now() - window._overSeen }));
    check('restart lock: Enter/Space/click within 0.7 s do not restart', lock.m === 'over' && lock.s === 0 && lock.dt < 700, lock);
    await sleep(600);
    check('game over: Play Again has focus', await p.evaluate(() => document.activeElement && document.activeElement.id) === 'btnAgain');
    await p.keyboard.press('Space'); await sleep(250);
    c = await counts(p);
    check('Space on focused Play Again after 0.7 s: restarts exactly once, no puff', c.starts === 1 && c.mode === 'ready' && c.phase === 'ready' && c.flaps === 0, c);
    // Enter path
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await forceOver(p); await sleep(800);
    await p.evaluate(() => { NOO.Game._startCalls = 0; });
    await p.keyboard.press('Enter'); await sleep(250);
    c = await counts(p);
    check('Enter on focused Play Again: restarts exactly once, no puff', c.starts === 1 && c.mode === 'ready' && c.flaps === 0, c);
    // Menu button focused on game over: Enter activates Menu (not Play Again)
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await forceOver(p); await sleep(800);
    await p.focus('#btnOverMenu');
    await p.evaluate(() => { NOO.Game._startCalls = 0; });
    await p.keyboard.press('Enter'); await sleep(250);
    check('Enter on focused Menu (game over) → title, no restart', await mode(p) === 'title' && (await counts(p)).starts === 0);
    // HUD button focused by a mouse click must not eat or double Space
    await p.keyboard.press('Enter'); await sleep(100);
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    const m0 = await p.evaluate(() => NOO.Audio.muted);
    await p.click('#btnMuteHud'); await sleep(100);
    const m1 = await p.evaluate(() => NOO.Audio.muted);
    let c0 = await counts(p);
    await p.keyboard.press('Space'); await sleep(150);
    let c1 = await counts(p);
    const m2 = await p.evaluate(() => NOO.Audio.muted);
    check('HUD mute focused by click, then Space: one puff, mute not toggled again', m1 !== m0 && m2 === m1 && c1.calls - c0.calls === 1 && c1.flaps - c0.flaps === 1, { m0, m1, m2, c0, c1 });
    await p.click('#btnMuteHud');
    check('focus: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ every input puffs exactly once
  await section('inputs', async () => {
    const p = await open({}, undefined);
    await load(p, 'mute=1&seed=7&autostart=1');
    await waitMode(p, 'ready');
    await p.keyboard.press('Space'); await sleep(120);
    let c = await counts(p);
    check('desktop: first Space starts and puffs once', c.mode === 'playing' && c.calls === 1 && c.flaps === 1, c);
    await calm(p);
    const one = async (name, act) => {
      await repose(p); await sleep(250);
      const a = await counts(p); await act(); await sleep(120); const b = await counts(p);
      check(`desktop: ${name} puffs exactly once`, b.calls - a.calls === 1 && b.flaps - a.flaps === 1, { calls: b.calls - a.calls, flaps: b.flaps - a.flaps });
    };
    await one('Space', () => p.keyboard.press('Space'));
    await one('ArrowUp', () => p.keyboard.press('ArrowUp'));
    await one('W', () => p.keyboard.press('KeyW'));
    await one('Enter', () => p.keyboard.press('Enter'));
    await one('mouse click', () => p.mouse.click(640, 420));
    await one('mouse click (upper screen)', () => p.mouse.click(300, 150));
    await repose(p); await sleep(250);
    let a = await counts(p);
    await p.keyboard.down('Space'); for (let i = 0; i < 6; i++) { await sleep(60); await p.keyboard.down('Space'); } await p.keyboard.up('Space');
    await sleep(100); let b = await counts(p);
    check('desktop: holding Space (auto-repeat) puffs once', b.calls - a.calls === 1 && b.flaps - a.flaps === 1, { calls: b.calls - a.calls });
    await repose(p); await sleep(250);
    a = await counts(p);
    await p.keyboard.down('ArrowUp'); for (let i = 0; i < 6; i++) { await sleep(60); await p.keyboard.down('ArrowUp'); } await p.keyboard.up('ArrowUp');
    await sleep(100); b = await counts(p);
    check('desktop: holding ArrowUp puffs once', b.calls - a.calls === 1, { calls: b.calls - a.calls });
    await repose(p); await sleep(250);
    a = await counts(p); await p.mouse.click(640, 420, { button: 'right' }); await sleep(120); b = await counts(p);
    check('desktop: right click does not puff', b.flaps === a.flaps);
    a = await counts(p); await p.click('#btnMuteHud'); await sleep(120); b = await counts(p);
    check('desktop: clicking HUD mute does not puff', b.calls === a.calls && b.flaps === a.flaps, { a, b });
    await p.click('#btnMuteHud'); await sleep(100);
    a = await counts(p); await p.click('#btnPause'); await sleep(120); b = await counts(p);
    check('desktop: clicking HUD pause does not puff', b.calls === a.calls && b.mode === 'paused', { a, b });
    await p.click('#btnResume'); await sleep(150);
    a = await counts(p); await p.keyboard.press('KeyM'); await sleep(100); b = await counts(p);
    check('desktop: M does not puff', b.calls === a.calls);
    await p.keyboard.press('KeyM');
    check('inputs desktop: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();

    for (const dev of ['iPhone 13 landscape', 'iPad Pro 11 landscape']) {
      const t = await open({ ...devices[dev] }, undefined);
      await load(t, 'mute=1&seed=3&autostart=1');
      await waitMode(t, 'ready');
      check(`${dev}: touch device detected`, await t.evaluate(() => NOO.Game.isTouch && document.body.classList.contains('touch')));
      const vp = t.viewportSize();
      await t.touchscreen.tap(vp.width * 0.5, vp.height * 0.6); await sleep(150);
      c = await counts(t);
      check(`${dev}: first tap starts and puffs once`, c.mode === 'playing' && c.calls === 1 && c.flaps === 1, c);
      await calm(t);
      for (const [x, y] of [[0.3, 0.5], [0.8, 0.8], [0.5, 0.2]]) {
        await repose(t); await sleep(250);
        a = await counts(t); await t.touchscreen.tap(vp.width * x, vp.height * y); await sleep(150); b = await counts(t);
        check(`${dev}: tap at (${x},${y}) puffs exactly once`, b.calls - a.calls === 1 && b.flaps - a.flaps === 1, { calls: b.calls - a.calls, flaps: b.flaps - a.flaps });
      }
      const center = async sel => { const r = await t.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      await repose(t); await sleep(250);
      a = await counts(t); const mu0 = await t.evaluate(() => NOO.Audio.muted);
      await t.touchscreen.tap(...await center('#btnMuteHud')); await sleep(200);
      b = await counts(t); const mu1 = await t.evaluate(() => NOO.Audio.muted);
      check(`${dev}: tapping HUD mute toggles once, never puffs`, b.calls === a.calls && mu1 !== mu0, { a, b, mu0, mu1 });
      await sleep(700);
      await t.touchscreen.tap(...await center('#btnMuteHud')); await sleep(700);
      check(`${dev}: second mute tap toggles back`, await t.evaluate(() => NOO.Audio.muted) === mu0);
      a = await counts(t); await t.touchscreen.tap(...await center('#btnPause')); await sleep(250); b = await counts(t);
      check(`${dev}: tapping HUD pause pauses, never puffs`, b.calls === a.calls && b.mode === 'paused', { a, b });
      await sleep(700);
      check(`${dev}: pause menu stays open after the tap (no ghost click)`, await mode(t) === 'paused' && await current(t) === 'scrPause');
      await t.touchscreen.tap(...await center('#btnResume')); await sleep(250);
      check(`${dev}: tap Resume → playing`, await mode(t) === 'playing');
      check(`${dev}: zero console errors`, t.errs.length === 0, t.errs);
      await t.context().close();
    }
  });

  // ------------------------------------------------------------------ touch double-trigger: Play / Play Again tapped twice
  await section('doubletap', async () => {
    const t = await open({ ...devices['iPhone 13 landscape'] }, 'mute=1&seed=3');
    await sleep(400);
    const center = async sel => { const r = await t.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
    const [px, py] = await center('#btnPlay');
    await t.touchscreen.tap(px, py); await sleep(250);
    let c = await counts(t);
    check('touch: one tap on Play → ready, started once, no puff (no ghost click)', c.starts === 1 && c.mode === 'ready' && c.calls === 0, c);
    await t.evaluate(() => NOO.debug.toTitle ? NOO.debug.toTitle() : NOO.Game.toTitle()); await sleep(300);
    await t.evaluate(() => { NOO.Game._startCalls = 0; NOO.Game._flapCalls = 0; });
    await t.touchscreen.tap(px, py); await sleep(60); await t.touchscreen.tap(px, py); await sleep(300);
    c = await counts(t);
    check('touch: double tap on Play → started exactly once (2nd tap may only puff once)', c.starts === 1 && c.calls <= 1 && (c.mode === 'ready' || c.mode === 'playing'), c);
    if (c.mode === 'ready') { await t.evaluate(() => NOO.debug.flap()); await waitMode(t, 'playing'); }
    await calm(t);
    await forceOver(t);
    await t.evaluate(() => { NOO.Game._startCalls = 0; });
    const [ax, ay] = await center('#btnAgain');
    await t.touchscreen.tap(ax, ay); await sleep(40); await t.touchscreen.tap(ax, ay); await sleep(100);
    c = await counts(t);
    check('touch: taps on Play Again within the 0.7 s lock do nothing', c.starts === 0 && c.mode === 'over', c);
    await sleep(800);
    await t.touchscreen.tap(ax, ay); await sleep(50); await t.touchscreen.tap(ax, ay); await sleep(300);
    c = await counts(t);
    check('touch: double tap on Play Again after the lock → restarted exactly once', c.starts === 1 && (c.mode === 'ready' || c.mode === 'playing'), c);
    check('doubletap: zero console errors', t.errs.length === 0, t.errs);
    await t.context().close();
  });

  // ------------------------------------------------------------------ scoring rules
  await section('scoring', async () => {
    const p = await open({}, undefined);
    await startPlaying(p);
    let r = await p.evaluate(() => {
      const w = NOO.debug.world, s0 = w.score, l0 = w.leafCount;
      w.addLeaf(w.pup.x + 4, w.pup.y, 'long'); w.update(1 / 120);
      return { ds: w.score - s0, dl: w.leafCount - l0, left: w.leaves.length };
    });
    check('leaf: +1 score, +1 leaf, leaf removed', r.ds === 1 && r.dl === 1 && r.left === 0, r);
    r = await p.evaluate(() => {
      const w = NOO.debug.world, s0 = w.score, p0 = w.passed;
      w.spawn('stack', { x: w.pup.x - 200, pieces: ['stump'] }); w.update(1 / 120);
      const a = { ds: w.score - s0, dp: w.passed - p0 };
      w.update(1 / 120); a.ds2 = w.score - s0;
      w.obstacles.length = 0; return a;
    });
    check('pass: +1 score once per obstacle', r.ds === 1 && r.dp === 1 && r.ds2 === 1, r);
    r = await p.evaluate(() => {
      const w = NOO.debug.world; w.pup.y = 184; w.pup.vy = 0;
      const b0 = w.batteries, s0 = w.score;
      w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true, sprite: 'lantern' });
      w.update(1 / 120);
      const evs = w.events.filter(e => e.type === 'bump');
      const out = { lost: b0 - w.batteries, hurtT: w.pup.hurtT, H: w.cfg.hurtTime, state: w.pup.state, bumps: evs.length, ds: w.score - s0 };
      // stay inside the obstacle for a whole second: still only one battery
      for (let i = 0; i < 120; i++) { w.pup.y = 184; w.pup.x = 260; w.obstacles[0].x = 290; w.update(1 / 120); }
      out.lostAfter1s = b0 - w.batteries;
      w.obstacles.length = 0; w.pup.vy = 0; w.pup.y = 250;
      let n = 0; while (w.pup.hurtT > 0 && n < 1000) { w.pup.y = 250; w.update(1 / 120); n++; }
      out.blink = 1 + (n / 120);   // 1 s already elapsed above
      out.stateAfter = w.pup.state;
      return out;
    });
    check('bump: costs exactly one battery', r.lost === 1 && r.bumps === 1, r);
    check('bump: safe blink of cfg.hurtTime (1.5 s; 2.5 s on Easy), state hurt', Math.abs(r.hurtT - r.H) < 0.02 && r.state === 'hurt', r);
    check('bump: overlapping during the blink never costs again', r.lostAfter1s === 1, r);
    check('bump: blink ends ≈hurtTime after the bump', r.blink > r.H - 0.05 && r.blink < r.H + 0.1 && r.stateAfter === 'fly', r);
    check('bump: no score change', r.ds === 0, r);
    r = await p.evaluate(() => {
      const w = NOO.debug.world; w.batteries = 3; w.pup.hurtT = 0;
      w.pup.y = 470 - 28 + 2; w.pup.vy = 300; w.update(1 / 120);
      const ev = w.events.filter(e => e.type === 'counter');
      const out = { lost: 3 - w.batteries, vy: w.pup.vy, cost: ev.length && ev[ev.length - 1].cost, y: w.pup.y };
      w.pup.y = 470 - 28 + 2; w.pup.vy = 300; w.update(1 / 120);
      out.lostDuringBlink = 3 - w.batteries; out.bounce2 = w.pup.vy < 0;
      w.pup.y = 250; w.pup.vy = 0;
      return out;
    });
    check('counter bump: one battery, bounce up', r.lost === 1 && r.cost === true && r.vy < 0, r);
    check('counter during blink: bounce, no cost', r.lostDuringBlink === 1 && r.bounce2, r);
    r = await p.evaluate(() => {
      const w = NOO.debug.world, N = w.cfg.leavesPerBattery, M = w.maxBatteries; w.batteries = M - 1; w.leafCount = N - 1; w.pup.hurtT = 0;
      w.addLeaf(w.pup.x, w.pup.y); w.update(1 / 120);
      const a = { N, M, b15: w.batteries - (M - 3), ev: w.events.some(e => e.type === 'battery') };
      w.leafCount = 2 * N - 1; w.addLeaf(w.pup.x, w.pup.y); w.update(1 / 120); a.full30 = w.batteries - (M - 3);
      w.batteries = 1; w.leafCount = N; w.addLeaf(w.pup.x, w.pup.y); w.update(1 / 120); a.b16 = w.batteries;
      w.batteries = 3; return a;
    });
    check('battery back on every cfg.leavesPerBattery-th leaf', r.b15 === 3 && r.ev, r);
    check('battery stays at max (full)', r.full30 === 3, r);
    check('no battery on a non-multiple', r.b16 === 1, r);
    await sleep(300);
    const hudLeft = await p.evaluate(() => NOO.debug.world.batteries);
    check('battery count restored for the next checks', hudLeft === 3);

    // weather level change: +5 for a clean level, soft weather crossfade (DESIGN §5, FADE_T 1.2 s), banner = level name
    const PAL = JSON.parse(require('fs').readFileSync(path.resolve(__dirname, '../../game/assets/default/levels/palette.json'), 'utf8'));
    const NAMES = ['dune', 'mesa', 'ring', 'night'].map(z => PAL[z] && PAL[z].title);
    const RNAMES = await p.evaluate(() => NOO.Renderer.ZONE_INFO.map(z => z.name));
    check('level names: renderer ZONE_INFO matches palette.json titles (Honey Dune Planet, Rosy Rock Planet, Ringed Sand Planet, Twin-Moon Planet)', JSON.stringify(RNAMES) === JSON.stringify(['Honey Dune Planet', 'Rosy Rock Planet', 'Ringed Sand Planet', 'Twin-Moon Planet']) && JSON.stringify(NAMES) === JSON.stringify(RNAMES), { NAMES, RNAMES });
    const lv = await p.evaluate(() => { const w = NOO.debug.world; w.levelBumps = 0; const s = w.score; w.levelT = w.levelLen - 0.05; return s; });
    await p.waitForFunction(() => NOO.debug.world.level === 1, null, { timeout: 3000 });
    let turn = await p.evaluate(() => { const v = NOO.Game.renderer.vis; return { prev: v.prev, cur: v.cur, k: v.k }; });
    await sleep(150);
    r = await p.evaluate(() => { const w = NOO.debug.world, R = NOO.Game.renderer; return { level: w.level, zone: w.zone, score: w.score, banner: R.banner && R.banner.text, sub: R.banner && R.banner.sub, vis: R.vis.cur, k: R.vis.k, prev: R.vis.prev, wx: NOO.debug.weather.zone, len: w.levelLen, txt: R.texts.map(t => t.text) }; });
    check('level change after levelLen (60 s)', r.level === 1 && r.zone === 1 && r.len === 60, r);
    check('clean level: +5 bonus and "No bumps! +5" text', r.score === lv + 5 && r.txt.includes('No bumps! +5'), { before: lv, r });
    check('level change: banner shows the weather name "Rosy Rock Planet" (no chapter/factory words)', r.banner === 'Rosy Rock Planet' && !/chapter|paint|factory/i.test(r.sub || ''), r);
    check('level change: weather crossfade running (prev dune → mesa, 0 < k < 1)', turn.prev === 0 && turn.cur === 1 && turn.k < 1 && r.prev === 0 && r.k > turn.k && r.k < 1, { turn, r });
    check('level change: renderer + weather switch to mesa', r.vis === 1 && r.wx === 1, r);
    await p.waitForFunction(() => NOO.Game.renderer.vis.k === 1, null, { timeout: 5000 }).catch(() => {});
    r = await p.evaluate(() => { const v = NOO.Game.renderer.vis, b = NOO.Game.renderer.banner; return { prev: v.prev, k: v.k, bt: b && b.t }; });
    check('crossfade completes (vis.k reaches 1, prev cleared) ≈1.2 s after the change', r.k === 1 && r.prev === -1 && r.bt > 1.0 && r.bt < 1.7, r);
    await p.waitForFunction(() => !NOO.Game.renderer.banner, null, { timeout: 5000 }).catch(() => {});
    check('weather banner gone after ~2.4 s', await p.evaluate(() => NOO.Game.renderer.banner === null));
    const lv2 = await p.evaluate(() => { const w = NOO.debug.world; w.levelBumps = 1; const s = w.score; w.levelT = w.levelLen - 0.05; return s; });
    await sleep(400);
    r = await p.evaluate(() => ({ level: NOO.debug.world.level, score: NOO.debug.world.score, banner: NOO.Game.renderer.banner && NOO.Game.renderer.banner.text, sub: NOO.Game.renderer.banner && NOO.Game.renderer.banner.sub }));
    check('level with a bump: no bonus, banner "Ringed Sand Planet"', r.level === 2 && r.score === lv2 && r.banner === 'Ringed Sand Planet', { lv2, r });
    await p.evaluate(() => NOO.debug.gotoLevel(3));
    await sleep(1200);
    r = await p.evaluate(() => { const w = NOO.debug.world; return { zone: w.zone, dark: w.darkness, vis: NOO.Game.renderer.vis.cur, wx: NOO.debug.weather.zone, banner: NOO.Game.renderer.banner && NOO.Game.renderer.banner.text, sub: NOO.Game.renderer.banner && NOO.Game.renderer.banner.sub }; });
    check('gotoLevel(3): "Twin-Moon Planet" night, dusk already deepening (darkness > 0.35 at 1.2 s; 0.62 from ≈12 s)', r.zone === 3 && r.dark > 0.35 && r.vis === 3 && r.wx === 3 && r.banner === 'Twin-Moon Planet', r);
    await p.evaluate(() => { NOO.debug.world.levelT = 40; });
    await sleep(200);
    r = await p.evaluate(() => NOO.debug.world.darkness);
    check('deep night: darkness ≈ 0.62', Math.abs(r - 0.62) < 0.01, r);
    await p.evaluate(() => NOO.debug.gotoLevel(4));
    await sleep(300);
    r = await p.evaluate(() => ({ zone: NOO.debug.world.zone, loop: NOO.debug.world.loop, dark: NOO.debug.world.darkness, banner: NOO.Game.renderer.banner }));
    check('after the night: round 2 dune, light again, banner "Honey Dune Planet" + "Round 2"', r.zone === 0 && r.loop === 1 && r.dark < 0.05 && r.banner && r.banner.text === 'Honey Dune Planet' && /Round 2/.test(r.banner.sub), r);

    // 0 batteries → down → over
    await p.evaluate(() => NOO.debug.gotoLevel(0));
    await calm(p);
    r = await p.evaluate(() => {
      const w = NOO.debug.world; w.cfg.gravity = 1250; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 184; w.score = 57;
      w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true }); w.update(1 / 120);
      return { phase: w.phase, b: w.batteries, ev: w.events.map(e => e.type) };
    });
    check('last battery → phase down', r.phase === 'down' && r.b === 0 && r.ev.includes('down'), r);
    await sleep(150);
    const flapDown = await p.evaluate(() => { const a = NOO.debug.world.stats.flaps; NOO.debug.flap(); return NOO.debug.world.stats.flaps - a; });
    check('no puffing while powered down', flapDown === 0);
    check('down → game over screen', await waitMode(p, 'over', 10000) && await current(p) === 'scrOver');
    r = await p.evaluate(() => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, medal: document.getElementById('medal').className, name: document.getElementById('medalName').textContent, stats: document.getElementById('overStats').textContent }));
    check('game over shows score, best, silver medal for 57', r.score === '57' && /^\d+$/.test(r.best) && r.medal.includes('silver') && /Silver/.test(r.name) && /Reached/.test(r.stats), r);
    check('scoring: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();

    // medal thresholds
    const q = await open({}, 'mute=1&seed=1');
    const med = await q.evaluate(() => [0, 19, 20, 49, 50, 99, 100, 179, 180].map(s => { NOO.UI.showGameOver({ score: s, best: s, newBest: false, leaves: 0, passed: 0, bumps: 0, clean: 0, reached: 'x' }); return document.getElementById('medal').className.replace('medal ', ''); }));
    check('medals: none<20, bronze 20, silver 50, gold 100, platinum 180', JSON.stringify(med) === JSON.stringify(['none', 'none', 'bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'platinum']), med);
    await q.context().close();
  });

  // ------------------------------------------------------------------ settings + best score persistence
  await section('settings', async () => {
    const p = await open({}, 'seed=7');
    const ls = () => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('noo:')).map(k => [k, localStorage.getItem(k)])));
    check('first run: Easy, sound + music on', JSON.stringify(await p.evaluate(() => NOO.Game.settings)) === JSON.stringify({ sfx: true, music: true, muted: false, difficulty: 'easy' }));
    await p.click('#btnSettings'); await sleep(200);
    await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)');
    await p.click('#setDifficulty button[data-v=hard]'); await sleep(100);
    check('settings UI: hard is highlighted', await p.evaluate(() => document.querySelector('#setDifficulty .on').dataset.v) === 'hard');
    await p.reload(); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    let s = await p.evaluate(() => NOO.Game.settings);
    check('settings persist across reload (sfx off, music off, hard)', s.sfx === false && s.music === false && s.difficulty === 'hard', s);
    await p.click('#btnSettings'); await sleep(200);
    check('settings UI reflects saved values after reload', await p.evaluate(() => !document.getElementById('setSfx').checked && !document.getElementById('setMusic').checked && document.querySelector('#setDifficulty .on').dataset.v === 'hard'));
    await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)'); await p.click('#setDifficulty button[data-v=easy]');
    await p.keyboard.press('Escape');
    await p.keyboard.press('KeyM'); await sleep(100);
    check('M mutes and saves', await p.evaluate(() => NOO.Game.settings.muted && NOO.Audio.muted) && JSON.parse((await ls())['noo:settings']).muted === true);
    await p.reload(); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    check('mute persists across reload', await p.evaluate(() => NOO.Game.settings.muted && NOO.Audio.muted));
    await p.keyboard.press('KeyM'); await sleep(100);
    check('M again unmutes and saves', await p.evaluate(() => !NOO.Game.settings.muted && !NOO.Audio.muted) && JSON.parse((await ls())['noo:settings']).muted === false);
    // ?mute=1 never written
    await p.goto(GAME + '?mute=1&seed=7'); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    check('?mute=1 mutes audio', await p.evaluate(() => NOO.Audio.muted && NOO.Game.urlMute));
    await p.click('#btnSettings'); await sleep(150); await p.click('#setDifficulty button[data-v=normal]'); await p.click('#setDifficulty button[data-v=easy]'); await p.keyboard.press('Escape');
    check('?mute=1 is not saved into settings', JSON.parse((await ls())['noo:settings']).muted === false);
    await p.keyboard.press('KeyM'); await sleep(100);
    check('?mute=1 then M: sound on, nothing muted saved', await p.evaluate(() => !NOO.Audio.muted) && JSON.parse((await ls())['noo:settings']).muted === false);
    await p.goto(GAME + '?seed=7'); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    check('after a ?mute=1 visit a normal load is not muted', await p.evaluate(() => !NOO.Audio.muted));
    // volume (extras.js): noo:volume, survives a reload, the − / + buttons step by 10 %
    await p.click('#btnSettings'); await sleep(200);
    check('Settings has a Volume row (default 100 %)', await p.isVisible('#setVolume') && await p.textContent('#setVolumeVal') === '100%');
    await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]'); await sleep(100);
    check('Volume − three times → 70 %, saved as noo:volume 0.70', await p.textContent('#setVolumeVal') === '70%' && (await ls())['noo:volume'] === '0.70', await ls());
    await p.evaluate(() => { const r = document.getElementById('setVolume'); r.value = 35; r.dispatchEvent(new Event('input', { bubbles: true })); });
    check('Volume slider → 35 % (snapped to 5) saved', (await ls())['noo:volume'] === '0.35');
    await p.reload(); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    await p.click('#btnSettings'); await sleep(200);
    check('Volume persists across reload (35 %)', await p.textContent('#setVolumeVal') === '35%' && await p.evaluate(() => Math.abs(DailyExtras.volume() - 0.35) < 1e-6));
    const vplay = await p.evaluate(() => { NOO.Audio.unlock(); return NOO.Audio.volume != null ? NOO.Audio.volume : (NOO.Audio.opts && NOO.Audio.opts.volume); });
    check('saved volume applied to NOO.Audio', vplay != null && Math.abs(vplay - 0.35) < 1e-6, vplay);
    await p.evaluate(() => DailyExtras.setVolume(1)); await p.keyboard.press('Escape');
    // test flags never written into settings
    const before = (await ls())['noo:settings'];
    for (const qy of ['diff=hard', 'speed=4', 'mute=1&diff=normal', 'level=2&bot=1']) {
      await p.goto(GAME + '?' + qy + '&autostart=1'); await p.waitForFunction(() => NOO.debug && NOO.debug.mode !== 'boot');
      await sleep(300);
      await p.evaluate(() => { NOO.Game.pause && NOO.Game.pause(); NOO.Game.setSetting('sfx', true); });   // any real save while a flag is on
      const st = JSON.parse((await ls())['noo:settings']);
      check(`?${qy}: flags not saved (difficulty/muted unchanged)`, st.difficulty === JSON.parse(before).difficulty && st.muted === JSON.parse(before).muted && !('speed' in st) && !('bot' in st) && !('level' in st), st);
    }
    await p.goto(GAME + '?seed=7'); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');

    // best score per difficulty (an untouched run: no test flags)
    await p.evaluate(() => { localStorage.removeItem('noo:best_easy'); localStorage.removeItem('noo:best_normal'); localStorage.removeItem('noo:best_hard'); });
    await p.goto(GAME + '?mute=1'); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    const play = async score => {
      await p.click('#btnPlay'); await sleep(100); await p.keyboard.press('Space'); await sleep(100);
      await p.evaluate(sc => { const w = NOO.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.score = sc; }, score);
      await forceOver(p); await sleep(300);
      return p.evaluate(() => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
    };
    let o = await play(7);
    check('real run on Easy: best saved (7) + NEW!', (await ls())['noo:best_easy'] === '7' && o.best === '7' && o.nb, { o, ls: await ls() });
    await sleep(600); await p.click('#btnOverMenu'); await sleep(200);
    o = await play(4);
    check('lower score keeps best 7, no NEW!', (await ls())['noo:best_easy'] === '7' && o.best === '7' && !o.nb, o);
    await sleep(600); await p.click('#btnOverMenu'); await sleep(200);
    await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=normal]'); await p.keyboard.press('Escape'); await sleep(100);
    check('title best follows difficulty (Normal → 0)', await p.textContent('#bestTitle') === '0');
    o = await play(3);
    let L = await ls();
    check('best saved per difficulty (normal 3, easy 7)', L['noo:best_normal'] === '3' && L['noo:best_easy'] === '7', L);
    await sleep(600); await p.click('#btnOverMenu'); await sleep(200);
    await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=easy]'); await p.keyboard.press('Escape'); await sleep(100);
    check('title best shows Easy best 7', await p.textContent('#bestTitle') === '7');
    // tainted runs
    for (const qy of ['bot=1&skill=0', 'speed=2', 'level=1', 'diff=easy']) {
      await p.goto(GAME + '?mute=1&autostart=1&' + qy); await p.waitForFunction(() => NOO.debug && (NOO.debug.mode === 'ready' || NOO.debug.mode === 'playing'));
      if (!qy.startsWith('bot')) { await p.evaluate(() => NOO.debug.flap()); }
      await waitMode(p, 'playing');
      await p.evaluate(() => { const w = NOO.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.score = 99; NOO.debug.setBot(false); });
      await forceOver(p); await sleep(300);
      L = await ls();
      const shown = await p.evaluate(() => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
      check(`?${qy} run never saves a best (easy stays 7)`, L['noo:best_easy'] === '7' && !L['noo:best_hard'] && shown.best !== '99' && !shown.nb, { L, shown });
    }
    await p.goto(GAME + '?mute=1&autostart=1'); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'ready');
    await p.evaluate(() => NOO.debug.flap()); await waitMode(p, 'playing');
    await p.evaluate(() => { const w = NOO.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.score = 99; NOO.debug.setSpeed(2); NOO.debug.setSpeed(1); });
    await forceOver(p); await sleep(200);
    check('debug.setSpeed during a run taints it', (await ls())['noo:best_easy'] === '7');
    // reset best: two taps
    await p.goto(GAME + '?mute=1'); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    await p.click('#btnSettings'); await sleep(150);
    await p.click('#btnResetBest'); await sleep(100);
    L = await ls();
    check('reset best: first tap only arms ("Sure?")', L['noo:best_easy'] === '7' && await p.textContent('#btnResetBest') === 'Sure?');
    await sleep(3300);
    check('reset best: disarms after 3 s', await p.textContent('#btnResetBest') === 'Reset');
    await p.click('#btnResetBest'); await sleep(100);
    check('reset best: a single tap after disarm does not clear', (await ls())['noo:best_easy'] === '7');
    await p.click('#btnResetBest'); await sleep(150);
    L = await ls();
    check('reset best: second tap clears every difficulty', !L['noo:best_easy'] && !L['noo:best_normal'] && !L['noo:best_hard'], L);
    await p.keyboard.press('Escape'); await sleep(100);
    check('title best shows 0 after reset', await p.textContent('#bestTitle') === '0');
    check('settings: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ Change Pictures
  await section('pictures', async () => {
    const p = await open({}, 'mute=1&seed=7');
    const makeImg = (w, h, type, transparent) => p.evaluate(([w, h, type, transparent]) => {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      if (!transparent) { g.fillStyle = '#4a8f6a'; g.fillRect(0, 0, w, h); }
      g.fillStyle = '#e33'; g.beginPath(); g.arc(w / 2, h / 2, Math.min(w, h) / 3, 0, 7); g.fill();
      return c.toDataURL(type, 0.85).split(',')[1];
    }, [w, h, type, transparent]).then(b => Buffer.from(b, 'base64'));
    const png = await makeImg(300, 300, 'image/png', true);
    const jpg = await makeImg(640, 480, 'image/jpeg', false);
    const huge = await makeImg(5000, 4000, 'image/jpeg', false);
    const hugePng = await makeImg(5000, 4000, 'image/png', true);
    const toastAfter = async () => {
      await p.waitForFunction(() => { const t = document.getElementById('toast'); return !t.classList.contains('hidden') && !/Saving/.test(t.textContent); }, null, { timeout: 15000 });
      return p.textContent('#toast');
    };
    const pick = async (slot, file) => {
      const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click(`#slotGrid .slot:nth-child(${slot + 1}) [data-act=pick]`)]);
      await fc.setFiles(file);
      return toastAfter();
    };
    await p.click('#btnCustomize'); await sleep(200);
    const slotNames = await p.evaluate(() => [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent).join('|'));
    check('Change Pictures: 3 slots (Nutmeg, Leaves, the oasis background)', /^Nutmeg\|Leaves\|[^|]+$/.test(slotNames), slotNames);
    check('Change Pictures: background slot is named for the oasis, not the fork\'s forest', !/factory|forest|wood/i.test(slotNames) && /oasis/i.test(slotNames), slotNames);
    // the default background preview should show the outside view through the windows (window opening at preview x≈150, y≈80)
    const pv = await p.evaluate(() => { const c = document.querySelector('#slotGrid .slot:nth-child(3) .prev canvas'); if (!c) return 'no canvas'; try { return c.getContext('2d').getImageData(150, 80, 1, 1).data[3]; } catch (e) { return 'tainted'; } });
    check('oasis background preview shows the outside view in the windows (not see-through)', pv === 255 || pv === 'tainted', pv);
    let t = await pick(0, { name: 'pup.png', mimeType: 'image/png', buffer: png });
    let r = await p.evaluate(() => ({ has: !!NOO.Assets.custom.pup, shape: NOO.Storage.get('shape_pup'), w: NOO.Assets.custom.pup && NOO.Assets.custom.pup.width, tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent }));
    check('transparent PNG → Nutmeg custom, kept whole (fit)', r.has && r.shape === 'fit' && r.w === 300 && /Your picture/.test(r.tag) && /saved/.test(t), { r, t });
    t = await pick(1, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpg });
    r = await p.evaluate(() => ({ has: !!NOO.Assets.custom.leaf, shape: NOO.Storage.get('shape_leaf'), w: NOO.Assets.custom.leaf && NOO.Assets.custom.leaf.width, h: NOO.Assets.custom.leaf && NOO.Assets.custom.leaf.height }));
    check('opaque JPEG photo → Leaves custom, round sticker (circle 512)', r.has && r.shape === 'circle' && r.w === 512 && r.h === 512, { r, t });
    const t0 = Date.now();
    t = await pick(2, { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
    r = await p.evaluate(() => ({ has: !!NOO.Assets.custom.wall, w: NOO.Assets.custom.wall && NOO.Assets.custom.wall.width, h: NOO.Assets.custom.wall && NOO.Assets.custom.wall.height, len: (localStorage.getItem('noo:img_wall') || '').length }));
    check('huge 5000×4000 JPEG → wall downscaled to 1600×1280, stored small', r.has && r.w === 1600 && r.h === 1280 && r.len < 1.5e6 && /saved/.test(t), { r, t, ms: Date.now() - t0 });
    t = await pick(0, { name: 'huge.png', mimeType: 'image/png', buffer: hugePng });
    r = await p.evaluate(() => ({ w: NOO.Assets.custom.pup.width, h: NOO.Assets.custom.pup.height, len: (localStorage.getItem('noo:img_pup') || '').length }));
    check('huge 5000×4000 PNG → Nutmeg ≤ 512 px', r.w === 512 && r.h === 410 && r.len < 1e6 && /saved/.test(t), { r, t });
    t = await pick(0, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
    r = await p.evaluate(() => ({ w: NOO.Assets.custom.pup && NOO.Assets.custom.pup.width }));
    check('non-image file → error toast, picture unchanged', /picture file/i.test(t) && r.w === 512, { t, r });
    t = await pick(1, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a0000garbage-garbage-garbage', 'utf8') });
    r = await p.evaluate(() => ({ has: !!NOO.Assets.custom.leaf, shape: NOO.Storage.get('shape_leaf') }));
    check('corrupt image → error toast, previous picture kept', /could not be opened/i.test(t) && r.has && r.shape === 'circle', { t, r });
    // shape buttons
    await p.click('#slotGrid .slot:nth-child(1) .shape button[data-shape=circle]'); await sleep(100);
    r = await p.evaluate(() => ({ shape: NOO.Storage.get('shape_pup'), w: NOO.Assets.custom.pup.width, h: NOO.Assets.custom.pup.height }));
    check('shape "Round" makes a 512 round sticker', r.shape === 'circle' && r.w === 512 && r.h === 512, r);
    await p.click('#slotGrid .slot:nth-child(1) .shape button[data-shape=fit]'); await sleep(100);
    check('shape "Whole picture" back to fit', await p.evaluate(() => NOO.Storage.get('shape_pup') === 'fit' && NOO.Assets.custom.pup.height === 410));
    // the game draws them
    await p.click('#scrCustom .btn-back'); await sleep(100);
    await p.click('#btnPlay'); await sleep(100); await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await p.evaluate(() => {
      const w = NOO.debug.world; w.addLeaf(560, 250, 'round'); w.addLeaf(700, 300, 'twin');
      window._keys = new Set(); const A = NOO.Assets, s = A.sprite.bind(A); A.sprite = (k, a, b) => { window._keys.add(k); return s(k, a, b); };
    });
    await sleep(500);
    r = await p.evaluate(() => ({ keys: [...window._keys], cw: Object.keys(NOO.Game.renderer._bgCache).some(k => k.startsWith('cw@')), defPup: [...window._keys].some(k => /^pup_/.test(k)), defLeaf: [...window._keys].some(k => /^leaf_/.test(k)) }));
    check('game draws custom Nutmeg (not the default pup)', r.keys.includes('custom:pup') && !r.defPup, r.keys);
    check('game draws custom leaves (not the default leaf art)', r.keys.includes('custom:leaf') && !r.defLeaf, r.keys);
    check('game draws the custom oasis background', r.cw, r);
    // persistence
    await p.reload(); await p.waitForFunction(() => NOO.debug && NOO.debug.mode === 'title');
    check('custom pictures survive a reload', await p.evaluate(() => !!(NOO.Assets.custom.pup && NOO.Assets.custom.leaf && NOO.Assets.custom.wall)));
    // reset one / reset all
    await p.click('#btnCustomize'); await sleep(200);
    await p.click('#slotGrid .slot:nth-child(1) [data-act=reset]'); await sleep(150);
    r = await p.evaluate(() => ({ pup: !!NOO.Assets.custom.pup, leaf: !!NOO.Assets.custom.leaf, ls: localStorage.getItem('noo:img_pup'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent }));
    check('Reset (Nutmeg) restores the default only for that slot', !r.pup && r.leaf && r.ls === null && r.tag === 'Original', r);
    await p.click('#btnResetAll'); await sleep(150);
    r = await p.evaluate(() => ({ any: Object.keys(NOO.Assets.custom).length, ls: Object.keys(localStorage).filter(k => /^noo:(img|shape)_/.test(k)) }));
    check('Reset all restores every default and clears storage', r.any === 0 && r.ls.length === 0, r);
    await p.click('#scrCustom .btn-back'); await sleep(100);
    await p.click('#btnPlay'); await sleep(100); await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await p.evaluate(() => { NOO.debug.world.addLeaf(560, 250, 'round'); window._keys = new Set(); const A = NOO.Assets, s = A.sprite.bind(A); A.sprite = (k, a, b) => { window._keys.add(k); return s(k, a, b); }; });
    await sleep(400);
    r = await p.evaluate(() => [...window._keys]);
    check('after Reset all the default art is drawn again', r.some(k => /^pup_/.test(k)) && r.some(k => /^leaf_/.test(k)) && !r.some(k => k.startsWith('custom:')), r);
    check('pictures: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ layout
  await section('layout', async () => {
    const T = (w, h, dpr) => ({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
    const configs = [
      ['desktop 1280×720@1', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }],
      ['phone 844×390@3 (touch)', T(844, 390, 3)],
      ['iPad 1024×768@2 (touch)', T(1024, 768, 2)],
      ['iPad Pro 1366×1024@2 (touch)', T(1366, 1024, 2)],
      ['iPhone SE landscape', devices['iPhone SE landscape']]
    ];
    const measure = p => p.evaluate(() => {
      const W = innerWidth, H = innerHeight, scr = document.querySelector('.screen:not(.hidden)');
      const box = scr && (scr.querySelector('.panel') || scr.querySelector('.title-wrap'));
      const r = box.getBoundingClientRect();
      const bad = [...box.querySelectorAll('button, .slot')].filter(b => b.offsetParent !== null).map(b => {
        const q = b.getBoundingClientRect();
        return { id: b.id || b.className.split(' ')[0] + ':' + b.textContent.trim().slice(0, 14), ok: q.left >= -1 && q.top >= -1 && q.right <= W + 1 && q.bottom <= H + 1 && q.bottom <= r.bottom + 1 && q.right <= r.right + 1 && q.left >= r.left - 1 };
      }).filter(b => !b.ok).map(b => b.id);
      const c = document.getElementById('game').getBoundingClientRect();
      return { id: scr.id, W, H, box: [r.left, r.top, r.right, r.bottom].map(Math.round), inside: r.left >= -1 && r.top >= -1 && r.right <= W + 1 && r.bottom <= H + 1,
        vscroll: box.scrollHeight - box.clientHeight, hscrollBox: box.scrollWidth - box.clientWidth, bad, hscroll: document.documentElement.scrollWidth - W,
        canvas: Math.abs(c.left) < 1 && Math.abs(c.top) < 1 && Math.abs(c.width - W) < 1.5 && Math.abs(c.height - H) < 1.5 };
    });
    for (const [name, opts] of configs) {
      const p = await open(opts, 'mute=1&seed=1');
      await sleep(1200);   // let the title's pop-in animation (scale 0.85 → 1.03 → 1) finish before measuring
      const screens = [['title', () => {}], ['How to Play', () => NOO.UI.open('scrHow', 'scrTitle')], ['Settings', () => NOO.UI.open('scrSettings', 'scrTitle')],
        ['Change Pictures', () => NOO.UI.open('scrCustom', 'scrTitle')], ['Pause', () => { NOO.Game.startGame(); NOO.Game.pause(); }],
        ['Pause→Settings', () => NOO.UI.open('scrSettings', 'scrPause')],
        ['Game Over', () => { NOO.Game.startGame(); NOO.Game.world.score = 188; NOO.Game.gameOver(); NOO.UI.showGameOver({ score: 188, best: 1888, newBest: true, leaves: 120, passed: 60, bumps: 12, clean: 3, reached: 'Twin-Moon Planet (round 2)', maxMult: 5 }); }]];
      const issues = [];
      for (const [sn, fn] of screens) {
        await p.evaluate(fn); await sleep(450);
        const m = await measure(p);
        if (!m.inside) issues.push(`${sn}: panel outside viewport ${JSON.stringify(m.box)} in ${m.W}×${m.H}`);
        if (m.vscroll > 2) issues.push(`${sn}: panel needs scrolling (${m.vscroll}px)`);
        if (m.hscrollBox > 2) issues.push(`${sn}: panel scrolls sideways (${m.hscrollBox}px)`);
        if (m.bad.length) issues.push(`${sn}: controls cut off ${m.bad.join(',')}`);
        if (m.hscroll > 0) issues.push(`${sn}: page scrolls horizontally`);
        if (!m.canvas) issues.push(`${sn}: canvas does not cover the viewport`);
        if (sn === 'Change Pictures' || sn === 'Settings') await p.evaluate(() => NOO.UI.back());
      }
      check(`layout ${name}: every menu fits (title, how, settings, pictures, pause, over)`, issues.length === 0, issues);
      await p.evaluate(() => NOO.Game.startGame()); await sleep(400);
      const hud = await p.evaluate(() => {
        const W = innerWidth, H = innerHeight;
        return ['btnPause', 'btnMuteHud'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, ok: r.width >= 24 && r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H, w: Math.round(r.width) }; });
      });
      check(`layout ${name}: HUD buttons inside the screen`, hud.every(h => h.ok), hud);
      const meter = await p.evaluate(() => new Promise(res => {
        const R = NOO.Game.renderer, m = R._meter.bind(R); let got = null;
        R._meter = function (w, cx, cy) { got = [cx, cy]; return m.apply(R, arguments); };
        setTimeout(() => { R._meter = m; if (!got) return res(null); const k = R.cssScale, q = { l: (got[0] - 92 + R.ox) * k, r: (got[0] + 92 + R.ox) * k, t: (got[1] - 19 + R.oy) * k, b: (got[1] + 19 + R.oy) * k };
          const hit = ['btnPause', 'btnMuteHud'].filter(id => { const b = document.getElementById(id).getBoundingClientRect(); return b.left < q.r && b.right > q.l && b.top < q.b && b.bottom > q.t; });
          res({ box: Object.fromEntries(Object.entries(q).map(([a, v]) => [a, Math.round(v)])), W: innerWidth, H: innerHeight, hit, h: Math.round(q.b - q.t) }); }, 300);
      }));
      check(`layout ${name}: combo meter drawn on screen during play, clear of the HUD buttons`, meter && meter.box.l >= 0 && meter.box.r <= meter.W && meter.box.t >= 0 && meter.box.b <= meter.H && meter.hit.length === 0, meter);
      check(`layout ${name}: combo meter readable (≥ 20 CSS px tall)`, meter && meter.h >= 20, meter);
      await p.screenshot({ path: path.resolve(__dirname, '../out/func-layout-' + name.replace(/[^A-Za-z0-9×@]+/g, '_') + '.png') });
      if (opts.hasTouch) check(`layout ${name}: HUD buttons ≥ 44 px for fingers`, hud.every(h => h.w >= 44), hud);
      if (opts.hasTouch) {
        // simulated notch / home indicator: Chromium has no env(safe-area-*), so feed the probe the iPhone values
        const safe = await p.evaluate(() => {
          const st = document.createElement('style'); st.id = 'qaSafe'; st.textContent = '#safeProbe{padding:47px 47px 21px 47px!important}'; document.head.appendChild(st);
          NOO.Game.relayout(); const R = NOO.Game.renderer, k = R.cssScale, sf = R.safe;
          const left = Math.max(-R.ox + 14 + sf.l, -R.ox + 14), top = -R.oy + 12 + sf.t;
          const pillL = (left - 8 + R.ox) * k, pillT = (top - 6 + R.oy) * k;
          const rule = [...document.styleSheets].flatMap(ss => { try { return [...ss.cssRules]; } catch (e) { return []; } }).map(r => r.cssText).filter(t => /#hud/.test(t) && /safe-area-inset-right/.test(t) && /safe-area-inset-top/.test(t)).length;
          st.remove(); NOO.Game.relayout();
          return { pillL: Math.round(pillL), pillT: Math.round(pillT), rule };
        });
        check(`layout ${name}: canvas HUD (batteries) moves inside the safe area`, safe.pillL >= 47 && safe.pillT >= 47, safe);
        check(`layout ${name}: DOM HUD buttons keep env(safe-area) top/right`, safe.rule >= 1, safe);
      }
      const back = await p.evaluate(() => { const c = document.getElementById('game'); return { w: c.width, h: c.height, dpr: devicePixelRatio, px: NOO.Game.renderer.px }; });
      check(`layout ${name}: canvas backing store capped (≤ ~1920×1080 device px)`, back.w * back.h <= 1920 * 1080 * 1.05, back);
      check(`layout ${name}: rotate card not shown`, !(await p.isVisible('#rotate')));
      check(`layout ${name}: zero console errors`, p.errs.length === 0, p.errs);
      await p.context().close();
    }
    // iPhone held upright
    const ph = await open(T(390, 844, 3), 'mute=1&seed=1');
    await sleep(400);
    check('phone 390×844 portrait: title has no rotate card', !(await ph.isVisible('#rotate')));
    await ph.evaluate(() => NOO.UI.open('scrSettings', 'scrTitle')); await sleep(400);
    let m = await measure(ph);
    check('phone 390×844 portrait: Settings fits', m.inside && m.vscroll <= 2 && !m.bad.length && m.hscroll <= 0, m);
    await ph.evaluate(() => NOO.UI.back());
    const pl = ph.locator('#btnPlay').boundingBox ? await ph.locator('#btnPlay').boundingBox() : null;
    await ph.touchscreen.tap(pl.x + pl.width / 2, pl.y + pl.height / 2); await sleep(400);
    check('phone 390×844 portrait: Play shows the "turn sideways" card', await ph.isVisible('#rotate') && await mode(ph) === 'ready');
    const t1 = await ph.evaluate(() => NOO.debug.world.readyT); await sleep(400);
    check('phone 390×844 portrait: game frozen behind the rotate card', await ph.evaluate(() => NOO.debug.world.readyT) === t1);
    const ok = await ph.locator('#btnRotateOk').boundingBox();
    const f0 = await counts(ph);
    await ph.touchscreen.tap(ok.x + ok.width / 2, ok.y + ok.height / 2); await sleep(400);
    const f1 = await counts(ph);
    check('phone 390×844 portrait: "Play upright anyway" hides the card without puffing', !(await ph.isVisible('#rotate')) && f1.calls === f0.calls && f1.phase === 'ready', { f0, f1 });
    await ph.touchscreen.tap(190, 500); await sleep(200);
    check('phone 390×844 portrait: tap then plays upright', await mode(ph) === 'playing');
    const hud = await ph.evaluate(() => ['btnPause', 'btnMuteHud'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    check('phone 390×844 portrait: HUD buttons inside the screen', hud);
    const pm = await ph.evaluate(() => new Promise(res => { const R = NOO.Game.renderer, m = R._meter.bind(R); let got = null; R._meter = function (w, cx, cy) { got = [cx, cy]; return m.apply(R, arguments); };
      setTimeout(() => { R._meter = m; const k = R.cssScale; res(got && { l: (got[0] - 92 + R.ox) * k, r: (got[0] + 92 + R.ox) * k, t: (got[1] - 19 + R.oy) * k, b: (got[1] + 19 + R.oy) * k, W: innerWidth, H: innerHeight }); }, 300); }));
    check('phone 390×844 portrait: combo meter on screen while playing upright', pm && pm.l >= 0 && pm.r <= pm.W && pm.t >= 0 && pm.b <= pm.H, pm);
    await ph.screenshot({ path: path.resolve(__dirname, '../out/func-layout-390x844.png') });
    check('phone 390×844 portrait: zero console errors', ph.errs.length === 0, ph.errs);
    await ph.context().close();
  });

  // ------------------------------------------------------------------ combo meter (the twist): headless rules + live HUD
  await section('combo', async () => {
    const p = await open({}, 'mute=1&seed=7');
    // headless worlds in the page: Nutmeg held still at y 250 in an empty oasis; leaves placed on her (catch) or far away (miss)
    const sim = await p.evaluate(() => {
      const mk = diff => {
        const w = new NOO.World({ seed: 3, difficulty: diff, level: 0 }); w.reset(); w.noSpawn = true; w.flap();
        w.update(1 / 120); w.obstacles.length = 0; w.leaves.length = 0; w.cfg.gravity = 0; w.drainEvents();
        return w;
      };
      const hold = w => { w.pup.y = 250; w.pup.prevY = 250; w.pup.vy = 0; };
      const step = (w, n) => { const ev = []; for (let i = 0; i < (n || 1); i++) { hold(w); w.update(1 / 120); ev.push(...w.drainEvents()); } return ev; };
      const catchLeaf = w => { hold(w); const s0 = w.score; w.addLeaf(w.pup.x + 4, w.pup.y, 'round'); const ev = step(w, 2); return { ds: w.score - s0, ev, pips: w.combo.pips, mult: w.combo.mult }; };
      const missLeaf = w => {   // a leaf high above Nutmeg (y 110, she is at 250) scrolls past her
        hold(w); const l = w.addLeaf(w.pup.x + 6, 110, 'long'); const ev = []; let n = 0;
        while (w.leaves.includes(l) && !l.missed && n++ < 1200) ev.push(...step(w));
        ev.push(...step(w, 2));
        return { ev, pips: w.combo.pips, mult: w.combo.mult, missed: w.stats.missed, caught: w.leafCount };
      };
      const bump = w => {   // a still lantern right on Nutmeg
        w.pup.hurtT = 0; w.pup.y = 184; w.pup.vy = 0; w.batteries = w.maxBatteries;
        w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true, sprite: 'lantern' });
        w.update(1 / 120); const ev = w.drainEvents(); w.obstacles.length = 0; w.pup.hurtT = 0; hold(w);
        return { ev, pips: w.combo.pips, mult: w.combo.mult };
      };
      const sand = w => { w.pup.hurtT = 0; w.batteries = w.maxBatteries; w.pup.y = 470 - 28 + 2; w.pup.vy = 300; w.update(1 / 120); const ev = w.drainEvents(); w.pup.hurtT = 0; hold(w); return { ev, pips: w.combo.pips, mult: w.combo.mult }; };
      const types = ev => ev.map(e => e.type);
      const pick = (ev, t) => ev.filter(e => e.type === t).map(e => { const o = Object.assign({}, e); delete o.type; return o; });
      const to = (w, mult, pips) => { while (w.combo.mult < mult) catchLeaf(w); for (let i = 0; i < pips; i++) catchLeaf(w); };
      const out = {};
      // --- the climb on Normal
      let w = mk('normal');
      out.cfg = { per: w.combo.pipsPerStep, max: w.combo.multMax, start: [w.combo.pips, w.combo.mult], missN: w.cfg.missDropsStep, fanIdle: w.cfg.fanIdle, fanPer: w.cfg.fanPerMult };
      const first = [catchLeaf(w), catchLeaf(w), catchLeaf(w)];
      out.first3 = first.map(r => ({ ds: r.ds, pips: r.pips, mult: r.mult, combo: pick(r.ev, 'combo'), up: pick(r.ev, 'multUp').length, leaf: pick(r.ev, 'leaf').map(e => [e.score, e.mult]) }));
      const fourth = catchLeaf(w);
      out.fourth = { ds: fourth.ds, pips: fourth.pips, mult: fourth.mult, up: pick(fourth.ev, 'multUp'), combo: pick(fourth.ev, 'combo'), order: types(fourth.ev).filter(t => /leaf|combo|multUp/.test(t)) };
      const fifth = catchLeaf(w);
      out.fifth = { ds: fifth.ds, leaf: pick(fifth.ev, 'leaf').map(e => [e.score, e.mult]) };
      const ups = [2], scores = []; let k = 0;
      while (k++ < 40) { const r = catchLeaf(w); scores.push([r.ds, pick(r.ev, 'leaf')[0].mult]); for (const u of pick(r.ev, 'multUp')) ups.push(u.mult); if (w.combo.mult === 5) break; }
      out.climb = { ups, leavesTo5: w.leafCount, everyScoreIsMult: scores.every(([d, m]) => d === m), mult: w.combo.mult, pips: w.combo.pips };
      const cap = []; for (let i = 0; i < 6; i++) { const r = catchLeaf(w); cap.push({ ds: r.ds, mult: r.mult, pips: r.pips, up: pick(r.ev, 'multUp').length, combo: pick(r.ev, 'combo').length }); }
      out.cap = cap; out.capStats = { maxMult: w.stats.maxMult, sprouts: w.stats.sprouts, fan: w.wind.fan };
      // fan eases toward fanIdle + fanPerMult·(mult − 1)
      step(w, 600); out.fan5 = w.wind.fan;
      // level change keeps the combo (natural end of level and gotoLevel)
      w.combo.pips = 4; w.levelT = w.levelLen - 0.02; const lvEv = step(w, 10); out.levelKeep = { level: w.level, mult: w.combo.mult, pips: w.combo.pips, up: types(lvEv).includes('levelUp') };
      w.gotoLevel(3); step(w, 2); out.gotoKeep = { zone: w.zone, mult: w.combo.mult, pips: w.combo.pips };
      // --- misses on Normal: at ×3 with 2 pips
      w = mk('normal'); to(w, 3, 2);
      let m = missLeaf(w);
      out.missN = { before: [3, 2], pips: m.pips, mult: m.mult, miss: pick(m.ev, 'comboMiss'), down: pick(m.ev, 'multDown'), missed: m.missed, caught: m.caught };
      m = missLeaf(w); m = missLeaf(w);
      out.missN1 = { pips: m.pips, mult: m.mult, miss: pick(m.ev, 'comboMiss').length, down: pick(m.ev, 'multDown').length, missed: m.missed };
      out.missOnce = (() => { const w2 = mk('normal'); const l = w2.addLeaf(w2.pup.x + 6, 110); let n = 0, c = 0; while (n++ < 900) for (const e of step(w2)) if (e.type === 'comboMiss') c++; return { c, missed: w2.stats.missed }; })();
      // a caught leaf is never counted as missed, a leaf caught after scrolling a little neither
      w = mk('normal'); for (let i = 0; i < 5; i++) catchLeaf(w); step(w, 240); out.caughtNotMissed = { missed: w.stats.missed, mult: w.combo.mult };
      // --- Hard behaves like Normal
      w = mk('hard'); to(w, 2, 1); m = missLeaf(w);
      out.missH = { pips: m.pips, mult: m.mult, down: pick(m.ev, 'multDown'), missN: w.cfg.missDropsStep };
      // --- Easy: a miss empties the pips but keeps the step
      w = mk('easy'); to(w, 3, 3); m = missLeaf(w);
      out.missE = { pips: m.pips, mult: m.mult, miss: pick(m.ev, 'comboMiss'), down: pick(m.ev, 'multDown').length, missed: m.missed, missN: w.cfg.missDropsStep };
      // --- bumps: −1 step, pips 0, on every difficulty; at ×1 only the pips reset
      for (const d of ['easy', 'normal', 'hard']) {
        w = mk(d); to(w, 3, 2); const b = bump(w);
        const b2 = (() => { const ww = mk(d); to(ww, 1, 2); return bump(ww); })();
        const s = (() => { const ww = mk(d); to(ww, 4, 1); return sand(ww); })();
        out['bump_' + d] = { pips: b.pips, mult: b.mult, bump: types(b.ev).includes('bump'), down: pick(b.ev, 'multDown'), at1: { pips: b2.pips, mult: b2.mult, down: pick(b2.ev, 'multDown').length }, sand: { pips: s.pips, mult: s.mult, down: pick(s.ev, 'multDown'), counter: pick(s.ev, 'counter').map(e => e.cost) } };
      }
      // --- a bump during the safe blink does not drop again
      w = mk('normal'); to(w, 4, 0); bump(w); w.pup.hurtT = 1; w.pup.y = 184;
      w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true, sprite: 'lantern' }); w.update(1 / 120); w.obstacles.length = 0;
      out.blinkNoDrop = { mult: w.combo.mult, ev: types(w.drainEvents()).filter(t => /mult|bump/.test(t)) };
      // --- getState exposes the combo
      out.state = JSON.parse(JSON.stringify(mk('easy').getState().combo || null));
      return out;
    });
    const S = sim;
    check('combo: starts at ×1 with 0 pips, 4 pips per step, ×5 cap', S.cfg.per === 4 && S.cfg.max === 5 && S.cfg.start[0] === 0 && S.cfg.start[1] === 1, S.cfg);
    check('combo: getState().combo exposes { pips, mult, pipsPerStep, flash, lastDir }', S.state && ['pips', 'mult', 'pipsPerStep', 'flash', 'lastDir'].every(k => k in S.state), S.state);
    check('combo: leaves 1–3 fill pips 1, 2, 3 at ×1 (score +1 each, no multUp)', S.first3.every((r, i) => r.pips === i + 1 && r.mult === 1 && r.ds === 1 && r.up === 0), S.first3);
    check('combo: every catch emits combo {pips, mult}', S.first3.every((r, i) => r.combo.length === 1 && r.combo[0].pips === i + 1 && r.combo[0].mult === 1), S.first3.map(r => r.combo));
    check('combo: leaf event carries score and mult (score = points just added)', S.first3.every(r => r.leaf.length === 1 && r.leaf[0][0] === 1 && r.leaf[0][1] === 1), S.first3.map(r => r.leaf));
    check('combo: 4th leaf in a row → ×2, pips back to 0, one multUp {mult: 2}', S.fourth.mult === 2 && S.fourth.pips === 0 && S.fourth.up.length === 1 && S.fourth.up[0].mult === 2, S.fourth);
    check('combo: the 4th leaf itself still scores ×1 (multiplier applies from the next leaf)', S.fourth.ds === 1, S.fourth);
    check('combo: combo event after the step shows {pips 0, mult 2}', S.fourth.combo.length === 1 && S.fourth.combo[0].pips === 0 && S.fourth.combo[0].mult === 2, S.fourth.combo);
    check('combo: at ×2 a leaf scores +2 (leaf.score = mult = 2)', S.fifth.ds === 2 && S.fifth.leaf[0][0] === 2 && S.fifth.leaf[0][1] === 2, S.fifth);
    check('combo: multUp sequence ×2, ×3, ×4, ×5 (16 leaves to reach the cap)', JSON.stringify(S.climb.ups) === '[2,3,4,5]' && S.climb.leavesTo5 === 16, S.climb);
    check('combo: every leaf scores exactly its multiplier on the climb', S.climb.everyScoreIsMult, S.climb);
    check('combo: ×5 cap: more leaves keep ×5, pips fill to 4 and stay full, no further multUp', S.cap.every((r, i) => r.mult === 5 && r.pips === Math.min(i + 1, 4) && r.up === 0), S.cap);
    check('combo: at the cap each leaf scores +5 and still emits combo', S.cap.every(r => r.ds === 5 && r.combo === 1), S.cap);
    check('combo: stats.maxMult 5, stats.sprouts 4', S.capStats.maxMult === 5 && S.capStats.sprouts === 4, S.capStats);
    check('combo: windcatcher spin eases to fanIdle + fanPerMult·(mult−1) at ×5', Math.abs(S.fan5 - (S.cfg.fanIdle + 4 * S.cfg.fanPer)) < 0.02, { fan5: S.fan5, cfg: S.cfg });
    check('combo: a level change keeps the multiplier and pips', S.levelKeep.level === 1 && S.levelKeep.up && S.levelKeep.mult === 5 && S.levelKeep.pips === 4 && S.gotoKeep.mult === 5 && S.gotoKeep.zone === 3, { a: S.levelKeep, b: S.gotoKeep });
    check('combo Normal: missDropsStep = true', S.cfg.missN === true, S.cfg);
    check('combo Normal: a missed leaf resets pips to 0 and drops ×3 → ×2', S.missN.pips === 0 && S.missN.mult === 2 && S.missN.missed === 1, S.missN);
    check('combo Normal: miss emits comboMiss {mult 2, x, y} and multDown {mult 2, why "miss"}', S.missN.miss.length === 1 && S.missN.miss[0].mult === 2 && typeof S.missN.miss[0].x === 'number' && S.missN.down.length === 1 && S.missN.down[0].mult === 2 && S.missN.down[0].why === 'miss', S.missN);
    check('combo Normal: two more misses → ×1 floor, comboMiss each, no multDown below ×1', S.missN1.mult === 1 && S.missN1.pips === 0 && S.missN1.miss === 1 && S.missN1.down === 0 && S.missN1.missed === 3, S.missN1);
    check('combo: one leaf scrolling past counts as one miss (no repeats)', S.missOnce.c === 1 && S.missOnce.missed === 1, S.missOnce);
    check('combo: caught leaves never count as missed', S.caughtNotMissed.missed === 0 && S.caughtNotMissed.mult === 2, S.caughtNotMissed);
    check('combo Hard: a miss also drops one step (×2 → ×1) and empties the pips', S.missH.missN === true && S.missH.mult === 1 && S.missH.pips === 0 && S.missH.down.length === 1 && S.missH.down[0].why === 'miss', S.missH);
    check('combo Easy: missDropsStep = false', S.missE.missN === false, S.missE);
    check('combo Easy: a miss resets the pips but keeps ×3 (no multDown)', S.missE.pips === 0 && S.missE.mult === 3 && S.missE.down === 0 && S.missE.missed === 1, S.missE);
    check('combo Easy: comboMiss still fires (mult 3)', S.missE.miss.length === 1 && S.missE.miss[0].mult === 3, S.missE.miss);
    for (const d of ['easy', 'normal', 'hard']) {
      const b = S['bump_' + d];
      check(`combo ${d}: a bump drops one step (×3 → ×2), pips 0, multDown {why "bump"}`, b.bump && b.mult === 2 && b.pips === 0 && b.down.length === 1 && b.down[0].mult === 2 && b.down[0].why === 'bump', b);
      check(`combo ${d}: a bump at ×1 only empties the pips (no multDown)`, b.at1.mult === 1 && b.at1.pips === 0 && b.at1.down === 0, b.at1);
      check(`combo ${d}: bumping the sand also drops a step (×4 → ×3)`, b.sand.counter[0] === true && b.sand.mult === 3 && b.sand.pips === 0 && b.sand.down.length === 1 && b.sand.down[0].why === 'bump', b.sand);
    }
    check('combo: touching an obstacle during the safe blink costs no step', S.blinkNoDrop.mult === 3 && !S.blinkNoDrop.ev.includes('multDown'), S.blinkNoDrop);

    // ---- live game: HUD meter, sprouts, popups, sounds
    await startPlaying(p);
    await p.evaluate(() => {
      const R = NOO.Game.renderer, m = R._meter.bind(R); window._meter = []; R._meter = function (w, cx, cy) { window._meter.push([cx, cy, R.ox, R.oy, R.cssScale]); return m.apply(R, arguments); };
      window._snd = []; const A = NOO.Audio, pl = A.play.bind(A); A.play = (k, o) => { window._snd.push(k); return pl(k, o); };
      window._keys = new Set(); const As = NOO.Assets, sp = As.sprite.bind(As); As.sprite = (k, a, b) => { window._keys.add(k); return sp(k, a, b); };
    });
    await sleep(500);
    let r = await p.evaluate(() => { const a = window._meter, l = a[a.length - 1]; window._meter = []; return { n: a.length, last: l, W: innerWidth, H: innerHeight }; });
    const meterCss = m => { const [cx, cy, ox, oy, k] = m; return { l: (cx - 92 + ox) * k, r: (cx + 92 + ox) * k, t: (cy - 19 + oy) * k, b: (cy + 19 + oy) * k }; };
    let box = r.last && meterCss(r.last);
    check('live: HUD combo meter is drawn every frame while playing', r.n >= 15, r.n);
    check('live: combo meter sits top-centre, fully on screen', box && box.l >= 0 && box.r <= r.W && box.t >= 0 && box.b <= r.H * 0.35 && Math.abs((box.l + box.r) / 2 - r.W / 2) < 2, { box, W: r.W, H: r.H });
    // pixel probe of the meter: ×1 / 0 pips vs ×3 / 2 pips (frozen: paused, menu hidden)
    const freezeCombo = (mult, pips) => p.evaluate(([mult, pips]) => {
      const G = NOO.Game; if (G.mode !== 'paused') G.pause(); document.getElementById('scrPause').classList.add('hidden'); document.getElementById('hud').classList.remove('hidden');
      const c = G.world.combo; c.mult = mult; c.pips = pips; G.renderer.multFlash = 0; G.renderer.meterShake = 0;
    }, [mult, pips]);
    const crop = async b => (await p.screenshot({ clip: { x: b.l, y: b.t, width: b.r - b.l, height: b.b - b.t } })).toString('base64');
    const diffB64 = (a, b) => p.evaluate(async ([a, b]) => {
      const ld = s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = 'data:image/png;base64,' + s; });
      const [A, B] = await Promise.all([ld(a), ld(b)]); const c = document.createElement('canvas'); c.width = A.width; c.height = A.height; const g = c.getContext('2d');
      g.drawImage(A, 0, 0); const da = g.getImageData(0, 0, c.width, c.height).data; g.clearRect(0, 0, c.width, c.height); g.drawImage(B, 0, 0); const db = g.getImageData(0, 0, c.width, c.height).data;
      let n = 0; for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 60) n++; return n / (da.length / 4);
    }, [a, b]);
    await freezeCombo(1, 0); await sleep(150); const m10 = await crop(box); await sleep(120); const m10b = await crop(box);
    await freezeCombo(3, 2); await sleep(150); const m32 = await crop(box);
    await p.screenshot({ path: path.resolve(__dirname, '../out/func-combo-x3.png') });
    await freezeCombo(5, 4); await sleep(150); const m54 = await crop(box);
    const ctl = await diffB64(m10, m10b), d32 = await diffB64(m10, m32), d54 = await diffB64(m32, m54);
    check('live: meter pixel probe control (frozen frame unchanged)', ctl < 0.003, ctl);
    check('live: meter visibly changes from ×1/0 pips to ×3/2 pips', d32 > 0.04, d32);
    check('live: meter visibly changes from ×3/2 to ×5 full', d54 > 0.02, d54);
    await freezeCombo(1, 0);
    await p.evaluate(() => { document.getElementById('scrPause').classList.remove('hidden'); NOO.Game.resume(); });
    await sleep(100); await calm(p);
    // four real catches in the live game → multUp: sprout on the shell, "×2!" popup, chime
    r = await p.evaluate(async () => {
      const w = NOO.debug.world, R = NOO.Game.renderer, until = f => new Promise(res => { const t0 = performance.now(); const id = setInterval(() => { if (f() || performance.now() - t0 > 3000) { clearInterval(id); res(); } }, 10); });
      window._snd.length = 0; window._keys = new Set(); const evs = []; const G = NOO.Game, h = G.handleEvents; G.handleEvents = function (e) { evs.push(...e.map(x => x.type)); return h.apply(this, arguments); };
      const s0 = w.score;
      for (let i = 0; i < 4; i++) { const n = w.leafCount; w.addLeaf(w.pup.x + 4, w.pup.y, 'twin'); await until(() => w.leafCount > n); }
      await new Promise(r => setTimeout(r, 300));
      G.handleEvents = h;
      return { mult: w.combo.mult, pips: w.combo.pips, ds: w.score - s0, evs: evs.filter(t => /leaf|combo|mult/.test(t)), sprouts: R.sprouts.length, texts: R.texts.map(t => t.text), snd: window._snd.slice(), sproutDrawn: window._keys.has('sprout') };
    });
    check('live: 4 leaves caught in a row → ×2 in the running game', r.mult === 2 && r.pips === 0 && r.ds === 4, r);
    check('live: multUp event reaches the game (Game.handleEvents)', r.evs.filter(t => t === 'multUp').length === 1 && r.evs.filter(t => t === 'combo').length === 4, r.evs);
    check('live: multUp → a sprout on Nutmeg\'s shell (drawn), "×2!" popup, multUp sound', r.sprouts === 1 && r.sproutDrawn && r.texts.includes('×2!') && r.snd.includes('multUp'), r);
    // a miss in the live game on Easy: pips shake, no step lost
    r = await p.evaluate(async () => {
      const w = NOO.debug.world, R = NOO.Game.renderer; window._snd.length = 0;
      w.addLeaf(w.pup.x + 4, w.pup.y, 'round'); await new Promise(r => setTimeout(r, 150));
      const before = { mult: w.combo.mult, pips: w.combo.pips };
      w.addLeaf(w.pup.x + 20, w.pup.y - 140, 'round'); let shake = 0; const t0 = performance.now();
      while (performance.now() - t0 < 2500 && w.stats.missed === 0) await new Promise(r => setTimeout(r, 10));
      shake = R.meterShake;
      return { before, after: { mult: w.combo.mult, pips: w.combo.pips }, missed: w.stats.missed, shake, snd: window._snd.slice(), diff: w.difficulty || w.diff };
    });
    check('live Easy: a missed leaf empties the pips, keeps ×2, the meter shakes', r.before.pips === 1 && r.missed === 1 && r.after.mult === 2 && r.after.pips === 0 && r.shake > 0, r);
    // a bump in the live game: the top sprout falls off, multDown sound
    r = await p.evaluate(async () => {
      const w = NOO.debug.world, R = NOO.Game.renderer; window._snd.length = 0; w.batteries = w.maxBatteries; w.pup.hurtT = 0;
      w.pup.y = 184; w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true, sprite: 'lantern' });
      await new Promise(r => setTimeout(r, 120)); const d = R.droops.length;
      w.obstacles.length = 0; w.pup.y = 250; w.pup.vy = 0;
      return { mult: w.combo.mult, droops: d, sprouts: R.sprouts.length, snd: window._snd.slice(), shake: R.meterShake };
    });
    check('live: a bump drops ×2 → ×1, the sprout falls off, meter shakes, "aww" sound', r.mult === 1 && r.droops >= 1 && r.sprouts === 0 && r.shake > 0 && r.snd.includes('multDown'), r);
    // the meter is not drawn on the title screen
    await p.evaluate(() => NOO.Game.toTitle ? NOO.Game.toTitle() : NOO.debug.toTitle()); await sleep(400);
    r = await p.evaluate(() => { window._meter = []; return new Promise(res => setTimeout(() => res({ n: window._meter.length, mode: NOO.debug.mode }), 400)); });
    check('title: combo meter (canvas HUD) not drawn behind the menu', r.mode === 'title' && r.n === 0, r);
    check('combo: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();

    // a combo at ×5 on Normal in the night zone: screenshot for the report
    const q = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, undefined);
    await startPlaying(q, 'diff=normal&level=3');
    await q.evaluate(() => { const w = NOO.debug.world; for (let i = 0; i < 16; i++) { w.addLeaf(w.pup.x + 4, w.pup.y); w.update(1 / 60); } });
    await sleep(1600);
    const st = await q.evaluate(() => ({ mult: NOO.debug.world.combo.mult, sprouts: NOO.Game.renderer.sprouts.length }));
    await q.screenshot({ path: path.resolve(__dirname, '../out/func-combo-x5-phone.png') });
    check('phone 844×390@3: 16 catches → ×5 and 4 sprouts on the shell', st.mult === 5 && st.sprouts === 4, st);
    check('combo phone: zero console errors', q.errs.length === 0, q.errs);
    await q.context().close();
  });

  // ------------------------------------------------------------------ blur / visibility auto-pause
  await section('autopause', async () => {
    const p = await open({}, undefined);
    await startPlaying(p);
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(100);
    check('window blur while playing → paused', await mode(p) === 'paused' && await current(p) === 'scrPause');
    await p.click('#btnResume'); await sleep(100);
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(100);
    check('tab hidden (visibilitychange) → paused', await mode(p) === 'paused');
    await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(100);
    check('tab visible again: stays paused until the player resumes', await mode(p) === 'paused');
    await p.click('#btnResume'); await sleep(100);
    // ready: blur does nothing harmful
    await p.click('#btnPause'); await p.click('#btnRestart'); await sleep(150);
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(100);
    check('blur in Get Ready: no pause menu, still ready', await mode(p) === 'ready');
    await p.evaluate(() => NOO.debug.flap()); await sleep(100); await calm(p);
    // powered-down float: neither blur nor Esc may pause
    await p.evaluate(() => { const w = NOO.debug.world; w.cfg.gravity = 1250; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 120; w.pup.vy = 0; w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true }); w.pup.y = 184; });
    await p.waitForFunction(() => NOO.debug.world.phase === 'down', null, { timeout: 3000 });
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(50);
    const downBlur = await p.evaluate(() => ({ mode: NOO.debug.mode, phase: NOO.debug.world.phase, ui: NOO.UI.current }));
    if (downBlur.mode === 'paused') { await p.click('#btnResume'); await sleep(50); }
    await p.keyboard.press('Escape'); await sleep(50);
    const downEsc = await p.evaluate(() => ({ mode: NOO.debug.mode, phase: NOO.debug.world.phase, ui: NOO.UI.current }));
    if (downEsc.mode === 'paused') { await p.click('#btnResume'); await sleep(50); }
    check('powered down (phase "down"): blur does not pause', downBlur.mode !== 'paused', downBlur);
    check('powered down (phase "down"): Esc does not pause', downEsc.mode !== 'paused', downEsc);
    // the 0.5 s between "gameOver" and the Game Over screen
    await p.waitForFunction(() => NOO.debug.world.phase === 'over', null, { timeout: 8000 });
    await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    const r1 = await p.evaluate(() => NOO.debug.mode);
    await p.keyboard.press('Escape');
    const r2 = await p.evaluate(() => NOO.debug.mode);
    check('over frames (before the screen): blur/Esc do not pause', r1 !== 'paused' && r2 !== 'paused', { r1, r2 });
    check('game over screen still arrives', await waitMode(p, 'over', 5000) && await current(p) === 'scrOver');
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await p.keyboard.press('Escape'); await sleep(100);
    check('game over screen: blur/Esc keep it', await mode(p) === 'over' && await current(p) === 'scrOver');
    // title: blur must not do anything
    await sleep(700); await p.click('#btnOverMenu'); await sleep(100);
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(100);
    check('title: blur keeps the title', await mode(p) === 'title' && await current(p) === 'scrTitle');
    check('autopause: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ leftover fork words (fairy forest / wind / fox factory) a player can see
  await section('text', async () => {
    const fs = require('fs'), root = path.resolve(__dirname, '../../game');
    // forked from pup-fairy-gust (itself from fox-factory-flight): none of their words may reach the player
    const BAD = /\b(ziggy|gems?|fairy|fairies|forest|woods?|bluebells?|puffballs?|toadstools?|stumps?|propeller|maple|glade|hollow|moonwood|windy|gusts?|headwind|tailwind|wind sign|robot|kitchen|factory|conveyor|crates?|fox|acorns?|chapters?|storybook|wall fans?|air vents?)\b/i;
    const HE = /\b(he|his|him|himself)\b/i;   // Nutmeg is "she"
    // internal ids kept from the fork (pup_*, battery_*) are fine in code; on screen the words must never show
    const BAD_DOM = new RegExp(BAD.source.replace('|robot|', '|robot|pup|batter(?:y|ies)|'), 'i');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const visible = html.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<!--[\s\S]*?-->/g, '')
      .replace(/<[^>]*\b(?:alt|title|aria-label|content)="([^"]*)"[^>]*>/g, ' $1 ').replace(/<[^>]+>/g, ' ');
    const hits = [];
    visible.split(/\n/).forEach((l, i) => { if (BAD.test(l) || HE.test(l)) hits.push('index.html: ' + l.trim().slice(0, 90)); });
    const man = fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8');
    if (BAD.test(man) || HE.test(man)) hits.push('manifest: ' + man.match(BAD) + man.match(HE));
    // user-visible strings in the scripts: string literals passed to _text / toast / textContent / innerHTML / labels
    for (const f of fs.readdirSync(path.join(root, 'js'))) {
      fs.readFileSync(path.join(root, 'js', f), 'utf8').split(/\n/).forEach((l, i) => {
        const code = l.replace(/\/\/.*$/, '').replace(/\/\*.*?\*\//g, '');
        if (!/_text\(|toast\(|textContent\s*=|innerHTML|fillText\(|name:\s*'|text:\s*'|title:/.test(code)) return;
        const strs = (code.match(/'[^']*'|"[^"]*"|`[^`]*`/g) || []).join(' ');
        if (BAD.test(strs) || HE.test(strs)) hits.push(`js/${f}:${i + 1}: ${strs.slice(0, 90)}`);
      });
    }
    check('no fairy-forest / wind / factory words or "he/his" for Nutmeg in player-visible text', hits.length === 0, hits);
    // and the live DOM of every screen
    const p = await open({}, 'mute=1&seed=1');
    const dom = await p.evaluate(() => [...document.querySelectorAll('.screen, #rotate')].map(e => e.textContent).join(' '));
    const m = dom.match(BAD_DOM) || dom.match(HE);
    check('no leftover fork words in the DOM of every screen', !m, m && m[0]);
    await p.context().close();
  });

  // ------------------------------------------------------------------ default art: every file exists and loads
  await section('assets', async () => {
    const fs = require('fs'), root = path.resolve(__dirname, '../../game');
    const p = await open({}, undefined);
    const failed = [], warns = [];
    p.on('requestfailed', r => failed.push(r.url().replace(/^.*\/game\//, '') + ' ' + (r.failure() && r.failure().errorText)));
    p.on('console', m => { if (m.type() === 'warning' && /missing|404|failed/i.test(m.text())) warns.push(m.text()); });
    await load(p, 'mute=1&seed=1');
    await p.evaluate(() => NOO.Assets.restLoaded);
    const files = await p.evaluate(() => NOO.Assets.files);
    const missing = Object.entries(files).filter(([k, f]) => !fs_exists(f));
    function fs_exists(f) { return fs.existsSync(path.join(root, f)); }
    check(`assets.js: every one of the ${Object.keys(files).length} referenced files exists on disk`, missing.length === 0, missing);
    const notLoaded = await p.evaluate(() => Object.keys(NOO.Assets.files).filter(k => { const i = NOO.Assets.img[k]; return !i || !(i.naturalWidth > 0); }));
    check('assets: every default SVG decoded (incl. late-loaded mesa/ring/night outside art)', notLoaded.length === 0, notLoaded);
    check('assets: the new particle "seed" is listed and loaded', 'p_seed' in files && !notLoaded.includes('p_seed'));
    // other references: index.html / css / manifest / js strings "assets/…"
    const refs = new Set();
    const scan = (txt) => { for (const m of txt.matchAll(/assets\/[A-Za-z0-9_\-\/.]+\.(?:svg|png|json|jpg|webp)/g)) refs.add(m[0]); };
    scan(fs.readFileSync(path.join(root, 'index.html'), 'utf8'));
    scan(fs.readFileSync(path.join(root, 'manifest.webmanifest'), 'utf8'));
    for (const d of ['css', 'js']) for (const f of fs.readdirSync(path.join(root, d))) scan(fs.readFileSync(path.join(root, d, f), 'utf8'));
    const badRefs = [...refs].filter(r => !fs.existsSync(path.join(root, r)));
    check(`index.html / css / js / manifest: all ${refs.size} literal asset paths exist`, badRefs.length === 0, badRefs);
    // open every menu (How-to images) and play 2 s so lazily used images are requested too
    await p.evaluate(() => { NOO.UI.open('scrHow', 'scrTitle'); }); await sleep(300); await p.evaluate(() => NOO.UI.back());
    await p.evaluate(() => NOO.UI.open('scrCustom', 'scrTitle')); await sleep(300); await p.evaluate(() => NOO.UI.back());
    check('assets: no failed requests (404 / file not found) during boot + menus', failed.length === 0, failed);
    check('assets: no "missing image" warnings', warns.length === 0, warns);
    // SVG hygiene (DESIGN §3): well-formed XML, no <script>/<image>/<text>/external refs
    const svgs = [];
    const walk = d => { for (const f of fs.readdirSync(d)) { const q = path.join(d, f); if (fs.statSync(q).isDirectory()) walk(q); else if (f.endsWith('.svg')) svgs.push(q); } };
    walk(path.join(root, 'assets'));
    const bad = [];
    for (const f of svgs) {
      const t = fs.readFileSync(f, 'utf8'), rel = path.relative(root, f);
      if (/<script|<image|<text|<foreignObject|href="(?:https?:|\/\/)/i.test(t)) bad.push(rel + ': forbidden element/ref');
      const ok = await p.evaluate(t => { const d = new DOMParser().parseFromString(t, 'image/svg+xml'); return !d.querySelector('parsererror') && d.documentElement.nodeName === 'svg'; }, t);
      if (!ok) bad.push(rel + ': not well-formed');
    }
    check(`SVG hygiene: all ${svgs.length} SVGs well-formed, no script/image/text/external refs`, bad.length === 0, bad);
    check('assets: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ the four planet levels: render, particles, banner, warp, crossfade
  await section('weather', async () => {
    const fs = require('fs');
    const PAL = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../game/assets/default/levels/palette.json'), 'utf8'));
    const KEYS = ['dune', 'mesa', 'ring', 'night'];
    // what DESIGN §5 weather.js promises per level: [sprite, layer]
    const EXPECT = {
      dune: [['dust', 'room'], ['sparkle', 'room'], ['outside_leaf', 'outside']],
      mesa: [['dust', 'outside'], ['dust', 'room'], ['sparkle', 'room']],
      ring: [['seed', 'room'], ['dust', 'outside']],
      night: [['snowflake', 'outside'], ['seed', 'room']]
    };
    fs.mkdirSync(path.resolve(__dirname, '../out'), { recursive: true });
    for (let z = 0; z < 4; z++) {
      const key = KEYS[z];
      const p = await open({}, undefined);
      const failed = []; p.on('requestfailed', r => failed.push(r.url().replace(/^.*\/game\//, '')));
      await load(p, `mute=1&seed=7&autostart=1&level=${z}`);
      await waitMode(p, 'ready');
      const b0 = await p.evaluate(() => { const b = NOO.Game.renderer.banner; return b && { text: b.text, sub: b.sub, zone: b.zone }; });
      check(`${key}: level banner on Get Ready shows "${PAL[key].title}"`, b0 && b0.text === PAL[key].title && b0.zone === z, b0);
      await p.evaluate(() => NOO.debug.flap()); await waitMode(p, 'playing'); await calm(p);
      await sleep(1500);   // the Get Ready → level banner warp from a ?level=N start has settled
      await p.evaluate(() => NOO.Assets.restLoaded);
      await p.evaluate(() => { window._keys = new Set(); const A = NOO.Assets, s = A.sprite.bind(A); A.sprite = (k, a, b) => { window._keys.add(k); return s(k, a, b); };
        const R = NOO.Game.renderer, t = R._tile.bind(R); window._tiles = new Set(); R._tile = function (k) { window._tiles.add(k); return t.apply(R, arguments); }; });
      await sleep(2200);
      const r = await p.evaluate(() => {
        const w = NOO.debug.world, wx = NOO.debug.weather, R = NOO.Game.renderer;
        const parts = {}; for (const q of wx.particles) { const k = q.sprite + '/' + q.layer; parts[k] = (parts[k] || 0) + 1; }
        return { zone: w.zone, wx: wx.zone, vis: R.vis.cur, k: R.vis.k, parts, n: wx.particles.length, keys: [...window._keys].filter(k => /^p_/.test(k)), tiles: [...window._tiles] };
      });
      check(`${key}: world, weather and renderer all on level ${z}, crossfade settled (k = 1)`, r.zone === z && r.wx === z && r.vis === z && r.k === 1, r);
      const miss = EXPECT[key].filter(([sp, ly]) => !r.parts[sp + '/' + ly]);
      check(`${key}: weather particles present (${EXPECT[key].map(e => e.join('/')).join(', ')})`, miss.length === 0, { miss, parts: r.parts });
      const notDrawn = [...new Set(EXPECT[key].map(e => 'p_' + e[0]))].filter(k => !r.keys.includes(k));
      check(`${key}: those particle sprites are actually drawn`, notDrawn.length === 0, { notDrawn, drawn: r.keys });
      check(`${key}: outside art "outside_${key}" is drawn`, r.tiles.includes('outside_' + key), r.tiles);
      if (key === 'ring') {
        const sd = await p.evaluate(() => { const i = NOO.Assets.img.p_seed; return { ok: !!i && i.naturalWidth > 0, w: i && i.naturalWidth, src: i && i.src.replace(/^.*\/game\//, '') }; });
        check('ring: the "seed" sprite (sand-glow mote) loaded', sd.ok, sd);
      }
      if (key === 'night') check('night: twinkle stars in 3 depth layers', new Set(await p.evaluate(() => NOO.debug.weather.particles.filter(q => q.sprite === 'snowflake').map(q => Math.round((q.size || 0) / 4)))).size >= 2);
      // calm planet: no warp streaks while flying, no wind particles pushed
      const calmWarp = await p.evaluate(() => NOO.debug.weather.particles.filter(q => q.sprite === 'wind').length);
      check(`${key}: no warp/wind streaks during normal flight`, calmWarp === 0, calmWarp);
      // a level change starts the starry warp (wind streaks streaming right → left)
      await p.evaluate(() => { const w = NOO.debug.world; w.levelT = w.levelLen - 0.02; });
      await sleep(500);
      const st = await p.evaluate(() => { const a = NOO.debug.weather.particles.filter(q => q.sprite === 'wind'); return { n: a.length, vx: a.length ? Math.max(...a.map(q => q.vx || 0)) : 0 }; });
      check(`${key}: a level change streams warp streaks (right → left)`, st.n > 5 && st.vx < 0, st);
      await sleep(1200);
      const st2 = await p.evaluate(() => ({ warpT: NOO.debug.weather.warpT, n: NOO.debug.weather.particles.filter(q => q.sprite === 'wind').length }));
      await sleep(1500);
      const st3 = await p.evaluate(() => NOO.debug.weather.particles.filter(q => q.sprite === 'wind').length);
      check(`${key}: warp emission stops after ≈1.2 s and the last streaks fly off`, st2.warpT <= 0 && st3 === 0 && st3 <= st2.n, { st2, st3 });
      const png = await p.screenshot({ path: path.resolve(__dirname, `../out/weather-${z}-${key}.png`) });
      const pix = await p.evaluate(async b64 => { const i = new Image(); await new Promise(r => { i.onload = r; i.src = 'data:image/png;base64,' + b64; }); const c = document.createElement('canvas'); c.width = 64; c.height = 36; const g = c.getContext('2d'); g.drawImage(i, 0, 0, 64, 36); const d = g.getImageData(0, 0, 64, 36).data; const s = new Set(); for (let j = 0; j < d.length; j += 4) s.add((d[j] >> 4) + ',' + (d[j + 1] >> 4) + ',' + (d[j + 2] >> 4)); return s.size; }, png.toString('base64'));
      check(`${key}: frame is not blank (≥ 40 distinct colours in a 64×36 thumbnail)`, pix >= 40, pix);
      check(`${key}: no failed requests`, failed.length === 0, failed);
      check(`${key}: zero console errors`, p.errs.length === 0, p.errs);
      await p.context().close();
    }
    // crossfade: both weathers drawn while it runs, then only the new one
    const p = await open({}, undefined);
    await startPlaying(p);
    await p.evaluate(() => NOO.Assets.restLoaded);
    await p.evaluate(() => { const R = NOO.Game.renderer, t = R._tile.bind(R); window._fade = []; R._tile = function (k, tw, th, sc, y, al) { if (/^outside_/.test(k)) window._fade.push([R.vis.k, k, al == null ? 1 : +al.toFixed(3)]); return t.apply(R, arguments); }; });
    for (let z = 1; z <= 4; z++) {
      await p.evaluate(() => { window._fade.length = 0; const w = NOO.debug.world; w.levelT = w.levelLen - 0.02; });
      await p.waitForFunction(z => NOO.debug.world.level === z, z, { timeout: 4000 });
      const t0 = Date.now();
      const ok = await p.waitForFunction(() => NOO.Game.renderer.vis.k === 1 && NOO.Game.renderer.vis.prev === -1, null, { timeout: 4000 }).then(() => true, () => false);
      const ms = Date.now() - t0;
      const f = await p.evaluate(() => window._fade.slice());
      const from = KEYS[(z + 3) % 4], to = KEYS[z % 4];
      const mid = f.filter(e => e[0] > 0.15 && e[0] < 0.85);
      const both = mid.some(e => e[1] === 'outside_' + from && e[2] > 0 && e[2] < 1) && mid.some(e => e[1] === 'outside_' + to);
      const startI = f.findIndex(e => e[0] < 1);   // frames before the levelUp still show the old weather at k = 1
      const end = f.slice(startI < 0 ? f.length : startI).filter(e => e[0] === 1).map(e => e[1]);
      check(`crossfade ${from} → ${to}: completes (vis.k reaches 1) in ≈1.2 s`, ok && ms < 2000, { ok, ms });
      check(`crossfade ${from} → ${to}: both planets drawn mid-fade, old one fading out`, both, mid.slice(0, 4));
      check(`crossfade ${from} → ${to}: afterwards only the new planet is drawn`, end.length > 0 && end.every(k => k === 'outside_' + to), [...new Set(end)]);
      const bn = await p.evaluate(() => NOO.Game.renderer.banner);
      check(`crossfade ${from} → ${to}: banner names the new planet "${PAL[to].title}"`, bn && bn.text === PAL[to].title, bn);
      await calm(p);
    }
    check('crossfade: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ leaves flutter (DESIGN §5 leaf motion)
  await section('leaves', async () => {
    const p = await open({}, 'mute=1&seed=1');
    const sim = await p.evaluate(() => {
      const res = [];
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const w = new NOO.World({ seed, difficulty: 'normal', level: 0 }); w.reset(); w.noSpawn = true; w.flap();
        w.update(1 / 120); w.obstacles.length = 0; w.leaves.length = 0; w.cfg.gravity = 0;
        const c = w.cfg, l = w.addLeaf(1100, 250);
        let scrolled = 0, rmin = 1e9, rmax = -1e9, xmin = 1e9, xmax = -1e9, ymin = 1e9, ymax = -1e9, zc = 0, last = 0, bad = 0;
        const x0 = l.x, y0 = l.y, r0 = l.rot0;
        for (let i = 0; i < 6 * 120; i++) {
          w.pup.y = 470 - 60; w.pup.vy = 0; w.pup.hurtT = 0; w.batteries = w.maxBatteries;   // Nutmeg low, out of the way
          const s0 = w.scroll; w.update(1 / 120); scrolled += w.scroll - s0;
          if (!w.leaves.includes(l)) break;
          const rel = l.x - x0 + scrolled, th = l.rot - r0;
          rmin = Math.min(rmin, th); rmax = Math.max(rmax, th); xmin = Math.min(xmin, rel); xmax = Math.max(xmax, rel); ymin = Math.min(ymin, l.y); ymax = Math.max(ymax, l.y);
          if (Math.sign(th) !== Math.sign(last) && last !== 0) zc++; last = th;
          if (!(l.y >= c.leafYMin - 1 && l.y <= c.leafYMax + 1) || !isFinite(l.x + l.y + l.rot)) bad++;
        }
        res.push({ seed, amp: +((rmax - rmin) / 2).toFixed(3), sway: +((xmax - xmin) / 2).toFixed(2), hz: +(zc / 2 / 6).toFixed(2), drop: +(ymax - y0).toFixed(1), rise: +(y0 - ymin).toFixed(1), bad, clear: c.leafClear });
      }
      return res;
    });
    check('leaves: pendulum flutter amplitude 0.35–0.6 rad', sim.every(s => s.amp >= 0.33 && s.amp <= 0.62), sim.map(s => s.amp));
    check('leaves: flutter 0.7–1.1 Hz', sim.every(s => s.hz >= 0.6 && s.hz <= 1.2), sim.map(s => s.hz));
    check('leaves: side sway (world-relative) about 6–10 px', sim.every(s => s.sway >= 3 && s.sway <= 11), sim.map(s => s.sway));
    check('leaves: slow falling-leaf drift over 6 s stays under leafClear-ish (gentle zig-zag, no plunge)', sim.every(s => s.drop <= 30 && s.rise <= 12), sim.map(s => [s.drop, s.rise]));
    check('leaves: always inside the flyable band, finite', sim.every(s => s.bad === 0), sim);
    check('leaves: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ long high-speed bot run
  await section('soak', async () => {
    const p = await open({}, undefined);
    await load(p, 'bot=1&speed=16&autorestart=1&skill=0.3&autostart=1&mute=1&seed=5&diff=normal');   // Easy is tuned so a skill-0.3 bot rarely dies   // without autostart the bot only plays the title demo; skill 1 never dies in 16 game-minutes
    await sleep(500);
    await p.evaluate(() => {
      const G = NOO.Game, h = G.handleEvents; window._soak = { ev: {}, levelUps: 0, maxMult: 1, badCombo: [], badLeafScore: [], wind: 0, maxDx: 0 };
      G.handleEvents = function (evts) {
        const S = window._soak;
        for (const e of evts) {
          S.ev[e.type] = (S.ev[e.type] || 0) + 1;
          if (e.type === 'levelUp' && !e.skip) S.levelUps++;
          if (e.type === 'leaf' && e.score !== e.mult) S.badLeafScore.push(e);
          if (e.type === 'gust' || e.type === 'gustWarn') S.wind++;
          if ((e.type === 'combo' || e.type === 'multUp' || e.type === 'multDown') && !(e.mult >= 1 && e.mult <= 5)) S.badCombo.push(e);
          if (e.type === 'multUp') S.maxMult = Math.max(S.maxMult, e.mult);
        }
        return h.apply(this, arguments);
      };
      setInterval(() => { const w = G.world; if (!w || !w.pup) return; const S = window._soak, c = w.combo; S.maxDx = Math.max(S.maxDx, Math.abs(w.pup.x - w.cfg.pupX));
        if (!(c.mult >= 1 && c.mult <= 5 && c.pips >= 0 && c.pips <= 4 && (c.pips < 4 || c.mult === 5))) S.badCombo.push({ mult: c.mult, pips: c.pips }); }, 16);
    });
    let maxP = 0, maxFx = 0, modes = new Set(), bad = [];
    const t0 = Date.now();
    while (Date.now() - t0 < SOAK_S * 1000) {
      await sleep(1000);
      const s = await p.evaluate(() => { const s = NOO.debug.getState(); return { p: s.particles, fx: s.fx, mode: s.mode, score: s.score, b: s.batteries, y: s.pup.y, obs: s.obstacles.length, leaves: s.leaves.length }; });
      maxP = Math.max(maxP, s.p); maxFx = Math.max(maxFx, s.fx); modes.add(s.mode);
      if (!(s.y > 0 && s.y < 540) || s.obs > 40 || s.leaves > 80 || s.b < 0 || s.b > 4) bad.push(s);
    }
    const st = await p.evaluate(() => JSON.parse(JSON.stringify(NOO.debug.stats)));
    const ls = await p.evaluate(() => Object.keys(localStorage).filter(k => /^noo:best_/.test(k)));
    console.log('   soak stats: games ' + st.games + ', scores ' + JSON.stringify(st.scores.slice(0, 12)) + ', levels ' + JSON.stringify(st.levels.slice(0, 12)) + ', max particles ' + maxP + ', max fx ' + maxFx);
    check('soak: several games completed (≥ 3)', st.games >= 3, { games: st.games, modes: [...modes] });
    check('soak: zero console errors', p.errs.length === 0 && st.errors.length === 0, { errs: p.errs.slice(0, 3), stats: st.errors.slice(0, 3) });
    check('soak: particles ≤ 260', maxP <= 260, maxP);
    check('soak: juice effects bounded (≤ 120)', maxFx <= 120, maxFx);
    check('soak: world state sane (pup on screen, batteries 0..3, entity counts bounded)', bad.length === 0, bad.slice(0, 3));
    check('soak: stats sane (scores/times/levels per game)', st.scores.length === st.games && st.scores.every(x => Number.isInteger(x) && x >= 0) && st.times.every(x => x > 0) && st.levels.every(x => Number.isInteger(x) && x >= 0) && st.flaps > 0, { scores: st.scores.slice(0, 8), times: st.times.slice(0, 8) });
    check('soak: bot runs never save a best score', ls.length === 0, ls);
    const so = await p.evaluate(() => window._soak);
    console.log('   soak combo: ' + JSON.stringify({ ev: so.ev, maxMult: so.maxMult, levelUps: so.levelUps, maxDx: +so.maxDx.toFixed(1) }));
    check('soak: the combo meter works in real play (multUp, multDown and comboMiss all happened)', (so.ev.multUp || 0) >= 3 && (so.ev.multDown || 0) >= 1 && (so.ev.comboMiss || 0) >= 1 && so.maxMult >= 3, { ev: so.ev, maxMult: so.maxMult });
    check('soak: combo state always valid (×1..×5, pips 0..4, full pips only at ×5)', so.badCombo.length === 0, so.badCombo.slice(0, 3));
    check('soak: every leaf scored exactly its multiplier', so.badLeafScore.length === 0, so.badLeafScore.slice(0, 3));
    check('soak: no wind gusts any more (no gust/gustWarn events), Nutmeg stays near home x (knock-back only, ≤ 25 px)', so.wind === 0 && so.maxDx <= 25, { wind: so.wind, maxDx: so.maxDx });
    check('soak: errors array of the game stays empty', st.errors.length === 0, st.errors.slice(0, 2));
    await p.context().close();
    // the exact flags of the brief (skill 1 bot, Easy): it should fly through every chapter and round 2
    const q = await open({}, undefined);
    await load(q, 'bot=1&speed=16&autorestart=1&autostart=1');
    const seen = new Set(); let maxLevel = 0, maxM = 1;
    const t1 = Date.now();
    while (Date.now() - t1 < Math.max(20, SOAK_S / 2) * 1000) {
      await sleep(500);
      const s = await q.evaluate(() => { const w = NOO.debug.world; return { z: w.zone, l: w.level, k: NOO.Game.renderer.vis.k, m: w.combo.mult }; });
      seen.add(s.z); maxLevel = Math.max(maxLevel, s.l); maxM = Math.max(maxM, s.m);
    }
    const st2 = await q.evaluate(() => JSON.parse(JSON.stringify(NOO.debug.stats)));
    check('soak (?bot=1&speed=16&autorestart=1): all 4 planets reached, then round 2', seen.size === 4 && maxLevel >= 4, { seen: [...seen], maxLevel, games: st2.games });
    check('soak (?bot=1&speed=16&autorestart=1): skill-1 bot builds a ×5 crown (prefers leaf lines)', maxM === 5, maxM);
    check('soak (?bot=1&speed=16&autorestart=1): zero console errors', q.errs.length === 0 && st2.errors.length === 0, { errs: q.errs.slice(0, 3), st: st2.errors.slice(0, 2) });
    await q.context().close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('\nFailures:\n - ' + failures.join('\n - ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
