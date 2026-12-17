// Pim's Leaf Factory — mobile test (iPhone / iPad: isMobile + hasTouch contexts, REAL touch events via CDP).
// Per device: canvas fills the screen, menus open with real taps (UI buttons answer on pointerup, ghost click
// swallowed), panels fit or scroll, finger taps in each pad's column hit that pad (leaves timed exactly), a
// two-finger chord, HUD taps are never pad taps, tap chips under the pads on shifts 1–2 only, pads / Pim /
// Bolt / HUD on screen, rotation mid-game (no rotate prompt: the game plays in both orientations), game over.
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
  await page.waitForFunction(() => window.PB && PB.debug && (PB.debug.mode === 'title' || PB.debug.mode === 'playing'), null, { timeout: 20000 });
  await page.evaluate(() => {
    window.__m = {
      now() { const w = PB.debug.world; return w.songTime + w._acc; },
      adv(dt) { const w = PB.debug.world; while (dt > 1e-12) { const h = Math.min(dt, 0.4); w.update(h); dt -= h; } PB.Game.handleEvents(w.drainEvents()); },
      goto(t) { this.adv(t - this.now()); },
      // advance to t, catching every leaf on the way exactly on time (keeps the spark meter full)
      playTo(t) { const w = PB.debug.world; for (;;) { const n = w.notes.find(n => n.state === 'live' && n.time < t - w.cfg.goodWin - 0.002 && n.time >= this.now() - 1e-9); if (!n) break; this.goto(n.time); w.tap(n.lane); } this.goto(t); },
      next(lane) { const w = PB.debug.world, a = this.now() + w.cfg.goodWin + 0.001; return w.notes.find(n => n.state === 'live' && n.time > a && !n.chord && (lane == null || n.lane === lane)); },
      note(id) { return PB.debug.world.notes.find(n => n.id === id); }
    };
  });
  const cdp = await ctx.newCDPSession(page);
  const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] != null ? p[2] : i })) });
  return { ctx, page, errs, touch };
}
const center = (page, sel) => page.evaluate(s => { const r = document.querySelector(s).getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; }, sel);
// a point in pad l's column, `up` logical px above the pad skin (the whole column counts)
const laneXY = (page, l, up = 140) => page.evaluate(([l, up]) => { const R = PB.Game.renderer, r = R.canvas.getBoundingClientRect(), p = R.layout.pads[l]; return [r.left + p[0] / R.VW * r.width, r.top + Math.max(R.layout.top + 10, p[1] - up) / R.VH * r.height]; }, [l, up]);
const taps = page => page.evaluate(() => PB.debug.world.stats.taps);
const raf = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const freeze = page => page.evaluate(() => { PB.debug.setSpeed(0); const w = PB.debug.world; if (w.state === 'ready') __m.adv(-w.songTime + 0.01); });
// what is on screen during play (logical px): pads, Pim (size 1 and fully grown size 4) over each pad, Bolt, HUD buttons,
// the canvas score plate (+ shift strip under it), and every leaf path of all four shifts
const geometry = page => page.evaluate(() => {
  const R = PB.Game.renderer, L = R.layout, VW = R.VW, VH = R.VH, I = R.ins, c = R.canvas.getBoundingClientRect();
  const hb = document.getElementById('hud').getBoundingClientRect(), toLx = x => (x - c.left) / c.width * VW, toLy = y => (y - c.top) / c.height * VH;
  const z = PB.debug.world.pim, sv = { pos: z.pos, _ppos: z._ppos, scale: z.scale, _pscale: z._pscale };
  const pimAt = (l, sc) => { Object.assign(z, { pos: l, _ppos: l, scale: sc, _pscale: sc }); const p = R.pimXY(1); return p.map(Math.round); };
  const zz = [0, 1, 2].map(l => pimAt(l, 1)), zz4 = [0, 1, 2].map(l => pimAt(l, 1.45)); Object.assign(z, sv);
  // score plate as drawn by drawHud (render.js): x0 = ins.left + 14, y0 = ins.top + 12, plus the shift-name strip under it
  const K = R._hudK || 1, x0 = I.left + 14, y0 = I.top + 12, plateW = Math.round(30 * K) + Math.round(150 * K) + 42 * K, plateH = Math.round(70 * K);
  const plate = [x0 - 7, y0 - 6, x0 + plateW + 7, y0 - 6 + plateH + 12 * K + 26 * K].map(Math.round);
  const hud = [toLx(hb.left), toLy(hb.top), toLx(hb.right), toLy(hb.bottom)].map(Math.round);
  // Bolt's body (below the mount bar y 0..14 of 160; the hanger rods may touch the shift strip, see functional_qa.md)
  const B = L.bolt, bolt = [B.x + 0.1 * B.s, Math.max(0, B.y + 0.12 * B.h), B.x + 0.9 * B.s, B.y + B.h].map(Math.round);
  const over = (a, b) => a[0] < b[2] && a[2] > b[0] && a[1] < b[3] && a[3] > b[1];
  const r2 = 16 * L.gs; let lp = 0, lh = 0, n = 0, minX = 1e9, maxX = -1e9, minY = 1e9;
  for (let tod = 0; tod < 4; tod++) {
    const ww = new PB.World({ seed: 4, config: PB.DIFFICULTY.normal }); ww.reset(); ww.startLevel(tod);
    for (const nt of ww.notes.slice(0, 30)) for (let k = 0; k <= 20; k++) {
      const p = ww.notePos(nt, nt.tLaunch + ww.flight * k / 20), q = R.P(p.x, p.y), box = [q[0] - r2, q[1] - r2, q[0] + r2, q[1] + r2]; n++;
      minX = Math.min(minX, box[0]); maxX = Math.max(maxX, box[2]); minY = Math.min(minY, box[1]);
      if (over(box, plate)) lp++; if (over(box, hud)) lh++;
    }
  }
  return { VW, VH, ins: I, pads: L.pads.map(p => p.map(Math.round)), padW: Math.round(L.padW), padH: Math.round(L.padW * 96 / 160), deck: Math.round(L.deck), zs: Math.round(L.zs), pim: zz, pim4: zz4,
    bolt, launch: L.launch.map(Math.round), top: Math.round(L.top), hud, plate,
    boltHitsPlate: over(bolt, plate), boltHitsHud: over(bolt, hud), leaf: { samples: n, onPlate: lp, onHud: lh, x: [Math.round(minX), Math.round(maxX)], top: Math.round(minY) } };
});
const pimOk = g => g.pim.every(([x, y]) => x - g.zs / 2 >= -2 && x + g.zs / 2 <= g.VW + 2 && y - g.zs >= 0 && y <= g.VH) &&
  g.pim4.every(([x, y]) => x - g.zs * 1.45 / 2 >= -2 && x + g.zs * 1.45 / 2 <= g.VW + 2 && y - g.zs * 1.45 >= 0 && y <= g.VH);

(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const [name, w, h, dsf] of DEVICES) {
    const { ctx, page, errs, touch } = await open(browser, w, h, dsf);
    await page.waitForTimeout(1000);
    await page.screenshot({ path: `${OUT}/${name}_title.png` });
    const lay = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(), R = PB.Game.renderer; return { cw: c.width, ch: c.height, vw: innerWidth, vh: innerHeight, VW: R.VW, VH: R.VH, bs: [R.canvas.width, R.canvas.height], touch: document.body.classList.contains('touch'), isTouch: PB.Game.isTouch }; });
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
      const mid = await page.evaluate(() => PB.UI.current);
      await touch('touchEnd', []); await page.waitForTimeout(700);
      check(`${name}: menu button answers on finger up (not down), ghost click swallowed`, mid === 'scrTitle' && await page.evaluate(() => PB.UI.current) === 'scrSettings', mid);
      // finger slides off the button → cancelled
      const b = await center(page, '#scrSettings .btn-back');
      await touch('touchStart', [[b[0], b[1], 6]]); await touch('touchMove', [[b[0], b[1] - 200, 6]]); await touch('touchEnd', []); await page.waitForTimeout(700);
      check(`${name}: finger sliding off a button cancels it`, await page.evaluate(() => PB.UI.current) === 'scrSettings');
      await page.touchscreen.tap(b[0], b[1]); await page.waitForTimeout(700);
    }
    for (const [btn, scr, sel] of [['#btnHow', 'scrHow', '#scrHow .btn-back'], ['#btnSettings', 'scrSettings', '#scrSettings .btn-back'], ['#btnCustomize', 'scrCustom', '#scrCustom .btn-back']]) {
      const p = await center(page, btn); await page.touchscreen.tap(p[0], p[1]); await page.waitForTimeout(800);
      check(`${name}: tap ${btn} opens ${scr} (ghost click does not press its OK/Done)`, await page.evaluate(() => PB.UI.current) === scr);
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
      check(`${name}: tap Done/Back on ${scr} returns to title`, await page.evaluate(() => PB.UI.current) === 'scrTitle');
    }

    // start with a real tap on Play; tap chips spy
    await page.evaluate(() => { const R = PB.Game.renderer, o = R.drawSprite; window.__chips = []; R.drawSprite = function (g, k, x, y, w, h) { if (k === 'tap_chip') __chips.push([Math.round(x + w / 2), Math.round(y), Math.round(y + h)]); if (k === 'size_badge') window.__badge = (window.__badge || 0) + 1; return o.apply(this, arguments); }; });
    const pb = await center(page, '#btnPlay');
    await page.touchscreen.tap(pb[0], pb[1]);
    await page.waitForFunction(() => PB.debug.mode === 'playing', null, { timeout: 5000 }).catch(() => {});
    check(`${name}: tapping Play starts the game`, await page.evaluate(() => PB.debug.mode === 'playing'));
    await page.waitForTimeout(700);
    check(`${name}: the Play tap is not also a pad tap`, await taps(page) === 0);
    await freeze(page);
    // geometry: nothing important off screen
    const g = await geometry(page);
    const P = g.pads;
    check(`${name}: three pads ordered, not overlapping, fully on screen above the bottom edge`, P[0][0] < P[1][0] && P[1][0] < P[2][0] && P[1][0] - P[0][0] >= g.padW * 0.98 && P[0][0] - g.padW / 2 >= 0 && P[2][0] + g.padW / 2 <= g.VW && P[0][1] + g.padH <= g.VH - g.ins.bottom, g);
    check(`${name}: Pim fully on screen beside every pad, at size 1 and fully grown (size 4)`, pimOk(g), { pim: g.pim, pim4: g.pim4, zs: g.zs, VW: g.VW });
    check(`${name}: Bolt on screen at the top centre, chute over the middle pad`, g.bolt[0] >= 0 && g.bolt[2] <= g.VW && g.bolt[3] > 0 && Math.abs(g.launch[0] - P[1][0]) <= 1 && g.launch[1] < P[1][1] - 40, { bolt: g.bolt, launch: g.launch, pad1: P[1] });
    check(`${name}: HUD buttons on screen, clear of the score plate`, g.hud[0] >= 0 && g.hud[2] <= g.VW + 1 && g.hud[1] >= 0 && g.hud[0] > g.plate[2], { hud: g.hud, plate: g.plate });
    check(`${name}: Bolt clear of the score plate and the HUD buttons`, !g.boltHitsPlate && !g.boltHitsHud, { bolt: g.bolt, plate: g.plate, hud: g.hud });
    check(`${name}: leaf paths (4 shifts) on the canvas and never behind the score plate or HUD buttons`, g.leaf.onPlate === 0 && g.leaf.onHud === 0 && g.leaf.x[0] >= 0 && g.leaf.x[1] <= g.VW && g.leaf.top >= 0, { leaf: g.leaf, plate: g.plate, hud: g.hud });
    const hudCss = await page.evaluate(() => ['btnPause', 'btnMuteHud'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.width | 0, r.height | 0]; }));
    check(`${name}: HUD buttons ≥ 44 css px`, hudCss.every(r => r[0] >= 43.5 && r[1] >= 43.5), hudCss);
    // tap chips on the Dawn Shift: three, under the pads, on screen
    await raf(page);
    const chips1 = await page.evaluate(() => { const c = __chips.slice(-3); __chips.length = 0; return c; });
    check(`${name}: shift 1: tap chips under each pad, on screen`, chips1.length === 3 && chips1.every((c, i) => Math.abs(c[0] - g.pads[i][0]) < 2 && c[1] >= g.pads[i][1] && c[2] <= g.VH - g.ins.bottom), { chips1, VH: g.VH });

    // finger in each pad's column at a leaf's landing → caught on that pad
    for (const lane of [0, 1, 2, 1]) {
      const n = await page.evaluate(l => { const n = __m.next(l); if (n) __m.playTo(n.time); return n; }, lane);
      if (!n) { check(`${name}: finger on pad ${lane} at landing catches the leaf`, false, 'no leaf'); continue; }
      const p = await laneXY(page, lane), b0 = await taps(page);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      const r = await page.evaluate(id => ({ st: __m.note(id).state, judge: __m.note(id).judge, lane: PB.debug.world.pim.lane, taps: PB.debug.world.stats.taps }), n.id);
      check(`${name}: finger on pad ${lane} at landing catches the leaf (perfect)`, r.st === 'hit' && r.judge === 'perfect' && r.lane === lane && r.taps === b0 + 1, r);
    }
    // keep catching (finger taps) until Pim grows: size 2 = ×2, the size badge shows on the score plate
    {
      let guard = 0;
      while (guard++ < 12 && await page.evaluate(() => PB.debug.world.pim.size) < 2) {
        const n = await page.evaluate(() => { const n = __m.next(); if (n) __m.playTo(n.time); return n; });
        if (!n) break;
        const p = await laneXY(page, n.lane); await page.touchscreen.tap(p[0], p[1]); await raf(page);
      }
      await page.evaluate(() => { window.__badge = 0; }); await raf(page);
      const r = await page.evaluate(() => ({ size: PB.debug.world.pim.size, mult: PB.debug.world.mult, grows: PB.debug.world.stats.grows, badge: window.__badge }));
      check(`${name}: finger catches in a row make Pim grow (size ≥ 2 = mult) and the size badge is drawn`, r.size >= 2 && r.mult === r.size && r.grows >= 1 && r.badge > 0, r);
    }
    // high in a column (just under the HUD) and on the deck below a pad still pick that pad
    for (const [lane, up] of [[0, 9999], [2, -90]]) {
      const p = await laneXY(page, lane, up);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      check(`${name}: finger ${up > 0 ? 'high up in' : 'on the deck below'} pad ${lane}'s column → pad ${lane}`, await page.evaluate(() => PB.debug.world.pim.lane) === lane);
    }
    // two fingers = two taps (and a chord on day 2 is checked below)
    {
      const p0 = await laneXY(page, 0), p2 = await laneXY(page, 2), b0 = await taps(page);
      await touch('touchStart', [[p0[0], p0[1], 1]]);
      await touch('touchStart', [[p0[0], p0[1], 1], [p2[0], p2[1], 2]]);
      await touch('touchEnd', []); await raf(page);
      check(`${name}: second finger is a second pad tap`, await taps(page) === b0 + 2, await taps(page) - b0);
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
    // HUD: Pause answers on finger up, never a pad tap
    {
      const b0 = await taps(page);
      const pp = await center(page, '#btnPause');
      await touch('touchStart', [[pp[0], pp[1], 7]]); await page.waitForTimeout(60);
      const mid = await page.evaluate(() => PB.debug.mode);
      await touch('touchEnd', []); await page.waitForTimeout(150);
      check(`${name}: Pause: finger down does nothing, finger up pauses, no pad tap`, mid === 'playing' && await page.evaluate(() => PB.debug.mode) === 'paused' && await taps(page) === b0, mid);
      await page.screenshot({ path: `${OUT}/${name}_pause.png` });
      const pf = await page.evaluate(() => { const p = document.querySelector('#scrPause .panel').getBoundingClientRect(); return p.top >= 0 && p.bottom <= innerHeight + 0.5 && p.left >= 0 && p.right <= innerWidth + 0.5; });
      check(`${name}: pause panel fits on screen`, pf);
      const rp = await center(page, '#btnResume'); await page.touchscreen.tap(rp[0], rp[1]); await page.waitForTimeout(700);
      check(`${name}: tap Resume resumes, ghost click swallowed, no pad tap`, await page.evaluate(() => PB.debug.mode) === 'playing' && await taps(page) === b0);
      const mb = await center(page, '#btnMuteHud'), m0 = await page.evaluate(() => PB.Audio.muted);
      await page.touchscreen.tap(mb[0], mb[1]); await page.waitForTimeout(700);
      check(`${name}: tap sound button toggles once, no pad tap`, await page.evaluate(() => PB.Audio.muted) === !m0 && await taps(page) === b0);
      await page.touchscreen.tap(mb[0], mb[1]); await page.waitForTimeout(700);
    }
    // Noon Shift still has chips, Sunset Shift none
    await page.evaluate(() => { PB.debug.gotoLevel(1); __chips.length = 0; }); await raf(page);
    const chips2 = await page.evaluate(() => __chips.length);
    await page.evaluate(() => { PB.debug.gotoLevel(2); __m.adv(-PB.debug.world.songTime + 0.01); __chips.length = 0; }); await raf(page);
    const chips3 = await page.evaluate(() => __chips.length);
    check(`${name}: tap chips shown on the Noon Shift, gone on the Sunset Shift`, chips2 >= 3 && chips3 === 0, { chips2, chips3 });
    // two-finger chord (Normal: chords start on day 2, level index 4)
    {
      await page.evaluate(() => { PB.debug.gotoLevel(4); __m.adv(-PB.debug.world.songTime + 0.01); }); await raf(page);
      const c = await page.evaluate(() => { const w = PB.debug.world, n = w.notes.find(n => n.chord && n.state === 'live' && n.time > __m.now() + 0.3); if (!n) return null; const p = w.notes.find(m => m !== n && m.chord && Math.abs(m.time - n.time) < 1e-9); __m.playTo(n.time); return { a: n, b: p, chords: w.stats.chords, state: w.state }; });
      if (c && c.b) {
        const pa = await laneXY(page, c.a.lane), pbb = await laneXY(page, c.b.lane);
        await touch('touchStart', [[pa[0], pa[1], 11]]);
        await touch('touchStart', [[pa[0], pa[1], 11], [pbb[0], pbb[1], 12]]);
        await touch('touchEnd', []); await raf(page);
        const r = await page.evaluate(([a, b]) => ({ a: __m.note(a).state, b: __m.note(b).state, chords: PB.debug.world.stats.chords, mode: PB.debug.mode }), [c.a.id, c.b.id]);
        check(`${name}: two-finger chord (pads ${c.a.lane}+${c.b.lane}) catches both leaves`, r.a === 'hit' && r.b === 'hit' && r.chords === c.chords + 1, r);
      } else check(`${name}: two-finger chord catches both leaves`, false, 'no chord found on level 5');
    }
    // bot play for a screenshot
    await page.evaluate(() => { PB.debug.gotoLevel(0); PB.debug.setSpeed(1); PB.debug.setBot(true, 1); });
    await page.waitForTimeout(3500);
    await page.screenshot({ path: `${OUT}/${name}_play.png` });
    await page.evaluate(() => PB.debug.setBot(false));
    // rotate mid-game
    await page.setViewportSize({ width: h, height: w }); await page.waitForTimeout(700);
    const rot = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(), R = PB.Game.renderer; return { cw: c.width, ch: c.height, vw: innerWidth, vh: innerHeight, mode: PB.debug.mode, portrait: R.VW < R.VH }; });
    check(`${name}: after rotating, canvas refills the screen and the game keeps playing (no rotate prompt)`, Math.abs(rot.cw - rot.vw) < 2 && Math.abs(rot.ch - rot.vh) < 2 && rot.mode === 'playing' && rot.portrait === (w > h), rot);
    await freeze(page);
    const g2 = await geometry(page);
    check(`${name}: after rotating, pads / Pim (size 1 + 4) / Bolt on screen`, g2.pads[0][0] - g2.padW / 2 >= 0 && g2.pads[2][0] + g2.padW / 2 <= g2.VW && pimOk(g2) && g2.bolt[0] >= 0 && g2.bolt[2] <= g2.VW, g2);
    check(`${name}: after rotating, Bolt and leaf paths clear of the score plate and HUD`, !g2.boltHitsPlate && !g2.boltHitsHud && g2.leaf.onPlate === 0 && g2.leaf.onHud === 0, { bolt: g2.bolt, plate: g2.plate, hud: g2.hud, leaf: g2.leaf });
    for (const lane of [2, 0]) {
      const p = await laneXY(page, lane);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      check(`${name}: after rotating, finger on pad ${lane} pads pad ${lane}`, await page.evaluate(() => PB.debug.world.pim.lane) === lane);
    }
    await page.evaluate(() => PB.debug.setSpeed(1)); await page.waitForTimeout(800);
    await page.screenshot({ path: `${OUT}/${name}_rotated.png` });
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(500);
    // game over
    await page.evaluate(() => PB.debug.world._die());
    await page.waitForFunction(() => PB.debug.mode === 'over', null, { timeout: 10000 }).catch(() => {});
    await page.waitForTimeout(900);
    await page.screenshot({ path: `${OUT}/${name}_over.png` });
    const ov = await page.evaluate(() => { const p = document.querySelector('#scrOver .panel'), r = p.getBoundingClientRect(); const a = document.getElementById('btnAgain'); a.scrollIntoView({ block: 'nearest' }); const ar = a.getBoundingClientRect(); const box = document.querySelector('#scrOver .over-body').getBoundingClientRect(); const wide = [...document.querySelectorAll('#overStats .st')].filter(e => e.getBoundingClientRect().right > box.right + 1).map(e => e.textContent.trim()); return { inView: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, again: ar.top >= 0 && ar.bottom <= innerHeight && ar.height >= 44, hOver: p.scrollWidth > p.clientWidth + 1, sw: p.scrollWidth, cw: p.clientWidth, wide }; });
    check(`${name}: game-over panel fits with Play Again reachable`, ov.inView && ov.again, ov);
    check(`${name}: game-over stats stay inside their card`, !ov.hOver && ov.wide.length === 0, { wide: ov.wide, sw: ov.sw, cw: ov.cw });
    await page.waitForTimeout(200);
    const ap = await center(page, '#btnAgain'); await page.touchscreen.tap(ap[0], ap[1]); await page.waitForTimeout(700);
    check(`${name}: tap Play Again restarts once`, await page.evaluate(() => PB.debug.mode === 'playing' && PB.debug.world.score === 0 && PB.debug.world.stats.taps === 0));
    check(`${name}: no console errors`, errs.length === 0 && (await page.evaluate(() => PB.debug.stats.errors.length)) === 0, errs.slice(0, 3));
    await ctx.close();
  }

  // ---- Easy one-button on touch ----
  {
    const { ctx, page, errs } = await open(browser, 844, 390, 3, '?mute=1&seed=4&autostart=1&diff=easy');
    await page.evaluate(() => { const R = PB.Game.renderer, o = R.drawSprite; window.__chips = new Set(); R.drawSprite = function (g, k, x, y, w) { if (k === 'tap_chip') __chips.add(Math.round(x + w / 2)); return o.apply(this, arguments); }; });
    await freeze(page);
    await page.evaluate(() => { __chips.clear(); }); await raf(page);
    const chips = await page.evaluate(() => ({ xs: [...__chips], mid: Math.round(PB.Game.renderer.layout.pads[1][0]) }));
    check('easy (touch): one tap chip, under the middle pad', chips.xs.length === 1 && Math.abs(chips.xs[0] - chips.mid) <= 1, chips);
    let ok = true; const det = [];
    for (const [fx, fy] of [[0.5, 0.3], [0.9, 0.95], [0.1, 0.6], [0.6, 0.5]]) {
      const n = await page.evaluate(() => { const n = __m.next(); __m.goto(n.time); return n; });
      const p = await page.evaluate(([fx, fy]) => { const r = PB.Game.renderer.canvas.getBoundingClientRect(); return [r.left + r.width * fx, r.top + r.height * fy]; }, [fx, fy]);
      await page.touchscreen.tap(p[0], p[1]); await raf(page);
      const s = await page.evaluate(id => __m.note(id).state, n.id);
      det.push(`${fx},${fy}→pad ${n.lane}:${s}`); if (s !== 'hit') ok = false;
    }
    check('easy (touch): a tap anywhere catches the next leaf on any pad', ok, det.join(' '));
    check('easy (touch): no console errors', errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  // ---- simulated notch / home indicator: HUD + pads + Pim + Bolt inside the safe area ----
  for (const [name, w, h, ins] of [['notch-landscape', 844, 390, NOTCH.landscape], ['notch-portrait', 390, 844, NOTCH.portrait]]) {
    const { ctx, page, errs } = await open(browser, w, h, 3, '?mute=1&seed=4&autostart=1', ins);
    await page.waitForTimeout(1200);
    await freeze(page);
    const r = await page.evaluate(() => {
      const R = PB.Game.renderer, L = R.layout, c = R.canvas.getBoundingClientRect(), s = c.width / R.VW;
      const hb = document.getElementById('hud').getBoundingClientRect();
      const probe = getComputedStyle(document.getElementById('safeProbe'));
      const sa = ['Top', 'Right', 'Bottom', 'Left'].map(k => parseFloat(probe['padding' + k]));
      const x = v => c.left + v * s, y = v => c.top + v * s;
      const zz = R.pimXY(1), PH = L.padW * 96 / 160;
      return { sa, hud: [hb.left, hb.top, hb.right, hb.bottom].map(Math.round), iw: innerWidth, ih: innerHeight, ins: R.ins,
        padL: x(L.pads[0][0] - L.padW / 2), padR: x(L.pads[2][0] + L.padW / 2), padB: y(L.pads[0][1] + PH),
        pimR: x(zz[0] + L.zs / 2), boltL: x(L.bolt.x + 0.1 * L.bolt.s), boltR: x(L.bolt.x + 0.9 * L.bolt.s), plateL: x(R.ins.left + 7), plateT: y(R.ins.top + 6) };
    });
    check(`${name}: insets read by the renderer`, r.ins.top + r.ins.left + r.ins.right + r.ins.bottom > 10, r.ins);
    check(`${name}: HUD buttons inside the safe area`, r.hud[1] >= r.sa[0] - 0.5 && r.hud[2] <= r.iw - r.sa[1] + 0.5, r);
    check(`${name}: score plate inside the safe area`, r.plateL >= r.sa[3] - 0.5 && r.plateT >= r.sa[0] - 0.5, r);
    check(`${name}: pads, Pim and Bolt clear of the notch sides`, r.padL >= r.sa[3] - 0.5 && r.padR <= r.iw - r.sa[1] + 0.5 && r.pimR <= r.iw - r.sa[1] + 0.5 && r.boltL >= r.sa[3] - 0.5 && r.boltR <= r.iw - r.sa[1] + 0.5, r);
    check(`${name}: pads above the home indicator`, r.padB <= r.ih - r.sa[2] + 0.5, r);
    const p = await laneXY(page, 2); await page.touchscreen.tap(p[0], p[1]); await raf(page);
    check(`${name}: right-pad touch still works`, await page.evaluate(() => PB.debug.world.pim.lane) === 2);
    await page.screenshot({ path: `${OUT}/${name}.png` });
    check(`${name}: no console errors`, errs.length === 0, errs.slice(0, 3));
    await ctx.close();
  }

  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
})();
