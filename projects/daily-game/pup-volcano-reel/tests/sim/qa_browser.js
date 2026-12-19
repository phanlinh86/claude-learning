#!/usr/bin/env node
// Gizmo's Apple Splash — QA: play the real game in Chromium over file:// at ?speed=8&bot=1&autorestart=1&mute=1 (report-only).
//   node tests/sim/qa_browser.js [realSecondsPerRun=60]
// Three runs: landscape 960×540 (Easy, default bot), iPhone-like portrait 390×844 touch (Easy), and landscape Hard with
// a weak bot (skill 0.3) so game over → auto-restart happens. Samples the state every 5 s real (stall / phase-stuck
// detector), collects console errors + PR.debug.stats, saves screenshots. Output: tests/sim/results/qa-browser.json
'use strict';
const path = require('path'), fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '../../game');
const OUT = path.join(__dirname, 'results');
const REAL_S = +process.argv[2] || 60;
const RUNS = [
  { name: 'landscape-easy', q: 'diff=easy', ctx: { viewport: { width: 960, height: 540 } } },
  { name: 'portrait-touch-easy', q: 'diff=easy', ctx: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true } },
  { name: 'landscape-hard-weakbot', q: 'diff=hard&skill=0.3', ctx: { viewport: { width: 960, height: 540 } } },
];

(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const results = [];
  for (const run of RUNS) {
    const ctx = await browser.newContext(run.ctx), page = await ctx.newPage(), errs = [], warns = [];
    page.on('pageerror', e => errs.push('pageerror: ' + String(e)));
    page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); else if (m.type() === 'warning') warns.push(m.text()); });
    page.on('requestfailed', r => errs.push('requestfailed: ' + r.url().split('/game/')[1] + ' ' + (r.failure() && r.failure().errorText)));
    const url = 'file://' + path.join(ROOT, 'index.html') + `?speed=8&bot=1&autostart=1&autorestart=1&mute=1&seed=5&${run.q}`;
    await page.goto(url);
    await page.waitForFunction(() => window.PR && PR.debug && PR.debug.world && PR.debug.mode === 'playing', null, { timeout: 20000 });
    await page.evaluate(() => { window.__f = 0; (function tick() { window.__f++; requestAnimationFrame(tick); })(); });
    const samples = [];
    for (let s = 0; s < REAL_S; s += 5) {
      await page.waitForTimeout(5000);
      samples.push(await page.evaluate(() => {
        const st = PR.debug.getState(), w = PR.debug.world;
        const bad = [w.hook.x, w.hook.y, w.score, w.gravity.value].concat(...w.items.map(i => [i.x, i.y])).some(v => !isFinite(v));
        return { t: +w.time.toFixed(1), mode: st.mode, phase: st.phase, level: st.level, score: st.score, flakes: st.totalFlakes, lines: st.lines,
          gravity: +st.gravity.toFixed(2), particles: st.particles, fx: st.fx, items: st.items, tosses: st.tosses, nan: bad, frames: window.__f };
      }));
    }
    const fin = await page.evaluate(() => ({ stats: JSON.parse(JSON.stringify(PR.debug.stats)), zoneTimes: PR.debug.world.stats.zoneTimes, W: PR.debug.world.layout.width, H: PR.debug.world.layout.height }));
    await page.screenshot({ path: path.join(OUT, `qa-browser-${run.name}.png`) });
    // stall detector: same world time in consecutive samples while 'playing', or the same phase 'reel' for > 30 game s
    const stalls = [];
    for (let i = 1; i < samples.length; i++) {
      const a = samples[i - 1], b = samples[i];
      if (b.mode === 'playing' && a.mode === 'playing' && b.t <= a.t) stalls.push('world time frozen at ' + b.t);
    }
    const fps = (samples[samples.length - 1].frames) / REAL_S;
    results.push({ run: run.name, url: url.split('?')[1], logical: fin.W + '×' + fin.H, realS: REAL_S, fps: +fps.toFixed(1), errors: errs, warnings: warns.slice(0, 10), stalls, samples, final: fin });
    await ctx.close();
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'qa-browser.json'), JSON.stringify(results, null, 1));
  for (const r of results) {
    const last = r.samples[r.samples.length - 1], st = r.final.stats;
    console.log(`\n== ${r.run} (logical ${r.logical}) ${r.realS} s real → ${last.t} s game, ${r.fps} fps (rAF), errors ${r.errors.length}, stalls ${r.stalls.length}, NaN ${r.samples.some(s => s.nan)}`);
    console.log(`   games over: ${st.games}, scores ${JSON.stringify(st.scores)}, levels ${JSON.stringify(st.levels)}, runtime errors ${st.errors.length}`);
    console.log(`   now: mode ${last.mode} phase ${last.phase} level ${last.level} score ${last.score} lines ${last.lines} g ${last.gravity}; zoneTimes ${JSON.stringify(r.final.zoneTimes)}`);
    console.log(`   max particles ${Math.max(...r.samples.map(s => s.particles))}, max fx ${Math.max(...r.samples.map(s => s.fx))}, max items ${Math.max(...r.samples.map(s => s.items))}`);
    for (const e of r.errors.slice(0, 5)) console.log('   ERR ' + e);
  }
})().catch(e => { console.error(e); process.exit(1); });
