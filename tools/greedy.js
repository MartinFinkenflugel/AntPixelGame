const E=require(require('path').join(__dirname,'..','engine.js'));
// greedy human-like player: tap the move that eats the most blocks now; ties -> fewest ants left hungry; returns true if it wins
function greedy(st, depth=1){
  while(true){
    const s=E.status(st); if(s!=='playing') return s==='won';
    const ms=E.legalMoves(st); if(!ms.length) return false;
    let best=null,bs=-1e9;
    for(const m of ms){
      const n=E.applyMove(st,m).state;
      let sc=(st.remaining-n.remaining)*10;
      const v=E.view(n); const hungry=v.slots.reduce((a,t)=>a+(t?t.left:0),0); const filled=v.slots.filter(Boolean).length;
      sc-= filled*15 + hungry;
      if(depth>1 && E.status(n)==='playing'){ let b2=-1e9; for(const m2 of E.legalMoves(n)){const n2=E.applyMove(n,m2).state; const v2=E.view(n2); b2=Math.max(b2,(n.remaining-n2.remaining)*10-v2.slots.filter(Boolean).length*15);} if(b2>-1e9) sc+=b2*0.5; }
      if(E.status(n)==='won') sc=1e9;
      if(sc>bs){bs=sc;best=n;}
    }
    st=best;
  }
}
module.exports={greedy};
