// Zuzu's Treehouse Beat — mobile test (iPhone / iPad: isMobile + hasTouch contexts, REAL touch events via CDP).
// Per device: canvas fills the screen, menus open with real taps (UI buttons answer on pointerup, ghost click
// swallowed), panels fit or scroll, finger taps in each drum's column hit that drum (coins timed exactly), a
// two-finger chord, HUD taps are never drum taps, tap chips under the drums on floors 1–2 only, drums / Zuzu /
// Bongo / HUD on screen, rotation mid-game (no rotate prompt: the game plays in both orientations), game over.
// Plus: Easy one-button touch, simulated notch / home indicator (safe-area HUD).
// Usage (from the project folder): node tests/e2e/mobile.js   → PASS/FAIL lines, screenshots in tests/out/mobile/
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/mobile'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const fails = [];
const check = (name, ok, info) => { ok = !!ok; if (ok) { pass++; console.log('PASS ' + name); } else { fail++; fails.push(name); console.log('FAIL ' + name + (info !== undefined ? '  — ' + (typeof info === 'string' ? info : JSON.stringify(info)) : '')); } return ok; };
const DEVICES = [
  ['iphone-landscape', 844, 390, 3], ['iphone-portrait', 390, 844, 3],
  ['ipad-landscape', 1024, 768, 2], ['ipad-pro-landscape', 1366, 1024, 2],
  ['ipad-portrait', 768, 1024, 2], ['iphone-se-landscape', 667, 375, 2]
];
// notch simulation: the game reads env(safe-area-inset-*) through #safeProbe's padding
const NOTCH = { landscape: '0 59px 21px 59px', portrait: '59px 0 34px 0' };

async function open(browser, w, h, dsf, q, insets) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: true, hasTouch: true });
  const page = await ctx.newPage(); const errs = [];
  page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
  if (insets) await page.addInitScript(p => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#safeProbe{padding:' + p + ' !important}'; document.head.appendChild(st); }); }, insets);
  await page.goto(GAME + (q || '?mute=1&seed=4'));
  await page.waitForFunction(() => window.JB && JB.debug && (JB.debug.mode === 'title' || JB.debug.mode === 'playing'), null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__m = {
      now() { const w = JB.debug.world; return w.songTime + w._acc; },
      adv(dt) { const w = JB.debug.world; while (dt > 1e-12) { const h = Math.min(dt, 0.4); w.update(h); dt -= h; } JB.Game.handleEvents(w.drainEvents()); },
      goto(t) { this.adv(t - this.now()); },
      // advance to t, catching every coin on the way exactly on time (keeps the buzz meter full)
      playTo(t) { const w = JB.debug.world; for (;;) { const n = w.notes.find(n => n.state === 'live' && n.time < t - w.cfg.goodWin - 0.002 && n.time >= this.now() - 1e-9); if (!n) break; this.goto(n.time); w.tap(n.lane); } this.goto(t); },
      next(lane) { const w = JB.debug.world, a = this.now() + w.cfg.goodWin + 0.001; return w.notes.find(n => n.state === 'live' && n.time > a && !n.chord && (lane == null || n.lane === lane)); },
      note(id) { return JB.debug.world.notes.find(n => n.id === id); }
    };
  });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] != null ? p[2] : i })) });
  return { ctx, page, errs, touch };
}
const center = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
// a point in drum l's column, `up` logical px above the drum skin (the whole column counts)
const laneXY = (page, l, up = 140) => page.evaluate(([l, up]) => { const R = JB.Game.renderer, r = R.canvas.getBoundingClientRect(), p = R.layout.pads[l]; return [r.left + p[0] / R.VW * r.width, r.top + Math.max(R.layout.top + 10, p[1] - up) / R.VH * r.height]; }, [l, up]);
const taps = page => page.evaluate(() => JB.debug.world.stats.taps);
const raf = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const freeze = page => page.evaluate(() => { JB.debug.setSpeed(0); const w = JB.debug.world; if (w.state === 'ready') __m.adv(-w.songTime + 0.01); });
// what is on screen during play (logical px)
const geometry = page => page.evaluate(() => {
  const R = JB.Game.renderer, L = R.layout, VW = R.VW, VH = R.VH, I = R.ins, c = R.canvas.getBoundingClientRect();
  const hb = document.getElementById('hud').getBoundingClientRect(), toLx = x => (x - c.left) / c.width * VW, toLy = y => (y - c.top) / c.height * VH;
  const zz = [0, 1, 2].map(l => { const z = JB.debug.world.zuzu, s = [z.pos, z._ppos]; z.pos = z._ppos = l; const p = R.zuzuXY(1); z.pos = s[0]; z._ppos = s[1]; return p.map(Math.round); });
  const K = R._hudK || 1, plateR = I.left + 14 - 7 + Math.round(30 * K) + Math.round(150 * K) + 42 * K + 14, plateB = I.top + 12 - 6 + Math.round(70 * K);
  const minApex = Math.min(...JB.LEVELS.map(l => l.apexY));
  return { VW, VH, ins: I, pads: L.pads.map(p => p.map(Math.round)), padW: Math.round(L.padW), padH: Math.round(L.padW * 96 / 160), deck: Math.round(L.deck), zs: Math.round(L.zs), zuzu: zz,
    bongo: [Math.round(L.bongo.x), Math.round(L.bongo.y), Math.round(L.bongo.s)], launch: L.launch.map(Math.round), top: Math.round(L.top),
    hud: [toLx(hb.left), toLy(hb.top), toLx(hb.right), toLy(hb.bottom)].map(Math.round), plate: [Math.round(plateR), Math.round(plateB)],
    apexY: Math.round(L.box.y + minApex * L.box.h), apexX: Math.round(L.box.x + 0.13 * L.box.w) };
});

(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const [name, w, h, dsf] of DEVICES) {
    const { ctx, page, errs, touch } = await open(browser, w, h, dsf);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/${name}_title.png` });
    const lay = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(), R = JB.Game.renderer; return { cw: c.width, ch: c.height, vw: innerWidth, vh: innerHeight, VW: R.VW, VH: R.VH, bs: [R.canvas.width, R.canvas.height], touch: document.body.classList.contains('touch'), isTouch: JB.Game.isTouch }; });
    check(`${name}: touch device detected (body.touch, Game.isTouch)`, lay.touch && lay.isTouch);
    check(`${name}: canvas fills the screen`, Math.abs(lay.cw - lay.vw) < 2 && Math.abs(lay.ch - lay.vh) < 2, lay);
    check(`${name}: backing store ≤ 3.3 MP`, lay.bs[0] * lay.bs[1] <= 3.3e6, lay.bs);
    check(`${name}: no rotate prompt / overlay blocks either orientation`, await page.evaluate(() => ![...document.querySelectorAll('body *')].some(e => /rotate/i.test(e.id + ' ' + e.className) && getComputedStyle(e).display !== 'none')));
    const bh = await page.evaluate(() => ['btnPlay', 'btnCustomize', 'btnHow', 'btnSettings'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [id, r.width | 0, r.height | 0, r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight]; }));
    check(`${name}: title buttons ≥ 44 px tall and on screen`, bh.every(b => b[2] >= 43.5 && b[3]), bh);
    check(`${name}: no page scroll`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1 && document.documentElement.scrollHeight <= innerHeight + 1));

    // UI buttons answer on pointerup (touch): finger down on Settings does nothing yet, lifting opens it
    {
      const p = await center(page, '#btnSettings');
      await touch('touchStart', [[p[0], p[1], 5]]); await page.waitForTimeout(80);
      const mid = await page.evaluate(() => JB.UI.current);
      await touch('touchEnd', []); await page.waitForTimeout(700);
      check(`${name}: menu button answers on finger up (not down), ghost click swallowed`, mid === 'scrTitle' && await page.evaluate(() => JB.UI.current) === 'scrSettings', mid);
      // finger slides off the button → cancelled
      const b = await center(page, '#scrSettings .btn-back');
      await touch('touchStart', [[b[0], b[1], 6]]); await touch('touchMove', [[b[0], b[1] - 200, 6]]); await touch('touchEnd', []); await page.waitForTimeout(700);
      check(`${name}: finger sliding off a button cancels it`, await page.evaluate(() => JB.UI.current) === 'scrSettings');
      await page.touchscreen.tap(b[0], b[1]); await page.waitForTimeout(700);
    }
    for (const [btn, scr, sel] of [['#btnHow', 'scrHow', '#scrHow .btn-back'], ['#btnSettings', 'scrSettings', '#scrSettings .btn-back'], ['#btnCustomize', 'scrCustom', '#scrCustom .btn-back']]) {
      const p = await center(page, btn); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(800);
      check(`${name}: tap ${btn} opens ${scr} (ghost click does not press its OK/Done)`, await page.evaluate(() => JB.UI.current) === scr);
      const fit = await page.evaluate(([scr, sel]) => {
        const panel = document.querySelector('#' + scr + ' .panel'), pr = panel.getBoundingClientRect();
        const inView = pr.left >= -0.5 && pr.top >= -0.5 && pr.right <= innerWidth + 0.5 && pr.bottom <= innerHeight + 0.5;
        const hOver = panel.scrollWidth > panel.clientWidth + 1, scrolls = panel.scrollHeight > panel.clientHeight + 1;
        const clipped = [...panel.querySelectorAll('button, input, .set, .slot')].filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.left < pr.left - 1 || r.right > pr.right + 1); }).map(e => e.id || e.className || e.tagName).slice(0, 4);
        const back = document.querySelector(sel); back.scrollIntoView({ block: 'nearest' });
        const br = back.getBoundingClientRect();
        return { inView, hOver, scrolls, clipped, backOk: br.top >= 0 && br.bottom <= innerHeight + 0.5 && br.height >= 39.5 };
      }, [scr, sel]);
      check(`${name}: ${scr} panel inside the screen, no sideways overflow`, fit.inView && !fit.hOver && fit.clipped.length === 0, fit);
      check(`${name}: ${scr} Done/Back reachable (${fit.scrolls ? 'panel scrolls' : 'fits'}) and ≥ 40 px`, fit.backOk, fit);
      await page.screenshot({ path: `${OUT}/${name}_${scr}.png` });
      const b = await center(page, sel); await page.touchscreen.tap(b[0], b[1]); await page.waitForTimeout(700);
      check(`${name}: tap Done/Back on ${scr} returns to title`, await page.evaluate(() => JB.UI.current) === 'scrTitle');
    }

    // start with a real tap on Play; tap chips spy
    await page.evaluate(() => { const R = JB.Game.renderer, o = R.drawSprite; window.__chips = []; R.drawSprite = function (g, k, x, y, w, h) { if (k === 'tap_chip') __chips.push([Math.round(x + w / 2), Math.round(y), Math.round(y + h)]); return o.apply(this, arguments); }; });
    const pb = await center(page, '#btnPlay');
    await page.touchscreen.tap(pb[0], pb[1]);
    await page.waitForFunction(() => JB.debug.mode === 'playing', null, { timeout: 5000 }).catch(() => {});
    check(`${name}: tapping Play starts the game`, await page.evaluate(() => JB.debug.mode === 'playing'));
    await page.waitForTimeout(700);
    check(`${name}: the Play tap is not also a drum tap`, await taps(page) === 0);
    await freeze(page);
    // geometry: nothing important off screen
    const g = await geometry(page);
    const P = g.pads;
    check(`${name}: three drums ordered, not overlapping, fully on screen above the bottom edge`, P[0][0] < P[1][0] && P[1][0] < P[2][0] && P[1][0] - P[0][0] >= g.padW * 0.98 && P[0][0] - g.padW / 2 >= 0 && P[2][0] + g.padW / 2 <= g.VW && P[0][1] + g.padH <= g.VH - g.ins.bottom, g);
    check(`${name}: Zuzu fully on screen over every drum`, g.zuzu.every(([x, y]) => x - g.zs / 2 >= -2 && x + g.zs / 2 <= g.VW + 2 && y - g.zs / 2 >= 0 && y + g.zs / 2 <= g.VH), { zuzu: g.zuzu, zs: g.zs, VW: g.VW });
    check(`${name}: Bongo on screen, left of the drums, toss hand at the launch point`, g.bongo[0] >= -12 && g.bongo[1] >= g.top - 10 && g.bongo[0] + g.bongo[2] <= P[0][0] && g.launch[0] < P[0][0] - g.padW / 2, { bongo: g.bongo, launch: g.launch, pad0: P[0] });
    check(`${name}: HUD buttons on screen, clear of the score plate`, g.hud[0] >= 0 && g.hud[2] <= g.VW + 1 && g.hud[1] >= 0 && g.hud[0] > g.plate[0], { hud: g.hud, plate: g.plate });
    check(`${name}: the highest coin arc (Moon Lookout) stays below the score plate`, g.apexY >= g.plate[1] - 4, { apexY: g.apexY, plateBottom: g.plate[1], apexX: g.apexX });
    const hudCss = await page.evaluate(() => ['btnPause', 'btnMuteHud'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.width | 0, r.height | 0]; }));
    check(`${name}: HUD buttons ≥ 44 css px`, hudCss.every(r => r[0] >= 43.5 && r[1] >= 43.5), hudCss);
    // tap chips on floor 1: three, under the drums, on screen
    await raf(page);
    const chips1 = await page.evaluate(() => { const c = __chips.slice(-3); __chips.length = 0; return c; });
    check(`${name}: floor 1: tap chips under each drum, on screen`, chips1.length === 3 && chips1.every((c, i) => Math.abs(c[0] - g.pads[i][0]) < 2 && c[1] >= g.pads[i][1] && c[2] <= g.VH - g.ins.bottom), { chips1, VH: g.VH });

    // finger in each drum's column at a coin's landing → caught on that drum
    for (const lane of [0, 1, 2, 1]) {
      const n = await page.evaluate(l => { const n = __m.next(l); if (n) __m.playTo(n.time); return n; }, lane);
      if (!n) { check(`${name}: finger on drum ${lane} at landing catches the coin`, false, 'no coin'); continue; }
      const p = await laneXY(page, lane), b0 = await taps(page);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      const r = await page.evaluate(id => ({ st: __m.note(id).state, judge: __m.note(id).judge, lane: JB.debug.world.zuzu.lane, taps: JB.debug.world.stats.taps }), n.id);
      check(`${name}: finger on drum ${lane} at landing catches the coin (perfect)`, r.st === 'hit' && r.judge === 'perfect' && r.lane === lane && r.taps === b0 + 1, r);
    }
    // high in a column (just under the HUD) and on the deck below a drum still pick that drum
    for (const [lane, up] of [[0, 9999], [2, -90]]) {
      const p = await laneXY(page, lane, up);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      check(`${name}: finger ${up > 0 ? 'high up in' : 'on the deck below'} drum ${lane}'s column → drum ${lane}`, await page.evaluate(() => JB.debug.world.zuzu.lane) === lane);
    }
    // two fingers = two taps (and a chord on floor 3 is checked below)
    {
      const p0 = await laneXY(page, 0), p2 = await laneXY(page, 2), b0 = await taps(page);
      await touch('touchStart', [[p0[0], p0[1], 1]]);
      await touch('touchStart', [[p0[0], p0[1], 1], [p2[0], p2[1], 2]]);
      await touch('touchEnd', []); await raf(page);
      check(`${name}: second finger is a second drum tap`, await taps(page) === b0 + 2, await taps(page) - b0);
    }
    // swipe: one tap, no scroll / zoom
    {
      const p = await laneXY(page, 1), b0 = await taps(page);
      await touch('touchStart', [[p[0], p[1], 3]]);
      for (let i = 1; i <= 6; i++) await touch('touchMove', [[p[0] - i * 15, p[1] - i * 20, 3]]);
      await touch('touchEnd', []);
      const s = await page.evaluate(() => ({ sx: scrollX, sy: scrollY, vv: window.visualViewport ? visualViewport.scale : 1 }));
      check(`${name}: a swipe is one tap and never scrolls/zooms the page`, await taps(page) === b0 + 1 && s.sx === 0 && s.sy === 0 && s.vv === 1, s);
    }
    // HUD: Pause answers on finger up, never a drum tap
    {
      const b0 = await taps(page);
      const pp = await center(page, '#btnPause');
      await touch('touchStart', [[pp[0], pp[1], 7]]); await page.waitForTimeout(60);
      const mid = await page.evaluate(() => JB.debug.mode);
      await touch('touchEnd', []); await page.waitForTimeout(150);
      check(`${name}: Pause: finger down does nothing, finger up pauses, no drum tap`, mid === 'playing' && await page.evaluate(() => JB.debug.mode) === 'paused' && await taps(page) === b0, mid);
      await page.screenshot({ path: `${OUT}/${name}_pause.png` });
      const pf = await page.evaluate(() => { const p = document.querySelector('#scrPause .panel').getBoundingClientRect(); return p.top >= 0 && p.bottom <= innerHeight + 0.5 && p.left >= 0 && p.right <= innerWidth + 0.5; });
      check(`${name}: pause panel fits on screen`, pf);
      const rp = await center(page, '#btnResume'); await page.touchscreen.tap(rp[0], rp[1]); await page.waitForTimeout(700);
      check(`${name}: tap Resume resumes, ghost click swallowed, no drum tap`, await page.evaluate(() => JB.debug.mode) === 'playing' && await taps(page) === b0);
      const mb = await center(page, '#btnMuteHud'), m0 = await page.evaluate(() => JB.Audio.muted);
      await page.touchscreen.tap(mb[0], mb[1]); await page.waitForTimeout(700);
      check(`${name}: tap sound button toggles once, no drum tap`, await page.evaluate(() => JB.Audio.muted) === !m0 && await taps(page) === b0);
      await page.touchscreen.tap(mb[0], mb[1]); await page.waitForTimeout(700);
    }
    // floor 2 still has chips, floor 3 none
    await page.evaluate(() => { JB.debug.gotoLevel(1); __chips.length = 0; }); await raf(page);
    const chips2 = await page.evaluate(() => __chips.length);
    await page.evaluate(() => { JB.debug.gotoLevel(2); __m.adv(-JB.debug.world.songTime + 0.01); __chips.length = 0; }); await raf(page);
    const chips3 = await page.evaluate(() => __chips.length);
    check(`${name}: tap chips shown on floor 2, gone on floor 3`, chips2 >= 3 && chips3 === 0, { chips2, chips3 });
    // two-finger chord (Normal: chords start on the second climb, level index 4)
    {
      await page.evaluate(() => { JB.debug.gotoLevel(4); __m.adv(-JB.debug.world.songTime + 0.01); }); await raf(page);
      const c = await page.evaluate(() => { const w = JB.debug.world, n = w.notes.find(n => n.chord && n.state === 'live' && n.time > __m.now() + 0.3); if (!n) return null; const p = w.notes.find(m => m !== n && m.chord && Math.abs(m.time - n.time) < 1e-9); __m.playTo(n.time); return { a: n, b: p, chords: w.stats.chords, state: w.state }; });
      if (c && c.b) {
        const pa = await laneXY(page, c.a.lane), pbb = await laneXY(page, c.b.lane);
        await touch('touchStart', [[pa[0], pa[1], 11]]);
        await touch('touchStart', [[pa[0], pa[1], 11], [pbb[0], pbb[1], 12]]);
        await touch('touchEnd', []); await raf(page);
        const r = await page.evaluate(([a, b]) => ({ a: __m.note(a).state, b: __m.note(b).state, chords: JB.debug.world.stats.chords, mode: JB.debug.mode }), [c.a.id, c.b.id]);
        check(`${name}: two-finger chord (drums ${c.a.lane}+${c.b.lane}) catches both coins`, r.a === 'hit' && r.b === 'hit' && r.chords === c.chords + 1, r);
      } else check(`${name}: two-finger chord catches both coins`, false, 'no chord found on level 5');
    }
    // bot play for a screenshot
    await page.evaluate(() => { JB.debug.gotoLevel(0); JB.debug.setSpeed(1); JB.debug.setBot(true, 1); });
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${OUT}/${name}_play.png` });
    await page.evaluate(() => JB.debug.setBot(false));
    // rotate mid-game
    await page.setViewportSize({ width: h, height: w }); await page.waitForTimeout(700);
    const rot = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(), R = JB.Game.renderer; return { cw: c.width, ch: c.height, vw: innerWidth, vh: innerHeight, mode: JB.debug.mode, portrait: R.VW < R.VH }; });
    check(`${name}: after rotating, canvas refills the screen and the game keeps playing (no rotate prompt)`, Math.abs(rot.cw - rot.vw) < 2 && Math.abs(rot.ch - rot.vh) < 2 && rot.mode === 'playing' && rot.portrait === (w > h), rot);
    await freeze(page);
    const g2 = await geometry(page);
    check(`${name}: after rotating, drums / Zuzu / Bongo on screen`, g2.pads[0][0] - g2.padW / 2 >= 0 && g2.pads[2][0] + g2.padW / 2 <= g2.VW && g2.zuzu.every(([x, y]) => x + g2.zs / 2 <= g2.VW + 2 && y - g2.zs / 2 >= 0) && g2.bongo[0] >= -12 && g2.bongo[0] + g2.bongo[2] <= g2.pads[0][0], g2);
    check(`${name}: after rotating, the highest coin arc stays below the score plate`, g2.apexY >= g2.plate[1] - 4, { apexY: g2.apexY, plateBottom: g2.plate[1] });
    for (const lane of [2, 0]) {
      const p = await laneXY(page, lane);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      check(`${name}: after rotating, finger on drum ${lane} drums drum ${lane}`, await page.evaluate(() => JB.debug.world.zuzu.lane) === lane);
    }
    await page.evaluate(() => JB.debug.setSpeed(1)); await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${name}_rotated.png` });
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
    // game over
    await page.evaluate(() => JB.debug.world._die());
    await page.waitForFunction(() => JB.debug.mode === 'over', null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${name}_over.png` });
    const ov = await page.evaluate(() => { const p = document.querySelector('#scrOver .panel'), r = p.getBoundingClientRect(); const a = document.getElementById('btnAgain'); a.scrollIntoView({ block: 'nearest' }); const ar = a.getBoundingClientRect(); const box = document.querySelector('#scrOver .over-body').getBoundingClientRect(); const wide = [...document.querySelectorAll('#overStats .st')].filter(e => e.getBoundingClientRect().right > box.right + 1).map(e => e.textContent.trim()); return { inView: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, again: ar.top >= 0 && ar.bottom <= innerHeight && ar.height >= 44, hOver: p.scrollWidth > p.clientWidth + 1, sw: p.scrollWidth, cw: p.clientWidth, wide }; });
    check(`${name}: game-over panel fits with Play Again reachable`, ov.inView && ov.again, ov);
    check(`${name}: game-over stats stay inside their card`, !ov.hOver && ov.wide.length === 0, { wide: ov.wide, sw: ov.sw, cw: ov.cw });
    await page.waitForTimeout(200);
    const ap = await center(page, '#btnAgain'); await page.touchscreen.tap(ap[0], ap[1]); await page.waitForTimeout(700);
    check(`${name}: tap Play Again restarts once`, await page.evaluate(() => JB.debug.mode === 'playing' && JB.debug.world.score === 0 && JB.debug.world.stats.taps === 0));
    check(`${name}: no console errors`, errs.length === 0 && (await page.evaluate(() => JB.debug.stats.errors.length)) === 0, errs.slice(0, 3));
    await ctx.close();
  }

  // ---- Easy one-button on touch ----
  {
    const { ctx, page, errs } = await open(browser, 844, 390, 3, '?mute=1&seed=4&autostart=1&diff=easy');
    await page.evaluate(() => { const R = JB.Game.renderer, o = R.drawSprite; window.__chips = new Set(); R.drawSprite = function (g, k, x, y, w) { if (k === 'tap_chip') __chips.add(Math.round(x + w / 2)); return o.apply(this, arguments); }; });
    await freeze(page);
    await page.evaluate(() => { __chips.clear(); }); await raf(page);
    const chips = await page.evaluate(() => ({ xs: [...__chips], mid: Math.round(JB.Game.renderer.layout.pads[1][0]) }));
    check('easy (touch): one tap chip, under the middle drum', chips.xs.length === 1 && Math.abs(chips.xs[0] - chips.mid) <= 1, chips);
    let ok = true; const det = [];
    for (const [fx, fy] of [[0.5, 0.3], [0.9, 0.95], [0.1, 0.6], [0.6, 0.5]]) {
      const n = await page.evaluate(() => { const n = __m.next(); __m.goto(n.time); return n; });
      const p = await page.evaluate(([fx, fy]) => { const r = JB.Game.renderer.canvas.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; }, [fx, fy]);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      const s = await page.evaluate(id => __m.note(id).state, n.id);
      det.push(`${fx},${fy}→drum ${n.lane}:${s}`); if (s !== 'hit') ok = false;
    }
    check('easy (touch): a tap anywhere catches the next coin on any drum', ok, det.join(' '));
    check('easy (touch): no console errors', errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  // ---- simulated notch / home indicator: HUD + drums + Zuzu + Bongo inside the safe area ----
  for (const [name, w, h, ins] of [['notch-landscape', 844, 390, NOTCH.landscape], ['notch-portrait', 390, 844, NOTCH.portrait]]) {
    const { ctx, page, errs } = await open(browser, w, h, 3, '?mute=1&seed=4&autostart=1', ins);
    await page.waitForTimeout(1200);
    await freeze(page);
    const r = await page.evaluate(() => {
      const R = JB.Game.renderer, L = R.layout, c = R.canvas.getBoundingClientRect(), s = c.width / R.VW;
      const hb = document.getElementById('hud').getBoundingClientRect();
      const probe = getComputedStyle(document.getElementById('safeProbe'));
      const sa = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(probe['padding' + k]));
      const x = v => c.left + v * s, y = v => c.top + v * s;
      const zz = R.zuzuXY(1), PH = L.padW * 96 / 160;
      return { sa, hud: [hb.left, hb.top, hb.right, hb.bottom].map(Math.round), iw: innerWidth, ih: innerHeight, ins: R.ins,
        drumL: x(L.pads[0][0] - L.padW / 2), drumR: x(L.pads[2][0] + L.padW / 2), drumB: y(L.pads[0][1] + PH),
        zuzuR: x(zz[0] + L.zs / 2), bongoL: x(L.bongo.x + 0.1 * L.bongo.s), plateL: x(R.ins.left + 7), plateT: y(R.ins.top + 6) };
    });
    check(`${name}: insets read by the renderer`, r.ins.top + r.ins.left + r.ins.right + r.ins.bottom > 10, r.ins);
    check(`${name}: HUD buttons inside the safe area`, r.hud[1] >= r.sa[0] - 0.5 && r.hud[2] <= r.iw - r.sa[1] + 0.5, r);
    check(`${name}: score plate inside the safe area`, r.plateL >= r.sa[3] - 0.5 && r.plateT >= r.sa[0] - 0.5, r);
    check(`${name}: drums, Zuzu and Bongo clear of the notch sides`, r.drumL >= r.sa[3] - 0.5 && r.drumR <= r.iw - r.sa[1] + 0.5 && r.zuzuR <= r.iw - r.sa[1] + 0.5 && r.bongoL >= r.sa[3] - 0.5, r);
    check(`${name}: drums above the home indicator`, r.drumB <= r.ih - r.sa[2] + 0.5, r);
    const p = await laneXY(page, 2); await page.touchscreen.tap(p[0], p[1]); await raf(page);
    check(`${name}: right-drum touch still works`, await page.evaluate(() => JB.debug.world.zuzu.lane) === 2);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    check(`${name}: no console errors`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
})();
