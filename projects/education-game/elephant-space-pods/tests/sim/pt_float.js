#!/usr/bin/env node
// Input-feel probe (report-only): how often a child's 2nd turn-over tap lands while the 1st pod is still afloat
// (c.hop > 0.5 px or c._air set), the gap between the two turn-overs, and the time from a turn-over tap until the face
// is readable (open ≥ 0.95). Runs the same child models + seeds against this game and, optionally, another game folder.
//   node tests/sim/pt_float.js [--n 40] [--ages 3,4] [--other ../panda-dino-stones] [--config '{…}']
'use strict';
const path = require('path');
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const n = +get('n', 40), ages = get('ages', '3,4').split(',').map(Number), config = JSON.parse(get('config', '{}'));
const drivers = get('drivers', 'typical,toddler,careful4,spammer,slow3').split(',');

function probe(dir, label) {
  const L = require(path.resolve(dir, 'tests/sim/lib.js'));
  const P = (L.SP || L.BS).World.prototype, orig = P.pointerDown;
  let st = null;
  P.pointerDown = function (x, y) {
    const before = this.open.length, other = before === 1 ? this.cardById(this.open[0]) : null;
    const r = orig.call(this, x, y);
    if (!st || typeof r !== 'number' && typeof r !== 'string') return r;
    const c = this.cardById(r);
    if (c && this.open.length > before && c.state === 'up') {
      if (other) {
        st.second++;
        if ((other.hop || 0) > 0.5 || other._air) st.whileAfloat++;
        if (other._openOpenAt == null || other.open < 0.95) st.beforeReadable++;
        { const g = this.time - other._tapAt; if (Number.isFinite(g)) st.gaps.push(g); }
      }
      c._tapAt = this.time;
    }
    return r;
  };
  const out = {};
  for (const d of drivers) for (const a of ages) {
    st = { second: 0, whileAfloat: 0, beforeReadable: 0, gaps: [], sess: [] };
    for (let i = 0; i < n; i++) {
      const vp = ['iphoneP', 'iphoneL', 'ipadL', 'ipadP'][i % 4];
      const m = L.runSession({ age: a, lang: i % 2 ? 'vi' : 'en', vp, driver: d, seed: 9100 + i, config: label === 'this' ? config : {} });
      st.sess.push(m.sessionTime || m.simTime);
    }
    out[d + ' ' + a] = { second: st.second, afloat: st.whileAfloat / st.second, gapP50: L.pct(st.gaps, 0.5), gapP10: L.pct(st.gaps, 0.1), ses: L.mean(st.sess), sesP90: L.pct(st.sess, 0.9) };
  }
  P.pointerDown = orig;
  return out;
}
const A = probe(path.join(__dirname, '..', '..'), 'this');
const other = get('other', null), B = other ? probe(path.resolve(__dirname, '..', '..', other), 'other') : null;
console.log('driver age | 2nd turns | 2nd tap while 1st afloat | gap p10/p50 s | session mean/p90' + (B ? ' || other: afloat | gap p50 | session mean/p90' : ''));
for (const k of Object.keys(A)) {
  const a = A[k], b = B && B[k];
  console.log(`${k} | ${a.second} | ${(100 * a.afloat).toFixed(1)}% | ${a.gapP10.toFixed(2)}/${a.gapP50.toFixed(2)} | ${a.ses.toFixed(0)}/${a.sesP90.toFixed(0)}` +
    (b ? ` || ${(100 * b.afloat).toFixed(1)}% | ${b.gapP50.toFixed(2)} | ${b.ses.toFixed(0)}/${b.sesP90.toFixed(0)}` : ''));
}
