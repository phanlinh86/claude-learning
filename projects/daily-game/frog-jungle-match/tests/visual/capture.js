// Visual capture for the art-direction review of Mango's Firefly Match.
// Usage: node tests/visual/capture.js [outDir|-] [sections]
//   sections (comma list, default all): screens, tod, glimpse, clear, motion, custom, cb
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
  ipadP: { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
};
const TOD = { morning: 1.0, sunset: 0.4, night: 0.12 };   // fraction of timeLimit left
const SEASONS = ['spring', 'summer', 'autumn', 'winter'];

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = path.join(GAME, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
});

// ---- in-page helpers ----------------------------------------------------------------------------
const HELPERS = () => {
  window.__adv = (sec) => {          // advance the frozen game exactly `sec` seconds
    const G = MFM.Game, h = 1 / 120, n = Math.max(1, Math.round(sec / h));
    for (let i = 0; i < n; i++) { G.step(h); G.renderer.update(h); }
  };
  window.__freeze = () => { MFM.debug.setSpeed(0); };
  window.__until = (pred, max = 30) => {
    const G = MFM.Game, h = 1 / 120; let t = 0;
    while (!pred() && t < max) { G.step(h); G.renderer.update(h); t += h; }
    return t;
  };
  window.__pair = (same) => {
    const cs = MFM.debug.world.cards, d = cs.map((c, i) => [c, i]).filter(([c]) => c.state === 'down');
    for (const [a, i] of d) for (const [b, j] of d) if (i < j && (a.kind === b.kind) === same) return [i, j];
    return null;
  };
  window.__tod = (k) => { const w = MFM.debug.world; MFM.debug.setTimeLeft(w.timeLimit * k, true); };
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
  await page.waitForFunction(() => window.MFM && MFM.debug && MFM.Game && MFM.Game.mode !== 'boot', null, { timeout: 15000 });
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
  return ev(([x, y, w, h]) => { const R = MFM.Game.renderer, s = R.cssScale; return { x: Math.max(0, (x + R.ox) * s), y: Math.max(0, (y + R.oy) * s), width: w * s, height: h * s }; }, [x, y, w, h]);
}
async function seq(ctx, name, n, stepSec, clipFn, cols, label) {
  const files = [];
  for (let i = 0; i < n; i++) { const f = path.join(OUT, `_${name}_${i}.png`); await clipShot(f, await clipFn(i)); files.push(f); await ev(s => window.__adv(s), stepSec); }
  await contact(ctx, name, files, cols, label);
}
async function hideRotate() { await ev(() => { MFM.Game._rotOk = true; const r = document.getElementById('rotate'); if (r) r.classList.add('hidden'); }); }
async function startFrozen(ctx, base, q) {
  await open(ctx, base, q); await hideRotate();
  await ev(() => window.__freeze());
  await ev(() => window.__until(() => MFM.debug.world.phase === 'playing', 30));
  await ev(() => window.__adv(0.6));
}

server.listen(0, '127.0.0.1', async () => {
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  const b = await chromium.launch();
  try {
    // ================= 1. every screen at 3 sizes =================
    if (want('screens')) for (const [sz, opt] of Object.entries(SIZES)) {
      const ctx = await b.newContext(opt);
      await open(ctx, base, '?mute=1&seed=7');
      await page.waitForTimeout(2200);
      await shot(`scr_${sz}_title`);
      for (const [btn, scr, id] of [['#btnHow', 'how', 'How'], ['#btnSettings', 'settings', 'Settings'], ['#btnCustomize', 'custom', 'Custom']]) {
        await page.click(btn); await page.waitForTimeout(450);
        await shot(`scr_${sz}_${scr}`);
        await page.click(`#scr${id} .btn-back`); await page.waitForTimeout(300);
      }
      await page.goto(base + '?mute=1&seed=7&autostart=1');
      await page.waitForFunction(() => MFM.debug && MFM.debug.world && MFM.Game.mode === 'playing', null, { timeout: 20000 });
      await page.evaluate(HELPERS); await hideRotate();
      await page.waitForFunction(() => MFM.debug.world.phase === 'peek', null, { timeout: 20000 });
      await page.waitForTimeout(500); await shot(`scr_${sz}_peek`);
      await page.waitForFunction(() => MFM.debug.world.phase === 'playing', null, { timeout: 20000 });
      await page.waitForTimeout(300);
      await shot(`scr_${sz}_playing`);
      await ev(() => MFM.Game.pause()); await page.waitForTimeout(400);
      await shot(`scr_${sz}_pause`);
      await ev(() => MFM.Game.resume());
      await ev(() => { MFM.debug.setTimeLeft(0.05, true); });
      await page.waitForTimeout(900); await shot(`scr_${sz}_timesup`);
      await page.waitForFunction(() => MFM.debug.mode === 'over', null, { timeout: 15000 });
      await page.waitForTimeout(800);
      await shot(`scr_${sz}_over`);
      await ctx.close();
    }

    // ================= 2. every season × morning / sunset / night =================
    if (want('tod')) for (const sz of ['desk', 'iphone', 'ipadP']) {
      const ctx = await b.newContext(SIZES[sz]);
      for (let lv = 0; lv < 4; lv++) {
        if (sz === 'ipadP' && lv !== 2) continue;   // portrait: one season is enough
        await startFrozen(ctx, base, `?mute=1&seed=${11 + lv}&autostart=1&level=${lv}`);
        // open one card so a lit face-up card shows at every time of day
        const pr = await ev(() => window.__pair(false));
        for (const [tod, k] of Object.entries(TOD)) {
          await ev(k => { window.__tod(k); window.__adv(0.05); }, k);
          await ev(() => { MFM.Game.renderer.ribbon = null; });
          if (tod === 'night') { await ev(i => MFM.debug.tap(i), pr[0]); await ev(() => window.__adv(0.6)); }
          await shot(`tod_${sz}_${lv}${SEASONS[lv]}_${tod}`);
        }
        await page.close();
      }
      await ctx.close();
    }

    // ================= 3. firefly glimpse in progress (night) =================
    if (want('glimpse')) for (const sz of ['desk', 'iphone']) {
      const ctx = await b.newContext(SIZES[sz]);
      for (const lv of [1, 3]) {
        await startFrozen(ctx, base, `?mute=1&seed=${5 + lv}&autostart=1&level=${lv}`);
        await ev(() => window.__tod(0.2));
        const ok = await ev(() => {
          for (let s = 0; s < 40; s++) {
            window.__adv(0.25);
            if (MFM.debug.world.timeLeft < MFM.debug.world.timeLimit * 0.15) window.__tod(0.2);
            if (MFM.debug.world.cards.some(c => c.glimpse > 0.5)) return true;
          }
          return false;
        });
        await shot(`glimpse_${sz}_l${lv}${ok ? '' : '_NOGLIMPSE'}`);
        if (ok) {
          const c = await ev(() => { const k = MFM.debug.world.cards.find(c => c.glimpse > 0.5); return [k.x, k.y, k.w, k.h]; });
          await clipShot(path.join(OUT, `glimpse_${sz}_l${lv}_zoom.png`), await toClip(c[0] - 50, c[1] - 50, c[2] + 100, c[3] + 100)); shotN++;
        }
        await page.close();
      }
      await ctx.close();
    }

    // ================= 4. level-clear banner + game over =================
    if (want('clear')) for (const sz of ['desk', 'iphone', 'ipadP']) {
      const ctx = await b.newContext(SIZES[sz]);
      await startFrozen(ctx, base, `?mute=1&seed=3&autostart=1&level=0`);
      await ev(() => { MFM.debug.setBot(true, 1); window.__until(() => MFM.debug.world.phase === 'clear', 90); });
      await ev(() => window.__adv(0.5)); await shot(`clear_${sz}_a`);
      await ev(() => window.__adv(1.2)); await shot(`clear_${sz}_b`);
      await ev(() => { MFM.debug.setBot(false); window.__until(() => MFM.debug.world.phase === 'playing', 30); window.__adv(0.5); MFM.debug.setTimeLeft(0.02, true); window.__adv(0.6); });
      await shot(`over_${sz}_asleep`);
      await ev(() => window.__adv(1.4)); await shot(`over_${sz}_asleep2`);
      await page.close(); await ctx.close();
    }

    // ================= 5. motion contact sheets =================
    if (want('motion')) {
      const ctx = await b.newContext(SIZES.desk);
      await startFrozen(ctx, base, '?mute=1&seed=21&autostart=1&level=2');
      await ev(() => window.__adv(2.0));
      const full = await toClip(0, 0, 960, 540);
      // Mango hop to the far card (10 frames over the hop)
      const far = await ev(() => { const cs = MFM.debug.world.cards; let best = -1, bx = -1; cs.forEach((c, i) => { if (c.state === 'down' && c.x > bx) { bx = c.x; best = i; } }); return best; });
      await ev(i => MFM.debug.tap(i), far);
      const T = await ev(() => (MFM.debug.world.mango.hop && MFM.debug.world.mango.hop.T) || 0.5);
      await seq(ctx, 'motion_hop', 10, T / 8, async () => full, 5, `Mango hops to the far card, ${(T / 8 * 1000).toFixed(0)} ms per frame (hop T=${T.toFixed(2)} s)`);
      // match: apples fly to Lulu
      const twin = await ev(i => { const cs = MFM.debug.world.cards; const k = cs[i].kind; return cs.findIndex((c, j) => j !== i && c.kind === k && c.state === 'down'); }, far);
      await ev(i => MFM.debug.tap(i), twin); await ev(() => window.__adv(0.15));
      await seq(ctx, 'motion_match', 16, 0.07, async () => full, 4, 'Match → apples arc to Lulu\'s basket, 70 ms per frame');
      await ev(() => window.__adv(1.5));
      // miss wiggle close-up
      const w = await ev(() => window.__pair(false));
      const card = await ev(i => { const c = MFM.debug.world.cards[i]; return [c.x, c.y, c.w, c.h]; }, w[0]);
      const cClip = await toClip(card[0] - 60, card[1] - 60, card[2] + 120, card[3] + 120);
      await ev(i => MFM.debug.tap(i), w[0]); await ev(() => window.__adv(0.5));
      await ev(i => MFM.debug.tap(i), w[1]); await ev(() => window.__adv(0.15));
      await seq(ctx, 'motion_miss', 12, 1 / 25, async () => cClip, 6, 'Wrong pair wiggle (card A), 40 ms per frame');
      // same at night: hop + miss full frame
      await ev(() => { window.__adv(1.5); window.__tod(0.15); window.__adv(0.2); });
      const w2 = await ev(() => window.__pair(false));
      await ev(i => MFM.debug.tap(i), w2[0]);
      await seq(ctx, 'motion_hop_night', 10, 0.06, async () => full, 5, 'Night: Mango (with Glim) hops, 60 ms per frame');
      await ctx.close();
    }

    // ================= 6. custom pictures =================
    if (want('custom')) for (const sz of ['iphone', 'desk']) {
      const ctx = await b.newContext(SIZES[sz]);
      const tp = await ctx.newPage();
      const pngs = await tp.evaluate(() => {
        const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL('image/png').split(',')[1]; };
        const face = mk(600, 450, (g) => { const gr = g.createLinearGradient(0, 0, 600, 450); gr.addColorStop(0, '#4a90d9'); gr.addColorStop(1, '#f5c26b'); g.fillStyle = gr; g.fillRect(0, 0, 600, 450); g.fillStyle = '#ffd9b3'; g.beginPath(); g.arc(300, 230, 150, 0, 7); g.fill(); g.fillStyle = '#333'; g.beginPath(); g.arc(250, 200, 18, 0, 7); g.arc(350, 200, 18, 0, 7); g.fill(); g.strokeStyle = '#c0392b'; g.lineWidth = 12; g.beginPath(); g.arc(300, 260, 70, 0.2, Math.PI - 0.2); g.stroke(); });
        const tall = mk(300, 600, (g) => { g.fillStyle = '#2a9d8f'; g.fillRect(0, 0, 300, 600); g.fillStyle = '#e9c46a'; g.beginPath(); g.arc(150, 200, 110, 0, 7); g.fill(); g.fillStyle = '#e76f51'; g.fillRect(60, 360, 180, 200); });
        const wall = mk(1600, 900, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = `hsl(${i * 22},60%,${45 + (i % 3) * 10}%)`; g.fillRect(i * 100, 0, 100, 900); } g.fillStyle = '#fff'; g.beginPath(); g.arc(800, 300, 160, 0, 7); g.fill(); });
        return [face, tall, wall];
      });
      await tp.close();
      const files = pngs.map((p, i) => { const f = path.join(OUT, `_custom_${sz}_${i}.png`); fs.writeFileSync(f, Buffer.from(p, 'base64')); return f; });
      await open(ctx, base, '?mute=1&seed=7');
      await page.click('#btnCustomize'); await page.waitForTimeout(400);
      const n = (await page.$$('#slotGrid .slot [data-act=pick]')).length;
      for (let i = 0; i < n; i++) {
        const [fc] = await Promise.all([page.waitForEvent('filechooser'), (await page.$$('#slotGrid .slot [data-act=pick]'))[i].click()]);
        await fc.setFiles(files[i % files.length]); await page.waitForTimeout(900);
      }
      await shot(`custom_${sz}_screen_filled`);
      await page.goto(base + '?mute=1&seed=7&autostart=1&level=1');
      await page.waitForFunction(() => MFM.debug && MFM.debug.world && MFM.Game.mode === 'playing', null, { timeout: 15000 });
      await page.evaluate(HELPERS); await hideRotate();
      await ev(() => { window.__freeze(); window.__until(() => MFM.debug.world.phase === 'peek'); window.__adv(0.4); });
      await shot(`custom_${sz}_peek`);
      await ev(() => { window.__until(() => MFM.debug.world.phase === 'playing'); window.__adv(1); });
      const cp = await ev(() => { const cs = MFM.debug.world.cards; const a = cs.findIndex(c => c.kind === 'custom'); const b2 = cs.findIndex((c, j) => j !== a && c.kind === 'custom'); return [a, b2]; });
      if (cp[0] >= 0) { await ev(i => MFM.debug.tap(i), cp[0]); await ev(() => window.__adv(0.5)); }
      await shot(`custom_${sz}_play`);
      if (cp[0] >= 0) { await ev(i => MFM.debug.tap(i), cp[1]); await ev(() => window.__adv(0.5)); await shot(`custom_${sz}_match`); }
      await ev(() => { window.__adv(1.5); window.__tod(0.12); window.__adv(0.3); }); await shot(`custom_${sz}_night`);
      files.forEach(f => fs.unlinkSync(f));
      await ctx.close();
    }

    // ================= 7. colour-blind / greyscale on the 6×4 Misty board, all 12 apples up =================
    if (want('cb')) for (const sz of ['desk', 'iphone']) {
      const ctx = await b.newContext(SIZES[sz]);
      await startFrozen(ctx, base, '?mute=1&seed=4&autostart=1&level=3');
      await ev(() => { for (const c of MFM.debug.world.cards) { c.state = 'up'; c.flip = 1; c.prevFlip = 1; c.lift = 0; c.prevLift = 0; } MFM.Game.renderer.ribbon = null; });
      await ev(() => document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>`));
      const clip = await toClip(170, 66, 740, 410);
      for (const dk of ['day', 'night']) {
        if (dk === 'night') await ev(() => { window.__tod(0.1); MFM.Game.renderer.update(0); });
        const files = [];
        for (const [n, f] of [['normal', 'none'], ['grey', 'grayscale(1)'], ['deuter', 'url(#deut)'], ['protan', 'url(#prot)']]) {
          await ev(f => { document.getElementById('game').style.filter = f; }, f);
          const fp = path.join(OUT, `_cb_${sz}_${dk}_${n}.png`); await clipShot(fp, clip); files.push(fp);
        }
        await ev(() => { document.getElementById('game').style.filter = 'none'; });
        await contact(ctx, `cb_${sz}_${dk}`, files, 2, `Misty 6×4, all 12 apples face up (${sz}, ${dk}): normal, greyscale, deuteranopia, protanopia`);
      }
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
