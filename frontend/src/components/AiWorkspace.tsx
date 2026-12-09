import {useEffect,useRef,useState} from 'react';
import {tr} from '../lib/i18n';
import {BrainCircuit,ShieldCheck,ArrowRight,AlertTriangle,UserRound,Lightbulb,Calculator,Send,Clock3,Database,BarChart3,RotateCcw,Plus,ChevronDown,TrendingUp,FileText} from 'lucide-react';
import AiVisual from './AiVisual';
import {type ChartRequest,type ChartSource} from '../lib/chart.request';
import {sourceDetails,type CopilotSource,type SourceOption} from '../lib/copilot';
import {useLanguage,translateFor} from '../lib/i18n';
import type {AiMessage,AiPreview} from '../lib/ai.types';

type AiStatus={configured:boolean;remaining:number;dailyLimit:number};
type Props={
  selection:string;sourceOptions:SourceOption[];source:CopilotSource|null;sourceError:string;simulated:boolean;messages:AiMessage[];status:AiStatus|null;
  visitor:boolean;busy:boolean;question:string;chartState:ChartRequest|null;chartSources:Record<ChartSource,boolean>;
  onQuestion:(value:string)=>void;onSource:(id:string)=>void;onResetSource:()=>void;onAnalyze:()=>void;
  onScenario:()=>void;onLogin:()=>void;onClear:()=>void;
};
const presetQuestions=[
  'If demand increases by 20%, how many doctors are needed?',
  'Which option balances cost and capacity?',
  'What is the main overload risk in this scenario?',
  'Summarize the scenario for manager review.',
  'Create a capacity versus demand chart.',
  'Create a staffing cost chart.',
  'Create a shortfall chart.',
  'Create a decision infographic.',
  'Create a chart comparing 9 options.',
  'Increase demand by 20%.',
  'Show top 5 cheapest options.',
  'Switch to line chart.',
  'Create a scatter chart of cost versus shortfall.',
  'Create a Daily Planning heatmap.',
  'Create a Shift Allocation stacked chart.'
];
const reasonText:Record<string,string>={
  NOT_CONFIGURED:'OPENAI_API_KEY is not configured.',
  DISABLED:'AI is disabled by configuration.',
  LIMIT_REACHED:'AI call limit reached.',
  MODEL_UNAVAILABLE:'AI service unavailable.',
  UNVERIFIED_RESPONSE:'Invalid AI response; using DSS fallback.',
  RULE_BASED:'DSS rule-based explanation.',
  MODEL_RESPONSE:'OpenAI explanation based on DSS evidence.',
  PUBLIC_PREVIEW:'Public preview uses rule-based explanations only.'
};
const vn=(n:number)=>new Intl.NumberFormat('en-GB').format(n);
function Preview({data}:{data:AiPreview}){
  return <div className="ai-simulation" aria-label={tr("DSS simulation results")}>
    <div className="ai-simulation-head"><Calculator size={17}/><div><strong>{tr("DSS What-if Results")}</strong><small>{tr("What-if Analysis · Unsaved")}</small></div></div>
    <div className="ai-simulation-metrics">
      <div><span>{tr("Original demand")}</span><strong>{vn(data.originalDemand)} {tr("visits")}</strong></div>
      <div><span>{tr("Projected demand")}</span><strong>{vn(data.projectedDemand)} {tr("visits")}</strong></div>
      <div><span>{tr("Top-ranked option")}</span><strong>{data.recommended?data.recommended.doctors+' doctors':tr("No feasible option")}</strong></div>
    </div>
    <div className="table-wrap"><table><thead><tr><th>{tr("Doctors")}</th><th>{tr("Capacity")}</th><th>{tr("Shortfall")}</th><th>{tr("Added cost")}</th><th>{tr("Feasible")}</th></tr></thead>
      <tbody>{data.alternatives.map(a=><tr key={a.doctors} className={a.doctors===data.recommended?.doctors?'highlight-row':''}>
        <td><strong>{a.doctors}</strong></td><td>{vn(a.capacity)}</td><td>{vn(a.gap)}</td><td>{vn(a.addedCostVnd)} ₫</td><td>{a.eligible?tr("Yes"):tr("Infeasible")}</td>
      </tr>)}</tbody></table></div>
    {data.requestedOption&&<p className="ai-requested">{tr("Requested staffing option:")} <strong>{data.requestedOption.doctors} {tr("doctors")}</strong>, capacity {vn(data.requestedOption.capacity)} visits, {data.requestedOption.eligible?tr("within limits"):'exceeds staffing or room limits'}.</p>}
  </div>;
}
export default function AiWorkspace({selection,sourceOptions,source,sourceError,simulated,messages,status,visitor,busy,question,chartState,chartSources,onQuestion,onSource,onResetSource,onAnalyze,onScenario,onLogin,onClear}:Props){
  const language=useLanguage(),vi=language==='vi';
  const available=!!source||Object.values(chartSources).some(Boolean);
  const ready=available&&!busy&&question.trim().length>=4;
  const [toolsOpen,setToolsOpen]=useState(false);
  const thread=useRef<HTMLDivElement>(null),composer=useRef<HTMLTextAreaElement>(null);
  useEffect(()=>{if(thread.current)thread.current.scrollTop=thread.current.scrollHeight;},[messages.length,busy]);
  const sourceNames:Record<ChartSource,string>={aggregate:'Aggregate scenario',daily:'Daily Planning',shift:'Shift Allocation',history:'Visit History'};
  const choosePrompt=(q:string)=>{onQuestion(q);composer.current?.focus();};
  const customExample=vi?'Tổng lượt khám = 132, ưu tiên = 12, bác sĩ khả dụng = 10, dự phòng = 2, phòng khám = 10, khám thường 15 phút, khám ưu tiên 25 phút, tỷ lệ hữu dụng 90%, bác sĩ tham chiếu = 8, chi phí tăng thêm = 900000, dự phòng tối thiểu = 1.':'Total visits = 132, urgent = 12, available doctors = 10, reserve doctors = 2, rooms = 10, routine 15 minutes, urgent 25 minutes, utilization 90%, reference doctors = 8, extra cost = 900000, minimum reserve = 1.';
  const prompts=source?.kind==='custom'?[
    {icon:Calculator,title:'Custom example',question:customExample},
    {icon:FileText,title:'Required assumptions',question:vi?'Cần nhập những thông số nào cho kịch bản riêng?':'What assumptions are required for a custom scenario?'}
  ]:source?.kind==='forecast'||!source?[
    {icon:BarChart3,title:'Demand chart',question:vi?'Tạo biểu đồ nhu cầu từ lịch sử và dự báo.':'Create a demand chart from visit history and forecast.'},
    {icon:FileText,title:'Explain forecast',question:vi?'Giải thích kết quả dự báo.':'Explain the forecast.'}
  ]:[
    {icon:TrendingUp,title:'Test demand +20%',question:tr(presetQuestions[0])},
    {icon:Calculator,title:'Compare cost and capacity',question:tr(presetQuestions[1])},
    {icon:BarChart3,title:'Staffing chart',question:tr(presetQuestions[4])},
    {icon:ShieldCheck,title:'Review risks',question:tr(presetQuestions[2])}
  ];
  const a=source?.kind==='priority'?source.input:null;
  const metrics=a?[
    {label:'Demand',value:vn(a.windows.reduce((n,w)=>n+w.routine+w.urgent,0)),unit:tr('visits')},
    {label:'Available doctors',value:vn(a.availableDoctors),unit:''},
    {label:'Productivity',value:a.routineMinutes+' / '+a.urgentMinutes,unit:vi?'phút/lượt':'min/visit'},
    {label:'Utilization',value:a.utilization+'%',unit:''}
  ]:source?.kind==='aggregate'?[
    {label:'Demand',value:vn(source.input.demand),unit:tr('visits')},
    {label:'Available doctors',value:vn(source.input.assumptions.availableDoctors),unit:''},
    {label:'Productivity',value:String(source.input.assumptions.visitsPerDoctor),unit:vi?'lượt/BS/ngày':'visits/doctor/day'}
  ]:source?.kind==='forecast'?[{label:'Forecast demand',value:vn(source.input.predictedVisits),unit:tr('visits')},{label:'Date',value:source.input.targetDay,unit:''}]:[];
  const sourceTitle=a?tr(a.event?'Reallocation':a.mode==='daily'?'Daily Planning':'Shift Allocation'):source?.kind==='aggregate'?tr('Aggregate scenario'):source?.kind==='forecast'?tr('Forecast'):source?.kind==='custom'?tr('Custom Scenario'):tr('No scenario selected.');
  const sourceSub=a?[tr(a.specialty),a.targetDate].filter(Boolean).join(' · '):source?.kind==='forecast'?source.input.model:source?.kind==='custom'?tr('Enter explicit assumptions; no default productivity.'):'';
  return <div className="ai-workspace ai-copilot">
    <section className="card ai-copilot-shell">
      <header className="copilot-top">
        <div className="copilot-identity"><div className="copilot-mark"><BrainCircuit size={24}/></div><div><h2>{tr("AI Advisor")}</h2><p>LLM Advisory + DSS Engine</p></div></div>
        <div className="copilot-top-actions"><div className="copilot-status"><span className={'copilot-dot '+(!visitor&&status?.configured?'online':'')}/><span>{visitor?tr('Rule-based preview'):status?.configured?tr('AI configured'):tr('AI configuration unconfirmed')}</span>{!visitor&&status?.configured&&<small>{status.remaining}/{status.dailyLimit}</small>}</div><button className="secondary copilot-new" type="button" disabled={busy||(!messages.length&&!simulated)} onClick={()=>{onClear();onQuestion('');setToolsOpen(false);composer.current?.focus();}}><Plus size={16}/>{tr('New conversation')}</button></div>
      </header>
      <div className="copilot-context">
        <label className="copilot-source-picker"><span><Database size={15}/>{tr('Analysis source')}</span><select value={selection} disabled={busy} onChange={e=>onSource(e.target.value)}>{sourceOptions.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
        <div className="copilot-context-main">
          <div className="copilot-source-heading"><div><small>{tr(simulated?'Simulation context':'Selected source')}</small><strong>{sourceTitle}</strong>{sourceSub&&<span>{sourceSub}</span>}</div>{simulated&&<button type="button" className="copilot-reset secondary" disabled={busy} onClick={onResetSource}><RotateCcw size={14}/>{tr('Reset to original')}</button>}{!source&&<button type="button" className="secondary" onClick={onScenario}>{tr('Create scenario')}<ArrowRight size={14}/></button>}</div>
          {metrics.length>0&&<div className="copilot-metrics" aria-label={sourceDetails(source,language)}>{metrics.map(x=><div key={x.label}><span>{tr(x.label)}</span><strong>{x.value}{x.unit&&<small> {x.unit}</small>}</strong></div>)}</div>}
        </div>
      </div>
      {sourceError&&<p className="lab-error copilot-error" role="alert">{tr(sourceError)}</p>}
      {visitor&&<div className="copilot-visitor"><UserRound size={15}/><span>{tr("Rule-based preview · Sign in for AI.")}</span><button type="button" className="secondary" onClick={onLogin}>{tr("Sign in")}</button></div>}
      {available&&<>
        <div className={'copilot-thread '+(!messages.length&&!busy?'is-empty':'')} ref={thread} aria-label={tr("AI analysis conversation")} aria-live="polite">
          {!messages.length&&!busy&&<div className="copilot-welcome"><div className="copilot-welcome-icon"><BrainCircuit size={30}/></div><h3>{tr('What would you like to analyze?')}</h3><div className="copilot-starters">{prompts.map(p=><button type="button" key={p.title} disabled={busy} onClick={()=>choosePrompt(p.question)}><p.icon size={19}/><span>{tr(p.title)}</span><ArrowRight size={15} className="copilot-starter-arrow"/></button>)}</div></div>}
          {messages.map(m=><article className={'copilot-message '+(m.role==='user'?'is-user':'is-assistant')} key={m.id}>
            <div className="copilot-message-avatar">{m.role==='user'?<UserRound size={17}/>:<BrainCircuit size={19}/>}</div>
            <div className="copilot-message-body">
              <div className="copilot-message-name">{m.role==='user'?tr('You'):m.visual&&!m.response&&!m.origin?translateFor('DSS visualization',m.language??language):m.origin==='OPENAI'||m.response?.source==='OPENAI'?translateFor('OpenAI Operations Advisor',m.language??language):translateFor('DSS Advisor · Rule-based fallback',m.language??language)}</div>
              <div className="ai-chat-text" lang={m.language}>{m.text.split('\n').filter(Boolean).map((line,i)=><p key={i}>{line}</p>)}</div>
              {(m.response||m.origin)&&<div className="ai-chat-metadata"><span className={'dss-tag '+((m.origin??m.response?.source)==='OPENAI'?'good':'neutral')}>{(m.origin??m.response?.source)==='OPENAI'?translateFor('OpenAI response',m.language??language):translateFor('Rule-based',m.language??language)}</span>{m.response?.cached&&<span className="ai-cached"><Clock3 size={12}/> {tr('Cached')}</span>}{m.response&&m.response.source!=='OPENAI'&&<small>{reasonText[m.response.reason]??m.response.reason}</small>}</div>}
              {m.response?.evidence.comparison&&<Preview data={m.response.evidence.comparison}/>}
              {m.visual&&<AiVisual data={m.visual}/>}
              {Boolean(m.response?.warnings.length)&&<div className="ai-chat-warnings"><AlertTriangle size={14}/><span>{m.response?.warnings.join(' ')}</span></div>}
              {Boolean(m.response?.nextActions.length)&&<div className="ai-next-actions"><Lightbulb size={14}/><span>{m.response?.nextActions.join(' · ')}</span></div>}
            </div>
          </article>)}
          {busy&&<div className="copilot-loading" role="status"><span/><span/><span/><small>{tr('Analyzing…')}</small></div>}
        </div>
        <div className="copilot-bottom">
          {source?.kind==='custom'&&messages.length>0&&<button type="button" className="secondary copilot-custom" disabled={busy} onClick={()=>choosePrompt(customExample)}><Calculator size={15}/>{tr('Insert custom example')}</button>}
          <div className="copilot-tools">
            <button type="button" className="copilot-tool-toggle" aria-expanded={toolsOpen} aria-controls="copilot-tools-panel" onClick={()=>setToolsOpen(v=>!v)}><BarChart3 size={16}/>{tr('Analysis tools')}<ChevronDown size={15} className={toolsOpen?'is-open':''}/></button>
            {chartState&&<span className="copilot-chart-status">{tr('Last chart')}: {tr(sourceNames[chartState.source])} · {tr(chartState.format)} · {tr(chartState.metric)}{chartState.count!==null?' · '+chartState.count+' '+tr('options'):''}</span>}
          </div>
          {toolsOpen&&<div className="copilot-tool-panel" id="copilot-tools-panel"><strong>{tr('Chart context')}</strong><div className="copilot-chips">{(Object.keys(chartSources) as ChartSource[]).filter(k=>chartSources[k]).map(k=><button key={k} type="button" disabled={busy} onClick={()=>choosePrompt((vi?'Tạo biểu đồ từ ':'Create a chart from ')+sourceNames[k])}>{tr(sourceNames[k])}</button>)}</div><strong>{tr('Suggested questions')}</strong><div className="copilot-chips">{presetQuestions.map(q=><button key={q} type="button" disabled={busy} onClick={()=>choosePrompt(tr(q))}>{tr(q)}</button>)}</div></div>}
          <form className="copilot-composer" onSubmit={e=>{e.preventDefault();if(ready)onAnalyze();}}>
            <textarea ref={composer} aria-label={tr('Next question')} value={question} rows={2} maxLength={600} onChange={e=>onQuestion(e.target.value)} placeholder={tr('Ask for a chart, infographic, risk or demand changes...')} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&e.keyCode!==229){e.preventDefault();if(ready)onAnalyze();}}}/>
            <div className="copilot-composer-footer"><span>{tr('EN / VI · Automatic response language')}<small>{question.length}/600</small></span><button className="primary" type="submit" disabled={!ready}>{busy?<Clock3 size={17}/>:<Send size={17}/>} {tr(busy?'Analyzing…':'Send question')}</button></div>
          </form>
          <div className="copilot-foot"><ShieldCheck size={13}/>{tr('Unsaved simulation · Manager review')}</div>
        </div>
      </>}
    </section>
  </div>;
}
