// Visual QA capture for Kiko's Volcano Lagoon: every screen at 4 viewports, gameplay per weather level, banners,
// level crossfade, motion contact sheets (pickup, wrong-colour boop, colour change smoke + flower pop, dive, bonk + loose
// stars, windsock in gusts), star readability on all waters + colour-blind simulation, HUD crops, custom pictures.
// Output: tests/out/visual/*.png      Run: node tests/visual/capture.js [section ...]
//   sections: screens play events bursts lineup custom   (default: all)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
const FIX = path.join(OUT, 'fixtures');
fs.mkdirSync(FIX, { recursive: true });

const TOUCH = { isMobile: true, hasTouch: true };
const VIEWPORTS = {
  'desk': { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  'iphoneL': Object.assign({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 }, TOUCH),
  'iphoneP': Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }, TOUCH),
  'ipad': Object.assign({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 }, TOUCH)
};
const errs = [];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (p, name, opts) => { await p.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opts || {})); console.log('  ' + name); };
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(b, vp, q) {
  const ctx = await b.newContext(VIEWPORTS[vp]);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(vp + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(vp + ': ' + String(e)));
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.VL && VL.debug && VL.debug.mode !== 'boot', null, { timeout: 15000 });
  await installHelpers(p);
  return { ctx, p };
}

async function installHelpers(p) {
  await p.evaluate(() => {
    const G = VL.Game;
    window.QA = {
      advance(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } G.renderer.draw(G.mode); },
      clearFx() { G.renderer.fx.length = 0; G.renderer.texts.length = 0; G.renderer.banner = null; },
      keepAlive() { clearInterval(QA._ka); QA._ka = setInterval(() => { const w = G.world; if (w.hearts < 2) w.hearts = w.heartsMax; if (w.songTarget < 99 && w.state === 'playing') w.songTarget = 99; }, 100); },
      longSong() { G.world.songTarget = 99; },
      L() { const R = G.renderer; return { VW: R.VW, VH: R.VH, arena: R.layout.arena }; },
      rect() { const r = document.getElementById('game').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, VW: G.renderer.VW, VH: G.renderer.VH }; },
      note(x, y, kind, state) {
        const w = G.world; const n = { id: w._nextId++, x, y, kind, gold: false, t: 1, state: state || 'idle', life: 3, vx: 0, vy: 0, z: 0, vz: 0, _px: x, _py: y, recolor: 0 };
        w.notes.push(n); return n.id;
      },
      place(x, y, heading) { const s = G.world.hero; s.x = s._px = x; s.y = s._py = y; s.heading = heading || 0; s.facing = Math.cos(heading || 0) < 0 ? -1 : 1; }
    };
  });
}
async function clipL(p, x, y, w, h) {
  const r = await p.evaluate(() => QA.rect());
  const k = r.width / r.VW;
  w = Math.min(w, r.VW); h = Math.min(h, r.VH);
  x = Math.max(0, Math.min(r.VW - w, x)); y = Math.max(0, Math.min(r.VH - h, y));
  return { x: r.left + x * k, y: r.top + y * k, width: w * k, height: h * k };
}
// freeze in a given level (bot off, speed 0, banner done)
async function freeze(p, level) {
  await p.evaluate(l => { VL.debug.setBot(false); VL.debug.setSpeed(1); if (l != null) VL.debug.gotoLevel(l); }, level);
  await sleep(2300);
  await p.evaluate(() => { VL.debug.setSpeed(0); QA.clearFx(); });
}

async function sheet(b, name, title, imgs, dt, cols = 4) {
  const cp = await b.newPage({ viewport: { width: 1600, height: 400 } });
  await cp.setContent(`<html><body style="margin:0;background:#222;font:600 14px system-ui;color:#fff">
    <div style="padding:8px 12px;font-size:18px">${title} — ${imgs.length} frames${dt ? ', ' + Math.round(dt * 1000) + ' ms game-time apart' : ''}</div>
    <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:6px">
    ${imgs.map((d, i) => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/png;base64,${d.img || d}"><span style="position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px;border-radius:4px">${d.label || ('#' + i + ' +' + Math.round(i * dt * 1000) + 'ms')}</span></div>`).join('')}
    </div></body></html>`);
  await shot(cp, name, { fullPage: true });
  await cp.close();
}
async function burst(b, p, name, { frames = 8, dt = 0.06, region, setup, title, cols }) {
  const imgs = [];
  if (setup) await p.evaluate(setup);
  for (let i = 0; i < frames; i++) {
    if (i) await p.evaluate(t => QA.advance(t), dt); else await p.evaluate(() => QA.advance(1 / 120));
    await raf(p);
    const reg = typeof region === 'string' || typeof region === 'function' ? await p.evaluate(region) : region;
    imgs.push((await p.screenshot({ clip: await clipL(p, ...reg) })).toString('base64'));
  }
  await sheet(b, name, title || name, imgs, dt, cols);
}

// ---------------------------------------------------------------- sections
async function screens(b) {
  for (const vp of Object.keys(VIEWPORTS)) {
    console.log('screens @' + vp);
    let { ctx, p } = await open(b, vp);
    await sleep(2500);
    await shot(p, `screen_title_${vp}`);
    for (const [id, nm] of [['scrHow', 'how'], ['scrSettings', 'settings'], ['scrCustom', 'custom']]) {
      await p.evaluate(i => VL.UI.open(i, 'scrTitle'), id); await sleep(700);
      await shot(p, `screen_${nm}_${vp}`);
      const ov = await p.evaluate(i => { const e = document.querySelector('#' + i + ' .panel'); return { sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth }; }, id);
      console.log(`   ${nm} panel overflow`, JSON.stringify(ov));
      await p.evaluate(() => VL.UI.back()); await sleep(400);
    }
    await ctx.close();
    ({ ctx, p } = await open(b, vp, '&autostart=1&bot=1'));
    await sleep(900); await shot(p, `play_banner_${vp}`);
    await sleep(5000); await shot(p, `play_sunny_${vp}`);
    await p.evaluate(() => VL.Game.pause()); await sleep(600);
    await shot(p, `screen_pause_${vp}`);
    await p.evaluate(() => VL.Game.resume()); await sleep(800);
    await p.evaluate(() => { const w = VL.debug.world; w.score = 1234; w.level = 2; VL.Game.run.notes = 31; VL.Game.run.longest = 14; w._die(); });
    await sleep(2400);
    await shot(p, `screen_over_${vp}`);
    await ctx.close();
  }
}

async function play(b) {
  for (const vp of Object.keys(VIEWPORTS)) {
    for (let lv = 0; lv < 4; lv++) {
      const { ctx, p } = await open(b, vp, `&autostart=1&bot=1&speed=3&level=${lv}`);
      await p.evaluate(() => { QA.keepAlive(); });
      await sleep(vp === 'desk' ? 14000 : 9000);
      const st = await p.evaluate(() => VL.debug.getState());
      console.log(`   ${vp} lv${lv} trail=${st.trail} state=${st.state} color=${st.color}`);
      await p.evaluate(() => VL.debug.setSpeed(0)); await raf(p);
      await shot(p, `level${lv}_${vp}`);
      // check: any overlay text drawn over Kiko? (renderer.texts boxes vs hero)
      const hit = await p.evaluate(() => { const R = VL.Game.renderer, s = VL.debug.world.hero; return R.texts.filter(t => Math.abs(t.x - s.x) < 80 && Math.abs(t.y - s.y) < 40).map(t => t.text); });
      if (hit.length) console.log('   TEXT NEAR KIKO', vp, lv, hit);
      await ctx.close();
    }
  }
  const { ctx, p } = await open(b, 'desk', '&autostart=1&bot=1&speed=3&debug=1');
  await p.evaluate(() => QA.keepAlive()); await sleep(8000); await shot(p, 'level0_debug_desk'); await ctx.close();
}

async function events(b) {
  for (const vp of ['desk', 'iphoneP', 'iphoneL']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    for (let lv = 0; lv < 4; lv++) {
      await p.evaluate(l => { VL.debug.setBot(false); VL.debug.setSpeed(0); VL.debug.gotoLevel(l); QA.advance(0.6); }, lv); await raf(p);
      await shot(p, `banner${lv}_${vp}`);
    }
    await p.evaluate(() => { VL.debug.gotoLevel(4); QA.advance(0.6); }); await raf(p); await shot(p, `banner_lap2_${vp}`);
    // crossfade sheet: 0→1, 1→2, 2→3, 3→0 at 0.15 / 0.35 / 0.55 s
    const imgs = [];
    for (const [f, t] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      await p.evaluate(f => { VL.debug.gotoLevel(f); QA.advance(2.5); QA.clearFx(); }, f);
      await p.evaluate(t => { VL.debug.gotoLevel(t); QA.advance(0.15); }, t);
      for (const tt of [0.15, 0.35, 0.55]) {
        await raf(p);
        imgs.push({ label: `${f}→${t} +${tt}s`, img: (await p.screenshot()).toString('base64') });
        await p.evaluate(() => QA.advance(0.2));
      }
    }
    await sheet(b, `crossfade_${vp}`, 'Level crossfade', imgs, 0, 3);
    // a colour-change call-out in context
    await p.evaluate(() => { VL.debug.gotoLevel(0); QA.advance(2.5); VL.debug.setBot(true, 1); QA.longSong(); QA.advance(8); QA.clearFx(); const w = VL.debug.world; w.colorLeft = 1; });
    for (let i = 0; i < 40; i++) { const c = await p.evaluate(() => { QA.advance(0.1); return VL.debug.world.colorChanges; }); if (i > 0 && await p.evaluate(() => VL.Game.renderer.texts.some(t => /New colour/.test(t.text)))) break; }
    await p.evaluate(() => QA.advance(0.3)); await raf(p); await shot(p, `colorcall_${vp}`);
    // song complete + cleared
    await p.evaluate(() => { const w = VL.debug.world; VL.debug.setBot(true, 1); w.songTarget = w.song + 1; QA.advance(6); });
    const st = await p.evaluate(() => VL.debug.getState());
    if (st.state !== 'cleared') await p.evaluate(() => VL.debug.world._clear());
    await p.evaluate(() => QA.advance(0.35)); await raf(p); await shot(p, `songdone_${vp}`);
    await p.evaluate(() => QA.advance(0.8)); await raf(p); await shot(p, `cleared_${vp}`);
    await p.evaluate(() => { const w = VL.debug.world; VL.debug.setBot(false); w.hearts = 0; w._die(); QA.advance(0.3); }); await raf(p); await shot(p, `dead_${vp}`);
    await ctx.close();
  }
}

async function bursts(b) {
  const { ctx, p } = await open(b, 'desk', '&autostart=1');
  await freeze(p, 0);
  const near = (w, h) => `(()=>{const s=VL.debug.world.hero; return [s.x-${w / 2}, s.y-${h / 2 + 20}, ${w}, ${h}];})()`;
  // medium parade for context
  await p.evaluate(() => { VL.debug.setBot(true, 1); QA.longSong(); QA.advance(10); VL.debug.setBot(false); VL.debug.world.notes.length = 0; QA.clearFx(); const A = VL.debug.world.arena; QA.place((A.x0 + A.x1) / 2 - 100, (A.y0 + A.y1) / 2, 0); VL.debug.world.setDir(1, 0); QA.advance(0.4); VL.debug.world.hero.flip = 1; });
  // pickup
  await burst(b, p, 'burst_pickup', { title: 'Matching star pickup (ring, sparks, +points, joins parade)', dt: 0.06, frames: 8, region: near(300, 220),
    setup: `(()=>{const w=VL.debug.world,s=w.hero; w.notes.length=0; QA.note(s.x+Math.cos(s.heading)*40, s.y+Math.sin(s.heading)*40, w.color);})()` });
  // wrong colour boop
  await p.evaluate(() => QA.advance(0.5));
  await burst(b, p, 'burst_boop', { title: 'Wrong-colour star: Boop! (skids away, Kiko wobbles)', dt: 0.06, frames: 12, region: near(360, 260),
    setup: `(()=>{const w=VL.debug.world,s=w.hero; w.notes.length=0; QA.note(s.x+Math.cos(s.heading)*36, s.y+Math.sin(s.heading)*36, (w.color+1)%4);})()` });
  // colour change: smoke from Old Puff + flower pop (whole screen, since the volcano is on the top shore)
  await p.evaluate(() => { QA.advance(0.6); QA.clearFx(); });
  await burst(b, p, 'burst_color', { title: 'Colour change: Old Puff smoke + flower pop + call-out (whole screen)', dt: 0.12, frames: 8,
    region: `(()=>{const L=QA.L(); return [0,0,L.VW,L.VH];})()`,
    setup: `(()=>{const w=VL.debug.world,s=w.hero; w.notes.length=0; w.colorLeft=1; QA.note(s.x+Math.cos(s.heading)*40, s.y+Math.sin(s.heading)*40, w.color);})()` });
  await p.evaluate(() => { QA.clearFx(); });
  // close-up of the flower pop
  await burst(b, p, 'burst_flower', { title: 'Flower pop close-up (colour change)', dt: 0.05, frames: 8, region: near(160, 130),
    setup: `(()=>{const w=VL.debug.world,s=w.hero; w.notes.length=0; w.colorLeft=1; QA.note(s.x+Math.cos(s.heading)*30, s.y+Math.sin(s.heading)*30, w.color);})()` });
  // smoke close-up
  const volc = await p.evaluate(() => VL.Game.renderer._volc);
  console.log('   volcano', JSON.stringify(volc));
  if (volc) {
    await burst(b, p, 'burst_smoke', { title: 'Old Puff smoke close-up', dt: 0.12, frames: 8, region: [volc.x - 140, volc.y - 120, 280, 220],
      setup: `(()=>{QA.clearFx(); VL.Game.renderer.smoke((VL.debug.world.color+1)%4);})()` });
  }
  // dive
  await p.evaluate(() => { const w = VL.debug.world, A = w.arena; QA.advance(1.5); QA.clearFx(); w.hero.flip = 1; QA.place((A.x0 + A.x1) / 2 - 100, (A.y0 + A.y1) / 2, 0); w.setDir(1, 0); w.notes.length = 0; QA.advance(0.1); });
  await burst(b, p, 'burst_dive', { title: 'Dive under the water and back up', dt: 0.06, frames: 14, region: near(220, 170), cols: 7,
    setup: `(()=>{const w=VL.debug.world; w.hero.flip=1; w.action();})()` });
  // dive under own parade
  await p.evaluate(() => { const w = VL.debug.world; QA.advance(3.5); });
  // bonk
  await p.evaluate(() => { const w = VL.debug.world; if (w.trail.length < 10) { VL.debug.setBot(true, 1); QA.longSong(); QA.advance(14); VL.debug.setBot(false); } w.notes.length = 0; QA.advance(0.3); QA.clearFx(); });
  await burst(b, p, 'burst_bonk', { title: 'Bonk: Boing!, parade breaks, loose stars drift (and blink)', dt: 0.12, frames: 12,
    region: near(520, 380),
    setup: `(()=>{const w=VL.debug.world; const n=w.trail.length; if (n > w.cfg.safeNeck + 1) w._bonk(Math.max(w.cfg.safeNeck, Math.floor(n/2)));})()` });
  await p.evaluate(() => QA.advance(1.6)); await raf(p);
  await shot(p, 'loose_late_desk', { clip: await clipL(p, ...(await p.evaluate(() => { const s = VL.debug.world.hero; return [s.x - 300, s.y - 220, 600, 440]; }))) });
  // windsock in gusts (windy level)
  await freeze(p, 2);
  const socks = await p.evaluate(() => VL.Game.renderer._socks);
  console.log('   socks', JSON.stringify(socks));
  const imgs = [];
  await p.evaluate(() => { VL.debug.setBot(true, 1); QA.keepAlive(); });
  for (let i = 0; i < 12; i++) {
    await p.evaluate(() => QA.advance(1.2)); await raf(p);
    const wd = await p.evaluate(() => VL.debug.world.wind);
    const so = socks[0] || { x: 100, y: 300, s: 84 };
    imgs.push({ label: `t+${(i * 1.2).toFixed(1)}s wind ${wd.x.toFixed(0)},${wd.y.toFixed(0)} s=${wd.strength.toFixed(0)}`, img: (await p.screenshot({ clip: await clipL(p, so.x - 80, so.y - 110, 200, 140) })).toString('base64') });
  }
  await sheet(b, 'burst_windsock', 'Windsock following the gusts (1.2 s apart)', imgs, 0, 6);
  await raf(p); await shot(p, 'windy_full_desk');
  await ctx.close();
}

async function lineup(b) {
  const FILT = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>';
  const { ctx, p } = await open(b, 'desk', '&autostart=1');
  await p.evaluate(s => document.body.insertAdjacentHTML('beforeend', s), FILT);
  const rows = [], full = [];
  for (let lv = 0; lv < 4; lv++) {
    await freeze(p, lv);
    await p.evaluate(() => {
      const w = VL.debug.world, A = w.arena, cy = (A.y0 + A.y1) / 2;
      w.notes.length = 0; w.trail.length = 0; VL.debug.setColor(1);
      const x0 = (A.x0 + A.x1) / 2 - 250;
      for (let k = 0; k < 4; k++) QA.note(x0 + k * 60, cy, k);
      for (let k = 0; k < 4; k++) w.trail.push({ x: x0 + 300 + k * 30 + 120, y: cy + 50, kind: k, gold: false, z: 0, phase: 0, pop: 0, worth: 1, _px: x0 + 420 + k * 30, _py: cy + 50 });
      QA.place(x0 + 300, cy + 10, 0);
      QA.advance(1 / 60);
    });
    for (const f of ['none', 'grayscale(1)', 'url(#deut)', 'url(#prot)']) {
      await p.evaluate(f => { document.getElementById('game').style.filter = f; }, f); await raf(p);
      const reg = await p.evaluate(() => { const A = VL.debug.world.arena; return [(A.x0 + A.x1) / 2 - 290, (A.y0 + A.y1) / 2 - 70, 640, 150]; });
      rows.push({ label: `level ${lv} · ${f}`, img: (await p.screenshot({ clip: await clipL(p, ...reg) })).toString('base64') });
      if (lv === 0 || lv === 3) full.push({ label: `level ${lv} · ${f}`, img: (await p.screenshot({ clip: await clipL(p, 0, 0, 1280, 720) })).toString('base64') });
    }
    await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
    await p.evaluate(() => { const w = VL.debug.world; w.hearts = 2; w.song = 6; w.score = 4820; w.colorLeft = 2; w.hero.flip = 0.55; QA.advance(1 / 60); });
    await raf(p);
    await shot(p, `hud_level${lv}_desk`, { clip: await clipL(p, 0, 0, 1280, 110) });
  }
  await sheet(b, 'lineup_colorblind', 'Stars pink/yellow/purple/green (yellow = current), parade, Kiko · per level & filter', rows, 0, 2);
  await sheet(b, 'colorblind_full', 'Gameplay frames under colour-blind filters', full, 0, 2);
  // HUD badge per colour under filters
  const badge = [];
  await freeze(p, 0);
  for (let k = 0; k < 4; k++) {
    await p.evaluate(k => { VL.debug.setColor(k); VL.debug.world.colorLeft = 2; QA.advance(1 / 60); }, k);
    for (const f of ['none', 'grayscale(1)', 'url(#deut)', 'url(#prot)']) {
      await p.evaluate(f => { document.getElementById('game').style.filter = f; }, f); await raf(p);
      badge.push({ label: `colour ${k} · ${f}`, img: (await p.screenshot({ clip: await clipL(p, 0, 0, 420, 100) })).toString('base64') });
    }
  }
  await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
  await sheet(b, 'badge_colorblind', 'HUD colour badge per colour and filter', badge, 0, 4);
  await ctx.close();
  for (const vp of ['iphoneP', 'iphoneL', 'ipad']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    for (const lv of [0, 3]) {
      await freeze(p, lv);
      await p.evaluate(() => { const w = VL.debug.world; w.hearts = 2; w.song = 6; w.score = 14820; w.colorLeft = 2; QA.advance(1 / 60); });
      await raf(p);
      const L = await p.evaluate(() => QA.L());
      await shot(p, `hud_level${lv}_${vp}`, { clip: await clipL(p, 0, 0, L.VW, 150) });
    }
    await ctx.close();
  }
}

async function makeFixtures(p) {
  const data = await p.evaluate(() => {
    const out = {};
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    { const [c, g] = mk(1600, 1000);
      let gr = g.createLinearGradient(0, 0, 0, 500); gr.addColorStop(0, '#5f9fe0'); gr.addColorStop(1, '#e8f2ff'); g.fillStyle = gr; g.fillRect(0, 0, 1600, 1000);
      gr = g.createLinearGradient(0, 480, 0, 1000); gr.addColorStop(0, '#7fbf4a'); gr.addColorStop(1, '#2f5a1c'); g.fillStyle = gr; g.fillRect(0, 480, 1600, 520);
      for (let i = 0; i < 30; i++) { g.fillStyle = ['#ff6f9a', '#ffd23f', '#b48cff', '#8fe05a'][i % 4]; g.beginPath(); g.arc(rnd() * 1600, 520 + rnd() * 460, 6 + rnd() * 10, 0, 7); g.fill(); }
      out.photo_bg = c.toDataURL('image/jpeg', 0.85); }
    { const [c, g] = mk(600, 800);
      g.fillStyle = '#7a8c5a'; g.fillRect(0, 0, 600, 800);
      g.fillStyle = '#c98a4a'; g.beginPath(); g.ellipse(300, 420, 210, 240, 0, 0, 7); g.fill();
      g.fillStyle = '#222'; g.beginPath(); g.arc(230, 380, 26, 0, 7); g.arc(370, 380, 26, 0, 7); g.fill();
      out.photo_pet = c.toDataURL('image/jpeg', 0.88); }
    { const [c, g] = mk(300, 300);
      g.fillStyle = '#6aa04a'; g.strokeStyle = '#3a5a2a'; g.lineWidth = 10; g.beginPath();
      for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 60 : 140; g.lineTo(150 + Math.cos(a) * r, 150 + Math.sin(a) * r); }
      g.closePath(); g.fill(); g.stroke();
      out.star_png = c.toDataURL('image/png'); }
    return out;
  });
  const files = {};
  for (const [k, v] of Object.entries(data)) {
    const f = path.join(FIX, k + (v.startsWith('data:image/png') ? '.png' : '.jpg'));
    fs.writeFileSync(f, Buffer.from(v.split(',')[1], 'base64')); files[k] = f;
  }
  return files;
}

async function custom(b) {
  for (const vp of ['desk', 'iphoneP']) {
    const { ctx, p } = await open(b, vp);
    const F = await makeFixtures(p);
    await p.evaluate(() => VL.UI.open('scrCustom', 'scrTitle')); await sleep(500);
    for (const [slot, file] of [['hero', F.photo_pet], ['note', F.star_png], ['bg_sunny', F.photo_bg]]) {
      await p.evaluate(s => { VL.UI._pickSlot = s; }, slot);
      await p.setInputFiles('#filePick', file);
      await p.waitForFunction(() => /saved|Could not|use/i.test(document.getElementById('toast').textContent) && !/Saving/.test(document.getElementById('toast').textContent), null, { timeout: 10000 }).catch(() => console.log('   no toast for ' + slot));
      console.log('   ' + slot + ': ' + await p.evaluate(() => document.getElementById('toast').textContent));
    }
    await sleep(600); await shot(p, `custom_screen_${vp}`);
    await p.evaluate(() => VL.UI.back()); await sleep(1200); await shot(p, `custom_title_${vp}`);
    await p.evaluate(() => VL.debug.startGame()); await sleep(300);
    await p.evaluate(() => { VL.debug.setBot(true, 1); QA.keepAlive(); VL.debug.setSpeed(3); });
    await sleep(8000);
    await p.evaluate(() => VL.debug.setSpeed(0)); await raf(p);
    await shot(p, `custom_play_${vp}`);
    await p.evaluate(() => { VL.debug.setSpeed(1); VL.debug.gotoLevel(1); }); await sleep(2500);
    await shot(p, `custom_play_rain_${vp}`);
    await ctx.close();
  }
}

(async () => {
  const want = process.argv.slice(2);
  const run = n => !want.length || want.includes(n);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  try {
    if (run('screens')) await screens(b);
    if (run('play')) await play(b);
    if (run('events')) await events(b);
    if (run('bursts')) await bursts(b);
    if (run('lineup')) await lineup(b);
    if (run('custom')) await custom(b);
  } catch (e) { console.error('CAPTURE FAILED', e); errs.push(String(e)); }
  await b.close();
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
})();
