// Dense geometry sweep: every frame at speed 1, all 4 moods, age 7 (5 pieces), tall portrait + landscape; every hanging
// piece tapped (max swing kick) while sampling. Reports pieces/pegs/rope off screen or in drop zones, shadow grabs.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const serve = require('./serve');
const src = fs.readFileSync(path.join(__dirname, 'qa_touch.js'), 'utf8');
const geo = src.slice(src.indexOf('function geoCheck'), src.indexOf('/* ------------------------------------------------------------------ bot sessions'));
const DEV = process.env.DEVS ? JSON.parse(process.env.DEVS) : [[393, 852, 3], [375, 667, 2], [430, 932, 3], [820, 1180, 2], [744, 1133, 2], [852, 393, 3], [1180, 820, 2], [667, 375, 2]];
(async () => {
  const srv = await serve(), browser = await chromium.launch(); let fails = 0;
  for (const [W, H, dpr] of DEV) for (const age of (process.env.AGES ? process.env.AGES.split(",").map(Number) : [5, 7])) for (const level of (process.env.LEVELS ? process.env.LEVELS.split(",").map(Number) : [0, 1, 2, 3])) {
    const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: dpr, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(), errs = [];
    page.on('pageerror', e => errs.push(String(e))); page.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
    await page.addInitScript(geo.replace(/^function geoCheck/, 'window.__geo = function'));
    await page.goto(`${srv.url}?mute=1&seed=${11 + level}&age=${age}`);
    await page.waitForFunction(() => window.RG && RG.debug && RG.debug.mode === 'title', null, { timeout: 20000 });
    await page.evaluate(l => { RG.debug.startGame(); RG.debug.world.startLevel(l); RG.debug.setSpeed(4); }, level);
    await page.waitForFunction(() => { const w = RG.debug.world; return w.interactive && w.pieces.every(p => p.state === 'rest'); }, null, { timeout: 30000 });
    await page.evaluate(([vw, vh]) => { RG.debug.setSpeed(1); window.__bad = {}; window.__n = 0; window.__stop = false;
      const f = () => { const g = window.__geo({ vw, vh }); window.__n++; g.bad.forEach(b => { const k = b.replace(/[-\d.,() ]+/g, '#'); window.__bad[k] = window.__bad[k] || b; }); if (!window.__stop) requestAnimationFrame(f); }; requestAnimationFrame(f); }, [W, H]);
    // tap every hanging piece on its left edge then its right edge (kick both ways)
    const ids = await page.evaluate(() => RG.debug.world.pieces.map(p => p.id));
    for (const side of (process.env.NOTAP ? [] : [-1, 1])) for (const id of ids) {
      const c = await page.evaluate(id => RG.debug.pieceScreen(id), id); if (!c) continue;
      await page.touchscreen.tap(c.x + side * c.r * 0.5, c.y); await page.waitForTimeout(120);
    }
    await page.waitForTimeout(3000);
    const r = await page.evaluate(() => { window.__stop = true; return { bad: Object.values(window.__bad), n: window.__n, rows: RG.debug.world.layout.tray.rows.length, np: RG.debug.world.pieces.length, mood: RG.debug.world.weather }; });
    const ok = r.bad.length === 0 && errs.length === 0; if (!ok) fails++;
    console.log(`${ok ? 'PASS' : 'FAIL'} ${W}x${H} age ${age} mood ${r.mood} rows ${r.rows} pieces ${r.np} frames ${r.n}${ok ? '' : '  ' + r.bad.slice(0, 4).join(' ; ') + ' ' + errs.slice(0, 2).join('|')}`);
    await ctx.close();
  }
  await browser.close(); srv.close(); process.exit(fails ? 1 : 0);
})();
