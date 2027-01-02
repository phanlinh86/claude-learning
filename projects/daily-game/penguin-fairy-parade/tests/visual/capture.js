// Visual QA capture for Tuck's Egg Parade: every screen at 4 viewports, every chapter in play, chapter banners, the
// golden-egg sequence (Lumi flies, warning ring, spawn, roll, blink, hide), the hatch finale, the page turn, a bonk with
// rolling loose eggs, egg readability per floor + colour-blind simulation, HUD crops, custom pictures.
// Output: tests/out/visual/*.png      Run: node tests/visual/capture.js [section ...]
//   sections: screens play banners gold hatch page bonk lineup custom   (default: all)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
const FIX = path.join(OUT, 'fixtures');
fs.mkdirSync(FIX, { recursive: true });

const TOUCH = { isMobile: true, hasTouch: true };
const VIEWPORTS = {
  desk: { viewport: { width: 960, height: 540 }, deviceScaleFactor: 1 },
  iphoneL: Object.assign({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 }, TOUCH),
  iphoneP: Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }, TOUCH),
  ipad: Object.assign({ viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2 }, TOUCH)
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
  await p.waitForFunction(() => window.TE && TE.debug && TE.debug.mode !== 'boot', null, { timeout: 15000 });
  await installHelpers(p);
  return { ctx, p };
}

async function installHelpers(p) {
  await p.evaluate(() => {
    const G = TE.Game;
    window.QA = {
      advance(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } G.renderer.draw(G.mode); },
      clearFx() { G.renderer.fx.length = 0; G.renderer.texts.length = 0; G.renderer.banner = null; },
      keepAlive() { clearInterval(QA._ka); QA._ka = setInterval(() => { const w = G.world; if (w.hearts < 2) w.hearts = w.heartsMax; if (w.songTarget < 99 && w.state === 'playing') w.songTarget = 99; }, 100); },
      immortal() { const w = G.world; w.songTarget = 99; w.hearts = w.heartsMax = Math.max(w.heartsMax, 3); },
      L() { const R = G.renderer; return { VW: R.VW, VH: R.VH, arena: R.layout.arena, nest: R._volc, lumi: R._lumi && { x: R._lumi.x, y: R._lumi.y }, badge: R._badgeAt, act: R.layout.act }; },
      rect() { const r = document.getElementById('game').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, VW: G.renderer.VW, VH: G.renderer.VH }; },
      note(x, y, kind, state) {
        const w = G.world; const n = { id: w._nextId++, x, y, kind, gold: false, worth: 1, t: 1, state: state || 'idle', life: 3, vx: 0, vy: 0, z: 0, vz: 0, heading: 0, rot: 0, _px: x, _py: y };
        w.notes.push(n); return n.id;
      },
      place(x, y, heading) { const s = G.world.hero; s.x = s._px = x; s.y = s._py = y; s.heading = heading || 0; s.facing = Math.cos(heading || 0) < 0 ? -1 : 1; },
      grow(n) { const w = G.world; w.songTarget = 99; for (let i = 0; i < n; i++) { const s = w.hero; w._pick({ x: s.x, y: s.y, kind: i % 4, state: 'idle' }); } }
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
async function freeze(p, level) {
  await p.evaluate(l => { TE.debug.setBot(false); TE.debug.setSpeed(1); if (l != null) TE.debug.gotoLevel(l); }, level);
  await sleep(300);
  await p.evaluate(() => { TE.debug.setSpeed(0); QA.advance(2.2); QA.clearFx(); });
}

async function sheet(b, name, title, imgs, dt, cols = 4) {
  const cp = await b.newPage({ viewport: { width: 1600, height: 400 } });
  await cp.setContent(`<html><body style="margin:0;background:#222;font:600 14px system-ui;color:#fff">
    <div style="padding:8px 12px;font-size:18px">${title} — ${imgs.length} frames${dt ? ', ' + Math.round(dt * 1000) + ' ms game-time apart' : ''}</div>
    <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:6px">
    ${imgs.map((d, i) => `<div><div style="padding:1px 4px;font-size:12px">${d.label || ('#' + i + ' +' + Math.round(i * dt * 1000) + 'ms')}</div><img style="width:100%;display:block" src="data:image/jpeg;base64,${d.img || d}"></div>`).join('')}
    </div></body></html>`);
  await shot(cp, name, { fullPage: true });
  await cp.close();
}
async function burst(b, p, name, { frames = 8, dt = 0.06, region, setup, title, cols, label }) {
  const imgs = [];
  if (setup) await p.evaluate(setup);
  for (let i = 0; i < frames; i++) {
    if (i) await p.evaluate(t => QA.advance(t), dt); else await p.evaluate(() => QA.advance(1 / 120));
    await raf(p);
    const reg = typeof region === 'string' ? await p.evaluate(region) : region;
    const img = (await p.screenshot({ clip: await clipL(p, ...reg), scale: 'css', type: 'jpeg', quality: 88 })).toString('base64');
    imgs.push(label ? { img, label: await p.evaluate(label) + ' #' + i } : img);
  }
  await sheet(b, name, title || name, imgs, dt, cols);
}
const near = (w, h, dy = 20) => `(()=>{const s=TE.debug.world.hero; return [s.x-${w / 2}, s.y-${h / 2 + dy}, ${w}, ${h}];})()`;
const FULL = `(()=>{const L=QA.L(); return [0,0,L.VW,L.VH];})()`;

// ---------------------------------------------------------------- sections
async function screens(b) {
  for (const vp of Object.keys(VIEWPORTS)) {
    console.log('screens @' + vp);
    let { ctx, p } = await open(b, vp);
    await sleep(2500);
    await shot(p, `screen_title_${vp}`);
    for (const [id, nm] of [['scrHow', 'how'], ['scrSettings', 'settings'], ['scrCustom', 'custom']]) {
      await p.evaluate(i => TE.UI.open(i, 'scrTitle'), id); await sleep(700);
      await shot(p, `screen_${nm}_${vp}`);
      const ov = await p.evaluate(i => { const e = document.querySelector('#' + i + ' .panel'); return e ? { sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth } : null; }, id);
      console.log(`   ${nm} panel overflow`, JSON.stringify(ov));
      await p.evaluate(() => TE.UI.back()); await sleep(400);
    }
    await ctx.close();
    ({ ctx, p } = await open(b, vp, '&autostart=1&bot=1'));
    await sleep(900); await shot(p, `play_banner_${vp}`);
    await sleep(5000); await shot(p, `play_ring_${vp}`);
    await p.evaluate(() => TE.Game.pause()); await sleep(600);
    await shot(p, `screen_pause_${vp}`);
    await p.evaluate(() => TE.Game.resume()); await sleep(800);
    await p.evaluate(() => { const w = TE.debug.world; w.score = 1234; w.level = 2; TE.Game.run.notes = 31; TE.Game.run.golds = 2; TE.Game.run.longest = 14; w._die(); });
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
      await sleep(9000);
      const st = await p.evaluate(() => TE.debug.getState());
      console.log(`   ${vp} lv${lv} trail=${st.trail} state=${st.state} level=${st.level}`);
      await p.evaluate(() => TE.debug.setSpeed(0)); await raf(p);
      await shot(p, `level${lv}_${vp}`);
      const hit = await p.evaluate(() => { const R = TE.Game.renderer, s = TE.debug.world.hero; return R.texts.filter(t => Math.abs(t.x - s.x) < 90 && Math.abs(t.y - s.y) < 50).map(t => t.text); });
      if (hit.length) console.log('   TEXT NEAR TUCK', vp, lv, hit);
      await ctx.close();
    }
  }
  const { ctx, p } = await open(b, 'desk', '&autostart=1&bot=1&speed=3&debug=1');
  await p.evaluate(() => QA.keepAlive()); await sleep(8000); await shot(p, 'level0_debug_desk'); await ctx.close();
  const o = await open(b, 'iphoneP', '&autostart=1&bot=1&speed=3&debug=1');
  await o.p.evaluate(() => QA.keepAlive()); await sleep(8000); await shot(o.p, 'level0_debug_iphoneP'); await o.ctx.close();
}

async function banners(b) {
  for (const vp of ['desk', 'iphoneP', 'iphoneL']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    await p.evaluate(() => { TE.debug.setBot(false); TE.debug.setSpeed(0); });
    for (let lv = 0; lv < 4; lv++) {
      await p.evaluate(l => { TE.debug.gotoLevel(l); QA.advance(1.2); }, lv); await raf(p);
      await shot(p, `banner${lv}_${vp}`);
    }
    await p.evaluate(() => { TE.debug.gotoLevel(4); QA.advance(1.2); }); await raf(p); await shot(p, `banner_lap2_${vp}`);
    await ctx.close();
  }
}

// golden egg: Lumi flies out, warning ring, spawn, rolls away, blinks, hides; full frame + close-ups
async function gold(b) {
  for (const vp of ['desk', 'iphoneP', 'iphoneL', 'ipad']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    await freeze(p, vp === 'desk' ? 0 : 3);
    await p.evaluate(() => { TE.debug.setBot(true, 0.3); QA.immortal(); QA.grow(5); QA.advance(2); TE.debug.setBot(false); QA.clearFx(); TE.debug.world._goldNext = 999; });
    const lab = `(()=>{const w=TE.debug.world,g=w.goldNow();return w.goldWarn?'warn '+w.goldWarn.t.toFixed(2):g?g.state+' life '+g.life.toFixed(1):'none'})()`;
    await burst(b, p, `gold_warn_${vp}`, { title: `Lumi flies out + warning ring + spawn (${vp})`, dt: 0.15, frames: 12, cols: vp === 'iphoneP' ? 6 : 4, region: FULL, label: lab,
      setup: `TE.debug.goldNow(true)` });
    // roll: steer Tuck toward the egg so it flees
    await burst(b, p, `gold_roll_${vp}`, { title: `Golden egg rolling away from Tuck (${vp})`, dt: 0.3, frames: 8, cols: 4, region: FULL, label: lab,
      setup: `(()=>{const w=TE.debug.world,g=w.goldNow(); if(g) w.setTarget(g.x,g.y);})()` });
    if (vp === 'desk') {
      const zoom = `(()=>{const g=TE.debug.world.goldNow(); const s=TE.debug.world.hero; return g?[g.x-80,g.y-80,160,140]:[s.x-80,s.y-80,160,140];})()`;
      await burst(b, p, `gold_roll_zoom`, { title: 'Golden egg roll close-up (rot / wobble)', dt: 0.05, frames: 16, cols: 8, region: zoom, label: `(()=>{const g=TE.debug.world.goldNow();return g?'rot '+(g.rot||0).toFixed(1)+' v '+Math.round(Math.hypot(g.vx||0,g.vy||0)):'-'})()`,
        setup: `(()=>{const w=TE.debug.world; w.setTarget(null); const g=w.goldNow(); if(g){ w.hero.x=w.hero._px=g.x-150; w.hero.y=w.hero._py=g.y; w.hero.heading=0; w.setTarget(g.x,g.y);} })()` });
    }
    if (vp === 'desk' || vp === 'iphoneP') {   // warning ring close-up on the moss
      await p.evaluate(() => { QA.advance(1.5); QA.clearFx(); const w = TE.debug.world; const g = w.goldNow(); if (g) w.notes.splice(w.notes.indexOf(g), 1); w.goldWarn = null; });
      await burst(b, p, `gold_warnzoom_${vp}`, { title: `Warning ring close-up (${vp})`, dt: 0.15, frames: 10, cols: 5, label: lab,
        region: `(()=>{const w=TE.debug.world,W=w.goldWarn,g=w.goldNow(); const o=W||g||w.hero; return [o.x-110,o.y-110,220,180];})()`, setup: `TE.debug.goldNow(true)` });
    }
    // blink + hide: a fresh golden egg far from Tuck, fast-forward its life
    await p.evaluate(() => {
      QA.advance(0.2); const w = TE.debug.world; let g = w.goldNow(); if (g) w.notes.splice(w.notes.indexOf(g), 1); w.goldWarn = null;
      g = w.spawnGold(true); const A = w.arena; if (g) { g.x = g._px = (A.x0 + A.x1) / 2; g.y = g._py = (A.y0 + A.y1) / 2; g.life = 2.3; g.state = 'flee'; }
      QA.place(A.x0 + 60, A.y1 - 60, Math.PI); w.trail.length = Math.min(w.trail.length, 2); w.setTarget(A.x0 + 60, A.y0 + 80);
    });
    await burst(b, p, `gold_hide_${vp}`, { title: `Blink (last 2 s) → Lumi twinkles it back (${vp})`, dt: 0.2, frames: 16, cols: vp === 'iphoneP' ? 8 : 4, region: FULL, label: lab });
    await ctx.close();
  }
}

// chapter-end hatch finale: full-screen strip + a close-up of the first eggs
async function hatch(b) {
  for (const vp of ['desk', 'iphoneP', 'iphoneL']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    await freeze(p, 0);
    await p.evaluate(() => { TE.debug.setBot(true, 1); QA.immortal(); QA.grow(10); QA.advance(5); TE.debug.setBot(false); QA.clearFx(); const w = TE.debug.world; w.notes.length = 0; w._goldNext = 999; w.trail[2].gold = true; w.trail[2].worth = 5; });
    const lab = `(()=>{const R=TE.Game.renderer;return 'hatch fx '+R.fx.filter(f=>f.k==='hatch').length+' state '+TE.debug.world.state})()`;
    await burst(b, p, `hatch_${vp}`, { title: `Hatch finale: wobble → crack → chick → flies to the nest (${vp})`, dt: 0.2, frames: 16, cols: vp === 'iphoneP' ? 8 : 4, region: FULL, label: lab,
      setup: `TE.debug.world._clear()` });
    if (vp === 'desk') {
      await p.evaluate(() => { TE.debug.gotoLevel(0); QA.advance(2.5); TE.debug.setBot(true, 1); QA.immortal(); QA.grow(8); QA.advance(4); TE.debug.setBot(false); QA.clearFx(); TE.debug.world.notes.length = 0; });
      await burst(b, p, `hatch_zoom`, { title: 'Hatch close-up around Tuck (tail eggs)', dt: 0.08, frames: 16, cols: 8, region: near(320, 240, 0),
        setup: `TE.debug.world._clear()` });
    }
    await ctx.close();
  }
}

// page turn between chapters
async function page(b) {
  for (const vp of ['desk', 'iphoneP', 'iphoneL']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    const imgs = [];
    for (const [f, t] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      await p.evaluate(f => { TE.debug.setBot(false); TE.debug.setSpeed(0); TE.debug.gotoLevel(f); QA.advance(2.5); QA.clearFx(); }, f);
      await p.evaluate(t => { TE.debug.gotoLevel(t); QA.advance(0.05); }, t);
      for (const tt of [0.05, 0.3, 0.55, 0.8, 1.05]) {
        await raf(p);
        imgs.push({ label: `${f}→${t} +${tt.toFixed(2)}s vis.t=${(await p.evaluate(() => TE.Game.renderer.vis.t)).toFixed(2)}`, img: (await p.screenshot({ scale: 'css', type: 'jpeg', quality: 85 })).toString('base64') });
        await p.evaluate(() => QA.advance(0.25));
      }
    }
    await sheet(b, `pageturn_${vp}`, 'Page turn between chapters', imgs, 0, 5);
    await ctx.close();
  }
}

async function bonk(b) {
  for (const lv of [0, 2, 3]) {
    const { ctx, p } = await open(b, 'desk', '&autostart=1');
    await freeze(p, lv);
    await p.evaluate(() => { TE.debug.setBot(true, 1); QA.immortal(); QA.grow(14); QA.advance(6); TE.debug.setBot(false); const w = TE.debug.world; w.notes.length = 0; w._goldNext = 999; w.hearts = 3; QA.advance(0.3); QA.clearFx(); });
    await burst(b, p, `bonk_l${lv}`, { title: `Bonk: Boing!, parade breaks, loose eggs roll + blink (chapter ${lv})`, dt: 0.2, frames: 16, cols: 4, region: near(600, 420),
      label: `(()=>{const w=TE.debug.world;return 'parade '+w.trail.length+' loose '+w.notes.filter(n=>n.state==='loose').length})()`,
      setup: `(()=>{const w=TE.debug.world; const n=w.trail.length; w._bonk(Math.max(w.cfg.safeNeck||4, Math.floor(n/2)));})()` });
    await ctx.close();
  }
  const { ctx, p } = await open(b, 'iphoneP', '&autostart=1');
  await freeze(p, 1);
  await p.evaluate(() => { TE.debug.setBot(true, 1); QA.immortal(); QA.grow(12); QA.advance(6); TE.debug.setBot(false); const w = TE.debug.world; w.notes.length = 0; w._goldNext = 999; w.hearts = 3; QA.advance(0.3); QA.clearFx(); });
  await burst(b, p, `bonk_iphoneP`, { title: 'Bonk on phone portrait', dt: 0.25, frames: 8, cols: 8, region: FULL,
    setup: `(()=>{const w=TE.debug.world; w._bonk(Math.max(w.cfg.safeNeck||4, Math.floor(w.trail.length/2)));})()` });
  await ctx.close();
}

async function lineup(b) {
  const FILT = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>';
  const { ctx, p } = await open(b, 'desk', '&autostart=1');
  await p.evaluate(s => document.body.insertAdjacentHTML('beforeend', s), FILT);
  const rows = [];
  for (let lv = 0; lv < 4; lv++) {
    await freeze(p, lv);
    await p.evaluate(() => {
      const w = TE.debug.world, A = w.arena, cy = (A.y0 + A.y1) / 2;
      w.notes.length = 0; w.trail.length = 0; w._goldNext = 999;
      const x0 = (A.x0 + A.x1) / 2 - 250;
      for (let k = 0; k < 4; k++) QA.note(x0 + k * 60, cy, k);
      QA.note(x0 + 4 * 60, cy, 1, 'loose');
      const gid = QA.note(x0 + 5 * 60, cy, 0, 'flee'); const gn = w.notes.find(n => n.id === gid); gn.gold = true; gn._g = true; gn.life = 8;
      QA.place(x0 + 420, cy + 60, 0);
      for (let k = 0; k < 4; k++) w.trail.push({ x: x0 + 380 - k * 34, y: cy + 60, kind: k, z: 0, phase: 0, pop: 0, worth: 1, rock: 0, _px: x0 + 380 - k * 34, _py: cy + 60 });
      QA.advance(1 / 120);
    });
    for (const f of ['none', 'grayscale(1)', 'url(#deut)', 'url(#prot)']) {
      await p.evaluate(f => { document.getElementById('game').style.filter = f; }, f); await raf(p);
      const reg = await p.evaluate(() => { const A = TE.debug.world.arena; return [(A.x0 + A.x1) / 2 - 290, (A.y0 + A.y1) / 2 - 50, 640, 160]; });
      rows.push({ label: `chapter ${lv} · ${f}`, img: (await p.screenshot({ clip: await clipL(p, ...reg), type: 'jpeg', quality: 92 })).toString('base64') });
    }
    await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
    await p.evaluate(() => { const w = TE.debug.world; w.hearts = 2; w.song = 6; w.score = 4820; w.golds = 2; w.hero.flip = 0.55; QA.advance(1 / 120); });
    await raf(p);
    await shot(p, `hud_level${lv}_desk`, { clip: await clipL(p, 0, 0, 960, 120) });
  }
  await sheet(b, 'lineup_colorblind', 'Eggs pink/blue/lilac/coral + loose blue + golden, parade, Tuck · per chapter & filter', rows, 0, 4);
  await ctx.close();
  for (const vp of ['iphoneP', 'iphoneL', 'ipad']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    for (const lv of [0, 3]) {
      await freeze(p, lv);
      await p.evaluate(() => { const w = TE.debug.world; w.hearts = 2; w.song = 6; w.score = 14820; w.golds = 3; QA.advance(1 / 120); });
      await raf(p);
      const L = await p.evaluate(() => QA.L());
      console.log('   ' + vp + ' layout', JSON.stringify(L));
      await shot(p, `hud_level${lv}_${vp}`, { clip: await clipL(p, 0, 0, L.VW, 200) });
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
      let gr = g.createLinearGradient(0, 0, 0, 1000); gr.addColorStop(0, '#f2f2f2'); gr.addColorStop(1, '#ffd0e0'); g.fillStyle = gr; g.fillRect(0, 0, 1600, 1000);
      for (let i = 0; i < 40; i++) { g.fillStyle = ['#ff6f9a', '#5ab8ff', '#b48cff', '#ff8a4c'][i % 4]; g.beginPath(); g.arc(rnd() * 1600, rnd() * 1000, 10 + rnd() * 30, 0, 7); g.fill(); }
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
    await p.evaluate(() => TE.UI.open('scrCustom', 'scrTitle')); await sleep(500);
    const slots = await p.evaluate(() => TE.Assets.SLOTS ? TE.Assets.SLOTS.map(s => s.id) : null);
    console.log('   slots', JSON.stringify(slots));
    for (const [slot, file] of [['hero', F.photo_pet], ['note', F.star_png], ['bg_ring', F.photo_bg]]) {
      await p.evaluate(s => { TE.UI._pickSlot = s; }, slot);
      await p.setInputFiles('#filePick', file);
      await p.waitForFunction(() => /saved|Could not|use/i.test(document.getElementById('toast').textContent) && !/Saving/.test(document.getElementById('toast').textContent), null, { timeout: 10000 }).catch(() => console.log('   no toast for ' + slot));
      console.log('   ' + slot + ': ' + await p.evaluate(() => document.getElementById('toast').textContent));
    }
    await sleep(600); await shot(p, `custom_screen_${vp}`);
    await p.evaluate(() => TE.UI.back()); await sleep(1200); await shot(p, `custom_title_${vp}`);
    await p.evaluate(() => TE.debug.startGame()); await sleep(300);
    await p.evaluate(() => { TE.debug.setBot(true, 1); QA.keepAlive(); TE.debug.setSpeed(3); });
    await sleep(8000);
    await p.evaluate(() => TE.debug.setSpeed(0)); await raf(p);
    await shot(p, `custom_play_${vp}`);
    await p.evaluate(() => { TE.debug.setSpeed(1); TE.debug.gotoLevel(3); }); await sleep(2500);
    await shot(p, `custom_play_glade_${vp}`);
    await ctx.close();
  }
}

(async () => {
  const want = process.argv.slice(2);
  const run = n => !want.length || want.includes(n);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  try {
    for (const [n, f] of Object.entries({ screens, play, banners, gold, hatch, page, bonk, lineup, custom })) if (run(n)) { console.log('== ' + n); try { await f(b); } catch (e) { console.error('SECTION FAILED ' + n, e); errs.push(n + ': ' + String(e).slice(0, 200)); } }
  } catch (e) { console.error('CAPTURE FAILED', e); errs.push(String(e)); }
  await b.close();
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
})();
