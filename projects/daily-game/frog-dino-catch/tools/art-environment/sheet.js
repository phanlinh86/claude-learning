// Visual QA for Pebble's Dino Catch environment art.
// Renders into docs/art/:
//   env_<zone>.png    each season composed in draw order (sky → hills → clouds at y 40, offset 300 px →
//                     placeholder lavender 'Mama' with feet at (480, 318) → reeds at y 300 → ground) with stand-ins:
//                     a leaf-green frog circle r 30 at (300, 430) with an orange scarf, sky-blue / coral / mint / gold
//                     eggs in the air, a footprint mark, HUD pills in the palette colours, floor line 492 (red ticks)
//   env_seams.png     clouds + reeds: two tiles side by side (zoomed ×3 at the seam, and full width ×2);
//                     ground: mirrored copy | original | mirrored copy (zoomed at both joins)
//   env_particles.png every particle at 112 px and 32 px on light, mid and dark backgrounds
// Also prints the mean sky colour per season (for palette.json "sky").
// Usage: node sheet.js [assetsDir] [docsArtDir]
const { chromium } = require('playwright');
const fs = require('fs');
const os = require('os');
const path = require('path');
const A = path.resolve(process.argv[2] || path.join(__dirname, '../../game/assets/default'));
const OUT = path.resolve(process.argv[3] || path.join(__dirname, '../../docs/art'));
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), 'pdc-env-'));
fs.mkdirSync(OUT, { recursive: true });
const zones = ['sunny', 'rain', 'wind', 'snow'];
const PALJ = JSON.parse(fs.readFileSync(path.join(A, 'zones/palette.json'), 'utf8'));
const abs = (x, y, w, h, css) => `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`;
const egg = (x, y, fill, rim, rot = 0, w = 30, h = 40) => abs(x - w / 2, y - h / 2, w, h, `border-radius:50% 50% 50% 50%/60% 60% 40% 40%;background:radial-gradient(circle at 36% 30%,#fff9 0 10%,${fill} 13%);border:3px solid ${rim};box-sizing:border-box;transform:rotate(${rot}deg)`);
function scene(z) {
  const d = `file://${A}/zones/${z}`;
  const img = (n, x = 0, y = 0, w = 960, h = 540) => `<img src="${d}/${n}.svg" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px">`;
  let h = `<div style="position:relative;width:960px;height:540px;overflow:hidden">` + img('sky') + img('hills');
  h += img('clouds', 300 - 960, 40, 960, 220) + img('clouds', 300, 40, 960, 220);
  // placeholder Mama: 180x150 box, feet centre (480, 318): lavender body, cream belly, a straw nest on her back
  h += abs(390, 168, 180, 150, 'outline:1px dashed #fff8');
  h += abs(400, 222, 150, 86, 'border-radius:50%;background:#8f97d8;border:3px solid #4f5596;box-sizing:border-box');
  h += abs(520, 196, 54, 44, 'border-radius:50%;background:#8f97d8;border:3px solid #4f5596;box-sizing:border-box');
  h += abs(430, 200, 84, 36, 'border-radius:40% 40% 50% 50%;background:#d8b070;border:3px solid #8a6a3a;box-sizing:border-box');
  for (const x of [440, 466, 500, 520]) h += abs(x, 296, 14, 24, 'background:#7d85c8;border-radius:4px');
  h += abs(380, 317, 200, 2, 'background:#f0f');
  h += img('reeds', 170 - 960, 300, 960, 80) + img('reeds', 170, 300, 960, 80);
  h += img('ground');
  // footprint mark + a landed egg
  h += abs(586, 470, 52, 18, 'border-radius:50%;background:#5a6a4a55');
  h += egg(700, 482, '#ff8f78', '#a84a3a', 80);
  // eggs in the air (sky-blue, coral, mint, gold) incl. the play band
  for (const [x, y, c, r, a] of [[200, 140, '#5ab8f0', '#2a6aa0', 10], [380, 260, '#ff8f78', '#a84a3a', -20], [620, 120, '#7de0b0', '#2f8a66', 30], [760, 360, '#5ab8f0', '#2a6aa0', -40], [150, 400, '#7de0b0', '#2f8a66', 0], [560, 420, '#ff8f78', '#a84a3a', 60], [430, 330, '#7de0b0', '#2f8a66', 20]]) h += egg(x, y, c, r, a);
  h += abs(856 - 30, 230 - 30, 60, 60, 'border-radius:50%;background:radial-gradient(#fff8dcdd 30%,#fff8dc00 70%)') + egg(856, 230, '#f2b400', '#8a5a00', 15, 40, 52);
  // pinecone stand-in
  h += abs(680 - 23, 300 - 20, 46, 40, 'border-radius:40% 60% 60% 40%;background:repeating-linear-gradient(60deg,#8a5a34 0 6px,#6a4024 6px 9px);border:3px solid #4a2a14;box-sizing:border-box');
  // frog stand-in: leaf-green circle r 30 at (300, 430) + orange scarf + eyes, basket on the back
  h += abs(300 - 30, 430 - 30, 60, 60, 'border-radius:50%;background:#62c24a;border:3px solid #2f7a2a;box-sizing:border-box');
  h += abs(278, 436, 46, 9, 'background:#f08a2a;border-radius:5px') + abs(300, 392, 14, 14, 'border-radius:50%;background:#fff;border:2px solid #2f7a2a') + abs(316, 394, 14, 14, 'border-radius:50%;background:#fff;border:2px solid #2f7a2a');
  h += abs(262, 380, 40, 28, 'border-radius:4px 4px 14px 14px;background:#8a9a5a;border:3px solid #4f5a2a;box-sizing:border-box');
  // HUD mock
  const p = PALJ[z];
  h += abs(14, 12, 120, 40, `border-radius:20px;background:${p.hud}d9`) + [0, 1, 2].map(i => abs(26 + i * 34, 20, 26, 24, 'background:#ff4f6d;border:2px solid #fff;border-radius:50% 50% 50% 50%/60% 60% 40% 40%;box-sizing:border-box')).join('');
  h += `<div style="position:absolute;left:400px;top:12px;width:160px;height:40px;border-radius:20px;background:${p.hud}d9;text-align:center;font:900 28px/40px Arial;color:#fff">1250 ×3</div>`;
  h += `<div style="position:absolute;left:740px;top:12px;width:200px;height:40px;border-radius:20px;background:${p.banner};border:3px solid ${p.accent};box-sizing:border-box;text-align:center;font:900 20px/34px Arial;color:#fff">Spring!</div>`;
  h += abs(0, 492, 10, 1, 'background:#f00') + abs(950, 492, 10, 1, 'background:#f00'); // floor y 492
  h += `<div style="position:absolute;left:8px;bottom:6px;font:700 14px Arial;color:#fff;-webkit-text-stroke:.6px #000">${z}</div>`;
  return h + '</div>';
}
function seams(z) {
  const d = `file://${A}/zones/${z}`;
  // two tiles abutting at the centre of a 200 px window, zoomed x3 (seam = magenta ticks), over the sky behind
  const strip = (n, hgt, top) => `<div style="position:relative;width:600px;height:${hgt * 3}px;overflow:hidden;background:#555">` +
    `<div style="position:absolute;left:0;top:0;width:200px;height:${hgt}px;transform:scale(3);transform-origin:0 0">` +
    `<img src="${d}/sky.svg" style="position:absolute;left:-380px;top:${-top}px;width:960px;height:540px">` +
    `<img src="${d}/${n}.svg" style="position:absolute;left:-860px;top:0;width:960px;height:${hgt}px"><img src="${d}/${n}.svg" style="position:absolute;left:100px;top:0;width:960px;height:${hgt}px"></div>` +
    abs(298, 0, 4, 10, 'background:#f0f') + abs(298, hgt * 3 - 10, 4, 10, 'background:#f0f') + '</div>';
  // full-width double tile (1920 scaled to 600) to check the rhythm
  const twice = (n, hgt, top) => `<div style="position:relative;width:600px;height:${Math.round(hgt * 600 / 1920)}px;overflow:hidden;background:#555"><div style="position:absolute;left:0;top:0;width:1920px;height:${hgt}px;transform:scale(${600 / 1920});transform-origin:0 0"><img src="${d}/sky.svg" style="position:absolute;left:0;top:${-top}px;width:960px;height:540px"><img src="${d}/sky.svg" style="position:absolute;left:960px;top:${-top}px;width:960px;height:540px"><img src="${d}/${n}.svg" style="position:absolute;left:0;top:0;width:960px;height:${hgt}px"><img src="${d}/${n}.svg" style="position:absolute;left:960px;top:0;width:960px;height:${hgt}px"></div></div>`;
  // ground mirrored: [mirror | original | mirror], 2880 wide scaled to 600; plus x3 zooms at both joins (y 420..540)
  const gm = (x, flip) => `<img src="${d}/ground.svg" style="position:absolute;left:${x}px;top:0;width:960px;height:540px;${flip ? 'transform:scaleX(-1)' : ''}">`;
  const sm = (x, flip) => `<img src="${d}/sky.svg" style="position:absolute;left:${x}px;top:0;width:960px;height:540px;${flip ? 'transform:scaleX(-1)' : ''}">`;
  const gTriple = `<div style="position:relative;width:600px;height:${Math.round(540 * 600 / 2880)}px;overflow:hidden;background:#555"><div style="position:absolute;left:0;top:0;width:2880px;height:540px;transform:scale(${600 / 2880});transform-origin:0 0">${sm(0, 1)}${sm(960, 0)}${sm(1920, 1)}${gm(0, 1)}${gm(960, 0)}${gm(1920, 1)}</div></div>`;
  const gZoom = (joinX) => `<div style="position:relative;width:294px;height:360px;overflow:hidden;background:#555"><div style="position:absolute;left:0;top:0;width:98px;height:120px;transform:scale(3);transform-origin:0 0"><div style="position:absolute;left:${-(joinX - 49)}px;top:-420px;width:2880px;height:540px">${sm(0, 1)}${sm(960, 0)}${sm(1920, 1)}${gm(0, 1)}${gm(960, 0)}${gm(1920, 1)}</div></div>${abs(145, 0, 4, 10, 'background:#f0f')}</div>`;
  return `<div style="display:flex;flex-direction:column;gap:6px"><div style="font:700 16px Arial">${z}: clouds / reeds (seam at the ticks), ground mirrored</div>${strip('clouds', 220, 40)}${strip('reeds', 80, 300)}${twice('clouds', 220, 40)}${twice('reeds', 80, 300)}${gTriple}<div style="display:flex;gap:12px">${gZoom(960)}${gZoom(1920)}</div></div>`;
}
(async () => {
  const br = await chromium.launch(); const pg = await br.newPage();
  const go = async (body, file, vp) => { fs.writeFileSync(TMP + '/t.html', `<html><body style="margin:0;background:#fff">${body}</body></html>`); await pg.setViewportSize(vp); await pg.goto('file://' + TMP + '/t.html'); await pg.waitForTimeout(400); await pg.screenshot({ path: file, fullPage: true }); };
  for (const z of zones) await go(scene(z), path.join(OUT, `env_${z}.png`), { width: 960, height: 540 });
  await go(`<div style="display:flex;gap:10px;padding:8px">${zones.map(seams).join('')}</div>`, path.join(OUT, 'env_seams.png'), { width: 2470, height: 1400 });
  const pl = ['sparkle', 'twinkle', 'puff', 'rain', 'splash', 'snowflake', 'streak', 'leaf', 'petal', 'dizzy', 'mote', 'sand'];
  const row = bg => `<div style="display:flex;gap:12px;align-items:center;background:${bg};padding:10px">` + pl.map(p => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px"><img src="file://${A}/particles/${p}.svg" style="width:96px;height:96px;outline:1px dashed rgba(128,128,128,.4)"><img src="file://${A}/particles/${p}.svg" style="width:32px;height:32px"></div>`).join('') + '</div>';
  await go(`<div style="background:#fff;padding:10px">${row('#d6e8f0')}${row('#9db49a')}${row('#5d5a96')}</div>`, path.join(OUT, 'env_particles.png'), { width: 1360, height: 480 });
  for (const z of zones) {
    const src = 'data:image/svg+xml;base64,' + fs.readFileSync(path.join(A, `zones/${z}/sky.svg`)).toString('base64');
    const avg = await pg.evaluate(s => new Promise(res => { const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 96; c.height = 54; const x = c.getContext('2d'); x.drawImage(im, 0, 0, 96, 54); const d = x.getImageData(0, 0, 96, 54).data; const t = [0, 0, 0]; for (let i = 0; i < d.length; i += 4) for (let k = 0; k < 3; k++) t[k] += d[i + k]; res('#' + t.map(v => Math.round(v / (d.length / 4)).toString(16).padStart(2, '0')).join('')); }; im.src = s; }), src);
    console.log('avg sky', z, avg);
  }
  await br.close(); fs.rmSync(TMP, { recursive: true, force: true }); console.log('rendered', OUT);
})();
