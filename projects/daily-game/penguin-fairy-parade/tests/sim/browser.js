#!/usr/bin/env node
// Tuck's Egg Parade — real-browser sanity run of the high-speed bot (?bot=1&speed=16&autostart=1).
//   node tests/sim/browser.js [seconds=40]     (needs `playwright` installed; serves game/ on a local port)
// Checks: no page errors, levels advance, frame time, particle/fx counts stay bounded, on desktop + phone + iPad viewports.
'use strict';
const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.join(__dirname, '..', '..', 'game');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((q, r) => {
  const p = path.join(ROOT, decodeURIComponent(q.url.split('?')[0]).replace(/\/$/, '/index.html'));
  if (!p.startsWith(ROOT) || !fs.existsSync(p)) { r.writeHead(404); r.end(); return; }
  r.writeHead(200, { 'content-type': TYPES[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(r);
});

(async () => {
  const secs = +process.argv[2] || 40;
  await new Promise(res => server.listen(0, res));
  const port = server.address().port;
  const browser = await chromium.launch();
  const views = [
    { name: 'desktop 1280×720', viewport: { width: 1280, height: 720 } },
    { name: 'iPhone landscape 844×390 (touch)', viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 },
    { name: 'iPad portrait 820×1180 (touch)', viewport: { width: 820, height: 1180 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 }
  ];
  const rows = [];
  for (const v of views) {
    const ctx = await browser.newContext(v);
    const page = await ctx.newPage();
    const errs = [];
    page.on('pageerror', e => errs.push(String(e)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.goto(`http://localhost:${port}/index.html?bot=1&speed=16&autostart=1`);
    await page.waitForFunction(() => window.TE && TE.debug && TE.debug.getState() && TE.debug.mode === 'playing', null, { timeout: 20000 });
    let maxP = 0, maxFx = 0, maxLevel = 0, last = null;
    const t0 = Date.now();
    // in-page stuck watchdog: every frame, the longest stretch of play time (s) without a pickup, and the longest
    // stretch Fen stayed inside a 60 px circle, plus the time spent in each state
    await page.evaluate(() => {
      const W = window.__stuck = { drought: 0, still: 0, states: {}, levels: 0 };
      let lastN = -1, lastT = 0, ref = null, refT = 0, prevT = null;
      const tick = () => {
        const w = TE.debug.world;
        if (w) {
          if (prevT !== null && w.time > prevT) W.states[w.state] = (W.states[w.state] || 0) + (w.time - prevT);
          prevT = w.time;
          if (w.state === 'playing') {
            if (w.notesTotal !== lastN) { lastN = w.notesTotal; lastT = w.levelTime; }
            if (w.levelTime < lastT) lastT = 0;
            W.drought = Math.max(W.drought, w.levelTime - lastT);
            const s = w.hero;
            if (!ref || Math.hypot(s.x - ref.x, s.y - ref.y) > 60) { ref = { x: s.x, y: s.y }; refT = w.time; }
            W.still = Math.max(W.still, w.time - refT);
          } else { ref = null; lastT = 0; }
          W.levels = Math.max(W.levels, w.levelsCleared);
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
    const frames0 = await page.evaluate(() => new Promise(r => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 1000) requestAnimationFrame(f); else r(n); }; requestAnimationFrame(f); }));
    while (Date.now() - t0 < secs * 1000) {
      await page.waitForTimeout(1000);
      last = await page.evaluate(() => TE.debug.getState());
      maxP = Math.max(maxP, last.particles); maxFx = Math.max(maxFx, last.fx); maxLevel = Math.max(maxLevel, last.level);
    }
    const errors = await page.evaluate(() => TE.debug.stats.errors || []);
    const stuck = await page.evaluate(() => window.__stuck);
    rows.push({ view: v.name, fps: frames0, maxLevel, simMin: (last.time / 60).toFixed(1), score: last.score, hearts: last.hearts, state: last.state,
      bonks: last.bonks, golds: last.golds !== undefined ? last.golds : (last.world && last.world.golds), maxParticles: maxP, maxFx, stuck, errors: errs.concat(errors).slice(0, 5) });
    await ctx.close();
  }
  await browser.close(); server.close();
  let md = `# Browser bot run — ?bot=1&speed=16&autostart=1, ${secs} s real per viewport (headless Chromium)\n\n| Viewport | rAF fps | Sim min | Max level | Score | Hearts | Bonks | Golden eggs | Max particles | Max fx | Longest no-pickup s | Longest still s | Sim s ready/playing/cleared/dead | Errors |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const r of rows) md += `| ${r.view} | ${r.fps} | ${r.simMin} | ${r.maxLevel} | ${r.score} | ${r.hearts} | ${r.bonks} | ${r.golds === undefined ? '–' : r.golds} | ${r.maxParticles} | ${r.maxFx} | ${r.stuck.drought.toFixed(1)} | ${r.stuck.still.toFixed(1)} | ${['ready','playing','cleared','dead'].map(k => (r.stuck.states[k] || 0).toFixed(0)).join(' / ')} | ${r.errors.length ? r.errors.join('<br>') : 'none'} |\n`;
  fs.mkdirSync(path.join(__dirname, 'results'), { recursive: true });
  fs.writeFileSync(path.join(__dirname, 'results', 'browser.md'), md);
  console.log(md);
})().catch(e => { console.error(e); server.close(); process.exit(1); });
