// Mobile test: iPhone / iPad, portrait + landscape, emulated touch (isMobile + hasTouch) and REAL touch events via CDP.
// Checks: full-screen canvas (no letterbox bars inside the clamps), safe-area-aware HUD (incl. the magnet timer), the jump
// button never over Tilly's reachable floor band, one-finger steering, second finger = jump, magnet on a phone, every
// floor banner, rotate mid-game, zero console errors.
// Usage: node tests/e2e/mobile.js [--shots]   → PASS/FAIL lines, screenshots in tests/out/mobile/
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/mobile'); fs.mkdirSync(OUT, { recursive: true });
let pass = 0, fail = 0; const fails = [];
const check = (name, ok, info) => { if (ok) { pass++; console.log('PASS ' + name); } else { fail++; fails.push(name); console.log('FAIL ' + name + (info !== undefined ? '  — ' + JSON.stringify(info) : '')); } };
// the play range the world uses (DESIGN §8: World.setPlayRange); falls back to the renderer's layout
const RANGE = `(() => { const w = TFT.debug.world, c = w.cfg || {}, L = TFT.Game.renderer.layout;
  const r = w.playRange || w.range || {}; return [r.xMin != null ? r.xMin : (r[0] != null ? r[0] : (c.xMin != null ? c.xMin : L.playMin)),
  r.xMax != null ? r.xMax : (r[1] != null ? r[1] : (c.xMax != null ? c.xMax : L.playMax))]; })()`;
const DEVICES = [
  ['iphone-portrait', 393, 852, 3], ['iphone-landscape', 852, 393, 3],
  ['ipad-portrait', 820, 1180, 2], ['ipad-landscape', 1180, 820, 2], ['ipad-pro-landscape', 1366, 1024, 2],
  ['iphone-se-portrait', 375, 667, 2],
  ['iphone-844-landscape', 844, 390, 3], ['iphone-390-portrait', 390, 844, 3], ['ipad-1024-landscape', 1024, 768, 2]
];
(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const [name, w, h, dsf] of DEVICES) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); const errs = [];
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); }); page.on('pageerror', e => errs.push(String(e)));
    await page.goto(GAME + '?mute=1&seed=4');
    await page.waitForFunction(() => window.TFT && TFT.debug && TFT.debug.mode === 'title', null, { timeout: 15000 });
    await page.waitForTimeout(1200);
    await page.screenshot({ path: `${OUT}/${name}_title.png` });
    const lay = await page.evaluate(() => { const c = document.getElementById('game').getBoundingClientRect(), R = TFT.Game.renderer; return { cw: c.width, ch: c.height, vw: innerWidth, vh: innerHeight, L: R.layout, bs: [R.canvas.width, R.canvas.height] }; });
    check(`${name}: canvas fills the screen`, Math.abs(lay.cw - lay.vw) < 2 && Math.abs(lay.ch - lay.vh) < 2, lay);
    check(`${name}: backing store ≤ 3.3 MP`, lay.bs[0] * lay.bs[1] <= 3.3e6, lay.bs);
    // title menu buttons big enough for a finger
    const bh = await page.evaluate(() => ['btnPlay', 'btnCustomize', 'btnHow', 'btnSettings'].map(id => { const r = document.getElementById(id).getBoundingClientRect(); return [r.width, r.height, r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight]; }));
    check(`${name}: title buttons ≥ 40 px tall and on screen`, bh.every(b => b[1] >= 40 && b[2]), bh);
    // start with a real tap on Play
    const pb = await page.evaluate(() => { const r = document.getElementById('btnPlay').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    await page.touchscreen.tap(pb[0], pb[1]);
    await page.waitForFunction(() => TFT.debug.mode === 'playing', null, { timeout: 5000 }).catch(() => {});
    check(`${name}: tapping Play starts the game`, await page.evaluate(() => TFT.debug.mode === 'playing'));
    await page.waitForTimeout(1800);
    // HUD buttons + jump button layout
    const ui = await page.evaluate((RANGE) => {
      const R = TFT.Game.renderer, L = R.layout, w = TFT.debug.world, c = document.getElementById('game').getBoundingClientRect();
      const toL = r => ({ x: (r.left - c.left) / c.width * L.VW, y: (r.top - c.top) / c.height * L.VH, w: r.width / c.width * L.VW, h: r.height / c.height * L.VH, cssW: r.width });
      const a = toL(document.getElementById('btnAction').getBoundingClientRect());
      const hb = ['btnPause', 'btnMuteHud'].map(id => toL(document.getElementById(id).getBoundingClientRect()));
      const rg = eval(RANGE);
      return { L, a, hb, xMin: rg[0], xMax: rg[1], vis: !document.getElementById('btnAction').classList.contains('hidden') };
    }, RANGE).catch(e => ({ err: String(e) }));
    check(`${name}: jump button shown and ≥ 56 css px`, ui.vis && ui.a.cssW >= 56, ui.a);
    // the button must not overlap the band Tilly uses (scene y 340..500, x in xMin-50..xMax+50)
    const sx = ui.a.x - ui.L.SX, sy = ui.a.y - ui.L.SY;
    const overlap = sx < ui.xMax + 50 && sx + ui.a.w > ui.xMin - 50 && sy < 500 && sy + ui.a.h > 340;
    check(`${name}: jump button never covers Tilly's floor band`, !overlap, { sx, sy, xMin: ui.xMin, xMax: ui.xMax });
    check(`${name}: play range is wide enough (≥ 440 px portrait, ≥ 640 landscape)`, ui.xMax - ui.xMin >= (h > w ? 440 : 640), [ui.xMin, ui.xMax]);
    check(`${name}: HUD buttons ≥ 44 css px and inside the canvas`, ui.hb.every(b => b.cssW >= 43.5 && b.x >= 0 && b.x + b.w <= ui.L.VW + 1 && b.y >= 0), ui.hb);
    // real touch steering via CDP: hold a finger at the left of the screen, then drag right
    const cdp = await ctx.newCDPSession(page);
    const touch = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p[0], y: p[1], id: p[2] != null ? p[2] : i })) });
    const sceneToCss = (x, y) => page.evaluate(([x, y]) => { const R = TFT.Game.renderer, c = document.getElementById('game').getBoundingClientRect(); return [c.left + (x + R.SX) / R.VW * c.width, c.top + (y + R.SY) / R.VH * c.height]; }, [x, y]);
    const left = await sceneToCss(ui.xMin + 30, 300), right = await sceneToCss(ui.xMax - 30, 300);
    await touch('touchStart', [[left[0], left[1], 1]]);
    await page.waitForTimeout(1200);
    const px1 = await page.evaluate(() => TFT.debug.world.otter.x);
    check(`${name}: finger hold steers Tilly left`, Math.abs(px1 - (ui.xMin + 30)) < 25, px1);
    for (let i = 1; i <= 10; i++) { const x = left[0] + (right[0] - left[0]) * i / 10; await touch('touchMove', [[x, left[1], 1]]); await page.waitForTimeout(30); }
    await page.waitForTimeout(2200)   /* Tilly: 380 px/s across ~700 px */;
    const px2 = await page.evaluate(() => TFT.debug.world.otter.x);
    check(`${name}: dragging the finger right moves Tilly right`, Math.abs(px2 - (ui.xMax - 30)) < 25, px2);
    // second finger = jump; it must not steer
    await page.evaluate(() => { const w = TFT.debug.world; w.otter.air = false; w.otter.y = w.cfg.otterRestY || 446; w.otter.vy = 0; });
    const jumps0 = await page.evaluate(() => TFT.Game.run.jumps);
    const mid = await sceneToCss(480, 250);
    await touch('touchStart', [[right[0], right[1], 1], [mid[0], mid[1], 2]]);
    await page.waitForTimeout(80);
    await touch('touchMove', [[right[0], right[1], 1], [mid[0] - 30, mid[1], 2]]);
    await page.waitForTimeout(700);
    const st = await page.evaluate(j0 => ({ jumped: TFT.Game.run.jumps > j0, x: TFT.debug.world.otter.x }), jumps0);
    check(`${name}: second finger fires a jump`, st.jumped, st);
    check(`${name}: second finger does not steer`, Math.abs(st.x - (ui.xMax - 30)) < 25, st.x);
    await touch('touchEnd', []);
    await page.waitForTimeout(200);
    // tap the jump button (after landing)
    await page.waitForFunction(() => !TFT.debug.world.otter.air, null, { timeout: 4000 }).catch(() => {});
    await page.evaluate(() => { const w = TFT.debug.world; w.otter.air = false; w.otter.y = w.cfg.otterRestY || 446; w.otter.vy = 0; });
    const ab = await page.evaluate(() => { const r = document.getElementById('btnAction').getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; });
    const before = await page.evaluate(() => TFT.Game.run.jumps);
    await page.touchscreen.tap(ab[0], ab[1]); await page.waitForTimeout(150);
    check(`${name}: tapping the jump button fires a jump`, (await page.evaluate(() => TFT.Game.run.jumps)) > before);
    // magnet on a phone: HUD timer next to the hearts, inside the safe area, never over the score / jar / buttons
    await page.evaluate(() => { TFT.debug.giveMagnet(); const w = TFT.debug.world; w.score = 123456; w.combo = 9; w.mult = 2; });
    await page.waitForTimeout(250);
    const mg = await page.evaluate(() => {
      const R = TFT.Game.renderer, I = R.ins, VW = R.VW, w = TFT.debug.world, hm = w.heartsMax, c = document.getElementById('game').getBoundingClientRect(), k = VW / c.width;
      const mag = { l: I.left + 14 + 24 + 30 * hm + 10, r: I.left + 14 + 24 + 30 * hm + 10 + 58, t: I.top + 12, b: I.top + 58 };
      const cx = (I.left + VW - I.right) / 2, sdy = mag.r > cx - 86 ? 60 : 0, score = { l: cx - 90, r: cx + 90, t: I.top + sdy + 10, b: I.top + sdy + 85 };
      const bx = R._boxPos[0] + R.SX - 16, by = R._boxPos[1] + R.SY - 27, jar = { l: bx - 8, r: bx + 128, t: by + 4, b: by + 50 };
      const rs = ['btnPause', 'btnMuteHud'].map(id => document.getElementById(id).getBoundingClientRect());
      const btn = { l: (Math.min(...rs.map(r => r.left)) - c.left) * k, r: (Math.max(...rs.map(r => r.right)) - c.left) * k, t: (Math.min(...rs.map(r => r.top)) - c.top) * k, b: (Math.max(...rs.map(r => r.bottom)) - c.top) * k };
      return { t: w.magnet.t, mag, score, jar, btn, VW, I };
    });
    const ovl = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    check(`${name}: giveMagnet() switches the magnet on (getState().magnet.t > 0)`, mg.t > 0, mg.t);
    check(`${name}: HUD magnet timer inside the safe area, clear of score / jar / HUD buttons`, mg.mag.l >= mg.I.left && mg.mag.r <= mg.VW - mg.I.right && !ovl(mg.mag, mg.score) && !ovl(mg.mag, mg.jar) && !ovl(mg.mag, mg.btn), mg);
    await page.screenshot({ path: `${OUT}/${name}_magnet.png` });
    // bot play for a few seconds for screenshots
    await page.evaluate(() => { TFT.debug.setBot(true, 1); });
    await page.waitForTimeout(4000);
    await page.screenshot({ path: `${OUT}/${name}_play.png` });
    const banners = [];
    for (const lv of [1, 2, 3]) {
      await page.evaluate(lv => TFT.debug.gotoLevel(lv), lv); await page.waitForTimeout(500);
      banners.push(await page.evaluate(() => { const R = TFT.Game.renderer; return R.banner ? R.zoneInfo(R.banner.s).name : null; }));
    }
    check(`${name}: floor banners Banquet Hall / Clockwork Attic / Moonlit Belfry`, JSON.stringify(banners) === JSON.stringify(['Floor 2 · Banquet Hall', 'Floor 3 · Clockwork Attic', 'Floor 4 · Moonlit Belfry']), banners);
    await page.waitForTimeout(3000);
    await page.screenshot({ path: `${OUT}/${name}_belfry.png` });
    // pause screen
    await page.evaluate(() => TFT.Game.pause()); await page.waitForTimeout(400);
    await page.screenshot({ path: `${OUT}/${name}_pause.png` });
    await page.evaluate(() => TFT.Game.resume());
    // rotate mid-game
    await page.setViewportSize({ width: h, height: w }); await page.waitForTimeout(700);
    const rot = await page.evaluate(RANGE => { const c = document.getElementById('game').getBoundingClientRect(), w = TFT.debug.world, rg = eval(RANGE); return { cw: c.width, ch: c.height, vw: innerWidth, vh: innerHeight, x: w.otter.x, xMin: rg[0] - 1, xMax: rg[1] + 1, mode: TFT.debug.mode }; }, RANGE);
    check(`${name}: after rotating, canvas refills the screen and Tilly stays in her range`, Math.abs(rot.cw - rot.vw) < 2 && Math.abs(rot.ch - rot.vh) < 2 && rot.x >= rot.xMin && rot.x <= rot.xMax, rot);
    await page.waitForTimeout(1500);
    await page.screenshot({ path: `${OUT}/${name}_rotated.png` });
    // game over screen
    await page.evaluate(() => { TFT.debug.setBot(false); const w = TFT.debug.world; w.hearts = 0; w.state = 'dead'; TFT.Game.deadAt = w.time; TFT.debug.setSpeed(2); });
    await page.waitForFunction(() => TFT.debug.mode === 'over', null, { timeout: 60000 }).catch(() => {});
    await page.waitForTimeout(500);
    await page.screenshot({ path: `${OUT}/${name}_over.png` });
    const ov = await page.evaluate(() => { const r = document.querySelector('#scrOver .panel').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1; });
    check(`${name}: game-over panel fits on screen`, ov);
    check(`${name}: no console errors`, errs.length === 0 && (await page.evaluate(() => TFT.debug.stats.errors.length)) === 0, errs.slice(0, 3));
    await ctx.close();
  }
  // Easy (5 hearts) + magnet timer on the narrowest phones, portrait and landscape: the widest left HUD group
  for (const [w, h] of [[375, 667], [390, 844], [844, 390]]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    await page.goto(GAME + '?mute=1&seed=4&autostart=1&diff=easy');
    await page.waitForFunction(() => TFT.debug && TFT.debug.mode === 'playing');
    await page.waitForTimeout(800);
    await page.evaluate(() => { TFT.debug.setSpeed(0); TFT.debug.giveMagnet(); const w = TFT.debug.world; w.score = 123456; w.combo = 25; w.mult = 3; w.lap = 1; });
    await page.waitForTimeout(250);
    const mg = await page.evaluate(() => {
      const R = TFT.Game.renderer, I = R.ins, VW = R.VW, w = TFT.debug.world, hm = w.heartsMax, c = document.getElementById('game').getBoundingClientRect(), k = VW / c.width;
      const hearts = { l: I.left + 14, r: I.left + 14 + 24 + 30 * hm, t: I.top + 12, b: I.top + 58 };
      const mag = { l: I.left + 14 + 24 + 30 * hm + 10, r: I.left + 14 + 24 + 30 * hm + 10 + 58, t: I.top + 12, b: I.top + 58 };
      const cx = (I.left + VW - I.right) / 2, sdy = mag.r > cx - 86 ? 60 : 0, score = { l: cx - 90, r: cx + 90, t: I.top + sdy + 10, b: I.top + sdy + 85 };
      const bx = R._boxPos[0] + R.SX - 16, by = R._boxPos[1] + R.SY - 27, jar = { l: bx - 8, r: bx + 128, t: by + 4, b: by + 76 };
      const rs = ['btnPause', 'btnMuteHud'].map(id => document.getElementById(id).getBoundingClientRect());
      const btn = { l: (Math.min(...rs.map(r => r.left)) - c.left) * k, r: (Math.max(...rs.map(r => r.right)) - c.left) * k, t: (Math.min(...rs.map(r => r.top)) - c.top) * k, b: (Math.max(...rs.map(r => r.bottom)) - c.top) * k };
      return { hm, t: w.magnet.t, dur: w.magnet.dur, hearts, mag, score, jar, btn, VW, I };
    });
    const ovl = (a, b) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
    check(`easy ${w}x${h}: 5 hearts + magnet timer (dur ${mg.dur}) fit and overlap nothing (score, jar + floor label, buttons)`, mg.hm === 5 && mg.dur === 9 && mg.mag.r <= mg.VW - mg.I.right && !ovl(mg.mag, mg.score) && !ovl(mg.mag, mg.jar) && !ovl(mg.mag, mg.btn) && !ovl(mg.hearts, mg.score) && !ovl(mg.score, mg.jar) && !ovl(mg.score, mg.btn), mg);
    await page.screenshot({ path: `${OUT}/easy_magnet_${w}x${h}.png` });
    check(`easy ${w}x${h}: no errors`, errs.length === 0, errs);
    await ctx.close();
  }
  // notch: simulate safe-area insets by overriding the probe padding
  {
    const ctx = await browser.newContext({ viewport: { width: 852, height: 393 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.addInitScript(() => { document.addEventListener('DOMContentLoaded', () => { const st = document.createElement('style'); st.textContent = '#safeProbe{padding:0 59px 21px 59px !important}'; document.head.appendChild(st); }); });
    await page.goto(GAME + '?mute=1&seed=4&autostart=1');
    await page.waitForFunction(() => TFT.debug && TFT.debug.mode === 'playing');
    await page.waitForTimeout(1500);
    const r = await page.evaluate(RANGE => { const R = TFT.Game.renderer, rg = eval(RANGE); return { ins: R.ins, xMin: rg[0], xMax: rg[1], visL: R.layout.visL, visR: R.layout.visR, hud: document.getElementById('hud').getBoundingClientRect().right }; }, RANGE);
    check('notch landscape: insets read and the play range stays clear of the notch', r.ins.left > 70 && r.xMin >= r.visL + 40 && r.xMax <= r.visR - 40, r);
    check('notch landscape: HUD buttons clear of the right notch', r.hud <= 852 - 59 + 1, r.hud);
    await page.screenshot({ path: `${OUT}/notch_landscape.png` });
    await ctx.close();
  }
  await browser.close();
  console.log(`\n${pass} passed, ${fail} failed`);
  if (fail) { console.log('FAILED:\n - ' + fails.join('\n - ')); process.exit(1); }
})();
