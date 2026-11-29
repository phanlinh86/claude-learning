// Checks for what is new in Bizzy's Frosty Kitchen (art + particles + shield + flapping bee).
//  1. particles: count per zone over 20 s of bot play (mean / max, by layer and sprite)
//  2. ground SVG rasterization: cost of turning each zone's ground.svg into the cached full-screen layer
//  3. in-frame sprite rasters + sprite-cache keys during steady play, with the shield bubble forced on,
//     and while the bubble grows in (the first 1.2 s after it appears)
// Usage: node tests/perf/frost.js [--root game/] [--out tests/perf/out/frost.json] [--parts-ms 20000]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const { serve, INIT, summary } = require('./lib');
const args = process.argv.slice(2), arg = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ROOT = path.resolve(arg('root', path.join(__dirname, '..', '..', 'game')));
const OUT = arg('out', path.join(__dirname, 'out', 'frost.json'));
const PARTS_MS = +arg('parts-ms', 20000);
const ZONES = ['counter', 'fridge', 'freezer', 'icebox'];
const Q = 'autostart=1&bot=1&mute=1&seed=3&diff=easy&adaptive=0';

const HOOK = `(() => {
  const W = window.__fw = { inFrame: false, n: 0, ms: 0, keys: {} };
  const hook = () => {
    if (!window.BKF || !BKF.Assets || !BKF.Renderer) return setTimeout(hook, 5);
    const As = BKF.Assets, r0 = As._raster;
    As._raster = function (key, w, h, ck) { const t = performance.now(), v = r0.apply(this, arguments);
      if (W.inFrame) { W.n++; W.ms += performance.now() - t; W.keys[ck] = (W.keys[ck] || 0) + 1; } return v; };
    const RP = BKF.Renderer.prototype, d0 = RP.draw;
    RP.draw = function () { W.inFrame = true; try { return d0.apply(this, arguments); } finally { W.inFrame = false; } };
  };
  hook();
})();`;
const ready = p => p.waitForFunction(() => window.BKF && BKF.debug && BKF.debug.mode === 'playing' && BKF.debug.world.phase !== 'intro', null, { timeout: 20000 });

async function page(b, w, h, dpr) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr });
  await ctx.addInitScript(INIT); await ctx.addInitScript(HOOK);
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p);
  return { ctx, p, cdp };
}

async function particles(b, base) {
  const out = [];
  const { ctx, p } = await page(b, 1280, 720, 1);
  for (let z = 0; z < 4; z++) {
    await p.goto(base + '?' + Q + '&level=' + z);
    await ready(p);
    const r = await p.evaluate(ms => new Promise(res => {
      const S = [], bySprite = {}, byLayer = {}; let maxN = 0;
      const id = setInterval(() => {
        const P = BKF.debug.weather.particles; S.push(P.length); maxN = Math.max(maxN, P.length);
        for (const q of P) { bySprite[q.sprite] = Math.max(bySprite[q.sprite] || 0, 0) + 1; byLayer[q.layer] = (byLayer[q.layer] || 0) + 1; }
      }, 100);
      setTimeout(() => { clearInterval(id); const n = S.length;
        for (const k in bySprite) bySprite[k] = +(bySprite[k] / n).toFixed(1);
        for (const k in byLayer) byLayer[k] = +(byLayer[k] / n).toFixed(1);
        res({ samples: n, mean: +(S.reduce((a, x) => a + x, 0) / n).toFixed(1), max: maxN, cap: BKF.debug.weather.cap, meanBySprite: bySprite, meanByLayer: byLayer }); }, ms);
    }), PARTS_MS);
    out.push(Object.assign({ zone: ZONES[z] }, r));
    console.log('particles', ZONES[z].padEnd(8), 'mean', r.mean, 'max', r.max, '/', r.cap, JSON.stringify(r.meanBySprite));
  }
  await ctx.close();
  return out;
}

// Rasterize each ground.svg into a fresh layer canvas (forced with a 1-px readback), 3 times, at a given throttle.
async function groundRaster(b, base) {
  const out = [];
  for (const [w, h, dpr, thr] of [[1280, 720, 1, 1], [1920, 1080, 1, 1], [1280, 720, 1, 4], [1920, 1080, 1, 4], [1180, 820, 2, 4]]) {
    const { ctx, p, cdp } = await page(b, w, h, dpr);
    await p.goto(base + '?mute=1&seed=7');
    await p.waitForFunction(() => window.BKF && BKF.Assets && BKF.Assets.restDone && BKF.Game && BKF.Game.renderer, null, { timeout: 30000 });
    await p.waitForTimeout(1500);
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr });
    const r = await p.evaluate(() => {
      const R = BKF.Game.renderer, res = { px: +R.px.toFixed(3), layer: R.c.width + 'x' + R.c.height };
      for (const k of ['counter', 'fridge', 'freezer', 'icebox', 'sea']) {
        const key = k === 'sea' ? 'sea' : 'ground_' + k, src = BKF.Assets.img[key], ms = [];
        const lw = k === 'sea' ? 240 : 960, lh = k === 'sea' ? 240 : 540;
        for (let i = 0; i < 3; i++) {
          const c = document.createElement('canvas'); c.width = Math.round(lw * R.px); c.height = Math.round(lh * R.px);
          const t = performance.now(); const g = c.getContext('2d'); g.drawImage(src, 0, 0, c.width, c.height); g.getImageData(0, 0, 1, 1);
          ms.push(+(performance.now() - t).toFixed(1));
        }
        res[k] = ms;
      }
      return res;
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
    out.push(Object.assign({ w, h, dpr, throttle: thr }, r));
    console.log('ground raster', w + 'x' + h + '@' + dpr, 'cpu' + thr + 'x', 'px', r.px, ZONES.concat('sea').map(k => k + ' ' + r[k].join('/')).join('  '));
    await ctx.close();
  }
  return out;
}

async function inFrame(b, base) {
  const out = {};
  const { ctx, p } = await page(b, 1280, 720, 2);
  const reset = () => p.evaluate(() => { Object.assign(__fw, { n: 0, ms: 0, keys: {} }); __perf.frames = []; __perf.flush = true; __perf.rec = true; });
  const take = () => p.evaluate(() => { __perf.rec = false; const k = {}; for (const ck in __fw.keys) { const b = ck.split('|')[0]; k[b] = (k[b] || 0) + __fw.keys[ck]; }
    const cacheShield = [...BKF.Assets._cache.keys()].filter(x => x.startsWith('shield|')).length;
    return { rasters: __fw.n, ms: +__fw.ms.toFixed(1), distinctKeys: Object.keys(__fw.keys).length, byKey: k, cacheSize: BKF.Assets._cache.size, shieldKeysInCache: cacheShield, frames: __perf.frames }; });
  for (const z of [0, 3]) {
    await p.goto(base + '?' + Q + '&level=' + z);
    await ready(p);
    await p.waitForTimeout(2500);
    await reset(); await p.waitForTimeout(6000);
    let r = await take(); r.cb = summary(r.frames); delete r.frames; out[ZONES[z] + '_steady'] = r;
    console.log(ZONES[z], 'steady 6 s: in-frame rasters', r.rasters, '(' + r.ms + ' ms)', JSON.stringify(r.byKey), 'cache', r.cacheSize);
    // shield on: the grow-in (first 1.2 s) and 5 s of the steady wobble
    await reset();
    await p.evaluate(() => { const B = BKF.debug.world.bubble; B.on = true; B.t = 0; });
    await p.waitForTimeout(1300);
    r = await take(); r.cb = summary(r.frames); delete r.frames; out[ZONES[z] + '_shieldGrow'] = r;
    console.log(ZONES[z], 'shield grow 1.3 s: in-frame rasters', r.rasters, '(' + r.ms + ' ms)', JSON.stringify(r.byKey), 'shield keys cached', r.shieldKeysInCache, 'max cb', r.cb.cbMax);
    await reset();
    await p.evaluate(() => { const B = BKF.debug.world.bubble; B.on = true; });   // keep it up (a jelly may pop it)
    await p.waitForTimeout(5000);
    r = await take(); r.cb = summary(r.frames); delete r.frames; out[ZONES[z] + '_shieldSteady'] = r;
    console.log(ZONES[z], 'shield steady 5 s: in-frame rasters', r.rasters, '(' + r.ms + ' ms)', JSON.stringify(r.byKey), 'shield keys cached', r.shieldKeysInCache, 'cache', r.cacheSize);
  }
  // a 4:3 window (letterbox): which sprites still rasterize inside frames after the resize settled?
  {
    const { ctx: c2, p: p2 } = await page(b, 1280, 720, 2);
    await p2.goto(base + '?' + Q); await ready(p2); await p2.waitForTimeout(2500);
    await p2.setViewportSize({ width: 1024, height: 768 }); await p2.waitForTimeout(2000);
    await p2.evaluate(() => { Object.assign(__fw, { n: 0, ms: 0, keys: {} }); __perf.frames = []; __perf.flush = true; __perf.rec = true; });
    await p2.waitForTimeout(8000);
    const r = await p2.evaluate(() => { __perf.rec = false; return { rasters: __fw.n, ms: +__fw.ms.toFixed(1), keys: __fw.keys, bubbleOn: BKF.debug.world.bubble.on }; });
    out.letterbox4x3 = r;
    console.log('4:3 steady 8 s: in-frame rasters', r.rasters, '(' + r.ms + ' ms)', JSON.stringify(r.keys).slice(0, 400));
    await c2.close();
  }
  await ctx.close();
  return out;
}

// The idle prewarm jobs around a zone change: how long each one blocks the main thread (it runs between
// frames, so a long job shows up as a long frame interval even though no frame callback is slow).
async function warmJobs(b, base) {
  const out = [];
  for (const [w, h, dpr, thr] of [[1280, 720, 1, 4], [1920, 1080, 2, 4], [1920, 1080, 2, 1]]) {
    const { ctx, p, cdp } = await page(b, w, h, dpr);
    await p.goto(base + '?' + Q); await ready(p); await p.waitForTimeout(3000);
    await p.evaluate(() => {
      const R = BKF.Game.renderer, A = BKF.Assets; window.__jobs = [];
      const wrapQ = () => { const q = R._warmJobs || []; for (const j of q) if (!j.__w) { const f = j.fn; j.__w = 1; j.fn = () => { const t = performance.now(); f(); __jobs.push([j.id, +(performance.now() - t).toFixed(1)]); }; } };
      const pw = R.prewarm.bind(R); R.prewarm = z => { pw(z); wrapQ(); }; wrapQ();
      const pu = R._pumpWarm.bind(R); R._pumpWarm = () => { wrapQ(); pu(); };   // jobs that re-queue themselves (ground bands)
      const r0 = A._raster; A._raster = function (key, ww, hh) { const t = performance.now(), v = r0.apply(this, arguments); const d = performance.now() - t; if (d > 3) __jobs.push(['sprite ' + key, +d.toFixed(1)]); return v; };
    });
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr });
    const res = [];
    for (const lv of [1, 2, 3, 4]) {
      await p.evaluate(() => { __jobs = []; __perf.frames = []; __perf.flush = true; __perf.rec = true; });
      await p.evaluate(l => BKF.debug.gotoLevel(l), lv);
      await p.waitForTimeout(2500);
      const r = await p.evaluate(() => { __perf.rec = false; return { jobs: __jobs.filter(j => j[1] > 2), frames: __perf.frames }; });
      const s = summary(r.frames);
      res.push({ to: ZONES[lv % 4], jobs: r.jobs, maxIv: s.ivMax, maxCb: s.cbMax, over50iv: r.frames.filter(f => f[1] > 50).length });
      console.log(w + 'x' + h + '@' + dpr, 'cpu' + thr + 'x', '→', ZONES[lv % 4].padEnd(8), 'max iv', s.ivMax, 'max cb', s.cbMax, 'jobs', JSON.stringify(r.jobs));
    }
    out.push({ w, h, dpr, throttle: thr, changes: res });
    await ctx.close();
  }
  return out;
}

(async () => {
  const { server, base } = await serve(ROOT);
  const b = await chromium.launch();
  const res = { root: ROOT, date: new Date().toISOString() };
  const only = arg('only', 'all');
  try {
    if (only === 'all' || only === 'particles') res.particles = await particles(b, base);
    if (only === 'all' || only === 'ground') res.groundRaster = await groundRaster(b, base);
    if (only === 'all' || only === 'inframe') res.inFrame = await inFrame(b, base);
    if (only === 'all' || only === 'warm') res.warmJobs = await warmJobs(b, base);
  } catch (e) { console.error(e); res.error = String(e); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, JSON.stringify(res, null, 1));
  console.log('wrote', OUT);
  await b.close(); server.close();
})();
