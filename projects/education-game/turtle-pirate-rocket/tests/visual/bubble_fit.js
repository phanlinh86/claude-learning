// Visual QA: every I18N line (both languages, every variant, params filled with long values) put into the real speech bubble on
// each device (notch insets): the bubble must stay inside its reserved box and the text inside the bubble; reports the font size.
//   node tests/visual/bubble_fit.js   → tests/out/visual/bubble_fit.json (+ worst-case screenshots bub-<dev>-<lang>.png)
const C = require('./common');
const { path, fs, OUT, DEVICES, open, until } = C;
(async () => {
  const srv = await C.serve(); const browser = await C.chromium.launch(); const rep = {};
  for (const dn of ['ip', 'il', 'ap', 'al']) for (const lang of ['en', 'vi']) {
    const { ctx, page } = await open(browser, DEVICES[dn]);
    await page.goto(`${srv.url}?mute=1&seed=4&age=4&lang=${lang}&novoice=1`);
    await until(page, () => window.CR && CR.debug && CR.debug.mode === 'title');
    await page.evaluate(() => { CR.debug.startGame(); CR.debug.setSpeed(0.1); });
    const r = await page.evaluate(lang => {
      const I = CR.I18N, out = [], P = { n: 12, a: 12, b: 7, c: 19, sum: 19, child: 'Mai', color: lang === 'vi' ? 'xanh dương' : 'purple', shape: lang === 'vi' ? 'hình chữ nhật' : 'rectangle',
        animal: lang === 'vi' ? 'con chim cánh cụt' : 'penguin', home: lang === 'vi' ? 'dưới biển' : 'in the sea', letter: 'W', thing: lang === 'vi' ? 'con chim cánh cụt' : 'penguin', count: 12, k: 4, left: 3, flight: 3, stars: 128, name: 'Mai' };
      const fill = s => String(s).replace(/\{(\w+)\}/g, (m, k) => (P[k] != null ? P[k] : 'xxxxxx'));
      const lines = new Set();
      for (const k of I.keys(lang)) { if (/^ui\.|^logo/.test(k)) continue; const v = I.raw(lang, k); (Array.isArray(v) ? v : [v]).forEach(s => { if (typeof s === 'string') lines.add(fill(s)); }); }
      const b = document.getElementById('bubble'), t = document.getElementById('bubbleText'), box = CR.UI._bubbleRect;
      for (const s of lines) {
        CR.UI.say(s); b.classList.remove('say');
        const br = b.getBoundingClientRect(), tr = t.getBoundingClientRect(), fsz = parseFloat(t.style.fontSize);
        const over = Math.round(br.bottom - (box.y + box.h)), clipX = Math.round(Math.max(0, tr.right - br.right + 3, br.left + 3 - tr.left)), clipY = Math.round(Math.max(0, tr.bottom - br.bottom + 3, br.top + 3 - tr.top));
        out.push({ s, fs: fsz, h: Math.round(br.height), boxH: Math.round(box.h), over, clipX, clipY });
      }
      return out;
    }, lang);
    const bad = r.filter(x => x.over > 1 || x.clipX > 0 || x.clipY > 0);
    const worst = r.slice().sort((a, b) => a.fs - b.fs)[0];
    await page.evaluate(s => { CR.UI.say(s); }, worst.s); await page.waitForTimeout(400);
    await page.screenshot({ path: path.join(OUT, `bub-${dn}-${lang}.png`) });
    rep[`${dn}-${lang}`] = { n: r.length, minFont: worst.fs, worst: worst.s, bad: bad.slice(0, 20), nBad: bad.length, fontHist: r.reduce((h, x) => { const k = Math.round(x.fs); h[k] = (h[k] || 0) + 1; return h; }, {}) };
    console.log(dn, lang, 'lines', r.length, 'bad', bad.length, 'minFont', worst.fs.toFixed(1), worst.s.slice(0, 60));
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'bubble_fit.json'), JSON.stringify(rep, null, 1));
  await browser.close(); srv.close();
})();
