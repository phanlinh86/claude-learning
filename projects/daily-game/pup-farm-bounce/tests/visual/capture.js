// Visual QA capture for Cogsy's Firefly Farm: every screen at 4 sizes (+ portrait), the four biomes in play (serve
// with aim arc, mid-rally, lantern pulling fireflies), the trot transition, slow-motion contact sheets (squash, block
// break, firefly catch, ball lost, biome clear), the banner, HUD crops, deuteranopia/greyscale, custom pictures.
// Run: node tests/visual/capture.js → tests/out/visual/*.png   (ONLY=screens,biomes,trot,bursts,hud,cb,custom)
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const SIZES = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  port: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
};
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const run = k => !ONLY.length || ONLY.includes(k);
let GAME = '';
const DEUT = '0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0';

async function open(b, size, q) {
  const ctx = await b.newContext(SIZES[size]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(size + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(size + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&adaptive=0&' + (q || 'seed=7'));
  await p.waitForFunction(() => window.CFF && CFF.debug && CFF.debug.mode && CFF.debug.mode !== 'boot', null, { timeout: 15000 });
  return p;
}
const shot = (p, name, clip) => p.screenshot({ path: OUT + '/' + name + '.png', clip });
async function sheet(b, name, frames, cols) {
  const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const html = `<body style="margin:0;background:#222;font:14px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(${cols || 4},1fr);gap:4px;padding:4px">` +
    frames.map(f => `<div><img src="data:image/png;base64,${f.img}" style="width:100%;display:block"><div>${f.label}</div></div>`).join('') + '</div></body>';
  await p.setContent(html); await p.waitForTimeout(200);
  await p.screenshot({ path: OUT + '/sheet_' + name + '.png', fullPage: true });
  await p.context().close();
}
async function burst(b, p, name, setup, n, clipFn, gap) {
  await p.evaluate(() => CFF.debug.setSpeed(0.1));
  await p.evaluate(setup);
  const frames = [];
  const t0 = await p.evaluate(() => CFF.debug.world.time);
  for (let i = 0; i < n; i++) {
    const clip = clipFn ? await p.evaluate(clipFn) : undefined;
    const img = (await p.screenshot({ clip })).toString('base64');
    const t = await p.evaluate(() => CFF.debug.world.time);
    frames.push({ img, label: name + ' +' + Math.round((t - t0) * 1000) + ' ms' });
    await sleep(gap || 430);
  }
  await p.evaluate(() => CFF.debug.setSpeed(1));
  await sheet(b, name, frames, 4);
}
const clipAt = (x, y, w, h) => new Function(`const R = CFF.Game.renderer, r = R.canvas.getBoundingClientRect(), k = r.width / R.VW;
  return { x: Math.max(0, r.left + (R.sx(${x}) - ${w / 2} * R.unit) * k), y: Math.max(0, r.top + (R.sy(${y}) - ${h / 2} * R.unit) * k), width: ${w} * R.unit * k, height: ${h} * R.unit * k };`);
const holdBall = off => `(() => { const w = CFF.debug.world; CFF.debug.giveMagnet(); if (w.phase === 'serve') w.serve(); const b = w.ball; b.onPaddle = false; b.stuck = false; b.x = b.px = w.paddle.x + ${off}; b.y = b.py = 2.3; b.vx = 0; b.vy = -4; })()`;
const gemsAround = `(() => { const w = CFF.debug.world; for (const [x, y, c] of [[3, 4.0, 0], [5, 5.0, 1], [12, 3.6, 2], [10.5, 5.4, 0], [7, 3.2, 1]]) { CFF.debug.drop('gem'); const g = w.gems[w.gems.length - 1]; g.x = g.px = x; g.y = g.py = y; g.color = c; } })()`;

(async () => {
  const srv = await serve(); GAME = srv.url;
  const b = await chromium.launch();

  // ---------- screens ----------
  if (run('screens')) for (const size of Object.keys(SIZES)) {
    const p = await open(b, size, 'seed=7');
    await p.waitForTimeout(2500);
    await shot(p, size + '_title');
    for (const s of ['scrHow', 'scrSettings', 'scrCustom']) {
      await p.evaluate(s => CFF.UI.open(s, 'scrTitle'), s); await p.waitForTimeout(500);
      await shot(p, size + '_' + s);
      await p.evaluate(() => CFF.UI.back()); await p.waitForTimeout(200);
    }
    await p.evaluate(() => { CFF.Game._rotOk = false; CFF.debug.startGame(); });
    await p.waitForTimeout(900);
    await shot(p, size + '_play_banner');
    if (size === 'port') { await p.evaluate(() => { CFF.Game._rotOk = true; CFF.Game.syncRotate(); }); await p.waitForTimeout(2200); await shot(p, size + '_play_upright_serve'); }
    await p.evaluate(() => { CFF.debug.serve(); CFF.debug.setBot(true, 1); });
    await p.waitForTimeout(2500);
    await shot(p, size + '_play');
    await p.evaluate(() => CFF.Game.pause()); await p.waitForTimeout(500);
    await shot(p, size + '_pause');
    await p.evaluate(() => { CFF.Game.resume(); CFF.debug.setBot(false); CFF.debug.setSpeed(8); const w = CFF.debug.world; w.magnet.t = 0; w.net.saves = 0; w.hearts = 1; w.score = 4280; w.gemCount = 13;
      window._t = setInterval(() => { CFF.debug.setPaddle(0.5); CFF.debug.serve(); }, 100); });
    await p.waitForFunction(() => CFF.debug.mode === 'over', null, { timeout: 60000 }).catch(() => errs.push(size + ' no game over'));
    await p.evaluate(() => { clearInterval(window._t); CFF.debug.setSpeed(1); });
    await p.waitForTimeout(1200);
    await shot(p, size + '_over');
    const has = await p.$('#btnScoreCard');
    if (has) { await p.evaluate(() => document.getElementById('btnScoreCard').click()); await p.waitForTimeout(1800); await shot(p, size + '_scorecard'); }
    else errs.push(size + ' no score card button');
    await p.context().close();
  }

  // ---------- biomes: banner, serve+aim, mid-rally, lantern pulling fireflies ----------
  if (run('biomes')) for (const size of ['desk', 'phone', 'ipad']) {
    const p = await open(b, size, 'seed=5&autostart=1&diff=easy');
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => CFF.debug.gotoLevel(l), lv);
      await p.waitForTimeout(700); await shot(p, size + '_b' + lv + '_banner');
      await p.waitForTimeout(2200); await p.evaluate(() => CFF.debug.setPaddle(6)); await p.waitForTimeout(500);
      await shot(p, size + '_b' + lv + '_serve');
      await p.evaluate(() => { CFF.debug.serve(); CFF.debug.setBot(true, 1); });
      await p.waitForTimeout(3000); await shot(p, size + '_b' + lv + '_rally');
      await p.evaluate(() => CFF.debug.setBot(false));
      await p.evaluate(holdBall(0.9)); await p.evaluate(gemsAround);
      await p.evaluate(() => CFF.debug.setSpeed(0.3)); await p.waitForTimeout(1300);
      await shot(p, size + '_b' + lv + '_lantern');
      await p.evaluate(() => { CFF.debug.setSpeed(1); CFF.debug.world.magnet.t = 0; });
    }
    await p.context().close();
  }

  // ---------- trot transition ----------
  if (run('trot')) for (const size of ['desk', 'phone']) {
    const p = await open(b, size, 'seed=5&autostart=1&diff=easy');
    await p.waitForTimeout(3000);
    for (const from of [0, 2]) {
      await p.evaluate(l => CFF.debug.gotoLevel(l), from); await p.waitForTimeout(2800);
      await p.evaluate(() => { CFF.debug.clearBricks(1); CFF.debug.serve(); CFF.debug.setBot(true, 1); CFF.debug.setSpeed(3); });
      await p.waitForFunction(() => CFF.debug.world.phase === 'clear', null, { timeout: 60000 }).catch(() => errs.push(size + ' no clear'));
      await p.evaluate(() => CFF.debug.setSpeed(0.2));
      const frames = [];
      for (let i = 0; i < 12; i++) { frames.push({ img: (await p.screenshot()).toString('base64'), label: 'trot ' + from + '→' + (from + 1) + ' t=' + (await p.evaluate(() => CFF.Game.renderer.vis.t.toFixed(2))) }); await sleep(800); }
      await sheet(b, size + '_trot' + from, frames, 4);
      await p.evaluate(() => { CFF.debug.setSpeed(1); CFF.debug.setBot(false); });
    }
    await p.context().close();
  }

  // ---------- slow-motion bursts ----------
  if (run('bursts')) {
    const p = await open(b, 'desk', 'seed=9&autostart=1&diff=easy');
    await p.waitForTimeout(3200);
    await p.evaluate(() => CFF.debug.serve());
    await burst(b, p, 'squash', () => { const w = CFF.debug.world; w.paddle.target = 8; w.paddle.x = w.paddle.px = 8; const b = w.ball; b.x = b.px = 8.4; b.y = b.py = 2.6; b.vx = 0; b.vy = -6; }, 12, clipAt(8, 1.6, 6, 3.2), 250);
    await burst(b, p, 'block_break', () => { const w = CFF.debug.world, br = w.bricks.filter(q => q.alive).sort((a, c) => a.y - c.y)[0]; const b = w.ball; b.x = b.px = br.x; b.y = b.py = br.y - 1; b.vx = 0; b.vy = 6; }, 12, clipAt(8, 5, 16, 5), 300);
    await burst(b, p, 'firefly_catch', () => { const w = CFF.debug.world; w.paddle.target = 8; w.paddle.x = w.paddle.px = 8; w.ball && (w.ball.y = 7, w.ball.vy = 4, w.ball.vx = 3); CFF.debug.drop('gem'); const g = w.gems[w.gems.length - 1]; g.x = g.px = 8.3; g.y = g.py = 3.2; }, 12, clipAt(8, 2.2, 6, 4.4));
    await burst(b, p, 'lantern_get', () => { const w = CFF.debug.world; w.magnet.t = 0; w.paddle.target = 8; w.paddle.x = w.paddle.px = 8; CFF.debug.drop('magnet'); const m = w.powerups[w.powerups.length - 1]; m.x = m.px = 8; m.y = m.py = 2.8; }, 12, clipAt(8, 2.4, 8, 4.8));
    await burst(b, p, 'ball_lost', () => { const w = CFF.debug.world; w.magnet.t = 0; w.net.saves = 0; w.paddle.target = 14; w.paddle.x = w.paddle.px = 14; const b = w.ball; if (!b) return; b.onPaddle = false; b.stuck = false; b.x = b.px = 3; b.y = b.py = 1.6; b.vx = 0; b.vy = -5; }, 12, clipAt(6, 2, 12, 4.5), 300);
    await p.waitForTimeout(2500);
    await p.evaluate(() => { CFF.debug.serve(); CFF.debug.setBot(true, 1); CFF.debug.clearBricks(1); });
    await p.waitForFunction(() => { const w = CFF.debug.world; return w.bricks.filter(q => q.alive).length === 1; });
    await p.evaluate(() => CFF.debug.setSpeed(1.5));
    await p.waitForFunction(() => CFF.debug.world.phase === 'clear', null, { timeout: 60000 }).catch(() => errs.push('no clear for burst'));
    await p.evaluate(() => CFF.debug.setSpeed(0.25));
    const frames = []; for (let i = 0; i < 8; i++) { frames.push({ img: (await p.screenshot()).toString('base64'), label: 'clear ' + i }); await sleep(350); }
    await sheet(b, 'biome_clear', frames, 4);
    await p.context().close();
  }

  // ---------- HUD crops ----------
  if (run('hud')) for (const size of ['desk', 'phone', 'ipad']) {
    const p = await open(b, size, 'seed=4&autostart=1&diff=easy');
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { CFF.debug.gotoLevel(l); const w = CFF.debug.world; w.score = 12340; w.gemCount = 7; w.hearts = 4; }, lv);
      await p.waitForTimeout(2900);
      await p.evaluate(() => CFF.debug.giveMagnet()); await p.waitForTimeout(300);
      const vw = SIZES[size].viewport;
      await shot(p, size + '_hud' + lv, { x: 0, y: 0, width: vw.width, height: Math.min(vw.height, size === 'phone' ? 110 : 150) });
    }
    await p.context().close();
  }

  // ---------- colour-blind ----------
  if (run('cb')) {
    const g = await open(b, 'desk', 'seed=4&autostart=1&diff=easy');
    await g.evaluate(D => document.body.insertAdjacentHTML('beforeend', `<svg width="0" height="0" style="position:absolute"><filter id="deutx"><feColorMatrix type="matrix" values="${D}"/></filter></svg>`), DEUT);
    for (const lv of [0, 1, 2, 3]) {
      await g.evaluate(l => CFF.debug.gotoLevel(l), lv); await g.waitForTimeout(2800);
      await g.evaluate(holdBall(0.8)); await g.evaluate(gemsAround); await g.evaluate(() => CFF.debug.setSpeed(0.05)); await g.waitForTimeout(400);
      for (const [n, f] of [['norm', 'none'], ['deut', 'url(#deutx)'], ['grey', 'grayscale(1)']]) {
        await g.evaluate(f => { document.getElementById('game').style.filter = f; }, f); await g.waitForTimeout(150);
        await shot(g, 'cb_b' + lv + '_' + n);
      }
      await g.evaluate(() => { document.getElementById('game').style.filter = ''; CFF.debug.setSpeed(1); CFF.debug.world.magnet.t = 0; });
    }
    await g.context().close();
    const p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
    await p.goto(GAME.replace('index.html', 'manifest.webmanifest'));
    const base = GAME.replace('index.html', 'assets/default/');
    const rows = ['orchard', 'meadow', 'patch', 'pond'].map(s => ['bricks/' + s, 'bricks/' + s + '_tough', 'bricks/' + s + '_crack', 'bricks/gem', 'bricks/magnet']);
    const cell = f => `<img src="${base}${f}.svg" style="width:140px;height:50px;margin:4px">`;
    const sprites = ['firefly_0', 'firefly_1', 'firefly_2', 'ball', 'lantern', 'heart', 'firefly_hud'].map(f => `<img src="${base}${f}.svg" style="width:56px;height:56px;margin:4px">`).join('');
    const grid = (filt, bg) => `<div style="filter:${filt};display:inline-block;padding:8px;background:${bg}">` + rows.map(r => '<div>' + r.map(cell).join('') + '</div>').join('') + '<div>' + sprites + '</div></div>';
    await p.setContent(`<body style="margin:0;background:#333;color:#fff;font:14px sans-serif"><svg width="0" height="0"><filter id="deut"><feColorMatrix type="matrix" values="${DEUT}"/></filter></svg>
      <div>normal / deuteranopia / greyscale (rows: orchard, meadow, patch, pond)</div>${grid('none', '#556')}${grid('url(#deut)', '#556')}${grid('grayscale(1)', '#556')}</body>`);
    await p.waitForTimeout(800);
    await p.screenshot({ path: OUT + '/cb_sprites.png', fullPage: true });
    await p.context().close();
  }

  // ---------- custom pictures ----------
  if (run('custom')) for (const size of ['desk', 'phone']) {
    const p = await open(b, size, 'seed=6');
    await p.evaluate(async () => {
      const mk = (w, h, draw) => new Promise(res => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); c.toBlob(bl => res(new File([bl], 'x.png', { type: 'image/png' })), 'image/png'); });
      // photo-like hero: a dog portrait on a blurred garden (opaque, as a phone photo would be)
      const hero = await mk(600, 800, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8fb7d8'); gr.addColorStop(0.55, '#a7c48a'); gr.addColorStop(1, '#4e6b35'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 300; i++) { g.fillStyle = `rgba(${60 + (i * 37) % 120},${110 + (i * 53) % 100},${40 + (i * 11) % 60},0.25)`; g.beginPath(); g.arc((i * 97) % w, 380 + (i * 61) % 420, 10 + (i % 30), 0, 7); g.fill(); }
        g.fillStyle = '#c58a4a'; g.beginPath(); g.ellipse(300, 470, 170, 200, 0, 0, 7); g.fill();
        g.fillStyle = '#7a4a22'; g.beginPath(); g.ellipse(160, 380, 55, 120, 0.3, 0, 7); g.ellipse(440, 380, 55, 120, -0.3, 0, 7); g.fill();
        g.fillStyle = '#f1d9b5'; g.beginPath(); g.ellipse(300, 540, 90, 80, 0, 0, 7); g.fill();
        g.fillStyle = '#1b120c'; g.beginPath(); g.arc(240, 430, 18, 0, 7); g.arc(360, 430, 18, 0, 7); g.ellipse(300, 510, 30, 22, 0, 0, 7); g.fill(); });
      const bg = await mk(1600, 1200, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4f7ff'); gr.addColorStop(0.5, '#ffd88a'); gr.addColorStop(1, '#3d6b2a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) { g.fillStyle = `hsl(${(i * 37) % 360},70%,${45 + (i * 13) % 45}%)`; g.beginPath(); g.arc((i * 97) % w, (i * 53) % h, 20 + (i % 50), 0, 7); g.fill(); }
        g.fillStyle = '#fff'; g.fillRect(500, 200, 600, 400); });
      for (const [s, f] of [['hero', hero], ['bg_orchard', bg], ['bg_pond', bg]]) await CFF.UI.applyFile(s, f);
    });
    await p.evaluate(() => CFF.UI.open('scrCustom', 'scrTitle')); await p.waitForTimeout(700);
    await shot(p, size + '_custom_screen');
    await p.evaluate(() => CFF.UI.back());
    await p.evaluate(() => { CFF.debug.startGame(); }); await p.waitForTimeout(3000);
    await shot(p, size + '_custom_serve');
    await p.evaluate(() => { CFF.debug.serve(); CFF.debug.setBot(true, 1); CFF.debug.drop('gem'); CFF.debug.drop('gem'); });
    await p.waitForTimeout(1500); await shot(p, size + '_custom_play');
    await p.evaluate(() => CFF.debug.gotoLevel(3)); await p.waitForTimeout(3500);
    await p.evaluate(() => { CFF.debug.serve(); }); await p.waitForTimeout(1500);
    await shot(p, size + '_custom_pond');
    await p.context().close();
  }

  await b.close(); srv.close();
  fs.writeFileSync(OUT + '/errors.txt', errs.join('\n'));
  console.log('done; errors: ' + errs.length + (errs.length ? '\n' + errs.join('\n') : ''));
})();
