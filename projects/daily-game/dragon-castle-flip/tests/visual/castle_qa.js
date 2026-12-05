// Castle art-direction QA (2026-12-05) - adapted from capture.js. Smidge's Castle Flip: every screen at 6 viewports, each floor in play (light and dark), the
// crossfade, frame-stepped motion contact sheets (flip up/down, prop bumps, hatch fall + Pip rescue, leaf catches, lamps
// switching on, stairway door), a leaf line-up per floor in colour / greyscale / deuteranopia, and custom pictures.
// Output: tests/out/visual/castle/*.png (gitignored).   Run: node tests/visual/castle_qa.js [only=screens,zones,lantern,turn,motion,read,custom] [views=desk,phoneL,phone]
// Motion sheets freeze the game (setSpeed(0)) and advance it by exact fixed steps, so every frame is reproducible.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual/castle'); fs.mkdirSync(OUT, { recursive: true });
const only = (process.argv.find(a => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = n => !only.length || only.includes(n);
const views = (process.argv.find(a => a.startsWith('views=')) || '').slice(6).split(',').filter(Boolean);
const vlist = list => views.length ? list.filter(v => views.includes(v)) : list;
const VIEWS = {
  desk: { viewport: { width: 1280, height: 720 } },
  phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
};
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(b, view, q) {
  const ctx = await b.newContext(VIEWS[view]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(view + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(view + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.SF && SF.debug && SF.Game && SF.Game.mode !== 'boot', null, { timeout: 15000 });
  await p.evaluate(() => {
    // frame-exact stepping helpers (game frozen with setSpeed(0))
    window.VQ = {
      adv(sec) {
        const G = SF.Game, h = 1 / 120; let n = Math.round(sec / h);
        while (n-- > 0) G.step(h);
        G.renderer.update(sec);
      },
      frame() { return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); },
      // clip (CSS px) around a logical rect
      clip(x, y, w, h) {
        const R = SF.Game.renderer, c = R.canvas.getBoundingClientRect(), s = c.width / R.VW;
        const X = Math.max(0, c.left + x * s), Y = Math.max(0, c.top + y * s);
        return { x: Math.round(X), y: Math.round(Y), width: Math.round(Math.min(innerWidth - X, w * s)), height: Math.round(Math.min(innerHeight - Y, h * s)) };
      },
      heroClip(bw, ah, bh, fw) {   // units: before/after Ollie horizontally, whole corridor + margins vertically
        const L = SF.debug.world.layout, u = L.unit;
        return VQ.clip(L.heroX - (bw || 1.2) * u, L.ceilY - (ah || 0.6) * u, ((bw || 1.2) + (fw || 2.4)) * u, L.corridorH + ((ah || 0.6) + (bh || 0.6)) * u);
      },
      // solid track, Ollie standing on `side`, full hearts, no blink
      toSide(side) {
        const w = SF.debug.world; w.setTrack({}); w.hearts = w.maxHearts; w.phase = 'run';
        if (w.hero.state === 'rescue') VQ.adv(2.5);
        if (w.hero.side !== side) { w.flip(); VQ.adv(0.9); }
        w.hero.invuln = 0; VQ.adv(0.4); w.hero.invuln = 0;
      },
      st() { const w = SF.debug.world, h = w.hero; return 't=' + w.time.toFixed(2) + ' ft=' + h.flipT.toFixed(2) + ' ' + h.state + (h.squash > 0.02 ? ' sq' + h.squash.toFixed(2) : ''); }
    };
  });
  return p;
}
const shot = (p, name, clip) => p.screenshot({ path: OUT + '/' + name + '.png', clip });

// frames (b64 + label) → one contact sheet PNG
async function compose(b, name, frames, cols) {
  const c = cols || Math.min(6, frames.length);
  const w0 = frames[0].w, sc = Math.min(1, 1900 / (c * w0)), W = Math.round(w0 * sc);
  const html = '<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(' + c + ',' + W + 'px);gap:4px">' +
    frames.map(f => '<div style="position:relative"><img style="width:' + W + 'px;display:block" src="data:image/png;base64,' + f.b64 +
      '"><span style="position:absolute;left:3px;top:2px;color:#0f0;font:11px monospace;background:#000b;padding:0 2px">' + f.label + '</span></div>').join('') + '</body>';
  const q = await b.newPage({ viewport: { width: Math.round(c * (W + 4)), height: 200 } });
  await q.setContent(html); await q.waitForTimeout(150);
  await q.screenshot({ path: OUT + '/sheet_' + name + '.png', fullPage: true }); await q.close();
}
// n frames, dt seconds of game time between them (game frozen and stepped)
async function stepSheet(b, p, name, n, dt, clip, cols, before) {
  const frames = [];
  if (before) await p.evaluate(before);
  for (let i = 0; i < n; i++) {
    await p.evaluate(() => VQ.frame());
    const label = await p.evaluate(() => VQ.st());
    frames.push({ label, w: clip.width, b64: (await p.screenshot({ clip })).toString('base64') });
    await p.evaluate(d => VQ.adv(d), dt);
  }
  await compose(b, name, frames, cols);
}
async function freshRun(b, view, extra) {
  const p = await open(b, view, '&autostart=1&diff=normal' + (extra || ''));
  await p.waitForTimeout(400);
  await p.evaluate(() => { SF.debug.setSpeed(0); const R = SF.Game.renderer; R.banner = null; R.hintOn = false; VQ.adv(0.2); });
  return p;
}

async function makePictures(p) {
  const imgs = await p.evaluate(() => {
    const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
    return {
      hero: mk(400, 400, (g, w, h) => { g.fillStyle = '#5a8f3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c98a4b'; g.beginPath(); g.arc(200, 210, 140, 0, 7); g.fill();
        g.fillStyle = '#7a4a22'; g.beginPath(); g.ellipse(85, 120, 45, 80, -0.4, 0, 7); g.ellipse(315, 120, 45, 80, 0.4, 0, 7); g.fill();
        g.fillStyle = '#222'; g.beginPath(); g.arc(150, 180, 18, 0, 7); g.arc(250, 180, 18, 0, 7); g.fill(); g.fillStyle = '#e66'; g.beginPath(); g.arc(200, 260, 30, 0, 3.14); g.fill(); }),
      leaf: mk(300, 300, (g) => { g.fillStyle = '#334'; g.fillRect(0, 0, 300, 300); g.fillStyle = '#9ad'; g.beginPath(); g.ellipse(150, 150, 110, 70, 0.3, 0, 7); g.fill();
        g.fillStyle = '#fff'; g.beginPath(); g.arc(110, 130, 22, 0, 7); g.fill(); }),
      bg_dawn: mk(1600, 900, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#87ceeb'); gr.addColorStop(1, '#f0e68c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#2f855a'; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(150 + i * 260, 820, 160, 0, 7); g.fill(); }
        g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(200 + i * 300, 180 + (i % 2) * 90, 110, 40, 0, 0, 7); g.fill(); } }),
      bg_night: mk(1200, 1600, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff7a00'); gr.addColorStop(0.5, '#ff2d87'); gr.addColorStop(1, '#00c8ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); })
    };
  });
  const dir = OUT + '/_pics'; fs.mkdirSync(dir, { recursive: true });
  const files = {};
  for (const [k, v] of Object.entries(imgs)) { files[k] = dir + '/' + k + '.png'; fs.writeFileSync(files[k], Buffer.from(v.split(',')[1], 'base64')); }
  return files;
}


const CVD = '<svg width="0" height="0" style="position:absolute"><filter id="deutan"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter>' +
  '<filter id="protan"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>';
const setLv = (p, l) => p.evaluate(l => { const w = SF.debug.world; w.gotoLevel(l); SF.Game._setLevelVisuals(l, true); VQ.adv(3); const R = SF.Game.renderer; R.banner = null; R.page = null; }, l);

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });

  // ---------- 1. screens ----------
  if (want('screens')) for (const v of vlist(Object.keys(VIEWS))) {
    const p = await open(b, v);
    await p.waitForTimeout(2500);
    await shot(p, v + '_title');
    for (const [btn, name] of [['btnHow', 'how'], ['btnSettings', 'settings'], ['btnCustomize', 'custom']]) {
      await p.click('#' + btn); await p.waitForTimeout(400); await shot(p, v + '_' + name);
      await p.evaluate(() => { const s = document.querySelector('.screen:not(.hidden)'); if (s) s.scrollTop = 1e5; const pn = document.querySelector('.screen:not(.hidden) .panel'); if (pn) pn.scrollTop = 1e5; });
      await p.waitForTimeout(200); await shot(p, v + '_' + name + '_bottom');
      await p.click('.screen:not(.hidden) .btn-back'); await p.waitForTimeout(300);
    }
    await p.click('#btnPlay'); await p.waitForTimeout(250); await shot(p, v + '_start_hint');
    await p.waitForTimeout(900); await shot(p, v + '_banner');
    await p.evaluate(() => { SF.debug.setBot(true, 0.9); SF.debug.setSpeed(2); });
    await p.waitForTimeout(5000);
    await p.evaluate(() => SF.debug.setSpeed(1)); await p.waitForTimeout(400); await shot(p, v + '_play');
    await p.evaluate(() => { SF.debug.setBot(false); const w = SF.debug.world; w.setTrack({}); if (w.hero.side !== 'ceil') w.flip(); });
    await p.waitForTimeout(900); await shot(p, v + '_play_ceil');
    await p.click('#btnPause'); await p.waitForTimeout(400); await shot(p, v + '_pause');
    await p.click('#btnResume'); await p.waitForTimeout(200);
    await p.evaluate(() => { const w = SF.debug.world; w.score = 12340; w.stats.caught = 37; w.maxCombo = 12; w.stats.maxMult = 4; w.hearts = 1; w._loseHeart(); });
    await p.waitForFunction(() => SF.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push(v + ' no over'));
    await p.waitForTimeout(1500); await shot(p, v + '_over');
    await p.context().close();
  }

  // ---------- 2. chapters in play (bot) + HUD lantern tiers ----------
  if (want('zones')) for (const v of vlist(Object.keys(VIEWS))) {
    const p = await open(b, v, '&autostart=1&bot=1&skill=0.9&diff=normal');
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { SF.debug.gotoLevel(l); SF.debug.setSpeed(3); }, lv);
      await p.waitForTimeout(4200);
      await p.evaluate(() => SF.debug.setSpeed(1)); await p.waitForTimeout(500);
      await shot(p, v + '_ch' + (lv + 1));
    }
    await p.context().close();
  }

  // ---------- 3. lantern HUD states ----------
  if (want('lantern')) for (const v of vlist(Object.keys(VIEWS))) {
    const p = await freshRun(b, v);
    await setLv(p, 2);
    const states = [['x1_empty', 0, 1], ['x1_half', 2, 1], ['x3_mid', 10, 1], ['x6', 24, 1], ['x4_low', 13, 0.25], ['x4_paused', 13, 0.7, true]];
    const frames = [];
    for (const [n, combo, tf, paused] of states) {
      await p.evaluate(([c, tf, pz]) => { const w = SF.debug.world; w.setTrack({}); w.combo = c; w._setMult(); w.comboT = w.comboWindow * tf; w.comboPaused = !!pz; SF.Game.renderer.update(1/60); SF.Game.renderer.multShow = 0; }, [combo, tf, paused]);
      // keep combo constant: render only
      await p.evaluate(() => VQ.frame());
      const clip = await p.evaluate(() => { const H = SF.Game.renderer.hudRects; const s = H.score; return VQ.clip(s[0] - 6, s[1] - 6, s[2] + 12, s[3] + 12); });
      await p.evaluate(([c, tf, pz]) => { const w = SF.debug.world; w.combo = c; w._setMult(); w.comboT = w.comboWindow * tf; w.comboPaused = !!pz; }, [combo, tf, paused]);
      await p.evaluate(() => VQ.frame());
      frames.push({ label: v + ' ' + n, w: clip.width, b64: (await p.screenshot({ clip })).toString('base64') });
      if (n === 'x6' || n === 'x1_empty') await shot(p, v + '_lantern_' + n + '_full');
    }
    await compose(b, v + '_lantern', frames, 3);
    await p.context().close();
  }

  // ---------- 4. chapter transition (door → page turn + banner) ----------
  if (want('turn')) for (const v of vlist(['desk', 'phone'])) {
    const p = await freshRun(b, v);
    for (const from of [0, 2]) {
      await setLv(p, from);
      await p.evaluate(() => { VQ.toSide('floor'); SF.debug.world.setTrack({ finish: 2.6 }); });
      const full = await p.evaluate(() => VQ.clip(0, 0, SF.Game.renderer.VW, SF.Game.renderer.VH));
      await stepSheet(b, p, v + '_turn_' + from + (from + 1), 16, 0.12, full, v === 'phone' ? 8 : 4);
    }
    await p.context().close();
  }

  // ---------- 5. motion bursts ----------
  if (want('motion')) for (const v of vlist(['desk', 'phone'])) {
    const p = await freshRun(b, v);
    const clip = await p.evaluate(() => VQ.heroClip());
    const wide = await p.evaluate(() => VQ.heroClip(1.2, 0.6, 0.6, 4.6));
    const full = await p.evaluate(() => VQ.clip(0, 0, SF.Game.renderer.VW, SF.Game.renderer.VH));
    await p.evaluate(() => { SF.debug.world.setTrack({}); VQ.adv(0.3); });
    await stepSheet(b, p, v + '_flip_up', 18, 1 / 40, clip, 6, () => SF.debug.world.flip());
    await p.evaluate(() => VQ.adv(0.5));
    await stepSheet(b, p, v + '_flip_down', 18, 1 / 40, clip, 6, () => SF.debug.world.flip());
    if (v === 'desk') {
      await p.evaluate(() => { VQ.toSide('floor'); SF.debug.world.setTrack({ obstacles: [{ kind: 'vent', variant: 0, x: 1.4 }, { kind: 'vent', variant: 1, x: 7 }] }); });
      await stepSheet(b, p, 'bump_pumpkin', 18, 1 / 30, wide, 6);
      await p.evaluate(() => { VQ.toSide('ceil'); SF.debug.world.setTrack({ obstacles: [{ kind: 'sign', variant: 1, x: 1.4 }] }); });
      await stepSheet(b, p, 'bump_bat', 18, 1 / 30, wide, 6);
      await p.evaluate(() => { VQ.toSide('floor'); const w = SF.debug.world; w.combo = 3; w._setMult();
        w.setTrack({ leaves: [1.2, 1.8, 2.4, 3.0].map((x, i) => ({ x, side: 'floor', kind: i % 3 })) }); });
      await stepSheet(b, p, 'catch', 24, 1 / 30, wide, 6);
      await p.evaluate(() => { VQ.toSide('floor'); SF.debug.world.setTrack({ roofs: [[-50, 1.2], [6, 5000]], rails: [[-50, 5000]] }); });
      await stepSheet(b, p, 'trapdoor_rescue', 30, 0.07, full, 5);
      // game over
      await p.evaluate(() => { VQ.toSide('floor'); const w = SF.debug.world; w.hearts = 1; w.hero.invuln = 0; w.setTrack({ obstacles: [{ kind: 'vent', variant: 0, x: 1.6 }] }); });
      await stepSheet(b, p, 'gameover', 15, 0.1, full, 5);
    }
    await p.context().close();
  }

  // ---------- 6. props + fireflies per chapter, colour / deutan / protan / grey ----------
  if (want('read')) for (const v of vlist(['desk', 'phone'])) {
    const p = await freshRun(b, v);
    await p.evaluate(h => document.body.insertAdjacentHTML('beforeend', h), CVD);
    for (const lv of [0, 1, 2, 3]) {
      await setLv(p, lv);
      await p.evaluate(() => { VQ.toSide('floor'); const w = SF.debug.world;
        w.setTrack({ obstacles: [{ kind: 'vent', variant: 0, x: 2.4 }, { kind: 'vent', variant: 1, x: 6.2 }, { kind: 'sign', variant: 0, x: 4.2 }, { kind: 'sign', variant: 1, x: 7.4 }],
          roofs: [[-50, 8.4], [9.6, 5000]], rails: [[-50, 2.6], [3.4, 5000]],
          leaves: [0, 1, 2].map((k, i) => ({ x: 1.2 + i * 0.6, side: 'mid', kind: k, still: true })).concat([0, 1, 2].map((k, i) => ({ x: 3.6 + i * 1.0, side: i % 2 ? 'ceil' : 'floor', kind: k, still: true }))) });
        VQ.adv(0.06); });
      await p.evaluate(() => VQ.frame());
      await shot(p, v + '_read_ch' + (lv + 1));
      if (v === 'desk') for (const [f, n] of [['url(#deutan)', 'deutan'], ['url(#protan)', 'protan'], ['grayscale(1)', 'grey']]) {
        await p.evaluate(x => { document.getElementById('game').style.filter = x; }, f);
        await p.waitForTimeout(100); await shot(p, v + '_read_ch' + (lv + 1) + '_' + n);
        await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
      }
    }
    // lantern + fireflies under CVD at night
    await p.close();
  }

  // ---------- 7. custom pictures ----------
  if (want('custom')) for (const v of vlist(['desk', 'phone'])) {
    const p = await open(b, v);
    const files = await makePictures(p);
    await p.click('#btnCustomize'); await p.waitForTimeout(300);
    const ids = await p.evaluate(() => SF.Assets.SLOTS.map(s => s.id));
    for (const id of ['hero', 'leaf', 'bg_dawn', 'bg_night']) {
      const i = ids.indexOf(id); if (i < 0) { errs.push('no slot ' + id); continue; }
      const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]').click()]);
      await chooser.setFiles(files[id]); await p.waitForTimeout(600);
    }
    await shot(p, v + '_custom_filled');
    await p.click('#scrCustom .btn-back'); await p.waitForTimeout(300);
    await p.click('#btnPlay'); await p.waitForTimeout(400);
    await p.evaluate(() => { SF.debug.setBot(true, 0.9); SF.debug.setSpeed(2); });
    await p.waitForTimeout(4500);
    await p.evaluate(() => SF.debug.setSpeed(1)); await p.waitForTimeout(300);
    await shot(p, v + '_custom_play');
    await p.evaluate(() => { SF.debug.setBot(false); SF.debug.setSpeed(0); const w = SF.debug.world; w.setTrack({ leaves: [0, 1, 2].map((k, i) => ({ x: 2.2 + i * 0.8, side: 'mid', kind: k })) }); VQ.adv(0.6); });
    if (v === 'desk') {
      const clip = await p.evaluate(() => VQ.heroClip());
      await stepSheet(b, p, 'custom_flip', 12, 1 / 30, clip, 6, () => { const w = SF.debug.world; if (w.hero.side === 'floor') w.flip(); });
    }
    await p.evaluate(() => { SF.debug.gotoLevel(3); SF.debug.setBot(true, 0.9); SF.debug.setSpeed(2); });
    await p.waitForTimeout(3500);
    await p.evaluate(() => SF.debug.setSpeed(1)); await p.waitForTimeout(300);
    await shot(p, v + '_custom_night');
    await p.context().close();
  }

  console.log(errs.length ? 'NOTES/ERRORS:\n' + errs.join('\n') : 'no console errors');
  await b.close();
})();
