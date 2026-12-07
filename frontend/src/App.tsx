import {useEffect,useRef,useState,type ReactNode,type FormEvent} from 'react';
import PriorityPlanning,{type PlanningDraft} from './components/PriorityPlanning';
import StaffLogin from './components/StaffLogin';
import ForecastComparisonPanel from './components/ForecastComparisonPanel';
import HistoricalVisitsPanel from './components/HistoricalVisitsPanel';
import StudiesInbox from './components/StudiesInbox';
import ModelCatalog from './components/ModelCatalog';
import {DEMO_SPECIALTIES,demoDaily} from './lib/planningExamples';
import OperationsDashboard from './components/OperationsDashboard';
import AiWorkspace from './components/AiWorkspace';
import type {AiMessage,AiAnswer} from './lib/ai.types';
import {ApiError,request,loadSession,saveSession,clearSession,type StaffUser} from './lib/api';
import {Activity,BarChart3,ClipboardCheck,FileText,GitBranch,LogOut,ShieldCheck,Sparkles,ArrowRight,Loader2,CheckCircle2,AlertCircle,CalendarClock,Search,Download,Filter,UserRound,ChevronRight,SlidersHorizontal,Database} from 'lucide-react';
import {ForecastQualityCard,ScenarioCapacityChart,type ForecastQuality} from './components/OperationsAnalytics';
import {downloadCsv} from './utils/csv';

type Role='MANAGER'|'COORDINATOR'|'ANALYST'|'ADMIN'|'DEMO'|'VIEWER';
type User={name:string;email:string;role:Role};
type Alt={doctors:number;capacity:number;gap:number;surplus:number;utilizationPercent:number;addedCostVnd:number;eligible:boolean;servesDemand:boolean;score:number;reason:string};
type Scenario={id:string;title:string;targetDay:string;baselineDemand:number;growthPercent:number;demand:number;assumptions:{currentDoctors:number;availableDoctors:number;rooms:number;visitsPerDoctor:number;extraDoctorCost:number};alternatives:Alt[];recommendation:{recommended:Alt|null;criteria:string};decision?:{action:'APPROVED'|'REJECTED';alternativeDoctors:number|null;rationale:string;actor?:{name:string};createdAt:string}|null;createdAt:string;author?:{name:string};insights?:{text:string;source:string}[]};
type Summary={department:{name:string;activeDoctors:number;availableDoctors:number;rooms:number;visitsPerDoctor:number;extraDoctorCost:number};latestRecordedVisits:number;capacity:number;utilizationPercent:number;daily:{day:string;visits:number}[];disclaimer:string};
type Forecast={predictedVisits:number;model:string;trainingDays:number;explanation:string;targetDay:string;sample?:{day:string;visits:number}[]};
const historyDate=(day:string)=>day.slice(0,10).split('-').reverse().join('/');
const historyWeekday=(day:string)=>new Intl.DateTimeFormat('en-GB',{weekday:'long',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'));
function ForecastEvidence({forecast}:{forecast:Forecast}){
  const sample=forecast.sample;
  const total=sample?.reduce((sum,row)=>sum+row.visits,0)??0;
  const sameWeekday=forecast.model==='WEEKDAY_MEAN_4';
  return <details className="method" key={forecast.targetDay}>
    <summary>Forecast training data</summary>
    <p>{sameWeekday?'Use up to four recent matching weekdays (at least two required).':'Fewer than two matching weekdays; use up to seven recent recorded days.'} Only dates before {historyDate(forecast.targetDay)}.</p>
    {sample&&sample.length>0?<><div className="table-wrap"><table><thead><tr><th>Date</th><th>Weekday</th><th>Visits</th></tr></thead><tbody>{sample.map(row=><tr key={row.day}><td>{historyDate(row.day)}</td><td>{historyWeekday(row.day)}</td><td>{row.visits}</td></tr>)}</tbody></table></div>
      <p><strong>Total: {total} visits / {sample.length} days = {(total/sample.length).toLocaleString('en-GB',{maximumFractionDigits:2})} visits/day.</strong></p>
      <p> Rounded to an integer: <strong>{forecast.predictedVisits} visits.</strong></p></>:<p>Training dates are unavailable.</p>}
    
  </details>;
}
type Tab='overview'|'legacy'|'scenario'|'capacity'|'shifts'|'studies'|'ai'|'history'|'methodology'|'data';
const roleMenus:Record<Role,Tab[]>={
  MANAGER:['overview','studies','history','scenario','legacy','capacity','shifts','ai','data','methodology'],
  COORDINATOR:['overview','scenario','legacy','capacity','shifts','studies','history'],
  ANALYST:['overview','data','scenario','legacy','capacity','shifts','methodology','ai','studies','history'],
  ADMIN:['overview','data','history','studies','scenario','legacy','methodology'],
  DEMO:['overview','scenario','legacy','capacity','shifts','ai','studies','history','data','methodology'],
  VIEWER:['overview','scenario','legacy','capacity','shifts','ai','methodology']
};
const money=(n:number)=>new Intl.NumberFormat('en-US').format(n)+' ₫';
function Pill({children,kind='neutral'}:{children:ReactNode,kind?:'neutral'|'good'|'bad'|'info'}){return <span className={'pill '+kind}>{children}</span>}
export default function App(){
  const visitor={token:'',user:{name:'Public Visitor',email:'',role:'VIEWER' as Role}};
  const [session,setSession]=useState<{token:string;user:User}>(()=>loadSession()||visitor);
  const [showLogin,setShowLogin]=useState(false);
  const [sidebarOpen,setSidebarOpen]=useState(false);
  useEffect(()=>{
    if(!sidebarOpen)return;
    const onKey=(event:KeyboardEvent)=>{if(event.key==='Escape')setSidebarOpen(false)};
    window.addEventListener('keydown',onKey);
    return ()=>window.removeEventListener('keydown',onKey);
  },[sidebarOpen]);
  const revision=useRef(0);
  const [tab,setTab]=useState<Tab>('overview'),[summary,setSummary]=useState<Summary|null>(null),[scenarios,setScenarios]=useState<Scenario[]>([]),[selected,setSelected]=useState<Scenario|null>(null),[forecast,setForecast]=useState<Forecast|null>(null),[insight,setInsight]=useState<{text:string;source:string;reason?:string;evidence?:{demand:number;recommended:{doctors:number}|null;warnings:string[]}}|null>(null);
  const [error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false),[reportOpen,setReportOpen]=useState(false);
  const [forecastQuality,setForecastQuality]=useState<ForecastQuality|null>(null);
  const [aiStatus,setAiStatus]=useState<{configured:boolean;remaining:number;dailyLimit:number}|null>(null);
  const [aiMessages,setAiMessages]=useState<AiMessage[]>([]);
  const [forecastSpecialty,setForecastSpecialty]=useState<string>('General Surgery');
  const [specialtyDemand,setSpecialtyDemand]=useState<number|null>(null);
  const [historySearch,setHistorySearch]=useState(''),[historyStatus,setHistoryStatus]=useState('ALL');
  const filteredScenarios=scenarios.filter(s=>(historyStatus==='ALL'||(s.decision?.action||'PENDING')===historyStatus)
    && (s.title+' '+s.targetDay+' '+(s.author?.name||'')).toLocaleLowerCase().includes(historySearch.trim().toLocaleLowerCase()));
  const [title,setTitle]=useState('Outpatient demand growth scenario'),[targetDay,setTargetDay]=useState(()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}),[baseline,setBaseline]=useState(200),[growth,setGrowth]=useState(30),[rationale,setRationale]=useState('Reviewed the capacity constraints and incremental staffing cost.'),[selectedDoctors,setSelectedDoctors]=useState<number>(9),[question,setQuestion]=useState('What are the risks, trade-offs and checks before approval?');
  const [resourceOverride,setResourceOverride]=useState<Scenario['assumptions']|null>(null);
  const resources:Scenario['assumptions']=resourceOverride??{currentDoctors:summary?.department.activeDoctors??8,availableDoctors:summary?.department.availableDoctors??10,rooms:summary?.department.rooms??10,visitsPerDoctor:summary?.department.visitsPerDoctor??30,extraDoctorCost:summary?.department.extraDoctorCost??900000};
  const resourceFields:Array<{key:keyof Scenario['assumptions'];label:string;min:number;max:number}>=[{key:'currentDoctors',label:'Current doctors',min:1,max:100},{key:'availableDoctors',label:'Available doctors',min:1,max:100},{key:'rooms',label:'Available clinic rooms',min:1,max:100},{key:'visitsPerDoctor',label:'Visits / doctor / day',min:1,max:200},{key:'extraDoctorCost',label:'Cost per additional doctor (VND)',min:0,max:100000000}];
  const resourceValid=resourceFields.every(({key,min,max})=>Number.isInteger(resources[key])&&resources[key]>=min&&resources[key]<=max)&&resources.currentDoctors<=Math.min(resources.availableDoctors,resources.rooms);
  const [demandSource,setDemandSource]=useState<'history'|'manual'>('history');
  const [forecastLoading,setForecastLoading]=useState(false),[forecastError,setForecastError]=useState('');
  const [historyVersion,setHistoryVersion]=useState(0);
  const [resultKey,setResultKey]=useState<string|null>(null);
  useEffect(()=>{window.scrollTo({top:0,behavior:'instant'});},[tab]);
  const token=session.token;
  const isVisitor=session.user.role==='VIEWER';
  const planningDrafts=useRef<Partial<Record<'daily'|'shift',PlanningDraft>>>({});
  const allowedTabs=roleMenus[session.user.role];
  const canApprove=['MANAGER','DEMO'].includes(session.user.role);
  const isPreview=selected?.id==='public-preview';
  const forecastReady=demandSource==='manual'||(!forecastLoading&&!forecastError&&forecast?.targetDay===targetDay);
  const effectiveBaseline=demandSource==='manual'?baseline:forecast?.targetDay===targetDay?forecast.predictedVisits:0;
  const projectedDemand=Math.round(effectiveBaseline*(1+growth/100));
  const makeKey=(name:string,day:string,source:'history'|'manual',base:number,change:number,staffing:Scenario['assumptions'])=>JSON.stringify([name.trim(),day,source,base,change,source==='history'?historyVersion:0,...resourceFields.map(({key})=>staffing[key])]);
  const inputKey=makeKey(title,targetDay,demandSource,effectiveBaseline,growth,resources);
  const resultStale=!!selected&&resultKey!==null&&(resultKey!==inputKey||!forecastReady);
  const canAnalyze=!!targetDay&&!!title.trim()&&forecastReady&&Number.isInteger(effectiveBaseline)&&effectiveBaseline>=0&&effectiveBaseline<=100000&&resourceValid;
  const canSave=!!selected&&isPreview&&!isVisitor&&session.user.role!=='ADMIN'&&!resultStale&&canAnalyze;
  function resetPrivateState(){planningDrafts.current={};setResourceOverride(null);setScenarios([]);setSelected(null);setForecast(null);setSpecialtyDemand(null);setForecastLoading(false);setForecastError('');setResultKey(null);setDemandSource('history');setInsight(null);setAiStatus(null);setAiMessages([]);setError('');setNotice('');setTab('overview');setBusy(false);setSidebarOpen(false);}
  // Direct account switch: one click always displays the login screen.
  function revokeActiveSession(){
    // Revoke on the server, but never trap the user in a broken session if offline.
    const oldToken=session.token;
    if(oldToken)void request<{revoked:boolean}>('/auth/logout','POST',{},oldToken).catch(()=>null);
  }
  function switchAccount(){revokeActiveSession();revision.current++;clearSession();setSession(visitor);resetPrivateState();setSummary(null);setShowLogin(true);}
  function publicPreview(){revokeActiveSession();revision.current++;clearSession();setSession(visitor);resetPrivateState();setSummary(null);setShowLogin(false);}
  function login(tok:string,user:StaffUser){revision.current++;resetPrivateState();const data={token:tok,user};saveSession(data);setSession(data);setShowLogin(false);setNotice('Signed in as '+user.name+'.');}
  async function refresh(t=token,expected=revision.current){
    const [sum,rows]=t?await Promise.all([
      request<Summary>('/dashboard/summary','GET',undefined,t),
      request<Scenario[]>('/scenarios','GET',undefined,t)
    ]):[await request<Summary>('/public/summary'),[] as Scenario[]];
    if(expected!==revision.current)return;
    setSummary(sum);setScenarios(rows);
  }
  useEffect(()=>{
    let alive=true;const expected=revision.current;
    async function initialize(){
      try{
        if(token){
          const account=await request<StaffUser>('/me','GET',undefined,token);
          if(!alive||expected!==revision.current)return;
          setSession(current=>({...current,user:account}));
        }
        await refresh(token,expected);
      }catch(e){
        if(!alive||expected!==revision.current)return;
        if(e instanceof ApiError&&e.status===401){publicPreview();setNotice('Session expired. Sign in again to save data.');}
        else setError(e instanceof Error?e.message:'Unable to load data.');
      }
    }
    void initialize();return ()=>{alive=false};
  },[token]);
  useEffect(()=>{request<ForecastQuality>('/public/forecast-quality').then(setForecastQuality).catch(()=>setForecastQuality({sampleCount:0,mae:null,mape:null,rmse:null,bias:null,model:'N/A',message:'No forecast evaluation available.'}));},[]);
  useEffect(()=>{if(!token){setAiStatus(null);return;}let alive=true;request<{configured:boolean;remaining:number;dailyLimit:number}>('/ai/status','GET',undefined,token).then(x=>{if(alive)setAiStatus(x)}).catch(()=>{});return ()=>{alive=false}},[token]);
  async function doAction(action:(expected:number)=>Promise<void>){const expected=revision.current;setError('');setNotice('');setBusy(true);try{await action(expected)}catch(e){if(expected!==revision.current)return;if(e instanceof ApiError&&e.status===401){switchAccount()}else setError(e instanceof Error?e.message:'Action failed.')}finally{if(expected===revision.current)setBusy(false)}}
  function navigate(t:Tab){if(!allowedTabs.includes(t))return;if(t==='scenario'){setDemandSource('history');setSpecialtyDemand(null);}setTab(t);setSidebarOpen(false);}
  // Automatic forecast uses the existing read-only API, never creates ForecastRun rows.
  // Ignore late responses when the date, source, history or active session changes.
  useEffect(()=>{
    if((tab!=='scenario'&&tab!=='legacy')||demandSource!=='history'||!targetDay){setForecastLoading(false);return;}
    let active=true;
    const expected=revision.current;
    setForecast(null);setForecastError('');setForecastLoading(true);
    const timer=window.setTimeout(()=>{
      void request<Forecast>('/public/forecast','POST',{targetDay}).then(f=>{
        if(active&&expected===revision.current)setForecast(f);
      }).catch(e=>{
        if(active&&expected===revision.current)setForecastError(e instanceof Error&&e.message==='No historical data before selected date'?'No history before this date. Choose another date or enter demand manually.':'Forecast unavailable. Retry or enter demand manually.');
      }).finally(()=>{if(active&&expected===revision.current)setForecastLoading(false);});
    },250);
    return ()=>{active=false;window.clearTimeout(timer);};
  },[tab,demandSource,targetDay,historyVersion,token]);
  function changeDemandSource(source:'history'|'manual'){
    if(source===demandSource)return;
    if(source==='manual'&&forecast?.targetDay===targetDay)setBaseline(forecast.predictedVisits);
    if(source==='history'){setForecast(null);setForecastError('');setForecastLoading(true);}
    setDemandSource(source);
  }
  function showResult(s:Scenario,key:string){
    setSelected(s);setResultKey(key);setInsight(null);setAiMessages([]);setReportOpen(false);
    setSelectedDoctors(s.recommendation.recommended?.doctors??s.alternatives.find(a=>a.eligible)?.doctors??0);
  }
  async function runScenario(e:FormEvent){
    e.preventDefault();if(busy||!canAnalyze)return;
    const key=inputKey;
    const payload={title:title.trim(),targetDay,baselineDemand:effectiveBaseline,growthPercent:growth,...resources};
    await doAction(async expected=>{
      const s=await request<Scenario>('/public/evaluate','POST',payload);
      if(expected!==revision.current)return;
      showResult(s,key);setNotice('Calculated · Unsaved');
    });
  }
  async function saveScenario(){
    if(busy||!canSave||!selected)return;
    const preview=selected,key=inputKey;
    const payload={title:preview.title,targetDay:preview.targetDay.slice(0,10),baselineDemand:preview.baselineDemand,growthPercent:preview.growthPercent,...preview.assumptions};
    await doAction(async expected=>{
      const saved=await request<Scenario>('/scenarios','POST',payload,token);
      if(expected!==revision.current)return;
      showResult(saved,key);
      const changed=JSON.stringify(saved.assumptions)!==JSON.stringify(preview.assumptions)||JSON.stringify(saved.alternatives)!==JSON.stringify(preview.alternatives);
      setNotice(changed?'Saved. Results were recalculated using current resources; review before approval.':'Scenario saved.');
      await refresh(token,expected);
    });
  }
  async function selectScenario(s:Scenario){await doAction(async expected=>{const result=await request<Scenario>('/scenarios/'+s.id,'GET',undefined,token);if(expected!==revision.current)return;setDemandSource('manual');setBaseline(result.baselineDemand);setTitle(result.title);setTargetDay(result.targetDay.slice(0,10));setGrowth(result.growthPercent);setResourceOverride(result.assumptions);showResult(result,makeKey(result.title,result.targetDay.slice(0,10),'manual',result.baselineDemand,result.growthPercent,result.assumptions));setTab('legacy')});}
  async function selectScenarioForAi(id:string){
    const found=scenarios.find(s=>s.id===id);
    if(!found)return;
    await doAction(async expected=>{
      const result=await request<Scenario>('/scenarios/'+encodeURIComponent(id),'GET',undefined,token);
      if(expected!==revision.current)return;
      setDemandSource('manual');setBaseline(result.baselineDemand);setTitle(result.title);setTargetDay(result.targetDay.slice(0,10));setGrowth(result.growthPercent);setResourceOverride(result.assumptions);
      showResult(result,makeKey(result.title,result.targetDay.slice(0,10),'manual',result.baselineDemand,result.growthPercent,result.assumptions));
      setTab('ai');
    });
  }
  async function converseWithAi(){
    if(!selected||(!isVisitor&&isPreview)||question.trim().length<4)return;
    const prompt=question.trim();
    const history=aiMessages.slice(-6).map(m=>({role:m.role,text:m.text.slice(0,500)}));
    await doAction(async expected=>{
      let result:AiAnswer;
      if(isVisitor){
        const r=selected.recommendation.recommended;
        result={source:'RULE_BASED_FALLBACK',reason:'PUBLIC_PREVIEW',
          answer:r?'Using synthetic data, the option with '+r.doctors+' doctors has a capacity of '+r.capacity+' visits for a demand of '+selected.demand+' visits. Shortfall: '+r.gap+' visits; additional cost: '+money(r.addedCostVnd)+'. Sign in to use OpenAI for conversational what-if analysis.':'No feasible option. Adjust resources and try again.',
          warnings:['Rule-based explanation, not OpenAI.'],nextActions:['Sign in and save a scenario to use AI.'],
          intent:{kind:'explain',demandChangePercent:null,absoluteDemand:null,doctorDelta:null,roomDelta:null,topic:''},intentSource:'LOCAL',
          evidence:{currentDemand:selected.demand,originalRecommendation:selected.recommendation.recommended,currentAssumptions:selected.assumptions,comparison:null,note:'Public preview'},disclaimer:'Synthetic demo',cached:false};
      }else{
        result=await request<AiAnswer>('/ai/converse/'+encodeURIComponent(selected.id),'POST',{question:prompt,history},token);
      }
      if(expected!==revision.current)return;
      const id=Date.now()+aiMessages.length*2;
      setAiMessages(previous=>[...previous.slice(-12),
        {id,role:'user',text:prompt},
        {id:id+1,role:'assistant',text:result.answer,response:result}]);
      setQuestion('');
      if(!isVisitor){
        const status=await request<{configured:boolean;remaining:number;dailyLimit:number}>('/ai/status','GET',undefined,token).catch(()=>null);
        if(expected===revision.current&&status)setAiStatus(status);
      }
    });
  }
  async function generateInsight(){
    if(!selected||(!isVisitor&&isPreview)||resultStale)return;
    if(isVisitor){
      const r=selected.recommendation.recommended;
      setInsight({source:'RULE_BASED_FALLBACK',text:r?'ASSESSMENT: Simulated demand '+selected.demand+' visits; '+r.doctors+' doctors has a capacity of '+r.capacity+' visits.\n\nTRADE-OFF: Shortfall '+r.gap+' visits; additional cost '+money(r.addedCostVnd)+'.\n\nRISK: No individual shifts, specialties or patient records.\n\nNEXT STEP: Verify available resources before deciding.':'No eligible option. Review staffing and room constraints.'});
      return;
    }
    await doAction(async expected=>{
      const result=await request<{text:string;source:string;reason?:string;evidence?:{demand:number;recommended:{doctors:number}|null;warnings:string[]}}>('/scenarios/'+selected.id+'/insights','POST',{question},token);
      if(expected!==revision.current)return;
      setInsight(result);
      setNotice(result.source==='OPENAI'?'AI explanation ready. Calculations remain DSS-derived.':'Rule-based fallback used.');
      const status=await request<{configured:boolean;remaining:number;dailyLimit:number}>('/ai/status','GET',undefined,token).catch(()=>null);
      if(expected===revision.current&&status)setAiStatus(status);
    });
  }
  async function decide(action:'APPROVED'|'REJECTED'){if(!selected||isPreview||resultStale||!canApprove)return;if(rationale.trim().length<10){setError('Enter a rationale of at least 10 characters.');return;}await doAction(async expected=>{await request('/decisions','POST',{scenarioId:selected.id,action,alternativeDoctors:action==='APPROVED'?selectedDoctors:undefined,rationale},token);const result=await request<Scenario>('/scenarios/'+selected.id,'GET',undefined,token);if(expected!==revision.current)return;setSelected(result);setNotice('Decision saved.');await refresh(token,expected);});}
  function exportHistoryCsv(){
    if(isVisitor)return;
    const rows:unknown[][]=[['Scenario ID','Title','Target day','Demand','Recommended doctors','Decision','Created by','Created at']];
    filteredScenarios.forEach(s=>rows.push([s.id,s.title,s.targetDay.slice(0,10),s.demand,s.recommendation.recommended?.doctors??'',s.decision?.action||'PENDING',s.author?.name||'',s.createdAt]));
    downloadCsv('vietduc-dss-scenario-history.csv',rows);
  }
  function downloadReport(){if(!selected)return;doAction(async expected=>{const r=isPreview?selected:await request<object>('/reports/'+selected.id,'GET',undefined,token);if(expected!==revision.current)return;const blob=new Blob([JSON.stringify(r,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`dss-report-${selected.id.slice(0,8)}.json`;a.click();URL.revokeObjectURL(url);setReportOpen(true)});}
  if(showLogin)return <StaffLogin onLogin={login} onBack={publicPreview}/>;
  const nav:[Tab,string,ReactNode][]=[
    ['overview','Dashboard',<BarChart3 size={18}/>],
    ['scenario','Demand Forecasting',<GitBranch size={18}/>],
    ['capacity','Daily Planning',<SlidersHorizontal size={18}/>],
    ['shifts','Shift Allocation',<CalendarClock size={18}/>],
    ...(!isVisitor?[
      ['studies','Decision Review',<ClipboardCheck size={18}/>] as [Tab,string,ReactNode],
      ['history','Decision History',<ClipboardCheck size={18}/>] as [Tab,string,ReactNode]
    ]:[]),
    ['data','Visit History',<Database size={18}/>],
    ['methodology','Methods & Models',<FileText size={18}/>]
  ];
  const navGroups:{label:string;tabs:Tab[]}[]=[{label:'OVERVIEW',tabs:['overview']},{label:'PLANNING',tabs:['scenario','capacity','shifts']},{label:'DECISIONS',tabs:['studies','history']},{label:'DATA & METHODS',tabs:['data','methodology']}];
  return <div className="app-shell v05">
    {sidebarOpen&&<button type="button" className="sidebar-backdrop" aria-label="Close menu" onClick={()=>setSidebarOpen(false)}/>}
    <aside id="dss-sidebar" className={'sidebar '+(sidebarOpen?'sidebar-open':'')}>
      <div className="brand vinmec-brand"><img src="/vietduc-logo.svg" alt="Viet Duc"/><span><strong>VIET DUC DSS</strong><small>Resource planning</small></span></div>
      <div className="side-label">{session.user.role==='DEMO'?'DEMO WORKSPACE':isVisitor?'PUBLIC ACCESS':session.user.name.toUpperCase()}</div>
      <nav aria-label="Modules">{navGroups.map(group=>{const items=nav.filter(([key])=>group.tabs.includes(key)&&allowedTabs.includes(key));return items.length?<div className="vd-nav-group" key={group.label}><div className="vd-nav-label">{group.label}</div>{items.map(([k,label,icon])=>
        <button key={k} className={'nav-item '+(tab===k?'active':'')} aria-current={tab===k?'page':undefined} onClick={()=>navigate(k)} type="button">{icon}<span>{label}</span></button>
      )}</div>:null;})}</nav>
      <div className="side-spacer"/>
      <div className="side-dataset"><ShieldCheck size={18}/><div><strong>Synthetic data</strong></div></div>
      <div className="side-account">
        <div className="side-account-info"><span className="avatar"><UserRound size={16}/></span><div><strong>{session.user.name}</strong><small>{isVisitor?'Public preview':session.user.role}</small>{!isVisitor&&<small className="side-email" title={session.user.email}>{session.user.email}</small>}</div></div>
        <button type="button" className="account-action" onClick={switchAccount}><LogOut size={16}/><span>{isVisitor?'Staff sign-in':'Switch role / Sign out'}</span><ArrowRight size={14}/></button>
        {!isVisitor&&<button type="button" className="public-action" onClick={publicPreview}>Public preview</button>}
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="breadcrumb">INS3070 <ChevronRight size={13}/> <strong>Decision Support System</strong></div>
        <div className="top-actions"><span className="dss-tag blue">Synthetic data</span><button type="button" className="top-account" onClick={switchAccount}><LogOut size={15}/>{isVisitor?'Sign in':'Switch account'}</button><button type="button" className="mobile-menu" onClick={()=>setSidebarOpen(o=>!o)} aria-label={sidebarOpen?'Close menu':'Open menu'} aria-expanded={sidebarOpen} aria-controls="dss-sidebar">☰</button></div>
      </header>
      <main className="main" key={tab}><div className="page-head"><div>
        <h1>{tab==='overview'?'Outpatient Operations':tab==='scenario'?'Demand Forecasting':tab==='legacy'?'Advanced Model Lab':tab==='capacity'?'Daily Planning':tab==='shifts'?'Shift Allocation':tab==='studies'?'Analysis & Review':tab==='history'?'Decision Records':tab==='ai'?'AI Advisor':tab==='data'?'Visit History':'Methods & Models'}</h1>
        </div><Pill kind="info">{isVisitor?'PREVIEW':session.user.role}</Pill></div>
  {error&&<div className="alert error"><AlertCircle size={17}/>{error}<button onClick={()=>setError('')} className="close-alert">×</button></div>}{notice&&<div className="alert success"><CheckCircle2 size={17}/>{notice}<button onClick={()=>setNotice('')} className="close-alert">×</button></div>}

  {tab==='overview'&&<OperationsDashboard summary={summary} isVisitor={isVisitor}
    onScenario={()=>{changeDemandSource('history');navigate('scenario')}} onPlanning={()=>navigate(allowedTabs.includes('capacity')?'capacity':'studies')} onHistory={()=>navigate('studies')}
    onRefresh={()=>void doAction(async expected=>{await refresh(token,expected);if(expected===revision.current)setNotice('Data refreshed.');})}
    />}
  {tab==='data'&&allowedTabs.includes('data')&&<HistoricalVisitsPanel token={token} role={session.user.role} onChanged={async()=>{const expected=revision.current;setForecast(null);setHistoryVersion(v=>v+1);await refresh(token,expected);const q=await request<ForecastQuality>('/public/forecast-quality');if(expected===revision.current)setForecastQuality(q);}}/>}
  {tab==='capacity'&&<PriorityPlanning mode="daily" draft={planningDrafts.current.daily} onDraft={d=>{planningDrafts.current.daily=d;}} onContinue={d=>{planningDrafts.current.shift=d;navigate('shifts');}} token={session.user.role==='ADMIN'?'':token} onSaved={()=>navigate('studies')}/>}
  {tab==='shifts'&&<PriorityPlanning mode="shift" draft={planningDrafts.current.shift} onDraft={d=>{planningDrafts.current.shift=d;}} token={session.user.role==='ADMIN'?'':token} onSaved={()=>navigate('studies')}/>}

  {tab==='studies'&&!isVisitor&&<StudiesInbox token={token} role={session.user.role} view="pending"/>}
  {tab==='ai'&&<AiWorkspace
    scenarios={scenarios} selected={!isVisitor&&isPreview?null:selected} messages={aiMessages} status={aiStatus}
    visitor={isVisitor} busy={busy} question={question} onQuestion={setQuestion}
    onChoose={id=>void selectScenarioForAi(id)}
    onAnalyze={()=>void converseWithAi()}
    onClear={()=>setAiMessages([])}
    onScenario={()=>navigate('legacy')} onLogin={switchAccount}/>}
  {tab==='scenario'&&<div className="vd-forecast-simple">
    <section className="card panel"><h2>Forecast expected outpatient visits</h2><p className="muted">Use historical synthetic data to estimate total daily visits. The forecast is aggregate, not a specialty forecast.</p>
    <label className="field">Forecast date<input type="date" value={targetDay} required onChange={e=>{setTargetDay(e.target.value);setSpecialtyDemand(null);setForecast(null);setForecastError('');}}/></label>
    <button className="secondary" type="button" disabled={!targetDay||forecastLoading} onClick={()=>{changeDemandSource('history');setHistoryVersion(v=>v+1)}}>{forecastLoading?'Forecasting…':'Run forecast'}</button>
    {demandSource==='history'&&forecastReady&&forecast?<div className="vd-forecast-number"><span>Expected aggregate visits</span><strong>{forecast.predictedVisits}</strong><small>{forecast.model==='WEEKDAY_MEAN_4'?'Weekday Mean (4)':'Moving Average (7)'} · {forecast.trainingDays} observations</small><ForecastEvidence forecast={forecast}/></div>:forecastError?<p role="alert" className="lab-error">{forecastError}</p>:<p className="muted">{forecastLoading?'Calculating forecast…':'Run the forecast or continue with an editable sample.'}</p>}
    </section>
    {allowedTabs.includes('capacity')&&<section className="card panel"><h2>Use demand in Daily Planning</h2><p className="muted">Choose the specialty and confirm its expected visits. The aggregate forecast is a reference only; do not treat it as specialty-level data.</p><label className="field">Specialty<select value={forecastSpecialty} onChange={e=>{setForecastSpecialty(e.target.value);setSpecialtyDemand(null)}}>{DEMO_SPECIALTIES.map(s=><option key={s.name} value={s.name}>{s.label}</option>)}</select></label>
    <label className="field">Expected specialty visits (editable sample)<input type="number" min={0} max={100000} step={1} value={specialtyDemand===null?(demoDaily(forecastSpecialty).windows[0].routine+demoDaily(forecastSpecialty).windows[0].urgent):Number.isFinite(specialtyDemand)?specialtyDemand:''} onChange={e=>setSpecialtyDemand(e.target.value===''?NaN:Number(e.target.value))}/></label>
    {demandSource==='history'&&forecastReady&&forecast&&<><button type="button" className="secondary" onClick={()=>setSpecialtyDemand(forecast.predictedVisits)}>Use forecast as a what-if sample</button><p className="vd-demo-hint">Copies the aggregate count only for a hypothetical demo, not an estimate of this specialty's actual visits.</p></>}
    <button className="primary" type="button" disabled={!targetDay||specialtyDemand!==null&&(!Number.isInteger(specialtyDemand)||specialtyDemand<0||specialtyDemand>100000)} onClick={()=>{const b=demoDaily(forecastSpecialty),w=b.windows[0],total=specialtyDemand??w.routine+w.urgent;const urgent=Math.min(w.urgent,total);planningDrafts.current.daily={input:{...b,windows:[{...w,routine:total-urgent,urgent}]},date:targetDay,source:'manual',evidence:null,loadedDate:'',transferNote:'Editable specialty demand transferred. Confirm the urgent outpatient count and available resources before calculating.'};navigate('capacity')}}>Continue to Daily Planning <ArrowRight size={16}/></button></section>}
    <section className="card panel"><h2>Additional models</h2><p className="muted">The original aggregate what-if model and weighted scoring remain available for comparison, separate from the priority planning workflow.</p><button className="secondary" type="button" onClick={()=>navigate('legacy')}>Open advanced model lab</button></section>
  </div>}
  {tab==='legacy'&&<div className="two-col forecast-workspace"><div className="left-stack"><form className="card panel" onSubmit={runScenario}>
    <div className="panel-head"><div><h2>Resource Planning</h2><p className="muted">Weekday Mean (4) · Moving Average (7) · What-if Analysis</p></div><CalendarClock size={19} className="muted"/></div>
    <fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div className="field-grid">
        <div className="fullfield micro">1 · SCENARIO DETAILS</div>
        <label className="field fullfield">Scenario name<input value={title} maxLength={100} onChange={e=>setTitle(e.target.value)} required/></label>
        <label className="field fullfield">{demandSource==='history'?'Forecast date':'Planning date'}<input type="date" value={targetDay} onChange={e=>{setForecast(null);setForecastError('');setTargetDay(e.target.value)}} required/></label>
        <div className="fullfield micro">2 · DEMAND INPUT</div>
        <label className="field fullfield">Baseline demand source<select value={demandSource} onChange={e=>changeDemandSource(e.target.value as 'history'|'manual')}><option value="history">Forecast from historical data</option><option value="manual">Enter expected visits manually</option></select></label>
        {demandSource==='history'?<div className="forecast-result fullfield">
          {forecastReady&&forecast?<><div role="status"><strong>Forecast demand: {forecast.predictedVisits} visits</strong><small>Model: {forecast.model==='WEEKDAY_MEAN_4'?'Weekday Mean (4)':'Moving Average (7)'} · {forecast.trainingDays} days of data</small></div><ForecastEvidence forecast={forecast}/></>:forecastError?<><strong>{forecastError}</strong><button type="button" className="secondary" onClick={()=>{setForecastError('');setForecastLoading(true);setHistoryVersion(v=>v+1)}}>Retry forecast</button></>:<small>{targetDay?'Forecasting from history…':'Select a forecast date.'}</small>}
        </div>:<label className="field fullfield">Baseline visits<input type="number" min={0} max={100000} step={1} required value={Number.isFinite(baseline)?baseline:''} onChange={e=>setBaseline(e.target.value===''?NaN:Number(e.target.value))}/></label>}
        <div className="fullfield micro">3 · WHAT-IF ADJUSTMENT</div>
        <label className="field fullfield">Demand change <span className="range-value">{growth>0?'+':''}{growth}%</span><input type="range" min={-50} max={100} step={1} value={growth} onChange={e=>setGrowth(Number(e.target.value))}/><div className="range-hints"><span>-50%</span><span>+100%</span></div></label>
        <details className="fullfield resource-config" open><summary>4 · Resource configuration <span>{Math.min(resources.availableDoctors,resources.rooms)} doctors max</span></summary><div className="field-grid resource-fields">{resourceFields.map(({key,label,min,max})=><label key={key} className="field">{label}<input type="number" min={min} max={max} step={1} required value={Number.isFinite(resources[key])?resources[key]:''} onChange={e=>setResourceOverride({...resources,[key]:e.target.value===''?NaN:Number(e.target.value)})}/></label>)}<button type="button" className="secondary" onClick={()=>setResourceOverride(null)}>Reset resources</button></div></details>
        {!resourceValid&&<p className="fullfield alert error" role="status">Enter valid resources. Current doctors cannot exceed available doctors or rooms.</p>}
      </div>
      <div className="estimate"><span>Projected demand (legacy aggregate)</span><strong>{forecastReady&&Number.isFinite(projectedDemand)?projectedDemand+' visits':'—'}</strong></div>
      {forecastReady&&Number.isFinite(projectedDemand)&&<p className="tiny muted">{effectiveBaseline} baseline visits {growth>=0?'+':'−'} {Math.abs(projectedDemand-effectiveBaseline)} adjusted visits.</p>}
      <button type="submit" className="primary" disabled={busy||!canAnalyze}>{busy?<Loader2 size={16} className="spin"/>:null} Analyze options <ArrowRight size={16}/></button>
      
    </fieldset>
  </form></div>
  <div className="right-stack">{selected?<><article className="card panel analysis" key={selected.id+selected.createdAt}><div className="panel-head"><div><div className="micro">RESULTS & RECOMMENDATION</div><h2>{selected.title}</h2><p className="muted">Demand {selected.demand} visits · {selected.targetDay.slice(0,10)}</p></div><Pill kind={selected.decision?.action==='APPROVED'?'good':selected.decision?.action==='REJECTED'?'bad':'neutral'}>{resultStale?'RECALCULATE':isPreview?'UNSAVED':selected.decision?.action==='APPROVED'?'APPROVED':selected.decision?.action==='REJECTED'?'REJECTED':'PENDING'}</Pill></div>
  {resultStale&&<p className="alert error" role="status">Inputs changed. Recalculate to refresh the results.</p>}
  <div className="recommendation"><ShieldCheck size={19}/><div><strong>{selected.recommendation.recommended?selected.recommendation.recommended.doctors===selected.assumptions.currentDoctors?'Retain '+selected.assumptions.currentDoctors+' doctors':'Recommended '+selected.recommendation.recommended.doctors+' doctors':'No feasible option'}</strong><p>{selected.recommendation.recommended?selected.recommendation.recommended.gap?'Shortfall: '+selected.recommendation.recommended.gap+' visits under current assumptions.':'Demand covered; spare capacity: '+selected.recommendation.recommended.surplus+' visits; additional cost '+money(selected.recommendation.recommended.addedCostVnd)+'.':'Review staffing and room limits.'}</p></div></div>
  <div className="scenario-options-header"><strong>Staffing alternatives</strong><span>{selected.alternatives.length} evaluated</span></div><div className="table-wrap scenario-options"><table><thead><tr><th>Doctors</th><th>Capacity</th><th>Shortfall</th><th>Added cost</th><th>Status</th></tr></thead><tbody>{selected.alternatives.map(a=><tr key={a.doctors} className={a.doctors===selected.recommendation.recommended?.doctors?'highlight-row':''}><td><strong>{a.doctors}</strong>{a.doctors===selected.recommendation.recommended?.doctors&&<span className="subcell">Recommended</span>}</td><td>{a.capacity}</td><td className={a.gap?'red':'green'}>{a.gap}</td><td>{money(a.addedCostVnd)}</td><td><Pill kind={!a.eligible?'bad':a.servesDemand?'good':'neutral'}>{!a.eligible?'Infeasible':a.servesDemand?'Demand covered':'Capacity shortfall'}</Pill></td></tr>)}</tbody></table></div><ScenarioCapacityChart alternatives={selected.alternatives} demand={selected.demand} recommendedDoctors={selected.recommendation.recommended?.doctors??null}/><details className="method"><summary>Model: Weighted Scoring</summary><p>{selected.recommendation.criteria}</p></details><div className="button-row">{isPreview&&!isVisitor&&session.user.role!=='ADMIN'&&<button className="primary" type="button" disabled={busy||!canSave} onClick={()=>void saveScenario()}><ClipboardCheck size={15}/> Save scenario</button>}<button className="secondary" type="button" disabled={busy||resultStale} onClick={downloadReport}><FileText size={15}/> Export JSON</button></div>
  {isPreview&&<p className="tiny muted">{isVisitor?'Public preview · Sign in to save.':session.user.role==='ADMIN'?'Admin can preview only; saving and approval are restricted.':'Save for review; results are recalculated on save.'}</p>}
  {reportOpen&&<small className="muted">{isPreview?'Unsaved preview exported.':'Saved scenario exported.'}</small>}</article>
  {!isPreview&&!resultStale&&<article className="card panel"><h2>Management Decision</h2>{selected.decision?<div className="decision-record"><Pill kind={selected.decision.action==='APPROVED'?'good':'bad'}>{selected.decision.action}</Pill><p>{selected.decision.rationale}</p><small>Recorded by {selected.decision.actor?.name||'Manager'} · {new Date(selected.decision.createdAt).toLocaleString()}</small></div>:<><p className="muted">{isVisitor?'Preview only. Sign in as Manager to save and approve.':'Manager or Demo can approve or reject once.'}</p><label className="field">Option for approval<select value={selectedDoctors} onChange={e=>setSelectedDoctors(Number(e.target.value))}>{selected.alternatives.filter(a=>a.eligible).map(a=><option key={a.doctors} value={a.doctors}>{a.doctors} doctors · {a.capacity} visits</option>)}</select></label><label className="field">Decision rationale<textarea value={rationale} maxLength={500} minLength={10} rows={3} onChange={e=>setRationale(e.target.value)}/></label><div className="button-row"><button className="secondary danger" type="button" onClick={()=>decide('REJECTED')} disabled={busy||!canApprove}>Reject</button><button className="primary" onClick={()=>decide('APPROVED')} disabled={busy||!canApprove||!selected.alternatives.some(a=>a.eligible)}>Approve option</button></div></>}</article>}
  {!resultStale&&(!isPreview||isVisitor)&&<details className="card panel ai-advisor optional-advisor"><summary><Sparkles size={17}/><span>Additional Advisory</span><small>Optional</small></summary><div className="advisor-body">
    <div className="panel-head"><p className="muted">Model: LLM Advisory</p>{allowedTabs.includes('ai')&&<button type="button" className="secondary" onClick={()=>navigate('ai')}>Open advisor <ArrowRight size={14}/></button>}</div>
    <div className="ai-status"><span className={'dss-tag '+(isVisitor?'neutral':aiStatus?.configured?'good':'warn')}>{isVisitor?'Public explanation':aiStatus?.configured?'AI configured':'API key not confirmed'}</span>{aiStatus?.configured&&<small>{aiStatus.remaining}/{aiStatus.dailyLimit} AI calls remaining today (system-wide)</small>}</div>
    <label className="field">What would you like to assess?<textarea rows={2} value={question} maxLength={400} onChange={e=>setQuestion(e.target.value)}/></label>
    <div className="ai-question-row">{['Is there a capacity shortfall risk?','What are the staffing and cost trade-offs?','What should be verified before approval?'].map(q=><button key={q} type="button" className="ai-prompt" onClick={()=>setQuestion(q)}>{q}</button>)}</div>
    <button type="button" className="primary" disabled={busy} onClick={generateInsight}><Sparkles size={15}/>{busy?'Analyzing…':isVisitor?'View explanation':'Run advisory'}</button>
    {insight&&<div className="insight" aria-live="polite"><div className="insight-head"><Pill kind={insight.source==='OPENAI'?'info':'neutral'}>{insight.source==='OPENAI'?'OpenAI · Advisory':'DSS · Rule-based fallback'}</Pill>{insight.reason&&<small>{insight.reason}</small>}</div>
      <div className="ai-output">{insight.text.split('\n').filter(Boolean).map((line,i)=><p key={i}>{line}</p>)}</div>
      {insight.evidence&&<div className="ai-evidence"><strong>DSS evidence</strong><span>Demand: {insight.evidence.demand} visits · Option: {insight.evidence.recommended?.doctors??'—'} doctors</span><details className="method"><summary>Data limitations</summary>{insight.evidence.warnings.map((w,i)=><small key={i}>{w}</small>)}</details></div>}
      </div>}
  </div></details>}
</>:<article className="card panel empty-state"><Activity size={40}/><h2>No analysis yet</h2><p>Set demand and run analysis.</p></article>}</div><div className="forecast-history"><HistoricalVisitsPanel token={token} role={session.user.role} onChanged={async()=>{const expected=revision.current;setForecast(null);setForecastError('');setHistoryVersion(v=>v+1);await refresh(token,expected);const updated=await request<ForecastQuality>('/public/forecast-quality');if(expected===revision.current)setForecastQuality(updated);}}/></div></div>}
  {tab==='history'&&!isVisitor&&<><StudiesInbox token={token} role={session.user.role} view="history"/><details className="card panel method"><summary>Archive: original aggregate scenarios</summary><div className="card panel"><div className="panel-head history-heading"><div><h2>Saved Scenarios</h2><p className="muted">Select a scenario to review results.</p></div><button className="secondary" type="button" onClick={exportHistoryCsv} disabled={!filteredScenarios.length}><Download size={15}/> Export CSV</button></div>
  <div className="history-toolbar"><label className="history-search"><Search size={16}/><input aria-label="Search scenarios" value={historySearch} onChange={e=>setHistorySearch(e.target.value)} placeholder="Search name, date or author…" /></label><label className="history-filter"><Filter size={16}/><select aria-label="Filter decision status" value={historyStatus} onChange={e=>setHistoryStatus(e.target.value)}><option value="ALL">All</option><option value="PENDING">Pending</option><option value="APPROVED">Approved</option><option value="REJECTED">Rejected</option></select></label><span className="history-count">{filteredScenarios.length} / {scenarios.length} scenarios</span></div>
  {filteredScenarios.length?<div className="table-wrap"><table><thead><tr><th>Scenario</th><th>Planning date</th><th>Demand</th><th>Author</th><th>Decision</th></tr></thead><tbody>{filteredScenarios.map(s=><tr className="click-row" onClick={()=>selectScenario(s)} key={s.id}><td><strong>{s.title}</strong><span className="subcell">{s.id.slice(0,8)}</span></td><td>{s.targetDay.slice(0,10)}</td><td>{s.demand}</td><td>{s.author?.name||'—'}</td><td><Pill kind={s.decision?.action==='APPROVED'?'good':s.decision?.action==='REJECTED'?'bad':'neutral'}>{s.decision?.action||'PENDING'}</Pill></td></tr>)}</tbody></table></div>:<div className="empty">{scenarios.length?'No matching scenarios.':'No saved scenarios.'}</div>}</div></details></>}
  {tab==='methodology'&&<><section className="card panel"><h2>Model library</h2><p className="muted">Compare forecasting models, inspect assumptions and access the original weighted-scoring scenario model. Priority planning uses the time-based allocation model.</p><div className="button-row"><button type="button" className="secondary" onClick={()=>navigate('legacy')}>Advanced model lab</button>{allowedTabs.includes('ai')&&<button type="button" className="secondary" onClick={()=>navigate('ai')}>Legacy scenario AI advisor</button>}</div></section><ForecastQualityCard quality={forecastQuality}/><ForecastComparisonPanel/><ModelCatalog/><details className="card panel method"><summary>Scope and methodology</summary><div className="methods-grid"><article className="card panel"><h2>01. Scope</h2><p>This prototype addresses outpatient demand and staffing capacity only. It does not replace HIS or EMR, prescribe treatment, or connect to any Viet Duc infrastructure.</p><h2>02. Forecasting baseline</h2><p>Demand forecast uses the mean of the previous four matching weekdays; if insufficient observations exist, it uses the most recent seven recorded days. Historical data are synthetic and seeded reproducibly.</p><h2>03. What-if analysis</h2><p>Demand = rounded baseline × (1 + growth rate). Capacity = doctors × assumed daily visits per doctor. Gap = max(0, demand − capacity). Eligibility requires available doctors and room capacity.</p><h2>04. Legacy scenario ranking</h2><p>Eligible alternatives covering demand outrank alternatives with capacity shortages. Within each group, score penalizes shortfall, extra staff and unused capacity. The score is illustrative, not a validated hospital optimization model.</p></article><article className="card panel"><h2>Data governance and limitations</h2><div className="policy"><ShieldCheck size={19}/><div><strong>Synthetic records only</strong><p>No patient identifier, real schedule or clinical record is stored.</p></div></div><div className="policy"><ShieldCheck size={19}/><div><strong>Human-in-the-loop</strong><p>Only the Manager can approve or reject an alternative. Admin cannot approve decisions.</p></div></div><div className="policy"><ShieldCheck size={19}/><div><strong>AI is advisory</strong><p>OpenAI receives aggregated scenario facts, not individual medical records. Its responses do not replace numerical calculations.</p></div></div><div className="policy"><ShieldCheck size={19}/><div><strong>Academic context</strong><p>Architecture, assumptions, costs and outcomes are hypothetical. This is not an official product or an actual Viet Duc pilot.</p></div></div></article></div></details></>}
  </main><footer>INS3070 · Independent academic prototype · Not an official Viet Duc system</footer></div></div>
}