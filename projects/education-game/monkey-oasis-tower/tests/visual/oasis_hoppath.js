// Visual QA: the hop path from each tray slot to the seesaw pad (does it cross the tower / the rock?) — frames every 60 ms.
//   VQA_OUT=/scratch VQA_DEV=iphoneP node tests/visual/oasis_hoppath.js
const path = require('path');
const V = require('./ot_lib');
const OUT = V.mk(path.join(process.env.VQA_OUT || path.join(__dirname, 'out'), 'hoppath'));
const dev = process.env.VQA_DEV || 'iphoneP';
(async () => {
  await V.start();
  try {
    const { ctx, page } = await V.open(dev, 'age=4&lang=en', { dpr: 1 });
    await page.evaluate(s => { window.__SLOT = s; }, process.env.VQA_SLOT || '-1');
    await page.evaluate(() => OT.debug.toAsk(0, 'colors', 3, 2));
    const res = await page.evaluate(() => {
      const D = OT.debug, w = D.world, p = D.rightP(), out = { from: [p.x, p.y], bw: p.bw, bh: p.bh, top: w.towerTop(1), n: w.tower.blocks.length, slot: w.layout.slots.map(s => [Math.round(s.x), Math.round(s.y)]), path: [] };
      w.pointerDown(p.x, p.y); D.adv(1 / 30); w.pointerUp(p.x, p.y);
      for (let i = 0; i < 40 && p.see && p.see.phase === 'hop'; i++) { out.path.push([Math.round(p.x), Math.round(p.y)]); D.adv(1 / 60); }
      return out;
    });
    console.log(JSON.stringify(res));
    // re-run for frames
    await page.evaluate(() => OT.debug.toAsk(0, 'colors', 3, 2));
    await page.evaluate(() => { const D = OT.debug, w = D.world, sx = +(window.__SLOT ?? -1), p = sx < 0 ? D.rightP() : w.pieces.filter(q => q.askIdx === w.ask && q.state === 'rest').sort((a, b) => Math.abs(a.x - w.layout.slots[sx].x) - Math.abs(b.x - w.layout.slots[sx].x))[0]; w.pointerDown(p.x, p.y); D.adv(1 / 30); w.pointerUp(p.x, p.y); });
    for (let k = 0; k < 6; k++) { await page.evaluate(() => OT.debug.adv(0.06)); await V.settle(page, true); await V.shot(page, path.join(OUT, `${dev}-s${process.env.VQA_SLOT || 'r'}-hop-${k}.png`)); }
    await ctx.close();
  } catch (e) { console.error(e); process.exitCode = 1; } finally { await V.stop(); }
})();
