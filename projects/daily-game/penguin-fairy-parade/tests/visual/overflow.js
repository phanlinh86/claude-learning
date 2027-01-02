// DOM overflow / min-font check of every menu screen at the QA viewports (Tuck's Egg Parade).
// Prints one line per viewport × screen: elements that overflow or leave the viewport, and the smallest font (CSS px).
// Run: node tests/visual/overflow.js
const { chromium } = require('playwright'); const path = require('path');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const T = { isMobile: true, hasTouch: true };
const VPS = {
  desk: { viewport: { width: 960, height: 540 } },
  iphoneL: Object.assign({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 }, T),
  iphoneP: Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }, T),
  ipad: Object.assign({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2 }, T),
  se: Object.assign({ viewport: { width: 667, height: 375 }, deviceScaleFactor: 2 }, T)
};
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  let bad = 0;
  for (const [n, o] of Object.entries(VPS)) {
    const c = await b.newContext(o); const p = await c.newPage(); await p.goto(GAME + '?mute=1');
    await p.waitForFunction(() => window.TE && TE.debug && TE.debug.mode === 'title');
    for (const s of ['scrTitle', 'scrHow', 'scrSettings', 'scrCustom', 'scrPause', 'scrOver']) {
      const r = await p.evaluate(s => {
        TE.UI.show(s); const out = [];
        document.querySelectorAll('#' + s + ' .slot, #' + s + ' .panel, #' + s + ' .btn, #' + s + ' .title-wrap, #' + s + ' .tagline').forEach(e => {
          const R = e.getBoundingClientRect(); if (R.width === 0) return;
          if (e.scrollWidth > e.clientWidth + 1 || R.right > innerWidth + 1 || R.bottom > innerHeight + 1 || R.top < -1 || R.left < -1) out.push((e.id || e.className || e.tagName) + ' sw' + e.scrollWidth + '/cw' + e.clientWidth + ' b' + Math.round(R.bottom) + ' r' + Math.round(R.right));
        });
        const fs = [...document.querySelectorAll('#' + s + ' *')].filter(e => e.childNodes.length && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && e.getBoundingClientRect().width > 0).map(e => parseFloat(getComputedStyle(e).fontSize));
        return { out, minFont: fs.length ? Math.min(...fs) : null };
      }, s);
      if (r.out.length) bad++;
      console.log(n.padEnd(8), s.padEnd(12), JSON.stringify(r));
    }
    await c.close();
  }
  await b.close();
  console.log(bad ? bad + ' screen(s) with overflow' : 'no overflow');
})();
