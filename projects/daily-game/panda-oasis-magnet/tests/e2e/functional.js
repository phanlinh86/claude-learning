// Functional QA suite for Dango's Lucky Oasis (report-only: never edits game/).
// Covers boot, every menu, every input method (mouse hold-to-fly, touch, WASD/arrows, Esc/P, M), coin scoring/combo,
// the MAGNET (the twist), melon, pinch/hearts/game over, chapter changes (names + page turn), pause rules,
// settings + best-score persistence (pom: prefix), Change Pictures, the Score Card, layout on iPhone/iPad sizes
// (hasTouch/isMobile, DPR 2–3), focus/double-trigger bugs and a long bot run at speed 16.
// Usage: node tests/e2e/functional.js [outDir] [--only=group,group] [--bot-seconds=60]
// Prints PASS/FAIL per check, exits 1 on any failure. Serves game/ itself on a free port.
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..', '..', 'game');
const args = process.argv.slice(2);
const OUT = args.find(a => !a.startsWith('--')) || path.join(__dirname, '..', 'out', 'functional');
const ONLY = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const BOT_SECONDS = +((args.find(a => a.startsWith('--bot-seconds=')) || '').slice(14)) || 60;
fs.mkdirSync(OUT, { recursive: true });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
});

let pass = 0, fails = 0;
const failed = [];
const check = (ok, name, extra) => {
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : ''));
  if (ok) pass++; else { fails++; failed.push(name + (extra ? '  ' + extra : '')); }
  return ok;
};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const CH = ['The Palm Spring', 'The Rug Bazaar', 'The Windy Dunes', 'The Starlit Well'];

// In-page helpers (installed before the game scripts run; they only read POM lazily).
const HELPERS = () => {
  window.__qa = {
    w: () => POM.debug.world,
    // a resting coin on the ground at Dango + (dx, dy) (default: on his ground point → caught next sub-step)
    coin(dx = 0, dy = 0, kind = 0, w) {
      w = w || POM.debug.world; const T = w.dango, x = T.x + dx, y = T.y + dy;
      const n = { id: ++w._nid, kind, x, y, z: 0, vx: 0, vy: 0, vz: 0, prevX: x, prevY: y, prevZ: 0, state: 'ground', age: 0, life: 30, src: 'pop',
        spin: 0, prevSpin: 0, _sv: 10, wob: 0, bounces: 0, landX: x, landY: y, _gt: 1 };
      w.coins.push(n); return n;
    },
    // a chasing tumble right on top of Dango → pinch on the next sub-step
    tumbleOnDango(w) {
      w = w || POM.debug.world;
      const k = w._spawnTumble(); w._tumblesLeft++;
      k.state = 'chase'; k.stateT = 0; k._modeT = 99; k.x = k.prevX = w.dango.x + 2; k.y = k.prevY = w.dango.y; k.vx = k.vy = 0; k.z = k.prevZ = 0;
      return k;
    },
    calm(w) {   // no spawns, no tumbles: a quiet world for rule checks
      w = w || POM.debug.world;
      w.tumbles = []; w._tumblesLeft = 0; w._popTimer = 1e9; w.maker.next = 1e9; w.maker.rumbleT = 0; w._melonT = 1e9; w.coins = []; w.melon = null;
    },
    forceOver() {
      const w = POM.debug.world; w.hearts = 1; w.invulnT = 0; if (w.dango.state === 'hurt') w.dango.state = 'idle';
      __qa.tumbleOnDango(w);
    },
    visibleScreens() { return [...document.querySelectorAll('.screen')].filter(s => !s.classList.contains('hidden') && getComputedStyle(s).display !== 'none').map(s => s.id); },
    wrapStart() {
      const G = POM.Game; if (G.__wrapped) { G.__starts = 0; return; }
      const o = G.startGame; G.__starts = 0; G.__wrapped = true;
      G.startGame = function () { G.__starts++; return o.apply(this, arguments); };
    },
    // the HUD layout the renderer uses (logical px)
    // (the HUD is drawn k× bigger about (left, top) on an upright phone; `right` is in that scaled space)
    hudGeo() {
      const R = POM.Game.renderer;
      if (R.hudLayout) return R.hudLayout(POM.debug.world);
      const sf = R.safe || { l: 0, r: 0, t: 0 };
      const top = (R.portrait ? -R.oy + sf.t : Math.max(-R.oy + sf.t, -64)) + 8, left = Math.max(12, -R.ox + sf.l + 12);
      const right = Math.min(960 + R.ox - sf.r - 12, R.hudRight != null ? R.hudRight : 850);
      return { top, left, right, k: 1 };
    },
    // pixels of the magnet meter (under the score pill), stored under a name; diff(a, b) = mean abs channel difference
    _sig: {},
    meterSig(name) {
      const R = POM.Game.renderer, H = __qa.hudGeo(), p = R.px, g = R.c.getContext('2d');
      const k = H.k || 1, x0 = Math.round((H.left + 28 * k + R.ox) * p), y0 = Math.round((H.top + 52 * k + R.oy) * p), w = Math.round(132 * k * p), h = Math.round(22 * k * p);
      __qa._sig[name] = g.getImageData(x0, y0, w, h).data; return w * h;
    },
    diff(a, b) { const A = __qa._sig[a], B = __qa._sig[b]; let s = 0; for (let i = 0; i < A.length; i++) s += Math.abs(A[i] - B[i]); return s / A.length; },
    // record page-turn frames (renderer.vis) every animation frame
    watchTurn() {
      window.__turn = [];
      const f = () => { const V = POM.Game.renderer.vis; if (V.prev >= 0) __turn.push({ prev: V.prev, cur: V.cur, k: +V.k.toFixed(3) }); if (__turn.length < 5000) requestAnimationFrame(f); };
      requestAnimationFrame(f);
    }
  };
};

async function openPage(browser, opts, query, label) {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts || {}));
  await ctx.addInitScript(HELPERS);
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push((label || '') + ' console: ' + m.text()); });
  p.on('pageerror', e => errs.push((label || '') + ' pageerror: ' + e));
  p.on('requestfailed', r => { if (!/^blob:/.test(r.url())) errs.push((label || '') + ' request failed ' + r.url()); });
  p.on('response', r => { if (r.status() >= 400) errs.push((label || '') + ' HTTP ' + r.status() + ' ' + r.url()); });
  p.errs = errs; p.ctxRef = ctx;
  if (query != null) await gotoGame(p, query);
  return p;
}
let BASE = '';
async function gotoGame(p, query, mode) {
  await p.goto(BASE + (query || ''));
  await p.waitForFunction(m => window.POM && POM.debug && POM.debug.mode === m, mode || (/autostart=1|bot=1/.test(query || '') ? 'playing' : 'title'), { timeout: 15000 });
}
const waitPhase = (p, ph, t) => p.waitForFunction(x => POM.debug.world && POM.debug.world.phase === x, ph, { timeout: t || 15000 });
const waitMode = (p, m, t) => p.waitForFunction(x => POM.debug.mode === x, m, { timeout: t || 15000 });
const ev = (p, fn, a) => p.evaluate(fn, a);
// wait for N seconds of GAME time (robust on a loaded machine where real-time sleeps drift)
async function holdGame(p, secs) {
  const t0 = await ev(p, () => POM.debug.world.t);
  await p.waitForFunction(a => POM.debug.world.t >= a, t0 + secs, { timeout: 20000, polling: 'raf' });
}
async function toScreen(p, lx, ly) {
  const box = await p.locator('#game').boundingBox();
  const R = await ev(p, () => ({ s: POM.Game.renderer.cssScale, ox: POM.Game.renderer.ox, oy: POM.Game.renderer.oy }));
  return [box.x + (lx + R.ox) * R.s, box.y + (ly + R.oy) * R.s];
}
async function startManual(p) {
  await p.click('#btnPlay');
  await waitPhase(p, 'playing');
  await ev(p, () => __qa.calm());
}
async function closePage(p) { await p.ctxRef.close(); }
const want = g => !ONLY.length || ONLY.includes(g);
const allErrors = [];

// ============================================================================================
async function testBootAndMenus(b) {
  const p = await openPage(b, null, '?mute=1&seed=7', 'boot');
  await sleep(2500);
  await p.screenshot({ path: path.join(OUT, 'boot_title.png') });
  check(await p.isVisible('#scrTitle'), 'boot: title screen visible');
  check((await ev(p, () => __qa.visibleScreens())).join() === 'scrTitle', 'boot: exactly one screen visible on the title');
  check(await ev(p, () => document.title) === "Dango's Lucky Oasis", 'boot: page title is the game name');
  check(await ev(p, () => POM.debug.world.t > 1 && !!POM.debug.world.dango && !!POM.debug.world.magnet && 'toMagnet' in POM.debug.world), 'boot: attract demo runs behind the title (magnet world)');
  check(await ev(p, () => !('bubble' in POM.debug.world) && !('toShield' in POM.debug.world) && POM.CONFIG.shieldEvery === undefined), 'boot: the old shield is gone from the world');
  check(await ev(p, () => POM.debug.stats.errors.length === 0), 'boot: no frame errors');
  check(p.errs.length === 0, 'boot: zero console errors / failed requests', p.errs.slice(0, 3).join(' | '));
  // How to Play talks about the magnet (not the bee's bubble)
  const how = await ev(p, () => document.getElementById('scrHow').textContent);
  check(/magnet/i.test(how) && /12th/.test(how) && !/bubble|shield|bee\b/i.test(how), 'menu: How to Play explains the magnet (12th coin)');

  // title sub-menus: open with click, close with the back button and with Escape
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await p.click(btn); await sleep(300);
    check((await ev(p, () => __qa.visibleScreens())).join() === scr, 'menu: ' + btn + ' opens only #' + scr);
    await p.click('#' + scr + ' .btn-back'); await sleep(250);
    check(await p.isVisible('#scrTitle') && !(await p.isVisible('#' + scr)), 'menu: #' + scr + ' back button returns to title');
    await p.click(btn); await sleep(300);
    await p.keyboard.press('Escape'); await sleep(250);
    check(await p.isVisible('#scrTitle'), 'menu: Escape closes #' + scr);
  }
  check(await ev(p, () => document.querySelector('#setVolume') !== null), 'menu: Settings has the Volume slider (extras.js)');

  // pause menu
  await startManual(p);
  check(await ev(p, () => POM.debug.mode === 'playing' && !document.getElementById('hud').classList.contains('hidden')), 'menu: Play starts a game with the HUD shown');
  await p.click('#btnPause'); await sleep(250);
  check(await ev(p, () => POM.debug.mode === 'paused') && await p.isVisible('#scrPause'), 'pause: HUD pause button opens the pause screen');
  const t0 = await ev(p, () => POM.debug.world.t); await sleep(400);
  check(await ev(p, () => POM.debug.world.t) === t0, 'pause: the world is frozen while paused');
  await p.click('#btnResume'); await sleep(250);
  check(await ev(p, () => POM.debug.mode === 'playing') && !(await p.isVisible('#scrPause')), 'pause: Resume continues');
  await sleep(200);
  check(await ev(p, () => POM.debug.world.t) > t0, 'pause: world runs again after Resume');
  await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => POM.debug.mode === 'paused'), 'pause: Esc pauses');
  await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => POM.debug.mode === 'playing'), 'pause: Esc on the pause screen resumes');
  await p.keyboard.press('KeyP'); await sleep(200);
  check(await ev(p, () => POM.debug.mode === 'paused'), 'pause: P pauses');
  await p.keyboard.press('KeyP'); await sleep(200);
  check(await ev(p, () => POM.debug.mode === 'playing'), 'pause: P on the pause screen resumes');
  await p.keyboard.press('KeyP'); await sleep(200);
  // Restart
  await ev(p, () => { POM.debug.world.score = 777; POM.debug.world.toMagnet = 7; });
  await p.click('#btnRestart'); await sleep(300);
  check(await ev(p, () => POM.debug.mode === 'playing' && POM.debug.world.score === 0 && POM.debug.world.toMagnet === 0 && POM.debug.world.t < 1.5), 'pause: Restart starts a fresh run (score and magnet count reset)');
  // Settings from pause → back returns to pause
  await waitPhase(p, 'playing');
  await p.click('#btnPause'); await sleep(250);
  await p.click('#btnPauseSettings'); await sleep(250);
  check((await ev(p, () => __qa.visibleScreens())).join() === 'scrSettings', 'pause: Settings opens from pause');
  await p.click('#scrSettings .btn-back'); await sleep(250);
  check(await p.isVisible('#scrPause') && await ev(p, () => POM.debug.mode === 'paused'), 'pause: Settings Done returns to the pause screen (still paused)');
  await p.click('#btnPauseSettings'); await sleep(250);
  await p.keyboard.press('Escape'); await sleep(200);
  check(await p.isVisible('#scrPause') && await ev(p, () => POM.debug.mode === 'paused'), 'pause: Esc in Settings (from pause) goes back to the pause screen');
  await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => POM.debug.mode === 'playing'), 'pause: Esc resumes after visiting Settings');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.click('#btnPauseMenu'); await sleep(300);
  check(await ev(p, () => POM.debug.mode === 'title') && await p.isVisible('#scrTitle') && await ev(p, () => document.getElementById('hud').classList.contains('hidden')), 'pause: Main Menu returns to the title, HUD hidden');

  // game over: Play Again / Menu, and the 0.7 s restart lock
  await startManual(p);
  await ev(p, () => {
    const G = POM.Game, o = G.gameOver; window.__lock = null;
    G.gameOver = function () {
      const r = o.apply(this, arguments); G.gameOver = o;
      setTimeout(() => {
        const dt = performance.now() - G.overAt;
        document.getElementById('btnAgain').click(); const m1 = G.mode;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Enter', key: 'Enter' })); const m2 = G.mode;
        document.getElementById('btnOverMenu').click(); const m3 = G.mode;
        window.__lock = { dt, m1, m2, m3 };
      }, 100);
      return r;
    };
    __qa.forceOver();
  });
  await p.waitForFunction(() => window.__lock, null, { timeout: 15000 });
  const lk = await ev(p, () => window.__lock);
  check(lk.m1 === 'over', 'over: Play Again is ignored during the 0.7 s lock', 'clicked ' + lk.dt.toFixed(0) + ' ms after game over');
  check(lk.m2 === 'over', 'over: Enter is ignored during the 0.7 s lock');
  check(lk.m3 === 'over', 'over: Menu is ignored during the 0.7 s lock');
  await p.screenshot({ path: path.join(OUT, 'over.png') });
  check((await ev(p, () => __qa.visibleScreens())).join() === 'scrOver', 'over: only the game-over screen is visible');
  check(await ev(p, () => document.getElementById('hud').classList.contains('hidden')), 'over: HUD buttons hidden on game over');
  check(await ev(p, () => /Magnets:/.test(document.getElementById('overStats').textContent) && /Reached: The Palm Spring/.test(document.getElementById('overStats').textContent)), 'over: stats show Magnets and the chapter reached');
  await sleep(800);
  await p.click('#btnAgain'); await sleep(300);
  check(await ev(p, () => POM.debug.mode === 'playing' && POM.debug.world.score === 0), 'over: Play Again starts a new run after the lock');
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => __qa.forceOver());
  await waitMode(p, 'over');
  await sleep(800);
  await p.click('#btnOverMenu'); await sleep(300);
  check(await ev(p, () => POM.debug.mode === 'title') && await p.isVisible('#scrTitle'), 'over: Menu returns to the title');
  check(await ev(p, () => POM.debug.stats.errors.length === 0), 'menus: no frame errors');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
async function testInput(b) {
  const p = await openPage(b, null, '?mute=1&seed=11', 'input');
  await startManual(p);
  const dango = () => ev(p, () => ({ x: POM.debug.world.dango.x, y: POM.debug.world.dango.y, vx: POM.debug.world.dango.vx, vy: POM.debug.world.dango.vy, target: POM.debug.world.target, axis: POM.debug.world.axis }));
  // mouse hold
  let s = await dango();
  let [mx, my] = await toScreen(p, s.x + 280, s.y - 40);
  await p.mouse.move(mx, my); await p.mouse.down();
  await sleep(100);
  let a = await dango();
  check(a.target && Math.abs(a.target.x - (s.x + 280)) < 3 && Math.abs(a.target.y - (s.y - 40 + 20)) < 3, 'input: mouse down sets the fly target (mouse points at the panda: +20 px)', a.target && (a.target.x.toFixed(1) + ',' + a.target.y.toFixed(1)));
  await holdGame(p, 0.6);
  a = await dango();
  check(a.x > s.x + 80, 'input: holding the mouse flies Dango towards it', s.x.toFixed(0) + ' -> ' + a.x.toFixed(0));
  [mx, my] = await toScreen(p, a.x - 250, a.y - 60);
  await p.mouse.move(mx, my, { steps: 4 }); await sleep(80);
  const d = await dango();
  check(d.target && d.target.x < a.x - 200, 'input: dragging the mouse updates the target', d.target && d.target.x.toFixed(0));
  await holdGame(p, 0.5);
  const d2 = await dango();
  check(d2.x < d.x - 40, 'input: Dango turns and follows the dragged target', d.x.toFixed(0) + ' -> ' + d2.x.toFixed(0));
  await p.mouse.up(); await sleep(50);
  const u = await dango();
  check(u.target === null, 'input: mouse release clears the target');
  await holdGame(p, 0.45);
  const u2 = await dango(); await holdGame(p, 0.2); const u3 = await dango();
  check(Math.hypot(u3.x - u2.x, u3.y - u2.y) < 1 && Math.hypot(u3.vx, u3.vy) < 1, 'input: the carpet glides to a stop after release', 'moved ' + Math.hypot(u3.x - u2.x, u3.y - u2.y).toFixed(2));
  // right mouse button never flies
  [mx, my] = await toScreen(p, 300, 300);
  await p.mouse.move(mx, my); await p.mouse.down({ button: 'right' }); await sleep(80);
  check(await ev(p, () => POM.debug.world.target === null), 'input: right mouse button does not set a target');
  await p.mouse.up({ button: 'right' });
  // arrow keys + WASD
  for (const [key, ax, ay] of [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowUp', 0, -1], ['ArrowDown', 0, 1], ['KeyD', 1, 0], ['KeyA', -1, 0], ['KeyW', 0, -1], ['KeyS', 0, 1]]) {
    await ev(p, () => { const w = POM.debug.world; w.dango.x = w.dango.prevX = 640; w.dango.y = w.dango.prevY = 430; w.dango.vx = w.dango.vy = 0; });
    await p.keyboard.down(key); await holdGame(p, 0.26);
    const k = await dango();
    await p.keyboard.up(key); await sleep(30);
    const k2 = await dango();
    const moved = (k.x - 640) * ax + (k.y - 430) * ay;
    check(k.axis.x === ax && k.axis.y === ay && moved > 25 && k2.axis.x === 0 && k2.axis.y === 0, 'input: key ' + key + ' flies Dango and stops on release', 'moved ' + moved.toFixed(0));
  }
  // diagonal
  await ev(p, () => { const w = POM.debug.world; w.dango.x = w.dango.prevX = 400; w.dango.y = w.dango.prevY = 460; w.dango.vx = w.dango.vy = 0; });
  await p.keyboard.down('ArrowUp'); await p.keyboard.down('ArrowRight'); await holdGame(p, 0.35);
  const dg = await dango();
  const sp = Math.hypot(dg.vx, dg.vy), max = await ev(p, () => POM.debug.world.diff.speed);
  check(Math.abs(dg.axis.x - Math.SQRT1_2) < 1e-3 && Math.abs(dg.axis.y + Math.SQRT1_2) < 1e-3, 'input: diagonal keys give a normalised axis', JSON.stringify(dg.axis));
  check(dg.x > 420 && dg.y < 440 && sp <= max + 1, 'input: diagonal flies up-right, not faster than straight', 'speed ' + sp.toFixed(0) + ' / ' + max);
  // keyboard wins over a held mouse target
  // window blur clears keys and pauses
  await ev(p, () => window.dispatchEvent(new Event('blur')));
  await sleep(100);
  const bl = await ev(p, () => ({ mode: POM.debug.mode, axis: POM.debug.world.axis }));
  check(bl.mode === 'paused', 'input: window blur pauses the game');
  check(bl.axis.x === 0 && bl.axis.y === 0, 'input: window blur releases held keys');
  await p.click('#btnResume'); await sleep(300);
  const afterRes = await dango(); await holdGame(p, 0.25); const afterRes2 = await dango();
  check(Math.hypot(afterRes2.x - afterRes.x, afterRes2.y - afterRes.y) < 1, 'input: no "stuck key" flying after blur + resume');
  await p.keyboard.up('ArrowUp'); await p.keyboard.up('ArrowRight');
  // visibilitychange
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  check(await ev(p, () => POM.debug.mode === 'paused'), 'input: visibilitychange (hidden) pauses the game');
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  check(await ev(p, () => POM.debug.mode === 'paused'), 'input: becoming visible again stays paused (child resumes)');
  await p.click('#btnResume'); await sleep(200);
  // M toggles sound in play
  const m0 = await ev(p, () => POM.Game.settings.muted || POM.Game.urlMute);
  await p.keyboard.press('KeyM'); await sleep(100);
  const m1 = await ev(p, () => POM.Game.settings.muted || POM.Game.urlMute);
  await p.keyboard.press('KeyM'); await sleep(100);
  const m2 = await ev(p, () => POM.Game.settings.muted || POM.Game.urlMute);
  check(m0 === true && m1 === false && m2 === true && await ev(p, () => POM.debug.mode === 'playing'), 'input: M toggles the sound during play (no pause)', [m0, m1, m2].join('→'));
  await p.keyboard.press('KeyM'); await sleep(100);   // leave it on
  await p.keyboard.press('KeyM'); await sleep(100);
  // HUD buttons never move Dango (mouse)
  await ev(p, () => POM.debug.world.clearTarget());
  const pb = await p.locator('#btnPause').boundingBox();
  await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await p.mouse.down(); await sleep(80);
  check(await ev(p, () => POM.debug.world.target === null), 'input: pointerdown on #btnPause does not set a fly target (mouse)');
  await p.mouse.up(); await sleep(200);
  check(await ev(p, () => POM.debug.mode === 'paused'), 'input: clicking #btnPause pauses');
  await p.click('#btnResume'); await sleep(200);
  const mb = await p.locator('#btnMuteHud').boundingBox();
  const mutedBefore = await ev(p, () => POM.Game.settings.muted || POM.Game.urlMute);
  await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await p.mouse.down(); await sleep(80);
  check(await ev(p, () => POM.debug.world.target === null), 'input: pointerdown on #btnMuteHud does not set a fly target');
  await p.mouse.up(); await sleep(100);
  check(await ev(p, () => POM.Game.settings.muted || POM.Game.urlMute) === !mutedBefore, 'input: HUD sound button toggles the sound');
  await p.click('#btnMuteHud'); await sleep(100);
  // Enter / Space during play do nothing
  await ev(p, () => __qa.wrapStart());
  await p.keyboard.press('Enter'); await p.keyboard.press('Space'); await sleep(200);
  check(await ev(p, () => POM.Game.__starts === 0 && POM.debug.mode === 'playing'), 'input: Enter/Space during play do not restart or pause');
  // Space / Enter on the HUD pause button after clicking it with the mouse: focus left on a HUD button must not re-trigger
  await p.click('#btnPause'); await sleep(200); await p.click('#btnResume'); await sleep(250);
  const foc = await ev(p, () => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Space'); await sleep(200);
  check(await ev(p, () => POM.debug.mode === 'playing'), 'input: Space after Resume does not re-press a focused button', 'focus=' + foc);
  // Space / Enter on a focused title button: exactly one start
  for (const key of ['Enter', 'Space']) {
    await ev(p, () => POM.Game.toTitle()); await sleep(200);
    await ev(p, () => __qa.wrapStart());
    await p.focus('#btnPlay');
    await p.keyboard.press(key); await sleep(400);
    check(await ev(p, () => POM.Game.__starts === 1 && POM.debug.mode === 'playing'), 'input: ' + key + ' on focused Play starts exactly once', 'starts=' + await ev(p, () => POM.Game.__starts));
  }
  // Space on a focused secondary title button opens that menu only (no game start)
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await ev(p, () => POM.Game.toTitle()); await sleep(200);
    await ev(p, () => __qa.wrapStart());
    await p.focus(btn); await p.keyboard.press('Space'); await sleep(300);
    check(await ev(p, s => POM.Game.__starts === 0 && POM.UI.current === s, scr), 'input: Space on focused ' + btn + ' opens it, no start');
    await p.keyboard.press('Escape'); await sleep(200);
  }
  // Enter on a focused "Done" (Settings) goes back, does not start a game
  await ev(p, () => POM.Game.toTitle()); await sleep(200);
  await p.click('#btnSettings'); await sleep(350);
  await ev(p, () => __qa.wrapStart());
  await p.keyboard.press('Enter'); await sleep(300);
  check(await ev(p, () => POM.Game.__starts === 0 && POM.UI.current === 'scrTitle'), 'input: Enter on the auto-focused Done (Settings) closes it only');
  // over screen: Enter / Space on the auto-focused Play Again → exactly one start
  for (const key of ['Enter', 'Space']) {
    await ev(p, () => POM.Game.startGame()); await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
    await ev(p, () => __qa.forceOver()); await waitMode(p, 'over'); await sleep(800);
    await ev(p, () => __qa.wrapStart());
    const f = await ev(p, () => document.activeElement && document.activeElement.id);
    await p.keyboard.press(key); await sleep(400);
    check(await ev(p, () => POM.Game.__starts === 1 && POM.debug.mode === 'playing'), 'input: ' + key + ' on game over (focus ' + f + ') restarts exactly once', 'starts=' + await ev(p, () => POM.Game.__starts));
  }
  // over screen: Enter on focused Menu goes to the menu, does not restart
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => __qa.forceOver()); await waitMode(p, 'over'); await sleep(800);
  await ev(p, () => __qa.wrapStart());
  await p.focus('#btnOverMenu'); await p.keyboard.press('Enter'); await sleep(300);
  check(await ev(p, () => POM.Game.__starts === 0 && POM.debug.mode === 'title'), 'input: Enter on focused Menu (game over) goes to the title only');
  check(await ev(p, () => POM.debug.stats.errors.length === 0), 'input: no frame errors');
  allErrors.push(...p.errs);
  await closePage(p);

  // ---- touch (iPad-like, hasTouch) ----
  const t = await openPage(b, { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, '?mute=1&seed=12', 'touch');
  check(await ev(t, () => POM.Game.isTouch && document.body.classList.contains('touch')), 'touch: game detects a touch device');
  await t.tap('#btnPlay');
  await waitPhase(t, 'playing'); await ev(t, () => __qa.calm());
  const cdp = await t.ctxRef.newCDPSession(t);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const s0 = await ev(t, () => ({ x: POM.debug.world.dango.x, y: POM.debug.world.dango.y }));
  let [tx, ty] = await toScreen(t, s0.x + 260, s0.y - 30);
  await touch('touchStart', [{ x: tx, y: ty, id: 1 }]); await sleep(100);
  let tt = await ev(t, () => POM.debug.world.target);
  check(tt && Math.abs(tt.x - (s0.x + 260)) < 3 && Math.abs(tt.y - (s0.y - 30 - 10)) < 3, 'touch: finger down sets a target just above the finger', tt && (tt.x.toFixed(0) + ',' + tt.y.toFixed(0)));
  await holdGame(t, 0.6);
  const s1 = await ev(t, () => ({ x: POM.debug.world.dango.x, y: POM.debug.world.dango.y }));
  check(s1.x > s0.x + 80, 'touch: holding a finger flies Dango', s0.x.toFixed(0) + ' -> ' + s1.x.toFixed(0));
  [tx, ty] = await toScreen(t, s1.x - 250, s1.y - 40);
  for (let i = 1; i <= 4; i++) await touch('touchMove', [{ x: tx + (4 - i) * 30, y: ty, id: 1 }]);
  await sleep(80);
  tt = await ev(t, () => POM.debug.world.target);
  check(tt && tt.x < s1.x - 200, 'touch: dragging the finger updates the target', tt && tt.x.toFixed(0));
  await touch('touchEnd', []); await sleep(60);
  check(await ev(t, () => POM.debug.world.target === null), 'touch: lifting the finger clears the target');
  // a second finger tapping Pause while the first steers
  [tx, ty] = await toScreen(t, 600, 420);
  await touch('touchStart', [{ x: tx, y: ty, id: 1 }]); await sleep(80);
  const pbt = await t.locator('#btnPause').boundingBox();
  const px = pbt.x + pbt.width / 2, py = pbt.y + pbt.height / 2;
  const tgtBefore = await ev(t, () => POM.debug.world.target);
  await touch('touchStart', [{ x: tx, y: ty, id: 1 }, { x: px, y: py, id: 2 }]); await sleep(60);
  const tgtDuring = await ev(t, () => POM.debug.world.target);
  check(tgtDuring && tgtBefore && Math.abs(tgtDuring.x - tgtBefore.x) < 1, 'touch: a 2nd finger on #btnPause does not retarget Dango');
  await touch('touchEnd', []); await sleep(100);
  check(await ev(t, () => POM.debug.mode === 'paused'), 'touch: 2nd-finger tap on #btnPause pauses while steering');
  check(await ev(t, () => POM.debug.world.target === null), 'touch: pause clears the fly target');
  await t.tap('#btnResume'); await sleep(250);
  check(await ev(t, () => POM.debug.mode === 'playing'), 'touch: tap Resume');
  await touch('touchStart', [{ x: px, y: py, id: 3 }]); await sleep(60);
  check(await ev(t, () => POM.debug.world.target === null), 'touch: finger down on #btnPause does not set a target');
  await touch('touchEnd', []); await sleep(250);
  check(await ev(t, () => POM.debug.mode === 'paused'), 'touch: tapping #btnPause pauses');
  await sleep(700);
  check(await ev(t, () => POM.debug.mode === 'paused' && POM.UI.current === 'scrPause'), 'touch: no ghost click after tapping Pause');
  // ghost click: tapping "How to Play" must not also press "OK, let's play!" that appears under the finger
  await t.tap('#btnPauseMenu'); await sleep(400);
  await t.tap('#btnHow'); await sleep(900);
  check(await ev(t, () => POM.UI.current === 'scrHow' && POM.debug.mode === 'title'), 'touch: tapping How to Play does not ghost-click its OK button');
  await t.tap('#scrHow .btn-back'); await sleep(300);
  // touch on the title (attract demo) never steers the demo bot
  const [ttx, tty] = await toScreen(t, 200, 450);
  await touch('touchStart', [{ x: ttx, y: tty, id: 4 }]); await sleep(60);
  check(await ev(t, () => POM.debug.mode === 'title'), 'touch: touching the title background does not start a game');
  await touch('touchEnd', []);
  check(await ev(t, () => POM.debug.stats.errors.length === 0), 'touch: no frame errors');
  allErrors.push(...t.errs);
  await closePage(t);
}

// ============================================================================================
async function testRules(b) {
  const p = await openPage(b, null, '?mute=1&seed=21', 'rules');
  // headless World inside the page (same code the game runs), quiet so only our coins/tumbles matter
  const r = await ev(p, () => {
    const out = {}, step = 1 / 120, A = POM.ARENA, C = POM.CONFIG;
    const adv = (w, t, acc) => { while (t > 1e-9) { const d = Math.min(0.05, t); w.update(d); t -= d; const e = w.drainEvents(); if (acc) acc.push(...e); } };
    const W = (diff) => { const w = new POM.World({ seed: 9, difficulty: diff || 'normal', level: 0 }); adv(w, 1.3); w.drainEvents(); __qa.calm(w); return w; };
    const put = (w, dx = 0, dy = 0) => __qa.coin(dx, dy, 1, w);
    const one = (w) => { put(w); w.update(step); return w.drainEvents(); };
    let w = W(); out.phase = w.phase; w.goal = 999;
    const vals = [], combos = [];
    let evs = [];
    for (let i = 0; i < 13; i++) { const e = one(w); evs = evs.concat(e); const n = e.find(x => x.type === 'coin'); vals.push(n ? n.score : null); combos.push(w.combo); }
    out.vals = vals; out.combos = combos; out.score = w.score;
    out.coinEvt = evs.find(x => x.type === 'coin');
    out.coinIdx = evs.filter(x => x.type === 'coin').map(x => x.idx).join();
    // air flag: a coin caught at z ≥ airZ has air=true, a ground coin air=false
    w = W(); w.goal = 999;
    const ac = put(w); ac.z = ac.prevZ = 20; w.update(step); let se = w.drainEvents();
    const af = se.find(x => x.type === 'coin'); out.airEvt = af ? af.air : null;
    se = one(w); const gf = se.find(x => x.type === 'coin'); out.groundAir = gf ? gf.air : 'none'; out.groundMag = gf ? gf.magnet : 'none';

    // ================= the magnet (the twist) =================
    const M = out.mag = {};
    M.cfg = { every: C.magnetEvery, time: C.magnetTime, life: C.magnetItemLife, R: C.magnetR, maxFrac: C.magnetMaxFrac };
    w = W(); w.goal = 999;
    M.start = { to: w.toMagnet, on: w.magnet.on, item: w.magnetItem };
    let me = [];
    for (let i = 0; i < 11; i++) me = me.concat(one(w));
    M.at11 = { to: w.toMagnet, item: !!w.magnetItem, spawn: me.some(x => x.type === 'magnetSpawn') };
    const sc11 = w.score; me = one(w);
    let it = w.magnetItem; const spw = me.find(x => x.type === 'magnetSpawn'), ce = me.find(x => x.type === 'coin');
    const st = w.getState();
    M.at12 = { to: w.toMagnet, item: !!it, spawn: spw, gain: w.score - sc11, val: ce && ce.score, dist: it && Math.hypot(it.x - w.dango.x, it.y - w.dango.y),
      inArena: it && it.x >= A.x + 40 - 0.5 && it.x <= A.x + A.w - 40 + 0.5 && it.y >= A.y + 40 - 0.5 && it.y <= A.y + A.h - 40 + 0.5,
      offObs: it && w._clearOfObstacles(it.x, it.y, C.magnetObsPad - 0.5), state: it && it.state, z: it && it.z, life: it && it.life,
      stItem: !!st.magnetItem, stTo: st.toMagnet, stEvery: st.magnetEvery, stMag: st.magnet && st.magnet.on === false };
    // drop with one bounce, then hover-bob
    let sawUp = false, tDrop = 0;
    while (it && it.state === 'drop' && tDrop < 3) { w.update(step); w.drainEvents(); tDrop += step; if (it.vz > 0) sawUp = true; }
    M.drop = { bounced: sawUp, state: it && it.state, t: +tDrop.toFixed(2) };
    adv(w, 1.0); let zmin = 1e9, zmax = -1e9;
    for (let i = 0; i < 240; i++) { w.update(step); zmin = Math.min(zmin, it.z); zmax = Math.max(zmax, it.z); }
    w.drainEvents();
    M.hover = { zmin: +zmin.toFixed(2), zmax: +zmax.toFixed(2) };
    // no stacking: 12 more coins while the item waits → no second item
    me = []; const itRef = w.magnetItem;
    for (let i = 0; i < 12; i++) me = me.concat(one(w));
    M.stack = { same: w.magnetItem === itRef, spawns: me.filter(x => x.type === 'magnetSpawn').length, to: w.toMagnet };
    // missed: the item disappears after magnetItemLife
    w = W(); w.goal = 999; w.toMagnet = 11; one(w); it = w.magnetItem; me = [];
    adv(w, it.life - 0.2, me); const stillThere = !!w.magnetItem;
    adv(w, 0.3, me);
    M.miss = { stillThere, gone: !w.magnetItem, evt: me.find(x => x.type === 'magnetGone'), missed: w.stats.magnetsMissed, on: w.magnet.on, life: it.life };
    // grab: fly Dango there with the normal target input
    w = W(); w.goal = 999; w.toMagnet = 11; one(w); it = w.magnetItem; me = [];
    adv(w, 1.2, me); w.setTarget(it.x, it.y);
    let tg = 0; while (w.magnetItem && tg < 4) { adv(w, 0.05, me); tg += 0.05; }
    w.clearTarget();
    const on = me.find(x => x.type === 'magnetOn');
    M.grab = { on: w.magnet.on, left: w.magnet.left, dur: w.magnet.dur, evt: on, item: w.magnetItem, magnets: w.stats.magnets, t: +tg.toFixed(2),
      distAtGrab: on ? Math.hypot(on.x - w.dango.x, on.y - w.dango.y) : null };
    // pull: a resting coin 150 px away (towards the centre) is pulled in and caught; one at 290 px is not pulled
    adv(w, 0.4); w.drainEvents();
    const sx = w.dango.x < 480 ? 1 : -1, sy = w.dango.y < 300 ? 1 : -1;
    w.combo = 0; w.comboT = 0; put(w); w.update(step); w.drainEvents();               // combo 1
    const mc0 = w.stats.magnetCoins;
    const near = put(w, sx * 150, 0);
    const farC = put(w, 0, sy * Math.min(290, sy > 0 ? (A.y + A.h - w.dango.y - 5) : (w.dango.y - A.y - 5)));
    const farD = Math.hypot(farC.x - w.dango.x, farC.y - w.dango.y);
    const mel = { x: w.dango.x - sx * 150, y: w.dango.y, z: 0, vz: 0, prevX: w.dango.x - sx * 150, prevY: w.dango.y, prevZ: 0, age: 0, life: 30 };
    w.melon = mel; w.hearts = w.maxHearts;   // full hearts: touching it would not matter, it is 150 px away
    w.update(step); me = w.drainEvents();
    M.pull = { nearState: near.state, nearVz: near.vz, farState: farC.state, farD: +farD.toFixed(0) };
    let tc = 0, caught = null; const left0 = w.magnet.left;
    while (tc < 2.5 && !caught) { w.update(step); tc += step; const e = w.drainEvents(); caught = e.find(x => x.type === 'coin' && x.id === near.id) || null; }
    M.pull.caught = caught; M.pull.t = +tc.toFixed(2); M.pull.magnetCoins = w.stats.magnetCoins - mc0;
    M.pull.melonMoved = Math.hypot(mel.x - (w.dango.x - sx * 150), mel.y - w.dango.y);
    M.pull.farStill = farC.state === 'ground' && w.coins.includes(farC);
    M.pull.leftDrop = +(left0 - w.magnet.left).toFixed(3); M.pull.tc = tc;
    w.melon = null; w.coins = [];
    // countdown + grab while on → min(left + time, 1.5 × time)
    const lA = w.magnet.left; adv(w, 2); const lB = w.magnet.left;
    M.count = { drop: +(lA - lB).toFixed(3) };
    w.toMagnet = 11; one(w); it = w.magnetItem; adv(w, 1.2); w.drainEvents();
    w.dango.x = w.dango.prevX = it.x; w.dango.y = w.dango.prevY = it.y; w.update(step); me = w.drainEvents();
    M.again = { left: w.magnet.left, dur: w.magnet.dur, before: lB - 1.2, cap: C.magnetMaxFrac * C.magnetTime, evt: me.find(x => x.type === 'magnetOn'), magnets: w.stats.magnets };
    // let it run out; a coin being pulled when it ends is let go and lands safely
    adv(w, w.magnet.left - 0.25); w.drainEvents(); w.clearTarget();
    const lx = w.dango.x < 480 ? 1 : -1;
    const loose = put(w, lx * 205, 0); w.update(step); w.drainEvents();
    const pulledBeforeOff = loose.state === 'pull';
    me = []; adv(w, 0.35, me);
    M.off = { on: w.magnet.on, left: w.magnet.left, evt: me.some(x => x.type === 'magnetOff'), pulledBeforeOff, looseState: loose.state, caught: !w.coins.includes(loose) };
    adv(w, 3); M.off.looseLater = { state: loose.state, inArena: loose.x >= A.x && loose.x <= A.x + A.w && loose.y >= A.y && loose.y <= A.y + A.h, z: loose.z };
    // the magnet survives a chapter change and gotoLevel; the timer is frozen during clear + intro; reset() clears it
    w = W(); w.toMagnet = 11; one(w); w.goal = 999; it = w.magnetItem; adv(w, 1.2); w.drainEvents(); w.dango.x = w.dango.prevX = it.x; w.dango.y = w.dango.prevY = it.y; w.update(step); w.drainEvents();
    w.toMagnet = 4; w.goal = w.got + 1; one(w);
    const lC = w.magnet.left, ph1 = w.phase; adv(w, 3.6); const ph2 = w.phase, lD = w.magnet.left;
    adv(w, 0.5); const lE = w.magnet.left;
    M.chapter = { ph1, ph2, level: w.level, on: w.magnet.on, to: w.toMagnet, frozen: +(lC - lD).toFixed(3), runsAfter: +(lD - lE).toFixed(3) };
    w.gotoLevel(3); M.chapter.goto = { level: w.level, on: w.magnet.on, to: w.toMagnet };
    w.toMagnet = 11; w.phase = 'playing'; one(w); M.chapter.gotoItem = !!w.magnetItem;
    w.reset(); M.chapter.reset = { on: w.magnet.on, to: w.toMagnet, item: w.magnetItem, mags: w.stats.magnets };
    // 12th coin = last coin of the chapter → item appears in the next chapter at 'go'
    w = W(); w.toMagnet = 11; w.goal = w.got + 1; me = one(w);
    const pend0 = { item: !!w.magnetItem, spawn: me.some(x => x.type === 'magnetSpawn'), phase: w.phase };
    me = []; adv(w, 2.6 + 0.6, me); const midIntro = { item: !!w.magnetItem, phase: w.phase };
    adv(w, 1.0, me);
    M.pending = { pend0, midIntro, level: w.level, phase: w.phase, item: !!w.magnetItem, spawn: me.some(x => x.type === 'magnetSpawn'),
      spawnAfterGo: me.findIndex(x => x.type === 'magnetSpawn') > me.findIndex(x => x.type === 'go') };
    // an item waiting when the chapter ends is re-placed in the next chapter (not lost)
    w = W(); w.goal = 999; w.toMagnet = 11; one(w); const it1 = w.magnetItem;
    w.goal = w.got + 1; me = one(w); me = me.concat([]); adv(w, 4, me);
    M.carry = { level: w.level, item: !!w.magnetItem, newObj: w.magnetItem !== it1, gone: me.some(x => x.type === 'magnetGone'), missed: w.stats.magnetsMissed };
    // easy / normal timings
    const we = new POM.World({ seed: 3, difficulty: 'easy' }), wn = new POM.World({ seed: 3, difficulty: 'normal' });
    M.diff = { easyTime: we._magnetTime(), easyLife: we._magnetItemLife(), normTime: wn._magnetTime(), normLife: wn._magnetItemLife() };

    // combo window: within the window continues, after it restarts at 1
    w = W(); w.goal = 999; const cw = w.comboWindow;
    one(w); adv(w, cw - 0.1); one(w); out.within = w.combo;
    const ceA = []; adv(w, cw + 0.05, ceA); out.afterWindow = w.combo; out.comboEndEvt = ceA.find(x => x.type === 'comboEnd');
    const rs = one(w); out.restart = w.combo; out.restartVal = rs.find(x => x.type === 'coin').score;
    // pinch
    w = W(); w.goal = 999; one(w); one(w); const h0 = w.hearts;
    __qa.tumbleOnDango(w); w.update(step); let pe = w.drainEvents();
    out.pinch = { h0, h1: w.hearts, inv: w.invulnT, invCfg: C.invulnTime, state: w.dango.state, combo: w.combo, evt: pe.find(x => x.type === 'pinch'), comboEnd: pe.some(x => x.type === 'comboEnd'), tumbleState: w.tumbles[w.tumbles.length - 1].state };
    adv(w, 0.5); __qa.tumbleOnDango(w); w.update(step); out.pinch.duringInv = w.hearts; w.tumbles = [];
    adv(w, 2.1);
    out.pinch.invAfter = w.invulnT;
    w.tumbles = []; if (w.dango.state === 'hurt') w.dango.state = 'idle'; __qa.tumbleOnDango(w); w.update(step); out.pinch.afterInv = w.hearts;
    // magnet on does not protect: a tumble still costs a heart while the magnet is on
    w = W(); w.goal = 999; w.magnet.on = true; w.magnet.left = 5; w.magnet.dur = 8; const hm = w.hearts; __qa.tumbleOnDango(w); w.update(step);
    out.magNoShield = { h0: hm, h1: w.hearts, on: w.magnet.on };
    // last heart → over
    w = W(); w.goal = 999; w.invulnT = 0; w.hearts = 1; __qa.tumbleOnDango(w); w.update(step); pe = w.drainEvents();
    out.over = { phase: w.phase, hearts: w.hearts, gameOver: pe.some(x => x.type === 'gameOver'), dango: w.dango.state };
    w.setTarget(900, 200); adv(w, 1); out.over.frozen = Math.hypot(w.dango.vx, w.dango.vy) < 1;
    // melon
    w = W(); w.hearts = w.maxHearts - 1; const T = w.dango;
    w.melon = { x: T.x, y: T.y, z: 0, vz: 0, prevX: T.x, prevY: T.y, prevZ: 0, age: 0, life: 9 }; w.update(step);
    out.melon = { hearts: w.hearts, max: w.maxHearts, gone: w.melon === null, evt: w.drainEvents().find(x => x.type === 'melon'), stat: w.stats.melons };
    w.melon = { x: T.x, y: T.y, z: 0, vz: 0, prevX: T.x, prevY: T.y, prevZ: 0, age: 0, life: 9 }; w.update(step);
    out.melon.capped = w.hearts;
    w = W(); w._melonT = 0.01; adv(w, 0.1); out.melon.spawnFull = w.melon;
    w = W(); w.hearts = w.maxHearts - 1; w._melonT = 0.01; const mpe = []; adv(w, 0.1, mpe); out.melon.spawnHurt = !!w.melon && mpe.some(x => x.type === 'melonPop');
    // chapter clear (perfect) → next chapter
    w = W(); w.got = w.goal - 1; const s0 = w.score; let le = one(w);
    const nv = le.find(x => x.type === 'coin');
    out.clear = { phase: w.phase, bonus: w.score - s0 - nv.score, evt: le.find(x => x.type === 'levelClear') };
    le = []; adv(w, 2.7, le);
    out.clear.after = { level: w.level, zone: w.zone, phase: w.phase, got: w.got, levelUp: le.find(x => x.type === 'levelUp'), intro: le.find(x => x.type === 'intro') };
    w = W(); w.goal = 3; __qa.tumbleOnDango(w); w.update(step); w.tumbles = []; adv(w, 2.2); w.drainEvents(); w.got = w.goal - 1; const s1 = w.score; const le2 = one(w);
    out.clear.imperfectBonus = w.score - s1 - le2.find(x => x.type === 'coin').score;
    // pickR edge
    w = W(); w.goal = 999; put(w, C.pickR + 2, 0); w.update(step); out.pickOut = w.got; w.coins = []; put(w, C.pickR - 2, 0); w.update(step); out.pickIn = w.got;
    // high coin (z ≥ catchZ) is not caught
    w = W(); w.goal = 999; const hc = put(w); hc.z = hc.prevZ = 80; hc.state = 'fly'; hc._segs = null; w.coins = [hc];
    try { w._pickups(); } catch (e) { /* only the pick rule matters */ } out.highCoin = w.got;
    // loop scaling
    w = new POM.World({ seed: 1, difficulty: 'normal', level: 4 }); out.loop = { loop: w.loop, goal: w.goal, base: POM.DIFFICULTY.normal.goal[0], tumble: w.tumbleSpeed, tumble0: POM.DIFFICULTY.normal.tumbleSpeed[0] };
    out.easyHearts = new POM.World({ difficulty: 'easy' }).hearts; out.normalHearts = new POM.World({ difficulty: 'normal' }).hearts;
    out.zones = POM.ZONES.join();
    return out;
  });
  const expect = [12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 30, 30, 30];
  check(r.phase === 'playing', 'rules: intro → playing after 1.2 s');
  check(JSON.stringify(r.vals) === JSON.stringify(expect), 'rules: coin value = 10 + 2·min(10, combo)', JSON.stringify(r.vals));
  check(r.combos.join() === '1,2,3,4,5,6,7,8,9,10,11,12,13', 'rules: combo grows by one per chained coin');
  check(r.score === expect.reduce((a, b) => a + b, 0), 'rules: score sums coin values', r.score);
  check(r.coinEvt && r.coinEvt.idx === 0 && r.coinEvt.combo === 1 && r.coinEvt.air === false && r.coinEvt.magnet === false && typeof r.coinEvt.score === 'number', 'rules: coin event carries idx/combo/air/magnet', JSON.stringify(r.coinEvt));
  check(r.coinIdx === '0,1,2,3,4,5,6,7,8,9,10,11,12', 'rules: coin idx counts 0,1,2… within the chapter', r.coinIdx);
  check(r.airEvt === true && r.groundAir === false && r.groundMag === false, 'rules: a coin caught in the air has air=true, on the ground air=false');
  check(r.zones === 'palms,bazaar,dunes,stars', 'rules: four chapters palms/bazaar/dunes/stars', r.zones);
  const M = r.mag;
  check(M.cfg.every === 12 && M.cfg.time === 8 && M.cfg.life === 10 && M.cfg.R === 220 && M.cfg.maxFrac === 1.5, 'magnet: CONFIG magnetEvery 12, magnetTime 8, itemLife 10, R 220, maxFrac 1.5', JSON.stringify(M.cfg));
  check(M.start.to === 0 && !M.start.on && M.start.item === null, 'magnet: a run starts with no magnet, toMagnet 0');
  check(M.at11.to === 11 && !M.at11.item && !M.at11.spawn, 'magnet: 11 coins → no magnet yet (toMagnet 11)', JSON.stringify(M.at11));
  check(M.at12.item && M.at12.spawn && M.at12.to === 0, 'magnet: the 12th caught coin spawns a magnet item (magnetSpawn, toMagnet → 0)', JSON.stringify({ to: M.at12.to, spawn: !!M.at12.spawn }));
  check(M.at12.gain === M.at12.val, 'magnet: the spawn itself gives no extra points');
  check(M.at12.dist >= 159 && M.at12.dist <= 321, 'magnet: item spawns 160–320 px from Dango', 'dist=' + (M.at12.dist || 0).toFixed(0));
  check(M.at12.inArena && M.at12.offObs, 'magnet: item spawns inside ARENA (40 px) and off obstacles', JSON.stringify({ a: M.at12.inArena, o: M.at12.offObs }));
  check(M.at12.state === 'drop' && Math.abs(M.at12.z - 120) < 2 && M.at12.life === 10, 'magnet: item drops in from z≈120, lives 10 s on Normal', JSON.stringify({ s: M.at12.state, z: M.at12.z, life: M.at12.life }));
  check(M.at12.stItem && M.at12.stTo === 0 && M.at12.stEvery === 12 && M.at12.stMag, 'magnet: getState() exposes magnetItem, toMagnet, magnetEvery, magnet');
  check(M.drop.bounced && M.drop.state === 'ground' && M.drop.t < 1.5, 'magnet: item lands with one little bounce, then rests', JSON.stringify(M.drop));
  check(M.hover.zmin >= 3.5 && M.hover.zmax <= 12.5 && M.hover.zmax - M.hover.zmin > 4, 'magnet: item hovers and bobs at 8 ± 4 px', JSON.stringify(M.hover));
  check(M.stack.same && M.stack.spawns === 0 && M.stack.to === 0, 'magnet: no stacking — 12 more coins while one waits give no second item', JSON.stringify(M.stack));
  check(M.miss.stillThere && M.miss.gone && M.miss.evt && M.miss.missed === 1 && !M.miss.on, 'magnet: a missed item vanishes after its life (magnetGone, magnetsMissed 1)', JSON.stringify({ still: M.miss.stillThere, gone: M.miss.gone, missed: M.miss.missed }));
  const G = M.grab;
  check(G.evt && G.on && G.item === null && G.magnets === 1, 'magnet: flying onto the item turns the magnet on (magnetOn, item removed)', JSON.stringify({ on: G.on, t: G.t, magnets: G.magnets }));
  check(G.evt && Math.abs(G.evt.dur - 8) < 0.05 && Math.abs(G.dur - 8) < 0.05, 'magnet: on for 8 s on Normal (magnetOn.dur, magnet.dur)', JSON.stringify({ dur: G.dur, left: G.left }));
  check(G.distAtGrab != null && G.distAtGrab <= 40 + 6 + 1, 'magnet: grabbed within pickR + 6', 'dist=' + (G.distAtGrab || 0).toFixed(1));
  const P = M.pull;
  check(P.nearState === 'pull' && P.nearVz > 0, 'magnet: a resting coin inside 220 px switches to pull and hops up', JSON.stringify({ s: P.nearState, vz: P.nearVz }));
  check(P.farState === 'ground' && P.farStill, 'magnet: a coin outside 220 px is not pulled', 'farD=' + P.farD + ' state=' + P.farState);
  check(P.caught && P.caught.magnet === true && P.t < 2, 'magnet: the pulled coin reaches Dango and is caught (coin.magnet = true) within 2 s', 't=' + P.t);
  check(P.caught && P.caught.combo === 2 && P.caught.score === 14, 'magnet: magnet coins score normally and keep the combo', P.caught && JSON.stringify({ c: P.caught.combo, s: P.caught.score }));
  check(P.magnetCoins === 1, 'magnet: stats.magnetCoins counts it');
  check(P.melonMoved < 0.5, 'magnet: the melon is not pulled', 'moved=' + P.melonMoved.toFixed(2));
  check(Math.abs(P.leftDrop - P.tc) < 0.02, 'magnet: the timer counts down in real game time');
  check(Math.abs(M.count.drop - 2) < 0.02, 'magnet: 2 s of play drain 2 s of magnet', JSON.stringify(M.count));
  const AG = M.again;
  check(AG.evt && Math.abs(AG.left - Math.min(AG.before + 8, 12)) < 0.1 && Math.abs(AG.dur - AG.left) < 1e-6 && AG.magnets === 2, 'magnet: grabbing a 2nd magnet while on adds time, capped at 12 s, meter refills', JSON.stringify({ left: +AG.left.toFixed(2), before: +AG.before.toFixed(2), dur: +AG.dur.toFixed(2) }));
  const O = M.off;
  check(O.evt && !O.on && O.left === 0, 'magnet: it turns off when the time is up (magnetOff)', JSON.stringify({ on: O.on, left: O.left }));
  check(O.pulledBeforeOff && (O.caught || O.looseState === 'fly' || O.looseState === 'ground'), 'magnet: a coin still being pulled is let go when it turns off', JSON.stringify(O));
  check(O.caught || (O.looseLater.state === 'ground' && O.looseLater.inArena && O.looseLater.z === 0), 'magnet: the let-go coin lands and rests inside the arena', JSON.stringify(O.looseLater));
  const Ch = M.chapter;
  check(Ch.ph1 === 'clear' && (Ch.ph2 === 'intro' || Ch.ph2 === 'clear') && Ch.frozen < 0.02, 'magnet: the timer is frozen during the chapter clear and page turn', JSON.stringify({ ph2: Ch.ph2, frozen: Ch.frozen }));
  check(Ch.level === 1 && Ch.on && Ch.to === 5 && Ch.runsAfter > 0.25, 'magnet: magnet + toMagnet survive a chapter change and run again after Go', JSON.stringify(Ch));
  check(Ch.goto.level === 3 && Ch.goto.on && Ch.goto.to === 5, 'magnet: survives gotoLevel', JSON.stringify(Ch.goto));
  check(!Ch.reset.on && Ch.reset.to === 0 && Ch.reset.item === null && Ch.reset.mags === 0, 'magnet: reset() clears everything', JSON.stringify(Ch.reset));
  const Pe = M.pending;
  check(!Pe.pend0.item && !Pe.pend0.spawn && Pe.pend0.phase === 'clear', 'magnet: a 12th coin that ends the chapter spawns no item during the clear', JSON.stringify(Pe.pend0));
  check(Pe.level === 1 && Pe.item && Pe.spawn && Pe.spawnAfterGo && !Pe.midIntro.item, '… the item appears in the next chapter at Go', JSON.stringify(Pe));
  check(M.carry.level === 1 && M.carry.item && !M.carry.gone && M.carry.missed === 0, 'magnet: an item waiting at chapter end is re-placed in the next chapter (not lost)', JSON.stringify(M.carry));
  check(M.diff.easyTime === 10 && M.diff.easyLife === 20 && M.diff.normTime === 8 && M.diff.normLife === 10, 'magnet: Easy 10 s / item 20 s, Normal 8 s / 10 s', JSON.stringify(M.diff));
  check(r.within === 2, 'rules: a catch within the combo window continues the chain', 'combo=' + r.within);
  check(r.afterWindow === 0 && r.comboEndEvt && r.comboEndEvt.n === 2, 'rules: the chain ends after the window (comboEnd n=2)');
  check(r.restart === 1 && r.restartVal === 12, 'rules: next coin after the window restarts at combo 1 (12 pts)');
  const Pi = r.pinch;
  check(Pi.h1 === Pi.h0 - 1 && Pi.evt && Pi.evt.hearts === Pi.h1, 'rules: a pinch costs one heart (pinch event)', Pi.h0 + ' -> ' + Pi.h1);
  check(Math.abs(Pi.inv - Pi.invCfg) < 0.02 && Pi.state === 'hurt' && Pi.tumbleState === 'dizzy', 'rules: pinch → 2.5 s invulnerability, Dango hurt, tumble dizzy', 'inv=' + Pi.inv.toFixed(3));
  check(Pi.combo === 0 && Pi.comboEnd, 'rules: a pinch ends the combo');
  check(Pi.duringInv === Pi.h1, 'rules: no heart lost during invulnerability');
  check(Pi.invAfter === 0 && Pi.afterInv === Pi.h1 - 1, 'rules: after invulnerability a pinch hurts again', JSON.stringify(Pi));
  check(r.magNoShield.h1 === r.magNoShield.h0 - 1, 'rules: the magnet is not a shield (a bump still costs a heart)', JSON.stringify(r.magNoShield));
  check(r.over.phase === 'over' && r.over.hearts === 0 && r.over.gameOver && r.over.dango === 'sleep', 'rules: last heart → over, gameOver event, Dango naps');
  check(r.over.frozen, 'rules: no movement input after game over');
  check(r.melon.hearts === r.melon.max && r.melon.gone && r.melon.evt && r.melon.stat === 1, 'rules: melon restores a heart');
  check(r.melon.capped === r.melon.max, 'rules: melon never exceeds max hearts');
  check(r.melon.spawnFull === null, 'rules: no melon spawns at full hearts');
  check(r.melon.spawnHurt, 'rules: a melon pops up when a heart is missing (melonPop)');
  check(r.clear.phase === 'clear' && r.clear.bonus === 100 && r.clear.evt && r.clear.evt.perfect, 'rules: perfect chapter clear = +50 +50', 'bonus=' + r.clear.bonus);
  check(r.clear.imperfectBonus === 50, 'rules: chapter clear after losing a heart = +50', 'bonus=' + r.clear.imperfectBonus);
  const Af = r.clear.after;
  check(Af.level === 1 && Af.zone === 1 && Af.phase === 'intro' && Af.got === 0 && Af.levelUp && Af.intro, 'rules: after the 2.6 s clear the next chapter starts (levelUp + intro)', JSON.stringify({ l: Af.level, ph: Af.phase }));
  check(r.pickOut === 0 && r.pickIn === 1, 'rules: pick-up radius = CONFIG.pickR');
  check(r.highCoin === 0, 'rules: a coin high in the air is not caught');
  check(r.loop.loop === 1 && r.loop.goal === r.loop.base + 2 && Math.abs(r.loop.tumble - r.loop.tumble0 * 1.1) < 0.01, 'rules: second story → goal +2, tumbles ×1.1', JSON.stringify(r.loop));
  check(r.easyHearts === 5 && r.normalHearts === 3, 'rules: 5 hearts on Easy, 3 on Normal');

  // ---- the same rules in the running game (renderer + HUD + chapter visuals) ----
  await startManual(p);
  await ev(p, () => { const w = POM.debug.world; w.goal = 999; });
  await sleep(200);
  await ev(p, () => __qa.meterSig('m0'));
  for (let i = 0; i < 5; i++) { await ev(p, () => __qa.coin()); await sleep(70); }
  const g1 = await ev(p, () => ({ score: POM.debug.world.score, combo: POM.debug.world.combo, to: POM.debug.world.toMagnet, texts: POM.Game.renderer.texts.map(t => t.text) }));
  check(g1.score === 12 + 14 + 16 + 18 + 20 && g1.combo === 5 && g1.to === 5, 'game: five chained coins in-game score 80 (toMagnet 5)', 'score=' + g1.score);
  check(g1.texts.some(t => /Combo ×5/.test(t)) && g1.texts.some(t => t === '+20'), 'game: "+20" and "Combo ×5!" popups shown', JSON.stringify(g1.texts));
  await sleep(400);
  await ev(p, () => __qa.meterSig('m5'));
  const d05 = await ev(p, () => __qa.diff('m0', 'm5'));
  check(d05 > 1, 'game: the HUD magnet meter fills a dot per coin', 'pixel diff ' + d05.toFixed(2));
  for (let i = 0; i < 7; i++) { await ev(p, () => __qa.coin()); await sleep(70); }
  const gm = await ev(p, () => { const w = POM.debug.world; return { item: w.magnetItem && { x: w.magnetItem.x, y: w.magnetItem.y }, to: w.toMagnet, texts: POM.Game.renderer.texts.map(t => t.text), got: w.got }; });
  check(gm.item && gm.to === 0 && gm.texts.includes('A magnet!'), 'game: 12th coin in-game spawns the magnet ("A magnet!")', JSON.stringify({ to: gm.to, item: !!gm.item }));
  await sleep(900);
  await p.screenshot({ path: path.join(OUT, 'rules_magnet_item.png') });
  // grab it with the mouse (hold to fly)
  const it = await ev(p, () => ({ x: POM.debug.world.magnetItem.x, y: POM.debug.world.magnetItem.y }));
  const [ix, iy] = await toScreen(p, it.x, it.y - 20);
  await p.mouse.move(ix, iy); await p.mouse.down();
  await p.waitForFunction(() => POM.debug.world.magnet.on, null, { timeout: 8000 }).catch(() => {});
  await p.mouse.up();
  const go = await ev(p, () => ({ on: POM.debug.world.magnet.on, left: POM.debug.world.magnet.left, rib: POM.Game.renderer.ribbon && POM.Game.renderer.ribbon.text, item: POM.debug.world.magnetItem }));
  check(go.on && go.item === null && go.rib === 'Magnet!', 'game: flying onto the magnet turns it on ("Magnet!" ribbon)', JSON.stringify({ on: go.on, rib: go.rib }));
  await sleep(300);
  await ev(p, () => __qa.meterSig('mOn'));
  const dOn = await ev(p, () => Math.min(__qa.diff('mOn', 'm0'), __qa.diff('mOn', 'm5')));
  check(dOn > 1, 'game: while on, the HUD meter shows the draining magnet bar', 'pixel diff ' + dOn.toFixed(2));
  // coins around Dango fly in
  const pulled = await ev(p, () => { const w = POM.debug.world, sx = w.dango.x < 480 ? 1 : -1; w.coins = []; const a = __qa.coin(sx * 120, 0), b2 = __qa.coin(sx * 90, w.dango.y < 300 ? 90 : -90); return [a.id, b2.id]; });
  await sleep(1500);
  const gp = await ev(p, ids => ({ left: POM.debug.world.coins.filter(c => ids.includes(c.id)).length, mc: POM.debug.world.stats.magnetCoins }), pulled);
  check(gp.left === 0 && gp.mc >= 2, 'game: coins around Dango are pulled in and caught while the magnet is on', JSON.stringify(gp));
  await p.screenshot({ path: path.join(OUT, 'rules_magnet_on.png') });
  // turns off
  await ev(p, () => { POM.debug.world.magnet.left = 0.2; });
  await sleep(500);
  check(await ev(p, () => !POM.debug.world.magnet.on), 'game: the magnet turns off when its time runs out');
  await sleep(300);
  await ev(p, () => __qa.meterSig('mOff'));
  check(await ev(p, () => __qa.diff('mOff', 'mOn')) > 1, 'game: after it turns off the HUD meter is back to dots');
  // pinch in game
  await ev(p, () => { __qa.calm(); POM.debug.world.invulnT = 0; __qa.tumbleOnDango(); });
  await sleep(150);
  const g2 = await ev(p, () => ({ hearts: POM.debug.world.hearts, max: POM.debug.world.maxHearts, inv: POM.debug.world.invulnT, texts: POM.Game.renderer.texts.map(t => t.text) }));
  check(g2.hearts === g2.max - 1 && g2.inv > 1.5 && g2.texts.includes('Boing!'), 'game: pinch in-game → heart lost, invulnerable, "Boing!"', JSON.stringify(g2));
  // melon in game
  await ev(p, () => { const w = POM.debug.world, T = w.dango; w.tumbles = []; w.melon = { x: T.x, y: T.y, z: 0, vz: 0, prevX: T.x, prevY: T.y, prevZ: 0, age: 0, life: 9 }; });
  await sleep(150);
  check(await ev(p, () => POM.debug.world.hearts === POM.debug.world.maxHearts && POM.Game.renderer.texts.some(t => t.text === '+1 ♥')), 'game: melon in-game restores the heart ("+1 ♥")');
  // chapter clears through all four chapters: banner names, page turn, weather ambience, magnet carried along
  const AMB = [['mote', 'ripple'], ['wisp', 'glint'], ['sandgrain'], ['firefly', 'glint']];
  check(await ev(p, () => POM.Game.renderer.vis.cur) === 0, 'game: first chapter is The Palm Spring (vis 0)');
  await ev(p, () => { const w = POM.debug.world; w.magnet.on = true; w.magnet.left = 60; w.magnet.dur = 60; w.toMagnet = 3; });
  for (let z = 1; z <= 4; z++) {
    await ev(p, () => __qa.watchTurn());
    await ev(p, () => { __qa.calm(); const w = POM.debug.world; w.goal = w.got + 1; __qa.coin(); });
    await sleep(120);
    const bn = await ev(p, () => POM.Game.renderer.banner && POM.Game.renderer.banner.text);
    const wantBn = 'The end of ' + CH[(z - 1) % 4].replace(/^The /, 'the ') + '!';
    check(bn === wantBn, 'game: finishing chapter ' + z + ' shows "' + wantBn + '"', String(bn));
    await p.waitForFunction(l => POM.debug.world.level === l, z, { timeout: 8000 });
    await p.waitForFunction(() => POM.Game.renderer.ribbon && POM.Game.renderer.ribbon.text, null, { timeout: 4000 }).catch(() => {});
    const rb = await ev(p, () => POM.Game.renderer.ribbon && { t: POM.Game.renderer.ribbon.text, s: POM.Game.renderer.ribbon.sub });
    check(rb && (rb.t === CH[z % 4] && new RegExp('Chapter ' + (z + 1)).test(rb.s || '') || rb.t === 'Go!'), 'game: chapter ' + (z + 1) + ' intro ribbon "' + CH[z % 4] + '"', JSON.stringify(rb));
    await sleep(1500);
    const turn = await ev(p, () => window.__turn);
    const zi = z % 4, prevZ = (z - 1) % 4;
    const mid = turn.filter(f => f.prev === prevZ && f.cur === zi && f.k > 0 && f.k < 1).length;
    check(mid >= 5, 'game: storybook page turn ' + CH[prevZ] + ' → ' + CH[zi] + ' animates', mid + ' mid-turn frames');
    const g3 = await ev(p, () => ({ vis: POM.Game.renderer.vis, wx: POM.debug.weather.zone, zone: POM.debug.world.zone, mag: POM.debug.world.magnet.on, to: POM.debug.world.toMagnet, ambient: [...new Set(POM.debug.weather.particles.filter(q => q.ambient && !q.fading).map(q => q.sprite))] }));
    check(g3.vis.cur === zi && g3.vis.k === 1 && g3.vis.prev === -1 && g3.wx === zi && g3.zone === zi, 'game: level ' + z + ' → renderer (turn finished) + weather show ' + CH[zi], JSON.stringify({ vis: g3.vis, wx: g3.wx, zone: g3.zone }));
    check(g3.ambient.length > 0 && g3.ambient.every(a => AMB[zi].includes(a)), 'game: ' + CH[zi] + ' ambience is only ' + AMB[zi].join('/'), g3.ambient.join(','));
    check(g3.mag && g3.to === 3 + z, 'game: the magnet is still on in ' + CH[zi] + ' (toMagnet keeps counting)', JSON.stringify({ on: g3.mag, to: g3.to }));
    await p.screenshot({ path: path.join(OUT, 'rules_chapter' + z + '.png') });
  }
  check(await ev(p, () => POM.debug.world.level === 4 && POM.debug.world.loop === 1 && POM.debug.world.zone === 0), 'game: after the Starlit Well the story starts again (level 4 = Palm Spring, loop 1)');
  await ev(p, () => { POM.debug.world.magnet.left = 0.05; });
  // gotoLevel 3 → Starlit Well with fireflies
  await ev(p, () => { POM.debug.gotoLevel(3); });
  await sleep(1800);
  const g4 = await ev(p, () => ({ vis: POM.Game.renderer.vis.cur, wx: POM.debug.weather.zone, sprites: [...new Set(POM.debug.weather.particles.map(q => q.sprite))] }));
  check(g4.vis === 3 && g4.wx === 3 && g4.sprites.includes('firefly'), 'game: gotoLevel(3) shows the Starlit Well with fireflies', JSON.stringify(g4));
  // pause during the page turn: allowed, and the turn continues after resume
  await waitPhase(p, 'playing'); await ev(p, () => { __qa.calm(); const w = POM.debug.world; w.goal = w.got + 1; __qa.coin(); });
  await p.waitForFunction(() => POM.debug.world.phase === 'intro', null, { timeout: 8000 });
  await ev(p, () => POM.Game.pause()); await sleep(100);
  const pz = await ev(p, () => ({ mode: POM.debug.mode, k: POM.Game.renderer.vis.k }));
  await sleep(500);
  const pz2 = await ev(p, () => POM.Game.renderer.vis.k);
  check(pz.mode === 'paused' && pz2 === pz.k, 'pause: pausing during the page turn freezes it', JSON.stringify({ pz, pz2 }));
  await ev(p, () => POM.Game.resume()); await sleep(1600);
  check(await ev(p, () => POM.Game.renderer.vis.k === 1 && POM.debug.mode === 'playing'), 'pause: the page turn finishes after resume');
  // pause rules around death: no pause on the death frame or during the nap
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => {
    const G = POM.Game, o = G.handleEvents; window.__dpause = null;
    G.handleEvents = function (evts) {
      const r = o.apply(this, arguments);
      if (evts.some(e => e.type === 'gameOver')) {
        G.handleEvents = o;
        window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' })); const m1 = G.mode;
        window.dispatchEvent(new Event('blur')); const m2 = G.mode;
        G.pause(); const m3 = G.mode;
        window.__dpause = { m1, m2, m3, hud: document.getElementById('hud').classList.contains('hidden') };
      }
      return r;
    };
    __qa.forceOver();
  });
  await p.waitForFunction(() => window.__dpause, null, { timeout: 8000 });
  const dp = await ev(p, () => window.__dpause);
  check(dp.m1 === 'playing' && dp.m2 === 'playing' && dp.m3 === 'playing', 'pause: Esc / blur / pause() on the death frame do not pause', JSON.stringify(dp));
  check(dp.hud, 'pause: the HUD pause button is hidden on the death frame');
  await sleep(500);
  await p.keyboard.press('KeyP'); await sleep(100);
  check(await ev(p, () => POM.debug.mode === 'playing' && POM.debug.world.phase === 'over'), 'pause: P during the nap does not pause');
  await waitMode(p, 'over', 6000);
  check(await ev(p, () => POM.UI.current === 'scrOver' && !document.getElementById('scrPause').classList.contains('hidden') === false), 'pause: the game-over screen appears (never the pause screen)');
  // restart lock ≈0.7 s
  await ev(p, () => { POM.Game.startGame(); });
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => __qa.forceOver());
  await waitMode(p, 'over', 6000);
  await ev(p, () => { __qa.wrapStart(); window.__acc = -1; const f = () => { if (POM.Game.__starts > 0) return; document.getElementById('btnAgain').click(); if (POM.Game.__starts > 0) { window.__acc = performance.now() - POM.Game.overAt; return; } requestAnimationFrame(f); }; f(); });
  await p.waitForFunction(() => window.__acc >= 0, null, { timeout: 10000 }).catch(() => {});
  const started = await ev(p, () => window.__acc);
  check(started >= 700 && started < 1000, 'game: restart lock ≈0.7 s after game over', 'first accepted click ' + started.toFixed(0) + ' ms after game over');
  check(await ev(p, () => POM.debug.stats.errors.length === 0), 'rules: no frame errors');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
async function testPersistence(b) {
  const p = await openPage(b, null, '?seed=31', 'persist');
  const ls = () => ev(p, () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  check(await ev(p, () => POM.Game.settings.difficulty === 'easy'), 'settings: first run defaults to Easy');
  await p.click('#btnSettings'); await sleep(250);
  await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)');
  await p.click('#setDifficulty button[data-v=hard]'); await sleep(150);
  check(await ev(p, () => document.querySelector('#setDifficulty button[data-v=hard]').classList.contains('on')), 'settings: difficulty button highlights');
  // volume: the − button twice → 80 %
  await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]'); await sleep(100);
  check(await ev(p, () => document.getElementById('setVolumeVal').textContent) === '80%', 'settings: volume − steps by 10 %');
  await p.reload(); await waitMode(p, 'title');
  const s = await ev(p, () => POM.Game.settings);
  check(s.sfx === false && s.music === false && s.difficulty === 'hard', 'settings: sfx, music, difficulty persist across reload', JSON.stringify(s));
  await p.click('#btnSettings'); await sleep(250);
  check(await ev(p, () => !document.getElementById('setSfx').checked && !document.getElementById('setMusic').checked), 'settings: toggles show the saved values after reload');
  check(await ev(p, () => document.getElementById('setVolume').value === '80' && localStorage.getItem('pom:volume') === '0.80'), 'settings: volume persists (pom:volume)');
  await p.click('.vol-step[data-d="1"]'); await p.click('.vol-step[data-d="1"]');
  await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)'); await p.click('#setDifficulty button[data-v=normal]'); await sleep(100);
  await p.click('#scrSettings .btn-back');
  // ?mute=1 is never saved, even when another setting is changed during that run
  await gotoGame(p, '?mute=1&seed=31');
  check(await ev(p, () => POM.Game.urlMute === true && POM.Game.settings.muted === false), 'settings: ?mute=1 mutes this session only');
  await p.click('#btnSettings'); await sleep(250);
  await p.click('#setDifficulty button[data-v=easy]'); await sleep(100);
  await p.click('label:has(#setSfx)'); await p.click('label:has(#setSfx)');
  await p.click('#scrSettings .btn-back');
  let st = JSON.parse((await ls())['pom:settings'] || '{}');
  check(st.muted === false && !('urlMute' in st), 'settings: ?mute=1 is not written to storage', JSON.stringify(st));
  await gotoGame(p, '?seed=31');
  check(await ev(p, () => !POM.Game.settings.muted && !POM.Game.urlMute && POM.Game.settings.difficulty === 'easy'), 'settings: next normal load is not muted');
  await p.keyboard.press('KeyM'); await sleep(100);
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => POM.Game.settings.muted === true), 'settings: M (mute) persists');
  await p.keyboard.press('KeyM'); await sleep(100);
  check(await ev(p, () => POM.Game.settings.muted === false), 'settings: M again un-mutes');

  // ---- best score per difficulty ----
  const playTo = async (score, query) => {
    if (query != null) await gotoGame(p, query, /autostart|bot=1/.test(query) ? 'playing' : 'title');
    if (await ev(p, () => POM.debug.mode) === 'title') await p.click('#btnPlay');
    await waitPhase(p, 'playing');
    await ev(p, sc => { __qa.calm(); POM.debug.world.score = sc; __qa.forceOver(); }, score);
    await waitMode(p, 'over');
    await sleep(800);
    return ev(p, () => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
  };
  let o = await playTo(345);
  let L = await ls();
  check(L['pom:best_easy'] === '345', 'best: a normal Easy run saves pom:best_easy', L['pom:best_easy']);
  check(o.best === '345' && o.nb, 'best: game over shows Best 345 and NEW!');
  await p.click('#btnOverMenu'); await sleep(300);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '345', 'best: title shows the best score');
  o = await playTo(100);
  L = await ls();
  check(L['pom:best_easy'] === '345' && o.best === '345' && !o.nb, 'best: a lower score does not overwrite the best');
  await p.click('#btnOverMenu'); await sleep(300);
  await p.click('#btnSettings'); await sleep(250); await p.click('#setDifficulty button[data-v=normal]'); await p.click('#scrSettings .btn-back'); await sleep(200);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '0', 'best: title shows the Normal best (0) after switching difficulty');
  await playTo(222);
  L = await ls();
  check(L['pom:best_normal'] === '222' && L['pom:best_easy'] === '345', 'best: best scores are kept per difficulty');
  for (const q of ['?autostart=1&bot=1&mute=1', '?autostart=1&speed=2&mute=1', '?autostart=1&level=2&mute=1', '?autostart=1&diff=normal&mute=1']) {
    o = await playTo(9999, q);
    L = await ls();
    check(L['pom:best_normal'] === '222' && L['pom:best_easy'] === '345' && L['pom:best_hard'] === undefined && !o.nb, 'best: not saved for a ' + q + ' run', JSON.stringify({ e: L['pom:best_easy'], n: L['pom:best_normal'], shown: o.best }));
  }
  await gotoGame(p, '?mute=1');
  await p.click('#btnPlay'); await waitPhase(p, 'playing');
  await ev(p, () => { POM.debug.setSpeed(2); POM.debug.setSpeed(1); });
  o = await playTo(8888);
  L = await ls();
  check(L['pom:best_normal'] === '222', 'best: not saved after debug.setSpeed() during a run');
  await p.click('#btnOverMenu'); await sleep(300);
  await p.click('#btnSettings'); await sleep(250);
  await p.click('#btnResetBest'); await sleep(100);
  L = await ls();
  check(L['pom:best_normal'] === '222', 'best: one tap on Reset does not wipe (asks "Sure?")');
  await p.click('#btnResetBest'); await sleep(100);
  L = await ls();
  check(!L['pom:best_normal'] && !L['pom:best_easy'], 'best: second tap clears the best scores');
  L = await ls();
  check(Object.keys(L).length > 0 && Object.keys(L).every(k => k.startsWith('pom:')), 'storage: every localStorage key uses the pom: prefix', Object.keys(L).join(','));
  // other games' keys on the same origin are left alone and not read
  await ev(p, () => { localStorage.setItem('bkf:settings', '{"difficulty":"hard","muted":true}'); localStorage.setItem('bkf:best_easy', '9999'); });
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => POM.Game.settings.muted === false && document.getElementById('bestTitle').textContent === '0' && localStorage.getItem('bkf:best_easy') === '9999'), 'storage: another game\'s keys (bkf:) are ignored and untouched');
  await ev(p, () => localStorage.setItem('pom:settings', '{"sfx":"yes","difficulty":"insane","music":7'));
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => POM.Game.settings.difficulty === 'easy' && POM.Game.settings.sfx === true), 'settings: corrupted saved settings fall back to defaults');
  await ev(p, () => localStorage.setItem('pom:settings', '{"sfx":"yes","difficulty":"insane","muted":"true"}'));
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => POM.Game.settings.difficulty === 'easy' && POM.Game.settings.sfx === true && POM.Game.settings.muted === false), 'settings: wrong-typed saved settings fall back to defaults');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
async function makeImages(b) {
  const ctx = await b.newContext(); const p = await ctx.newPage();
  await p.setContent('<html><body></body></html>');
  const out = await p.evaluate(async () => {
    const mk = (w, h, draw, type, q) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c.toDataURL(type, q); };
    const png = mk(300, 300, (g) => { g.fillStyle = '#ff8800'; g.beginPath(); g.arc(150, 150, 120, 0, Math.PI * 2); g.fill(); g.fillStyle = '#222'; g.beginPath(); g.arc(110, 120, 15, 0, 7); g.arc(190, 120, 15, 0, 7); g.fill(); }, 'image/png');
    const photo = mk(800, 600, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#3a7'); gr.addColorStop(1, '#fd4'); g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#c33'; g.fillRect(250, 150, 300, 300); }, 'image/jpeg', 0.9);
    const big = mk(4000, 3000, (g, w, h) => { for (let i = 0; i < 40; i++) { g.fillStyle = `hsl(${i * 9},60%,${40 + i % 3 * 10}%)`; g.fillRect(i * 100, 0, 100, h); } g.fillStyle = '#fff'; g.fillRect(1800, 1300, 400, 400); }, 'image/jpeg', 0.85);
    const tall = mk(200, 2400, (g, w, h) => { g.fillStyle = '#48c'; g.fillRect(0, 0, w, h); }, 'image/png');
    return { png, photo, big, tall };
  });
  await ctx.close();
  const buf = d => Buffer.from(d.split(',')[1], 'base64');
  return { png: buf(out.png), photo: buf(out.photo), big: buf(out.big), tall: buf(out.tall) };
}

async function testPictures(b) {
  const imgs = await makeImages(b);
  const p = await openPage(b, null, '?mute=1&seed=41', 'pictures');
  await p.click('#btnCustomize'); await sleep(300);
  check(await ev(p, () => document.querySelectorAll('#slotGrid .slot').length === 3), 'pictures: three picture slots (Dango, coin, floor)');
  check(await ev(p, () => [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent).join('|')) === 'Dango|The lucky coin|Oasis sand', 'pictures: slot names Dango / The lucky coin / Oasis sand');
  // via the real file chooser
  const pickChooser = async (idx, file) => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click(`#slotGrid .slot:nth-child(${idx}) [data-act=pick]`)]);
    await fc.setFiles(file);
  };
  // via setInputFiles on the hidden input (what the slot's Choose… feeds)
  const SLOT = ['hero', 'coin', 'ground'];
  const pickInput = async (idx, file) => { await ev(p, s => { POM.UI._pickSlot = s; }, SLOT[idx - 1]); await p.setInputFiles('#filePick', file); };
  const toastIs = (re, t) => p.waitForFunction(r => new RegExp(r).test(document.getElementById('toast').textContent) && !document.getElementById('toast').classList.contains('hidden'), re, { timeout: t || 10000 }).then(() => true, () => false);
  await pickChooser(1, { name: 'cat.png', mimeType: 'image/png', buffer: imgs.png });
  check(await toastIs('Picture saved'), 'pictures: transparent PNG for Dango (file chooser) → "Picture saved"');
  let st = await ev(p, () => ({ has: POM.Assets.hasCustom('hero'), shape: localStorage.getItem('pom:shape_hero'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent, thumb: !!document.querySelector('#slotGrid .slot:nth-child(1) .prev img[src^="data:"]') }));
  check(st.has && st.shape === 'fit' && /Your picture/.test(st.tag) && st.thumb, 'pictures: Dango PNG stays a whole cut-out (shape fit), card shows it', JSON.stringify(st));
  await pickInput(2, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: imgs.photo });
  check(await toastIs('Picture saved'), 'pictures: JPEG photo for the coin (setInputFiles) → saved');
  st = await ev(p, () => { const c = POM.Assets.custom.coin; const g = c.getContext('2d'); return { shape: localStorage.getItem('pom:shape_coin'), w: c.width, h: c.height, corner: g.getImageData(2, 2, 1, 1).data[3], centre: g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] }; });
  check(st.shape === 'circle' && st.w === st.h && st.corner === 0 && st.centre === 255, 'pictures: coin photo becomes a round sticker (transparent corners)', JSON.stringify(st));
  await pickInput(3, { name: 'big.jpg', mimeType: 'image/jpeg', buffer: imgs.big });
  check(await toastIs('Picture saved', 20000), 'pictures: huge 4000×3000 floor → saved');
  st = await ev(p, async () => { const d = localStorage.getItem('pom:img_ground'); const im = new Image(); im.src = d; await im.decode(); return { w: im.naturalWidth, h: im.naturalHeight, kb: Math.round(d.length / 1024), jpeg: d.startsWith('data:image/jpeg') }; });
  check(st.w <= 1600 && st.h <= 1600 && st.jpeg && st.kb < 1500, 'pictures: huge floor picture is downscaled to ≤1600 px JPEG', JSON.stringify(st));
  await pickInput(1, { name: 'coins.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
  check(await toastIs('Please choose a picture'), 'pictures: bad file (text) → friendly error toast');
  check(await ev(p, () => POM.Assets.hasCustom('hero') && localStorage.getItem('pom:shape_hero') === 'fit'), 'pictures: a failed pick keeps the previous picture');
  await pickInput(1, { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  check(await toastIs('could not be opened'), 'pictures: bad file (broken PNG) → friendly error toast');
  await pickInput(2, { name: 'tall.png', mimeType: 'image/png', buffer: imgs.tall });
  check(await toastIs('Picture saved'), 'pictures: a very tall picture for the coin → saved');
  check(await ev(p, () => { const c = POM.Assets.custom.coin; return c.width === c.height; }), 'pictures: a tall picture still makes a square (round) coin');
  await p.click('#slotGrid .slot:nth-child(1) [data-shape=circle]'); await sleep(150);
  check(await ev(p, () => localStorage.getItem('pom:shape_hero') === 'circle'), 'pictures: "Round" turns Dango into a sticker');
  await p.click('#slotGrid .slot:nth-child(1) [data-shape=fit]'); await sleep(150);
  check(await ev(p, () => localStorage.getItem('pom:shape_hero') === 'fit'), 'pictures: "Whole picture" turns it back');
  await p.screenshot({ path: path.join(OUT, 'pictures_cards.png') });
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => ['hero', 'coin', 'ground'].every(s => POM.Assets.hasCustom(s))), 'pictures: custom pictures survive a reload');
  await p.click('#btnPlay'); await waitPhase(p, 'playing');
  await ev(p, () => { __qa.calm(); __qa.coin(120, -60); __qa.coin(-140, -80, 2); const w = POM.debug.world; w.setTarget(w.dango.x + 60, w.dango.y - 10); });
  await sleep(1200);
  const keys = await ev(p, () => ({ cache: [...POM.Assets._cache.keys()].filter(k => k.startsWith('custom:')), bg: Object.keys(POM.Game.renderer._bgCache).filter(k => k.startsWith('cg')), errs: POM.debug.stats.errors }));
  check(keys.cache.some(k => k.startsWith('custom:hero')) && keys.cache.some(k => k.startsWith('custom:coin')), 'pictures: custom Dango and coin are drawn in game', keys.cache.join(','));
  check(keys.bg.length > 0, 'pictures: custom floor is drawn in game');
  check(keys.errs.length === 0, 'pictures: no frame errors while drawing custom pictures', keys.errs[0]);
  await p.screenshot({ path: path.join(OUT, 'pictures_ingame.png') });
  // the magnet with custom coins
  await ev(p, () => { const w = POM.debug.world; w.magnet.on = true; w.magnet.left = 3; w.magnet.dur = 8; __qa.coin(150, 0, 1); __qa.coin(-150, -40, 3); });
  await sleep(800);
  await ev(p, () => { __qa.tumbleOnDango(); });
  await sleep(300);
  await ev(p, () => { const w = POM.debug.world; w.tumbles = []; w.goal = w.got + 1; __qa.coin(); });
  await p.waitForFunction(() => POM.debug.world.level === 1, null, { timeout: 8000 });
  await sleep(1800);
  check(await ev(p, () => POM.debug.stats.errors.length === 0 && Object.keys(POM.Game.renderer._bgCache).some(k => k.startsWith('cg1'))), 'pictures: custom floor also covers the next chapter (page turn), no errors');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.click('#btnPauseMenu'); await sleep(300);
  await p.click('#btnCustomize'); await sleep(300);
  await p.click('#slotGrid .slot:nth-child(1) [data-act=reset]'); await sleep(200);
  st = await ev(p, () => ({ hero: POM.Assets.hasCustom('hero'), coin: POM.Assets.hasCustom('coin'), ls: localStorage.getItem('pom:img_hero'), shape: localStorage.getItem('pom:shape_hero'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent }));
  check(!st.hero && st.coin && st.ls === null && st.shape === null && /Original/.test(st.tag), 'pictures: Reset on Dango restores the original only', JSON.stringify(st));
  await p.click('#btnResetAll'); await sleep(200);
  st = await ev(p, () => ({ any: ['hero', 'coin', 'ground'].some(s => POM.Assets.hasCustom(s)), ls: Object.keys(localStorage).filter(k => /pom:(img|shape)_/.test(k)) }));
  check(!st.any && st.ls.length === 0, 'pictures: Reset all removes every picture', JSON.stringify(st.ls));
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await p.click('#btnPlay'); await waitPhase(p, 'playing'); await sleep(800);
  check(await ev(p, () => [...POM.Assets._cache.keys()].every(k => !k.startsWith('custom:')) && Object.keys(POM.Game.renderer._bgCache).every(k => !k.startsWith('cg')) && POM.debug.stats.errors.length === 0), 'pictures: after Reset all the game draws the original art');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
async function testScoreCard(b) {
  const p = await openPage(b, null, '?mute=1&seed=45', 'scorecard');
  await startManual(p);
  await ev(p, () => { POM.debug.world.score = 345; __qa.forceOver(); });
  await waitMode(p, 'over'); await sleep(800);
  check(await p.isVisible('#btnScoreCard'), 'card: Score Card button on the game-over screen');
  await ev(p, () => __qa.wrapStart());
  await p.click('#btnScoreCard');
  await p.waitForFunction(() => window.__scoreCard, null, { timeout: 10000 }).catch(() => {});
  let sc = await ev(p, () => ({ info: window.__scoreCard, vis: !document.getElementById('scScreen').classList.contains('hidden'), img: document.getElementById('scImg').src, mode: POM.debug.mode, starts: POM.Game.__starts }));
  check(sc.info && sc.info.w === 1080 && sc.info.h === 1350 && sc.info.bytes > 20000, 'card: makes a 1080×1350 PNG', JSON.stringify(sc.info && { w: sc.info.w, h: sc.info.h, bytes: sc.info.bytes }));
  check(sc.info && /I scored 345 in Dango's Lucky Oasis!/.test(sc.info.text) && sc.info.info.score === '345', 'card: share text has the score and game name', sc.info && sc.info.text);
  check(sc.vis && /^blob:/.test(sc.img) && sc.mode === 'over' && sc.starts === 0, 'card: the card preview opens over the game-over screen (no restart)');
  await p.screenshot({ path: path.join(OUT, 'scorecard.png') });
  await p.keyboard.press('Escape'); await sleep(250);
  sc = await ev(p, () => ({ vis: !document.getElementById('scScreen').classList.contains('hidden'), mode: POM.debug.mode, ui: POM.UI.current, foc: document.activeElement && document.activeElement.id }));
  check(!sc.vis && sc.mode === 'over' && sc.ui === 'scrOver', 'card: Esc closes the card only (still on game over)', JSON.stringify(sc));
  check(sc.foc === 'btnScoreCard', 'card: focus returns to the Score Card button', sc.foc);
  // Enter / Space on the focused Score Card button: opens the card, never restarts
  for (const key of ['Enter', 'Space']) {
    await ev(p, () => { __qa.wrapStart(); window.__scoreCard = null; document.getElementById('btnScoreCard').focus(); });
    await p.keyboard.press(key);
    await p.waitForFunction(() => window.__scoreCard && !document.getElementById('scScreen').classList.contains('hidden'), null, { timeout: 5000 }).catch(() => {}); await sleep(100);
    sc = await ev(p, () => ({ card: !!window.__scoreCard, vis: !document.getElementById('scScreen').classList.contains('hidden'), mode: POM.debug.mode, starts: POM.Game.__starts, foc: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }));
    check(sc.card && sc.vis && sc.mode === 'over' && sc.starts === 0, 'card: ' + key + ' on the focused Score Card button opens the card, no restart', JSON.stringify(sc));
    // the card's own focused control (Share… or Save picture) + Enter/Space must not start a new game underneath it
    await ev(p, () => __qa.wrapStart());
    await p.keyboard.press(key); await sleep(400);
    const after = await ev(p, () => ({ mode: POM.debug.mode, starts: POM.Game.__starts, vis: !document.getElementById('scScreen').classList.contains('hidden'), hud: !document.getElementById('hud').classList.contains('hidden') }));
    check(after.starts === 0 && after.mode === 'over', 'card: ' + key + ' on the card\'s focused control (' + sc.foc + ') does not start a game behind the card', JSON.stringify(after));
    if (after.mode !== 'over') {   // the bug happened: go back to a game-over state for the next steps
      await ev(p, () => { document.getElementById('scScreen').classList.add('hidden'); });
      await waitPhase(p, 'playing'); await ev(p, () => { __qa.calm(); POM.debug.world.score = 345; __qa.forceOver(); }); await waitMode(p, 'over'); await sleep(800);
    } else {
      await p.click('#scClose').catch(() => {}); await sleep(200);
    }
  }
  // Close button, then Play Again starts exactly once and hides everything
  await ev(p, () => { window.__scoreCard = null; });
  await p.click('#btnScoreCard'); await p.waitForFunction(() => window.__scoreCard, null, { timeout: 10000 }).catch(() => {});
  await p.click('#scClose'); await sleep(200);
  check(await ev(p, () => document.getElementById('scScreen').classList.contains('hidden')), 'card: Close hides the card');
  await ev(p, () => __qa.wrapStart());
  await p.click('#btnAgain'); await sleep(300);
  check(await ev(p, () => POM.Game.__starts === 1 && POM.debug.mode === 'playing' && __qa.visibleScreens().length === 0), 'card: Play Again after the card starts exactly one clean game');
  // touch: tap the card button on an iPhone
  allErrors.push(...p.errs.filter(e => !/score card/i.test(e)));
  check(p.errs.length === 0, 'card: zero console errors', p.errs.slice(0, 2).join(' | '));
  await closePage(p);
  const t = await openPage(b, { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, '?mute=1&seed=46', 'card-touch');
  await t.tap('#btnPlay'); await waitPhase(t, 'playing'); await ev(t, () => { __qa.calm(); POM.debug.world.score = 1300; __qa.forceOver(); });
  await waitMode(t, 'over'); await sleep(900);
  const bb = await ev(t, () => { const r = document.getElementById('btnScoreCard').getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, H: innerHeight, W: innerWidth }; });
  check(bb.t >= 0 && bb.b <= bb.H && bb.l >= 0 && bb.r <= bb.W, 'card: Score Card button on screen on an iPhone (844×390)', JSON.stringify(bb));
  await ev(t, () => { window.__scoreCard = null; });
  await t.tap('#btnScoreCard');
  await t.waitForFunction(() => window.__scoreCard, null, { timeout: 10000 }).catch(() => {});
  const tc = await ev(t, () => { const pn = document.querySelector('#scScreen .panel').getBoundingClientRect(), cl = document.getElementById('scClose').getBoundingClientRect(); return { card: !!window.__scoreCard, mode: POM.debug.mode, pn: { t: pn.top, b: pn.bottom }, close: { t: cl.top, b: cl.bottom }, H: innerHeight }; });
  check(tc.card && tc.mode === 'over', 'card: tapping Score Card on a phone opens the card', JSON.stringify(tc));
  check(tc.close.b <= tc.H + 0.5 && tc.close.t >= 0, 'card: the card\'s Close button is on screen on an iPhone (844×390)', JSON.stringify(tc));
  await t.screenshot({ path: path.join(OUT, 'scorecard_iphone.png') });
  await t.tap('#scClose'); await sleep(900);
  check(await ev(t, () => POM.debug.mode === 'over' && document.getElementById('scScreen').classList.contains('hidden')), 'card: tapping Close on a phone closes it (no ghost click on Play Again)');
  allErrors.push(...t.errs);
  await closePage(t);
}

// ============================================================================================
const VIEWPORTS = [
  { name: 'desktop_1280x720', w: 1280, h: 720, dpr: 1, touch: false },
  { name: 'iphone_land_844x390', w: 844, h: 390, dpr: 3, touch: true, insets: { top: 0, right: 47, bottom: 21, left: 47 } },
  { name: 'iphone_port_390x844', w: 390, h: 844, dpr: 3, touch: true, insets: { top: 47, right: 0, bottom: 34, left: 0 } },
  { name: 'ipad_1024x768', w: 1024, h: 768, dpr: 2, touch: true },
  { name: 'ipadpro_1366x1024', w: 1366, h: 1024, dpr: 2, touch: true, insets: { top: 24, right: 0, bottom: 20, left: 0 } }
];
async function testLayout(b) {
  for (const v of VIEWPORTS) {
    const p = await openPage(b, { viewport: { width: v.w, height: v.h }, deviceScaleFactor: v.dpr, hasTouch: v.touch, isMobile: v.touch }, '?mute=1&seed=51', v.name);
    const n = v.name;
    // Chromium has no notch: simulate the iPhone safe area on the probe the game reads (env() values are 0 here)
    if (v.insets) {
      await ev(p, I => { const s = document.createElement('style'); s.textContent = `#safeProbe{padding:${I.top}px ${I.right}px ${I.bottom}px ${I.left}px !important}`; document.head.appendChild(s); POM.Game.relayout(); }, v.insets);
    }
    const geo = () => ev(p, () => {
      const R = POM.Game.renderer, s = R.cssScale, H = __qa.hudGeo();
      const nh = POM.debug.world.maxHearts, hx0 = H.right - nh * 28 - 14, mx0 = H.left + 186, mx1 = hx0 - 22;
      const k = H.k || 1, hx = x => H.left + (x - H.left) * k, hy = y => H.top + (y - H.top) * k;
      const rect = (x, y, w, h) => ({ l: (hx(x) + R.ox) * s, t: (hy(y) + R.oy) * s, r: (hx(x + w) + R.ox) * s, b: (hy(y + h) + R.oy) * s });
      const plain = (x, y, w, h) => ({ l: (x + R.ox) * s, t: (y + R.oy) * s, r: (x + w + R.ox) * s, b: (y + h + R.oy) * s });
      const hud = document.getElementById('hud').getBoundingClientRect();
      const c = document.getElementById('game').getBoundingClientRect();
      const A = POM.ARENA;
      return { score: rect(H.left, H.top, 168, 76), hearts: rect(hx0 - 4, H.top, nh * 28 + 22, 42), meter: rect(mx0, H.top, Math.max(120, mx1 - mx0), 42), meterW: mx1 - mx0,
        hud: { l: hud.left, t: hud.top, r: hud.right, b: hud.bottom, w: hud.width }, btn: document.getElementById('btnPause').getBoundingClientRect().width,
        canvas: { w: c.width, h: c.height }, arena: plain(A.x, A.y, A.w, A.h), hudK: k, cssScale: s, backing: [R.c.width, R.c.height], safe: R.insets };
    });
    const inside = (r, W, H, I) => { I = I || { top: 0, right: 0, bottom: 0, left: 0 }; return r.l >= I.left - 0.5 && r.t >= I.top - 0.5 && r.r <= W - I.right + 0.5 && r.b <= H - I.bottom + 0.5; };
    await sleep(1500);
    await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_title.png') });
    const tw = await ev(p, () => { const r = document.querySelector('#scrTitle .title-wrap').getBoundingClientRect(); const pb = document.getElementById('btnPlay').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, play: { l: pb.left, t: pb.top, r: pb.right, b: pb.bottom, h: pb.height } }; });
    check(inside(tw.play, v.w, v.h) && tw.play.h >= 30, n + ': title Play button fully on screen and ≥30 px tall', JSON.stringify(tw.play));
    check(inside(tw, v.w, v.h), n + ': title block fits the screen', JSON.stringify({ t: tw.t | 0, b: tw.b | 0 }));
    for (const id of ['scrHow', 'scrSettings', 'scrCustom']) {
      await ev(p, i => POM.UI.open(i, 'scrTitle'), id); await sleep(350);
      const r = await ev(p, i => {
        const pn = document.querySelector('#' + i + ' .panel'), pr = pn.getBoundingClientRect();
        const btns = [...pn.querySelectorAll('button')].filter(x => x.offsetParent);
        const lastB = btns[btns.length - 1].getBoundingClientRect();
        return { vis: __qa.visibleScreens(), l: pr.left, t: pr.top, r: pr.right, b: pr.bottom, scroll: pn.scrollHeight > pn.clientHeight + 2, sw: pn.scrollWidth > pn.clientWidth + 2, lastVisible: lastB.bottom <= pr.bottom + 1, minBtn: Math.min(...btns.map(x => x.getBoundingClientRect().height)) };
      }, id);
      await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_' + id + '.png') });
      check(r.vis.join() === id, n + ': #' + id + ' is the only visible screen', r.vis.join());
      check(inside(r, v.w, v.h) && !r.sw, n + ': #' + id + ' panel fits the screen (no sideways scroll)', JSON.stringify({ t: r.t | 0, b: r.b | 0, l: r.l | 0, r: r.r | 0, scroll: r.scroll }));
      check(r.lastVisible || r.scroll, n + ': #' + id + ' Done/OK button visible or reachable by scrolling', JSON.stringify({ lastVisible: r.lastVisible, scroll: r.scroll }));
      if (v.touch) check(r.minBtn >= 24, n + ': #' + id + ' smallest button ≥24 px tall (touch)', 'min=' + r.minBtn.toFixed(1));
      await ev(p, () => POM.UI.back()); await sleep(200);
    }
    // in game
    await ev(p, () => POM.Game.startGame());
    const portraitPhone = v.w < v.h && v.touch && Math.min(v.w, v.h) < 600;
    if (!portraitPhone) { await waitPhase(p, 'playing'); await ev(p, () => __qa.calm()); } else await sleep(400);
    if (portraitPhone) {
      check(await p.isVisible('#rotate'), n + ': portrait phone shows the "turn sideways" prompt');
      const t1 = await ev(p, () => POM.debug.world.t); await sleep(300);
      check(await ev(p, () => POM.debug.world.t) === t1, n + ': game waits while the rotate prompt is up');
      await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_rotate.png') });
      await p.tap('#btnRotateOk'); await sleep(300);
      check(!(await p.isVisible('#rotate')) && await ev(p, () => POM.debug.mode === 'playing'), n + ': "Play upright anyway" dismisses it');
      await sleep(300);
      check(await ev(p, () => POM.debug.world.t) > t1, n + ': game runs upright after dismissing');
      await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
    } else {
      check(!(await p.isVisible('#rotate')), n + ': no rotate prompt');
    }
    // show the magnet meter in its "on" state for the screenshot
    await ev(p, () => { const w = POM.debug.world; w.toMagnet = 7; });
    await sleep(500);
    const gm = await geo();
    await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_game.png') });
    check(Math.abs(gm.canvas.w - v.w) < 1 && Math.abs(gm.canvas.h - v.h) < 1, n + ': canvas fills the viewport', JSON.stringify(gm.canvas));
    check(gm.backing[0] * gm.backing[1] <= 1920 * 1080 * 1.05, n + ': canvas backing store ≤ ~1920×1080', gm.backing.join('×'));
    check(inside(gm.hud, v.w, v.h), n + ': HTML HUD buttons inside the screen', JSON.stringify(gm.hud));
    check(gm.btn >= 44 || !v.touch, n + ': HUD buttons ≥ 44 px on touch', 'w=' + gm.btn.toFixed(1));
    check(inside(gm.score, v.w, v.h, v.insets) && inside(gm.hearts, v.w, v.h, v.insets) && inside(gm.meter, v.w, v.h, v.insets), n + ': score + magnet meter, tune meter and hearts inside the safe area', JSON.stringify({ s: gm.score, h: gm.hearts, safe: gm.safe }));
    check(gm.hearts.r <= gm.hud.l + 0.5 || gm.hearts.b <= gm.hud.t || gm.hearts.t >= gm.hud.b, n + ': hearts do not overlap the pause/sound buttons', 'hearts.r=' + gm.hearts.r.toFixed(0) + ' hud.l=' + gm.hud.l.toFixed(0));
    check(gm.meterW >= 120 && gm.meter.r <= gm.hearts.l + 0.5 && gm.score.r <= gm.meter.l + 0.5, n + ': tune meter sits between score and hearts without overlap', 'meterW=' + gm.meterW.toFixed(0));
    check(inside(gm.arena, v.w, v.h), n + ': the whole play arena is on screen', JSON.stringify(gm.arena));
    check(gm.hud.b <= gm.arena.t + 2 || gm.hud.l >= gm.arena.r - 2, n + ': HTML HUD buttons do not cover the play arena', JSON.stringify({ hudB: gm.hud.b | 0, arenaT: gm.arena.t | 0 }));
    // HUD font sizes readable on a phone: the score pill is 42 logical px tall
    check(42 * gm.hudK * gm.cssScale >= 16, n + ': HUD pills ≥ 16 CSS px tall', (42 * gm.hudK * gm.cssScale).toFixed(1) + ' px (HUD ×' + gm.hudK.toFixed(2) + ')');
    if (portraitPhone) check(gm.hudK >= 1.3, n + ': upright phone draws the HUD bigger (≥ ×1.3)', 'k=' + gm.hudK.toFixed(2));
    const [cx, cy] = await toScreen(p, 700, 420);
    const x0 = await ev(p, () => POM.debug.world.dango.x);
    if (v.touch) {
      const cdp = await p.ctxRef.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] }); await holdGame(p, 0.5);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await p.mouse.move(cx, cy); await p.mouse.down(); await holdGame(p, 0.5); await p.mouse.up(); }
    check(await ev(p, () => POM.debug.world.dango.x) > x0 + 60, n + ': holding on the field flies Dango');
    await ev(p, () => POM.Game.pause()); await sleep(300);
    let r = await ev(p, () => { const pr = document.querySelector('#scrPause .panel').getBoundingClientRect(); return { vis: __qa.visibleScreens(), l: pr.left, t: pr.top, r: pr.right, b: pr.bottom }; });
    check(r.vis.join() === 'scrPause' && inside(r, v.w, v.h), n + ': pause panel alone and on screen', JSON.stringify(r));
    await ev(p, () => POM.Game.resume()); await waitPhase(p, 'playing');
    await ev(p, () => __qa.forceOver()); await waitMode(p, 'over'); await sleep(400);
    r = await ev(p, () => { const pn = document.querySelector('#scrOver .panel'), pr = pn.getBoundingClientRect(), a = document.getElementById('btnAgain').getBoundingClientRect(), c = document.getElementById('btnScoreCard').getBoundingClientRect(); return { vis: __qa.visibleScreens(), l: pr.left, t: pr.top, r: pr.right, b: pr.bottom, again: { l: a.left, t: a.top, r: a.right, b: a.bottom }, card: { l: c.left, t: c.top, r: c.right, b: c.bottom }, scroll: pn.scrollHeight > pn.clientHeight + 2 }; });
    await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_over.png') });
    check(r.vis.join() === 'scrOver' && inside(r, v.w, v.h) && inside(r.again, v.w, v.h), n + ': game-over panel and Play Again on screen', JSON.stringify({ t: r.t | 0, b: r.b | 0 }));
    check(inside(r.card, v.w, v.h) || r.scroll, n + ': Score Card button on screen (or reachable by scrolling)', JSON.stringify(r.card));
    if (v.touch) {
      await p.setViewportSize({ width: v.h, height: v.w }); await sleep(500);
      const r2 = await ev(p, () => ({ W: innerWidth, H: innerHeight, c: document.getElementById('game').getBoundingClientRect().width, s: POM.Game.renderer.cssScale, portrait: POM.Game.renderer.portrait }));
      check(Math.abs(r2.c - r2.W) < 1 && r2.portrait === (r2.H > r2.W), n + ': rotating the device re-fits the canvas', JSON.stringify(r2));
      // rotating to portrait mid-game on a phone shows the prompt (the over screen is not a game, so start one)
      await ev(p, () => { POM.Game._rotOk = false; POM.Game.startGame(); }); await sleep(400);
      const rot = await ev(p, () => ({ on: !document.getElementById('rotate').classList.contains('hidden'), portrait: POM.Game.renderer.portrait, min: Math.min(innerWidth, innerHeight) }));
      check(rot.on === (rot.portrait && rot.min < 600), n + ': rotate prompt shown exactly when a phone is upright', JSON.stringify(rot));
    }
    check(await ev(p, () => POM.debug.stats.errors.length === 0), n + ': no frame errors');
    check(p.errs.length === 0, n + ': zero console errors', p.errs.slice(0, 2).join(' | '));
    allErrors.push(...p.errs);
    await closePage(p);
  }
}

// ============================================================================================
async function testLongBot(b) {
  // A: skill-1 bot on Normal (goes deep into later chapters); B: weak bot on Hard (dies often → autorestart path)
  await botRun(b, 'botA', '?autostart=1&bot=1&speed=16&autorestart=1&mute=1&seed=61&diff=normal', BOT_SECONDS, false);
  await botRun(b, 'botB', '?autostart=1&bot=1&speed=16&autorestart=1&mute=1&seed=62&diff=hard&skill=0.15', 30, true);
}
async function botRun(b, tag, query, secs, expectDeaths) {
  const p = await openPage(b, { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, query, tag);
  await ev(p, () => {
    window.__peak = { p: 0, fx: 0, magOn: 0, items: 0, pullMax: 0, mags: 0, turns: 0, lastPrev: -1 };
    const f = () => {
      const R = POM.Game.renderer, W = POM.debug.weather, w = POM.debug.world;
      __peak.p = Math.max(__peak.p, W ? W.particles.length : 0); __peak.fx = Math.max(__peak.fx, R.texts.length + R.rings.length);
      if (w) {
        if (w.magnet.on) __peak.magOn++;
        if (w.magnetItem) __peak.items++;
        __peak.pullMax = Math.max(__peak.pullMax, w.coins.filter(c => c.state === 'pull').length);
        __peak.mags = Math.max(__peak.mags, w.stats.magnets);
        if (w.magnet.on && w.magnet.left > 12.01) __peak.badLeft = w.magnet.left;
        for (const c of w.coins) if (!(isFinite(c.x) && isFinite(c.y) && isFinite(c.z))) __peak.nan = true;
      }
      if (R.vis.prev >= 0 && __peak.lastPrev < 0) __peak.turns++;
      __peak.lastPrev = R.vis.prev;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const samples = [];
  let maxP = 0, maxFx = 0, maxCache = 0, maxBg = 0, maxCoins = 0, maxTumbles = 0;
  const t0 = Date.now();
  let heap0 = null, heapMax = 0;
  while (Date.now() - t0 < secs * 1000) {
    await sleep(1000);
    const s = await ev(p, () => {
      const st = POM.debug.getState(), R = POM.Game.renderer;
      return { p: st.particles, fx: st.fx, level: st.level, mode: st.mode, games: POM.debug.stats.games, errs: POM.debug.stats.errors.length,
        cache: POM.Assets._cache.size, bg: Object.keys(R._bgCache).length, coins: st.coins.length, tumbles: st.tumbles.length, heap: performance.memory ? performance.memory.usedJSHeapSize : 0,
        events: POM.debug.world._events.length, mags: st.stats.magnets, magCoins: st.stats.magnetCoins, missed: st.stats.magnetsMissed, coinsCaught: st.stats.coins };
    });
    samples.push(s);
    maxP = Math.max(maxP, s.p); maxFx = Math.max(maxFx, s.fx); maxCache = Math.max(maxCache, s.cache); maxBg = Math.max(maxBg, s.bg);
    maxCoins = Math.max(maxCoins, s.coins); maxTumbles = Math.max(maxTumbles, s.tumbles);
    if (Date.now() - t0 > 10000 && heap0 == null) heap0 = s.heap;
    heapMax = Math.max(heapMax, s.heap);
  }
  await p.screenshot({ path: path.join(OUT, tag + '_end.png') });
  const last = samples[samples.length - 1];
  const peak = await ev(p, () => __peak); maxP = Math.max(maxP, peak.p); maxFx = Math.max(maxFx, peak.fx);
  const st = await ev(p, () => ({ stats: POM.debug.stats }));
  const maxLevel = Math.max(...samples.map(x => x.level));
  console.log('     ' + tag + ': level now=' + last.level + ' mode=' + last.mode + ' max level=' + maxLevel + ' magnets(max in a run)=' + peak.mags + ' pulledMax=' + peak.pullMax + ' pageTurns=' + peak.turns);
  console.log('     ' + tag + ': games=' + st.stats.games + ' scores=' + JSON.stringify(st.stats.scores.slice(0, 12)) + ' levels=' + JSON.stringify(st.stats.levels.slice(0, 12)));
  console.log('     ' + tag + ': maxParticles=' + maxP + ' maxFx=' + maxFx + ' maxSpriteCache=' + maxCache + ' maxBgCache=' + maxBg + ' maxCoins=' + maxCoins + ' maxTumbles=' + maxTumbles + ' heap0=' + ((heap0 || 0) / 1e6).toFixed(1) + 'MB heapMax=' + (heapMax / 1e6).toFixed(1) + 'MB');
  check(st.stats.errors.length === 0, tag + ': no frame errors in ' + secs + ' s at speed 16', st.stats.errors[0]);
  if (expectDeaths) {
    check(st.stats.games >= 2 && samples.some(x => x.mode === 'playing'), tag + ': autorestart starts new games after game over', 'games=' + st.stats.games);
    check(st.stats.scores.length === st.stats.games && st.stats.times.every(x => x > 0), tag + ': every finished game is recorded');
  } else {
    check(maxLevel >= 4, tag + ': the skill-1 bot finishes the whole story (4 chapters)', 'max level=' + maxLevel);
    check(peak.mags >= 2 && peak.magOn > 0 && peak.pullMax >= 1, tag + ': the bot grabs magnets and coins get pulled', JSON.stringify({ mags: peak.mags, pullMax: peak.pullMax }));
    check(peak.turns >= 3, tag + ': page turns happen between chapters', 'turns=' + peak.turns);
  }
  check(!peak.badLeft, tag + ': magnet time never exceeds 1.5 × magnetTime', String(peak.badLeft || ''));
  check(!peak.nan, tag + ': no NaN coin positions');
  check(maxP <= 260, tag + ': particles ≤ 260', 'max=' + maxP);
  check(maxFx <= 120, tag + ': renderer texts + rings stay bounded (≤120)', 'max=' + maxFx);
  check(maxCache <= 400 && maxBg <= 16, tag + ': sprite / background caches stay bounded', 'sprites=' + maxCache + ' bg=' + maxBg);
  check(maxCoins <= 30 && maxTumbles <= 6, tag + ': entity counts bounded', 'coins=' + maxCoins + ' tumbles=' + maxTumbles);
  check(samples.every(s => s.events <= 2), tag + ': world event queue is drained every frame', 'max queued=' + Math.max(...samples.map(s => s.events)));
  check(!heap0 || heapMax < heap0 * 1.8 + 30e6, tag + ': JS heap does not grow without bound', ((heap0 || 0) / 1e6).toFixed(1) + ' → max ' + (heapMax / 1e6).toFixed(1) + ' MB');
  check(p.errs.length === 0, tag + ': zero console errors', p.errs.slice(0, 2).join(' | '));
  check(await ev(p, () => Object.keys(localStorage).every(k => !k.startsWith('pom:best_'))), tag + ': bot games never write a best score');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
server.listen(0, async () => {
  BASE = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await chromium.launch();
  const groups = [['boot', testBootAndMenus], ['input', testInput], ['rules', testRules], ['persist', testPersistence], ['pictures', testPictures], ['card', testScoreCard], ['layout', testLayout], ['bot', testLongBot]];
  for (const [g, fn] of groups) {
    if (!want(g)) continue;
    console.log('--- ' + g);
    try { await fn(b); } catch (e) { check(false, g + ': exception', String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); }
  }
  check(allErrors.length === 0, 'all: zero console errors across the suite', allErrors.slice(0, 5).join(' | '));
  await b.close(); server.close();
  console.log(`\n${pass} passed, ${fails} failed`);
  if (fails) { console.log('FAILED:\n  ' + failed.join('\n  ')); }
  console.log(fails ? 'FUNCTIONAL FAILED' : 'FUNCTIONAL PASSED');
  process.exit(fails ? 1 : 0);
});
