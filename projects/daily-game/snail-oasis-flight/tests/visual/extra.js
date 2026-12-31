// Extra visual checks for Nutmeg's Oasis Orbit (complements capture.js):
//  - Score Card modal at 3 sizes, game-over panel vs napping Nutmeg overlap,
//  - simulated iPhone notch insets (HUD inside safe areas),
//  - app icons: icon.svg (favicon) next to the PNG home-screen icons (must show the same snail),
//  - banner vs Nutmeg overlap at the ready screen on every planet (logical boxes).
// Output: tests/out/visual/x_*.png.  Run: NODE_PATH=/opt/npm-tools/node_modules node tests/visual/extra.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const ROOT = path.resolve(__dirname, '../../game');
const GAME = 'file://' + ROOT + '/index.html';
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const SIZES = {
  desk: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipadP: { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const errs = [];
async function open(b, size, q) {
  const ctx = await b.newContext(SIZES[size]); const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(size + ': ' + e));
  await p.goto(GAME + '?mute=1&adaptive=0&seed=7' + (q || ''));
  await p.waitForFunction(() => window.NOO && NOO.debug && NOO.debug.mode !== 'boot' && NOO.debug.world, null, { timeout: 20000 });
  await sleep(700); p._ctx = ctx; return p;
}
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const report = {};
  // ---- icons: the SVG favicon and the PNG home-screen icons side by side
  {
    const ctx = await b.newContext({ viewport: { width: 900, height: 300 } }); const p = await ctx.newPage();
    const u = f => 'file://' + ROOT + '/assets/' + f;
    const html = `<body style="margin:0;background:#333;display:flex;gap:20px;padding:20px;font:14px sans-serif;color:#eee">
      ${[['default/icon.svg', 'icon.svg (favicon)'], ['icons/apple-touch-icon.png', 'apple-touch-icon.png'], ['icons/icon-192.png', 'icon-192.png'], ['icons/icon-512.png', 'icon-512.png']]
        .map(([f, l]) => `<figure style="margin:0"><img src="${u(f)}" width="192" height="192"><figcaption>${l}</figcaption></figure>`).join('')}</body>`;
    fs.writeFileSync(OUT + '/x_icons.html', html); await p.goto('file://' + OUT + '/x_icons.html');
    await sleep(500); await p.screenshot({ path: OUT + '/x_icons.png' }); await ctx.close();
  }
  for (const size of Object.keys(SIZES)) {
    // game over with a real score, then Score Card
    let p = await open(b, size, '&autostart=1&diff=easy');
    await p.evaluate(() => NOO.debug.world.flap()); await p.evaluate(() => NOO.debug.setBot(true, 1)); await sleep(7000);
    await p.evaluate(() => { NOO.debug.setBot(false); const w = NOO.debug.world; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 455; w.pup.vy = 400; });
    await p.waitForFunction(() => NOO.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push(size + ' no over'));
    await sleep(1200); await p.screenshot({ path: OUT + `/x_${size}_over_scored.png` });
    report[size + '_overlap_over'] = await p.evaluate(() => {
      const R = NOO.Game.renderer, f = NOO.debug.world.pup, s = R.cssScale;
      const px = (f.x + R.ox) * s, py = (f.y + R.oy) * s, r = document.querySelector('#scrOver .panel').getBoundingClientRect();
      return { pup: [Math.round(px), Math.round(py)], panel: [Math.round(r.left), Math.round(r.top), Math.round(r.right), Math.round(r.bottom)], covered: px > r.left - 50 && px < r.right + 50 && py > r.top && py < r.bottom };
    });
    const btn = await p.$('#btnScoreCard');
    if (btn) { await btn.click(); await sleep(1500); await p.screenshot({ path: OUT + `/x_${size}_scorecard.png` });
      const img = await p.$('#scImg'); if (img) await img.screenshot({ path: OUT + `/x_${size}_scorecard_img.png` }); }
    else errs.push(size + ' no score card button');
    await p._ctx.close();
  }
  // simulated iPhone notch insets (Playwright has no env(safe-area-inset-*)): left/right 47 px, bottom 21 px
  {
    const p = await open(b, 'phone', '&autostart=1&diff=easy');
    await p.evaluate(() => NOO.debug.world.flap()); await p.evaluate(() => NOO.debug.setBot(true, 1)); await sleep(2500);
    await p.addStyleTag({ content: '#hud{right:53px!important}' });
    await p.evaluate(() => { NOO.Game.renderer.resize({ top: 0, left: 47, right: 47, bottom: 21 }); NOO.debug.world.batteries = 2; });
    await sleep(600);
    await p.evaluate(() => { const c = document.createElement('div'); c.style.cssText = 'position:fixed;left:0;top:0;bottom:0;width:47px;background:rgba(255,0,0,.35);z-index:99;pointer-events:none'; document.body.appendChild(c);
      const d = c.cloneNode(); d.style.left = 'auto'; d.style.right = '0'; document.body.appendChild(d); });
    await p.screenshot({ path: OUT + '/x_phone_notch_play.png' });
    await p._ctx.close();
  }
  // banner vs Nutmeg at the ready screen (level=N starts on that planet with its banner)
  report.bannerReady = {};
  for (const lv of [0, 1, 2, 3]) {
    const p = await open(b, 'desk', '&autostart=1&diff=easy&level=' + lv);
    await sleep(500);
    report.bannerReady[lv] = await p.evaluate(() => {
      const R = NOO.Game.renderer, g = R.g, b = R.banner, f = NOO.debug.world.pup;
      g.font = '900 44px "Arial Rounded MT Bold","Segoe UI Black","Trebuchet MS",system-ui,sans-serif';
      const tw = g.measureText(b.text).width, iconL = 600 - tw / 2 - 40 - 27;
      return { text: b.text, textW: Math.round(tw), iconLeft: Math.round(iconL), bannerTop: 236 - 40 - 14, bannerBottom: 236 + 24, pupRight: f.x + 50, pupTop: f.y - 60, pupY: Math.round(f.y), gapX: Math.round(iconL - (f.x + 50)) };
    });
    if (lv === 2) await p.screenshot({ path: OUT + '/x_desk_ready_ring_banner.png' });
    await p._ctx.close();
  }
  await b.close();
  fs.writeFileSync(OUT + '/x_report.json', JSON.stringify(report, null, 1));
  console.log(JSON.stringify(report, null, 1));
  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no page errors');
})().catch(e => { console.error(e); process.exit(1); });
