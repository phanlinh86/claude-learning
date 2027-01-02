// Motion QA for Tuck's Egg Parade: Tuck's waddle (sway/bob per step), turning round, walking directions, the egg parade
// rocking on turns (with the rock values), the hop over her own parade, ambient particles per chapter, and floor
// brightness / flicker stats.
// Output: tests/out/visual/motion_*.png   Run: node tests/visual/motion.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const W = 960, H = 540, DPR = 2;   // 960x540 = logical size, so css px = logical px

async function open(b, q) {
  const ctx = await b.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: DPR });
  const p = await ctx.newPage();
  await p.goto(GAME + '?mute=1&seed=7&autostart=1' + (q || ''));
  await p.waitForFunction(() => window.TE && TE.debug && TE.debug.mode !== 'boot', null, { timeout: 15000 });
  await p.evaluate(() => {
    const G = TE.Game;
    window.QA = {
      advance(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } G.renderer.draw(G.mode); },
      clearFx() { G.renderer.fx.length = 0; G.renderer.texts.length = 0; G.renderer.banner = null; },
      place(x, y, h) { const s = G.world.hero; s.x = s._px = x; s.y = s._py = y; s.heading = h || 0; s.facing = Math.cos(h || 0) < 0 ? -1 : 1; },
      calm() { const w = G.world; w.songTarget = 99; w.hearts = w.heartsMax; w._goldNext = 999; }
    };
  });
  return { ctx, p };
}
async function freeze(p, l) {
  await p.evaluate(l => { TE.debug.setBot(false); TE.debug.setSpeed(1); TE.debug.gotoLevel(l); }, l);
  await sleep(2300);
  await p.evaluate(() => { TE.debug.setSpeed(0); QA.clearFx(); QA.calm(); });
}
async function sheet(b, name, title, imgs, cols = 4) {
  const cp = await b.newPage({ viewport: { width: 1600, height: 400 } });
  await cp.setContent(`<html><body style="margin:0;background:#222;font:600 14px system-ui;color:#fff">
    <div style="padding:8px 12px;font-size:18px">${title}</div>
    <div style="display:grid;grid-template-columns:repeat(${cols},1fr);gap:6px;padding:6px">
    ${imgs.map(d => `<div style="position:relative"><img style="width:100%;display:block" src="data:image/png;base64,${d.img}"><span style="position:absolute;left:4px;top:2px;background:#000a;padding:1px 5px;border-radius:4px">${d.label}</span></div>`).join('')}
    </div></body></html>`);
  await cp.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true }); console.log('  ' + name);
  await cp.close();
}
const clip = (x, y, w, h) => ({ x: Math.max(0, Math.min(W - w, x)), y: Math.max(0, Math.min(H - h, y)), width: w, height: h });
const heroClip = async (p, w, h, dy = 10) => { const s = await p.evaluate(() => { const h = TE.debug.world.hero; return [h.x, h.y]; }); return clip(s[0] - w / 2, s[1] - h / 2 - dy, w, h); };

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const { ctx, p } = await open(b);
  await freeze(p, 0);
  // 1) waddle: straight line, 16 frames 40 ms apart (≈ 2 steps at 150 px/s)
  await p.evaluate(() => { const A = TE.debug.world.arena; TE.debug.world.notes.length = 0; TE.debug.world.trail.length = 0; QA.place(A.x0 + 150, (A.y0 + A.y1) / 2, 0); TE.debug.world.setDir(1, 0); QA.advance(0.6); });
  let imgs = [];
  for (let i = 0; i < 16; i++) {
    await p.evaluate(() => QA.advance(0.04)); await raf(p);
    const l = await p.evaluate(() => { const h = TE.debug.world.hero; return `wd ${((h.waddle || 0) % 6.283).toFixed(2)} v ${Math.round(h.speed)}`; });
    imgs.push({ label: `#${i} ${l}`, img: (await p.screenshot({ clip: await heroClip(p, 110, 90) })).toString('base64') });
  }
  await sheet(b, 'motion_waddle', 'Tuck waddling right, 40 ms apart (sway ±6°, bob, footfall squash)', imgs, 8);
  // 2) turn right -> left -> right
  await p.evaluate(() => { const A = TE.debug.world.arena; QA.place((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, 0); TE.Game.keys = {}; QA.advance(0.3); TE.Game.keys.ArrowLeft = true; });
  imgs = [];
  for (let i = 0; i < 16; i++) {
    if (i === 8) await p.evaluate(() => { TE.Game.keys = { ArrowRight: true }; });
    await p.evaluate(() => QA.advance(0.07)); await raf(p);
    const s = await p.evaluate(() => [TE.Game.renderer._hv.fx, TE.Game.renderer._hv.tilt]);
    imgs.push({ label: `#${i} fx=${s[0].toFixed(2)} tilt=${s[1].toFixed(2)}`, img: (await p.screenshot({ clip: await heroClip(p, 120, 100) })).toString('base64') });
  }
  await p.evaluate(() => { TE.Game.keys = {}; });
  await sheet(b, 'motion_turn', 'Tuck turning right→left (0–7) then left→right (8–15), 70 ms apart', imgs, 8);
  // 3) directions
  imgs = [];
  for (const [dx, dy, lab] of [[0, -1, 'up'], [0, 1, 'down'], [-1, -1, 'up-left'], [1, 1, 'down-right']]) {
    await p.evaluate(([dx, dy]) => { const A = TE.debug.world.arena; QA.place((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, Math.atan2(dy, dx)); TE.debug.world.setDir(dx, dy); QA.advance(0.5); QA.place((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, Math.atan2(dy, dx)); QA.advance(0.02); }, [dx, dy]); await raf(p);
    imgs.push({ label: lab, img: (await p.screenshot({ clip: await heroClip(p, 120, 100) })).toString('base64') });
  }
  await sheet(b, 'motion_dirs', 'Tuck waddling up / down / diagonals', imgs, 4);
  // 4) parade rocking: grow a parade with the bot, then S-turns by keys
  await p.evaluate(() => { TE.debug.setBot(true, 1); QA.calm(); QA.advance(25); TE.debug.setBot(false); QA.clearFx(); const w = TE.debug.world, A = w.arena; QA.place((A.x0 + A.x1) / 2 - 150, (A.y0 + A.y1) / 2, 0); w.notes.length = 0; w.setDir(1, 0); QA.advance(1.2); TE.Game.keys = { ArrowUp: true }; });
  imgs = [];
  for (let i = 0; i < 16; i++) {
    if (i === 6) await p.evaluate(() => { TE.Game.keys = { ArrowDown: true }; });
    if (i === 12) await p.evaluate(() => { TE.Game.keys = { ArrowRight: true }; });
    await p.evaluate(() => QA.advance(0.08)); await raf(p);
    const r = await p.evaluate(() => { const t = TE.debug.world.trail; return `n=${t.length} rock max ${Math.max(0, ...t.map(e => Math.abs(e.rock || 0))).toFixed(2)} [${t.slice(0, 5).map(e => (e.rock || 0).toFixed(2)).join(' ')}]`; });
    imgs.push({ label: `#${i} ${r}`, img: (await p.screenshot({ clip: await heroClip(p, 380, 260, 0) })).toString('base64') });
  }
  await p.evaluate(() => { TE.Game.keys = {}; });
  await sheet(b, 'motion_rock', 'Egg parade rocking on turns (up, down, straight), 80 ms apart', imgs, 4);
  // 5) hop over her own parade
  await p.evaluate(() => { const w = TE.debug.world; TE.debug.setBot(true, 1); QA.advance(0.5); TE.debug.setBot(false); w.hero.flip = 1; const t = w.trail[Math.min(w.trail.length - 1, 8)]; w.setTarget(t.x, t.y); QA.advance(0.15); w.action(); });
  imgs = [];
  for (let i = 0; i < 12; i++) {
    await p.evaluate(() => QA.advance(0.06)); await raf(p);
    const s = await p.evaluate(() => { const h = TE.debug.world.hero; return [h.z || 0, TE.debug.world.bonks, h.jump || 0]; });
    imgs.push({ label: `#${i} z=${s[0].toFixed(0)} jump=${s[2].toFixed(2)} bonks=${s[1]}`, img: (await p.screenshot({ clip: await heroClip(p, 220, 170) })).toString('base64') });
  }
  await p.evaluate(() => TE.debug.world.setTarget(null));
  await sheet(b, 'motion_hop', 'Hop over the parade (60 ms apart)', imgs, 6);
  // 6) particles per chapter
  for (let lv = 0; lv < 4; lv++) {
    await freeze(p, lv);
    await p.evaluate(() => { TE.debug.world.trail.length = 0; TE.debug.world.notes.length = 0; QA.advance(3); });
    imgs = [];
    for (let i = 0; i < 4; i++) { await p.evaluate(() => QA.advance(0.5)); await raf(p); imgs.push({ label: `chapter ${lv} +${i * 500}ms particles=${await p.evaluate(() => TE.debug.weather.particles.length)}`, img: (await p.screenshot()).toString('base64') }); }
    await sheet(b, 'motion_particles_' + lv, `Ambient particles, chapter ${lv}`, imgs, 2);
    imgs = [];
    for (let i = 0; i < 4; i++) { await p.evaluate(() => QA.advance(0.25)); await raf(p); imgs.push({ label: `+${i * 250}ms`, img: (await p.screenshot({ clip: clip(330, 180, 300, 200) })).toString('base64') }); }
    await sheet(b, 'motion_particles_zoom_' + lv, `Ambient particles close-up, chapter ${lv}`, imgs, 4);
  }
  // 7) floor brightness / flicker (no particles, Tuck off-screen)
  const an = await b.newPage();
  const stats = async buf => an.evaluate(async u => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, r = 0, gg = 0, bb = 0; const n = d.length / 4;
    for (let j = 0; j < d.length; j += 4) { s += 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]; r += d[j]; gg += d[j + 1]; bb += d[j + 2]; }
    return { mean: s / n, rgb: [r / n | 0, gg / n | 0, bb / n | 0] }; }, 'data:image/png;base64,' + buf.toString('base64'));
  const res = {};
  for (let lv = 0; lv < 4; lv++) {
    await freeze(p, lv);
    await p.evaluate(() => { TE.debug.world.trail.length = 0; TE.debug.world.notes.length = 0; QA.place(-500, -500, 0); });
    const m = []; let rgb;
    for (let i = 0; i < 12; i++) {
      await p.evaluate(() => { QA.advance(1 / 30); TE.debug.weather.particles.length = 0; TE.Game.renderer.draw(TE.Game.mode); }); await raf(p);
      const st = await stats(await p.screenshot({ clip: clip(420, 240, 120, 120) })); m.push(st.mean); rgb = st.rgb;
    }
    const d = m.slice(1).map((v, i) => Math.abs(v - m[i]));
    res[lv] = { meanLum: +(m.reduce((a, c) => a + c) / m.length).toFixed(1), maxFrameDelta: +Math.max(...d).toFixed(2), floorRGB: rgb };
  }
  console.log('FLOOR', JSON.stringify(res));
  await ctx.close(); await b.close();
})();
