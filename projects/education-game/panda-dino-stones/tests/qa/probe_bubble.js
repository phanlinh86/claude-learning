// QA probe: run a bot session and log every moment a stone's hop/rock bounds touch the speech bubble / HUD.
//   node tests/qa/probe_bubble.js [seed] [age] [lang] [WxH] [speed]
const { chromium } = require('playwright');
const serve = require('../e2e/serve');
const [seed = 204, age = 5, lang = 'en', wh = '393x852', speed = 20] = process.argv.slice(2);
const [W, H] = wh.split('x').map(Number);
(async () => {
  const srv = await serve(); const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(srv.url + `?mute=1&seed=${seed}&age=${age}&lang=${lang}`);
  await page.waitForFunction(() => window.BS && BS.debug && BS.debug.mode === 'title');
  await page.evaluate(s => {
    window.__hits = [];
    const w = BS.debug.world, up = w.update;
    w.update = function (dt) {
      const r = up.call(this, dt);
      try {
        const v = BS.debug.view(), e = document.getElementById('bubble');
        if (this.state === 'round' && this.phase !== 'scroll' && !e.classList.contains('hidden')) {
          const q = e.getBoundingClientRect();
          for (const c of this.cards) {
            const f = BS.World.stoneBounds(c), l = v.left + f.x * v.s, t = v.top + f.y * v.s, rr = l + f.w * v.s, bb = t + f.h * v.s;
            if (Math.min(rr, q.right) - Math.max(l, q.left) > 1 && Math.min(bb, q.bottom) - Math.max(t, q.top) > 1)
              window.__hits.push({ id: c.id, phase: this.phase, hop: +c.hop.toFixed(1), hopMax: c.hopMax && +c.hopMax.toFixed(1), swing: +c.swing.toFixed(3), stoneTopCss: +t.toFixed(1), restTopCss: +(v.top + (c.y - c.h / 2) * v.s).toFixed(1), bubbleBottom: +q.bottom.toFixed(1), bubbleTop: +q.top.toFixed(1), text: document.getElementById('bubbleText').textContent, round: this.round, level: this.level, air: c._air && c._air.kind });
          }
        }
      } catch (err) { window.__hits.push(String(err)); }
      return r;
    };
    BS.debug.setBot(true, 0.75); BS.debug.setSpeed(s); BS.debug.startGame();
  }, +speed);
  await page.waitForFunction(() => BS.debug.mode === 'done', null, { timeout: 180000 }).catch(() => console.log('not done'));
  const hits = await page.evaluate(() => window.__hits);
  const seen = new Set();
  for (const h of hits) { const k = JSON.stringify([h.id, h.phase, h.level, h.round, h.air]); if (!seen.has(k)) { seen.add(k); console.log(JSON.stringify(h)); } }
  console.log('hits', hits.length);
  await b.close(); srv.close();
})();
