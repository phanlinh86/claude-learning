#!/usr/bin/env node
// Which rounds repeat inside a session / chapter? (report-only)  node tests/sim/hs_dupes.js [n=300] [model=bot0.8] [--config '{…}']
// A round's look = topic + the set of (friend animal, clue) on screen. Same look twice in a CHAPTER = the child sees the same
// picture again; same look + same asks order = hs_rules 'identicalRound'. Counted per age and topic.
'use strict';
const L = require('./lib'), HR = require('./hs_rules'), PK = L.PK;
const args = process.argv.slice(2), get = (k, d) => { const i = args.indexOf('--' + k); return i >= 0 ? args[i + 1] : d; };
const N = +(args[0] && !args[0].startsWith('--') ? args[0] : 300), MODEL = args[1] && !args[1].startsWith('--') ? args[1] : 'bot0.8', config = JSON.parse(get('config', '{}'));
require('./patches').apply(PK, get('patch', ''));
const VPS = Object.keys(L.VIEWPORTS);
for (const age of [3, 4, 5, 6, 7]) {
  const T = {}; let ex = null, rounds = 0, chapDup = 0, sesDup = 0, lookOnly = 0;
  for (let k = 0; k < N; k++) {
    const vp = L.VIEWPORTS[VPS[k % 4]], w = new PK.World({ seed: 90000 + k * 71 + age, age, lang: k % 2 ? 'vi' : 'en', config });
    w.setViewport(vp.W, vp.H, vp.ins); const d = HR.makeModel(MODEL, w, age, 90001 + k * 71 + age); w.newSession();
    let t = 0, ch = new Set(), ses = new Set();
    while (w.state !== 'sessionDone' && t < 1500) { d.step(1 / 30); w.update(1 / 30); t += 1 / 30;
      for (const e of w.drainEvents()) {
        if (e.type === 'level') ch = new Set();
        if (e.type === 'round') {
          rounds++; const r = w.cur, look = r.topic + '|' + r.places.map(p => p.friend + ':' + PK.Content.clueKey(p.clue)).sort().join(',');
          const o = T[r.topic] || (T[r.topic] = { rounds: 0, chap: 0, ses: 0 }); o.rounds++;
          if (ch.has(look)) { chapDup++; o.chap++; if (!ex) ex = { seed: 90000 + k * 71 + age, level: w.level, round: w.round, look }; }
          else if (ses.has(look)) { sesDup++; o.ses++; }
          ch.add(look); ses.add(look);
        }
      }
    }
  }
  console.log(`age ${age}: ${rounds} rounds · same look again in the chapter ${chapDup} (${(100 * chapDup / rounds).toFixed(2)} %) · again later in the session ${sesDup} · by topic ` +
    Object.entries(T).map(([k, o]) => `${k} ${o.chap}/${o.ses}/${o.rounds}`).join(', ') + (ex ? '\n   e.g. ' + JSON.stringify(ex) : ''));
}
