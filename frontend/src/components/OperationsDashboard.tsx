import {tr} from '../lib/i18n';
import {Activity, ArrowRight, BarChart3, CheckCircle2, RefreshCw, ShieldCheck, Stethoscope, TriangleAlert, Users} from 'lucide-react';
import {BarChart,Bar,CartesianGrid,ReferenceLine,ResponsiveContainer,Tooltip,XAxis,YAxis} from 'recharts';
import {DemandPulse,ForecastQualityCard,type ForecastQuality} from './OperationsAnalytics';

type Summary={department:{name:string;activeDoctors:number;availableDoctors:number;rooms:number;visitsPerDoctor:number;extraDoctorCost:number};latestRecordedVisits:number;capacity:number;utilizationPercent:number;daily:{day:string;visits:number}[];disclaimer:string};
type Scenario={id:string;title:string;targetDay:string;demand:number;decision?:{action:'APPROVED'|'REJECTED'}|null;recommendation:{recommended:{doctors:number}|null}};
const fmt=(n:number)=>new Intl.NumberFormat('en-GB').format(n);
export default function OperationsDashboard({summary,quality,scenarios,isVisitor,onScenario,onPlanning,onHistory,onRefresh,onSelect}:{
  summary:Summary|null;quality:ForecastQuality|null;scenarios:Scenario[];isVisitor:boolean;
  onScenario:()=>void;onPlanning:()=>void;onHistory:()=>void;onRefresh:()=>void;onSelect:(s:Scenario)=>void;
}){
  const peak=summary?.daily.reduce<{day:string;visits:number}|null>((acc,v)=>!acc||v.visits>acc.visits?v:acc,null)??null;
  const pending=scenarios.filter(s=>!s.decision).length;
  const metrics=[
    {label:'Recorded visits',value:summary?fmt(summary.latestRecordedVisits):'—',hint:'Latest synthetic observation',icon:<Activity size={18}/>},
    {label:'Current capacity',value:summary?fmt(summary.capacity):'—',hint:(summary?.department.activeDoctors??'—')+' doctors × '+(summary?.department.visitsPerDoctor??'—')+' visits',icon:<Users size={18}/>},
    {label:'Utilization',value:summary?summary.utilizationPercent+'%':'—',hint:'Visits / capacity',icon:<BarChart3 size={18}/>},
    {label:'Pending scenarios',value:isVisitor?'—':fmt(pending),hint:isVisitor?'Sign in to view history':'Awaiting review',icon:<ShieldCheck size={18}/>}
  ];
  return <>
    <section className="vd-dashboard-hero"><div><span className="vd-kicker">{tr("VIET DUC HOSPITAL · ACADEMIC PROTOTYPE")}</span><h2>{tr("Outpatient planning workspace")}</h2><p>{tr("Forecast demand, compare qualified staffing options and review priority coverage.")}</p><div className="vd-hero-actions"><button className="primary" onClick={onPlanning}>{tr("Start resource planning")} <ArrowRight size={17}/></button><button className="secondary" onClick={onScenario}>{tr("Forecast analysis")}</button></div></div><div className="vd-hero-mark"><Stethoscope size={48}/></div></section>
    <div className="ops-context"><div className="ops-context-icon"><Stethoscope size={22}/></div><div><strong>{tr("Outpatient capacity")}</strong><span>{summary?.department.name??tr("Loading data")} · Latest date: {summary?.daily.at(-1)?.day??'—'}</span></div><button type="button" className="secondary" onClick={onRefresh}><RefreshCw size={15}/> {tr("Refresh")}</button></div>
    <section className="stats">{metrics.map(x=><div className="ops-metric card" key={x.label}><div className="ops-metric-label"><span>{tr(x.label)}</span>{x.icon}</div><strong>{x.value}</strong><small>{tr(x.hint)}</small></div>)}</section>
    <div className="ops-layout"><section className="card panel main-chart">
      <div className="panel-head"><div><div className="micro">{tr("DAILY VISIT DEMAND")}</div><h2>{tr("Synthetic Visits & Capacity")}</h2><p className="model-note">{tr("Descriptive Analytics · 14 days · Dashed line: capacity")}</p></div><span className="dss-tag blue">{tr("Visits / day")}</span></div>
      <div className="chart-area">{summary?.daily.length?<ResponsiveContainer width="100%" height="100%"><BarChart data={summary.daily} margin={{top:12,right:12,bottom:4,left:-12}}><CartesianGrid vertical={false} stroke="#e6ecef"/><XAxis dataKey="day" tickFormatter={(x:string)=>x.slice(5)} tick={{fontSize:11,fill:'#738a98'}} axisLine={false} tickLine={false}/><YAxis tick={{fontSize:11,fill:'#738a98'}} axisLine={false} tickLine={false}/><Tooltip formatter={value=>[fmt(Number(value))+ ' '+tr('visits'),tr('Visits')]}/><ReferenceLine y={summary.capacity} stroke="#bd8338" strokeDasharray="5 5"/><Bar animationDuration={550} isAnimationActive={!window.matchMedia('(prefers-reduced-motion: reduce)').matches} dataKey="visits" fill="#367a4c" radius={[4,4,0,0]} maxBarSize={40}/></BarChart></ResponsiveContainer>:<p className="empty">{tr("No visit data.")}</p>}</div>
    </section><section className="card panel ops-priority"><div className="micro">{tr("RESOURCE OVERVIEW")}</div><h2>{tr("Resources & Risks")}</h2>
      <div className="resource-summary"><strong>{summary?fmt(summary.department.activeDoctors)+' / '+fmt(summary.department.availableDoctors):'—'}</strong><span>{tr("Current / available doctors")}</span></div>
      <div className="resource-summary"><strong>{summary?.department.rooms??'—'}</strong><span>{tr("Available rooms")}</span></div>
      <div className="resource-summary"><strong>{peak?fmt(peak.visits):'—'}</strong><span>{tr("Recent peak visits ·")} {peak?.day??'—'}</span></div>
      <div className="ops-risk"><TriangleAlert size={17}/><span>{tr("Synthetic data")}</span></div>
      <button className="primary full" type="button" onClick={onPlanning}>{tr("Plan resources")} <ArrowRight size={16}/></button>
    </section></div>
    <DemandPulse daily={summary?.daily??[]} capacity={summary?.capacity??0}/>
    <div className="ops-layout ops-bottom"><ForecastQualityCard quality={quality}/><section className="card panel ops-priority"><div className="micro">{tr("DECISION WORKFLOW")}</div><h2>{tr("Data → Forecast → Simulate → Review")}</h2>
      {['Review visits and resources','Forecast for the target date','Compare staffing, capacity and cost','Manager review and approval'].map((item,i)=><div className="ops-check" key={item}><CheckCircle2 size={16}/><span>{i+1}. {tr(item)}</span></div>)}
      <button type="button" className="secondary full" onClick={onPlanning}>{tr("Open planning")} <ArrowRight size={15}/></button>
    </section></div>
    {!isVisitor&&<section className="card panel recent"><div className="panel-head"><div><h2>{tr("Recent Scenarios")}</h2></div><button className="secondary" onClick={onHistory}>{tr("View all")} <ArrowRight size={15}/></button></div>
      {scenarios.length?<div className="table-wrap"><table><thead><tr><th>{tr("Scenario")}</th><th>{tr("Demand")}</th><th>{tr("Recommended doctors")}</th><th>{tr("Status")}</th></tr></thead><tbody>{scenarios.slice(0,5).map(s=><tr key={s.id} className="click-row" onClick={()=>onSelect(s)}><td><strong>{s.title}</strong><small className="subcell">{s.targetDay.slice(0,10)}</small></td><td>{fmt(s.demand)} {tr("visits")}</td><td>{s.recommendation.recommended?.doctors??'—'}</td><td>{tr(s.decision?.action??'PENDING')}</td></tr>)}</tbody></table></div>:<p className="empty">{tr("No saved scenarios.")}</p>}
    </section>}
  </>;
}
