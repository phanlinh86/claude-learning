// QA: parent gate, settings persistence, URL flags, language switch, audio chain. node tests/e2e/qa/qa_settings.js
const L = require('./lib');
const { DEV, sleep, W, tap, touch, center, tapEl, holdEl, until, untilOk, vlog, vlen, VI_RE, BAD_RE } = L;

const AUDIO_SPY = () => {
  window.__audio = { comps: [], gains: 0 };
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const oc = AC.prototype.createDynamicsCompressor;
  AC.prototype.createDynamicsCompressor = function () { const c = oc.call(this); window.__audio.comps.push(c); return c; };
};

async function run(check, infoLog) {
  // ---------- parent gate
  for (const [n, d] of [['iphoneL', DEV.iphoneL], ['ipadP', DEV.ipadP]]) {
    const P = await L.open(d, 'mute=1');
    const closed = () => W(P, () => document.getElementById('scrSettings').classList.contains('hidden'));
    for (let k = 0; k < 6; k++) { await tapEl(P, '#btnParents', 40); await sleep(60); }   // a child mashing the gear
    check('P1', `${n} gate: 6 quick taps on ⚙ do not open settings`, await closed());
    await holdEl(P, '#btnParents', 1500);
    check('P1', `${n} gate: a 1.5 s hold does not open settings`, await closed());
    // hold 2.3 s but slide the finger 80 px away at 1 s → must not open
    const g = await center(P, '#btnParents');
    await touch(P, 'touchStart', [{ x: g.x, y: g.y, id: 1 }]); await sleep(1000);
    await touch(P, 'touchMove', [{ x: g.x - 90, y: g.y + 90, id: 1 }]); await sleep(1300); await touch(P, 'touchEnd'); await sleep(250);
    check('P2', `${n} gate: a hold that slides off the gear does not open`, await closed());
    await holdEl(P, '#btnParents', 2300);
    check('P1', `${n} gate: a 2.3 s hold opens settings`, !(await closed()));
    // settings panel fits the screen (Done reachable)
    const fit = await W(P, () => { const b = document.getElementById('btnSettingsDone').getBoundingClientRect(), p = document.querySelector('.settings-panel'); return { doneVisible: b.bottom <= innerHeight && b.top >= 0, scrollable: p.scrollHeight > p.clientHeight }; });
    if (!fit.doneVisible) {   // scroll the panel by touch drag
      const pc = await center(P, '.settings-panel');
      await touch(P, 'touchStart', [{ x: pc.x, y: pc.y + 100, id: 1 }]);
      for (let i = 1; i <= 10; i++) { await touch(P, 'touchMove', [{ x: pc.x, y: pc.y + 100 - i * 25, id: 1 }]); await sleep(16); }
      await touch(P, 'touchEnd'); await sleep(300);
    }
    const fit2 = await W(P, () => { const b = document.getElementById('btnSettingsDone').getBoundingClientRect(); return b.bottom <= innerHeight + 1 && b.top >= 0; });
    infoLog(`${n}: settings panel`, { fit, afterTouchScroll: fit2 });
    check('P1', `${n}: settings Done button reachable (visible or by a touch scroll)`, fit2, fit);
    await tapEl(P, '#btnSettingsDone'); await sleep(200);
    check('P1', `${n}: Done closes settings back to the title`, await W(P, () => OD.debug.mode === 'title' && document.getElementById('scrSettings').classList.contains('hidden')));
    check('P1', `${n} gate: no console errors`, P.errors.length === 0, P.errors);
    await P.ctx.close();
  }

  // ---------- settings persistence (name with Vietnamese diacritics, sanitising), name used in praise
  {
    const ctx = await L.newCtx(DEV.iphoneP); const page = await ctx.newPage(); const P = await L.attach(ctx, page);
    await page.goto(L.srv.url + '?mute=1&seed=3'); await L.instrument(P);
    await holdEl(P, '#btnParents', 2300);
    await tapEl(P, '#ageChips [data-age="3"]'); await sleep(80);
    await tapEl(P, '#scrSettings [data-lang="vi"]'); await sleep(80);
    await tapEl(P, '#inpName'); await page.keyboard.type('Mầm<b>'); await sleep(100);
    await W(P, () => document.activeElement && document.activeElement.blur());
    await page.fill('#optVolume', '40'); await W(P, () => document.getElementById('optVolume').dispatchEvent(new Event('input')));
    const before = await W(P, () => OD.debug.getState().settings);
    await tapEl(P, '#btnSettingsDone');
    await page.reload(); await L.instrument(P);
    const after = await W(P, () => OD.debug.getState().settings);
    infoLog('persist', { before, after });
    check('P1', 'persist: age 3 / vi / name "Mầm" (tags stripped) / volume 0.4 survive reload', after.age === 3 && after.lang === 'vi' && after.name === 'Mầmb' || (after.age === 3 && after.lang === 'vi' && /^Mầm/.test(after.name) && !/[<>]/.test(after.name) && Math.abs(after.volume - 0.4) < 1e-6), after);
    check('P2', 'persist: title shows the saved age and Vietnamese', await W(P, () => document.documentElement.lang === 'vi' && /3/.test(document.getElementById('titleAge').textContent)), await W(P, () => document.getElementById('titleAge').textContent));
    // the settings sheet re-opened shows the saved values
    await holdEl(P, '#btnParents', 2300);
    const ui = await W(P, () => ({ age: (document.querySelector('#ageChips .chip.on') || {}).textContent, name: document.getElementById('inpName').value, vol: document.getElementById('optVolume').value, vi: document.querySelector('#scrSettings [data-lang="vi"]').classList.contains('on') }));
    check('P2', 'persist: the settings sheet shows the saved values', ui.age === '3' && /^Mầm/.test(ui.name) && ui.vol === '40' && ui.vi, ui);
    await tapEl(P, '#btnSettingsDone');
    // name in voice lines during a quick play (age 3 at speed so praise comes)
    const v0 = await vlen(P);
    await tapEl(P, '#btnPlay');
    await W(P, () => OD.debug.setBot(true, 1));
    await W(P, () => OD.debug.setSpeed(1));
    await untilOk(P, () => OD.debug.voiceLog.some(l => /Mầm/.test(l.text)), null, 60000);
    const lg = await vlog(P, v0);
    infoLog('name lines', lg.filter(x => /Mầm/.test(x.text)).slice(0, 3));
    check('P3', 'persist: the child\'s name is used in Coco\'s lines', lg.some(x => /Mầm/.test(x.text)), lg.slice(0, 8));
    check('P1', 'persist: no voice line with template junk / raw tags', lg.every(x => !BAD_RE.test(x.text) && !/[<>]/.test(x.text)), lg.filter(x => BAD_RE.test(x.text) || /[<>]/.test(x.text)));
    // ?lang=en&age=6 flags not saved
    await page.goto(L.srv.url + '?mute=1&lang=en&age=6'); await L.instrument(P);
    const fl = await W(P, () => ({ lang: document.documentElement.lang, age: OD.debug.getState().settings.age }));
    await tapEl(P, '#btnPlay'); await sleep(500);
    await W(P, () => OD.debug.goTitle());
    const raw = await W(P, () => JSON.parse(localStorage.getItem('od:settings')));
    check('P1', '?lang=en&age=6 applied for the session but not saved', fl.lang === 'en' && raw.lang === 'vi' && raw.age === 3, { fl, raw });
    // language chip on the title with ?lang=en active → saving English is intended (the parent tapped it)
    await tapEl(P, '#scrTitle [data-lang="vi"]'); await sleep(200);
    check('P2', 'title language chip switches the title to Vietnamese even when ?lang=en is in the URL', await W(P, () => document.documentElement.lang === 'vi' && /Nối Chấm Ốc\sĐảo/.test(document.getElementById('logo1').textContent + document.getElementById('logo2').textContent)));
    await tapEl(P, '#scrTitle [data-lang="en"]'); await sleep(200);
    const v1 = await vlen(P);
    await tapEl(P, '#btnPlay');
    await untilOk(P, () => window.__ev.some(e => e.type === 'ask'), null, 15000);
    await sleep(300);
    const lg2 = await vlog(P, v1);
    check('P1', 'language switched on the title → the game speaks English', lg2.length > 0 && lg2.every(x => x.lang === 'en' && !VI_RE.test(x.text)), lg2.slice(0, 4));
    check('P1', 'settings: no console errors', P.errors.length === 0, P.errors);
    await ctx.close();
  }

  // ---------- audio chain (unmuted): compressor + ×1.6 makeup × volume; volume buttons; persistence
  {
    const ctx = await L.newCtx(DEV.ipadL); const page = await ctx.newPage(); const P = await L.attach(ctx, page);
    await page.addInitScript(AUDIO_SPY);
    await page.goto(L.srv.url + '?seed=4&age=4'); await L.instrument(P);
    await tapEl(P, '#btnPlay'); await sleep(800);
    const a = await W(P, () => { const c = window.__audio.comps[0], g = OD.debug.gains, A = OD.debug.audio(); return { n: window.__audio.comps.length, comp: c ? { th: c.threshold.value, knee: c.knee.value, ratio: c.ratio.value, att: +c.attack.value.toFixed(4), rel: +c.release.value.toFixed(3) } : null, g, state: A.ctx && A.ctx.state }; });
    infoLog('audio chain', a);
    check('P1', 'audio: one DynamicsCompressor −18 / knee 12 / ratio 4 / 4 ms / 180 ms', a.n === 1 && a.comp && a.comp.th === -18 && a.comp.knee === 12 && a.comp.ratio === 4 && Math.abs(a.comp.att - 0.004) < 1e-3 && Math.abs(a.comp.rel - 0.18) < 1e-3, a);
    check('P1', 'audio: user gain = 1.6 × volume (makeup)', a.g && Math.abs(a.g.user - 1.6 * a.g.volume) < 0.05 && a.g.master > 0.9, a.g);
    check('P2', 'audio: the AudioContext runs after the Play tap', a.state === 'running', a.state);
    await tapEl(P, '#btnPause'); await sleep(200);
    for (let k = 0; k < 3; k++) { await tapEl(P, '#btnVolDown'); await sleep(120); }
    await sleep(400);
    const g2 = await W(P, () => ({ g: OD.debug.gains, lbl: document.getElementById('volLevel').textContent, s: OD.debug.getState().settings.volume }));
    check('P1', 'audio: 3 × "quieter" → volume 70 %, gain 1.12', Math.abs(g2.s - 0.7) < 1e-6 && /70/.test(g2.lbl) && Math.abs(g2.g.user - 1.12) < 0.05, g2);
    for (let k = 0; k < 12; k++) { await tapEl(P, '#btnVolDown'); await sleep(60); }
    const g0 = await W(P, () => ({ s: OD.debug.getState().settings.volume, lbl: document.getElementById('volLevel').textContent }));
    check('P2', 'audio: volume clamps at 0 % (no negative)', g0.s === 0 && /^0%/.test(g0.lbl), g0);
    for (let k = 0; k < 5; k++) { await tapEl(P, '#btnVolUp'); await sleep(60); }
    await tapEl(P, '#btnResume'); await sleep(200);
    await page.reload(); await L.instrument(P);
    const s3 = await W(P, () => OD.debug.getState().settings.volume);
    check('P1', 'audio: volume (50 %) persists across reload', Math.abs(s3 - 0.5) < 1e-6, s3);
    await tapEl(P, '#btnPlay'); await sleep(600);
    const g3 = await W(P, () => OD.debug.gains);
    check('P1', 'audio: after reload the gain chain uses the saved volume (0.8)', g3 && Math.abs(g3.user - 0.8) < 0.05, g3);
    // background → audio suspended; back → running
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(300);
    const sus = await W(P, () => OD.debug.audio().ctx.state);
    await W(P, () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); });
    await sleep(300);
    const res = await W(P, () => ({ st: OD.debug.audio().ctx.state, mode: OD.debug.mode }));
    check('P2', 'audio: background suspends audio, return resumes it (game stays paused)', sus === 'suspended' && res.st === 'running' && res.mode === 'paused', { sus, res });
    const noisy = P.errors.filter(e => !/AudioContext was not allowed/.test(e));
    check('P1', 'audio: no console errors', noisy.length === 0, P.errors);
    check('P3', 'audio: no console warnings', P.warnings.length === 0, P.warnings.slice(0, 3));
    await ctx.close();
  }
}
module.exports = { run };
if (require.main === module) (async () => {
  await L.up(); const C = L.makeChecker('settings');
  try { await run(C.check, C.info); } catch (e) { console.error(e); C.check('P1', 'settings suite crashed', false, String(e.stack || e)); }
  await L.down();
  require('fs').writeFileSync(require('path').join(L.OUT, 'settings.json'), JSON.stringify(C.results, null, 1));
  process.exit(C.results.some(r => r.pri === 'P1' && r.ok === false) ? 1 : 0);
})();
