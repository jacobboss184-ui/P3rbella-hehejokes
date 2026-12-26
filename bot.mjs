// Signal alerts only: no wallet, no keys, no orders.
import fs from 'node:fs';
const CFG={coin:'BTC',tf:'15m',margin:100,lev:15,tp:20,sl:15,min:60,fee:0.1432};
// Reuse the signal rules from index.html so the page and bot always match.
const h=fs.readFileSync('index.html','utf8'),cut=(a,b)=>h.slice(h.indexOf(a),h.indexOf(b));
const L=new Function(cut('function ema(','function cfg(')+cut('function open(','const store=')+';return{calc,flip,open,check,net,history,odds,sure}')();
const n=CFG.margin*CFG.lev,fees=n*CFG.fee/100*2,g={n,fees,tp:(CFG.tp+fees)/n,sl:(CFG.sl-fees)/n};
async function candles(interval,startTime){
  const r=await fetch('https://api.hyperliquid.xyz/info',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'candleSnapshot',req:{coin:CFG.coin,interval,startTime,endTime:Date.now()}})});
  if(!r.ok)throw new Error('price feed '+r.status);
  return (await r.json()).map(x=>({t:x.t,o:+x.o,h:+x.h,l:+x.l,c:+x.c,v:+x.v}));
}
async function alert(msg){
  if(!process.env.NTFY_TOPIC)return;
  const r=await fetch('https://ntfy.sh/'+process.env.NTFY_TOPIC,{method:'POST',body:msg});
  if(!r.ok)throw new Error('alert failed '+r.status);
}
let s={last:0};
try{s=JSON.parse(fs.readFileSync('state.json','utf8'))}catch(e){if(e.code!=='ENOENT')throw e}
const k=await candles(CFG.tf,Date.now()-9e5*5000),closed=k.slice(0,-1),bar=closed.at(-1),px=k.at(-1).c;
const sig=L.calc(closed).at(-1).side;
// Watch the last signal and say when to get out.
if(s.pos){
  let why=null;
  for(const m of await candles('1m',s.pos.t)){if(m.t<=s.pos.t)continue;const x=L.check(s.pos,m);if(x!==null){why=x===s.pos.tp?'take profit reached':'stop loss reached';break}}
  if(!why&&bar.t!==s.last&&bar.t>s.pos.bar&&L.flip(s.pos.side,L.calc(closed).at(-1)))why='momentum changed';
  if(why){await alert(`EXIT ${CFG.coin} ${s.pos.side>0?'LONG':'SHORT'}: ${why}. Price ${px}.`);s.pos=null}
}
if(bar.t!==s.last){
  if(sig&&!s.pos){
    const o=L.odds(L.history(closed,L.calc(closed),g),sig,closed.length-1);
    if(L.sure(o,CFG.min)){const p=L.open(sig,px,Date.now(),g);s.pos={...p,bar:bar.t};
      await alert(`${CFG.coin} ${sig>0?'LONG':'SHORT'} signal at ${px}. Target ${p.tp.toFixed(0)}, stop ${p.sl.toFixed(0)}. Won ${o.pct.toFixed(0)}% of ${o.n} past tries.`)}
  }
  s.last=bar.t;
}
fs.writeFileSync('state.json',JSON.stringify(s));
console.log('check ok, price',px);
