import {useEffect,useState,type FormEvent} from 'react';
import {Activity,ArrowRight,Download,RefreshCw,ShieldAlert,SlidersHorizontal,Target,TrendingUp,Users} from 'lucide-react';
import {Bar,BarChart,CartesianGrid,Legend,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {request} from '../lib/api';
import {downloadCsv} from '../utils/csv';

type Department={activeDoctors:number;availableDoctors:number;rooms:number;visitsPerDoctor:number;extraDoctorCost:number};
type Inputs={currentDoctors:number;baselineDemand:number;growthPercent:number;targetUtilizationPercent:number;availableDoctors:number;rooms:number;visitsPerDoctor:number;extraDoctorCost:number};
type Option={doctors:number;physicalCapacity:number;planningCapacity:number;physicalShortfall:number;planningShortfall:number;sparePlanningCapacity:number;addedCostVnd:number;utilizationPercent:number;coversPlanningTarget:boolean;withinCurrentRoster:boolean;recommended:boolean};
type StressOption={doctors:number;coveredCases:number;coveragePercent:number;worstPlanningShortfall:number;meanPlanningShortfall:number;baselineShortfall:number;addedCostVnd:number};
type StressCase={demandDeltaPercent:number;productivityDeltaPercent:number;demand:number;visitsPerDoctor:number;baseShortfall:number;robustShortfall:number};
type Robustness={baseDoctors:number;robustDoctors:number;base:StressOption;robust:StressOption;cases:StressCase[];options:StressOption[];casesEvaluated:number;warnings:string[];method:string};
type Result={baselineDemand:number;growthPercent:number;inputs:Omit<Inputs,'baselineDemand'|'growthPercent'>&{demand:number};options:Option[];recommended:Option;current:Option|null;sensitivity:{deltaPercent:number;demand:number;doctors:number;planningShortfall:number;addedCostVnd:number}[];warnings:string[];searchSpace:number;method:string;robustness:Robustness;synthetic:true;persisted:false};
const fmt=(v:number)=>new Intl.NumberFormat('en-GB').format(v);
const currency=(v:number)=>fmt(v)+' ₫';
export default function CapacityPlanningLab({department,token,onSaved}:{department:Department|null;token:string;onSaved:()=>void}){
  const [form,setForm]=useState<Inputs>({baselineDemand:200,growthPercent:30,targetUtilizationPercent:100,currentDoctors:8,availableDoctors:10,rooms:10,visitsPerDoctor:30,extraDoctorCost:900000});
  const [dirty,setDirty]=useState(false);
  const [result,setResult]=useState<Result|null>(null);
  const [error,setError]=useState('');
  const [loading,setLoading]=useState(false);
  const [saving,setSaving]=useState(false);
  useEffect(()=>{if(department&&!dirty)setForm(previous=>({...previous,
    currentDoctors:department.activeDoctors,availableDoctors:department.availableDoctors,rooms:department.rooms,
    visitsPerDoctor:department.visitsPerDoctor,extraDoctorCost:department.extraDoctorCost}));
  },[department,dirty]);
  function field(key:keyof Inputs,value:number){
    setForm(previous=>({...previous,[key]:value}));
    setDirty(true);setResult(null);setError('');
  }
  async function evaluate(e?:FormEvent){
    e?.preventDefault();if(loading||saving)return;setLoading(true);setError('');
    try{const data=await request<Result>('/public/capacity-lab','POST',form);setResult(data);}
    catch(err){setResult(null);setError(err instanceof Error?err.message:'Simulation failed.');}
    finally{setLoading(false);}
  }
  function reset(){
    if(!department)return;
    setForm({baselineDemand:200,growthPercent:30,targetUtilizationPercent:100,
      currentDoctors:department.activeDoctors,availableDoctors:department.availableDoctors,rooms:department.rooms,
      visitsPerDoctor:department.visitsPerDoctor,extraDoctorCost:department.extraDoctorCost});
    setDirty(false);setResult(null);setError('');
  }
  async function saveStudy(){
    if(!result||!token||saving||loading)return;
    setSaving(true);setError('');
    try{
      await request('/studies','POST',{kind:'CAPACITY',name:'Capacity Planning · '+result.inputs.demand+' visits',input:{baselineDemand:result.baselineDemand,growthPercent:result.growthPercent,currentDoctors:result.inputs.currentDoctors,availableDoctors:result.inputs.availableDoctors,rooms:result.inputs.rooms,visitsPerDoctor:result.inputs.visitsPerDoctor,extraDoctorCost:result.inputs.extraDoctorCost,targetUtilizationPercent:result.inputs.targetUtilizationPercent}},token);
      onSaved();
    }catch(e){setError(e instanceof Error?e.message:'Unable to save study');}
    finally{setSaving(false);}
  }
  function exportCsv(){
    if(!result)return;
    const header=['Doctors','Physical capacity','Planning capacity','Planning shortfall','Physical shortfall','Added cost VND','Utilization %','Recommended'];
    const rows=result.options.map(o=>[o.doctors,o.physicalCapacity,o.planningCapacity,o.planningShortfall,o.physicalShortfall,o.addedCostVnd,o.utilizationPercent,o.recommended?'Yes':'No']);
    downloadCsv('vinmec-capacity-planning.csv',[header,...rows]);
    const robustHeader=['Demand variation %','Productivity variation %','Demand','Visits per doctor','Baseline doctors','Baseline shortfall','Robust doctors','Robust shortfall'];
    const robustRows=result.robustness.cases.map(c=>[c.demandDeltaPercent,c.productivityDeltaPercent,c.demand,c.visitsPerDoctor,result.robustness.baseDoctors,c.baseShortfall,result.robustness.robustDoctors,c.robustShortfall]);
    downloadCsv('vinmec-decision-stress-test.csv',[robustHeader,...robustRows]);
  }
  const projection=Math.round(form.baselineDemand*(1+form.growthPercent/100));
  return <div className="lab-shell capacity-workspace">
    <header className="card lab-intro compact-model-header"><div className="lab-intro-title"><span className="lab-icon"><SlidersHorizontal size={21}/></span><div><span className="micro">CAPACITY PLANNING</span><h2>Outpatient Resource Planning</h2><p>Model: Integer Enumeration</p></div></div></header>
    <div className="lab-grid">
      <form className="card panel lab-form" onSubmit={evaluate}>
        <div className="lab-section-title"><div><div className="micro">01 / INPUTS</div><h2>Planning assumptions</h2></div><button type="button" className="secondary lab-reset" onClick={reset} disabled={!department||loading||saving}><RefreshCw size={14}/> Reset</button></div>
        <fieldset disabled={loading||saving} style={{border:0,margin:0,padding:0,minWidth:0}}><div className="lab-fields planning-fields">
          <label className="field">Baseline demand (visits/day)<input type="number" min="0" max="100000" step="1" required value={form.baselineDemand} onChange={e=>field('baselineDemand',Number(e.target.value))}/></label>
          <label className="field">Demand change (%)<input type="number" min="-100" max="300" step="1" required value={form.growthPercent} onChange={e=>field('growthPercent',Number(e.target.value))}/></label>
          <label className="field">Current doctors<input type="number" min="1" max="40" step="1" required value={form.currentDoctors} onChange={e=>field('currentDoctors',Number(e.target.value))}/></label>
          <label className="field">Available doctors<input type="number" min="1" max="40" step="1" required value={form.availableDoctors} onChange={e=>field('availableDoctors',Number(e.target.value))}/></label>
          <label className="field">Available rooms<input type="number" min="1" max="40" step="1" required value={form.rooms} onChange={e=>field('rooms',Number(e.target.value))}/></label>
          <label className="field">Productivity (visits/doctor/day)<input type="number" min="1" max="200" step="1" required value={form.visitsPerDoctor} onChange={e=>field('visitsPerDoctor',Number(e.target.value))}/></label>
          <label className="field">Cost per additional doctor (₫)<input type="number" min="0" max="100000000" step="1" required value={form.extraDoctorCost} onChange={e=>field('extraDoctorCost',Number(e.target.value))}/></label>
        </div>
        <div className="planning-actions"><label className="field lab-range"><span>Target utilization limit <strong>{form.targetUtilizationPercent}%</strong></span><input aria-label="Target utilization" type="range" min="50" max="100" step="5" value={form.targetUtilizationPercent} onChange={e=>field('targetUtilizationPercent',Number(e.target.value))}/></label>
        <div className="lab-preview"><span>Projected demand</span><strong>{fmt(projection)} <small>visits/day</small></strong></div>
        <button type="submit" disabled={loading||saving||!department} className="primary full">{loading?'Calculating…':'Analyze options'}<ArrowRight size={16}/></button></div></fieldset>
        {error&&<p className="lab-error" role="alert">{error}</p>}
      </form>
      <section className="lab-results">
        {!result?<div className="card lab-empty"><Target size={36}/><h2>No allocation results</h2></div>:<>
          {token&&<div className="lab-study-action"><span>Unsaved simulation · Not approved</span><button className="primary" type="button" disabled={saving||loading} onClick={()=>void saveStudy()}>{saving?'Saving…':'Save for review'}</button></div>}
          <div className="lab-metrics">
            <div className="card"><span><Users size={15}/> Recommended doctors</span><strong>{result.recommended.doctors}</strong><small>Resource limit: {Math.min(result.inputs.availableDoctors,result.inputs.rooms)} doctors</small></div>
            <div className="card"><span><Activity size={15}/> Planned capacity</span><strong>{fmt(result.recommended.planningCapacity)}</strong><small>Estimated visits/day</small></div>
            <div className="card"><span><ShieldAlert size={15}/> Unmet demand</span><strong className={result.recommended.planningShortfall?'lab-alert-number':''}>{fmt(result.recommended.planningShortfall)}</strong><small>Visits above target capacity</small></div>
            <div className="card"><span><TrendingUp size={15}/> Additional cost</span><strong>{fmt(result.recommended.addedCostVnd)}</strong><small>VND/day · baseline: {result.inputs.currentDoctors} doctors</small></div>
          </div>
          <section className="card panel lab-analysis">
            <div className="panel-head"><div><div className="micro">02 / OPTIONS</div><h2>Capacity Allocation</h2><p className="muted">{result.searchSpace} feasible options · Integer Enumeration</p></div><button type="button" className="secondary" onClick={exportCsv}><Download size={15}/> CSV</button></div>
            <div className="lab-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={result.options} margin={{top:10,right:12,left:-16,bottom:0}}><CartesianGrid vertical={false} stroke="#e9edf0"/><XAxis dataKey="doctors" tick={{fontSize:11,fill:'#758796'}} axisLine={false} tickLine={false} label={{value:'Doctors',position:'insideBottom',offset:-2,fontSize:10}}/><YAxis tick={{fontSize:11,fill:'#758796'}} axisLine={false} tickLine={false}/><Tooltip formatter={v=>fmt(Number(v))+' visits'}/><Legend wrapperStyle={{fontSize:11,paddingTop:8}}/><Bar animationDuration={550} isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches} dataKey="physicalCapacity" name="Physical capacity" fill="#c0cbd3" radius={[3,3,0,0]}/><Bar animationDuration={550} isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches} dataKey="planningCapacity" name="Planned capacity" fill="#29748a" radius={[3,3,0,0]}/></BarChart></ResponsiveContainer></div>
            <div className="lab-table-scroll"><table><thead><tr><th>Doctors</th><th>Planned capacity</th><th>Shortfall</th><th>Added cost</th><th>Assessment</th></tr></thead><tbody>{result.options.map(o=><tr key={o.doctors} className={o.recommended?'lab-selected':''}><td><strong>{o.doctors}</strong></td><td>{fmt(o.planningCapacity)}</td><td>{fmt(o.planningShortfall)}</td><td>{currency(o.addedCostVnd)}</td><td>{o.recommended?<span className="lab-status">Recommended</span>:o.coversPlanningTarget?'Covered':'Shortfall'}</td></tr>)}</tbody></table></div>
            
          </section>
          <section className="card panel lab-analysis"><div className="micro">03 / SENSITIVITY ANALYSIS</div><h2>Demand sensitivity</h2><p className="muted">Sensitivity Analysis · 5 demand levels</p><div className="lab-table-scroll"><table><thead><tr><th>Change</th><th>Demand</th><th>Recommended doctors</th><th>Planned shortfall</th></tr></thead><tbody>{result.sensitivity.map(s=><tr key={s.deltaPercent}><td>{s.deltaPercent>0?'+':''}{s.deltaPercent}%</td><td>{fmt(s.demand)}</td><td>{s.doctors}</td><td>{fmt(s.planningShortfall)}</td></tr>)}</tbody></table></div></section>
          <section className="card panel lab-analysis lab-robustness">
            <div className="panel-head"><div><div className="micro">04 / DECISION ROBUSTNESS</div><h2>Decision Robustness</h2><p className="muted">Two-factor Stress Testing · ±20% · Not probabilities</p></div><span className="dss-tag blue">5 × 5 cases</span></div>
            <div className="lab-robust-grid">
              <div className="lab-robust-option"><small>BASE OPTION · COST OPTIMIZATION</small><strong>{result.robustness.base.doctors} doctors</strong><span>Coverage {result.robustness.base.coveredCases}/25 cases</span><span>Worst shortfall: <b>{fmt(result.robustness.base.worstPlanningShortfall)} visits</b></span><span>Added cost: <b>{currency(result.robustness.base.addedCostVnd)}</b></span></div>
              <div className="lab-robust-option lab-robust-conservative"><small>ROBUST OPTION · SHORTFALL REDUCTION</small><strong>{result.robustness.robust.doctors} doctors</strong><span>Coverage {result.robustness.robust.coveredCases}/25 cases</span><span>Worst shortfall: <b>{fmt(result.robustness.robust.worstPlanningShortfall)} visits</b></span><span>Added cost: <b>{currency(result.robustness.robust.addedCostVnd)}</b></span></div>
            </div>
            <p className="lab-caption">Additional cost difference: {currency(result.robustness.robust.addedCostVnd-result.robustness.base.addedCostVnd)}.</p>
            <h3 className="lab-subheading">Shortfall matrix with fixed staffing {result.robustness.baseDoctors} baseline doctors</h3>
            <div className="lab-table-scroll"><table className="lab-stress-matrix"><thead><tr><th>Demand / Productivity</th>{[-20,-10,0,10,20].map(p=><th key={p}>{p>0?'+':''}{p}%</th>)}</tr></thead><tbody>{[-20,-10,0,10,20].map(d=><tr key={d}><th scope="row">{d>0?'+':''}{d}%</th>{[-20,-10,0,10,20].map(p=>{const row=result.robustness.cases.find(c=>c.demandDeltaPercent===d&&c.productivityDeltaPercent===p);return <td key={p} className={row?.baseShortfall?'lab-stress-alert':'lab-stress-ok'} title={row?'Demand '+row.demand+' · productivity '+row.visitsPerDoctor+'/doctor':''}>{row?fmt(row.baseShortfall):'—'}</td>})}</tr>)}</tbody></table></div>
            <p className="lab-caption">Unit: unmet visits</p>
            <details className="method"><summary>Stress test limitations</summary><div className="lab-robust-notes">{result.robustness.warnings.map(w=><p key={w}><ShieldAlert size={14}/>{w}</p>)}</div></details>
          </section>
          {result.recommended.planningShortfall>0&&<p role="status" className="lab-error">Shortfall {fmt(result.recommended.planningShortfall)} visits above planned capacity.</p>}<details className="card panel method"><summary>Assumptions and limitations</summary><div className="lab-limitations">{result.warnings.map(w=><p key={w}><ShieldAlert size={15}/>{w}</p>)}</div></details>
        </>}
      </section>
    </div>
  </div>;
}
