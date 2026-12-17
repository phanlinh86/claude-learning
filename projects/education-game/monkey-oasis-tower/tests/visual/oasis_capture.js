// Visual QA capture for Mimo's Oasis Tower (palm seesaw): every screen × device × language, every seesaw phase, the
// 4 chapters (morning/noon/sunset/night), wrong bonk, super hop / munch / baby camel finale, Talk, pause, settings, done;
// plus ask frames per age (3, 4, 5, 7) per chapter.
//   VQA_OUT=/scratch VQA_DPR=1 node tests/visual/oasis_capture.js [screens] [ages]
const path = require('path'), fs = require('fs');
const V = require('./ot_lib');
const { mk, sleep, jl, open, shot, settle, geom, domRects } = V;
const OUT = process.env.VQA_OUT || path.join(__dirname, 'out');
const DPR = +(process.env.VQA_DPR || 1);
const want = process.argv.slice(2), on = s => !want.length || want.includes(s);
const DEVS = (process.env.VQA_DEVS || 'iphoneP,iphoneL,ipadP,ipadL').split(',');
const LANGS = (process.env.VQA_LANGS || 'en,vi').split(',');
const MOODS = ['morning', 'noon', 'sunset', 'night'];

const seeGeom = page => page.evaluate(() => {
  const D = OT.debug, w = D.world, L = w.layout;
  const sp = w.seesawPose(1), pp = w.palmPose(1), id = w.seesaw && w.seesaw.pieceId, p = id ? w.pieceById(id) : null;
  return { seesawL: L.seesaw, palmL: L.palm, pose: sp && { x: sp.x, y: sp.y, rot: sp.rot, len: sp.len, coco: sp.coco, crown: sp.crown, phase: sp.phase }, palm: pp,
    piece: p && { x: p.x, y: p.y, rot: p.rot, bw: p.bw, bh: p.bh, see: p.see && p.see.phase } };
});

async function screens() {
  const dir = mk(path.join(OUT, 'screens')), J = path.join(dir, 'screens.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  for (const dev of DEVS) for (const lang of LANGS) {
    const tag = `${dev}-${lang}`, f = n => path.join(dir, `${tag}-${n}.png`);
    const { ctx, page } = await open(dev, `age=4&lang=${lang}`, { dpr: DPR });
    const R = async (name, keepFx = true) => { await settle(page, keepFx); await shot(page, f(name)); jl(J, { tag, screen: name, g: await geom(page), see: await seeGeom(page) }); };
    await sleep(500); await shot(page, f('01-title'));
    jl(J, { tag, screen: 'title', ...(await domRects(page, ['.logo', '#logo1', '#logo2', '#tagline', '#btnPlay', '.title-info', '#btnParents'])) });
    const gb = await page.locator('#btnParents').boundingBox();
    await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await page.mouse.down(); await sleep(1000);
    await shot(page, f('02a-gear-holding')); await sleep(1300); await page.mouse.up();
    const opened = await page.evaluate(() => !document.getElementById('scrSettings').classList.contains('hidden'));
    await sleep(450); await shot(page, f('02-settings'));
    jl(J, { tag, screen: 'settings', gateOpened: opened, ...(await page.evaluate(() => { const p = document.querySelector('.settings-panel'), r = p.getBoundingClientRect();
      const clipped = [...p.querySelectorAll('label, .toggle span, button, h2, p, span')].map(e => ({ t: e.textContent.trim().slice(0, 30), sw: e.scrollWidth, cw: e.clientWidth })).filter(e => e.cw && e.sw > e.cw + 1);
      return { panel: [r.top, r.bottom, r.left, r.right, innerWidth, innerHeight].map(Math.round), scroll: p.scrollHeight - p.clientHeight, clipped }; })) });
    await page.evaluate(() => OT.UI.only('scrTitle'));
    await page.evaluate(() => { const D = OT.debug; D.startGame(); D.freeze(); D.tod(0); D.adv(0.9); });
    await sleep(400); await shot(page, f('03-banner'));
    // chapters mid-ask
    for (let lv = 3; lv >= 0; lv--) {
      await page.evaluate(lv => OT.debug.toAsk(lv, 'colors', 2, 1), lv);
      await R(`04-ask-L${lv}-${MOODS[lv]}`, false);
    }
    // seesaw send (morning, colors)
    await page.evaluate(() => { const D = OT.debug, w = D.world, p = D.rightP(); w.pointerDown(p.x, p.y); D.adv(1 / 30); w.pointerUp(p.x, p.y); D.adv(0.15); });
    await R('05a-hop');
    await page.evaluate(() => { const D = OT.debug, w = D.world; D.until(() => w.seesaw.coco && w.seesaw.coco.state === 'fall', 2); D.adv(0.15); });
    await R('05b-pad-coconut-falling');
    await page.evaluate(() => { const D = OT.debug, w = D.world; const id = w.seesaw.pieceId, p = w.pieceById(id); D.until(() => p.see && p.see.phase === 'ride', 2); D.adv(0.05); });
    await R('05c-launch');
    await page.evaluate(() => { const D = OT.debug, w = D.world; D.adv(0.28); });
    await R('05d-in-flight');
    await page.evaluate(() => { const D = OT.debug, w = D.world, n0 = w.tower.blocks.length; D.until(() => w.tower.blocks.length > n0, 3); D.adv(0.04); });
    await R('05e-landing');
    await page.evaluate(() => { const D = OT.debug; D.adv(0.35); });
    await R('05f-coconut-roll');
    // wrong block → bonk
    await page.evaluate(() => { const D = OT.debug, w = D.world; D.restAll(); D.adv(0.3); const p = D.wrongP(); w.pointerDown(p.x, p.y); D.adv(1 / 30); w.pointerUp(p.x, p.y); D.until(() => w.phase === 'bounce', 4); D.adv(0.08); });
    await R('06-wrong-bonk');
    await page.evaluate(() => { const D = OT.debug; D.restAll(); D.adv(0.6); });
    await page.evaluate(() => { OT.debug.render().fx = []; });
    await page.click('#btnPause'); await sleep(450); await shot(page, f('07-pause'));
    jl(J, { tag, screen: 'pause', ...(await domRects(page, ['#scrPause .panel', '#btnResume', '#btnVolDown', '#btnVolUp', '#btnHome', '#volLevel'])) });
    await page.click('#btnResume'); await sleep(200);
    // done: super hop, munch, camel
    await page.evaluate(() => { const D = OT.debug, w = D.world; D.thaw(); D.freeze(); D.finishTower(); D.until(() => w._done && w._done.hop, 6); D.adv(0.18); });
    await R('08-super-hop');
    await page.evaluate(() => { const D = OT.debug, w = D.world; D.until(() => w._done && w._done.munch, 4); D.adv(0.2); });
    await R('09-munch');
    await page.evaluate(() => { const D = OT.debug, w = D.world; D.until(() => w._done && w._done.spr, 4); D.adv(0.6); });
    await R('10-finale-camel');
    await page.evaluate(() => { const D = OT.debug, w = D.world; D.until(() => w.state !== 'round', 6); if (w.state !== 'talk') { w.state = 'round'; w._startTalk(); } });
    await sleep(900); await shot(page, f('11-talk'));
    jl(J, { tag, screen: 'talk', ...(await page.evaluate(() => { const p = document.querySelector('.talk-panel'), r = p.getBoundingClientRect();
      const ch = [...document.querySelectorAll('#talkChoices button')].map(b => { const q = b.getBoundingClientRect(); return [Math.round(q.width), Math.round(q.height), b.scrollWidth > b.clientWidth + 1, b.textContent.trim()]; });
      return { panel: [r.top, r.bottom, r.left, r.right, innerWidth, innerHeight].map(Math.round), overflow: p.scrollHeight - p.clientHeight, choices: ch, q: document.getElementById('talkQ').textContent, title: document.getElementById('talkTitle').textContent }; })) });
    await page.evaluate(() => { const D = OT.debug, w = D.world; w.talkAnswer(w.talk.answerId); D.until(() => w.state === 'levelDone', 6); D.adv(0.6); });
    await sleep(500); await shot(page, f('12-chapter-stars'));
    await page.evaluate(() => { const D = OT.debug, w = D.world; w.level = w.levels.length - 1; w._levelDone(); D.until(() => w.state === 'sessionDone', 5); D.thaw(); });
    await sleep(2400); await shot(page, f('13-session-done'));
    jl(J, { tag, screen: 'done', ...(await domRects(page, ['#scrDone .done-panel', '#doneTitle', '#doneStars', '#btnAgain', '#btnDoneHome'])) });
    await ctx.close(); console.log('screens', tag);
  }
}

async function ages() {
  const dir = mk(path.join(OUT, 'ages')), J = path.join(dir, 'ages.jsonl'); try { fs.unlinkSync(J); } catch (e) {}
  for (const dev of DEVS) for (const lang of LANGS) for (const age of [3, 5, 7]) {
    const { ctx, page } = await open(dev, `age=${age}&lang=${lang}`, { dpr: DPR, seed: 11 });
    for (let lv = 0; lv < 4; lv++) {
      const ok = await page.evaluate(lv => OT.debug.toAsk(lv, null, 2, 1), lv);
      await settle(page); const tag = `${dev}-${lang}-a${age}-L${lv}`;
      await shot(page, path.join(dir, tag + '.png')); jl(J, { tag, ok, g: await geom(page), see: await seeGeom(page) });
    }
    await ctx.close(); console.log('ages', dev, lang, age);
  }
}

(async () => {
  await V.start();
  try { if (on('screens')) await screens(); if (on('ages')) await ages(); }
  catch (e) { console.error(e); process.exitCode = 1; }
  finally { await V.stop(); }
})();
