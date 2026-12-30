// QA renders for the environment art. Usage: node tools/art-environment/render.js
// Writes scratch PNGs to tools/art-environment/out/ and the sheets to docs/art/.
const path = require('path');
const fs = require('fs');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const A = path.join(ROOT, 'game', 'assets', 'default');
const OUT = path.join(__dirname, 'out');
const DOC = path.join(ROOT, 'docs', 'art');
fs.mkdirSync(OUT, { recursive: true });
fs.mkdirSync(DOC, { recursive: true });
const url = (p) => 'file://' + path.join(A, p);
const ZONES = ['spring', 'summer', 'autumn', 'winter'];

// prop ground points = game/js/world.js LEVELS
const LAYOUT = {
  spring: [['jar', 170, 200], ['cube', 790, 190], ['bun', 230, 440]],
  summer: [['jar', 150, 190], ['cube', 760, 196], ['jar', 820, 410], ['bun', 250, 430]],
  autumn: [['jar', 130, 300], ['cube', 300, 190], ['cube', 820, 250], ['bun', 700, 440], ['bun', 260, 450]],
  winter: [['cube', 180, 210], ['jar', 770, 200], ['bun', 150, 420], ['jar', 320, 440], ['cube', 800, 420]],
};
const PROP = { jar: [96, 120], cube: [70, 56], bun: [80, 64] };
// stand-in colours from docs/DESIGN.md §3: notes gold, sky-blue, coral-pink, mint
const NOTE_COL = ['#f2b51e', '#4aa8e8', '#ee6f8f', '#3ccf9a'];
// the renderer uses maker_night in winter only (game/js/render.js: zone >= 3)
const NIGHT = (z) => z === 'winter';

function img(src, x, y, w, h, extra = '') {
  return `<img src="${src}" style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${extra}">`;
}
function div(x, y, w, h, css) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;${css}"></div>`;
}
function shadow(x, y, rx, ry) {
  return div(x - rx, y - ry, 2 * rx, 2 * ry, 'border-radius:50%;background:rgba(20,28,50,.22)');
}

function pill(x, y, w, h, bg, txt, fs = 18) {
  return `<div style="position:absolute;left:${x}px;top:${y}px;width:${w}px;height:${h}px;border-radius:${h / 2}px;background:${bg};opacity:.92;color:#fff;font:bold ${fs}px sans-serif;display:flex;align-items:center;justify-content:center">${txt}</div>`;
}
const pal = () => JSON.parse(fs.readFileSync(path.join(A, 'levels', 'palette.json'), 'utf8'));

function scene(zone) {
  const P = pal();
  const items = [];
  items.push([330, img(url(`props/maker${NIGHT(zone) ? '_night' : ''}.svg`), 480 - 108, 330 - 171, 216, 180)]);
  for (const [k, x, y] of LAYOUT[zone]) {
    const [w, h] = PROP[k];
    items.push([y, img(url(`props/${k}_${zone}.svg`), x - w / 2, y - h, w, h)]);
  }
  const shadows = [];
  // stand-in Juni: 72 px orange fox-ish circle with cream chest, ground point (480,470)
  shadows.push(shadow(480, 470, 24, 6));
  items.push([470, div(480 - 30, 470 - 62, 60, 60, 'border-radius:50%;background:radial-gradient(circle at 50% 70%,#fbefdc 0 22%,transparent 23%),radial-gradient(circle at 36% 40%,#2e2a33 0 7%,transparent 8%),radial-gradient(circle at 64% 40%,#2e2a33 0 7%,transparent 8%),#e8823a;box-shadow:inset 0 0 0 4px #8a4418')
    + div(480 + 18, 470 - 30, 34, 18, 'border-radius:50%;background:#e8823a;box-shadow:inset 0 0 0 3px #8a4418')]);
  // stand-in soot puffs: lavender-grey 56 px fluff balls, ground point bottom-centre
  for (const [x, y] of [[360, 400], [640, 260], [110, 470], [600, 480], [880, 330]]) {
    shadows.push(shadow(x, y, 22, 5));
    items.push([y, div(x - 28, y - 56, 56, 56, 'border-radius:50%;background:radial-gradient(circle at 40% 35%,#c4bccf 0 22%,transparent 24%),repeating-conic-gradient(#9a90a8 0 16deg,#8a809a 16deg 22deg);box-shadow:inset 0 0 0 3px #5e566c')]);
  }
  // stand-in Hoot: caramel owl circle with a cream face, flying (no y-sort, always on top)
  const hoot = div(700 - 32, 150 - 32, 64, 64, 'border-radius:50%;background:radial-gradient(#fff4e2 0 34%,#c98b4f 36%);box-shadow:inset 0 0 0 3px #7e5228');
  shadows.push(shadow(700, 240, 18, 5));
  // stand-in cocoa: red mug circle
  items.push([300, div(250 - 18, 300 - 36, 36, 36, 'border-radius:8px;background:#d2423c;box-shadow:inset 0 0 0 3px #7a1e1a')]);
  // stand-in notes: saturated colour + cream halo, 40 px, hovering ~8 px
  const notes = [[380, 470], [600, 400], [330, 300], [660, 340], [420, 150], [880, 470], [80, 330], [540, 130]];
  notes.forEach(([x, y], i) => {
    shadows.push(shadow(x, y + 14, 9, 3));
    items.push([y + 14, div(x - 20, y - 20, 40, 40, `border-radius:50%;background:radial-gradient(${NOTE_COL[i % 4]} 0 42%, #fff3d6 46% 62%, rgba(255,243,214,0) 70%)`)]);
  });
  items.sort((a, b) => a[0] - b[0]);
  return `<div style="position:relative;width:960px;height:540px;overflow:hidden">
    ${img(url(`levels/${zone}/ground.svg`), 0, 0, 960, 540)}
    ${shadows.join('')}${items.map((i) => i[1]).join('')}${hoot}
    ${div(0, 0, 960, 540, `background:${P[zone].tint};opacity:${P[zone].tintAlpha};pointer-events:none`)}
    ${pill(14, 12, 206, 38, P[zone].hud, 'SCORE 1234')}
    ${pill(300, 12, 360, 38, P[zone].banner, 'SPRING · BLOSSOM ROOFTOPS'.replace('SPRING · BLOSSOM ROOFTOPS', zone.toUpperCase()), 20)}
    ${pill(680, 12, 170, 38, P[zone].hud, '♥ ♥ ♥')}
  </div>`;
}

(async () => {
  const P = pal();
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  const shot = async (html, w, h, file) => {
    await page.setViewportSize({ width: w, height: h });
    const tmp = path.join(OUT, '_page.html');
    fs.writeFileSync(tmp, `<html><body style="margin:0;background:#888">${html}</body></html>`);
    await page.goto('file://' + tmp);
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    await page.screenshot({ path: file });
  };

  // 1) seam tests: sea tile 3x3, and the ground framed by tiles
  await shot(`<div style="width:720px;height:720px;background:url(${url('levels/sea.svg')}) 0 0/240px 240px repeat"></div>`,
    720, 720, path.join(OUT, 'sea_3x3.png'));
  for (const z of ['spring', 'winter']) {
    await shot(`<div style="position:relative;width:1200px;height:780px;background:url(${url('levels/sea.svg')}) 0 0/240px 240px repeat">
        ${img(url(`levels/${z}/ground.svg`), 120, 120, 960, 540)}</div>`, 1200, 780, path.join(OUT, `sea_ground_edge_${z}.png`));
  }

  // edge-pixel check: every border pixel of each ground must equal the flat surround colour
  for (const z of ZONES) {
    await shot(img(url(`levels/${z}/ground.svg`), 0, 0, 960, 540), 960, 540, path.join(OUT, `ground_${z}.png`));
    const b64 = fs.readFileSync(path.join(OUT, `ground_${z}.png`)).toString('base64');
    const res = await page.evaluate(async ({ src, sea }) => {
      const im = new Image(); im.src = src; await im.decode();
      const c = document.createElement('canvas'); c.width = 960; c.height = 540;
      const g = c.getContext('2d'); g.drawImage(im, 0, 0, 960, 540);
      const want = [1, 3, 5].map((i) => parseInt(sea.slice(i, i + 2), 16));
      const data = g.getImageData(0, 0, 960, 540).data;
      let bad = 0; let worst = 0;
      const chk = (x, y) => {
        const o = (y * 960 + x) * 4;
        const e = Math.max(...want.map((v, i) => Math.abs(v - data[o + i])));
        if (e > 2) bad++; worst = Math.max(worst, e);
      };
      for (let x = 0; x < 960; x++) { chk(x, 0); chk(x, 1); chk(x, 538); chk(x, 539); }
      for (let y = 0; y < 540; y++) { chk(0, y); chk(1, y); chk(958, y); chk(959, y); }
      return { bad, worst };
    }, { src: 'data:image/png;base64,' + b64, sea: P[z].sea });
    console.log('edge check', z, JSON.stringify(res));
    if (res.bad) process.exitCode = 1;
  }

  // 2) composed scenes + environment sheet (2x2)
  for (const z of ZONES) await shot(scene(z), 960, 540, path.join(OUT, `scene_${z}.png`));
  await shot(`<div style="display:grid;grid-template-columns:960px 960px;gap:12px;padding:12px;background:#203038;width:1932px">
      ${ZONES.map(scene).join('')}</div>`, 1956, 1116, path.join(DOC, 'environment_sheet.png'));

  // props close-up sheet (2x) on each zone's floor colour
  const BG = { spring: '#4e5a73', summer: '#7b5d43', autumn: '#84503f', winter: '#b4c0d6' };
  const propRow = (z) => `<div style="display:flex;gap:18px;align-items:flex-end;padding:10px;background:${BG[z]}">
      ${['maker', 'jar', 'cube', 'bun'].map((k) => {
        const f = k === 'maker' ? `props/maker${NIGHT(z) ? '_night' : ''}.svg` : `props/${k}_${z}.svg`;
        const [w, h] = k === 'maker' ? [216, 180] : PROP[k];
        return `<img src="${url(f)}" style="width:${w * 2}px;height:${h * 2}px">`;
      }).join('')}</div>`;
  await shot(`<div style="background:#203038;padding:8px;display:grid;gap:8px">${ZONES.map(propRow).join('')}</div>`,
    1200, 1640, path.join(OUT, 'props_2x.png'));

  // 3) particle sheet: each sprite at 1x and 3x on a light and a dark floor tile
  const PS = { petal: [20, 20], firefly: [24, 24], glint: [24, 24], leaf: [24, 24], snow: [16, 16], wisp: [48, 64],
    smoke: [64, 64], dust: [32, 32], sparkle: [32, 32], spark: [12, 12], feather: [24, 24] };
  const cells = Object.entries(PS).map(([k, [w, h]]) => `<div style="display:flex;flex-direction:column;align-items:center;gap:6px">
      <div style="width:200px;height:200px;display:flex;align-items:center;justify-content:center;gap:12px;background:#b4c0d6;border-radius:12px">
        <img src="${url(`particles/${k}.svg`)}" style="width:${w}px;height:${h}px">
        <img src="${url(`particles/${k}.svg`)}" style="width:${Math.min(w * 3, 150)}px;height:${Math.min(w * 3, 150) * h / w}px"></div>
      <div style="width:200px;height:110px;display:flex;align-items:center;justify-content:center;gap:12px;background:#4e5a73;border-radius:12px">
        <img src="${url(`particles/${k}.svg`)}" style="width:${w * 1.5}px;height:${h * 1.5}px">
        <div style="width:44px;height:44px;border-radius:8px;background:#84503f;display:flex;align-items:center;justify-content:center"><img src="${url(`particles/${k}.svg`)}" style="width:${Math.min(w, 40)}px;height:${Math.min(w, 40) * h / w}px"></div></div>
    </div>`).join('');
  await shot(`<div style="display:grid;grid-template-columns:repeat(6,200px);gap:16px;padding:16px;background:#203038;width:1280px">${cells}</div>`,
    1312, 680, path.join(DOC, 'particles_sheet.png'));
  await browser.close();
})();
