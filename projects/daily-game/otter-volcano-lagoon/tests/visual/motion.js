// Extra visual QA for Kiko's Volcano Lagoon: motion contact sheets (Kiko turning, swimming directions, parade wiggle,
// dive under her own parade), ambient weather particles per level (glints/petals, rain + ripple rings, leaves + wind
// streaks, snow + steam), and water brightness/flicker stats.
// Output: tests/out/visual/motion_*.png   Run: node tests/visual/motion.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = 'file://' + path.resolve(__dirname, '../../game/index.html');
const OUT = path.resolve(__dirname, '../out/visual');
fs.mkdirSync(OUT, { recursive: true });
const sleep = ms => new Promise(r => setTimeout(r, ms));
const raf = p => p.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
const W = 1280, H = 720, K = H / 540;   // css px per logical px at 1280x720

async function open(b, q) {
  const ctx = await b.newContext({ viewport: { width: W, height: H } });
  const p = await ctx.newPage();
  await p.goto(GAME + '?mute=1&seed=7&autostart=1' + (q || ''));
  await p.waitForFunction(() => window.VL && VL.debug && VL.debug.mode !== 'boot', null, { timeout: 15000 });
  await p.evaluate(() => {
    const G = VL.Game;
    window.QA = {
      advance(t) { const h = 1 / 120; let n = Math.round(t / h); while (n-- > 0) { G.step(h); G.renderer.update(h); } G.renderer.draw(G.mode); },
      clearFx() { G.renderer.fx.length = 0; G.renderer.texts.length = 0; G.renderer.banner = null; },
      place(x, y, h) { const s = G.world.hero; s.x = s._px = x; s.y = s._py = y; s.heading = h || 0; }
    };
  });
  return { ctx, p };
}
async function freeze(p, l) {
  await p.evaluate(l => { VL.debug.setBot(false); VL.debug.setSpeed(1); VL.debug.gotoLevel(l); }, l);
  await sleep(2300);
  await p.evaluate(() => { VL.debug.setSpeed(0); QA.clearFx(); });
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
// logical region -> css clip (canvas fills 1280x720 exactly at 16:9)
const clip = (x, y, w, h) => ({ x: Math.max(0, Math.min(W - w * K, x * K)), y: Math.max(0, Math.min(H - h * K, y * K)), width: w * K, height: h * K });

(async () => {
  const b = await chromium.launch({ args: ['--allow-file-access-from-files'] });
  const { ctx, p } = await open(b);
  await freeze(p, 0);
  // 1) turn right -> left -> right
  await p.evaluate(() => { const A = VL.debug.world.arena; QA.place((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, 0); VL.debug.world.hero.facing = 1; VL.debug.world.notes.length = 0; VL.debug.world.trail.length = 0; VL.Game.keys = {}; QA.advance(0.3); VL.Game.keys.ArrowLeft = true; });
  let imgs = [];
  for (let i = 0; i < 16; i++) {
    if (i === 8) await p.evaluate(() => { VL.Game.keys = { ArrowRight: true }; });
    await p.evaluate(() => QA.advance(0.07)); await raf(p);
    const s = await p.evaluate(() => { const h = VL.debug.world.hero; return [h.x, h.y, VL.Game.renderer._hv.fx, VL.Game.renderer._hv.tilt]; });
    imgs.push({ label: `#${i} fx=${s[2].toFixed(2)} tilt=${s[3].toFixed(2)}`, img: (await p.screenshot({ clip: clip(s[0] - 60, s[1] - 60, 120, 100) })).toString('base64') });
  }
  await sheet(b, 'motion_turn', 'Kiko turning right→left (0–7) then left→right (8–15), 70 ms apart', imgs, 8);
  // 2) swimming directions (never upside down)
  imgs = [];
  for (const [dx, dy, lab] of [[0, -1, 'up'], [0, 1, 'down'], [-1, -1, 'up-left'], [1, 1, 'down-right']]) {
    await p.evaluate(([dx, dy]) => { const A = VL.debug.world.arena; QA.place((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, Math.atan2(dy, dx)); VL.debug.world.setDir(dx, dy); QA.advance(0.5); QA.place((A.x0 + A.x1) / 2, (A.y0 + A.y1) / 2, Math.atan2(dy, dx)); QA.advance(0.02); }, [dx, dy]); await raf(p);
    const s = await p.evaluate(() => { const h = VL.debug.world.hero; return [h.x, h.y]; });
    imgs.push({ label: lab, img: (await p.screenshot({ clip: clip(s[0] - 60, s[1] - 60, 120, 100) })).toString('base64') });
  }
  await sheet(b, 'motion_dirs', 'Kiko swimming up / down / diagonals', imgs, 4);
  // 3) parade wiggle
  await p.evaluate(() => { VL.debug.setBot(true, 1); VL.debug.world.songTarget = 99; QA.advance(25); VL.debug.setBot(false); QA.clearFx(); });
  imgs = [];
  for (let i = 0; i < 8; i++) { await p.evaluate(() => QA.advance(0.08)); await raf(p); imgs.push({ label: '#' + i + ' +' + i * 80 + 'ms', img: (await p.screenshot()).toString('base64') }); }
  const tl = await p.evaluate(() => VL.debug.world.trail.length);
  await sheet(b, 'motion_wiggle', `Parade wiggle, ${tl} stars, 80 ms apart`, imgs, 4);
  // 4) dive under her own parade: turn into it and dive
  await p.evaluate(() => { const w = VL.debug.world; VL.debug.setBot(true, 1); QA.advance(0.5); VL.debug.setBot(false); w.hero.flip = 1; const t = w.trail[Math.min(w.trail.length - 1, 8)]; w.setTarget(t.x, t.y); QA.advance(0.15); w.action(); });
  imgs = [];
  for (let i = 0; i < 10; i++) {
    await p.evaluate(() => QA.advance(0.07)); await raf(p);
    const s = await p.evaluate(() => { const h = VL.debug.world.hero; return [h.x, h.y, h.z, VL.debug.world.bonks]; });
    imgs.push({ label: `#${i} z=${s[2].toFixed(0)} bonks=${s[3]}`, img: (await p.screenshot({ clip: clip(s[0] - 110, s[1] - 90, 220, 170) })).toString('base64') });
  }
  await sheet(b, 'motion_dive_under', 'Dive under the parade (70 ms apart)', imgs, 5);
  // 5) particles per level, 4 frames 0.5 s apart
  for (let lv = 0; lv < 4; lv++) {
    await freeze(p, lv);
    await p.evaluate(() => { VL.debug.world.trail.length = 0; VL.debug.world.notes.length = 0; QA.advance(3); });
    imgs = [];
    for (let i = 0; i < 4; i++) { await p.evaluate(() => QA.advance(0.5)); await raf(p); imgs.push({ label: `level ${lv} +${i * 500}ms particles=${await p.evaluate(() => VL.debug.weather.particles.length)}`, img: (await p.screenshot()).toString('base64') }); }
    await sheet(b, 'motion_particles_' + lv, `Ambient weather, level ${lv}`, imgs, 2);
    // close-up crop for detail
    imgs = [];
    for (let i = 0; i < 4; i++) { await p.evaluate(() => QA.advance(0.25)); await raf(p); imgs.push({ label: `+${i * 250}ms`, img: (await p.screenshot({ clip: clip(380, 200, 300, 200) })).toString('base64') }); }
    await sheet(b, 'motion_particles_zoom_' + lv, `Ambient weather close-up, level ${lv}`, imgs, 4);
  }
  // 6) water brightness / flicker (no particles, no Kiko)
  const an = await b.newPage();
  const stats = async buf => an.evaluate(async u => { const im = new Image(); im.src = u; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0, r = 0, gg = 0, bb = 0; const n = d.length / 4;
    for (let j = 0; j < d.length; j += 4) { s += 0.2126 * d[j] + 0.7152 * d[j + 1] + 0.0722 * d[j + 2]; r += d[j]; gg += d[j + 1]; bb += d[j + 2]; }
    return { mean: s / n, rgb: [r / n | 0, gg / n | 0, bb / n | 0] }; }, 'data:image/png;base64,' + buf.toString('base64'));
  const res = {};
  for (let lv = 0; lv < 4; lv++) {
    await freeze(p, lv);
    await p.evaluate(() => { VL.debug.world.trail.length = 0; VL.debug.world.notes.length = 0; QA.place(-500, -500, 0); });
    const m = []; let rgb;
    for (let i = 0; i < 20; i++) {
      await p.evaluate(() => { QA.advance(1 / 30); VL.debug.weather.particles.length = 0; VL.Game.renderer.draw(VL.Game.mode); }); await raf(p);
      const st = await stats(await p.screenshot({ clip: clip(420, 200, 120, 120) })); m.push(st.mean); rgb = st.rgb;
    }
    const d = m.slice(1).map((v, i) => Math.abs(v - m[i]));
    res[lv] = { meanLum: +(m.reduce((a, c) => a + c) / m.length).toFixed(1), maxFrameDelta: +Math.max(...d).toFixed(2), waterRGB: rgb };
  }
  console.log('WATER', JSON.stringify(res));
  await ctx.close(); await b.close();
})();
