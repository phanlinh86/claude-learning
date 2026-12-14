// Kiki's Candy Cards visual QA (report-only).  node tests/visual/qa.js [screens|topics|seasons|deal|notch]...
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const B = require('./qa_base');
const { open, geom, shot, sleep, jl, mk, OUT, DEV } = B;
const want = process.argv.slice(2), on = s => !want.length || want.includes(s);

// screen-space rects of the cards including the deal offset (CSS px, centre-based → top-left)
const dealGeom = page => page.evaluate(() => {
  const D = KC.debug, w = D.world, v = D.view(), L = w.layout;
  const hud = document.getElementById('hud').getBoundingClientRect();
  const sa = (() => { const cs = getComputedStyle(document.getElementById('safeProbe')); return [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat); })();
  return { vw: innerWidth, vh: innerHeight, sa, hud: [hud.left, hud.top, hud.right, hud.bottom].map(Math.round),
    cards: w.cards.filter(c => c.deal > 0 && c.deal < 1).map(c => { const x = v.left + (c.x + c.dealX) * v.s, y = v.top + (c.y + c.dealY) * v.s, r = 0.71 * c.h * v.s;
      return { id: c.id, deal: +c.deal.toFixed(2), x: Math.round(x), y: Math.round(y), top: Math.round(y - r), left: Math.round(x - r), right: Math.round(x + r), bottom: Math.round(y + r) }; }) };
});

async function screens() {
  const dir = mk(path.join(OUT, 'screens')), J = path.join(dir, 'geometry.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  for (const dev of Object.keys(DEV)) for (const lang of ['en', 'vi']) {
    const tag = `${dev}-${lang}`, f = n => path.join(dir, `${tag}-${n}.png`);
    const { ctx, page } = await open(dev, `age=4&lang=${lang}`);
    const g = async n => jl(J, { tag, shot: n, ...(await geom(page)) });
    await shot(page, f('01-title'));
    jl(J, { tag, shot: 'title', title: await page.evaluate(() => { const q = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return [b.left | 0, b.top | 0, b.right | 0, b.bottom | 0, e.scrollWidth > e.clientWidth + 1]; };
      return { logo1: q('#logo1'), logo2: q('#logo2'), tagline: q('#tagline'), play: q('#btnPlay'), gear: q('#btnParents'), vw: innerWidth, vh: innerHeight }; }) });
    // settings via the real 2 s gear hold
    const gb = await page.$('#btnParents'); const bb = await gb.boundingBox();
    await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await page.mouse.down(); await sleep(2300); await page.mouse.up();
    await sleep(400);
    const setOpen = await page.evaluate(() => !document.getElementById('scrSettings').classList.contains('hidden'));
    if (!setOpen) { await page.evaluate(() => { KC.UI.refreshSettings(); KC.UI.only('scrSettings'); }); await sleep(300); }
    await shot(page, f('02-settings'));
    jl(J, { tag, shot: 'settings', viaHold: setOpen, ...(await page.evaluate(() => { const p = document.querySelector('.settings-panel'), r = p.getBoundingClientRect();
      const clipped = [...p.querySelectorAll('label, .toggle span, button, h2, p, span')].map(e => ({ t: e.textContent.trim().slice(0, 40), sw: e.scrollWidth, cw: e.clientWidth })).filter(e => e.sw > e.cw + 1);
      return { panel: [r.top | 0, r.bottom | 0, r.left | 0, r.right | 0, innerWidth, innerHeight], scroll: p.scrollHeight - p.clientHeight, clipped }; })) });
    await page.evaluate(() => KC.UI.only('scrTitle'));
    // deal in flight (first round of chapter 1 → after intro)
    await page.evaluate(() => { const D = KC.debug; D.startGame(); D.freeze(); }); await sleep(250);
    await page.evaluate(() => { const D = KC.debug, w = D.world; D.until(() => w.phase === 'deal', 10); D.adv(0.3); D.sync(); });
    await sleep(350); await shot(page, f('03-deal-a')); jl(J, { tag, shot: 'deal-a', deal: await dealGeom(page) });
    await page.evaluate(() => { const D = KC.debug; D.adv(0.25); D.sync(); });
    await sleep(300); await shot(page, f('03-deal-b')); jl(J, { tag, shot: 'deal-b', deal: await dealGeom(page) });
    // round 3 (more cards), peek and play
    await page.evaluate(() => KC.debug.toRound(0, 'colors', 2)); await sleep(250);
    await page.evaluate(() => { const D = KC.debug; D.until(() => D.world.phase === 'deal', 10); D.adv(0.35); D.sync(); });
    await sleep(300); await shot(page, f('03-deal-c')); jl(J, { tag, shot: 'deal-c', deal: await dealGeom(page) });
    await page.evaluate(() => KC.debug.peekUp()); await sleep(300); await shot(page, f('04-peek')); await g('peek');
    await page.evaluate(() => KC.debug.toPlay()); await sleep(300); await shot(page, f('05-play')); await g('play');
    // flip axis x: touch the right side, stop mid-flip
    for (const [ax, lim] of [['x', 0.3], ['x', 0.7], ['y', 0.3], ['y', 0.7]]) {
      await page.evaluate(([ax, lim]) => { const D = KC.debug, w = D.world;
        D.until(() => w.phase === 'play' && w.cards.every(c => c.open < 0.01 || c.state === 'done'), 4);
        const c = w.cards.filter(c => c.state === 'down').sort((a, b) => a.y - b.y || a.x - b.x)[0];
        if (ax === 'x') w.pointerDown(c.x + 0.42 * c.w, c.y); else w.pointerDown(c.x, c.y - 0.42 * c.h);
        if (w.pointerUp) w.pointerUp(c.x, c.y);
        D.until(() => c.open >= lim, 2); D.sync(); window._qa = { id: c.id, axis: c.axis, fdir: c.fdir, open: c.open };
      }, [ax, lim]);
      await sleep(250); await shot(page, f(`06-flip-${ax}-${String(lim).replace('.', '')}`));
      jl(J, { tag, shot: 'flip', q: await page.evaluate(() => window._qa) });
      await page.evaluate(() => { const D = KC.debug, w = D.world; D.adv(1.2); w.open = []; for (const c of w.cards) if (c.state === 'up') w._close(c); D.adv(0.8); D.sync(); });
    }
    await page.evaluate(() => { const D = KC.debug, w = D.world; D.until(() => w.phase === 'play', 4); D.matchOne(); D.sync(); });
    await sleep(300); await shot(page, f('07-match')); await g('match');
    await page.evaluate(() => { const D = KC.debug, w = D.world; D.until(() => w.phase === 'play', 4);
      const free = w.cards.filter(c => c.state === 'down'), a = free[0], b = a && free.find(c => c.key !== a.key);
      if (!b) return; D.tap(a); D.adv(0.4); D.tap(b); D.until(() => w._mis, 3); D.adv(0.3); D.sync(); });
    await sleep(300); await shot(page, f('08-mismatch')); await g('mismatch');
    await page.click('#btnPause'); await sleep(400); await shot(page, f('09-pause')); await page.click('#btnResume'); await sleep(200);
    await page.evaluate(() => { const D = KC.debug, w = D.world; D.adv(1.5); w.open = []; for (const c of w.cards) if (c.state === 'up') w._close(c); w._mis = null; D.adv(0.6); D.solve(); D.until(() => w.phase === 'cheer', 6); D.adv(0.5); D.sync(); });
    await sleep(300); await shot(page, f('10-cheer')); await g('cheer');
    for (const t of [0.2, 0.5, 0.8]) {
      await page.evaluate(t => { const D = KC.debug, w = D.world; D.until(() => w.phase === 'scroll', 8); D.until(() => w.scrollT >= t, 6); D.sync(); }, t);
      await sleep(250); await shot(page, f(`11-swing-${String(t).replace('.', '')}`)); await g('swing' + t);
    }
    await page.evaluate(() => { const D = KC.debug, w = D.world; w._startTalk(); });
    await sleep(700); await shot(page, f('12-talk'));
    jl(J, { tag, shot: 'talk', ...(await page.evaluate(() => { const p = document.querySelector('.talk-panel'), r = p.getBoundingClientRect(), q = document.getElementById('talkQ');
      return { panel: [r.top | 0, r.bottom | 0, innerHeight], overflow: p.scrollHeight - p.clientHeight, q: q.textContent, qClip: q.scrollWidth > q.clientWidth + 1,
        ch: [...document.querySelectorAll('#talkChoices button')].map(b => [b.textContent.trim(), b.scrollWidth > b.clientWidth + 1]) }; })) });
    await page.evaluate(() => { const D = KC.debug, w = D.world; w.talkAnswer(w.talk.answerId); D.adv(2.4); D.sync(); });
    await sleep(500); await shot(page, f('13-chapter-stars'));
    await page.evaluate(() => { const D = KC.debug, w = D.world; w.level = w.levels.length - 1; w._levelDone(); D.adv(2.2); });
    await sleep(1500); await shot(page, f('14-done'));
    jl(J, { tag, shot: 'done', ...(await page.evaluate(() => { const t = document.getElementById('doneTitle'); return { title: t.textContent, clip: t.scrollWidth > t.clientWidth + 1 }; })) });
    await ctx.close(); console.log('screens', tag);
  }
}

async function dealshots() {
  const dir = mk(path.join(OUT, 'screens')), J = path.join(dir, 'deal.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  for (const dev of Object.keys(DEV)) for (const lang of ['en', 'vi']) {
    const tag = `${dev}-${lang}`, f = n => path.join(dir, `${tag}-${n}.png`);
    const { ctx, page } = await open(dev, `age=4&lang=${lang}`);
    await page.evaluate(() => { const D = KC.debug; D.startGame(); D.freeze(); }); await sleep(250);
    for (const [n, t] of [['03-deal-a', 0.12], ['03-deal-b', 0.2], ['03-deal-b2', 0.2]]) {
      await page.evaluate(t => { const D = KC.debug, w = D.world; D.until(() => w.phase === 'deal', 10); D.adv(t); D.sync(); }, t);
      await sleep(250); await shot(page, f(n)); jl(J, { tag, shot: n, deal: await dealGeom(page) });
    }
    await page.evaluate(() => KC.debug.toRound(3, 'homes', 3)); await sleep(250);
    for (const [n, t] of [['03-deal-c', 0.3], ['03-deal-d', 0.3]]) {
      await page.evaluate(t => { const D = KC.debug, w = D.world; D.until(() => w.phase === 'deal', 10); D.adv(t); D.sync(); }, t);
      await sleep(250); await shot(page, f(n)); jl(J, { tag, shot: n, deal: await dealGeom(page) });
    }
    await ctx.close(); console.log('dealshots', tag);
  }
}

async function topics() {
  const dir = mk(path.join(OUT, 'topics')), J = path.join(dir, 'geometry.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  const P = { 3: ['colors', 'shapes', 'size', 'animals', 'count'], 4: ['colors', 'shapes', 'count', 'homes', 'animals', 'size'], 5: ['shapes', 'count', 'letters', 'homes', 'animals', 'colors'], 6: ['lower', 'initial', 'add', 'count', 'letters'], 7: ['initial', 'add', 'sub', 'oddeven', 'count'] };
  for (const dev of ['iphoneP', 'iphoneL', 'ipadL']) for (const age of [3, 4, 5, 6, 7]) {
    const lang = (age + (dev === 'iphoneL' ? 1 : 0)) % 2 ? 'vi' : 'en';
    const { ctx, page } = await open(dev, `age=${age}&lang=${lang}`, { seed: 20 + age });
    let i = 0;
    for (const t of P[age]) {
      const lv = i++ % 4;
      await page.evaluate(([lv, t]) => { const D = KC.debug; D.toRound(lv, t, 3); D.peekUp(); }, [lv, t]);
      await sleep(300); await shot(page, path.join(dir, `${dev}-a${age}-${lang}-L${lv}-${t}.png`)); jl(J, { dev, age, lang, t, ...(await geom(page)) });
    }
    await ctx.close(); console.log('topics', dev, age);
  }
}

async function seasons() {
  const dir = mk(path.join(OUT, 'seasons')), J = path.join(dir, 'geometry.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  for (const dev of Object.keys(DEV)) {
    const { ctx, page } = await open(dev, `age=5&lang=vi`, { seed: 31 });
    for (let lv = 0; lv < 4; lv++) {
      await page.evaluate(lv => { const D = KC.debug; D.toRound(lv, 'colors', 3); D.peekUp(); }, lv);
      await sleep(300); await shot(page, path.join(dir, `${dev}-L${lv}-colors-peek.png`)); jl(J, { dev, lv, ...(await geom(page)) });
      await page.evaluate(() => { const D = KC.debug; D.toPlay(); D.matchOne(); D.sync(); });
      await sleep(300); await shot(page, path.join(dir, `${dev}-L${lv}-match.png`));
    }
    await ctx.close(); console.log('seasons', dev);
  }
}

// every deal (all ages / viewports): sample each flying card each 0.02 s; record the worst top / sides / HUD overlap
async function deal() {
  const dir = mk(path.join(OUT, 'deal')), J = path.join(dir, 'deal.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  for (const dev of Object.keys(DEV)) for (const [age, notch] of [[3, null], [7, null], [7, 'N']]) {
    const n = notch ? (dev === 'iphoneP' ? 'P' : dev === 'iphoneL' ? 'L' : 'PAD') : null;
    const { ctx, page } = await open(dev, `age=${age}&lang=en`, { seed: 40, notch: n });
    for (const ri of [0, 3]) {
      await page.evaluate(ri => { const w = KC.debug.world; KC.debug.toRound(1, w.levels[1], ri); }, ri); await sleep(250);
      const res = await page.evaluate(ri => { const D = KC.debug, w = D.world, v = D.view();
        D.until(() => w.phase === 'deal', 10);
        const hud = document.getElementById('hud').getBoundingClientRect();
        const cs = getComputedStyle(document.getElementById('safeProbe')), sa = [cs.paddingTop, cs.paddingRight, cs.paddingBottom, cs.paddingLeft].map(parseFloat);
        const worst = { minTop: 1e9, minLeft: 1e9, maxRight: -1e9, hudOv: 0, maxBottom: -1e9 };
        let best = null;
        for (let t = 0; t < 4 && w.phase === 'deal'; t += 0.02) { D.adv(0.02);
          for (const c of w.cards) { if (!(c.deal > 0 && c.deal < 1)) continue;
            const x = v.left + (c.x + c.dealX) * v.s, y = v.top + (c.y + c.dealY) * v.s, r = 0.71 * c.h * v.s, hh = c.h * v.s / 2;
            worst.minTop = Math.min(worst.minTop, y - hh); worst.minLeft = Math.min(worst.minLeft, x - hh); worst.maxRight = Math.max(worst.maxRight, x + hh - innerWidth); worst.maxBottom = Math.max(worst.maxBottom, y + hh - innerHeight);
            const ov = Math.max(0, Math.min(x + hh, hud.right) - Math.max(x - hh, hud.left)) * Math.max(0, Math.min(y + hh, hud.bottom) - Math.max(y - hh, hud.top));
            if (ov > worst.hudOv) worst.hudOv = Math.round(ov);
          } }
        for (const k in worst) worst[k] = Math.round(worst[k]);
        return { n: w.cards.length, sa, hud: [hud.left, hud.top, hud.right, hud.bottom].map(Math.round), from: w.dealFrom && [Math.round(v.left + w.dealFrom.x * v.s), Math.round(v.top + w.dealFrom.y * v.s)], ...worst };
      }, ri);
      jl(J, { dev, age, notch: n, ri, ...res });
      // a mid-flight picture
      await page.evaluate(ri => { const w = KC.debug.world; KC.debug.toRound(1, w.levels[1], ri); }, ri); await sleep(250);
      await page.evaluate(() => { const D = KC.debug, w = D.world; D.until(() => w.phase === 'deal', 10); D.adv(0.4); D.sync(); });
      await sleep(250); await shot(page, path.join(dir, `${dev}-a${age}${n ? '-notch' : ''}-r${ri}.png`));
    }
    await ctx.close(); console.log('deal', dev, age, n);
  }
}

async function notch() {
  const dir = mk(path.join(OUT, 'notch')), J = path.join(dir, 'geometry.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  for (const [dev, n] of [['iphoneP', 'P'], ['iphoneL', 'L'], ['ipadP', 'PAD'], ['ipadL', 'PAD']]) for (const lang of ['en', 'vi']) {
    const tag = `${dev}-${lang}`, f = s => path.join(dir, `${tag}-${s}.png`);
    const { ctx, page } = await open(dev, `age=7&lang=${lang}`, { notch: n });
    await shot(page, f('1-title'));
    await page.evaluate(() => { const D = KC.debug; D.toRound(3, 'oddeven', 3); D.peekUp(); });
    await sleep(300); await shot(page, f('2-peek-a7')); jl(J, { tag, shot: 'peek', ...(await geom(page)) });
    await page.evaluate(() => { const D = KC.debug, w = D.world; D.toPlay(); const c = w.cards.slice().sort((p, q) => p.y - q.y || q.x - p.x)[0]; D.tap(c); D.adv(0.9); D.sync(); });
    await sleep(300); await shot(page, f('3-point')); jl(J, { tag, shot: 'point', ...(await geom(page)) });
    await page.evaluate(() => { const D = KC.debug, w = D.world; D.adv(1); w.open = []; for (const c of w.cards) if (c.state === 'up') w._close(c); D.adv(0.5); D.solve(); D.until(() => w.phase === 'cheer', 6); D.adv(0.5); D.sync(); });
    await sleep(300); await shot(page, f('4-cheer')); jl(J, { tag, shot: 'cheer', ...(await geom(page)) });
    await page.evaluate(() => { const D = KC.debug, w = D.world; w._startTalk(); });
    await sleep(600); await shot(page, f('5-talk'));
    await page.evaluate(() => { const D = KC.debug, w = D.world; w.skipTalk(); w.level = 3; w._levelDone(); D.adv(2.2); });
    await sleep(1200); await shot(page, f('6-done'));
    await ctx.close(); console.log('notch', tag);
  }
}

(async () => {
  const srv = await serve(), browser = await chromium.launch(); B.setBrowser(browser, srv);
  try {
    if (on('screens')) await screens();
    if (want.includes('dealshots')) await dealshots();
    if (on('topics')) await topics();
    if (on('seasons')) await seasons();
    if (on('deal')) await deal();
    if (on('notch')) await notch();
  } finally { await browser.close(); srv.close(); }
})().catch(e => { console.error(e); process.exit(1); });
