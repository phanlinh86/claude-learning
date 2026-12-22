// Functional QA suite for Suki's Dino Cake Dash (lane runner, twist = day → night visibility: world.light / vis / lantern).
// Run:  node tests/e2e/functional.js [--quick] [--only=boot,menus,input,scoring,light,best,lifecycle,focus,settings,storage,pictures,layout,soak]
//   --quick: shorter soak runs (≈ 35 s instead of 75 s, still one full day) and fewer layout sizes.
// Prints PASS / FAIL / WARN per check and exits non-zero when any check FAILs.
// Screenshots + results.json go to tests/out/functional/ (gitignored).
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/functional'); fs.mkdirSync(OUT, { recursive: true });
const ONLY = (process.argv.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const QUICK = process.argv.includes('--quick');

const results = [];
function check(group, name, ok, detail) {
  const st = ok === 'warn' ? 'WARN' : ok ? 'PASS' : 'FAIL';
  results.push({ group, name, st, detail });
  console.log(`${st}  [${group}] ${name}${detail !== undefined && st !== 'PASS' ? '  -- ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)).slice(0, 500) : ''}`);
}
const sleep = ms => new Promise(r => setTimeout(r, ms));

let browser;
async function open(query, ctxOpts = {}, ctx) {
  const context = ctx || await browser.newContext({ viewport: { width: 1280, height: 720 }, ...ctxOpts });
  const page = await context.newPage();
  page.errs = [];
  page.on('console', m => { if (m.type() === 'error') page.errs.push(m.text()); });
  page.on('pageerror', e => page.errs.push(String(e)));
  await page.goto(GAME + (query || ''));
  await page.waitForFunction(() => window.SR && SR.debug && SR.debug.mode && SR.debug.mode !== 'boot', null, { timeout: 20000 });
  return { page, context };
}
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const st = p => p.evaluate(() => SR.debug.getState());
const mode = p => p.evaluate(() => SR.debug.mode);
const ui = p => p.evaluate(() => SR.UI.current);
async function allErrors(p) { const e = await p.evaluate(() => SR.debug.stats.errors.slice()).catch(() => []); return p.errs.concat(e); }
const waitMode = (p, m, ms = 5000) => p.waitForFunction(m => SR.debug.mode === m, m, { timeout: ms }).catch(() => {});

// Record every world event that reaches the game controller (the controller drains the world each step).
async function spyEvents(p) {
  await p.evaluate(() => {
    if (window._spy) return; window._spy = true; window._ev = [];
    const G = SR.Game, orig = G.handleEvents.bind(G);
    G.handleEvents = function (evts) {
      for (const e of evts) {
        const c = { t: SR.debug.world ? SR.debug.world.time : 0 }; for (const k in e) if (k !== 'o') c[k] = e[k];
        if (e.o) c.kind = c.kind || e.o.kind;
        if (e.type === 'land') { const h = SR.debug.world.hero; c.airT = h.airT; c.apexY = h.apexY; }
        window._ev.push(c);
      }
      if (window._ev.length > 6000) window._ev = window._ev.filter(x => !['cake', 'lane', 'jump', 'land', 'ballBounce'].includes(x.type));
      return orig(evts);
    };
  });
}
const events = (p, type) => p.evaluate(t => window._ev.filter(e => !t || e.type === t), type);
const clearEvents = p => p.evaluate(() => { window._ev = []; });

// Keep the track empty except objects tagged {test:true}, so input tests are not disturbed.
async function sandbox(p) {
  await p.evaluate(() => {
    clearInterval(window._sbx);
    const f = () => { const w = SR.debug.world; if (!w || SR.debug.mode === 'title') return; w.objects = w.objects.filter(o => o.test); };
    f(); window._sbx = setInterval(f, 30);
  });
}
const unsandbox = p => p.evaluate(() => clearInterval(window._sbx));
const setLane = (p, l) => p.evaluate(l => SR.debug.world.setLane(l), l);
const ground = p => p.waitForFunction(() => SR.debug.world.hero.onGround, null, { timeout: 4000 }).catch(() => {});

async function forceGameOver(p) {
  await p.evaluate(() => {
    const w = SR.debug.world; w.hearts = 1; w.hero.invuln = 0;
    w.spawn('tower', w.hero.lane, 0.6, { test: true });
  });
  await p.waitForFunction(() => SR.debug.mode === 'over', null, { timeout: 8000 });
}
async function canvasBox(p) { return p.evaluate(() => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; }); }
async function btnCenter(p, sel) { return p.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, sel); }

async function cdpSwipe(cdp, x0, y0, x1, y1, steps = 5, stepMs = 16) {
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: x0, y: y0, id: 1 }] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: x0 + (x1 - x0) * i / steps, y: y0 + (y1 - y0) * i / steps, id: 1 }] });
    await sleep(stepMs);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
async function mouseSwipe(p, x0, y0, x1, y1, steps = 5) { await p.mouse.move(x0, y0); await p.mouse.down(); await p.mouse.move(x1, y1, { steps }); await p.mouse.up(); }

// images generated in the page (so no image library is needed in Node)
async function makeImages(p) {
  return p.evaluate(async () => {
    const mk = (w, h, draw, type, q) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c.toDataURL(type, q).split(',')[1]; };
    return {
      photoRed: mk(640, 480, (g, w, h) => { g.fillStyle = '#e02020'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd400'; g.beginPath(); g.arc(w / 2, h / 2, 120, 0, 7); g.fill(); }, 'image/png'),
      photoBlue: mk(400, 400, (g, w, h) => { g.fillStyle = '#1040e0'; g.fillRect(0, 0, w, h); }, 'image/png'),
      transparent: mk(300, 300, (g) => { g.fillStyle = '#20c020'; g.beginPath(); g.arc(150, 150, 120, 0, 7); g.fill(); }, 'image/png'),
      portrait: mk(900, 1600, (g, w, h) => { g.fillStyle = '#8040c0'; g.fillRect(0, 0, w, h); g.fillStyle = '#fff'; g.fillRect(w / 3, h / 3, w / 3, h / 3); }, 'image/jpeg', 0.85),
      huge: mk(6000, 4000, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ff7f50'); gr.addColorStop(1, '#4060ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); for (let i = 0; i < 80; i++) { g.fillStyle = `hsl(${i * 6},70%,60%)`; g.fillRect((i * 263) % w, (i * 151) % h, 300, 300); } }, 'image/jpeg', 0.92)
    };
  });
}
async function pickFile(p, slot, file) {
  const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click(`#slotGrid .slot:nth-child(${slot}) [data-act=pick]`)]);
  await fc.setFiles(file);
}
// the same, but straight into the hidden input with setInputFiles (what the task asks for, no chooser dialog)
async function setInput(p, slotId, file) {
  await p.evaluate(s => { SR.UI._pickSlot = s; }, slotId);
  await p.setInputFiles('#filePick', file);
}
const toastText = p => p.evaluate(() => { const t = document.getElementById('toast'); return t.classList.contains('hidden') ? '' : t.textContent; });
async function waitToast(p, re, ms = 6000) {
  const t0 = Date.now(); let last = '';
  while (Date.now() - t0 < ms) { last = await toastText(p); if (re.test(last)) return last; await sleep(60); }
  return 'NO MATCH, last toast: ' + last;
}

// DESIGN §4.4 / §5.1: times of day — light [start,end], vis [start,end] (u), lantern [start,end]; gk = 1 everywhere
const TOD = [
  { name: 'Misty Dawn', label: 'Misty', light: [0.78, 1.0], vis: [20, 34], lantern: [0, 0] },
  { name: 'Sunny Noon', label: 'Clear', light: [1.0, 1.0], vis: [36, 36], lantern: [0, 0] },
  { name: 'Golden Sunset', label: 'Dimming', light: [0.95, 0.55], vis: [34, 24], lantern: [0, 1] },
  { name: 'Starry Night', label: 'Lantern', light: [0.32, 0.32], vis: [18, 18], lantern: [1, 1] }
];
const JUMP = { apex: 1.01, air: 0.66 };   // gk 1 (MECHANICS §1)

// ============================================================================================ groups
const groups = {};

groups.boot = async () => {
  const G = 'boot';
  const { page: p, context } = await open('?seed=7');
  check(G, 'boots into the title screen', (await mode(p)) === 'title' && (await ui(p)) === 'scrTitle');
  check(G, 'namespace window.SR with debug hooks', await ev(p, () => ['world', 'weather', 'mode', 'stats', 'getState', 'setSpeed', 'startGame', 'setBot', 'setAutoRestart', 'gotoLevel', 'move', 'jump'].every(k => k in SR.debug)));
  const d0 = (await st(p)).dist; await sleep(2500);
  const s1 = await st(p);
  const bot = await ev(p, () => !!SR.Game.bot);
  check(G, 'title demo is running with the bot', bot && s1.dist > d0 + 5, { d0, d1: s1.dist, bot });
  check(G, 'title demo: Suki changes lanes / jumps by herself', s1.stats.lanes > 0 || s1.stats.jumps > 0, s1.stats);
  check(G, 'HUD hidden on title', await ev(p, () => document.getElementById('hud').classList.contains('hidden')));
  check(G, 'Play button focused (Enter/Space ready)', await ev(p, () => document.activeElement && document.activeElement.id === 'btnPlay'));
  check(G, 'title starts at Misty Dawn, gk 1, lantern off, mist (vis < 36)', s1.zone === 0 && Math.abs(s1.gk - 1) < 1e-9 && s1.lantern === 0 && s1.vis >= 20 && s1.vis < 36 && s1.light >= 0.78 && s1.light <= 1, { zone: s1.zone, gk: s1.gk, light: s1.light, vis: s1.vis, lantern: s1.lantern });
  check(G, 'title demo is silent (no sfx in title mode)', await ev(p, () => SR.Game.mode === 'title' && !SR.Audio._musicPlaying));
  check(G, 'page title / no fork names in the DOM', await ev(p, () => /Suki/.test(document.title) && !/Otto|otter|acorn|gravity|biome/i.test(document.body.innerText)), await ev(p, () => document.title));
  const imgs = await ev(p, () => Object.keys(SR.Assets.files).filter(k => !/^(noon|sunset|night)_/.test(k) && !SR.Assets.img[k]));
  check(G, 'all first-screen art loaded (suki_*, cake_*, tod_*, log, puffball, dawn)', imgs.length === 0, imgs);
  check(G, 'asset table uses this game\'s names (tod_0..3, log, puffball; no grav_/blocks/ball)', await ev(p, () => { const k = Object.keys(SR.Assets.files), f = Object.values(SR.Assets.files).join(' '); return [0, 1, 2, 3].every(i => k.includes('tod_' + i)) && /log\.svg/.test(f) && /puffball\.svg/.test(f) && !/grav_|blocks\.svg|\/ball\.svg/.test(f); }));
  await p.waitForFunction(() => SR.Assets.restDone, null, { timeout: 10000 }).catch(() => {});
  const later = await ev(p, () => Object.keys(SR.Assets.files).filter(k => !SR.Assets.img[k]));
  check(G, 'noon / sunset / night art streams in after the title', later.length === 0, later);
  await p.screenshot({ path: OUT + '/boot_title.png' });
  const e = await allErrors(p);
  check(G, 'zero console errors on boot', e.length === 0, e);
  await context.close();
};

groups.menus = async () => {
  const G = 'menus';
  const { page: p, context } = await open('?mute=1&seed=7');
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await p.click(btn); await sleep(150);
    check(G, `${btn} opens ${scr}`, (await ui(p)) === scr && await ev(p, s => !document.getElementById(s).classList.contains('hidden'), scr));
    await p.screenshot({ path: OUT + `/menu_${scr}.png` });
    await p.keyboard.press('Escape'); await sleep(150);
    check(G, `Esc on ${scr} returns to title`, (await ui(p)) === 'scrTitle' && (await mode(p)) === 'title');
    await p.click(btn); await sleep(150);
    await p.click(`#${scr} .btn-back`); await sleep(150);
    check(G, `back button on ${scr} returns to title`, (await ui(p)) === 'scrTitle');
  }
  const how = await ev(p, () => document.getElementById('scrHow').textContent);
  check(G, 'How to Play explains lanes, cakes, jump, mist / night / lantern (no fork leftovers)', /lane/i.test(how) && /cake/i.test(how) && /jump/i.test(how) && /mist/i.test(how) && /lantern/i.test(how) && /night/i.test(how) && !/Otto|acorn|gravity|biome|pillow|foam|block/i.test(how), how.slice(0, 120));
  check(G, 'Quit button hidden in the browser', await ev(p, () => document.getElementById('btnQuit').classList.contains('hidden')));
  await p.keyboard.press('Escape'); await sleep(100);
  check(G, 'Esc on title does nothing', (await ui(p)) === 'scrTitle' && (await mode(p)) === 'title');

  await p.click('#btnPlay'); await sleep(300);
  check(G, 'Play starts a game, HUD shown', (await mode(p)) === 'playing' && await ev(p, () => !document.getElementById('hud').classList.contains('hidden')) && (await ui(p)) === null);
  check(G, 'a played run has no bot', await ev(p, () => !SR.Game.bot));
  await sandbox(p);
  await p.keyboard.press('Escape'); await sleep(120);
  check(G, 'Esc pauses', (await mode(p)) === 'paused' && (await ui(p)) === 'scrPause');
  const dP = (await st(p)).dist; await sleep(400);
  check(G, 'world frozen while paused', Math.abs((await st(p)).dist - dP) < 1e-6);
  await p.screenshot({ path: OUT + '/menu_pause.png' });
  await p.keyboard.press('Escape'); await sleep(120);
  check(G, 'Esc resumes', (await mode(p)) === 'playing');
  await p.keyboard.press('KeyP'); await sleep(120);
  check(G, 'P pauses', (await mode(p)) === 'paused');
  await p.click('#btnResume'); await sleep(150);
  check(G, 'Resume button resumes', (await mode(p)) === 'playing');
  await p.click('#btnPause'); await sleep(150);
  check(G, 'HUD pause button pauses', (await mode(p)) === 'paused');
  await p.click('#btnPauseSettings'); await sleep(150);
  check(G, 'Pause → Settings', (await ui(p)) === 'scrSettings' && (await mode(p)) === 'paused');
  await p.keyboard.press('Escape'); await sleep(150);
  check(G, 'Esc in pause-Settings returns to the pause menu (not title, not resume)', (await ui(p)) === 'scrPause' && (await mode(p)) === 'paused');
  await p.click('#btnPauseSettings'); await sleep(150); await p.click('#scrSettings .btn-back'); await sleep(150);
  check(G, 'Done in pause-Settings returns to the pause menu', (await ui(p)) === 'scrPause');
  await ev(p, () => { SR.debug.world.score = 77; });
  await p.click('#btnRestart'); await sleep(200);
  const sr = await st(p);
  check(G, 'Restart starts a fresh run', (await mode(p)) === 'playing' && sr.score === 0 && sr.dist < 10, sr.score);
  await p.click('#btnPause'); await sleep(120);
  const musicBefore = await ev(p, () => SR.Audio._musicPlaying);
  await p.click('#btnPauseMenu'); await sleep(200);
  check(G, 'Main Menu returns to title', (await mode(p)) === 'title' && (await ui(p)) === 'scrTitle');
  check(G, 'music stops on return to title', musicBefore === true && (await ev(p, () => SR.Audio._musicPlaying)) === false, { musicBefore });

  await p.click('#btnPlay'); await sleep(300); await sandbox(p);
  await forceGameOver(p);
  check(G, 'game over screen shows ("Sleepy time")', (await ui(p)) === 'scrOver' && /Sleepy time/.test(await ev(p, () => document.querySelector('#scrOver h2').textContent)));
  check(G, 'music stopped on game over', (await ev(p, () => SR.Audio._musicPlaying)) === false);
  const stats = await ev(p, () => document.getElementById('overStats').textContent);
  check(G, 'game over stats: cakes, streak, jumps, longest jump, reached time of day', /Cakes/.test(stats) && /streak/.test(stats) && /Longest jump/.test(stats) && /Reached: Misty Dawn/.test(stats), stats);
  check(G, 'Score Card button added by extras.js', await ev(p, () => !!document.getElementById('btnScoreCard')));
  await p.screenshot({ path: OUT + '/menu_over.png' });
  await p.keyboard.press('Escape'); await sleep(100);
  check(G, 'Esc on game over does nothing harmful', (await mode(p)) === 'over');
  await sleep(800);
  await p.click('#btnAgain'); await sleep(250);
  check(G, 'Play Again starts a new game', (await mode(p)) === 'playing' && (await st(p)).hearts > 0);
  await sandbox(p);
  await forceGameOver(p); await sleep(800);
  await p.click('#btnOverMenu'); await sleep(250);
  check(G, 'Game over → Menu returns to title', (await mode(p)) === 'title' && (await ui(p)) === 'scrTitle');
  // Change Pictures from title has 6 slots
  await p.click('#btnCustomize'); await sleep(150);
  { const names = await ev(p, () => [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent).join('|'));
    check(G, 'Change Pictures shows 6 slots (Suki, Cake, 4 times of day)', names === 'Suki|Cake|Misty Dawn|Sunny Noon|Golden Sunset|Starry Night', names); }
  await p.keyboard.press('Escape');
  const e = await allErrors(p); check(G, 'no console errors in menus', e.length === 0, e);
  await context.close();
};

async function inputChecks(G, p, kind, cdp) {
  const box = await canvasBox(p);
  const Y = box.y + box.h * 0.62, X = f => box.x + box.w * f;
  const lane = async () => (await st(p)).hero.lane;
  const tap = async (x, y) => kind === 'touch' ? p.touchscreen.tap(x, y) : p.mouse.click(x, y);
  const swipe = async (x0, y0, x1, y1) => kind === 'touch' ? cdpSwipe(cdp, x0, y0, x1, y1) : mouseSwipe(p, x0, y0, x1, y1);
  await setLane(p, 0); await sleep(200);
  await tap(X(0.15), Y); await sleep(350);
  check(G, `${kind} tap left third → left lane`, (await lane()) === -1);
  await tap(X(0.85), Y); await sleep(350);
  check(G, `${kind} tap right third → back to middle`, (await lane()) === 0);
  await sleep(300); await ground(p);
  await tap(X(0.5), Y); await sleep(120);
  const jy = (await st(p)).hero.y;
  check(G, `${kind} tap middle third → jump`, jy > 0.15 && (await lane()) === 0, { y: jy });
  await sleep(900); await ground(p);
  await setLane(p, 0); await sleep(100);
  await swipe(X(0.5), Y, X(0.5) + 90, Y + 4); await sleep(350);
  check(G, `${kind} swipe right → lane +1`, (await lane()) === 1);
  await swipe(X(0.5), Y, X(0.5) - 90, Y + 4); await sleep(350);
  check(G, `${kind} swipe left → lane 0`, (await lane()) === 0);
  await ground(p);
  await swipe(X(0.5), Y, X(0.5) + 4, Y - 90); await sleep(120);
  const sy = (await st(p)).hero.y;
  check(G, `${kind} swipe up → jump`, sy > 0.15 && (await lane()) === 0, { y: sy });
  await sleep(900); await ground(p);
  const j0 = (await st(p)).stats.jumps, l0 = (await st(p)).stats.lanes;
  await swipe(X(0.5), Y - 60, X(0.5) + 4, Y + 40); await sleep(250);
  check(G, `${kind} swipe down does nothing (no roll in this game)`, (await st(p)).stats.jumps === j0 && (await st(p)).stats.lanes === l0);
  // swipe that starts in the left third must not ALSO count as a tap
  await setLane(p, 0); await sleep(100);
  await swipe(X(0.1), Y, X(0.1) + 90, Y); await sleep(350);
  check(G, `${kind} swipe starting in a tap zone is only a swipe`, (await lane()) === 1);
  // quick double swipe queues two lanes
  await setLane(p, -1); await sleep(150);
  await swipe(X(0.5), Y, X(0.5) + 80, Y); await swipe(X(0.5), Y, X(0.5) + 80, Y); await sleep(500);
  const s2 = await st(p);
  check(G, `${kind} quick double swipe right → two lanes`, s2.hero.lane === 1 && Math.abs(s2.hero.x - 1) < 0.1, { lane: s2.hero.lane, x: s2.hero.x });
  // quick double tap
  await setLane(p, 1); await sleep(150);
  await tap(X(0.12), Y); await sleep(90); await tap(X(0.12), Y); await sleep(500);
  check(G, `${kind} quick double tap left → two lanes`, (await lane()) === -1, await lane());
  // HUD buttons must not move/jump Suki
  await setLane(p, 0); await sleep(300); await ground(p);
  const before = await st(p);
  const mb = await btnCenter(p, '#btnMuteHud');
  const m0 = await ev(p, () => SR.Game.settings.muted || SR.Game.urlMute);
  await tap(mb.x, mb.y); await sleep(250);
  const after = await st(p);
  const m1 = await ev(p, () => SR.Game.settings.muted || SR.Game.urlMute);
  check(G, `${kind} tap mute HUD button toggles sound`, m0 !== m1, { m0, m1 });
  check(G, `${kind} tap mute HUD button does not move or jump Suki`, after.hero.lane === before.hero.lane && after.stats.jumps === before.stats.jumps && after.stats.lanes === before.stats.lanes, { before: before.stats, after: after.stats });
  await sleep(700);
  await tap(mb.x, mb.y); await sleep(250);   // toggle back
  const pb = await btnCenter(p, '#btnPause');
  const b2 = await st(p);
  await tap(pb.x, pb.y); await sleep(250);
  check(G, `${kind} tap pause HUD button pauses without moving Suki`, (await mode(p)) === 'paused' && (await st(p)).stats.lanes === b2.stats.lanes && (await st(p)).stats.jumps === b2.stats.jumps);
  await sleep(700);   // past the ghost-click window
  const rb = await btnCenter(p, '#btnResume');
  await tap(rb.x, rb.y); await sleep(250);
  check(G, `${kind} tap Resume resumes`, (await mode(p)) === 'playing');
  const b3 = await st(p); await sleep(300);
  check(G, `${kind} Resume tap does not leak into a lane change/jump`, (await st(p)).stats.lanes === b3.stats.lanes && (await st(p)).stats.jumps === b3.stats.jumps);
  // a long hold (> 450 ms) is not a tap
  const b4 = await st(p);
  if (kind === 'touch') {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: X(0.15), y: Y, id: 4 }] }); await sleep(600);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else { await p.mouse.move(X(0.15), Y); await p.mouse.down(); await sleep(600); await p.mouse.up(); }
  await sleep(200);
  check(G, `${kind} long hold (600 ms) is not a tap`, (await st(p)).stats.lanes === b4.stats.lanes);
}

groups.input = async () => {
  const G = 'input';
  const { page: p, context } = await open('?mute=1&seed=7&autostart=1&diff=easy');
  await sandbox(p); await sleep(300);
  const lane = async () => (await st(p)).hero.lane;
  await setLane(p, 0);
  for (const [k, exp] of [['ArrowLeft', -1], ['ArrowRight', 0], ['KeyD', 1], ['KeyA', 0], ['ArrowRight', 1], ['ArrowRight', 1]]) {
    await p.keyboard.press(k); await sleep(300);
    check(G, `key ${k} → lane ${exp}`, (await lane()) === exp, await lane());
  }
  check(G, 'lane change ≈ 0.15 s, no overshoot past the edge lane', await ev(p, () => Math.abs(SR.debug.world.hero.x - 1) < 0.01));
  for (const k of ['ArrowUp', 'KeyW', 'Space']) {
    await ground(p);
    await p.keyboard.press(k); await sleep(130);
    const y = (await st(p)).hero.y;
    check(G, `key ${k} jumps`, y > 0.15, y); await sleep(800);
  }
  for (const k of ['ArrowDown', 'KeyS', 'Enter']) {
    const s0 = await st(p); await p.keyboard.press(k); await sleep(150); const s1 = await st(p);
    check(G, `key ${k} does nothing in play`, s1.stats.jumps === s0.stats.jumps && s1.stats.lanes === s0.stats.lanes && (await mode(p)) === 'playing');
  }
  // key repeat must not spam lanes
  await setLane(p, 1); await sleep(100);
  const l0 = (await st(p)).stats.lanes;
  await p.keyboard.down('ArrowLeft'); for (let i = 0; i < 6; i++) { await sleep(40); await p.keyboard.down('ArrowLeft'); } await p.keyboard.up('ArrowLeft');
  await sleep(350);
  const s = await st(p);
  check(G, 'held arrow (auto-repeat) changes only one lane', s.hero.lane === 0 && s.stats.lanes - l0 === 1, { lane: s.hero.lane, lanes: s.stats.lanes - l0 });
  await sleep(300); await ground(p);
  const j0 = (await st(p)).stats.jumps;
  await p.keyboard.down('Space'); for (let i = 0; i < 20; i++) { await sleep(40); await p.keyboard.down('Space'); } await p.keyboard.up('Space');
  await sleep(900);
  check(G, 'held Space (auto-repeat) jumps only once', (await st(p)).stats.jumps - j0 === 1, (await st(p)).stats.jumps - j0);
  // a jump pressed shortly before landing is buffered (airtime 0.66 s at gk 1 → press at ≈ 0.56 s)
  await ground(p);
  await p.keyboard.press('Space'); await p.waitForFunction(() => SR.debug.world.hero.airT > 0.55 && !SR.debug.world.hero.onGround, null, { timeout: 2000 }).catch(() => {});
  const jb = (await st(p)).stats.jumps; await p.keyboard.press('Space'); await sleep(400);
  check(G, 'jump pressed just before landing is buffered (fires on landing)', (await st(p)).stats.jumps === jb + 1, (await st(p)).stats.jumps - jb);
  await sleep(900);
  // keys do nothing while paused
  await p.keyboard.press('Escape'); await sleep(100);
  const lp = await lane(), jp = (await st(p)).stats.jumps; await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp'); await sleep(200);
  check(G, 'arrow keys ignored while paused', (await lane()) === lp && (await st(p)).stats.jumps === jp && (await mode(p)) === 'paused');
  await p.keyboard.press('Escape'); await sleep(100);
  await inputChecks(G, p, 'mouse');
  // a slow drag: DESIGN §8 says a swipe is ≥ 24 px within 350 ms
  await setLane(p, 0); await sleep(150);
  const box = await canvasBox(p); const Y = box.y + box.h * 0.62, X0 = box.x + box.w * 0.5;
  await p.mouse.move(X0, Y); await p.mouse.down(); await p.mouse.move(X0 + 10, Y); await sleep(450); await p.mouse.move(X0 + 40, Y, { steps: 2 }); await p.mouse.up(); await sleep(300);
  check(G, 'slow drag (30 px after 450 ms) is not a swipe and not a tap', (await lane()) === 0, await lane());
  // right-click does nothing
  const r0 = await st(p); await p.mouse.click(box.x + box.w * 0.15, Y, { button: 'right' }); await sleep(200);
  check(G, 'right-click does not change lanes', (await st(p)).stats.lanes === r0.stats.lanes);
  // bot runs ignore player input
  await ev(p, () => SR.debug.setBot(true, 1)); const bl = (await st(p)).stats.lanes;
  await ev(p, () => { SR.Game.act(-1); SR.Game.act(-1); }); await sleep(50);
  check(G, 'player input is ignored while the bot drives', await ev(p, () => !SR.Game.playerCanAct()));
  await ev(p, () => SR.debug.setBot(false));
  const e = await allErrors(p); check(G, 'no console errors (desktop input)', e.length === 0, e);
  await context.close();

  // touch device
  const t = await open('?mute=1&seed=7&autostart=1&diff=easy', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const cdp = await t.context.newCDPSession(t.page);
  await sandbox(t.page); await sleep(300);
  check('input-touch', 'touch device detected (body.touch)', await ev(t.page, () => document.body.classList.contains('touch')));
  await inputChecks('input-touch', t.page, 'touch', cdp);
  // a two-finger moment: second finger taps pause while the first is down (iOS sends no click for it)
  await setLane(t.page, 0); await sleep(150);
  const pb = await btnCenter(t.page, '#btnPause');
  const bx = await canvasBox(t.page);
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx.x + bx.w * 0.5, y: bx.y + bx.h * 0.7, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: bx.x + bx.w * 0.5, y: bx.y + bx.h * 0.7, id: 1 }, { x: pb.x, y: pb.y, id: 2 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [{ x: bx.x + bx.w * 0.5, y: bx.y + bx.h * 0.7, id: 1 }] });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await sleep(300);
  check('input-touch', 'second-finger tap on Pause pauses', (await mode(t.page)) === 'paused', await mode(t.page));
  await t.page.screenshot({ path: OUT + '/input_touch_pause.png' });
  const e2 = await allErrors(t.page); check('input-touch', 'no console errors (touch input)', e2.length === 0, e2);
  await t.context.close();
};

groups.scoring = async () => {
  const G = 'scoring';
  const { page: p, context } = await open('?mute=1&seed=7&autostart=1&diff=normal');
  await spyEvents(p); await sandbox(p); await sleep(300); await setLane(p, 0);
  let s0 = await st(p);
  check(G, 'Normal has 3 hearts', s0.hearts === 3 && s0.maxHearts === 3, s0.hearts);
  await ev(p, () => SR.debug.world.spawn('cake', 0, 3, { test: true }));
  await p.waitForFunction(() => SR.debug.world.cakes >= 1, null, { timeout: 4000 }).catch(() => {});
  let s1 = await st(p);
  check(G, 'cake gives +10', s1.cakes === 1 && s1.score - s0.score === 10, { score: s1.score - s0.score, cakes: s1.cakes });
  const a1 = await events(p, 'cake');
  check(G, 'cake event carries points 10 + combo 1', a1.length === 1 && a1[0].points === 10 && a1[0].combo === 1, a1);
  // every cake variant scores the same
  await clearEvents(p);
  await ev(p, () => { const w = SR.debug.world; [0, 1, 2].forEach((v, i) => w.spawn('cake', 0, 3 + i * 1.2, { test: true, variant: v })); });
  await p.waitForFunction(() => SR.debug.world.cakes >= 4, null, { timeout: 4000 }).catch(() => {});
  check(G, 'all 3 cake kinds worth 10', (await events(p, 'cake')).map(e => e.points + ':' + e.variant).join(',') === '10:0,10:1,10:2', await events(p, 'cake'));
  await ev(p, () => { SR.debug.world.combo = 0; });
  await clearEvents(p);
  await ev(p, () => { const w = SR.debug.world, grp = { n: 10, taken: 0 }; for (let i = 0; i < 10; i++) w.spawn('cake', 0, 3 + i * 1.2, { test: true, grp }); });
  await p.waitForFunction(() => SR.debug.world.cakes >= 14, null, { timeout: 6000 }).catch(() => {});
  const combos = await events(p, 'combo');
  check(G, 'combo event at 10 cakes in a row', combos.length === 1 && combos[0].combo === 10, combos);
  check(G, 'maxCombo tracked', (await st(p)).maxCombo >= 10, (await st(p)).maxCombo);
  // combo resets when an cake of a row you took one from gets past
  await ev(p, () => { const w = SR.debug.world, grp = { n: 2, taken: 0 }; w.spawn('cake', 0, 2, { test: true, grp }); w.spawn('cake', 1, 4, { test: true, grp }); });
  await sleep(1500);
  check(G, 'missing an cake of a row you started resets the combo', (await st(p)).combo === 0, (await st(p)).combo);
  // skipping a whole row keeps the combo
  await ev(p, () => { const w = SR.debug.world; w.combo = 5; w.spawn('cake', 1, 3, { test: true, grp: { n: 1, taken: 0 } }); });
  await sleep(1200);
  check(G, 'skipping a whole row does not reset the combo', (await st(p)).combo === 5, (await st(p)).combo);
  // jumping over a ground cake misses it
  await ground(p);
  const ac0 = (await st(p)).cakes;
  await ev(p, () => { const w = SR.debug.world; w.spawn('cake', 0, w.speed * 0.33, { test: true }); SR.Game.act('jump'); });
  await sleep(1000);
  check(G, 'jumping over a resting cake misses it (|y − hero.y − 0.35| ≥ 0.6)', (await st(p)).cakes === ac0, (await st(p)).cakes - ac0);
  // ... and an cake up in the air needs the jump
  await ground(p);
  await ev(p, () => { const w = SR.debug.world; w.spawn('cake', 0, w.speed * 0.33, { test: true, y: 1.2 }); SR.Game.act('jump'); });
  await sleep(1000);
  check(G, 'a high (arc) cake is collected with a jump', (await st(p)).cakes === ac0 + 1, (await st(p)).cakes - ac0);
  // bump on a log (world kind 'blocks')
  await ground(p);
  s0 = await st(p); await clearEvents(p);
  await ev(p, () => SR.debug.world.spawn('blocks', 0, 2.5, { test: true }));
  await p.waitForFunction(() => SR.debug.world.hearts < 3, null, { timeout: 4000 }).catch(() => {});
  s1 = await st(p);
  check(G, 'bump on a log costs one heart', s1.hearts === s0.hearts - 1, { h0: s0.hearts, h1: s1.hearts });
  check(G, 'bump gives invulnerability + stumble + resets combo + ouch mood', s1.hero.invuln > 0.5 && s1.hero.stumbleT > 0 && s1.combo === 0 && s1.hero.mood === 'ouch' && (await events(p, 'bump')).length === 1, s1.hero);
  await ev(p, () => SR.debug.world.spawn('tower', 0, 1.5, { test: true }));
  await sleep(500);
  check(G, 'no second heart lost while invulnerable', (await st(p)).hearts === s1.hearts);
  await sleep(1600);
  // jump over a log clears it
  await ground(p);
  const h2 = (await st(p)).hearts;
  await ev(p, () => { const w = SR.debug.world; w.hero.invuln = 0; w.spawn('blocks', 0, w.speed * 0.3, { test: true }); SR.Game.act('jump'); });
  await sleep(900);
  check(G, 'jumping over a log avoids the bump', (await st(p)).hearts === h2, { h2, now: (await st(p)).hearts });
  // a tower cannot be jumped
  await ground(p);
  await ev(p, () => { const w = SR.debug.world; w.hero.invuln = 0; w.hearts = 3; w.spawn('tower', 0, w.speed * 0.3, { test: true }); SR.Game.act('jump'); });
  await sleep(900);
  check(G, 'towers cannot be jumped (h 1.6 > apex)', (await st(p)).hearts === 2, (await st(p)).hearts);
  await sleep(1700);
  // a ball rolling across
  await ground(p); await clearEvents(p);
  await ev(p, () => { const w = SR.debug.world; w.hero.invuln = 0; w.spawn('ball', 0, 2.2, { test: true, vx: 0.01, vy: 0, y: 0 }); });
  await sleep(800);
  check(G, 'a low puffball in Suki\'s lane bumps her', (await events(p, 'bump')).some(e => e.kind === 'ball'), (await events(p, 'bump')));
  await sleep(1700);
  await p.screenshot({ path: OUT + '/scoring_after_bump.png' });
  // level (time of day) change at the goal
  await ev(p, () => { SR.debug.world.hearts = 2; });
  await clearEvents(p);
  s0 = await st(p);
  await ev(p, () => { const w = SR.debug.world; w.levelDist = w.goal - 0.5; });
  await p.waitForFunction(() => SR.debug.world.level >= 1, null, { timeout: 4000 }).catch(() => {});
  await sleep(150);
  s1 = await st(p);
  const lu = await events(p, 'levelUp');
  check(G, 'level changes at the goal (Misty Dawn → Sunny Noon)', s1.level === 1 && s1.zone === 1, s1.level);
  check(G, 'a new level gives a heart back (heartGain event)', s1.hearts === Math.min(s0.maxHearts, s0.hearts + 1) && (await events(p, 'heartGain')).length === 1, { h0: s0.hearts, h1: s1.hearts });
  check(G, 'level bonus 100 × zone × day (level 1 → +100)', lu.length === 1 && lu[0].bonus === 100 && s1.score - s0.score >= 100, lu);
  check(G, 'happy mood on a new level', s1.hero.mood === 'happy', s1.hero.mood);
  const banner = await ev(p, () => SR.Game.renderer.banner && SR.Game.renderer.banner.s);
  check(G, 'level banner shown', banner === 1, banner);
  await sleep(500); await p.screenshot({ path: OUT + '/scoring_level2_banner.png' });
  // second level: full hearts → no heart gain, bonus 200
  await clearEvents(p); s0 = await st(p);
  await ev(p, () => { const w = SR.debug.world; w.hearts = w.maxHearts; w.levelDist = w.goal - 0.5; });
  await p.waitForFunction(() => SR.debug.world.level >= 2, null, { timeout: 4000 }).catch(() => {});
  await sleep(150);
  const lu2 = await events(p, 'levelUp'); s1 = await st(p);
  check(G, 'level 2 bonus is 200', lu2.length === 1 && lu2[0].bonus === 200, lu2);
  check(G, 'full hearts: no heart gained beyond max', s1.hearts === s1.maxHearts && (await events(p, 'heartGain')).length === 0, s1.hearts);
  // loop: night → day 2 (bonus 400, goal × 1.1)
  await ev(p, () => SR.debug.gotoLevel(3)); await sleep(200); await clearEvents(p);
  const g3 = (await st(p)).goal;
  await ev(p, () => { const w = SR.debug.world; w.levelDist = w.goal - 0.5; });
  await p.waitForFunction(() => SR.debug.world.level >= 4, null, { timeout: 4000 }).catch(() => {});
  await sleep(150);
  const lu3 = await events(p, 'levelUp'); s1 = await st(p);
  check(G, 'after the night a new day dawns (level 4 = zone 0, day 2, bonus 400)', s1.zone === 0 && s1.loop === 1 && lu3.length === 1 && lu3[0].bonus === 400, { lu3, zone: s1.zone, loop: s1.loop });
  check(G, 'day 2 goal × 1.1', Math.abs(s1.goal - g3 * 1.1) < 0.01, { g3, g: s1.goal });
  check(G, 'day 2 banner says "day 2"', await ev(p, () => SR.Game.renderer.banner && SR.Game.renderer.banner.loop === 1));
  await sleep(500); await p.screenshot({ path: OUT + '/scoring_round2_banner.png' });
  // game over at 0 hearts
  await clearEvents(p);
  await ev(p, () => { const w = SR.debug.world; w.hearts = 1; w.hero.invuln = 0; w.spawn('blocks', w.hero.lane, 2.5, { test: true }); });
  await p.waitForFunction(() => SR.debug.world.phase === 'over', null, { timeout: 5000 }).catch(() => {});
  const go = await events(p, 'gameOver');
  { const sg = await st(p); check(G, 'game over at 0 hearts', go.length === 1 && sg.hearts === 0, { go: go.length, hearts: sg.hearts, phase: sg.phase }); }
  await ev(p, () => SR.debug.move(1)); await sleep(50);
  check(G, 'no input after the last heart (dying)', await ev(p, () => !SR.Game.playerCanAct()));
  await p.waitForFunction(() => SR.debug.mode === 'over', null, { timeout: 5000 }).catch(() => {});
  check(G, 'game over screen after the stop (≈ 1.6 s)', (await mode(p)) === 'over');
  { const rt = await ev(p, () => document.getElementById('overStats').textContent); check(G, 'game over Reached says "day 2" like the banner (not the fork\'s "round 2")', /day 2/.test(rt) ? true : /round 2/.test(rt) ? 'warn' : false, rt); }
  check(G, 'medal for 4+ levels = platinum', await ev(p, () => document.getElementById('medal').classList.contains('platinum')));
  const e = await allErrors(p); check(G, 'no console errors (scoring)', e.length === 0, e);
  await context.close();

  const q = await open('?mute=1&seed=7&autostart=1&diff=easy');
  const se = await st(q.page);
  check(G, 'Easy has 6 hearts and starts slow (run-up 45 %)', se.hearts === 6 && se.maxHearts === 6 && se.speed < 5.5, { hearts: se.hearts, speed: se.speed });
  await q.context.close();
  const r = await open('?mute=1&seed=7');
  await r.page.click('#btnSettings'); await r.page.click('#setDifficulty [data-v=hard]'); await r.page.click('#scrSettings .btn-back');
  await r.page.click('#btnPlay'); await sleep(200);
  check(G, 'difficulty chosen in Settings is used (Hard)', (await st(r.page)).difficulty === 'hard');
  await r.context.close();
  // natural level change with the speed flag
  const n = await open('?mute=1&seed=7&autostart=1&diff=normal&bot=1&skill=1&speed=12');
  await spyEvents(n.page);
  await n.page.waitForFunction(() => SR.debug.world.level >= 1, null, { timeout: 30000 }).catch(() => {});
  const ln = await events(n.page, 'levelUp');
  check(G, 'level 2 reached by running to the goal (bot, speed 12)', ln.length >= 1 && ln[0].bonus === 100, ln);
  await n.context.close();
};

groups.light = async () => {
  const G = 'light';
  const near = (a, b, e = 1e-3) => Math.abs(a - b) <= e;
  // 1) headless worlds in the page: the DESIGN §5.1 table at progress 0 and 1, every time of day
  const { page: p0, context: c0 } = await open('?mute=1&seed=7');
  const tab = await ev(p0, () => [0, 1, 2, 3].map(z => {
    const W = SR.World, w = new W({ seed: 1, difficulty: 'normal', level: z });
    const s0 = { light: w.light, vis: w.vis, lantern: w.lantern, gk: w.gk, tod: w.tod };
    const e = W.lightCurve(z, 1);
    return { s0, e };
  }));
  for (let z = 0; z < 4; z++) {
    const T = TOD[z], t = tab[z];
    check(G, `L${z + 1} ${T.name}: start light ${T.light[0]} / vis ${T.vis[0]} / lantern ${T.lantern[0]} (gk 1, tod ${z})`, near(t.s0.light, T.light[0]) && near(t.s0.vis, T.vis[0]) && near(t.s0.lantern, T.lantern[0]) && t.s0.gk === 1 && near(t.s0.tod, z), t.s0);
    check(G, `L${z + 1} ${T.name}: end light ${T.light[1]} / vis ${T.vis[1]} / lantern ${T.lantern[1]}`, near(t.e.light, T.light[1]) && near(t.e.vis, T.vis[1]) && near(t.e.lantern, T.lantern[1]), t.e);
  }
  // monotonic curves (dawn brightens + mist lifts; sunset darkens + vis shrinks + lantern only grows)
  const mono = await ev(p0, () => {
    const out = {}; for (let z = 0; z < 4; z++) { const xs = []; for (let i = 0; i <= 50; i++) xs.push(SR.World.lightCurve(z, i / 50)); out[z] = xs; }
    const inc = (a, k) => a.every((c, i) => !i || c[k] >= a[i - 1][k] - 1e-9), dec = (a, k) => a.every((c, i) => !i || c[k] <= a[i - 1][k] + 1e-9);
    const firstLit = out[2].findIndex(c => c.lantern > 0);
    return { dawn: inc(out[0], 'light') && inc(out[0], 'vis'), sunset: dec(out[2], 'light') && dec(out[2], 'vis') && inc(out[2], 'lantern'), firstLit: firstLit / 50, full: out[2].findIndex(c => c.lantern >= 0.999) / 50 };
  });
  check(G, 'dawn: light rises and the mist lifts monotonically; sunset: dims, vis shrinks, lantern only grows', mono.dawn && mono.sunset, mono);
  check(G, 'sunset lantern starts lighting at progress ≈ 0.5 and is full by ≈ 0.68', mono.firstLit > 0.48 && mono.firstLit <= 0.54 && mono.full >= 0.66 && mono.full <= 0.72, mono);
  // fairness: every obstacle visible for ≥ react + 0.45 s at every difficulty, loop ≤ 3 and progress
  const fair = await ev(p0, () => {
    const W = SR.World, C = W.CONFIG, bad = [];
    for (const d of ['easy', 'normal', 'hard']) for (let loop = 0; loop <= 3; loop++) for (let z = 0; z < 4; z++) {
      const w = new W({ seed: 1, difficulty: d, level: loop * 4 + z });
      for (let i = 0; i <= 20; i++) {
        const p = i / 20, v = w._speedFor(z, loop, p), vis = Math.min(W.lightCurve(z, p).vis, z ? W.lightCurve(z - 1, 1).vis : W.lightCurve(3, 1).vis);
        if (vis < v * (C.difficulty[d].react + 0.45) + 2 - 1e-6) bad.push([d, loop, z, p, +v.toFixed(2), +vis.toFixed(1)]);
      }
    }
    return bad;
  });
  check(G, 'fairness: vis ≥ speed·(react + 0.45) + 2 at every difficulty / day ≤ 4 / progress (incl. the 3 s blend)', fair.length === 0, fair.slice(0, 5));
  await c0.close();

  // 2) the live game per time of day (?level=N snaps): state, renderer, HUD label, music, jump, fade at vis
  for (let z = 0; z < 4; z++) {
    const T = TOD[z];
    const { page: p, context } = await open(`?mute=1&seed=7&autostart=1&diff=normal&level=${z}`);
    await spyEvents(p); await sandbox(p); await sleep(400);
    await ev(p, () => {
      window._txt = []; const proto = CanvasRenderingContext2D.prototype, o = proto.fillText;
      proto.fillText = function (s, ...a) { if (window._txt.length < 4000) window._txt.push(String(s)); return o.call(this, s, ...a); };
    });
    await sleep(300);
    const s = await st(p);
    check(G, `L${z + 1}: getState exposes light / vis / lantern / tod = start values`, near(s.light, T.light[0], 0.02) && near(s.vis, T.vis[0], 0.4) && near(s.lantern, T.lantern[0], 0.02) && s.tod >= z && s.tod < z + 0.05, { light: s.light, vis: s.vis, lantern: s.lantern, tod: s.tod });
    check(G, `L${z + 1}: renderer, weather and music on time of day ${z}`, await ev(p, z => SR.Game.renderer.vis.cur === z && SR.Audio.zone === z, z));
    const txt = await ev(p, () => window._txt.slice());
    check(G, `L${z + 1}: HUD says "Level ${z + 1} · ${T.label}"`, txt.includes(`Level ${z + 1} · ${T.label}`), [...new Set(txt)].filter(t => /Level/.test(t)).slice(0, 4));
    check(G, `L${z + 1}: banner "Level ${z + 1}" + "${T.name}"`, txt.includes(`Level ${z + 1}`) && txt.includes(T.name), [...new Set(txt)].slice(0, 12));
    // things beyond vis are not drawn; the last 6 u fade in
    const fd = await ev(p, () => { const R = SR.Game.renderer, V = SR.debug.world.vis; return { V, beyond: R.fade(V + 0.2), edge: R.fade(V - 3), near: R.fade(Math.max(0, V - 6.2)) }; });
    check(G, `L${z + 1}: objects beyond vis (${fd.V.toFixed(1)} u) are invisible, fade over the last 5–6 u`, fd.beyond === 0 && fd.edge > 0.2 && fd.edge < 0.8 && fd.near === 1, fd);
    // jump physics: gk 1 everywhere
    const meas = [];
    for (let i = 0; i < 2; i++) {
      await ground(p); await clearEvents(p);
      await p.keyboard.press('Space');
      await p.waitForFunction(() => window._ev.some(e => e.type === 'land'), null, { timeout: 4000 }).catch(() => {});
      const l = (await events(p, 'land'))[0]; if (l) meas.push([l.apexY, l.airT]);
      await sleep(150);
    }
    const apex = meas.reduce((a, m) => a + m[0], 0) / Math.max(1, meas.length), air = meas.reduce((a, m) => a + m[1], 0) / Math.max(1, meas.length);
    check(G, `L${z + 1}: jump apex ${apex.toFixed(2)} u / airtime ${air.toFixed(2)} s ≈ ${JUMP.apex} / ${JUMP.air} (gk 1, no gravity twist)`, meas.length === 2 && Math.abs(apex - JUMP.apex) < 0.04 && Math.abs(air - JUMP.air) < 0.03, meas);
    check(G, `L${z + 1}: no 'gravity' events any more`, (await events(p, 'gravity')).length === 0);
    const top = await ev(p, a => { const R = SR.Game.renderer, pr = R.proj(0, a, 0, 0); return { top: pr.sy - 0.95 * pr.u * 120 / 128, VH: R.VH }; }, apex);
    check(G, `L${z + 1}: Suki at the jump apex stays on screen`, top.top > 0, top);
    if (z === 3) {
      const dk = await ev(p, () => ({ lp: !!SR.Game.renderer._lanternAt, glow: SR.debug.weather.particles.filter(q => q.glow).length }));
      check(G, 'L4 night: lantern pool drawn and glowing fireflies present', dk.lp && dk.glow > 0, dk);
    }
    await p.screenshot({ path: OUT + `/light_L${z + 1}.png` });
    const e = await allErrors(p); check(G, `L${z + 1}: no console errors`, e.length === 0, e);
    await context.close();
  }

  // 3) live transitions: blend at a level change, the lantern event at sunset, the next day's dawn
  const { page: p, context } = await open('?mute=1&seed=7&autostart=1&diff=normal');
  await spyEvents(p); await sandbox(p); await sleep(300);
  await ev(p, () => { window._snd = []; const o = SR.Audio.play.bind(SR.Audio); SR.Audio.play = (n, x) => { window._snd.push(n); return o(n, x); }; });
  // dawn → noon: values continue from where dawn ended (no jump), then ease to noon within 3 s
  await ev(p, () => {
    window._lt = []; const w0 = SR.debug.world;
    const f = () => { const w = SR.debug.world; if (w !== w0) return; window._lt.push([w.time, w.light, w.vis, w.lantern, w.zone]); if (window._lt.length < 900) requestAnimationFrame(f); };
    requestAnimationFrame(f); w0.levelDist = w0.goal - 0.3;
  });
  await p.waitForFunction(() => SR.debug.world.level >= 1, null, { timeout: 3000 }).catch(() => {});
  await sleep(3500);
  const rec = await ev(p, () => window._lt);
  const iL = rec.findIndex(r => r[4] === 1);
  let maxDL = 0, maxDV = 0; for (let i = 1; i < rec.length; i++) { maxDL = Math.max(maxDL, Math.abs(rec[i][1] - rec[i - 1][1])); maxDV = Math.max(maxDV, Math.abs(rec[i][2] - rec[i - 1][2])); }
  check(G, 'dawn → noon: light / vis continue without a jump (per-frame step < 0.03 / 1 u)', iL > 0 && maxDL < 0.03 && maxDV < 1, { iL, maxDL, maxDV, at: rec[iL] });
  const last = rec[rec.length - 1];
  check(G, 'noon reached: light 1, vis 36 after the 3 s blend', last && near(last[1], 1, 0.01) && near(last[2], 36, 0.2), last);
  // sunset: lantern event exactly once when progress crosses 0.5
  await ev(p, () => SR.debug.gotoLevel(2)); await sleep(200); await clearEvents(p);
  check(G, 'sunset start: lantern still off, no lantern event', (await st(p)).lantern === 0 && (await events(p, 'lantern')).length === 0);
  await ev(p, () => { const w = SR.debug.world; w.levelDist = w.goal * 0.49; });
  await p.waitForFunction(() => window._ev.some(e => e.type === 'lantern'), null, { timeout: 6000 }).catch(() => {});
  const lt = await events(p, 'lantern'), sp = await st(p);
  check(G, 'sunset progress 0.5 → one `lantern {on:true}` event', lt.length === 1 && lt[0].on === true && sp.progress >= 0.5 && sp.progress < 0.53, { lt, progress: sp.progress });
  check(G, '"Lantern on!" text + lantern sound', await ev(p, () => SR.Game.renderer.texts.some(t => /Lantern on/.test(t.s)) && window._snd.includes('lantern')), await ev(p, () => window._snd.slice(-5)));
  await ev(p, () => { const w = SR.debug.world; w.levelDist = w.goal * 0.75; }); await sleep(250);
  check(G, 'lantern fully lit by progress 0.75; no second event', near((await st(p)).lantern, 1, 0.01) && (await events(p, 'lantern')).length === 1, { lantern: (await st(p)).lantern });
  // night → next day: lantern off event, light eases up from night
  await ev(p, () => SR.debug.gotoLevel(3)); await sleep(200); await clearEvents(p);
  await ev(p, () => { const w = SR.debug.world; w.levelDist = w.goal - 0.3; });
  await p.waitForFunction(() => SR.debug.world.level >= 4, null, { timeout: 3000 }).catch(() => {});
  await sleep(60);
  const nd = await st(p), lo = await events(p, 'lantern');
  check(G, 'next day: back to dawn (zone 0, day 2) with one `lantern {on:false}` event', nd.zone === 0 && nd.loop === 1 && lo.length === 1 && lo[0].on === false, { zone: nd.zone, loop: nd.loop, lo });
  check(G, 'next day: light still dark right after dawn begins (eases from night)', nd.light < 0.5 && nd.lantern > 0.5, { light: nd.light, lantern: nd.lantern });
  await sleep(3300);
  const nd2 = await st(p);
  check(G, 'next day: after 3 s the dawn light / mist are back (light ≥ 0.78, vis ≥ 20, lantern 0)', nd2.light >= 0.78 && nd2.vis >= 20 && nd2.lantern === 0, { light: nd2.light, vis: nd2.vis, lantern: nd2.lantern });
  // gotoLevel(3) from day snaps the lantern on with an event
  await clearEvents(p); await ev(p, () => SR.debug.gotoLevel(3)); await sleep(100);
  const g3 = await events(p, 'lantern');
  check(G, 'gotoLevel(3) from the day snaps light 0.32 / vis 18 / lantern 1 with `lantern {on:true}`', g3.length === 1 && g3[0].on && near((await st(p)).light, 0.32, 0.01) && near((await st(p)).vis, 18, 0.1), g3);
  const e = await allErrors(p); check(G, 'no console errors (light transitions)', e.length === 0, e);
  await context.close();

  // 4) bot at ×16: one natural full day (dawn → noon → sunset → night → dawn), lantern on at sunset and off at dawn
  const n = await open('?mute=1&seed=3&autostart=1&diff=easy&bot=1&skill=1&speed=16');
  await spyEvents(n.page);
  const tB = Date.now();
  await n.page.waitForFunction(() => SR.debug.world.level >= 4 || SR.debug.mode === 'over', null, { timeout: 90000 }).catch(() => {});
  await sleep(300);
  const seq = (await events(n.page, 'levelUp')).map(l => l.zone), lseq = (await events(n.page, 'lantern')).map(l => l.on);
  const ns = await st(n.page);
  console.log(`   full day at ×16: ${((Date.now() - tB) / 1000).toFixed(1)} s real, levels ${seq.join(',')}, lantern ${lseq.join(',')}, bumps ${ns.stats.bumps}`);
  check(G, 'bot ×16 runs a full day: levelUp zones 1,2,3,0 in order', seq.slice(0, 4).join(',') === '1,2,3,0', { seq, level: ns.level, mode: await mode(n.page) });
  check(G, 'bot ×16: lantern events on (sunset) then off (dawn)', lseq.slice(0, 2).join(',') === 'true,false', lseq);
  check(G, 'bot skill 1 sees only inside vis and still never gets hit', ns.stats.bumps === 0 ? true : 'warn', ns.stats.bumps);
  const en = await allErrors(n.page); check(G, 'no console errors (×16 full day)', en.length === 0, en);
  await n.context.close();
};

groups.best = async () => {
  const G = 'best';
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page: p } = await open('?mute=1&seed=7&autostart=1&diff=normal', {}, context);
  await sandbox(p); await sleep(200);
  await ev(p, () => { SR.debug.world.score = 1234; });
  await forceGameOver(p);
  const nb = await ev(p, () => ({ hidden: document.getElementById('newBest').classList.contains('hidden'), best: document.getElementById('overBest').textContent, score: document.getElementById('overScore').textContent }));
  check(G, 'NEW! badge on a new best', !nb.hidden && nb.best === '1234', nb);
  await p.screenshot({ path: OUT + '/best_new.png' });
  await p.reload(); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'playing');
  const stored = await ev(p, () => localStorage.getItem('scr:best_normal'));
  check(G, 'best score persists across reload (scr:best_normal)', stored === '1234', stored);
  check(G, 'no keys of other games / un-prefixed keys written', await ev(p, () => Object.keys(localStorage).every(k => k.startsWith('scr:'))), await ev(p, () => Object.keys(localStorage)));
  await sandbox(p); await sleep(200);
  await ev(p, () => { SR.debug.world.score = 500; });
  await forceGameOver(p);
  const nb2 = await ev(p, () => ({ hidden: document.getElementById('newBest').classList.contains('hidden'), best: document.getElementById('overBest').textContent }));
  check(G, 'no NEW! badge when below best; best still shown', nb2.hidden && nb2.best === '1234', nb2);
  const p2 = await context.newPage(); p2.errs = [];
  await p2.goto(GAME + '?mute=1&seed=7&diff=easy'); await p2.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  check(G, 'best is per difficulty (Easy best still 0 on title)', (await ev(p2, () => document.getElementById('bestTitle').textContent)) === '0');
  await p2.goto(GAME + '?mute=1&seed=7&diff=normal'); await p2.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  check(G, 'title shows Normal best 1234', (await ev(p2, () => document.getElementById('bestTitle').textContent)) === '1234');
  // a run started on Normal, difficulty changed in pause → still saved as Normal
  await p2.goto(GAME + '?mute=1&seed=7&autostart=1'); await p2.waitForFunction(() => SR.debug && SR.debug.mode === 'playing');
  await sandbox(p2);
  const d0 = await ev(p2, () => SR.Game.runDifficulty);
  await ev(p2, () => { SR.Game.pause(); SR.Game.setSetting('difficulty', SR.Game.runDifficulty === 'hard' ? 'easy' : 'hard'); SR.Game.resume(); SR.debug.world.score = 4321; });
  await forceGameOver(p2);
  check(G, 'best is saved for the difficulty the run was played on', (await ev(p2, d => localStorage.getItem('scr:best_' + d), d0)) === '4321', d0);
  // score 0 → never "NEW!"
  await p2.goto(GAME + '?mute=1&seed=7&diff=hard&autostart=1'); await p2.waitForFunction(() => SR.debug && SR.debug.mode === 'playing');
  await sandbox(p2); await ev(p2, () => { SR.debug.world.score = 0; }); await forceGameOver(p2);
  check(G, 'score 0 is never a NEW! best', await ev(p2, () => document.getElementById('newBest').classList.contains('hidden')));
  // reset best needs two taps
  await p2.goto(GAME + '?mute=1&seed=7&diff=normal'); await p2.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  await p2.click('#btnSettings'); await p2.click('#btnResetBest'); await sleep(100);
  const after1 = await ev(p2, () => localStorage.getItem('scr:best_normal'));
  const armed = await ev(p2, () => document.getElementById('btnResetBest').textContent);
  await p2.click('#btnResetBest'); await sleep(100);
  const after2 = await ev(p2, () => localStorage.getItem('scr:best_normal'));
  check(G, 'Reset best needs two taps ("Sure?")', after1 === '1234' && armed === 'Sure?' && after2 === null, { after1, armed, after2 });
  check(G, 'Reset clears every difficulty', await ev(p2, () => ['easy', 'normal', 'hard'].every(d => localStorage.getItem('scr:best_' + d) === null)));
  await p2.click('#btnResetBest'); await sleep(3200);
  check(G, 'Reset un-arms itself after 3 s', (await ev(p2, () => document.getElementById('btnResetBest').textContent)) === 'Reset');
  await p2.click('#scrSettings .btn-back'); await sleep(150);
  check(G, 'title best updates to 0 after reset', (await ev(p2, () => document.getElementById('bestTitle').textContent)) === '0');
  await context.close();
};

groups.lifecycle = async () => {
  const G = 'lifecycle';
  const { page: p, context } = await open('?mute=1&seed=7&autostart=1&diff=normal');
  await sandbox(p); await sleep(300);
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(100);
  check(G, 'window blur pauses', (await mode(p)) === 'paused');
  await p.keyboard.press('Escape'); await sleep(100);
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  check(G, 'visibilitychange (hidden) pauses + suspends audio', (await mode(p)) === 'paused' && await ev(p, () => SR.Audio._hidden === true));
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  check(G, 'visible again: stays paused until the player resumes', (await mode(p)) === 'paused' && await ev(p, () => SR.Audio._hidden === false));
  await p.keyboard.press('Escape'); await sleep(100);
  // blur on the title / in menus never "pauses" anything
  // death frame: blur right after the last heart is lost
  await ev(p, () => {
    window._modes = [];
    const w = SR.debug.world; w.hearts = 1; w.hero.invuln = 0; w.spawn('tower', w.hero.lane, 0.4, { test: true });
    const iv = setInterval(() => { window._modes.push(SR.debug.mode); if (SR.debug.world.phase === 'over' && !window._blurred) { window._blurred = true; window.dispatchEvent(new Event('blur')); } if (SR.debug.mode === 'over') clearInterval(iv); }, 10);
  });
  await p.waitForFunction(() => SR.debug.mode === 'over', null, { timeout: 6000 }).catch(() => {});
  const modes = await ev(p, () => window._modes);
  check(G, 'no pause on the death frame (blur while dying)', !modes.includes('paused') && (await mode(p)) === 'over', [...new Set(modes)]);
  // 0.7 s restart lock
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'btnAgain', null, { timeout: 1000 }).catch(() => {});
  await ev(p, () => { SR.Game.overAt = performance.now(); });   // re-arm the lock: CDP round trips under load can eat the 0.7 s window
  for (let i = 0; i < 5; i++) { await p.keyboard.press('Enter'); await sleep(40); }
  check(G, 'Enter spam within 0.7 s does not restart', (await mode(p)) === 'over');
  await ev(p, () => { SR.Game.overAt = performance.now(); document.getElementById('btnAgain').click(); });
  check(G, 'Play Again click within 0.7 s is ignored', (await mode(p)) === 'over');
  await sleep(700);
  await ev(p, () => { window._starts = 0; const o = SR.Game.startGame.bind(SR.Game); SR.Game.startGame = function () { window._starts++; return o(); }; });
  await p.keyboard.press('Enter'); await sleep(300);
  check(G, 'Enter after 0.7 s restarts exactly once (no double trigger via the focused button)', (await mode(p)) === 'playing' && (await ev(p, () => window._starts)) === 1, await ev(p, () => window._starts));
  await sandbox(p); await forceGameOver(p); await sleep(800);
  await ev(p, () => { window._starts = 0; });
  await p.keyboard.press('Space'); await sleep(300);
  check(G, 'Space on game over (Play Again focused) restarts exactly once', (await mode(p)) === 'playing' && (await ev(p, () => window._starts)) === 1, await ev(p, () => window._starts));
  check(G, 'the Space that restarted did not also jump', (await st(p)).stats.jumps === 0, (await st(p)).stats.jumps);
  // Space on game over with Menu focused → Menu, not restart
  await sandbox(p); await forceGameOver(p); await sleep(800);
  await ev(p, () => { window._starts = 0; document.getElementById('btnOverMenu').focus(); });
  await p.keyboard.press('Space'); await sleep(300);
  check(G, 'Space with Menu focused on game over goes to the menu (no restart)', (await mode(p)) === 'title' && (await ev(p, () => window._starts)) === 0, { mode: await mode(p), starts: await ev(p, () => window._starts) });
  check(G, 'music off on title after game over', (await ev(p, () => SR.Audio._musicPlaying)) === false);
  // the title demo restarts its world after a level / death
  const w0 = await ev(p, () => { window._tw = SR.debug.world; const w = SR.debug.world; w.levelDist = w.goal - 0.2; return 1; });
  await sleep(500);
  check(G, 'title demo restarts at Misty Dawn after reaching level 2', await ev(p, () => SR.debug.world !== window._tw && SR.debug.world.zone === 0));
  // autorestart flag
  const a = await open('?mute=1&seed=7&autostart=1&autorestart=1&diff=normal');
  await sandbox(a.page); await forceGameOver(a.page);
  await a.page.waitForFunction(() => SR.debug.mode === 'playing', null, { timeout: 3000 }).catch(() => {});
  check(G, 'autorestart starts a new game after game over', (await mode(a.page)) === 'playing' && (await ev(a.page, () => SR.debug.stats.games)) === 1);
  await a.context.close();
  const e = await allErrors(p); check(G, 'no console errors (lifecycle)', e.length === 0, e);
  await context.close();
};

groups.focus = async () => {
  const G = 'focus';
  const { page: p, context } = await open('?mute=1&seed=7');
  await ev(p, () => { window._starts = 0; const o = SR.Game.startGame.bind(SR.Game); SR.Game.startGame = function () { window._starts++; return o(); }; });
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'btnPlay');
  await p.keyboard.press('Space'); await sleep(300);
  const s = await st(p);
  check(G, 'Space on focused Play starts once, no jump', (await mode(p)) === 'playing' && (await ev(p, () => window._starts)) === 1 && s.stats.jumps === 0, { starts: await ev(p, () => window._starts), jumps: s.stats.jumps });
  await sandbox(p);
  check(G, 'focus left the buttons during play', await ev(p, () => !document.activeElement || document.activeElement === document.body || document.activeElement.tagName !== 'BUTTON'), await ev(p, () => document.activeElement && document.activeElement.id));
  const m0 = await ev(p, () => !!(SR.Game.settings.muted || SR.Game.urlMute));
  await p.click('#btnMuteHud'); await sleep(150);
  const m1 = await ev(p, () => !!(SR.Game.settings.muted || SR.Game.urlMute));
  await ground(p);
  const j0 = (await st(p)).stats.jumps;
  await p.keyboard.press('Space'); await sleep(200);
  const m2 = await ev(p, () => !!(SR.Game.settings.muted || SR.Game.urlMute));
  check(G, 'after clicking the HUD mute button, Space jumps and does not re-press the button', m0 !== m1 && m2 === m1 && (await st(p)).stats.jumps === j0 + 1, { m0, m1, m2, jumps: (await st(p)).stats.jumps - j0 });
  await sleep(700);
  await p.keyboard.press('Enter'); await sleep(200);
  check(G, 'Enter after clicking the HUD mute button does not toggle mute / pause', (await ev(p, () => !!(SR.Game.settings.muted || SR.Game.urlMute))) === m1 && (await mode(p)) === 'playing');
  // arrow keys after a HUD click still steer
  await setLane(p, 0); await p.keyboard.press('ArrowLeft'); await sleep(250);
  check(G, 'arrow keys steer after a HUD click', (await st(p)).hero.lane === -1);
  await p.click('#btnPause'); await sleep(200);
  const j1 = (await st(p)).stats.jumps;
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'btnResume', null, { timeout: 1000 }).catch(() => {});
  await p.keyboard.press('Space'); await sleep(250);
  check(G, 'Space on focused Resume resumes without a jump', (await mode(p)) === 'playing' && (await st(p)).stats.jumps === j1, { mode: await mode(p), jumps: (await st(p)).stats.jumps - j1 });
  await p.keyboard.press('Escape'); await sleep(150);
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'btnResume', null, { timeout: 1000 }).catch(() => {});
  await p.keyboard.press('Enter'); await sleep(250);
  check(G, 'Enter on focused Resume resumes without a jump', (await mode(p)) === 'playing' && (await st(p)).stats.jumps === j1);
  // Space on focused Restart (pause menu) → restarts once
  await p.keyboard.press('Escape'); await sleep(150);
  await ev(p, () => { window._starts = 0; document.getElementById('btnRestart').focus(); });
  await p.keyboard.press('Space'); await sleep(250);
  check(G, 'Space on focused Restart restarts once, no jump', (await mode(p)) === 'playing' && (await ev(p, () => window._starts)) === 1 && (await st(p)).stats.jumps === 0, { starts: await ev(p, () => window._starts) });
  await sandbox(p);
  await p.click('#btnPause'); await p.click('#btnPauseMenu'); await sleep(200);
  await ev(p, () => { window._starts = 0; document.getElementById('btnSettings').focus(); });
  await p.keyboard.press('Space'); await sleep(250);
  check(G, 'Space on a focused Settings button opens Settings (not the game)', (await ui(p)) === 'scrSettings' && (await ev(p, () => window._starts)) === 0, { ui: await ui(p), starts: await ev(p, () => window._starts) });
  await ev(p, () => document.querySelector('#setDifficulty [data-v=normal]').focus());
  await p.keyboard.press('Space'); await sleep(200);
  check(G, 'Space on a focused difficulty button selects it', (await ui(p)) === 'scrSettings' && (await ev(p, () => SR.Game.settings.difficulty)) === 'normal');
  await ev(p, () => document.getElementById('setSfx').focus());
  await p.keyboard.press('Space'); await sleep(200);
  check(G, 'Space on the focused Sound toggle flips it (stays in Settings)', (await ui(p)) === 'scrSettings' && (await ev(p, () => SR.Game.settings.sfx)) === false);
  await p.keyboard.press('Space'); await sleep(100);
  await p.keyboard.press('Escape'); await sleep(150);
  await ev(p, () => { window._starts = 0; });
  await p.waitForFunction(() => document.activeElement && document.activeElement.id === 'btnPlay', null, { timeout: 1000 }).catch(() => {});
  await p.keyboard.press('Enter'); await sleep(250);
  check(G, 'Enter on title starts once', (await mode(p)) === 'playing' && (await ev(p, () => window._starts)) === 1);
  // Score Card modal on the game over screen: keys inside it must not restart the game underneath
  await sandbox(p); await forceGameOver(p); await sleep(800);
  await p.click('#btnScoreCard');
  await p.waitForFunction(() => { const m = document.getElementById('scScreen'); return m && !m.classList.contains('hidden'); }, null, { timeout: 8000 }).catch(() => {});
  await sleep(150);
  const foc = await ev(p, () => document.activeElement && (document.activeElement.id || document.activeElement.tagName));
  await ev(p, () => { window._starts = 0; });
  await p.keyboard.press('Enter'); await sleep(300);
  const sc = await ev(p, () => ({ mode: SR.debug.mode, starts: window._starts, modal: !document.getElementById('scScreen').classList.contains('hidden') }));
  check(G, `Enter on the focused Score Card button (${foc}) does not restart the game under the modal`, sc.starts === 0 && sc.mode === 'over', { foc, ...sc });
  if (sc.mode === 'playing') { await ev(p, () => document.getElementById('scClose').click()); await sandbox(p); await forceGameOver(p); await sleep(800); await p.click('#btnScoreCard'); await sleep(800); }
  await ev(p, () => { window._starts = 0; document.getElementById('scSave').focus(); });
  await p.keyboard.press('Space'); await sleep(300);
  const sc2 = await ev(p, () => ({ mode: SR.debug.mode, starts: window._starts, modal: !document.getElementById('scScreen').classList.contains('hidden') }));
  check(G, 'Space on the focused "Save picture" link does not restart the game under the modal', sc2.starts === 0, sc2);
  if (sc2.mode === 'playing') { await ev(p, () => document.getElementById('scClose').click()); await sandbox(p); await forceGameOver(p); await sleep(800); await p.click('#btnScoreCard'); await sleep(800); }
  await p.keyboard.press('Escape'); await sleep(200);
  check(G, 'Esc closes the Score Card and focus returns to its button', await ev(p, () => document.getElementById('scScreen').classList.contains('hidden') && SR.debug.mode === 'over'));
  const e = await allErrors(p); check(G, 'no console errors (focus)', e.length === 0, e);
  await context.close();
};

groups.settings = async () => {
  const G = 'settings';
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page: p } = await open('?seed=7', {}, context);
  await p.click('#btnSettings'); await sleep(150);
  check(G, 'Full screen toggle exists', await ev(p, () => !!document.getElementById('setFull') && !document.getElementById('rowFull').classList.contains('hidden')));
  check(G, 'defaults: sfx on, music on, Easy, volume 100 %', await ev(p, () => document.getElementById('setSfx').checked && document.getElementById('setMusic').checked && document.querySelector('#setDifficulty .on').dataset.v === 'easy' && document.getElementById('setVolume').value === '100'));
  await p.click('#setSfx + .tog'); await p.click('#setMusic + .tog'); await p.click('#setDifficulty [data-v=hard]');
  await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]');
  await sleep(100);
  const saved = await ev(p, () => JSON.parse(localStorage.getItem('scr:settings') || '{}'));
  check(G, 'settings saved under scr:settings', saved.sfx === false && saved.music === false && saved.difficulty === 'hard', saved);
  check(G, 'volume saved under scr:volume (0.80)', (await ev(p, () => localStorage.getItem('scr:volume'))) === '0.80', await ev(p, () => localStorage.getItem('scr:volume')));
  check(G, 'audio options applied', await ev(p, () => SR.Audio.sfxOn === false && SR.Audio.musicOn === false));
  // the Volume slider itself (shared/daily-mobile/extras.js): drag to 40 %, then back to 80 %
  await ev(p, () => { const r = document.getElementById('setVolume'); r.value = '40'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(100);
  const v40 = await ev(p, () => ({ ls: localStorage.getItem('scr:volume'), label: (document.querySelector('#setVolume').closest('.set') || document.body).textContent }));
  check(G, 'Volume slider → 40 % saved under scr:volume', v40.ls === '0.40', v40);
  check(G, 'Volume slider row shows the percentage', /40\s*%/.test(v40.label) ? true : 'warn', v40.label.trim().slice(0, 60));
  { const box = await p.evaluate(() => { const r = document.getElementById('setVolume').getBoundingClientRect(); return { x: r.left, y: r.top + r.height / 2, w: r.width }; });
    await p.mouse.click(box.x + box.w * 0.8, box.y); await sleep(100);
    const vClick = await ev(p, () => +document.getElementById('setVolume').value);
    check(G, 'clicking the slider track sets the volume (≈ 80 %)', Math.abs(vClick - 80) <= 6, vClick); }
  await ev(p, () => { const r = document.getElementById('setVolume'); r.value = '80'; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true })); });
  await sleep(100);
  await p.click('#setFull + .tog').catch(() => {}); await sleep(300);
  await p.reload(); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  await p.click('#btnSettings'); await sleep(150);
  check(G, 'settings persist across reload', await ev(p, () => !document.getElementById('setSfx').checked && !document.getElementById('setMusic').checked && document.querySelector('#setDifficulty .on').dataset.v === 'hard' && document.getElementById('setVolume').value === '80'));
  check(G, 'full screen is not persisted as a setting', await ev(p, () => !('fullscreen' in JSON.parse(localStorage.getItem('scr:settings') || '{}'))));
  await p.screenshot({ path: OUT + '/settings.png' });
  // corrupt saved settings → defaults, no crash
  await ev(p, () => { localStorage.setItem('scr:settings', '{bad json'); localStorage.setItem('scr:best_easy', 'abc'); });
  await p.reload(); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title').catch(() => {});
  check(G, 'corrupt scr:settings / best → defaults, game still boots', (await mode(p)) === 'title' && (await ev(p, () => SR.Game.settings.difficulty)) === 'easy' && (await ev(p, () => document.getElementById('bestTitle').textContent)) === '0');
  await ev(p, () => { localStorage.setItem('scr:settings', JSON.stringify({ difficulty: 'insane' })); });
  await p.reload(); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  check(G, 'unknown saved difficulty falls back to Easy', (await ev(p, () => SR.Game.settings.difficulty)) === 'easy');
  // ?mute=1 never saved
  await ev(p, () => localStorage.clear());
  await p.goto(GAME + '?mute=1&seed=7'); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  check(G, '?mute=1 mutes audio', await ev(p, () => SR.Audio.muted === true));
  await p.click('#btnSettings'); await p.click('#setSfx + .tog'); await sleep(100);
  const s2 = await ev(p, () => JSON.parse(localStorage.getItem('scr:settings') || '{}'));
  check(G, '?mute=1 is not written into saved settings', s2.muted !== true, s2);
  await p.keyboard.press('Escape');
  await p.keyboard.press('KeyM'); await sleep(100);
  const s3 = await ev(p, () => JSON.parse(localStorage.getItem('scr:settings') || '{}'));
  check(G, 'M with ?mute=1 un-mutes for this session only (nothing saved as muted)', s3.muted !== true && await ev(p, () => SR.Audio.muted === false), s3);
  await p.goto(GAME + '?seed=7'); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  check(G, 'next normal load is not muted', await ev(p, () => SR.Audio.muted === false));
  await p.keyboard.press('KeyM'); await sleep(100);
  check(G, 'M mute is saved (user choice)', await ev(p, () => JSON.parse(localStorage.getItem('scr:settings')).muted === true));
  check(G, 'HUD mute icon shows muted state', await ev(p, () => /M16 9l5 6/.test(document.getElementById('btnMuteHud').innerHTML)));
  await p.keyboard.press('KeyM');
  // ?diff=... is a test flag
  await p.goto(GAME + '?mute=1&seed=7&diff=normal'); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  await p.click('#btnSettings'); await p.click('#setDifficulty [data-v=easy]'); await sleep(100);
  const hl = await ev(p, () => document.querySelector('#setDifficulty .on').dataset.v);
  check(G, 'with ?diff= flag, clicking a difficulty highlights it', hl === 'easy' ? true : 'warn', 'highlight stays on the URL difficulty "' + hl + '" (test flag only)');
  check(G, '?diff= flag is never saved', (await ev(p, () => JSON.parse(localStorage.getItem('scr:settings') || '{}').difficulty)) === 'easy');
  // music toggled on while paused restarts the loop
  await p.goto(GAME + '?seed=7&autostart=1'); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'playing');
  await ev(p, () => SR.Game.pause()); await p.click('#btnPauseSettings'); await sleep(100);
  await p.click('#setMusic + .tog'); await sleep(50); await p.click('#setMusic + .tog'); await sleep(100);
  check(G, 'Music off → on while paused keeps the music loop', await ev(p, () => SR.Audio._musicPlaying && SR.Audio.musicOn));
  const e = await allErrors(p); check(G, 'no console errors (settings)', e.length === 0, e);
  await context.close();
};

// SR.Storage rollback (browser localStorage + the Windows app's native store contract)
groups.storage = async () => {
  const G = 'storage';
  const { page: p, context } = await open('?mute=1&seed=7');
  // localStorage throws (quota): value not kept in memory either
  const r1 = await ev(p, async () => {
    const S = SR.Storage, o = Storage.prototype.setItem;
    Storage.prototype.setItem = function () { throw new DOMException('full', 'QuotaExceededError'); };
    S.cache.k1 = 'old';
    const ok = await S.set('k1', 'new');
    Storage.prototype.setItem = o;
    return { ok, v: S.get('k1') };
  });
  check(G, 'localStorage quota error → set() resolves false and rolls back to the old value', r1.ok === false && r1.v === 'old', r1);
  // native store contract (ffStoreSet / ffStoreDel promises like WebView2 bindings)
  const r2 = await ev(p, async () => {
    const S = SR.Storage, wait = ms => new Promise(r => setTimeout(r, ms));
    S.native = true; S.cache = { a: '0', b: '0', c: '0', d: '0' }; S._seq = {};
    const plan = {};   // key|value → [delay, result]
    window.ffStoreSet = (k, v) => new Promise(res => { const [d, r] = plan[k + '|' + v] || [0, true]; setTimeout(() => res(r), d); });
    window.ffStoreDel = k => Promise.resolve(false);
    const out = {};
    plan['a|1'] = [5, false]; out.a = [await S.set('a', '1'), S.get('a')];                                     // plain failure
    plan['b|1'] = [60, false]; plan['b|2'] = [5, true]; const pb1 = S.set('b', '1'), pb2 = S.set('b', '2');   // old fails after new succeeded
    await Promise.all([pb1, pb2]); out.b = S.get('b');
    plan['c|1'] = [60, false]; plan['c|2'] = [5, false]; await Promise.all([S.set('c', '1'), S.set('c', '2')]); out.c = S.get('c');   // both fail, out of order
    plan['d|1'] = [5, true]; await S.set('d', '1'); out.dOk = S.get('d');
    window.ffStoreSet = () => Promise.reject(new Error('host gone')); out.e = [await S.set('d', '9'), S.get('d')];
    out.del = [await S.del('d'), S.get('d')];
    S.native = false; delete window.ffStoreSet; delete window.ffStoreDel;
    return out;
  });
  check(G, 'native: a failed write rolls back (value never shown as saved)', r2.a[0] === false && r2.a[1] === '0', r2.a);
  check(G, 'native: an older write failing late does not wipe a newer successful one', r2.b === '2', r2.b);
  check(G, 'native: two failed writes finishing out of order end on the last SAVED value', r2.c === '0' ? true : 'warn', { cache: r2.c, expected: '0' });
  check(G, 'native: a rejected binding (host gone) rolls back', r2.e[0] === false && r2.e[1] === '1', r2.e);
  check(G, 'native: a failed delete keeps the value in memory (matches disk after restart)', r2.del[0] === false && r2.del[1] === '1' ? true : 'warn', { del: r2.del });
  // native store boots from ffStoreAll and is used by settings/best
  const ctx2 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx2.addInitScript(() => {
    const disk = { settings: JSON.stringify({ difficulty: 'hard', sfx: false }), best_hard: '777' };
    window.__disk = disk;
    window.ffStoreAll = () => Promise.resolve(Object.assign({}, disk));
    window.ffStoreSet = (k, v) => { disk[k] = v; return Promise.resolve(true); };
    window.ffStoreDel = k => { delete disk[k]; return Promise.resolve(true); };
  });
  const q = await open('?mute=1&seed=7', {}, ctx2);
  check(G, 'app mode: settings + best loaded from the native store', (await ev(q.page, () => SR.Game.settings.difficulty)) === 'hard' && (await ev(q.page, () => document.getElementById('bestTitle').textContent)) === '777');
  check(G, 'app mode: Quit button shown, nothing written to localStorage', await ev(q.page, () => !document.getElementById('btnQuit').classList.contains('hidden') && Object.keys(localStorage).length === 0));
  await ev(q.page, () => SR.Game.setSetting('music', false)); await sleep(50);
  check(G, 'app mode: settings written through ffStoreSet (key without prefix)', await ev(q.page, () => JSON.parse(window.__disk.settings).music === false));
  await q.page.click('#btnSettings'); await sleep(100); await q.page.click('.vol-step[data-d="-1"]'); await sleep(50);
  check(G, 'app mode: extras volume goes to the native store too', await ev(q.page, () => window.__disk.volume === '0.90'), await ev(q.page, () => window.__disk));
  await ctx2.close();
  // ffStoreAll throws → falls back to localStorage
  const ctx3 = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await ctx3.addInitScript(() => { window.ffStoreAll = () => Promise.reject(new Error('x')); window.ffStoreSet = () => Promise.resolve(true); });
  const r = await open('?mute=1&seed=7', {}, ctx3);
  check(G, 'native store failure at boot → localStorage fallback, still boots', (await mode(r.page)) === 'title' && (await ev(r.page, () => SR.Storage.native)) === false);
  await ctx3.close();
  const e = await allErrors(p); check(G, 'no console errors (storage)', e.length === 0, e);
  await context.close();
};

groups.pictures = async () => {
  const G = 'pictures';
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const { page: p } = await open('?mute=1&seed=7', {}, context);
  const img = await makeImages(p);
  const F = (name, mimeType, b64) => ({ name, mimeType, buffer: Buffer.from(b64, 'base64') });
  await p.click('#btnCustomize'); await sleep(200);
  check(G, '6 picture slots', (await ev(p, () => document.querySelectorAll('#slotGrid .slot').length)) === 6);
  // 1 photo → Suki (via the chooser)
  await pickFile(p, 1, F('red.png', 'image/png', img.photoRed));
  let t = await waitToast(p, /saved/i);
  check(G, 'PNG photo for Suki saved', /saved/i.test(t), t);
  let info = await ev(p, () => ({ has: SR.Assets.hasCustom('hero'), shape: localStorage.getItem('scr:shape_hero'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent }));
  check(G, 'photo becomes a Round sticker by default, card says "Your picture"', info.has && info.shape === 'circle' && /Your picture/.test(info.tag), info);
  await p.click('#slotGrid .slot:nth-child(1) [data-shape=fit]'); await sleep(150);
  check(G, 'Whole picture toggle saved', (await ev(p, () => localStorage.getItem('scr:shape_hero'))) === 'fit' && await ev(p, () => document.querySelector('#slotGrid .slot:nth-child(1) [data-shape=fit]').classList.contains('on')));
  await p.click('#slotGrid .slot:nth-child(1) [data-shape=circle]'); await sleep(150);
  check(G, 'Round toggle saved', (await ev(p, () => localStorage.getItem('scr:shape_hero'))) === 'circle');
  // 2 transparent → Cake stays whole (setInputFiles straight into #filePick)
  await setInput(p, 'cake', F('cutout.png', 'image/png', img.transparent));
  t = await waitToast(p, /saved/i);
  info = await ev(p, () => ({ has: SR.Assets.hasCustom('cake'), shape: localStorage.getItem('scr:shape_cake') }));
  check(G, 'transparent PNG for the Cake saved as Whole picture (setInputFiles)', /saved/i.test(t) && info.has && info.shape === 'fit', { t, info });
  check(G, 'file input cleared after a pick (same file can be picked again)', (await ev(p, () => document.getElementById('filePick').value)) === '');
  // 3 huge JPEG → Misty Dawn background
  const t0 = Date.now();
  await setInput(p, 'bg_dawn', F('huge.jpg', 'image/jpeg', img.huge));
  t = await waitToast(p, /saved/i, 20000);
  const dims = await ev(p, () => { const i = SR.Assets.customSrc.bg_dawn; return i ? [i.naturalWidth, i.naturalHeight, (localStorage.getItem('scr:img_bg_dawn') || '').length] : null; });
  check(G, 'huge 6000×4000 JPEG background saved and downscaled (long edge ≤ 1600, < 2.5 MB)', /saved/i.test(t) && dims && Math.max(dims[0], dims[1]) <= 1600 && dims[2] < 2.5e6, { t, dims, ms: Date.now() - t0 });
  check(G, 'huge picture processed in < 8 s', Date.now() - t0 < 8000, Date.now() - t0);
  check(G, 'backgrounds are not given a shape', (await ev(p, () => localStorage.getItem('scr:shape_bg_dawn'))) === null);
  await setInput(p, 'hero', F('huge.jpg', 'image/jpeg', img.huge));
  t = await waitToast(p, /saved/i, 20000);
  const hd = await ev(p, () => { const i = SR.Assets.customSrc.hero; return [i.naturalWidth, i.naturalHeight]; });
  check(G, 'huge JPEG for Suki downscaled to ≤ 512', /saved/i.test(t) && Math.max(...hd) <= 512, hd);
  await setInput(p, 'bg_noon', F('tall.jpg', 'image/jpeg', img.portrait));
  t = await waitToast(p, /saved/i, 10000);
  check(G, 'portrait photo (900×1600) background kept at full size', /saved/i.test(t) && (await ev(p, () => SR.Assets.customSrc.bg_noon.naturalHeight)) === 1600);
  // bad files
  await setInput(p, 'bg_sunset', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
  t = await waitToast(p, /picture file/i);
  check(G, 'non-image file → friendly error toast, slot unchanged', /Please choose a picture file/.test(t) && !(await ev(p, () => SR.Assets.hasCustom('bg_sunset'))), t);
  await setInput(p, 'bg_sunset', { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  t = await waitToast(p, /could not be opened/i);
  check(G, 'broken image file → friendly error toast', /could not be opened/i.test(t) && !(await ev(p, () => SR.Assets.hasCustom('bg_sunset'))), t);
  await setInput(p, 'bg_sunset', { name: 'empty.jpg', mimeType: 'image/jpeg', buffer: Buffer.alloc(0) });
  t = await waitToast(p, /could not be opened/i);
  check(G, '0-byte image file → friendly error toast', /could not be opened/i.test(t), t);
  await setInput(p, 'cake', { name: 'star.svg', mimeType: 'image/svg+xml', buffer: Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><circle cx="32" cy="32" r="28" fill="#f80"/></svg>') });
  t = await waitToast(p, /saved on|could not|Please choose|Not enough/i);
  const svgDims = await ev(p, () => { const i = SR.Assets.customSrc.cake; return i ? [i.naturalWidth, i.naturalHeight] : null; });
  check(G, 'SVG without width/height (viewBox only) gives a usable picture (not 1×1)', /saved/i.test(t) && svgDims && svgDims[0] >= 32 ? true : 'warn', { t, svgDims });
  await setInput(p, 'cake', F('cutout.png', 'image/png', img.transparent)); await waitToast(p, /saved/i);
  // storage full while saving a picture
  await ev(p, () => { window._oset = Storage.prototype.setItem; Storage.prototype.setItem = function (k, v) { if (/img_/.test(k)) throw new DOMException('full', 'QuotaExceededError'); return window._oset.call(this, k, v); }; });
  await setInput(p, 'bg_sunset', F('blue.png', 'image/png', img.photoBlue));
  t = await waitToast(p, /Not enough room/i);
  check(G, 'storage full → "Not enough room" toast, slot stays Original', /Not enough room/.test(t) && !(await ev(p, () => SR.Assets.hasCustom('bg_sunset') || 'img_bg_sunset' in SR.Storage.cache)), t);
  await ev(p, () => { Storage.prototype.setItem = window._oset; });
  await p.screenshot({ path: OUT + '/pictures_screen.png' });
  // background for the night too, then play with custom hero / cake / bg
  await setInput(p, 'bg_night', F('blue.png', 'image/png', img.photoBlue)); await waitToast(p, /saved/i);
  await setInput(p, 'hero', F('red.png', 'image/png', img.photoRed)); await waitToast(p, /saved/i);
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await ev(p, () => {
    window._drawn = {}; const R = SR.Game.renderer, o = R.drawSpr.bind(R), ob = R.background.bind(R);
    R.drawSpr = function (g, key, ...a) { const r = o(g, key, ...a); window._drawn[key] = (window._drawn[key] || 0) + 1; return r; };
    R.background = function (b) { const r = ob(b); if (r && r.custom) window._drawn['bg_custom_' + b] = 1; return r; };
  });
  await p.click('#btnPlay'); await sleep(300); await sandbox(p);
  await ev(p, () => { const w = SR.debug.world; for (let i = 0; i < 8; i++) w.spawn('cake', i % 3 - 1, 4 + i * 1.5, { test: true, variant: i % 3 }); });
  await sleep(1200);
  await p.screenshot({ path: OUT + '/pictures_play_dawn.png' });
  let drawn = await ev(p, () => window._drawn);
  check(G, 'custom Suki drawn during play', (drawn['custom:hero'] || 0) > 10, drawn['custom:hero']);
  check(G, 'custom Cake drawn during play (and in the HUD)', (drawn['custom:cake'] || 0) > 5 && !drawn.cake_0, { c: drawn['custom:cake'], def: drawn.cake_0 });
  check(G, 'custom Misty Dawn background drawn', !!drawn.bg_custom_0, Object.keys(drawn).filter(k => k.startsWith('bg')));
  await ev(p, () => SR.debug.gotoLevel(3)); await sleep(2500);
  await p.screenshot({ path: OUT + '/pictures_play_night.png' });
  drawn = await ev(p, () => window._drawn);
  check(G, 'custom Starry Night background drawn', !!drawn.bg_custom_3);
  const pixel = () => ev(p, () => {
    const R = SR.Game.renderer; let c = null;
    for (const [k, v] of R._spr) if (k.startsWith('custom:hero|')) c = v;
    if (!c) return null;
    const d = c.getContext('2d').getImageData(c.width >> 1, c.height >> 1, 1, 1).data; return [d[0], d[1], d[2]];
  });
  const px1 = await pixel();
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnCustomize'); await sleep(150);
  await setInput(p, 'hero', F('blue.png', 'image/png', img.photoBlue)); await waitToast(p, /saved/i);
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await p.click('#btnPlay'); await sleep(300); await sandbox(p); await sleep(600);
  const px2 = await pixel();
  await p.screenshot({ path: OUT + '/pictures_play_after_change.png' });
  check(G, 'changing Suki\'s picture again shows the NEW picture in play (no stale sprite)', px2 && px2[2] > 150 && px2[0] < 100, { before: px1, after: px2 });
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnCustomize'); await sleep(150);
  await p.click('#slotGrid .slot:nth-child(1) [data-shape=fit]'); await sleep(150);
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await p.click('#btnPlay'); await sleep(300); await sandbox(p); await sleep(500);
  const corner = await ev(p, () => {
    const R = SR.Game.renderer; let c = null;
    for (const [k, v] of R._spr) if (k.startsWith('custom:hero|')) c = v;
    const d = c.getContext('2d').getImageData(2, 2, 1, 1).data; return [d[0], d[1], d[2], d[3]];
  });
  check(G, 'Round → Whole picture change shows in play', corner[3] > 200, { corner });
  check(G, 'title / score-card icon unaffected by custom pictures', (await ev(p, () => document.getElementById('titleIcon').getAttribute('src'))) === 'assets/default/icon.svg');
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnCustomize'); await sleep(150);
  await p.click('#slotGrid .slot:nth-child(2) [data-act=reset]'); await sleep(150);
  check(G, 'Reset one slot', !(await ev(p, () => SR.Assets.hasCustom('cake'))) && (await ev(p, () => localStorage.getItem('scr:img_cake'))) === null && await ev(p, () => SR.Assets.hasCustom('hero')));
  await p.click('#btnResetAll'); await sleep(150);
  check(G, 'Reset all', await ev(p, () => SR.Assets.SLOTS.every(s => !SR.Assets.hasCustom(s.id)) && Object.keys(localStorage).filter(k => k.startsWith('scr:img_') || k.startsWith('scr:shape_')).length === 0));
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await ev(p, () => { window._drawn = {}; });
  await p.click('#btnPlay'); await sleep(1000);
  drawn = await ev(p, () => window._drawn);
  check(G, 'after Reset all, the original art is drawn again', !drawn['custom:hero'] && !drawn['custom:cake'] && !drawn.bg_custom_0 && Object.keys(drawn).some(k => k.startsWith('suki_')), Object.keys(drawn).slice(0, 8));
  await p.goto(GAME + '?mute=1&seed=7'); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  await p.click('#btnCustomize'); await setInput(p, 'hero', F('red.png', 'image/png', img.photoRed)); await waitToast(p, /saved/i);
  await p.reload(); await p.waitForFunction(() => SR.debug && SR.debug.mode === 'title');
  check(G, 'custom picture persists across reload (scr:img_hero)', await ev(p, () => SR.Assets.hasCustom('hero') && !!localStorage.getItem('scr:img_hero')));
  // touch: tapping the preview opens the chooser
  const e = await allErrors(p); check(G, 'no console errors (pictures)', e.filter(x => !/missing image|Failed to load resource/.test(x)).length === 0, e);
  await context.close();
};

const SIZES_ALL = [
  { name: 'iPhone-844x390@3', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { name: 'iPhone-390x844@3', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { name: 'iPad-1024x768@2', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { name: 'iPadPro-1366x1024@2', viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  { name: 'desktop-1280x720', viewport: { width: 1280, height: 720 } },
  { name: 'iPhoneSE-667x375@2', viewport: { width: 667, height: 375 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
];
const SIZES = QUICK ? SIZES_ALL.filter(s => /1280x720|390x844|844x390|667x375/.test(s.name)) : SIZES_ALL;
async function screenFit(p, id) {
  return p.evaluate(id => {
    const vw = innerWidth, vh = innerHeight, out = { overflowX: document.documentElement.scrollWidth > vw + 1 || document.body.scrollWidth > vw + 1, bad: [], scroll: false };
    const scr = document.getElementById(id), panel = scr.querySelector('.panel') || scr.querySelector('.title-wrap');
    if (panel) {
      const r = panel.getBoundingClientRect();
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) out.bad.push('panel ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
      out.scroll = panel.scrollHeight > panel.clientHeight + 2 || panel.scrollWidth > panel.clientWidth + 2;
      if (panel.scrollWidth > panel.clientWidth + 2) out.bad.push('panel scrolls sideways ' + panel.scrollWidth + '>' + panel.clientWidth);
    }
    scr.querySelectorAll('button').forEach(b => {
      if (b.offsetParent === null || b.closest('.hidden')) return;
      const r = b.getBoundingClientRect(); if (r.width === 0) return;
      if (r.left < -1 || r.right > vw + 1 || r.top < -1 || r.bottom > vh + 1) out.bad.push((b.id || b.textContent.trim().slice(0, 18)) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round));
      else {
        const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        if (!h || !b.contains(h)) out.bad.push((b.id || b.textContent.trim().slice(0, 18)) + ' covered by ' + (h && (h.id || h.className)));
      }
      if (r.width < 30 || r.height < 28) out.small = (out.small || []).concat((b.id || b.textContent.trim().slice(0, 14)) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    });
    return out;
  }, id);
}
groups.layout = async () => {
  const G = 'layout';
  for (const S of SIZES) {
    const { page: p, context } = await open('?mute=1&seed=7', S);
    await sleep(600);
    const cv = await ev(p, () => { const c = document.getElementById('game'), r = c.getBoundingClientRect(), R = SR.Game.renderer; return { cw: r.width, ch: r.height, iw: innerWidth, ih: innerHeight, VW: R.VW, VH: R.VH, bs: c.width * c.height, px: R.px }; });
    const fills = Math.abs(cv.cw - cv.iw) < 2 && Math.abs(cv.ch - cv.ih) < 2;
    check(G, `${S.name} canvas fills the screen (no letterbox bars)`, fills ? true : (cv.iw / cv.ih > 1280 / 540 + 0.01 ? 'warn' : false), cv);
    check(G, `${S.name} backing store within the cap (${(cv.bs / 1e6).toFixed(2)} MP)`, cv.bs <= (S.hasTouch ? 3.3e6 : 2.1e6), cv);
    for (const id of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom']) {
      if (id !== 'scrTitle') await ev(p, id => SR.UI.open(id, 'scrTitle'), id);
      await sleep(700);
      const f = await screenFit(p, id);
      const offButtons = f.bad.filter(b => !b.startsWith('panel') && !/covered/.test(b));
      const hard = f.overflowX || f.bad.some(b => b.startsWith('panel') || /covered/.test(b));
      check(G, `${S.name} ${id} fits (no sideways overflow, buttons inside the viewport)`, hard ? false : offButtons.length ? (f.scroll ? 'warn' : false) : true, f);
      if (f.small && S.hasTouch) check(G, `${S.name} ${id} touch targets ≥ 30×28 px`, 'warn', f.small);
      await p.screenshot({ path: OUT + `/layout_${S.name}_${id}.png` });
      if (id !== 'scrTitle') await ev(p, () => SR.UI.back());
    }
    await ev(p, () => SR.debug.startGame()); await sleep(800);
    const hud = await p.evaluate(() => ['btnPause', 'btnMuteHud'].map(id => {
      const b = document.getElementById(id), r = b.getBoundingClientRect(), c = document.getElementById('game').getBoundingClientRect();
      const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      return { id, inView: r.left >= 0 && r.top >= 0 && r.right <= innerWidth && r.bottom <= innerHeight, onCanvas: r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1, clickable: !!h && b.contains(h), w: Math.round(r.width) };
    }));
    check(G, `${S.name} HUD buttons visible, on the canvas and clickable`, hud.every(h => h.inView && h.onCanvas && h.clickable && h.w >= 30), hud);
    // canvas HUD pills (hearts, cakes, level bar) must not sit under the DOM buttons
    const ov = await ev(p, () => {
      const R = SR.Game.renderer, c = document.getElementById('game').getBoundingClientRect(), I = R.ins, w = SR.debug.world;
      const toL = r => ({ x0: (r.left - c.left) / c.width * R.VW, y0: (r.top - c.top) / c.height * R.VH, x1: (r.right - c.left) / c.width * R.VW, y1: (r.bottom - c.top) / c.height * R.VH });
      const btns = ['btnPause', 'btnMuteHud'].map(id => toL(document.getElementById(id).getBoundingClientRect()));
      const x0 = I.left + 12, y0 = I.top + 10, bw = Math.min(250, R.VW * (R.portrait ? 0.5 : 0.3));
      const bx = R.portrait ? R.VW - I.right - 12 - bw - 8 : R.VW / 2 - bw / 2, by = R._biomePill ? R._biomePill.y0 + 4 : (R.portrait ? y0 + 64 : y0 + 4);   // the renderer's real pill (it moves under the button row)
      const pills = [{ n: 'hearts', x0, y0, x1: x0 + (w.maxHearts) * 30 + 14, y1: y0 + 38 }, { n: 'cakes', x0, y0: y0 + 46, x1: x0 + 196, y1: y0 + 84 }, { n: 'level', x0: bx - 8, y0: by - 4, x1: bx + bw + 8, y1: by + 34 }];
      const hits = [];
      for (const pl of pills) for (const b of btns) if (pl.x0 < b.x1 && pl.x1 > b.x0 && pl.y0 < b.y1 && pl.y1 > b.y0) hits.push(pl.n + ' ∩ button (' + Math.round(Math.min(pl.y1, b.y1) - Math.max(pl.y0, b.y0)) + ' px)');
      for (let i = 0; i < pills.length; i++) for (let j = i + 1; j < pills.length; j++) { const a = pills[i], b = pills[j]; if (a.x0 < b.x1 && a.x1 > b.x0 && a.y0 < b.y1 && a.y1 > b.y0) hits.push(a.n + ' ∩ ' + b.n); }
      return { hits, btns: btns.map(b => [Math.round(b.x0), Math.round(b.y0), Math.round(b.x1), Math.round(b.y1)]), pills };
    });
    check(G, `${S.name} canvas HUD pills do not overlap each other or the Pause/Sound buttons`, ov.hits.length === 0, ov.hits.concat([JSON.stringify(ov.btns)]));
    await p.screenshot({ path: OUT + `/layout_${S.name}_play.png` });
    // Suki at the jump apex in an edge lane stays on screen, at night too
    await ev(p, () => SR.debug.gotoLevel(3)); await sleep(300);
    const ap = await ev(p, () => { const R = SR.Game.renderer, A = SR.World.jumpProfile(1).apex, out = []; for (const x of [-1, 1]) { const pr = R.proj(x, A, 0, 0.35 * x); out.push({ top: pr.sy - 0.95 * pr.u * 120 / 128, left: pr.sx - 0.5 * 0.95 * pr.u, right: pr.sx + 0.5 * 0.95 * pr.u }); } return { out, VW: R.VW }; });
    check(G, `${S.name} Suki at the jump apex in the edge lanes stays on screen`, ap.out.every(o => o.top > 0 && o.left > 0 && o.right < ap.VW), ap);
    // the Lantern pill/banner/hint at night: HUD still clear of the buttons
    const ov3 = await ev(p, () => { const R = SR.Game.renderer, c = document.getElementById('game').getBoundingClientRect(), b = R._biomePill; return ['btnPause', 'btnMuteHud'].map(id => { const r = document.getElementById(id).getBoundingClientRect(), x0 = (r.left - c.left) / c.width * R.VW, y0 = (r.top - c.top) / c.height * R.VH, x1 = (r.right - c.left) / c.width * R.VW, y1 = (r.bottom - c.top) / c.height * R.VH; return b && b.x0 < x1 && b.x1 > x0 && b.y0 < y1 && b.y1 > y0 ? id : null; }).filter(Boolean); });
    check(G, `${S.name} night: level pill clear of the Pause/Sound buttons`, ov3.length === 0, ov3);
    await ev(p, () => SR.Game.pause()); await sleep(700);
    let f = await screenFit(p, 'scrPause');
    check(G, `${S.name} pause screen fits`, !f.overflowX && f.bad.length === 0 ? true : (f.scroll && !f.overflowX ? 'warn' : false), f);
    await p.screenshot({ path: OUT + `/layout_${S.name}_pause.png` });
    await ev(p, () => SR.Game.resume());
    await sandbox(p); await forceGameOver(p); await sleep(1000);
    f = await screenFit(p, 'scrOver');
    check(G, `${S.name} game over screen fits`, !f.overflowX && f.bad.length === 0 ? true : (f.scroll && !f.overflowX ? 'warn' : false), f);
    await p.screenshot({ path: OUT + `/layout_${S.name}_over.png` });
    const e = await allErrors(p); check(G, `${S.name} no console errors`, e.length === 0, e);
    await context.close();
  }
  // live resize / rotation without reload
  const { page: p, context } = await open('?mute=1&seed=7&autostart=1', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  await sandbox(p); await sleep(300);
  await p.setViewportSize({ width: 844, height: 390 }); await sleep(500);
  const r = await ev(p, () => { const R = SR.Game.renderer, c = document.getElementById('game').getBoundingClientRect(); return { VW: R.VW, VH: R.VH, cw: c.width, ch: c.height, iw: innerWidth, ih: innerHeight }; });
  check(G, 'rotate portrait → landscape relayouts the canvas', r.VW > r.VH && Math.abs(r.cw - r.iw) < 2 && Math.abs(r.ch - r.ih) < 2, r);
  const box = await canvasBox(p); await setLane(p, 0);
  await p.touchscreen.tap(box.x + box.w * 0.9, box.y + box.h * 0.6); await sleep(300);
  check(G, 'after rotation, tap zones follow the new size', (await st(p)).hero.lane === 1);
  check(G, 'rotation keeps the run going (no pause / reset)', (await mode(p)) === 'playing' && (await st(p)).dist > 5);
  await p.screenshot({ path: OUT + '/layout_rotated.png' });
  await context.close();
};

groups.soak = async () => {
  const G = 'soak';
  const { page: p, context } = await open('?mute=1&seed=5&autostart=1&autorestart=1&bot=1&skill=0.8&diff=normal&speed=16');
  await spyEvents(p);
  let maxObj = 0, maxPart = 0, maxFx = 0, maxLevel = 0, maxTexts = 0, maxFly = 0;
  const lightSeen = {}, lightBad = [];
  const t0 = Date.now(), DUR = QUICK ? 35000 : 75000;
  let shot = 0;
  while (Date.now() - t0 < DUR) {
    await sleep(1000);
    const s = await ev(p, () => { const s = SR.debug.getState(), R = SR.Game.renderer; s.texts = R.texts.length; s.flyers = R.flyers.length; s.cache = SR.Assets._cache.size; s.spr = R._spr.size; s.bg = R._bg.size; return s; });
    maxObj = Math.max(maxObj, s.objects); maxPart = Math.max(maxPart, s.particles); maxFx = Math.max(maxFx, s.fx); maxTexts = Math.max(maxTexts, s.texts); maxFly = Math.max(maxFly, s.flyers);
    maxLevel = Math.max(maxLevel, s.level);
    { const T = TOD[s.zone], lo = Math.min(...T.light, ...(TOD[(s.zone + 3) % 4].light)) - 0.01, hi = Math.max(...T.light, ...(TOD[(s.zone + 3) % 4].light)) + 0.01;
      lightSeen[s.zone] = (lightSeen[s.zone] || 0) + 1;
      if (s.phase === 'play' && (s.light < lo || s.light > hi || s.vis < 17.9 || s.vis > 36.1 || s.lantern < 0 || s.lantern > 1)) lightBad.push({ zone: s.zone, light: s.light, vis: s.vis, lantern: s.lantern }); }
    if (Date.now() - t0 > shot * 15000) { await p.screenshot({ path: OUT + `/soak_${shot}.png` }); shot++; }
    p._last = s;
  }
  const stats = await ev(p, () => SR.debug.stats);
  const lv = await events(p, 'levelUp'), lan = await events(p, 'lantern');
  const s = p._last;
  console.log('   soak:', JSON.stringify({ games: stats.games, scores: stats.scores, levels: stats.levels, maxLevel, levelUps: lv.length, lantern: lan.map(l => l.on), maxObj, maxPart, maxFx, maxTexts, maxFly, cache: s.cache, spr: s.spr, bg: s.bg, lightSeen }));
  check(G, 'at least one full day (4 levels) reached in the long run', maxLevel >= 4, { levelUps: lv.length, maxLevel });
  check(G, 'every levelUp keeps gk 1 (no gravity twist left)', lv.every(l => l.gk === 1), lv.slice(0, 6).map(l => [l.zone, l.gk]));
  check(G, 'lantern events alternate on/off and match the level reached', lan.length >= 2 && lan.every((l, i) => !i || l.on !== lan[i - 1].on || stats.games > 0), lan.map(l => l.on));
  check(G, 'light / vis / lantern sampled per level stay inside each level\'s range', lightBad.length === 0, lightBad.slice(0, 5));
  check(G, 'objects bounded (≤ 40)', maxObj <= 40, maxObj);
  check(G, 'weather particles bounded (< 160)', maxPart < 160, maxPart);
  check(G, 'renderer fx/texts/flyers bounded', maxFx < 400 && maxTexts < 60 && maxFly < 60, { maxFx, maxTexts, maxFly });
  check(G, 'sprite / background caches bounded', s.cache < 600 && s.spr < 600 && s.bg < 12, { cache: s.cache, spr: s.spr, bg: s.bg });
  check(G, 'autorestart exercised (≥ 1 game over → new game)', stats.games >= 1 ? true : 'warn', stats.games === 0 ? 'bot never died (skill 0.8) — covered by the Hard run below' : stats.games);
  check(G, 'still playing at the end', ['playing', 'over'].includes(await mode(p)));
  const e = await allErrors(p); check(G, 'no errors during the long bot run (×16)', e.length === 0 && stats.errors.length === 0, e);
  await context.close();
  const q = await open('?mute=1&seed=9&autostart=1&autorestart=1&bot=1&skill=0.1&diff=hard&speed=16');
  await sleep(QUICK ? 12000 : 30000);
  const qs = await ev(q.page, () => SR.debug.stats);
  check(G, 'autorestart (Hard, skill 0.1, speed 16): several games, no errors', qs.games >= 2 && qs.errors.length === 0 && q.page.errs.length === 0, { games: qs.games, scores: qs.scores, errors: qs.errors.concat(q.page.errs) });
  const best = await ev(q.page, () => localStorage.getItem('scr:best_hard'));
  check(G, 'best_hard saved from the bot games = max score', best === String(Math.max(...qs.scores, 0)), { best, scores: qs.scores });
  await q.context.close();
};

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
  for (const [name, fn] of Object.entries(groups)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    console.log(`\n=== ${name} ===`);
    const t0 = Date.now();
    try { await fn(); } catch (err) { check(name, 'group ran to the end', false, String(err && err.stack || err).split('\n').slice(0, 4).join(' | ')); }
    console.log(`   (${((Date.now() - t0) / 1000).toFixed(1)} s)`);
  }
  await browser.close();
  const n = k => results.filter(r => r.st === k).length;
  console.log(`\nSUMMARY: ${n('PASS')} PASS, ${n('FAIL')} FAIL, ${n('WARN')} WARN`);
  const byGroup = {};
  for (const r of results) { const g = r.group.replace(/-touch$/, ''); byGroup[g] = byGroup[g] || { PASS: 0, FAIL: 0, WARN: 0 }; byGroup[g][r.st]++; }
  console.log(JSON.stringify(byGroup));
  fs.writeFileSync(OUT + '/results.json', JSON.stringify(results, null, 1));
  process.exit(n('FAIL') ? 1 : 0);
})();
