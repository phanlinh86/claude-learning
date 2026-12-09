// Visual QA probe: round change (clear → enter) — where is the digger while the new mounds pop up? Frames at 1/3 speed +
// digger body vs each mound's clue box per frame.   node tests/visual/enter_probe.js  -> tests/out/visual/<dev>-seq-enter.png
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('../e2e/serve');
const OUT = path.join(__dirname, '..', 'out', 'visual'); fs.mkdirSync(OUT, { recursive: true });
const DEVS = { 'ip-l': [852, 393, [0, 47, 21, 47]], 'ip-p': [393, 852, [47, 0, 34, 0]], 'pad-l': [1180, 820, [24, 0, 20, 0]] };
const sleep = ms => new Promise(r => setTimeout(r, ms));
(async () => {
  const srv = await serve(), browser = await chromium.launch(), res = {};
  for (const [dev, [w, h, ins]] of Object.entries(DEVS)) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.goto(srv.url + '?mute=1&novoice=1&seed=5&age=4&lang=en');
    await page.waitForFunction(() => window.KD && KD.debug && KD.debug.mode === 'title');
    await page.addStyleTag({ content: `:root{--sa-t:${ins[0]}px!important;--sa-r:${ins[1]}px!important;--sa-b:${ins[2]}px!important;--sa-l:${ins[3]}px!important}` });
    await page.evaluate(() => { window.dispatchEvent(new Event('resize')); KD.debug.startGame(); const W = KD.debug.world; W.levels[0] = 'colors'; W.startLevel(0); KD.debug.setSpeed(8); KD.debug.setBot(true, 1); });
    const frames = [], rows = [];
    await page.waitForFunction(() => KD.debug.world.phase === 'cheer', null, { timeout: 60000 });
    await page.evaluate(() => { KD.debug.setBot(false); KD.debug.setSpeed(0.35); });
    for (let i = 0; i < 90; i++) {
      const st = await page.evaluate(() => {
        const W = KD.debug.world, d = W.digger, b = W._diggerBodyBox();
        const ov = (a, c) => Math.max(0, Math.min(a.x + a.w, c.x + c.w) - Math.max(a.x, c.x)) * Math.max(0, Math.min(a.y + a.h, c.y + c.h) - Math.max(a.y, c.y));
        const ms = (W.mounds || []).map(m => { const c = W._clueBox(m), mb = W._moundBox(m); return { id: m.id, st: m.state, pop: +(m.pop || 0).toFixed(2), clue: Math.round(100 * ov(b, c) / (c.w * c.h)), body: Math.round(100 * ov(b, mb) / (mb.w * mb.h)) }; });
        return { t: +W.time.toFixed(2), state: W.state, phase: W.phase, d: d.state, x: Math.round(d.x), ms };
      });
      rows.push(st);
      if (i % 3 === 0) frames.push({ b: await page.screenshot(), cap: `${st.state}/${st.phase} dig ${st.d} x${st.x} ` + st.ms.map(m => `${m.id}:${m.st} pop${m.pop} clue${m.clue}%`).join(' ') });
      if (st.state === 'round' && st.phase === 'dig' && st.d !== 'drive' && i > 10) break;
      await sleep(80);
    }
    res[dev] = rows.filter(r => r.ms.some(m => m.clue > 0 || m.body > 0)).map(r => ({ t: r.t, ph: r.state + '/' + r.phase, d: r.d, x: r.x, hit: r.ms.filter(m => m.clue > 0 || m.body > 0) }));
    const p = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
    const pick = frames.slice(0, 18);
    await p.setContent(`<body style="margin:0;background:#222;font:11px sans-serif;color:#fff"><div id=g style="display:grid;grid-template-columns:repeat(${w > h ? 3 : 6},1fr);gap:3px;width:1600px">${pick.map(f => `<figure style="margin:0"><img src="data:image/png;base64,${f.b.toString('base64')}" style="width:100%"><figcaption>${f.cap}</figcaption></figure>`).join('')}</div></body>`);
    await sleep(300); await (await p.$('#g')).screenshot({ path: path.join(OUT, `${dev}-seq-enter.png`) }); await p.context().close();
    await ctx.close();
  }
  fs.writeFileSync(path.join(OUT, 'enter_probe.json'), JSON.stringify(res, null, 1));
  await browser.close(); srv.close();
})();
