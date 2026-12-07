import {useState} from 'react';
import {request} from '../lib/api';
import {AlertTriangle,ArrowRight,Calculator,ShieldCheck} from 'lucide-react';
type WindowInput={routine:number;urgent:number;visitsPerDoctor:number;maxDoctors:number};
type Input={specialty:string;mode:'daily'|'shift';availableDoctors:number;qualifiedDoctors:number;reserveDoctors:number;currentDoctors:number;rooms:number;utilization:number;urgentMultiplier:number;extraDoctorCost:number;windows:WindowInput[]};
type Allocation={name:string;doctors:number;doctorIds:string[];routine:number;urgent:number;urgentServed:number;routineServed:number;urgentShortfall:number;routineShortfall:number;capacity:number;workload:number};
type Plan={assignments:Allocation[];doctors:number;urgentShortfall:number;routineShortfall:number;plannedShortfall:number;addedCostVnd:number;capacity:number;workload:number};
type Result={inputs:Input;recommended:Plan;stress:{label:string;doctors:number;urgentShortfall:number;routineShortfall:number;addedCostVnd:number}[];warnings:string[];reserveDeficitOnAbsence:number};
const fmt=(n:number)=>n.toLocaleString('en-GB',{maximumFractionDigits:1});
const initial:Input={specialty:'General Surgery',mode:'daily',availableDoctors:10,qualifiedDoctors:10,reserveDoctors:1,currentDoctors:8,rooms:10,utilization:90,urgentMultiplier:1.5,extraDoctorCost:900000,windows:[{routine:230,urgent:30,visitsPerDoctor:30,maxDoctors:100}]};
function NumberField({label,value,onChange,min=0,max=100,step=1}:{label:string;value:number;onChange:(n:number)=>void;min?:number;max?:number;step?:number}){return <label className="field vd-field">{label}<input type="number" required min={min} max={max} step={step} value={Number.isFinite(value)?value:''} onChange={e=>onChange(e.target.value===''?NaN:Number(e.target.value))}/></label>}
export default function PriorityPlanning({token,onSaved,forecast,initialMode='daily'}:{token:string;onSaved:()=>void;forecast?:number;initialMode?:Input['mode']}){
 const [input,setInput]=useState<Input>(()=>initialMode==='daily'?initial:{...initial,mode:'shift',windows:[{routine:80,urgent:10,visitsPerDoctor:12,maxDoctors:100},{routine:80,urgent:10,visitsPerDoctor:12,maxDoctors:100},{routine:70,urgent:10,visitsPerDoctor:12,maxDoctors:100}]}),[advanced,setAdvanced]=useState(false),[result,setResult]=useState<Result|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 const [status,setStatus]=useState('');
 const patch=(p:Partial<Input>)=>{setInput(s=>({...s,...p}));setResult(null);setError('');setStatus('');};
 const windowPatch=(i:number,p:Partial<WindowInput>)=>{patch({windows:input.windows.map((w,j)=>i===j?{...w,...p}:w)});};
 const changeMode=(mode:Input['mode'])=>{if(mode===input.mode)return;const r=input.windows.reduce((n,w)=>n+w.routine,0),u=input.windows.reduce((n,w)=>n+w.urgent,0);const split=(n:number,i:number)=>Math.floor(n/3)+(i<n%3?1:0);patch({mode,windows:mode==='daily'?[{routine:r,urgent:u,visitsPerDoctor:30,maxDoctors:100}]:Array.from({length:3},(_,i)=>({routine:split(r,i),urgent:split(u,i),visitsPerDoctor:12,maxDoctors:100}))});};
 async function calculate(){setBusy(true);setError('');setResult(null);try{setResult(await request<Result>('/public/priority-plan','POST',input));}catch(e){setError(e instanceof Error?e.message:'Calculation failed');}finally{setBusy(false);}}
 async function save(){if(!result||!token)return;setBusy(true);setError('');try{await request('/studies','POST',{kind:'PRIORITY',name:result.inputs.specialty+' · '+result.inputs.mode+' resource plan',input:result.inputs},token);setStatus('Saved for review');onSaved();}catch(e){setError(e instanceof Error?e.message:'Unable to save');}finally{setBusy(false);}}
 const p=result?.recommended;
 return <div className="vd-planner">
  <section className="vd-intro"><div><span className="vd-kicker">OUTPATIENT OPERATIONS</span><h2>Plan resources with confidence</h2><p>Compare routine and priority demand with available clinical resources.</p></div><ShieldCheck size={34}/></section>
  <div className="vd-layout">
   <form className="card panel vd-input" onSubmit={e=>{e.preventDefault();void calculate();}}>
    <fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}><h2>Planning assumptions</h2><div className="vd-switch"><button type="button" className={input.mode==='daily'?'selected':''} onClick={()=>changeMode('daily')}>Daily plan</button><button type="button" className={input.mode==='shift'?'selected':''} onClick={()=>changeMode('shift')}>Shift plan</button></div>
    <label className="field vd-field">Specialty<select value={input.specialty} onChange={e=>patch({specialty:e.target.value})}>{['General Surgery','Orthopedics','Neurosurgery'].map(s=><option key={s}>{s}</option>)}</select></label>
    {input.mode==='daily'&&forecast!==undefined&&<button className="secondary" type="button" onClick={()=>windowPatch(0,{routine:Math.max(0,forecast-Math.min(forecast,input.windows[0].urgent)),urgent:Math.min(forecast,input.windows[0].urgent)})}>Use forecast ({fmt(forecast)} total visits)</button>}
    {input.windows.map((w,i)=><section className="vd-window" key={i}><h3>{input.mode==='daily'?'Daily demand':['07:00–11:00','11:00–15:00','15:00–19:00'][i]}</h3><div className="vd-fields"><NumberField label="Routine visits" value={w.routine} max={100000} onChange={n=>windowPatch(i,{routine:n})}/><NumberField label="Urgent outpatient visits" value={w.urgent} max={100000} onChange={n=>windowPatch(i,{urgent:n})}/><NumberField label={input.mode==='daily'?'Visits / doctor / day':'Visits / doctor / window'} value={w.visitsPerDoctor} min={1} max={200} onChange={n=>windowPatch(i,{visitsPerDoctor:n})}/>{input.mode==='shift'&&<NumberField label="Window doctor limit" value={w.maxDoctors} onChange={n=>windowPatch(i,{maxDoctors:n})}/>}</div></section>)}
    <div className="vd-fields"><NumberField label="Available doctors" value={input.availableDoctors} onChange={n=>patch({availableDoctors:n,qualifiedDoctors:Math.min(n,input.qualifiedDoctors),reserveDoctors:Math.min(n,input.reserveDoctors)})}/><NumberField label="Clinic rooms" value={input.rooms} onChange={n=>patch({rooms:n})}/><NumberField label="Qualified doctors" value={input.qualifiedDoctors} max={input.availableDoctors} onChange={n=>patch({qualifiedDoctors:n,reserveDoctors:Math.min(n,input.reserveDoctors)})}/><NumberField label="Reserve doctors" value={input.reserveDoctors} max={input.qualifiedDoctors} onChange={n=>patch({reserveDoctors:n})}/></div>
    <button type="button" className="vd-advanced" onClick={()=>setAdvanced(a=>!a)} aria-expanded={advanced}>{advanced?'Hide':'Show'} advanced settings</button>
    {advanced&&<div className="vd-fields"><NumberField label="Reference staffing" value={input.currentDoctors} onChange={n=>patch({currentDoctors:n})}/><NumberField label="Target utilization (%)" value={input.utilization} min={50} onChange={n=>patch({utilization:n})}/><NumberField label="Urgent workload factor" value={input.urgentMultiplier} min={1} max={3} step={0.1} onChange={n=>patch({urgentMultiplier:n})}/><NumberField label="Cost / extra doctor (VND)" value={input.extraDoctorCost} max={100000000} onChange={n=>patch({extraDoctorCost:n})}/></div>}
    <p className="vd-assumptions">Utilization {input.utilization}% · Urgent workload ×{input.urgentMultiplier} · Reference {input.currentDoctors} doctors · Extra doctor {fmt(input.extraDoctorCost)} ₫</p>
    <button className="primary full" disabled={busy} type="submit"><Calculator size={17}/>{busy?'Calculating…':'Calculate allocation'}<ArrowRight size={16}/></button></fieldset>
    {error&&<p className="lab-error" role="alert">{error}</p>}
   </form>
   <section className="card panel vd-results"><h2>Recommended allocation</h2>
    {!p?<div className="vd-empty"><Calculator size={40}/><p>Enter planning assumptions and calculate an allocation.</p></div>:<>
     <div className={'vd-state '+(p.urgentShortfall?'critical':p.routineShortfall?'warning':'okay')}>{p.urgentShortfall?<AlertTriangle size={21}/>:<ShieldCheck size={21}/>}<strong>{p.urgentShortfall?'Priority shortage — escalate for review':p.routineShortfall?'Routine capacity shortage':'All simulated demand covered'}</strong></div>
     <div className="vd-metrics">{[['Assigned doctors',p.doctors],['Urgent visits unmet',p.urgentShortfall],['Routine visits unmet',p.routineShortfall],['Additional cost',fmt(p.addedCostVnd)+' ₫']].map(([k,v])=><div key={k}><span>{k}</span><strong>{v}</strong></div>)}</div>
     <h3>Workload coverage</h3><div className="vd-bar"><span style={{width:Math.min(100,100*(p.workload?Math.max(0,p.workload-p.routineShortfall-p.urgentShortfall*input.urgentMultiplier)/p.workload:1))+'%'}}/></div><p className="muted">Workload demand {fmt(p.workload)} units · Planned capacity {fmt(p.capacity)} units</p>
     <div className="table-wrap"><table><thead><tr><th>Window</th><th>Doctors</th><th>Urgent served</th><th>Routine served</th></tr></thead><tbody>{p.assignments.map(a=><tr key={a.name}><td>{a.name}</td><td>{a.doctors}</td><td>{a.urgentServed}/{a.urgent}</td><td>{a.routineServed}/{a.routine}</td></tr>)}</tbody></table></div>
     <details className="vd-detail"><summary>Simulated staff assignment</summary>{p.assignments.map(a=><p key={a.name}><strong>{a.name}:</strong> {a.doctorIds.join(', ')||'None'}</p>)}<p>Reserved staff: {input.reserveDoctors}. Each synthetic doctor is assigned at most once.</p></details>
     <h3>Surge analysis</h3><div className="table-wrap"><table><thead><tr><th>Scenario</th><th>Doctors</th><th>Urgent unmet</th><th>Routine unmet</th></tr></thead><tbody>{result?.stress.map(r=><tr key={r.label}><td>{r.label}</td><td>{r.doctors}</td><td>{r.urgentShortfall}</td><td>{r.routineShortfall}</td></tr>)}</tbody></table></div>
     {(result?.reserveDeficitOnAbsence??0)>0&&<p className="lab-error">Reserve deficit under staff absence: {result?.reserveDeficitOnAbsence}</p>}
     {result?.warnings.map(w=><p className="vd-warning" key={w}>{w}</p>)}
     {token&&<button className="primary" disabled={busy} type="button" onClick={()=>void save()}>Save for manager review <ArrowRight size={15}/></button>}
     {status&&<p role="status">{status}</p>}
    </>}
   </section>
  </div>
  <p className="vd-boundary"><ShieldCheck size={15}/> Synthetic aggregate data only. Urgency must be confirmed by clinical staff; emergency care is outside this prototype.</p>
 </div>;
}
