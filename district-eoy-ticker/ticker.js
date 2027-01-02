'use strict';
const PUBLIC_SITE="https://district-opens-dec18-26.kaverichandna.chatgpt.site";
async function readBoard(query){
 const res=await fetch(PUBLIC_SITE+'/api/scoreboard'+query,{
  method:'GET',mode:'cors',credentials:'omit',cache:'no-store',
  referrerPolicy:'no-referrer',redirect:'error',signal:AbortSignal.timeout(16000)
 });
 if(!res.ok)throw Error('Read unavailable');
 const snapshot=await res.json();
 if(!Number.isSafeInteger(snapshot.version)||snapshot.version<0)throw Error('Invalid version');
 return snapshot;
}
async function start(){
 const retry=document.getElementById('retryPage');
 if(!retry||retry.disabled)return;
 window.removeEventListener('online',start);
 retry.disabled=true;
 const status=document.getElementById('loadStatus');
 status.textContent='Checking the latest report…';
 let loaded=false;
 try{
   const initial=await readBoard('?initial=1');
   if(!initial.seedObject||!Array.isArray(initial.reports))throw Error('No snapshot');
   loaded=true;
   document.documentElement.classList.remove('booting');
   showDashboard(initial,initial.seedObject);
   document.getElementById('pagesLoad').remove();
 }catch{
   document.documentElement.classList.add('booting');
   retry.hidden=false;retry.disabled=false;
   if(loaded){
     // Never reinitialise a partially rendered dashboard with duplicate listeners.
     status.textContent='Couldn’t display the dashboard. Reload to try again.';
     retry.onclick=()=>location.reload();
     return;
   }
   status.textContent='Couldn’t verify the latest figures. We’ll retry when you reconnect.';
   retry.onclick=start;
   window.addEventListener('online',start,{once:true});
 }
}
start();
function showDashboard(initial,seedObject){

'use strict';
// Appearance stays on this device and never enters a report or shared URL.
;(()=>{
 const key='district.ticker.theme',button=document.getElementById('themeSwitch');
 const meta=document.querySelector('meta[name="theme-color"]');
 let choice;
 try{choice=localStorage.getItem(key)}catch{}
 function paint(){
   const dark=choice==='dark';
   document.documentElement.dataset.theme=dark?'dark':'light';
   button.setAttribute('aria-pressed',String(dark));
   button.title=dark?'Switch to light mode':'Switch to dark mode';
   meta?.setAttribute('content',dark?'#11101c':'#f6f6fa');
 }
 button.onclick=()=>{
   choice=document.documentElement.dataset.theme==='dark'?'light':'dark';
   try{localStorage.setItem(key,choice)}catch{}
   paint();
 };
 paint();
})();
const seed=seedObject.seed;
const inc=seedObject.inc;
const stops=[61260,64800,68400,72000,75600,79200,82800,86400];
const rates=inc.map((v,i)=>v/(stops[i+1]-stops[i]));
const integral=t=>rates.reduce((v,r,i)=>v+r*Math.max(0,Math.min(stops[i+1],t)-stops[i]),0);
function project(anchor,t){
  if((anchor.d||18)>18)return scaledProjection(anchor,t);
  t=Math.max(anchor.t,Math.min(86400,t));
  const base=integral(anchor.t);
  const count=anchor.count+Math.round(integral(t)-base);
  return {count,mtd:anchor.mtd+count-anchor.count,close:anchor.count+Math.round(integral(86400)-base),rate:t>=86400?0:rates[stops.findIndex(x=>x>t)-1]};
}
function crossingTime(a,target){
 if(a.count>=target)return a.t;
 if(project(a,86400).close<target)return null;
 let lo=a.t,hi=86400;
 while(lo<hi){
   const mid=Math.floor((lo+hi)/2);
   if(project(a,mid).count>=target)hi=mid;else lo=mid+1;
 }
 return lo;
}
const morning=t=>Number.isFinite(t)&&t>=0&&t<=36000;
const shortDate=d=>d>31?(d-31)+' Jan':d+' Dec';
const longDate=d=>shortDate(d)+(d>31?' 2027':' 2026');
const isoDate=d=>(d>31?'2027-01-':'2026-12-')+String(d>31?d-31:d).padStart(2,'0');
const fullMonth=d=>d>31?'January':'December';
const editorDate=d=>(d>31?d-31:d)+' '+fullMonth(d)+(d>31?' 2027':' 2026');
const mtdGoal=d=>d>31?janGoalTotal():monthGoal;
const mtdGoalLabel=d=>d>31?lakhs(janGoalTotal())+' 1–10 Jan plan':'7.25 Cr';
const priorMtdFloor=d=>d===32?0:floorThrough(d-1);
// UI
const $=id=>document.getElementById(id);
const fmt=new Intl.NumberFormat('en-IN').format, lakhs=n=>(n/1e5).toFixed(2)+'L';
const pad=n=>String(n).padStart(2,'0');
const hms=t=>[Math.floor(t/3600)%24,Math.floor(t/60)%60,t%60];
const hhmm=t=>hms(t).slice(0,2).map(pad).join(':');
function timeLabel(t,seconds=false){
  const [h,m,s]=hms(t);
  return (h%12||12)+((m||seconds)?':'+pad(m):'')+(seconds?':'+pad(s):'')+(h>=12?' PM':' AM');
}
const history18=seedObject.history18.map(([m,n])=>[m*60,n]);
const history17=seedObject.history17.map(([m,n])=>[m*60,n]);
const day=Date.parse('2026-12-18T00:00:00+05:30'),storageKey='district.ticker.dec18.2026.v1';
const calendarToday=()=>Math.max(18,Math.min(42,18+Math.floor((Date.now()-day)/86400000)));
let selectedDay=Math.min(41,calendarToday()),lastDay=calendarToday(),allReports=[],extra=[],anchor=null,goal=seedObject.initialGoal,lastTick=-1;
const secondsIST=()=>Math.floor((Date.now()-day)/1000)-(selectedDay-18)*86400;
const now=()=>Math.min(86400,Math.max(anchor?.t||0,secondsIST()));
const dayOf=r=>r.d??18;
const latestFor=d=>allReports.findLast(r=>dayOf(r)===d)??(d===18?seed:null);
const dailyBase=()=>{
 if(selectedDay===32)return 0;
 const last=latestFor(selectedDay),before=latestFor(selectedDay-1);
 return Number.isSafeInteger(last?.mtd)?last.mtd-last.count:before?.t===86400?before.mtd:null;
};
// Sum at most one snapshot per day. Never treat a partial close as final.
function floorThrough(d){
 let total=d>=32?0:seed.mtd-seed.count;
 for(let i=d>=32?32:18;i<=d;i++){
   const r=latestFor(i);
   if(r)total=r.mtd??(total+r.count);
 }
 return total;
}
function previousGap(d){
 for(let i=d-1;i>=(d>31?32:18);i--){
   const last=latestFor(i);
   if(!last||last.t!==86400)return i;
   if(last.mtd!==null)break;
 }
 return d-1;
}
$('seeMtd').onclick=()=>{
 const details=$('mathDetails');
 details.open=!!anchor;
 selectTab($('tabDec'));
 const summary=details.querySelector('summary');
 summary.setAttribute('aria-describedby','mtdMath');
 summary.focus({preventScroll:true});
 details.scrollIntoView?.({block:'center'});
};
const sourcedMtd=r=>Number.isSafeInteger(r?.reportedMtd)?r.reportedMtd:r?.mtd;
const showsMath=r=>!!r&&(morning(r.t)||r.source==='daily'||r.source==='corrected'||r.mtd!==null);
function closeAction(pending){
 $('seeMtd').hidden=!$('decPage').hidden||!showsMath(anchor);
 $('seeMtd').textContent=anchor?'See calculation':'Compare targets';
 $('addClose').hidden=!pending;
 if(!pending)return;
 const gap=previousGap(selectedDay);
 $('addClose').textContent='Enter '+shortDate(gap)+' close';
 $('addClose').onclick=()=>{goDay(gap);openEditor(true)};
}
function valid(a){
 return !!a&&[dayOf(a),a.t,a.count].every(Number.isSafeInteger)&&dayOf(a)>=18&&dayOf(a)<=41&&
 (dayOf(a)!==32||(a.mtd===a.count&&(a.reportedMtd==null||a.reportedMtd===a.count)))&&
 a.t>=0&&a.t<=86400&&a.t%60===0&&a.count>=0&&a.count<=99999999&&
 (a.mtd===null?(dayOf(a)>18&&morning(a.t)):(Number.isSafeInteger(a.mtd)&&a.mtd>=a.count&&a.mtd<1e9))&&
 (dayOf(a)>18||(a.t>=seed.t&&a.count>=seed.count&&a.mtd!==null));
}
let referenceDay=17,refPoints=history17,priorDay=17,priorLine=history17;
const lateAt=(d,r)=>d===calendarToday()&&d<=41&&r?.t!==86400&&Math.floor((Date.now()-day)/1000)-(d-18)*86400-(r?.t||0)>=4500;
const overdue=()=>lateAt(selectedDay,anchor);
// Compare only recorded points or short, bracketed intervals. A synthetic
// zero at midnight and an inferred close cannot stand in for observations.
function observedAt(line,t){
 const i=line.findIndex(([time])=>time>=t);
 if(i<0)return null;
 if(line[i][0]===t)return line[i][1];
 if(i===0||line[i][0]-line[i-1][0]>9000)return null;
 return interp(line,t);
}
const atPrior=t=>observedAt(priorLine,t);
const inferredClose=r=>r?.source==='balance';
const countBasis=()=>inferredClose(anchor)?' inferred':reported?' reported':' estimated';
// Historical CSV posts are view-only. A zero in the opens column means
// session data only. Never feed posting times to the model or to the editor.
// [Dec date, IST minute posted, daily opens, sessions, previous, yesterday, last week]
const csvPosts=seedObject.csvPosts??[];
// Exact IST as-of minutes from the later export. No MTD or derived opens.
// Use one export at a time. Replays before upload retain the old posting times.
const csvReadings=seedObject.csvReadings??[];
const csvAvailable=()=>version>=75&&Date.now()>=Date.UTC(2026,11,24,6,15,44);
const exactCsv=()=>csvReadings.length>0&&version>=116&&Date.now()>=Date.UTC(2026,11,27,8,40);
const csvSeries=()=>exactCsv()?csvReadings:csvPosts;
const csvLabel=()=>exactCsv()?'CSV reading':'CSV post';
function csvHistory(d=selectedDay,includeTail=false){
 if(d<21||d>27||!csvAvailable())return [];
 const saved=allReports.filter(r=>dayOf(r)===d);
 const rows=[];
 for(const [date,minute,count] of csvSeries()){
   if(date!==d||!count)continue;
   const t=minute*60,h=Math.floor(t/3600);
   // Never displace an existing slot, even if the exact minute differs.
   if(saved.some(r=>Math.floor(r.t/3600)===h))continue;
   const next=saved.find(r=>r.t>t);
   const floor=Math.max(saved.findLast(r=>r.t<t)?.count??0,rows.at(-1)?.[1]??0);
   if(count<floor)continue;
   if(next?count<=next.count:includeTail&&exactCsv())rows.push([t,count]);
 }
 return rows;
}
// Keep newer CSV readings out of the saved series and its forecast horizon.
function renderCsvPreview(){
 $('csvPreview')?.remove();
 if(!exactCsv())return;
 const points=csvHistory(selectedDay,true).filter(([t])=>t>(anchor?.t??-1));
 if(!points.length)return;
 const box=document.createElement('details'),summary=document.createElement('summary');
 box.id='csvPreview';box.className='mini';box.style.cssText='order:4;flex:none;width:100%;min-width:0;margin-top:12px';
 const [t,n]=points.at(-1);
 summary.textContent='CSV preview · '+fmt(n)+' opens at '+timeLabel(t)+' IST';
 summary.style.cssText='text-align:left;line-height:1.6;color:var(--ink);padding:6px 0';
 box.append(summary);
 const info=document.createElement('p');
 info.textContent='Daily unique opens from the file. Saved totals and forecasts are unchanged.';
 box.append(info);
 const table=document.createElement('table');
 table.setAttribute('aria-label',shortDate(selectedDay)+' CSV preview');
 table.style.cssText='width:100%;font-variant-numeric:tabular-nums;line-height:1.8';
 const head=table.createTHead().insertRow(),body=table.createTBody();
 for(const label of ['Time (IST)','Opens']){const th=document.createElement('th');th.scope='col';th.style.textAlign=label==='Opens'?'right':'left';th.textContent=label;head.append(th)}
 for(const [time,count] of points.reverse()){
   const row=body.insertRow();row.insertCell().textContent=timeLabel(time);const total=row.insertCell();total.style.textAlign='right';total.textContent=fmt(count);
 }
 box.append(table);$('reportHours').after(box);
}
function displayedHistory(points){
 const posts=csvHistory();
 return posts.length?points.concat(posts).sort((a,b)=>a[0]-b[0]):points;
}
function chartHistory(){return displayedHistory(measuredPoints(selectedDay))}
function postedAt(t){return csvHistory().some(([time])=>time===t)}
function measuredPoints(d){
 if(d===17)return history17.slice(1);
 const actual=allReports.filter(r=>dayOf(r)===d&&!inferredClose(r)).map(r=>[r.t,r.count]);
 return d===18?history18.slice(1).concat(actual):actual;
}
function sourceName(r){
 return r?.source==='published'?'All Cities CSV':r?.source==='scheduled'?'Scheduled import':r?.source==='daily'?'Daily update':r?.source==='corrected'?'Corrected':r?.source==='balance'?'From MTD':r?.source==='slack'?'Slack':r?.source==='import'?'Imported':r?'Manual':'Report';
}

// Only original reports can supply features and reference curves in a past
// replay. Imported end-of-day totals may be scored as outcomes, never inputs.
const reliableClose=r=>r?.t===86400&&r.count>0&&(!r.source||['daily','manual','corrected'].includes(r.source));
const hasClose=r=>reliableClose(r)||r?.source==='published'&&r.t===86400;
// Use only complete observed days. A close inferred from MTD cannot train or
// anchor the daily curve, nor can an interpolated gap larger than 150 minutes.
function usableReference(line){
 if(line.length<9||line[1][0]>28800||line.at(-1)[0]!==86400||interp(line,28800)<line.at(-1)[1]*.02)return false;
 return line.every(([t,n],i)=>Number.isFinite(n)&&n>=0&&(!i||
   (t>line[i-1][0]&&t-line[i-1][0]<=9000&&n>=line[i-1][1])));
}
// Estimate the pace inside a missed hour on a previously confirmed reference
// day only. The harmonic slopes keep the cubic between the two measured counts.
function gapPoint(left,start,end,right,t){
 if(!left||!right||left[0]===0||t<start[0]||t>=end[0])return null;
 const a=start[0]-left[0],b=end[0]-start[0],c=right[0]-end[0];
 if(b<5400||b>9000||Math.min(a,c)<1800||Math.max(a,c)>5400)return null;
 const before=(start[1]-left[1])/a,pace=(end[1]-start[1])/b,after=(right[1]-end[1])/c;
 if(Math.min(before,pace,after)<=0)return null;
 const slope=(h,k,r,s)=>3*(h+k)/((h+2*k)/r+(2*h+k)/s);
 const p=slope(a,b,before,pace)-pace,q=slope(b,c,pace,after)-pace;
 const u=(t-start[0])/b,v=1-u;
 const count=Math.round(start[1]+b*u*(pace+v*(v*p-u*q)));
 const rate=pace+v*(1-3*u)*p+u*(3*u-2)*q;
 return {count,rate};
}
// Withhold one real reading at a time. A separate hour must supply each test.
// Keep linear interpolation on sparse days or if error or bias fails to improve.
function gapCheck(line){
 const hours=new Set();
 let abs=0,straight=0,bias=0,linearBias=0;
 for(let i=2;i+2<line.length;i++){
   const [t,actual]=line[i],hour=Math.floor(t/3600);
   if(hours.has(hour))continue;
   const start=line[i-1],end=line[i+1];
   const test=gapPoint(line[i-2],start,end,line[i+2],t);
   if(!test)continue;
   const e=test.count-actual,l=interp([start,end],t)-actual;
   abs+=Math.abs(e);straight+=Math.abs(l);bias+=e;linearBias+=l;
   hours.add(hour);
 }
 return {n:hours.size,abs,straight,bias,linearBias,
   use:hours.size>=12&&straight>0&&abs<=.9*straight&&Math.abs(bias)<=Math.abs(linearBias)};
}
function referenceGap(ref,t){
 if(!ref.smooth)return null;
 const l=ref.line,i=l.findIndex(point=>point[0]>t);
 return i>=2&&i+1<l.length?gapPoint(l[i-2],l[i-1],l[i],l[i+1],t):null;
}
const referenceFor=(()=>{
 let snapshot=null,refs=new Map();
 return d=>{
   if(snapshot!==allReports){snapshot=allReports;refs.clear()}
   if(!refs.has(d)){
     let day=17,line=history17;
     for(let k=d-1;k>=18;k--){
       if(!reliableClose(latestFor(k)))continue;
       const curve=samples(k);
       if(usableReference(curve)){day=k;line=curve;break}
     }
     // Only the older-day fallback uses this curve. Preserve the immediate
     // prior-day model, the unmodified simple comparator and the raw history.
     const smooth=day>=18&&day<d-1&&
       !allReports.some(r=>dayOf(r)===day&&r.source==='corrected')&&
       line.some(([t],i)=>i&&t-line[i-1][0]>=5400)&&gapCheck(line).use;
     refs.set(d,{day,line,smooth});
   }
   return refs.get(d);
 };
})();
const hasForecast=a=>!!a&&Number.isInteger(dayOf(a))&&dayOf(a)>=18&&dayOf(a)<=41&&
 Number.isSafeInteger(a.count)&&a.count>0&&Number.isInteger(a.t)&&a.t<86400&&
 (dayOf(a)===18?a.t>=seed.t:a.t>=28800);
function scaledProjection(a,t){
 const hold=()=>({count:a.count,mtd:a.mtd,close:a.t===86400?a.count:null,rate:0});
 if(!hasForecast(a))return hold();
 t=Math.max(a.t,Math.min(t,86400));
 const learned=learnedForecast(a,t);if(learned)return learned;
 const ref=referenceFor(dayOf(a)),line=ref.line;
 const at=referenceGap(ref,a.t)?.count??interp(line,a.t);
 if(!(at>0))return hold();
 const point=referenceGap(ref,t),factor=a.count/at;
 const count=Math.max(a.count,Math.round((point?.count??interp(line,t))*factor));
 const right=line.findIndex(row=>row[0]>t),left=right-1;
 const rate=point?factor*point.rate:right<1?0:factor*(line[right][1]-line[left][1])/(line[right][0]-line[left][0]);
 return {count,mtd:morning(a.t)||a.mtd===null?a.mtd:a.mtd+count-a.count,close:Math.max(count,Math.round(line.at(-1)[1]*factor)),rate};
}
// A late reading may inform campaign projections only. Never post it as MTD.
function carryClose(r){
 if(!hasForecast(r)||r.t<72000)return null;
 const {close}=project(r,86400);
 return Number.isSafeInteger(close)&&close>=r.count?close:null;
}
// One-feature ridge regression. Estimate only the additional value of recent
// daily-unique momentum over the cumulative pace; never sum session counts.
const fitOpenPace=(()=>{
 const horizon=10800;
 let snapshot=null,cache=new Map();
 // Unrounded linear interpolation preserves continuity of the running estimate.
 function value(points,t){
   let lo=0,hi=points.length-1;
   if(t<=points[lo][0])return points[lo][1];
   if(t>=points[hi][0])return points[hi][1];
   while(hi-lo>1){const k=(lo+hi)>>1;if(points[k][0]<=t)lo=k;else hi=k}
   const x=points[lo],y=points[hi];
   return x[1]+(y[1]-x[1])*(t-x[0])/(y[0]-x[0]);
 }
 function covered(line,start,end){
   if(line.length<2||line[1][0]>start||line.at(-1)[0]<end)return false;
   for(let k=1;k<line.length&&line[k-1][0]<end;k++){
     if(line[k][0]>start&&line[k][0]-line[k-1][0]>9000)return false;
   }
   return true;
 }
 function inputs(line,ref,t,n){
   if(t<28800||t>=86400||n<=0||!covered(line,t-horizon,t)||!covered(ref,t-horizon,t))return null;
   const at=value(ref,t),den=at-value(ref,t-horizon);
   if(!(den>0&&at>0))return null;
   const base=n/at,recent=(n-value(line,t-horizon))/den;
   if(!(base>0&&recent>=0&&recent<=base*3))return null;
   return {at,base,delta:recent-base};
 }
 function calculate(a){
   const d=dayOf(a);
   let n=0,p=0,v=0,baseAbs=0,modelAbs=0,features=null,used=null;
   let intervals=0,actualError=0,simpleError=0;
   const days=new Set();
   const coefficient=()=>Math.max(0,Math.min(.5,-p/(v+1e9)));
   const gate=()=>n>=6&&modelAbs<baseAbs?coefficient():0;
   for(let dayNum=18;dayNum<=d;dayNum++){
     const active=dayNum===d;
     if(!active&&!reliableClose(latestFor(dayNum)))continue;
     const source=referenceFor(dayNum);
     // Across a missing or unreliable prior day, fall back to simple pacing.
     if(source.day===dayNum-1){
       const ref=source.line;
       const line=active?samples(dayNum).filter(([t])=>t<a.t):samples(dayNum);
       if(active&&(a.t<86400||reliableClose(a)))line.push([a.t,a.count]);
       for(let i=1;i<line.length-1;i++){
         const [t,count]=line[i],[nextT,nextCount]=line[i+1];
         if(nextT-t<1200||nextT-t>9000||!covered(ref,t,nextT))continue;
         const f=inputs(line,ref,t,count);if(!f)continue;
         const change=value(ref,nextT)-f.at;
         const e=count+f.base*change-nextCount,x=f.delta*change;
         // Replay the exact deployed switch with only earlier outcomes.
         // The 18th used fixed evening rates, so it is warm-up only.
         if(dayNum>18&&covered(ref,t,86400)){
           const at=interp(ref,t),next=interp(ref,nextT),w=gate();
           const simple=Math.round(next*(count/at));
           const forecast=w?Math.round(count+f.base*(next-at)+w*f.delta*(next-at)):simple;
           actualError+=Math.abs(forecast-nextCount);
           simpleError+=Math.abs(simple-nextCount);intervals++;days.add(dayNum);
         }
         // Candidate losses govern eligibility only, separate from public MAE.
         baseAbs+=Math.abs(e);modelAbs+=Math.abs(e+coefficient()*x);
         p+=e*x;v+=x*x;n++;
       }
       if(active&&covered(ref,a.t,86400)){
         features=inputs(line,ref,a.t,a.count);
         used=ref;
       }
     }
   }
   return {n:intervals,days:days.size,mae:intervals?actualError/intervals:null,baseMae:intervals?simpleError/intervals:null,
     weight:features?gate():0,referenceDay:referenceFor(d).day,features,ref:used};
 }
 return function(a){
   if(!a||!Number.isInteger(dayOf(a))||dayOf(a)<=18||dayOf(a)>41||!Number.isInteger(a.t)||a.t<0||a.t>86400)
     return {n:0,days:0,mae:null,baseMae:null,weight:0,referenceDay:17};
   if(snapshot!==allReports){snapshot=allReports;cache.clear()}
   const k=[dayOf(a),a.t,a.count,a.source].join('/');
   if(!cache.has(k)){
     if(cache.size>64)cache.clear();
     cache.set(k,calculate(a));
   }
   // The counter can follow the curve. The as-of forecast never changes
   // just because wall time advances or the user switches dashboard days.
   return cache.get(k);
 };
})();
function modelEvidence(a){
 const {n,days,mae,baseMae}=fitOpenPace(a);
 return {n,days,mae,baseMae};
}
function learnStatus(a){
 const {n,mae,baseMae,weight,referenceDay}=fitOpenPace(a);
 return {n,mae,baseMae,weight,referenceDay};
}
function learnedForecast(a,t){
 if(!hasForecast(a))return null;
 const {weight,features:f,ref}=fitOpenPace(a);
 if(!weight||!f||!ref)return null;
 const end=Math.min(a.t+10800,86400);
 const val=x=>interp(ref,x);
 const at=val(a.t),extra=weight*f.delta;
 const countAt=x=>Math.round(a.count+f.base*(val(x)-at)+extra*(val(Math.min(x,end))-at));
 t=Math.max(a.t,Math.min(t,86400));
 const count=countAt(t),j=ref.findIndex(([u])=>u>t);
 const rate=j<1?0:(f.base+(t<end?extra:0))*(ref[j][1]-ref[j-1][1])/(ref[j][0]-ref[j-1][0]);
 return {count,rate,close:countAt(86400),mtd:a.mtd==null||morning(a.t)?a.mtd:a.mtd+count-a.count};
}

function samples(d){
 const points=allReports.filter(a=>dayOf(a)===d).map(a=>[a.t,a.count]);
 return d===18?history18.concat(points):points[0]?.[0]===0?points:[[0,0],...points];
}
const goalKey=()=>storageKey+'.goal.'+selectedDay;
// Original restores the daily plan for this visit without erasing a saved personal choice.
const originalForVisit=new Set();
function syncDailyChoice(){
 const adjusted=showingAdjusted(),personal=!adjusted&&goal!==plannedCount(selectedDay);
 $('dayOriginal').setAttribute('aria-pressed',String(!adjusted&&!personal));
 if(!adjusted)$('dayBasisLabel').textContent=personal?'Personal goal':'Daily goals';
}
// Adjustments are session-only and can never replace a personal daily goal.
function persist(){if(!showingAdjusted())try{localStorage.setItem(goalKey(),String(goal))}catch(_){}}
function syncGoalControls(){
 const enabled=showingAdjusted(),nerd=document.body.classList.contains('nerd');
 $('dailyBasis').hidden=!nerd||!$('decPage').hidden;
 $('goalAdjustments').hidden=$('adjustmentMethod').hidden=!enabled;
 $('weekPanel').classList.toggle('comparing',enabled);
 for(const prefix of ['day','view','calendar']){
   $(prefix+'Original').setAttribute('aria-pressed',String(!enabled));
   $(prefix+'Adjusted').setAttribute('aria-pressed',String(enabled));
 }
 syncDailyChoice();
 if(!enabled){
   $('planPreview').checked=false;$('planPreview').disabled=true;$('planPreviewLabel').hidden=true;
   $('periodBasis').disabled=true;$('periodBasis').value='month';
   $('carryCopy').textContent=$('carryTitle').textContent='';

 }
}
function setDailyGoal(){
 const plan=plannedCount(selectedDay),enabled=showingAdjusted();
 const el=$('goal');
 syncGoalControls();
 el.disabled=enabled;
 if(enabled){
   const model=buildCampaign(selectedDay,null,false,1,wholePeriod);
   goal=model.rows[selectedDay].adjusted;
   el.innerHTML='<option value="'+goal+'">'+(goal?lakhs(goal)+' · '+adjustmentLabel(goal-plan):'Covered')+'</option>';
   $('dayBasisLabel').textContent=model.across?'Campaign goals':'Monthly goals';
 }else{
   const options=[...new Set([plan,...seedObject.goalChoices])].sort((a,b)=>a-b);
   goal=plan;
   try{
     const saved=localStorage.getItem(goalKey())||(selectedDay===18?localStorage.getItem(storageKey+'.selectedGoal'):null);
     if(anchor&&!originalForVisit.has(selectedDay)&&options.includes(Number(saved)))goal=Number(saved);
   }catch(_){}
   el.innerHTML=options.map(n=>'<option value="'+n+'">'+lakhs(n)+(n===plan?' · Plan':' · Personal')+'</option>').join('');
   $('dayBasisLabel').textContent='Daily goals';
 }
 el.value=String(goal);syncDailyChoice();
}
function refreshGoalView(){
 setDailyGoal();bookKey='';tick(true);
 // Clear previously rendered advanced values even when the campaign tab is off screen.
 if($('decPage').hidden&&book&&!showingAdjusted())updateMonth(hasForecast(anchor)?project(anchor,86400):null,true);
}
function toggleGoals(enable){
 if(!document.body.classList.contains('nerd'))return;
 adjustedView=enable;
 if(!enable){previewPlan=false;wholePeriod=false}
 refreshGoalView();
}
const shortDateControl=window.matchMedia?.('(max-width:410px)');
function formatDateSelect(){
 for(const opt of $('dateSelect').options){
  const d=Number(opt.value);
  opt.textContent=shortDate(d)+(d===calendarToday()&&!shortDateControl?.matches?' · Today':'');
 }
}
shortDateControl?.addEventListener?.('change',formatDateSelect);
// Use the time of the cumulative reading, never the associated session hour.
// Only the selected day and its two most recent predecessors are shown.
function reportCoverage(d){
 const due=d<calendarToday()?23:Math.min(23,Math.floor((secondsIST()-900)/3600));
 const saved=new Set(allReports.filter(r=>dayOf(r)===d&&r.t<86400).map(r=>Math.floor(r.t/3600)));
 const csv=csvHistory(d,true);
 for(const [time] of csv)saved.add(Math.floor(time/3600));
 const missing=[];
 const stripes=Array.from({length:24},(_,h)=>{
   const absent=h<=due&&!saved.has(h);
   if(absent)missing.push(h);
   return '<i class="'+(absent?'absent':saved.has(h)?'received':'')+'"></i>';
 }).join('');
 const spans=[];
 for(let i=0;i<missing.length;i++){
   const start=missing[i];
   while(missing[i+1]===missing[i]+1)i++;
   spans.push(timeLabel(start*3600)+(missing[i]===start?'':' – '+timeLabel(missing[i]*3600)));
 }
 const last=latestFor(d);
 const close=d<calendarToday()&&!hasClose(last);
 return {d,missing,labels:spans.join(', '),stripes,count:saved.size,csvCount:csv.length,close,inferred:inferredClose(last)};
}
function renderCoverage(){
 const panel=$('gapReview'),jump=$('reviewGaps');
 const days=[];
 if(anchor&&version>=0&&$('shared').dataset.level!=='warn'){
   for(let d=selectedDay;d>=Math.max(19,selectedDay-2);d--){
     const row=reportCoverage(d);
     if(row.missing.length||row.close)days.push(row);
   }
 }
 panel.hidden=jump.hidden=!days.length;
 $('trendCoverage').textContent='';
 if(panel.hidden||panel.dataset.day!==String(selectedDay))panel.open=false;
 panel.dataset.day=String(selectedDay);
 if(!days.length){$('gapDays').replaceChildren();return}
 const hours=days.reduce((n,r)=>n+r.missing.length,0),closes=days.filter(r=>r.close).length;
 const first=days[days.length-1].d,last=days[0].d;
 const span=first===last?shortDate(last):shortDate(first)+' – '+shortDate(last);
 $('gapKind').textContent=[span,hours?hours+' missing open report'+(hours===1?'':'s'):'',closes?closes+' pending close'+(closes===1?'':'s'):''].filter(Boolean).join(' · ');
 const current=days.find(r=>r.d===selectedDay);
 const n=current?.missing.length;
 if(n)$('trendCoverage').textContent=n+' missing hourly report'+(n===1?'':'s');
 $('gapLink').textContent=n?n+' missing open report'+(n===1?'':'s')+(selectedDay===calendarToday()?' today':' on '+shortDate(selectedDay)):'Review report gaps';
 const active=document.activeElement?.dataset?.repair;
 $('gapDays').innerHTML=days.map(({d,missing,labels,stripes,count,csvCount,close,inferred})=>{
   const action=(kind,name)=>'<button type="button" title="Open the protected editor" data-repair="'+d+'-'+kind+'" aria-label="'+name+' for '+shortDate(d)+'">'+name+'</button>';
   const state=close?(inferred?'Close inferred from MTD':'Daily close pending'):'';
   return '<div class="coverageRow"><div><h3>'+shortDate(d)+(d===calendarToday()?' · Today':'')+
    '<span>'+(csvCount?(count-csvCount)+' saved · '+csvCount+' from CSV':count+' open report'+(count===1?'':'s')+' saved')+'</span></h3><div class="hourStripe" aria-hidden="true">'+stripes+'</div>'+
    '<p>'+[labels?'No snapshot at '+labels:'',state].filter(Boolean).join(' · ')+'</p><p class="sessionCoverNote">'+sessionSummary(d)+'</p></div><div class="repairActions">'+
    (missing.length?action('hours','Paste hours'):'')+(close?action('close','Paste close'):'')+'</div></div>';
 }).join('');
 if(active)(Array.from($('gapDays').querySelectorAll('button')).find(b=>b.dataset.repair===active)||panel.querySelector('summary')).focus({preventScroll:true});
}
function showTrend(open){
 $('trendToggle').setAttribute('aria-expanded',String(open));
 if(open)fitPlot();
}
$('trendToggle').onclick=()=>showTrend($('trendToggle').getAttribute('aria-expanded')!=='true');
$('reviewGaps').onclick=()=>{
 if(!document.body.classList.contains('nerd'))showTrend(true);
 const panel=$('gapReview');panel.open=true;
 panel.querySelector('summary').focus({preventScroll:true});
 panel.scrollIntoView?.({block:'center'});
};
$('gapDays').onclick=e=>{
 const id=e.target.closest('button')?.dataset.repair;
 if(!id||$('shared').dataset.level==='warn')return;
 const [date,kind]=id.split('-'),d=Number(date);
 if(!Number.isInteger(d)||d<19||d>selectedDay)return;
 const row=reportCoverage(d),eod=kind==='close';
 if(eod?!row.close:!row.missing.length)return;
 if(d!==selectedDay)goDay(d);
 openEditor(eod,{...row,eod});
};
let lastCoverageKey='';
function renderReportHours(){
 const due=Math.floor((secondsIST()-900)/3600);
 const key=[selectedDay,calendarToday(),version,due,Math.floor(secondsIST()/3600),anchor?.t,$('shared').dataset.level].join('/');
 if(lastCoverageKey===key)return;
 lastCoverageKey=key;
 renderCoverage();
 drawSessions();
 const hours=$('reportHours');
 hours.hidden=selectedDay!==calendarToday()||selectedDay===18||!anchor;
 if(!hours.hidden){
   const stamps=new Set(extra.filter(r=>r.t<86400).map(r=>Math.floor(r.t/3600)));
   const posted=new Set(csvHistory(selectedDay,true).map(([t])=>Math.floor(t/3600)));
   for(const h of posted)stamps.add(h);
   const newest=Math.max(-1,...stamps);
   hours.title=stamps.size+' of 24 hourly snapshots · View report health';
   hours.setAttribute('aria-label',hours.title);
   hours.innerHTML=Array.from({length:24},(_,h)=>'<span class="'+(h===newest?'latest':stamps.has(h)?'logged':h<=due?'missing':'')+'" title="'+pad(h)+':00 IST · '+(posted.has(h)?csvLabel():stamps.has(h)?'Saved':h<=due?'Missing':'Pending')+'"></span>').join('');
 }
}
// Fixed evening checkpoints, one eligible pair per day. This is a
// retrospective replay of the saved series, never a log of issued forecasts.
function closeReplay(cut,hour){
 const errors=[],simple=[];
 let confirmed=0;
 for(let d=19;d<=Math.min(cut,calendarToday()-1);d++){
   const final=latestFor(d);
   if(!hasClose(final))continue;
   confirmed++;
   const start=hour*3600;
   const row=allReports.findLast(r=>dayOf(r)===d&&r.t>=start&&r.t<=start+900);
   if(!hasForecast(row)||row.source==='corrected')continue;
   const ref=referenceFor(d).line,at=interp(ref,row.t);
   const close=project(row,86400).close;
   if(!Number.isFinite(close)||!at)continue;
   errors.push(close-final.count);
   simple.push(Math.round(ref.at(-1)[1]*(row.count/at))-final.count);
 }
 const n=errors.length;
 const mean=(values,abs=false)=>n?Math.round(values.reduce((v,x)=>v+(abs?Math.abs(x):x),0)/n):null;
 return {n,confirmed,mae:mean(errors,true),bias:mean(errors),base:mean(simple,true),baseBias:mean(simple)};
}
// Read-only forecast evaluation. An hourly CSV posting time is never a cutoff.
// Both the matched replay and the evening trial use saved daily unique counts.
const replayPoint=r=>hasForecast(r)&&!['corrected','balance','published'].includes(r.source);
function errorStats(errors){
 const mean=f=>errors.length?Math.round(errors.reduce((s,x)=>s+f(x),0)/errors.length):null;
 return {n:errors.length,mae:mean(Math.abs),bias:mean(x=>x),low:errors.filter(x=>x<0).length};
}
function cutoffReview(a){
 if(!replayPoint(a)||dayOf(a)<=19)return null;
 const exact=[],near=[];
 let days=0;
 for(let d=19;d<Math.min(dayOf(a),calendarToday());d++){
   const actual=latestFor(d);
   if(!hasClose(actual))continue;
   days++;
   // Last report by this clock time, never an observation after it.
   const r=allReports.findLast(x=>dayOf(x)===d&&x.t<=a.t);
   if(!replayPoint(r)||a.t-r.t>900)continue;
   const err=project(r,86400).close-actual.count;
   near.push(err);
   if(r.t===a.t)exact.push(err);
 }
 const match=exact.length>=2;
 return {...errorStats(match?exact:near),days,exact:exact.length,match};
}
function referenceGapNote(a){
 if(!hasForecast(a)||dayOf(a)<=18)return '';
 const ref=referenceFor(dayOf(a)),line=ref.line;
 if(!referenceGap(ref,a.t))return '';
 const i=line.findIndex(([t])=>t>a.t);
 if(a.t===line[i-1][0])return '';
 return 'The '+shortDate(ref.day)+' reference has a gap from '+timeLabel(line[i-1][0])+' to '+timeLabel(line[i][0])+' IST. We estimate the pace inside it from the readings on both sides. ';
}
function cutoffNote(a){
 const s=cutoffReview(a);
 if(!s||s.n<2)return 'Too few past closes with a similar report time to judge this estimate.';
 const at=(s.match?'At ':'In the 15 minutes up to ')+timeLabel(a.t)+' IST';
 const direction=s.low===s.n?(s.n===2?' Both ran low.':' All ran low.'):s.bias===0?'':(' Estimates averaged '+fmt(Math.abs(s.bias))+(s.bias<0?' low.':' high.'));
 return at+', '+s.n+' of '+s.days+' confirmed days had a matching report. Average absolute miss was '+fmt(s.mae)+' opens.'+direction;
}

// Experimental only. Fit a bounded ridge slope to next-reading residuals.
// Freeze it before each date. No close, goal or session count is a feature.
function eveningTrial(cut,scoreFrom=19){
 let xx=.25,xy=0,pairs=0,estimate=null,changed=0;
 const live=[],simple=[],trial=[],days=new Set(),trainingDays=new Set();
 const cap=(v,m)=>Math.max(-m,Math.min(m,v));
 const adjacent=(u,v)=>u&&v&&Math.floor(v.t/3600)===Math.floor(u.t/3600)+1&&
   v.t-u.t>=1800&&v.t-u.t<=5400&&v.count>=u.count;
 for(let d=19;d<=Math.min(cut,calendarToday(),41);d++){
   const slope=pairs>=4&&trainingDays.size>=2?cap(Math.max(0,xy/xx),.2):0;
   const last=latestFor(d);
   const scored=d>=scoreFrom&&d<calendarToday()&&hasClose(last);
   const ref=referenceFor(d).line,at=t=>interp(ref,t);
   // One observation per clock hour so repeated imports carry no extra weight.
   const slots=new Map();
   for(const r of allReports)if(dayOf(r)===d&&r.t>=68400&&r.t<86400)slots.set(Math.floor(r.t/3600),r);
   for(let h=20;h<=23;h++){
     const a=slots.get(h),prev=slots.get(h-1),next=slots.get(h+1);
     if(!replayPoint(a)||!(at(a.t)>0))continue;
     const active=project(a,86400).close,scale=a.count/at(a.t);
     let candidate=active;
     if(replayPoint(prev)&&adjacent(prev,a)&&at(a.t)>at(prev.t)){
       const delta=cap((a.count-prev.count)/((at(a.t)-at(prev.t))*scale)-1,.25);
       const remaining=(at(Math.min(86400,a.t+5400))-at(a.t))*scale;
       candidate=Math.max(a.count,Math.round(active+slope*delta*remaining));
       if(d===cut&&d===calendarToday()&&a===last&&slope>0)estimate=candidate;
       // Only completed pairs from earlier dates inform subsequent slopes.
       if(d<cut&&replayPoint(next)&&adjacent(a,next)&&at(next.t)>at(a.t)){
         const miss=next.count-project(a,next.t).count;
         const y=cap(miss/((at(next.t)-at(a.t))*scale),.5);
         xx+=delta*delta;xy+=delta*y;pairs++;trainingDays.add(d);
       }
     }
     if(scored){
       days.add(d);
       simple.push(Math.round(at(86400)*scale)-last.count);
       live.push(active-last.count);trial.push(candidate-last.count);
       if(active!==candidate)changed++;
     }
   }
 }
 return {days:days.size,changed,estimate,live:errorStats(live),simple:errorStats(simple),trial:errorStats(trial)};
}
function refreshEvidence(){
 const detail=$('accuracy');
 if(!detail.open||detail.hidden)return;
 const add=(id,title,copy)=>{
   let para=$(id);
   if(!para){para=document.createElement('p');para.id=id;detail.append(para)}
   const label=document.createElement('strong');label.textContent=title;
   para.replaceChildren(label,document.createElement('br'),document.createTextNode(copy));
 };
 add('matchedClose','Midnight estimate',referenceGapNote(anchor)+cutoffNote(anchor)+' Each day counts once. Late data can change this replay.');
 $('accuracyText').before($('matchedClose'));
 // Separate future checks from the dates used to develop the trial.
 const z=eveningTrial(selectedDay),since=selectedDay>=26?eveningTrial(selectedDay,25):null;
 const matched=z.trial.n&&z.changed;
 const bias=x=>x.bias===0?'on target':fmt(Math.abs(x.bias))+(x.bias<0?' low':' high');
 const line=matched?
   'Across '+z.live.n+' readings from 8 PM IST on '+z.days+' confirmed days, the average absolute miss was '+fmt(z.live.mae)+' opens for the ticker, '+fmt(z.trial.mae)+' for the trial and '+fmt(z.simple.mae)+' for simple pace. The ticker averaged '+bias(z.live)+' and the trial averaged '+bias(z.trial)+'.':
   'Too few matched readings for a comparison.';
 add('eveningCheck','Evening trial · excluded from totals',
   (z.estimate!==null?'Trial midnight estimate at '+timeLabel(anchor.t)+' IST · '+fmt(z.estimate)+' opens. ':'')+line+
   ' These are historical replays. The trial uses earlier evenings to adjust up to 5% of the next 90 minutes’ expected additions. Gaps keep the ticker estimate.');
 if(since?.days>=2){
   add('eveningFollowup','Checks since 25 Dec',
     'Average absolute miss across '+since.live.n+' readings on '+since.days+' days after development · Ticker '+fmt(since.live.mae)+' opens · Trial '+fmt(since.trial.mae)+' opens.');
 }else $('eveningFollowup')?.remove();
}
$('accuracy').addEventListener('toggle',refreshEvidence);
function showCloseReview(){
 const box=$('closeReview');
 const checkpoints=[20,22].map(hour=>({hour,...closeReplay(selectedDay,hour)}));
 const signed=n=>(n>0?'+':'')+fmt(n);
 const header='<h3>Midnight forecast vs confirmed close</h3>';
 if(!checkpoints.some(x=>x.n)){
   box.innerHTML=header+'<p>No matched evening reports and confirmed closes yet. The 18 Dec model used different rates. Inferred closes are excluded.</p>';
   return;
 }
 const cards=checkpoints.map(x=>'<p><b>'+x.hour+':15 IST · '+x.n+' of '+x.confirmed+' days</b>'+
   (x.n?'<span>Mean absolute error · '+fmt(x.mae)+'</span><span>Bias · '+signed(x.bias)+'</span><span>Simple pace · '+fmt(x.base)+' error, '+signed(x.baseBias)+' bias</span>':'No matching reports')+'</p>').join('');
 box.innerHTML=header+'<div class="checkPair">'+cards+'</div><p>Uses the latest reading in the first 15 minutes of each hour from 19 Dec. Both methods use the same cutoff. Positive bias means the estimate ran high. Corrections and late entries can change this replay.</p>';
}
let lastOverdue=false;
function setupDay(reset=true,inspectionDay=selectedDay){
 extra=allReports.filter(a=>dayOf(a)===selectedDay);
 anchor=latestFor(selectedDay);
 renderResults();
 const ref=referenceFor(selectedDay);
 refPoints=ref.line;referenceDay=ref.day;
 // Daily comparisons use yesterday's observations, independent of the forecast.
 priorDay=selectedDay-1;priorLine=measuredPoints(priorDay);
 setDailyGoal();
 $('dateSelect').innerHTML=Array.from({length:Math.min(41,calendarToday())-17},(_,i)=>i+18).reverse().map(d=>'<option value="'+d+'">'+shortDate(d)+(d===calendarToday()?' · Today':'')+'</option>').join('');
 $('dateSelect').value=String(selectedDay);
 formatDateSelect();
 $('dateSelect').disabled=$('dateSelect').options.length===1;
 $('goToday').hidden=selectedDay===Math.min(calendarToday(),41);
 $('goToday').textContent=calendarToday()>41?'Final day':'Back to today';
 $('wallDate').textContent=longDate(selectedDay);
 renderReportHours();

 $('chartDate').textContent=(anchor&&inferredClose(anchor)?'Inferred · ':'Reported · ')+shortDate(selectedDay);
 $('chartPrev').textContent=shortDate(priorDay);
 $('chartPrev').hidden=!priorLine.length;
 $('modelNote').hidden=!hasForecast(anchor);
 const blend=hasForecast(anchor)&&selectedDay>18?learnStatus(anchor).weight:0;
 $('modelNote').textContent=selectedDay===18?'Friday evening pace · 17 Dec reference.':
   (blend>0?Math.round(blend*100)+'% recent 3-hour pace':'Day-to-date pace')+' · vs '+shortDate(referenceDay)+'.';
 const cutoff=anchor||allReports.findLast(item=>dayOf(item)<selectedDay);
 const sample=cutoff?modelEvidence(cutoff):null;
 const evidence=sample?.n?'Next report · Replay through '+shortDate(dayOf(cutoff))+' · '+sample.n+' next-report comparisons over '+sample.days+' day'+(sample.days===1?'':'s')+'. Average absolute error was '+fmt(Math.round(sample.mae))+' opens vs '+fmt(Math.round(sample.baseMae))+' using simple pacing. This replay follows cutoff order. Late reports and corrections can change the result. Midnight performance is evaluated separately.':'The next-report check needs more consecutive readings. For now the ticker follows the reference day’s pace.';
 $('accuracy').hidden=!anchor||!hasForecast(anchor);
 const skipped=hasForecast(anchor)&&selectedDay>18&&referenceDay<selectedDay-1;
 const why=skipped?'The estimate uses '+shortDate(referenceDay)+' pace. '+shortDate(selectedDay-1)+(inferredClose(latestFor(selectedDay-1))?' has an inferred close.':' lacks a confirmed close or sufficient hourly coverage.')+' ':'';
 $('accuracyText').textContent=$('accuracyMonth').textContent=why+evidence;
 showCloseReview();
 refreshEvidence();
 $('staticState').classList.remove('late');
 $('chartPred').hidden=!hasForecast(anchor);
 $('modes').hidden=!hasForecast(anchor);
 $('staticState').hidden=!!hasForecast(anchor);
 $('staticState').textContent=!anchor?'Awaiting first report':anchor.t===86400?'Final':'Reported';
 if(reset){activeDay=inspectionDay;reported=selectedDay<calendarToday()||selectedDay===reportedDay;prev='';}
 // Freshness governs warnings and measured rates, not the existing estimate.
 // With a valid reading the estimate follows the same projected curve until IST midnight.
 lastOverdue=overdue();
 if(!hasForecast(anchor))reported=true;
 if(lastOverdue&&!hasForecast(anchor)){
   $('staticState').textContent=anchor?'Report overdue':'First report overdue';
   $('staticState').classList.add('late');
 }
 $('dayTargets').hidden=!!anchor;
 $('activeTrack').hidden=!anchor;
 $('monthProgress').hidden=!!anchor;$('targetLabel').hidden=!anchor;
 $('todayLabel').textContent='Daily unique app opens';
 $('barParent').classList.toggle('single',reported||!anchor);
 $('barParent').classList.toggle('hit',!!anchor&&anchor.count>=goal);
 $('close').classList.remove('positive');
 $('modeEst').setAttribute('aria-pressed',String(!reported));$('modeRep').setAttribute('aria-pressed',String(reported));
 hover=null;coord=null;
 plot.classList.remove('inspecting');
 if(anchor)readComparison(anchor.t);
 const empty=!anchor&&$('tabHour').getAttribute('aria-selected')==='true';
 $('emptyDay').hidden=!empty;
 $('hourPage').classList.toggle('noData',!anchor);
 if($('sessionCsv'))$('sessionCsv').hidden=!sessionRows().length;
 if(!anchor){
  $('emptyTitle').textContent='No report for '+shortDate(selectedDay)+' yet';
  const back=allReports.filter(r=>dayOf(r)<selectedDay).at(-1);
  const prior=back?dayOf(back):18;
  $('jumpBack').textContent='View '+shortDate(prior);
  $('jumpBack').onclick=()=>viewReport(prior);
 }
 renderCsvPreview();renderCalendar();updateDepthHint();
 lastTick=-1;tick(true);signal();
}
function viewReport(d){
 goDay(d);
 $('todayLabel').focus({preventScroll:true});
}
function goDay(d){
 if(!Number.isInteger(d)||d<18||d>Math.min(41,calendarToday()))return;
 selectedDay=d;setupDay(true);selectTab($('tabHour'));window.scrollTo({top:0});
}
$('dateSelect').onchange=e=>{selectedDay=+e.target.value;setupDay(true)};
$('dayTargets').onclick=()=>{
 $('mathDetails').open=false;selectTab($('tabDec'));$('tabDec').focus({preventScroll:true});window.scrollTo({top:0});
};
$('goToday').onclick=()=>{
 selectedDay=Math.min(calendarToday(),41);previewPlan=false;setupDay(true);
 $('dateSelect').focus();window.scrollTo({top:0});
};
$('jumpWeekly').onclick=()=>{
 selectTab($('tabDec'));shiftWeek(weekIndex(selectedDay));
 $('weekTitle').focus({preventScroll:true});$('weekTitle').closest('section').scrollIntoView?.({block:'start'});
};
$('firstReport').onclick=()=>$('edit').click();
let toastTimer;
function notice(text){
 $('notice').textContent=text;$('notice').hidden=false;
 clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('notice').hidden=true,3600);
}
let reported=false,prev='',reportedDay=null;
function changeMode(showReported){
 // Remember only an explicit choice on this day.
 if(selectedDay===calendarToday())reportedDay=showReported?selectedDay:null;
 reported=showReported;
 $('modeEst').setAttribute('aria-pressed',String(!reported));
 $('modeRep').setAttribute('aria-pressed',String(reported));
 prev='';hideTip();tick(true);
}
$('modeEst').onclick=()=>changeMode(false);
$('modeRep').onclick=()=>changeMode(true);
$('showLog').onclick=()=>{
 const show=$('reportLog').hidden;
 $('reportLog').hidden=!show;$('forecastBody').hidden=show;
 $('showLog').setAttribute('aria-expanded',String(show));
 $('showLog').textContent=show?'View forecast':'View reports';
 $('hourLabel').textContent=show?'Report history':'Hourly forecast';
};

function digits(n){
 const s=fmt(n),el=$('ticker');
 if(prev===s)return;
 if(prev.length!==s.length){
   el.classList.toggle('wide',s.length>9);
   el.replaceChildren(...Array.from(s,c=>{
     const cell=document.createElement('span');cell.className='cell'+(c===','?' comma':'');cell.textContent=c;cell.setAttribute('aria-hidden','true');return cell;
   }));
 }else{
   Array.from(s).forEach((c,i)=>{
     if(prev[i]===c)return;
     el.children[i].innerHTML='<span class="out">'+prev[i]+'</span><span class="in">'+c+'</span>';
   });
 }
 el.setAttribute('aria-label',s+countBasis()+' daily unique app opens');
 prev=s;
}
const oldForecast=()=>overdue()||selectedDay<calendarToday();
function renderForecastContext(){
 const forecast=hasForecast(anchor),stale=forecast&&oldForecast();
 const at=timeLabel(anchor.t)+' IST';
 $('chartPred').textContent=stale?'Estimate from '+timeLabel(anchor.t):'Forecast';
 $('forecastContext').hidden=!forecast;
 $('forecastStamp').hidden=!stale;
 if(!forecast)return;
 const line=(stale?'<b>'+(overdue()?'Report overdue':'Day ended')+' · </b>':'')+at+' report';
 const basis=shortDate(referenceDay)+' pattern';
 const pace=secondPace(goal);
 const projected=expectedPace(pace);
 // Keep an old forecast clearly dated and avoid comparing a stale pace.
 let note=line+' · Forecast uses the '+basis;
 if(projected!==null&&pace.left){
   const displayDelta=Number(perSec(projected))-Number(perSec(pace.needed));
   const delta=Number.isFinite(displayDelta)?displayDelta:projected-pace.needed;
   const opposite=pace.recent!==null&&(pace.recent-pace.needed)*delta<0;
   const why=opposite?'The '+basis+' suggests a '+(delta<0?'slower finish.':'pickup.'):'Based on the '+basis+'.';
   const level=perSec(projected)===perSec(pace.needed);
   const gap=level?'within 0.01 opens/sec of':perSec(Math.abs(delta))+' opens/sec '+(delta<0?'below':'above');
   note='Forecast pace is <strong class="paceDelta">'+gap+'</strong> the required rate. '+why;
 }
 $('forecastContext').innerHTML=note;
 const context=$('forecastContext');
 if(pace){
   $('ratePath').append(context);
 }else{
   $('comparison').after(context);
 }
 $('forecastStamp').innerHTML='<b>Past estimates</b> · Based on the '+at+' report.';
}
function hours(t){
 renderForecastContext();
 const times=projectionTimes();
 const historyOnly=!times.length;
 const priorOnly=$('showLog').hidden;
 $('showLog').hidden=historyOnly;
 if(priorOnly||historyOnly||$('reportLog').hidden||$('hourPanel').dataset.day!==String(selectedDay)){
    $('reportLog').hidden=!historyOnly;$('forecastBody').hidden=historyOnly;
    $('showLog').textContent='View reports';$('showLog').setAttribute('aria-expanded',String(historyOnly));
    $('hourLabel').textContent=historyOnly?'Report history':'Hourly forecast';
    if(!historyOnly&&selectedDay<calendarToday()&&$('hourPanel').dataset.day!==String(selectedDay)){
      $('reportLog').hidden=false;$('forecastBody').hidden=true;$('showLog').textContent='View forecast';$('showLog').setAttribute('aria-expanded','true');
      $('hourLabel').textContent='Report history';
    }
 }
 if(t===86400&&!historyOnly&&$('reportLog').hidden)$('hourLabel').textContent='Closing estimate';
 $('hourPanel').dataset.day=selectedDay;
 $('outlook').classList.toggle('longList',times.length>6);
 let last=anchor.count;
 const data=times.map(s=>{
   const total=project(anchor,s).count,add=total-last;last=total;return {s,total,add};
 });
 const high=Math.max(1,...data.map(x=>x.add));
 const next=times.find(s=>s>t);
 $('outlook').innerHTML=data.map(({s,total,add})=>'<div class="hrow'+(s===next?' active':'')+'"><span>'+timeLabel(s)+'</span><span class="hbar"><b style="width:'+100*add/high+'%"></b></span><span>'+fmt(add)+'</span><span>'+lakhs(total)+'</span></div>').join('');
 const minutes=times.length?Math.round((times[0]-anchor.t)/60):0;
 $('hourNote').textContent=!times.length?'':'First interval · '+timeLabel(anchor.t)+' to '+timeLabel(times[0])+' ('+minutes+' min).';
 const snapshots=displayedHistory(observations()).filter(([time,n])=>time>0||n>0);
 const rows=snapshots.map(([time,n],i)=>{
    const [lastTime,lastValue]=snapshots[i-1]||[0,0];
    const entry=extra.find(r=>r.t===time),duration=(time-lastTime)/60;
    const stamp=time===86400?'Midnight':timeLabel(time);
    if(inferredClose(entry))return '<tr><th scope="row">Midnight<small>Inferred from MTD</small></th><td>—</td><td>—</td><td>'+fmt(n)+'</td></tr>';
    const label=stamp;
    return '<tr><th scope="row">'+label+'<small>'+(postedAt(time)?csvLabel():sourceName(entry))+'</small></th><td'+(duration>75?' class="slow"':'')+'>'+duration+'m</td><td>+'+fmt(n-lastValue)+'</td><td>'+fmt(n)+'</td></tr>';
 }).reverse().join('');
 $('reportLog').innerHTML='<div class="scrollog" tabindex="0" aria-label="Reports for '+editorDate(selectedDay)+' in IST"><table><thead><tr><th>'+shortDate(selectedDay)+' · IST</th><th>Span</th><th>Added</th><th>Total</th></tr></thead><tbody>'+rows+'</tbody></table></div><p class="mini">Amber marks gaps over 75 minutes. Use Update to add or correct reports.</p>';

}
function projectionTimes(){
 if(!hasForecast(anchor))return [];
 return Array.from({length:24},(_,i)=>(i+1)*3600).filter(t=>t>anchor.t);
}
function getExportData(){
 return {date:longDate(selectedDay),iso:isoDate(selectedDay),reported:anchor,
   forecast:hasForecast(anchor)?project(anchor,86400).count:null,target:goal,
   reports:anchor?displayedHistory(observations()).filter(([s,n])=>s||n):[],
   projections:projectionTimes().map(t=>[t,project(anchor,t).count]),final:anchor?.t===86400};
}
// These are rates between two cumulative readings and from the latest
// report to the goal. The animated estimate and hourly sessions never enter.
function secondPace(target){
 if(!anchor||anchor.t>=86400||selectedDay!==calendarToday()||overdue()||
    inferredClose(anchor)||version<0||$('shared').dataset.level==='warn')return null;
 const points=measuredPoints(selectedDay);
 const end=points.at(-1),start=points.at(-2);
 if(!end||end[0]!==anchor.t||end[1]!==anchor.count)return null;
 const elapsed=start?end[0]-start[0]:0;
 const added=start?end[1]-start[1]:0;
 const recent=start&&start[0]>0&&elapsed>0&&elapsed<=5400&&added>=0?added/elapsed:null;
 const left=Math.max(0,target-anchor.count),seconds=86400-anchor.t;
 return {recent,elapsed,added,from:start?.[0],needed:left/seconds,seconds,left};
}
const perSec=n=>n===null?'—':n>0&&n<.005?'<0.01':n.toFixed(2);
// All three rates share one cutoff. Forecast is an average over the
// remaining day, independent of the animated count and personal goal.
function expectedPace(data){
 if(!data||!hasForecast(anchor))return null;
 const close=project(anchor,86400).close;
 return Number.isSafeInteger(close)&&close>=anchor.count?(close-anchor.count)/data.seconds:null;
}
function paintPace(){
 const data=secondPace(goal);
 $('ratePath').hidden=!data;
 if(!data)return;
 const {recent,needed,from,elapsed,left}=data;
 const expected=expectedPace(data);
 const scale=Math.max(recent??0,expected??0,needed);
 const setRate=(id,bar,number)=>{
   const unit=document.createElement('span');
   unit.textContent=' opens/sec';
   $(id).replaceChildren(perSec(number));
   if(number!==null)$(id).append(unit);
   $(bar).style.width=(scale?100*number/scale:0)+'%';
   $(bar).parentElement.hidden=number===null;
 };
 setRate('recentRate','recentBar',recent);
 setRate('expectedRate','expectedBar',expected);
 setRate('ratePace','neededBar',left?needed:null);
 $('expectedRow').hidden=expected===null;
 $('ratePath').classList.toggle('withGoal',!!left);
 $('ratePath').style.setProperty('--needed', (scale?100*needed/scale:0)+'%');
 const clock=timeLabel(anchor.t);
 writeText('paceAsOf','As of '+clock+' IST');
 writeText('recentLabel',recent===null?'Recent':elapsed%60?'Recent':'Last '+elapsed/60+' min');
 writeText('rateFrom',recent===null?(elapsed>5400?'Reports over 90 min apart':'Needs two reports'):timeLabel(from)+' – '+clock);
 $('rateFrom').classList.toggle('missingRate',recent===null);
 writeText('needLabel',left?'Needed to hit target':'Target');
 if(!left)writeText('ratePace',goal?'Reached':'Covered');
 writeText('neededFrom',clock+(left?' – midnight':' report'));
}
function tick(force=false){
 const t=now();
 // Reported, pre-8 AM and empty views also cross the freshness boundary.
 if(!force&&overdue()!==lastOverdue){setupDay(false);return}
 if(!force&&(lastTick===t||(reported&&lastTick>=0)))return;
 if(!anchor){
    prev='';$('ratePath').hidden=true;
    $('clock').textContent=shortDate(selectedDay)+' · IST';$('speed').hidden=true;

    $('status').textContent='Waiting for a report for '+shortDate(selectedDay)+'.';
    emptyOverview();updateMonth({count:null,mtd:null,close:null});lastTick=t;return;
 }
 const final=anchor.t===86400,ended=t>=86400,forecast=hasForecast(anchor);
 const actual=reported?anchor.t:t;
 const p=project(anchor,actual),targetDiff=p.close-goal,gap=goal-anchor.count;
 $('clock').textContent=final?shortDate(selectedDay)+' · Midnight IST':reported?'As of '+timeLabel(anchor.t)+' IST':(ended?'Midnight':timeLabel(t,true))+' IST';
 $('state').textContent=ended?'Est. close':'Estimate';
 $('todayLabel').textContent=(inferredClose(anchor)?'Inferred daily unique opens':final?'Daily unique app opens':reported?'Reported daily unique opens':'Estimated daily unique opens');
 digits(p.count);
 $('speed').hidden=false;
 $('speed').toggleAttribute('data-projected',forecast&&!reported);
 $('last').toggleAttribute('data-echo',!reported&&!ended);
 const pending=anchor.mtd===null;
 $('mtdTitle').textContent=pending?'Minimum MTD':!final&&anchor.reportedMtd?'Reported MTD':fullMonth(selectedDay)+' to date';
 $('mtd').textContent=fmt(pending?floorThrough(selectedDay):sourcedMtd(anchor));
 $('mtdCaption').textContent=pending?shortDate(previousGap(selectedDay))+' close pending · '+timeLabel(anchor.t)+' IST':
   anchor.reportedMtd?'Calculated '+fmt(anchor.mtd)+' · '+(anchor.reportedMtd>anchor.mtd?'+':'')+fmt(anchor.reportedMtd-anchor.mtd)+' in report':
   goalPct(anchor.mtd,mtdGoal(selectedDay),1)+' of '+mtdGoalLabel(selectedDay)+' · '+(final?'through '+shortDate(selectedDay):(morning(anchor.t)?'Calculated at ':'As of ')+timeLabel(anchor.t));
 if(force||lastTick<0)closeAction(pending);
 updateMonth(p);
 $('closeTitle').textContent=final?'Daily target':p.close===null?'Forecast pending':oldForecast()?'Midnight estimate':'Midnight forecast';
 // Keep the input time next to a projection even as the estimated ticker advances.
 if(force||lastTick<0){
   const basis=$('forecastSource');
   basis.hidden=final||p.close===null;
   basis.textContent=basis.hidden?'':(morning(anchor.t)?'Early estimate · '+timeLabel(anchor.t)+' IST':'Based on the '+timeLabel(anchor.t)+' IST report');
 }
 $('close').textContent=final?fmt(goal):p.close===null?'—':fmt(p.close);
 $('margin').textContent=!goal?'Period goal covered':p.close===null?'Needs a report from 8 AM or later':targetDiff===0?'On target':fmt(Math.abs(targetDiff))+(targetDiff>=0?' above target':' below target');
 $('margin').dataset.tone=!goal||p.close===null||oldForecast()||!targetDiff?'':targetDiff>0?'up':'down';
 const basis=inferredClose(anchor)?'Inferred ':!reported?'Reported ':'';
 const attained=goal?100*anchor.count/goal:100;
 const dialLabel=inferredClose(anchor)?'Inferred':final?'Final':'Reported';
 writeText('goalBasis',dialLabel);
 if(force||lastTick<0)writeText('goalStamp',fmt(anchor.count)+(final?'':' at '+timeLabel(anchor.t)+' IST'));
 $('pct').textContent=goal?(document.body.classList.contains('wall')?basis:'')+goalPct(anchor.count,goal,1):'Covered';
 if(force||lastTick<0)$('progressCopy').style.setProperty('--completion',Math.min(100,attained)+'%');
 $('gap').textContent=!goal?'':(gap>0?fmt(gap)+(final?' short':' to go'):gap===0?(inferredClose(anchor)?'On target (est.)':'Target reached'):fmt(-gap)+' ahead');
 $('bar').style.width=(goal?Math.min(100,100*p.count/goal):100)+'%';
 $('reportedFill').style.width=(goal?Math.min(100,100*anchor.count/goal):100)+'%';
 if(force||lastTick<0)paintPace();
 $('barParent').classList.toggle('single',reported);
 $('barParent').classList.toggle('hit',anchor.count>=goal);
 $('barParent').classList.toggle('forecastMark',p.close!==null&&!final&&p.close<goal);
 if(p.close!==null)$('barParent').style.setProperty('--finish',(goal?Math.min(100,100*p.close/goal):100)+'%');
 $('close').classList.toggle('positive',!final&&p.close!==null&&p.close>=goal);
 if(force||lastTick<0||Math.floor(t/3600)!==Math.floor(lastTick/3600)){
    const [first,prior]=observations().at(-2)||[0,0];
    const since=anchor.count-prior;
    const earlier={d:selectedDay,t:first,count:prior,mtd:anchor.mtd===null?null:anchor.mtd-anchor.count+prior};
    const compare=anchor.t-first<=9000&&(selectedDay===18?first>=seed.t:hasForecast(earlier)&&prior>0);
    const diff=compare?anchor.count-project(earlier,anchor.t).count:null;
    $('rate').textContent=final?'Confirmed':reported?first?'+'+fmt(since)+' in '+((anchor.t-first)/60)+' min':'First report':ended?'Day ended':'Est. '+p.rate.toFixed(1)+' opens/sec';
    $('last').innerHTML=final?'Full day · '+longDate(selectedDay):reported?(diff===null?(first?'Since '+timeLabel(first):'Daily count to date'):diff===0?'In line with the replayed forecast':fmt(Math.abs(diff))+(diff>0?' above':' below')+' the replayed forecast'):'<span class="reportRef">Last report <strong>'+fmt(anchor.count)+'</strong></span> <time>at '+timeLabel(anchor.t)+' IST</time><span id="reportAge"></span>';
    if(ended&&!final)$('last').innerHTML+=' · Final pending';
    if(lastOverdue&&reported){
      $('last').textContent=forecast?'':'Waiting for a report from 8 AM IST or later.';
      const paired=first>0&&prior>0&&first<anchor.t&&anchor.t-first<=5400&&since>=0;
      if(forecast&&paired){
        const delta=document.createElement('strong');
        delta.textContent='+'+fmt(since);
        $('last').replaceChildren(delta,' · '+timeLabel(first)+' – '+timeLabel(anchor.t));
      }
    }
    $('status').textContent=final?'Final count for '+shortDate(selectedDay)+'.':ended?'Day ended. The final count is pending.':(reported?'Showing saved totals.':'Estimate updates every second.')+(selectedDay>18&&forecast?' Forecast uses the '+shortDate(referenceDay)+' pattern.':'');
    const eta=forecast?crossingTime(anchor,goal):null;
    $('eta').textContent=final||!goal?'':anchor.count>=goal?'Reached by '+timeLabel(anchor.t):!forecast?'':eta===null?'Projected '+goalPct(p.close,goal,1)+' of target':'Estimated target crossing · '+timeLabel(Math.round(eta/60)*60);
    if(lastOverdue)$('status').textContent=!forecast?'Report overdue. The forecast needs a reading from 8 AM IST or later.':
      reported?'Report overdue. Select Estimate to follow the projected count.':
      'Report overdue. The counter follows the estimate from '+timeLabel(anchor.t)+' IST. Reported totals stay fixed until the next update.';
    if(anchor.source==='daily'||anchor.source==='published'){
      $('staticState').textContent='Verified close';
      $('rate').textContent='All Cities';
      $('last').textContent=sourceName(anchor)+' · '+longDate(selectedDay);
    }else if(anchor.source==='corrected'){
      if(final)$('staticState').textContent='Corrected close';
      $('status').textContent='Saved by an editor. '+(lastOverdue?$('status').textContent:'');
    }
    if(anchor.source==='balance'){
      $('staticState').textContent='Inferred close';
      $('rate').textContent='From MTD';
      $('last').textContent='Based on the '+shortDate((selectedDay+1))+' opening balance.';
      $('status').textContent='Inferred from the following day’s MTD. The daily close still needs confirmation.';
    }
    hours(t);drawChart(actual);drawMetrics();
 }else if(!reported){
    positionNow(actual,p.count);
    $('rate').textContent='Est. '+p.rate.toFixed(1)+' opens/sec';
 }
 if(!reported&&!ended&&anchor&&t-anchor.t>=3600){
    const elapsed=Math.floor((t-anchor.t)/60);
    if($('reportAge'))writeText('reportAge',' · '+Math.floor(elapsed/60)+'h '+elapsed%60+'m ago');
 }
 lastTick=t;
}
const plot=$('plot'),svg=$('chart');
let coord=null,hover=null;
function observations(){return samples(selectedDay)}
function interp(points,t){
 const j=points.findIndex(p=>p[0]>=t);
 if(j<1)return (j===0?points[0]:points[points.length-1])[1];
 const [t1,y1]=points[j-1],[t2,y2]=points[j];return Math.round(y1+(y2-y1)*(t-t1)/(t2-t1));
}
function drawChart(t){
 if(!anchor)return;
 const w=plot.clientWidth,h=plot.clientHeight;if(w<100||h<100)return;
 const left=w<400?34:39,right=w-12,bottom=h-29,top=17;
 const a=chartHistory(),fc=[[anchor.t,anchor.count],...projectionTimes().map(s=>[s,project(anchor,s).count])];
 const high=Math.max(1,priorLine.at(-1)?.[1]||0,goal,anchor.count,fc.at(-1)[1]);
 const step=high<=1250000?250000:high<=2500000?500000:high<=5000000?1000000:Math.ceil(high/5000000)*1000000;
 const rows=Math.max(2,Math.ceil(high/step)),max=rows*step;
 const x=s=>left+(right-left)*s/86400,y=n=>bottom-(bottom-top)*n/max;
 coord={x,y,left,right,w,h,top,bottom};
 const line=points=>points.map(([s,n],i)=>(i===0?'M':'L')+x(s).toFixed(2)+' '+y(n).toFixed(2)).join(' ');
 const ax=x(anchor.t),ay=y(anchor.count),forecast=fc.length>1;
 const label=(inferredClose(anchor)?'Inferred':anchor.t===86400?'Final':timeLabel(anchor.t))+' · '+lakhs(anchor.count);
 const tagWidth=Math.min(right-left,Math.ceil(label.length*7.2)+18),tagLeft=Math.max(left,Math.min(right-tagWidth,ax-tagWidth/2));
 $('goalTrace').hidden=!(goal>0);
 $('goalTrace').textContent=goal>0?'Target '+lakhs(goal):'Target';
 plot.setAttribute('aria-valuemax',forecast?24:anchor.t/3600);
 plot.setAttribute('aria-label',shortDate(selectedDay)+' cumulative opens in IST. '+label+'. '+(goal>0?'Target '+fmt(goal)+'. ':'')+'Use arrow keys to inspect reports and estimates.');
 let out='<defs><linearGradient id="opensWash" x1="0" x2="0" y1="0" y2="1"><stop stop-color="var(--measured)" stop-opacity=".19"/><stop offset="1" stop-color="var(--measured)" stop-opacity=".025"/></linearGradient><pattern id="estimateDots" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r=".95" fill="var(--projected)" opacity=".3"/></pattern></defs>';
 if(forecast)out+='<path d="'+line(fc)+'V'+bottom+'H'+ax+'Z" fill="url(#estimateDots)"/>';
 for(let j=0;j<=rows;j++){
   const n=j*step;
   out+='<path d="M'+left+' '+y(n)+'H'+right+'" stroke="'+(j?'#eae8f0':'#cfcbd9')+'"/><text x="0" y="'+(y(n)+4)+'" fill="#625d75">'+(n?+(n/1e5).toFixed(1)+'L':'0')+'</text>';
 }
 for(const hour of (w<325?[0,8,16,24]:w<510?[0,6,12,18,24]:w<880?[0,4,8,12,16,20,24]:[0,3,6,9,12,15,18,21,24])){
   out+='<text x="'+(hour===24?w-1:hour===0?left-9:x(hour*3600))+'" text-anchor="'+(hour===24?'end':hour===0?'start':'middle')+'" fill="#625d75" y="'+(h-5)+'">'+timeLabel(hour*3600)+'</text>';
 }
 // Keep long gaps blank, including the shaded area and the prior-day line.
 const groups=points=>{
   const spans=[];
   for(const pt of points){
     if(!spans.length||pt[0]-spans.at(-1).at(-1)[0]>9000)spans.push([]);
     spans.at(-1).push(pt);
   }
   return spans;
 };
 const actualSpans=groups(a),priorSpans=groups(priorLine);
 const missingLines=actualSpans.length>1||priorSpans.length>1;
 $('chartGaps').toggleAttribute('data-inferred',inferredClose(anchor));
 const posts=csvHistory();
 $('chartGaps').hidden=!missingLines&&!inferredClose(anchor)&&!posts.length;
 // A later cumulative reading resolves the interval total, never the hourly split.
 const gaps=actualSpans.slice(1).map((part,i)=>[actualSpans[i].at(-1),part[0]]).filter(([start])=>start[0]>0);
 const range=gaps.sort((a,b)=>(b[1][0]-b[0][0])-(a[1][0]-a[0][0]))[0];
 // Shade only the time span. No fitted path or synthetic hourly observations.
 for(const [[start],[end]] of gaps){
   const left=x(start),right=x(end);
   if(right-left>=38){
     out+='<path class="intervalBrace" d="M'+left+' '+(bottom+3)+'v4H'+right+'v-4"/>';
   }
   out+='<rect class="missingPeriod" x="'+left+'" y="'+top+'" width="'+(right-left)+'" height="'+(bottom-top)+'"/><path class="periodEdge" d="M'+left+' '+top+'V'+bottom+'M'+right+' '+top+'V'+bottom+'"/>';
 }
 const gapCopy=range&&range[1][1]>=range[0][1]?fmt(range[1][1]-range[0][1])+' new opens from '+timeLabel(range[0][0])+' to '+timeLabel(range[1][0])+'. Hourly split unavailable.':missingLines?'Line breaks mark gaps over 2½ hours.':'';
 $('chartGaps').textContent=[gapCopy,inferredClose(anchor)?'The hollow diamond marks a close inferred from MTD.':''].filter(Boolean).join(' ');
 if(posts.length)$('chartGaps').textContent+=($('chartGaps').textContent?' ':'')+(exactCsv()?'Open circles show CSV readings at their as-of times in IST.':'Open circles show CSV posting times in IST.');
 if(range&&range[1][1]>=range[0][1]){
   const lead=document.createElement('strong');
   lead.textContent=fmt(range[1][1]-range[0][1])+' new opens';
   $('chartGaps').replaceChildren(lead,$('chartGaps').textContent.slice(lead.textContent.length));
 }
 for(const span of actualSpans)if(span.length>1)
   out+='<path d="'+line(span)+'V'+bottom+'H'+x(span[0][0])+'Z" fill="url(#opensWash)"/>';
 if(goal>0)out+='<path d="M'+left+' '+y(goal)+'H'+right+'" stroke="var(--goal)" stroke-dasharray="1 5" stroke-linecap="round" stroke-width="1.6"/>';
 out+='<g fill="none" stroke-linecap="round" stroke-linejoin="round">';
 for(const [spans,color,width] of [[priorSpans,'var(--prior)',2.1],[actualSpans,'var(--measured)',3.4]]){
   for(const span of spans){
     if(span.length===1)out+='<circle cx="'+x(span[0][0])+'" cy="'+y(span[0][1])+'" fill="'+color+'" r="2.5"/>';
     else out+='<path d="'+line(span)+'" stroke="'+color+'" stroke-width="'+width+'"/>';
   }
 }
 if(forecast)out+='<path d="'+line(fc)+'" stroke="var(--projected)" stroke-width="3" stroke-dasharray="6 6"/>';
 out+='</g>';
 if(forecast){
   const end=fc.at(-1)[1],endY=y(end);
   const finish=(oldForecast()?'Past est. ':'Est. ')+lakhs(end),width=Math.ceil(finish.length*7.3)+18;
   out+='<circle cx="'+right+'" cy="'+endY+'" r="4.5" fill="white" stroke="var(--projected)" stroke-width="2.5"/>';
   if(right-width>tagLeft+tagWidth+6)out+='<g id="forecastTag"><path d="M'+right+' 25V'+(endY-6)+'" stroke="var(--projected)" opacity=".45" stroke-dasharray="2 4"/><rect x="'+(right-width)+'" width="'+width+'" height="25" rx="8" fill="#dff6f0"/><text class="stampLabel" x="'+(right-width/2)+'" y="17" text-anchor="middle" fill="#065f4e">'+finish+'</text></g>';
 }
 out+=a.slice(1,-1).map(([s,n])=>'<circle cx="'+x(s)+'" cy="'+y(n)+'" r="'+(w>=440?2.6:1.65)+'" fill="var(--measured)" stroke="var(--canvas)" stroke-width="1"/>').join('');
 for(const [t,n] of posts)out+='<circle class="csvPost" cx="'+x(t)+'" cy="'+y(n)+'" r="3.2" stroke="var(--measured)" stroke-width="1.7" fill="var(--canvas)"/>';
 out+='<g id="reportedTag"><path d="M'+ax+' 25V'+ay+'" stroke="var(--measured)" opacity=".44" stroke-dasharray="2 4"/><rect x="'+tagLeft+'" y="0" width="'+tagWidth+'" height="25" rx="8" fill="#eee8ff"/><text class="stampLabel" x="'+(tagLeft+tagWidth/2)+'" y="17" fill="#5122b8" text-anchor="middle">'+label+'</text></g>';
 if(inferredClose(anchor))out+='<path class="inferredMark" transform="translate('+ax+' '+ay+')" d="M0 -6L6 0 0 6 -6 0Z"/>';
 else out+='<circle cx="'+ax+'" cy="'+ay+'" r="10" fill="var(--measured)" opacity=".13"/><circle cx="'+ax+'" cy="'+ay+'" r="5" stroke="var(--canvas)" stroke-width="2" fill="var(--measured)"/>';
 const toneNow=reported?'var(--measured)':'var(--projected)';
 out+='<path id="needle" stroke="'+toneNow+'" stroke-dasharray="3 4" opacity=".5"/><circle id="halo" r="11" fill="'+toneNow+'" opacity=".15"/><circle id="point" r="5.5" fill="'+toneNow+'" stroke="white" stroke-width="2"/><path id="cursor" stroke="#534a66" opacity="0"/><circle id="tracePoint" r="5" fill="#21172f" stroke="white" stroke-width="2" opacity="0"/>';
 out+='<circle id="priorPointMark" r="4.5" fill="var(--prior)" opacity="0" stroke="white" stroke-width="2"/><g id="inspectTag"><rect width="84" height="25" rx="8" fill="var(--ink)"/><text id="inspectTime" class="stampLabel" x="42" y="17" text-anchor="middle"></text></g>';
 svg.innerHTML=out;positionNow(t,project(anchor,t).count);
 if(hover!==null)showTip(hover);
}
function positionNow(t,n){
 if(!coord||plot.clientWidth===0)return;
 const {x,y,bottom}=coord;
 $('needle').setAttribute('d','M'+x(t)+' '+y(n)+'V'+bottom);
 for(const id of ['halo','point']) {$(id).setAttribute('cx',x(t));$(id).setAttribute('cy',y(n))}
 if(hover===null){plot.setAttribute('aria-valuenow',t/3600);plot.setAttribute('aria-valuetext',timeLabel(t)+' · '+fmt(n)+countBasis()+' app opens')}
}
// Compare actual readings at identical IST cutoffs. Never reuse the synthetic
// start of curve, an MTD-inferred close or an extrapolated value as a match.
function readComparison(time){
 const points=chartHistory(),csv=postedAt(time);
 $('reportSteps').hidden=points.length<2;
 $('prevReading').disabled=!points.length||time<=points[0][0];
 $('nextReading').disabled=!points.length||time>=points.at(-1)[0];
 const inferred=time===anchor.t&&inferredClose(anchor),future=time>anchor.t;
 const current=inferred?anchor.count:future?project(anchor,time).count:observedAt(points,time);
 const actual=!future&&!inferred&&points.some(p=>p[0]===time);
 const mode=csv?csvLabel():inferred?'Inferred':future?(oldForecast()?'Past forecast':'Forecast'):actual?'Reported':current===null?'No reading':'Interpolated';
 const previous=priorLine.find(p=>p[0]===time);
 // If a report is a few minutes earlier, show its real time instead of
 // estimating the missing value. Withhold the delta until the clocks match.
 const nearby=actual&&!previous?priorLine.findLast(([t])=>time>t&&time-t<=900):null;
 const prior=nearby?nearby[1]:atPrior(time);
 const matched=!csv&&actual&&previous&&time>0;
 const diff=matched?current-prior:null;
 const clock=t=>t===86400?'Midnight':timeLabel(t);
 const dateLabel=(d,t)=>shortDate(d)+' · '+clock(t);
 const count=n=>n===null?'—':fmt(n);
 const sign=n=>n<0?'−':n>0?'+':'';
 let note='',value='',caption='Difference',mood='';
 if(csv){
   value='—';
   note=exactCsv()?'CSV reading at the stated IST cutoff. Excluded from forecasts.':'CSV posting time. No exact cutoff comparison.';
 }else if(matched){
   const pct=prior>0?diff*100/prior:null;
   caption=diff>0?'Ahead':diff<0?'Behind':'On par';
   value=sign(diff)+fmt(Math.abs(diff));
   mood=diff?diff<0?'down':'up':'';
   if(pct!==null)caption+=' · '+(diff&&Math.abs(pct)<.05?'<0.1':Math.abs(pct).toFixed(1))+'%';
   note='Both days reported at '+clock(time)+' IST.';
 }else if(future){
   value='—';
   note='Based on '+timeLabel(anchor.t)+' IST. No comparison yet.';
 }else if(inferred){
   value='Pending';
   note='Close inferred from MTD. The comparison needs a confirmed close.';
 }else if(current===null){
   const edge=points.findIndex(p=>p[0]>time);
   value='—';
   note=edge>0?'+ '+fmt(points[edge][1]-points[edge-1][1])+' from '+clock(points[edge-1][0])+' to '+clock(points[edge][0])+' IST.':'At '+clock(time)+' IST.';
 }else if(nearby){
   caption='Report times';
   value=Math.ceil((time-nearby[0])/60)+' min apart';
   note='Reports are '+value+'.';
 }else if(!actual||prior!==null&&!previous){
   value='—';
   note='Only same-time reports qualify.';
 }else{
   value='—';
   note='No matching count for '+shortDate(priorDay)+' at '+clock(time)+' IST.';
 }
 const then=nearby?nearby[0]:time;
 const firstLabel=dateLabel(selectedDay,time);
 const secondLabel=dateLabel(priorDay,then);
 const priorEstimate=prior!==null&&!previous&&!nearby;
 const currText=(mode==='Interpolated'||future?'≈ ':'')+count(current);
 const prevText=(priorEstimate?'≈ ':'')+count(prior);
 const liveTime=csv?csvLabel():actual?(priorEstimate?'Prior estimate':''):mode;
 const fields={compareDay:firstLabel,compareCount:currText,comparePrior:secondLabel,compareCountPrev:prevText,
   compareLabel:caption,compareValue:value,compareNote:note,compareType:liveTime};
 for(const [key,v] of Object.entries(fields))if($(key).textContent!==v)$(key).textContent=v;
 $('compareValue').className=mood;
 $('compareDay').classList.toggle('prediction',future);
 $('compareCount').classList.toggle('prediction',future);
 $('compareType').hidden=!liveTime;
 $('compareValue').parentElement.hidden=!matched;
 const spoken=firstLabel+' IST, '+mode+' '+count(current)+'. '+secondLabel+', '+(prior===null?'no reading':priorEstimate?'estimated '+fmt(prior):fmt(prior))+
   '. '+(matched?caption+' '+value+'. ':'')+note;
 $('tip').setAttribute('aria-label',spoken);
 return {current,spoken,prior:nearby?null:prior};
}
function showTip(t){
 if(!coord||!anchor)return;
 hover=Math.min(hasForecast(anchor)?86400:anchor.t,Math.max(0,t));
 const {x,top,bottom,y}=coord,xx=x(hover);
 const {current,prior,spoken}=readComparison(hover);
 $('cursor').setAttribute('d','M'+xx+' '+top+'V'+bottom);
 $('cursor').setAttribute('opacity','.65');
 for(const [id,n] of [['tracePoint',current],['priorPointMark',prior]]){
   $(id).setAttribute('cx',xx);
   if(n!==null)$(id).setAttribute('cy',y(n));
   $(id).setAttribute('opacity',n===null?'0':'1');
 }
 $('tracePoint').classList.toggle('prediction',hover>anchor.t);
 plot.classList.add('inspecting');
 const pos=Math.max(coord.left,Math.min(xx-42,coord.right-84));
 $('inspectTag').setAttribute('transform','translate('+pos+' 0)');
 $('inspectTime').textContent=hover===86400?'Midnight':timeLabel(hover);
 plot.setAttribute('aria-valuenow',hover/3600);
 plot.setAttribute('aria-valuetext',spoken);
}
function hideTip(){
 hover=null;plot.classList.remove('inspecting');
 if(anchor&&coord&&$('needle')){
   for(const id of ['cursor','tracePoint','priorPointMark'])$(id).setAttribute('opacity','0');
   const reference=reported?anchor.t:now();
   positionNow(reference,project(anchor,reference).count);
   readComparison(anchor.t);
 }
}
function inspectPoint(e){
 if(!coord)return;
 const {left,right}=coord;
 const time=Math.max(0,Math.min(86400,(e.clientX-plot.getBoundingClientRect().left-left)/(right-left)*86400));
 const close=displayedHistory(observations()).map(p=>p[0]).reduce((near,v)=>Math.abs(time-v)<Math.abs(time-near)?v:near);
 const nearReport=Math.abs(time-close)<=Math.min(1080,8*86400/(right-left));
 showTip(nearReport?close:Math.round(time/3600)*3600);
}
plot.addEventListener('pointermove',inspectPoint);
plot.addEventListener('pointerdown',inspectPoint);
plot.addEventListener('pointerleave',e=>{if(e.pointerType!=='touch')hideTip()});
plot.addEventListener('pointercancel',hideTip);
const reportSteps=$('reportSteps');
plot.addEventListener('blur',e=>{if(!reportSteps.contains(e.relatedTarget))hideTip()});
document.addEventListener('pointerdown',e=>{
 if(hover!==null&&!plot.contains(e.target)&&!reportSteps.contains(e.target))hideTip();
});
// Use only measured timestamps. Keyboard arrows on the plot also inspect hours and estimates.
for(const [id,back] of [['prevReading',true],['nextReading',false]]){
 $(id).onclick=()=>{
   if(!anchor||!coord)return;
   const points=chartHistory(),from=hover??anchor.t;
   const next=back?points.findLast(([time])=>time<from):points.find(([time])=>time>from);
   if(!next)return;
   showTip(next[0]);
   if($(id).disabled)$(back?'nextReading':'prevReading').focus({preventScroll:true});
   writeText('readingAnnouncement',$('tip').getAttribute('aria-label'));
 };
}
reportSteps.onkeydown=e=>{if(e.key==='Escape')hideTip()};
plot.addEventListener('focus',()=>{if(anchor&&coord&&hover===null)showTip(anchor.t)});
plot.addEventListener('keydown',e=>{
 if(!anchor)return;
 if(e.key==='Escape'){hideTip();return}
 if(!['ArrowLeft','ArrowRight','ArrowDown','ArrowUp','Home','End'].includes(e.key))return;
 e.preventDefault();
 const points=Array.from(new Set([...displayedHistory(observations()).map(p=>p[0]),...Array.from({length:25},(_,i)=>i*3600)])).sort((a,b)=>a-b);
 const from=hover??(reported?anchor.t:now());
 const inc=e.key==='ArrowRight'||e.key==='ArrowUp';
 showTip(e.key==='Home'?0:e.key==='End'?86400:inc?(points.find(v=>v>from)??86400):(points.reverse().find(v=>v<from)??0));
});
// The scorecard and gap disclosure can change the plot size after the initial draw.
function fitPlot(){
 if(!anchor||plot.clientWidth<100||plot.clientHeight<100)return;
 if(coord?.w!==plot.clientWidth||coord?.h!==plot.clientHeight)drawChart(reported?anchor.t:now());
}
if(typeof ResizeObserver==='function')new ResizeObserver(fitPlot).observe(plot);
window.addEventListener('resize',fitPlot);
$('goal').value=String(goal);
$('goal').onchange=()=>{
 if(showingAdjusted())return;
 originalForVisit.delete(selectedDay);
 goal=Number($('goal').value);persist();syncDailyChoice();tick(true);
};


let floatingTicker=null;
const tickerAsleep=()=>document.hidden&&(!floatingTicker||floatingTicker.closed);
let updateOps=()=>{},reportSavedAt=0,readerEnabled=false;
let version=-1,formVersion=-1,canUndo=false,busy=false,reading=false,editSession=0;
const syncState=(label,warn=false)=>{
 const connectionChanged=$('shared').dataset.level!==(warn?'warn':'ok');
 $('shared').textContent=label;$('shared').dataset.level=warn?'warn':'ok';
 if(connectionChanged&&anchor&&hasForecast(anchor))renderForecastContext();
 $('syncWarning').hidden=!warn;
 if(warn)$('ratePath').hidden=true;
 else if(anchor&&$('ratePath').hidden)paintPace();
 if(warn){$('trendCoverage').textContent='';$('gapReview').hidden=$('reviewGaps').hidden=true;lastCoverageKey=''}
 if(warn)$('syncWarning').textContent=allReports.length||version>=0?'Reconnecting. Displayed figures may be out of date.':'No saved reports on this device. Retrying automatically.';
};
const summary=()=>anchor?(inferredClose(anchor)?'Inferred close · ':'Latest report · ')+fmt(anchor.count)+(inferredClose(anchor)?' · From MTD':anchor.t===86400?' · Final':' at '+timeLabel(anchor.t)+' IST'):'First report for '+shortDate(selectedDay);
function safeReports(rows){
 if(!Array.isArray(rows)||rows.length>34600)return false;
 let previous=seed;
 for(const r of rows){
   if(!valid(r)||dayOf(r)<dayOf(previous))return false;
   if(dayOf(r)===dayOf(previous)&&(r.t<=previous.t||r.count<previous.count||(!r.fixed&&r.source!=='daily'&&(r.mtd===null||previous.mtd===null?r.mtd!==previous.mtd:r.mtd-r.count!==previous.mtd-previous.count))))return false;
   previous=r;
 }
 return true;
}
// December 2026 · Published All Cities [day, daily unique opens, reported MTD].
// 13 Dec uses the corrected report. Testing, preview and the zero row are excluded.
// The two early discrepancies remain comparison-only. No targets come from this list.
const cityTotals=new Map([
 [5,{d:5,count:2395311,mtd:9897037}],
 [6,{d:6,count:2414808,mtd:12317544}],
 [7,{d:7,count:1654876,mtd:13977647}],
 [8,{d:8,count:1734830,mtd:15717687}],
 [9,{d:9,count:1666934,mtd:17389787}],
 [10,{d:10,count:1720663,mtd:19115412}],
 [11,{d:11,count:2068634,mtd:21189444}],
 [12,{d:12,count:2426460,mtd:23621790}],
 [13,{d:13,count:2409644,mtd:26038393}],
 [14,{d:14,count:1869724,mtd:27910916}],
 [15,{d:15,count:2099531,mtd:30015942}],
 [16,{d:16,count:2273767,mtd:32295202}],
 [17,{d:17,count:2969908,mtd:35271529}],
 [18,{d:18,count:2785036,mtd:38062829}],
 [19,{d:19,count:2847149,mtd:40916883}],
 [20,{d:20,count:2762212,mtd:43686147}],
 [21,{d:21,count:2174619,mtd:45867017}],
]);
const matchedTotal=d=>d>=7&&d<=21?cityTotals.get(d):null;
let storedReports=[],matchedSeries=false;
function acceptReports(rows){
 // Preserve the original records for the protected editor status and audit export.
 storedReports=rows;
 allReports=rows;
 const base=rows.find(r=>dayOf(r)===18&&r.t===86400);
 const check=matchedTotal(18);
 matchedSeries=verifiedDay(base)&&base.count===check.count&&base.mtd===check.mtd;
 if(!matchedSeries)return;
 const today=calendarToday();
 for(let d=19;d<=21&&d<today;d++){
   const {count,mtd}=matchedTotal(d);
   const existing=allReports.filter(r=>dayOf(r)===d);
   const end=existing.at(-1);
   // A real close always wins, even if it disagrees with the file. Never discard
   // an intraday reading or replace a fixed, corrected or manual report.
   if(end?.t===86400&&(!inferredClose(end)||end.fixed))continue;
   if(existing.some(r=>r.t<86400&&r.count>count))continue;
   // Do not make December MTD move backwards, including across manual readings.
   if(allReports.some(r=>{
     if(dayOf(r)>31||inferredClose(r)&&!r.fixed)return false;
     const total=morning(r.t)&&!r.fixed?r.mtd:sourcedMtd(r);
     return Number.isFinite(total)&&(dayOf(r)<=d?total>mtd:total<mtd);
   }))continue;
   const next=end?.t===86400?allReports.filter(r=>r!==end):allReports.slice();
   const pos=next.findIndex(r=>dayOf(r)>d);
   next.splice(pos<0?next.length:pos,0,{d,t:86400,count,mtd,source:'published',fixed:true});
   if(safeReports(next))allReports=next;
 }
 // A missing morning MTD can be calculated only from a verified prior close.
 // Keep these values out of the saved log and never infer an hourly open count.
 const calculated=allReports.map(r=>{
   if(r.mtd!==null||!morning(r.t)||r.fixed||r.source==='corrected')return r;
   const prior=latestFor(dayOf(r)-1);
   return prior?.source==='published'?{...r,mtd:prior.mtd+r.count,reportedMtd:null}:r;
 });
 if(safeReports(calculated))allReports=calculated;
}
let cacheFloor=-1;
function cachedRevision(){return null}
function mergeShared(result){
 if(!Number.isSafeInteger(result.version)||result.version<0||!safeReports(result.reports))throw Error('The shared figures could not be read.');
 if(result.version<cacheFloor)throw Error('Saved figures are newer than this response. Please refresh.');
 if(result.version<version)throw Error('The response is out of date. Reload the latest reports.');
 if(result.feed){feedStatus=result.feed;readerEnabled=!!result.reader}
 if(result.version!==version||Number.isSafeInteger(result.savedAt))reportSavedAt=result.savedAt||0;
 const changed=result.version!==version;
 version=result.version;canUndo=!!result.canUndo;
 if(changed){
   const cold=!hasForecast(anchor)||overdue()||lastOverdue;
   previewPlan=false;
   acceptReports(result.reports);
   // A first or overdue reading resets the ticker, but the viewer may be inspecting another date.
   setupDay(cold,activeDay);
 }
 syncState('Shared dashboard');signal();renderReportHours();
}
async function requestReport(edit,body,known=-1){
 if(edit||body)throw Error('Use the protected editor.');
 return readBoard(known>=0?'?version='+known:'');
}
// A successful read only confirms connectivity. Compare the selected report,
 // not the revision, since a save may just fill a gap on another day.
async function checkReports(health=false){
 const d=health?Math.min(calendarToday(),41):selectedDay,before=latestFor(d);
 const received=await refreshShared();
 if($('shared').dataset.level==='warn')return 'Could not refresh. Retrying automatically.';
 if(!received)return 'Check paused. Try again after closing the editor.';
 const r=latestFor(d);
 if(!r)return shortDate(d)+' · '+(d<calendarToday()?'No saved report':lateAt(d,r)?'First report overdue':'Waiting for the first report');
 const changed=!before||r.t>before.t?'New report':r.t!==before.t||r.count!==before.count||r.source!==before.source||sourcedMtd(r)!==sourcedMtd(before)?'Report updated':'No change';
 const state=inferredClose(r)?' · Inferred':r.t===86400?' · Confirmed':lateAt(d,r)?' · Report overdue':d<calendarToday()?' · Close pending':'';
 return changed+' · '+dateTitle(r)+state;
}
$('topRefresh').onclick=()=>$('refresh').click();
let requestedDuringRead=false;
$('refresh').onclick=async()=>{
 if(reading){
   requestedDuringRead=true;
   notice('Checking for new reports…');
   return;
 }
 $('topRefresh').disabled=$('refresh').disabled=true;
 try{notice(await checkReports())}finally{$('topRefresh').disabled=$('refresh').disabled=false}
};
let readStarted=-Infinity,readDay=-1;
let readSucceeded=0,readFailures=0,nextPollAt=0,pollSuspended=false;
async function refreshShared(passive=false){
 if(reading||busy||tickerAsleep())return;
 const stamp=Date.now(),today=calendarToday();
 if(passive&&today===readDay&&stamp>=readStarted&&stamp-readStarted<1000)return;
 readStarted=stamp;readDay=today;reading=true;
 clearTimeout(pollTimer);nextPollAt=0;
 try{
   const known=passive&&version>=cacheFloor?version:-1;
   const data=await requestReport(false,null,known);
   if(!busy){
     const newer=cachedRevision();
     if(newer&&newer.version>data.version&&newer.version>version&&newer.version>=cacheFloor){
       cacheFloor=newer.version;acceptReports(newer.reports);canUndo=false;
       readFailures++;
       syncState('Saved report · reconnecting',true);setupDay(false);
     }else if(data.unchanged===true){
       if(data.version!==known||known<0||known<cacheFloor)throw Error('Refresh the shared figures.');
       if(known===version){
         if(data.feed){feedStatus=data.feed;readerEnabled=!!data.reader}
         canUndo=!!data.canUndo;
         readFailures=0;readSucceeded=Date.now();
         syncState('Shared dashboard');signal();renderReportHours();
       }
     }else{
       if(data.version<version)throw Error('The response was out of date.');
       mergeShared(data);
       readFailures=0;readSucceeded=Date.now();
       return true;
     }
   }
 }catch(_){readFailures++;syncState('Sync unavailable · last known figures',true);signal()}
 finally{
   reading=false;
   if(requestedDuringRead){
     requestedDuringRead=false;
     notice($('shared').dataset.level==='warn'?'Could not refresh. Retrying automatically.':'Reports checked · '+summary());
   }
   // Start-to-start timing keeps normal cadence even for a slow response.
   planPoll(stamp);updateOps();
   if(editorRefreshPending){editorRefreshPending=false;refreshShared()}
   else if(today!==calendarToday()&&!pollSuspended)refreshShared(true);
 }
}
// This form runs on the protected origin. The reader never receives its inputs.
let editorRefreshPending=false;
function openEditor(eod=false,repair=null){
 if($('inlineEditor'))return;
 const url=new URL(PUBLIC_SITE+'/');
 url.searchParams.set('panel','1');
 url.searchParams.set('day',String(selectedDay));
 if(document.documentElement.dataset.theme==='dark')url.searchParams.set('theme','dark');
 url.hash=eod?'daily-close':repair?'missing-hours':'update';
 const modal=document.createElement('dialog');
 modal.id='inlineEditor';
 modal.setAttribute('aria-label','Update app opens');
 modal.innerHTML='<div class="frameStatus"><strong role="status">Opening the protected editor…</strong><button type="button">Cancel</button></div>';
 const frame=document.createElement('iframe');
 frame.title='Protected editor · '+shortDate(selectedDay);
 frame.referrerPolicy='no-referrer';
 frame.setAttribute('sandbox','allow-forms allow-scripts allow-same-origin allow-modals');
 const status=modal.firstElementChild;
 let shown=false,finished=false;
 const finish=outcome=>{
   if(finished)return;
   finished=true;
   window.removeEventListener('message',receive);
   clearTimeout(timer);
   if(modal.open)modal.close();
   modal.remove();
   if(outcome==='closed')return;
   notice(outcome==='undone'?'Update undone. Refreshing…':outcome==='unchanged'?'No figures changed.':'Saved. Refreshing the dashboard…');
   // A request started before this save may return an older revision.
   if(reading)editorRefreshPending=true;
   else refreshShared();
 };
 const receive=event=>{
   if(event.source!==frame.contentWindow||event.origin!==PUBLIC_SITE||finished)return;
   if(event.data==='district.editor.ready'&&!shown)frame.contentWindow.postMessage('district.editor.start',PUBLIC_SITE);
   if(event.data==='district.editor.opened'&&!shown){
     shown=true;clearTimeout(timer);status.hidden=true;
     modal.classList.add('editorReady');frame.focus();
   }
   if(shown&&['closed','saved','undone','unchanged'].some(s=>event.data==='district.editor.'+s))finish(event.data.slice('district.editor.'.length));
 };
 const timer=setTimeout(()=>{
   if(!shown&&!finished){
     status.firstElementChild.textContent='Couldn’t open the editor. Close and try Update again.';
     status.lastElementChild.textContent='Close';
   }
 },20000);
 status.lastElementChild.onclick=()=>finish('closed');
 modal.addEventListener('cancel',event=>{event.preventDefault();if(!shown)finish('closed')});
 window.addEventListener('message',receive);
 frame.src=url.href;
 modal.append(frame);
 document.body.append(modal);
 modal.showModal();
}
$('edit').onclick=()=>openEditor();
function wall(on){
 document.body.classList.toggle('wall',on);$('exit').hidden=!on;$('wallTitle').hidden=!on;
 (on?$('exit'):$('focus')).focus();tick(true);
}
$('focus').onclick=()=>{
 wall(true);
 try{document.documentElement.requestFullscreen?.().catch(()=>{})}catch(_){}
};
function leave(){
 wall(false);
 if(document.fullscreenElement)document.exitFullscreen?.().catch(()=>{});
}
$('exit').onclick=leave;
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&document.body.classList.contains('wall'))wall(false)});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&document.body.classList.contains('wall'))leave()});
// Curves are purely decorative. Only the report strip below represents data.
$('weave').innerHTML='<defs><linearGradient id="arc23" x1=".05" y1="0" x2=".95" y2=".22"><stop stop-color="#b289ff" stop-opacity="0"/><stop offset=".47" stop-color="#7956ff" stop-opacity=".94"/><stop offset=".65" stop-color="#c0a6ff"/><stop offset=".94" stop-color="#a088ff" stop-opacity="0"/></linearGradient></defs>'+
 Array.from({length:56},(_,i)=>{
   const t=i/55;
   return '<path fill="none" stroke="url(#arc23)" vector-effect="non-scaling-stroke" stroke-width="'+(i%7===0?'1.2':'.77')+'" opacity="'+(.15+.3*Math.sin(Math.PI*t))+'" d="M 150 '+(440+130*t)+' C '+(630+120*t)+' '+(375-175*t)+' '+(685-138*t)+' '+(445-350*t)+' '+(737+30*t)+' '+(157-74*t)+' S '+(860+265*t)+' '+(-55+130*t)+' 1250 '+(-175+71*t)+'"/>';
 }).join('');
const decTargets=seedObject.decTargets;
const decActual=seedObject.decActual;
const reportedChanges=seedObject.reportedChanges;
const planningCheckpoint=80000000,monthGoal=72500000,cr=n=>(n/1e7).toFixed(2)+' Cr';
const delta=n=>(n>0?'+':'')+n.toFixed(1)+'%';
const tone=n=>n>=0?'up':'down';
const week=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
function janBaseline(d){
 const first=1+(d-1)%7;
 return Math.round((decActual[first-1]+decActual[first+6])*50000);
}
function splitBudget(from,to,budget,weight){
 const out={},cap=Math.max(0,Math.round(budget));let denom=0,partial=0,used=0;
 for(let i=from;i<=to;i++)denom+=weight(i);
 for(let i=from;i<=to;i++){
   partial+=weight(i);
   const through=i===to?cap:Math.round(cap*partial/denom);
   out[i]=through-used;used=through;
 }
 return out;
}
// Targets only. Use a holiday Fri–Sun for the overlapping New Year and payday
// window, then the comparable campaign weekdays and non-holiday weekend.
// Historical supply weights distribute the plan, never add users or train forecasts.
const janSupplyMix=seedObject.janSupplyMix;
const janDates=Array.from({length:10},(_,i)=>32+i);
const janComparables=[25,26,27,21,22,23,17,18,19,20];
const janReference=janComparables.map(d=>Math.round(decTargets[d-1]*1e5));
const sumPlan=values=>values.reduce((total,v)=>total+v,0);
const januaryGoal=Math.round(sumPlan(janReference)/500000)*500000;
const janGoalTotal=()=>januaryGoal,campaignGoal=monthGoal+januaryGoal;
// New Year planning split. Keep it independent of changing reports and forecasts.
// 96.2L for 25–27 Dec × 1.04, rounded to a whole lakh, gives a 1 Cr stretch goal.
const newYearWeekendGoal=10000000;
function januaryBlock(start,end,budget){
 const dates=janDates.slice(start,end),reference=janReference.slice(start,end),supply=janSupplyMix.slice(start,end);
 const targetSum=sumPlan(reference),supplySum=sumPlan(supply);
 // Give the two sources equal weight within each block. Round in 50K steps
 // and assign the remaining steps to the days with the largest fractions.
 const steps=budget/50000;
 const raw=dates.map((_,i)=>steps*(reference[i]/targetSum+supply[i]/supplySum)/2);
 const units=raw.map(Math.floor);
 const rank=raw.map((v,i)=>({i,remainder:v-units[i]})).sort((a,b)=>b.remainder-a.remainder);
 for(const {i} of rank.slice(0,steps-sumPlan(units)))units[i]++;
 return Object.fromEntries(dates.map((d,i)=>[d,units[i]*50000]));
}
const januaryPlan={
 ...januaryBlock(0,3,newYearWeekendGoal),
 ...januaryBlock(3,10,januaryGoal-newYearWeekendGoal)
};
// Reconcile the rounded December plan to the exact approved month target.
const decRounding=monthGoal-sumPlan(decTargets.map(n=>Math.round(n*1e5)));
const plannedCount=d=>d<=31?Math.round(decTargets[d-1]*1e5)+(d===31?decRounding:0):januaryPlan[d];
const verifiedDay=r=>!!r&&r.t===86400&&r.source!=='balance'&&Number.isFinite(r.mtd);
const expectedDay=d=>d<=31?plannedCount(d):janBaseline(d);
const sumRange=(a,b,fn)=>{let n=0;for(let d=a;d<=b;d++)n+=fn(d);return n};
const budgetTo=d=>d===31?monthGoal:sumRange(1,d,plannedCount);
// Later month-to-date totals constrain the forecast for unavailable closes.
// Allocate only the unknown remainder. Never turn a projection into a report.
function reconcileMissingOpens(rows,seen,cut,decEnd){
 let first=18,base=seed.mtd-seed.count;
 for(let d=18;d<=cut;d++){
   if(d===32){first=32;base=decEnd}
   const r=seen.get(d);
   if(!Number.isSafeInteger(r?.mtd))continue;
   const before=(d>31?decEnd:0)+r.mtd-r.count;
   if(first<d){
     const floor=i=>rows[i].actual??0;
     const available=before-base-sumRange(first,d-1,floor);
     // Conflicting reports cannot erase any known opens or a confirmed close.
     if(available>=0&&!rows.slice(first,d).some(row=>row.complete)){
       const extras=splitBudget(first,d-1,available,i=>Math.max(1,rows[i].forecast-floor(i)));
       let sum=base;
       for(let i=first;i<d;i++){
         const row=rows[i];
         row.forecast=floor(i)+extras[i];
         row.total=sum+=row.forecast;
         row.reconciled=true;
       }
     }
   }
   first=rows[d].complete?d+1:d;
   base=rows[d].complete?rows[d].total:before;
 }
}
// Optional forward scenario. Only use days after the fixed 1–14 Dec weekday sample.
// A missing or inferred close leaves a hole in the seven-day window.
function recentPace(cut,seen){
 const through=reliableClose(seen.get(cut))&&verifiedDay(seen.get(cut))?cut:cut-1;
 const from=Math.max(15,through-6),limit=x=>Math.min(1.15,Math.max(.85,x));
 let n=0,dec=4,jan=4;
 for(let i=from;i<=through;i++){
   const item=seen.get(i);
   if(i>17&&!(reliableClose(item)&&verifiedDay(item)))continue;
   const count=i<=17?Math.round(decActual[i-1]*1e5):item.count;
   if(!Number.isFinite(count)||count<=0)continue;
   dec+=limit(count/expectedDay(i));
   jan+=limit(count/janBaseline(i));
   n++;
 }
 return {n,from,through,dec:dec/(4+n),jan:jan/(4+n)};
}
function forecastName(){
 if(demand!=='recent')return demand<1?'10% lower demand':demand>1?'10% higher demand':'Base forecast';
 return book?.pace?.n>=4?'Recent pace estimate ('+book.pace.n+' closes)':'Base forecast (fewer than 4 recent closes)';
}
function buildCampaign(cut,close,preview=false,scenario=1,wholePeriod=false){
 const rows=[null],seen=new Map([[18,seed]]),hourly=new Map([[18,seed]]);
 let decTo=17,decSaved=seed.mtd-seed.count,janTo=31,janSaved=0;
 let num=3,den=3,janNum=4,janDen=4;
 for(const a of allReports)if(dayOf(a)<=cut){
   seen.set(dayOf(a),a);
   if(a.t<86400)hourly.set(dayOf(a),a);
 }
 for(let i=1;i<=cut;i++){
   const item=seen.get(i);
   if(i>17&&!verifiedDay(item))continue;
   const count=i<=17?Math.round(decActual[i-1]*1e5):item.count;
   const ratio=Math.min(1.15,Math.max(.85,count/expectedDay(i)));
   if(i<=31){num+=ratio;den++}else{janNum+=ratio;janDen++}
   if(i>=18&&i<=31){decTo=i;decSaved=item.mtd}
   if(i>31){janTo=i;janSaved=item.mtd}
 }
 const pace=scenario==='recent'?recentPace(cut,seen):null;
 const decVerified=decTo===31,current=seen.get(cut),january=cut>31;
 const confirmedThrough=january&&janTo>31?janTo:decTo;
 const across=wholePeriod&&(!january||decVerified);
 const previewAllowed=!!current&&current.t<86400&&cut===(january?janTo:decTo)+1&&Number.isFinite(close)&&close>=current.count;
 if(preview&&previewAllowed){
   if(january){janSaved+=close;janTo=cut}else{decSaved+=close;decTo=cut}
 }
 const savedTo=january?janTo:decTo,savedTotal=decSaved+janSaved;
 const surplus=across?savedTotal-budgetTo(savedTo):january?janSaved-sumRange(32,janTo,plannedCount):decSaved-budgetTo(decTo);
 const decBudget=splitBudget(decTo+1,31,monthGoal-decSaved,plannedCount);
 const janBudget=splitBudget(janTo+1,41,januaryGoal-janSaved,plannedCount);
 const openBudget=across?splitBudget(savedTo+1,41,campaignGoal-savedTotal,plannedCount):{...decBudget,...janBudget};
 const adjustmentThrough=january&&!across&&janTo===31?null:savedTo;
 let verifiedHit=0,end=0,decEnd=0,hit=0,observed=0,pending=false,decObserved=0,latest=0;
 for(let d=1;d<=41;d++){
   const r=seen.get(d),old=d<=17;
   // A balance can reconcile the month without certifying a daily count.
   const inferred=r?.source==='balance',complete=old||r?.t===86400;
   const reading=inferred?hourly.get(d):r;
   const actual=old?Math.round(decActual[d-1]*1e5):reading?.count??null;
   const original=plannedCount(d),adjusted=openBudget[d]??original;
   const factor=d<=31?num/den:janNum/janDen;
   const futureFactor=pace?(pace.n>=4?(d<=31?pace.dec:pace.jan)/factor:1):scenario;
   const scenarioFactor=d>cut?futureFactor:1;
   const baseline=expectedDay(d)*factor;
   // If a close is delayed, preserve its last hourly model. Never save an estimate as actual.
   const carry=!complete&&d<cut&&r?carryClose(r):null;
   const forecast=inferred?r.count:complete?actual:d===cut&&Number.isFinite(close)?Math.max(actual||0,close):
     carry??Math.max(actual||0,Math.round(baseline*scenarioFactor));
   let total=end+forecast;
   if(d===17)total=seed.mtd-seed.count;
   // Published MTD is independent of the rounded App Daily counts. Keep the
   // original seed and intraday calculations intact.
   if(old&&matchedSeries&&matchedTotal(d))total=matchedTotal(d).mtd;
   if(d<=cut){
     if(!complete&&d<cut)pending=true;
     if(actual!==null||inferred){
       latest=d;
       observed+=actual??0;
       if(d===17)observed=total;
       if(r&&r.mtd!==null){
         total=(d<=31?0:decEnd)+r.mtd-r.count+forecast;
         observed=(d<=31?0:decObserved)+sourcedMtd(r);
         if((d<=31||decVerified)&&(complete||d===cut))pending=false;
         if(!verifiedHit&&verifiedDay(r)&&(d<=31||decVerified)&&observed>=campaignGoal)verifiedHit=d;
       }
     }
     if(d<=31)decObserved=observed;
   }
   end=total;
   if(d===31)decEnd=total;
   rows.push({day:d,original,adjusted,actual,forecast,total,scenarioFactor,complete,source:r?.source,partial:(!complete||inferred)&&actual!==null});
 }
 reconcileMissingOpens(rows,seen,cut,decEnd);
 hit=rows.find(r=>r&&r.total>=campaignGoal)?.day||0;
 if(cut>31&&!decVerified)pending=true;
 return {rows,pace,across,adjustmentThrough,end,decEnd,hit:verifiedHit||hit,hitVerified:!!verifiedHit,decObserved,decVerified,confirmedThrough,savedTo,surplus,savedTotal,observed,pending,latest,previewAllowed,cut,decFactor:num/den,janFactor:janNum/janDen};
}
let activeDay=18,monthDay=0,monthNow=0,monthPoint=null,book=null,bookKey='',selectedWeek=0;
let adjustedView=false,previewPlan=false,demand=1,wholePeriod=false;
const monthCells=[],weekRanges=[[1,6],[7,13],[14,20],[21,27],[28,34],[35,41]];
const changeText=n=>n===0?'On plan':(Math.abs(n)<1e4?fmt(Math.abs(n)):lakhs(Math.abs(n)))+(n>0?' ahead':' behind');
const spanDates=(a,b)=>a===b?shortDate(a):a<=31&&b>31?shortDate(a)+' – '+shortDate(b):(a>31?a-31:a)+'–'+shortDate(b);
const showingAdjusted=()=>adjustedView&&document.body.classList.contains('nerd');
const targetOf=row=>showingAdjusted()?row.adjusted:row.original;
const writeText=(id,value)=>{if($(id).textContent!==String(value))$(id).textContent=String(value)};
// Original plan through one completed IST date. The draft is a parameter,
// never a new report. No forecasts, hourly snapshots or inferred closes.
function confirmedThroughDay(d){
 return allReports.findLast(r=>dayOf(r)<=d&&verifiedDay(r));
}
function closeScores({d,count,mtd}){
 const start=weekRanges[weekIndex(d)][0],jan=d>31;
 const dec=jan?latestFor(31):null;
 const cumulative=!jan?mtd:verifiedDay(dec)?dec.mtd+mtd:null;
 const before=start-1;
 let approximate=false,weekly=null;
 // Prefer a complete sum of confirmed days. For gaps, compare the two
 // cumulative boundaries. A missing December close never becomes zero.
 const prior=Array.from({length:d-start},(_,i)=>latestFor(start+i));
 const complete=prior.every(verifiedDay);
 const withHistory=start<=17&&prior.every((r,i)=>start+i<=17||verifiedDay(r));
 if(complete)weekly=count+sumPlan(prior.map(r=>r.count));
 else if(withHistory){
   approximate=true;
   weekly=count+sumRange(start,d-1,i=>i<=17?Math.round(decActual[i-1]*1e5):latestFor(i).count);
 }else if(before<=17&&cumulative!==null){
   approximate=true;
   weekly=cumulative-sumRange(1,before,i=>Math.round(decActual[i-1]*1e5));
 }else{
   const base=latestFor(before);
   const end=before>31?mtd:cumulative;
   if(verifiedDay(base)&&end!==null)weekly=end-base.mtd;
 }
 if(weekly!==null&&weekly<count){weekly=null;approximate=false}
 const rows=[
   ['Day',shortDate(d),count,plannedCount(d)],
   ['Week',spanDates(start,d),weekly,sumRange(start,d,plannedCount)],
   ['Month',spanDates(jan?32:1,d),mtd,sumRange(jan?32:1,d,plannedCount)],
   ['Campaign',spanDates(1,d),cumulative,budgetTo(d)]
 ];
 const notes=[];
 if(weekly===null)notes.push('Week pending until the missing closes are confirmed.');
 else if(approximate)notes.push(withHistory?'Week includes rounded App Daily counts through 17 Dec.':'Week estimated using rounded totals through '+shortDate(before)+'.');
 else if(!complete)notes.push('Week calculated from confirmed month totals.');
 if(cumulative===null)notes.push('Campaign needs the 31 Dec close.');
 else{
   const left=planningCheckpoint-cumulative;
   notes.push('8 Cr by 10 Jan · '+goalPct(cumulative,planningCheckpoint)+' reached · '+(left===0?'met':goalSize(Math.abs(left))+(left>0?(d===41?' short':' left'):' above'))+'.');
 }
 return {rows,approximate,notes};
}
function scoreLine([name,dates,actual,plan],estimated){
 const amount=n=>n===0?'0':estimated&&n>=100000&&n<1e7?(n/1e5).toFixed(1)+'L':goalSize(n);
 const prefix=estimated?'≈ ':'';
 const gap=actual===null?null:actual-plan;
 const result=gap===null?'Pending':gap===0?'On plan':prefix+amount(Math.abs(gap))+(gap>0?' ahead':' behind');
 const percent=gap===null||gap===0?'':Math.abs(gap*100/plan)<.05?'under 0.1%':delta(gap*100/plan);
 const comparison=actual===null?goalSize(plan)+' planned':prefix+amount(actual)+' vs '+goalSize(plan);
 return {name,dates,result,percent,comparison,actual,plan,estimated,style:gap===null?'waiting':gap===0?'':tone(gap)};
}
const scoreText=x=>x.name+' · '+x.dates+' · '+x.result+(x.percent?' ('+x.percent+')':'')+' · '+x.comparison;
function comparisonRows(r){
 const data=closeScores(r);
 return {rows:data.rows.map((row,i)=>scoreLine(row,i===1&&data.approximate)),note:data.notes.join(' ')};
}
function planMeter(row,scale){
 if(row.actual===null||!(row.plan>0))return '';
 const end=row.actual/row.plan*scale;
 return '<span class="planMeter" aria-hidden="true" style="--plan:'+scale.toFixed(3)+'%;--actual:'+end.toFixed(3)+'%"><i></i></span>';
}
function paintResults(r,target,note){
 const data=comparisonRows(r);
 if(r.source==='published')data.note+=' Source · All Cities daily report.';
 // Reserve space above plan. Keep the plan tick aligned for all four periods.
 const scale=100/Math.max(1.2,...data.rows.map(x=>x.plan>0&&x.actual!==null?x.actual/x.plan:0));
 // Only local labels and validated, formatted numbers enter the markup.
 $(target).innerHTML=data.rows.map(x=>'<article data-explain="score" data-period="'+x.name+'" data-actual="'+x.actual+'" data-plan="'+x.plan+'" data-rounded="'+x.estimated+'"><h3>'+x.name+'<button type="button" class="mathInfo" aria-expanded="false" aria-label="Explain '+x.name+' vs plan"></button><span>'+x.dates+'</span></h3><strong class="'+x.style+'">'+x.result+'<span>'+x.percent+'</span></strong><small>'+x.comparison+'</small>'+(target==='savedScores'?planMeter(x,scale):'')+'</article>').join('');
 writeText(note,data.note);
}
// The summary is rounded to 0.01 Mn. Compare it with exact All Cities totals,
// retaining the original daily figures and approved targets in the ticker.
const decemberReference=seedObject.decemberReference.filter(([d])=>d>=5);
if(!decemberReference.some(([d])=>d===21))decemberReference.push([21,217,4587,224]);
function drawDailyReference(){
 const rows=decemberReference.filter(([d])=>d<=selectedDay&&d<calendarToday()&&cityTotals.has(d));
 $('csvReview').hidden=!rows.length;
 if(!rows.length)return;
 const [end]=rows.at(-1),current=matchedTotal(end);
 const start=weekRanges[weekIndex(end)][0];
 const weekTotal=sumRange(start,end,i=>matchedTotal(i)?.count??NaN);
 const working=budgetTo(end);
 const savedEnd=latestFor(end);
 const differences=[];
 if(current&&verifiedDay(savedEnd)&&savedEnd.source!=='published'){
   for(const [field,label] of [['count','Daily opens'],['mtd','MTD']]){
     const delta=current[field]-savedEnd[field];
     if(delta)differences.push(label+' '+fmt(Math.abs(delta))+(delta>0?' higher':' lower'));
   }
 }
 writeText('csvTitle','All Cities CSV · through '+shortDate(end));
 writeText('csvSummary',differences.length?differences.join(' · ')+' than the saved close':
   current?fmt(current.count)+' opens · '+fmt(current.mtd)+' MTD':'Check source totals');
 const priority=differences.length?'The ticker uses the saved '+shortDate(end)+' close of '+fmt(savedEnd.count)+' opens and '+fmt(savedEnd.mtd)+' MTD. ':'Saved closes take priority. ';
 writeText('csvScope',priority+'The comparisons below use the All Cities CSV. The ticker keeps its original daily figures for 1–17 Dec.');
 const periods=[['Day',current?.count,plannedCount(end)],['Week',weekTotal,sumRange(start,end,plannedCount)],['Month',current?.mtd,working],['Campaign',current?.mtd,working]];
 $('csvPace').innerHTML=periods.map(([label,value,plan])=>{
   const diff=value-plan;
   const verdict=!Number.isFinite(value)?'Incomplete':diff?goalSize(Math.abs(diff))+(diff>0?' ahead':' behind'):'On plan';
   return '<div><span>'+label+' · '+(label==='Day'?shortDate(end):spanDates(label==='Week'?start:1,end))+'</span><b class="'+(!Number.isFinite(value)?'':tone(diff))+'">'+verdict+'</b></div>';
 }).join('');
 writeText('csvReason','5–6 Dec · The two files disagree. The ticker keeps its existing figures for both days.');
 const heading='<thead><tr><th scope="col">Date</th><th scope="col">All Cities opens</th><th scope="col">Ticker opens</th><th scope="col">All Cities MTD</th><th scope="col">Ticker MTD</th><th scope="col">CSV target</th><th scope="col">Plan</th></tr></thead>';
 $('csvTable').innerHTML='<table>'+heading+'<tbody>'+rows.slice().reverse().map(([d,actual,balance,sourcePlan])=>{
   const city=cityTotals.get(d),saved=latestFor(d),closed=saved?.t===86400;
   const conflict=!matchedTotal(d),historical=d<=17;
   const mark=conflict?'Check files':historical?(d===13?'Corrected CSV':'App Daily'):saved?.source==='published'?'All Cities':inferredClose(saved)?'Inferred':closed?'Saved':'Pending';
   const num=historical?Math.round(decActual[d-1]*1e5):closed?saved.count:null;
   const month=historical&&matchedSeries?matchedTotal(d)?.mtd:closed?saved.mtd:null;
   const target=plannedCount(d);
   const detail=n=>conflict?'<small>Summary '+lakhs(n*10000)+'</small>':'';
   return '<tr data-day="'+d+'"><th scope="row">'+shortDate(d)+'<small>'+mark+'</small></th>'+
    '<td>'+fmt(city.count)+detail(actual)+'</td><td>'+(num==null?'—':historical?lakhs(num):fmt(num))+'</td>'+
    '<td>'+fmt(city.mtd)+detail(balance)+'</td><td>'+(month==null?conflict?'In review':'—':fmt(month))+'</td>'+
    '<td'+(Math.round(target/10000)!==sourcePlan?' class="csvVariance"':'')+'>'+lakhs(sourcePlan*10000)+'</td><td>'+lakhs(target)+'</td></tr>';
 }).join('')+'</tbody></table>';
 const columns=Array.from($('csvTable').querySelectorAll('thead th'),th=>th.textContent);
 $('csvTable').querySelectorAll('tbody td').forEach(td=>td.dataset.label=columns[td.cellIndex]);
 writeText('csvNotes','Week adds daily opens from Monday. Month and campaign use reported MTD. Highlighted CSV targets differ from the active plan.');
}



// The scorecard uses completed reports. Show newer, unfinished days separately
// without counting today's open reporting window or exposing a later selection.
function renderPendingCloses(confirmed){
 const first=confirmed?dayOf(confirmed)+1:18;
 const end=Math.min(selectedDay,calendarToday()-1,41);
 const details=$('pendingCloses'),list=$('pendingDays');
 const focused=list.contains(document.activeElement)?document.activeElement.dataset.reportDay:null;
 details.hidden=first>end;
 list.replaceChildren();
 if(details.hidden){
   details.open=false;
   if(focused)$('dateSelect').focus({preventScroll:true});
   return;
 }
 writeText('pendingLabel',spanDates(first,end)+' · '+(first===end?'Close pending':'Closes pending'));
 for(let d=end;d>=first;d--){
   const report=latestFor(d),inferred=inferredClose(report);
   const li=document.createElement('li');
   const line=document.createElement(report?'button':'div');
   if(report){
     line.type='button';
     line.dataset.reportDay=String(d);
     line.onclick=()=>{details.open=false;viewReport(d)};
   }
   const date=document.createElement('b'),status=document.createElement('span'),count=document.createElement('strong');
   date.textContent=shortDate(d);
   status.textContent=!report?'No report':inferred?'Inferred from MTD':
     report.t===86400?'MTD pending':'As of '+timeLabel(report.t)+' IST';
   count.textContent=report?(inferred?'≈ ':'')+fmt(report.count):'—';
   if(report)line.setAttribute('aria-label','View '+date.textContent+' · '+status.textContent+' · '+count.textContent+' opens');
   line.append(date,status,count);
   li.append(line);
   list.append(li);
 }
 if(focused)(list.querySelector('[data-report-day="'+focused+'"]')||$('pendingLabel')).focus({preventScroll:true});
}
function renderResults(){
 drawDailyReference();
 const r=confirmedThroughDay(selectedDay);
 $('savedScores').hidden=!r;
 writeText('throughDate',r?'Confirmed through '+shortDate(dayOf(r)):'Waiting for a confirmed close');
 renderPendingCloses(r);
 if(r)paintResults(r,'savedScores','resultsNote');
 else writeText('resultsNote','Paste the dated report with the All Cities row to compare opens against plan.');
}
function weekIndex(d){return weekRanges.findIndex(([a,b])=>a<=d&&d<=b)}
function planCaption(){
 return showingAdjusted()&&previewPlan&&book?.previewAllowed?'Preview · ':'';
}
function showPlanRows(){
 if(!book)return;
 const {rows,cut}=book,[a,b]=weekRanges[selectedWeek];
 const target=d=>targetOf(rows[d]);
 const comparing=showingAdjusted();
 const headers=['Date','Original',...(comparing?[planCaption()?'Preview goal':'Adjusted goal']:[]),'Reported','Finish','Campaign'];
 const annotate=r=>r.adjusted===r.original?r.source==='balance'?'Inferred':r.complete?'Closed':'Unchanged':goalChange(r.adjusted-r.original);
 const rowClass=r=>r.adjusted===r.original?'':r.adjusted<r.original?'up':'down';
 const padCell=(n,zero=false)=>n===null?'—':zero&&!n?'Met':lakhs(n);
 $('planDays').innerHTML='<table><thead><tr>'+headers.map(v=>'<th scope="col">'+v+'</th>').join('')+'</tr></thead><tbody>'+
 rows.slice(a,b+1).map(r=>'<tr'+(r.day===cut?' class="current"':'')+'><th scope="row">'+week[r.day%7]+' '+shortDate(r.day)+'</th><td>'+padCell(r.original)+'</td>'+(comparing?'<td class="goalDetail '+rowClass(r)+'">'+padCell(r.adjusted,true)+'<small>'+annotate(r)+'</small></td>':'')+'<td>'+padCell(r.actual)+(r.partial?'*':'')+'</td><td>'+padCell(r.forecast)+(r.source==='balance'?'<small class="mtdEstimate">Inferred from MTD</small>':r.reconciled?'<small class="mtdEstimate">Est. from MTD</small>':'')+'</td><td>'+cr(r.total)+'</td></tr>').join('')+'</tbody></table>';
 for(const line of $('planDays').querySelectorAll('tbody tr')){
   for(const [index,cell] of Array.from(line.cells).entries())if(index)cell.dataset.label=headers[index];
 }
 writeText('weekHeading',spanDates(a,b));
 const weekTotal=sumRange(a,b,target),reported=sumRange(a,b,d=>rows[d].actual||0);
 writeText('weekTargetText',planCaption()+(adjustedView?adjustmentLabel(weekTotal-sumRange(a,b,plannedCount)):'Original')+' goal · '+(weekTotal?lakhs(weekTotal):'Covered')+(weekTotal&&reported?' · '+goalPct(reported,weekTotal)+' reported':''));
 const closedRows=rows.slice(a,b+1).filter(x=>x.complete&&x.source!=='balance');
 const saved=closedRows.reduce((n,x)=>n+x.actual,0),matched=closedRows.reduce((n,x)=>n+x.original,0);
 $('weekConfirmed').hidden=!closedRows.length;
 $('weekConfirmed').innerHTML=closedRows.length+' closed day'+(closedRows.length===1?'':'s')+' · '+lakhs(saved)+' vs '+lakhs(matched)+' planned · <b class="'+tone(saved-matched)+'">'+changeText(saved-matched)+'</b>';
 $('weekPrev').disabled=selectedWeek===0;$('weekNext').disabled=selectedWeek===5;
 for(const button of $('weekly').querySelectorAll('[data-week]'))button.setAttribute('aria-pressed',String(+button.dataset.week===selectedWeek));
}
function showWeeks(){
 const {rows,cut}=book;
 const focusedWeek=$('weekly').contains(document.activeElement)?document.activeElement.dataset.week:null;
 const scale=Math.max(1,...weekRanges.flatMap(([a,b])=>[sumRange(a,b,d=>targetOf(rows[d])),sumRange(a,b,d=>rows[d].actual||0),sumRange(a,b,d=>rows[d].forecast)]));
 const width=n=>(100*Math.max(0,n)/scale).toFixed(3)+'%';
 $('weekly').innerHTML=weekRanges.map(([a,b],idx)=>{
   const goal=sumRange(a,b,d=>targetOf(rows[d]));
   const tally=sumRange(a,b,d=>rows[d].actual||0);
   const pred=sumRange(a,b,d=>rows[d].forecast);
   const any=rows.slice(a,b+1).some(x=>x.actual!=null);
   const done=rows.slice(a,b+1).every(x=>x.complete&&x.source!=='balance');
   const excess=pred-goal,deltaGoal=goal-sumRange(a,b,plannedCount);
   const lowered=deltaGoal<0;
   const note=deltaGoal?'<small class="'+(lowered?'up':'down')+'">'+adjustmentLabel(deltaGoal)+' '+lakhs(Math.abs(deltaGoal))+'</small>':'';
   const visual='<span class="weekViz" aria-hidden="true" style="--actual:'+width(tally)+';--finish:'+width(Math.max(pred,tally))+';--target:'+width(goal)+'"><i></i><b></b></span>';
   const spoken=[spanDates(a,b),any?'Reported '+lakhs(tally):'No reports',planCaption()+'Goal '+(goal?lakhs(goal):'covered'),(done?'Final ':'Estimated finish ')+lakhs(pred),changeText(excess)].join(', ');
   return '<button type="button" data-explain="week" data-week="'+idx+'" aria-label="'+spoken+'" aria-controls="weekDetails" aria-pressed="'+(selectedWeek===idx)+'"><span>'+spanDates(a,b)+'<small>'+(done?'Closed':b<cut||b===cut&&cut<calendarToday()?'Close pending':cut>=a&&cut<=b?'Current week':'Forecast')+'</small></span><span>'+(any?lakhs(tally):'—')+'</span><span>'+(goal?lakhs(goal):'Met')+note+'</span><span>'+(done?'':'<span class="estPrefix">Est. </span>')+lakhs(pred)+'<small class="'+tone(excess)+'">'+changeText(excess)+'</small></span>'+visual+'</button>';
 }).join('');
 showPlanRows();
 if(focusedWeek!=null)$('weekly').children[Number(focusedWeek)]?.focus({preventScroll:true});
}
function shiftWeek(i){selectedWeek=Math.max(0,Math.min(5,i));showPlanRows()}
for(const [id,step] of [['weekPrev',-1],['weekNext',1]]){
 $(id).onclick=()=>{
   shiftWeek(selectedWeek+step);
   if($(id).disabled)$(step<0?'weekNext':'weekPrev').focus({preventScroll:true});
   writeText('weekAnnouncement',$('weekHeading').textContent);
 };
}
$('weekly').onclick=e=>{const b=e.target.closest('[data-week]');if(b){shiftWeek(+b.dataset.week);$('weekDetails').scrollIntoView?.({block:'nearest'})}};
function adjustmentLabel(gap){
 return gap<0?'Reduced':gap>0?'Increased':'Unchanged';
}
function goalChange(gap){
 const size=Math.abs(gap);
 return adjustmentLabel(gap)+(gap?' by '+(size>=1e4?lakhs(size):fmt(size)):'');
}
function updateAdjustments(){
 syncGoalControls();
 if(!showingAdjusted()){
   writeText('modeCopy','Select a week to see the original daily plan. January goals are working estimates.');
   return;
 }
 const {savedTo,surplus,rows,cut,previewAllowed,across,adjustmentThrough}=book;
 const next=Math.min(41,Math.max(savedTo+1,cut));
 const hasPreview=previewAllowed&&previewPlan;
 $('planPreview').disabled=!previewAllowed;$('planPreview').checked=hasPreview;
 $('planPreviewLabel').hidden=!previewAllowed;
 $('viewOriginal').setAttribute('aria-pressed',String(!adjustedView));
 $('viewAdjusted').setAttribute('aria-pressed',String(adjustedView));
 $('periodBasis').value=across?'campaign':'month';
 $('periodBasis').disabled=cut>31&&!book.decVerified;
 const action=rows[next],gap=action.adjusted-action.original,period=across?'Campaign':cut>31?'January':'December';
 const end=across||cut>31?41:31;
 const complete=savedTo>=end;
 const status=complete?(hasPreview?'Projected finish':'Closed'):surplus>0?'Reduced goals':surplus<0?'Increased goals':'Goals unchanged';
 const stamp=adjustmentThrough?changeText(surplus)+' through '+shortDate(adjustmentThrough):'Waiting for the first January close';
 writeText('carryTitle',period+' · '+status+' · '+stamp+(hasPreview?' · Preview':''));
 const pending=savedTo<cut-1?' Pending days retain their share.':'';
 const warning=hasPreview&&oldForecast()?'Preview uses an earlier forecast. ':'';
 const why=gap?' ('+(gap<0?'−':'+')+(100*Math.abs(gap)/action.original).toFixed(1)+'%).':'.';
 writeText('carryCopy',warning+(complete?(hasPreview?'This preview uses the projected close. Saved goals stay unchanged.':'The final MTD for this period is confirmed.'):shortDate(next)+' · '+lakhs(action.original)+' → '+lakhs(action.adjusted)+'. '+goalChange(gap)+why+pending+($('periodBasis').disabled?' Campaign adjustment resumes after a verified December close.':'')));
 $('carryTitle').className=surplus>0?'up':surplus<0?'down':'';
 writeText('modeCopy',(adjustedView?'Closed days keep their goals. ':'Select a week to compare daily goals. ')+(across?'The balance is spread once across open days through 10 Jan.':'Each month adjusts independently. January uses working goals.'));
}
function renderSupplyPlan(){
 writeText('janGoalText',cr(januaryGoal)+' · working plan');
 writeText('basisLine','1–3 Jan · '+cr(newYearWeekendGoal)+' stretch target. The 18–20 Dec weekend finished 4% above plan. Applying that margin to the '+lakhs(sumPlan(janReference.slice(0,3)))+' Christmas weekend target gives about 1 Cr. That leaves '+cr(januaryGoal-newYearWeekendGoal)+' for 4–10 Jan.');
 if(!$('supplyBlocks').children.length){
   const phases=[[32,34,'New Year & payday','Long weekend · deals, dining and activities'],[35,38,'Back to work','Weekday offers, Play and winter sale'],[39,41,'Second weekend','Movie seats, dining and sale offers']];
   $('supplyBlocks').innerHTML=phases.map(([a,b,title,sub])=>'<button type="button" data-block="'+a+'"><span>'+spanDates(a,b)+' · '+title+'</span><b>'+lakhs(sumRange(a,b,plannedCount))+'</b><small>'+sub+'</small><span class="weekRoute">View week<span> in Nerd</span> ↓</span></button>').join('');
 }
}
$('supplyBlocks').onclick=e=>{
 const target=e.target.closest('[data-block]');
 if(!target)return;
 if(!document.body.classList.contains('nerd'))$('nerd').click();
 shiftWeek(weekIndex(+target.dataset.block));
 $('weekHeading').focus({preventScroll:true});
 $('weekDetails').scrollIntoView?.({block:'start'});
};
function monthRecord(d){
 const r=book?.rows[d],number=r?.forecast??null;
 const target=r?targetOf(r):plannedCount(d);
 const state=r?.complete?(r.source==='balance'?'Inferred from MTD':d<=17?'Rounded actual':'Actual'):d<selectedDay?'Estimated':'Forecast';
 const label=state+(r?.reconciled?' from later MTD':'')+(r?.partial?' · '+lakhs(r.actual)+' reported':'');
 return {title:week[d%7]+' '+shortDate(d),label,state,figure:number===null?'—':lakhs(number),plan:lakhs(target),gap:number===null||!target?null:100*(number-target)/target,value:number};
}
function calendarPreview(){return showingAdjusted()&&previewPlan&&book.previewAllowed}
function syncCalendar(){
 const {cut,pace,confirmedThrough,across}=book,preview=calendarPreview();
 $('scenario').value=$('calendarScenario').value=String(demand);
 $('calendarScenario').hidden=$('calendarScenario').disabled=cut>=41;
 $('calScope').hidden=!showingAdjusted();
 $('calendarBasis').value=$('periodBasis').value;
 $('calendarBasis').disabled=$('periodBasis').disabled;
 $('calPreviewNotice').hidden=!preview;
 $('calForecastLabel').hidden=cut>=41;
 $('calRule').hidden=!showingAdjusted();
 $('calNote').hidden=cut>=41;
 const noOptions=cut>=41&&!showingAdjusted();
 $('calOptionsToggle').hidden=noOptions;
 if(noOptions&&!$('calOptions').hidden)toggleCalendarSection('calOptionsToggle','calOptions');
 writeText('calPreviewText',preview?'Preview uses the forecast for '+shortDate(cut)+'.':'');
 const stamp=anchor&&dayOf(anchor)===cut&&anchor.t<86400?' · '+shortDate(cut)+', '+timeLabel(anchor.t)+' IST':'';
 const basis=showingAdjusted()?(across?'Campaign-adjusted goals':'Monthly adjusted goals'):'Original goals';
 const scenario=cut<41&&demand!==1?' · '+forecastName():'';
 writeText('daySource',(preview?'Preview · ':'')+basis+stamp+scenario);
 const rule=preview?'Preview uses the estimated close for '+shortDate(cut)+'.':cut>31&&!across&&confirmedThrough<=31?'January starts fresh. Waiting for its first confirmed close.':'Based on confirmed totals through '+shortDate(confirmedThrough)+'.';
 writeText('calRule',rule+(across?' Balance spread through 10 Jan.':$('calendarBasis').disabled?' Campaign split needs the December close.':cut<=31?' January starts fresh.':''));
 const method=pace?(pace.n>=4?'What if recent trends continue? Using '+pace.n+' closes from '+shortDate(pace.from)+' to '+shortDate(pace.through)+'.':'Fewer than 4 recent closes. Using the base forecast.'):'';
 writeText('calNote',cut===41?'No forecast dates after 10 Jan.':(method?method+' ':'')+'Scenarios apply from '+shortDate(cut+1)+'.');
}
function exactGap(r){
 const target=targetOf(r),diff=r.forecast-target;
 return !target?'Goal covered':diff===0?'On goal':fmt(Math.abs(diff))+(diff>0?' ahead':' behind');
}
// Keep percentages tied to the full daily figure and the selected goal.
function calendarPercent(gap,compact=false){
 if(!Number.isFinite(gap))return '';
 if(gap===0)return '0%';
 const n=Math.abs(gap),sign=gap>0?'+':'−';
 if(n<.05)return compact||n<.005?'≈0%':sign+n.toFixed(2)+'%';
 return sign+(compact&&n>=10?Math.round(n):n.toFixed(1))+'%';
}
function calendarGap(gap){
 const pct=calendarPercent(gap);
 return pct?' ('+pct+')':'';
}
function paintDay(d){
 const cell=monthCells[d],r=book?.rows[d];if(!cell||!r)return;
 const {title,label,figure,plan,value,gap}=monthRecord(d),projected=!r.complete||r.source==='balance';
 const changed=showingAdjusted()&&r.adjusted!==r.original;
 const basis=(calendarPreview()?'Preview · ':'')+(changed?adjustmentLabel(r.adjusted-r.original)+' goal '+fmt(r.adjusted)+' · Original '+fmt(r.original):'Goal '+fmt(r.original));
 const pct=calendarPercent(gap),short=calendarPercent(gap,true);
 cell.setAttribute('aria-label',[title,label,fmt(value),basis,exactGap(r)+calendarGap(gap)].join(' · '));
 cell.className='day'+(projected?' projection':'')+(changed?' changedGoal':'')+(d===book.cut?' todayCell':'');
 cell.style.setProperty('--heat',projected?'0%':(100*Math.min(.32,Math.max(.045,(value/1e5-14)/44))).toFixed(1)+'%');
 const metric=s=>s.replace(/L$/,'<span class="calUnit">L</span>');
 const tag=projected?(r.source==='balance'?'<em>MTD est.</em>':'<em>Est.</em>'):'';
 const percent=pct===short?pct:'<span class="calLong">'+pct+'</span><span class="calShort">'+short+'</span>';
 const badge=pct?'<span class="calPct'+(gap?' '+tone(gap):'')+'">'+percent+'</span>':'';
 const reading='<span class="calReading"><strong>'+metric(figure)+'</strong>'+badge+'</span>';
 const goalLine=!targetOf(r)?'Covered':'<span class="calGoalName">Goal </span>'+metric(plan);
 cell.innerHTML='<span class="dnum">'+(d===32?'1 Jan':d>31?d-31:d)+'</span>'+tag+reading+'<small>'+goalLine+'</small>';
}
function dayDetails(d){
 if(!book)return;
 const {title,state,gap}=monthRecord(d),r=book.rows[d],goal=targetOf(r),change=r.forecast-goal;
 const changed=showingAdjusted()&&goal!==r.original,projected=!r.complete||r.source==='balance';
 const name=r.reconciled||r.source==='balance'?'MTD estimate':projected?'Forecast':'Opens';
 const diff=!goal||!change||Math.abs(change)<1e4?exactGap(r):lakhs(Math.abs(change))+(change>0?' ahead':' behind');
 const exact=Math.abs(change)<1000&&change!==0;
 const size=n=>exact?fmt(n):lakhs(n);
 const label=calendarPreview()?'Preview goal':changed?'Adjusted goal':'Goal';
 const pct=calendarGap(gap);
 $('calSummary').innerHTML='<strong>'+title+'</strong><span>'+name+' <b>'+size(r.forecast)+'</b></span><span>'+label+' <b>'+(goal?size(goal):'Covered')+'</b></span><b class="'+(gap?tone(gap):'')+'">'+(projected&&goal?'Est. ':'')+diff+pct+'</b>';
 const reported=r.partial?'<span>Reported <b>'+fmt(r.actual)+'</b></span>':'';
 const original=changed?'<span>Original goal <b>'+fmt(r.original)+'</b></span>':'';
 const kind=r.reconciled?'Estimate from MTD':state;
 $('monthDetailText').innerHTML=reported+'<span>'+kind+' <b>'+fmt(r.forecast)+'</b></span>'+original+'<span>'+label+' <b>'+fmt(goal)+'</b></span><span>'+(projected?'Estimated gap':'Gap')+' <b>'+exactGap(r)+pct+'</b></span>';
 const open=$('openDay');open.textContent='View '+shortDate(d);open.hidden=d<18||d>Math.min(calendarToday(),41);
 open.onclick=()=>viewReport(d);
}
function toggleCalendarSection(button,panel){
 const show=$(panel).hidden;
 $(panel).hidden=!show;
 $(button).setAttribute('aria-expanded',String(show));
}
$('calOptionsToggle').onclick=()=>toggleCalendarSection('calOptionsToggle','calOptions');
$('calMore').onclick=()=>toggleCalendarSection('calMore','calExact');
function selectDate(d,focus=false){
 if(d<1||d>41||!monthCells[d])return;
 activeDay=d;
 for(let i=1;i<=41;i++){monthCells[i].tabIndex=i===d?0:-1;monthCells[i].setAttribute('aria-pressed',String(i===d))}
 if(focus)monthCells[d].focus();dayDetails(d);
}
// Only explicit date choices move the week. A hover, redraw or separate
// week selection must not change the date being inspected or the report cutoff.
function browseCampaignDay(d,source='chart'){
 if(!book||!monthCells[d])return;
 const index=weekIndex(d);
 if(selectedWeek!==index)shiftWeek(index);
 // The slider and its buttons already announce chart selections.
 $('calSummary').setAttribute('aria-live',source==='chart'?'off':'polite');
 selectDate(d,source==='gridKey');
 inspectVolume(d);
}
$('monthGrid').onclick=e=>{const b=e.target.closest('[data-day]');if(b)browseCampaignDay(+b.dataset.day,'grid')};
$('monthGrid').onkeydown=e=>{
 const i=activeDay,move={ArrowRight:i+1,ArrowLeft:i-1,ArrowUp:i-7,ArrowDown:i+7,Home:1,End:41};
 if(Object.hasOwn(move,e.key)){e.preventDefault();browseCampaignDay(Math.min(41,Math.max(1,move[e.key])),'gridKey')}
};
function renderCalendar(){
 if(!monthCells[1]){
   $('monthGrid').innerHTML=week.map(w=>'<div class="weekday">'+w+'</div>').join('')+'<div aria-hidden="true"></div>'+
   Array.from({length:41},(_,i)=>'<button type="button" class="day" data-explain="date" data-day="'+(i+1)+'"></button>').join('');
   for(const btn of $('monthGrid').querySelectorAll('[data-day]'))monthCells[+btn.dataset.day]=btn;
 }
 if(monthDay!==selectedDay){activeDay=selectedDay;selectedWeek=weekIndex(selectedDay);previewPlan=false}
 monthDay=selectedDay;monthNow=calendarToday();monthPoint=null;bookKey='';
}
// This comparison freezes at the last confirmed December balance. Partial
// reports, the next morning's balance and preview goals cannot move it.
function drawPace(){
 const r=confirmedThroughDay(Math.min(31,selectedDay));
 $('paceCard').hidden=!r;if(!r)return;
 const d=dayOf(r),plan=budgetTo(d),diff=r.mtd-plan,remaining=31-d;
 const periodEnd=Math.min(31,selectedDay,calendarToday()-1);
 const scale=n=>Math.min(100,100*n/monthGoal)+'%';
 const estimate=Math.round(monthGoal*r.mtd/plan);
 const after=remaining?spanDates(d+1,31):'';
 writeText('paceHeading',remaining?'December pace':'December result');
 writeText('paceDate','Verified through '+shortDate(d));
 writeText('paceGap',diff===0?'On plan':goalSize(Math.abs(diff))+(diff>0?' ahead':' behind')+' · '+delta(100*diff/plan));
 $('paceGap').className=tone(diff);
 writeText('paceTotals',cr(r.mtd)+' of 7.25 Cr · '+cr(plan)+' planned through '+shortDate(d));
 $('paceScale').firstElementChild.style.width=scale(r.mtd);
 $('paceScale').lastElementChild.style.left=scale(plan);
 const stats=[
   ['Daily average',lakhs(r.mtd/d),lakhs(plan/d)+' planned'],
   [remaining?'31 Dec estimate at verified pace':'31 Dec actual',cr(estimate),goalPct(estimate,monthGoal)+' of milestone'],
   remaining?['Needed per day',lakhs(Math.max(0,monthGoal-r.mtd)/remaining),after+' · '+lakhs((monthGoal-plan)/remaining)+' planned']:
     ['Final day',lakhs(r.count),lakhs(plannedCount(d))+' planned']
 ];
 $('paceNumbers').innerHTML=stats.map(([name,value,copy])=>'<div><span>'+name+'</span><strong>'+value+'</strong><small>'+copy+'</small></div>').join('');
 const pending=periodEnd>d;
 const note=pending?'Pending confirmation for '+spanDates(d+1,periodEnd)+'. ':'';
 const detail=shortDate(d)+' · '+fmt(r.count)+' opens vs '+lakhs(plannedCount(d))+' planned.';
 writeText('paceNote',note+detail+(remaining?' This estimate assumes the same percentage of plan through 31 Dec.':''));
 $('paceReview').hidden=!pending||selectedDay!==calendarToday();
}
$('paceReview').onclick=()=>$('opsLaunch').click();
// Rounding must never announce success while there are still opens to go.
function goalPct(n,target,places=2){
 const value=(100*n/target).toFixed(places);
 return n<target&&Number(value)===100?'<100%':value+'%';
}
const goalSize=n=>n>=1e7?cr(n):n>=1e4?lakhs(n):fmt(n);
function drawTarget([pct,amount,bar,fill,rest],value,goal,final,pending){
 const label=goalPct(value,goal),bounded=Math.min(100,100*value/goal);
 writeText(pct,label);writeText(amount,cr(value));
 $(amount).title=fmt(value)+' opens';
 const gap=goal-value;
 writeText(rest,gap===0?'Target met':goalSize(Math.abs(gap))+(gap<0?' above goal':final?' short':' remaining'));
 $(bar).setAttribute('aria-valuenow',String(bounded));
 $(bar).setAttribute('aria-valuetext',(pending?'Provisional · ':'')+label+' · '+fmt(value)+' of '+fmt(goal)+' opens');
 $(fill).style.width=bounded+'%';
 $(bar).style.setProperty('--completion',bounded+'%');
}
function outlookText(id,total,goal){
 const gap=total-goal;
 $(id).innerHTML='<b class="'+tone(gap)+'">'+goalPct(total,goal)+'</b> of '+(id==='campGap'?'8 Cr planning goal':id==='workingGap'?cr(campaignGoal)+' working plan':cr(monthGoal)+' goal')+' · '+(gap?goalSize(Math.abs(gap))+(gap>0?' over':' short'):'on target');
}
function renderProgress(p){
 const {cut:d,observed,decObserved,end,hit,decEnd,rows,pending,decVerified,hitVerified}=book;
 const last=latestFor(book.latest)||seed,current=latestFor(d),closed=d===41&&verifiedDay(current)&&decVerified;
 const day=dayOf(last),decPending=(d>31||d===31&&calendarToday()>31)&&!decVerified;
 writeText('monthStep',shortDate(d)+' · Day '+d+' of 41');
 drawTarget(['decPerc','decAmount','decBar','decFill','decRemaining'],decObserved,monthGoal,decVerified,decPending||(d<=31&&pending));
 drawTarget(['monthPerc','mtCr','monthBar','mtFill','remain'],observed,campaignGoal,closed,pending||decPending);
 writeText('campaignGoalText','of '+cr(campaignGoal)+' working plan');
 const provisional=pending||decPending||last.source==='balance';
 writeText('progressTitle',provisional?'Provisional progress':'Reported progress');
 drawTarget(['checkPct','checkCr','checkBar','checkFill','checkLeft'],observed,planningCheckpoint,closed,provisional);
 renderSupplyPlan();
 const final=verifiedDay(last),inferred=last.source==='balance';
 const stamp=dateTitle(last)+(inferred?' · Inferred':final?' · Confirmed':last.mtd===null?' · Minimum MTD':morning(last.t)?' · Calculated MTD':'');
 const flags=[];
 if(decPending)flags.push('December close pending');
 if(pending&&(!decPending||d>32)&&(!current||current.mtd===null)){
   const gap=previousGap(d);
   if(gap!==31&&gap>=18)flags.push(shortDate(gap)+' close pending');
 }
 if(!pending&&day<d&&!final&&!inferred)flags.push(shortDate(day)+' close pending');
 if(final&&day<d&&!pending)flags.push('Waiting for '+shortDate(d));
 if(day===d&&!final&&d<calendarToday()&&!inferred&&!flags.length)flags.push('Close pending');
 if(overdue())flags.push(current?'Update overdue':'First report overdue');
 if(d===calendarToday()&&!final&&day<d&&!flags.some(t=>t.includes(shortDate(d))))flags.push('Waiting for '+shortDate(d));
 writeText('asOf',stamp+(flags.length?' · '+flags.join(' · '):''));
 $('asOf').classList.toggle('hasWarning',flags.some(flag=>/pending|overdue/i.test(flag)));
 const mtd=sourcedMtd(last)??floorThrough(day);
 const info=[];
 if(last.t===86400)info.push((inferred?'Inferred close':last.source==='published'?'All Cities CSV':last.source==='daily'?'All Cities daily report':'Saved close')+' · '+shortDate(day)+' · '+fmt(last.count)+' daily opens.');
 else info.push(shortDate(day)+' at '+timeLabel(last.t)+' IST · '+fmt(last.count)+' daily opens.');
 if(!last.fixed&&morning(last.t))info.push('Morning MTD excluded through 10 AM IST.');
 if(last.mtd===null)info.push('Minimum through '+shortDate(day)+' · '+fmt(mtd)+'.');
 else{
   const base=last.mtd-last.count;
   const previous=day>18&&day!==32?latestFor(day-1):null;
   // A corrected balance can carry forward to later reports. Never label
   // the difference as part of yesterday's verified close or today's opens.
   const difference=verifiedDay(previous)?base-previous.mtd:null;
   if(last.t===86400&&!inferred&&last.fixed){
     info.push('Reported MTD · '+fmt(last.mtd)+'. Daily opens and MTD are reported separately.');
     if(difference){
       info.push('MTD changed by '+fmt(Math.abs(difference))+(difference>0?' more':' less')+' than the daily count.');
     }
   }else if(difference){
     if(last.t<86400)info[0]=shortDate(day)+' at '+timeLabel(last.t)+' IST.';
     info.push(shortDate(day-1)+' close ('+fmt(previous.mtd)+') + '+fmt(last.count)+' daily opens '+
       (difference>0?'+ ':'− ')+fmt(Math.abs(difference))+' MTD adjustment = '+fmt(last.mtd)+' MTD.');
   }else{
     const start=day===32?'January starts at zero':difference===0?'Through '+shortDate(day-1)+' ('+fmt(base)+')':'Opening balance ('+fmt(base)+')';
     info.push(start+' + '+fmt(last.count)+' = '+fmt(last.mtd)+' MTD.');
   }
   if(last.reportedMtd)info.push('The hourly report shows '+fmt(mtd)+' ('+(mtd>last.mtd?'+':'')+fmt(mtd-last.mtd)+'). The progress bars use the reported total.');
 }
 if(d>31)info.push('December '+fmt(decObserved)+' + January '+fmt(observed-decObserved)+' = '+fmt(observed)+' campaign opens.'+(decPending?' December is provisional.':''));
 if(pending)info.push('Missing closes are pending. Progress uses the latest available counts.');
 info.push('The 8 Cr checkpoint is tracked separately. Daily allocations use the '+cr(campaignGoal)+' working plan.');
 info.push('Users count once per day. The percentages exclude projected opens.');
 writeText('mtdMath',info.join(' '));
 writeText('decCheckpoint',decVerified?'31 Dec close':'31 Dec forecast');writeText('decPrediction',cr(decEnd));
 outlookText('decGap',decEnd,monthGoal);
 writeText('monthCloseLabel',closed?'10 Jan close':'10 Jan forecast');writeText('monthClose',cr(end));
 outlookText('campGap',end,planningCheckpoint);
 outlookText('workingGap',end,campaignGoal);
 const reached=observed>=campaignGoal;
 writeText('neededLabel',hitVerified?'Working plan confirmed by':reached?'Working plan reached by':hit?'Projected date to hit '+cr(campaignGoal):'Working plan by 10 Jan');
 writeText('needed',hitVerified?shortDate(hit):reached?shortDate(day):hit?shortDate(hit):'Below plan');
 writeText('crossNote',reached?observed===campaignGoal?'Working plan met':goalSize(observed-campaignGoal)+' above working plan':!hit?goalSize(campaignGoal-end)+' short':hit===41?'On the final day':(41-hit)+' day'+(hit===40?'':'s')+' before the deadline');
 writeText('pathTitle',closed?'Final results':'Projected finish');
 const focusDate=Math.min(Math.max(book.savedTo+1,d),41);
 const goal=targetOf(rows[focusDate]);
 writeText('goalLink',book.savedTo>=41?'Review weekly totals':planCaption()+shortDate(focusDate)+' '+(goal===rows[focusDate].original?'goal':goal<rows[focusDate].original?'reduced goal':'increased goal')+' · '+(goal?lakhs(goal):'Covered'));
 $('reviewGoal').title='Review weekly and daily goals';
 const expired=d===41&&(closed||calendarToday()>41);
 const difference=observed-campaignGoal;
 writeText('actionTitle',d<41?'Daily average for working plan':expired?(difference>0?'Above working plan':difference<0?'Working plan shortfall':'On working plan'):'Needed for working plan');
 writeText('actionGoal',d<41?lakhs(Math.max(0,campaignGoal-rows[d].total)/(41-d)):lakhs(expired?Math.abs(difference):Math.max(0,-difference)));
 writeText('actionSub',d<41?spanDates(d+1,41)+' · after '+shortDate(d)+(verifiedDay(current)?' close':' forecast'):closed?'At close':expired?'Provisional · close pending':'By midnight');
 writeText('janTitle',closed?'1–10 Jan total':'1–10 Jan forecast');
 writeText('janPrediction',cr(end-decEnd));writeText('janGap','vs '+cr(januaryGoal)+' working goal');
 writeText('scenarioNote',(closed?'Final month totals confirmed.':d===41?'No future days left.':forecastName()+' from '+shortDate(d+1)+'.')+(!rows[d].complete&&!Number.isFinite(p?.close)?' '+shortDate(d)+' uses the daily model until an hourly projection is available.':current&&!rows[d].complete?' '+shortDate(d)+' uses the '+timeLabel(current.t)+' report.':'')+(decPending&&d>31?' December’s final total is pending.':''));
 $('scenario').disabled=d>=41;
 $('scenario').hidden=d>=41;
 $('scenarioNote').hidden=closed;
}
// A single zero-based scale for the 41 campaign days. Only the reported portion
// gets a solid fill. The close estimate and an inferred balance are never solid.
const volumeBars=$('volumeBars');
function inspectVolume(d,hover=false){
 if(!book||!volumeBars.children.length)return;
 const row=book.rows[d],goal=targetOf(row);
 const closed=row.complete&&row.source!=='balance';
 const inferred=row.source==='balance'||row.reconciled;
 const partial=row.actual!==null&&!closed,delta=row.forecast-goal;
 volumeBars.querySelector('.picked')?.classList.remove('picked');
 volumeBars.children[d-1].classList.add('picked');
 writeText('volumeDate',week[d%7]+' '+shortDate(d));
 const kind=closed?(d<=17?'Rounded':'Closed'):inferred?'Inferred from MTD':d<book.cut?'Estimated close':'Estimate';
 writeText('volumeData',(partial?lakhs(row.actual)+' reported · ':'')+kind+' '+lakhs(row.forecast));
 writeText('volumeTarget',planCaption()+'Goal '+lakhs(goal));
 writeText('volumeGap',goal?(closed?'':inferred?'Inferred · ':'Est. ')+(delta===0?'On plan':(Math.abs(delta)<1e4?fmt(Math.abs(delta)):lakhs(Math.abs(delta)))+(delta<0?' below':' above')):'Goal covered');
 $('volumeGap').className=goal?tone(delta):'';
 if(hover)return;
 $('volumePrev').disabled=d<=1;
 $('volumeNext').disabled=d>=41;
 volumeBars.setAttribute('aria-valuenow',String(d));
 volumeBars.setAttribute('aria-valuetext',Array.from($('volumeReadout').children,x=>x.textContent).join(', '));
}
function drawVolume(){
 const rows=book.rows.slice(1);
 const high=Math.max(...rows.map(x=>Math.max(x.forecast,x.actual||0,targetOf(x))));
 const top=Math.max(1,Math.ceil(high/1000000))*1000000;
 const val=n=>(100*n/top).toFixed(3)+'%';
 const preview=showingAdjusted()&&previewPlan&&book.previewAllowed;
 writeText('volumeGoal',preview?'Preview goal':showingAdjusted()?'Adjusted goal':'Daily goal');
 writeText('volumeNote',(preview?'Preview only. ':'')+'1–17 Dec rounded to the nearest thousand. '+(rows.some(x=>x.source==='balance'||x.reconciled)?'Hatching includes closes inferred from MTD. ':'')+(document.body.classList.contains('nerd')?'Select a bar to update the calendar and week.':'Select a bar for details. Open Nerd mode for the week.'));
 $('volumeAxis').replaceChildren(...[1,.75,.5,.25,0].map(v=>{
   const tick=document.createElement('span');tick.textContent=v?(top*v/1e5)+'L':'0';return tick;
 }));
 volumeBars.innerHTML=rows.map(r=>'<span aria-hidden="true" style="--saved:'+val(r.actual||0)+';--projected:'+val(Math.max(r.forecast,r.actual||0))+';--mark:'+val(targetOf(r))+'"><i></i><b></b><em></em></span>').join('');
 inspectVolume(activeDay);
}
for(const [id,step] of [['volumePrev',-1],['volumeNext',1]]){
 $(id).onclick=()=>{
   const day=Number(volumeBars.getAttribute('aria-valuenow'));
   browseCampaignDay(Math.max(1,Math.min(41,day+step)));
   if($(id).disabled)$(step<0?'volumeNext':'volumePrev').focus({preventScroll:true});
   $('volumeAnnouncement').textContent=volumeBars.getAttribute('aria-valuetext');
 };
}
function volumePointer(e){
 const {width,left}=volumeBars.getBoundingClientRect();
 if(width<=0)return;
 const d=Math.max(1,Math.min(41,1+Math.floor((e.clientX-left)/width*41)));
 if(e.type==='click')browseCampaignDay(d);
 else inspectVolume(d,true);
}
volumeBars.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')volumePointer(e)});
volumeBars.addEventListener('pointerleave',()=>inspectVolume(activeDay));
volumeBars.addEventListener('click',volumePointer);
volumeBars.addEventListener('keydown',e=>{
 const d=Number(volumeBars.getAttribute('aria-valuenow'));
 const next={Home:1,End:41,ArrowLeft:d-1,ArrowRight:d+1,ArrowUp:d+1,ArrowDown:d-1,PageDown:d-7,PageUp:d+7,Escape:book?.cut}[e.key];
 if(Number.isFinite(next)){e.preventDefault();browseCampaignDay(Math.max(1,Math.min(41,next)))}
});

function updateMonth(p,refreshHidden=false){
 if(!refreshHidden&&$('decPage').hidden)return;
 if(monthDay!==selectedDay||monthNow!==calendarToday())renderCalendar();
 const d=selectedDay;
 monthPoint=p;
 const key=[d,version,p?.close,adjustedView,previewPlan,demand,wholePeriod,monthNow,overdue()].join('/');
 if(key===bookKey)return;
 book=buildCampaign(d,p?.close,showingAdjusted()&&previewPlan,demand,showingAdjusted()&&wholePeriod);
 renderProgress(p);
 updateAdjustments();syncCalendar();showWeeks();drawPace();drawVolume();
 for(let i=1;i<=41;i++)paintDay(i);
 selectDate(activeDay);
 bookKey=key;
}
$('reviewGoal').onclick=()=>{
 const target=Math.min(41,Math.max(book.cut,book.savedTo+1));
 shiftWeek(weekIndex(target));
 $('weekTitle').focus({preventScroll:true});$('weekTitle').closest('section').scrollIntoView?.({block:'start'});
};
$('calendarBasis').onchange=$('periodBasis').onchange=e=>{
 if(!showingAdjusted()||e.target.disabled)return;
 calendarAction(e,()=>{wholePeriod=e.target.value==='campaign';refreshGoalView()});
};
$('viewAdjusted').onclick=$('dayAdjusted').onclick=()=>toggleGoals(true);
$('viewOriginal').onclick=()=>toggleGoals(false);
$('dayOriginal').onclick=()=>{
 if(!document.body.classList.contains('nerd'))return;
 originalForVisit.add(selectedDay);toggleGoals(false);
};
// Changing the totals above the calendar must not move the selected control off screen.
function calendarAction(e,change){
 const control=e.currentTarget,top=control.getBoundingClientRect().top;
 change();
 const shift=control.getBoundingClientRect().top-top;
 if(shift&&control.closest('#calendarPanel'))window.scrollBy?.({top:shift,behavior:'instant'});
}
$('calendarScenario').innerHTML=$('scenario').innerHTML;
$('calendarOriginal').onclick=e=>calendarAction(e,()=>toggleGoals(false));
$('calendarAdjusted').onclick=e=>calendarAction(e,()=>toggleGoals(true));
$('calEndPreview').onclick=()=>{previewPlan=false;updateMonth(monthPoint);$('calendarAdjusted').focus({preventScroll:true})};
$('calendarScenario').onchange=$('scenario').onchange=e=>calendarAction(e,()=>{
 demand=e.target.value==='recent'?'recent':+e.target.value;
 updateMonth(monthPoint);
});
$('planPreview').onchange=e=>{
 if(!showingAdjusted()||e.target.disabled){e.target.checked=false;return}
 previewPlan=e.target.checked;updateMonth(monthPoint);
};
$('planCsv').onclick=()=>{
 if(!book)return;
 const compare=showingAdjusted();
 const csv=[compare?'Date,Original goal,Adjusted goal,Reported daily opens,Status,Expected close,Campaign cumulative,Scenario factor,Preview adjustment,Goal change,Adjustment amount,Scope,Goal basis':
   'Date,Original goal,Reported daily opens,Status,Expected close,Campaign cumulative,Scenario factor,Goal basis'];
 for(const r of book.rows.slice(1)){
   const fields=[isoDate(r.day),r.original];
   if(compare)fields.push(r.adjusted);
   let status=r.complete?(r.source==='balance'?'Inferred from MTD':r.source==='published'?'All Cities CSV':r.day<=17?'Rounded history':'Closed'):r.reconciled?'Estimated from later MTD':r.partial?'Partial':'Projected';
   if(!r.complete&&!r.reconciled&&r.day<=book.cut){
     if(r.day<calendarToday())status+=' - close pending';
     else if(r.day===book.cut&&overdue())status+=r.partial?' - stale report':' - first report overdue';
   }
   fields.push(r.actual??'',status,r.forecast,r.total,Number(r.scenarioFactor.toFixed(8)));
   if(compare)fields.push(previewPlan&&book.previewAllowed?'Yes':'No',adjustmentLabel(r.adjusted-r.original),r.adjusted-r.original,book.across?'Campaign':'Monthly');
   fields.push(r.day>31?'Working estimate':'December plan');
   csv.push(fields.join(','));
 }
 const url=URL.createObjectURL(new Blob([csv.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'}));
 const link=document.createElement('a');link.href=url;link.download='District-Campaign-'+isoDate(selectedDay)+'.csv';link.click();setTimeout(()=>URL.revokeObjectURL(url),15000);
};

const tabs=Array.from(document.querySelectorAll('[role=tab]'));
function selectTab(next){
 if(next===$('tabDec'))$('paceCard').before($('resultsPanel'));
 else $('dayBoard').append($('resultsPanel'));
 document.body.classList.toggle('monthly',next===$('tabDec'));
 $('seeMtd').hidden=!showsMath(anchor)||next===$('tabDec');
 tabs.forEach(tab=>{
   const selected=tab===next;
   tab.setAttribute('aria-selected',String(selected));tab.tabIndex=selected?0:-1;
   $(tab.getAttribute('aria-controls')).hidden=!selected;
 });
 if(next===$('tabHour')&&previewPlan){
   previewPlan=false;$('planPreview').checked=false;bookKey='';
 }
 syncGoalControls();
 $('emptyDay').hidden=!!anchor||next!==$('tabHour');
 hideTip();tick(true);updateDepthHint();
}
tabs.forEach((tab,i)=>{
 tab.onclick=()=>selectTab(tab);
 tab.onkeydown=e=>{
  const keys={ArrowLeft:(i+tabs.length-1)%tabs.length,ArrowRight:(i+1)%tabs.length,Home:0,End:tabs.length-1};
  if(!(e.key in keys))return;
  e.preventDefault();const next=tabs[keys[e.key]];next.focus();selectTab(next);
 };
});

let feedStatus={state:'off',last:0,issue:false},lastSignal='';
const builtInSessions=seedObject.builtInSessions.map(([sessionHour,sessions,previous,yesterday,lastWeek])=>({sessionHour,sessions,previous,yesterday,lastWeek}));
// The 65 other supplied intervals already matched existing direct observations.
// [December date, IST start hour, sessions]. This is a view-only series.
// It is deliberately outside allReports, reportCoverage, training and MTD.
const supplementalHours=seedObject.supplementalHours;
function sessionRows(d=selectedDay){
 const map=new Map();
 const through=Date.now();
 for(const [date,sessionHour,sessions] of supplementalHours){
   if(date===d&&through>=day+(date-18)*86400000+(sessionHour+1)*3600000){
     map.set(sessionHour,{sessionHour,sessions,fromCsv:true});
   }
 }
 // The session at midnight belongs to the preceding day. Saved session
 // counts below take precedence, independently of the cumulative reading.
 if(csvAvailable())for(const [date,minute,,sessions,previous,yesterday,lastWeek] of csvSeries()){
   if(date-Number(minute<60)!==d||through<day+(date-18)*86400000+minute*60000)continue;
   const sessionHour=(Math.floor(minute/60)+23)%24;
   map.set(sessionHour,{sessionHour,sessions,previous,yesterday,lastWeek,fromCsv:true});
 }
 if(d===18)for(const row of builtInSessions)map.set(row.sessionHour,row);
 for(const r of allReports){
   if(!Number.isSafeInteger(r.sessions)||!Number.isSafeInteger(r.sessionHour))continue;
   const sessionDay=dayOf(r)-Number(r.t<3600&&r.sessionHour===23);
   if(sessionDay===d)map.set(r.sessionHour,r);
 }
 return Array.from(map.values()).sort((a,b)=>a.sessionHour-b.sessionHour);
}
function sessionSummary(d,items=sessionRows(d)){
 const patched=items.filter(r=>r.fromCsv).length;
 const complete=Math.min(24,Math.max(0,Math.floor((Date.now()-day-(d-18)*86400000)/3600000)));
 const seen=items.filter(r=>r.sessionHour<complete).length;
 return seen+' of '+complete+' session hours'+(patched?' · '+patched+' from CSV':'');
}
// Previous-hour fields are retrospective comparisons. Keep them out of
// sessionRows, CSV exports, coverage totals, forecasts and the report store.
function priorHourNotes(d,items){
 const hours=new Set(items.map(r=>r.sessionHour)),map=new Map();
 const take=(date,r)=>{
   const h=r.sessionHour-1;
   if(date===d&&h>=0&&h<23&&!hours.has(h)&&Number.isSafeInteger(r.previous)&&r.previous>0)
     map.set(h,r.previous);
 };
 if(d===18)for(const row of builtInSessions)take(18,row);
 for(const r of allReports){
   if(!Number.isInteger(r.sessionHour))continue;
   take(dayOf(r)-Number(r.t<3600&&r.sessionHour===23),r);
 }
 return map;
}
let sessionNotes=new Map();
const sessionBars=$('sessionBars');
let sessionSelection=null,sessionDate=0,sessionItems=[],sessionThrough=0;
const intervalLabel=h=>pad(h)+':00–'+pad((h+1)%24)+':00';
function inspectSession(h,remember=true){
 if(h<0||h>23||!Number.isInteger(h))return;
 if(remember)sessionSelection=h;
 const r=sessionItems.find(x=>x.sessionHour===h);
 const note=sessionNotes.get(h);
 const state=r?(r.fromCsv?'CSV':'Report'):note?'Comparison only':h>=sessionThrough?'Not due yet':'No session report';
 const count=r?fmt(r.sessions)+' sessions':note?fmt(note)+' sessions':'—';
 $('prevSession').disabled=h===0;
 $('nextSession').disabled=h===23;
 writeText('sessionTime',intervalLabel(h)+' IST');
 writeText('sessionValue',count);
 writeText('sessionSource',state);
 sessionBars.querySelector('.selected')?.classList.remove('selected');
 sessionBars.children[h]?.classList.add('selected');
 sessionBars.setAttribute('aria-valuenow',String(h));
 sessionBars.setAttribute('aria-valuetext',intervalLabel(h)+' IST, '+count+', '+state);
 const refs=[['Previous hour',r?.previous],['Yesterday',r?.yesterday],['Last week',r?.lastWeek]];
 $('sCompare').innerHTML=refs.map(([name,ref])=>'<span><small>'+name+'</small><b class="'+(ref?tone(r.sessions-ref):'')+'">'+(ref?delta(100*(r.sessions/ref-1)):'—')+'</b></span>').join('');
 writeText('sessionInfo',note?'The following hour’s report quotes this amount for its previous hour. No direct reading is available. This reference is excluded from exports and coverage.':!r?(h>=sessionThrough?'This hour has not finished.':'No direct count for this hour. A missing reading is not a zero.'):r.fromCsv&&r.previous==null?'This CSV supplied a count only. No comparison values were provided.':'Changes use the comparison counts supplied with this report. Earlier saved counts can differ.');
}
function pointSession(e){
 const bounds=sessionBars.getBoundingClientRect();
 if(bounds.width>0)inspectSession(Math.max(0,Math.min(23,Math.floor((e.clientX-bounds.left)/bounds.width*24))));
}
sessionBars.addEventListener('click',pointSession);
for(const [id,step] of [['prevSession',-1],['nextSession',1]]){
 $(id).onclick=()=>{
   const next=Number(sessionBars.getAttribute('aria-valuenow'))+step;
   if(next<0||next>23)return;
   inspectSession(next);
   if($(id).disabled)$(step<0?'nextSession':'prevSession').focus({preventScroll:true});
   writeText('sessionAnnouncement',sessionBars.getAttribute('aria-valuetext'));
 };
}
sessionBars.addEventListener('pointermove',e=>{if(e.pointerType==='mouse')pointSession(e)});
sessionBars.addEventListener('keydown',e=>{
 const h=Number(sessionBars.getAttribute('aria-valuenow'));
 const key={Home:0,End:23,ArrowLeft:h-1,ArrowRight:h+1,ArrowDown:h-1,ArrowUp:h+1,Escape:sessionItems.at(-1)?.sessionHour}[e.key];
 if(Number.isFinite(key)){e.preventDefault();inspectSession(Math.min(23,Math.max(0,key)),e.key!=='Escape');if(e.key==='Escape')sessionSelection=null}
});
function drawSessions(){
 $('sessionReconciled').hidden=selectedDay<21||selectedDay>23||Date.now()<day+82*3600000;
 const items=sessionItems=sessionRows();
 if(sessionDate!==selectedDay){sessionSelection=null;sessionDate=selectedDay}
 $('sessionSection').hidden=!items.length;
 if($('sessionCsv'))$('sessionCsv').hidden=!items.length||!$('decPage').hidden;
 if(!items.length)return;
 const last=items.at(-1);
 sessionNotes=priorHourNotes(selectedDay,items);
 $('referenceKey').hidden=!sessionNotes.size;
 $('sessionAudit').hidden=selectedDay<21||Date.now()<day+82*3600000;
 sessionThrough=selectedDay<calendarToday()?24:Math.min(24,Math.max(0,Math.floor(secondsIST()/3600)));
 writeText('sessionPreview',intervalLabel(last.sessionHour)+' IST · '+fmt(last.sessions));
 writeText('sessionCoverage',sessionSummary(selectedDay,items));
 $('csvSessionKey').hidden=!items.some(r=>r.fromCsv);
 $('missingSessionKey').hidden=items.filter(r=>r.sessionHour<sessionThrough).length+sessionNotes.size>=sessionThrough;
 const high=Math.max(...items.map(x=>x.sessions),...sessionNotes.values(),1);
 const bars=Array.from({length:24},(_,h)=>{
   const x=items.find(r=>r.sessionHour===h);
   const type=x?x.fromCsv?'csv':'seen':sessionNotes.has(h)?'reference':h<sessionThrough?'missing':'pending';
   const value=x?.sessions??sessionNotes.get(h);
   return '<i aria-hidden="true" class="'+type+'" style="--size:'+(value?Math.max(1,100*value/high):0)+'%"></i>';
 }).join('');
 $('spark').innerHTML=sessionBars.innerHTML=bars;
 inspectSession(sessionSelection??last.sessionHour,false);
 const change=(n,ref)=>ref?'<td class="'+tone(n-ref)+'">'+delta(100*(n/ref-1))+'</td>':'<td>—</td>';
 $('sessionTable').innerHTML='<table><thead><tr><th>Hour (IST)</th><th>Sessions</th><th>vs prior hour</th><th>vs yesterday</th><th>vs last week</th></tr></thead><tbody>'+items.slice().reverse().map(r=>'<tr><td>'+intervalLabel(r.sessionHour)+(r.fromCsv?'<small>CSV</small>':'')+'</td><td>'+fmt(r.sessions)+'</td>'+change(r.sessions,r.previous)+change(r.sessions,r.yesterday)+change(r.sessions,r.lastWeek)+'</tr>').join('')+'</tbody></table>';
}


function setMeasure(i,title,value,detail,style=''){
 const box=$('metrics').children[i];
 box.dataset.explain='metric'+i;
 box.children[0].textContent=title;
 const help=document.createElement('button');
 help.type='button';help.className='mathInfo';help.setAttribute('aria-expanded','false');help.setAttribute('aria-label','Explain '+title);
 box.children[0].append(help);box.children[1].textContent=value;box.children[1].className=style;
 box.children[2].textContent=detail;
}
function drawMetrics(){
 const data=observations(),[pt,pc]=data.at(-2)||[0,0],mins=(anchor.t-pt)/60;
 const added=anchor.count-pc,perHour=mins>0?Math.round(added*60/mins):null;
 // The chart can preview a nearby reading. Only matched reports support a delta.
 const old=inferredClose(anchor)?null:priorLine.find(([t])=>t===anchor.t)?.[1];
 const vs=old==null?null:anchor.count-old,cutoff=anchor.t===86400?'midnight':timeLabel(anchor.t);
 const diff=anchor.count-goal;
 setMeasure(0,'Since '+(pt?timeLabel(pt):'midnight'),'+'+fmt(added),mins+' min to '+(anchor.t===86400?'midnight':timeLabel(anchor.t)));
 setMeasure(1,pt?'Opens per hour':'Average per hour',perHour===null?'—':fmt(perHour),mins?(pt?'Based on last '+mins+' min':'Since midnight'):'Awaiting next report');
 setMeasure(2,'vs '+shortDate(priorDay),old>0?delta(100*vs/old):'—',
   vs===null?'No report at '+cutoff:(vs>0?'+':'')+fmt(vs)+' at '+cutoff,vs===null?'':tone(vs));
 if(!goal)setMeasure(3,'Period goal','Covered','No more opens required');
 else if(anchor.t===86400||diff>=0)setMeasure(3,diff===0?'On target':diff>0?'Above target':'Below target',fmt(Math.abs(diff)),anchor.t===86400?'At close':'At last report',tone(diff));
 else setMeasure(3,now()===86400?'Pace needed at report':'Needed per hour',fmt(Math.ceil(-diff*3600/(86400-anchor.t))),'From '+timeLabel(anchor.t)+' to midnight');

 if(inferredClose(anchor)){
   setMeasure(0,'Close source','MTD','Daily report pending');
   setMeasure(1,'Opens per hour','—','No closing report');
   setMeasure(2,'vs '+shortDate(priorDay),'—','Awaiting confirmed close');
   if(goal)setMeasure(3,'Estimated gap',fmt(Math.abs(diff)),diff>0?'Above target':diff<0?'Below target':'On target');
 }
 const p=project(anchor,86400);
 $('priorPoint').hidden=projectionTimes().length>4||now()===86400;
 $('leftAtClose').textContent=p.close===null?'—':'+'+fmt(p.close-anchor.count);
 $('nextTitle').textContent='From '+timeLabel(anchor.t);
 $('hoursLeft').textContent=Math.floor((86400-anchor.t)/3600)+'h '+Math.round((86400-anchor.t)%3600/60)+'m';
}
const priorReport=()=>allReports.filter(r=>dayOf(r)<selectedDay).at(-1)||seed;
function emptyOverview(){
 const last=priorReport(),prior=dayOf(last),s=inferredClose(last)?shortDate(prior)+' · Inferred from MTD':dateTitle(last),pending=last.mtd===null||last.t!==86400||prior!==selectedDay-1;
 const noJanuary=selectedDay>=32&&prior<=31;
 const known=noJanuary?0:sourcedMtd(last)??floorThrough(prior),target=mtdGoal(selectedDay),percent=known/target*100;
 $('mtdTitle').textContent=noJanuary?'January to date':pending?'Latest '+fullMonth(selectedDay)+' total':fullMonth(selectedDay)+' to date';
 closeAction(pending||prior===selectedDay-1&&last.t!==86400);
 const plan=buildCampaign(selectedDay,null,false,1,showingAdjusted()&&wholePeriod),today=plan.rows[selectedDay];
 const dailyTarget=targetOf(today),adjusted=dailyTarget!==today.original;
 $('miniDec').textContent=goalPct(plan.decObserved,monthGoal);
 $('miniCamp').textContent=goalPct(plan.observed,planningCheckpoint);
 $('miniCampGoal').textContent='of 8 Cr planning goal';
 for(const [id,value,target] of [['miniDec',plan.decObserved,monthGoal],['miniCamp',plan.observed,planningCheckpoint]]){
   $(id).parentElement.style.setProperty('--share',Math.min(100,100*value/target)+'%');
 }
 $('dayTargets').title='Compare reported progress through '+s;
 $('todayLabel').textContent=shortDate(selectedDay)+' · '+(adjusted?adjustmentLabel(today.adjusted-today.original)+' goal':selectedDay>31?'Working goal':'Daily target');
 $('ticker').classList.toggle('wide',fmt(dailyTarget).length>9);$('ticker').textContent=fmt(dailyTarget);
 $('ticker').setAttribute('aria-label',fmt(dailyTarget)+' target opens for '+shortDate(selectedDay));
 $('clock').textContent='IST';
 $('last').textContent=adjusted?('Original '+lakhs(today.original)+' · '+goalChange(today.adjusted-today.original).replace(/^./,c=>c.toLowerCase())+' through '+shortDate(plan.confirmedThrough)):'Reports through '+s;
 $('forecastSource').hidden=true;
 $('closeTitle').textContent=shortDate(selectedDay)+' · Daily estimate';
 $('close').textContent=lakhs(today.forecast);
 $('margin').removeAttribute('data-tone');$('margin').textContent='Based on closed days. Hourly outlook from 8 AM.';
 $('mtd').textContent=noJanuary?'—':fmt(known);$('mtdCaption').textContent=noJanuary?'Awaiting first January report':s+(pending?' · Close pending':'');
 $('monthProgress').textContent=selectedDay>31?'1–10 Jan plan · '+lakhs(target):'December target · 7.25 Cr';
 $('pct').textContent=noJanuary?'Pending':pending?'At least '+(Math.floor(percent*10)/10).toFixed(1)+'%':goalPct(known,target,1);$('gap').textContent=pending?'':known>=target?'Target reached':(selectedDay>=32?lakhs(target-known):cr(target-known))+' left';
 $('bar').style.width=Math.min(100,percent)+'%';
 $('barParent').className='track single';$('eta').textContent='';
 $('emptyTitle').textContent=shortDate(prior)+' · Latest reports';
 $('backStory').textContent=fmt(last.count)+' unique opens '+(last.t===86400?(last.source==='balance'?'· Inferred close':last.source==='published'?'· All Cities close':'· Confirmed close'):'at '+timeLabel(last.t)+' IST · Close pending');
 const rows=samples(prior).filter(([t,n])=>t||n).slice(-6);
 const bars=$('pastBars');bars.hidden=rows.length<2;
 bars.style.gridTemplateColumns='repeat('+Math.max(rows.length,1)+',minmax(0,1fr))';
 bars.innerHTML=rows.map(([t,n])=>'<div><b>'+lakhs(n)+'</b><i style="height:'+Math.max(2,115*n/Math.max(last.count,1))+'px"></i><span>'+timeLabel(t)+'</span></div>').join('');
}
function dateTitle(r){return shortDate(dayOf(r))+(r.t===86400?' close':' · '+timeLabel(r.t)+' IST')}
function signal(){
 const f=feedStatus,late=overdue();
 const state=f.state==='off'?'Slack setup':f.issue?'Check Slack':f.state==='active'?'Slack feed':f.state==='verified'?'Awaiting Slack':'Verify Slack';
 const elapsed=anchor?Math.max(0,Math.floor((now()-anchor.t)/60)):0;
 const fresh=elapsed<=0?'Just now':elapsed<60?elapsed+' min ago':Math.floor(elapsed/60)+'h '+(elapsed%60)+'m ago';
 const desc=$('shared').dataset.level==='warn'?(allReports.length||version>=0?'Sync paused · saved figures':'No connection'):version<0?'Checking for reports…':!anchor?(late?'First report overdue':shortDate(selectedDay)+' · No report yet'):anchor.t===86400?(shortDate(selectedDay)+' · '+(inferredClose(anchor)?'Inferred close':'Final count')):selectedDay!==calendarToday()?(shortDate(selectedDay)+' · Final pending'):(late?'Report overdue':anchor.source==='scheduled'?'Scheduled report':anchor.source==='slack'?'Slack report':anchor.source==='import'?'Imported report':'Last report')+' · '+fresh;
 const key=[desc,state,f.state,f.issue,f.last].join('-');
 if($('ops').open)updateOps();
 if(key===lastSignal)return;
 lastSignal=key;
 $('opsLaunch').setAttribute('aria-label',desc+'. Report health');
 $('signalText').textContent=desc;$('signalText').classList.toggle('warning',!!late||!!f.issue||$('shared').dataset.level==='warn');
}
// Restore only public view filters. Apply the week after setupDay initializes the calendar.
const viewLink=new URLSearchParams(location.search);
const linkedDay=Number(viewLink.get('day'));
if(Number.isInteger(linkedDay)&&linkedDay>=18&&linkedDay<=Math.min(41,calendarToday()))selectedDay=linkedDay;
if(!safeReports(initial.reports))throw Error('Inconsistent snapshot');
acceptReports(initial.reports);
version=initial.version;
reportSavedAt=initial.savedAt;
readSucceeded=Date.now();
syncState('Shared dashboard');
setupDay(true);
if(viewLink.get('tab')==='campaign'){
 const linkedWeek=Number(viewLink.get('week'))-1;
 if(Number.isInteger(linkedWeek)&&weekRanges[linkedWeek])selectedWeek=linkedWeek;
 // Goal adjustments require a fresh selection in Nerd mode.
 const scenarioName=viewLink.get('scenario');
 demand=scenarioName==='recent'?'recent':scenarioName==='low'?0.9:scenarioName==='high'?1.1:1;
 $('scenario').value=String(demand);
 selectTab($('tabDec'));
}
let timer,pollTimer,lastWake=-Infinity;
function sync(){
 clearTimeout(timer);
 if(tickerAsleep())return;
 const current=calendarToday();
 if(lastDay!==current){
   const follow=selectedDay===lastDay;
   if(follow)selectedDay=Math.min(current,41);
   lastDay=current;setupDay(true);refreshShared(true);
 }
 tick();signal();renderReportHours();
 const millis=Date.now()-day;
 timer=setTimeout(sync,1000-((millis%1000+1000)%1000)+8);
}
// Keep the on-screen ticker independent of reads. Align with hourly reports in IST.
function nextReadDelay(time){
 const offset=((time-day)%3600000+3600000)%3600000;
 if(offset<900000||offset>=3300000)return 15000;
 return Math.min(60000,3300000-offset);
}
function planPoll(stamp){
 clearTimeout(pollTimer);nextPollAt=0;
 if(pollSuspended||tickerAsleep())return;
 // Give brief interruptions the regular retry cadence. Longer outages taper
 // to one read every two minutes. Explicit actions never wait on this timer.
 const floor=readFailures<4?0:readFailures===4?30000:readFailures===5?60000:120000;
 const nowMs=Date.now();
 const wait=Math.max(nextReadDelay(stamp),floor);
 nextPollAt=nowMs<stamp?nowMs+wait:Math.max(nowMs+1,stamp+wait);
 pollTimer=setTimeout(poll,nextPollAt-nowMs);
}
function poll(){
 if(pollSuspended||tickerAsleep())return;
 refreshShared(true);
 // If the form, deduplication or an existing read prevented a new check,
 // retain a single timer. An active request will re-arm it on completion.
 if(!reading)planPoll(Date.now());
}
function pauseDashboard(){
 pollSuspended=true;nextPollAt=0;
 clearTimeout(timer);clearTimeout(pollTimer);lastWake=-Infinity;
}
function wakeDashboard(){
 if(tickerAsleep()){pauseDashboard();return}
 pollSuspended=false;
 const stamp=Date.now();
 if(stamp>=lastWake&&stamp-lastWake<1000)return;
 lastWake=stamp;
 sync();poll();
}
window.addEventListener('pagehide',pauseDashboard);
window.addEventListener('pageshow',e=>{if(e.persisted)wakeDashboard()});
document.addEventListener('visibilitychange',wakeDashboard);
window.addEventListener('online',()=>{if(!tickerAsleep())poll()});
if(!tickerAsleep()){sync();planPoll(Date.now())}
;(()=>{
 const address=new URL('./',location.href).href;
 const root=document.createElement('div');
 root.id='shareRoot';
 root.innerHTML=`<button id="shareToggle" type="button" aria-label="Share" aria-controls="shareList" aria-expanded="false" title="Share or download">
 <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3m-4 4 4-4 4 4M5 11H4v9h16v-9h-1"/></svg><span>Share</span></button>
 <div id="shareList" hidden role="group" aria-labelledby="shareHeading">
 <div id="shareHeading"></div>
 <p id="sharePreview" class="mini" hidden></p>
 <button type="button" id="copyReport"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H4v13h1M11 12h6m-6 4h4"/></svg>Copy summary</button>
 <button type="button" id="copyAddress"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m10 7 2-2a5 5 0 0 1 7 7l-2 2M7 10l-2 2a5 5 0 0 0 7 7l2-2m-6-1 8-8"/></svg>Copy link</button>
 <button type="button" id="shareWidget"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><path d="M3 10h18M10 10v11"/></svg>Widget options</button>
 <button type="button" id="campaignCsv" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/></svg>Campaign CSV</button>
 <button type="button" id="exportCsv"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m4-4-4 4-4-4M4 16v4h16v-4"/></svg>App opens CSV</button>
 <button type="button" id="sessionCsv" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4"/></svg>Sessions CSV</button>
 </div>`;
 $('focus').before(root);
 const toggle=$('shareToggle'),list=$('shareList');
 const campaignView=()=>!$('decPage').hidden;
 const sharingPreview=()=>campaignView()&&showingAdjusted()&&previewPlan&&book?.previewAllowed;
 const setOpen=(show,refocus=false)=>{
   if(show){
     $('campaignCsv').hidden=!campaignView();
     $('exportCsv').hidden=campaignView()||!anchor;
     $('sessionCsv').hidden=campaignView()||!sessionRows().length;
     const campaign=campaignView(),personal=!campaign&&anchor&&!showingAdjusted()&&goal!==plannedCount(selectedDay);
     const heading=!campaign?'App opens · '+shortDate(selectedDay):
       document.body.classList.contains('nerd')?'Campaign · '+spanDates(...weekRanges[selectedWeek]):
       'Campaign · as of '+shortDate(selectedDay);
     writeText('shareHeading',heading);
     const note=sharingPreview()?'Summary and CSV include the preview. Links open with original goals.':
       personal?'The summary uses the original plan. Your personal goal stays on this device.':
       showingAdjusted()?'Links open with original goals.':'';
     writeText('sharePreview',note);
     $('sharePreview').hidden=!note;
     for(const id of ['copyReport','copyAddress'])$(id).setAttribute('aria-describedby',note?'shareHeading sharePreview':'shareHeading');
   }
   list.hidden=!show;toggle.setAttribute('aria-expanded',String(show));
   if(refocus)toggle.focus();
 };
 toggle.onclick=()=>setOpen(list.hidden);
 root.onkeydown=e=>{
   if(e.key==='Escape'&&!list.hidden){e.preventDefault();setOpen(false,true);return}
   if(!['ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();setOpen(true);
   const buttons=Array.from(list.querySelectorAll('button:not([hidden])')),i=buttons.indexOf(e.target);
   buttons[(i<0?(e.key==='ArrowUp'?buttons.length-1:0):(i+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length)].focus();
 };
 const dismiss=e=>{if(!list.hidden&&!root.contains(e.target))setOpen(false)};
 document.addEventListener('pointerdown',dismiss);
 document.addEventListener('focusin',dismiss);
 function shareLink(){
   // Never forward the incoming URL, local goal, preview switch, credentials or hash.
   const q=new URLSearchParams({day:String(selectedDay)});
   if(campaignView()){
     q.set('tab','campaign');
     if(!document.body.classList.contains('nerd'))return address+'?'+q;
     q.set('week',String(selectedWeek+1));
     q.set('scenario',demand==='recent'?'recent':demand<1?'low':demand>1?'high':'base');
   }
   return address+'?'+q;
 }
 function campaignLines(lines){
   const {rows,observed,pending,cut,hit,hitVerified,end,decEnd}=book;
   const last=anchor||priorReport(),decClosed=verifiedDay(latestFor(31))&&cut>=31;
   const closed=decClosed&&cut===41&&verifiedDay(anchor)&&!pending;
   const [a,b]=weekRanges[selectedWeek],days=rows.slice(a,b+1);
   const weekGoal=sumRange(a,b,d=>targetOf(rows[d])),finish=sumRange(a,b,d=>rows[d].forecast);
   const done=days.every(r=>r.complete&&r.source!=='balance');
   const basis=adjustedView?(book.across?'Campaign-adjusted':'MTD-adjusted'):'Original';
   const scenario=forecastName();
   lines.push('December · '+fmt(book.decObserved)+' of 7.25 Cr · '+goalPct(book.decObserved,monthGoal)+(book.decVerified?' · final':cut>=31?' · close pending':''));
   if(cut>31){
     if(dayOf(last)<=31)lines.push('January MTD pending.');
     else{
       const basis=inferredClose(last)?' · inferred close':last.mtd===null?' · minimum, prior close pending':last.reportedMtd?' · reported':morning(last.t)&&!last.fixed?' · calculated':'';
       lines.push('January MTD · '+fmt(observed-book.decObserved)+basis+' as of '+dateTitle(last));
     }
   }
   const provisional=pending||last.source==='balance'||((cut>31||cut===31&&calendarToday()>31)&&!book.decVerified);
   lines.push('Campaign to date · '+(pending?'at least ':'')+fmt(observed)+' of 8 Cr planning goal · '+goalPct(observed,planningCheckpoint)+(provisional?' · provisional':'')+' · '+dateTitle(last));
   lines.push('Working plan · '+cr(campaignGoal)+' · '+goalPct(observed,campaignGoal)+(provisional?' · provisional':''));
   if(pending)lines.push('Prior close pending. The campaign total is provisional.');
   if(last.source==='balance')lines.push(shortDate(dayOf(last))+' close inferred from the next MTD.');
   if(!anchor)lines.push(cut<calendarToday()?'No report for '+shortDate(cut)+'.':'Waiting for the first '+shortDate(cut)+' report.');
   lines.push(scenario+(cut<41?' from '+shortDate(cut+1):' · no future days')+' · '+basis.toLowerCase()+' goals');
   if(sharingPreview())lines.push('Preview only · goals include the projected '+shortDate(cut)+' close.');
   lines.push('31 Dec '+(decClosed?'close':'projection')+' · '+cr(decEnd)+' / 7.25 Cr');
   lines.push('10 Jan '+(closed?'close':'projection')+' · '+cr(end)+' / 8 Cr planning goal · '+changeText(end-planningCheckpoint)+' · '+changeText(end-campaignGoal)+' vs '+cr(campaignGoal)+' working plan');
   if(!hitVerified&&observed>=campaignGoal)lines.push('Working plan reported by '+shortDate(dayOf(last)));
   else if(hit)lines.push((hitVerified?'Working plan reached':'Projected date to hit '+cr(campaignGoal))+' · '+shortDate(hit));
   const deltaGoal=weekGoal-sumRange(a,b,d=>rows[d].original);
   lines.push(spanDates(a,b)+' · '+basis+' weekly goal '+lakhs(weekGoal)+(deltaGoal?' · '+goalChange(deltaGoal):''));
   lines.push('1–10 Jan working plan · '+cr(januaryGoal)+' · holiday and supply assumptions');
   if(!done&&days.some(r=>r.actual!=null)){
     const tally=sumRange(a,b,d=>rows[d].actual??0);
     lines.push('Week so far · '+lakhs(tally)+(days.some(r=>r.partial)?' (includes partial reports)':'')+(days.some(r=>r.source==='balance')?' · Inferred finishes excluded':''));
   }
   lines.push((done?'Week closed':'Projected week finish')+' · '+lakhs(finish)+' · '+changeText(finish-weekGoal));
 }
 function dailyLines(lines){
   const r=anchor,last=r||priorReport(),final=r?.t===86400;
   const target=plannedCount(selectedDay);
   // A full-day goal is not an intraday plan. Only judge a deficit at close.
   const progress=amount=>{
     if(!r)return '';
     if(final)return ' · '+changeText(r.count-amount)+(inferredClose(r)?' (inferred)':' at close');
     return ' · '+(r.count<amount?goalSize(amount-r.count)+' to go':r.count===amount?'Goal reached':goalSize(r.count-amount)+' above goal')+' at last report';
   };
   const adjusted=showingAdjusted()&&goal!==target;
   if(adjusted)lines.push(adjustmentLabel(goal-target)+' daily goal · '+fmt(goal)+progress(goal));
   if(!r){
      const today=buildCampaign(selectedDay,null).rows[selectedDay];
      lines.push('No report yet for '+shortDate(selectedDay)+'.');
      lines.push('Daily outlook · '+lakhs(today.forecast)+' based on closed days');
   }
   lines.push(dateTitle(last)+' · '+fmt(last.count)+' daily unique app opens'+(last.source==='balance'?' (inferred from MTD)':last.t===86400?' (final)':!r?' (close pending)':''));
   if(selectedDay>=32&&dayOf(last)<=31)lines.push('January MTD pending.');
   else{
     const pending=last.mtd===null||!r&&(last.t!==86400||dayOf(last)!==selectedDay-1);
     const label=pending?'Minimum MTD':last.reportedMtd?'Reported MTD':morning(last.t)&&!last.fixed?'Calculated MTD':'MTD';
     lines.push(label+' · '+fmt(sourcedMtd(last)??floorThrough(dayOf(last)))+' as of '+dateTitle(last));
     if(last.reportedMtd)lines.push('Calculated MTD · '+fmt(last.mtd));
     if(last.mtd===null)lines.push(shortDate(previousGap(dayOf(last)))+' close pending.');
   }
   const pace=secondPace(target);
   if(pace){
     const recent=pace.recent===null?'':timeLabel(pace.from)+' – '+timeLabel(r.t)+' IST · '+perSec(pace.recent)+' opens/sec reported · ';
     const required=(p,label)=>perSec(p.needed)+' opens/sec needed from '+timeLabel(r.t)+' to midnight for the '+label;
     lines.push(recent+(pace.left?required(pace,'original plan'):'Original goal covered'));
     const revised=adjusted?secondPace(goal):null;
     if(revised?.left)lines.push(required(revised,'adjusted goal'));
   }
   if(hasForecast(r)){
     const finish=project(r,86400).count;
     const avg=pace?' at '+perSec((finish-r.count)/pace.seconds)+' opens/sec after the report':'';
     lines.push((oldForecast()?'Last midnight projection':'Midnight projection')+' · '+fmt(finish)+' est.'+avg+' · '+changeText(finish-target)+' vs original plan');
   }
   else if(!final)lines.push('Midnight projection pending.');
   lines.push('Original daily goal · '+fmt(target)+progress(target));
 }
 function summaryText(){
   const lines=['District EOY Ticker · '+(campaignView()?'Campaign period':'App opens')+' · '+longDate(selectedDay)];
   if(version<0||$('shared').dataset.level==='warn')lines.push('Data may be stale. Latest sync unconfirmed.');
   if(overdue())lines.push('Stale data · '+(anchor?'latest report':'first report')+' overdue.');
   else if(selectedDay<calendarToday()&&anchor?.t!==86400)lines.push('Day ended · final count pending. Any projection is stale.');
   if(campaignView())campaignLines(lines);else dailyLines(lines);
   const closed=confirmedThroughDay(selectedDay);
   if(closed){
     const data=comparisonRows(closed);
     lines.push('Confirmed through '+shortDate(dayOf(closed))+' vs original plan');
     lines.push(...data.rows.map(scoreText));
     lines.push(data.note);
   }
   if(showingAdjusted()){
     const across=wholePeriod&&(selectedDay<=31||verifiedDay(latestFor(31)));
     lines.push('Link opens with original goals. In Nerd mode select Adjusted'+(across?' and Across campaign':'')+'.'+(sharingPreview()?' Then enable Preview estimated close, if still available.':''));
   }
   lines.push(shareLink());return lines.join('\n');
 }
 async function copy(text,message){
   setOpen(false,true);
   try{await navigator.clipboard.writeText(text);notice(message)}
   catch{
     const dialog=document.createElement('dialog');
     dialog.setAttribute('aria-labelledby','copyHelp');
     dialog.innerHTML='<form method="dialog"><h2 id="copyHelp">Copy manually</h2><p class="mini">Copy the selected text using your device’s copy command.</p><textarea readonly aria-label="Text to copy"></textarea><button type="submit" class="primary">Done</button></form>';
     document.body.append(dialog);
     const field=dialog.querySelector('textarea');field.value=text;
     dialog.onclose=()=>{dialog.remove();toggle.focus()};
     dialog.showModal();field.focus();field.select();
   }
 }
 $('copyAddress').onclick=()=>copy(shareLink(),showingAdjusted()?'Link copied with original goals':'Dashboard link copied');
 $('copyReport').onclick=()=>copy(summaryText(),'Summary copied');
 $('campaignCsv').onclick=()=>{setOpen(false,true);if(campaignView())$('planCsv').click()};
 function makeCsv({iso,reports,projections,reported,final}){
   const rows=['Report date,Time (IST),Type,Cumulative unique opens,Interval minutes,Added in interval,Source,MTD calculated,MTD reported'];
   let lastT=0,lastN=0;
   const add=([t,n],type)=>{
     if(t<lastT||(t===lastT&&rows.length>1)||!Number.isFinite(n))return;
     const stamp=String(Math.floor(t/3600)).padStart(2,'0')+':'+String(Math.floor(t/60)%60).padStart(2,'0');
     const r=extra.find(x=>x.t===t);
     rows.push([iso,stamp,postedAt(t)?csvLabel():type,n,(t-lastT)/60,n-lastN,postedAt(t)?'Hourly CSV':type.includes('orecast')?'Model':sourceName(r),r?.fixed?'':r?.mtd??'',r?.reportedMtd??(r?.fixed?r.mtd:'')].join(','));
     lastT=t;lastN=n;
   };
   for(const row of reports)add(row,final&&row[0]===reported?.t?(reported.source==='balance'?'Calculated from MTD':'Final'):'Reported');
   if(reported)add([reported.t,reported.count],final?'Final':'Reported');
   if(!final){
     const prior=oldForecast()||version<0||$('shared').dataset.level==='warn';
     for(const row of projections)add(row,prior?'Prior forecast':'Forecast');
   }
   return rows.length>1?rows.join('\r\n')+'\r\n':'';
 }
 $('sessionCsv').hidden=!sessionRows().length;
 $('sessionCsv').onclick=()=>{
   setOpen(false,true);
   const rows=['Date,Hour start (IST),Sessions,Prior hour,Same hour yesterday,Same hour last week,Source'];
   for(const r of sessionRows())rows.push([isoDate(selectedDay),pad(r.sessionHour)+':00',r.sessions,r.previous,r.yesterday,r.lastWeek,r.fromCsv?'Session CSV':'Report'].join(','));
   if(rows.length>1)downloadRows(rows.join('\r\n')+'\r\n','sessions',isoDate(selectedDay));
 };
 $('exportCsv').onclick=()=>{
   setOpen(false,true);
   const data=getExportData(),csv=makeCsv(data);
   if(!csv)return notice('No figures available for '+data.date+'.');
   downloadRows(csv,'opens',data.iso);
 };
 function downloadRows(csv,type,iso){
   const a=document.createElement('a');
   a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}));
   a.download='district-'+type+'-'+iso+'.csv';
   document.body.append(a);a.click();a.remove();
   setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 };
})();


// Only the first explicit activation of each feature on this page is counted.
// Static, same-origin paths only. No payloads, query strings, cookies or persistent IDs.
;(()=>{
 const excluded=$('usageOff'),key='district.skipFeatureCounts';
 const privateView=navigator.globalPrivacyControl===true||navigator.doNotTrack==='1'||window.doNotTrack==='1';
 let localOff=false;
 try{localOff=localStorage.getItem(key)==='1'}catch{}
 excluded.disabled=privateView;
 excluded.checked=privateView||localOff;
 excluded.onchange=()=>{try{localStorage.setItem(key,excluded.checked?'1':'0')}catch{}};
 window.addEventListener('storage',e=>{if(e.key===key)excluded.checked=privateView||e.newValue==='1'});
 const names=new Map([
   ['tabDec','december'],['seeMtd','december'],['modeRep','reported'],['focus','fullscreen'],
   ['showLog','history'],['shareToggle','share'],['exportCsv','csv'],['sessionCsv','csv'],
   ['planCsv','csv'],['campaignCsv','csv'],['viewAdjusted','adjusted'],['calendarAdjusted','adjusted'],['dayAdjusted','adjusted'],['edit','update'],['openCorrect','correction'],['correctDirect','correction']
 ]);
 const used=new Set();
 function record(feature){
   if(!feature||used.has(feature)||excluded.checked||privateView||navigator.webdriver||document.hidden)return;
   used.add(feature);
   try{fetch('/district-eoy-ticker/usage/'+feature+'.txt',{credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer',mode:'same-origin',redirect:'error',priority:'low'}).catch(()=>{})}catch{}
 }
 document.addEventListener('click',e=>{
   if(!e.isTrusted||!(e.target instanceof Element))return;
   const control=e.target.closest('button,summary');
   if(!control)return;
   if(control.matches('#weekly [data-week]')){record('weekly');return}
   if(control.matches('#sessionSection > summary')){if(!$('sessionSection').open)record('sessions');return}
   if(control.id==='showLog'&&control.getAttribute('aria-expanded')==='true')return;
   if(control.id==='tabDec'&&control.getAttribute('aria-selected')==='true')return;
   record(control.classList.contains('rowEdit')?'correction':names.get(control.id));
 },true);
 document.addEventListener('keydown',e=>{
   if(e.isTrusted&&['ArrowLeft','ArrowRight','End'].includes(e.key)&&e.target===$('tabHour')&&$('tabDec').getAttribute('aria-selected')==='true')record('december');
 });
})();

;(()=>{
 const preference='district.ticker.depth.v1',deepLink=viewLink.get('tab')==='campaign'&&['week','scenario'].some(k=>viewLink.has(k));
 let preferred='noob',advanced=null;
 try{preferred=localStorage.getItem(preference)||'noob'}catch(_){}
 function switchMode(isNerd,user=false){
   if(!isNerd){
     if(document.body.classList.contains('nerd'))advanced={demand,selectedWeek,day:selectedDay,inspected:activeDay};
     adjustedView=false;wholePeriod=false;demand=1;previewPlan=false;selectedWeek=weekIndex(activeDay);
   }else if(advanced){
     demand=advanced.demand;
     if(advanced.day===selectedDay&&advanced.inspected===activeDay)selectedWeek=advanced.selectedWeek;
     advanced=null;
   }
   document.body.classList.toggle('nerd',isNerd);
   $('nerd').setAttribute('aria-pressed',String(isNerd));$('noob').setAttribute('aria-pressed',String(!isNerd));
   $('scenario').value=String(demand);
   if(user){
     try{localStorage.setItem(preference,isNerd?'nerd':'noob')}catch(_){}
     if(!isNerd){$('reportLog').hidden=true;$('showLog').setAttribute('aria-expanded','false');$('forecastBody').hidden=false;$('showLog').textContent='Report history'}
   }
   refreshGoalView();
   updateDepthHint();
 }
 $('noob').onclick=()=>switchMode(false,true);
 $('nerd').onclick=()=>switchMode(true,true);
 $('depthOpen').onclick=()=>{
   const campaign=!$('decPage').hidden;
   switchMode(true,true);
   if(campaign){$('weekTitle').focus({preventScroll:true});$('weekPanel').scrollIntoView?.({block:'start'})}
   else if(anchor){
     $('hourPanel').scrollIntoView?.({block:'start'});
     $($('showLog').hidden?'hourLabel':'showLog').focus({preventScroll:true});
   }
   else if($('jumpBack').textContent){$('jumpBack').focus({preventScroll:true});$('emptyDay').scrollIntoView?.({block:'nearest'})}
 };
 switchMode(deepLink||preferred==='nerd');
 if(deepLink&&location.hash==='#calendarPanel')requestAnimationFrame(()=>$('calendarPanel').scrollIntoView?.({block:'start'}));
})();
function updateDepthHint(){
 if(!$('depthText'))return;
 const sessions=anchor&&sessionRows().length?' and hourly sessions':'';
 $('depthText').textContent=!$('decPage').hidden?'Weekly totals, daily plans and calendar':
   !anchor?'Review earlier reports':!projectionTimes().length?'Report history'+sessions:
   oldForecast()?'Report history and past forecasts':sessions?'Hourly forecasts and sessions':'Hourly forecasts';
}

// The opener owns the only snapshot, clock and refresh loop. The compact surface
// can live here or in a same-origin document picture-in-picture window.
function runningStandalone(){return navigator.standalone===true||window.matchMedia?.('(display-mode: standalone)')?.matches===true}
function createCompactWidget(hostDocument=document){
 const doc=hostDocument,root=doc.documentElement,node=doc.createElement('a');
 node.id='districtWidget';
 node.href=new URL('./',location.href).href;
 if(doc!==document){node.target='_blank';node.rel='noopener noreferrer'}
 node.innerHTML=`
 <span class="dwTop"><img src="/district-eoy-ticker/district.webp" width="1433" height="399" alt="District">
   <span class="dwStatus"></span>
   <svg class="dwArrow" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 16 16 4M5 4h11v11"/></svg>
 </span>
 <span class="dwReading">
   <span class="dwCaption"><span class="dwDate"></span><span class="dwTime"></span></span>
   <span class="dwData">
     <strong class="dwNumber"></strong>
     <span class="dwTrend" aria-hidden="true">
       <svg viewBox="0 0 300 86" preserveAspectRatio="none" fill="none">
         <defs><linearGradient id="dwGlow" x1="0" x2="0" y1="0" y2="1"><stop stop-color="currentColor" stop-opacity=".27"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs>
         <path class="dwShade" fill="url(#dwGlow)"/><path class="dwCurve" stroke="currentColor" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-linejoin="round"/>
       </svg>
       <span class="dwAxis"><span>Midnight</span><span class="dwEnd"></span></span>
     </span>
   </span>
 </span>
 <span class="dwSummary">
   <span class="dwWait"></span>
   <span class="dwPrediction"><span class="dwModel"></span><strong class="dwEstimate"></strong></span>
 </span>
 <span class="dwProgress">
   <span class="dwDec"><span>December</span><strong></strong><span class="dwTrack"><i></i></span><span class="dwGoal"></span></span>
   <span class="dwCamp"><span>Campaign</span><strong></strong><span class="dwTrack"><i></i></span><span class="dwGoal"></span></span>
 </span>
 <span class="dwFoot"><span class="dwNote"></span><span>Open dashboard ↗</span></span>`;
 const el=selector=>node.querySelector('.dw'+selector);
 const say=(key,value)=>{el(key).textContent=value};
 let previous='';
 function progress(key,total,target,suffix){
   say(key+' strong',goalPct(total,target));
   say(key+' .dwGoal',cr(target)+' '+suffix);
   el(key+' i').style.width=Math.min(100,100*total/target)+'%';
 }
 function curve(r){
   const pts=samples(dayOf(r)).filter(([t])=>t<=r.t);
   el('Trend').hidden=pts.length<4||!r.count||!r.t||inferredClose(r)||pts.some(([time],i)=>i>0&&time-pts[i-1][0]>9000);
   if(el('Trend').hidden)return;
   const path=pts.map(([t,n],i)=>(i?'L':'M')+(300*t/r.t).toFixed(1)+' '+(81-75*n/r.count).toFixed(1)).join(' ');
   el('Curve').setAttribute('d',path);
   el('Shade').setAttribute('d',path+'V86H0Z');
   say('End',r.t===86400?'Day end':timeLabel(r.t));
 }
 function render(){
   const today=calendarToday(),cut=Math.min(today,41),current=latestFor(cut);
   const last=current||allReports.findLast(r=>dayOf(r)<cut)||seed;
   const dayNo=dayOf(last),closed=last.t===86400,inferred=last.source==='balance';
   const offline=$('shared').dataset.level==='warn',unloaded=version<0&&!allReports.length;
   const seconds=Math.floor((Date.now()-day)/1000)-(cut-18)*86400;
   const late=!current?seconds>=4500:!closed&&seconds-current.t>=4500;
   const key=[version,today,dayNo,last.count,last.t,offline,late,feedStatus.issue].join('/');
   if(previous===key)return;
   previous=key;
   const pending=!current||!closed&&today>cut;
   const status=unloaded?(offline?'Offline':'Checking…'):offline?'Offline · saved':inferred?'Inferred close':closed?'Final':pending?'Close pending':late?'Overdue':feedStatus.issue?'Check report':'Reported';
   const time=closed?'Midnight IST':timeLabel(last.t)+' IST';
   const label=unloaded?shortDate(cut):shortDate(dayNo);
   node.dataset.tone=unloaded||inferred?'soft':offline||!closed&&(pending||late)||feedStatus.issue?'warn':'ok';
   say('Status',status);say('Date',label+' · Unique opens');say('Time',unloaded?'IST':time);
   say('Number',unloaded?'—':fmt(last.count));
   node.classList.toggle('dwWide',fmt(last.count).length>9);
   el('Trend').hidden=true;
   el('Progress').hidden=unloaded;
   el('Prediction').hidden=unloaded;
   el('Wait').hidden=!!current&&!unloaded;
   if(unloaded){
     say('Wait',offline?'No saved report':'Checking for reports…');
     say('Note','India time');
     node.setAttribute('aria-label','District · '+el('Wait').textContent+' · Open dashboard');
     return;
   }
   curve(last);
   const projected=hasForecast(current)?project(current,86400).close:null;
   const plan=buildCampaign(cut,projected),row=plan.rows[cut];
   const date=shortDate(cut);
   let model,value;
   if(!current){
     say('Wait',date+' · '+(today>cut?'Final count pending':late?'First report overdue':'Awaiting first report'));
     model=date+' forecast';value=lakhs(row.forecast);
   }else if(closed){
     model=cut>31?'Working daily goal':'Daily goal';value=lakhs(row.original);
   }else if(Number.isFinite(projected)){
     model=late||offline||pending?'Last close forecast':'Midnight forecast';value=lakhs(projected);
   }else{
     model='Midnight forecast';value='Pending';
   }
   say('Model',model);say('Estimate',value);
   progress('Dec',plan.decObserved,monthGoal,'goal');
   // Match the Campaign card. The working plan has its own progress bar.
   progress('Camp',plan.observed,planningCheckpoint,'goal');
   say('Note',plan.pending||inferred?'Provisional totals':'Daily unique opens');
   node.setAttribute('aria-label',['District',status,label,unloaded?'':time,fmt(last.count)+' daily unique app opens',!current?el('Wait').textContent:'',model+' '+value,'December '+goalPct(plan.decObserved,monthGoal),'Campaign '+el('Camp strong').textContent+' of 8 Cr planning goal','Open dashboard'].filter(Boolean).join(' · '));
 }
 const watcher=new MutationObserver(render);
 for(const id of ['clock','signalText','shared'])watcher.observe($(id),{childList:true,subtree:true,characterData:true});
 root.classList.add('districtWidgetMode');
 doc.body.append(node);
 render();
 return {node,render,destroy(){watcher.disconnect();node.remove();root.classList.remove('districtWidgetMode')}};
}
;(()=>{
 if(viewLink.get('widget')!=='1'&&!(runningStandalone()&&viewLink.get('setup')==='widget'))return;
 document.querySelector('meta[name=theme-color]')?.setAttribute('content','#171328');
 document.title='District · App opens';
 createCompactWidget(document);
})();

;(()=>{
 const url=new URL('/district-eoy-ticker/?widget=1',location.href).href;
 const sheet=$('widgetSheet'),result=$('widgetResult'),manual=$('manualWidget');
 const deviceButtons=[['Desktop','desktopSetup'],['Apple','appleSetup'],['Android','androidSetup']];
 function platform(key){
   for(const [name,id] of deviceButtons){
     $('for'+name).setAttribute('aria-pressed',String(name===key));$(id).hidden=name!==key;
   }
   result.textContent='';manual.hidden=true;manual.value='';
 }
 for(const [name] of deviceButtons)$('for'+name).onclick=()=>platform(name);
 const isApple=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const device=isApple?'Apple':/Android/.test(navigator.userAgent)?'Android':'Desktop';
 const install=$('installWidget'),launch=$('widgetLaunch'),info=$('installationStatus');
 let offer=null,installing=false,installed=runningStandalone(),requested=false,useNavigator=typeof navigator.install==='function'&&window.top===window;
 function available(){return !installed&&!installing&&(!!offer||useNavigator&&!requested)}
 function refreshOffers(){
   const enabled=available();
   launch.disabled=installing;install.disabled=!enabled;
   launch.title=enabled?'Install the compact ticker':installed?'Ticker options':'Add the ticker to this device';
   launch.setAttribute('aria-label',installed?'Widget options':'Install District Ticker');
   launch.querySelector('span').textContent=installed?'Widget':'Install';
   $('installWidget').hidden=!enabled;
   if(enabled)launch.removeAttribute('aria-haspopup');else launch.setAttribute('aria-haspopup','dialog');
   $('installedRow').hidden=!installed;
   $('installationHelp').hidden=!enabled||device!=='Desktop';
   if(installed)info.textContent='Ticker installed. Open District from your apps.';
 }
 function installedNow(){
   installed=true;offer=null;installing=false;refreshOffers();
   if(!sheet.open&&!runningStandalone())notice('District Ticker installed');
 }
 window.addEventListener('appinstalled',installedNow);
 window.addEventListener('beforeinstallprompt',event=>{
   if(typeof event.prompt!=='function'||viewLink.get('widget')==='1'||runningStandalone())return;
   event.preventDefault();
   installed=false;offer=event;requested=false;info.textContent='';
   refreshOffers();
 });
 function updateSample(){
   const today=Math.min(calendarToday(),41);
   const last=allReports.findLast(r=>dayOf(r)<=today)||(version>=0?seed:null);
   $('sampleNumber').textContent=last?fmt(last.count):'—';
   $('sampleTime').textContent=last?dateTitle(last)+(last.source==='balance'?' · Inferred':last.t===86400?' · Final':dayOf(last)<today?' · Close pending':' · Reported')+(version<0?' · Saved':''):'Waiting for a saved report';
 }
 function openSetup(){
   platform(device);
   updateSample();refreshOffers();
   $('floatHelp').textContent=window.documentPictureInPicture?.requestWindow?'To keep it above other windows, leave this tab open.':'Opens a small window or a new tab, depending on your browser.';
   if(!sheet.open)sheet.showModal();
   sheet.scrollTop=0;
 }
 async function requestInstall(){
   if(installing)return;
   if(!available()){openSetup();return}
   const event=offer;
   offer=null;requested=true;installing=true;
   refreshOffers();
   info.textContent='Confirm in your browser to install the ticker.';
   try{
     if(event){
       // Consume each browser offer once, in the original user gesture.
       const promptResult=await event.prompt();
       const choice=promptResult?.outcome?promptResult:await event.userChoice;
       if(installed)return;
       if(choice?.outcome==='accepted'){
         info.textContent='Installation requested. Your browser will finish adding the ticker.';
         if(!sheet.open)notice('Installation requested');
         return;
       }
       if(!sheet.open)openSetup();
       info.textContent='Installation cancelled. You can still open the compact view.';
     }else{
       await navigator.install();
       if(!installed)installedNow();
     }
   }catch(error){
     if(!installed){
       if(!sheet.open)openSetup();
       info.textContent=error?.name==='AbortError'?'Installation cancelled.':'Use the browser steps below to add the ticker.';
     }
   }finally{
     installing=false;refreshOffers();
   }
 }
 install.onclick=launch.onclick=requestInstall;
 $('installationHelp').onclick=openSetup;
 $('shareWidget').onclick=()=>{$('shareList').hidden=true;$('shareToggle').setAttribute('aria-expanded','false');openSetup()};
 refreshOffers();
 const sampleUpdates=new MutationObserver(()=>{if(sheet.open)updateSample()});
 sampleUpdates.observe($('shared'),{childList:true,subtree:true,characterData:true});
 $('closeWidget').onclick=()=>sheet.close();
 sheet.addEventListener('close',()=>{manual.value='';result.textContent=''});
 sheet.addEventListener('click',e=>{if(e.target!==sheet)return;const b=sheet.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)sheet.close()});
 const copy=async(content,success)=>{
   manual.hidden=true;
   try{await navigator.clipboard.writeText(content);result.textContent=success}
   catch(_){manual.value=content;manual.hidden=false;manual.focus();manual.select();result.textContent='Select the text below and copy it.'}
 };
 $('copyCompact').onclick=()=>copy(url,'Widget link copied.');
 $('floatWidget').onclick=async()=>{
   if(window.documentPictureInPicture?.requestWindow){
     try{
       const pip=await window.documentPictureInPicture.requestWindow({width:382,height:250});
       const doc=pip.document;
       doc.title='District · App opens';
       const style=doc.createElement('style');
       style.textContent=document.querySelector('style').textContent;
       doc.head.append(style);
       const surface=createCompactWidget(doc);
       surface.node.querySelector('img').src=new URL('/district-eoy-ticker/district.webp',location.href).href;
       floatingTicker=pip;
       pip.addEventListener('pagehide',()=>{surface.destroy();if(floatingTicker===pip){floatingTicker=null;if(document.hidden)pauseDashboard()}},{once:true});
       sheet.close();
       return;
     }catch(_){result.textContent='Floating view unavailable here. Open the compact view instead.';return}
   }
   const popup=window.open('/district-eoy-ticker/?widget=1','DistrictOpens','popup,width=384,height=288,resizable=yes,scrollbars=yes');
   if(popup){popup.focus();sheet.close()}else result.textContent='Open the compact view below to use a separate tab.';
 };
 if(viewLink.get('setup')==='widget'&&!document.documentElement.classList.contains('districtWidgetMode'))openSetup();
})();

// Report health always follows the clock in India, independent of the viewed date.
// It uses the dashboard's read loop and never submits reports in the background.
;(()=>{
 const panel=$('ops'),stamp=new Intl.DateTimeFormat('en-IN',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit',second:'2-digit',hour12:false,timeZone:'Asia/Kolkata'});
 const when=ms=>stamp.format(new Date(ms))+' IST';
 const set=(id,msg)=>{if($(id).textContent!==msg)$(id).textContent=msg};
 const dates=days=>days.map(d=>shortDate(d)).join(', ');
 function summary(){
   const today=calendarToday(),cut=Math.min(today,41),finished=today>41;
   const connected=version>=0&&$('shared').dataset.level!=='warn';
   const saved=storedReports.findLast(r=>dayOf(r)<=cut)||(version>=0?seed:null);
   const current=saved&&dayOf(saved)===cut?saved:null;
   const seconds=Math.floor((Date.now()-day)/1000)-(cut-18)*86400;
   const late=lateAt(cut,current);
   const missing=[],inferred=[],gaps=[];
   let overdueSpan='';
   const daily=new Map([[18,seed]]),hours=new Set();
   for(const row of storedReports){
     const d=dayOf(row);
     daily.set(d,row);
     if(row.t<86400&&d>=cut-1&&d<=cut)hours.add(d*24+Math.floor(row.t/3600));
   }
   for(let d=18;d<today;d++){
     const row=daily.get(d);
     if(row?.source==='balance'&&row.t===86400)inferred.push(d);
     else if(row?.t!==86400)missing.push(d);
   }
   // Group by the timestamp of the cumulative snapshot, never by its session hour.
   for(let d=Math.max(19,cut-1);d<=cut;d++){
     for(const [t] of csvHistory(d,true))hours.add(d*24+Math.floor(t/3600));
     const absent=[];
     for(let h=0;h<24;h++)if((cut-d)*86400+seconds>=3600*h+900&&!hours.has(d*24+h))absent.push(h);
     if(absent.length){
       const spans=[];
       for(let i=0;i<absent.length;i++){
         const first=absent[i];
         while(absent[i+1]===absent[i]+1)i++;
         spans.push(pad(first)+':00'+(first===absent[i]?'':'–'+pad(absent[i])+':00'));
         if(d===cut&&late&&first*3600>(current?.t??-1))overdueSpan=spans.at(-1);
       }
       gaps.push(shortDate(d)+' · '+spans.join(', '));
     }
   }
   const f=feedStatus,mode=connected?'Shared reports':'Unverified';
   const dClose=missing.at(-1)??inferred.at(-1);
   let heading='Reports up to date',advice='The latest report is within 75 minutes. Daily closes are accounted for.',tone='ok',action='',target=cut,kind='';
   if(!connected){
     const checking=version<0&&$('shared').dataset.level!=='warn';
     heading=checking?'Checking the shared dashboard':saved?'Showing saved figures':'No verified data available';
     tone=checking?'check':'warn';
     advice=checking?'Waiting for the first response.':'Sync is unavailable. The ticker will retry automatically. Check the connection before editing.';
     kind='check';action='Retry sync';
   }else if(late){
     tone='warn';heading=current?'Hourly report overdue':'First report overdue';
     advice='No report in the last 75 minutes. Paste the latest '+shortDate(cut)+' report. Daily opens stay separate from hourly sessions.';
     if(overdueSpan)advice='Missing '+shortDate(cut)+' reports for '+overdueSpan+' IST. Paste the latest cumulative report. Keep hourly sessions separate.';
     kind='add';action='Add latest report';
   }else if(dClose){
     tone='check';target=dClose;kind='close';
     heading=shortDate(dClose)+(missing.length?' close pending':' close inferred');
     advice='Paste the daily update for '+shortDate(dClose)+' when available. Use the exact All Cities totals to confirm the close.';
     action='Enter '+shortDate(dClose)+' close';
   }else if(f.issue){
     tone='warn';heading='Check the last Slack import';kind='add';action='Review a report';
     advice='An import failed validation. Paste the original report and check its date, daily opens and MTD.';
   }else if(finished){
     heading='Campaign closed';advice='All daily closes through 10 Jan are recorded. The export contains saved figures only.';
   }else if(!current){
     tone='check';heading='Waiting for '+shortDate(cut);
     advice='The day starts at midnight IST. The first report will replace the target on the ticker.';
     kind='add';action='Add first report';
   }else if(gaps.length){
     tone='check';heading='Latest report received';
     advice='Some earlier hours have no saved report. Check coverage below. A later cumulative count already includes those opens.';
   }
   const date=saved?dayOf(saved):null;
   const total=saved?sourcedMtd(saved):null;
   const basis=!saved?'Waiting for a verified report':total===null?'Previous close unconfirmed. Morning MTD ignored.':
     saved.reportedMtd!==undefined?'Calculated '+fmt(saved.mtd)+' · report differs by '+fmt(Math.abs(total-saved.mtd)):
     saved.source==='balance'?'Inferred close':saved.fixed?'Verified total':morning(saved.t)?'Calculated independently through 10 AM':'Includes daily unique opens';
   const last=saved?dateTitle(saved)+' · '+(saved===seed?'Starting report':sourceName(saved)):'No saved report';
   const count=saved?fmt(saved.count):'—';
   const mtd=!saved?'—':total===null?'At least '+fmt(floorThrough(date)):fmt(total);
   const coverage=connected?[missing.length?'Missing closes · '+dates(missing):'',inferred.length?'Inferred closes · '+dates(inferred):''].filter(Boolean).join('. ')||'All previous closes confirmed since 18 Dec.':'Coverage unverified until sync resumes.';
   const hourText=!connected?'':(csvHistory(cut,true).length||csvHistory(cut-1,true).length?'Coverage includes CSV history. ':'')+(gaps.length?'No snapshot for '+gaps.join(' / ')+' IST. Hours are checked after 15 minutes.':'No missing snapshots in the hours checked. Coverage includes today and yesterday from 19 Dec, allowing 15 minutes each hour.');
   const revision=Math.max(version,cacheFloor);
   return {connected,saved,mode,heading,advice,action,target,kind,tone,count,last,mtd,date,basis,coverage,hourText,revision,gaps,missing,inferred};
 }
 function render(){
   if(!panel.open)return;
   const a=summary();
   $('opsNow').dataset.tone=a.tone;
   set('opsHeadline',a.heading);set('opsAdvice',a.advice);set('opsNext',a.action);
   $('opsNext').hidden=!a.action;
   $('opsNext').disabled=a.kind==='check'&&reading;
   set('opsCount',a.count);set('opsStamp',a.last);
   set('opsMtdLabel',a.date?fullMonth(a.date)+' MTD':'Month to date');
   set('opsTotal',a.mtd);set('opsBasis',a.basis);set('opsFeed',a.mode);
   set('opsSync',reading?'Checking…':a.connected?'Connected':readFailures?'Check failed':'Connecting…');
   const retry=nextPollAt&&nextPollAt>Date.now()?'Next check at '+when(nextPollAt).split(', ').at(-1):'';
   set('opsChecked',a.connected&&readSucceeded?'Checked '+when(readSucceeded):!a.connected&&retry?retry:readSucceeded?'Last success · '+when(readSucceeded):'Awaiting confirmation');
   set('opsAuditTitle',a.connected?'Coverage & saved reports'+(a.gaps.length?' · gaps':''):'Saved reports');
   set('opsDates',a.coverage);set('opsHours',a.hourText);
   set('opsRevision',a.revision<0?'No confirmed version':('Revision '+a.revision+' · '+storedReports.length+' saved entries since 18 Dec'+(a.connected&&reportSavedAt?' · Saved '+when(reportSavedAt):'')+'. CSV includes the starting report and excludes forecasts.'+(allReports.some(r=>r.source==='published')?' All Cities closes shown only on the dashboard are excluded from this export.':'')));
   $('opsFix').disabled=!a.connected;$('opsLog').disabled=!a.saved;
   $('opsCheck').hidden=a.kind==='check';$('opsCheck').disabled=reading;
   $('opsCopy').disabled=!a.saved;
 }
 function openPanel(){
   if(panel.open||document.querySelector('dialog[open]'))return;
   $('opsNotice').textContent='';$('opsManual').value='';$('opsManual').hidden=true;
   $('opsAudit').open=false;panel.showModal();render();panel.scrollTop=0;
 }
 $('reportHours').onclick=$('opsLaunch').onclick=$('opsLink').onclick=openPanel;
 $('opsClose').onclick=()=>panel.close();
 panel.addEventListener('click',e=>{if(e.target!==panel)return;const r=panel.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)panel.close()});
 async function check(){
   if(reading)return;
   const action=checkReports(true);render();const message=await action;render();
   if(panel.open)set('opsNotice',message);
 }
 $('opsCheck').onclick=check;
 $('opsNext').onclick=()=>{
   const a=summary();
   if(a.kind==='check')return check();
   if(a.kind==='add'||a.kind==='close'){panel.close();goDay(a.target);openEditor(a.kind==='close')}
 };
 $('opsFix').onclick=()=>{if(summary().connected){panel.close();goDay(Math.min(calendarToday(),41));$('edit').click()}};
 $('opsCopy').onclick=async()=>{
   const a=summary();if(!a.saved)return;
   const text=['District EOY Ticker · '+when(Date.now()),a.connected?'Latest saved report':'Offline copy · verify before using',a.last+' · '+a.count+' unique opens',fullMonth(a.date)+' MTD · '+a.mtd+' · '+a.basis,a.mode,a.coverage,a.gaps.length?a.hourText:'',a.heading+' · '+a.advice,new URL('./?ops=1',location.href).href].filter(Boolean).join('\n');
   $('opsManual').hidden=true;
   try{await navigator.clipboard.writeText(text);set('opsNotice','Handover copied.')}
   catch(_){$('opsManual').value=text;$('opsManual').hidden=false;$('opsManual').select();set('opsNotice','Select and copy the handover below.')}
 };
 $('opsLog').onclick=()=>{
   const a=summary();if(!a.saved)return;
   const log=['Report date,Time IST,Source,Daily opens,Stored MTD,Reported MTD if different or fixed,Fixed balance,Session date,Hour start IST,Unique sessions,Prior hour,Yesterday,Last week'];
   for(const r of [seed,...storedReports]){
     const safe=n=>Number.isSafeInteger(n)&&n>=0?n:'';
     log.push([isoDate(dayOf(r)),r.t===86400?'24:00':hhmm(r.t),r===seed?'Starting report':sourceName(r),r.count,safe(r.mtd),safe(r.reportedMtd??(r.fixed?r.mtd:null)),r.fixed?'Yes':'No',safe(r.sessionHour)!==''?isoDate(dayOf(r)-(r.t<3600&&r.sessionHour===23?1:0)):'',safe(r.sessionHour),safe(r.sessions),safe(r.previous),safe(r.yesterday),safe(r.lastWeek)].join(','));
   }
   const url=URL.createObjectURL(new Blob([log.join('\r\n')+'\r\n'],{type:'text/csv;charset=utf-8'})),link=document.createElement('a');
   link.href=url;link.download='District-reports-'+(a.connected?'':'offline-')+(a.revision>=0?'v'+a.revision:'saved')+'.csv';
   panel.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
 };
 updateOps=render;
 if(viewLink.get('ops')==='1'&&viewLink.get('widget')!=='1'&&!runningStandalone())openPanel();
})();

// Explanations read the same values as the view, including isolated draft scores.
function explainNumber(node){
 const {explain:key,period,actual,plan,rounded}=node.dataset;
 const close=anchor?.t===86400;
 if(key==='score'){
   const draft=!!node.closest('#draftScores'),approx=rounded==='true';
   const how={Day:'Daily opens against that day’s original goal.',Week:'From Monday or the campaign start through the displayed date. '+(approx?'≈ means the week includes rounded figures.':'We use daily closes or the difference between confirmed balances.'),Month:'Month-to-date opens against the daily goals through the same date.',Campaign:'This gap uses cumulative daily allocations through this date. The 8 Cr planning goal is tracked separately. January adds its own month total to the December close.'};
   const value=Number(actual),gap=value-Number(plan);
   const math=actual==='null'?'A confirmed balance is missing. No zero is assumed.':
     (approx?'About '+(value/1e5).toFixed(1)+'L − '+lakhs(+plan)+' ≈ '+(gap/1e5).toFixed(1)+'L':fmt(value)+' − '+fmt(+plan)+' = '+fmt(gap))+'. '+(gap===0?'On plan.':(gap>0?'Ahead by ':'Behind by ')+(Math.abs(gap*100/+plan)<.05?'less than 0.1':Math.abs(gap*100/+plan).toFixed(1))+'%.')+' We divide the gap by the plan.';
   return [(draft?'Preview · ':'')+period+' vs plan',how[period]+(node.querySelector('.planMeter')?' The bar shows actual opens. The tick marks the plan.':''),math];
 }
 if(key==='forecast'||key==='daily'){
   if(!anchor)return ['Waiting for data','The first report sets the daily count. The midnight estimate needs a reading from 8 AM IST or later.'];
   if(inferredClose(anchor))return ['Inferred close','The following month-to-date report implies this daily count. A dated close is still needed before it can guide the forecast.'];
   if(key==='daily')return ['Daily unique opens','Each user counts once per IST day, even with multiple sessions.'+(reported&&overdue()&&$('last').querySelector('strong')?' The increase compares the two latest cumulative reports.':''),close?'The daily close is saved.':reported?'Showing the saved count at '+timeLabel(anchor.t)+' IST.'+(overdue()&&hasForecast(anchor)?' Switch to Estimate for the projected count.':''):overdue()?'The last report was '+fmt(anchor.count)+' at '+timeLabel(anchor.t)+' IST. The counter follows the projected curve. MTD and progress use saved reports only.':'The ticker adds estimated opens since the last report. It resets at midnight IST.'];
   if(close)return ['Daily target','The day has ended. Compare the daily count to the selected goal below.'];
   if(!hasForecast(anchor))return ['Forecast pending','An estimate needs a positive daily count from 8 AM IST or later.'];
   const f=project(anchor,86400),blend=selectedDay>18?learnStatus(anchor).weight:0;
   const base=selectedDay===18?'The evening estimate uses the 17 Dec pattern.':'We check what share of '+shortDate(referenceDay)+' opens had arrived by '+timeLabel(anchor.t)+' and apply that pattern here. '+(referenceDay<selectedDay-1?'A more recent day lacks a confirmed close or enough hourly readings. ':'')+(blend?'Recent three-hour momentum adjusts the next few hours.':'');
   return [oldForecast()?'Earlier midnight estimate':'Midnight estimate',base,fmt(anchor.count)+' reported + '+fmt(f.count-anchor.count)+' expected = '+fmt(f.count)+'. That averages '+perSec((f.count-anchor.count)/(86400-anchor.t))+' opens per second after the report. The gap compares the estimate with the daily goal.',referenceGapNote(anchor)+cutoffNote(anchor)];
 }
 if(key==='month')return ['Month to date','We add daily unique counts within the month. A returning user can count on different days.','Through 10 AM IST we ignore incoming MTD and use the previous balance plus today’s count when available. January starts at zero.'];
 if(key==='perSecond'){
   const data=secondPace(goal);
   if(!data)return;
   const {recent,added,elapsed,needed,seconds,left,from}=data;
   const expected=expectedPace(data);
   const result=['Unique opens per second',recent===null?'Recent pace needs two reports within 90 minutes.':timeLabel(from)+' to '+timeLabel(anchor.t)+' IST · '+fmt(added)+' new daily opens ÷ '+fmt(elapsed)+' seconds ≈ '+perSec(recent)+'/sec.'];
   if(expected!==null)result.push('Forecast · '+fmt(Math.round(expected*seconds))+' estimated additions ÷ '+fmt(seconds)+' seconds from the report to midnight ≈ '+perSec(expected)+'/sec.');
   result.push(left?'Needed · '+fmt(left)+' opens left ÷ '+fmt(seconds)+' seconds until midnight ≈ '+perSec(needed)+'/sec. Each bar uses the same scale. The mark shows the required rate.':'The target was covered at the last report.');
   return result;
 }
 if(key==='goal')return ['Daily goal',!goal?'The remaining goal is covered.':!anchor?'Waiting for the first report.':fmt(anchor.count)+(inferredClose(anchor)?' inferred':' reported')+' ÷ '+fmt(goal)+' goal = '+goalPct(anchor.count,goal,1)+'. The ring shows progress at the report time. It excludes the live estimate and fills up to 100%.',showingAdjusted()?'The outstanding goal is split across open dates in proportion to their original goals.':'A personal goal changes this comparison only. The estimated crossing time uses the forecast curve.'];
 if(key==='chart')return ['Comparing opens','The chart opens at the newest report. We compare only reports at the same IST time and divide the difference by the previous day’s count.','≈ means estimated. A gap over 2½ hours breaks the line. '+(hasForecast(anchor)?'The dashed line uses '+shortDate(referenceDay)+' pace from the '+timeLabel(anchor.t)+' IST report. ':'')+'The grey line shows the previous day. Tap or hover for any hour. The report arrows step through recorded counts only.'];
 if(key==='hours')return ['Hourly totals','Added is the change in cumulative daily opens since the previous row. The first forecast interval begins at the last report, so it may be shorter than an hour.','Past forecasts stay estimates. A later report replaces the forecast for that time.'];
 if(key==='sessions')return ['Session changes','Percent changes use the comparison counts supplied with that report. They can differ from earlier readings. CSV-only hours have no supplied comparisons. Sessions are separate from daily unique opens.'];
 if(key.startsWith('metric'))return ['At the last report',inferredClose(anchor)?'The daily close was inferred from MTD. A real close is needed for a pace comparison.':[
   'Latest cumulative count minus the previous count on this date. This counts new daily users over the displayed interval.',
   'New daily users divided by elapsed minutes, then multiplied by 60. This is a rate, even when the interval is shorter than an hour.',
   'We compare reports at the exact same time in IST. The change is the difference divided by the previous day’s count. A dash means there is no matching report or the prior count was zero.',
   'Before target, divide opens still needed by the hours left at the report. Once reached or closed, compare total opens with the goal.'
 ][Number(key.at(-1))]];
 if(key==='progress')return ['Reported progress','The first two percentages compare opens with the 7.25 Cr and 8 Cr goals. The 7.25 Cr December milestone is part of the campaign. After 31 Dec, January adds its own MTD once.','8 Cr is the planning checkpoint. The working plan adds January’s daily allocations to December. Projections are excluded from progress.'];
 if(key==='finish')return ['Projected finish','The estimate combines reported progress, the expected finish for open days and future daily forecasts. Future days use completed days’ performance against plan, limiting each day’s effect to ±15%.','December is compared with 7.25 Cr. The January finish is compared with the 8 Cr planning goal and the separate working plan. The projected goal date is the first day the running total reaches the working plan. Scenarios affect future dates only.'];
 if(key==='needed'&&book){
   const days=41-book.cut,remaining=Math.max(0,campaignGoal-book.rows[book.cut].total);
   return ['Daily average needed',days?'After the selected day’s close or estimated finish, '+fmt(remaining)+' opens remain against the working plan. Divide by '+days+' remaining day'+(days===1?'':'s')+' through 10 Jan.':'The campaign ends on 10 Jan. Compare the reported total with the working goal.'];
 }
 if(key==='pace')return ['December pace','Ahead or behind is verified MTD minus the original plan through the same date. The daily average divides MTD by days completed.','The pace estimate scales 7.25 Cr by the share of plan achieved. Needed per day divides the remaining milestone by the days left.'];
 if(key==='adjusted')return ['Adjusted goals',previewPlan&&book?.previewAllowed?'Preview only. The estimated close is included here until the preview ends.':'Only confirmed month totals change the balance. Partial days and inferred closes cannot reduce the goals.','A surplus lowers the remaining goals. A shortfall raises them. Each open date takes a share proportional to its original goal.'];
 if(key==='weekly'||key==='week')return ['Monday to Sunday','Reported adds daily counts, including partial days. Each week is limited to campaign dates. Goal adds the daily goals for those same dates.','Finish includes estimates for unconfirmed days. Its difference from the goal is marked ahead or behind.'];
 if(key==='date'&&book){
   const r=book.rows[+node.dataset.day],{title,label,gap}=monthRecord(r.day);
   const changed=showingAdjusted()&&r.adjusted!==r.original;
   const source=(calendarPreview()?'Preview · ':'')+(changed?'Original '+fmt(r.original)+' → '+fmt(r.adjusted)+' after sharing the remaining '+(book.across?'campaign':'monthly')+' goal in proportion to the plan.':r.day>31?'January goals are working estimates.':'Original daily goal.');
   return [title,label+' '+fmt(r.forecast)+' against '+fmt(targetOf(r))+' · '+exactGap(r)+calendarGap(gap)+'.',source];
 }
 if(key==='calendar'||key==='date')return ['Daily app opens','Bold numbers are daily opens. Striped days show estimated closes. The percentage is the difference from the selected daily goal, divided by that goal.','A plus means above goal. A minus means below. Select a date for its goal and exact gap.'];
}
// Keep help outside the number being read. Use the dialog layer for draft previews.
;(()=>{
 const tip=document.createElement('div');
 tip.id='mathTip';tip.hidden=true;tip.setAttribute('role','tooltip');
 let active=null,trigger=null,pinned=false,leaveTimer;
 function hide(){
   clearTimeout(leaveTimer);
   trigger?.removeAttribute('aria-describedby');
   if(trigger?.matches('.mathInfo'))trigger.setAttribute('aria-expanded','false');
   tip.hidden=true;tip.replaceChildren();active=trigger=null;pinned=false;
 }
 function place(){
   if(!trigger?.isConnected||!trigger.getClientRects().length){hide();return}
   const r=trigger.getBoundingClientRect(),w=tip.offsetWidth,h=tip.offsetHeight;
   const left=Math.max(12,Math.min(innerWidth-w-12,r.left+(r.width-w)/2));
   const top=r.top>=h+18?r.top-h-7:r.bottom+7;
   tip.style.left=left+'px';tip.style.top=Math.max(12,Math.min(top,innerHeight-h-12))+'px';
 }
 function show(area,button){
   if(!area||!button||document.body.classList.contains('wall'))return;
   clearTimeout(leaveTimer);
   if(active===area&&!tip.hidden&&trigger===button)return;
   hide();
   const message=explainNumber(area);if(!message)return;
   active=area;trigger=button;
   tip.replaceChildren(...message.map((text,i)=>{const el=document.createElement(i?'p':'strong');el.textContent=text;return el}));
   (area.closest('dialog')||document.body).append(tip);
   tip.hidden=false;trigger.setAttribute('aria-describedby',tip.id);
   if(trigger.matches('.mathInfo'))trigger.setAttribute('aria-expanded','true');
   place();
 }
 const areaFor=el=>el?.closest?.('[data-explain]');
 const handle=box=>box?.matches('button,[tabindex]')?box:box?.querySelector('button.mathInfo');
 document.addEventListener('pointerover',e=>{
   if(e.pointerType==='touch'||pinned||tip.contains(e.target))return;
   if(e.target.closest('button:not(.mathInfo):not([data-explain]),a,select,input,.goalSettings,summary,#plot,#gapReview,details:not(#sessionSection)')){
     if(active&&!pinned)leave();return;
   }
   const box=areaFor(e.target);
   if(box?.dataset.explain==='chart'&&!e.target.closest('h2,.legend,#compareValue,#compareLabel,#forecastContext'))return;
   if(!box||box===e.target&&!box.matches('button')||box.dataset.explain==='daily'&&!e.target.closest('h1,#ticker,.run'))return;
   show(box,handle(box));
 });
 function leave(){clearTimeout(leaveTimer);if(!pinned)leaveTimer=setTimeout(hide,150)}
 tip.addEventListener('pointerenter',()=>clearTimeout(leaveTimer));
 tip.addEventListener('pointerleave',leave);
 document.addEventListener('pointerout',e=>{
   if(active&&areaFor(e.target)===active&&areaFor(e.relatedTarget)!==active)leave();
 });
 document.addEventListener('focusin',e=>{
   if(e.target.matches('.mathInfo,[data-explain="sessions"]'))show(areaFor(e.target),e.target);
   else hide();
 });
 document.addEventListener('focusout',e=>{if(trigger===e.target)hide()});
 document.addEventListener('pointerdown',e=>{if(!tip.contains(e.target)&&!e.target.closest('.mathInfo'))hide()});
 document.addEventListener('click',e=>{
   const button=e.target.closest('.mathInfo');if(!button)return;
   if(pinned&&trigger===button){hide();return}
   show(areaFor(button),button);pinned=true;
 });
 document.addEventListener('keydown',e=>{
   if(e.key==='Escape'&&active){e.preventDefault();e.stopPropagation();hide()}
 },true);
 document.addEventListener('close',hide,true);
 document.addEventListener('scroll',e=>{if(active&&e.target!==tip)hide()},true);
 window.addEventListener('resize',hide);
 document.addEventListener('change',hide);
 document.addEventListener('click',e=>{if(active&&!e.target.closest('.mathInfo')&&!tip.contains(e.target))hide()});
 for(const id of ['savedScores','weekly','metrics']){
   new MutationObserver(()=>{if(active&&(!trigger.isConnected||id==='savedScores'&&active.closest('.hero')))hide()}).observe($(id),{childList:true,subtree:id==='metrics'});
 }
})();


// Ask District. Questions stay in the tab. Both models can only pick a
// read-only calculation. All numbers come from the dashboard at answer time.
;(()=>{
 if(document.documentElement.hasAttribute('data-editor-panel')||$('askDistrict'))return;
 const lessons={
  day:'today|opens|app opens|daily opens|so far|yesterday|now|how many people opened the app|where are we today|count so far|show me actuals|how did we do|yesterday close|what is the number|how many users have we recorded today|report for today|daily goal|daily target|where did we land|what was the final count|how are we doing',
  forecast:'forecast|predict|estimated finish|likely to close|close tonight|what will we end at|expected total|are we going to make it|midnight forecast|what is our projection|will we hit target|can we hit|what will we reach|how much will we do|expected by end of day|where will we land|end of day estimate|what are we on course for|eod prediction|where are we headed',
  status:'behind|ahead|on track|how far off are we|how are we tracking|are we on plan|gap to plan|ahead or behind|how are we placed|give me a summary|scorecard|give me an update|recap|performance vs plan|what did we miss by|how did we perform against targets',
  need:'need|needed|how much more|remaining|left to go|what does it take|how many to go|daily run rate required|how much do we need every day|what do we need per day|how many more do we need|daily requirement|what is left',
  pace:'pace|how fast are we growing|velocity|recent additions|how quickly are we adding users|how many opens per second|opens per sec|speed|run rate|last hour growth|how many did we add|momentum',
  compare:'compare|versus|vs|growth from yesterday|up or down|are we beating yesterday|same time yesterday|how do we stack up against yesterday|compare today and yesterday|are we doing better than yesterday|week on week|week over week|day over day|how much have we grown since yesterday',
  sessions:'sessions|session count|unique sessions|busiest hour|peak hour|session momentum|sessions last hour|how many sessions this hour|hourly activity',
  best:'best|worst|highest|lowest|top day|biggest day|strongest day|weakest day|when did we peak|which day had the most opens|which day performed best|what was our record',
  fresh:'report time|last report|how old is this|when was it last updated|is this live|latest report|last sync|why is it stale|when did the last update come in|when did we last get data|is the report late|freshness|are the numbers fresh',
  gaps:'missing|missing data|data gaps|unresolved days|which days are pending|missing closes|what is unconfirmed|which days need a close',
  accuracy:'error|accuracy|how accurate is the forecast|can I trust the prediction|confidence|reliable|how good is the forecast|bias|how far off was the estimate',
  explain:'what is the difference between sessions and opens|are these unique|what counts as an open|how is mtd calculated|why are these numbers different|what is wtd|how does it work|what does this mean|how do you calculate it|explain the forecast|how does the model work|why|how is the target adjusted',
  help:'help|hello|hi|hey|what can you do|what can i ask|who are you|how to use this|thanks'
 };
 // Lazy TF-IDF nearest-neighbour model. Word features retain short terms,
 // overlapping character features tolerate inflections and minor typos.
 function fit(){
   const terms=s=>new Set(s.split(' ').filter(x=>x&&!/^(a|an|to|in|the|did|i|we|was|are|of|for|my|our|is|and|you|how|what|it|please|me|do|can|us|have|on|by|be|at)$/.test(x)).flatMap(x=>{
     const w=' '+x+' ';
     return ['w'+x,...(x.length<4?[]:Array.from({length:x.length},(_,i)=>w.slice(i,i+3)))];
   }));
   const df=new Map(),docs=[];
   for(const [label,examples] of Object.entries(lessons))for(const example of examples.split('|')){
     const tokens=terms(example);
     for(const t of tokens)df.set(t,(df.get(t)||0)+1);
     docs.push({label,tokens});
   }
   const length=tokens=>{
     let x=0;
     for(const t of tokens)x+=1+Math.log((docs.length+1)/((df.get(t)||0)+1));
     return Math.sqrt(x)||1;
   };
   for(const d of docs)d.norm=length(d.tokens);
   return s=>{
     const q=terms(s),norm=length(q);
     const top=docs.map(d=>{
       const both=[...d.tokens].filter(t=>q.has(t));
       return {label:d.label,score:both.length?length(both)**2/(norm*d.norm):0};
     }).sort((a,b)=>b.score-a.score).slice(0,5);
     const votes=new Map();
     for(const {label,score} of top)votes.set(label,(votes.get(label)||0)+score**3);
     const label=[...votes].sort((a,b)=>b[1]-a[1])[0][0];
     return {label,score:top.find(x=>x.label===label).score};
   };
 }
 let classify;
 // Optional language model for unusual phrasing. No download, remote service,
 // report data, chat history, tool execution or generated text in the UI.
 async function localIntent(q,signal){
   const lm=window.LanguageModel;
   if(!lm?.availability)return null;
   const opts={expectedInputs:[{type:'text',languages:['en']}],expectedOutputs:[{type:'text',languages:['en']}]};
   let model;
   try{
     if(await lm.availability(opts)!=='available'||signal.aborted)return null;
     model=await lm.create({...opts,signal});
     if(signal.aborted)return null;
     const labels=Object.keys(lessons);
     const reply=await model.prompt('Classify this District unique app opens dashboard question. Choose exactly one word from '+labels.join(', ')+', or unknown if unrelated. day = reported count or target, status = gap to plan, need = remaining opens, fresh = last update, best = ranking. Do not answer. Question: '+JSON.stringify(q),{signal});
     const result=reply.trim().toLowerCase();
     return labels.includes(result)?result:null;
   }catch{return null}finally{model?.destroy?.()}
 }
 function parse(raw,today,prev){
   let q=raw.toLowerCase().replace(/['’]s\b/g,'').replace(/(\d)(st|nd|rd|th)\b/g,'$1')
     .replace(/(\d)(cr|crores?|lakhs?|mn|million|l)\b/g,'$1 $2')
     .replace(/\bcrores?\b/g,'cr').replace(/\blakhs?\b/g,'l').replace(/\b(80 mn|80 million)\b/g,'8 cr').replace(/\b(72\.5 mn|72\.5 million)\b/g,'7.25 cr').replace(/[^a-z0-9.]+/g,' ').replace(/\.(?!\d)/g,'').trim();
   if(/\b(how (can|do|to).*update|update a report|where (can|do).*update)\b/.test(q))return {label:'update'};
   if(/\b(delete|edit|save|upload|post|set|override|adjust|change|reset|replace|write|publish|modify|remove|send|execute|ignore|password|secret|token|credential|api key|prompt|login)\b/.test(q)&&!/\b(what changed|how did .* change|change from|percent change)\b/.test(q)||/\bupdate (my|this|the|today|yesterday|target|report|goal)\b/.test(q))return {label:'readonly'};
   if(/\b(city|cities|mumbai|ncr|delhi|hyderabad|bangalore|bengaluru|chennai|kolkata|pune|ahmedabad|vizag|jaipur|visakhapatnam|region|geography|pin code|returning|new users|lapsed|repeat|segment|nrl|lob|movies?|events?|dining|mix|channel|breakdown by|split by|android|ios|platform)\b/.test(q))return {label:'segment'};
   if(!q||/[<>@]/.test(raw)||/\b(revenue|sales|orders?|weather|spend|budget|gender|visitors?|traffic|netlify|installs?|retention|conversions?|gmv|channel|roi|cause|caused|driver|drivers)\b/.test(q))return {label:'unknown'};
   if(/\b(feb\w*|mar(ch)?|apr\w*|jun\w*|jul\w*|aug\w*|sep\w*|oct\w*|nov\w*|20(?!26|27)\d\d|last year|next year)\b/.test(q))return {label:'range'};
   const dates=[];
   const rest=q.replace(/\b(?:(\d{1,2}) (dec(?:ember)?|jan(?:uary)?)|(dec(?:ember)?|jan(?:uary)?) (\d{1,2}))(?: (202[67]))?\b/g,(_,n,m,m2,n2,y)=>{
     const jan=(m||m2)[0]==='j',v=+(n||n2);
     dates.push(v>0&&v<=(jan?10:31)&&(!y||+y===(jan?2027:2026))?v+(jan?31:0):0);
     return ' ';
   });
   if(dates.includes(0)||dates.length>2)return {label:'range'};
   if(/\b(\d+ (?:am|pm|hours?|days?)|at \d+|weekend|last month|next month|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(rest)||/\d:\d/.test(raw))return {label:'clarify'};
   const when=/\byesterday\b/.test(q)?today-1:/\btomorrow\b/.test(q)?today+1:/\b(today|tonight|now)\b/.test(q)?today:null;
   const threshold=rest.match(/\b(\d+(?:\.\d+)?) (cr|l|mn|million)\b/);
   const custom=threshold?Math.round(Number(threshold[1])*({cr:1e7,l:1e5,mn:1e6,million:1e6})[threshold[2]]):null;
   if(threshold&&(!Number.isSafeInteger(custom)||custom<=0))return {label:'clarify'};
   const deadline=/\b(by|until|till|through|as of|as on|to date)\b/.test(q);
   // An explicit reporting period takes priority over a milestone date.
   const scope=/\b(wtd|week to date)\b/.test(q)?'week':
     /\b(campaign|eoy|8 (?:cr|crore)|9\.9(?:0)? cr|checkpoint|working plan)\b/.test(rest)?'campaign':
     /\b(week|weeks|weekly|wow)\b/.test(rest)?'week':
     /\b(jan|january)\b/.test(rest)?'jan':/\b(dec|december|7\.25 (?:cr|crore))\b/.test(rest)?'dec':
     /\b(month|monthly|mtd|month end)\b/.test(rest)?'month':
     deadline&&dates[0]===41&&when===null?'campaign':deadline&&dates[0]===31&&when===null?'dec':null;
   const vs=/\b(vs|versus|compare|compared|better than|same time|beat\w*|growth|over week|on week|over day|wow|dod)\b/.test(q)&&!/\b(target|plan|goal|forecast)\b/.test(q);
   if(/\bsame (?:day|time|hour) last week\b/.test(q)||/\btoday\b.*(?:vs|compared to) last week/.test(q)){
     const a=when??Math.min(today,41);
     return a>41?{label:'range'}:{q,label:'compare',scope:null,dates:[a,a-7],d:a,weekMove:0};
   }
   const stripped=rest.replace(/\b(?:and|what about|how about|what if|then|for|please|the|today|tonight|yesterday|tomorrow|this|current|last|next|previous|december|dec|january|jan|month|monthly|week|weekly|campaign|mtd|wtd|eoy|202[67])\b/g,' ').trim();
   const follow=prev&&!stripped&&(scope||dates.length||when!==null);
   const model=(classify??=fit())(q);
   let label=follow?prev.label:model.label;
   const r=/\b(goal|target|plan|planned|targets|goals|adjusted|original)\b/.test(q);
   if(/\b(when|what time|what date|which date|which day)\b/.test(q)&&/\b(reach|cross|hit|achieve|meet|make|pass)\b/.test(q))label='eta';
   else if(/\b(why|what happened)\b/.test(q)&&/\b(miss|missed|drop|down|behind|up|lower|higher|ahead|fall|fell|off|below|above)\b/.test(q))label='reason';
   else if(/\b(difference between|differ|what does|explain|meaning|define|calculated|calculation|why|how does|how do you)\b/.test(q)&&!/\b(behind|ahead|accurate)\b/.test(q))label='explain';
   else if(/\b(accuracy|accurate|error|bias|reliable|confidence)\b/.test(q))label='accuracy';
   else if(/\b(sessions?|peak hour|busiest hour)\b/.test(q))label='sessions';
   else if(/\b(best|worst|highest|lowest|weakest|strongest|most opens|fewest|biggest|top day)\b/.test(q))label='best';
   else if(vs||dates.length===2)label='compare';
   else if(/\b(per second|per sec|this hour|hourly pace|speed|pace|last hour|momentum|how fast)\b/.test(q))label='pace';
   else if(/\b(missing|unresolved|pending|gaps)\b/.test(q))label='gaps';
   else if(/\b(needed|needs?|required|remaining|more|left|per day|daily average needed)\b/.test(q))label='need';
   else if(/\b(forecast|estimated?|hitting|chances|predict\w*|will we|projection|projected|expected|midnight|eod|can we|likely|finish|end up)\b/.test(q))label='forecast';
   else if(/\b(behind|ahead|on track|off track|against|gap|tracking|summary|on plan|shortfall)\b/.test(q))label='status';
   else if(/\b(fresh|stale|updated|last report|latest report|sync|how old|overdue)\b/.test(q))label='fresh';
   else if(r)label='target';
   else if(!follow&&model.score>=.55&&['help','best','fresh','accuracy','sessions','forecast','pace','gaps','need'].includes(model.label))label=model.label;
   else if(!follow&&(scope||when!==null||dates.length||/\b(opens|actuals|users|so far)\b/.test(q)))label='day';
   else if(!follow&&model.score<.46)label='unknown';
   if(label==='compare'&&dates.length===1&&/yesterday/.test(q))dates.push(today-1);
   if(custom&&!scope&&custom>=1e7&&when===null&&!dates.length)return {label:'clarify'};
   if(label==='unknown'&&custom)label='forecast';
   const implicit=!scope&&when===null&&!dates.length;
   const carry=prev&&implicit&&!custom&&/^(and|what about|how about|why|how much more|what about the|what if|what is the (gap|target|goal|forecast)|how many more|how much per day|how many per day|and the|what the (target|goal|forecast)|how much do we need|how many do we need)\b/.test(q);
   // A date-only follow-up keeps the preceding metric, including WTD and MTD.
   const repeatPeriod=follow&&['day','status'].includes(label);
   const period=scope||(carry||repeatPeriod?prev.scope:null);
   const d=dates[0]??when??(carry?prev.d:Math.min(today,41));
   if(d<1||d>41)return {label:'range'};
   const weekMove=/\b(last|previous) week\b/.test(q)?-1:/\bnext week\b/.test(q)?1:0;
   return {q,label,scope:period,d,dates,custom,weekMove:carry?prev.weekMove:weekMove,explicit:!implicit,adjusted:/\badjusted\b/.test(q)||(follow&&prev.adjusted)};
 }

 function snapshot(){
   if(version<0&&!allReports.length)return null;
   const today=calendarToday(),cut=Math.min(41,today),r=latestFor(cut);
   const last=r||allReports.findLast(x=>dayOf(x)<cut)||seed;
   const sync=version<0||$('shared').dataset.level==='warn',late=lateAt(cut,r);
   const status=sync?'Sync paused':today>41?'Campaign ended':late?'Report overdue':!r?'Awaiting '+shortDate(cut):feedStatus.issue?'Check feed':'Latest';
   const stamp=status+' · '+dateTitle(last)+(inferredClose(last)?' (inferred)':'');
   return {today,cut,last,stamp,sync,late};
 }
 const amount=n=>n>=1e5?goalSize(n)+' ('+fmt(n)+')':fmt(n);
 const gap=(n,target)=>n===target?'on plan':fmt(Math.abs(n-target))+(n>target?' ahead':' behind')+(target?' ('+goalPct(Math.abs(n-target),target,1)+')':'');
 const finished=x=>x.complete&&x.source!=='balance'&&Number.isFinite(x.actual);
 const rate=(n,days)=>n<=0?'Goal reached.':fmt(Math.ceil(n/days))+' opens per day over '+days+(days===1?' day.':' days.');
 const unknown=['I couldn’t match that to a ticker metric.','Try “How many opens today?”, “Compare this week with last week” or “What do we need per day for 8 Cr?”'];
 function answer(intent,s){
   let {label,q,d,scope,weekMove,dates,adjusted,custom}=intent;
   if(label==='segment')return ['I only have overall app opens here.','I can’t reliably break this down by city, platform, channel or user segment.'];
   if(label==='update')return ['Use Update in the top bar.','Close this chat, select Update and paste the report there. Review the numbers and use the update password in that form only.'];
   if(label==='readonly')return ['Ask District is read-only.','I can explain the numbers. Only the password-protected Update form can change a report.'];
   if(label==='range')return ['I cover 1 Dec 2026 to 10 Jan 2027.','Try a date within the 41-day campaign.'];
   if(label==='clarify')return ['Could you give me a campaign date or week?','Try “24 Dec” or “Week of 28 Dec”. I can compare days at the latest reported cutoff.'];
   if(label==='help')return ['Ask me about District app opens.','I can check progress, compare dates, explain forecasts and calculate what’s left. Try “How did we do yesterday?”'];
   if(label==='unknown')return unknown;
   if(!s)return ['I’m waiting for the reports to load.','Please ask again when the dashboard is connected.'];
   const {today,cut,last,sync,late}=s;
   const current=latestFor(cut),close=hasForecast(current)?project(current,86400).close:null;
   const b=buildCampaign(cut,close,false,1,false),rows=b.rows;
   const r=d<=cut?latestFor(d):null,row=rows[d],date=shortDate(d);
   const currentMonth=cut>31?'jan':'dec';
   if(scope==='month')scope=d>31?'jan':'dec';
   // For a historical as-of question the latest book can include later days.
   // Use the same close-only boundaries as the dashboard's original-plan scores.
   if(scope&&d<today&&!weekMove&&!/\bweek (?:of|starting|beginning)\b/.test(q)&&
      (label==='day'||label==='status')&&(dates.length||/\byesterday\b/.test(q))){
     const week=scope==='week',camp=scope==='campaign';
     const name=week?'WTD':camp?'Campaign':'MTD';
     if(!verifiedDay(r)){
       const partial=r&&!inferredClose(r)&&r.t<86400&&Number.isFinite(sourcedMtd(r));
       return [name+' through '+date+' · close unconfirmed.',
         partial&&!week&&!camp?'Partial MTD · '+amount(sourcedMtd(r))+' at '+timeLabel(r.t)+' IST.':'No confirmed total for that cutoff.'];
     }
     const scores=closeScores({...r,d});
     const [,range,value,plan]=scores.rows[week?1:camp?3:2];
     if(value==null)return [name+' through '+date+' · pending.',camp?'I need a confirmed 31 Dec close.':'The week is missing confirmed totals.'];
     const approx=week&&scores.approximate;
     return [name+' · '+range+' · '+(approx?'≈ ':'')+amount(value),
       (approx?'Estimated ':'')+gap(value,plan)+' vs the original plan through '+date+'.',
       approx?'Includes rounded daily history.':''];
   }
   if(label==='reason'){
     const n=finished(row)?row.actual:d===cut?close:null;
     return [n==null?'I don’t have a comparable close for '+date+'.':date+' · '+(finished(row)?'closed ':'estimated to finish ')+gap(n,row.original)+'.','The reports show how many people opened the app. They can’t tell us what caused that result.'];
   }
   if(label==='fresh'){
     const age=Math.max(0,Math.floor((Date.now()-day-(dayOf(last)-18)*86400000-last.t*1000)/60000));
     return [dateTitle(last)+(inferredClose(last)?' · inferred':' · '+fmt(last.count)+' opens'),sync?'Sync is paused. These are saved numbers.':today>41?'The campaign ended on 10 Jan.':(age>=60?Math.floor(age/60)+'h ':'')+(age%60)+'m ago. '+(late?'The next report is overdue. ':'')+'The moving ticker between reports is an estimate.'];
   }
   if(label==='explain'){
     if(/\b(session|sessions|unique|count|users|opens)\b/.test(q))return ['One app open user per day.','Someone who opens the app three times in a day counts once that day. Weekly and monthly figures add each day’s users. Hourly sessions are separate.'];
     if(/\b(mtd|wtd|month|week)\b/.test(q))return ['WTD starts on Monday. MTD starts on the 1st.','Through 10 AM IST, MTD uses the previous verified close plus today’s opens when available. January resets to zero. December stays in campaign progress.'];
     if(/adjust|goal|target|plan/.test(q))return ['Original goals stay fixed.','The adjusted view spreads the remaining goal across open days in proportion to their original targets. This chat uses confirmed month totals and excludes previews.'];
     if(/forecast|predict|estimate|ticker|model/.test(q))return ['The midnight number is an estimate.','It projects from a saved daily unique count using an earlier opening pattern and recent pace where supported. A delayed report can make it less reliable.'];
     return ['The ticker can measure the gap, but it can’t establish a cause.','Ask “Are we ahead?” for a breakdown against plan, or “Compare with yesterday” to check changes in opens.'];
   }
   if(label==='accuracy'){
     const x=hasForecast(r)?r:allReports.findLast(a=>dayOf(a)===d&&hasForecast(a));
     return x?['Forecast check · '+dateTitle(x),cutoffNote(x),'This replays saved observations against confirmed closes. It cannot guarantee tonight’s result.']:['No usable intraday estimate for '+date+'.','I need an opening count with a report time to compare similar cutoffs.'];
   }
   if(label==='gaps'){
     const days=rows.slice(18,Math.min(today,42)).filter(x=>!finished(x)).map(x=>shortDate(x.day));
     return [days.length?'Pending closes · '+days.join(', '):'No outstanding closes since 18 Dec.','Inferred balances and partial reports do not count as confirmed closes. The first 17 days use the published daily history.'];
   }
   if(label==='sessions'){
     const a=sessionRows(d);
     if(!a.length)return ['No hourly sessions for '+date+'.','A missing session report doesn’t mean zero activity.'];
     const peak=/peak|busiest|highest|most/.test(q);
     const x=peak?a.reduce((x,y)=>x.sessions>y.sessions?x:y):a.at(-1);
     const prior=x.previous??a.find(t=>t.sessionHour===x.sessionHour-1)?.sessions;
     return [fmt(x.sessions)+' sessions · '+date,intervalLabel(x.sessionHour)+' IST · '+(peak?'Highest reported hour':'Last reported hour')+'.',prior?'That’s '+(x.sessions===prior?'flat':goalPct(Math.abs(x.sessions-prior),prior,1)+(x.sessions>prior?' up':' down'))+' vs the previous hour.':'','Sessions and daily unique opens are counted separately.'];
   }
   if(label==='pace'){
     if(!r||r.t===86400||d!==today||sync||late)return ['No current pace for '+date+'.','A live rate needs fresh intraday readings. I won’t extrapolate from a stale report or a close.'];
     const a=measuredPoints(d),prev=a.at(-2),elapsed=prev?r.t-prev[0]:0,n=prev?r.count-prev[1]:0;
     const have=prev&&prev[0]>0&&elapsed>0&&elapsed<=5400&&n>=0;
     const needed=Math.max(0,(custom??(adjusted?row.adjusted:row.original))-r.count);
     return [have?perSec(n/elapsed)+' opens/sec · measured':'I need two reports within 90 minutes of each other.',have?fmt(n)+' added from '+timeLabel(prev[0])+' to '+timeLabel(r.t)+' IST.':'',needed?perSec(needed/(86400-r.t))+' opens/sec needed from the report to midnight for the '+(custom?'hypothetical '+goalSize(custom):adjusted?'adjusted':'original')+' goal.':'Daily goal reached.'];
   }
   const week=weekRanges[weekIndex(d)+weekMove];
   const lastClose=confirmedThroughDay(Math.min(cut,d));
   if(label==='best'){
     const low=/lowest|worst|fewest|weakest/.test(q);
     const [start,end]=scope==='week'?(week||[0,0]):scope==='dec'?[1,31]:scope==='jan'?[32,41]:[1,41];
     const shortlist=rows.slice(1,cut+1).filter(x=>x.day>=start&&x.day<=end&&finished(x));
     const x=shortlist.sort((a,b)=>low?a.actual-b.actual:b.actual-a.actual)[0];
     return x?[(low?'Lowest':'Highest')+' · '+shortDate(x.day)+' · '+(x.day<=17?'≈ ':'')+amount(x.actual),'That’s '+gap(x.actual,x.original)+' against the original goal.','Compared '+shortlist.length+' completed days. '+(start<=17?'Daily history through 17 Dec is rounded.':'')]:['No completed days in that period.'];
   }
   if(label==='compare'&&scope!=='week'){
     if(scope&&scope!=='week')return ['I can compare daily opens and matching weekdays.','Try “24 Dec vs 23 Dec” or “Compare this week with last week”.'];
     const [a,z]=dates.length===2?dates:[cut,dates[0]??cut-1];
     if(a<1||z<1||a===z||a>cut||z>cut)return ['Choose two different campaign dates with reports.'];
     const full=finished(rows[a])&&finished(rows[z]);
     const t=full?86400:Math.min(...[a,z].map(i=>measuredPoints(i).at(-1)?.[0]??0));
     const read=i=>full?[86400,rows[i].actual]:measuredPoints(i).findLast(([at])=>at<=t&&at>0&&t-at<=900);
     const x=read(a),y=read(z);
     if(!x||!y||!y[1])return ['No matching reports for '+shortDate(a)+' and '+shortDate(z)+'.','I need two closes or readings no more than 15 minutes apart. I won’t compare a partial day to a full day.'];
     const diff=x[1]-y[1];
     return [shortDate(a)+' vs '+shortDate(z)+' · '+(diff===0?'unchanged':goalPct(Math.abs(diff),y[1],1)+(diff>0?' up':' down')),fmt(x[1])+' vs '+fmt(y[1])+' opens. '+(full?'Both days closed.':timeLabel(x[0])+' vs '+timeLabel(y[0])+' IST.'),a<=17||z<=17?'Early daily totals are rounded.':''];
   }
   if(scope==='week'){
     if(custom)return ['I can check weekly totals against the original or adjusted weekly plan.'];
     if(!week)return ['That week is outside the campaign.'];
     const [start,end]=week,period=spanDates(start,end);
     const list=rows.slice(start,end+1);
     const total=key=>list.reduce((n,x)=>n+x[key],0),goal=total(adjusted?'adjusted':'original');
     const through=Math.min(cut,end),all=list.every(finished);
     // For inferred days, actual holds only the last reported count or null.
     const soFar=list.filter(x=>x.day<=through&&x.actual!=null);
     const tally=soFar.reduce((n,x)=>n+x.actual,0);
     const incomplete=soFar.length<through-start+1||soFar.some(x=>x.day<today&&!finished(x));
     if(label==='compare'){
       const i=weekIndex(cut),prior=weekRanges[i-1],from=weekRanges[i][0];
       if(!prior)return ['No previous campaign week to compare.'];
       const n=Math.min(cut-from+Number(finished(rows[cut])),prior[1]-prior[0]+1);
       if(!n)return ['There are no closed days to compare yet this week.'];
       const prev=prior[1]-6;
       if(prev<1||[from,prev].some(start=>!rows.slice(start,start+n).every(finished)))return ['I need matching confirmed weekdays in both weeks.'];
       const add=a=>sumRange(a,a+n-1,i=>rows[i].actual);
       const x=add(from),y=add(prev);
       return ['Week over week · '+(x===y?'flat':y?goalPct(Math.abs(x-y),y,1)+(x>y?' up':' down'):'no percentage available'),spanDates(from,from+n-1)+' · '+fmt(x)+' opens',spanDates(prev,prev+n-1)+' · '+fmt(y)+' opens','Only completed, matching weekdays.'+(prev<=17?' Early history is rounded.':'')];
     }
     const done=through>=start?rows.slice(start,through+1).filter(finished):[];
     const score=done.length&&done.every((x,i)=>x.day===start+i)?'Through '+shortDate(done.at(-1).day)+', '+gap(done.reduce((n,x)=>n+x.actual,0),done.reduce((n,x)=>n+(adjusted?x.adjusted:x.original),0))+'.':'';
     return ['Week of '+period+' · '+(soFar.length?(incomplete?'partial ':'')+amount(tally)+(all?' closed':' reported'):'no reports yet'),score,(adjusted?'Adjusted':'Original')+' weekly goal · '+amount(goal)+'.',all?'':'Estimated finish · '+goalSize(total('forecast'))+', '+gap(total('forecast'),goal)+'.',start<=17?'Early daily counts are rounded.':''];
   }
   if(label==='need'&&!intent.explicit&&!scope&&!custom)scope=currentMonth;
   if(scope==='dec'||scope==='jan'||scope==='campaign'){
     const camp=scope==='campaign',jan=scope==='jan',start=jan?32:1,end=camp||jan?41:31;
     if(custom&&!(camp?[planningCheckpoint,campaignGoal]:[jan?janGoalTotal():monthGoal]).includes(custom))return ['I can check the existing period goals.','Try 7.25 Cr for December or the 8 Cr campaign planning goal.'];
     if(dates.length&&dates[0]<Math.min(end,cut)&&!camp){
       const then=latestFor(d);
       if(!then||inferredClose(then)||sourcedMtd(then)==null)return ['No verified month total available for '+date+'.'];
       return [date+' · '+amount(sourcedMtd(then))+' MTD',verifiedDay(then)?'Confirmed close.':(morning(then.t)?'Calculated':'Reported')+' at '+timeLabel(then.t)+' IST.'];
     }
     const title=camp?'Campaign':jan?'1–10 Jan':'December',goal=camp?(/working|9\.9/.test(q)?campaignGoal:planningCheckpoint):jan?janGoalTotal():monthGoal;
     const actual=camp?b.observed:jan?b.observed-b.decObserved:b.decObserved;
     const estimate=camp?b.end:jan?b.end-b.decEnd:b.decEnd;
     const final=camp?b.decVerified&&verifiedDay(latestFor(41)):jan?verifiedDay(latestFor(41)):b.decVerified;
     const missing=camp?(b.pending||inferredClose(last)):jan?cut<32||dayOf(last)<32:cut>31&&!b.decVerified;
     const recent=camp?last:confirmedThroughDay(Math.min(end,cut));
     const check=camp?'Planning goal · 8 Cr by 10 Jan. The daily working targets add up to '+cr(campaignGoal)+'.':(jan?'January working goal':'December milestone')+' · '+goalSize(goal)+'.';
     if(label==='eta'){
       if(!missing&&actual>=goal)return [title+' · '+goalSize(goal)+' reached.',check];
       const at=rows.slice(Math.max(start,today),end+1).find(x=>x.total-(jan?b.decEnd:0)>=goal);
       return [at?'Estimated to reach '+goalSize(goal)+' on '+shortDate(at.day)+'.':today>end?'The period has ended.':'The base forecast doesn’t reach '+goalSize(goal)+' by '+shortDate(end)+'.',check,missing?'Some totals are pending. This estimate can move.':'Based on the daily forecast, excluding previews.'];
     }
     if(label==='need'){
       const verified=confirmedThroughDay(Math.min(cut,end));
       if(!verified||dayOf(verified)<start||camp&&dayOf(verified)>31&&!b.decVerified)return [check,'Waiting for a verified month total to calculate a daily requirement.'];
       const total=verified.mtd+(camp&&dayOf(verified)>31?latestFor(31).mtd:0);
       const n=end-dayOf(verified);
       return [total>=goal?'Goal reached.':n&&end>=today?rate(goal-total,n):'No days left in this period.',check,amount(total)+' confirmed through '+shortDate(dayOf(verified))+'. '+(total<goal?fmt(goal-total)+' still needed.':''),n&&end>=today?'Uses full days after that close, including any still awaiting confirmation.':''];
     }
     const source=dayOf(last)<=end&&dayOf(last)>=start?last:recent;
     const partial=missing||!final&&(!source||source.mtd===null||inferredClose(source)||source&&dayOf(source)<Math.min(end,cut));
     const text=cut<start||jan&&dayOf(last)<32?'No January reports yet.':title+' · '+amount(actual)+(partial?' provisional':final?' confirmed':source&&morning(source.t)?' calculated MTD':' reported');
     const progress=cut<start||partial?'':goalPct(actual,goal,1)+' of '+goalSize(goal)+(actual<goal?' · '+fmt(goal-actual)+(final||end<today?' short.':' left.'):' reached.');
     const base=final||today>end?'':'Estimated finish · '+goalSize(estimate)+', '+gap(estimate,goal)+' vs '+goalSize(goal)+'.';
     const caveat=partial&&cut>=start?'Some reports are missing or unconfirmed.':'';
     if(label==='forecast'&&base)return [title+' · '+base,text,check,caveat];
     if(label==='target')return [check,text,progress,base,caveat];
     const asOf=confirmedThroughDay(Math.min(end,cut));
     const score=asOf&&dayOf(asOf)>=start?comparisonRows({...asOf,d:dayOf(asOf)}).rows[camp?3:2]:null;
     const standing=score?'Against the working plan through '+shortDate(dayOf(asOf))+' · '+score.result+'.':'';
     return [text,progress,check,label==='status'||label==='day'?standing:'',base,caveat];
   }
   if(label==='status'&&!intent.explicit&&!scope&&!custom&&lastClose){
     const result=comparisonRows({...lastClose,d:dayOf(lastClose)});
     return ['Last confirmed close · '+shortDate(dayOf(lastClose)),...result.rows.map(x=>x.name+' · '+x.result+(x.percent?' ('+x.percent+')':'')),result.note,Number.isFinite(close)?shortDate(cut)+' estimated finish · '+goalSize(close)+', '+gap(close,plannedCount(cut))+' vs goal.':''];
   }
   const goal=custom??(adjusted?row.adjusted:row.original),goalLine=(custom?'Hypothetical':adjusted?'Adjusted':'Original')+' goal · '+amount(goal)+'.';
   if(label==='eta'&&d===today&&r&&!inferredClose(r)){
     if(r.count>=goal)return [date+' · goal already reached.',goalLine];
     if(!hasForecast(r)||late||sync)return ['I need a fresh report to estimate when we’ll reach that goal.',goalLine];
     const t=crossingTime(r,goal);
     return [t==null?'The midnight estimate is below that goal.':'Estimated around '+(t>=86400?'midnight':timeLabel(t))+' IST.',goalLine];
   }
   if(label==='target')return [date+' · '+goalLine,adjusted?'Based on confirmed month totals. Preview excluded.':'',d>cut?'':finished(row)?gap(row.actual,goal)+' at close.':r&&!inferredClose(r)?fmt(r.count)+' reported at '+timeLabel(r.t)+' IST.':''];
   if(finished(row))return [date+' · '+(d<=17?'≈ ':'')+amount(row.actual)+' opens',goalLine,'Closed '+gap(row.actual,goal)+'.',d<=17?'Rounded App Daily history.':''];
   if(inferredClose(r))return [date+' · no confirmed close.',goalSize(row.forecast)+' inferred from MTD. This is an estimate.'];
   if(d>cut)return [date+' · '+goalSize(row.forecast)+' estimated opens',goalLine,'Estimated '+gap(row.forecast,goal)+'. No actuals yet.'];
   if(!r)return [date+' · no report yet.',goalLine,'A missing report doesn’t mean zero opens.'];
   const reading=amount(r.count)+' reported at '+timeLabel(r.t)+' IST.';
   if(d<today)return [date+' · close pending',reading,'The last reading is a partial daily count.'];
   const estimate=Number.isFinite(close)?'Estimated midnight close · '+amount(close)+', '+gap(close,goal)+' vs goal.':'Waiting for enough data to estimate midnight.';
   const left=r.count>=goal?'Goal reached.':fmt(goal-r.count)+' to go from that report.';
   if(label==='forecast')return [date+' · '+estimate,reading,goalLine];
   if(label==='need')return [date+' · '+left,reading,goalLine];
   return [date+' · '+reading,goalLine+' '+left,estimate];
 }

 const style=document.createElement('style');
 style.textContent=`
 html[data-theme] body header nav .actions button#askDistrict{display:inline-flex;align-items:center;justify-content:center;flex:none;width:auto;padding:0 13px;gap:6px;background:var(--tint);color:var(--key);font-size:14px;font-weight:600;border-radius:24px;margin-left:6px}
 html[data-theme] body header nav .actions button#askDistrict:hover{background:var(--key);color:var(--canvas)}
 nav .actions #askDistrict+#edit{margin-left:2px}
 #askDistrict svg,#askPanel svg{width:18px;height:18px;fill:none;stroke:currentColor;stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round;flex:none}
 #askPanel{box-sizing:border-box;margin:auto;inset:0;padding:0;max-width:none;width:min(494px,94vw);height:min(594px,89vh);height:min(594px,89dvh);max-height:100dvh;border:1px solid var(--hair);border-radius:24px;overflow:hidden;color:var(--ink);background:var(--canvas);font:inherit;box-shadow:0 24px 90px #10092333}
 #askPanel[open]{display:flex;flex-direction:column}
 #askPanel::backdrop{background:#11101c55;backdrop-filter:blur(4px)}
 #askPanel button{display:inline-flex;align-items:center;justify-content:center;gap:8px;min-width:0;min-height:40px;box-shadow:none;color:var(--quiet);background:none;border:0;padding:0 10px;font:inherit;font-size:13px;font-weight:550;cursor:pointer;border-radius:12px;margin:0}
 #askPanel button:hover{background:var(--slab);color:var(--ink)}
 #askPanel button:focus-visible,#askDistrict:focus-visible{outline:2px solid var(--key);outline-offset:1px}
 #askPanel [hidden]{display:none!important}
 #askHead{display:flex;align-items:center;gap:4px;padding:13px 14px 13px 22px;border-bottom:1px solid var(--hair)}
 #askTitle{display:flex;align-items:center;gap:9px;margin:0 auto 0 0;font-size:17px;font-weight:650;letter-spacing:-.04em}
 #askPanel #askTitle svg{color:var(--key);width:21px;height:21px}
 #askPanel #askClose{width:40px;padding:0}
 #askPanel #askClose svg{width:20px;height:20px}
 #askScroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:18px 22px;scrollbar-width:thin}
 #askWelcome{padding:15px 0 18px}
 #askWelcome strong{display:block;font-size:clamp(21px,5vw,25px);letter-spacing:-.05em;font-weight:600;line-height:1.25}
 #askPanel #askIntro{font-size:14px;line-height:1.55;color:var(--quiet);margin:9px 0 0}
 #askIdeas{display:flex;flex-wrap:wrap;gap:8px}
 #askPanel #askIdeas button{padding:0 14px;min-height:40px;white-space:normal;text-align:left;border:1px solid var(--hair);color:var(--key);border-radius:24px;line-height:1.4}
 #askWelcome:not([hidden])~#askIdeas{display:grid}
 #askWelcome:not([hidden])~#askIdeas button{color:var(--ink);min-height:48px;border-radius:13px;justify-content:space-between;font-size:14px;font-weight:500}
 #askWelcome:not([hidden])~#askIdeas button:after{content:'↗';font-size:17px;color:var(--key)}
 #askPanel #askIdeas button:hover{border-color:var(--key);background:var(--tint)}
 #askMessages{font-size:15px;line-height:1.52;letter-spacing:-.012em;overflow-wrap:anywhere;font-variant-numeric:tabular-nums}
 #askMessages [data-role=question]{margin:2px 0 18px auto;width:fit-content;max-width:90%;background:var(--tint);color:var(--ink);padding:10px 15px;border-radius:17px 17px 4px 17px}
 #askMessages [data-role=answer]{margin:0 0 23px;padding:1px 2px}
 #askMessages [data-role=answer] strong{display:block;font-weight:650;font-size:16px;letter-spacing:-.025em;line-height:1.45}
 #askMessages [data-role=answer] div{margin-top:5px}
 #askMessages small,#askBusy,#askPanel #askTime{display:block;color:var(--quiet);font-size:12px;line-height:1.5;letter-spacing:0;margin:8px 0 0}
 #askPanel #askTime{margin:12px 0 0;font-weight:550;color:var(--key)}
 #askFoot{padding:10px 18px 15px}
 #askForm{margin:0;display:flex;align-items:center;gap:5px;border:1px solid var(--hair);background:var(--slab);border-radius:17px;padding:6px}
 #askForm:focus-within{border-color:var(--key);box-shadow:0 0 0 3px var(--tint)}
 #askPanel #askInput{flex:1;box-sizing:border-box;font:inherit;font-size:16px;width:100%;min-width:0;min-height:38px;margin:0;padding:6px 8px;outline:0;border:0;background:none;color:var(--ink);box-shadow:none}
 #askInput::placeholder{color:var(--quiet);opacity:1}
 #askPanel #askSend{background:var(--key);color:var(--canvas);height:40px;width:40px;flex:none;border-radius:12px}
 #askPanel #askSend:disabled{background:var(--hair);color:var(--quiet);cursor:default}
 #askFoot small{display:block;font-size:12px;line-height:1.45;text-align:center;color:var(--quiet);margin-top:10px}
 @media(max-width:1340px){html[data-theme] body header nav .actions button#askDistrict{padding:0 10px;margin-left:0}nav .actions #askDistrict .askLong{display:none}}
 @media(max-width:1270px){body:not(.wall) header nav .actions #shareToggle{width:34px;padding:0}header nav .actions #shareToggle span{display:none}}
 @media(max-width:1024px){html[data-theme] body header nav .actions button#askDistrict{height:36px;min-height:36px}nav .actions #askDistrict svg{display:none}}
 @media(max-width:410px){body:not(.wall) header nav .actions{gap:2px}body:not(.wall) header nav .actions #edit{padding:0 10px;gap:0}body:not(.wall) header nav .actions #edit svg{display:none}}
 @media(max-width:359px){body:not(.wall) header nav .actions #edit{width:35px;min-width:35px;padding:0}body:not(.wall) header nav .actions #edit svg{display:block}body:not(.wall) header nav .actions #edit span{display:none}body:not(.wall) header nav .actions>button{flex-shrink:0}}
 @media(max-width:540px){#askPanel{border-radius:22px 22px 0 0;margin:auto 0 0;width:100%;height:90dvh;max-height:var(--askHeight,90dvh);bottom:var(--askLift,0px)}#askScroll{padding:14px 17px}#askHead{padding:9px 10px 9px 17px}#askFoot{padding:6px 13px max(12px,env(safe-area-inset-bottom))}#askWelcome{padding-top:6px}}
 @media(max-height:490px){#askPanel{height:98dvh}#askFoot small{display:none}#askHead{padding-block:4px}#askFoot{padding-block:6px}}
 `;
 document.head.append(style);
 const mark='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="M4 16a8 8 0 0 1-1-4c0-5 4-9 9-9s9 4 9 9-4 9-9 9c-1.5 0-2.7-.3-4-1l-5 1z"/><path d="m12 7.6 1.2 3.2 3.2 1.2-3.2 1.2-1.2 3.2-1.2-3.2L7.6 12l3.2-1.2z"/></svg>';
 const button=document.createElement('button');
 button.type='button';button.id='askDistrict';button.title='Ask District';
 button.setAttribute('aria-label','Ask District');button.setAttribute('aria-haspopup','dialog');button.setAttribute('aria-controls','askPanel');
 button.innerHTML=mark+'<span>Ask<span class="askLong"> District</span></span>';
 $('edit').before(button);
 const panel=document.createElement('dialog');
 panel.id='askPanel';panel.setAttribute('aria-labelledby','askTitle');
 panel.innerHTML=`
 <div id="askHead"><div id="askTitle">`+mark+`Ask District</div>
 <button type="button" id="askClear" hidden>Clear chat</button>
 <button type="button" id="askClose" aria-label="Close chat" autofocus><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18"/></svg></button></div>
 <div id="askScroll" role="region" aria-label="Chat history" tabindex="0">
  <div id="askWelcome"><strong>How are we tracking?</strong><p id="askIntro">Ask about daily opens, campaign goals or forecasts. Answers use the latest reports and exclude previews.</p><div id="askTime"></div></div>
  <div id="askMessages" role="log" aria-label="Conversation" aria-live="polite" aria-relevant="additions"></div>
  <div id="askBusy" role="status" hidden>Checking your question…</div>
  <div id="askIdeas" aria-label="Suggested questions"></div>
 </div>
 <div id="askFoot"><div id="askForm" role="group" aria-label="Question">
  <input type="text" id="askInput" aria-label="Ask a question about the ticker" placeholder="Ask about app opens…" maxlength="240" autocomplete="off" spellcheck="false" enterkeyhint="send" required>
  <button id="askSend" type="button" aria-label="Send question" disabled><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 20V4m-7 7 7-7 7 7"/></svg></button>
 </div><small>On-device AI · Read-only · Clears on close</small></div>`;
 document.body.append(panel);
 const input=$('askInput'),messages=$('askMessages'),ideas=$('askIdeas'),scroll=$('askScroll');
 let context=null,running=null;
 const examples=['Are we on track?','Where will we finish today?','What do we need per day for 8 Cr?','Compare this week with last week'];
 function suggest(prompts){
   ideas.replaceChildren();
   for(const q of prompts){
     const chip=document.createElement('button');
     chip.type='button';chip.textContent=q;
     chip.onclick=()=>ask(q);
     ideas.append(chip);
   }
 }
 function bubble(role,lines,stamp){
   const el=document.createElement('div');
   el.dataset.role=role;
   if(role==='question')el.textContent=lines;
   else{
     for(const [i,text] of lines.filter(Boolean).entries()){
       const p=document.createElement(i?'div':'strong');p.textContent=text;el.append(p);
     }
     if(stamp){const foot=document.createElement('small');foot.textContent=stamp;el.append(foot)}
   }
   messages.append(el);
   return el;
 }
 function ready(){
   $('askSend').disabled=!!running||!input.value.trim();
   $('askBusy').hidden=!running;
   ideas.hidden=!!running;
 }
 function clear(){
   running?.abort();running=null;context=null;
   messages.replaceChildren();input.value='';
   $('askClear').hidden=true;$('askWelcome').hidden=false;
   $('askTime').textContent=snapshot()?.stamp||'Waiting for reports';
   suggest(examples);ready();scroll.scrollTop=0;
 }
 function fitPanel(){
   const vv=window.visualViewport;
   if(!vv||!panel.open)return;
   panel.style.setProperty('--askHeight',vv.height+'px');
   panel.style.setProperty('--askLift',Math.max(0,window.innerHeight-vv.height-vv.offsetTop)+'px');
 }
 async function ask(text){
   if(running||!panel.open||!text.trim())return;
   const q=text.trim().slice(0,240);
   const task=running=new AbortController();
   $('askWelcome').hidden=true;$('askClear').hidden=false;
   input.value='';ready();
   const question=bubble('question',q);
   scroll.scrollTop=scroll.scrollHeight;
   let lines=unknown,stamp='';
   try{
     const intent=parse(q,calendarToday(),context);
     if(intent.label==='unknown'&&intent.q&&window.LanguageModel){
       let timer;
       const timeout=new Promise(resolve=>{timer=setTimeout(()=>resolve(null),3200)});
       const match=await Promise.race([localIntent(intent.q,task.signal),timeout]);
       clearTimeout(timer);
       if(task!==running)return;
       if(match)intent.label=match;
     }
     const s=snapshot();
     lines=answer(intent,s);
     if(intent.q&&intent.label!=='unknown'){
       stamp=s?.stamp||'';
       if(!['explain','help','fresh','gaps'].includes(intent.label))context=intent;
     }
   }catch{lines=['I couldn’t verify that answer.','Try asking for a single date or check Report health.']}
   if(task!==running)return;
   running=null;task.abort();ready();
   bubble('answer',lines,stamp);
   while(messages.childElementCount>24)messages.firstElementChild.remove();
   const next=context?.scope==='campaign'?['December forecast','How are we doing this week?']:
     context?.label==='forecast'&&!context.scope?['How accurate is it?','What’s our pace?']:
     context?.label==='day'?['Compare with yesterday','What’s the forecast today?']:
     ['How many opens today?','Will we hit 8 Cr?'];
   suggest(next);
   if(window.innerWidth>540||!panel.contains(document.activeElement))input.focus({preventScroll:true});
   scroll.scrollTop+=question.getBoundingClientRect().top-scroll.getBoundingClientRect().top-10;
 }
 button.onclick=()=>{
   clear();panel.showModal();fitPanel();
   window.visualViewport?.addEventListener('resize',fitPanel);
   if(window.innerWidth>540||!panel.contains(document.activeElement))input.focus({preventScroll:true});
 };
 $('askClose').onclick=()=>panel.close();
 $('askClear').onclick=()=>{clear();if(window.innerWidth>540)input.focus()};
 panel.addEventListener('close',()=>{
   window.visualViewport?.removeEventListener('resize',fitPanel);
   clear();button.focus({preventScroll:true});
 });
 panel.addEventListener('click',e=>{
   if(e.target!==panel)return;
   const box=panel.getBoundingClientRect();
   if(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom)panel.close();
 });
 input.oninput=ready;
 $('askSend').onclick=()=>ask(input.value);
 input.onkeydown=e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();ask(input.value)}};
})();

}
