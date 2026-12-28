// Visual QA capture for Bonbon's Candy Chime Tower (penguin-candy-chime). Loads game/ via file:// and screenshots:
//  screens  – title, how to play (+bottom), settings, change pictures (+bottom), banner, play, pause, game over
//             at desk 1280×720, phoneL 844×390 (touch, DPR 3), phoneP 390×844 (touch, DPR 3), ipad 1024×768 (touch, DPR 2)
//  seasons  – every season mid-game with a tall tower, notes + a golden note (+ deuteranopia / protanopia on desk)
//  goal     – Trill's goal show + the level transition (crossfade + banner) as contact sheets
//  gold     – golden note spawn / float (figure-8) / catch / leave contact sheets
//  motion   – drop, perfect + bell, edge wobble, miss tumble, topple, note catch, encore contact sheets at speed 1
//  read     – pixel metrics (rail ↔ pulley line-up, note/gold contrast vs. the sky around them) → read_metrics.json
//  custom   – generated PNGs set through the Change Pictures screen (setInputFiles), then gameplay
// Output: tests/out/visual/*.png (gitignored).   Run: node tests/visual/capture.js [only=screens,seasons,goal,gold,motion,read,custom]
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const only = (process.argv.find(a => a.startsWith('only=')) || '').slice(5).split(',').filter(Boolean);
const want = n => !only.length || only.includes(n);
const VIEWS = {
  desk: { viewport: { width: 1280, height: 720 } },
  phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  phoneP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const ZONES = ['spring', 'summer', 'autumn', 'winter'];
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

// Colour-vision simulation matrices (Machado et al. 2009, severity 1.0)
const CVD = {
  deutan: '0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0',
  protan: '0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0'
};

async function open(b, view, q) {
  const ctx = await b.newContext(VIEWS[view]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(view + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(view + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.BCC && BCC.debug && BCC.Game && BCC.Game.mode !== 'boot', null, { timeout: 20000 });
  await p.evaluate(cvd => {
    window._ev = [];
    const R = BCC.Game.renderer, o = R.onEvents.bind(R);
    R.onEvents = evts => { for (const e of evts) window._ev.push({ type: e.type, t: performance.now() }); return o(evts); };
    document.body.insertAdjacentHTML('beforeend', '<svg width="0" height="0" style="position:absolute"><filter id="deutan"><feColorMatrix type="matrix" values="' + cvd.deutan +
      '"/></filter><filter id="protan"><feColorMatrix type="matrix" values="' + cvd.protan + '"/></filter></svg>');
    window.VQ = {
      dropWhen(src, timeout) {
        const pred = new Function('p', 'w', 'return (' + src + ')');
        return new Promise(res => {
          const t0 = performance.now();
          const tick = () => {
            const w = BCC.debug.world, p = w.phase === 'swing' && w.held && w.predictLanding();
            if (p && pred(p, w)) { BCC.debug.drop(); return res(true); }
            if (performance.now() - t0 > (timeout || 9000)) return res(false);
            requestAnimationFrame(tick);
          };
          tick();
        });
      },
      // a tower of n blocks, frozen in place
      tower(n, bells, jitter) {
        const w = BCC.debug.world, dx = []; for (let i = 0; i < n; i++) dx.push(jitter ? ((i * 37) % 11 - 5) * 0.03 : 0);
        w.setTower(dx, { lanterns: !!bells });
        w.hearts = w.maxHearts;
      },
      // put n floating notes beside the drop path
      notes(n, side, onPath) {
        const w = BCC.debug.world, band = w._appleBand(), L = w.layout;
        for (let i = 0; i < n; i++) {
          const x = onPath ? w.tower.topX : w.tower.topX + (side || 1) * (i % 2 ? -1 : 1) * L.unit * (0.9 + 0.25 * i);
          const sy = band.top + (band.bot - band.top) * (0.3 + 0.4 * (i / Math.max(1, n - 1)));
          w.appleList.push(w._newApple(x, sy, i));
        }
      },
      // CSS-px geometry for pixel checks
      geo() {
        const w = BCC.debug.world, R = BCC.Game.renderer, c = document.getElementById('game').getBoundingClientRect(), k = c.width / R.VW, L = w.layout, camY = R.camY();
        const S = L.unit * 1.55, s = w.saucer;
        const P = (x, y) => ({ x: c.left + x * k, y: c.top + (y - camY) * k });
        return {
          k, unit: L.unit * k, VW: R.VW, VH: R.VH,
          saucer: P(s.x, s.y), pulleyTop: P(s.x, s.y - S * (78 - 2) / 160), pulleyC: P(s.x, s.y - S * (78 - 14) / 160),
          rail: { y: c.top + ((s.y - camY) - S * (78 - 14) / 160) * k, h: Math.max(6, 0.16 * L.unit) * k },
          notes: w.appleList.filter(a => a.state === 'float').map(a => Object.assign(P(a.x, a.y), { r: a.r * k })),
          golds: w.goldList.filter(a => a.state === 'float').map(a => Object.assign(P(a.x, a.y), { r: a.r * k })),
          top: P(w.tower.topX, w.tower.topY), zone: w.zone, phase: w.phase
        };
      }
    };
  }, CVD);
  return p;
}
const shot = (p, name, clip) => p.screenshot({ path: OUT + '/' + name + '.png', clip });
const cvdShot = async (p, name, f) => {
  await p.evaluate(f => { document.getElementById('game').style.filter = 'url(#' + f + ')'; }, f); await sleep(80);
  await shot(p, name + '_' + f);
  await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
};
const freeze = p => p.evaluate(() => BCC.debug.setSpeed(0.0001));
const run = p => p.evaluate(() => BCC.debug.setSpeed(1));
const waitSwing = p => p.waitForFunction(() => BCC.debug.world.phase === 'swing' && BCC.debug.world.held, null, { timeout: 8000 }).catch(() => {});

async function sheet(p, name, n, gap, clip, cols) {
  const frames = [];
  for (let i = 0; i < n; i++) {
    const t = await p.evaluate(() => BCC.debug.world.time.toFixed(2));
    frames.push({ t, b64: (await p.screenshot(clip ? { clip, scale: 'css' } : { scale: 'css' })).toString('base64') });
    if (gap) await sleep(gap);
  }
  const vp = p.viewportSize(), cl = clip || { width: vp.width, height: vp.height };
  const c = cols || Math.min(6, n), sc = Math.min(1, 1800 / (c * cl.width)), w = Math.round(cl.width * sc);
  const html = '<body style="margin:0;background:#222;display:grid;grid-template-columns:repeat(' + c + ',' + w + 'px);gap:4px">' +
    frames.map(f => '<div style="position:relative"><img style="width:' + w + 'px;display:block" src="data:image/png;base64,' + f.b64 +
      '"><span style="position:absolute;left:4px;top:2px;color:#0f0;font:12px monospace;background:#000a">t=' + f.t + '</span></div>').join('') + '</body>';
  const q = await p.context().browser().newPage({ viewport: { width: Math.round(c * (w + 4)), height: 200 } });
  await q.setContent(html); await q.waitForTimeout(150);
  await q.screenshot({ path: OUT + '/sheet_' + name + '.png', fullPage: true }); await q.close();
}
// clip around the tower top (CSS px)
async function clipTop(p, wu, hu) {
  return p.evaluate(([wu, hu]) => {
    const w = BCC.debug.world, R = BCC.Game.renderer, c = document.getElementById('game').getBoundingClientRect(), k = c.width / R.VW, L = w.layout;
    const x = c.left + (L.cx - L.unit * wu / 2) * k, y = c.top + (w.tower.topY - R.camY() - L.unit * hu * 0.7) * k;
    const X = Math.max(0, Math.round(x)), Y = Math.max(0, Math.round(y));
    return { x: X, y: Y, width: Math.round(Math.min(innerWidth - X, L.unit * wu * k)), height: Math.round(Math.min(innerHeight - Y, L.unit * hu * k)) };
  }, [wu || 6, hu || 5]);
}

async function makePictures(p) {
  const imgs = await p.evaluate(() => {
    const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
    const bg = (top, bot, hill) => mk(1600, 900, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, top); gr.addColorStop(1, bot); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = hill; for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(150 + i * 260, 820, 160, 0, 7); g.fill(); } });
    return {
      hero: mk(400, 400, (g, w, h) => { g.fillStyle = '#5a8f3a'; g.fillRect(0, 0, w, h); g.fillStyle = '#c98a4b'; g.beginPath(); g.arc(200, 210, 140, 0, 7); g.fill();
        g.fillStyle = '#222'; g.beginPath(); g.arc(150, 180, 18, 0, 7); g.arc(250, 180, 18, 0, 7); g.fill(); g.fillStyle = '#e66'; g.beginPath(); g.arc(200, 260, 30, 0, 3.14); g.fill(); }),
      crate: mk(600, 400, (g, w, h) => { const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#2b6cb0'); gr.addColorStop(1, '#f6ad55'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#fff'; g.font = 'bold 160px sans-serif'; g.fillText('ABC', 80, 260); }),
      apple: mk(200, 200, g => { g.fillStyle = '#e53e3e'; g.beginPath(); g.arc(100, 100, 90, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(100, 100, 40, 0, 7); g.fill(); }),
      bg_spring: bg('#ffffff', '#f7f7f7', '#e8f8e0'),        // a near-white photo: worst case for white HUD / white blocks
      bg_winter: bg('#0b0b18', '#1a1a2a', '#05050a')         // a near-black photo: worst case for "never dark"
    };
  });
  const dir = OUT + '/_pics'; fs.mkdirSync(dir, { recursive: true });
  const files = {};
  for (const [k, v] of Object.entries(imgs)) { files[k] = dir + '/' + k + '.png'; fs.writeFileSync(files[k], Buffer.from(v.split(',')[1], 'base64')); }
  return files;
}

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const metrics = {};
  try {
    // ---------- 1. every screen at every viewport ----------
    if (want('screens')) for (const v of Object.keys(VIEWS)) {
      const p = await open(b, v);
      await sleep(2500); await shot(p, v + '_title');
      metrics[v + '_title'] = await p.evaluate(() => {
        const r = e => { const b = document.querySelector(e); if (!b) return null; const q = b.getBoundingClientRect(); return { x: q.x, y: q.y, w: q.width, h: q.height, right: q.right, bottom: q.bottom }; };
        const wrap = document.querySelector('.title-wrap'), scr = document.getElementById('scrTitle');
        return { icon: r('#titleIcon'), logo: r('.logo'), l1: r('.logo .l1'), l2: r('.logo .l2'), tag: r('.tagline'), menu: r('#scrTitle .menu'), best: r('.best-line'),
          wrap: r('.title-wrap'), vw: innerWidth, vh: innerHeight, scrollH: scr.scrollHeight, clientH: scr.clientHeight, wrapScroll: wrap.scrollHeight };
      });
      for (const [btn, name] of [['btnHow', 'how'], ['btnSettings', 'settings'], ['btnCustomize', 'custom']]) {
        await p.click('#' + btn); await sleep(450); await shot(p, v + '_' + name);
        await p.evaluate(() => { const s = document.querySelector('.screen:not(.hidden)'); if (s) s.scrollTop = 1e5; const pn = document.querySelector('.screen:not(.hidden) .panel'); if (pn) pn.scrollTop = 1e5; });
        await sleep(200); await shot(p, v + '_' + name + '_bottom');
        await p.click('.screen:not(.hidden) .btn-back'); await sleep(350);
      }
      await p.click('#btnPlay'); await sleep(800); await shot(p, v + '_banner');
      await sleep(2000); await shot(p, v + '_play_start');
      await p.evaluate(() => { BCC.debug.setBot(true, 0.9); BCC.debug.setSpeed(3); });
      await p.waitForFunction(() => BCC.debug.world.placed >= 6, null, { timeout: 40000 }).catch(() => errs.push(v + ' slow'));
      await run(p); await sleep(300); await shot(p, v + '_play');
      await p.click('#btnPause'); await sleep(450); await shot(p, v + '_pause');
      await p.click('#btnResume'); await sleep(200);
      await p.evaluate(() => { BCC.debug.setBot(true, 0); BCC.debug.world.hearts = 1; BCC.debug.setSpeed(8); });
      await p.waitForFunction(() => { const w = BCC.debug.world; if (w.hearts > 1) w.hearts = 1; return BCC.debug.mode === 'over'; }, null, { timeout: 90000, polling: 100 }).catch(() => errs.push(v + ' no over'));
      await run(p); await sleep(1300); await shot(p, v + '_over');
      await p.context().close();
    }

    // ---------- 2. every season mid-game with a tall tower, + colour-blind ----------
    if (want('seasons')) for (const v of Object.keys(VIEWS)) {
      const p = await open(b, v, '&autostart=1&diff=normal');
      for (let z = 0; z < 4; z++) {
        await p.evaluate(z => { BCC.debug.gotoLevel(z); }, z); await sleep(2700);   // crossfade + banner gone
        const goal = await p.evaluate(() => BCC.debug.world.goal);
        await run(p); await waitSwing(p);
        await p.evaluate(n => { VQ.tower(n, false, true); const w = BCC.debug.world; for (let i = 0; i < w.tower.list.length; i += 3) w.tower.list[i].lantern = true; VQ.notes(2); BCC.debug.spawnGold(); }, goal - 2);
        await sleep(700); await freeze(p); await sleep(120);
        await shot(p, v + '_season_' + ZONES[z]);
        metrics[v + '_season_' + ZONES[z]] = await p.evaluate(() => VQ.geo());
        if (v === 'desk') { await cvdShot(p, v + '_season_' + ZONES[z], 'deutan'); await cvdShot(p, v + '_season_' + ZONES[z], 'protan'); }
        await run(p);
      }
      await p.context().close();
    }

    // ---------- 3. Trill's goal show + level transition ----------
    if (want('goal')) for (const v of ['desk', 'phoneP', 'phoneL']) {
      for (const z of (v === 'desk' ? [0, 3] : [2])) {
        const p = await open(b, v, '&autostart=1&diff=easy&level=' + z);
        await sleep(2600);
        await p.evaluate(() => { const w = BCC.debug.world; VQ.tower(w.goal - 2, true); BCC.debug.setBot(true, 1); });
        await p.waitForFunction(() => BCC.debug.world.phase === 'goal', null, { timeout: 30000 }).catch(() => errs.push(v + ' no goal'));
        await p.evaluate(() => BCC.debug.setBot(false));
        await sheet(p, v + '_goal_' + ZONES[z], 12, 260, null, 4);
        await p.waitForFunction(() => { const g = BCC.debug.world.ghost; return g && g.wave; }, null, { timeout: 8000 }).catch(() => {});
        await shot(p, v + '_goal_wave_' + ZONES[z]);
        await p.waitForFunction(() => ['travel', 'swing'].includes(BCC.debug.world.phase), null, { timeout: 15000, polling: 16 }).catch(() => errs.push(v + ' no travel'));
        await sheet(p, v + '_travel_' + ZONES[z], 12, 140, null, 4);
        await p.waitForFunction(() => BCC.debug.world.phase === 'swing', null, { timeout: 15000 }).catch(() => {});
        await sleep(300); await shot(p, v + '_next_banner_' + ZONES[z]);
        await p.context().close();
      }
    }

    // ---------- 4. the golden note ----------
    if (want('gold')) for (const v of ['desk', 'phoneP']) for (const z of (v === 'desk' ? [0, 3] : [1])) {
      const p = await open(b, v, '&autostart=1&diff=normal&level=' + z);
      const Z = v + '_' + ZONES[z];
      await sleep(2700); await waitSwing(p);
      await p.evaluate(() => VQ.tower(5, false)); await sleep(400);
      const g = await p.evaluate(() => !!BCC.debug.spawnGold());
      if (!g) errs.push(Z + ': gold did not spawn');
      await sheet(p, Z + '_gold_spawn', 8, 60, null, 4);
      await sleep(300); await shot(p, Z + '_gold_float');
      const cl = await clipTop(p, 6, 7);
      await sheet(p, Z + '_gold_fig8', 12, 280, cl, 6);
      const ok = await p.evaluate(() => VQ.dropWhen('w.goldList.some(m => m.state==="float" && Math.abs(m.x - w.held.x) < w.held.w*0.15 && m.x - m.prevX < 0 === w.held.x > m.ax)', 14000));
      if (ok) await sheet(p, Z + '_gold_catch', 12, 30, null, 4); else errs.push(Z + ': could not aim at the gold');
      await sleep(1500);
      const caught = await p.evaluate(() => BCC.debug.world.golds);
      console.log(Z, 'gold caught', caught);
      // leave: spawn one and drop twice far from it
      await waitSwing(p);
      await p.evaluate(() => { const w = BCC.debug.world, g = BCC.debug.spawnGold(); if (g) { const d = w.tower.topX < w.layout.cx ? 1 : -1; g.ax += d * w.layout.unit * 1.8; } });
      const lv = p.waitForFunction(() => BCC.debug.world.goldList.some(m => m.state === 'leaving'), null, { timeout: 20000, polling: 16 }).then(() => true).catch(() => false);
      for (let i = 0; i < 3; i++) {
        if (await p.evaluate(() => BCC.debug.world.goldList.some(m => m.state === 'leaving') || !BCC.debug.world.goldList.some(m => m.state === 'float'))) break;
        await waitSwing(p);
        await p.evaluate(() => VQ.dropWhen('p.ok && Math.abs(p.dx) < w.held.w*0.2 && w.goldList.every(m => m.state!=="float" || Math.abs(m.x - w.held.x) > w.held.w*0.9)', 12000));
        await sleep(300);
      }
      if (await lv) await sheet(p, Z + '_gold_leave', 8, 100, null, 4); else errs.push(Z + ': no gold leaving');
      await p.context().close();
    }

    // ---------- 5. motion contact sheets at speed 1 ----------
    if (want('motion')) for (const z of [0, 3]) {
      const p = await open(b, 'desk', '&autostart=1&diff=normal&level=' + z);
      const Z = ZONES[z];
      await sleep(2700); await waitSwing(p);
      await p.evaluate(() => VQ.tower(3, false)); await sleep(300);
      let clip = await clipTop(p, 6, 7);
      await p.evaluate(() => VQ.dropWhen('Math.abs(w.saucer.vx) > 50'));
      await sheet(p, Z + '_drop', 12, 0, clip, 6);
      await sleep(1400); await waitSwing(p); clip = await clipTop(p, 6, 6);
      await p.evaluate(() => VQ.dropWhen('p.perfect && Math.abs(p.dx)<2'));
      await sheet(p, Z + '_perfect', 12, 0, clip, 6);
      await sleep(1400); await waitSwing(p); clip = await clipTop(p, 6, 5);
      await p.evaluate(() => VQ.dropWhen('p.ok && !p.perfect && Math.abs(p.dx) > w.held.w*0.33'));
      await sheet(p, Z + '_edge', 12, 0, clip, 6);
      await sleep(1500); await waitSwing(p); clip = await clipTop(p, 7, 7);
      await p.evaluate(() => VQ.dropWhen('!p.ok && Math.abs(p.dx) < w.held.w*0.75'));
      await sheet(p, Z + '_miss', 12, 20, clip, 6);
      await sleep(2500); await waitSwing(p);
      // note catch + encore (9 notes banked → the next one is an Encore)
      await p.evaluate(() => { const w = BCC.debug.world; w.pieApples = 9; w.hearts = w.maxHearts - 1; w.appleList.length = 0; VQ.notes(1, 1, true); });
      clip = await clipTop(p, 7, 8);
      await p.evaluate(() => VQ.dropWhen('p.ok && Math.abs(p.dx) < w.held.w*0.2'));
      await sheet(p, Z + '_note_encore', 12, 40, null, 4);
      const enc = await p.evaluate(() => window._ev.filter(e => e.type === 'pie').length);
      if (!enc) errs.push(Z + ': no encore event');
      await sleep(1500);
      let toppled = false;
      for (let i = 0; i < 9 && !toppled; i++) {
        if (await p.evaluate(() => BCC.debug.mode === 'over')) break;
        await waitSwing(p);
        await p.evaluate(() => { window._ev = []; BCC.debug.world.hearts = BCC.debug.world.maxHearts; });
        await p.evaluate(() => VQ.dropWhen('p.ok && p.dx > w.held.w*0.4'));
        await sheet(p, Z + '_topple', 12, 40, { x: 240, y: 0, width: 800, height: 720 }, 6);
        toppled = await p.evaluate(() => window._ev.some(e => e.type === 'topple'));
        await sleep(1500);
      }
      if (!toppled) errs.push(Z + ': could not provoke a topple');
      await p.context().close();
    }

    // ---------- 6. readability geometry (rail line-up) at every viewport ----------
    if (want('read')) for (const v of Object.keys(VIEWS)) {
      const p = await open(b, v, '&autostart=1&diff=normal');
      await sleep(2700); await waitSwing(p); await freeze(p); await sleep(100);
      const g = await p.evaluate(() => VQ.geo());
      metrics[v + '_rail'] = g;
      const S = g.unit * 1.55;
      await shot(p, v + '_rail_zoom', { x: Math.max(0, g.saucer.x - S), y: Math.max(0, g.pulleyTop.y - S * 0.3), width: Math.round(S * 2), height: Math.round(S * 1.4) });
      // Bonbon at both ends of the swing (under the HUD panels / buttons?)
      for (const side of [-1, 1]) {
        await run(p);
        await p.waitForFunction(s => { const w = BCC.debug.world, L = w.layout; return s * (w.saucer.x - L.cx) > L.swingA * 0.97; }, side, { timeout: 15000, polling: 16 }).catch(() => errs.push(v + ' no swing end ' + side));
        await freeze(p); await sleep(400);
        await shot(p, v + '_swing_' + (side < 0 ? 'left' : 'right'));
        metrics[v + '_swing_' + side] = await p.evaluate(() => VQ.geo());
      }
      await p.context().close();
    }

    // ---------- 7. custom pictures ----------
    if (want('custom')) for (const v of ['desk', 'phoneP']) {
      const p = await open(b, v);
      const files = await makePictures(p);
      await p.click('#btnCustomize'); await sleep(300);
      const ids = await p.evaluate(() => BCC.Assets.SLOTS.map(s => s.id));
      for (const id of Object.keys(files)) {
        const i = ids.indexOf(id);
        if (i < 0) { errs.push('no slot ' + id); continue; }
        const [chooser] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]').click()]);
        await chooser.setFiles(files[id]); await sleep(700);
      }
      await shot(p, v + '_custom_filled');
      await p.evaluate(() => { const s = document.querySelector('#scrCustom'); s.scrollTop = 1e5; const pn = s.querySelector('.panel'); if (pn) pn.scrollTop = 1e5; });
      await sleep(200); await shot(p, v + '_custom_filled_bottom');
      await p.click('#scrCustom .btn-back'); await sleep(300);
      await p.click('#btnPlay'); await sleep(2600);
      for (const z of [0, 3]) {
        await p.evaluate(z => BCC.debug.gotoLevel(z), z); await sleep(2600); await waitSwing(p);
        await p.evaluate(z => { VQ.tower(z ? 13 : 5, z === 3, true); VQ.notes(2); BCC.debug.spawnGold(); }, z); await sleep(1200);
        await freeze(p); await sleep(100); await shot(p, v + '_custom_play_' + ZONES[z]); await run(p);
      }
      await p.evaluate(() => { for (const s of BCC.Assets.SLOTS) BCC.Assets.clearCustom && BCC.Assets.clearCustom(s.id); });
      await p.context().close();
    }
  } finally {
    const mf = OUT + '/read_metrics.json';
    const old = fs.existsSync(mf) ? JSON.parse(fs.readFileSync(mf, 'utf8')) : {};
    fs.writeFileSync(mf, JSON.stringify(Object.assign(old, metrics), null, 1));
    console.log(errs.length ? 'NOTES/ERRORS:\n' + errs.join('\n') : 'no console errors');
    await b.close();
  }
})();
