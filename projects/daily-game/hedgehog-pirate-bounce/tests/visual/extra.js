// Visual QA extras for Pip's Windy Treasure: the windWarn sequence (Gusty arriving, puffing, flag turning) for a
// left wind, a right wind and a calm; the aim arc in strong left / right wind; coin flip + drift; compass pull and
// ball hold; ball lost and the rope-net save; the island banner; iPhone safe areas (notch insets emulated).
// Run: node tests/visual/extra.js → tests/out/visual/x_*.png and sheet_x_*.png   (ONLY=wind,aim,coins,compass,lost,banner,safe)
'use strict';
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.resolve(__dirname, '../out/visual'); fs.mkdirSync(OUT, { recursive: true });
const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
const run = k => !ONLY.length || ONLY.includes(k);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const DESK = [{ width: 1280, height: 720 }, {}];
const PHONE = [{ width: 844, height: 390 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 3 }];
const errs = [];
(async () => {
  const srv = await serve(), b = await chromium.launch();
  const open = async ([vp, ex], q) => {
    const ctx = await b.newContext(Object.assign({ viewport: vp, deviceScaleFactor: 1 }, ex || {}));
    const p = await ctx.newPage();
    p.on('pageerror', e => errs.push(String(e)));
    await p.goto(srv.url + '?mute=1&adaptive=0&' + q);
    await p.waitForFunction(() => window.PWT && PWT.debug && PWT.debug.mode && PWT.debug.mode !== 'boot');
    return p;
  };
  const sheet = async (name, frames, cols) => {
    const p = await (await b.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    await p.setContent(`<body style="margin:0;background:#222;font:14px sans-serif;color:#fff"><div style="display:grid;grid-template-columns:repeat(${cols || 4},1fr);gap:4px;padding:4px">` +
      frames.map(f => `<div><img src="data:image/png;base64,${f.img}" style="width:100%;display:block"><div>${f.label}</div></div>`).join('') + '</div></body>');
    await p.waitForTimeout(200); await p.screenshot({ path: OUT + '/sheet_x_' + name + '.png', fullPage: true }); await p.context().close();
  };
  // n frames every `gap` ms of real time at game speed `spd`, labelled with game time since the start
  const burst = async (p, name, n, gap, spd, clip, cols) => {
    await p.evaluate(s => PWT.debug.setSpeed(s), spd);
    const t0 = await p.evaluate(() => PWT.debug.world.time), frames = [];
    for (let i = 0; i < n; i++) {
      const img = (await p.screenshot({ clip })).toString('base64');
      const st = await p.evaluate(() => { const w = PWT.debug.world, R = PWT.Game.renderer; return { t: w.time, ax: w.wind.ax, G: R.gusty ? R.gusty.t.toFixed(2) : '-' }; });
      frames.push({ img, label: `${name} +${Math.round((st.t - t0) * 1000)}ms ax ${st.ax.toFixed(2)} gusty ${st.G}` });
      await sleep(gap);
    }
    await p.evaluate(() => PWT.debug.setSpeed(1));
    await sheet(name, frames, cols);
  };

  // ---------- windWarn sequences ----------
  if (run('wind')) for (const [dev, nm] of [[DESK, 'desk'], [PHONE, 'phone']]) {
    const p = await open(dev, 'seed=5&autostart=1&diff=normal&level=2');
    await p.waitForTimeout(3000);
    await p.evaluate(() => PWT.debug.setPaddle(8));
    for (const [tag, from, to] of [['right', -0.7, 0.85], ['left', 0.7, -0.85], ['calm', 0.7, 0]]) {
      // stay in 'serve' (wind clock runs), force the next roll, start the warning ~now
      await p.evaluate(([from, to]) => { const w = PWT.debug.world; w.hearts = 5; w.net.saves = 50; PWT.debug.setWind(from * w._windScale()); w._rollWind = () => to; w.wind.next = 1.52; }, [from, to]);
      await burst(p, 'wind_' + tag + '_' + nm, 16, 250, 0.35);
      await p.evaluate(() => { delete PWT.debug.world._rollWind; });
      await p.waitForTimeout(1500);
    }
    // full-res frames of the warning: Gusty arriving (t 0.5, flag still old way), puffing (t 1.8), and the flag once turned
    for (const [tag, from, to] of [['right', -0.6, 0.9], ['left', 0.6, -0.9], ['calm', 0.6, 0]]) {
      await p.evaluate(([from, to]) => { const w = PWT.debug.world; w.hearts = 5; w.net.saves = 50; PWT.debug.setWind(from * w._windScale()); w._rollWind = () => to; w.wind.next = 1.52; }, [from, to]);
      for (const gt of [0.5, 1.8, 3.0]) {
        const ok = await p.waitForFunction(t => PWT.Game.renderer.gusty && PWT.Game.renderer.gusty.t > t, gt, { timeout: 8000 }).then(() => true, () => false);
        if (!ok) { errs.push(nm + ' gusty ' + tag + ' t' + gt + ' missing'); continue; }
        await p.evaluate(() => PWT.debug.setSpeed(0.0001)); await p.waitForTimeout(150);
        await p.screenshot({ path: OUT + '/x_' + nm + '_gusty_' + tag + '_' + gt + '.png' });
        await p.evaluate(() => PWT.debug.setSpeed(1));
      }
      await p.evaluate(() => { delete PWT.debug.world._rollWind; }); await p.waitForTimeout(1500);
    }
    await p.context().close();
  }

  // ---------- aim arc in strong wind, per island, both directions ----------
  if (run('aim')) for (const [dev, nm] of [[DESK, 'desk'], [PHONE, 'phone']]) {
    const p = await open(dev, 'seed=5&autostart=1&diff=hard');
    for (const lv of [0, 2, 3]) {
      await p.evaluate(l => PWT.debug.gotoLevel(l), lv); await p.waitForTimeout(2300);
      for (const [tag, f, x] of [['L', -1, 9], ['R', 1, 5], ['calm', 0, 8]]) {
        await p.evaluate(([f, x]) => { const w = PWT.debug.world; PWT.debug.setWind(f * w._windScale()); w.wind.next = 99; w.paddle.target = w.paddle.x = w.paddle.px = x; }, [f, x]);
        await p.waitForTimeout(300); await p.evaluate(() => PWT.debug.setSpeed(0.0001)); await p.waitForTimeout(120);
        await p.screenshot({ path: OUT + '/x_' + nm + '_aim' + lv + '_' + tag + '.png' });
        await p.evaluate(() => PWT.debug.setSpeed(1));
      }
    }
    await p.context().close();
  }

  // ---------- coin flip and wind drift (close-up) ----------
  if (run('coins')) {
    const p = await open(DESK, 'seed=9&autostart=1&diff=normal&level=1');
    await p.waitForTimeout(3000); await p.evaluate(() => PWT.debug.serve());
    await p.evaluate(() => { const w = PWT.debug.world; PWT.debug.setWind(1.0 * w._windScale()); w.wind.next = 99; w.paddle.target = w.paddle.x = w.paddle.px = 14; if (w.ball) { w.ball.x = 15; w.ball.y = 7.8; w.ball.vx = 0; w.ball.vy = 0.1; }
      for (const [x, c] of [[3, 0], [4.6, 1], [6.2, 2]]) { PWT.debug.drop('gem'); const g = w.gems[w.gems.length - 1]; g.x = g.px = x; g.y = g.py = 6.5; g.color = c; } });
    const clip = await p.evaluate(() => { const R = PWT.Game.renderer, r = R.canvas.getBoundingClientRect(), k = r.width / R.VW; return { x: r.left + R.sx(1) * k, y: r.top + R.sy(7.5) * k, width: 9 * R.unit * k, height: 7.6 * R.unit * k }; });
    await burst(p, 'coin_drift', 16, 280, 0.25, clip);
    // flip frames at 3x
    await p.context().close();
    const q = await open([{ width: 1280, height: 720 }, { deviceScaleFactor: 3 }], 'seed=9&autostart=1&diff=normal');
    await q.waitForTimeout(2800);
    await q.evaluate(() => { const w = PWT.debug.world; PWT.debug.setWind(0); for (const [x, c] of [[4, 0], [6, 1], [8, 2]]) { PWT.debug.drop('gem'); const g = w.gems[w.gems.length - 1]; g.x = g.px = x; g.y = g.py = 3.6; g.color = c; g.vy = 0; } });
    const clip2 = await q.evaluate(() => { const R = PWT.Game.renderer, r = R.canvas.getBoundingClientRect(), k = r.width / R.VW; return { x: r.left + R.sx(3) * k, y: r.top + R.sy(4.3) * k, width: 6 * R.unit * k, height: 1.6 * R.unit * k }; });
    await burst(q, 'coin_flip', 12, 120, 0.05, clip2, 3);
    await q.context().close();
  }

  // ---------- compass: pull + hold ----------
  if (run('compass')) for (const [dev, nm] of [[DESK, 'desk'], [PHONE, 'phone']]) {
    const p = await open(dev, 'seed=9&autostart=1&diff=easy&level=3');
    await p.waitForTimeout(3000); await p.evaluate(() => PWT.debug.serve());
    await p.evaluate(() => { const w = PWT.debug.world; w.paddle.target = w.paddle.x = w.paddle.px = 8; PWT.debug.drop('magnet'); const m = w.powerups[w.powerups.length - 1]; m.x = m.px = 8; m.y = m.py = 2.9; const b = w.ball; b.x = b.px = 12; b.y = b.py = 7; b.vx = 0; b.vy = -0.5; });
    await burst(p, 'compass_get_' + nm, 8, 250, 0.2);
    await p.evaluate(() => { const w = PWT.debug.world; for (const [x, y, c] of [[3, 5.0, 0], [12.5, 4.2, 1], [5, 3.2, 2]]) { PWT.debug.drop('gem'); const g = w.gems[w.gems.length - 1]; g.x = g.px = x; g.y = g.py = y; g.color = c; } const b = w.ball; b.onPaddle = false; b.stuck = false; b.x = b.px = 8.9; b.y = b.py = 2.4; b.vx = 0; b.vy = -3; });
    await burst(p, 'compass_pull_' + nm, 12, 300, 0.25);
    await p.waitForFunction(() => PWT.debug.world.ball && PWT.debug.world.ball.stuck, null, { timeout: 8000 }).catch(() => errs.push(nm + ' ball not held'));
    await p.evaluate(() => { PWT.debug.setSpeed(0.0001); PWT.debug.setWind(0.6 * PWT.debug.world._windScale()); }); await p.waitForTimeout(200);
    await p.screenshot({ path: OUT + '/x_' + nm + '_compass_hold.png' });
    await p.evaluate(() => PWT.debug.setSpeed(1));
    await p.context().close();
  }

  // ---------- ball lost, net save ----------
  if (run('lost')) for (const [diff, tag] of [['normal', 'lost'], ['easy', 'net']]) {
    const p = await open(DESK, 'seed=9&autostart=1&diff=' + diff);
    await p.waitForTimeout(3000); await p.evaluate(() => PWT.debug.serve());
    await p.evaluate(tag => { const w = PWT.debug.world; w.magnet.t = 0; if (tag === 'lost') w.net.saves = 0; w.paddle.target = w.paddle.x = w.paddle.px = 13; const b = w.ball; b.onPaddle = false; b.stuck = false; b.x = b.px = 4; b.y = b.py = 2.2; b.vx = 0; b.vy = -4; }, tag);
    await burst(p, 'ball_' + tag, 12, 300, 0.2);
    await p.context().close();
  }

  // ---------- banner per island at its most-read moment (phone + desk + iPad portrait) ----------
  if (run('banner')) for (const [dev, nm] of [[DESK, 'desk'], [PHONE, 'phone'], [[{ width: 768, height: 1024 }, { hasTouch: true, isMobile: true, deviceScaleFactor: 2 }], 'ipadp']]) {
    const p = await open(dev, 'seed=5&autostart=1&diff=easy');
    await p.waitForTimeout(3000);
    for (const lv of [1, 2, 3]) {
      await p.evaluate(l => PWT.debug.gotoLevel(l), lv);
      await p.waitForFunction(() => PWT.Game.renderer.banner && PWT.Game.renderer.banner.t > 0.7);
      await p.evaluate(() => PWT.debug.setSpeed(0.0001)); await p.waitForTimeout(120);
      await p.screenshot({ path: OUT + '/x_' + nm + '_banner' + lv + '.png' });
      await p.evaluate(() => PWT.debug.setSpeed(1)); await p.waitForTimeout(2500);
    }
    await p.context().close();
  }

  // ---------- iPhone safe areas (notch on the left, home bar bottom) ----------
  if (run('safe')) {
    const p = await open(PHONE, 'seed=5&autostart=1&diff=easy');
    await p.addStyleTag({ content: '#safeProbe{padding:0 47px 21px 47px !important} .screen{padding:0 47px 21px 47px !important}' });
    await p.evaluate(() => PWT.Game.relayout()); await p.waitForTimeout(2600);
    await p.evaluate(() => { PWT.debug.setPaddle(0.6); const w = PWT.debug.world; w.score = 98760; w.hearts = 5; w.gemCount = 9; PWT.debug.giveMagnet(); PWT.debug.setWind(-0.6 * w._windScale()); });
    await p.waitForTimeout(1500);
    // draw the notch area so it shows on the screenshot
    const drawNotch = () => p.evaluate(() => { let d = document.getElementById('qaNotch'); if (!d) { d = document.createElement('div'); d.id = 'qaNotch'; d.style.cssText = 'position:fixed;left:0;top:0;bottom:0;width:47px;background:rgba(255,0,255,.35);z-index:99;pointer-events:none;border-right:1px dashed #f0f'; document.body.appendChild(d); const e = d.cloneNode(); e.id = 'qaNotch2'; e.style.left = 'auto'; e.style.right = '0'; document.body.appendChild(e); const h = d.cloneNode(); h.id = 'qaHome'; h.style.cssText = 'position:fixed;left:0;right:0;bottom:0;height:21px;background:rgba(255,0,255,.35);z-index:99;pointer-events:none'; document.body.appendChild(h); } });
    await drawNotch();
    await p.screenshot({ path: OUT + '/x_phone_safe_play.png' });
    await p.evaluate(() => { PWT.debug.setPaddle(15.5); }); await p.waitForTimeout(1200);
    await p.screenshot({ path: OUT + '/x_phone_safe_right.png' });
    await p.evaluate(() => PWT.Game.pause()); await p.waitForTimeout(400);
    await p.screenshot({ path: OUT + '/x_phone_safe_pause.png' });
    await p.context().close();
  }

  // ---------- Gusty on every island (contrast), calm Gusty vs Pip, normal-difficulty Pip on the boardwalk ----------
  if (run('gisle')) {
    const p = await open(DESK, 'seed=5&autostart=1&diff=normal');
    await p.waitForTimeout(2500);
    for (const lv of [0, 1, 3]) {
      await p.evaluate(l => PWT.debug.gotoLevel(l), lv); await p.waitForTimeout(2600);
      for (const [tag, to] of [['right', 0.9], ['calm', 0]]) {
        await p.evaluate(to => { const w = PWT.debug.world; w.hearts = 5; w.net.saves = 50; PWT.debug.setWind((to ? -0.6 : 0.6) * w._windScale()); w._rollWind = () => to; w.wind.next = 1.52; PWT.Game.renderer.gusty = null; }, to);
        await p.waitForFunction(() => PWT.Game.renderer.gusty && PWT.Game.renderer.gusty.t > 1.8, null, { timeout: 8000 }).catch(() => errs.push('gisle ' + lv + tag));
        await p.evaluate(() => PWT.debug.setSpeed(0.0001)); await p.waitForTimeout(150);
        await p.screenshot({ path: OUT + '/x_desk_gusty_i' + lv + '_' + tag + '.png' });
        await p.evaluate(() => { PWT.debug.setSpeed(1); delete PWT.debug.world._rollWind; }); await p.waitForTimeout(2600);
      }
    }
    await p.context().close();
  }

  await b.close(); srv.close();
  console.log('done; errors: ' + errs.length + (errs.length ? '\n' + errs.join('\n') : ''));
})();
