import {useState,type FormEvent} from 'react';
import {ArrowRight,Download,ShieldAlert,SlidersHorizontal,Users} from 'lucide-react';
import {request} from '../lib/api';
import {downloadCsv} from '../utils/csv';

type WindowInput={name:string;demand:number;maxDoctors:number;rooms:number;visitsPerDoctor:number};
type AllocationInput={shifts:[WindowInput,WindowInput,WindowInput];doctorSlotBudget:number;currentDoctorSlots:number;costPerAdditionalSlotVnd:number;targetUtilizationPercent:number};
type Assignment={name:string;demand:number;doctors:number;plannedCapacity:number;physicalCapacity:number;plannedShortfall:number;physicalShortfall:number;unusedPlanningCapacity:number};
type Plan={assignments:Assignment[];totalDoctorSlots:number;totalDemand:number;plannedCapacity:number;plannedShortfall:number;physicalShortfall:number;addedSlots:number;addedCostVnd:number;coversAllWindows:boolean};
type Result={inputs:AllocationInput;feasibleCombinationCount:number;recommended:Plan;baseline:Plan;alternatives:Plan[];warnings:string[];method:string;synthetic:true;persisted:false};
const fmt=(n:number)=>new Intl.NumberFormat('en-GB').format(n);
const vnd=(n:number)=>fmt(n)+' ₫';
const defaults:AllocationInput={
  shifts:[
    {name:'Morning',demand:150,maxDoctors:6,rooms:6,visitsPerDoctor:30},
    {name:'Afternoon',demand:90,maxDoctors:5,rooms:5,visitsPerDoctor:30},
    {name:'Evening',demand:30,maxDoctors:3,rooms:3,visitsPerDoctor:30}
  ],
  doctorSlotBudget:10,currentDoctorSlots:8,costPerAdditionalSlotVnd:300000,targetUtilizationPercent:100
};
export default function ShiftAllocationLab({token,onSaved}:{token:string;onSaved:()=>void}){
  const [inputs,setInputs]=useState<AllocationInput>(defaults);
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  const setGlobal=(key:Exclude<keyof AllocationInput,'shifts'>,value:number)=>{
    setInputs(s=>({...s,[key]:value}));setResult(null);setError('');
  };
  const setShift=(index:number,key:Exclude<keyof WindowInput,'name'>,value:number)=>{
    setInputs(s=>({...s,shifts:s.shifts.map((row,i)=>i===index?{...row,[key]:value}:row) as AllocationInput['shifts']}));setResult(null);setError('');
  };
  async function calculate(event:FormEvent){
    event.preventDefault();if(loading)return;setLoading(true);setError('');
    try{setResult(await request<Result>('/public/shift-allocation','POST',inputs));}
    catch(e){setResult(null);setError(e instanceof Error?e.message:'Unable to allocate resources');}
    finally{setLoading(false);}
  }
  async function saveStudy(){
    if(!result||!token||saving)return;
    setSaving(true);setError('');
    try{
      await request('/studies','POST',{kind:'SHIFT',name:'Three-shift allocation · '+result.recommended.totalDemand+' visits',input:inputs},token);
      onSaved();
    }catch(e){setError(e instanceof Error?e.message:'Unable to save study');}
    finally{setSaving(false);}
  }
  function exportResults(){
    if(!result)return;
    const header=['Plan','Window','Demand','Doctor-shifts','Physical capacity','Planning capacity','Planning shortfall','Added cost VND'];
    const rows=[['Baseline',result.baseline],['Recommended',result.recommended]] as const;
    downloadCsv('vinmec-shift-allocation.csv',[header,...rows.flatMap(([name,plan])=>plan.assignments.map(a=>[
      name,a.name,a.demand,a.doctors,a.physicalCapacity,a.plannedCapacity,a.plannedShortfall,plan.addedCostVnd]))]);
  }
  return <div className="lab-shell shift-lab">
    <header className="card lab-intro compact-model-header">
      <div className="lab-intro-title"><span className="lab-icon"><SlidersHorizontal size={21}/></span><div>
        <div className="micro">SHIFT ALLOCATION</div>
        <h2>Shift Allocation</h2>
        <p>Model: Bounded Integer Enumeration</p>
      </div></div>
      
    </header>
    <div className="lab-grid">
      <form className="card panel lab-form" onSubmit={calculate}>
        <div className="lab-section-title"><div><div className="micro">01 / CONSTRAINTS</div><h2>Total resources</h2></div>
          <button type="button" className="secondary" onClick={()=>{setInputs(defaults);setResult(null);setError('')}}>Reset</button></div>
        <div className="lab-fields shift-global-fields">
          <label className="field">Maximum doctor-slots<input type="number" required min="0" max="60" value={inputs.doctorSlotBudget} onChange={e=>setGlobal('doctorSlotBudget',Number(e.target.value))}/></label>
          <label className="field">Baseline doctor-slots<input type="number" required min="0" max="60" value={inputs.currentDoctorSlots} onChange={e=>setGlobal('currentDoctorSlots',Number(e.target.value))}/></label>
          <label className="field">Cost per additional doctor-slot (₫)<input type="number" required min="0" max="100000000" value={inputs.costPerAdditionalSlotVnd} onChange={e=>setGlobal('costPerAdditionalSlotVnd',Number(e.target.value))}/></label>
          <label className="field">Target utilization (%)<input type="number" required min="50" max="100" value={inputs.targetUtilizationPercent} onChange={e=>setGlobal('targetUtilizationPercent',Number(e.target.value))}/></label>
        </div>
        <div className="micro shift-section-label">02 / SHIFT INPUTS</div>
        <div className="shift-input-grid">{inputs.shifts.map((row,i)=><section key={row.name} className="shift-input-group">
          <div className="shift-card-number">SHIFT 0{i+1}</div><h3>{row.name}</h3>
          <div className="lab-fields">
            <label className="field">Demand (visits)<input type="number" required min="0" max="100000" value={row.demand} onChange={e=>setShift(i,'demand',Number(e.target.value))}/></label>
            <label className="field">Maximum doctors<input type="number" required min="0" max="20" value={row.maxDoctors} onChange={e=>setShift(i,'maxDoctors',Number(e.target.value))}/></label>
            <label className="field">Available rooms<input type="number" required min="0" max="20" value={row.rooms} onChange={e=>setShift(i,'rooms',Number(e.target.value))}/></label>
            <label className="field">Visits / doctor-slot<input type="number" required min="1" max="200" value={row.visitsPerDoctor} onChange={e=>setShift(i,'visitsPerDoctor',Number(e.target.value))}/></label>
          </div>
        </section>)}</div>
        <div className="shift-actions"><div className="lab-preview"><span>Total shift demand</span><strong>{fmt(inputs.shifts.reduce((sum,s)=>sum+s.demand,0))} <small>visits</small></strong></div>
        <button className="primary full" type="submit" disabled={loading}>{loading?'Optimizing…':'Optimize allocation'}<ArrowRight size={16}/></button></div>
        {error&&<p role="alert" className="lab-error">{error}</p>}
      </form>
      <div className="lab-results">
        {!result?<section className="card lab-empty"><Users size={34}/><h2>No allocation results</h2></section>:<>
          {token&&<div className="lab-study-action"><span>Unsaved simulation · Not approved</span><button className="primary" type="button" disabled={saving} onClick={()=>void saveStudy()}>{saving?'Saving…':'Save for review'}</button></div>}
          <section className="lab-metrics">
            <div className="card"><span><Users size={15}/> Recommended doctor-slots</span><strong>{result.recommended.totalDoctorSlots}</strong><small>Maximum budget {result.inputs.doctorSlotBudget} slots</small></div>
            <div className="card"><span>Total shortfall</span><strong className={result.recommended.plannedShortfall?'lab-alert-number':''}>{fmt(result.recommended.plannedShortfall)}</strong><small>Across three shifts</small></div>
            <div className="card"><span>Added cost</span><strong>{vnd(result.recommended.addedCostVnd)}</strong><small>Based on doctor-slots</small></div>
            <div className="card"><span>Options evaluated</span><strong>{fmt(result.feasibleCombinationCount)}</strong><small>All feasible allocations</small></div>
          </section>
          <section className="card panel lab-analysis">
            <div className="panel-head"><div><div className="micro">03 / RESULTS</div><h2>Recommended Shift Allocation</h2></div><button type="button" className="secondary" onClick={exportResults}><Download size={15}/> Export CSV</button></div>
            <div className="lab-table-scroll"><table><thead><tr><th>Shift</th><th>Demand</th><th>Doctor-slots</th><th>Planned capacity</th><th>Shortfall</th></tr></thead>
              <tbody>{result.recommended.assignments.map(a=><tr key={a.name}><td><strong>{a.name}</strong></td><td>{fmt(a.demand)}</td><td>{a.doctors}</td><td>{fmt(a.plannedCapacity)}</td><td className={a.plannedShortfall?'shift-alert':''}>{fmt(a.plannedShortfall)}</td></tr>)}</tbody></table></div>
            <p className="lab-caption">Bounded Integer Enumeration · Aggregate allocation only</p>
          </section>
          <section className="card panel lab-analysis">
            <div className="micro">04 / BASELINE COMPARISON</div><h2>Comparison with Baseline</h2>
            <div className="shift-comparison"><div><small>BASELINE ALLOCATION</small><strong>{result.baseline.totalDoctorSlots} doctor-slots</strong><span>Shortfall {fmt(result.baseline.plannedShortfall)} visits</span></div>
              <div><small>OPTIMAL ALLOCATION</small><strong>{result.recommended.totalDoctorSlots} doctor-slots</strong><span>Shortfall {fmt(result.recommended.plannedShortfall)} visits</span></div></div>
            <p className="lab-caption">Baseline: round-robin allocation of reference doctor-slots.</p>
          </section>
          {result.recommended.plannedShortfall>0&&<p role="status" className="lab-error">Shortfall {fmt(result.recommended.plannedShortfall)} visits across three shifts.</p>}<details className="card panel method"><summary>Model limitations</summary><div className="lab-limitations">{result.warnings.map(w=><p key={w}><ShieldAlert size={15}/>{w}</p>)}</div></details>
        </>}
      </div>
    </div>
  </div>;
}
