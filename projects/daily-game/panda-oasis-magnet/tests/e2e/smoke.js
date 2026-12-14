// Smoke test: boot, title, every menu, flying with mouse + keys, a bot game at speed 8 through a chapter change
// (page turn), the magnet aura + HUD meter, game over. Zero console errors.
// Usage: node tests/e2e/smoke.js [outDir]   (serves game/ itself on a free port)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', 'game');
const OUT = process.argv[2] || path.join(__dirname, '..', 'out', 'smoke');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
});
let fails = 0;
const check = (ok, name, extra) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (extra ? '  ' + extra : '')); if (!ok) fails++; };
server.listen(0, async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await chromium.launch();
  const errors = [];
  try {
    const p = await b.newPage({ viewport: { width: 1280, height: 720 } });
    p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
    p.on('pageerror', e => errors.push(String(e)));
    p.on('requestfailed', r => errors.push('request failed ' + r.url()));
    p.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status() + ' ' + r.url()); });
    await p.goto(base + '?mute=1&seed=7');
    await p.waitForFunction(() => window.POM && POM.debug && POM.debug.mode === 'title', null, { timeout: 10000 });
    await p.waitForTimeout(2500);
    await p.screenshot({ path: path.join(OUT, '01_title.png') });
    check(await p.isVisible('#scrTitle'), 'title screen visible');
    for (const [btn, scr] of [['#btnHow', '#scrHow'], ['#btnSettings', '#scrSettings'], ['#btnCustomize', '#scrCustom']]) {
      await p.click(btn); await p.waitForTimeout(400);
      check(await p.isVisible(scr), scr + ' opens');
      await p.screenshot({ path: path.join(OUT, '02_' + scr.slice(4) + '.png') });
      await p.click(scr + ' .btn-back'); await p.waitForTimeout(300);
      check(await p.isVisible('#scrTitle'), scr + ' back to title');
    }
    // manual game: hold the mouse to the right of Dango → the carpet flies there; arrow keys move it too
    await p.click('#btnPlay');
    await p.waitForFunction(() => POM.debug.world.phase === 'playing', null, { timeout: 15000 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: path.join(OUT, '03_playing.png') });
    const box = await p.locator('#game').boundingBox();
    const cs = await p.evaluate(() => ({ s: POM.Game.renderer.cssScale, ox: POM.Game.renderer.ox, oy: POM.Game.renderer.oy }));
    const x0 = await p.evaluate(() => POM.debug.world.dango.x);
    await p.mouse.move(box.x + (760 + cs.ox) * cs.s, box.y + (450 + cs.oy) * cs.s);
    await p.mouse.down(); await p.waitForTimeout(700); await p.mouse.up();
    const x1 = await p.evaluate(() => POM.debug.world.dango.x);
    check(x1 > x0 + 60, 'holding the mouse flies Dango', x0.toFixed(0) + ' -> ' + x1.toFixed(0));
    await p.keyboard.down('ArrowLeft'); await p.waitForTimeout(500); await p.keyboard.up('ArrowLeft');
    const x2 = await p.evaluate(() => POM.debug.world.dango.x);
    check(x2 < x1 - 40, 'arrow key flies Dango', x1.toFixed(0) + ' -> ' + x2.toFixed(0));
    await p.screenshot({ path: path.join(OUT, '04_walked.png') });
    await p.keyboard.press('Escape'); await p.waitForTimeout(300);
    check(await p.isVisible('#scrPause'), 'Esc pauses');
    await p.click('#btnResume'); await p.waitForTimeout(300);
    check(await p.evaluate(() => POM.debug.mode) === 'playing', 'resume');
    // bot game at speed 8
    await p.goto(base + '?autostart=1&bot=1&speed=8&mute=1&seed=3&diff=normal');
    await p.waitForFunction(() => POM.debug && POM.debug.mode === 'playing', null, { timeout: 10000 });
    // watch every frame for a page turn in progress (at speed 8 it lasts only ~0.15 s of real time)
    await p.evaluate(() => { window.__turn = 0; const R = POM.Game.renderer, f = () => { if (R.vis.prev >= 0 && R.vis.k > 0 && R.vis.k < 1) window.__turn++; requestAnimationFrame(f); }; requestAnimationFrame(f); });
    let shot = 0, turnShot = false, magnetSeen = false;
    for (let i = 0; i < 60; i++) {
      await p.waitForTimeout(500);
      if (i % 16 === 6) await p.screenshot({ path: path.join(OUT, '05_bot_' + (shot++) + '.png') });
      const q = await p.evaluate(() => ({ k: POM.Game.renderer.vis.k, prev: POM.Game.renderer.vis.prev, mode: POM.debug.mode, level: POM.debug.world.level,
        mag: !!(POM.debug.world.magnetItem || (POM.debug.world.magnet && POM.debug.world.magnet.on)) }));
      if (q.mag && !magnetSeen) { magnetSeen = true; await p.screenshot({ path: path.join(OUT, '05_magnet.png') }); }
      if (!turnShot && q.prev >= 0 && q.k > 0.2 && q.k < 0.8) { turnShot = true; await p.screenshot({ path: path.join(OUT, '05_pageturn.png') }); }
      if (q.mode === 'over' || (q.level >= 1 && i > 30)) break;
    }
    const st = await p.evaluate(() => ({ s: POM.debug.getState(), mode: POM.debug.mode, errs: POM.debug.stats.errors }));
    check(st.s.score > 0, 'bot scores', 'score=' + st.s.score + ' level=' + st.s.level + ' mode=' + st.mode);
    check(st.s.level >= 1, 'bot reaches chapter 2', 'level=' + st.s.level + ' mode=' + st.mode);
    const turnFrames = await p.evaluate(() => window.__turn);
    check(turnFrames >= 3, 'storybook page turn drawn', turnFrames + ' frames');
    console.log('info: magnet seen during the bot run: ' + magnetSeen);
    // the magnet aura and the HUD's draining bar (forced on, if the world has a magnet)
    const hasMag = await p.evaluate(() => { const w = POM.debug.world; if (!('magnet' in w)) return false; w.magnet.on = true; w.magnet.left = 5; w.magnet.dur = 8; w.magnet.t = 1; return true; });
    check(hasMag, 'world has a magnet state');
    await p.evaluate(() => POM.debug.setSpeed(1)); await p.waitForTimeout(400);
    await p.screenshot({ path: path.join(OUT, '05_magnet_on.png') });
    if (!turnShot) {   // a page turn at normal speed for the screenshot
      await p.evaluate(() => POM.debug.gotoLevel(POM.debug.world.level + 1)); await p.waitForTimeout(700);
      await p.screenshot({ path: path.join(OUT, '05_pageturn.png') });
    }
    await p.evaluate(() => POM.debug.setSpeed(8));
    check(st.errs.length === 0, 'no frame errors', st.errs.slice(0, 2).join(' | '));
    // force game over quickly
    await p.evaluate(() => { POM.debug.setBot(false); const w = POM.debug.world; w.hearts = 1; w.invulnT = 0; const c = w.tumbles[0]; if (c) { c.state = 'chase'; c.x = w.dango.x + 4; c.y = w.dango.y; } });
    await p.waitForFunction(() => POM.debug.mode === 'over', null, { timeout: 15000 }).catch(() => {});
    await p.waitForTimeout(600);
    await p.screenshot({ path: path.join(OUT, '06_over.png') });
    check(await p.isVisible('#scrOver'), 'game over screen');
    // phone sizes
    for (const [w, h, n] of [[844, 390, 'iphone_land'], [1024, 768, 'ipad'], [390, 844, 'iphone_port']]) {
      const q = await b.newPage({ viewport: { width: w, height: h }, hasTouch: true, isMobile: true, deviceScaleFactor: 2 });
      q.on('pageerror', e => errors.push(n + ': ' + e));
      await q.goto(base + '?autostart=1&bot=1&speed=4&mute=1&seed=5');
      await q.waitForTimeout(4500);
      await q.screenshot({ path: path.join(OUT, '07_' + n + '.png') });
      await q.close();
    }
  } catch (e) { check(false, 'exception', String(e)); }
  check(errors.length === 0, 'zero console errors', errors.slice(0, 5).join(' | '));
  await b.close(); server.close();
  console.log(fails ? `SMOKE FAILED (${fails})` : 'SMOKE PASSED');
  process.exit(fails ? 1 : 0);
});
