import {useState} from 'react';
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
function Field({label,value,min,max,onChange}:{label:string;value:number;min:number;max:number;onChange:(n:number)=>void}){return <label className="field vd-field">{tr(label)}<input type="number" required min={min} max={max} step={1} value={Number.isFinite(value)?value:''} onChange={e=>onChange(e.target.value===''?NaN:Number(e.target.value))}/></label>}
function Compare({rows}:{rows:[string,Summary][]}){return <div className="table-wrap"><table><thead><tr><th>{tr('Scenario')}</th><th>{tr('Doctors')}</th><th>{tr('Urgent unmet')}</th><th>{tr('Routine unmet')}</th><th>{tr('Extra cost (₫)')}</th><th>{tr('Reserve coverage')}</th></tr></thead><tbody>{rows.map(([name,r])=><tr key={name}><td>{tr(name)}</td><td>{r.doctors}</td><td>{r.urgentShortfall}</td><td>{r.routineShortfall}</td><td>{fmt(r.addedCostVnd)}</td><td>{tr(r.reserveFeasible?'Met':'Not met')}</td></tr>)}</tbody></table></div>}
export default function PriorityWhatIf({input}:{input:Input}){
 const [demand,setDemand]=useState(0),[productivity,setProductivity]=useState(0),[cost,setCost]=useState(0),[doctors,setDoctors]=useState(input.availableDoctors),[absence,setAbsence]=useState(0),[windowIndex,setWindowIndex]=useState(-1);
 const [whatIf,setWhatIf]=useState<WhatIf|null>(null),[robust,setRobust]=useState<Robustness|null>(null),[matrix,setMatrix]=useState<'baseline'|'candidate'>('baseline'),[busy,setBusy]=useState<'what-if'|'robustness'|null>(null),[error,setError]=useState('');
 function change(setter:(n:number)=>void,n:number){setter(n);setWhatIf(null);setError('');}
 async function run(action:'what-if'|'robustness'){
  setBusy(action);setError('');
  try{
   if(action==='what-if'){setWhatIf(null);setWhatIf(await request<WhatIf>('/public/priority-analysis','POST',{action,input,demandDelta:demand,productivityDelta:productivity,costDelta:cost,availableDoctors:doctors,unavailableDelta:absence,windowIndex}));}
   else {setRobust(null);setRobust(await request<Robustness>('/public/priority-analysis','POST',{action,input}));}
  }catch(e){setError(e instanceof Error?e.message:'Analysis failed');}finally{setBusy(null);}
 }
 return <section className="card panel vd-what-if">
  <div className="panel-head"><div><h2>{tr('What-if Analysis')}</h2><p className="muted">{tr('Test changes without modifying the original plan.')}</p></div></div>
  <form onSubmit={e=>{e.preventDefault();void run('what-if');}}><fieldset disabled={!!busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
  {input.mode==='shift'&&<label className="field vd-field">{tr('Affected window')}<select value={windowIndex} onChange={e=>change(setWindowIndex,Number(e.target.value))}><option value={-1}>{tr('All windows')}</option>{['07:00–11:00','11:00–15:00','15:00–19:00'].map((w,i)=><option key={w} value={i}>{w}</option>)}</select></label>}
  <div className="vd-fields">
   <Field label="Demand change (%)" value={demand} min={-50} max={100} onChange={n=>change(setDemand,n)}/>
   <Field label="Total doctors available" value={doctors} min={input.reserveDoctors} max={100} onChange={n=>change(setDoctors,n)}/>
   <Field label="Productivity change (%)" value={productivity} min={-20} max={20} onChange={n=>change(setProductivity,n)}/>
   <Field label="Staff cost change (%)" value={cost} min={-50} max={100} onChange={n=>change(setCost,n)}/>
   {input.mode==='shift'&&<Field label="Additional unavailable doctors" value={absence} min={-100} max={100} onChange={n=>change(setAbsence,n)}/>}
  </div>
  <p className="vd-simple-note">{tr('Demand and absence changes apply to the selected window; total doctors, productivity and cost apply to the whole plan. Productivity changes adjust minutes per visit conservatively. Reserve requirements stay unchanged.')}</p>
  <button className="primary" type="submit">{tr(busy==='what-if'?'Calculating…':'Run what-if analysis')}</button>
  </fieldset></form>
  {whatIf&&<div className="vd-what-if-result" aria-live="polite"><p>{tr('Total visits')}: <b>{fmt(whatIf.demand)}</b> · {tr('Routine minutes / visit')}: {whatIf.routineMinutes} · {tr('Urgent minutes / visit')}: {whatIf.urgentMinutes}</p><Compare rows={[[ 'Original plan',whatIf.original],['Keep original allocation',whatIf.fixed],['Reoptimized plan',whatIf.replanned]]}/>{input.mode==='shift'&&<div className="table-wrap"><table><thead><tr><th>{tr('Affected window')}</th><th>{tr('Original doctors')}</th><th>{tr('Replanned doctors')}</th><th>{tr('Urgent unmet')}</th><th>{tr('Routine unmet')}</th></tr></thead><tbody>{whatIf.replanned.assignments.map((a,i)=><tr key={a.name}><td>{a.name}</td><td>{whatIf.original.assignments[i].doctors}</td><td>{a.doctors}</td><td>{a.urgentShortfall}</td><td>{a.routineShortfall}</td></tr>)}</tbody></table></div>}</div>}
  <details className="vd-detail vd-robust"><summary>{tr('Sensitivity & Decision Robustness')}</summary>
   <p className="vd-simple-note">{tr('Evaluate five demand levels and 25 demand/productivity combinations. Compare the original fixed roster with a candidate optimized for +20% demand and −20% productivity. Cases are hypothetical, not probabilities.')}</p>
   <button type="button" className="secondary" disabled={!!busy} onClick={()=>void run('robustness')}>{tr(busy==='robustness'?'Calculating…':'Run sensitivity and 5×5 stress test')}</button>
   {robust&&<div className="vd-what-if-result" aria-live="polite"><h3>{tr('Demand sensitivity')}</h3><div className="table-wrap"><table><thead><tr><th>{tr('Demand change')}</th><th>{tr('Demand')}</th><th>{tr('Fixed unmet')}</th><th>{tr('Replanned doctors')}</th><th>{tr('Replanned unmet')}</th><th>{tr('Extra cost (₫)')}</th></tr></thead><tbody>{robust.sensitivity.map(r=><tr key={r.demandDelta}><td>{pct(r.demandDelta)}</td><td>{r.demand}</td><td>{r.fixed.plannedShortfall}</td><td>{r.replanned.doctors}</td><td>{r.replanned.plannedShortfall}</td><td>{fmt(r.replanned.addedCostVnd)}</td></tr>)}</tbody></table></div>
    <h3>{tr('Decision robustness · 25 cases')}</h3><div className="table-wrap"><table><thead><tr><th>{tr('Scenario')}</th><th>{tr('Doctors')}</th><th>{tr('Covered cases')}</th><th>{tr('Worst shortfall')}</th><th>{tr('Worst urgent shortfall')}</th><th>{tr('Extra cost (₫)')}</th></tr></thead><tbody>{([['Original plan',robust.original,robust.baselineScore],['Adverse-case candidate',robust.candidate,robust.candidateScore]] as [string,Summary,Score][]).map(([label,r,score])=><tr key={label}><td>{tr(label)}</td><td>{r.doctors}</td><td>{score.coveredCases}/25</td><td>{score.worstShortfall}</td><td>{score.worstUrgentShortfall}</td><td>{fmt(r.addedCostVnd)}</td></tr>)}</tbody></table></div>
    <label className="field vd-field">{tr('Roster shown in matrix')}<select value={matrix} onChange={e=>setMatrix(e.target.value as 'baseline'|'candidate')}><option value="baseline">{tr('Original plan')}</option><option value="candidate">{tr('Adverse-case candidate')}</option></select></label>
    <div className="table-wrap"><table className="vd-stress-matrix"><thead><tr><th>{tr('Demand / Productivity')}</th>{levels.map(v=><th key={v}>{pct(v)}</th>)}</tr></thead><tbody>{levels.map(d=><tr key={d}><th scope="row">{pct(d)}</th>{levels.map(p=>{const c=robust.cases.find(r=>r.demandDelta===d&&r.productivityDelta===p)?.[matrix];return <td key={p} className={!c||!c.reserveFeasible||c.urgentShortfall?'vd-stress-critical':c.plannedShortfall?'vd-stress-warning':'vd-stress-ok'}>{c?.plannedShortfall??'—'}{c&&!c.reserveFeasible?' *':''}</td>})}</tr>)}</tbody></table></div>
    <p className="vd-simple-note">{tr('Cells show total unmet visits. Green: all demand and reserves covered; amber: routine shortage; red: urgent shortage or reserve deficit. * indicates reserve deficit. Candidate is a stress-tested alternative, not a guaranteed optimal robust plan.')}</p>
   </div>}
  </details>
  {error&&<p role="alert" className="lab-error">{tr(error)}</p>}
 </section>;
}
