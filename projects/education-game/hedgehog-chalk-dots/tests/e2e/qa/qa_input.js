// QA: touch edge cases a real 4-year-old produces. node tests/e2e/qa/qa_input.js
const L = require('./lib');
const { DEV, sleep, W, tap, touch, stroke, path3, evs, evTypes, clearEv, st, info, dotPt, penPt, answerPt, emptyBoardPt, startTopic, waitInteractive, until, untilOk, vlog, vlen, center, tapEl } = L;

async function run(check, infoLog, only) {
  const on = k => !only || !only.length || only.includes(k);
  // ---------- 1. hit radius: tap just inside / just outside the target's radius (pick, iPhone portrait = smallest scale)
  if (on('1')) {
  for (const [n, d] of [['iphoneP', DEV.iphoneP], ['iphoneL', DEV.iphoneL], ['ipadL', DEV.ipadL]]) {
    const P = await L.open(d, 'mute=1&seed=7&age=4');
    await startTopic(P, 'colors', 0, 'w.round = 2;');
    let I = await info(P);
    const t = await dotPt(P, I.target), pen = await dotPt(P, I.pen);
    const view = await W(P, () => ({ s: TC.debug.view().s, cs: TC.debug.world.layout.canvas.s }));
    // direction away from every other live dot
    const others = I.dots.filter(x => x.id !== I.target && x.state !== 'gone' && x.state !== 'future');
    const best = { a: 0, m: -1 };
    for (let a = 0; a < Math.PI * 2; a += Math.PI / 12) {
      const bx = I.dots[I.target].x + Math.cos(a) * 60, by = I.dots[I.target].y + Math.sin(a) * 60;
      const m = Math.min(...I.dots.filter(x => x.id !== I.target).map(o => Math.hypot(o.x - bx, o.y - by)));
      if (bx > 10 && bx < 590 && by > 10 && by < 390 && m > best.m) { best.a = a; best.m = m; }
    }
    const hitCss = 66 * view.cs * view.s;   // dotHitR + hitPad for an active dot, CSS px
    infoLog(`${n}: target tap radius`, { cssR: +hitCss.toFixed(1), visibleDotR: +(34 * view.cs * view.s).toFixed(1), canvasScale: +view.cs.toFixed(3), viewScale: +view.s.toFixed(3) });
    check('P2', `${n}: target tap radius ≥ 22 CSS px (≥ 44 pt finger)`, hitCss >= 22, hitCss);
    await clearEv(P);
    // phones shift canvas touches down by TC.debug.touchBias CSS px (children tap a little high): the hit circle sits that much higher
    const bias = await W(P, () => TC.debug.touchBias || 0);
    await tap(P, { x: t.x + Math.cos(best.a) * hitCss * 0.92, y: t.y + Math.sin(best.a) * hitCss * 0.92 - bias }); await sleep(300);
    check('P1', `${n}: tap at 92 % of the hit radius connects`, (await evs(P, 'connect')).length === 1, await evTypes(P));
    await P.ctx.close();
  }

  }
  // ---------- 2. tap exactly between the target and its nearest decoy / two close dots
  if (on('2')) {
  {
    const P = await L.open(DEV.iphoneP, 'mute=1&seed=11&age=5');
    await startTopic(P, 'shapes', 0, 'w.round = 2;');
    const I = await info(P);
    const T = I.dots[I.target];
    let near = null, nd = 1e9;
    for (const id of I.decoys) { const q = I.dots[id]; const dd = Math.hypot(q.x - T.x, q.y - T.y); if (dd < nd) { nd = dd; near = q; } }
    const mid = await L.b2s(P, (T.x + near.x) / 2 + 2, (T.y + near.y) / 2);   // 2 px toward... whichever is nearer gets it
    await clearEv(P);
    await tap(P, mid); await sleep(300);
    const ty = await evTypes(P);
    infoLog('iphoneP: tap midway target↔nearest decoy', { boardDist: Math.round(nd), events: ty });
    check('P2', 'iphoneP: a tap exactly between two dots resolves to ONE dot (connect or wrong, never both, no crash)', ty.filter(x => x === 'connect' || x === 'wrong').length === 1 || (ty.length === 0 && nd > 132), ty);
    await P.ctx.close();
  }

  }
  // ---------- 3. drawings: fast swipe with 2 samples, start off the pen, curved line over a decoy, release on empty board, hold
  if (on('3')) {
  for (const [n, d] of [['iphoneP', DEV.iphoneP], ['ipadP', DEV.ipadP]]) {
    const P = await L.open(d, 'mute=1&seed=21&age=4');
    await startTopic(P, 'colors', 0, 'w.round = 2;');
    // a) very fast swipe pen → target: 2 move samples, 8 ms apart
    let I = await info(P);
    let a = await penPt(P), t = await dotPt(P, I.target);
    await clearEv(P);
    await stroke(P, a, t, { steps: 2, dt: 8, endHold: 0 }); await sleep(300);
    let c = await evs(P, 'connect');
    check('P1', `${n}: very fast swipe (2 move samples) pen → target connects`, c.length === 1 && c[0].byDrag, await evTypes(P));
    await waitInteractive(P);
    // a2) one-sample flick that overshoots far past the target (finger samples: pen, beyond target)
    I = await info(P); a = await penPt(P); t = await dotPt(P, I.target);
    const over = { x: a.x + (t.x - a.x) * 1.6, y: a.y + (t.y - a.y) * 1.6 };
    await clearEv(P);
    await stroke(P, a, over, { steps: 1, dt: 0, endHold: 0 }); await sleep(300);
    const ty2 = await evTypes(P);
    infoLog(`${n}: 1-sample flick overshooting the target`, ty2);
    check('P2', `${n}: a 1-sample flick that jumps over the target is not counted as a mistake`, !ty2.includes('wrong'), ty2);
    if (!ty2.includes('connect')) {
      // b) start the stroke NOT on the pen dot (on empty board) and end on the target → counts as a tap there
      const e = await emptyBoardPt(P);
      await clearEv(P);
      await stroke(P, e, t, { steps: 10 }); await sleep(300);
      check('P2', `${n}: a stroke that starts away from the pen but ends on the target connects (generous)`, (await evs(P, 'connect')).length === 1, await evTypes(P));
    }
    await waitInteractive(P);
    // b2) drawing BACKWARDS: from the target to the pen dot
    await waitInteractive(P);
    { const I2 = await info(P); const pn = await penPt(P), tg = await dotPt(P, I2.target);
      await clearEv(P); await stroke(P, tg, pn, { steps: 10 }); await sleep(300);
      const ty = await evTypes(P); infoLog(`${n}: drawing backwards target → pen`, ty);
      check('P3', `${n}: a drawing backwards (target → pen) connects or at least is not a mistake`, !ty.includes('wrong'), ty);
      if (ty.includes('connect')) await waitInteractive(P); }
    // c) stroke starting off the pen and ending on empty board, 3 times: does the child get any help?
    {
      const e1 = await emptyBoardPt(P), m0 = (await st(P)).misses;
      const e2 = { x: e1.x + 60, y: e1.y + 10 };
      await clearEv(P); const v0 = await vlen(P);
      for (let k = 0; k < 3; k++) { await stroke(P, e1, e2, { steps: 8 }); await sleep(400); }
      const ty = await evTypes(P), lg = await vlog(P, v0);
      infoLog(`${n}: 3 strokes off the pen ending on nothing`, { events: ty, voice: lg.map(x => x.text) });
      check('P2', `${n}: 3 strokes that start off the pen dot get some help (hint / voice), not just a silent pat`, ty.includes('hint') || lg.length > 0, { ty, lg });
      check('P1', `${n}: strokes off the pen are not mistakes`, (await st(P)).misses === m0);
    }
    // d) press and HOLD the right dot 1.5 s (slow 3-year-old), then lift
    await waitInteractive(P);
    I = await info(P); t = await dotPt(P, I.target);
    if (I.target != null) {
      await clearEv(P);
      await touch(P, 'touchStart', [{ x: t.x, y: t.y, id: 1 }]); await sleep(1500); await touch(P, 'touchEnd'); await sleep(300);
      const ty = await evTypes(P);
      infoLog(`${n}: 1.5 s press on the right dot`, ty);
      check('P2', `${n}: a slow 1.5 s press on the right dot connects (a 3-year-old's tap)`, ty.includes('connect'), ty);
    }
    // e) curved drawing pen → (around, over a decoy disc) → target
    await waitInteractive(P);
    I = await info(P);
    if (I.decoys.length && I.target != null) {
      const pen = await penPt(P), tg = await dotPt(P, I.target), dc = await dotPt(P, I.decoys[0]);
      await clearEv(P);
      await path3(P, [pen, dc, tg], { steps: 10 }); await sleep(300);
      const ty = await evTypes(P);
      infoLog(`${n}: drawing pen → over a decoy's centre → target`, ty);
      check('P3', `${n}: a drawing straight THROUGH a decoy's centre counts as wrong (expected by design: it is the visible disc)`, ty.includes('wrong'), ty);
      await waitInteractive(P);
      // grazing: pass 0.9 × visible radius beside the decoy → never wrong
      I = await info(P);
      if (I.decoys.length) {
        const pen2 = await penPt(P), tg2 = await dotPt(P, I.target), dc2 = await dotPt(P, I.decoys[0]);
        const sc = await W(P, () => TC.debug.world.layout.canvas.s * TC.debug.view().s);
        // offset perpendicular to pen→decoy by 40 board px (just outside the 34 px disc)
        const vx = dc2.x - pen2.x, vy = dc2.y - pen2.y, ln = Math.hypot(vx, vy) || 1;
        // pick the side / offset whose WHOLE polyline pen → g → target stays 38–48 board px from the decoy centre
        const segD = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1; let u = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2; u = Math.max(0, Math.min(1, u)); return Math.hypot(a.x + dx * u - p.x, a.y + dy * u - p.y); };
        // … and passes no OTHER live dot closer than its 34 px disc + margin (entering another decoy is a real wrong)
        const others2 = [];
        for (const id of I.dots.filter(x => x.id !== I.target && x.id !== I.decoys[0] && (x.state === 'active' || x.state === 'decoy')).map(x => x.id)) others2.push(await dotPt(P, id));
        let g = null, gm = 0;
        for (const sg of [1, -1]) for (let off = 40; off <= 60 && !g; off += 2) {
          const c = { x: dc2.x - sg * vy / ln * off * sc, y: dc2.y + sg * vx / ln * off * sc };
          const m = Math.min(segD(dc2, pen2, c), segD(dc2, c, tg2)) / sc;
          const mo = Math.min(1e9, ...others2.map(o => Math.min(segD(o, pen2, c), segD(o, c, tg2)) / sc));
          if (m >= 38 && mo >= 44) { g = c; gm = m; }
        }
        if (!g) { check('P2', `${n}: (grazing path not constructible)`, null); }
        else {
        await clearEv(P);
        await path3(P, [pen2, g, tg2], { steps: 10 }); await sleep(300);
        const ty3 = await evTypes(P);
        check('P2', `${n}: a curvy drawing that grazes a decoy (closest ${gm.toFixed(0)} board px from its centre, disc 34) is not a mistake`, !ty3.includes('wrong'), ty3);
        }
      }
    }
    // f) release a drawing on the empty board: dragCancel, line retracts, can still play
    await waitInteractive(P);
    I = await info(P);
    if (I.target != null) {
      const pen = await penPt(P);
      // an empty spot whose STRAIGHT stroke from the pen passes no live dot (a stroke that enters a decoy is a real wrong)
      const e = await W(P, () => {
        const w = TC.debug.world, D = w.dots.filter(d => d.state !== 'gone'), pn = w.dots[w.pen];
        const live = D.filter(d => d.id !== w.pen && (d.state === 'active' || d.state === 'decoy'));
        const sd = (p, a, b) => { const dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy || 1; let u = ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2; u = Math.max(0, Math.min(1, u)); return Math.hypot(a.x + dx * u - p.x, a.y + dy * u - p.y); };
        let best = null;
        for (let x = 60; x <= 540; x += 20) for (let y = 60; y <= 340; y += 20) {
          const m = Math.min(...D.map(d => Math.hypot(d.x - x, d.y - y))), q = { x, y };
          const clear = live.every(d => sd(d, pn, q) > 60);
          if (clear && Math.hypot(x - pn.x, y - pn.y) > 120 && (!best || m > best.m)) best = { x, y, m };
        }
        if (!best) return null;
        const p = w.boardToScreen(best.x, best.y); return Object.assign(TC.debug.toScreen(p.x, p.y), { m: best.m });
      }) || await emptyBoardPt(P);
      await clearEv(P);
      await stroke(P, pen, e, { steps: 12 }); await sleep(400);
      const s1 = await st(P);
      check('P1', `${n}: drawing released on empty board → dragCancel, no live line left`, (await evs(P, 'dragCancel')).length === 1 && !s1.drag, await evTypes(P));
    }
    // g) pause mid-drag: finger 1 draws, finger 2 taps Pause; then resume and finish
    await waitInteractive(P);
    {
      const pen = await penPt(P), e = await emptyBoardPt(P), pb = await center(P, '#btnPause');
      await touch(P, 'touchStart', [{ x: pen.x, y: pen.y, id: 1 }]); await sleep(30);
      for (let i = 1; i <= 6; i++) { await touch(P, 'touchMove', [{ x: pen.x + (e.x - pen.x) * i / 12, y: pen.y + (e.y - pen.y) * i / 12, id: 1 }]); await sleep(16); }
      const dragging = (await st(P)).drag;
      await touch(P, 'touchStart', [{ x: pen.x + (e.x - pen.x) / 2, y: pen.y + (e.y - pen.y) / 2, id: 1 }, { x: pb.x, y: pb.y, id: 2 }]); await sleep(60);
      await touch(P, 'touchMove', [{ x: pen.x + (e.x - pen.x) / 2, y: pen.y + (e.y - pen.y) / 2, id: 1 }]); await sleep(60);   // finger 2 lifted
      await sleep(200);
      let s2 = await st(P);
      infoLog(`${n}: second finger on Pause while drawing`, { dragging, mode: s2.mode });
      if (s2.mode !== 'paused') {   // the second finger was swallowed; lift finger 1, then tap pause
        await touch(P, 'touchEnd'); await sleep(100);
        check('P3', `${n}: (info) a 2nd finger on Pause during a drawing was ignored — Pause needs its own tap`, true);
        await tapEl(P, '#btnPause'); await sleep(200);
      } else { await touch(P, 'touchEnd'); await sleep(100); }
      s2 = await st(P);
      check('P1', `${n}: pause during/after a drawing → paused, no live line`, s2.mode === 'paused' && !s2.drag, s2);
      await tapEl(P, '#btnResume'); await sleep(300);
      check('P1', `${n}: resume → interactive again`, await waitInteractive(P, 5000), await st(P));
    }
    // h) finish the round by taps
    for (let k = 0; k < 30; k++) { const q = await st(P); if (q.s !== 'round' || q.ph !== 'draw') break; const an = await answerPt(P); if (an) await tap(P, an); await sleep(250); }
    check('P1', `${n}: round still finishes after all of that`, await untilOk(P, () => ['reveal', 'alive'].includes(TC.debug.world.phase) || TC.debug.world.state !== 'round', null, 8000));
    check('P1', `${n}: no console errors`, P.errors.length === 0, P.errors);
    await P.ctx.close();
  }

  }
  // ---------- 4. two fingers: the 2nd finger is ignored (tap and drawing)
  if (on('4')) {
  for (const [n, d] of [['iphoneL', DEV.iphoneL], ['ipadP', DEV.ipadP]]) {
    const P = await L.open(d, 'mute=1&seed=31&age=4');
    await startTopic(P, 'colors', 0, 'w.round = 2;');
    const I = await info(P), t = await dotPt(P, I.target), e = await emptyBoardPt(P), dc = await dotPt(P, I.decoys[0]);
    // finger 1 rests on the empty board, finger 2 taps the target
    await clearEv(P);
    await touch(P, 'touchStart', [{ x: e.x, y: e.y, id: 1 }]); await sleep(60);
    await touch(P, 'touchStart', [{ x: e.x, y: e.y, id: 1 }, { x: t.x, y: t.y, id: 2 }]); await sleep(80);
    await touch(P, 'touchEnd', []); await sleep(300);   // both lift
    let ty = await evTypes(P);
    infoLog(`${n}: palm on board + 2nd finger taps target`, ty);
    check('P2', `${n}: a resting finger + a 2nd finger tapping the right dot: the 2nd finger is ignored (no connect, no wrong)`, !ty.includes('connect') && !ty.includes('wrong'), ty);
    // finger 1 draws from pen, finger 2 taps a decoy: no wrong
    await waitInteractive(P);
    const pen = await penPt(P);
    await clearEv(P);
    await touch(P, 'touchStart', [{ x: pen.x, y: pen.y, id: 1 }]); await sleep(30);
    const mid = { x: pen.x + 30, y: pen.y + 5 };
    await touch(P, 'touchMove', [{ x: mid.x, y: mid.y, id: 1 }]); await sleep(30);
    await touch(P, 'touchStart', [{ x: mid.x, y: mid.y, id: 1 }, { x: dc.x, y: dc.y, id: 2 }]); await sleep(60);
    await touch(P, 'touchMove', [{ x: mid.x + 2, y: mid.y, id: 1 }]); await sleep(60);
    await touch(P, 'touchEnd', []); await sleep(300);
    ty = await evTypes(P);
    check('P1', `${n}: while drawing, a 2nd finger on a decoy is ignored (no wrong, no lost star)`, !ty.includes('wrong') && (await st(P)).misses === 0, ty);
    check('P1', `${n}: two-finger: no console errors`, P.errors.length === 0, P.errors);
    await P.ctx.close();
  }

  }
  // ---------- 5. taps during the line animation, reveal and alive; spam; Tobi; bubble / HUD
  if (on('5')) {
  {
    const P = await L.open(DEV.iphoneP, 'mute=1&seed=41&age=4');
    await startTopic(P, 'count', 0, 'w.round = 1;');
    // fast counting: tap 2 then immediately 3 (while line 1→2 still grows)
    let I = await info(P);
    const order = I.dots.filter(x => x.role === 'outline').sort((a, b) => a.order - b.order);
    await clearEv(P);
    await tap(P, await dotPt(P, order[1].id), 30); await tap(P, await dotPt(P, order[2].id), 30); await sleep(300);
    check('P1', 'iphoneP count: two quick taps in order (2nd during the line animation) both connect', (await evs(P, 'connect')).length === 2, await evTypes(P));
    // spam 25 taps on random board points (a frustrated child) — never crashes, never more than … wrongs
    const C = await W(P, () => { const c = TC.debug.world.layout.canvas, a = TC.debug.toScreen(c.x, c.y), b = TC.debug.toScreen(c.x + c.w, c.y + c.h); return { a, b }; });
    await clearEv(P);
    let seed = 3; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let k = 0; k < 25; k++) await tap(P, { x: C.a.x + rnd() * (C.b.x - C.a.x), y: C.a.y + rnd() * (C.b.y - C.a.y) }, 20);
    await sleep(500);
    const ty = await evTypes(P), s = await st(P);
    infoLog('iphoneP count: 25 random spam taps', { counts: ty.reduce((m, x) => (m[x] = (m[x] || 0) + 1, m), {}), misses: s.misses });
    check('P1', 'iphoneP: spam taps → still in a sane state (round or later), no errors', P.errors.length === 0 && (s.s === 'round' || s.s === 'roundDone' || s.s === 'talk'), { s, e: P.errors });
    // finish, then tap during reveal and alive (wait for a fresh interactive round first)
    await waitInteractive(P, 15000);
    for (let k = 0; k < 30; k++) { const q = await st(P); if (q.s !== 'round' || q.ph !== 'draw') break; const an = await answerPt(P); if (an) await tap(P, an, 30); await sleep(150); }
    const gotReveal = await untilOk(P, () => TC.debug.world.phase === 'reveal' || TC.debug.world.phase === 'close', null, 6000);
    await until(P, () => TC.debug.world.phase === 'reveal', null, 3000).catch(() => {});
    check('P1', 'iphoneP: reached reveal by taps', gotReveal, await st(P));
    const mid = await L.b2s(P, 300, 200), tobi = await W(P, () => TC.debug.tobiScreen());
    await clearEv(P);
    for (let k = 0; k < 6; k++) { await tap(P, mid, 20); await tap(P, tobi, 20); }
    await until(P, () => TC.debug.world.phase === 'alive', null, 6000).catch(() => {});
    for (let k = 0; k < 6; k++) { await tap(P, mid, 20); await tap(P, tobi, 20); }
    const ty2 = await evTypes(P);
    check('P1', 'iphoneP: taps during reveal / alive change nothing (no wrong / connect)', !ty2.includes('wrong') && !ty2.includes('connect'), ty2);
    check('P1', 'iphoneP: the round still ends (roundDone) after taps during reveal / alive', await untilOk(P, () => window.__ev.some(e => e.type === 'roundDone'), null, 8000));
    // next round: tap Tobi → the prompt is repeated (after the 3 s protection)
    await waitInteractive(P, 15000); await sleep(3300);
    const v0 = await vlen(P); await clearEv(P);
    await tap(P, await W(P, () => TC.debug.tobiScreen())); await sleep(400);
    const lg = await vlog(P, v0), pt = await evs(P, 'pokeTobi');
    const bub = await W(P, () => document.getElementById('bubbleText').textContent);
    check('P1', 'iphoneP: tap Tobi → pokeTobi and the prompt is spoken again', pt.length === 1 && lg.some(x => x.text === bub || bub.includes(x.text) || x.text.includes(bub.slice(0, 10))), { pt: pt.length, lg, bub });
    // tap the bubble and the HUD: must not reach the board
    await clearEv(P);
    const hudS = await center(P, '.hud-stars'), hudD = await center(P, '#hudDots'), bb = await center(P, '#bubble');
    const m0 = (await st(P)).misses;
    for (const p of [hudS, hudD, bb]) if (p && p.w) await tap(P, p);
    await sleep(300);
    const ty3 = (await evTypes(P)).filter(x => ['connect', 'wrong', 'notYet', 'already', 'pokeTobi', 'soft', 'dragCancel', 'hint', 'assist'].includes(x));
    check('P1', 'iphoneP: taps on HUD stars / dots / bubble never reach the board', ty3.length === 0 && (await st(P)).misses === m0, ty3);
    // what is under the bubble — is any live dot hidden under it?
    const under = await W(P, () => { const b = document.getElementById('bubble').getBoundingClientRect(), h = document.getElementById('hud').getBoundingClientRect(); return TC.debug.world.dots.filter(d => d.state === 'active' || d.state === 'decoy').map(d => TC.debug.dotScreen(d.id)).filter(p => [b, h].some(r => r.width && p.x > r.left && p.x < r.right && p.y > r.top && p.y < r.bottom)).length; });
    check('P1', 'iphoneP: no live dot hidden under the bubble / HUD', under === 0, under);
    check('P1', 'iphoneP taps: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  }

  }
  // ---------- 6. rotate mid-drag and mid-reveal; background tab mid-drag
  if (on('6')) {
  for (const [n, d, d2] of [['iphone P→L', DEV.iphoneP, DEV.iphoneL], ['ipad L→P', DEV.ipadL, DEV.ipadP]]) {
    const P = await L.open(d, 'mute=1&seed=51&age=4');
    await startTopic(P, 'animals', 0, 'w.round = 1;');
    // background tab while a finger draws
    const pen = await penPt(P), e = await emptyBoardPt(P);
    await touch(P, 'touchStart', [{ x: pen.x, y: pen.y, id: 1 }]);
    for (let i = 1; i <= 5; i++) { await touch(P, 'touchMove', [{ x: pen.x + (e.x - pen.x) * i / 10, y: pen.y + (e.y - pen.y) * i / 10, id: 1 }]); await sleep(16); }
    const m0 = (await st(P)).misses;
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(100);
    await touch(P, 'touchEnd'); await sleep(100);
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    let s = await st(P);
    check('P1', `${n}: background tab mid-drag → paused, live line gone, no miss`, s.mode === 'paused' && !s.drag && s.misses === m0, s);
    await tapEl(P, '#btnResume'); await sleep(300);
    check('P1', `${n}: resume after background → interactive`, await waitInteractive(P, 5000));
    // a finger on the board while the tab returns: lift after resume must not act
    // finish round by taps until reveal, then rotate mid-reveal
    for (let k = 0; k < 30; k++) { const q = await st(P); if (q.s !== 'round' || q.ph !== 'draw') break; const an = await answerPt(P); if (an) await tap(P, an, 30); await sleep(200); }
    await until(P, () => TC.debug.world.phase === 'reveal', null, 6000).catch(() => {});
    await P.page.setViewportSize(d2.viewport); await sleep(500);
    const r = await W(P, () => { const w = TC.debug.world, L = w.layout, C = L.canvas, v = TC.debug.view(); const pic = w.pic; return { ph: w.phase, C: { x: C.x, y: C.y, w: C.w, h: C.h }, W: L.W, H: L.H, inside: C.x >= 0 && C.y >= 0 && C.x + C.w <= L.W && C.y + C.h <= L.H, sc: document.scrollingElement.scrollWidth <= innerWidth + 1 }; });
    check('P1', `${n}: rotate mid-reveal → board inside the screen, no page scroll`, r.inside && r.sc, r);
    check('P1', `${n}: rotate mid-reveal → the round still reaches roundDone`, await untilOk(P, () => window.__ev.some(e => e.type === 'roundDone'), null, 8000));
    await waitInteractive(P, 15000);
    // rotate back mid-drag, then the dots must be tappable
    const pen2 = await penPt(P), e2 = await emptyBoardPt(P);
    await touch(P, 'touchStart', [{ x: pen2.x, y: pen2.y, id: 1 }]);
    for (let i = 1; i <= 5; i++) { await touch(P, 'touchMove', [{ x: pen2.x + (e2.x - pen2.x) * i / 10, y: pen2.y + (e2.y - pen2.y) * i / 10, id: 1 }]); await sleep(16); }
    await P.page.setViewportSize(d.viewport); await sleep(500);
    await touch(P, 'touchMove', [{ x: e2.x, y: e2.y, id: 1 }]); await sleep(40);
    await touch(P, 'touchEnd'); await sleep(200);
    s = await st(P);
    check('P1', `${n}: rotate mid-drag → no live line, no miss`, !s.drag && s.misses === 0, s);
    const an = await answerPt(P);
    await clearEv(P); if (an) await tap(P, an); await sleep(300);
    check('P1', `${n}: after rotate the right dot connects by tap`, (await evs(P, 'connect')).length === 1, await evTypes(P));
    check('P1', `${n}: rotate: no console errors`, P.errors.length === 0, P.errors);
    await P.ctx.close();
  }  }

  // ---------- 7. absent child: nudges, then auto-pause; Home from pause; Play again
  if (on('7')) {
    const P = await L.open(DEV.iphoneL, 'mute=1&seed=61&age=4');
    await startTopic(P, 'shapes', 0, 'w.round = 1;');
    const t0 = await W(P, () => TC.debug.world.time);
    await W(P, () => TC.debug.setSpeed(8));
    const paused = await untilOk(P, () => TC.debug.mode === 'paused', null, 60000);
    const t1 = await W(P, () => TC.debug.world.time);
    const idl = await evs(P, 'idle'), hints = await evs(P, 'hint');
    infoLog('absent child', { idle: idl.map(e => +(e.wt - t0).toFixed(1)), hints: hints.length, pausedAfter: +(t1 - t0).toFixed(1) });
    check('P2', 'absent child: idle nudges, a hint, then auto-pause (≈ 2 min)', paused && idl.length >= 4 && hints.length >= 1, { paused, idl: idl.length });
    await W(P, () => TC.debug.setSpeed(1));
    await tapEl(P, '#btnResume'); await sleep(300);
    check('P1', 'absent child: Resume → interactive', await waitInteractive(P, 5000));
    await tapEl(P, '#btnPause'); await sleep(200); await tapEl(P, '#btnHome'); await sleep(300);
    check('P1', 'pause → Home → title', await W(P, () => TC.debug.mode === 'title' && !document.getElementById('scrTitle').classList.contains('hidden')));
    await tapEl(P, '#btnPlay');
    check('P1', 'title → Play again → a fresh session becomes interactive', await untilOk(P, () => TC.debug.mode === 'play' && TC.debug.world.interactive && TC.debug.world.level === 0 && TC.debug.world.round === 0, null, 20000), await st(P));
    // a press during the 'enter' phase on the spot where the next target pops in
    check('P1', 'idle / home: no console errors', P.errors.length === 0, P.errors);
    await P.ctx.close();
  }
}
module.exports = { run };
if (require.main === module) (async () => {
  await L.up(); const C = L.makeChecker('input');
  try { await run(C.check, C.info, process.argv.slice(2)); } catch (e) { console.error(e); C.check('P1', 'input suite crashed', false, String(e.stack || e)); }
  await L.down();
  require('fs').writeFileSync(require('path').join(L.OUT, 'input.json'), JSON.stringify(C.results, null, 1));
  process.exit(C.results.some(r => r.pri === 'P1' && r.ok === false) ? 1 : 0);
})();
