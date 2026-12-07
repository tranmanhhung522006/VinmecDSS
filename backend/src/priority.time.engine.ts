/** Synthetic time-based outpatient planning. Not a clinical triage or live roster system. */
export type TimeWindow={routine:number;urgent:number;maxDoctors:number;rooms:number;unavailableDoctors:number;reserveUnavailable:number;reserveRequired:number};
export type ChangeEvent={windowIndex:number;remainingMinutes:number;routineRemaining:number;urgentRemaining:number;divertedDoctors:number;reserveDiverted:number;additionalDoctors:number;reason:'emergency_diversion'|'staff_absence'|'demand_change'};
export type TimeInput={timeModel:true;specialty:string;mode:'daily'|'shift';availableDoctors:number;qualifiedDoctors:number;reserveDoctors:number;currentDoctors:number;rooms:number;utilization:number;routineMinutes:number;urgentMinutes:number;urgentMultiplier:number;extraDoctorCost:number;windows:TimeWindow[];targetDate?:string;event?:ChangeEvent};
type Row={name:string;doctors:number;doctorIds:string[];reserveIds:string[];routine:number;urgent:number;urgentServed:number;routineServed:number;urgentShortfall:number;routineShortfall:number;capacity:number;workload:number;unusedCapacity:number};
type Plan={assignments:Row[];doctors:number;doctorSlots:number;staffMinutes:number;urgentShortfall:number;routineShortfall:number;plannedShortfall:number;addedCostVnd:number;capacity:number;workload:number;unusedCapacity:number};
type Option=Omit<Plan,'assignments'>&{windowDoctors:number[]};
const names=['07:00–11:00','11:00–15:00','15:00–19:00'];
const obj=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))throw Error('Invalid planning input');return v as Record<string,unknown>;};
const int=(v:unknown,label:string,min:number,max:number):number=>{if(typeof v!=='number'||!Number.isInteger(v)||v<min||v>max)throw Error(label+' must be '+min+'–'+max);return v;};
export function parseTimeInput(raw:unknown):TimeInput{
 const x=obj(raw),specialty=String(x.specialty);
 if(!['General Surgery','Orthopedics','Neurosurgery'].includes(specialty))throw Error('Select a simulated specialty');
 if(x.mode!=='daily'&&x.mode!=='shift')throw Error('Invalid planning mode');
 const mode=x.mode,availableDoctors=int(x.availableDoctors,'Doctors available',0,100),qualifiedDoctors=int(x.qualifiedDoctors,'Qualified doctors',0,availableDoctors),reserveDoctors=int(x.reserveDoctors,'Dedicated reserve pool',0,qualifiedDoctors);
 const rooms=int(x.rooms,'Rooms',0,100),utilization=int(x.utilization,'Utilization',50,100),routineMinutes=int(x.routineMinutes,'Routine minutes',1,240),urgentMinutes=int(x.urgentMinutes,'Urgent minutes',routineMinutes,240);
 const currentDoctors=int(x.currentDoctors,'Reference doctors',0,100),extraDoctorCost=int(x.extraDoctorCost,'Additional doctor-day cost',0,100000000);
 if(!Array.isArray(x.windows)||x.windows.length!==(mode==='daily'?1:3))throw Error('Invalid number of planning windows');
 const windows=x.windows.map(v=>{const w=obj(v);return {routine:int(w.routine,'Routine visits',0,100000),urgent:int(w.urgent,'Urgent visits',0,100000),maxDoctors:int(w.maxDoctors,'Active staff limit',0,100),rooms:int(w.rooms??rooms,'Window rooms',0,rooms),unavailableDoctors:int(w.unavailableDoctors??0,'Unavailable active doctors',0,qualifiedDoctors-reserveDoctors),reserveUnavailable:int(w.reserveUnavailable??0,'Unavailable reserve doctors',0,reserveDoctors),reserveRequired:int(w.reserveRequired??0,'Reserve required',0,100)};});
 let targetDate:string|undefined;
 if(x.targetDate!==undefined){if(typeof x.targetDate!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(x.targetDate)||!Number.isFinite(Date.parse(x.targetDate))||new Date(x.targetDate).toISOString().slice(0,10)!==x.targetDate)throw Error('Invalid target date');targetDate=x.targetDate;}
 let event:ChangeEvent|undefined;
 if(x.event!==undefined){if(mode!=='shift')throw Error('Reallocation requires a shift plan');const e=obj(x.event);if(e.reason!=='emergency_diversion'&&e.reason!=='staff_absence'&&e.reason!=='demand_change')throw Error('Select a reason');event={reason:e.reason,windowIndex:int(e.windowIndex,'Window',0,2),remainingMinutes:int(e.remainingMinutes,'Remaining minutes',1,240),routineRemaining:int(e.routineRemaining,'Remaining routine visits',0,100000),urgentRemaining:int(e.urgentRemaining,'Remaining urgent visits',0,100000),divertedDoctors:int(e.divertedDoctors,'Diverted doctors',0,100),reserveDiverted:int(e.reserveDiverted??0,'Reserve staff diverted',0,100),additionalDoctors:int(e.additionalDoctors,'Confirmed additional doctors',0,100)};}
 return {timeModel:true,specialty,mode,availableDoctors,qualifiedDoctors,reserveDoctors,currentDoctors,rooms,utilization,routineMinutes,urgentMinutes,urgentMultiplier:urgentMinutes/routineMinutes,extraDoctorCost,windows,targetDate,event};
}
const id=(n:number)=>'Q'+String(n).padStart(3,'0');
function eligible(p:TimeInput,reserve:boolean):number[][]{
 const start=reserve?1:p.reserveDoctors+1,end=reserve?p.reserveDoctors:p.qualifiedDoctors;
 // Aggregate unavailable counts mean the highest synthetic IDs in each pool are unavailable.
 // This nested availability assumption is explicit in the UI, not a real roster.
 return Array.from({length:Math.max(0,end-start+1)},(_,k)=>p.windows.flatMap((w,i)=>start+k<=end-(reserve?w.reserveUnavailable:w.unavailableDoctors)?[i]:[]));
}
function subsetBounds(availability:number[][],maxWindows:number):number[]{
 return Array.from({length:8},(_,mask)=>availability.reduce((sum,a)=>sum+Math.min(maxWindows,a.filter(i=>mask&(1<<i)).length),0));
}
function feasible(counts:number[],bounds:number[]):boolean{
 for(let mask=1;mask<(1<<counts.length);mask++){let n=0;for(let i=0;i<counts.length;i++)if(mask&(1<<i))n+=counts[i];if(n>bounds[mask])return false;}return true;
}
/** Small integral max-flow: doctor->window capacity one, total duty at most two windows. */
function roster(availability:number[][],counts:number[],startId:number,maxWindows:number):string[][]{
 const n=availability.length,m=counts.length,source=n+m,sink=source+1,size=sink+1;
 const cap=Array.from({length:size},()=>Array<number>(size).fill(0)),adj=Array.from({length:size},()=>[] as number[]);
 function edge(a:number,b:number,c:number){cap[a][b]=c;adj[a].push(b);adj[b].push(a);}
 availability.forEach((a,i)=>{edge(source,i,maxWindows);a.forEach(j=>edge(i,n+j,1));});counts.forEach((c,j)=>edge(n+j,sink,c));
 let flow=0;while(true){const parent=Array<number>(size).fill(-1);parent[source]=source;const queue=[source];for(let q=0;q<queue.length&&parent[sink]<0;q++){const a=queue[q];for(const b of adj[a])if(parent[b]<0&&cap[a][b]>0){parent[b]=a;queue.push(b);}}if(parent[sink]<0)break;for(let v=sink;v!==source;v=parent[v]){cap[parent[v]][v]--;cap[v][parent[v]]++;}flow++;}
 if(flow!==counts.reduce((a,b)=>a+b,0))throw Error('No feasible synthetic roster');
 return counts.map((_,j)=>availability.flatMap((a,i)=>a.includes(j)&&cap[n+j][i]>0?[id(startId+i)]:[]));
}
function row(p:TimeInput,w:TimeWindow,i:number,d:number,minutes:number):Row{
 const perDoctor=Math.floor(minutes*p.utilization/100);
 const capacity=p.mode==='daily'?Math.min(d*perDoctor,Math.floor(w.rooms*720*p.utilization/100)):d*perDoctor;
 // Conservative integer-visit estimate: a visit must fit on one doctor's remaining time.
 // Pack urgent visits first, then fill whole routine visits in remaining individual time.
 const perUrgent=Math.floor(perDoctor/p.urgentMinutes);
 const urgentServed=Math.min(w.urgent,d*perUrgent,Math.floor(capacity/p.urgentMinutes));
 const full=perUrgent?Math.floor(urgentServed/perUrgent):0,partial=perUrgent?urgentServed%perUrgent:0;
 const routineCapacity=full*Math.floor((perDoctor-perUrgent*p.urgentMinutes)/p.routineMinutes)+(partial?Math.floor((perDoctor-partial*p.urgentMinutes)/p.routineMinutes):0)+(d-full-(partial?1:0))*Math.floor(perDoctor/p.routineMinutes);
 const routineServed=Math.min(w.routine,routineCapacity,Math.floor((capacity-urgentServed*p.urgentMinutes)/p.routineMinutes));
 return {name:p.mode==='daily'?'Whole day':names[i],doctors:d,doctorIds:[],reserveIds:[],routine:w.routine,urgent:w.urgent,urgentServed,routineServed,urgentShortfall:w.urgent-urgentServed,routineShortfall:w.routine-routineServed,capacity,workload:w.routine*p.routineMinutes+w.urgent*p.urgentMinutes,unusedCapacity:capacity-urgentServed*p.urgentMinutes-routineServed*p.routineMinutes};
}
function summary(p:TimeInput,rows:Row[]):Plan{
 const sum=(k:'doctors'|'urgentShortfall'|'routineShortfall'|'capacity'|'workload'|'unusedCapacity')=>rows.reduce((a,r)=>a+r[k],0);
 const doctorSlots=sum('doctors'),staffMinutes=doctorSlots*(p.mode==='daily'?480:240),urgentShortfall=sum('urgentShortfall'),routineShortfall=sum('routineShortfall');
 const doctors=new Set(rows.flatMap(r=>r.doctorIds)).size;
 return {assignments:rows,doctors,doctorSlots,staffMinutes,urgentShortfall,routineShortfall,plannedShortfall:urgentShortfall+routineShortfall,addedCostVnd:Math.round(Math.max(0,staffMinutes-p.currentDoctors*480)*p.extraDoctorCost/480),capacity:sum('capacity'),workload:sum('workload'),unusedCapacity:sum('unusedCapacity')};
}
const rank=(a:Plan,b:Plan)=>a.urgentShortfall-b.urgentShortfall||a.plannedShortfall-b.plannedShortfall||a.addedCostVnd-b.addedCostVnd||a.staffMinutes-b.staffMinutes||a.unusedCapacity-b.unusedCapacity;
function solve(p:TimeInput,includeOptions=false){
 const active=eligible(p,false),reserve=eligible(p,true),maxWindows=p.mode==='daily'?1:2;
 const bounds=subsetBounds(active,maxWindows),rb=subsetBounds(reserve,maxWindows);
 const required=p.windows.map(w=>w.reserveRequired);
 const reserveFeasible=feasible(required,rb);
 // If protected reserve coverage itself is impossible, do not silently claim a feasible plan.
 const reserveCounts=reserveFeasible?required:required.map(()=>0);
 const reserveRoster=roster(reserve,reserveCounts,1,maxWindows);
 const limits=p.windows.map((w,i)=>Math.min(w.maxDoctors,p.mode==='daily'?w.rooms*2:w.rooms,active.filter(a=>a.includes(i)).length));
 const tables=p.windows.map((w,i)=>Array.from({length:limits[i]+1},(_,n)=>row(p,w,i,n,p.mode==='daily'?480:240)));
 const best=new Map<number,Plan>();
 const visit=(counts:number[])=>{
  if(!feasible(counts,bounds))return;
  const rows=counts.map((n,i)=>tables[i][n]);
  const slots=counts.reduce((a,b)=>a+b,0),old=best.get(slots);
  const urgent=rows.reduce((n,r)=>n+r.urgentShortfall,0),total=urgent+rows.reduce((n,r)=>n+r.routineShortfall,0),unused=rows.reduce((n,r)=>n+r.unusedCapacity,0);
  if(!old||urgent<old.urgentShortfall||urgent===old.urgentShortfall&&(total<old.plannedShortfall||total===old.plannedShortfall&&unused<old.unusedCapacity))best.set(slots,summary(p,rows));
 };
 if(p.mode==='daily'){for(let a=0;a<=limits[0];a++)visit([a]);}
 else{for(let a=0;a<=limits[0];a++)for(let b=0;b<=limits[1];b++)for(let c=0;c<=limits[2];c++)visit([a,b,c]);}
 const ranked=[...best.values()].sort(rank);
 const materialize=(candidate:Plan)=>{const counts=candidate.assignments.map(r=>r.doctors),ids=roster(active,counts,p.reserveDoctors+1,maxWindows);return summary(p,candidate.assignments.map((r,i)=>({...r,doctorIds:ids[i],reserveIds:reserveRoster[i]})));};
 const recommended=materialize(ranked[0]);
 const options:Option[]=includeOptions?ranked.map((p,i)=>{const m=i===0?recommended:materialize(p);const {assignments,...rest}=m;return {...rest,windowDoctors:assignments.map(a=>a.doctors)};}):[];
 return {recommended,options,reserveFeasible,limits};
}
function eventResult(p:TimeInput,baseline:Plan){
 const e=p.event;if(!e)return undefined;
 const w=p.windows[e.windowIndex],original=baseline.assignments[e.windowIndex];
 if(e.divertedDoctors>original.doctors)throw Error('Diverted doctors exceed planned active staff in this window');
 if(e.reserveDiverted>original.reserveIds.length)throw Error('Diverted reserve staff exceed the planned reserve for this window');
 const reserveIds=original.reserveIds.slice(e.reserveDiverted),reserveDeficit=Math.max(0,w.reserveRequired-reserveIds.length);
 const remaining=original.doctorIds.slice(e.divertedDoctors);
 const diverted=original.doctorIds.slice(0,e.divertedDoctors);
 const active=eligible(p,false),usedElsewhere=(staff:string)=>baseline.assignments.filter((r,i)=>i!==e.windowIndex&&r.doctorIds.includes(staff)).length;
 const candidates=active.flatMap((windows,i)=>{const staff=id(p.reserveDoctors+1+i);return windows.includes(e.windowIndex)&&!original.doctorIds.includes(staff)&&usedElsewhere(staff)<2?[staff]:[];});
 const limit=Math.min(w.rooms,w.maxDoctors);
 const maxExtra=Math.min(candidates.length,Math.max(0,limit-remaining.length));
 if(e.additionalDoctors>maxExtra)throw Error('Confirmed additional doctors exceed eligible staff, remaining duty or room limits (maximum '+maxExtra+')');
 const remainingDemand={...w,routine:e.routineRemaining,urgent:e.urgentRemaining};
 const before={...row(p,remainingDemand,e.windowIndex,original.doctors,e.remainingMinutes),doctorIds:original.doctorIds,reserveIds:original.reserveIds};
 const afterDiversion={...row(p,remainingDemand,e.windowIndex,remaining.length,e.remainingMinutes),doctorIds:remaining,reserveIds};
 let after=afterDiversion;
 for(let i=1;i<=e.additionalDoctors;i++){const test=row(p,remainingDemand,e.windowIndex,remaining.length+i,e.remainingMinutes);if(test.urgentShortfall<after.urgentShortfall||test.urgentShortfall===after.urgentShortfall&&test.urgentShortfall+test.routineShortfall<after.urgentShortfall+after.routineShortfall)after={...test,doctorIds:[...remaining,...candidates.slice(0,i)],reserveIds};}
 const addedDoctorMinutes=(after.doctors-remaining.length)*e.remainingMinutes;
 return {event:e,before,afterDiversion,after,reserveDeficit,divertedReserveIds:original.reserveIds.slice(0,e.reserveDiverted),divertedDoctorIds:diverted,maxExtra,addedDoctorMinutes,additionalCostEstimate:Math.round(addedDoctorMinutes*p.extraDoctorCost/480),otherWindowsUnchanged:true,synthetic:true};
}
export function optimizeTime(raw:unknown){
 const inputs=parseTimeInput(raw),p=inputs,base=solve(p,true),recommended=base.recommended;
 const stress=(label:string,next:TimeInput)=>{
  const replanned=solve(next),active=eligible(next,false);
  const fixed=summary(next,recommended.assignments.map((r,i)=>{const ids=r.doctorIds.filter(s=>active[Number(s.slice(1))-next.reserveDoctors-1]?.includes(i));return {...row(next,next.windows[i],i,ids.length,next.mode==='daily'?480:240),doctorIds:ids};}));
  return {label,doctors:replanned.recommended.doctors,urgentShortfall:replanned.recommended.urgentShortfall,routineShortfall:replanned.recommended.routineShortfall,addedCostVnd:replanned.recommended.addedCostVnd,fixedDoctors:fixed.doctors,fixedUrgentShortfall:fixed.urgentShortfall,fixedRoutineShortfall:fixed.routineShortfall,reserveFeasible:replanned.reserveFeasible};
 };
 const q=Math.max(p.reserveDoctors,p.qualifiedDoctors-1),absence={...p,windows:p.windows.map(w=>({...w,unavailableDoctors:Math.min(q-p.reserveDoctors,w.unavailableDoctors)})),qualifiedDoctors:q,availableDoctors:Math.max(q,p.availableDoctors-1)};
 const warnings:string[]=[];
 if(!base.reserveFeasible)warnings.push('Required reserve rotation is infeasible. No protected reserve roster is certified; review reserve pool and availability before approval.');
 if(recommended.urgentShortfall)warnings.push('Unmet urgent outpatient demand requires staff review.');
 if(recommended.routineShortfall)warnings.push('Routine demand exceeds planned capacity.');
 const reallocation=eventResult(p,recommended);
 if(reallocation?.reserveDeficit)warnings.push('Reserve coverage has fallen below its minimum in the revised window; review and restore before approval.');
 if(reallocation?.after.urgentShortfall)warnings.push('The revised window still has unmet urgent outpatient demand.');
 const reviewUrgentShortfall=reallocation?recommended.assignments.reduce((n,r,i)=>n+(i===reallocation.event.windowIndex?reallocation.after.urgentShortfall:r.urgentShortfall),0):recommended.urgentShortfall;
 const approvalBlocked=!base.reserveFeasible||reviewUrgentShortfall>0||(reallocation?.reserveDeficit??0)>0;
 return {inputs,recommended,approvalBlocked,reviewUrgentShortfall,options:base.options,stress:[stress('Demand +30%',{...p,windows:p.windows.map(w=>({...w,routine:Math.ceil(w.routine*1.3),urgent:Math.ceil(w.urgent*1.3)}))}),stress('Priority demand +50%',{...p,windows:p.windows.map(w=>({...w,urgent:Math.ceil(w.urgent*1.5)}))}),stress(p.qualifiedDoctors>p.reserveDoctors?'One active qualified doctor unavailable':'No active qualified doctor available',absence)],reserveDeficitOnAbsence:0,reserveFeasible:base.reserveFeasible,reallocation,warnings,modelId:'optimization.priority-outpatient',modelVersion:'2.0.0',workloadUnit:'minutes',synthetic:true,persisted:false};
}

// Read-only what-if analysis. Keep the original recommendation and roster unchanged.
const analysisLevels=[-20,-10,0,10,20];
function changeAssumptions(p:TimeInput,demand:number,productivity:number,windowIndex=-1):TimeInput{
 const factor=1+productivity/100;
 const routineMinutes=Math.ceil(p.routineMinutes/factor),urgentMinutes=Math.ceil(p.urgentMinutes/factor);
 return {...p,event:undefined,routineMinutes,urgentMinutes,urgentMultiplier:urgentMinutes/routineMinutes,
  windows:p.windows.map((w,i)=>windowIndex===-1||i===windowIndex?{...w,routine:Math.round(w.routine*(1+demand/100)),urgent:Math.round(w.urgent*(1+demand/100))}:w)};
}
function fixedPlan(p:TimeInput,plan:Plan){
 const active=eligible(p,false),reserve=eligible(p,true);
 const rows=plan.assignments.map((r,i)=>{
  const w=p.windows[i],ids=r.doctorIds.filter(s=>active[Number(s.slice(1))-p.reserveDoctors-1]?.includes(i)).slice(0,Math.min(w.maxDoctors,p.mode==='daily'?w.rooms*2:w.rooms));
  const reserveIds=r.reserveIds.filter(s=>reserve[Number(s.slice(1))-1]?.includes(i));
  return {...row(p,w,i,ids.length,p.mode==='daily'?480:240),doctorIds:ids,reserveIds};
 });
 return {plan:summary(p,rows),reserveFeasible:rows.every((r,i)=>r.reserveIds.length>=p.windows[i].reserveRequired)};
}
function analysisSummary(plan:Plan,reserveFeasible:boolean){
 return {doctors:plan.doctors,doctorSlots:plan.doctorSlots,urgentShortfall:plan.urgentShortfall,routineShortfall:plan.routineShortfall,plannedShortfall:plan.plannedShortfall,addedCostVnd:plan.addedCostVnd,reserveFeasible,assignments:plan.assignments.map(a=>({name:a.name,doctors:a.doctors,urgentShortfall:a.urgentShortfall,routineShortfall:a.routineShortfall}))};
}
export function analyzePriority(raw:unknown){
 const x=obj(raw),p=parseTimeInput(x.input);
 if(p.event)throw Error('Run what-if analysis on the original plan, not a remaining-window revision');
 const base=solve(p),original=analysisSummary(base.recommended,base.reserveFeasible);
 if(x.action==='what-if'){
  const demand=int(x.demandDelta,'Demand change',-50,100),productivity=int(x.productivityDelta,'Productivity change',-20,20),cost=int(x.costDelta,'Cost change',-50,100);
  const windowIndex=int(x.windowIndex,'Window',-1,p.windows.length-1);
  const doctors=int(x.availableDoctors,'Available doctors',p.reserveDoctors,100);
  // Preserve any explicit qualification gap; never include a reserve in the active pool.
  const qualified=Math.max(p.reserveDoctors,Math.min(doctors,doctors-(p.availableDoctors-p.qualifiedDoctors)));
  const unavailableDelta=int(x.unavailableDelta,'Additional unavailable doctors',-100,100);
  const q=changeAssumptions(p,demand,productivity,windowIndex);
  const next:TimeInput={...q,availableDoctors:doctors,qualifiedDoctors:qualified,extraDoctorCost:Math.round(p.extraDoctorCost*(1+cost/100)),
   windows:q.windows.map((w,i)=>{const existing=Math.min(w.unavailableDoctors,qualified-p.reserveDoctors);const unavailable=windowIndex===-1||i===windowIndex?existing+unavailableDelta:existing;return {...w,unavailableDoctors:int(unavailable,'Unavailable doctors in window '+(i+1),0,qualified-p.reserveDoctors)};})};
  const fixed=fixedPlan(next,base.recommended),replanned=solve(next);
  return {action:'what-if' as const,original,fixed:analysisSummary(fixed.plan,fixed.reserveFeasible),replanned:analysisSummary(replanned.recommended,replanned.reserveFeasible),demand:next.windows.reduce((n,w)=>n+w.routine+w.urgent,0),routineMinutes:next.routineMinutes,urgentMinutes:next.urgentMinutes,availableDoctors:doctors,synthetic:true};
 }
 if(x.action!=='robustness')throw Error('Select an analysis');
 // Two fixed rosters evaluated against the same 25 scenarios. The candidate is optimized
 // for the adverse corner, not claimed to be a globally optimal robust solution.
 const adverse=solve(changeAssumptions(p,20,-20)),candidate=adverse.recommended;
 const cases=analysisLevels.flatMap(demandDelta=>analysisLevels.map(productivityDelta=>{
  const next=changeAssumptions(p,demandDelta,productivityDelta);
  const fixed=fixedPlan(next,base.recommended),alternative=fixedPlan(next,candidate);
  return {demandDelta,productivityDelta,baseline:analysisSummary(fixed.plan,fixed.reserveFeasible),candidate:analysisSummary(alternative.plan,alternative.reserveFeasible)};
 }));
 const score=(key:'baseline'|'candidate')=>({coveredCases:cases.filter(c=>c[key].plannedShortfall===0&&c[key].reserveFeasible).length,worstShortfall:Math.max(...cases.map(c=>c[key].plannedShortfall)),worstUrgentShortfall:Math.max(...cases.map(c=>c[key].urgentShortfall))});
 const sensitivity=analysisLevels.map(demandDelta=>{
  const next=changeAssumptions(p,demandDelta,0),fixed=fixedPlan(next,base.recommended),replanned=demandDelta===0?base:solve(next);
  return {demandDelta,demand:next.windows.reduce((n,w)=>n+w.routine+w.urgent,0),fixed:analysisSummary(fixed.plan,fixed.reserveFeasible),replanned:analysisSummary(replanned.recommended,replanned.reserveFeasible)};
 });
 const candidateAtBaseline=fixedPlan(p,candidate);
 return {action:'robustness' as const,original,candidate:analysisSummary(candidateAtBaseline.plan,candidateAtBaseline.reserveFeasible),baselineScore:score('baseline'),candidateScore:score('candidate'),cases,sensitivity,synthetic:true};
}
