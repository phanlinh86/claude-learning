// In-browser high-speed check: the real page at ?bot=1&speed=8&autostart=1&mute=1 for a couple of minutes.
// Records level changes, console/page errors and frame times (requestAnimationFrame deltas in the page).
//   node tests/sim/browser-check.js [seconds=150] [query extra, e.g. "diff=normal"]
'use strict';
const { chromium } = require('playwright');
const path = require('path');
const SECS = +(process.argv[2] || 150), EXTRA = process.argv[3] || '';
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');

(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1024, height: 768 } });
  const errs = [];
  p.on('pageerror', e => errs.push('pageerror: ' + e));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
  await p.addInitScript(() => {
    window.__ft = [];
    let last = 0;
    const tick = t => { if (last) window.__ft.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await p.goto(GAME + '?bot=1&speed=8&autostart=1&mute=1' + (EXTRA ? '&' + EXTRA : ''));
  await p.waitForFunction(() => window.MK && MK.debug && MK.debug.world, null, { timeout: 20000 });
  const t0 = Date.now(), samples = [];
  let lastLevel = -1;
  const changes = []; let restarts = 0;
  while (Date.now() - t0 < SECS * 1000) {
    const s = await p.evaluate(() => {
      const w = MK.debug.world, ft = window.__ft.splice(0);
      return { t: w.time, level: w.level, zone: w.zone, light: w.light, lampsOn: w.lampsOn, score: w.score, hearts: w.hearts,
        mult: w.mult, mode: MK.debug.mode, particles: MK.debug.weather ? MK.debug.weather.particles.length : 0, phase: w.phase, leaves: w.leaves.length, obstacles: w.obstacles.length, ft };
    });
    s.wall = (Date.now() - t0) / 1000;
    if (s.level !== lastLevel) { changes.push({ wall: s.wall.toFixed(0), game: s.t.toFixed(0), level: s.level, light: +s.light.toFixed(2), lampsOn: s.lampsOn }); lastLevel = s.level; }
    samples.push(s);
    if (s.phase === 'over') {      // the bot may lose on harder settings: restart
      await p.evaluate(() => MK.debug.startGame()); restarts++;
    }
    await p.waitForTimeout(2000);
  }
  await p.screenshot({ path: path.join(__dirname, '..', 'out', 'browser_check.png') });
  await b.close();
  const ft = samples.flatMap(s => s.ft).filter(x => x > 0).sort((a, b) => a - b);
  const q = k => ft[Math.min(ft.length - 1, Math.floor(k * ft.length))];
  const mean = ft.reduce((a, b) => a + b, 0) / ft.length;
  const per = samples.map(s => s.ft.length ? s.ft.reduce((a, b) => a + b, 0) / s.ft.length : 0);
  const half = Math.floor(per.length / 2), m1 = per.slice(1, half), m2 = per.slice(half);
  const avg = a => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
  const last = samples[samples.length - 1];
  console.log(JSON.stringify({
    wallS: last.wall, gameS: +last.t.toFixed(1), speedX: +(last.t / last.wall).toFixed(1), finalLevel: last.level, score: last.score, hearts: last.hearts, mode: last.mode,
    levelChanges: changes, errors: errs,
    frames: ft.length, frameMs: { mean: +mean.toFixed(2), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), p99: +q(0.99).toFixed(2), max: +ft[ft.length - 1].toFixed(1) },
    meanFrameFirstHalfVsSecond: [+avg(m1).toFixed(2), +avg(m2).toFixed(2)],
    restarts, maxParticles: Math.max(...samples.map(s => s.particles)), maxLeaves: Math.max(...samples.map(s => s.leaves)), maxObstacles: Math.max(...samples.map(s => s.obstacles))
  }, null, 1));
})();
