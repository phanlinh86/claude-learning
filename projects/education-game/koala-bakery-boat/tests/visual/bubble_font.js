// Visual QA: the speech bubble's font size (CSS px) for the opening line of each topic, per viewport × language.
//   node tests/visual/bubble_font.js
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const VP = [[393, 852], [852, 393], [820, 1180], [1180, 820]];
const CASES = [[3, 'colors'], [3, 'size'], [4, 'count'], [4, 'animals'], [5, 'shapes'], [5, 'letters'], [6, 'lower'], [6, 'initial'], [6, 'add']];
(async () => {
  const srv = await serve(), b = await chromium.launch();
  for (const [w, h] of VP) for (const lang of ['en', 'vi']) {
    const p = await (await b.newContext({ viewport: { width: w, height: h }, isMobile: true, hasTouch: true })).newPage();
    const row = [];
    for (const [age, topic] of CASES) {
      await p.goto(`${srv.url}?mute=1&novoice=1&seed=5&age=${age}&lang=${lang}`);
      await p.waitForFunction(() => window.KB && KB.debug && KB.debug.mode === 'title', null, { timeout: 20000 });
      await p.evaluate(t => { KB.debug.startGame(); const w = KB.debug.world; w.levels[1] = t; w.startLevel(1); KB.debug.setSpeed(6); }, topic);
      await p.waitForFunction(() => KB.debug.world.interactive && KB.debug.world.phaseTime > 0.5, null, { timeout: 30000 });
      await p.waitForTimeout(200);
      row.push(await p.evaluate(() => { const t = document.getElementById('bubbleText'); return Math.round(parseFloat(getComputedStyle(t).fontSize)) + ':' + t.textContent.length; }));
    }
    console.log(w + 'x' + h, lang, CASES.map((c, i) => c.join('') + '=' + row[i]).join(' '));
    await p.context().close();
  }
  await b.close(); srv.close();
})();
