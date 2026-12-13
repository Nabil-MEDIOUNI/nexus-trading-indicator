// A probe of 13 December (LAB.md Step 2, LOG.md): facts known before the touch, no outcome. Run: node research/lab/probes/thin.js <repo root>
const path=require("path"),fs=require("fs");const ROOT=process.argv[2];
const {DatabaseSync}=require("node:sqlite");const {MARKETS}=require(ROOT+"/cockpit/engine/markets.js");
const {HISTORY_DB}=require(ROOT+"/cockpit/tools/data-home.js");const {zoneInstant}=require(ROOT+"/research/lab/mornings.js");
const {RECENT_FROM}=require(ROOT+"/research/lab/guard.js");const {tickOf}=require(ROOT+"/cockpit/tools/scout.js");
const split=JSON.parse(fs.readFileSync(ROOT+"/docs/simulator/split.json"));const DAY=864e5,W=7*DAY,ex=Date.parse(split.exam.from);
const weeks=split.weeks.study.map(w=>Date.parse(w+"T00:00:00Z")).filter(t=>t>=RECENT_FROM&&t+W<=ex);
const db=new DatabaseSync(HISTORY_DB,{readOnly:true});const q=db.prepare("SELECT t,o,h,l,c FROM m1 WHERE pair=? AND t>=? AND t<?");
let all=0,thin=0;const per=[];
for(const m of MARKETS){let n=0,k=0,ex2=[];
 for(const w of weeks)for(let d=0;d<7;d++){const day=new Date(w+d*DAY).toISOString().slice(0,10);
  const prev=new Date(w+(d-1)*DAY).toISOString().slice(0,10);
  const a=zoneInstant(prev,20,0,"America/New_York"),b=zoneInstant(day,0,0,"America/New_York");
  const rows=q.all(m.coin,a,b);if(rows.length<2)continue;
  const tick=tickOf(q.all(m.coin,b-30*DAY,b).slice(-5000).map(r=>({open:r.o,high:r.h,low:r.l,close:r.c})));if(!tick)continue;
  const hi=Math.max(...rows.map(r=>r.h)),lo=Math.min(...rows.map(r=>r.l));const qt=(hi-lo)/4/tick;n++;if(qt<5){k++;if(ex2.length<1)ex2.push(`${day} range ${(hi-lo).toPrecision(4)} tick ${tick} quarter ${qt.toFixed(1)} ticks`)}}
 all+=n;thin+=k;if(n)per.push([m.coin,n,k,ex2[0]||""]);}
per.sort((x,y)=>y[2]/y[1]-x[2]/x[1]);
console.log("market-days",all,"thin",thin,(100*thin/all).toFixed(2)+"%");
for(const p of per.slice(0,10))console.log(p[0],p[1],p[2],(100*p[2]/p[1]).toFixed(1)+"%",p[3]);
for(const c of ["BTC","ETH","SOL","XRP"]){const p=per.find(x=>x[0]===c);console.log(c,p[1],p[2])}
