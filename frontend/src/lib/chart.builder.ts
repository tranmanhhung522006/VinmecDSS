import {request} from './api';
import type {ChartRequest} from './chart.request';
import type {VisualData,VisualKind} from './ai.visuals';
import type {AiAlternative} from './ai.types';
import type {Input} from '../components/PriorityPlanning';
export type Aggregate={title:string;targetDay:string;demand:number;baselineDemand:number;assumptions:{currentDoctors:number;availableDoctors:number;rooms:number;visitsPerDoctor:number;extraDoctorCost:number};alternatives:(AiAlternative&{score:number;utilizationPercent:number})[];recommendation:{recommended:AiAlternative|null}};
export type ChartContext={aggregate:Aggregate|null;daily?:Input;shift?:Input;history:{day:string;visits:number}[];forecast?:{targetDay:string;predictedVisits:number}|null};
type Opt={label:string;doctors:number;capacity:number;cost:number;shortfall:number;score:number;utilization:number;hours:number;reserve:number;covered:boolean;urgent?:number;routine?:number};
type Priority={reserveFeasible:boolean;recommended:{doctors:number;doctorSlots:number;staffMinutes:number;urgentShortfall:number;routineShortfall:number;plannedShortfall:number;addedCostVnd:number;capacity:number;workload:number;assignments:{name:string;doctors:number;reserveIds:string[];routine:number;urgent:number;urgentShortfall:number;routineShortfall:number;capacity:number;workload:number}[]};options:{doctors:number;doctorSlots:number;staffMinutes:number;urgentShortfall:number;routineShortfall:number;plannedShortfall:number;addedCostVnd:number;capacity:number;workload:number}[]};
type Robust={cases:{demandDelta:number;productivityDelta:number;baseline:{plannedShortfall:number;urgentShortfall:number;reserveFeasible:boolean};candidate:{plannedShortfall:number;urgentShortfall:number;reserveFeasible:boolean}}[]};
const check=(n:number,min:number,max:number,name:string)=>{if(!Number.isInteger(n)||n<min||n>max)throw Error(name+' ('+min+'–'+max+')');return n;};
const pct=(n:number,p:number)=>Math.round(n*(1+p/100));
const number=(n:number)=>n.toLocaleString('en-GB');
const changed=(r:ChartRequest)=>r.demandPercent!==0||r.absoluteDemand!==null||r.doctors!==null||r.doctorDelta!==0||r.rooms!==null||r.roomDelta!==0||r.productivityPercent!==0||r.costPercent!==0;
function distribute(total:number,weights:number[]){const sum=weights.reduce((a,b)=>a+b,0);const raw=weights.map(w=>sum?total*w/sum:total/weights.length);const rounded=raw.map(Math.floor);let left=total-rounded.reduce((a,b)=>a+b,0);const order=raw.map((v,i)=>({i,r:v-rounded[i]})).sort((a,b)=>b.r-a.r);for(const {i} of order){if(left--<=0)break;rounded[i]++;}return rounded;}
export async function buildChart(r:ChartRequest,c:ChartContext):Promise<{visual:VisualData;notes:string[];state?:ChartRequest}>{
 const notes:string[]=[];
 if(r.count!==null)check(r.count,1,100,'Number of options');
 if(!Number.isFinite(r.demandPercent)||r.demandPercent< -50||r.demandPercent>100||!Number.isFinite(r.productivityPercent)||r.productivityPercent< -20||r.productivityPercent>20||!Number.isFinite(r.costPercent)||r.costPercent< -50||r.costPercent>100)throw Error('Use demand and cost changes between -50% and +100%, and productivity between -20% and +20%.');
 if(r.source==='history'){
  if(!c.history.length)throw Error('No historical visit data is available.');
  if(changed(r))throw Error('Select aggregate, Daily Planning or Shift Allocation for what-if changes.');
  const rows=c.history.map(h=>({label:h.day.slice(0,10),value:h.visits}));
  if(c.forecast&&!c.history.some(h=>h.day.slice(0,10)===c.forecast!.targetDay))rows.push({label:c.forecast.targetDay+' (forecast)',value:c.forecast.predictedVisits});
  rows.sort((a,b)=>a.label.localeCompare(b.label));
  return {visual:{kind:'demand',format:r.format==='bar'?'bar':'line',title:'Recorded visits and forecast',source:'Visit History · Synthetic data',unit:'visits',categoryLabel:'Date',rows},notes:['Recorded visits are synthetic. The forecast point is included only when a forecast is available.']};
 }
 let effectiveState:ChartRequest|undefined;
 let options:Opt[]=[],source='',demand=0,reference=0,rec:Opt|undefined,priority=false,shift=false,actual=0,expanded=false;
 if(r.source==='aggregate'){
  const base=c.aggregate;if(!base)throw Error('Calculate or select an aggregate scenario first.');
  if(['reserve','staff-hours'].includes(r.metric)||r.format==='heatmap'||r.format==='stacked')throw Error('Use Daily Planning or Shift Allocation for reserve, staffing hours, stacked charts or stress matrices.');
  const a={...base.assumptions};
  const originalLimit=Math.min(a.availableDoctors,a.rooms);
  a.availableDoctors=check((r.doctors??a.availableDoctors)+r.doctorDelta,a.currentDoctors,100,'Available doctors must be at least the reference staffing');
  a.rooms=check((r.rooms??a.rooms)+r.roomDelta,1,100,'Clinic rooms');
  if(a.rooms<a.currentDoctors)throw Error('Clinic rooms cannot be lower than current staffing in the aggregate model.');
  a.visitsPerDoctor=check(pct(a.visitsPerDoctor,r.productivityPercent),1,200,'Visits per doctor');
  a.extraDoctorCost=check(pct(a.extraDoctorCost,r.costPercent),0,100000000,'Cost per extra doctor');
  if(r.expand&&r.count!==null&&!r.coveredOnly){
   const end=check(a.currentDoctors+r.count-1,a.currentDoctors,100,'Requested staffing range');
   if(end>Math.min(a.availableDoctors,a.rooms)){a.availableDoctors=Math.max(a.availableDoctors,end);a.rooms=Math.max(a.rooms,end);expanded=true;effectiveState={...r,doctors:a.availableDoctors,rooms:a.rooms,doctorDelta:0,roomDelta:0,expand:false};notes.push('Expanded simulation: available doctors and rooms increased to '+a.availableDoctors+' / '+a.rooms+'. Original limit: '+originalLimit+'. No real resources were added.');}
  }
  demand=check(r.absoluteDemand??pct(base.demand,r.demandPercent),0,100000,'Projected demand');reference=demand;
  const result=await request<Aggregate>('/public/evaluate','POST',{title:base.title.slice(0,100),targetDay:base.targetDay.slice(0,10),baselineDemand:demand,growthPercent:0,...a});
  const toOpt=(o:Aggregate['alternatives'][number]):Opt=>({label:String(o.doctors),doctors:o.doctors,capacity:o.capacity,cost:o.addedCostVnd,shortfall:o.gap,score:o.score,utilization:o.utilizationPercent,hours:0,reserve:0,covered:o.servesDemand});
  options=result.alternatives.filter(o=>o.eligible).map(toOpt);rec=options.find(o=>o.doctors===result.recommendation.recommended?.doctors);
  source='Aggregate · '+base.targetDay.slice(0,10)+' · '+(expanded?'Expanded simulation':changed(r)?'What-if':'Original assumptions');
  notes.push('Aggregate assumptions: '+number(demand)+' visits; '+a.currentDoctors+' reference doctors, '+a.availableDoctors+' available, '+a.rooms+' rooms; '+a.visitsPerDoctor+' visits per doctor; '+number(a.extraDoctorCost)+' VND per extra doctor.');
 }else{
  priority=true;shift=r.source==='shift';const base=shift?c.shift:c.daily;
  if(!base)throw Error(shift?'Calculate a Shift Allocation plan first.':'Calculate a Daily Planning plan first.');
  const a:Input={...base,event:undefined,windows:base.windows.map(w=>({...w}))};
  a.availableDoctors=check((r.doctors??base.availableDoctors)+r.doctorDelta,base.reserveDoctors,100,'Available doctors');
  a.qualifiedDoctors=Math.max(base.reserveDoctors,a.availableDoctors-(base.availableDoctors-base.qualifiedDoctors));
  a.rooms=check((r.rooms??base.rooms)+r.roomDelta,0,100,'Clinic rooms');
  a.routineMinutes=check(Math.ceil(base.routineMinutes/(1+r.productivityPercent/100)),1,240,'Routine minutes');
  a.urgentMinutes=check(Math.ceil(base.urgentMinutes/(1+r.productivityPercent/100)),a.routineMinutes,240,'Priority minutes');
  a.extraDoctorCost=check(pct(base.extraDoctorCost,r.costPercent),0,100000000,'Cost per extra doctor');
  if(r.windowIndex>=a.windows.length)throw Error('Select a valid time window.');
  const selected=a.windows.map((_,i)=>r.windowIndex<0||i===r.windowIndex?i:-1).filter(i=>i>=0);
  const weights=selected.flatMap(i=>[base.windows[i].routine,base.windows[i].urgent]);
  const newCounts=r.absoluteDemand!==null?distribute(check(r.absoluteDemand,0,100000,'Projected demand'),weights):weights.map(v=>pct(v,r.demandPercent));
  selected.forEach((i,j)=>{a.windows[i].routine=newCounts[j*2];a.windows[i].urgent=newCounts[j*2+1];});
  a.windows=a.windows.map(w=>({...w,rooms:w.rooms===base.rooms?a.rooms:Math.min(w.rooms,a.rooms),unavailableDoctors:Math.min(w.unavailableDoctors,a.qualifiedDoctors-a.reserveDoctors)}));
  source=(shift?'Shift Allocation':'Daily Planning')+' · '+(a.targetDate??'')+' · '+(changed(r)?'What-if':'Original assumptions');
  demand=a.windows.reduce((n,w)=>n+w.routine+w.urgent,0);reference=a.windows.reduce((n,w)=>n+w.routine*a.routineMinutes+w.urgent*a.urgentMinutes,0);
  notes.push('Priority assumptions: '+number(demand)+' visits; '+a.availableDoctors+' available, '+a.reserveDoctors+' reserve, '+a.rooms+' rooms; '+a.routineMinutes+'/'+a.urgentMinutes+' minutes per visit; '+number(a.extraDoctorCost)+' VND per extra doctor-day.');
  if(r.format==='heatmap'){
   const result=await request<Robust>('/public/priority-analysis','POST',{action:'robustness',input:a});
   return {visual:{kind:'shortfall',format:'heatmap',title:'Decision robustness · 25 cases',source,unit:'visits',rows:[],heatmap:result.cases.map(z=>({x:z.productivityDelta,y:z.demandDelta,value:z.baseline.plannedShortfall,critical:z.baseline.urgentShortfall>0||!z.baseline.reserveFeasible,reserveDeficit:!z.baseline.reserveFeasible}))},state:effectiveState,notes:[...notes,'Fixed original allocation for these assumptions; each cell is unmet visits. Red indicates priority shortfall or reserve deficit.']};
  }
  const result=await request<Priority>('/public/priority-plan','POST',a);
  const toOpt=(o:Priority['options'][number],i:number):Opt=>({label:String(shift?o.doctorSlots:o.doctors),doctors:o.doctors,capacity:o.capacity,cost:o.addedCostVnd,shortfall:o.plannedShortfall,score:-i,utilization:o.capacity?100*o.workload/o.capacity:0,hours:o.staffMinutes/60,reserve:a.reserveDoctors,covered:!o.plannedShortfall&&result.reserveFeasible,urgent:o.urgentShortfall,routine:o.routineShortfall});
  options=result.options.map(toOpt);rec=toOpt(result.recommended,0);
  if(!result.reserveFeasible)notes.push('Required reserve coverage is infeasible; these options cannot be approved.');
  if(r.expand&&r.count!==null&&r.count>options.length)notes.push('Priority options remain subject to staffing, reserve, room and duty constraints; resources are not automatically expanded. Specify doctors and rooms explicitly.');
  if(r.format==='stacked'||r.metric==='reserve'){
   if(!shift&&r.metric==='reserve')notes.push('Daily reserve count is the protected on-duty roster, not the total reserve pool.');
   const shortage=r.metric==='shortfall',visits=r.metric==='demand',staff=!shortage&&!visits;
   return {visual:{kind:shortage?'shortfall':staff?'shift':'demand',format:'stacked',title:shortage?'Unmet visits by priority':staff?'Doctors by time window':'Visits by priority',source,categoryLabel:'Time window',unit:staff?'doctors':'visits',primaryLabel:shortage?'Urgent unmet':staff?'Outpatient doctors':'Routine visits',secondaryLabel:shortage?'Routine unmet':staff?'Reserve on duty':'Urgent outpatient visits',rows:result.recommended.assignments.map(x=>({label:x.name,value:shortage?x.urgentShortfall:staff?x.doctors:x.routine,secondary:shortage?x.routineShortfall:staff?x.reserveIds.length:x.urgent}))},notes,state:effectiveState};
  }
 }
 actual=options.length;
 const ranked=[...options];
 if(r.sort==='cost')ranked.sort((a,b)=>a.cost-b.cost||a.shortfall-b.shortfall);
 else if(r.sort==='shortfall')ranked.sort((a,b)=>a.shortfall-b.shortfall||a.cost-b.cost);
 else if(r.sort==='capacity')ranked.sort((a,b)=>b.capacity-a.capacity);
 else if(r.sort==='score')ranked.sort((a,b)=>Number(b.covered)-Number(a.covered)||a.shortfall-b.shortfall||b.score-a.score||a.cost-b.cost);
 else ranked.sort((a,b)=>Number(a.label)-Number(b.label));
 const filtered=r.coveredOnly?ranked.filter(o=>o.covered):ranked;
 const shown=filtered.slice(0,r.count??filtered.length);
 if(r.format==='infographic'){
  return {visual:{kind:'brief',title:'Decision infographic',source,unit:'visits',rows:[],metrics:[{label:'Projected demand',value:number(demand)},{label:'Recommended doctors',value:rec?String(rec.doctors):'—'},{label:'Capacity',value:rec?number(rec.capacity)+(priority?' min':''):'—'},{label:'Shortfall',value:rec?number(rec.shortfall):'—'},{label:'Additional cost',value:rec?number(rec.cost)+' ₫':'—'},{label:'Evaluated options',value:String(actual)}]},notes,state:effectiveState};
 }
 if(!shown.length)throw Error('No options match these constraints and filters.');
 if(r.metric==='demand'&&r.format!=='scatter'&&r.format!=='radar'){
  const original=r.source==='aggregate'?c.aggregate!.demand:(shift?c.shift!:c.daily!).windows.reduce((n,w)=>n+w.routine+w.urgent,0);
  return {visual:{kind:'demand',format:r.format,title:'Demand comparison',source,unit:'visits',rows:[{label:'Original demand',value:original},{label:'Projected demand',value:demand}]},notes,state:effectiveState};
 }
 if(r.count!==null&&shown.length<r.count)notes.push('Requested '+r.count+' options; only '+shown.length+' match the current constraints and filters.');
 notes.push('Displaying '+(r.format==='radar'?Math.min(5,shown.length):shown.length)+' of '+actual+' evaluated options. All results are unsaved synthetic previews.');
 const metric=r.metric,kind:VisualKind=metric==='cost'?'cost':metric==='shortfall'?'shortfall':'capacity';
 const value=(o:Opt)=>metric==='cost'?o.cost:metric==='shortfall'?o.shortfall:metric==='utilization'?o.utilization:metric==='staff-hours'?o.hours:o.capacity;
 const unit=metric==='cost'?'VND':metric==='staff-hours'?'hours':metric==='utilization'?'%':metric==='capacity'&&priority?'minutes':'visits';
 const label=shift?'Doctor-slots':'Staffing option / doctors';
 if(r.format==='scatter')return {visual:{kind:'cost',format:'scatter',title:'Cost versus shortfall',source,unit:'visits',categoryLabel:label,rows:shown.map(o=>({label:o.label,value:o.shortfall,secondary:o.cost})),primaryLabel:'Shortfall',secondaryLabel:'Additional cost (VND)'},notes,state:effectiveState};
 if(r.format==='radar'){
  const axes=['Demand coverage','Cost efficiency','Capacity','Staffing efficiency'];const maxCost=Math.max(1,...options.map(o=>o.cost)),maxCap=Math.max(1,...options.map(o=>o.capacity));
  const series=shown.slice(0,5).map(o=>({label:o.label,values:[100*(1-Math.min(1,o.shortfall/Math.max(1,demand))),100*(1-o.cost/maxCost),100*o.capacity/maxCap,100*(1-(priority?o.hours:o.doctors)/Math.max(1,...options.map(x=>priority?x.hours:x.doctors)))]}));
  notes.push('Radar uses relative 0–100 scores across the evaluated option set; only up to five series are shown for readability.');
  return {visual:{kind,format:'radar',title:'Normalized option comparison',source,categoryLabel:label,unit:'%',rows:[],radar:{axes,series}},notes,state:effectiveState};
 }
 return {visual:{kind,format:r.format,title:metric==='cost'?'Staffing cost comparison':metric==='shortfall'?'Unmet demand by staffing option':metric==='utilization'?'Utilization comparison':metric==='staff-hours'?'Staff hours comparison':'Capacity versus demand',source,categoryLabel:label,unit,rows:shown.map(o=>({label:o.label,value:value(o)})),...(metric==='capacity'?{reference,referenceLabel:priority?'Workload demand':'Demand'}:{})},notes,state:effectiveState};
}
