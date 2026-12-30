// Visual QA capture (Juni's Rooftop Serenade): every screen at 1280×720 / iPhone landscape / portrait / iPad, each zone, motion bursts as contact sheets,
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
  ipad: { viewport: { width: 820, height: 1180 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true },
  ipadland: { viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};

let base, browser, tool;   // tool = a blank page for contact sheets / colour filters

async function newPage(view, q) {
  const ctx = await browser.newContext(VIEWS[view] || view);
  const p = await ctx.newPage();
  p.on('pageerror', e => errors.push(String(e)));
  p.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
  await p.goto(base + '?' + (q || 'mute=1&seed=7'));
  await p.waitForFunction(() => window.FRN && FRN.debug && FRN.debug.mode !== 'boot' && FRN.Game.renderer, null, { timeout: 15000 });
  return p;
}
const shot = (p, name, opt) => p.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opt || {}));
// freeze the loop and step the simulation + renderer by hand (deterministic frames)
const freeze = p => p.evaluate(() => FRN.debug.setSpeed(0));
const adv = (p, sec) => p.evaluate(s => {
  const G = FRN.Game, n = Math.max(1, Math.round(s * 60));
  for (let i = 0; i < n; i++) { G.step(1 / 60); G.renderer.update(1 / 60); }
}, sec);
const frameWait = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
// logical stage rect → CSS clip
async function clipOf(p, x, y, w, h) {
  const r = await p.evaluate(() => ({ s: FRN.Game.renderer.cssScale, ox: FRN.Game.renderer.ox, oy: FRN.Game.renderer.oy }));
  return { x: Math.max(0, (x + r.ox) * r.s), y: Math.max(0, (y + r.oy) * r.s), width: w * r.s, height: h * r.s };
}
async function grab(p, rect) { await frameWait(p); return p.screenshot({ clip: rect }); }

// contact sheet: frames (PNG buffers) in a grid with frame numbers, built in a blank page
async function sheet(name, frames, cols, labels, sc) {
  sc = sc || 1;
  const data = frames.map(b => 'data:image/png;base64,' + b.toString('base64'));
  const url = await tool.evaluate(async ({ data, cols, labels, sc }) => {
    const ims = await Promise.all(data.map(d => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = d; })));
    const w = Math.round(ims[0].width * sc), h = Math.round(ims[0].height * sc), rows = Math.ceil(ims.length / cols), pad = 6;
    const c = document.createElement('canvas'); c.width = cols * (w + pad) + pad; c.height = rows * (h + pad + 18) + pad;
    const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
    ims.forEach((im, i) => {
      const x = pad + (i % cols) * (w + pad), y = pad + Math.floor(i / cols) * (h + pad + 18);
      g.drawImage(im, x, y + 18, w, h); g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.fillText((labels && labels[i]) || ('#' + i), x + 2, y + 13);
    });
    return c.toDataURL('image/png');
  }, { data, cols, labels, sc });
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
  await p.waitForFunction(() => FRN.debug.mode === 'playing' && FRN.debug.world.phase === 'playing', null, { timeout: 20000 });
}
const TPL = { z: 0, vx: 0, vy: 0, vz: 0, prevZ: 0, state: 'ground', age: 1, life: 999, src: 'pop', rot: 0, prevRot: 0, rotV: 0, claim: null, bounces: 2, _gt: 5 };

async function forcePinch(p) {
  await p.evaluate(() => {
    const w = FRN.debug.world, T = w.juni;
    let c = w.soots[0];
    if (!c) { w._sootsLeft = Math.max(1, w._sootsLeft); w._spawnSoot(); c = w.soots[0]; }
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
  await p.evaluate(() => FRN.Game.pause()); await p.waitForTimeout(400);
  await shot(p, `scr_${view}_pause`);
  await p.evaluate(() => FRN.Game.resume()); await p.waitForTimeout(200);
  // Hoot meter: 3/5 feathers + combo badge, then Hoot helping (draining bar)
  await p.evaluate(() => { const w = FRN.debug.world; w.hoot.cooldown = 0; w.combo = 3; w.comboT = 30; });
  await p.waitForTimeout(250);
  await shot(p, `scr_${view}_hud_meter`);
  await p.evaluate(() => { const w = FRN.debug.world; if (w.hoot.state === 'off') w._hootEnter(); });
  await p.waitForTimeout(1500);
  await shot(p, `scr_${view}_hud_hoot`);
  await p.evaluate(() => { const w = FRN.debug.world; w.hearts = 1; w.invulnT = 0; FRN.debug.setBot(false); });
  await forcePinch(p);
  await p.waitForTimeout(500);
  await shot(p, `scr_${view}_nap`);
  await p.waitForFunction(() => FRN.debug.mode === 'over', null, { timeout: 15000 }).catch(() => {});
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
      await p.evaluate(s => { FRN.debug.gotoLevel(s); FRN.Game._setLevelVisuals(s, true); }, s);
      await p.waitForTimeout(6500);
      await shot(p, `zone_${view}_${s}_play`);
    }
    await p.context().close();
  }
  // page-turn sheet: finish chapter 1 by catching the last note, step through clear → turn → intro of chapter 2
  const p = await newPage('desk', 'mute=1&seed=4&autostart=1&diff=easy');
  await startPlaying(p); await freeze(p);
  await p.evaluate(TPL => { const w = FRN.debug.world, T = w.juni; w.soots.length = 0; w._sootsLeft = 0; T.x = T.prevX = 480; T.y = T.prevY = 470; w.got = w.goal - 1;
    w.notes.push(Object.assign({}, TPL, { id: 600, kind: 0, x: 482, y: 470, prevX: 482, prevY: 470, _bx: 482, _by: 470 })); }, TPL);
  const f = [], lb = [];
  for (let i = 0; i < 28; i++) {
    f.push(await grab(p, await clipOf(p, 0, 0, 960, 540)));
    lb.push('t=' + (i * 0.2).toFixed(1) + ' ' + await p.evaluate(() => FRN.debug.world.phase + ' k=' + FRN.Game.renderer.vis.k.toFixed(2)));
    await adv(p, 0.2);
  }
  await sheet('burst_page_turn', f, 4, lb);
  // a full-size frame right in the middle of the turn
  await p.evaluate(() => { FRN.debug.gotoLevel(2); FRN.Game._setLevelVisuals(2, true); });
  await adv(p, 1.0);
  await p.evaluate(() => { FRN.Game._setLevelVisuals(3, false); });
  for (let i = 0; i < 40; i++) { const k = await p.evaluate(() => FRN.Game.renderer.vis.k); if (k >= 0.45) break; await adv(p, 1 / 30); }
  await frameWait(p);
  await shot(p, 'page_turn_mid');
  await p.context().close();
}

// four notes + Hoot + Juni + soots + cocoa on each floor, plus colour-blind / greyscale versions
async function lineups() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2 }, 'mute=1&seed=4&autostart=1&diff=easy');
  await startPlaying(p);
  for (let s = 0; s < 4; s++) {
    await p.evaluate(s => { FRN.debug.gotoLevel(s); FRN.Game._setLevelVisuals(s, true); }, s);
    await adv(p, 1.6); await freeze(p);
    await p.evaluate(TPL => {
      const w = FRN.debug.world;
      w.phase = 'playing';
      w.notes.length = 0;
      [0, 1, 2, 3].forEach((k, i) => w.notes.push(Object.assign({}, TPL, { id: 900 + i, kind: k, x: 360 + i * 56, y: 470, prevX: 360 + i * 56, prevY: 470, _bx: 360 + i * 56, _by: 470 })));
      const T = w.juni; T.x = T.prevX = 280; T.y = T.prevY = 470; T.state = 'idle'; T.vx = T.vy = 0; T.bank = 0;
      w.soots.length = 0; w._sootsLeft = 2; w._spawnSoot(); const c = w.soots[0]; c.state = 'wander'; c.x = c.prevX = 620; c.y = c.prevY = 472; c.z = c.prevZ = 0; c.vx = c.vy = 0; c.squash = 0;
      w._spawnSoot(); const c2 = w.soots[1]; c2.state = 'dizzy'; c2.x = c2.prevX = 662; c2.y = c2.prevY = 430; c2.z = c2.prevZ = 0; c2.vx = c2.vy = 0; c2.squash = 0.6;
      w.cocoa = { x: 706, y: 480, z: 0, vz: 0, prevX: 706, prevY: 480, prevZ: 0, age: 1, life: 999 };
      w.hearts = 1;
      // Hoot hovering low over the right end of the lineup (frozen: state 'off' would hide her, so 'help' with no time passing)
      const H = w.hoot; Object.assign(H, { state: 'help', x: 560, y: 470, z: 26, prevX: 560, prevY: 470, prevZ: 26, vx: 0, vy: 0, vz: 0, face: -1, frame: 'fly1', left: 99, dur: 99, target: null });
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
  const clean = () => p.evaluate(() => { const w = FRN.debug.world; w.soots.length = 0; w._sootsLeft = 0; w.notes.length = 0; w.cocoa = null; w.maker.next = 999; w._cocoaT = 999; w._popTimer = 999;
    const H = w.hoot; H.state = 'off'; H.cooldown = 999; H.target = null; w._hootPending = false; w.invulnT = 0; w.combo = 0; w.comboT = 0; FRN.debug.clearTarget(); FRN.debug.setAxis(0, 0); });
  await clean();

  // 1. Juni trotting right (trot frames + bob + tail), then a hard turn back (bank + mirror)
  await p.evaluate(() => { const T = FRN.debug.world.juni; T.x = T.prevX = 300; T.y = T.prevY = 440; FRN.debug.setAxis(1, 0); });
  await adv(p, 0.6);
  let f = [], lab = [];
  for (let i = 0; i < 12; i++) { const r = await p.evaluate(() => { const T = FRN.debug.world.juni; return [T.x, T.y, T.state, T.z || 0, T.walk || 0]; }); f.push(await grab(p, await clipOf(p, r[0] - 60, r[1] - 100, 120, 115))); lab.push(r[2][0] + ' z' + r[3].toFixed(1) + ' w' + (r[4] % 1).toFixed(2)); await adv(p, 1 / 30); }
  await p.evaluate(() => FRN.debug.setAxis(-1, 0.6));
  for (let i = 0; i < 12; i++) { const r = await p.evaluate(() => { const T = FRN.debug.world.juni; return [T.x, T.y, T.bank || 0, T.face]; }); f.push(await grab(p, await clipOf(p, r[0] - 60, r[1] - 100, 120, 115))); lab.push('turn b' + r[2].toFixed(2) + ' f' + (+r[3]).toFixed(1)); await adv(p, 1 / 15); }
  await p.evaluate(() => FRN.debug.setAxis(0, 0));
  await adv(p, 0.6);
  for (let i = 0; i < 4; i++) { const r = await p.evaluate(() => { const T = FRN.debug.world.juni; return [T.x, T.y, T.state]; }); f.push(await grab(p, await clipOf(p, r[0] - 60, r[1] - 100, 120, 115))); lab.push('stop ' + r[2]); await adv(p, 0.25); }
  await sheet('burst_juni_trot', f, 7, lab);

  // 2. Grammo splash: notes leave the horn on light arcs, sway, bounce, settle (+ one pop note)
  await clean(); await adv(p, 0.5);
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 120; T.y = T.prevY = 490;
    w.notes.push(w._newNote('pop', 260, 420, 0, 330, 260, 420));
    w.maker.next = 0.001; });
  f = []; lab = [];
  for (let i = 0; i < 36; i++) { f.push(await grab(p, await clipOf(p, 160, 60, 640, 460))); lab.push('t=' + (i * 0.1).toFixed(1) + ' ' + await p.evaluate(() => FRN.debug.world.notes.map(c => c.state[0]).join(''))); await adv(p, 0.1); }
  await sheet('burst_splash', f, 6, lab, 0.5);

  // 2b. one maker note tracked: sway in the air → soft bounce → hover-bob (camera follows it)
  await clean(); await adv(p, 0.2);
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 100; T.y = T.prevY = 140; w._blowN = 1; w.maker.next = 0.001; });
  for (let i = 0; i < 200; i++) { const n = await p.evaluate(() => FRN.debug.world.notes.length); if (n) break; await adv(p, 1 / 30); }
  await p.evaluate(() => { const w = FRN.debug.world; w.notes.length = Math.min(1, w.notes.length); });
  f = []; lab = [];
  for (let i = 0; i < 60; i++) { const r = await p.evaluate(() => { const c = FRN.debug.world.notes[0]; return c ? [c.x, c.y, c.z, c.rot || 0, c.state] : null; });
    if (!r) break;
    f.push(await grab(p, await clipOf(p, r[0] - 50, r[1] - r[2] - 22 - 50, 100, 110))); lab.push(r[4][0] + ' z' + r[2].toFixed(0) + ' r' + r[3].toFixed(2)); await adv(p, 1 / 20); }
  await sheet('burst_note_sway', f, 12, lab);

  // 3. fade: a ground note in its last seconds (twinkle + shrink + sparkle bits)
  await clean();
  await p.evaluate(TPL => { const w = FRN.debug.world; const b = 2.6; w.notes.push(Object.assign({}, TPL, { id: 500, kind: 1, x: 400, y: 450, prevX: 400, prevY: 450, age: 10, life: 10 + b, _bx: 400, _by: 450 })); }, TPL);
  f = []; lab = [];
  for (let i = 0; i < 16; i++) { f.push(await grab(p, await clipOf(p, 340, 360, 120, 110))); lab.push('left ' + (2.6 - i * 0.2).toFixed(1) + ' n' + await p.evaluate(() => FRN.debug.world.notes.length)); await adv(p, 0.2); }
  await sheet('burst_fade', f, 8, lab);

  // 4. soot puff rolling + hops (chase towards a parked Juni far away)
  await clean();
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 860; T.y = T.prevY = 470; w._sootsLeft = 1; w._spawnSoot(); const c = w.soots[0]; c.state = 'chase'; c.stateT = 0; c.z = c.prevZ = 0; c.x = c.prevX = 200; c.y = c.prevY = 470; });
  await adv(p, 0.5);
  f = []; lab = [];
  for (let i = 0; i < 24; i++) { const r = await p.evaluate(() => { const c = FRN.debug.world.soots[0]; return [c.x, c.y, c.roll || 0, c.z || 0, c.state]; }); f.push(await grab(p, await clipOf(p, r[0] - 50, r[1] - 90, 100, 110))); lab.push('r' + r[2].toFixed(1) + ' z' + r[3].toFixed(0)); await adv(p, 0.06); }
  // force a hop: two soots collide head-on
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; w.soots.length = 0; w._sootsLeft = 2; T.x = T.prevX = 480; T.y = T.prevY = 120;
    w._spawnSoot(); w._spawnSoot(); const [a, b] = w.soots; a.state = b.state = 'wander'; a.z = b.z = a.prevZ = b.prevZ = 0;
    a.x = a.prevX = 330; a.y = a.prevY = 470; a.vx = 120; a.vy = 0; b.x = b.prevX = 420; b.y = b.prevY = 470; b.vx = -120; b.vy = 0; });
  for (let i = 0; i < 16; i++) { const r = await p.evaluate(() => FRN.debug.world.soots.map(c => (c.z || 0).toFixed(0) + '/' + (c.squash || 0).toFixed(1)).join(' ')); f.push(await grab(p, await clipOf(p, 325, 380, 100, 110))); lab.push(r); await adv(p, 0.05); }
  await sheet('burst_soot_roll', f, 8, lab);
  // dizzy soot close-up
  await p.evaluate(() => { const w = FRN.debug.world; w.soots.length = 1; const c = w.soots[0]; c.state = 'dizzy'; c.stateT = 0; c.x = c.prevX = 400; c.y = c.prevY = 470; c.vx = c.vy = 0; c.z = c.prevZ = 0; });
  f = []; lab = [];
  for (let i = 0; i < 8; i++) { f.push(await grab(p, await clipOf(p, 340, 380, 120, 110))); lab.push('dizzy ' + i); await adv(p, 0.08); }
  await sheet('burst_soot_dizzy', f, 8, lab);

  // 6. pinch: stars, Ouch!, heart pop, blink
  await clean();
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 480; T.y = T.prevY = 470; w.invulnT = 0; w.hearts = 3; w._sootsLeft = 1; w._spawnSoot(); const c = w.soots[0]; c.state = 'chase'; c.stateT = 0; c.z = 0; c.x = c.prevX = 504; c.y = c.prevY = 470; });
  f = []; lab = [];
  for (let i = 0; i < 18; i++) { f.push(await grab(p, await clipOf(p, 340, 300, 280, 220))); lab.push(await p.evaluate(() => { const w = FRN.debug.world, c = w.soots[0]; return w.phase + ' h' + w.hearts + ' inv' + w.invulnT.toFixed(1) + ' ' + (c ? c.state : '-') + ' ' + w.juni.state; })); await adv(p, 0.1); }
  await sheet('burst_pinch', f, 6, lab);
  // pinch near the top of the arena (popup placement)
  await clean();
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 200; T.y = T.prevY = 110; w.invulnT = 0; w.hearts = 3; w._sootsLeft = 1; w._spawnSoot(); const c = w.soots[0]; c.state = 'chase'; c.stateT = 0; c.z = 0; c.x = c.prevX = 224; c.y = c.prevY = 112; });
  f = [];
  for (let i = 0; i < 8; i++) { f.push(await grab(p, await clipOf(p, 0, 0, 480, 260))); await adv(p, 0.12); }
  await sheet('burst_pinch_top', f, 4);

  // 7. catch: "+N" placement relative to Juni's face
  await clean();
  await p.evaluate(TPL => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 360; T.y = T.prevY = 460; T.vx = T.vy = 0;
    w.notes.push(Object.assign({}, TPL, { id: 801, kind: 1, x: 430, y: 460, prevX: 430, prevY: 460, _bx: 430, _by: 460 }));
    w.notes.push(Object.assign({}, TPL, { id: 802, kind: 2, x: 500, y: 460, prevX: 500, prevY: 460, _bx: 500, _by: 460 }));
    FRN.debug.setAxis(1, 0); }, TPL);
  f = [];
  for (let i = 0; i < 16; i++) { f.push(await grab(p, await clipOf(p, 300, 300, 300, 200))); await adv(p, 0.07); }
  await p.evaluate(() => FRN.debug.setAxis(0, 0));
  await sheet('burst_catch', f, 8);

  // 8. cocoa: appears, Juni grabs it (heart refill)
  await clean();
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 360; T.y = T.prevY = 460; T.vx = T.vy = 0; w.hearts = 2; w._cocoaT = 0.001; });
  await adv(p, 0.05);
  const mel = await p.evaluate(() => { const m = FRN.debug.world.cocoa; if (m) { m.x = m.prevX = 450; m.y = m.prevY = 460; } return !!m; });
  f = [];
  for (let i = 0; i < 6; i++) { f.push(await grab(p, await clipOf(p, 300, 320, 300, 200))); await adv(p, 0.12); }
  if (mel) await p.evaluate(() => FRN.debug.setAxis(1, 0));
  for (let i = 0; i < 10; i++) { f.push(await grab(p, await clipOf(p, 300, 320, 300, 200))); await adv(p, 0.08); }
  await p.evaluate(() => FRN.debug.setAxis(0, 0));
  await sheet('burst_cocoa', f, 8);

  // 9. Grammo rumble + splash close-up
  await clean(); await adv(p, 1);
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 160; T.y = T.prevY = 480; w.maker.next = 0.001; });
  f = []; lab = [];
  for (let i = 0; i < 12; i++) { f.push(await grab(p, await clipOf(p, 340, 80, 280, 280))); lab.push('t=' + (i * 0.12).toFixed(2)); await adv(p, 0.12); }
  await sheet('burst_burble', f, 6, lab);

  // 10. game-over nap
  await clean(); await adv(p, 1.5);
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 480; T.y = T.prevY = 470; w.hearts = 1; w.invulnT = 0; w._sootsLeft = 1; w._spawnSoot(); const c = w.soots[0]; c.state = 'chase'; c.z = 0; c.x = c.prevX = 500; c.y = c.prevY = 470; });
  f = [];
  for (let i = 0; i < 12; i++) { f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); await adv(p, 0.2); }
  await sheet('burst_nap', f, 4);
  await p.context().close();
}

// Hoot the owl: enter → pick far notes → swoop → catch → leave (DPR 1 page: full-stage frames stay small)
async function hoot() {
  const p = await newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 }, 'mute=1&seed=4&autostart=1&diff=normal');
  await startPlaying(p); await freeze(p);
  await p.evaluate(() => { const w = FRN.debug.world; w.soots.length = 0; w._sootsLeft = 0; w.notes.length = 0; w.cocoa = null; w.maker.next = 999; w._cocoaT = 999; w._popTimer = 999; });
  // 5. Hoot: enters from the top, picks far notes, swoops, catches (full stage, half size) + a tracked close-up
  await p.evaluate(TPL => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 160; T.y = T.prevY = 470; T.vx = T.vy = 0;
    [[700, 440, 0], [820, 300, 1], [640, 180, 2], [760, 480, 3], [300, 160, 1]].forEach(([x, y, k], i) => w.notes.push(Object.assign({}, TPL, { id: 410 + i, kind: k, x, y, prevX: x, prevY: y, _bx: x, _by: y })));
    w.hoot.cooldown = 0; w._hootEnter(); }, TPL);
  f = []; lab = []; const fc = [], lc = [];
  for (let i = 0; i < 40; i++) {
    const r = await p.evaluate(() => { const w = FRN.debug.world, H = w.hoot; return [H.x, H.y, H.z, H.state, H.frame, w.notes.length, H.target, (H.face || 0)]; });
    f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push(i * 0.15 + 's ' + r[3] + ' ' + r[4] + ' z' + r[2].toFixed(0) + ' n' + r[5]);
    if (r[3] !== 'off') { fc.push(await grab(p, await clipOf(p, r[0] - 50, r[1] - r[2] - 32 - 55, 100, 110))); lc.push(r[3][0] + ' ' + r[4] + ' z' + r[2].toFixed(0) + ' f' + r[7].toFixed(1)); }
    if (i === 6) await shot(p, 'hoot_enter_full');
    if (r[4] === 'catch' && !(await p.evaluate(() => window.__caught))) { await p.evaluate(() => { window.__caught = 1; }); await shot(p, 'hoot_catch_full'); }
    await adv(p, 0.15);
  }
  await sheet('burst_hoot', f, 5, lab, 0.5);
  await sheet('burst_hoot_close', fc, 12, lc);
  await shot(p, 'burst_hoot_hud', { clip: await clipOf(p, 0, 0, 480, 120) });
  // Hoot leaving
  await p.evaluate(() => { const w = FRN.debug.world; if (w.hoot.state === 'help') w.hoot.left = 0.05; });
  f = []; lab = [];
  for (let i = 0; i < 10; i++) { f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push('leave ' + await p.evaluate(() => FRN.debug.world.hoot.state)); await adv(p, 0.15); }
  await sheet('burst_hoot_leave', f, 5, lab, 0.5);
  await shot(p, 'burst_hoot_rest_hud', { clip: await clipOf(p, 0, 0, 480, 120) });

  await p.context().close();
}

// the night chapter close-up (readability) + y-sort near Grammo; overlays vs. Juni at the top
async function overlap() {
  const p = await newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 }, 'mute=1&seed=4&autostart=1&diff=easy');
  await p.waitForFunction(() => FRN.debug.world && FRN.debug.world.phase === 'intro');
  await freeze(p);
  const f = [], lab = [];
  for (const [x, y, l] of [[480, 470, 'spawn+ribbon'], [480, 140, 'top under ribbon'], [120, 100, 'top-left under score'], [140, 130, 'under Hoot meter'], [780, 100, 'top-right under hearts'], [480, 225, 'behind Grammo'], [480, 400, 'front of Grammo']]) {
    await p.evaluate(([x, y]) => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = x; T.y = T.prevY = y; T.vx = T.vy = 0; w.combo = 3; w.comboT = 30; }, [x, y]);
    await adv(p, 0.02);
    f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push(l);
  }
  // Hoot arrives (ribbon) while Juni is near the top centre: the ribbon must move away / ghost
  await p.evaluate(() => { const w = FRN.debug.world; w.phase = 'playing'; const T = w.juni; T.x = T.prevX = 480; T.y = T.prevY = 150; w.hoot.cooldown = 0; w._hootEnter(); });
  await p.evaluate(() => FRN.Game.handleEvents(FRN.debug.world.drainEvents()));
  await adv(p, 0.3); f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push('hootIn ribbon, Juni top');
  await p.evaluate(() => { const w = FRN.debug.world, T = w.juni; T.x = T.prevX = 480; T.y = T.prevY = 470; w.hoot.state = 'off'; w.hoot.cooldown = 0; w._hootEnter(); });
  await adv(p, 0.3); f.push(await grab(p, await clipOf(p, 0, 0, 960, 540))); lab.push('hootIn ribbon, Juni bottom');
  await sheet('overlap', f, 3, lab);
  await p.context().close();
}

// safe-area (simulated iPhone notch insets), portrait letterbox, iPad portrait
async function deviceEdges() {
  let p = await newPage('iphone', 'mute=1&seed=7&autostart=1&bot=1');
  await startPlaying(p); await p.waitForTimeout(2500);
  await shot(p, 'edge_iphone_noinset');
  await p.addStyleTag({ content: '#safeProbe{padding:0 47px 21px 47px !important}#hud{right:53px !important;top:6px !important}.screen{padding:0 47px 21px 47px !important}' });
  await p.evaluate(() => FRN.Game.relayout()); await p.waitForTimeout(600);
  await shot(p, 'edge_iphone_inset47');
  await p.evaluate(() => { FRN.debug.setBot(false); FRN.Game.pause(); }); await p.waitForTimeout(300);
  await shot(p, 'edge_iphone_inset47_pause');
  await p.context().close();
  p = await newPage('portrait', 'mute=1&seed=7&autostart=1&bot=1');
  await p.waitForTimeout(4000);
  await shot(p, 'edge_portrait_play');
  await p.context().close();
  p = await newPage('ipad', 'mute=1&seed=7&autostart=1&bot=1');
  await p.waitForTimeout(3500);
  await shot(p, 'edge_ipad_portrait_play');
  await p.context().close();
}

// custom pictures: a photo-like JPEG (hero + floor) and a transparent PNG star (note)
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
    const hero = mk(500, 500, (g) => {   // a transparent kid's drawing of a cat
      g.lineWidth = 14; g.strokeStyle = '#3a2a6a'; g.fillStyle = '#9b7be0';
      g.beginPath(); g.moveTo(120, 200); g.lineTo(150, 60); g.lineTo(230, 150); g.lineTo(290, 150); g.lineTo(350, 60); g.lineTo(380, 200); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(250, 290, 150, 140, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#fff'; [[195, 270], [305, 270]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 30, 0, 7); g.fill(); g.stroke(); });
      g.fillStyle = '#222'; [[200, 275], [300, 275]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 12, 0, 7); g.fill(); });
      g.fillStyle = '#ff8fb1'; g.beginPath(); g.arc(250, 330, 16, 0, 7); g.fill();
    }, 'image/png');
    const brick = mk(800, 600, (g, w, h) => {   // a bright brick-wall photo (PNG, opaque)
      g.fillStyle = '#c9583a'; g.fillRect(0, 0, w, h); g.strokeStyle = '#e8dccc'; g.lineWidth = 6;
      for (let y = 0; y < h; y += 50) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); for (let x = (y / 50) % 2 ? 50 : 0; x < w; x += 100) { g.beginPath(); g.moveTo(x, y); g.lineTo(x, y + 50); g.stroke(); } }
    }, 'image/png');
    return { photo, sticker, hero, brick };
  });
  const jp = path.join(OUT, 'custom_photo.jpg'), pn = path.join(OUT, 'custom_sticker.png');
  fs.writeFileSync(jp, Buffer.from(imgs.photo.split(',')[1], 'base64'));
  fs.writeFileSync(pn, Buffer.from(imgs.sticker.split(',')[1], 'base64'));
  const hp = path.join(OUT, 'custom_hero.png'), bp = path.join(OUT, 'custom_ground.png');
  fs.writeFileSync(hp, Buffer.from(imgs.hero.split(',')[1], 'base64'));
  fs.writeFileSync(bp, Buffer.from(imgs.brick.split(',')[1], 'base64'));
  const PHOTO = process.env.PHOTO === '1';
  const p = await newPage('desk', 'mute=1&seed=7');
  await p.waitForTimeout(1200);
  await p.click('#btnCustomize'); await p.waitForTimeout(400);
  const n = await p.locator('#slotGrid .slot').count(); log('custom slots: ' + n);
  for (const [i, file] of (PHOTO ? [[0, jp], [1, pn], [2, jp]] : [[0, hp], [1, pn], [2, bp]])) {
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
  await p.evaluate(() => FRN.debug.setBot(true, 0.9)); await p.waitForTimeout(4000);
  await shot(p, 'custom_play');
  await p.evaluate(() => { const w = FRN.debug.world; w.hoot.cooldown = 0; if (w.hoot.state === 'off') w._hootEnter(); });
  await p.evaluate(() => { FRN.debug.gotoLevel(3); FRN.Game._setLevelVisuals(3, true); }); await p.waitForTimeout(4000);
  await shot(p, 'custom_play_winter');
  await p.evaluate(() => { const w = FRN.debug.world; w.hearts = 1; w.invulnT = 0; FRN.debug.setBot(false); });
  await forcePinch(p);
  await p.waitForFunction(() => FRN.debug.mode === 'over', null, { timeout: 15000 }).catch(() => {});
  await p.waitForTimeout(700);
  await shot(p, 'custom_over');
  await p.context().close();
}

server.listen(0, async () => {
  base = 'http://127.0.0.1:' + server.address().port + '/';
  browser = await chromium.launch();
  tool = await (await browser.newContext()).newPage();
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const jobs = { screens: async () => { for (const v of ['desk', 'iphone', 'ipad', 'portrait', 'ipadland']) await screens(v); }, zones, lineups, bursts, hoot, overlap, deviceEdges, customPictures };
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
