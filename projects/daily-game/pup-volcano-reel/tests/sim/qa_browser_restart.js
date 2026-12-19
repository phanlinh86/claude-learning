#!/usr/bin/env node
// QA: does ?autorestart=1 restart after a game over at speed 8? Forces lines = 1 so the weak bot's next crab bump ends the game.
'use strict';
const path = require('path');
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const p = await (await b.newContext({ viewport: { width: 960, height: 540 } })).newPage(), errs = [];
  p.on('pageerror', e => errs.push(String(e))); p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.goto('file://' + path.resolve(__dirname, '../../game/index.html') + '?speed=8&bot=1&autostart=1&autorestart=1&mute=1&diff=hard&skill=0&seed=3');
  await p.waitForFunction(() => window.PR && PR.debug && PR.debug.mode === 'playing', null, { timeout: 20000 });
  const t0 = Date.now();
  while (Date.now() - t0 < 60000) {
    const g = await p.evaluate(() => { const w = PR.debug.world; if (w.phase !== 'over' && w.lines > 1) w.lines = 1; return PR.debug.stats.games; });
    if (g >= 3) break;
    await p.waitForTimeout(500);
  }
  const r = await p.evaluate(() => ({ stats: PR.debug.stats, mode: PR.debug.mode, phase: PR.debug.world.phase, lines: PR.debug.world.lines, score: PR.debug.world.score }));
  console.log(JSON.stringify({ realS: (Date.now() - t0) / 1000, games: r.stats.games, scores: r.stats.scores, times: r.stats.times, mode: r.mode, phase: r.phase, lines: r.lines, errors: errs.concat(r.stats.errors) }));
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
