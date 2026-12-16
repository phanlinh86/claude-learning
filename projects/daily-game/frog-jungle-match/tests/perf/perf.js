// Performance harness for Mango's Firefly Match (dragon-cloud-match).
// Usage: node tests/perf/perf.js [--root <game dir>] [--out <json>] [--only load,frames,shield,portrait,resize,profile,judder,memory]
//                                 [--quick] [--cfg "<name>|<name>"] [--flush] [--noadapt]
//   Serves the game with `python3 -m http.server` on a free port, drives it with headless Chromium (Playwright):
//   - load:     waterfall (every SVG + bytes), time to title, decode + raster cost of the art at the sizes drawn
//   - frames:   rAF interval and the game's own simulate+draw work, p50/p95/p99 per season, bot playing,
//               720p/1080p/1440p/4K at 1x, 4x CDP CPU throttle (phone proxy), iPhone 844x390@3, iPad 1180x820@2
//   - shield:   the shield bubble cycle (up → spring → wobble → pop) — SVG rasterizations INSIDE frames per key
//   - portrait: tall screens (iPhone 390x844@3, iPad 820x1180@2) where the cloud-floor band is drawn each frame
//   - resize:   hitches on window resize and orientation change (desktop + iPhone metrics)
//   - profile:  CDP CPU profile (4x throttle) — top self-time functions per viewport
//   - judder:   non-interpolated springs: drawn value vs the interpolated value at 60/120 Hz with rAF jitter
//   - memory:   sprite/layer/plate cache growth + JS heap over a speed-8 autorestart bot run
// Note: headless Chromium rasterizes canvas on the CPU, so absolute numbers are pessimistic vs. a real
// iPhone/iPad GPU; compare runs (before/after a fix) on the same machine.
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const net = require('net'), fs = require('fs'), path = require('path');

const args = process.argv.slice(2);
const opt = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const ROOT = path.resolve(opt('root', path.join(__dirname, '..', '..', 'game')));
const OUT = opt('out', path.join(__dirname, '..', 'out', 'perf', 'perf.json'));
const ONLY = (opt('only', 'load,frames,shield,portrait,resize,profile,judder,memory')).split(',');
const QUICK = args.includes('--quick');
const MEM_SECONDS = +opt('memsec', QUICK ? 40 : 120);
const SEASON_SEC = +opt('seasonsec', QUICK ? 3 : 5);
const FLUSH = args.includes('--flush');   // time the real raster cost inside each frame (A/B comparisons)
fs.mkdirSync(path.dirname(OUT), { recursive: true });

const freePort = () => new Promise(r => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const pct = (a, p) => { if (!a.length) return 0; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p / 100 * s.length))]; };
const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
const stats = a => ({ n: a.length, p50: r2(pct(a, 50)), p95: r2(pct(a, 95)), p99: r2(pct(a, 99)), max: r2(a.length ? Math.max(...a) : 0) });

// Injected before the game boots: wraps Game.frame and counts synchronous rasterizations inside frames (per key).
const INSTRUMENT = () => {
  window.__perf = { rec: false, frames: [], rasters: 0, layers: 0, inFrame: false, rk: {}, rkIdle: {}, frameKeys: [] };
  const P = window.__perf;
  const hook = () => {
    const G = window.MFM && MFM.Game, A = window.MFM && MFM.Assets, R = window.MFM && MFM.Renderer;
    if (!G || !A || !R || !G.frame || G.__wrapped) return false;
    G.__wrapped = true;
    const orig = G.frame;
    if (/[?&]perfflush=1/.test(location.search)) {
      const od = R.prototype.draw;
      R.prototype.draw = function (m) { od.call(this, m); try { this.g.getImageData(0, 0, 1, 1); } catch (e) { /* ignore */ } };
    }
    let lastTs = 0;
    G.frame = function (ts) {
      const t0 = performance.now();
      const r0 = P.rasters, l0 = P.layers;
      P.inFrame = true; P.frameKeys = [];
      try { orig.call(this, ts); } finally { P.inFrame = false; }
      const work = performance.now() - t0;
      if (P.rec) {
        const w = this.world;
        P.frames.push({ ts, iv: lastTs ? ts - lastTs : 0, work, ras: P.rasters - r0, lay: P.layers - l0, keys: P.frameKeys.length ? P.frameKeys : null,
          season: w ? w.season : -1, k: this.renderer.vis.k, px: this.renderer.px, mark: P.pending || null, shield: w ? +(w.shieldScale || 0).toFixed(3) : 0 });
        P.pending = null;
      }
      lastTs = ts;
    };
    const oras = A._raster;
    A._raster = function (key, w, h) {
      if (P.inFrame) { P.rasters++; P.rk[key] = (P.rk[key] || 0) + 1; P.frameKeys.push(key + '@' + (Math.round(w * 4) / 4)); }
      else P.rkIdle[key] = (P.rkIdle[key] || 0) + 1;
      return oras.apply(this, arguments);
    };
    const olay = R.prototype._layer;
    R.prototype._layer = function (key, w, h) {
      const ck = key + '@' + this.px.toFixed(4), had = !!this._bgCache[ck];
      const r = olay.apply(this, arguments);
      if (!had && this._bgCache[ck] && P.inFrame) P.layers++;   // a layer BUILT inside a frame (a stand-in return is not)
      return r;
    };
    return true;
  };
  P.long = [];
  try { new PerformanceObserver(l => { for (const e of l.getEntries()) P.long.push([e.startTime, e.duration]); }).observe({ type: 'longtask', buffered: true }); } catch (e) { /* unsupported */ }
  const iv = setInterval(() => { if (hook()) clearInterval(iv); }, 0);
  document.addEventListener('DOMContentLoaded', hook);
};

async function withServer(fn) {
  const port = await freePort();
  const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '--directory', ROOT], { stdio: 'ignore' });
  for (let i = 0; i < 50; i++) {
    const ok = await new Promise(r => { const s = net.connect(port, '127.0.0.1', () => { s.end(); r(true); }); s.on('error', () => r(false)); });
    if (ok) break; await sleep(100);
  }
  try { return await fn('http://127.0.0.1:' + port + '/'); } finally { srv.kill(); }
}

const MOBILE = (dpr) => ({ deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
async function newPage(b, vp, extra) {
  const ctx = await b.newContext(Object.assign({ viewport: vp }, extra || {}));
  await ctx.addInitScript(INSTRUMENT);
  const p = await ctx.newPage();
  const errors = [];
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  const cdp = await ctx.newCDPSession(p);
  return { ctx, p, cdp, errors };
}

const frameSummary = fr => {
  const iv = fr.map(f => f.iv).filter(v => v > 0), wk = fr.map(f => f.work);
  const keys = {};
  fr.forEach(f => (f.keys || []).forEach(k => { const n = k.split('@')[0]; keys[n] = (keys[n] || 0) + 1; }));
  return { raf: stats(iv), work: stats(wk), fps: r1(iv.length / (iv.reduce((a, b) => a + b, 0) / 1000 || 1)),
    over33: iv.filter(v => v > 33.4).length, over50: iv.filter(v => v > 50).length,
    rasters: fr.reduce((a, f) => a + f.ras, 0), layers: fr.reduce((a, f) => a + f.lay, 0), rasterKeys: keys };
};

async function startPlaying(p, base, q) {
  await p.goto(base + '?bot=1&skill=0.8&mute=1&autostart=1&seed=7' + (q || '') + (FLUSH ? '&perfflush=1' : '') + (args.includes('--noadapt') ? '&adaptive=0' : ''));
  await p.waitForFunction(() => window.MFM && MFM.debug && MFM.debug.mode === 'playing' && MFM.Game.__wrapped, null, { timeout: 20000 });
  await p.waitForFunction(() => MFM.Assets.restDone, null, { timeout: 15000 });
}

async function testLoad(b, base) {
  const { ctx, p, cdp, errors } = await newPage(b, { width: 1280, height: 720 });
  await cdp.send('Network.enable');
  const reqs = {};
  cdp.on('Network.responseReceived', e => { reqs[e.requestId] = Object.assign(reqs[e.requestId] || {}, { url: e.response.url, type: e.type, t0: e.response.timing ? e.response.timing.requestTime : 0 }); });
  cdp.on('Network.loadingFinished', e => { if (reqs[e.requestId]) { reqs[e.requestId].bytes = e.encodedDataLength; reqs[e.requestId].tEnd = e.timestamp; } });
  const t0 = Date.now();
  await p.goto(base + '?mute=1&seed=7');
  await p.waitForFunction(() => window.MFM && MFM.debug && MFM.debug.mode === 'title' && window.__perf, null, { timeout: 15000 });
  const tTitle = Date.now() - t0;
  // first frame drawn = first Game.frame call after boot
  const nav = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; const fp = performance.getEntriesByType('paint'); return { dcl: Math.round(n.domContentLoadedEventEnd), load: Math.round(n.loadEventEnd), paints: fp.map(x => [x.name, Math.round(x.startTime)]), titleAt: Math.round(performance.now()) }; });
  await p.waitForFunction(() => MFM.Assets.restDone, null, { timeout: 15000 });
  await sleep(600);
  const list = Object.values(reqs).filter(r => r.bytes != null).map(r => ({ url: r.url.replace(base, ''), bytes: r.bytes, ms: r.tEnd && r.t0 ? Math.round((r.tEnd - r.t0) * 1000) : null }));
  list.sort((a, b2) => b2.bytes - a.bytes);
  const svgs = list.filter(r => /\.svg/.test(r.url));
  // decode + raster cost of the art at the sizes it is drawn (sprites at px ≈ 1.33 @720p, 3 on a phone)
  const svg = await p.evaluate(async () => {
    const out = [];
    const T = [
      ['outside_spring', 960, 540], ['outside_autumn', 960, 540], ['room_wall', 1200, 540],
      ['shield', 104, 104], ['shield', 124.8, 124.8], ['shield', 46, 46], ['egg_hexagon', 70, 70], ['egg_star', 70, 70], ['egg_star', 32, 32],
      ['dragon_0', 84, 77], ['dragon_happy', 30, 27.5], ['puffle_idle', 128, 176], ['card_emblem', 70, 70], ['p_bubble', 36, 36]];
    for (const [k, lw, lh] of T) {
      const src = MFM.Assets.files[k] + '?nocache=' + Math.random();
      const img = new Image(); img.src = src;
      const t0 = performance.now(); await img.decode(); const dec = performance.now() - t0;
      const res = {};
      for (const sc of [1.333, 3]) {
        const W = Math.ceil(lw * sc), H = Math.ceil(lh * sc), m = [];
        for (let i = 0; i < 5; i++) {   // a NEW canvas each time = what a new sprite-cache key costs
          const c = document.createElement('canvas'); c.width = W + (i & 1); c.height = H + (i & 1); const g = c.getContext('2d');
          const t1 = performance.now(); g.drawImage(img, 0, 0, c.width, c.height); g.getImageData(0, 0, 1, 1); m.push(performance.now() - t1);
        }
        m.sort((a, b) => a - b);
        res['x' + sc] = { size: W + 'x' + H, firstMs: Math.round(m[m.length - 1] * 100) / 100, medMs: Math.round(m[2] * 100) / 100 };
      }
      out.push({ key: k, at: lw + 'x' + lh, decodeMs: Math.round(dec * 10) / 10, raster: res });
    }
    return out;
  });
  await ctx.close();
  return { timeToTitleMs: tTitle, nav, totalBytes: list.reduce((a, r) => a + r.bytes, 0), requests: list.length,
    svgCount: svgs.length, svgBytes: svgs.reduce((a, r) => a + r.bytes, 0), largest: list.slice(0, 12), svg, errors };
}

async function testFrames(b, base, cfg) {
  const { ctx, p, cdp, errors } = await newPage(b, cfg.vp, cfg.ctx);
  await startPlaying(p, base, cfg.q);
  await p.evaluate(() => { __perf.long = []; });
  await sleep(1500);
  if (cfg.throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.throttle });
  await sleep(1000);
  const res = { name: cfg.name, vp: cfg.vp, throttle: cfg.throttle, seasons: [] };
  for (let s = 0; s < 4; s++) {
    await p.evaluate(s2 => { __perf.frames = []; __perf.long = []; __perf.rec = true; __perf.pending = 'goto'; MFM.debug.gotoLevel(s2); }, s);
    await sleep(SEASON_SEC * 1000);
    const fr = await p.evaluate(() => { __perf.rec = false; return __perf.frames; });
    const lt = await p.evaluate(() => { const l = __perf.long; __perf.long = []; return l; });
    const tStart = fr.length ? fr[0].ts : 0;
    const trans = fr.filter(f => f.ts - tStart < 1600), steady = fr.filter(f => f.ts - tStart >= 1600);
    const ltT = lt.filter(e => e[0] >= tStart && e[0] < tStart + 1600), ltS = lt.filter(e => e[0] >= tStart + 1600);
    const ltSum = a => ({ n: a.length, ms: Math.round(a.reduce((x, e) => x + e[1], 0)), max: Math.round(Math.max(0, ...a.map(e => e[1]))) });
    res.seasons.push({ season: s, all: frameSummary(fr), steady: frameSummary(steady), transition: frameSummary(trans), px: r2(fr.length ? fr[fr.length - 1].px : 0), longTasks: { transition: ltSum(ltT), steady: ltSum(ltS) } });
  }
  res.canvas = await p.evaluate(() => [MFM.Game.renderer.c.width, MFM.Game.renderer.c.height, +MFM.Game.renderer.px.toFixed(3), MFM.Game.renderer.maxPx]);
  res.inFrameRasterKeys = await p.evaluate(() => __perf.rk);
  res.errors = errors;
  await ctx.close();
  return res;
}

// The shield cycle: force it up (spring 0 → 1.16 → 1), fly around (Sora shrinks to 0.8 over the board), pop it.
async function testShield(b, base, cfg) {
  const { ctx, p, cdp, errors } = await newPage(b, cfg.vp, cfg.ctx);
  await startPlaying(p, base);
  await sleep(2500);   // let start-up warm-ups finish
  if (cfg.throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cfg.throttle });
  await sleep(800);
  const c0 = await p.evaluate(() => ({ cache: MFM.Assets._cache.size, shieldKeys: [...MFM.Assets._cache.keys()].filter(k => k.startsWith('shield|')).length }));
  await p.evaluate(() => { __perf.rk = {}; __perf.frames = []; __perf.rec = true; });
  const cycles = [];
  for (let i = 0; i < 4; i++) {
    await p.evaluate(() => { __perf.pending = 'up'; MFM.Game.world._shieldOn(true); MFM.Game.renderer.onEvents([{ type: 'shieldUp', x: 120, y: 200 }]); });
    await sleep(1600);
    await p.evaluate(() => { __perf.pending = 'pop'; const w = MFM.Game.world; w._shieldOn(false); MFM.Game.renderer.onEvents([{ type: 'shieldBlock', x: w.sora.x, y: w.sora.y }]); });
    await sleep(900);
  }
  const fr = await p.evaluate(() => { __perf.rec = false; return __perf.frames; });
  const c1 = await p.evaluate(() => ({ cache: MFM.Assets._cache.size, shieldKeys: [...MFM.Assets._cache.keys()].filter(k => k.startsWith('shield|')).length, rk: __perf.rk }));
  const withShield = fr.filter(f => f.shield > 0.01), without = fr.filter(f => !(f.shield > 0.01));
  await ctx.close();
  return { name: cfg.name, throttle: cfg.throttle, cacheBefore: c0, cacheAfter: { cache: c1.cache, shieldKeys: c1.shieldKeys }, inFrameRasters: c1.rk,
    shieldFrames: frameSummary(withShield), otherFrames: frameSummary(without), errors };
}

async function testResize(b, base) {
  const out = [];
  const runs = [
    { name: 'desktop', vp: { width: 1280, height: 720 }, steps: [[1920, 1080, 'grow to 1920x1080'], [1080, 1920, 'rotate to portrait 1080x1920'], [1920, 1080, 'rotate back to landscape'], [1280, 720, 'shrink to 1280x720']] },
    { name: 'iPhone', vp: { width: 844, height: 390 }, ctx: MOBILE(3), steps: [[390, 844, 'iPhone to portrait'], [844, 390, 'iPhone back to landscape']] }
  ];
  for (const run of runs) for (const thr of [1, 4]) {
    const { ctx, p, cdp } = await newPage(b, run.vp, run.ctx);
    await startPlaying(p, base); await sleep(1500);
    if (thr > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: thr });
    await sleep(800);
    for (const [w, h, label] of run.steps) {
      await p.evaluate(() => { __perf.frames = []; __perf.long = []; __perf.rec = true; });
      await p.setViewportSize({ width: w, height: h });
      await sleep(1800);
      const fr = await p.evaluate(() => { __perf.rec = false; return __perf.frames; });
      const lt = await p.evaluate(() => __perf.long);
      const iv = fr.map(f => f.iv).filter(Boolean);
      const worst = fr.slice().sort((a, b2) => b2.iv - a.iv)[0] || {};
      out.push({ device: run.name, throttle: thr, label, maxIntervalMs: r1(Math.max(0, ...iv)), maxWorkMs: r1(Math.max(0, ...fr.map(f => f.work))), over33: iv.filter(v => v > 33.4).length,
        rasters: fr.reduce((a, f) => a + f.ras, 0), layers: fr.reduce((a, f) => a + f.lay, 0), longTaskMaxMs: Math.round(Math.max(0, ...lt.map(e => e[1]))), worstFrame: { iv: r1(worst.iv || 0), work: r1(worst.work || 0), ras: worst.ras, lay: worst.lay } });
    }
    await ctx.close();
  }
  return out;
}

async function testProfile(b, base, cfg) {
  const { ctx, p, cdp } = await newPage(b, cfg.vp, cfg.ctx);
  await startPlaying(p, base); await sleep(2000);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  await sleep(1000);
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 });
  await p.evaluate(() => { __perf.frames = []; __perf.rec = true; MFM.Game.world._shieldOn(true); });
  await cdp.send('Profiler.start');
  await sleep(6000);
  const { profile } = await cdp.send('Profiler.stop');
  const fr = await p.evaluate(() => { __perf.rec = false; return __perf.frames; });
  // self time per function
  const byId = new Map(profile.nodes.map(n => [n.id, n]));
  const self = new Map();
  const dts = profile.timeDeltas; let total = 0;
  profile.samples.forEach((id, i) => { const n = byId.get(id); const cf = n.callFrame; const key = (cf.functionName || '(anon)') + ' ' + (cf.url ? cf.url.replace(/^.*\/js\//, '') + ':' + (cf.lineNumber + 1) : ''); const dt = (dts[i] || 0) / 1000; self.set(key, (self.get(key) || 0) + dt); total += dt; });
  const top = [...self.entries()].sort((a, b2) => b2[1] - a[1]).slice(0, 14).map(([k, v]) => ({ fn: k.trim(), ms: Math.round(v), pct: r1(v / total * 100) }));
  const iv = fr.map(f => f.iv).filter(Boolean);
  const canvas = await p.evaluate(() => [MFM.Game.renderer.c.width, MFM.Game.renderer.c.height, +MFM.Game.renderer.px.toFixed(3)]);
  await ctx.close();
  return { name: cfg.name, canvas, totalMs: Math.round(total), raf: stats(iv), work: stats(fr.map(f => f.work)), top };
}

// Judder: springs / flips / wing hover that are NOT interpolated with w.alpha. Drive a real World with a jittery
// display cadence (main.js sub-calls, World fixed 1/120 s steps + accumulator) and compare the smoothness of what
// is drawn: raw state vs prev + (cur − prev)·alpha. Metric = |second difference| of the drawn value per frame (px),
// i.e. how far a frame lands from the midpoint of its neighbours. Real acceleration contributes equally to both.
async function testJudder(b, base) {
  const { ctx, p } = await newPage(b, { width: 1280, height: 720 });
  await p.goto(base + '?mute=1&seed=7');
  await p.waitForFunction(() => window.MFM && MFM.debug && MFM.debug.mode === 'title', null, { timeout: 15000 });
  const r = await p.evaluate(() => {
    const out = {};
    for (const hz of [60, 120]) {
      const w = new MFM.World({ seed: 3, difficulty: 'easy', level: 0 }), bot = new MFM.Bot(w, { skill: 0.8, seed: 11 });
      let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
      const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-9)) * Math.cos(6.2832 * rnd());
      const snap = () => ({ shield: 104 * (w.shieldScale || 0), wob: w.shieldWob || 0, squash: 128 * ((w.puffle && w.puffle.squash) || 0), hover: -3 * Math.cos(w.sora.wingPh || 0), flip: w.cards.map(c => 110 * Math.abs(Math.cos(Math.PI * (c.flip || 0)))), soraX: w.sora.x });
      const rawS = [], intS = [], per = 1 / hz;
      for (let i = 0; i < hz * 90; i++) {
        if (i % (hz * 6) === 10) w._shieldOn(true);
        if (i % (hz * 6) === hz * 4) w._shieldOn(false);
        const dt = Math.max(0.001, per + gauss() * 0.0007);      // ±0.7 ms rAF jitter (real devices)
        const n = Math.max(1, Math.ceil(dt / (1 / 60))), h = dt / n;
        let last = null;
        const ost = w._step; w._step = function (d) { last = snap(); return ost.call(this, d); };
        for (let j = 0; j < n; j++) { bot.step(h); w.update(h); w.drainEvents(); }
        w._step = ost;
        const cur = snap(), a = w.alpha, prev = last || (intS.length ? rawS[rawS.length - 1] : cur);   // no step this frame: prev = cur
        const L = (x0, x1) => x0 + (x1 - x0) * a;
        const it = {}; for (const k in cur) it[k] = Array.isArray(cur[k]) ? cur[k].map((v, j) => L(prev[k][j] != null ? prev[k][j] : v, v)) : L(prev[k], cur[k]);
        if (!last && intS.length) { /* keep prev of the last real step */ for (const k in cur) it[k] = Array.isArray(cur[k]) ? cur[k].map((v, j) => L(w.__pp ? w.__pp[k][j] : v, v)) : L(w.__pp ? w.__pp[k] : cur[k], cur[k]); }
        if (last) w.__pp = last;
        rawS.push(cur); intS.push(it);
      }
      const d2 = (S, k) => { const o = []; for (let i = 1; i < S.length - 1; i++) { const A = S[i - 1][k], B = S[i][k], C = S[i + 1][k];
        if (Array.isArray(B)) { for (let j = 0; j < B.length; j++) if (A[j] != null && C[j] != null && (A[j] !== B[j] || B[j] !== C[j])) o.push(Math.abs(B[j] - (A[j] + C[j]) / 2)); }
        else if (A !== B || B !== C) o.push(Math.abs(B - (A + C) / 2)); } return o; };
      const P = (arr, q) => { const s = arr.slice().sort((x, y) => x - y); return s.length ? Math.round(s[Math.min(s.length - 1, Math.floor(q * s.length))] * 100) / 100 : 0; };
      out[hz + 'Hz'] = {};
      for (const k of ['shield', 'wob', 'squash', 'hover', 'flip', 'soraX']) {
        const ra = d2(rawS, k), ia = d2(intS, k);
        out[hz + 'Hz'][k] = { raw_p95: P(ra, 0.95), raw_p99: P(ra, 0.99), interp_p95: P(ia, 0.95), interp_p99: P(ia, 0.99) };
      }
    }
    return out;
  });
  await ctx.close();
  return r;
}

async function testMemory(b, base) {
  const { ctx, p, cdp, errors } = await newPage(b, { width: 1280, height: 720 });
  await cdp.send('Performance.enable');
  await p.goto(base + '?bot=1&skill=0.8&mute=1&autostart=1&autorestart=1&speed=8&seed=7');
  await p.waitForFunction(() => window.MFM && MFM.debug && MFM.debug.mode === 'playing' && MFM.Game.__wrapped, null, { timeout: 20000 });
  await p.waitForFunction(() => MFM.Assets.restDone); await sleep(1000);
  const samples = [];
  const sample = async t => {
    await cdp.send('HeapProfiler.collectGarbage').catch(() => {});
    const m = (await cdp.send('Performance.getMetrics')).metrics.reduce((o, x) => (o[x.name] = x.value, o), {});
    const s = await p.evaluate(() => {
      const A = MFM.Assets, R = MFM.Game.renderer, w = MFM.Game.world;
      let spriteBytes = 0, shieldKeys = 0; for (const [k, c] of A._cache) { spriteBytes += c.width * c.height * 4; if (k.startsWith('shield|')) shieldKeys++; }
      let bgBytes = 0; for (const k in R._bgCache) bgBytes += R._bgCache[k].width * R._bgCache[k].height * 4;
      let plateBytes = 0; const pk = Object.keys(R._plates); for (const k of pk) plateBytes += R._plates[k].width * R._plates[k].height * 4;
      return { sprites: A._cache.size, shieldKeys, spriteMB: +(spriteBytes / 1048576).toFixed(2), bgLayers: Object.keys(R._bgCache).length, bgMB: +(bgBytes / 1048576).toFixed(2),
        plates: pk.length, plateMB: +(plateBytes / 1048576).toFixed(2), particles: MFM.Game.weather.particles.length,
        games: MFM.Game.stats.games, level: w.level, shields: (w.stats && w.stats.shields) || 0, inFrameRasters: __perf.rasters, errors: MFM.Game.stats.errors.length };
    });
    samples.push(Object.assign({ t, heapMB: +(m.JSHeapUsedSize / 1048576).toFixed(2) }, s));
  };
  const t0 = Date.now();
  await sample(0);
  while ((Date.now() - t0) / 1000 < MEM_SECONDS) { await sleep(Math.min(20000, MEM_SECONDS * 1000 / 6)); await sample(Math.round((Date.now() - t0) / 1000)); }
  const rk = await p.evaluate(() => __perf.rk);
  await ctx.close();
  return { seconds: MEM_SECONDS, samples, inFrameRasterKeys: rk, errors };
}

const FRAME_CFGS = [
  { name: '1280x720', vp: { width: 1280, height: 720 }, throttle: 1 },
  { name: '1920x1080', vp: { width: 1920, height: 1080 }, throttle: 1 },
  { name: '2560x1440', vp: { width: 2560, height: 1440 }, throttle: 1 },
  { name: '3840x2160', vp: { width: 3840, height: 2160 }, throttle: 1 },
  { name: '1280x720 cpu4x', vp: { width: 1280, height: 720 }, throttle: 4 },
  { name: '1920x1080 cpu4x', vp: { width: 1920, height: 1080 }, throttle: 4 },
  { name: 'iPhone 844x390@3 cpu4x', vp: { width: 844, height: 390 }, throttle: 4, ctx: MOBILE(3) },
  { name: 'iPad 1180x820@2 cpu4x', vp: { width: 1180, height: 820 }, throttle: 4, ctx: MOBILE(2) }
];
const PORTRAIT_CFGS = [
  { name: 'iPhone portrait 390x844@3 cpu4x', vp: { width: 390, height: 844 }, throttle: 4, ctx: MOBILE(3) },
  { name: 'iPad portrait 820x1180@2 cpu4x', vp: { width: 820, height: 1180 }, throttle: 4, ctx: MOBILE(2) }
];
const PROFILE_CFGS = [
  { name: '1280x720', vp: { width: 1280, height: 720 } }, { name: '1920x1080', vp: { width: 1920, height: 1080 } },
  { name: '2560x1440', vp: { width: 2560, height: 1440 } }, { name: '3840x2160', vp: { width: 3840, height: 2160 } },
  { name: 'iPhone 844x390@3', vp: { width: 844, height: 390 }, ctx: MOBILE(3) }
];
const fmtSeason = s => `S${s.season} raf p50/95/99 ${s.steady.raf.p50}/${s.steady.raf.p95}/${s.steady.raf.p99} work ${s.steady.work.p50}/${s.steady.work.p95}/${s.steady.work.p99} | trans max ${s.transition.raf.max} ras ${s.transition.rasters}/${s.steady.rasters} LT ${s.longTasks.transition.max}/${s.longTasks.steady.max}`;

(async () => {
  const result = { root: ROOT, date: new Date().toISOString() };
  const pick = opt('cfg', null), want = c => !pick || pick.split('|').includes(c.name);
  await withServer(async base => {
    const b = await chromium.launch();
    try {
      if (ONLY.includes('load')) { result.load = await testLoad(b, base); console.log('load', JSON.stringify({ tt: result.load.timeToTitleMs, nav: result.load.nav, bytes: result.load.totalBytes, svg: result.load.svgCount + '/' + result.load.svgBytes })); result.load.svg.forEach(s => console.log('  svg', JSON.stringify(s))); }
      if (ONLY.includes('frames')) {
        result.frames = [];
        for (const c of FRAME_CFGS) {
          if (!want(c)) continue;
          if (QUICK && !/^(1280x720|1280x720 cpu4x|iPhone.*)$/.test(c.name)) continue;
          const r = await testFrames(b, base, c); result.frames.push(r);
          console.log(c.name, 'canvas', r.canvas.join('x'), '\n   ' + r.seasons.map(fmtSeason).join('\n   '), '\n   in-frame rasters', JSON.stringify(r.inFrameRasterKeys));
        }
      }
      if (ONLY.includes('shield')) {
        result.shield = [];
        for (const c of [FRAME_CFGS[0], FRAME_CFGS[4], FRAME_CFGS[6]]) { const r = await testShield(b, base, c); result.shield.push(r); console.log('shield', c.name, JSON.stringify({ before: r.cacheBefore, after: r.cacheAfter, rk: r.inFrameRasters, sh: r.shieldFrames.raf, shWork: r.shieldFrames.work, shRas: r.shieldFrames.rasters, other: r.otherFrames.raf })); }
      }
      if (ONLY.includes('portrait')) {
        result.portrait = [];
        for (const c of PORTRAIT_CFGS) { if (!want(c)) continue; const r = await testFrames(b, base, c); result.portrait.push(r); console.log(c.name, 'canvas', r.canvas.join('x'), '\n   ' + r.seasons.map(fmtSeason).join('\n   ')); }
      }
      if (ONLY.includes('resize')) { result.resize = await testResize(b, base); result.resize.forEach(r => console.log('resize', JSON.stringify(r))); }
      if (ONLY.includes('profile')) {
        result.profile = [];
        for (const c of PROFILE_CFGS) { if (!want(c)) continue; const r = await testProfile(b, base, c); result.profile.push(r); console.log('profile', c.name, r.canvas.join('x'), 'raf', JSON.stringify(r.raf), 'work', JSON.stringify(r.work)); r.top.slice(0, 8).forEach(t => console.log('   ', t.pct + '%', t.ms + 'ms', t.fn)); }
      }
      if (ONLY.includes('judder')) { result.judder = await testJudder(b, base); console.log('judder', JSON.stringify(result.judder)); }
      if (ONLY.includes('memory')) { result.memory = await testMemory(b, base); result.memory.samples.forEach(s => console.log('mem', JSON.stringify(s))); console.log('mem in-frame rasters', JSON.stringify(result.memory.inFrameRasterKeys)); }
    } finally { await b.close(); }
  });
  fs.writeFileSync(OUT, JSON.stringify(result, null, 1));
  console.log('wrote', OUT);
})().catch(e => { console.error(e); process.exit(1); });
