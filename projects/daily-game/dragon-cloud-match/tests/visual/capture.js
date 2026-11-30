// Visual capture for art-direction review.
// Usage: node tests/visual/capture.js [outDir] [sections]   (default tests/visual/out, gitignored)
// Serves game/ with `python3 -m http.server` on a free port, drives the game through SSN.debug and
// freezes time (speed 0) so every motion frame is stepped exactly with Game.step(1/120).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const net = require('net'), fs = require('fs'), path = require('path');

const GAME = path.join(__dirname, '..', '..', 'game');
const OUT = process.argv[2] && process.argv[2] !== '-' ? process.argv[2] : path.join(__dirname, 'out');
const ONLY = (process.argv[3] || 'all').split(',');
const want = s => ONLY.includes('all') || ONLY.includes(s);
fs.mkdirSync(OUT, { recursive: true });

const SIZES = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  iphone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ipadL: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  phoneP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }
};
// simulated notch insets (env() is always 0 in desktop Chromium): iPhone landscape 47 L/R, 21 bottom; portrait 47 top, 34 bottom
const NOTCH = { iphone: [0, 47, 21, 47], phoneP: [47, 0, 34, 0] };
async function notch(sz) {
  const n = NOTCH[sz]; if (!n) return;
  await page.addStyleTag({ content: `#safeProbe{padding:${n[0]}px ${n[1]}px ${n[2]}px ${n[3]}px !important} .screen{padding:${n[0]}px ${n[1]}px ${n[2]}px ${n[3]}px !important}` });
  await page.evaluate(n => { SSN.Game.relayout(); const d = document.createElement('div'); d.id = '__notch'; d.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:99;box-shadow:inset ' + (n[3] ? '47px 0 0 rgba(255,0,0,.18), inset -47px 0 0 rgba(255,0,0,.18)' : '0 47px 0 rgba(255,0,0,.18)'); document.body.appendChild(d); }, n);
}

function freePort() {
  return new Promise(res => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); });
}
async function waitHttp(url, ms = 8000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) { try { const r = await fetch(url); if (r.ok) return; } catch (e) {} await new Promise(r => setTimeout(r, 150)); }
  throw new Error('server did not start');
}

// ---- in-page helpers ----------------------------------------------------------------------------
const HELPERS = () => {
  window.__adv = (sec) => {          // advance the frozen game exactly `sec` seconds
    const G = SSN.Game, h = 1 / 120, n = Math.max(1, Math.round(sec / h));
    for (let i = 0; i < n; i++) { G.step(h); G.renderer.update(h); }
  };
  window.__freeze = () => { SSN.debug.setSpeed(0); };
  window.__until = (pred, max = 30) => {   // step until pred() true (max seconds)
    const G = SSN.Game, h = 1 / 120; let t = 0;
    while (!pred() && t < max) { G.step(h); G.renderer.update(h); t += h; }
    return t;
  };
  window.__pair = (same) => {             // indices of two down cards that match (same) or differ
    const cs = SSN.debug.world.cards, d = cs.map((c, i) => [c, i]).filter(([c]) => c.state === 'down');
    for (const [a, i] of d) for (const [b, j] of d) if (i < j && (a.kind === b.kind) === same) return [i, j];
    return null;
  };
};

let page, shotN = 0;
async function frame() { await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)))); }
async function shot(name) { await frame(); await page.screenshot({ path: path.join(OUT, name + '.png') }); shotN++; }
async function ev(fn, arg) { return page.evaluate(fn, arg); }
async function open(ctx, base, q) {
  page = await ctx.newPage();
  page.on('pageerror', e => console.log('pageerror', String(e)));
  await page.goto(base + q);
  await page.waitForFunction(() => window.SSN && SSN.debug && SSN.Game && SSN.Game.mode !== 'boot', null, { timeout: 15000 });
  await page.evaluate(HELPERS);
  await page.waitForTimeout(400);
}

// contact sheet: stitch several screenshots (clip) into one PNG via an HTML page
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
}
async function clipShot(file, clip) { await frame(); await page.screenshot({ path: file, clip }); }
// logical stage rect → CSS px clip
async function toClip(x, y, w, h) {
  return ev(([x, y, w, h]) => { const R = SSN.Game.renderer, s = R.cssScale; return { x: (x + R.ox) * s, y: (y + R.oy) * s, width: w * s, height: h * s }; }, [x, y, w, h]);
}

async function hideRotate() { await page.evaluate(() => { SSN.Game._rotOk = true; const r = document.getElementById('rotate'); if (r) r.classList.add('hidden'); }); }
async function seq(ctx, name, n, stepSec, clipFn, cols, label) {
  const files = [];
  for (let i = 0; i < n; i++) { const f = path.join(OUT, `_${name}_${i}.png`); await clipShot(f, await clipFn(i)); files.push(f); await ev(s => window.__adv(s), stepSec); }
  await contact(ctx, name, files, cols, label);
}
const soraClip = (w = 200, h = 190) => async () => { const m = await ev(() => { const s = SSN.debug.world.sora; return [s.x, s.y]; }); return toClip(m[0] - w / 2, m[1] - h / 2, w, h); };

(async () => {
  const port = await freePort();
  const srv = spawn('python3', ['-m', 'http.server', String(port), '--bind', '127.0.0.1', '-d', GAME], { stdio: 'ignore' });
  const base = `http://127.0.0.1:${port}/`;
  await waitHttp(base);
  const b = await chromium.launch();
  try {
    // ================= 1. every screen at 4 sizes =================
    if (want('screens')) for (const [sz, opt] of Object.entries(SIZES)) {
      const ctx = await b.newContext(opt);
      await open(ctx, base, '?mute=1&seed=7'); await notch(sz);
      await page.waitForTimeout(2200);
      await shot(`scr_${sz}_title`);
      for (const [btn, scr, id] of [['#btnHow', 'how', 'How'], ['#btnSettings', 'settings', 'Settings'], ['#btnCustomize', 'custom', 'Custom']]) {
        await page.click(btn); await page.waitForTimeout(450);
        await shot(`scr_${sz}_${scr}`);
        await page.click(`#scr${id} .btn-back`); await page.waitForTimeout(300);
      }
      await page.goto(base + '?mute=1&seed=7&autostart=1');
      await page.waitForFunction(() => SSN.debug && SSN.debug.world && SSN.Game.mode === 'playing', null, { timeout: 20000 });
      await page.evaluate(HELPERS); await notch(sz);
      if (sz === 'phoneP') { await page.waitForTimeout(800); await shot(`scr_${sz}_rotate`); await page.click('#btnRotateOk').catch(() => hideRotate()); }
      await page.waitForFunction(() => SSN.debug.world.phase === 'playing', null, { timeout: 20000 });
      await page.waitForTimeout(300);
      await shot(`scr_${sz}_playing`);
      await ev(() => SSN.Game.pause()); await page.waitForTimeout(400);
      await shot(`scr_${sz}_pause`);
      await ev(() => SSN.Game.resume());
      await ev(() => { SSN.debug.world.timeLeft = 0.05; });
      await page.waitForTimeout(600); await shot(`scr_${sz}_timesup`);
      await page.waitForFunction(() => SSN.debug.mode === 'over', null, { timeout: 15000 });
      await page.waitForTimeout(800);
      await shot(`scr_${sz}_over`);
      await ctx.close();
    }

    // ================= 2. every season: peek / play / one open / wiggle / match / flyers / clear =================
    if (want('seasons')) for (const sz of ['desk', 'iphone', 'ipadL', 'phoneP']) {
      const ctx = await b.newContext(SIZES[sz]);
      for (let lv = 0; lv < 4; lv++) {
        await open(ctx, base, `?mute=1&seed=${11 + lv}&autostart=1&level=${lv}`); await notch(sz); await hideRotate();
        await ev(() => window.__freeze());
        const P = `s${lv}_${sz}`;
        await ev(() => window.__until(() => SSN.debug.world.phase === 'peek')); await ev(() => window.__adv(0.5)); await shot(`${P}_2peek`);
        await ev(() => window.__until(() => SSN.debug.world.phase === 'playing')); await ev(() => window.__adv(0.6));
        await shot(`${P}_3play`);
        if (sz === 'phoneP' && lv !== 3) { await page.close(); continue; }
        const wrong = await ev(() => window.__pair(false));
        await ev(i => SSN.debug.tap(i), wrong[0]); await ev(() => window.__adv(0.5));
        await shot(`${P}_4oneopen`);
        await ev(i => SSN.debug.tap(i), wrong[1]); await ev(() => window.__adv(0.36));
        await shot(`${P}_5wiggle`);
        await ev(() => window.__adv(1.2));
        const same = await ev(() => window.__pair(true));
        await ev(i => SSN.debug.tap(i), same[0]); await ev(() => window.__adv(0.3));
        await ev(i => SSN.debug.tap(i), same[1]); await ev(() => window.__adv(0.42));
        await shot(`${P}_6match`);
        await ev(() => window.__adv(0.25)); await shot(`${P}_7flyers`);
        if (sz === 'desk' || sz === 'iphone') {
          await ev(() => { SSN.debug.setBot(true, 1); });
          await ev(() => window.__until(() => SSN.debug.world.phase === 'clear', 90));
          await ev(() => window.__adv(0.5)); await shot(`${P}_8clear`);
          await ev(() => window.__adv(1.2)); await shot(`${P}_9clear2`);
        }
        await page.close();
      }
      await ctx.close();
    }

    // ================= 3. level-change crossfade (spring → summer) =================
    if (want('xfade')) {
      const ctx = await b.newContext(SIZES.desk);
      await open(ctx, base, '?mute=1&seed=5&autostart=1&level=0');
      await ev(() => { window.__freeze(); window.__until(() => SSN.debug.world.phase === 'playing'); SSN.debug.setBot(true, 1); window.__until(() => SSN.debug.world.phase === 'clear', 90); });
      await ev(() => window.__until(() => SSN.Game.renderer.vis.prev >= 0, 10));
      await seq(ctx, 'motion_xfade', 12, 0.14, () => toClip(-100, 0, 1160, 540), 4, 'Level change crossfade spring→summer, 140 ms per frame');
      await ctx.close();
    }

    // ================= 4. colour-blind check on the 6×4 winter board (all faces up) =================
    if (want('cb')) {
      for (const sz of ['desk', 'iphone']) {
        const ctx = await b.newContext(SIZES[sz]);
        await open(ctx, base, '?mute=1&seed=4&autostart=1&level=3');
        await ev(() => { window.__freeze(); window.__until(() => SSN.debug.world.phase === 'peek'); window.__adv(0.6); });
        await ev(() => document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter><filter id="trit"><feColorMatrix type="matrix" values="1.256 -0.077 -0.179 0 0  -0.078 0.931 0.148 0 0  0.005 0.691 0.304 0 0  0 0 0 1 0"/></filter></svg>`));
        const clip = await toClip(170, 60, 740, 420);
        const files = [];
        for (const [n, f] of [['normal', 'none'], ['grey', 'grayscale(1)'], ['deuter', 'url(#deut)'], ['protan', 'url(#prot)'], ['tritan', 'url(#trit)']]) {
          await ev(f => { document.getElementById('game').style.filter = f; }, f);
          const fp = path.join(OUT, `_cb_${sz}_${n}.png`); await clipShot(fp, clip); files.push(fp);
        }
        await contact(ctx, 'cb_' + sz, files, 2, `Winter 6×4 peek (${sz}): normal, greyscale, deuteranopia, protanopia, tritanopia`);
        await ctx.close();
      }
    }

    // ================= 5. motion contact sheets =================
    if (want('motion')) {
      const ctx = await b.newContext(SIZES.desk);
      await open(ctx, base, '?mute=1&seed=21&autostart=1&level=1');
      await ev(() => window.__freeze());
      const full = await toClip(0, 0, 960, 540);
      await ev(() => window.__until(() => SSN.debug.world.phase === 'playing')); await ev(() => window.__adv(2.5));
      // wing flaps while hovering at home (1/60 s)
      await seq(ctx, 'motion_wings_hover', 18, 1 / 60, soraClip(), 6, 'Sora hovering at home, 16.7 ms per frame (wing frames + body bob)');
      // flip (zoomed)
      const pr = await ev(() => window.__pair(false));
      const card = await ev(i => { const c = SSN.debug.world.cards[i]; return [c.x, c.y, c.w, c.h]; }, pr[0]);
      const cClip = await toClip(card[0] - 40, card[1] - 40, card[2] + 80, card[3] + 80);
      await ev(i => SSN.debug.tap(i), pr[0]);
      await seq(ctx, 'motion_flip', 12, 1 / 50, async () => cClip, 6, 'Card flip, 20 ms per frame');
      await ev(i => SSN.debug.tap(i), pr[1]); await ev(() => window.__adv(0.22));
      await seq(ctx, 'motion_wiggle', 12, 1 / 30, async () => cClip, 6, 'Wrong pair wiggle, 33 ms per frame (card A)');
      await ev(() => window.__adv(1.5));
      // sora flying a long trip (wings fast) — tracked crop
      const far = await ev(() => { const cs = SSN.debug.world.cards; let best = -1, bx = -1; cs.forEach((c, i) => { if (c.state === 'down' && c.x > bx) { bx = c.x; best = i; } }); return best; });
      await ev(() => window.__adv(2.2));
      await ev(i => SSN.debug.tap(i), far);
      await seq(ctx, 'motion_sora_fly', 12, 0.06, async () => full, 4, 'Sora flying to the far card, 60 ms per frame');
      // match → eggs float to the nest
      const twin = await ev(i => { const cs = SSN.debug.world.cards; const k = cs[i].kind; return cs.findIndex((c, j) => j !== i && c.kind === k && c.state === 'down'); }, far);
      await ev(i => SSN.debug.tap(i), twin); await ev(() => window.__adv(0.2));
      await seq(ctx, 'motion_match_flyers', 16, 0.06, async () => full, 4, 'Match → eggs arc to Puffle\'s nest, 60 ms per frame');
      // puffle squash on landing (crop)
      await ev(() => window.__adv(1.0));
      const s2 = await ev(() => window.__pair(true));
      await ev(i => SSN.debug.tap(i), s2[0]); await ev(() => window.__adv(0.3)); await ev(i => SSN.debug.tap(i), s2[1]);
      await ev(() => window.__until(() => SSN.debug.world.flyers.length > 0 && SSN.debug.world.flyers.every(f => f.t / f.T > 0.8), 5));
      const pClip = await toClip(0, 260, 200, 230);
      await seq(ctx, 'motion_puffle_squash', 18, 1 / 30, async () => pClip, 6, 'Egg lands → Puffle squash, 33 ms per frame');
      // sora oops close-up
      await ev(() => window.__adv(1));
      const w2 = await ev(() => window.__pair(false));
      await ev(i => SSN.debug.tap(i), w2[0]); await ev(() => window.__adv(0.6));
      await ev(i => SSN.debug.tap(i), w2[1]); await ev(() => window.__adv(0.2));
      await seq(ctx, 'motion_sora_oops', 12, 0.05, soraClip(), 6, 'Sora oops (wrong pair), 50 ms per frame');
      await ctx.close();
    }

    // ================= 6. shield: appear, carry, pop =================
    if (want('shield')) for (const sz of ['desk', 'iphone']) {
      const ctx = await b.newContext(SIZES[sz]);
      await open(ctx, base, '?mute=1&seed=33&autostart=1&level=1'); await notch(sz);
      await ev(() => window.__freeze());
      await ev(() => { window.__until(() => SSN.debug.world.phase === 'playing'); window.__adv(1.5); SSN.debug.world.eggs = 8; SSN.debug.world.shield01 = 0.8; });
      const same = await ev(() => window.__pair(true));
      await ev(i => SSN.debug.tap(i), same[0]); await ev(() => window.__adv(0.3));
      await ev(i => SSN.debug.tap(i), same[1]);
      await ev(() => window.__until(() => SSN.debug.world.shield, 3));
      await seq(ctx, 'motion_shield_up_' + sz, 12, 1 / 25, soraClip(220, 210), 6, 'Shield appears (spring grow), 40 ms per frame');
      await ev(() => window.__adv(0.6)); await shot(`shield_${sz}_up_full`);
      // costly miss: flip A+B wrong, wait, then A again with C
      const w1 = await ev(() => window.__pair(false));
      await ev(i => SSN.debug.tap(i), w1[0]); await ev(() => window.__adv(0.5)); await ev(i => SSN.debug.tap(i), w1[1]); await ev(() => window.__adv(2.0));
      const c3 = await ev(([a, bb]) => { const cs = SSN.debug.world.cards; const ka = cs[a].kind; return cs.findIndex((c, j) => j !== a && j !== bb && c.state === 'down' && c.kind !== ka); }, w1);
      await ev(i => SSN.debug.tap(i), w1[0]); await ev(() => window.__adv(0.5)); await ev(i => SSN.debug.tap(i), c3);
      await ev(() => window.__until(() => !SSN.debug.world.shield, 3));
      await seq(ctx, 'motion_shield_pop_' + sz, 12, 1 / 25, soraClip(240, 240), 6, 'Shield pops with bubbles, 40 ms per frame');
      await ev(() => window.__adv(-0)); 
      await ctx.close();
    }

    // ================= 7. game-over sleep =================
    if (want('sleep')) {
      const ctx = await b.newContext(SIZES.desk);
      await open(ctx, base, '?mute=1&seed=8&autostart=1&level=0');
      await ev(() => { window.__freeze(); window.__until(() => SSN.debug.world.phase === 'playing'); window.__adv(1); SSN.debug.world.timeLeft = 0.02; window.__adv(0.05); });
      await seq(ctx, 'motion_sleep', 12, 0.15, async () => toClip(0, 120, 480, 420), 4, 'Time up → Sora lands and sleeps, Puffle sleeps, 150 ms per frame');
      await ctx.close();
    }

    // ================= 8. custom pictures =================
    if (want('custom')) {
      const ctx = await b.newContext(SIZES.iphone);
      const tp = await ctx.newPage();
      const pngs = await tp.evaluate(() => {
        const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL('image/png').split(',')[1]; };
        const face = mk(600, 450, (g) => { const gr = g.createLinearGradient(0, 0, 600, 450); gr.addColorStop(0, '#4a90d9'); gr.addColorStop(1, '#f5c26b'); g.fillStyle = gr; g.fillRect(0, 0, 600, 450); g.fillStyle = '#ffd9b3'; g.beginPath(); g.arc(300, 230, 150, 0, 7); g.fill(); g.fillStyle = '#333'; g.beginPath(); g.arc(250, 200, 18, 0, 7); g.arc(350, 200, 18, 0, 7); g.fill(); g.strokeStyle = '#c0392b'; g.lineWidth = 12; g.beginPath(); g.arc(300, 260, 70, 0.2, Math.PI - 0.2); g.stroke(); });
        const tall = mk(300, 600, (g) => { g.fillStyle = '#2a9d8f'; g.fillRect(0, 0, 300, 600); g.fillStyle = '#e9c46a'; g.beginPath(); g.arc(150, 200, 110, 0, 7); g.fill(); g.fillStyle = '#e76f51'; g.fillRect(60, 360, 180, 200); });
        const wall = mk(1600, 900, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = `hsl(${i * 22},60%,${45 + (i % 3) * 10}%)`; g.fillRect(i * 100, 0, 100, 900); } g.fillStyle = '#fff'; g.beginPath(); g.arc(800, 300, 160, 0, 7); g.fill(); });
        return [face, tall, wall];
      });
      await tp.close();
      const files = pngs.map((p, i) => { const f = path.join(OUT, `_custom_${i}.png`); fs.writeFileSync(f, Buffer.from(p, 'base64')); return f; });
      await open(ctx, base, '?mute=1&seed=7'); await notch('iphone');
      await page.click('#btnCustomize'); await page.waitForTimeout(400);
      const n = (await page.$$('#slotGrid .slot [data-act=pick]')).length;
      for (let i = 0; i < n; i++) {
        const [fc] = await Promise.all([page.waitForEvent('filechooser'), (await page.$$('#slotGrid .slot [data-act=pick]'))[i].click()]);
        await fc.setFiles(files[i % files.length]); await page.waitForTimeout(900);
      }
      await shot('custom_screen_filled');
      await page.goto(base + '?mute=1&seed=7&autostart=1&level=1');
      await page.waitForFunction(() => SSN.debug && SSN.debug.world && SSN.debug.world.phase !== 'deal', null, { timeout: 15000 });
      await page.evaluate(HELPERS); await notch('iphone');
      await ev(() => { window.__freeze(); window.__until(() => SSN.debug.world.phase === 'peek'); window.__adv(0.4); });
      await shot('custom_peek');
      await ev(() => { window.__until(() => SSN.debug.world.phase === 'playing'); window.__adv(1); });
      await shot('custom_play');
      const cp = await ev(() => { const cs = SSN.debug.world.cards; const a = cs.findIndex(c => c.kind === 'custom'); const b2 = cs.findIndex((c, j) => j !== a && c.kind === 'custom'); return [a, b2]; });
      if (cp[0] >= 0) { await ev(i => SSN.debug.tap(i), cp[0]); await ev(() => window.__adv(0.4)); await ev(i => SSN.debug.tap(i), cp[1]); await ev(() => window.__adv(0.45)); await shot('custom_match'); await ev(() => window.__adv(0.3)); await shot('custom_flyers'); }
      files.forEach(f => fs.unlinkSync(f));
      await ctx.close();
    }
  } finally {
    await b.close();
    srv.kill();
  }
  console.log('captured', shotN, 'screens + contact sheets into', OUT);
})().catch(e => { console.error(e); process.exit(1); });
