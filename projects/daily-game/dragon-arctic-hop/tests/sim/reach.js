// reach table for docs/MECHANICS.md: single hop per difficulty (calm air), first planet speed and the fastest speed
const EAH = require('./load')(['rng.js', 'world.js']);
for (const d of ['easy', 'normal', 'hard']) {
  const w = new EAH.World({ seed: 1, difficulty: d, noSpawn: true }), c = w.cfg;
  const rows = [];
  for (const [name, sp] of [['planet 1', w._speedFor(0)], ['planet 4', w._speedFor(3)], ['fastest', w.maxScrollSpeed()]]) {
    const r = w._reach(c.hopV, c.gravity, 0), r2 = w._reach(c.hopV, c.gravity, 80), rd = w._reach(c.hopV, c.gravity, -110);
    const D = x => (sp * x.t).toFixed(0);
    rows.push(`| ${name} | ${sp.toFixed(0)} | ${r.t.toFixed(2)} | ${D(r)} | ${r2 ? D(r2) : '—'} | ${D(rd)} | ${(c.visNight / sp).toFixed(2)} |`);
  }
  const mb = w._reach(c.mushV, c.gravity, 0, 0);
  console.log(`\n${d}: g ${c.gravity}, hopV ${c.hopV} (rise ${(c.hopV ** 2 / 2 / c.gravity).toFixed(0)}, apex ${(c.hopV / c.gravity).toFixed(2)} s), hopV2 ${c.hopV2} (rise ${(c.hopV2 ** 2 / 2 / c.gravity).toFixed(0)}), mushV ${c.mushV} (rise ${(c.mushV ** 2 / 2 / c.gravity).toFixed(0)}, air ${mb.t.toFixed(2)} s), rescueV ${c.rescueV}`);
  console.log('| speed | px/s | air s (same level) | reach px same level | reach +80 up | reach −110 down | night reveal s (visNight / speed) |\n|---|---|---|---|---|---|---|');
  console.log(rows.join('\n'));
}
