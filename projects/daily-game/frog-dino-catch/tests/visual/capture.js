// Visual QA capture (Pebble's Dino Catch): every screen at 4 viewports (desktop 1280×720, iPhone landscape 844×390,
// iPhone portrait 390×844, iPad 1024×768; + iPad Pro with VIS_PRO=1), every season in play, season transitions,
// motion contact sheets (Mama walk / crouch / hup / egg launch, egg flight + tumble, miss bounce/roll, pinecone bonk,
// Frog Hop, Sprout enter / walk / catch / leave, eggs in both baskets), the footprint marker, colour-blind /
// greyscale lineups and custom pictures (PNG hero / egg / pinecone / background through Change Pictures).
// Output: tests/out/visual/*.png  (+ report.json with layout numbers and Sprout basket alignment)
// Run: node tests/visual/capture.js [part ...]   parts: screens levels trans bursts sprout marks lineups custom (default: all)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(process.env.GAME_DIR || path.join(__dirname, '../../game'), 'index.html');   // GAME_DIR: test a patched copy
const OUT = path.resolve(__dirname, '../out/visual' + (process.env.OUT_SUFFIX || ''));
const FIX = path.join(OUT, 'fixtures');
fs.mkdirSync(FIX, { recursive: true });
const PARTS = process.argv.slice(2);
const want = p => !PARTS.length || PARTS.includes(p);

const VIEWPORTS = {
  d1280: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  iphoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  iphoneP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
  ipad: { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
};
if (process.env.VIS_PRO) VIEWPORTS.ipadpro = { viewport: { width: 1366, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const errs = [];
const report = {};
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shot = async (p, name, opts) => { await p.screenshot(Object.assign({ path: path.join(OUT, name + '.png') }, opts || {})); console.log('  ' + name); };

async function open(b, vp, q) {
  const ctx = await b.newContext(VIEWPORTS[vp]);
  const p = await ctx.newPage();
  p.on('console', m => { if (m.type() === 'error') errs.push(vp + ': ' + m.text()); });
  p.on('pageerror', e => errs.push(vp + ': ' + String(e)));
  await p.goto(GAME + '?mute=1&seed=7&adaptive=0' + (q || ''));
  await p.waitForFunction(() => window.PD && PD.debug && PD.debug.mode !== 'boot', null, { timeout: 15000 });
  await installHelpers(p);
  return { ctx, p };
}

async function installHelpers(p) {
  await p.evaluate(() => {
    const G = PD.Game;
    window.QA = {
      advance(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } },
      noDrops() { const w = G.world; w._nextDrop = 1e9; w._windNext = 1e9; },
      clearItems() { G.world.items.length = 0; G.renderer.fx.length = 0; G.renderer.texts.length = 0; },
      // a real launch: Mama's crouch telegraph (peek, footprint) then the ballistic arc out of the nest toward x
      fire(kind, x, extra) { const w = G.world, it = w._newItem(kind, x); Object.assign(it, extra || {}); w._planPeek(it); w.items.push(it); return it.id; },
      // a frozen item at (x, y) (lineups)
      place(kind, x, y, extra) {
        const w = G.world, it = w._newItem(kind, x);
        Object.assign(it, { x, _px: x, _bx: x, y, _py: y, vx: 0, vy: 0, state: 'fall', t: 0, alpha: 1, mark: x, markA: 0, _g: 0, _k: 0, _kx: 0, _predT: 1e9 }, extra || {});
        w.items.push(it); return it;
      },
      // a footprint only (item waiting in the nest, invisible)
      mark(kind, x) { const w = G.world, it = w._newItem(kind, x); it.t = 0.3; it._peek = 1e9; it.markA = 1; it.mark = x; w.items.push(it); return it; },
      target(x) { G.renderer.pointer = [x, 400]; G._mouseFollow = true; G.world.setTarget && G.world.setTarget(x); },
      snail() { const s = G.world.snail; return { x: s.x, rimX: s.rimX, rimY: s.rimY, y: s.y }; },
      ship() { const s = G.world.ship; return { x: s.x, y: s.y, dir: s.dir, mx: s.muzzleX, my: s.muzzleY, stride: s.stride, crouch: s.crouch }; },
      helper() { const H = G.world.helper; return { on: H.on, state: H.state, x: H.x, face: H.face, rimX: H.rimX, rimY: H.rimY, frame: H.frame, target: H.target }; },
      view() { const R = G.renderer, r = document.getElementById('game').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, VW: R.VW, VH: R.VH, SX: R.SX, SY: R.SY, layout: R.layout }; }
    };
  });
}
// clip in SCENE coordinates
async function clipS(p, x, y, w, h) {
  const v = await p.evaluate(() => QA.view());
  const k = v.width / v.VW;
  return { x: v.left + (x + v.SX) * k, y: v.top + (y + v.SY) * k, width: w * k, height: h * k };
}
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

async function freezeInPlay(p, level) {
  await p.evaluate(l => { PD.debug.setBot(false); PD.debug.setSpeed(1); if (l != null) PD.debug.gotoLevel(l); }, level);
  await sleep(2600);
  await p.evaluate(() => { PD.debug.setSpeed(0); QA.noDrops(); QA.clearItems(); PD.Game.renderer.banner = null; });
}

async function burst(b, p, name, { frames = 8, dt = 0.05, region, setup, each, title, cols = 4 }) {
  const imgs = [];
  if (setup) await p.evaluate(setup);
  for (let i = 0; i < frames; i++) {
    if (i) await p.evaluate(t => QA.advance(t), dt);
    if (each) await p.evaluate(each);
    await raf(p);
    const clip = await clipS(p, ...(typeof region === 'function' ? await region() : region));
    imgs.push((await p.screenshot({ clip })).toString('base64'));
  }
  const cp = await b.newPage({ viewport: { width: 1600, height: 400 } });
  await cp.setContent(`<html><body style="margin:0;background:#222;font:600 14px system-ui;color:#fff">
    <div style="padding:8px 12px;font-size:18px">${title || name}: ${frames} frames, ${Math.round(dt * 1000)} ms game-time apart</div>
    <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:6px">
    ${imgs.map((d, i) => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/png;base64,${d}"><span style="position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px;border-radius:4px">#${i} +${Math.round(i * dt * 1000)}ms</span></div>`).join('')}
    </div></body></html>`);
  await shot(cp, name, { fullPage: true });
  await cp.close();
}

async function makeFixtures(p) {
  const data = await p.evaluate(() => {
    const out = {};
    const mk = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
    let s = 12345; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    { // PNG background: bright day landscape with a big green field + a yellow patch (frog / egg camouflage stress test)
      const [c, g] = mk(1600, 1000);
      let gr = g.createLinearGradient(0, 0, 0, 600); gr.addColorStop(0, '#6aa8e8'); gr.addColorStop(1, '#e8f2ff'); g.fillStyle = gr; g.fillRect(0, 0, 1600, 1000);
      for (let i = 0; i < 14; i++) { g.fillStyle = 'rgba(255,255,255,0.85)'; g.beginPath(); g.ellipse(rnd() * 1600, 120 + rnd() * 380, 80 + rnd() * 160, 30 + rnd() * 50, 0, 0, 7); g.fill(); }
      gr = g.createLinearGradient(0, 600, 0, 1000); gr.addColorStop(0, '#6fae3a'); gr.addColorStop(1, '#2f5a1c'); g.fillStyle = gr; g.fillRect(0, 600, 1600, 400);
      g.fillStyle = '#d8c070'; g.beginPath(); g.ellipse(400, 760, 260, 40, 0, 0, 7); g.fill();
      out.bg_day = c.toDataURL('image/png');
    }
    { // dark night city (JPEG) for winter
      const [c, g] = mk(1280, 960);
      const gr = g.createLinearGradient(0, 0, 0, 960); gr.addColorStop(0, '#0b1030'); gr.addColorStop(1, '#2a1a3a'); g.fillStyle = gr; g.fillRect(0, 0, 1280, 960);
      for (let i = 0; i < 40; i++) { const x = rnd() * 1280, w = 40 + rnd() * 90, h = 150 + rnd() * 420; g.fillStyle = '#15182a'; g.fillRect(x, 960 - h, w, h);
        for (let k = 0; k < 20; k++) { g.fillStyle = rnd() < .5 ? '#ffd56a' : '#ff9a4a'; g.fillRect(x + rnd() * w, 960 - rnd() * h, 6, 8); } }
      out.bg_night = c.toDataURL('image/jpeg', 0.85);
    }
    { // transparent PNG egg-like picture (a smiley ball) for the egg slot
      const [c, g] = mk(300, 360);
      g.fillStyle = '#ffffff'; g.strokeStyle = '#8a4fd0'; g.lineWidth = 14;
      g.beginPath(); g.ellipse(150, 190, 120, 155, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#8a4fd0'; g.beginPath(); g.arc(110, 160, 16, 0, 7); g.arc(190, 160, 16, 0, 7); g.fill();
      g.beginPath(); g.lineWidth = 10; g.arc(150, 220, 50, 0.3, Math.PI - 0.3); g.stroke();
      out.egg_png = c.toDataURL('image/png');
    }
    { // transparent PNG cut-out character for the hero
      const [c, g] = mk(512, 512);
      g.lineWidth = 10; g.strokeStyle = '#2a2a6a'; g.fillStyle = '#ff7ab6';
      g.beginPath(); g.arc(256, 280, 170, 0, 7); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(120, 170); g.lineTo(150, 40); g.lineTo(220, 120); g.fill(); g.stroke();
      g.beginPath(); g.moveTo(392, 170); g.lineTo(362, 40); g.lineTo(292, 120); g.fill(); g.stroke();
      g.fillStyle = '#fff'; g.beginPath(); g.arc(200, 260, 34, 0, 7); g.arc(312, 260, 34, 0, 7); g.fill();
      g.fillStyle = '#111'; g.beginPath(); g.arc(205, 265, 15, 0, 7); g.arc(317, 265, 15, 0, 7); g.fill();
      g.strokeStyle = '#2a2a6a'; g.beginPath(); g.arc(256, 330, 50, 0.2, Math.PI - 0.2); g.stroke();
      out.hero_png = c.toDataURL('image/png');
    }
    { // transparent PNG brown-grey rock for the pinecone slot (low contrast on grass on purpose)
      const [c, g] = mk(256, 256);
      g.fillStyle = '#8a7a5a'; g.strokeStyle = '#4a3a2a'; g.lineWidth = 8;
      g.beginPath(); g.moveTo(40, 150); g.quadraticCurveTo(50, 50, 140, 50); g.quadraticCurveTo(230, 60, 220, 160); g.quadraticCurveTo(200, 230, 120, 220); g.quadraticCurveTo(40, 215, 40, 150); g.fill(); g.stroke();
      out.rock_png = c.toDataURL('image/png');
    }
    return out;
  });
  const files = {};
  for (const [k, v] of Object.entries(data)) {
    const ext = v.startsWith('data:image/png') ? 'png' : 'jpg';
    const f = path.join(FIX, k + '.' + ext);
    fs.writeFileSync(f, Buffer.from(v.split(',')[1], 'base64'));
    files[k] = f;
  }
  return files;
}

// call Sprout in, right now (combo 5), with Pebble at px
const SPROUT_IN = px => `(() => { const w = PD.Game.world; QA.target(${px}); QA.advance(1.5); w.combo = 5; w.helper.cooldown = 0; w._helperEnter(); })()`;

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });

  // ===== 1. Screens at every viewport =====
  if (want('screens')) for (const vp of Object.keys(VIEWPORTS)) {
    console.log('screens @' + vp);
    let { ctx, p } = await open(b, vp);
    await sleep(2500);
    await shot(p, `screen_title_${vp}`);
    for (const [id, nm] of [['scrHow', 'how'], ['scrSettings', 'settings'], ['scrCustom', 'custom']]) {
      await p.evaluate(i => PD.UI.open(i, 'scrTitle'), id); await sleep(700);
      await shot(p, `screen_${nm}_${vp}`);
      report[`${nm}_${vp}`] = await p.evaluate(i => { const s = document.getElementById(i), pn = s.querySelector('.panel') || s; const r = pn.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), h: innerHeight, sh: pn.scrollHeight, ch: pn.clientHeight }; }, id);
      await p.evaluate(() => PD.UI.back()); await sleep(300);
    }
    await ctx.close();
    ({ ctx, p } = await open(b, vp, '&autostart=1&bot=1'));
    await sleep(900); await shot(p, `play_banner_${vp}`);
    await sleep(5000); await shot(p, `play_zone0_${vp}`);
    report[`layout_${vp}`] = await p.evaluate(() => { const v = QA.view(); return { VW: v.VW, VH: v.VH, SX: v.SX, SY: v.SY, playMin: v.layout && v.layout.playMin, playMax: v.layout && v.layout.playMax, ship: QA.ship() }; });
    await p.evaluate(() => PD.Game.pause()); await sleep(600);
    await shot(p, `screen_pause_${vp}`);
    await p.click('#btnPauseSettings').catch(e => console.log('   pause settings click failed ' + e.message)); await sleep(600);
    await shot(p, `screen_pause_settings_${vp}`);
    await p.evaluate(() => PD.UI.back()); await sleep(300);
    await p.evaluate(() => PD.Game.resume()); await sleep(1500);
    await p.evaluate(() => PD.Game.gameOver()); await sleep(1200);
    await shot(p, `screen_over_${vp}`);
    await p.click('#btnScoreCard').catch(e => console.log('   scorecard click failed ' + e.message));
    await p.waitForSelector('#scScreen:not(.hidden)', { timeout: 8000 }).catch(() => console.log('   score card did not open'));
    await sleep(600);
    await shot(p, `screen_scorecard_${vp}`);
    await ctx.close();
  }

  // ===== 2. Every season in play (bot) at every viewport =====
  if (want('levels')) for (const vp of Object.keys(VIEWPORTS)) {
    console.log('levels @' + vp);
    const { ctx, p } = await open(b, vp, '&autostart=1&bot=1');
    for (let lv = 0; lv < 4; lv++) {
      await p.evaluate(l => PD.debug.gotoLevel(l), lv);
      await sleep(5200);
      await shot(p, `zone${lv}_play_${vp}`);
    }
    // Sprout on screen during play
    await p.evaluate(() => { PD.debug.gotoLevel(0); }); await sleep(2600);
    await p.evaluate(() => { const w = PD.Game.world; w.combo = 5; w.helper.cooldown = 0; w._helperEnter(); }); await sleep(2500);
    await shot(p, `play_sprout_${vp}`);
    await ctx.close();
  }

  // ===== 3. Season transitions: crossfade + banner at 3 moments =====
  if (want('trans')) for (const vp of ['d1280', 'iphoneP', 'iphoneL', 'ipad']) {
    console.log('transitions @' + vp);
    const { ctx, p } = await open(b, vp, '&autostart=1&bot=1');
    await sleep(3000);
    for (const [from, to] of [[0, 1], [1, 2], [2, 3], [3, 0]]) {
      await p.evaluate(f => { PD.debug.setSpeed(1); PD.debug.gotoLevel(f); }, from); await sleep(2500);
      await p.evaluate(t => { PD.debug.setSpeed(0); PD.debug.gotoLevel(t); }, to);
      for (const ms of [250, 700, 1400]) {
        await p.evaluate(t => QA.advance(t), ms === 250 ? 0.25 : ms === 700 ? 0.45 : 0.7);
        await raf(p);
        await shot(p, `trans_${from}to${to}_${ms}ms_${vp}`);
      }
    }
    await ctx.close();
  }

  // ===== 4. Motion bursts (contact sheets) at 1280 =====
  if (want('bursts')) {
    console.log('bursts');
    const { ctx, p } = await open(b, 'd1280', '&autostart=1');
    await freezeInPlay(p, 0);
    await p.evaluate(() => { QA.target(560); QA.advance(2.5); const sh = PD.Game.world.ship; sh.x = 380; sh.dir = 1; sh.vx = 24; sh.turn = 1; QA.advance(0.5); });
    const S = await p.evaluate(() => QA.snail());
    const shipRegion = async () => { const s = await p.evaluate(() => QA.ship()); return [Math.round(s.x) - 130, 150, 260, 190]; };
    // Mama walking: one full stride (≈ 70 px) in 12 frames, region follows her (feet should not skate)
    await burst(b, p, 'burst_mama_walk', { title: 'Mama walking (one stride, camera follows her): frame swap, bob, sway', frames: 12, dt: 0.24, region: shipRegion });
    // fixed camera: is the walk frame swap a snap?
    await burst(b, p, 'burst_mama_walk_fixed', { title: 'Mama walking, fixed camera (feet vs ground)', frames: 8, dt: 0.4, region: [300, 160, 360, 200] });
    // crouch / hup / egg launch
    await burst(b, p, 'burst_launch', { title: 'Mama crouch (telegraph glow + footprint) → hup → egg leaves the nest', frames: 12, dt: 0.08, region: async () => { const s = await p.evaluate(() => QA.ship()); return [Math.round(s.x) - 200, 40, 560, 460]; },
      setup: `QA.clearItems(); QA.fire('star', ${Math.round(S.rimX + 160)}, {color:1});` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(1); });
    // full flight: rising / apex / falling + tumble, wide
    await burst(b, p, 'burst_flight', { title: 'Flight: egg rises, tumbles, falls toward the footprint (whole scene)', frames: 12, dt: 0.22, region: [0, 0, 960, 540], cols: 3,
      setup: `QA.clearItems(); QA.fire('star', 820, {color:0});` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(1); });
    // gold flight
    await burst(b, p, 'burst_flight_gold', { title: 'Golden egg flight (sparkle trail)', frames: 9, dt: 0.25, region: [0, 0, 960, 540], cols: 3,
      setup: `QA.clearItems(); QA.fire('gold', 200);` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(1); });
    // catch into Pebble's basket
    await burst(b, p, 'burst_catch', { title: 'Catch: egg falls into Pebble\'s basket, happy frame, +10', frames: 12, dt: 0.05, region: [S.rimX - 120, 230, 240, 260],
      setup: `QA.clearItems(); QA.place('star', ${S.rimX}, ${S.rimY - 150}, {vy: 330, _g: 600, color: 2});` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(1.5); });
    await burst(b, p, 'burst_gold', { title: 'Golden egg caught (halo, sparkle, +50, banner)', frames: 12, dt: 0.08, region: [S.rimX - 300, 100, 600, 420],
      setup: `QA.clearItems(); QA.place('gold', ${S.rimX}, ${S.rimY - 150}, {vy: 330, _g: 600});` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(2); const w = PD.Game.world; w.snail.invuln = 0; });
    // pinecone bonk + dizzy
    await burst(b, p, 'burst_bonk', { title: 'Pinecone caught: Bonk!, dizzy frame + stars, heart lost', frames: 12, dt: 0.08, region: [S.rimX - 200, 140, 400, 380],
      setup: `QA.clearItems(); QA.place('puff', ${S.rimX}, ${S.rimY - 120}, {vy: 300, _g: 600});` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(3); PD.Game.world.hearts = PD.Game.world.heartsMax; });
    // miss: a real egg arc coming down far from Pebble → bounce + roll on the grass
    await burst(b, p, 'burst_miss', { title: 'Miss: egg lands on the grass, bounces softly, rolls, settles, fades (never cracks)', frames: 16, dt: 0.1, region: [100, 300, 420, 230],
      setup: `QA.clearItems(); PD.Game.world.combo=5; PD.Game.world.helper.cooldown=99; QA.place('star', 250, 380, {vy: 320, vx: 40, _g: 600, color: 1, mark: 270, markA: 1});` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(1); });
    await burst(b, p, 'burst_roll', { title: 'Pinecone lands: bounces, rolls, stops, fades', frames: 12, dt: 0.12, region: [100, 330, 420, 210],
      setup: `QA.clearItems(); QA.place('puff', 180, 380, {vy: 340, vx: 90, _g: 600, mark: 200, markA: 1});` });
    await p.evaluate(() => { QA.clearItems(); QA.advance(2); });
    // Frog Hop
    await burst(b, p, 'burst_hop', { title: 'Frog Hop: take-off stretch, arc, shadow shrinks, grass bits, landing squash', frames: 12, dt: 0.07, region: [S.x - 160, 230, 320, 270],
      setup: `QA.clearItems(); (()=>{const w=PD.Game.world; w.jet.charge=1; w.jet.air=false; w.action();})()` });
    await p.evaluate(() => QA.advance(3));
    // Pebble moving left → right
    await p.evaluate(() => { QA.target(120); QA.advance(3); });
    await burst(b, p, 'burst_move', { title: 'Pebble hopping left → right (tilt, mirror, basket sway)', frames: 12, dt: 0.07, region: [40, 300, 880, 200], setup: `QA.target(840)` });
    // Mama turning around at the end of her walk
    await p.evaluate(() => { const w = PD.Game.world, r = w._shipRange(); w.ship.x = r[1] - 30; w.ship.dir = 1; w.ship.vx = 24; w.ship.turn = 1; QA.advance(0.1); });
    await burst(b, p, 'burst_turn', { title: 'Mama reaches the end of her walk and turns around', frames: 12, dt: 0.3, region: [560, 140, 400, 220] });
    // winter slide + autumn gust
    await p.evaluate(() => { PD.debug.gotoLevel(2); QA.advance(2.8); QA.clearItems(); PD.Game.renderer.banner = null; const w = PD.Game.world; w._windNext = 0.05; QA.target(480); });
    await burst(b, p, 'burst_gust', { title: 'Autumn Breeze: gust pushes flying eggs, footprints slide, windsock', frames: 12, dt: 0.2, region: [0, -0, 960, 540], cols: 3,
      setup: `QA.fire('star', 300, {color:0}); QA.fire('star', 640, {color:2});` });
    await ctx.close();
  }

  // ===== 5. Sprout the helper: enter / walk / catch / leave + both baskets with eggs =====
  if (want('sprout')) {
    console.log('sprout');
    const { ctx, p } = await open(b, 'd1280', '&autostart=1&debug=0');
    await freezeInPlay(p, 0);
    await p.evaluate(SPROUT_IN(260));
    await burst(b, p, 'burst_sprout_enter', { title: 'Sprout enters from the far side (Pebble at x 260)', frames: 12, dt: 0.12, region: [480, 260, 480, 240] });
    // a real egg launched far from Pebble: does she walk under it and catch it?
    const align = [];
    await burst(b, p, 'burst_sprout_catch', { title: 'Sprout walks under a far egg and catches it in her leaf basket', frames: 16, dt: 0.12, region: [400, 120, 560, 380],
      setup: `QA.fire('star', 760, {color:2});`,
      each: `(() => { const w = PD.Game.world, H = w.helper; window._al = window._al || []; for (const it of w.items) if (it.claim === 'helper' && it.state === 'caught') window._al.push({ id: it.id, dx: +(it.x - H.rimX).toFixed(1), dy: +(it.y - H.rimY).toFixed(1), t: +it.t.toFixed(2) }); })()` });
    report.sproutAlign = await p.evaluate(() => window._al || []);
    report.sproutAfterCatch = await p.evaluate(() => QA.helper());
    // close-up with two caught eggs in each basket
    await p.evaluate(() => {
      QA.clearItems(); const w = PD.Game.world, s = w.snail, H = w.helper;
      H.state = 'help'; H.vx = 0; H.x = 700; H.face = -1; w._helperRim(); H._px = H.x; H._prx = H.rimX; H.frame = 'catch';
      QA.place('star', s.rimX, s.rimY + 4, { state: 'caught', t: 0.05, color: 0, claim: null });
      QA.place('gold', s.rimX + 6, s.rimY + 2, { state: 'caught', t: 0.05, claim: null });
      QA.place('star', H.rimX, H.rimY + 4, { state: 'caught', t: 0.05, color: 1, claim: 'helper' });
      QA.place('star', H.rimX + 5, H.rimY + 2, { state: 'caught', t: 0.05, color: 2, claim: 'helper' });
    });
    await raf(p);
    const s = await p.evaluate(() => QA.snail()), h = await p.evaluate(() => QA.helper());
    await shot(p, 'close_basket_pebble', { clip: await clipS(p, s.x - 80, s.y - 90, 160, 140) });
    await shot(p, 'close_basket_sprout', { clip: await clipS(p, h.x - 110, 320, 220, 160) });
    // the same in real time (items sinking into the baskets, t from 0 → 0.4)
    await p.evaluate(() => { const w = PD.Game.world; for (const it of w.items) it.t = 0; });
    await burst(b, p, 'burst_baskets', { title: 'Caught eggs sinking into both baskets', frames: 8, dt: 0.06, region: [s.x - 100, 300, h.x - s.x + 220, 190], cols: 4 });
    // leave
    await p.evaluate(() => { QA.clearItems(); PD.Game.world._helperLeave('streak'); });
    await burst(b, p, 'burst_sprout_leave', { title: 'Streak broken: "Bye, Sprout!" and she trots off', frames: 12, dt: 0.12, region: [400, 260, 560, 240] });
    // facing-right variant
    await p.evaluate(() => { const w = PD.Game.world; w.helper.cooldown = 0; w.helper.on = false; w.helper.state = 'off'; });
    await p.evaluate(SPROUT_IN(760));
    await burst(b, p, 'burst_sprout_enter_left', { title: 'Sprout enters from the left (Pebble at x 760)', frames: 10, dt: 0.12, region: [0, 260, 480, 240] });
    await ctx.close();
  }

  // ===== 6. Footprint marker close-ups on every season =====
  if (want('marks')) {
    console.log('marks');
    const { ctx, p } = await open(b, 'd1280', '&autostart=1');
    for (let z = 0; z < 4; z++) {
      await freezeInPlay(p, z);
      await p.evaluate(() => { QA.target(480); QA.advance(2); QA.clearItems(); QA.mark('star', 180); QA.mark('gold', 330); QA.mark('puff', 640); QA.mark('star', 800); });
      await raf(p);
      await shot(p, `marks_zone${z}`, { clip: await clipS(p, 100, 400, 780, 140) });
    }
    await ctx.close();
  }

  // ===== 7. Readability lineups per season: normal / greyscale / deuteranopia / protanopia =====
  if (want('lineups')) for (const vp of ['d1280', 'iphoneP']) {
    console.log('lineups @' + vp);
    const { ctx, p } = await open(b, vp, '&autostart=1');
    await p.evaluate(() => {
      document.body.insertAdjacentHTML('beforeend', '<svg xmlns="http://www.w3.org/2000/svg" width="0" height="0" style="position:absolute"><filter id="deut"><feColorMatrix type="matrix" values="0.367 0.861 -0.228 0 0  0.280 0.673 0.047 0 0  -0.012 0.043 0.969 0 0  0 0 0 1 0"/></filter><filter id="prot"><feColorMatrix type="matrix" values="0.152 1.053 -0.205 0 0  0.115 0.786 0.099 0 0  -0.004 -0.048 1.052 0 0  0 0 0 1 0"/></filter></svg>');
    });
    for (let z = 0; z < 4; z++) {
      await freezeInPlay(p, z);
      const L = await p.evaluate(() => QA.view().layout);
      await p.evaluate(({ lo, hi }) => {
        const m = (lo + hi) / 2, sp = (hi - lo) / 10;
        QA.target(m); QA.advance(2); QA.clearItems();
        // sky band
        QA.place('star', lo + sp * 1, 160, { color: 0 }); QA.place('star', lo + sp * 2, 160, { color: 1 }); QA.place('star', lo + sp * 3, 160, { color: 2 });
        QA.place('gold', lo + sp * 7, 150); QA.place('puff', lo + sp * 8.5, 170);
        // far bank / stream band
        QA.place('star', lo + sp * 1, 300, { color: 0 }); QA.place('star', lo + sp * 2, 330, { color: 1 }); QA.place('star', lo + sp * 3, 360, { color: 2 });
        QA.place('gold', lo + sp * 7, 320); QA.place('puff', lo + sp * 8.5, 350);
        // meadow (next to Pebble)
        QA.place('star', m - 70, 420, { color: 0 }); QA.place('puff', m + 70, 420);
        QA.place('star', lo + sp * 0.6, 470, { color: 2 }); QA.place('puff', lo + sp * 9.4, 460);
        QA.mark('star', lo + sp * 1.5); QA.mark('gold', lo + sp * 3); QA.mark('puff', lo + sp * 7); QA.mark('star', lo + sp * 8.6);
      }, { lo: L.playMin, hi: L.playMax });
      await raf(p);
      for (const [f, css] of [['normal', ''], ['grey', 'grayscale(1)'], ['deut', 'url(#deut)'], ['prot', 'url(#prot)']]) {
        await p.evaluate(c => { document.getElementById('game').style.filter = c; }, css);
        await raf(p);
        await shot(p, `lineup_zone${z}_${f}_${vp}`);
      }
      await p.evaluate(() => { document.getElementById('game').style.filter = ''; });
      // popup texts on this season (frozen mid-life), as the game emits them
      await p.evaluate(({ lo, hi }) => {
        QA.clearItems(); const R = PD.Game.renderer, s = PD.Game.world.snail;
        R.texts.push({ text: '+10', x: s.x, y: s.rimY - 44, life: 0.25, max: 0.9, size: 20, color: '#ffffff' });
        R.texts.push({ text: '+30', x: lo + 130, y: 260, life: 0.25, max: 0.9, size: 29, color: '#ffe14d' });
        R.texts.push({ text: 'Bonk!', x: s.x, y: s.rimY - 70, life: 0.25, max: 0.9, size: 30, color: '#fff27a' });
        R.texts.push({ text: 'Streak lost', x: lo + 80, y: 430, life: 0.25, max: 0.9, size: 20, color: '#ffe0f0' });
        R.texts.push({ text: 'Bye, Sprout!', x: hi - 80, y: 360, life: 0.25, max: 1.1, size: 20, color: '#fff3c4' });
        R.texts.push({ text: '×2 STREAK!', x: 480, y: 150, life: 0.4, max: 1.3, size: 38, color: '#ffe14d', big: true });
        R.texts.push({ text: 'The new nest is full!', x: 480, y: 190, life: 0.4, max: 1.6, size: 40, color: '#ffe14d', big: true });
        R.texts.push({ text: 'Sprout is here to help!', x: 480, y: 240, life: 0.4, max: 1.6, size: 30, color: '#ffe066', big: true });
      }, { lo: L.playMin, hi: L.playMax });
      await raf(p);
      await shot(p, `texts_zone${z}_${vp}`);
    }
    await ctx.close();
  }

  // ===== 8. Custom pictures through Change Pictures (setInputFiles on the customise screen) =====
  if (want('custom')) for (const vp of ['d1280', 'iphoneP', 'iphoneL']) {
    console.log('custom pictures @' + vp);
    const { ctx, p } = await open(b, vp);
    const fx = await makeFixtures(p);
    await p.evaluate(() => PD.UI.open('scrCustom', 'scrTitle')); await sleep(400);
    const set = async (slot, file) => {
      await p.evaluate(s => { PD.UI._pickSlot = s; document.getElementById('toast').textContent = ''; }, slot);
      await p.setInputFiles('#filePick', file);
      await p.waitForFunction(() => document.getElementById('toast').textContent.length > 0, null, { timeout: 10000 }).catch(() => {});
      console.log('   ' + slot + ': ' + await p.evaluate(() => document.getElementById('toast').textContent));
      await sleep(400);
    };
    await set('hero', fx.hero_png);
    await set('star', fx.egg_png);
    await set('puff', fx.rock_png);
    await set('bg_sunny', fx.bg_day);
    await set('bg_snow', fx.bg_night);
    await sleep(500);
    await shot(p, `custom_screen_filled_${vp}`);
    await p.evaluate(() => PD.UI.back()); await sleep(1500);
    await shot(p, `custom_title_${vp}`);
    await p.evaluate(() => { PD.Game.botMode = true; PD.Game.startGame(); PD.debug.setBot(true, 1); });
    await installHelpers(p);
    await sleep(6000); await shot(p, `custom_play_zone0_${vp}`);
    await p.evaluate(() => PD.debug.gotoLevel(3)); await sleep(6000); await shot(p, `custom_play_zone3_${vp}`);
    await freezeInPlay(p, 0);
    const L = await p.evaluate(() => QA.view().layout);
    await p.evaluate(({ lo, hi }) => {
      const sp = (hi - lo) / 10; QA.target((lo + hi) / 2); QA.advance(2); QA.clearItems();
      QA.place('star', lo + sp, 200, { color: 0 }); QA.place('star', lo + sp * 2.2, 330, { color: 1 }); QA.place('gold', lo + sp * 3.4, 250);
      QA.place('puff', lo + sp * 7, 330); QA.place('puff', lo + sp * 8.6, 470); QA.mark('star', lo + sp * 2); QA.mark('puff', lo + sp * 7.5);
      const s = PD.Game.world.snail; QA.place('star', s.rimX, s.rimY + 4, { state: 'caught', t: 0.05, color: 2 });
    }, { lo: L.playMin, hi: L.playMax });
    await raf(p); await shot(p, `custom_lineup_zone0_${vp}`);
    await p.evaluate(() => { PD.Game.world.snail.frame = 'zap'; }); await raf(p); await shot(p, `custom_dizzy_${vp}`);
    await ctx.close();
  }

  fs.writeFileSync(path.join(OUT, 'report.json'), JSON.stringify(report, null, 1));
  console.log(errs.length ? 'CONSOLE ERRORS:\n' + errs.join('\n') : 'no console errors');
  await b.close();
})().catch(e => { console.error(e); process.exit(1); });
