// Functional QA runner: node tests/e2e/qa/run_all.js [input|settings|sessions …]
// Runs the QA suites (real touch on iPhone / iPad contexts), writes tests/out/qa/results.json and exits 1 when any P1
// check fails (P2 / P3 failures are reported, see docs/reports/qa_functional.md). ≈ 12–15 min for everything.
const L = require('./lib');
const SUITES = { input: require('./qa_input'), settings: require('./qa_settings'), sessions: require('./qa_sessions') };
(async () => {
  const pick = process.argv.slice(2).filter(a => SUITES[a]);
  const names = pick.length ? pick : Object.keys(SUITES);
  await L.up();
  const all = [];
  for (const n of names) {
    console.log(`\n== ${n}`);
    const C = L.makeChecker(n);
    const t0 = Date.now();
    try { await SUITES[n].run(C.check, C.info); } catch (e) { console.error(e); C.check('P1', `${n} suite crashed`, false, String(e.stack || e)); }
    console.log(`   (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
    all.push(...C.results);
  }
  await L.down();
  require('fs').writeFileSync(require('path').join(L.OUT, 'results.json'), JSON.stringify(all, null, 1));
  const fails = p => all.filter(r => r.pri === p && r.ok === false);
  console.log(`\nP1 failed: ${fails('P1').length} · P2 failed: ${fails('P2').length} · P3 failed: ${fails('P3').length} · checks: ${all.filter(r => r.pri !== 'info').length}`);
  for (const p of ['P1', 'P2', 'P3']) for (const r of fails(p)) console.log(`  ${p}  ${r.suite}: ${r.name}`);
  process.exit(fails('P1').length ? 1 : 0);
})();
