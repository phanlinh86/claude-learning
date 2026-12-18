// Visual QA capture for Fen's Kite Kingdom: every screen at 4 viewports, every planet in play, banners + crossfade,
// gust warning + gust (Breezy, Whoosh pill, badge blink), hop contact sheet, bonk + loose gems, long kite tail in strong
// wind, gem readability per sky + colour-blind simulation, HUD crops, custom pictures.
// Output: tests/out/visual/*.png      Run: node tests/visual/capture.js [section ...]
//   sections: screens play events gust hop bonk tail lineup custom   (default: all)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
const FIX = path.join(OUT, 'fixtures');
fs.mkdirSync(FIX, { recursive: true });

const TOUCH = { isMobile: true, hasTouch: true };
const VIEWPORTS = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  iphoneL: Object.assign({ viewport: { width: 844, height: 390 }, deviceScaleFactor: 3 }, TOUCH),
  iphoneP: Object.assign({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 }, TOUCH),
  ipad: Object.assign({ viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2 }, TOUCH)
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
  await p.waitForFunction(() => window.FK && FK.debug && FK.debug.mode !== 'boot', null, { timeout: 15000 });
  await installHelpers(p);
  return { ctx, p };
}

async function installHelpers(p) {
  await p.evaluate(() => {
    const G = FK.Game;
    window.QA = {
      advance(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } G.renderer.draw(G.mode); },
      clearFx() { G.renderer.fx.length = 0; G.renderer.texts.length = 0; G.renderer.banner = null; },
      keepAlive() { clearInterval(QA._ka); QA._ka = setInterval(() => { const w = G.world; if (w.hearts < 2) w.hearts = w.heartsMax; if (w.songTarget < 99 && w.state === 'playing') w.songTarget = 99; }, 100); },
      immortal() { const w = G.world; w.songTarget = 99; w.hearts = w.heartsMax = Math.max(w.heartsMax, 3); },
      L() { const R = G.renderer; return { VW: R.VW, VH: R.VH, arena: R.layout.arena, volc: R._volc, badge: R._badgeAt }; },
      rect() { const r = document.getElementById('game').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, VW: G.renderer.VW, VH: G.renderer.VH }; },
      note(x, y, kind, state) {
        const w = G.world; const n = { id: w._nextId++, x, y, kind, t: 1, state: state || 'idle', life: 3, vx: 0, vy: 0, z: 0, vz: 0, heading: 0, _px: x, _py: y };
        w.notes.push(n); return n.id;
      },
      place(x, y, heading) { const s = G.world.hero; s.x = s._px = x; s.y = s._py = y; s.heading = heading || 0; s.facing = Math.cos(heading || 0) < 0 ? -1 : 1; },
      // grow the kite tail by n gems (as if caught), with the bot flying so the tail lays out along a real path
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
  await p.evaluate(l => { FK.debug.setBot(false); FK.debug.setSpeed(1); if (l != null) FK.debug.gotoLevel(l); }, level);
  await sleep(300);
  await p.evaluate(() => { FK.debug.setSpeed(0); QA.advance(2.2); QA.clearFx(); });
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
const near = (w, h, dy = 20) => `(()=>{const s=FK.debug.world.hero; return [s.x-${w / 2}, s.y-${h / 2 + dy}, ${w}, ${h}];})()`;
const FULL = `(()=>{const L=QA.L(); return [0,0,L.VW,L.VH];})()`;

// ---------------------------------------------------------------- sections
async function screens(b) {
  for (const vp of Object.keys(VIEWPORTS)) {
    console.log('screens @' + vp);
    let { ctx, p } = await open(b, vp);
    await sleep(2500);
    await shot(p, `screen_title_${vp}`);
    for (const [id, nm] of [['scrHow', 'how'], ['scrSettings', 'settings'], ['scrCustom', 'custom']]) {
      await p.evaluate(i => FK.UI.open(i, 'scrTitle'), id); await sleep(700);
      await shot(p, `screen_${nm}_${vp}`);
      const ov = await p.evaluate(i => { const e = document.querySelector('#' + i + ' .panel'); return e ? { sh: e.scrollHeight, ch: e.clientHeight, sw: e.scrollWidth, cw: e.clientWidth } : null; }, id);
      console.log(`   ${nm} panel overflow`, JSON.stringify(ov));
      await p.evaluate(() => FK.UI.back()); await sleep(400);
    }
    await ctx.close();
    ({ ctx, p } = await open(b, vp, '&autostart=1&bot=1'));
    await sleep(900); await shot(p, `play_banner_${vp}`);
    await sleep(5000); await shot(p, `play_moon_${vp}`);
    await p.evaluate(() => FK.Game.pause()); await sleep(600);
    await shot(p, `screen_pause_${vp}`);
    await p.evaluate(() => FK.Game.resume()); await sleep(800);
    await p.evaluate(() => { const w = FK.debug.world; w.score = 1234; w.level = 2; FK.Game.run.notes = 31; FK.Game.run.longest = 14; w._die(); });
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
      await sleep(vp === 'desk' ? 12000 : 9000);
      const st = await p.evaluate(() => FK.debug.getState());
      console.log(`   ${vp} lv${lv} trail=${st.trail} state=${st.state} wind=${st.wind && st.wind.strength.toFixed(1)}`);
      await p.evaluate(() => FK.debug.setSpeed(0)); await raf(p);
      await shot(p, `level${lv}_${vp}`);
      const hit = await p.evaluate(() => { const R = FK.Game.renderer, s = FK.debug.world.hero; return R.texts.filter(t => Math.abs(t.x - s.x) < 90 && Math.abs(t.y - s.y) < 50).map(t => t.text); });
      if (hit.length) console.log('   TEXT NEAR FEN', vp, lv, hit);
      await ctx.close();
    }
  }
  const { ctx, p } = await open(b, 'desk', '&autostart=1&bot=1&speed=3&debug=1');
  await p.evaluate(() => QA.keepAlive()); await sleep(8000); await shot(p, 'level0_debug_desk'); await ctx.close();
}

async function events(b) {
  for (const vp of ['desk', 'iphoneP', 'iphoneL']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    await p.evaluate(() => { FK.debug.setBot(false); FK.debug.setSpeed(0); });
    for (let lv = 0; lv < 4; lv++) {
      await p.evaluate(l => { FK.debug.gotoLevel(l); QA.advance(0.6); }, lv); await raf(p);
      await shot(p, `banner${lv}_${vp}`);
    }
    await p.evaluate(() => { FK.debug.gotoLevel(4); QA.advance(0.6); }); await raf(p); await shot(p, `banner_lap2_${vp}`);
    const imgs = [];
    for (const [f, t] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      await p.evaluate(f => { FK.debug.gotoLevel(f); QA.advance(2.5); QA.clearFx(); }, f);
      await p.evaluate(t => { FK.debug.gotoLevel(t); QA.advance(0.15); }, t);
      for (const tt of [0.15, 0.35, 0.55]) {
        await raf(p);
        imgs.push({ label: `${f}→${t} +${tt}s`, img: (await p.screenshot({ scale: 'css', type: 'jpeg', quality: 88 })).toString('base64') });
        await p.evaluate(() => QA.advance(0.2));
      }
    }
    await sheet(b, `crossfade_${vp}`, 'Level crossfade', imgs, 0, 3);
    // song complete + cleared, with a medium tail
    await p.evaluate(() => { FK.debug.gotoLevel(0); QA.advance(2.5); FK.debug.setBot(true, 1); QA.grow(8); QA.advance(3); QA.clearFx(); });
    await p.evaluate(() => { const w = FK.debug.world; w._clear(); QA.advance(0.35); }); await raf(p); await shot(p, `songdone_${vp}`);
    await p.evaluate(() => QA.advance(0.8)); await raf(p); await shot(p, `cleared_${vp}`);
    await p.evaluate(() => { const w = FK.debug.world; FK.debug.setBot(false); QA.advance(3); w.hearts = 0; w._die(); QA.advance(0.3); }); await raf(p); await shot(p, `dead_${vp}`);
    await ctx.close();
  }
}

// gust warning → gust: full-screen sheet + close-ups of Breezy and the HUD badge, at desk and phone portrait
async function gust(b) {
  for (const vp of ['desk', 'iphoneP', 'iphoneL', 'ipad']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    for (const lv of vp === 'desk' ? [0, 2, 3] : [3]) {
      await freeze(p, lv);
      await p.evaluate(() => { FK.debug.setBot(true, 1); QA.immortal(); QA.grow(6); QA.advance(2); QA.clearFx(); const w = FK.debug.world; w._gustT = 99; w._warned = false; w.gustWarn = 0; });
      const L = await p.evaluate(() => QA.L());
      console.log(`   ${vp} lv${lv} breezy`, JSON.stringify(L.volc), 'badge', JSON.stringify(L.badge));
      // aim the gust the opposite way of the current wind so Breezy must turn round
      const lab = `(()=>{const w=FK.debug.world;return 'warn '+w.gustWarn.toFixed(2)+' wind '+w.wind.strength.toFixed(0)+'@'+Math.round(Math.atan2(w.wind.y,w.wind.x)*57.3)+'°'})()`;
      await burst(b, p, `gust_full_l${lv}_${vp}`, { title: `Gust warning → gust (planet ${lv}, ${vp})`, dt: 0.25, frames: 12, cols: vp === 'iphoneP' ? 6 : 4, region: FULL, label: lab,
        setup: `(()=>{const w=FK.debug.world; const a=Math.atan2(w.wind.y,w.wind.x)+Math.PI; FK.debug.gustNow(a);})()` });
      if (L.volc) {
        await p.evaluate(() => { QA.advance(4); QA.clearFx(); const w = FK.debug.world; w._gustT = 99; w._warned = false; });
        const v = L.volc;
        await burst(b, p, `gust_breezy_l${lv}_${vp}`, { title: 'Breezy close-up: turn, puff cheeks, blow', dt: 0.12, frames: 16, cols: 4, region: [v.x - 190, Math.max(0, v.y - v.s * 1.05), 380, v.s * 1.6], label: lab,
          setup: `(()=>{const w=FK.debug.world; const a=Math.atan2(w.wind.y,w.wind.x)+Math.PI; FK.debug.gustNow(a);})()` });
      }
      await p.evaluate(() => { QA.advance(4); QA.clearFx(); const w = FK.debug.world; w._gustT = 99; w._warned = false; });
      await burst(b, p, `gust_hud_l${lv}_${vp}`, { title: 'HUD wind badge during the warning (blink) and after', dt: 0.09, frames: 16, cols: 4, region: `(()=>{const L=QA.L(); return [0,0,Math.min(L.VW,560),150];})()`, label: lab,
        setup: `(()=>{const w=FK.debug.world; const a=Math.atan2(w.wind.y,w.wind.x)+Math.PI*0.6; FK.debug.gustNow(a);})()` });
    }
    await ctx.close();
  }
}

async function hop(b) {
  for (const lv of [0, 3]) {
    const { ctx, p } = await open(b, 'desk', '&autostart=1');
    await freeze(p, lv);
    await p.evaluate(() => { FK.debug.setBot(true, 1); QA.immortal(); QA.grow(10); QA.advance(5); FK.debug.setBot(false); const w = FK.debug.world; w.notes.length = 0; w._gustT = 99; w._warned = false; QA.advance(0.2); QA.clearFx(); w.hero.flip = 1; });
    await burst(b, p, `hop_l${lv}`, { title: `Hop: take-off → apex → landing (planet ${lv})`, dt: 0.06, frames: 14, cols: 7, region: near(260, 200),
      label: `(()=>{const s=FK.debug.world.hero;return 'z '+(s.z||0).toFixed(1)+' jump '+(s.jump||0).toFixed(2)})()`,
      setup: `(()=>{const w=FK.debug.world; w.hero.flip=1; w.action();})()` });
    await ctx.close();
  }
}

async function bonk(b) {
  for (const lv of [0, 2, 3]) {
    const { ctx, p } = await open(b, 'desk', '&autostart=1');
    await freeze(p, lv);
    await p.evaluate(() => { FK.debug.setBot(true, 1); QA.immortal(); QA.grow(14); QA.advance(6); FK.debug.setBot(false); const w = FK.debug.world; w.notes.length = 0; w._gustT = 99; w._warned = false; w.hearts = 3; QA.advance(0.3); QA.clearFx(); });
    await burst(b, p, `bonk_l${lv}`, { title: `Bonk: Boing!, tail snaps, loose gems tumble + blink (planet ${lv})`, dt: 0.25, frames: 16, cols: 4, region: near(600, 420),
      label: `(()=>{const w=FK.debug.world;return 'tail '+w.trail.length+' loose '+w.notes.filter(n=>n.state==='loose').length})()`,
      setup: `(()=>{const w=FK.debug.world; const n=w.trail.length; w._bonk(Math.max(w.cfg.safeNeck||4, Math.floor(n/2)));})()` });
    await ctx.close();
  }
}

// a long kite tail at strong wind (Neptune / Saturn), plus a flutter close-up sheet
async function tail(b) {
  for (const vp of ['desk', 'iphoneP']) {
    for (const lv of [2, 3]) {
      const { ctx, p } = await open(b, vp, '&autostart=1');
      await freeze(p, lv);
      await p.evaluate(() => { FK.debug.setBot(true, 1); QA.immortal(); QA.grow(18); QA.advance(8); const w = FK.debug.world; w._gustT = 99; w._warned = false; const b = w._windBase || 34; w._windT.x = b; w._windT.y = 0; QA.advance(3); QA.clearFx(); });
      const st = await p.evaluate(() => { const w = FK.debug.world; return { tail: w.trail.length, wind: w.wind.strength.toFixed(1), maxFl: Math.max(...w.trail.map(t => Math.hypot(t.sx || 0, t.sy || 0))).toFixed(1) }; });
      console.log(`   tail ${vp} lv${lv}`, JSON.stringify(st));
      await raf(p); await shot(p, `tail_l${lv}_${vp}`);
      if (vp === 'desk') {
        await burst(b, p, `tail_flutter_l${lv}`, { title: `Long tail (${st.tail}) at wind ${st.wind} px/s: flutter over time`, dt: 0.15, frames: 8, cols: 4, region: FULL });
        // a zoomed crop around the tail mid-point
        const mid = await p.evaluate(() => { const t = FK.debug.world.trail; const m = t[Math.floor(t.length / 2)]; return [m.x - 160, m.y - 110, 320, 220]; });
        await shot(p, `tail_zoom_l${lv}`, { clip: await clipL(p, ...mid) });
      }
      await ctx.close();
    }
  }
}

async function lineup(b) {
  const FILT = '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter><filter id="trit"><feColorMatrix type="matrix" values="1.256 -0.077 -0.179 0 0  -0.078 0.931 0.148 0 0  0.005 0.691 0.304 0 0  0 0 0 1 0"/></filter></svg>';
  const { ctx, p } = await open(b, 'desk', '&autostart=1');
  await p.evaluate(s => document.body.insertAdjacentHTML('beforeend', s), FILT);
  const rows = [], full = [];
  for (let lv = 0; lv < 4; lv++) {
    await freeze(p, lv);
    await p.evaluate(() => {
      const w = FK.debug.world, A = w.arena, cy = (A.y0 + A.y1) / 2;
      w.notes.length = 0; w.trail.length = 0; w._gustT = 99;
      const x0 = (A.x0 + A.x1) / 2 - 250;
      for (let k = 0; k < 4; k++) QA.note(x0 + k * 60, cy, k);
      QA.note(x0 + 4 * 60, cy, 1, 'loose');
      QA.place(x0 + 360, cy + 10, 0);
      for (let k = 0; k < 4; k++) w.trail.push({ x: x0 + 330 - k * 34 + 150, y: cy + 60, kind: k, z: 0, phase: 0, pop: 0, worth: 1, sx: 0, sy: 0, _px: x0 + 480 - k * 34, _py: cy + 60 });
      QA.advance(1 / 60);
    });
    for (const f of ['none', 'grayscale(1)', 'url(#deut)', 'url(#prot)', 'url(#trit)']) {
      await p.evaluate(f => { document.getElementById('game').style.filter = f; }, f); await raf(p);
      const reg = await p.evaluate(() => { const A = FK.debug.world.arena; return [(A.x0 + A.x1) / 2 - 290, (A.y0 + A.y1) / 2 - 70, 640, 170]; });
      rows.push({ label: `planet ${lv} · ${f}`, img: (await p.screenshot({ clip: await clipL(p, ...reg), type: 'jpeg', quality: 92 })).toString('base64') });
      if (lv === 2 || lv === 3) full.push({ label: `planet ${lv} · ${f}`, img: (await p.screenshot({ scale: 'css', type: 'jpeg', quality: 88 })).toString('base64') });
    }
    await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
    await p.evaluate(() => { const w = FK.debug.world; w.hearts = 2; w.song = 6; w.score = 4820; w.hero.flip = 0.55; QA.advance(1 / 60); });
    await raf(p);
    await shot(p, `hud_level${lv}_desk`, { clip: await clipL(p, 0, 0, 1280, 120) });
  }
  await sheet(b, 'lineup_colorblind', 'Gems ruby/topaz/amethyst/emerald + loose topaz, tail, Fen · per planet & filter', rows, 0, 5);
  await sheet(b, 'colorblind_full', 'Gameplay frames under colour-blind filters (Saturn, Neptune)', full, 0, 5);
  await ctx.close();
  for (const vp of ['iphoneP', 'iphoneL', 'ipad']) {
    const { ctx, p } = await open(b, vp, '&autostart=1');
    for (const lv of [0, 3]) {
      await freeze(p, lv);
      await p.evaluate(() => { const w = FK.debug.world; w.hearts = 2; w.song = 6; w.score = 14820; QA.advance(1 / 60); });
      await raf(p);
      const L = await p.evaluate(() => QA.L());
      await shot(p, `hud_level${lv}_${vp}`, { clip: await clipL(p, 0, 0, L.VW, 170) });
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
    await p.evaluate(() => FK.UI.open('scrCustom', 'scrTitle')); await sleep(500);
    for (const [slot, file] of [['hero', F.photo_pet], ['note', F.star_png], ['bg_moon', F.photo_bg]]) {
      await p.evaluate(s => { FK.UI._pickSlot = s; }, slot);
      await p.setInputFiles('#filePick', file);
      await p.waitForFunction(() => /saved|Could not|use/i.test(document.getElementById('toast').textContent) && !/Saving/.test(document.getElementById('toast').textContent), null, { timeout: 10000 }).catch(() => console.log('   no toast for ' + slot));
      console.log('   ' + slot + ': ' + await p.evaluate(() => document.getElementById('toast').textContent));
    }
    await sleep(600); await shot(p, `custom_screen_${vp}`);
    await p.evaluate(() => FK.UI.back()); await sleep(1200); await shot(p, `custom_title_${vp}`);
    await p.evaluate(() => FK.debug.startGame()); await sleep(300);
    await p.evaluate(() => { FK.debug.setBot(true, 1); QA.keepAlive(); FK.debug.setSpeed(3); });
    await sleep(8000);
    await p.evaluate(() => FK.debug.setSpeed(0)); await raf(p);
    await shot(p, `custom_play_${vp}`);
    await p.evaluate(() => { FK.debug.setSpeed(1); FK.debug.gotoLevel(3); }); await sleep(2500);
    await shot(p, `custom_play_neptune_${vp}`);
    await ctx.close();
  }
}

(async () => {
  const want = process.argv.slice(2);
  const run = n => !want.length || want.includes(n);
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  try {
    for (const [n, f] of Object.entries({ screens, play, events, gust, hop, bonk, tail, lineup, custom })) if (run(n)) { console.log('== ' + n); try { await f(b); } catch (e) { console.error('SECTION FAILED ' + n, e); errs.push(n + ': ' + String(e).slice(0, 200)); } }
  } catch (e) { console.error('CAPTURE FAILED', e); errs.push(String(e)); }
  await b.close();
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no console errors');
})();
