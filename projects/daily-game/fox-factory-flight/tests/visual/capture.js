// Visual QA capture for Rusty's Acorn Works.
// Every screen at 3 sizes, every chapter mid-play, the wind warn phase + each gust direction, the page turn,
// frame-exact motion contact sheets (the loop is frozen with setSpeed(0) and Game.step(1/120) is run by hand),
// custom pictures (generated fox photo, acorn png, wall photo) and colour-blind simulations.
// Output: tests/out/visual/*.png.   Run: NODE_PATH=/opt/npm-tools/node_modules node tests/visual/capture.js
// ONLY=screens,chapters,wind,page,motion,custom  limits the run. Never runs `playwright install`.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const BASE = '?mute=1&adaptive=0&seed=7';
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));

const SIZES = {
  desk: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipadP: { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const PHONE_UP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };

async function open(b, size, q, opts) {
  const ctx = await b.newContext(opts || SIZES[size]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(size + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(size + ' console: ' + m.text()); });
  await p.goto(GAME + BASE + (q || ''));
  await p.waitForFunction(() => window.RAW && RAW.debug && RAW.debug.mode !== 'boot' && RAW.debug.world, null, { timeout: 20000 });
  await sleep(700);
  p._ctx = ctx;
  return p;
}
const close = p => p._ctx.close();
const shot = (p, name, opt) => p.screenshot({ path: OUT + '/' + name + '.png', ...(opt || {}) });

async function freeze(p) { await p.evaluate(() => RAW.debug.setSpeed(0)); await sleep(60); }
async function adv(p, ms) {
  await p.evaluate(ms => {
    const G = RAW.Game, n = Math.round(ms / (1000 / 120));
    for (let i = 0; i < n; i++) G.step(1 / 120);
    G.renderer.update(ms / 1000);
  }, ms);
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}
async function foxClip(p, w, h, dx, dy) {
  return p.evaluate(([w, h, dx, dy]) => {
    const R = RAW.Game.renderer, f = RAW.debug.world.fox, s = R.cssScale;
    let x = (f.x + dx - w / 2 + R.ox) * s, y = (f.y + dy - h / 2 + R.oy) * s;
    x = Math.max(0, x); y = Math.max(0, y);
    return { x, y, width: Math.min(w * s, innerWidth - x), height: Math.min(h * s, innerHeight - y) };
  }, [w, h, dx || 0, dy || 0]);
}
// logical stage rect → css clip
async function stageClip(p, x, y, w, h) {
  return p.evaluate(([x, y, w, h]) => { const R = RAW.Game.renderer, s = R.cssScale;
    const X = Math.max(0, (x + R.ox) * s), Y = Math.max(0, (y + R.oy) * s);
    return { x: X, y: Y, width: Math.min(w * s, innerWidth - X), height: Math.min(h * s, innerHeight - Y) }; }, [x, y, w, h]);
}

let tool;
async function sheet(name, bufs, labels, cols) {
  cols = cols || Math.min(bufs.length, 4);
  const imgs = bufs.map((b, i) => `<figure><img src="data:image/png;base64,${b.toString('base64')}"><figcaption>${labels ? labels[i] : i}</figcaption></figure>`).join('');
  await tool.setContent(`<style>body{margin:0;background:#222;font:14px sans-serif;color:#eee}
    .g{display:grid;grid-template-columns:repeat(${cols},auto);gap:6px;padding:6px;width:max-content}
    figure{margin:0}img{display:block;max-width:${cols > 3 ? 420 : 560}px}figcaption{padding:2px 4px}</style><div class="g">${imgs}</div>`);
  await tool.waitForFunction(() => [...document.images].every(i => i.complete));
  await (await tool.$('.g')).screenshot({ path: OUT + '/' + name + '.png' });
}
const CB = {
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998]
};
async function cbSim(buf, kind, name) {
  const out = await tool.evaluate(async ([b64, M]) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height;
    const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height), a = d.data;
    const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const srgb = v => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
    const T = new Float32Array(256); for (let i = 0; i < 256; i++) T[i] = lin(i);
    for (let i = 0; i < a.length; i += 4) {
      const r = T[a[i]], gg = T[a[i + 1]], bb = T[a[i + 2]];
      a[i] = srgb(M[0] * r + M[1] * gg + M[2] * bb); a[i + 1] = srgb(M[3] * r + M[4] * gg + M[5] * bb); a[i + 2] = srgb(M[6] * r + M[7] * gg + M[8] * bb);
    }
    g.putImageData(d, 0, 0); return c.toDataURL('image/png').split(',')[1];
  }, [buf.toString('base64'), CB[kind]]);
  fs.writeFileSync(OUT + '/' + name + '.png', Buffer.from(out, 'base64'));
}

const bot = (p, s) => p.evaluate(s => RAW.debug.setBot(true, s), s == null ? 1 : s);
const goZone = (p, z, lt) => p.evaluate(([z, lt]) => { RAW.debug.gotoLevel(z); RAW.debug.world.levelT = lt; }, [z, lt]);
async function startPlay(b, size, q) {
  const p = await open(b, size, '&autostart=1&diff=easy' + (q || ''));
  await p.evaluate(() => RAW.debug.world.flap()); await bot(p, 1); await sleep(3000);
  return p;
}
// force the next gust to `dir`: start a warning now, override its direction; returns after `warnMs` into the warning
async function forceWarn(p, dir) {
  await p.evaluate(dir => {
    const w = RAW.debug.world, wd = w.wind;
    if (wd.phase !== 'calm') { wd.phase = 'calm'; wd.k = 0; wd.sx = 0; wd.sy = 0; }
    wd.nextT = w.cfg.gustWarn + 0.001; wd.last = '';
    RAW.Game.step(1 / 120);
    wd.dir = wd.last = dir;
    if (RAW.Game.renderer.gustWarn) RAW.Game.renderer.gustWarn.dir = dir;
  }, dir);
}

const ONLY = process.env.ONLY || '';
const run = k => !ONLY || ONLY.split(',').includes(k);
(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  tool = await (await b.newContext({ viewport: { width: 1800, height: 1200 } })).newPage();

  // ---------------------------------------------------------------- 1. screens × sizes
  if (run('screens')) for (const size of Object.keys(SIZES)) {
    let p = await open(b, size);
    await sleep(3000); await shot(p, `scr_${size}_title`);
    for (const [id, nm] of [['scrHow', 'how'], ['scrSettings', 'settings'], ['scrCustom', 'custom']]) {
      await p.evaluate(id => RAW.UI.open(id, 'scrTitle'), id); await sleep(500); await shot(p, `scr_${size}_${nm}`);
      await p.evaluate(() => RAW.UI.show('scrTitle'));
    }
    await close(p);
    p = await open(b, size, '&autostart=1&diff=easy');
    await sleep(800); await shot(p, `scr_${size}_ready`);
    await p.evaluate(() => RAW.debug.world.flap()); await bot(p, 1);
    await sleep(4500); await shot(p, `scr_${size}_play`);
    await p.evaluate(() => RAW.Game.pause()); await sleep(400); await shot(p, `scr_${size}_pause`);
    await p.evaluate(() => RAW.Game.resume());
    await p.evaluate(() => { RAW.debug.setBot(false); const w = RAW.debug.world; w.batteries = 1; w.fox.hurtT = 0; w.fox.y = 455; w.fox.vy = 400; });
    await p.waitForFunction(() => RAW.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push(size + ': no game over'));
    await sleep(900); await shot(p, `scr_${size}_over`);
    await close(p);
  }
  if (run('screens')) {
    const p = await open(b, 'phoneUp', '&autostart=1', PHONE_UP);
    await sleep(800); await shot(p, 'scr_phoneUp_rotate');
    const has = await p.evaluate(() => !document.getElementById('rotate').classList.contains('hidden'));
    if (!has) errs.push('rotate card not shown on an upright phone');
    else { await p.click('#btnRotateOk'); await sleep(700); await shot(p, 'scr_phoneUp_upright_ready'); }
    await close(p);
  }

  // ---------------------------------------------------------------- 2. chapters mid-play
  if (run('chapters')) for (const size of Object.keys(SIZES)) {
    const p = await startPlay(b, size);
    for (const [z, lt] of [[0, 25], [1, 25], [2, 25], [3, 15], [3, 40]]) {
      await goZone(p, z, lt); await sleep(3000);
      const buf = await shot(p, `ch${z}_${size}_t${lt}`);
      if (size === 'desk') { await cbSim(buf, 'deutan', `cb_deutan_ch${z}_t${lt}`); await cbSim(buf, 'protan', `cb_protan_ch${z}_t${lt}`); }
    }
    await close(p);
  }

  // ---------------------------------------------------------------- 3. wind: warn + each gust direction
  if (run('wind')) for (const size of ['desk', 'phone']) {
    const p = await startPlay(b, size);
    await goZone(p, 2, 8); await sleep(2800);
    await freeze(p);
    for (const dir of ['up', 'down', 'back', 'fwd']) {
      await p.evaluate(() => { const w = RAW.debug.world; w.levelT = 8; w.batteries = w.maxBatteries; w.fox.y = 270; w.fox.vy = 0; w.obstacles.length = 0; });
      await forceWarn(p, dir);
      await adv(p, 400);
      const wb = []; const wl = [];
      for (let i = 0; i < 4; i++) { await adv(p, i ? 90 : 0); wb.push(await p.screenshot()); wl.push('warn ' + (await p.evaluate(() => RAW.debug.world.wind.phase + ' ' + RAW.debug.world.wind.dir))); }
      if (dir === 'up') { fs.writeFileSync(OUT + `/wind_${size}_warn_on.png`, wb[0]); fs.writeFileSync(OUT + `/wind_${size}_warn_off.png`, wb[1]); await sheet(`wind_${size}_warn`, wb, wl, 2); if (size === 'desk') { await cbSim(wb[0], 'deutan', 'cb_deutan_warn'); await cbSim(wb[0], 'protan', 'cb_protan_warn'); } }
      await adv(p, 1500);   // into the gust
      let st = await p.evaluate(() => { const wd = RAW.debug.world.wind; return wd.phase + ' ' + wd.dir; });
      for (let i = 0; i < 20 && !/gust/.test(st); i++) { await adv(p, 100); st = await p.evaluate(() => { const wd = RAW.debug.world.wind; return wd.phase + ' ' + wd.dir; }); }
      await adv(p, 1200);   // near full strength
      st = await p.evaluate(() => { const wd = RAW.debug.world.wind; return wd.phase + ' ' + wd.dir + ' k=' + wd.k.toFixed(2); });
      const buf = await p.screenshot(); fs.writeFileSync(OUT + `/wind_${size}_gust_${dir}.png`, buf);
      if (size === 'desk' && dir === 'back') { await cbSim(buf, 'deutan', 'cb_deutan_gust'); await cbSim(buf, 'protan', 'cb_protan_gust'); }
      console.log(size, dir, st);
      await p.evaluate(() => { const wd = RAW.debug.world.wind; wd.phase = 'calm'; wd.dir = ''; wd.k = 0; wd.sx = 0; wd.sy = 0; wd.nextT = 1e9; RAW.Game.renderer.gustWarn = null; RAW.debug.weather.calm(); });
      await adv(p, 600);
    }
    // a gust in the dark dock
    await p.evaluate(() => RAW.debug.setSpeed(1)); await goZone(p, 3, 30); await sleep(2600); await freeze(p);
    await p.evaluate(() => { const w = RAW.debug.world; w.levelT = 30; w.fox.y = 270; w.fox.vy = 0; });
    await forceWarn(p, 'down'); await adv(p, 300); await shot(p, `wind_${size}_dock_warn`);
    await adv(p, 2600); await shot(p, `wind_${size}_dock_gust_down`);
    await close(p);
  }

  // ---------------------------------------------------------------- 4. page turn between chapters
  if (run('page')) for (const size of ['desk', 'ipadP']) {
    const p = await startPlay(b, size);
    for (const [from, to] of [[0, 1], [2, 3]]) {
      await goZone(p, from, 20); await sleep(2600); await freeze(p);
      await p.evaluate(to => RAW.debug.gotoLevel(to), to);
      const bufs = [], lab = [];
      for (const ms of [200, 350, 350, 350]) { await adv(p, ms); bufs.push(await p.screenshot()); lab.push(Math.round(1000 * (bufs.length === 1 ? 0.2 : 0.2 + 0.35 * (bufs.length - 1))) + ' ms'); }
      fs.writeFileSync(OUT + `/page_${size}_${from}to${to}_mid.png`, bufs[1]);
      await sheet(`page_${size}_${from}to${to}`, bufs, lab, 2);
      await p.evaluate(() => RAW.debug.setSpeed(1));
    }
    await close(p);
  }

  // ---------------------------------------------------------------- 5. motion sheets (desk, frame-exact)
  if (run('motion')) {
    const p = await startPlay(b, 'desk');
    // a) flap
    await p.evaluate(() => { RAW.debug.setBot(false); const w = RAW.debug.world; w.obstacles.length = 0; w.fox.y = 280; w.fox.vy = 120; });
    await freeze(p); await adv(p, 300);
    let bufs = [], lab = [];
    await p.evaluate(() => RAW.debug.world.flap());
    for (let i = 0; i < 10; i++) { await adv(p, i ? 50 : 0); bufs.push(await p.screenshot({ clip: await foxClip(p, 240, 260, 10, -20) })); lab.push(i * 50 + ' ms'); }
    await sheet('motion_flap', bufs, lab, 5);
    // b) acorn pickup (+N: three acorns in a row)
    await p.evaluate(() => { const w = RAW.debug.world, f = w.fox; f.y = 280; f.vy = 0; w.acorns.length = 0;
      w.addAcorn(f.x + 40, f.y, 'round'); w.addAcorn(f.x + 90, f.y, 'long'); w.addAcorn(f.x + 140, f.y, 'twin'); });
    bufs = []; lab = [];
    for (let i = 0; i < 12; i++) { await adv(p, i ? 80 : 0); await p.evaluate(() => { const f = RAW.debug.world.fox; f.y = 280; f.vy = 0; }); bufs.push(await p.screenshot({ clip: await foxClip(p, 560, 440, 120, -110) })); lab.push(i * 80 + ' ms'); }
    await sheet('motion_acorn', bufs, lab, 4);
    // c) bump a hanger: Bonk!
    await adv(p, 1500);
    await p.evaluate(() => { const w = RAW.debug.world, f = w.fox; f.hurtT = 0; f.y = 200; f.vy = 0; w.obstacles.length = 0; w.batteries = w.maxBatteries;
      w.spawn('hang', { x: f.x + 70, sprite: 'claw', len: 20, ang: 0 }); });
    bufs = []; lab = [];
    for (let i = 0; i < 12; i++) { await adv(p, i ? 60 : 0); bufs.push(await p.screenshot({ clip: await stageClip(p, 60, 0, 600, 420) })); lab.push(i * 60 + ' ms'); }
    await sheet('motion_bump', bufs, lab, 4);
    // d) conveyor: Boing!
    await adv(p, 2600);
    await p.evaluate(() => { const w = RAW.debug.world, f = w.fox; w.obstacles.length = 0; w.batteries = w.maxBatteries; f.hurtT = 0; f.y = 430; f.vy = 380; });
    bufs = []; lab = [];
    for (let i = 0; i < 12; i++) { await adv(p, 60); bufs.push(await p.screenshot({ clip: await stageClip(p, 60, 180, 600, 360) })); lab.push((i + 1) * 60 + ' ms'); }
    await sheet('motion_conveyor', bufs, lab, 4);
    // e) power-down nap
    await adv(p, 2600);
    await p.evaluate(() => { const w = RAW.debug.world, f = w.fox; w.obstacles.length = 0; w.batteries = 1; f.hurtT = 0; f.y = 430; f.vy = 380; });
    bufs = []; lab = [];
    for (let i = 0; i < 12; i++) { await adv(p, 150); bufs.push(await p.screenshot()); lab.push((i + 1) * 150 + ' ms ' + (await p.evaluate(() => RAW.debug.world.phase + '/' + RAW.debug.mode))); }
    await sheet('motion_nap', bufs, lab, 4);
    await p.evaluate(() => RAW.debug.setSpeed(1)); await sleep(1500); await shot(p, 'motion_nap_over');
    await close(p);
  }
  if (run('motion') || run('vent')) {
    const p = await startPlay(b, 'desk');
    await goZone(p, 1, 6); await sleep(2600); await freeze(p);
    await p.evaluate(() => { const w = RAW.debug.world, f = w.fox; RAW.debug.setBot(false); w.obstacles.length = 0; w.batteries = w.maxBatteries;
      w.spawn('vent', { x: f.x + 220 }); f.y = 330; f.vy = 0; w.wind.nextT = 1e9; });
    const bufs = [], lab = [];
    for (let i = 0; i < 12; i++) {
      await adv(p, 100);
      await p.evaluate(() => { const f = RAW.debug.world.fox; if (f.y > 380) { f.vy = -200; } });
      bufs.push(await p.screenshot({ clip: await stageClip(p, 100, 60, 640, 480) })); lab.push((i + 1) * 100 + ' ms y=' + (await p.evaluate(() => Math.round(RAW.debug.world.fox.y))));
    }
    await sheet('motion_vent', bufs, lab, 4);
    await close(p);
  }

  // ---------------------------------------------------------------- 6. custom pictures
  if (run('custom')) {
    const p = await open(b, 'desk');
    const pics = await p.evaluate(() => {
      const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c.toDataURL('image/png').split(',')[1]; };
      const noise = (g, w, h, a) => { const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * a; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0); };
      const fox = mk(640, 480, (g, w, h) => {   // opaque "photo" of a fox on grass
        let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#a7cbe6'); gr.addColorStop(0.55, '#cfe0b8'); gr.addColorStop(1, '#5d8a3f'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#d8661f'; g.beginPath(); g.ellipse(320, 300, 160, 130, 0, 0, 7); g.fill();
        g.beginPath(); g.moveTo(190, 230); g.lineTo(200, 90); g.lineTo(280, 190); g.fill(); g.beginPath(); g.moveTo(450, 230); g.lineTo(440, 90); g.lineTo(360, 190); g.fill();
        g.fillStyle = '#fbeedd'; g.beginPath(); g.ellipse(320, 360, 90, 60, 0, 0, 7); g.fill();
        g.fillStyle = '#1b1310'; [[265, 270], [375, 270]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 14, 0, 7); g.fill(); });
        g.beginPath(); g.ellipse(320, 330, 20, 14, 0, 0, 7); g.fill();
        noise(g, w, h, 26);
      });
      const acorn = mk(300, 300, (g) => {   // transparent png acorn
        g.lineWidth = 10; g.strokeStyle = '#5a3416'; g.fillStyle = '#b4713a';
        g.beginPath(); g.ellipse(150, 175, 80, 95, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#6e4a26'; g.beginPath(); g.ellipse(150, 105, 100, 50, 0, Math.PI, 0); g.lineTo(250, 115); g.lineTo(50, 115); g.closePath(); g.fill(); g.stroke();
        g.fillStyle = '#5a3416'; g.fillRect(142, 30, 16, 40);
      });
      const wall = mk(1600, 900, (g, w, h) => {   // busy living-room photo
        for (let x = 0; x < w; x += 80) { g.fillStyle = (x / 80) % 2 ? '#c96f5a' : '#e9b9a4'; g.fillRect(x, 0, 80, h); }
        g.fillStyle = '#4c6a8a'; g.fillRect(500, 150, 600, 380); g.fillStyle = '#fff'; g.fillRect(790, 150, 20, 380); g.fillRect(500, 330, 600, 20);
        g.fillStyle = '#3d2a1c'; g.fillRect(0, 700, w, 200);
        for (let i = 0; i < 6; i++) { g.fillStyle = ['#2b5', '#e44', '#36c', '#fb0', '#a3c', '#0aa'][i]; g.fillRect(80 + i * 250, 600, 120, 100); }
        noise(g, w, h, 18);
      });
      return { fox, acorn, wall };
    });
    for (const k of Object.keys(pics)) fs.writeFileSync(OUT + '/in_' + k + '.png', Buffer.from(pics[k], 'base64'));
    await p.evaluate(() => RAW.UI.open('scrCustom', 'scrTitle')); await sleep(400);
    await shot(p, 'custom_screen_default');
    const choose = async (idx, file) => {
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#slotGrid .slot').nth(idx).locator('[data-act=pick]').click()]);
      await fc.setFiles(OUT + '/' + file);
      await p.waitForFunction(i => RAW.Assets.hasCustom(RAW.Assets.SLOTS[i].id), idx, { timeout: 8000 }).catch(() => errs.push('custom slot ' + idx + ' not applied'));
      await sleep(500);
    };
    await choose(0, 'in_fox.png'); await choose(1, 'in_acorn.png'); await choose(2, 'in_wall.png');
    await shot(p, 'custom_screen_3pics');
    await p.locator('#scrCustom .btn-back').click(); await sleep(300);
    await p.evaluate(() => RAW.Game.startGame()); await sleep(700); await shot(p, 'custom_ready');
    await p.evaluate(() => RAW.debug.world.flap()); await bot(p, 1); await sleep(4500); await shot(p, 'custom_play_ch0');
    for (const [z, lt] of [[1, 20], [2, 20], [3, 40]]) { await goZone(p, z, lt); await sleep(3000); await shot(p, 'custom_play_ch' + z); }
    await close(p);
    const q = await open(b, 'phone', '&autostart=1&diff=easy');
    // custom pictures persist in storage only per context; set them again via the API
    await q.evaluate(async pics => {
      const toFile = (b64, n) => { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new File([a], n, { type: 'image/png' }); };
      await RAW.Assets.setCustom('fox', toFile(pics.fox, 'fox.png')); await RAW.Assets.setCustom('acorn', toFile(pics.acorn, 'a.png')); await RAW.Assets.setCustom('wall', toFile(pics.wall, 'w.png'));
      RAW.Game.picturesChanged();
    }, pics);
    await q.evaluate(() => RAW.debug.world.flap()); await bot(q, 1); await sleep(4000); await shot(q, 'custom_phone_play');
    await close(q);
  }

  await b.close();
  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no page errors');
  console.log('wrote', fs.readdirSync(OUT).length, 'files to', OUT);
})().catch(e => { console.error(e); process.exit(1); });
