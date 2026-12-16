// Functional QA suite for Mango's Firefly Match (report-only: it never edits game/).
// Usage: node tests/e2e/functional.js [--only=name,name] [--long=60]
// Suites: static boot input rules night fireflies pause settings focus custom layout long extras
//   night     = the day→night twist: sun01 / dark / tod, sunset/night/sunrise events, moonlight bonus
//   fireflies = fireflies only at night, glimpse a face-down card (glimpse > 0, seen = true), leave on tap / at dawn
//   extras    = runs shared/daily-mobile/test_extras.js on this game (from the repo root)
// Serves game/ itself on a free port, prints PASS/FAIL per check, exits 1 on any failure.
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');

const GAME_DIR = path.join(__dirname, '..', '..');
const ROOT = path.join(GAME_DIR, 'game');
const REPO = path.join(GAME_DIR, '..', '..', '..');
const OUT = path.join(__dirname, '..', 'out', 'functional');
fs.mkdirSync(OUT, { recursive: true });
const ARGS = Object.fromEntries(process.argv.slice(2).filter(a => a.startsWith('--')).map(a => { const [k, v] = a.slice(2).split('='); return [k, v == null ? true : v]; }));
const ONLY = ARGS.only ? String(ARGS.only).split(',') : null;
const LONG_S = +(ARGS.long || 60);

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  let rel = decodeURIComponent(req.url.split('?')[0]);
  if (rel.endsWith('/')) rel += 'index.html';
  const p = path.join(ROOT, path.normalize(rel));
  if (!p.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  fs.readFile(p, (e, d) => {
    if (e) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream', 'Cache-Control': 'no-store' }); res.end(d);
  });
});

let pass = 0, fail = 0;
const failures = [];
let group = '';
function check(ok, name, extra) {
  const label = (group ? '[' + group + '] ' : '') + name;
  console.log((ok ? 'PASS ' : 'FAIL ') + label + (extra != null && extra !== '' ? '  (' + extra + ')' : ''));
  if (ok) pass++; else { fail++; failures.push(label + (extra ? ' — ' + extra : '')); }
  return ok;
}
const info = s => console.log('INFO ' + (group ? '[' + group + '] ' : '') + s);
const sleep = ms => new Promise(r => setTimeout(r, ms));

// In-page helpers (MFM is read lazily, so this can be an init script)
const HELPERS = () => {
  window.__T = {
    pt(lx, ly) {
      const R = MFM.Game.renderer, r = document.getElementById('game').getBoundingClientRect();
      return { x: r.left + (lx + R.ox) * R.cssScale, y: r.top + (ly + R.oy) * R.cssScale };
    },
    card(i) {
      const k = MFM.debug.world.cards[i]; if (!k) return null;
      const a = this.pt(k.x, k.y), b = this.pt(k.x + k.w, k.y + k.h);
      return { i, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, l: a.x, t: a.y, r: b.x, b: b.y, state: k.state, kind: k.kind, seen: k.seen, glimpse: k.glimpse };
    },
    cards() { return MFM.debug.world.cards.map((_, i) => this.card(i)); },
    // index pairs of face-down cards grouped by kind (cards with a firefly on them are skipped when possible)
    pairs() {
      const m = {};
      MFM.debug.world.cards.forEach((k, i) => { if (k.state === 'down' && k._ft === 0) (m[k.kind] = m[k.kind] || []).push(i); });
      return Object.values(m).filter(a => a.length === 2);
    },
    // two face-down cards of different kinds, both never seen (or at least one seen if wantSeen)
    missPair(wantSeen) {
      const cs = MFM.debug.world.cards;
      for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
        const A = cs[a], B = cs[b];
        if (A.state === 'down' && B.state === 'down' && A.kind !== B.kind && (wantSeen ? (A.seen || B.seen) : (!A.seen && !B.seen))) return [a, b];
      }
      return null;
    },
    rect(sel) { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; },
    ls() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; },
    // canvas HUD rects in CSS px (mirror of Renderer._hud: score pill, sun-clock pill, apple counter pill)
    hudRects() {
      const R = MFM.Game.renderer, sf = R.safe || { l: 0, t: 0 }, top = Math.max(-R.oy + sf.t, Math.min(0, -86)) + 10, left = Math.max(16, -R.ox + 16 + sf.l);
      const box = (x, y, w, h) => { const a = this.pt(x, y), b = this.pt(x + w, y + h); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
      return { score: box(left, top, 168, 44), clock: box(224, top, 380, 44), apples: box(620, top + 4, 128, 40) };
    }
  };
};

let browser, base;
async function newPage(opts = {}, url = '?mute=1&seed=7') {
  const ctx = await browser.newContext(Object.assign({ viewport: { width: 1280, height: 720 } }, opts));
  await ctx.addInitScript(HELPERS);
  const p = await ctx.newPage();
  p.errors = [];
  p.on('console', m => { if (m.type() === 'error') p.errors.push('console: ' + m.text()); });
  p.on('pageerror', e => p.errors.push('pageerror: ' + e));
  p.on('requestfailed', r => { if (!/^data:|^blob:/.test(r.url())) p.errors.push('request failed ' + r.url()); });
  p.on('response', r => { if (r.status() >= 400) p.errors.push('HTTP ' + r.status() + ' ' + r.url()); });
  if (url != null) await gotoGame(p, url);
  return p;
}
async function gotoGame(p, url) {
  await p.goto(base + url);
  await p.waitForFunction(() => window.MFM && MFM.debug && MFM.Game && MFM.Game.mode !== 'boot', null, { timeout: 15000 });
}
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const mode = p => ev(p, () => MFM.debug.mode);
const st = p => ev(p, () => { const w = MFM.debug.world; return { phase: w.phase, phaseT: w.phaseT, score: w.score, streak: w.streak, apples: w.apples, level: w.level, season: w.season, timeLeft: w.timeLeft, timeLimit: w.timeLimit, sun01: w.sun01, dark: w.dark, tod: w.tod, ff: w.fireflies.length, flips: w.stats.flips, matches: w.stats.matches, misses: w.stats.misses, brokenMisses: w.stats.brokenMisses, glimpses: w.stats.glimpses, nightMatches: w.stats.nightMatches, cursor: w.cursor, cursorOn: w.cursorOn, cols: w.cols, mode: MFM.debug.mode }; });
// world events are drained by the game every frame: record them in the page with a wrapper on drainEvents
const recordEvents = p => ev(p, () => { window.__ev = []; const w = MFM.debug.world; if (w.__rec) return; w.__rec = true; const o = w.drainEvents.bind(w); w.drainEvents = () => { const e = o(); for (const x of e) window.__ev.push(x); return e; }; });
const events = (p, type) => ev(p, t => (window.__ev || []).filter(e => !t || e.type === t), type);
const countStarts = p => ev(p, () => { window.__starts = 0; if (MFM.Game.__wrapped) return; MFM.Game.__wrapped = true; const o = MFM.Game.startGame; MFM.Game.startGame = function () { window.__starts++; return o.apply(this, arguments); }; });
const visible = (p, sel) => p.isVisible(sel);
// fast-forward the world without tainting the run (Game.speed directly, not debug.setSpeed)
async function untilPhase(p, phase, timeout = 20000) {
  await ev(p, () => { MFM.Game.speed = 6; });
  try { await p.waitForFunction(ph => MFM.debug.world.phase === ph, phase, { timeout, polling: 'raf' }); }
  finally { await ev(p, () => { MFM.Game.speed = 1; }); }
}
async function clickCard(p, i, how = 'mouse') {
  const c = await ev(p, i => __T.card(i), i);
  if (how === 'touch') await p.touchscreen.tap(c.x, c.y); else await p.mouse.click(c.x, c.y);
  return c;
}
// wait until no pair is open/being judged and no wrong pair is waiting
const settle = p => p.waitForFunction(() => { const w = MFM.debug.world; return w._open.length === 0 && !w._wrong && w.cards.every(k => k.state !== 'up' || k._fl >= 1); }, null, { timeout: 5000 }).catch(() => {});
async function matchPair(p, how) {
  await p.waitForFunction(() => __T.pairs().length > 0 || MFM.debug.world.phase !== 'playing', null, { timeout: 3000 }).catch(() => {});
  const pr = await ev(p, () => __T.pairs()[0]);
  if (!pr) return null;
  await clickCard(p, pr[0], how); await sleep(60); await clickCard(p, pr[1], how);
  await p.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state !== 'down' && MFM.debug.world.cards[i].state !== 'up'), pr, { timeout: 4000 }).catch(() => {});
  return pr;
}
async function startViaUi(p) {
  await p.click('#btnPlay');
  await p.waitForFunction(() => MFM.debug.mode === 'playing', null, { timeout: 5000 });
}
async function toOver(p) {
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000, polling: 'raf' });
}
function errCheck(p, name) { check(p.errors.length === 0, name + ': zero console errors / 404s', p.errors.slice(0, 3).join(' | ')); }

// ---------------------------------------------------------------- tests
const T = {};

// every file index.html / the manifest / the art loader refers to exists (no 404 on any device)
T.static = async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  man.icons.forEach(i => refs.push(i.src));
  const missing = refs.filter(r => !fs.existsSync(path.join(ROOT, r)));
  check(missing.length === 0, 'every file referenced by index.html + manifest exists', missing.join(', ') || refs.length + ' refs');
  check(/data-ns="MFM"/.test(html) && /data-prefix="mfm:"/.test(html), 'extras.js loaded with data-ns="MFM" data-prefix="mfm:"');
  check(/viewport-fit=cover/.test(html) && /user-scalable=no/.test(html), 'viewport meta: viewport-fit=cover, no pinch zoom');
  check(man.display === 'fullscreen' && man.start_url === './', 'web manifest: fullscreen, relative start_url');
};

T.boot = async () => {
  const p = await newPage({}, null);
  const t0 = Date.now();
  await gotoGame(p, '?mute=1&seed=7');
  await p.waitForFunction(() => MFM.debug.mode === 'title', null, { timeout: 10000 });
  check(true, 'boots to title', (Date.now() - t0) + ' ms');
  check((await p.title()) === "Mango's Firefly Match", 'document title', await p.title());
  check(await visible(p, '#scrTitle'), 'title screen visible');
  check(!(await visible(p, '#hud')), 'HUD hidden on title');
  // attract demo: a bot plays a real board behind the title
  await p.waitForFunction(() => MFM.debug.world.stats.flips >= 2, null, { timeout: 15000 }).catch(() => {});
  const demo = await ev(p, () => ({ t: MFM.debug.world.t, flips: MFM.debug.world.stats.flips, bot: !!MFM.Game.bot, diff: MFM.debug.world.difficulty }));
  check(demo.t > 1 && demo.bot && demo.flips >= 2, 'attract demo runs on the title (bot flips cards)', JSON.stringify(demo));
  // demo never touches storage / best
  check(await ev(p, () => Object.keys(__T.ls()).filter(k => /best_/.test(k)).length === 0), 'attract demo saves no best score');
  // the demo makes no sound events (title is silent apart from music)
  // menus from the title
  for (const [btn, scr] of [['#btnHow', '#scrHow'], ['#btnSettings', '#scrSettings'], ['#btnCustomize', '#scrCustom']]) {
    await p.click(btn); await sleep(250);
    check(await visible(p, scr) && !(await visible(p, '#scrTitle')), scr + ' opens');
    await p.click(scr + ' .btn-back'); await sleep(250);
    check(await visible(p, '#scrTitle') && !(await visible(p, scr)), scr + ' back button → title');
    await p.click(btn); await sleep(250);
    await p.keyboard.press('Escape'); await sleep(250);
    check(await visible(p, '#scrTitle') && !(await visible(p, scr)), scr + ' Esc → title');
  }
  const howTxt = await ev(p, () => document.getElementById('scrHow').textContent);
  check(/firefl/i.test(howTxt) && /night/i.test(howTxt) && /apple/i.test(howTxt) && !/egg|Sora|Puffle|shield|bubble/i.test(howTxt), 'How to Play explains apples, night and fireflies (no leftover dragon/egg wording)');
  const allTxt = await ev(p, () => document.body.innerText);
  check(!/Sora|Puffle|dragon|shield|bubble|\begg/i.test(allTxt), 'no leftover fork wording anywhere in the DOM', (allTxt.match(/Sora|Puffle|dragon|shield|bubble|\begg/i) || [''])[0]);
  // Esc on the bare title does nothing
  await p.keyboard.press('Escape'); await sleep(150);
  check(await visible(p, '#scrTitle') && (await mode(p)) === 'title', 'Esc on title is harmless');
  // play, pause menu + its sub settings + back
  await countStarts(p);
  await p.dblclick('#btnPlay'); await sleep(400);
  check((await ev(p, () => window.__starts)) === 1, 'double-click on Play starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  check(await visible(p, '#hud') && !(await visible(p, '#scrTitle')), 'Play starts the game and shows the HUD');
  const rib = await ev(p, () => MFM.Game.renderer.ribbon && MFM.Game.renderer.ribbon.text);
  check(/Blossom Season/.test(rib || ''), 'season ribbon "Blossom Season" on the first deal', rib);
  await p.click('#btnPause'); await sleep(250);
  check(await visible(p, '#scrPause') && (await mode(p)) === 'paused', 'HUD pause button opens Pause');
  check(!(await visible(p, '#hud')), 'HUD buttons hidden while paused');
  await p.click('#btnPauseSettings'); await sleep(250);
  check(await visible(p, '#scrSettings'), 'Pause → Settings opens');
  await p.keyboard.press('Escape'); await sleep(250);
  check(await visible(p, '#scrPause') && (await mode(p)) === 'paused', 'Settings (from pause) Esc → back to Pause, still paused');
  await p.click('#btnPauseSettings'); await sleep(250);
  await p.click('#scrSettings .btn-back'); await sleep(250);
  check(await visible(p, '#scrPause'), 'Settings (from pause) Done → Pause');
  await p.keyboard.press('Escape'); await sleep(250);
  check((await mode(p)) === 'playing' && !(await visible(p, '#scrPause')) && await visible(p, '#hud'), 'Esc on Pause resumes');
  await p.keyboard.press('KeyP'); await sleep(200);
  check((await mode(p)) === 'paused', 'P pauses');
  await p.click('#btnResume'); await sleep(200);
  check((await mode(p)) === 'playing', 'Resume button');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.click('#btnPauseMenu'); await sleep(300);
  check((await mode(p)) === 'title' && await visible(p, '#scrTitle') && !(await visible(p, '#hud')), 'Pause → Main Menu → title, HUD hidden');
  // restart from pause
  await startViaUi(p);
  await p.keyboard.press('Escape'); await sleep(200);
  await countStarts(p);
  await p.click('#btnRestart'); await sleep(300);
  const starts = await ev(p, () => window.__starts);
  check(starts === 1 && (await mode(p)) === 'playing', 'Pause → Restart starts exactly one new game', 'starts=' + starts);
  // game over panel + back
  await untilPhase(p, 'playing');
  await toOver(p); await sleep(300);
  check(await visible(p, '#scrOver'), 'Game Over panel opens');
  const ot = await ev(p, () => document.querySelector('#scrOver .over-title').textContent);
  check(/night|jungle|sleep|nap/i.test(ot), 'game-over heading fits the jungle night theme', '"' + ot + '"');
  await p.screenshot({ path: path.join(OUT, 'boot_over.png') });
  await sleep(500); await p.click('#btnOverMenu'); await sleep(300);
  check((await mode(p)) === 'title' && await visible(p, '#scrTitle'), 'Game Over → Menu → title');
  await p.screenshot({ path: path.join(OUT, 'boot_title.png') });
  errCheck(p, 'menus');
  await p.context().close();
};

T.input = async () => {
  // ---- mouse
  let p = await newPage();
  await startViaUi(p);
  // taps during deal / peek do nothing
  await p.waitForFunction(() => MFM.debug.world.phase === 'peek', null, { timeout: 15000, polling: 'raf' });
  await clickCard(p, 2); await sleep(100);
  check((await st(p)).flips === 0, 'click during the peek flips nothing');
  await untilPhase(p, 'playing');
  await sleep(300);
  let s0 = await st(p);
  await clickCard(p, 0); await sleep(200);
  let c = await ev(p, () => __T.card(0));
  check(c.state === 'up', 'mouse click on card 0 flips it', 'state=' + c.state);
  const hop = await ev(p, () => ({ st: MFM.debug.world.mango.state, hop: !!MFM.debug.world.mango.hop, hops: MFM.debug.world.stats.hops }));
  check(hop.hops >= 1, 'Mango hops to the tapped card (stats.hops)', JSON.stringify(hop));
  await clickCard(p, 0); await sleep(100);
  check((await st(p)).flips === s0.flips + 1, 'second click on the open card is ignored');
  // a click on Lulu / the stump (outside the board) flips nothing
  for (const [x, y, n] of [[92, 420, 'Lulu'], [120, 230, 'Mango\'s stump'], [540, 505, 'stream']]) {
    const off = await ev(p, ([x, y]) => __T.pt(x, y), [x, y]);
    const f1 = (await st(p)).flips;
    await p.mouse.click(off.x, off.y); await sleep(100);
    check((await st(p)).flips === f1, 'click outside the board (' + n + ') flips nothing');
  }
  // HUD buttons never flip cards
  await settle(p);
  const f2 = (await st(p)).flips;
  await p.click('#btnMuteHud'); await sleep(150);
  await p.click('#btnMuteHud'); await sleep(150);
  check((await st(p)).flips === f2 && (await mode(p)) === 'playing', 'clicking the HUD sound button flips no card');
  await p.click('#btnPause'); await sleep(150);
  check((await st(p)).flips === f2, 'clicking the HUD pause button flips no card');
  const c3 = await ev(p, () => __T.card(3));
  await p.mouse.click(c3.x, c3.y); await sleep(150);
  check((await st(p)).flips === f2 && (await mode(p)) === 'paused', 'click on the pause dim overlay flips nothing');
  await p.click('#btnResume'); await sleep(150);
  errCheck(p, 'mouse');
  await p.context().close();

  // ---- keyboard
  p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(250);
  s0 = await st(p);
  await p.keyboard.press('ArrowRight'); await sleep(60);
  let s1 = await st(p);
  check(s1.cursorOn && s1.cursor === s0.cursor && s1.flips === 0, 'first arrow press only shows the highlight', 'cursor=' + s1.cursor);
  await p.keyboard.press('ArrowRight'); await sleep(60);
  await p.keyboard.press('ArrowDown'); await sleep(60);
  s1 = await st(p);
  check(s1.cursor === s0.cursor + 1 + s1.cols, 'arrows move the highlight (→ then ↓)', 'cursor=' + s1.cursor);
  await p.keyboard.press('KeyA'); await p.keyboard.press('KeyW'); await sleep(60);
  check((await st(p)).cursor === s0.cursor, 'WASD moves the highlight', 'cursor=' + (await st(p)).cursor);
  await p.keyboard.press('KeyD'); await p.keyboard.press('KeyS'); await sleep(60);
  check((await st(p)).cursor === s0.cursor + 1 + s1.cols, 'D and S move right / down');
  for (let i = 0; i < 10; i++) { await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp'); }
  check((await st(p)).cursor === 0, 'highlight clamps at the top-left edge');
  for (let i = 0; i < 10; i++) { await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); }
  const last = await ev(p, () => MFM.debug.world.cards.length - 1);
  check((await st(p)).cursor === last, 'highlight clamps at the bottom-right edge', 'cursor=' + (await st(p)).cursor);
  for (let i = 0; i < 10; i++) { await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp'); }
  await p.keyboard.press('Space'); await sleep(250);
  check((await ev(p, () => __T.card(0))).state === 'up', 'Space flips the highlighted card');
  await p.keyboard.press('ArrowRight'); await sleep(40);
  await p.keyboard.press('Enter'); await sleep(400);
  const s2 = await st(p);
  check(s2.flips === s0.flips + 2, 'Enter flips the second highlighted card', 'flips=' + s2.flips);
  await settle(p); await sleep(1200);
  const f3 = (await st(p)).flips;
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  await p.keyboard.down('Space'); await p.keyboard.down('Space'); await p.keyboard.down('Space'); await p.keyboard.up('Space'); await sleep(100);
  check((await st(p)).flips === f3 + 1, 'held Space (auto-repeat) flips only once', 'flips Δ=' + ((await st(p)).flips - f3));
  // M toggles sound during play without pausing
  const m0 = await ev(p, () => MFM.Audio.muted);
  await p.keyboard.press('KeyM'); await sleep(100);
  check((await ev(p, () => MFM.Audio.muted)) !== m0 && (await mode(p)) === 'playing', 'M toggles sound during play');
  await p.keyboard.press('KeyM'); await sleep(100);
  errCheck(p, 'keyboard');
  await p.context().close();

  // ---- touch
  p = await newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  check(await ev(p, () => MFM.Game.isTouch && document.body.classList.contains('touch')), 'touch context detected as a touch device (body.touch)');
  await p.tap('#btnPlay');
  await p.waitForFunction(() => MFM.debug.mode === 'playing', null, { timeout: 5000 });
  await sleep(700);
  check((await mode(p)) === 'playing' && !(await visible(p, '#scrPause')), 'tap on Play: no ghost click opens anything');
  await ev(p, () => { MFM.Game.speed = 6; });
  await p.waitForFunction(() => MFM.debug.world.phase === 'peek', null, { timeout: 15000, polling: 'raf' });
  await ev(p, () => { MFM.Game.speed = 1; });
  await p.waitForFunction(() => MFM.debug.world.phase === 'playing', null, { timeout: 8000, polling: 'raf' });
  const go = await ev(p, () => ({ flip: MFM.debug.world.cards[5].flip, c: __T.card(5) }));
  await p.touchscreen.tap(go.c.x, go.c.y); await sleep(250);
  check((await ev(p, () => MFM.debug.world.cards[5].state)) === 'up', 'touch tap right when "Go!" appears flips the card', 'flip was ' + go.flip.toFixed(2));
  const c0 = await ev(p, () => __T.card(0));
  await p.touchscreen.tap(c0.x, c0.y); await sleep(300);
  check((await st(p)).flips === 2, 'second touch tap flips a second card', 'flips=' + (await st(p)).flips);
  await settle(p); await sleep(1200);
  const f4 = (await st(p)).flips;
  await p.tap('#btnPause'); await sleep(300);
  check((await mode(p)) === 'paused' && (await st(p)).flips === f4, 'touch on HUD pause pauses, flips nothing');
  await p.tap('#btnResume'); await sleep(700);
  check((await mode(p)) === 'playing' && !(await visible(p, '#scrPause')), 'touch on Resume: no ghost click re-pauses');
  await p.tap('#btnMuteHud'); await sleep(300);
  check((await st(p)).flips === f4 && (await mode(p)) === 'playing', 'touch on HUD sound flips nothing');
  errCheck(p, 'touch');
  await p.context().close();

  // ---- raw pointerdown on the canvas (what iOS Safari sends first), pen and right button
  p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  const pd = (i, opts) => ev(p, ([i, o]) => { const c = __T.card(i); const t = document.elementFromPoint(c.x, c.y); t.dispatchEvent(new PointerEvent('pointerdown', Object.assign({ bubbles: true, cancelable: true, clientX: c.x, clientY: c.y, isPrimary: true }, o))); return t.id; }, [i, opts]);
  const tgt = await pd(1, { pointerType: 'mouse', button: 2 }); await sleep(250);
  check((await ev(p, () => __T.card(1).state)) === 'down', 'right-button pointerdown flips nothing', 'target=' + tgt);
  await pd(1, { pointerType: 'touch', button: 0 }); await sleep(250);
  check((await ev(p, () => __T.card(1).state)) === 'up', 'touch pointerdown on a card flips it (no click needed)');
  await pd(2, { pointerType: 'pen', button: 0 }); await sleep(300);
  check((await st(p)).flips === 2, 'pen pointerdown flips the second card', 'flips=' + (await st(p)).flips);
  await settle(p); await sleep(1100);
  await ev(p, () => MFM.debug.gotoLevel(0));
  await sleep(100);
  const f5 = (await st(p)).flips;
  await pd(0, { pointerType: 'touch', button: 0 }); await sleep(150);
  check((await st(p)).flips === f5, 'tap during the deal flips nothing');
  errCheck(p, 'pointer');
  await p.context().close();
};

T.rules = async () => {
  const p = await newPage({}, '?mute=1&seed=11');
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  const diff = await ev(p, () => MFM.debug.world.difficulty);
  check(diff === 'easy', 'first run defaults to Easy', diff);
  check(await ev(p, () => !('shield' in MFM.debug.world) && !('eggs' in MFM.debug.world) && !('sora' in MFM.debug.world) && !('puffle' in MFM.debug.world)), 'fork fields are gone (no shield / eggs / sora / puffle)');
  check(await ev(p, () => MFM.debug.world.cards.every(k => k.glimpse === 0 && k.seen === false)), 'after the peek every card has glimpse 0 and seen = false (the peek does not count)');
  check(await ev(p, () => MFM.debug.world.cards.length === 12 && MFM.debug.world.cols === 4), 'Blossom Season is 4×3 (6 pairs)');
  await recordEvents(p);
  const s0 = await st(p);
  check(s0.score === 0 && s0.apples === 0 && s0.tod === 'morning' && s0.dark === 0, 'a new game: score 0, 0 apples, morning, no dark', JSON.stringify({ tod: s0.tod, dark: s0.dark }));
  await ev(p, () => { MFM.debug.world.timeLeft = 100; });
  await matchPair(p); await sleep(150);
  const s1 = await st(p);
  check(s1.score === s0.score + 10 && s1.streak === 1 && s1.apples === 2, 'first match (day): +10, streak 1, 2 apples', 'score=' + s1.score + ' apples=' + s1.apples);
  const me = (await events(p, 'match'))[0];
  check(me && me.score === 10 && me.night === false && me.apples === 2, 'match event {score:10, night:false, apples:2}', JSON.stringify(me && { score: me.score, night: me.night, apples: me.apples }));
  check(s1.timeLeft > 100 - 1 + 5, 'match adds time (+6 s on Easy)', 'before=100 after=' + s1.timeLeft.toFixed(1));
  const tb = (await events(p, 'timeBonus'))[0];
  check(tb && Math.abs(tb.s - 6) < 1e-6, 'timeBonus event {s:6}', JSON.stringify(tb));
  // apples fly into Lulu's basket
  await p.waitForFunction(() => (window.__ev || []).filter(e => e.type === 'appleLand').length >= 2, null, { timeout: 4000 }).catch(() => {});
  const al = await events(p, 'appleLand');
  check(al.length === 2 && await ev(p, () => MFM.debug.world.lulu.eaten === 2), 'both apples land in the basket (2 × appleLand, lulu.eaten 2)', 'appleLand=' + al.length);
  await settle(p);
  // time bonus is capped at the limit
  await ev(p, () => { MFM.debug.world.timeLeft = MFM.debug.world.timeLimit - 1; window.__ev.length = 0; });
  await matchPair(p); await sleep(150);
  const cap = await ev(p, () => ({ tl: MFM.debug.world.timeLeft, lim: MFM.debug.world.timeLimit, tb: (window.__ev || []).filter(e => e.type === 'timeBonus') }));
  check(cap.tl <= cap.lim + 1e-9 && cap.tb.every(e => e.s <= 1.6), 'time bonus capped at the clock limit (only seconds really gained)', JSON.stringify(cap));
  await settle(p);
  const s3 = await st(p);
  // unlucky first look: unseen pair → nothing lost
  const mp = await ev(p, () => __T.missPair(false));
  await clickCard(p, mp[0]); await sleep(60); await clickCard(p, mp[1]); await sleep(400);
  const s4 = await st(p);
  check(s4.misses === 1 && s4.brokenMisses === 0 && s4.score === s3.score && s4.timeLeft > s3.timeLeft - 1, 'miss on two never-seen cards is free', 'lost≈' + (s3.timeLeft - s4.timeLeft).toFixed(2) + ' s');
  const missE = (await events(p, 'miss')).slice(-1)[0];
  check(missE && missE.broke === false && missE.lost === 0, 'free miss event {broke:false, lost:0}', JSON.stringify(missE));
  check(s4.streak === 0, 'any miss resets the streak', 'streak=' + s4.streak);
  check(await ev(p, () => MFM.debug.world.mango.state !== 'oops'), 'a free miss: no "oops" from Mango');
  await p.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state === 'down' && MFM.debug.world.cards[i].flip < 0.05), mp, { timeout: 4000 }).catch(() => {});
  check(await ev(p, ids => ids.every(i => MFM.debug.world.cards[i].state === 'down'), mp), 'missed cards flip back by themselves');
  // miss including a seen card → Easy −1.5 s
  await settle(p);
  const seenCard = mp[0], seenKind = await ev(p, i => MFM.debug.world.cards[i].kind, seenCard);
  const other = await ev(p, ([i, kd]) => MFM.debug.world.cards.findIndex((k, j) => j !== i && k.state === 'down' && k.kind !== kd && !k.seen), [seenCard, seenKind]);
  await ev(p, () => { MFM.debug.world.timeLeft = 40; });
  await clickCard(p, seenCard); await sleep(60); await clickCard(p, other); await sleep(80);
  await p.waitForFunction(() => MFM.debug.world.stats.misses >= 2, null, { timeout: 3000 }).catch(() => {});
  const s5 = await st(p);
  const costE = (await events(p, 'miss')).slice(-1)[0];
  check(s5.brokenMisses === 1 && costE && costE.broke === true && Math.abs(costE.lost - 1.5) < 1e-6, 'costly miss (a seen card) costs 1.5 s on Easy', JSON.stringify(costE));
  check(await ev(p, () => MFM.debug.world._broken === true), 'costly miss: season no longer perfect');
  await sleep(150);
  check(await ev(p, () => MFM.debug.world.mango.state === 'oops' || MFM.debug.world.mango._queue === 'oops'), 'costly miss: Mango does an "oops"', await ev(p, () => MFM.debug.world.mango.state));
  // a costly miss never ends the game by itself
  await settle(p); await sleep(1100);
  // (done again below on Hard where the miss is bigger than the clock)
  // anti-mash: a 3rd tap during missLock is ignored
  const mp2 = await ev(p, () => __T.missPair(true));
  await clickCard(p, mp2[0]); await sleep(60); await clickCard(p, mp2[1]); await sleep(320);
  const third = await ev(p, ([a, b]) => MFM.debug.world.cards.findIndex((k, j) => j !== a && j !== b && k.state === 'down'), mp2);
  await clickCard(p, third); await sleep(120);
  const fp = await ev(p, ([a, b, c]) => ({ a: MFM.debug.world.cards[a].state, b: MFM.debug.world.cards[b].state, c: MFM.debug.world.cards[c].state }), [mp2[0], mp2[1], third]);
  check(fp.c === 'down' && fp.a === 'up' && fp.b === 'up', '3rd tap during missLock is ignored (anti-mash)', JSON.stringify(fp));
  await p.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state === 'down'), mp2, { timeout: 4000 }).catch(() => {});
  await clickCard(p, third); await sleep(120);
  check(await ev(p, c => MFM.debug.world.cards[c].state === 'up', third), 'after the wrong pair closes, the next tap flips');
  await sleep(400); await settle(p);
  // finish the level
  await ev(p, () => { MFM.debug.world.timeLeft = 60; });
  for (let i = 0; i < 12; i++) {
    const open = await ev(p, () => MFM.debug.world.cards.findIndex(k => k.state === 'up'));
    if (open >= 0) {
      const twin = await ev(p, o => MFM.debug.world.cards.findIndex((k, j) => j !== o && k.kind === MFM.debug.world.cards[o].kind && k.state === 'down'), open);
      await clickCard(p, twin); await sleep(400); await settle(p); continue;
    }
    if (!(await matchPair(p))) break;
    await settle(p);
  }
  const before = await ev(p, () => ({ phase: MFM.debug.world.phase, score: MFM.debug.world.score, apples: MFM.debug.world.apples }));
  check(before.phase === 'clear', 'clearing every pair → phase "clear"', before.phase);
  check(before.apples === 12, '6 pairs → 12 apples in the basket', String(before.apples));
  const lc = (await events(p, 'levelClear'))[0];
  check(lc && lc.perfect === false && lc.perfectBonus === 0, 'a season with a costly miss is not perfect', JSON.stringify(lc));
  check(lc && lc.timeBonus > 0 && lc.timeBonus <= 5 * 60, 'clear time bonus = 5 × seconds left × accuracy', JSON.stringify(lc && lc.timeBonus));
  const ban = await ev(p, () => MFM.Game.renderer.banner && MFM.Game.renderer.banner.sub);
  check(lc && ban === (lc.timeBonus ? 'Time bonus +' + lc.timeBonus : ''), 'clear banner shows the time bonus', 'banner="' + ban + '"');
  await p.waitForFunction(() => MFM.debug.world.level === 1 && MFM.debug.world.phase === 'deal', null, { timeout: 6000 }).catch(() => {});
  const s6 = await st(p);
  check(s6.level === 1 && s6.season === 1, 'after the celebration the next season starts (Blossom → Monsoon Rains)', 'level=' + s6.level + ' season=' + s6.season);
  check(await ev(p, () => MFM.debug.world.sunTarget === 0), 'a new season deals at sunrise (sky target 0), the sky eases back', 'sun01=' + s6.sun01.toFixed(3));
  await sleep(1500);
  check(await ev(p, () => MFM.Game.renderer.vis.cur) === 1, 'renderer shows the Monsoon scene');
  check(await ev(p, () => MFM.debug.world.cards.length) === 16, 'Monsoon board is 4×4');
  check(await ev(p, () => MFM.debug.world.apples === 12 && MFM.debug.world.timeLimit === 220), 'apples carry over; Easy Monsoon clock = 220 s');
  // timer runs out → game over
  await untilPhase(p, 'playing');
  const s7 = await st(p);
  check(s7.sun01 < 0.05 && s7.tod === 'morning' && s7.dark === 0, 'the new season is in the morning by "Go!"', 'sun01=' + s7.sun01.toFixed(3));
  const sc = await ev(p, () => MFM.debug.world.score);
  const wst = await ev(p, () => ({ n: MFM.debug.world.stats.nightMatches, g: MFM.debug.world.stats.glimpses }));
  await ev(p, () => { MFM.debug.world.timeLeft = 0.3; });
  await p.waitForFunction(() => MFM.debug.world.phase === 'over', null, { timeout: 8000, polling: 'raf' }).catch(() => {});
  const nap = await ev(p, () => ({ lulu: MFM.debug.world.lulu.state, mode: MFM.debug.mode, sun: MFM.debug.world.sunTarget }));
  check(nap.lulu === 'sleep' && nap.mode === 'playing' && nap.sun === 1, 'clock runs out → Lulu sleeps, the sky goes to deep night, panel waits for the nap', JSON.stringify(nap));
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 }).catch(() => {});
  await sleep(700);
  check(await ev(p, () => MFM.debug.world.mango.state === 'sleep'), 'Mango is asleep on game over');
  check(await visible(p, '#scrOver'), 'timer runs out → game over panel');
  const panel = await ev(p, () => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, stats: document.getElementById('overStats').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
  check(panel.score === String(sc), 'game over shows the score', panel.score + ' vs ' + sc);
  check(panel.best === String(sc) && panel.nb, 'game over shows best (= score, NEW!) for a first real run', 'best=' + panel.best + ' new=' + panel.nb);
  check(/Pairs found: 6/.test(panel.stats) && /Apples: 12/.test(panel.stats) && /Seasons cleared: 1/.test(panel.stats) && /Reached: Monsoon Rains/.test(panel.stats), 'game over stats (pairs, apples, seasons, reached)', panel.stats);
  check(panel.stats.includes('Moonlight pairs: ' + wst.n) && panel.stats.includes('Firefly peeks: ' + wst.g), 'game over stats show moonlight pairs / firefly peeks', panel.stats);
  const saved = await ev(p, () => localStorage.getItem('mfm:best_easy'));
  check(saved === String(sc), 'best score saved for Easy (mfm:best_easy)', 'saved=' + saved);
  // restart lock: Enter spam right at game over
  await countStarts(p);
  await p.click('#btnAgain'); await sleep(100);
  await untilPhase(p, 'playing');
  await ev(p, () => { window.__starts = 0; });
  await toOver(p);
  for (let i = 0; i < 25; i++) { await p.keyboard.press('Enter'); await sleep(40); }
  const n = await ev(p, () => window.__starts);
  check(n === 1, 'Enter spam on game over starts exactly one game', 'starts=' + n);
  check((await mode(p)) === 'playing', 'game restarted after the lock', await mode(p));
  check(await ev(p, () => MFM.debug.world.score === 0 && MFM.debug.world.apples === 0 && MFM.debug.world.level === 0 && MFM.debug.world.sun01 < 0.05), 'Play Again: score 0, 0 apples, Blossom Season, morning');
  await untilPhase(p, 'playing');
  await ev(p, () => { window.__starts = 0; });
  await toOver(p);
  for (let i = 0; i < 12; i++) { await p.click('#btnAgain', { force: true, timeout: 500 }).catch(() => {}); await sleep(80); }
  const n2 = await ev(p, () => window.__starts);
  check(n2 === 1, 'click spam on Play Again starts exactly one game', 'starts=' + n2);
  // Menu button is locked for 700 ms too, then works
  await untilPhase(p, 'playing');
  await toOver(p);
  await p.click('#btnOverMenu', { force: true }).catch(() => {}); await sleep(50);
  const early = await mode(p);
  await sleep(800); await p.click('#btnOverMenu'); await sleep(200);
  check(early === 'over' && (await mode(p)) === 'title', 'game-over Menu ignores a click in the first 0.7 s, then works', 'early=' + early);
  errCheck(p, 'rules');
  await p.context().close();

  // Normal / Hard via URL diff (tainted runs): a costly miss costs 2 s / 3 s; Hard miss never ends the game alone
  for (const [d, expect, lim] of [['normal', 2, 65], ['hard', 3, 26]]) {
    const q = await newPage({}, '?mute=1&seed=4&diff=' + d + '&autostart=1');
    await untilPhase(q, 'playing'); await sleep(150);
    check(await ev(q, l => MFM.debug.world.difficulty === MFM.debug.world.difficulty && Math.abs(MFM.debug.world.timeLimit - l) < 1e-9, lim), d + ': Blossom clock = ' + lim + ' s', String(await ev(q, () => MFM.debug.world.timeLimit)));
    await ev(q, () => { MFM.debug.world.timeLeft = 20; });
    const m1 = await ev(q, () => __T.missPair(false));
    await clickCard(q, m1[0]); await sleep(60); await clickCard(q, m1[1]); await sleep(400);
    await q.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state === 'down'), m1, { timeout: 4000 }).catch(() => {});
    await settle(q);
    const kd = await ev(q, i => MFM.debug.world.cards[i].kind, m1[0]);
    const o = await ev(q, ([i, k]) => MFM.debug.world.cards.findIndex((c, j) => j !== i && c.state === 'down' && c.kind !== k), [m1[0], kd]);
    await ev(q, () => { MFM.debug.world.timeLeft = 20; });
    await recordEvents(q);
    await clickCard(q, m1[0]); await sleep(60); await clickCard(q, o); await sleep(80);
    await q.waitForFunction(() => (window.__ev || []).some(e => e.type === 'miss'), null, { timeout: 3000 }).catch(() => {});
    const me2 = (await events(q, 'miss'))[0];
    check(me2 && me2.broke && Math.abs(me2.lost - expect) < 1e-6, d + ': costly miss costs ' + expect + ' s', JSON.stringify(me2));
    if (d === 'hard') {
      await settle(q); await sleep(800);
      const m3 = await ev(q, () => __T.missPair(true));
      await ev(q, () => { MFM.debug.world.timeLeft = 1.2; window.__ev.length = 0; });
      await clickCard(q, m3[0]); await sleep(40); await clickCard(q, m3[1]); await sleep(40);
      await q.waitForFunction(() => (window.__ev || []).some(e => e.type === 'miss'), null, { timeout: 3000 }).catch(() => {});
      const mm = await ev(q, () => ({ e: (window.__ev || []).filter(e => e.type === 'miss')[0], tl: MFM.debug.world.timeLeft, ph: MFM.debug.world.phase }));
      check(mm.e && mm.e.broke && mm.e.lost < 0.75, 'hard: a costly miss with ~1 s left keeps 0.5 s (a miss alone never ends the game)', JSON.stringify(mm));
    }
    const bestKey = await ev(q, () => localStorage.getItem('mfm:best_' + MFM.debug.world.difficulty));
    await ev(q, () => { MFM.debug.world.score = 12345; });
    await toOver(q);
    check(await ev(q, () => localStorage.getItem('mfm:best_' + MFM.debug.world.difficulty)) === bestKey, d + ': ?diff= run does not save a best score');
    errCheck(q, d);
    await q.context().close();
  }
};

// The twist: the sun-clock is the time of day (DESIGN §5, MECHANICS §5)
T.night = async () => {
  const p = await newPage({}, '?mute=1&seed=11');
  await startViaUi(p);
  // deal / peek: morning
  await p.waitForFunction(() => MFM.debug.world.phase === 'peek', null, { timeout: 15000, polling: 'raf' });
  check(await ev(p, () => MFM.debug.world.sunTarget === 0 && MFM.debug.world.dark === 0), 'during the deal / peek the sky target is morning (0)');
  await untilPhase(p, 'playing'); await sleep(100);
  // tod / dark follow the time left (setTimeLeft instant snaps the sky)
  const L = await ev(p, () => MFM.debug.world.timeLimit);
  const rows = [];
  for (const f of [1, 0.75, 0.6, 0.4, 0.3, 0.1]) {
    const r = await ev(p, x => { MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * x); const w = MFM.debug.world; return { f: x, sun: +w.sun01.toFixed(3), dark: +w.dark.toFixed(3), tod: w.tod }; }, f);
    rows.push(r);
  }
  const exp = { 1: 'morning', 0.75: 'morning', 0.6: 'afternoon', 0.4: 'sunset', 0.3: 'sunset', 0.1: 'night' };
  check(rows.every(r => r.tod === exp[r.f]), 'tod follows the clock: morning → afternoon → sunset → night', JSON.stringify(rows.map(r => r.f + ':' + r.tod)));
  check(rows.every((r, i) => i === 0 || r.dark >= rows[i - 1].dark) && rows[0].dark === 0 && rows[2].dark === 0, 'dark rises monotonically as time runs out (0 in the morning/afternoon)', JSON.stringify(rows.map(r => r.dark)));
  check(rows[5].dark <= 0.62 + 1e-9 && rows[5].dark > 0.55, 'deep night dark ≈ nightMax 0.62 (never fully black)', String(rows[5].dark));
  check(Math.abs(rows[3].sun - 0.6) < 0.02 && Math.abs(rows[3].dark - 0.62 * (function () { const u = (0.6 - 0.45) / 0.4; return u * u * (3 - 2 * u); })()) < 0.02, 'dark = 0.62·smoothstep(0.45, 0.85, sun01)', JSON.stringify(rows[3]));
  // smooth sky: a non-instant change moves the sun gradually (sunResp 1.5/s) and fires sunset / night once
  await ev(p, () => MFM.debug.setTimeLeft(MFM.debug.world.timeLimit));
  await sleep(200);
  await recordEvents(p);
  await ev(p, () => { MFM.debug.world.setTimeLeft(MFM.debug.world.timeLimit * 0.2, false); });
  await sleep(250);
  const mid = await st(p);
  check(mid.sun01 > 0.05 && mid.sun01 < 0.6, 'sun01 follows the clock smoothly (no jump)', 'after 0.25 s sun01=' + mid.sun01.toFixed(3));
  await p.waitForFunction(() => MFM.debug.world.sun01 > 0.78, null, { timeout: 6000 }).catch(() => {});
  await sleep(200);
  const sk = await ev(p, () => (window.__ev || []).filter(e => e.type === 'sunset' || e.type === 'night').map(e => e.type));
  check(sk.join(',') === 'sunset,night', 'sunset then night events fire once each as the sky darkens', sk.join(','));
  const rib = await ev(p, () => MFM.Game.renderer.ribbon && MFM.Game.renderer.ribbon.text);
  check(/Fireflies are out/.test(rib || ''), '"Fireflies are out!" ribbon at nightfall', rib);
  await ev(p, () => { MFM.debug.world.setTimeLeft(MFM.debug.world.timeLimit, true); });
  await sleep(100);
  await ev(p, () => { MFM.debug.world.setTimeLeft(MFM.debug.world.timeLimit * 0.2, false); });
  await sleep(2000);
  const sk2 = await ev(p, () => (window.__ev || []).filter(e => e.type === 'sunset' || e.type === 'night').length);
  check(sk2 === 2, 'sunset / night fire only once per level', 'count=' + sk2);
  // moonlight bonus: a match at night = +15 and match.night = true
  await ev(p, () => { MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.15); window.__ev.length = 0; });
  await sleep(100);
  const n0 = await st(p);
  check(n0.dark >= 0.3, 'board is dark (≥ 0.3) at 15 % of the clock', 'dark=' + n0.dark.toFixed(3));
  await matchPair(p); await sleep(150);
  const n1 = await st(p);
  const mev = (await events(p, 'match'))[0];
  check(n1.score === n0.score + 15 && mev && mev.night === true && mev.score === 15, 'match at night = +15 (moonlight +5), match.night = true', 'Δ=' + (n1.score - n0.score) + ' ev=' + JSON.stringify(mev && { score: mev.score, night: mev.night }));
  check(n1.nightMatches === n0.nightMatches + 1, 'stats.nightMatches counts it');
  const txt = await ev(p, () => MFM.Game.renderer.texts.map(t => t.text));
  check(txt.some(t => /moonlight/.test(t)), '"moonlight +5!" pop shown', JSON.stringify(txt));
  // sunrise: the match bonus lifts the sun back up (visibly, over ~1 s)
  const sr = (await events(p, 'sunrise'))[0];
  check(sr && Math.abs(sr.s - 6) < 1e-6 && sr.d01 > 0.03, 'sunrise event after a match at night {s:6}', JSON.stringify(sr));
  await sleep(1300);
  const n2 = await st(p);
  check(n2.sun01 < n1.sun01 - 0.015, 'the sun rises after a match (sun01 decreases)', n1.sun01.toFixed(3) + ' → ' + n2.sun01.toFixed(3));
  check(n2.dark < n1.dark, '… and the board gets lighter (dark decreases)', n1.dark.toFixed(3) + ' → ' + n2.dark.toFixed(3));
  // no sunrise event in the morning (invisible there)
  await settle(p);
  await ev(p, () => { MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.9); window.__ev.length = 0; });
  await matchPair(p); await sleep(150);
  check((await events(p, 'sunrise')).length === 0 && (await events(p, 'match'))[0].night === false, 'a morning match: no sunrise event, no moonlight bonus');
  // ?night=1 test hook: clock jumps to 30 % at "Go!", then the sky slides into the night
  const q = await newPage({}, '?mute=1&seed=3&night=1&autostart=1');
  // the clock jumps at "Go!", the sky then slides into the night (≈ 1–2 s) so the sunset / night events still fire
  await q.waitForFunction(() => MFM.debug.world.phase === 'playing' && MFM.debug.world.dark >= 0.3, null, { timeout: 15000, polling: 'raf' }).catch(() => {});
  const nq = await st(q);
  check(nq.timeLeft <= nq.timeLimit * 0.3 + 0.01 && nq.dark >= 0.3 && (nq.tod === 'sunset' || nq.tod === 'night'), '?night=1 → 30 % of the clock left at "Go!", the board slides into the dark', JSON.stringify({ tl: nq.timeLeft.toFixed(1), dark: nq.dark.toFixed(2), tod: nq.tod }));
  const nightRib = await ev(q, () => MFM.Game.renderer.ribbon && MFM.Game.renderer.ribbon.text);
  check(/night|Fireflies|setting/i.test(String(nightRib)), '?night=1 shows the sunset / night ribbon', String(nightRib));
  errCheck(q, '?night=1');
  await q.context().close();
  errCheck(p, 'night');
  await p.context().close();
};

T.fireflies = async () => {
  const p = await newPage({}, '?mute=1&seed=5');
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(100);
  // daylight: no fireflies, even after several of their intervals
  await ev(p, () => { MFM.Game.speed = 4; });
  let maxDay = 0;
  for (let i = 0; i < 12; i++) { await sleep(250); maxDay = Math.max(maxDay, await ev(p, () => MFM.debug.world.fireflies.length)); }
  await ev(p, () => { MFM.Game.speed = 1; });
  check(maxDay === 0, 'no fireflies in daylight (≈12 s of game time)', 'max=' + maxDay);
  check(await ev(p, () => MFM.debug.world.cards.every(k => k.glimpse === 0)), 'no glimpses in daylight');
  // night: fireflies come and glimpse face-down cards
  await recordEvents(p);
  const glimpsed = {};
  let maxOut = 0, outside = true, seenOk = true, sawGlimpse = false, sawRest = false;
  const unseenBefore = await ev(p, () => MFM.debug.world.cards.map(k => k.seen));
  await ev(p, () => { MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.2); MFM.Game.speed = 2; });
  const t0 = Date.now();
  while (Date.now() - t0 < 12000) {
    const s = await ev(p, () => {
      const w = MFM.debug.world, B = MFM.CONFIG.BOARD;
      if (w.timeLeft < w.timeLimit * 0.15) w.setTimeLeft(w.timeLimit * 0.2, true);   // keep it night
      return {
        out: w.fireflies.filter(f => f.state !== 'leave').length,
        rest: w.fireflies.some(f => f.state === 'rest'),
        spawn: w.fireflies.filter(f => f.state === 'come' && f.t < 0.05).map(f => ({ x: f.x, y: f.y, inB: f.x > B.x && f.x < B.x + B.w && f.y > B.y && f.y < B.y + B.h })),
        gl: w.cards.map((k, i) => k.glimpse > 0 ? { i, g: k.glimpse, seen: k.seen, st: k.state } : null).filter(Boolean)
      };
    });
    maxOut = Math.max(maxOut, s.out); sawRest = sawRest || s.rest;
    if (s.spawn.some(f => f.inB)) outside = false;
    for (const g of s.gl) { glimpsed[g.i] = Math.max(glimpsed[g.i] || 0, g.g); if (g.g >= 0.5 && !g.seen) seenOk = false; if (g.st !== 'down') seenOk = false; sawGlimpse = true; }
    if (Object.keys(glimpsed).length >= 3 && Date.now() - t0 > 6000) break;
    await sleep(60);
  }
  await ev(p, () => { MFM.Game.speed = 1; });
  const gev = await events(p, 'glimpse');
  const gStats = await ev(p, () => MFM.debug.world.stats.glimpses);
  check(sawRest && sawGlimpse, 'at night fireflies land on face-down cards and give a glimpse (card.glimpse > 0)', 'glimpsed cards=' + JSON.stringify(glimpsed));
  check(gev.length >= 1 && gStats === gev.length, 'glimpse events counted in stats.glimpses', 'events=' + gev.length + ' stats=' + gStats);
  const newlySeen = await ev(p, ids => ids.filter(i => MFM.debug.world.cards[i].seen), gev.map(e => e.id));
  check(gev.length > 0 && newlySeen.length === gev.length && gev.every(e => !unseenBefore[e.id]), 'a glimpsed card becomes seen (seen = true)', 'ids=' + gev.map(e => e.id).join(','));
  check(seenOk, 'glimpse ≥ 0.5 always means seen, and only on face-down cards');
  check(maxOut <= 3, 'at most 3 fireflies out at once', 'max=' + maxOut);
  check(outside, 'fireflies enter from outside the board');
  // a glimpse makes a later miss costly (the glimpse counts as "seen")
  await settle(p);
  await ev(p, () => { MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.2); window.__ev.length = 0; });
  const pair = await ev(p, ids => {
    const cs = MFM.debug.world.cards;
    const g = ids.find(i => cs[i].state === 'down' && !cs.some((k, j) => j !== i && k.state === 'up'));
    if (g == null) return null;
    const o = cs.findIndex((k, j) => j !== g && k.state === 'down' && k.kind !== cs[g].kind && !k.seen);
    return o >= 0 ? [g, o] : null;
  }, gev.map(e => e.id));
  if (pair) {
    // the card was never flipped: it is "seen" only through the glimpse
    await clickCard(p, pair[0]); await sleep(60); await clickCard(p, pair[1]);
    await p.waitForFunction(() => (window.__ev || []).some(e => e.type === 'miss'), null, { timeout: 3000 }).catch(() => {});
    const mm = (await events(p, 'miss'))[0];
    check(mm && mm.broke === true, 'a miss with a glimpsed (never flipped) card is costly', JSON.stringify(mm));
  } else check(false, 'a miss with a glimpsed card is costly', 'no glimpsed face-down card left to test');
  await settle(p); await sleep(1100);
  // tapping the card a firefly sits on → the firefly leaves at once
  await ev(p, () => { MFM.Game.speed = 2; });
  const onCard = await p.waitForFunction(() => { const w = MFM.debug.world; if (w.timeLeft < w.timeLimit * 0.15) w.setTimeLeft(w.timeLimit * 0.2, true); const f = w.fireflies.find(f => f.state === 'rest' && w.cards[f.card].state === 'down' && w._open.length === 0 && !w._wrong); return f ? { id: f.id, card: f.card } : null; }, null, { timeout: 15000, polling: 100 }).then(h => h.jsonValue()).catch(() => null);
  await ev(p, () => { MFM.Game.speed = 1; });
  if (onCard) {
    await ev(p, i => MFM.debug.tap(i), onCard.card);
    const after = await ev(p, id => { const f = MFM.debug.world.fireflies.find(f => f.id === id); return f ? f.state : 'gone'; }, onCard.id);
    check(after === 'leave' || after === 'gone', 'tapping the card under a firefly sends it away at once', 'state=' + after);
  } else check(false, 'tapping the card under a firefly sends it away', 'no resting firefly found in 15 s');
  await settle(p); await sleep(1100);
  // day returns → all fireflies leave and are removed
  await ev(p, () => { MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.95); });
  await sleep(150);
  const lv = await ev(p, () => MFM.debug.world.fireflies.map(f => f.state));
  check(lv.every(s => s === 'leave'), 'when day returns every firefly leaves', JSON.stringify(lv));
  await p.waitForFunction(() => MFM.debug.world.fireflies.length === 0, null, { timeout: 8000 }).catch(() => {});
  check(await ev(p, () => MFM.debug.world.fireflies.length === 0 && MFM.debug.world.cards.every(k => k.glimpse === 0)), 'fireflies fly off-screen and are removed; glimpses fade to 0');
  // fireflies show up in the weather layer too (ambient) only at night
  const amb = await ev(p, () => MFM.debug.weather.particles.filter(q => q.sprite === 'firefly').length);
  await ev(p, () => MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.1));
  await sleep(2500);
  const amb2 = await ev(p, () => MFM.debug.weather.particles.filter(q => q.sprite === 'firefly').length);
  check(amb2 > amb, 'ambient fireflies in the scenery appear at night', amb + ' → ' + amb2);
  // a new level sends the old board's fireflies away
  await ev(p, () => MFM.debug.gotoLevel(1));
  await sleep(50);
  check(await ev(p, () => MFM.debug.world.fireflies.every(f => f.state === 'leave' && f.card === -1)), 'a new level sends every firefly away');
  await p.screenshot({ path: path.join(OUT, 'fireflies_night.png') });
  errCheck(p, 'fireflies');
  await p.context().close();
};

T.pause = async () => {
  const p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  await p.keyboard.press('Escape'); await sleep(100);
  const a = await st(p); await sleep(1500); const b = await st(p);
  check(Math.abs(a.timeLeft - b.timeLeft) < 1e-6, 'paused: clock frozen', (a.timeLeft - b.timeLeft).toFixed(3));
  check(Math.abs(a.sun01 - b.sun01) < 1e-9, 'paused: sky frozen');
  await ev(p, () => document.activeElement.blur());
  await p.keyboard.press('Space'); await sleep(100);
  check((await st(p)).flips === a.flips && (await mode(p)) === 'paused', 'paused: Space (nothing focused) flips nothing');
  await p.keyboard.press('ArrowRight'); await sleep(50);
  check(!(await st(p)).cursorOn, 'paused: arrows do not move the highlight');
  await p.keyboard.press('Escape'); await sleep(600);
  const c = await st(p);
  check(c.timeLeft < b.timeLeft - 0.3 && c.timeLeft > b.timeLeft - 1.2, 'resumed: clock runs again, no time jump', (b.timeLeft - c.timeLeft).toFixed(2) + ' s');
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(150);
  check((await mode(p)) === 'paused' && await visible(p, '#scrPause'), 'window blur auto-pauses');
  await p.click('#btnResume'); await sleep(150);
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(150);
  check((await mode(p)) === 'paused', 'visibilitychange (hidden) auto-pauses');
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(150);
  check((await mode(p)) === 'paused', 'coming back stays paused until the child taps Resume');
  await p.click('#btnResume'); await sleep(150);
  await toOver(p);
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(150);
  check((await mode(p)) === 'over' && !(await visible(p, '#scrPause')), 'blur on game over does not pause');
  await sleep(800); await p.click('#btnAgain'); await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.timeLeft = 0.02; });
  await p.waitForFunction(() => MFM.debug.world.phase === 'over', null, { timeout: 5000, polling: 'raf' });
  await p.keyboard.press('Escape'); await sleep(100);
  check((await mode(p)) !== 'paused', 'Esc during the game-over nap does not pause');
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 5000 });
  // blur on the title never opens Pause
  await sleep(800); await p.click('#btnOverMenu'); await sleep(200);
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(150);
  check((await mode(p)) === 'title' && !(await visible(p, '#scrPause')), 'blur on the title does not pause');
  errCheck(p, 'pause');
  await p.context().close();
};

T.settings = async () => {
  let p = await newPage({}, '?seed=7');
  await ev(p, () => localStorage.clear());
  await gotoGame(p, '?seed=7');
  await startViaUi(p);
  await p.click('#btnMuteHud'); await sleep(150);
  check(await ev(p, () => MFM.Game.settings.muted && MFM.Audio.muted), 'HUD sound button mutes');
  const icon1 = await ev(p, () => document.getElementById('btnMuteHud').innerHTML);
  await p.keyboard.press('KeyM'); await sleep(150);
  check(await ev(p, () => !MFM.Game.settings.muted && !MFM.Audio.muted), 'M key unmutes');
  const icon2 = await ev(p, () => document.getElementById('btnMuteHud').innerHTML);
  check(icon1 !== icon2, 'sound icon updates');
  await p.keyboard.press('KeyM'); await sleep(100);
  check(JSON.parse(await ev(p, () => localStorage.getItem('mfm:settings'))).muted === true, 'mute saved (mfm:settings)');
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnSettings'); await sleep(200);
  await p.click('#scrSettings label.set:has(#setSfx)');
  await p.click('#scrSettings label.set:has(#setMusic)');
  await p.click('#setDifficulty button[data-v=hard]'); await sleep(150);
  const s = await ev(p, () => MFM.Game.settings);
  check(!s.sfx && !s.music && s.difficulty === 'hard', 'settings UI changes sfx/music/difficulty', JSON.stringify(s));
  check(await ev(p, () => document.querySelector('#setDifficulty button.on').dataset.v) === 'hard', 'difficulty button shows the choice');
  check(await ev(p, () => !MFM.Audio.sfxOn && !MFM.Audio.musicOn), 'audio engine follows sfx/music switches');
  await p.reload(); await p.waitForFunction(() => MFM.debug && MFM.debug.mode === 'title');
  const s2 = await ev(p, () => ({ s: MFM.Game.settings, sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, a: MFM.Audio.muted }));
  check(!s2.s.sfx && !s2.s.music && s2.s.difficulty === 'hard' && s2.s.muted, 'settings persist across reload', JSON.stringify(s2.s));
  check(!s2.sfx && !s2.music, 'settings checkboxes reflect saved values');
  check(s2.a === true, 'saved mute applied on load');
  await startViaUi(p);
  check(await ev(p, () => MFM.debug.world.difficulty) === 'hard', 'a new game uses the saved difficulty');
  await p.keyboard.press('KeyM'); await sleep(100);
  // corrupted settings never break the game
  await ev(p, () => localStorage.setItem('mfm:settings', '{"sfx":"yes","difficulty":"insane","muted":1'));
  await p.reload(); await p.waitForFunction(() => MFM.debug && MFM.debug.mode === 'title');
  const s3 = await ev(p, () => MFM.Game.settings);
  check(s3.difficulty === 'easy' && s3.sfx === true && s3.muted === false, 'corrupted mfm:settings → safe defaults', JSON.stringify(s3));
  await ev(p, () => localStorage.setItem('mfm:settings', '{"sfx":"yes","difficulty":"insane","muted":1}'));
  await p.reload(); await p.waitForFunction(() => MFM.debug && MFM.debug.mode === 'title');
  const s4 = await ev(p, () => MFM.Game.settings);
  check(s4.difficulty === 'easy' && s4.sfx === true && s4.muted === false, 'wrong-typed mfm:settings values ignored', JSON.stringify(s4));
  errCheck(p, 'settings persistence');
  await p.context().close();

  // ?mute=1 never saved
  p = await newPage({}, '?seed=7');
  await ev(p, () => localStorage.clear());
  await gotoGame(p, '?mute=1&seed=7');
  check(await ev(p, () => MFM.Audio.muted && !MFM.Game.settings.muted), '?mute=1 mutes without touching settings');
  check(await ev(p, () => localStorage.getItem('mfm:settings') === null), '?mute=1 alone writes nothing to storage');
  await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=normal]'); await sleep(100);
  const ls1 = await ev(p, () => JSON.parse(localStorage.getItem('mfm:settings') || '{}'));
  check(ls1.muted !== true, '?mute=1 is not written when another setting is saved', JSON.stringify(ls1));
  check(await ev(p, () => MFM.Audio.muted), '?mute=1 still muted after saving another setting');
  await p.keyboard.press('Escape');
  await p.keyboard.press('KeyM'); await sleep(100);
  const ls2 = await ev(p, () => ({ m: MFM.Audio.muted, s: JSON.parse(localStorage.getItem('mfm:settings') || '{}') }));
  check(!ls2.m && ls2.s.muted !== true, 'M under ?mute=1 unmutes this session without saving mute', JSON.stringify(ls2));
  await gotoGame(p, '?seed=7');
  check(await ev(p, () => !MFM.Audio.muted), 'after a ?mute=1 visit, a normal visit has sound');
  await p.context().close();

  // best per difficulty; bot / speed / level / setTimeLeft runs never save; reset best
  p = await newPage({}, '?seed=7');
  await ev(p, () => localStorage.clear());
  for (const d of ['easy', 'normal']) {
    await gotoGame(p, '?mute=1&seed=7');
    await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=' + d + ']'); await p.keyboard.press('Escape'); await sleep(150);
    await startViaUi(p); await untilPhase(p, 'playing'); await sleep(100);
    await matchPair(p); await settle(p);
    if (d === 'normal') { await matchPair(p); await settle(p); }
    await toOver(p);
  }
  let ls = await ev(p, () => __T.ls());
  check(ls['mfm:best_easy'] === '10' && ls['mfm:best_normal'] === '20', 'best saved per difficulty (1 match = 10, 2 matches = 20)', 'easy=' + ls['mfm:best_easy'] + ' normal=' + ls['mfm:best_normal']);
  const foreign = Object.keys(ls).filter(k => !k.startsWith('mfm:'));
  check(foreign.length === 0, 'every storage key uses the mfm: prefix', foreign.join(','));
  await gotoGame(p, '?mute=1&seed=7');
  await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=easy]'); await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '10', 'title shows the best for the chosen difficulty');
  await startViaUi(p); await untilPhase(p, 'playing');
  await toOver(p); await sleep(300);
  check(await ev(p, () => localStorage.getItem('mfm:best_easy')) === '10', 'a lower score keeps the best');
  check(await ev(p, () => document.getElementById('overBest').textContent) === '10' && await ev(p, () => document.getElementById('newBest').classList.contains('hidden')), 'game over shows old best, no NEW!');
  for (const [u, name] of [['?mute=1&autostart=1&bot=1&speed=8&seed=2', 'bot'], ['?mute=1&autostart=1&speed=2&seed=2', '?speed'], ['?mute=1&autostart=1&level=1&seed=2', '?level'], ['?mute=1&autostart=1&night=1&bot=1&seed=2', '?night+bot']]) {
    await gotoGame(p, u);
    await untilPhase(p, 'playing');
    await ev(p, () => { MFM.debug.world.score = 99999; });
    await toOver(p);
    ls = await ev(p, () => __T.ls());
    check(ls['mfm:best_easy'] === '10', name + ' run never saves a best', 'best_easy=' + ls['mfm:best_easy']);
  }
  for (const [fn, name] of [['MFM.debug.setSpeed(2); MFM.debug.setSpeed(1)', 'debug.setSpeed()'], ['MFM.debug.setTimeLeft(50)', 'debug.setTimeLeft()'], ['MFM.debug.setBot(true); MFM.debug.setBot(false)', 'debug.setBot()']]) {
    await gotoGame(p, '?mute=1&seed=7');
    await startViaUi(p); await untilPhase(p, 'playing');
    await ev(p, f => { (0, eval)(f); MFM.debug.world.score = 77777; }, fn);
    await toOver(p);
    check(await ev(p, () => localStorage.getItem('mfm:best_easy')) === '10', name + ' taints the run (no best saved)');
  }
  await gotoGame(p, '?mute=1&seed=7');
  await p.click('#btnSettings'); await sleep(150);
  await p.click('#btnResetBest'); await sleep(100);
  check(await ev(p, () => localStorage.getItem('mfm:best_easy')) === '10', 'one tap on Reset only arms it');
  await p.click('#btnResetBest'); await sleep(150);
  ls = await ev(p, () => __T.ls());
  check(!ls['mfm:best_easy'] && !ls['mfm:best_normal'], 'second tap clears every best');
  await p.keyboard.press('Escape'); await sleep(150);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '0', 'title best shows 0 after reset');
  await p.click('#btnSettings'); await p.click('#btnResetBest'); await sleep(3300);
  check(await ev(p, () => document.getElementById('btnResetBest').textContent) === 'Reset', 'armed Reset disarms after 3 s');
  errCheck(p, 'settings');
  await p.context().close();
};

T.focus = async () => {
  const p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  await p.click('#btnMuteHud'); await sleep(100);
  const m0 = await ev(p, () => MFM.Game.settings.muted);
  const foc = await ev(p, () => document.activeElement && document.activeElement.id);
  const f0 = (await st(p)).flips;
  await p.keyboard.press('Space'); await sleep(250);
  const m1 = await ev(p, () => MFM.Game.settings.muted);
  check(m1 === m0, 'Space after clicking the sound button does not toggle sound again', 'focused=' + foc + ' muted ' + m0 + '→' + m1);
  await p.keyboard.press('Space'); await sleep(250);
  check((await st(p)).flips > f0, 'Space after clicking the sound button flips a card', 'flips Δ=' + ((await st(p)).flips - f0));
  await settle(p); await sleep(1200);
  await p.focus('#btnPause');
  await p.keyboard.press('Enter'); await sleep(250);
  const md = await mode(p);
  check(md === 'playing' || md === 'paused', 'Enter on focused pause button: single action', md);
  if (md === 'paused') { await p.click('#btnResume'); await sleep(200); }
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(300);
  await countStarts(p);
  await p.focus('#btnSettings'); await p.keyboard.press('Space'); await sleep(250);
  check(await visible(p, '#scrSettings') && (await ev(p, () => window.__starts)) === 0, 'Space on focused Settings opens Settings only');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.focus('#btnPlay'); await p.keyboard.press('Enter'); await sleep(300);
  check((await ev(p, () => window.__starts)) === 1, 'Enter on focused Play starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(300);
  await ev(p, () => { window.__starts = 0; });
  await p.focus('#btnPlay'); await p.keyboard.press('Space'); await sleep(300);
  check((await ev(p, () => window.__starts)) === 1, 'Space on focused Play starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  await untilPhase(p, 'playing');
  await p.keyboard.press('Escape'); await sleep(200);
  const fr = await ev(p, () => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Enter'); await sleep(250);
  check((await mode(p)) === 'playing', 'Enter on the focused Resume button resumes', 'focused=' + fr + ' mode=' + (await mode(p)));
  await p.keyboard.press('Escape'); await sleep(200);
  await ev(p, () => { window.__starts = 0; });
  await p.focus('#btnRestart'); await p.keyboard.press('Space'); await sleep(300);
  check((await ev(p, () => window.__starts)) === 1, 'Space on focused Restart starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  await untilPhase(p, 'playing');
  await toOver(p); await sleep(800);
  await ev(p, () => { window.__starts = 0; });
  await p.focus('#btnOverMenu'); await p.keyboard.press('Enter'); await sleep(300);
  check((await mode(p)) === 'title' && (await ev(p, () => window.__starts)) === 0, 'Enter on focused game-over Menu goes to title only');
  errCheck(p, 'focus');
  await p.context().close();
};

// --- image generation for the customisation test
async function makeImages(p) {
  const r = await p.evaluate(async () => {
    const c = document.createElement('canvas');
    const out = {};
    c.width = 300; c.height = 300; let g = c.getContext('2d');
    g.clearRect(0, 0, 300, 300); g.fillStyle = '#e33'; g.beginPath(); g.arc(150, 150, 110, 0, 7); g.fill();
    out.png = c.toDataURL('image/png');
    c.width = 640; c.height = 480; g = c.getContext('2d');
    const gr = g.createLinearGradient(0, 0, 640, 480); gr.addColorStop(0, '#3a6'); gr.addColorStop(1, '#36c'); g.fillStyle = gr; g.fillRect(0, 0, 640, 480);
    g.fillStyle = '#fc0'; g.fillRect(200, 140, 240, 200);
    out.jpg = c.toDataURL('image/jpeg', 0.9);
    c.width = 4000; c.height = 3000; g = c.getContext('2d');
    for (let i = 0; i < 40; i++) { g.fillStyle = 'hsl(' + i * 9 + ',70%,55%)'; g.fillRect(i * 100, 0, 100, 3000); }
    const id = g.getImageData(0, 0, 4000, 3000), d = id.data;
    let x = 12345; for (let i = 0; i < d.length; i += 4) { x = (x * 1103515245 + 12345) & 0x7fffffff; const n = (x % 41) - 20; d[i] += n; d[i + 1] += n; d[i + 2] += n; }
    g.putImageData(id, 0, 0);
    out.huge = c.toDataURL('image/jpeg', 0.85);
    return out;
  });
  const b = s => Buffer.from(s.split(',')[1], 'base64');
  return { png: b(r.png), jpg: b(r.jpg), huge: b(r.huge) };
}
async function pick(p, slotIdx, file) {
  const btn = p.locator('#slotGrid .slot').nth(slotIdx).locator('[data-act=pick]');
  const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 3000 }), btn.click()]);
  await fc.setFiles(file);
}
const toast = p => ev(p, () => { const t = document.getElementById('toast'); return t.classList.contains('hidden') ? '' : t.textContent; });

T.custom = async () => {
  const p = await newPage({}, '?mute=1&seed=7');
  await ev(p, () => localStorage.clear());
  await gotoGame(p, '?mute=1&seed=7');
  const img = await makeImages(p);
  await p.click('#btnCustomize'); await sleep(200);
  const slots = await ev(p, () => [...document.querySelectorAll('#slotGrid .slot h3')].map(h => h.textContent));
  check(slots.length === 3 && /Mango/.test(slots[0]) && /apple/i.test(slots[1]) && /Jungle/i.test(slots[2]), 'three picture slots (Mango, an apple pair, the jungle)', slots.join(', '));
  const prevs = await ev(p, () => [...document.querySelectorAll('#slotGrid .slot .prev')].map(e => { const i = e.querySelector('img'); return i ? i.getAttribute('src') : (e.querySelector('canvas') ? 'canvas' : ''); }));
  check(/frog_sit/.test(prevs[0]) && /apple_/.test(prevs[1]) && prevs[2] === 'canvas', 'default previews: Mango, an apple, the jungle scene', JSON.stringify(prevs));
  await pick(p, 1, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await sleep(300);
  let t = await toast(p);
  check(/picture file/i.test(t), 'non-image file → friendly error', t);
  check(await ev(p, () => !MFM.Assets.hasCustom('gem')), 'non-image leaves the slot unchanged');
  await pick(p, 1, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  await sleep(500);
  t = await toast(p);
  check(/could not be opened/i.test(t), 'corrupt image → friendly error', t);
  check(await ev(p, () => !localStorage.getItem('mfm:img_gem')), 'corrupt image saves nothing');
  await pick(p, 1, { name: 'apple.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => MFM.Assets.hasCustom('gem'), null, { timeout: 5000 }).catch(() => {});
  t = await toast(p);
  check(await ev(p, () => MFM.Assets.hasCustom('gem')) && /saved/i.test(t), 'PNG accepted for the apple pair', t);
  check(await ev(p, () => document.querySelectorAll('#slotGrid .slot')[1].querySelector('.tag').textContent.includes('Your picture')), 'apple slot tagged "Your picture"');
  check(await ev(p, () => localStorage.getItem('mfm:shape_gem')) === 'circle', 'apple picture is a round sticker');
  await pick(p, 0, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: img.jpg });
  await p.waitForFunction(() => MFM.Assets.hasCustom('hero'), null, { timeout: 5000 }).catch(() => {});
  check(await ev(p, () => localStorage.getItem('mfm:shape_hero')) === 'circle', 'opaque JPEG hero becomes a round sticker');
  await pick(p, 0, { name: 'cut.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => localStorage.getItem('mfm:shape_hero') === 'fit', null, { timeout: 5000 }).catch(() => {});
  check(await ev(p, () => localStorage.getItem('mfm:shape_hero')) === 'fit', 'transparent PNG hero stays whole');
  const t0 = Date.now();
  await pick(p, 2, { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: img.huge });
  await p.waitForFunction(() => MFM.Assets.hasCustom('wall'), null, { timeout: 15000 }).catch(() => {});
  const wall = await ev(p, () => ({ len: (localStorage.getItem('mfm:img_wall') || '').length, w: MFM.Assets.custom.wall && MFM.Assets.custom.wall.width, h: MFM.Assets.custom.wall && MFM.Assets.custom.wall.height }));
  check(wall.w <= 1600 && wall.h <= 1600 && wall.len > 0, '4000×3000 jungle photo is downscaled (≤1600 px) and saved', JSON.stringify(wall) + ' ' + (Date.now() - t0) + ' ms (input ' + (img.huge.length / 1e6).toFixed(1) + ' MB)');
  check(wall.len < 1.5e6, 'stored background is small enough for localStorage', (wall.len / 1e6).toFixed(2) + ' MB');
  await p.locator('#slotGrid .slot').nth(0).locator('[data-shape=circle]').click(); await sleep(150);
  check(await ev(p, () => localStorage.getItem('mfm:shape_hero')) === 'circle', '"Round" shape button works');
  await p.screenshot({ path: path.join(OUT, 'custom_slots.png') });
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await ev(p, () => { window.__drawn = {}; const o = MFM.Assets.sprite.bind(MFM.Assets); MFM.Assets.sprite = (k, w, h) => { window.__drawn[k] = (window.__drawn[k] || 0) + 1; return o(k, w, h); }; const ow = MFM.Game.renderer._customWall.bind(MFM.Game.renderer); MFM.Game.renderer._customWall = () => { const c = ow(); if (c) window.__drawn.wall = (window.__drawn.wall || 0) + 1; return c; }; });
  await startViaUi(p);
  await untilPhase(p, 'peek'); await sleep(600);
  const cg = await ev(p, () => ({ custom: MFM.debug.world.customEgg, n: MFM.debug.world.cards.filter(k => k.kind === 'custom').length, drawn: window.__drawn }));
  check(cg.custom && cg.n === 2, 'custom apple appears on the board as one pair', 'custom cards=' + cg.n);
  check((cg.drawn['custom:gem'] || 0) > 0, 'custom apple is drawn on the face-up cards');
  check((cg.drawn['custom:hero'] || 0) > 0, 'custom Mango is drawn');
  check((cg.drawn.wall || 0) > 0, 'custom jungle background is drawn');
  await p.screenshot({ path: path.join(OUT, 'custom_peek.png') });
  await untilPhase(p, 'playing');
  const ci = await ev(p, () => MFM.debug.world.cards.map((k, i) => k.kind === 'custom' ? i : -1).filter(i => i >= 0));
  const sc0 = (await st(p)).score;
  await clickCard(p, ci[0]); await sleep(60); await clickCard(p, ci[1]); await sleep(500);
  check((await st(p)).score === sc0 + 10, 'the custom pair can be matched', 'score Δ=' + ((await st(p)).score - sc0));
  // the custom apple flies into the basket like the others, and a firefly can glimpse it at night
  await settle(p);
  await ev(p, () => { MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.15); });
  await sleep(600);
  await p.screenshot({ path: path.join(OUT, 'custom_night.png') });
  await p.reload(); await p.waitForFunction(() => MFM.debug && MFM.debug.mode === 'title');
  check(await ev(p, () => ['hero', 'gem', 'wall'].every(s => MFM.Assets.hasCustom(s))), 'pictures persist across reload');
  check(await ev(p, () => MFM.debug.world.customEgg === true), 'title demo board uses the custom apple too');
  await p.click('#btnCustomize'); await sleep(200);
  await p.click('#btnResetAll'); await sleep(300);
  const after = await ev(p, () => ({ has: ['hero', 'gem', 'wall'].filter(s => MFM.Assets.hasCustom(s)), keys: Object.keys(__T.ls()).filter(k => /img_|shape_/.test(k)) }));
  check(after.has.length === 0 && after.keys.length === 0, 'Reset all removes every picture', JSON.stringify(after));
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await startViaUi(p);
  check(await ev(p, () => !MFM.debug.world.customEgg && MFM.debug.world.cards.every(k => k.kind !== 'custom')), 'after reset the board has no custom apple');
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnCustomize'); await sleep(200);
  await pick(p, 1, { name: 'apple.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => MFM.Assets.hasCustom('gem'), null, { timeout: 5000 }).catch(() => {});
  await p.locator('#slotGrid .slot').nth(1).locator('[data-act=reset]').click(); await sleep(200);
  check(await ev(p, () => !MFM.Assets.hasCustom('gem') && !localStorage.getItem('mfm:img_gem')), 'single-slot Reset works');
  // a full storage: the picture is refused with a friendly message and nothing half-saved
  await ev(p, () => { const o = Storage.prototype.setItem; window.__restoreSet = () => { Storage.prototype.setItem = o; }; Storage.prototype.setItem = function (k, v) { if (/img_/.test(k)) { const e = new DOMException('full', 'QuotaExceededError'); throw e; } return o.call(this, k, v); }; });
  await pick(p, 1, { name: 'apple.png', mimeType: 'image/png', buffer: img.png });
  await sleep(800);
  t = await toast(p);
  check(/Not enough room/i.test(t) && await ev(p, () => !MFM.Assets.hasCustom('gem')), 'storage full → friendly "Not enough room" message, slot unchanged', t);
  await ev(p, () => window.__restoreSet());
  // filter out the expected console warning about the quota
  p.errors = p.errors.filter(e => !/localStorage full/.test(e));
  errCheck(p, 'custom');
  await p.context().close();
};

const SIZES = [
  { n: 'desktop 1920×1080', vp: [1920, 1080], dpr: 1 },
  { n: 'laptop 1280×720', vp: [1280, 720], dpr: 1 },
  { n: 'iPhone SE landscape', vp: [667, 375], dpr: 2, touch: true, insets: [0, 0, 0, 0] },
  { n: 'iPhone 14 landscape', vp: [844, 390], dpr: 3, touch: true, insets: [0, 47, 21, 47] },
  { n: 'iPhone 14 portrait', vp: [390, 844], dpr: 3, touch: true, insets: [47, 0, 34, 0], upright: true },
  { n: 'iPad landscape', vp: [1024, 768], dpr: 2, touch: true, insets: [24, 0, 20, 0] },
  { n: 'iPad portrait', vp: [768, 1024], dpr: 2, touch: true, insets: [24, 0, 20, 0] },
  { n: 'iPad Pro landscape', vp: [1366, 1024], dpr: 2, touch: true, insets: [24, 0, 20, 0] },
  { n: 'iPad Pro portrait', vp: [1024, 1366], dpr: 2, touch: true, insets: [24, 0, 20, 0] }
];
T.layout = async () => {
  for (const S of SIZES) {
    group = S.n;
    const p = await newPage({ viewport: { width: S.vp[0], height: S.vp[1] }, deviceScaleFactor: S.dpr, hasTouch: !!S.touch, isMobile: !!S.touch }, '?mute=1&seed=7');
    await p.waitForFunction(() => MFM.debug.mode === 'title');
    await sleep(400);
    const W = S.vp[0], H = S.vp[1];
    const inView = r => r && r.l >= -0.5 && r.t >= -0.5 && r.r <= W + 0.5 && r.b <= H + 0.5;
    const click = sel => S.touch ? p.tap(sel) : p.click(sel);
    const panelCheck = async (scr, label) => {
      const r = await ev(p, s => { const e = document.querySelector(s + ' .panel, ' + s + ' .title-wrap, ' + s + ' .box'); const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth }; }, scr);
      check(inView(r), label + ' panel inside the viewport', `[${r.l.toFixed(0)},${r.t.toFixed(0)}–${r.r.toFixed(0)},${r.b.toFixed(0)}]`);
      check(r.sw <= r.cw + 1, label + ' panel has no horizontal overflow', r.sw + '>' + r.cw);
      const btns = await ev(p, s => [...document.querySelectorAll(s + ' button')].filter(b => b.offsetParent).map(b => { b.scrollIntoView({ block: 'nearest' }); const q = b.getBoundingClientRect(); const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { id: b.id || b.textContent.trim().slice(0, 14), l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height, hit: !!hit && (b === hit || b.contains(hit)) }; }), scr);
      const bad = btns.filter(b => !inView(b) || !b.hit);
      check(bad.length === 0, label + ' every button visible & hittable (after scrolling)', bad.map(b => b.id).join(', '));
      if (S.touch) { const small = btns.filter(b => b.h < 30 || b.w < 30); check(small.length === 0, label + ' touch targets ≥ 30 px', small.map(b => b.id + ' ' + b.w.toFixed(0) + '×' + b.h.toFixed(0)).join(', ')); }
      if (r.sh > r.ch + 1) info(label + ' panel scrolls (' + r.sh + ' > ' + r.ch + ')');
      await ev(p, s => { const e = document.querySelector(s + ' .panel'); if (e) e.scrollTop = 0; }, scr);
    };
    await panelCheck('#scrTitle', 'title');
    for (const [btn, scr] of [['#btnHow', '#scrHow'], ['#btnSettings', '#scrSettings'], ['#btnCustomize', '#scrCustom']]) {
      await click(btn); await sleep(350);
      check(await visible(p, scr), scr.slice(4) + ' opens');
      await panelCheck(scr, scr.slice(4));
      await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_' + scr.slice(4) + '.png') });
      await click(scr + ' .btn-back'); await sleep(350);
      check(await visible(p, '#scrTitle'), scr.slice(4) + ' → back to title');
    }
    const pg0 = await ev(p, () => ({ sw: document.documentElement.scrollWidth, bw: window.innerWidth, sx: window.scrollX }));
    check(pg0.sw <= pg0.bw && pg0.sx === 0, 'no horizontal page scroll on the menus', JSON.stringify(pg0));
    // game
    await click('#btnPlay');
    await p.waitForFunction(() => MFM.debug.mode === 'playing');
    await sleep(200);
    const rot = await visible(p, '#rotate');
    if (S.upright) {
      check(rot, 'upright phone: "turn sideways" prompt shown while playing');
      const frozen = await ev(p, async () => { const a = MFM.debug.world.t; await new Promise(r => setTimeout(r, 400)); return MFM.debug.world.t - a; });
      check(frozen === 0, 'game waits (frozen) behind the rotate prompt', 'Δt=' + frozen.toFixed(3));
      await panelCheck('#rotate', 'rotate prompt');
      await p.tap('#btnRotateOk'); await sleep(300);
      check(!(await visible(p, '#rotate')), 'rotate prompt dismissible ("Play upright anyway")');
      await p.keyboard.press('Escape'); await sleep(150);
      await p.tap('#btnPauseMenu'); await sleep(300);
      await p.tap('#btnPlay'); await sleep(300);
      check(!(await visible(p, '#rotate')), 'once dismissed, the prompt stays away for this session');
      // rotating the phone to landscape removes the need for it anyway
    } else {
      check(!rot, 'no rotate prompt on ' + (S.touch ? (Math.min(W, H) >= 600 ? 'a tablet' : 'a landscape phone') : 'desktop'));
    }
    for (const lv of [0, 3]) {
      if (lv) { await ev(p, l => MFM.debug.gotoLevel(l), lv); }
      await untilPhase(p, 'playing'); await sleep(250);
      const L = await ev(p, () => {
        const cards = __T.cards();
        const hud = [...document.querySelectorAll('#hud button')].map(b => { const r = b.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, id: b.id }; });
        const hits = cards.map(c => { const pts = [[c.x, c.y], [c.l + 3, c.t + 3], [c.r - 3, c.b - 3]]; return pts.every(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e || e.id !== 'game') return false; const R = MFM.Game.renderer, cr = document.getElementById('game').getBoundingClientRect(); const [lx, ly] = R.toLogical(x - cr.left, y - cr.top); return MFM.debug.world.cardAt(lx, ly) === c.i; }); });
        return { cards, hud, hits, canvasHud: __T.hudRects(), cardMin: Math.min(...cards.map(c => Math.min(c.r - c.l, c.b - c.t))) };
      });
      const off = L.cards.filter(c => !inView({ l: c.l, t: c.t, r: c.r, b: c.b }));
      check(off.length === 0, 'L' + lv + ' all cards fully on screen', off.map(c => c.i).join(','));
      const notHit = L.hits.map((h, i) => h ? -1 : i).filter(i => i >= 0);
      check(notHit.length === 0, 'L' + lv + ' every card tappable (centre + corners map to that card)', notHit.join(','));
      const ov = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      const circ = (h, c) => { const cx = (h.l + h.r) / 2, cy = (h.t + h.b) / 2, rad = (h.r - h.l) / 2; const dx = Math.max(c.l - cx, 0, cx - c.r), dy = Math.max(c.t - cy, 0, cy - c.b); return Math.hypot(dx, dy) - rad; };
      const hudCard = L.hud.filter(h => L.cards.some(c => circ(h, c) < 0));
      check(hudCard.length === 0, 'L' + lv + ' HUD buttons never cover a card', hudCard.map(h => h.id).join(','));
      const hudHud = L.hud.filter(h => Object.values(L.canvasHud).some(c => ov(h, c)));
      check(hudHud.length === 0, 'L' + lv + ' HUD buttons do not overlap score / sun-clock / apple counter', hudHud.map(h => h.id).join(',') + ' ' + JSON.stringify(L.hud.map(h => [h.l | 0, h.t | 0, h.r | 0, h.b | 0])) + ' apples=' + JSON.stringify(Object.values(L.canvasHud.apples).map(v => v | 0)));
      const chOff = Object.entries(L.canvasHud).filter(([, r]) => !inView(r));
      check(chOff.length === 0, 'L' + lv + ' canvas HUD (score, sun-clock, apple counter) on screen', chOff.map(([k]) => k).join(','));
      const hudCardsOv = Object.entries(L.canvasHud).filter(([, r]) => L.cards.some(c => ov(r, c)));
      check(hudCardsOv.length === 0, 'L' + lv + ' canvas HUD never covers a card', hudCardsOv.map(([k]) => k).join(','));
      check(L.hud.every(h => inView(h)), 'L' + lv + ' HUD buttons on screen');
      if (S.touch) check(L.cardMin >= (S.upright ? 28 : 40), 'L' + lv + ' smallest card ≥ ' + (S.upright ? 28 : 40) + ' css px for a child\'s finger', L.cardMin.toFixed(1) + ' px');
      else info('L' + lv + ' smallest card ' + L.cardMin.toFixed(1) + ' px');
      if (lv === 3) await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_misty.png') });
    }
    if (S.insets && S.insets.some(v => v > 0)) {
      const [it, ir, ib, il] = S.insets;
      await ev(p, ins => { const st = document.createElement('style'); st.id = '__ins'; st.textContent = '#safeProbe{padding:' + ins.map(v => v + 'px').join(' ') + ' !important}'; document.head.appendChild(st); MFM.Game.relayout(); }, S.insets);
      await sleep(200);
      const H2 = await ev(p, () => __T.hudRects());
      const bad = Object.entries(H2).filter(([, r]) => r.l < il - 0.5 || r.t < it - 0.5 || r.r > W - ir + 0.5);
      check(bad.length === 0, 'canvas HUD inside simulated safe area ' + JSON.stringify(S.insets), bad.map(([k, r]) => k + JSON.stringify([r.l | 0, r.t | 0, r.r | 0])).join(' '));
      const cardsIn = await ev(p, ([il, ir]) => __T.cards().every(c => c.l >= il - 0.5 && c.r <= window.innerWidth - ir + 0.5), [il, ir]);
      check(cardsIn, 'cards inside simulated left/right safe area');
      await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_insets.png') });
      await ev(p, () => { document.getElementById('__ins').remove(); MFM.Game.relayout(); });
    }
    const lastI = await ev(p, () => MFM.debug.world.cards.length - 1);
    const fl = (await st(p)).flips;
    await clickCard(p, lastI, S.touch ? 'touch' : 'mouse'); await sleep(250);
    check((await st(p)).flips === fl + 1, 'real ' + (S.touch ? 'tap' : 'click') + ' on the bottom-right card flips it');
    // night: the board is still readable (night layer drawn) and cards still tappable
    await settle(p); await sleep(1100);
    await ev(p, () => MFM.debug.setTimeLeft(MFM.debug.world.timeLimit * 0.1));
    await sleep(300);
    const fl2 = (await st(p)).flips;
    const i0 = await ev(p, () => MFM.debug.world.cards.findIndex(k => k.state === 'down'));
    await clickCard(p, i0, S.touch ? 'touch' : 'mouse'); await sleep(250);
    check((await st(p)).flips === fl2 + 1, 'at night a ' + (S.touch ? 'tap' : 'click') + ' still flips a card');
    await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_night.png') });
    await click('#btnPause'); await sleep(300);
    await panelCheck('#scrPause', 'pause');
    await click('#btnResume'); await sleep(200);
    await toOver(p); await sleep(500);
    await panelCheck('#scrOver', 'over');
    await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_over.png') });
    const sz = await ev(p, () => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, bw: window.innerWidth, bh: window.innerHeight }));
    check(sz.sw <= sz.bw && sz.sh <= sz.bh, 'no page scroll/overflow', JSON.stringify(sz));
    errCheck(p, 'layout');
    await p.context().close();
  }
  // rotating an upright phone to landscape: the prompt goes away and the game continues
  group = 'rotate';
  const q = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, '?mute=1&seed=7');
  await q.tap('#btnPlay'); await sleep(400);
  check(await visible(q, '#rotate'), 'upright phone: prompt shown');
  await q.setViewportSize({ width: 844, height: 390 }); await sleep(500);
  check(!(await visible(q, '#rotate')), 'turning to landscape hides the prompt');
  const t1 = await ev(q, () => MFM.debug.world.t); await sleep(400);
  check((await ev(q, () => MFM.debug.world.t)) > t1, 'the game runs again after rotating');
  const L2 = await ev(q, () => __T.cards().every(c => c.l >= 0 && c.r <= innerWidth && c.t >= 0 && c.b <= innerHeight));
  check(L2, 'after rotating every card is on screen');
  // bot / title on an upright phone never show the prompt
  await gotoGame(q, '?mute=1&seed=7&autostart=1&bot=1');
  await q.setViewportSize({ width: 390, height: 844 }); await sleep(500);
  check(!(await visible(q, '#rotate')), 'bot run on an upright phone: no prompt');
  errCheck(q, 'rotate');
  await q.context().close();
  group = '';
};

T.long = async () => {
  const p = await newPage({}, '?mute=1&autostart=1&bot=1&speed=16&seed=9&autorestart=1');
  const t0 = Date.now();
  let maxP = 0, maxFx = 0, maxLevel = 0, maxFF = 0, maxFFArr = 0, badSky = false, mem0 = null, mem1 = null;
  const memNow = () => ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : null);
  await sleep(2000);
  mem0 = await memNow();
  const gameT0 = await ev(p, () => MFM.debug.world.t);
  let gameT = 0, lastT = gameT0;
  while (Date.now() - t0 < LONG_S * 1000) {
    await sleep(2000);
    const s = await ev(p, () => { const s = MFM.debug.getState(), w = MFM.debug.world; return { t: w.t, level: s.level, particles: s.particles, fx: s.fx, games: MFM.debug.stats.games, errs: MFM.debug.stats.errors.length, mode: s.mode, ff: w.fireflies.filter(f => f.state !== 'leave').length, ffArr: w.fireflies.length, sun: s.sun01, dark: s.dark }; });
    gameT += s.t >= lastT ? s.t - lastT : s.t; lastT = s.t;
    maxP = Math.max(maxP, s.particles); maxFx = Math.max(maxFx, s.fx); maxLevel = Math.max(maxLevel, s.level);
    maxFF = Math.max(maxFF, s.ff); maxFFArr = Math.max(maxFFArr, s.ffArr);
    if (!(s.sun >= 0 && s.sun <= 1 && s.dark >= 0 && s.dark <= 0.62 + 1e-9)) badSky = true;
  }
  mem1 = await memNow();
  const fin = await ev(p, () => ({ st: MFM.debug.stats, cache: MFM.Assets._cache.size, bg: Object.keys(MFM.Game.renderer._bgCache).length }));
  info('long run: ' + (gameT / 60).toFixed(1) + ' min of game time in ' + LONG_S + ' s; games=' + fin.st.games + ' scores=' + JSON.stringify(fin.st.scores.slice(0, 8)) + ' levels=' + JSON.stringify(fin.st.levels.slice(0, 8)) + ' max level now=' + maxLevel);
  check(gameT > 180, 'long bot run covers several minutes of game time', (gameT / 60).toFixed(1) + ' min');
  check(fin.st.errors.length === 0, 'long bot run: no frame errors', fin.st.errors.slice(0, 2).join(' | '));
  errCheck(p, 'long bot run');
  check(maxLevel >= 2 || fin.st.levels.some(l => l >= 2), 'long bot run: seasons progress', 'max level=' + Math.max(maxLevel, ...fin.st.levels, 0));
  check(maxP <= 260, 'weather particles bounded (≤ 260)', 'max=' + maxP);
  check(maxFx < 200, 'juice fx (texts + rings) bounded', 'max=' + maxFx);
  check(maxFF <= 3 && maxFFArr <= 12, 'fireflies bounded (≤ 3 active)', 'active max=' + maxFF + ' array max=' + maxFFArr);
  check(!badSky, 'sun01 ∈ [0,1], dark ∈ [0, 0.62] throughout');
  check(fin.cache < 400, 'sprite cache stays small (< 400 rasterized sprites)', 'size=' + fin.cache + ' bg=' + fin.bg);
  if (mem0 != null && mem1 != null) check(mem1 < mem0 * 2.5 + 20e6, 'no memory blow-up', (mem0 / 1e6).toFixed(1) + ' → ' + (mem1 / 1e6).toFixed(1) + ' MB');
  check(await ev(p, () => !localStorage.getItem('mfm:best_easy') && !localStorage.getItem('mfm:best_normal') && !localStorage.getItem('mfm:best_hard')), 'long bot run never saved a best score');
  await p.context().close();

  // a weak bot at night (?night=1): fireflies + glimpses under speed 16, game overs → auto restart
  const q = await newPage({}, '?mute=1&autostart=1&bot=1&speed=16&skill=0.2&seed=4&autorestart=1&night=1');
  let maxGl = 0, maxQFF = 0, maxQP = 0;
  const tq = Date.now();
  while (Date.now() - tq < Math.max(20, LONG_S / 2) * 1000) {
    await sleep(1000);
    const s = await ev(q, () => ({ gl: MFM.debug.world.stats.glimpses, ff: MFM.debug.world.fireflies.filter(f => f.state !== 'leave').length, p: MFM.debug.getState().particles, games: MFM.debug.stats.games }));
    maxGl = Math.max(maxGl, s.gl); maxQFF = Math.max(maxQFF, s.ff); maxQP = Math.max(maxQP, s.p);
  }
  for (let i = 0; i < 3; i++) {
    const g0 = await ev(q, () => MFM.debug.stats.games);
    await q.waitForFunction(() => MFM.debug.mode === 'playing' && MFM.debug.world.phase === 'playing', null, { timeout: 15000 }).catch(() => {});
    await ev(q, () => { MFM.debug.world.timeLeft = 0.05; });
    await q.waitForFunction(n => MFM.debug.stats.games > n, g0, { timeout: 15000 }).catch(() => {});
  }
  await sleep(1500);
  const h = await ev(q, () => ({ st: MFM.debug.stats, mode: MFM.debug.mode, ls: Object.keys(__T.ls()).filter(k => k.startsWith('mfm:best')) }));
  check(maxGl > 0, 'night bot run: fireflies give glimpses at speed 16', 'max glimpses in a game=' + maxGl);
  check(maxQFF <= 3 && maxQP <= 260, 'night bot run: fireflies ≤ 3, particles ≤ 260', 'ff=' + maxQFF + ' particles=' + maxQP);
  check(h.st.games >= 3 && h.mode === 'playing', 'game overs → auto restart', 'games=' + h.st.games + ' scores=' + JSON.stringify(h.st.scores.slice(0, 8)));
  check(h.st.errors.length === 0, 'night bot run: no frame errors', h.st.errors.slice(0, 2).join(' | '));
  check(h.ls.length === 0, 'night bot run: no best saved', h.ls.join(','));
  errCheck(q, 'night bot');
  await q.context().close();
};

// shared extras (volume slider, Score Card, audio chain): the repo's own checker, run from the repo root
T.extras = () => new Promise(resolve => {
  const script = path.join(REPO, 'shared', 'daily-mobile', 'test_extras.js');
  if (!fs.existsSync(script)) { check(false, 'shared/daily-mobile/test_extras.js exists'); resolve(); return; }
  const ch = spawn(process.execPath, [script, path.relative(REPO, GAME_DIR)], { cwd: REPO, env: process.env });
  let out = '';
  ch.stdout.on('data', d => { out += d; });
  ch.stderr.on('data', d => { out += d; });
  ch.on('close', code => {
    const lines = out.split('\n');
    const passN = lines.filter(l => l.startsWith('PASS')).length, fails = lines.filter(l => l.startsWith('FAIL'));
    fails.forEach(l => console.log('  ' + l));
    check(code === 0 && fails.length === 0, 'node shared/daily-mobile/test_extras.js projects/daily-game/frog-jungle-match', passN + ' passed, ' + fails.length + ' failed, exit ' + code);
    resolve();
  });
});

// ---------------------------------------------------------------- main
server.listen(0, '127.0.0.1', async () => {
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch();
  const order = ['static', 'boot', 'input', 'rules', 'night', 'fireflies', 'pause', 'settings', 'focus', 'custom', 'layout', 'long', 'extras'];
  for (const name of order) {
    if (ONLY && !ONLY.includes(name)) continue;
    console.log('\n=== ' + name + ' ===');
    group = '';
    try { await T[name](); }
    catch (e) { check(false, name + ' crashed', String(e && e.message || e).split('\n')[0]); }
  }
  await browser.close();
  server.close();
  console.log('\n' + pass + ' passed, ' + fail + ' failed');
  if (fail) { console.log('Failures:'); failures.forEach(f => console.log('  - ' + f)); }
  fs.writeFileSync(path.join(OUT, 'summary.json'), JSON.stringify({ pass, fail, failures }, null, 2));
  process.exit(fail ? 1 : 0);
});
