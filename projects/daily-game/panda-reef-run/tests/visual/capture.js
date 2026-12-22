// Visual QA capture for Suki's Cupcake Reef (magnet twist): every screen at 3 sizes (incl. the title bot demo), every
// time of day (natural + staged rows), the level change (party arch, crossfade, banner, hint), the MAGNET (object
// approaching, pickup, mid-pull sheet, warn blink, end), motion contact sheets (swim cycle, swim-hop, bumps on coral /
// sponge / log / pufferfish, pufferfish bounce), HUD crops per time of day at phone size, custom pictures via
// setInputFiles on Change Pictures, and deuteranopia / protanopia / greyscale checks. Report-only: PNGs to tests/out/visual/.
// Run:  node tests/visual/capture.js [group...]
// groups: screens tod change magnet motion hud props custom juice cvd   (default: all; cvd uses tod_* and magnet_* shots)
//
// The game is frozen with SR.debug.setSpeed(0) and advanced by hand with fixed 1/120 s steps (Game.step +
// Renderer.update), then drawn synchronously, so every frame is deterministic for the seed.
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const want = process.argv.slice(2); const on = g => !want.length || want.includes(g);

// device profiles (desktop DPR 2, phones DPR 3). `safe` = simulated safe-area insets in CSS px (Chromium has no env(safe-area-inset-*)).
const DEV = {
  desk:   { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 2, safe: [0, 0, 0, 0] },
  phoneL: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, safe: [0, 47, 21, 47], notch: 'landscape' },
  phone:  { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true, safe: [47, 0, 34, 0], notch: 'portrait' }
};
const errs = [];
let browser;

async function open(dev, query) {
  const d = DEV[dev];
  const ctx = await browser.newContext({ viewport: d.viewport, deviceScaleFactor: d.deviceScaleFactor, hasTouch: !!d.hasTouch, isMobile: !!d.isMobile });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(dev + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(dev + ' console: ' + m.text()); });
  await p.goto(GAME + '?mute=1&seed=7' + (query ? '&' + query : ''));
  await p.waitForFunction(() => window.SR && SR.debug && SR.debug.mode !== 'boot' && SR.Game.world, null, { timeout: 20000 });
  const [t, r, b, l] = d.safe;
  await p.addStyleTag({ content: `#safeProbe{padding:${t}px ${r}px ${b}px ${l}px !important}
    .screen{padding:${t}px ${r}px ${b}px ${l}px !important}` });
  if (d.notch) await p.evaluate(kind => {
    const css = 'position:fixed;z-index:9999;pointer-events:none;background:rgba(0,0,0,.92);';
    const add = s => { const e = document.createElement('div'); e.style.cssText = css + s; document.body.appendChild(e); };
    if (kind === 'portrait') { add('top:11px;left:50%;width:126px;height:37px;margin-left:-63px;border-radius:20px'); add('bottom:8px;left:50%;width:134px;height:5px;margin-left:-67px;border-radius:3px'); }
    if (kind === 'landscape') { add('left:11px;top:50%;width:37px;height:126px;margin-top:-63px;border-radius:20px'); add('bottom:7px;left:50%;width:200px;height:5px;margin-left:-100px;border-radius:3px'); }
  }, d.notch);
  await p.evaluate(() => {
    SR.Game.relayout && SR.Game.relayout();
    const G = SR.Game;
    window.__adv = (sec, until) => {
      const h = 1 / 120, n = Math.round(sec / h);
      for (let i = 0; i < n; i++) { G.step(h); G.renderer.update(h); if (until && until()) return true; }
      return false;
    };
    window.__draw = () => G.renderer.draw(G.mode);
    window.__grab = (rect, outW) => {
      const R = G.renderer, c = R.canvas, px = R.px;
      const [x, y, w, h] = rect || [0, 0, R.VW, R.VH];
      const o = document.createElement('canvas'), k = outW / w; o.width = outW; o.height = Math.round(h * k);
      o.getContext('2d').drawImage(c, x * px, y * px, w * px, h * px, 0, 0, o.width, o.height);
      return o.toDataURL('image/png');
    };
    window.__heroRect = (wU, up, down) => {   // rect around Suki in logical px
      const R = G.renderer, L = R.laneW0, cx = Math.max(wU * L, Math.min(R.VW - wU * L, R.proj(G.world.hero.x, 0, 0, R.camX()).sx));
      return [cx - wU * L, R.footY - up * L, 2 * wU * L, (up + down) * L];
    };
    window.__clear = () => { G.world.objects.length = 0; };
    window.__quiet = () => { const R = G.renderer; R.hintOn = false; R.banner = null; R.gravMsg = 0; R.texts.length = 0; };
    // put the level at progress p (light / vis / lantern follow the world's own curve)
    window.__progress = (p) => {
      const w = G.world; w.levelDist = p * w.goal; w.endS = w.dist + (1 - p) * w.goal; w.levelT = 99;
      __adv(1 / 60);
    };
    window.__sheet = (frames, cols, labels, title) => Promise.all(frames.map(src => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; }))).then(ims => {
      const fw = ims[0].width, fh = ims[0].height, rows = Math.ceil(ims.length / cols), pad = 6, top = 30, lab = 18;
      const c = document.createElement('canvas'); c.width = cols * (fw + pad) + pad; c.height = top + rows * (fh + lab + pad) + pad;
      const g = c.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
      g.fillStyle = '#fff'; g.font = 'bold 16px sans-serif'; g.fillText(title, pad, 21);
      ims.forEach((im, i) => {
        const x = pad + (i % cols) * (fw + pad), y = top + Math.floor(i / cols) * (fh + lab + pad);
        g.fillStyle = '#ccc'; g.font = '12px monospace'; g.fillText(labels[i] || '', x, y + 13);
        g.drawImage(im, x, y + lab);
      });
      return c.toDataURL('image/png');
    });
    // numbers for the report: light, vis, lantern, the screen y where vis lands, sample pixel luminance at Suki / an cake / the trail
    window.__probe = () => {
      const R = G.renderer, w = G.world, cx = R.camX();
      const lum = (x, y) => { const d = R.ctx.getImageData(Math.round(x * R.px), Math.round(y * R.px), 1, 1).data; return +(0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]).toFixed(0); };
      const pv = R.proj(0, 0, Math.min(36, w.vis), cx);
      return { zone: w.zone, progress: +(w.progress || 0).toFixed(2), light: +(w.light || 0).toFixed(2), vis: +(w.vis || 0).toFixed(1), lantern: +(w.lantern || 0).toFixed(2),
        speed: +w.speed.toFixed(2), seeSec: +((w.vis - 0.5) / w.speed).toFixed(2), visY: +pv.sy.toFixed(0), horizonY: R.horizonY, footY: +R.footY.toFixed(0),
        trailLumNear: lum(R.VW / 2 + R.laneW0 * 0.5, R.footY - 4), trailLumMid: lum(R.VW / 2 + R.laneW0 * 0.25, R.proj(0, 0, 6, cx).sy) };
    };
  });
  return p;
}
const save = (name, dataUrl) => fs.writeFileSync(path.join(OUT, name + '.png'), Buffer.from(dataUrl.split(',')[1], 'base64'));
const shot = async (p, name) => { await p.evaluate(() => window.__draw && __draw()); await p.screenshot({ path: path.join(OUT, name + '.png') }); };
const freezePlay = async (p, opts) => {
  await p.evaluate(o => {
    const G = SR.Game; G.speed = 1; G.startGame(); SR.debug.setSpeed(0);
    if (o && o.bot) SR.debug.setBot(true, o.bot); else SR.debug.setBot(false);
    if (o && o.level) SR.debug.gotoLevel(o.level);
  }, opts || {});
};
const probes = {};

async function motion(p, name, title, setup, { n = 16, dt = 0.06, cols = 8, rect = 'hero', outW = 220, pre = 0 } = {}) {
  await p.evaluate(setup);
  if (pre) await p.evaluate(s => __adv(s), pre);
  const frames = [], labels = [];
  for (let i = 0; i < n; i++) {
    const f = await p.evaluate(([r, w]) => {
      __draw();
      const rect = r === 'hero' ? __heroRect(1.2, 2.8, 0.4) : r === 'wide' ? __heroRect(2.6, 3.4, 0.5) : r;
      return __grab(rect, w);
    }, [rect, outW]);
    const st = await p.evaluate(() => { const h = SR.Game.world.hero; return 'y' + h.y.toFixed(2) + ' ' + (h.mood || ''); });
    frames.push(f); labels.push(Math.round(i * dt * 1000) + 'ms ' + st);
    await p.evaluate(s => __adv(s), dt);
  }
  save(name, await p.evaluate(([f, c, l, t]) => __sheet(f, c, l, t), [frames, cols, labels, title]));
}

// a staged row set to judge visibility: obstacles at z 4..30 in all lanes + cake rows near and far
const STAGE = `const w = SR.Game.world; w.objects.length = 0; w.hero.invuln = 0;
  w.spawn('tower', -1, 6, { variant: 0 }); w.spawn('blocks', 1, 9); w.spawn('tower', 1, 13, { variant: 1 });
  if (w.zone >= 2) w.spawn('ball', 0, 11, { vx: 1.2 });
  w.spawn('blocks', 0, 17); w.spawn('tower', -1, 21, { variant: 1 }); w.spawn('tower', 0, 25, { variant: 0 }); w.spawn('blocks', 1, 29);
  for (let i = 0; i < 5; i++) w.spawn('cake', 0, 2.5 + i * 0.9, { variant: i % 3 });
  for (let i = 0; i < 4; i++) w.spawn('cake', 1, 15 + i * 1.0, { variant: (i + 1) % 3 });
  for (let i = 0; i < 6; i++) { const s = i / 5; w.spawn('cake', -1, 10 + i * 0.9, { variant: (i + 2) % 3, y: 0.35 + 2.4 * s * (1 - s) }); }`;

(async () => {
  browser = await chromium.launch({ args: ['--allow-file-access-from-files'] });

  // ---------------------------------------------------------------- screens × 3 sizes
  if (on('screens')) for (const dev of Object.keys(DEV)) {
    const p = await open(dev);
    await p.waitForTimeout(2500);
    await shot(p, `screen_${dev}_title`);
    await p.waitForTimeout(4000); await shot(p, `screen_${dev}_title_later`);
    for (const [id, nm] of [['scrHow', 'how'], ['scrSettings', 'settings'], ['scrCustom', 'custom']]) {
      await p.evaluate(i => SR.UI.open(i, 'scrTitle'), id); await p.waitForTimeout(500);
      await p.screenshot({ path: path.join(OUT, `screen_${dev}_${nm}.png`) });
      const scrolls = await p.evaluate(i => { const el = document.querySelector('#' + i + ' .panel'); if (el && el.scrollHeight > el.clientHeight + 4) { el.scrollTop = 1e5; return true; } return false; }, id);
      if (scrolls) { await p.waitForTimeout(200); await p.screenshot({ path: path.join(OUT, `screen_${dev}_${nm}_scrolled.png`) }); }
    }
    await p.evaluate(() => SR.UI.show('scrTitle'));
    await freezePlay(p, { bot: 0.9 });
    await p.evaluate(() => __adv(0.5)); await shot(p, `screen_${dev}_play_banner`);
    await p.evaluate(() => __adv(4)); await shot(p, `screen_${dev}_play_hints`);
    await p.evaluate(() => SR.Game.pause()); await p.waitForTimeout(500); await shot(p, `screen_${dev}_pause`);
    await p.evaluate(() => SR.Game.resume());
    // game over at the sunset with 2 levels cleared → silver medal
    await p.evaluate(() => {
      SR.debug.gotoLevel(2); __adv(3.5);
      SR.debug.setBot(false); const w = SR.Game.world; w.hearts = 1; w.cakes = 37; w.score = 1240; w.hero.invuln = 0;
      __clear(); w.spawn('tower', Math.round(w.hero.x), 3); __adv(6, () => SR.Game.mode === 'over');
    });
    await p.waitForTimeout(900); await shot(p, `screen_${dev}_over`);
    await p.context().close();
  }

  // ---------------------------------------------------------------- every time of day at early / mid / late progress
  if (on('tod')) for (const dev of Object.keys(DEV)) {
    const p = await open(dev);
    await freezePlay(p, { bot: 0.95 });
    const PTS = [[0, [0.05, 0.5, 0.95]], [1, [0.5]], [2, [0.1, 0.45, 0.55, 0.7, 0.95]], [3, [0.1, 0.5, 0.9]]];
    for (const [lv, ps] of PTS) {
      await p.evaluate(l => { SR.debug.gotoLevel(l); __adv(3.5); }, lv);
      for (const pr of ps) {
        const tag = `tod${lv}_p${String(Math.round(pr * 100)).padStart(2, '0')}_${dev}`;
        // natural play (bot running) then a staged row set (bot off, frozen positions)
        await p.evaluate(pp => { SR.debug.setBot(true, 0.95); __progress(pp); __adv(1.2); __quiet(); }, pr);
        await shot(p, tag + '_play');
        await p.evaluate(s => { SR.debug.setBot(false); new Function(s)(); __adv(0.05); __quiet(); }, STAGE);
        await shot(p, tag + '_staged');
        probes[tag] = await p.evaluate(() => __probe());
      }
    }
    await p.context().close();
  }

  // ---------------------------------------------------------------- level change: party arch, crossfade, banner, lantern pop
  if (on('change')) for (const dev of ['desk', 'phone', 'phoneL']) {
    const p = await open(dev);
    await freezePlay(p, { bot: 1 });
    for (const from of [0, 2]) {   // dawn → noon and sunset → night
      await p.evaluate(l => { SR.debug.gotoLevel(l); __adv(3); const w = SR.Game.world; w.levelDist = w.goal - 22; w.endS = w.dist + 22; w.levelT = 99; __clear(); __quiet(); }, from);
      for (const [z, nm] of [[20, 'arch_far'], [10, 'arch_mid'], [4, 'arch_near'], [1.2, 'arch_through']]) {
        await p.evaluate(zz => { const w = SR.Game.world; __adv(5, () => w.endS == null || w.endS - w.dist <= zz); }, z);
        await shot(p, `change${from}_${dev}_${nm}`);
      }
      await p.evaluate(l => { const w = SR.Game.world; __adv(3, () => w.level > l); }, from);
      for (const [t, nm] of [[0.05, 't0.05'], [0.3, 't0.35'], [0.35, 't0.7'], [0.5, 't1.2'], [1.3, 't2.5'], [0.6, 't3.1'], [0.5, 't3.6_hint']]) {
        await p.evaluate(s => __adv(s), t); await shot(p, `change${from}_${dev}_xfade_${nm}`);
      }
    }
    // the lantern lighting moment in the sunset
    await p.evaluate(() => { SR.debug.gotoLevel(2); __adv(3); __quiet(); const w = SR.Game.world; w.levelDist = w.goal * 0.49; w.endS = w.dist + w.goal * 0.51; w.levelT = 99; __adv(3, () => w.progress >= 0.5); __adv(0.25); });
    await shot(p, `change_${dev}_lantern_on`);
    // new day (night → dawn)
    await p.evaluate(() => { SR.debug.gotoLevel(3); __adv(3); const w = SR.Game.world; w.levelDist = w.goal - 3; w.endS = w.dist + 3; __adv(3, () => w.level > 3); __adv(0.6); });
    await shot(p, `change_${dev}_newday_banner`);
    await p.context().close();
  }

  // ---------------------------------------------------------------- the MAGNET: approach, pickup, pull, warn, end
  if (on('magnet')) for (const dev of ['desk', 'phoneL', 'phone']) {
    const p = await open(dev);
    await freezePlay(p);
    for (const lv of (dev === 'desk' ? [0, 3] : [1])) {
      const tag = `magnet_${dev}_z${lv}`;
      await p.evaluate(l => { SR.debug.gotoLevel(l); __adv(3.5); __progress(0.3); __clear(); __quiet(); const w = SR.Game.world; w.hero.invuln = 0;
        w.spawn('magnet', 0, 14);
        for (let i = 0; i < 6; i++) { w.spawn('cake', -1, 17 + i * 1.0, { variant: i % 3 }); w.spawn('cake', 1, 18 + i * 1.0, { variant: (i + 1) % 3 }); w.spawn('cake', 0, 19 + i * 1.1, { variant: (i + 2) % 3 }); }
        w.spawn('tower', -1, 10, { variant: 0 }); w.spawn('tower', 1, 12, { variant: 1 }); __adv(0.02); }, lv);
      await shot(p, tag + '_approach_far');
      await p.evaluate(() => { const w = SR.Game.world; __adv(5, () => { const m = w.objects.find(o => o.kind === 'magnet'); return !m || m.z < 4; }); __quiet(); });
      await shot(p, tag + '_approach_near');
      await p.evaluate(() => { const w = SR.Game.world; __adv(3, () => !!w.magnet); __adv(0.05); });
      await shot(p, tag + '_pickup');
      // mid-pull contact sheet (wide crop around Suki and the lanes)
      const frames = [], labels = [];
      for (let i = 0; i < 12; i++) {
        frames.push(await p.evaluate(() => { __draw(); const R = SR.Game.renderer; return __grab([0, R.horizonY - 20, R.VW, R.VH - R.horizonY + 20], 420); }));
        labels.push(Math.round(i * 80) + 'ms after pickup');
        await p.evaluate(() => __adv(0.08));
      }
      save(tag + '_pull_sheet', await p.evaluate(([f, l, t]) => __sheet(f, 4, l, t), [frames, labels, 'Magnet pull, 80 ms steps']));
      await p.evaluate(() => { __quiet(); }); await shot(p, tag + '_pull_mid');
      // warn blink: jump to t = 1.2 s left, capture both blink phases
      await p.evaluate(() => { const w = SR.Game.world, m = w.magnet; if (m) { m.t = 1.3; } __adv(0.05); __quiet(); });
      const wf = [], wl = [];
      for (let i = 0; i < 6; i++) {
        wf.push(await p.evaluate(() => { __draw(); return __grab(null, 520); })); wl.push('warn +' + i * 60 + 'ms'); await p.evaluate(() => __adv(0.06));
      }
      save(tag + '_warn_sheet', await p.evaluate(([f, l, t]) => __sheet(f, 3, l, t), [wf, wl, 'Magnet warn blink (last 1.5 s)']));
      await p.evaluate(() => { const w = SR.Game.world; __adv(3, () => !w.magnet); __adv(0.1); __quiet(); });
      await shot(p, tag + '_end');
    }
    // giveMagnet in the middle of a dense natural row (bot on), several cakes in flight
    await p.evaluate(() => { SR.debug.gotoLevel(2); __adv(3.5); __progress(0.5); SR.debug.setBot(true, 1); __adv(1);
      const w = SR.Game.world; for (let i = 0; i < 8; i++) { w.spawn('cake', -1, 3 + i * 0.8, { variant: i % 3 }); w.spawn('cake', 1, 3.4 + i * 0.8, { variant: (i + 1) % 3 }); }
      SR.debug.giveMagnet(); __adv(0.35); __quiet(); });
    await shot(p, `magnet_${dev}_swarm`);
    await p.context().close();
  }

  // ---------------------------------------------------------------- HUD per time of day at phone size (+ magnet pill)
  if (on('hud')) for (const dev of ['phoneL', 'phone']) {
    const p = await open(dev);
    await freezePlay(p, { bot: 0.95 });
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { SR.debug.gotoLevel(l); __adv(3.5); __progress(l === 2 ? 0.9 : 0.5); __adv(0.5); SR.debug.giveMagnet(); __adv(0.6); __quiet(); const w = SR.Game.world; w.cakes = 128; w.score = 12340; }, lv);
      await shot(p, `hud_${dev}_z${lv}`);
    }
    await p.context().close();
  }

  // ---------------------------------------------------------------- the party-table prop (tiny cupcakes) next to real cupcakes
  if (on('props')) {
    const p = await open('phoneL');
    await freezePlay(p);
    for (const lv of [0, 1, 2, 3]) {
      await p.evaluate(l => { SR.debug.gotoLevel(l); __adv(3.5); __clear(); __quiet(); }, lv);
      // find a frame where a prop_3 is near; scan forward
      await p.evaluate(() => { const R = SR.Game.renderer, w = SR.Game.world;
        __adv(20, () => { const its = R._items(R.camX()); return its.some(it => it.t === 'prop' && it.idx === 3 && it.z > 3 && it.z < 7); });
        __clear(); for (let i = 0; i < 4; i++) w.spawn('cake', i % 2 ? 1 : -1, 4 + i * 1.2, { variant: i % 3 }); __adv(0.02); __quiet(); });
      await shot(p, `props_phoneL_z${lv}`);
    }
    await p.context().close();
  }

  // ---------------------------------------------------------------- motion contact sheets
  if (on('motion')) for (const lvSet of [[1, 'noon'], [3, 'night']]) {
    const [lv, ln] = lvSet;
    const p = await open('desk');
    await freezePlay(p);
    await p.evaluate(l => { SR.debug.gotoLevel(l); __adv(4); __clear(); __quiet(); __progress(0.5); }, lv);
    const reset = 'const w = SR.Game.world, h = w.hero; __clear(); h.invuln = 0; w.hearts = 3; __quiet();';
    await motion(p, `motion_${ln}_swim`, `Swim cycle (${ln}), 40 ms`, new Function(reset), { n: 16, dt: 0.04 });
    await motion(p, `motion_${ln}_lane_change`, `Lane change centre -> left (lean), ${ln}, 50 ms`, new Function(reset + 'SR.debug.move(-1);'), { n: 16, dt: 0.05, rect: 'wide', outW: 260 });
    await p.evaluate(() => __adv(1));
    await motion(p, `motion_${ln}_hop`, `Swim-hop arc (${ln}), 60 ms`, new Function(reset + 'SR.debug.jump();'), { n: 18, dt: 0.06, cols: 9 });
    await p.evaluate(() => __adv(1));
    await motion(p, `motion_${ln}_bump_coral`, `Bump into a coral tower, ${ln}, 60 ms`, new Function(reset + 'w.spawn("tower", Math.round(h.x), 2.4, {variant: 0});'), { n: 16, rect: 'wide', outW: 260 });
    await p.evaluate(() => __adv(2.5));
    await motion(p, `motion_${ln}_bump_sponge`, `Bump into a sponge stack, ${ln}, 60 ms`, new Function(reset + 'w.spawn("tower", Math.round(h.x), 2.4, {variant: 1});'), { n: 16, rect: 'wide', outW: 260 });
    await p.evaluate(() => __adv(2.5));
    await motion(p, `motion_${ln}_bump_log`, `Bump into a barnacle log (no hop), ${ln}, 60 ms`, new Function(reset + 'w.spawn("blocks", Math.round(h.x), 2.4);'), { n: 16, rect: 'wide', outW: 260 });
    await p.evaluate(() => __adv(2.5));
    await motion(p, `motion_${ln}_bump_puffer`, `Pufferfish into Suki, ${ln}, 60 ms`, new Function(reset + 'w.spawn("ball", Math.round(h.x), 2.6, {vx: 0, y: 0, vy: 0});'), { n: 16, rect: 'wide', outW: 260 });
    await p.evaluate(() => __adv(2.5));
    await motion(p, `motion_${ln}_hop_log`, `Swim-hop over a log, ${ln}, 60 ms`, new Function(reset + 'w.spawn("blocks", Math.round(h.x), 3.6); SR.debug.jump();'), { n: 16, rect: 'wide', outW: 260 });
    await motion(p, `motion_${ln}_cakes`, `Cupcake pickup -> flyer to the HUD counter, ${ln}, 60 ms`, new Function(reset + 'for (let i=0;i<4;i++) w.spawn("cake", Math.round(h.x), 1.5 + i*0.9, {variant:i%3});'), { n: 16, rect: null, outW: 320 });
    if (lv === 1) {
      await p.evaluate(() => SR.debug.gotoLevel(2)); await p.evaluate(() => { __adv(3.5); __clear(); __quiet(); __progress(0.4); });
      await motion(p, 'motion_sunset_puffer', 'Pufferfish bouncing across (sunset), shadow on the floor, 100 ms', new Function(reset + 'w.spawn("ball", 1, 11, {vx: -1.5}); h.x = h.prevX = -1; h.lane = -1;'), { n: 18, dt: 0.1, cols: 6, rect: null, outW: 420 });
      await motion(p, 'motion_happy', 'Happy (level done) pose, 80 ms', new Function(reset + 'h.mood = "happy"; h.moodT = 1.2;'), { n: 16, dt: 0.08 });
    }
    await p.context().close();
  }

  // ---------------------------------------------------------------- custom pictures through the real UI (setInputFiles)
  if (on('custom')) for (const dev of ['desk', 'phone']) {
    const p = await open(dev);
    const files = await p.evaluate(async () => {
      const mk = (w, h, type, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return c.toDataURL(type, 0.85); };
      const face = mk(400, 400, 'image/png', (g) => {   // a simple round face on transparent
        g.fillStyle = '#f2c48d'; g.strokeStyle = '#8a5a2b'; g.lineWidth = 10; g.beginPath(); g.arc(200, 210, 160, 0, 7); g.fill(); g.stroke();
        g.fillStyle = '#5a3a1e'; g.beginPath(); g.arc(140, 180, 22, 0, 7); g.arc(260, 180, 22, 0, 7); g.fill();
        g.strokeStyle = '#c0392b'; g.lineWidth = 12; g.beginPath(); g.arc(200, 240, 70, 0.2, Math.PI - 0.2); g.stroke();
        g.fillStyle = '#6b3d1f'; g.beginPath(); g.ellipse(200, 70, 140, 50, 0, Math.PI, 0); g.fill();
      });
      const land = mk(1600, 900, 'image/jpeg', (g, w, h) => {   // a landscape photo: sky, hills, sun, a lake
        const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#4f8fd6'); gr.addColorStop(0.55, '#cde7f7'); gr.addColorStop(0.56, '#4c8c3a'); gr.addColorStop(1, '#2d5a26'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = '#ffe27a'; g.beginPath(); g.arc(1250, 180, 90, 0, 7); g.fill();
        g.fillStyle = '#3f6e35'; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(i * 320 + 100, 520, 260, 120, 0, Math.PI, 0); g.fill(); }
        g.fillStyle = '#ffffff'; for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(200 + i * 290, 110 + (i % 2) * 60, 90, 30, 0, 0, 7); g.fill(); }
        g.fillStyle = '#3b7fb8'; g.beginPath(); g.ellipse(800, 760, 420, 70, 0, 0, 7); g.fill();
      });
      return { face, land };
    });
    const tmp = path.join(OUT, '_tmp'); fs.mkdirSync(tmp, { recursive: true });
    const fp = path.join(tmp, 'face.png'), lp = path.join(tmp, 'landscape.jpg');
    fs.writeFileSync(fp, Buffer.from(files.face.split(',')[1], 'base64')); fs.writeFileSync(lp, Buffer.from(files.land.split(',')[1], 'base64'));
    await p.evaluate(() => SR.UI.open('scrCustom', 'scrTitle')); await p.waitForTimeout(500);
    const slotOrder = ['hero', 'cake', 'bg_dawn', 'bg_noon', 'bg_sunset', 'bg_night'];
    for (let i = 0; i < slotOrder.length; i++) {
      const [chooser] = await Promise.all([p.waitForEvent('filechooser').catch(() => null), p.locator('#slotGrid .slot').nth(i).locator('[data-act=pick]').click()]);
      const f = i < 2 ? fp : lp;
      if (chooser) await chooser.setFiles(f); else await p.setInputFiles('#filePick', f);
      await p.waitForTimeout(700);
    }
    await p.screenshot({ path: path.join(OUT, `custom_${dev}_screen.png`) });
    await p.evaluate(() => { const el = document.querySelector('#scrCustom .panel'); if (el) el.scrollTop = 1e5; }); await p.waitForTimeout(200);
    await p.screenshot({ path: path.join(OUT, `custom_${dev}_screen_scrolled.png`) });
    await p.evaluate(() => SR.UI.show('scrTitle'));
    await freezePlay(p, { bot: 0.95 });
    for (const [lv, pr, nm] of [[0, 0.1, 'dawn'], [1, 0.5, 'noon'], [2, 0.8, 'sunset'], [3, 0.5, 'night']]) {
      await p.evaluate(([l, pp, s]) => { SR.debug.gotoLevel(l); __adv(3.5); __progress(pp); SR.debug.setBot(false); new Function(s)(); __adv(0.05); __quiet(); }, [lv, pr, STAGE]);
      await shot(p, `custom_${dev}_play_${nm}`);
    }
    await p.evaluate(() => { SR.debug.giveMagnet(); const w = SR.Game.world; for (let i = 0; i < 6; i++) w.spawn('cake', i % 2 ? 1 : -1, 3 + i, { variant: i % 3 }); __adv(0.4); __quiet(); });
    await shot(p, `custom_${dev}_play_night_magnet`);
    await p.evaluate(() => { SR.debug.jump(); __adv(0.3); });
    await shot(p, `custom_${dev}_play_night_jump`);
    await p.evaluate(() => { SR.Assets.SLOTS.forEach(s => SR.Assets.clearCustom && SR.Assets.clearCustom(s.id)); SR.Game.picturesChanged(); });
    await p.context().close();
  }

  // ---------------------------------------------------------------- juice texts during a magnet pull (no __quiet)
  if (on('juice')) for (const dev of ['desk', 'phone', 'phoneL']) {
    const p = await open(dev);
    await freezePlay(p);
    await p.evaluate(() => { SR.debug.gotoLevel(1); __adv(3.5); __progress(0.4); __clear(); __quiet(); const w = SR.Game.world;
      for (let i = 0; i < 6; i++) { w.spawn('cake', -1, 3 + i, { variant: i % 3 }); w.spawn('cake', 1, 3.5 + i, { variant: (i + 1) % 3 }); w.spawn('cake', 0, 4 + i, { variant: (i + 2) % 3 }); }
      SR.debug.giveMagnet(); __adv(0.7); });
    await shot(p, `juice_${dev}_pull_texts`);
    await p.evaluate(() => __adv(0.3)); await shot(p, `juice_${dev}_pull_texts2`);
    await p.context().close();
  }

  // ---------------------------------------------------------------- colour-blind / greyscale simulation of the staged shots
  if (on('cvd')) {
    const p = await (await browser.newContext({ viewport: { width: 800, height: 600 } })).newPage();
    const M = {
      deut: [0.367322, 0.860646, -0.227968, 0.280085, 0.672501, 0.047413, -0.011820, 0.042940, 0.968881],
      prot: [0.152286, 1.052583, -0.204868, 0.114503, 0.786281, 0.099216, -0.003882, -0.048116, 1.051998],
      gray: [0.299, 0.587, 0.114, 0.299, 0.587, 0.114, 0.299, 0.587, 0.114]
    };
    const srcs = fs.readdirSync(OUT).filter(f => (/^tod\d_p\d\d_(desk|phone)_staged\.png$/.test(f) && /tod0_p05|tod1_p50|tod2_p95|tod3_p50/.test(f)) || /^magnet_desk_z\d_(approach_near|pull_mid)\.png$/.test(f) || /^magnet_phone_swarm\.png$/.test(f));
    for (const f of srcs) {
      const data = 'data:image/png;base64,' + fs.readFileSync(path.join(OUT, f)).toString('base64');
      const out = await p.evaluate(async ([src, M]) => {
        const im = await new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = src; });
        const k = Math.min(1, 640 / im.width), w = Math.round(im.width * k), h = Math.round(im.height * k);
        const c = document.createElement('canvas'); c.width = w * 2 + 9; c.height = h * 2 + 48; const g = c.getContext('2d');
        g.fillStyle = '#222'; g.fillRect(0, 0, c.width, c.height);
        const names = ['original', 'deuteranopia', 'protanopia', 'grey (value)'];
        const lin = v => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
        const enc = v => { v = Math.max(0, Math.min(1, v)); return 255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055); };
        ['orig', 'deut', 'prot', 'gray'].forEach((m, j) => {
          const t = document.createElement('canvas'); t.width = w; t.height = h; const tg = t.getContext('2d'); tg.drawImage(im, 0, 0, w, h);
          if (m !== 'orig') {
            const d = tg.getImageData(0, 0, w, h), a = d.data, X = M[m], L = m !== 'gray';
            for (let i = 0; i < a.length; i += 4) {
              const r = L ? lin(a[i]) : a[i] / 255, gg = L ? lin(a[i + 1]) : a[i + 1] / 255, b = L ? lin(a[i + 2]) : a[i + 2] / 255;
              const R = X[0] * r + X[1] * gg + X[2] * b, G = X[3] * r + X[4] * gg + X[5] * b, B = X[6] * r + X[7] * gg + X[8] * b;
              a[i] = L ? enc(R) : R * 255; a[i + 1] = L ? enc(G) : G * 255; a[i + 2] = L ? enc(B) : B * 255;
            }
            tg.putImageData(d, 0, 0);
          }
          const ox = 3 + (j % 2) * (w + 3), oy = 22 + Math.floor(j / 2) * (h + 24);
          g.drawImage(t, ox, oy); g.fillStyle = '#fff'; g.font = 'bold 14px sans-serif'; g.fillText(names[j], ox + 3, oy - 6);
        });
        return c.toDataURL('image/png');
      }, [data, M]);
      save('cvd_' + f.replace('.png', ''), out);
    }
  }

  if (Object.keys(probes).length) fs.writeFileSync(path.join(OUT, 'probes.json'), JSON.stringify(probes, null, 1));
  console.log(errs.length ? 'ERRORS:\n' + errs.join('\n') : 'no errors');
  console.log('wrote', fs.readdirSync(OUT).length, 'files to', OUT);
  await browser.close();
})();
