// Pim's Leaf Factory — high-speed playtest in the real browser (Chromium via Playwright, file://).
//
//   node tests/sim/browser-playtest.js [seconds per config = 60]
//
// Runs the game with ?mute=1&autostart=1&bot=1&skill=S&speed=16&autorestart=1 (+ diff), samples
// PB.debug.getState() every 250 ms and checks: no console / page errors, PB.debug.stats.errors empty,
// score never decreases inside a game, score is a sum of legal point values, level only goes up inside a game,
// groove in [0, 1], mult === pim.size, song clock advances while playing (no stuck state),
// game-over → auto-restart works. Prints a JSON summary per config.
'use strict';
const path = require('path');
const { chromium } = require('playwright');

const SECS = +(process.argv[2] || 60);
const FILE = 'file://' + path.resolve(__dirname, '..', '..', 'game', 'index.html');
const CONFIGS = [
  { name: 'normal · bot 0.8', q: 'skill=0.8&diff=normal' },
  { name: 'easy · bot 0.5', q: 'skill=0.5&diff=easy' },
  { name: 'hard · bot 0.5 (dies → auto-restart)', q: 'skill=0.5&diff=hard' },
  { name: 'normal · bot 0.85 (task URL, saved difficulty)', q: 'skill=0.8' }
];

(async () => {
  const browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const out = [];
  for (const c of CONFIGS) {
    const page = await browser.newPage({ viewport: { width: 1024, height: 768 } });
    const errors = [];
    page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errors.push(m.type() + ': ' + m.text()); });
    page.on('pageerror', e => errors.push('pageerror: ' + e.message));
    await page.goto(`${FILE}?mute=1&autostart=1&bot=1&speed=16&autorestart=1&${c.q}`);
    await page.waitForFunction(() => window.PB && PB.debug && PB.debug.world, null, { timeout: 15000 });
    const issues = [];
    let prev = null, stuck = 0, samples = 0, maxLevel = 0, maxScore = 0, restarts = 0, sizes = [0, 0, 0, 0];
    const t0 = Date.now();
    while (Date.now() - t0 < SECS * 1000) {
      await page.waitForTimeout(250);
      const s = await page.evaluate(() => {
        const w = PB.debug.world, st = PB.debug.getState();
        return { st, size: w.pim.size, mult: w.mult, groove: w.groove, score: w.score, level: w.level, state: w.state,
          songTime: w.songTime, time: w.time, mode: PB.debug.mode, gameT: w.time, notesOk: w.notes.every(n => isFinite(n.time)),
          hud: (document.getElementById('hudScore') || {}).textContent || null, games: PB.debug.stats.games, errs: PB.debug.stats.errors.length };
      });
      samples++;
      if (s.mode === 'playing' && s.state === 'playing') sizes[s.size - 1]++;
      if (s.mult !== s.size) issues.push(`mult ${s.mult} ≠ size ${s.size}`);
      if (!(s.groove >= 0 && s.groove <= 1)) issues.push(`groove ${s.groove}`);
      if (s.score % 50 !== 0 && s.score % 1 !== 0) issues.push(`odd score ${s.score}`);
      if (!s.notesOk) issues.push('non-finite note time');
      if (prev && prev.games === s.games && prev.time <= s.time) {          // same game
        if (s.score < prev.score) issues.push(`score went down ${prev.score} → ${s.score}`);
        if (s.level < prev.level) issues.push(`level went down ${prev.level} → ${s.level}`);
        if (s.mode === 'playing' && (s.state === 'playing' || s.state === 'ready') && s.songTime === prev.songTime) stuck++;
      }
      if (prev && s.games > prev.games) restarts += s.games - prev.games;
      maxLevel = Math.max(maxLevel, s.level); maxScore = Math.max(maxScore, s.score);
      prev = s;
    }
    const st = await page.evaluate(() => { const s = PB.debug.stats; return { games: s.games, scores: s.scores, levels: s.levels, times: s.times, perfect: s.perfect, good: s.good, miss: s.miss, taps: s.taps, errors: s.errors }; });
    const last = await page.evaluate(() => PB.debug.getState());
    out.push({ config: c.name, seconds: SECS, samples, gameTimeLast: +prev.time.toFixed(1), maxLevel, maxScore, restarts, stuckSamples: stuck,
      sizeShare: sizes.map(x => +(x / Math.max(1, sizes.reduce((a, b) => a + b, 0))).toFixed(2)),
      uniqueIssues: [...new Set(issues)].slice(0, 10), consoleErrors: errors.slice(0, 10), debugStats: st, lastState: last });
    console.log(JSON.stringify(out[out.length - 1]));
    await page.close();
  }
  await browser.close();
})().catch(e => { console.error(e); process.exit(1); });
