// Signal alerts only: no wallet, no keys, no orders.
import fs from 'node:fs';
const CFG={coin:'BTC',tf:'15m',margin:100,lev:5,tp:5,sl:5,min:60,fee:0.1432};
// Reuse the signal rules from index.html so the page and bot always match.
const h=fs.readFileSync('index.html','utf8'),cut=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b));
const L=new Function(cut('function ema(','function cfg(')+cut('function open(','const store=')+';return{calc,open,check,net,history,odds,sure}')();
const n=CFG.margin*CFG.lev,fees=n*CFG.fee/100*2,g={n,fees,tp:(CFG.tp+fees)/n,sl:(CFG.sl-fees)/n};
async function candles(interval,startTime){
  const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'candleSnapshot',req:{coin:CFG.coin,interval,startTime,endTime:Date.now()}})});
  if(!r.ok)throw new Error('price feed '+r.status);
  return (await r.json()).map(x=>({t:x.t,o:+x.o,h:+x.h,l:+x.l,c:+x.c}));
}
async function alert(msg){
  if(!process.env.NTFY_TOPIC)return;
  const r=await fetch('https://ntfy.sh/'+process.env.NTFY_TOPIC,{method:'POST',body:msg});
  if(!r.ok)throw new Error('alert failed '+r.status);
}
let s={last:0};
try{s=JSON.parse(fs.readFileSync('state.json','utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const k=await candles(CFG.tf,Date.now()-9e5*3000),closed=k.slice(0,-1),bar=closed.at(-1),px=k.at(-1).c;
const sig=L.calc(closed).at(-1).side;
if(bar.t!==s.last){
  if(sig){
    const o=L.odds(L.history(closed,L.calc(closed),g),sig,closed.length-1);
    if(L.sure(o,CFG.min)){const p=L.open(sig,px,Date.now(),g);
      await alert(`${CFG.coin} ${sig>0?'LONG':'SHORT'} signal at ${px}. Target ${p.tp.toFixed(0)}, stop ${p.sl.toFixed(0)}. Won ${o.pct.toFixed(0)}% of ${o.n} past tries.`)}
  }
  s.last=bar.t;
}
fs.writeFileSync('state.json',JSON.stringify(s));
console.log('check ok, price',px);
