// Functional QA suite for Juni's Rooftop Serenade (report-only: never edits game/).
// Covers boot, every menu (title, how to play, settings, customise, pause, game over), every input method (mouse hold,
// touch pointer, arrows/WASD, Esc/P/M), note scoring/combo, HOOT THE OWL (the twist: combo 5, helper catches, leave,
// cooldown, HUD meter), cocoa, pinch/hearts/game over, the four seasons (names, calendar flip, ambience), pause/blur
// rules, settings + best-score persistence (frn: prefix, test flags never saved), Change Pictures (setInputFiles, bad
// files, huge image, reset), the Score Card, layout on iPhone/iPad sizes (hasTouch/isMobile, DPR 2–3, rotate prompt),
// focus/double-trigger bugs and a long bot run at speed 16 with autorestart.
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
const SEASONS = ['Spring · Blossom Rooftops', 'Summer · Lantern Terrace', 'Autumn · Windy Chimneys', 'Winter · Snowy Skyline'];
const SHORT = ['Spring', 'Summer', 'Autumn', 'Winter'];
const AMB = [['petal', 'glint'], ['firefly', 'glint'], ['leaf'], ['snow', 'wisp']];

// In-page helpers (installed before the game scripts run; they only read FRN lazily).
const HELPERS = () => {
  window.__qa = {
    w: () => FRN.debug.world,
    // a resting note on the roof at Juni + (dx, dy) (default: on her ground point → caught next sub-step)
    note(dx = 0, dy = 0, kind = 0, w, abs) {
      w = w || FRN.debug.world; const T = w.juni, x = abs ? dx : T.x + dx, y = abs ? dy : T.y + dy;
      const n = { id: ++w._nid, kind, x, y, z: 0, vx: 0, vy: 0, vz: 0, prevX: x, prevY: y, prevZ: 0, state: 'ground', age: 0, life: 30, src: 'pop',
        rot: 0, prevRot: 0, rotV: 0, bounces: 1, landX: x, landY: y, claim: null, _bx: x, _by: y, _gt: 1, _fa: 0 };
      w.notes.push(n); return n;
    },
    // a chasing soot right on top of Juni → pinch on the next sub-step
    sootOnJuni(w) {
      w = w || FRN.debug.world;
      const k = w._spawnSoot(); w._sootsLeft++;
      k.state = 'chase'; k.stateT = 0; k._modeT = 99; k.x = k.prevX = w.juni.x + 2; k.y = k.prevY = w.juni.y; k.vx = k.vy = 0; k.z = k.prevZ = 0;
      return k;
    },
    calm(w) {   // no spawns, no soots: a quiet world for rule checks
      w = w || FRN.debug.world;
      w.soots = []; w._sootsLeft = 0; w._popTimer = 1e9; w.maker.next = 1e9; w.maker.rumbleT = 0; w._cocoaT = 1e9; w.notes = []; w.cocoa = null;
    },
    forceOver() {
      const w = FRN.debug.world; w.hearts = 1; w.invulnT = 0; if (w.juni.state === 'hurt') w.juni.state = 'idle';
      __qa.sootOnJuni(w);
    },
    visibleScreens() { return [...document.querySelectorAll('.screen')].filter(s => !s.classList.contains('hidden') && getComputedStyle(s).display !== 'none').map(s => s.id); },
    wrapStart() {
      const G = FRN.Game; if (G.__wrapped) { G.__starts = 0; return; }
      const o = G.startGame; G.__starts = 0; G.__wrapped = true;
      G.startGame = function () { G.__starts++; return o.apply(this, arguments); };
    },
    hudGeo() { return FRN.Game.renderer.hudLayout(FRN.debug.world); },
    // pixels of the Hoot meter (under the score pill: x left+28…left+160, y top+50…top+76), stored under a name
    _sig: {},
    meterSig(name) {
      const R = FRN.Game.renderer, H = __qa.hudGeo(), p = R.px, g = R.c.getContext('2d');
      const k = H.k || 1, x0 = Math.round((H.left + 28 * k + R.ox) * p), y0 = Math.round((H.top + 50 * k + R.oy) * p), w = Math.round(132 * k * p), h = Math.round(26 * k * p);
      __qa._sig[name] = g.getImageData(x0, y0, w, h).data; return w * h;
    },
    diff(a, b) { const A = __qa._sig[a], B = __qa._sig[b]; let s = 0; for (let i = 0; i < A.length; i++) s += Math.abs(A[i] - B[i]); return s / A.length; },
    // record calendar-flip frames (renderer.vis) every animation frame
    watchTurn() {
      window.__turn = [];
      const f = () => { const V = FRN.Game.renderer.vis; if (V.prev >= 0) __turn.push({ prev: V.prev, cur: V.cur, k: +V.k.toFixed(3) }); if (__turn.length < 5000) requestAnimationFrame(f); };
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
  await p.waitForFunction(m => window.FRN && FRN.debug && FRN.debug.mode === m, mode || (/autostart=1|bot=1/.test(query || '') ? 'playing' : 'title'), { timeout: 15000 });
}
const waitPhase = (p, ph, t) => p.waitForFunction(x => FRN.debug.world && FRN.debug.world.phase === x, ph, { timeout: t || 15000 });
const waitMode = (p, m, t) => p.waitForFunction(x => FRN.debug.mode === x, m, { timeout: t || 15000 });
const ev = (p, fn, a) => p.evaluate(fn, a);
// wait for N seconds of GAME time (robust on a loaded machine where real-time sleeps drift)
async function holdGame(p, secs, to) {
  const t0 = await ev(p, () => FRN.debug.world.t);
  await p.waitForFunction(a => FRN.debug.world.t >= a, t0 + secs, { timeout: to || 20000, polling: 'raf' });
}
async function toScreen(p, lx, ly) {
  const box = await p.locator('#game').boundingBox();
  const R = await ev(p, () => ({ s: FRN.Game.renderer.cssScale, ox: FRN.Game.renderer.ox, oy: FRN.Game.renderer.oy }));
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
  check(await ev(p, () => document.title) === "Juni's Rooftop Serenade", 'boot: page title is the game name');
  check(await ev(p, () => FRN.debug.world.t > 1 && !!FRN.debug.world.juni && !!FRN.debug.world.hoot && FRN.debug.world.hoot.state !== undefined), 'boot: attract demo runs behind the title (world with Hoot)');
  check(await ev(p, () => !('magnet' in FRN.debug.world) && !('magnetItem' in FRN.debug.world) && !('toMagnet' in FRN.debug.world) && Object.keys(FRN.CONFIG).every(k => !/magnet/i.test(k))), 'boot: the forked magnet is gone from the world and CONFIG');
  check(await ev(p, () => FRN.ZONES.join() === 'spring,summer,autumn,winter'), 'boot: four seasons spring/summer/autumn/winter');
  check(await ev(p, () => FRN.debug.mode === 'title' && document.getElementById('hud').classList.contains('hidden')), 'boot: HUD hidden on the title');
  check(await ev(p, () => FRN.debug.stats.errors.length === 0), 'boot: no frame errors');
  check(p.errs.length === 0, 'boot: zero console errors / failed requests', p.errs.slice(0, 3).join(' | '));
  const how = await ev(p, () => document.getElementById('scrHow').textContent);
  check(/Hoot/.test(how) && /5 in a row/.test(how) && !/magnet/i.test(how), 'menu: How to Play explains Hoot (5 in a row), no magnet', how.replace(/\s+/g, ' ').slice(0, 80));
  const allText = await ev(p, () => document.body.innerText + ' ' + document.querySelector('meta[name=description]').content);
  check(!/magnet|panda|oasis|dango|melon|tumble/i.test(allText), 'menu: no leftover words from the forked game in the page text');

  // title sub-menus: open with click, close with the back button and with Escape
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await p.click(btn); await sleep(300);
    check((await ev(p, () => __qa.visibleScreens())).join() === scr, 'menu: ' + btn + ' opens only #' + scr);
    await p.click('#' + scr + ' .btn-back'); await sleep(250);
    check(await p.isVisible('#scrTitle') && !(await p.isVisible('#' + scr)), 'menu: #' + scr + ' back button returns to title');
    await p.click(btn); await sleep(300);
    await p.keyboard.press('Escape'); await sleep(250);
    check(await p.isVisible('#scrTitle'), 'menu: Escape closes #' + scr);
    await p.click(btn); await sleep(300);
    await p.keyboard.press('KeyP'); await sleep(250);
    check(await p.isVisible('#scrTitle'), 'menu: P closes #' + scr + ' too');
  }
  check(await ev(p, () => document.querySelector('#setVolume') !== null), 'menu: Settings has the Volume slider (extras.js)');
  check(await ev(p, () => document.getElementById('btnQuit').classList.contains('hidden')), 'menu: Quit is hidden in the browser (only in the Windows app)');

  // pause menu
  await startManual(p);
  check(await ev(p, () => FRN.debug.mode === 'playing' && !document.getElementById('hud').classList.contains('hidden')), 'menu: Play starts a game with the HUD shown');
  await p.click('#btnPause'); await sleep(250);
  check(await ev(p, () => FRN.debug.mode === 'paused') && await p.isVisible('#scrPause'), 'pause: HUD pause button opens the pause screen');
  check(await ev(p, () => document.getElementById('hud').classList.contains('hidden')), 'pause: HUD buttons hidden while paused');
  const t0 = await ev(p, () => FRN.debug.world.t); await sleep(400);
  check(await ev(p, () => FRN.debug.world.t) === t0, 'pause: the world is frozen while paused');
  await p.click('#btnResume'); await sleep(250);
  check(await ev(p, () => FRN.debug.mode === 'playing') && !(await p.isVisible('#scrPause')), 'pause: Resume continues');
  await sleep(200);
  check(await ev(p, () => FRN.debug.world.t) > t0, 'pause: world runs again after Resume');
  await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => FRN.debug.mode === 'paused'), 'pause: Esc pauses');
  await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => FRN.debug.mode === 'playing'), 'pause: Esc on the pause screen resumes');
  await p.keyboard.press('KeyP'); await sleep(200);
  check(await ev(p, () => FRN.debug.mode === 'paused'), 'pause: P pauses');
  await p.keyboard.press('KeyP'); await sleep(200);
  check(await ev(p, () => FRN.debug.mode === 'playing'), 'pause: P on the pause screen resumes');
  // Restart: a fresh run (score, combo and Hoot reset)
  await ev(p, () => { const w = FRN.debug.world; w.score = 777; w.combo = 4; w.comboT = 5; w._hootEnter(); });
  await p.keyboard.press('KeyP'); await sleep(200);
  await p.click('#btnRestart'); await sleep(300);
  check(await ev(p, () => { const w = FRN.debug.world; return FRN.debug.mode === 'playing' && w.score === 0 && w.combo === 0 && w.hoot.state === 'off' && w.stats.hoots === 0 && w.t < 1.5; }), 'pause: Restart starts a fresh run (score, combo and Hoot reset)');
  // Settings from pause → back returns to pause
  await waitPhase(p, 'playing');
  await p.click('#btnPause'); await sleep(250);
  await p.click('#btnPauseSettings'); await sleep(250);
  check((await ev(p, () => __qa.visibleScreens())).join() === 'scrSettings', 'pause: Settings opens from pause');
  await p.click('#scrSettings .btn-back'); await sleep(250);
  check(await p.isVisible('#scrPause') && await ev(p, () => FRN.debug.mode === 'paused'), 'pause: Settings Done returns to the pause screen (still paused)');
  await p.click('#btnPauseSettings'); await sleep(250);
  await p.keyboard.press('Escape'); await sleep(200);
  check(await p.isVisible('#scrPause') && await ev(p, () => FRN.debug.mode === 'paused'), 'pause: Esc in Settings (from pause) goes back to the pause screen');
  await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => FRN.debug.mode === 'playing'), 'pause: Esc resumes after visiting Settings');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.click('#btnPauseMenu'); await sleep(300);
  check(await ev(p, () => FRN.debug.mode === 'title') && await p.isVisible('#scrTitle') && await ev(p, () => document.getElementById('hud').classList.contains('hidden')), 'pause: Main Menu returns to the title, HUD hidden');

  // game over: Play Again / Menu, and the 0.7 s restart lock
  await startManual(p);
  await ev(p, () => {
    const G = FRN.Game, o = G.gameOver; window.__lock = null;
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
  const ostats = await ev(p, () => document.getElementById('overStats').textContent);
  check(/Hoot visits:/.test(ostats) && /Hoot catches:/.test(ostats) && /Reached: Spring · Blossom Rooftops/.test(ostats), 'over: stats show Hoot visits/catches and the season reached', ostats);
  check(await ev(p, () => /Nap time/.test(document.querySelector('#scrOver h2').textContent)), 'over: the title says "Nap time!" (kid-friendly)');
  await sleep(800);
  await p.click('#btnAgain'); await sleep(300);
  check(await ev(p, () => FRN.debug.mode === 'playing' && FRN.debug.world.score === 0), 'over: Play Again starts a new run after the lock');
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => __qa.forceOver());
  await waitMode(p, 'over');
  await sleep(800);
  await p.click('#btnOverMenu'); await sleep(300);
  check(await ev(p, () => FRN.debug.mode === 'title') && await p.isVisible('#scrTitle'), 'over: Menu returns to the title');
  check(await ev(p, () => FRN.debug.stats.errors.length === 0), 'menus: no frame errors');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
async function testInput(b) {
  const p = await openPage(b, null, '?mute=1&seed=11', 'input');
  await startManual(p);
  const juni = () => ev(p, () => ({ x: FRN.debug.world.juni.x, y: FRN.debug.world.juni.y, vx: FRN.debug.world.juni.vx, vy: FRN.debug.world.juni.vy, target: FRN.debug.world.target, axis: FRN.debug.world.axis }));
  // mouse hold
  let s = await juni();
  let [mx, my] = await toScreen(p, s.x + 280, s.y - 40);
  await p.mouse.move(mx, my); await p.mouse.down();
  await sleep(100);
  let a = await juni();
  check(a.target && Math.abs(a.target.x - (s.x + 280)) < 3 && Math.abs(a.target.y - (s.y - 40 + 18)) < 3, 'input: mouse down sets the target (mouse points at the fox: +18 px)', a.target && (a.target.x.toFixed(1) + ',' + a.target.y.toFixed(1)));
  await holdGame(p, 0.6);
  a = await juni();
  check(a.x > s.x + 80, 'input: holding the mouse trots Juni towards it', s.x.toFixed(0) + ' -> ' + a.x.toFixed(0));
  [mx, my] = await toScreen(p, a.x - 250, a.y - 60);
  await p.mouse.move(mx, my, { steps: 4 }); await sleep(80);
  const d = await juni();
  check(d.target && d.target.x < a.x - 200, 'input: dragging the mouse updates the target', d.target && d.target.x.toFixed(0));
  await holdGame(p, 0.5);
  const d2 = await juni();
  check(d2.x < d.x - 40, 'input: Juni turns and follows the dragged target', d.x.toFixed(0) + ' -> ' + d2.x.toFixed(0));
  await p.mouse.up(); await sleep(50);
  const u = await juni();
  check(u.target === null, 'input: mouse release clears the target');
  await holdGame(p, 0.3);
  const u2 = await juni(); await holdGame(p, 0.2); const u3 = await juni();
  check(Math.hypot(u3.x - u2.x, u3.y - u2.y) < 1 && Math.hypot(u3.vx, u3.vy) < 1, 'input: the fox stops quickly after release (no glide)', 'moved ' + Math.hypot(u3.x - u2.x, u3.y - u2.y).toFixed(2));
  // right mouse button never moves
  [mx, my] = await toScreen(p, 300, 300);
  await p.mouse.move(mx, my); await p.mouse.down({ button: 'right' }); await sleep(80);
  check(await ev(p, () => FRN.debug.world.target === null), 'input: right mouse button does not set a target');
  await p.mouse.up({ button: 'right' });
  // arrow keys + WASD
  for (const [key, ax, ay] of [['ArrowRight', 1, 0], ['ArrowLeft', -1, 0], ['ArrowUp', 0, -1], ['ArrowDown', 0, 1], ['KeyD', 1, 0], ['KeyA', -1, 0], ['KeyW', 0, -1], ['KeyS', 0, 1]]) {
    await ev(p, () => { const w = FRN.debug.world; w.juni.x = w.juni.prevX = 640; w.juni.y = w.juni.prevY = 430; w.juni.vx = w.juni.vy = 0; });
    await p.keyboard.down(key); await holdGame(p, 0.26);
    const k = await juni();
    await p.keyboard.up(key); await sleep(30);
    const k2 = await juni();
    const moved = (k.x - 640) * ax + (k.y - 430) * ay;
    check(k.axis.x === ax && k.axis.y === ay && moved > 25 && k2.axis.x === 0 && k2.axis.y === 0, 'input: key ' + key + ' trots Juni and stops on release', 'moved ' + moved.toFixed(0));
  }
  // diagonal
  await ev(p, () => { const w = FRN.debug.world; w.juni.x = w.juni.prevX = 400; w.juni.y = w.juni.prevY = 460; w.juni.vx = w.juni.vy = 0; });
  await p.keyboard.down('ArrowUp'); await p.keyboard.down('ArrowRight'); await holdGame(p, 0.35);
  const dg = await juni();
  const sp = Math.hypot(dg.vx, dg.vy), max = await ev(p, () => FRN.debug.world.diff.speed);
  check(Math.abs(dg.axis.x - Math.SQRT1_2) < 1e-3 && Math.abs(dg.axis.y + Math.SQRT1_2) < 1e-3, 'input: diagonal keys give a normalised axis', JSON.stringify(dg.axis));
  check(dg.x > 420 && dg.y < 440 && sp <= max + 1, 'input: diagonal trots up-right, not faster than straight', 'speed ' + sp.toFixed(0) + ' / ' + max);
  // window blur clears keys and pauses
  await ev(p, () => window.dispatchEvent(new Event('blur')));
  await sleep(100);
  const bl = await ev(p, () => ({ mode: FRN.debug.mode, axis: FRN.debug.world.axis }));
  check(bl.mode === 'paused', 'input: window blur pauses the game');
  check(bl.axis.x === 0 && bl.axis.y === 0, 'input: window blur releases held keys');
  await p.click('#btnResume'); await sleep(300);
  const afterRes = await juni(); await holdGame(p, 0.25); const afterRes2 = await juni();
  check(Math.hypot(afterRes2.x - afterRes.x, afterRes2.y - afterRes.y) < 1, 'input: no "stuck key" trotting after blur + resume');
  await p.keyboard.up('ArrowUp'); await p.keyboard.up('ArrowRight');
  // blur while a mouse is held: target released, no stuck steering after resume
  [mx, my] = await toScreen(p, 200, 200);
  await p.mouse.move(mx, my); await p.mouse.down(); await sleep(80);
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(80);
  await p.mouse.up();
  check(await ev(p, () => FRN.debug.mode === 'paused' && FRN.debug.world.target === null), 'input: blur while holding the mouse pauses and drops the target');
  await p.click('#btnResume'); await sleep(250);
  // visibilitychange
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  check(await ev(p, () => FRN.debug.mode === 'paused'), 'input: visibilitychange (hidden) pauses the game');
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(100);
  check(await ev(p, () => FRN.debug.mode === 'paused'), 'input: becoming visible again stays paused (child resumes)');
  await p.click('#btnResume'); await sleep(200);
  // M toggles sound in play
  const m0 = await ev(p, () => FRN.Game.settings.muted || FRN.Game.urlMute);
  await p.keyboard.press('KeyM'); await sleep(100);
  const m1 = await ev(p, () => FRN.Game.settings.muted || FRN.Game.urlMute);
  await p.keyboard.press('KeyM'); await sleep(100);
  const m2 = await ev(p, () => FRN.Game.settings.muted || FRN.Game.urlMute);
  check(m0 === true && m1 === false && m2 === true && await ev(p, () => FRN.debug.mode === 'playing'), 'input: M toggles the sound during play (no pause)', [m0, m1, m2].join('→'));
  check(await ev(p, () => !document.getElementById('toast').classList.contains('hidden') && /Sound (on|off)/.test(document.getElementById('toast').textContent)), 'input: M shows a "Sound on/off" toast');
  // HUD buttons never move Juni (mouse)
  await ev(p, () => FRN.debug.world.clearTarget());
  const pb = await p.locator('#btnPause').boundingBox();
  await p.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await p.mouse.down(); await sleep(80);
  check(await ev(p, () => FRN.debug.world.target === null), 'input: pointerdown on #btnPause does not set a target (mouse)');
  await p.mouse.up(); await sleep(200);
  check(await ev(p, () => FRN.debug.mode === 'paused'), 'input: clicking #btnPause pauses');
  await p.click('#btnResume'); await sleep(200);
  const mb = await p.locator('#btnMuteHud').boundingBox();
  const mutedBefore = await ev(p, () => FRN.Game.settings.muted || FRN.Game.urlMute);
  await p.mouse.move(mb.x + mb.width / 2, mb.y + mb.height / 2); await p.mouse.down(); await sleep(80);
  check(await ev(p, () => FRN.debug.world.target === null), 'input: pointerdown on #btnMuteHud does not set a target');
  await p.mouse.up(); await sleep(100);
  const mutedAfter = await ev(p, () => FRN.Game.settings.muted || FRN.Game.urlMute);
  check(mutedAfter === !mutedBefore, 'input: HUD sound button toggles the sound');
  // focus left on the HUD sound button after the click: Space / Enter must not toggle it again
  const focMute = await ev(p, () => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Space'); await sleep(120); await p.keyboard.press('Enter'); await sleep(120);
  check(await ev(p, () => FRN.Game.settings.muted || FRN.Game.urlMute) === mutedAfter && await ev(p, () => FRN.debug.mode === 'playing'), 'input: Space/Enter after clicking the HUD sound button do not re-toggle it', 'focus=' + focMute);
  await p.click('#btnMuteHud'); await sleep(100);
  // Enter / Space during play do nothing
  await ev(p, () => __qa.wrapStart());
  await p.keyboard.press('Enter'); await p.keyboard.press('Space'); await sleep(200);
  check(await ev(p, () => FRN.Game.__starts === 0 && FRN.debug.mode === 'playing'), 'input: Enter/Space during play do not restart or pause');
  // Space / Enter after Resume: the focused Resume button must not re-trigger
  await p.click('#btnPause'); await sleep(200); await p.click('#btnResume'); await sleep(250);
  const foc = await ev(p, () => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Space'); await sleep(200);
  check(await ev(p, () => FRN.debug.mode === 'playing'), 'input: Space after Resume does not re-press a focused button', 'focus=' + foc);
  // pause screen: the auto-focused Resume + Enter resumes exactly once (no restart)
  await p.keyboard.press('Escape'); await sleep(250);
  await ev(p, () => __qa.wrapStart());
  const focP = await ev(p, () => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Enter'); await sleep(250);
  check(await ev(p, () => FRN.debug.mode === 'playing' && FRN.Game.__starts === 0), 'input: Enter on the pause screen (focus ' + focP + ') resumes, no restart');
  // Space / Enter on a focused title button: exactly one start
  for (const key of ['Enter', 'Space']) {
    await ev(p, () => FRN.Game.toTitle()); await sleep(200);
    await ev(p, () => __qa.wrapStart());
    await p.focus('#btnPlay');
    await p.keyboard.press(key); await sleep(400);
    check(await ev(p, () => FRN.Game.__starts === 1 && FRN.debug.mode === 'playing'), 'input: ' + key + ' on focused Play starts exactly once', 'starts=' + await ev(p, () => FRN.Game.__starts));
  }
  // Space on a focused secondary title button opens that menu only (no game start)
  for (const [btn, scr] of [['#btnHow', 'scrHow'], ['#btnSettings', 'scrSettings'], ['#btnCustomize', 'scrCustom']]) {
    await ev(p, () => FRN.Game.toTitle()); await sleep(200);
    await ev(p, () => __qa.wrapStart());
    await p.focus(btn); await p.keyboard.press('Space'); await sleep(300);
    check(await ev(p, s => FRN.Game.__starts === 0 && FRN.UI.current === s, scr), 'input: Space on focused ' + btn + ' opens it, no start');
    await p.keyboard.press('Escape'); await sleep(200);
  }
  // Enter on a focused "Done" (Settings) goes back, does not start a game
  await ev(p, () => FRN.Game.toTitle()); await sleep(200);
  await p.click('#btnSettings'); await sleep(350);
  await ev(p, () => __qa.wrapStart());
  await p.keyboard.press('Enter'); await sleep(300);
  check(await ev(p, () => FRN.Game.__starts === 0 && FRN.UI.current === 'scrTitle'), 'input: Enter on the auto-focused Done (Settings) closes it only');
  // Enter on the title with nothing focused starts the game
  await ev(p, () => { document.activeElement && document.activeElement.blur(); __qa.wrapStart(); }); await sleep(100);
  await p.keyboard.press('Enter'); await sleep(300);
  check(await ev(p, () => FRN.Game.__starts === 1 && FRN.debug.mode === 'playing'), 'input: Enter on the title (no focus) starts exactly once');
  // over screen: Enter / Space on the auto-focused Play Again → exactly one start
  for (const key of ['Enter', 'Space']) {
    await ev(p, () => FRN.Game.startGame()); await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
    await ev(p, () => __qa.forceOver()); await waitMode(p, 'over'); await sleep(800);
    await ev(p, () => __qa.wrapStart());
    const f = await ev(p, () => document.activeElement && document.activeElement.id);
    await p.keyboard.press(key); await sleep(400);
    check(await ev(p, () => FRN.Game.__starts === 1 && FRN.debug.mode === 'playing'), 'input: ' + key + ' on game over (focus ' + f + ') restarts exactly once', 'starts=' + await ev(p, () => FRN.Game.__starts));
  }
  // over screen: Enter on focused Menu goes to the menu, does not restart
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => __qa.forceOver()); await waitMode(p, 'over'); await sleep(800);
  await ev(p, () => __qa.wrapStart());
  await p.focus('#btnOverMenu'); await p.keyboard.press('Enter'); await sleep(300);
  check(await ev(p, () => FRN.Game.__starts === 0 && FRN.debug.mode === 'title'), 'input: Enter on focused Menu (game over) goes to the title only');
  // a held arrow key on the game-over screen does not leak into the next run
  await ev(p, () => FRN.Game.startGame()); await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await p.keyboard.down('ArrowLeft'); await sleep(60);
  await ev(p, () => __qa.forceOver()); await waitMode(p, 'over'); await sleep(800);
  await p.keyboard.up('ArrowLeft');
  await p.keyboard.press('Enter'); await waitPhase(p, 'playing');
  check(await ev(p, () => FRN.debug.world.axis.x === 0 && FRN.debug.world.axis.y === 0), 'input: no stuck axis in the new run after keys held across game over');
  check(await ev(p, () => FRN.debug.stats.errors.length === 0), 'input: no frame errors');
  allErrors.push(...p.errs);
  await closePage(p);

  // ---- touch (iPad-like, hasTouch) ----
  const t = await openPage(b, { viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 }, '?mute=1&seed=12', 'touch');
  check(await ev(t, () => FRN.Game.isTouch && document.body.classList.contains('touch')), 'touch: game detects a touch device');
  check(await ev(t, () => getComputedStyle(document.querySelector('#scrHow .touch-only')).display !== 'none' && getComputedStyle(document.querySelector('#scrHow .kb-only')).display === 'none'), 'touch: How to Play shows the finger hint, hides keyboard hints');
  await t.tap('#btnPlay');
  await waitPhase(t, 'playing'); await ev(t, () => __qa.calm());
  const cdp = await t.ctxRef.newCDPSession(t);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const s0 = await ev(t, () => ({ x: FRN.debug.world.juni.x, y: FRN.debug.world.juni.y }));
  let [tx, ty] = await toScreen(t, s0.x + 260, s0.y - 30);
  await touch('touchStart', [{ x: tx, y: ty, id: 1 }]); await sleep(100);
  let tt = await ev(t, () => FRN.debug.world.target);
  check(tt && Math.abs(tt.x - (s0.x + 260)) < 3 && Math.abs(tt.y - (s0.y - 30 - 10)) < 3, 'touch: finger down sets a target just above the finger', tt && (tt.x.toFixed(0) + ',' + tt.y.toFixed(0)));
  await holdGame(t, 0.6);
  const s1 = await ev(t, () => ({ x: FRN.debug.world.juni.x, y: FRN.debug.world.juni.y }));
  check(s1.x > s0.x + 80, 'touch: holding a finger trots Juni', s0.x.toFixed(0) + ' -> ' + s1.x.toFixed(0));
  [tx, ty] = await toScreen(t, s1.x - 250, s1.y - 40);
  for (let i = 1; i <= 4; i++) await touch('touchMove', [{ x: tx + (4 - i) * 30, y: ty, id: 1 }]);
  await sleep(80);
  tt = await ev(t, () => FRN.debug.world.target);
  check(tt && tt.x < s1.x - 200, 'touch: dragging the finger updates the target', tt && tt.x.toFixed(0));
  await touch('touchEnd', []); await sleep(60);
  check(await ev(t, () => FRN.debug.world.target === null), 'touch: lifting the finger clears the target');
  // a second finger tapping Pause while the first steers
  [tx, ty] = await toScreen(t, 600, 420);
  await touch('touchStart', [{ x: tx, y: ty, id: 1 }]); await sleep(80);
  const pbt = await t.locator('#btnPause').boundingBox();
  const px = pbt.x + pbt.width / 2, py = pbt.y + pbt.height / 2;
  const tgtBefore = await ev(t, () => FRN.debug.world.target);
  await touch('touchStart', [{ x: tx, y: ty, id: 1 }, { x: px, y: py, id: 2 }]); await sleep(60);
  const tgtDuring = await ev(t, () => FRN.debug.world.target);
  check(tgtDuring && tgtBefore && Math.abs(tgtDuring.x - tgtBefore.x) < 1, 'touch: a 2nd finger on #btnPause does not retarget Juni');
  await touch('touchEnd', []); await sleep(100);
  check(await ev(t, () => FRN.debug.mode === 'paused'), 'touch: 2nd-finger tap on #btnPause pauses while steering');
  check(await ev(t, () => FRN.debug.world.target === null), 'touch: pause clears the target');
  await t.tap('#btnResume'); await sleep(250);
  check(await ev(t, () => FRN.debug.mode === 'playing'), 'touch: tap Resume');
  await touch('touchStart', [{ x: px, y: py, id: 3 }]); await sleep(60);
  check(await ev(t, () => FRN.debug.world.target === null), 'touch: finger down on #btnPause does not set a target');
  await touch('touchEnd', []); await sleep(250);
  check(await ev(t, () => FRN.debug.mode === 'paused'), 'touch: tapping #btnPause pauses');
  await sleep(700);
  check(await ev(t, () => FRN.debug.mode === 'paused' && FRN.UI.current === 'scrPause'), 'touch: no ghost click after tapping Pause');
  // ghost click: tapping "How to Play" must not also press "OK, let's play!" that appears under the finger
  await t.tap('#btnPauseMenu'); await sleep(400);
  await t.tap('#btnHow'); await sleep(900);
  check(await ev(t, () => FRN.UI.current === 'scrHow' && FRN.debug.mode === 'title'), 'touch: tapping How to Play does not ghost-click its OK button');
  await t.tap('#scrHow .btn-back'); await sleep(300);
  // touch on the title (attract demo) never steers the demo bot or starts a game
  const [ttx, tty] = await toScreen(t, 200, 450);
  await touch('touchStart', [{ x: ttx, y: tty, id: 4 }]); await sleep(60);
  check(await ev(t, () => FRN.debug.mode === 'title' && FRN.debug.world.target === null || FRN.debug.mode === 'title'), 'touch: touching the title background does not start a game');
  await touch('touchEnd', []);
  // touch pointer via Playwright's tap on the field: a quick tap moves only a little, no errors
  await t.tap('#btnPlay'); await waitPhase(t, 'playing'); await ev(t, () => __qa.calm());
  const [qx, qy] = await toScreen(t, 300, 300);
  await t.touchscreen.tap(qx, qy); await sleep(150);
  check(await ev(t, () => FRN.debug.world.target === null && FRN.debug.mode === 'playing'), 'touch: a quick tap on the field leaves no target behind');
  check(await ev(t, () => FRN.debug.stats.errors.length === 0), 'touch: no frame errors');
  allErrors.push(...t.errs);
  await closePage(t);
}

// ============================================================================================
async function testRules(b) {
  const p = await openPage(b, null, '?mute=1&seed=21', 'rules');
  // headless World inside the page (same code the game runs), quiet so only our notes/soots matter
  const r = await ev(p, () => {
    const out = {}, step = 1 / 120, C = FRN.CONFIG;
    const adv = (w, t, acc) => { while (t > 1e-9) { const d = Math.min(0.05, t); w.update(d); t -= d; const e = w.drainEvents(); if (acc) acc.push(...e); } };
    const W = (diff, seed) => { const w = new FRN.World({ seed: seed || 9, difficulty: diff || 'normal', level: 0 }); adv(w, 1.3); w.drainEvents(); __qa.calm(w); return w; };
    const put = (w, dx = 0, dy = 0) => __qa.note(dx, dy, 1, w);
    const one = (w) => { put(w); w.update(step); return w.drainEvents(); };
    let w = W(); out.phase = w.phase; w.goal = 999;
    const vals = [], combos = [];
    let evs = [];
    for (let i = 0; i < 13; i++) { const e = one(w); evs = evs.concat(e); const n = e.find(x => x.type === 'note'); vals.push(n ? n.score : null); combos.push(w.combo); }
    out.vals = vals; out.combos = combos; out.score = w.score;
    out.noteEvt = evs.find(x => x.type === 'note');
    out.noteIdx = evs.filter(x => x.type === 'note').map(x => x.idx).join();
    // air flag
    w = W(); w.goal = 999;
    const ac = put(w); ac.z = ac.prevZ = 30; w._pickups(); let se = w.drainEvents();
    const af = se.find(x => x.type === 'note'); out.airEvt = af ? af.air : null;
    se = one(w); const gf = se.find(x => x.type === 'note'); out.groundAir = gf ? gf.air : 'none';

    // ================= Hoot the owl (the twist) =================
    const H = out.hoot = {};
    H.cfg = { combo: C.hootCombo, time: C.hootTime, cool: C.hootCooldown, far: C.hootFar, speed: C.hootSpeed, accel: C.hootAccel };
    w = W(); w.goal = 999; w.comboWindow = 60;
    H.start = { state: w.hoot.state, cd: w.hoot.cooldown, hoots: w.stats.hoots };
    let he = [];
    for (let i = 0; i < 4; i++) he = he.concat(one(w));
    H.at4 = { state: w.hoot.state, hootIn: he.some(x => x.type === 'hootIn') };
    he = one(w);
    const hin = he.find(x => x.type === 'hootIn');
    H.at5 = { state: w.hoot.state, hootIn: hin, left: w.hoot.left, dur: w.hoot.dur, hoots: w.stats.hoots, z: w.hoot.z, drawnY: w.hoot.y - w.hoot.z,
      orderOk: he.findIndex(x => x.type === 'note') < he.findIndex(x => x.type === 'hootIn'), st: w.getState().hoot.state, stCombo: w.getState().hootCombo };
    // enter → help within hootEnterMax
    let tEnter = 0; while (w.hoot.state === 'enter' && tEnter < 3) { w.update(step); w.drainEvents(); tEnter += step; }
    H.enter = { state: w.hoot.state, t: +tEnter.toFixed(2) };
    // a note near Juni (< hootFar) is never claimed
    const T = w.juni;
    const near = put(w, T.x < 480 ? 120 : -120, 0); near.life = 60;
    adv(w, 1.0);
    H.near = { claim: near.claim, target: w.hoot.target, caughtByJuni: !w.notes.includes(near) };
    w.notes = [];
    // a far note: she claims it, flies there (speed/accel limits), catches it like Juni
    const far = __qa.note(T.x < 480 ? 820 : 140, 160, 2, w, true); far.life = 60;
    const combo0 = w.combo, score0 = w.score, got0 = w.got, hn0 = w.stats.hootNotes;
    let tf = 0, caught = null, claimed = false, vmax = 0, amax = 0, pv = null, zmin = 1e9, leftA = w.hoot.left;
    while (tf < 8 && !caught) {
      w.update(step); tf += step; const e = w.drainEvents();
      if (far.claim === 'hoot') claimed = true;
      const hv = Math.hypot(w.hoot.vx, w.hoot.vy); vmax = Math.max(vmax, hv);
      if (pv) amax = Math.max(amax, Math.hypot(w.hoot.vx - pv[0], w.hoot.vy - pv[1]) / step);
      pv = [w.hoot.vx, w.hoot.vy]; zmin = Math.min(zmin, w.hoot.z);
      caught = e.find(x => x.type === 'note' && x.id === far.id) || null;
    }
    H.far = { claimed, caught, t: +tf.toFixed(2), vmax: +vmax.toFixed(1), amax: +amax.toFixed(0), zmin: +zmin.toFixed(1),
      combo: w.combo, combo0, gain: w.score - score0, got: w.got - got0, hootNotes: w.stats.hootNotes - hn0, catches: w.hoot.catches, frame: w.hoot.frame,
      expectVal: 10 + 2 * Math.min(10, combo0 + 1), leftDrop: +(leftA - w.hoot.left).toFixed(3), tf, juniMoved: Math.hypot(w.juni.x - T.x, w.juni.y - T.y) };
    // Juni takes a claimed note herself → the claim is dropped
    adv(w, 0.5);
    const far2 = __qa.note(T.x < 480 ? 820 : 140, 420, 3, w, true); far2.life = 60;
    let tc = 0; while (far2.claim !== 'hoot' && tc < 3) { w.update(step); w.drainEvents(); tc += step; }
    const claimed2 = far2.claim === 'hoot';
    w.juni.x = w.juni.prevX = far2.x; w.juni.y = w.juni.prevY = far2.y; w.update(step); let je = w.drainEvents();
    const jc = je.find(x => x.type === 'note' && x.id === far2.id);
    H.juniTakes = { claimed2, helper: jc ? jc.helper : 'none', target: w.hoot.target };
    // a pinch ends the combo but not her visit
    w.invulnT = 0; const hp0 = w.hearts; __qa.sootOnJuni(w); w.update(step); je = w.drainEvents(); w.soots = [];
    H.pinch = { hearts: hp0 - w.hearts, combo: w.combo, state: w.hoot.state };
    // she counts down and leaves; then off with a cooldown
    w.hoot.left = 0.05; he = []; adv(w, 0.1, he);
    const hout = he.find(x => x.type === 'hootOut');
    H.leave = { evt: hout, state: w.hoot.state, target: w.hoot.target };
    let tl = 0, lvmax = 0; while (w.hoot.state === 'leave' && tl < 6) { w.update(step); w.drainEvents(); tl += step; lvmax = Math.max(lvmax, Math.hypot(w.hoot.vx, w.hoot.vy)); }
    H.off = { state: w.hoot.state, t: +tl.toFixed(2), cd: +w.hoot.cooldown.toFixed(2), lvmax: +lvmax.toFixed(0) };
    // during the cooldown combo 5 / 10 does not call her
    w.combo = 0; w.comboT = 0; he = [];
    for (let i = 0; i < 10; i++) he = he.concat(one(w));
    H.cool = { combo: w.combo, hootIn: he.some(x => x.type === 'hootIn'), state: w.hoot.state, cd: +w.hoot.cooldown.toFixed(2) };
    // after the cooldown: combo 11..14 no, 15 yes
    adv(w, 10.5); w.drainEvents();
    H.cool.after = +w.hoot.cooldown.toFixed(2);
    w.comboT = 60; he = [];
    for (let i = 0; i < 4; i++) he = he.concat(one(w));
    H.mult = { at14: w.combo, in14: he.some(x => x.type === 'hootIn') };
    he = one(w); H.mult.at15 = w.combo; H.mult.in15 = he.some(x => x.type === 'hootIn'); H.mult.hoots = w.stats.hoots;
    // combo 6..9 never call her (only multiples of 5)
    const w6 = W(); w6.goal = 999; w6.comboWindow = 60; w6.hoot.cooldown = 0; w6.combo = 5; w6.comboT = 60; he = [];
    for (let i = 0; i < 4; i++) he = he.concat(one(w6));
    H.mid = { combo: w6.combo, hootIn: he.some(x => x.type === 'hootIn'), state: w6.hoot.state };
    // last note of the season at combo 5 → she comes at the next season's 'go', not during the clear
    w = W(); w.comboWindow = 60; w.goal = w.got + 5; he = [];
    for (let i = 0; i < 5; i++) he = he.concat(one(w));
    H.pend = { phase: w.phase, state: w.hoot.state, hootIn: he.some(x => x.type === 'hootIn') };
    he = []; adv(w, 2.6 + 0.6, he); H.pend.midIntro = { phase: w.phase, state: w.hoot.state };
    adv(w, 1.0, he);
    H.pend.after = { level: w.level, phase: w.phase, state: w.hoot.state, inAfterGo: he.findIndex(x => x.type === 'hootIn') > he.findIndex(x => x.type === 'go') && he.some(x => x.type === 'hootIn') };
    // she keeps helping across a season change; `left` counts down through clear + intro
    w = W(); w.comboWindow = 60; w.goal = 999; for (let i = 0; i < 5; i++) one(w); adv(w, 1.5); w.drainEvents();
    w.hoot.left = 30; w.goal = w.got + 1; one(w);
    const lc0 = w.hoot.left; he = []; adv(w, 2.6 + 1.2 + 0.2, he);
    H.season = { level: w.level, phase: w.phase, state: w.hoot.state, drop: +(lc0 - w.hoot.left).toFixed(2), out: he.some(x => x.type === 'hootOut') };
    // game over while helping → hootOut {reason:'over'}, she flies off; reset() → off, no cooldown
    w.invulnT = 0; w.hearts = 1; __qa.sootOnJuni(w); he = []; w.update(step); he.push(...w.drainEvents());
    H.over = { phase: w.phase, evt: he.find(x => x.type === 'hootOut'), state: w.hoot.state };
    adv(w, 5); H.over.later = w.hoot.state;
    w.reset(); H.over.reset = { state: w.hoot.state, cd: w.hoot.cooldown, hoots: w.stats.hoots, hn: w.stats.hootNotes };
    // easy helps longer
    const we = W('easy'); we.goal = 999; we.comboWindow = 60; for (let i = 0; i < 5; i++) one(we);
    const wh = W('hard'); wh.goal = 999; wh.comboWindow = 60; for (let i = 0; i < 5; i++) one(wh);
    H.diff = { easy: we.hoot.dur, hard: wh.hoot.dur };

    // combo window: within the window continues, after it restarts at 1
    w = W(); w.goal = 999; const cw = w.comboWindow;
    one(w); adv(w, cw - 0.1); one(w); out.within = w.combo;
    const ceA = []; adv(w, cw + 0.05, ceA); out.afterWindow = w.combo; out.comboEndEvt = ceA.find(x => x.type === 'comboEnd');
    const rs = one(w); out.restart = w.combo; out.restartVal = rs.find(x => x.type === 'note').score;
    // pinch
    w = W(); w.goal = 999; one(w); one(w); const h0 = w.hearts;
    __qa.sootOnJuni(w); w.update(step); let pe = w.drainEvents();
    out.pinch = { h0, h1: w.hearts, inv: w.invulnT, invCfg: C.invulnTime, state: w.juni.state, combo: w.combo, evt: pe.find(x => x.type === 'pinch'), comboEnd: pe.some(x => x.type === 'comboEnd'), sootState: w.soots[w.soots.length - 1].state };
    adv(w, 0.5); __qa.sootOnJuni(w); w.update(step); out.pinch.duringInv = w.hearts; w.soots = [];
    adv(w, 2.1);
    out.pinch.invAfter = w.invulnT;
    w.soots = []; if (w.juni.state === 'hurt') w.juni.state = 'idle'; __qa.sootOnJuni(w); w.update(step); out.pinch.afterInv = w.hearts;
    // last heart → over
    w = W(); w.goal = 999; w.invulnT = 0; w.hearts = 1; __qa.sootOnJuni(w); w.update(step); pe = w.drainEvents();
    out.over = { phase: w.phase, hearts: w.hearts, gameOver: pe.some(x => x.type === 'gameOver'), juni: w.juni.state };
    w.setTarget(900, 200); adv(w, 1); out.over.frozen = Math.hypot(w.juni.vx, w.juni.vy) < 1;
    // cocoa
    w = W(); w.hearts = w.maxHearts - 1; const J = w.juni;
    w.cocoa = { x: J.x, y: J.y, z: 0, vz: 0, prevX: J.x, prevY: J.y, prevZ: 0, age: 0, life: 9 }; w.update(step);
    out.cocoa = { hearts: w.hearts, max: w.maxHearts, gone: w.cocoa === null, evt: w.drainEvents().find(x => x.type === 'cocoa'), stat: w.stats.cocoas };
    w.cocoa = { x: J.x, y: J.y, z: 0, vz: 0, prevX: J.x, prevY: J.y, prevZ: 0, age: 0, life: 9 }; w.update(step);
    out.cocoa.capped = w.hearts;
    w = W(); w._cocoaT = 0.01; adv(w, 0.1); out.cocoa.spawnFull = w.cocoa;
    w = W(); w.hearts = w.maxHearts - 1; w._cocoaT = 0.01; const mpe = []; adv(w, 0.1, mpe); out.cocoa.spawnHurt = !!w.cocoa && mpe.some(x => x.type === 'cocoaPop');
    // Hoot ignores the cocoa (never picks it up)
    w = W(); w.goal = 999; w.comboWindow = 60; for (let i = 0; i < 5; i++) one(w); adv(w, 1.4); w.hearts = w.maxHearts - 1;
    w.cocoa = { x: J.x < 480 ? 820 : 140, y: 200, z: 0, vz: 0, prevX: 0, prevY: 0, prevZ: 0, age: 0, life: 9 };
    const hc0 = w.hearts; adv(w, 4); out.cocoa.hootIgnores = w.hearts === hc0;
    // season clear (perfect) → next season
    w = W(); w.got = w.goal - 1; const s0 = w.score; let le = one(w);
    const nv = le.find(x => x.type === 'note');
    out.clear = { phase: w.phase, bonus: w.score - s0 - nv.score, evt: le.find(x => x.type === 'levelClear') };
    le = []; adv(w, 2.7, le);
    out.clear.after = { level: w.level, zone: w.zone, phase: w.phase, got: w.got, levelUp: le.find(x => x.type === 'levelUp'), intro: le.find(x => x.type === 'intro') };
    w = W(); w.goal = 3; __qa.sootOnJuni(w); w.update(step); w.soots = []; adv(w, 2.2); w.drainEvents(); w.got = w.goal - 1; const s1 = w.score; const le2 = one(w);
    out.clear.imperfectBonus = w.score - s1 - le2.find(x => x.type === 'note').score;
    // pickR edge
    w = W(); w.goal = 999; put(w, C.pickR + 2, 0); w.update(step); out.pickOut = w.got; w.notes = []; put(w, C.pickR - 2, 0); w.update(step); out.pickIn = w.got;
    // a note high in the air (z ≥ catchZ) is not caught
    w = W(); w.goal = 999; const hc = put(w); hc.z = hc.prevZ = 80; w._pickups(); out.highNote = w.got;
    // loop scaling
    w = new FRN.World({ seed: 1, difficulty: 'normal', level: 4 }); out.loop = { loop: w.loop, zone: w.zone, goal: w.goal, base: FRN.DIFFICULTY.normal.goal[0], soot: w.sootSpeed, soot0: FRN.DIFFICULTY.normal.sootSpeed[0] };
    out.easyHearts = new FRN.World({ difficulty: 'easy' }).hearts; out.normalHearts = new FRN.World({ difficulty: 'normal' }).hearts;
    out.zones = FRN.ZONES.join();
    return out;
  });
  const expect = [12, 14, 16, 18, 20, 22, 24, 26, 28, 30, 30, 30, 30];
  check(r.phase === 'playing', 'rules: intro → playing after 1.2 s');
  check(JSON.stringify(r.vals) === JSON.stringify(expect), 'rules: note value = 10 + 2·min(10, combo)', JSON.stringify(r.vals));
  check(r.combos.join() === '1,2,3,4,5,6,7,8,9,10,11,12,13', 'rules: combo grows by one per chained note');
  check(r.score === expect.reduce((a, b) => a + b, 0), 'rules: score sums note values', r.score);
  check(r.noteEvt && r.noteEvt.idx === 0 && r.noteEvt.combo === 1 && r.noteEvt.air === false && r.noteEvt.helper === false && typeof r.noteEvt.score === 'number', 'rules: note event carries idx/combo/air/helper', JSON.stringify(r.noteEvt));
  check(r.noteIdx === '0,1,2,3,4,5,6,7,8,9,10,11,12', 'rules: note idx counts 0,1,2… within the season', r.noteIdx);
  check(r.airEvt === true && r.groundAir === false, 'rules: a note caught at z ≥ airZ has air=true, a hovering one air=false');
  check(r.zones === 'spring,summer,autumn,winter', 'rules: four seasons spring/summer/autumn/winter', r.zones);
  const H = r.hoot;
  check(H.cfg.combo === 5 && H.cfg.time === 12 && H.cfg.cool === 10 && H.cfg.far === 200, 'hoot: CONFIG hootCombo 5, hootTime 12, hootCooldown 10, hootFar 200', JSON.stringify(H.cfg));
  check(H.start.state === 'off' && H.start.cd === 0 && H.start.hoots === 0, 'hoot: a run starts with Hoot off, no cooldown');
  check(H.at4.state === 'off' && !H.at4.hootIn, 'hoot: combo 4 → not yet');
  check(H.at5.hootIn && H.at5.state === 'enter' && H.at5.hoots === 1 && H.at5.orderOk, 'hoot: combo 5 → hootIn, state enter, stats.hoots 1', JSON.stringify({ s: H.at5.state, h: H.at5.hoots }));
  check(Math.abs(H.at5.dur - 12) < 1e-6 && Math.abs(H.at5.left - 12) < 1e-6 && H.at5.hootIn && Math.abs(H.at5.hootIn.dur - 12) < 1e-6, 'hoot: on Normal she helps for 12 s (dur = left = 12)', JSON.stringify({ dur: H.at5.dur, left: H.at5.left }));
  check(H.at5.drawnY < 0 && Math.abs(H.at5.z - 90) < 1, 'hoot: she enters from above the top edge at z ≈ 90', JSON.stringify({ drawnY: H.at5.drawnY, z: H.at5.z }));
  check(H.at5.st === 'enter' && H.at5.stCombo === 5, 'hoot: getState() exposes hoot + hootCombo');
  check(H.enter.state === 'help' && H.enter.t <= 1.45, 'hoot: enter → help within 1.4 s', JSON.stringify(H.enter));
  check(H.near.claim === null && H.near.target === null, 'hoot: a note closer than 200 px to Juni is never claimed', JSON.stringify(H.near));
  const F = H.far;
  check(F.claimed && F.caught && F.caught.helper === true, 'hoot: a far note is claimed and caught by Hoot (note.helper = true)', 't=' + F.t);
  check(F.t < 6, 'hoot: she fetches it within a few seconds', 't=' + F.t);
  check(F.caught && F.caught.score === F.expectVal && F.gain === F.expectVal, 'hoot: her catch scores 10 + 2·min(10, combo) like Juni\'s', JSON.stringify({ val: F.caught && F.caught.score, want: F.expectVal }));
  check(F.combo === F.combo0 + 1 && F.got === 1 && F.hootNotes === 1 && F.catches >= 1, 'hoot: her catch keeps the combo (+1), fills the song meter, stats.hootNotes++', JSON.stringify({ c0: F.combo0, c: F.combo, got: F.got }));
  check(F.vmax <= H.cfg.speed + 1, 'hoot: flight speed ≤ hootSpeed (260)', 'vmax=' + F.vmax);
  check(F.amax <= H.cfg.accel * 1.05 + 5, 'hoot: steering acceleration ≤ hootAccel (700)', 'amax=' + F.amax);
  check(F.zmin >= 8 && F.zmin <= 35, 'hoot: she swoops down low (≈ 18 px, MECHANICS §5) to make the catch', 'her z at the catch = ' + F.zmin + ' px (note hovers at ≈ 6–9 px)');
  check(Math.abs(F.leftDrop - F.tf) < 0.02, 'hoot: `left` counts down in game time while she helps', JSON.stringify({ drop: F.leftDrop, t: F.tf }));
  check(F.juniMoved < 1, 'hoot: Juni did not move during the fetch (it really was Hoot)');
  check(H.juniTakes.claimed2 && H.juniTakes.helper === false && H.juniTakes.target === null, 'hoot: Juni can still catch a claimed note (claim dropped)', JSON.stringify(H.juniTakes));
  check(H.pinch.hearts === 1 && H.pinch.combo === 0 && H.pinch.state === 'help', 'hoot: a pinch ends the combo but not her visit', JSON.stringify(H.pinch));
  check(H.leave.evt && H.leave.evt.reason === 'time' && H.leave.state === 'leave' && H.leave.target === null, 'hoot: when her time is up → hootOut {reason:time}, leave', JSON.stringify(H.leave));
  check(H.off.state === 'off' && H.off.t < 4 && Math.abs(H.off.cd - 10) < 0.05, 'hoot: she flies off the top and rests (cooldown 10 s)', JSON.stringify(H.off));
  check(H.off.lvmax <= 321, 'hoot: leaving speed ≤ 320 px/s', 'v=' + H.off.lvmax);
  check(H.cool.combo === 10 && !H.cool.hootIn && H.cool.state === 'off', 'hoot: during the cooldown combo 5/10 does not call her', JSON.stringify(H.cool));
  check(H.cool.after === 0, 'hoot: the cooldown runs out');
  check(H.mult.at14 === 14 && !H.mult.in14 && H.mult.at15 === 15 && H.mult.in15, 'hoot: after the rest she comes back at the next multiple of 5 (15)', JSON.stringify(H.mult));
  check(H.mid.combo === 9 && !H.mid.hootIn, 'hoot: combos 6–9 never call her', JSON.stringify(H.mid));
  check(H.pend.phase === 'clear' && H.pend.state === 'off' && !H.pend.hootIn && H.pend.midIntro.state === 'off', 'hoot: combo 5 on the season\'s last note → not during the celebration', JSON.stringify(H.pend));
  check(H.pend.after.level === 1 && H.pend.after.inAfterGo && H.pend.after.state !== 'off', '… she comes at the next season\'s Go', JSON.stringify(H.pend.after));
  check(H.season.level === 1 && H.season.state === 'help' && !H.season.out && H.season.drop > 3.5, 'hoot: she keeps helping across a season change (left counts down through clear + intro)', JSON.stringify(H.season));
  check(H.over.phase === 'over' && H.over.evt && H.over.evt.reason === 'over' && H.over.state === 'leave', 'hoot: game over → hootOut {reason:over}, she flies off', JSON.stringify(H.over));
  check(H.over.later === 'off', 'hoot: …and is gone after the nap');
  check(H.over.reset.state === 'off' && H.over.reset.cd === 0 && H.over.reset.hoots === 0 && H.over.reset.hn === 0, 'hoot: reset() clears her (off, no cooldown, stats 0)', JSON.stringify(H.over.reset));
  check(H.diff.easy === 15 && H.diff.hard === 12, 'hoot: Easy 15 s, Hard 12 s', JSON.stringify(H.diff));
  check(r.within === 2, 'rules: a catch within the combo window continues the chain', 'combo=' + r.within);
  check(r.afterWindow === 0 && r.comboEndEvt && r.comboEndEvt.n === 2, 'rules: the chain ends after the window (comboEnd n=2)');
  check(r.restart === 1 && r.restartVal === 12, 'rules: next note after the window restarts at combo 1 (12 pts)');
  const Pi = r.pinch;
  check(Pi.h1 === Pi.h0 - 1 && Pi.evt && Pi.evt.hearts === Pi.h1, 'rules: a pinch costs one heart (pinch event)', Pi.h0 + ' -> ' + Pi.h1);
  check(Math.abs(Pi.inv - Pi.invCfg) < 0.02 && Pi.state === 'hurt' && Pi.sootState === 'dizzy', 'rules: pinch → 2.5 s invulnerability, Juni hurt, soot dizzy', 'inv=' + Pi.inv.toFixed(3));
  check(Pi.combo === 0 && Pi.comboEnd, 'rules: a pinch ends the combo');
  check(Pi.duringInv === Pi.h1, 'rules: no heart lost during invulnerability');
  check(Pi.invAfter === 0 && Pi.afterInv === Pi.h1 - 1, 'rules: after invulnerability a pinch hurts again', JSON.stringify(Pi));
  check(r.over.phase === 'over' && r.over.hearts === 0 && r.over.gameOver && r.over.juni === 'sleep', 'rules: last heart → over, gameOver event, Juni naps');
  check(r.over.frozen, 'rules: no movement input after game over');
  check(r.cocoa.hearts === r.cocoa.max && r.cocoa.gone && r.cocoa.evt && r.cocoa.stat === 1, 'rules: cocoa restores a heart');
  check(r.cocoa.capped === r.cocoa.max, 'rules: cocoa never exceeds max hearts');
  check(r.cocoa.spawnFull === null, 'rules: no cocoa spawns at full hearts');
  check(r.cocoa.spawnHurt, 'rules: a cocoa pops up when a heart is missing (cocoaPop)');
  check(r.cocoa.hootIgnores, 'rules: Hoot ignores the cocoa');
  check(r.clear.phase === 'clear' && r.clear.bonus === 100 && r.clear.evt && r.clear.evt.perfect, 'rules: perfect season clear = +50 +50', 'bonus=' + r.clear.bonus);
  check(r.clear.imperfectBonus === 50, 'rules: season clear after losing a heart = +50', 'bonus=' + r.clear.imperfectBonus);
  const Af = r.clear.after;
  check(Af.level === 1 && Af.zone === 1 && Af.phase === 'intro' && Af.got === 0 && Af.levelUp && Af.intro, 'rules: after the 2.6 s clear the next season starts (levelUp + intro)', JSON.stringify({ l: Af.level, ph: Af.phase }));
  check(r.pickOut === 0 && r.pickIn === 1, 'rules: pick-up radius = CONFIG.pickR');
  check(r.highNote === 0, 'rules: a note high in the air is not caught');
  check(r.loop.loop === 1 && r.loop.zone === 0 && r.loop.goal === r.loop.base + 2 && Math.abs(r.loop.soot - r.loop.soot0 * 1.1) < 0.01, 'rules: second year → spring again, goal +2, soots ×1.1', JSON.stringify(r.loop));
  check(r.easyHearts === 5 && r.normalHearts === 3, 'rules: 5 hearts on Easy, 3 on Normal');

  // ---- the same rules in the running game (renderer + HUD + season visuals) ----
  await startManual(p);
  await ev(p, () => { const w = FRN.debug.world; w.goal = 999; w.comboWindow = 60; });
  await sleep(300);
  await ev(p, () => __qa.meterSig('m0'));
  for (let i = 0; i < 4; i++) { await ev(p, () => __qa.note()); await sleep(70); }
  await sleep(350);
  await ev(p, () => __qa.meterSig('m4'));
  const d04 = await ev(p, () => __qa.diff('m0', 'm4'));
  check(d04 > 1, 'game: the HUD Hoot meter fills a feather dot per chained note', 'pixel diff ' + d04.toFixed(2));
  await ev(p, () => __qa.note()); await sleep(80);
  const g1 = await ev(p, () => ({ score: FRN.debug.world.score, combo: FRN.debug.world.combo, h: FRN.debug.world.hoot.state, rib: FRN.Game.renderer.ribbon && FRN.Game.renderer.ribbon.text, texts: FRN.Game.renderer.texts.map(t => t.text), dur: FRN.debug.world.hoot.dur }));
  check(g1.score === 12 + 14 + 16 + 18 + 20 && g1.combo === 5, 'game: five chained notes in-game score 80', 'score=' + g1.score);
  check(g1.texts.some(t => /Combo ×5/.test(t)) && g1.texts.some(t => t === '+20'), 'game: "+20" and "Combo ×5!" popups shown', JSON.stringify(g1.texts));
  check(g1.h === 'enter' && g1.rib === 'Hoot is here!' && g1.dur === 15, 'game: combo 5 in-game → Hoot flies in ("Hoot is here!"), 15 s on Easy', JSON.stringify({ h: g1.h, rib: g1.rib, dur: g1.dur }));
  await p.waitForFunction(() => FRN.debug.world.hoot.state === 'help', null, { timeout: 5000 }).catch(() => {});
  await sleep(300);
  await ev(p, () => __qa.meterSig('mHelp'));
  check(await ev(p, () => Math.min(__qa.diff('mHelp', 'm0'), __qa.diff('mHelp', 'm4'))) > 1, 'game: while Hoot helps, the HUD meter shows her draining bar');
  await p.screenshot({ path: path.join(OUT, 'rules_hoot_in.png') });
  // she catches a far-away note in game
  const ids = await ev(p, () => { const w = FRN.debug.world, T = w.juni; const a = __qa.note(T.x < 480 ? 820 : 140, 180, 1, w, true); const b2 = __qa.note(T.x < 480 ? 760 : 200, 400, 3, w, true); a.life = b2.life = 60; return [a.id, b2.id]; });
  await p.waitForFunction(ids => FRN.debug.world.notes.filter(n => ids.includes(n.id)).length === 0, ids, { timeout: 15000 }).catch(() => {});
  const gh = await ev(p, ids => ({ left: FRN.debug.world.notes.filter(n => ids.includes(n.id)).length, hn: FRN.debug.world.stats.hootNotes, combo: FRN.debug.world.combo, juni: [FRN.debug.world.juni.x, FRN.debug.world.juni.y] }), ids);
  check(gh.left === 0 && gh.hn >= 2 && gh.combo === 7, 'game: Hoot fetches the far-away notes in game and the combo keeps going', JSON.stringify(gh));
  await ev(p, () => { window.__ht = []; const w = FRN.debug.world, T = w.juni; const a = __qa.note(T.x < 480 ? 800 : 160, 260, 0, w, true); a.life = 60;
    const f = () => { FRN.Game.renderer.texts.forEach(t => { if (!__ht.includes(t.text)) __ht.push(t.text); }); if (__ht.length < 50) requestAnimationFrame(f); }; f(); });
  await p.waitForFunction(() => window.__ht.some(t => / Hoot!$/.test(t)), null, { timeout: 10000 }).catch(() => {});
  check(await ev(p, () => window.__ht.some(t => /^\+\d+ Hoot!$/.test(t))), 'game: Hoot\'s catches pop "+N Hoot!"', JSON.stringify(await ev(p, () => window.__ht)));
  await sleep(1500);
  await ev(p, () => __qa.meterSig('mHelp2'));
  check(await ev(p, () => __qa.diff('mHelp', 'mHelp2')) > 0.3, 'game: Hoot\'s HUD bar drains over time');
  // she leaves; the meter goes back to (resting) dots
  await ev(p, () => { FRN.debug.world.hoot.left = 0.15; });
  await p.waitForFunction(() => FRN.debug.world.hoot.state === 'off', null, { timeout: 8000 }).catch(() => {});
  const go = await ev(p, () => ({ s: FRN.debug.world.hoot.state, cd: FRN.debug.world.hoot.cooldown }));
  check(go.s === 'off' && go.cd > 5, 'game: Hoot leaves when her time is up and rests', JSON.stringify(go));
  await sleep(300);
  await ev(p, () => __qa.meterSig('mRest'));
  check(await ev(p, () => __qa.diff('mRest', 'mHelp2')) > 1, 'game: after she leaves the HUD meter is back to dots');
  // pinch in game
  await ev(p, () => { __qa.calm(); FRN.debug.world.invulnT = 0; __qa.sootOnJuni(); });
  await sleep(150);
  const g2 = await ev(p, () => ({ hearts: FRN.debug.world.hearts, max: FRN.debug.world.maxHearts, inv: FRN.debug.world.invulnT, texts: FRN.Game.renderer.texts.map(t => t.text) }));
  check(g2.hearts === g2.max - 1 && g2.inv > 1.5 && g2.texts.includes('Boing!'), 'game: pinch in-game → heart lost, invulnerable, "Boing!"', JSON.stringify(g2));
  // cocoa in game
  await ev(p, () => { const w = FRN.debug.world, T = w.juni; w.soots = []; w.cocoa = { x: T.x, y: T.y, z: 0, vz: 0, prevX: T.x, prevY: T.y, prevZ: 0, age: 0, life: 9 }; });
  await sleep(150);
  check(await ev(p, () => FRN.debug.world.hearts === FRN.debug.world.maxHearts && FRN.Game.renderer.texts.some(t => t.text === '+1 ♥')), 'game: cocoa in-game restores the heart ("+1 ♥")');
  // season clears through all four seasons: banner names, calendar flip, weather ambience, Hoot carried along
  check(await ev(p, () => FRN.Game.renderer.vis.cur) === 0, 'game: first season is Spring (vis 0)');
  await ev(p, () => { const w = FRN.debug.world; w.hoot.cooldown = 0; w._hootEnter(); w.hoot.left = w.hoot.dur = 80; });
  for (let z = 1; z <= 4; z++) {
    await ev(p, () => __qa.watchTurn());
    await ev(p, () => { __qa.calm(); const w = FRN.debug.world; w.goal = w.got + 1; __qa.note(); });
    await sleep(120);
    const bn = await ev(p, () => FRN.Game.renderer.banner && FRN.Game.renderer.banner.text);
    const wantBn = SHORT[(z - 1) % 4] + ' is done!';
    check(bn === wantBn, 'game: finishing season ' + z + ' shows "' + wantBn + '"', String(bn));
    await p.waitForFunction(l => FRN.debug.world.level === l, z, { timeout: 8000 });
    await p.waitForFunction(() => FRN.Game.renderer.ribbon && FRN.Game.renderer.ribbon.text, null, { timeout: 4000 }).catch(() => {});
    const rb = await ev(p, () => FRN.Game.renderer.ribbon && { t: FRN.Game.renderer.ribbon.text, s: FRN.Game.renderer.ribbon.sub });
    check(rb && (rb.t === SEASONS[z % 4] && /Season \d/.test(rb.s || '') || rb.t === 'Go!'), 'game: season ' + (z + 1) + ' intro ribbon "' + SEASONS[z % 4] + '"', JSON.stringify(rb));
    await sleep(1500);
    const turn = await ev(p, () => window.__turn);
    const zi = z % 4, prevZ = (z - 1) % 4;
    const mid = turn.filter(f => f.prev === prevZ && f.cur === zi && f.k > 0 && f.k < 1).length;
    check(mid >= 5, 'game: calendar page flip ' + SHORT[prevZ] + ' → ' + SHORT[zi] + ' animates', mid + ' mid-flip frames');
    const g3 = await ev(p, () => ({ vis: FRN.Game.renderer.vis, wx: FRN.debug.weather.zone, zone: FRN.debug.world.zone, hoot: FRN.debug.world.hoot.state, ambient: [...new Set(FRN.debug.weather.particles.filter(q => q.ambient && !q.fading).map(q => q.sprite))] }));
    check(g3.vis.cur === zi && g3.vis.k === 1 && g3.vis.prev === -1 && g3.wx === zi && g3.zone === zi, 'game: level ' + z + ' → renderer (flip finished) + weather show ' + SHORT[zi], JSON.stringify({ vis: g3.vis, wx: g3.wx, zone: g3.zone }));
    check(g3.ambient.length > 0 && g3.ambient.every(a => AMB[zi].includes(a)), 'game: ' + SHORT[zi] + ' ambience is only ' + AMB[zi].join('/'), g3.ambient.join(','));
    check(g3.hoot === 'help', 'game: Hoot is still helping in ' + SHORT[zi], g3.hoot);
    await p.screenshot({ path: path.join(OUT, 'rules_season' + z + '.png') });
  }
  check(await ev(p, () => FRN.debug.world.level === 4 && FRN.debug.world.loop === 1 && FRN.debug.world.zone === 0), 'game: after Winter the year starts again (level 4 = Spring, loop 1)');
  await ev(p, () => { FRN.debug.world.hoot.left = 0.05; });
  // gotoLevel 3 → Winter with snow
  await ev(p, () => { FRN.debug.gotoLevel(3); });
  await sleep(1800);
  const g4 = await ev(p, () => ({ vis: FRN.Game.renderer.vis.cur, wx: FRN.debug.weather.zone, sprites: [...new Set(FRN.debug.weather.particles.filter(q => q.ambient && !q.fading).map(q => q.sprite))] }));
  check(g4.vis === 3 && g4.wx === 3 && g4.sprites.includes('snow'), 'game: gotoLevel(3) shows Winter with snow', JSON.stringify(g4));
  // pause during the calendar flip: allowed, and the flip continues after resume
  await waitPhase(p, 'playing'); await ev(p, () => { __qa.calm(); const w = FRN.debug.world; w.goal = w.got + 1; __qa.note(); });
  await p.waitForFunction(() => FRN.debug.world.phase === 'intro', null, { timeout: 8000 });
  await ev(p, () => FRN.Game.pause()); await sleep(100);
  const pz = await ev(p, () => ({ mode: FRN.debug.mode, k: FRN.Game.renderer.vis.k }));
  await sleep(500);
  const pz2 = await ev(p, () => FRN.Game.renderer.vis.k);
  check(pz.mode === 'paused' && pz2 === pz.k, 'pause: pausing during the calendar flip freezes it', JSON.stringify({ pz, pz2 }));
  await ev(p, () => FRN.Game.resume()); await sleep(1600);
  check(await ev(p, () => FRN.Game.renderer.vis.k === 1 && FRN.debug.mode === 'playing'), 'pause: the calendar flip finishes after resume');
  // pause rules around death: no pause on the death frame or during the nap
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => {
    const G = FRN.Game, o = G.handleEvents; window.__dpause = null;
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
  check(await ev(p, () => FRN.debug.mode === 'playing' && FRN.debug.world.phase === 'over'), 'pause: P during the nap does not pause');
  await waitMode(p, 'over', 6000);
  check(await ev(p, () => FRN.UI.current === 'scrOver' && document.getElementById('scrPause').classList.contains('hidden')), 'pause: the game-over screen appears (never the pause screen)');
  // restart lock ≈0.7 s
  await ev(p, () => { FRN.Game.startGame(); });
  await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
  await ev(p, () => __qa.forceOver());
  await waitMode(p, 'over', 6000);
  await ev(p, () => { __qa.wrapStart(); window.__acc = -1; const f = () => { if (FRN.Game.__starts > 0) return; document.getElementById('btnAgain').click(); if (FRN.Game.__starts > 0) { window.__acc = performance.now() - FRN.Game.overAt; return; } requestAnimationFrame(f); }; f(); });
  await p.waitForFunction(() => window.__acc >= 0, null, { timeout: 10000 }).catch(() => {});
  const started = await ev(p, () => window.__acc);
  check(started >= 700 && started < 1000, 'game: restart lock ≈0.7 s after game over', 'first accepted click ' + started.toFixed(0) + ' ms after game over');
  check(await ev(p, () => FRN.debug.stats.errors.length === 0), 'rules: no frame errors');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
async function testPersistence(b) {
  const p = await openPage(b, null, '?seed=31', 'persist');
  const ls = () => ev(p, () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; });
  check(await ev(p, () => FRN.Game.settings.difficulty === 'easy'), 'settings: first run defaults to Easy');
  await p.click('#btnSettings'); await sleep(250);
  await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)');
  await p.click('#setDifficulty button[data-v=hard]'); await sleep(150);
  check(await ev(p, () => document.querySelector('#setDifficulty button[data-v=hard]').classList.contains('on') && document.querySelectorAll('#setDifficulty button.on').length === 1), 'settings: difficulty button highlights (only one)');
  await p.click('.vol-step[data-d="-1"]'); await p.click('.vol-step[data-d="-1"]'); await sleep(100);
  check(await ev(p, () => document.getElementById('setVolumeVal').textContent) === '80%', 'settings: volume − steps by 10 %');
  await p.reload(); await waitMode(p, 'title');
  const s = await ev(p, () => FRN.Game.settings);
  check(s.sfx === false && s.music === false && s.difficulty === 'hard', 'settings: sfx, music, difficulty persist across reload', JSON.stringify(s));
  await p.click('#btnSettings'); await sleep(250);
  check(await ev(p, () => !document.getElementById('setSfx').checked && !document.getElementById('setMusic').checked), 'settings: toggles show the saved values after reload');
  check(await ev(p, () => document.getElementById('setVolume').value === '80' && localStorage.getItem('frn:volume') === '0.80'), 'settings: volume persists (frn:volume)');
  await p.click('.vol-step[data-d="1"]'); await p.click('.vol-step[data-d="1"]');
  await p.click('label:has(#setSfx)'); await p.click('label:has(#setMusic)'); await p.click('#setDifficulty button[data-v=normal]'); await sleep(100);
  await p.click('#scrSettings .btn-back');
  // ?mute=1 is never saved, even when another setting is changed during that run
  await gotoGame(p, '?mute=1&seed=31');
  check(await ev(p, () => FRN.Game.urlMute === true && FRN.Game.settings.muted === false), 'settings: ?mute=1 mutes this session only');
  await p.click('#btnSettings'); await sleep(250);
  await p.click('#setDifficulty button[data-v=easy]'); await sleep(100);
  await p.click('label:has(#setSfx)'); await p.click('label:has(#setSfx)');
  await p.click('#scrSettings .btn-back');
  let st = JSON.parse((await ls())['frn:settings'] || '{}');
  check(st.muted === false && !('urlMute' in st), 'settings: ?mute=1 is not written to storage', JSON.stringify(st));
  // pressing M during a ?mute=1 session: un-mutes the session, still nothing saved as muted
  await p.keyboard.press('KeyM'); await sleep(100);
  st = JSON.parse((await ls())['frn:settings'] || '{}');
  check(await ev(p, () => FRN.Game.urlMute === false) && st.muted === false, 'settings: M in a ?mute=1 session un-mutes without saving muted', JSON.stringify(st));
  // ?diff=hard is a test flag: never written into the settings
  await gotoGame(p, '?diff=hard&mute=1&seed=31');
  await p.click('#btnSettings'); await sleep(250);
  await p.click('label:has(#setMusic)'); await p.click('label:has(#setMusic)');
  await p.click('#scrSettings .btn-back');
  st = JSON.parse((await ls())['frn:settings'] || '{}');
  check(st.difficulty === 'easy', 'settings: ?diff=hard is not written to storage', JSON.stringify(st));
  const segOn = await ev(p, () => [...document.querySelectorAll('#setDifficulty button.on')].map(b => b.dataset.v).join());
  console.log('     info: with ?diff=hard the Settings highlight shows "' + segOn + '" (the saved setting; the run uses the URL flag)');
  await gotoGame(p, '?seed=31');
  check(await ev(p, () => !FRN.Game.settings.muted && !FRN.Game.urlMute && FRN.Game.settings.difficulty === 'easy'), 'settings: next normal load is not muted, still Easy');
  await p.keyboard.press('KeyM'); await sleep(100);
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => FRN.Game.settings.muted === true), 'settings: M (mute) persists');
  await p.keyboard.press('KeyM'); await sleep(100);
  check(await ev(p, () => FRN.Game.settings.muted === false), 'settings: M again un-mutes');

  // ---- best score per difficulty ----
  const playTo = async (score, query) => {
    if (query != null) await gotoGame(p, query, /autostart|bot=1/.test(query) ? 'playing' : 'title');
    if (await ev(p, () => FRN.debug.mode) === 'title') await p.click('#btnPlay');
    await waitPhase(p, 'playing');
    await ev(p, sc => { __qa.calm(); FRN.debug.world.score = sc; __qa.forceOver(); }, score);
    await waitMode(p, 'over');
    await sleep(800);
    return ev(p, () => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
  };
  let o = await playTo(345);
  let L = await ls();
  check(L['frn:best_easy'] === '345', 'best: a normal Easy run saves frn:best_easy', L['frn:best_easy']);
  check(o.best === '345' && o.nb, 'best: game over shows Best 345 and NEW!');
  await p.click('#btnOverMenu'); await sleep(300);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '345', 'best: title shows the best score');
  o = await playTo(100);
  L = await ls();
  check(L['frn:best_easy'] === '345' && o.best === '345' && !o.nb, 'best: a lower score does not overwrite the best');
  await p.click('#btnOverMenu'); await sleep(300);
  await p.click('#btnSettings'); await sleep(250); await p.click('#setDifficulty button[data-v=normal]'); await p.click('#scrSettings .btn-back'); await sleep(200);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '0', 'best: title shows the Normal best (0) after switching difficulty');
  await playTo(222);
  L = await ls();
  check(L['frn:best_normal'] === '222' && L['frn:best_easy'] === '345', 'best: best scores are kept per difficulty');
  // a run started on Easy keeps its own key even if difficulty is switched from the pause menu mid-run
  await p.click('#btnOverMenu'); await sleep(300); await p.click('#btnPlay'); await waitPhase(p, 'playing');
  await p.keyboard.press('Escape'); await sleep(200); await p.click('#btnPauseSettings'); await sleep(250);
  await p.click('#setDifficulty button[data-v=hard]'); await p.click('#scrSettings .btn-back'); await sleep(200);
  await p.click('#btnResume'); await sleep(200);
  await playTo(500);
  L = await ls();
  check(L['frn:best_normal'] === '500' && !L['frn:best_hard'], 'best: a run is saved under the difficulty it was started with', JSON.stringify({ n: L['frn:best_normal'], h: L['frn:best_hard'] }));
  await p.click('#btnOverMenu'); await sleep(300);
  await p.click('#btnSettings'); await sleep(250); await p.click('#setDifficulty button[data-v=normal]'); await p.click('#scrSettings .btn-back'); await sleep(200);
  for (const q of ['?autostart=1&bot=1&mute=1', '?autostart=1&speed=2&mute=1', '?autostart=1&level=2&mute=1', '?autostart=1&diff=normal&mute=1']) {
    o = await playTo(9999, q);
    L = await ls();
    check(L['frn:best_normal'] === '500' && L['frn:best_easy'] === '345' && L['frn:best_hard'] === undefined && !o.nb, 'best: not saved for a ' + q + ' run', JSON.stringify({ e: L['frn:best_easy'], n: L['frn:best_normal'], shown: o.best }));
  }
  await gotoGame(p, '?mute=1');
  await p.click('#btnPlay'); await waitPhase(p, 'playing');
  await ev(p, () => { FRN.debug.setSpeed(2); FRN.debug.setSpeed(1); });
  o = await playTo(8888);
  L = await ls();
  check(L['frn:best_normal'] === '500', 'best: not saved after debug.setSpeed() during a run');
  await p.click('#btnOverMenu'); await sleep(300);
  await p.click('#btnSettings'); await sleep(250);
  await p.click('#btnResetBest'); await sleep(100);
  L = await ls();
  check(L['frn:best_normal'] === '500' && await ev(p, () => document.getElementById('btnResetBest').textContent === 'Sure?'), 'best: one tap on Reset does not wipe (asks "Sure?")');
  await p.click('#btnResetBest'); await sleep(100);
  L = await ls();
  check(!L['frn:best_normal'] && !L['frn:best_easy'], 'best: second tap clears the best scores');
  await p.click('#scrSettings .btn-back'); await sleep(200);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '0', 'best: title shows 0 after the reset');
  L = await ls();
  check(Object.keys(L).length > 0 && Object.keys(L).every(k => k.startsWith('frn:')), 'storage: every localStorage key uses the frn: prefix', Object.keys(L).join(','));
  // other games' keys on the same origin are left alone and not read
  await ev(p, () => { localStorage.setItem('pom:settings', '{"difficulty":"hard","muted":true}'); localStorage.setItem('pom:best_easy', '9999'); });
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => FRN.Game.settings.muted === false && document.getElementById('bestTitle').textContent === '0' && localStorage.getItem('pom:best_easy') === '9999'), 'storage: another game\'s keys (pom:) are ignored and untouched');
  await ev(p, () => localStorage.setItem('frn:settings', '{"sfx":"yes","difficulty":"insane","music":7'));
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => FRN.Game.settings.difficulty === 'easy' && FRN.Game.settings.sfx === true), 'settings: corrupted saved settings fall back to defaults');
  await ev(p, () => localStorage.setItem('frn:settings', '{"sfx":"yes","difficulty":"insane","muted":"true"}'));
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => FRN.Game.settings.difficulty === 'easy' && FRN.Game.settings.sfx === true && FRN.Game.settings.muted === false), 'settings: wrong-typed saved settings fall back to defaults');
  await ev(p, () => localStorage.setItem('frn:best_easy', 'lots'));
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => document.getElementById('bestTitle').textContent === '0'), 'best: a corrupted best score shows 0');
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
  check(await ev(p, () => document.querySelectorAll('#slotGrid .slot').length === 3), 'pictures: three picture slots (Juni, note, rooftop)');
  const names = await ev(p, () => [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent).join('|'));
  check(names === 'Juni|The music note|The rooftop', 'pictures: slot names Juni / The music note / The rooftop', names);
  check(await ev(p, () => document.querySelectorAll('#slotGrid .slot:nth-child(2) .shape').length === 0 && document.querySelectorAll('#slotGrid .slot:nth-child(1) .shape').length === 1), 'pictures: only Juni has the Whole/Round shape switch');
  const pickChooser = async (idx, file) => {
    const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), p.click(`#slotGrid .slot:nth-child(${idx}) [data-act=pick]`)]);
    await fc.setFiles(file);
  };
  const SLOT = ['hero', 'note', 'ground'];
  const pickInput = async (idx, file) => { await ev(p, s => { FRN.UI._pickSlot = s; }, SLOT[idx - 1]); await p.setInputFiles('#filePick', file); };
  const toastIs = (re, t) => p.waitForFunction(r => new RegExp(r).test(document.getElementById('toast').textContent) && !document.getElementById('toast').classList.contains('hidden'), re, { timeout: t || 10000 }).then(() => true, () => false);
  await pickChooser(1, { name: 'cat.png', mimeType: 'image/png', buffer: imgs.png });
  check(await toastIs('Picture saved'), 'pictures: transparent PNG for Juni (file chooser) → "Picture saved"');
  let st = await ev(p, () => ({ has: FRN.Assets.hasCustom('hero'), shape: localStorage.getItem('frn:shape_hero'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent, thumb: !!document.querySelector('#slotGrid .slot:nth-child(1) .prev img[src^="data:"]') }));
  check(st.has && st.shape === 'fit' && /Your picture/.test(st.tag) && st.thumb, 'pictures: Juni PNG stays a whole cut-out (shape fit), card shows it', JSON.stringify(st));
  await pickInput(2, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: imgs.photo });
  check(await toastIs('Picture saved'), 'pictures: JPEG photo for the note (setInputFiles) → saved');
  st = await ev(p, () => { const c = FRN.Assets.custom.note; const g = c.getContext('2d'); return { shape: localStorage.getItem('frn:shape_note'), w: c.width, h: c.height, corner: g.getImageData(2, 2, 1, 1).data[3], centre: g.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] }; });
  check(st.shape === 'circle' && st.w === st.h && st.corner === 0 && st.centre === 255, 'pictures: note photo becomes a round sticker (transparent corners)', JSON.stringify(st));
  await pickInput(3, { name: 'big.jpg', mimeType: 'image/jpeg', buffer: imgs.big });
  check(await toastIs('Picture saved', 20000), 'pictures: huge 4000×3000 rooftop → saved');
  st = await ev(p, async () => { const d = localStorage.getItem('frn:img_ground'); const im = new Image(); im.src = d; await im.decode(); return { w: im.naturalWidth, h: im.naturalHeight, kb: Math.round(d.length / 1024), jpeg: d.startsWith('data:image/jpeg') }; });
  check(st.w <= 1600 && st.h <= 1600 && st.jpeg && st.kb < 1500, 'pictures: huge rooftop picture is downscaled to ≤1600 px JPEG', JSON.stringify(st));
  check(await ev(p, () => localStorage.getItem('frn:shape_ground') === null), 'pictures: the rooftop (background) has no shape key');
  await pickInput(1, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
  check(await toastIs('Please choose a picture'), 'pictures: bad file (text) → friendly error toast');
  check(await ev(p, () => FRN.Assets.hasCustom('hero') && localStorage.getItem('frn:shape_hero') === 'fit'), 'pictures: a failed pick keeps the previous picture');
  await pickInput(1, { name: 'fake.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  check(await toastIs('could not be opened'), 'pictures: bad file (broken PNG) → friendly error toast');
  await pickInput(1, { name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  check(await toastIs('could not be opened'), 'pictures: empty 0-byte file → friendly error toast');
  check(await ev(p, () => FRN.Assets.hasCustom('hero')), 'pictures: Juni picture still there after the bad files');
  await pickInput(2, { name: 'tall.png', mimeType: 'image/png', buffer: imgs.tall });
  check(await toastIs('Picture saved'), 'pictures: a very tall picture for the note → saved');
  check(await ev(p, () => { const c = FRN.Assets.custom.note; return c.width === c.height; }), 'pictures: a tall picture still makes a square (round) note');
  await p.click('#slotGrid .slot:nth-child(1) [data-shape=circle]'); await sleep(150);
  check(await ev(p, () => localStorage.getItem('frn:shape_hero') === 'circle'), 'pictures: "Round" turns Juni into a sticker');
  await p.click('#slotGrid .slot:nth-child(1) [data-shape=fit]'); await sleep(150);
  check(await ev(p, () => localStorage.getItem('frn:shape_hero') === 'fit'), 'pictures: "Whole picture" turns it back');
  await p.screenshot({ path: path.join(OUT, 'pictures_cards.png') });
  await p.reload(); await waitMode(p, 'title');
  check(await ev(p, () => ['hero', 'note', 'ground'].every(s => FRN.Assets.hasCustom(s))), 'pictures: custom pictures survive a reload');
  await p.click('#btnPlay'); await waitPhase(p, 'playing');
  await ev(p, () => { __qa.calm(); __qa.note(120, -60); __qa.note(-140, -80, 2); const w = FRN.debug.world; w.setTarget(w.juni.x + 60, w.juni.y - 10); });
  await sleep(1200);
  const keys = await ev(p, () => ({ cache: [...FRN.Assets._cache.keys()].filter(k => k.startsWith('custom:')), bg: Object.keys(FRN.Game.renderer._bgCache).filter(k => k.startsWith('cg')), errs: FRN.debug.stats.errors }));
  check(keys.cache.some(k => k.startsWith('custom:hero')) && keys.cache.some(k => k.startsWith('custom:note')), 'pictures: custom Juni and note are drawn in game', keys.cache.join(','));
  check(keys.bg.length > 0, 'pictures: custom rooftop is drawn in game');
  check(keys.errs.length === 0, 'pictures: no frame errors while drawing custom pictures', keys.errs[0]);
  await p.screenshot({ path: path.join(OUT, 'pictures_ingame.png') });
  // Hoot with custom notes (claim ring + helper catch draw the custom sprite)
  await ev(p, () => { const w = FRN.debug.world; w.comboWindow = 60; w.goal = 999; for (let i = 0; i < 5; i++) { __qa.note(); w.update(1 / 120); } const T = w.juni; __qa.note(T.x < 480 ? 820 : 140, 200, 1, w, true).life = 60; });
  await p.waitForFunction(() => FRN.debug.world.stats.hootNotes >= 1, null, { timeout: 12000 }).catch(() => {});
  check(await ev(p, () => FRN.debug.world.stats.hootNotes >= 1 && FRN.debug.stats.errors.length === 0), 'pictures: Hoot catches a custom note, no errors');
  await ev(p, () => { __qa.sootOnJuni(); });
  await sleep(300);
  await ev(p, () => { const w = FRN.debug.world; w.soots = []; w.goal = w.got + 1; __qa.note(); });
  await p.waitForFunction(() => FRN.debug.world.level === 1, null, { timeout: 8000 });
  await sleep(1800);
  check(await ev(p, () => FRN.debug.stats.errors.length === 0 && Object.keys(FRN.Game.renderer._bgCache).some(k => k.startsWith('cg1'))), 'pictures: custom rooftop also covers the next season (calendar flip), no errors');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.click('#btnPauseMenu'); await sleep(300);
  await p.click('#btnCustomize'); await sleep(300);
  await p.click('#slotGrid .slot:nth-child(1) [data-act=reset]'); await sleep(200);
  st = await ev(p, () => ({ hero: FRN.Assets.hasCustom('hero'), note: FRN.Assets.hasCustom('note'), ls: localStorage.getItem('frn:img_hero'), shape: localStorage.getItem('frn:shape_hero'), tag: document.querySelector('#slotGrid .slot:nth-child(1) .tag').textContent }));
  check(!st.hero && st.note && st.ls === null && st.shape === null && /Original/.test(st.tag), 'pictures: Reset on Juni restores the original only', JSON.stringify(st));
  await p.click('#btnResetAll'); await sleep(200);
  st = await ev(p, () => ({ any: ['hero', 'note', 'ground'].some(s => FRN.Assets.hasCustom(s)), ls: Object.keys(localStorage).filter(k => /frn:(img|shape)_/.test(k)) }));
  check(!st.any && st.ls.length === 0, 'pictures: Reset all removes every picture', JSON.stringify(st.ls));
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await p.click('#btnPlay'); await waitPhase(p, 'playing'); await sleep(800);
  check(await ev(p, () => [...FRN.Assets._cache.keys()].every(k => !k.startsWith('custom:')) && Object.keys(FRN.Game.renderer._bgCache).every(k => !k.startsWith('cg')) && FRN.debug.stats.errors.length === 0), 'pictures: after Reset all the game draws the original art');
  allErrors.push(...p.errs);
  await closePage(p);
}

// ============================================================================================
async function testScoreCard(b) {
  const p = await openPage(b, null, '?mute=1&seed=45', 'scorecard');
  await startManual(p);
  await ev(p, () => { FRN.debug.world.score = 345; __qa.forceOver(); });
  await waitMode(p, 'over'); await sleep(800);
  check(await p.isVisible('#btnScoreCard'), 'card: Score Card button on the game-over screen');
  await ev(p, () => __qa.wrapStart());
  await p.click('#btnScoreCard');
  await p.waitForFunction(() => window.__scoreCard, null, { timeout: 10000 }).catch(() => {});
  let sc = await ev(p, () => ({ info: window.__scoreCard, vis: !document.getElementById('scScreen').classList.contains('hidden'), img: document.getElementById('scImg').src, mode: FRN.debug.mode, starts: FRN.Game.__starts }));
  check(sc.info && sc.info.w === 1080 && sc.info.h === 1350 && sc.info.bytes > 20000, 'card: makes a 1080×1350 PNG', JSON.stringify(sc.info && { w: sc.info.w, h: sc.info.h, bytes: sc.info.bytes }));
  check(sc.info && /I scored 345 in Juni's Rooftop Serenade!/.test(sc.info.text) && sc.info.info.score === '345', 'card: share text has the score and game name', sc.info && sc.info.text);
  check(sc.vis && /^blob:/.test(sc.img) && sc.mode === 'over' && sc.starts === 0, 'card: the card preview opens over the game-over screen (no restart)');
  await p.screenshot({ path: path.join(OUT, 'scorecard.png') });
  await p.keyboard.press('Escape'); await sleep(250);
  sc = await ev(p, () => ({ vis: !document.getElementById('scScreen').classList.contains('hidden'), mode: FRN.debug.mode, ui: FRN.UI.current, foc: document.activeElement && document.activeElement.id }));
  check(!sc.vis && sc.mode === 'over' && sc.ui === 'scrOver', 'card: Esc closes the card only (still on game over)', JSON.stringify(sc));
  check(sc.foc === 'btnScoreCard', 'card: focus returns to the Score Card button', sc.foc);
  for (const key of ['Enter', 'Space']) {
    await ev(p, () => { __qa.wrapStart(); window.__scoreCard = null; document.getElementById('btnScoreCard').focus(); });
    await p.keyboard.press(key);
    await p.waitForFunction(() => window.__scoreCard && !document.getElementById('scScreen').classList.contains('hidden'), null, { timeout: 5000 }).catch(() => {}); await sleep(100);
    sc = await ev(p, () => ({ card: !!window.__scoreCard, vis: !document.getElementById('scScreen').classList.contains('hidden'), mode: FRN.debug.mode, starts: FRN.Game.__starts, foc: document.activeElement && (document.activeElement.id || document.activeElement.tagName) }));
    check(sc.card && sc.vis && sc.mode === 'over' && sc.starts === 0, 'card: ' + key + ' on the focused Score Card button opens the card, no restart', JSON.stringify(sc));
    await ev(p, () => __qa.wrapStart());
    await p.keyboard.press(key); await sleep(400);
    const after = await ev(p, () => ({ mode: FRN.debug.mode, starts: FRN.Game.__starts, vis: !document.getElementById('scScreen').classList.contains('hidden') }));
    check(after.starts === 0 && after.mode === 'over', 'card: ' + key + ' on the card\'s focused control (' + sc.foc + ') does not start a game behind the card', JSON.stringify(after));
    if (after.mode !== 'over') {
      await ev(p, () => { document.getElementById('scScreen').classList.add('hidden'); });
      await waitPhase(p, 'playing'); await ev(p, () => { __qa.calm(); FRN.debug.world.score = 345; __qa.forceOver(); }); await waitMode(p, 'over'); await sleep(800);
    } else {
      await p.click('#scClose').catch(() => {}); await sleep(200);
    }
  }
  await ev(p, () => { window.__scoreCard = null; });
  await p.click('#btnScoreCard'); await p.waitForFunction(() => window.__scoreCard, null, { timeout: 10000 }).catch(() => {});
  await p.click('#scClose'); await sleep(200);
  check(await ev(p, () => document.getElementById('scScreen').classList.contains('hidden')), 'card: Close hides the card');
  await ev(p, () => __qa.wrapStart());
  await p.click('#btnAgain'); await sleep(300);
  check(await ev(p, () => FRN.Game.__starts === 1 && FRN.debug.mode === 'playing' && __qa.visibleScreens().length === 0), 'card: Play Again after the card starts exactly one clean game');
  allErrors.push(...p.errs.filter(e => !/score card/i.test(e)));
  check(p.errs.length === 0, 'card: zero console errors', p.errs.slice(0, 2).join(' | '));
  await closePage(p);
  const t = await openPage(b, { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, '?mute=1&seed=46', 'card-touch');
  await t.tap('#btnPlay'); await waitPhase(t, 'playing'); await ev(t, () => { __qa.calm(); FRN.debug.world.score = 1300; __qa.forceOver(); });
  await waitMode(t, 'over'); await sleep(900);
  const bb = await ev(t, () => { const r = document.getElementById('btnScoreCard').getBoundingClientRect(); return { t: r.top, b: r.bottom, l: r.left, r: r.right, H: innerHeight, W: innerWidth }; });
  check(bb.t >= 0 && bb.b <= bb.H && bb.l >= 0 && bb.r <= bb.W, 'card: Score Card button on screen on an iPhone (844×390)', JSON.stringify(bb));
  await ev(t, () => { window.__scoreCard = null; });
  await t.tap('#btnScoreCard');
  await t.waitForFunction(() => window.__scoreCard, null, { timeout: 10000 }).catch(() => {});
  const tc = await ev(t, () => { const pn = document.querySelector('#scScreen .panel').getBoundingClientRect(), cl = document.getElementById('scClose').getBoundingClientRect(); return { card: !!window.__scoreCard, mode: FRN.debug.mode, pn: { t: pn.top, b: pn.bottom }, close: { t: cl.top, b: cl.bottom }, H: innerHeight }; });
  check(tc.card && tc.mode === 'over', 'card: tapping Score Card on a phone opens the card', JSON.stringify(tc));
  check(tc.close.b <= tc.H + 0.5 && tc.close.t >= 0, 'card: the card\'s Close button is on screen on an iPhone (844×390)', JSON.stringify(tc));
  await t.screenshot({ path: path.join(OUT, 'scorecard_iphone.png') });
  await t.tap('#scClose'); await sleep(900);
  check(await ev(t, () => FRN.debug.mode === 'over' && document.getElementById('scScreen').classList.contains('hidden')), 'card: tapping Close on a phone closes it (no ghost click on Play Again)');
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
    if (v.insets) {
      await ev(p, I => { const s = document.createElement('style'); s.textContent = `#safeProbe{padding:${I.top}px ${I.right}px ${I.bottom}px ${I.left}px !important}`; document.head.appendChild(s); FRN.Game.relayout(); }, v.insets);
    }
    const geo = () => ev(p, () => {
      const R = FRN.Game.renderer, s = R.cssScale, H = __qa.hudGeo();
      const nh = FRN.debug.world.maxHearts, hx0 = H.right - nh * 28 - 14, mx0 = H.left + 186, mx1 = hx0 - 22;
      const k = H.k || 1, hx = x => H.left + (x - H.left) * k, hy = y => H.top + (y - H.top) * k;
      const rect = (x, y, w, h) => ({ l: (hx(x) + R.ox) * s, t: (hy(y) + R.oy) * s, r: (hx(x + w) + R.ox) * s, b: (hy(y + h) + R.oy) * s });
      const plain = (x, y, w, h) => ({ l: (x + R.ox) * s, t: (y + R.oy) * s, r: (x + w + R.ox) * s, b: (y + h + R.oy) * s });
      const hud = document.getElementById('hud').getBoundingClientRect();
      const c = document.getElementById('game').getBoundingClientRect();
      const A = FRN.ARENA, mw = Math.max(120, mx1 - mx0);
      return { score: rect(H.left, H.top, 168, 76), hearts: rect(hx0 - 4, H.top, nh * 28 + 22, 42), meter: rect(mx0, H.top, mw, 42), meterW: mx1 - mx0,
        combo: rect(mx0 + mw / 2 - 68, H.top + 50, 136, 32), hootMeter: rect(H.left, H.top + 50, 168, 26),
        hud: { l: hud.left, t: hud.top, r: hud.right, b: hud.bottom, w: hud.width }, btn: document.getElementById('btnPause').getBoundingClientRect().width,
        canvas: { w: c.width, h: c.height }, arena: plain(A.x, A.y, A.w, A.h), hudK: k, cssScale: s, backing: [R.c.width, R.c.height], safe: R.insets };
    });
    const inside = (r, W, H, I) => { I = I || { top: 0, right: 0, bottom: 0, left: 0 }; return r.l >= I.left - 0.5 && r.t >= I.top - 0.5 && r.r <= W - I.right + 0.5 && r.b <= H - I.bottom + 0.5; };
    const apart = (a, c) => a.r <= c.l + 0.5 || c.r <= a.l + 0.5 || a.b <= c.t + 0.5 || c.b <= a.t + 0.5;
    await sleep(1500);
    await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_title.png') });
    const tw = await ev(p, () => { const r = document.querySelector('#scrTitle .title-wrap').getBoundingClientRect(); const pb = document.getElementById('btnPlay').getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, play: { l: pb.left, t: pb.top, r: pb.right, b: pb.bottom, h: pb.height } }; });
    check(inside(tw.play, v.w, v.h) && tw.play.h >= 30, n + ': title Play button fully on screen and ≥30 px tall', JSON.stringify(tw.play));
    check(inside(tw, v.w, v.h), n + ': title block fits the screen', JSON.stringify({ t: tw.t | 0, b: tw.b | 0 }));
    check(!(await p.isVisible('#rotate')), n + ': no rotate prompt on the title');
    for (const id of ['scrHow', 'scrSettings', 'scrCustom']) {
      await ev(p, i => FRN.UI.open(i, 'scrTitle'), id); await sleep(350);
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
      await ev(p, () => FRN.UI.back()); await sleep(200);
    }
    // in game
    await ev(p, () => FRN.Game.startGame());
    const portraitPhone = v.w < v.h && v.touch && Math.min(v.w, v.h) < 600;
    if (!portraitPhone) { await waitPhase(p, 'playing'); await ev(p, () => __qa.calm()); } else await sleep(400);
    if (portraitPhone) {
      check(await p.isVisible('#rotate'), n + ': portrait phone shows the "turn sideways" prompt');
      const t1 = await ev(p, () => FRN.debug.world.t); await sleep(300);
      check(await ev(p, () => FRN.debug.world.t) === t1, n + ': game waits while the rotate prompt is up');
      await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_rotate.png') });
      await p.tap('#btnRotateOk'); await sleep(300);
      check(!(await p.isVisible('#rotate')) && await ev(p, () => FRN.debug.mode === 'playing'), n + ': "Play upright anyway" dismisses it');
      await sleep(300);
      check(await ev(p, () => FRN.debug.world.t) > t1, n + ': game runs upright after dismissing');
      await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
      await ev(p, () => FRN.Game.startGame()); await sleep(300);
      check(!(await p.isVisible('#rotate')), n + ': once dismissed, the prompt stays away for the session (new run)');
      await waitPhase(p, 'playing'); await ev(p, () => __qa.calm());
    } else {
      check(!(await p.isVisible('#rotate')), n + ': no rotate prompt');
    }
    // show Hoot's bar + a combo badge for the screenshot / overlap checks
    await ev(p, () => { const w = FRN.debug.world; w.combo = 6; w.comboT = 30; w.comboWindow = 30; w._hootEnter(); });
    await sleep(600);
    const gm = await geo();
    await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_game.png') });
    // banners / ribbons must be drawn in the plain stage transform (not inside the HUD's ×k scale)
    const bt = await ev(p, () => new Promise(res => {
      const R = FRN.Game.renderer, o = R._banners;
      R._banners = function () { const m = this.g.getTransform(); R._banners = o; res({ a: m.a, e: m.e, f: m.f, px: this.px, ox: this.ox * this.px, oy: this.oy * this.px, rib: !!this.ribbon }); return o.apply(this, arguments); };
    }));
    check(Math.abs(bt.a - bt.px) < 1e-3 && Math.abs(bt.e - bt.ox) < 0.5 && Math.abs(bt.f - bt.oy) < 0.5, n + ': banners ("Hoot is here!", season banners) are drawn unscaled, centred on the stage', JSON.stringify({ scale: +(bt.a / bt.px).toFixed(2), dx: +((bt.e - bt.ox) / bt.px).toFixed(0), dy: +((bt.f - bt.oy) / bt.px).toFixed(0), hudK: gm.hudK }));
    check(Math.abs(gm.canvas.w - v.w) < 1 && Math.abs(gm.canvas.h - v.h) < 1, n + ': canvas fills the viewport', JSON.stringify(gm.canvas));
    check(gm.backing[0] * gm.backing[1] <= 1920 * 1080 * 1.05, n + ': canvas backing store ≤ ~1920×1080', gm.backing.join('×'));
    check(inside(gm.hud, v.w, v.h), n + ': HTML HUD buttons inside the screen', JSON.stringify(gm.hud));
    check(gm.btn >= 44 || !v.touch, n + ': HUD buttons ≥ 44 px on touch', 'w=' + gm.btn.toFixed(1));
    check(inside(gm.score, v.w, v.h, v.insets) && inside(gm.hearts, v.w, v.h, v.insets) && inside(gm.meter, v.w, v.h, v.insets), n + ': score + Hoot meter, song meter and hearts inside the safe area', JSON.stringify({ s: gm.score, h: gm.hearts, safe: gm.safe }));
    check(gm.hearts.r <= gm.hud.l + 0.5 || gm.hearts.b <= gm.hud.t || gm.hearts.t >= gm.hud.b, n + ': hearts do not overlap the pause/sound buttons', 'hearts.r=' + gm.hearts.r.toFixed(0) + ' hud.l=' + gm.hud.l.toFixed(0));
    check(gm.meterW >= 120 && gm.meter.r <= gm.hearts.l + 0.5 && gm.score.r <= gm.meter.l + 0.5, n + ': song meter sits between score and hearts without overlap', 'meterW=' + gm.meterW.toFixed(0));
    check(apart(gm.combo, gm.hootMeter), n + ': combo badge does not overlap the Hoot meter', JSON.stringify({ c: gm.combo, h: gm.hootMeter }));
    check(inside(gm.arena, v.w, v.h), n + ': the whole play arena is on screen', JSON.stringify(gm.arena));
    check(gm.hud.b <= gm.arena.t + 2 || gm.hud.l >= gm.arena.r - 2, n + ': HTML HUD buttons do not cover the play arena', JSON.stringify({ hudB: gm.hud.b | 0, arenaT: gm.arena.t | 0 }));
    check(42 * gm.hudK * gm.cssScale >= 16, n + ': HUD pills ≥ 16 CSS px tall', (42 * gm.hudK * gm.cssScale).toFixed(1) + ' px (HUD ×' + gm.hudK.toFixed(2) + ')');
    if (portraitPhone) check(gm.hudK >= 1.3, n + ': upright phone draws the HUD bigger (≥ ×1.3)', 'k=' + gm.hudK.toFixed(2));
    const [cx, cy] = await toScreen(p, 700, 420);
    const x0 = await ev(p, () => FRN.debug.world.juni.x);
    if (v.touch) {
      const cdp = await p.ctxRef.newCDPSession(p);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: cx, y: cy, id: 1 }] }); await holdGame(p, 0.5);
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else { await p.mouse.move(cx, cy); await p.mouse.down(); await holdGame(p, 0.5); await p.mouse.up(); }
    check(await ev(p, () => FRN.debug.world.juni.x) > x0 + 60, n + ': holding on the field trots Juni');
    await ev(p, () => FRN.Game.pause()); await sleep(300);
    let r = await ev(p, () => { const pr = document.querySelector('#scrPause .panel').getBoundingClientRect(); return { vis: __qa.visibleScreens(), l: pr.left, t: pr.top, r: pr.right, b: pr.bottom }; });
    check(r.vis.join() === 'scrPause' && inside(r, v.w, v.h), n + ': pause panel alone and on screen', JSON.stringify(r));
    await ev(p, () => FRN.Game.resume()); await waitPhase(p, 'playing');
    await ev(p, () => __qa.forceOver()); await waitMode(p, 'over'); await sleep(400);
    r = await ev(p, () => { const pn = document.querySelector('#scrOver .panel'), pr = pn.getBoundingClientRect(), a = document.getElementById('btnAgain').getBoundingClientRect(), c = document.getElementById('btnScoreCard').getBoundingClientRect(); return { vis: __qa.visibleScreens(), l: pr.left, t: pr.top, r: pr.right, b: pr.bottom, again: { l: a.left, t: a.top, r: a.right, b: a.bottom }, card: { l: c.left, t: c.top, r: c.right, b: c.bottom }, scroll: pn.scrollHeight > pn.clientHeight + 2 }; });
    await p.screenshot({ path: path.join(OUT, 'layout_' + n + '_over.png') });
    check(r.vis.join() === 'scrOver' && inside(r, v.w, v.h) && inside(r.again, v.w, v.h), n + ': game-over panel and Play Again on screen', JSON.stringify({ t: r.t | 0, b: r.b | 0 }));
    check(inside(r.card, v.w, v.h) || r.scroll, n + ': Score Card button on screen (or reachable by scrolling)', JSON.stringify(r.card));
    check(!(await p.isVisible('#rotate')), n + ': no rotate prompt on the game-over screen');
    if (v.touch) {
      await p.setViewportSize({ width: v.h, height: v.w }); await sleep(500);
      const r2 = await ev(p, () => ({ W: innerWidth, H: innerHeight, c: document.getElementById('game').getBoundingClientRect().width, s: FRN.Game.renderer.cssScale, portrait: FRN.Game.renderer.portrait }));
      check(Math.abs(r2.c - r2.W) < 1 && r2.portrait === (r2.H > r2.W), n + ': rotating the device re-fits the canvas', JSON.stringify(r2));
      await ev(p, () => { FRN.Game._rotOk = false; FRN.Game.startGame(); }); await sleep(400);
      const rot = await ev(p, () => ({ on: !document.getElementById('rotate').classList.contains('hidden'), portrait: FRN.Game.renderer.portrait, min: Math.min(innerWidth, innerHeight) }));
      check(rot.on === (rot.portrait && rot.min < 600), n + ': rotate prompt shown exactly when a phone is upright', JSON.stringify(rot));
      if (rot.on) {
        // turning back to landscape mid-run hides it and the game goes on
        await p.setViewportSize({ width: v.w, height: v.h }); await sleep(500);
        check(!(await p.isVisible('#rotate')) && await ev(p, () => FRN.debug.mode === 'playing'), n + ': turning back sideways hides the prompt');
      }
    }
    check(await ev(p, () => FRN.debug.stats.errors.length === 0), n + ': no frame errors');
    check(p.errs.length === 0, n + ': zero console errors', p.errs.slice(0, 2).join(' | '));
    allErrors.push(...p.errs);
    await closePage(p);
  }
}

// ============================================================================================
async function testLongBot(b) {
  // A: skill-1 bot on Normal (goes deep into later seasons); B: weak bot on Hard (dies often → autorestart path)
  await botRun(b, 'botA', '?autostart=1&bot=1&speed=16&autorestart=1&mute=1&seed=61&diff=normal', BOT_SECONDS, false);
  await botRun(b, 'botB', '?autostart=1&bot=1&speed=16&autorestart=1&mute=1&seed=62&diff=hard&skill=0.15', 30, true);
}
async function botRun(b, tag, query, secs, expectDeaths) {
  const p = await openPage(b, { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, query, tag);
  await ev(p, () => {
    // record Hoot's height (and her gap to the note) at every helper catch
    window.__hz = [];
    const oc = FRN.World.prototype._catch;
    FRN.World.prototype._catch = function (idx, helper) { if (helper && __hz.length < 2000) { const n = this.notes[idx]; __hz.push(+(this.hoot.z - n.z).toFixed(1)); } return oc.apply(this, arguments); };
    window.__peak = { p: 0, fx: 0, hootHelp: 0, hoots: 0, hootNotes: 0, turns: 0, lastPrev: -1, hv: 0, maxIntro: 0, maxClear: 0, maxDead: 0, maxLeave: 0, leaveT0: null, hootVisitsSeen: 0, lastHs: 'off', overWait: 0, overT0: null };
    const f = () => {
      const R = FRN.Game.renderer, W = FRN.debug.weather, w = FRN.debug.world, G = FRN.Game;
      __peak.p = Math.max(__peak.p, W ? W.particles.length : 0); __peak.fx = Math.max(__peak.fx, R.texts.length + R.rings.length);
      if (w) {
        const H = w.hoot;
        if (H.state === 'help') { __peak.hootHelp++; __peak.hv = Math.max(__peak.hv, Math.hypot(H.vx, H.vy)); if (H.left > H.dur + 1e-6) __peak.badLeft = H.left; }
        if (H.state === 'leave') { if (__peak.leaveT0 == null) __peak.leaveT0 = w.t; __peak.maxLeave = Math.max(__peak.maxLeave, w.t - __peak.leaveT0); } else __peak.leaveT0 = null;
        if (H.state === 'enter' && __peak.lastHs !== 'enter') __peak.hootVisitsSeen++;
        __peak.lastHs = H.state;
        __peak.hoots = Math.max(__peak.hoots, w.stats.hoots); __peak.hootNotes = Math.max(__peak.hootNotes, w.stats.hootNotes);
        if (w.phase === 'intro') __peak.maxIntro = Math.max(__peak.maxIntro, w.phaseT);
        if (w.phase === 'clear') __peak.maxClear = Math.max(__peak.maxClear, w.phaseT);
        if (G.mode === 'playing' && G.deadT >= 0) __peak.maxDead = Math.max(__peak.maxDead, G.deadT);
        if (G.mode === 'over') { if (__peak.overT0 == null) __peak.overT0 = performance.now(); __peak.overWait = Math.max(__peak.overWait, performance.now() - __peak.overT0); } else __peak.overT0 = null;
        for (const c of w.notes) if (!(isFinite(c.x) && isFinite(c.y) && isFinite(c.z))) __peak.nan = true;
        if (!(isFinite(w.juni.x) && isFinite(w.juni.y) && isFinite(H.x) && isFinite(H.y) && isFinite(H.z))) __peak.nan = true;
        if (w.juni.x < 0 || w.juni.x > 960 || w.juni.y < 0 || w.juni.y > 540) __peak.juniOut = [w.juni.x, w.juni.y];
        if (w.hearts > w.maxHearts || w.hearts < 0) __peak.badHearts = w.hearts;
      }
      if (R.vis.prev >= 0 && __peak.lastPrev < 0) __peak.turns++;
      __peak.lastPrev = R.vis.prev;
      requestAnimationFrame(f);
    };
    requestAnimationFrame(f);
  });
  const samples = [];
  let maxP = 0, maxFx = 0, maxCache = 0, maxBg = 0, maxNotes = 0, maxSoots = 0, stuck = 0;
  const t0 = Date.now();
  let heap0 = null, heapMax = 0, prevT = -1, prevGames = -1, prevMode = '';
  while (Date.now() - t0 < secs * 1000) {
    await sleep(1000);
    const s = await ev(p, () => {
      const st = FRN.debug.getState(), R = FRN.Game.renderer;
      return { t: st.t, p: st.particles, fx: st.fx, level: st.level, mode: st.mode, phase: st.phase, games: FRN.debug.stats.games, errs: FRN.debug.stats.errors.length,
        cache: FRN.Assets._cache.size, bg: Object.keys(R._bgCache).length, notes: st.notes.length, soots: st.soots.length, heap: performance.memory ? performance.memory.usedJSHeapSize : 0,
        events: FRN.debug.world._events.length, hoots: st.stats.hoots, hootNotes: st.stats.hootNotes, notesCaught: st.stats.notes, screens: __qa.visibleScreens() };
    });
    // world time must advance every second unless a new game just began
    if (s.mode === 'playing' && prevMode === 'playing' && s.games === prevGames && prevT >= 0 && s.t <= prevT) { stuck++; console.log('     ' + tag + ': world time did not advance: ' + prevT.toFixed(2) + ' -> ' + s.t.toFixed(2) + ' phase=' + s.phase); }
    prevT = s.t; prevGames = s.games; prevMode = s.mode;
    samples.push(s);
    maxP = Math.max(maxP, s.p); maxFx = Math.max(maxFx, s.fx); maxCache = Math.max(maxCache, s.cache); maxBg = Math.max(maxBg, s.bg);
    maxNotes = Math.max(maxNotes, s.notes); maxSoots = Math.max(maxSoots, s.soots);
    if (Date.now() - t0 > 10000 && heap0 == null) heap0 = s.heap;
    heapMax = Math.max(heapMax, s.heap);
  }
  await p.screenshot({ path: path.join(OUT, tag + '_end.png') });
  const last = samples[samples.length - 1];
  const peak = await ev(p, () => __peak); maxP = Math.max(maxP, peak.p); maxFx = Math.max(maxFx, peak.fx);
  const st = await ev(p, () => ({ stats: FRN.debug.stats }));
  const maxLevel = Math.max(...samples.map(x => x.level));
  console.log('     ' + tag + ': level now=' + last.level + ' mode=' + last.mode + ' max level=' + maxLevel + ' hoots(max in a run)=' + peak.hoots + ' hootNotes(max)=' + peak.hootNotes + ' hootSpeedMax=' + peak.hv.toFixed(0) + ' flips=' + peak.turns);
  console.log('     ' + tag + ': games=' + st.stats.games + ' scores=' + JSON.stringify(st.stats.scores.slice(0, 12)) + ' levels=' + JSON.stringify(st.stats.levels.slice(0, 12)));
  console.log('     ' + tag + ': maxParticles=' + maxP + ' maxFx=' + maxFx + ' maxSpriteCache=' + maxCache + ' maxBgCache=' + maxBg + ' maxNotes=' + maxNotes + ' maxSoots=' + maxSoots + ' heap0=' + ((heap0 || 0) / 1e6).toFixed(1) + 'MB heapMax=' + (heapMax / 1e6).toFixed(1) + 'MB');
  console.log('     ' + tag + ': maxIntro=' + peak.maxIntro.toFixed(2) + ' maxClear=' + peak.maxClear.toFixed(2) + ' maxNap=' + peak.maxDead.toFixed(2) + ' maxLeave=' + peak.maxLeave.toFixed(2) + ' overWaitMs=' + peak.overWait.toFixed(0));
  check(st.stats.errors.length === 0, tag + ': no frame errors in ' + secs + ' s at speed 16', st.stats.errors[0]);
  check(stuck === 0, tag + ': the world never freezes during play (no stuck state)', 'stuck samples=' + stuck);
  check(peak.maxIntro < 1.3 && peak.maxClear < 2.75, tag + ': intro / clear phases always end (≤ 1.2 / 2.6 s)', JSON.stringify({ i: peak.maxIntro, c: peak.maxClear }));
  check(peak.maxDead < 2.1, tag + ': the nap always leads to the game-over screen (≤ 1.8 s)', 'max=' + peak.maxDead.toFixed(2));
  check(peak.maxLeave < 4, tag + ': Hoot always finishes leaving (no stuck "leave")', 'max=' + peak.maxLeave.toFixed(2));
  check(samples.every(s => s.mode !== 'playing' || s.screens.length === 0), tag + ': no menu left open over a running game');
  if (expectDeaths) {
    check(st.stats.games >= 2 && samples.some(x => x.mode === 'playing'), tag + ': autorestart starts new games after game over', 'games=' + st.stats.games);
    check(st.stats.scores.length === st.stats.games && st.stats.times.every(x => x > 0), tag + ': every finished game is recorded');
    check(peak.overWait < 1500, tag + ': autorestart leaves the game-over screen quickly', 'max ' + peak.overWait.toFixed(0) + ' ms');
  } else {
    check(maxLevel >= 4, tag + ': the skill-1 bot finishes the whole year (4 seasons)', 'max level=' + maxLevel);
    check(peak.hoots >= 2 && peak.hootHelp > 0 && peak.hootNotes >= 2, tag + ': Hoot visits and catches notes during the bot run', JSON.stringify({ hoots: peak.hoots, hootNotes: peak.hootNotes }));
    check(peak.turns >= 3, tag + ': calendar flips happen between seasons', 'flips=' + peak.turns);
  }
  const hz = (await ev(p, () => window.__hz)).slice().sort((a, b) => a - b);
  const med = hz.length ? hz[hz.length >> 1] : null;
  console.log('     ' + tag + ': Hoot catches=' + hz.length + ' height above the note at the catch: min=' + hz[0] + ' median=' + med + ' max=' + hz[hz.length - 1]);
  if (hz.length) check(med <= 30, tag + ': Hoot is close to the note when she catches it (median gap ≤ 30 px)', 'median gap ' + med + ' px, max ' + hz[hz.length - 1]);
  check(peak.hv <= 261, tag + ': Hoot never flies faster than hootSpeed while helping', 'max=' + peak.hv.toFixed(1));
  check(!peak.badLeft, tag + ': Hoot\'s time never exceeds her visit length', String(peak.badLeft || ''));
  check(!peak.nan, tag + ': no NaN positions (notes, Juni, Hoot)');
  check(!peak.juniOut, tag + ': Juni stays on the stage', JSON.stringify(peak.juniOut || ''));
  check(peak.badHearts === undefined, tag + ': hearts stay within 0…max', String(peak.badHearts));
  check(maxP <= 260, tag + ': particles ≤ 260', 'max=' + maxP);
  check(maxFx <= 120, tag + ': renderer texts + rings stay bounded (≤120)', 'max=' + maxFx);
  check(maxCache <= 400 && maxBg <= 16, tag + ': sprite / background caches stay bounded', 'sprites=' + maxCache + ' bg=' + maxBg);
  check(maxNotes <= 30 && maxSoots <= 6, tag + ': entity counts bounded', 'notes=' + maxNotes + ' soots=' + maxSoots);
  check(samples.every(s => s.events <= 2), tag + ': world event queue is drained every frame', 'max queued=' + Math.max(...samples.map(s => s.events)));
  check(!heap0 || heapMax < heap0 * 1.8 + 30e6, tag + ': JS heap does not grow without bound', ((heap0 || 0) / 1e6).toFixed(1) + ' → max ' + (heapMax / 1e6).toFixed(1) + ' MB');
  check(p.errs.length === 0, tag + ': zero console errors', p.errs.slice(0, 2).join(' | '));
  check(await ev(p, () => Object.keys(localStorage).every(k => !k.startsWith('frn:best_'))), tag + ': bot games never write a best score');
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
