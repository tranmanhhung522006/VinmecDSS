import test from 'node:test';
import assert from 'node:assert/strict';
import {chartCommand} from '../../frontend/src/lib/chart.request';
test('nine options and chained changes retain chart settings',()=>{
 const first=chartCommand('Tạo biểu đồ so sánh 9 options')!;
 assert.equal(first.count,9);assert.equal(first.expand,true);
 const second=chartCommand('Nhu cầu tăng 20%',first)!;
 assert.equal(second.demandPercent,20);assert.equal(second.count,9);
 const third=chartCommand('Giảm 1 bác sĩ',second)!;
 assert.equal(third.doctorDelta,-1);assert.equal(third.expand,false);
 const fourth=chartCommand('Đổi sang line chart',third)!;
 assert.equal(fourth.format,'line');assert.equal(fourth.demandPercent,20);assert.equal(fourth.doctorDelta,-1);
});
test('top counts filter instead of silently expanding resources',()=>{
 const req=chartCommand('Show top 5 cheapest options',chartCommand('Create a chart'))!;
 assert.equal(req.count,5);assert.equal(req.expand,false);assert.equal(req.sort,'cost');
});
test('parse source changes, productivity, cost, and window constraints',()=>{
 const a=chartCommand('Create a Shift Allocation chart')!;
 const b=chartCommand('Năng suất giảm 10%, chi phí tăng 15%, phòng khám = 12, ca 2',a)!;
 assert.equal(b.source,'shift');assert.equal(b.productivityPercent,-10);assert.equal(b.costPercent,15);assert.equal(b.rooms,12);assert.equal(b.windowIndex,1);
 const c=chartCommand('Create a Daily Planning heatmap',b)!;
 assert.equal(c.source,'daily');assert.equal(c.format,'heatmap');assert.equal(c.windowIndex,-1);
});
test('plain advice does not accidentally invoke chart calculation',()=>{
 const prev=chartCommand('Create a staffing cost chart')!;
 assert.equal(chartCommand('Giải thích tại sao nhu cầu tăng 20%',prev),null);
 assert.equal(chartCommand('Giải thích về chi phí'),null);
});
