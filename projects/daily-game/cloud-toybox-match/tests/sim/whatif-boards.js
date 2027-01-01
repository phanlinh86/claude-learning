#!/usr/bin/env node
// node tests/sim/whatif-boards.js — Easy with smaller boards 4×3/4×3/4×4/5×4, clocks 240/240/320/400, missTime 0.5.
// what-if (needs a code change): smaller boards on Easy. Mutates NTT.LEVELS in the sim's vm only.
process.argv=[process.argv[0],'x','--runs','1'];
require('./balance.js');
const R=require('./run.js');
const L=R.NTT.LEVELS;
L[1].cols=4;L[1].rows=3; L[2].cols=4;L[2].rows=4; L[3].cols=5;L[3].rows=4;
const v={diff:{easy:{missTime:0.5,time:[240,240,320,400]},normal:{},hard:{}},config:{}};
for (const m of ['4yoSlow','4yoWeak','4yo','6yo']) { const r=R.simulate(m,'easy',v,Object.assign({},R.OPT,{levels:4,runs:100}));
 console.log(m,'clear',r.per.map(p=>Math.round(p.clearCond*100)).join('/'),'s',r.per.map(p=>Math.round(p.time)).join('/'),'left',r.per.map(p=>Math.round(p.leftFrac*100)).join('/')); }
