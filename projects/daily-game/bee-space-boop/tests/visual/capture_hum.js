// Visual QA, part 2 (Hum-specific): size 1 vs 5 at home / back row / front row, wing-flap close-ups, Big Buzz ring,
// grow + shrink, munch crumbs, score card, portrait rotate card, phone overlay check.  Output: tests/out/visual2/*.
// Run: GAME_URL=http://localhost:8765/index.html node tests/visual/capture_hum.js
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const GAME = process.env.GAME_URL || ('file://' + path.resolve(__dirname, '../../game/index.html'));
const OUT = path.resolve(__dirname, '../out/visual2'); fs.mkdirSync(OUT, { recursive: true });
const errs = [];
const V = {
  desk: { viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 },
  phone: { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true },
  phoneP: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, hasTouch: true, isMobile: true }
};
const HELPERS = () => {
  const G = HCM.Game;
  window.QA = {
    adv(sec) { G.speed = 0; const n = Math.round(sec * 120); for (let i = 0; i < n; i++) { G.step(1 / 120); G.renderer.update(1 / 120); } },
    clear() { G.world.holes.forEach(h => { h.critter = null; }); },
    put(i, kind, type, state) { const w = G.world; return (w.holes[i].critter = { kind, type, state, h: 1, hPrev: 1, hs: 1, v: 0, t: 0.05, upFor: 999, id: 100 + i, bounceAt: -1 }); },
    quiet() { const R = G.renderer; R.texts.length = 0; R.banner = null; R.flyers.length = 0; R.rings.length = 0; },
    size(n) { HCM.debug.setSize(n); QA.adv(1.0); },
    grab(x, y, w, h, sc) { const R = G.renderer, c = R.canvas, k = R.k, o = document.createElement('canvas'); sc = sc || 1; o.width = Math.round(w * sc); o.height = Math.round(h * sc); o.getContext('2d').drawImage(c, R.ox + x * k, R.oy + y * k, w * k, h * k, 0, 0, o.width, o.height); return o; },
    sheet(frames, cols, labels) {
      const fw = frames[0].width, fh = frames[0].height, rows = Math.ceil(frames.length / cols);
      const s = document.createElement('canvas'); s.width = cols * fw; s.height = rows * (fh + 20);
      const g = s.getContext('2d'); g.fillStyle = '#222'; g.fillRect(0, 0, s.width, s.height);
      frames.forEach((f, i) => { const x = (i % cols) * fw, y = Math.floor(i / cols) * (fh + 20); g.drawImage(f, x, y + 20); g.fillStyle = '#fff'; g.font = '13px monospace'; g.fillText(labels[i] || String(i), x + 4, y + 15); });
      return s.toDataURL('image/jpeg', 0.85);
    },
    draw() { G.renderer.draw(G.mode); },
    raf() { return new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))); }
  };
};
const save = (d, name) => fs.writeFileSync(path.join(OUT, name), Buffer.from(d.split(',')[1], 'base64'));
async function open(b, id, q) {
  const v = V[id];
  const ctx = await b.newContext({ viewport: v.viewport, deviceScaleFactor: v.deviceScaleFactor, hasTouch: !!v.hasTouch, isMobile: !!v.isMobile });
  const p = await ctx.newPage();
  p.on('pageerror', e => errs.push(id + ': ' + e));
  p.on('console', m => { if (m.type() === 'error') errs.push(id + ': ' + m.text()); });
  await p.goto(GAME + (GAME.includes('?') ? '&' : '?') + 'mute=1&seed=7&adaptive=0' + (q || ''));
  await p.waitForFunction(() => window.HCM && HCM.debug && (HCM.debug.mode === 'title' || HCM.debug.mode === 'playing'), null, { timeout: 15000 });
  await p.evaluate(HELPERS);
  return p;
}
const shot = (p, n) => p.screenshot({ path: path.join(OUT, n) });

(async () => {
  const b = await chromium.launch();

  // 1. Hum size 1 vs 5: home, back row, front row, on L0 (6) and L2 (9 holes), desk + phone full frames
  for (const id of ['desk', 'phone']) {
    const p = await open(b, id, '&autostart=1&diff=easy');
    await p.waitForFunction(() => HCM.debug.mode === 'playing');
    await p.evaluate(() => { HCM.Game._rotOk = true; });
    for (const lv of [0, 2]) for (const sz of [1, 5]) {
      await p.evaluate(([lv, sz]) => { HCM.debug.gotoLevel(lv); QA.adv(3); QA.clear(); QA.size(sz); QA.quiet(); QA.adv(0.02); }, [lv, sz]);
      await p.evaluate(() => QA.raf()); await shot(p, `${id}_size${sz}_L${lv}_home.png`);
      // settle on the back-middle and front-right critter
      for (const [hole, tag] of [[1, 'back'], [lv === 0 ? 5 : 8, 'front']]) {
        const info = await p.evaluate(([hole]) => {
          QA.clear(); const w = HCM.debug.world; w.leaves = 5; QA.put(hole, 'mouse', 'firefly', 'up');
          const K = ['alien', 'chick']; w.holes.forEach((h, i) => { if (i !== hole && !h.critter) QA.put(i, K[i % 2], i % 2 ? 'sleepy' : 'firefly', 'up'); });
          HCM.debug.tap(hole); let n = 0; while (w.pip.state !== 'boop' && n++ < 800) QA.adv(1 / 120);
          QA.adv(0.1); QA.quiet();
          return { x: w.pip.x, y: w.pip.y, scale: w.pip.scale, size: w.pip.size };
        }, [hole]);
        await p.evaluate(() => QA.raf()); await shot(p, `${id}_size${info.size}_L${lv}_${tag}.png`);
        console.log(id, 'L' + lv, tag, JSON.stringify(info));
        await p.evaluate(() => { QA.clear(); QA.adv(2.5); });
      }
    }
    await p.context().close();
  }

  // 2. wing flap + bank close-ups (desk): hover at home and mid-flight, size 1 and 5, every 1/60 s
  {
    const p = await open(b, 'desk', '&autostart=1&diff=easy');
    await p.waitForFunction(() => HCM.debug.mode === 'playing');
    const run = (fn, name, arg) => p.evaluate(fn, arg).then(d => save(d, name));
    for (const sz of [1, 5]) {
      await run(sz => {
        HCM.debug.gotoLevel(0); QA.adv(2); QA.clear(); QA.size(sz); QA.quiet();
        const w = HCM.debug.world, fr = [], lb = [];
        for (let i = 0; i < 10; i++) { QA.draw(); fr.push(QA.grab(380, 0, 200, 175, 1.4)); lb.push('home f' + (w.pip.flap % 6.283).toFixed(2)); QA.adv(1 / 60); }
        QA.put(3, 'mouse', 'firefly', 'up'); HCM.debug.tap(3);
        for (let i = 0; i < 20; i++) { QA.adv(1 / 40); QA.draw(); const x = w.pip.x, y = w.pip.y; fr.push(QA.grab(x - 100, y - 150, 200, 175, 1.4)); lb.push(w.pip.state + ' tilt' + (w.pip.tilt || 0).toFixed(2) + ' f' + (w.pip.face)); }
        return QA.sheet(fr, 10, lb);
      }, `desk_wings_size${sz}.jpg`, sz);
    }
    // landing squash + munch crumbs close-up, size 3
    await run(() => {
      HCM.debug.gotoLevel(0); QA.adv(2); QA.clear(); QA.size(3); QA.quiet(); const w = HCM.debug.world;
      QA.put(4, 'chick', 'firefly', 'up'); HCM.debug.tap(4);
      let n = 0; while (w.pip.state === 'hop' && n++ < 800) QA.adv(1 / 120);
      const fr = [], lb = [];
      for (let i = 0; i < 15; i++) { QA.draw(); fr.push(QA.grab(360, 200, 240, 290, 1)); lb.push((i * 0.04).toFixed(2) + ' ' + w.pip.state + ' sq' + (w.pip.squash || 0).toFixed(2)); QA.adv(0.04); }
      return QA.sheet(fr, 5, lb);
    }, 'desk_land_munch_size3.jpg');
    // Big Buzz at size 5 on L2 (9 holes): tap the middle, all awake neighbours
    await run(() => {
      HCM.debug.gotoLevel(2); QA.adv(3); QA.clear(); QA.size(5); QA.quiet(); const w = HCM.debug.world;
      const K = ['mouse', 'alien', 'chick'];
      for (let i = 0; i < 9; i++) QA.put(i, K[i % 3], i === 2 ? 'gold' : i === 6 ? 'sleepy' : 'firefly', 'up');
      HCM.debug.tap(4);
      const fr = [], lb = []; let n = 0;
      while (w.pip.state === 'hop' && n++ < 800) QA.adv(1 / 120);
      for (let i = 0; i < 12; i++) { QA.draw(); fr.push(QA.grab(0, 0, 960, 540, 0.5)); lb.push('land+' + (i * 0.08).toFixed(2) + ' rings' + HCM.Game.renderer.buzzRings.length); QA.adv(0.08); }
      return QA.sheet(fr, 3, lb);
    }, 'desk_bigbuzz_size5_L2.jpg');
    // grow 4 -> 5 and shrink 5 -> 4 full frames
    await run(() => {
      HCM.debug.gotoLevel(0); QA.adv(2); QA.clear(); QA.size(4); QA.quiet(); const w = HCM.debug.world; w.pip.grow = 4;
      QA.put(1, 'mouse', 'firefly', 'up'); HCM.debug.tap(1);
      const fr = [], lb = [];
      let n = 0; while (w.pip.state === 'hop' && n++ < 800) QA.adv(1 / 120);
      for (let i = 0; i < 9; i++) { QA.draw(); fr.push(QA.grab(0, 0, 960, 540, 0.5)); lb.push('grow t' + (i * 0.12).toFixed(2) + ' size' + w.pip.size + ' sc' + w.pip.scale.toFixed(2)); QA.adv(0.12); }
      QA.adv(2.5); QA.clear(); QA.quiet(); w.leaves = 4;
      QA.put(4, 'alien', 'sleepy', 'up'); HCM.debug.tap(4);
      for (let i = 0; i < 9; i++) { QA.draw(); fr.push(QA.grab(0, 0, 960, 540, 0.5)); lb.push('shrink t' + (i * 0.12).toFixed(2) + ' size' + w.pip.size + ' ' + w.pip.state); QA.adv(0.12); }
      return QA.sheet(fr, 3, lb);
    }, 'desk_grow_shrink.jpg');
    // napper wake on the front row at size 5 (Hum + texts vs the woken critter)
    await run(() => {
      HCM.debug.gotoLevel(2); QA.adv(2.5); QA.clear(); QA.size(5); QA.quiet(); const w = HCM.debug.world; w.leaves = 4;
      QA.put(1, 'chick', 'sleepy', 'up'); QA.put(7, 'mouse', 'sleepy', 'up'); HCM.debug.tap(1);
      const fr = [], lb = [];
      for (let i = 0; i < 6; i++) { QA.draw(); fr.push(QA.grab(0, 0, 960, 540, 0.5)); lb.push('wake back t' + (i * 0.12).toFixed(2) + ' ' + w.pip.state); QA.adv(0.12); }
      QA.adv(2); QA.quiet(); QA.put(7, 'mouse', 'sleepy', 'up'); HCM.debug.tap(7);
      for (let i = 0; i < 6; i++) { QA.draw(); fr.push(QA.grab(0, 0, 960, 540, 0.5)); lb.push('wake front t' + (i * 0.12).toFixed(2) + ' ' + w.pip.state); QA.adv(0.12); }
      return QA.sheet(fr, 3, lb);
    }, 'desk_wake_size5.jpg');
    // moon transition mid-way (real levelUp: fill the honey pot)
    await run(() => {
      HCM.debug.gotoLevel(0); QA.adv(3); QA.clear(); QA.size(3); QA.quiet(); const w = HCM.debug.world; w.levelBoops = w.levelGoal - 1;
      QA.put(4, 'mouse', 'firefly', 'up'); HCM.debug.tap(4);
      const fr = [], lb = []; let n = 0;
      while (w.level === 0 && n++ < 1500) QA.adv(1 / 120);
      for (let i = 0; i < 9; i++) { QA.draw(); fr.push(QA.grab(0, 0, 960, 540, 0.5)); lb.push('levelUp+' + (i * 0.15).toFixed(2) + ' fade' + HCM.Game.renderer.vis.fade.toFixed(2)); QA.adv(0.15); }
      return QA.sheet(fr, 3, lb);
    }, 'desk_moon_transition.jpg');
    await p.context().close();
  }

  // 3. phone: "+N" over the next critter? tap two front critters in a row at size 4 (texts vs Hum vs target)
  {
    const p = await open(b, 'phone', '&autostart=1&diff=easy');
    await p.waitForFunction(() => HCM.debug.mode === 'playing');
    await p.evaluate(() => { HCM.Game._rotOk = true; HCM.debug.gotoLevel(1); QA.adv(3); QA.clear(); QA.size(4); QA.quiet();
      const K = ['mouse', 'alien', 'chick']; for (let i = 0; i < 8; i++) QA.put(i, K[i % 3], i % 3 === 1 ? 'sleepy' : 'firefly', 'up');
      HCM.debug.tap(5); const w = HCM.debug.world; let n = 0; while (w.pip.state === 'hop' && n++ < 800) QA.adv(1 / 120); QA.adv(0.25); });
    await p.evaluate(() => QA.raf()); await shot(p, 'phone_texts_L1_size4.png');
    await p.evaluate(() => { HCM.debug.tap(4); QA.adv(0.3); });
    await p.evaluate(() => QA.raf()); await shot(p, 'phone_texts_L1_retarget.png');
    await p.context().close();
  }

  // 4. portrait phone: rotate card (no _rotOk), and the game at size 5 upright
  {
    const p = await open(b, 'phoneP', '&autostart=1&diff=easy');
    await p.waitForFunction(() => HCM.debug.mode === 'playing'); await p.waitForTimeout(800);
    await shot(p, 'phoneP_rotate_card.png');
    await p.evaluate(() => { HCM.Game._rotOk = true; HCM.Game.syncRotate(); HCM.debug.gotoLevel(2); QA.adv(3); QA.clear(); QA.size(5); QA.quiet(); QA.put(1, 'mouse', 'firefly', 'up'); HCM.debug.tap(1); const w = HCM.debug.world; let n = 0; while (w.pip.state === 'hop' && n++ < 800) QA.adv(1 / 120); QA.adv(0.1); QA.quiet(); });
    await p.evaluate(() => QA.raf()); await shot(p, 'phoneP_size5_back.png');
    await p.context().close();
  }

  // 5. score card (desk + phone): game over then open the card
  for (const id of ['desk', 'phone']) {
    const p = await open(b, id, '&autostart=1&diff=easy');
    await p.waitForFunction(() => HCM.debug.mode === 'playing');
    await p.evaluate(() => { HCM.Game._rotOk = true; HCM.debug.gotoLevel(1); QA.adv(2); HCM.debug.setSize(4); QA.adv(1); const w = HCM.debug.world; w.score = 2480; Object.assign(w.stats, { boops: 41, golds: 3, wrong: 2, missed: 1, maxSize: 4, buzzes: 6 }); HCM.Game.speed = 1; HCM.Game.gameOver(); });
    await p.waitForTimeout(900);
    await p.click('#btnScoreCard');
    await p.waitForFunction(() => window.__scoreCard, null, { timeout: 8000 }).catch(() => errs.push(id + ' score card timeout'));
    await p.waitForTimeout(600);
    await shot(p, `${id}_scorecard_modal.png`);
    const src = await p.evaluate(() => { const i = document.getElementById('scImg'); return i && i.src; });
    if (src && src.startsWith('data:')) save(src, `${id}_scorecard.png`);
    else if (src) { const buf = await p.evaluate(async s => { const r = await fetch(s); const b = await r.blob(); return await new Promise(res => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.readAsDataURL(b); }); }, src); save(buf, `${id}_scorecard.png`); }
    await p.context().close();
  }

  await b.close();
  if (errs.length) console.log('ERRORS\n' + errs.join('\n'));
  console.log('wrote', fs.readdirSync(OUT).length, 'files to', OUT);
})();
