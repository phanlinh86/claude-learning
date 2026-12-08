// QA probe 1: boot, title, language switch, parent gate, settings persistence, URL flags, audio chain + volume.
//   node tests/qa/probe_ui.js
const L = require('./lib');
const out = [];
const log = (dev, name, ok, detail) => { out.push({ dev, name, ok, detail }); console.log((ok ? 'ok  ' : 'BAD ') + dev.padEnd(17) + name + (detail ? '  — ' + (typeof detail === 'string' ? detail : JSON.stringify(detail)) : '')); };
const VI = /[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i;

const visibleTexts = page => page.evaluate(() => {
  const res = [];
  const walk = el => {
    if (el.nodeType === 3) { const t = el.textContent.trim(); if (t && el.parentElement && el.parentElement.offsetParent !== null) res.push(t); return; }
    if (el.nodeType !== 1) return;
    const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden') return;
    el.childNodes.forEach(walk);
  };
  walk(document.body);
  return { texts: res, aria: [...document.querySelectorAll('[aria-label]')].filter(e => e.offsetParent !== null).map(e => e.id + '=' + e.getAttribute('aria-label')), title: document.title, htmlLang: document.documentElement.lang };
});

(async () => {
  const srv = await L.serve(); const url = srv.url;
  const browser = await L.launch();
  for (const dev of Object.keys(L.DEVICES)) {
    const S = await L.open(browser, dev);
    const { page, cdp } = S;
    try {
      // ---- boot + title
      await L.boot(page, url + '?mute=1');
      await page.waitForTimeout(500);
      const t = await page.evaluate(() => {
        const ids = ['btnPlay', 'btnParents', 'titleStars'], r = {};
        for (const id of ids) { const b = document.getElementById(id).getBoundingClientRect(); r[id] = { x: b.x, y: b.y, w: b.width, h: b.height, inside: b.x >= 0 && b.y >= 0 && b.right <= innerWidth && b.bottom <= innerHeight }; }
        const chips = [...document.querySelectorAll('.title-top .chip')].map(c => { const b = c.getBoundingClientRect(); return { t: c.textContent, h: b.height, w: b.width }; });
        return { r, chips, loadingHidden: document.getElementById('loading').classList.contains('hidden'), mode: CR.debug.mode };
      });
      const small = Object.entries(t.r).filter(([k, v]) => k !== 'titleStars' && (v.w < 44 || v.h < 44)).map(([k]) => k).concat(t.chips.filter(c => c.h < 44).map(c => 'chip ' + c.t + ' h=' + Math.round(c.h)));
      log(dev, 'boot_title', t.mode === 'title' && t.loadingHidden && Object.values(t.r).every(v => v.inside), t);
      log(dev, 'title_touch_targets>=44px', small.length === 0, small);

      if (dev === 'iphone-portrait' || dev === 'ipad-landscape') {
        // ---- language switch EN → VI → EN (real touch on the chip)
        await page.evaluate(() => { localStorage.clear(); });
        await L.boot(page, url + '?mute=1');
        await L.tapEl(cdp, page, '.title-top .chip[data-lang="en"]');
        await page.waitForTimeout(200);
        const en = await visibleTexts(page);
        await L.tapEl(cdp, page, '.title-top .chip[data-lang="vi"]');
        await page.waitForTimeout(300);
        const vi = await visibleTexts(page);
        const same = vi.texts.filter(x => en.texts.includes(x) && /[a-z]{3,}/i.test(x) && !/^(English|Tiếng Việt)$/.test(x));
        log(dev, 'lang_switch_title', same.length === 0 && vi.texts.some(x => VI.test(x)) && vi.htmlLang === 'vi', { same, vi: vi.texts, title: vi.title });
        const ariaSame = vi.aria.filter(a => en.aria.includes(a));
        log(dev, 'lang_switch_aria_labels', ariaSame.length === 0, ariaSame);
        // settings / pause / done screens in VI
        const scr = await page.evaluate(() => {
          const r = {};
          for (const id of ['scrSettings', 'scrPause', 'scrDone', 'scrTalk']) r[id] = [...document.querySelectorAll('#' + id + ' [data-i18n]')].map(e => e.textContent);
          r.placeholder = document.getElementById('inpName').placeholder; r.voiceInfo = document.getElementById('voiceInfo').textContent;
          return r;
        });
        const enWords = Object.values(scr).flat().filter(x => /^(Settings|Age|Language|Child's name|Volume|Sound effects|Music|Bobo’s voice|Answer by talking|Done|Paused|Resume|Home|Play again)$/.test(x));
        log(dev, 'lang_switch_screens_vi', enWords.length === 0, { enWords, scr });
        // start a game in VI: the voice log is Vietnamese
        await page.evaluate(() => CR.debug.startGame());
        await L.waitReady(page);
        const vl = await page.evaluate(() => CR.debug.voiceLog.slice(-4).map(x => x.lang + '|' + x.text));
        log(dev, 'lang_vi_ingame_voice', vl.length > 0 && vl.every(x => x.startsWith('vi|')) && vl.some(x => VI.test(x)), vl);
        const pauseAria = await page.evaluate(() => document.getElementById('btnPause').getAttribute('aria-label'));
        log(dev, 'lang_vi_pause_aria', pauseAria !== 'Pause', pauseAria);
        await page.evaluate(() => CR.debug.goTitle());
        await L.tapEl(cdp, page, '.title-top .chip[data-lang="en"]');
        const back = await visibleTexts(page);
        log(dev, 'lang_switch_back_en', back.texts.join('|') === en.texts.join('|'), back.texts.filter(x => !en.texts.includes(x)));

        // ---- parent gate
        const gear = await L.elCenter(page, '#btnParents');
        await L.tap(cdp, page, gear, 90);
        await page.waitForTimeout(400);
        const openShort = await page.evaluate(() => !document.getElementById('scrSettings').classList.contains('hidden'));
        await L.hold(cdp, page, gear, 1200);
        await page.waitForTimeout(300);
        const open12 = await page.evaluate(() => !document.getElementById('scrSettings').classList.contains('hidden'));
        // two taps in a row (a toddler hammering) — not a hold
        for (let i = 0; i < 6; i++) await L.tap(cdp, page, gear, 120);
        await page.waitForTimeout(300);
        const openHammer = await page.evaluate(() => !document.getElementById('scrSettings').classList.contains('hidden'));
        // a hold that slides off the gear
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: gear.x, y: gear.y, id: 1 }] });
        await page.waitForTimeout(500);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: gear.x - 120, y: gear.y + 160, id: 1 }] });
        await page.waitForTimeout(1900);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        await page.waitForTimeout(300);
        const openSlide = await page.evaluate(() => !document.getElementById('scrSettings').classList.contains('hidden'));
        await L.hold(cdp, page, gear, 2200);
        await page.waitForTimeout(300);
        const openLong = await page.evaluate(() => !document.getElementById('scrSettings').classList.contains('hidden'));
        log(dev, 'parent_gate', !openShort && !open12 && !openHammer && openLong, { openShort, open12, openHammer, openSlide, openLong });
        if (openSlide) log(dev, 'parent_gate_slide_off', false, 'a hold that slid 200 px off the gear still opened settings');

        // ---- settings persistence (real touches; name typed; volume slider)
        await L.tapEl(cdp, page, '#ageChips .chip[data-age="6"]');
        await L.tapEl(cdp, page, '#scrSettings .chip[data-lang="vi"]');
        await page.locator('#inpName').fill('Mầm <b>x</b>');
        await page.evaluate(() => { const v = document.getElementById('optVolume'); v.value = 40; v.dispatchEvent(new Event('input', { bubbles: true })); v.dispatchEvent(new Event('change', { bubbles: true })); });
        await L.tapEl(cdp, page, '#btnSettingsDone');
        await page.waitForTimeout(200);
        const titleInfo = await page.evaluate(() => document.getElementById('titleAge').textContent);
        await L.boot(page, url + '?mute=1');
        const s1 = await page.evaluate(() => ({ s: CR.debug.getState().settings, raw: localStorage.getItem('cr:settings'), htmlLang: document.documentElement.lang, age: document.getElementById('titleAge').textContent, vol: CR.debug.audio().getOptions ? CR.debug.audio().getOptions() : null }));
        log(dev, 'settings_persist', s1.s.age === 6 && s1.s.lang === 'vi' && s1.s.name === 'Mầm' && Math.abs(s1.s.volume - 0.4) < 1e-6 && s1.htmlLang === 'vi', { titleInfo, s1 });
        // URL flags never saved: play with ?lang=en&age=3, change the volume in the pause menu, reload without flags
        await L.boot(page, url + '?mute=1&lang=en&age=3&speed=2');
        const flagged = await page.evaluate(() => ({ lang: document.documentElement.lang, age: document.getElementById('titleAge').textContent }));
        await page.evaluate(() => CR.debug.startGame());
        await L.waitReady(page);
        const playedAge = await page.evaluate(() => CR.debug.world.age);
        await L.tapEl(cdp, page, '#btnPause');
        await page.waitForTimeout(300);
        await L.tapEl(cdp, page, '#btnVolUp');
        await page.waitForTimeout(200);
        const raw2 = await page.evaluate(() => JSON.parse(localStorage.getItem('cr:settings')));
        await L.boot(page, url + '?mute=1');
        const s2 = await page.evaluate(() => CR.debug.getState().settings);
        log(dev, 'url_flags_never_saved', raw2.lang === 'vi' && raw2.age === 6 && s2.lang === 'vi' && s2.age === 6 && flagged.lang === 'en' && playedAge === 3 && Math.abs(s2.volume - 0.5) < 1e-6, { flagged, playedAge, raw2, s2 });
        const keys = await page.evaluate(() => Object.keys(localStorage));
        log(dev, 'storage_prefix_bj', keys.every(k => k.startsWith('cr:')), keys);

        // ---- audio chain + volume
        const au = await page.evaluate(async () => {
          const A = CR.debug.audio(); A.unlock && A.unlock();
          await new Promise(r => setTimeout(r, 300));
          const c = A.comp;
          return { comp: c && { thr: c.threshold.value, knee: c.knee.value, ratio: c.ratio.value, att: +c.attack.value.toFixed(4), rel: +c.release.value.toFixed(3) },
            user: A.user && +A.user.gain.value.toFixed(3), volume: A.volume, master: A.master && A.master.gain.value, muted: A.muted, ctx: A.ctx && A.ctx.state };
        });
        const okc = au.comp && au.comp.thr === -18 && au.comp.knee === 12 && au.comp.ratio === 4 && Math.abs(au.comp.att - 0.004) < 1e-3 && Math.abs(au.comp.rel - 0.18) < 1e-3 && Math.abs(au.volume - 0.5) < 1e-6;
        log(dev, 'audio_chain_volume', okc && Math.abs(au.user - 0.8) < 0.05, au);
      }
    } catch (e) {
      log(dev, 'EXCEPTION', false, e.message.split('\n')[0]);
    }
    log(dev, 'console_errors', S.errors.length === 0, S.errors.slice(0, 5));
    await S.ctx.close();
  }
  await browser.close(); srv.close();
  require('fs').writeFileSync(__dirname + '/../out/qa/out_ui.json', JSON.stringify(out, null, 1));
})();
