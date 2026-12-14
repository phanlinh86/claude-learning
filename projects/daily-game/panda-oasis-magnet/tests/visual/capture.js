// Visual QA capture (Dango's Lucky Oasis): every screen at 1280×720 / iPhone landscape / portrait / iPad, each zone, motion bursts as contact sheets,
// colour-blind simulations, safe-area / portrait, custom pictures. Report-only (never edits game/).
// Usage: node tests/visual/capture.js [outDir]     (default tests/visual/out)
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.join(__dirname, '..', '..', 'game');
const OUT = process.argv[2] || path.join(__dirname, 'out');
fs.mkdirSync(OUT, { recursive: true });
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer((req, res) => {
  const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]).replace(/\/$/, '/index.html'));
  fs.readFile(p, (e, d) => { if (e) { res.writeHead(404); res.end(); return; } res.writeHead(200, { 'Content-Type': TYPES[path.extname(p)] || 'application/octet-stream' }); res.end(d); });
});
const log = (...a) => console.log(...a);
const errors = [];
const VIEWS = {
  desk: { viewport: { width: 1280, height: 720 } },
  iphone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  portrait: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};

let base, browser, tool;   // tool = a blank page for contact sheets / colour filters

async function newPage(view, q) {
  const ctx = await browser.newContext(VIEWS[view] || view);
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(base + '?' + (q || 'mute=1&seed=7'));
  await p.waitForFunction(() => window.POM && POM.debug && POM.debug.mode !== 'boot' && POM.Game.renderer, null, { timeout: 15000 });
  return p;
}
const shot = (p, name, opt) => p.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opt || {}));
// freeze the loop and step the simulation + renderer by hand (deterministic frames)
const freeze = p => p.evaluate(() => POM.debug.setSpeed(0));
const adv = (p, sec) => p.evaluate(s => {
  const G = POM.Game, n = Math.max(1, Math.round(s * 60));
  for (let i = 0; i < n; i++) { G.step(1 / 60); G.renderer.update(1 / 60); }
}, sec);
const frameWait = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
// logical stage rect → CSS clip
async function clipOf(p, x, y, w, h) {
  const r = await p.evaluate(() => ({ s: POM.Game.renderer.cssScale, ox: POM.Game.renderer.ox, oy: POM.Game.renderer.oy }));
  return { x: Math.max(0, (x + r.ox) * r.s), y: Math.max(0, (y + r.oy) * r.s), width: w * r.s, height: h * r.s };
}
async function grab(p, rect) { await frameWait(p); return p.screenshot({ clip: rect }); }

// contact sheet: frames (PNG buffers) in a grid with frame numbers, built in a blank page
async function sheet(name, frames, cols, labels) {
  const data = frames.map(b => 'data:image/png;base64,' + b.toString('base64'));
  const url = await tool.evaluate(async ({ data, cols, labels }) => {
    const ims = await Promise.all(data.map(d => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = d; })));
    const w = ims[0].width, h = ims[0].height, rows = Math.ceil(ims.length / cols), pad = 6;
    const c = document.createElement('canvas'); c.width = cols * (w + pad) + pad; c.height = rows * (h + pad + 18) + pad;
    const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    ims.forEach((im, i) => {
      const x = pad + (i % cols) * (w + pad), y = pad + Math.floor(i / cols) * (h + pad + 18);
      g.drawImage(im, x, y + 18); g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.fillText((labels && labels[i]) || ('#' + i), x + 2, y + 13);
    });
    return c.toDataURL('image/png');
  }, { data, cols, labels });
  fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(url.split(',')[1], 'base64'));
}
// colour-vision simulation (Machado et al. 2009, severity 1.0) of a saved PNG; writes name_deutan / _protan / _gray
async function cvd(srcName) {
  const d = 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, srcName + '.png')).toString('base64');
  const res = await tool.evaluate(async d => {
    const M = {
      deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
      protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
      gray: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114]
    };
    const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = d; });
    const out = {};
    const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const enc = v => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
    for (const k in M) {
      const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0);
      const id = g.getImageData(0, 0, c.width, c.height), a = id.data, m = M[k];
      for (let i = 0; i < a.length; i += 4) {
        const r = lin(a[i]), gg = lin(a[i + 1]), b = lin(a[i + 2]);
        a[i] = enc(m[0] * r + m[1] * gg + m[2] * b); a[i + 1] = enc(m[3] * r + m[4] * gg + m[5] * b); a[i + 2] = enc(m[6] * r + m[7] * gg + m[8] * b);
      }
      g.putImageData(id, 0, 0); out[k] = c.toDataURL('image/png');
    }
    return out;
  }, d);
  for (const k in res) fs.writeFileSync(path.join(OUT, srcName + '_' + k + '.png'), Buffer.from(res[k].split(',')[1], 'base64'));
}

async function startPlaying(p) {
  await p.waitForFunction(() => POM.debug.mode === 'playing' && POM.debug.world.phase === 'playing', null, { timeout: 20000 });
}
const TPL = { z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', age: 1, life: 999, src: 'pop', spin: 0, prevSpin: 0, wob: 0, bounces: 2 };

async function forcePinch(p) {
  await p.evaluate(() => {
    const w = POM.debug.world, T = w.dango;
    let c = w.tumbles[0];
    if (!c) { w._tumblesLeft = Math.max(1, w._tumblesLeft); w._spawnTumble(); c = w.tumbles[0]; }
    c.state = 'chase'; c.stateT = 0; c.z = 0; c.x = c.prevX = T.x + 22; c.y = c.prevY = T.y;
  });
}

async function screens(view) {
  const p = await newPage(view, 'mute=1&seed=7');
  await p.waitForTimeout(2500);
  await shot(p, `scr_${view}_title`);
  for (const [btn, scr] of [['#btnHow', 'how'], ['#btnSettings', 'settings'], ['#btnCustomize', 'custom']]) {
    await p.click(btn); await p.waitForTimeout(450);
    await shot(p, `scr_${view}_${scr}`);
    await p.click('#scr' + { how: 'How', settings: 'Settings', custom: 'Custom' }[scr] + ' .btn-back'); await p.waitForTimeout(300);
  }
  await p.click('#btnPlay');
  await p.waitForTimeout(700);
  if (await p.isVisible('#btnRotateOk')) { await shot(p, `scr_${view}_rotate`); await p.click('#btnRotateOk'); await p.waitForTimeout(300); }
  await shot(p, `scr_${view}_intro`);
  await startPlaying(p); await p.waitForTimeout(1500);
  await shot(p, `scr_${view}_playing`);
  await p.evaluate(() => POM.Game.pause()); await p.waitForTimeout(400);
  await shot(p, `scr_${view}_pause`);
  await p.evaluate(() => POM.Game.resume()); await p.waitForTimeout(200);
  // magnet meter: 7/12 dots, then the magnet on (draining bar)
  await p.evaluate(() => { const w = POM.debug.world; w.toMagnet = 7; w.combo = 4; w.comboT = 2; });
  await p.waitForTimeout(250);
  await shot(p, `scr_${view}_hud_meter`);
  await p.evaluate(() => { const w = POM.debug.world; w.magnet.on = true; w.magnet.left = 5; w.magnet.dur = 8; w.magnet.t = 3; });
  await p.waitForTimeout(250);
  await shot(p, `scr_${view}_hud_magnet`);
  await p.evaluate(() => { const w = POM.debug.world; w.magnet.on = false; w.magnet.left = 0; w.hearts = 1; w.invulnT = 0; POM.debug.setBot(false); });
  await forcePinch(p);
  await p.waitForTimeout(500);
  await shot(p, `scr_${view}_nap`);
  await p.waitForFunction(() => POM.debug.mode === 'over', null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(900);
  await shot(p, `scr_${view}_over`);
  if (await p.isVisible('#btnScoreCard')) {
    await p.click('#btnScoreCard');
    await p.waitForSelector('#scScreen:not(.hidden) #scImg', { timeout: 8000 }).catch(() => {});
    await p.waitForTimeout(900);
    await shot(p, `scr_${view}_scorecard`);
    if (view === 'desk') {   // the card picture itself
      const src = await p.evaluate(async () => { const im = document.getElementById('scImg'); if (!im || !im.src) return null; const b = await (await fetch(im.src)).blob(); return await new Promise(r => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(b); }); });
      if (src) fs.writeFileSync(path.join(OUT, 'scorecard_image.png'), Buffer.from(src.split(',')[1], 'base64'));
    }
  } else log('no #btnScoreCard on ' + view);
  await p.context().close();
}

// gameplay in every chapter (bot playing) + the page turn
async function zones() {
  for (const view of ['desk', 'iphone', 'ipad']) {
    const p = await newPage(view, 'mute=1&seed=11&autostart=1&bot=1&diff=normal');
    await startPlaying(p);
    for (let s = 0; s < 4; s++) {
      await p.evaluate(s => { POM.debug.gotoLevel(s); POM.Game._setLevelVisuals(s, true); }, s);
      await p.waitForTimeout(6500);
      await shot(p, `zone_${view}_${s}_play`);
    }
    await p.context().close();
  }
  // page-turn sheet: finish chapter 1 by catching the last coin, step through clear → turn → intro of chapter 2
  const p = await newPage('desk', 'mute=1&seed=4&autostart=1&diff=easy');
  await startPlaying(p); await freeze(p);
  await p.evaluate(TPL => { const w = POM.debug.world, T = w.dango; w.tumbles.length = 0; w._tumblesLeft = 0; T.x = T.prevX = 480; T.y = T.prevY = 470; w.got = w.goal - 1;
    w.coins.push(Object.assign({}, TPL, { id: 600, kind: 0, x: 482, y: 470, prevX: 482, prevY: 470 })); }, TPL);
  const f = [], lb = [];
  for (let i = 0; i < 28; i++) {
    f.push(await grab(p, await clipOf(p, 0, 0, 960, 540)));
    lb.push('t=' + (i * 0.2).toFixed(1) + ' ' + await p.evaluate(() => POM.debug.world.phase + ' k=' + POM.Game.renderer.vis.k.toFixed(2)));
    await adv(p, 0.2);
  }
  await sheet('burst_page_turn', f, 4, lb);
  // a full-size frame right in the middle of the turn
  await p.evaluate(() => { POM.debug.gotoLevel(2); POM.Game._setLevelVisuals(2, true); });
  await adv(p, 1.0);
  await p.evaluate(() => { POM.Game._setLevelVisuals(3, false); });
  for (let i = 0; i < 40; i++) { const k = await p.evaluate(() => POM.Game.renderer.vis.k); if (k >= 0.45) break; await adv(p, 1 / 30); }
  await frameWait(p);
  await shot(p, 'page_turn_mid');
  await p.context().close();
}

// four coins + magnet + Dango + tumbles + melon on each floor, plus colour-blind / greyscale versions
async function lineups() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }, 'mute=1&seed=4&autostart=1&diff=easy');
  await startPlaying(p);
  for (let s = 0; s < 4; s++) {
    await p.evaluate(s => { POM.debug.gotoLevel(s); POM.Game._setLevelVisuals(s, true); }, s);
    await adv(p, 1.6); await freeze(p);
    await p.evaluate(TPL => {
      const w = POM.debug.world;
      w.phase = 'playing';
      w.coins.length = 0;
      [0, 1, 2, 3].forEach((k, i) => w.coins.push(Object.assign({}, TPL, { id: 900 + i, kind: k, x: 360 + i * 56, y: 470, prevX: 360 + i * 56, prevY: 470 })));
      const T = w.dango; T.x = T.prevX = 280; T.y = T.prevY = 470; T.state = 'idle'; T.vx = T.vy = 0; T.bank = 0;
      w.tumbles.length = 0; w._tumblesLeft = 2; w._spawnTumble(); const c = w.tumbles[0]; c.state = 'wander'; c.x = c.prevX = 620; c.y = c.prevY = 472; c.z = c.prevZ = 0; c.vx = c.vy = 0; c.squash = 0;
      w._spawnTumble(); const c2 = w.tumbles[1]; c2.state = 'dizzy'; c2.x = c2.prevX = 662; c2.y = c2.prevY = 430; c2.z = c2.prevZ = 0; c2.vx = c2.vy = 0; c2.squash = 0.6;
      w.melon = { x: 706, y: 480, z: 0, vz: 0, prevX: 706, prevY: 480, prevZ: 0, age: 1, life: 999 };
      w.magnetItem = { x: 590, y: 425, z: 8, prevX: 590, prevY: 425, prevZ: 8, vz: 0, age: 1, life: 999, state: 'ground', _b: 1, _gt: 1 };
      w.hearts = 1;
    }, TPL);
    await adv(p, 0.02);
    await shot(p, `lineup_${s}`, { clip: await clipOf(p, 230, 380, 510, 120) });
    await cvd(`lineup_${s}`);
  }
  await p.context().close();
}

async function bursts() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }, 'mute=1&seed=4&autostart=1&diff=normal');
  await startPlaying(p); await freeze(p);
  const clean = () => p.evaluate(() => { const w = POM.debug.world; w.tumbles.length = 0; w._tumblesLeft = 0; w.coins.length = 0; w.melon = null; w.maker.next = 999; w._melonT = 999; w._popTimer = 999;
    w.magnet.on = false; w.magnet.left = 0; w.magnetItem = null; w._magnetPending = false; w.invulnT = 0; w.toMagnet = 0; });
  await clean();

  // 1. carpet ripple while flying, then a hard turn (bank)
  await p.evaluate(() => { const T = POM.debug.world.dango; T.x = T.prevX = 300; T.y = T.prevY = 440; POM.debug.setAxis(1, 0); });
  await adv(p, 0.6);
  let f = [], lab = [];
  for (let i = 0; i < 8; i++) { const tx = await p.evaluate(() => POM.debug.world.dango.x); f.push(await grab(p, await clipOf(p, tx - 60, 340, 120, 130))); lab.push('fly ' + i); await adv(p, 1 / 30); }
  await p.evaluate(() => POM.debug.setAxis(-1, 0.6));
  for (let i = 0; i < 12; i++) { const r = await p.evaluate(() => { const T = POM.debug.world.dango; return [T.x, T.y, T.bank]; }); f.push(await grab(p, await clipOf(p, r[0] - 60, r[1] - 100, 120, 130))); lab.push('turn b=' + r[2].toFixed(2)); await adv(p, 1 / 15); }
  await p.evaluate(() => POM.debug.setAxis(0, 0));
  await sheet('burst_carpet_bank', f, 10, lab);

  // 2. Burble splash: coins leave the spout on ballistic arcs, flip, bounce, settle (+ one pop coin)
  await clean(); await adv(p, 0.5);
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 120; T.y = T.prevY = 490;
    w.coins.push(w._newCoin('pop', 260, 420, 0, 330, 260, 420));
    w.maker.next = 0.001; });
  f = []; lab = [];
  for (let i = 0; i < 30; i++) { f.push(await grab(p, await clipOf(p, 160, 60, 640, 460))); lab.push('t=' + (i * 0.1).toFixed(1) + ' ' + await p.evaluate(() => POM.debug.world.coins.map(c => c.state[0]).join(''))); await adv(p, 0.1); }
  await sheet('burst_splash', f, 6, lab);

  // 2b. one coin close-up: flip in the air → bounce → settle wobble (tracked)
  await clean();
  await p.evaluate(() => { const w = POM.debug.world; const n = w._newCoin('pop', 480, 470, 0, 300, 480, 470); n.kind = 0; w.coins.push(n); });
  f = []; lab = [];
  for (let i = 0; i < 56; i++) { const r = await p.evaluate(() => { const c = POM.debug.world.coins[0]; return c ? [c.z, c.spin, c.state, c.wob || 0] : [0, 0, '-', 0]; });
    f.push(await grab(p, await clipOf(p, 420, 330, 120, 170))); lab.push(r[2][0] + ' z' + r[0].toFixed(0) + ' w' + r[3].toFixed(2)); await adv(p, 1 / 30); }
  await sheet('burst_coin_flip', f, 14, lab);

  // 3. sink: a ground coin in its last seconds
  await clean();
  await p.evaluate(TPL => { const w = POM.debug.world; w.coins.push(Object.assign({}, TPL, { id: 500, kind: 1, x: 400, y: 450, prevX: 400, prevY: 450, age: 10, life: 12.4 })); }, TPL);
  f = []; lab = [];
  for (let i = 0; i < 16; i++) { f.push(await grab(p, await clipOf(p, 340, 380, 120, 100))); lab.push('left ' + (2.4 - i * 0.2).toFixed(1)); await adv(p, 0.2); }
  await sheet('burst_sink', f, 8, lab);

  // 4. tumbleweed rolling + hops (chase towards a parked Dango far away; bumps a prop?)
  await clean();
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 860; T.y = T.prevY = 470; w._tumblesLeft = 1; w._spawnTumble(); const c = w.tumbles[0]; c.state = 'chase'; c.stateT = 0; c.z = c.prevZ = 0; c.x = c.prevX = 200; c.y = c.prevY = 470; });
  await adv(p, 0.5);
  f = []; lab = [];
  for (let i = 0; i < 24; i++) { const r = await p.evaluate(() => { const c = POM.debug.world.tumbles[0]; return [c.x, c.y, c.roll || 0, c.z || 0, c.state]; }); f.push(await grab(p, await clipOf(p, r[0] - 50, r[1] - 90, 100, 110))); lab.push('r' + r[2].toFixed(1) + ' z' + r[3].toFixed(0)); await adv(p, 0.06); }
  // force a hop: two tumbles collide head-on
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; w.tumbles.length = 0; w._tumblesLeft = 2; T.x = T.prevX = 480; T.y = T.prevY = 120;
    w._spawnTumble(); w._spawnTumble(); const [a, b] = w.tumbles; a.state = b.state = 'wander'; a.z = b.z = a.prevZ = b.prevZ = 0;
    a.x = a.prevX = 330; a.y = a.prevY = 470; a.vx = 120; a.vy = 0; b.x = b.prevX = 420; b.y = b.prevY = 470; b.vx = -120; b.vy = 0; });
  for (let i = 0; i < 16; i++) { const r = await p.evaluate(() => POM.debug.world.tumbles.map(c => (c.z || 0).toFixed(0) + '/' + (c.squash || 0).toFixed(1)).join(' ')); f.push(await grab(p, await clipOf(p, 325, 380, 100, 110))); lab.push(r); await adv(p, 0.05); }
  await sheet('burst_tumble_roll', f, 8, lab);

  // 5. magnet: appears (drop + bounce) → hovers → Dango grabs → aura pulls coins (ground hop + flight curve) → off
  await clean();
  await p.evaluate(TPL => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 300; T.y = T.prevY = 440; T.vx = T.vy = 0; w.toMagnet = 11;
    w.coins.push(Object.assign({}, TPL, { id: 400, kind: 3, x: 304, y: 440, prevX: 304, prevY: 440 }));
    [[460, 380, 0], [520, 470, 1], [430, 500, 2], [560, 410, 3], [180, 470, 1], [700, 460, 0]].forEach(([x, y, k], i) => w.coins.push(Object.assign({}, TPL, { id: 410 + i, kind: k, x, y, prevX: x, prevY: y }))); }, TPL);
  await adv(p, 0.05);
  const mi = await p.evaluate(() => { const m = POM.debug.world.magnetItem; return m ? [m.x, m.y] : null; });
  log('magnet item at', mi);
  if (mi) await p.evaluate(([x, y]) => { const m = POM.debug.world.magnetItem; m.x = m.prevX = 420; m.y = m.prevY = 440; }, mi);
  f = []; lab = [];
  for (let i = 0; i < 10; i++) { f.push(await grab(p, await clipOf(p, 140, 260, 640, 280))); lab.push('drop ' + (i * 0.1).toFixed(1) + ' ' + await p.evaluate(() => { const m = POM.debug.world.magnetItem; return m ? m.state + ' z' + m.z.toFixed(0) : '-'; })); await adv(p, 0.1); }
  await p.evaluate(() => POM.debug.setTarget(430, 440));
  for (let i = 0; i < 26; i++) { f.push(await grab(p, await clipOf(p, 140, 260, 640, 280))); lab.push('t ' + (i * 0.08).toFixed(2) + ' ' + await p.evaluate(() => { const w = POM.debug.world; return (w.magnet.on ? 'ON' : 'off') + ' pull' + w.coins.filter(c => c.state === 'pull').length + ' n' + w.coins.length; })); await adv(p, 0.08); if (i === 6) await p.evaluate(() => POM.debug.clearTarget()); }
  await sheet('burst_magnet', f, 6, lab);
  await shot(p, 'burst_magnet_hud', { clip: await clipOf(p, 0, 0, 400, 110) });
  await shot(p, 'burst_magnet_full');
  // a falling maker splash while the magnet is on
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 560; T.y = T.prevY = 360; w.magnet.on = true; w.magnet.left = 6; w.magnet.dur = 8; w.maker.next = 0.001; });
  f = []; lab = [];
  for (let i = 0; i < 18; i++) { f.push(await grab(p, await clipOf(p, 240, 60, 560, 440))); lab.push('t=' + (i * 0.1).toFixed(1)); await adv(p, 0.1); }
  await sheet('burst_magnet_splash', f, 6, lab);
  await p.evaluate(() => { const w = POM.debug.world; w.magnet.left = 0.3; });
  f = []; lab = [];
  for (let i = 0; i < 8; i++) { f.push(await grab(p, await clipOf(p, 240, 160, 560, 340))); lab.push('off ' + (i * 0.1).toFixed(1)); await adv(p, 0.1); }
  await sheet('burst_magnet_off', f, 4, lab);
  // missed magnet item (gone)
  await clean();
  await p.evaluate(() => { const w = POM.debug.world; w._spawnMagnetItem(); w.magnetItem.age = w.magnetItem.life - 1.6; });
  const mp = await p.evaluate(() => { const m = POM.debug.world.magnetItem; return [m.x, m.y]; });
  f = []; lab = [];
  for (let i = 0; i < 12; i++) { f.push(await grab(p, await clipOf(p, mp[0] - 70, mp[1] - 100, 140, 130))); lab.push('end ' + (i * 0.15).toFixed(2)); await adv(p, 0.15); }
  await sheet('burst_magnet_gone', f, 6, lab);

  // 6. pinch: stars, Ouch!, heart pop, blink
  await clean();
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 480; T.y = T.prevY = 470; w.invulnT = 0; w.hearts = 3; w._tumblesLeft = 1; w._spawnTumble(); const c = w.tumbles[0]; c.state = 'chase'; c.stateT = 0; c.z = 0; c.x = c.prevX = 504; c.y = c.prevY = 470; });
  f = []; lab = [];
  for (let i = 0; i < 18; i++) { f.push(await grab(p, await clipOf(p, 340, 300, 280, 220))); lab.push(await p.evaluate(() => { const w = POM.debug.world, c = w.tumbles[0]; return w.phase + ' h' + w.hearts + ' inv' + w.invulnT.toFixed(1) + ' ' + (c ? c.state : '-') + ' ' + w.dango.state; })); await adv(p, 0.1); }
  await sheet('burst_pinch', f, 6, lab);
  // pinch near the top of the arena (popup placement)
  await clean();
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 200; T.y = T.prevY = 110; w.invulnT = 0; w.hearts = 3; w._tumblesLeft = 1; w._spawnTumble(); const c = w.tumbles[0]; c.state = 'chase'; c.stateT = 0; c.z = 0; c.x = c.prevX = 224; c.y = c.prevY = 112; });
  f = [];
  for (let i = 0; i < 8; i++) { f.push(await grab(p, await clipOf(p, 0, 0, 480, 260))); await adv(p, 0.12); }
  await sheet('burst_pinch_top', f, 4);

  // 7. catch: "+N" placement relative to Dango's face
  await clean();
  await p.evaluate(TPL => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 360; T.y = T.prevY = 460; T.vx = T.vy = 0;
    w.coins.push(Object.assign({}, TPL, { id: 801, kind: 1, x: 430, y: 460, prevX: 430, prevY: 460 }));
    w.coins.push(Object.assign({}, TPL, { id: 802, kind: 2, x: 500, y: 460, prevX: 500, prevY: 460 }));
    POM.debug.setAxis(1, 0); }, TPL);
  f = [];
  for (let i = 0; i < 16; i++) { f.push(await grab(p, await clipOf(p, 300, 300, 300, 200))); await adv(p, 0.07); }
  await p.evaluate(() => POM.debug.setAxis(0, 0));
  await sheet('burst_catch', f, 8);

  // 8. melon: appears, Dango grabs it (heart refill)
  await clean();
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 360; T.y = T.prevY = 460; T.vx = T.vy = 0; w.hearts = 2; w._melonT = 0.001; });
  await adv(p, 0.05);
  const mel = await p.evaluate(() => { const m = POM.debug.world.melon; if (m) { m.x = m.prevX = 450; m.y = m.prevY = 460; } return !!m; });
  f = [];
  for (let i = 0; i < 6; i++) { f.push(await grab(p, await clipOf(p, 300, 320, 300, 200))); await adv(p, 0.12); }
  if (mel) await p.evaluate(() => POM.debug.setAxis(1, 0));
  for (let i = 0; i < 10; i++) { f.push(await grab(p, await clipOf(p, 300, 320, 300, 200))); await adv(p, 0.08); }
  await p.evaluate(() => POM.debug.setAxis(0, 0));
  await sheet('burst_melon', f, 8);

  // 9. Burble rumble + splash close-up
  await clean(); await adv(p, 1);
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 160; T.y = T.prevY = 480; w.maker.next = 0.001; });
  f = []; lab = [];
  for (let i = 0; i < 12; i++) { f.push(await grab(p, await clipOf(p, 340, 80, 280, 280))); lab.push('t=' + (i * 0.12).toFixed(2)); await adv(p, 0.12); }
  await sheet('burst_burble', f, 6, lab);

  // 10. game-over nap
  await clean(); await adv(p, 1.5);
  await p.evaluate(() => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = 480; T.y = T.prevY = 470; w.hearts = 1; w.invulnT = 0; w._tumblesLeft = 1; w._spawnTumble(); const c = w.tumbles[0]; c.state = 'chase'; c.z = 0; c.x = c.prevX = 500; c.y = c.prevY = 470; });
  f = [];
  for (let i = 0; i < 12; i++) { f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); await adv(p, 0.2); }
  await sheet('burst_nap', f, 4);
  await p.context().close();
}

// the night chapter close-up (readability) + y-sort near Burble; overlays vs. Dango at the top
async function overlap() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, 'mute=1&seed=4&autostart=1&diff=easy');
  await p.waitForFunction(() => POM.debug.world && POM.debug.world.phase === 'intro');
  await freeze(p);
  const f = [], lab = [];
  for (const [x, y, l] of [[480, 470, 'spawn+ribbon'], [480, 140, 'top under ribbon'], [120, 100, 'top-left under score'], [140, 130, 'under magnet meter'], [780, 100, 'top-right under hearts'], [480, 225, 'behind Burble'], [480, 400, 'front of Burble']]) {
    await p.evaluate(([x, y]) => { const w = POM.debug.world, T = w.dango; T.x = T.prevX = x; T.y = T.prevY = y; T.vx = T.vy = 0; w.toMagnet = 5; }, [x, y]);
    await adv(p, 0.02);
    f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push(l);
  }
  // magnet item spawn text near the top
  await p.evaluate(() => { const w = POM.debug.world; w.phase = 'playing'; const T = w.dango; T.x = T.prevX = 480; T.y = T.prevY = 300; w._spawnMagnetItem(); const m = w.magnetItem; m.x = m.prevX = 480; m.y = m.prevY = 110; POM.Game.renderer.onEvents([{ type: 'magnetSpawn', x: 480, y: 110 }]); });
  await adv(p, 0.3); f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push('magnet item at top');
  await sheet('overlap', f, 3, lab);
  await p.context().close();
}

// safe-area (simulated iPhone notch insets), portrait letterbox, iPad portrait
async function deviceEdges() {
  let p = await newPage('iphone', 'mute=1&seed=7&autostart=1&bot=1');
  await startPlaying(p); await p.waitForTimeout(2500);
  await shot(p, 'edge_iphone_noinset');
  await p.addStyleTag({ content: '#safeProbe{padding:0 47px 21px 47px !important}#hud{right:53px !important;top:6px !important}.screen{padding:0 47px 21px 47px !important}' });
  await p.evaluate(() => POM.Game.relayout()); await p.waitForTimeout(600);
  await shot(p, 'edge_iphone_inset47');
  await p.evaluate(() => { POM.debug.setBot(false); POM.Game.pause(); }); await p.waitForTimeout(300);
  await shot(p, 'edge_iphone_inset47_pause');
  await p.context().close();
  p = await newPage('portrait', 'mute=1&seed=7&autostart=1&bot=1');
  await p.waitForTimeout(4000);
  await shot(p, 'edge_portrait_play');
  await p.context().close();
  p = await newPage({ viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, 'mute=1&seed=7&autostart=1&bot=1');
  await p.waitForTimeout(3500);
  await shot(p, 'edge_ipad_portrait_play');
  await p.context().close();
}

// custom pictures: a photo-like JPEG (hero + floor) and a transparent PNG star (coin)
async function customPictures() {
  const imgs = await tool.evaluate(async () => {
    const mk = (w, h, draw, type) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c.toDataURL(type, 0.85); };
    const photo = mk(1200, 900, (g, w, h) => {
      let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#9cc3e6'); gr.addColorStop(0.55, '#d7e4ee'); gr.addColorStop(0.56, '#5d8a3c'); gr.addColorStop(1, '#3b5e26'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
      g.fillStyle = '#8a5a34'; g.beginPath(); g.ellipse(600, 560, 260, 230, 0, 0, 7); g.fill();
      g.fillStyle = '#6a4024'; g.beginPath(); g.ellipse(420, 400, 70, 140, -0.4, 0, 7); g.fill(); g.beginPath(); g.ellipse(780, 400, 70, 140, 0.4, 0, 7); g.fill();
      g.fillStyle = '#111'; [[520, 520], [680, 520]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 22, 0, 7); g.fill(); });
      g.beginPath(); g.ellipse(600, 620, 40, 28, 0, 0, 7); g.fill();
      const id = g.getImageData(0, 0, w, h); for (let i = 0; i < id.data.length; i += 4) { const n = (Math.random() - 0.5) * 30; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; } g.putImageData(id, 0, 0);
    }, 'image/jpeg');
    const sticker = mk(400, 400, (g) => {
      g.lineWidth = 18; g.strokeStyle = '#ff7a00'; g.fillStyle = '#ffd400'; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 80 : 180; g.lineTo(200 + Math.cos(a) * r, 200 + Math.sin(a) * r); }
      g.closePath(); g.fill(); g.stroke();
    }, 'image/png');
    return { photo, sticker };
  });
  const jp = path.join(OUT, 'custom_photo.jpg'), pn = path.join(OUT, 'custom_sticker.png');
  fs.writeFileSync(jp, Buffer.from(imgs.photo.split(',')[1], 'base64'));
  fs.writeFileSync(pn, Buffer.from(imgs.sticker.split(',')[1], 'base64'));
  const p = await newPage('desk', 'mute=1&seed=7');
  await p.waitForTimeout(1200);
  await p.click('#btnCustomize'); await p.waitForTimeout(400);
  const n = await p.locator('#slotGrid .slot').count(); log('custom slots: ' + n);
  for (const [i, file] of [[0, jp], [1, pn], [2, jp]]) {
    if (i >= n) break;
    const btn = p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles(file);
    await p.waitForTimeout(1500);
  }
  await shot(p, 'custom_screen_filled');
  await p.locator('#scrCustom .btn-back').click(); await p.waitForTimeout(300);
  await shot(p, 'custom_title');
  await p.click('#btnPlay'); await startPlaying(p);
  await p.evaluate(() => POM.debug.setBot(true, 0.9)); await p.waitForTimeout(4000);
  await shot(p, 'custom_play');
  await p.evaluate(() => { const w = POM.debug.world; w.magnet.on = true; w.magnet.left = 8; w.magnet.dur = 8; });
  await p.evaluate(() => { POM.debug.gotoLevel(3); POM.Game._setLevelVisuals(3, true); }); await p.waitForTimeout(4000);
  await shot(p, 'custom_play_stars');
  await p.evaluate(() => { const w = POM.debug.world; w.magnet.on = false; w.magnet.left = 0; w.hearts = 1; w.invulnT = 0; POM.debug.setBot(false); });
  await forcePinch(p);
  await p.waitForFunction(() => POM.debug.mode === 'over', null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(700);
  await shot(p, 'custom_over');
  await p.context().close();
}

server.listen(0, async () => {
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch();
  tool = await (await browser.newContext()).newPage();
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const jobs = { screens: async () => { for (const v of ['desk', 'iphone', 'portrait', 'ipad']) await screens(v); }, zones, lineups, bursts, overlap, deviceEdges, customPictures };
  for (const [k, fn] of Object.entries(jobs)) {
    if (only && !only.includes(k)) continue;
    const t0 = Date.now();
    try { await fn(); log('OK   ' + k + ' (' + ((Date.now() - t0) / 1000).toFixed(1) + ' s)'); }
    catch (e) { log('FAIL ' + k + ': ' + (e && e.stack || e)); }
  }
  log(errors.length ? 'console errors: ' + errors.slice(0, 5).join(' | ') : 'no console errors');
  await browser.close(); server.close();
  log('frames in ' + OUT);
});
