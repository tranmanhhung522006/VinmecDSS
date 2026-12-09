import {test} from 'node:test';
import assert from 'node:assert/strict';
import {questionLanguage,localCommand,validateSource,executeCopilot,fallbackCopilot} from '../src/ai.copilot';
import {optimizeTime} from '../src/priority.time.engine';
const input={timeModel:true,specialty:'General Surgery',mode:'daily',availableDoctors:10,qualifiedDoctors:10,reserveDoctors:2,currentDoctors:8,rooms:10,utilization:90,routineMinutes:15,urgentMinutes:25,extraDoctorCost:900000,windows:[{routine:45,urgent:87,maxDoctors:100,rooms:10,unavailableDoctors:0,reserveUnavailable:0,reserveRequired:1}]};
const source=()=>validateSource({kind:'priority',input});
test('question language is independent of interface language',()=>{
 assert.equal(questionLanguage('Nếu mỗi bác sĩ khám 40 lượt thì sao?'),'vi');
 assert.equal(questionLanguage('neu nhu cau tang 30%'),'vi');
 assert.equal(questionLanguage('How many doctors are needed?'),'en');
 assert.equal(questionLanguage('Giải thích, answer in English'),'en');
});
test('priority copilot uses the exact source and changes only specified rate',()=>{
 const before=executeCopilot(source(),{action:'explain'});
 assert.equal(before.summary.doctors,optimizeTime(input).recommended.doctors);
 const c=localCommand('Mỗi bác sĩ khám 40 lượt/ngày')!;
 assert.equal(c.routineRate,40);
 const r=executeCopilot(source(),c);
 assert.equal(r.next.kind,'priority');
 if(r.next.kind!=='priority')throw Error('wrong source');
 assert.equal(r.next.input.routineMinutes,12);
 assert.equal(r.next.input.urgentMinutes,25);
 assert.equal(r.next.input.utilization,90);
 assert.equal(input.routineMinutes,15);
 assert.match(fallbackCopilot(r,'vi'),/Nhu cầu/);
 assert.match(fallbackCopilot(r,'en'),/Demand/);
});
test('follow-up simulation retains earlier assumptions',()=>{
 const first=executeCopilot(source(),{action:'simulate',routineRate:40});
 const second=executeCopilot(first.next,{action:'simulate',total:200,utilization:80});
 assert.equal(second.next.kind,'priority');
 if(second.next.kind!=='priority')throw Error('wrong source');
 assert.equal(second.next.input.routineMinutes,12);
 assert.equal(second.next.input.utilization,80);
 assert.equal(second.summary.demand,200);
});
test('saved aggregate source keeps its own productivity and supports editing',()=>{
 const source=validateSource({kind:'aggregate',input:{demand:200,assumptions:{currentDoctors:3,availableDoctors:10,rooms:10,visitsPerDoctor:42,extraDoctorCost:900000}}});
 assert.match(fallbackCopilot(executeCopilot(source,{action:'explain'}),'en'),/42 visits/);
 assert.match(fallbackCopilot(executeCopilot(source,{action:'simulate',routineRate:50}),'en'),/50 visits/);
});
test('custom has no implicit productivity or demand defaults',()=>{
 assert.throws(()=>executeCopilot({kind:'custom'},{action:'simulate',total:132}),/CUSTOM_REQUIRED/);
 const c=localCommand('Total visits = 132, urgent = 12, available doctors = 10, reserve doctors = 2, rooms = 10, routine 15 minutes, urgent 25 minutes, utilization 90%, reference doctors = 8, extra cost = 900000, minimum reserve = 1.')!;
 const r=executeCopilot({kind:'custom'},c);
 assert.equal(r.summary.demand,132);
 assert.equal(r.next.kind,'priority');
});
test('robustness and comparison call the existing priority models',()=>{
 const robust=executeCopilot(source(),{action:'robustness'});
 assert.equal((robust.evidence as any).robustness.cases.length,25);
 const r=executeCopilot(source(),{action:'simulate',rates:[20,30,40,50]});
 assert.equal(r.comparison.length,4);
 assert.deepEqual(r.comparison.map(x=>x.rate),[20,30,40,50]);
});
test('invalid or incompatible assumptions fail rather than falling back to 30',()=>{
 assert.throws(()=>executeCopilot(source(),{action:'simulate',routineRate:0}));
 assert.throws(()=>validateSource({kind:'aggregate',input:{demand:100,assumptions:{currentDoctors:2,availableDoctors:5,rooms:5,extraDoctorCost:0}}}));
 assert.throws(()=>executeCopilot({kind:'forecast',input:{predictedVisits:132,targetDay:'2026-12-09',model:'WEEKDAY_MEAN_4'}},{action:'simulate',routineRate:40}),/FORECAST_ONLY/);
});
