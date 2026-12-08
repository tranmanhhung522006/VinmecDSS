import test from 'node:test';
import assert from 'node:assert/strict';
import {buildChart,type ChartContext} from '../../frontend/src/lib/chart.builder';
import {chartCommand} from '../../frontend/src/lib/chart.request';
import {compareAlternatives} from '../src/dss.engine';
const assumptions={currentDoctors:8,availableDoctors:10,rooms:10,visitsPerDoctor:30,extraDoctorCost:900000};
const initial=compareAlternatives(260,assumptions);
const aggregate={title:'Demo',targetDay:'2026-12-08',baselineDemand:200,demand:260,assumptions,alternatives:initial.alternatives,recommendation:{recommended:initial.recommended}};
test('chart requests compute nine options through DSS and keep the source immutable',async()=>{
 const originalFetch=globalThis.fetch, snapshot=JSON.stringify(aggregate);
 globalThis.fetch=async (url,init)=>{
  assert.equal(url,'/api/public/evaluate');
  const body=JSON.parse(String(init?.body));
  const result=compareAlternatives(body.baselineDemand,body);
  return new Response(JSON.stringify({...result,recommendation:{recommended:result.recommended}}),{status:200,headers:{'content-type':'application/json'}});
 };
 try{
  const context:ChartContext={aggregate,history:[]};
  const a=await buildChart(chartCommand('Create a chart comparing 9 options')!,context);
  assert.equal(a.visual.rows.length,9);
  assert.equal(a.visual.rows[8].value,480);
  assert.equal(a.state?.doctors,16);assert.equal(a.state?.rooms,16);
  const b=await buildChart(chartCommand('Demand increases by 20%',a.state)!,context);
  assert.equal(b.visual.reference,312);assert.equal(b.visual.rows.length,9);
  const c=await buildChart(chartCommand('Top 5 cheapest options',a.state)!,context);
  assert.equal(c.visual.rows.length,5);assert.equal(c.visual.rows[0].label,'8');
  const d=await buildChart(chartCommand('Reduce doctors by 1',a.state)!,context);
  assert.equal(d.visual.rows.length,8);
  assert.equal(JSON.stringify(aggregate),snapshot);
 }finally{globalThis.fetch=originalFetch;}
});
