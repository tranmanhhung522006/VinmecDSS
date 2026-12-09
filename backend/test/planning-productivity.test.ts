import {test} from 'node:test';
import assert from 'node:assert/strict';
import {nominalVisits,minutesFromNominalVisits,effectiveVisits} from '../../frontend/src/lib/planningProductivity';
import {optimizeTime} from '../src/priority.time.engine';

test('whole-minute conversion is conservative and exact whenever possible',()=>{
 for(let visits=2;visits<=480;visits++){
  const minutes=minutesFromNominalVisits(visits);
  assert.ok(Number.isInteger(minutes)&&minutes>=1&&minutes<=240);
  assert.ok(nominalVisits(minutes)<=visits);
  const exact=Array.from({length:240},(_,i)=>i+1).some(m=>nominalVisits(m)===visits);
  if(exact)assert.equal(nominalVisits(minutes),visits);
 }
 for(const bad of [NaN,Infinity,0,1,2.5,481])assert.ok(Number.isNaN(minutesFromNominalVisits(bad)));
});

test('default and common visit rates; utilization applied once per window',()=>{
 assert.equal(minutesFromNominalVisits(32),15);
 assert.equal(minutesFromNominalVisits(19),25);
 assert.equal(minutesFromNominalVisits(30),16);
 assert.equal(minutesFromNominalVisits(40),12);
 assert.equal(effectiveVisits(15,90),28);
 assert.equal(effectiveVisits(25,90),17);
 assert.equal(effectiveVisits(15,90,240),14);
 assert.equal(effectiveVisits(25,90,240),8);
 assert.ok(Number.isNaN(effectiveVisits(0,90)));
});

test('visit-rate entry uses the identical daily and shift optimization models',()=>{
 const base={timeModel:true,specialty:'General Surgery',mode:'daily',availableDoctors:10,qualifiedDoctors:10,reserveDoctors:2,currentDoctors:8,rooms:10,utilization:90,routineMinutes:15,urgentMinutes:25,urgentMultiplier:25/15,extraDoctorCost:900000,windows:[{routine:120,urgent:12,maxDoctors:100,rooms:10,unavailableDoctors:0,reserveUnavailable:0,reserveRequired:1}]};
 const converted={...base,routineMinutes:minutesFromNominalVisits(32),urgentMinutes:minutesFromNominalVisits(19)};
 assert.deepEqual(optimizeTime(converted),optimizeTime(base));
 const windows=Array.from({length:3},()=>({...base.windows[0],routine:40,urgent:4}));
 assert.deepEqual(optimizeTime({...converted,mode:'shift',windows}),optimizeTime({...base,mode:'shift',windows}));
});
