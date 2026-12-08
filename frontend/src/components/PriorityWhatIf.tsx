import {useEffect,useState} from 'react';
import {request} from '../lib/api';
import {tr} from '../lib/i18n';
import type {Input} from './PriorityPlanning';

type Summary={doctors:number;doctorSlots:number;urgentShortfall:number;routineShortfall:number;plannedShortfall:number;addedCostVnd:number;reserveFeasible:boolean;assignments:{name:string;doctors:number;urgentShortfall:number;routineShortfall:number}[]};
type WhatIf={original:Summary;fixed:Summary;replanned:Summary;demand:number;routineMinutes:number;urgentMinutes:number;availableDoctors:number};
type Score={coveredCases:number;worstShortfall:number;worstUrgentShortfall:number};
type Robustness={original:Summary;candidate:Summary;baselineScore:Score;candidateScore:Score;cases:{demandDelta:number;productivityDelta:number;baseline:Summary;candidate:Summary}[];sensitivity:{demandDelta:number;demand:number;fixed:Summary;replanned:Summary}[]};
const levels=[-20,-10,0,10,20];
const pct=(n:number)=>(n>0?'+':'')+n+'%';
const fmt=(n:number)=>n.toLocaleString('en-GB');
function SliderField({label,value,min,max,unit='',onChange}:{label:string;value:number;min:number;max:number;unit?:string;onChange:(n:number)=>void}){
 const show=(n:number)=>unit==='%'?pct(n):String(n);
 return <label className="vd-slider-field"><span className="vd-slider-heading"><span>{tr(label)}</span><strong>{show(value)}</strong></span><input type="range" min={min} max={max} step={1} value={value} disabled={min===max} onChange={e=>onChange(Number(e.target.value))}/><span className="vd-slider-bounds"><span>{show(min)}</span><span>{show(max)}</span></span></label>;
}
function StressMatrix({data,kind}:{data:Robustness;kind:'baseline'|'candidate'}){
 const score=kind==='baseline'?data.baselineScore:data.candidateScore;
 return <section className="vd-matrix-panel"><h3>{tr(kind==='baseline'?'Original plan':'Stress-tested plan')}</h3><p className="vd-simple-note">{score.coveredCases}/25 {tr('Covered cases')} · {tr('Worst shortfall')}: {score.worstShortfall}</p><div className="table-wrap"><table className="vd-stress-matrix"><thead><tr><th>{tr('Demand / Productivity')}</th>{levels.map(v=><th key={v}>{pct(v)}</th>)}</tr></thead><tbody>{levels.map(d=><tr key={d}><th scope="row">{pct(d)}</th>{levels.map(p=>{const c=data.cases.find(r=>r.demandDelta===d&&r.productivityDelta===p)?.[kind];return <td key={p} title={c?tr('Urgent unmet')+': '+c.urgentShortfall+' · '+tr('Routine unmet')+': '+c.routineShortfall+' · '+tr('Reserve coverage')+': '+tr(c.reserveFeasible?'Met':'Not met'):''} className={!c||!c.reserveFeasible||c.urgentShortfall?'vd-stress-critical':c.plannedShortfall?'vd-stress-warning':'vd-stress-ok'}>{c?.plannedShortfall??'—'}{c&&!c.reserveFeasible?' *':''}</td>})}</tr>)}</tbody></table></div></section>;
}
function Compare({rows}:{rows:[string,Summary][]}){return <div className="table-wrap"><table><thead><tr><th>{tr('Scenario')}</th><th>{tr('Doctors')}</th><th>{tr('Urgent unmet')}</th><th>{tr('Routine unmet')}</th><th>{tr('Extra cost (₫)')}</th><th>{tr('Reserve coverage')}</th></tr></thead><tbody>{rows.map(([name,r])=><tr key={name}><td>{tr(name)}</td><td>{r.doctors}</td><td>{r.urgentShortfall}</td><td>{r.routineShortfall}</td><td>{fmt(r.addedCostVnd)}</td><td>{tr(r.reserveFeasible?'Met':'Not met')}</td></tr>)}</tbody></table></div>}
export default function PriorityWhatIf({input}:{input:Input}){
 const [demand,setDemand]=useState(0),[productivity,setProductivity]=useState(0),[cost,setCost]=useState(0),[doctors,setDoctors]=useState(input.availableDoctors),[absence,setAbsence]=useState(0),[windowIndex,setWindowIndex]=useState(-1);
 const [whatIf,setWhatIf]=useState<WhatIf|null>(null),[robust,setRobust]=useState<Robustness|null>(null),[loading,setLoading]=useState(true),[robustBusy,setRobustBusy]=useState(false),[error,setError]=useState(''),[robustError,setRobustError]=useState(''),[retry,setRetry]=useState(0);
 const qualified=Math.max(input.reserveDoctors,Math.min(doctors,doctors-(input.availableDoctors-input.qualifiedDoctors)));
 const active=qualified-input.reserveDoctors;
 const selected=input.windows.filter((_,i)=>windowIndex===-1||i===windowIndex);
 const existing=selected.map(w=>Math.min(w.unavailableDoctors,active));
 const absenceMin=-Math.min(...existing),absenceMax=active-Math.max(...existing);
 const effectiveAbsence=Math.max(absenceMin,Math.min(absenceMax,absence));
 const identicalMatrices=robust?.cases.every(c=>c.baseline.urgentShortfall===c.candidate.urgentShortfall&&c.baseline.routineShortfall===c.candidate.routineShortfall&&c.baseline.reserveFeasible===c.candidate.reserveFeasible)??false;
 const previewDemand=input.windows.reduce((n,w,i)=>n+(windowIndex===-1||i===windowIndex?Math.round(w.routine*(1+demand/100))+Math.round(w.urgent*(1+demand/100)):w.routine+w.urgent),0);
 function change(setter:(n:number)=>void,n:number){setter(n);setLoading(true);setWhatIf(null);setError('');}
 function reset(){setDemand(0);setDoctors(input.availableDoctors);setProductivity(0);setCost(0);setAbsence(0);setWindowIndex(-1);setRetry(v=>v+1);setWhatIf(null);setLoading(true);setError('');}
 useEffect(()=>{
  let current=true;
  setLoading(true);setWhatIf(null);setError('');
  const timer=window.setTimeout(async()=>{
   try{const r=await request<WhatIf>('/public/priority-analysis','POST',{action:'what-if',input,demandDelta:demand,productivityDelta:productivity,costDelta:cost,availableDoctors:doctors,unavailableDelta:effectiveAbsence,windowIndex});if(current)setWhatIf(r);}
   catch(e){if(current)setError(e instanceof Error?e.message:'Analysis failed');}
   finally{if(current)setLoading(false);}
  },450);
  return ()=>{current=false;window.clearTimeout(timer);};
 },[input,demand,productivity,cost,doctors,effectiveAbsence,windowIndex,retry]);
 async function runRobustness(){
  setRobustBusy(true);setRobustError('');setRobust(null);
  try{setRobust(await request<Robustness>('/public/priority-analysis','POST',{action:'robustness',input}));}
  catch(e){setRobustError(e instanceof Error?e.message:'Analysis failed');}
  finally{setRobustBusy(false);}
 }
 return <section className="card panel vd-what-if">
  <div className="panel-head"><div><h2>{tr('What-if Analysis')}</h2><p className="muted">{tr('Test changes without modifying the original plan.')}</p></div></div>
  <div className="vd-slider-controls">
  {input.mode==='shift'&&<label className="field vd-field">{tr('Affected window')}<select value={windowIndex} onChange={e=>{setAbsence(0);change(setWindowIndex,Number(e.target.value));}}><option value={-1}>{tr('All windows')}</option>{['07:00–11:00','11:00–15:00','15:00–19:00'].map((w,i)=><option key={w} value={i}>{w}</option>)}</select></label>}
  <div className="vd-slider-grid">
   <SliderField label="Demand change (%)" value={demand} min={-50} max={100} unit="%" onChange={n=>change(setDemand,n)}/>
   <SliderField label="Total doctors available" value={doctors} min={input.reserveDoctors} max={100} onChange={n=>{setAbsence(0);change(setDoctors,n);}}/>
   <SliderField label="Productivity change (%)" value={productivity} min={-20} max={20} unit="%" onChange={n=>change(setProductivity,n)}/>
   <SliderField label="Staff cost change (%)" value={cost} min={-50} max={100} unit="%" onChange={n=>change(setCost,n)}/>
   {input.mode==='shift'&&<SliderField label="Additional unavailable doctors" value={effectiveAbsence} min={absenceMin} max={absenceMax} onChange={n=>change(setAbsence,n)}/>}
  </div>
  <div className="vd-live-preview"><div><span>{tr('Projected demand')}</span><strong>{fmt(previewDemand)}</strong></div><div><span>{tr('Outpatient pool')}</span><strong>{active}</strong></div><div><span>{tr('Reserve doctors')}</span><strong>{input.reserveDoctors}</strong></div></div>
  <p className="vd-simple-note">{tr('Demand and absence changes apply to the selected window; total doctors, productivity and cost apply to the whole plan. Productivity changes adjust minutes per visit conservatively. Reserve requirements stay unchanged.')}</p>
  <div className="vd-live-actions"><button className="secondary" type="button" onClick={reset}>{tr('Reset to baseline')}</button><span role="status" aria-live="polite">{tr(loading?'Updating model results…':whatIf?'Results updated':'')}</span>{error&&<button type="button" className="secondary" onClick={()=>setRetry(v=>v+1)}>{tr('Retry')}</button>}</div>
  <p className="vd-simple-note">{tr('Drag a slider. The preview updates immediately; the backend recalculates the recommendation after you stop moving it.')}</p>
  </div>
  {whatIf&&<div className="vd-what-if-result" aria-live="polite"><p>{tr('Total visits')}: <b>{fmt(whatIf.demand)}</b> · {tr('Routine minutes / visit')}: {whatIf.routineMinutes} · {tr('Urgent minutes / visit')}: {whatIf.urgentMinutes}</p><Compare rows={[[ 'Original plan',whatIf.original],['Keep original allocation',whatIf.fixed],['Reoptimized plan',whatIf.replanned]]}/>{input.mode==='shift'&&<div className="table-wrap"><table><thead><tr><th>{tr('Affected window')}</th><th>{tr('Original doctors')}</th><th>{tr('Replanned doctors')}</th><th>{tr('Urgent unmet')}</th><th>{tr('Routine unmet')}</th></tr></thead><tbody>{whatIf.replanned.assignments.map((a,i)=><tr key={a.name}><td>{a.name}</td><td>{whatIf.original.assignments[i].doctors}</td><td>{a.doctors}</td><td>{a.urgentShortfall}</td><td>{a.routineShortfall}</td></tr>)}</tbody></table></div>}</div>}
  <details className="vd-detail vd-robust"><summary>{tr('Sensitivity & Decision Robustness')}</summary>
   <p className="vd-simple-note">{tr('Stress tests use the original plan, independently of the sliders. Evaluate five demand levels and 25 demand/productivity combinations. Cases are hypothetical, not probabilities.')}</p>
   <button type="button" className="secondary" disabled={robustBusy} onClick={()=>void runRobustness()}>{tr(robustBusy?'Calculating…':'Run sensitivity and 5×5 stress test')}</button>
   {robust&&<div className="vd-what-if-result" aria-live="polite"><h3>{tr('Demand sensitivity')}</h3><div className="table-wrap"><table><thead><tr><th>{tr('Demand change')}</th><th>{tr('Demand')}</th><th>{tr('Fixed unmet')}</th><th>{tr('Replanned doctors')}</th><th>{tr('Replanned unmet')}</th><th>{tr('Extra cost (₫)')}</th></tr></thead><tbody>{robust.sensitivity.map(r=><tr key={r.demandDelta}><td>{pct(r.demandDelta)}</td><td>{r.demand}</td><td>{r.fixed.plannedShortfall}</td><td>{r.replanned.doctors}</td><td>{r.replanned.plannedShortfall}</td><td>{fmt(r.replanned.addedCostVnd)}</td></tr>)}</tbody></table></div>
    <h3>{tr('Decision robustness · 25 cases')}</h3><div className="table-wrap"><table><thead><tr><th>{tr('Scenario')}</th><th>{tr('Doctors')}</th><th>{tr('Staff hours')}</th><th>{tr('Covered cases')}</th><th>{tr('Worst shortfall')}</th><th>{tr('Worst urgent shortfall')}</th><th>{tr('Extra cost (₫)')}</th></tr></thead><tbody>{([['Original plan',robust.original,robust.baselineScore],['Stress-tested plan',robust.candidate,robust.candidateScore]] as [string,Summary,Score][]).map(([label,r,score])=><tr key={label}><td>{tr(label)}</td><td>{r.doctors}</td><td>{r.doctorSlots*(input.mode==='daily'?8:4)}</td><td>{score.coveredCases}/25</td><td>{score.worstShortfall}</td><td>{score.worstUrgentShortfall}</td><td>{fmt(r.addedCostVnd)}</td></tr>)}</tbody></table></div>
    <p className="vd-simple-note">{tr('The stress-tested plan is calculated for demand +20% and productivity −20%, then both plans are held fixed across all 25 scenarios. Compare coverage, staffing hours and worst shortage before choosing.')}</p>
    <div className="vd-matrix-comparison"><StressMatrix data={robust} kind="baseline"/>{!identicalMatrices&&<StressMatrix data={robust} kind="candidate"/>}</div>{identicalMatrices&&<p className="vd-simple-note">{tr('Both plans have identical shortage and reserve results in all 25 scenarios, so only one matrix is shown. Compare the staffing hours and costs above.')}</p>}
    <p className="vd-matrix-insight">{robust.candidateScore.coveredCases>robust.baselineScore.coveredCases?tr('The stress-tested plan covers more scenarios. Check its staffing hours and cost before choosing.'):robust.candidateScore.worstUrgentShortfall<robust.baselineScore.worstUrgentShortfall||robust.candidateScore.worstShortfall<robust.baselineScore.worstShortfall?tr('The stress-tested plan reduces a worst-case shortage measure but does not cover more scenarios.'):tr('No improvement in covered scenarios or worst shortage is demonstrated. Review remaining shortages and reserve coverage before choosing.')}</p>
    <p className="vd-simple-note">{tr('Cells show total unmet visits. Green: all demand and reserves covered; amber: routine shortage; red: urgent shortage or reserve deficit. * indicates reserve deficit. The stress-tested plan is an alternative, not a guaranteed optimal robust plan.')}</p>
   </div>}
  </details>
  {error&&<p role="alert" className="lab-error">{tr(error)}</p>}{robustError&&<p role="alert" className="lab-error">{tr(robustError)}</p>}
 </section>;
}
