// Per-season game-over and bump breakdown from a playtest.js result file: node tests/sim/zones.js <result.json>
const fs=require('fs');const res=JSON.parse(fs.readFileSync(process.argv[2])).rounds;
const G={};for(const r of res){(G[r.m]=G[r.m]||[]).push(r);}
for(const m in G){const g=G[m];const died=[0,0,0,0,0];const bumps=[[],[],[],[]];
for(const r of g){if(r.over)died[r.zones.length-1]++;r.zones.forEach((z,i)=>i<4&&bumps[i].push(z.p/(z.t/60)));}
console.log(m,'n',g.length,'game over in season sp/su/au/wi',died.slice(0,4).join('/'),'bump/min per season',bumps.map(b=>(b.reduce((a,c)=>a+c,0)/b.length).toFixed(2)).join('/'),'cocoa eaten/run',(g.reduce((a,r)=>a+r.zones.reduce((b,z)=>b+z.cocoa,0),0)/g.length).toFixed(2));}
