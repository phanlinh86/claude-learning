// Answer colours vs the island palette (WCAG CR + ΔE00 normal / deuteranopia).  node tests/visual/pk_pairs.js
const { lab, de00 } = require('./colour');
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
const relL = c => { const l = c.map(v => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2]; };
const CR = (a, b) => { const x = relL(a), y = relL(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const PAL = { red: '#E84A4A', blue: '#3C8DE8', yellow: '#FFD23F', green: '#4CC26B', orange: '#FF9A2E', purple: '#9B6BE0', pink: '#FF8FC0' };
const DK = { red: '#A8282E', blue: '#1F5BA8', yellow: '#C99A12', green: '#2A8343', orange: '#C4650C', purple: '#6840A8', pink: '#C9558A' };
const BG = { sand: '#F6E3B4', sand2: '#E9CF94', wetsand: '#D9BE84', sea: '#8FD3E0', sea2: '#5FB3C9', palm: '#9CBF7A', palm2: '#6E9A57', rock: '#B8B2A6', driftwood: '#D9A46A', rainSand: process.argv[2] || '#CDBA97' };
for (const [k, c] of Object.entries(PAL)) console.log(k.padEnd(7), Object.entries(BG).map(([b, v]) => `${b} ${CR(hex(c), hex(v)).toFixed(2)}/${de00(lab(hex(c)), lab(hex(v))).toFixed(0)}/${de00(lab(hex(c), 'deut'), lab(hex(v), 'deut')).toFixed(0)}`).join('  '), '| dark vs sand', CR(hex(DK[k]), hex(BG.sand)).toFixed(2));
console.log('white halo vs sand', CR([255,255,255], hex(BG.sand)).toFixed(2), 'vs sand2', CR([255,255,255], hex(BG.sand2)).toFixed(2));
console.log('gold coin #F2C14E vs sand', CR(hex('#F2C14E'), hex(BG.sand)).toFixed(2), 'ink #4A2E1E on coin', CR(hex('#4A2E1E'), hex('#F2C14E')).toFixed(2));
console.log('starfish #F2B544 vs plank cream #FFF4DC', CR(hex('#F2B544'), hex('#FFF4DC')).toFixed(2), 'outline #B5781E vs cream', CR(hex('#B5781E'), hex('#FFF4DC')).toFixed(2));
console.log('Kai #A8DCCB vs green', de00(lab(hex('#A8DCCB')), lab(hex(PAL.green))).toFixed(0), 'vs blue', de00(lab(hex('#A8DCCB')), lab(hex(PAL.blue))).toFixed(0));
console.log('parrot #B9BEC6 vs blue', de00(lab(hex('#B9BEC6')), lab(hex(PAL.blue))).toFixed(0));
