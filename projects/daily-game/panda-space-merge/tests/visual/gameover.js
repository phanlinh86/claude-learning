// Game-over beat on Hard (no Beep): stacks non-matching eggs over the line and films the worry → over sequence.
// Run: node tests/visual/gameover.js → tests/out/visual/sheet_gameover_real.png, gameover_real_*.png
const { chromium } = require('playwright');
const http = require('http'), path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../game'), OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
(async () => {
  const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split('?')[0]); if (p.endsWith('/')) p += 'index.html'; const f = path.join(ROOT, p);
    if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r); });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  const b = await chromium.launch(), ctx = await b.newContext({ viewport: { width: 960, height: 540 } }), p = await ctx.newPage();
  await p.goto(`http://127.0.0.1:${srv.address().port}/index.html?mute=1&seed=7&autostart=1&diff=hard`);
  await p.waitForFunction(() => window.PSM && PSM.debug && PSM.debug.mode === 'playing', null, { timeout: 20000 });
  await p.evaluate(() => { const G = PSM.Game, D = PSM.debug; D.setSpeed(0);
    window.adv = s => { const n = Math.round(s * 120); for (let i = 0; i < n; i++) G.step(s / n); G.renderer.update(s); };
    // rows of alternating kinds so neighbours never match
    const rows = [[8, 7, 6], [5, 4, 5, 4], [6, 7, 6], [3, 2, 3, 2, 3], [4, 5, 4, 5], [2, 3, 2, 3, 2], [6, 5, 6]];
    let y = 1.2; for (const row of rows) { const n = row.length; row.forEach((k, i) => D.spawnEgg(k, 0.9 + i * 7.2 / Math.max(1, n - 1), y)); adv(0.25); y += 1.9; }
    adv(1); });
  const f = [], l = [];
  for (let i = 0; i < 24; i++) { await p.evaluate(() => adv(0.25)); await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    f.push(await p.screenshot()); l.push((i + 1) * 250 + 'ms ' + await p.evaluate(() => PSM.debug.mode + ' d=' + PSM.Game.world.danger.toFixed(2) + ' ' + PSM.Game.world.phase)); }
  const comp = await (await b.newContext()).newPage(); await comp.setContent('<html></html>');
  const out = await comp.evaluate(async ([imgs, labels]) => { const ims = await Promise.all(imgs.map(s => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = s; })));
    const w = 384, h = 216, cols = 4, c = document.createElement('canvas'); c.width = cols * (w + 4) + 4; c.height = Math.ceil(ims.length / cols) * (h + 20) + 4; const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    ims.forEach((im, i) => { const x = 4 + (i % cols) * (w + 4), y = 4 + Math.floor(i / cols) * (h + 20); g.drawImage(im, x, y + 16, w, h); g.fillStyle = '#ddd'; g.font = '12px monospace'; g.fillText(labels[i], x + 2, y + 12); });
    return c.toDataURL('image/png').split(',')[1]; }, [f.map(x => 'data:image/png;base64,' + x.toString('base64')), l]);
  fs.writeFileSync(path.join(OUT, 'sheet_gameover_real.png'), Buffer.from(out, 'base64'));
  const idx = l.findIndex(s => /phase over|over d|over$/.test(s) || / over/.test(s));
  if (idx >= 0) fs.writeFileSync(path.join(OUT, 'gameover_real_first.png'), f[idx]);
  fs.writeFileSync(path.join(OUT, 'gameover_real_warn.png'), f[Math.max(0, (idx >= 0 ? idx : 8) - 3)]);
  await p.evaluate(() => { PSM.debug.setSpeed(1); }); await p.waitForTimeout(2500); await p.screenshot({ path: path.join(OUT, 'gameover_real_screen.png') });
  console.log(l.join('\n')); await b.close(); srv.close();
})().catch(e => { console.error(e); process.exit(1); });
