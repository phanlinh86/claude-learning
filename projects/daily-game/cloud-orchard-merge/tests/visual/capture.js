// Visual QA capture: menus on 5 viewports, gameplay in every zone, juice moments, motion contact sheets,
// colour-blind (greyscale / deuteranopia) versions of the boards. Output: tests/visual/out/*.png
// Run: node tests/visual/capture.js   (uses the installed chromium; no network)
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.resolve(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const VPS = {
  desk: { viewport: { width: 1280, height: 720 } },
  phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  phoneP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ipadL: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ipadP: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
};
const ONLY = process.argv[2] || 'all';
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
  const srv = await serve(), GAME = srv.url;
  const b = await chromium.launch();
  const page = async (vp, q) => {
    const ctx = await b.newContext(VPS[vp]);
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(vp + ': ' + e));
    p.on('console', m => { if (m.type() === 'error') errs.push(vp + ': ' + m.text()); });
    await p.goto(GAME + '?mute=1&' + q);
    await p.waitForFunction(() => window.DDO && DDO.debug && DDO.debug.world && (DDO.debug.mode === 'title' || DDO.debug.mode === 'playing'), null, { timeout: 15000 });
    return p;
  };
  const shot = (p, name) => p.screenshot({ path: path.join(OUT, name + '.png') });
  const aim = p => p.waitForFunction(() => DDO.debug.world.phase === 'aim', null, { timeout: 10000 }).catch(() => errs.push('no aim'));
  // a half-full board with every piece kind (no triples touching)
  const LAYOUT = [
    [0, 0, 'plant', 0], [1, 0, 'plant', 1], [2, 0, 'plant', 2], [3, 0, 'plant', 3], [4, 0, 'pebble', 0], [5, 0, 'crystal', 0],
    [0, 1, 'plant', 1], [1, 1, 'plant', 2], [2, 1, 'plant', 3], [3, 1, 'pebble', 0], [4, 1, 'plant', 0], [5, 1, 'rainbow', 0],
    [0, 2, 'plant', 0], [3, 2, 'plant', 2], [5, 2, 'plant', 1]
  ];
  const layout = (p, extra) => p.evaluate(([L, X]) => { DDO.debug.clear(); for (const a of L) DDO.debug.set(...a); for (const a of (X || [])) DDO.debug.set(...a); for (const row of DDO.debug.world.grid) for (const q of row) if (q) q.born = -5; }, [LAYOUT, extra]);
  const setCur = (p, kind, tier) => p.evaluate(([k, t]) => { DDO.debug.world.current = { id: 900 + Math.random() * 99 | 0, kind: k, tier: t, born: 0 }; }, [kind, tier]);

  // ---------- 1. menus on every viewport ----------
  if (ONLY === 'all' || ONLY === 'menus') for (const vp of Object.keys(VPS)) {
    let p = await page(vp, 'seed=7');
    await sleep(3000); await shot(p, `menu_title_${vp}`);
    for (const s of ['scrHow', 'scrSettings', 'scrCustom']) { await p.evaluate(s => DDO.UI.open(s, 'scrTitle'), s); await sleep(500); await shot(p, `menu_${s.slice(3).toLowerCase()}_${vp}`); }
    await p.context().close();
    p = await page(vp, 'seed=7&autostart=1&diff=easy');
    await sleep(2800);
    await layout(p); await sleep(400);
    await shot(p, `play_zone0_${vp}`);
    await p.evaluate(() => DDO.Game.pause()); await sleep(400); await shot(p, `menu_pause_${vp}`);
    await p.evaluate(() => DDO.Game.resume());
    await p.goto(GAME + '?mute=1&seed=7&autostart=1&diff=hard');
    await p.waitForFunction(() => DDO.debug && DDO.debug.mode === 'playing');
    await p.evaluate(() => DDO.debug.fill(1)); await sleep(300);
    await p.evaluate(() => { const w = DDO.debug.world; w.current = { id: 998, kind: 'pebble', tier: 0, born: 0 }; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) if (!w.grid[r][c]) return DDO.debug.place(c, r); });
    await p.waitForFunction(() => DDO.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push(vp + ' no over'));
    await sleep(1200); await shot(p, `menu_over_${vp}`);
    await p.context().close();
  }

  // ---------- 2. gameplay in every zone (desk + phones + ipad) ----------
  if (ONLY === 'all' || ONLY === 'zones') for (const vp of Object.keys(VPS)) {
    const p = await page(vp, 'seed=5&autostart=1&diff=easy');
    await sleep(2600);
    for (const z of [0, 1, 2, 3]) {
      await p.evaluate(z => DDO.debug.gotoLevel(z), z);
      await p.waitForFunction(() => !DDO.debug.getState().descend, null, { timeout: 8000 }).catch(() => {});
      await sleep(2700);   // let the banner fade
      await layout(p);
      await p.evaluate(() => { const w = DDO.debug.world; w.combo = 4; w.mult = 2; w.apples = Math.floor(w.goal / 2); w.cursor = { c: 2, r: 2 }; });
      await setCur(p, 'plant', 1);
      await sleep(1200);
      await shot(p, `zone${z}_${vp}`);
    }
    await p.context().close();
  }

  // ---------- 3. juice moments (desk and portrait phone) ----------
  if (ONLY === 'all' || ONLY === 'moments') for (const vp of ['desk', 'phoneP', 'phoneL']) {
    const p = await page(vp, 'seed=9&autostart=1&diff=easy');
    await sleep(2800);
    const W = 'DDO.debug.world';
    // hover preview: two seeds + current seed, cursor on the merge square
    await p.evaluate(() => { DDO.debug.clear(); DDO.debug.set(1, 1, 'plant', 0); DDO.debug.set(3, 1, 'plant', 0); DDO.debug.set(2, 2, 'plant', 1); DDO.debug.world.current = { id: 990, kind: 'plant', tier: 0, born: 0 }; DDO.debug.world.setCursor(2, 1); DDO.Game.renderer.hover = { c: 2, r: 1 }; });
    await sleep(700); await shot(p, `m_hover_${vp}`);
    // merge mid-hop
    await p.evaluate(() => { DDO.debug.setSpeed(0.3); DDO.debug.place(2, 1); });
    await p.waitForFunction(() => DDO.debug.world.hops.length > 0, null, { timeout: 8000 }).catch(() => errs.push('no hop'));
    await sleep(120); await shot(p, `m_hop_${vp}`);
    await p.evaluate(() => DDO.debug.setSpeed(1)); await aim(p);
    // harvest: two saplings + current sapling → tree → apples fly
    await p.evaluate(() => { DDO.debug.clear(); DDO.debug.set(0, 3, 'plant', 2); DDO.debug.set(2, 3, 'plant', 2); DDO.debug.world.current = { id: 991, kind: 'plant', tier: 2, born: 0 }; DDO.debug.place(1, 3); });
    await p.waitForFunction(() => DDO.Game.renderer.apples.some(a => a.t > 0.25), null, { timeout: 10000 }).catch(() => errs.push('no apples'));
    await shot(p, `m_harvest_${vp}`);
    await sleep(250); await shot(p, `m_harvest2_${vp}`);
    await aim(p);
    // crystal pop (burrow)
    await p.evaluate(() => { DDO.debug.gotoLevel(1); }); await sleep(3000); await aim(p);
    await p.evaluate(() => { DDO.debug.clear(); DDO.debug.set(1, 2, 'pebble', 0); DDO.debug.set(3, 2, 'pebble', 0); DDO.debug.set(0, 0, 'plant', 1); DDO.debug.set(5, 0, 'plant', 2); DDO.debug.world.current = { id: 992, kind: 'pebble', tier: 0, born: 0 }; DDO.debug.place(2, 2); });
    await p.waitForFunction(() => { const g = DDO.debug.world.grid[2][2]; return g && g.kind === 'crystal' && g.leaving != null && DDO.debug.world.time - g.leaving > 0.45; }, null, { timeout: 10000 }).catch(() => errs.push('no crystal pop'));
    await shot(p, `m_crystal_${vp}`);
    await sleep(300); await shot(p, `m_crystal2_${vp}`);
    await aim(p);
    // rainbow drop held (cellar)
    await p.evaluate(() => DDO.debug.gotoLevel(2)); await sleep(3000); await aim(p);
    await layout(p);
    await p.evaluate(() => { DDO.debug.gift(); DDO.debug.world.current = { id: 993, kind: 'rainbow', tier: 0, born: 0 }; DDO.debug.world.setCursor(1, 2); DDO.Game.renderer.hover = { c: 1, r: 2 }; });
    await sleep(500); await shot(p, `m_rainbow_${vp}`);
    // vine ×1 / ×3 / ×5 (grotto)
    await p.evaluate(() => { DDO.Game.renderer.hover = null; DDO.debug.world.cursor = null; DDO.debug.gotoLevel(3); }); await sleep(3000);
    await layout(p);
    for (const [combo, m] of [[0, 1], [7, 3], [12, 5]]) {
      await p.evaluate(([c, m]) => { const w = DDO.debug.world; w.combo = c; w.mult = m; w.dry = 1; }, [combo, m]);
      await sleep(2000); await shot(p, `m_vine_x${m}_${vp}`);
    }
    // wilt: combo 7, dry 2, a lonely drop
    await p.evaluate(() => { const w = DDO.debug.world; DDO.debug.clear(); w.combo = 7; w.mult = 3; w.dry = 2; w.current = { id: 994, kind: 'plant', tier: 3 - 3, born: 0 }; DDO.debug.set(5, 4, 'plant', 2); });
    await sleep(1500);
    await p.evaluate(() => DDO.debug.place(0, 0));
    await p.waitForFunction(() => DDO.Game.renderer.texts.some(t => /wilt/.test(t.s)), null, { timeout: 8000 }).catch(() => errs.push('no wilt'));
    await sleep(200); await shot(p, `m_wilt_${vp}`);
    await sleep(500); await shot(p, `m_wilt2_${vp}`);
    await aim(p);
    // near-full warning (orchard)
    await p.evaluate(() => DDO.debug.gotoLevel(0)); await sleep(3000); await aim(p);
    await p.evaluate(() => { DDO.debug.fill(5); const w = DDO.debug.world; w.current = { id: 995, kind: 'pebble', tier: 0, born: 0 }; for (let r = 4; r >= 0; r--) for (let c = 0; c < 6; c++) if (!w.grid[r][c]) return DDO.debug.place(c, r); });
    await p.waitForFunction(() => DDO.Game.renderer.fullPulse > 0.5, null, { timeout: 8000 }).catch(() => errs.push('no nearFull'));
    for (let i = 0; i < 3; i++) { await sleep(90); await shot(p, `m_nearfull${i}_${vp}`); }
    await aim(p);
    // Mo's rescue (easy has a rescue)
    await p.evaluate(() => { const w = DDO.debug.world; w.rescues = 1; DDO.debug.fill(1); w.current = { id: 996, kind: 'pebble', tier: 0, born: 0 }; for (let r = 0; r < 5; r++) for (let c = 0; c < 6; c++) if (!w.grid[r][c]) return DDO.debug.place(c, r); });
    await p.waitForFunction(() => DDO.debug.world.mole && DDO.debug.world.mole.t > 0.35, null, { timeout: 10000 }).catch(() => errs.push('no mole'));
    await shot(p, `m_mo_${vp}`);
    await p.waitForFunction(() => DDO.debug.world.mole && DDO.debug.world.mole.t / DDO.debug.world.mole.dur > 0.65, null, { timeout: 10000 }).catch(() => {});
    await shot(p, `m_mo2_${vp}`);
    await aim(p);
    // Basket full → Dig down → next zone banner
    await p.evaluate(() => { const w = DDO.debug.world; DDO.debug.clear(); w.apples = w.goal - 1; DDO.debug.set(0, 0, 'plant', 2); DDO.debug.set(2, 0, 'plant', 2); DDO.debug.set(4, 3, 'plant', 1); DDO.debug.set(5, 2, 'pebble', 0); w.current = { id: 997, kind: 'plant', tier: 2, born: 0 }; DDO.debug.place(1, 0); });
    await p.waitForFunction(() => DDO.debug.world.phase === 'clear', null, { timeout: 10000 }).catch(() => errs.push('no clear'));
    for (const [i, tc] of [[0, 0.3], [1, 0.8], [2, 1.3], [3, 1.8], [4, 2.3]]) {
      await p.waitForFunction(tc => DDO.debug.world.phase !== 'clear' || DDO.debug.world.clearT >= tc, tc, { timeout: 6000 }).catch(() => {});
      await shot(p, `m_clear${i}_${vp}`);
    }
    await p.waitForFunction(() => DDO.debug.world.phase !== 'clear', null, { timeout: 6000 }).catch(() => {});
    await sleep(500); await shot(p, `m_levelup_${vp}`);
    await sleep(1200); await shot(p, `m_levelup2_${vp}`);
    // custom pictures: Drizzle, apple and the orchard background
    await p.evaluate(async () => {
      const mk = (w, h, f) => { const c = document.createElement('canvas'); c.width = w; c.height = h; f(c.getContext('2d'), w, h); return c.toDataURL('image/png'); };
      const hero = mk(256, 256, (g, w, h) => { g.fillStyle = '#3a7bd5'; g.fillRect(0, 0, w, h); g.fillStyle = '#ffd34d'; g.beginPath(); g.arc(128, 128, 90, 0, 7); g.fill(); g.fillStyle = '#222'; g.beginPath(); g.arc(98, 110, 12, 0, 7); g.arc(158, 110, 12, 0, 7); g.fill(); g.lineWidth = 8; g.beginPath(); g.arc(128, 140, 40, 0.2, 2.9); g.stroke(); });
      const apple = mk(128, 128, (g, w, h) => { g.fillStyle = '#7a2ad5'; g.beginPath(); g.moveTo(64, 8); g.lineTo(120, 120); g.lineTo(8, 120); g.closePath(); g.fill(); });
      const bg = mk(800, 600, (g, w, h) => { for (let i = 0; i < 20; i++) { g.fillStyle = i % 2 ? '#e94e77' : '#f6d743'; g.fillRect(i * 40, 0, 40, h); } g.fillStyle = '#1b998b'; g.fillRect(0, 450, w, 150); });
      await DDO.Storage.set('img_hero', hero); await DDO.Storage.set('shape_hero', 'circle');
      await DDO.Storage.set('img_apple', apple); await DDO.Storage.set('shape_apple', 'fit');
      await DDO.Storage.set('img_bg_orchard', bg);
      await DDO.Assets.loadCustom(); DDO.Game.picturesChanged();
      DDO.debug.gotoLevel(0);
    });
    await sleep(3000); await aim(p);
    await layout(p);
    await p.evaluate(() => DDO.debug.set(3, 0, 'plant', 2));
    await p.evaluate(() => { DDO.debug.set(1, 4, 'plant', 2); DDO.debug.set(2, 3, 'plant', 2); DDO.debug.world.current = { id: 999, kind: 'plant', tier: 2, born: 0 }; DDO.debug.place(2, 4); });
    await p.waitForFunction(() => DDO.Game.renderer.apples.some(a => a.t > 0.3), null, { timeout: 10000 }).catch(() => errs.push('no custom apples'));
    await shot(p, `m_custom_${vp}`);
    await p.evaluate(() => DDO.UI.open('scrCustom', 'scrTitle')); await sleep(600); await shot(p, `m_custom_screen_${vp}`);
    await p.context().close();
  }

  // ---------- 4. motion bursts → contact sheets ----------
  if (ONLY === 'all' || ONLY === 'motion') {
    const p = await page('desk', 'seed=11&autostart=1&diff=easy');
    await sleep(2800);
    const burst = async (name, n, setup, speed) => {
      await aim(p);
      await p.evaluate(setup);
      await p.evaluate(s => DDO.debug.setSpeed(s), speed);
      const clip = await p.evaluate(() => { const R = DDO.Game.renderer, cv = R.canvas.getBoundingClientRect(), k = cv.width / R.VW; return { x: cv.left + (R.bx - 1.2 * R.C) * k, y: cv.top + Math.max(0, R.by - 2.6 * R.C) * k, width: 8.4 * R.C * k, height: 7.8 * R.C * k }; });
      const frames = [];
      const t0 = Date.now();
      for (let i = 0; i < n; i++) {
        const buf = await p.screenshot({ clip, type: 'jpeg', quality: 80 });
        frames.push({ t: Date.now() - t0, d: buf.toString('base64'), ph: await p.evaluate(() => DDO.debug.world.phase + ' ' + DDO.debug.world.time.toFixed(2)) });
        await sleep(Math.max(0, 50 * (i + 1) - (Date.now() - t0)));
      }
      await p.evaluate(() => DDO.debug.setSpeed(1));
      fs.writeFileSync(path.join(OUT, 'frames_' + name + '.json'), JSON.stringify(frames.map(f => ({ t: f.t, ph: f.ph }))));
      return frames;
    };
    const sheets = {};
    sheets.drop = await burst('drop', 24, () => { DDO.debug.clear(); DDO.debug.set(0, 0, 'plant', 1); DDO.debug.world.current = { id: 801, kind: 'plant', tier: 1, born: 0 }; DDO.debug.place(4, 0); }, 0.35);
    sheets.hop = await burst('hop', 24, () => { DDO.debug.clear(); DDO.debug.set(1, 1, 'plant', 0); DDO.debug.set(2, 2, 'plant', 0); DDO.debug.world.current = { id: 802, kind: 'plant', tier: 0, born: 0 }; DDO.debug.place(2, 1); }, 0.35);
    sheets.harvest = await burst('harvest', 30, () => { DDO.debug.clear(); DDO.debug.set(1, 2, 'plant', 2); DDO.debug.set(3, 2, 'plant', 2); DDO.debug.world.current = { id: 803, kind: 'plant', tier: 2, born: 0 }; DDO.debug.place(2, 2); }, 0.6);
    // compose sheets in a blank page
    const sp = await b.newPage({ viewport: { width: 1800, height: 1200 } });
    for (const [name, fr] of Object.entries(sheets)) {
      const cols = 6;
      const html = '<body style="margin:0;background:#222;font:12px monospace;color:#fff"><div style="display:grid;grid-template-columns:repeat(' + cols + ',1fr);gap:2px">' +
        fr.map((f, i) => '<div style="position:relative"><img style="width:100%;display:block" src="data:image/jpeg;base64,' + f.d + '"><span style="position:absolute;left:3px;top:2px;background:#000a">#' + i + ' ' + f.t + 'ms ' + f.ph + '</span></div>').join('') + '</div></body>';
      await sp.setContent(html); await sleep(300);
      await sp.screenshot({ path: path.join(OUT, 'sheet_' + name + '.png'), fullPage: true });
    }
    await sp.close(); await p.context().close();
  }

  // ---------- 5. colour-blind versions of the zone boards (desk + phone portrait) ----------
  if (ONLY === 'all' || ONLY === 'cvd') {
    const sp = await b.newPage({ viewport: { width: 1400, height: 900 } });
    await sp.setContent('<canvas id=c></canvas>');
    for (const vp of ['desk', 'phoneP']) for (const z of [0, 1, 2, 3]) {
      const f = path.join(OUT, `zone${z}_${vp}.png`); if (!fs.existsSync(f)) continue;
      const src = 'data:image/png;base64,' + fs.readFileSync(f).toString('base64');
      for (const mode of ['grey', 'deut']) {
        const out = await sp.evaluate(async ([src, mode]) => {
          const img = new Image(); img.src = src; await img.decode();
          const c = document.getElementById('c'); c.width = img.width; c.height = img.height;
          const g = c.getContext('2d'); g.drawImage(img, 0, 0);
          const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
          // Machado 2009 deuteranopia (severity 1.0), applied in linear-ish sRGB (approximation)
          const M = [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881];
          for (let i = 0; i < a.length; i += 4) {
            const r = a[i], gg = a[i + 1], bb = a[i + 2];
            if (mode === 'grey') { const y = 0.299 * r + 0.587 * gg + 0.114 * bb; a[i] = a[i + 1] = a[i + 2] = y; }
            else { a[i] = M[0] * r + M[1] * gg + M[2] * bb; a[i + 1] = M[3] * r + M[4] * gg + M[5] * bb; a[i + 2] = M[6] * r + M[7] * gg + M[8] * bb; }
          }
          g.putImageData(d, 0, 0); return c.toDataURL('image/png');
        }, [src, mode]);
        fs.writeFileSync(path.join(OUT, `cvd_${mode}_zone${z}_${vp}.png`), Buffer.from(out.split(',')[1], 'base64'));
      }
    }
    await sp.close();
  }

  await b.close(); srv.close();
  console.log(errs.length ? 'ISSUES\n' + errs.join('\n') : 'captured OK');
})();
