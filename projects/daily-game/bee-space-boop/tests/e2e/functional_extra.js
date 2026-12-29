// Extra functional QA for Hum's Cupcake Moons (functional tester, 2026-12-29): the gaps left by functional.js.
// Big Buzz (neighbours yes, nappers never, radius per size), growth with golds (×3), shrink edge cases, pause during the
// whoosh, settings changed from Pause mid-run, rotate card vs keys, Hum at size 5 vs the DOM HUD on phones / iPads,
// pause/resume double triggers, a long speed-16 soak on a phone profile.
//   node tests/e2e/functional_extra.js        (≈ 2 min)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/functional'); fs.mkdirSync(OUT, { recursive: true });
const SOAK = +(process.env.SOAK || 60);

const results = [];
function check(name, ok, detail) {
  results.push({ name, ok: !!ok, detail });
  console.log((ok ? 'PASS ' : 'FAIL ') + name + (detail !== undefined ? '  [' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) + ']' : ''));
}
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DESK = { viewport: { width: 1280, height: 720 } };
async function open(b, q, o, insets) {
  const ctx = await b.newContext(o || DESK); const p = await ctx.newPage(); const errs = [];
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); p.on('pageerror', e => errs.push(String(e)));
  if (insets) { const c = await ctx.newCDPSession(p); await c.send('Emulation.setSafeAreaInsetsOverride', { insets }); }
  await p.goto(GAME + (q || ''));
  await p.waitForFunction(() => window.HCM && HCM.debug && HCM.debug.mode && HCM.debug.mode !== 'boot', null, { timeout: 15000 });
  return { p, errs, ctx };
}
const W = (p, f, a) => p.evaluate(f, a);
const mode = p => W(p, () => HCM.debug.mode);
const quiet = p => W(p, () => { const w = HCM.debug.world; w._spawn = () => -1; w.holes.forEach(h => { h.critter = null; }); w.levelGoal = 999; });
const ready = p => W(p, () => { const w = HCM.debug.world; w.napT = 0; if (w.pip.state === 'dizzy') w.pip.t = 9; w._empties.length = 0; });
const hook = p => W(p, () => { const G = HCM.Game; window._ev = []; if (G._h) return; G._h = 1; const o = G.handleEvents.bind(G); G.handleEvents = e => { for (const x of e) window._ev.push(Object.assign({}, x)); return o(e); }; });
const ev = p => W(p, () => window._ev);
const safeGoto = (p, l) => p.waitForFunction(l => { const w = HCM.debug.world; if (w._fl && w._fl.kind === 'hop') return false; HCM.debug.gotoLevel(l); return true; }, l, { timeout: 5000 });
const visible = (p, id) => W(p, id => { const e = document.getElementById(id); return !!e && !e.classList.contains('hidden') && e.getClientRects().length > 0; }, id);
const noErr = (tag, errs) => check(tag + ': zero console errors', errs.length === 0, errs.slice(0, 3).join(' | ') || undefined);
async function section(name, fn) { try { await fn(); } catch (e) { check(name + ': ran without exceptions', false, String(e && e.stack || e).split('\n').slice(0, 3).join(' | ')); } }

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });

  // ---------------------------------------------------------------- Big Buzz
  await section('buzz', async () => {
    const { p, errs, ctx } = await open(b, '?mute=1&seed=21&autostart=1&diff=easy');
    await p.waitForFunction(() => HCM.debug.mode === 'playing');
    await safeGoto(p, 2); await sleep(200); await quiet(p); await ready(p); await hook(p);
    const up = x => x === 'rise' || x === 'up';
    // 9-crater layout: 0 (330,280) 1 (480,280) 2 (630,280) 3 (250,375) 4 (480,375) 5 (710,375) 6 (190,480) 7 (480,480) 8 (770,480)
    const D = await W(p, () => HCM.debug.world.holes.map(h => [h.x, h.y]));
    const dist = (i, j) => Math.hypot(D[i][0] - D[j][0], D[i][1] - D[j][1]);
    // size 2: no buzz at all
    await W(p, () => HCM.debug.setSize(2));
    await W(p, () => { HCM.debug.spawn(4, 'firefly'); HCM.debug.spawn(1, 'firefly'); }); await sleep(150);
    let s0 = await W(p, () => HCM.debug.world.score); await W(p, () => { window._ev = []; HCM.debug.tap(4); }); await sleep(60);
    let s1 = await W(p, () => HCM.debug.world.score);
    check('buzz: size 2 → no Big Buzz (only the tapped critter, 20 pts, no buzz event)', s1 - s0 === 20 && !(await ev(p)).some(e => e.type === 'buzz') && await W(p, () => ['rise','up'].includes(HCM.debug.world.holes[1].critter.state)), s1 - s0);
    await sleep(900); await quiet(p); await ready(p);
    // size 3 (r 165): 1 (95 px) and 7 napper (105 px) in range; 0 (177 px) and 3 (230 px) out of range
    await W(p, () => HCM.debug.setSize(3));
    await W(p, () => { const d = HCM.debug; d.spawn(4, 'firefly'); d.spawn(1, 'firefly'); d.spawn(0, 'firefly'); d.spawn(3, 'gold'); d.spawn(7, 'sleepy'); }); await sleep(180);
    const before = await W(p, () => ({ score: HCM.debug.world.score, leaves: HCM.debug.world.leaves, boops: HCM.debug.world.boops, buzzes: HCM.debug.world.stats.buzzes, lb: HCM.debug.world.levelBoops }));
    await W(p, () => { window._ev = []; HCM.debug.tap(4); }); await sleep(60);
    const after = await W(p, () => { const w = HCM.debug.world; return { score: w.score, leaves: w.leaves, boops: w.boops, buzzes: w.stats.buzzes, lb: w.levelBoops, st: w.holes.map(h => h.critter && h.critter.state), size: w.pip.size }; });
    const e3 = await ev(p); const bz = e3.find(e => e.type === 'buzz');
    check('buzz: size 3 radius 165 px (hole 1 at ' + dist(4, 1).toFixed(0) + ' px in, holes 0/3 at ' + dist(4, 0).toFixed(0) + '/' + dist(4, 3).toFixed(0) + ' px out)', after.st[1] === 'booped' && up(after.st[0]) && up(after.st[3]), after.st);
    check('buzz: a napper inside the ring is never caught (stays asleep, no heart lost)', up(after.st[7]) && after.leaves === before.leaves, { st7: after.st[7], leaves: [before.leaves, after.leaves] });
    check('buzz: each catch scores 10 × size (target 30 + catch 30 = 60)', after.score - before.score === 60, after.score - before.score);
    check('buzz: buzz event {hole 4, x 480, y 375, r 165, n 1}, catches flagged buzz:true', bz && bz.hole === 4 && bz.x === 480 && bz.y === 375 && bz.r === 165 && bz.n === 1 && e3.filter(e => e.type === 'boop' && e.buzz).length === 1, bz);
    check('buzz: catches count for boops, moon goal and stats.buzzes', after.boops === before.boops + 2 && after.lb === before.lb + 2 && after.buzzes === before.buzzes + 1);
    await sleep(900); await quiet(p); await ready(p);
    // size 5 (r 245): compare with world.buzzTargets and the distance rule
    await W(p, () => HCM.debug.setSize(5));
    await W(p, () => { const d = HCM.debug; [0, 1, 2, 3, 5, 6, 8].forEach(i => d.spawn(i, 'firefly')); d.spawn(4, 'firefly'); d.spawn(7, 'sleepy'); }); await sleep(180);
    const want = [0, 1, 2, 3, 5, 6, 8].filter(i => dist(4, i) <= 245);
    const bt = await W(p, () => HCM.debug.world.buzzTargets(4));
    const s5 = await W(p, () => HCM.debug.world.score); await W(p, () => { window._ev = []; HCM.debug.tap(4); });
    const a5 = await W(p, () => ({ score: HCM.debug.world.score, st: HCM.debug.world.holes.map(h => h.critter && h.critter.state) }));
    check('buzz: size 5 radius 245 px catches exactly the cupcake holders within 245 px', JSON.stringify(bt) === JSON.stringify(want) && want.every(i => a5.st[i] === 'booped') && [0, 1, 2, 3, 5, 6, 8].filter(i => !want.includes(i)).every(i => up(a5.st[i])), { want, bt, st: a5.st });
    check('buzz: size 5 napper in range untouched; score = 50 × (1 + catches)', up(a5.st[7]) && a5.score - s5 === 50 * (1 + want.length), a5.score - s5);
    // a sinking / barely risen holder is not caught (h ≥ 0.25 rule)
    await sleep(900); await quiet(p); await ready(p); await W(p, () => HCM.debug.setSize(3));
    await W(p, () => { HCM.debug.spawn(4, 'firefly'); }); await sleep(180);
    await W(p, () => { HCM.debug.spawn(1, 'firefly'); HCM.debug.world.holes[1].critter.h = 0.1; HCM.debug.world.holes[1].critter.hPrev = 0.1; HCM.debug.tap(4); });
    check('buzz: a holder only 10 % risen is not caught', await W(p, () => HCM.debug.world.holes[1].critter.state !== 'booped'));
    // Big Buzz finishing the moon
    await sleep(900); await quiet(p); await ready(p);
    await W(p, () => { const w = HCM.debug.world; w.levelGoal = 15; w.levelBoops = 13; HCM.debug.setSize(3); HCM.debug.spawn(4, 'firefly'); HCM.debug.spawn(1, 'firefly'); HCM.debug.spawn(7, 'firefly'); }); await sleep(180);
    await W(p, () => { window._ev = []; HCM.debug.tap(4); }); await sleep(60);
    const lc = await ev(p);
    check('buzz: a Big Buzz that crosses the moon goal clears the moon once (levelClear after the catches)', lc.filter(e => e.type === 'levelClear').length === 1 && lc.map(e => e.type).lastIndexOf('boop') < lc.map(e => e.type).indexOf('levelClear'), lc.map(e => e.type).join(','));
    noErr('buzz', errs); await ctx.close();
  });

  // ---------------------------------------------------------------- growth / shrink
  await section('grow', async () => {
    const { p, errs, ctx } = await open(b, '?mute=1&seed=22&autostart=1&diff=easy');
    await p.waitForFunction(() => HCM.debug.mode === 'playing'); await quiet(p); await ready(p); await hook(p);
    const GE = await W(p, () => HCM.debug.getState().growEvery);
    check('grow: getState().growEvery is 6 on Easy', GE === 6, GE);
    const tap = async (i, t) => { await W(p, ([i, t]) => HCM.debug.spawn(i, t), [i, t]); await sleep(120); const r = await W(p, i => HCM.debug.tap(i), i); await sleep(380); return r; };
    await tap(0, 'gold'); let s = await W(p, () => HCM.debug.getState());
    check('grow: one gold = 3 growth points (size 1, grow 3)', s.size === 1 && s.grow === 3, [s.size, s.grow]);
    await tap(1, 'gold'); s = await W(p, () => HCM.debug.getState());
    check('grow: two golds = 6 → size 2, grow 0, mult 2', s.size === 2 && s.grow === 0 && s.mult === 2, [s.size, s.grow, s.mult]);
    await tap(2, 'firefly'); await tap(3, 'firefly'); await tap(4, 'firefly'); await tap(5, 'firefly'); await tap(0, 'gold');
    s = await W(p, () => HCM.debug.getState());
    check('grow: 4 cupcakes + gold (7) → size 3 with 1 carried over', s.size === 3 && s.grow === 1, [s.size, s.grow]);
    await W(p, () => HCM.debug.setSize(5)); await tap(1, 'firefly'); s = await W(p, () => HCM.debug.getState());
    check('grow: size 5 is the cap (meter full, grow = growEvery)', s.size === 5 && s.grow === GE && s.mult === 5);
    await W(p, () => { window._ev = []; }); await tap(2, 'sleepy'); s = await W(p, () => HCM.debug.getState());
    const KEEP = await W(p, () => !!HCM.debug.world.preset.shrinkKeepsGrow);   // Easy: a kinder shrink keeps the meter
    check('grow: napper at size 5 → size 4, mult 4, shrink event (meter kept on Easy, else 0)', s.size === 4 && (KEEP ? s.grow < GE : s.grow === 0) && s.mult === 4 && (await ev(p)).some(e => e.type === 'shrink' && e.size === 4));
    await sleep(500); await ready(p); await W(p, () => { HCM.debug.setSize(1); HCM.debug.world.leaves = 5; window._ev = []; });
    await tap(3, 'sleepy'); s = await W(p, () => HCM.debug.getState());
    check('grow: napper at size 1 stays size 1, no shrink event', s.size === 1 && !(await ev(p)).some(e => e.type === 'shrink'));
    await sleep(500); await ready(p);
    await W(p, () => { HCM.debug.world.pip.grow = 5; window._ev = []; }); await tap(4, 'sleepy'); s = await W(p, () => HCM.debug.getState());
    check('grow: napper at size 1: growth progress reset (kept on Easy)', KEEP ? s.grow === 5 : s.grow === 0, s.grow);
    await sleep(500); await ready(p); await W(p, () => { HCM.debug.world.leaves = 5; });
    const cupEv = async () => { await W(p, () => { window._ev = []; }); await tap(5, 'firefly'); return W(p, () => window._ev.filter(e => e.type === 'boop').map(e => e.mult)); };
    check('grow: boop event carries mult = size at the tap', (await cupEv()).join() === '1');
    // size kept across moons, reset on a new game
    await W(p, () => HCM.debug.setSize(4)); await safeGoto(p, 1); await sleep(300);
    check('grow: size is kept across moons', await W(p, () => HCM.debug.world.pip.size === 4));
    await W(p, () => HCM.debug.startGame()); await sleep(100);
    check('grow: a new game starts at size 1', await W(p, () => HCM.debug.world.pip.size === 1 && HCM.debug.world.pip.grow === 0));
    // the HUD growth meter is drawn from the live growEvery (Normal 9)
    noErr('grow', errs); await ctx.close();
    const { p: q, errs: e2, ctx: c2 } = await open(b, '?mute=1&seed=22&autostart=1&diff=normal');
    await q.waitForFunction(() => HCM.debug.mode === 'playing');
    check('grow: Normal growEvery is 9', (await W(q, () => HCM.debug.getState().growEvery)) === 9);
    noErr('grow normal', e2); await c2.close();
  });

  // ---------------------------------------------------------------- pause edge cases
  await section('pause', async () => {
    const { p, errs, ctx } = await open(b, '?mute=1&seed=23&autostart=1')   // no ?diff: a URL difficulty would taint the run (no best);
    await p.waitForFunction(() => HCM.debug.mode === 'playing'); await quiet(p); await ready(p);
    // pause during the whoosh to the next moon
    await W(p, () => { const w = HCM.debug.world; w.levelGoal = 15; w.levelBoops = 14; HCM.debug.spawn(0, 'firefly'); }); await sleep(150);
    await W(p, () => HCM.debug.tap(0)); await sleep(100);
    const cl = await W(p, () => HCM.debug.world.clearing);
    await W(p, () => HCM.Game.pause()); const t0 = await W(p, () => HCM.debug.world.time); await sleep(1500);
    const t1 = await W(p, () => HCM.debug.world.time);
    check('pause: pausing during the whoosh freezes it (still moon 1)', cl && t0 === t1 && (await W(p, () => HCM.debug.world.level)) === 0);
    await W(p, () => HCM.Game.resume());
    await p.waitForFunction(() => HCM.debug.world.level === 1, null, { timeout: 5000 }).catch(() => {});
    check('pause: after Resume the moon change completes (moon 2, visuals match)', await W(p, () => HCM.debug.world.level === 1 && HCM.Game.renderer.vis.cur === 1 && !HCM.debug.world.clearing));
    // Pause button double click: one pause, Resume double click: one resume (no re-pause)
    await W(p, () => { const b = document.getElementById('btnPause'); b.click(); b.click(); }); await sleep(50);
    check('pause: double click on Pause = paused once', (await mode(p)) === 'paused' && await visible(p, 'scrPause'));
    await W(p, () => { const b = document.getElementById('btnResume'); b.click(); b.click(); }); await sleep(50);
    check('pause: double click on Resume = playing', (await mode(p)) === 'playing' && !(await visible(p, 'scrPause')));
    // settings from Pause, change difficulty mid-run: current run keeps Easy, best goes to best_easy
    await W(p, () => HCM.Game.pause()); await p.click('#btnPauseSettings'); await p.click('#setDifficulty button[data-v=hard]'); await p.click('#scrSettings .btn-back'); await sleep(50);
    await p.click('#btnResume'); await sleep(50);
    check('pause: difficulty changed from Pause does not change the run in progress', await W(p, () => HCM.debug.world.difficulty === 'easy' && HCM.Game.runDifficulty === 'easy'));
    await quiet(p); await ready(p);
    await W(p, () => { const w = HCM.debug.world; w.score = 1234; w.leaves = 1; HCM.debug.spawn(0, 'sleepy'); }); await sleep(150);
    await W(p, () => HCM.debug.tap(0));
    await p.waitForFunction(() => HCM.debug.mode === 'over', null, { timeout: 6000 });
    check('pause: … its best is saved under the run\'s difficulty (best_easy, not best_hard)', await W(p, () => localStorage.getItem('hcm:best_easy') === '1234' && localStorage.getItem('hcm:best_hard') === null));
    await p.waitForFunction(() => performance.now() - HCM.Game.overAt > 750);
    await p.click('#btnAgain'); await sleep(100);
    check('pause: the next run uses the new difficulty (hard)', await W(p, () => HCM.debug.world.difficulty === 'hard'));
    // blur while in Settings opened from Pause: stays in settings, Esc goes back to Pause
    await W(p, () => HCM.Game.pause()); await p.click('#btnPauseSettings');
    await W(p, () => window.dispatchEvent(new Event('blur'))); await sleep(50);
    check('pause: blur while in Settings (from Pause) keeps Settings open', await visible(p, 'scrSettings') && (await mode(p)) === 'paused');
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await sleep(50);
    check('pause: Esc, Esc from Settings → Pause → playing', (await mode(p)) === 'playing');
    // a number key pressed on the pause screen right before Resume does not leak in
    await W(p, () => HCM.Game.pause()); await quiet(p); await W(p, () => HCM.debug.spawn(0, 'firefly'));
    await p.keyboard.press('Digit1'); const bb = await W(p, () => HCM.debug.world.boops); await p.keyboard.press('Escape'); await sleep(50);
    check('pause: Digit1 while paused is dropped (no boop after resuming)', (await W(p, () => HCM.debug.world.boops)) === bb && (await mode(p)) === 'playing');
    noErr('pause', errs); await ctx.close();
  });

  // ---------------------------------------------------------------- rotate card vs keys / taps (phone portrait)
  await section('rotate', async () => {
    const { p, errs, ctx } = await open(b, '?mute=1&seed=24', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await sleep(400); await W(p, () => HCM.Game.startGame()); await sleep(300);
    check('rotate: card shown on a portrait phone', await visible(p, 'rotate'));
    // the world is frozen behind the card, so a spawned critter never rises: force it fully up first
    await quiet(p); await W(p, () => { HCM.debug.spawn(0, 'firefly'); const c = HCM.debug.world.holes[0].critter; c.h = c.hPrev = 1; c.state = 'up'; }); await sleep(50);
    const b0 = await W(p, () => HCM.debug.world.boops);
    await p.keyboard.press('Digit1');
    const r = await W(p, () => HCM.debug.world.boops);
    await W(p, () => { HCM.debug.world.holes.forEach(h => { h.critter = null; }); HCM.debug.world._empties.length = 0; });
    for (const k of ['Digit2', 'Digit3', 'Digit4']) await p.keyboard.press(k);
    check('rotate: three number keys behind the card do not put Hum to sleep (mash nap)', await W(p, () => HCM.debug.world.napT === 0), await W(p, () => HCM.debug.world.napT));
    check('rotate: a number key behind the rotate card does not boop (world frozen)', r === b0, 'boops ' + b0 + ' → ' + r);
    const box = await W(p, () => { const r = document.getElementById('rotate').getBoundingClientRect(); return [r.width, r.height]; });
    check('rotate: card covers the whole screen (taps cannot reach the field)', box[0] >= 389 && box[1] >= 843, box);
    noErr('rotate', errs); await ctx.close();
  });

  // ---------------------------------------------------------------- Hum at size 5 vs DOM HUD on phones / iPads
  const DEV = [
    ['phone 844x390 @3x', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, { top: 0, left: 47, right: 47, bottom: 21 }],
    ['phone 390x844 @3x', { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, { top: 47, left: 0, right: 0, bottom: 34 }],
    ['iPad 1024x768 @2x', { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, { top: 24, left: 0, right: 0, bottom: 20 }],
    ['iPad 768x1024 @2x', { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, { top: 24, left: 0, right: 0, bottom: 20 }],
    ['iPad Pro 1366x1024 @3x', { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }, { top: 24, left: 0, right: 0, bottom: 20 }]
  ];
  for (const [name, o, ins] of DEV) {
    await section('hum ' + name, async () => {
      const { p, errs, ctx } = await open(b, '?mute=1&seed=25&autostart=1', o, ins);
      const tag = 'hum[' + name + ']';
      await p.waitForFunction(() => HCM.debug.mode === 'playing'); await sleep(400);
      if (await visible(p, 'rotate')) await W(p, () => document.getElementById('btnRotateOk').click());
      await quiet(p); await W(p, () => HCM.debug.setSize(5)); await sleep(800);
      const r = await W(p, () => {
        const R = HCM.Game.renderer, d = R.canvas.width / R.canvas.getBoundingClientRect().width, z = HCM.debug.world.pip, S = z.scale;
        // body art box (120×105 × S, anchor 93 S above the bottom) plus the wings (tips ≈ 96 S above the anchor)
        const lx0 = z.x - 66 * S, lx1 = z.x + 66 * S, ly0 = z.y - 98 * S, ly1 = z.y + 12 * S;
        const hum = { x: (R.ox + lx0 * R.k) / d, y: (R.oy + ly0 * R.k) / d, width: (lx1 - lx0) * R.k / d, height: (ly1 - ly0) * R.k / d };
        const btn = ['btnPause', 'btnMuteHud'].map(id => { const q = document.getElementById(id).getBoundingClientRect(); return { x: q.x, y: q.y, width: q.width, height: q.height }; });
        const dy = R.hudDy(), J = R.jar, gx = R.growX, gy = R.growY;
        const rc = (x0, y0, x1, y1) => ({ x: (R.ox + x0 * R.k) / d, y: (R.oy + (y0 + dy) * R.k) / d, width: (x1 - x0) * R.k / d, height: (y1 - y0) * R.k / d });
        return { hum, btn, chud: [rc(14, 12, 186, 60), rc(185, 21, 362, 51), rc(J.x - 35, J.y - 35, J.x + 35, J.y + 35), rc(gx, gy, gx + 152, gy + 48)], VW: innerWidth, VH: innerHeight };
      });
      const ov = (a, c) => a.x < c.x + c.width && a.x + a.width > c.x && a.y < c.y + c.height && a.y + a.height > c.y;
      check(tag + ': Hum at size 5 (home) is not under the pause / sound buttons', !r.btn.some(x => ov(x, r.hum)), { hum: r.hum, btn: r.btn });
      check(tag + ': Hum at size 5 does not overlap the canvas HUD (score, hearts, honey pot, growth meter)', !r.chud.some(x => ov(x, r.hum)), { hum: r.hum, chud: r.chud });
      check(tag + ': Hum at size 5 fully inside the safe area', r.hum.y >= ins.top - 0.5 && r.hum.x >= ins.left && r.hum.x + r.hum.width <= r.VW - ins.right, r.hum);
      // a critter's head at the back row + Hum on it: is the back-row target under the HUD on a portrait phone?
      await safeGoto(p, 2); await sleep(200); await quiet(p); await ready(p);
      await W(p, () => { HCM.debug.spawn(0, 'firefly'); }); await sleep(150); await W(p, () => HCM.debug.tap(0)); await sleep(400);
      await p.screenshot({ path: OUT + '/extra_hum5_' + name.replace(/\W+/g, '_') + '.png' });
      noErr(tag, errs); await ctx.close();
    });
  }

  // ---------------------------------------------------------------- long soak on an iPhone profile, speed 16, Hard
  await section('soak phone', async () => {
    const { p, errs, ctx } = await open(b, '?mute=1&seed=31&bot=1&skill=0.15&autostart=1&autorestart=1&speed=16&diff=hard', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true });
    await p.waitForFunction(() => HCM.debug.mode === 'playing');
    let bad = 0, maxSize = 0, maxP = 0;
    const t0 = Date.now();
    while (Date.now() - t0 < SOAK * 1000) {
      await sleep(1000);
      const s = await W(p, () => { const st = HCM.debug.getState(); return { ok: isFinite(st.pip.x) && isFinite(st.pip.y) && st.pip.y > 90 && st.pip.y < 540 && st.size >= 1 && st.size <= 5 && st.mult === st.size && st.leaves >= 0 && st.leaves <= 5, size: st.size, p: st.particles }; });
      if (!s.ok) bad++; maxSize = Math.max(maxSize, s.size); maxP = Math.max(maxP, s.p);
    }
    const st = await W(p, () => ({ games: HCM.debug.stats.games, errors: HCM.debug.stats.errors, ls: Object.keys(localStorage) }));
    check('soak phone: no invariant breaks (Hum on stage, size 1–5, mult = size, hearts 0–5)', bad === 0, bad + ' bad samples');
    check('soak phone: games end and auto-restart on Hard', st.games >= 1, st.games);
    check('soak phone: no runtime errors', errs.length === 0 && st.errors.length === 0, errs.concat(st.errors).slice(0, 2).join(' | ') || undefined);
    check('soak phone: nothing saved (no settings, no best)', st.ls.length === 0, st.ls.join(','));
    check('soak phone: Hum grew during the soak, particles ≤ 60', maxSize >= 2 && maxP <= 60, [maxSize, maxP]);
    await ctx.close();
  });

  await b.close();
  const fails = results.filter(r => !r.ok);
  console.log('\n' + (results.length - fails.length) + ' PASS, ' + fails.length + ' FAIL');
  if (fails.length) { console.log('Failed:\n - ' + fails.map(f => f.name).join('\n - ')); process.exit(1); }
})().catch(e => { console.error(e); process.exit(2); });
