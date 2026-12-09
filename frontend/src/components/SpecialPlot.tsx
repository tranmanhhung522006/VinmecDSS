import {tr as uiTr,translateFor} from '../lib/i18n';
import type {VisualData} from '../lib/ai.visuals';
const fmt=(n:number)=>n.toLocaleString('en-GB',{maximumFractionDigits:2});
const short=(n:number)=>n>=1000000?fmt(n/1000000)+'m':n>=1000?fmt(n/1000)+'k':fmt(n);
export default function SpecialPlot({data}:{data:VisualData}){
 const tr=(s:string)=>data.language?translateFor(s,data.language):uiTr(s);
 const x0=82,y0=128,w=620,h=250,colors=['#367a4c','#b68739','#427da1','#a65b62','#7763a5'];
 if(data.format==='heatmap'){
  const levels=[-20,-10,0,10,20],x=210,y=140,cell=49;
  return <g><text x={x+cell*2.5} y="108" textAnchor="middle" fontSize="13" fill="#344b3c">{tr('Productivity change (%)')}</text><text x="18" y="260" fontSize="12" fill="#344b3c">{tr('Demand change (%)')}</text>{levels.map((v,i)=><g key={v}><text x={x+i*cell+cell/2} y="130" textAnchor="middle" fontSize="12" fill="#344b3c">{v>0?'+'+v:v}%</text><text x={x-12} y={y+i*cell+28} textAnchor="end" fontSize="12" fill="#344b3c">{v>0?'+'+v:v}%</text>{levels.map((p,j)=>{const c=data.heatmap?.find(c=>c.x===p&&c.y===v);return <g key={p}><rect x={x+j*cell} y={y+i*cell} width={cell-3} height={cell-3} rx="3" fill={!c||c.critical?'#f9e1df':c.value?'#fff0d2':'#e3f0e0'}/><text x={x+j*cell+cell/2} y={y+i*cell+28} textAnchor="middle" fontSize="12" fill="#344b3c">{c?.value??'—'}{c?.reserveDeficit?'*':''}</text></g>})}</g>)}<text x="24" y="420" fontSize="12" fill="#344b3c">{tr('Unmet visits · Red: priority shortage or reserve deficit · *: reserve deficit')}</text></g>;
 }
 if(data.format==='radar'&&data.radar){
  const {axes,series}=data.radar,cx=365,cy=252,r=108;
  const pt=(i:number,v:number)=>[cx+Math.sin(i*2*Math.PI/axes.length)*r*v/100,cy-Math.cos(i*2*Math.PI/axes.length)*r*v/100];
  return <g>{[25,50,75,100].map(n=><polygon key={n} points={axes.map((_,i)=>pt(i,n).join(',')).join(' ')} fill="none" stroke="#dce5db"/>)}{axes.map((a,i)=>{const [x,y]=pt(i,100),[lx,ly]=pt(i,127);return <g key={a}><line x1={cx} y1={cy} x2={x} y2={y} stroke="#dce5db"/><text x={lx} y={ly+4} textAnchor="middle" fontSize="12" fill="#344b3c">{tr(a)}</text></g>})}{series.map((s,i)=><g key={s.label}><polygon points={s.values.map((v,j)=>pt(j,v).join(',')).join(' ')} fill={colors[i%colors.length]} fillOpacity=".1" stroke={colors[i%colors.length]} strokeWidth="2"/><rect x={25+i*140} y="425" width="12" height="12" fill={colors[i%colors.length]}/><text x={43+i*140} y="436" fontSize="12" fill="#344b3c">{s.label} {tr(data.categoryLabel==='Doctor-slots'?'Doctor-slots':'doctors')}</text></g>)}</g>;
 }
 const scatter=data.format==='scatter',maxY=Math.max(1,data.reference??0,...data.rows.map(r=>r.value)),maxX=Math.max(1,...data.rows.map(r=>r.secondary??0));
 const point=(r:VisualData['rows'][number],i:number)=>[x0+(scatter?(r.secondary??0)/maxX:data.rows.length===1?.5:i/(data.rows.length-1))*w,y0+h-r.value/maxY*h];
 const ticks=[0,.25,.5,.75,1];
 return <g>{ticks.map(v=><g key={v}><line x1={x0} y1={y0+h-v*h} x2={x0+w} y2={y0+h-v*h} stroke="#e1e9df"/><text x={x0-8} y={y0+h-v*h+4} textAnchor="end" fontSize="11" fill="#617569">{short(maxY*v)}</text>{scatter&&<text x={x0+w*v} y={y0+h+20} textAnchor="middle" fontSize="11" fill="#617569">{short(maxX*v)}</text>}</g>)}
 <text x={x0} y="115" fontSize="12" fill="#344b3c">{tr(scatter?'Shortfall':data.unit)}</text>
 {!scatter&&<polyline points={data.rows.map((r,i)=>point(r,i).join(',')).join(' ')} stroke="#367a4c" strokeWidth="2.5" fill="none"/>}
 {data.reference!==undefined&&!scatter&&<><line x1={x0} x2={x0+w} y1={y0+h-data.reference/maxY*h} y2={y0+h-data.reference/maxY*h} stroke="#b36b32" strokeDasharray="5 4"/><text x={x0+5} y={y0+h-data.reference/maxY*h-5} fontSize="11" fill="#8c5b32">{tr(data.referenceLabel??'Demand')}: {fmt(data.reference)}</text></>}
 {data.rows.map((r,i)=>{const [x,y]=point(r,i),show=i%Math.max(1,Math.ceil(data.rows.length/9))===0||i===data.rows.length-1;return <g key={i}><title>{tr(r.label)}: {fmt(r.value)}{scatter?' / '+fmt(r.secondary??0)+' VND':''}</title><circle cx={x} cy={y} r={scatter?5:3} fill="#367a4c"/>{scatter&&show&&<text x={x+6} y={y-7} fontSize="10" fill="#344b3c">{r.label}</text>}{!scatter&&show&&<text x={x} y={y0+h+18} textAnchor="end" transform={'rotate(-35 '+x+' '+(y0+h+18)+')'} fontSize="10" fill="#344b3c">{tr(r.label)}</text>}</g>})}
 <text x={x0+w/2} y="455" textAnchor="middle" fontSize="12" fill="#344b3c">{tr(scatter?'Additional cost (VND)':data.categoryLabel??'Category')}</text></g>;
}
