// Visual QA (garden re-theme): audit the REAL flower footprint (IsleArt.isleBox: petals ±0.82·S, −0.52·S..+0.45·S) of every
// resting flower / stone against the screen edges (safe area), the HUD, the bubble, the jar string (vineBox), the robin perch,
// Mika's home corner and each other, while the bot plays (ages 3–7 × 4 devices × seeds). Report-only.
//   node tests/visual/petals.js            → docs/reports/visual/petals.json (+ a console summary)
const { chromium, path, fs, serve, OUT, DEVICES, open } = require('./common');
const AGES = (process.env.AGES || '3,4,5,6,7').split(',').map(Number);
const SEEDS = (process.env.SEEDS || '1,2').split(',').map(Number);
const SECS = +(process.env.SECS || 22);

(async () => {
  const srv = await serve();
  const browser = await chromium.launch();
  const result = {};
  await Promise.all(Object.values(DEVICES).map(async dev => {
    const { ctx, page, errors } = await open(browser, dev);
    const agg = result[dev.name] = { frames: 0, issues: {} };
    for (const age of AGES) for (const seed of SEEDS) {
      await page.goto(`${srv.url}?mute=1&novoice=1&bot=1&autostart=1&autorestart=1&speed=6&age=${age}&seed=${seed}`);
      await page.waitForFunction(() => window.KG && KG.debug && KG.debug.world, null, { timeout: 60000 });
      await page.evaluate(() => {
        window.__pet = { frames: 0, issues: {} };
        const tick = () => {
          try {
            const w = KG.debug.world, L = w.layout, v = KG.debug.view();
            if (w.state === 'round' && (w.phase === 'play' || w.phase === 'aim')) {
              const S = L.S, bx = KG.IsleArt.isleBox(S);
              const rectOf = el => { if (!el || el.classList.contains('hidden')) return null; const r = el.getBoundingClientRect(); if (!r.width) return null; return { x0: (r.left - v.left) / v.s, y0: (r.top - v.top) / v.s, x1: (r.right - v.left) / v.s, y1: (r.bottom - v.top) / v.s }; };
              const box = b => b && { x0: b.x, y0: b.y, x1: b.x + b.w, y1: b.y + b.h };
              const keeps = { hud: rectOf(document.getElementById('hud')), bubble: rectOf(document.getElementById('bubble')), vine: box(L.vineBox), robin: box(L.perchBox), home: L.home && { x0: L.home.x0, y0: L.home.y0, x1: L.home.x1, y1: L.home.y1 } };
              const fl = w.isles.filter(m => m.state === 'rest' || m.state === 'stone' || m.state === 'docked').map(m => {
                const sc = m.scale || 1, top = m.thing && m.state !== 'stone' ? Math.min(bx.y0, -L.itemH) : bx.y0;
                return { id: m.id, st: m.state, x0: m.x + bx.x0 * sc, x1: m.x + bx.x1 * sc, y0: m.y + top * sc, y1: m.y + bx.y1 * sc };
              });
              const ov = (a, b) => { const w1 = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0), h1 = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0); return w1 > 2 && h1 > 2 ? Math.round(Math.min(w1, h1)) : 0; };
              const I = window.__pet.issues, add = (k, d) => { I[k] = Math.max(I[k] || 0, d); };
              window.__pet.frames++;
              for (const f of fl) {
                if (f.x0 < L.ins.left) add('petals off left edge', Math.round(L.ins.left - f.x0));
                if (f.x1 > L.W - L.ins.right) add('petals off right edge', Math.round(f.x1 - L.W + L.ins.right));
                if (f.y0 < L.ins.top) add('petals above safe top', Math.round(L.ins.top - f.y0));
                for (const k in keeps) if (keeps[k]) { const d = ov(f, keeps[k]); if (d) add(`${f.st} × ${k}`, d); }
                for (const g of fl) if (g.id > f.id && !(f.st === 'stone' && g.st === 'stone')) { const d = ov(f, g); if (d) add(`${f.st} × ${g.st}`, d); }
              }
            }
          } catch (e) { window.__pet.err = String(e); }
          requestAnimationFrame(tick);
        };
        requestAnimationFrame(tick);
      });
      await page.waitForTimeout(SECS * 1000);
      const r = await page.evaluate(() => window.__pet);
      agg.frames += r.frames;
      for (const k in r.issues) { const key = k; const cur = agg.issues[key] || { max: 0, where: [] }; cur.max = Math.max(cur.max, r.issues[k]); if (cur.where.length < 6) cur.where.push(`a${age}s${seed}:${r.issues[k]}`); agg.issues[key] = cur; }
      if (r.err) agg.err = r.err;
    }
    agg.errors = errors.slice(0, 5);
    await ctx.close();
  }));
  fs.writeFileSync(path.join(OUT, 'petals.json'), JSON.stringify(result, null, 1));
  for (const d in result) { console.log(d, 'frames', result[d].frames, result[d].err || ''); for (const k in result[d].issues) console.log('  ', k, 'max', result[d].issues[k].max, 'px', result[d].issues[k].where.join(' ')); }
  await browser.close(); srv.close && srv.close();
})().catch(e => { console.error(e); process.exit(1); });
