// Visual QA capture for Pip's Windy Treasure: every screen at 5 sizes (desk, iPhone landscape, iPad landscape +
// portrait, iPhone portrait), the four islands in play (banner, serve with the wind-bent aim arc, rally, compass
// pulling coins), the sail transition, HUD crops, deuteranopia/greyscale, custom pictures.
// Run: node tests/visual/capture.js → tests/out/visual/*.png   (ONLY=screens,islands,sail,hud,cb,custom)
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const SIZES = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  ipadp: { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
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
  await p.waitForFunction(() => window.PWT && PWT.debug && PWT.debug.mode && PWT.debug.mode !== 'boot', null, { timeout: 15000 });
  return p;
}
module.exports = { SIZES, open };
const shot = (p, name, clip) => p.screenshot({ path: OUT + '/' + name + '.png', clip });
async function sheet(b, name, frames, cols) {
  const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const html = `<body style="margin:0;background:#222;font:14px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(${cols || 4},1fr);gap:4px;padding:4px">` +
    frames.map(f => `<div><img src="data:image/png;base64,${f.img}" style="width:100%;display:block"><div>${f.label}</div></div>`).join('') + '</div></body>';
  await p.setContent(html); await p.waitForTimeout(200);
  await p.screenshot({ path: OUT + '/sheet_' + name + '.png', fullPage: true });
  await p.context().close();
}
const holdBall = off => `(() => { const w = PWT.debug.world; PWT.debug.giveMagnet(); if (w.phase === 'serve') w.serve(); const b = w.ball; b.onPaddle = false; b.stuck = false; b.x = b.px = w.paddle.x + ${off}; b.y = b.py = 2.3; b.vx = 0; b.vy = -4; })()`;
const coinsAround = `(() => { const w = PWT.debug.world; for (const [x, y, c] of [[3, 4.0, 0], [5, 5.0, 1], [12, 3.6, 2], [10.5, 5.4, 0], [7, 3.2, 1]]) { PWT.debug.drop('gem'); const g = w.gems[w.gems.length - 1]; g.x = g.px = x; g.y = g.py = y; g.color = c; } })()`;

if (require.main === module) (async () => {
  const srv = await serve(); GAME = srv.url;
  const b = await chromium.launch();

  // ---------- screens ----------
  if (run('screens')) for (const size of Object.keys(SIZES)) {
    const p = await open(b, size, 'seed=7');
    await p.waitForTimeout(2500);
    await shot(p, size + '_title');
    for (const s of ['scrHow', 'scrSettings', 'scrCustom']) {
      await p.evaluate(s => PWT.UI.open(s, 'scrTitle'), s); await p.waitForTimeout(500);
      await shot(p, size + '_' + s);
      await p.evaluate(() => PWT.UI.back()); await p.waitForTimeout(200);
    }
    await p.evaluate(() => { PWT.Game._rotOk = false; PWT.debug.startGame(); });
    await p.waitForTimeout(900);
    await shot(p, size + '_play_banner');
    if (size === 'port') { await p.evaluate(() => { PWT.Game._rotOk = true; PWT.Game.syncRotate(); }); await p.waitForTimeout(2200); await shot(p, size + '_play_upright_serve'); }
    await p.evaluate(() => { PWT.debug.serve(); PWT.debug.setBot(true, 1); });
    await p.waitForTimeout(2500);
    await shot(p, size + '_play');
    await p.evaluate(() => PWT.Game.pause()); await p.waitForTimeout(500);
    await shot(p, size + '_pause');
    await p.evaluate(() => { PWT.Game.resume(); PWT.debug.setBot(false); PWT.debug.setSpeed(8); const w = PWT.debug.world; w.magnet.t = 0; w.net.saves = 0; w.hearts = 1; w.score = 4280; w.gemCount = 13;
      window._t = setInterval(() => { PWT.debug.setPaddle(0.5); PWT.debug.serve(); }, 100); });
    await p.waitForFunction(() => PWT.debug.mode === 'over', null, { timeout: 60000 }).catch(() => errs.push(size + ' no game over'));
    await p.evaluate(() => { clearInterval(window._t); PWT.debug.setSpeed(1); });
    await p.waitForTimeout(1200);
    await shot(p, size + '_over');
    const has = await p.$('#btnScoreCard');
    if (has) { await p.evaluate(() => document.getElementById('btnScoreCard').click()); await p.waitForTimeout(1800); await shot(p, size + '_scorecard'); }
    else errs.push(size + ' no score card button');
    await p.context().close();
  }

  // ---------- islands: banner, serve+aim, mid-rally, compass pulling coins ----------
  if (run('islands')) for (const size of ['desk', 'phone', 'ipad', 'ipadp']) {
    const p = await open(b, size, 'seed=5&autostart=1&diff=easy');
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => PWT.debug.gotoLevel(l), lv);
      await p.waitForTimeout(700); await shot(p, size + '_i' + lv + '_banner');
      await p.waitForTimeout(2000); await p.evaluate(() => { PWT.debug.setPaddle(6); PWT.debug.setWind(0.5); }); await p.waitForTimeout(500);
      await shot(p, size + '_i' + lv + '_serve');
      await p.evaluate(() => { PWT.debug.serve(); PWT.debug.setBot(true, 1); });
      await p.waitForTimeout(3000); await shot(p, size + '_i' + lv + '_rally');
      await p.evaluate(() => PWT.debug.setBot(false));
      await p.evaluate(holdBall(0.9)); await p.evaluate(coinsAround);
      await p.evaluate(() => PWT.debug.setSpeed(0.3)); await p.waitForTimeout(1300);
      await shot(p, size + '_i' + lv + '_compass');
      await p.evaluate(() => { PWT.debug.setSpeed(1); PWT.debug.world.magnet.t = 0; });
    }
    await p.context().close();
  }

  // ---------- sail transition ----------
  if (run('sail')) for (const size of ['desk', 'phone']) {
    const p = await open(b, size, 'seed=5&autostart=1&diff=easy');
    await p.waitForTimeout(3000);
    for (const from of [0, 2, 3]) {
      await p.evaluate(l => PWT.debug.gotoLevel(l), from); await p.waitForTimeout(2800);
      await p.evaluate(() => { PWT.debug.clearBricks(1); PWT.debug.serve(); PWT.debug.setBot(true, 1); PWT.debug.setSpeed(3); });
      await p.waitForFunction(() => PWT.debug.world.phase === 'clear', null, { timeout: 60000 }).catch(() => errs.push(size + ' no clear'));
      await p.evaluate(() => PWT.debug.setSpeed(0.2));
      const frames = [];
      for (let i = 0; i < 12; i++) { frames.push({ img: (await p.screenshot()).toString('base64'), label: 'sail ' + from + '→' + ((from + 1) % 4) + ' t=' + (await p.evaluate(() => PWT.Game.renderer.vis.t.toFixed(2))) }); await sleep(800); }
      await sheet(b, size + '_sail' + from, frames, 4);
      await p.evaluate(() => { PWT.debug.setSpeed(1); PWT.debug.setBot(false); });
    }
    await p.context().close();
  }

  // ---------- HUD crops (calm, breeze, gust, warn) ----------
  if (run('hud')) for (const size of ['desk', 'phone', 'ipad', 'port']) {
    const p = await open(b, size, 'seed=4&autostart=1&diff=easy');
    if (size === 'port') await p.evaluate(() => { PWT.Game._rotOk = true; PWT.Game.syncRotate(); });
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { PWT.debug.gotoLevel(l); const w = PWT.debug.world; w.score = 12340; w.gemCount = 7; w.hearts = 4; }, lv);
      await p.waitForTimeout(2900);
      await p.evaluate(lv => { PWT.debug.giveMagnet(); PWT.debug.setWind([0, 0.25, -0.6, 0.6][lv]); }, lv); await p.waitForTimeout(400);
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
      await g.evaluate(l => PWT.debug.gotoLevel(l), lv); await g.waitForTimeout(2800);
      await g.evaluate(() => { for (const br of PWT.debug.world.bricks) if (br.kind === 'tough' && br.col % 2) br.hp = 1; });   // show crack next to tough
      await g.evaluate(holdBall(0.8)); await g.evaluate(coinsAround); await g.evaluate(() => PWT.debug.setSpeed(0.05)); await g.waitForTimeout(400);
      for (const [n, f] of [['norm', 'none'], ['deut', 'url(#deutx)'], ['grey', 'grayscale(1)']]) {
        await g.evaluate(f => { document.getElementById('game').style.filter = f; }, f); await g.waitForTimeout(150);
        await shot(g, 'cb_i' + lv + '_' + n);
      }
      await g.evaluate(() => { document.getElementById('game').style.filter = ''; PWT.debug.setSpeed(1); PWT.debug.world.magnet.t = 0; });
    }
    await g.context().close();
    const p = await (await b.newContext({ viewport: { width: 1300, height: 900 } })).newPage();
    await p.goto(GAME.replace('index.html', 'manifest.webmanifest'));
    const base = GAME.replace('index.html', '').replace(/\?.*$/, '') + 'assets/default/';
    const rows = ['beach', 'jungle', 'cliffs', 'frost'].map(s => ['bricks/' + s, 'bricks/' + s + '_tough', 'bricks/' + s + '_crack', 'bricks/gem', 'bricks/magnet']);
    const cell = f => `<img src="${base}${f}.svg" style="width:140px;height:50px;margin:4px">`;
    const sprites = ['coin_0', 'coin_1', 'coin_2', 'coin_0b', 'ball', 'compass', 'heart', 'coin_hud', 'wind_hud'].map(f => `<img src="${base}${f}.svg" style="width:56px;height:56px;margin:4px">`).join('');
    const grid = (filt, bg) => `<div style="filter:${filt};display:inline-block;padding:8px;background:${bg}">` + rows.map(r => '<div>' + r.map(cell).join('') + '</div>').join('') + '<div>' + sprites + '</div></div>';
    await p.setContent(`<body style="margin:0;background:#333;color:#fff;font:14px sans-serif"><svg width="0" height="0"><filter id="deut"><feColorMatrix type="matrix" values="${DEUT}"/></filter></svg>
      <div>normal / deuteranopia / greyscale (rows: beach, jungle, cliffs, frost; cols: normal, tough, crack, chest, compass)</div>${grid('none', '#556')}${grid('url(#deut)', '#556')}${grid('grayscale(1)', '#556')}</body>`);
    await p.waitForTimeout(800);
    await p.screenshot({ path: OUT + '/cb_sprites.png', fullPage: true });
    await p.context().close();
  }

  // ---------- custom pictures ----------
  if (run('custom')) for (const size of ['desk', 'phone']) {
    const p = await open(b, size, 'seed=6');
    await p.evaluate(async () => {
      const mk = (w, h, draw) => new Promise(res => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); c.toBlob(bl => res(new File([bl], 'x.png', { type: 'image/png' })), 'image/png'); });
      // photo-like hero: a cat portrait on a blurred garden (opaque, as a phone photo would be)
      const hero = await mk(600, 800, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8fb7d8'); gr.addColorStop(0.55, '#a7c48a'); gr.addColorStop(1, '#4e6b35'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#c58a4a'; g.beginPath(); g.ellipse(300, 470, 170, 200, 0, 0, 7); g.fill();
        g.fillStyle = '#7a4a22'; g.beginPath(); g.moveTo(150, 330); g.lineTo(190, 180); g.lineTo(260, 300); g.moveTo(450, 330); g.lineTo(410, 180); g.lineTo(340, 300); g.fill();
        g.fillStyle = '#1b120c'; g.beginPath(); g.arc(240, 430, 18, 0, 7); g.arc(360, 430, 18, 0, 7); g.ellipse(300, 510, 30, 22, 0, 0, 7); g.fill(); });
      // a red ball and a transparent star "coin"
      const ball = await mk(200, 200, (g) => { g.fillStyle = '#e02828'; g.beginPath(); g.arc(100, 100, 90, 0, 7); g.fill(); g.fillStyle = '#fff'; g.beginPath(); g.arc(70, 70, 22, 0, 7); g.fill(); });
      const coin = await mk(200, 200, (g) => { g.fillStyle = '#7d3cff'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 40 : 95; g.lineTo(100 + Math.cos(a) * r, 100 + Math.sin(a) * r); } g.fill(); });
      const bg = await mk(1600, 1200, (g, w, h) => { const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4f7ff'); gr.addColorStop(0.5, '#ffd88a'); gr.addColorStop(1, '#3d6b2a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 500; i++) { g.fillStyle = `hsl(${(i * 37) % 360},70%,${45 + (i * 13) % 45}%)`; g.beginPath(); g.arc((i * 97) % w, (i * 53) % h, 20 + (i % 50), 0, 7); g.fill(); }
        g.fillStyle = '#fff'; g.fillRect(500, 200, 600, 400); });
      for (const [s, f] of [['hero', hero], ['ball', ball], ['gem', coin], ['bg_beach', bg], ['bg_frost', bg]]) await PWT.UI.applyFile(s, f);
    });
    await p.evaluate(() => PWT.UI.open('scrCustom', 'scrTitle')); await p.waitForTimeout(700);
    await shot(p, size + '_custom_screen');
    await p.evaluate(() => PWT.UI.back());
    await p.evaluate(() => { PWT.debug.startGame(); }); await p.waitForTimeout(3000);
    await shot(p, size + '_custom_serve');
    await p.evaluate(() => { PWT.debug.serve(); PWT.debug.setBot(true, 1); PWT.debug.drop('gem'); PWT.debug.drop('gem'); });
    await p.waitForTimeout(1500); await shot(p, size + '_custom_play');
    await p.evaluate(() => PWT.debug.gotoLevel(3)); await p.waitForTimeout(3500);
    await p.evaluate(() => { PWT.debug.serve(); }); await p.waitForTimeout(1500);
    await shot(p, size + '_custom_frost');
    await p.context().close();
  }

  await b.close(); srv.close();
  fs.writeFileSync(OUT + '/errors.txt', errs.join('\n'));
  console.log('done; errors: ' + errs.length + (errs.length ? '\n' + errs.join('\n') : ''));
})();
