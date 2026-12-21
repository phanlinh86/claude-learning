// Visual QA for Tilly's Firefly Tower environment art (castle floors cellar / banquet / clock / belfry). Renders into docs/art/ (JPEG-compressed PNG-named files are
// avoided: composed scenes are PNG at deviceScaleFactor 1; anything that would exceed 400 KB is written as JPEG):
//   env_<zone>.png     sky → far → haze at y 140 (offset 300 px, wrapped) → ground, plus stand-ins:
//                      white-rimmed bubbles with glowing gold/mint/rose firefly dots, orange pumpkins (outline #7a3a10)
//                      at (300, 300) / (650, 455) / (860, 140), a chocolate-brown otter circle r 40 at (480, 446) with a
//                      cream face and red cape on a silver tray, a copper cauldron on the floor, HUD pills (palette hud)
//   env_seams.png      haze tiled 3x per zone with the seams marked (magenta ticks), plus a 3x zoom at one seam
//   env_particles.png  every particle at 4x and 1x on a light and a dark background
//   env_portrait.png   the 4 zones as a 560x1200 portrait frame: scene bottom-anchored, skyTop filling above
// Prints the average sky colour and top-row colour per zone (for palette.json "sky"/"skyTop").
// Usage: node sheet.js [assetsDir] [docsArtDir]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = process.argv[2] || path.join(__dirname, '../../game/assets/default');
const OUT = process.argv[3] || path.join(__dirname, '../../docs/art');
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'tft-env-'));
fs.mkdirSync(OUT, { recursive: true });
// old sheets from the forks
for (const old of ['dawn', 'noon', 'sunset', 'night', 'spring', 'summer', 'autumn', 'winter']) { const p = path.join(OUT, `env_${old}.png`); if (fs.existsSync(p)) fs.unlinkSync(p); }
const zones = ['cellar', 'banquet', 'clock', 'belfry'];
const PALJ = JSON.parse(fs.readFileSync(path.join(A, 'zones/palette.json'), 'utf8'));
const abs = (x, y, w, h, css) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`;
function bubble(x, y, cup) {
  return abs(x - 12, y - 10, 24, 22, `border-radius:50% 50% 40% 40%;background:${cup};border:2px solid #0003;box-sizing:border-box`) +
    abs(x - 31, y - 31, 62, 62, 'border-radius:50%;border:1px solid rgba(91,106,160,.35);box-sizing:border-box') +
    abs(x - 22, y - 22, 44, 44, `border-radius:50%;background:radial-gradient(circle,${cup}aa,${cup}00 70%)`) + abs(x - 30, y - 30, 60, 60, 'border-radius:50%;background:rgba(255,255,255,.07);border:3px solid rgba(255,255,255,.9);box-shadow:inset 0 0 0 2px rgba(255,190,230,.45);box-sizing:border-box') +
    abs(x - 20, y - 22, 16, 10, 'border-radius:50%;background:rgba(255,255,255,.75);transform:rotate(-35deg)');
}
function stand(z) {
  let h = '';
  // iridescent bubbles with glowing gold / mint / rose fireflies (play band and above)
  h += bubble(200, 430, '#ffd84a') + bubble(330, 380, '#6ef0b0') + bubble(640, 200, '#ff8fc8') + bubble(780, 380, '#ffd84a') + bubble(120, 260, '#6ef0b0') + bubble(560, 300, '#ff8fc8');
  // orange sleepy pumpkins (drawn 50 px, outline #7a3a10, soft halo) at (300, 300), low at (650, 455), high at (860, 140)
  const pk = (x, y) => abs(x - 31, y - 31, 62, 62, 'border-radius:50%;background:radial-gradient(circle,rgba(255,240,200,.35) 55%,rgba(255,240,200,0) 72%)') +
    abs(x - 25, y - 22, 50, 46, 'border-radius:48% 48% 45% 45%;background:radial-gradient(circle at 40% 35%,#ffb25a 0 30%,#f08a2c 60%,#d36a1a);border:3px solid #7a3a10;box-sizing:border-box') +
    abs(x - 3, y - 30, 6, 10, 'background:#4a8a3a;border-radius:3px;border:1.5px solid #234a1a;box-sizing:border-box');
  h += pk(300, 300) + pk(650, 455) + pk(860, 140);
  // copper cauldron on the floor with lilac brew, tinted
  h += abs(380 - 44, 492 - 30, 88, 32, `border-radius:10px 10px 40px 40px;background:${PALJ[z].tint};border:3px solid #5e3018;box-sizing:border-box`) + abs(380 - 38, 492 - 34, 76, 12, 'border-radius:50%;background:#a98ad8;border:2px solid #5e3018;box-sizing:border-box');
  // otter stand-in: chocolate-brown circle r 40 at (480, 446), dark outline, cream face, red cape, silver tray
  h += abs(480 - 52, 446 - 30, 40, 56, 'border-radius:50% 10% 40% 50%;background:#d8435a;border:3px solid #7a1f2e;box-sizing:border-box');
  h += abs(480 - 40, 446 - 40, 80, 80, 'border-radius:50%;background:#8a5636;border:3px solid #4a2a18;box-sizing:border-box');
  h += abs(490, 420, 30, 32, 'border-radius:50%;background:#f6e2c4;border:2px solid #4a2a18;box-sizing:border-box');
  h += abs(503, 430, 6, 6, 'border-radius:50%;background:#2a160c');
  h += abs(480 - 48, 482, 96, 9, 'border-radius:6px;background:#c9d3e0;border:2px solid #6f7c90;box-sizing:border-box');
  // HUD pills
  const hud = PALJ[z].hud;
  h += abs(14, 12, 120, 40, `border-radius:20px;background:${hud}d9`) + [0, 1, 2].map(i => abs(26 + i * 34, 20, 26, 24, 'background:#ff4f6d;border:2px solid #fff;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;box-sizing:border-box')).join('');
  h += `<div style="position:absolute;left:400px;top:12px;width:160px;height:40px;border-radius:20px;background:${hud}d9;text-align:center;font:900 28px/40px Arial;color:#fff">1250 ×3</div>`;
  h += `<div style="position:absolute;left:330px;top:150px;width:300px;height:56px;border-radius:28px;background:${PALJ[z].banner};text-align:center;font:900 30px/56px Arial;color:#fff;opacity:.9">${z.toUpperCase()}</div>`;
  h += abs(0, 250, 4, 230, 'background:#f0f8') + abs(956, 250, 4, 230, 'background:#f0f8'); // play band marker
  return h;
}
function layers(z, hazeOff = 300, extraHaze = 0) {
  const d = `file://${A}/zones/${z}`;
  const img = (n, x = 0, y = 0, w = 960, h = 540, css = '') => `<img src="${d}/${n}.svg" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}">`;
  let h = img('sky') + img('far');
  for (let k = 0; k <= extraHaze; k++) { const y = 140 - 230 * k, op = k ? 0.6 : 1; h += img('haze', hazeOff - 960, y, 960, 220, `opacity:${op}`) + img('haze', hazeOff, y, 960, 220, `opacity:${op}`); }
  return h + img('ground');
}
const scene = z => `<div style="position:relative;width:960px;height:540px;overflow:hidden">${layers(z)}${stand(z)}</div>`;
function seams(z) {
  const d = `file://${A}/zones/${z}/haze.svg`, bg = '#20223a';
  const row = `<div style="position:relative;width:2880px;height:220px;background:#333">` + [0, 1, 2].map(i => `<div style="position:absolute;left:${i * 960}px;top:0;width:960px;height:220px;background:${bg}"></div><img src="${d}" style="position:absolute;left:${i * 960}px;top:0;width:960px;height:220px">`).join('') +
    [960, 1920].map(x => abs(x - 2, 0, 4, 14, 'background:#f0f') + abs(x - 2, 206, 4, 14, 'background:#f0f')).join('') + '</div>';
  const zoom = `<div style="position:relative;width:600px;height:660px;overflow:hidden"><div style="position:absolute;left:0;top:0;width:200px;height:220px;transform:scale(3);transform-origin:0 0;background:${bg.replace('0 -140px', '-860px -140px')}">` +
    `<img src="${d}" style="position:absolute;left:-860px;top:0;width:960px;height:220px"><img src="${d}" style="position:absolute;left:100px;top:0;width:960px;height:220px"></div>` + abs(298, 0, 4, 14, 'background:#f0f') + '</div>';
  return `<div style="display:flex;gap:8px;align-items:flex-start"><div style="transform:scale(0.5);transform-origin:0 0;width:1440px;height:110px">${row}</div>${'' /* keep layout */}</div>` +
    `<div style="font:700 14px Arial;margin:2px 0">${z} (3 tiles, seams at magenta)</div>`;
}
function portrait(z) {
  const VW = 560, VH = 1200, SX = (VW - 960) / 2, SY = VH - 540;
  return `<div style="position:relative;flex:0 0 auto;width:${VW}px;height:${VH}px;overflow:hidden;background:${PALJ[z].skyTop}">` +
    `<div style="position:absolute;left:${SX}px;top:${SY}px;width:960px;height:540px">${layers(z, 300, 2)}${stand(z)}</div>` +
    `<div style="position:absolute;left:8px;top:8px;font:700 18px Arial;color:#fff;-webkit-text-stroke:.6px #000">${z} portrait</div></div>`;
}
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage({ deviceScaleFactor: 1 });
  const go = async (body, file, vp) => {
    fs.writeFileSync(TMP + '/t.html', `<html><head><meta charset="utf-8"></head><body style="margin:0;background:#fff">${body}</body></html>`);
    await pg.setViewportSize(vp); await pg.goto('file://' + TMP + '/t.html'); await pg.waitForTimeout(500);
    await pg.screenshot({ path: file });
    if (fs.statSync(file).size > 400 * 1024) { // re-encode as JPEG (still named .png? no: keep the PNG name but JPEG data is confusing) → write JPEG bytes
      const buf = await pg.screenshot({ type: 'jpeg', quality: 82 }); fs.writeFileSync(file, buf);
      if (buf.length > 400 * 1024) { const b2 = await pg.screenshot({ type: 'jpeg', quality: 65 }); fs.writeFileSync(file, b2); }
    }
    console.log(path.basename(file), (fs.statSync(file).size / 1024).toFixed(0) + ' KB');
  };
  for (const z of zones) await go(scene(z), path.join(OUT, `env_${z}.png`), { width: 960, height: 540 });
  // seams: each zone's haze tiled 3x (half scale) over its sky band + one 3x zoom at a seam
  const zooms = zones.map(z => { const d = `file://${A}/zones/${z}/haze.svg`; const bg = '#20223a';
    return `<div style="position:relative;width:600px;height:330px;overflow:hidden;display:inline-block;margin-right:6px"><div style="position:absolute;left:0;top:0;width:200px;height:220px;transform:scale(3,1.5);transform-origin:0 0;background:${bg}"><img src="${d}" style="position:absolute;left:-860px;top:0;width:960px;height:220px"><img src="${d}" style="position:absolute;left:100px;top:0;width:960px;height:220px"></div>${abs(298, 0, 4, 14, 'background:#f0f')}${abs(298, 316, 4, 14, 'background:#f0f')}</div>`; }).join('');
  await go(`<div style="padding:8px">${zones.map(seams).join('')}<div style="font:700 14px Arial">3x zoom at the seam (cellar, banquet, clock, belfry)</div><div style="white-space:nowrap">${zooms}</div></div>`, path.join(OUT, 'env_seams.png'), { width: 2440, height: 4 * 132 + 380 });
  const pl = ['sparkle', 'twinkle', 'dust', 'droplet', 'mote', 'shoot', 'spark', 'star', 'crumb', 'flake', 'leaf', 'fluff', 'bird', 'drip'];
  const row = bg => `<div style="display:flex;gap:12px;align-items:center;background:${bg};padding:10px">` + pl.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="file://${A}/particles/${p}.svg" style="width:128px;height:128px;outline:1px dashed rgba(128,128,128,.4)"><img src="file://${A}/particles/${p}.svg" style="width:32px;height:32px"></div>`).join('') + '</div>';
  await go(`<div style="background:#fff;padding:10px">${row('#d8d4f0')}${row('#1d2558')}</div>`, path.join(OUT, 'env_particles.png'), { width: 2000, height: 420 });
  await go(`<div style="display:flex;gap:10px;padding:10px;width:2290px;background:#fff;transform:scale(0.5);transform-origin:0 0">${zones.map(portrait).join('')}</div>`, path.join(OUT, 'env_portrait.png'), { width: 1150, height: 615 });
  // average sky colour and top-row colour (svg as data: URL so the canvas is not tainted)
  for (const z of zones) {
    const src = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, `zones/${z}/sky.svg`)).toString('base64');
    const res = await pg.evaluate(s => new Promise(ok => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 960; c.height = 540; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const avg = (y0, y1) => { const d = x.getImageData(0, y0, 960, y1 - y0).data, t = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) t[k] += d[i + k]; return '#' + t.map(v => Math.round(v / (d.length / 4)).toString(16).padStart(2, '0')).join(''); }; ok([avg(0, 540), avg(0, 2), avg(250, 480)]); }; im.src = s; }), src);
    console.log('sky', z, 'avg', res[0], 'top', res[1], 'playband', res[2]);
  }
  // numeric checks: haze seam (column 959 → column 0 vs. the average neighbour step), ground top edge, sky opacity
  const enc = rel => 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, rel)).toString('base64');
  for (const z of zones) {
    const res = await pg.evaluate(([hz, gr, sk]) => new Promise(ok => {
      const load = s => new Promise(r => { const im = new Image(); im.onload = () => r(im); im.src = s; });
      Promise.all([load(hz), load(gr), load(sk)]).then(([h, g, k]) => {
        const c = document.createElement('canvas'); c.width = 960; c.height = 540; const x = c.getContext('2d');
        x.drawImage(h, 0, 0, 960, 220);
        const col = i => x.getImageData(i, 0, 1, 220).data;
        const diff = (a, b) => { let t = 0; for (let i = 0; i < a.length; i++) t += Math.abs(a[i] - b[i]); return t / a.length; };
        const seam = diff(col(959), col(0)); let inner = 0; for (let i = 100; i < 900; i += 100) inner += diff(col(i), col(i + 1)); inner /= 8;
        x.clearRect(0, 0, 960, 540); x.drawImage(g, 0, 0);
        const alphaRow = y => { const d = x.getImageData(0, y, 960, 1).data; let t = 0; for (let i = 3; i < d.length; i += 4) t += d[i]; return t / 960; };
        const edge = { a486: alphaRow(486), a488: alphaRow(488), a490: alphaRow(490), a539: alphaRow(539) };
        x.clearRect(0, 0, 960, 540); x.drawImage(k, 0, 0);
        const d = x.getImageData(0, 0, 960, 540).data; let minA = 255; for (let i = 3; i < d.length; i += 4) minA = Math.min(minA, d[i]);
        ok({ seam: +seam.toFixed(2), inner: +inner.toFixed(2), edge, skyMinAlpha: minA });
      });
    }), [enc(`zones/${z}/haze.svg`), enc(`zones/${z}/ground.svg`), enc(`zones/${z}/sky.svg`)]);
    console.log('check', z, JSON.stringify(res), res.seam <= Math.max(1, res.inner * 2) ? 'SEAM OK' : 'SEAM BAD', res.edge.a486 === 0 && res.edge.a490 === 255 ? 'EDGE OK' : 'EDGE BAD', res.skyMinAlpha === 255 ? 'OPAQUE' : 'SKY NOT OPAQUE');
  }
  await br.close(); console.log('rendered', OUT);
})();
