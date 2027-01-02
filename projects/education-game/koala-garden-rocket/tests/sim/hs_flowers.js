#!/usr/bin/env node
// Mika's Garden Rocket — giant-flower placement + hit-area check (report-only; never edits game/js).
//   node tests/sim/hs_flowers.js [--rounds 400] [--ages 3,4,5,6,7] [--config '{…}'] [--live 40]      (BC_PATCH=… works too)
// Part 1 (static, fast): for every device shape (iphoneP 393×852, iphoneL 852×393, ipadP 820×1180, ipadL 1180×820 → logical) × age,
// builds --rounds rounds the way the world does (World._applyHomes → roundHomes with the content's k × m and random targets) and
// measures the VISUAL flower heads (IsleArt.isleBox: ±0.82·S, −0.52·S..+0.45·S around the disc centre; the thing on top to −itemH;
// stones = the same box × stoneScale) against
//   * each other within a flight (the 2–3 flowers the child chooses from) · stones of earlier flights · the rocket where it waits
//   * the keep boxes (speech bubble band, HUD) · the home / pad column (landscape: x < home.x1; portrait: the pad platform + rocket)
//   * the lantern vine box · the safe screen edges
// and the hit areas: points on flower A's visible head (the petal ellipse rx 0.78·S, ry 0.52·S up / 0.45·S down, minus the parts a
// flower in front (bigger y, drawn later) covers) → which isle the world's nearest-hit-circle rule gives (A / B / nothing).
// Part 2 (--live N sessions per age, the 'offc' child who taps petals / high on the thing): real World sessions; every press aimed at
// flower A that the world gives to flower B is counted.
'use strict';
const L = require('./lib');
const KG = L.KG, C = KG.Content, CFG0 = KG.CONFIG;
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const NR = +get('rounds', 400), AGES = get('ages', '3,4,5,6,7').split(',').map(Number), config = JSON.parse(get('config', '{}')), LIVE = +get('live', 40);
const VPS = ['iphoneP', 'iphoneL', 'ipadP', 'ipadL'];
const f1 = L.f1;
const over = (a, b) => Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) > 0 && Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) > 0
  ? Math.min(Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0)) : 0;   // overlap depth px (0 = apart)
const bx = b => ({ x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h });
function head(Lw, x, y, sc) {   // visual flower head box (+ the thing standing on the disc)
  const S = Lw.S * (sc || 1), top = sc && sc < 1 ? -0.52 * S : Math.min(-0.52 * S, -Lw.itemH);
  return { x0: x - 0.82 * S, x1: x + 0.82 * S, y0: y + top, y1: y + 0.45 * S };
}
function inEll(Lw, x, y, px, py) { const S = Lw.S, dx = (px - x) / (0.78 * S), dy = (py - y) / ((py < y ? 0.52 : 0.45) * S); return dx * dx + dy * dy <= 1; }
function hitOwner(Lw, list, px, py) {   // the world's _isleAt: nearest hit point within hitR
  let best = -1, bd = 1e9;
  list.forEach((h, i) => { const d = Math.hypot(px - h.x, py - (h.y - CFG0.hitLift * Lw.itemH)); if (d <= Lw.hitR && d < bd) { bd = d; best = i; } });
  return best;
}

function part1() {
  const rows = [];
  for (const vp of VPS) for (const age of AGES) {
    const w = L.mkWorld({ age, vp, seed: 1, config }), Lw = w.layout, cfg = w.cfg, rng = new KG.RNG(900 + age);
    const st = { flights: 0, pairs: 0, pairOver: 0, pairDepth: [], stoneOver: 0, stoneN: 0, rocketOver: 0, keep: 0, keepDepth: 0, home: 0, homeDepth: 0,
      vine: 0, edge: 0, edgeDepth: 0, relax: 0, pts: 0, toB: 0, toNone: 0, toA: 0, toBFlights: 0, flowers: 0 };
    const pool = KG.AGE_POOLS[age];
    for (let n = 0; n < NR; n++) {
      const r = C.makeRound(pool[n % pool.length], { age, lang: n % 2 ? 'vi' : 'en', rng, roundIndex: n % 4, level: n % 4, short: n % 4 > 1, usedKeys: [], prevRule: null });
      const rowsL = r.launches || r.rows;
      w.cur = Object.assign({}, r, { seed: rng.int(1, 1e9), launches: rowsL.map(row => row.map((q, i) => Object.assign({}, q, { i }))) });
      w.isles = [];
      w._applyHomes();
      const H = w._homes, stones = [];
      H.forEach((F, j) => {
        st.flights++; if (F.relax) st.relax++;
        const hs = F.homes.map(p => head(Lw, p.x, p.y));
        // rocket waiting at F.start (the pad for j = 0, else on stone j − 1)
        const rk = j === 0 ? bx(Lw.padBox) : null;   // j > 0: the rocket on stone j − 1, below
        hs.forEach((h, i) => {
          st.flowers++;
          for (let i2 = i + 1; i2 < hs.length; i2++) { st.pairs++; const d = over(h, hs[i2]); if (d > 0) { st.pairOver++; st.pairDepth.push(d); } }
          stones.forEach(s => { st.stoneN++; if (over(h, s) > 0) st.stoneOver++; });
          if (rk && over(h, rk) > 0) st.rocketOver++;
          Lw.keep.forEach(k => { const d = over(h, bx(k)); if (d > 0) { st.keep++; st.keepDepth = Math.max(st.keepDepth, d); } });
          const hd = Lw.portrait ? Math.max(over(h, bx(Lw.platformBox)), over(h, bx(Lw.padBox))) : Math.max(0, Lw.home.x1 - h.x0);
          if (hd > 0) { st.home++; st.homeDepth = Math.max(st.homeDepth, hd); }
          if (over(h, bx(Lw.vineBox)) > 0) st.vine++;
          const e = Math.max(Lw.ins.left - h.x0, h.x1 - (Lw.W - Lw.ins.right), Lw.ins.top - h.y0, 0);
          if (e > 0) { st.edge++; st.edgeDepth = Math.max(st.edgeDepth, e); }
        });
        // hit areas: a grid over each flower's visible petal ellipse
        let bad = false;
        F.homes.forEach((A, ai) => {
          const S = Lw.S;
          for (let gx = -0.78; gx <= 0.78; gx += 0.06) for (let gy = -0.52; gy <= 0.45; gy += 0.06) {
            const px = A.x + gx * S, py = A.y + gy * S;
            if (!inEll(Lw, A.x, A.y, px, py)) continue;
            if (F.homes.some((B, bi) => bi !== ai && B.y > A.y && inEll(Lw, B.x, B.y, px, py))) continue;   // hidden behind a front flower
            st.pts++;
            const o = hitOwner(Lw, F.homes, px, py);
            if (o === ai) st.toA++; else if (o < 0) st.toNone++; else { st.toB++; bad = true; }
          }
        });
        if (bad) st.toBFlights++;
        const T = F.homes[F.ti]; stones.push(head(Lw, T.x, T.y, cfg.stoneScale));
      });
      // the rocket docked on each stone vs the NEXT flight's flowers
      H.forEach((F, j) => { if (j + 1 < H.length) { const b = rocketBox(w, F.land); H[j + 1].homes.forEach(p => { if (over(head(Lw, p.x, p.y), b) > 0) st.rocketOver++; }); } });
    }
    rows.push({ vp, age, S: Lw.S, hitR: Lw.hitR, W: Lw.W, H: Lw.H, ...st, pairP: st.pairOver / Math.max(1, st.pairs) * 100, pairMed: L.pct(st.pairDepth, 0.5), pairMax: Math.max(0, ...st.pairDepth) });
  }
  return rows;
}
function rocketBox(w, p) {   // the rocket + Mika box standing at p (nozzle), axis aligned
  const b = w.layout.rocketBoxLocal;
  return { x0: p.x + b.x0, x1: p.x + b.x1, y0: p.y + b.y0, y1: p.y + b.y1 };
}

function part2() {
  const res = {};
  for (const age of AGES) {
    const R = res[age] = { taps: 0, petal: 0, toB: 0, toNone: 0, wrongFromMis: 0 };
    for (let s = 0; s < LIVE; s++) {
      const vp = VPS[s % VPS.length], w = L.mkWorld({ age, vp, seed: 3000 + s * 31 + age, config, lang: s % 2 ? 'vi' : 'en' });
      const kid = L.makeModel('offc', w, age, 77 + s);
      const aim = kid.aimAt.bind(kid);
      let want = null;
      kid.aimAt = m => { want = m.id; aim(m); };
      const pd = w.pointerDown.bind(w);
      w.pointerDown = (x, y) => {
        if (want && w.interactive) {
          const mt = w._isleAt(x, y); R.taps++;
          if (!mt) R.toNone++; else if (mt.m.id !== want) { R.toB++; if (!mt.m.target) R.wrongFromMis++; }
          want = null;
        }
        return pd(x, y);
      };
      w.newSession();
      let t = 0;
      while (w.state !== 'sessionDone' && t < 1500) { kid.step(1 / 30); w.update(1 / 30); t += 1 / 30; for (const e of w.drainEvents()) kid.onEvent(e); }
    }
  }
  return res;
}

const rows = part1();
const o = ['### Static placement (' + NR + ' rounds per device × age; config ' + JSON.stringify(config) + ')', '',
  '| device | age | S / hitR | flights (relaxed) | flower pairs overlapping % (median, max depth px) | flower × earlier stone overlaps | flower × waiting rocket | × bubble/HUD (max px) | × home/pad column (max px) | × vine | off safe edge (max px) | petal points → other flower % (flights with any %) | petal points → nothing % |',
  '|---|---|---|---|---|---|---|---|---|---|---|---|---|'];
for (const r of rows) o.push(`| ${r.vp} ${r.W}×${r.H} | ${r.age} | ${r.S} / ${f1(r.hitR)} | ${r.flights} (${r.relax}) | ${f1(r.pairP)} (${f1(r.pairMed)}, ${f1(r.pairMax)}) | ${r.stoneOver} / ${r.stoneN} | ${r.rocketOver} | ${r.keep} (${f1(r.keepDepth)}) | ${r.home} (${f1(r.homeDepth)}) | ${r.vine} | ${r.edge} (${f1(r.edgeDepth)}) | ${(r.toB / r.pts * 100).toFixed(2)} (${f1(r.toBFlights / r.flights * 100)}) | ${f1(r.toNone / r.pts * 100)} |`);
console.log(o.join('\n'));
if (LIVE > 0) {
  const p2 = part2(), q = ['', '### Live sessions, "taps high / off-centre" child (' + LIVE + ' per age)', '', '| age | aimed presses | → another flower % | → nothing % | → a wrong flower (counted as a miss) % |', '|---|---|---|---|---|'];
  for (const a in p2) { const R = p2[a]; q.push(`| ${a} | ${R.taps} | ${f1(R.toB / R.taps * 100)} | ${f1(R.toNone / R.taps * 100)} | ${f1(R.wrongFromMis / R.taps * 100)} |`); }
  console.log(q.join('\n'));
}
