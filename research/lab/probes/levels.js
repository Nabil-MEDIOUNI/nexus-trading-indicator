// A probe of 13 December (LAB.md Step 2, LOG.md): facts known before the touch, no outcome. Run: node research/lab/probes/levels.js <repo root>
const ROOT=process.argv[2],fs=require("fs");
const {DatabaseSync}=require("node:sqlite");const {HISTORY_DB}=require(ROOT+"/cockpit/tools/data-home.js");
const {zoneInstant}=require(ROOT+"/research/lab/mornings.js");const {RECENT_FROM}=require(ROOT+"/research/lab/guard.js");
const split=JSON.parse(fs.readFileSync(ROOT+"/docs/simulator/split.json"));const DAY=864e5,W=7*DAY,ex=Date.parse(split.exam.from);
const weeks=split.weeks.study.map(w=>Date.parse(w+"T00:00:00Z")).filter(t=>t>=RECENT_FROM&&t+W<=ex);
const db=new DatabaseSync(HISTORY_DB,{readOnly:true});const q=db.prepare("SELECT max(h) h,min(l) l FROM m1 WHERE pair=? AND t>=? AND t<?");
let n=0,beyondPD=0,both=0,hiBeyond=0,loBeyond=0,inside=0;
for(const coin of ["BTC","ETH","SOL","XRP"])for(const w of weeks)for(let d=0;d<7;d++){
 const day=new Date(w+d*DAY).toISOString().slice(0,10),prev=new Date(w+(d-1)*DAY).toISOString().slice(0,10);
 const a=zoneInstant(prev,20,0,"America/New_York"),b=zoneInstant(day,0,0,"America/New_York");
 const ad=q.get(coin,a,b);const ud=b-(b%DAY);const pd=q.get(coin,ud-DAY,ud);if(ad.h==null||pd.h==null)continue;n++;
 const H=ad.h>pd.h,L=ad.l<pd.l;if(H)hiBeyond++;if(L)loBeyond++;if(H||L)beyondPD++;if(H&&L)both++;if(ad.h<=pd.h&&ad.l>=pd.l)inside++;}
const p=x=>(100*x/n).toFixed(1)+"%";
console.log("mornings",n,"| Asia high above prev day high",p(hiBeyond),"| Asia low below prev day low",p(loBeyond),"| either",p(beyondPD),"| both",p(both),"| Asia box inside prev day",p(inside));
