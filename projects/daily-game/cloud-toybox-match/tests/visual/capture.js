// Visual capture for the art-direction review of Nimbi's Toybox Tunes.
// Usage: node tests/visual/capture.js [outDir|-] [sections]
//   sections (comma list, default all): screens, zones, transition, motion, custom, cb, faces
// Output: tests/visual/out/ (gitignored). Serves game/ with a tiny node http server (like tests/e2e/smoke.js),
// freezes the game (speed 0) and steps it exactly with Game.step(1/120) so every frame is deterministic.
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');

const GAME = path.join(__dirname, '..', '..', 'game');
const OUT = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : path.join(__dirname, 'out');
const ONLY = (process.argv[3] || 'all').split(',');
const want = s => ONLY.includes('all') || ONLY.includes(s);
fs.mkdirSync(OUT, { recursive: true });

const SIZES = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  iphone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ipadL: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ipadP: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
};
const ZONES = ['shelf', 'blocks', 'plush', 'treasure'];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = path.join(GAME, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
});

// ---- in-page helpers ----------------------------------------------------------------------------
const HELPERS = () => {
  window.__adv = (sec) => {          // advance the frozen game exactly `sec` seconds
    const G = NTT.Game, h = 1 / 120, n = Math.max(1, Math.round(sec / h));
    for (let i = 0; i < n; i++) { G.step(h); G.renderer.update(h); }
  };
  window.__freeze = () => { NTT.debug.setSpeed(0); };
  window.__until = (pred, max = 30) => {
    const G = NTT.Game, h = 1 / 120; let t = 0;
    while (!pred() && t < max) { G.step(h); G.renderer.update(h); t += h; }
    return t;
  };
  window.__pair = (same) => {
    const cs = NTT.debug.world.cards, d = cs.map((c, i) => [c, i]).filter(([c]) => c.state === 'down');
    for (const [a, i] of d) for (const [b, j] of d) if (i < j && (a.kind === b.kind) === same) return [i, j];
    return null;
  };
  // find the index of the face-down card farthest right (long hop) and its twin
  window.__far = () => { const cs = NTT.debug.world.cards; let best = -1, bx = -1; cs.forEach((c, i) => { if (c.state === 'down' && c.x > bx) { bx = c.x; best = i; } }); return best; };
  window.__twin = (i) => { const cs = NTT.debug.world.cards, k = cs[i].kind; return cs.findIndex((c, j) => j !== i && c.kind === k && c.state === 'down'); };
  window.__allUp = () => { for (const c of NTT.debug.world.cards) { c.state = 'up'; c._ft = 1; c._fl = 1; c.seen = true; c.flip = 1; c.prevFlip = 1; c.lift = 0; c.prevLift = 0; } const R = NTT.Game.renderer; R.ribbon = null; R.banner = null; R.gravSign = null; };
};

let page, shotN = 0;
const errors = [];
async function frame() { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); }
async function shot(name) { await frame(); await page.screenshot({ path: path.join(OUT, name + '.png') }); shotN++; }
async function ev(fn, arg) { return page.evaluate(fn, arg); }
async function open(ctx, base, q) {
  page = await ctx.newPage();
  page.on('pageerror', e => errors.push(String(e)));
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await page.goto(base + q);
  await page.waitForFunction(() => window.NTT && NTT.debug && NTT.Game && NTT.Game.mode !== 'boot', null, { timeout: 15000 });
  await page.evaluate(HELPERS);
  await page.waitForTimeout(400);
}
async function contact(ctx, name, files, cols, label) {
  const imgs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  const p = await ctx.newPage({ viewport: { width: 1400, height: 900 } });
  await p.setContent(`<body style="margin:0;background:#222;font:14px sans-serif;color:#fff">
    <div style="padding:6px">${label}</div>
    <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:4px;padding:4px">
    ${imgs.map((s, i) => `<div style="position:relative"><img src="${s}" style="width:100%;display:block"><span style="position:absolute;left:4px;top:2px;background:#000a;padding:1px 4px">${i}</span></div>`).join('')}
    </div></body>`);
  await p.waitForTimeout(200);
  await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
  await p.close();
  files.forEach(f => fs.unlinkSync(f));
  shotN++;
}
async function clipShot(file, clip) { await frame(); await page.screenshot({ path: file, clip }); }
async function toClip(x, y, w, h) {
  return ev(([x, y, w, h]) => { const R = NTT.Game.renderer, s = R.cssScale; return { x: Math.max(0, (x + R.ox) * s), y: Math.max(0, (y + R.oy) * s), width: w * s, height: h * s }; }, [x, y, w, h]);
}
async function seq(ctx, name, n, stepSec, clipFn, cols, label) {
  const files = [];
  for (let i = 0; i < n; i++) { const f = path.join(OUT, `_${name}_${i}.png`); await clipShot(f, await clipFn(i)); files.push(f); await ev(s => window.__adv(s), stepSec); }
  await contact(ctx, name, files, cols, label);
}
async function hideRotate() { await ev(() => { NTT.Game._rotOk = true; const r = document.getElementById('rotate'); if (r) r.classList.add('hidden'); }); }
// open on the title, freeze, then start the run ourselves so the falling deal can be stepped from t = 0
async function startFrozen(ctx, base, q, toPlaying = true) {
  await open(ctx, base, q); await hideRotate();
  await ev(() => { window.__freeze(); NTT.debug.startGame(); NTT.Game._rotOk = true; });
  if (toPlaying) { await ev(() => window.__until(() => NTT.debug.world.phase === 'playing', 30)); await ev(() => window.__adv(0.6)); }
}
// photo-like test PNGs (gradients + noise + soft blobs), made in a page canvas
async function photoPngs(ctx) {
  const tp = await ctx.newPage();
  const pngs = await tp.evaluate(() => {
    let s = 7; const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); f(g, w, h);
      const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (r() - 0.5) * 26; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
      return c.toDataURL('image/png').split(',')[1]; };
    const blob = (g, x, y, rad, col) => { const gr = g.createRadialGradient(x - rad * 0.3, y - rad * 0.3, rad * 0.1, x, y, rad); gr.addColorStop(0, col[0]); gr.addColorStop(1, col[1]); g.fillStyle = gr; g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill(); };
    // a "pet photo": blurry garden background, a ginger cat face
    const pet = mk(800, 600, (g, w, h) => { const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#7fa86a'); bg.addColorStop(1, '#3c5a30'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 30; i++) blob(g, r() * w, r() * h, 20 + r() * 60, ['rgba(220,240,180,.5)', 'rgba(60,90,40,0)']);
      blob(g, 400, 330, 200, ['#f4b46a', '#b8652a']); g.fillStyle = '#b8652a'; g.beginPath(); g.moveTo(250, 220); g.lineTo(270, 90); g.lineTo(350, 170); g.fill(); g.beginPath(); g.moveTo(550, 220); g.lineTo(530, 90); g.lineTo(450, 170); g.fill();
      blob(g, 330, 300, 30, ['#e8f27a', '#5b7a10']); blob(g, 470, 300, 30, ['#e8f27a', '#5b7a10']); g.fillStyle = '#111'; g.fillRect(324, 280, 12, 40); g.fillRect(464, 280, 12, 40);
      blob(g, 400, 380, 18, ['#f7a0a8', '#c06070']); });
    // a "kid's drawing"/toy photo for the note pair: red ball on a wooden table
    const toy = mk(500, 500, (g, w, h) => { g.fillStyle = '#d8c3a0'; g.fillRect(0, 0, w, h); g.fillStyle = '#a57a48'; g.fillRect(0, 330, w, 170);
      g.fillStyle = 'rgba(0,0,0,.25)'; g.beginPath(); g.ellipse(260, 420, 150, 30, 0, 0, 7); g.fill(); blob(g, 250, 280, 150, ['#ff7a6a', '#a01818']);
      g.strokeStyle = '#ffe05a'; g.lineWidth = 18; g.beginPath(); g.arc(250, 280, 150, -0.6, 0.6); g.stroke(); });
    // a "landscape photo" background: sky, sun, hills, a lake
    const land = mk(1600, 900, (g, w, h) => { const sky = g.createLinearGradient(0, 0, 0, h * 0.6); sky.addColorStop(0, '#3d7fd6'); sky.addColorStop(1, '#f2d7a8'); g.fillStyle = sky; g.fillRect(0, 0, w, h);
      blob(g, 1200, 200, 90, ['#fffbe0', 'rgba(255,230,160,0)']);
      for (let k = 0; k < 3; k++) { g.fillStyle = ['#7c9a6a', '#58804a', '#3a5f34'][k]; g.beginPath(); g.moveTo(0, h); for (let x = 0; x <= w; x += 40) g.lineTo(x, 480 + k * 80 + Math.sin(x / (200 + k * 70) + k) * 60); g.lineTo(w, h); g.fill(); }
      g.fillStyle = '#5f9fd0'; g.beginPath(); g.ellipse(600, 800, 420, 70, 0, 0, 7); g.fill(); });
    return [pet, toy, land];
  });
  await tp.close();
  return pngs;
}

server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await chromium.launch();
  try {
    // ================= 1. every screen at 4 sizes =================
    if (want('screens')) for (const [sz, opt] of Object.entries(SIZES)) {
      const ctx = await b.newContext(opt);
      await open(ctx, base, '?mute=1&seed=1');
      await page.waitForTimeout(2200);
      await shot(`scr_${sz}_title`);
      for (const [btn, scr, id] of [['#btnHow', 'how', 'How'], ['#btnSettings', 'settings', 'Settings'], ['#btnCustomize', 'custom', 'Custom']]) {
        await page.click(btn); await page.waitForTimeout(450);
        await shot(`scr_${sz}_${scr}`);
        await page.click(`#scr${id} .btn-back`); await page.waitForTimeout(300);
      }
      await ev(() => { window.__freeze(); NTT.debug.startGame(); NTT.Game._rotOk = true; });
      await hideRotate();
      await ev(() => { window.__until(() => NTT.debug.world.phase === 'playing', 30); window.__adv(0.8); });
      await ev(() => { const i = window.__far(); NTT.debug.tap(i); window.__adv(0.9); });
      await shot(`scr_${sz}_playing`);
      await ev(() => NTT.Game.pause()); await page.waitForTimeout(450);
      await shot(`scr_${sz}_pause`);
      await ev(() => { NTT.Game.resume(); NTT.debug.setTimeLeft(0.02, true); window.__adv(1.0); });
      await shot(`scr_${sz}_timesup`);
      await ev(() => window.__until(() => NTT.debug.mode === 'over', 10));
      await page.waitForTimeout(900);
      await shot(`scr_${sz}_over`);
      await ctx.close();
    }

    // ================= 2. each zone: falling deal (+ gravity sign), peek, play =================
    if (want('zones')) for (const sz of ['desk', 'iphone', 'ipadL', 'ipadP']) {
      const ctx = await b.newContext(SIZES[sz]);
      for (let lv = 0; lv < 4; lv++) {
        if ((sz === 'ipadL' || sz === 'ipadP') && lv !== 3) continue;
        await startFrozen(ctx, base, `?mute=1&seed=1&level=${lv}`, false);
        await ev(() => window.__adv(0.35)); await shot(`zone_${sz}_${lv}${ZONES[lv]}_deal_a`);
        await ev(() => window.__adv(0.45)); await shot(`zone_${sz}_${lv}${ZONES[lv]}_deal_b`);
        await ev(() => { window.__until(() => NTT.debug.world.phase === 'peek', 20); window.__adv(0.5); });
        await shot(`zone_${sz}_${lv}${ZONES[lv]}_peek`);
        await ev(() => { window.__until(() => NTT.debug.world.phase === 'playing', 20); window.__adv(0.6); const i = window.__far(); NTT.debug.tap(i); window.__adv(0.9); });
        await shot(`zone_${sz}_${lv}${ZONES[lv]}_play`);
        await page.close();
      }
      await ctx.close();
    }

    // ================= 3. zone transition (Top Shelf → Block Bin) + level clear confetti =================
    if (want('transition')) for (const sz of ['desk', 'iphone']) {
      const ctx = await b.newContext(SIZES[sz]);
      await startFrozen(ctx, base, '?mute=1&seed=1&level=0');
      const full = { x: 0, y: 0, width: SIZES[sz].viewport.width, height: SIZES[sz].viewport.height };
      await ev(() => { NTT.debug.setBot(true, 1); window.__until(() => NTT.debug.world.phase === 'clear', 90); NTT.debug.setBot(false); });
      await seq(ctx, `clear_${sz}`, 8, 0.2, async () => full, 4, `Level clear (banner + confetti), 200 ms per frame (${sz})`);
      await ev(() => window.__until(() => NTT.debug.world.level >= 1, 10));
      await seq(ctx, `transition_${sz}`, 8, 0.2, async () => full, 4, `"Down we go": Top Shelf → Block Bin, 200 ms per frame (${sz})`);
      await page.close(); await ctx.close();
    }

    // ================= 4. motion contact sheets =================
    if (want('motion')) {
      const ctx = await b.newContext(SIZES.desk);
      const full = { x: 0, y: 0, width: 1280, height: 720 };
      for (const [lv, lab] of [[1, 'floaty'], [2, 'heavy']]) {
        await startFrozen(ctx, base, `?mute=1&seed=1&level=${lv}`);
        await ev(() => window.__adv(1.5));
        const far = await ev(() => window.__far());
        await ev(i => NTT.debug.tap(i), far);
        const T = await ev(() => (NTT.debug.world.mango.hop && NTT.debug.world.mango.hop.T) || 0.5);
        // track Nimbi's positions too (numeric arc check)
        const arc = await ev(T => { const m = NTT.debug.world.mango, pts = []; for (let i = 0; i <= 10; i++) { pts.push([+m.x.toFixed(0), +m.y.toFixed(0), m.state, +(m.squash || 0).toFixed(2)]); window.__adv(T / 10); } return pts; }, T);
        fs.writeFileSync(path.join(OUT, `motion_hop_${lab}_arc.json`), JSON.stringify({ T, arc }));
        await page.close();
        await startFrozen(ctx, base, `?mute=1&seed=1&level=${lv}`);
        await ev(() => window.__adv(1.5));
        await ev(i => NTT.debug.tap(i), far);
        const hc = await toClip(90, 56, 830, 250);
        await seq(ctx, `motion_hop_${lab}`, 10, T / 8, async () => hc, 2, `Nimbi hops to the far card in the ${lab} zone, ${(T / 8 * 1000).toFixed(0)} ms per frame (hop T=${T.toFixed(2)} s)`);
        if (lv === 1) {
          const twin = await ev(i => window.__twin(i), far);
          await ev(i => NTT.debug.tap(i), twin); await ev(() => window.__adv(0.1));
          const mc = await toClip(0, 60, 960, 420);
          await seq(ctx, 'motion_match', 12, 0.1, async () => mc, 3, 'Match (floaty) → notes arc into Tinka, 100 ms per frame');
          await ev(() => window.__adv(1.5));
          const w = await ev(() => window.__pair(false));
          const card = await ev(i => { const c = NTT.debug.world.cards[i]; return [c.x, c.y, c.w, c.h]; }, w[0]);
          const cClip = await toClip(card[0] - 50, card[1] - 50, card[2] + 100, card[3] + 100);
          await ev(i => NTT.debug.tap(i), w[0]); await ev(() => window.__adv(0.5));
          await ev(i => NTT.debug.tap(i), w[1]); await ev(() => window.__adv(0.12));
          await seq(ctx, 'motion_miss', 12, 1 / 25, async () => cClip, 6, 'Wrong pair wiggle (card A), 40 ms per frame');
          // chord: two matches back to back while the first notes still fly
          await ev(() => window.__adv(2.0));
          const two = await ev(() => { const cs = NTT.debug.world.cards, seen = {}, out = []; cs.forEach((c, i) => { if (c.state !== 'down') return; (seen[c.kind] = seen[c.kind] || []).push(i); }); for (const k in seen) if (seen[k].length === 2) out.push(seen[k]); return out.slice(0, 2); });
          await ev(p => { NTT.debug.tap(p[0][0]); window.__adv(0.45); NTT.debug.tap(p[0][1]); window.__adv(0.45); NTT.debug.tap(p[1][0]); window.__adv(0.45); NTT.debug.tap(p[1][1]); window.__adv(0.05); }, two);
          const chords = await ev(() => NTT.debug.world.stats.chords);
          await seq(ctx, 'motion_chord', 6, 0.15, async () => full, 2, `Chord popup (stats.chords=${chords}), 120 ms per frame`);
        }
        await page.close();
      }
      // game over: Nimbi + Tinka fall asleep
      await startFrozen(ctx, base, '?mute=1&seed=1&level=2');
      await ev(() => { NTT.debug.setTimeLeft(0.02, true); window.__adv(0.05); });
      await seq(ctx, 'motion_sleep', 6, 0.3, async () => full, 3, 'Wound down → Nimbi and Tinka fall asleep, 200 ms per frame');
      await page.close(); await ctx.close();
    }

    // ================= 5. custom pictures =================
    if (want('custom')) for (const sz of ['iphone', 'desk']) {
      const ctx = await b.newContext(SIZES[sz]);
      const pngs = await photoPngs(ctx);
      const files = pngs.map((p, i) => { const f = path.join(OUT, `_custom_${sz}_${i}.png`); fs.writeFileSync(f, Buffer.from(p, 'base64')); return f; });
      await open(ctx, base, '?mute=1&seed=1');
      await page.click('#btnCustomize'); await page.waitForTimeout(400);
      const n = (await page.$$('#slotGrid .slot [data-act=pick]')).length;
      for (let i = 0; i < n; i++) {
        const [fc] = await Promise.all([page.waitForEvent('filechooser'), (await page.$$('#slotGrid .slot [data-act=pick]'))[i].click()]);
        await fc.setFiles(files[i % files.length]); await page.waitForTimeout(900);
      }
      await shot(`custom_${sz}_screen_filled`);
      await page.goto(base + '?mute=1&seed=1&level=1');
      await page.waitForFunction(() => NTT.debug && NTT.Game && NTT.Game.mode === 'title', null, { timeout: 15000 });
      await page.evaluate(HELPERS); await hideRotate();
      await ev(() => { window.__freeze(); NTT.debug.startGame(); NTT.Game._rotOk = true; window.__until(() => NTT.debug.world.phase === 'peek'); window.__adv(0.4); });
      await hideRotate();
      await shot(`custom_${sz}_peek`);
      await ev(() => { window.__until(() => NTT.debug.world.phase === 'playing'); window.__adv(1); });
      const cp = await ev(() => { const cs = NTT.debug.world.cards; const a = cs.findIndex(c => c.kind === 'custom'); const b2 = cs.findIndex((c, j) => j !== a && c.kind === 'custom'); return [a, b2]; });
      if (cp[0] >= 0) { await ev(i => NTT.debug.tap(i), cp[0]); await ev(() => window.__adv(0.9)); }
      await shot(`custom_${sz}_play`);
      if (cp[0] >= 0) { await ev(i => NTT.debug.tap(i), cp[1]); await ev(() => window.__adv(0.4)); await shot(`custom_${sz}_match`); }
      files.forEach(f => fs.unlinkSync(f));
      await ctx.close();
    }

    // ================= 6. colour-blind / greyscale on the 6×4 board, all 12 notes up =================
    if (want('cb')) for (const sz of ['desk', 'iphone']) {
      const ctx = await b.newContext(SIZES[sz]);
      await startFrozen(ctx, base, '?mute=1&seed=1&level=3');
      await ev(() => { window.__allUp(); window.__adv(0.05); }); await page.waitForTimeout(700);
      await ev(() => document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>`));
      const clip = await toClip(170, 66, 740, 410);
      const files = [];
      for (const [n, f] of [['normal', 'none'], ['grey', 'grayscale(1)'], ['deuter', 'url(#deut)'], ['protan', 'url(#prot)']]) {
        await ev(f => { document.getElementById('game').style.filter = f; }, f);
        const fp = path.join(OUT, `_cb_${sz}_${n}.png`); await clipShot(fp, clip); files.push(fp);
      }
      await ev(() => { document.getElementById('game').style.filter = 'none'; });
      await contact(ctx, `cb_${sz}`, files, 2, `Treasure 6×4, all 12 notes face up (${sz}): normal, greyscale, deuteranopia, protanopia`);
      await ctx.close();
    }

    // ================= 7. note faces at the smallest real card size (iPhone, 6×4), device pixels =================
    if (want('faces')) {
      const ctx = await b.newContext(SIZES.iphone);
      await startFrozen(ctx, base, '?mute=1&seed=1&level=3');
      await ev(() => { window.__allUp(); window.__adv(0.05); }); await page.waitForTimeout(700);
      const cards = await ev(() => NTT.debug.world.cards.map(c => [c.x, c.y, c.w, c.h, c.kind]));
      const info = await ev(() => ({ s: NTT.Game.renderer.cssScale, dpr: devicePixelRatio }));
      const done = {}, files = [];
      for (const c of cards) { if (done[c[4]]) continue; done[c[4]] = 1;
        const f = path.join(OUT, `_face_${c[4]}.png`); await clipShot(f, await toClip(c[0] - 3, c[1] - 3, c[2] + 6, c[3] + 6)); files.push(f); }
      const cw = cards[0][2] * info.s;
      fs.writeFileSync(path.join(OUT, 'faces_info.json'), JSON.stringify({ cardCssW: cw, cardCssH: cards[0][3] * info.s, dpr: info.dpr, kinds: Object.keys(done) }));
      // contact sheet at 1:1 CSS size (what the eye really sees) — grid with small images
      const imgs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
      const p = await ctx.newPage();
      await p.setViewportSize({ width: 844, height: 390 });
      await p.setContent(`<body style="margin:0;background:#333;color:#fff;font:10px sans-serif"><div style="display:flex;flex-wrap:wrap;gap:6px;padding:6px">${imgs.map((s, i) => `<div><img src="${s}" style="width:${cw + 6 * info.s}px;display:block"><span>${Object.keys(done)[i]}</span></div>`).join('')}</div>
        <div style="display:flex;flex-wrap:wrap;gap:6px;padding:6px;filter:grayscale(1)">${imgs.map(s => `<img src="${s}" style="width:${cw + 6 * info.s}px;display:block">`).join('')}</div></body>`);
      await p.waitForTimeout(200);
      await p.screenshot({ path: path.join(OUT, 'faces_iphone_6x4.png') }); shotN++;
      await p.close(); files.forEach(f => fs.unlinkSync(f));
      await ctx.close();
    }
  } catch (e) {
    console.error(e); process.exitCode = 1;
  } finally {
    await b.close();
    server.close();
  }
  console.log('captured', shotN, 'images into', OUT);
  if (errors.length) console.log('page errors:\n  ' + [...new Set(errors)].slice(0, 20).join('\n  '));
});
