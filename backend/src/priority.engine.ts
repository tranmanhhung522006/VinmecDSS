/**
 * Academic priority-aware outpatient planner.
 * A workload unit is one routine visit; urgency is confirmed outside this DSS.
 * Each selected specialty has one disjoint pool of eligible synthetic doctors.
 * Shift mode conservatively assigns each doctor to at most one planning window.
 */
import {optimizeTime,type TimeInput} from './priority.time.engine';
export type WindowInput={routine:number;urgent:number;visitsPerDoctor:number;maxDoctors:number};
export type LegacyPriorityInput={specialty:string;mode:'daily'|'shift';availableDoctors:number;qualifiedDoctors:number;reserveDoctors:number;currentDoctors:number;rooms:number;utilization:number;urgentMultiplier:number;extraDoctorCost:number;windows:WindowInput[]};
type Allocation={name:string;doctors:number;doctorIds:string[];routine:number;urgent:number;urgentServed:number;routineServed:number;urgentShortfall:number;routineShortfall:number;capacity:number;workload:number;unusedCapacity:number};
type Plan={assignments:Allocation[];doctors:number;urgentShortfall:number;routineShortfall:number;plannedShortfall:number;addedCostVnd:number;capacity:number;workload:number;unusedCapacity:number};
const integer=(n:unknown,label:string,min:number,max:number):number=>{if(typeof n!=='number'||!Number.isInteger(n)||n<min||n>max)throw new Error(label+' must be an integer between '+min+' and '+max);return n;};
const record=(x:unknown):Record<string,unknown>=>{if(!x||typeof x!=='object'||Array.isArray(x))throw new Error('Invalid planning input');return x as Record<string,unknown>;};
export function parsePriorityInput(raw:unknown):LegacyPriorityInput{
 const x=record(raw);
 const specialty=String(x.specialty);
 if(!['General Surgery','Orthopedics','Neurosurgery'].includes(specialty))throw new Error('Select a simulated specialty');
 if(x.mode!=='daily'&&x.mode!=='shift')throw new Error('Invalid planning mode');
 const mode=x.mode;
 const availableDoctors=integer(x.availableDoctors,'Available doctors',0,100);
 const qualifiedDoctors=integer(x.qualifiedDoctors,'Qualified doctors',0,availableDoctors);
 const reserveDoctors=integer(x.reserveDoctors,'Reserve doctors',0,qualifiedDoctors);
 const currentDoctors=integer(x.currentDoctors,'Current doctors',0,100);
 const rooms=integer(x.rooms,'Rooms',0,100);
 const utilization=integer(x.utilization,'Utilization',50,100);
 const multiplier=x.urgentMultiplier;
 if(typeof multiplier!=='number'||!Number.isFinite(multiplier)||multiplier<1||multiplier>3||Math.abs(multiplier*10-Math.round(multiplier*10))>1e-8)throw new Error('Priority workload factor must be 1.0–3.0 in increments of 0.1');
 const extraDoctorCost=integer(x.extraDoctorCost,'Additional doctor cost',0,100000000);
 if(!Array.isArray(x.windows)||x.windows.length!==(mode==='daily'?1:3))throw new Error('Choose one daily or three shift windows');
 const windows=x.windows.map((raw,i)=>{const w=record(raw);return {routine:integer(w.routine,'Routine visits '+(i+1),0,100000),urgent:integer(w.urgent,'Urgent outpatient visits '+(i+1),0,100000),visitsPerDoctor:integer(w.visitsPerDoctor,'Productivity '+(i+1),1,200),maxDoctors:integer(w.maxDoctors,'Window doctor limit '+(i+1),0,100)};});
 return {specialty,mode,availableDoctors,qualifiedDoctors,reserveDoctors,currentDoctors,rooms,utilization,urgentMultiplier:multiplier,extraDoctorCost,windows};
}
const names=['07:00–11:00','11:00–15:00','15:00–19:00'];
function allocation(p:LegacyPriorityInput,w:WindowInput,i:number,d:number):Allocation{
 const factor=Math.round(p.urgentMultiplier*10);
 const cap=Math.floor(d*w.visitsPerDoctor*p.utilization/100)*10;
 const urgentServed=Math.min(w.urgent,Math.floor(cap/factor));
 const routineServed=Math.min(w.routine,Math.floor((cap-urgentServed*factor)/10));
 return {name:p.mode==='daily'?'Whole day':names[i],doctors:d,doctorIds:[],routine:w.routine,urgent:w.urgent,urgentServed,routineServed,urgentShortfall:w.urgent-urgentServed,routineShortfall:w.routine-routineServed,capacity:cap/10,workload:(w.urgent*factor+w.routine*10)/10,unusedCapacity:(cap-urgentServed*factor-routineServed*10)/10};
}
function summarize(p:LegacyPriorityInput,rows:Allocation[]):Plan{
 let index=0;
 const assignments=rows.map(r=>({...r,doctorIds:Array.from({length:r.doctors},()=> 'Q'+String(p.reserveDoctors+ ++index).padStart(3,'0'))}));
 const sum=(key:'doctors'|'urgentShortfall'|'routineShortfall'|'capacity'|'workload'|'unusedCapacity')=>rows.reduce((n,r)=>n+r[key],0);
 const doctors=sum('doctors'),urgentShortfall=sum('urgentShortfall'),routineShortfall=sum('routineShortfall');
 return {assignments,doctors,urgentShortfall,routineShortfall,plannedShortfall:urgentShortfall+routineShortfall,addedCostVnd:Math.max(0,doctors-p.currentDoctors)*p.extraDoctorCost,capacity:sum('capacity'),workload:sum('workload'),unusedCapacity:sum('unusedCapacity')};
}
const rank=(a:Plan,b:Plan)=>a.urgentShortfall-b.urgentShortfall||a.plannedShortfall-b.plannedShortfall||a.addedCostVnd-b.addedCostVnd||a.doctors-b.doctors||a.unusedCapacity-b.unusedCapacity;
function feasiblePlans(p:LegacyPriorityInput):Plan[]{
 const pool=p.qualifiedDoctors-p.reserveDoctors;
 // Dynamic programming: retain best prefix for each count of assigned doctors.
 // Shortfall and capacity terms are additive; for equal count the cost is identical.
 let dp=new Map<number,Plan>([[0,summarize(p,[])]]);
 p.windows.forEach((w,i)=>{
  const next=new Map<number,Plan>();const limit=Math.min(pool,p.rooms,w.maxDoctors);
  for(const [used,prev] of dp)for(let n=0;n<=Math.min(limit,pool-used);n++){
   const candidate=summarize(p,[...prev.assignments,allocation(p,w,i,n)]);
   const best=next.get(used+n);
   if(!best||rank(candidate,best)<0)next.set(used+n,candidate);
  }
  dp=next;
 });
 return [...dp.values()].sort(rank);
}
function solve(p:LegacyPriorityInput){return feasiblePlans(p)[0];}
function optimizeLegacyPriority(raw:unknown){
 const inputs=parseLegacyPriorityInput(raw),options=feasiblePlans(inputs),recommended=options[0];
 const stress=(label:string,p:LegacyPriorityInput)=>{const plan=solve(p);let left=p.qualifiedDoctors-p.reserveDoctors;const fixed=summarize(p,p.windows.map((w,i)=>{const n=Math.min(recommended.assignments[i].doctors,left,p.rooms,w.maxDoctors);left-=n;return allocation(p,w,i,n);}));return {label,doctors:plan.doctors,urgentShortfall:plan.urgentShortfall,routineShortfall:plan.routineShortfall,addedCostVnd:plan.addedCostVnd,fixedDoctors:fixed.doctors,fixedUrgentShortfall:fixed.urgentShortfall,fixedRoutineShortfall:fixed.routineShortfall};};
 const surge={...inputs,windows:inputs.windows.map(w=>({...w,routine:Math.ceil(w.routine*1.3),urgent:Math.ceil(w.urgent*1.3)}))};
 const urgentSurge={...inputs,windows:inputs.windows.map(w=>({...w,urgent:Math.ceil(w.urgent*1.5)}))};
 const q=Math.max(0,inputs.qualifiedDoctors-1),a=Math.max(0,inputs.availableDoctors-1);
 const absence={...inputs,availableDoctors:a,qualifiedDoctors:Math.min(a,q),reserveDoctors:Math.min(inputs.reserveDoctors,q,a)};
 const warnings:string[]=[];
 if(recommended.urgentShortfall)warnings.push('Priority demand remains unmet. Escalate to qualified staff for review.');
 if(recommended.routineShortfall)warnings.push('Routine demand exceeds planned capacity.');
 if(inputs.currentDoctors>Math.min(inputs.rooms,inputs.qualifiedDoctors-inputs.reserveDoctors)&&inputs.mode==='daily')warnings.push('Reference staffing exceeds the eligible active capacity.');
 return {inputs,recommended,options:options.map(({assignments,...p})=>({...p,windowDoctors:assignments.map(a=>a.doctors)})),stress:[stress('Demand +30%',surge),stress('Priority demand +50%',urgentSurge),stress(inputs.qualifiedDoctors?'One qualified doctor unavailable':'No qualified doctors available',absence)],reserveDeficitOnAbsence:Math.max(0,inputs.reserveDoctors-absence.reserveDoctors),warnings,modelId:'optimization.priority-outpatient',modelVersion:'1.1.0',synthetic:true,persisted:false};
}

export type PriorityInput=LegacyPriorityInput|TimeInput;
export function optimizePriority(raw:unknown){
 if(raw&&typeof raw==='object'&&'timeModel' in raw&&(raw as {timeModel?:unknown}).timeModel===true)return optimizeTime(raw);
 return optimizeLegacyPriority(raw);
}
