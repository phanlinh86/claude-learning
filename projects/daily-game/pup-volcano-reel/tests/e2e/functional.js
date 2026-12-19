// Functional QA suite for Gizmo's Apple Splash.
// Run (from the project folder): node tests/e2e/functional.js
// Prints PASS/FAIL per check, saves screenshots to tests/out/func_*.png, exits 1 on any FAIL.
// Sections: boot · menus (mouse / keyboard / touch, pause, game over, Score Card) · input · rules (points, Perfect) ·
// the streak (combo) · gravity per floor (gravityShift, banner, gauge, claw speeds, the toss into the basket, Gizmo's hop) ·
// the gentle current · all floors + loop · mute & settings persistence · focus & double-trigger · Change Pictures ·
// layout (desktop, phones and iPads with a simulated notch) · 30 fps · long bot run x16.
// Run one section: node tests/e2e/functional.js gravity   (substring of the section name)
// The game is loaded over file:// like tests/e2e/smoke.js (Chromium with --allow-file-access-from-files).
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out'); fs.mkdirSync(OUT, { recursive: true });
const notFound = [];   // file:// requests that failed (a missing asset)
// wait until the finite CSS animations (panel "pop") have finished: a fixed sleep raced the 1.03 overshoot on slow runs
const animsDone = p => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter(a => { const t = a.effect && a.effect.getTiming(); return t && t.iterations !== Infinity; }).map(a => a.finished.catch(() => {}))),
  new Promise(r => setTimeout(r, 2000))]));
const LONG_RUN_S = +(process.env.LONG_RUN_S || 50);   // real seconds of the ×16 bot run (50 s ≈ 13 simulated minutes)

let nPass = 0, nFail = 0;
const fails = [];
function check(name, ok, info) {
  if (ok) { nPass++; console.log('PASS  ' + name + (info !== undefined ? '  (' + fmt(info) + ')' : '')); }
  else { nFail++; fails.push(name); console.log('FAIL  ' + name + (info !== undefined ? '  (' + fmt(info) + ')' : '')); }
  return ok;
}
function fmt(v) { return typeof v === 'string' ? v : JSON.stringify(v); }
const sleep = ms => new Promise(r => setTimeout(r, ms));

let browser;
async function open(opts, query, ctxIn) {
  const ctx = ctxIn || await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts || {}));
  const page = await ctx.newPage();
  const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  page.on('pageerror', e => errs.push(String(e)));
  page.on('requestfailed', r => { if (r.url().startsWith('file:')) notFound.push(r.url().replace(/^.*\/game\//, '')); });
  await page.goto(GAME + (query || '?mute=1'));
  await page.waitForFunction(() => window.PR && PR.debug && PR.Game && PR.Game.mode !== 'boot', null, { timeout: 20000 });
  await page.evaluate(() => {   // count real game starts (UI handlers call game.startGame())
    const G = PR.Game; G._starts = 0; const o = G.startGame;
    G.startGame = function () { this._starts++; return o.apply(this, arguments); };
  });
  return { ctx, page, errs };
}
const mode = p => p.evaluate(() => PR.Game.mode);
const ui = p => p.evaluate(() => PR.UI.current);
const waitMode = (p, m, t) => p.waitForFunction(m => PR.Game.mode === m, m, { timeout: t || 8000 }).then(() => true, () => false);
const waitUi = (p, u, t) => p.waitForFunction(u => PR.UI.current === u, u, { timeout: t || 4000 }).then(() => true, () => false);
const visible = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).display !== 'none'; }, sel);
// a calm sea: nothing spawns, no current (input tests must not hook a apple or bump a crab by accident).
// The current is a pure function of zone time, so it is frozen by shadowing _stepCurrent on this world instance.
const calm = p => p.evaluate(() => {
  const w = PR.debug.world; w.items.length = 0; w._flakeT = 1e9; w._gumT = 1e9; w._fishT = 1e9;
  w._stepCurrent = function () { this.current.value = this.current.target = 0; }; w.current.value = w.current.target = 0;
  w.hook.sway = w.hook.swayV = 0;
});
// record every world event (the game loop drains w.events each frame, so tests read this log instead)
const logEvents = p => p.evaluate(() => {
  const w = PR.debug.world; w._log = [];
  if (!w._logged) { w._logged = true; const o = w._emit; w._emit = function (e) { this._log.push({ type: e.type, combo: e.combo, reason: e.reason, points: e.points, bonus: e.bonus }); return o.call(this, e); }; }
});
const evLog = p => p.evaluate(() => PR.debug.world._log.slice());
// combo 0 (a streak stat only; no helper in this game)
const noCombo = p => p.evaluate(() => { PR.debug.world.combo = 0; });
const hook = p => p.evaluate(() => { const h = PR.debug.world.hook; return { y: h.y, vy: h.vy, holding: h.holding, drop: h.drop }; });
const casts = p => p.evaluate(() => PR.debug.world.stats.casts);
async function startPlaying(p) {
  await p.evaluate(() => PR.Game.startGame());
  await waitMode(p, 'playing');
  await calm(p);
  await sleep(1600);   // the fresh line drops in through the dock gap and settles under the surface
  await calm(p);
}
// put the world into a reel with a apple of the given type, claw at the deepest point; game clock frozen (speed 0).
// keep = true keeps the combo (streak tests); otherwise it is reset first.
async function setupReel(p, type, deep, keep) {
  return p.evaluate(([type, deep, keep]) => {
    PR.debug.setSpeed(0);
    const w = PR.debug.world, L = w.layout;
    if (!keep) w.combo = 0;
    w.tosses.length = 0;
    w.items.length = 0; w._flakeT = w._gumT = w._fishT = 1e9;
    w._stepCurrent = function () { this.current.value = this.current.target = 0; }; w.current.value = w.current.target = 0;
    w.hook.sway = w.hook.swayV = 0; w.hook.x = w.hook.prevX = L.holeX;
    if (w.phase === 'reel') w._endReel();
    w.phase = 'roam'; w._hangT = 0; w.invuln = 0;
    Object.assign(w.hook, { lost: false, drop: false, holding: false, vy: 0 });
    w.hook.y = w.hook.prevY = deep === false ? L.minHookY + 40 : L.maxHookY;
    const it = w._spawnFlake(false, type === 'gold'); it.type = type;
    it.x = it.prevX = w.hook.x; it.by = it.y = it.prevY = w.hook.y; it.vx = 0; it.bobAmp = 0;
    w.update(1 / 120);
    return { phase: w.phase, steps: w.reel.steps, stepPx: w.reel.stepPx, width: w.reel.width, base: w._reelWidth };
  }, [type, deep, !!keep]);
}
// one reel tap with the needle placed on purpose: 'perfect' | 'good' | 'slip'
const reelTap = (p, kind) => p.evaluate(kind => {
  const w = PR.debug.world, r = w.reel;
  r.needle = kind === 'perfect' ? r.zone : kind === 'good' ? r.zone + r.width * 0.4 : (r.zone > 0.5 ? 0 : 1);
  const before = { y: r.targetY, slips: r.slips, score: w.score };
  w.press(); w.release();
  return { before, after: { y: r.targetY, slips: r.slips, score: w.score, phase: w.phase, catching: !!w._catching } };
}, kind);

// ======================================================================= sections
async function sBoot() {
  const { page: p, errs, ctx } = await open();
  check('boot: reaches the title', await mode(p) === 'title');
  check('boot: title screen shown', await ui(p) === 'scrTitle' && await visible(p, '#btnPlay'));
  check('boot: document title', (await p.title()) === "Gizmo's Apple Splash");
  await sleep(2500);
  const st = await p.evaluate(() => PR.debug.getState());
  check('boot: title demo (bot) is playing the pool', st && st.time > 1 && st.mode === 'title', { time: st && +st.time.toFixed(2) });
  check('boot: HUD hidden on title', !(await visible(p, '#hud')));
  check('boot: best score line shows a number', /^\d+$/.test(await p.textContent('#bestTitle')));
  await p.screenshot({ path: OUT + '/func_title.png' });
  const words = await p.evaluate(() => {
    const txt = document.body.innerText + ' ' + [...document.querySelectorAll('section')].map(e => e.textContent).join(' ') + ' ' + document.title + ' ' + [...document.querySelectorAll('[title],[aria-label],[alt]')].map(e => (e.title || '') + (e.getAttribute('aria-label') || '') + (e.alt || '')).join(' ');
    const slots = PR.Assets.SLOTS.map(s => s.name).join(' ');
    return { hits: (txt + ' ' + slots).match(/bloop|shells?\b|seashell|inky|octopus|puffer\w*|reef|submarine|kelp|sandy cellar|sunlit rooftop/gi) || [], imgs: [...document.images].map(i => i.getAttribute('src')) };
  });
  check('boot: no old-game words in the page text, titles or picture slots (Bloop, shell, Inky, puffer, Reef, submarine)', words.hits.length === 0, words.hits);
  check('boot: no old-game asset names in the page', !words.imgs.some(s => /shell|bloop|puffer|inky|sub_/i.test(s || '')), words.imgs);
  check('boot: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

async function sMenusMouseKeyboard() {
  const { page: p, errs, ctx } = await open();
  // ---- mouse
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await p.click(btn);
    const opened = await waitUi(p, scr);
    await p.click('#' + scr + ' .btn-back');
    const closed = await waitUi(p, 'scrTitle');
    check(`menus/mouse: ${scr} opens and closes (Back button)`, opened && closed);
  }
  // ---- keyboard: Esc closes; Enter on the focused button opens/closes; Space too
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await p.focus(btn); await p.keyboard.press('Enter');
    const opened = await waitUi(p, scr);
    await p.keyboard.press('Escape');
    const closedEsc = await waitUi(p, 'scrTitle');
    await sleep(80);
    await p.focus(btn); await p.keyboard.press('Space');
    const opened2 = await waitUi(p, scr);
    // show() focuses the screen's main button after 30 ms (a timer: on a busy first second it can take longer)
    await p.waitForFunction(s => document.activeElement && document.activeElement.closest && !!document.activeElement.closest('#' + s), scr, { timeout: 2000 }).catch(() => {});
    await p.keyboard.press('Enter');
    const closedEnter = await waitUi(p, 'scrTitle');
    await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'btnPlay', null, { timeout: 2000 }).catch(() => {});   // show('scrTitle') moves focus to Play
    check(`menus/keyboard: ${scr} Enter-open, Esc-close, Space-open, Enter-close`, opened && closedEsc && opened2 && closedEnter, { opened, closedEsc, opened2, closedEnter });
  }
  check('menus/keyboard: still on the title, no game started', await mode(p) === 'title' && await p.evaluate(() => PR.Game._starts) === 0);
  // ---- Space on the title starts exactly one game (focused Play button must not double-start)
  await sleep(100);
  const focused = await p.evaluate(() => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Space');
  await waitMode(p, 'playing');
  await sleep(300);
  check('menus/keyboard: Space on title (Play focused) starts exactly one game', await p.evaluate(() => PR.Game._starts) === 1, { focused, starts: await p.evaluate(() => PR.Game._starts) });
  // ---- Enter on focused Play starts exactly one game
  await p.evaluate(() => PR.Game.toTitle()); await sleep(150);
  await p.focus('#btnPlay'); await p.keyboard.press('Enter'); await waitMode(p, 'playing'); await sleep(300);
  check('menus/keyboard: Enter on focused Play starts exactly one game', await p.evaluate(() => PR.Game._starts) === 2);
  // ---- Pause: Esc / P / buttons
  await calm(p); await sleep(300);
  await p.keyboard.press('Escape'); const pz1 = await waitMode(p, 'paused'); const pzUi = await ui(p);
  await p.keyboard.press('Escape'); const r1 = await waitMode(p, 'playing');
  check('menus/pause: Esc pauses and Esc resumes', pz1 && pzUi === 'scrPause' && r1);
  await p.keyboard.press('p'); const pz2 = await waitMode(p, 'paused');
  await p.keyboard.press('p'); const r2 = await waitMode(p, 'playing');
  check('menus/pause: P pauses and P resumes', pz2 && r2);
  await p.click('#btnPause'); const pz3 = await waitMode(p, 'paused');
  await p.click('#btnResume'); const r3 = await waitMode(p, 'playing');
  check('menus/pause: HUD pause button + Resume button (mouse)', pz3 && r3);
  await p.keyboard.press('Escape'); await waitMode(p, 'paused'); await sleep(80);
  await p.keyboard.press('Enter'); const r4 = await waitMode(p, 'playing');
  check('menus/pause: Enter on the focused Resume button resumes', r4);
  await p.keyboard.press('Escape'); await waitMode(p, 'paused'); await sleep(80);
  await p.keyboard.press('Space'); const r5 = await waitMode(p, 'playing'); await sleep(200);
  check('menus/pause: Space on the focused Resume button resumes (no stray cast)', r5 && !(await hook(p)).holding);
  // settings from pause and back with Esc → pause again
  await p.keyboard.press('Escape'); await waitMode(p, 'paused');
  await p.click('#btnPauseSettings'); const s1 = await waitUi(p, 'scrSettings');
  await p.keyboard.press('Escape'); const s2 = await waitUi(p, 'scrPause');
  await p.click('#btnPauseSettings'); await waitUi(p, 'scrSettings');
  await p.click('#scrSettings .btn-back'); const s3 = await waitUi(p, 'scrPause');
  check('menus/pause: Settings from Pause, back with Esc and Done → Pause', s1 && s2 && s3 && await mode(p) === 'paused');
  await p.click('#btnRestart'); const rs = await waitMode(p, 'playing');
  check('menus/pause: Restart starts a fresh game', rs && await p.evaluate(() => PR.debug.world.time < 2));
  await p.keyboard.press('Escape'); await waitMode(p, 'paused');
  await p.click('#btnPauseMenu'); const mm = await waitMode(p, 'title');
  check('menus/pause: Main Menu returns to the title', mm && await ui(p) === 'scrTitle');
  // ---- Game over: buttons, keyboard
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing');
  await killNow(p);
  const over = await waitMode(p, 'over', 6000);
  check('menus/over: game over screen appears', over && await ui(p) === 'scrOver');
  const ovTxt = await p.textContent('#overStats');
  check('menus/over: game over stats show apples, best streak, crab snips and the floor reached', /Apples:/.test(ovTxt) && /Best streak/.test(ovTxt) && /Crab snips/.test(ovTxt) && /Reached: Lagoon Dock/.test(ovTxt) && !/Inky|shell|puffer/i.test(ovTxt), ovTxt);
  await p.screenshot({ path: OUT + '/func_over.png' });
  await sleep(800);
  // Score Card (extras.js): opens a modal with a picture, Close returns to the game over screen
  const sc0 = await p.evaluate(() => PR.Game._starts);
  await p.click('#btnScoreCard');
  const scOpen = await p.waitForFunction(() => { const m = document.getElementById('scScreen'), im = document.getElementById('scImg'); return m && !m.classList.contains('hidden') && im && im.src && im.naturalWidth > 0; }, null, { timeout: 8000 }).then(() => true, () => false);
  const scImg = await p.evaluate(() => { const im = document.getElementById('scImg'); return im ? { w: im.naturalWidth, h: im.naturalHeight } : null; });
  await p.screenshot({ path: OUT + '/func_scorecard.png' });
  await p.click('#scClose');
  const scClosed = await p.evaluate(() => document.getElementById('scScreen').classList.contains('hidden') && PR.Game.mode === 'over');
  check('menus/Score Card: opens from game over with a rendered picture, Close returns to game over, no restart', scOpen && scClosed && await p.evaluate(() => PR.Game._starts) === sc0, { scOpen, scImg, scClosed });
  await p.click('#btnScoreCard'); await p.waitForFunction(() => !document.getElementById('scScreen').classList.contains('hidden'), null, { timeout: 5000 }).catch(() => {});
  await p.keyboard.press('Escape'); await sleep(150);
  check('menus/Score Card: Esc closes the card and stays on game over', await p.evaluate(() => document.getElementById('scScreen').classList.contains('hidden') && PR.Game.mode === 'over'));
  await p.click('#btnOverMenu'); const om = await waitMode(p, 'title');
  check('menus/over: Menu button returns to the title', om);
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing'); await killNow(p); await waitMode(p, 'over', 6000);
  await sleep(800);
  const s0 = await p.evaluate(() => PR.Game._starts);
  await p.click('#btnAgain'); const ag = await waitMode(p, 'playing'); await sleep(200);
  check('menus/over: Play Again (mouse) starts exactly one game', ag && await p.evaluate(() => PR.Game._starts) === s0 + 1);
  for (const key of ['Enter', 'Space']) {
    await killNow(p); await waitMode(p, 'over', 6000);
    const sA = await p.evaluate(() => PR.Game._starts);
    await p.keyboard.press(key); await sleep(150);
    const locked = await mode(p) === 'over';
    await sleep(800);
    await p.keyboard.press(key); const again = await waitMode(p, 'playing'); await sleep(250);
    const sB = await p.evaluate(() => PR.Game._starts);
    check(`menus/over: ${key} is ignored for 0.7 s, then restarts exactly once`, locked && again && sB === sA + 1, { locked, again, starts: sB - sA });
  }
  await killNow(p); await waitMode(p, 'over', 6000);
  const sC = await p.evaluate(() => PR.Game._starts);
  await p.click('#btnAgain'); await sleep(150);
  const lockedClick = await mode(p) === 'over' && await p.evaluate(() => PR.Game._starts) === sC;
  check('menus/over: Play Again click within 0.7 s is ignored (restart lock)', lockedClick);
  await p.keyboard.press('Escape'); await sleep(100);
  check('menus/over: Esc on game over does nothing harmful', await mode(p) === 'over');
  check('menus: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// last line → snap → game over (death), using a gummy placed on the hook
async function killNow(p) {
  await p.evaluate(() => {
    const w = PR.debug.world; w.lines = 1; w.invuln = 0; w._safeT = 0;
    w.combo = 0;
    if (w.phase === 'reel') w._endReel();
    if (w.phase !== 'roam') { w.phase = 'roam'; w.hook.lost = false; }
    w._hangT = 0; w.hook.drop = false;
    if (w.hook.y < w.layout.minHookY) w.hook.y = w.hook.prevY = w.layout.minHookY + 10;
    const pf = w._spawnGummy(); pf.x = pf.prevX = w.hook.x; pf.by = pf.y = pf.prevY = w.hook.y; pf.vx = 0; pf.bobAmp = 0;
  });
}

async function sMenusTouch() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  check('touch: game detects a touch device', await p.evaluate(() => PR.Game.isTouch && document.body.classList.contains('touch')));
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await p.tap(btn); const opened = await waitUi(p, scr);
    await sleep(700);   // past the ghost-click window
    const still = await ui(p) === scr;   // ghost click must not have closed it
    await p.tap('#' + scr + ' .btn-back'); const closed = await waitUi(p, 'scrTitle');
    check(`touch/menus: ${scr} opens (stays open after the ghost click) and closes by tap`, opened && still && closed);
    await sleep(700);
  }
  await p.tap('#btnPlay'); const pl = await waitMode(p, 'playing'); await sleep(400);
  check('touch/menus: tap Play starts exactly one game', pl && await p.evaluate(() => PR.Game._starts) === 1);
  await calm(p); await sleep(1200); await calm(p);
  const c0 = await casts(p);
  await p.tap('#btnPause'); const pz = await waitMode(p, 'paused');
  check('touch/HUD: tapping Pause pauses and does not cast the hook', pz && await casts(p) === c0);
  await sleep(700);
  await p.tap('#btnResume'); const rs = await waitMode(p, 'playing'); await sleep(200);
  check('touch/menus: tap Resume resumes', rs && !(await hook(p)).holding);
  const m0 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  await p.tap('#btnMuteHud'); await sleep(250);
  const m1 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  check('touch/HUD: tapping Mute toggles sound and does not cast', m0 !== m1 && await casts(p) === c0 && !(await hook(p)).holding);
  await killNow(p); await waitMode(p, 'over', 6000); await sleep(800);
  await p.tap('#btnAgain'); const ag = await waitMode(p, 'playing');
  check('touch/over: tap Play Again restarts', ag);
  await killNow(p); await waitMode(p, 'over', 6000); await sleep(800);
  await p.tap('#btnOverMenu'); const om = await waitMode(p, 'title');
  check('touch/over: tap Menu returns to the title', om);
  check('touch/menus: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

async function sInput() {
  const { page: p, errs, ctx } = await open();
  await startPlaying(p);
  const settle = async () => { await p.evaluate(() => { const w = PR.debug.world; w.items.length = 0; }); await sleep(1300); };
  async function holdTest(name, down, up) {
    await settle();
    const a = await hook(p);
    await down(); await sleep(650);
    const b = await hook(p);
    await up(); await sleep(900);
    const c = await hook(p);
    check(`input: holding ${name} sinks the hook, releasing lets it rise`, b.y > a.y + 40 && b.holding && !c.holding && c.y < b.y - 20, { y0: a.y | 0, held: b.y | 0, released: c.y | 0 });
  }
  await holdTest('Space', () => p.keyboard.down('Space'), () => p.keyboard.up('Space'));
  await holdTest('ArrowDown', () => p.keyboard.down('ArrowDown'), () => p.keyboard.up('ArrowDown'));
  await holdTest('S', () => p.keyboard.down('s'), () => p.keyboard.up('s'));
  await holdTest('mouse', async () => { await p.mouse.move(300, 600); await p.mouse.down(); }, () => p.mouse.up());
  // two keys: hold Space, add ArrowDown, release Space → still holding; release ArrowDown → rises
  await settle();
  await p.keyboard.down('Space'); await sleep(150); await p.keyboard.down('ArrowDown'); await sleep(150);
  await p.keyboard.up('Space'); await sleep(150);
  const h1 = await hook(p);
  await p.keyboard.up('ArrowDown'); await sleep(150);
  const h2 = await hook(p);
  check('input: a second key keeps the hold when the first key is released', h1.holding && !h2.holding);
  // right mouse button does nothing
  await settle(); const cR = await casts(p);
  await p.mouse.move(300, 600); await p.mouse.down({ button: 'right' }); await sleep(200); await p.mouse.up({ button: 'right' });
  check('input: right mouse button does not cast', await casts(p) === cR);
  // HUD buttons never play (mouse)
  await settle();
  const c0 = await casts(p), mute0 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  await p.click('#btnMuteHud'); await sleep(200);
  check('input: clicking the HUD Mute button toggles sound, never casts', await casts(p) === c0 && !(await hook(p)).holding && mute0 !== await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute));
  // the Mute button now has focus: Space must sink, not click Mute again
  const mute1 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  await p.keyboard.down('Space'); await sleep(300);
  const hs = await hook(p);
  await p.keyboard.up('Space'); await sleep(200);
  const mute2 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  check('input: Space after clicking the HUD Mute button sinks (no second Mute click)', hs.holding && mute1 === mute2, { holding: hs.holding, muteToggledAgain: mute1 !== mute2 });
  await p.click('#btnMuteHud'); await sleep(150);   // sound state back
  await p.click('#btnPause'); await waitMode(p, 'paused');
  check('input: clicking the HUD Pause button pauses, never casts', await casts(p) === c0 + 1);   // +1 = the Space hold above
  await p.click('#btnResume'); await waitMode(p, 'playing');

  // ---- reel taps: exactly one reel tap per press, for mouse / Space / Enter
  for (const [name, act] of [
    ['mouse click', () => p.mouse.click(300, 600)],
    ['Space press', () => p.keyboard.press('Space')],
    ['Enter press', () => p.keyboard.press('Enter')],
    ['ArrowDown press', () => p.keyboard.press('ArrowDown')]]) {
    await setupReel(p, 'grape');
    await p.evaluate(() => { PR.debug.world.reel.needle = 0; PR.debug.world.reel.zone = 0.6; });
    const t0 = await p.evaluate(() => PR.debug.world.reel.taps);
    await act(); await sleep(120);
    const t1 = await p.evaluate(() => ({ taps: PR.debug.world.reel.taps, phase: PR.debug.world.phase }));
    check(`input: a ${name} during the reel = exactly one reel tap`, t1.taps === t0 + 1 && t1.phase === 'reel', { taps: t1.taps - t0 });
  }
  // holding a key through the hook-up: the held key is no reel tap, auto-repeat does nothing
  await setupReel(p, 'grape');
  const tr0 = await p.evaluate(() => PR.debug.world.reel.taps);
  await p.keyboard.down('Space'); await sleep(100);
  for (let i = 0; i < 5; i++) await p.keyboard.down('Space');   // auto-repeat
  await p.keyboard.up('Space'); await sleep(100);
  check('input: key auto-repeat during the reel gives one tap only', await p.evaluate(() => PR.debug.world.reel.taps) === tr0 + 1);
  // HUD during reel
  const tr1 = await p.evaluate(() => PR.debug.world.reel.taps);
  await p.click('#btnMuteHud'); await sleep(100); await p.click('#btnMuteHud'); await sleep(100);
  check('input: HUD Mute clicks during the reel are no reel taps', await p.evaluate(() => PR.debug.world.reel.taps) === tr1);
  await p.evaluate(() => PR.debug.setSpeed(1));

  // ---- hook a apple with real input: green apple parked just below the claw, hold Space
  await p.evaluate(() => { const w = PR.debug.world; if (w.phase === 'reel') w._endReel(); });
  await noCombo(p); await logEvents(p);
  await p.evaluate(() => { const w = PR.debug.world; w._g0 = w.stats.good + w.stats.perfect; w._s0 = w.stats.slip; w.stats.maxCombo = 0; });
  await settle();
  await p.evaluate(() => {
    const w = PR.debug.world, it = w._spawnFlake(false); it.type = 'lime';
    it.x = it.prevX = w.hook.x; it.by = it.y = it.prevY = w.hook.y + 110; it.vx = 0; it.bobAmp = 0;
  });
  await p.keyboard.down('Space');
  const hooked = await p.waitForFunction(() => PR.debug.world.phase === 'reel', null, { timeout: 4000 }).then(() => true, () => false);
  await p.keyboard.up('Space');
  check('input: holding Space down onto a apple hooks it (phase → reel)', hooked);
  await p.screenshot({ path: OUT + '/func_reel.png' });
  // reel it in with real taps timed off the needle
  let guard = 0;
  while (await p.evaluate(() => PR.debug.world.phase === 'reel') && guard++ < 40) {
    await p.waitForFunction(() => { const r = PR.debug.world.reel; return !r.active || Math.abs(r.needle - r.zone) < r.width * 0.25; }, null, { timeout: 5000 }).catch(() => {});
    await p.keyboard.press('Space'); await sleep(260);
  }
  await sleep(500);
  const st = await p.evaluate(() => { const w = PR.debug.world; return { g: w.totalFlakes, s: w.score, esc: w.stats.escapes, good: w.stats.good + w.stats.perfect - w._g0, slips: w.stats.slip - w._s0, combo: w.combo, maxCombo: w.stats.maxCombo, combos: w._log.filter(e => e.type === 'combo').length }; });
  check('input: timed Space taps reel the apple in (caught, scored)', st.g === 1 && st.s >= 20, st);
  check('input: every good real-time tap counted one combo event (combo carries past the catch)', st.combos === st.good && st.maxCombo >= 1 && (st.slips > 0 || st.combo === st.good), st);

  // ---- blur releases the hold and pauses
  await settle();
  await p.keyboard.down('Space'); await sleep(200);
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  await sleep(100);
  const bl = await p.evaluate(() => ({ m: PR.Game.mode, h: PR.debug.world.hook.holding }));
  await p.keyboard.up('Space');
  check('input: window blur releases the hold and pauses', bl.m === 'paused' && !bl.h, bl);
  await p.keyboard.press('Escape'); await waitMode(p, 'playing');
  // visibility hidden pauses
  await p.evaluate(() => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  const vh = await mode(p);
  await p.evaluate(() => { delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); });
  check('input: page hidden (visibilitychange) pauses', vh === 'paused');
  check('input: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

async function sTouchInput() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const cdp = await ctx.newCDPSession(p);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  await startPlaying(p);
  const F1 = [120, 650, 1], F2 = [260, 700, 2];
  await sleep(300);
  const a = await hook(p);
  await touch('touchStart', [F1]); await sleep(650);
  const b = await hook(p);
  await touch('touchEnd', []); await sleep(900);
  const c = await hook(p);
  check('touch input: holding a finger sinks the hook, lifting it lets it rise', b.y > a.y + 40 && b.holding && !c.holding && c.y < b.y - 20, { y0: a.y | 0, held: b.y | 0, released: c.y | 0 });
  // two fingers: lift the first, the second still holds
  await sleep(600);
  await touch('touchStart', [F1]); await sleep(120);
  await touch('touchStart', [F1, F2]); await sleep(120);
  await touch('touchEnd', [F1]); await sleep(150);   // CDP touchEnd lifts the listed point: F2 stays down
  const d = await hook(p);
  await touch('touchEnd', []); await sleep(150);
  const e = await hook(p);
  check('touch input: second finger keeps the hold when the first lifts', d.holding && !e.holding, { during: d.holding, after: e.holding });
  // a tap during the reel = one reel tap
  await setupReel(p, 'grape');
  await p.evaluate(() => { PR.debug.world.reel.needle = 0; PR.debug.world.reel.zone = 0.6; });
  const t0 = await p.evaluate(() => PR.debug.world.reel.taps);
  await p.touchscreen.tap(150, 650); await sleep(150);
  check('touch input: one tap during the reel = exactly one reel tap', await p.evaluate(() => PR.debug.world.reel.taps) === t0 + 1);
  // hold with one finger while reeling, tap with a second = one more tap
  const t1 = await p.evaluate(() => PR.debug.world.reel.taps);
  await touch('touchStart', [F1]); await sleep(80); await touch('touchStart', [F1, F2]); await sleep(80); await touch('touchEnd', [F1]); await sleep(80); await touch('touchEnd', []);
  await sleep(100);
  check('touch input: two fingers in the reel = two reel taps', await p.evaluate(() => PR.debug.world.reel.taps) === t1 + 2);
  // Pause by tap while another finger holds (the iOS second-finger case)
  await p.evaluate(() => { const w = PR.debug.world; w._endReel(); PR.debug.setSpeed(1); });
  await calm(p); await sleep(800);
  const hb = await p.evaluate(() => { const r = document.getElementById('btnPause').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
  await touch('touchStart', [F1]); await sleep(200);
  await touch('touchStart', [F1, [hb[0], hb[1], 3]]); await sleep(80);
  await touch('touchEnd', [[hb[0], hb[1], 3]]); await sleep(200);   // CDP touchEnd lifts the listed point
  const pz = await mode(p);
  await touch('touchEnd', []); await sleep(150);
  check('touch input: tapping Pause with a second finger while holding pauses', pz === 'paused', pz);
  check('touch input: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

async function sRules() {
  const { page: p, errs, ctx } = await open();
  await p.evaluate(() => PR.Game.setSetting('difficulty', 'normal'));   // the first-run default is Easy; these checks use Normal
  await startPlaying(p);
  const pts = { berry: 10, lime: 20, grape: 30, gold: 50 };
  // ---- Good / Perfect / slip / escape mechanics
  let r = await setupReel(p, 'grape');
  check('rules: a apple touching the claw is hooked (phase reel)', r.phase === 'reel' && r.steps >= 4, r);
  let t = await reelTap(p, 'good');
  check('rules: Good tap pulls the apple up one step, no bonus', Math.abs((t.before.y - t.after.y) - r.stepPx) < 0.01 && t.after.score === t.before.score, { dy: +(t.before.y - t.after.y).toFixed(1), stepPx: r.stepPx });
  t = await reelTap(p, 'perfect');
  check('rules: Perfect tap pulls two steps and adds +5', Math.abs((t.before.y - t.after.y) - 2 * r.stepPx) < 0.01 && t.after.score === t.before.score + 5);
  t = await reelTap(p, 'slip');
  check('rules: a miss slips the apple down half a step', Math.abs((t.after.y - t.before.y) - r.stepPx / 2) < 0.01 && t.after.slips === 1);
  await reelTap(p, 'slip');
  t = await reelTap(p, 'slip');
  const esc = await p.evaluate(() => ({ phase: PR.debug.world.phase, escapes: PR.debug.world.stats.escapes, holding: PR.debug.world.hook.holding }));
  check('rules: third slip → apple escapes, back to roaming, hold cleared', esc.phase === 'roam' && esc.escapes === 1 && !esc.holding, esc);
  r = await setupReel(p, 'grape');
  const z0 = await p.evaluate(() => PR.debug.world.reel.zone); await reelTap(p, 'good'); const z1 = await p.evaluate(() => PR.debug.world.reel.zone);
  check('rules: the green zone jumps after a tap', Math.abs(z1 - z0) >= 0.2, { z0: +z0.toFixed(2), z1: +z1.toFixed(2) });
  // ---- catch points per type with Good taps only, then with Perfect taps (catch events: points = apple value, bonus 0)
  for (const type of Object.keys(pts)) {
    await p.evaluate(() => { PR.debug.world.score = 0; });
    await setupReel(p, type, false);
    await logEvents(p);
    let n = 0; while (n++ < 30) { const x = await reelTap(p, 'good'); if (x.after.catching || x.after.phase !== 'reel') break; }
    await p.evaluate(() => PR.debug.world.update(0.4));
    const s = await p.evaluate(() => { const w = PR.debug.world; return { score: w.score, phase: w.phase, ev: w._log.filter(e => e.type === 'catch') }; });
    check(`rules: catching ${type} (${({ berry: 'red', lime: 'green', grape: 'yellow', gold: 'golden' })[type]}) with Good taps scores ${pts[type]}`, s.score === pts[type] && s.phase === 'roam' && s.ev.length === 1 && s.ev[0].points === pts[type] && s.ev[0].bonus === 0, s);
  }
  await p.evaluate(() => { PR.debug.world.score = 0; });
  await setupReel(p, 'berry');
  let np = 0, n = 0; while (n++ < 30) { const x = await reelTap(p, 'perfect'); np++; if (x.after.catching || x.after.phase !== 'reel') break; }
  await p.evaluate(() => PR.debug.world.update(0.4));
  const sp = await p.evaluate(() => PR.debug.world.score);
  check('rules: red apple with only Perfect taps scores 10 + 5 per Perfect', sp === 10 + 5 * np && np >= 1, { score: sp, perfects: np });
  check('rules: golden apple is worth 5 red apples (50 = 5 x 10)', pts.gold === 5 * pts.berry && await p.evaluate(() => PR.CONFIG.points.gold === 5 * PR.CONFIG.points.berry && PR.CONFIG.perfectBonus === 5));
  // the caught apple flies to the basket (world.tosses) and is removed; the counters move
  await p.evaluate(() => { for (let i = 0; i < 40; i++) PR.debug.world.update(0.05); });   // update() caps one call at 0.25 s; tosses fly up to 1.6 s
  const cs = await p.evaluate(() => { const w = PR.debug.world; return { items: w.items.length, tosses: w.tosses.length, gz: w.flakesInZone, total: w.totalFlakes, byType: w.stats.byType }; });
  check('rules: catches counted (flakesInZone/totalFlakes/byType)', cs.total === 5 && cs.gz === 5 && cs.byType.gold === 1 && cs.byType.berry === 2, cs);
  check('rules: the caught apple is gone after its flight to the basket (no item, no toss left)', cs.items === 0 && cs.tosses === 0, cs);
  // ---- golden apple spawn hook
  const gold = await p.evaluate(() => { const it = PR.debug.spawnGold(); return { type: it.type, vx: it.vx, x: it.x, hole: PR.debug.world.layout.holeX }; });
  check('rules: spawnGold() makes a golden apple swimming toward the hatch column', gold.type === 'gold' && Math.sign(gold.vx) === Math.sign(gold.hole - gold.x), gold);
  await p.evaluate(() => { PR.debug.world.items.length = 0; });
  // ---- floor clear → next floor + a line back (8 apples already counted: the first catch of the next floor)
  await p.evaluate(() => { const w = PR.debug.world; w.flakesInZone = w.flakesNeeded - 1; w.lines = 2; w.score = 0; });
  await setupReel(p, 'berry', false);
  await p.evaluate(() => { const w = PR.debug.world; w._log = []; if (!w._logged2) { w._logged2 = true; const o = w._emit; w._emit = function (e) { (this._log2 = this._log2 || []).push({ type: e.type, from: e.from, to: e.to }); return o.call(this, e); }; } w._log2 = []; });
  n = 0; while (n++ < 30) { const x = await reelTap(p, 'good'); if (x.after.catching || x.after.phase !== 'reel') break; }
  await p.evaluate(() => PR.debug.world.update(0.4));
  await p.evaluate(() => PR.debug.setSpeed(1));
  await sleep(150);   // the game loop drains levelUp → visuals
  const zc = await p.evaluate(() => { const w = PR.debug.world, R = PR.Game.renderer, ev = w._log2.map(e => e.type).filter(t => t === 'levelUp' || t === 'gravityShift'), gs = w._log2.find(e => e.type === 'gravityShift'); return { level: w.level, zone: w.zone, lines: w.lines, gz: w.flakesInZone, vis: R.vis.cur, banner: !!R.banner, shift: !!(R.banner && R.banner.shift), ev, gs, target: w.gravity.target }; });
  check('rules: clearing the floor → level 2 (Banana Loft), +1 line, counter reset, new visuals + banner', zc.level === 1 && zc.zone === 1 && zc.lines === 3 && zc.gz === 0 && zc.vis === 1 && zc.banner, zc);
  check('rules: the floor clear emits levelUp then gravityShift {from 1, to 0.7}; banner carries the "Gravity shift!" tag', zc.ev.join() === 'levelUp,gravityShift' && zc.gs && Math.abs(zc.gs.from - 1) < 1e-9 && Math.abs(zc.gs.to - 0.7) < 1e-9 && zc.target === 0.7 && zc.shift, zc);
  await p.evaluate(() => PR.debug.setSpeed(0));
  await p.evaluate(() => { const w = PR.debug.world; w.flakesInZone = w.flakesNeeded - 1; w.lines = 3; });
  await setupReel(p, 'berry', false);
  n = 0; while (n++ < 30) { const x = await reelTap(p, 'good'); if (x.after.catching || x.after.phase !== 'reel') break; }
  await p.evaluate(() => PR.debug.world.update(0.4));
  const zc2 = await p.evaluate(() => ({ level: PR.debug.world.level, lines: PR.debug.world.lines }));
  check('rules: lines never exceed 3 on floor clear', zc2.level === 2 && zc2.lines === 3, zc2);
  const lp = await p.evaluate(() => { const w = PR.debug.world; PR.debug.gotoLevel(4); return { zone: w.zone, loop: w.loop, faster: w._needle > 0 && w._mult() > 1 }; });
  check('rules: after the Starry Lookout the floors loop (level 4 → zone 0, loop 1, faster)', lp.zone === 0 && lp.loop === 1 && lp.faster, lp);
  await p.evaluate(() => PR.debug.gotoLevel(0));
  // ---- crab snap → lines −1, invulnerable while the new line drops in
  const sn = await p.evaluate(() => {
    const w = PR.debug.world, L = w.layout; w.items.length = 0; w.lines = 3; w.invuln = 0; w._safeT = 0; w.phase = 'roam';
    Object.assign(w.hook, { lost: false, drop: false }); w.hook.y = w.hook.prevY = L.minHookY + 100;
    const pf = w._spawnGummy(); pf.x = pf.prevX = w.hook.x; pf.by = pf.y = pf.prevY = w.hook.y; pf.vx = 0; pf.bobAmp = 0;
    w.update(1 / 120);
    const a = { lines: w.lines, phase: w.phase, lost: w.hook.lost, puffed: pf.state };
    for (let i = 0; i < 21; i++) w.update(0.05);
    const b = { phase: w.phase, invuln: w.invuln };
    const pf2 = w._spawnGummy(); pf2.x = pf2.prevX = w.hook.x; pf2.by = pf2.y = pf2.prevY = Math.max(w.hook.y, L.waterTop + 5); pf2.vx = 0; pf2.bobAmp = 0;
    w.hook.drop = false; w.hook.y = w.hook.prevY = pf2.y;
    w.update(1 / 120);
    return { a, b, linesAfterInvuln: w.lines };
  });
  check('rules: crab bump snaps the line: lines 3→2, phase snap, crab puffs', sn.a.lines === 2 && sn.a.phase === 'snap' && sn.a.lost && sn.a.puffed === 'puffed', sn.a);
  check('rules: a new line comes back after ~1 s and is briefly invulnerable', sn.b.phase === 'roam' && sn.b.invuln > 0 && sn.linesAfterInvuln === 2, sn);
  const ir = await p.evaluate(() => PR.debug.world.lines);
  await setupReel(p, 'grape');
  const ir2 = await p.evaluate(() => {
    const w = PR.debug.world; w.invuln = 0;
    const pf = w._spawnGummy(); pf.x = pf.prevX = w.hook.x; pf.by = pf.y = pf.prevY = w.hook.y; pf.vx = 0; pf.bobAmp = 0;
    w.update(0.05); return { lines: w.lines, phase: w.phase };
  });
  check('rules: crabs ignore the claw while reeling', ir2.lines === ir && ir2.phase === 'reel', ir2);
  await p.evaluate(() => { const w = PR.debug.world; w._endReel(); w.items.length = 0; });
  // ---- game over at 0 lines, best score per difficulty
  await p.evaluate(() => { PR.debug.world.score = 135; });
  await p.evaluate(() => PR.debug.setSpeed(1));
  await killNow(p);
  await sleep(120);
  const death = await p.evaluate(() => ({ phase: PR.debug.world.phase, lines: PR.debug.world.lines, mode: PR.Game.mode, deadT: PR.Game.deadT }));
  check('rules: last line snapped → phase over, lines 0', death.phase === 'over' && death.lines === 0, death);
  await p.keyboard.press('Escape');
  await p.evaluate(() => window.dispatchEvent(new Event('blur')));
  const dm = await mode(p);
  check('pause: Esc / blur during the death moment do not pause', dm === 'playing', dm);
  const ov = await waitMode(p, 'over', 4000);
  check('rules: game over screen ≈1.4 s after the last snap', ov);
  const ovs = await p.evaluate(() => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stored: localStorage.getItem('gas:best_normal') }));
  check('rules: game over shows score, best and NEW!, best saved for normal (gas:best_normal)', ovs.score === '135' && ovs.best === '135' && ovs.nb && ovs.stored === '135', ovs);
  check('rules: the death recorded in PR.debug.stats', await p.evaluate(() => PR.debug.stats.games === 1 && PR.debug.stats.scores[0] === 135));
  await sleep(800);
  await p.keyboard.press('Enter'); await waitMode(p, 'playing');
  await p.evaluate(() => { PR.debug.world.score = 40; });
  await killNow(p); await waitMode(p, 'over', 5000);
  const ovs2 = await p.evaluate(() => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stored: localStorage.getItem('gas:best_normal') }));
  check('rules: a lower score keeps the best and shows no NEW!', ovs2.score === '40' && ovs2.best === '135' && !ovs2.nb && ovs2.stored === '135', ovs2);
  await sleep(800); await p.click('#btnOverMenu'); await waitMode(p, 'title');
  check('rules: title shows the best score for the current difficulty (normal 135)', (await p.textContent('#bestTitle')) === '135');
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('#setDifficulty button[data-v=easy]');
  await p.click('#scrSettings .btn-back'); await waitUi(p, 'scrTitle');
  const eb = await p.textContent('#bestTitle');
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing');
  const ed = await p.evaluate(() => ({ d: PR.debug.world.difficulty, need: PR.debug.world.flakesNeeded }));
  await p.evaluate(() => { PR.debug.world.score = 60; }); await killNow(p); await waitMode(p, 'over', 5000);
  const es = await p.evaluate(() => ({ easy: localStorage.getItem('gas:best_easy'), normal: localStorage.getItem('gas:best_normal') }));
  check('rules: Easy has its own best (title 0, game easy with 8 apples/floor, saved separately)', eb === '0' && ed.d === 'easy' && ed.need === 8 && es.easy === '60' && es.normal === '135', { eb, ed, es });
  await sleep(800); await p.click('#btnOverMenu'); await waitMode(p, 'title');
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('#btnResetBest'); const armed = await p.evaluate(() => [localStorage.getItem('gas:best_easy'), document.getElementById('btnResetBest').textContent]);
  await p.click('#btnResetBest'); const cleared = await p.evaluate(() => [localStorage.getItem('gas:best_easy'), localStorage.getItem('gas:best_normal')]);
  check('settings: Reset best asks "Sure?" first and clears all bests on the second tap', armed[0] === '60' && /Sure\?/.test(armed[1]) && cleared[0] === null && cleared[1] === null, { armed, cleared });
  await p.click('#setDifficulty button[data-v=normal]');
  check('rules: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ---------------------------------------------------------------- the streak (combo): a stat + click pitch only (no helper)
async function sCombo() {
  const { page: p, errs, ctx } = await open();
  await p.evaluate(() => PR.Game.setSetting('difficulty', 'normal'));
  await startPlaying(p);
  const W = fn => p.evaluate(fn);
  // 1) counting: 3 Good/Perfect taps → combo 3 with one combo event each
  await setupReel(p, 'grape'); await logEvents(p);
  await reelTap(p, 'good'); await reelTap(p, 'perfect'); await reelTap(p, 'good');
  let s = await W(() => { const w = PR.debug.world; return { combo: w.combo, max: w.stats.maxCombo, ev: w._log.map(e => e.type + (e.combo != null ? e.combo : '')) }; });
  check('combo: each Good / Perfect reel tap adds 1 (combo events 1,2,3), maxCombo follows', s.combo === 3 && s.max >= 3 && s.ev.filter(e => e.startsWith('combo')).join() === 'combo1,combo2,combo3', s);
  // 2) a slip breaks it: comboBreak with the lost combo
  await logEvents(p); await reelTap(p, 'slip');
  s = await W(() => { const w = PR.debug.world; return { combo: w.combo, ev: w._log.filter(e => e.type === 'comboBreak').map(e => e.combo) }; });
  check('combo: a slip resets the combo to 0 and emits comboBreak(3)', s.combo === 0 && s.ev.length === 1 && s.ev[0] === 3, s);
  // 3) a break of combo 1 is silent (no comboBreak below 2)
  await logEvents(p); await reelTap(p, 'good'); await reelTap(p, 'slip');
  s = await W(() => { const w = PR.debug.world; return { combo: w.combo, ev: w._log.filter(e => e.type === 'comboBreak').length }; });
  check('combo: losing a combo of 1 resets it without a comboBreak event', s.combo === 0 && s.ev === 0, s);
  // 4) a catch keeps the combo going into the next apple
  await setupReel(p, 'berry', false); await logEvents(p);
  let n = 0; while (n++ < 10) { const x = await reelTap(p, 'good'); if (x.after.catching || x.after.phase !== 'reel') break; }
  await W(() => PR.debug.world.update(0.4));
  s = await p.evaluate(n => { const w = PR.debug.world; return { combo: w.combo, taps: n, phase: w.phase, caught: w._log.some(e => e.type === 'catch'), breaks: w._log.filter(e => e.type === 'comboBreak').length }; }, n);
  check('combo: a catch does not reset the combo (carries on into the next apple)', s.caught && s.combo === s.taps && s.breaks === 0, s);
  // escape and snap break it too
  s = await W(() => {
    const w = PR.debug.world; w.combo = 4; w._log = [];
    w.phase = 'roam'; w._escape(); const a = w.combo;
    w.combo = 3; w.lines = 3; w.invuln = 0; const pf = w._spawnGummy(); w._snap(pf); const b = w.combo;
    w.items.length = 0; w.phase = 'roam'; w.hook.lost = false; w.lines = 3;
    return { afterEscape: a, afterSnap: b, breaks: w._log.filter(e => e.type === 'comboBreak').map(e => e.combo) };
  });
  check('combo: an escape and a snap reset the combo too (comboBreak 4, 3)', s.afterEscape === 0 && s.afterSnap === 0 && s.breaks.join() === '4,3', s);
  for (let i = 0; i < 25; i++) await W(() => PR.debug.world.update(0.05));   // the new line drops in
  // no helper is left in the world (the scaffold's Inky twist was removed)
  s = await W(() => { const w = PR.debug.world; return { helper: 'helper' in w, forceHelper: typeof w.forceHelper, dbgHelper: typeof PR.debug.helper, helperCfg: Object.keys(PR.CONFIG).filter(k => /^helper|^shoo/.test(k)) }; });
  check('combo: no Inky helper left (world.helper, forceHelper, PR.debug.helper, helper*/shoo* CONFIG all gone)', !s.helper && s.forceHelper === 'undefined' && s.dbgHelper === 'undefined' && s.helperCfg.length === 0, s);
  // 5 good taps in a row: no bonus and the zone does NOT widen (the old Inky reward is gone)
  let r = await setupReel(p, 'grape');
  for (let i = 0; i < 3; i++) await reelTap(p, 'good');
  await W(() => { const w = PR.debug.world; if (w.phase === 'reel') w._endReel(); });
  r = await setupReel(p, 'grape', true, true); await logEvents(p);
  await reelTap(p, 'good'); await reelTap(p, 'good');
  s = await W(() => { const w = PR.debug.world; return { combo: w.combo, width: w.reel.width, base: w._reelWidth, ev: w._log.map(e => e.type) }; });
  check('combo: a streak of 5 changes nothing in the rules (zone width unchanged, no helper events)', s.combo === 5 && Math.abs(s.width - s.base) < 1e-9 && !s.ev.some(t => /helper/.test(t)), s);
  await W(() => { PR.debug.world._endReel(); PR.debug.setSpeed(1); });
  check('combo: no console errors', errs.length === 0 && await W(() => PR.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ---------------------------------------------------------------- the twist: gravity per floor
async function sGravity() {
  const { page: p, errs, ctx } = await open();
  await p.evaluate(() => PR.Game.setSetting('difficulty', 'normal'));
  await startPlaying(p);
  const W = fn => p.evaluate(fn);
  const W1 = (fn, a) => p.evaluate(fn, a);
  check('gravity: CONFIG.gravityZone = [1, 0.7, 1.3, 0.5], blend 2.5 s', await W(() => JSON.stringify(PR.CONFIG.gravityZone) === '[1,0.7,1.3,0.5]' && PR.CONFIG.gravityBlend === 2.5));
  check('gravity: a new game starts at 1x on the Lagoon Dock (getState().gravity)', await W(() => { const st = PR.debug.getState(); return st.gravity === 1 && st.gravityTarget === 1 && PR.debug.world.zone === 0; }));
  // every floor (and the loop): target, smooth blend, gravityShift event, value reached after 2.5 s
  const res = await W(() => {
    PR.debug.setSpeed(0);
    const w = PR.debug.world, out = [];
    w._stepCurrent = function () { this.current.value = this.current.target = 0; };
    const ev = []; const o = w._emit; w._emit = function (e) { if (e.type === 'gravityShift' || e.type === 'levelUp') ev.push({ type: e.type, from: e.from, to: e.to }); return o.call(this, e); };
    for (const lv of [1, 2, 3, 4, 5]) {
      w.items.length = 0; w._flakeT = w._gumT = w._fishT = 1e9;
      ev.length = 0;
      const before = w.gravity.value;
      PR.debug.gotoLevel(lv);
      let maxStep = 0, prev = w.gravity.value, mid = null, mono = true;
      for (let i = 0; i < 3 * 120; i++) {
        w.items.length = 0; w.update(1 / 120);
        const v = w.gravity.value; maxStep = Math.max(maxStep, Math.abs(v - prev));
        if ((w.gravity.target - before) * (v - prev) < -1e-12) mono = false;
        prev = v; if (i === 150) mid = v;
      }
      out.push({ lv, zone: w.zone, before: +before.toFixed(3), target: w.gravity.target, value: +w.gravity.value.toFixed(4), mid: +mid.toFixed(3), maxStep: +maxStep.toFixed(5), mono, ev: ev.map(e => e.type).join(), from: ev[1] && ev[1].from, to: ev[1] && ev[1].to, state: PR.debug.getState().gravity });
    }
    w._emit = o; delete w._stepCurrent;
    PR.debug.gotoLevel(0); for (let i = 0; i < 3 * 120; i++) { w.items.length = 0; w.update(1 / 120); }
    return out;
  });
  const want = [0.7, 1.3, 0.5, 1.0, 0.7];
  res.forEach((r, i) => check(`gravity: level ${r.lv + 1} (zone ${r.zone}) → target ${want[i]}, eases monotonically from ${r.before} (step < 0.0045), reached after 3 s; levelUp then gravityShift {from, to}`,
    Math.abs(r.target - want[i]) < 1e-9 && Math.abs(r.value - want[i]) < 1e-6 && r.mono && r.maxStep < 0.0045 && r.ev === 'levelUp,gravityShift' && Math.abs(r.from - r.before) < 1e-6 && Math.abs(r.to - want[i]) < 1e-9 && Math.abs(r.state - r.value) < 1e-9, r));
  check('gravity: mid-blend the value is between the old and the new floor (no jump)', res.every(r => (r.mid - r.before) * (r.target - r.mid) >= -1e-9 && Math.abs(r.mid - r.target) > 1e-3), res.map(r => [r.before, r.mid, r.target]));
  check('gravity: gravityAt(dt) predicts the blend (pure)', await W(() => { const w = PR.debug.world; PR.debug.gotoLevel(2); const p1 = w.gravityAt(1), v0 = w.gravity.value; for (let i = 0; i < 120; i++) w.update(1 / 120); const ok = Math.abs(w.gravity.value - p1) < 0.01 && v0 !== p1; PR.debug.gotoLevel(0); for (let i = 0; i < 360; i++) w.update(1 / 120); return ok; }));
  // the claw's terminal speeds follow the floor (k = 1/2): measured by holding in each gravity
  const claw = await W(() => {
    const w = PR.debug.world, L = w.layout, out = {};
    w._stepCurrent = function () { this.current.value = this.current.target = 0; };
    for (const z of [0, 1, 2, 3]) {
      PR.debug.gotoLevel(z); for (let i = 0; i < 360; i++) { w.items.length = 0; w.update(1 / 120); }
      w.items.length = 0; w._flakeT = w._gumT = w._fishT = 1e9; w.phase = 'roam'; w._hangT = 0;
      Object.assign(w.hook, { lost: false, drop: false, vy: 0 }); w.hook.y = w.hook.prevY = L.minHookY;
      w.press(); let vMax = 0; for (let i = 0; i < 120 && w.hook.y < L.maxHookY - 30; i++) { w.update(1 / 120); vMax = Math.max(vMax, w.hook.vy); }
      w.release(); let vUp = 0; for (let i = 0; i < 240 && w.hook.y > L.minHookY + 30; i++) { w.update(1 / 120); vUp = Math.max(vUp, -w.hook.vy); }
      out[z] = { g: w.gravity.value, sink: +vMax.toFixed(1), rise: +vUp.toFixed(1), terms: w.clawTerms(w.gravity.value) };
    }
    delete w._stepCurrent; PR.debug.gotoLevel(0); for (let i = 0; i < 360; i++) w.update(1 / 120);
    return out;
  });
  const near = (a, b, tol) => Math.abs(a - b) <= Math.abs(b) * tol;
  check('gravity: claw sinks fastest on the heavy floor and slowest on the moon floor (1.3 > 1 > 0.7 > 0.5)', claw[2].sink > claw[0].sink && claw[0].sink > claw[1].sink && claw[1].sink > claw[3].sink, claw);
  check('gravity: claw sink speed ratio heavy/moon ≈ sqrt(1.3/0.5) = 1.61 (k = 1/2, ±12%)', near(claw[2].sink / claw[3].sink, Math.sqrt(1.3 / 0.5), 0.12), { ratio: +(claw[2].sink / claw[3].sink).toFixed(3) });
  check('gravity: measured sink speed ≈ clawTerms(g).sink on every floor (±8%)', [0, 1, 2, 3].every(z => near(claw[z].sink, claw[z].terms.sink, 0.08)), [0, 1, 2, 3].map(z => [claw[z].sink, +claw[z].terms.sink.toFixed(1)]));
  // the toss: lands exactly in the basket rim, flight time follows gravity, Gizmo hops, "+N" shows at the basket
  const tossAt = async (z, type) => {
    await W1(z => { PR.debug.gotoLevel(z); const w = PR.debug.world; for (let i = 0; i < 360; i++) { w.items.length = 0; w.update(1 / 120); } }, z);
    await setupReel(p, type, false);
    await W(() => { const w = PR.debug.world; w._tl = []; w._tossEv = []; if (!w._tossHooked) { w._tossHooked = true; const o = w._emit; w._emit = function (e) { if (e.type === 'toss' || e.type === 'tossLand' || e.type === 'catch') (this._tossEv = this._tossEv || []).push({ type: e.type, x: e.x, y: e.y, T: e.T, appleType: e.appleType, points: e.points }); return o.call(this, e); }; } });
    let n = 0; while (n++ < 30) { const x = await reelTap(p, 'good'); if (x.after.catching || x.after.phase !== 'reel') break; }
    return W(() => {
      const w = PR.debug.world, L = w.layout, out = { g: w.gravity.value, n0: w.tosses.length };
      // let the catch tween finish, then follow the toss
      let t = 0, path = [], hopMax = 0, launched = false, tLand = null;
      for (let i = 0; i < 4 * 120; i++) {
        w.update(1 / 120); t += 1 / 120; hopMax = Math.max(hopMax, w.taffy.hop);
        if (w.tosses.length) { launched = true; const ts = w.tosses[0]; path.push([ts.x, ts.y]); out.T = ts.T; out.G = ts.G; }
        if (launched && !w.tosses.length && tLand == null) tLand = t;
      }
      const land = w._tossEv.find(e => e.type === 'tossLand'), toss = w._tossEv.find(e => e.type === 'toss');
      const ys = path.map(q => q[1]);
      out.launched = launched; out.land = land; out.toss = toss && { T: toss.T };
      out.basket = { x: L.basketX, y: L.basketY, holeX: L.holeX, surfaceY: L.surfaceY };
      out.apex = Math.min(...ys); out.start = path[0]; out.last = path[path.length - 1];
      out.flightSteps = path.length; out.hopMax = +hopMax.toFixed(1); out.squashAfter = w.taffy.squash; out.tossesLeft = w.tosses.length;
      return out;
    });
  };
  const t0 = await tossAt(0, 'grape');
  check('toss: a catch starts one toss (world.tosses), a "toss" event with T = clamp(tossT*g^-0.75) at 1x = 1.0 s', t0.launched && t0.toss && Math.abs(t0.toss.T - 1.0) < 1e-6, { T: t0.toss && t0.toss.T, n0: t0.n0 });
  check('toss: the apple flies up in an arc (apex above both ends) and lands exactly in the basket rim (tossLand at basketX/basketY)', t0.land && Math.abs(t0.land.x - t0.basket.x) < 1e-6 && Math.abs(t0.land.y - t0.basket.y) < 1e-6 && t0.apex < Math.min(t0.start[1], t0.basket.y) - 10 && t0.tossesLeft === 0 && t0.land.appleType === 'grape', { land: t0.land, basket: t0.basket, apex: t0.apex, start: t0.start });
  check('toss: the basket sits left of the hatch on the balcony (basketX < holeX, rim above surfaceY)', t0.basket.x < t0.basket.holeX - 60 && t0.basket.y < t0.basket.surfaceY, t0.basket);
  check('toss: Gizmo hops on a catch (about v0^2 / (2·1400·g) = 20.6 px at 1x) and lands with a squash', Math.abs(t0.hopMax - 240 * 240 / (2 * 1400)) < 2.5, { hopMax: t0.hopMax });
  const t3 = await tossAt(3, 'berry'), t2 = await tossAt(2, 'lime');
  check('toss: flight time is longer on the moon floor (0.5x: 1.6 s cap) and shorter on the heavy floor (1.3x: 0.82 s)', t3.toss && t2.toss && Math.abs(t3.toss.T - Math.min(1.6, Math.pow(0.5, -0.75))) < 1e-3 && Math.abs(t2.toss.T - Math.max(0.8, Math.pow(1.3, -0.75))) < 1e-3, { moon: t3.toss && t3.toss.T, heavy: t2.toss && t2.toss.T });
  check('toss: toss gravity G = 900·g on every floor, and still lands in the basket', Math.abs(t3.G - 450) < 1e-6 && Math.abs(t2.G - 1170) < 1e-6 && t3.land && t2.land && Math.abs(t3.land.x - t3.basket.x) < 1e-6 && Math.abs(t2.land.y - t2.basket.y) < 1e-6, { G3: t3.G, G2: t2.G });
  check('toss: Gizmo hops higher in low gravity (0.5x ≈ 41 px) than in heavy (1.3x ≈ 16 px)', Math.abs(t3.hopMax - 41.1) < 3 && Math.abs(t2.hopMax - 15.8) < 2.5, { moon: t3.hopMax, heavy: t2.hopMax });
  // real time: the "+N" appears at the basket when the toss lands, and the HUD score shows the new total
  await W(() => { PR.debug.gotoLevel(0); });
  await setupReel(p, 'grape', false);
  await W(() => { const w = PR.debug.world; w.score = 100; const R = PR.Game.renderer; R._said = []; const o = R.say; if (!R._sayHooked) { R._sayHooked = true; R.say = function (t, x, y) { (this._said = this._said || []).push({ t, x: Math.round(x), y: Math.round(y), at: performance.now() }); return o.apply(this, arguments); }; }
    const ot = R.text; if (!R._textHooked) { R._textHooked = true; R.text = function (g, s) { (R._texts = R._texts || new Set()).add(String(s)); return ot.apply(this, arguments); }; } R._texts = new Set(); });
  let n = 0; while (n++ < 30) { const x = await reelTap(p, 'good'); if (x.after.catching || x.after.phase !== 'reel') break; }
  const tCatch = Date.now();
  await W(() => PR.debug.setSpeed(1));
  await sleep(1600);
  const said = await W(() => { const R = PR.Game.renderer, L = PR.debug.world.layout; return { said: R._said.filter(s => /^\+\d/.test(s.t)), basketX: L.basketX, surfaceY: L.surfaceY, score: PR.debug.world.score, hud: [...R._texts].includes(String(PR.debug.world.score)) }; });
  const plus = said.said.find(s => s.t === '+30');
  check('toss: "+30" pops above the basket when the apple lands (not at the hatch)', !!plus && Math.abs(plus.x - said.basketX) < 60 && plus.y < said.surfaceY, said);
  check('toss: the HUD score plate shows the new score (130)', said.score === 130 && said.hud, { score: said.score, hud: said.hud });
  await p.screenshot({ path: OUT + '/func_toss.png' });
  // the gauge: the needle eases to the floor gravity; a gravityShift makes it pop; the banner says "Gravity shift!"
  await W(() => { const R = PR.Game.renderer; R._texts = new Set(); PR.debug.gotoLevel(3); });
  await sleep(200);
  const pop = await W(() => PR.Game.renderer.gaugePop);
  await sleep(1400);
  const mid = await W(() => { const R = PR.Game.renderer; return { needle: R.needle, g: PR.debug.world.gravity.value, banner: R.banner && { s: R.banner.s, shift: R.banner.shift, t: R.banner.t }, texts: [...R._texts].filter(t => /Gravity|Starry|gravity/.test(t)) }; });
  await p.screenshot({ path: OUT + '/func_gravity_banner.png' });
  await sleep(2600);
  const end = await W(() => ({ needle: PR.Game.renderer.needle, g: PR.debug.world.gravity.value, target: PR.debug.world.gravity.target }));
  check('gauge: a gravityShift makes the gauge pop (gaugePop > 0)', pop > 0.5, pop);
  check('banner: the floor banner shows "Starry Lookout" with the "Gravity shift! 0.5x · moon-floaty" tag', mid.banner && mid.banner.s === 3 && mid.banner.shift && mid.texts.some(t => /Starry Lookout/.test(t)) && mid.texts.some(t => /^Gravity shift!.*0\.5/.test(t)), mid);
  check('gauge: the label reads the live gravity ("… gravity") and the needle ends at 0.5', mid.texts.some(t => /× gravity$/.test(t)) && Math.abs(end.needle - 0.5) < 0.02 && end.target === 0.5, { mid: mid.texts, end });
  check('gravity: no console errors', errs.length === 0 && await W(() => PR.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ---------------------------------------------------------------- the gentle current
async function sCurrent() {
  const { page: p, errs, ctx } = await open();
  await p.evaluate(() => PR.Game.setSetting('difficulty', 'normal'));
  await startPlaying(p);
  const res = await p.evaluate(() => {
    PR.debug.setSpeed(0);
    const w = PR.debug.world; delete w._stepCurrent;
    const out = [];
    let maxJump = 0;
    for (let z = 0; z < 4; z++) {
      PR.debug.gotoLevel(z); w.items.length = 0; w._flakeT = w._gumT = w._fishT = 1e9;
      let prev = w.current.value, minA = 9, maxA = 0, signs = new Set();
      for (let i = 0; i < 30 * 120; i++) {
        w.update(1 / 120);
        const v = w.current.value; maxJump = Math.max(maxJump, Math.abs(v - prev)); prev = v;
        if (w.zoneTime > 4.01) { minA = Math.min(minA, Math.abs(v)); maxA = Math.max(maxA, Math.abs(v)); signs.add(Math.sign(v)); }
      }
      out.push({ z, dir: w.current.dir, mul: w.current.mul, period: w.current.period, minA: +minA.toFixed(3), maxA: +maxA.toFixed(3), signs: [...signs], wind: w.wind === w.current });
    }
    // floor change from the rooftop (dir −1) to the cellar (dir +1) mid-sway: largest step
    let jump2 = 0, pv = w.current.value; PR.debug.gotoLevel(4);
    for (let i = 0; i < 6 * 120; i++) { w.update(1 / 120); jump2 = Math.max(jump2, Math.abs(w.current.value - pv)); pv = w.current.value; }
    PR.debug.gotoLevel(0);
    return { out, maxJump, jump2 };
  });
  for (const s of res.out) check(`current floor ${s.z}: never 0 and never flips (|v| 0.10..0.60, one sign = dir ${s.dir}), period ${s.period} s`, s.signs.length === 1 && s.signs[0] === s.dir && s.minA >= 0.099 && s.maxA <= 0.601 && s.wind, s);
  check('current: direction alternates per floor (+, −, +, −)', res.out.map(s => s.dir).join() === '1,-1,1,-1', res.out.map(s => s.dir));
  check('current: the rooftop is the liveliest floor (strength 1.3), the library the quietest', res.out[3].mul === Math.max(...res.out.map(s => s.mul)) && res.out[2].mul === Math.min(...res.out.map(s => s.mul)), res.out.map(s => s.mul));
  check('current: no jump on floor changes (largest step < 0.005 per 1/120 s)', res.maxJump < 0.005 && res.jump2 < 0.005, { maxJump: +res.maxJump.toFixed(5), jump2: +res.jump2.toFixed(5) });
  // the line sways with depth in a steady current
  const sway = await p.evaluate(() => {
    const w = PR.debug.world, L = w.layout, res = {};
    w.items.length = 0; w._flakeT = w._gumT = w._fishT = 1e9;
    for (const [name, y, v] of [['shallow', L.minHookY + 20, 0.6], ['mid', (L.minHookY + L.maxHookY) / 2, 0.6], ['deep', L.maxHookY, 0.6], ['deepLeft', L.maxHookY, -0.6]]) {
      w._stepCurrent = function () { this.current.value = this.current.target = v; };
      w.phase = 'roam'; Object.assign(w.hook, { lost: false, drop: false, holding: false });
      for (let i = 0; i < 6 * 120; i++) { w.hook.y = w.hook.prevY = y; w.hook.vy = 0; w.update(1 / 120); }
      res[name] = { sway: +w.hook.sway.toFixed(2), x: +(w.hook.x - L.holeX).toFixed(2), expect: +(v * w.driftMax() * w.depthFrac(y)).toFixed(2) };
    }
    delete w._stepCurrent;
    return res;
  });
  const near = (a, b) => Math.abs(a - b) <= Math.max(1, Math.abs(b) * 0.08);
  check('current: claw sway settles at current × driftMax × depth (shallow < mid < deep, ≤ 20 px)', near(sway.shallow.sway, sway.shallow.expect) && near(sway.mid.sway, sway.mid.expect) && near(sway.deep.sway, sway.deep.expect) && sway.shallow.sway < sway.mid.sway && sway.mid.sway < sway.deep.sway && sway.deep.sway <= 20, sway);
  check('current: the claw is drawn where it sways (hook.x = hatch + sway) and swings the other way in an opposite current', near(sway.deep.x, sway.deep.sway) && sway.deepLeft.sway < -0.9 * sway.deep.sway, { deep: sway.deep, deepLeft: sway.deepLeft });
  const cur = await p.evaluate(() => {
    const w = PR.debug.world; const it = { vx: 30, y: w.layout.waterTop + 20, boost: 1 };
    const set = v => { w.current.value = v; return +w.effVx(it).toFixed(2); };
    const a = set(0.6), b = set(-0.6), c = set(0); const slow = { vx: 2, y: it.y, boost: 1 }; w.current.value = -0.6; const d = w.effVx(slow);
    return { with: a, against: b, calm: c, slowAgainst: +d.toFixed(2) };
  });
  check('current: swimmers drift with the current (faster with it, slower against, never stall or turn round)', cur.with > cur.calm && cur.against < cur.calm && cur.against > 0 && cur.slowAgainst >= 0.8 - 1e-9, cur);
  check('current: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

async function sMuteSettings() {
  // ---- ?mute=1 is never saved; M toggles; settings persist across reload
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let o = await open(null, '?mute=1', ctx);
  let p = o.page;
  const st = () => p.evaluate(() => ({ s: JSON.parse(localStorage.getItem('gas:settings') || 'null'), g: Object.assign({}, PR.Game.settings), url: PR.Game.urlMute }));
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('label.set:has(#setSfx) .tog');
  let a = await st();
  check('mute: ?mute=1 starts muted but is not written into settings', a.url === true && a.s && a.s.muted === false && a.s.sfx === false, a);
  await p.keyboard.press('Escape'); await waitUi(p, 'scrTitle');
  await p.keyboard.press('m'); a = await st();
  check('mute: M under ?mute=1 turns sound on without saving muted', a.url === false && !a.g.muted && a.s.muted === false, a);
  await p.keyboard.press('m'); a = await st();
  check('mute: M again mutes and saves muted=true (a real choice)', a.g.muted === true && a.s.muted === true, a);
  await p.keyboard.press('m'); a = await st();
  check('mute: M again unmutes and saves', a.g.muted === false && a.s.muted === false, a);
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing');
  await p.keyboard.press('m'); a = await st();
  const icon = await p.evaluate(() => document.getElementById('btnMuteHud').innerHTML.includes('M16 9l5 6'));
  check('mute: M in game mutes and the HUD icon shows muted', a.g.muted === true && icon && await mode(p) === 'playing');
  await p.keyboard.press('m');
  // settings: music off, difficulty hard, sfx stays off → reload without ?mute
  await p.evaluate(() => PR.Game.toTitle());
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  await p.click('label.set:has(#setMusic) .tog');
  await p.click('#setDifficulty button[data-v=hard]');
  await p.click('#scrSettings .btn-back');
  await o.page.close();
  o = await open(null, '?seed=2', ctx); p = o.page;
  a = await st();
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  const dom = await p.evaluate(() => ({ sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, diff: document.querySelector('#setDifficulty button.on') && document.querySelector('#setDifficulty button.on').dataset.v }));
  check('settings: sound, music and difficulty persist across reload (state + controls)', a.g.sfx === false && a.g.music === false && a.g.difficulty === 'hard' && !a.g.muted && !a.url && dom.sfx === false && dom.music === false && dom.diff === 'hard', { g: a.g, dom });
  await p.keyboard.press('Escape');
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing');
  check('settings: the saved difficulty is used by the next game', await p.evaluate(() => PR.debug.world.difficulty === 'hard' && PR.debug.world.flakesNeeded === 10));
  await p.evaluate(() => PR.Game.toTitle());
  // ?diff= flag is never saved
  await o.page.close();
  o = await open(null, '?mute=1&diff=easy', ctx); p = o.page;
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings'); await p.click('label.set:has(#setSfx) .tog');
  const sd = await p.evaluate(() => JSON.parse(localStorage.getItem('gas:settings')).difficulty);
  check('settings: ?diff=easy test flag is not saved into settings', sd === 'hard', sd);
  // restore defaults
  await p.click('label.set:has(#setMusic) .tog'); await p.click('#setDifficulty button[data-v=normal]');
  check('settings: no console errors', o.errs.length === 0, o.errs.slice(0, 3));
  await ctx.close();
}

async function sPictures() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 1280, height: 720 } }, '?mute=1&seed=4');
  // make test images in the browser (canvas → bytes)
  const mk = await p.evaluate(async () => {
    const out = {};
    const enc = (c, type, q) => new Promise(r => c.toBlob(b => { const fr = new FileReader(); fr.onload = () => r(fr.result.split(',')[1]); fr.readAsDataURL(b); }, type, q));
    let c = document.createElement('canvas'); c.width = 300; c.height = 240; let g = c.getContext('2d');
    g.fillStyle = '#e33'; g.beginPath(); g.arc(150, 120, 90, 0, 7); g.fill(); g.fillStyle = '#fff'; g.fillRect(120, 90, 60, 60);
    out.png = await enc(c, 'image/png');
    c = document.createElement('canvas'); c.width = 800; c.height = 600; g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 800, 600); gr.addColorStop(0, '#3a7'); gr.addColorStop(1, '#fd5'); g.fillStyle = gr; g.fillRect(0, 0, 800, 600);
    g.fillStyle = '#933'; g.beginPath(); g.arc(400, 300, 160, 0, 7); g.fill();
    out.jpg = await enc(c, 'image/jpeg', 0.9);
    c = document.createElement('canvas'); c.width = 6000; c.height = 4000; g = c.getContext('2d');
    const g2 = g.createLinearGradient(0, 0, 6000, 4000); g2.addColorStop(0, '#147'); g2.addColorStop(0.5, '#6cf'); g2.addColorStop(1, '#fe9'); g.fillStyle = g2; g.fillRect(0, 0, 6000, 4000);
    for (let i = 0; i < 400; i++) { g.fillStyle = `hsl(${i * 37 % 360},70%,60%)`; g.beginPath(); g.arc((i * 911) % 6000, (i * 577) % 4000, 40 + i % 90, 0, 7); g.fill(); }
    out.huge = await enc(c, 'image/jpeg', 0.85);
    c = document.createElement('canvas'); c.width = 640; c.height = 480; g = c.getContext('2d');
    g.fillStyle = '#8bd'; g.fillRect(0, 0, 640, 480); g.fillStyle = '#c63'; g.beginPath(); g.arc(320, 240, 150, 0, 7); g.fill();
    out.opaquePng = await enc(c, 'image/png');
    return out;
  });
  const files = {
    png: { name: 'sticker.png', mimeType: 'image/png', buffer: Buffer.from(mk.png, 'base64') },
    jpg: { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(mk.jpg, 'base64') },
    huge: { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(mk.huge, 'base64') },
    txt: { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') },
    badPng: { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.from('truncated garbage, not really a png')]) },
    opaquePng: { name: 'photo.png', mimeType: 'image/png', buffer: Buffer.from(mk.opaquePng, 'base64') }
  };
  const slotIndex = { hero: 0, flake: 1, gummy: 2, bg_cellar: 3, bg_lobby: 4, bg_library: 5, bg_rooftop: 6 };
  await p.click('#btnCustomize'); await waitUi(p, 'scrCustom');
  async function pick(slot, file) {
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click(`#slotGrid .slot:nth-child(${slotIndex[slot] + 1}) [data-act=pick]`)]);
    await fc.setFiles(file);
    await p.waitForFunction(() => { const t = document.getElementById('toast'); return !t.classList.contains('hidden') && !/Saving/.test(t.textContent); }, null, { timeout: 15000 }).catch(() => {});
    return p.evaluate(() => document.getElementById('toast').textContent);
  }
  const stored = slot => p.evaluate(async slot => {
    const d = localStorage.getItem('gas:img_' + slot); if (!d) return null;
    const im = new Image(); im.src = d; await im.decode();
    return { w: im.naturalWidth, h: im.naturalHeight, kb: Math.round(d.length / 1024), type: d.slice(5, d.indexOf(';')), shape: localStorage.getItem('gas:shape_' + slot) };
  }, slot);
  let toast = await pick('hero', files.png); let s = await stored('hero');
  check('pictures: PNG with transparency → Gizmo (hero), kept whole ("fit")', /saved/i.test(toast) && s && s.shape === 'fit' && await p.evaluate(() => PR.Assets.hasCustom('hero')), { toast, s });
  toast = await pick('flake', files.jpg); s = await stored('flake');
  check('pictures: opaque JPEG photo → apple, becomes a round sticker', /saved/i.test(toast) && s && s.shape === 'circle' && await p.evaluate(() => PR.Assets.custom.flake.width === 512), { toast, s });
  const tag = await p.textContent('#slotGrid .slot:nth-child(2) .tag');
  check('pictures: the card shows "Your picture" and the Round shape is selected', /Your picture/.test(tag) && await p.evaluate(() => document.querySelector('#slotGrid .slot:nth-child(2) .shape button.on').dataset.shape === 'circle'));
  toast = await pick('gummy', files.txt); s = await stored('gummy');
  check('pictures: a non-image file → friendly error toast, nothing stored', /picture file/i.test(toast) && s === null, toast);
  toast = await pick('gummy', files.badPng); s = await stored('gummy');
  check('pictures: a broken file named .png (image/png) → friendly "could not be opened" toast, nothing stored', /could not be opened/i.test(toast) && s === null, toast);
  toast = await pick('gummy', files.opaquePng); s = await stored('gummy');
  check('pictures: an opaque PNG photo → crab becomes a round sticker', /saved/i.test(toast) && s && s.shape === 'circle', { toast, s });
  await p.click('#slotGrid .slot:nth-child(3) [data-act=reset]');
  check('pictures: Reset on the crab card clears it again', await p.evaluate(() => !PR.Assets.hasCustom('gummy') && localStorage.getItem('gas:img_gummy') === null));
  toast = await pick('bg_cellar', files.huge); s = await stored('bg_cellar');
  check('pictures: 6000×4000 photo → background downscaled to 1600 px long edge and stored', /saved/i.test(toast) && s && s.w === 1600 && s.h === 1067, { toast, s });
  toast = await pick('gummy', files.huge); s = await stored('gummy');
  check('pictures: 6000×4000 photo → crab downscaled to ≤512 px', /saved/i.test(toast) && s && Math.max(s.w, s.h) <= 512, { toast, s });
  // shape toggle
  await p.click('#slotGrid .slot:nth-child(1) .shape button[data-shape=circle]');
  check('pictures: shape buttons switch Gizmo to Round', await p.evaluate(() => localStorage.getItem('gas:shape_hero') === 'circle' && PR.Assets.custom.hero.width === 512));
  await p.screenshot({ path: OUT + '/func_pictures.png' });
  await p.click('#scrCustom .btn-back'); await waitUi(p, 'scrTitle');
  // play with the custom pictures
  await p.evaluate(() => { PR.Game.startGame(); PR.debug.setBot(true, 0.9); PR.debug.setSpeed(3); });
  await sleep(4000);
  await p.evaluate(() => { const w = PR.debug.world; const pf = w._spawnGummy(); pf.x = w.layout.holeX + 120; });
  await p.evaluate(() => PR.debug.setSpeed(1)); await sleep(600);
  const bg = await p.evaluate(() => { const R = PR.Game.renderer; return { custom: !!R.background(0).custom, zone: R.vis.cur }; });
  await p.screenshot({ path: OUT + '/func_custom_play.png' });
  const pc = await p.evaluate(() => { const c = PR.Game.renderer.canvas, g = c.getContext('2d'); const d = g.getImageData(0, Math.round(c.height * 0.85), c.width, 1).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += d[i] + d[i + 1] + d[i + 2]; return s / (d.length / 4); });
  check('pictures: the game runs with custom Gizmo/apple/crab/background (custom scene in use)', bg.custom && bg.zone === 0 && await p.evaluate(() => PR.debug.stats.errors.length === 0), bg);
  check('pictures: the custom background is actually drawn (canvas not blank)', pc > 30, Math.round(pc));
  await p.evaluate(() => PR.debug.gotoLevel(1)); await sleep(1500);
  check('pictures: floors without a custom picture still use the default scene', await p.evaluate(() => !PR.Game.renderer.background(1).custom));
  // reload keeps them
  await p.reload(); await p.waitForFunction(() => window.PR && PR.Game && PR.Game.mode === 'title');
  check('pictures: custom pictures survive a reload', await p.evaluate(() => ['hero', 'flake', 'gummy', 'bg_cellar'].every(s => PR.Assets.hasCustom(s))));
  // reset one, then reset all
  await p.click('#btnCustomize'); await waitUi(p, 'scrCustom');
  await p.click('#slotGrid .slot:nth-child(1) [data-act=reset]');
  const r1 = await p.evaluate(() => ({ hero: PR.Assets.hasCustom('hero'), k: localStorage.getItem('gas:img_hero'), shape: localStorage.getItem('gas:shape_hero'), apple: PR.Assets.hasCustom('flake') }));
  check('pictures: Reset on one card clears only that picture', !r1.hero && r1.k === null && r1.shape === null && r1.apple, r1);
  await p.click('#btnResetAll');
  const r2 = await p.evaluate(() => ({ any: PR.Assets.SLOTS.some(s => PR.Assets.hasCustom(s.id)), keys: Object.keys(localStorage).filter(k => /^gas:(img|shape)_/.test(k)) }));
  check('pictures: Reset all clears every picture and its stored data', !r2.any && r2.keys.length === 0, r2);
  await p.click('#scrCustom .btn-back'); await waitUi(p, 'scrTitle');
  await p.evaluate(() => PR.Game.startGame()); await sleep(800);
  check('pictures: after Reset all the default scene is drawn again', await p.evaluate(() => !PR.Game.renderer.background(0).custom));
  check('pictures: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// Simulate an iPhone / iPad safe area: Chromium has no notch, so every env(safe-area-inset-*) in the game's CSS is
// rewritten to fixed values (same rules, real numbers), then the game re-reads the insets (PR.Game.relayout()).
async function fakeSafeArea(p, ins) {
  const how = await p.evaluate(ins => {
    const rep = t => t.replace(/env\(\s*safe-area-inset-(top|right|bottom|left)\s*(,[^)]*)?\)/g, (m, k) => ins[k] + 'px');
    let n = 0, blocked = 0;
    for (const sh of [...document.styleSheets]) {
      let rules; try { rules = sh.cssRules; } catch (e) { blocked++; continue; }
      for (let i = rules.length - 1; i >= 0; i--) {
        const t = rules[i].cssText; if (!t.includes('safe-area-inset')) continue;
        try { sh.deleteRule(i); sh.insertRule(rep(t), i); n++; } catch (e) { blocked++; }
      }
    }
    if (blocked || !n) {   // stylesheet not readable (file:// origin): force the two places the game reads insets from
      const st = document.createElement('style');
      const pad = `${ins.top}px ${ins.right}px ${ins.bottom}px ${ins.left}px`;
      st.textContent = `#safeProbe{padding:${pad}!important}.screen{padding:${pad}!important}`;
      document.head.appendChild(st);
    }
    PR.Game.relayout();
    return { rewritten: n, blocked };
  }, ins);
  await sleep(250);
  return how;
}

async function sLayout() {
  // [name, viewport, DPR, safe-area insets (CSS px) like the real device]
  const sizes = [
    ['desktop_960x540', { width: 960, height: 540 }, 1, { top: 0, right: 0, bottom: 0, left: 0 }, false],
    ['desktop_1280x720', { width: 1280, height: 720 }, 1, { top: 0, right: 0, bottom: 0, left: 0 }, false],
    ['iphone_landscape_844x390', { width: 844, height: 390 }, 3, { top: 0, right: 47, bottom: 21, left: 47 }],
    ['iphone_portrait_390x844', { width: 390, height: 844 }, 3, { top: 47, right: 0, bottom: 34, left: 0 }],
    ['ipad_1024x768', { width: 1024, height: 768 }, 2, { top: 24, right: 0, bottom: 20, left: 0 }],
    ['ipad_1366x1024', { width: 1366, height: 1024 }, 2, { top: 24, right: 0, bottom: 20, left: 0 }]
  ];
  const only = process.env.LAYOUT_ONLY;
  for (const [name, vp, dpr, SA, touch] of sizes) {
    if (only && !name.includes(only)) continue;
    const mob = touch !== false;
    const { page: p, errs, ctx } = await open({ viewport: vp, deviceScaleFactor: dpr, hasTouch: mob, isMobile: mob }, '?mute=1&seed=9&autostart=1&bot=1&skill=0.9');
    await waitMode(p, 'playing');
    const how = await fakeSafeArea(p, SA);
    await sleep(2500);
    await p.screenshot({ path: OUT + `/func_${name}_play.png` });
    const geo = await p.evaluate(() => {
      const R = PR.Game.renderer, w = PR.debug.world, c = R.canvas.getBoundingClientRect(), k = c.width / R.VW;
      const css = (x, y, ww, hh) => ({ l: c.left + x * k, t: c.top + y * k, r: c.left + (x + ww) * k, b: c.top + (y + hh) * k });
      const b = R.heroBox(w);
      const taffy = css(b.x + 10 * 0.8, b.y + 10 * 0.8, 120 * 0.8 + 8, 140 * 0.8);
      const basket = css(w.layout.basketX - 22, w.layout.surfaceY - 44, 44, 44);
      const hud = document.getElementById('hud').getBoundingClientRect();
      const I = R.ins, L = w.layout, portrait = R.VW < R.VH, K = portrait ? Math.min(R._hudK || 1, 1.1) : (R._hudK || 1);   // mirrors drawHud()
      const x0 = I.left + 12, y0 = I.top + 10, ic = Math.round(26 * K);
      const plate = css(x0 - 4, y0 - 4, Math.round(Math.max(3 * (ic + 4) + 16, 120 * K)), Math.round(76 * K));
      const P = R.pillRect(w), pill = P ? css(P.x, P.y, P.w, P.h) : null;
      // the gravity gauge widget (mirrors drawGauge: dial 72×48·SC + glow, value label plate under it)
      const SC = R.sockScale(), [cx, cy] = R.comboPos(w), gw = 72 * SC, gh = 48 * SC, gy0 = cy - gh / 2 - 6 * SC, fs = Math.round(12 * SC);
      const cg = R.ctx; cg.save(); cg.font = '900 ' + fs + 'px sans-serif'; const tw = cg.measureText('0.7× gravity').width; cg.restore();
      const half = Math.max(gw / 2, tw / 2 + 7);
      const top = gy0 + gh * 10 / 64;   // gauge.svg: the dial's rim arc starts at svg y 10 (transparent above)
      const combo = css(cx - half, top, 2 * half, gy0 + gh + 1 + fs + 6 - top);
      const hy = w.hook.y, reel = [];
      for (const y of [L.minHookY, L.maxHookY]) { w.hook.y = y; const [rx, ry, RR] = R.reelPos(w); reel.push(css(rx - RR - 16, ry - RR - 20, 2 * RR + 32, RR + 64)); }
      w.hook.y = hy;
      // the claw's real reach: hatch ± (Hard driftMax 34 × rooftop 1.3 × |current| ≤ 0.6) × depth + claw radius + 8
      const band = css(L.holeX - 160, L.waterTop, 320, L.floorY - L.waterTop);
      const reachAt = yCss => { const y = (yCss - c.top) / k, df = Math.max(0, Math.min(1, (y - L.waterTop) / (L.maxHookY - L.waterTop))); return k * (34 * 1.3 * 0.6 * df + (w.hook.r || 11) + 8); };
      const hookReach = r => !!r && r.b > c.top + L.waterTop * k && r.l < c.left + L.holeX * k + reachAt(r.b) && r.r > c.left + L.holeX * k - reachAt(r.b);
      const column = { hud: hookReach({ l: hud.left, r: hud.right, b: hud.bottom }), plate: hookReach(plate), pill: hookReach(pill), combo: hookReach(combo) };
      return { vw: innerWidth, vh: innerHeight, canvas: { l: c.left, t: c.top, r: c.right, b: c.bottom }, VW: R.VW, VH: R.VH, ins: R.ins, taffy,
        hud: { l: hud.left, t: hud.top, r: hud.right, b: hud.bottom, w: hud.width }, plate, pill, combo, basket, reel, band, column, errors: PR.debug.stats.errors.length };
    });
    const inVp = (r, slack = 1) => r && r.l >= -slack && r.t >= -slack && r.r <= geo.vw + slack && r.b <= geo.vh + slack;
    const inSafe = (r, slack = 1) => r && r.l >= SA.left - slack && r.t >= SA.top - slack && r.r <= geo.vw - SA.right + slack && r.b <= geo.vh - SA.bottom + slack;
    const ov = (a, b) => a && b && a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    const R1 = r => r && { l: Math.round(r.l), t: Math.round(r.t), r: Math.round(r.r), b: Math.round(r.b) };
    check(`layout ${name}: canvas inside the viewport (insets ${JSON.stringify(SA)}, css ${how.rewritten} rules)`, inVp(geo.canvas), { canvas: R1(geo.canvas), VW: geo.VW, VH: geo.VH });
    check(`layout ${name}: HUD buttons visible and inside the safe area`, geo.hud.w > 0 && inSafe(geo.hud), R1(geo.hud));
    check(`layout ${name}: score plate inside the safe area`, inSafe(geo.plate), R1(geo.plate));
    check(`layout ${name}: level pill drawn, inside the safe area, clear of Gizmo and the HUD buttons`, geo.pill && inSafe(geo.pill) && !ov(geo.pill, geo.taffy) && !ov(geo.pill, geo.hud), { pill: R1(geo.pill), hud: R1(geo.hud) });
    check(`layout ${name}: HUD buttons and score plate clear of Gizmo`, !ov(geo.hud, geo.taffy) && !ov(geo.plate, geo.taffy), { taffy: R1(geo.taffy) });
    const comboHits = [['level pill', geo.pill], ['HUD buttons', geo.hud], ['score plate', geo.plate], ['Gizmo', geo.taffy], ['basket', geo.basket]].filter(([, r]) => ov(geo.combo, r)).map(([n, r]) => n + ' by ' + Math.round(Math.min(r.r, geo.combo.r) - Math.max(r.l, geo.combo.l)) + '×' + Math.round(Math.min(r.b, geo.combo.b) - Math.max(r.t, geo.combo.t)) + 'px');
    check(`layout ${name}: gravity gauge inside the safe area and not overlapping the level pill, HUD buttons, score plate, Gizmo or the basket`, inSafe(geo.combo) && comboHits.length === 0, { combo: R1(geo.combo), pill: R1(geo.pill), hits: comboHits });
    check(`layout ${name}: reel meter stays on screen (shallow and deep claw)`, geo.reel.every(r => inVp(r)), geo.reel.map(R1));
    check(`layout ${name}: play band (hatch ± 160, water top → floor) inside the canvas`, inVp(geo.band) && geo.band.l >= geo.canvas.l - 1 && geo.band.r <= geo.canvas.r + 1, R1(geo.band));
    const colHits = Object.keys(geo.column).filter(n => geo.column[n]);
    check(`layout ${name}: no HUD / plate / pill / gravity gauge where the claw can reach`, colHits.length === 0, colHits);
    check(`layout ${name}: basket inside the canvas and left of the hatch, clear of the HUD`, inVp(geo.basket) && !ov(geo.basket, geo.hud) && !ov(geo.basket, geo.plate), { basket: R1(geo.basket), plate: R1(geo.plate) });
    // panels: fit, or scroll inside the screen with every button reachable
    for (const scr of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom', 'scrPause', 'scrOver']) {
      await p.evaluate(s => {
        if (s === 'scrPause') { PR.Game.mode = 'playing'; PR.Game.deadT = -1; PR.debug.world.phase = 'roam'; PR.Game.pause(); }
        else if (s === 'scrOver') PR.UI.showGameOver({ score: 1234, best: 5678, newBest: true, cleared: 5, flakes: 43, gold: 3, perfect: 12, escapes: 3, snaps: 3, maxCombo: 14, reached: 'Banana Loft (round 2)' });
        else PR.UI.show(s);
      }, scr);
      await sleep(60); await animsDone(p);
      const pr = await p.evaluate(s => {
        const el = document.querySelector('#' + s + ' .panel') || document.querySelector('#' + s + ' .title-wrap');
        const r = el.getBoundingClientRect();
        const scroller = [el, ...el.querySelectorAll('*')].find(e => e.scrollHeight > e.clientHeight + 2 && /(auto|scroll)/.test(getComputedStyle(e).overflowY));
        const clipped = el.scrollHeight > el.clientHeight + 2 && !scroller;
        const btns = [...document.querySelectorAll('#' + s + ' button')].filter(b => b.offsetParent && b.getBoundingClientRect().width > 0)
          .map(b => { const q = b.getBoundingClientRect(); return { id: b.id || b.className.split(' ').slice(-1)[0] || b.textContent.trim().slice(0, 10), l: q.left, t: q.top, r: q.right, b: q.bottom, h: q.height }; });
        // a button below the fold is fine only if a scroller can bring it in
        let unreachable = [];
        if (scroller) { scroller.scrollTop = scroller.scrollHeight; const vis = btns.map(b => document.getElementById(b.id)).filter(Boolean); unreachable = vis.filter(e => { const q = e.getBoundingClientRect(); return q.bottom > innerHeight + 1 || q.right > innerWidth + 1 || q.left < -1; }).map(e => e.id); scroller.scrollTop = 0; }
        return { l: r.left, t: r.top, r: r.right, b: r.bottom, scroll: !!scroller, clipped, btns, unreachable };
      }, scr);
      await p.screenshot({ path: OUT + `/func_${name}_${scr}.png` });
      const offBtns = pr.scroll ? pr.unreachable : pr.btns.filter(b => !inVp(b, 1)).map(b => b.id);
      check(`layout ${name}: ${scr} panel fits the screen or scrolls (all buttons reachable)`, inVp(pr) && !pr.clipped && offBtns.length === 0, { panel: R1(pr), scroll: pr.scroll, clipped: pr.clipped, offBtns });
      // finger-sized buttons matter on touch screens; a desktop window with a mouse only needs ≥ 18 px
      const minH = mob ? 31.5 : 18, small = pr.btns.filter(b => b.h < minH).map(b => b.id + ':' + Math.round(b.h));
      check(`layout ${name}: ${scr} buttons are ${mob ? 'finger-sized (≥32 px tall)' : 'mouse-sized (≥18 px tall)'}`, small.length === 0, small);
      if (scr === 'scrPause') await p.evaluate(() => PR.Game.resume());
    }
    await p.evaluate(() => { PR.UI.hideAll(); PR.Game.mode = 'playing'; PR.UI.setHud(true); });
    await p.waitForFunction(() => PR.debug.world.phase === 'reel', null, { timeout: 12000 }).catch(() => {});
    await sleep(300);
    await p.screenshot({ path: OUT + `/func_${name}_reel.png` });
    check(`layout ${name}: no console errors`, errs.length === 0 && geo.errors === 0, errs.slice(0, 3));
    await ctx.close();
  }
  // live rotation keeps the claw and the swimmers inside the new pool
  const { page: p, errs, ctx } = await open({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3 }, '?mute=1&seed=9&autostart=1&bot=1&skill=0.9');
  await waitMode(p, 'playing'); await sleep(1500);
  await p.setViewportSize({ width: 390, height: 844 }); await sleep(900);
  const rz = await p.evaluate(() => { const w = PR.debug.world, L = w.layout, R = PR.Game.renderer; return { VW: R.VW, VH: R.VH, lw: L.width, lh: L.height, hookOk: w.hook.lost || w.hook.drop || (w.hook.y >= L.minHookY - 0.5 && w.hook.y <= L.maxHookY + 0.5), items: w.items.filter(i => i.state === 'swim' && (i.y < L.waterTop || i.y > L.floorY + 20)).length, basket: L.basketX > 0 && L.basketX < L.holeX, tosses: w.tosses.length <= 4 }; });
  check('layout: rotating landscape → portrait re-lays out the world (claw, swimmers and basket inside the pool)', rz.VW < rz.VH && rz.lw === rz.VW && rz.lh === rz.VH && rz.hookOk && rz.items === 0 && rz.basket, rz);
  await sleep(1200);
  check('layout: no errors after rotation', errs.length === 0 && await p.evaluate(() => PR.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

async function sLongRun() {
  const { page: p, errs, ctx } = await open({ viewport: { width: 1280, height: 720 } }, '?mute=1&seed=21&autostart=1&bot=1&skill=0.9&speed=16&autorestart=1');
  await waitMode(p, 'playing');
  let maxP = 0, maxFx = 0, maxLevel = 0, maxItems = 0, simT = 0, last = null, maxCombo = 0, maxTosses = 0, gBad = 0;
  const gSeen = new Set();
  const t0 = Date.now();
  while (Date.now() - t0 < LONG_RUN_S * 1000) {
    await sleep(500);
    const s = await p.evaluate(() => { const st = PR.debug.getState(), w = PR.debug.world; return { p: st.particles, fx: st.fx, level: st.level, items: st.items, time: st.time, games: PR.debug.stats.games, maxCombo: st.maxCombo, g: st.gravity, gt: st.gravityTarget, tosses: w.tosses.length, zone: w.zone }; });
    maxCombo = Math.max(maxCombo, s.maxCombo); maxTosses = Math.max(maxTosses, s.tosses);
    gSeen.add(s.gt); if (!(s.g >= 0.5 - 1e-9 && s.g <= 1.3 + 1e-9) || s.gt !== [1, 0.7, 1.3, 0.5][s.zone]) gBad++;
    maxP = Math.max(maxP, s.p); maxFx = Math.max(maxFx, s.fx); maxLevel = Math.max(maxLevel, s.level); maxItems = Math.max(maxItems, s.items);
    if (last && s.time < last.time) simT += last.time;   // a new game started
    last = s;
  }
  simT += last ? last.time : 0;
  const stats = await p.evaluate(() => ({ games: PR.debug.stats.games, levels: PR.debug.stats.levels, scores: PR.debug.stats.scores, flakes: PR.debug.stats.flakes, gold: PR.debug.stats.gold, snaps: PR.debug.stats.snaps, errors: PR.debug.stats.errors, px: PR.Game.renderer.px }));
  await p.screenshot({ path: OUT + '/func_longrun.png' });
  console.log('      long run:', JSON.stringify({ realS: LONG_RUN_S, simMin: +(simT / 60).toFixed(1), maxParticles: maxP, maxFx, maxItems, maxLevel, stats }));
  check('long run: several simulated minutes', simT > 180, { simMin: +(simT / 60).toFixed(1) });
  check('long run: floors advance (bot reaches floor 3+)', Math.max(maxLevel, ...(stats.levels.length ? stats.levels : [0])) >= 2, { maxLevel, levels: stats.levels });
  check('long run: particles bounded (< 160)', maxP < 160, maxP);
  check('long run: gravity always in 0.5..1.3 and matching the floor; at least 3 floor gravities seen', gBad === 0 && gSeen.size >= 3, { gBad, seen: [...gSeen] });
  check('long run: tosses bounded (≤ 4 in the air) and the streak stat works (combo ≥ 5)', maxTosses <= 4 && maxCombo >= 5, { maxTosses, maxCombo });
  check('long run: fx / items bounded', maxFx < 60 && maxItems < 40, { maxFx, maxItems });
  check('long run: PR.debug.stats.errors empty', stats.errors.length === 0, stats.errors.slice(0, 2));
  check('long run: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

// ---------------------------------------------------------------- every level and the loop, by real catches
async function sLevels() {
  const { page: p, errs, ctx } = await open();
  await p.evaluate(() => PR.Game.setSetting('difficulty', 'easy'));
  await startPlaying(p);
  const names = ['Lagoon Dock', 'Banana Loft', 'Hot-Spring Terrace', 'Starry Lookout'];
  const seen = []; let base0 = 0;
  for (let lv = 0; lv < 5; lv++) {
    const need = await p.evaluate(() => PR.debug.world.flakesNeeded);
    const before = await p.evaluate(() => { const w = PR.debug.world; w.lines = 2; return { level: w.level, zone: w.zone, width: w.reel.width || w._reelWidth, needle: w._needle }; });
    for (let i = 0; i < need; i++) {
      await setupReel(p, ['berry', 'lime', 'grape', 'gold'][i % 4]);
      let n = 0; while (n++ < 40) { const x = await reelTap(p, 'good'); if (x.after.catching || x.after.phase !== 'reel') break; }
      await p.evaluate(() => PR.debug.world.update(0.4));
    }
    await sleep(200);   // the frame loop drains levelUp → visuals, weather, music, banner
    const st = await p.evaluate(() => {
      const w = PR.debug.world, R = PR.Game.renderer;
      return { level: w.level, zone: w.zone, loop: w.loop, lines: w.lines, gz: w.flakesInZone, vis: R.vis.cur, wx: PR.Game.weather.zone, au: PR.Audio.zone, auLoop: PR.Audio.loop,
        banner: R.banner && R.banner.s, bannerLoop: R.banner && R.banner.loop, shift: !!(R.banner && R.banner.shift), gTarget: w.gravity.target, width: w._reelWidth, needle: w._needle, strength: w.current.mul, dir: w.current.dir, fish: PR.CONFIG.fishSchool ? PR.CONFIG.fishSchool[w.zone] : null };
    });
    seen.push(st);
    const z = (lv + 1) % 4;
    check(`levels: catching ${need} apples on floor ${lv + 1} (${names[lv % 4]}) → ${names[z]}${lv + 1 >= 4 ? ' (round 2)' : ''}`,
      st.level === lv + 1 && st.zone === z && st.vis === z && st.wx === z && st.au === z && st.banner === z && st.shift && st.lines === 3 && st.gz === 0 && st.loop === (lv + 1 >= 4 ? 1 : 0) && st.gTarget === [1, 0.7, 1.3, 0.5][z],
      st);
    if (lv === 0) base0 = before.needle;
    if (lv + 1 === 4) check('levels: round 2 is faster (needle ≥ ×1.07 of round 1 Lagoon Dock) and the banner / music know it is round 2', st.needle >= base0 * 1.07 && st.bannerLoop === 1 && st.auLoop === 1, { needle: st.needle, base0, bannerLoop: st.bannerLoop, auLoop: st.auLoop });
  }
  // difficulty grows within a loop: the green zone never widens, the needle never slows
  const widths = seen.map(s => +s.width.toFixed(3)), needles = seen.map(s => +s.needle.toFixed(3));
  check('levels: the green zone shrinks (or holds) and the needle speeds up (or holds) level by level', widths.slice(1, 3).every((v, i) => v <= widths[i] + 1e-9) && needles.slice(1, 3).every((v, i) => v >= needles[i] - 1e-9), { widths, needles });
  check('levels: each floor has its own current (rooftop strongest, directions alternate)', seen[2].strength === Math.max(...seen.slice(0, 4).map(s => s.strength)) && seen.slice(0, 4).map(s => s.dir).join() === '-1,1,-1,1', seen.map(s => [s.zone, s.strength, s.dir]));
  await p.evaluate(() => PR.debug.setSpeed(1));
  await sleep(1500);
  await p.screenshot({ path: OUT + '/func_level_round2.png' });
  check('levels: no console errors', errs.length === 0 && await p.evaluate(() => PR.debug.stats.errors.length === 0), errs.slice(0, 3));
  await ctx.close();
}

// ---------------------------------------------------------------- settings: volume, sound, music, full screen, storage keys
async function sSettingsMore() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let o = await open(null, '?mute=1', ctx), p = o.page;
  const errs = o.errs;
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  const vol = () => p.evaluate(() => ({ ui: document.getElementById('setVolumeVal').textContent, range: +document.getElementById('setVolume').value, stored: localStorage.getItem('gas:volume'), audio: PR.Audio.volume }));
  let v = await vol();
  check('settings/volume: Volume row present, starts at 100%', v.ui === '100%' && v.range === 100, v);
  await p.click('.vol-step[data-d="-1"]'); v = await vol();
  check('settings/volume: "−" lowers by 10%, saves gas:volume and sets PR.Audio.volume', v.ui === '90%' && v.stored === '0.90' && Math.abs(v.audio - 0.9) < 1e-9, v);
  await p.click('.vol-step[data-d="1"]'); await p.click('.vol-step[data-d="1"]'); v = await vol();
  check('settings/volume: "+" is capped at 100%', v.ui === '100%' && v.stored === '1.00', v);
  await p.fill('#setVolume', '35').catch(async () => { await p.evaluate(() => { const r = document.getElementById('setVolume'); r.value = 35; r.dispatchEvent(new Event('input')); }); });
  v = await vol();
  check('settings/volume: dragging the slider to 35 saves 0.35', v.ui === '35%' && v.stored === '0.35' && Math.abs(v.audio - 0.35) < 1e-9, v);
  for (let i = 0; i < 5; i++) await p.click('.vol-step[data-d="-1"]');
  v = await vol();
  check('settings/volume: "−" stops at 0%', v.ui === '0%' && v.stored === '0.00' && v.audio === 0, v);
  await p.click('.vol-step[data-d="1"]'); await p.click('.vol-step[data-d="1"]'); await p.click('.vol-step[data-d="1"]');   // 30 %
  check('settings/volume: volume clicks never start a game or leave Settings', await mode(p) === 'title' && await ui(p) === 'scrSettings');
  // sound / music toggles reach the audio engine
  await p.click('label.set:has(#setSfx) .tog'); await p.click('label.set:has(#setMusic) .tog');
  const a1 = await p.evaluate(() => ({ sfx: PR.Audio.sfxOn, music: PR.Audio.musicOn, s: JSON.parse(localStorage.getItem('gas:settings')) }));
  check('settings: Sound effects / Music toggles switch the audio engine and are saved', a1.sfx === false && a1.music === false && a1.s.sfx === false && a1.s.music === false, a1);
  await p.click('label.set:has(#setSfx) .tog'); await p.click('label.set:has(#setMusic) .tog');
  // difficulty segment
  for (const d of ['hard', 'normal', 'easy']) {
    await p.click(`#setDifficulty button[data-v=${d}]`);
    const s = await p.evaluate(() => ({ on: [...document.querySelectorAll('#setDifficulty button.on')].map(b => b.dataset.v), saved: JSON.parse(localStorage.getItem('gas:settings')).difficulty }));
    check(`settings: difficulty ${d} is highlighted alone and saved`, s.on.length === 1 && s.on[0] === d && s.saved === d, s);
  }
  // full screen (Chromium headless supports the Fullscreen API)
  const rowShown = await visible(p, '#rowFull');
  check('settings/full screen: the Full screen row is shown where the browser supports it', rowShown === await p.evaluate(() => document.fullscreenEnabled));
  await p.click('#rowFull .tog'); await sleep(400);
  let f = await p.evaluate(() => ({ el: !!document.fullscreenElement, g: PR.Game.fullscreen, box: document.getElementById('setFull').checked }));
  check('settings/full screen: the toggle enters full screen', f.el && f.g && f.box, f);
  await p.evaluate(() => document.exitFullscreen()); await sleep(400);   // as when the player presses Esc in the browser
  f = await p.evaluate(() => ({ el: !!document.fullscreenElement, g: PR.Game.fullscreen, box: document.getElementById('setFull').checked }));
  check('settings/full screen: leaving full screen from the browser unticks the toggle (fullscreenchange)', !f.el && !f.g && !f.box, f);
  await p.keyboard.press('Escape'); await waitUi(p, 'scrTitle');
  await p.keyboard.press('F11'); await sleep(400);
  const f1 = await p.evaluate(() => !!document.fullscreenElement);
  await p.keyboard.press('F11'); await sleep(400);
  const f2 = await p.evaluate(() => !!document.fullscreenElement);
  check('settings/full screen: F11 toggles full screen on and off', f1 && !f2, { f1, f2 });
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing');
  await p.keyboard.press('F11'); await sleep(400);
  const f3 = await p.evaluate(() => ({ el: !!document.fullscreenElement, mode: PR.Game.mode, w: PR.Game.renderer.canvas.getBoundingClientRect().width }));
  await p.keyboard.press('F11'); await sleep(400);
  check('settings/full screen: F11 during play keeps playing (no pause, canvas re-laid out)', f3.el && f3.mode === 'playing' && f3.w > 0, f3);
  const sj = await p.evaluate(() => JSON.parse(localStorage.getItem('gas:settings')));
  check('settings: full screen and the ?mute test flag are not saved in settings', !('fullscreen' in sj) && sj.muted === false, sj);
  await p.evaluate(() => PR.Game.toTitle());
  // reload without ?mute: not muted, volume 30 %, sound on
  await p.close();
  o = await open(null, '?seed=3', ctx); p = o.page;
  await p.click('#btnSettings'); await waitUi(p, 'scrSettings');
  const r = await p.evaluate(() => ({ urlMute: PR.Game.urlMute, muted: PR.Game.settings.muted, audioMuted: PR.Audio.muted, vol: document.getElementById('setVolumeVal').textContent, audioVol: PR.Audio.volume }));
  check('settings: after a ?mute=1 session a normal reload is not muted and keeps volume 30%', !r.urlMute && !r.muted && !r.audioMuted && r.vol === '30%' && Math.abs(r.audioVol - 0.3) < 1e-9, r);
  // a game, a best score, a picture: every key this game writes uses the gas: prefix
  await p.keyboard.press('Escape'); await waitUi(p, 'scrTitle');
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing');
  await p.evaluate(() => { PR.debug.world.score = 70; }); await killNow(p); await waitMode(p, 'over', 6000);
  const keys = await p.evaluate(() => Object.keys(localStorage));
  check('storage: every localStorage key uses the gas: prefix (shared GitHub Pages origin)', keys.length >= 3 && keys.every(k => k.startsWith('gas:')), keys);
  check('settings more: no console errors', errs.length === 0 && o.errs.length === 0, errs.concat(o.errs).slice(0, 3));
  await ctx.close();
}

// ---------------------------------------------------------------- focus and double-trigger bugs
async function sFocus() {
  const { page: p, errs, ctx } = await open();
  const starts = () => p.evaluate(() => PR.Game._starts);
  // Space with How/Settings focused on the title opens that screen and does not start a game
  await p.focus('#btnSettings'); await p.keyboard.press('Space'); await sleep(150);
  check('focus: Space on a focused Settings button opens Settings, starts no game', await ui(p) === 'scrSettings' && await starts() === 0 && await mode(p) === 'title');
  await p.keyboard.press('Escape'); await waitUi(p, 'scrTitle'); await sleep(80);
  // double-click Play = one game
  await p.dblclick('#btnPlay'); await waitMode(p, 'playing'); await sleep(300);
  check('focus: double-clicking Play starts exactly one game', await starts() === 1, await starts());
  await calm(p); await sleep(1300); await calm(p);
  // Enter after clicking the HUD Mute button: a sink, not a second Mute
  const m0 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  await p.click('#btnMuteHud'); await sleep(100);
  const m1 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  await p.keyboard.down('Enter'); await sleep(250); const h = await hook(p); await p.keyboard.up('Enter'); await sleep(100);
  const m2 = await p.evaluate(() => PR.Game.settings.muted || PR.Game.urlMute);
  check('focus: Enter after clicking HUD Mute sinks the hook and does not click Mute again', m0 !== m1 && m1 === m2 && h.holding, { m0, m1, m2, holding: h.holding });
  await p.click('#btnMuteHud'); await sleep(100);
  // P while holding: the hold is released, Esc resumes, the old key-up does nothing, a new hold works
  await p.keyboard.down('Space'); await sleep(200);
  await p.keyboard.press('p'); await waitMode(p, 'paused');
  const hp = await hook(p);
  await p.keyboard.up('Space');
  await p.keyboard.press('Escape'); await waitMode(p, 'playing'); await sleep(100);
  const hr = await hook(p);
  await p.keyboard.down('Space'); await sleep(200); const hn = await hook(p); await p.keyboard.up('Space');
  check('focus: pausing while holding releases the hold; after resume a new hold works', !hp.holding && !hr.holding && hn.holding, { paused: hp.holding, resumed: hr.holding, newHold: hn.holding });
  // game over: buttons other than Play Again must do what they say on Enter
  await killNow(p); await waitMode(p, 'over', 6000); await sleep(800);
  await p.focus('#btnOverMenu'); const s0 = await starts();
  await p.keyboard.press('Enter'); await sleep(300);
  const om = { mode: await mode(p), starts: (await starts()) - s0 };
  check('focus: Enter on a focused game-over Menu button goes to the Menu (not a new game)', om.mode === 'title' && om.starts === 0, om);
  if (om.mode !== 'over' && om.mode !== 'title') await p.evaluate(() => PR.Game.toTitle());
  // Score Card modal: Enter / Space on its buttons must not restart the game behind it
  await p.evaluate(() => PR.Game.startGame()); await waitMode(p, 'playing'); await killNow(p); await waitMode(p, 'over', 6000); await sleep(800);
  await p.click('#btnScoreCard');
  await p.waitForFunction(() => { const m = document.getElementById('scScreen'); return m && !m.classList.contains('hidden'); }, null, { timeout: 8000 });
  await sleep(150);
  const s1 = await starts(), foc = await p.evaluate(() => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Enter'); await sleep(250);
  const sc1 = await p.evaluate(() => ({ mode: PR.Game.mode, card: !document.getElementById('scScreen').classList.contains('hidden') }));
  check('focus: Enter on the focused Score Card button does not start a game behind the card', sc1.mode === 'over' && (await starts()) === s1, { focused: foc, ...sc1, starts: (await starts()) - s1 });
  if (sc1.mode !== 'over') { await p.evaluate(() => { document.getElementById('scScreen').classList.add('hidden'); PR.Game.mode = 'playing'; }); await killNow(p); await waitMode(p, 'over', 6000); await sleep(800); await p.click('#btnScoreCard'); await sleep(600); }
  await p.focus('#scCopy'); const s2 = await starts();
  await p.keyboard.press('Space'); await sleep(250);
  const sc2 = await p.evaluate(() => ({ mode: PR.Game.mode, card: !document.getElementById('scScreen').classList.contains('hidden') }));
  check('focus: Space on the Score Card "Copy text" button does not start a game behind the card', sc2.mode === 'over' && (await starts()) === s2, { ...sc2, starts: (await starts()) - s2 });
  await p.evaluate(() => { const m = document.getElementById('scScreen'); if (m) m.classList.add('hidden'); });
  // touch: Play Again inside the 0.7 s lock is ignored, after it one tap = one game
  check('focus: no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
  const t = await open({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await t.page.evaluate(() => PR.Game.startGame()); await waitMode(t.page, 'playing'); await killNow(t.page); await waitMode(t.page, 'over', 6000);
  const ts0 = await t.page.evaluate(() => PR.Game._starts);
  await sleep(100); await t.page.tap('#btnAgain'); await sleep(200);
  const locked = await mode(t.page) === 'over';
  await sleep(700); await t.page.tap('#btnAgain'); await waitMode(t.page, 'playing'); await sleep(700);
  const ts1 = await t.page.evaluate(() => PR.Game._starts);
  check('focus/touch: Play Again tapped inside the 0.7 s lock is ignored, the next tap starts exactly one game', locked && ts1 === ts0 + 1, { locked, starts: ts1 - ts0 });
  // touch during the reel on the HUD Mute button = no reel tap
  await setupReel(t.page, 'grape');
  const rt0 = await t.page.evaluate(() => PR.debug.world.reel.taps);
  await t.page.tap('#btnMuteHud'); await sleep(700); await t.page.tap('#btnMuteHud'); await sleep(200);
  check('focus/touch: tapping HUD Mute during the reel is no reel tap', await t.page.evaluate(() => PR.debug.world.reel.taps) === rt0);
  check('focus/touch: no console errors', t.errs.length === 0, t.errs.slice(0, 3));
  await t.ctx.close();
}

// a phone that renders at a steady 30 fps (iOS Low Power Mode caps requestAnimationFrame at 30 Hz):
// the adaptive-resolution guard must not mistake the 33 ms vsync for an overloaded GPU and blur the game
async function sLowPower30fps() {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await ctx.addInitScript(() => { window.requestAnimationFrame = f => setTimeout(() => f(performance.now()), 33.4); });
  const { page: p, errs } = await open(null, '?mute=1&seed=9&autostart=1&bot=1&skill=0.9', ctx);
  await waitMode(p, 'playing'); await sleep(1000);
  const a = await p.evaluate(() => PR.Game.renderer.px);
  await sleep(9000);
  const b = await p.evaluate(() => ({ px: PR.Game.renderer.px, cw: PR.Game.renderer.canvas.width }));
  check('low power (30 fps): render resolution is not cut at a steady 30 fps', b.px >= a * 0.99, { pxStart: +a.toFixed(2), pxAfter10s: +b.px.toFixed(2), canvasPx: b.cw, screenPx: 390 * 3 });
  check('low power (30 fps): no console errors', errs.length === 0, errs.slice(0, 3));
  await ctx.close();
}

(async () => {
  const T0 = Date.now();
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const only = process.argv[2];
  const sections = { sBoot, sMenusMouseKeyboard, sMenusTouch, sInput, sTouchInput, sRules, sCombo, sGravity, sCurrent, sLevels, sMuteSettings, sSettingsMore, sFocus, sPictures, sLayout, sLowPower30fps, sLongRun };
  for (const [name, fn] of Object.entries(sections)) {
    if (only && !name.toLowerCase().includes(only.toLowerCase())) continue;
    console.log('\n== ' + name);
    const t1 = Date.now();
    try { await fn(); } catch (e) { check(name + ': section ran to the end', false, String(e && e.message || e).split('\n').slice(0, process.env.FULLERR ? 14 : 1).join(' | ')); }
    console.log(`   (${name}: ${((Date.now() - t1) / 1000).toFixed(1)} s)`);
  }
  await browser.close();
  check('files: every file the game asked for exists (no failed file:// request)', notFound.length === 0, [...new Set(notFound)].slice(0, 5));
  console.log(`\nTotal time ${((Date.now() - T0) / 1000).toFixed(0)} s`);
  console.log(`\nRESULT: ${nPass} passed, ${nFail} failed`);
  if (nFail) console.log('FAILED:\n  ' + fails.join('\n  '));
  process.exit(nFail ? 1 : 0);
})();
