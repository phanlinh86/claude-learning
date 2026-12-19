// Visual QA capture for Gizmo's Apple Splash (art director pass).
// Every screen at 4 viewports, every floor in play (banner + "Gravity shift!" tag, apple line-ups, close-ups),
// the level crossfade, motion contact sheets (toss arc 0.5× vs 1.3×, Gizmo's hop, claw sink/rise floaty vs heavy,
// reel taps, crab snip, escape, gold vs yellow apple), colour-blind CSS-filter sims of each floor, custom pictures
// set through the Change Pictures screen, HUD/gauge/pill/button/play-column geometry.
// Raw PNGs → tests/visual/out/ (gitignored); JPEG boards → docs/reports/visual/.
// Run:  NODE_PATH=$(npm root -g) node tests/visual/capture.js
// Time is frozen (setSpeed(0)) and advanced by hand with PR.Game.step so the motion frames are deterministic.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs'), { execFileSync } = require('child_process');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const REP = path.resolve(__dirname, '../../docs/reports/visual'); fs.mkdirSync(REP, { recursive: true });
const shot = n => path.join(OUT, n + '.png');
const VIEWS = [
  { id: 'd960', viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 },
  { id: 'l844', viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { id: 'p390', viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  { id: 'ipad', viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
];
const ONLY = process.env.VQ_ONLY ? process.env.VQ_ONLY.split(',') : null;   // e.g. VQ_ONLY=screens,motion
const want = k => !ONLY || ONLY.includes(k);
const errs = [], sheets = [], onion = [], geo = {};

function install() {
  const G = PR.Game, W = () => PR.debug.world;
  window.VQ = {
    freeze() { PR.debug.setSpeed(0); },
    adv(sec) { const n = Math.max(1, Math.round(sec * 120)); for (let i = 0; i < n; i++) { G.step(1 / 120); G.renderer.update(1 / 120); } G.renderer.draw(G.mode); },
    clearItems() { W().items.length = 0; },
    hookTop() { const w = W(), hk = w.hook; if (w.reel.active) w._endReel(); w._catching = false; hk.y = hk.prevY = w.layout.minHookY; hk.vy = 0; hk.holding = false; hk.lost = false; w.phase = 'roam'; w.invuln = 0; },
    place(kind, type, x, y, vx) {
      const w = W(), it = w._newItem(kind, type, y, 0, -1, kind === 'gummy' ? w.diff.gummyR : kind === 'flake' ? w.diff.flakeR : 14, 0, 1, true);
      it.x = it.prevX = x; it.y = it.prevY = it.by = y; it.vx = vx || 0.001; it.bobAmp = 0; return it;
    },
    lineup() {
      const w = W(), L = w.layout; this.clearItems();
      const narrow = G.renderer.VW < 700, dx = narrow ? 0.6 : 1;
      const ys = [L.bands[0] + 40, (L.bands[1] + L.bands[2]) / 2, L.bands[2] + 50];
      const xl = [L.holeX - 260 * dx, L.holeX - 170 * dx], xr = [L.holeX + 170 * dx, L.holeX + 260 * dx];
      this.place('flake', 'berry', xl[0], ys[0]); this.place('flake', 'lime', xl[1], ys[1]);
      this.place('flake', 'grape', xr[0], ys[2]); this.place('flake', 'gold', xr[1], ys[0]);
      this.place('gummy', 'gummy', xr[1], ys[1]); this.place('fish', 'a', xl[0], ys[2]); this.place('fish', 'b', xl[1] + 20, ys[2] - 50);
    },
    // close-up row: red, green, yellow, gold, crab side by side at mid depth and deep
    closeRow() {
      const w = W(), L = w.layout; this.clearItems();
      const y1 = (L.bands[0] + L.bands[1]) / 2, y2 = L.bands[2] + 40, x0 = L.holeX - 2 * 70;
      ['berry', 'lime', 'grape', 'gold'].forEach((t, i) => { this.place('flake', t, x0 + i * 70, y1); this.place('flake', t, x0 + i * 70, y2); });
      this.place('gummy', 'gummy', x0 + 4 * 70, y1); this.place('gummy', 'gummy', x0 + 4 * 70, y2);
      return { x: x0 - 45, y: y1 - 45, w: 5 * 70 + 30, h: y2 - y1 + 90 };
    },
    hookFlake(type, depth) {
      const w = W(), L = w.layout, hk = w.hook;
      hk.y = hk.prevY = L.minHookY + (L.maxHookY - L.minHookY) * (depth == null ? 0.5 : depth); w.phase = 'roam'; w.invuln = 0;
      const it = this.place('flake', type || 'lime', hk.x, hk.y); w._startReel(it); return it.id;
    },
    waitNeedle(kind) {
      const r = W().reel;
      for (let i = 0; i < 900; i++) {
        const d = Math.abs(r.needle - r.zone);
        const ok = kind === 'perfect' ? d <= r.perfect / 2 * 0.8 : kind === 'good' ? d > r.perfect / 2 + 0.01 && d < r.width / 2 - 0.01 : d > r.width / 2 + 0.08;
        if (ok) return true; G.step(1 / 240); G.renderer.update(1 / 240);
      }
      return false;
    },
    // reel to the top with perfect taps, stop the moment the catch (toss) begins
    reelToToss() {
      const w = W();
      for (let k = 0; k < 40 && w.reel.active; k++) { this.waitNeedle('perfect'); w.press(); for (let i = 0; i < 60 && w.reel.active && !w.tosses.length; i++) { G.step(1 / 120); G.renderer.update(1 / 120); } }
      for (let i = 0; i < 200 && !w.tosses.length; i++) { G.step(1 / 120); G.renderer.update(1 / 120); }
      G.renderer.draw(G.mode); return w.tosses.length;
    },
    tap() { W().press(); },
    cssBox(lx, ly, lw, lh) { const c = G.renderer.canvas.getBoundingClientRect(), k = c.width / G.renderer.VW; const x = Math.max(0, c.left + lx * k), y = Math.max(0, c.top + ly * k); return { x, y, width: Math.min(lw * k, innerWidth - x), height: Math.min(lh * k, innerHeight - y) }; },
    // logical-space rectangles of every HUD element (for overlap checks)
    info() {
      const w = W(), R = G.renderer, L = w.layout, SC = R.sockScale(), [cx, cy] = R.comboPos(w);
      const gw = 72 * SC, gh = 48 * SC, fs = Math.round(12 * SC), y0 = cy - gh / 2 - 6 * SC;
      const c = R.canvas.getBoundingClientRect(), k = R.VW / c.width;
      const btns = [...document.querySelectorAll('#hud button')].filter(b => b.offsetParent).map(b => { const r = b.getBoundingClientRect(); return { id: b.id, x: (r.left - c.left) * k, y: (r.top - c.top) * k, w: r.width * k, h: r.height * k }; });
      const hb = R.heroBox(w);
      return { VW: R.VW, VH: R.VH, ins: R.ins, px: R.px, L,
        plate: { x: R.ins.left + 8, y: R.ins.top + 6, w: R._plateR - R.ins.left - 8, h: Math.round(76 * (R.VW < R.VH ? Math.min(R._hudK || 1, 1.1) : (R._hudK || 1))) },
        pill: R.pillRect(w), gauge: { x: cx - gw / 2 - 4, y: y0, w: gw + 8, h: gh + fs + 8 },
        column: { x: L.holeX - 160, y: L.waterTop, w: 320, h: L.floorY - L.waterTop },
        hero: { x: hb.x, y: hb.y, w: 128, h: 128 }, basket: { x: L.basketX - 22, y: L.surfaceY - 44, w: 44, h: 44 },
        btns, hook: { x: w.hook.x, y: w.hook.y }, reel: w.reel.active ? R.reelPos(w) : null };
    },
    cb(kind) {
      if (!document.getElementById('vqcb')) document.body.insertAdjacentHTML('beforeend', `<svg id="vqcb" width="0" height="0" style="position:absolute"><defs>
        <filter id="deutan" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="0.367322 0.860646 -0.227968 0 0  0.280085 0.672501 0.047413 0 0  -0.011820 0.042940 0.968881 0 0  0 0 0 1 0"/></filter>
        <filter id="protan" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="0.152286 1.052583 -0.204868 0 0  0.114503 0.786281 0.099216 0 0  -0.003882 -0.048116 1.051998 0 0  0 0 0 1 0"/></filter></defs></svg>`);
      document.getElementById('stage').style.filter = kind ? `url(#${kind})` : '';
    }
  };
}
async function open(b, v, query) {
  const ctx = await b.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor, hasTouch: !!v.hasTouch, isMobile: !!v.isMobile });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(v.id + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(v.id + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&adaptive=0&seed=7' + (query || ''));
  await p.waitForFunction(() => window.PR && PR.debug && PR.debug.mode && PR.debug.mode !== 'boot', null, { timeout: 15000 });
  await p.evaluate(install); await p.waitForTimeout(400);
  return p;
}
async function frames(p, name, n, dt, clip, between, cols) {
  const list = [];
  for (let i = 0; i < n; i++) {
    const f = shot(name + '_f' + i); await p.screenshot({ path: f, clip }); list.push(f);
    if (between) await p.evaluate(between, i);
    await p.evaluate(d => VQ.adv(d), dt);
  }
  sheets.push({ name, frames: list, dt, cols: cols || 4 });
  return list;
}

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  for (const v of VIEWS) {
    let p;
    if (want('screens')) {
      p = await open(b, v);
      await p.waitForTimeout(2500);
      await p.screenshot({ path: shot(v.id + '_title') });
      for (const s of ['scrHow', 'scrSettings', 'scrCustom']) {
        await p.evaluate(id => PR.UI.open(id, 'scrTitle'), s); await p.waitForTimeout(500);
        await p.screenshot({ path: shot(v.id + '_' + s.slice(3).toLowerCase()) });
        geo[v.id + '_' + s] = await p.evaluate(id => { const pn = document.getElementById(id).querySelector('.panel'); const r = pn.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), vw: innerWidth, vh: innerHeight, scrollH: pn.scrollHeight, clientH: pn.clientHeight }; }, s);
      }
      await p.evaluate(() => { PR.UI.show('scrTitle'); PR.debug.startGame(); });
      await p.waitForTimeout(1200);
      await p.screenshot({ path: shot(v.id + '_start') });
      await p.evaluate(() => PR.debug.setBot(true, 0.9)); await p.waitForTimeout(3500);
      await p.screenshot({ path: shot(v.id + '_play') });
      geo[v.id + '_play'] = await p.evaluate(() => VQ.info());
      await p.evaluate(() => PR.Game.pause()); await p.waitForTimeout(400);
      await p.screenshot({ path: shot(v.id + '_pause') });
      await p.evaluate(() => { PR.Game.resume(); PR.debug.setBot(false); const w = PR.debug.world; if (w.reel.active) w._endReel(); w.score = 1240; w.lines = 1; w.invuln = 0; w.phase = 'roam'; w._snap({ x: 0, y: 300 }); });
      await p.waitForFunction(() => PR.debug.mode === 'over', null, { timeout: 15000 });
      await p.waitForTimeout(900);
      await p.screenshot({ path: shot(v.id + '_over') });
      await p.context().close();
    }
    if (want('floors')) {
      // ---- floors in play: banner+tag (frozen 0.9 s into the level), live play, line-up, close-up ----
      p = await open(b, v, '&autostart=1&bot=1&skill=0.9');
      await p.waitForFunction(() => PR.debug.mode === 'playing');
      await p.waitForTimeout(2500);
      for (let z = 0; z < 4; z++) {
        await p.evaluate(l => { PR.debug.setSpeed(1); PR.debug.setBot(true, 0.9); PR.debug.gotoLevel(l); }, z);
        await p.evaluate(() => { VQ.freeze(); VQ.adv(1.3); });
        await p.screenshot({ path: shot(v.id + '_level' + z + '_banner') });
        geo[v.id + '_level' + z + '_banner'] = await p.evaluate(() => { const R = PR.Game.renderer; return { banner: R.banner && { t: R.banner.t, shift: R.banner.shift }, info: VQ.info() }; });
        await p.evaluate(() => PR.debug.setSpeed(1));
        await p.waitForTimeout(3500);
        await p.screenshot({ path: shot(v.id + '_level' + z + '_play') });
        await p.evaluate(() => { VQ.freeze(); PR.debug.setBot(false); VQ.hookTop(); VQ.lineup(); VQ.adv(0.05); });
        await p.screenshot({ path: shot(v.id + '_level' + z + '_lineup') });
        if (v.id === 'd960') {
          for (const k of ['deutan', 'protan']) { await p.evaluate(k => VQ.cb(k), k); await p.waitForTimeout(80); await p.screenshot({ path: shot(v.id + '_level' + z + '_lineup_' + k) }); }
          await p.evaluate(() => VQ.cb(null));
        }
        const r = await p.evaluate(() => { const r = VQ.closeRow(); VQ.adv(0.05); return VQ.cssBox(r.x, r.y, r.w, r.h); });
        await p.screenshot({ path: shot(v.id + '_level' + z + '_close'), clip: r });
        await p.evaluate(() => VQ.clearItems());
      }
      // reel meter with a golden apple, deep and shallow (does the meter cover the claw?)
      for (const d of [0.95, 0.1]) {
        await p.evaluate(d => { PR.debug.setBot(false); VQ.freeze(); VQ.clearItems(); VQ.hookTop(); VQ.hookFlake('gold', d); VQ.adv(0.35); }, d);
        await p.screenshot({ path: shot(v.id + '_reel_gold_' + (d > 0.5 ? 'deep' : 'shallow')) });
        geo[v.id + '_reel_' + d] = await p.evaluate(() => VQ.info());
      }
      // banner while the claw is right behind it (portrait/narrow: banner sits in the water)
      await p.evaluate(() => { const w = PR.debug.world; if (w.reel.active) w._endReel(); VQ.clearItems(); PR.debug.gotoLevel(2); VQ.adv(0.05); const R = PR.Game.renderer, L = w.layout; w.hook.y = w.hook.prevY = (R.VW / 2 - 150 >= 300) ? L.waterTop + 110 : L.waterTop + 92; VQ.adv(0.9); w.hook.y = w.hook.prevY = (R.VW / 2 - 150 >= 300) ? L.waterTop + 110 : L.waterTop + 92; VQ.adv(1 / 120); });
      await p.screenshot({ path: shot(v.id + '_banner_over_claw') });
      await p.context().close();
    }
  }

  if (want('motion')) {
    const v = VIEWS[0];
    let p = await open(b, v, '&autostart=1');
    await p.waitForFunction(() => PR.debug.mode === 'playing');
    await p.evaluate(() => { VQ.freeze(); VQ.adv(3); });
    const I = await p.evaluate(() => VQ.info());
    const col = await p.evaluate(i => VQ.cssBox(i.L.holeX - 260, 120, 520, i.VH - 120), I);
    const top = await p.evaluate(i => VQ.cssBox(i.L.holeX - 200, 20, 260, 190), I);
    const wide = await p.evaluate(i => VQ.cssBox(i.L.holeX - 220, 0, 300, 260), I);
    // level crossfade 0 → 1 (full screen)
    await p.evaluate(() => { VQ.clearItems(); PR.debug.gotoLevel(1); VQ.adv(0.02); });
    await frames(p, 'sheet_levelup_0to1', 8, 0.2);
    await p.evaluate(() => { VQ.clearItems(); PR.debug.gotoLevel(2); VQ.adv(0.02); });
    await frames(p, 'sheet_levelup_1to2', 8, 0.2);
    for (const [lvl, tag] of [[3, 'g05'], [2, 'g13']]) {
      await p.evaluate(l => { PR.debug.gotoLevel(l); VQ.adv(3); VQ.clearItems(); VQ.hookTop(); const w = PR.debug.world; w.gravity.value = w.gravity.target; VQ.adv(0.2); }, lvl);
      // claw: hold 0.84 s then release, frames every 60 ms
      await p.evaluate(() => { VQ.hookTop(); VQ.adv(0.05); PR.debug.world.press(); });
      const fr = await frames(p, 'sheet_claw_' + tag, 24, 0.06, col, i => { if (i === 13) PR.debug.world.release(); }, 6);
      onion.push({ name: 'onion_claw_' + tag, frames: fr });
      await p.evaluate(() => { PR.debug.world.release(); VQ.adv(2); });
      // toss arc + hop: frames every 60 ms from the moment of the catch
      await p.evaluate(() => { VQ.clearItems(); VQ.hookTop(); VQ.hookFlake('berry', 0.02); VQ.adv(0.2); return VQ.reelToToss(); });
      const tf = await frames(p, 'sheet_toss_' + tag, 18, 0.06, wide, null, 6);
      onion.push({ name: 'onion_toss_' + tag, frames: tf });
      await p.evaluate(() => VQ.adv(1.5));
      await p.evaluate(() => { VQ.clearItems(); VQ.hookTop(); VQ.hookFlake('berry', 0.02); VQ.adv(0.2); VQ.reelToToss(); });
      await frames(p, 'sheet_hop_' + tag, 12, 0.06, top, null, 6);
      await p.evaluate(() => VQ.adv(1.5));
    }
    await p.evaluate(() => { PR.debug.gotoLevel(0); VQ.adv(3); VQ.clearItems(); VQ.hookTop(); });
    // reel taps: good, perfect, slip
    await p.evaluate(() => { VQ.clearItems(); VQ.hookFlake('grape', 0.9); VQ.adv(0.4); });
    await frames(p, 'sheet_reeltaps', 12, 0.06, col, i => { if (i === 0) { VQ.waitNeedle('good'); VQ.tap(); } if (i === 4) { VQ.waitNeedle('perfect'); VQ.tap(); } if (i === 8) { VQ.waitNeedle('miss'); VQ.tap(); } }, 6);
    // slip ×3 → escape
    await p.evaluate(() => { const w = PR.debug.world; if (w.reel.active) w._endReel(); VQ.adv(0.5); VQ.clearItems(); VQ.hookFlake('lime', 0.9); VQ.adv(0.4); for (let k = 0; k < 3; k++) { VQ.waitNeedle('miss'); VQ.tap(); VQ.adv(0.35); } });
    await frames(p, 'sheet_escape', 12, 0.1, col, null, 6);
    await p.evaluate(() => VQ.adv(2));
    // crab snip: crab_snip tumbling down
    await p.evaluate(() => {
      VQ.clearItems(); VQ.hookTop(); const w = PR.debug.world, L = w.layout;
      w.hook.y = w.hook.prevY = (L.bands[0] + L.bands[1]) / 2; w.lines = 3;
      const pf = VQ.place('gummy', 'gummy', w.hook.x - 60, w.hook.y + 10, 120);
      for (let i = 0; i < 240 && w.phase === 'roam'; i++) { w.hook.vy = 0; w.hook.holding = false; w.hook.y = w.hook.prevY = (L.bands[0] + L.bands[1]) / 2; VQ.adv(1 / 120); }
      if (w.phase === 'roam') { w._snap(pf); VQ.adv(1 / 60); }
    });
    await frames(p, 'sheet_snip', 18, 0.12, col, null, 6);
    await p.evaluate(() => { VQ.adv(3); const w = PR.debug.world; w.lines = 3; VQ.hookTop(); VQ.clearItems(); });
    // gold vs yellow apple, glitter over time (close crop)
    const gc = await p.evaluate(() => { const w = PR.debug.world, L = w.layout, y = (L.bands[1] + L.bands[2]) / 2; VQ.place('flake', 'grape', L.holeX - 220, y); VQ.place('flake', 'gold', L.holeX - 140, y); VQ.place('flake', 'berry', L.holeX + 140, y); VQ.place('flake', 'lime', L.holeX + 220, y); VQ.adv(0.05); return VQ.cssBox(L.holeX - 270, y - 50, 540, 100); });
    await frames(p, 'sheet_gold', 8, 0.06, gc, null, 2);
    // real spawned gold apple (spawnGold) in live play
    await p.evaluate(() => { VQ.clearItems(); PR.debug.spawnGold(); VQ.adv(1.2); });
    await p.screenshot({ path: shot('d960_spawngold') });
    await p.context().close();
  }

  if (want('custom')) {
    for (const cv of [VIEWS[0], VIEWS[2]]) {
      const p = await open(b, cv);
      const files = await p.evaluate(async () => {
        const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); return c.toDataURL('image/png').split(',')[1]; };
        return {
          hero: mk(300, 300, g => { g.fillStyle = '#7b4bd6'; g.beginPath(); g.arc(150, 160, 120, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(110, 130, 22, 0, 7); g.arc(190, 130, 22, 0, 7); g.fill(); g.fillStyle = '#222'; g.beginPath(); g.arc(112, 134, 10, 0, 7); g.arc(192, 134, 10, 0, 7); g.fill(); }),
          flake: mk(400, 300, g => { const gr = g.createLinearGradient(0, 0, 400, 300); gr.addColorStop(0, '#f6c'); gr.addColorStop(1, '#fd5'); g.fillStyle = gr; g.fillRect(0, 0, 400, 300); g.fillStyle = '#333'; g.beginPath(); g.arc(160, 130, 22, 0, 7); g.arc(240, 130, 22, 0, 7); g.fill(); }),
          gummy: mk(240, 200, g => { g.fillStyle = '#2a2'; g.fillRect(30, 40, 180, 120); g.fillStyle = '#fff'; g.fillRect(150, 70, 30, 30); }),
          bg_cellar: mk(1600, 1000, g => { const gr = g.createLinearGradient(0, 0, 0, 1000); gr.addColorStop(0, '#ffefc0'); gr.addColorStop(0.45, '#7ac'); gr.addColorStop(1, '#134'); g.fillStyle = gr; g.fillRect(0, 0, 1600, 1000); for (let i = 0; i < 60; i++) { g.fillStyle = `hsl(${i * 47 % 360},70%,60%)`; g.beginPath(); g.arc((i * 911) % 1600, (i * 577) % 1000, 30 + i % 50, 0, 7); g.fill(); } })
        };
      });
      await p.evaluate(() => PR.UI.open('scrCustom', 'scrTitle')); await p.waitForTimeout(400);
      const SL = ['hero', 'flake', 'gummy', 'bg_cellar'];
      for (const id of SL) {
        const idx = await p.evaluate(id => PR.Assets.SLOTS.findIndex(s => s.id === id), id);
        const btn = p.locator('#slotGrid .slot').nth(idx).locator('[data-act=pick]');
        await btn.scrollIntoViewIfNeeded();
        const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 5000 }), btn.click()]);
        await fc.setFiles({ name: id + '.png', mimeType: 'image/png', buffer: Buffer.from(files[id], 'base64') });
        await p.waitForFunction(id => PR.Assets.hasCustom(id), id, { timeout: 8000 }).catch(() => errs.push(cv.id + ': custom ' + id + ' not set'));
        await p.waitForTimeout(300);
      }
      await p.evaluate(() => document.querySelector('#scrCustom .panel').scrollTop = 0); await p.waitForTimeout(500);
      await p.screenshot({ path: shot(cv.id + '_custom_screen') });
      await p.evaluate(() => { PR.UI.show('scrTitle'); PR.debug.startGame(); });
      await p.waitForTimeout(500);
      await p.evaluate(() => { VQ.freeze(); VQ.adv(3); VQ.hookTop(); VQ.lineup(); VQ.adv(0.05); });
      await p.screenshot({ path: shot(cv.id + '_custom_play') });
      await p.evaluate(() => { VQ.clearItems(); VQ.hookFlake('berry', 0.02); VQ.adv(0.3); VQ.reelToToss(); VQ.adv(0.25); });
      await p.screenshot({ path: shot(cv.id + '_custom_toss') });
      await p.evaluate(() => { VQ.adv(1.5); VQ.clearItems(); VQ.hookFlake('gold', 0.5); VQ.adv(0.3); });
      await p.screenshot({ path: shot(cv.id + '_custom_reel') });
      await p.context().close();
    }
  }
  if (want('safe')) {
    for (const [sv, pad] of [[VIEWS[2], '47px 0px 34px 0px'], [VIEWS[1], '0px 47px 21px 47px']]) {
      const p = await open(b, sv, '&autostart=1&bot=1&skill=0.9');
      await p.addStyleTag({ content: `#safeProbe{padding:${pad}!important}` });
      await p.evaluate(() => PR.Game.relayout && PR.Game.relayout()); await p.waitForTimeout(3500);
      await p.evaluate(() => { VQ.freeze(); PR.debug.setBot(false); VQ.clearItems(); VQ.hookFlake('lime', 0.98); VQ.adv(0.3); });
      await p.screenshot({ path: shot(sv.id + '_safe_play') });
      geo[sv.id + '_safe'] = await p.evaluate(() => VQ.info());
      await p.context().close();
    }
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'sheets.json'), JSON.stringify({ sheets, onion }));
  const old = fs.existsSync(path.join(OUT, 'geo.json')) ? JSON.parse(fs.readFileSync(path.join(OUT, 'geo.json'))) : {};
  fs.writeFileSync(path.join(OUT, 'geo.json'), JSON.stringify(Object.assign(old, geo), null, 1));
  execFileSync('python3', ['-I', path.join(__dirname, 'boards.py'), OUT, REP], { stdio: 'inherit' });
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
  process.exit(0);
})().catch(e => { console.error(e); process.exit(1); });
