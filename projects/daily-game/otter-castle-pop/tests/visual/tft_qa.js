// Visual QA (art director pass) for Tilly's Firefly Tower — extra sequences not covered by capture.js.
// Run: node tests/visual/tft_qa.js [section ...]  sections: banner magnet pumpkin pop escape hud cb custom
// Output: tests/out/qa/*.png  (simulation frozen with setSpeed(0), advanced by hand → deterministic frames)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/qa');
fs.mkdirSync(OUT, { recursive: true });
const VP = {
  d960: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 },
  d1280: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  iphL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  iphP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true }
};
const errs = [], sleep = ms => new Promise(r => setTimeout(r, ms));
let browser;
const MK = `(kind,x,y,color,vy)=>({ id: Math.random()*1e6|0, kind, color: color||0, x, y, vx: 0, vy: vy||-60, r: 30, wob: 0, squish: 0, rot: 0, spin: 0, vent: 0, state: 'rise', t: 1, alpha: 1, _px: x, _py: y, _R: 30, _sw: 0, _evx: 0, _puff: 1, _k: 1.2, _vR: 0 })`;

async function open(vp, q) {
  const ctx = await browser.newContext(VP[vp]);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(vp + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(vp + ': ' + String(e)));
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.TFT && TFT.debug && TFT.debug.mode !== 'boot', null, { timeout: 15000 });
  await p.evaluate(MK => {
    const G = TFT.Game;
    window.M = eval(MK);
    window.QA = {
      freeze() { TFT.debug.setSpeed(0); },
      adv(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } },
      quiet() { const w = G.world; w._nextSpawn = 1e9; w._nextPumpkin = 1e9; w._magnetAt = 1e9; },
      clear() { G.world.items.length = 0; G.renderer.fx.length = 0; G.renderer.texts.length = 0; G.renderer.banner = null; },
      put(x) { const w = G.world, s = w.otter; s.x = s._px = s.board.x = s.board._px = x; s.vx = 0; w.setTarget(x); },
      zone(z) { TFT.debug.gotoLevel(z); G.renderer.setSeason(z, true); G.weather.setSeason(z, { instant: true }); QA.adv(2.2); QA.quiet(); QA.clear(); }
    };
  }, MK);
  await sleep(300);
  return { ctx, p };
}
const frame = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function shot(p, name, opts) { await frame(p); await p.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opts || {})); console.log('  ' + name); }
async function grab(p, clip) { await frame(p); const b = await p.screenshot({ clip }); return 'data:image/png;base64,' + b.toString('base64'); }
async function sheet(name, imgs, cols, w, h, labels, filter) {
  const pg = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(imgs.length / cols) * (h + 16) }, deviceScaleFactor: 1 });
  await pg.setContent('<body style="margin:0;background:#222;font:11px sans-serif;color:#fff">' +
    (filter ? `<svg width="0" height="0" style="position:absolute"><filter id="f"><feColorMatrix type="matrix" values="${filter}"/></filter></svg>` : '') +
    `<div style="display:flex;flex-wrap:wrap;${filter ? 'filter:url(#f)' : ''}">` +
    imgs.map((s, i) => `<div style="width:${w}px;height:${h + 16}px"><img src="${s}" style="width:${w}px;height:${h}px;display:block"><div>${labels ? labels[i] : i}</div></div>`).join('') + '</div></body>');
  await sleep(150); await pg.screenshot({ path: path.join(OUT, name + '.png') }); await pg.close(); console.log('  ' + name);
}
async function seq(p, name, n, dt, clip, cols, pre) {
  const imgs = [], L = [];
  for (let i = 0; i < n; i++) {
    imgs.push(await grab(p, clip)); L.push((i * dt * 1000 | 0) + 'ms');
    await p.evaluate(dt => QA.adv(dt), dt);
  }
  await sheet(name, imgs, cols || 6, clip.width, clip.height, L);
}

/* get-ready banner at game start on every viewport */
async function banner() {
  for (const vp of ['d1280', 'iphL', 'iphP', 'ipad']) {
    const { ctx, p } = await open(vp, '&autostart=1');
    await p.evaluate(() => { QA.freeze(); QA.adv(0.6); });
    await shot(p, `banner_${vp}`);
    await ctx.close();
  }
}

/* magnet start / pull / end, cellar and belfry */
async function magnet() {
  for (const z of [0, 3]) {
    const { ctx, p } = await open('d960', '&autostart=1');
    await p.evaluate(z => { QA.freeze(); QA.adv(2); QA.zone(z); QA.put(420);
      const w = TFT.Game.world;
      w.items.push(M('magnet', 470, 470, 0, -40), M('firefly', 700, 380, 0), M('firefly', 220, 330, 1), M('firefly', 600, 180, 2), M('firefly', 300, 140, 0));
    }, z);
    const C = { x: 0, y: 0, width: 960, height: 540 };
    const imgs = [], L = [];
    // let the magnet bubble rise into Tilly
    for (let i = 0; i < 12; i++) { imgs.push(await grab(p, C)); L.push((i * 120) + 'ms'); await p.evaluate(() => { QA.put(TFT.Game.world.otter.x); TFT.Game.world.setTarget(470); QA.adv(0.12); }); }
    await sheet(`magnet_start_z${z}`, imgs, 4, 480, 270, L);
    await shot(p, `magnet_on_z${z}`);
    await p.evaluate(() => console.log('magnet t', JSON.stringify(TFT.Game.world.magnet)));
    // run to near the end
    await p.evaluate(() => { const m = TFT.Game.world.magnet; if (m.t > 1.8) QA.adv(m.t - 1.8); });
    const imgs2 = [], L2 = [];
    for (let i = 0; i < 12; i++) { imgs2.push(await grab(p, C)); L2.push('t-' + (1.8 - i * 0.2).toFixed(1)); await p.evaluate(() => QA.adv(0.2)); }
    await sheet(`magnet_end_z${z}`, imgs2, 4, 480, 270, L2);
    await ctx.close();
  }
  // HUD timer ring at 2x on phone landscape
  const { ctx, p } = await open('iphL', '&autostart=1');
  await p.evaluate(() => { QA.freeze(); QA.adv(2.2); QA.quiet(); QA.clear(); TFT.debug.giveMagnet(); QA.adv(2); });
  await shot(p, 'magnet_hud_iphL');
  await ctx.close();
}

/* pumpkin: warning ring → fall → bonk on Tilly; and a miss: landing squash + seeds + roll + fade */
async function pumpkin() {
  for (const z of [0, 1, 2, 3]) {
    const { ctx, p } = await open('d960', '&autostart=1');
    await p.evaluate(z => { QA.freeze(); QA.adv(2); QA.zone(z); QA.put(480);
      const w = TFT.Game.world; w.otter.invuln = 0;
      const a = w._newPumpkin(480); a._A = 0; a.x = a._bx = a._px = 480; w._predictLand(a); w.items.push(a);
      const b = w._newPumpkin(220); b._A = 0; b.x = b._bx = b._px = 220; b.y -= 60; b._py = b.y; w._predictLand(b); w.items.push(b);
    }, z);
    const n = z === 0 ? 30 : 12, dt = z === 0 ? 0.1 : 0.25;
    await seq(p, `pumpkin_z${z}`, n, dt, { x: 120, y: 0, width: 480, height: 540 }, 6);
    await ctx.close();
  }
  // zoomed warning ring at 2x, mid-fall, on every floor
  const { ctx, p } = await open('iphL', '&autostart=1');
  const imgs = [];
  for (const z of [0, 1, 2, 3]) {
    await p.evaluate(z => { QA.freeze(); QA.adv(1); QA.zone(z); QA.put(700);
      const w = TFT.Game.world; const a = w._newPumpkin(400); a._A = 0; a.x = a._bx = a._px = 400; w._predictLand(a); w.items.push(a); QA.adv(1.0); }, z);
    const r = await p.evaluate(() => { const R = TFT.Game.renderer, c = R.canvas.getBoundingClientRect(), k = c.width / R.VW; return { x: c.left + (R.SX + 400 - 90) * k, y: c.top + (R.SY + 330) * k, w: 180 * k, h: 190 * k }; });
    imgs.push(await grab(p, { x: r.x, y: r.y, width: r.w, height: r.h }));
  }
  await sheet('pumpkin_ring_floors', imgs, 4, 300, 316, ['cellar', 'banquet', 'clock', 'belfry']);
  await ctx.close();
}

/* bonk moment and a missed pumpkin landing (squash, seeds, roll, fade), zoomed */
async function bonk() {
  for (const z of [0, 3]) {
    const { ctx, p } = await open('d960', '&autostart=1');
    await p.evaluate(z => { QA.freeze(); QA.adv(2); QA.zone(z); QA.put(480);
      const w = TFT.Game.world; w.otter.invuln = 0;
      const a = w._newPumpkin(480); a._A = 0; a.x = a._bx = a._px = 480; w._predictLand(a); w.items.push(a);
      const b = w._newPumpkin(700); b._A = 0; b.x = b._bx = b._px = 700; b.y += 30; b._py = b.y; w._predictLand(b); w.items.push(b);
      let n = 0; while (a.y < 380 && n++ < 2000) QA.adv(1 / 60);
    }, z);
    await seq(p, `bonk_z${z}`, 24, 0.07, { x: 340, y: 250, width: 480, height: 290 }, 6);
    await ctx.close();
  }
}

/* pop burst + the firefly flying to the jar */
async function pop() {
  const { ctx, p } = await open('d960', '&autostart=1');
  await p.evaluate(() => { QA.freeze(); QA.adv(2); QA.zone(1); QA.put(300); TFT.Game.world.items.push(M('firefly', 340, 440, 2, -30)); });
  await seq(p, 'pop_fly', 18, 0.05, { x: 0, y: 0, width: 960, height: 540 }, 6);
  await ctx.close();
}
/* bubble escaping at the top */
async function escape() {
  const { ctx, p } = await open('d960', '&autostart=1');
  await p.evaluate(() => { QA.freeze(); QA.adv(2); QA.zone(2); QA.put(100); const w = TFT.Game.world; w.combo = 5; w.items.push(M('firefly', 600, 160, 1, -120), M('magnet', 700, 180, 0, -120)); });
  await seq(p, 'escape', 18, 0.06, { x: 480, y: 0, width: 360, height: 260 }, 6);
  await ctx.close();
}
/* HUD on every floor (desktop + phone landscape), score 4 digits, streak bar, magnet ring on */
async function hud() {
  for (const vp of ['d960', 'iphL']) {
    const { ctx, p } = await open(vp, '&autostart=1');
    const imgs = [];
    for (const z of [0, 1, 2, 3]) {
      await p.evaluate(z => { QA.freeze(); QA.adv(1); QA.zone(z); const w = TFT.Game.world; w.score = 4560; w.combo = 11; w.mult = 2; w.box = 9; w.hearts = 2; TFT.debug.giveMagnet(); QA.adv(2); TFT.Game.renderer.texts.length = 0; }, z);
      const vw = VP[vp].viewport.width;
      imgs.push(await grab(p, { x: 0, y: 0, width: vw, height: vp === 'd960' ? 130 : 110 }));
    }
    await sheet('hud_' + vp, imgs, 1, VP[vp].viewport.width, vp === 'd960' ? 130 : 110, ['cellar', 'banquet', 'clock', 'belfry']);
    await ctx.close();
  }
}
/* colour-blind: pumpkin ring + magnet bubble vs firefly bubbles on every floor, normal / deut / prot */
async function cb() {
  const { ctx, p } = await open('d960', '&autostart=1');
  const imgs = [];
  for (const z of [0, 1, 2, 3]) {
    await p.evaluate(z => { QA.freeze(); QA.adv(1); QA.zone(z); QA.put(820);
      const w = TFT.Game.world;
      w.items.push(M('firefly', 140, 300, 0, 0), M('firefly', 220, 300, 1, 0), M('firefly', 300, 300, 2, 0), M('magnet', 380, 300, 0, 0));
      const a = w._newPumpkin(560); a._A = 0; a.x = a._bx = a._px = 560; w._predictLand(a); w.items.push(a); QA.adv(1.1);
      for (const it of w.items) if (it.kind !== 'pumpkin') { it.y = it._py = 300; }
    }, z);
    imgs.push(await grab(p, { x: 80, y: 220, width: 560, height: 300 }));
  }
  const F = {
    normal: null,
    deut: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0',
    prot: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0'
  };
  for (const [k, m] of Object.entries(F)) await sheet('cb_' + k, imgs, 2, 560, 300, ['cellar', 'banquet', 'clock', 'belfry'], m);
  await ctx.close();
}
/* custom pictures: hero, firefly, pumpkin, cellar background */
async function custom() {
  const pg = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const make = async (fn, w, h) => pg.evaluate(({ fn, w, h }) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); new Function('g', 'w', 'h', fn)(g, w, h); return c.toDataURL('image/png'); }, { fn, w, h });
  const fx = {
    'hero.png': await make(`g.fillStyle='#6ab0de';g.fillRect(0,0,w,h);g.fillStyle='#c98b4f';g.beginPath();g.ellipse(w/2,h*0.55,w*0.3,h*0.33,0,0,7);g.fill();g.fillStyle='#222';g.beginPath();g.arc(w*0.42,h*0.5,12,0,7);g.arc(w*0.58,h*0.5,12,0,7);g.fill();`, 640, 480),
    'fly.png': await make(`g.fillStyle='#fff';g.fillRect(0,0,w,h);g.fillStyle='#e0a050';g.beginPath();g.arc(w/2,h/2,w*0.4,0,7);g.fill();g.fillStyle='#ff6fa8';g.beginPath();g.arc(w/2,h/2,w*0.3,0,7);g.fill();`, 300, 300),
    'pump.png': await make(`g.fillStyle='rgba(0,0,0,0)';g.clearRect(0,0,w,h);g.fillStyle='#3a8a3a';g.beginPath();g.arc(w/2,h/2,w*0.42,0,7);g.fill();g.fillStyle='#fff';g.font='bold 120px sans-serif';g.fillText('!',w*0.42,h*0.68);`, 256, 256),
    'bg.png': await make(`const gr=g.createLinearGradient(0,0,w,h);gr.addColorStop(0,'#ffe9a8');gr.addColorStop(1,'#ff9ab8');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='#fff';for(let i=0;i<40;i++){g.beginPath();g.arc((i*97)%w,(i*53)%h,18,0,7);g.fill();}`, 1600, 900)
  };
  await pg.close();
  const tmp = path.join(OUT, 'fixtures'); fs.mkdirSync(tmp, { recursive: true });
  for (const [f, d] of Object.entries(fx)) fs.writeFileSync(path.join(tmp, f), Buffer.from(d.split(',')[1], 'base64'));
  for (const vp of ['d960', 'iphP']) {
    const { ctx, p } = await open(vp);
    await p.evaluate(() => localStorage.clear());
    await p.evaluate(() => TFT.UI.show('scrCustom')); await sleep(300);
    for (const [slot, f] of [['hero', 'hero.png'], ['firefly', 'fly.png'], ['pumpkin', 'pump.png'], ['bg_cellar', 'bg.png']]) {
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.evaluate(slot => { TFT.UI._pickSlot = slot; document.getElementById('filePick').click(); }, slot)]);
      await fc.setFiles(path.join(tmp, f)); await sleep(900);
    }
    await shot(p, `custom_screen_${vp}`);
    await p.evaluate(() => { TFT.UI.show('scrTitle'); TFT.debug.startGame(); QA.freeze(); QA.adv(2.2); TFT.debug.setBot(true, 0.7); QA.adv(7);
      const w = TFT.Game.world; const a = w._newPumpkin(w.otter.x + 150); a._A = 0; w._predictLand(a); w.items.push(a); QA.adv(1.0); });
    await shot(p, `custom_play_${vp}`);
    await p.evaluate(() => { localStorage.clear(); });
    await ctx.close();
  }
}

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const want = process.argv.slice(2);
  const all = { banner, magnet, pumpkin, bonk, pop, escape, hud, cb, custom };
  for (const [k, fn] of Object.entries(all)) if (!want.length || want.includes(k)) { console.log(k); try { await fn(); } catch (e) { console.log('  FAILED ' + k + ': ' + e.stack); } }
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await browser.close();
})();
