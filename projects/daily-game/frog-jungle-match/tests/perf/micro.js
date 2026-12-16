// Micro-benchmarks for Mango's Firefly Match renderer costs (single page, forced raster, median of N).
// Usage: node tests/perf/micro.js [--root <game dir>] [--throttle 4]
//  1. shield: drawing the bubble while its size animates (a new sprite-cache key = SVG raster each frame)
//     vs one fixed-size sprite scaled by the transform
//  2. scaleBurst: what an adaptive-quality / resize scale change costs the next frame (all character, egg and
//     particle sprites re-rasterized in-frame) — total of the rasters the frames log showed
//  3. bandBottom: the cloud-floor band on a tall (portrait) screen: paths every frame vs a cached plate blit
//  4. benchPlate: building a bench plate in-frame (prewarm used the wrong width) vs blitting it
//  5. hud: the whole HUD per frame
// Viewports: 1280x720 desktop, iPhone landscape 844x390@3, iPhone portrait 390x844@3.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const net = require('net'), path = require('path');
const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ROOT = path.resolve(opt('root', path.join(__dirname, '..', '..', 'game')));
const THR = +opt('throttle', 1);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const freePort = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });

(async () => {
  const port = await freePort();
  const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  await sleep(700);
  const b = await chromium.launch();
  try {
    for (const [name, vp, ex] of [['1280x720', { width: 1280, height: 720 }, {}], ['iPhone 844x390@3', { width: 844, height: 390 }, { deviceScaleFactor: 3, isMobile: true, hasTouch: true }], ['iPhone portrait 390x844@3', { width: 390, height: 844 }, { deviceScaleFactor: 3, isMobile: true, hasTouch: true }]]) {
      const ctx = await b.newContext(Object.assign({ viewport: vp }, ex)); const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
      await p.goto(`http://127.0.0.1:${port}/?mute=1&seed=7&adaptive=0&bot=1&autostart=1`);
      await p.waitForFunction(() => window.MFM && MFM.debug && MFM.debug.mode === 'playing' && MFM.Assets.restDone, null, { timeout: 20000 });
      await sleep(2500);
      await p.evaluate(() => { MFM.Game.mode = 'paused'; });   // freeze the loop: we drive the renderer ourselves
      await sleep(100);
      if (THR > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: THR });
      const r = await p.evaluate(() => {
        const R = MFM.Game.renderer, A = MFM.Assets, main = R.g, W = MFM.Game.world;
        const med = a => { const s = a.slice().sort((x, y) => x - y); return Math.round(s[s.length >> 1] * 100) / 100; };
        const sum = a => Math.round(a.reduce((x, y) => x + y, 0) * 10) / 10;
        const flush = g => g.getImageData(0, 0, 1, 1);
        const out = { px: +R.px.toFixed(3), canvas: R.c.width + 'x' + R.c.height };
        // 1. shield, size animating (spring overshoot 0 → 1.16 → 1, 40 frames) vs fixed sprite + transform
        const anim = [], fixed = [];
        R._logical();
        for (let i = 0; i < 40; i++) {
          const sc = 1 - Math.exp(-i / 6) * Math.cos(i / 3) + i * 1e-3, d = 104 * sc;
          let t = performance.now(); const s = A.sprite('shield', d, d); main.drawImage(s, 400 - d / 2, 270 - d / 2, d, d); flush(main); anim.push(performance.now() - t);
          t = performance.now(); const f = A.sprite('shield', 104, 104); main.save(); main.translate(400, 270); main.scale(sc, sc); main.drawImage(f, -52, -52, 104, 104); main.restore(); flush(main); fixed.push(performance.now() - t);
        }
        out.shield = { animatedSize_med: med(anim), animatedSize_sum40: sum(anim), fixedSprite_med: med(fixed), fixedSprite_sum40: sum(fixed) };
        // 2. a scale change: every sprite the frame needs is rasterized again in that frame
        const need = [['dragon_0', 84, 77], ['dragon_1', 84, 77], ['puffle_idle', 128, 176], ['room_gear', 68, 68], ['room_gear', 88, 88], ['shield', 104, 104], ['shield', 46, 46], ['egg_star', 32, 32], ['dragon_happy', 30, 27.5], ['p_blossom', 30, 30], ['p_steam', 96, 96]];
        const L = W.layout, gs = Math.min(L.cardW, L.cardH) * 0.74;
        A.GEM_KINDS.forEach(k => need.push(['egg_' + k, gs, gs]));
        const old = A.scale; let tt = 0;
        A.scale = old * 0.8;
        for (const [k, w, h] of need) { const t = performance.now(); const c = A._raster(k, w, h, 'mb|' + k + w); flush(c.getContext('2d')); main.drawImage(c, 0, 0); tt += performance.now() - t; }
        flush(main); A.scale = old;
        for (const k of [...A._cache.keys()]) if (k.startsWith('mb|')) A._cache.delete(k);
        out.scaleBurst = { sprites: need.length, totalMs: Math.round(tt * 10) / 10 };
        // 3. bottom band
        const VH = R.VH, bandH = VH - R.oy - 540;
        out.bandBottomH = Math.round(bandH);
        if (bandH > 0.5) {
          const live = [], plate = [];
          for (let i = 0; i < 30; i++) { R._logical(); let t = performance.now(); R._bandBottom(); flush(main); live.push(performance.now() - t); }
          const c = document.createElement('canvas'); c.width = R.c.width; c.height = Math.ceil((bandH + 2) * R.px);
          const g = c.getContext('2d'); g.setTransform(R.px, 0, 0, R.px, Math.round(R.ox * R.px), -540 * R.px);
          const g0 = R.g; R.g = g; R._bandBottom(); R.g = g0; flush(g);
          for (let i = 0; i < 30; i++) { let t = performance.now(); main.setTransform(1, 0, 0, 1, 0, 0); main.drawImage(c, 0, Math.round((R.oy + 540) * R.px)); flush(main); plate.push(performance.now() - t); }
          out.bandBottom = { paths_med: med(live), plate_med: med(plate) };
        }
        // 4. bench plate: built in-frame vs blitted
        const bb = [], bl = [];
        for (let i = 0; i < 8; i++) { R._plates = {}; let t = performance.now(); const pl = R._benchPlate(R.vis.cur, 600 + i); main.setTransform(1, 0, 0, 1, 0, 0); main.drawImage(pl, 10, 10); flush(main); bb.push(performance.now() - t);
          t = performance.now(); main.drawImage(pl, 10, 10); flush(main); bl.push(performance.now() - t); }
        out.benchPlate = { buildInFrame_med: med(bb), blit_med: med(bl) };
        // 5. HUD
        const hud = [];
        for (let i = 0; i < 30; i++) { R._logical(); const t = performance.now(); R._hud(W); flush(main); hud.push(performance.now() - t); }
        out.hud_med = med(hud);
        main.setTransform(1, 0, 0, 1, 0, 0);
        return out;
      });
      console.log(name + ' cpu' + THR, JSON.stringify(r));
      await ctx.close();
    }
  } finally { await b.close(); srv.kill(); }
})().catch(e => { console.error(e); process.exit(1); });
