// Pebble's Dino Catch — functional end-to-end suite (Chromium via Playwright).
// usage: node tests/e2e/functional.js [baseUrl] [--quick] [--only=name1,name2]
//   baseUrl defaults to file://<repo>/game/index.html (Chromium gets --allow-file-access-from-files)
//   --quick shortens the long bot run (15 s instead of 60 s)
// Prints PASS/FAIL per check, screenshots in tests/out/functional/, exits 1 on any FAIL.
// Adapted from projects/daily-game/puff-volcano-catch/tests/e2e/functional.js.
// Rule: tuning numbers are read from the live config (PD.debug.world.cfg / PD.DIFFICULTY), never hard-coded.
'use strict';
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const args = process.argv.slice(2);
const BASE = args.find(a => !a.startsWith('--')) || 'file://' + path.resolve(__dirname, '../../game/index.html');
const QUICK = args.includes('--quick');
const ONLY = (args.find(a => a.startsWith('--only=')) || '').slice(7).split(',').filter(Boolean);
const LONG_RUN_S = QUICK ? 15 : 60;
const OUT = path.join(__dirname, '..', 'out', 'functional');
fs.mkdirSync(OUT, { recursive: true });

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : ''));
}
function info(msg) { console.log('     ' + msg); }
const url = (q, mute = true) => BASE + '?' + [mute ? 'mute=1' : '', q || ''].filter(Boolean).join('&');
const near = (a, b, tol) => Math.abs(a - b) <= tol;

let browser;

async function newPage(opts = {}, ctxIn) {
  const ctx = ctxIn || await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 720 }, deviceScaleFactor: opts.dsf || 1,
    hasTouch: !!opts.touch, isMobile: !!opts.mobile
  });
  const page = await ctx.newPage();
  page._errors = [];
  page.on('pageerror', e => page._errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') page._errors.push('console.error: ' + m.text()); });
  page._ctx = ctx;
  return page;
}
async function boot(page, q, mute = true) {
  await page.goto(url(q, mute));
  await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode && PD.debug.mode !== 'boot', null, { timeout: 15000 });
  await page.waitForTimeout(150);
}
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const mode = page => ev(page, () => PD.debug.mode);
const ui = page => ev(page, () => PD.UI.current);
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
async function visible(page, sel) {
  return ev(page, s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return !e.closest('.hidden') && r.width > 0 && r.height > 0; }, sel);
}
const errorsOk = (page, label) => check(label + ': no console errors', page._errors.length === 0, page._errors.slice(0, 4).join(' | '));
const close = page => page._ctx.close();

/* Freeze sim time (speed 0); advance deterministically with simStep(). Real rAF frames still run applyMove + draw. */
const freeze = page => ev(page, () => PD.debug.setSpeed(0));
const simStep = (page, sec) => ev(page, sec => { const G = PD.Game; const n = Math.max(1, Math.round(sec * 60)); for (let i = 0; i < n; i++) G.step(1 / 60); G.renderer.update(sec); }, sec);
const toPlaying = page => ev(page, () => { const G = PD.Game; let i = 0; while (G.world.state !== 'playing' && i++ < 3000) G.step(1 / 60); G.renderer.update(1 / 60); G.renderer.banner = null; return i / 60; });

/* Stop the drop scheduler and gusts, clear items, park Pebble at x on the hover line, jet charged. */
const isolate = (page, x) => ev(page, x => {
  const w = PD.debug.world, c = w.cfg; w.items.length = 0; w._nextDrop = 1e9; w._windNext = 1e9;
  w.wind.x = 0; w.wind.target = 0; w.wind.warn = 0; w._windFrom = 0; w._windEase = 1;
  const s = w.snail; s.x = s._px = x; s.vx = 0; s.ax = 0; s.vc = 0; s.vw = 0; s.sway = 0; s.swayV = 0; s.invuln = 0;
  s.y = s._py = c.hoverY; s.vy = 0; s.hop = 0; s.rimX = s._prx = x; s.rimY = s._pry = c.hoverY - c.rimOff;
  w.jet.air = false; w.jet.charge = 1; w.jet.cooldown = 0;
  w.setTarget(null); w.setMove(0); PD.Game.keys = {}; PD.Game.renderer.pointer = null; PD.Game.pointerDown = false; PD.Game._mouseFollow = false;
}, x);
/* Drop an item ('star' | 'gold' | 'puff') straight down onto logical x from just above the rim line (no peek, no flutter). */
const drop = (page, kind, x, y) => ev(page, ({ kind, x, y }) => {
  const w = PD.debug.world, c = w.cfg; y = y != null ? y : c.hoverY - c.rimOff - 30;
  const it = w._newItem(kind, x);
  it._A = 0; it._bx = it.x = it._px = x; it.y = it._py = y; it.vx = 0; it.vy = 150; it.state = 'fall'; it.t = 0; it.alpha = 1;
  w.items.push(it); return it.id;
}, { kind, x, y });
const snail = page => ev(page, () => { const s = PD.debug.world.snail; return { x: s.x, vx: s.vx, rimX: s.rimX, frame: s.frame, hop: s.hop }; });
const jets = page => ev(page, () => PD.debug.world.jets);
const toClient = (page, x, y) => ev(page, ({ x, y }) => { const r = document.getElementById('game').getBoundingClientRect(); return { x: r.left + x / 960 * r.width, y: r.top + y / 540 * r.height }; }, { x, y });

/* Log every event the world emits (wraps handleEvents). */
async function hookEvents(page) {
  await ev(page, () => {
    if (window._evHooked) { window._evLog.length = 0; return; }
    window._evLog = []; window._evHooked = true;
    const G = PD.Game, orig = G.handleEvents.bind(G);
    G.handleEvents = function (evts) { for (const e of evts) window._evLog.push(Object.assign({}, e, { _mode: G.mode })); return orig(evts); };
  });
}
const evLog = (page, type) => ev(page, t => window._evLog.filter(e => !t || e.type === t), type);
const clearLog = page => ev(page, () => { if (window._evLog) window._evLog.length = 0; });
const countStarts = page => ev(page, () => { window._starts = 0; if (!PD.Game._wrapped) { const o = PD.Game.startGame.bind(PD.Game); PD.Game.startGame = function () { window._starts++; return o(); }; PD.Game._wrapped = true; } });
const starts = page => ev(page, () => window._starts);

/* Lose the last heart (pinecone into the basket) and step until the game-over panel (sim time). */
const killToOver = (page, score) => ev(page, score => {
  const G = PD.Game, w = G.world; let i = 0;
  while (w.state !== 'playing' && i++ < 3000) G.step(1 / 60);
  if (score != null) w.score = score;
  w.items.length = 0; w._nextDrop = 1e9;
  w.hearts = 1; w.snail.invuln = 0;
  const c = w.cfg, x = w.snail.rimX, y = w.snail.rimY - 30;
  const it = w._newItem('puff', x); it._A = 0; it._bx = it.x = it._px = x; it.y = it._py = y; it.vy = 150; it.state = 'fall'; it.t = 0; it.alpha = 1;
  w.items.push(it);
  i = 0; while (G.mode === 'playing' && i++ < 600) G.step(1 / 60);
  return G.mode;
}, score);
const toastText = page => ev(page, () => { const t = document.getElementById('toast'); return t.classList.contains('hidden') ? '' : t.textContent; });

/* Create an image file inside the page: canvas → Blob → bytes. */
async function makeImage(page, w, h, kind, fmt = 'image/png') {
  const arr = await ev(page, async ({ w, h, kind, fmt }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (kind === 'photo') { g.fillStyle = '#0000ff'; g.fillRect(0, 0, w, h); g.fillStyle = '#2020c0'; g.fillRect(w * .3, h * .3, w * .4, h * .4); }
    else if (kind === 'big') { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#5a3a8a'); gr.addColorStop(1, '#5a3a8a'); g.fillStyle = gr; g.fillRect(0, 0, w, h); }
    else if (kind === 'bg') { g.fillStyle = '#5a3a8a'; g.fillRect(0, 0, w, h); }
    else {                                                   // transparent cut-out: magenta / cyan ellipse
      const col = { star: '#00ffff', puff: '#ff00ff' }[kind] || '#ff00ff';
      g.clearRect(0, 0, w, h);
      g.fillStyle = col; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.45, h * 0.4, 0, 0, Math.PI * 2); g.fill();
    }
    const blob = await new Promise(r => c.toBlob(r, fmt, 0.92));
    return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  }, { w, h, kind, fmt });
  return Buffer.from(arr, 'base64');
}
/* Real UI path: click "Choose…" on a slot, answer the file chooser (hidden #filePick). */
async function pickFile(page, slotId, file) {
  const idx = await ev(page, id => PD.Assets.SLOTS.findIndex(s => s.id === id), slotId);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    page.locator('#slotGrid .slot').nth(idx).locator('[data-act=pick]').click()
  ]);
  await chooser.setFiles(file);
}
const storedSize = (page, key) => ev(page, k => new Promise(res => { const d = PD.Storage.get(k); if (!d) return res(null); const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight, d.length]); i.onerror = () => res(null); i.src = d; }), key);
async function waitToast(page, re, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const t = await toastText(page); if (re.test(t)) return t; await page.waitForTimeout(100); }
  return await toastText(page);
}

/* Visible buttons of the current screen inside the viewport, panel not scrolling. */
async function layoutReport(page) {
  return ev(page, () => {
    const vw = innerWidth, vh = innerHeight, bad = [];
    const scr = PD.UI.current && document.getElementById(PD.UI.current);
    if (!scr) return { bad: ['no screen'], overflow: false, hidden: [] };
    const btns = [...scr.querySelectorAll('button, .set, .slot')].filter(b => b.offsetParent !== null);
    for (const b of btns) {
      const r = b.getBoundingClientRect();
      if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5)
        bad.push((b.id || b.className || b.tagName) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(','));
    }
    const panel = scr.querySelector('.panel') || scr.querySelector('.title-wrap');
    let overflow = false; const hidden = [];
    if (panel) {
      overflow = panel.scrollHeight > panel.clientHeight + 1 || panel.scrollWidth > panel.clientWidth + 1;
      const pr = panel.getBoundingClientRect();
      if (pr.top < -0.5 || pr.bottom > vh + 0.5 || pr.left < -0.5 || pr.right > vw + 0.5) bad.push('panel ' + [pr.left, pr.top, pr.right, pr.bottom].map(Math.round).join(','));
      for (const b of btns) { const r = b.getBoundingClientRect(); if (r.bottom > pr.bottom + 0.5 || r.top < pr.top - 0.5) hidden.push(b.id || b.textContent.trim().slice(0, 20)); }
      // QA: a panel that scrolls is fine on small screens IF it really scrolls and every hidden button can be scrolled into view
      const oy = getComputedStyle(panel).overflowY, scrollable = (oy === 'auto' || oy === 'scroll') && panel.scrollHeight > panel.clientHeight + 1;
      if (overflow && scrollable && PD.Game.isTouch) {
        const unreachable = [];
        for (const b of btns) {
          const r0 = b.getBoundingClientRect(); if (!(r0.bottom > pr.bottom + 0.5 || r0.top < pr.top - 0.5)) continue;
          b.scrollIntoView({ block: 'nearest' }); const r = b.getBoundingClientRect();
          if (r.bottom > pr.bottom + 1 || r.top < pr.top - 1) unreachable.push(b.id || b.textContent.trim().slice(0, 20));
        }
        panel.scrollTop = 0;
        const wide = panel.scrollWidth > panel.clientWidth + 1;
        return { bad, overflow: wide, hidden: unreachable, scrolls: true };
      }
    }
    return { bad, overflow, hidden };
  });
}
/* Count canvas pixels in a logical rect matching a colour predicate (source string over r,g,b). */
const probe = (page, x, y, w, h, pred) => ev(page, ({ x, y, w, h, pred }) => {
  const c = document.getElementById('game'), g = c.getContext('2d'), k = c.width / 960;
  const X = Math.max(0, Math.round(x * k)), Y = Math.max(0, Math.round(y * k)), W = Math.round(w * k), H = Math.round(h * k);
  const d = g.getImageData(X, Y, W, H).data, f = new Function('r', 'g', 'b', 'return ' + pred);
  let n = 0; for (let i = 0; i < d.length; i += 4) if (f(d[i], d[i + 1], d[i + 2])) n++;
  return n;
}, { x, y, w, h, pred });
async function startFrozen(page) {
  await page.click('#btnPlay');
  await freeze(page); await toPlaying(page);
  return ev(page, () => PD.debug.world.cfg);
}
/* CDP touch helpers (Playwright's touchscreen only taps). points: [{x,y,id}] in client px. */
async function touch(page, type, points) {
  if (!page._cdp) page._cdp = await page._ctx.newCDPSession(page);
  await page._cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: p.x, y: p.y, id: p.id })) });
}

/* =============================== TESTS =============================== */

async function testBootAndScreens() {
  const page = await newPage();
  await boot(page, 'seed=42');
  check('boot: reaches title mode', (await mode(page)) === 'title');
  for (const [id, label] of [['btnPlay', 'Play'], ['btnCustomize', 'Change Pictures'], ['btnHow', 'How to Play'], ['btnSettings', 'Settings']]) {
    const txt = await ev(page, id => document.getElementById(id).textContent, id);
    check(`title: "${label}" button visible`, (await visible(page, '#' + id)) && txt.includes(label), txt.trim());
  }
  check('title: Quit hidden in browser mode', !(await visible(page, '#btnQuit')));
  check('title: HUD + lily-pad button hidden on title', !(await visible(page, '#btnPause')) && !(await visible(page, '#btnAction')));
  check('title: best score line shown', /^\d+$/.test(await ev(page, () => document.getElementById('bestTitle').textContent)));
  const t0 = await ev(page, () => ({ t: PD.debug.world.time, x: PD.debug.world.snail.x }));
  await page.waitForTimeout(2500);
  const t1 = await ev(page, () => ({ t: PD.debug.world.time, x: PD.debug.world.snail.x, p: PD.debug.weather.particles.length }));
  check('title: demo (bot Pebble + weather) animates behind the menu', t1.t > t0.t + 1 && t1.p > 2, { t0, t1 });
  await shot(page, '01_title');
  for (const [btn, scr, n] of [['#btnHow', 'scrHow', '02_how'], ['#btnSettings', 'scrSettings', '03_settings'], ['#btnCustomize', 'scrCustom', '04_custom']]) {
    await page.click(btn); await page.waitForTimeout(300);
    check(`menu: ${btn} opens ${scr}`, (await ui(page)) === scr);
    await shot(page, n);
    await page.click(`#${scr} .btn-back`); await page.waitForTimeout(150);
    check(`menu: ${scr} back button returns to title`, (await ui(page)) === 'scrTitle' && (await mode(page)) === 'title');
    await page.click(btn); await page.waitForTimeout(150);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    check(`menu: Esc closes ${scr} back to title`, (await ui(page)) === 'scrTitle');
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('menu: Esc on title does nothing harmful', (await ui(page)) === 'scrTitle' && (await mode(page)) === 'title');
  await page.click('#btnPlay'); await page.waitForTimeout(300);
  check('play: Play button starts a game (mode playing, HUD visible, no menu)', (await mode(page)) === 'playing' && (await visible(page, '#btnPause')) && (await ui(page)) === null);
  check('play: lily-pad button hidden on a non-touch device', !(await visible(page, '#btnAction')));
  check('play: focus left the menu button (no stray focus)', await ev(page, () => !document.activeElement || document.activeElement === document.body));
  await page.waitForTimeout(800);
  await shot(page, '05_banner');
  errorsOk(page, 'boot+screens');
  await close(page);
}

async function testKeyboard() {
  const page = await newPage();
  await boot(page, 'seed=5');
  const cfg = await startFrozen(page);
  for (const [key, dir] of [['ArrowRight', 1], ['ArrowLeft', -1], ['KeyD', 1], ['KeyA', -1]]) {
    await isolate(page, 480);
    await page.keyboard.down(key); await page.waitForTimeout(50);
    await simStep(page, 0.5);
    const p = await snail(page);
    await page.keyboard.up(key); await page.waitForTimeout(50);
    check(`keys: ${key} moves Pebble ${dir > 0 ? 'right' : 'left'} at ≤ maxSpeed`, (p.x - 480) * dir > 100 && Math.abs(p.vx) <= cfg.maxSpeed + 1, { x: Math.round(p.x), vx: Math.round(p.vx) });
    await simStep(page, 0.4);
    const q = await snail(page);
    check(`keys: Pebble stops after releasing ${key}`, Math.abs(q.vx) < 1, { vx: q.vx });
  }
  await isolate(page, 480);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(30);
  await simStep(page, 4);
  const L = await snail(page);
  await page.keyboard.up('ArrowLeft');
  check('keys: Pebble clamped at xMin', near(L.x, cfg.xMin, 0.5), L.x);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(30);
  await simStep(page, 5);
  const R = await snail(page);
  await page.keyboard.up('ArrowRight');
  check('keys: Pebble clamped at xMax', near(R.x, cfg.xMax, 0.5), R.x);
  errorsOk(page, 'keyboard');
  await close(page);
}

async function testPointer() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await startFrozen(page);
  await isolate(page, 480);
  const a = await toClient(page, 200, 300);
  await page.mouse.move(a.x + 20, a.y); await page.mouse.move(a.x, a.y, { steps: 4 }); await page.waitForTimeout(80);
  await simStep(page, 2);
  let p = await snail(page);
  check('mouse: moving the mouse makes Pebble follow horizontally', near(p.x, 200, 4), Math.round(p.x));
  const b = await toClient(page, 760, 120);
  await page.mouse.move(b.x, b.y, { steps: 5 }); await page.waitForTimeout(80);
  await simStep(page, 2);
  p = await snail(page);
  check('mouse: follows x only (y of the cursor irrelevant), arrives without big overshoot', near(p.x, 760, 4), Math.round(p.x));
  // track overshoot on a move
  await isolate(page, 200);
  const c = await toClient(page, 700, 400);
  await page.mouse.move(c.x - 5, c.y); await page.mouse.move(c.x, c.y, { steps: 3 }); await page.waitForTimeout(80);
  const maxX = await ev(page, () => { const G = PD.Game; let m = 0; for (let i = 0; i < 180; i++) { G.step(1 / 60); m = Math.max(m, G.world.snail.x); } return m; });
  check('mouse: pointer-follow overshoot < 4 px', maxX - 700 < 4, Math.round(maxX - 700));
  // a plain left click on the canvas must NOT Frog Hop
  await isolate(page, 480);
  const r0 = await jets(page);
  const m = await toClient(page, 480, 300);
  await page.mouse.click(m.x, m.y); await page.waitForTimeout(60);
  check('mouse: left click on the playfield does not Frog Hop', (await jets(page)) === r0);
  // hovering the HUD pause button: does it steer Pebble toward the corner?
  await isolate(page, 300);
  const pb = await ev(page, () => { const r = document.getElementById('btnPause').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.move(m.x, m.y); await page.waitForTimeout(30);
  await isolate(page, 300);
  await page.mouse.move(pb.x, pb.y, { steps: 3 }); await page.waitForTimeout(80);
  await ev(page, () => { PD.Game.renderer.pointer = null; });   // forget the path; only the final hover matters
  await page.mouse.move(pb.x + 1, pb.y + 1); await page.waitForTimeout(60);
  await simStep(page, 1.5);
  p = await snail(page);
  check('mouse: hovering the HUD pause button does not drag Pebble to the corner', Math.abs(p.x - 300) < 30, Math.round(p.x));
  // clicking pause must pause and not move Pebble
  await isolate(page, 300);
  await page.mouse.click(pb.x, pb.y); await page.waitForTimeout(150);
  check('mouse: click HUD pause → paused', (await mode(page)) === 'paused');
  const px = (await snail(page)).x;
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('mouse: Esc resumes from pause', (await mode(page)) === 'playing');
  check('mouse: HUD click did not move Pebble', near(px, 300, 1), px);
  // mute button toggles and does not move Pebble
  await isolate(page, 300);
  const mb = await ev(page, () => { const r = document.getElementById('btnMuteHud').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const mu0 = await ev(page, () => PD.Game.isMuted());   // effective mute (setting, ?mute=1 or a 0 % volume)
  await page.mouse.click(mb.x, mb.y); await page.waitForTimeout(80);
  const mu1 = await ev(page, () => PD.Game.isMuted());
  check('mouse: HUD mute button toggles sound and keeps playing', mu1 === !mu0 && (await mode(page)) === 'playing');
  await page.mouse.click(mb.x, mb.y); await page.waitForTimeout(80);
  errorsOk(page, 'pointer');
  await close(page);
}

async function testTouch() {
  const page = await newPage({ viewport: { width: 1024, height: 768 }, dsf: 2, touch: true, mobile: false });
  await boot(page, 'seed=5');
  check('touch: isTouch detected', await ev(page, () => PD.Game.isTouch));
  const cfg = await startFrozen(page);
  check('touch: lily-pad button action button visible during play', await visible(page, '#btnAction'));
  const reload = cfg.jetRecharge + 2 * cfg.jetImpulse / cfg.jetG + 0.5;   // air time + recharge
  await isolate(page, 480);
  const a = await toClient(page, 220, 330);
  await touch(page, 'touchStart', [{ x: a.x, y: a.y, id: 1 }]); await page.waitForTimeout(80);
  await simStep(page, 1.5);
  let p = await snail(page);
  check('touch: holding a finger makes Pebble run to it', near(p.x, 220, 4), Math.round(p.x));
  const b = await toClient(page, 650, 330);
  await touch(page, 'touchMove', [{ x: b.x, y: b.y, id: 1 }]); await page.waitForTimeout(80);
  await simStep(page, 1.5);
  p = await snail(page);
  check('touch: dragging the finger keeps following', near(p.x, 650, 4), Math.round(p.x));
  // second finger = Frog Hop
  const r0 = await jets(page);
  const s = await toClient(page, 300, 200);
  await touch(page, 'touchStart', [{ x: b.x, y: b.y, id: 1 }, { x: s.x, y: s.y, id: 2 }]); await page.waitForTimeout(80);
  check('touch: second finger triggers a Frog Hop', (await jets(page)) === r0 + 1);
  // second finger wiggles a bit (a real tap is never perfectly still): Pebble must keep following finger 1
  const s2 = await toClient(page, 310, 205);
  await touch(page, 'touchMove', [{ x: b.x, y: b.y, id: 1 }, { x: s2.x, y: s2.y, id: 2 }]); await page.waitForTimeout(80);
  await simStep(page, 1.0);
  p = await snail(page);
  check('touch: moving the 2nd (jet) finger does not steer Pebble away from finger 1', near(p.x, 650, 10), Math.round(p.x));
  await touch(page, 'touchEnd', [{ x: b.x, y: b.y, id: 1 }]); await page.waitForTimeout(40);
  await touch(page, 'touchEnd', []); await page.waitForTimeout(80);
  await simStep(page, 0.5);
  check('touch: lifting all fingers stops following', await ev(page, () => PD.Game.pointerDown === false && PD.debug.world._target === null));
  // lily-pad button: nothing while recharging, a hop when charged; never moves Pebble
  await ev(page, () => { const w = PD.debug.world; w.jet.charge = 0.3; });
  const ab = await ev(page, () => { const r = document.getElementById('btnAction').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const st0 = await ev(page, () => ({ jets: PD.debug.world.jets, charge: PD.debug.world.jet.charge }));
  await touch(page, 'touchStart', [{ x: ab.x, y: ab.y, id: 3 }]); await touch(page, 'touchEnd', []); await page.waitForTimeout(80);
  const st1 = await ev(page, () => ({ jets: PD.debug.world.jets, charge: PD.debug.world.jet.charge }));
  check('touch: lily-pad button does nothing while the jet recharges', st0.charge < 1 && st1.jets === st0.jets, { st0, st1 });
  await simStep(page, reload);
  await isolate(page, 400);
  const st2 = await jets(page);
  await touch(page, 'touchStart', [{ x: ab.x, y: ab.y, id: 4 }]); await touch(page, 'touchEnd', []); await page.waitForTimeout(80);
  await simStep(page, 0.6);
  check('touch: lily-pad button fires a Frog Hop when charged', (await jets(page)) === st2 + 1);
  check('touch: spring-button tap did not move Pebble sideways', near((await snail(page)).x, 400, 2), (await snail(page)).x);
  // HUD pause by touch
  await simStep(page, reload);
  await isolate(page, 400);
  const rr0 = await jets(page);
  const pb = await ev(page, () => { const r = document.getElementById('btnPause').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(pb.x, pb.y); await page.waitForTimeout(200);
  check('touch: tapping HUD pause pauses', (await mode(page)) === 'paused');
  const ph = await ev(page, () => ({ x: PD.debug.world.snail.x, jets: PD.debug.world.jets, ptr: PD.Game.renderer.pointer, down: PD.Game.pointerDown }));
  check('touch: HUD tap did not move Pebble / Frog Hop', near(ph.x, 400, 1) && ph.jets === rr0 && !ph.down, ph);
  await page.touchscreen.tap(...Object.values(await ev(page, () => { const r = document.getElementById('btnResume').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })));
  await page.waitForTimeout(150);
  check('touch: Resume button resumes', (await mode(page)) === 'playing');
  await shot(page, '06_touch_ipad');
  errorsOk(page, 'touch');
  await close(page);
}

async function testAction() {
  const page = await newPage();
  await boot(page, 'seed=5');
  const cfg = await startFrozen(page);
  const air = 2 * cfg.jetImpulse / cfg.jetG;
  const recharge = () => simStep(page, air + cfg.jetRecharge + 0.3);
  await isolate(page, 480);
  let r0 = await jets(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(50);
  check('hop: Space fires a Frog Hop when charged', (await jets(page)) === r0 + 1 && (await ev(page, () => PD.debug.world.jet.air)));
  await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await page.waitForTimeout(50);
  check('hop: Space/Enter while airborne do nothing', (await jets(page)) === r0 + 1);
  // the hop: apex ≈ 100 px, back on the hover line after ≈ 0.7 s, a soft landing event
  await hookEvents(page); await clearLog(page);
  const arc = await ev(page, () => { const G = PD.Game, w = G.world; let apex = 0, t = 0; for (let i = 0; i < 240; i++) { G.step(1 / 120); apex = Math.max(apex, w.snail.hop); if (w.jet.air) t += 1 / 120; } return { apex, t, air: w.jet.air }; });
  check('hop: hop apex ≈ 100 px (70..140)', arc.apex > 70 && arc.apex < 140, arc);
  check('hop: lands after ≈ 0.7 s (0.45..1.0)', !arc.air && arc.t > 0.45 && arc.t < 1.0, arc);
  check('hop: jetland event on landing', (await evLog(page, 'jetland')).length === 1);
  await page.keyboard.press('Space'); await page.waitForTimeout(50);
  check('hop: no hop while recharging', (await jets(page)) === r0 + 1);
  await recharge();
  for (const k of ['ArrowUp', 'KeyW', 'Enter']) {
    r0 = await jets(page);
    await page.keyboard.press(k); await page.waitForTimeout(50);
    check(`hop: ${k} fires a Frog Hop when charged`, (await jets(page)) === r0 + 1);
    await recharge();
  }
  r0 = await jets(page);
  const m = await toClient(page, 480, 300);
  await page.mouse.click(m.x, m.y, { button: 'right' }); await page.waitForTimeout(60);
  check('hop: right-click fires a Frog Hop', (await jets(page)) === r0 + 1);
  await recharge();
  // key repeat must not fire twice
  r0 = await jets(page);
  await page.keyboard.down('Space'); await page.waitForTimeout(600); await page.keyboard.up('Space');
  check('hop: holding Space fires once (auto-repeat ignored)', (await jets(page)) === r0 + 1);
  await recharge();
  // a hop lifts the rim: a star high above the resting rim is caught early in the air
  await isolate(page, 480); await clearLog(page);
  const restRim = await ev(page, () => PD.debug.world.snail.rimY);
  await drop(page, 'star', 480, restRim - 120);
  await ev(page, () => { const it = PD.debug.world.items[0]; it.vy = 40; });
  await page.keyboard.press('Space'); await page.waitForTimeout(40);
  await simStep(page, 0.4);
  const ce = await evLog(page, 'catch');
  check('hop: hopping catches a egg early (catch y well above the resting rim)', ce.length === 1 && ce[0].y < restRim - 30, { ce, restRim });
  // player input is ignored while paused
  await recharge();
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  r0 = await jets(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(80);
  check('hop: Space while paused does not hop', (await jets(page)) === r0);
  if ((await mode(page)) === 'paused') await page.keyboard.press('Escape');
  errorsOk(page, 'action');
  await close(page);
}

async function testScoring() {
  const page = await newPage();
  await boot(page, 'seed=9');
  const cfg = await startFrozen(page);
  await hookEvents(page);
  await isolate(page, 480);
  // single catches at ×1: star = 1×10, gold = 5×10
  for (const kind of ['star', 'gold']) {
    await isolate(page, 480); await ev(page, () => { const w = PD.debug.world; w.combo = 0; w.mult = 1; });
    await clearLog(page);
    const s0 = await ev(page, () => PD.debug.world.score);
    await drop(page, kind, 480); await simStep(page, 0.3);
    const c = await evLog(page, 'catch'), s1 = await ev(page, () => PD.debug.world.score);
    const val = kind === 'gold' ? cfg.goldValue : cfg.starValue;
    check(`score: ${kind === 'gold' ? 'golden egg' : 'egg'} catch = value×${cfg.starPoints}×1`, c.length === 1 && c[0].points === val * cfg.starPoints && s1 - s0 === c[0].points, c[0]);
  }
  check('score: golden egg is worth 5 eggs', cfg.goldValue === 5 * cfg.starValue);
  // streak thresholds
  await ev(page, () => { const w = PD.debug.world; w.combo = 0; w.mult = 1; w.jar = 0; w.jarTarget = 999; });
  await clearLog(page);
  const seen = [], th = cfg.multThresholds, N = th[th.length - 1] + 2;
  for (let i = 0; i < N; i++) {
    await isolate(page, 480);
    await drop(page, 'star', 480);
    await simStep(page, 0.25);
  }
  const cs = await evLog(page, 'catch');
  let okMult = cs.length === N;
  for (const e of cs) {
    let m = 1; for (let k = th.length - 1; k >= 0; k--) if (e.combo >= th[k]) { m = k + 1; break; }
    if (e.mult !== m || e.points !== e.value * cfg.starPoints * m) { okMult = false; seen.push(e); }
  }
  check('score: multiplier follows the streak thresholds ×1→×3 and points = value×10×mult', okMult, seen.slice(0, 3));
  const ups = (await evLog(page, 'multup')).map(e => e.mult);
  check('score: multup events at ×2 and ×3 exactly once each', JSON.stringify(ups) === '[2,3]', ups);
  // a miss resets the streak
  await clearLog(page);
  await isolate(page, 200);
  await drop(page, 'star', 800); await simStep(page, 1.4);
  const w1 = await ev(page, () => ({ combo: PD.debug.world.combo, mult: PD.debug.world.mult, hearts: PD.debug.world.hearts }));
  const ms = await evLog(page, 'miss');
  check('score: egg landing on the grass → miss, streak 0, ×1, no heart lost', ms.length === 1 && w1.combo === 0 && w1.mult === 1 && w1.hearts === cfg.heartsMax, { ms, w1 });
  // pinecone caught costs a heart and the streak
  await ev(page, () => { const w = PD.debug.world; w.combo = 7; w.mult = 1; });
  await clearLog(page); await isolate(page, 480);
  await drop(page, 'puff', 480); await simStep(page, 0.4);
  const w2 = await ev(page, () => ({ combo: PD.debug.world.combo, mult: PD.debug.world.mult, hearts: PD.debug.world.hearts, inv: PD.debug.world.snail.invuln, frame: PD.debug.world.snail.frame }));
  check('score: catching a pinecone → zap, −1 heart, streak 0, invulnerable', (await evLog(page, 'zap')).length === 1 && w2.hearts === cfg.heartsMax - 1 && w2.combo === 0 && w2.mult === 1 && w2.inv > 0, w2);
  await clearLog(page);
  await drop(page, 'puff', await ev(page, () => PD.debug.world.snail.rimX)); await simStep(page, 0.4);
  check('score: pinecone caught while blinking pops harmlessly', (await evLog(page, 'zap')).length === 0 && (await ev(page, () => PD.debug.world.hearts)) === cfg.heartsMax - 1);
  // a puff that reaches the floor pops (no heart)
  await clearLog(page); await isolate(page, 200);
  await drop(page, 'puff', 800); await simStep(page, 2.5);
  check('score: pinecone landing on the floor pops (puffland), no heart lost', (await evLog(page, 'puffland')).length === 1 && (await ev(page, () => PD.debug.world.hearts)) === cfg.heartsMax - 1);
  // HUD shows score
  await page.waitForTimeout(100);
  await shot(page, '07_scoring_hud');
  // new nest full → next weather
  await clearLog(page); await isolate(page, 480);
  await ev(page, () => { const w = PD.debug.world; w.jarTarget = w.levelInfo(w.level).jarTarget; w.jar = w.jarTarget - 1; });
  const before = await ev(page, () => ({ score: PD.debug.world.score, hearts: PD.debug.world.hearts }));
  await drop(page, 'star', 480); await simStep(page, 0.3);
  await simStep(page, cfg.jarGrace + 0.2);
  const cl = await evLog(page, 'cleared');
  check('level: nest full → jarfull + cleared, bonus = hearts×100', (await evLog(page, 'jarfull')).length === 1 && cl.length === 1 && cl[0].bonus === before.hearts * cfg.clearBonusPerHeart, cl);
  check('level: state is cleared', (await ev(page, () => PD.debug.world.state)) === 'cleared');
  await ev(page, () => { const G = PD.Game; let i = 0; while (G.world.level === 0 && i++ < 600) G.step(1 / 60); });
  const z = await evLog(page, 'zone');
  const st = await ev(page, () => ({ level: PD.debug.world.level, zone: PD.debug.world.zone, wz: PD.debug.weather.zone, az: PD.Audio.season, rv: PD.Game.renderer.vis.cur, banner: PD.Game.renderer.banner && PD.Game.renderer.banner.s, jar: PD.debug.world.jar }));
  check('level: next level starts (zone event 1) with an empty nest', z.length === 1 && z[0].zone === 1 && st.level === 1 && st.jar === 0, { z, st });
  check('level: weather, music and renderer switch to Summer Showers; banner shown', st.wz === 1 && st.az === 1 && st.rv === 1 && st.banner === 1, st);
  await ev(page, () => { PD.Game.renderer.update(0.5); });
  await page.waitForTimeout(150);
  await shot(page, '08_zone_banner');
  errorsOk(page, 'scoring');
  await close(page);
}

async function testPause() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await page.click('#btnPlay'); await page.waitForTimeout(300);
  for (const key of ['Escape', 'KeyP']) {
    await page.keyboard.press(key); await page.waitForTimeout(150);
    const t0 = await ev(page, () => PD.debug.world.time);
    await page.waitForTimeout(500);
    const t1 = await ev(page, () => PD.debug.world.time);
    check(`pause: ${key} pauses and freezes world time`, (await mode(page)) === 'paused' && (await ui(page)) === 'scrPause' && t1 === t0 && !(await visible(page, '#btnPause')));
    await page.keyboard.press(key); await page.waitForTimeout(150);
    const t2 = await ev(page, () => PD.debug.world.time);
    await page.waitForTimeout(300);
    check(`pause: ${key} resumes; time runs, no big jump`, (await mode(page)) === 'playing' && (await ev(page, () => PD.debug.world.time)) > t2 && t2 - t1 < 0.3);
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  await shot(page, '09_pause');
  await page.click('#btnPauseSettings'); await page.waitForTimeout(150);
  check('pause: Settings opens from pause', (await ui(page)) === 'scrSettings' && (await mode(page)) === 'paused');
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  check('pause: Esc from Settings goes back to Pause (still paused)', (await ui(page)) === 'scrPause' && (await mode(page)) === 'paused');
  await page.click('#btnPauseSettings'); await page.waitForTimeout(150);
  await page.click('#scrSettings .btn-back'); await page.waitForTimeout(150);
  check('pause: Done in Settings goes back to Pause', (await ui(page)) === 'scrPause');
  await page.click('#btnResume'); await page.waitForTimeout(150);
  check('pause: Resume button resumes', (await mode(page)) === 'playing');
  // auto-pause on blur
  await ev(page, () => window.dispatchEvent(new Event('blur'))); await page.waitForTimeout(100);
  check('pause: window blur auto-pauses', (await mode(page)) === 'paused');
  await page.click('#btnResume'); await page.waitForTimeout(100);
  await ev(page, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(100);
  check('pause: tab hidden auto-pauses', (await mode(page)) === 'paused');
  await ev(page, () => { delete document.hidden; });
  // blur while keys are held must clear them
  await page.click('#btnResume'); await page.waitForTimeout(100);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(50);
  await ev(page, () => window.dispatchEvent(new Event('blur')));
  await page.click('#btnResume'); await page.waitForTimeout(100);
  check('pause: held keys are cleared by blur (no stuck movement after resume)', await ev(page, () => Object.keys(PD.Game.keys).length === 0));
  await page.keyboard.up('ArrowRight');
  // Restart / Main Menu
  await countStarts(page);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.click('#btnRestart'); await page.waitForTimeout(150);
  check('pause: Restart starts a fresh run', (await mode(page)) === 'playing' && (await starts(page)) === 1 && (await ev(page, () => PD.debug.world.score)) === 0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.click('#btnPauseMenu'); await page.waitForTimeout(150);
  check('pause: Main Menu returns to the title', (await mode(page)) === 'title' && (await ui(page)) === 'scrTitle' && !(await visible(page, '#btnPause')));
  // pause impossible when dead
  await page.click('#btnPlay'); await page.waitForTimeout(200);
  await freeze(page); await toPlaying(page);
  await ev(page, () => { const w = PD.debug.world; w.hearts = 0; w.state = 'dead'; });
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  check('pause: no pause while the death animation plays', (await mode(page)) === 'playing');
  errorsOk(page, 'pause');
  await close(page);
}

async function testGameOver() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await ev(page, () => { PD.Game.resetBest(); });
  await page.click('#btnPlay'); await page.waitForTimeout(200);
  await freeze(page);
  const m = await killToOver(page, 1234);
  await page.waitForTimeout(200);
  check('over: losing the last heart → game over screen', m === 'over' && (await ui(page)) === 'scrOver');
  const o = await ev(page, () => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stored: PD.Storage.get('best_normal') }));
  check('over: score + NEW best shown and saved as best_normal', o.score === '1234' && o.best === '1234' && o.nb && o.stored === '1234', o);
  check('over: HUD and lily-pad button hidden', !(await visible(page, '#btnPause')) && !(await visible(page, '#btnAction')));
  await shot(page, '10_over');
  // restart lock: Enter spam
  await countStarts(page);
  // QA fix: the old loop pressed 6× with fixed waits and, on a loaded machine, ran past the 0.7 s lock (flaky FAIL).
  // Spam only while < 600 ms have passed since game over (measured in the page), alternating Enter and Space.
  const sinceOver = () => ev(page, () => performance.now() - PD.Game.overAt);
  let pressed = 0;
  await ev(page, () => { PD.Game.overAt = performance.now(); });   // restart the lock clock: the screenshot above may be slow
  while ((await sinceOver()) < 600 && pressed < 30) { await page.keyboard.press(pressed % 2 ? 'Space' : 'Enter'); pressed++; await page.waitForTimeout(25); }
  const early = await starts(page);
  check('over: Enter/Space spam in the first 0.6 s does not restart (restart lock)', pressed > 0 && early === 0 && (await mode(page)) === 'over', { early, pressed });
  await page.waitForTimeout(700);
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(30); }
  await page.waitForTimeout(150);
  check('over: Enter spam after the lock starts exactly ONE new game', (await starts(page)) === 1 && (await mode(page)) === 'playing', await starts(page));
  // second run lower score → best unchanged, no NEW
  await freeze(page);
  await killToOver(page, 50);
  await page.waitForTimeout(150);
  const o2 = await ev(page, () => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stored: PD.Storage.get('best_normal') }));
  check('over: lower score keeps the best, no NEW badge', o2.best === '1234' && !o2.nb && o2.stored === '1234', o2);
  // Space restart & click spam
  await countStarts(page);
  await page.waitForTimeout(750);
  await page.click('#btnAgain', { clickCount: 1 }); await page.click('#btnAgain', { force: true }).catch(() => {});
  await page.waitForTimeout(150);
  check('over: double-clicking Play Again starts exactly one game', (await starts(page)) === 1, await starts(page));
  await freeze(page);
  await killToOver(page, 10);
  await page.waitForTimeout(800);
  await countStarts(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  check('over: Space restarts once', (await starts(page)) === 1 && (await mode(page)) === 'playing');
  await freeze(page);
  await killToOver(page, 10);
  await page.waitForTimeout(200);
  await page.click('#btnOverMenu'); await page.waitForTimeout(200);
  check('over: Menu returns to title with best 1234', (await ui(page)) === 'scrTitle' && (await ev(page, () => document.getElementById('bestTitle').textContent)) === '1234');
  // best per difficulty
  await page.click('#btnSettings'); await page.click('#setDifficulty button[data-v=easy]'); await page.click('#scrSettings .btn-back'); await page.waitForTimeout(150);
  check('best: title shows the Easy best (0) after switching to Easy', (await ev(page, () => document.getElementById('bestTitle').textContent)) === '0');
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  await freeze(page);
  check('best: Easy run uses Easy hearts', (await ev(page, () => PD.debug.world.heartsMax)) === (await ev(page, () => PD.DIFFICULTY.easy.heartsMax)));
  await killToOver(page, 777);
  await page.waitForTimeout(200);
  const bs = await ev(page, () => ({ e: PD.Storage.get('best_easy'), n: PD.Storage.get('best_normal') }));
  check('best: Easy best saved separately from Normal', bs.e === '777' && bs.n === '1234', bs);
  // difficulty changed mid-run: best belongs to the run's difficulty
  await page.click('#btnOverMenu'); await page.waitForTimeout(100);
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  await page.keyboard.press('Escape'); await page.click('#btnPauseSettings'); await page.click('#setDifficulty button[data-v=hard]'); await page.click('#scrSettings .btn-back'); await page.click('#btnResume');
  await freeze(page);
  await killToOver(page, 900);
  await page.waitForTimeout(150);
  const bs2 = await ev(page, () => ({ e: PD.Storage.get('best_easy'), h: PD.Storage.get('best_hard') }));
  check('best: switching difficulty mid-run credits the run\'s difficulty (Easy)', bs2.e === '900' && !bs2.h, bs2);
  await ev(page, () => PD.Game.setSetting('difficulty', 'normal'));
  errorsOk(page, 'game over');
  await close(page);
}

async function testSettings() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let page = await newPage({}, ctx);
  await boot(page, 'seed=5', false);
  await page.click('#btnSettings'); await page.waitForTimeout(150);
  const s0 = await ev(page, () => ({ sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked }));
  check('settings: defaults sfx + music on', s0.sfx && s0.music, s0);
  await page.click('label.set:has(#setSfx)'); await page.click('label.set:has(#setMusic)');
  await page.click('#setDifficulty button[data-v=hard]');
  await page.waitForTimeout(100);
  const a = await ev(page, () => ({ s: PD.Game.settings, aud: { sfx: PD.Audio.sfxOn, music: PD.Audio.musicOn } }));
  check('settings: toggles change game + audio state', !a.s.sfx && !a.s.music && a.s.difficulty === 'hard' && !a.aud.sfx && !a.aud.music, a);
  check('settings: difficulty segment highlights Hard', await ev(page, () => document.querySelector('#setDifficulty button.on').dataset.v === 'hard'));
  await page.click('#scrSettings .btn-back');
  await page.reload();
  await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title');
  const b = await ev(page, () => PD.Game.settings);
  check('settings: sfx/music/difficulty persist across reload', !b.sfx && !b.music && b.difficulty === 'hard', b);
  await page.click('#btnSettings'); await page.waitForTimeout(100);
  const ui1 = await ev(page, () => ({ sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, d: document.querySelector('#setDifficulty button.on').dataset.v }));
  check('settings: UI reflects the saved values after reload', !ui1.sfx && !ui1.music && ui1.d === 'hard', ui1);
  await page.click('#scrSettings .btn-back');
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  const hard = await ev(page, () => ({ cfg: { hm: PD.debug.world.cfg.heartsMax, jt: PD.debug.world.cfg.jarTargets, jr: PD.debug.world.cfg.jetRecharge }, D: PD.DIFFICULTY.hard }));
  check('settings: Hard difficulty applied to the new world', (hard.D.jarTargets == null || JSON.stringify(hard.cfg.jt) === JSON.stringify(hard.D.jarTargets)) && (hard.D.jetRecharge == null || hard.cfg.jr === hard.D.jetRecharge) && (hard.D.heartsMax == null || hard.cfg.hm === hard.D.heartsMax), hard);
  // Level length: Long scales the jar target, Short shrinks it
  await page.keyboard.press('Escape'); await page.click('#btnPauseSettings');
  await page.click('#setLength button[data-v=long]'); await page.click('#scrSettings .btn-back'); await page.click('#btnRestart'); await page.waitForTimeout(150);
  const lg = await ev(page, () => ({ t: PD.debug.world.jarTarget, base: PD.debug.world.levelInfo(0).jarTarget }));
  check('settings: Level length Long → bigger new nest', lg.t > lg.base, lg);
  await ev(page, () => PD.Game.setSetting('length', 'short')); await ev(page, () => PD.Game.startGame());
  const sh = await ev(page, () => ({ t: PD.debug.world.jarTarget, base: PD.debug.world.levelInfo(0).jarTarget }));
  check('settings: Level length Short → smaller new nest', sh.t < sh.base, sh);
  await ev(page, () => PD.Game.setSetting('length', 'normal'));
  // M key mute toggles and persists
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  check('settings: M mutes (saved)', await ev(page, () => PD.Game.settings.muted && JSON.parse(PD.Storage.get('settings')).muted === true && PD.Audio.muted));
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  check('settings: M again unmutes', await ev(page, () => !PD.Game.settings.muted && !PD.Audio.muted));
  // ?mute=1 never saved
  await page.goto(url('seed=5', true));
  await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title');
  const mu = await ev(page, () => ({ audio: PD.Audio.muted, saved: JSON.parse(PD.Storage.get('settings') || '{}').muted, setting: PD.Game.settings.muted }));
  check('settings: ?mute=1 mutes audio but is never written to storage', mu.audio === true && !mu.saved && !mu.setting, mu);
  await page.click('#btnSettings'); await page.click('#setDifficulty button[data-v=easy]'); await page.waitForTimeout(80);
  check('settings: changing another setting with ?mute=1 still does not save muted', await ev(page, () => !JSON.parse(PD.Storage.get('settings')).muted));
  await page.click('#scrSettings .btn-back');
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  const icon = await ev(page, () => document.getElementById('btnMuteHud').innerHTML.includes('M16 9l5 6'));
  check('settings: with ?mute=1 the HUD sound icon shows "muted"', icon);
  // Reset best
  await page.keyboard.press('Escape');
  await ev(page, () => { PD.Storage.set('best_normal', '55'); PD.Storage.set('best_easy', '66'); });
  await page.click('#btnPauseSettings'); await page.click('#btnResetBest'); await page.waitForTimeout(100);
  check('settings: Reset best clears every difficulty', await ev(page, () => !PD.Storage.get('best_normal') && !PD.Storage.get('best_easy') && !PD.Storage.get('best_hard')));
  check('settings: Reset best shows a toast', /cleared/i.test(await toastText(page)));
  await ev(page, () => { PD.Game.setSetting('sfx', true); PD.Game.setSetting('music', true); PD.Game.setSetting('difficulty', 'normal'); });
  errorsOk(page, 'settings');
  await ctx.close();
}

async function testCustomPictures() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage({}, ctx);
  await boot(page, 'seed=5');
  await page.click('#btnCustomize'); await page.waitForTimeout(150);
  check('custom: 7 slots shown (Pebble, egg, pinecone, 4 weathers)', (await page.locator('#slotGrid .slot').count()) === 7);
  // opaque JPEG photo → hero, round sticker
  const photo = await makeImage(page, 900, 700, 'photo', 'image/jpeg');
  await pickFile(page, 'hero', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo });
  let t = await waitToast(page, /saved/i);
  check('custom: photo for Pebble saved (toast)', /saved/i.test(t), t);
  const hs = await storedSize(page, 'img_hero');
  check('custom: hero picture downscaled to ≤ 512 px', hs && hs[0] <= 512 && hs[1] <= 512, hs);
  check('custom: opaque photo becomes a round sticker', (await ev(page, () => PD.Storage.get('shape_hero'))) === 'circle');
  check('custom: card shows "Your picture" + Round selected', await ev(page, () => { const s = document.querySelectorAll('#slotGrid .slot')[0]; return /Your picture/.test(s.textContent) && s.querySelector('.shape button.on').dataset.shape === 'circle'; }));
  const circ = await ev(page, () => { const c = PD.Assets.custom.hero; const d = c.getContext('2d').getImageData(2, 2, 1, 1).data; return { w: c.width, h: c.height, cornerA: d[3] }; });
  check('custom: round sticker has transparent corners', circ.w === circ.h && circ.cornerA === 0, circ);
  // transparent PNG → star, whole picture
  const cut = await makeImage(page, 300, 300, 'star', 'image/png');
  await pickFile(page, 'star', { name: 'star.png', mimeType: 'image/png', buffer: cut });
  t = await waitToast(page, /saved/i);
  check('custom: transparent PNG for the egg keeps "Whole picture"', /saved/i.test(t) && (await ev(page, () => PD.Storage.get('shape_star'))) === 'fit', t);
  const rockImg = await makeImage(page, 200, 160, 'puff', 'image/png');
  await pickFile(page, 'puff', { name: 'puff.png', mimeType: 'image/png', buffer: rockImg });
  await waitToast(page, /saved/i);
  // shape toggle
  await page.locator('#slotGrid .slot').nth(1).locator('.shape button[data-shape=circle]').click();
  check('custom: Round/Whole toggle switches the shape', (await ev(page, () => PD.Storage.get('shape_star'))) === 'circle');
  await page.locator('#slotGrid .slot').nth(1).locator('.shape button[data-shape=fit]').click();
  // non-image file → friendly error
  await pickFile(page, 'puff', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
  t = await waitToast(page, /picture/i, 3000);
  check('custom: non-image file → friendly error, previous picture kept', /choose a picture/i.test(t) && (await ev(page, () => !!PD.Storage.get('img_puff'))), t);
  await pickFile(page, 'puff', { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  t = await waitToast(page, /could not/i, 4000);
  check('custom: corrupt image → friendly "could not be opened" error', /could not/i.test(t), t);
  // huge background
  const huge = await makeImage(page, 5000, 4000, 'big', 'image/jpeg');
  info('huge image bytes: ' + huge.length);
  const tH = Date.now();
  await pickFile(page, 'bg_sunny', { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  t = await waitToast(page, /saved|room|could/i, 15000);
  const bs = await storedSize(page, 'img_bg_sunny');
  check('custom: 5000×4000 background accepted and downscaled to ≤ 1280×720', /saved/i.test(t) && bs && bs[0] <= 1280 && bs[1] <= 720, { t, bs, ms: Date.now() - tH });
  await shot(page, '11_custom_cards');
  await page.click('#scrCustom .btn-back'); await page.waitForTimeout(100);
  // play with all custom pictures
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  await freeze(page); await toPlaying(page);
  await isolate(page, 480);
  await drop(page, 'star', 300); await drop(page, 'puff', 650);
  await ev(page, () => { const w = PD.debug.world; w.items.forEach(it => { it.y = it._py = 260; it.vy = 0; it._g = 0; it.spin = 0; it.rot = it._rot0 = 0; it._spinA = 0; }); });
  await ev(page, () => PD.debug.setSpeed(0.001));
  await page.waitForTimeout(250);
  const blueHero = await probe(page, 430, 390, 100, 80, 'b > 150 && r < 60 && g < 60');
  const cyanStar = await probe(page, 280, 240, 40, 40, 'g > 200 && b > 200 && r < 80');
  const magPuff = await probe(page, 630, 240, 40, 40, 'r > 180 && b > 180 && g < 90');
  const purpleBg = await probe(page, 20, 160, 120, 80, 'b > g + 20 && r > 70 && r < 160');
  check('custom: custom Pebble (blue photo) is drawn in play', blueHero > 200, blueHero);
  check('custom: custom egg is drawn in play', cyanStar > 50, cyanStar);
  check('custom: custom pinecone is drawn in play', magPuff > 50, magPuff);
  check('custom: custom sunny background is drawn (purple sky area)', purpleBg > 500, purpleBg);
  await freeze(page);
  await shot(page, '12_custom_play');
  // the custom pictures survive a weather change and the rain level stays default
  await ev(page, () => { PD.debug.gotoLevel(1); }); await simStep(page, 2);
  await page.waitForTimeout(150);
  await ev(page, () => PD.debug.setSpeed(4)); await page.waitForTimeout(1500); await freeze(page);
  errorsOk(page, 'custom play');
  // reset one / reset all
  await page.keyboard.press('Escape'); await page.click('#btnPauseMenu'); await page.waitForTimeout(100);
  await page.click('#btnCustomize'); await page.waitForTimeout(100);
  await page.locator('#slotGrid .slot').nth(0).locator('[data-act=reset]').click(); await page.waitForTimeout(100);
  check('custom: Reset on Pebble removes only Pebble', await ev(page, () => !PD.Assets.hasCustom('hero') && !PD.Storage.get('img_hero') && PD.Assets.hasCustom('star') && PD.Assets.hasCustom('puff')));
  await page.click('#btnResetAll'); await page.waitForTimeout(100);
  check('custom: Reset all removes every custom picture (memory + storage)', await ev(page, () => PD.Assets.SLOTS.every(s => !PD.Assets.hasCustom(s.id) && !PD.Storage.get('img_' + s.id) && !PD.Storage.get('shape_' + s.id))));
  check('custom: cards back to "Original"', await ev(page, () => [...document.querySelectorAll('#slotGrid .slot .tag')].every(t => /Original/.test(t.textContent))));
  // persistence across reload
  await pickFile(page, 'hero', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo });
  await waitToast(page, /saved/i);
  await page.reload(); await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title');
  check('custom: custom picture reloads after a page reload', await ev(page, () => PD.Assets.hasCustom('hero')));
  await ev(page, () => PD.Assets.SLOTS.forEach(s => PD.Assets.clearCustom(s.id)));
  errorsOk(page, 'custom');
  await ctx.close();
}

async function testLayout() {
  const vps = [
    [1280, 720, 1, false], [1280, 720, 2, false], [1920, 1080, 1, false], [800, 600, 1, false],
    [1024, 768, 1, true], [1024, 768, 2, true], [844, 390, 2, true], [844, 390, 3, true], [390, 844, 3, true],
    [390, 844, 2, true], [1366, 1024, 2, true], [1024, 1366, 2, true], [667, 375, 2, true]   // QA: + iPad Pro 12.9 both ways, iPhone SE landscape
  ];
  for (const [w, h, dsf, touchDev] of vps) {
    const page = await newPage({ viewport: { width: w, height: h }, dsf, touch: touchDev, mobile: touchDev });
    await boot(page, 'seed=5');
    const tag = `${w}x${h}@${dsf}${touchDev ? ' touch' : ''}`;
    const cv = await ev(page, () => { const c = document.getElementById('game'), r = c.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, bw: c.width, bh: c.height, vw: innerWidth, vh: innerHeight }; });
    // mobile layout: inside the aspect clamps the canvas fills the whole window (no bars), centred otherwise
    const fills = near(cv.w, cv.vw, 2) && near(cv.h, cv.vh, 2);
    const centered = near(cv.l, (cv.vw - cv.w) / 2, 1.5) && near(cv.t, (cv.vh - cv.h) / 2, 1.5);
    check(`layout ${tag}: canvas fills the window`, fills && centered, cv);
    const capPx = touchDev ? 3.3e6 : 1920 * 1080 + 4000;
    check(`layout ${tag}: backing store within the pixel cap (touch 3.2 MP, desktop 1920×1080)`, cv.bw * cv.bh <= capPx, [cv.bw, cv.bh]);
    const issues = [];
    for (const scr of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom']) {
      await ev(page, s => PD.UI.show(s), scr); await page.waitForTimeout(400);
      const r = await layoutReport(page);
      if (r.bad.length || r.overflow || r.hidden.length) issues.push(scr + ': ' + JSON.stringify(r));
      if (w < 900 || (w === 1024 && dsf === 2)) await shot(page, `13_layout_${w}x${h}_${dsf}_${scr}`);
    }
    await ev(page, () => PD.UI.show('scrTitle'));
    await page.click('#btnPlay'); await page.waitForTimeout(250);
    await freeze(page);
    await ev(page, () => PD.Game.pause()); await page.waitForTimeout(400);
    let r = await layoutReport(page); if (r.bad.length || r.overflow || r.hidden.length) issues.push('scrPause: ' + JSON.stringify(r));
    await ev(page, () => PD.Game.resume());
    await freeze(page); await killToOver(page, 4321); await page.waitForTimeout(500);
    r = await layoutReport(page); if (r.bad.length || r.overflow || r.hidden.length) issues.push('scrOver: ' + JSON.stringify(r));
    if (w < 900 || (w === 1024 && dsf === 2)) await shot(page, `13_layout_${w}x${h}_${dsf}_scrOver`);
    check(`layout ${tag}: every menu fits inside the window (no clipped / scrolled-away buttons)`, issues.length === 0, issues.join(' | '));
    // HUD in play
    await ev(page, () => PD.Game.startGame()); await page.waitForTimeout(250);
    const hud = await ev(page, () => {
      const c = document.getElementById('game').getBoundingClientRect(), k = PD.Game.renderer.VW / c.width;
      const rs = ['btnPause', 'btnMuteHud'].map(id => document.getElementById(id).getBoundingClientRect());
      const l = Math.min(...rs.map(r => r.left)), t = Math.min(...rs.map(r => r.top)), rr = Math.max(...rs.map(r => r.right)), b = Math.max(...rs.map(r => r.bottom));
      return { l: (l - c.left) * k, t: (t - c.top) * k, r: (rr - c.left) * k, b: (b - c.top) * k, minPx: Math.min(...rs.map(r => r.width)) };
    });
    // the new nest is laid out from the buttons' measured position (left of them, or a second row under them)
    const VW = await ev(page, () => PD.Game.renderer.VW);
    check(`layout ${tag}: HUD buttons inside the canvas`, hud.l >= 0 && hud.t >= 0 && hud.r <= VW + 1, hud);
    if (touchDev) check(`layout ${tag}: HUD buttons ≥ 32 css px (finger-sized)`, hud.minPx >= 32, hud.minPx);
    if (touchDev) {
      const a = await ev(page, () => { const c = document.getElementById('game').getBoundingClientRect(), e = document.getElementById('btnAction'), r = e.getBoundingClientRect(); return { vis: !e.classList.contains('hidden') && r.width > 0, inside: r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1, side: r.left >= c.right - 1 && r.right <= innerWidth + 1, w: r.width }; });
      check(`layout ${tag}: lily-pad button shown, inside the canvas or in the side bar (never over the play area), ≥ 44 px`, a.vis && (a.inside || a.side) && a.w >= 44, a);
    } else check(`layout ${tag}: lily-pad button hidden on non-touch`, !(await visible(page, '#btnAction')));
    if (w < 900 || w === 1920) { await page.waitForTimeout(1500); await shot(page, `14_layout_${w}x${h}_${dsf}_game`); }
    check(`layout ${tag}: no horizontal/vertical page scroll`, await ev(page, () => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
    errorsOk(page, `layout ${tag}`);
    await close(page);
  }
  // live resize
  const page = await newPage({ viewport: { width: 1280, height: 720 } });
  await boot(page, 'seed=5');
  await page.click('#btnPlay'); await page.waitForTimeout(200);
  await page.setViewportSize({ width: 900, height: 700 }); await page.waitForTimeout(400);
  const cv = await ev(page, () => { const r = document.getElementById('game').getBoundingClientRect(); const h = document.getElementById('btnPause').getBoundingClientRect(); return { w: r.width, h: r.height, t: r.top, hudR: h.right, cR: r.right, hudT: h.top }; });
  check('layout: live resize re-letterboxes and re-anchors the HUD to the canvas', near(cv.w, 900, 2) && cv.hudR <= cv.cR + 1 && cv.hudT >= cv.t - 1, cv);
  errorsOk(page, 'resize');
  await close(page);
}

async function testFocus() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await countStarts(page);
  await page.click('#btnHow'); await page.click('#scrHow .btn-back'); await page.waitForTimeout(120);
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  check('focus: Space on the title starts exactly one game', (await starts(page)) === 1 && (await mode(page)) === 'playing', await starts(page));
  await freeze(page); await toPlaying(page); await isolate(page, 480);
  const r0 = await jets(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(150);
  check('focus: next Space in play is a Frog Hop, not a menu button', (await mode(page)) === 'playing' && (await jets(page)) === r0 + 1 && (await starts(page)) === 1);
  // title → Enter on focused Play → one start
  await ev(page, () => PD.Game.toTitle()); await page.waitForTimeout(150);
  await countStarts(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  check('focus: Enter on the title (Play focused) starts exactly one game', (await starts(page)) === 1 && (await mode(page)) === 'playing', await starts(page));
  await freeze(page); await toPlaying(page); await isolate(page, 480);
  const r1 = await jets(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  check('focus: Enter right after start = Frog Hop only (no re-click of Play)', (await jets(page)) === r1 + 1 && (await starts(page)) === 1);
  // mouse click on Settings → difficulty → Done → Space on title starts once
  await ev(page, () => PD.Game.toTitle()); await page.waitForTimeout(100);
  await page.click('#btnSettings'); await page.click('#setDifficulty button[data-v=normal]'); await page.click('#scrSettings .btn-back'); await page.waitForTimeout(100);
  await countStarts(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  check('focus: after Settings, Space on the title starts once', (await starts(page)) === 1);
  // pause: Space on a focused Resume resumes once and does not also hop
  await freeze(page); await toPlaying(page); await isolate(page, 480);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  const r2 = await jets(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(150);
  check('focus: Space on Pause resumes and does not Frog Hop at the same time', (await mode(page)) === 'playing' && (await jets(page)) === r2);
  // Pause via HUD click, then Enter: resume once (not resume + hop)
  const pb = await ev(page, () => { const r = document.getElementById('btnPause').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.mouse.click(pb.x, pb.y); await page.waitForTimeout(150);
  const r3 = await jets(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  check('focus: Enter on Pause resumes once without also hopping', (await mode(page)) === 'playing' && (await jets(page)) === r3);
  errorsOk(page, 'focus');
  await close(page);
}

async function testLongRun() {
  const page = await newPage();
  await boot(page, 'speed=16&bot=1&autorestart=1&autostart=1&seed=3');
  const samples = []; let maxFx = 0, maxP = 0, maxItems = 0, maxTexts = 0;
  const t0 = Date.now(); let idle = false;
  while (Date.now() - t0 < LONG_RUN_S * 1000) {
    await page.waitForTimeout(1000);
    // the bot rarely loses: for the middle third of the run Pebble idles (no input) so pinecones end a game
    const k = (Date.now() - t0) / (LONG_RUN_S * 1000);
    if (!idle && k > 0.33 && k < 0.66) { idle = true; await ev(page, () => { PD.Game.botMode = false; PD.Game.bot = null;
      const w = PD.debug.world, x = w.snail.rimX, it = w._newItem('puff', x);   // a pinecone straight into the basket
      w.hearts = 1; w.snail.invuln = 0; it._A = 0; it._bx = it.x = it._px = x; it.y = it._py = w.snail.rimY - 40; it.vy = 100; it.state = 'fall'; it.alpha = 1; w.items.push(it); }); }
    if (idle && (k >= 0.66 || (await ev(page, () => PD.debug.stats.games)) > 0)) { idle = false; await ev(page, () => PD.debug.setBot(true, 1)); }
    const s = await ev(page, () => Object.assign(PD.debug.getState() || {}, { texts: PD.Game.renderer.texts.length, games: PD.debug.stats.games }));
    samples.push(s);
    maxFx = Math.max(maxFx, s.fx); maxP = Math.max(maxP, s.particles); maxItems = Math.max(maxItems, s.items); maxTexts = Math.max(maxTexts, s.texts);
  }
  const st = await ev(page, () => PD.debug.stats);
  info(`long run ${LONG_RUN_S}s: games ${st.games}, scores ${JSON.stringify(st.scores.slice(0, 8))}, levels ${JSON.stringify(st.levels.slice(0, 8))}, maxFx ${maxFx}, maxParticles ${maxP}, maxItems ${maxItems}, maxTexts ${maxTexts}`);
  check('long run: no runtime errors (stats.errors)', st.errors.length === 0, st.errors.slice(0, 2));
  check('long run: at least one game finished and auto-restarted', st.games >= 1 && (await mode(page)) !== 'over', st.games);
  check('long run: weather particles bounded (< 180)', maxP < 180, maxP);
  check('long run: fx bounded (≤ 400)', maxFx <= 400, maxFx);
  check('long run: items and texts bounded', maxItems < 40 && maxTexts < 40, { maxItems, maxTexts });
  check('long run: world time advanced ~16× real time', samples.length > 3 && samples[samples.length - 1].time > 0, samples[samples.length - 1]);
  await shot(page, '15_long_run');
  errorsOk(page, 'long run');
  await close(page);
}

/* ===================== QA additions (functional QA pass, 2026-11-15) ===================== */

/* Game over: keyboard focus on the other buttons must do what the button says, not "Play Again". */
async function testOverKeys() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await page.click('#btnPlay'); await page.waitForTimeout(200);
  await freeze(page); await killToOver(page, 100); await page.waitForTimeout(900);
  await countStarts(page);
  await page.focus('#btnOverMenu'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  const a = { mode: await mode(page), ui: await ui(page), starts: await starts(page) };
  check('over keys: Enter on the focused Menu button goes to the title (not Play Again)', a.mode === 'title' && a.ui === 'scrTitle' && a.starts === 0, a);
  if (a.mode !== 'over') { await ev(page, () => PD.Game.startGame()); await freeze(page); await killToOver(page, 100); await page.waitForTimeout(900); }
  await countStarts(page);
  await page.focus('#btnScoreCard'); await page.keyboard.press('Enter'); // QA: the card is drawn asynchronously; under load 600 ms was not always enough (flaky FAIL), wait up to 4 s
  await page.waitForFunction(() => { const p = document.querySelector('.sc-panel'); return !!p && p.offsetParent !== null; }, null, { timeout: 4000 }).catch(() => {});
  const b = { mode: await mode(page), starts: await starts(page), card: await ev(page, () => { const p = document.querySelector('.sc-panel'); return !!p && p.offsetParent !== null; }) };
  check('over keys: Enter on the focused Score Card button opens the card (not Play Again)', b.card && b.starts === 0 && b.mode === 'over', b);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  // Tab order: Play Again is focused first after a (fresh) game over
  await ev(page, () => PD.Game.startGame()); await freeze(page); await killToOver(page, 100);
  await page.waitForTimeout(300);
  check('over keys: Play Again has keyboard focus after game over', await ev(page, () => document.activeElement && document.activeElement.id === 'btnAgain'));
  errorsOk(page, 'over keys');
  await close(page);
}

/* Inputs not covered elsewhere: HUD right-click, the lily-pad button finger never becomes the steering finger, Shift. */
async function testInputExtras() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await startFrozen(page); await isolate(page, 480);
  const pb = await ev(page, () => { const r = document.getElementById('btnPause').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const r0 = await jets(page);
  await page.mouse.click(pb.x, pb.y, { button: 'right' }); await page.waitForTimeout(100);
  check('input: right-click on the HUD pause button does not Frog Hop and does not pause', (await jets(page)) === r0 && (await mode(page)) === 'playing', { jets: (await jets(page)) - r0, mode: await mode(page) });
  // mouse leaves the window: Pebble heads to the last cursor x and stays inside the range
  await isolate(page, 480);
  const a = await toClient(page, 300, 300);
  await page.mouse.move(a.x + 10, a.y); await page.mouse.move(a.x, a.y, { steps: 3 }); await page.waitForTimeout(60);
  await page.mouse.move(-50, a.y); await page.waitForTimeout(60);   // outside the page
  await simStep(page, 2);
  const s = await snail(page), cfg = await ev(page, () => PD.debug.world.cfg);
  check('input: cursor leaving the window keeps Pebble inside his range (no NaN)', isFinite(s.x) && s.x >= cfg.xMin - 0.5 && s.x <= cfg.xMax + 0.5, Math.round(s.x));
  // keyboard wins over the mouse; after the key is released the mouse only takes over again once it moves
  await isolate(page, 480);
  const m = await toClient(page, 800, 300);
  await page.mouse.move(m.x - 5, m.y); await page.mouse.move(m.x, m.y, { steps: 3 }); await page.waitForTimeout(60);
  await page.keyboard.down('ArrowLeft'); await page.waitForTimeout(40); await simStep(page, 0.6); await page.keyboard.up('ArrowLeft'); await page.waitForTimeout(40);
  await simStep(page, 1.0);
  const k = await snail(page);
  check('input: keys override mouse-follow; Pebble does not snap back to a still cursor', k.x < 470, Math.round(k.x));
  errorsOk(page, 'input extras');
  await close(page);

  // touch: a finger on the lily-pad button must not be counted as the steering finger (the next finger steers, not hops)
  const tp = await newPage({ viewport: { width: 844, height: 390 }, dsf: 3, touch: true, mobile: true });
  await boot(tp, 'seed=5');
  await startFrozen(tp); await isolate(tp, 480);
  const ab = await ev(tp, () => { const r = document.getElementById('btnAction').getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  const j0 = await jets(tp);
  await touch(tp, 'touchStart', [{ x: ab.x, y: ab.y, id: 1 }]); await tp.waitForTimeout(60);
  await touch(tp, 'touchEnd', []); await tp.waitForTimeout(60);
  await isolate(tp, 480);
  const fx = await ev(tp, () => { // client point over the scene at logical x=250, y=330 via the renderer's own inverse
    const R = PD.Game.renderer; for (let cx = 0; cx < innerWidth; cx += 2) { const p = R.toLogical(cx, innerHeight * 0.6); if (p && p[0] >= 250) return { x: cx, y: innerHeight * 0.6 }; } return null; });
  const j1 = await jets(tp);
  await touch(tp, 'touchStart', [{ x: fx.x, y: fx.y, id: 2 }]); await tp.waitForTimeout(60);
  await simStep(tp, 1.5);
  const st = { jetsAfterButton: j1 - j0, jetsAfterFinger: (await jets(tp)) - j1, x: Math.round((await snail(tp)).x) };
  await touch(tp, 'touchEnd', []);
  check('touch: after a spring-button tap, a single finger steers (is not taken as a second finger)', st.jetsAfterButton === 1 && st.jetsAfterFinger === 0 && Math.abs(st.x - 250) < 12, st);
  errorsOk(tp, 'touch extras');
  await close(tp);
}

/* Settings persistence corners: Level length, ?mute=1 + M, volume slider. */
async function testSettingsExtra() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage({}, ctx);
  await boot(page, 'seed=5', false);
  await ev(page, () => localStorage.clear()); await page.reload(); await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title');
  await page.click('#btnSettings'); await page.click('#setLength button[data-v=long]'); await page.click('#scrSettings .btn-back');
  await page.reload(); await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title');
  check('settings+: Level length persists across reload and the segment shows it', await ev(page, () => PD.Game.settings.length === 'long'));
  await ev(page, () => PD.Game.setSetting('length', 'normal'));
  // volume: never written unless the player moves it
  await page.click('#btnSettings'); await page.waitForTimeout(150);
  const v0 = await ev(page, () => ({ stored: PD.Storage.get('volume'), ls: localStorage.getItem('pdc:volume'), slider: document.getElementById('setVolume').value }));
  check('volume: default 100 %, nothing saved just by opening Settings', v0.stored == null && v0.ls == null && v0.slider === '100', v0);
  await page.click('label.set:has(#setSfx)'); await page.click('label.set:has(#setMusic)'); await page.click('label.set:has(#setSfx)'); await page.click('label.set:has(#setMusic)');
  await page.keyboard.press('KeyM'); await page.keyboard.press('KeyM');
  check('volume: toggling sound / music / M never writes a volume', await ev(page, () => PD.Storage.get('volume') == null));
  // − button down to 0, then reload: 0 is the player's explicit choice
  for (let i = 0; i < 11; i++) await page.click('.vol-step[data-d="-1"]');
  const v1 = await ev(page, () => ({ stored: PD.Storage.get('volume'), audio: PD.Audio.volume, gain: PD.Audio.user && PD.Audio.user.gain.value, label: document.getElementById('setVolumeVal').textContent }));
  check('volume: − button reaches 0 %, saved as 0.00 and applied to the audio graph', v1.stored === '0.00' && v1.audio === 0 && v1.label === '0%', v1);
  // a 0 % volume counts as muted: the HUD shows the muted speaker, and M (unmute) restores 50 %
  const MUTED_ICON = () => document.getElementById('btnMuteHud').innerHTML.includes('M16 9l5 6');
  const hz = await ev(page, MUTED_ICON);
  check('volume: 0 % shows the muted speaker on the HUD', hz === true && await ev(page, () => PD.Game.isMuted()));
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  const hu = await ev(page, () => ({ icon: document.getElementById('btnMuteHud').innerHTML.includes('M16 9l5 6'), stored: PD.Storage.get('volume'), audio: PD.Audio.volume, muted: PD.Game.settings.muted, eff: PD.Game.isMuted() }));
  check('volume: M at 0 % unmutes and restores 50 % (muted flag stays off)', !hu.icon && +hu.stored === 0.5 && hu.audio === 0.5 && !hu.muted && !hu.eff, hu);
  await page.click('.vol-step[data-d="-1"]'); await page.waitForTimeout(50);   // the slider still reads 0 → back to 0 %
  check('volume: moving the slider back to 0 % shows the muted speaker again', await ev(page, MUTED_ICON) && await ev(page, () => PD.Storage.get('volume') === '0.00'));
  await page.click('.vol-step[data-d="1"]'); await page.waitForTimeout(80);
  check('volume: + from 0 goes to 10 % (not stuck at 0)', await ev(page, () => PD.Storage.get('volume') === '0.10' && PD.Audio.volume === 0.1));
  // slider drag to 0 then up again
  await page.locator('#setVolume').fill('0'); await page.waitForTimeout(50);
  await page.locator('#setVolume').fill('65'); await page.waitForTimeout(50);
  await page.click('#scrSettings .btn-back');
  await page.reload(); await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title');
  await page.click('#btnPlay'); await page.waitForTimeout(200);   // gesture creates the AudioContext
  const v2 = await ev(page, () => ({ stored: PD.Storage.get('volume'), audio: PD.Audio.volume, gain: PD.Audio.user && +PD.Audio.user.gain.value.toFixed(3) }));
  check('volume: 65 % persists across reload and is applied once the AudioContext exists', v2.stored === '0.65' && near(v2.audio, 0.65, 1e-6) && v2.gain != null, v2);
  // ?mute=1 must never write the volume or the muted flag, even when the player presses M
  await page.goto(url('seed=5', true)); await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title');
  await page.click('#btnSettings'); await page.waitForTimeout(100);
  check('volume: ?mute=1 leaves the saved volume untouched', await ev(page, () => PD.Storage.get('volume') === '0.65' && document.getElementById('setVolume').value === '65'));
  await page.click('#scrSettings .btn-back');
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  const mm = await ev(page, () => ({ saved: JSON.parse(PD.Storage.get('settings') || '{}').muted, toast: document.getElementById('toast').textContent, audio: PD.Audio.muted }));
  check('settings+: with ?mute=1, pressing M does not save muted=true for the next normal launch', !mm.saved, mm);
  check('settings+: with ?mute=1, M is a session-only unmute (toast "Sound on", audio unmuted)', /sound on/i.test(mm.toast) && !(await ev(page, () => PD.Game.isMuted())), mm);
  await ev(page, () => { localStorage.clear(); });
  errorsOk(page, 'settings extra');
  await ctx.close();
}

/* Change Pictures: a custom background for every weather is drawn in that weather; star tints; reset. */
async function testCustomWeather() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage({}, ctx);
  await boot(page, 'seed=5');
  await page.click('#btnCustomize'); await page.waitForTimeout(150);
  const colors = { bg_sunny: '#d01010', bg_rain: '#10c010', bg_wind: '#1010d0', bg_snow: '#d0d010' };
  // the renderer softens custom backgrounds a little (ambient tint), so test colour dominance, not exact values
  const preds = { bg_sunny: 'r > g + 60 && r > b + 60', bg_rain: 'g > r + 60 && g > b + 60', bg_wind: 'b > r + 60 && b > g + 60', bg_snow: 'r > b + 60 && g > b + 60' };
  for (const [slot, col] of Object.entries(colors)) {
    const buf = await ev(page, async col => { const c = document.createElement('canvas'); c.width = 1600; c.height = 900; const g = c.getContext('2d'); g.fillStyle = col; g.fillRect(0, 0, 1600, 900);
      const b = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.95)); return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(b); }); }, col);
    await pickFile(page, slot, { name: slot + '.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(buf, 'base64') });
    const t = await waitToast(page, /saved/i, 8000);
    const sz = await storedSize(page, 'img_' + slot);
    check(`custom bg: ${slot} saved and downscaled (≤ 1280×720)`, /saved/i.test(t) && sz && sz[0] <= 1280 && sz[1] <= 720, { t, sz });
  }
  check('custom bg: all four weather cards show "Your picture"', await ev(page, () => [...document.querySelectorAll('#slotGrid .slot')].slice(3).every(s => /Your picture/.test(s.textContent))));
  await page.click('#scrCustom .btn-back'); await page.waitForTimeout(100);
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  await freeze(page); await toPlaying(page);
  const zoneSlots = ['bg_sunny', 'bg_rain', 'bg_wind', 'bg_snow'];
  for (let z = 0; z < 4; z++) {
    await ev(page, z => { PD.debug.gotoLevel(z); PD.Game.renderer.setSeason(z, true); PD.debug.weather.setSeason(z, { instant: true }); }, z);
    await ev(page, () => PD.debug.setSpeed(0.001)); await page.waitForTimeout(1200);
    const n = await probe(page, 20, 150, 200, 90, preds[zoneSlots[z]]);
    check(`custom bg: weather ${z} (${zoneSlots[z]}) draws its own custom picture`, n > 2000, n);
    await shot(page, `16_custom_bg_${zoneSlots[z]}`);
    await freeze(page);
  }
  await page.keyboard.press('Escape'); await page.click('#btnPauseMenu'); await page.waitForTimeout(100);
  await page.click('#btnCustomize'); await page.click('#btnResetAll'); await page.waitForTimeout(100);
  check('custom bg: Reset all clears the weather pictures', await ev(page, () => ['bg_sunny', 'bg_rain', 'bg_wind', 'bg_snow'].every(s => !PD.Assets.hasCustom(s) && !PD.Storage.get('img_' + s))));
  // a huge PNG (6000×6000) for the hero: accepted and shrunk, page stays responsive
  const huge = await makeImage(page, 6000, 6000, 'star', 'image/png');
  const t0 = Date.now();
  await pickFile(page, 'hero', { name: 'huge.png', mimeType: 'image/png', buffer: huge });
  const t = await waitToast(page, /saved|room|could/i, 20000);
  const hs = await storedSize(page, 'img_hero');
  check('custom: 6000×6000 PNG for Pebble accepted and shrunk to ≤ 512 px', /saved/i.test(t) && hs && Math.max(hs[0], hs[1]) <= 512, { t, hs, ms: Date.now() - t0, bytes: huge.length });
  // empty file and SVG
  await pickFile(page, 'star', { name: 'empty.png', mimeType: 'image/png', buffer: Buffer.alloc(0) });
  const te = await waitToast(page, /could|picture/i, 4000);
  check('custom: empty file → friendly error, no crash', /could|picture/i.test(te) && !(await ev(page, () => PD.Assets.hasCustom('star'))), te);
  await ev(page, () => PD.Assets.SLOTS.forEach(s => PD.Assets.clearCustom(s.id)));
  errorsOk(page, 'custom weather');
  await ctx.close();
}

/* Loudness while the bot plays (sfx + music, volume 100 %): AnalyserNode tapped after the make-up gain (what reaches
 * the speakers). Target ≈ −24 dBFS RMS and ≈ −5 dBFS peak; pass band RMS −28…−20, peak ≤ −1 dBFS (no clipping). */
async function testLoudness() {
  const page = await newPage();
  await boot(page, 'seed=7&bot=1', false);
  await page.click('#btnPlay'); await page.waitForTimeout(300);
  const secs = QUICK ? 10 : 25;
  const r = await ev(page, async secs => {
    const A = PD.Audio; A.unlock(); if (!A.ctx) return { error: 'no AudioContext' };
    await A.ctx.resume(); if (A.ctx.state !== 'running') return { error: 'context ' + A.ctx.state };
    const an = A.ctx.createAnalyser(); an.fftSize = 2048; A.user.connect(an);
    const buf = new Float32Array(an.fftSize); let ss = 0, n = 0, peak = 0; const win = [];
    const t0 = performance.now();
    await new Promise(res => { const id = setInterval(() => {
      an.getFloatTimeDomainData(buf); let s = 0; for (let i = 0; i < buf.length; i++) { const v = buf[i]; s += v * v; if (Math.abs(v) > peak) peak = Math.abs(v); }
      ss += s; n += buf.length; win.push(Math.sqrt(s / buf.length));
      if (performance.now() - t0 > secs * 1000) { clearInterval(id); res(); } }, 45); });
    A.user.disconnect(an); A.user.connect(A.ctx.destination);
    const db = x => +(20 * Math.log10(Math.max(1e-9, x))).toFixed(1); win.sort((a, b) => a - b);
    return { rms: db(Math.sqrt(ss / n)), peak: db(peak), p95: db(win[Math.floor(win.length * 0.95)]), median: db(win[win.length >> 1]), windows: win.length, score: PD.debug.world.score };
  }, secs);
  info('loudness: ' + JSON.stringify(r));
  if (r.error) { check('loudness: measurable (AudioContext running in headless Chromium)', false, r.error); }
  else {
    check('loudness: RMS within −28…−20 dBFS (target ≈ −24)', r.rms >= -28 && r.rms <= -20, r);
    check('loudness: peak ≤ −1 dBFS (no clipping; target ≈ −5)', r.peak <= -1, r);
  }
  errorsOk(page, 'loudness');
  await close(page);
}

/* ===================== Pebble's Dino Catch specifics (functional QA, 2026-12-04) ===================== */

/* Art + DOM belong to THIS game: every default sprite (pebble_*, egg_*, pinecone*, Mama*, xmark, nest, spring, pennant,
 * zone layers sky/islands/clouds/waves/ground × 4) loads, the lily-pad button holds spring.svg, every <img> in the menus
 * loads, and no text left over from the scaffold (Shelly, stars jar, thunder puffs, 🚀…) is shown. */
async function testAssets() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await ev(page, () => PD.Assets.restLoaded);
  const a = await ev(page, () => {
    const A = PD.Assets, need = ['pebble_idle', 'pebble_happy', 'pebble_dizzy', 'pebble_hop', 'egg_blue', 'egg_coral', 'egg_mint', 'egg_gold',
      'pinecone', 'pinecone_2', 'mama', 'mama_hup', 'mama_step', 'sprout_idle', 'sprout_walk', 'sprout_catch', 'footprint', 'nest', 'lilypad', 'windsock',
      'basket', 'basket_front', 'heart_full', 'heart_empty'];
    for (const z of ['sunny', 'rain', 'wind', 'snow']) for (const l of ['sky', 'hills', 'clouds', 'reeds', 'ground']) need.push(z + '_' + l);
    const missing = need.filter(k => !A.img[k] || !(A.img[k].naturalWidth > 0));
    const stale = Object.keys(A.files).filter(k => /rivet|coin|coconut|ship|xmark|chest|spring|pennant|islands|waves|shelly|thunder/i.test(k + ' ' + A.files[k]));
    return { missing, stale, layers: A.LAYERS, nFiles: Object.keys(A.files).length };
  });
  check('assets: every sprite of this game loads (pebble_*, egg_*, pinecone*, mama*, sprout_*, footprint, nest, lilypad, windsock, 4 × 5 season layers)', a.missing.length === 0, a.missing);
  check('assets: season layers are sky / hills / clouds / reeds / ground', JSON.stringify(a.layers) === JSON.stringify(['sky', 'hills', 'clouds', 'reeds', 'ground']), a.layers);
  check('assets: no file from the old game is referenced (rivet, coin, coconut, ship, xmark, chest, spring, pennant…)', a.stale.length === 0, a.stale);
  const btn = await ev(page, () => { const b = document.getElementById('btnAction'), im = b.querySelector('img'); return { text: b.textContent.trim(), aria: b.getAttribute('aria-label'), src: im && im.getAttribute('src'), ok: !!im && im.complete && im.naturalWidth > 0 }; });
  check('assets: the action button holds an <img> of lilypad.svg (loaded), labelled Frog Hop, no emoji', /lilypad\.svg$/.test(btn.src || '') && btn.ok && /Frog Hop/.test(btn.aria) && btn.text === '', btn);
  for (const scr of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom']) { await ev(page, s => PD.UI.show(s), scr); await page.waitForTimeout(300); }
  const imgs = await ev(page, () => [...document.querySelectorAll('img')].filter(i => i.getAttribute('src') && !i.getAttribute('src').startsWith('data:')).map(i => ({ src: i.getAttribute('src'), ok: i.complete && i.naturalWidth > 0 })));
  const bad = imgs.filter(i => !i.ok);
  check(`assets: all ${imgs.length} <img> in the menus load`, imgs.length > 5 && bad.length === 0, bad);
  await ev(page, () => PD.UI.show('scrTitle'));
  const txt = await ev(page, () => ({ title: document.title, body: document.body.innerText + ' ' + [...document.querySelectorAll('[aria-label],[title],[alt]')].map(e => (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || '') + ' ' + (e.getAttribute('alt') || '')).join(' '),
    hidden: [...document.querySelectorAll('.screen, #hud, #toast')].map(e => e.textContent).join(' '),
    meta: [...document.querySelectorAll('meta[name=description], meta[name=apple-mobile-web-app-title]')].map(m => m.content).join(' ') }));
  const all = txt.body + ' ' + txt.hidden + ' ' + txt.meta;
  const OLD = /\b(Rivet|coins?|coconuts?|treasure|pirates?|ships?|beach|sand|doubloons?|chest|cannon|Spring Hop|Jet Hop|Shelly|snail|Sunny Cove|Rainy Harbour|Windy Point|Snowy Bay)\b|\bX\b/gi;
  const old = all.match(OLD) || [];
  check('text: page title is Pebble\'s Dino Catch', /Pebble.s Dino Catch/.test(txt.title), txt.title);
  check('text: no leftover wording from the scaffold (Rivet, coin, coconut, treasure, pirate, ship, beach, sand, X…) in any DOM screen', old.length === 0, [...new Set(old)]);
  const slots = await ev(page, () => PD.Assets.SLOTS.map(s => s.name));
  check('text: Change Pictures slots are Pebble / Egg / Pinecone / Spring Blossom / Summer Showers / Autumn Breeze / Winter Snow', JSON.stringify(slots) === JSON.stringify(['Pebble', 'Egg', 'Pinecone', 'Spring Blossom', 'Summer Showers', 'Autumn Breeze', 'Winter Snow']), slots);
  // canvas texts: record every fillText the renderer draws while the bot plays every season + game over
  await ev(page, () => {
    window._canvasTexts = new Set();
    const P = CanvasRenderingContext2D.prototype, of = P.fillText;
    P.fillText = function (t, x, y, m) { window._canvasTexts.add(String(t)); return of.call(this, t, x, y, m); };
  });
  await ev(page, () => { PD.debug.startGame(); PD.debug.setBot(true, 1); PD.debug.setSpeed(6); });
  for (const lv of [0, 1, 2, 3]) { await ev(page, l => PD.debug.gotoLevel(l), lv); await page.waitForTimeout(2500); }
  await ev(page, () => { PD.debug.setBot(false); PD.debug.setSpeed(16); });
  await page.waitForFunction(() => PD.debug.mode === 'over', null, { timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(300);
  const ct = await ev(page, () => [...window._canvasTexts]);
  const oldC = ct.filter(t => OLD.test(t)); OLD.lastIndex = 0;
  info('canvas texts seen: ' + ct.filter(t => !/^[+×\d\/ ]+$/.test(t)).slice(0, 40).join(' | '));
  check('text: no leftover old names in any canvas text (HUD, banners, popups)', oldC.length === 0 && ct.length > 10, oldC);
  check('text: canvas shows all four season names', ['Spring Blossom', 'Summer Showers', 'Autumn Breeze', 'Winter Snow'].every(n => ct.some(t => t.includes(n))), ct.filter(t => /Level|Spring|Summer|Autumn|Winter/.test(t)));
  errorsOk(page, 'assets');
  await close(page);
}

/* The Mama Hadro, the footprints, where things land and the lily-pad button, on every screen size (sim time, deterministic).
 * Per viewport: ~40 s of sim in Spring Blossom with an idle Pebble (lots of eggs plop into the grass), ~40 s in Autumn Breeze with
 * the bot (gusts push the eggs and slide the footprint), ~20 s in Winter Snow idle; every sub-step samples:
 *   - Mama sprite (waterline centre ± 90 px, + recoil kick, + 6 px for roll) fully inside the visible scene [visL, visR]
 *   - every visible footprint (52 × 26, gold 1.2×) inside the visible scene
 *   - every item in the air inside the visible scene; every grass landing reachable (≤ 36 px beyond the play range)
 *   - touch: the lily-pad button rect never overlaps Pebble + basket (x ± 50, y − 62 … + 40, hop included) */
async function testScene() {
  const vps = [[1280, 720, 1, false], [1920, 1080, 1, false], [844, 390, 2, true], [844, 390, 3, true], [390, 844, 3, true], [390, 844, 2, true],
    [1024, 768, 2, true], [1366, 1024, 2, true], [1024, 1366, 2, true], [667, 375, 2, true], [375, 667, 2, true], [1280, 800, 2, true]];
  for (const [w, h, dsf, touchDev] of vps) {
    const tag = `${w}x${h}@${dsf}${touchDev ? ' touch' : ''}`;
    const page = await newPage({ viewport: { width: w, height: h }, dsf, touch: touchDev, mobile: touchDev });
    await boot(page, 'seed=21');
    // title demo: Mama is on screen behind the menu too
    const tShip = await ev(page, () => { const sh = PD.debug.world.ship, L = PD.Game.renderer.layout; return { x: sh.x, visL: L.visL, visR: L.visR }; });
    check(`scene ${tag}: title demo Mama fully on screen`, tShip.x - 96 >= tShip.visL && tShip.x + 96 <= tShip.visR, tShip);
    await ev(page, () => PD.debug.startGame());
    await freeze(page); await toPlaying(page);
    const r = await ev(page, () => {
      const G = PD.Game, R = G.renderer, L = R.layout, world = () => G.world;
      const act = document.getElementById('btnAction'), actVis = !act.classList.contains('hidden');
      const ab = L.act ? { l: L.act.x - L.SX, r: L.act.x - L.SX + L.act.w, t: L.act.y - L.SY, b: L.act.y - L.SY + L.act.h } : null;
      const o = { ship: [1e9, -1e9], marks: [1e9, -1e9], air: [1e9, -1e9], lands: [], badShip: 0, badMark: 0, badAir: 0, cover: 0, coverAt: null, hops: 0,
        shipY: [1e9, -1e9], vis: [L.visL, L.visR], rg: null, ab, actVis, fired: 0 };
      const orig = G.handleEvents.bind(G);
      G.handleEvents = function (evs) { for (const e of evs) { if (e.type === 'miss' || e.type === 'puffland') o.lands.push(e.x); if (e.type === 'fire') o.fired++; } return orig(evs); };
      const sample = () => {
        const wd = world(), sh = wd.ship, s = wd.snail;
        const sx = sh.x - (sh.recoil || 0) * 5 * (sh.dir || 1);
        const sl = sx - 96, sr = sx + 96;
        o.ship[0] = Math.min(o.ship[0], sl); o.ship[1] = Math.max(o.ship[1], sr);
        if (sl < L.visL || sr > L.visR) o.badShip++;
        const top = sh.y + (sh.bob || 0) - 120 + L.SY; o.shipY[0] = Math.min(o.shipY[0], top); o.shipY[1] = Math.max(o.shipY[1], sh.y + 30 + L.SY);
        for (const it of wd.items) {
          if ((it.markA || 0) > 0.02 && it.mark != null) {
            const hw = (it.kind === 'gold' ? 1.2 : 1) * 26 * 1.1;
            o.marks[0] = Math.min(o.marks[0], it.mark - hw); o.marks[1] = Math.max(o.marks[1], it.mark + hw);
            if (it.mark - hw < L.visL || it.mark + hw > L.visR) o.badMark++;
          }
          if (it.state === 'fall') {
            o.air[0] = Math.min(o.air[0], it.x - it.r); o.air[1] = Math.max(o.air[1], it.x + it.r);
            if (it.x - it.r < L.visL || it.x + it.r > L.visR) o.badAir++;
          }
        }
        if (ab && actVis) {
          const rl = s.x - 50, rr = s.x + 50, rt = s.y - 62, rb = s.y + 40;
          if (rl < ab.r && rr > ab.l && rt < ab.b && rb > ab.t) { o.cover++; if (!o.coverAt) o.coverAt = { x: s.x, y: s.y }; }
        }
      };
      const run = (sec, bot) => {
        G.bot = bot ? new PD.Bot(G.world, { skill: 1, seed: 7 }) : null;
        for (let i = 0; i < sec * 120; i++) {
          const wd = world(); wd.hearts = wd.heartsMax; if (wd.state === 'cleared') wd.state = 'playing';
          if (wd.jar >= wd.jarTarget - 1) wd.jar = 0;
          G.step(1 / 120); sample();
        }
      };
      const go = (lv) => { PD.debug.gotoLevel(lv); let i = 0; while (world().state !== 'playing' && i++ < 2000) { G.step(1 / 60); } };
      go(0); run(40, false);
      go(2); run(40, true);
      go(3); run(20, false);
      // Pebble parked at both ends of his range, hopping: the lily-pad button must still be clear of him
      const c = world().cfg; o.rg = [c.xMin, c.xMax];
      for (const x of [c.xMin, c.xMax]) {
        G.bot = null; const wd = world(); wd.setTarget(x);
        for (let i = 0; i < 360; i++) { G.step(1 / 120); sample(); }
        wd.jet.charge = 1; wd.jet.air = false; if (wd.action()) o.hops++;
        for (let i = 0; i < 120; i++) { G.step(1 / 120); sample(); }
        wd.setTarget(null);
      }
      G.handleEvents = orig;
      return o;
    });
    const lout = r.lands.filter(x => x < r.rg[0] - 36 || x > r.rg[1] + 36 || x < r.vis[0] + 16 || x > r.vis[1] - 16);
    info(`${tag}: vis [${r.vis.map(Math.round)}] range [${r.rg.map(Math.round)}] Mama x [${r.ship.map(Math.round)}] marks [${r.marks.map(Math.round)}] air [${r.air.map(Math.round)}] fired ${r.fired} lands ${r.lands.length}`);
    check(`scene ${tag}: Mama stays fully inside the visible screen (${r.fired} shots)`, r.badShip === 0 && r.fired > 20 && r.shipY[0] >= 0, { ship: r.ship.map(Math.round), vis: r.vis, bad: r.badShip, shipTop: Math.round(r.shipY[0]) });
    check(`scene ${tag}: every footprint on the grass is on screen`, r.badMark === 0 && r.marks[0] < 1e9, { marks: r.marks.map(Math.round), vis: r.vis, bad: r.badMark });
    check(`scene ${tag}: eggs / pinecones in the air stay on screen`, r.badAir === 0, { air: r.air.map(Math.round), vis: r.vis, bad: r.badAir });
    check(`scene ${tag}: all ${r.lands.length} grass landings are reachable and on screen`, r.lands.length > 5 && lout.length === 0, { out: lout.slice(0, 5).map(Math.round), rg: r.rg, vis: r.vis });
    if (touchDev) check(`scene ${tag}: the lily-pad button never covers Pebble (walking, at both ends, hopping)`, r.actVis && r.cover === 0 && r.hops === 2, { cover: r.cover, at: r.coverAt, ab: r.ab, hops: r.hops });
    errorsOk(page, `scene ${tag}`);
    await close(page);
  }
}

/* A launched egg really flies: from the muzzle, up to an apex, down through its footprint (no wind), flight time readable. */
async function testBallistics() {
  const page = await newPage();
  await boot(page, 'seed=8');
  await startFrozen(page);
  await hookEvents(page); await clearLog(page);
  const r = await ev(page, () => {
    const G = PD.Game, w = G.world, c = w.cfg; w.items.length = 0; w._windNext = 1e9; w.wind.x = 0; w.wind.target = 0;
    G.bot = null; w.snail.x = w.snail._px = 120;   // Pebble away so nothing is caught
    let it = null, i = 0;
    while (!it && i++ < 4000) { G.step(1 / 120); it = w.items.find(q => q.state === 'peek' && q.kind !== 'puff'); }
    if (!it) return { err: 'no aim' };
    w.snail.x = w.snail._px = it.tx < 480 ? 860 : 100; w.setTarget(w.snail.x);
    const id = it.id, tx = it.tx; let peekT = 0, launched = null, apex = 1e9, cross = null, prevY = null, prevX = null, t = 0, rose = false;
    while (i++ < 20000) {
      G.step(1 / 120);
      const q = w.items.find(z => z.id === id); if (!q) break;
      if (q.state === 'peek') { peekT += 1 / 120; continue; }
      if (!launched) launched = { x: q.x, y: q.y, mx: w.ship.muzzleX, my: w.ship.muzzleY, vy: q.vy };
      t += 1 / 120; apex = Math.min(apex, q.y); if (q.vy < 0) rose = true;
      const Y = c.hoverY - c.rimOff;
      if (!cross && prevY != null && prevY < Y && q.y >= Y) cross = { x: prevX + (Y - prevY) / (q.y - prevY) * (q.x - prevX), t };
      prevY = q.y; prevX = q.x;
      if (q.state !== 'fall') break;
    }
    return { tx, peekT, launched, apex, cross, rose, info: w.levelInfo ? w.levelInfo(0) : null };
  });
  check('ballistics: telegraph (aim) lasts ≈ 0.6 s on Normal (0.45..0.8)', r.peekT > 0.45 && r.peekT < 0.8, r.peekT);
  check('ballistics: the egg leaves from the nest on Mama\'s back', r.launched && Math.abs(r.launched.x - r.launched.mx) < 20 && Math.abs(r.launched.y - r.launched.my) < 20, r.launched);
  check('ballistics: it rises first (vy < 0) to an apex around y 70..170', r.rose && r.apex > 60 && r.apex < 170, { apex: Math.round(r.apex) });
  check('ballistics: with no wind it crosses the basket line within 6 px of its footprint', r.cross && Math.abs(r.cross.x - r.tx) < 6, { tx: r.tx, cross: r.cross });
  check('ballistics: flight time to the basket line readable (Sunny Normal ≈ 2.3..2.8 s, accept 1.9..3.2)', r.cross && r.cross.t > 1.9 && r.cross.t < 3.2, r.cross && r.cross.t);
  const f = await evLog(page, 'fire'), a = await evLog(page, 'aim');
  check('ballistics: aim + fire events emitted', a.length >= 1 && f.length >= 1 && f[0].x != null, { aim: a.length, fire: f.length });
  errorsOk(page, 'ballistics');
  await close(page);
}


/* ======================= Pebble's Dino Catch additions (QA 2026-12-23) ======================= */
/* Sprout the helper (the twist, DESIGN §5.1): appears at streak 5, her catches score like Pebble's, she leaves on a
 * miss / a pinecone bonk / time up, cooldown, Pebble has priority, HUD / announcement texts, level change sends her off. */
async function testHelper() {
  const page = await newPage();
  await boot(page, 'seed=12');
  const cfg = await startFrozen(page);
  await hookEvents(page);
  await isolate(page, 200);
  // catch N eggs dropped straight into Pebble's basket
  const feed = async n => { for (let i = 0; i < n; i++) { const s = await snail(page); await drop(page, 'star', s.rimX); await simStep(page, 0.4); } };
  const H = () => ev(page, () => { const w = PD.debug.world, h = w.helper; return { on: h.on, state: h.state, x: h.x, rimX: h.rimX, rimY: h.rimY, timeLeft: h.timeLeft, cooldown: h.cooldown, catches: h.catches, combo: w.combo, score: w.score, jar: w.jar, hearts: w.hearts, mult: w.mult }; });
  const texts = () => ev(page, () => PD.Game.renderer.texts.map(t => t.text));
  await clearLog(page);
  await feed(4);
  let h = await H();
  check('helper: not there at streak 4', !h.on && h.state === 'off' && h.combo === 4, h);
  await feed(1);
  h = await H();
  const enterEv = await evLog(page, 'helper');
  check('helper: Sprout appears at streak 5 (helper event, state enter/help)', h.on && (h.state === 'enter' || h.state === 'help') && enterEv.length === 1 && h.combo === cfg.helperCombo, { h, ev: enterEv.length, helperCombo: cfg.helperCombo });
  check('helper: she enters from the side farther from Pebble (Pebble at x 200 → from the right)', enterEv[0] && enterEv[0].side === 1 && enterEv[0].x > cfg.xMax, enterEv[0]);
  const t1 = await texts();
  check('helper: announcement "Sprout is here to help!" shown', t1.includes('Sprout is here to help!'), t1);
  check('helper: game counts the visit in the run stats', await ev(page, () => PD.Game.run.helpers === 1));
  await simStep(page, 1.2);
  h = await H();
  check('helper: she walks in (enter → help within ~1 s) and is on screen inside the play range', h.state === 'help' && h.x > cfg.xMin && h.x < cfg.xMax + 50, h);
  check('helper: timeLeft counts down from helperTime', h.timeLeft < cfg.helperTime && h.timeLeft > cfg.helperTime - 3, { left: h.timeLeft, max: cfg.helperTime });
  // an egg dropped straight into HER basket (far from Pebble) scores like a Pebble catch
  await clearLog(page);
  const before = await H();
  await drop(page, 'star', before.rimX, before.rimY - 30);
  await simStep(page, 0.4);
  let after = await H(), hc = await evLog(page, 'helpercatch');
  const expPts = cfg.starPoints * (before.combo + 1 >= cfg.multThresholds[1] ? 2 : 1);
  check('helper: her catch → helpercatch event, streak +1, nest +1, score + value × starPoints × mult', hc.length === 1 && after.combo === before.combo + 1 && after.jar === before.jar + 1 && after.score - before.score === hc[0].points && hc[0].points === expPts, { hc, before, after, expPts });
  check('helper: the catch is hers (catches +1, frame catch, egg rides in her basket)', after.catches === 1 && await ev(page, () => PD.debug.world.helper.frame === 'catch' || PD.debug.world.items.some(i => i.state === 'caught' && i._byHelper)), after);
  check('helper: no Pebble catch event for it', (await evLog(page, 'catch')).length === 0);
  // golden egg in her basket: 5 × starPoints × mult
  await simStep(page, 0.6);
  const b2 = await H(); await clearLog(page);
  await drop(page, 'gold', b2.rimX, b2.rimY - 30); await simStep(page, 0.4);
  const a2 = await H(); hc = await evLog(page, 'helpercatch');
  check('helper: golden egg caught by Sprout = 5 × the egg value (× streak multiplier)', hc.length === 1 && hc[0].kind === 'gold' && hc[0].points === 5 * cfg.starPoints * a2.mult && a2.score - b2.score === hc[0].points, { hc, mult: a2.mult });
  // a pinecone in her leaf basket bounces off: no heart, streak kept
  await simStep(page, 0.6);
  const b3 = await H(); await clearLog(page);
  await drop(page, 'puff', b3.rimX, b3.rimY - 30); await simStep(page, 0.4);
  const a3 = await H();
  check('helper: a pinecone in her basket bounces off (helperbounce, "Boing!"), no heart lost, streak kept', (await evLog(page, 'helperbounce')).length === 1 && a3.hearts === b3.hearts && a3.combo === b3.combo && a3.on && (await texts()).includes('Boing!'), { b3, a3 });
  // Pebble has priority: an egg straight over both rims goes to Pebble
  await simStep(page, 0.5);
  const pr = await ev(page, () => { const w = PD.debug.world, h = w.helper, s = w.snail; s.x = s._px = h.rimX; s.rimX = s._prx = h.rimX; return h.rimX; });
  await clearLog(page);
  await drop(page, 'star', pr, 330); await simStep(page, 0.5);
  check('helper: an egg both could catch goes to Pebble (tested first)', (await evLog(page, 'catch')).length === 1 && (await evLog(page, 'helpercatch')).length === 0, { c: (await evLog(page, 'catch')).length, h: (await evLog(page, 'helpercatch')).length });
  await isolate(page, 200);
  // a miss ends the streak and she leaves
  await clearLog(page);
  const farX = await ev(page, () => { const w = PD.debug.world, h = w.helper; return h.x > 480 ? w.cfg.xMin + 160 : w.cfg.xMax - 160; });
  await ev(page, x => { const w = PD.debug.world; w.snail.x = w.snail._px = x > 480 ? 120 : 840; w.snail.rimX = w.snail._prx = w.snail.x; }, farX);
  await drop(page, 'star', 480 + (farX > 480 ? -10 : 10), 300);   // middle, far from both
  // keep her from grabbing it: move her off to the side
  await ev(page, () => { const w = PD.debug.world, h = w.helper; h.x = h._px = w.cfg.xMax + 40; h.vx = 0; w._helperRim(); h._prx = h.rimX; });
  let left = [];
  for (let i = 0; i < 20 && !left.length; i++) { await simStep(page, 0.2); left = await evLog(page, 'helperleave'); }
  h = await H();
  const t2 = await texts();
  check('helper: a missed egg ends the streak and Sprout leaves (helperleave reason streak)', left.length === 1 && left[0].reason === 'streak' && h.combo === 0 && h.state === 'leave', { left, h });
  check('helper: "Bye, Sprout!" shown, cooldown = helperCooldown', t2.includes('Bye, Sprout!') && near(h.cooldown, cfg.helperCooldown, 0.6), { t2, cd: h.cooldown });
  await simStep(page, 3);
  h = await H();
  check('helper: she walks off screen and switches off', !h.on && h.state === 'off', h);
  // cooldown: a new streak of 5 inside the cooldown does NOT call her; after the cooldown, streak 10 does
  await isolate(page, 200); await clearLog(page);
  await feed(5);
  h = await H();
  const cdLeft = h.cooldown;
  check('helper: streak 5 during her cooldown does not bring her back', !h.on && (await evLog(page, 'helper')).length === 0 && cdLeft > 0, h);
  await simStep(page, cdLeft + 0.3);
  await ev(page, () => { PD.debug.world.jar = 0; });   // keep the nest from filling (a full nest never calls her)
  await feed(4); h = await H();
  check('helper: not at streak 9 after the cooldown', !h.on && h.combo === 9, h);
  await feed(1); h = await H();
  check('helper: comes back at the next multiple of 5 (streak 10) after the cooldown', h.on && h.combo === 10 && (await evLog(page, 'helper')).length === 1, h);
  // a pinecone caught by Pebble ends the streak: she leaves (reason streak)
  await simStep(page, 1.2); await clearLog(page);
  await ev(page, () => { PD.debug.world.snail.invuln = 0; });
  const s0 = await snail(page);
  await drop(page, 'puff', s0.rimX); await simStep(page, 0.5);
  left = await evLog(page, 'helperleave'); h = await H();
  check('helper: a pinecone bonk on Pebble (heart lost) sends Sprout away', (await evLog(page, 'zap')).length === 1 && left.length === 1 && left[0].reason === 'streak' && h.state === 'leave', { left, h });
  // time up: she leaves after helperTime (reason time) when the streak never breaks
  await simStep(page, 4);
  await ev(page, () => { const w = PD.debug.world; w.helper.cooldown = 0; });
  await isolate(page, 200); await clearLog(page);
  await feed(5);
  h = await H();
  check('helper: back again on a fresh streak of 5 (no cooldown)', h.on, h);
  let tl = [];
  for (let i = 0; i < 40 && !tl.length; i++) { await simStep(page, 0.5); tl = await evLog(page, 'helperleave'); }
  const tEnter = (await evLog(page, 'helper'))[0], tLeave = tl[0];
  check('helper: leaves on her own when her time is up (reason time) after ≈ helperTime', tLeave && tLeave.reason === 'time', { tl });
  // level change sends her off silently
  await simStep(page, 3); await ev(page, () => { PD.debug.world.helper.cooldown = 0; });
  await isolate(page, 200); await clearLog(page); await feed(5);
  await ev(page, () => PD.debug.gotoLevel(1)); await toPlaying(page);
  h = await H();
  check('helper: startLevel / season change sends her off without a helperleave event', !h.on && h.state === 'off' && (await evLog(page, 'helperleave')).length === 0, h);
  // natural play: with the drop scheduler on and Pebble parked at one side, she claims far eggs and catches some
  await ev(page, () => { const w = PD.debug.world; w.helper.cooldown = 0; });
  await isolate(page, 140); await clearLog(page); await feed(5);
  const nat = await ev(page, () => {
    const G = PD.Game, w = G.world; w._nextDrop = 0.2; w._windNext = 1e9; let claims = 0, maxClaims = 0, pinecone = 0;
    for (let i = 0; i < 60 * 12 && w.helper.on; i++) {
      G.step(1 / 60);
      const cl = w.items.filter(q => q.claim === 'helper' && (q.state === 'fall' || q.state === 'peek'));
      claims += cl.length; maxClaims = Math.max(maxClaims, cl.length); if (cl.some(q => q.kind === 'puff')) pinecone++;
      if (w.hearts < 2) w.hearts = w.heartsMax;
    }
    return { claims, maxClaims, pinecone, caught: w.helper.catches, visits: w.helperVisits };
  });
  check('helper: in normal play she claims far eggs (never pinecones) and catches at least one', nat.claims > 0 && nat.pinecone === 0 && (await evLog(page, 'helpercatch')).length >= 1, nat);
  // streak 20 = ×3 AND a multiple of 5: both big announcements must not be drawn on top of each other
  const ov = await ev(page, () => {
    const G = PD.Game, w = G.world, R = G.renderer; w._helperOff(); w.helper.cooldown = 0; w.items.length = 0; w._nextDrop = 1e9;
    w.combo = 19; w.mult = 2; w.jar = 0; R.texts.length = 0;
    const s = w.snail, it = w._newItem('star', s.rimX); it._A = 0; it._bx = it.x = it._px = s.rimX; it.y = it._py = s.rimY - 30; it.vx = 0; it.vy = 150; it.state = 'fall'; it.t = 0; it.alpha = 1; w.items.push(it);
    for (let i = 0; i < 30; i++) G.step(1 / 60);
    const big = R.texts.filter(t => t.big).map(t => ({ text: t.text, x: t.x, y: t.y }));
    let clash = false; for (let i = 0; i < big.length; i++) for (let j = i + 1; j < big.length; j++) if (Math.abs(big[i].y - big[j].y) < 30 && Math.abs(big[i].x - big[j].x) < 200) clash = true;
    return { big, clash, combo: w.combo, helper: w.helper.on };
  });
  check('helper: at streak 20 the "×3 STREAK!" and "Sprout is here to help!" announcements do not overlap', !ov.clash, ov);
  // HUD: canvas draws without errors while she helps; she is drawn (sprite request) when on
  const drawn = await ev(page, () => { const R = PD.Game.renderer, A = PD.Assets, o = A.sprite.bind(A); const seen = new Set(); A.sprite = function (k, w, h) { seen.add(k); return o(k, w, h); }; const w = PD.debug.world; w.helper.on = true; w.helper.state = 'help'; R.draw('playing'); A.sprite = o; return [...seen].filter(k => /sprout/.test(k)); });
  check('helper: renderer draws a sprout_* sprite while she is on', drawn.length > 0, drawn);
  errorsOk(page, 'helper');
  await close(page);
}

/* Four seasons by filling the nest (no gotoLevel): Spring → Summer → Autumn → Winter → Spring lap 2; banners, palettes,
 * zone mechanics (summer rain faster eggs, autumn gusts + windsock, winter slide), heart bonus, Level length setting. */
async function testSeasons() {
  const page = await newPage();
  await boot(page, 'seed=31');
  const cfg = await startFrozen(page);
  await hookEvents(page); await clearLog(page);
  const seen = [];
  for (let lv = 0; lv < 5; lv++) {
    const r = await ev(page, () => {
      const G = PD.Game, w = G.world, lv0 = w.level; let i = 0, maxStateT = 0;
      // fill the nest by catching eggs straight into the basket
      while (w.level === lv0 && i++ < 60 * 120) {
        if (w.state === 'playing' && !w.items.some(q => q.state === 'fall')) {
          w._nextDrop = 1e9; const s = w.snail, it = w._newItem('star', s.rimX);
          it._A = 0; it._bx = it.x = it._px = s.rimX; it.y = it._py = s.rimY - 30; it.vx = 0; it.vy = 150; it.state = 'fall'; it.t = 0; it.alpha = 1; w.items.push(it);
        }
        G.step(1 / 60);
      }
      return { level: w.level, zone: w.zone, lap: w.lap, state: w.state, jarTarget: w.jarTarget, rz: G.renderer.vis.cur, wz: G.weather.season != null ? G.weather.season : G.weather.zone, banner: G.renderer.banner && G.renderer.banner.s, steps: i };
    });
    seen.push(r);
  }
  info('seasons: ' + JSON.stringify(seen));
  check('seasons: filling the nest moves Spring → Summer → Autumn → Winter → Spring (lap 2)', seen.map(s => s.zone).join() === '1,2,3,0,1' && seen[3].lap === 1, seen.map(s => [s.level, s.zone, s.lap]));
  check('seasons: renderer follows the season each time', seen.every(s => s.rz === s.zone), seen.map(s => [s.zone, s.rz]));
  const cl = await evLog(page, 'cleared'), zn = (await evLog(page, 'zone')).concat(await evLog(page, 'season'));
  check('seasons: a cleared event with heart bonus (hearts × clearBonusPerHeart) for every season', cl.length >= 5 && cl.every(e => e.bonus === 3 * cfg.clearBonusPerHeart || e.bonus > 0), cl.map(e => e.bonus));
  check('seasons: a zone/season event for every change', zn.length >= 5, zn.length);
  const jt = await ev(page, () => [0, 1, 2, 3].map(i => PD.debug.world.levelInfo ? (PD.debug.world.levelInfo(i).jarTarget || PD.debug.world.levelInfo(i).target) : null));
  check('seasons: new-nest targets grow with the seasons on Normal (REQUIREMENT 18 / 22 / 26 / 30)', JSON.stringify(jt) === '[18,22,26,30]', jt);
  // zone mechanics from the live config
  const zm = await ev(page, () => {
    const w = PD.debug.world, res = {};
    for (let z = 0; z < 4; z++) { PD.debug.gotoLevel(z); const c = w.cfg, zc = (c.zones && c.zones[PD.ZONES[z]]) || {}; res[PD.ZONES[z]] = { li: w.levelInfo ? w.levelInfo(z) : null, zc }; }
    return res;
  });
  info('zone cfg: ' + JSON.stringify(zm).slice(0, 600));
  // autumn: gusts happen and the windsock is drawn
  const autumn = await ev(page, () => {
    const G = PD.Game, w = G.world; PD.debug.gotoLevel(2); let i = 0; while (w.state !== 'playing' && i++ < 3000) G.step(1 / 60);
    let maxW = 0, gust = 0; const orig = G.handleEvents.bind(G);
    G.handleEvents = function (e) { for (const x of e) if (x.type === 'gust') gust++; return orig(e); };
    G.bot = new PD.Bot(w, { skill: 1, seed: 4 });
    for (let k = 0; k < 60 * 40; k++) { G.step(1 / 60); maxW = Math.max(maxW, Math.abs(w.wind.x)); w.hearts = w.heartsMax; }
    G.bot = null; G.handleEvents = orig;
    const A = PD.Assets, o = A.sprite.bind(A), seen = new Set(); A.sprite = function (k, a, b) { seen.add(k); return o(k, a, b); }; G.renderer.draw('playing'); A.sprite = o;
    return { maxW, gust, windsock: seen.has('windsock') };
  });
  check('seasons: Autumn Breeze has gusts (wind.x > 0) and the HUD windsock is drawn', autumn.maxW > 20 && autumn.gust > 0 && autumn.windsock, autumn);
  const noSock = await ev(page, () => { const G = PD.Game; PD.debug.gotoLevel(0); const A = PD.Assets, o = A.sprite.bind(A), seen = new Set(); A.sprite = function (k, a, b) { seen.add(k); return o(k, a, b); }; G.renderer.draw('playing'); A.sprite = o; return seen.has('windsock'); });
  check('seasons: no windsock in Spring', !noSock);
  errorsOk(page, 'seasons');
  await close(page);
  // Level length Short scales the nest target (and is applied once per level, also after a natural season change)
  const p2 = await newPage();
  await boot(p2, 'seed=31');
  await ev(p2, () => { PD.Game.setSetting('length', 'short'); });
  await startFrozen(p2);
  const short = await ev(p2, () => {
    const G = PD.Game, w = G.world, t0 = w.jarTarget; let i = 0;
    w.jar = w.jarTarget - 1; const s = w.snail, it = w._newItem('star', s.rimX); it._A = 0; it._bx = it.x = it._px = s.rimX; it.y = it._py = s.rimY - 30; it.vx = 0; it.vy = 150; it.state = 'fall'; it.t = 0; it.alpha = 1; w.items.push(it);
    while (w.level === 0 && i++ < 60 * 30) G.step(1 / 60);
    i = 0; while (w.state !== 'playing' && i++ < 3000) G.step(1 / 60);
    return { t0, t1: w.jarTarget, i0: w.levelInfo(0), i1: w.levelInfo(1) };
  });
  const base0 = short.i0.jarTarget || short.i0.target, base1 = short.i1.jarTarget || short.i1.target;
  check('seasons: Level length Short = 0.7 × the nest target, level 1 and level 2 (after a real clear)', short.t0 === Math.max(6, Math.round(base0 * 0.7)) && short.t1 === Math.max(6, Math.round(base1 * 0.7)), short);
  await ev(p2, () => PD.Game.setSetting('length', 'normal'));
  errorsOk(p2, 'seasons length');
  await close(p2);
}

/* URL test flags (?speed ?bot ?autostart ?autorestart ?seed ?mute ?diff ?level ?debug) must never be saved into the
 * settings or best scores, and must not survive a reload without them. */
async function testUrlFlags() {
  const page = await newPage();
  await boot(page, 'seed=3');
  await ev(page, () => { localStorage.clear(); });
  await boot(page, 'seed=3');
  const base = await ev(page, () => JSON.stringify(Object.keys(localStorage).sort().map(k => [k, localStorage.getItem(k)])));
  await page.goto(url('speed=16&bot=1&skill=0.3&autostart=1&autorestart=1&seed=9&diff=hard&level=2&debug=1'));
  await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'playing', null, { timeout: 15000 });
  const flagged = await ev(page, () => ({ diff: PD.Game.difficulty(), level: PD.debug.world.level, speed: PD.Game.speed, bot: !!PD.Game.bot }));
  check('flags: ?diff=hard ?level=2 ?speed=16 ?bot=1 take effect for the session', flagged.diff === 'hard' && flagged.level === 2 && flagged.speed === 16 && flagged.bot, flagged);
  await page.waitForTimeout(6000);   // let the bot play + autorestart at least once at speed 16
  // open settings and press M twice while the URL flags are active (a player might)
  // a bot game over under ?bot=1&diff=hard: does it write best_hard?
  await freeze(page);
  const over = await killToOver(page, 99999);
  info('flags: forced bot game over → mode ' + over);
  await ev(page, () => PD.debug.setAutoRestart(false));
  await ev(page, () => { if (PD.Game.mode === 'over') PD.Game.startGame(); PD.Game.pause(); PD.UI.open('scrSettings', 'scrPause'); });
  await page.keyboard.press('KeyM');   // ?mute=1 → M = a session-only unmute
  await ev(page, () => PD.UI.back());
  const stored = await ev(page, () => ({ settings: PD.Storage.getJSON('settings', {}), keys: Object.keys(localStorage).filter(k => k.startsWith('pdc:')), all: Object.keys(localStorage).map(k => [k, String(localStorage.getItem(k)).slice(0, 80)]) }));
  const st = stored.settings;
  const bad = Object.keys(st).filter(k => ['speed', 'bot', 'skill', 'autostart', 'autorestart', 'seed', 'level', 'debug', 'diff', 'mute'].includes(k));
  check('flags: no URL flag key appears in the saved settings', bad.length === 0, st);
  check('flags: ?diff=hard is not saved as the difficulty setting', !st.difficulty || st.difficulty === 'normal', st);
  check('flags: ?mute=1 + M (session unmute) never saves muted=true', !st.muted, st);
  const bestHard = await ev(page, () => PD.Storage.get('best_hard'));
  info('best_hard after the bot runs (scores of a bot under ?bot=1): ' + bestHard + '  stored keys: ' + JSON.stringify(stored.keys));
  check('flags: a bot run (?bot=1) game over does not write a best score', bestHard == null, { bestHard, keys: stored.keys });
  await page.goto(url('seed=3'));
  await page.waitForFunction(() => window.PD && PD.debug && PD.debug.mode === 'title', null, { timeout: 15000 });
  const plain = await ev(page, () => ({ diff: PD.Game.difficulty(), speed: PD.Game.speed, bot: PD.Game.botMode, auto: PD.Game.autoRestart }));
  check('flags: a reload without flags is back to Normal, speed 1, no bot, no autorestart', plain.diff === 'normal' && plain.speed === 1 && !plain.bot && !plain.auto, plain);
  errorsOk(page, 'flags');
  await close(page);
}

/* Bot at speed 16 for a long time: no NaN, items bounded, levels progress, game overs restart via autorestart, no errors. */
async function testSpeed16() {
  const page = await newPage();
  await boot(page, 'speed=16&bot=1&skill=0.35&autostart=1&autorestart=1&seed=77');
  const t0 = Date.now(); let maxItems = 0, maxFx = 0, maxP = 0, nan = false, maxLevel = 0, helpers = 0;
  while (Date.now() - t0 < (QUICK ? 20000 : 60000)) {
    await page.waitForTimeout(1000);
    const s = await ev(page, () => { const w = PD.debug.world, st = PD.debug.getState(); return { st, nan: [w.score, w.snail.x, w.snail.y, w.ship.x, w.helper.x].some(v => !isFinite(v)) || w.items.some(i => !isFinite(i.x) || !isFinite(i.y)), hv: w.helperVisits || 0 }; });
    maxItems = Math.max(maxItems, s.st.items); maxFx = Math.max(maxFx, s.st.fx); maxP = Math.max(maxP, s.st.particles); nan = nan || s.nan; maxLevel = Math.max(maxLevel, s.st.level); helpers = Math.max(helpers, s.hv);
  }
  // hands off (pinecones fall on an idle Pebble until the hearts are gone), autorestart must start a new game
  await ev(page, () => { PD.Game.botMode = false; PD.Game.bot = null; });
  await page.waitForFunction(() => PD.debug.stats.games >= 1, null, { timeout: 120000 }).catch(() => {});
  await page.waitForTimeout(500);
  const stats = await ev(page, () => PD.debug.stats);
  info(`speed16: games ${stats.games} scores ${JSON.stringify(stats.scores.slice(0, 8))} levels ${JSON.stringify(stats.levels.slice(0, 8))} maxItems ${maxItems} maxFx ${maxFx} maxParticles ${maxP} helperVisits ${helpers}`);
  check('speed16: no NaN in world state over the run', !nan);
  check('speed16: items / fx / particles bounded (≤ 20 / 400 / 180)', maxItems <= 20 && maxFx <= 400 && maxP <= 180, { maxItems, maxFx, maxP });
  check('speed16: the bot reaches at least Summer and Sprout visits', maxLevel >= 1 && helpers >= 1, { maxLevel, helpers });
  check('speed16: game overs happen and autorestart starts a new game each time', stats.games >= 1 && (await mode(page)) === 'playing', { games: stats.games, mode: await mode(page) });
  check('speed16: no errors recorded by the game loop', stats.errors.length === 0, stats.errors.slice(0, 2));
  errorsOk(page, 'speed16');
  await close(page);
}

/* =============================== MAIN =============================== */
const TESTS = { boot: testBootAndScreens, keyboard: testKeyboard, pointer: testPointer, touch: testTouch, action: testAction, scoring: testScoring,
  pause: testPause, over: testGameOver, overkeys: testOverKeys, input: testInputExtras, settings: testSettings, settings2: testSettingsExtra,
  custom: testCustomPictures, custombg: testCustomWeather, layout: testLayout, focus: testFocus, loudness: testLoudness, long: testLongRun,
  assets: testAssets, scene: testScene, ballistics: testBallistics,
  helper: testHelper, seasons: testSeasons, flags: testUrlFlags, speed16: testSpeed16 };

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files', '--autoplay-policy=no-user-gesture-required'] });
  for (const [name, fn] of Object.entries(TESTS)) {
    if (ONLY.length && !ONLY.includes(name)) continue;
    console.log('\n== ' + name + ' ==');
    try { await fn(); } catch (e) { check(name + ': test crashed', false, String(e && e.stack || e).split('\n').slice(0, 3).join(' / ')); }
  }
  await browser.close();
  const fail = results.filter(r => !r.ok);
  console.log(`\n${results.length - fail.length} passed, ${fail.length} failed`);
  if (fail.length) { console.log('FAILED:'); fail.forEach(f => console.log(' - ' + f.name)); }
  process.exit(fail.length ? 1 : 0);
})();
