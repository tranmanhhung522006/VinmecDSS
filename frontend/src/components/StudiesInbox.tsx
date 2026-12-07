import {useEffect,useState} from 'react';
import {CheckCircle2,ClipboardCheck,RefreshCw,ShieldAlert,XCircle} from 'lucide-react';
import {request} from '../lib/api';

type Recommendation={urgentShortfall?:number;routineShortfall?:number;doctors?:number;totalDoctorSlots?:number;planningShortfall?:number;plannedShortfall?:number;addedCostVnd?:number};
type Study={
  id:string;kind:'CAPACITY'|'SHIFT'|'PRIORITY';name:string;modelId:string;modelVersion:string;
  createdAt:string;author:{name:string;role:string};
  inputSnapshot?:{mode?:string;specialty?:string;targetDate?:string;routineMinutes?:number;urgentMinutes?:number;windows?:{routine:number;urgent:number}[]};
  outputSnapshot:{recommended?:Recommendation&{assignments?:{name:string;doctors:number;doctorIds?:string[];reserveIds?:string[];routineServed:number;urgentServed:number;routineShortfall:number;urgentShortfall:number}[]};approvalBlocked?:boolean;reserveFeasible?:boolean;reallocation?:{event:{remainingMinutes:number;windowIndex:number;reason:string};after:{doctors:number;urgentShortfall:number;routineShortfall:number;reserveIds:string[]};reserveDeficit:number;additionalCostEstimate:number}};
  review:{action:'APPROVED'|'REJECTED';rationale:string;createdAt:string;actor:{name:string}}|null;
};
const fmt=(n:number)=>new Intl.NumberFormat('en-GB').format(n);
export default function StudiesInbox({token,role,view='pending'}:{token:string;role:string;view?:'pending'|'history'}){
  const [records,setRecords]=useState<Study[]>([]);
  const [active,setActive]=useState<string|null>(null);
  const [rationale,setRationale]=useState('Reviewed model assumptions, capacity shortfall risk and additional cost.');
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  async function refresh(){
    setLoading(true);setError('');
    try{setRecords(await request<Study[]>('/studies','GET',undefined,token));}
    catch(e){setError(e instanceof Error?e.message:'Unable to load studies');}
    finally{setLoading(false);}
  }
  useEffect(()=>{void refresh();},[token]);
  async function review(study:Study,action:'APPROVED'|'REJECTED'){
    if(!['MANAGER','DEMO'].includes(role)||busy||study.review)return;
    if(rationale.trim().length<10){setError('Enter a rationale of at least 10 characters.');return;}
    setBusy(true);setError('');setNotice('');
    try{
      await request('/studies/'+encodeURIComponent(study.id)+'/review','POST',{action,rationale},token);
      setNotice('Decision saved and finalized.');setActive(null);await refresh();
    }catch(e){setError(e instanceof Error?e.message:'Unable to save decision');}
    finally{setBusy(false);}
  }
  const visible=records.filter(r=>view==='history'?Boolean(r.review):!r.review);
  return <div className="study-workspace">
    <section className="card panel">
      <div className="panel-head"><div><div className="micro">DECISION RECORDS</div><h2>{view==='pending'?'Plans awaiting review':'Completed decisions'}</h2><p className="muted">{view==='pending'?'Manager or Demo can approve or reject a plan once.':'Approved and rejected plans, including their recorded rationale.'}</p></div>
        <button type="button" className="secondary" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/> Refresh</button></div>
      {error&&<p role="alert" className="lab-error">{error}</p>}
      {notice&&<p className="study-notice" role="status">{notice}</p>}
      {loading?<p className="muted">Loading saved studies…</p>:visible.length===0?<div className="empty"><ClipboardCheck size={28}/><p>{view==='pending'?'No pending plans. Calculate and save a plan from Daily Planning or Shift Allocation.':'No completed decisions yet.'}</p></div>:
        <div className="study-list">{visible.map(study=>{
          const output=study.outputSnapshot?.recommended;
          const pending=!study.review;
          const revision=study.outputSnapshot?.reallocation;
          const blocked=study.kind==='PRIORITY'&&(study.outputSnapshot?.approvalBlocked??(output?.urgentShortfall!==0||study.outputSnapshot?.reserveFeasible===false||Boolean(revision&&(revision.after.urgentShortfall>0||revision.reserveDeficit>0))));
          return <article key={study.id} className="study-item">
            <div className="study-item-head"><div><div className="micro">{study.kind==='PRIORITY'?'PRIORITY PLANNING':study.kind==='CAPACITY'?'CAPACITY PLANNING':'SHIFT ALLOCATION'} · v{study.modelVersion}</div><h3>{study.name}</h3>
              <p className="muted">Created by {study.author.name} · {new Date(study.createdAt).toLocaleString('en-GB')}</p></div>
              <span className={'pill '+(pending?'neutral':study.review?.action==='APPROVED'?'good':'bad')}>{pending?'PENDING':study.review?.action==='APPROVED'?'APPROVED':'REJECTED'}</span>
            </div>
            <div className="study-summary"><span>Recommended allocation: <strong>{output?.doctors??output?.totalDoctorSlots??'—'} {study.kind==='SHIFT'?'doctor-slots':'doctors'}</strong></span>
              <span>Planned shortfall: <strong>{fmt(output?.planningShortfall??output?.plannedShortfall??0)} visits</strong></span>
              {study.kind==='PRIORITY'&&<span>Priority visits unmet: <strong>{fmt(output?.urgentShortfall??0)}</strong></span>}<span>Added cost: <strong>{fmt(output?.addedCostVnd??0)} ₫</strong></span></div>
            {output?.assignments?.length&&<details className="vd-detail"><summary>View plan details</summary><p>{study.inputSnapshot?.specialty??'Resource plan'} · {study.inputSnapshot?.targetDate??'Date not recorded'}{study.inputSnapshot?.routineMinutes?' · Routine '+study.inputSnapshot.routineMinutes+' min / visit · Urgent '+study.inputSnapshot.urgentMinutes+' min / visit':''}</p><div className="table-wrap"><table><thead><tr><th>Window</th><th>Active / reserve</th><th>Routine served / unmet</th><th>Urgent served / unmet</th></tr></thead><tbody>{output.assignments.map(a=><tr key={a.name}><td>{a.name}</td><td>{a.doctors} / {a.reserveIds?.length??'—'}</td><td>{a.routineServed??'—'} / {a.routineShortfall??'—'}</td><td>{a.urgentServed??'—'} / {a.urgentShortfall??'—'}</td></tr>)}</tbody></table></div></details>}
            {revision&&<div className="vd-review-event"><strong>Original plan above; remaining-window revision · {revision.event.remainingMinutes} min</strong><p>{revision.event.reason.replaceAll('_',' ')} · Window {revision.event.windowIndex+1} · {revision.after.doctors} active doctors · {revision.after.reserveIds.length} reserve on duty</p><p>Urgent unmet: {revision.after.urgentShortfall} · Routine unmet: {revision.after.routineShortfall} · Reserve deficit: {revision.reserveDeficit} · Extra staff-time estimate: {fmt(revision.additionalCostEstimate)} ₫</p></div>}{blocked&&!study.review&&<p className="vd-warning">Approval blocked: unresolved urgent outpatient shortage or reserve deficit. Reject or revise the plan.</p>}{study.review?<p className="study-review-note">{study.review.action==='APPROVED'?<CheckCircle2 size={15}/>:<XCircle size={15}/>} {study.review.actor.name} · {new Date(study.review.createdAt).toLocaleString('en-GB')}: {study.review.rationale}</p>:
              ['MANAGER','DEMO'].includes(role)?<div className="study-review-form">
                {active===study.id?<><label className="field">Decision rationale<textarea rows={2} maxLength={500} minLength={10} value={rationale} onChange={e=>setRationale(e.target.value)}/></label>
                  <div className="button-row"><button type="button" className="secondary danger" disabled={busy} onClick={()=>void review(study,'REJECTED')}>Reject</button>
                    <button type="button" className="primary" disabled={busy||blocked} onClick={()=>void review(study,'APPROVED')}>Approve</button>
                    <button type="button" className="secondary" onClick={()=>setActive(null)}>Cancel</button></div></>:
                  <button type="button" className="secondary" onClick={()=>setActive(study.id)}>Review & decide</button>}
              </div>:<p className="lab-caption">Awaiting manager review.</p>}
          </article>;
        })}</div>}
    </section>
    <section className="card panel lab-limitations"><div className="micro">SCOPE</div><p><ShieldAlert size={15}/> Approval records a simulated decision only; it does not schedule staff or execute hospital operations.</p></section>
  </div>;
}
