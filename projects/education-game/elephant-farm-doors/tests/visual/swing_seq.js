// Visual QA: the hornbill swing (cheer -> scroll) frame by frame, logs the hornbill (vine px/py) and Toto positions in CSS px.
//   node tests/visual/swing_seq.js
const { chromium } = require('playwright'); const path = require('path');
const serve = require('../e2e/serve'); const OUT = path.join(__dirname, '..', 'out', 'visual', 'swing');
const DEV = { iphoneP: [393, 852, 3], iphoneL: [852, 393, 3], ipadL: [1180, 820, 2] };
(async () => { const s = await serve(); const b = await chromium.launch();
  for (const [dev, [W, H, dpr]] of Object.entries(DEV)) {
    const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: process.env.QA_DPR ? +process.env.QA_DPR : dpr, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
    await p.goto(s.url + '?mute=1&novoice=1&seed=9&age=4'); await p.waitForFunction(() => window.FD && FD.debug && FD.debug.mode === 'title');
    await p.evaluate(() => FD.debug.startGame()); await p.waitForTimeout(300);
    await p.evaluate(() => { const D = FD.debug, w = D.world; w._upd = w.update; w.update = function () {};
      D.adv = t => { for (let x = 0; x < t - 1e-9; x += 0.05) w._upd.call(w, 0.05); };
      D.until = (f, m = 30) => { for (let t = 0; t < m; t += 0.05) { if (f()) return true; w._upd.call(w, 0.05); } return false; };
      D.until(() => w.phase === 'play', 30);
      for (let g = 0; g < 40 && !w.solved; g++) { D.until(() => w.phase === 'play', 5); const f = w.cards.filter(c => c.state === 'down'); if (!f.length) break; const a = f[0], c2 = f.find(c => c !== a && c.key === a.key); w.pointerDown(a.x, a.y); D.adv(0.35); w.pointerDown(c2.x, c2.y); D.adv(0.6); }
      D.until(() => w.phase === 'cheer', 8); });
    for (let i = 0; i < 12; i++) {
      const info = await p.evaluate(() => { const D = FD.debug, w = D.world, v = D.view(); D.adv(0.35); w.alpha = 1;
        const G = w.bao, V = G && G.vine; for (const o of [G, V]) if (o) for (const k in o) if (k.startsWith('_p') && typeof o[k.slice(2)] === 'number') o[k] = o[k.slice(2)];
        for (const c of w.cards) for (const k in c) if (k.startsWith('_p') && typeof c[k.slice(2)] === 'number') c[k] = c[k.slice(2)];
        if ('scrollT' in w) w._pscrollT = w.scrollT;
        const cs = (x, y) => [Math.round(v.left + x * v.s), Math.round(v.top + y * v.s)];
        return { phase: w.phase, t: +w.phaseTime.toFixed(2), scrollT: w.scrollT, manta: V ? cs(V.px, V.py) : null, vphase: V && V.phase, hang: G && G.hang }; });
      console.log(dev, i, JSON.stringify(info));
      await p.waitForTimeout(120); await p.screenshot({ path: path.join(OUT, `${dev}-${String(i).padStart(2, '0')}.png`) });
    }
    await ctx.close();
  }
  await b.close(); s.close(); })();
