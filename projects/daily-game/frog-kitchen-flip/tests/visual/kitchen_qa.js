// Visual QA / art direction pass for Mochi's Snowy Kitchen (report-only).
// Captures every screen at 1280×720 / 844×390@3 / 390×844@3, every level in play, the recipe-card page turn, motion
// contact sheets, the snow jar HUD ×1…×6 + melt timer states, custom pictures, colour-blind / greyscale checks and
// overlay-vs-Mochi checks, and writes a few compact JPG contact sheets into docs/reports/vq_*.jpg.
// Run: node tests/visual/kitchen_qa.js [only=screens,levels,turn,motion,jar,custom,cvd,overlay]
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
// file:// taints the score-card canvas (toBlob fails) — set BASE=http://localhost:PORT/ (python3 -m http.server in game/) for that screen
const GAME = process.env.BASE ? process.env.BASE.replace(/\/?$/, '/') + 'index.html' : 'file://' + path.resolve(__dirname, '../../game/index.html');
const RAW = path.resolve(__dirname, '../out/vq'); let rawN = 0; if (process.env.RAW) fs.mkdirSync(RAW, { recursive: true });
const REP = path.resolve(__dirname, '../../docs/reports'); fs.mkdirSync(REP, { recursive: true });
const only = (process.argv.find(a => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = n => !only.length || only.includes(n);
const VIEWS = {
  desk: { viewport: { width: 1280, height: 720 } },
  phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
};
const errs = [];
const CVD = '<svg width="0" height="0" style="position:absolute"><filter id="deutan" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter>' +
  '<filter id="protan" color-interpolation-filters="linearRGB"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>';

async function open(b, view, q) {
  const ctx = await b.newContext(VIEWS[view]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(view + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(view + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.MK && MK.debug && MK.Game && MK.Game.mode !== 'boot', null, { timeout: 15000 });
  await p.evaluate(svg => {
    document.body.insertAdjacentHTML('beforeend', svg);
    window.VQ = {
      adv(sec) { const G = MK.Game, h = 1 / 120; let n = Math.round(sec / h); while (n-- > 0) G.step(h); G.renderer.update(sec); },
      frame() { return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); },
      clip(x, y, w, h) {
        const R = MK.Game.renderer, c = R.canvas.getBoundingClientRect(), s = c.width / R.VW;
        const X = Math.max(0, c.left + x * s), Y = Math.max(0, c.top + y * s);
        return { x: Math.round(X), y: Math.round(Y), width: Math.round(Math.min(innerWidth - X, w * s)), height: Math.round(Math.min(innerHeight - Y, h * s)) };
      },
      full() { return VQ.clip(0, 0, MK.Game.renderer.VW, MK.Game.renderer.VH); },
      heroClip(bw, ah, bh, fw) {
        const L = MK.debug.world.layout, u = L.unit;
        return VQ.clip(L.heroX - (bw || 1.2) * u, L.ceilY - (ah || 0.6) * u, ((bw || 1.2) + (fw || 2.4)) * u, L.corridorH + ((ah || 0.6) + (bh || 0.6)) * u);
      },
      toSide(side) {
        const w = MK.debug.world; w.setTrack({}); w.hearts = w.maxHearts; w.phase = 'run';
        if (w.hero.state === 'rescue') VQ.adv(2.5);
        if (w.hero.side !== side) { w.flip(); VQ.adv(0.9); }
        w.hero.invuln = 0; VQ.adv(0.4); w.hero.invuln = 0;
      },
      level(l) { const w = MK.debug.world; w.gotoLevel(l); MK.Game._setLevelVisuals(l, true); VQ.adv(3); MK.Game.renderer.banner = null; },
      st() { const w = MK.debug.world, h = w.hero; return 't' + w.time.toFixed(2) + ' ' + h.state + (h.squash > 0.02 ? ' sq' + h.squash.toFixed(2) : '') + ' x' + w.mult; }
    };
  }, CVD);
  return p;
}
const grab = async (p, clip, label) => { const buf = await p.screenshot({ clip, type: 'png' });
  if (process.env.RAW) fs.writeFileSync(RAW + '/' + String(rawN++).padStart(3, '0') + '_' + label.replace(/[^\w.-]+/g, '_').slice(0, 40) + '.png', buf);
  return { label, b64: buf.toString('base64') }; };

// frames → one JPG contact sheet in docs/reports
async function sheet(b, name, frames, cols, W) {
  cols = cols || Math.min(6, frames.length); W = W || Math.floor(1900 / cols) - 4;
  const html = '<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(' + cols + ',' + W + 'px);gap:4px;align-items:start">' +
    frames.map(f => '<div style="position:relative"><img style="width:' + W + 'px;display:block" src="data:image/png;base64,' + f.b64 +
      '"><span style="position:absolute;left:2px;top:1px;color:#0f0;font:11px monospace;background:#000c;padding:0 2px">' + f.label + '</span></div>').join('') + '</body>';
  const q = await b.newPage({ viewport: { width: cols * (W + 4), height: 200 } });
  await q.setContent(html); await q.waitForTimeout(250);
  await q.screenshot({ path: REP + '/vq_' + name + '.jpg', fullPage: true, type: 'jpeg', quality: 72 }); await q.close();
  console.log('wrote vq_' + name + '.jpg (' + frames.length + ')');
}
async function steps(p, n, dt, clip, before, label) {
  const out = [];
  if (before) await p.evaluate(before);
  for (let i = 0; i < n; i++) {
    await p.evaluate(() => VQ.frame());
    out.push(await grab(p, clip, (label || '') + (await p.evaluate(() => VQ.st()))));
    await p.evaluate(d => VQ.adv(d), dt);
  }
  return out;
}
async function freshRun(b, view, extra) {
  const p = await open(b, view, '&autostart=1&diff=normal' + (extra || ''));
  await p.waitForTimeout(400);
  await p.evaluate(() => { MK.debug.setSpeed(0); const R = MK.Game.renderer; R.banner = null; R.hintOn = false; VQ.adv(0.2); });
  return p;
}
async function makePictures(p) {
  const imgs = await p.evaluate(() => {
    const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
    return {
      hero: mk(400, 400, (g, w, h) => { g.fillStyle = '#5a8f3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c98a4b'; g.beginPath(); g.arc(200, 210, 140, 0, 7); g.fill();
        g.fillStyle = '#222'; g.beginPath(); g.arc(150, 180, 18, 0, 7); g.arc(250, 180, 18, 0, 7); g.fill(); g.fillStyle = '#e66'; g.beginPath(); g.arc(200, 260, 30, 0, 3.14); g.fill(); }),
      leaf: mk(300, 300, g => { g.fillStyle = '#334'; g.fillRect(0, 0, 300, 300); g.fillStyle = '#f9a'; g.beginPath(); g.ellipse(150, 150, 110, 70, 0.3, 0, 7); g.fill(); }),
      bg_dawn: mk(1600, 900, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#87ceeb'); gr.addColorStop(1, '#f0e68c'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(200 + i * 300, 450, 110, 40, 0, 0, 7); g.fill(); } }),
      bg_night: mk(1200, 1600, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ff7a00'); gr.addColorStop(0.5, '#ff2d87'); gr.addColorStop(1, '#00c8ff'); g.fillStyle = gr; g.fillRect(0, 0, w, h); })
    };
  });
  const dir = path.resolve(__dirname, '../out/vq_pics'); fs.mkdirSync(dir, { recursive: true });
  const files = {};
  for (const [k, v] of Object.entries(imgs)) { files[k] = dir + '/' + k + '.png'; fs.writeFileSync(files[k], Buffer.from(v.split(',')[1], 'base64')); }
  return files;
}

(async () => {
  const b = await chromium.launch();

  // 1. screens at three viewports
  if (want('screens')) for (const v of Object.keys(VIEWS)) {
    const p = await open(b, v); const F = [];
    const vp = VIEWS[v].viewport, all = { x: 0, y: 0, width: vp.width, height: vp.height };
    await p.waitForTimeout(2500); F.push(await grab(p, all, 'title'));
    for (const [btn, name] of [['btnHow', 'how'], ['btnSettings', 'settings'], ['btnCustomize', 'pictures']]) {
      await p.click('#' + btn); await p.waitForTimeout(450); F.push(await grab(p, all, name));
      await p.evaluate(() => { const s = document.querySelector('.screen:not(.hidden)'); if (s) s.scrollTop = 1e5; const pn = document.querySelector('.screen:not(.hidden) .panel'); if (pn) pn.scrollTop = 1e5; });
      await p.waitForTimeout(200); F.push(await grab(p, all, name + ' (scrolled)'));
      await p.click('.screen:not(.hidden) .btn-back'); await p.waitForTimeout(300);
    }
    await p.click('#btnPlay'); await p.waitForTimeout(300); F.push(await grab(p, all, 'start hint'));
    await p.waitForTimeout(900); F.push(await grab(p, all, 'banner'));
    await p.evaluate(() => { MK.debug.setBot(true, 0.9); MK.debug.setSpeed(2); }); await p.waitForTimeout(5000);
    await p.evaluate(() => MK.debug.setSpeed(1)); await p.waitForTimeout(400); F.push(await grab(p, all, 'play'));
    await p.evaluate(() => { MK.debug.setBot(false); const w = MK.debug.world; w.setTrack({}); if (w.hero.side !== 'ceil') w.flip(); });
    await p.waitForTimeout(900); F.push(await grab(p, all, 'play upside-down'));
    await p.click('#btnPause'); await p.waitForTimeout(400); F.push(await grab(p, all, 'pause'));
    await p.click('#btnResume'); await p.waitForTimeout(200);
    await p.evaluate(() => { const w = MK.debug.world; w.score = 12345; w.stats.caught = 37; w.maxCombo = 12; w.hearts = 1; w._loseHeart(); });
    await p.waitForFunction(() => MK.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push(v + ' no over'));
    await p.waitForTimeout(1300); F.push(await grab(p, all, 'game over'));
    await p.evaluate(() => { const s = document.querySelector('#scrOver'); if (s) s.scrollTop = 1e5; }); await p.waitForTimeout(150);
    F.push(await grab(p, all, 'game over (scrolled)'));
    if (await p.$('#btnScoreCard')) { await p.click('#btnScoreCard'); await p.waitForTimeout(1500); F.push(await grab(p, all, 'score card')); }
    await sheet(b, 'screens_' + v, F, v === 'phone' ? 7 : 4);
    await p.context().close();
  }

  // 2. every level in play (bot), plus greyscale at desk; and frozen dark levels with lights on
  if (want('levels')) for (const v of Object.keys(VIEWS)) {
    const p = await open(b, v, '&autostart=1&bot=1&skill=0.9&diff=normal'); const F = [];
    const vp = VIEWS[v].viewport, all = { x: 0, y: 0, width: vp.width, height: vp.height };
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { MK.debug.gotoLevel(l); MK.debug.setSpeed(3); }, lv);
      await p.waitForTimeout(3800);
      await p.evaluate(() => MK.debug.setSpeed(1)); await p.waitForTimeout(500);
      await p.evaluate(() => MK.debug.setSpeed(0));
      F.push(await grab(p, all, 'L' + lv + ' light=' + (await p.evaluate(() => MK.debug.world.light.toFixed(2)))));
      if (v === 'desk') {
        await p.evaluate(() => { document.getElementById('game').style.filter = 'grayscale(1)'; }); await p.waitForTimeout(80);
        F.push(await grab(p, all, 'L' + lv + ' grey'));
        await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
      }
      await p.evaluate(() => MK.debug.setSpeed(1));
    }
    await sheet(b, 'levels_' + v, F, v === 'phone' ? 4 : (v === 'desk' ? 4 : 2));
    await p.context().close();
  }

  // 3. recipe-card page turn (only a real door finish has e.bonus → page; gotoLevel is a plain crossfade)
  if (want('turn')) for (const v of ['desk', 'phone']) {
    const p = await freshRun(b, v); let F = [];
    const full = await p.evaluate(() => VQ.full());
    for (const [from, side] of [[0, 'floor'], [2, 'ceil']]) {
      await p.evaluate(([l, s]) => { VQ.level(l); VQ.toSide(s); MK.debug.world.setTrack({ finish: 1.6 }); }, [from, side]);
      // run up to the door, then sample the turn
      await p.evaluate(() => { let n = 0; while (MK.debug.world.level === undefined || (!MK.Game.renderer.page && n++ < 2400)) VQ.adv(1 / 120); });
      F = F.concat(await steps(p, v === 'desk' ? 8 : 6, 0.14, full, null, 'door' + from + ' page=' + '? '));
    }
    await sheet(b, 'pageturn_' + v, F, v === 'desk' ? 4 : 6);
    await p.context().close();
  }

  // 4. motion sheets
  if (want('motion')) {
    const p = await freshRun(b, 'desk');
    const clip = await p.evaluate(() => VQ.heroClip());
    const wide = await p.evaluate(() => VQ.heroClip(1.2, 0.6, 0.6, 4.6));
    const full = await p.evaluate(() => VQ.full());
    let F = [];
    await p.evaluate(() => { MK.debug.world.setTrack({}); VQ.adv(0.3); });
    F = F.concat(await steps(p, 12, 1 / 30, clip, () => MK.debug.world.flip(), 'up '));
    await p.evaluate(() => VQ.adv(0.5));
    F = F.concat(await steps(p, 12, 1 / 30, clip, () => MK.debug.world.flip(), 'dn '));
    await sheet(b, 'motion_flip', F, 8);
    F = [];
    await p.evaluate(() => { VQ.toSide('floor'); MK.debug.world.setTrack({ obstacles: [{ kind: 'vent', variant: 0, x: 1.4 }, { kind: 'vent', variant: 1, x: 7 }] }); });
    F = F.concat(await steps(p, 8, 1 / 30, wide, null, 'bowls '));
    await p.evaluate(() => { VQ.toSide('ceil'); MK.debug.world.setTrack({ obstacles: [{ kind: 'sign', variant: 1, x: 1.4 }] }); });
    F = F.concat(await steps(p, 8, 1 / 30, wide, null, 'cup '));
    await p.evaluate(() => { VQ.toSide('floor'); MK.debug.world.setTrack({ obstacles: [{ kind: 'vent', variant: 0, x: 2.2 }, { kind: 'vent', variant: 1, x: 4 }, { kind: 'sign', variant: 0, x: 6 }, { kind: 'sign', variant: 1, x: 8 }], roofs: [[-50, 9], [11, 5000]], rails: [[-50, 9.5], [11.5, 5000]] }); VQ.adv(0.05); });
    await p.evaluate(() => VQ.frame()); F.push(await grab(p, full, 'line-up'));
    await sheet(b, 'motion_bump', F, 4);
    F = [];
    await p.evaluate(() => { VQ.toSide('floor'); MK.debug.world.setTrack({ roofs: [[-50, 1.2], [6, 5000]], rails: [[-50, 5000]] }); });
    F = F.concat(await steps(p, 20, 0.1, full, null, 'sink '));
    await sheet(b, 'motion_sink', F, 5);
    F = [];
    await p.evaluate(() => { VQ.toSide('floor'); const w = MK.debug.world; w.combo = 3; w.comboT = w.comboWindow;
      w.setTrack({ leaves: [1.2, 1.7, 2.2, 2.7, 3.2].map((x, i) => ({ x, side: 'floor', kind: i % 3 })) }); });
    F = F.concat(await steps(p, 18, 1 / 30, wide, null, 'catch '));
    // melt/drop: x3 and let the timer run out
    await p.evaluate(() => { const w = MK.debug.world; w.setTrack({}); w.combo = 9; w.comboT = 0.15; VQ.adv(0.01); });
    F = F.concat(await steps(p, 6, 0.08, await p.evaluate(() => VQ.clip(0, 0, MK.Game.renderer.VW * 0.6, MK.Game.renderer.VH * 0.6)), null, 'melt '));
    await sheet(b, 'motion_catch', F, 6);
    // night flip with headlamp
    F = [];
    await p.evaluate(() => { VQ.level(3); const w = MK.debug.world; w.setTrack({ obstacles: [{ kind: 'vent', variant: 1, x: 3 }, { kind: 'sign', variant: 0, x: 4.5 }], leaves: [{ x: 2.2, side: 'mid', kind: 0 }] }); VQ.adv(0.5); w.hero.invuln = 0; });
    F = F.concat(await steps(p, 8, 1 / 20, wide, () => { const w = MK.debug.world; if (w.hero.side === 'floor') w.flip(); }, 'night '));
    await p.evaluate(() => { VQ.level(2); const w = MK.debug.world; w.setTrack({ obstacles: [{ kind: 'vent', variant: 0, x: 3 }, { kind: 'sign', variant: 1, x: 4.5 }], leaves: [{ x: 2.2, side: 'mid', kind: 1 }] }); VQ.adv(0.5); });
    F = F.concat(await steps(p, 4, 1 / 10, wide, null, 'sunset '));
    await sheet(b, 'motion_dark', F, 4);
    await p.context().close();
  }

  // 5. snow jar HUD ×1…×6, low timer, paused — desk and phone
  if (want('jar')) for (const v of ['desk', 'phone']) {
    const p = await freshRun(b, v); const F = [];
    const hud = await p.evaluate(() => VQ.clip(0, 0, MK.Game.renderer.VW * (MK.Game.renderer.VW < 700 ? 1 : 0.45), MK.Game.renderer.VH * (MK.Game.renderer.VW < 700 ? 0.14 : 0.2)));
    for (let m = 1; m <= 6; m++) {
      await p.evaluate(m => { const w = MK.debug.world; w.setTrack({}); w.combo = (m - 1) * 4 + (m < 6 ? 2 : 0); w.mult = m; w.meter = m === 6 ? 1 : 0.5; w.comboT = w.comboWindow * 0.8; VQ.adv(0.02); }, m);
      await p.evaluate(() => VQ.frame()); F.push(await grab(p, hud, 'x' + m));
    }
    await p.evaluate(() => { const w = MK.debug.world; w.combo = 10; w.comboT = w.comboWindow * 0.25; VQ.adv(0.02); }); await p.evaluate(() => VQ.frame());
    F.push(await grab(p, hud, 'low 25%'));
    await p.evaluate(() => { const w = MK.debug.world; w.comboT = 1.2; VQ.adv(0.02); }); await p.evaluate(() => VQ.frame());
    F.push(await grab(p, hud, 'low <2s'));
    await p.evaluate(() => { const w = MK.debug.world; w.D.comboKeep = 0.5; w.combo = 14; w.comboT = w.comboWindow * 0.6; w.setTrack({ roofs: [[-50, 0.6], [6, 5000]], rails: [[-50, 5000]] }); VQ.adv(1.3); }); await p.evaluate(() => VQ.frame());
    F.push(await grab(p, hud, 'rescue paused=' + (await p.evaluate(() => MK.debug.world.comboPaused + ' c' + MK.debug.world.combo))));
    await sheet(b, 'jar_' + v, F, 3);
    await p.context().close();
  }

  // 6. custom pictures
  if (want('custom')) {
    const F = [];
    for (const v of ['desk', 'phone']) {
      const p = await open(b, v); const vp = VIEWS[v].viewport, all = { x: 0, y: 0, width: vp.width, height: vp.height };
      const files = await makePictures(p);
      await p.click('#btnCustomize'); await p.waitForTimeout(300);
      const ids = await p.evaluate(() => MK.Assets.SLOTS.map(s => s.id));
      for (const id of ['hero', 'leaf', 'bg_dawn', 'bg_night']) {
        const i = ids.indexOf(id);
        const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]').click()]);
        await chooser.setFiles(files[id]); await p.waitForTimeout(600);
      }
      F.push(await grab(p, all, v + ' slots'));
      await p.click('#scrCustom .btn-back'); await p.waitForTimeout(300);
      await p.click('#btnPlay'); await p.waitForTimeout(400);
      await p.evaluate(() => { MK.debug.setSpeed(0); MK.Game.renderer.banner = null; MK.Game.renderer.hintOn = false;
        const w = MK.debug.world; w.setTrack({ leaves: [0, 1, 2].map((k, i) => ({ x: 1.5 + i * 0.8, side: i === 1 ? 'mid' : 'floor', kind: k })), obstacles: [{ kind: 'sign', variant: 0, x: 4 }] }); VQ.adv(0.4); });
      await p.evaluate(() => VQ.frame()); F.push(await grab(p, all, v + ' play'));
      if (v === 'desk') {
        const clip = await p.evaluate(() => VQ.heroClip());
        const fl = await steps(p, 6, 1 / 20, clip, () => MK.debug.world.flip(), 'flip ');
        F.push(...fl);
      }
      await p.evaluate(() => { VQ.level(3); const w = MK.debug.world; w.setTrack({ leaves: [{ x: 2, side: 'floor', kind: 0 }], obstacles: [{ kind: 'vent', variant: 0, x: 3.5 }] }); VQ.adv(0.4); });
      await p.evaluate(() => VQ.frame()); F.push(await grab(p, all, v + ' night'));
      await p.context().close();
    }
    await sheet(b, 'custom', F, 4);
  }

  // 7. colour-blind / greyscale: snowflakes vs hazards vs Mochi, per level
  if (want('cvd')) {
    const p = await freshRun(b, 'desk'); const F = [];
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { VQ.level(l); const w = MK.debug.world;
        w.setTrack({ leaves: [0, 1, 2].map((k, i) => ({ x: 1.0 + i * 0.6, side: 'floor', kind: k, still: true })).concat([0, 1, 2].map((k, i) => ({ x: 1.3 + i * 0.6, side: 'ceil', kind: k, still: true }))),
          obstacles: [{ kind: 'vent', variant: 0, x: 3.4 }, { kind: 'vent', variant: 1, x: 4.6 }, { kind: 'sign', variant: 0, x: 3.6 }, { kind: 'sign', variant: 1, x: 5.0 }] });
        w.hero.invuln = 0; VQ.adv(0.05); }, lv);
      const clip = await p.evaluate(() => VQ.heroClip(0.9, 0.5, 0.5, 4.6));
      for (const [f, n] of [['', 'colour'], ['url(#deutan)', 'deutan'], ['url(#protan)', 'protan'], ['grayscale(1)', 'grey']]) {
        await p.evaluate(x => { document.getElementById('game').style.filter = x; }, f);
        await p.waitForTimeout(90); F.push(await grab(p, clip, 'L' + lv + ' ' + n));
      }
      await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
    }
    await sheet(b, 'cvd', F, 4);
    await p.context().close();
  }

  // 8. overlays vs Mochi: callouts at catch/combo/bump/levelUp/lights, both sides, desk + phone
  if (want('overlay')) {
    const F = [];
    for (const v of ['desk', 'phoneL', 'phone']) {
      const p = await freshRun(b, v);
      const full = await p.evaluate(() => VQ.full());
      for (const side of ['floor', 'ceil']) {
        await p.evaluate(s => { VQ.toSide(s); const w = MK.debug.world; w.combo = 3; w.comboT = w.comboWindow;
          w.setTrack({ leaves: [0.6, 1.0].map((x, i) => ({ x, side: s, kind: i, still: true })) }); }, side);
        await p.evaluate(() => VQ.adv(0.25)); await p.evaluate(() => VQ.frame());
        F.push(await grab(p, full, v + ' ' + side + ' combo'));
        await p.evaluate(s => { const w = MK.debug.world; w.setTrack({ obstacles: [{ kind: s === 'floor' ? 'vent' : 'sign', variant: 0, x: 0.7 }] }); VQ.adv(0.35); }, side);
        await p.evaluate(() => VQ.frame()); F.push(await grab(p, full, v + ' ' + side + ' bump'));
      }
      await p.evaluate(() => { VQ.level(1); VQ.toSide('floor'); MK.debug.gotoLevel(2); VQ.adv(1.4); }); await p.evaluate(() => VQ.frame());
      F.push(await grab(p, full, v + ' levelUp banner'));
      await p.context().close();
    }
    await sheet(b, 'overlay', F, 5);
  }

  console.log(errs.length ? 'NOTES/ERRORS:\n' + errs.join('\n') : 'no console errors');
  await b.close();
})();
