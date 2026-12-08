import test from 'node:test';
import assert from 'node:assert/strict';
import {visualIntent,isVisualHypothesis,scenarioVisual} from '../../frontend/src/lib/ai.visuals';
const option={doctors:8,capacity:240,gap:0,surplus:40,addedCostVnd:0,eligible:true,servesDemand:true};
const scenario={title:'Demo',targetDay:'2026-12-08',baselineDemand:180,demand:200,alternatives:[option,{...option,doctors:10,capacity:300,eligible:false}],recommendation:{recommended:option}};
test('visual commands distinguish Vietnamese topic questions and charts',()=>{
 assert.equal(visualIntent('Giải thích về chi phí'),null);
 assert.equal(visualIntent('Vẽ biểu đồ chi phí'),'cost');
 assert.equal(visualIntent('Tạo ảnh infographic'),'brief');
 assert.equal(visualIntent('Create a shift chart'),'shift');
 assert.equal(isVisualHypothesis('Vẽ biểu đồ nếu nhu cầu tăng 20%'),true);
});
test('visuals use selected scenario figures and exclude infeasible staffing options',()=>{
 const chart=scenarioVisual(scenario,'capacity')!;
 assert.equal(chart.reference,200);assert.deepEqual(chart.rows,[{label:'8',value:240}]);
 assert.equal(scenarioVisual(scenario,'shift'),null);
 assert.equal(scenarioVisual(scenario,'demand')!.rows[0].value,180);
 assert.equal(scenarioVisual(scenario,'brief')!.metrics?.find(m=>m.label==='Capacity')?.value,'240');
});
