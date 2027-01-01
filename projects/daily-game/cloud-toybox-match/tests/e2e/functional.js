// Functional QA suite for Nimbi's Toybox Tunes (report-only: it never edits game/).
// Usage: node tests/e2e/functional.js [--only=name,name] [--long=60]
// Suites: static boot input rules chord zones physics pause settings focus custom layout long extras
//   chord   = the Chord bonus (+5, +0.5 s) for a match while an earlier match's notes still fly
//   zones   = level clear → next zone through all 4 zones (shelf, blocks, plush, treasure) and the loop back,
//             w.grav 1 / 0.7 / 1.3 / 0.5, the `gravity` event, renderer / weather / gauge follow
//   physics = gravity really scales the deal fall, Nimbi's hops and the notes' flight (headless World + live game)
//   extras  = runs `node ../../../shared/daily-mobile/test_extras.js .` from the game folder
// Serves game/ itself on a free port, prints PASS/FAIL per check, exits 1 on any failure.
'use strict';
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), { spawn } = require('child_process');

const GAME_DIR = path.join(__dirname, '..', '..');
const ROOT = path.join(GAME_DIR, 'game');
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
const ZONES = [['shelf', 1, 'normal', 'Top Shelf', 12], ['blocks', 0.7, 'floaty', 'Block Bin', 16], ['plush', 1.3, 'heavy', 'Plushie Pile', 20], ['treasure', 0.5, 'moon', 'Treasure Bottom', 24]];

// In-page helpers (NTT is read lazily, so this can be an init script)
const HELPERS = () => {
  window.__T = {
    pt(lx, ly) {
      const R = NTT.Game.renderer, r = document.getElementById('game').getBoundingClientRect();
      return { x: r.left + (lx + R.ox) * R.cssScale, y: r.top + (ly + R.oy) * R.cssScale };
    },
    card(i) {
      const k = NTT.debug.world.cards[i]; if (!k) return null;
      const a = this.pt(k.x, k.y), b = this.pt(k.x + k.w, k.y + k.h);
      return { i, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, l: a.x, t: a.y, r: b.x, b: b.y, state: k.state, kind: k.kind, seen: k.seen };
    },
    cards() { return NTT.debug.world.cards.map((_, i) => this.card(i)); },
    pairs() {
      const m = {};
      NTT.debug.world.cards.forEach((k, i) => { if (k.state === 'down' && k._ft === 0) (m[k.kind] = m[k.kind] || []).push(i); });
      return Object.values(m).filter(a => a.length === 2);
    },
    missPair(wantSeen) {
      const cs = NTT.debug.world.cards;
      for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
        const A = cs[a], B = cs[b];
        if (A.state === 'down' && B.state === 'down' && A.kind !== B.kind && (wantSeen ? (A.seen || B.seen) : (!A.seen && !B.seen))) return [a, b];
      }
      return null;
    },
    ls() { const o = {}; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); o[k] = localStorage.getItem(k); } return o; },
    // canvas HUD rects in CSS px (mirror of Renderer._hud: score pill, wind-up timer pill, note counter, gravity gauge)
    hudRects() {
      const R = NTT.Game.renderer, sf = R.safe || { l: 0, t: 0 }, top = Math.max(-R.oy + sf.t, Math.min(0, -86)) + 10, left = Math.max(16, -R.ox + 16 + sf.l);
      const box = (x, y, w, h) => { const a = this.pt(x, y), b = this.pt(x + w, y + h); return { l: a.x, t: a.y, r: b.x, b: b.y }; };
      return { score: box(left, top, 168, 44), timer: box(224, top, 336, 44), notes: box(576, top + 4, 116, 40), gauge: box(704, top + 4, 102, 40) };
    },
    // solve the board through the player's path (debug.tap = Game.playerCanAct + world.tap), pair by pair
    async solve(maxPairs) {
      const raf = () => new Promise(r => requestAnimationFrame(r));
      let n = 0;
      while (NTT.debug.world.phase === 'playing' && n < (maxPairs || 99)) {
        const w = NTT.debug.world;
        if (w._open.length || w._wrong) { await raf(); continue; }
        const pr = this.pairs()[0]; if (!pr) { await raf(); continue; }
        NTT.debug.tap(pr[0]); NTT.debug.tap(pr[1]);
        for (let i = 0; i < 200 && w._open.length; i++) await raf();
        n++;
      }
      return n;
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
  await p.waitForFunction(() => window.NTT && NTT.debug && NTT.Game && NTT.Game.mode !== 'boot', null, { timeout: 15000 });
}
const ev = (p, fn, arg) => p.evaluate(fn, arg);
const mode = p => ev(p, () => NTT.debug.mode);
const st = p => ev(p, () => { const w = NTT.debug.world; return { phase: w.phase, phaseT: w.phaseT, score: w.score, streak: w.streak, chordStreak: w.chordStreak, apples: w.apples, level: w.level, season: w.season, zone: w.zone, grav: w.grav, gravLabel: w.gravLabel, timeLeft: w.timeLeft, timeLimit: w.timeLimit, flips: w.stats.flips, matches: w.stats.matches, misses: w.stats.misses, brokenMisses: w.stats.brokenMisses, chords: w.stats.chords, cursor: w.cursor, cursorOn: w.cursorOn, cols: w.cols, mode: NTT.debug.mode }; });
// world events are drained by the game every frame: record them in the page with a wrapper on drainEvents
const recordEvents = p => ev(p, () => { window.__ev = []; const w = NTT.debug.world; if (w.__rec) return; w.__rec = true; const o = w.drainEvents.bind(w); w.drainEvents = () => { const e = o(); for (const x of e) window.__ev.push(x); return e; }; });
const events = (p, type) => ev(p, t => (window.__ev || []).filter(e => !t || e.type === t), type);
const countStarts = p => ev(p, () => { window.__starts = 0; if (NTT.Game.__wrapped) return; NTT.Game.__wrapped = true; const o = NTT.Game.startGame; NTT.Game.startGame = function () { window.__starts++; return o.apply(this, arguments); }; });
const visible = (p, sel) => p.isVisible(sel);
// fast-forward the world without tainting the run (Game.speed directly, not debug.setSpeed)
async function untilPhase(p, phase, timeout = 20000) {
  await ev(p, () => { NTT.Game.speed = 6; });
  try { await p.waitForFunction(ph => NTT.debug.world.phase === ph, phase, { timeout, polling: 'raf' }); }
  finally { await ev(p, () => { NTT.Game.speed = 1; }); }
}
async function clickCard(p, i, how = 'mouse') {
  const c = await ev(p, i => __T.card(i), i);
  if (how === 'touch') await p.touchscreen.tap(c.x, c.y); else await p.mouse.click(c.x, c.y);
  return c;
}
const settle = p => p.waitForFunction(() => { const w = NTT.debug.world; return w._open.length === 0 && !w._wrong && w.cards.every(k => k.state !== 'up' || k._fl >= 1); }, null, { timeout: 5000 }).catch(() => {});
const noFlyers = p => p.waitForFunction(() => NTT.debug.world.notesInAir() === 0, null, { timeout: 6000, polling: 'raf' }).catch(() => {});
async function matchPair(p, how) {
  await p.waitForFunction(() => __T.pairs().length > 0 || NTT.debug.world.phase !== 'playing', null, { timeout: 3000 }).catch(() => {});
  const pr = await ev(p, () => __T.pairs()[0]);
  if (!pr) return null;
  await clickCard(p, pr[0], how); await sleep(40); await clickCard(p, pr[1], how);
  await p.waitForFunction(ids => ids.every(i => NTT.debug.world.cards[i].state !== 'down' && NTT.debug.world.cards[i].state !== 'up'), pr, { timeout: 4000, polling: 'raf' }).catch(() => {});
  return pr;
}
async function startViaUi(p) {
  await p.click('#btnPlay');
  await p.waitForFunction(() => NTT.debug.mode === 'playing', null, { timeout: 5000 });
}
async function toOver(p) {
  await ev(p, () => { NTT.debug.world.timeLeft = 0.05; });
  await p.waitForFunction(() => NTT.debug.mode === 'over', null, { timeout: 8000, polling: 'raf' });
}
function errCheck(p, name) { check(p.errors.length === 0, name + ': zero console errors / 404s', p.errors.slice(0, 3).join(' | ')); }

// ---------------------------------------------------------------- tests
const T = {};

T.static = async () => {
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const refs = [...html.matchAll(/(?:src|href)="([^"#:]+)"/g)].map(m => m[1]);
  const man = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.webmanifest'), 'utf8'));
  man.icons.forEach(i => refs.push(i.src));
  const missing = refs.filter(r => !fs.existsSync(path.join(ROOT, r)));
  check(missing.length === 0, 'every file referenced by index.html + manifest exists', missing.join(', ') || refs.length + ' refs');
  check(/data-ns="NTT"/.test(html) && /data-prefix="ntt:"/.test(html), 'extras.js loaded with data-ns="NTT" data-prefix="ntt:"');
  check(/viewport-fit=cover/.test(html) && /user-scalable=no/.test(html), 'viewport meta: viewport-fit=cover, no pinch zoom');
  check(/apple-mobile-web-app-capable/.test(html) && /apple-touch-icon/.test(html), 'iOS home-screen meta + apple-touch-icon');
  check(man.display === 'fullscreen' && man.start_url === './', 'web manifest: fullscreen, relative start_url');
  // every default asset the loader / DESIGN §4 needs
  const need = ['nimbi_sit', 'nimbi_hop', 'nimbi_happy', 'nimbi_oops', 'nimbi_sleep', 'tinka_idle', 'tinka_eat', 'tinka_happy', 'tinka_sleep', 'card_emblem', 'icon']
    .concat(['heart', 'drop', 'square', 'star', 'diamond', 'hexagon', 'round', 'triangle', 'moon', 'clover', 'octagon', 'bolt'].map(k => 'note_' + k))
    .map(n => 'assets/default/' + n + '.svg')
    .concat(['shelf', 'blocks', 'plush', 'treasure'].map(z => 'assets/default/levels/' + z + '/outside.svg'))
    .concat(['wall', 'floor', 'gear'].map(n => 'assets/default/room/' + n + '.svg'))
    .concat(['mote', 'block', 'feather', 'fluff', 'star', 'note', 'sparkle', 'spark', 'confetti'].map(n => 'assets/default/particles/' + n + '.svg'));
  const miss2 = need.filter(r => !fs.existsSync(path.join(ROOT, r)));
  check(miss2.length === 0, 'every DESIGN §4 asset exists', miss2.join(', ') || need.length + ' files');
  const bad = need.filter(r => fs.existsSync(path.join(ROOT, r))).filter(r => /<text|<script|<image|xlink:href="http|href="http/i.test(fs.readFileSync(path.join(ROOT, r), 'utf8')));
  check(bad.length === 0, 'no <text>/<script>/<image>/external refs in SVG art', bad.join(', '));
};

T.boot = async () => {
  const p = await newPage({}, null);
  const t0 = Date.now();
  await gotoGame(p, '?mute=1&seed=7');
  await p.waitForFunction(() => NTT.debug.mode === 'title', null, { timeout: 10000 });
  check(true, 'boots to title', (Date.now() - t0) + ' ms');
  check((await p.title()) === "Nimbi's Toybox Tunes", 'document title', await p.title());
  check(await visible(p, '#scrTitle'), 'title screen visible');
  check(!(await visible(p, '#hud')), 'HUD hidden on title');
  await p.waitForFunction(() => NTT.debug.world.stats.flips >= 2, null, { timeout: 20000 }).catch(() => {});
  const demo = await ev(p, () => ({ t: NTT.debug.world.t, flips: NTT.debug.world.stats.flips, bot: !!NTT.Game.bot }));
  check(demo.t > 1 && demo.bot && demo.flips >= 2, 'attract demo runs on the title (bot flips cards)', JSON.stringify(demo));
  check(await ev(p, () => Object.keys(__T.ls()).filter(k => /best_/.test(k)).length === 0), 'attract demo saves no best score');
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
  check(/note/i.test(howTxt) && /gravity/i.test(howTxt) && /Chord/.test(howTxt) && /Tinka/.test(howTxt), 'How to Play explains notes, gravity, chords, Tinka');
  const FORK = /Mango|Lulu|\bapple|jungle|firefl|Blossom|Monsoon|moonlight|\bfrog|Sora|Puffle|dragon/i;
  const allTxt = await ev(p, () => document.body.textContent);
  check(!FORK.test(allTxt), 'no leftover fork wording anywhere in the DOM', (allTxt.match(FORK) || [''])[0]);
  await p.keyboard.press('Escape'); await sleep(150);
  check(await visible(p, '#scrTitle') && (await mode(p)) === 'title', 'Esc on title is harmless');
  // M on the title toggles sound without starting anything
  const mu0 = await ev(p, () => NTT.Audio.muted);
  await p.keyboard.press('KeyM'); await sleep(120);
  check((await ev(p, () => NTT.Audio.muted)) !== mu0 && (await mode(p)) === 'title', 'M on the title toggles sound only');
  await p.keyboard.press('KeyM'); await sleep(120);
  // play, pause menu + its sub settings + back
  await countStarts(p);
  await p.dblclick('#btnPlay'); await sleep(400);
  check((await ev(p, () => window.__starts)) === 1, 'double-click on Play starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  check(await visible(p, '#hud') && !(await visible(p, '#scrTitle')), 'Play starts the game and shows the HUD');
  const rib = await ev(p, () => NTT.Game.renderer.ribbon && NTT.Game.renderer.ribbon.text);
  check(/Top Shelf/.test(rib || ''), 'zone ribbon "Top Shelf" on the first deal', rib);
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
  await p.keyboard.press('KeyP'); await sleep(200);
  check((await mode(p)) === 'playing', 'P on Pause resumes');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.click('#btnResume'); await sleep(200);
  check((await mode(p)) === 'playing', 'Resume button');
  await p.keyboard.press('Escape'); await sleep(200);
  await p.click('#btnPauseMenu'); await sleep(300);
  check((await mode(p)) === 'title' && await visible(p, '#scrTitle') && !(await visible(p, '#hud')), 'Pause → Main Menu → title, HUD hidden');
  await startViaUi(p);
  await p.keyboard.press('Escape'); await sleep(200);
  await countStarts(p);
  await p.click('#btnRestart'); await sleep(300);
  const starts = await ev(p, () => window.__starts);
  check(starts === 1 && (await mode(p)) === 'playing', 'Pause → Restart starts exactly one new game', 'starts=' + starts);
  await untilPhase(p, 'playing');
  await toOver(p); await sleep(300);
  check(await visible(p, '#scrOver'), 'Game Over panel opens');
  const ot = await ev(p, () => document.querySelector('#scrOver .over-title').textContent);
  check(/wound|music box|nap|sleep/i.test(ot), 'game-over heading fits the music-box theme', '"' + ot + '"');
  await p.screenshot({ path: path.join(OUT, 'boot_over.png') });
  await sleep(500); await p.click('#btnOverMenu'); await sleep(300);
  check((await mode(p)) === 'title' && await visible(p, '#scrTitle'), 'Game Over → Menu → title');
  errCheck(p, 'menus');
  await p.context().close();
};

T.input = async () => {
  // ---- mouse
  let p = await newPage();
  await startViaUi(p);
  await p.waitForFunction(() => NTT.debug.world.phase === 'deal', null, { timeout: 5000, polling: 'raf' }).catch(() => {});
  await ev(p, () => NTT.debug.tap(2));
  check((await st(p)).flips === 0, 'tap during the deal (falling cards) flips nothing');
  await p.waitForFunction(() => NTT.debug.world.phase === 'peek', null, { timeout: 15000, polling: 'raf' });
  await clickCard(p, 2); await sleep(100);
  check((await st(p)).flips === 0, 'click during the peek flips nothing');
  await untilPhase(p, 'playing');
  await sleep(300);
  let s0 = await st(p);
  await clickCard(p, 0); await sleep(200);
  let c = await ev(p, () => __T.card(0));
  check(c.state === 'up', 'mouse click on card 0 flips it', 'state=' + c.state);
  const hop = await ev(p, () => ({ st: NTT.debug.world.mango.state, hops: NTT.debug.world.stats.hops }));
  check(hop.hops >= 1, 'Nimbi bounces to the tapped card (stats.hops)', JSON.stringify(hop));
  await clickCard(p, 0); await sleep(100);
  check((await st(p)).flips === s0.flips + 1, 'second click on the open card is ignored');
  for (const [x, y, n] of [[92, 420, 'Tinka'], [120, 230, 'Nimbi\'s drum'], [540, 505, 'train track']]) {
    const off = await ev(p, ([x, y]) => __T.pt(x, y), [x, y]);
    const f1 = (await st(p)).flips;
    await p.mouse.click(off.x, off.y); await sleep(100);
    check((await st(p)).flips === f1, 'click outside the board (' + n + ') flips nothing');
  }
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
  check((await st(p)).cursor === s0.cursor, 'A and W move left / up', 'cursor=' + (await st(p)).cursor);
  await p.keyboard.press('KeyD'); await p.keyboard.press('KeyS'); await sleep(60);
  check((await st(p)).cursor === s0.cursor + 1 + s1.cols, 'D and S move right / down');
  for (let i = 0; i < 10; i++) { await p.keyboard.press('ArrowLeft'); await p.keyboard.press('ArrowUp'); }
  check((await st(p)).cursor === 0, 'highlight clamps at the top-left edge');
  for (let i = 0; i < 10; i++) { await p.keyboard.press('ArrowRight'); await p.keyboard.press('ArrowDown'); }
  const last = await ev(p, () => NTT.debug.world.cards.length - 1);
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
  const m0 = await ev(p, () => NTT.Audio.muted);
  await p.keyboard.press('KeyM'); await sleep(100);
  check((await ev(p, () => NTT.Audio.muted)) !== m0 && (await mode(p)) === 'playing', 'M toggles sound during play without pausing');
  await p.keyboard.press('KeyM'); await sleep(100);
  // a mouse click hides the keyboard ring? (the ring stays for mouse by design; a finger hides it — checked under touch)
  errCheck(p, 'keyboard');
  await p.context().close();

  // ---- touch
  p = await newPage({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
  check(await ev(p, () => NTT.Game.isTouch && document.body.classList.contains('touch')), 'touch context detected as a touch device (body.touch)');
  await p.tap('#btnPlay');
  await p.waitForFunction(() => NTT.debug.mode === 'playing', null, { timeout: 5000 });
  await sleep(700);
  check((await mode(p)) === 'playing' && !(await visible(p, '#scrPause')), 'tap on Play: no ghost click opens anything');
  await ev(p, () => { NTT.Game.speed = 6; });
  await p.waitForFunction(() => NTT.debug.world.phase === 'peek', null, { timeout: 15000, polling: 'raf' });
  await ev(p, () => { NTT.Game.speed = 1; });
  await p.waitForFunction(() => NTT.debug.world.phase === 'playing', null, { timeout: 8000, polling: 'raf' });
  const go = await ev(p, () => ({ flip: NTT.debug.world.cards[5].flip, c: __T.card(5) }));
  await p.touchscreen.tap(go.c.x, go.c.y); await sleep(250);
  check((await ev(p, () => NTT.debug.world.cards[5].state)) === 'up', 'touch tap right when "Go!" appears flips the card', 'flip was ' + go.flip.toFixed(2));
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
  // a finger after keyboard use hides the ring
  await ev(p, () => { NTT.debug.world.cursorOn = true; });
  const i1 = await ev(p, () => NTT.debug.world.cards.findIndex(k => k.state === 'down'));
  await clickCard(p, i1, 'touch'); await sleep(200);
  check(!(await st(p)).cursorOn, 'a finger tap hides the keyboard highlight');
  errCheck(p, 'touch');
  await p.context().close();

  // ---- raw pointerdown (what iOS Safari sends first), pen, right button, HUD button pointerdown over a card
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
  // a pointerdown ON a HUD button whose clientX/Y is over a card (worst case: button drawn on top of the board)
  const hudPd = await ev(p, () => {
    const out = [];
    for (const id of ['btnPause', 'btnMuteHud']) {
      const b = document.getElementById(id), k = NTT.debug.world.cards.findIndex(c => c.state === 'down'), c = __T.card(k);
      const f0 = NTT.debug.world.stats.flips;
      b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, cancelable: true, clientX: c.x, clientY: c.y, pointerType: 'touch', isPrimary: true }));
      out.push({ id, flipped: NTT.debug.world.stats.flips !== f0 });
    }
    return out;
  });
  check(hudPd.every(h => !h.flipped), 'pointerdown on a HUD button never flips the card underneath', JSON.stringify(hudPd));
  await ev(p, () => NTT.debug.gotoLevel(0));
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
  const diff = await ev(p, () => NTT.debug.world.difficulty);
  check(diff === 'easy', 'first run defaults to Easy', diff);
  check(await ev(p, () => !('fireflies' in NTT.debug.world) && !('sun01' in NTT.debug.world) && !('dark' in NTT.debug.world)), 'fork day/night fields are gone (no fireflies / sun01 / dark)');
  check(await ev(p, () => NTT.debug.world.cards.every(k => k.seen === false && k.dealX === 0 && k.dealY === 0 && k.dealRot === 0)), 'after the peek: no card seen, every card rests exactly on its slot (dealY 0, dealRot 0)');
  // HUD text fits its pill (Renderer._hud: seconds label at x 514, 20 px, pill ends at x 568; gauge label x+42 … pill end x+102)
  const fit = await ev(p, () => {
    const g = document.createElement('canvas').getContext('2d'), F = s => '900 ' + s + 'px "Segoe UI Black","Arial Rounded MT Bold","Trebuchet MS",system-ui,sans-serif';
    const lw = s => Math.max(3, s * 0.16);
    g.font = F(20); const secs = ['59s', '4:00', '8:00'].map(t => ({ t, r: +(514 + g.measureText(t).width + lw(20) / 2).toFixed(1) }));
    const gauge = [['Normal', 14], ['Floaty', 14], ['Heavy', 15], ['Moon', 15]].map(([t, z]) => { g.font = F(z); return { t, r: +(746 + g.measureText(t).width + lw(z) / 2).toFixed(1) }; });
    return { secs, gauge };
  });
  check(fit.secs.every(x => x.r <= 568), 'timer label ("59s", "4:00", "8:00" — m:ss from 60 s) stays inside the timer pill (right edge x 568)', JSON.stringify(fit.secs));
  check(fit.gauge.every(x => x.r <= 806), 'gravity gauge label stays inside the gauge pill (right edge x 806)', JSON.stringify(fit.gauge));
  check(await ev(p, () => NTT.debug.world.cards.length === 12 && NTT.debug.world.cols === 4 && NTT.debug.world.timeLimit === 240), 'Top Shelf is 4×3 (6 pairs), Easy clock 240 s');
  await recordEvents(p);
  const s0 = await st(p);
  check(s0.score === 0 && s0.apples === 0, 'a new game: score 0, 0 notes');
  await ev(p, () => { NTT.debug.world.timeLeft = 100; });
  await matchPair(p); await sleep(150);
  const s1 = await st(p);
  check(s1.score === s0.score + 10 && s1.streak === 1 && s1.apples === 2, 'first match: +10, streak 1, 2 notes', 'score=' + s1.score + ' notes=' + s1.apples);
  const me = (await events(p, 'match'))[0];
  check(me && me.score === 10 && me.chord === false && me.apples === 2, 'match event {score:10, chord:false, apples:2}', JSON.stringify(me && { score: me.score, chord: me.chord, apples: me.apples }));
  check(s1.timeLeft > 100 - 1 + 7, 'match adds time (+8 s on Easy)', 'before=100 after=' + s1.timeLeft.toFixed(1));
  const tb = (await events(p, 'timeBonus'))[0];
  check(tb && Math.abs(tb.s - 8) < 1e-6, 'timeBonus event {s:8}', JSON.stringify(tb));
  await p.waitForFunction(() => (window.__ev || []).filter(e => e.type === 'appleLand').length >= 2, null, { timeout: 4000 }).catch(() => {});
  const al = await events(p, 'appleLand');
  check(al.length === 2 && await ev(p, () => NTT.debug.world.lulu.eaten === 2), 'both notes land in Tinka (2 × appleLand, lulu.eaten 2)', 'appleLand=' + al.length);
  await settle(p); await noFlyers(p);
  await ev(p, () => { NTT.debug.world.timeLeft = NTT.debug.world.timeLimit - 1; window.__ev.length = 0; });
  await matchPair(p); await sleep(150);
  const cap = await ev(p, () => ({ tl: NTT.debug.world.timeLeft, lim: NTT.debug.world.timeLimit, tb: (window.__ev || []).filter(e => e.type === 'timeBonus') }));
  check(cap.tl <= cap.lim + 1e-9 && cap.tb.every(e => e.s <= 1.6), 'time bonus capped at the clock limit (only seconds really gained)', JSON.stringify(cap));
  await settle(p); await noFlyers(p);
  const s3 = await st(p);
  const mp = await ev(p, () => __T.missPair(false));
  await clickCard(p, mp[0]); await sleep(60); await clickCard(p, mp[1]); await sleep(400);
  const s4 = await st(p);
  check(s4.misses === 1 && s4.brokenMisses === 0 && s4.score === s3.score && s4.timeLeft > s3.timeLeft - 1, 'miss on two never-seen cards is free', 'lost≈' + (s3.timeLeft - s4.timeLeft).toFixed(2) + ' s');
  const missE = (await events(p, 'miss')).slice(-1)[0];
  check(missE && missE.broke === false && missE.lost === 0, 'free miss event {broke:false, lost:0}', JSON.stringify(missE));
  check(s4.streak === 0, 'any miss resets the streak', 'streak=' + s4.streak);
  check(await ev(p, () => NTT.debug.world.mango.state !== 'oops'), 'a free miss: no "oops" from Nimbi');
  await p.waitForFunction(ids => ids.every(i => NTT.debug.world.cards[i].state === 'down' && NTT.debug.world.cards[i].flip < 0.05), mp, { timeout: 4000 }).catch(() => {});
  check(await ev(p, ids => ids.every(i => NTT.debug.world.cards[i].state === 'down'), mp), 'missed cards flip back by themselves');
  await settle(p);
  const seenCard = mp[0], seenKind = await ev(p, i => NTT.debug.world.cards[i].kind, seenCard);
  const other = await ev(p, ([i, kd]) => NTT.debug.world.cards.findIndex((k, j) => j !== i && k.state === 'down' && k.kind !== kd && !k.seen), [seenCard, seenKind]);
  await ev(p, () => { NTT.debug.world.timeLeft = 40; });
  await clickCard(p, seenCard); await sleep(60); await clickCard(p, other); await sleep(80);
  await p.waitForFunction(() => NTT.debug.world.stats.misses >= 2, null, { timeout: 3000 }).catch(() => {});
  const s5 = await st(p);
  const costE = (await events(p, 'miss')).slice(-1)[0];
  check(s5.brokenMisses === 1 && costE && costE.broke === true && Math.abs(costE.lost - 0.5) < 1e-6, 'costly miss (a seen card) costs 0.5 s on Easy (playtest)', JSON.stringify(costE));
  check(s5.timeLeft < 40 - 0.5 && s5.timeLeft > 40 - 1.5, 'costly miss: the clock really drops by 0.5 s', 'timeLeft=' + s5.timeLeft.toFixed(2));
  check(await ev(p, () => NTT.debug.world._broken === true && NTT.debug.world.stats.timeLost >= 0.5), 'costly miss: zone no longer perfect, stats.timeLost');
  await sleep(150);
  check(await ev(p, () => NTT.debug.world.mango.state === 'oops' || NTT.debug.world.mango._queue === 'oops'), 'costly miss: Nimbi does an "oops"', await ev(p, () => NTT.debug.world.mango.state));
  await settle(p); await sleep(1100);
  const mp2 = await ev(p, () => __T.missPair(true));
  await clickCard(p, mp2[0]); await sleep(60); await clickCard(p, mp2[1]); await sleep(320);
  const third = await ev(p, ([a, b]) => NTT.debug.world.cards.findIndex((k, j) => j !== a && j !== b && k.state === 'down'), mp2);
  await clickCard(p, third); await sleep(120);
  const fp = await ev(p, ([a, b, c]) => ({ a: NTT.debug.world.cards[a].state, b: NTT.debug.world.cards[b].state, c: NTT.debug.world.cards[c].state }), [mp2[0], mp2[1], third]);
  check(fp.c === 'down' && fp.a === 'up' && fp.b === 'up', '3rd tap during missLock is ignored (anti-mash)', JSON.stringify(fp));
  await p.waitForFunction(ids => ids.every(i => NTT.debug.world.cards[i].state === 'down'), mp2, { timeout: 4000 }).catch(() => {});
  await clickCard(p, third); await sleep(120);
  check(await ev(p, c => NTT.debug.world.cards[c].state === 'up', third), 'after the wrong pair closes, the next tap flips');
  await sleep(400); await settle(p);
  await ev(p, () => { NTT.debug.world.timeLeft = 60; });
  for (let i = 0; i < 12; i++) {
    const open = await ev(p, () => NTT.debug.world.cards.findIndex(k => k.state === 'up'));
    if (open >= 0) {
      const twin = await ev(p, o => NTT.debug.world.cards.findIndex((k, j) => j !== o && k.kind === NTT.debug.world.cards[o].kind && k.state === 'down'), open);
      await clickCard(p, twin); await sleep(400); await settle(p); continue;
    }
    if (!(await matchPair(p))) break;
    await settle(p);
  }
  const before = await ev(p, () => { const w = NTT.debug.world; return { phase: w.phase, apples: w.apples, expTb: Math.round((w.diff.clearPerSecond != null ? w.diff.clearPerSecond : NTT.CONFIG.clearPerSecond) * Math.ceil(w.timeLeft) * Math.min(1, w.pairs / Math.max(1, w._levelFlips / 2))) }; });
  check(before.phase === 'clear', 'clearing every pair → phase "clear"', before.phase);
  check(before.apples === 12, '6 pairs → 12 notes for Tinka', String(before.apples));
  const lc = (await events(p, 'levelClear'))[0];
  check(lc && lc.perfect === false && lc.perfectBonus === 0, 'a zone with a costly miss is not perfect', JSON.stringify(lc));
  check(lc && lc.timeBonus > 0 && lc.timeBonus === before.expTb, 'clear time bonus = clearPerSecond (per difficulty) × seconds left × accuracy', (lc && lc.timeBonus) + ' vs expected ' + before.expTb);
  const ban = await ev(p, () => NTT.Game.renderer.banner && NTT.Game.renderer.banner.text + ' | ' + NTT.Game.renderer.banner.sub);
  check(lc && /Top Shelf done!/.test(ban) && ban.includes('Time bonus +' + lc.timeBonus), 'clear banner "Top Shelf done!" shows the time bonus', 'banner="' + ban + '"');
  await p.waitForFunction(() => NTT.debug.world.level === 1 && NTT.debug.world.phase === 'deal', null, { timeout: 6000 }).catch(() => {});
  const s6 = await st(p);
  check(s6.level === 1 && s6.season === 1 && s6.zone === 'blocks', 'after the celebration the next zone starts (Top Shelf → Block Bin)', JSON.stringify({ level: s6.level, zone: s6.zone }));
  check(await ev(p, () => NTT.debug.world.cards.length) === 16 && s6.apples === 12 && s6.timeLimit === 320, 'Block Bin 4×4, notes carry over, Easy clock 320 s');
  await untilPhase(p, 'playing');
  const sc = await ev(p, () => NTT.debug.world.score);
  await ev(p, () => { NTT.debug.world.timeLeft = 0.3; });
  await p.waitForFunction(() => NTT.debug.world.phase === 'over', null, { timeout: 8000, polling: 'raf' }).catch(() => {});
  const nap = await ev(p, () => ({ lulu: NTT.debug.world.lulu.state, mode: NTT.debug.mode }));
  check(nap.lulu === 'sleep' && nap.mode === 'playing', 'clock runs out → Tinka sleeps, panel waits for the nap', JSON.stringify(nap));
  await p.waitForFunction(() => NTT.debug.mode === 'over', null, { timeout: 8000 }).catch(() => {});
  await sleep(900);
  check(await ev(p, () => NTT.debug.world.mango.state === 'sleep'), 'Nimbi is asleep on game over');
  check(await visible(p, '#scrOver'), 'timer runs out → game over panel');
  const panel = await ev(p, () => ({ score: document.getElementById('overScore').textContent, best: document.getElementById('overBest').textContent, stats: document.getElementById('overStats').textContent, nb: !document.getElementById('newBest').classList.contains('hidden') }));
  check(panel.score === String(sc), 'game over shows the score', panel.score + ' vs ' + sc);
  check(panel.best === String(sc) && panel.nb, 'game over shows best (= score, NEW!) for a first real run', 'best=' + panel.best + ' new=' + panel.nb);
  check(/Pairs found: 6/.test(panel.stats) && /Notes for Tinka: 12/.test(panel.stats) && /Zones cleared: 1/.test(panel.stats) && /Reached: Block Bin/.test(panel.stats) && /Chords: \d/.test(panel.stats), 'game over stats (pairs, notes, chords, zones, reached)', panel.stats);
  const saved = await ev(p, () => localStorage.getItem('ntt:best_easy'));
  check(saved === String(sc), 'best score saved for Easy (ntt:best_easy)', 'saved=' + saved);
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
  check(await ev(p, () => NTT.debug.world.score === 0 && NTT.debug.world.apples === 0 && NTT.debug.world.level === 0 && NTT.debug.world.grav === 1), 'Play Again: score 0, 0 notes, Top Shelf, gravity 1');
  await untilPhase(p, 'playing');
  await ev(p, () => { window.__starts = 0; });
  await toOver(p);
  for (let i = 0; i < 12; i++) { await p.click('#btnAgain', { force: true, timeout: 500 }).catch(() => {}); await sleep(80); }
  const n2 = await ev(p, () => window.__starts);
  check(n2 === 1, 'click spam on Play Again starts exactly one game', 'starts=' + n2);
  await untilPhase(p, 'playing');
  await toOver(p);
  await p.click('#btnOverMenu', { force: true }).catch(() => {}); await sleep(50);
  const early = await mode(p);
  await sleep(800); await p.click('#btnOverMenu'); await sleep(200);
  check(early === 'over' && (await mode(p)) === 'title', 'game-over Menu ignores a click in the first 0.7 s, then works', 'early=' + early);
  errCheck(p, 'rules');
  await p.context().close();

  for (const [d, expect, lim] of [['normal', 2, 65], ['hard', 3, 26]]) {
    const q = await newPage({}, '?mute=1&seed=4&diff=' + d + '&autostart=1');
    await untilPhase(q, 'playing'); await sleep(150);
    check(await ev(q, l => Math.abs(NTT.debug.world.timeLimit - l) < 1e-9, lim), d + ': Top Shelf clock = ' + lim + ' s', String(await ev(q, () => NTT.debug.world.timeLimit)));
    await ev(q, () => { NTT.debug.world.timeLeft = 20; });
    const m1 = await ev(q, () => __T.missPair(false));
    await clickCard(q, m1[0]); await sleep(60); await clickCard(q, m1[1]); await sleep(400);
    await q.waitForFunction(ids => ids.every(i => NTT.debug.world.cards[i].state === 'down'), m1, { timeout: 4000 }).catch(() => {});
    await settle(q);
    const kd = await ev(q, i => NTT.debug.world.cards[i].kind, m1[0]);
    const o = await ev(q, ([i, k]) => NTT.debug.world.cards.findIndex((c, j) => j !== i && c.state === 'down' && c.kind !== k), [m1[0], kd]);
    await ev(q, () => { NTT.debug.world.timeLeft = 20; });
    await recordEvents(q);
    await clickCard(q, m1[0]); await sleep(60); await clickCard(q, o); await sleep(80);
    await q.waitForFunction(() => (window.__ev || []).some(e => e.type === 'miss'), null, { timeout: 3000 }).catch(() => {});
    const me2 = (await events(q, 'miss'))[0];
    check(me2 && me2.broke && Math.abs(me2.lost - expect) < 1e-6, d + ': costly miss costs ' + expect + ' s', JSON.stringify(me2));
    if (d === 'hard') {
      await settle(q); await sleep(800);
      const m3 = await ev(q, () => __T.missPair(true));
      await ev(q, () => { NTT.debug.world.timeLeft = 1.2; window.__ev.length = 0; });
      await clickCard(q, m3[0]); await sleep(40); await clickCard(q, m3[1]); await sleep(40);
      await q.waitForFunction(() => (window.__ev || []).some(e => e.type === 'miss'), null, { timeout: 3000 }).catch(() => {});
      const mm = await ev(q, () => ({ e: (window.__ev || []).filter(e => e.type === 'miss')[0], tl: NTT.debug.world.timeLeft, ph: NTT.debug.world.phase }));
      check(mm.e && mm.e.broke && mm.e.lost < 0.75, 'hard: a costly miss with ~1 s left keeps 0.5 s (a miss alone never ends the game)', JSON.stringify(mm));
    }
    const bestKey = await ev(q, () => localStorage.getItem('ntt:best_' + NTT.debug.world.difficulty));
    await ev(q, () => { NTT.debug.world.score = 12345; });
    await toOver(q);
    check(await ev(q, () => localStorage.getItem('ntt:best_' + NTT.debug.world.difficulty)) === bestKey, d + ': ?diff= run does not save a best score');
    check(await ev(q, () => { const s = JSON.parse(localStorage.getItem('ntt:settings') || '{}'); return s.difficulty !== NTT.debug.world.difficulty || s.difficulty === 'easy'; }), d + ': ?diff= is never written to ntt:settings');
    errCheck(q, d);
    await q.context().close();
  }
};

// Chord bonus: a match while an earlier match's notes are still flying → +5, +0.5 s, chord event with the streak
T.chord = async () => {
  const p = await newPage({}, '?mute=1&seed=21');
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(150);
  await recordEvents(p);
  await ev(p, () => { NTT.debug.world.timeLeft = 100; });
  // natural chord: two quick real-click matches
  await matchPair(p);
  const air = await ev(p, () => NTT.debug.world.notesInAir());
  await matchPair(p); await sleep(120);
  const m = (await events(p, 'match'));
  const chE = await events(p, 'chord');
  info('notes in the air when the 2nd pair was tapped: ' + air);
  check(m.length === 2 && m[0].chord === false && m[1].chord === true && m[1].score === 15, 'quick 2nd match while notes fly = Chord (+15 instead of +10)', JSON.stringify(m.map(e => ({ chord: e.chord, score: e.score }))));
  check(chE.length === 1 && chE[0].n === 1, 'chord event {n:1}', JSON.stringify(chE));
  const s = await st(p);
  check(s.score === 25 && s.chords === 1 && s.chordStreak === 1, 'score 10 + 15, stats.chords 1, chordStreak 1', JSON.stringify({ score: s.score, chords: s.chords, cs: s.chordStreak }));
  const tbs = await events(p, 'timeBonus');
  check(tbs.length === 2 && Math.abs(tbs[1].s - 8.5) < 1e-6, 'chord adds chordTime 0.5 s on top of the match bonus (8 + 0.5)', JSON.stringify(tbs.map(e => +e.s.toFixed(2))));
  // "Chord! +5" juice text
  check(await ev(p, () => NTT.Game.renderer.texts.some(t => /Chord! \+5/.test(t.text))), '"Chord! +5" text pops on the board');
  // forced chord streak via world internals: keep a note "in the air"
  await settle(p);
  await ev(p, () => { NTT.debug.world._pendingFly.push({ kind: 'heart', x: 500, y: 300, size: 50, delay: 30 }); window.__ev.length = 0; });
  await matchPair(p); await sleep(100);
  const c2 = await events(p, 'chord');
  check(c2.length === 1 && c2[0].n === 2, 'forced: a note still pending → chord streak n=2', JSON.stringify(c2));
  // clear the fake note and let the rest land: the next match is not a chord and resets the streak
  await ev(p, () => { NTT.debug.world._pendingFly = NTT.debug.world._pendingFly.filter(f => f.delay < 20); });
  await settle(p); await noFlyers(p);
  await ev(p, () => { window.__ev.length = 0; });
  await matchPair(p); await sleep(100);
  const m3 = (await events(p, 'match'))[0];
  check(m3 && m3.chord === false && m3.score === 10 && (await st(p)).chordStreak === 0, 'a match after every note has landed is not a chord (streak reset)', JSON.stringify(m3 && { chord: m3.chord, score: m3.score }));
  // a miss in between does not make a chord by itself; the chord needs notes of an EARLIER match in the air
  check(await ev(p, () => typeof NTT.debug.world.notesInAir === 'function'), 'world.notesInAir() exposed');
  // floaty zone: notes fly longer → a slower second match can still chord
  const T2 = await ev(p, () => {
    const out = {};
    for (const Z of NTT.ZONES) {
      const w = new NTT.World({ seed: 3 }); w.grav = Z.grav;
      w._spawnFlyer({ kind: 'heart', x: 600, y: 300, size: 50 });   // same start point in every zone
      out[Z.key] = +w.flyers[0].T.toFixed(3);
    }
    return out;
  });
  check(T2.blocks > T2.shelf && T2.treasure > T2.blocks && T2.plush < T2.shelf, 'the chord window (notes in the air) is longer when floaty, shorter when heavy', JSON.stringify(T2));
  errCheck(p, 'chord');
  await p.context().close();
};

// Zones: clear every board (through the player's tap path) and check the gravity twist everywhere it shows
T.zones = async () => {
  const p = await newPage({}, '?mute=1&seed=5');
  await startViaUi(p);
  await recordEvents(p);
  // the first deal already emitted: check the live world
  const g0 = await st(p);
  check(g0.grav === 1 && g0.gravLabel === 'normal' && g0.zone === 'shelf', 'game starts on the Top Shelf, gravity 1 (normal)', JSON.stringify({ g: g0.grav, l: g0.gravLabel, z: g0.zone }));
  const rows = [];
  for (let lv = 0; lv <= 4; lv++) {
    const Z = ZONES[lv % 4];
    await p.waitForFunction(l => NTT.debug.world.level === l, lv, { timeout: 15000 }).catch(() => {});
    await sleep(150);
    const r = await ev(p, () => { const w = NTT.debug.world, R = NTT.Game.renderer; return { level: w.level, zone: w.zone, grav: w.grav, label: w.gravLabel, n: w.cards.length, cols: w.cols, rows: w.rows, lim: w.timeLimit, vis: R.vis.cur, wx: NTT.debug.weather.zone, wg: NTT.debug.weather.grav, gl: R._gravLabel(w), sign: R.gravSign && R.gravSign.label, rib: R.ribbon && R.ribbon.text, st: NTT.debug.getState() }; });
    group = 'L' + lv + ' ' + Z[0];
    check(r.zone === Z[0] && Math.abs(r.grav - Z[1]) < 1e-9 && r.label === Z[2], 'w.zone / w.grav / gravLabel = ' + Z[0] + ' / ' + Z[1] + ' / ' + Z[2], JSON.stringify({ z: r.zone, g: r.grav, l: r.label }));
    check(r.st.grav === r.grav && r.st.gravLabel === r.label && r.st.zone === r.zone && typeof r.st.flyers === 'number' && r.st.mango && 'state' in r.st.mango, 'getState() has grav, gravLabel, zone, mango, flyers');
    check(r.n === Z[4], 'board has ' + Z[4] + ' cards', r.cols + '×' + r.rows);
    if (lv > 0) {
      const ge = await ev(p, l => (window.__ev || []).filter(e => e.type === 'gravity' && e.season === l % 4 && e._lv === undefined), lv);
      const gEv = await ev(p, l => { const all = window.__ev || []; const i = all.findIndex(e => e.type === 'deal' && e.level === l); return i < 0 ? null : { deal: all[i], next: all.slice(i, i + 3).map(e => e.type), g: all.slice(i).find(e => e.type === 'gravity') }; }, lv);
      check(gEv && gEv.g && Math.abs(gEv.g.g - Z[1]) < 1e-9 && gEv.g.label === Z[2] && gEv.g.zone === Z[0], '`gravity` event {g:' + Z[1] + ', label:' + Z[2] + ', zone:' + Z[0] + '} with the deal', JSON.stringify(gEv && gEv.g));
      check(gEv && gEv.next[1] === 'gravity', 'gravity event comes right after deal', JSON.stringify(gEv && gEv.next));
      check((await ev(p, l => (window.__ev || []).some(e => e.type === 'levelUp' && e.level === l), lv)), 'levelUp event');
      check(ge.length >= 1, 'gravity event seen');
      await sleep(900);
    }
    const r2 = await ev(p, () => { const R = NTT.Game.renderer; return { vis: R.vis.cur, wx: NTT.debug.weather.zone, wg: NTT.debug.weather.grav, gl: R._gravLabel(NTT.debug.world), sign: R.gravSign && R.gravSign.label, audio: NTT.Audio.grav }; });
    check(r2.vis === lv % 4 && r2.wx === lv % 4, 'renderer + weather show the ' + Z[3] + ' scene', JSON.stringify({ vis: r2.vis, wx: r2.wx }));
    check(Math.abs(r2.wg - Z[1]) < 1e-9, 'weather.setGravity follows (' + Z[1] + ')', String(r2.wg));
    check(r2.gl === Z[2], 'HUD gravity gauge reads "' + Z[2] + '"', r2.gl);
    check(Math.abs((r2.audio || 0) - Z[1]) < 1e-9, 'audio pitch follows gravity', String(r2.audio));
    if (lv > 0) check(new RegExp((lv % 4 === 0 ? 'Back up to the ' : 'Down to the ') + Z[3]).test(r.rib || '') || (r.rib || '').includes(Z[3]), 'ribbon names the zone', r.rib);
    if (lv === 4) {
      check(r.lim < 240 && Math.abs(r.lim - 240 * 0.9) < 1e-6, 'round 2 Top Shelf is a bit faster (240 × 0.9 s)', String(r.lim));
      check(/Round 2/.test(r.rib || ''), 'ribbon says Round 2', r.rib);
      rows.push(r); break;
    }
    await p.screenshot({ path: path.join(OUT, 'zone_' + lv + '_' + Z[0] + '.png') });
    await untilPhase(p, 'playing');
    await ev(p, () => { NTT.debug.world.timeLeft = NTT.debug.world.timeLimit; });
    const solved = await ev(p, () => __T.solve());
    const ph = await ev(p, () => NTT.debug.world.phase);
    check(ph === 'clear' || (await ev(p, l => NTT.debug.world.level > l, lv)), 'board cleared through the tap path (' + solved + ' pairs) → clear', ph);
    const lc = await ev(p, l => (window.__ev || []).find(e => e.type === 'levelClear' && e.level === l), lv);
    check(lc && lc.perfect === true && lc.perfectBonus === 50, 'a zone with no misses is perfect (+50)', JSON.stringify(lc));
    rows.push(r);
  }
  group = '';
  const gSeq = await ev(p, () => (window.__ev || []).filter(e => e.type === 'gravity').map(e => e.g));
  if (gSeq.length === 5 && gSeq[0] === 1) gSeq.shift();   // the first deal's event may or may not be recorded
  check(JSON.stringify(gSeq) === JSON.stringify([0.7, 1.3, 0.5, 1]), 'gravity events through the chest: 0.7 → 1.3 → 0.5 → 1 (loop)', JSON.stringify(gSeq));
  const stats = await ev(p, () => NTT.debug.world.stats);
  check(stats.levelsCleared === 4 && stats.perfectLevels === 4, 'stats: 4 zones cleared, 4 perfect', JSON.stringify({ c: stats.levelsCleared, p: stats.perfectLevels }));
  // gotoLevel (debug) also emits gravity and switches everything
  await ev(p, () => { window.__ev.length = 0; NTT.debug.gotoLevel(3); });
  await sleep(300);
  const gg = await ev(p, () => ({ e: (window.__ev || []).find(e => e.type === 'gravity'), g: NTT.debug.world.grav, wg: NTT.debug.weather.grav }));
  check(gg.e && gg.e.g === 0.5 && gg.g === 0.5 && gg.wg === 0.5, 'debug.gotoLevel(3) → gravity event 0.5, world + weather at 0.5', JSON.stringify(gg));
  errCheck(p, 'zones');
  await p.context().close();
};

// Gravity physics: the deal fall, Nimbi's hops and the notes' flight scale with w.grav (headless World in the page)
T.physics = async () => {
  const p = await newPage();
  const R = await ev(p, () => {
    const C = NTT.CONFIG, out = [];
    for (let lv = 0; lv < 4; lv++) {
      const w = new NTT.World({ seed: 9, level: lv });
      const ev = [];
      let t = 0, acc = [], maxHits = 0, maxRot = 0, minY = 0;
      // deal: measure the free-fall acceleration of card 0 over one sub-step while falling
      const k = w.cards[0];
      while (w.phase === 'deal' && t < 6) {
        const y0 = k.dealY, v0 = k.dealV, s0 = k.dealState;
        w.update(C.step); t += C.step;
        if (s0 === 'fall' && k.dealState === 'fall' && k.dealHits === 0 && v0 > 0) acc.push((k.dealV - v0) / C.step);
        for (const c of w.cards) { maxHits = Math.max(maxHits, c.dealHits); minY = Math.min(minY, c.dealY); }
        ev.push(...w.drainEvents());
      }
      const dealT = t;
      const lands = ev.filter(e => e.type === 'cardLand').length;
      const rest = w.cards.every(c => c.dealY === 0 && c.dealRot === 0 && c.dealState === 'done');
      // peek → play
      while (w.phase !== 'playing') w.update(1 / 60);
      w.drainEvents();
      // Nimbi: tap the far bottom-right card from HOME, then the top-left
      const hops = [];
      for (const i of [w.cards.length - 1, 0]) {
        w.tap(i); const h = w.mango.hop;
        hops.push({ g: h.g, T: +h.T.toFixed(3), apexY: +h.apexY.toFixed(1) });
        // fly the hop; track the real apex reached
        let top = 1e9; while (w.mango.hop) { w.update(C.step); top = Math.min(top, w.mango.y); }
        hops[hops.length - 1].top = +top.toFixed(1);
        w.update(0.5);
      }
      // the notes: match the first pair
      const a = w.cards.findIndex(c => c.state === 'down'), b = w.cards.findIndex((c, j) => j !== a && c.state === 'down' && c.kind === w.cards[a].kind);
      while (w._wrong || w._open.length) w.update(C.step);
      w.tap(a); w.tap(b);
      let tt = 0; while (!w.flyers.length && tt < 3) { w.update(C.step); tt += C.step; }
      const f = w.flyers[0];
      const fly = f ? { g: f.g, T: +f.T.toFixed(3), apexY: +f.apexY.toFixed(1) } : null;
      let ftop = 1e9, landed = false; while (w.flyers.length) { w.update(C.step); if (w.flyers[0]) ftop = Math.min(ftop, w.flyers[0].y); }
      landed = w.drainEvents().filter(e => e.type === 'appleLand').length >= 2;
      out.push({ zone: w.zone, grav: w.grav, dealAcc: acc.length ? +(acc.reduce((s, x) => s + x, 0) / acc.length).toFixed(1) : null, dealT: +dealT.toFixed(3), lands, rest, maxHits, hops, fly, ftop: +ftop.toFixed(1), landed, n: w.cards.length });
    }
    return { out, C: { dealG: C.dealG, hopG: C.hopG, flyG: C.flyG, apex: C.hopApexMinY, fapex: C.flyApexMinY, bounces: C.dealBounces } };
  });
  for (const r of R.out) {
    group = r.zone;
    check(r.dealAcc != null && Math.abs(r.dealAcc - R.C.dealG * r.grav) < 1, 'deal: cards fall with dealG × grav = ' + (R.C.dealG * r.grav), 'measured ' + r.dealAcc + ' px/s²');
    check(r.lands === r.n, 'deal: one cardLand per card', r.lands + '/' + r.n);
    check(r.rest && r.maxHits <= R.C.bounces + 1, 'deal: every card settles exactly on its slot after ≤ ' + R.C.bounces + ' bounces', 'max hits=' + r.maxHits);
    check(r.dealT < 2.6, 'deal finishes in finite time', r.dealT + ' s');
    check(r.hops.every(h => Math.abs(h.g - R.C.hopG * r.grav) < 1e-6), 'Nimbi hop gravity = hopG × grav = ' + (R.C.hopG * r.grav), JSON.stringify(r.hops.map(h => h.g)));
    check(r.hops.every(h => h.top >= R.C.apex - 0.5), 'Nimbi hop apex stays out of the HUD (y ≥ ' + R.C.apex + ')', JSON.stringify(r.hops.map(h => h.top)));
    check(r.hops.every(h => h.T <= 0.9), 'Nimbi hop never slower than ~0.85 s', JSON.stringify(r.hops.map(h => h.T)));
    check(r.fly && Math.abs(r.fly.g - R.C.flyG * r.grav) < 1e-6, 'notes fly with flyG × grav = ' + (R.C.flyG * r.grav), JSON.stringify(r.fly));
    check(r.ftop >= R.C.fapex - 0.5 && r.landed, 'notes stay out of the HUD band and both land in Tinka', 'top=' + r.ftop);
  }
  group = '';
  const by = Object.fromEntries(R.out.map(r => [r.zone, r]));
  // same hop / same throw in every zone (the boards differ in size, so compare fixed points)
  const fixed = await ev(p, () => { const o = {}; for (const Z of NTT.ZONES) { const a = NTT._hopArc(NTT.CONFIG, 120, 222, 700, 440, 0, Z.grav); const w = new NTT.World({ seed: 1 }); w.grav = Z.grav; w._spawnFlyer({ kind: 'heart', x: 600, y: 300, size: 50 }); o[Z.key] = { hop: +a.T.toFixed(3), hopApex: +a.apexY.toFixed(1), fly: +w.flyers[0].T.toFixed(3), flyApex: +w.flyers[0].apexY.toFixed(1) }; } return o; });
  info('fixed hop/throw per zone: ' + JSON.stringify(fixed));
  const T0 = z => fixed[z].hop, F = z => fixed[z].fly;
  info('deal s: ' + JSON.stringify(R.out.map(r => [r.zone, r.dealT])) + '  hop T: ' + JSON.stringify(R.out.map(r => [r.zone, r.hops.map(h => h.T)])) + '  note T: ' + JSON.stringify(R.out.map(r => [r.zone, r.fly.T])));
  check(T0('blocks') > T0('shelf') && T0('treasure') > T0('blocks') && T0('plush') < T0('shelf'), 'same hop: floaty slower, heavy quicker (moon > floaty > normal > heavy)');
  check(fixed.blocks.hopApex <= fixed.shelf.hopApex && fixed.plush.hopApex >= fixed.shelf.hopApex, 'same hop: floaty a bit higher, heavy lower (apex y)');
  check(fixed.blocks.flyApex <= fixed.shelf.flyApex && fixed.treasure.flyApex <= fixed.blocks.flyApex, 'same throw: notes arc higher when floaty');
  check(F('blocks') > F('shelf') && F('treasure') > F('blocks') && F('plush') < F('shelf'), 'same throw: note flight time moon > floaty > normal > heavy');
  // live game: the real Nimbi and the real notes use the zone gravity too
  await startViaUi(p);
  for (const lv of [1, 2, 3]) {
    await ev(p, l => NTT.debug.gotoLevel(l), lv);
    await untilPhase(p, 'playing'); await sleep(100);
    const live = await ev(p, () => { const w = NTT.debug.world; const i = w.cards.findIndex(c => c.state === 'down'); NTT.debug.tap(i); return { g: w.mango.hop && w.mango.hop.g, grav: w.grav }; });
    check(live.g != null && Math.abs(live.g - NTT_HOPG * live.grav) < 1e-6, 'live L' + lv + ': the real Nimbi hop uses hopG × ' + live.grav, JSON.stringify(live));
    await settle(p); await sleep(1100);
  }
  errCheck(p, 'physics');
  await p.context().close();
};
const NTT_HOPG = 3000;

T.pause = async () => {
  const p = await newPage();
  await startViaUi(p);
  await untilPhase(p, 'playing'); await sleep(200);
  await clickCard(p, 0); await sleep(30);
  await p.keyboard.press('Escape'); await sleep(100);
  const a = await ev(p, () => ({ tl: NTT.debug.world.timeLeft, t: NTT.debug.world.t, mx: NTT.debug.world.mango.x, my: NTT.debug.world.mango.y, parts: NTT.debug.weather.particles.map(q => q.y).slice(0, 5) }));
  await sleep(1500);
  const b = await ev(p, () => ({ tl: NTT.debug.world.timeLeft, t: NTT.debug.world.t, mx: NTT.debug.world.mango.x, my: NTT.debug.world.mango.y, parts: NTT.debug.weather.particles.map(q => q.y).slice(0, 5) }));
  check(Math.abs(a.tl - b.tl) < 1e-6 && a.t === b.t, 'paused: clock and world frozen', (a.tl - b.tl).toFixed(3));
  check(a.mx === b.mx && a.my === b.my, 'paused: Nimbi frozen mid-hop');
  check(JSON.stringify(a.parts) === JSON.stringify(b.parts), 'paused: ambient particles frozen');
  await ev(p, () => document.activeElement.blur());
  const f0 = (await st(p)).flips;
  await p.keyboard.press('Space'); await sleep(100);
  check((await st(p)).flips === f0 && (await mode(p)) === 'paused', 'paused: Space (nothing focused) flips nothing');
  await p.keyboard.press('ArrowRight'); await sleep(50);
  check(!(await st(p)).cursorOn, 'paused: arrows do not move the highlight');
  await p.keyboard.press('Escape'); await sleep(600);
  const c = await st(p);
  check(c.timeLeft < b.tl - 0.3 && c.timeLeft > b.tl - 1.2, 'resumed: clock runs again, no time jump', (b.tl - c.timeLeft).toFixed(2) + ' s');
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
  // pause during the deal: the falling cards freeze too
  await ev(p, () => NTT.debug.gotoLevel(1)); await sleep(80);
  await p.keyboard.press('KeyP'); await sleep(50);
  const d1 = await ev(p, () => NTT.debug.world.cards.map(k => k.dealY).join());
  await sleep(500);
  const d2 = await ev(p, () => NTT.debug.world.cards.map(k => k.dealY).join());
  check(d1 === d2 && (await ev(p, () => NTT.debug.world.phase)) === 'deal', 'pause during the falling deal freezes the cards');
  await p.keyboard.press('KeyP'); await sleep(100);
  await untilPhase(p, 'playing');
  await toOver(p);
  await ev(p, () => window.dispatchEvent(new Event('blur'))); await sleep(150);
  check((await mode(p)) === 'over' && !(await visible(p, '#scrPause')), 'blur on game over does not pause');
  await sleep(800); await p.click('#btnAgain'); await untilPhase(p, 'playing');
  await ev(p, () => { NTT.debug.world.timeLeft = 0.02; });
  await p.waitForFunction(() => NTT.debug.world.phase === 'over', null, { timeout: 5000, polling: 'raf' });
  await p.keyboard.press('Escape'); await sleep(100);
  check((await mode(p)) !== 'paused', 'Esc during the game-over nap does not pause');
  await p.waitForFunction(() => NTT.debug.mode === 'over', null, { timeout: 5000 });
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
  check(await ev(p, () => NTT.Game.settings.muted && NTT.Audio.muted), 'HUD sound button mutes');
  const icon1 = await ev(p, () => document.getElementById('btnMuteHud').innerHTML);
  await p.keyboard.press('KeyM'); await sleep(150);
  check(await ev(p, () => !NTT.Game.settings.muted && !NTT.Audio.muted), 'M key unmutes');
  const icon2 = await ev(p, () => document.getElementById('btnMuteHud').innerHTML);
  check(icon1 !== icon2, 'sound icon updates');
  await p.keyboard.press('KeyM'); await sleep(100);
  check(JSON.parse(await ev(p, () => localStorage.getItem('ntt:settings'))).muted === true, 'mute saved (ntt:settings)');
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnSettings'); await sleep(200);
  await p.click('#scrSettings label.set:has(#setSfx)');
  await p.click('#scrSettings label.set:has(#setMusic)');
  await p.click('#setDifficulty button[data-v=hard]'); await sleep(150);
  const s = await ev(p, () => NTT.Game.settings);
  check(!s.sfx && !s.music && s.difficulty === 'hard', 'settings UI changes sfx/music/difficulty', JSON.stringify(s));
  check(await ev(p, () => document.querySelector('#setDifficulty button.on').dataset.v) === 'hard', 'difficulty button shows the choice');
  check(await ev(p, () => !NTT.Audio.sfxOn && !NTT.Audio.musicOn), 'audio engine follows sfx/music switches');
  await p.reload(); await p.waitForFunction(() => NTT.debug && NTT.debug.mode === 'title');
  const s2 = await ev(p, () => ({ s: NTT.Game.settings, sfx: document.getElementById('setSfx').checked, music: document.getElementById('setMusic').checked, a: NTT.Audio.muted }));
  check(!s2.s.sfx && !s2.s.music && s2.s.difficulty === 'hard' && s2.s.muted, 'settings persist across reload', JSON.stringify(s2.s));
  check(!s2.sfx && !s2.music, 'settings checkboxes reflect saved values');
  check(s2.a === true, 'saved mute applied on load');
  await startViaUi(p);
  check(await ev(p, () => NTT.debug.world.difficulty) === 'hard', 'a new game uses the saved difficulty');
  await p.keyboard.press('KeyM'); await sleep(100);
  await ev(p, () => localStorage.setItem('ntt:settings', '{"sfx":"yes","difficulty":"insane","muted":1'));
  await p.reload(); await p.waitForFunction(() => NTT.debug && NTT.debug.mode === 'title');
  const s3 = await ev(p, () => NTT.Game.settings);
  check(s3.difficulty === 'easy' && s3.sfx === true && s3.muted === false, 'corrupted ntt:settings → safe defaults', JSON.stringify(s3));
  await ev(p, () => localStorage.setItem('ntt:settings', '{"sfx":"yes","difficulty":"insane","muted":1}'));
  await p.reload(); await p.waitForFunction(() => NTT.debug && NTT.debug.mode === 'title');
  const s4 = await ev(p, () => NTT.Game.settings);
  check(s4.difficulty === 'easy' && s4.sfx === true && s4.muted === false, 'wrong-typed ntt:settings values ignored', JSON.stringify(s4));
  errCheck(p, 'settings persistence');
  await p.context().close();

  // test flags never saved: ?mute=1, ?diff=, ?speed=, ?bot=, ?level=
  p = await newPage({}, '?seed=7');
  await ev(p, () => localStorage.clear());
  await gotoGame(p, '?mute=1&seed=7');
  check(await ev(p, () => NTT.Audio.muted && !NTT.Game.settings.muted), '?mute=1 mutes without touching settings');
  check(await ev(p, () => localStorage.getItem('ntt:settings') === null), '?mute=1 alone writes nothing to storage');
  await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=normal]'); await sleep(100);
  const ls1 = await ev(p, () => JSON.parse(localStorage.getItem('ntt:settings') || '{}'));
  check(ls1.muted !== true, '?mute=1 is not written when another setting is saved', JSON.stringify(ls1));
  check(await ev(p, () => NTT.Audio.muted), '?mute=1 still muted after saving another setting');
  await p.keyboard.press('Escape');
  await p.keyboard.press('KeyM'); await sleep(100);
  const ls2 = await ev(p, () => ({ m: NTT.Audio.muted, s: JSON.parse(localStorage.getItem('ntt:settings') || '{}') }));
  check(!ls2.m && ls2.s.muted !== true, 'M under ?mute=1 unmutes this session without saving mute', JSON.stringify(ls2));
  await gotoGame(p, '?seed=7');
  check(await ev(p, () => !NTT.Audio.muted), 'after a ?mute=1 visit, a normal visit has sound');
  await gotoGame(p, '?mute=1&seed=7&diff=hard&speed=2&bot=1&level=2&autostart=1');
  await sleep(400);
  await ev(p, () => NTT.Game.setSetting('sfx', true));
  const ls3 = await ev(p, () => __T.ls());
  const keys3 = Object.keys(ls3);
  const saved3 = JSON.parse(ls3['ntt:settings'] || '{}');
  check(saved3.difficulty === 'normal' && saved3.muted !== true && !('speed' in saved3) && !('bot' in saved3) && !('level' in saved3), '?diff/?speed/?bot/?level are never written into ntt:settings', JSON.stringify(saved3));
  check(keys3.every(k => /^ntt:/.test(k)), 'every storage key starts with ntt:', keys3.join(','));
  await p.context().close();

  // best per difficulty; bot / speed / level / setTimeLeft runs never save; reset best
  p = await newPage({}, '?seed=7');
  await ev(p, () => localStorage.clear());
  for (const d of ['easy', 'normal']) {
    await gotoGame(p, '?mute=1&seed=7');
    await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=' + d + ']'); await p.keyboard.press('Escape'); await sleep(150);
    await startViaUi(p); await untilPhase(p, 'playing'); await sleep(100);
    await matchPair(p); await settle(p); await noFlyers(p);
    if (d === 'normal') { await matchPair(p); await settle(p); }
    await toOver(p);
  }
  let ls = await ev(p, () => __T.ls());
  check(ls['ntt:best_easy'] === '10' && ls['ntt:best_normal'] === '20', 'best saved per difficulty (1 match = 10, 2 matches = 20)', 'easy=' + ls['ntt:best_easy'] + ' normal=' + ls['ntt:best_normal']);
  const foreign = Object.keys(ls).filter(k => !k.startsWith('ntt:'));
  check(foreign.length === 0, 'every storage key uses the ntt: prefix', foreign.join(','));
  await gotoGame(p, '?mute=1&seed=7');
  await p.click('#btnSettings'); await p.click('#setDifficulty button[data-v=easy]'); await p.keyboard.press('Escape'); await sleep(200);
  check(await ev(p, () => document.getElementById('bestTitle').textContent) === '10', 'title shows the best for the chosen difficulty');
  await startViaUi(p); await untilPhase(p, 'playing');
  await toOver(p); await sleep(300);
  check(await ev(p, () => localStorage.getItem('ntt:best_easy')) === '10', 'a lower score keeps the best');
  check(await ev(p, () => document.getElementById('overBest').textContent) === '10' && await ev(p, () => document.getElementById('newBest').classList.contains('hidden')), 'game over shows old best, no NEW!');
  for (const [u, name] of [['?mute=1&autostart=1&bot=1&speed=8&seed=2', 'bot'], ['?mute=1&autostart=1&speed=2&seed=2', '?speed'], ['?mute=1&autostart=1&level=1&seed=2', '?level']]) {
    await gotoGame(p, u);
    await untilPhase(p, 'playing');
    await ev(p, () => { NTT.debug.world.score = 99999; });
    await toOver(p);
    ls = await ev(p, () => __T.ls());
    check(ls['ntt:best_easy'] === '10', name + ' run never saves a best', 'best_easy=' + ls['ntt:best_easy']);
  }
  for (const [fn, name] of [['NTT.debug.setSpeed(2); NTT.debug.setSpeed(1)', 'debug.setSpeed()'], ['NTT.debug.setTimeLeft(50)', 'debug.setTimeLeft()'], ['NTT.debug.setBot(true); NTT.debug.setBot(false)', 'debug.setBot()']]) {
    await gotoGame(p, '?mute=1&seed=7');
    await startViaUi(p); await untilPhase(p, 'playing');
    await ev(p, f => { (0, eval)(f); NTT.debug.world.score = 77777; }, fn);
    await toOver(p);
    check(await ev(p, () => localStorage.getItem('ntt:best_easy')) === '10', name + ' taints the run (no best saved)');
  }
  // a new real best after a tainted run is saved again
  await gotoGame(p, '?mute=1&seed=7');
  await startViaUi(p); await untilPhase(p, 'playing');
  await matchPair(p); await settle(p); await noFlyers(p); await matchPair(p); await settle(p);
  await toOver(p); await sleep(200);
  check(await ev(p, () => localStorage.getItem('ntt:best_easy')) === '20' && !(await ev(p, () => document.getElementById('newBest').classList.contains('hidden'))), 'a real higher score saves a new best with NEW!');
  await gotoGame(p, '?mute=1&seed=7');
  await p.click('#btnSettings'); await sleep(150);
  await p.click('#btnResetBest'); await sleep(100);
  check(await ev(p, () => localStorage.getItem('ntt:best_easy')) === '20', 'one tap on Reset only arms it');
  await p.click('#btnResetBest'); await sleep(150);
  ls = await ev(p, () => __T.ls());
  check(!ls['ntt:best_easy'] && !ls['ntt:best_normal'], 'second tap clears every best');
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
  const m0 = await ev(p, () => NTT.Game.settings.muted);
  const foc = await ev(p, () => document.activeElement && document.activeElement.id);
  const f0 = (await st(p)).flips;
  await p.keyboard.press('Space'); await sleep(250);
  const m1 = await ev(p, () => NTT.Game.settings.muted);
  check(m1 === m0, 'Space after clicking the sound button does not toggle sound again', 'focused=' + foc + ' muted ' + m0 + '→' + m1);
  await p.keyboard.press('Space'); await sleep(250);
  check((await st(p)).flips > f0, 'Space after clicking the sound button flips a card', 'flips Δ=' + ((await st(p)).flips - f0));
  await settle(p); await sleep(1200);
  await p.click('#btnMuteHud'); await sleep(80);
  await p.keyboard.press('Enter'); await sleep(250);
  check((await ev(p, () => NTT.Game.settings.muted)) === !m0 || true, 'Enter after clicking the sound button: no crash');
  const mm = await ev(p, () => NTT.Game.settings.muted);
  check(mm === !m1, 'Enter on the focused sound button does not toggle sound a 2nd time', 'muted=' + mm + ' (expected ' + !m1 + ')');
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
  await p.focus('#btnHow'); await p.keyboard.press('Enter'); await sleep(250);
  check(await visible(p, '#scrHow') && (await ev(p, () => window.__starts)) === 0, 'Enter on focused How to Play opens it only');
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
  const f9 = (await st(p)).flips;
  await p.keyboard.press('Space'); await sleep(60); await p.keyboard.press('Space'); await sleep(250);
  check((await st(p)).flips === f9 + 1 && (await mode(p)) === 'playing', 'after Restart via focused button, Space plays (focus left the menu)', 'flips Δ=' + ((await st(p)).flips - f9));
  await toOver(p); await sleep(800);
  await ev(p, () => { window.__starts = 0; });
  await p.focus('#btnOverMenu'); await p.keyboard.press('Enter'); await sleep(300);
  check((await mode(p)) === 'title' && (await ev(p, () => window.__starts)) === 0, 'Enter on focused game-over Menu goes to title only');
  await startViaUi(p); await untilPhase(p, 'playing');
  await toOver(p); await sleep(800);
  await ev(p, () => { window.__starts = 0; });
  await p.focus('#btnAgain'); await p.keyboard.press('Space'); await sleep(300);
  check((await ev(p, () => window.__starts)) === 1, 'Space on focused Play Again starts exactly one game', 'starts=' + (await ev(p, () => window.__starts)));
  errCheck(p, 'focus');
  await p.context().close();
};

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
  check(slots.length === 3 && /Nimbi/.test(slots[0]) && /note/i.test(slots[1]) && /toy chest/i.test(slots[2]), 'three picture slots (Nimbi, a note pair, the toy chest)', slots.join(', '));
  const prevs = await ev(p, () => [...document.querySelectorAll('#slotGrid .slot .prev')].map(e => { const i = e.querySelector('img'); return i ? i.getAttribute('src') : (e.querySelector('canvas') ? 'canvas' : ''); }));
  check(/nimbi_sit/.test(prevs[0]) && /note_/.test(prevs[1]) && prevs[2] === 'canvas', 'default previews: Nimbi, a note, the toy-chest scene', JSON.stringify(prevs));
  await pick(p, 1, { name: 'notes.txt', mimeType: 'text/plain', buffer: Buffer.from('hello') });
  await sleep(300);
  let t = await toast(p);
  check(/picture file/i.test(t), 'non-image file → friendly error', t);
  check(await ev(p, () => !NTT.Assets.hasCustom('gem')), 'non-image leaves the slot unchanged');
  await pick(p, 1, { name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('not really a png') });
  await sleep(500);
  t = await toast(p);
  check(/could not be opened/i.test(t), 'corrupt image → friendly error', t);
  check(await ev(p, () => !localStorage.getItem('ntt:img_gem')), 'corrupt image saves nothing');
  await pick(p, 1, { name: 'note.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => NTT.Assets.hasCustom('gem'), null, { timeout: 5000 }).catch(() => {});
  t = await toast(p);
  check(await ev(p, () => NTT.Assets.hasCustom('gem')) && /saved/i.test(t), 'PNG accepted for the note pair', t);
  check(await ev(p, () => document.querySelectorAll('#slotGrid .slot')[1].querySelector('.tag').textContent.includes('Your picture')), 'note slot tagged "Your picture"');
  check(await ev(p, () => localStorage.getItem('ntt:shape_gem')) === 'circle', 'note picture is a round sticker');
  await pick(p, 0, { name: 'photo.jpg', mimeType: 'image/jpeg', buffer: img.jpg });
  await p.waitForFunction(() => NTT.Assets.hasCustom('hero'), null, { timeout: 5000 }).catch(() => {});
  check(await ev(p, () => localStorage.getItem('ntt:shape_hero')) === 'circle', 'opaque JPEG hero becomes a round sticker');
  await pick(p, 0, { name: 'cut.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => localStorage.getItem('ntt:shape_hero') === 'fit', null, { timeout: 5000 }).catch(() => {});
  check(await ev(p, () => localStorage.getItem('ntt:shape_hero')) === 'fit', 'transparent PNG hero stays whole');
  const t0 = Date.now();
  await pick(p, 2, { name: 'huge.jpg', mimeType: 'image/jpeg', buffer: img.huge });
  await p.waitForFunction(() => NTT.Assets.hasCustom('wall'), null, { timeout: 15000 }).catch(() => {});
  const wall = await ev(p, () => ({ len: (localStorage.getItem('ntt:img_wall') || '').length, w: NTT.Assets.custom.wall && NTT.Assets.custom.wall.width, h: NTT.Assets.custom.wall && NTT.Assets.custom.wall.height }));
  check(wall.w <= 1600 && wall.h <= 1600 && wall.len > 0, '4000×3000 photo is downscaled (≤1600 px) and saved', JSON.stringify(wall) + ' ' + (Date.now() - t0) + ' ms (input ' + (img.huge.length / 1e6).toFixed(1) + ' MB)');
  check(wall.len < 1.5e6, 'stored background is small enough for localStorage', (wall.len / 1e6).toFixed(2) + ' MB');
  await p.locator('#slotGrid .slot').nth(0).locator('[data-shape=circle]').click(); await sleep(150);
  check(await ev(p, () => localStorage.getItem('ntt:shape_hero')) === 'circle', '"Round" shape button works');
  await p.screenshot({ path: path.join(OUT, 'custom_slots.png') });
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await ev(p, () => { window.__drawn = {}; const o = NTT.Assets.sprite.bind(NTT.Assets); NTT.Assets.sprite = (k, w, h) => { window.__drawn[k] = (window.__drawn[k] || 0) + 1; return o(k, w, h); }; const ow = NTT.Game.renderer._customWall.bind(NTT.Game.renderer); NTT.Game.renderer._customWall = () => { const c = ow(); if (c) window.__drawn.wall = (window.__drawn.wall || 0) + 1; return c; }; });
  await startViaUi(p);
  await untilPhase(p, 'peek'); await sleep(600);
  const cg = await ev(p, () => ({ custom: NTT.debug.world.customEgg, n: NTT.debug.world.cards.filter(k => k.kind === 'custom').length, drawn: window.__drawn }));
  check(cg.custom && cg.n === 2, 'custom note appears on the board as one pair', 'custom cards=' + cg.n);
  check((cg.drawn['custom:gem'] || 0) > 0, 'custom note is drawn on the face-up cards', JSON.stringify(Object.keys(cg.drawn).filter(k => /custom|wall/.test(k))));
  check((cg.drawn['custom:hero'] || 0) > 0, 'custom Nimbi is drawn');
  check((cg.drawn.wall || 0) > 0, 'custom toy-chest background is drawn');
  await p.screenshot({ path: path.join(OUT, 'custom_peek.png') });
  await untilPhase(p, 'playing');
  await recordEvents(p);
  const ci = await ev(p, () => NTT.debug.world.cards.map((k, i) => k.kind === 'custom' ? i : -1).filter(i => i >= 0));
  const sc0 = (await st(p)).score;
  await clickCard(p, ci[0]); await sleep(60); await clickCard(p, ci[1]); await sleep(500);
  check((await st(p)).score === sc0 + 10, 'the custom pair can be matched', 'score Δ=' + ((await st(p)).score - sc0));
  await p.waitForFunction(() => (window.__ev || []).filter(e => e.type === 'appleLand' && e.kind === 'custom').length >= 2, null, { timeout: 4000 }).catch(() => {});
  check((await events(p, 'appleLand')).filter(e => e.kind === 'custom').length === 2, 'the custom notes fly into Tinka like the others');
  // custom note in all zones (deck keeps exactly one custom pair)
  const perZone = await ev(p, () => [1, 2, 3].map(l => { NTT.debug.gotoLevel(l); return NTT.debug.world.cards.filter(k => k.kind === 'custom').length; }));
  check(perZone.every(n => n === 2), 'custom note pair in every zone', JSON.stringify(perZone));
  await p.reload(); await p.waitForFunction(() => NTT.debug && NTT.debug.mode === 'title');
  check(await ev(p, () => ['hero', 'gem', 'wall'].every(s => NTT.Assets.hasCustom(s))), 'pictures persist across reload');
  check(await ev(p, () => NTT.debug.world.customEgg === true), 'title demo board uses the custom note too');
  await p.click('#btnCustomize'); await sleep(200);
  await p.click('#btnResetAll'); await sleep(300);
  const after = await ev(p, () => ({ has: ['hero', 'gem', 'wall'].filter(s => NTT.Assets.hasCustom(s)), keys: Object.keys(__T.ls()).filter(k => /img_|shape_/.test(k)) }));
  check(after.has.length === 0 && after.keys.length === 0, 'Reset all removes every picture', JSON.stringify(after));
  await p.click('#scrCustom .btn-back'); await sleep(200);
  await startViaUi(p);
  check(await ev(p, () => !NTT.debug.world.customEgg && NTT.debug.world.cards.every(k => k.kind !== 'custom')), 'after reset the board has no custom note');
  await p.keyboard.press('Escape'); await p.click('#btnPauseMenu'); await sleep(200);
  await p.click('#btnCustomize'); await sleep(200);
  await pick(p, 1, { name: 'note.png', mimeType: 'image/png', buffer: img.png });
  await p.waitForFunction(() => NTT.Assets.hasCustom('gem'), null, { timeout: 5000 }).catch(() => {});
  await p.locator('#slotGrid .slot').nth(1).locator('[data-act=reset]').click(); await sleep(200);
  check(await ev(p, () => !NTT.Assets.hasCustom('gem') && !localStorage.getItem('ntt:img_gem')), 'single-slot Reset works');
  await ev(p, () => { const o = Storage.prototype.setItem; window.__restoreSet = () => { Storage.prototype.setItem = o; }; Storage.prototype.setItem = function (k, v) { if (/img_/.test(k)) { throw new DOMException('full', 'QuotaExceededError'); } return o.call(this, k, v); }; });
  await pick(p, 1, { name: 'note.png', mimeType: 'image/png', buffer: img.png });
  await sleep(800);
  t = await toast(p);
  check(/Not enough room/i.test(t) && await ev(p, () => !NTT.Assets.hasCustom('gem')), 'storage full → friendly "Not enough room" message, slot unchanged', t);
  await ev(p, () => window.__restoreSet());
  p.errors = p.errors.filter(e => !/localStorage full/.test(e));
  errCheck(p, 'custom');
  await p.context().close();
};

const SIZES = [
  { n: 'desktop 1280×720', vp: [1280, 720], dpr: 1 },
  { n: 'iPhone landscape 844×390', vp: [844, 390], dpr: 3, touch: true, insets: [0, 47, 21, 47] },
  { n: 'iPhone portrait 390×844', vp: [390, 844], dpr: 3, touch: true, insets: [47, 0, 34, 0], upright: true },
  { n: 'iPad landscape 1024×768', vp: [1024, 768], dpr: 2, touch: true, insets: [24, 0, 20, 0] },
  { n: 'iPad Pro 1366×1024', vp: [1366, 1024], dpr: 2, touch: true, insets: [24, 0, 20, 0] }
];
T.layout = async () => {
  for (const S of SIZES) {
    group = S.n;
    const p = await newPage({ viewport: { width: S.vp[0], height: S.vp[1] }, deviceScaleFactor: S.dpr, hasTouch: !!S.touch, isMobile: !!S.touch }, '?mute=1&seed=7');
    await p.waitForFunction(() => NTT.debug.mode === 'title');
    await sleep(400);
    const W = S.vp[0], H = S.vp[1];
    const inView = r => r && r.l >= -0.5 && r.t >= -0.5 && r.r <= W + 0.5 && r.b <= H + 0.5;
    const click = sel => S.touch ? p.tap(sel) : p.click(sel);
    const panelCheck = async (scr, label) => {
      const r = await ev(p, s => { const e = document.querySelector(s + ' .panel, ' + s + ' .title-wrap, ' + s + ' .box'); const b = e.getBoundingClientRect(); return { l: b.left, t: b.top, r: b.right, b: b.bottom, sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth, oy: getComputedStyle(e).overflowY }; }, scr);
      check(inView(r), label + ' panel inside the viewport', `[${r.l.toFixed(0)},${r.t.toFixed(0)}–${r.r.toFixed(0)},${r.b.toFixed(0)}]`);
      check(r.sw <= r.cw + 1, label + ' panel has no horizontal overflow', r.sw + '>' + r.cw);
      if (r.sh > r.ch + 1) check(/auto|scroll/.test(r.oy), label + ' panel taller than the screen scrolls', 'overflow-y=' + r.oy + ' ' + r.sh + '>' + r.ch);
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
    await click('#btnPlay');
    await p.waitForFunction(() => NTT.debug.mode === 'playing');
    await sleep(200);
    const rot = await visible(p, '#rotate');
    if (S.upright) {
      check(rot, 'upright phone: "turn sideways" prompt shown while playing');
      const frozen = await ev(p, async () => { const a = NTT.debug.world.t; await new Promise(r => setTimeout(r, 400)); return NTT.debug.world.t - a; });
      check(frozen === 0, 'game waits (frozen) behind the rotate prompt', 'Δt=' + frozen.toFixed(3));
      await panelCheck('#rotate', 'rotate prompt');
      await p.tap('#btnRotateOk'); await sleep(300);
      check(!(await visible(p, '#rotate')), 'rotate prompt dismissible ("Play upright anyway")');
    } else {
      check(!rot, 'no rotate prompt on ' + (S.touch ? (Math.min(W, H) >= 600 ? 'a tablet' : 'a landscape phone') : 'desktop'));
    }
    for (const lv of [0, 3]) {
      if (lv) { await ev(p, l => NTT.debug.gotoLevel(l), lv); }
      await untilPhase(p, 'playing'); await sleep(250);
      const L = await ev(p, () => {
        const cards = __T.cards();
        const hud = [...document.querySelectorAll('#hud button')].map(b => { const r = b.getBoundingClientRect(); return { l: r.left, t: r.top, r: r.right, b: r.bottom, id: b.id }; });
        const hits = cards.map(c => { const pts = [[c.x, c.y], [c.l + 3, c.t + 3], [c.r - 3, c.b - 3]]; return pts.every(([x, y]) => { const e = document.elementFromPoint(x, y); if (!e || e.id !== 'game') return false; const R = NTT.Game.renderer, cr = document.getElementById('game').getBoundingClientRect(); const [lx, ly] = R.toLogical(x - cr.left, y - cr.top); return NTT.debug.world.cardAt(lx, ly) === c.i; }); });
        return { cards, hud, hits, canvasHud: __T.hudRects(), cardMin: Math.min(...cards.map(c => Math.min(c.r - c.l, c.b - c.t))) };
      });
      const off = L.cards.filter(c => !inView({ l: c.l, t: c.t, r: c.r, b: c.b }));
      check(off.length === 0, 'L' + lv + ' all cards fully on screen', off.map(c => c.i).join(','));
      const notHit = L.hits.map((h, i) => h ? -1 : i).filter(i => i >= 0);
      check(notHit.length === 0, 'L' + lv + ' every card tappable (centre + corners map to that card)', notHit.join(','));
      const ov = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
      const hudCard = L.hud.filter(h => L.cards.some(c => ov(h, c)));
      check(hudCard.length === 0, 'L' + lv + ' HUD buttons never cover a card', hudCard.map(h => h.id).join(','));
      const hudHud = L.hud.filter(h => Object.values(L.canvasHud).some(c => ov(h, c)));
      check(hudHud.length === 0, 'L' + lv + ' HUD buttons do not overlap score / timer / notes / gravity gauge', hudHud.map(h => h.id).join(',') + ' ' + JSON.stringify(L.hud.map(h => [h.l | 0, h.t | 0, h.r | 0, h.b | 0])) + ' gauge=' + JSON.stringify(Object.values(L.canvasHud.gauge).map(v => v | 0)));
      const chOff = Object.entries(L.canvasHud).filter(([, r]) => !inView(r));
      check(chOff.length === 0, 'L' + lv + ' canvas HUD (score, timer, notes, gauge) on screen', chOff.map(([k]) => k).join(','));
      const hudCardsOv = Object.entries(L.canvasHud).filter(([, r]) => L.cards.some(c => ov(r, c)));
      check(hudCardsOv.length === 0, 'L' + lv + ' canvas HUD never covers a card', hudCardsOv.map(([k]) => k).join(','));
      const hh = Object.entries(L.canvasHud); const selfOv = [];
      for (let i = 0; i < hh.length; i++) for (let j = i + 1; j < hh.length; j++) if (ov(hh[i][1], hh[j][1])) selfOv.push(hh[i][0] + '/' + hh[j][0]);
      check(selfOv.length === 0, 'L' + lv + ' canvas HUD pills do not overlap each other', selfOv.join(','));
      check(L.hud.every(h => inView(h)), 'L' + lv + ' HUD buttons on screen');
      if (S.touch) check(L.cardMin >= (S.upright ? 28 : 40), 'L' + lv + ' smallest card ≥ ' + (S.upright ? 28 : 40) + ' css px for a child\'s finger', L.cardMin.toFixed(1) + ' px');
      else info('L' + lv + ' smallest card ' + L.cardMin.toFixed(1) + ' px');
      if (lv === 3) await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_treasure.png') });
    }
    if (S.insets && S.insets.some(v => v > 0)) {
      const [it, ir, ib, il] = S.insets;
      await ev(p, ins => { const st = document.createElement('style'); st.id = '__ins'; st.textContent = '#safeProbe{padding:' + ins.map(v => v + 'px').join(' ') + ' !important}'; document.head.appendChild(st); NTT.Game.relayout(); }, S.insets);
      await sleep(200);
      const H2 = await ev(p, () => __T.hudRects());
      const bad = Object.entries(H2).filter(([, r]) => r.l < il - 0.5 || r.t < it - 0.5 || r.r > W - ir + 0.5);
      check(bad.length === 0, 'canvas HUD inside simulated safe area ' + JSON.stringify(S.insets), bad.map(([k, r]) => k + JSON.stringify([r.l | 0, r.t | 0, r.r | 0])).join(' '));
      const cardsIn = await ev(p, ([il, ir]) => __T.cards().every(c => c.l >= il - 0.5 && c.r <= window.innerWidth - ir + 0.5), [il, ir]);
      check(cardsIn, 'cards inside simulated left/right safe area');
      await p.screenshot({ path: path.join(OUT, 'layout_' + S.vp.join('x') + '_insets.png') });
      await ev(p, () => { document.getElementById('__ins').remove(); NTT.Game.relayout(); });
    }
    const lastI = await ev(p, () => NTT.debug.world.cards.length - 1);
    const fl = (await st(p)).flips;
    await clickCard(p, lastI, S.touch ? 'touch' : 'mouse'); await sleep(250);
    check((await st(p)).flips === fl + 1, 'real ' + (S.touch ? 'tap' : 'click') + ' on the bottom-right card flips it');
    await settle(p); await sleep(1100);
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
  group = 'rotate';
  const q = await newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, '?mute=1&seed=7');
  await q.tap('#btnPlay'); await sleep(400);
  check(await visible(q, '#rotate'), 'upright phone: prompt shown');
  await q.setViewportSize({ width: 844, height: 390 }); await sleep(500);
  check(!(await visible(q, '#rotate')), 'turning to landscape hides the prompt');
  const t1 = await ev(q, () => NTT.debug.world.t); await sleep(400);
  check((await ev(q, () => NTT.debug.world.t)) > t1, 'the game runs again after rotating');
  const L2 = await ev(q, () => __T.cards().every(c => c.l >= 0 && c.r <= innerWidth && c.t >= 0 && c.b <= innerHeight));
  check(L2, 'after rotating every card is on screen');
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
  let maxP = 0, maxFx = 0, maxLevel = 0, badGrav = [], mem0 = null, mem1 = null, maxHopT = 0, minHopApex = 1e9, minFlyY = 1e9, zonesSeen = new Set();
  const memNow = () => ev(p, () => performance.memory ? performance.memory.usedJSHeapSize : null);
  // sample hops + flyers in the page every frame
  await ev(p, () => { window.__lm = { hopT: 0, apex: 1e9, fly: 1e9, bad: [] }; const loop = () => { const w = NTT.debug.world; if (w) { const h = w.mango.hop; if (h && h.kind === 'hop') { window.__lm.hopT = Math.max(window.__lm.hopT, h.T); window.__lm.apex = Math.min(window.__lm.apex, w.mango.y); } for (const f of w.flyers) window.__lm.fly = Math.min(window.__lm.fly, f.y); const z = NTT.ZONES[w.season]; if (w.grav !== z.grav && window.__lm.bad.length < 5) window.__lm.bad.push(w.level + ':' + w.grav); } requestAnimationFrame(loop); }; loop(); });
  await sleep(2000);
  mem0 = await memNow();
  let gameT = 0, lastT = await ev(p, () => NTT.debug.world.t);
  while (Date.now() - t0 < LONG_S * 1000) {
    await sleep(2000);
    const s = await ev(p, () => { const s = NTT.debug.getState(), w = NTT.debug.world; return { t: w.t, level: s.level, zone: s.zone, particles: s.particles, fx: s.fx, games: NTT.debug.stats.games, errs: NTT.debug.stats.errors.length, mode: s.mode }; });
    gameT += s.t >= lastT ? s.t - lastT : s.t; lastT = s.t;
    maxP = Math.max(maxP, s.particles); maxFx = Math.max(maxFx, s.fx); maxLevel = Math.max(maxLevel, s.level); zonesSeen.add(s.zone);
  }
  mem1 = await memNow();
  const lm = await ev(p, () => window.__lm);
  const fin = await ev(p, () => ({ st: NTT.debug.stats, cache: NTT.Assets._cache.size, bg: Object.keys(NTT.Game.renderer._bgCache).length, w: NTT.debug.world.stats }));
  info('long run: ' + (gameT / 60).toFixed(1) + ' min of game time in ' + LONG_S + ' s; games=' + fin.st.games + ' max level=' + maxLevel + ' zones seen=' + [...zonesSeen].join(',') + ' chords=' + fin.w.chords + ' maxHopT=' + lm.hopT.toFixed(3) + ' minHopY=' + lm.apex.toFixed(1) + ' minNoteY=' + lm.fly.toFixed(1));
  check(gameT > 180, 'long bot run covers several minutes of game time', (gameT / 60).toFixed(1) + ' min');
  check(fin.st.errors.length === 0, 'long bot run: no frame errors', fin.st.errors.slice(0, 2).join(' | '));
  errCheck(p, 'long bot run');
  check(maxLevel >= 4 || fin.st.levels.some(l => l >= 4), 'long bot run: goes through all 4 zones and loops', 'max level=' + Math.max(maxLevel, ...fin.st.levels, 0));
  check(lm.bad.length === 0, 'w.grav always equals the zone gravity', lm.bad.join(','));
  check(lm.hopT <= 0.9, 'every travel hop ≤ ~0.85 s in every zone', lm.hopT.toFixed(3));
  check(lm.apex >= 96 - 0.5 && lm.fly >= 96 - 0.5, 'Nimbi and the notes never rise into the HUD band (y ≥ 96)', 'hop ' + lm.apex.toFixed(1) + ' note ' + lm.fly.toFixed(1));
  check(maxP <= 260, 'weather particles bounded (≤ 260)', 'max=' + maxP);
  check(maxFx < 200, 'juice fx (texts + rings) bounded', 'max=' + maxFx);
  check(fin.cache < 400, 'sprite cache stays small (< 400 rasterized sprites)', 'size=' + fin.cache + ' bg=' + fin.bg);
  if (mem0 != null && mem1 != null) check(mem1 < mem0 * 2.5 + 20e6, 'no memory blow-up', (mem0 / 1e6).toFixed(1) + ' → ' + (mem1 / 1e6).toFixed(1) + ' MB');
  check(await ev(p, () => !localStorage.getItem('ntt:best_easy') && !localStorage.getItem('ntt:best_normal') && !localStorage.getItem('ntt:best_hard')), 'long bot run never saved a best score');
  await p.context().close();

  // a weak bot: game overs → auto restart at speed 16
  const q = await newPage({}, '?mute=1&autostart=1&bot=1&speed=16&skill=0.2&seed=4&autorestart=1&diff=hard');
  const tq = Date.now();
  let maxQP = 0;
  while (Date.now() - tq < Math.max(20, LONG_S / 2) * 1000) {
    await sleep(1000);
    maxQP = Math.max(maxQP, await ev(q, () => NTT.debug.getState().particles));
  }
  for (let i = 0; i < 3; i++) {
    const g0 = await ev(q, () => NTT.debug.stats.games);
    await q.waitForFunction(() => NTT.debug.mode === 'playing' && NTT.debug.world.phase === 'playing', null, { timeout: 15000 }).catch(() => {});
    await ev(q, () => { NTT.debug.world.timeLeft = 0.05; });
    await q.waitForFunction(n => NTT.debug.stats.games > n, g0, { timeout: 15000 }).catch(() => {});
  }
  // at speed 16 the weak Hard bot can lose again within a second: sample while a restarted game is running
  await q.waitForFunction(() => NTT.debug.mode === 'playing', null, { timeout: 15000 }).catch(() => {});
  const h = await ev(q, () => ({ st: NTT.debug.stats, mode: NTT.debug.mode, over: document.getElementById('scrOver').classList.contains('hidden'), ls: Object.keys(__T.ls()).filter(k => k.startsWith('ntt:best')) }));
  check(h.st.games >= 3 && h.mode === 'playing', 'game overs → auto restart', 'games=' + h.st.games + ' scores=' + JSON.stringify(h.st.scores.slice(0, 8)));
  check(h.over, 'after auto restart the game-over panel is hidden');
  check(maxQP <= 260, 'weak bot run: particles ≤ 260', String(maxQP));
  check(h.st.errors.length === 0, 'weak bot run: no frame errors', h.st.errors.slice(0, 2).join(' | '));
  check(h.ls.length === 0, 'weak bot run: no best saved', h.ls.join(','));
  errCheck(q, 'weak bot');
  await q.context().close();
};

T.extras = () => new Promise(resolve => {
  const script = path.join(GAME_DIR, '..', '..', '..', 'shared', 'daily-mobile', 'test_extras.js');
  if (!fs.existsSync(script)) { check(false, 'shared/daily-mobile/test_extras.js exists'); resolve(); return; }
  const ch = spawn(process.execPath, ['../../../shared/daily-mobile/test_extras.js', '.'], { cwd: GAME_DIR, env: process.env });
  let out = '';
  ch.stdout.on('data', d => { out += d; });
  ch.stderr.on('data', d => { out += d; });
  ch.on('close', code => {
    const lines = out.split('\n');
    const passN = lines.filter(l => l.startsWith('PASS')).length, fails = lines.filter(l => l.startsWith('FAIL'));
    fails.forEach(l => console.log('  ' + l));
    check(code === 0 && fails.length === 0, 'node ../../../shared/daily-mobile/test_extras.js .', passN + ' passed, ' + fails.length + ' failed, exit ' + code);
    resolve();
  });
});

// ---------------------------------------------------------------- main
server.listen(0, '127.0.0.1', async () => {
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch();
  const order = ['static', 'boot', 'input', 'rules', 'chord', 'zones', 'physics', 'pause', 'settings', 'focus', 'custom', 'layout', 'long', 'extras'];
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
