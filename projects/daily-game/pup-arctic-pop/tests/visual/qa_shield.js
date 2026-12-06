// Visual QA capture v2 (shield build) for Sprocket's Aurora Pop.
// Run: node tests/visual/qa_shield.js [section ...]  sections: screens seasons trans motion read haze cb custom
// Output: tests/out/visual/v2_*.png. Simulation frozen (speed 0) and advanced by hand (QA.adv) for deterministic frames.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
fs.mkdirSync(OUT, { recursive: true });
const VP = {
  d1280: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  d960: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 },
  iphL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  iphP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
};
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
let browser;
const MK = `(kind,x,y,color)=>({ id: Math.random()*1e6|0, kind, color: color||0, x, y, vx: 0, vy: 0, r: 30, wob: 0, squish: 0, rot: 0, spin: 0, vent: 0, state: 'rise', t: 1, alpha: 1, _px: x, _py: y, _R: 30, _sw: 0, _evx: 0, _puff: 1, _k: 1, _vR: 0 })`;

async function open(vp, q) {
  const ctx = await browser.newContext(VP[vp]);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(vp + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(vp + ': ' + String(e)));
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.AP && AP.debug && AP.debug.mode !== 'boot', null, { timeout: 15000 });
  await p.evaluate(() => {
    const G = AP.Game;
    window.QA = {
      freeze() { AP.debug.setSpeed(0); },
      adv(t, fn) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { if (fn) fn(); G.step(h); G.renderer.update(h); } },
      quiet() { const w = G.world; w._nextSpawn = 1e9; w._nextSnowball = 1e9; },
      clear() { G.world.items.length = 0; G.renderer.fx.length = 0; G.renderer.texts.length = 0; G.renderer.banner = null; },
      season(z) { AP.debug.gotoLevel(z); G.renderer.setSeason(z, true); G.weather.setSeason(z, { instant: true }); },
      place(x) { const s = G.world.pup; s.x = s._px = x; if (s.board) { s.board.x = s.board._px = x; } G.world.setTarget(x); }
    };
  });
  await sleep(300);
  return { ctx, p };
}
const frame = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
async function shot(p, name, opts) { await frame(p); await p.screenshot(Object.assign({ path: path.join(OUT, 'v2_' + name + '.png') }, opts || {})); console.log('  ' + name); }
async function grab(p, clip) { await frame(p); const b = await p.screenshot({ clip }); return 'data:image/png;base64,' + b.toString('base64'); }
async function sheet(name, imgs, cols, w, h, labels) {
  const pg = await browser.newPage({ viewport: { width: cols * w, height: Math.ceil(imgs.length / cols) * (h + 16) }, deviceScaleFactor: 1 });
  await pg.setContent('<body style="margin:0;background:#222;display:flex;flex-wrap:wrap;font:11px sans-serif;color:#fff">' +
    imgs.map((s, i) => `<div style="width:${w}px;height:${h + 16}px"><img src="${s}" style="width:${w}px;height:${h}px;display:block"><div>${labels ? labels[i] : i}</div></div>`).join('') + '</body>');
  await sleep(200);
  await pg.screenshot({ path: path.join(OUT, 'v2_' + name + '.png') }); await pg.close(); console.log('  ' + name);
}

async function screens() {
  for (const vp of ['d1280', 'iphL', 'iphP']) {
    const { ctx, p } = await open(vp);
    await sleep(900);
    await shot(p, `title_${vp}`);
    for (const id of ['scrHow', 'scrSettings', 'scrCustom']) {
      await p.evaluate(id => AP.UI.show(id), id); await sleep(300);
      await shot(p, `${id.slice(3).toLowerCase()}_${vp}`);
      const of = await p.evaluate(id => { const s = document.getElementById(id); const pn = s.querySelector('.panel'); return { sh: s.scrollHeight, ch: s.clientHeight, psh: pn ? pn.scrollHeight : 0, pch: pn ? pn.clientHeight : 0 }; }, id);
      if (of.sh > of.ch + 4 || of.psh > of.pch + 4) { console.log('    overflow', id, vp, JSON.stringify(of)); await p.evaluate(id => { const s = document.getElementById(id); s.scrollTop = 1e5; const pn = s.querySelector('.panel'); if (pn) pn.scrollTop = 1e5; }, id); await shot(p, `${id.slice(3).toLowerCase()}_${vp}_bottom`); }
    }
    await p.evaluate(() => { AP.UI.show('scrTitle'); AP.debug.startGame(); });
    await sleep(700); await shot(p, `banner_${vp}`);
    await sleep(2000);
    await shot(p, `play_${vp}`);
    await p.evaluate(() => { const w = AP.Game.world; w.shield.on = true; w.shield.count = 6; });
    await sleep(300); await shot(p, `play_shield_${vp}`);
    await p.evaluate(() => AP.Game.pause()); await sleep(300);
    await shot(p, `pause_${vp}`);
    await p.evaluate(() => { AP.Game.resume(); const w = AP.Game.world; w.score = 12345; if (AP.Game.run) { AP.Game.run.gems = 23; AP.Game.run.skyPops = 4; } w.bestChain = 3; w.shieldsEarned = 2; w.shieldsUsed = 1; AP.Game.gameOver(); });
    await sleep(800);
    await shot(p, `over_${vp}`);
    await p.click('#btnScoreCard').catch(e => console.log('    no score btn', e.message));
    await sleep(1400);
    await shot(p, `scorecard_${vp}`);
    await ctx.close();
  }
}

async function seasons() {
  for (const vp of ['d1280', 'iphL', 'iphP']) {
    for (let z = 0; z < 4; z++) {
      const { ctx, p } = await open(vp, `&autostart=1&level=${z}`);
      await p.evaluate(() => { QA.freeze(); QA.adv(1.8); AP.debug.setBot(true, 0.6); QA.adv(9); });
      await shot(p, `season${z}_${vp}`);
      await ctx.close();
    }
  }
}

async function trans() {
  for (const vp of ['d1280', 'iphP']) {
    const { ctx, p } = await open(vp, '&autostart=1');
    await p.evaluate(() => { QA.freeze(); QA.adv(2); AP.debug.setBot(true, 1); QA.adv(4); const w = AP.Game.world; w.box = w.boxTarget - 1; let n = 0; while (w.level === 0 && n++ < 4000) QA.adv(1 / 60); });
    const vs = VP[vp].viewport, box = { x: 0, y: 0, width: vs.width, height: vs.height };
    const imgs = [], lab = [];
    for (let i = 0; i < 10; i++) { imgs.push(await grab(p, box)); lab.push((i * 0.2).toFixed(1) + 's'); await p.evaluate(() => QA.adv(0.2)); }
    await sheet(`trans_${vp}`, imgs, 5, vp === 'd1280' ? 320 : 156, vp === 'd1280' ? 180 : 338, lab);
    await ctx.close();
  }
}

async function motion() {
  const { ctx, p } = await open('d960', '&autostart=1');
  await p.evaluate(() => { QA.freeze(); QA.adv(2); QA.quiet(); QA.clear(); });
  const crop = (x, y, w, h) => ({ x, y, width: w, height: h });
  async function seq(name, n, dt, clip, cols) {
    const imgs = [], L = [];
    for (let i = 0; i < n; i++) { imgs.push(await grab(p, clip)); L.push((i * dt * 1000 | 0) + 'ms'); await p.evaluate(dt => QA.adv(dt), dt); }
    await sheet(name, imgs, cols || 8, clip.width, clip.height, L);
  }
  // jump arc + ball spin + air pops + landing squash
  await p.evaluate(mk => { const M = eval(mk), w = AP.Game.world; QA.place(480);
    w.items.push(M('gem', 480, 300, 0), M('gem', 485, 200, 1), M('gem', 480, 120, 2)); w.action(); }, MK);
  await seq('m_jump', 32, 0.05, crop(300, 40, 360, 500));
  // pop droplets close-up (2 frames per 25 ms)
  await p.evaluate(mk => { QA.clear(); const M = eval(mk), w = AP.Game.world; QA.place(300); w.items.push(M('gem', 420, 430, 2)); w.setTarget(520); }, MK);
  await seq('m_pop', 16, 0.04, crop(300, 300, 280, 220));
  // bonk (no shield)
  await p.evaluate(() => { QA.clear(); const w = AP.Game.world; w.shield.on = false; w.hearts = 3; QA.place(480); w.pup.invuln = 0;
    const pb = w._newSnowball(480); pb._A = 0; pb.x = pb._bx = 480; w._predictLand(pb); w.items.push(pb); let n = 0; while (pb.y < 330 && n++ < 2000) QA.adv(1 / 120); });
  await seq('m_bonk', 24, 0.06, crop(330, 150, 300, 390));
  // shield appear: 9 gems + pop the 10th
  await p.evaluate(mk => { QA.clear(); const M = eval(mk), w = AP.Game.world; w.shield.on = false; w.shield.count = w.shield.every - 1; QA.place(380); w.pup.invuln = 0; w.items.push(M('gem', 384, 446, 1)); }, MK);
  await seq('m_shield_in', 24, 0.04, crop(280, 120, 420, 420));
  // shield pop: snowball hits a shielded Sprocket
  await p.evaluate(() => { QA.clear(); const w = AP.Game.world; w.shield.on = true; QA.place(480); w.setTarget(480); w.pup.invuln = 0; AP.Game.renderer._shieldIn = null;
    const pb = w._newSnowball(480); pb._A = 0; pb.x = pb._bx = 480; w._predictLand(pb); w.items.push(pb); let n = 0; while (pb.y < 330 && n++ < 2000) QA.adv(1 / 120); });
  await seq('m_shield_pop', 24, 0.04, crop(330, 200, 300, 340));
  // landing squash: drop from a jump with no bubbles
  await p.evaluate(() => { QA.clear(); const w = AP.Game.world; w.shield.on = false; QA.place(480); w.action(); let n = 0; while (!(w.pup.vy > 0 && w.pup.y > 360) && n++ < 2000) QA.adv(1 / 120); });
  await seq('m_land', 16, 0.025, crop(380, 340, 200, 200));
  // snowball fall + shadow ring, Sprocket away
  await p.evaluate(() => { QA.clear(); const w = AP.Game.world; w.shield.on = false; QA.place(150); const pb = w._newSnowball(600); pb._A = 0; pb.x = pb._bx = 600; w._predictLand(pb); w.items.push(pb); });
  await seq('m_snowfall', 24, 0.1, crop(480, 0, 240, 540), 12);
  await ctx.close();
}

// white snowball + gems + shielded Sprocket on every sky, high and in the play band; plus luminance contrast numbers
async function read() {
  for (const vp of ['d960', 'iphP']) {
    const { ctx, p } = await open(vp, '&autostart=1');
    const imgs = [];
    for (let z = 0; z < 4; z++) {
      await p.evaluate(z => { QA.freeze(); QA.season(z); QA.adv(2); QA.quiet(); QA.clear(); }, z);
      await p.evaluate(mk => {
        const M = eval(mk), w = AP.Game.world;
        w.items.push(M('gem', 200, 330, 0), M('gem', 300, 330, 1), M('gem', 400, 330, 2), M('gem', 200, 110, 0), M('gem', 760, 120, 2));
        for (const [x, y, sh] of [[560, 300, 0.6], [660, 150, 0.2], [860, 400, 0.85], [100, 200, 0.3]]) { const pb = w._newSnowball(x); pb.x = pb._bx = x; pb.y = pb._py = y; pb._px = x; pb.lx = x; pb.shadow = sh; pb.vy = 0; w.items.push(pb); }
        w.shield.on = true; AP.Game.renderer._shieldIn = null; QA.place(760);
        for (const it of w.items) { it.vy = 0; it._vR = 0; }
        AP.debug.setSpeed(0);
      }, MK);
      const vs = VP[vp].viewport;
      imgs.push(await grab(p, { x: 0, y: 0, width: vs.width, height: vs.height }));
      await shot(p, `read_z${z}_${vp}`);
      if (z === 3 && vp === 'd960') await p.screenshot({ path: path.join(OUT, 'v2_read_z3_full.png') });
    }
    if (vp === 'd960') {
      await sheet('read_sheet', imgs, 2, 480, 270, ['spring', 'summer', 'autumn', 'winter']);
      fs.writeFileSync(path.join(OUT, 'v2_read_imgs.json'), JSON.stringify(imgs));
    } else await sheet('read_sheet_iphP', imgs, 4, 195, 422, ['spring', 'summer', 'autumn', 'winter']);
    await ctx.close();
  }
}

// colour-blind sims of the readability lineup
async function cb() {
  const imgs = JSON.parse(fs.readFileSync(path.join(OUT, 'v2_read_imgs.json'), 'utf8'));
  const filt = {
    deut: '0.625 0.375 0 0 0  0.7 0.3 0 0 0  0 0.3 0.7 0 0  0 0 0 1 0',
    prot: '0.567 0.433 0 0 0  0.558 0.442 0 0 0  0 0.242 0.758 0 0  0 0 0 1 0',
    trit: '0.95 0.05 0 0 0  0 0.433 0.567 0 0  0 0.475 0.525 0 0  0 0 0 1 0',
    grey: '0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0.299 0.587 0.114 0 0  0 0 0 1 0'
  };
  for (const [k, m] of Object.entries(filt)) {
    const pg = await browser.newPage({ viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 });
    await pg.setContent(`<body style="margin:0;background:#222"><svg width="0" height="0" style="position:absolute"><filter id="f"><feColorMatrix type="matrix" values="${m}"/></filter></svg>` +
      `<div style="display:flex;flex-wrap:wrap;filter:url(#f)">${imgs.map(s => `<img src="${s}" style="width:480px;height:270px">`).join('')}</div></body>`);
    await sleep(250); await pg.screenshot({ path: path.join(OUT, `v2_cb_${k}.png`) }); await pg.close(); console.log('  cb_' + k);
  }
  // gem close-up under deuteranopia (2x)
  const pg = await browser.newPage({ viewport: { width: 640, height: 200 }, deviceScaleFactor: 1 });
  const g = ['gem_blue', 'gem_mint', 'gem_pink', 'snowball'].map(f => 'data:image/svg+xml;base64,' + fs.readFileSync(path.resolve(__dirname, '../../game/assets/default/' + f + '.svg')).toString('base64'));
  const row = st => `<div style="display:flex;gap:20px;padding:10px;${st}">${g.map(s => `<img src="${s}" style="width:72px;height:72px">`).join('')}</div>`;
  await pg.setContent(`<body style="margin:0;background:#20335f;color:#fff;font:12px sans-serif"><svg width="0" height="0" style="position:absolute"><filter id="d"><feColorMatrix type="matrix" values="${filt.deut}"/></filter><filter id="p"><feColorMatrix type="matrix" values="${filt.prot}"/></filter></svg>
    <div style="display:flex">${row('')}${row('filter:url(#d)')}</div><div style="display:flex;background:#aecec4">${row('')}${row('filter:url(#p)')}</div></body>`);
  await sleep(250); await pg.screenshot({ path: path.join(OUT, 'v2_cb_gems.png') }); await pg.close(); console.log('  cb_gems');
}

// winter aurora haze band: with vs without haze, and luminance stats of the play band behind Sprocket
async function haze() {
  for (const vp of ['d960', 'iphP']) {
    const { ctx, p } = await open(vp, '&autostart=1&level=3');
    await p.evaluate(mk => { QA.freeze(); QA.adv(2); QA.quiet(); QA.clear(); const M = eval(mk), w = AP.Game.world;
      w.items.push(M('gem', 300, 240, 0), M('gem', 420, 200, 1), M('gem', 560, 300, 2)); const pb = w._newSnowball(680); pb.x = pb._bx = 680; pb.y = pb._py = 230; pb.lx = 680; pb.shadow = 0.4; pb.vy = 0; w.items.push(pb);
      w.pup.y = w.pup._py = 260; w.pup.air = true; w.pup.frame = 'jump'; QA.place(200); for (const it of w.items) it.vy = 0; }, MK);
    await shot(p, `haze_on_${vp}`);
    await p.evaluate(() => { const A = AP.Assets, o = A.sprite; A._qaSprite = o; A.sprite = function (k, a, b) { if (/_haze$/.test(k)) return null; return o.call(this, k, a, b); }; });
    await shot(p, `haze_off_${vp}`);
    await p.evaluate(() => { AP.Assets.sprite = AP.Assets._qaSprite; });
    // stats: luminance/chroma of the haze band in scene coords y 140..360, sampled with/without
    const st = await p.evaluate(() => {
      const R = AP.Game.renderer, c = R.canvas, g = c.getContext('2d');
      function meas() { R.draw('playing'); const y0 = Math.round((R._oy || 0) + 140 * R.px), y1 = Math.round((R._oy || 0) + 360 * R.px); const x0 = Math.round(R._ox || 0), x1 = Math.round((R._ox || 0) + 960 * R.px);
        const rows = []; for (let y = y0; y < y1; y += Math.round(20 * R.px)) { const d = g.getImageData(Math.max(0, x0), y, Math.min(c.width, x1) - Math.max(0, x0), 1).data; let r = 0, gg = 0, b = 0, n = 0; for (let i = 0; i < d.length; i += 16) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; n++; } rows.push([Math.round((y - (R._oy || 0)) / R.px), Math.round(r / n), Math.round(gg / n), Math.round(b / n)]); } return rows; }
      const A = AP.Assets; A.trimSeasons && 0;
      const on = meas(); const o = A.sprite; A.sprite = function (k, a, b) { if (/_haze$/.test(k)) return null; return o.call(this, k, a, b); }; const off = meas(); A.sprite = o;
      return { px: R.px, oy: R._oy, on, off };
    });
    console.log('    haze ' + vp + ' ' + JSON.stringify(st));
    await ctx.close();
  }
  // the haze svg alone over black and over the sky
  const pg = await browser.newPage({ viewport: { width: 960, height: 760 } });
  const d = n => 'data:image/svg+xml;base64,' + fs.readFileSync(path.resolve(__dirname, '../../game/assets/default/zones/winter/' + n + '.svg')).toString('base64');
  await pg.setContent(`<body style="margin:0;background:#000"><img src="${d('haze')}" style="display:block;width:960px;height:220px"><div style="position:relative;width:960px;height:540px"><img src="${d('sky')}" style="position:absolute;inset:0"><img src="${d('haze')}" style="position:absolute;left:0;top:140px;width:960px;height:220px"><div style="position:absolute;left:0;top:250px;width:960px;height:230px;outline:2px dashed #f0f"></div></div></body>`);
  await sleep(300); await pg.screenshot({ path: path.join(OUT, 'v2_haze_winter_svg.png') }); await pg.close();
}

async function custom() {
  const pg = await browser.newPage({ viewport: { width: 400, height: 300 } });
  const make = async (fn, w, h) => pg.evaluate(({ fn, w, h }) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d'); new Function('g', 'w', 'h', fn)(g, w, h); return c.toDataURL('image/png'); }, { fn, w, h });
  const hero = await make(`const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#6ab0de');gr.addColorStop(1,'#3d7a3a');g.fillStyle=gr;g.fillRect(0,0,w,h);
    g.fillStyle='#c98b4f';g.beginPath();g.ellipse(w/2,h*0.55,w*0.3,h*0.33,0,0,7);g.fill();g.fillStyle='#8a5a2c';g.beginPath();g.ellipse(w*0.25,h*0.35,40,70,-0.4,0,7);g.fill();g.beginPath();g.ellipse(w*0.75,h*0.35,40,70,0.4,0,7);g.fill();
    g.fillStyle='#222';g.beginPath();g.arc(w*0.42,h*0.5,12,0,7);g.arc(w*0.58,h*0.5,12,0,7);g.fill();g.beginPath();g.ellipse(w/2,h*0.65,22,15,0,0,7);g.fill();`, 640, 480);
  const cup = await make(`g.fillStyle='#fff';g.fillRect(0,0,w,h);g.fillStyle='#e0a050';g.beginPath();g.arc(w/2,h/2,w*0.4,0,7);g.fill();g.fillStyle='#ff6fa8';g.beginPath();g.arc(w/2,h/2,w*0.32,0,7);g.fill();g.fillStyle='#fff';g.beginPath();g.arc(w/2,h/2,w*0.1,0,7);g.fill();`, 300, 300);
  const snow = await make(`g.fillStyle='#f6f6f6';g.fillRect(0,0,w,h);g.fillStyle='#ddd';g.beginPath();g.arc(w/2,h/2,w*0.42,0,7);g.fill();`, 200, 200);
  const bg = await make(`const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#ff9ec7');gr.addColorStop(0.55,'#ffd27a');gr.addColorStop(1,'#5fb85c');g.fillStyle=gr;g.fillRect(0,0,w,h);for(let i=0;i<40;i++){g.fillStyle='hsla('+(i*37)+',80%,60%,.7)';g.beginPath();g.arc((i*211)%w,(i*97)%(h*0.7),20+(i%5)*14,0,7);g.fill();}`, 1200, 900);
  await pg.close();
  const tmp = path.join(OUT, 'fixtures'); fs.mkdirSync(tmp, { recursive: true });
  for (const [n, d] of [['hero', hero], ['cup', cup], ['snow', snow], ['bg', bg]]) fs.writeFileSync(path.join(tmp, 'v2_' + n + '.png'), Buffer.from(d.split(',')[1], 'base64'));
  for (const vp of ['d1280', 'iphP']) {
    const { ctx, p } = await open(vp);
    await p.evaluate(() => localStorage.clear());
    await p.evaluate(() => AP.UI.show('scrCustom')); await sleep(300);
    for (const [slot, f] of [['hero', 'v2_hero.png'], ['gem', 'v2_cup.png'], ['snowball', 'v2_snow.png'], ['bg_spring', 'v2_bg.png']]) {
      try {
        const [fc] = await Promise.all([p.waitForEvent('filechooser', { timeout: 3000 }), p.evaluate(slot => { AP.UI._pickSlot = slot; document.getElementById('filePick').click(); }, slot)]);
        await fc.setFiles(path.join(tmp, f)); await sleep(900);
      } catch (e) { console.log('    pick failed', slot, e.message); }
    }
    await shot(p, `custom_screen_${vp}`);
    await p.evaluate(mk => { AP.UI.show('scrTitle'); AP.debug.startGame(); QA.freeze(); QA.adv(2); AP.debug.setBot(true, 0.7); QA.adv(8); AP.debug.setBot(false);
      const M = eval(mk), w = AP.Game.world; w.shield.on = true; const pb = w._newSnowball(700); pb.x = pb._bx = 700; pb.y = pb._py = 260; pb.lx = 700; pb.shadow = 0.5; pb.vy = 0; w.items.push(pb); }, MK);
    await shot(p, `custom_play_${vp}`);
    await p.evaluate(() => { const w = AP.Game.world; w.pup.air = true; w.action(); QA.adv(0.25); });
    await shot(p, `custom_air_${vp}`);
    await p.evaluate(() => localStorage.clear());
    await ctx.close();
  }
}

// a snowball aimed at a centred Sprocket: first frames of its fall vs the HUD score pill
async function hudfall() {
  const { ctx, p } = await open('d960', '&autostart=1');
  await p.evaluate(() => { QA.freeze(); QA.adv(2); QA.quiet(); QA.clear(); const w = AP.Game.world; QA.place(480); const pb = w._newSnowball(480); pb._A = 0; pb.x = pb._bx = 480; w._predictLand(pb); w.items.push(pb); });
  const imgs = [], L = [];
  for (let i = 0; i < 8; i++) { imgs.push(await grab(p, { x: 330, y: 0, width: 300, height: 200 })); L.push(i * 100 + 'ms y=' + (await p.evaluate(() => Math.round(AP.Game.world.items[0].y)))); await p.evaluate(() => QA.adv(0.1)); }
  await sheet('hud_fall', imgs, 8, 300, 200, L);
  await ctx.close();
}

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const want = process.argv.slice(2);
  const all = { screens, seasons, trans, motion, read, cb, haze, custom, hudfall };
  for (const [k, fn] of Object.entries(all)) if (!want.length || want.includes(k)) { console.log(k); try { await fn(); } catch (e) { console.log('  FAILED ' + k + ': ' + e.stack); } }
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no page errors');
  await browser.close();
})();
