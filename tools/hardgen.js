// usage: node hardgen.js levels.json out.json
// For each picture: try many generator layouts, measure random-play difficulty and whether
// a greedy "human-like" player (1-step and 2-step lookahead) wins. Then pick a layout per level
// so the 50 levels climb steadily in hardness, and order them by that measured hardness.
const E=require(require('path').join(__dirname,'..','engine.js')); const {greedy}=require('./greedy.js');
const fs=require('fs'); const L=JSON.parse(fs.readFileSync(process.argv[2]));
const GEN={maxTaps:40,budgetSec:420,animSecPerBlock:0.2,thinkSecPerTap:3,opener:true};
const res=[];
L.forEach((lv,i)=>{
  const lvl=Object.assign({},lv,{grid:lv.rows}); const cands=[]; const t0=Date.now();
  for(const target of (process.env.T||"40,65,85,100").split(",").map(Number)) for(let k=0;k<(+process.env.K||4);k++){
    const seed=1+i*7919+k*104729+target;
    const r=E.generateTiles(lvl,Object.assign({seed,target},GEN)); if(!r.ok) continue;
    const st=E.createState(lvl,r.stacks,{slots:5});
    const g1=greedy(st,1), g2=greedy(st,2);
    const H=r.difficulty.score + (g1?0:100) + (g2?0:100);
    cands.push({H,diff:r.difficulty.score,g1,g2,stacks:r.stacks,taps:r.taps,blocks:r.blocks,est:r.estSeconds,sol:r.solution.length});
  }
  cands.sort((a,b)=>a.H-b.H);
  console.error(lv.id.padEnd(12),cands.length,'cands H',cands.map(c=>c.H).join(','),(Date.now()-t0)+'ms');
  res.push({lv,cands});
});
fs.writeFileSync(process.argv[3]+'.cands.json',JSON.stringify(res));
// rank by best reachable hardness, then aim each rank at a rising target
res.sort((a,b)=>(a.cands.at(-1)?.H??-1)-(b.cands.at(-1)?.H??-1));
const n=res.length, out=[];
res.forEach((r,idx)=>{
  if(!r.cands.length){console.error('NO LAYOUT',r.lv.id);return;}
  const want=40+idx*(290-40)/(n-1);
  let best=r.cands[0]; r.cands.forEach(c=>{if(Math.abs(c.H-want)<Math.abs(best.H-want))best=c;});
  out.push(Object.assign({},r.lv,{stacks:best.stacks,hard:{H:best.H,random:best.diff,greedy1:best.g1,greedy2:best.g2,taps:best.taps,blocks:best.blocks,estSeconds:best.est}}));
});
out.sort((a,b)=>a.hard.H-b.hard.H);
out.forEach(l=>console.error(l.id.padEnd(12),JSON.stringify(l.hard)));
fs.writeFileSync(process.argv[3],JSON.stringify(out));
