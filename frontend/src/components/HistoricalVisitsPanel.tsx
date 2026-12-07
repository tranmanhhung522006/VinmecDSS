import {tr} from '../lib/i18n';
import {useEffect,useState,type FormEvent} from 'react';
import {CalendarDays,Database,History,Save,ShieldCheck} from 'lucide-react';
import {request} from '../lib/api';

type Day={day:string;morningVisits:number;afternoonVisits:number;totalVisits:number};
type Listing={department:string|null;totalDays:number;days:Day[];synthetic:true;note?:string};
type Changes={changes:{id:string;day:string;beforeMorning:number|null;beforeAfternoon:number|null;afterMorning:number;afterAfternoon:number;reason:string;createdAt:string;actor:{name:string;role:string}}[]};
type Props={token:string;role:string;onChanged:()=>Promise<void>|void};
const fmt=(n:number)=>new Intl.NumberFormat('en-GB').format(n);
const today=()=>new Date(Date.now()+7*60*60*1000).toISOString().slice(0,10);

export default function HistoricalVisitsPanel({token,role,onChanged}:Props){
  const canEdit=role==='MANAGER'||role==='ADMIN'||role==='DEMO';
  const [data,setData]=useState<Listing|null>(null);
  const [changes,setChanges]=useState<Changes['changes']>([]);
  const [day,setDay]=useState(today);
  const [morning,setMorning]=useState(0);
  const [afternoon,setAfternoon]=useState(0);
  const [reason,setReason]=useState('');
  const [search,setSearch]=useState('');
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');

  async function reload(){
    const [list,audit]=await Promise.all([
      request<Listing>('/public/visit-history'),
      canEdit?request<Changes>('/visit-history/changes','GET',undefined,token):Promise.resolve({changes:[]})
    ]);
    setData(list);setChanges(audit.changes);
  }
  useEffect(()=>{
    let alive=true;setLoading(true);setError('');
    const task=Promise.all([
      request<Listing>('/public/visit-history'),
      canEdit?request<Changes>('/visit-history/changes','GET',undefined,token):Promise.resolve({changes:[]})
    ]);
    void task.then(([list,audit])=>{if(alive){setData(list);setChanges(audit.changes)}})
      .catch(err=>{if(alive)setError(err instanceof Error?err.message:'Unable to load visit history')})
      .finally(()=>{if(alive)setLoading(false)});
    return ()=>{alive=false};
  },[token,canEdit]);

  function pick(row:Day){
    if(!canEdit)return;
    setDay(row.day);setMorning(row.morningVisits);setAfternoon(row.afternoonVisits);
    setReason('');setError('');setNotice('Editing date '+row.day+'.');
  }
  async function save(e:FormEvent){
    e.preventDefault();
    if(!canEdit||saving)return;
    setSaving(true);setError('');setNotice('');
    try{
      const result=await request<{updated:boolean;totalVisits:number}>('/visit-history','POST',
        {day,morningVisits:morning,afternoonVisits:afternoon,reason},token);
      await reload();
      await onChanged();
      setNotice(result.updated?'Saved '+fmt(result.totalVisits)+' visits for '+day+'. Included in subsequent forecasts.':'No changes to this date.');
    }catch(err){setError(err instanceof Error?err.message:'Unable to save data')}
    finally{setSaving(false)}
  }
  const rows=data?.days.filter(row=>row.day.includes(search.trim())).slice(0,60)??[];
  return <section className="card panel visit-history-panel" aria-label={tr("Historical Visits")}>
    <div className="panel-head"><div>
      <div className="micro">{tr("HISTORICAL DATA MANAGEMENT")}</div>
      <h2>{tr("Historical Visits")}</h2>
      <p className="muted">{tr("Aggregate data · PostgreSQL")}</p>
    </div><Database size={21} className="muted"/></div>
    <div className="visit-history-meta">
      <span><CalendarDays size={15}/>{data?fmt(data.totalDays)+' recorded days':loading?tr("Loading data…"):'—'}</span>
      <span><ShieldCheck size={15}/>{tr("Synthetic aggregate data · No patient records")}</span>
    </div>
    {canEdit?<form onSubmit={save} className="visit-history-form">
      <div className="visit-history-form-head"><strong>{tr("Add / update observation")}</strong><span>{tr("Manager, Admin and Demo can save")}</span></div>
      <div className="visit-history-fields">
        <label className="field">Observation date
          <input type="date" required max={today()} value={day} onChange={e=>setDay(e.target.value)}/>
        </label>
        <label className="field">Morning visits (08:00–12:00)
          <input type="number" min="0" max="100000" step="1" required value={morning} onChange={e=>setMorning(Number(e.target.value))}/>
        </label>
        <label className="field">Afternoon visits (13:00–17:00)
          <input type="number" min="0" max="100000" step="1" required value={afternoon} onChange={e=>setAfternoon(Number(e.target.value))}/>
        </label>
      </div>
      <label className="field">Change reason (optional)
        <input maxLength={300} value={reason} onChange={e=>setReason(e.target.value)} placeholder={tr("Example: Add day 57 for forecast testing")}/>
      </label>
      <div className="visit-history-actions"><span>{tr("Daily total:")} <strong>{fmt(morning+afternoon)} {tr("visits")}</strong></span>
        <button type="submit" className="primary" disabled={saving||!day||morning<0||afternoon<0||morning+afternoon>100000}>
          <Save size={15}/>{saving?tr("Saving…"):tr("Save observation")}
        </button>
      </div>
    </form>:<p className="visit-history-readonly">{tr("Read-only. Sign in as Manager, Admin or Demo to edit.")}</p>}
    {error&&<p className="lab-error" role="alert">{tr(error)}</p>}
    {notice&&<p className="study-notice" role="status">{tr(notice)}</p>}
    <div className="visit-history-listhead"><div><strong>{tr("Daily Visit Records")}</strong></div>
      <input type="search" aria-label={tr("Filter observation dates")} placeholder={tr("Search YYYY-MM-DD")} value={search} onChange={e=>setSearch(e.target.value)}/></div>
    <div className="table-wrap visit-history-scroll">
      <table><thead><tr><th>{tr("Date")}</th><th>{tr("Morning")}</th><th>{tr("Afternoon")}</th><th>{tr("Total visits")}</th>{canEdit&&<th>{tr("Actions")}</th>}</tr></thead>
      <tbody>{rows.map(row=><tr key={row.day}><td>{row.day}</td><td>{fmt(row.morningVisits)}</td><td>{fmt(row.afternoonVisits)}</td>
        <td><strong>{fmt(row.totalVisits)}</strong></td>{canEdit&&<td><button className="secondary" type="button" onClick={()=>pick(row)}>{tr("Edit")}</button></td>}</tr>)}
        {!rows.length&&<tr><td colSpan={canEdit?5:4}>{loading?tr("Loading…"):tr("No matching dates.")}</td></tr>}
      </tbody></table></div>
    {canEdit&&changes.length>0&&<details className="visit-history-audit"><summary><History size={15}/> Data change log ({changes.length} recent changes)</summary>
      <div className="table-wrap"><table><thead><tr><th>{tr("Date")}</th><th>{tr("Before (AM/PM)")}</th><th>{tr("After (AM/PM)")}</th><th>{tr("Updated by")}</th><th>{tr("Notes")}</th></tr></thead>
        <tbody>{changes.slice(0,25).map(change=><tr key={change.id}><td>{change.day.slice(0,10)}</td><td>{change.beforeMorning??'—'} / {change.beforeAfternoon??'—'}</td>
          <td>{change.afterMorning} / {change.afterAfternoon}</td><td>{change.actor.name}</td><td>{change.reason||'—'}</td></tr>)}</tbody></table></div>
    </details>}
    <p className="lab-caption">{tr("Saved scenarios are not recalculated automatically.")}</p>
  </section>;
}
