// Functional QA suite for Ziggy's Windy Wood (Playwright + Chromium, file:// URL).
// Run from the project folder:  node tests/e2e/functional.js        (≈ 8 min; prints PASS/FAIL per check)
// Sections: menus, focus, inputs, scoring, settings, pictures, layout, wind, autopause, doubletap, text, assets, weather, gemwind, soak
// Optional: node tests/e2e/functional.js --only=wind,scoring        (run some sections)
//           --soak=60                                               (seconds of the high-speed bot run)
// Exit code 1 when any check fails. The suite never changes the game; it drives it through the
// test hooks of docs/DESIGN.md §6 (URL params + window.ZWW.debug) and real input events.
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
  await p.waitForFunction(() => window.ZWW && ZWW.debug && ZWW.debug.mode && ZWW.debug.mode !== 'boot', null, { timeout: 15000 });
  await instrument(p);
}
// count calls of Game.flap / Game.startGame: the world's 50 ms flap cooldown would hide double inputs
async function instrument(p) {
  await p.evaluate(() => {
    const G = ZWW.Game; if (G._qa) return; G._qa = true;
    G._flapCalls = 0; G._startCalls = 0;
    const f = G.flap, s = G.startGame;
    G.flap = function () { G._flapCalls++; return f.apply(this, arguments); };
    G.startGame = function () { G._startCalls++; return s.apply(this, arguments); };
  });
}
const mode = p => p.evaluate(() => ZWW.debug.mode);
const waitMode = (p, m, t) => p.waitForFunction(m => ZWW.debug.mode === m, m, { timeout: t || 8000 }).then(() => true, () => false);
const counts = p => p.evaluate(() => ({ calls: ZWW.Game._flapCalls, flaps: ZWW.debug.world.stats.flaps, starts: ZWW.Game._startCalls, mode: ZWW.debug.mode, phase: ZWW.debug.world.phase }));
const current = p => p.evaluate(() => ZWW.UI.current);
// keep Ziggy floating still in an empty factory (no gravity, no obstacles)
const calm = p => p.evaluate(() => {
  const w = ZWW.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.gems.length = 0;
  w.cfg.gravity = 0; w.pup.vy = 0; w.pup.y = 250; w.pup.prevY = 250; w.pup.hurtT = 0; w.batteries = 3;
});
const repose = p => p.evaluate(() => { const w = ZWW.debug.world; w.pup.vy = 0; w.pup.y = 250; w.batteries = 3; w.pup.hurtT = 0; });
async function startPlaying(p, query) {
  await load(p, 'mute=1&seed=7&autostart=1' + (query ? '&' + query : ''));
  await waitMode(p, 'ready');
  await p.evaluate(() => ZWW.debug.flap());
  await waitMode(p, 'playing');
  await calm(p);
}
// the real path to game over: last battery lost on the counter → down → over
async function forceOver(p) {
  await p.evaluate(() => {
    const w = ZWW.debug.world; w.cfg.gravity = 1250; w.noSpawn = true; w.obstacles.length = 0;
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
    const demo = await p.evaluate(() => ({ phase: ZWW.debug.world.phase, bot: !!ZWW.Game.bot, t: ZWW.debug.world.t }));
    check('title: bot demo is flying', demo.phase === 'playing' && demo.bot && demo.t > 0.5, demo);
    // Assets.loadAll() calls renderer.prewarm(1) when the late zone art arrives; that can run before the first resize()
    const early = await p.evaluate(() => { try { const R = new ZWW.Renderer(document.createElement('canvas')); R._layer('room_wall', 1200, 540); return 'ok'; } catch (e) { return String(e); } });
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
    check('Play button → ready (Get Ready hover)', await mode(p) === 'ready' && await p.evaluate(() => ZWW.debug.world.phase) === 'ready');
    check('Play: HUD visible', await p.isVisible('#btnPause') && await p.isVisible('#btnMuteHud'));
    await p.keyboard.press('Escape'); await sleep(150);
    check('Esc in ready → paused', await mode(p) === 'paused' && await current(p) === 'scrPause');
    await p.keyboard.press('Escape'); await sleep(150);
    check('Esc in pause → back to ready', await mode(p) === 'ready' && await current(p) === null);

    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    check('Space → playing', await mode(p) === 'playing');
    await p.keyboard.press('Escape'); await sleep(150);
    const t1 = await p.evaluate(() => ZWW.debug.world.t);
    await sleep(500);
    const t2 = await p.evaluate(() => ZWW.debug.world.t);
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
    const id0 = await p.evaluate(() => ZWW.debug.world.seed + ':' + ZWW.debug.world.t.toFixed(3));
    await p.click('#btnRestart'); await sleep(150);
    check('pause → Restart → fresh run in ready', await mode(p) === 'ready' && await p.evaluate(() => ZWW.debug.world.t) === 0, id0);
    await p.keyboard.press('Escape'); await sleep(100);
    await p.click('#btnPauseMenu'); await sleep(200);
    check('pause → Main Menu → title', await mode(p) === 'title' && await current(p) === 'scrTitle');

    // game over screen
    await p.click('#btnPlay'); await sleep(100);
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    check('game over reached', await forceOver(p));
    check('game over screen shown', await current(p) === 'scrOver' && await p.isVisible('#scrOver'));
    const ot = await p.textContent('#scrOver .over-title');
    check('game over title fits the forest story (no factory/kitchen words)', !/soup|kitchen|pot|ladle|factory|conveyor|rusty|fox/i.test(ot), ot);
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
    await p.evaluate(() => { ZWW.Game._startCalls = 0; });
    await p.keyboard.press('Enter'); await sleep(250);
    c = await counts(p);
    check('Enter on focused Play: starts exactly once, no puff', c.starts === 1 && c.mode === 'ready' && c.phase === 'ready' && c.flaps === 0, c);
    await p.keyboard.press('Escape'); await sleep(100); await p.click('#btnPauseMenu'); await sleep(300);
    await p.focus('#btnHow');
    await p.evaluate(() => { ZWW.Game._startCalls = 0; });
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
    await p.evaluate(() => ZWW.debug.setSpeed(1));
    await p.evaluate(() => {
      const w = ZWW.debug.world; w.cfg.gravity = 1250; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 441; w.pup.vy = 400;
      // react the instant the Game Over screen appears
      window._overSeen = 0; const id = setInterval(() => { if (ZWW.debug.mode === 'over') { window._overSeen = performance.now(); clearInterval(id); } }, 1);
    });
    await waitMode(p, 'over', 15000);
    await p.evaluate(() => { ZWW.Game._startCalls = 0; });
    for (const k of ['Enter', 'Space', 'Enter', 'Space']) { await p.keyboard.press(k); await sleep(40); }
    await p.click('#btnAgain');
    const lock = await p.evaluate(() => ({ m: ZWW.debug.mode, s: ZWW.Game._startCalls, dt: performance.now() - window._overSeen }));
    check('restart lock: Enter/Space/click within 0.7 s do not restart', lock.m === 'over' && lock.s === 0 && lock.dt < 700, lock);
    await sleep(600);
    check('game over: Play Again has focus', await p.evaluate(() => document.activeElement && document.activeElement.id) === 'btnAgain');
    await p.keyboard.press('Space'); await sleep(250);
    c = await counts(p);
    check('Space on focused Play Again after 0.7 s: restarts exactly once, no puff', c.starts === 1 && c.mode === 'ready' && c.phase === 'ready' && c.flaps === 0, c);
    // Enter path
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await forceOver(p); await sleep(800);
    await p.evaluate(() => { ZWW.Game._startCalls = 0; });
    await p.keyboard.press('Enter'); await sleep(250);
    c = await counts(p);
    check('Enter on focused Play Again: restarts exactly once, no puff', c.starts === 1 && c.mode === 'ready' && c.flaps === 0, c);
    // Menu button focused on game over: Enter activates Menu (not Play Again)
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await forceOver(p); await sleep(800);
    await p.focus('#btnOverMenu');
    await p.evaluate(() => { ZWW.Game._startCalls = 0; });
    await p.keyboard.press('Enter'); await sleep(250);
    check('Enter on focused Menu (game over) → title, no restart', await mode(p) === 'title' && (await counts(p)).starts === 0);
    // HUD button focused by a mouse click must not eat or double Space
    await p.keyboard.press('Enter'); await sleep(100);
    await p.keyboard.press('Space'); await sleep(100); await calm(p);
    const m0 = await p.evaluate(() => ZWW.Audio.muted);
    await p.click('#btnMuteHud'); await sleep(100);
    const m1 = await p.evaluate(() => ZWW.Audio.muted);
    let c0 = await counts(p);
    await p.keyboard.press('Space'); await sleep(150);
    let c1 = await counts(p);
    const m2 = await p.evaluate(() => ZWW.Audio.muted);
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
      check(`${dev}: touch device detected`, await t.evaluate(() => ZWW.Game.isTouch && document.body.classList.contains('touch')));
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
      a = await counts(t); const mu0 = await t.evaluate(() => ZWW.Audio.muted);
      await t.touchscreen.tap(...await center('#btnMuteHud')); await sleep(200);
      b = await counts(t); const mu1 = await t.evaluate(() => ZWW.Audio.muted);
      check(`${dev}: tapping HUD mute toggles once, never puffs`, b.calls === a.calls && mu1 !== mu0, { a, b, mu0, mu1 });
      await sleep(700);
      await t.touchscreen.tap(...await center('#btnMuteHud')); await sleep(700);
      check(`${dev}: second mute tap toggles back`, await t.evaluate(() => ZWW.Audio.muted) === mu0);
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
    await t.evaluate(() => ZWW.debug.toTitle ? ZWW.debug.toTitle() : ZWW.Game.toTitle()); await sleep(300);
    await t.evaluate(() => { ZWW.Game._startCalls = 0; ZWW.Game._flapCalls = 0; });
    await t.touchscreen.tap(px, py); await sleep(60); await t.touchscreen.tap(px, py); await sleep(300);
    c = await counts(t);
    check('touch: double tap on Play → started exactly once (2nd tap may only puff once)', c.starts === 1 && c.calls <= 1 && (c.mode === 'ready' || c.mode === 'playing'), c);
    if (c.mode === 'ready') { await t.evaluate(() => ZWW.debug.flap()); await waitMode(t, 'playing'); }
    await calm(t);
    await forceOver(t);
    await t.evaluate(() => { ZWW.Game._startCalls = 0; });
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
      const w = ZWW.debug.world, s0 = w.score, l0 = w.gemCount;
      w.addGem(w.pup.x + 4, w.pup.y, 'long'); w.update(1 / 120);
      return { ds: w.score - s0, dl: w.gemCount - l0, left: w.gems.length };
    });
    check('gem: +1 score, +1 gem, gem removed', r.ds === 1 && r.dl === 1 && r.left === 0, r);
    r = await p.evaluate(() => {
      const w = ZWW.debug.world, s0 = w.score, p0 = w.passed;
      w.spawn('stack', { x: w.pup.x - 200, pieces: ['stump'] }); w.update(1 / 120);
      const a = { ds: w.score - s0, dp: w.passed - p0 };
      w.update(1 / 120); a.ds2 = w.score - s0;
      w.obstacles.length = 0; return a;
    });
    check('pass: +1 score once per obstacle', r.ds === 1 && r.dp === 1 && r.ds2 === 1, r);
    r = await p.evaluate(() => {
      const w = ZWW.debug.world; w.pup.y = 184; w.pup.vy = 0;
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
      const w = ZWW.debug.world; w.batteries = 3; w.pup.hurtT = 0;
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
      const w = ZWW.debug.world, N = w.cfg.gemsPerBattery, M = w.maxBatteries; w.batteries = M - 1; w.gemCount = N - 1; w.pup.hurtT = 0;
      w.addGem(w.pup.x, w.pup.y); w.update(1 / 120);
      const a = { N, M, b15: w.batteries - (M - 3), ev: w.events.some(e => e.type === 'battery') };
      w.gemCount = 2 * N - 1; w.addGem(w.pup.x, w.pup.y); w.update(1 / 120); a.full30 = w.batteries - (M - 3);
      w.batteries = 1; w.gemCount = N; w.addGem(w.pup.x, w.pup.y); w.update(1 / 120); a.b16 = w.batteries;
      w.batteries = 3; return a;
    });
    check('battery back on every cfg.gemsPerBattery-th gem', r.b15 === 3 && r.ev, r);
    check('battery stays at max (full)', r.full30 === 3, r);
    check('no battery on a non-multiple', r.b16 === 1, r);
    await sleep(300);
    const hudLeft = await p.evaluate(() => ZWW.debug.world.batteries);
    check('battery count restored for the next checks', hudLeft === 3);

    // weather level change: +5 for a clean level, soft weather crossfade (DESIGN §5, FADE_T 1.2 s), banner = level name
    const PAL = JSON.parse(require('fs').readFileSync(path.resolve(__dirname, '../../game/assets/default/levels/palette.json'), 'utf8'));
    const NAMES = ['sunny', 'rainy', 'windy', 'snowy'].map(z => PAL[z] && PAL[z].title);
    const RNAMES = await p.evaluate(() => ZWW.Renderer.ZONE_INFO.map(z => z.name));
    check('level names: renderer ZONE_INFO matches palette.json titles (Sunny Glade, Rainy Hollow, Windy Ridge, Snowy Moonwood)', JSON.stringify(RNAMES) === JSON.stringify(['Sunny Glade', 'Rainy Hollow', 'Windy Ridge', 'Snowy Moonwood']) && JSON.stringify(NAMES) === JSON.stringify(RNAMES), { NAMES, RNAMES });
    const lv = await p.evaluate(() => { const w = ZWW.debug.world; w.levelBumps = 0; const s = w.score; w.levelT = w.levelLen - 0.05; return s; });
    await p.waitForFunction(() => ZWW.debug.world.level === 1, null, { timeout: 3000 });
    let turn = await p.evaluate(() => { const v = ZWW.Game.renderer.vis; return { prev: v.prev, cur: v.cur, k: v.k }; });
    await sleep(150);
    r = await p.evaluate(() => { const w = ZWW.debug.world, R = ZWW.Game.renderer; return { level: w.level, zone: w.zone, score: w.score, banner: R.banner && R.banner.text, sub: R.banner && R.banner.sub, vis: R.vis.cur, k: R.vis.k, prev: R.vis.prev, wx: ZWW.debug.weather.zone, len: w.levelLen, txt: R.texts.map(t => t.text) }; });
    check('level change after levelLen (60 s)', r.level === 1 && r.zone === 1 && r.len === 60, r);
    check('clean level: +5 bonus and "No bumps! +5" text', r.score === lv + 5 && r.txt.includes('No bumps! +5'), { before: lv, r });
    check('level change: banner shows the weather name "Rainy Hollow" (no chapter/factory words)', r.banner === 'Rainy Hollow' && !/chapter|paint|factory/i.test(r.sub || ''), r);
    check('level change: weather crossfade running (prev sunny → rainy, 0 < k < 1)', turn.prev === 0 && turn.cur === 1 && turn.k < 1 && r.prev === 0 && r.k > turn.k && r.k < 1, { turn, r });
    check('level change: renderer + weather switch to rainy', r.vis === 1 && r.wx === 1, r);
    await p.waitForFunction(() => ZWW.Game.renderer.vis.k === 1, null, { timeout: 5000 }).catch(() => {});
    r = await p.evaluate(() => { const v = ZWW.Game.renderer.vis, b = ZWW.Game.renderer.banner; return { prev: v.prev, k: v.k, bt: b && b.t }; });
    check('crossfade completes (vis.k reaches 1, prev cleared) ≈1.2 s after the change', r.k === 1 && r.prev === -1 && r.bt > 1.0 && r.bt < 1.7, r);
    await p.waitForFunction(() => !ZWW.Game.renderer.banner, null, { timeout: 5000 }).catch(() => {});
    check('weather banner gone after ~2.4 s', await p.evaluate(() => ZWW.Game.renderer.banner === null));
    const lv2 = await p.evaluate(() => { const w = ZWW.debug.world; w.levelBumps = 1; const s = w.score; w.levelT = w.levelLen - 0.05; return s; });
    await sleep(400);
    r = await p.evaluate(() => ({ level: ZWW.debug.world.level, score: ZWW.debug.world.score, banner: ZWW.Game.renderer.banner && ZWW.Game.renderer.banner.text, sub: ZWW.Game.renderer.banner && ZWW.Game.renderer.banner.sub }));
    check('level with a bump: no bonus, banner "Windy Ridge"', r.level === 2 && r.score === lv2 && r.banner === 'Windy Ridge', { lv2, r });
    await p.evaluate(() => ZWW.debug.gotoLevel(3));
    await sleep(1200);
    r = await p.evaluate(() => { const w = ZWW.debug.world; return { zone: w.zone, dark: w.darkness, vis: ZWW.Game.renderer.vis.cur, wx: ZWW.debug.weather.zone, banner: ZWW.Game.renderer.banner && ZWW.Game.renderer.banner.text, sub: ZWW.Game.renderer.banner && ZWW.Game.renderer.banner.sub }; });
    check('gotoLevel(3): "Snowy Moonwood" night, darkness > 0.5', r.zone === 3 && r.dark > 0.5 && r.vis === 3 && r.wx === 3 && r.banner === 'Snowy Moonwood', r);
    await p.evaluate(() => { ZWW.debug.world.levelT = 40; });
    await sleep(200);
    r = await p.evaluate(() => ZWW.debug.world.darkness);
    check('deep night: darkness ≈ 0.62', Math.abs(r - 0.62) < 0.01, r);
    await p.evaluate(() => ZWW.debug.gotoLevel(4));
    await sleep(300);
    r = await p.evaluate(() => ({ zone: ZWW.debug.world.zone, loop: ZWW.debug.world.loop, dark: ZWW.debug.world.darkness, banner: ZWW.Game.renderer.banner }));
    check('after the snowy: round 2 sunny, light again, banner "Sunny Glade" + "Round 2"', r.zone === 0 && r.loop === 1 && r.dark < 0.05 && r.banner && r.banner.text === 'Sunny Glade' && /Round 2/.test(r.banner.sub), r);

    // 0 batteries → down → over
    await p.evaluate(() => ZWW.debug.gotoLevel(0));
    await calm(p);
    r = await p.evaluate(() => {
      const w = ZWW.debug.world; w.cfg.gravity = 1250; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 184; w.score = 57;
      w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true }); w.update(1 / 120);
      return { phase: w.phase, b: w.batteries, ev: w.events.map(e => e.type) };
    });
    check('last battery → phase down', r.phase === 'down' && r.b === 0 && r.ev.includes('down'), r);
    await sleep(150);
    const flapDown = await p.evaluate(() => { const a = ZWW.debug.world.stats.flaps; ZWW.debug.flap(); return ZWW.debug.world.stats.flaps - a; });
    check('no puffing while powered down', flapDown === 0);
    check('down → game over screen', await waitMode(p, 'over', 10000) && await current(p) === 'scrOver');
    r = await p.evaluate(() => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, medal: document.getElementById('medal').className, name: document.getElementById('medalName').textContent, stats: document.getElementById('overStats').textContent }));
    check('game over shows score, best, silver medal for 57', r.score === '57' && /^\d+$/.test(r.best) && r.medal.includes('silver') && /Silver/.test(r.name) && /Reached/.test(r.stats), r);
    check('scoring: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();

    // medal thresholds
    const q = await open({}, 'mute=1&seed=1');
    const med = await q.evaluate(() => [0, 19, 20, 49, 50, 99, 100, 179, 180].map(s => { ZWW.UI.showGameOver({ score: s, best: s, newBest: false, gems: 0, passed: 0, bumps: 0, clean: 0, reached: 'x' }); return document.getElementById('medal').className.replace('medal ', ''); }));
    check('medals: none<20, bronze 20, silver 50, gold 100, platinum 180', JSON.stringify(med) === JSON.stringify(['none', 'none', 'bronze', 'bronze', 'silver', 'silver', 'gold', 'gold', 'platinum']), med);
    await q.context().close();
  });

  // ------------------------------------------------------------------ settings + best score persistence
  await section('settings', async () => {
    const p = await open({}, 'seed=7');
    const ls = () => p.evaluate(() => Object.fromEntries(Object.keys(localStorage).filter(k => k.startsWith('zww:')).map(k => [k, localStorage.getItem(k)])));
    check('first run: Easy, sound + music on', JSON.stringify(await p.evaluate(() => ZWW.Game.settings)) === JSON.stringify({ sfx: true, music: true, muted: false, difficulty: 'easy' }));
    await p.click('#btnSettings'); await sleep(200);
    await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)');
    await p.click('#setDifficulty button[data-v=hard]'); await sleep(100);
    check('settings UI: hard is highlighted', await p.evaluate(() => document.querySelector('#setDifficulty .on').dataset.v) === 'hard');
    await p.reload(); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    let s = await p.evaluate(() => ZWW.Game.settings);
    check('settings persist across reload (sfx off, music off, hard)', s.sfx === false && s.music === false && s.difficulty === 'hard', s);
    await p.click('#btnSettings'); await sleep(200);
    check('settings UI reflects saved values after reload', await p.evaluate(() => !document.getElementById('setSfx').checked && !document.getElementById('setMusic').checked && document.querySelector('#setDifficulty .on').dataset.v === 'hard'));
    await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)'); await p.click('#setDifficulty button[data-v=easy]');
    await p.keyboard.press('Escape');
    await p.keyboard.press('KeyM'); await sleep(100);
    check('M mutes and saves', await p.evaluate(() => ZWW.Game.settings.muted && ZWW.Audio.muted) && JSON.parse((await ls())['zww:settings']).muted === true);
    await p.reload(); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    check('mute persists across reload', await p.evaluate(() => ZWW.Game.settings.muted && ZWW.Audio.muted));
    await p.keyboard.press('KeyM'); await sleep(100);
    check('M again unmutes and saves', await p.evaluate(() => !ZWW.Game.settings.muted && !ZWW.Audio.muted) && JSON.parse((await ls())['zww:settings']).muted === false);
    // ?mute=1 never written
    await p.goto(GAME + '?mute=1&seed=7'); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    check('?mute=1 mutes audio', await p.evaluate(() => ZWW.Audio.muted && ZWW.Game.urlMute));
    await p.click('#btnSettings'); await sleep(150); await p.click('#setDifficulty button[data-v=normal]'); await p.click('#setDifficulty button[data-v=easy]'); await p.keyboard.press('Escape');
    check('?mute=1 is not saved into settings', JSON.parse((await ls())['zww:settings']).muted === false);
    await p.keyboard.press('KeyM'); await sleep(100);
    check('?mute=1 then M: sound on, nothing muted saved', await p.evaluate(() => !ZWW.Audio.muted) && JSON.parse((await ls())['zww:settings']).muted === false);
    await p.goto(GAME + '?seed=7'); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    check('after a ?mute=1 visit a normal load is not muted', await p.evaluate(() => !ZWW.Audio.muted));
    // volume (extras.js): zww:volume, survives a reload, the − / + buttons step by 10 %
    await p.click('#btnSettings'); await sleep(200);
    check('Settings has a Volume row (default 100 %)', await p.isVisible('#setVolume') && await p.textContent('#setVolumeVal') === '100%');
    await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]'); await sleep(100);
    check('Volume − three times → 70 %, saved as zww:volume 0.70', await p.textContent('#setVolumeVal') === '70%' && (await ls())['zww:volume'] === '0.70', await ls());
    await p.evaluate(() => { const r = document.getElementById('setVolume'); r.value = 35; r.dispatchEvent(new Event('input', { bubbles: true })); });
    check('Volume slider → 35 % (snapped to 5) saved', (await ls())['zww:volume'] === '0.35');
    await p.reload(); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    await p.click('#btnSettings'); await sleep(200);
    check('Volume persists across reload (35 %)', await p.textContent('#setVolumeVal') === '35%' && await p.evaluate(() => Math.abs(DailyExtras.volume() - 0.35) < 1e-6));
    const vplay = await p.evaluate(() => { ZWW.Audio.unlock(); return ZWW.Audio.volume != null ? ZWW.Audio.volume : (ZWW.Audio.opts && ZWW.Audio.opts.volume); });
    check('saved volume applied to ZWW.Audio', vplay != null && Math.abs(vplay - 0.35) < 1e-6, vplay);
    await p.evaluate(() => DailyExtras.setVolume(1)); await p.keyboard.press('Escape');
    // test flags never written into settings
    const before = (await ls())['zww:settings'];
    for (const qy of ['diff=hard', 'speed=4', 'mute=1&diff=normal', 'level=2&bot=1']) {
      await p.goto(GAME + '?' + qy + '&autostart=1'); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode !== 'boot');
      await sleep(300);
      await p.evaluate(() => { ZWW.Game.pause && ZWW.Game.pause(); ZWW.Game.setSetting('sfx', true); });   // any real save while a flag is on
      const st = JSON.parse((await ls())['zww:settings']);
      check(`?${qy}: flags not saved (difficulty/muted unchanged)`, st.difficulty === JSON.parse(before).difficulty && st.muted === JSON.parse(before).muted && !('speed' in st) && !('bot' in st) && !('level' in st), st);
    }
    await p.goto(GAME + '?seed=7'); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');

    // best score per difficulty (an untouched run: no test flags)
    await p.evaluate(() => { localStorage.removeItem('zww:best_easy'); localStorage.removeItem('zww:best_normal'); localStorage.removeItem('zww:best_hard'); });
    await p.goto(GAME + '?mute=1'); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    const play = async score => {
      await p.click('#btnPlay'); await sleep(100); await p.keyboard.press('Space'); await sleep(100);
      await p.evaluate(sc => { const w = ZWW.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.score = sc; }, score);
      await forceOver(p); await sleep(300);
      return p.evaluate(() => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
    };
    let o = await play(7);
    check('real run on Easy: best saved (7) + NEW!', (await ls())['zww:best_easy'] === '7' && o.best === '7' && o.nb, { o, ls: await ls() });
    await sleep(600); await p.click('#btnOverMenu'); await sleep(200);
    o = await play(4);
    check('lower score keeps best 7, no NEW!', (await ls())['zww:best_easy'] === '7' && o.best === '7' && !o.nb, o);
    await sleep(600); await p.click('#btnOverMenu'); await sleep(200);
    await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=normal]'); await p.keyboard.press('Escape'); await sleep(100);
    check('title best follows difficulty (Normal → 0)', await p.textContent('#bestTitle') === '0');
    o = await play(3);
    let L = await ls();
    check('best saved per difficulty (normal 3, easy 7)', L['zww:best_normal'] === '3' && L['zww:best_easy'] === '7', L);
    await sleep(600); await p.click('#btnOverMenu'); await sleep(200);
    await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=easy]'); await p.keyboard.press('Escape'); await sleep(100);
    check('title best shows Easy best 7', await p.textContent('#bestTitle') === '7');
    // tainted runs
    for (const qy of ['bot=1&skill=0', 'speed=2', 'level=1', 'diff=easy']) {
      await p.goto(GAME + '?mute=1&autostart=1&' + qy); await p.waitForFunction(() => ZWW.debug && (ZWW.debug.mode === 'ready' || ZWW.debug.mode === 'playing'));
      if (!qy.startsWith('bot')) { await p.evaluate(() => ZWW.debug.flap()); }
      await waitMode(p, 'playing');
      await p.evaluate(() => { const w = ZWW.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.score = 99; ZWW.debug.setBot(false); });
      await forceOver(p); await sleep(300);
      L = await ls();
      const shown = await p.evaluate(() => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
      check(`?${qy} run never saves a best (easy stays 7)`, L['zww:best_easy'] === '7' && !L['zww:best_hard'] && shown.best !== '99' && !shown.nb, { L, shown });
    }
    await p.goto(GAME + '?mute=1&autostart=1'); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'ready');
    await p.evaluate(() => ZWW.debug.flap()); await waitMode(p, 'playing');
    await p.evaluate(() => { const w = ZWW.debug.world; w.noSpawn = true; w.obstacles.length = 0; w.score = 99; ZWW.debug.setSpeed(2); ZWW.debug.setSpeed(1); });
    await forceOver(p); await sleep(200);
    check('debug.setSpeed during a run taints it', (await ls())['zww:best_easy'] === '7');
    // reset best: two taps
    await p.goto(GAME + '?mute=1'); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    await p.click('#btnSettings'); await sleep(150);
    await p.click('#btnResetBest'); await sleep(100);
    L = await ls();
    check('reset best: first tap only arms ("Sure?")', L['zww:best_easy'] === '7' && await p.textContent('#btnResetBest') === 'Sure?');
    await sleep(3300);
    check('reset best: disarms after 3 s', await p.textContent('#btnResetBest') === 'Reset');
    await p.click('#btnResetBest'); await sleep(100);
    check('reset best: a single tap after disarm does not clear', (await ls())['zww:best_easy'] === '7');
    await p.click('#btnResetBest'); await sleep(150);
    L = await ls();
    check('reset best: second tap clears every difficulty', !L['zww:best_easy'] && !L['zww:best_normal'] && !L['zww:best_hard'], L);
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
    check('Change Pictures: 3 slots (Ziggy, Gems, the forest background)', /^Ziggy\|Gems\|[^|]+$/.test(slotNames), slotNames);
    check('Change Pictures: background slot is named for the forest, not the fork\'s "Factory wall"', !/factory/i.test(slotNames) && /forest|wood/i.test(slotNames), slotNames);
    // the default background preview should show the outside view through the windows (window opening at preview x≈150, y≈80)
    const pv = await p.evaluate(() => { const c = document.querySelector('#slotGrid .slot:nth-child(3) .prev canvas'); if (!c) return 'no canvas'; try { return c.getContext('2d').getImageData(150, 80, 1, 1).data[3]; } catch (e) { return 'tainted'; } });
    check('forest background preview shows the outside view in the windows (not see-through)', pv === 255 || pv === 'tainted', pv);
    let t = await pick(0, { name: 'pup.png', mimeType: 'image/png', buffer: png });
    let r = await p.evaluate(() => ({ has: !!ZWW.Assets.custom.pup, shape: ZWW.Storage.get('shape_pup'), w: ZWW.Assets.custom.pup && ZWW.Assets.custom.pup.width, tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent }));
    check('transparent PNG → Ziggy custom, kept whole (fit)', r.has && r.shape === 'fit' && r.w === 300 && /Your picture/.test(r.tag) && /saved/.test(t), { r, t });
    t = await pick(1, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: jpg });
    r = await p.evaluate(() => ({ has: !!ZWW.Assets.custom.gem, shape: ZWW.Storage.get('shape_gem'), w: ZWW.Assets.custom.gem && ZWW.Assets.custom.gem.width, h: ZWW.Assets.custom.gem && ZWW.Assets.custom.gem.height }));
    check('opaque JPEG photo → Gems custom, round sticker (circle 512)', r.has && r.shape === 'circle' && r.w === 512 && r.h === 512, { r, t });
    const t0 = Date.now();
    t = await pick(2, { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
    r = await p.evaluate(() => ({ has: !!ZWW.Assets.custom.wall, w: ZWW.Assets.custom.wall && ZWW.Assets.custom.wall.width, h: ZWW.Assets.custom.wall && ZWW.Assets.custom.wall.height, len: (localStorage.getItem('zww:img_wall') || '').length }));
    check('huge 5000×4000 JPEG → wall downscaled to 1600×1280, stored small', r.has && r.w === 1600 && r.h === 1280 && r.len < 1.5e6 && /saved/.test(t), { r, t, ms: Date.now() - t0 });
    t = await pick(0, { name: 'huge.png', mimeType: 'image/png', buffer: hugePng });
    r = await p.evaluate(() => ({ w: ZWW.Assets.custom.pup.width, h: ZWW.Assets.custom.pup.height, len: (localStorage.getItem('zww:img_pup') || '').length }));
    check('huge 5000×4000 PNG → Ziggy ≤ 512 px', r.w === 512 && r.h === 410 && r.len < 1e6 && /saved/.test(t), { r, t });
    t = await pick(0, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
    r = await p.evaluate(() => ({ w: ZWW.Assets.custom.pup && ZWW.Assets.custom.pup.width }));
    check('non-image file → error toast, picture unchanged', /picture file/i.test(t) && r.w === 512, { t, r });
    t = await pick(1, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('89504e470d0a1a0a0000garbage-garbage-garbage', 'utf8') });
    r = await p.evaluate(() => ({ has: !!ZWW.Assets.custom.gem, shape: ZWW.Storage.get('shape_gem') }));
    check('corrupt image → error toast, previous picture kept', /could not be opened/i.test(t) && r.has && r.shape === 'circle', { t, r });
    // shape buttons
    await p.click('#slotGrid .slot:nth-child(1) .shape button[data-shape=circle]'); await sleep(100);
    r = await p.evaluate(() => ({ shape: ZWW.Storage.get('shape_pup'), w: ZWW.Assets.custom.pup.width, h: ZWW.Assets.custom.pup.height }));
    check('shape "Round" makes a 512 round sticker', r.shape === 'circle' && r.w === 512 && r.h === 512, r);
    await p.click('#slotGrid .slot:nth-child(1) .shape button[data-shape=fit]'); await sleep(100);
    check('shape "Whole picture" back to fit', await p.evaluate(() => ZWW.Storage.get('shape_pup') === 'fit' && ZWW.Assets.custom.pup.height === 410));
    // the game draws them
    await p.click('#scrCustom .btn-back'); await sleep(100);
    await p.click('#btnPlay'); await sleep(100); await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await p.evaluate(() => {
      const w = ZWW.debug.world; w.addGem(560, 250, 'round'); w.addGem(700, 300, 'twin');
      window._keys = new Set(); const A = ZWW.Assets, s = A.sprite.bind(A); A.sprite = (k, a, b) => { window._keys.add(k); return s(k, a, b); };
    });
    await sleep(500);
    r = await p.evaluate(() => ({ keys: [...window._keys], cw: Object.keys(ZWW.Game.renderer._bgCache).some(k => k.startsWith('cw@')), defPup: [...window._keys].some(k => /^pup_/.test(k)), defGem: [...window._keys].some(k => /^gem_/.test(k)) }));
    check('game draws custom Ziggy (not the default pup)', r.keys.includes('custom:pup') && !r.defPup, r.keys);
    check('game draws custom gems (not the default gem art)', r.keys.includes('custom:gem') && !r.defGem, r.keys);
    check('game draws the custom forest background', r.cw, r);
    // persistence
    await p.reload(); await p.waitForFunction(() => ZWW.debug && ZWW.debug.mode === 'title');
    check('custom pictures survive a reload', await p.evaluate(() => !!(ZWW.Assets.custom.pup && ZWW.Assets.custom.gem && ZWW.Assets.custom.wall)));
    // reset one / reset all
    await p.click('#btnCustomize'); await sleep(200);
    await p.click('#slotGrid .slot:nth-child(1) [data-act=reset]'); await sleep(150);
    r = await p.evaluate(() => ({ pup: !!ZWW.Assets.custom.pup, gem: !!ZWW.Assets.custom.gem, ls: localStorage.getItem('zww:img_pup'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent }));
    check('Reset (Ziggy) restores the default only for that slot', !r.pup && r.gem && r.ls === null && r.tag === 'Original', r);
    await p.click('#btnResetAll'); await sleep(150);
    r = await p.evaluate(() => ({ any: Object.keys(ZWW.Assets.custom).length, ls: Object.keys(localStorage).filter(k => /^zww:(img|shape)_/.test(k)) }));
    check('Reset all restores every default and clears storage', r.any === 0 && r.ls.length === 0, r);
    await p.click('#scrCustom .btn-back'); await sleep(100);
    await p.click('#btnPlay'); await sleep(100); await p.keyboard.press('Space'); await sleep(100); await calm(p);
    await p.evaluate(() => { ZWW.debug.world.addGem(560, 250, 'round'); window._keys = new Set(); const A = ZWW.Assets, s = A.sprite.bind(A); A.sprite = (k, a, b) => { window._keys.add(k); return s(k, a, b); }; });
    await sleep(400);
    r = await p.evaluate(() => [...window._keys]);
    check('after Reset all the default art is drawn again', r.some(k => /^pup_/.test(k)) && r.some(k => /^gem_/.test(k)) && !r.some(k => k.startsWith('custom:')), r);
    check('pictures: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ layout
  await section('layout', async () => {
    const T = (w, h, dpr) => ({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, hasTouch: true, isMobile: true });
    const configs = [
      ['desktop 1280×720@1', { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }],
      ['desktop 1920×1080@2', { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2 }],
      ['phone 844×390@3 (touch)', T(844, 390, 3)],
      ['phone 844×390@2 (touch)', T(844, 390, 2)],
      ['iPad 1024×768@2 (touch)', T(1024, 768, 2)],
      ['iPad 768×1024@2 portrait (touch)', T(768, 1024, 2)],
      ['iPad Pro 1366×1024@2 (touch)', T(1366, 1024, 2)],
      ['iPhone 13 landscape', devices['iPhone 13 landscape']],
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
      const screens = [['title', () => {}], ['How to Play', () => ZWW.UI.open('scrHow', 'scrTitle')], ['Settings', () => ZWW.UI.open('scrSettings', 'scrTitle')],
        ['Change Pictures', () => ZWW.UI.open('scrCustom', 'scrTitle')], ['Pause', () => { ZWW.Game.startGame(); ZWW.Game.pause(); }],
        ['Pause→Settings', () => ZWW.UI.open('scrSettings', 'scrPause')],
        ['Game Over', () => { ZWW.Game.startGame(); ZWW.Game.world.score = 188; ZWW.Game.gameOver(); ZWW.UI.showGameOver({ score: 188, best: 1888, newBest: true, gems: 120, passed: 60, bumps: 12, clean: 3, reached: 'The Moonlit Dock (round 2)' }); }]];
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
        if (sn === 'Change Pictures' || sn === 'Settings') await p.evaluate(() => ZWW.UI.back());
      }
      check(`layout ${name}: every menu fits (title, how, settings, pictures, pause, over)`, issues.length === 0, issues);
      await p.evaluate(() => ZWW.Game.startGame()); await sleep(400);
      const hud = await p.evaluate(() => {
        const W = innerWidth, H = innerHeight;
        return ['btnPause', 'btnMuteHud'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return { id, ok: r.width >= 24 && r.left >= 0 && r.top >= 0 && r.right <= W && r.bottom <= H, w: Math.round(r.width) }; });
      });
      check(`layout ${name}: HUD buttons inside the screen`, hud.every(h => h.ok), hud);
      if (opts.hasTouch) check(`layout ${name}: HUD buttons ≥ 44 px for fingers`, hud.every(h => h.w >= 44), hud);
      if (opts.hasTouch) {
        // simulated notch / home indicator: Chromium has no env(safe-area-*), so feed the probe the iPhone values
        const safe = await p.evaluate(() => {
          const st = document.createElement('style'); st.id = 'qaSafe'; st.textContent = '#safeProbe{padding:47px 47px 21px 47px!important}'; document.head.appendChild(st);
          ZWW.Game.relayout(); const R = ZWW.Game.renderer, k = R.cssScale, sf = R.safe;
          const left = Math.max(-R.ox + 14 + sf.l, -R.ox + 14), top = -R.oy + 12 + sf.t;
          const pillL = (left - 8 + R.ox) * k, pillT = (top - 6 + R.oy) * k;
          const rule = [...document.styleSheets].flatMap(ss => { try { return [...ss.cssRules]; } catch (e) { return []; } }).map(r => r.cssText).filter(t => /#hud/.test(t) && /safe-area-inset-right/.test(t) && /safe-area-inset-top/.test(t)).length;
          st.remove(); ZWW.Game.relayout();
          return { pillL: Math.round(pillL), pillT: Math.round(pillT), rule };
        });
        check(`layout ${name}: canvas HUD (batteries) moves inside the safe area`, safe.pillL >= 47 && safe.pillT >= 47, safe);
        check(`layout ${name}: DOM HUD buttons keep env(safe-area) top/right`, safe.rule >= 1, safe);
      }
      const back = await p.evaluate(() => { const c = document.getElementById('game'); return { w: c.width, h: c.height, dpr: devicePixelRatio, px: ZWW.Game.renderer.px }; });
      check(`layout ${name}: canvas backing store capped (≤ ~1920×1080 device px)`, back.w * back.h <= 1920 * 1080 * 1.05, back);
      check(`layout ${name}: rotate card not shown`, !(await p.isVisible('#rotate')));
      check(`layout ${name}: zero console errors`, p.errs.length === 0, p.errs);
      await p.context().close();
    }
    // iPhone held upright
    const ph = await open(T(390, 844, 3), 'mute=1&seed=1');
    await sleep(400);
    check('phone 390×844 portrait: title has no rotate card', !(await ph.isVisible('#rotate')));
    await ph.evaluate(() => ZWW.UI.open('scrSettings', 'scrTitle')); await sleep(400);
    let m = await measure(ph);
    check('phone 390×844 portrait: Settings fits', m.inside && m.vscroll <= 2 && !m.bad.length && m.hscroll <= 0, m);
    await ph.evaluate(() => ZWW.UI.back());
    const pl = ph.locator('#btnPlay').boundingBox ? await ph.locator('#btnPlay').boundingBox() : null;
    await ph.touchscreen.tap(pl.x + pl.width / 2, pl.y + pl.height / 2); await sleep(400);
    check('phone 390×844 portrait: Play shows the "turn sideways" card', await ph.isVisible('#rotate') && await mode(ph) === 'ready');
    const t1 = await ph.evaluate(() => ZWW.debug.world.readyT); await sleep(400);
    check('phone 390×844 portrait: game frozen behind the rotate card', await ph.evaluate(() => ZWW.debug.world.readyT) === t1);
    const ok = await ph.locator('#btnRotateOk').boundingBox();
    const f0 = await counts(ph);
    await ph.touchscreen.tap(ok.x + ok.width / 2, ok.y + ok.height / 2); await sleep(400);
    const f1 = await counts(ph);
    check('phone 390×844 portrait: "Play upright anyway" hides the card without puffing', !(await ph.isVisible('#rotate')) && f1.calls === f0.calls && f1.phase === 'ready', { f0, f1 });
    await ph.touchscreen.tap(190, 500); await sleep(200);
    check('phone 390×844 portrait: tap then plays upright', await mode(ph) === 'playing');
    const hud = await ph.evaluate(() => ['btnPause', 'btnMuteHud'].every(id => { const r = document.getElementById(id).getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight; }));
    check('phone 390×844 portrait: HUD buttons inside the screen', hud);
    check('phone 390×844 portrait: zero console errors', ph.errs.length === 0, ph.errs);
    await ph.context().close();
  });

  // ------------------------------------------------------------------ wind gusts (the twist)
  await section('wind', async () => {
    const p = await open({}, 'mute=1&seed=7');
    // headless worlds: a whole round (4 chapters × 60 s) per difficulty, Ziggy held in the middle of an empty factory
    const sim = await p.evaluate(() => {
      const out = {};
      for (const diff of ['easy', 'normal', 'hard']) {
        for (const seed of [1, 2, 3]) {
          const w = new ZWW.World({ seed, difficulty: diff, level: 0 }); w.reset(); w.noSpawn = true; w.flap();
          const c = w.cfg, h = 1 / 120, gusts = [], warns = []; let last = null, maxDrift = 0, fanMax = 0;
          for (let i = 0; i < 4 * 60 * 120 + 30; i++) {
            w.pup.y = 250; w.pup.vy = 0; w.batteries = w.maxBatteries; w.pup.hurtT = 0; w.obstacles.length = 0;
            w.update(h);
            for (const e of w.drainEvents()) {
              if (e.type === 'gustWarn') warns.push({ dir: e.dir, lt: w.levelT, lv: w.level, t: w.t });
              if (e.type === 'gust') { gusts.push({ dir: e.dir, lt: w.levelT, lv: w.level, t: w.t, len: e.len }); }
            }
            maxDrift = Math.max(maxDrift, Math.abs(w.pup.x - c.pupX));
            fanMax = Math.max(fanMax, Math.abs(w.wind.fan || 0));
          }
          const k = diff + seed;
          const byLv = [0, 1, 2, 3].map(l => gusts.filter(g => g.lv === l));
          const warnLead = gusts.map(g => { const wr = warns.filter(x => x.t <= g.t + 1e-6 && x.dir === g.dir).pop(); return wr ? +(g.t - wr.t).toFixed(3) : null; });
          out[k] = {
            n: gusts.length, perLv: byLv.map(a => a.length), dirs: byLv.map(a => [...new Set(a.map(g => g.dir))].sort().join(',')),
            repeat: gusts.some((g, i) => i > 0 && g.lv === gusts[i - 1].lv && g.dir === gusts[i - 1].dir),
            first: byLv.map(a => a.length ? +a[0].lt.toFixed(2) : null),
            lateEnd: gusts.filter(g => g.lt + g.len + c.gustEndPad > c.levelLen + 1e-6).length,
            warnLead: [Math.min(...warnLead.filter(x => x != null)), Math.max(...warnLead.filter(x => x != null))], noWarn: warnLead.filter(x => x == null).length,
            maxDrift: +maxDrift.toFixed(2), D: c.windDriftMax, fanMax: +fanMax.toFixed(2), firstGust: c.firstGust, gustWarn: c.gustWarn
          };
        }
      }
      return out;
    });
    const all = Object.values(sim);
    check('wind: a gust happens in level 1 (Sunny Glade) on every difficulty/seed', all.every(s => s.perLv[0] >= 1), Object.fromEntries(Object.entries(sim).map(([k, s]) => [k, s.perLv])));
    check('wind: gusts in every weather level (1–4)', all.every(s => s.perLv.every(n => n >= 1)), Object.fromEntries(Object.entries(sim).map(([k, s]) => [k, s.perLv])));
    check('wind: Sunny Glade uses only up/down', all.every(s => /^(down|up|down,up)$/.test(s.dirs[0])), all.map(s => s.dirs[0]));
    check('wind: later levels also use back/fwd (headwind / tailwind)', all.some(s => s.dirs.slice(1).some(d => /back/.test(d))) && all.some(s => s.dirs.slice(1).some(d => /fwd/.test(d))), all.map(s => s.dirs));
    const nAvg = l => all.reduce((a, s) => a + s.perLv[l], 0) / all.length;
    const gz = await p.evaluate(() => new ZWW.World({ seed: 1, difficulty: 'normal' }).cfg.gustZone.map(r => ({ accel: r.accel, every: r.every[0] + r.every[1], len: r.len })));
    check('wind: Windy Ridge is the windiest level (most gusts, strongest accel)', [0, 1, 3].every(l => nAvg(2) >= nAvg(l)) && [0, 1, 3].every(l => gz[2].accel > gz[l].accel), { avg: [0, 1, 2, 3].map(nAvg), gz });
    check('wind: a gust never repeats the previous direction', all.every(s => !s.repeat), all.map(s => s.repeat));
    check('wind: no push in the first firstGust (6 s) of a level', all.every(s => s.first.every(f => f == null || f >= s.firstGust - 0.01)), all.map(s => s.first));
    check('wind: every push is announced gustWarn (1.5 s) ahead', all.every(s => s.noWarn === 0 && Math.abs(s.warnLead[0] - s.gustWarn) < 0.02 && Math.abs(s.warnLead[1] - s.gustWarn) < 0.02), all.map(s => s.warnLead));
    check('wind: no gust still blowing at level end', all.every(s => s.lateEnd === 0), all.map(s => s.lateEnd));
    check('wind: side drift of pup.x stays within ±windDriftMax', all.every(s => s.maxDrift <= s.D + 0.01 && s.maxDrift > 1), all.map(s => [s.maxDrift, s.D]));
    check('wind: wall fans spin faster in gusts (|fan| > 1 cycle/s)', all.every(s => s.fanMax > 1), all.map(s => s.fanMax));

    // live game: a real gust arrives in chapter 1 (bot, speed 8, Easy)
    await load(p, 'mute=1&seed=11&autostart=1&bot=1&speed=8');
    const live = await p.waitForFunction(() => { const w = ZWW.debug.world; return w && w.level === 0 && w.stats.gusts >= 1 ? { gusts: w.stats.gusts, lt: w.levelT } : (w && w.level > 0 ? { gusts: 0, level: w.level } : null); }, null, { timeout: 30000, polling: 50 }).then(h => h.jsonValue(), () => null);
    check('live game: a gust blows in Sunny Glade', live && live.gusts >= 1, live);

    // forced gusts in the live game: HUD wind sign + fan lamps, drift on back / fwd
    await startPlaying(p);
    const shot = async () => {
      const b = await p.screenshot({ type: 'png' });
      return 'data:image/png;base64,' + b.toString('base64');
    };
    // freeze the picture: pause, hide the pause menu, fix renderer.t (lamp blink phase "on", sign not blinking)
    const freeze = (phase, dir) => p.evaluate(([phase, dir]) => {
      const G = ZWW.Game, w = G.world, wd = w.wind;
      if (G.mode !== 'paused') G.pause();
      document.getElementById('scrPause').classList.add('hidden');
      wd.phase = phase; wd.dir = phase === 'calm' ? '' : dir; G.renderer.t = 0;
      G.renderer.gustWarn = phase === 'calm' ? null : { dir, t: 0 };
    }, [phase, dir]);
    // where are the HUD sign and the lamps on screen? (logical → CSS px)
    const geo = await p.evaluate(() => {
      const R = ZWW.Game.renderer, w = ZWW.debug.world, k = R.cssScale, sf = R.safe || { t: 0 };
      const top = -R.oy + 12 + sf.t, sy = top + 58 + 40;
      const toCss = (x, y) => [(x + R.ox) * k, (y + R.oy) * k];
      const s = w.scroll * 0.35; let base = -(((s % 1200) + 1200) % 1200); while (base > -R.ox) base -= 1200;
      const lamps = []; for (let b = base; b < 960 + R.ox; b += 1200) for (const fx of [150, 750]) { const x = b + fx; if (x > -R.ox + 20 && x < 960 + R.ox - 20) lamps.push(toCss(x, 228)); }
      return { sign: toCss(480, sy), signW: 120 * k, signH: 36 * k, lamps, k };
    });
    const diff = (a, b, x, y, ww, hh) => p.evaluate(async ([a, b, x, y, ww, hh]) => {
      const ld = src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
      const [A, B] = await Promise.all([ld(a), ld(b)]);
      const s = A.width / innerWidth, c = document.createElement('canvas'); c.width = Math.max(1, Math.round(ww * s)); c.height = Math.max(1, Math.round(hh * s));
      const g = c.getContext('2d'); let n = 0;
      g.drawImage(A, -Math.round(x * s), -Math.round(y * s)); const da = g.getImageData(0, 0, c.width, c.height).data;
      g.clearRect(0, 0, c.width, c.height); g.drawImage(B, -Math.round(x * s), -Math.round(y * s)); const db = g.getImageData(0, 0, c.width, c.height).data;
      for (let i = 0; i < da.length; i += 4) if (Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]) > 60) n++;
      return n / (da.length / 4);
    }, [a, b, x, y, ww, hh]);
    await freeze('calm'); await sleep(120); const calmShot = await shot();
    await sleep(150); const calmShot2 = await shot();
    const ctl = await diff(calmShot, calmShot2, 0, 0, 400, 200);
    check('pixel probe control: a frozen calm frame does not change', ctl < 0.002, ctl);
    await freeze('warn', 'up'); await sleep(120); const warnShot = await shot();
    await freeze('gust', 'up'); await sleep(120); const gustShot = await shot();
    const sg = geo.sign, sw = geo.signW, sh = geo.signH;
    const signWarn = await diff(calmShot, warnShot, sg[0] - sw / 2, sg[1] - sh / 2, sw, sh);
    const signGust = await diff(calmShot, gustShot, sg[0] - sw / 2, sg[1] - sh / 2, sw, sh);
    check('HUD wind sign appears during warn (pixels change at the sign)', signWarn > 0.3, { signWarn, geo });
    check('HUD wind sign stays during the gust', signGust > 0.3, { signGust });
    const L = 34 * geo.k;
    const lampDiffs = [];
    for (const [lx, ly] of geo.lamps) lampDiffs.push(+(await diff(calmShot, warnShot, lx - L / 2, ly - L / 2, L, L)).toFixed(3));
    check('fan warning lamps light up during warn (every visible lamp)', geo.lamps.length >= 1 && lampDiffs.every(d => d > 0.15), { lampDiffs, lamps: geo.lamps });
    const lampGust = [];
    for (const [lx, ly] of geo.lamps) lampGust.push(+(await diff(calmShot, gustShot, lx - L / 2, ly - L / 2, L, L)).toFixed(3));
    check('fan lamps glow during the gust', lampGust.every(d => d > 0.15), lampGust);
    const lampWarnVsGust = [];
    for (const [lx, ly] of geo.lamps) lampWarnVsGust.push(+(await diff(warnShot, gustShot, lx - L / 2, ly - L / 2, L, L)).toFixed(3));
    check('lamp colour differs between warn (amber) and gust (mint)', lampWarnVsGust.every(d => d > 0.1), lampWarnVsGust);
    const signDirs = {};
    for (const d of ['down', 'back', 'fwd']) { await freeze('warn', d); await sleep(120); const s2 = await shot(); signDirs[d] = +(await diff(warnShot, s2, sg[0] - sw / 2, sg[1] - sh / 2, sw, sh)).toFixed(3); }
    check('HUD sign is different for each direction (up/down/back/fwd)', Object.values(signDirs).every(v => v > 0.03), signDirs);
    await freeze('calm'); await p.evaluate(() => { ZWW.Game.resume(); });
    await sleep(100);

    // drift on a forced headwind (back) and tailwind (fwd): bounded, springs home afterwards
    const force = (P, dir) => P.evaluate(([dir]) => {
      const w = ZWW.debug.world, wd = w.wind, c = w.cfg;
      w.noSpawn = true; w.obstacles.length = 0; w.cfg.gravity = 0; w.pup.vy = 0; w.pup.y = 250;
      wd.phase = 'warn'; wd.dir = wd.last = dir; wd.warnT = 0.05; wd.len = 3; wd.accel = c.gustAccel * 1.05 * c.gustStrength; wd.scrollK = 0.3 * c.gustStrength;
      window._dr = { min: 1e9, max: -1e9, minS: 1e9, maxS: -1e9 };
      clearInterval(window._drI);
      window._drI = setInterval(() => { const w = ZWW.debug.world, d = window._dr; w.pup.y = 250; w.pup.vy = 0; d.min = Math.min(d.min, w.pup.x); d.max = Math.max(d.max, w.pup.x); d.minS = Math.min(d.minS, w.scrollSpeed / w.baseSpeed); d.maxS = Math.max(d.maxS, w.scrollSpeed / w.baseSpeed); }, 10);
    }, [dir]);
    for (const [q, label] of [['', 'Easy'], ['diff=hard', 'Hard']]) {
      if (q) { await p.context().close(); }
      const pp = q ? await open({}, undefined) : p;
      if (q) { await startPlaying(pp, q); }
      const P = pp;
      for (const dir of ['back', 'fwd']) {
        await force(P, dir);
        await sleep(3300);
        const mid = await P.evaluate(() => ({ min: window._dr.min, max: window._dr.max, minS: window._dr.minS, maxS: window._dr.maxS, D: ZWW.debug.world.cfg.windDriftMax, X: ZWW.debug.world.cfg.pupX, phase: ZWW.debug.world.wind.phase }));
        await sleep(3500);
        const home = await P.evaluate(() => { clearInterval(window._drI); return { x: ZWW.debug.world.pup.x, X: ZWW.debug.world.cfg.pupX }; });
        if (dir === 'back') {
          check(`${label}: headwind (back) pushes Ziggy left, within windDriftMax`, mid.min < mid.X - 5 && mid.min >= mid.X - mid.D - 0.5 && mid.max <= mid.X + 3, mid);
          check(`${label}: headwind slows the scroll`, mid.minS < 0.95 && mid.maxS <= 1.001, mid);
        } else {
          check(`${label}: tailwind (fwd) pushes Ziggy right, within windDriftMax`, mid.max > mid.X + 5 && mid.max <= mid.X + mid.D + 0.5 && mid.min >= mid.X - 3, mid);
          check(`${label}: tailwind speeds the scroll up`, mid.maxS > 1.05 && mid.minS >= 0.999, mid);
        }
        check(`${label}: after the ${dir} gust Ziggy springs back home (±2 px)`, Math.abs(home.x - home.X) <= 2, home);
      }
      check(`wind ${label}: zero console errors`, P.errs.length === 0, P.errs);
      if (P !== p) await P.context().close();
    }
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
    await p.evaluate(() => ZWW.debug.flap()); await sleep(100); await calm(p);
    // powered-down float: neither blur nor Esc may pause
    await p.evaluate(() => { const w = ZWW.debug.world; w.cfg.gravity = 1250; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 120; w.pup.vy = 0; w.spawn('hang', { x: w.pup.x + 30, len: 0, still: true }); w.pup.y = 184; });
    await p.waitForFunction(() => ZWW.debug.world.phase === 'down', null, { timeout: 3000 });
    await p.evaluate(() => window.dispatchEvent(new Event('blur'))); await sleep(50);
    const downBlur = await p.evaluate(() => ({ mode: ZWW.debug.mode, phase: ZWW.debug.world.phase, ui: ZWW.UI.current }));
    if (downBlur.mode === 'paused') { await p.click('#btnResume'); await sleep(50); }
    await p.keyboard.press('Escape'); await sleep(50);
    const downEsc = await p.evaluate(() => ({ mode: ZWW.debug.mode, phase: ZWW.debug.world.phase, ui: ZWW.UI.current }));
    if (downEsc.mode === 'paused') { await p.click('#btnResume'); await sleep(50); }
    check('powered down (phase "down"): blur does not pause', downBlur.mode !== 'paused', downBlur);
    check('powered down (phase "down"): Esc does not pause', downEsc.mode !== 'paused', downEsc);
    // the 0.5 s between "gameOver" and the Game Over screen
    await p.waitForFunction(() => ZWW.debug.world.phase === 'over', null, { timeout: 8000 });
    await p.evaluate(() => window.dispatchEvent(new Event('blur')));
    const r1 = await p.evaluate(() => ZWW.debug.mode);
    await p.keyboard.press('Escape');
    const r2 = await p.evaluate(() => ZWW.debug.mode);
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

  // ------------------------------------------------------------------ leftover fork words (fox factory / kitchen) a player can see
  await section('text', async () => {
    const fs = require('fs'), root = path.resolve(__dirname, '../../game');
    // this game was forked from fox-factory-flight (itself from pup-kitchen-flight): none of their words may reach the player
    const BAD = /\b(kitchen|grandma|soup|pots?|ladles?|kettles?|biscuit|factory|conveyor|crates?|claws?|magnets?|buckets?|rusty|fox|acorns?|chapters?|storybook|page turn|sorting hall|paint shop|gear garden|moonlit dock|wall fans?|air vents?)\b/i;
    const HE = /\b(he|his|him|himself)\b/i;   // Ziggy is "she"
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
    check('no fox-factory / kitchen words or "he/his" for Ziggy in player-visible text', hits.length === 0, hits);
    // and the live DOM of every screen
    const p = await open({}, 'mute=1&seed=1');
    const dom = await p.evaluate(() => [...document.querySelectorAll('.screen, #rotate')].map(e => e.textContent).join(' '));
    const m = dom.match(BAD) || dom.match(HE);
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
    await p.evaluate(() => ZWW.Assets.restLoaded);
    const files = await p.evaluate(() => ZWW.Assets.files);
    const missing = Object.entries(files).filter(([k, f]) => !fs_exists(f));
    function fs_exists(f) { return fs.existsSync(path.join(root, f)); }
    check(`assets.js: every one of the ${Object.keys(files).length} referenced files exists on disk`, missing.length === 0, missing);
    const notLoaded = await p.evaluate(() => Object.keys(ZWW.Assets.files).filter(k => { const i = ZWW.Assets.img[k]; return !i || !(i.naturalWidth > 0); }));
    check('assets: every default SVG decoded (incl. late-loaded rainy/windy/snowy outside art)', notLoaded.length === 0, notLoaded);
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
    await p.evaluate(() => { ZWW.UI.open('scrHow', 'scrTitle'); }); await sleep(300); await p.evaluate(() => ZWW.UI.back());
    await p.evaluate(() => ZWW.UI.open('scrCustom', 'scrTitle')); await sleep(300); await p.evaluate(() => ZWW.UI.back());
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

  // ------------------------------------------------------------------ the four weather levels: render, particles, banner, crossfade
  await section('weather', async () => {
    const fs = require('fs');
    const PAL = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../game/assets/default/levels/palette.json'), 'utf8'));
    const KEYS = ['sunny', 'rainy', 'windy', 'snowy'];
    // what DESIGN §5 weather.js promises per level: [sprite, layer]
    const EXPECT = {
      sunny: [['dust', 'room'], ['sparkle', 'room']],
      rainy: [['raindrop', 'outside'], ['raindrop', 'room']],
      windy: [['outside_gem', 'outside'], ['seed', 'room']],
      snowy: [['snowflake', 'outside'], ['snowflake', 'room'], ['snowflake', 'front']]
    };
    fs.mkdirSync(path.resolve(__dirname, '../out'), { recursive: true });
    for (let z = 0; z < 4; z++) {
      const key = KEYS[z];
      const p = await open({}, undefined);
      const failed = []; p.on('requestfailed', r => failed.push(r.url().replace(/^.*\/game\//, '')));
      await load(p, `mute=1&seed=7&autostart=1&level=${z}`);
      await waitMode(p, 'ready');
      const b0 = await p.evaluate(() => { const b = ZWW.Game.renderer.banner; return b && { text: b.text, sub: b.sub, zone: b.zone }; });
      check(`${key}: level banner on Get Ready shows "${PAL[key].title}"`, b0 && b0.text === PAL[key].title && b0.zone === z, b0);
      await p.evaluate(() => ZWW.debug.flap()); await waitMode(p, 'playing'); await calm(p);
      await p.evaluate(() => ZWW.Assets.restLoaded);
      await p.evaluate(() => { window._keys = new Set(); const A = ZWW.Assets, s = A.sprite.bind(A); A.sprite = (k, a, b) => { window._keys.add(k); return s(k, a, b); };
        const R = ZWW.Game.renderer, t = R._tile.bind(R); window._tiles = new Set(); R._tile = function (k) { window._tiles.add(k); return t.apply(R, arguments); }; });
      await sleep(2200);
      const r = await p.evaluate(() => {
        const w = ZWW.debug.world, wx = ZWW.debug.weather, R = ZWW.Game.renderer;
        const parts = {}; for (const q of wx.particles) { const k = q.sprite + '/' + q.layer; parts[k] = (parts[k] || 0) + 1; }
        return { zone: w.zone, wx: wx.zone, vis: R.vis.cur, k: R.vis.k, parts, n: wx.particles.length, keys: [...window._keys].filter(k => /^p_/.test(k)), tiles: [...window._tiles] };
      });
      check(`${key}: world, weather and renderer all on level ${z}, crossfade settled (k = 1)`, r.zone === z && r.wx === z && r.vis === z && r.k === 1, r);
      const miss = EXPECT[key].filter(([sp, ly]) => !r.parts[sp + '/' + ly]);
      check(`${key}: weather particles present (${EXPECT[key].map(e => e.join('/')).join(', ')})`, miss.length === 0, { miss, parts: r.parts });
      const notDrawn = [...new Set(EXPECT[key].map(e => 'p_' + e[0]))].filter(k => !r.keys.includes(k));
      check(`${key}: those particle sprites are actually drawn`, notDrawn.length === 0, { notDrawn, drawn: r.keys });
      check(`${key}: outside art "outside_${key}" is drawn`, r.tiles.includes('outside_' + key), r.tiles);
      if (key === 'windy') {
        const sd = await p.evaluate(() => { const i = ZWW.Assets.img.p_seed; return { ok: !!i && i.naturalWidth > 0, w: i && i.naturalWidth, src: i && i.src.replace(/^.*\/game\//, '') }; });
        check('windy: the new "seed" sprite (dandelion seed) loaded', sd.ok, sd);
      }
      if (key === 'rainy') check('rainy: room-layer rain falls in front of the forest', (r.parts['raindrop/room'] || 0) >= 10, r.parts);
      // a forced gust shows wind streaks (room) in any level
      await p.evaluate(() => { const w = ZWW.debug.world, wd = w.wind, c = w.cfg; wd.phase = 'warn'; wd.dir = wd.last = 'back'; wd.warnT = 0.02; wd.len = 2.5; wd.accel = c.gustAccel * c.gustStrength; wd.scrollK = 0.3 * c.gustStrength; });
      await sleep(900);
      const st = await p.evaluate(() => ZWW.debug.weather.particles.filter(q => q.sprite === 'wind').length);
      check(`${key}: wind streaks appear during a gust`, st > 0, st);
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
    await p.evaluate(() => ZWW.Assets.restLoaded);
    await p.evaluate(() => { const R = ZWW.Game.renderer, t = R._tile.bind(R); window._fade = []; R._tile = function (k, tw, th, sc, y, al) { if (/^outside_/.test(k)) window._fade.push([R.vis.k, k, al == null ? 1 : +al.toFixed(3)]); return t.apply(R, arguments); }; });
    for (let z = 1; z <= 4; z++) {
      await p.evaluate(() => { window._fade.length = 0; const w = ZWW.debug.world; w.levelT = w.levelLen - 0.02; });
      await p.waitForFunction(z => ZWW.debug.world.level === z, z, { timeout: 4000 });
      const t0 = Date.now();
      const ok = await p.waitForFunction(() => ZWW.Game.renderer.vis.k === 1 && ZWW.Game.renderer.vis.prev === -1, null, { timeout: 4000 }).then(() => true, () => false);
      const ms = Date.now() - t0;
      const f = await p.evaluate(() => window._fade.slice());
      const from = KEYS[(z + 3) % 4], to = KEYS[z % 4];
      const mid = f.filter(e => e[0] > 0.15 && e[0] < 0.85);
      const both = mid.some(e => e[1] === 'outside_' + from && e[2] > 0 && e[2] < 1) && mid.some(e => e[1] === 'outside_' + to);
      const startI = f.findIndex(e => e[0] < 1);   // frames before the levelUp still show the old weather at k = 1
      const end = f.slice(startI < 0 ? f.length : startI).filter(e => e[0] === 1).map(e => e[1]);
      check(`crossfade ${from} → ${to}: completes (vis.k reaches 1) in ≈1.2 s`, ok && ms < 2000, { ok, ms });
      check(`crossfade ${from} → ${to}: both weathers drawn mid-fade, old one fading out`, both, mid.slice(0, 4));
      check(`crossfade ${from} → ${to}: afterwards only the new weather is drawn`, end.length > 0 && end.every(k => k === 'outside_' + to), [...new Set(end)]);
      const bn = await p.evaluate(() => ZWW.Game.renderer.banner);
      check(`crossfade ${from} → ${to}: banner names the new weather "${PAL[to].title}"`, bn && bn.text === PAL[to].title, bn);
      await calm(p);
    }
    check('crossfade: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ gems ride the wind
  await section('gemwind', async () => {
    const p = await open({}, 'mute=1&seed=1');
    const sim = await p.evaluate(() => {
      const out = {};
      for (const dir of ['none', 'up', 'down', 'back', 'fwd']) {
        const w = new ZWW.World({ seed: 4, difficulty: 'normal', level: 2 }); w.reset(); w.noSpawn = true; w.flap();
        for (let i = 0; i < 30; i++) w.update(1 / 120);
        w.obstacles.length = 0; w.gems.length = 0;
        const g = w.addGem(900, 250, 'round'); const c = w.cfg;
        if (dir !== 'none') { const wd = w.wind; wd.phase = 'warn'; wd.dir = wd.last = dir; wd.warnT = 0.01; wd.len = 3; wd.accel = c.gustAccel * 1.1 * c.gustStrength; wd.scrollK = 0; }
        else { w.wind.nextT = 1e9; }
        let scrolled = 0, maxV = 0; const y0 = g.baseY, x0 = g.x;
        for (let i = 0; i < 240; i++) { w.pup.y = 250; w.pup.vy = 0; w.pup.hurtT = 0; w.batteries = w.maxBatteries; const s0 = w.scroll; w.update(1 / 120); scrolled += w.scroll - s0; maxV = Math.max(maxV, Math.hypot(g.vx, g.vy)); }
        out[dir] = { dy: +(g.baseY - y0).toFixed(1), dx: +((g.x - x0) + scrolled).toFixed(1), maxV: +maxV.toFixed(1), y: +g.baseY.toFixed(1), inBand: g.baseY >= c.gemYMin && g.baseY <= c.gemYMax, left: w.gems.includes(g) };
      }
      return out;
    });
    check('gems: no drift in calm air (control)', Math.abs(sim.none.dy) < 0.5 && Math.abs(sim.none.dx) < 0.5, sim.none);
    check('gems: an up gust lifts them (≥ 15 px)', sim.up.dy <= -15, sim.up);
    check('gems: a down gust pushes them down (≥ 15 px)', sim.down.dy >= 15, sim.down);
    check('gems: a headwind (back) drifts them left relative to the scroll', sim.back.dx <= -5, sim.back);
    check('gems: a tailwind (fwd) drifts them right relative to the scroll', sim.fwd.dx >= 5, sim.fwd);
    check('gems: drift stays inside the flyable band (gemYMin..gemYMax)', Object.values(sim).every(s => s.inBand), sim);
    // live game: gems on screen visibly move during a real (forced) gust
    await startPlaying(p, 'level=2');
    const live = await p.evaluate(() => new Promise(res => {
      const w = ZWW.debug.world, c = w.cfg; w.gems.length = 0;
      const gs = [w.addGem(700, 200), w.addGem(800, 300), w.addGem(880, 250)];
      const y0 = gs.map(g => g.baseY);
      const wd = w.wind; wd.phase = 'warn'; wd.dir = wd.last = 'down'; wd.warnT = 0.02; wd.len = 2.5; wd.accel = c.gustAccel * c.gustStrength; wd.scrollK = 0;
      setTimeout(() => res({ dy: gs.map((g, i) => +(g.baseY - y0[i]).toFixed(1)), phase: wd.phase }), 1500);
    }));
    check('live: gems drift down during a down gust in Windy Ridge', live.dy.every(d => d > 5), live);
    check('gemwind: zero console errors', p.errs.length === 0, p.errs);
    await p.context().close();
  });

  // ------------------------------------------------------------------ long high-speed bot run
  await section('soak', async () => {
    const p = await open({}, undefined);
    await load(p, 'bot=1&speed=16&autorestart=1&skill=0.3&autostart=1&mute=1&seed=5&diff=normal');   // Easy is tuned so a skill-0.3 bot rarely dies   // without autostart the bot only plays the title demo; skill 1 never dies in 16 game-minutes
    await sleep(500);
    await p.evaluate(() => {
      const G = ZWW.Game, h = G.handleEvents; window._soak = { gusts: {}, warns: 0, levelUps: 0, maxDrift: 0, maxDx: 0, D: 0 };
      G.handleEvents = function (evts) { for (const e of evts) { if (e.type === 'gust') window._soak.gusts[e.dir] = (window._soak.gusts[e.dir] || 0) + 1; if (e.type === 'gustWarn') window._soak.warns++; if (e.type === 'levelUp' && !e.skip) window._soak.levelUps++; } return h.apply(this, arguments); };
      setInterval(() => { const w = G.world; if (!w || !w.pup) return; const S = window._soak; S.D = w.cfg.windDriftMax; S.maxDrift = Math.max(S.maxDrift, Math.abs(w.pup.drift || 0)); S.maxDx = Math.max(S.maxDx, Math.abs(w.pup.x - w.cfg.pupX)); }, 16);
    });
    let maxP = 0, maxFx = 0, modes = new Set(), bad = [];
    const t0 = Date.now();
    while (Date.now() - t0 < SOAK_S * 1000) {
      await sleep(1000);
      const s = await p.evaluate(() => { const s = ZWW.debug.getState(); return { p: s.particles, fx: s.fx, mode: s.mode, score: s.score, b: s.batteries, y: s.pup.y, obs: s.obstacles.length, gems: s.gems.length }; });
      maxP = Math.max(maxP, s.p); maxFx = Math.max(maxFx, s.fx); modes.add(s.mode);
      if (!(s.y > 0 && s.y < 540) || s.obs > 40 || s.gems > 80 || s.b < 0 || s.b > 4) bad.push(s);
    }
    const st = await p.evaluate(() => JSON.parse(JSON.stringify(ZWW.debug.stats)));
    const ls = await p.evaluate(() => Object.keys(localStorage).filter(k => /^zww:best_/.test(k)));
    console.log('   soak stats: games ' + st.games + ', scores ' + JSON.stringify(st.scores.slice(0, 12)) + ', levels ' + JSON.stringify(st.levels.slice(0, 12)) + ', max particles ' + maxP + ', max fx ' + maxFx);
    check('soak: several games completed (≥ 3)', st.games >= 3, { games: st.games, modes: [...modes] });
    check('soak: zero console errors', p.errs.length === 0 && st.errors.length === 0, { errs: p.errs.slice(0, 3), stats: st.errors.slice(0, 3) });
    check('soak: particles ≤ 260', maxP <= 260, maxP);
    check('soak: juice effects bounded (≤ 120)', maxFx <= 120, maxFx);
    check('soak: world state sane (pup on screen, batteries 0..3, entity counts bounded)', bad.length === 0, bad.slice(0, 3));
    check('soak: stats sane (scores/times/levels per game)', st.scores.length === st.games && st.scores.every(x => Number.isInteger(x) && x >= 0) && st.times.every(x => x > 0) && st.levels.every(x => Number.isInteger(x) && x >= 0) && st.flaps > 0, { scores: st.scores.slice(0, 8), times: st.times.slice(0, 8) });
    check('soak: bot runs never save a best score', ls.length === 0, ls);
    const so = await p.evaluate(() => window._soak);
    console.log('   soak wind: ' + JSON.stringify(so));
    check('soak: gusts blew during the run (every gust announced)', Object.values(so.gusts).reduce((a, b) => a + b, 0) >= 5 && so.warns >= Object.values(so.gusts).reduce((a, b) => a + b, 0), so);
    check('soak: wind drift of pup.x stayed within ±windDriftMax (knock-back adds ≤ 25 px)', so.maxDrift <= so.D + 0.01 && so.maxDx <= so.D + 25, so);
    check('soak: errors array of the game stays empty', st.errors.length === 0, st.errors.slice(0, 2));
    await p.context().close();
    // the exact flags of the brief (skill 1 bot, Easy): it should fly through every chapter and round 2
    const q = await open({}, undefined);
    await load(q, 'bot=1&speed=16&autorestart=1&autostart=1');
    const seen = new Set(); let maxLevel = 0;
    const t1 = Date.now();
    while (Date.now() - t1 < Math.max(20, SOAK_S / 2) * 1000) {
      await sleep(500);
      const s = await q.evaluate(() => { const w = ZWW.debug.world; return { z: w.zone, l: w.level, k: ZWW.Game.renderer.vis.k }; });
      seen.add(s.z); maxLevel = Math.max(maxLevel, s.l);
    }
    const st2 = await q.evaluate(() => JSON.parse(JSON.stringify(ZWW.debug.stats)));
    check('soak (?bot=1&speed=16&autorestart=1): all 4 weather levels reached, then round 2', seen.size === 4 && maxLevel >= 4, { seen: [...seen], maxLevel, games: st2.games });
    check('soak (?bot=1&speed=16&autorestart=1): zero console errors', q.errs.length === 0 && st2.errors.length === 0, { errs: q.errs.slice(0, 3), st: st2.errors.slice(0, 2) });
    await q.context().close();
  });

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('\nFailures:\n - ' + failures.join('\n - ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(1); });
