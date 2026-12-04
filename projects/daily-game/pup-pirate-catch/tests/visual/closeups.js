// High-resolution close-ups (1280×720 at DPR 3) of Rivet's frames, the basket, the ship aim/fire frames, coins and X marks.
// Output: tests/out/visual/close_*.png     Run: node tests/visual/closeups.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(process.env.GAME_DIR || path.join(__dirname, '../../game'), 'index.html');   // GAME_DIR: test a patched copy
const OUT = path.resolve(__dirname, '../out/visual' + (process.env.OUT_SUFFIX || ''));
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 3 });
  const p = await ctx.newPage();
  await p.goto(GAME + '?mute=1&seed=7&autostart=1&adaptive=0');
  await p.waitForFunction(() => window.RT && RT.debug && RT.debug.mode === 'playing', null, { timeout: 15000 });
  await sleep(2600);
  await p.evaluate(() => {
    const G = RT.Game;
    window.QA = {
      advance(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } },
      place(kind, x, y, extra) { const w = G.world, it = w._newItem(kind, x); Object.assign(it, { x, _px: x, _bx: x, y, _py: y, vx: 0, vy: 0, state: 'fall', t: 0, alpha: 1, mark: x, markA: 0, _g: 0, _k: 0, _kx: 0, _predT: 1e9 }, extra || {}); w.items.push(it); return it; },
      mark(kind, x) { const w = G.world, it = w._newItem(kind, x); it.t = 0.3; it._peek = 1e9; it.markA = 1; it.mark = x; w.items.push(it); return it; }
    };
    RT.debug.setSpeed(0); const w = G.world; w._nextDrop = 1e9; w._windNext = 1e9; w.items.length = 0; G.renderer.banner = null; G.renderer.texts.length = 0;
    w.setTarget(480); QA.advance(2.5);
  });
  const raf = () => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  const k = 1280 / 960;
  const clip = (x, y, w, h) => ({ x: x * k, y: y * k, width: w * k, height: h * k });
  const S = await p.evaluate(() => { const s = RT.Game.world.snail; return { x: s.x, y: s.y, rimX: s.rimX, rimY: s.rimY }; });
  console.log('rivet', S);
  // Rivet frames (freeze render time-dependent bob is small)
  for (const fr of ['idle', 'happy', 'zap', 'jet']) {
    await p.evaluate(f => { const s = RT.Game.world.snail; s.frame = f; s.invuln = 0; s.squash = 0; s.tilt = 0; s.hop = f === 'jet' ? 0 : 0; }, fr);
    await raf();
    await p.screenshot({ path: path.join(OUT, `close_rivet_${fr}.png`), clip: clip(S.x - 90, S.y - 110, 180, 170) });
  }
  // coin in the basket: place a caught item
  await p.evaluate(() => { const w = RT.Game.world, s = w.snail; s.frame = 'happy'; const it = QA.place('star', s.rimX, s.rimY, { state: 'caught', t: 0.05, _off: 0, color: 1 }); });
  await raf();
  await p.screenshot({ path: path.join(OUT, 'close_basket_coin.png'), clip: clip(S.x - 90, S.y - 110, 180, 170) });
  // facing left
  await p.evaluate(() => { const w = RT.Game.world; w.items.length = 0; w.snail.face = -1; w.snail.frame = 'idle'; });
  await raf();
  await p.screenshot({ path: path.join(OUT, 'close_rivet_left.png'), clip: clip(S.x - 90, S.y - 110, 180, 170) });
  // ship: normal + aim glow + fire frame
  const SH = await p.evaluate(() => { const s = RT.Game.world.ship; return { x: s.x, y: s.y }; });
  await raf();
  await p.screenshot({ path: path.join(OUT, 'close_ship.png'), clip: clip(SH.x - 140, SH.y - 150, 280, 190) });
  await p.evaluate(() => { const s = RT.Game.world.ship; s.aim = 0.9; });
  await raf();
  await p.screenshot({ path: path.join(OUT, 'close_ship_aim.png'), clip: clip(SH.x - 140, SH.y - 150, 280, 190) });
  // coins / gold / coconut lineup on sea, sky and sand + X marks
  await p.evaluate(() => {
    const w = RT.Game.world; w.ship.aim = 0; w.snail.face = 1;
    QA.place('star', 120, 160, { color: 0 }); QA.place('star', 170, 160, { color: 1 }); QA.place('star', 220, 160, { color: 2 }); QA.place('gold', 290, 160); QA.place('puff', 360, 160);
    QA.place('star', 120, 360, { color: 0 }); QA.place('star', 170, 360, { color: 1 }); QA.place('star', 220, 360, { color: 2 }); QA.place('gold', 290, 360); QA.place('puff', 360, 360);
    QA.mark('star', 140); QA.mark('gold', 240); QA.mark('puff', 340);
    QA.place('star', 680, 474, { color: 1, state: 'ground', _rest: true, t: 0.1 }); QA.place('puff', 760, 474, { state: 'ground', _rest: true, vx: 0 });
  });
  await raf();
  await p.screenshot({ path: path.join(OUT, 'close_items.png'), clip: clip(80, 120, 340, 380) });
  await p.screenshot({ path: path.join(OUT, 'close_sand_items.png'), clip: clip(620, 400, 200, 110) });
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
