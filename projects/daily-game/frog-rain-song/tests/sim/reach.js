// reach table for docs/MECHANICS.md: same-level hop, per difficulty × wind at full strength (patch row str 1.0 × gustStrength)
const PRS = require('./load')(['rng.js', 'world.js']);
for (const d of ['easy', 'normal', 'hard']) {
  const w = new PRS.World({ seed: 1, difficulty: d, noSpawn: true }), c = w.cfg;
  const sp = w._speedFor(0), str = c.gustStrength;
  const rows = [];
  for (const dir of ['', 'fwd', 'back', 'up', 'down']) {
    const fx = PRS.World.windFx(c, dir, 1, str, {});
    const r = w._reach(c.hopV, c.gravity * fx.gmul, 0, fx.gx), r2 = w._reach(c.hopV, c.gravity * fx.gmul, 80, fx.gx), rd = w._reach(c.hopV, c.gravity * fx.gmul, -110, fx.gx);
    const D = x => (sp * fx.smul * x.t + x.drift).toFixed(0);
    rows.push(`| ${dir || 'calm'} | ${(c.hopV * c.hopV / (2 * c.gravity * fx.gmul)).toFixed(0)} | ${r.t.toFixed(2)} | ${r.drift.toFixed(0)} | ${D(r)} | ${r2 ? D(r2) : '—'} | ${D(rd)} |`);
  }
  const mb = w._reach(c.mushV, c.gravity, 0, 0);
  console.log(`\n${d}: scroll ${sp} px/s (gate), g ${c.gravity}, hopV ${c.hopV} (rise ${(c.hopV ** 2 / 2 / c.gravity).toFixed(0)}, apex ${(c.hopV / c.gravity).toFixed(2)} s), hopV2 ${c.hopV2} (rise ${(c.hopV2 ** 2 / 2 / c.gravity).toFixed(0)}), mushV ${c.mushV} (rise ${(c.mushV ** 2 / 2 / c.gravity).toFixed(0)}, air ${mb.t.toFixed(2)} s), rescueV ${c.rescueV}`);
  console.log('| wind | rise px | air s (same level) | drift px | reach px same level | reach +80 up | reach −110 down |\n|---|---|---|---|---|---|---|');
  console.log(rows.join('\n'));
}
