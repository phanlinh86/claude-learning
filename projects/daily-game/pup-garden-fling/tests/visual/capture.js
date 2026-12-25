// Visual QA capture for Tinker's Puddle Fling. Report-only: writes PNGs to tests/out/visual/ (gitignored).
// Run: node tests/visual/capture.js            (all)   ONLY=screens|floors|events|motion|magnet|deut|prot|custom node ...
// Covers: every screen at 4 viewports; every floor (levels 0–3) during aim / flight / landing; a puddle plop; a cloudlet
// bonk; a floor crossfade + banner; motion contact sheets (launch, umbrella, magnet pickup + pull, landing, plop, bonk);
// deuteranopia / protanopia simulations; custom pictures.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const VIEWS = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  phoneP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }
};
const SEASONS = ['shed', 'fern', 'pond', 'roof'];
const ONLY = process.env.ONLY || '';
const errs = [];
const shot = (p, name, opt) => p.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opt || {}));
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function open(b, view, q) {
  const ctx = await b.newContext(VIEWS[view]);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(view + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(view + ': ' + e));
  await p.goto(GAME + '?mute=1&seed=7' + (q || ''));
  await p.waitForFunction(() => window.PGF && PGF.debug && PGF.debug.mode && PGF.debug.mode !== 'boot', null, { timeout: 15000 });
  if (/autostart/.test(q || '')) {
    await p.waitForFunction(() => PGF.debug.mode === 'playing', null, { timeout: 15000 });
    // portrait phones show a "turn sideways" card; dismiss it so the play field is visible
    await p.evaluate(() => { const b = document.getElementById('btnRotateOk'); if (b && !document.getElementById('rotate').classList.contains('hidden')) b.click(); });
  }
  return { ctx, p };
}
// freeze the sim (speed 0) and advance it by hand: n frames of 1/30 s each
const freeze = p => p.evaluate(() => PGF.debug.setSpeed(0));
async function adv(p, frames) {
  await p.evaluate(n => { const G = PGF.Game; for (let i = 0; i < n; i++) { G.step(1 / 60); G.step(1 / 60); G.renderer.update(1 / 30); } }, frames || 1);
  await raf(p);
}
// advance (≤ max frames) until a condition on the world holds
async function advUntil(p, cond, max) {
  await p.evaluate(([c, m]) => { const G = PGF.Game, f = new Function('w', 'return ' + c); let i = 0;
    while (i++ < m && !f(G.world)) { G.step(1 / 60); G.step(1 / 60); G.renderer.update(1 / 30); } }, [cond, max || 400]);
  await raf(p);
}
// in-page installer: pin the dock, find a pull that lands on it (or plops on the grass at ~x)
const helpers = p => p.evaluate(() => {
  const D = PGF.debug;
  D.pin = (x) => { const r = D.world.dock; r.amp = 0; if (x != null) r.baseX = x; r.fromX = r.x = r.px = r.baseX; r.t = 99; };
  D.find = (want, gx) => {
    const w = D.world; let best = null;
    for (let a = 20; a <= 70; a += 1) for (let m = 0.4; m <= 1.8; m += 0.04) {
      const pull = { x: -m * Math.cos(a * Math.PI / 180), y: -m * Math.sin(a * Math.PI / 180) };
      const r = w.predictShot(pull, 0); if (!r) continue;
      let sc;
      if (want === 'land') { if (r.type !== 'land') continue; sc = Math.abs(r.off) - 0.3 * r.shells; }
      else { if (r.type !== 'plop') continue; sc = Math.abs(r.x - gx); }
      if (!best || sc < best.sc) best = { sc, pull, r };
    }
    return best;
  };
  D.perfect = () => { const w = D.world, s = w.solution; if (!s) return false; w.aim(s.pull.x * 0.5, s.pull.y * 0.5); w.aim(s.pull.x, s.pull.y); return true; };
  D.shoot = (want, gx) => { const b = D.find(want, gx); if (!b) return null; const w = D.world; w.aim(b.pull.x * 0.5, b.pull.y * 0.5); w.aim(b.pull.x, b.pull.y); return b.r.type; };
});
async function sheet(b, name, files, cols, label) {
  const imgs = files.map(f => 'data:image/png;base64,' + fs.readFileSync(f).toString('base64'));
  const ctx = await b.newContext({ viewport: { width: 1600, height: 900 } }), p = await ctx.newPage();
  await p.setContent(`<body style="margin:0;background:#222;font:12px sans-serif;color:#fff"><div style="padding:4px">${label}</div>
    <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:3px;width:1600px">${imgs.map((s, i) =>
      `<div style="position:relative"><img src="${s}" style="width:100%;display:block"><span style="position:absolute;left:3px;top:2px;background:#000a;padding:1px 4px">${i}</span></div>`).join('')}</div></body>`);
  await shot(p, name, { fullPage: true });
  await ctx.close();
}
const PROT = '<svg width="0" height="0" style="position:absolute"><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>';
const DEUT = '<svg width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter></svg>';

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const want = k => !ONLY || ONLY.split(',').includes(k);

  // ---------- 1. every screen at every viewport ----------
  if (want('screens')) for (const v of Object.keys(VIEWS)) {
    const { ctx, p } = await open(b, v);
    await p.waitForTimeout(2500); await shot(p, `screen_${v}_title`);
    for (const [btn, n] of [['btnHow', 'how'], ['btnSettings', 'settings'], ['btnCustomize', 'custom']]) {
      await p.click('#' + btn); await p.waitForTimeout(500); await shot(p, `screen_${v}_${n}`);
      await p.evaluate(() => { const bb = [...document.querySelectorAll('.screen:not(.hidden) .btn-back')][0]; bb && bb.click(); });
      await p.waitForTimeout(400);
    }
    await p.click('#btnPlay'); await p.waitForTimeout(400); await shot(p, `screen_${v}_play_rotate`);
    await p.evaluate(() => { const b = document.getElementById('btnRotateOk'); if (b && !document.getElementById('rotate').classList.contains('hidden')) b.click(); });
    await p.waitForTimeout(500); await shot(p, `screen_${v}_play_banner`);
    await p.waitForTimeout(2200); await shot(p, `screen_${v}_play_hint`);
    await p.click('#btnPause'); await p.waitForTimeout(400); await shot(p, `screen_${v}_pause`);
    await p.click('#btnResume'); await p.waitForTimeout(300);
    await p.evaluate(() => { PGF.debug.setBot(true, 0.2); PGF.debug.setSpeed(24); });
    await p.waitForFunction(() => PGF.debug.mode === 'over', null, { timeout: 120000 });
    await p.waitForTimeout(1200); await shot(p, `screen_${v}_over`);
    await ctx.close();
  }

  // ---------- 2. every floor: aim, flight (apex), landing ----------
  if (want('floors')) for (const v of Object.keys(VIEWS)) for (let z = 0; z < 4; z++) {
    const { ctx, p } = await open(b, v, '&autostart=1&diff=normal&level=' + z);
    await p.waitForTimeout(3200); await freeze(p); await helpers(p);
    await p.evaluate(() => PGF.debug.pin());
    await p.evaluate(() => PGF.debug.shoot('land')); await adv(p, 1);
    await shot(p, `floor_${v}_${z}${SEASONS[z]}_aim`);
    await p.evaluate(() => PGF.debug.world.release());
    await advUntil(p, 'w.tinker.vy < 0.3', 200); await shot(p, `floor_${v}_${z}${SEASONS[z]}_fly`);
    await advUntil(p, "w.phase !== 'fly'", 400); await adv(p, 10);
    await shot(p, `floor_${v}_${z}${SEASONS[z]}_land`);
    await ctx.close();
  }

  // ---------- 3. events: puddle plop, cloudlet bonk, floor crossfade + banner ----------
  if (want('events')) for (const v of ['desk', 'phoneL', 'phoneP', 'ipad']) {
    { const { ctx, p } = await open(b, v, '&autostart=1&diff=normal&level=0');
      await p.waitForTimeout(3200); await freeze(p); await helpers(p);
      await p.evaluate(() => { PGF.debug.pin(14.2); PGF.debug.shoot('plop', 8.5); PGF.debug.world.release(); });
      await advUntil(p, "w.phase !== 'fly'", 400); await adv(p, 3); await shot(p, `plop_${v}_a`);
      await adv(p, 9); await shot(p, `plop_${v}_b`);
      await ctx.close(); }
    { const { ctx, p } = await open(b, v, '&autostart=1&diff=normal&level=2');
      await p.waitForTimeout(3200); await freeze(p); await helpers(p);
      await p.evaluate(() => { PGF.debug.pin(); PGF.debug.shoot('land'); PGF.debug.world.release(); });
      await adv(p, 9);
      const ok = await p.evaluate(() => { const w = PGF.debug.world, C = PGF.World.CONFIG, f = w.tinker, g = w.cloudlets[0]; if (!g) return Object.keys(w.cloudlets); const t = 0.3;
        const tx = f.x + f.vx * t + 0.25, ty = f.y + f.vy * t - 0.5 * C.G * t * t; g.x0 = tx - g.vx * (g.t + t); g.baseY = ty; g.ph = -2 * Math.PI * (g.t + t) / (C.CLOUDLET_BOB_T || 3); return true; });
      if (ok !== true) errs.push(v + ': no cloudlet on pond');
      await advUntil(p, 'w.stats.bumps > 0', 40); await shot(p, `bonk_${v}_a`);
      await adv(p, 4); await shot(p, `bonk_${v}_b`);
      await ctx.close(); }
    { const { ctx, p } = await open(b, v, '&autostart=1&diff=normal&level=0');
      await p.waitForTimeout(3500); await freeze(p);
      await p.evaluate(() => PGF.debug.gotoLevel(1));
      for (const [f, n] of [[6, '0.2s'], [9, '0.5s'], [9, '0.8s'], [21, '1.5s']]) { await adv(p, f); await shot(p, `xfade_${v}_${n}`); }
      await ctx.close(); }
  }

  // ---------- 4. motion contact sheets (desk, 1/30 s per frame) ----------
  const bursts = async (v, tag, q, setup, frames, cols, step) => {
    const { ctx, p } = await open(b, v, '&autostart=1&diff=normal' + q);
    await p.waitForTimeout(3200); await freeze(p); await helpers(p);
    const files = [];
    const grab = async () => { const f = path.join(OUT, `mo_${tag}_${String(files.length).padStart(2, '0')}.png`); await p.screenshot({ path: f }); files.push(f); };
    await setup(p, grab);
    for (let i = 0; i < frames; i++) { await adv(p, step || 1); await grab(); }
    await sheet(b, `sheet_${tag}`, files, cols || 6, `${tag} (${v}) — ${step || 1}/30 s per frame`);
    await ctx.close();
  };
  if (want('motion')) {
    await bursts('desk', 'launch', '&level=0', async (p, grab) => { await p.evaluate(() => { PGF.debug.pin(); PGF.debug.shoot('land'); }); await adv(p, 1); await grab(); await p.evaluate(() => PGF.debug.world.release()); }, 17, 6);
    await bursts('desk', 'puff', '&level=1', async (p, grab) => {
      await p.evaluate(() => { PGF.debug.pin(); PGF.debug.shoot('land'); PGF.debug.world.release(); });
      await advUntil(p, 'w.tinker.vy < 1', 200); await grab(); await p.evaluate(() => PGF.debug.world.puff());
    }, 17, 6);
    await bursts('desk', 'land', '&level=0', async (p, grab) => {
      await p.evaluate(() => { PGF.debug.pin(); PGF.debug.shoot('land'); PGF.debug.world.release(); });
      await advUntil(p, "w.phase !== 'fly' || (w.tinker.vy < 0 && w.tinker.y - w.dock.top < 1.8)", 400); await grab();
    }, 29, 6);
    await bursts('desk', 'land_roof', '&level=3', async (p, grab) => {
      await p.evaluate(() => { PGF.debug.pin(); PGF.debug.shoot('land'); PGF.debug.world.release(); });
      await advUntil(p, "w.phase !== 'fly'", 400); await grab();
    }, 23, 6);
    await bursts('desk', 'plop', '&level=2', async (p, grab) => {
      await p.evaluate(() => { PGF.debug.pin(14.2); PGF.debug.shoot('plop', 8.5); PGF.debug.world.release(); });
      await advUntil(p, "w.phase !== 'fly' || (w.tinker.vy < 0 && w.tinker.y < 1.6)", 400); await grab();
    }, 23, 6);
    await bursts('phoneL', 'launch_phone', '&level=2', async (p, grab) => { await p.evaluate(() => { PGF.debug.pin(); PGF.debug.shoot('land'); }); await adv(p, 1); await grab(); await p.evaluate(() => PGF.debug.world.release()); }, 23, 6);
  }

  // ---------- 5. magnet: pickup on shot 2 (perfect arc), then a magnetised flight with pulled shells ----------
  if (want('magnet')) for (const v of ['desk', 'phoneL']) {
    const { ctx, p } = await open(b, v, '&autostart=1&diff=normal&level=0');
    await p.waitForTimeout(3200); await freeze(p); await helpers(p);
    // shot 1: a plain landing
    await p.evaluate(() => { PGF.debug.perfect(); PGF.debug.world.release(); });
    await advUntil(p, "w.phase === 'aim'", 600); await adv(p, 2);
    const hasB = await p.evaluate(() => !!PGF.debug.world.magnetBubble);
    if (!hasB) errs.push(v + ': no magnet bubble on shot 2');
    await shot(p, `magnet_${v}_bubble_idle`);
    await p.evaluate(() => PGF.debug.perfect()); await adv(p, 1); await shot(p, `magnet_${v}_bubble_aim`);
    await p.evaluate(() => PGF.debug.world.release());
    const files = []; const grab = async (tag) => { const f = path.join(OUT, `mo_${tag}_${v}_${String(files.length).padStart(2, '0')}.png`); await p.screenshot({ path: f }); files.push(f); };
    await advUntil(p, "w.magnetOn || w.phase !== 'fly'", 300);
    for (let i = 0; i < 18; i++) { await grab('pickup'); await adv(p, 1); }
    await sheet(b, `sheet_magnet_pickup_${v}`, files, 6, `magnet pickup (${v}) — 1/30 s`);
    files.length = 0;
    await advUntil(p, "w.phase !== 'fly'", 400); await adv(p, 8); await shot(p, `magnet_${v}_land`);
    // shot 3: magnetised (2 left) with extra off-arc shells; aim a bit off-perfect so shells must curve in
    await advUntil(p, "w.phase === 'aim'", 600); await adv(p, 2);
    await shot(p, `magnet_${v}_hud_aim2`);
    await p.evaluate(() => { const w = PGF.debug.world, s = w.solution; w.aim(s.pull.x * 0.5, s.pull.y * 0.5); w.aim(s.pull.x, s.pull.y); }); await adv(p, 1);
    await shot(p, `magnet_${v}_preview_blue`);
    await p.evaluate(() => PGF.debug.world.release());
    for (let i = 0; i < 30; i++) { await adv(p, 2); await grab('pull'); const ph = await p.evaluate(() => PGF.debug.world.phase); if (ph !== 'fly') break; }
    await sheet(b, `sheet_magnet_pull_${v}`, files, 6, `magnetised flight (${v}) — 1/15 s`);
    await ctx.close();
  }

  // ---------- 6. colour-blind simulations (Machado 2009) ----------
  for (const [kind, F] of [['deut', DEUT], ['prot', PROT]]) if (want(kind)) for (const v of ['desk']) for (let z = 0; z < 4; z++) {
    const { ctx, p } = await open(b, v, '&autostart=1&diff=normal&level=' + z);
    await p.waitForTimeout(3200); await freeze(p); await helpers(p);
    await p.evaluate(([d, k]) => { document.body.insertAdjacentHTML('beforeend', d); document.getElementById('stage').style.filter = 'url(#' + k + ')'; }, [F, kind]);
    await p.evaluate(() => { const w = PGF.debug.world; if (!w.shells.some(s => s.kind === 'gold') && w.shells[0]) w.shells[0].kind = 'gold'; PGF.debug.giveMagnet(); PGF.debug.pin(); PGF.debug.shoot('land'); }); await adv(p, 1);
    await shot(p, `${kind}_${v}_${z}${SEASONS[z]}_aim`);
    await p.evaluate(() => PGF.debug.world.release()); await advUntil(p, 'w.tinker.vy < 0.3', 200);
    await shot(p, `${kind}_${v}_${z}${SEASONS[z]}_fly`);
    await ctx.close();
  }

  // ---------- 7. custom pictures (hero + shell + a background) ----------
  if (want('custom')) for (const v of ['desk', 'phoneL']) {
    const { ctx, p } = await open(b, v);
    await p.waitForTimeout(1500);
    const files = {
      hero: [400, 400, "g.fillStyle='#3a7bd5';g.fillRect(0,0,w,h);g.fillStyle='#ffde59';g.beginPath();g.arc(200,200,150,0,7);g.fill();g.fillStyle='#000';g.fillRect(140,150,30,40);g.fillRect(230,150,30,40);"],
      fly: [200, 200, "g.fillStyle='#22aa55';g.beginPath();g.moveTo(100,10);g.lineTo(190,190);g.lineTo(10,190);g.fill();"],
      bg_shed: [1200, 600, "const gr=g.createLinearGradient(0,0,0,h);gr.addColorStop(0,'#ffb347');gr.addColorStop(1,'#ffcc33');g.fillStyle=gr;g.fillRect(0,0,w,h);g.fillStyle='#fff';for(let i=0;i<30;i++){g.beginPath();g.arc(i*41%w,i*97%h,20,0,7);g.fill();}"]
    };
    for (const [slot, [w, h, fn]] of Object.entries(files)) {
      await p.evaluate(async ([slot, w, h, fn]) => { const c = document.createElement('canvas'); c.width = w; c.height = h; new Function('g', 'w', 'h', fn)(c.getContext('2d'), w, h);
        const bl = await new Promise(r => c.toBlob(r, 'image/png')); await PGF.Assets.setCustom(slot, new File([bl], slot + '.png', { type: 'image/png' })); }, [slot, w, h, fn]);
    }
    await p.click('#btnCustomize'); await p.waitForTimeout(600); await shot(p, `custom_${v}_slots`);
    await p.evaluate(() => { const bb = [...document.querySelectorAll('.screen:not(.hidden) .btn-back')][0]; bb && bb.click(); });
    await p.waitForTimeout(300);
    await p.click('#btnPlay'); await p.waitForTimeout(3200); await freeze(p); await helpers(p);
    await p.evaluate(() => { PGF.debug.pin(); PGF.debug.shoot('land'); }); await adv(p, 1); await shot(p, `custom_${v}_aim`);
    await p.evaluate(() => PGF.debug.world.release()); await advUntil(p, 'w.tinker.vy < 0.3', 200); await shot(p, `custom_${v}_fly`);
    await advUntil(p, "w.phase !== 'fly'", 400); await adv(p, 10); await shot(p, `custom_${v}_land`);
    await ctx.close();
  }

  // ---------- 8. simulated iPhone safe areas (notch 47 px left/right in landscape, 47 top / 34 bottom in portrait) ----------
  if (want('safe')) for (const [v, pad] of [['phoneL', '0px 47px 21px 47px'], ['phoneP', '47px 0px 34px 0px']]) {
    const { ctx, p } = await open(b, v, '&autostart=1&diff=normal&level=2');
    await p.evaluate(pad => { const st = document.createElement('style'); st.textContent = `#safeProbe,.screen{padding:${pad} !important}`; document.head.appendChild(st); PGF.Game.relayout(); }, pad);
    await p.waitForTimeout(3200); await freeze(p); await helpers(p);
    await p.evaluate(() => { PGF.debug.pin(); PGF.debug.giveMagnet(); PGF.debug.shoot('land'); }); await adv(p, 1);
    await p.evaluate(pad => { const [t, r, bb, l] = pad.split(' ').map(parseFloat); const d = document.createElement('div');
      d.style.cssText = `position:fixed;inset:0;pointer-events:none;z-index:99;border-style:solid;border-color:rgba(255,0,255,.35);border-width:${t}px ${r}px ${bb}px ${l}px`; document.body.appendChild(d); }, pad);
    await shot(p, `safe_${v}_aim`);
    await p.evaluate(() => PGF.debug.world.release()); await advUntil(p, 'w.tinker.vy < 0.3', 200); await shot(p, `safe_${v}_fly`);
    await p.click('#btnPause'); await p.waitForTimeout(300); await shot(p, `safe_${v}_pause`);
    await ctx.close();
  }

  await b.close();
  console.log(errs.length ? 'ERRORS\n' + errs.join('\n') : 'no console errors');
  console.log('screenshots in ' + OUT);
})().catch(e => { console.error(e); process.exit(1); });
