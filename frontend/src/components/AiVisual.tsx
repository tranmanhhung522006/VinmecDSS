import {useRef,useState} from 'react';
import {Download,Image as ImageIcon} from 'lucide-react';
import {tr as uiTr,translateFor} from '../lib/i18n';
import type {VisualData} from '../lib/ai.visuals';
const fmt=(n:number)=>n.toLocaleString('en-GB');
const short=(n:number)=>n>=1000000?(n/1000000).toLocaleString('en-GB',{maximumFractionDigits:2})+'m':n>=1000?(n/1000).toLocaleString('en-GB',{maximumFractionDigits:1})+'k':fmt(n);
function save(url:string,name:string){const a=document.createElement('a');a.href=url;a.download=name;a.click();}
import SpecialPlot from './SpecialPlot';
export default function AiVisual({data}:{data:VisualData}){
 const tr=(s:string)=>data.language?translateFor(s,data.language):uiTr(s);
 const svg=useRef<SVGSVGElement>(null),[error,setError]=useState('');
 const width=760,header=112,chartX=195,chartW=435,step=34;
 const special=['line','scatter','radar','heatmap'].includes(data.format??'');
 const height=data.metrics?header+Math.ceil(data.metrics.length/2)*90+35:special?480:header+data.rows.length*step+65;
 const max=Math.max(1,data.reference??0,...data.rows.flatMap(r=>data.format==='stacked'?[r.value+(r.secondary??0)]:[r.value,r.secondary??0]));
 const chartEnd=header+data.rows.length*step;
 const source=data.source.length>85?data.source.slice(0,82)+'…':data.source;
 async function exportVisual(format:'svg'|'png'){
  if(!svg.current)return;setError('');
  const xml=new XMLSerializer().serializeToString(svg.current),url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));
  try{
   if(format==='svg'){save(url,'dss-'+data.kind+'.svg');return;}
   const image=new window.Image();
   await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(new Error('Image export failed'));image.src=url;});
   const canvas=document.createElement('canvas'),scale=Math.min(2,Math.floor(8192/Math.max(width,height)));canvas.width=width*Math.max(1,scale);canvas.height=height*Math.max(1,scale);
   const ctx=canvas.getContext('2d');if(!ctx)throw Error('Image export failed');
   ctx.drawImage(image,0,0,canvas.width,canvas.height);
   const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/png'));if(!blob)throw Error('Image export failed');
   const png=URL.createObjectURL(blob);save(png,'dss-'+data.kind+'.png');window.setTimeout(()=>URL.revokeObjectURL(png),1000);
  }catch{setError('Image export failed');}finally{window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
 }
 return <section className="ai-visual-card"><div className="ai-visual-toolbar"><div><strong>{tr(data.title)}</strong><small>{tr('Generated from DSS data')}</small></div><div><button className="secondary" type="button" onClick={()=>void exportVisual('png')}><ImageIcon size={14}/> PNG</button><button className="secondary" type="button" onClick={()=>void exportVisual('svg')}><Download size={14}/> SVG</button></div></div>
 <div className="ai-visual-scroll"><svg ref={svg} xmlns="http://www.w3.org/2000/svg" width={width} height={height} viewBox={`0 0 ${width} ${height}`} role="img" aria-label={tr(data.title)} fontFamily="Arial, sans-serif">
 <rect width={width} height={height} fill="#fff"/>
 <rect width={width} height="7" fill="#326b47"/>
 <text x="24" y="35" fill="#326b47" fontSize="13" fontWeight="bold">VIET DUC DSS · {tr('Synthetic data')}</text>
 <text x="24" y="63" fill="#204b35" fontSize="23" fontWeight="bold">{tr(data.title)}</text>
 <text x="24" y="86" fill="#5e7164" fontSize="13">{source}</text>
 {data.metrics?data.metrics.map((m,i)=>{const x=24+(i%2)*365,y=header+Math.floor(i/2)*90;return <g key={m.label}><rect x={x} y={y} width="350" height="78" rx="6" fill="#f2f7f1" stroke="#d6e4d5"/><text x={x+13} y={y+24} fill="#536a59" fontSize="12">{tr(m.label)}</text><text x={x+13} y={y+54} fill="#204b35" fontSize="22" fontWeight="bold">{m.value}</text></g>}):special?<SpecialPlot data={data}/>:data.format==='table'?<g>
 <text x="24" y="107" fill="#617569" fontSize="12">{tr(data.categoryLabel??'Category')}</text><text x="350" y="107" fill="#617569" fontSize="12">{tr(data.unit)}</text>
 {data.rows.map((r,i)=><g key={i}><rect x="20" y={header+i*step} width="720" height={step-2} fill={i%2?'#fff':'#f2f7f1'}/><text x="30" y={header+i*step+22} fontSize="13" fill="#344b3c">{tr(r.label)}</text><text x="350" y={header+i*step+22} fontSize="13" fill="#344b3c">{fmt(r.value)}{r.secondary!==undefined?' / '+fmt(r.secondary):''}</text></g>)}
 {data.reference!==undefined&&<text x="24" y={chartEnd+30} fill="#8c5b32" fontSize="12">{tr(data.referenceLabel??'Demand')}: {fmt(data.reference)}</text>}
 </g>:<>
 <text x="24" y="107" fill="#617569" fontSize="11">{tr(data.categoryLabel??(data.kind==='capacity'||data.kind==='cost'||data.kind==='shortfall'?'Staffing option / doctors':'Category'))}</text>
 <text x={chartX} y="107" fill="#617569" fontSize="11">{tr(data.unit)}</text>
 {[0,.25,.5,.75,1].map(v=><g key={v}><line x1={chartX+chartW*v} x2={chartX+chartW*v} y1={header} y2={chartEnd} stroke="#e1e9df"/><text x={chartX+chartW*v} y={chartEnd+16} textAnchor="middle" fontSize="11" fill="#617569">{short(Math.round(max*v*100)/100)}</text></g>)}
 {data.rows.map((r,i)=>{const y=header+i*step;return <g key={r.label+'-'+i}><title>{tr(r.label)}: {fmt(r.value)} {tr(data.unit)}{r.secondary!==undefined?' / '+fmt(r.secondary):''}</title><text x="24" y={y+20} fill="#344b3c" fontSize="12">{tr(r.label)}</text><rect x={chartX} y={y+5} width={Math.max(0,r.value)/max*chartW} height={r.secondary===undefined||data.format==='stacked'?20:11} rx="2" fill="#367a4c"/>{r.secondary!==undefined&&<rect x={data.format==='stacked'?chartX+Math.max(0,r.value)/max*chartW:chartX} y={data.format==='stacked'?y+5:y+18} width={Math.max(0,r.secondary)/max*chartW} height={data.format==='stacked'?20:10} rx="2" fill="#c69946"/>}<text x={chartX+chartW+12} y={y+20} fontSize="11" fontWeight="bold" fill="#344b3c">{short(r.value)}{r.secondary!==undefined?' / '+short(r.secondary):''}</text></g>})}
 {data.reference!==undefined&&<><line x1={chartX+chartW*data.reference/max} x2={chartX+chartW*data.reference/max} y1={header} y2={chartEnd} stroke="#b36b32" strokeWidth="2" strokeDasharray="5 4"/><text x="24" y={chartEnd+36} fill="#8c5b32" fontSize="12">{tr(data.referenceLabel??'Demand')}: {fmt(data.reference)}</text></>}
 {data.secondaryLabel&&<g><rect x="24" y={chartEnd+25} width="12" height="12" rx="2" fill="#367a4c"/><text x="42" y={chartEnd+36} fill="#344b3c" fontSize="12">{tr(data.primaryLabel??'Value')}</text><rect x="260" y={chartEnd+25} width="12" height="12" rx="2" fill="#c69946"/><text x="278" y={chartEnd+36} fill="#896522" fontSize="12">{tr(data.secondaryLabel)}</text></g>}
 </>}
 <text x="24" y={height-12} fontSize="10" fill="#69776e">{tr('Academic simulation · Not a clinical decision')}</text>
 </svg></div>
 {error&&<p className="lab-error">{tr(error)}</p>}
 </section>;
}
