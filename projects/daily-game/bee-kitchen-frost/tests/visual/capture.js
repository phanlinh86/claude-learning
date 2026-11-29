// Visual QA capture (Bizzy's Frosty Kitchen): every screen at 1280×720 / iPhone landscape / portrait / iPad, each zone, motion bursts as contact sheets,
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
  await p.waitForFunction(() => window.BKF && BKF.debug && BKF.debug.mode !== 'boot' && BKF.Game.renderer, null, { timeout: 15000 });
  return p;
}
const shot = (p, name, opt) => p.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opt || {}));
// freeze the loop and step the simulation + renderer by hand (deterministic frames)
const freeze = p => p.evaluate(() => BKF.debug.setSpeed(0));
const adv = (p, sec) => p.evaluate(s => {
  const G = BKF.Game, n = Math.max(1, Math.round(s * 60));
  for (let i = 0; i < n; i++) { G.step(1 / 60); G.renderer.update(1 / 60); }
}, sec);
const frameWait = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
// logical stage rect → CSS clip
async function clipOf(p, x, y, w, h) {
  const r = await p.evaluate(() => ({ s: BKF.Game.renderer.cssScale, ox: BKF.Game.renderer.ox, oy: BKF.Game.renderer.oy }));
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
  await p.waitForFunction(() => BKF.debug.mode === 'playing' && BKF.debug.world.phase === 'playing', null, { timeout: 20000 });
}
const TPL = { z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', age: 1, life: 999, src: 'pop', spin: 0 };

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
  await shot(p, `scr_${view}_intro`);
  if (await p.isVisible('#btnRotateOk')) { await p.click('#btnRotateOk'); await p.waitForTimeout(300); }
  await startPlaying(p); await p.waitForTimeout(1500);
  await shot(p, `scr_${view}_playing`);
  await p.evaluate(() => BKF.Game.pause()); await p.waitForTimeout(400);
  await shot(p, `scr_${view}_pause`);
  await p.evaluate(() => BKF.Game.resume()); await p.waitForTimeout(200);
  // put the shield on + 6/10 so the HUD meter shows both states across views
  await p.evaluate(() => { const w = BKF.debug.world; w.toShield = 6; w.combo = 4; w.comboT = 2; });
  await p.waitForTimeout(200);
  await shot(p, `scr_${view}_hud_meter`);
  await p.evaluate(() => { const w = BKF.debug.world; w.bubble.on = true; w.bubble.t = 2; });
  await p.waitForTimeout(200);
  await shot(p, `scr_${view}_hud_shield`);
  await p.evaluate(() => { const w = BKF.debug.world; w.bubble.on = false; w.hearts = 1; w.invulnT = 0; });
  await forcePinch(p);
  await p.waitForTimeout(500);
  await shot(p, `scr_${view}_nap`);
  await p.waitForFunction(() => BKF.debug.mode === 'over', null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(700);
  await shot(p, `scr_${view}_over`);
  await p.context().close();
}
async function forcePinch(p) {
  await p.evaluate(() => {
    const w = BKF.debug.world, T = w.bizzy;
    let c = w.jellies[0];
    if (!c) { w._spawnJelly(); c = w.jellies[0]; }
    c.state = 'chase'; c.stateT = 0; c.x = c.prevX = T.x + 22; c.y = c.prevY = T.y;
  });
}

// gameplay in every zone (bot playing) + the zone transition (clear banner → crossfade)
async function zones() {
  for (const view of ['desk', 'iphone']) {
    const p = await newPage(view, 'mute=1&seed=11&autostart=1&bot=1&diff=normal');
    await startPlaying(p);
    for (let s = 0; s < 4; s++) {
      await p.evaluate(s => { BKF.debug.gotoLevel(s); BKF.Game._setLevelVisuals(s, true); }, s);
      await p.waitForTimeout(6500);
      await shot(p, `zone_${view}_${s}_play`);
    }
    await p.context().close();
  }
  // transition sheet
  const p = await newPage('desk', 'mute=1&seed=4&autostart=1&diff=easy');
  await startPlaying(p); await freeze(p);
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; w.jellies.length = 0; w._jelliesLeft = 0; T.x = T.prevX = 480; T.y = T.prevY = 470; w.got = w.goal - 1;
    w.flakes.push(Object.assign({}, { z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', age: 1, life: 999, src: 'pop', spin: 0 }, { id: 600, kind: 0, x: 482, y: 470, prevX: 482, prevY: 470 })); });
  const f = [], lb = [];
  for (let i = 0; i < 24; i++) { f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lb.push('t=' + (i * 0.25).toFixed(2) + ' ' + await p.evaluate(() => BKF.debug.world.phase)); await adv(p, 0.25); }
  await sheet('burst_zone_transition', f, 4, lb);
  await p.context().close();
}

// four flakes + Bizzy + jelly + honey on each floor, plus colour-blind / greyscale versions
async function lineups() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }, 'mute=1&seed=4&autostart=1&diff=easy');
  await startPlaying(p);
  for (let s = 0; s < 4; s++) {
    await p.evaluate(s => { BKF.debug.gotoLevel(s); BKF.Game._setLevelVisuals(s, true); }, s);
    await adv(p, 1.6); await freeze(p);
    await p.evaluate(() => {
      const w = BKF.debug.world;
      w.phase = 'playing';
      const tpl = { z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', age: 1, life: 999, src: 'pop', spin: 0 };
      w.flakes.length = 0;
      [0, 1, 2, 3].forEach((k, i) => w.flakes.push(Object.assign({}, tpl, { id: 900 + i, kind: k, x: 360 + i * 56, y: 470, prevX: 360 + i * 56, prevY: 470 })));
      const T = w.bizzy; T.x = T.prevX = 280; T.y = T.prevY = 470; T.state = 'idle'; T.vx = T.vy = 0; T.bank = 0;
      w.jellies.length = 0; w._spawnJelly(); const c = w.jellies[0]; c.state = 'wander'; c.x = c.prevX = 620; c.y = c.prevY = 472; c.vx = c.vy = 0; c.squash = 0;
      w._spawnJelly(); const c2 = w.jellies[1]; c2.state = 'wander'; c2.x = c2.prevX = 660; c2.y = c2.prevY = 430; c2.vx = c2.vy = 0; c2.squash = 0.6;
      w.honey = { x: 700, y: 480, z: 0, vz: 0, prevX: 700, prevY: 480, prevZ: 0, age: 1, life: 999 };
      w.hearts = 1;
    });
    await adv(p, 0.02);
    await shot(p, `lineup_${s}`, { clip: await clipOf(p, 230, 380, 510, 120) });
    await cvd(`lineup_${s}`);
  }
  await p.context().close();
}

async function bursts() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }, 'mute=1&seed=4&autostart=1&diff=normal');
  await startPlaying(p); await freeze(p);
  const clean = () => p.evaluate(() => { const w = BKF.debug.world; w.jellies.length = 0; w._jelliesLeft = 0; w.flakes.length = 0; w.honey = null; w.maker.next = 999; w._honeyT = 999; w._popTimer = 999; w.bubble.on = false; w.invulnT = 0; });
  await clean();

  // 1. flap cycle while hovering, then a hard turn (bank)
  await p.evaluate(() => { const T = BKF.debug.world.bizzy; T.x = T.prevX = 300; T.y = T.prevY = 440; BKF.debug.setAxis(1, 0); });
  await adv(p, 0.6);
  let f = [], lab = [];
  for (let i = 0; i < 8; i++) { const tx = await p.evaluate(() => BKF.debug.world.bizzy.x); f.push(await grab(p, await clipOf(p, tx - 60, 340, 120, 130))); lab.push('fly ' + i); await adv(p, 1 / 30); }
  await p.evaluate(() => BKF.debug.setAxis(-1, 0.6));
  for (let i = 0; i < 12; i++) { const r = await p.evaluate(() => { const T = BKF.debug.world.bizzy; return [T.x, T.y, T.bank]; }); f.push(await grab(p, await clipOf(p, r[0] - 60, r[1] - 100, 120, 130))); lab.push('turn b=' + r[2].toFixed(2)); await adv(p, 1 / 15); }
  await p.evaluate(() => BKF.debug.setAxis(0, 0));
  await sheet('burst_flap_bank', f, 10, lab);

  // 2. a pop flake fluttering down at its spot and a maker flake leaving the spout
  await clean(); await adv(p, 0.5);
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 160; T.y = T.prevY = 480;
    w.flakes.push(w._newFlake('pop', 260, 420, w.cfg.popZ, 0, 260, 420));
    w.maker.next = 0.001; });
  f = []; lab = [];
  for (let i = 0; i < 24; i++) { f.push(await grab(p, await clipOf(p, 160, 60, 640, 440))); lab.push('t=' + (i * 0.15).toFixed(2)); await adv(p, 0.15); }
  await sheet('burst_flutter', f, 6, lab);

  // 3. melt: a ground flake in its last 2.4 s
  await clean();
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 160; T.y = T.prevY = 480;
    w.flakes.push(Object.assign({ z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', src: 'pop', spin: 0 }, { id: 500, kind: 1, x: 400, y: 450, prevX: 400, prevY: 450, age: 10, life: 12.4 })); });
  f = []; lab = [];
  for (let i = 0; i < 16; i++) { f.push(await grab(p, await clipOf(p, 340, 380, 120, 100))); lab.push('left ' + (2.4 - i * 0.2).toFixed(1)); await adv(p, 0.2); }
  await sheet('burst_melt', f, 8, lab);

  // 4. jelly wobble (chase towards a parked Bizzy far away)
  await clean();
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 860; T.y = T.prevY = 470; w._spawnJelly(); const c = w.jellies[0]; c.state = 'chase'; c.stateT = 0; c.x = c.prevX = 200; c.y = c.prevY = 470; });
  await adv(p, 0.5);
  f = []; lab = [];
  for (let i = 0; i < 24; i++) { const r = await p.evaluate(() => { const c = BKF.debug.world.jellies[0]; return [c.x, c.y, c.squash || 0, c.state]; }); f.push(await grab(p, await clipOf(p, r[0] - 50, r[1] - 80, 100, 100))); lab.push(r[3] + ' q=' + r[2].toFixed(2)); await adv(p, 0.125); }
  await sheet('burst_jelly_wobble', f, 8, lab);

  // 5. shield up (10th flake) then a jelly bounces off it (pop)
  await clean();
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 420; T.y = T.prevY = 460; T.vx = T.vy = 0; w.toShield = 9;
    w.flakes.push(Object.assign({ z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', age: 1, life: 999, src: 'pop', spin: 0 }, { id: 400, kind: 3, x: 424, y: 460, prevX: 424, prevY: 460 })); });
  f = []; lab = [];
  for (let i = 0; i < 10; i++) { f.push(await grab(p, await clipOf(p, 300, 280, 300, 220))); lab.push('up ' + (i * 0.12).toFixed(2)); await adv(p, 0.12); }
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; w._spawnJelly(); const c = w.jellies[0]; c.state = 'chase'; c.stateT = 0; c.x = c.prevX = T.x + 40; c.y = c.prevY = T.y; });
  for (let i = 0; i < 14; i++) { f.push(await grab(p, await clipOf(p, 300, 280, 300, 220))); lab.push('pop ' + (i * 0.08).toFixed(2) + (await p.evaluate(() => BKF.debug.world.bubble.on ? ' on' : ' off'))); await adv(p, 0.08); }
  await sheet('burst_shield', f, 8, lab);
  await shot(p, 'burst_shield_hud', { clip: await clipOf(p, 0, 0, 400, 110) });

  // 6. jelly bump without shield: pinch, stars, Ouch!, heart pop, blink
  await clean();
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 480; T.y = T.prevY = 470; w.invulnT = 0; w.hearts = 3; w._spawnJelly(); const c = w.jellies[0]; c.state = 'chase'; c.stateT = 0; c.x = c.prevX = 504; c.y = c.prevY = 470; });
  f = [];
  for (let i = 0; i < 18; i++) { f.push(await grab(p, await clipOf(p, 340, 320, 280, 200))); await adv(p, 0.1); }
  await sheet('burst_bump', f, 9);

  // 7. catch: "+N" placement relative to Bizzy's face
  await clean();
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 360; T.y = T.prevY = 460; T.vx = T.vy = 0;
    const tpl = { z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', age: 1, life: 999, src: 'pop', spin: 0 };
    w.flakes.push(Object.assign({}, tpl, { id: 801, kind: 1, x: 430, y: 460, prevX: 430, prevY: 460 }));
    w.flakes.push(Object.assign({}, tpl, { id: 802, kind: 3, x: 500, y: 460, prevX: 500, prevY: 460 }));
    BKF.debug.setAxis(1, 0); });
  f = [];
  for (let i = 0; i < 16; i++) { f.push(await grab(p, await clipOf(p, 300, 300, 300, 200))); await adv(p, 0.07); }
  await p.evaluate(() => BKF.debug.setAxis(0, 0));
  await sheet('burst_catch', f, 8);

  // 8. Frostie rumble + blow close-up
  await clean(); await adv(p, 1);
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 160; T.y = T.prevY = 480; w.maker.next = 0.001; });
  f = []; lab = [];
  for (let i = 0; i < 12; i++) { f.push(await grab(p, await clipOf(p, 340, 80, 280, 280))); lab.push('t=' + (i * 0.12).toFixed(2)); await adv(p, 0.12); }
  await sheet('burst_frostie', f, 6, lab);

  // 9. game-over nap
  await clean(); await adv(p, 1.5);
  await p.evaluate(() => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = 480; T.y = T.prevY = 470; w.hearts = 1; w.invulnT = 0; w._jelliesLeft = 1; w._spawnJelly(); const c = w.jellies[0]; c.state = 'chase'; c.x = c.prevX = 500; c.y = c.prevY = 470; });
  f = [];
  for (let i = 0; i < 12; i++) { f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); await adv(p, 0.2); }
  await sheet('burst_nap', f, 4);
  await p.context().close();
}

// y-sort near the maker: Bizzy behind / in front; overlays vs. Bizzy at the top of the arena (under the banner)
async function overlap() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, 'mute=1&seed=4&autostart=1&diff=easy');
  await p.waitForFunction(() => BKF.debug.world && BKF.debug.world.phase === 'intro');
  await freeze(p);
  const f = [], lab = [];
  for (const [x, y, l] of [[480, 470, 'spawn+ribbon'], [480, 140, 'top under ribbon'], [120, 110, 'top-left under HUD'], [820, 110, 'top-right under hearts'], [480, 225, 'behind Frostie'], [480, 400, 'front of Frostie']]) {
    await p.evaluate(([x, y]) => { const w = BKF.debug.world, T = w.bizzy; T.x = T.prevX = x; T.y = T.prevY = y; T.vx = T.vy = 0; }, [x, y]);
    await adv(p, 0.02);
    f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push(l);
  }
  await sheet('overlap', f, 3, lab);
  await p.context().close();
}

// safe-area (simulated iPhone notch insets), portrait letterbox, iPad portrait
async function deviceEdges() {
  let p = await newPage('iphone', 'mute=1&seed=7&autostart=1&bot=1');
  await startPlaying(p); await p.waitForTimeout(2500);
  await shot(p, 'edge_iphone_noinset');
  await p.addStyleTag({ content: '#safeProbe{padding:0 47px 21px 47px !important}#hud{right:53px !important;top:6px !important}.screen{padding:0 47px 21px 47px !important}' });
  await p.evaluate(() => BKF.Game.relayout()); await p.waitForTimeout(600);
  await shot(p, 'edge_iphone_inset47');
  await p.evaluate(() => BKF.Game.pause()); await p.waitForTimeout(300);
  await shot(p, 'edge_iphone_inset47_pause');
  await p.context().close();
  p = await newPage('portrait', 'mute=1&seed=7');
  await p.waitForTimeout(1500);
  await p.click('#btnPlay'); await p.waitForTimeout(1500);
  await shot(p, 'edge_portrait_rotate');
  await p.context().close();
  p = await newPage({ viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, 'mute=1&seed=7&autostart=1&bot=1');
  await p.waitForTimeout(3500);
  await shot(p, 'edge_ipad_portrait_play');
  await p.context().close();
}

// custom pictures: a photo-like JPEG (hero + floor) and a transparent PNG star (flake)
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
  for (const [i, file] of [[0, jp], [1, pn], [2, jp]]) {
    const btn = p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]');
    const [fc] = await Promise.all([p.waitForEvent('filechooser'), btn.click()]);
    await fc.setFiles(file);
    await p.waitForTimeout(1500);
  }
  await shot(p, 'custom_screen_filled');
  await p.locator('#scrCustom .btn-back').click(); await p.waitForTimeout(300);
  await shot(p, 'custom_title');
  await p.click('#btnPlay'); await startPlaying(p);
  await p.evaluate(() => BKF.debug.setBot(true, 0.9)); await p.waitForTimeout(4000);
  await shot(p, 'custom_play');
  await p.evaluate(() => { const w = BKF.debug.world; w.bubble.on = true; w.bubble.t = 2; });
  await p.evaluate(() => { BKF.debug.gotoLevel(3); BKF.Game._setLevelVisuals(3, true); }); await p.waitForTimeout(4000);
  await shot(p, 'custom_play_icebox');
  await p.evaluate(() => { const w = BKF.debug.world; w.bubble.on = false; w.hearts = 1; w.invulnT = 0; BKF.debug.setBot(false); });
  await forcePinch(p);
  await p.waitForFunction(() => BKF.debug.mode === 'over', null, { timeout: 15000 }).catch(() => {});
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
