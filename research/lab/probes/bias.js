// A probe of 13 December (LAB.md Step 2, LOG.md): facts known before the touch, no outcome. Run: node research/lab/probes/bias.js <repo root>
const ROOT=process.argv[2],fs=require("fs");
const {DatabaseSync}=require("node:sqlite");const M=require(ROOT+"/cockpit/engine/market.js");const O=require(ROOT+"/cockpit/engine/nexus-overlay.js");
const {HISTORY_DB}=require(ROOT+"/cockpit/tools/data-home.js");const {zoneInstant}=require(ROOT+"/research/lab/mornings.js");const {RECENT_FROM}=require(ROOT+"/research/lab/guard.js");
const split=JSON.parse(fs.readFileSync(ROOT+"/docs/simulator/split.json"));const DAY=864e5,W=7*DAY,MIN=6e4,ex=Date.parse(split.exam.from);
const weeks=split.weeks.study.map(w=>Date.parse(w+"T00:00:00Z")).filter(t=>t>=RECENT_FROM&&t+W<=ex);
const db=new DatabaseSync(HISTORY_DB,{readOnly:true});const st=O.SETTINGS;
const TF={"1h":60,"4h":240,"1d":1440};
const tot={n:0,swing3:0,swing2:0,int3:0,ema3:0,mix:{}};
for(const coin of ["BTC","ETH","SOL","XRP"]){
 const S={};
 for(const [tf,m] of Object.entries(TF)){const bars=db.prepare("SELECT t,o,h,l,c FROM agg WHERE pair=? AND tf=? AND t<? ORDER BY t").all(coin,tf,ex).map(r=>({time:r.t,open:r.o,high:r.h,low:r.l,close:r.c}));
  S[tf]={bars,ms:m*MIN,sw:M.swingStructureSeries(bars,st.swingLen),it:M.internalStructureSeries(bars,st.cbLength),em:M.emaChannelSeries(bars,st.emaSlow,st.emaFast)};}
 for(const w of weeks)for(let d=0;d<7;d++){const day=new Date(w+d*DAY).toISOString().slice(0,10);const at=zoneInstant(day,0,0,"America/New_York");
  const v={};let ok=true;
  for(const tf of Object.keys(TF)){const s=S[tf];let lo=0,hi=s.bars.length-1,k=-1;while(lo<=hi){const mid=(lo+hi)>>1;if(s.bars[mid].time+s.ms<=at){k=mid;lo=mid+1}else hi=mid-1}
   if(k<50){ok=false;break}v[tf]={sw:Math.sign(s.sw[k].bias),it:Math.sign(s.it[k].state),em:Math.sign(s.em[k].state)};}
  if(!ok)continue;tot.n++;
  const sw=Object.values(v).map(x=>x.sw),sum=sw.reduce((a,b)=>a+b,0);
  if(Math.abs(sum)===3)tot.swing3++;else if(Math.abs(sum)>=1)tot.swing2++;
  if(Object.values(v).every(x=>x.it===v["1d"].it&&x.it!==0))tot.int3++;
  if(Object.values(v).every(x=>x.em===v["1d"].em&&x.em!==0))tot.ema3++;
  const key=`D${v["1d"].sw>0?"+":"-"} 4H${v["4h"].sw>0?"+":"-"} 1H${v["1h"].sw>0?"+":"-"}`;tot.mix[key]=(tot.mix[key]||0)+1;
  // daily swing vs 1h internal and 1h ema agree
  tot.dI=(tot.dI||0)+(v["1d"].sw===v["1h"].it?1:0);tot.dE=(tot.dE||0)+(v["1h"].em===v["1d"].sw?1:0);tot.emaFlat=(tot.emaFlat||0)+(v["1h"].em===0?1:0);
 }}
const p=x=>(100*x/tot.n).toFixed(1)+"%";
console.log("mornings",tot.n,"swing all 3 agree",p(tot.swing3),"(any swing is up or down, so the rest are 2 of 3)");
console.log("internal all 3 agree",p(tot.int3),"| EMA channel all 3 agree",p(tot.ema3),"| 1H EMA channel neutral",p(tot.emaFlat));
console.log("1H internal agrees with daily swing",p(tot.dI),"| 1H EMA agrees with daily swing",p(tot.dE));
for(const [k,c] of Object.entries(tot.mix).sort((a,b)=>b[1]-a[1]))console.log(k,c,p(c));
