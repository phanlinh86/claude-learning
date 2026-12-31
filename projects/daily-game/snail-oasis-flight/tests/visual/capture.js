// Visual QA capture for Nutmeg's Oasis Orbit (jetpack snail, 4 desert planets, combo crown).
// Every screen at 3 sizes, every planet mid-play, the planet warp + banner, the leafy crown ×1…×5 (close-up contact
// sheet + HUD meter), a sprout falling off (multDown), a bump, the Twin-Moon night (antenna lamp, glowing leaves,
// combo lamps), custom pictures (generated photo-like PNGs) and colour-blind simulations.
// Frame-exact sequences freeze the loop (setSpeed(0)) and run NOO.Game.step(1/120) by hand.
// Output: tests/out/visual/*.png + tests/out/visual/metrics.json.
// Run:  NODE_PATH=/opt/npm-tools/node_modules node tests/visual/capture.js
// ONLY=screens,planets,warp,crown,droop,bump,night,custom,metrics   limits the run. Never runs `playwright install`.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const BASE = '?mute=1&adaptive=0&seed=7';
const errs = [], metrics = {};
const sleep = ms => new Promise(r => setTimeout(r, ms));

const SIZES = {
  desk: { viewport: { width: 1280, height: 720 } },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipadP: { viewport: { width: 1024, height: 1366 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const PHONE_UP = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true };
const CLOSE = { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 3 };   // close-ups

async function open(b, size, q, opts) {
  const ctx = await b.newContext(opts || SIZES[size]);
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(size + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(size + ' console: ' + m.text()); });
  await p.goto(GAME + BASE + (q || ''));
  await p.waitForFunction(() => window.NOO && NOO.debug && NOO.debug.mode !== 'boot' && NOO.debug.world, null, { timeout: 20000 });
  await sleep(700);
  p._ctx = ctx;
  return p;
}
const close = p => p._ctx.close();
const shot = (p, name, opt) => p.screenshot({ path: OUT + '/' + name + '.png', ...(opt || {}) });

async function freeze(p) { await p.evaluate(() => NOO.debug.setSpeed(0)); await sleep(60); }
async function adv(p, ms) {
  await p.evaluate(ms => {
    const G = NOO.Game, n = Math.round(ms / (1000 / 120));
    for (let i = 0; i < n; i++) G.step(1 / 120);
    G.renderer.update(ms / 1000);
  }, ms);
  await p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}
async function pupClip(p, w, h, dx, dy) {
  return p.evaluate(([w, h, dx, dy]) => {
    const R = NOO.Game.renderer, f = NOO.debug.world.pup, s = R.cssScale;
    let x = (f.x + dx - w / 2 + R.ox) * s, y = (f.y + dy - h / 2 + R.oy) * s;
    x = Math.max(0, x); y = Math.max(0, y);
    return { x, y, width: Math.min(w * s, innerWidth - x), height: Math.min(h * s, innerHeight - y) };
  }, [w, h, dx || 0, dy || 0]);
}
async function stageClip(p, x, y, w, h) {
  return p.evaluate(([x, y, w, h]) => { const R = NOO.Game.renderer, s = R.cssScale;
    const X = Math.max(0, (x + R.ox) * s), Y = Math.max(0, (y + R.oy) * s);
    return { x: X, y: Y, width: Math.min(w * s, innerWidth - X), height: Math.min(h * s, innerHeight - Y) }; }, [x, y, w, h]);
}

let tool;
async function sheet(name, bufs, labels, cols, maxw) {
  cols = cols || Math.min(bufs.length, 4);
  const imgs = bufs.map((b, i) => `<figure><img src="data:image/png;base64,${b.toString('base64')}"><figcaption>${labels ? labels[i] : i}</figcaption></figure>`).join('');
  await tool.setContent(`<style>body{margin:0;background:#222;font:14px sans-serif;color:#eee}
    .g{display:grid;grid-template-columns:repeat(${cols},auto);gap:6px;padding:6px;width:max-content}
    figure{margin:0}img{display:block;max-width:${maxw || (cols > 3 ? 420 : 560)}px}figcaption{padding:2px 4px}</style><div class="g">${imgs}</div>`);
  await tool.waitForFunction(() => [...document.images].every(i => i.complete));
  await (await tool.$('.g')).screenshot({ path: OUT + '/' + name + '.png' });
}
const CB = {
  deutan: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
  protan: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
  tritan: [1.255528, -0.076749, -0.178779, -0.078411, 0.930809, 0.147602, 0.004733, 0.691367, 0.303900]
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
  const o = Buffer.from(out, 'base64'); if (name) fs.writeFileSync(OUT + '/' + name + '.png', o); return o;
}

const bot = (p, s) => p.evaluate(s => NOO.debug.setBot(true, s), s == null ? 1 : s);
const goZone = (p, z, lt) => p.evaluate(([z, lt]) => { NOO.debug.gotoLevel(z); NOO.debug.world.levelT = lt; }, [z, lt]);
async function startPlay(b, size, q, opts) {
  const p = await open(b, size, '&autostart=1&diff=easy' + (q || ''), opts);
  await p.evaluate(() => NOO.debug.world.flap()); await bot(p, 1); await sleep(3000);
  return p;
}
// a calm stage: no obstacles, Nutmeg parked at y, full hearts, the combo set
async function calm(p, y, mult, pips) {
  await p.evaluate(([y, mult, pips]) => {
    const w = NOO.debug.world, f = w.pup; NOO.debug.setBot(false);
    w.obstacles.length = 0; w.leaves.length = 0; w.batteries = w.maxBatteries; f.hurtT = 0; f.state = 'fly'; f.y = f.prevY = y; f.vy = 0;
    if (mult != null) { w.combo.mult = mult; w.combo.pips = pips || 0; NOO.Game.renderer.sprouts = []; }
  }, [y, mult == null ? null : mult, pips || 0]);
}
const hold = (p, y) => p.evaluate(y => { const f = NOO.debug.world.pup; f.y = y; f.vy = 0; }, y);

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
      await p.evaluate(id => NOO.UI.open(id, 'scrTitle'), id); await sleep(500); await shot(p, `scr_${size}_${nm}`);
      metrics[`${size}_${nm}_overflow`] = await p.evaluate(id => { const pn = document.querySelector('#' + id + ' .panel'); const r = pn.getBoundingClientRect();
        return { sh: pn.scrollHeight, ch: pn.clientHeight, top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; }, id);
      await p.evaluate(() => NOO.UI.show('scrTitle'));
    }
    await close(p);
    p = await open(b, size, '&autostart=1&diff=easy');
    await sleep(800); await shot(p, `scr_${size}_ready`);
    await p.evaluate(() => NOO.debug.world.flap()); await bot(p, 1);
    await sleep(4500); await shot(p, `scr_${size}_play`);
    await p.evaluate(() => NOO.Game.pause()); await sleep(400); await shot(p, `scr_${size}_pause`);
    await p.evaluate(() => NOO.Game.resume());
    await p.evaluate(() => { NOO.debug.setBot(false); const w = NOO.debug.world; w.batteries = 1; w.pup.hurtT = 0; w.pup.y = 455; w.pup.vy = 400; });
    await p.waitForFunction(() => NOO.debug.mode === 'over', null, { timeout: 15000 }).catch(() => errs.push(size + ': no game over'));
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

  // ---------------------------------------------------------------- 2. planets mid-play (+ colour-blind sims on desk)
  if (run('planets')) for (const size of Object.keys(SIZES)) {
    const p = await startPlay(b, size);
    for (const [z, lt] of [[0, 25], [1, 25], [2, 25], [3, 15], [3, 40]]) {
      await goZone(p, z, lt); await sleep(3200);
      const buf = await shot(p, `pl${z}_${size}_t${lt}`);
      if (size === 'desk') for (const k of ['deutan', 'protan', 'tritan']) await cbSim(buf, k, `cb_${k}_pl${z}_t${lt}`);
    }
    await close(p);
  }

  // ---------------------------------------------------------------- 3. planet change: warp streaks + banner
  if (run('warp')) for (const size of Object.keys(SIZES)) {
    const p = await startPlay(b, size);
    for (const [from, to] of [[0, 1], [1, 2], [2, 3]]) {
      await goZone(p, from, 20); await sleep(2600); await freeze(p);
      await p.evaluate(() => { const w = NOO.debug.world; w.pup.y = 240; w.pup.vy = 0; });
      await p.evaluate(to => NOO.debug.gotoLevel(to), to);
      const bufs = [], lab = []; let t = 0;
      for (const ms of [150, 350, 400, 500, 600]) { await adv(p, ms); t += ms; bufs.push(await p.screenshot()); lab.push(t + ' ms'); }
      fs.writeFileSync(OUT + `/warp_${size}_${from}to${to}_mid.png`, bufs[1]);
      if (size !== 'ipadP' || from === 0) await sheet(`warp_${size}_${from}to${to}`, bufs, lab, 3, size === 'ipadP' ? 300 : 560);
      if (size === 'desk' && from === 0) {   // banner box vs Nutmeg vs combo meter (logical px)
        metrics.banner = await p.evaluate(() => {
          const R = NOO.Game.renderer, g = R.g, b = R.banner || { text: '' }, f = NOO.debug.world.pup;
          g.font = '900 44px "Arial Rounded MT Bold","Segoe UI Black","Trebuchet MS",system-ui,sans-serif';
          const tw = g.measureText('Ringed Sand Planet').width;
          return { longestTitleW: Math.round(tw), bannerX0: Math.round(600 - tw / 2 - 66), bannerX1: Math.round(600 + tw / 2), bannerY: [236 - 40 - 14, 236 + 24], pup: [f.x, f.y], pupBox: [f.x - 60, f.x + 60] };
        });
      }
      await p.evaluate(() => NOO.debug.setSpeed(1));
    }
    await close(p);
  }

  // ---------------------------------------------------------------- 4. the leafy crown ×1…×5 (close-up) + HUD meter
  if (run('crown')) {
    const p = await startPlay(b, 'desk', '', CLOSE);
    await calm(p, 280, 1, 0); await freeze(p); await adv(p, 200);
    const pups = [], meters = [], lab = [];
    for (let m = 1; m <= 5; m++) {
      for (const pips of (m < 5 ? [0, 2] : [4])) {
        await calm(p, 280, m, pips); await adv(p, 30); await hold(p, 280); await adv(p, 10);
        if (pips === 0 || m === 5) pups.push(await p.screenshot({ clip: await pupClip(p, 180, 190, 0, -20) }));
        meters.push(await p.screenshot({ clip: await stageClip(p, 360, 0, 240, 150) }));
        lab.push('×' + m + ' pips ' + pips);
      }
    }
    await sheet('crown_x1_x5', pups, ['×1', '×2', '×3', '×4', '×5'], 5, 360);
    await sheet('meter_states', meters, lab, 3, 480);
    const mcb = [];
    for (const k of ['deutan', 'protan', 'tritan']) for (const i of [0, 2, 8]) mcb.push(await cbSim(meters[i], k));
    await sheet('meter_cb', mcb, ['deutan ' + lab[0], 'deutan ' + lab[2], 'deutan ' + lab[8], 'protan ' + lab[0], 'protan ' + lab[2], 'protan ' + lab[8], 'tritan ' + lab[0], 'tritan ' + lab[2], 'tritan ' + lab[8]], 3, 480);
    // a sprout popping in (multUp, real leaves)
    await calm(p, 280, 1, 3); await adv(p, 20);
    await p.evaluate(() => { const w = NOO.debug.world, f = w.pup; w.addLeaf(f.x + 30, f.y, 'round'); });
    const pop = [], pl = [];
    for (let i = 0; i < 10; i++) { await adv(p, i ? 60 : 0); await hold(p, 280); pop.push(await p.screenshot({ clip: await pupClip(p, 300, 280, 0, -50) })); pl.push(i * 60 + ' ms'); }
    await sheet('crown_pop', pop, pl, 5, 300);
    // the crown at real phone size (scale 390/540 css px)
    await close(p);
    const q = await startPlay(b, 'phone');
    for (const m of [3, 5]) { await calm(q, 280, m, 0); await freeze(q); await adv(q, 30); await hold(q, 280); await adv(q, 10);
      await q.screenshot({ path: OUT + `/crown_phone_x${m}.png`, clip: await pupClip(q, 260, 220, 0, -20) }); await q.evaluate(() => NOO.debug.setSpeed(1)); }
    await shot(q, 'crown_phone_full_x5');
    await close(q);
  }

  // ---------------------------------------------------------------- 5. a sprout falling off (multDown on a bump and on a miss)
  if (run('droop')) {
    const p = await startPlay(b, 'desk', '&diff=normal', CLOSE);
    await calm(p, 220, 4, 2); await freeze(p); await adv(p, 30);
    await p.evaluate(() => { const w = NOO.debug.world, f = w.pup; w.spawn('hang', { x: f.x + 75, sprite: 'bell', len: 20, ang: 0, still: true }); });
    let bufs = [], lab = [];
    for (let i = 0; i < 12; i++) { await adv(p, i ? 100 : 0); bufs.push(await p.screenshot({ clip: await stageClip(p, 100, 0, 420, 480) })); lab.push(i * 100 + ' ms ×' + (await p.evaluate(() => NOO.debug.world.combo.mult))); }
    await sheet('droop_bump', bufs, lab, 6, 300);
    // miss (Normal: drops one step)
    await adv(p, 2500); await calm(p, 300, 3, 2); await adv(p, 20);
    await p.evaluate(() => { const w = NOO.debug.world, f = w.pup; w.addLeaf(f.x + 120, 120, 'long'); });
    bufs = []; lab = [];
    for (let i = 0; i < 40 && bufs.length < 10; i++) {
      await adv(p, 60); await hold(p, 300);
      const st = await p.evaluate(() => NOO.debug.world.combo.mult + ' droops ' + NOO.Game.renderer.droops.length);
      if (/droops [1-9]/.test(st) || bufs.length) { bufs.push(await p.screenshot({ clip: await stageClip(p, 60, 0, 620, 460) })); lab.push('×' + st); }
    }
    if (bufs.length) await sheet('droop_miss', bufs, lab, 5, 340); else errs.push('no droop on a miss');
    await close(p);
  }

  // ---------------------------------------------------------------- 6. bumps: Bonk on a hanger, Boing on the sand
  if (run('bump')) {
    const p = await startPlay(b, 'desk');
    await calm(p, 200, 2, 0); await freeze(p); await adv(p, 30);
    await p.evaluate(() => { const w = NOO.debug.world, f = w.pup; w.spawn('hang', { x: f.x + 70, sprite: 'nest', len: 20, ang: 0 }); });
    let bufs = [], lab = [];
    for (let i = 0; i < 8; i++) { await adv(p, i ? 80 : 0); bufs.push(await p.screenshot({ clip: await stageClip(p, 60, 0, 600, 420) })); lab.push(i * 80 + ' ms'); }
    await sheet('bump_hang', bufs, lab, 4);
    await adv(p, 2600);
    await p.evaluate(() => { const w = NOO.debug.world, f = w.pup; w.obstacles.length = 0; w.batteries = w.maxBatteries; f.hurtT = 0; f.y = 300; f.vy = 0; w.spawn('stack', { x: f.x + 90, pieces: ['stump', 'shroom'] }); });
    bufs = []; lab = [];
    for (let i = 0; i < 8; i++) { await adv(p, 70); await p.evaluate(() => { const f = NOO.debug.world.pup; if (f.hurtT <= 0) f.vy = Math.max(f.vy, 200); }); bufs.push(await p.screenshot({ clip: await stageClip(p, 60, 120, 600, 420) })); lab.push((i + 1) * 70 + ' ms'); }
    await sheet('bump_stack', bufs, lab, 4);
    await adv(p, 2600);
    await p.evaluate(() => { const w = NOO.debug.world, f = w.pup; w.obstacles.length = 0; w.batteries = w.maxBatteries; f.hurtT = 0; f.y = 430; f.vy = 380; });
    bufs = []; lab = [];
    for (let i = 0; i < 8; i++) { await adv(p, 60); bufs.push(await p.screenshot({ clip: await stageClip(p, 60, 180, 600, 360) })); lab.push((i + 1) * 60 + ' ms'); }
    await sheet('bump_sand', bufs, lab, 4);
    // down → nap → game over
    await adv(p, 2600);
    await p.evaluate(() => { const w = NOO.debug.world, f = w.pup; w.obstacles.length = 0; w.batteries = 1; f.hurtT = 0; f.y = 430; f.vy = 380; });
    bufs = []; lab = [];
    for (let i = 0; i < 8; i++) { await adv(p, 200); bufs.push(await p.screenshot()); lab.push((i + 1) * 200 + ' ms ' + (await p.evaluate(() => NOO.debug.world.phase + '/' + NOO.debug.mode))); }
    await sheet('bump_nap', bufs, lab, 4);
    await close(p);
  }

  // ---------------------------------------------------------------- 7. the Twin-Moon night: antenna lamp, glowing leaves, combo lamps
  if (run('night')) for (const size of ['desk', 'phone']) {
    const p = await startPlay(b, size);
    await goZone(p, 3, 34); await sleep(3200); await freeze(p);
    for (const [m, y] of [[1, 280], [4, 180], [4, 420]]) {
      await calm(p, y, m, 1);
      await p.evaluate(() => { const w = NOO.debug.world, f = w.pup;
        w.addLeaf(f.x + 150, f.y - 40, 'round'); w.addLeaf(f.x + 230, f.y + 10, 'long'); w.addLeaf(f.x + 320, f.y - 20, 'twin'); w.addLeaf(f.x + 470, 300, 'round');
        w.spawn('hang', { x: f.x + 400, sprite: 'lantern', len: 10, ang: 0, still: true }); w.spawn('stack', { x: f.x + 560, pieces: ['stone'] }); });
      await adv(p, 30); await hold(p, y); await adv(p, 10);
      const buf = await shot(p, `night_${size}_x${m}_y${y}`);
      if (size === 'desk' && y === 280) { await p.screenshot({ path: OUT + '/night_desk_lamp_close.png', clip: await pupClip(p, 520, 320, 160, 0) }); await cbSim(buf, 'deutan', 'cb_deutan_night'); }
    }
    metrics['night_' + size] = await p.evaluate(() => ({ dark: NOO.debug.world.darkness, lamp: NOO.debug.world.lamp }));
    await close(p);
  }

  // ---------------------------------------------------------------- 8. custom pictures
  if (run('custom')) {
    const p = await open(b, 'desk');
    const pics = await p.evaluate(() => {
      const mk = (w, h, fn) => { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); return c.toDataURL('image/png').split(',')[1]; };
      const noise = (g, w, h, a) => { const d = g.getImageData(0, 0, w, h); for (let i = 0; i < d.data.length; i += 4) { const n = (Math.random() - 0.5) * a; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0); };
      const pup = mk(640, 480, (g, w, h) => {   // opaque "photo" of a kitten on a sofa (blurred bokeh + noise)
        let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#8a6f5a'); gr.addColorStop(0.6, '#c9a98a'); gr.addColorStop(1, '#6d4f3a'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 18; i++) { const rg = g.createRadialGradient(0, 0, 0, 0, 0, 60); rg.addColorStop(0, 'rgba(255,240,200,.35)'); rg.addColorStop(1, 'rgba(255,240,200,0)'); g.save(); g.translate(Math.random() * w, Math.random() * h * 0.5); g.fillStyle = rg; g.fillRect(-60, -60, 120, 120); g.restore(); }
        g.fillStyle = '#9a9a9a'; g.beginPath(); g.ellipse(320, 300, 160, 130, 0, 0, 7); g.fill();
        g.beginPath(); g.moveTo(190, 230); g.lineTo(200, 90); g.lineTo(280, 190); g.fill(); g.beginPath(); g.moveTo(450, 230); g.lineTo(440, 90); g.lineTo(360, 190); g.fill();
        g.fillStyle = '#f2f2ee'; g.beginPath(); g.ellipse(320, 360, 90, 60, 0, 0, 7); g.fill();
        g.fillStyle = '#4c8a3a'; [[265, 270], [375, 270]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 16, 0, 7); g.fill(); });
        g.fillStyle = '#e59aa0'; g.beginPath(); g.ellipse(320, 330, 16, 11, 0, 0, 7); g.fill();
        noise(g, w, h, 30);
      });
      const leaf = mk(300, 300, (g) => {   // transparent png: a maple-ish red autumn leaf
        g.lineWidth = 8; g.strokeStyle = '#7a1e10'; g.fillStyle = '#d9472a';
        g.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 60 : 125; g.lineTo(150 + Math.cos(a) * r, 150 + Math.sin(a) * r); } g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = '#7a1e10'; g.beginPath(); g.moveTo(150, 150); g.lineTo(150, 290); g.stroke();
      });
      const wall = mk(1600, 900, (g, w, h) => {   // busy real-life photo: beach with sky, sea, sand, colourful umbrellas
        let gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5aa2e0'); gr.addColorStop(0.45, '#bfe1f5'); gr.addColorStop(0.46, '#2b7fb4'); gr.addColorStop(0.62, '#4fb0c8'); gr.addColorStop(0.63, '#e8cf9a'); gr.addColorStop(1, '#cfa86a');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        for (let i = 0; i < 7; i++) { g.fillStyle = ['#e23', '#fc0', '#2a5', '#a3c', '#0aa', '#f70', '#fff'][i]; g.beginPath(); g.ellipse(120 + i * 220, 600, 90, 40, 0, Math.PI, 0); g.fill(); g.fillStyle = '#555'; g.fillRect(117 + i * 220, 600, 6, 140); }
        noise(g, w, h, 22);
      });
      return { pup, leaf, wall };
    });
    for (const k of Object.keys(pics)) fs.writeFileSync(OUT + '/in_' + k + '.png', Buffer.from(pics[k], 'base64'));
    await p.evaluate(() => NOO.UI.open('scrCustom', 'scrTitle')); await sleep(400);
    await shot(p, 'custom_screen_default');
    const choose = async (idx, file) => {
      const [fc] = await Promise.all([p.waitForEvent('filechooser'), p.locator('#slotGrid .slot').nth(idx).locator('[data-act=pick]').click()]);
      await fc.setFiles(OUT + '/' + file);
      await p.waitForFunction(i => NOO.Assets.hasCustom(NOO.Assets.SLOTS[i].id), idx, { timeout: 8000 }).catch(() => errs.push('custom slot ' + idx + ' not applied'));
      await sleep(500);
    };
    await choose(0, 'in_pup.png'); await choose(1, 'in_leaf.png'); await choose(2, 'in_wall.png');
    await shot(p, 'custom_screen_3pics');
    await p.locator('#scrCustom .btn-back').click(); await sleep(300);
    await shot(p, 'custom_title');
    await p.evaluate(() => NOO.Game.startGame()); await sleep(700); await shot(p, 'custom_ready');
    await p.evaluate(() => NOO.debug.world.flap()); await bot(p, 1); await sleep(4500); await shot(p, 'custom_play_pl0');
    await p.evaluate(() => { NOO.debug.world.combo.mult = 4; });
    await sleep(300); await shot(p, 'custom_play_pl0_x4');
    await p.screenshot({ path: OUT + '/custom_pup_close.png', clip: await pupClip(p, 220, 220, 0, -20) });
    for (const [z, lt] of [[1, 20], [2, 20], [3, 40]]) { await goZone(p, z, lt); await sleep(3200); await shot(p, 'custom_play_pl' + z); }
    await close(p);
    const q = await open(b, 'phone', '&autostart=1&diff=easy');
    await q.evaluate(async pics => {
      const toFile = (b64, n) => { const bin = atob(b64), a = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i); return new File([a], n, { type: 'image/png' }); };
      await NOO.Assets.setCustom('pup', toFile(pics.pup, 'pup.png')); await NOO.Assets.setCustom('leaf', toFile(pics.leaf, 'a.png')); await NOO.Assets.setCustom('wall', toFile(pics.wall, 'w.png'));
      NOO.Game.picturesChanged();
    }, pics);
    await q.evaluate(() => NOO.debug.world.flap()); await bot(q, 1); await sleep(4000); await shot(q, 'custom_phone_play');
    await close(q);
  }

  // ---------------------------------------------------------------- 9. metrics: contrast of Nutmeg / leaves vs every planet's backdrop, HUD layout
  if (run('metrics')) {
    const p = await startPlay(b, 'desk');
    metrics.contrast = {};
    for (const z of [0, 1, 2, 3]) {
      await goZone(p, z, z === 3 ? 34 : 25); await sleep(2600); await freeze(p);
      await p.evaluate(() => { const w = NOO.debug.world; NOO.debug.setBot(false); w.obstacles.length = 0; w.leaves.length = 0; w.pup.y = -400; w.pup.prevY = -400; });
      await adv(p, 20);
      // sample the empty backdrop in the play band (y 110–440) on a grid (logical px), via the canvas backing store
      metrics.contrast[z] = await p.evaluate(() => {
        const R = NOO.Game.renderer, c = R.c, g = c.getContext('2d'), out = [];
        const L = (r, gg, bb) => { const f = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(gg) + 0.0722 * f(bb); };
        const cr = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
        const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
        const refs = { body: '#5fd3c0', bodyOutline: '#237a70', shell: '#9a7ce0', shellDark: '#7b5cc4', leafRound: '#6fd24a', leafLong: '#a9d63c', halo: '#fff6d8' };
        const lum = {}; for (const k in refs) lum[k] = L(...hex(refs[k]));
        const res = {}; for (const k in refs) res[k] = { min: 99, avg: 0, n: 0, minAt: null };
        let hue = { tealPurple: 0, n: 0 };
        for (let y = 120; y <= 440; y += 20) for (let x = 20; x <= 940; x += 20) {
          const d = g.getImageData(Math.round((x + R.ox) * R.px), Math.round((y + R.oy) * R.px), 1, 1).data, l = L(d[0], d[1], d[2]);
          // hue check: teal (160–200°) or purple (250–300°) with saturation > .25 in the band
          const mx = Math.max(d[0], d[1], d[2]), mn = Math.min(d[0], d[1], d[2]), s = mx ? (mx - mn) / mx : 0;
          let h = 0; if (mx !== mn) { if (mx === d[0]) h = 60 * (((d[1] - d[2]) / (mx - mn)) % 6); else if (mx === d[1]) h = 60 * ((d[2] - d[0]) / (mx - mn) + 2); else h = 60 * ((d[0] - d[1]) / (mx - mn) + 4); }
          if (h < 0) h += 360; if (s > 0.25 && ((h >= 160 && h <= 200) || (h >= 250 && h <= 300))) hue.tealPurple++; hue.n++;
          for (const k in refs) { const v = cr(l, lum[k]), r = res[k]; r.avg += v; r.n++; if (v < r.min) { r.min = v; r.minAt = [x, y, '#' + [d[0], d[1], d[2]].map(v => v.toString(16).padStart(2, '0')).join('')]; } }
        }
        for (const k in res) { res[k].avg = +(res[k].avg / res[k].n).toFixed(2); res[k].min = +res[k].min.toFixed(2); delete res[k].n; }
        res.tealPurpleShare = +(hue.tealPurple / hue.n).toFixed(3);
        return res;
      });
      await p.evaluate(() => NOO.debug.setSpeed(1));
    }
    // HUD layout boxes (logical px) at the default desk size
    metrics.hud = await p.evaluate(() => {
      const R = NOO.Game.renderer, w = NOO.debug.world, top = Math.max(-R.oy + 12, -Math.min(R.oy, 120) + 12);
      return { top, hearts: [-R.ox + 6, top - 6, -R.ox + 6 + w.maxBatteries * 54 + 8, top + 36], score: [480, top + 26], planetBar: [366, top + 51, 594, top + 73], meter: [388, top + 58 + 42 - 19, 572, top + 58 + 42 + 19], heartHintY: top + 50, ceilingPupTop: 24, pupHomeX: w.pup.x };
    });
    await close(p);
  }

  fs.writeFileSync(OUT + '/metrics.json', JSON.stringify(metrics, null, 1));
  await b.close();
  console.log(JSON.stringify(metrics, null, 1));
  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no page errors');
  console.log('wrote', fs.readdirSync(OUT).length, 'files to', OUT);
})().catch(e => { console.error(e); process.exit(1); });
