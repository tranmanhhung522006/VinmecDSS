import test from 'node:test';
import assert from 'node:assert/strict';
import {optimizeTime,analyzePriority} from '../src/priority.time.engine';
const window=(routine=30,urgent=5)=>({routine,urgent,maxDoctors:100,rooms:10,unavailableDoctors:0,reserveUnavailable:0,reserveRequired:1});
const base={timeModel:true,specialty:'Orthopedics',mode:'shift',availableDoctors:10,qualifiedDoctors:10,reserveDoctors:2,currentDoctors:8,rooms:10,utilization:90,routineMinutes:15,urgentMinutes:25,extraDoctorCost:900000,windows:[window(),window(),window()]};
test('time-based daily estimate and shift capacity share the same visit durations',()=>{
 const p=optimizeTime({...base,mode:'daily',windows:[window(20,4)]});
 assert.equal(p.recommended.workload,400);assert.equal(p.recommended.doctors,1);assert.equal(p.recommended.capacity,432);
 const r=optimizeTime(base);assert.equal(r.recommended.workload,1725);assert.equal(r.recommended.staffMinutes,r.recommended.doctorSlots*240);assert.equal(r.recommended.urgentShortfall,0);
});
test('each doctor is unique within a window, can serve up to two windows, and reserve coverage is protected',()=>{
 const r=optimizeTime({...base,windows:[window(100,10),window(100,10),window(100,10)]});
 const active=r.recommended.assignments.flatMap(a=>a.doctorIds),reserve=r.recommended.assignments.flatMap(a=>a.reserveIds);
 assert.ok(active.length>new Set(active).size);
 for(const ids of [active,reserve])for(const id of new Set(ids))assert.ok(ids.filter(x=>x===id).length<=2);
 assert.ok(active.every(id=>!reserve.includes(id)));assert.ok(r.recommended.assignments.every(a=>new Set(a.doctorIds).size===a.doctors&&a.reserveIds.length===1));
});
test('room and availability limits bind in each window',()=>{
 const r=optimizeTime({...base,windows:[{...window(100,10),rooms:2},{...window(100,10),unavailableDoctors:7},window(100,10)]});
 assert.ok(r.recommended.assignments[0].doctors<=2);assert.ok(r.recommended.assignments[1].doctors<=1);assert.ok(r.recommended.assignments[1].doctorIds.every(id=>id==='Q003'));
});
test('one reserve doctor cannot cover all three windows; review is blocked',()=>{
 const r=optimizeTime({...base,reserveDoctors:1});assert.equal(r.reserveFeasible,false);assert.equal(r.approvalBlocked,true);
});
test('a visit cannot be covered by pooling fragments of individual staff time',()=>{
 const r=optimizeTime({...base,windows:[window(0,5),window(0,0),window(0,0)],event:{reason:'emergency_diversion',windowIndex:0,remainingMinutes:10,routineRemaining:0,urgentRemaining:5,divertedDoctors:0,reserveDiverted:0,additionalDoctors:0}});
 assert.equal(r.reallocation!.after.urgentServed,0);assert.equal(r.approvalBlocked,true);
});
test('diversion recalculates unfinished demand only and preserves the baseline plan',()=>{
 const baseline=optimizeTime(base);
 const r=optimizeTime({...base,event:{reason:'emergency_diversion',windowIndex:0,remainingMinutes:120,routineRemaining:24,urgentRemaining:6,divertedDoctors:1,reserveDiverted:0,additionalDoctors:0}});
 assert.deepEqual(r.recommended,baseline.recommended);const event=r.reallocation!;
 assert.equal(event.after.doctors,event.before.doctors-1);assert.equal(event.after.workload,510);
 assert.equal(event.after.urgentServed+event.after.urgentShortfall,6);assert.equal(event.otherWindowsUnchanged,true);assert.equal(event.additionalCostEstimate,0);
});
test('confirmed reserve diversion is recorded and blocks review, never automatically released',()=>{
 const r=optimizeTime({...base,event:{reason:'emergency_diversion',windowIndex:0,remainingMinutes:120,routineRemaining:0,urgentRemaining:0,divertedDoctors:0,reserveDiverted:1,additionalDoctors:0}});
 assert.equal(r.reallocation!.reserveDeficit,1);assert.equal(r.approvalBlocked,true);
});
test('rejects excess diversions, insufficient eligible additional staff, invalid dates and invalid minutes',()=>{
 const event={reason:'staff_absence',windowIndex:0,remainingMinutes:120,routineRemaining:1,urgentRemaining:1,divertedDoctors:0,reserveDiverted:0,additionalDoctors:0};
 assert.throws(()=>optimizeTime({...base,event:{...event,divertedDoctors:100}}));assert.throws(()=>optimizeTime({...base,event:{...event,additionalDoctors:100}}));
 assert.throws(()=>optimizeTime({...base,targetDate:'2027-02-30'}));assert.throws(()=>optimizeTime({...base,event:{...event,remainingMinutes:241}}));
});
test('additional confirmed staff respect the existing duty schedule and time-based cost',()=>{
 const r=optimizeTime({...base,windows:[window(8,1),window(8,1),window(8,1)],event:{reason:'demand_change',windowIndex:0,remainingMinutes:120,routineRemaining:30,urgentRemaining:8,divertedDoctors:0,reserveDiverted:0,additionalDoctors:1}});
 const e=r.reallocation!;assert.equal(e.after.doctors,e.before.doctors+1);assert.equal(e.addedDoctorMinutes,120);assert.equal(e.additionalCostEstimate,225000);
 for(const id of e.after.doctorIds)assert.ok(r.recommended.assignments.slice(1).filter(a=>a.doctorIds.includes(id)).length<2);
});

const whatIf=(input:unknown,changes:Record<string,unknown>={})=>analyzePriority({action:'what-if',input,demandDelta:0,productivityDelta:0,costDelta:0,availableDoctors:10,unavailableDelta:0,windowIndex:-1,...changes});
test('zero-change what-if preserves original roster and all summary values',()=>{
 const input={...base,windows:[window(),{...window(),unavailableDoctors:1},window()]};
 const snapshot=JSON.stringify(input),r=whatIf(input);
 assert.equal(r.action,'what-if');if(r.action!=='what-if')throw Error('Invalid result');
 assert.deepEqual(r.original,r.fixed);assert.deepEqual(r.original,r.replanned);assert.equal(JSON.stringify(input),snapshot);
});
test('shift what-if changes only selected demand and availability; fixed and reoptimized plans are distinct',()=>{
 const r=whatIf(base,{demandDelta:100,windowIndex:0,unavailableDelta:1});
 assert.equal(r.action,'what-if');if(r.action!=='what-if')throw Error('Invalid result');
 assert.equal(r.demand,140);assert.ok(r.replanned.urgentShortfall<=r.fixed.urgentShortfall);
 assert.equal(r.replanned.assignments.length,3);
 assert.throws(()=>whatIf(base,{unavailableDelta:100}));
 assert.throws(()=>whatIf(base,{availableDoctors:1}));
 assert.throws(()=>whatIf(base,{windowIndex:3}));
});
test('daily sensitivity and robustness use the same priority solver, 25 unique cases and unchanged baseline',()=>{
 const input={...base,mode:'daily',windows:[window(150,20)]};
 const snapshot=JSON.stringify(input),r=analyzePriority({action:'robustness',input});
 assert.equal(r.action,'robustness');if(r.action!=='robustness')throw Error('Invalid result');
 assert.equal(r.cases.length,25);assert.equal(new Set(r.cases.map(c=>c.demandDelta+':'+c.productivityDelta)).size,25);assert.equal(r.sensitivity.length,5);
 assert.deepEqual(r.cases.find(c=>c.demandDelta===0&&c.productivityDelta===0)!.baseline,r.original);
 assert.equal(r.sensitivity.find(c=>c.demandDelta===0)!.demand,170);
 assert.equal(r.baselineScore.coveredCases,r.cases.filter(c=>c.baseline.plannedShortfall===0&&c.baseline.reserveFeasible).length);
 assert.equal(JSON.stringify(input),snapshot);
});
test('robustness never counts a reserve-deficient scenario as fully covered',()=>{
 const r=analyzePriority({action:'robustness',input:{...base,reserveDoctors:1}});
 if(r.action!=='robustness')throw Error('Invalid result');
 assert.equal(r.baselineScore.coveredCases,0);assert.equal(r.candidateScore.coveredCases,0);
 assert.ok(r.cases.every(c=>!c.baseline.reserveFeasible&&!c.candidate.reserveFeasible));
});
