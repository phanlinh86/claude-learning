// Zoomed DPR-3 crops of a round's ask frame: node tests/visual/kh_zoom.js <dev> <level> <topic> <age> <outName> [x y w h]
const path = require('path'); const V = require('./kh_lib');
(async () => {
  const [dev, lv, topic, age, name, ...clip] = process.argv.slice(2);
  await V.start();
  try {
    const { ctx, page } = await V.open(dev, `age=${age}&lang=en`, { seed: 5 });
    const ok = await page.evaluate(([lv, t]) => KH.debug.toAsk(+lv, t, 3, 0), [lv, topic]);
    await V.sleep(200); await page.evaluate(() => { KH.debug.render().fx = []; KH.debug.weather.particles = []; }); await V.sleep(200);
    const o = { path: path.join(V.mk(path.join(V.OUT, 'zoom')), name + '.png') };
    if (clip.length) o.clip = { x: +clip[0], y: +clip[1], width: +clip[2], height: +clip[3] };
    await page.screenshot(o); console.log(name, ok, JSON.stringify(await V.geom(page).then(g => ({ places: g.places.map(p => [p.kind, Math.round(p.x), Math.round(p.y), Math.round(p.w), Math.round(p.peekY)]), friends: g.friends.map(f => [f.animal, f.state, f.clue && f.clue.kind, f.clue && (f.clue.color || f.clue.value), Math.round(f.x), Math.round(f.y)]) }))));
    await ctx.close();
  } finally { await V.stop(); }
})();
