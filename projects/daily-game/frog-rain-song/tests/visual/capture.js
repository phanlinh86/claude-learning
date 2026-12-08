// Visual QA capture: every screen on desktop / iPhone landscape / iPad portrait, every chapter, the page turn,
// gust warnings and gusts in all four directions, motion contact sheets, the ?debug=1 hit-box view and a run
// with custom pictures. PNGs in tests/out/visual/ (gitignored). Run: node tests/visual/capture.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const SHAPES = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipad: { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function open(b, shape, q) {
  const ctx = await b.newContext(SHAPES[shape]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(shape + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(shape + ': ' + m.text()); });
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.PRS && PRS.debug && PRS.debug.world && ['title', 'ready'].includes(PRS.debug.mode), null, { timeout: 15000 });
  await sleep(800);
  return { p, ctx };
}
const shot = (p, name, opts) => p.screenshot({ path: OUT + '/' + name + '.png', ...(opts || {}) });
const keepHearts = p => p.evaluate(() => { const w = PRS.debug.world; w.hearts = w.maxHearts; });

async function startBot(p) {
  await p.evaluate(() => { PRS.debug.setBot(true, 1); PRS.debug.hop(); });
  await p.waitForFunction(() => PRS.debug.mode === 'playing');
}
async function forceGust(p, dir) {
  await p.evaluate(d => {
    const w = PRS.debug.world, row = w.cfg.gustZone[w.zone % w.cfg.gustZone.length];
    w._gustRow = () => Object.assign({}, row, { dirs: [d] });
    Object.assign(w.wind, { phase: 'calm', last: '', nextT: w.cfg.gustWarn + 0.02 });
    if (w.levelT > 20) w.levelT = 12;
    w.hearts = w.maxHearts;
  }, dir);
}
async function gameOver(p) {
  await p.evaluate(() => { PRS.debug.setBot(false); const w = PRS.debug.world; w.hearts = 1; w.frog.hurtT = 0; w.frog.onGround = false; w.frog.plat = -1; w.frog.y = 487; w.frog.prevY = 487; w.frog.vy = 400; });
  await p.waitForFunction(() => PRS.debug.mode === 'over', null, { timeout: 15000 });
  await sleep(900);
}

async function screens(b, shape) {
  let { p, ctx } = await open(b, shape);
  await sleep(1800); await shot(p, `${shape}_title`);
  for (const [btn, scr, nm] of [['#btnHow', '#scrHow', 'how'], ['#btnSettings', '#scrSettings', 'settings'], ['#btnCustomize', '#scrCustom', 'custom']]) {
    await p.click(btn); await sleep(500); await shot(p, `${shape}_${nm}`);
    await p.click(scr + ' .btn-back'); await sleep(300);
  }
  await ctx.close();
  ({ p, ctx } = await open(b, shape, '&autostart=1'));
  await sleep(600); await shot(p, `${shape}_ready`);
  await startBot(p); await sleep(1500); await shot(p, `${shape}_play`);
  await p.click('#btnPause'); await sleep(400); await shot(p, `${shape}_pause`);
  await p.click('#btnResume'); await sleep(300);
  for (let z = 0; z < 4; z++) {
    await p.evaluate(z => { PRS.debug.gotoLevel(z); PRS.debug.world.levelT = z === 3 ? 30 : 10; }, z);
    await keepHearts(p); await sleep(2900); await shot(p, `${shape}_ch${z}`);
  }
  // one gust warning + gust on every shape (night chapter: hardest to read)
  await forceGust(p, 'fwd'); await sleep(800); await shot(p, `${shape}_ch3_warn_fwd`);
  await sleep(2000); await shot(p, `${shape}_ch3_gust_fwd`);
  await sleep(1500);
  await gameOver(p); await shot(p, `${shape}_over`);
  await ctx.close();
}

async function deskExtras(b) {
  const { p, ctx } = await open(b, 'desk', '&autostart=1');
  await startBot(p); await sleep(1500);
  // page turn
  await p.evaluate(() => PRS.debug.gotoLevel(1));
  await sleep(450); await shot(p, 'desk_pageturn_a');
  await sleep(350); await shot(p, 'desk_pageturn_b');
  await sleep(350); await shot(p, 'desk_pageturn_c');
  await p.evaluate(() => PRS.debug.gotoLevel(3)); await sleep(700); await shot(p, 'desk_pageturn_night');
  // gusts: chapter 3 (pumpkin patch, all four directions) and the night
  for (const z of [2, 3]) {
    await p.evaluate(z => { PRS.debug.gotoLevel(z); PRS.debug.world.levelT = 10; }, z); await sleep(1800);
    for (const d of ['fwd', 'back', 'up', 'down']) {
      await forceGust(p, d);
      await sleep(700); await shot(p, `desk_z${z}_warn_${d}`);
      await sleep(2100); await shot(p, `desk_z${z}_gust_${d}`);
      await sleep(2200);
    }
  }
  await ctx.close();
}

/* Motion bursts: when the chosen event fires, the hook drops the game to slow motion and we sample frames around Plink. */
async function bursts(b) {
  const { p, ctx } = await open(b, 'desk', '&autostart=1&diff=easy');
  await p.evaluate(() => {
    const R = PRS.Game.renderer, o = R.onEvents.bind(R);
    R.onEvents = function (evts) {
      for (const e of evts) if (window.__want && window.__want(e)) { window.__hit = e; window.__want = null; PRS.Game.speed = window.__slow || 0.15; }
      return o(evts);
    };
  });
  const sheets = {};
  async function sample(name, n, gap, wh) {
    const frames = [];
    for (let i = 0; i < n; i++) {
      const box = await p.evaluate(wh => {
        const R = PRS.Game.renderer, f = PRS.debug.world.frog, s = R.cssScale;
        const x = (f.x + R.ox) * s, y = (f.y - 50 + R.oy) * s, W = wh * s;
        return { x: Math.max(0, Math.min(innerWidth - W, x - W / 2)), y: Math.max(0, Math.min(innerHeight - W, y - W / 2)), width: W, height: W, st: f.state, t: PRS.debug.world.t.toFixed(3) };
      }, wh || 260);
      const buf = await p.screenshot({ clip: { x: box.x, y: box.y, width: box.width, height: box.height } });
      frames.push({ buf, label: `${i} ${box.st} t=${box.t}` });
      await sleep(gap);
    }
    sheets[name] = frames;
  }
  async function arm(src, slow) { await p.evaluate(([src, slow]) => { window.__hit = null; window.__slow = slow; window.__want = new Function('e', 'return ' + src); }, [src, slow || 0.15]); }
  async function waitHit(ms) { return p.waitForFunction(() => !!window.__hit, null, { timeout: ms }).then(() => true, () => false); }
  const normal = () => p.evaluate(() => { PRS.Game.speed = 1; PRS.debug.world.hearts = PRS.debug.world.maxHearts; });

  // hop from the start bed
  await arm("e.type==='hop'"); await p.evaluate(() => PRS.debug.hop()); await waitHit(3000);
  await sample('hop', 12, 30);
  await normal(); await p.evaluate(() => PRS.debug.setBot(true, 1)); await sleep(1500);
  // double hop (bot off for a moment, while standing)
  await p.waitForFunction(() => PRS.debug.world.frog.onGround, null, { timeout: 8000 }).catch(() => {});
  await p.evaluate(() => { PRS.debug.setBot(false); PRS.debug.hop(); });
  await arm("e.type==='hop'&&e.n===2"); await sleep(260); await p.evaluate(() => PRS.debug.hop());
  if (await waitHit(2000)) await sample('doublehop', 12, 30);
  await normal(); await p.evaluate(() => PRS.debug.setBot(true, 1)); await sleep(1500);
  // landing on a lily pad
  await arm("e.type==='land'&&e.kind==='pad'"); if (await waitHit(40000)) await sample('land_pad', 12, 30); else errs.push('no pad landing seen');
  await normal(); await sleep(500);
  // mushroom bounce (fast-forward until one happens)
  await arm("e.type==='bounce'"); await p.evaluate(() => { PRS.Game.speed = 3; });
  if (await waitHit(60000)) await sample('mushroom', 12, 30); else errs.push('no mushroom bounce seen');
  await normal(); await sleep(500);
  // splash (bot off, he walks off the edge)
  await arm("e.type==='splash'", 0.2); await p.evaluate(() => { PRS.debug.setBot(false); });
  if (await waitHit(20000)) await sample('splash', 14, 40); else errs.push('no splash seen');
  await normal(); await p.evaluate(() => PRS.debug.setBot(true, 1)); await sleep(2500);
  // game over: the nap
  await arm("e.type==='down'", 0.5);
  await p.evaluate(() => { PRS.debug.setBot(false); const w = PRS.debug.world; w.hearts = 1; w.frog.hurtT = 0; w.frog.onGround = false; w.frog.plat = -1; w.frog.y = 487; w.frog.prevY = 487; w.frog.vy = 400; });
  if (await waitHit(10000)) { await sample('gameover_sleep', 12, 120, 340); } else errs.push('no down event');
  await ctx.close();

  // contact sheets
  const cp = await b.newPage({ viewport: { width: 1300, height: 800 } });
  for (const [name, frames] of Object.entries(sheets)) {
    const html = `<body style="margin:0;background:#222;font:12px sans-serif;color:#eee"><h3 style="margin:6px">${name}</h3><div style="display:grid;grid-template-columns:repeat(6,210px);gap:4px;padding:4px">` +
      frames.map(f => `<div><img style="width:210px;height:210px;display:block" src="data:image/png;base64,${f.buf.toString('base64')}"><div>${f.label}</div></div>`).join('') + '</div></body>';
    await cp.setContent(html); await sleep(200);
    await cp.screenshot({ path: OUT + `/sheet_${name}.png`, fullPage: true });
  }
  await cp.close();
}

async function debugView(b) {
  const { p, ctx } = await open(b, 'desk', '&autostart=1&debug=1');
  await startBot(p); await sleep(2500); await shot(p, 'desk_debug');
  await p.evaluate(() => { PRS.debug.gotoLevel(2); PRS.debug.world.levelT = 10; }); await sleep(3000); await shot(p, 'desk_debug_z2');
  await ctx.close();
}

/* Custom pictures: an opaque photo-like PNG (Plink + Garden) and a transparent PNG (Notes) through the file input. */
async function customPics(b, shape) {
  const { p, ctx } = await open(b, shape);
  const pngs = await p.evaluate(() => {
    function photo(w, h, face) {
      const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
      let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#7fa7d8'); gr.addColorStop(0.55, '#d8c9a8'); gr.addColorStop(1, '#4f6b2e');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) { g.fillStyle = `hsla(${90 + Math.random() * 60},40%,${25 + Math.random() * 30}%,.5)`; g.beginPath(); g.ellipse(Math.random() * w, h * 0.6 + Math.random() * h * 0.4, 20 + Math.random() * 60, 10 + Math.random() * 30, 0, 0, 7); g.fill(); }
      if (face) { g.fillStyle = '#c98b4a'; g.beginPath(); g.ellipse(w / 2, h * 0.55, w * 0.3, h * 0.28, 0, 0, 7); g.fill();
        g.fillStyle = '#222'; g.beginPath(); g.arc(w * 0.4, h * 0.5, w * 0.04, 0, 7); g.arc(w * 0.6, h * 0.5, w * 0.04, 0, 7); g.fill();
        g.beginPath(); g.moveTo(w * 0.25, h * 0.35); g.lineTo(w * 0.3, h * 0.12); g.lineTo(w * 0.4, h * 0.3); g.moveTo(w * 0.75, h * 0.35); g.lineTo(w * 0.7, h * 0.12); g.lineTo(w * 0.6, h * 0.3); g.fillStyle = '#a86a30'; g.fill(); }
      const id = g.getImageData(0, 0, w, h); for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - 0.5) * 24; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; } g.putImageData(id, 0, 0);
      return c.toDataURL('image/png').split(',')[1];
    }
    function star() {
      const c = document.createElement('canvas'); c.width = 256; c.height = 256; const g = c.getContext('2d');
      g.translate(128, 128); g.beginPath(); for (let i = 0; i < 10; i++) { const r = i % 2 ? 50 : 115, a = i * Math.PI / 5 - Math.PI / 2; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
      g.closePath(); g.fillStyle = '#ff9f1c'; g.fill(); g.lineWidth = 10; g.strokeStyle = '#b35c00'; g.stroke();
      return c.toDataURL('image/png').split(',')[1];
    }
    return { frog: photo(600, 600, true), garden: photo(1600, 900, false), note: star() };
  });
  await p.click('#btnCustomize'); await sleep(400);
  const order = ['frog', 'note', 'garden'];
  for (let i = 0; i < 3; i++) {
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]').click()]);
    await fc.setFiles({ name: order[i] + '.png', mimeType: 'image/png', buffer: Buffer.from(pngs[order[i]], 'base64') });
    await sleep(1200);
  }
  await shot(p, `${shape}_custom_filled`);
  await p.click('#scrCustom .btn-back'); await sleep(300);
  await p.click('#btnPlay'); await p.waitForFunction(() => ['ready', 'playing'].includes(PRS.debug.mode));
  await startBot(p); await sleep(2500); await shot(p, `${shape}_custom_play`);
  await p.evaluate(() => { PRS.debug.gotoLevel(3); PRS.debug.world.levelT = 30; }); await sleep(2800); await shot(p, `${shape}_custom_night`);
  await forceGust(p, 'back'); await sleep(2700); await shot(p, `${shape}_custom_gust`);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const only = process.argv[2];
  const jobs = {
    screens: async () => { for (const s of Object.keys(SHAPES)) await screens(b, s); },
    extras: () => deskExtras(b), bursts: () => bursts(b), debug: () => debugView(b),
    custom: async () => { await customPics(b, 'desk'); await customPics(b, 'phone'); }
  };
  for (const [k, fn] of Object.entries(jobs)) {
    if (only && only !== k) continue;
    try { await fn(); console.log('done', k); } catch (e) { errs.push(k + ': ' + (e && e.stack || e)); console.log('FAILED', k, e && e.message); }
  }
  await b.close();
  if (errs.length) console.log('Problems:\n' + errs.join('\n'));
  console.log('PNGs in', OUT);
})();
