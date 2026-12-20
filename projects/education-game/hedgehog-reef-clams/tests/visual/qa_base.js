// Visual QA capture for Suri's Candy Cards (qa.js, built on capture.js's open()/geom()) (report-only: never changes game code).
//   node tests/visual/capture.js [section ...]   sections: screens moods critters talk notch   (default: all)
// Output: tests/out/visual/<section>/*.png + geometry.jsonl (CSS-px rects of leaves / bubble / HUD / Bao + overlap checks).
// The world is frozen by swapping world.update for a no-op (the renderer and main's event handling keep running);
// D.adv(s) steps it by hand, D.sync() copies every _p partner so interpolation never smears a hand-set state.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual');
const mk = d => { fs.mkdirSync(d, { recursive: true }); return d; };
const DEV = {
  iphoneP: { viewport: { width: 393, height: 852 }, dpr: 3 },
  iphoneL: { viewport: { width: 852, height: 393 }, dpr: 3 },
  ipadP: { viewport: { width: 820, height: 1180 }, dpr: 2 },
  ipadL: { viewport: { width: 1180, height: 820 }, dpr: 2 }
};
// emulated safe areas (CSS px): iPhone 15/16 portrait / landscape, iPad Pro 11"
const NOTCH = { P: [47, 0, 34, 0], L: [0, 47, 21, 47], PAD: [24, 0, 20, 0] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
const jl = (f, o) => fs.appendFileSync(f, JSON.stringify(o) + '\n');
const want = process.argv.slice(2);
const on = s => !want.length || want.includes(s);
let srv, browser;

async function open(dev, q, opts = {}) {
  const d = DEV[dev];
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.dpr, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  page.on('pageerror', e => console.log('  pageerror', dev, String(e)));
  page.on('console', m => { if (m.type() === 'error') console.log('  console.error', dev, m.text()); });
  if (opts.notch) {
    // main.js readInsets() reads the computed padding of #safeProbe = var(--sa-*). Override the vars on :root before boot
    // (this DOMContentLoaded listener is registered before main.js's, so it runs first).
    const [t, r, b, l] = NOTCH[opts.notch];
    await page.addInitScript(([t, r, b, l]) => {
      document.addEventListener('DOMContentLoaded', () => {
        const s = document.createElement('style');
        s.textContent = `:root{--sa-t:${t}px !important;--sa-r:${r}px !important;--sa-b:${b}px !important;--sa-l:${l}px !important}`;
        document.head.appendChild(s);
      });
    }, [t, r, b, l]);
  }
  await page.goto(srv.url + '?mute=1&novoice=1&seed=' + (opts.seed || 5) + '&' + q);
  await page.waitForFunction(() => window.SC && SC.debug && SC.debug.mode === 'title', null, { timeout: 20000 });
  await sleep(500);
  if (opts.notch) await page.evaluate(([n, ins]) => {   // paint the unsafe zones (+ island / home indicator) so they show
    const add = st => { const e = document.createElement('div'); e.className = 'qa-notch'; e.style.cssText = 'position:fixed;z-index:999;pointer-events:none;' + st; document.body.appendChild(e); };
    const [t, r, b, l] = ins, red = 'background:rgba(255,0,0,.16)';
    if (t) add(`left:0;right:0;top:0;height:${t}px;${red}`);
    if (b) add(`left:0;right:0;bottom:0;height:${b}px;${red}`);
    if (l) add(`left:0;top:0;bottom:0;width:${l}px;${red}`);
    if (r) add(`right:0;top:0;bottom:0;width:${r}px;${red}`);
    if (n === 'P') add('left:50%;top:11px;width:126px;height:37px;margin-left:-63px;border-radius:20px;background:#000');
    if (n === 'L') add('left:11px;top:50%;width:37px;height:126px;margin-top:-63px;border-radius:20px;background:#000');
    if (n !== 'PAD') add(`left:50%;bottom:8px;width:${n === 'L' ? 200 : 140}px;height:5px;margin-left:-${n === 'L' ? 100 : 70}px;border-radius:3px;background:#000`);
  }, [opts.notch, NOTCH[opts.notch]]);
  await page.evaluate(() => {
    const D = SC.debug;
    D.freeze = () => { const w = D.world; if (!w._upd) { w._upd = w.update; w.update = function () {}; } };
    D.adv = s => { const w = D.world, u = w._upd || w.update; for (let t = 0; t < s - 1e-9; t += 0.05) u.call(w, Math.min(0.05, s - t)); };
    D.sync = () => { const w = D.world; w.alpha = 1; w._pscroll = w.scroll; w._pscrollT = w.scrollT;
      for (const c of w.cards) for (const k of Object.keys(c)) if (k.startsWith('_p') && typeof c[k.slice(2)] === 'number') c[k] = c[k.slice(2)];
      const G = w.bao; if (G) { G._phx = G.headX; G._phy = G.headY; G._phop = G.hop; }
      const k = w.critter; if (k) { k._px = k.x; k._py = k.y; k._prot = k.rot; }
      for (const t of w.traffic || []) { t._px = t.x; t._py = t.y; } };
    D.until = (f, max = 20) => { for (let t = 0; t < max; t += 0.05) { if (f()) return true; D.adv(0.05); } return false; };
    D.toRound = (level, topic, ri) => {   // frozen game at chapter `level`, topic, round index; stops at the start of the scroll
      const w = D.world; D.startGame(); D.freeze();
      if (topic) w.levels[level] = topic;
      w.startLevel(level); D.weather.setWeather(level, { instant: true });
      D.until(() => w.state === 'round');
      if (ri > 0) { w.round = ri; w._beginRound(); }
    };
    D.peekUp = () => { const w = D.world; D.until(() => w.phase === 'peek'); D.until(() => w.cards.every(c => c.open >= 0.97 && Math.abs(c.open - 1) < 0.03), 6); D.adv(0.1); D.sync(); };
    D.toPlay = () => { const w = D.world; D.until(() => w.phase === 'play', 30); D.until(() => w.cards.every(c => c.open < 0.01), 3); D.adv(0.3); D.sync(); };
    D.tap = c => D.world.pointerDown(c.x, c.y);
    D.pair = () => { const w = D.world, free = w.cards.filter(c => c.state === 'down'); const a = free[0]; return [a, free.find(c => c !== a && c.key === a.key)]; };
    D.matchOne = () => { const w = D.world, [a, b] = D.pair(); D.tap(a); D.adv(0.4); D.tap(b); D.until(() => a.bloom > 0.9 && b.bloom > 0.9, 4); D.adv(0.3); return [a, b]; };
    D.solve = () => { const w = D.world; for (let g = 0; g < 60 && !w.solved; g++) { D.until(() => w.phase === 'play', 5); if (w.solved) break; const [a, b] = D.pair(); if (!a) break; D.tap(a); D.adv(0.35); D.tap(b); D.adv(0.6); } };
  });
  return { ctx, page };
}
const shot = (page, f) => page.screenshot({ path: f });

// CSS-px geometry + overlap checks for the current frame
const geom = page => page.evaluate(() => {
  const D = SC.debug, w = D.world, v = D.view(), L = w.layout;
  const box = e => { if (!e || e.classList.contains('hidden')) return null; const b = e.getBoundingClientRect(); return b.width ? { x: b.left, y: b.top, w: b.width, h: b.height } : null; };
  const ov = (a, b) => a && b ? Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) : 0;
  // NB: cardScreen(id) returns the window CENTRE in x/y (+ w/h), not a top-left rect: convert
  const wins = (w.cards || []).map(c => { const s = D.cardScreen(c.id); return { id: c.id, state: c.state, open: +(+c.open).toFixed(2), x: s.x - s.w / 2, y: s.y - s.h / 2, w: s.w, h: s.h }; });
  const bubble = box(document.getElementById('bubble')), hud = box(document.getElementById('hud')), gs = D.baoScreen && D.baoScreen();
  const head = gs && gs.head, sa = (() => { const cs = getComputedStyle(document.getElementById('safeProbe')); return [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat); })();
  const unsafe = { x: sa[3], y: sa[0], w: innerWidth - sa[1] - sa[3], h: innerHeight - sa[0] - sa[2] };
  const outside = r => r ? +(r.w * r.h - ov(r, unsafe)).toFixed(0) : 0;
  const bt = document.getElementById('bubbleText');
  const G = L.grid;
  return { W: L.W, H: L.H, s: +v.s.toFixed(4), ins: L.ins, sa, state: w.state, phase: w.phase, topic: w.topic, age: w.age,
    grid: G && { cols: G.cols, rows: G.rows, cw: +G.cw.toFixed(1), ch: +G.ch.toFixed(1), gap: +G.gap.toFixed(1), cssW: +(G.cw * v.s).toFixed(1) },
    groundY: L.groundY, bao: L.bao,
    bubble, hud, head, baoBody: gs && gs.body, bubbleText: bt.textContent, bubbleOverflow: document.getElementById('bubble').scrollHeight - document.getElementById('bubble').clientHeight,
    bubbleOverWin: wins.map(c => ov(bubble, c)).reduce((a, b) => a + b, 0) | 0,
    hudOverWin: wins.map(c => ov(hud, c)).reduce((a, b) => a + b, 0) | 0,
    headOverWin: wins.map(c => ov(head, c)).reduce((a, b) => a + b, 0) | 0,
    headWinGap: head && wins.length ? +Math.min(...wins.map(c => Math.max(c.x - (head.x + head.w), head.x - (c.x + c.w), c.y - (head.y + head.h), head.y - (c.y + c.h)))).toFixed(1) : null,
    hudOutsideSafe: outside(hud), bubbleOutsideSafe: outside(bubble), winOutsideSafe: wins.reduce((a, c) => a + outside(c), 0),
    headOutsideScreen: head ? +(head.w * head.h - ov(head, { x: 0, y: 0, w: innerWidth, h: innerHeight })).toFixed(0) : 0,
    wins, critter: w.critter && { type: w.critter.type, state: w.critter.state, x: w.critter.x, y: w.critter.y, rect: D.critterScreen && D.critterScreen() },
    traffic: (w.traffic || []).map(t => ({ kind: t.kind, lane: t.lane, x: t.x | 0, y: t.y | 0 })) };
});

module.exports = { open, geom, shot, sleep, jl, mk, OUT, DEV, setBrowser: (b, s) => { browser = b; srv = s; } };
