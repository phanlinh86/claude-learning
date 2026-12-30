// Render the spot SVGs large on a sand background for close inspection.  node tests/visual/pk_spotzoom.js
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path');
const D = path.join(__dirname, '..', '..', 'game', 'assets', 'default', 'spots'), OUT = path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
(async () => { const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1000, height: 420 } });
  const ks = ['palm', 'palm_open', 'boat_open', 'shell_open'];
  const html = '<body style="margin:0;background:#F6E3B4;display:flex">' + ks.map(k => `<img style="width:240px;height:200px;margin:5px" src="data:image/svg+xml;base64,${fs.readFileSync(path.join(D, k + '.svg')).toString('base64')}">`).join('') + '</body>';
  await p.setContent(html); await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, 'spots_zoom.png'), clip: { x: 0, y: 0, width: 1000, height: 215 } }); await b.close(); })();
