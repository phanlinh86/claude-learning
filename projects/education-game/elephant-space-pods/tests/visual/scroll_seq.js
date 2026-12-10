// The rope swing under the pterosaur (first scroll of chapter 1), 6 frames per viewport → tests/out/visual/scroll/
const { chromium } = require('playwright'); const path = require('path'), fs = require('fs'); const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual', 'scroll'); fs.mkdirSync(OUT, { recursive: true });
const DEV = { iphoneP: [393, 852, 3], iphoneL: [852, 393, 3], ipadP: [820, 1180, 2], ipadL: [1180, 820, 2] };
(async () => {
  const srv = await serve(), br = await chromium.launch();
  for (const [dev, [w, h, d]] of Object.entries(DEV)) {
    const ctx = await br.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: d, isMobile: true, hasTouch: true }); const p = await ctx.newPage();
    await p.goto(srv.url + '?mute=1&novoice=1&seed=5&age=4&lang=en'); await p.waitForFunction(() => window.SP && SP.debug && SP.debug.mode === 'title');
    await p.evaluate(() => { const D = SP.debug, w = D.world; D.startGame(); });
    await p.waitForTimeout(400);
    await p.evaluate(() => { const D = SP.debug, w = D.world; w._upd = w.update; w.update = () => {};
      D.adv = s => { for (let t = 0; t < s - 1e-9; t += 0.02) w._upd.call(w, 0.02); };
      for (let i = 0; i < 400 && w.phase !== 'play'; i++) D.adv(0.02);
      for (let g = 0; g < 40 && !w.solved; g++) { for (let i = 0; i < 300 && w.phase !== 'play'; i++) D.adv(0.02); const f = w.cards.filter(c => c.state === 'down'); const a = f[0]; if (!a) break; const b = f.find(c => c !== a && c.key === a.key); w.pointerDown(a.x, a.y); D.adv(0.35); w.pointerDown(b.x, b.y); D.adv(0.6); }
      for (let i = 0; i < 400 && w.phase !== 'scroll'; i++) D.adv(0.02);
      D.sync = () => { w.alpha = 1; w._pscroll = w.scroll; w._pscrollT = w.scrollT;
        for (const c of w.cards) { c._px = c.x; c._py = c.y; c._prot = c.rot; c._popen = c.open; }
        const G = w.bao; G._pdx = G.dx; const V = G.vine; if (V) for (const k of Object.keys(V)) if (k.startsWith('_p') && V[k.slice(2)] !== undefined) V[k] = V[k.slice(2)]; };
      D.sync(); });
    for (let k = 0; k < 6; k++) {
      await p.waitForTimeout(200);
      await p.screenshot({ path: path.join(OUT, `${dev}-t${k}.png`) });
      console.log(dev, k, await p.evaluate(() => { const w = SP.debug.world, v = w.bao.vine; return JSON.stringify({ T: +w.scrollT.toFixed(2), v: v && [v.phase, v.px | 0, v.py | 0, v.ex | 0, v.ey | 0, +v.alpha.toFixed(2)] }); }));
      await p.evaluate(() => { SP.debug.adv(0.25); SP.debug.sync(); });
    }
    await ctx.close();
  }
  await br.close(); srv.close();
})();
