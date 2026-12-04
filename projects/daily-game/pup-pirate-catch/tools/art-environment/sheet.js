// Visual QA for Rivet's Treasure Catch environment art.
// Renders into docs/art/:
//   env_<zone>.png    each level composed in draw order (sky → islands → clouds at y 40, offset 300 px →
//                     placeholder ship at waterline 318 → waves at y 300, offset 170 px → ground) with stand-ins:
//                     Rivet (cream/teal + red bandana) + basket at (480,430), coins (silver/copper/sea-green/gold)
//                     and a brown coconut in the play band, an X on the sand, HUD pills in the palette colour
//   env_seams.png     clouds + waves: two tiles side by side, zoomed x3 at the seam, per level
//   env_particles.png every particle at 4x and 1x on light, mid and dark backgrounds
// Also prints the mean sky colour per level (for palette.json "sky").
// Usage: node sheet.js [assetsDir] [docsArtDir]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'rtc-env-'));
fs.mkdirSync(OUT, { recursive: true });
const zones = ['sunny', 'rain', 'wind', 'snow'];
const PALJ = JSON.parse(fs.readFileSync(path.join(A, 'zones/palette.json'), 'utf8'));
const abs = (x, y, w, h, css) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`;
const coin = (x, y, d, fill, rim) => abs(x - d / 2, y - d / 2, d, d, `border-radius:50%;background:radial-gradient(circle at 38% 35%,#fff8 0 12%,${fill} 14%);border:3px solid ${rim};box-sizing:border-box`);
function scene(z) {
  const d = `file://${A}/zones/${z}`;
  const img = (n, x = 0, y = 0, w = 960, h = 540) => `<img src="${d}/${n}.svg" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px">`;
  let h = `<div style="position:relative;width:960px;height:540px;overflow:hidden">` + img('sky') + img('islands');
  h += img('clouds', 300 - 960, 40, 960, 220) + img('clouds', 300, 40, 960, 220);
  // placeholder ship: 180x150 sprite box with its waterline centre at (480, 318) -> hull, mast, sails
  h += abs(390, 198, 180, 150, 'outline:1px dashed #f0f8');
  h += abs(410, 288, 140, 52, 'background:#a8774f;border:3px solid #6b4528;border-radius:4px 4px 40px 40px;box-sizing:border-box');
  h += abs(478, 200, 5, 90, 'background:#6b4528') + abs(440, 214, 36, 60, 'background:#f4ecd8;border-radius:4px') + abs(486, 222, 32, 52, 'background:#f4ecd8;border-radius:4px');
  h += abs(386, 317, 188, 2, 'background:#f0f');
  h += img('waves', 170 - 960, 300, 960, 80) + img('waves', 170, 300, 960, 80);
  h += img('ground');
  // X on the sand + landed coin
  h += `<div style="position:absolute;left:258px;top:466px;font:900 26px/24px Arial;color:#b0503acc;transform:scaleY(.5)">✕</div>`;
  // stand-ins: coins 32 px, gold 44 px with halo, coconut 46x40
  for (const [x, y, c, r] of [[220, 160, '#cfd6dc', '#7c8792'], [380, 300, '#d9875a', '#8a4a26'], [640, 230, '#46b48e', '#1f6b52'], [760, 380, '#cfd6dc', '#7c8792'], [150, 420, '#46b48e', '#1f6b52'], [600, 440, '#d9875a', '#8a4a26'], [330, 496, '#cfd6dc', '#7c8792']]) h += coin(x, y, 32, c, r);
  h += abs(856 - 30, 260 - 30, 60, 60, 'border-radius:50%;background:radial-gradient(#fff8dcdd 30%,#fff8dc00 70%)') + coin(856, 260, 44, '#f2b400', '#8a5a00');
  h += abs(700 - 23, 340 - 20, 46, 40, 'border-radius:50%;background:radial-gradient(circle at 35% 30%,#a6754e 0 15%,#7a4a28 18%);border:3px solid #4a2a14;box-sizing:border-box');
  // Rivet stand-in: cream body + teal panel, head right, red bandana, basket on the back (rim y 384)
  h += abs(440, 420, 80, 40, 'border-radius:20px;background:#f6f0e2;border:3px solid #4f7f80;box-sizing:border-box') + abs(458, 428, 36, 20, 'border-radius:8px;background:#3fb0ac');
  h += abs(500, 396, 44, 40, 'border-radius:50%;background:#f6f0e2;border:3px solid #4f7f80;box-sizing:border-box') + abs(504, 400, 36, 10, 'background:#e0453a;border-radius:6px 6px 2px 2px');
  h += abs(520, 412, 12, 12, 'border-radius:50%;background:#3b8fe8;border:2px solid #fff;box-sizing:border-box');
  for (const x of [450, 466, 494, 508]) h += abs(x, 458, 6, 16, 'background:repeating-linear-gradient(#8a96a0 0 3px,#d0d8de 3px 5px)');
  h += abs(448, 384, 64, 40, 'border-radius:4px 4px 18px 18px;background:#c99a5c;border:3px solid #7a5028;box-sizing:border-box');
  // HUD mock
  const hud = PALJ[z].hud;
  h += abs(14, 12, 120, 40, `border-radius:20px;background:${hud}cc`) + [0, 1, 2].map(i => abs(26 + i * 34, 20, 26, 24, 'background:#ff4f6d;border:2px solid #fff;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;box-sizing:border-box')).join('');
  h += `<div style="position:absolute;left:400px;top:12px;width:160px;height:40px;border-radius:20px;background:${hud}cc;text-align:center;font:900 28px/40px Arial;color:#fff">1250 ×3</div>`;
  h += `<div style="position:absolute;left:780px;top:12px;width:160px;height:40px;border-radius:20px;background:${PALJ[z].banner};border:3px solid ${PALJ[z].accent};box-sizing:border-box;text-align:center;font:900 20px/34px Arial;color:#fff">banner</div>`;
  h += abs(299, 40, 2, 10, 'background:#f0f') + abs(169, 300, 2, 8, 'background:#f0f'); // seam markers
  h += abs(0, 492, 10, 1, 'background:#f00') + abs(950, 492, 10, 1, 'background:#f00'); // floor y 492
  h += `<div style="position:absolute;left:8px;bottom:6px;font:700 14px Arial;color:#fff;-webkit-text-stroke:.6px #000">${z}</div>`;
  return h + '</div>';
}
function seams(z) {
  const d = `file://${A}/zones/${z}`;
  // two tiles abutting at the centre of a 200 px window, zoomed x3 (seam = magenta ticks); dark bg + sea bg
  const strip = (n, hgt, bg) => `<div style="position:relative;width:600px;height:${hgt * 3}px;overflow:hidden;background:${bg}">` +
    `<div style="position:absolute;left:0;top:0;width:200px;height:${hgt}px;transform:scale(3);transform-origin:0 0">` +
    `<img src="${d}/${n}.svg" style="position:absolute;left:-860px;top:0;width:960px;height:${hgt}px"><img src="${d}/${n}.svg" style="position:absolute;left:100px;top:0;width:960px;height:${hgt}px"></div>` +
    abs(298, 0, 4, 10, 'background:#f0f') + abs(298, hgt * 3 - 10, 4, 10, 'background:#f0f') + '</div>';
  // full-width double tile (1920 scaled to 600) to check the rhythm
  const twice = (n, hgt) => `<div style="position:relative;width:600px;height:${Math.round(hgt * 600 / 1920)}px;overflow:hidden;background:#555"><div style="position:absolute;left:0;top:0;width:1920px;height:${hgt}px;transform:scale(${600 / 1920});transform-origin:0 0"><img src="${d}/sky.svg" style="position:absolute;left:0;top:${-(n === 'waves' ? 300 : 40)}px;width:960px;height:540px"><img src="${d}/sky.svg" style="position:absolute;left:960px;top:${-(n === 'waves' ? 300 : 40)}px;width:960px;height:540px"><img src="${d}/${n}.svg" style="position:absolute;left:0;top:0;width:960px;height:${hgt}px"><img src="${d}/${n}.svg" style="position:absolute;left:960px;top:0;width:960px;height:${hgt}px"></div></div>`;
  return `<div style="display:flex;flex-direction:column;gap:6px"><div style="font:700 16px Arial">${z}: clouds / waves (seam at the ticks)</div>${strip('clouds', 220, '#3a3a4a')}${strip('waves', 80, '#3a3a4a')}${twice('clouds', 220)}${twice('waves', 80)}</div>`;
}
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  const go = async (body, file, vp) => { fs.writeFileSync(TMP + '/t.html', `<html><body style="margin:0;background:#fff">${body}</body></html>`); await pg.setViewportSize(vp); await pg.goto('file://' + TMP + '/t.html'); await pg.waitForTimeout(400); await pg.screenshot({ path: file }); };
  for (const z of zones) await go(scene(z), path.join(OUT, `env_${z}.png`), { width: 960, height: 540 });
  await go(`<div style="display:flex;gap:10px;padding:8px">${zones.map(seams).join('')}</div>`, path.join(OUT, 'env_seams.png'), { width: 2470, height: 660 + 240 + 70 + 25 + 60 });
  const pl = ['sparkle', 'twinkle', 'puff', 'rain', 'splash', 'snowflake', 'streak', 'leaf', 'dizzy', 'mote', 'sand'];
  const row = bg => `<div style="display:flex;gap:12px;align-items:center;background:${bg};padding:10px">` + pl.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="file://${A}/particles/${p}.svg" style="width:112px;height:112px;outline:1px dashed rgba(128,128,128,.4)"><img src="file://${A}/particles/${p}.svg" style="width:32px;height:32px"></div>`).join('') + '</div>';
  await go(`<div style="background:#fff;padding:10px">${row('#eef4f8')}${row('#8fb8c0')}${row('#262a5e')}</div>`, path.join(OUT, 'env_particles.png'), { width: 1440, height: 540 });
  for (const z of zones) {
    const src = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, `zones/${z}/sky.svg`)).toString('base64');
    const avg = await pg.evaluate(s => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 96, 54); const d = x.getImageData(0, 0, 96, 54).data; const t = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) t[k] += d[i + k]; res('#' + t.map(v => Math.round(v / (d.length / 4)).toString(16).padStart(2, '0')).join('')); }; im.src = s; }), src);
    console.log('avg sky', z, avg);
  }
  await br.close(); fs.rmSync(TMP, { recursive: true, force: true }); console.log('rendered', OUT);
})();
