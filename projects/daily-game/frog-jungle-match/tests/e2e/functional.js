// Functional QA suite for Mango's Firefly Match (report-only: it never edits game/).
// Usage: node tests/e2e/functional.js [--only=name,name] [--long=60]
// Suites: boot input rules shield pause settings focus custom layout long (shield = the bubble twist that replaced the fork's combo).
// Serves game/ itself on a free port, prints PASS/FAIL per check, exits 1 on any failure.
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.join(__dirname, '..', '..', 'game');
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
      return { i, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, l: a.x, t: a.y, r: b.x, b: b.y, state: k.state, kind: k.kind, seen: k.seen };
    },
    cards() { return MFM.debug.world.cards.map((_, i) => this.card(i)); },
    // index pairs of face-down cards grouped by kind
    pairs() {
      const m = {};
      MFM.debug.world.cards.forEach((k, i) => { if (k.state === 'down') (m[k.kind] = m[k.kind] || []).push(i); });
      return Object.values(m).filter(a => a.length === 2);
    },
    // two face-down cards of different kinds, both never seen (or both seen if wantSeen)
    missPair(wantSeen) {
      const cs = MFM.debug.world.cards;
      for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
        const A = cs[a], B = cs[b];
        if (A.state === 'down' && B.state === 'down' && A.kind !== B.kind && (wantSeen ? (A.seen || B.seen) : (!A.seen && !B.seen))) return [a, b];
      }
      return null;
    },
    rect(sel) { const e = document.querySelector(sel); if (!e) return null; const r = e.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, w: r.width, h: r.height }; },
    ls() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; }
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
  p.on('requestfailed', r => p.errors.push('request failed ' + r.url()));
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
const st = p => ev(p, () => { const w = MFM.debug.world; return { phase: w.phase, phaseT: w.phaseT, score: w.score, streak: w.streak, eggs: w.eggs, shield: w.shield, shield01: w.shield01, level: w.level, season: w.season, timeLeft: w.timeLeft, timeLimit: w.timeLimit, flips: w.stats.flips, matches: w.stats.matches, misses: w.stats.misses, brokenMisses: w.stats.brokenMisses, blocks: w.stats.blocks, shields: w.stats.shields, cursor: w.cursor, cursorOn: w.cursorOn, cols: w.cols, mode: MFM.debug.mode }; });
// world events are drained by the game every frame: record them in the page with a wrapper on drainEvents
const recordEvents = p => ev(p, () => { window.__ev = []; const w = MFM.debug.world; if (w.__rec) return; w.__rec = true; const o = w.drainEvents.bind(w); w.drainEvents = () => { const e = o(); for (const x of e) window.__ev.push(x); return e; }; });
const events = (p, type) => ev(p, t => (window.__ev || []).filter(e => !t || e.type === t), type);
// make a miss that costs time (one card already seen) — returns [seenIdx, otherIdx]
async function costlyMiss(p) {
  const mp = await ev(p, () => __T.missPair(false));
  // first look at both (free miss), let them close, then pair one of them with a never-seen card of another kind
  await clickCard(p, mp[0]); await sleep(60); await clickCard(p, mp[1]); await sleep(300);
  await p.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state === 'down' && MFM.debug.world.cards[i].flip < 0.05), mp, { timeout: 4000 }).catch(() => {});
  await settle(p);
  const kd = await ev(p, i => MFM.debug.world.cards[i].kind, mp[0]);
  const o = await ev(p, ([i, k]) => MFM.debug.world.cards.findIndex((c, j) => j !== i && c.state === 'down' && c.kind !== k && !c.seen), [mp[0], kd]);
  return { first: mp, pair: [mp[0], o] };
}
const visible = (p, sel) => p.isVisible(sel);
// fast-forward the world without tainting the run (Game.speed directly, not setSpeed)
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
function errCheck(p, name) { check(p.errors.length === 0, name + ': zero console/page errors', p.errors.slice(0, 3).join(' | ')); }

// ---------------------------------------------------------------- tests
const T = {};

T.boot = async () => {
  const p = await newPage({}, null);
  const t0 = Date.now();
  await gotoGame(p, '?mute=1&seed=7');
  await p.waitForFunction(() => MFM.debug.mode === 'title', null, { timeout: 10000 });
  check(true, 'boots to title', (Date.now() - t0) + ' ms');
  check((await p.title()) === "Mango's Firefly Match", 'document title', await p.title());
  check(await visible(p, '#scrTitle'), 'title screen visible');
  check(!(await visible(p, '#hud')), 'HUD hidden on title');
  await sleep(1500);
  const s = await ev(p, () => MFM.debug.world.t);
  check(s > 0.5, 'attract demo world runs on title', 't=' + s.toFixed(2));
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
  // Esc on the bare title does nothing
  await p.keyboard.press('Escape'); await sleep(150);
  check(await visible(p, '#scrTitle') && (await mode(p)) === 'title', 'Esc on title is harmless');
  // pause menu + its sub settings + back
  await startViaUi(p);
  check(await visible(p, '#hud') && !(await visible(p, '#scrTitle')), 'Play starts the game and shows HUD');
  await p.click('#btnPause'); await sleep(250);
  check(await visible(p, '#scrPause') && (await mode(p)) === 'paused', 'HUD pause button opens Pause');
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
  let starts = await ev(p, () => { window.__starts = 0; const o = MFM.Game.startGame; MFM.Game.startGame = function () { window.__starts++; return o.apply(this, arguments); }; return 0; });
  await p.click('#btnRestart'); await sleep(300);
  starts = await ev(p, () => window.__starts);
  check(starts === 1 && (await mode(p)) === 'playing', 'Pause → Restart starts exactly one new game', 'starts=' + starts);
  // game over panel + back
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 }).catch(() => {});
  await sleep(800);
  check(await visible(p, '#scrOver'), 'Game Over panel opens');
  await p.click('#btnOverMenu'); await sleep(300);
  check((await mode(p)) === 'title' && await visible(p, '#scrTitle'), 'Game Over → Menu → title');
  await p.screenshot({ path: path.join(OUT, 'boot_title.png') });
  errCheck(p, 'menus');
  await p.context().close();
};

T.input = async () => {
  // ---- mouse
  let p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing');
  await sleep(300);
  let s0 = await st(p);
  const c0 = await clickCard(p, 0); await sleep(200);
  let c = await ev(p, () => __T.card(0));
  check(c.state === 'up', 'mouse click on card 0 flips it', 'state=' + c.state);
  // clicking the same (face-up) card again does nothing
  await clickCard(p, 0); await sleep(100);
  check((await st(p)).flips === s0.flips + 1, 'second click on the open card is ignored');
  // the gap between cards is split between neighbours by design (tapPad = half the gap); a click on Puffle / the
  // empty floor (outside the board) must flip nothing
  const off = await ev(p, () => __T.pt(92, 420));
  const f1 = (await st(p)).flips;
  await p.mouse.click(off.x, off.y); await sleep(100);
  check((await st(p)).flips === f1, 'click outside the board (on Puffle) flips nothing');
  // HUD buttons never flip cards
  await settle(p);
  await ev(p, () => { MFM.debug.world.cards.forEach(k => { if (k.state === 'up') { /* leave */ } }); });
  const f2 = (await st(p)).flips;
  await p.click('#btnMuteHud'); await sleep(150);
  await p.click('#btnMuteHud'); await sleep(150);
  check((await st(p)).flips === f2 && (await mode(p)) === 'playing', 'clicking the HUD sound button flips no card');
  await p.click('#btnPause'); await sleep(150);
  check((await st(p)).flips === f2, 'clicking the HUD pause button flips no card');
  // click on a card through the pause overlay does nothing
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
  check(s1.cursorOn && s1.cursor === s0.cursor, 'first arrow press only shows the highlight', 'cursor=' + s1.cursor);
  await p.keyboard.press('ArrowRight'); await sleep(60);
  await p.keyboard.press('ArrowDown'); await sleep(60);
  s1 = await st(p);
  check(s1.cursor === s0.cursor + 1 + s1.cols, 'arrows move the highlight (→ then ↓)', 'cursor=' + s1.cursor);
  await p.keyboard.press('KeyA'); await p.keyboard.press('KeyW'); await sleep(60);
  check((await st(p)).cursor === s0.cursor, 'WASD moves the highlight', 'cursor=' + (await st(p)).cursor);
  for (let i = 0; i < 10; i++) await p.keyboard.press('ArrowLeft');
  check((await st(p)).cursor === 0, 'highlight clamps at the edge');
  await p.keyboard.press('Space'); await sleep(250);
  check((await ev(p, () => __T.card(0))).state === 'up', 'Space flips the highlighted card');
  await p.keyboard.press('ArrowRight'); await sleep(40);
  await p.keyboard.press('Enter'); await sleep(400);
  const s2 = await st(p);
  check(s2.flips === s0.flips + 2, 'Enter flips the second highlighted card', 'flips=' + s2.flips);
  // key repeat does not flip
  await settle(p); await sleep(1200);
  const f3 = (await st(p)).flips;
  await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowRight');
  await p.keyboard.down('Space'); await p.keyboard.down('Space'); await p.keyboard.down('Space'); await p.keyboard.up('Space'); await sleep(100);
  check((await st(p)).flips === f3 + 1, 'held Space (auto-repeat) flips only once', 'flips Δ=' + ((await st(p)).flips - f3));
  // a mouse click hides the ring? (touch only) — a mouse click keeps working with keyboard
  errCheck(p, 'keyboard');
  await p.context().close();

  // ---- touch
  p = await newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  const coarse = await ev(p, () => MFM.Game.isTouch);
  check(coarse, 'touch context detected as touch device');
  await p.tap('#btnPlay');
  await p.waitForFunction(() => MFM.debug.mode === 'playing', null, { timeout: 5000 });
  // ghost click after tapping Play must not land on anything
  await sleep(700);
  check((await mode(p)) === 'playing' && !(await visible(p, '#scrPause')), 'tap on Play: no ghost click opens anything');
  // a tap right when "Go!" appears
  await ev(p, () => { MFM.Game.speed = 6; });
  await p.waitForFunction(() => MFM.debug.world.phase === 'peek', null, { timeout: 15000, polling: 'raf' });
  await ev(p, () => { MFM.Game.speed = 1; });
  await p.waitForFunction(() => MFM.debug.world.phase === 'playing', null, { timeout: 5000, polling: 'raf' });
  const go = await ev(p, () => { const k = MFM.debug.world.cards[5]; return { phaseT: MFM.debug.world.phaseT, flip: k.flip, c: __T.card(5) }; });
  await p.touchscreen.tap(go.c.x, go.c.y); await sleep(250);
  const goSt = await ev(p, () => ({ state: MFM.debug.world.cards[5].state, phaseT: MFM.debug.world.phaseT }));
  check(goSt.state === 'up', 'touch tap right when "Go!" appears flips the card', 'tapped at phaseT≈' + go.phaseT.toFixed(3) + 's, flip was ' + go.flip.toFixed(2));
  // touch tap on another card → pair judged
  await p.touchscreen.tap((await ev(p, () => __T.card(0))).x, (await ev(p, () => __T.card(0))).y); await sleep(300);
  check((await st(p)).flips === 2, 'second touch tap flips a second card', 'flips=' + (await st(p)).flips);
  // tapping the HUD pause button by touch pauses and flips nothing
  await settle(p); await sleep(1200);
  const f4 = (await st(p)).flips;
  await p.tap('#btnPause'); await sleep(300);
  check((await mode(p)) === 'paused' && (await st(p)).flips === f4, 'touch on HUD pause pauses, flips nothing');
  await p.tap('#btnResume'); await sleep(700);
  check((await mode(p)) === 'playing' && !(await visible(p, '#scrPause')), 'touch on Resume: no ghost click re-pauses');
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
  // a pointerdown during the deal / peek is ignored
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
  check(await ev(p, () => !('mult' in MFM.debug.world) && !('combo01' in MFM.debug.world)), 'fork combo fields are gone (no mult / combo01)');
  await recordEvents(p);
  let s0 = await st(p);
  check(s0.eggs === 0 && !s0.shield && s0.shield01 === 0, 'a new game starts with 0 eggs and no shield', JSON.stringify({ eggs: s0.eggs, shield: s0.shield }));
  await matchPair(p); await sleep(150);
  let s1 = await st(p);
  check(s1.score === s0.score + 10 && s1.streak === 1 && s1.eggs === 2, 'first match: +10, streak 1, 2 eggs', 'score=' + s1.score + ' eggs=' + s1.eggs);
  check(Math.abs(s1.shield01 - 0.2) < 1e-9, 'shield meter = 0.2 after 2 eggs', String(s1.shield01));
  const me = (await events(p, 'match'))[0];
  check(me && me.score === 10 && me.brave === false && me.eggs === 2, 'match event {score:10, brave:false, eggs:2}', JSON.stringify(me && { score: me.score, brave: me.brave, eggs: me.eggs }));
  await settle(p);
  await ev(p, () => { MFM.debug.world.timeLeft = 50; });
  const t0 = 50;
  await matchPair(p); await sleep(150);
  let s2 = await st(p);
  check(s2.score === s1.score + 10, 'second match in a row is still +10 (no combo multiplier)', 'Δ=' + (s2.score - s1.score));
  check(s2.timeLeft > t0 - 1 + 5, 'match adds time (+6 s on Easy)', 'before=' + t0.toFixed(1) + ' after=' + s2.timeLeft.toFixed(1));
  await settle(p);
  const s3 = await st(p);
  // unlucky first look: unseen pair → nothing lost
  const mp = await ev(p, () => __T.missPair(false));
  await clickCard(p, mp[0]); await sleep(60); await clickCard(p, mp[1]); await sleep(400);
  let s4 = await st(p);
  check(s4.misses === 1 && s4.brokenMisses === 0 && s4.score === s3.score && s4.timeLeft > s3.timeLeft - 1, 'miss on two never-seen cards is free', 'lost≈' + (s3.timeLeft - s4.timeLeft).toFixed(2) + ' s');
  const missE = (await events(p, 'miss')).slice(-1)[0];
  check(missE && missE.broke === false && missE.lost === 0, 'free miss event {broke:false, lost:0}', JSON.stringify(missE));
  check(s4.streak === 0, 'any miss resets the streak (stats only)', 'streak=' + s4.streak);
  await p.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state === 'down' && MFM.debug.world.cards[i].flip < 0.05), mp, { timeout: 4000 }).catch(() => {});
  check(await ev(p, ids => ids.every(i => MFM.debug.world.cards[i].state === 'down'), mp), 'missed cards flip back by themselves');
  // miss including a seen card → Easy −1 s, no shield
  await settle(p);
  const seenCard = mp[0], seenKind = await ev(p, i => MFM.debug.world.cards[i].kind, seenCard);
  const other = await ev(p, ([i, kd]) => MFM.debug.world.cards.findIndex((k, j) => j !== i && k.state === 'down' && k.kind !== kd && !k.seen), [seenCard, seenKind]);
  await ev(p, () => { MFM.debug.world.timeLeft = 40; });
  await clickCard(p, seenCard); await sleep(60); await clickCard(p, other); await sleep(80);
  await p.waitForFunction(() => MFM.debug.world.stats.misses >= 2, null, { timeout: 3000 }).catch(() => {});
  let s5 = await st(p);
  const costE = (await events(p, 'miss')).slice(-1)[0];
  check(s5.brokenMisses === 1 && costE && costE.broke === true && Math.abs(costE.lost - 1.5) < 1e-6, 'costly miss (seen card, no shield) costs 1.5 s on Easy', JSON.stringify(costE));
  check(await ev(p, () => MFM.debug.world._broken === true), 'costly miss: season no longer perfect');
  // fast play: a 3rd tap closes the wrong pair at once
  const third = await ev(p, ([a, b]) => MFM.debug.world.cards.findIndex((k, j) => j !== a && j !== b && k.state === 'down'), [seenCard, other]);
  await clickCard(p, third); await sleep(120);
  const fp = await ev(p, ([a, b, c]) => ({ a: MFM.debug.world.cards[a].state, b: MFM.debug.world.cards[b].state, c: MFM.debug.world.cards[c].state }), [seenCard, other, third]);
  // playtest change: a wrong pair can't be skipped by mashing during missLock (Easy: the whole 1 s miss delay)
  check(fp.c === 'down' && fp.a === 'up' && fp.b === 'up', '3rd tap during missLock is ignored (anti-mash)', JSON.stringify(fp));
  await p.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state === 'down'), [seenCard, other], { timeout: 4000 }).catch(() => {});
  await clickCard(p, third); await sleep(120);
  check(await ev(p, c => MFM.debug.world.cards[c].state === 'up', third), 'after the wrong pair closes, the next tap flips');
  await sleep(400); await settle(p);
  // finish the level: matching all remaining pairs
  for (let i = 0; i < 12; i++) {
    const open = await ev(p, () => MFM.debug.world.cards.findIndex(k => k.state === 'up'));
    if (open >= 0) { // complete the open card
      const twin = await ev(p, o => MFM.debug.world.cards.findIndex((k, j) => j !== o && k.kind === MFM.debug.world.cards[o].kind && k.state === 'down'), open);
      await clickCard(p, twin); await sleep(400); await settle(p); continue;
    }
    if (!(await matchPair(p))) break;
    await settle(p);
  }
  const before = await ev(p, () => ({ phase: MFM.debug.world.phase, score: MFM.debug.world.score }));
  check(before.phase === 'clear', 'clearing every pair → phase "clear"', before.phase);
  const lc = (await events(p, 'levelClear'))[0];
  check(lc && lc.perfect === false && lc.perfectBonus === 0, 'a season with a costly miss is not perfect', JSON.stringify(lc));
  check(await ev(p, () => MFM.debug.world.shield === true && MFM.debug.world.stats.shields === 1), '6 pairs (12 eggs) earned one bubble along the way');
  const ban = await ev(p, () => MFM.Game.renderer.banner && MFM.Game.renderer.banner.sub);
  check(lc && ban === (lc.timeBonus ? 'Time bonus +' + lc.timeBonus : ''), 'clear banner shows the time bonus (not time+perfect)', 'banner="' + ban + '" event=' + JSON.stringify(lc && { bonus: lc.bonus, timeBonus: lc.timeBonus }));
  await p.waitForFunction(() => MFM.debug.world.level === 1 && MFM.debug.world.phase === 'deal', null, { timeout: 6000 }).catch(() => {});
  const s6 = await st(p);
  check(s6.level === 1 && s6.season === 1, 'after the celebration the next season starts (Spring → Summer)', 'level=' + s6.level + ' season=' + s6.season);
  await sleep(1500);
  const vis = await ev(p, () => MFM.Game.renderer.vis.cur);
  check(vis === 1, 'renderer shows the Summer scene', 'vis.cur=' + vis);
  check(await ev(p, () => MFM.debug.world.cards.length) === 16, 'Summer board is 4×4');
  check(await ev(p, () => MFM.debug.world.shield === true && MFM.debug.world.eggs === 12), 'shield and eggs carry over to the next season');
  // timer runs out → game over
  await untilPhase(p, 'playing');
  const sc = await ev(p, () => MFM.debug.world.score);
  await ev(p, () => { MFM.debug.world.timeLeft = 0.3; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 }).catch(() => {});
  await sleep(700);
  check(await visible(p, '#scrOver'), 'timer runs out → game over panel');
  const panel = await ev(p, () => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, stats: document.getElementById('overStats').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
  check(panel.score === String(sc), 'game over shows the score', panel.score + ' vs ' + sc);
  check(panel.best === String(sc) && panel.nb, 'game over shows best (= score, NEW!) for a first real run', 'best=' + panel.best + ' new=' + panel.nb);
  check(/Pairs found: 6/.test(panel.stats) && /Seasons cleared: 1/.test(panel.stats) && /Reached: Summer/.test(panel.stats), 'game over stats (pairs, seasons, reached)', panel.stats);
  check(/Bubbles: 1/.test(panel.stats) && /saved you 0/.test(panel.stats), 'game over stats show bubbles earned / saves', panel.stats);
  const overTitle = await ev(p, () => document.querySelector('#scrOver .over-title').textContent);
  check(!/shift|factory|fuel|gem/i.test(overTitle), 'game-over heading fits the sky-nest theme (no leftover factory wording)', '"' + overTitle + '"');
  const saved = await ev(p, () => localStorage.getItem('mfm:best_easy'));
  check(saved === String(sc), 'best score saved for Easy', 'saved=' + saved);
  // restart lock: spam Enter
  await ev(p, () => { window.__starts = 0; const o = MFM.Game.startGame; MFM.Game.startGame = function () { window.__starts++; return o.apply(this, arguments); }; });
  await ev(p, () => { MFM.debug.world.timeLeft = 0; });
  // trigger a fresh over to test the 700 ms lock from its start
  await p.click('#btnAgain').catch(() => {});
  await sleep(100);
  await ev(p, () => { window.__starts = 0; });
  await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000, polling: 'raf' });
  for (let i = 0; i < 25; i++) { await p.keyboard.press('Enter'); await sleep(40); }
  const n = await ev(p, () => window.__starts);
  check(n === 1, 'Enter spam on game over starts exactly one game', 'starts=' + n);
  check((await mode(p)) === 'playing', 'game restarted after the lock', await mode(p));
  // spam clicking Play Again right at game over
  await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; window.__starts = 0; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000, polling: 'raf' });
  for (let i = 0; i < 12; i++) { await p.click('#btnAgain', { force: true, timeout: 500 }).catch(() => {}); await sleep(80); }
  const n2 = await ev(p, () => window.__starts);
  check(n2 === 1, 'click spam on Play Again starts exactly one game', 'starts=' + n2);
  errCheck(p, 'rules');
  await p.context().close();

  // Normal / Hard penalties via URL diff (tainted runs): a costly miss costs 2 s / 3 s
  for (const [d, expect] of [['normal', 2], ['hard', 3]]) {
    const q = await newPage({}, '?mute=1&seed=4&diff=' + d + '&autostart=1');
    await untilPhase(q, 'playing'); await sleep(150);
    for (let i = 0; i < 3; i++) { await matchPair(q); await settle(q); }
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
    const bestKey = await ev(q, () => localStorage.getItem('mfm:best_' + MFM.debug.world.difficulty));
    await ev(q, () => { MFM.debug.world.timeLeft = 0.05; });
    await q.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 });
    check(await ev(q, () => localStorage.getItem('mfm:best_' + MFM.debug.world.difficulty)) === bestKey, d + ': ?diff= run does not save a best score');
    await q.context().close();
  }
};

// Shield bubble twist (DESIGN §5): every 10th egg → bubble; brave +5 while up; blocks one costly miss; spare +3 s.
T.shield = async () => {
  const p = await newPage({}, '?mute=1&seed=11');
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  await recordEvents(p);
  // 1. gain at 10 eggs
  await ev(p, () => { MFM.debug.world.eggs = 8; MFM.debug.world.timeLeft = 50; });
  const a0 = await st(p);
  await matchPair(p); await sleep(150);
  let a1 = await st(p);
  const up = await events(p, 'shieldUp');
  check(a1.eggs === 10 && a1.shield === true && up.length === 1, '10th egg → shield up + shieldUp event', JSON.stringify({ eggs: a1.eggs, shield: a1.shield, ev: up.length }));
  check(a1.score === a0.score + 10, 'the match that earns the bubble is a plain +10 (not brave yet)', 'Δ=' + (a1.score - a0.score));
  check(a1.shield01 === 0 && a1.shields === 1, 'meter empties on reaching 10 (shield01 = 0), stats.shields = 1', 'shield01=' + a1.shield01);
  await sleep(700);
  const sc = await ev(p, () => MFM.debug.world.shieldScale);
  check(sc > 0.85 && sc <= 1.2, 'bubble grows around Sora (shieldScale → ~1)', sc.toFixed(3));
  await settle(p);
  // 2. brave bonus while shielded
  await matchPair(p); await sleep(150);
  const a2 = await st(p);
  const m2 = (await events(p, 'match')).slice(-1)[0];
  check(a2.score === a1.score + 15 && m2 && m2.brave === true && m2.score === 15, 'match while shielded = +15 (brave +5)', 'Δ=' + (a2.score - a1.score) + ' ev=' + JSON.stringify(m2 && { score: m2.score, brave: m2.brave }));
  await settle(p);
  // 3. the bubble blocks a costly miss: no time lost, still perfect
  const cm = await costlyMiss(p);
  await ev(p, () => { MFM.debug.world.timeLeft = 40; window.__ev.length = 0; });
  const tBefore = await ev(p, () => MFM.debug.world.timeLeft);
  await clickCard(p, cm.pair[0]); await sleep(60); await clickCard(p, cm.pair[1]);
  await p.waitForFunction(() => window.__ev.some(e => e.type === 'miss'), null, { timeout: 3000 }).catch(() => {});
  const a3 = await st(p);
  const blk = await events(p, 'shieldBlock'), mm = (await events(p, 'miss'))[0];
  // timeLeft only falls by the wall time of the two flips (< 1 s); a 1 s penalty would push it past that
  check(a3.shield === false && blk.length === 1 && a3.blocks === 1, 'costly miss with a bubble pops it (shieldBlock, stats.blocks = 1)', JSON.stringify({ shield: a3.shield, blocks: a3.blocks }));
  const tLost = await ev(p, () => MFM.debug.world.stats.timeLost);
  check(tBefore - a3.timeLeft < 0.9 && a3.brokenMisses === 0 && tLost === 0, 'blocked miss loses no time', 'Δt=' + (tBefore - a3.timeLeft).toFixed(2) + ' s (wall time only), stats.timeLost=' + tLost);
  check(mm && mm.blocked === true && mm.broke === false && mm.lost === 0, 'blocked miss event {broke:false, lost:0, blocked:true}', JSON.stringify(mm));
  check(await ev(p, () => MFM.debug.world._broken === false && MFM.debug.world.sora.state !== 'oops'), 'blocked miss keeps the season perfect, no "oops"');
  await sleep(400);
  check(await ev(p, () => MFM.debug.world.shieldScale === 0), 'popped bubble shrinks away (shieldScale 0)');
  await p.waitForFunction(ids => ids.every(i => MFM.debug.world.cards[i].state === 'down'), cm.pair, { timeout: 4000 }).catch(() => {});
  await settle(p);
  // 4. next costly miss without a bubble costs time again
  // 5. spare: earning a bubble while already shielded gives +3 s instead
  await ev(p, () => { MFM.debug.world.eggs = 8; });
  await matchPair(p); await sleep(150); await settle(p);
  check(await ev(p, () => MFM.debug.world.shield && MFM.debug.world.stats.shields === 2), 'a second bubble can be earned after a pop');
  await ev(p, () => { MFM.debug.world.eggs = 18; MFM.debug.world.timeLeft = 40; window.__ev.length = 0; });
  const b0 = await st(p);
  await matchPair(p); await sleep(100);
  const b1 = await st(p);
  const sp = await events(p, 'shieldSpare');
  const gained = b1.timeLeft - b0.timeLeft;
  check(sp.length === 1 && sp[0].s === 3 && b1.shield && b1.shields === 2, 'bubble earned while shielded → shieldSpare {s:3}, still one bubble', JSON.stringify({ sp, shields: b1.shields }));
  check(gained > 6 + 3 - 1 && gained <= 9.01, 'spare adds +3 s on top of the +6 s match bonus', 'gained ' + gained.toFixed(2) + ' s');
  // 6. restart clears the bubble
  await p.keyboard.press('Escape'); await sleep(150);
  await p.click('#btnRestart'); await sleep(300);
  const r = await ev(p, () => { const w = MFM.debug.world; return { shield: w.shield, eggs: w.eggs, sc: w.shieldScale, s01: w.shield01, sh: w.stats.shields }; });
  check(!r.shield && r.eggs === 0 && r.sc === 0 && r.s01 === 0 && r.sh === 0, 'Restart clears shield, eggs and meter', JSON.stringify(r));
  await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.eggs = 8; });
  await matchPair(p); await sleep(100);
  await ev(p, () => MFM.debug.gotoLevel(2));
  check(await ev(p, () => MFM.debug.world.shield === true), 'debug.gotoLevel keeps the bubble (carry-over)');
  // 7. game over → Play Again clears too
  await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 });
  await sleep(800);
  await p.click('#btnAgain'); await sleep(300);
  check(await ev(p, () => !MFM.debug.world.shield && MFM.debug.world.eggs === 0), 'Play Again clears the bubble');
  // 8. the clear banner: a perfect season shows the time bonus and the perfect bonus separately
  const sub = await ev(p, () => { const R = MFM.Game.renderer; R.onEvents([{ type: 'levelClear', level: 0, bonus: 125, perfect: true, timeBonus: 75, perfectBonus: 50 }]); const s = R.banner && R.banner.sub; R.banner = null; return s; });
  check(sub === 'Time bonus +75  ·  Perfect +50', 'perfect-clear banner: "Time bonus +75 · Perfect +50" (not +125)', '"' + sub + '"');
  errCheck(p, 'shield');
  await p.context().close();
};

T.pause = async () => {
  const p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  await p.keyboard.press('Escape'); await sleep(100);
  const a = await st(p); await sleep(1500); const b = await st(p);
  check(Math.abs(a.timeLeft - b.timeLeft) < 1e-6, 'paused: clock frozen', (a.timeLeft - b.timeLeft).toFixed(3));
  // (Resume is focused on purpose, so Space would activate it: blur first)
  await ev(p, () => document.activeElement.blur());
  await p.keyboard.press('Space'); await sleep(100);
  check((await st(p)).flips === a.flips && (await mode(p)) === 'paused', 'paused: Space (nothing focused) flips nothing');
  await p.keyboard.press('Escape'); await sleep(600);
  const c = await st(p);
  check(c.timeLeft < b.timeLeft - 0.3 && c.timeLeft > b.timeLeft - 1.2, 'resumed: clock runs again, no time jump', (b.timeLeft - c.timeLeft).toFixed(2) + ' s');
  // auto-pause on blur
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(150);
  check((await mode(p)) === 'paused' && await visible(p, '#scrPause'), 'window blur auto-pauses');
  await p.click('#btnResume'); await sleep(150);
  // auto-pause on visibilitychange
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(150);
  check((await mode(p)) === 'paused', 'visibilitychange (hidden) auto-pauses');
  await ev(p, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
  await sleep(150);
  check((await mode(p)) === 'paused', 'coming back stays paused until the child taps Resume');
  await p.click('#btnResume'); await sleep(150);
  // blur on title / over does not open the pause panel
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 });
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(150);
  check((await mode(p)) === 'over' && !(await visible(p, '#scrPause')), 'blur on game over does not pause');
  // pause is refused during the nap (phase over, before panel)
  await sleep(800); await p.click('#btnAgain'); await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.timeLeft = 0.02; });
  await p.waitForFunction(() => MFM.debug.world.phase === 'over', null, { timeout: 5000, polling: 'raf' });
  await p.keyboard.press('Escape'); await sleep(100);
  check((await mode(p)) !== 'paused', 'Esc during the game-over nap does not pause');
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 5000 });
  errCheck(p, 'pause');
  await p.context().close();
};

T.settings = async () => {
  let p = await newPage({}, '?seed=7');
  await ev(p, () => localStorage.clear());
  await gotoGame(p, '?seed=7');
  // mute toggle (HUD + M)
  await startViaUi(p);
  await p.click('#btnMuteHud'); await sleep(150);
  check(await ev(p, () => MFM.Game.settings.muted && MFM.Audio.muted), 'HUD sound button mutes');
  const icon1 = await ev(p, () => document.getElementById('btnMuteHud').innerHTML);
  await p.keyboard.press('KeyM'); await sleep(150);
  check(await ev(p, () => !MFM.Game.settings.muted && !MFM.Audio.muted), 'M key unmutes');
  const icon2 = await ev(p, () => document.getElementById('btnMuteHud').innerHTML);
  check(icon1 !== icon2, 'sound icon updates');
  await p.keyboard.press('KeyM'); await sleep(100);
  check(JSON.parse(await ev(p, () => localStorage.getItem('mfm:settings'))).muted === true, 'mute saved');
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  // settings via UI
  await p.click('#btnSettings'); await sleep(200);
  await p.click('#scrSettings label.set:has(#setSfx)');
  await p.click('#scrSettings label.set:has(#setMusic)');
  await p.click('#setDifficulty button[data-v=hard]'); await sleep(150);
  const s = await ev(p, () => MFM.Game.settings);
  check(!s.sfx && !s.music && s.difficulty === 'hard', 'settings UI changes sfx/music/difficulty', JSON.stringify(s));
  check(await ev(p, () => document.querySelector('#setDifficulty button.on').dataset.v) === 'hard', 'difficulty button shows the choice');
  await p.reload(); await p.waitForFunction(() => MFM.debug && MFM.debug.mode === 'title');
  const s2 = await ev(p, () => ({ s: MFM.Game.settings, sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, a: MFM.Audio.muted }));
  check(!s2.s.sfx && !s2.s.music && s2.s.difficulty === 'hard' && s2.s.muted, 'settings persist across reload', JSON.stringify(s2.s));
  check(!s2.sfx && !s2.music, 'settings checkboxes reflect saved values');
  check(s2.a === true, 'saved mute applied on load');
  await startViaUi(p);
  check(await ev(p, () => MFM.debug.world.difficulty) === 'hard', 'a new game uses the saved difficulty');
  await p.keyboard.press('KeyM'); await sleep(100); // unmute + save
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
  await p.keyboard.press('Escape');
  await p.keyboard.press('KeyM'); await sleep(100);
  const ls2 = await ev(p, () => ({ m: MFM.Audio.muted, s: JSON.parse(localStorage.getItem('mfm:settings') || '{}') }));
  check(!ls2.m && ls2.s.muted !== true, 'M under ?mute=1 unmutes this session without saving mute', JSON.stringify(ls2));
  await gotoGame(p, '?seed=7');
  check(await ev(p, () => !MFM.Audio.muted), 'after a ?mute=1 visit, a normal visit has sound');
  await p.context().close();

  // best per difficulty; bot / speed / level runs never save; reset best
  p = await newPage({}, '?seed=7');
  await ev(p, () => localStorage.clear());
  for (const d of ['easy', 'normal']) {
    await gotoGame(p, '?mute=1&seed=7');
    await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=' + d + ']'); await p.keyboard.press('Escape'); await sleep(150);
    await startViaUi(p); await untilPhase(p, 'playing'); await sleep(100);
    await matchPair(p); await settle(p);
    if (d === 'normal') { await matchPair(p); await settle(p); }
    await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
    await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 });
  }
  let ls = await ev(p, () => __T.ls());
  check(ls['mfm:best_easy'] === '10' && ls['mfm:best_normal'] === '20', 'best saved per difficulty (1 match = 10, 2 matches = 20)', 'easy=' + ls['mfm:best_easy'] + ' normal=' + ls['mfm:best_normal']);
  const foreign = Object.keys(ls).filter(k => !k.startsWith('mfm:'));
  check(foreign.length === 0, 'every storage key uses the mfm: prefix', foreign.join(','));
  await gotoGame(p, '?mute=1&seed=7');
  await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=easy]'); await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '10', 'title shows the best for the chosen difficulty');
  // lower score does not overwrite
  await startViaUi(p); await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 });
  check(await ev(p, () => localStorage.getItem('mfm:best_easy')) === '10', 'a lower score keeps the best');
  check(await ev(p, () => document.getElementById('overBest').textContent) === '10' && await ev(p, () => document.getElementById('newBest').classList.contains('hidden')), 'game over shows old best, no NEW!');
  for (const [u, name] of [['?mute=1&autostart=1&bot=1&speed=8&seed=2', 'bot'], ['?mute=1&autostart=1&speed=2&seed=2', '?speed'], ['?mute=1&autostart=1&level=1&seed=2', '?level']]) {
    await gotoGame(p, u);
    await untilPhase(p, 'playing');
    await ev(p, () => { MFM.debug.world.score = 99999; MFM.debug.world.timeLeft = 0.05; });
    await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 10000 });
    ls = await ev(p, () => __T.ls());
    check(ls['mfm:best_easy'] === '10', name + ' run never saves a best', 'best_easy=' + ls['mfm:best_easy']);
  }
  // debug.setBot / setSpeed taint a normal run
  await gotoGame(p, '?mute=1&seed=7');
  await startViaUi(p); await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.setSpeed(2); MFM.debug.setSpeed(1); MFM.debug.world.score = 77777; MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 10000 });
  check(await ev(p, () => localStorage.getItem('mfm:best_easy')) === '10', 'debug.setSpeed() taints the run');
  // reset best (two taps)
  await gotoGame(p, '?mute=1&seed=7');
  await p.click('#btnSettings'); await sleep(150);
  await p.click('#btnResetBest'); await sleep(100);
  check(await ev(p, () => localStorage.getItem('mfm:best_easy')) === '10', 'one tap on Reset only arms it');
  await p.click('#btnResetBest'); await sleep(150);
  ls = await ev(p, () => __T.ls());
  check(!ls['mfm:best_easy'] && !ls['mfm:best_normal'], 'second tap clears every best');
  await p.keyboard.press('Escape'); await sleep(150);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '0', 'title best shows 0 after reset');
  // reset armed times out
  await p.click('#btnSettings'); await p.click('#btnResetBest'); await sleep(3300);
  check(await ev(p, () => document.getElementById('btnResetBest').textContent) === 'Reset', 'armed Reset disarms after 3 s');
  errCheck(p, 'settings');
  await p.context().close();
};

T.focus = async () => {
  const p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  // mouse-click the HUD sound button → it keeps focus → Space must flip a card, not toggle sound again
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
  // Enter on focused HUD pause button
  await p.focus('#btnPause');
  await p.keyboard.press('Enter'); await sleep(250);
  const md = await mode(p);
  check(md === 'playing' || md === 'paused', 'Enter on focused pause button: single action', md);
  if (md === 'paused') { await p.click('#btnResume'); await sleep(200); }
  // title: Enter with Play focused starts exactly once; Space on focused Settings opens settings (no start)
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(300);
  await ev(p, () => { window.__starts = 0; const o = MFM.Game.startGame; MFM.Game.startGame = function () { window.__starts++; return o.apply(this, arguments); }; });
  await p.focus('#btnSettings'); await p.keyboard.press('Space'); await sleep(250);
  check(await visible(p, '#scrSettings') && (await ev(p, () => window.__starts)) === 0, 'Space on focused Settings opens Settings only');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.focus('#btnPlay'); await p.keyboard.press('Enter'); await sleep(300);
  check((await ev(p, () => window.__starts)) === 1, 'Enter on focused Play starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(300);
  await ev(p, () => { window.__starts = 0; });
  await p.focus('#btnPlay'); await p.keyboard.press('Space'); await sleep(300);
  check((await ev(p, () => window.__starts)) === 1, 'Space on focused Play starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  // Pause panel: Enter on focused Resume → resume once (not resume + pause)
  await untilPhase(p, 'playing');
  await p.keyboard.press('Escape'); await sleep(200);
  const fr = await ev(p, () => document.activeElement && document.activeElement.id);
  await p.keyboard.press('Enter'); await sleep(250);
  check((await mode(p)) === 'playing', 'Enter on the focused Resume button resumes', 'focused=' + fr + ' mode=' + (await mode(p)));
  // Space on focused Restart in pause
  await p.keyboard.press('Escape'); await sleep(200);
  await ev(p, () => { window.__starts = 0; });
  await p.focus('#btnRestart'); await p.keyboard.press('Space'); await sleep(300);
  check((await ev(p, () => window.__starts)) === 1, 'Space on focused Restart starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  // Game over: Menu focused + Enter → menu only (no start)
  await untilPhase(p, 'playing');
  await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 });
  await sleep(800);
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
    // photo-like grain so the JPEG has a realistic size (several MB)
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
  check(slots.length === 3 && /Sora/.test(slots[0]) && /egg/i.test(slots[1]), 'three picture slots (Sora, an egg pair, the wall)', slots.join(', '));
  // non-image
  await pick(p, 1, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await sleep(300);
  let t = await toast(p);
  check(/picture file/i.test(t), 'non-image file → friendly error', t);
  check(await ev(p, () => !MFM.Assets.hasCustom('gem')), 'non-image leaves the slot unchanged');
  // broken image with an image mime type
  await pick(p, 1, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  await sleep(500);
  t = await toast(p);
  check(/could not be opened/i.test(t), 'corrupt image → friendly error', t);
  // PNG with transparency as the gem
  await pick(p, 1, { name: 'gem.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => MFM.Assets.hasCustom('gem'), null, { timeout: 5000 }).catch(() => {});
  t = await toast(p);
  check(await ev(p, () => MFM.Assets.hasCustom('gem')) && /saved/i.test(t), 'transparent PNG accepted for the gem', t);
  check(await ev(p, () => document.querySelectorAll('#slotGrid .slot')[1].querySelector('.tag').textContent.includes('Your picture')), 'gem slot tagged "Your picture"');
  // opaque photo as the hero → round sticker
  await pick(p, 0, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: img.jpg });
  await p.waitForFunction(() => MFM.Assets.hasCustom('hero'), null, { timeout: 5000 }).catch(() => {});
  check(await ev(p, () => localStorage.getItem('mfm:shape_hero')) === 'circle', 'opaque JPEG hero becomes a round sticker');
  // transparent PNG as hero → whole picture
  await pick(p, 0, { name: 'cut.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => localStorage.getItem('mfm:shape_hero') === 'fit', null, { timeout: 5000 }).catch(() => {});
  check(await ev(p, () => localStorage.getItem('mfm:shape_hero')) === 'fit', 'transparent PNG hero stays whole');
  // huge photo as the wall
  const t0 = Date.now();
  await pick(p, 2, { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: img.huge });
  await p.waitForFunction(() => MFM.Assets.hasCustom('wall'), null, { timeout: 15000 }).catch(() => {});
  const wall = await ev(p, () => ({ len: (localStorage.getItem('mfm:img_wall') || '').length, w: MFM.Assets.custom.wall && MFM.Assets.custom.wall.width, h: MFM.Assets.custom.wall && MFM.Assets.custom.wall.height }));
  check(wall.w <= 1600 && wall.h <= 1600 && wall.len > 0, '4000×3000 wall is downscaled (≤1600 px) and saved', JSON.stringify(wall) + ' ' + (Date.now() - t0) + ' ms (input ' + (img.huge.length / 1e6).toFixed(1) + ' MB)');
  check(wall.len < 1.5e6, 'stored wall is small enough for localStorage', (wall.len / 1e6).toFixed(2) + ' MB');
  // shape buttons on hero
  await p.locator('#slotGrid .slot').nth(0).locator('[data-shape=circle]').click(); await sleep(150);
  check(await ev(p, () => localStorage.getItem('mfm:shape_hero')) === 'circle', '"Round" shape button works');
  // play: custom gem appears as a pair; custom hero + wall are drawn
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await ev(p, () => { window.__drawn = {}; const o = MFM.Assets.sprite.bind(MFM.Assets); MFM.Assets.sprite = (k, w, h) => { window.__drawn[k] = (window.__drawn[k] || 0) + 1; return o(k, w, h); }; const ow = MFM.Game.renderer._customWall.bind(MFM.Game.renderer); MFM.Game.renderer._customWall = () => { const c = ow(); if (c) window.__drawn.wall = (window.__drawn.wall || 0) + 1; return c; }; });
  await startViaUi(p);
  await untilPhase(p, 'peek'); await sleep(600);
  const cg = await ev(p, () => ({ custom: MFM.debug.world.customEgg, n: MFM.debug.world.cards.filter(k => k.kind === 'custom').length, drawn: window.__drawn }));
  check(cg.custom && cg.n === 2, 'custom gem appears on the board as one pair', 'custom cards=' + cg.n);
  check((cg.drawn['custom:gem'] || 0) > 0, 'custom gem is drawn on the face-up cards');
  check((cg.drawn['custom:hero'] || 0) > 0, 'custom hero is drawn');
  check((cg.drawn.wall || 0) > 0, 'custom wall is drawn');
  await p.screenshot({ path: path.join(OUT, 'custom_peek.png') });
  // custom pair can be matched
  await untilPhase(p, 'playing');
  const ci = await ev(p, () => MFM.debug.world.cards.map((k, i) => k.kind === 'custom' ? i : -1).filter(i => i >= 0));
  const sc0 = (await st(p)).score;
  await clickCard(p, ci[0]); await sleep(60); await clickCard(p, ci[1]); await sleep(500);
  check((await st(p)).score === sc0 + 10, 'the custom pair can be matched', 'score Δ=' + ((await st(p)).score - sc0));
  // persists across reload
  await p.reload(); await p.waitForFunction(() => MFM.debug && MFM.debug.mode === 'title');
  check(await ev(p, () => ['hero', 'gem', 'wall'].every(s => MFM.Assets.hasCustom(s))), 'pictures persist across reload');
  // also the title demo uses custom gem? (title world uses customEgg flag too)
  // reset all
  await p.click('#btnCustomize'); await sleep(200);
  await p.click('#btnResetAll'); await sleep(300);
  const after = await ev(p, () => ({ has: ['hero', 'gem', 'wall'].filter(s => MFM.Assets.hasCustom(s)), keys: Object.keys(__T.ls()).filter(k => /img_|shape_/.test(k)) }));
  check(after.has.length === 0 && after.keys.length === 0, 'Reset all removes every picture', JSON.stringify(after));
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await startViaUi(p);
  check(await ev(p, () => !MFM.debug.world.customEgg && MFM.debug.world.cards.every(k => k.kind !== 'custom')), 'after reset the board has no custom gem');
  // single slot Reset
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnCustomize'); await sleep(200);
  await pick(p, 1, { name: 'gem.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => MFM.Assets.hasCustom('gem'), null, { timeout: 5000 }).catch(() => {});
  await p.locator('#slotGrid .slot').nth(1).locator('[data-act=reset]').click(); await sleep(200);
  check(await ev(p, () => !MFM.Assets.hasCustom('gem') && !localStorage.getItem('mfm:img_gem')), 'single-slot Reset works');
  errCheck(p, 'custom');
  await p.context().close();
};

const SIZES = [
  { n: 'desktop 1920×1080', vp: [1920, 1080], dpr: 1 },
  { n: 'laptop 1280×720', vp: [1280, 720], dpr: 1 },
  { n: 'iPhone SE landscape', vp: [667, 375], dpr: 2, touch: true, insets: [0, 0, 0, 0] },
  { n: 'iPhone 14 landscape', vp: [844, 390], dpr: 3, touch: true, insets: [0, 47, 21, 47] },
  { n: 'iPhone 14 portrait', vp: [390, 844], dpr: 3, touch: true, insets: [47, 0, 34, 0] },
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
    const panelCheck = async (scr, label) => {
      const r = await ev(p, s => { const e = document.querySelector(s + ' .panel, ' + s + ' .title-wrap'); const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth }; }, scr);
      check(inView(r), label + ' panel inside the viewport', `[${r.l.toFixed(0)},${r.t.toFixed(0)}–${r.r.toFixed(0)},${r.b.toFixed(0)}]`);
      check(r.sw <= r.cw + 1, label + ' panel has no horizontal overflow', r.sw + '>' + r.cw);
      // every button reachable: inside the panel after scrolling, and on screen
      const btns = await ev(p, s => [...document.querySelectorAll(s + ' button')].filter(b => b.offsetParent).map(b => { b.scrollIntoView({ block: 'nearest' }); const q = b.getBoundingClientRect(); const hit = document.elementFromPoint(q.left + q.width / 2, q.top + q.height / 2); return { id: b.id || b.textContent.trim().slice(0, 14), l: q.left, t: q.top, r: q.right, b: q.bottom, w: q.width, h: q.height, hit: !!hit && (b === hit || b.contains(hit)) }; }), scr);
      const bad = btns.filter(b => !inView(b) || !b.hit);
      check(bad.length === 0, label + ' every button visible & hittable', bad.map(b => b.id).join(', '));
      if (S.touch) { const small = btns.filter(b => b.h < 30 || b.w < 30); check(small.length === 0, label + ' touch targets ≥ 30 px', small.map(b => b.id + ' ' + b.w.toFixed(0) + '×' + b.h.toFixed(0)).join(', ')); }
      if (r.sh > r.ch + 1) console.log('INFO ' + S.n + ' ' + label + ' panel scrolls (' + r.sh + ' > ' + r.ch + ')');
    };
    await panelCheck('#scrTitle', 'title');
    for (const [btn, scr] of [['#btnHow', '#scrHow'], ['#btnSettings', '#scrSettings'], ['#btnCustomize', '#scrCustom']]) {
      await p.click(btn); await sleep(300);
      await panelCheck(scr, scr.slice(4));
      await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_' + scr.slice(4) + '.png') });
      await p.keyboard.press('Escape'); await sleep(200);
    }
    // game
    await p.click('#btnPlay');
    await p.waitForFunction(() => MFM.debug.mode === 'playing');
    const rot = await visible(p, '#rotate');
    if (rot) {
      console.log('INFO ' + S.n + ' rotate hint shown');
      await panelCheck('#rotate', 'rotate hint').catch(() => {});
      await p.click('#btnRotateOk'); await sleep(200);
      check(!(await visible(p, '#rotate')), 'rotate hint dismissible');
    }
    for (const lv of [0, 3]) {
      if (lv) { await ev(p, l => MFM.debug.gotoLevel(l), lv); }
      await untilPhase(p, 'playing'); await sleep(250);
      const L = await ev(p, () => {
        const cards = __T.cards();
        const hud = [...document.querySelectorAll('#hud button')].map(b => { const r = b.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, id: b.id }; });
        const hits = cards.map(c => { const pts = [[c.x, c.y], [c.l + 3, c.t + 3], [c.r - 3, c.b - 3]]; return pts.every(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e || e.id !== 'game') return false; const R = MFM.Game.renderer, cr = document.getElementById('game').getBoundingClientRect(); const [lx, ly] = R.toLogical(x - cr.left, y - cr.top); return MFM.debug.world.cardAt(lx, ly) === c.i; }); });
        // canvas HUD rects (logical → css), mirror of Renderer._hud
        const R = MFM.Game.renderer, sf = R.safe || { l: 0, t: 0 }, top = Math.max(-R.oy + sf.t, Math.min(0, -86)) + 10, left = Math.max(16, -R.ox + 16 + sf.l);
        const box = (x, y, w, h) => { const a = __T.pt(x, y), b = __T.pt(x + w, y + h); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
        const canvasHud = { score: box(left, top, 168, 44), gauge: box(224, top, 380, 44), shield: box(620, top + 4, 158, 40) };
        return { cards, hud, hits, canvasHud, cardMin: Math.min(...cards.map(c => Math.min(c.r - c.l, c.b - c.t))) };
      });
      const off = L.cards.filter(c => !inView({ l: c.l, t: c.t, r: c.r, b: c.b }));
      check(off.length === 0, 'L' + lv + ' all cards fully on screen', off.map(c => c.i).join(','));
      const notHit = L.hits.map((h, i) => h ? -1 : i).filter(i => i >= 0);
      check(notHit.length === 0, 'L' + lv + ' every card tappable (centre + corners map to that card)', notHit.join(','));
      const ov = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      // the HUD buttons are round (border-radius 50% also clips hit-testing): test circle vs card rect
      const circ = (h, c) => { const cx = (h.l + h.r) / 2, cy = (h.t + h.b) / 2, rad = (h.r - h.l) / 2; const dx = Math.max(c.l - cx, 0, cx - c.r), dy = Math.max(c.t - cy, 0, cy - c.b); return Math.hypot(dx, dy) - rad; };
      const hudCard = L.hud.filter(h => L.cards.some(c => circ(h, c) < 0));
      check(hudCard.length === 0, 'L' + lv + ' HUD buttons never cover a card', hudCard.map(h => h.id).join(','));
      const clear = Math.min(...L.hud.map(h => Math.min(...L.cards.map(c => circ(h, c)))));
      if (clear < 6) console.log('INFO ' + S.n + ' L' + lv + ' HUD button ↔ card clearance only ' + clear.toFixed(1) + ' px');
      const hudHud = L.hud.filter(h => Object.values(L.canvasHud).some(c => ov(h, c)));
      check(hudHud.length === 0, 'L' + lv + ' HUD buttons do not overlap score/gauge/shield meter', hudHud.map(h => h.id).join(',') + ' ' + JSON.stringify(L.hud.map(h => [h.l | 0, h.t | 0, h.r | 0, h.b | 0])) + ' shield=' + JSON.stringify(Object.values(L.canvasHud.shield).map(v => v | 0)));
      const chOff = Object.entries(L.canvasHud).filter(([, r]) => !inView(r));
      check(chOff.length === 0, 'L' + lv + ' canvas HUD (score, sun-clock, shield meter) on screen', chOff.map(([k]) => k).join(','));
      const hudOn = L.hud.every(h => inView(h));
      check(hudOn, 'L' + lv + ' HUD buttons on screen');
      if (S.touch) check(L.cardMin >= 28, 'L' + lv + ' smallest card ≥ 28 css px for a child\'s finger', L.cardMin.toFixed(1) + ' px');
      if (lv === 3) await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_winter.png') });
    }
    // simulated safe-area insets (Chromium has no notch: feed the probe that Renderer reads, as iOS would via env())
    if (S.insets && S.insets.some(v => v > 0)) {
      const [it, ir, ib, il] = S.insets;
      await ev(p, ins => { const st = document.createElement('style'); st.id = '__ins'; st.textContent = '#safeProbe{padding:' + ins.map(v => v + 'px').join(' ') + ' !important}'; document.head.appendChild(st); MFM.Game.relayout(); }, S.insets);
      await sleep(200);
      const H2 = await ev(p, () => {
        const R = MFM.Game.renderer, sf = R.safe, top = Math.max(-R.oy + sf.t, Math.min(0, -86)) + 10, left = Math.max(16, -R.ox + 16 + sf.l);
        const box = (x, y, w, h) => { const a = __T.pt(x, y), b = __T.pt(x + w, y + h); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
        return { score: box(left, top, 168, 44), gauge: box(224, top, 380, 44), shield: box(620, top + 4, 158, 40) };
      });
      const bad = Object.entries(H2).filter(([, r]) => r.l < il - 0.5 || r.t < it - 0.5 || r.r > W - ir + 0.5);
      check(bad.length === 0, 'canvas HUD inside simulated safe area ' + JSON.stringify(S.insets), bad.map(([k, r]) => k + JSON.stringify([r.l | 0, r.t | 0, r.r | 0])).join(' '));
      const cardsIn = await ev(p, ([il, ir]) => __T.cards().every(c => c.l >= il - 0.5 && c.r <= window.innerWidth - ir + 0.5), [il, ir]);
      check(cardsIn, 'cards inside simulated left/right safe area');
      await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_insets.png') });
      await ev(p, () => { document.getElementById('__ins').remove(); MFM.Game.relayout(); });
    }
    // real tap on the last card works
    const lastI = await ev(p, () => MFM.debug.world.cards.length - 1);
    const fl = (await st(p)).flips;
    await clickCard(p, lastI, S.touch ? 'touch' : 'mouse'); await sleep(250);
    check((await st(p)).flips === fl + 1, 'real ' + (S.touch ? 'tap' : 'click') + ' on the bottom-right card flips it');
    // pause + over panel
    await p.click('#btnPause'); await sleep(250);
    await panelCheck('#scrPause', 'pause');
    await p.click('#btnResume'); await sleep(150);
    await ev(p, () => { MFM.debug.world.timeLeft = 0.05; });
    await p.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 8000 });
    await sleep(500);
    await panelCheck('#scrOver', 'over');
    await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_over.png') });
    const sz = await ev(p, () => ({ sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, bw: window.innerWidth, bh: window.innerHeight }));
    check(sz.sw <= sz.bw && sz.sh <= sz.bh, 'no page scroll/overflow', JSON.stringify(sz));
    errCheck(p, 'layout');
    await p.context().close();
  }
  group = '';
};

T.long = async () => {
  const p = await newPage({}, '?mute=1&autostart=1&bot=1&speed=16&seed=9&autorestart=1');
  const samples = [];
  const t0 = Date.now();
  let maxP = 0, maxFx = 0, maxLevel = 0, mem0 = null, mem1 = null;
  let maxShields = 0, badBubble = false;
  const memNow = () => ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : null);
  await sleep(2000);
  mem0 = await memNow();
  while (Date.now() - t0 < LONG_S * 1000) {
    await sleep(2000);
    const s = await ev(p, () => { const s = MFM.debug.getState(); return { level: s.level, particles: s.particles, fx: s.fx, games: MFM.debug.stats.games, errs: MFM.debug.stats.errors.length, mode: s.mode, flyers: s.flyers.length, shields: s.stats.shields, blocks: s.stats.blocks, sc: s.shieldScale, wob: s.shieldWob }; });
    maxShields = Math.max(maxShields, s.shields); badBubble = badBubble || !(s.sc >= 0 && s.sc <= 1.2) || Math.abs(s.wob) > 8.001;
    samples.push(s);
    maxP = Math.max(maxP, s.particles); maxFx = Math.max(maxFx, s.fx); maxLevel = Math.max(maxLevel, s.level);
  }
  mem1 = await memNow();
  const fin = await ev(p, () => { const pre = {}; for (const k of MFM.Assets._cache.keys()) { const q = k.split('|')[0]; pre[q] = (pre[q] || 0) + 1; } return { st: MFM.debug.stats, cache: MFM.Assets._cache.size, bg: Object.keys(MFM.Game.renderer._bgCache).length, top: Object.entries(pre).sort((a, b) => b[1] - a[1]).slice(0, 3) }; });
  check(fin.st.errors.length === 0, 'long bot run: no frame errors', fin.st.errors.slice(0, 2).join(' | '));
  errCheck(p, 'long bot run');
  check(maxLevel >= 2 || fin.st.levels.some(l => l >= 2), 'long bot run: levels progress', 'max level=' + Math.max(maxLevel, ...fin.st.levels, 0) + ' games=' + fin.st.games + ' levels=' + JSON.stringify(fin.st.levels.slice(0, 10)));
  check(maxP <= 260, 'particles bounded (≤ 260)', 'max=' + maxP);
  check(maxShields >= 1, 'long bot run: the bot earns shield bubbles', 'max shields in one game=' + maxShields);
  check(!badBubble, 'bubble scale/wobble stay in range (0…1.2, |wob| ≤ 8 px)');
  check(maxFx < 200, 'juice fx bounded', 'max=' + maxFx);
  check(fin.cache < 400, 'sprite cache stays small (< 400 rasterized sprites)', 'size=' + fin.cache + ' bg=' + fin.bg + ' top=' + JSON.stringify(fin.top));
  if (mem0 != null && mem1 != null) check(mem1 < mem0 * 2.5 + 20e6, 'no memory blow-up', (mem0 / 1e6).toFixed(1) + ' → ' + (mem1 / 1e6).toFixed(1) + ' MB');
  else console.log('INFO performance.memory not available');
  console.log('INFO long run: games=' + fin.st.games + ' scores=' + JSON.stringify(fin.st.scores.slice(0, 8)) + ' levels=' + JSON.stringify(fin.st.levels.slice(0, 8)));
  check(await ev(p, () => !localStorage.getItem('mfm:best_easy') && !localStorage.getItem('mfm:best_normal') && !localStorage.getItem('mfm:best_hard')), 'long bot run never saved a best score');
  await p.context().close();

  // a weak bot: game over → auto restart, several times, still no best saved
  const q = await newPage({}, '?mute=1&autostart=1&bot=1&speed=16&skill=0.3&seed=4&autorestart=1');
  await sleep(8000);
  // the weak bot still clears levels (balance is the playtester's call), so end shifts by draining the clock
  for (let i = 0; i < 4; i++) {
    await q.waitForFunction(() => MFM.debug.mode === 'playing' && MFM.debug.world.phase === 'playing', null, { timeout: 15000 }).catch(() => {});
    await ev(q, () => { MFM.debug.world.timeLeft = 0.05; });
    await q.waitForFunction(n => MFM.debug.stats.games > n, i, { timeout: 15000 }).catch(() => {});
  }
  await sleep(2000);
  const h = await ev(q, () => ({ st: MFM.debug.stats, mode: MFM.debug.mode, ls: Object.keys(__T.ls()).filter(k => k.startsWith('mfm:best')) }));
  check(h.st.games >= 4 && h.mode === 'playing', 'weak bot: 4 game overs → 4 auto restarts', 'games=' + h.st.games + ' scores=' + JSON.stringify(h.st.scores.slice(0, 8)));
  check(h.st.errors.length === 0, 'weak bot: no frame errors', h.st.errors.slice(0, 2).join(' | '));
  check(h.ls.length === 0, 'weak bot: no best saved', h.ls.join(','));
  errCheck(q, 'weak bot');
  await q.context().close();
};

// ---------------------------------------------------------------- main
server.listen(0, '127.0.0.1', async () => {
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch();
  const order = ['boot', 'input', 'rules', 'shield', 'pause', 'settings', 'focus', 'custom', 'layout', 'long'];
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
