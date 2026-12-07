import {tr} from '../lib/i18n';
import {useEffect,useState} from 'react';
import {CheckCircle2,ClipboardCheck,RefreshCw,ShieldAlert,XCircle} from 'lucide-react';
import {request} from '../lib/api';

type Recommendation={urgentShortfall?:number;routineShortfall?:number;doctors?:number;totalDoctorSlots?:number;planningShortfall?:number;plannedShortfall?:number;addedCostVnd?:number};
type Study={
  id:string;kind:'CAPACITY'|'SHIFT'|'PRIORITY';name:string;modelId:string;modelVersion:string;
  createdAt:string;author:{name:string;role:string};
  outputSnapshot:{recommended?:Recommendation;approvalBlocked?:boolean;reserveFeasible?:boolean;reallocation?:{event:{remainingMinutes:number;windowIndex:number;reason:string};after:{doctors:number;urgentShortfall:number;routineShortfall:number;reserveIds:string[]};reserveDeficit:number;additionalCostEstimate:number}};
  review:{action:'APPROVED'|'REJECTED';rationale:string;createdAt:string;actor:{name:string}}|null;
};
const fmt=(n:number)=>new Intl.NumberFormat('en-GB').format(n);
export default function StudiesInbox({token,role}:{token:string;role:string}){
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
  return <div className="study-workspace">
    <section className="card panel">
      <div className="panel-head"><div><div className="micro">{tr("DECISION RECORDS")}</div><h2>{tr("Analysis & Review")}</h2><p className="muted">{tr("Manager or Demo can approve or reject each study once.")}</p></div>
        <button type="button" className="secondary" onClick={()=>void refresh()} disabled={loading}><RefreshCw size={15}/> {tr("Refresh")}</button></div>
      {error&&<p role="alert" className="lab-error">{tr(error)}</p>}
      {notice&&<p className="study-notice" role="status">{tr(notice)}</p>}
      {loading?<p className="muted">{tr("Loading saved studies…")}</p>:records.length===0?<div className="empty"><ClipboardCheck size={28}/><p>{tr("No studies. Save an analysis from Capacity Planning or Shift Allocation.")}</p></div>:
        <div className="study-list">{records.map(study=>{
          const output=study.outputSnapshot?.recommended;
          const pending=!study.review;
          const revision=study.outputSnapshot?.reallocation;
          const blocked=study.kind==='PRIORITY'&&(study.outputSnapshot?.approvalBlocked??(output?.urgentShortfall!==0||study.outputSnapshot?.reserveFeasible===false||Boolean(revision&&(revision.after.urgentShortfall>0||revision.reserveDeficit>0))));
          return <article key={study.id} className="study-item">
            <div className="study-item-head"><div><div className="micro">{study.kind==='PRIORITY'?tr("PRIORITY PLANNING"):study.kind==='CAPACITY'?tr("CAPACITY PLANNING"):tr("SHIFT ALLOCATION")} · v{study.modelVersion}</div><h3>{study.name}</h3>
              <p className="muted">Created by {study.author.name} · {new Date(study.createdAt).toLocaleString('en-GB')}</p></div>
              <span className={'pill '+(pending?'neutral':study.review?.action==='APPROVED'?'good':'bad')}>{pending?'PENDING':study.review?.action==='APPROVED'?'APPROVED':'REJECTED'}</span>
            </div>
            <div className="study-summary"><span>{tr("Recommended allocation:")} <strong>{output?.doctors??output?.totalDoctorSlots??'—'} {study.kind==='SHIFT'?'doctor-slots':tr("doctors")}</strong></span>
              <span>{tr("Planned shortfall:")} <strong>{fmt(output?.planningShortfall??output?.plannedShortfall??0)} {tr("visits")}</strong></span>
              {study.kind==='PRIORITY'&&<span>{tr("Priority visits unmet:")} <strong>{fmt(output?.urgentShortfall??0)}</strong></span>}<span>{tr("Added cost:")} <strong>{fmt(output?.addedCostVnd??0)} ₫</strong></span></div>
            {revision&&<div className="vd-review-event"><strong>Original plan above; remaining-window revision · {revision.event.remainingMinutes} min</strong><p>{revision.event.reason.replaceAll('_',' ')} · Window {revision.event.windowIndex+1} · {revision.after.doctors} active doctors · {revision.after.reserveIds.length} reserve on duty</p><p>Urgent unmet: {revision.after.urgentShortfall} · Routine unmet: {revision.after.routineShortfall} · Reserve deficit: {revision.reserveDeficit} · Extra staff-time estimate: {fmt(revision.additionalCostEstimate)} ₫</p></div>}{blocked&&!study.review&&<p className="vd-warning">{tr("Approval blocked: unresolved urgent outpatient shortage or reserve deficit. Reject or revise the plan.")}</p>}{study.review?<p className="study-review-note">{study.review.action==='APPROVED'?<CheckCircle2 size={15}/>:<XCircle size={15}/>} {study.review.actor.name}: {study.review.rationale}</p>:
              ['MANAGER','DEMO'].includes(role)?<div className="study-review-form">
                {active===study.id?<><label className="field">{tr("Decision rationale")}<textarea rows={2} maxLength={500} minLength={10} value={rationale} onChange={e=>setRationale(e.target.value)}/></label>
                  <div className="button-row"><button type="button" className="secondary danger" disabled={busy} onClick={()=>void review(study,'REJECTED')}>{tr("Reject")}</button>
                    <button type="button" className="primary" disabled={busy||blocked} onClick={()=>void review(study,'APPROVED')}>{tr("Approve")}</button>
                    <button type="button" className="secondary" onClick={()=>setActive(null)}>{tr("Cancel")}</button></div></>:
                  <button type="button" className="secondary" onClick={()=>setActive(study.id)}>{tr("Review & decide")}</button>}
              </div>:<p className="lab-caption">{tr("Awaiting manager review.")}</p>}
          </article>;
        })}</div>}
    </section>
    <section className="card panel lab-limitations"><div className="micro">{tr("SCOPE")}</div><p><ShieldAlert size={15}/> Approval records a simulated decision only; it does not schedule staff or execute hospital operations.</p></section>
  </div>;
}
