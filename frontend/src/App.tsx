import {tr,useLanguage,LanguageSwitch} from './lib/i18n';
import {useEffect,useRef,useState,type ReactNode,type FormEvent} from 'react';
import PriorityPlanning,{forecastPlanningDraft,type PlanningDraft,type Input} from './components/PriorityPlanning';
import StaffLogin from './components/StaffLogin';
import ForecastComparisonPanel from './components/ForecastComparisonPanel';
import HistoricalVisitsPanel from './components/HistoricalVisitsPanel';
import StudiesInbox from './components/StudiesInbox';
import ModelCatalog from './components/ModelCatalog';
import WorkflowGuide from './components/WorkflowGuide';
import OperationsDashboard from './components/OperationsDashboard';
import AiWorkspace from './components/AiWorkspace';
import {chartCommand,chartDefaults,type ChartRequest,type ChartSource} from './lib/chart.request';
import {buildChart,type Aggregate} from './lib/chart.builder';
import {questionLanguage,sourceDetails,type CopilotSource,type CopilotAnswer,type SavedStudy,type SourceOption} from './lib/copilot';
import type {AiMessage} from './lib/ai.types';
import {ApiError,request,loadSession,saveSession,clearSession,type StaffUser} from './lib/api';
import {Activity,BarChart3,ClipboardCheck,FileText,GitBranch,LogOut,ShieldCheck,Sparkles,ArrowRight,Loader2,CheckCircle2,AlertCircle,CalendarClock,Search,Download,Filter,UserRound,ChevronRight,BrainCircuit,SlidersHorizontal,Database} from 'lucide-react';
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
    <summary>{tr("Forecast training data")}</summary>
    <p>{sameWeekday?'Use up to four recent matching weekdays (at least two required).':'Fewer than two matching weekdays; use up to seven recent recorded days.'} Only dates before {historyDate(forecast.targetDay)}.</p>
    {sample&&sample.length>0?<><div className="table-wrap"><table><thead><tr><th>{tr("Date")}</th><th>{tr("Weekday")}</th><th>{tr("Visits")}</th></tr></thead><tbody>{sample.map(row=><tr key={row.day}><td>{historyDate(row.day)}</td><td>{historyWeekday(row.day)}</td><td>{row.visits}</td></tr>)}</tbody></table></div>
      <p><strong>Total: {total} visits / {sample.length} days = {(total/sample.length).toLocaleString('en-GB',{maximumFractionDigits:2})} visits/day.</strong></p>
      <p> {tr("Rounded to an integer:")} <strong>{forecast.predictedVisits} visits.</strong></p></>:<p>{tr("Training dates are unavailable.")}</p>}
    
  </details>;
}
type Tab='overview'|'scenario'|'capacity'|'shifts'|'studies'|'ai'|'history'|'methodology'|'data';
const roleMenus:Record<Role,Tab[]>={
  MANAGER:['overview','studies','history','scenario','capacity','shifts','ai','data','methodology'],
  COORDINATOR:['overview','scenario','capacity','shifts','studies','history'],
  ANALYST:['overview','data','scenario','capacity','shifts','methodology','ai','studies','history'],
  ADMIN:['overview','data','history','studies','scenario','methodology'],
  DEMO:['overview','scenario','capacity','shifts','ai','studies','history','data','methodology'],
  VIEWER:['overview','scenario','capacity','shifts','ai','methodology']
};
const money=(n:number)=>new Intl.NumberFormat('en-US').format(n)+' ₫';
function Pill({children,kind='neutral'}:{children:ReactNode,kind?:'neutral'|'good'|'bad'|'info'}){return <span className={'pill '+kind}>{children}</span>}
export default function App(){
  useLanguage();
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
  const [chartState,setChartState]=useState<ChartRequest|null>(null);
  const [aiSelection,setAiSelection]=useState('auto'),[savedStudies,setSavedStudies]=useState<SavedStudy[]>([]),[savedSource,setSavedSource]=useState<CopilotSource|null>(null),[aiSimulation,setAiSimulation]=useState<CopilotSource|null>(null);
  const [savedAggregate,setSavedAggregate]=useState<Scenario|null>(null);
  const [sourceError,setSourceError]=useState('');
  const calculatedPlans=useRef<Partial<Record<'daily'|'shift',Input>>>({});
  const lastChartSource=useRef<ChartSource>('aggregate');
  const [historySearch,setHistorySearch]=useState(''),[historyStatus,setHistoryStatus]=useState('ALL');
  const filteredScenarios=scenarios.filter(s=>(historyStatus==='ALL'||(s.decision?.action||'PENDING')===historyStatus)
    && (s.title+' '+s.targetDay+' '+(s.author?.name||'')).toLocaleLowerCase().includes(historySearch.trim().toLocaleLowerCase()));
  const [title,setTitle]=useState('Outpatient demand growth scenario'),[targetDay,setTargetDay]=useState(()=>{const d=new Date();return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}),[baseline,setBaseline]=useState(200),[growth,setGrowth]=useState(30),[rationale,setRationale]=useState('Reviewed the capacity constraints and incremental staffing cost.'),[selectedDoctors,setSelectedDoctors]=useState<number>(9),[question,setQuestion]=useState('What are the risks, trade-offs and checks before approval?');
  const [resourceOverride,setResourceOverride]=useState<Scenario['assumptions']|null>(null);
  const resources:Scenario['assumptions']=resourceOverride??{currentDoctors:summary?.department.activeDoctors??8,availableDoctors:summary?.department.availableDoctors??10,rooms:summary?.department.rooms??10,visitsPerDoctor:summary?.department.visitsPerDoctor??30,extraDoctorCost:summary?.department.extraDoctorCost??900000};
  const resourceFields:Array<{key:keyof Scenario['assumptions'];label:string;min:number;max:number}>=[{key:'currentDoctors',label:tr("Current doctors"),min:1,max:100},{key:'availableDoctors',label:tr("Available doctors"),min:1,max:100},{key:'rooms',label:tr("Available clinic rooms"),min:1,max:100},{key:'visitsPerDoctor',label:tr("Visits / doctor / day"),min:1,max:200},{key:'extraDoctorCost',label:tr("Cost per additional doctor (VND)"),min:0,max:100000000}];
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
  function resetPrivateState(){setAiSelection('auto');setSavedStudies([]);setSavedSource(null);setSavedAggregate(null);setAiSimulation(null);setSourceError('');planningDrafts.current={};calculatedPlans.current={};lastChartSource.current='aggregate';setChartState(null);setResourceOverride(null);setScenarios([]);setSelected(null);setForecast(null);setForecastLoading(false);setForecastError('');setResultKey(null);setDemandSource('history');setInsight(null);setAiStatus(null);setAiMessages([]);setError('');setNotice('');setTab('overview');setBusy(false);setSidebarOpen(false);}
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
  useEffect(()=>{
    if(tab!=='ai'||!token){if(!token)setSavedStudies([]);return;}
    let active=true;const expected=revision.current;
    request<SavedStudy[]>('/studies','GET',undefined,token).then(rows=>{if(active&&expected===revision.current){setSavedStudies(rows.filter(x=>x.kind==='PRIORITY'&&x.inputSnapshot?.timeModel===true));setSourceError('');}}).catch(()=>{if(active&&expected===revision.current)setSourceError('Saved planning records could not be loaded.');});
    return ()=>{active=false};
  },[tab,token]);
  async function doAction(action:(expected:number)=>Promise<void>){const expected=revision.current;setError('');setNotice('');setBusy(true);try{await action(expected)}catch(e){if(expected!==revision.current)return;if(e instanceof ApiError&&e.status===401){switchAccount()}else setError(e instanceof Error?e.message:'Action failed.')}finally{if(expected===revision.current)setBusy(false)}}
  function continueToDaily(){if(!allowedTabs.includes('capacity')||!forecastReady||!targetDay||!Number.isInteger(projectedDemand)||projectedDemand<0||projectedDemand>100000)return;planningDrafts.current.daily=forecastPlanningDraft(projectedDemand,targetDay,planningDrafts.current.daily);delete planningDrafts.current.shift;delete calculatedPlans.current.daily;delete calculatedPlans.current.shift;setAiSelection('auto');setAiSimulation(null);setAiMessages([]);setChartState(null);navigate('capacity');}
  function navigate(t:Tab){if(!allowedTabs.includes(t))return;setTab(t);setSidebarOpen(false);}
  // Automatic forecast uses the existing read-only API, never creates ForecastRun rows.
  // Ignore late responses when the date, source, history or active session changes.
  useEffect(()=>{
    if(tab!=='scenario'||demandSource!=='history'||!targetDay){setForecastLoading(false);return;}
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
    setSelected(s);setResultKey(key);setInsight(null);setAiSimulation(null);setAiSelection('auto');setSavedSource(null);setSavedAggregate(null);setAiMessages([]);setChartState(null);lastChartSource.current='aggregate';setReportOpen(false);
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
  async function selectScenario(s:Scenario){await doAction(async expected=>{const result=await request<Scenario>('/scenarios/'+s.id,'GET',undefined,token);if(expected!==revision.current)return;setDemandSource('manual');setBaseline(result.baselineDemand);setTitle(result.title);setTargetDay(result.targetDay.slice(0,10));setGrowth(result.growthPercent);setResourceOverride(result.assumptions);showResult(result,makeKey(result.title,result.targetDay.slice(0,10),'manual',result.baselineDemand,result.growthPercent,result.assumptions));setTab('scenario')});}
  const currentAggregate=resultStale?null:selected;
  const aggregateSource=(s:Scenario):CopilotSource=>({kind:'aggregate',input:{demand:s.demand,assumptions:s.assumptions}});
  const remembered=lastChartSource.current;
  const latestKind:ChartSource=(remembered==='aggregate'&&!currentAggregate||remembered==='daily'&&!calculatedPlans.current.daily||remembered==='shift'&&!calculatedPlans.current.shift)
    ?calculatedPlans.current.shift?'shift':calculatedPlans.current.daily?'daily':currentAggregate?'aggregate':'history':remembered;
  function sourceFor(key:string):CopilotSource|null{
    if(key==='auto')key=latestKind;
    if(key==='custom')return {kind:'custom'};
    if(key.startsWith('study:')||key.startsWith('scenario:'))return savedSource;
    if(key==='aggregate')return currentAggregate?aggregateSource(currentAggregate):null;
    if(key==='daily'||key==='shift'){const input=calculatedPlans.current[key];return input?{kind:'priority',input}:null;}
    if(key==='history'||key==='forecast')return forecast?{kind:'forecast',input:{targetDay:forecast.targetDay,predictedVisits:forecast.predictedVisits,model:forecast.model}}:null;
    return null;
  }
  const baseAiSource=sourceFor(aiSelection),activeAiSource=aiSimulation??baseAiSource;
  const sourceOptions:SourceOption[]=[
    {value:'auto',label:tr('Auto · Latest calculated plan')},
    ...(calculatedPlans.current.daily?[{value:'daily',label:tr('Latest Daily Planning')}]:[]),
    ...(calculatedPlans.current.shift?[{value:'shift',label:tr(calculatedPlans.current.shift.event?'Latest revised Shift Allocation':'Latest Shift Allocation')}]:[]),
    ...(currentAggregate?[{value:'aggregate',label:tr('Latest aggregate scenario')}]:[]),
    ...(forecast||summary?.daily.length?[{value:'history',label:tr('Forecast / Visit History')}]:[]),
    {value:'custom',label:tr('Custom Scenario')},
    ...savedStudies.map(x=>({value:'study:'+x.id,label:tr('Saved')+' · '+(x.inputSnapshot.event?tr('Reallocation'):x.inputSnapshot.mode==='daily'?tr('Daily Planning'):tr('Shift Allocation'))+' · '+x.name+' · '+x.createdAt.slice(0,10)})),
    ...scenarios.map(x=>({value:'scenario:'+x.id,label:tr('Saved')+' · '+x.title+' · '+x.targetDay.slice(0,10)}))
  ];
  function resetAiSimulation(){setAiSimulation(null);setChartState(null);}
  async function selectAiSource(key:string){
    if(busy)return;
    setAiSelection(key);setSavedSource(null);setSavedAggregate(null);setAiMessages([]);resetAiSimulation();setSourceError('');
    if(key.startsWith('study:')||key.startsWith('scenario:')){
      await doAction(async expected=>{
        if(key.startsWith('study:')){
          const record=await request<SavedStudy>('/studies/'+encodeURIComponent(key.slice(6)),'GET',undefined,token);
          if(expected!==revision.current)return;
          if(record.kind!=='PRIORITY'||!record.inputSnapshot?.timeModel)throw Error('Unsupported saved planning model.');
          setSavedSource({kind:'priority',input:record.inputSnapshot});
        }else{
          const record=await request<Scenario>('/scenarios/'+encodeURIComponent(key.slice(9)),'GET',undefined,token);
          if(expected!==revision.current)return;
          setSavedAggregate(record);setSavedSource(aggregateSource(record));
        }
      });
    }
  }
  function chartSourceOf(source:CopilotSource|null):ChartSource{
    return source?.kind==='priority'?source.input.mode:source?.kind==='aggregate'?'aggregate':'history';
  }
  async function chartContextFor(source:CopilotSource|null){
    let agg:Aggregate|null=aiSelection.startsWith('scenario:')?savedAggregate:currentAggregate;
    if(source?.kind==='aggregate'){
      const a=source.input;
      agg=await request<Aggregate>('/public/evaluate','POST',{title:agg?.title??'AI simulation',targetDay:agg?.targetDay.slice(0,10)??targetDay,baselineDemand:a.demand,growthPercent:0,...a.assumptions});
    }
    const history=summary?.daily??[];
    return {aggregate:agg,daily:source?.kind==='priority'&&source.input.mode==='daily'?source.input:calculatedPlans.current.daily,shift:source?.kind==='priority'&&source.input.mode==='shift'?source.input:calculatedPlans.current.shift,history,forecast:source?.kind==='forecast'?{targetDay:source.input.targetDay,predictedVisits:source.input.predictedVisits}:forecast};
  }
  function retainChartContext(output:Awaited<ReturnType<typeof buildChart>>,spec:ChartRequest){
    if(output.next){
      if(JSON.stringify(output.next)!==JSON.stringify(activeAiSource))setAiSimulation(output.next);
      setChartState({...output.state??spec,demandPercent:0,absoluteDemand:null,doctors:null,doctorDelta:0,rooms:null,roomDelta:0,productivityPercent:0,costPercent:0,windowIndex:-1,expand:false});
    }else setChartState(output.state??spec);
  }
  async function converseWithAi(){
    if(busy||question.trim().length<4)return;
    const prompt=question.trim(),lang=questionLanguage(prompt),vi=lang==='vi';
    const isReset=/\b(reset|restore original|quay ve|khoi phuc|dat lai)\b/.test(prompt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,''));
    const source=isReset?baseAiSource:activeAiSource;
    const fallback=chartSourceOf(source);
    const previous=chartState?.source===fallback?chartState:null;
    const parsedChart=chartCommand(prompt,previous,fallback);
    // A fresh question about productivity/urgency/reserves goes through the parameter interpreter.
    // Keep chart follow-ups for explicit visualization and presentation changes.
    const normalized=prompt.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
    const parameterEdit=/\d/.test(normalized)&&/\b(utilization|ty le huu dung|nang suat|productivity|minutes per|phut|visits per|luot\/|luot moi|luot kham\/|moi bac si|each doctor|per doctor|routine rate|urgent rate|reserve doctors|bac si du phong|uu tien|urgent|priority)\b/.test(normalized);
    const explicitChart=/\b(chart|graph|plot|infographic|bieu do|do thi|hinh anh|heatmap|radar|scatter|stacked|table|bang so sanh|ve)\b/.test(normalized);
    const useChart=!!parsedChart&&(!parameterEdit||!source||source.kind==='forecast')&&!isReset;
    await doAction(async expected=>{
      const id=Date.now()+aiMessages.length*2;
      const add=(message:Omit<AiMessage,'id'|'role'>)=>setAiMessages(previous=>[...previous.slice(-12),{id,role:'user',text:prompt},{id:id+1,role:'assistant',...message}]);
      try{
        if(isReset){
          resetAiSimulation();add({text:vi?'Đã quay về giả định gốc của nguồn đang chọn.':'Restored the original assumptions of the selected source.',language:lang});
        }else if(useChart&&parsedChart){
          const spec={...parsedChart,source:aiSelection==='auto'&&!aiSimulation?parsedChart.source:fallback};
          if(source?.kind==='custom')throw Error(vi?'Nhập giả định cho kịch bản riêng trước khi tạo biểu đồ.':'Create the custom scenario before generating a chart.');
          const output=await buildChart(spec,await chartContextFor(source),lang);
          if(expected!==revision.current)return;
          retainChartContext(output,spec);add({text:output.notes.join('\n'),visual:{...output.visual,language:lang},language:lang});
        }else if(!source){
          add({text:vi?'Chọn kế hoạch đã tính hoặc đã lưu, hoặc chọn Custom Scenario.':'Select a calculated or saved plan, or choose Custom Scenario.',language:lang});
        }else{
          const history=aiMessages.slice(-6).map(m=>({role:m.role,text:m.text.slice(0,500)}));
          const result=await request<CopilotAnswer>(isVisitor?'/public/copilot':'/ai/plan-converse','POST',{source,question:prompt,history},token||undefined);
          if(expected!==revision.current)return;
          if(result.next&&result.summary&&JSON.stringify(result.next)!==JSON.stringify(source))setAiSimulation(result.next);
          setChartState(null);
          let visual:AiMessage['visual'];
          if(result.comparison.length){
            visual={kind:'shortfall',format:'bar',title:vi?'So sánh năng suất và thiếu hụt':'Productivity and shortage comparison',source:sourceDetails(result.next??source,lang),unit:'visits',categoryLabel:vi?'Lượt/BS/8h':'Visits/doctor/8h',rows:result.comparison.map(x=>({label:String(x.rate),value:x.shortfall})),language:lang};
          }else if(explicitChart&&result.next&&result.summary&&result.next.kind!=='forecast'&&result.next.kind!=='custom'){
            const spec={...(parsedChart??chartDefaults(chartSourceOf(result.next))),source:chartSourceOf(result.next),demandPercent:0,absoluteDemand:null,doctors:null,doctorDelta:0,rooms:null,roomDelta:0,productivityPercent:0,costPercent:0,windowIndex:-1};
            const output=await buildChart(spec,await chartContextFor(result.next),lang);visual={...output.visual,language:lang};retainChartContext(output,spec);
          }
          if(expected!==revision.current)return;
          add({text:result.answer,visual,origin:result.source,language:result.language});
        }
      }catch(e){
        if(expected!==revision.current)return;
        const detail=e instanceof Error?e.message:'';
        add({text:vi?'Không thể thực hiện yêu cầu với nguồn và thông số hiện tại. Kiểm tra lại giới hạn hoặc chọn nguồn phù hợp.':detail||'Unable to analyze the selected source.',language:lang});
      }
      if(expected!==revision.current)return;
      setQuestion('');
      if(!isVisitor){const status=await request<{configured:boolean;remaining:number;dailyLimit:number}>('/ai/status','GET',undefined,token).catch(()=>null);if(expected===revision.current&&status)setAiStatus(status);}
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
    downloadCsv('vinmec-dss-scenario-history.csv',rows);
  }
  function downloadReport(){if(!selected)return;doAction(async expected=>{const r=isPreview?selected:await request<object>('/reports/'+selected.id,'GET',undefined,token);if(expected!==revision.current)return;const blob=new Blob([JSON.stringify(r,null,2)],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`dss-report-${selected.id.slice(0,8)}.json`;a.click();URL.revokeObjectURL(url);setReportOpen(true)});}
  if(showLogin)return <StaffLogin onLogin={login} onBack={publicPreview}/>;
  const nav:[Tab,string,ReactNode][]=[
    ['overview','Dashboard',<BarChart3 size={18}/>],
    ['scenario','Demand Forecasting',<GitBranch size={18}/>],
    ['capacity','Daily Planning',<SlidersHorizontal size={18}/>],
    ['shifts','Shift Allocation',<CalendarClock size={18}/>],
    ['ai','AI Advisor',<BrainCircuit size={18}/>],
    ...(!isVisitor?[
      ['studies','Decision Review',<ClipboardCheck size={18}/>] as [Tab,string,ReactNode],
      ['history','Decision History',<ClipboardCheck size={18}/>] as [Tab,string,ReactNode]
    ]:[]),
    ['data','Visit History',<Database size={18}/>],
    ['methodology','Methods & Models',<FileText size={18}/>]
  ];
  const navGroups:{label:string;tabs:Tab[]}[]=[{label:tr("OVERVIEW"),tabs:['overview']},{label:tr("PLANNING"),tabs:['scenario','capacity','shifts','ai']},{label:tr("DECISIONS"),tabs:['studies','history']},{label:tr("DATA & METHODS"),tabs:['data','methodology']}];
  return <div className="app-shell v05">
    {sidebarOpen&&<button type="button" className="sidebar-backdrop" aria-label={tr("Close menu")} onClick={()=>setSidebarOpen(false)}/>}
    <aside id="dss-sidebar" className={'sidebar '+(sidebarOpen?'sidebar-open':'')}>
      <div className="brand vinmec-brand"><img src="/vietduc-logo.svg" alt="Viet Duc"/><span><strong>VIET DUC DSS</strong><small>{tr("Resource planning")}</small></span></div>
      <div className="side-label">{session.user.role==='DEMO'?tr('DEMO WORKSPACE'):isVisitor?tr('PUBLIC ACCESS'):session.user.name.toUpperCase()}</div>
      <nav aria-label={tr("Modules")}>{navGroups.map(group=>{const items=nav.filter(([key])=>group.tabs.includes(key)&&allowedTabs.includes(key));return items.length?<div className="vd-nav-group" key={group.label}><div className="vd-nav-label">{tr(group.label)}</div>{items.map(([k,label,icon])=>
        <button key={k} className={'nav-item '+(tab===k?'active':'')} aria-current={tab===k?'page':undefined} onClick={()=>navigate(k)} type="button">{icon}<span>{tr(label)}</span></button>
      )}</div>:null;})}</nav>
      <div className="side-spacer"/>
      <div className="side-dataset"><ShieldCheck size={18}/><div><strong>{tr("Synthetic data")}</strong></div></div>
      <div className="side-account">
        <div className="side-account-info"><span className="avatar"><UserRound size={16}/></span><div><strong>{session.user.name}</strong><small>{isVisitor?tr('Public preview'):tr(session.user.role)}</small>{!isVisitor&&<small className="side-email" title={session.user.email}>{session.user.email}</small>}</div></div>
        <button type="button" className="account-action" onClick={switchAccount}><LogOut size={16}/><span>{isVisitor?tr("Staff sign-in"):tr("Switch role / Sign out")}</span><ArrowRight size={14}/></button>
        {!isVisitor&&<button type="button" className="public-action" onClick={publicPreview}>{tr("Public preview")}</button>}
      </div>
    </aside>
    <div className="workspace">
      <header className="topbar"><div className="breadcrumb">INS3070 <ChevronRight size={13}/> <strong>{tr("Decision Support System")}</strong></div>
        <div className="top-actions"><LanguageSwitch/><span className="dss-tag blue">{tr("Synthetic data")}</span><button type="button" className="top-account" onClick={switchAccount}><LogOut size={15}/>{isVisitor?tr("Sign in"):tr("Switch account")}</button><button type="button" className="mobile-menu" onClick={()=>setSidebarOpen(o=>!o)} aria-label={sidebarOpen?tr("Close menu"):tr("Open menu")} aria-expanded={sidebarOpen} aria-controls="dss-sidebar">☰</button></div>
      </header>
      <main className="main" key={tab}><div className="page-head"><div>
        <h1>{tab==='overview'?tr("Outpatient Operations"):tab==='scenario'?tr("Demand Forecasting"):tab==='capacity'?tr("Daily Planning"):tab==='shifts'?tr("Shift Allocation"):tab==='studies'?tr("Analysis & Review"):tab==='history'?tr("Decision Records"):tab==='ai'?tr("AI Advisor"):tab==='data'?tr("Visit History"):tr("Methods & Models")}</h1>
        </div><Pill kind="info">{tr(isVisitor?'PREVIEW':session.user.role)}</Pill></div>
  {error&&<div className="alert error"><AlertCircle size={17}/>{tr(error)}<button onClick={()=>setError('')} className="close-alert">×</button></div>}{notice&&<div className="alert success"><CheckCircle2 size={17}/>{tr(notice)}<button onClick={()=>setNotice('')} className="close-alert">×</button></div>}
  {session.user.role!=='ADMIN'&&(['overview','scenario','capacity','shifts','studies'] as Tab[]).includes(tab)&&<WorkflowGuide role={session.user.role} current={tab} hasScenario={!!selected&&!resultStale} hasDecision={!!selected?.decision&&!resultStale} onNavigate={navigate}/>}
  {tab==='overview'&&<OperationsDashboard summary={summary} quality={forecastQuality} scenarios={scenarios} isVisitor={isVisitor}
    onScenario={()=>navigate('scenario')} onPlanning={()=>navigate(allowedTabs.includes('capacity')?'capacity':'studies')} onHistory={()=>navigate('history')}
    onRefresh={()=>void doAction(async expected=>{await refresh(token,expected);if(expected===revision.current)setNotice('Data refreshed.');})}
    onSelect={item=>{const full=scenarios.find(s=>s.id===item.id);if(full)void selectScenario(full)}}/>}
  {tab==='data'&&allowedTabs.includes('data')&&<HistoricalVisitsPanel token={token} role={session.user.role} onChanged={async()=>{const expected=revision.current;setForecast(null);setHistoryVersion(v=>v+1);await refresh(token,expected);const q=await request<ForecastQuality>('/public/forecast-quality');if(expected===revision.current)setForecastQuality(q);}}/>}
  {tab==='capacity'&&<PriorityPlanning onCalculated={p=>{calculatedPlans.current.daily=p;lastChartSource.current='daily';setAiSelection('auto');setAiSimulation(null);setAiMessages([]);setChartState(null);}} mode="daily" draft={planningDrafts.current.daily} onDraft={d=>{planningDrafts.current.daily=d;}} onContinue={d=>{planningDrafts.current.shift=d;navigate('shifts');}} token={session.user.role==='ADMIN'?'':token} onSaved={()=>navigate('studies')}/>}
  {tab==='shifts'&&<PriorityPlanning onCalculated={p=>{calculatedPlans.current.shift=p;lastChartSource.current='shift';setAiSelection('auto');setAiSimulation(null);setAiMessages([]);setChartState(null);}} mode="shift" draft={planningDrafts.current.shift} onDraft={d=>{planningDrafts.current.shift=d;}} token={session.user.role==='ADMIN'?'':token} onSaved={()=>navigate('studies')}/>}

  {tab==='studies'&&!isVisitor&&<StudiesInbox token={token} role={session.user.role}/>}
  {tab==='ai'&&<AiWorkspace
    selection={aiSelection} sourceOptions={sourceOptions} source={activeAiSource} sourceError={sourceError} simulated={!!aiSimulation} onResetSource={resetAiSimulation} onSource={key=>void selectAiSource(key)}
    chartState={chartState} chartSources={{aggregate:!!currentAggregate||activeAiSource?.kind==='aggregate',daily:!!calculatedPlans.current.daily||activeAiSource?.kind==='priority'&&activeAiSource.input.mode==='daily',shift:!!calculatedPlans.current.shift||activeAiSource?.kind==='priority'&&activeAiSource.input.mode==='shift',history:!!summary?.daily.length}} messages={aiMessages} status={aiStatus}
    visitor={isVisitor} busy={busy} question={question} onQuestion={setQuestion}
    onAnalyze={()=>void converseWithAi()}
    onClear={()=>{setAiMessages([]);resetAiSimulation();}}
    onScenario={()=>navigate('scenario')} onLogin={switchAccount}/>}
  {tab==='scenario'&&<div className="two-col forecast-workspace"><div className="left-stack"><form className="card panel" onSubmit={runScenario}>
    <div className="panel-head"><div><h2>{tr("STEP 1 · FORECAST")}</h2><p className="muted">{tr("Weekday Mean (4) · Moving Average (7) · What-if Analysis")}</p></div><CalendarClock size={19} className="muted"/></div>
    <fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}>
      <div className="field-grid">
        <div className="fullfield micro">{tr("1 · SCENARIO DETAILS")}</div>
        <label className="field fullfield">{tr("Scenario name")}<input value={title} maxLength={100} onChange={e=>setTitle(e.target.value)} required/></label>
        <label className="field fullfield">{demandSource==='history'?tr("Forecast date"):tr("Planning date")}<input type="date" value={targetDay} onChange={e=>{setForecast(null);setForecastError('');setTargetDay(e.target.value)}} required/></label>
        <div className="fullfield micro">{tr("2 · DEMAND INPUT")}</div>
        <label className="field fullfield">{tr("Baseline demand source")}<select value={demandSource} onChange={e=>changeDemandSource(e.target.value as 'history'|'manual')}><option value="history">{tr("Forecast from historical data")}</option><option value="manual">{tr("Enter expected visits manually")}</option></select></label>
        {demandSource==='history'?<div className="forecast-result fullfield">
          {forecastReady&&forecast?<><div role="status"><strong>{tr("Forecast demand:")} {forecast.predictedVisits} {tr("visits")}</strong><small>{tr("Model:")} {forecast.model==='WEEKDAY_MEAN_4'?tr("Weekday Mean (4)"):tr("Moving Average (7)")} · {forecast.trainingDays} {tr("days of data")}</small></div><ForecastEvidence forecast={forecast}/></>:forecastError?<><strong>{tr(forecastError)}</strong><button type="button" className="secondary" onClick={()=>{setForecastError('');setForecastLoading(true);setHistoryVersion(v=>v+1)}}>{tr("Retry forecast")}</button></>:<small>{targetDay?tr("Forecasting from history…"):tr("Select a forecast date.")}</small>}
        </div>:<label className="field fullfield">{tr("Baseline visits")}<input type="number" min={0} max={100000} step={1} required value={Number.isFinite(baseline)?baseline:''} onChange={e=>setBaseline(e.target.value===''?NaN:Number(e.target.value))}/></label>}
        <div className="fullfield micro">{tr("3 · WHAT-IF ADJUSTMENT")}</div>
        <label className="field fullfield">{tr("Demand change")} <span className="range-value">{growth>0?'+':''}{growth}%</span><input type="range" min={-50} max={100} step={1} value={growth} onChange={e=>setGrowth(Number(e.target.value))}/><div className="range-hints"><span>-50%</span><span>+100%</span></div></label>
        <details className="fullfield resource-config"><summary>{tr("Advanced · Aggregate staffing comparison")} <span>{Math.min(resources.availableDoctors,resources.rooms)} {tr("doctors max")}</span></summary><div className="field-grid resource-fields">{resourceFields.map(({key,label,min,max})=><label key={key} className="field">{tr(label)}<input type="number" min={min} max={max} step={1} required value={Number.isFinite(resources[key])?resources[key]:''} onChange={e=>setResourceOverride({...resources,[key]:e.target.value===''?NaN:Number(e.target.value)})}/></label>)}<button type="button" className="secondary" onClick={()=>setResourceOverride(null)}>{tr("Reset resources")}</button>{allowedTabs.includes('capacity')&&<button type="submit" className="secondary fullfield" disabled={busy||!canAnalyze}>{busy?<Loader2 size={16} className="spin"/>:null}{tr('Compare aggregate staffing options')}</button>}<p className="tiny muted fullfield">{tr('Model: Weighted Scoring · Aggregate only')}</p></div></details>
        {!resourceValid&&<p className="fullfield alert error" role="status">{tr("Enter valid resources. Current doctors cannot exceed available doctors or rooms.")}</p>}
      </div>
      <div className="estimate"><span>{tr("Projected demand")}</span><strong>{forecastReady&&Number.isFinite(projectedDemand)?projectedDemand+' visits':'—'}</strong></div>
      {forecastReady&&Number.isFinite(projectedDemand)&&<p className="tiny muted">{effectiveBaseline} {tr("baseline visits")} {growth>=0?'+':'−'} {Math.abs(projectedDemand-effectiveBaseline)} {tr("adjusted visits.")}</p>}
      <div className="vd-forecast-actions">{allowedTabs.includes('capacity')&&<button type="button" className="primary" disabled={busy||!forecastReady||!targetDay||!Number.isInteger(projectedDemand)||projectedDemand<0||projectedDemand>100000} onClick={continueToDaily}>{tr('Use projected demand in Daily Planning')} <ArrowRight size={16}/></button>}{!allowedTabs.includes('capacity')&&<button type="submit" className="primary" disabled={busy||!canAnalyze}>{busy?<Loader2 size={16} className="spin"/>:null} {tr('Compare aggregate staffing options')}</button>}</div>
      
    </fieldset>
  </form></div>
  <div className="right-stack">{selected?<><article className="card panel analysis" key={selected.id+selected.createdAt}><div className="panel-head"><div><div className="micro">{tr("RESULTS & RECOMMENDATION")}</div><h2>{selected.title}</h2><p className="muted">{tr("Demand")} {selected.demand} {tr("visits ·")} {selected.targetDay.slice(0,10)}</p></div><Pill kind={selected.decision?.action==='APPROVED'?'good':selected.decision?.action==='REJECTED'?'bad':'neutral'}>{tr(resultStale?'RECALCULATE':isPreview?'UNSAVED':selected.decision?.action??'PENDING')}</Pill></div>
  {resultStale&&<p className="alert error" role="status">{tr("Inputs changed. Recalculate to refresh the results.")}</p>}
  <div className="recommendation"><ShieldCheck size={19}/><div><strong>{selected.recommendation.recommended?selected.recommendation.recommended.doctors===selected.assumptions.currentDoctors?'Retain '+selected.assumptions.currentDoctors+' doctors':'Recommended '+selected.recommendation.recommended.doctors+' doctors':tr("No feasible option")}</strong><p>{selected.recommendation.recommended?selected.recommendation.recommended.gap?'Shortfall: '+selected.recommendation.recommended.gap+' visits under current assumptions.':'Demand covered; spare capacity: '+selected.recommendation.recommended.surplus+' visits; additional cost '+money(selected.recommendation.recommended.addedCostVnd)+'.':tr("Review staffing and room limits.")}</p></div></div>
  <div className="scenario-options-header"><strong>{tr("Staffing alternatives")}</strong><span>{selected.alternatives.length} {tr("evaluated")}</span></div><div className="table-wrap scenario-options"><table><thead><tr><th>{tr("Doctors")}</th><th>{tr("Capacity")}</th><th>{tr("Shortfall")}</th><th>{tr("Added cost")}</th><th>{tr("Status")}</th></tr></thead><tbody>{selected.alternatives.map(a=><tr key={a.doctors} className={a.doctors===selected.recommendation.recommended?.doctors?'highlight-row':''}><td><strong>{a.doctors}</strong>{a.doctors===selected.recommendation.recommended?.doctors&&<span className="subcell">{tr("Recommended")}</span>}</td><td>{a.capacity}</td><td className={a.gap?'red':'green'}>{a.gap}</td><td>{money(a.addedCostVnd)}</td><td><Pill kind={!a.eligible?'bad':a.servesDemand?'good':'neutral'}>{!a.eligible?tr("Infeasible"):a.servesDemand?tr("Demand covered"):tr("Capacity shortfall")}</Pill></td></tr>)}</tbody></table></div><ScenarioCapacityChart alternatives={selected.alternatives} demand={selected.demand} recommendedDoctors={selected.recommendation.recommended?.doctors??null}/><details className="method"><summary>{tr("Model: Weighted Scoring")}</summary><p>{selected.recommendation.criteria}</p></details><div className="button-row">{isPreview&&!isVisitor&&session.user.role!=='ADMIN'&&<button className="primary" type="button" disabled={busy||!canSave} onClick={()=>void saveScenario()}><ClipboardCheck size={15}/> {tr("Save scenario")}</button>}<button className="secondary" type="button" disabled={busy||resultStale} onClick={downloadReport}><FileText size={15}/> {tr("Export JSON")}</button></div>
  {isPreview&&<p className="tiny muted">{isVisitor?tr("Public preview · Sign in to save."):session.user.role==='ADMIN'?tr("Admin can preview only; saving and approval are restricted."):'Save for review; results are recalculated on save.'}</p>}
  {reportOpen&&<small className="muted">{isPreview?tr("Unsaved preview exported."):'Saved scenario exported.'}</small>}</article>
  {!isPreview&&!resultStale&&<article className="card panel"><h2>{tr("Management Decision")}</h2>{selected.decision?<div className="decision-record"><Pill kind={selected.decision.action==='APPROVED'?'good':'bad'}>{tr(selected.decision.action)}</Pill><p>{selected.decision.rationale}</p><small>{tr("Recorded by")} {selected.decision.actor?.name||tr("Manager")} · {new Date(selected.decision.createdAt).toLocaleString()}</small></div>:<><p className="muted">{isVisitor?tr("Preview only. Sign in as Manager to save and approve."):tr("Manager or Demo can approve or reject once.")}</p><label className="field">{tr("Option for approval")}<select value={selectedDoctors} onChange={e=>setSelectedDoctors(Number(e.target.value))}>{selected.alternatives.filter(a=>a.eligible).map(a=><option key={a.doctors} value={a.doctors}>{a.doctors} doctors · {a.capacity} {tr("visits")}</option>)}</select></label><label className="field">{tr("Decision rationale")}<textarea value={rationale} maxLength={500} minLength={10} rows={3} onChange={e=>setRationale(e.target.value)}/></label><div className="button-row"><button className="secondary danger" type="button" onClick={()=>decide('REJECTED')} disabled={busy||!canApprove}>{tr("Reject")}</button><button className="primary" onClick={()=>decide('APPROVED')} disabled={busy||!canApprove||!selected.alternatives.some(a=>a.eligible)}>{tr("Approve option")}</button></div></>}</article>}
  {!resultStale&&(!isPreview||isVisitor)&&<details className="card panel ai-advisor optional-advisor"><summary><Sparkles size={17}/><span>{tr("Additional Advisory")}</span><small>{tr("Optional")}</small></summary><div className="advisor-body">
    <div className="panel-head"><p className="muted">{tr("Model: LLM Advisory")}</p>{allowedTabs.includes('ai')&&<button type="button" className="secondary" onClick={()=>navigate('ai')}>{tr("Open advisor")} <ArrowRight size={14}/></button>}</div>
    <div className="ai-status"><span className={'dss-tag '+(isVisitor?'neutral':aiStatus?.configured?'good':'warn')}>{isVisitor?tr("Public explanation"):aiStatus?.configured?tr("AI configured"):tr("API key not confirmed")}</span>{aiStatus?.configured&&<small>{aiStatus.remaining}/{aiStatus.dailyLimit} {tr("AI calls remaining today (system-wide)")}</small>}</div>
    <label className="field">{tr("What would you like to assess?")}<textarea rows={2} value={question} maxLength={400} onChange={e=>setQuestion(e.target.value)}/></label>
    <div className="ai-question-row">{['Is there a capacity shortfall risk?','What are the staffing and cost trade-offs?','What should be verified before approval?'].map(q=><button key={q} type="button" className="ai-prompt" onClick={()=>setQuestion(q)}>{tr(q)}</button>)}</div>
    <button type="button" className="primary" disabled={busy} onClick={generateInsight}><Sparkles size={15}/>{busy?tr("Analyzing…"):isVisitor?tr("View explanation"):tr("Run advisory")}</button>
    {insight&&<div className="insight" aria-live="polite"><div className="insight-head"><Pill kind={insight.source==='OPENAI'?'info':'neutral'}>{insight.source==='OPENAI'?tr("OpenAI · Advisory"):tr("DSS · Rule-based fallback")}</Pill>{insight.reason&&<small>{insight.reason}</small>}</div>
      <div className="ai-output">{insight.text.split('\n').filter(Boolean).map((line,i)=><p key={i}>{line}</p>)}</div>
      {insight.evidence&&<div className="ai-evidence"><strong>{tr("DSS evidence")}</strong><span>Demand: {insight.evidence.demand} visits · Option: {insight.evidence.recommended?.doctors??'—'} {tr("doctors")}</span><details className="method"><summary>{tr("Data limitations")}</summary>{insight.evidence.warnings.map((w,i)=><small key={i}>{w}</small>)}</details></div>}
      </div>}
  </div></details>}
</>:<article className="card panel empty-state"><Activity size={40}/><h2>{tr("Optional aggregate comparison")}</h2><p>{tr("Model: Weighted Scoring (optional)")}</p></article>}</div><div className="forecast-history"><HistoricalVisitsPanel token={token} role={session.user.role} onChanged={async()=>{const expected=revision.current;setForecast(null);setForecastError('');setHistoryVersion(v=>v+1);await refresh(token,expected);const updated=await request<ForecastQuality>('/public/forecast-quality');if(expected===revision.current)setForecastQuality(updated);}}/></div></div>}
  {tab==='history'&&<div className="card panel"><div className="panel-head history-heading"><div><h2>{tr("Saved Scenarios")}</h2></div><button className="secondary" type="button" onClick={exportHistoryCsv} disabled={!filteredScenarios.length}><Download size={15}/> {tr("Export CSV")}</button></div>
  <div className="history-toolbar"><label className="history-search"><Search size={16}/><input aria-label={tr("Search scenarios")} value={historySearch} onChange={e=>setHistorySearch(e.target.value)} placeholder={tr("Search name, date or author…")} /></label><label className="history-filter"><Filter size={16}/><select aria-label={tr("Filter decision status")} value={historyStatus} onChange={e=>setHistoryStatus(e.target.value)}><option value="ALL">{tr("All")}</option><option value="PENDING">{tr("Pending")}</option><option value="APPROVED">{tr("Approved")}</option><option value="REJECTED">{tr("Rejected")}</option></select></label><span className="history-count">{filteredScenarios.length} / {scenarios.length} {tr("scenarios")}</span></div>
  {filteredScenarios.length?<div className="table-wrap"><table><thead><tr><th>{tr("Scenario")}</th><th>{tr("Planning date")}</th><th>{tr("Demand")}</th><th>{tr("Author")}</th><th>{tr("Decision")}</th></tr></thead><tbody>{filteredScenarios.map(s=><tr className="click-row" onClick={()=>selectScenario(s)} key={s.id}><td><strong>{s.title}</strong><span className="subcell">{s.id.slice(0,8)}</span></td><td>{s.targetDay.slice(0,10)}</td><td>{s.demand}</td><td>{s.author?.name||'—'}</td><td><Pill kind={s.decision?.action==='APPROVED'?'good':s.decision?.action==='REJECTED'?'bad':'neutral'}>{tr(s.decision?.action||'PENDING')}</Pill></td></tr>)}</tbody></table></div>:<div className="empty">{scenarios.length?tr("No matching scenarios."):tr("No saved scenarios.")}</div>}</div>}
  {tab==='methodology'&&<><ForecastQualityCard quality={forecastQuality}/><ForecastComparisonPanel/><ModelCatalog/><details className="card panel method"><summary>{tr("Scope and methodology")}</summary><div className="methods-grid"><article className="card panel"><h2>{tr("01. Scope")}</h2><p>{tr("This prototype addresses outpatient demand and staffing capacity only. It does not replace HIS or EMR, prescribe treatment, or connect to any Viet Duc infrastructure.")}</p><h2>{tr("02. Forecasting baseline")}</h2><p>{tr("Demand forecast uses the mean of the previous four matching weekdays; if insufficient observations exist, it uses the most recent seven recorded days. Historical data are synthetic and seeded reproducibly.")}</p><h2>{tr("03. What-if analysis")}</h2><p>Demand = rounded baseline × (1 + growth rate). Capacity = doctors × assumed daily visits per doctor. Gap = max(0, demand − capacity). Eligibility requires available doctors and room capacity.</p><h2>{tr("04. Legacy scenario ranking")}</h2><p>{tr("Eligible alternatives covering demand outrank alternatives with capacity shortages. Within each group, score penalizes shortfall, extra staff and unused capacity. The score is illustrative, not a validated hospital optimization model.")}</p></article><article className="card panel"><h2>{tr("Data governance and limitations")}</h2><div className="policy"><ShieldCheck size={19}/><div><strong>{tr("Synthetic records only")}</strong><p>{tr("No patient identifier, real schedule or clinical record is stored.")}</p></div></div><div className="policy"><ShieldCheck size={19}/><div><strong>{tr("Human-in-the-loop")}</strong><p>{tr("Only the Manager can approve or reject an alternative. Admin cannot approve decisions.")}</p></div></div><div className="policy"><ShieldCheck size={19}/><div><strong>{tr("AI is advisory")}</strong><p>{tr("OpenAI receives aggregated scenario facts, not individual medical records. Its responses do not replace numerical calculations.")}</p></div></div><div className="policy"><ShieldCheck size={19}/><div><strong>{tr("Academic context")}</strong><p>{tr("Architecture, assumptions, costs and outcomes are hypothetical. This is not an official product or an actual Viet Duc pilot.")}</p></div></div></article></div></details></>}
  </main><footer>{tr("INS3070 · Independent academic prototype · Not an official Viet Duc system")}</footer></div></div>
}