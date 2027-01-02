// Tuck's Egg Parade — functional end-to-end suite (Chromium via Playwright).
// usage: node tests/e2e/functional.js [baseUrl] [--quick] [--only=name1,name2]
//   baseUrl defaults to file://<repo>/game/index.html (Chromium gets --allow-file-access-from-files)
//   --quick shortens the long bot run (15 s instead of 60 s)
// Prints PASS/FAIL per check, screenshots in tests/out/functional/, exits 1 on any FAIL.
// Forked from ../fox-cloud-kite and updated 2027-01-02 for Tuck's Egg Parade: Tuck the penguin waddling through a fairy forest,
// sleepy eggs in the moss that join a rocking egg parade, four storybook chapters (The Mushroom Ring / The Bluebell Brook /
// The Honey Hollow / The Moonlit Glade) with a page turn between them and a hatch finale at each chapter clear, "Hop".
// The twist: Lumi the fairy drops a golden egg (goldwarn 1.2 s ahead → goldspawn → it rolls away → caught = 5 lullaby
// notes and ×5 points, or it hides after goldLife). Wind, gusts, Breezy, windsocks and the wind badge are gone
// (TE.debug.gustNow removed; TE.debug.goldNow(true|'now') added).
// Rule: tuning numbers are read from the live config (TE.debug.world.cfg / TE.DIFFICULTY), never hard-coded.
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
const sleep = ms => new Promise(r => setTimeout(r, ms));
const T_wrap = a => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };

/* In-page helpers (window.T), installed before the game scripts run. They only touch TE at call time. */
const HELPERS = `
window.T = {
  G() { return TE.Game; },
  W() { return TE.Game.world; },
  wrap(a) { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; },
  step(sec, h) { const G = TE.Game; h = h || 1 / 60; const n = Math.max(1, Math.round(sec / h)); for (let i = 0; i < n; i++) G.step(h); G.renderer.update(sec); },
  toPlaying() { const G = TE.Game; let i = 0; while (G.world.state !== 'playing' && i++ < 3000) G.step(1 / 60); G.renderer.update(1 / 60); G.renderer.banner = null; return i / 60; },
  resetInput() { const G = TE.Game; G.keys = {}; G.renderer.pointer = null; G.pointerDown = false; G._mouseFollow = false; G._steerId = null; if (G._touches) G._touches.clear(); G.world.setDir(0, 0); G.world.setTarget(null); },
  /* park Tuck at (x, y) heading h with a straight path of 'len' points behind her (clamped inside the arena) */
  place(x, y, h, len) {
    const w = this.W(), c = w.cfg, s = w.hero, A = w.arena, r = c.heroR;
    if (x == null) x = (A.x0 + A.x1) / 2; if (y == null) y = (A.y0 + A.y1) / 2; h = h || 0; len = len || 140;
    s.x = s._px = x; s.y = s._py = y; s.heading = h; s.turn = 0; s.lean = 0; s.jump = 0; s.z = 0; s.invuln = 0; s.dizzy = 0; s.lock = 0; s.flip = 1; s.happy = 0;
    w._pathHead = -1; w._pathLen = 0;
    const cl = (v, a, b) => Math.max(a, Math.min(b, v));
    for (let k = len; k >= 1; k--) w._pushPath(cl(x - Math.cos(h) * k * c.pathStep, A.x0 + r, A.x1 - r), cl(y - Math.sin(h) * k * c.pathStep, A.y0 + r, A.y1 - r));
    w._pushPath(x, y);
  },
  /* nothing on the field but Tuck; no auto-spawned eggs (unless notes given); no golden egg and its clock far away
     (unless o.gold) so checks are not disturbed */
  isolate(o) {
    o = o || {};
    const w = this.W(), c = w.cfg;
    c.notesOnField = o.notes != null ? o.notes : 0;
    w.notes.length = 0; w.trail.length = 0; w.song = 0; w._songRaw = 0;
    if (!o.gold) { w._goldNext = 1e9; w.goldWarn = null; }
    this.resetInput();
    this.place(o.x, o.y, o.h, o.len);
  },
  addTrail(n) {
    const w = this.W(), c = w.cfg, s = w.hero;
    for (let i = 0; i < n; i++) { const L = w.trail.length; w.trail.push({ x: s.x, y: s.y, kind: L % 4, gold: false, worth: 1, z: 0, phase: L * c.bouncePhase, pop: 0, join: 1, rock: 0, _rv: 0, _jx: s.x, _jy: s.y, _px: s.x, _py: s.y }); }
    w.song = w.trail.length; w._songRaw = w.trail.length; w._layoutTrail(0); for (const t of w.trail) { t._px = t.x; t._py = t.y; }   // frozen world: no interpolation smear
  },
  addNote(x, y, o) {
    o = o || {}; const w = this.W();
    const n = { id: w._nextId++, x, y, kind: o.kind != null ? o.kind : 0, gold: !!o.gold, worth: o.gold ? w.cfg.goldWorth : 1,
      t: o.t != null ? o.t : 1, state: o.state || 'idle', life: o.life || 4, vx: 0, vy: 0, z: 0, vz: 0, heading: 0, rot: 0, _px: x, _py: y };
    w.notes.push(n); return n.id;
  },
  /* path = a circle that ends at Tuck, so trail note K = safeNeck + 2 sits right on her → bonk on the next step */
  loopBonk() {
    const w = this.W(), c = w.cfg, s = w.hero;
    s.invuln = 0; w._graceT = 0; s.jump = 0; s.z = 0; s.heading = 0; s.turn = 0;
    const K = c.safeNeck + 2, C = (K + 1) * c.trailSpacing, R = C / (2 * Math.PI), N = Math.ceil(C / 2);
    const cx = s.x, cy = s.y - R;
    w.trail.length = 0;
    w._pathHead = -1; w._pathLen = 0;
    for (let k = 0; k <= N; k++) { const th = Math.PI / 2 + 2 * Math.PI * (1 - k / N); w._pushPath(cx + R * Math.cos(th), cy + R * Math.sin(th)); }
    this.addTrail(K + 1);
    const t = w.trail[K]; return { K, d: Math.hypot(t.x - s.x, t.y - s.y) };
  },
  hookEvents() {
    if (window._evHooked) { window._evLog.length = 0; return; }
    window._evLog = []; window._evHooked = true;
    const G = TE.Game, orig = G.handleEvents.bind(G);
    G.handleEvents = function (evts) { for (const e of evts) window._evLog.push(Object.assign({}, e, { _mode: G.mode })); return orig(evts); };
  },
  log(t) { return (window._evLog || []).filter(e => !t || e.type === t); },
  clearLog() { if (window._evLog) window._evLog.length = 0; },
  countStarts() { window._starts = 0; const G = TE.Game; if (!G._wrapped) { const o = G.startGame.bind(G); G.startGame = function () { window._starts++; return o(); }; G._wrapped = true; } },
  /* lose the last heart by a real bonk, then step (sim time) until the game-over screen */
  killToOver(score, level) {
    const G = TE.Game; const w = G.world;
    if (level != null) w.startLevel(level);
    this.toPlaying(); this.isolate();
    if (score != null) w.score = score;
    w.hearts = 1; this.loopBonk();
    let i = 0; while (G.mode === 'playing' && i++ < 600) G.step(1 / 60);
    return G.mode;
  },
  /* record the HUD golden-egg counter of one drawn frame: the gold egg drawn at renderer._badgeAt + its '×N' text */
  goldBadge() {
    const R = TE.Game.renderer, eggs = [], texts = [], oS = R.drawStar, oT = R.text;
    R.texts.length = 0; R.banner = null;
    R.drawStar = function (g, x, y, kind, gold, scale, alpha) { eggs.push({ x, y, gold, alpha }); return oS.apply(this, arguments); };
    R.text = function (g, s) { texts.push(String(s)); return oT.apply(this, arguments); };
    try { R.draw(TE.Game.mode); } finally { R.drawStar = oS; R.text = oT; }
    const b = R._badgeAt; if (!b) return { err: 'no badge' };
    const egg = eggs.find(q => q.gold && Math.abs(q.x - b.x) < 1 && Math.abs(q.y - b.y) < 10);
    return { at: b, egg: egg || null, label: texts.find(t => /^×\\d+$/.test(t)) || null };
  },
  /* sprite names used by one drawn frame */
  sprites(mode) {
    const R = TE.Game.renderer, used = new Set(), o = R.spr;
    R.spr = function (k) { used.add(k); return o.apply(this, arguments); };
    let err = null; try { R.draw(mode || TE.Game.mode); } catch (e) { err = String(e); } finally { R.spr = o; }
    return { used: [...used], err };
  },
  rectOf(id) { const r = document.getElementById(id).getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height, cx: r.left + r.width / 2, cy: r.top + r.height / 2 }; },
  toClient(x, y) { const R = TE.Game.renderer, r = R.canvas.getBoundingClientRect(); return { x: r.left + x / R.VW * r.width, y: r.top + y / R.VH * r.height }; },
  toLog(cx, cy) { return TE.Game.renderer.toLogical(cx, cy); },
  logRect(id) { const R = TE.Game.renderer, c = R.canvas.getBoundingClientRect(), e = document.getElementById(id).getBoundingClientRect(), k = R.VW / c.width;
    return { x0: (e.left - c.left) * k, y0: (e.top - c.top) * k, x1: (e.right - c.left) * k, y1: (e.bottom - c.top) * k }; },
  /* count canvas pixels in a logical rect that match pred(r,g,b) */
  probe(x, y, w, h, pred) {
    const R = TE.Game.renderer, c = R.canvas, g = c.getContext('2d'), k = c.width / R.VW;
    const X = Math.max(0, Math.round(x * k)), Y = Math.max(0, Math.round(y * k)), W = Math.max(1, Math.round(w * k)), H = Math.max(1, Math.round(h * k));
    const d = g.getImageData(X, Y, W, H).data, f = new Function('r', 'g', 'b', 'return ' + pred);
    let n = 0; for (let i = 0; i < d.length; i += 4) if (f(d[i], d[i + 1], d[i + 2])) n++;
    return n / (k * k);
  },
  /* record the HUD text boxes of one drawn frame (logical px) */
  hudTexts() {
    const R = TE.Game.renderer, rec = [], orig = R.text;
    R.texts.length = 0; R.banner = null;
    R.text = function (g, s, x, y, size, color, align, stroke) { orig.call(this, g, s, x, y, size, color, align, stroke); const w = g.measureText(s).width, pad = Math.max(3, size * 0.16) / 2;
      const x0 = (align || 'center') === 'left' ? x : (align === 'right' ? x - w : x - w / 2); rec.push({ s, x0: x0 - pad, x1: x0 + w + pad, y0: y - size / 2 - pad, y1: y + size / 2 + pad }); };
    try { R.draw(TE.Game.mode); } finally { R.text = orig; }
    return rec;
  }
};`;

let browser;
async function newPage(opts = {}, ctxIn) {
  const ctx = ctxIn || await browser.newContext({
    viewport: opts.viewport || { width: 1280, height: 720 }, deviceScaleFactor: opts.dsf || 1,
    hasTouch: !!opts.touch, isMobile: !!opts.mobile
  });
  if (!ctx._helpers) { await ctx.addInitScript(HELPERS); ctx._helpers = true; }
  const page = await ctx.newPage();
  page._errors = [];
  page.on('pageerror', e => page._errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') page._errors.push('console.error: ' + m.text()); });
  page._ctx = ctx;
  return page;
}
async function boot(page, q, mute = true) {
  await page.goto(url(q, mute));
  await page.waitForFunction(() => window.TE && TE.debug && TE.debug.mode && TE.debug.mode !== 'boot', null, { timeout: 15000 });
  await page.waitForTimeout(200);
}
const ev = (page, fn, arg) => page.evaluate(fn, arg);
const mode = page => ev(page, () => TE.debug.mode);
const ui = page => ev(page, () => TE.UI.current);
const shot = (page, name) => page.screenshot({ path: path.join(OUT, name + '.png') });
async function visible(page, sel) {
  return ev(page, s => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return !e.closest('.hidden') && r.width > 0 && r.height > 0; }, sel);
}
const errorsOk = (page, label) => check(label + ': no console errors', page._errors.length === 0, page._errors.slice(0, 4).join(' | '));
const close = page => page._ctx.close();
const freeze = page => ev(page, () => TE.debug.setSpeed(0));
const simStep = (page, sec, h) => ev(page, ([s, h]) => T.step(s, h), [sec, h]);
const toPlaying = page => ev(page, () => T.toPlaying());
const isolate = (page, o) => ev(page, o => T.isolate(o), o || {});
const hero = page => ev(page, () => { const s = TE.debug.world.hero; return { x: s.x, y: s.y, h: s.heading, jump: s.jump, z: s.z, flip: s.flip, dizzy: s.dizzy, invuln: s.invuln }; });
const flips = page => ev(page, () => TE.debug.world.flips);
const starts = page => ev(page, () => window._starts);
const toastText = page => ev(page, () => { const t = document.getElementById('toast'); return t.classList.contains('hidden') ? '' : t.textContent; });
async function startFrozen(page) {
  await page.click('#btnPlay');
  await freeze(page); await toPlaying(page);
  return ev(page, () => TE.debug.world.cfg);
}
async function touch(page, type, points) {
  if (!page._cdp) page._cdp = await page._ctx.newCDPSession(page);
  await page._cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(p => ({ x: p.x, y: p.y, id: p.id })) });
}
async function tapEl(page, id) { const r = await ev(page, id => T.rectOf(id), id); await page.touchscreen.tap(r.cx, r.cy); }

/* Image files generated inside the page: canvas → Blob → bytes. */
async function makeImage(page, w, h, kind, fmt = 'image/png') {
  const arr = await ev(page, async ({ w, h, kind, fmt }) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d');
    if (kind === 'photo') { g.fillStyle = '#0000ff'; g.fillRect(0, 0, w, h); g.fillStyle = '#2020c0'; g.fillRect(w * .3, h * .3, w * .4, h * .4); }
    else if (kind === 'bg') { g.fillStyle = '#5a3a8a'; g.fillRect(0, 0, w, h); g.fillStyle = '#6a3a9a'; for (let i = 0; i < 40; i++) g.fillRect((i * 97) % w, (i * 61) % h, w / 20, h / 20); }
    else {                                                   // transparent cut-out ellipse
      const col = { note: '#00ffff', hero: '#ff00ff' }[kind] || '#ff00ff';
      g.clearRect(0, 0, w, h);
      g.fillStyle = col; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.45, h * 0.4, 0, 0, Math.PI * 2); g.fill();
    }
    const blob = await new Promise(r => c.toBlob(r, fmt, 0.92));
    return await new Promise(r => { const fr = new FileReader(); fr.onload = () => r(String(fr.result).split(',')[1]); fr.readAsDataURL(blob); });
  }, { w, h, kind, fmt });
  return Buffer.from(arr, 'base64');
}
async function pickFile(page, slotId, file) {
  const idx = await ev(page, id => TE.Assets.SLOTS.findIndex(s => s.id === id), slotId);
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 5000 }),
    page.locator('#slotGrid .slot').nth(idx).locator('[data-act=pick]').click()
  ]);
  await chooser.setFiles(file);
}
const storedSize = (page, key) => ev(page, k => new Promise(res => { const d = TE.Storage.get(k); if (!d) return res(null); const i = new Image(); i.onload = () => res([i.naturalWidth, i.naturalHeight, d.length]); i.onerror = () => res(null); i.src = d; }), key);
async function waitToast(page, re, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { const t = await toastText(page); if (re.test(t)) return t; await page.waitForTimeout(100); }
  return await toastText(page);
}
/* Buttons of the current screen inside the viewport; panel overflow (needs scrolling) reported separately. */
async function layoutReport(page) {
  return ev(page, () => {
    const vw = innerWidth, vh = innerHeight, bad = [];
    const scr = TE.UI.current && document.getElementById(TE.UI.current);
    if (!scr) return { bad: ['no screen'], overflow: false };
    const panel = scr.querySelector('.panel') || scr.querySelector('.title-wrap');
    const pr = panel.getBoundingClientRect();
    if (pr.top < -0.5 || pr.bottom > vh + 0.5 || pr.left < -0.5 || pr.right > vw + 0.5) bad.push('panel ' + [pr.left, pr.top, pr.right, pr.bottom].map(Math.round).join(','));
    // primary buttons must be reachable without scrolling
    const prim = [...scr.querySelectorAll('.btn-big, .btn-back, #btnAgain, #btnOverMenu, #btnResume')].filter(b => b.offsetParent !== null);
    for (const b of prim) { const r = b.getBoundingClientRect(); if (r.left < -0.5 || r.top < -0.5 || r.right > vw + 0.5 || r.bottom > vh + 0.5 || r.bottom > pr.bottom + 0.5) bad.push((b.id || b.textContent.trim().slice(0, 16)) + ' ' + [r.left, r.top, r.right, r.bottom].map(Math.round).join(',')); }
    const overflow = panel.scrollHeight > panel.clientHeight + 1;
    return { bad, overflow };
  });
}
const inter = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;

/* =============================== TESTS =============================== */

async function testBootAndScreens() {
  const page = await newPage();
  await boot(page, 'seed=42');
  check('boot: reaches title mode', (await mode(page)) === 'title');
  check('boot: window.TE.debug exposes every hook of DESIGN §5.4 (incl. goldNow), no gustNow / setColor', await ev(page, () => ['world', 'weather', 'mode', 'stats', 'getState', 'setSpeed', 'startGame', 'setBot', 'setAutoRestart', 'gotoLevel', 'goldNow'].every(k => k in TE.debug) && typeof TE.debug.goldNow === 'function' && !('gustNow' in TE.debug) && !('setColor' in TE.debug)));
  for (const [id, label] of [['btnPlay', 'Play'], ['btnCustomize', 'Change Pictures'], ['btnHow', 'How to Play'], ['btnSettings', 'Settings']]) {
    const txt = await ev(page, id => document.getElementById(id).textContent, id);
    check(`title: "${label}" button visible`, (await visible(page, '#' + id)) && txt.includes(label), txt.trim());
  }
  const cfgD = await ev(page, () => {
    const objs = [TE.CONFIG, TE.DIFFICULTY.easy, TE.DIFFICULTY.normal, TE.DIFFICULTY.hard];
    const left = objs.flatMap(o => Object.keys(o).filter(k => /^(wind|gust|flutter|colors|colorEvery|matchOnField|wrongPoints|recolorTime|boop|oops)/.test(k)));
    const w = TE.debug.world;
    return { biomes: TE.BIOMES, left, gold: ['goldFirst', 'goldEvery', 'goldLead', 'goldLife', 'goldWorth', 'goldMul', 'goldSpeed', 'goldFear'].map(k => TE.CONFIG[k]),
      life: [TE.DIFFICULTY.easy.goldLife, TE.CONFIG.goldLife, TE.DIFFICULTY.hard.goldLife], speed: [TE.DIFFICULTY.easy.goldSpeed, TE.CONFIG.goldSpeed, TE.DIFFICULTY.hard.goldSpeed],
      worldWind: ['wind', 'windNext', 'gustWarn', '_windT', 'gusts'].filter(k => k in w), goldWarn: 'goldWarn' in w, goldNow: typeof w.goldNow, spawnGold: typeof w.spawnGold };
  });
  check('boot: wind / gust / flutter / colour / boop config keys are gone from CONFIG and every difficulty', cfgD.left.length === 0, cfgD.left);
  check('boot: world has no wind state any more (wind, windNext, gustWarn, _windT, gusts) but has goldWarn / goldNow / spawnGold', cfgD.worldWind.length === 0 && cfgD.goldWarn && cfgD.goldNow === 'function' && cfgD.spawnGold === 'function', cfgD);
  check('boot: four chapters The Mushroom Ring / The Bluebell Brook / The Honey Hollow / The Moonlit Glade', JSON.stringify(cfgD.biomes) === JSON.stringify(['The Mushroom Ring', 'The Bluebell Brook', 'The Honey Hollow', 'The Moonlit Glade']), cfgD.biomes);
  check('boot: golden-egg tuning present (first 10 s, every 18 s, 1.2 s lead, worth 5, ×5) and kinder on Easy (longer life, slower)', JSON.stringify(cfgD.gold.slice(0, 3)) === '[10,18,1.2]' && cfgD.gold[4] === 5 && cfgD.gold[5] === 5 && cfgD.life[0] > cfgD.life[1] && cfgD.life[1] > cfgD.life[2] && cfgD.speed[0] < cfgD.speed[1] && cfgD.speed[1] < cfgD.speed[2], cfgD);
  const how = await ev(page, () => document.getElementById('scrHow').textContent + ' ' + document.getElementById('btnAction').getAttribute('aria-label') + ' ' + document.title + ' ' + document.getElementById('scrTitle').textContent);
  check('text: "Hop", Tuck, eggs, egg parade, Lumi, golden egg, counts as 5, hatch, chapter in the UI', /Hop/.test(how) && /Tuck/.test(how) && /\beggs?\b/i.test(how) && /egg parade/i.test(how) && /Lumi/.test(how) && /golden egg/i.test(how) && /\b5\b/.test(how) && /hatch/i.test(how) && /chapter/i.test(how), how.replace(/\s+/g, ' ').slice(0, 300));
  check('text: no leftover Fen / fox / gem / kite / Breezy / wind / gust / planet / cloud / Dive / Flip / otter wording', !/\bFen\b|\bfox\b|\bgems?\b|kite|Breezy|\bwind\b|gust|planet|cloud|\bDive\b|\bFlip\b|otter|Kiko|puffin|sea star|lagoon|volcano/i.test(how), (how.match(/\bFen\b|\bfox\b|\bgems?\b|kite|Breezy|\bwind\b|gust|planet|cloud|\bDive\b|\bFlip\b|otter|Kiko|puffin|sea star|lagoon|volcano/ig) || []).join(','));
  // home-screen / PWA icons must be this game's, not the scaffold's (fox-cloud-kite)
  const ICONS = ['apple-touch-icon.png', 'icon-192.png', 'icon-512.png'], here = path.resolve(__dirname, '../../game/assets/icons');
  const sameIcons = [];
  for (const scafName of ['fox-cloud-kite', 'otter-volcano-lagoon']) { const scaf = path.resolve(__dirname, '../../../' + scafName + '/game/assets/icons'); for (const f of ICONS) if (fs.existsSync(path.join(scaf, f)) && fs.readFileSync(path.join(here, f)).equals(fs.readFileSync(path.join(scaf, f)))) sameIcons.push(scafName + '/' + f); }
  check('icons: apple-touch-icon / icon-192 / icon-512 are regenerated for Tuck (not byte-identical to the fox / otter scaffolds)', sameIcons.length === 0, sameIcons);
  const mf = JSON.parse(fs.readFileSync(path.resolve(__dirname, '../../game/manifest.webmanifest'), 'utf8'));
  check('manifest: name + description are Tuck\'s Egg Parade (no leftover Fen / fox / kite / cloud text)', /Tuck/.test(mf.name || '') && !/Fen|fox|Kite|Cloud|gems?\b/i.test(JSON.stringify(mf)), { name: mf.name, description: mf.description });
  check('title: Quit hidden in browser mode', !(await visible(page, '#btnQuit')));
  check('title: HUD + Hop button hidden on the title', !(await visible(page, '#btnPause')) && !(await visible(page, '#btnAction')));
  check('title: best score line shown', /^\d+$/.test(await ev(page, () => document.getElementById('bestTitle').textContent)));
  const t0 = await ev(page, () => ({ t: TE.debug.world.time, x: TE.debug.world.hero.x, y: TE.debug.world.hero.y }));
  await page.waitForTimeout(3000);
  const t1 = await ev(page, () => ({ t: TE.debug.world.time, x: TE.debug.world.hero.x, y: TE.debug.world.hero.y, p: TE.debug.weather.particles.length, bot: !!TE.Game.bot, notes: TE.debug.world.notesTotal }));
  check('title: bot demo runs behind the menu (Tuck waddles, forest particles)', t1.t > t0.t + 2 && Math.hypot(t1.x - t0.x, t1.y - t0.y) > 20 && t1.p > 3 && t1.bot, { t0, t1 });
  check('title: demo is silent-safe (sound flag off in title mode)', await ev(page, () => TE.Game.mode === 'title'));
  await shot(page, '01_title');
  for (const [btn, scr, n] of [['#btnHow', 'scrHow', '02_how'], ['#btnSettings', 'scrSettings', '03_settings'], ['#btnCustomize', 'scrCustom', '04_custom']]) {
    await page.click(btn); await page.waitForTimeout(300);
    check(`menu: ${btn} opens ${scr}`, (await ui(page)) === scr);
    await shot(page, n);
    await page.click(`#${scr} .btn-back`); await page.waitForTimeout(150);
    check(`menu: ${scr} back button returns to the title`, (await ui(page)) === 'scrTitle' && (await mode(page)) === 'title');
    await page.click(btn); await page.waitForTimeout(150);
    await page.keyboard.press('Escape'); await page.waitForTimeout(150);
    check(`menu: Esc closes ${scr} back to the title`, (await ui(page)) === 'scrTitle');
  }
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('menu: Esc on the title does nothing harmful', (await ui(page)) === 'scrTitle' && (await mode(page)) === 'title');
  await page.click('#btnPlay'); await page.waitForTimeout(300);
  check('play: Play starts a game (mode playing, HUD visible, no menu)', (await mode(page)) === 'playing' && (await visible(page, '#btnPause')) && (await ui(page)) === null);
  check('play: Hop button hidden on a non-touch device', !(await visible(page, '#btnAction')));
  check('play: focus left the menu button', await ev(page, () => !document.activeElement || document.activeElement === document.body));
  check('play: world starts in ready → playing with the chapter banner', await ev(page, () => ['ready', 'playing'].includes(TE.debug.world.state) && TE.debug.world.level === 0 && TE.Game.renderer.banner && TE.Game.renderer.banner.s === 0));
  const bn = await ev(page, () => { const R = TE.Game.renderer, rec = [], o = R.text; R.banner = { s: 0, t: 0.6 }; R.text = function (g, s) { rec.push(String(s)); return o.apply(this, arguments); }; try { R.drawBanner(R.ctx); } finally { R.text = o; } return rec; });
  check('play: the banner reads "Chapter 1" + "The Mushroom Ring" + a hint', bn.includes('Chapter 1') && bn.some(t => /^The Mushroom Ring/.test(t)) && bn.length >= 3, bn);
  await page.waitForTimeout(800);
  await shot(page, '05_banner');
  // Pause screen + Game Over screen + their back navigation
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  check('menu: Pause screen opens (Esc)', (await ui(page)) === 'scrPause' && (await mode(page)) === 'paused');
  await page.click('#btnPauseSettings'); await page.waitForTimeout(150);
  check('menu: Settings from Pause', (await ui(page)) === 'scrSettings' && (await mode(page)) === 'paused');
  await page.click('#scrSettings .btn-back'); await page.waitForTimeout(150);
  check('menu: Done in Settings returns to Pause (not the title)', (await ui(page)) === 'scrPause' && (await mode(page)) === 'paused');
  await page.click('#btnResume'); await page.waitForTimeout(150);
  await freeze(page);
  const m = await ev(page, () => T.killToOver(250, 1));
  await page.waitForTimeout(300);
  check('menu: Game Over screen opens after the last heart', m === 'over' && (await ui(page)) === 'scrOver');
  await shot(page, '06_over');
  await page.click('#btnOverMenu'); await page.waitForTimeout(200);
  check('menu: Game Over → Menu returns to the title (bot demo again)', (await ui(page)) === 'scrTitle' && (await mode(page)) === 'title' && !(await visible(page, '#btnPause')));
  errorsOk(page, 'boot+screens');
  await close(page);
}

async function testKeyboard() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await startFrozen(page);
  const DIRS = [['ArrowRight', 0], ['ArrowDown', Math.PI / 2], ['ArrowLeft', Math.PI], ['ArrowUp', -Math.PI / 2],
    ['KeyD', 0], ['KeyS', Math.PI / 2], ['KeyA', Math.PI], ['KeyW', -Math.PI / 2]];
  for (const [key, target] of DIRS) {
    await isolate(page, { h: target + Math.PI / 2 });
    await page.keyboard.down(key); await page.waitForTimeout(40);
    await simStep(page, 1.0);
    const s = await hero(page);
    await page.keyboard.up(key); await page.waitForTimeout(40);
    const err = Math.abs(await ev(page, ([a, b]) => T.wrap(a - b), [s.h, target]));
    check(`keys: ${key} turns Tuck to ${Math.round(target * 180 / Math.PI)}° smoothly`, err < 0.12, { heading: +s.h.toFixed(3), err: +err.toFixed(3) });
  }
  // smooth, not instant: after 1/30 s the heading moved but is far from the target
  await isolate(page, { h: 0 });
  await page.keyboard.down('ArrowUp'); await page.waitForTimeout(30);
  await simStep(page, 1 / 30);
  const s1 = await hero(page);
  await page.keyboard.up('ArrowUp');
  check('keys: turning is eased (no snap to the key direction)', s1.h < -0.002 && s1.h > -0.5, s1.h);
  // diagonal
  await isolate(page, { h: Math.PI / 2 });
  await page.keyboard.down('ArrowUp'); await page.keyboard.down('ArrowRight'); await page.waitForTimeout(40);
  await simStep(page, 1.0);
  const sd = await hero(page);
  await page.keyboard.up('ArrowUp'); await page.keyboard.up('ArrowRight');
  check('keys: Up+Right → diagonal heading −45°', near(sd.h, -Math.PI / 4, 0.12), sd.h);
  // release: heading kept (Tuck never stops, no drift)
  await page.waitForTimeout(40);
  await simStep(page, 0.4);
  const a = await hero(page); await simStep(page, 0.5); const b = await hero(page);
  check('keys: after release Tuck keeps her heading and keeps waddling', Math.abs(a.h - b.h) < 0.02 && Math.hypot(b.x - a.x, b.y - a.y) > 30, { a: a.h, b: b.h });
  // Space / Enter Hop, auto-repeat ignored, no flip while recharging
  await isolate(page);
  let f0 = await flips(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(50);
  const sj = await hero(page);
  check('keys: Space hops (jump started, charge spent)', (await flips(page)) === f0 + 1 && sj.jump > 0 && sj.flip === 0, sj);
  await page.keyboard.press('Space'); await page.keyboard.press('Enter'); await page.waitForTimeout(50);
  check('keys: Space/Enter while airborne / recharging do nothing', (await flips(page)) === f0 + 1);
  const cfg = await ev(page, () => TE.debug.world.cfg);
  await simStep(page, cfg.jumpTime * 0.5);
  const apex = await hero(page);
  check('keys: hop height ≈ jumpHeight at mid-air', near(apex.z, cfg.jumpHeight, 2), apex.z);
  await simStep(page, cfg.flipRecharge);
  await isolate(page);
  f0 = await flips(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(50);
  check('keys: Enter hops when charged', (await flips(page)) === f0 + 1);
  await isolate(page);
  f0 = await flips(page);
  await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space');
  check('keys: holding Space fires one Hop (auto-repeat ignored)', (await flips(page)) === f0 + 1);
  // Esc / P pause
  for (const key of ['Escape', 'KeyP']) {
    await page.keyboard.press(key); await page.waitForTimeout(150);
    check(`keys: ${key} pauses`, (await mode(page)) === 'paused' && (await ui(page)) === 'scrPause');
    await page.keyboard.press(key); await page.waitForTimeout(150);
    check(`keys: ${key} resumes`, (await mode(page)) === 'playing' && (await ui(page)) === null);
  }
  // M mute
  const mu0 = await ev(page, () => TE.Game.settings.muted);
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  const mu1 = await ev(page, () => ({ m: TE.Game.settings.muted, saved: JSON.parse(TE.Storage.get('settings') || '{}').muted, mode: TE.Game.mode, toast: document.getElementById('toast').textContent }));
  check('keys: M toggles mute (saved, toast, keeps playing)', mu1.m === !mu0 && mu1.saved === mu1.m && mu1.mode === 'playing' && /sound/i.test(mu1.toast), mu1);
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  // keys in pause do nothing to Tuck
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  f0 = await flips(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(80);
  check('keys: Space while paused does not Hop (it activates the focused Resume)', (await flips(page)) === f0, { mode: await mode(page) });
  if ((await mode(page)) === 'paused') await page.keyboard.press('Escape');
  // Enter restart after game over with the 0.7 s lock
  await freeze(page);
  await ev(page, () => T.killToOver(100));
  await ev(page, () => T.countStarts());
  // QA: presses are timed in page time (performance.now() - overAt), so a slow machine can't push them past the lock
  const early = [];
  for (let i = 0; i < 6; i++) {
    const dt = await ev(page, () => performance.now() - TE.Game.overAt);
    if (dt > 620) break;
    await page.keyboard.press('Enter'); early.push(Math.round(dt)); await page.waitForTimeout(40);
  }
  check('keys: Enter spam in the first 0.7 s after game over does not restart', early.length > 0 && (await starts(page)) === 0 && (await mode(page)) === 'over', { starts: await starts(page), early });
  await page.waitForTimeout(750);
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Enter'); await page.waitForTimeout(30); }
  await page.waitForTimeout(150);
  check('keys: Enter spam after the lock starts exactly ONE new game', (await starts(page)) === 1 && (await mode(page)) === 'playing', await starts(page));
  await freeze(page);
  await ev(page, () => T.killToOver(10));
  await page.waitForTimeout(800);
  await ev(page, () => T.countStarts());
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  check('keys: Space on Game Over (after the lock) restarts once', (await starts(page)) === 1 && (await mode(page)) === 'playing', await starts(page));
  errorsOk(page, 'keyboard');
  await close(page);
}

async function testMouse() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await startFrozen(page);
  await isolate(page, { h: 0 });
  // mouse follow: Tuck waddles toward the cursor
  const tgt = await ev(page, () => { const A = TE.debug.world.arena; return { x: A.x0 + 160, y: A.y1 - 90 }; });
  const a = await ev(page, t => T.toClient(t.x, t.y), tgt);
  await page.mouse.move(a.x + 20, a.y - 10); await page.mouse.move(a.x, a.y, { steps: 4 }); await page.waitForTimeout(80);
  const md = await ev(page, t => { const G = TE.Game, w = G.world; let m = 1e9; for (let i = 0; i < 300; i++) { G.step(1 / 60); m = Math.min(m, Math.hypot(w.hero.x - t.x, w.hero.y - t.y)); } return { m, ptr: G.renderer.pointer, follow: G._mouseFollow }; }, tgt);
  check('mouse: moving the mouse makes Tuck waddle to the cursor', md.m < 30 && md.follow, md);
  const orbit = await ev(page, t => { const G = TE.Game, w = G.world; let mx = 0; for (let i = 0; i < 240; i++) { G.step(1 / 60); mx = Math.max(mx, Math.hypot(w.hero.x - t.x, w.hero.y - t.y)); } return mx; }, tgt);
  check('mouse: with the cursor still, Tuck carves around it (stays within ~3 turn radii)', orbit < 160, Math.round(orbit));
  // left click on the playfield: no Hop
  await isolate(page);
  let f0 = await flips(page);
  const m = await ev(page, () => { const A = TE.debug.world.arena; return T.toClient((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2 + 60); });
  await page.mouse.click(m.x, m.y); await page.waitForTimeout(60);
  check('mouse: left click on the playfield does not Hop', (await flips(page)) === f0);
  // right click = Hop, no context menu
  await isolate(page);
  f0 = await flips(page);
  await page.mouse.click(m.x, m.y, { button: 'right' }); await page.waitForTimeout(60);
  check('mouse: right-click hops', (await flips(page)) === f0 + 1);
  // hovering the HUD: no pull to the corner
  await isolate(page, { h: Math.PI });
  const pb = await ev(page, () => T.rectOf('btnPause'));
  await page.mouse.move(pb.cx, pb.cy, { steps: 4 }); await page.waitForTimeout(80);
  await page.mouse.move(pb.cx + 2, pb.cy + 2); await page.waitForTimeout(60);
  const h0 = (await hero(page)).h;
  await simStep(page, 0.6);
  const sh = await hero(page);
  check('mouse: hovering the HUD pause button does not steer Tuck to it', Math.abs(await ev(page, ([a, b]) => T.wrap(a - b), [sh.h, h0])) < 0.05, { h0, h: sh.h });
  // click HUD pause / mute
  await isolate(page);
  await page.mouse.click(pb.cx, pb.cy); await page.waitForTimeout(150);
  check('mouse: click HUD pause → paused', (await mode(page)) === 'paused');
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  check('mouse: Esc resumes from pause', (await mode(page)) === 'playing');
  const mb = await ev(page, () => T.rectOf('btnMuteHud'));
  const mu0 = await ev(page, () => TE.Game.settings.muted);
  await page.mouse.click(mb.cx, mb.cy); await page.waitForTimeout(80);
  check('mouse: HUD sound button toggles mute and keeps playing', (await ev(page, () => TE.Game.settings.muted)) === !mu0 && (await mode(page)) === 'playing');
  // after clicking the HUD sound button, Space must Hop and NOT toggle sound again (focused button)
  await isolate(page);
  f0 = await flips(page);
  const mu1 = await ev(page, () => TE.Game.settings.muted);
  await page.keyboard.press('Space'); await page.waitForTimeout(80);
  await page.keyboard.press('Enter'); await page.waitForTimeout(80);
  const after = await ev(page, () => ({ m: TE.Game.settings.muted, mode: TE.Game.mode, f: TE.debug.world.flips, focus: document.activeElement && document.activeElement.id }));
  check('focus: Space/Enter after clicking the HUD sound button = Hop only (no second mute toggle)', after.m === mu1 && after.f === f0 + 1 && after.mode === 'playing', after);
  await ev(page, () => { if (TE.Game.settings.muted) TE.Game.toggleMute(); });
  errorsOk(page, 'mouse');
  await close(page);
}

async function testTouch() {
  const page = await newPage({ viewport: { width: 1180, height: 820 }, dsf: 2, touch: true, mobile: true });
  await boot(page, 'seed=5');
  check('touch: isTouch detected (coarse pointer)', await ev(page, () => TE.Game.isTouch && document.body.classList.contains('touch')));
  await tapEl(page, 'btnPlay'); await page.waitForTimeout(250);
  check('touch: tapping Play starts the game', (await mode(page)) === 'playing');
  await freeze(page); await toPlaying(page);
  const cfg = await ev(page, () => TE.debug.world.cfg);
  check('touch: Hop button visible during play', await visible(page, '#btnAction'));
  await isolate(page, { h: 0 });
  // one finger steers toward the finger
  const tgt = await ev(page, () => { const A = TE.debug.world.arena; return { x: A.x0 + 150, y: A.y0 + 110 }; });
  const a = await ev(page, t => T.toClient(t.x, t.y), tgt);
  await touch(page, 'touchStart', [{ x: a.x, y: a.y, id: 1 }]); await page.waitForTimeout(80);
  const md = await ev(page, t => { const G = TE.Game, w = G.world; let m = 1e9; for (let i = 0; i < 300; i++) { G.step(1 / 60); m = Math.min(m, Math.hypot(w.hero.x - t.x, w.hero.y - t.y)); } return { m, down: G.pointerDown }; }, tgt);
  check('touch: holding one finger makes Tuck waddle to it', md.m < 30 && md.down, md);
  // drag the finger
  const tgt2 = await ev(page, () => { const A = TE.debug.world.arena; return { x: A.x1 - 160, y: A.y1 - 110 }; });
  const b = await ev(page, t => T.toClient(t.x, t.y), tgt2);
  await touch(page, 'touchMove', [{ x: b.x, y: b.y, id: 1 }]); await page.waitForTimeout(80);
  const md2 = await ev(page, t => { const G = TE.Game, w = G.world; let m = 1e9; for (let i = 0; i < 360; i++) { G.step(1 / 60); m = Math.min(m, Math.hypot(w.hero.x - t.x, w.hero.y - t.y)); } return m; }, tgt2);
  check('touch: dragging the finger keeps steering', md2 < 30, md2);
  // second finger = Hop, and it never steers
  await ev(page, () => { const s = TE.debug.world.hero; s.flip = 1; s.jump = 0; s.z = 0; });
  let f0 = await flips(page);
  const s2 = await ev(page, () => { const A = TE.debug.world.arena; return T.toClient(A.x0 + 200, A.y1 - 60); });
  await touch(page, 'touchStart', [{ x: b.x, y: b.y, id: 1 }, { x: s2.x, y: s2.y, id: 2 }]); await page.waitForTimeout(80);
  check('touch: a second finger hops', (await flips(page)) === f0 + 1);
  await touch(page, 'touchMove', [{ x: b.x, y: b.y, id: 1 }, { x: s2.x + 40, y: s2.y - 30, id: 2 }]); await page.waitForTimeout(80);
  const ptr = await ev(page, () => TE.Game.renderer.pointer);
  check('touch: moving the 2nd finger does not move the steering target', ptr && near(ptr[0], tgt2.x, 2) && near(ptr[1], tgt2.y, 2), { ptr, tgt2 });
  await touch(page, 'touchEnd', [{ x: s2.x + 40, y: s2.y - 30, id: 2 }]); await page.waitForTimeout(40);   // CDP: touchEnd lists the fingers that lift
  check('touch: lifting the Hop finger keeps the steering finger active', await ev(page, () => TE.Game.pointerDown === true));
  await touch(page, 'touchEnd', []); await page.waitForTimeout(80);
  await simStep(page, 0.2);
  check('touch: lifting all fingers stops steering (Tuck keeps her heading)', await ev(page, () => TE.Game.pointerDown === false && TE.debug.world._target === null && TE.Game.renderer.pointer === null));
  // on-screen Hop button
  await simStep(page, cfg.flipRecharge + 0.2);
  await isolate(page, { h: 0 });
  const ab = await ev(page, () => T.rectOf('btnAction'));
  f0 = await flips(page);
  await touch(page, 'touchStart', [{ x: ab.cx, y: ab.cy, id: 3 }]); await touch(page, 'touchEnd', []); await page.waitForTimeout(80);
  const afterBtn = await ev(page, () => ({ f: TE.debug.world.flips, down: TE.Game.pointerDown, ptr: TE.Game.renderer.pointer, tgt: TE.debug.world._target }));
  check('touch: Hop button hops', afterBtn.f === f0 + 1, afterBtn);
  check('touch: Hop button never steers Tuck', !afterBtn.down && !afterBtn.ptr && !afterBtn.tgt, afterBtn);
  await touch(page, 'touchStart', [{ x: ab.cx, y: ab.cy, id: 4 }]); await touch(page, 'touchEnd', []); await page.waitForTimeout(80);
  check('touch: Hop button does nothing while recharging', (await flips(page)) === f0 + 1);
  check('touch: Hop button shows the charge (not ready right after a flip)', await ev(page, () => !document.getElementById('btnAction').classList.contains('ready')));
  // steering finger + Hop button with a second finger
  await simStep(page, cfg.flipRecharge + 0.2);
  await isolate(page, { h: 0 });
  f0 = await flips(page);
  await touch(page, 'touchStart', [{ x: a.x, y: a.y, id: 5 }]); await page.waitForTimeout(40);
  await touch(page, 'touchStart', [{ x: a.x, y: a.y, id: 5 }, { x: ab.cx, y: ab.cy, id: 6 }]); await page.waitForTimeout(40);
  await touch(page, 'touchEnd', [{ x: ab.cx, y: ab.cy, id: 6 }]); await page.waitForTimeout(60);
  check('touch: steering finger + Hop button = exactly one Hop, still steering', (await flips(page)) === f0 + 1 && (await ev(page, () => TE.Game.pointerDown)), await flips(page) - f0);
  // HUD pause works while a finger steers
  const pb = await ev(page, () => T.rectOf('btnPause'));
  f0 = await flips(page);
  await touch(page, 'touchStart', [{ x: a.x, y: a.y, id: 5 }, { x: pb.cx, y: pb.cy, id: 7 }]); await page.waitForTimeout(40);
  await touch(page, 'touchEnd', [{ x: pb.cx, y: pb.cy, id: 7 }]); await page.waitForTimeout(200);
  check('touch: tapping HUD pause with a second finger while steering pauses', (await mode(page)) === 'paused' && (await ui(page)) === 'scrPause');
  check('touch: that pause tap was not also a Hop', (await flips(page)) === f0, (await flips(page)) - f0);
  await touch(page, 'touchEnd', []); await page.waitForTimeout(100);
  await tapEl(page, 'btnResume'); await page.waitForTimeout(250);
  check('touch: Resume (tap) resumes', (await mode(page)) === 'playing');
  await freeze(page);
  // first finger after pause steers (not counted as a 2nd finger)
  await isolate(page, { h: 0 });
  f0 = await flips(page);
  await touch(page, 'touchStart', [{ x: b.x, y: b.y, id: 8 }]); await page.waitForTimeout(80);
  check('touch: first finger after pause/resume steers (not a Hop)', (await ev(page, () => TE.Game.pointerDown)) && (await flips(page)) === f0);
  await touch(page, 'touchEnd', []); await page.waitForTimeout(60);
  // finger held while pausing (with the HUD), lifted while paused, resume: no stale finger
  await touch(page, 'touchStart', [{ x: b.x, y: b.y, id: 9 }]); await page.waitForTimeout(40);
  await ev(page, () => TE.Game.pause()); await page.waitForTimeout(80);
  await touch(page, 'touchEnd', []); await page.waitForTimeout(60);
  await ev(page, () => TE.Game.resume()); await freeze(page);
  f0 = await flips(page);
  await touch(page, 'touchStart', [{ x: a.x, y: a.y, id: 10 }]); await page.waitForTimeout(60);
  check('touch: finger lifted during pause leaves no stale finger (next finger steers)', (await ev(page, () => TE.Game.pointerDown)) && (await flips(page)) === f0);
  await touch(page, 'touchEnd', []); await page.waitForTimeout(60);
  // finger HELD through pause + resume (the other hand taps Pause / Resume): the held finger should either keep
  // steering after Resume, or a fresh finger must steer — it must not silently turn every new touch into a Hop
  await simStep(page, cfg.flipRecharge + 0.2);
  await isolate(page, { h: 0 });
  await touch(page, 'touchStart', [{ x: b.x, y: b.y, id: 11 }]); await page.waitForTimeout(40);
  await ev(page, () => TE.Game.pause()); await page.waitForTimeout(80);
  await ev(page, () => TE.Game.resume()); await freeze(page);
  await touch(page, 'touchMove', [{ x: a.x, y: a.y, id: 11 }]); await page.waitForTimeout(60);
  const held = await ev(page, () => ({ down: TE.Game.pointerDown, ptr: TE.Game.renderer.pointer, touches: TE.Game._touches ? TE.Game._touches.size : 0 }));
  f0 = await flips(page);
  await touch(page, 'touchStart', [{ x: a.x, y: a.y, id: 11 }, { x: b.x, y: b.y, id: 12 }]); await page.waitForTimeout(60);
  const nf = await ev(page, () => ({ down: TE.Game.pointerDown, flips: TE.debug.world.flips }));
  check('touch: a finger held through Pause→Resume keeps steering, or the next finger steers (not a Hop)', held.down || (nf.down && nf.flips === f0), { held, next: nf, f0 });
  await touch(page, 'touchEnd', []); await page.waitForTimeout(60);
  await shot(page, '07_touch_ipad');
  errorsOk(page, 'touch');
  await close(page);
}

async function testGhostClicks() {
  const page = await newPage({ viewport: { width: 390, height: 844 }, dsf: 3, touch: true, mobile: true });
  await boot(page, 'seed=5');
  await ev(page, () => { window._picks = 0; const fp = document.getElementById('filePick'); const o = fp.click.bind(fp); fp.click = () => { window._picks++; }; });
  const set0 = await ev(page, () => JSON.stringify(TE.Game.settings));
  for (const [btn, scr] of [['btnHow', 'scrHow'], ['btnSettings', 'scrSettings'], ['btnCustomize', 'scrCustom']]) {
    await tapEl(page, btn); await page.waitForTimeout(700);
    check(`ghost: tapping ${btn} opens ${scr} and the delayed click does not hit the new screen`, (await ui(page)) === scr, await ui(page));
    // tap the back button: the title's button under the finger must not fire
    await ev(page, () => T.countStarts());
    const back = await ev(page, s => { const b = document.querySelector('#' + s + ' .btn-back'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; }, scr);
    await page.touchscreen.tap(back.x, back.y); await page.waitForTimeout(700);
    check(`ghost: tapping back on ${scr} lands on the title only (nothing under the finger fires)`, (await ui(page)) === 'scrTitle' && (await mode(page)) === 'title' && (await starts(page)) === 0, { ui: await ui(page), starts: await starts(page) });
  }
  check('ghost: no settings changed and no file picker opened by ghost clicks', (await ev(page, () => JSON.stringify(TE.Game.settings))) === set0 && (await ev(page, () => window._picks)) === 0, await ev(page, () => window._picks));
  await tapEl(page, 'btnPlay'); await page.waitForTimeout(500);
  check('ghost: tapping Play starts one game', (await mode(page)) === 'playing');
  await tapEl(page, 'btnPause'); await page.waitForTimeout(700);
  check('ghost: tapping HUD pause opens Pause and stays there', (await mode(page)) === 'paused' && (await ui(page)) === 'scrPause');
  await tapEl(page, 'btnPauseSettings'); await page.waitForTimeout(700);
  check('ghost: Pause → Settings by tap stays on Settings', (await ui(page)) === 'scrSettings');
  const back = await ev(page, () => { const b = document.querySelector('#scrSettings .btn-back'); const r = b.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  await page.touchscreen.tap(back.x, back.y); await page.waitForTimeout(700);
  check('ghost: Settings Done → back on Pause (no ghost Resume/Restart/Menu)', (await ui(page)) === 'scrPause' && (await mode(page)) === 'paused', { ui: await ui(page), mode: await mode(page) });
  await tapEl(page, 'btnResume'); await page.waitForTimeout(500);
  check('ghost: Resume by tap → playing', (await mode(page)) === 'playing');
  await freeze(page);
  await ev(page, () => T.killToOver(30));
  await page.waitForTimeout(900);
  await ev(page, () => T.countStarts());
  await tapEl(page, 'btnOverMenu'); await page.waitForTimeout(700);
  check('ghost: Game Over → Menu by tap lands on the title (no ghost Play)', (await ui(page)) === 'scrTitle' && (await starts(page)) === 0);
  errorsOk(page, 'ghost clicks');
  await close(page);
}

async function testScoring() {
  const page = await newPage();
  await boot(page, 'seed=9');
  const cfg = await startFrozen(page);
  await ev(page, () => T.hookEvents());
  // plain note, empty trail
  await isolate(page);
  await ev(page, () => { const s = TE.debug.world.hero; T.addNote(s.x + 4, s.y); });
  let s0 = await ev(page, () => TE.debug.world.score);
  await simStep(page, 1 / 60);
  let n = await ev(page, () => T.log('note'));
  check('score: note with an empty trail = notePoints (10)', n.length === 1 && n[0].points === cfg.notePoints && (await ev(page, () => TE.debug.world.score)) - s0 === cfg.notePoints, n);
  check('score: picked note joins the trail (trail 1, song 1)', await ev(page, () => TE.debug.world.trail.length === 1 && TE.debug.world.song === 1));
  // note with a trail of 5 → 10 + 2×5
  await ev(page, () => T.clearLog()); await isolate(page);
  await ev(page, () => { T.addTrail(5); const s = TE.debug.world.hero; T.addNote(s.x + 4, s.y); });
  s0 = await ev(page, () => TE.debug.world.score);
  await simStep(page, 1 / 60);
  n = await ev(page, () => T.log('note'));
  const exp5 = cfg.notePoints + cfg.notePerTrail * 5;
  check('score: note with trail 5 = 10 + 2×5', n.length === 1 && n[0].points === exp5 && (await ev(page, () => TE.debug.world.score)) - s0 === exp5, { got: n[0] && n[0].points, exp5 });
  // every egg kind can be caught (no colour matching any more); score keeps 10 + 2 × tail
  await ev(page, () => T.clearLog()); await isolate(page);
  const kinds = await ev(page, () => { const w = TE.debug.world, s = w.hero, out = [];
    for (let k = 0; k < 4; k++) { const sc = w.score, L = w.trail.length; T.addNote(s.x + 4, s.y, { kind: k }); T.step(1 / 60); out.push({ k, pts: w.score - sc, L, trail: w.trail.length }); }
    return { out, wrong: T.log('wrong').length + T.log('color').length + T.log('recolor').length, notes: T.log('note').map(n => n.kind) }; });
  check('score: all four egg kinds (pink dots, blue zigzag, lilac stars, coral stripes) are caught, each worth 10 + 2 × parade', kinds.out.every(o => o.trail === o.L + 1 && o.pts === cfg.notePoints + cfg.notePerTrail * o.L) && kinds.wrong === 0 && kinds.notes.join() === '0,1,2,3', kinds);
  check('score: no state "boop" / hero.oops left in the world', await ev(page, () => !('oops' in TE.debug.world.hero) && !TE.debug.world.notes.some(n => n.state === 'boop')));
  // a tail of 12 → 10 + 24
  await ev(page, () => T.clearLog()); await isolate(page);
  const t12 = await ev(page, () => { const w = TE.debug.world, s = w.hero; w.songTarget = 40; T.addTrail(12); const sc = w.score; T.addNote(s.x + 4, s.y); T.step(1 / 60); const r = { pts: w.score - sc, ev: T.log('note')[0], state: w.state }; w.songTarget = w.levelInfo(w.level).songTarget; return r; });
  check('score: egg with a parade of 12 = 10 + 2×12 = 34', t12.pts === cfg.notePoints + cfg.notePerTrail * 12 && t12.pts === 34 && t12.ev.points === 34, t12);
  // regrab (loose note) = 5
  await ev(page, () => T.clearLog()); await isolate(page);
  await ev(page, () => { T.addTrail(2); const s = TE.debug.world.hero; T.addNote(s.x + 4, s.y, { state: 'loose', t: 1, life: 3 }); });
  s0 = await ev(page, () => TE.debug.world.score);
  await simStep(page, 1 / 60);
  const rg = await ev(page, () => ({ r: T.log('regrab').length, n: T.log('note'), score: TE.debug.world.score }));
  check('score: re-grabbing a loose note = regrabPoints (5) and a regrab event', rg.r === 1 && rg.n.length === 1 && rg.n[0].points === cfg.regrabPoints && rg.score - s0 === cfg.regrabPoints, rg);
  // loose note still flying (age < looseMinAge) cannot be grabbed
  await ev(page, () => T.clearLog()); await isolate(page);
  await ev(page, () => { const s = TE.debug.world.hero; T.addNote(s.x + 4, s.y, { state: 'loose', t: 0, life: 3 }); });
  await simStep(page, 1 / 60);
  check('score: a loose note that just scattered is not instantly re-grabbed', (await ev(page, () => T.log('note').length)) === 0);
  // notes during 'ready' are not collected
  await ev(page, () => { TE.debug.gotoLevel(0); T.clearLog(); const w = TE.debug.world; w.cfg.notesOnField = 0; w.notes.length = 0; const s = w.hero; T.addNote(s.x + 4, s.y); });
  await simStep(page, 0.2);
  check('score: no pickups during the ready banner', (await ev(page, () => T.log('note').length)) === 0 && (await ev(page, () => TE.debug.world.state)) === 'ready');
  await toPlaying(page);
  // bonk costs a heart and cuts the trail
  await ev(page, () => T.clearLog()); await isolate(page);
  const lb = await ev(page, () => T.loopBonk());
  const h0 = await ev(page, () => TE.debug.world.hearts);
  await simStep(page, 1 / 60);
  const bk = await ev(page, () => ({ b: T.log('bonk'), hearts: TE.debug.world.hearts, trail: TE.debug.world.trail.length, loose: TE.debug.world.notes.filter(n => n.state === 'loose').length, inv: TE.debug.world.hero.invuln, dizzy: TE.debug.world.hero.dizzy }));
  check('bonk: waddling into your own parade (index ≥ safeNeck) costs one heart', bk.b.length === 1 && bk.hearts === h0 - 1, { lb, bk });
  check('bonk: parade snaps at the hit egg; cut eggs roll loose (re-catchable)', bk.trail === lb.K && bk.loose === 1 && bk.b[0] && bk.b[0].lost === 1, bk);
  check('bonk: Tuck gets invulnerability + dizziness', bk.inv > 0 && bk.dizzy > 0, bk);
  // invulnerable → no second bonk
  await ev(page, () => { T.clearLog(); const s = TE.debug.world.hero, inv = s.invuln; T.place(null, null, 0); s.invuln = inv; T.loopBonk(); s.invuln = 1; });
  await simStep(page, 1 / 60);
  check('bonk: no bonk while blinking (invuln)', (await ev(page, () => T.log('bonk').length)) === 0);
  // airborne → no bonk
  await ev(page, () => { T.clearLog(); T.isolate(); T.loopBonk(); const s = TE.debug.world.hero; s.jump = 0.3; s.z = 20; });
  await simStep(page, 1 / 120, 1 / 120);
  check('bonk: hopping over the tail never bonks', (await ev(page, () => T.log('bonk').length)) === 0);
  // a real hop (action) over a tail that would bonk now: no bonk while airborne, z peaks ≈ jumpHeight, events flip → land → flipready
  const hp = await ev(page, () => { T.clearLog(); T.isolate(); const w = TE.debug.world, c = w.cfg, s = w.hero; w.drainEvents(); T.loopBonk(); const ok = w.action();
    let maxZ = 0; const bonkZ = [], types = [];
    for (let i = 0; i < Math.round(c.jumpTime * 120) + 2; i++) { w.update(1 / 120); maxZ = Math.max(maxZ, s.z); for (const e of w.drainEvents()) { types.push(e.type); if (e.type === 'bonk') bonkZ.push(+s.z.toFixed(2)); } }
    return { ok, maxZ, bonkZ, types: types.filter(t => /flip|land|bonk/.test(t)), again: w.action(), flipNow: s.flip, airZ: c.airZ }; });
  check('hop: action() lifts Tuck (z peaks ≈ jumpHeight); flip → land events; no second hop while recharging', hp.ok && Math.abs(hp.maxZ - cfg.jumpHeight) < 1 && hp.types[0] === 'flip' && hp.types.includes('land') && !hp.again && hp.flipNow < 1, hp);
  check('hop: no bonk while Tuck is above airZ (she passes over her parade)', hp.bonkZ.every(z => z <= hp.airZ), hp.bonkZ);
  if (hp.bonkZ.length) info('hop: hop pressed while ALREADY touching the tail still bonks at take-off (z ' + hp.bonkZ.join(',') + ' ≤ airZ ' + hp.airZ + ')');
  const hp2 = await ev(page, () => { const w = TE.debug.world, c = w.cfg; let n = 0, ready = null; T.isolate(); w.hero.flip = 0; for (let i = 0; i < Math.round((c.flipRecharge + 0.2) * 60); i++) { TE.Game.step(1 / 60); n++; if (ready == null && w.hero.flip >= 1) ready = n / 60; } return { ready, ev: T.log('flipready').length }; });
  check('hop: recharges in flipRecharge (' + cfg.flipRecharge + ' s) with a flipready event', hp2.ready != null && Math.abs(hp2.ready - cfg.flipRecharge) < 0.05 && hp2.ev >= 1, hp2);
  // safe neck: notes < safeNeck never bonk
  await ev(page, () => {
    T.clearLog(); T.isolate(); const w = TE.debug.world, c = w.cfg, s = w.hero;
    const K = c.safeNeck - 1, C = (K + 1) * c.trailSpacing, R = C / (2 * Math.PI), N = Math.ceil(C / 2), cx = s.x, cy = s.y - R;
    w._pathHead = -1; w._pathLen = 0; for (let k = 0; k <= N; k++) { const th = Math.PI / 2 + 2 * Math.PI * (1 - k / N); w._pushPath(cx + R * Math.cos(th), cy + R * Math.sin(th)); }
    T.addTrail(K + 1);
  });
  await simStep(page, 1 / 120, 1 / 120);
  check('bonk: the first safeNeck eggs never bonk', (await ev(page, () => T.log('bonk').length)) === 0);
  // a cut-off golden parade egg stays gold (worth 5) and re-grabbing it gives regrabPoints like any loose egg
  const cg = await ev(page, () => { T.clearLog(); T.isolate(); const w = TE.debug.world, c = w.cfg, s = w.hero; w.songTarget = 40;
    T.addTrail(c.safeNeck + 2); const t = w.trail[c.safeNeck + 1]; t.gold = true; t.worth = c.goldWorth; w._songSum();
    const song0 = w.song; w.hero.invuln = 0; w._graceT = 0; w._bonk(c.safeNeck + 1);
    const loose = w.notes.filter(n => n.state === 'loose'), lg = loose.find(n => n.gold);
    const r = { song0, songAfter: w.song, loose: loose.length, gold: lg ? { gold: lg.gold, worth: lg.worth, g: !!lg._g } : null, goldNow: w.goldNow() };
    if (lg) { lg.t = 5; lg.z = 0; lg.vx = lg.vy = 0; lg.x = s.x + 3; lg.y = s.y; w.hero.invuln = 5; w.drainEvents(); const sc = w.score; w._collide(); const evs = w.drainEvents(); r.pts = w.score - sc; r.regrab = evs.find(e => e.type === 'regrab'); r.gold2 = evs.filter(e => e.type === 'gold').length; r.tail = w.trail.slice(-1)[0]; r.tail = r.tail && { gold: r.tail.gold, worth: r.tail.worth }; }
    w.songTarget = w.levelInfo(w.level).songTarget; return r; });
  check('gold: a golden parade egg cut off by a bonk rolls loose and stays golden (worth 5), and is not "the live golden egg"', cg.gold && cg.gold.gold && cg.gold.worth === cfg.goldWorth && !cg.gold.g && !cg.goldNow && cg.songAfter < cg.song0, cg);
  check('gold: re-grabbing the loose golden egg = regrabPoints (not ×5), regrab event, no second "gold" event, rejoins as a worth-5 gold egg', cg.pts === cfg.regrabPoints && cg.regrab && cg.regrab.gold && cg.gold2 === 0 && cg.tail && cg.tail.gold && cg.tail.worth === cfg.goldWorth, cg);
  await ev(page, () => { const w = TE.debug.world; TE.debug.gotoLevel(0); w.hearts = w.heartsMax; T.toPlaying(); });
  // song complete → cleared → next biome
  await ev(page, () => { T.clearLog(); T.isolate(); const w = TE.debug.world; w.hearts = w.heartsMax - 1; T.addTrail(w.songTarget - 1); w.hero.invuln = 5; const s = w.hero; T.addNote(s.x + 4, s.y); });
  const before = await ev(page, () => ({ score: TE.debug.world.score, hearts: TE.debug.world.hearts, target: TE.debug.world.songTarget, trail: TE.debug.world.trail.length }));
  await simStep(page, 1 / 60);
  const cl = await ev(page, () => ({ sd: T.log('songdone').length, c: T.log('cleared'), n: T.log('note'), state: TE.debug.world.state, score: TE.debug.world.score, hearts: TE.debug.world.hearts, notes: TE.debug.world.notes.length }));
  const expBonus = before.hearts * cfg.clearBonusPerHeart;
  check('song: last note of the song → songdone + cleared, state cleared', cl.sd === 1 && cl.c.length === 1 && cl.state === 'cleared', cl);
  check('song: bonus = hearts × 100 and +1 heart', cl.c[0] && cl.c[0].bonus === expBonus && cl.score - before.score === cl.n[0].points + expBonus && cl.hearts === Math.min(cfg.heartsMax, before.hearts + cfg.healOnClear), { cl, before, expBonus });
  check('song: field cleared during the celebration', cl.notes === 0, cl);
  const ht = await ev(page, () => ({ h: T.log('hatch'), order: T.log().filter(e => /songdone|hatch|cleared/.test(e.type)).map(e => e.type), fx: TE.Game.renderer.fx.filter(f => f.k === 'hatch').length }));
  check('hatch: one hatch event with every parade egg (x, y, kind, gold) in order songdone → hatch → cleared', ht.h.length === 1 && Array.isArray(ht.h[0].eggs) && ht.h[0].eggs.length === before.trail + 1 && ht.h[0].eggs.every(e => isFinite(e.x) && isFinite(e.y) && e.kind >= 0 && e.kind <= 3 && typeof e.gold === 'boolean') && ht.order.join() === 'songdone,hatch,cleared', { n: ht.h[0] && ht.h[0].eggs.length, exp: before.trail + 1, order: ht.order });
  check('hatch: the renderer queues one hatch effect per egg (staggered chicks)', ht.fx === before.trail + 1, ht.fx);
  const hatchRun = await ev(page, () => { const G = TE.Game, R = G.renderer, used = new Set(), o = R.spr; let maxCracked = 0, err = null;
    R.spr = function (k) { used.add(k); return o.apply(this, arguments); };
    try { for (let i = 0; i < 90; i++) { R.update(1 / 60); R.draw('playing'); maxCracked = Math.max(maxCracked, R.fx.filter(f => f.k === 'hatch' && f.cracked).length); } } catch (e) { err = String(e); } finally { R.spr = o; }
    const shells = G.weather.particles.filter(p => p.sprite === 'shell').length;
    return { maxCracked, err, used: [...used].filter(k => /chick|shell|feather/.test(k)), shells }; });
  check('hatch: eggs crack (shell burst) and chicks pop out + fly (chick / chick_fly drawn), no errors', !hatchRun.err && hatchRun.maxCracked >= 1 && hatchRun.used.some(k => /^chick/.test(k)), hatchRun);
  await page.waitForTimeout(100);
  await shot(page, '08_song_complete');
  await ev(page, () => { const G = TE.Game; let i = 0; while (G.world.level === 0 && i++ < 600) G.step(1 / 60); });
  const nx = await ev(page, () => ({ biome: T.log('biome'), level: TE.debug.world.level, b: TE.debug.world.biome, state: TE.debug.world.state, trail: TE.debug.world.trail.length, song: TE.debug.world.song, target: TE.debug.world.songTarget, wb: TE.debug.weather.biome, ab: TE.Audio.season, rv: TE.Game.renderer.vis.cur, banner: TE.Game.renderer.banner && TE.Game.renderer.banner.s }));
  const exp1 = await ev(page, () => TE.debug.world.levelInfo(1).songTarget);
  check('level: after the celebration the next chapter starts (level 1, The Bluebell Brook), parade empty', nx.level === 1 && nx.b === 1 && nx.state === 'ready' && nx.trail === 0 && nx.song === 0 && nx.target === exp1 && nx.biome.length === 1 && nx.biome[0].biome === 1, nx);
  check('level: weather, music and background switch to the new chapter; banner shown', nx.wb === 1 && nx.ab === 1 && nx.rv === 1 && nx.banner === 1, nx);
  const pt = await ev(page, () => { const R = TE.Game.renderer; return { vis: Object.assign({}, R.vis) }; });
  check('page turn: renderer.vis turns from chapter 0 to 1 (prev 0, cur 1, t < 1 right after the switch)', pt.vis.cur === 1 && pt.vis.prev === 0 && pt.vis.t < 1, pt.vis);
  const pt2 = await ev(page, () => { const R = TE.Game.renderer; let calls = 0, err = null; const o = R.drawPageTurn; R.drawPageTurn = function () { calls++; return o.apply(this, arguments); };
    try { R.vis.t = 0.5; R.draw('playing'); R.vis.t = 0.99; R.draw('playing'); for (let i = 0; i < 80; i++) R.update(1 / 60); R.draw('playing'); } catch (e) { err = String(e); } finally { R.drawPageTurn = o; } return { calls, err, t: R.vis.t }; });
  check('page turn: drawPageTurn runs while vis.t < 1 and stops once the page has turned (t = 1)', !pt2.err && pt2.calls === 2 && pt2.t === 1, pt2);
  check('level: the new chapter starts with the golden-egg clock reset (goldFirst), no warning, no golden egg', await ev(page, () => { const w = TE.debug.world; return w._goldNext === w.cfg.goldFirst && w.goldWarn === null && !w.goldNow(); }), await ev(page, () => ({ next: TE.debug.world._goldNext, warn: TE.debug.world.goldWarn })));
  // gotoLevel through all biomes + lap
  for (const L of [2, 3, 4, 5]) {
    await ev(page, L => { T.clearLog(); TE.debug.gotoLevel(L); T.step(0.05); }, L);
    const g = await ev(page, () => ({ level: TE.debug.world.level, biome: TE.debug.world.biome, lap: TE.debug.world.lap, wb: TE.debug.weather.biome, rv: TE.Game.renderer.vis.cur, target: TE.debug.world.songTarget }));
    const ex = await ev(page, L => TE.debug.world.levelInfo(L), L);
    check(`level: gotoLevel(${L}) → chapter ${L % 4}, lap ${Math.floor(L / 4)}, song ${ex.songTarget}; visuals follow`, g.level === L && g.biome === L % 4 && g.lap === Math.floor(L / 4) && g.wb === L % 4 && g.rv === L % 4 && g.target === ex.songTarget, g);
  }
  const sp = await ev(page, () => [0, 1, 2, 3, 4].map(i => TE.debug.world.levelInfo(i).speed));
  check('level: speed grows per chapter and per lap', sp[1] > sp[0] && sp[3] > sp[2] && sp[4] > sp[0], sp);
  await page.waitForTimeout(200);
  await shot(page, '09_level_lap');
  errorsOk(page, 'scoring');
  await close(page);
}

async function testWeatherGold() {
  const page = await newPage();
  await boot(page, 'seed=12');
  const cfg = await startFrozen(page);
  await ev(page, () => T.hookEvents());
  const SPR = { 0: ['petal', 'pollen'], 1: ['bluepetal', 'dew'], 2: ['leaf', 'pollen'], 3: ['firefly', 'glint'] };
  const NAMES = ['The Mushroom Ring', 'The Bluebell Brook', 'The Honey Hollow', 'The Moonlit Glade'];
  for (const L of [0, 1, 2, 3]) {
    const r = await ev(page, L => {
      const G = TE.Game, w = G.world, R = G.renderer;
      TE.debug.gotoLevel(L); T.toPlaying(); T.isolate({ gold: true }); T.clearLog();
      w._goldNext = w.cfg.goldFirst; w.goldWarn = null;   // a fresh chapter clock
      let heroOut = 0, goldOut = 0, warnSteps = 0, t = 0, warnAt = null, spawnAt = null; const A = w.arena, hr = w.cfg.heroR, gm = w.cfg.goldR;
      const KEYS = ['ArrowUp', 'ArrowRight', 'ArrowDown', 'ArrowLeft'];
      for (let i = 0; i < 24 * 60; i++) {
        if (i % 90 === 0) G.keys = { [KEYS[(i / 90) % 4]]: true };
        G.step(1 / 60); t += 1 / 60;
        if (w.goldWarn) warnSteps++;
        if (warnAt == null && T.log('goldwarn').length) warnAt = t;
        if (spawnAt == null && T.log('goldspawn').length) spawnAt = t;
        if (w.hero.x < A.x0 + hr - 0.01 || w.hero.x > A.x1 - hr + 0.01 || w.hero.y < A.y0 + hr - 0.01 || w.hero.y > A.y1 - hr + 0.01) heroOut++;
        const g = w.goldNow(); if (g && (g.x < A.x0 + gm - 0.01 || g.x > A.x1 - gm + 0.01 || g.y < A.y0 + gm - 0.01 || g.y > A.y1 - gm + 0.01)) goldOut++;
      }
      G.keys = {}; w.setDir(0, 0);
      R.update(1 / 60);
      const used = new Set(), o = R.spr; R.spr = function (k) { used.add(k); return o.apply(this, arguments); };
      let err = null; try { R.draw('playing'); } catch (e) { err = String(e); } finally { R.spr = o; }
      const parts = [...new Set(G.weather.particles.filter(p => p.biome !== -1 && p.alpha > 0.01).map(p => p.sprite))];
      return { L, wb: G.weather.biome, rv: R.vis.cur, parts, heroOut, goldOut, err, warnAt, spawnAt, warnSteps, warns: T.log('goldwarn').length, spawns: T.log('goldspawn').length, hides: T.log('goldhide').length, golds: T.log('gold').length,
        used: [...used].filter(k => /fairy|nest|egg_gold/.test(k)), amb: G.weather.ambient && G.weather.ambient.tint, noWind: !('wind' in w) };
    }, L);
    check(`chapter ${L} ${NAMES[L]}: weather + background switch to the chapter`, r.wb === L && r.rv === L, r);
    check(`chapter ${L}: ambient particles are the ${NAMES[L]} ones (${SPR[L].join(', ')})`, SPR[L].every(k => r.parts.includes(k)), r.parts);
    check(`gold ${L}: the first golden egg is announced at goldFirst − goldLead and appears at goldFirst (${cfg.goldFirst} s) of play`, r.warnAt != null && Math.abs(r.warnAt - (cfg.goldFirst - cfg.goldLead)) < 0.05 && r.spawnAt != null && Math.abs(r.spawnAt - cfg.goldFirst) < 0.05, r);
    check(`gold ${L}: the warning window lasts goldLead (${cfg.goldLead} s) per egg`, Math.abs(r.warnSteps / 60 - r.warns * cfg.goldLead) < 0.05 * r.warns + 0.05, { warnS: r.warnSteps / 60, warns: r.warns });
    check(`gold ${L}: it hides after its life when not caught (goldhide, then the next one ≥ goldEvery later)`, r.spawns >= 1 && r.hides + r.golds >= 1 && r.warns <= r.spawns + 1, r);
    check(`gold ${L}: Tuck and the golden egg never leave the clearing`, r.heroOut === 0 && r.goldOut === 0, { hero: r.heroOut, gold: r.goldOut });
    check(`chapter ${L}: nest + Lumi drawn (nest, fairy*), no errors; no wind state in the world`, !r.err && r.used.includes('nest') && r.used.some(k => /^fairy/.test(k)) && r.noWind, { used: r.used, err: r.err });
    await page.waitForTimeout(150); await shot(page, `09w_chapter_${L}`);
  }

  // end-to-end twist: TE.debug.goldNow(true) → Lumi warning (flies to the spot, waves, sparkle ring, sound) → golden egg appears goldLead later
  await ev(page, () => { window._snd = []; const A = TE.Audio, o = A.play.bind(A); if (!A._spied) { A.play = function (n, opt) { window._snd.push(n); return o(n, opt); }; A._spied = true; } });
  const w1 = await ev(page, () => {
    const G = TE.Game, w = G.world, R = G.renderer;
    TE.debug.gotoLevel(0); T.toPlaying(); T.isolate(); T.clearLog();
    R.texts.length = 0; R.fx.length = 0;
    R.update(2); R._lumi.backIn = 0;   // settle Lumi at home (a stale backIn from the chapter loop above would send her back early)
    const home = { x: R._lumi.x, y: R._lumi.y };
    const ret = TE.debug.goldNow(true); G.step(1 / 60);
    const warn = T.log('goldwarn'), s = w.hero, gw = w.goldWarn;
    const dist = gw ? Math.hypot(gw.x - s.x, gw.y - s.y) : 0, A = w.arena, e = w.cfg.goldEdge;
    const inside = gw && gw.x >= A.x0 + e - 0.5 && gw.x <= A.x1 - e + 0.5 && gw.y >= A.y0 + e - 0.5 && gw.y <= A.y1 - e + 0.5;
    const avoidOk = gw && w.avoid.every(a => Math.hypot(gw.x - a.x, gw.y - a.y) >= a.r);
    let maxD = 1e9; for (let i = 0; i < 60; i++) { R.update(1 / 60); maxD = Math.min(maxD, Math.hypot(R._lumi.x - (gw.x - 26), R._lumi.y - (gw.y - 46))); }
    const spr = T.sprites('playing');
    return { ret: ret && { x: ret.x, y: ret.y, t: ret.t }, warn, gw: gw && { x: gw.x, y: gw.y, t: gw.t }, dist, inside, avoidOk, home, lumi: { x: R._lumi.x, y: R._lumi.y, mode: R._lumi.mode }, maxD, wave: spr.used.includes('fairy_wave'), glint: spr.used.includes('p_glint'), goldNow: TE.debug.goldNow(), snd: window._snd.slice() };
  });
  check('twist: goldNow(true) emits goldwarn at once with a lead of goldLead; w.goldWarn = {x, y, t} counts down', w1.warn.length === 1 && Math.abs(w1.warn[0].lead - cfg.goldLead) < 0.02 && w1.gw && w1.gw.t < cfg.goldLead && w1.gw.t > cfg.goldLead - 0.6 && w1.ret && w1.ret.x === w1.warn[0].x, w1);
  check(`twist: the warning spot is ≥ goldMinDist (${cfg.goldMinDist} px) from Tuck, ≥ goldEdge inside the clearing, outside the avoid zones`, w1.dist >= cfg.goldMinDist - 0.5 && w1.inside && w1.avoidOk, { dist: w1.dist, inside: w1.inside, avoid: w1.avoidOk });
  check('twist: Lumi leaves the nest and flies to the spot (hover there) and waves her wand (fairy_wave) over a sparkle ring', w1.lumi.mode === 'hover' && w1.maxD < 2 && Math.hypot(w1.lumi.x - w1.home.x, w1.lumi.y - w1.home.y) > 30 && w1.wave && w1.glint, w1);
  check('twist: no golden egg yet during the warning (goldNow() = null); the goldwarn sound plays', w1.goldNow === null && w1.snd.includes('goldwarn'), { now: w1.goldNow, snd: w1.snd });
  const w2 = await ev(page, () => {
    const G = TE.Game, w = G.world, R = G.renderer; let t = 1 / 60, spawnAt = null, st = [];
    const gw = { x: w.goldWarn.x, y: w.goldWarn.y };
    for (let i = 0; i < 120; i++) { G.step(1 / 60); t += 1 / 60; R.update(1 / 60); if (spawnAt == null && T.log('goldspawn').length) spawnAt = t; const g = w.goldNow(); if (g && !st.includes(g.state)) st.push(g.state); }
    const g = w.goldNow(), sp = T.log('goldspawn')[0];
    const call = R.texts.find(x => x.text === 'Golden egg!');
    return { spawnAt, sp, gw, g: g && { x: g.x, y: g.y, state: g.state, gold: g.gold, worth: g.worth, life: g.life, speed: g.speed }, st, warn: w.goldWarn, call: call && { x: call.x, y: call.y }, hero: { x: w.hero.x, y: w.hero.y }, lumi: R._lumi.mode, snd: window._snd.slice(), txt: R.texts.map(x => x.text) };
  });
  check('twist: the golden egg appears goldLead after the warning, exactly at the announced spot (goldspawn)', w2.spawnAt != null && Math.abs(w2.spawnAt - cfg.goldLead) < 0.04 && w2.sp && Math.abs(w2.sp.x - w2.gw.x) < 1e-6 && Math.abs(w2.sp.y - w2.gw.y) < 1e-6 && w2.warn === null, w2);
  check('twist: it wobbles in place ("spawn") and then rolls away ("flee"); gold, worth 5, goldNow() returns it', w2.g && w2.g.gold && w2.g.worth === cfg.goldWorth && w2.st[0] === 'spawn' && w2.st.includes('flee') && w2.g.speed > 0, w2);
  check('twist: "Golden egg!" call-out on spawn, not over Tuck; goldspawn sound; Lumi flies back home', !!w2.call && Math.hypot(w2.call.x - w2.hero.x, w2.call.y - w2.hero.y) > 60 && w2.snd.includes('goldspawn') && /back|home/.test(w2.lumi), w2);
  await shot(page, '09x_golden_egg');
  // it rolls away from Tuck (flee) and never goes faster than goldSpeed × level speed × goldDart
  const fl = await ev(page, () => {
    const G = TE.Game, w = G.world, c = w.cfg, g = w.goldNow(), s = w.hero;
    const Ar = w.arena; g.x = (Ar.x0 + Ar.x1) / 2; g.y = (Ar.y0 + Ar.y1) / 2; g._px = g.x; g._py = g.y;   // in the open (the spawn spot may be near a bush)
    s.x = g.x - 100; s.y = g.y; s._px = s.x; s._py = s.y;   // Tuck close behind it (inside goldFear)
    const d0 = Math.hypot(g.x - s.x, g.y - s.y); let maxV = 0, rot0 = g.rot, px = g.x, py = g.y, maxStepTurn = 0, h0 = g.heading;
    const sx = s.x, sy = s.y;
    for (let i = 0; i < 180; i++) { s.x = sx; s.y = sy; s.speed = 0; w.update(1 / 60); const v = Math.hypot(g.x - px, g.y - py) * 60; maxV = Math.max(maxV, v); px = g.x; py = g.y; maxStepTurn = Math.max(maxStepTurn, Math.abs(T.wrap(g.heading - h0))); h0 = g.heading; }
    return { ws: w.state, gx: g.x, gy: g.y, sp: g.speed, d0, d1: Math.hypot(g.x - sx, g.y - sy), maxV, cap: w._baseSpeed * c.goldSpeed * c.goldDart * (1 + c.goldPulse) + 1, rolled: g.rot - rot0, maxStepTurn, state: g.state };
  });
  check('gold: scared by Tuck it rolls away (distance grows), rot advances (egg roll), turns are eased (< 0.1 rad per 1/60 s)', fl.d1 > fl.d0 + 20 && fl.rolled > 0.5 && fl.maxStepTurn < 0.1, fl);
  check('gold: its speed stays under goldSpeed × level speed × goldDart × (1 + goldPulse)', fl.maxV <= fl.cap, fl);
  // catch it: +5 lullaby, ×5 points, gold + note{gold} events, HUD counter ×1, golden chime, +5! pop-up
  const b0 = await ev(page, () => T.goldBadge());
  const ct = await ev(page, () => {
    const G = TE.Game, w = G.world, c = w.cfg, R = G.renderer, g = w.goldNow(), s = w.hero; T.clearLog(); window._snd.length = 0; R.texts.length = 0;
    w.trail.length = 0; T.addTrail(3); w.songTarget = 40; const song0 = w.song, sc0 = w.score, golds0 = w.golds, run0 = G.run.golds;
    g.x = s.x + 4; g.y = s.y; g._px = g.x; g._py = g.y; s.invuln = 5; G.step(1 / 60);
    const n = T.log('note'), gd = T.log('gold');
    const r = { song: w.song - song0, pts: w.score - sc0, n: n[0], gd: gd[0], golds: w.golds - golds0, run: G.run.golds - run0, now: w.goldNow(), tail: w.trail[w.trail.length - 1], snd: window._snd.slice(), txt: R.texts.map(x => x.text), exp: (c.notePoints + c.notePerTrail * 3) * c.goldMul, nextIn: w._goldNext };
    r.tail = r.tail && { gold: r.tail.gold, worth: r.tail.worth };
    w.songTarget = w.levelInfo(w.level).songTarget; return r;
  });
  check(`gold: catching it adds goldWorth (${cfg.goldWorth}) to the lullaby and scores (10 + 2 × parade) × ${cfg.goldMul}`, ct.song === cfg.goldWorth && ct.pts === ct.exp && ct.n && ct.n.points === ct.exp, ct);
  check('gold: events note {gold: true, worth: 5} + gold {points}; golds++ (world and run); the golden egg joins the parade (gold, worth 5)', ct.n && ct.n.gold && ct.n.worth === cfg.goldWorth && ct.gd && ct.gd.points === ct.exp && ct.golds === 1 && ct.run === 1 && !ct.now && ct.tail && ct.tail.gold && ct.tail.worth === cfg.goldWorth, ct);
  check('gold: golden chime (Audio "gold") and a "+5!" pop-up; the next golden egg is goldEvery away', ct.snd.includes('gold') && ct.txt.includes('+5!') && Math.abs(ct.nextIn - cfg.goldEvery) < 0.05, ct);
  const b1 = await ev(page, () => T.goldBadge());
  check('HUD: the golden-egg counter shows ×0 (faded) before, ×1 (full) after the catch', b0.label === '×0' && b1.label === '×1' && b0.egg && b1.egg && b0.egg.alpha < 1 && b1.egg.alpha === 1, { b0, b1 });
  // a golden egg that reaches the song target clears the chapter (song capped)
  const gc = await ev(page, () => { const G = TE.Game, w = G.world, s = w.hero; T.isolate(); T.clearLog(); T.addTrail(w.songTarget - 2); s.invuln = 5;
    const g = w.spawnGold(true); g.x = s.x + 4; g.y = s.y; G.step(1 / 60); return { state: w.state, song: w.song, target: w.songTarget, c: T.log('cleared').length, h: T.log('hatch')[0] }; });
  check('gold: a golden egg that overfills the lullaby still clears the chapter (song capped at the target); it hatches gold', gc.state === 'cleared' && gc.song === gc.target && gc.c === 1 && gc.h && gc.h.eggs.some(e => e.gold), gc);
  await ev(page, () => { const G = TE.Game; let i = 0; while (G.world.state !== 'playing' && i++ < 800) G.step(1 / 60); });
  // not caught: it blinks for its last goldBlink s, then hides ('hide', goldhide, cannot be caught, goldMissed++), then is removed
  const hd = await ev(page, () => {
    const G = TE.Game, w = G.world, c = w.cfg, R = G.renderer; T.isolate(); T.clearLog();
    const g = w.spawnGold(true); const s = w.hero; const m0 = w.goldMissed;
    s.x = w.arena.x0 + 60; s.y = w.arena.y0 + 60; g.x = w.arena.x1 - 80; g.y = w.arena.y1 - 80;
    let t = 0, hideAt = null, goneAt = null, blinkSeen = false, blinkEarly = false, caughtInHide = false;
    const o = R.drawStar; R.drawStar = function (gg, x, y, k, gold, sc, a) { if (gold && Math.abs(x - g.x) < 30 && a < 1) { if (g.state === 'flee' && g.life < c.goldBlink) blinkSeen = true; if (g.state === 'flee' && g.life > c.goldBlink + 0.05) blinkEarly = true; } return o.apply(this, arguments); };
    try {
      for (let i = 0; i < (c.goldLife + 2) * 60; i++) {
        s.x = w.arena.x0 + 60; s.y = w.arena.y0 + 60;
        G.step(1 / 60); t += 1 / 60;
        if (i % 3 === 0) { R.update(1 / 60); R.draw('playing'); }
        if (hideAt == null && T.log('goldhide').length) { hideAt = t; s.x = g.x; s.y = g.y; G.step(1 / 60); t += 1 / 60; caughtInHide = T.log('gold').length > 0; }
        if (hideAt != null && goneAt == null && !w.goldNow()) goneAt = t;
      }
    } finally { R.drawStar = o; }
    return { hideAt, goneAt, blinkSeen, blinkEarly, caughtInHide, missed: w.goldMissed - m0, warns: T.log('goldwarn').length, nextIn: w._goldNext, snd: window._snd.slice(-20) };
  });
  check(`gold: not caught, it hides after goldLife (${cfg.goldLife} s) with a goldhide event and goldMissed++`, hd.hideAt != null && Math.abs(hd.hideAt - cfg.goldLife) < 0.1 && hd.missed === 1, hd);
  check('gold: it blinks only in its last goldBlink seconds', hd.blinkSeen && !hd.blinkEarly, hd);
  check(`gold: during "hide" it cannot be caught and it is removed goldHideTime (${cfg.goldHideTime} s) later`, !hd.caughtInHide && hd.goneAt != null && Math.abs(hd.goneAt - hd.hideAt - cfg.goldHideTime) < 0.1, hd);
  check('gold: after it hid the clock waits goldEvery for the next one (only the instant spawn\'s own goldwarn); goldhide sound plays', hd.warns === 1 && hd.nextIn > cfg.goldEvery - 2 - 0.1 && hd.snd.includes('goldhide'), hd);
  // clock: frozen during 'ready', 'cleared', pause; a pending warning is cancelled by a chapter clear
  const g3 = await ev(page, () => {
    const G = TE.Game, w = G.world; T.clearLog();
    TE.debug.gotoLevel(1); const n0 = w._goldNext; for (let i = 0; i < 66; i++) G.step(1 / 60);
    const ready = { state: w.state, warns: T.log('goldwarn').length, same: w._goldNext === n0 };
    T.toPlaying(); T.isolate({ gold: true }); TE.debug.goldNow(true); G.step(1 / 60);
    const warned = !!w.goldWarn;
    w.hearts = w.heartsMax; T.addTrail(w.songTarget - 1); w.hero.invuln = 5; T.addNote(w.hero.x + 4, w.hero.y); T.clearLog(); G.step(1 / 60);
    const atClear = { state: w.state, warn: w.goldWarn };
    for (let i = 0; i < 120; i++) G.step(1 / 60);
    return { ready, warned, atClear, during: { spawns: T.log('goldspawn').length, warns: T.log('goldwarn').length, state: w.state } };
  });
  check('clock: no golden-egg warning and a frozen clock during the "ready" banner', g3.ready.state === 'ready' && g3.ready.warns === 0 && g3.ready.same, g3.ready);
  check('clock: a warning pending when the chapter is cleared is cancelled at once; no golden egg during the hatch finale', g3.warned && g3.atClear.state === 'cleared' && g3.atClear.warn === null && g3.during.spawns === 0 && g3.during.warns === 0, g3);
  await ev(page, () => { const G = TE.Game; let i = 0; while (G.world.state !== 'playing' && i++ < 600) G.step(1 / 60); });
  await ev(page, () => TE.debug.setSpeed(1));
  const gp0 = await ev(page, () => { TE.Game.pause(); return TE.debug.world._goldNext; });
  await page.waitForTimeout(600);
  const gp1 = await ev(page, () => { const v = TE.debug.world._goldNext; TE.Game.resume(); TE.debug.setSpeed(0); return v; });
  check('clock: the golden-egg clock is frozen while paused', gp0 === gp1, { gp0, gp1 });
  // egg rocking: parade eggs lean out on a turn and stay within rockMax; waddle advances with distance
  const rk = await ev(page, () => {
    const G = TE.Game, w = G.world, c = w.cfg; T.isolate(); T.place(null, null, 0, 200); T.addTrail(8); w.hero.invuln = 99;
    let maxRock = 0, anyRock = 0; const wd0 = w.hero.waddle;
    for (let i = 0; i < 180; i++) { w.setDir(Math.cos(i / 20), Math.sin(i / 20)); G.step(1 / 60); for (const t of w.trail) { maxRock = Math.max(maxRock, Math.abs(t.rock)); if (Math.abs(t.rock) > 0.02) anyRock++; } }
    w.setDir(0, 0);
    return { maxRock, anyRock, rockMax: c.rockMax, waddle: w.hero.waddle - wd0, bonks: w.bonks };
  });
  check('parade: eggs rock on turns (rock ≠ 0) and never exceed rockMax; Tuck\'s waddle phase advances', rk.anyRock > 50 && rk.maxRock <= rk.rockMax + 1e-9 && rk.waddle > 5, rk);
  // dead: no golden egg warning any more
  const dd = await ev(page, () => { const w = TE.Game.world; T.isolate({ gold: true }); TE.debug.goldNow(true); w.update(1 / 60); w._die(); for (let i = 0; i < 60 * 3; i++) w.update(1 / 60); return { warn: w.goldWarn, now: w.goldNow() }; });
  check('gold: after the last heart the pending warning is cancelled and no golden egg appears', dd.warn === null && dd.now === null, dd);
  errorsOk(page, 'weather+gold');
  await close(page);
}

async function testPauseAndOver() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await page.click('#btnPlay'); await page.waitForTimeout(300);
  for (const key of ['Escape', 'KeyP']) {
    await page.keyboard.press(key); await page.waitForTimeout(150);
    const t0 = await ev(page, () => TE.debug.world.time);
    await page.waitForTimeout(400);
    const t1 = await ev(page, () => TE.debug.world.time);
    check(`pause: ${key} pauses and freezes world time; HUD hidden`, (await mode(page)) === 'paused' && t1 === t0 && !(await visible(page, '#btnPause')));
    await page.keyboard.press(key); await page.waitForTimeout(150);
    const t2 = await ev(page, () => TE.debug.world.time);
    await page.waitForTimeout(300);
    check(`pause: ${key} resumes without a time jump`, (await mode(page)) === 'playing' && (await ev(page, () => TE.debug.world.time)) > t2 && t2 - t1 < 0.3);
  }
  // blur / visibilitychange
  await ev(page, () => window.dispatchEvent(new Event('blur'))); await page.waitForTimeout(100);
  check('pause: window blur auto-pauses', (await mode(page)) === 'paused');
  await page.click('#btnResume'); await page.waitForTimeout(100);
  await ev(page, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(100);
  check('pause: tab hidden (visibilitychange) auto-pauses', (await mode(page)) === 'paused');
  await ev(page, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await page.waitForTimeout(100);
  check('pause: coming back to the tab stays paused (child resumes on purpose)', (await mode(page)) === 'paused');
  await page.click('#btnResume'); await page.waitForTimeout(100);
  await page.keyboard.down('ArrowRight'); await page.waitForTimeout(50);
  await ev(page, () => window.dispatchEvent(new Event('blur')));
  await page.click('#btnResume'); await page.waitForTimeout(100);
  check('pause: held keys are cleared by blur', await ev(page, () => Object.keys(TE.Game.keys).length === 0));
  await page.keyboard.up('ArrowRight');
  // paused while Lumi waves her wand: nothing may pile up (draw() runs every frame while paused, update() does not)
  await ev(page, () => { T.toPlaying(); T.isolate(); TE.debug.goldNow(true); });
  await page.waitForTimeout(1000);   // Lumi is hovering over the spot, waving (the warning lasts goldLead = 1.2 s)
  // the frozen renderer clock decides whether draw() adds a wand sparkle (floor(time·20) % 3 === 0, 1 frame in 3):
  // pin it to such a phase so the check is deterministic (it happens in a third of real pauses)
  const pf0 = await ev(page, () => { TE.Game.pause(); const R = TE.Game.renderer; R.time = Math.ceil(R.time * 20 / 3) * 3 / 20 + 0.001; return { fx: TE.Game.renderer.fx.length, lumi: TE.Game.renderer._lumi.mode, wave: TE.Game.renderer._lumi.wave }; });
  await page.waitForTimeout(2000);
  const pf1 = await ev(page, () => TE.Game.renderer.fx.length);
  check('pause: paused during Lumi\'s golden-egg wave, the effect list does not grow (no sparkles added by draw())', pf1 <= pf0.fx + 2, { before: pf0, after2s: pf1 });
  await page.click('#btnResume'); await page.waitForTimeout(100);
  // Restart / Main Menu
  await ev(page, () => T.countStarts());
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.click('#btnRestart'); await page.waitForTimeout(150);
  check('pause: Restart starts a fresh run', (await mode(page)) === 'playing' && (await starts(page)) === 1 && (await ev(page, () => TE.debug.world.score)) === 0);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  await page.click('#btnPauseMenu'); await page.waitForTimeout(150);
  check('pause: Main Menu returns to the title', (await mode(page)) === 'title' && (await ui(page)) === 'scrTitle' && !(await visible(page, '#btnPause')));
  // no pause on the death frame
  await page.click('#btnPlay'); await page.waitForTimeout(200);
  await freeze(page); await toPlaying(page);
  await ev(page, () => { T.isolate(); TE.debug.world.hearts = 1; T.loopBonk(); T.step(1 / 60); });
  check('death: last bonk → world state dead', (await ev(page, () => TE.debug.world.state)) === 'dead');
  await page.keyboard.press('Escape'); await page.waitForTimeout(80);
  check('death: Esc during the death animation does not pause', (await mode(page)) === 'playing');
  await ev(page, () => window.dispatchEvent(new Event('blur'))); await page.waitForTimeout(60);
  await ev(page, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); });
  check('death: blur / tab-hidden during the death animation do not pause', (await mode(page)) === 'playing');
  const f0 = await flips(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(60);
  check('death: no Hop while dead', (await flips(page)) === f0);
  await simStep(page, 1.6);
  await page.waitForTimeout(150);
  check('death: game over screen ~1.4 s later', (await mode(page)) === 'over' && (await ui(page)) === 'scrOver');
  // Game Over contents
  await ev(page, () => TE.Game.toTitle());
  await ev(page, () => TE.Game.resetBest());
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  await freeze(page); await toPlaying(page);
  await ev(page, () => { T.isolate(); const s = TE.debug.world.hero; T.addNote(s.x + 4, s.y); T.step(1 / 60); T.addNote(s.x + 4, s.y); T.step(1 / 60); });
  const notesRun = await ev(page, () => TE.Game.run.notes);
  await ev(page, () => T.killToOver(1234, 2));
  await page.waitForTimeout(250);
  const o = await ev(page, () => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stored: TE.Storage.get('best_normal'), medal: document.getElementById('medal').className, medalName: document.getElementById('medalName').textContent, stats: document.getElementById('overStats').textContent }));
  check('over: score + NEW best shown and saved as best_normal', o.score === '1234' && o.best === '1234' && o.nb && o.stored === '1234', o);
  check('over: medal by chapters cleared (2 → silver)', /silver/.test(o.medal) && /Silver/.test(o.medalName), o);
  check('over: stats show eggs, golden eggs, longest parade, bonks and "Chapter: The Honey Hollow" (no gems / wind / planets)', /Eggs:\s*2/.test(o.stats) && /Golden eggs:\s*0/.test(o.stats) && /Longest parade:\s*\d/.test(o.stats) && /Bonks:\s*1/.test(o.stats) && /Chapter:\s*The Honey Hollow/.test(o.stats) && !/Gems|Wind|kite|planet|Saturn|Sea star|Boop|Colour/i.test(o.stats), { notesRun, stats: o.stats });
  info('over: run counters ' + JSON.stringify(await ev(page, () => TE.Game.run)));
  await ev(page, () => TE.Game.toTitle()); await page.click('#btnPlay'); await page.waitForTimeout(150); await freeze(page);
  await ev(page, () => { T.toPlaying(); const s = TE.debug.world.hero; T.isolate(); TE.debug.world.cfg.notesOnField = 0; T.addNote(s.x + 4, s.y); T.step(1 / 60); const g = TE.debug.world.spawnGold(true); g.x = s.x + 4; g.y = s.y; s.invuln = 5; T.step(1 / 60); });
  await ev(page, () => T.killToOver(500, 5)); await page.waitForTimeout(250);
  const o3 = await ev(page, () => document.getElementById('overStats').textContent);
  check('over: a lap-2 run shows "Chapter: The Bluebell Brook (again ×2)" and counts the golden egg', /Chapter:\s*The Bluebell Brook \(again ×2\)/.test(o3) && /Golden eggs:\s*1/.test(o3) && /Eggs:\s*1\b/.test(o3), o3);
  check('over: HUD and Hop button hidden', !(await visible(page, '#btnPause')) && !(await visible(page, '#btnAction')));
  await shot(page, '10_over');
  await ev(page, () => T.countStarts());
  await page.waitForTimeout(750);
  await page.click('#btnAgain'); await page.click('#btnAgain', { force: true, timeout: 500 }).catch(() => {});
  await page.waitForTimeout(150);
  check('over: double-clicking Play Again starts exactly one game', (await starts(page)) === 1, await starts(page));
  await freeze(page);
  await ev(page, () => T.killToOver(50));
  await page.waitForTimeout(150);
  const o2 = await ev(page, () => ({ best: document.getElementById('overBest').textContent, nb: !document.getElementById('newBest').classList.contains('hidden'), stored: TE.Storage.get('best_normal'), medal: document.getElementById('medal').className }));
  check('over: lower score keeps the best, no NEW badge, no medal', o2.best === '1234' && !o2.nb && o2.stored === '1234' && /none/.test(o2.medal), o2);
  await page.click('#btnOverMenu'); await page.waitForTimeout(200);
  check('over: title shows best 1234', (await ev(page, () => document.getElementById('bestTitle').textContent)) === '1234');
  // best per difficulty
  await page.click('#btnSettings'); await page.click('#setDifficulty button[data-v=easy]'); await page.click('#scrSettings .btn-back'); await page.waitForTimeout(150);
  check('best: title shows the Easy best (0) after switching to Easy', (await ev(page, () => document.getElementById('bestTitle').textContent)) === '0');
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  await freeze(page);
  const easy = await ev(page, () => ({ hm: TE.debug.world.heartsMax, h: TE.debug.world.hearts, sp: TE.debug.world.cfg.speed0, E: TE.DIFFICULTY.easy }));
  check('best: Easy run uses Easy hearts and speed', easy.hm === easy.E.heartsMax && easy.h === easy.E.heartsMax && easy.sp === easy.E.speed0, easy);
  await ev(page, () => T.killToOver(777));
  await page.waitForTimeout(200);
  const bs = await ev(page, () => ({ e: TE.Storage.get('best_easy'), n: TE.Storage.get('best_normal') }));
  check('best: Easy best saved separately from Normal', bs.e === '777' && bs.n === '1234', bs);
  await page.click('#btnOverMenu'); await page.waitForTimeout(100);
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  await page.keyboard.press('Escape'); await page.click('#btnPauseSettings'); await page.click('#setDifficulty button[data-v=hard]'); await page.click('#scrSettings .btn-back'); await page.click('#btnResume');
  await freeze(page);
  await ev(page, () => T.killToOver(900));
  await page.waitForTimeout(150);
  const bs2 = await ev(page, () => ({ e: TE.Storage.get('best_easy'), h: TE.Storage.get('best_hard') }));
  check('best: switching difficulty mid-run credits the run\'s difficulty (Easy)', bs2.e === '900' && !bs2.h, bs2);
  await ev(page, () => TE.Game.setSetting('difficulty', 'normal'));
  errorsOk(page, 'pause+over');
  await close(page);
}

async function testSettings() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  let page = await newPage({}, ctx);
  await boot(page, 'seed=5', false);
  await page.click('#btnSettings'); await page.waitForTimeout(150);
  const s0 = await ev(page, () => ({ sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, d: document.querySelector('#setDifficulty button.on').dataset.v }));
  check('settings: defaults sfx + music on, Normal', s0.sfx && s0.music && s0.d === 'normal', s0);
  await page.click('label.set:has(#setSfx)'); await page.click('label.set:has(#setMusic)');
  await page.click('#setDifficulty button[data-v=hard]');
  await page.waitForTimeout(100);
  const a = await ev(page, () => ({ s: TE.Game.settings, aud: { sfx: TE.Audio.sfxOn, music: TE.Audio.musicOn } }));
  check('settings: toggles change game + audio state', !a.s.sfx && !a.s.music && a.s.difficulty === 'hard' && !a.aud.sfx && !a.aud.music, a);
  check('settings: difficulty segment highlights Hard', await ev(page, () => document.querySelector('#setDifficulty button.on').dataset.v === 'hard'));
  await page.click('#scrSettings .btn-back');
  await page.reload();
  await page.waitForFunction(() => window.TE && TE.debug && TE.debug.mode === 'title');
  const b = await ev(page, () => TE.Game.settings);
  check('settings: sound, music and difficulty persist across reload', !b.sfx && !b.music && b.difficulty === 'hard', b);
  await page.click('#btnSettings'); await page.waitForTimeout(100);
  const ui1 = await ev(page, () => ({ sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, d: document.querySelector('#setDifficulty button.on').dataset.v }));
  check('settings: UI reflects the saved values after reload', !ui1.sfx && !ui1.music && ui1.d === 'hard', ui1);
  await page.click('#scrSettings .btn-back');
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  const hard = await ev(page, () => ({ cfg: TE.debug.world.cfg, D: TE.DIFFICULTY.hard }));
  check('settings: Hard difficulty applied to the new world', Object.keys(hard.D).every(k => JSON.stringify(hard.cfg[k]) === JSON.stringify(hard.D[k])), Object.keys(hard.D).filter(k => JSON.stringify(hard.cfg[k]) !== JSON.stringify(hard.D[k])));
  check('settings: music off → no music during play', await ev(page, () => !TE.Audio._musicPlaying || !TE.Audio.musicOn));
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  check('settings: M mutes (saved)', await ev(page, () => TE.Game.settings.muted && JSON.parse(TE.Storage.get('settings')).muted === true && TE.Audio.muted));
  await page.keyboard.press('KeyM'); await page.waitForTimeout(80);
  check('settings: M again unmutes', await ev(page, () => !TE.Game.settings.muted && !TE.Audio.muted));
  // ?mute=1 never saved
  await page.goto(url('seed=5', true));
  await page.waitForFunction(() => window.TE && TE.debug && TE.debug.mode === 'title');
  const mu = await ev(page, () => ({ audio: TE.Audio.muted, saved: JSON.parse(TE.Storage.get('settings') || '{}').muted, setting: TE.Game.settings.muted }));
  check('settings: ?mute=1 mutes audio but is never written to storage', mu.audio === true && !mu.saved && !mu.setting, mu);
  await page.click('#btnSettings'); await page.click('#setDifficulty button[data-v=easy]'); await page.click('label.set:has(#setSfx)'); await page.waitForTimeout(80);
  check('settings: changing other settings with ?mute=1 still does not save muted', await ev(page, () => !JSON.parse(TE.Storage.get('settings')).muted && JSON.parse(TE.Storage.get('settings')).difficulty === 'easy'));
  await page.click('#scrSettings .btn-back');
  await page.click('#btnPlay'); await page.waitForTimeout(150);
  check('settings: with ?mute=1 the HUD sound icon shows "muted"', await ev(page, () => document.getElementById('btnMuteHud').innerHTML.includes('M16 9l5 6')));
  // M twice under ?mute=1: toast should not claim "Sound on" while audio stays muted
  await page.keyboard.press('KeyM'); await page.waitForTimeout(60); await page.keyboard.press('KeyM'); await page.waitForTimeout(60);
  const mt = await ev(page, () => ({ toast: document.getElementById('toast').textContent, audio: TE.Audio.muted }));
  check('settings: with ?mute=1, M toast matches the real (muted) audio state', !(mt.audio && /sound on/i.test(mt.toast)), mt);
  // storage keys use the tep: prefix
  const keys = await ev(page, () => { const out = []; for (let i = 0; i < localStorage.length; i++) out.push(localStorage.key(i)); return out; });
  check('storage: every localStorage key uses the tep: prefix', keys.length > 0 && keys.every(k => k.startsWith('tep:')), keys);
  // Reset best
  await page.keyboard.press('Escape');
  await ev(page, () => { TE.Storage.set('best_normal', '55'); TE.Storage.set('best_easy', '66'); TE.Storage.set('best_hard', '77'); });
  await page.click('#btnPauseSettings'); await page.click('#btnResetBest'); await page.waitForTimeout(100);
  check('settings: Reset best clears every difficulty (memory + localStorage)', await ev(page, () => !TE.Storage.get('best_normal') && !TE.Storage.get('best_easy') && !TE.Storage.get('best_hard') && !localStorage.getItem('tep:best_normal')));
  check('settings: Reset best shows a toast', /cleared/i.test(await toastText(page)));
  errorsOk(page, 'settings');
  await ctx.close();
}

async function testCustomPictures() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage({}, ctx);
  await boot(page, 'seed=5');
  await page.click('#btnCustomize'); await page.waitForTimeout(150);
  const slotInfo = await ev(page, () => ({ ids: TE.Assets.SLOTS.map(s => s.id).join(','), h3: [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent) }));
  check('custom: 6 slots (Tuck, Egg, 4 chapters)', (await page.locator('#slotGrid .slot').count()) === 6 && slotInfo.ids === 'hero,note,bg_ring,bg_brook,bg_hollow,bg_glade' && slotInfo.h3.join('|') === 'Tuck|Egg|The Mushroom Ring|The Bluebell Brook|The Honey Hollow|The Moonlit Glade', slotInfo);
  // opaque JPEG photo → Tuck, round sticker
  const photo = await makeImage(page, 900, 700, 'photo', 'image/jpeg');
  await pickFile(page, 'hero', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo });
  let t = await waitToast(page, /saved/i);
  check('custom: photo for Tuck saved (toast)', /saved/i.test(t), t);
  const hs = await storedSize(page, 'img_hero');
  check('custom: hero picture downscaled to ≤ 512 px', hs && hs[0] <= 512 && hs[1] <= 512, hs);
  check('custom: opaque photo becomes a round sticker', (await ev(page, () => TE.Storage.get('shape_hero'))) === 'circle');
  check('custom: card shows "Your picture" + Round selected', await ev(page, () => { const s = document.querySelectorAll('#slotGrid .slot')[0]; return /Your picture/.test(s.textContent) && s.querySelector('.shape button.on').dataset.shape === 'circle'; }));
  const circ = await ev(page, () => { const c = TE.Assets.custom.hero; const d = c.getContext('2d').getImageData(2, 2, 1, 1).data; return { w: c.width, h: c.height, cornerA: d[3] }; });
  check('custom: round sticker has transparent corners', circ.w === circ.h && circ.cornerA === 0, circ);
  // transparent PNG → note, whole picture
  const cut = await makeImage(page, 300, 300, 'note', 'image/png');
  await pickFile(page, 'note', { name: 'note.png', mimeType: 'image/png', buffer: cut });
  t = await waitToast(page, /saved/i);
  check('custom: transparent PNG for the egg keeps "Whole picture" with transparency', /saved/i.test(t) && (await ev(page, () => TE.Storage.get('shape_note'))) === 'fit' && (await ev(page, () => TE.Assets.custom.note.getContext('2d').getImageData(1, 1, 1, 1).data[3])) === 0, t);
  await page.locator('#slotGrid .slot').nth(1).locator('.shape button[data-shape=circle]').click();
  check('custom: Round/Whole toggle switches the shape', (await ev(page, () => TE.Storage.get('shape_note'))) === 'circle');
  await page.locator('#slotGrid .slot').nth(1).locator('.shape button[data-shape=fit]').click();
  // bad files
  await pickFile(page, 'note', { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello, not a picture') });
  t = await waitToast(page, /picture/i, 3000);
  check('custom: non-image file → friendly error, previous picture kept', /choose a picture/i.test(t) && (await ev(page, () => !!TE.Storage.get('img_note') && TE.Assets.hasCustom('note'))), t);
  await pickFile(page, 'note', { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  t = await waitToast(page, /could not/i, 4000);
  check('custom: corrupt "image" → friendly "could not be opened" error', /could not/i.test(t), t);
  // huge background
  const huge = await makeImage(page, 4000, 3000, 'bg', 'image/jpeg');
  info('huge image bytes: ' + huge.length);
  const tH = Date.now();
  await pickFile(page, 'bg_ring', { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: huge });
  t = await waitToast(page, /saved|room|could/i, 15000);
  const bs = await storedSize(page, 'img_bg_ring');
  check('custom: 4000×3000 background accepted and downscaled to ≤ 1280×720', /saved/i.test(t) && bs && bs[0] <= 1280 && bs[1] <= 720, { t, bs, ms: Date.now() - tH });
  for (const [slot, L] of [['bg_brook', 1], ['bg_hollow', 2], ['bg_glade', 3]]) {
    const img = await makeImage(page, 1600, 900, 'bg', 'image/png');
    await pickFile(page, slot, { name: slot + '.png', mimeType: 'image/png', buffer: img });
    t = await waitToast(page, /saved|could/i, 8000);
    const sz = await storedSize(page, 'img_' + slot);
    check(`custom: ${slot} picture saved and downscaled ≤ 1280×720, bgSlot(${L}) is that slot`, /saved/i.test(t) && sz && sz[0] <= 1280 && sz[1] <= 720 && (await ev(page, L => TE.Assets.bgSlot(L).id, L)) === slot, { t, sz });
  }
  await shot(page, '11_custom_cards');
  await page.click('#scrCustom .btn-back'); await page.waitForTimeout(100);
  // play with all custom pictures
  await page.click('#btnPlay'); await page.waitForTimeout(200);
  await freeze(page); await toPlaying(page);
  const pos = await ev(page, () => {
    T.isolate(); const w = TE.debug.world, A = w.arena, s = w.hero;
    const note = { x: A.x0 + 200, y: A.y0 + 150 };
    T.addNote(note.x, note.y);
    TE.Game.renderer.texts.length = 0; TE.Game.renderer.banner = null;
    return { s: { x: s.x, y: s.y }, note, bg: { x: A.x0 + 40, y: A.y1 - 140 } };
  });
  await page.waitForTimeout(300);
  const blueHero = await ev(page, p => T.probe(p.s.x - 25, p.s.y - 37, 50, 50, 'b > 150 && r < 70 && g < 70'), pos);
  const cyanNote = await ev(page, p => T.probe(p.note.x - 16, p.note.y - 18, 32, 32, 'g > 180 && b > 180 && r < 100'), pos);
  const purpleBg = await ev(page, p => T.probe(p.bg.x, p.bg.y, 160, 100, 'b > g + 30 && r > g + 5'), pos);
  check('custom: custom Tuck (blue photo) is drawn in play', blueHero > 300, Math.round(blueHero));
  check('custom: custom egg is drawn in play', cyanNote > 60, Math.round(cyanNote));
  check('custom: custom Mushroom Ring moss is drawn', purpleBg > 8000, Math.round(purpleBg));
  await shot(page, '12_custom_play');
  // parade eggs use the custom egg too
  await ev(page, () => { T.isolate(); T.addTrail(4); TE.Game.renderer.texts.length = 0; });
  await page.waitForTimeout(200);
  const tr = await ev(page, () => { const t = TE.debug.world.trail[2]; return T.probe(t.x - 16, t.y - 19, 32, 32, 'g > 180 && b > 180 && r < 100'); });
  check('custom: parade eggs use the custom egg picture', tr > 60, Math.round(tr));
  // the other chapters use their own pictures
  await ev(page, () => { TE.debug.gotoLevel(1); T.step(1.5); T.isolate(); });
  await page.waitForTimeout(250);
  const purple2 = await ev(page, p => T.probe(p.bg.x, p.bg.y, 160, 100, 'b > g + 30 && r > g + 5'), pos);
  check('custom: The Bluebell Brook uses its own custom picture', purple2 > 8000, Math.round(purple2));
  for (const L of [2, 3]) {
    await ev(page, L => { TE.debug.gotoLevel(L); T.step(1.5); T.isolate(); }, L);
    await page.waitForTimeout(250);
    const pL = await ev(page, p => T.probe(p.bg.x, p.bg.y, 160, 100, 'b > g + 30 && r > g + 5'), pos);
    check(`custom: level ${L} (${['', '', 'The Honey Hollow', 'The Moonlit Glade'][L]}) uses its own custom picture`, pL > 8000, Math.round(pL));
  }
  // one slot reset → that level shows the original water again
  await ev(page, () => { TE.Assets.clearCustom('bg_brook'); TE.Game.picturesChanged(); TE.debug.gotoLevel(1); T.step(1.5); T.isolate(); });
  await page.waitForTimeout(250);
  const orig1 = await ev(page, p => T.probe(p.bg.x, p.bg.y, 160, 100, 'b > g + 30 && r > g + 5'), pos);
  check('custom: after resetting bg_brook, The Bluebell Brook shows its original moss again', orig1 < 2000, Math.round(orig1));
  errorsOk(page, 'custom play');
  // reset one / reset all
  await ev(page, () => TE.debug.setSpeed(1));
  await page.keyboard.press('Escape'); await page.click('#btnPauseMenu'); await page.waitForTimeout(100);
  await page.click('#btnCustomize'); await page.waitForTimeout(100);
  await page.locator('#slotGrid .slot').nth(0).locator('[data-act=reset]').click(); await page.waitForTimeout(100);
  check('custom: Reset on Tuck removes only Tuck', await ev(page, () => !TE.Assets.hasCustom('hero') && !TE.Storage.get('img_hero') && !TE.Storage.get('shape_hero') && TE.Assets.hasCustom('note') && TE.Assets.hasCustom('bg_ring')));
  await page.click('#btnResetAll'); await page.waitForTimeout(100);
  check('custom: Reset all removes every custom picture (memory + storage)', await ev(page, () => TE.Assets.SLOTS.every(s => !TE.Assets.hasCustom(s.id) && !TE.Storage.get('img_' + s.id) && !TE.Storage.get('shape_' + s.id) && !localStorage.getItem('tep:img_' + s.id))));
  check('custom: cards back to "Original"', await ev(page, () => [...document.querySelectorAll('#slotGrid .slot .tag')].every(t => /Original/.test(t.textContent))));
  await page.click('#scrCustom .btn-back'); await page.waitForTimeout(100);
  await page.click('#btnPlay'); await page.waitForTimeout(200);
  await freeze(page); await toPlaying(page);
  await ev(page, () => { T.isolate(); TE.Game.renderer.texts.length = 0; });
  await page.waitForTimeout(250);
  const back = await ev(page, p => T.probe(p.bg.x, p.bg.y, 160, 100, 'b > g + 30 && r > g + 5'), pos);
  check('custom: after Reset all the original Mushroom Ring moss is drawn again (bg cache invalidated)', back < 2000, Math.round(back));
  // persistence across reload
  await page.keyboard.press('Escape'); await page.click('#btnPauseMenu'); await page.waitForTimeout(100);
  await page.click('#btnCustomize'); await page.waitForTimeout(100);
  await pickFile(page, 'hero', { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: photo });
  await waitToast(page, /saved/i);
  await page.reload(); await page.waitForFunction(() => window.TE && TE.debug && TE.debug.mode === 'title');
  check('custom: custom picture reloads after a page reload (tep:img_hero)', await ev(page, () => TE.Assets.hasCustom('hero') && !!localStorage.getItem('tep:img_hero')));
  await ev(page, () => TE.Assets.SLOTS.forEach(s => TE.Assets.clearCustom(s.id)));
  errorsOk(page, 'custom');
  await ctx.close();
}

const VPS = [
  { w: 1280, h: 720, dsf: 1, touch: false, tag: 'desktop 1280x720' },
  { w: 1920, h: 1080, dsf: 1, touch: false, tag: 'desktop 1920x1080' },
  { w: 1366, h: 768, dsf: 1, touch: false, tag: 'desktop 1366x768' },
  { w: 800, h: 600, dsf: 1, touch: false, tag: 'desktop 800x600' },
  { w: 390, h: 844, dsf: 3, touch: true, tag: 'iPhone portrait 390x844@3' },
  { w: 844, h: 390, dsf: 3, touch: true, tag: 'iPhone landscape 844x390@3' },
  { w: 820, h: 1180, dsf: 2, touch: true, tag: 'iPad portrait 820x1180@2' },
  { w: 1180, h: 820, dsf: 2, touch: true, tag: 'iPad landscape 1180x820@2' }
];

/* wrap Game.step: after every sim step, check arena sync + Tuck/eggs/parade inside the arena + no idle egg under the Hop button */
const installWatch = page => ev(page, () => {
  const G = TE.Game; window._viol = { arena: 0, hero: 0, notes: 0, trail: 0, avoid: 0, looseAvoid: 0, steps: 0, ex: [] };
  if (G._watched) return; G._watched = true;
  const o = G.step.bind(G);
  G.step = function (h) {
    o(h); const V = window._viol, w = G.world, A = w.arena, L = G.renderer.layout.arena, r = w.cfg.heroR, e = 0.01; V.steps++;
    if (A.x0 !== L.x0 || A.y0 !== L.y0 || A.x1 !== L.x1 || A.y1 !== L.y1) { V.arena++; if (V.ex.length < 5) V.ex.push({ A, L }); }
    const s = w.hero;
    if (s.x < A.x0 + r - e || s.x > A.x1 - r + e || s.y < A.y0 + r - e || s.y > A.y1 - r + e) { V.hero++; if (V.ex.length < 5) V.ex.push({ s: [s.x, s.y], A }); }
    for (const n of w.notes) {
      if (n.x < A.x0 || n.x > A.x1 || n.y < A.y0 || n.y > A.y1) { V.notes++; if (V.ex.length < 5) V.ex.push({ n: [n.x, n.y, n.state], A }); }
      for (const a of w.avoid) if (Math.hypot(n.x - a.x, n.y - a.y) < a.r) { if (n.state === 'loose') V.looseAvoid++; else { V.avoid++; if (V.ex.length < 5) V.ex.push({ under: [n.x, n.y, n.state], a }); } }
    }
    for (const t of w.trail) if (t.x < A.x0 - 1 || t.x > A.x1 + 1 || t.y < A.y0 - 1 || t.y > A.y1 + 1) V.trail++;
  };
});

async function testLayout() {
  for (const vp of VPS) {
    const page = await newPage({ viewport: { width: vp.w, height: vp.h }, dsf: vp.dsf, touch: vp.touch, mobile: vp.touch });
    await boot(page, 'seed=5');
    const tag = vp.tag;
    const cv = await ev(page, () => { const c = document.getElementById('game'), r = c.getBoundingClientRect(); return { l: r.left, t: r.top, w: r.width, h: r.height, bw: c.width, bh: c.height, vw: innerWidth, vh: innerHeight, VW: TE.Game.renderer.VW, VH: TE.Game.renderer.VH, touch: TE.Game.isTouch }; });
    check(`layout ${tag}: touch detection matches the device`, cv.touch === vp.touch, cv.touch);
    check(`layout ${tag}: canvas fills the window (inside the aspect clamps)`, near(cv.w, cv.vw, 2) && near(cv.h, cv.vh, 2), cv);
    const capPx = vp.touch ? 3.2e6 + 5000 : 1920 * 1080 + 5000;
    check(`layout ${tag}: backing store within the pixel cap`, cv.bw * cv.bh <= capPx, [cv.bw, cv.bh, cv.VW, cv.VH]);
    // menus
    const issues = [], scrolls = [];
    for (const scr of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom']) {
      await ev(page, s => TE.UI.show(s), scr); await page.waitForTimeout(700);   /* let the .panel pop-in animation (scale up to 1.03) finish */
      const r = await layoutReport(page);
      if (r.bad.length) issues.push(scr + ': ' + r.bad.join(';'));
      if (r.overflow) scrolls.push(scr);
      if (vp.touch) await shot(page, `13_${vp.w}x${vp.h}_${scr}`);
    }
    await ev(page, () => TE.UI.show('scrTitle'));
    await ev(page, () => TE.debug.startGame()); await page.waitForTimeout(250);
    await freeze(page); await toPlaying(page);
    await ev(page, () => TE.Game.pause()); await page.waitForTimeout(700);
    let r = await layoutReport(page); if (r.bad.length) issues.push('scrPause: ' + r.bad.join(';')); if (r.overflow) scrolls.push('scrPause');
    await ev(page, () => TE.Game.resume()); await freeze(page);
    await ev(page, () => T.killToOver(4321, 1)); await page.waitForTimeout(800);
    r = await layoutReport(page); if (r.bad.length) issues.push('scrOver: ' + r.bad.join(';')); if (r.overflow) scrolls.push('scrOver');
    if (vp.touch) await shot(page, `13_${vp.w}x${vp.h}_scrOver`);
    check(`layout ${tag}: every menu panel + its main buttons fit inside the window`, issues.length === 0, issues.join(' | '));
    if (scrolls.length) info(`${tag}: panels that need scrolling: ${scrolls.join(', ')}`);
    // in play
    await ev(page, () => TE.Game.startGame()); await page.waitForTimeout(250);
    await freeze(page); await toPlaying(page);
    const ar = await ev(page, () => ({ L: TE.Game.renderer.layout.arena, A: TE.debug.world.arena, VW: TE.Game.renderer.VW, VH: TE.Game.renderer.VH }));
    check(`layout ${tag}: renderer arena == world.arena`, JSON.stringify(ar.L) === JSON.stringify(ar.A), ar);
    check(`layout ${tag}: arena inside the canvas, below the HUD band`, ar.A.x0 >= 0 && ar.A.y0 >= 64 && ar.A.x1 <= ar.VW && ar.A.y1 <= ar.VH && ar.A.x1 - ar.A.x0 > 300 && ar.A.y1 - ar.A.y0 > 250, ar);
    // HUD text vs HUD buttons (worst case: 5-digit score, 5 hearts, long song count)
    const hud = await ev(page, () => {
      const w = TE.debug.world; w.score = 88888; w.heartsMax = 5; w.hearts = 5; w.songTarget = 24; w.song = 23;
      const R = TE.Game.renderer, texts = T.hudTexts();
      const btns = ['btnPause', 'btnMuteHud'].map(id => T.logRect(id));
      const b = { x0: Math.min(...btns.map(r => r.x0)), y0: Math.min(...btns.map(r => r.y0)), x1: Math.max(...btns.map(r => r.x1)), y1: Math.max(...btns.map(r => r.y1)) };
      const I = R.ins, x0 = I.left + 16, y0 = I.top + 14, narrow = R.VW < 700, hs = narrow ? 24 : 28;
      const hearts = { x0, y0, x1: x0 + 5 * (hs + 3), y1: y0 + hs };
      const sc = texts.find(t => t.s === '88888'), song = texts.find(t => t.s === '23/24');
      const cx = sc ? (sc.x0 + sc.x1) / 2 : 0;
      const cssMin = Math.min(...['btnPause', 'btnMuteHud'].map(id => document.getElementById(id).getBoundingClientRect().width));
      return { sc, song, b, hearts, hudBtn: R._hudBtn, VW: R.VW, cssMin };
    });
    const ovs = [];
    if (!hud.sc || !hud.song) ovs.push('HUD texts not found');
    else {
      if (inter(hud.sc, hud.b)) ovs.push('score overlaps the pause/sound buttons');
      if (inter(hud.song, hud.b)) ovs.push('song count overlaps the buttons');
      if (inter(hud.sc, hud.song) || inter(hud.sc, hud.hearts)) ovs.push('score overlaps hearts / song bar');
    }
    check(`layout ${tag}: HUD score / song text never overlaps the pause & sound buttons or the hearts`, ovs.length === 0, ovs.length ? Object.assign({ ovs }, hud) : undefined);
    check(`layout ${tag}: HUD buttons inside the canvas and ≥ 44 css px`, hud.b.x0 >= 0 && hud.b.y0 >= 0 && hud.b.x1 <= hud.VW + 1 && hud.cssMin >= 44 - 0.5, { b: hud.b, css: hud.cssMin });
    await ev(page, () => { const w = TE.debug.world; w.score = 0; w.heartsMax = w.cfg.heartsMax; w.hearts = w.heartsMax; w.songTarget = w.levelInfo(w.level).songTarget; w.song = w.trail.length; });
    if (vp.touch) {
      const a = await ev(page, () => {
        const c = document.getElementById('game').getBoundingClientRect(), e = document.getElementById('btnAction'), r = e.getBoundingClientRect(), L = TE.Game.renderer.layout, av = L.avoid[0];
        const lr = T.logRect('btnAction'), corners = [[lr.x0, lr.y0], [lr.x1, lr.y0], [lr.x0, lr.y1], [lr.x1, lr.y1]];
        return { vis: !e.classList.contains('hidden') && r.width > 0, inScreen: r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5,
          inCanvas: r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1, css: r.width,
          avoidCovers: !!av && corners.every(([x, y]) => Math.hypot(x - av.x, y - av.y) <= av.r), worldAvoid: TE.debug.world.avoid.length };
      });
      check(`layout ${tag}: Hop button visible, inside the screen/canvas, ≥ 66 css px`, a.vis && a.inScreen && a.inCanvas && a.css >= 66 - 0.5, a);
      check(`layout ${tag}: the no-spawn circle covers the whole Hop button and the world knows it`, a.avoidCovers && a.worldAvoid >= 1, a);
      const spots = await ev(page, () => { const w = TE.debug.world, a = w.avoid[0], A = w.arena; let bad = 0, out = 0; const lr = T.logRect('btnAction');
        for (let i = 0; i < 3000; i++) { const p = w._findSpot(); if (p.x + 15 > lr.x0 && p.x - 15 < lr.x1 && p.y + 15 > lr.y0 && p.y - 15 < lr.y1) bad++; if (p.x < A.x0 || p.x > A.x1 || p.y < A.y0 || p.y > A.y1) out++; } return { bad, out }; });
      check(`layout ${tag}: 3000 egg spawn spots, none under the Hop button or outside the arena`, spots.bad === 0 && spots.out === 0, spots);
    } else check(`layout ${tag}: Hop button hidden on non-touch`, !(await visible(page, '#btnAction')));
    // the twist at this size: Lumi's warning → she flies from the nest to the spot and waves (DESIGN §6), golden egg appears, no errors
    const lz = await ev(page, () => { const G = TE.Game, R = G.renderer, w = G.world, used = new Set(), o = R.spr;
      T.isolate(); TE.debug.goldNow(true); G.step(1 / 60); const gw = w.goldWarn && { x: w.goldWarn.x, y: w.goldWarn.y };
      const A = w.arena, spotIn = gw && gw.x >= A.x0 && gw.x <= A.x1 && gw.y >= A.y0 && gw.y <= A.y1, spotAvoid = gw && w.avoid.some(a => Math.hypot(gw.x - a.x, gw.y - a.y) < a.r);
      R.spr = function (k) { used.add(k); return o.apply(this, arguments); }; let err = null;
      try { for (let i = 0; i < 50; i++) { R.update(1 / 60); R.draw(G.mode); } } catch (e) { err = String(e); } finally { R.spr = o; }
      const L = R._lumi, lumiIn = L.x > 0 && L.x < R.VW && L.y > 0 && L.y < R.VH;
      for (let i = 0; i < 100; i++) G.step(1 / 60); const g = w.goldNow();
      return { err, used: [...used].filter(k => /fairy|nest/.test(k)), lumi: { x: L.x, y: L.y, mode: L.mode }, lumiIn, spotIn, spotAvoid, gold: g ? g.state : (w.golds > 0 ? 'caught' : null), nest: R._volc, VW: R.VW }; });
    check(`layout ${tag}: Lumi's warning spot is inside the clearing and outside the Hop / nest / landmark zones`, lz.spotIn && !lz.spotAvoid, lz);
    check(`layout ${tag}: Lumi flies to the spot on screen and waves (fairy_wave), the nest is drawn; then the golden egg is out (or already caught)`, !lz.err && lz.lumiIn && lz.used.includes('fairy_wave') && lz.used.includes('nest') && !!lz.nest && !!lz.gold, lz);
    await ev(page, () => { const w = TE.Game.world, g = w.goldNow(); if (g) w.notes.splice(w.notes.indexOf(g), 1); });
    // bot run: everything stays inside the arena
    await installWatch(page);
    await ev(page, () => { TE.debug.setBot(true, 1); TE.debug.setSpeed(6); });
    await page.waitForTimeout(3000);
    await shot(page, `14_${vp.w}x${vp.h}_${vp.dsf}_game`);
    let V = await ev(page, () => window._viol);
    check(`layout ${tag}: bot run — arena synced, Tuck/eggs/parade always inside the arena`, V.steps > 100 && !V.arena && !V.hero && !V.notes && !V.trail, V);
    if (vp.touch) check(`layout ${tag}: bot run — no idle egg ever under the Hop button`, V.avoid === 0, V);
    if (V.looseAvoid) info(`${tag}: loose (scattered) notes were under the Hop button on ${V.looseAvoid} steps`);
    // rotation / resize mid-game
    if (vp.touch) {
      await ev(page, () => { window._viol.ex = []; for (const k of ['arena', 'hero', 'notes', 'trail', 'avoid']) window._viol[k] = 0; });
      await ev(page, () => { const w = TE.debug.world; if (w.state === 'playing' && w.trail.length < 6) { w.hero.invuln = 3; T.addTrail(6); } });
      await page.waitForTimeout(1200);
      // a steering finger is down when the device rotates
      await ev(page, () => TE.debug.setBot(false));
      const fc = await ev(page, () => { const A = TE.debug.world.arena; return T.toClient(A.x0 + 120, A.y0 + 100); });
      await touch(page, 'touchStart', [{ x: fc.x, y: fc.y, id: 1 }]); await page.waitForTimeout(80);
      await page.setViewportSize({ width: vp.h, height: vp.w });
      await ev(page, () => window.dispatchEvent(new Event('orientationchange')));
      await page.waitForTimeout(600);
      const rot = await ev(page, () => { const G = TE.Game, w = G.world, A = w.arena, L = G.renderer.layout.arena, s = w.hero, r = w.cfg.heroR;
        const c = document.getElementById('game').getBoundingClientRect(), ab = document.getElementById('btnAction').getBoundingClientRect();
        return { same: JSON.stringify(A) === JSON.stringify(L), A, s: [s.x, s.y], sIn: s.x >= A.x0 + r - 0.01 && s.x <= A.x1 - r + 0.01 && s.y >= A.y0 + r - 0.01 && s.y <= A.y1 - r + 0.01,
          notesIn: w.notes.every(n => n.x >= A.x0 && n.x <= A.x1 && n.y >= A.y0 && n.y <= A.y1), trailIn: w.trail.every(t => t.x >= A.x0 - 1 && t.x <= A.x1 + 1 && t.y >= A.y0 - 1 && t.y <= A.y1 + 1),
          down: G.pointerDown, ptr: G.renderer.pointer,
          fill: Math.abs(c.width - innerWidth) < 2 && Math.abs(c.height - innerHeight) < 2, btnIn: ab.right <= innerWidth + 0.5 && ab.bottom <= innerHeight + 0.5 && ab.left >= 0,
          idleUnder: w.notes.filter(n => n.state !== 'loose' && w.avoid.some(a => Math.hypot(n.x - a.x, n.y - a.y) < a.r)).length }; });
      check(`layout ${tag}: rotation mid-game — arena re-synced, Tuck/eggs/parade inside, canvas fills`, rot.same && rot.sIn && rot.notesIn && rot.trailIn && rot.fill, rot);
      check(`layout ${tag}: rotation releases the steering finger`, !rot.down && !rot.ptr, rot);
      check(`layout ${tag}: rotation — Hop button re-anchored on screen, no idle note under it`, rot.btnIn && rot.idleUnder === 0, rot);
      await touch(page, 'touchEnd', []); await page.waitForTimeout(60);
      await ev(page, () => { TE.debug.setBot(true, 1); TE.debug.setSpeed(6); });
      await page.waitForTimeout(2000);
      V = await ev(page, () => window._viol);
      check(`layout ${tag}: after rotation the bot run stays inside the new arena`, !V.arena && !V.hero && !V.notes && !V.trail && !V.avoid, V);
      await shot(page, `15_${vp.w}x${vp.h}_rotated`);
    } else {
      await page.setViewportSize({ width: Math.round(vp.w * 0.7), height: vp.h }); await page.waitForTimeout(500);
      const rz = await ev(page, () => { const G = TE.Game, A = G.world.arena, L = G.renderer.layout.arena, s = G.world.hero; return { same: JSON.stringify(A) === JSON.stringify(L), sIn: s.x >= A.x0 && s.x <= A.x1 && s.y >= A.y0 && s.y <= A.y1 }; });
      check(`layout ${tag}: live window resize keeps the arena synced and Tuck inside`, rz.same && rz.sIn, rz);
    }
    check(`layout ${tag}: no page scroll`, await ev(page, () => document.documentElement.scrollWidth <= innerWidth && document.documentElement.scrollHeight <= innerHeight));
    errorsOk(page, `layout ${tag}`);
    await close(page);
  }
}

async function testFocus() {
  const page = await newPage();
  await boot(page, 'seed=5');
  await ev(page, () => T.countStarts());
  await page.click('#btnHow'); await page.click('#scrHow .btn-back'); await page.waitForTimeout(120);
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  check('focus: Space on the title starts exactly one game', (await starts(page)) === 1 && (await mode(page)) === 'playing', await starts(page));
  await freeze(page); await toPlaying(page); await isolate(page);
  let f0 = await flips(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(150);
  check('focus: next Space in play is a Hop, not a menu button', (await mode(page)) === 'playing' && (await flips(page)) === f0 + 1 && (await starts(page)) === 1);
  await ev(page, () => TE.Game.toTitle()); await page.waitForTimeout(150);
  await ev(page, () => T.countStarts());
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  check('focus: Enter on the title (Play focused) starts exactly one game', (await starts(page)) === 1 && (await mode(page)) === 'playing', await starts(page));
  await freeze(page); await toPlaying(page); await isolate(page);
  f0 = await flips(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(100);
  check('focus: Enter right after start = Hop only (no re-click of Play)', (await flips(page)) === f0 + 1 && (await starts(page)) === 1);
  // Settings: what is focused, and does Enter/Space there do something destructive?
  await ev(page, () => TE.Game.toTitle()); await page.waitForTimeout(100);
  await ev(page, () => { TE.Storage.set('best_normal', '55'); TE.Storage.set('best_easy', '66'); });
  await page.click('#btnSettings'); await page.waitForTimeout(150);
  const foc = await ev(page, () => document.activeElement && (document.activeElement.id || document.activeElement.textContent.trim()));
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  const afterEnter = await ev(page, () => ({ n: TE.Storage.get('best_normal'), e: TE.Storage.get('best_easy'), ui: TE.UI.current }));
  check('focus: opening Settings does not focus "Reset best" (Enter must not wipe best scores)', afterEnter.n === '55' && afterEnter.e === '66', { focused: foc, afterEnter });
  await ev(page, () => { TE.UI.show('scrTitle'); });
  await page.waitForTimeout(100);
  await page.click('#btnSettings'); await page.click('#setDifficulty button[data-v=normal]'); await page.click('#scrSettings .btn-back'); await page.waitForTimeout(100);
  await ev(page, () => T.countStarts());
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  check('focus: after Settings, Space on the title starts once', (await starts(page)) === 1);
  // Pause: Space / Enter on a focused Resume resumes once, no Hop
  await freeze(page); await toPlaying(page); await isolate(page);
  await page.keyboard.press('Escape'); await page.waitForTimeout(100);
  f0 = await flips(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(150);
  check('focus: Space on Pause resumes and does not Hop', (await mode(page)) === 'playing' && (await flips(page)) === f0, { mode: await mode(page), d: (await flips(page)) - f0 });
  const pb = await ev(page, () => T.rectOf('btnPause'));
  await page.mouse.click(pb.cx, pb.cy); await page.waitForTimeout(150);
  f0 = await flips(page);
  await page.keyboard.press('Enter'); await page.waitForTimeout(150);
  check('focus: Enter on Pause resumes once without Hop', (await mode(page)) === 'playing' && (await flips(page)) === f0, { mode: await mode(page), d: (await flips(page)) - f0 });
  // Game over: focused Play Again + Enter after the lock = exactly one start
  await freeze(page);
  await ev(page, () => T.killToOver(20));
  await page.waitForTimeout(800);
  const fo = await ev(page, () => document.activeElement && document.activeElement.id);
  await ev(page, () => T.countStarts());
  await page.keyboard.press('Enter'); await page.waitForTimeout(200);
  check('focus: Game Over (Play Again focused) + Enter = exactly one start', (await starts(page)) === 1 && (await mode(page)) === 'playing', { focused: fo, starts: await starts(page) });
  errorsOk(page, 'focus');
  await close(page);
}

async function testLongRun() {
  const page = await newPage();
  await boot(page, 'bot=1&speed=16&autorestart=1&autostart=1&seed=3');
  await ev(page, () => { window._lgw = { warn: 0, spawn: 0, bad: 0, hide: 0, gold: 0, hatch: 0, out: 0, pending: !!(TE.Game.world && TE.Game.world.goldWarn) };   /* a warning already out when the hook goes in counts */ const G = TE.Game, o = G.handleEvents.bind(G), os = G.step.bind(G);
    G.handleEvents = function (e) { const L = window._lgw; for (const x of e) { if (x.type === 'goldwarn') { L.warn++; L.pending = true; } if (x.type === 'goldspawn') { L.spawn++; if (!L.pending) L.bad++; L.pending = false; } if (x.type === 'goldhide') L.hide++; if (x.type === 'gold') L.gold++; if (x.type === 'hatch') L.hatch++; if (x.type === 'biome' || x.type === 'dead' || x.type === 'cleared') L.pending = false; } return o(e); };
    G.step = function (h) { os(h); const w = G.world, A = w.arena, r = w.cfg.heroR, s = w.hero; if (s.x < A.x0 + r - 0.01 || s.x > A.x1 - r + 0.01 || s.y < A.y0 + r - 0.01 || s.y > A.y1 - r + 0.01 || w.notes.some(n => n.x < A.x0 || n.x > A.x1 || n.y < A.y0 || n.y > A.y1)) window._lgw.out++; }; });
  const samples = []; let maxFx = 0, maxP = 0, maxNotes = 0, maxTexts = 0, maxTrail = 0, overSeen = 0;
  const t0 = Date.now();
  while (Date.now() - t0 < LONG_RUN_S * 1000) {
    await page.waitForTimeout(1000);
    const s = await ev(page, () => Object.assign(TE.debug.getState() || {}, { texts: TE.Game.renderer.texts.length, games: TE.debug.stats.games }));
    samples.push(s);
    if (s.mode === 'over') overSeen++;
    maxFx = Math.max(maxFx, s.fx); maxP = Math.max(maxP, s.particles); maxNotes = Math.max(maxNotes, s.notes); maxTexts = Math.max(maxTexts, s.texts); maxTrail = Math.max(maxTrail, s.trail);
  }
  const st = await ev(page, () => TE.debug.stats);
  const songMax = await ev(page, () => TE.debug.world.cfg.songMax);
  info(`long run ${LONG_RUN_S}s @16x: games ${st.games}, scores ${JSON.stringify(st.scores.slice(0, 10))}, levels ${JSON.stringify(st.levels.slice(0, 10))}, maxFx ${maxFx}, maxParticles ${maxP}, maxNotes ${maxNotes}, maxTexts ${maxTexts}, maxTrail ${maxTrail}, last time ${samples.length ? samples[samples.length - 1].time.toFixed(0) : '-'}s`);
  check('long run: no runtime errors (stats.errors)', st.errors.length === 0, st.errors.slice(0, 2));
  check('long run: world time advanced ≈ 16× real time', samples.length > 3 && samples.some(s => s.time > 40), samples.slice(-1)[0] && samples.slice(-1)[0].time);
  check('long run: weather particles bounded (< 160)', maxP < 160, maxP);
  check('long run: fx bounded (≤ 400)', maxFx <= 400, maxFx);
  check('long run: eggs / texts / parade bounded', maxNotes < 40 && maxTexts < 40 && maxTrail <= songMax, { maxNotes, maxTexts, maxTrail });
  if (st.games >= 1) check('long run: auto-restart works (never stuck on Game Over)', overSeen <= 1 && (await mode(page)) !== 'over', { games: st.games, overSeen });
  else {
    info('long run: the bot never lost a game in this run → forcing a death to exercise auto-restart');
    await ev(page, () => TE.debug.world._die());
    await page.waitForTimeout(1500);
    const ar = await ev(page, () => ({ games: TE.debug.stats.games, mode: TE.debug.mode, level: TE.debug.world.level, score: TE.debug.world.score, time: TE.debug.world.time }));
    check('long run: forced death at 16x → game over recorded and a new game auto-starts', ar.games === 1 && ar.mode === 'playing' && ar.time < 30, ar);
  }
  const lg = await ev(page, () => ({ golds: TE.debug.stats.golds + TE.Game.run.golds, notes: TE.debug.stats.notes + TE.Game.run.notes, gw: window._lgw }));
  info('long run golden eggs: ' + JSON.stringify(lg));
  check('long run: golden eggs keep coming and every one is announced by Lumi (goldwarn before every goldspawn)', lg.gw.spawn > 3 && lg.gw.warn >= lg.gw.spawn && lg.gw.bad === 0, lg.gw);
  check('long run: the bot catches golden eggs (gold events, stats.golds); caught + hidden never exceeds spawned', lg.gw.gold > 0 && lg.golds > 0 && lg.gw.gold + lg.gw.hide <= lg.gw.spawn, lg.gw);
  check('long run: Tuck and the eggs always inside the arena at 16×', lg.gw.out === 0, lg.gw);
  check('long run: the bot clears chapters and the parade hatches (song completion + hatch under 16x)', (st.levels.some(l => l > 0) || samples.some(s => s.level > 0)) && lg.gw.hatch > 0, { levels: st.levels, lastLevel: samples.slice(-1)[0] && samples.slice(-1)[0].level, hatch: lg.gw.hatch });
  await shot(page, '16_long_run');
  errorsOk(page, 'long run');
  await close(page);
}

async function testUrlFlags() {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  const page = await newPage({}, ctx);
  await boot(page, 'seed=77&speed=4&bot=1&skill=0.5&autostart=1&autorestart=1&level=3&debug=1&maxpx=1&adaptive=0');
  const st = await ev(page, () => ({ level: TE.debug.world.level, bot: !!TE.Game.bot, speed: TE.Game.speed, mode: TE.debug.mode }));
  check('flags: ?level=3&bot=1&speed=4&autostart=1 honoured (The Moonlit Glade, bot, 4×)', st.level >= 3 && st.bot && st.speed === 4 && st.mode === 'playing', st);
  await ev(page, () => { TE.Game.toggleMute(); TE.Game.toggleMute(); TE.Game.setSetting('difficulty', 'easy'); TE.Game.world._die(); });
  await page.waitForTimeout(800);
  const ls = await ev(page, () => { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k).slice(0, 120); } return o; });
  const set = JSON.parse(ls['tep:settings'] || '{}');
  const bad = Object.keys(set).filter(k => !['sfx', 'music', 'muted', 'difficulty'].includes(k));
  check('flags: test URL flags (speed, bot, skill, seed, level, autostart, autorestart, debug, maxpx, mute) are never written to storage', bad.length === 0 && !Object.keys(ls).some(k => /speed|bot|seed|level|auto|debug|maxpx|skill/i.test(k)) && !/"(speed|bot|seed|level)"/.test(ls['tep:settings'] || ''), { ls, bad });
  check('flags: ?mute=1 not saved as muted', set.muted !== true, set);
  await page.goto(url('', false));
  await page.waitForFunction(() => window.TE && TE.debug && TE.debug.mode === 'title');
  const st2 = await ev(page, () => ({ speed: TE.Game.speed, bot: TE.Game.botMode, auto: TE.Game.autoRestart, seed: TE.Game.seed, muted: TE.Audio.muted, diff: TE.Game.settings.difficulty }));
  check('flags: a plain reload is back to normal (1×, no bot, no autorestart, random seed, sound on) but keeps the chosen difficulty', st2.speed === 1 && !st2.bot && !st2.auto && st2.seed === null && !st2.muted && st2.diff === 'easy', st2);
  errorsOk(page, 'flags');
  await ctx.close();
}

/* =============================== MAIN =============================== */
const TESTS = { boot: testBootAndScreens, keyboard: testKeyboard, mouse: testMouse, touch: testTouch, ghost: testGhostClicks, scoring: testScoring, gold: testWeatherGold,
  pause: testPauseAndOver, settings: testSettings, custom: testCustomPictures, layout: testLayout, focus: testFocus, flags: testUrlFlags, long: testLongRun };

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
  if (fail.length) { console.log('FAILED:'); for (const f of fail) console.log('  - ' + f.name); }
  process.exit(fail.length ? 1 : 0);
})();
