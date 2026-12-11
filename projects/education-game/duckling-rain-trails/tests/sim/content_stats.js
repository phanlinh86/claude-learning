#!/usr/bin/env node
// Bibi's Rain Trails — content statistics (report-only): per age × topic, over many generated chapters (4 rounds each, the
// way the world calls makeRound with `prev` = the last round's answers): validity, paths per step, asked values (variety +
// back-to-back repeats), how often the right path is in each row / column, path length (picture px), strokes, the smallest
// gap between two paths, colours, count N, make time.
//   node tests/sim/content_stats.js [chapters=200]
'use strict';
const L = require('./lib'); const RT = L.RT, C = RT.Content;
const N = +(process.argv[2] || 200);
const out = ['| age | topic | rounds | invalid | paths per step | distinct asked | asked again back to back % | right path position % | path px mean [min–max] | strokes max | min gap px | colours | count N | ms / round |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
let bad = 0;
for (const age of [3, 4, 5, 6, 7]) for (const topic of C.TOPICS) {
  const st = { n: 0, invalid: 0, np: new Set(), asked: {}, rep: 0, len: [], strokes: 0, gap: 1e9, cols: {}, N: [], ms: 0, pos: {} };
  for (let c = 0; c < N; c++) {
    const rng = new RT.RNG(9000 + c * 13 + age);
    let prev = null, last = null;
    for (let ri = 0; ri < 4; ri++) {
      const t0 = process.hrtime.bigint();
      const r = C.makeRound(topic, { age, lang: c % 2 ? 'vi' : 'en', rng, roundIndex: ri, prev });
      st.ms += Number(process.hrtime.bigint() - t0) / 1e6;
      st.n++;
      if (C.validate(r)) { st.invalid++; bad++; }
      r.steps.forEach((s, si) => {
        st.np.add(s.paths.length);
        const a = String(s.nameValue);
        st.asked[a] = (st.asked[a] || 0) + 1;
        if (a === last && topic !== 'size') st.rep++;
        last = a;
        if (s.paths.length > 1) { const i = s.paths.findIndex(p => p.right); st.pos[s.paths.length + ':' + i] = (st.pos[s.paths.length + ':' + i] || 0) + 1; }
        const built = s.paths.map(p => RT.Trace.path(p.spec));
        built.forEach((p, i) => { st.len.push(p.len); st.strokes = Math.max(st.strokes, p.strokes.length); for (let j = 0; j < i; j++) st.gap = Math.min(st.gap, RT.Trace.minDist(p, built[j])); });
        s.paths.forEach(p => { if (p.color) st.cols[p.color] = 1; });
        if (s.count) st.N.push(s.count);
        void si;
      });
      prev = r.answers;
    }
  }
  const nMax = Math.max(...st.np), pos = [];
  for (let i = 0; i < nMax; i++) { const k = nMax + ':' + i, tot = Object.keys(st.pos).filter(x => x.startsWith(nMax + ':')).reduce((s, x) => s + st.pos[x], 0); pos.push(((st.pos[k] || 0) / Math.max(1, tot) * 100).toFixed(0)); }
  out.push(`| ${age} | ${topic} | ${st.n} | ${st.invalid} | ${[...st.np].sort().join('/')} | ${Object.keys(st.asked).length} | ${(st.rep / (2 * st.n) * 100).toFixed(1)} | ${pos.join('/')} | ${L.mean(st.len).toFixed(0)} [${Math.min(...st.len).toFixed(0)}–${Math.max(...st.len).toFixed(0)}] | ${st.strokes} | ${st.gap.toFixed(0)} | ${Object.keys(st.cols).sort().join(' ')} | ${st.N.length ? Math.min(...st.N) + '–' + Math.max(...st.N) : ''} | ${(st.ms / st.n).toFixed(2)} |`);
}
console.log(out.join('\n'));
console.log(bad ? `\n${bad} INVALID rounds` : '\nall rounds valid');
process.exit(bad ? 1 : 0);
