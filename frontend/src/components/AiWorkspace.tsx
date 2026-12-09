import {tr} from '../lib/i18n';
import {BrainCircuit,ShieldCheck,Sparkles,ArrowRight,AlertTriangle,UserRound,Lightbulb,Calculator,Send,Clock3} from 'lucide-react';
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
  const language=useLanguage();
  const available=!!source||Object.values(chartSources).some(Boolean);
  const sourceNames:Record<ChartSource,string>={aggregate:'Aggregate scenario',daily:'Daily Planning',shift:'Shift Allocation',history:'Visit History'};
  return <div className="ai-workspace">
    <section className="ai-hero card"><div className="ai-hero-icon"><BrainCircuit size={28}/></div>
      <div className="ai-hero-content"><h2>{tr("AI Advisor")}</h2>
        <p>{tr("Model: LLM Advisory + DSS Engine")}</p>
        <div className="ai-hero-status"><span className={'dss-tag '+(visitor?'neutral':status?.configured?'good':'warn')}>
          {visitor?tr("Public preview · No OpenAI calls"):status?.configured?tr("AI configured"):tr("AI configuration unconfirmed")}
        </span>{status?.configured&&<small>Quota: {status.remaining}/{status.dailyLimit} model calls remaining today</small>}</div>
      </div>
    </section>
    
    <section className="card panel ai-workstation-panel"><div className="panel-head"><div><div className="micro">{tr("SCENARIO ANALYSIS")}</div><h2>{tr("Conversation")}</h2></div><Sparkles size={19}/></div>
      <label className="field">{tr('Analysis source')}<select value={selection} disabled={busy} onChange={e=>onSource(e.target.value)}>{sourceOptions.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
      {sourceError&&<p className="lab-error" role="alert">{tr(sourceError)}</p>}
      {source?<div className="ai-current-case"><div><small>{tr(simulated?'Simulation context':'Selected source')}</small><strong>{sourceDetails(source,language)}</strong></div>{simulated&&<button type="button" className="secondary" disabled={busy} onClick={onResetSource}>{tr('Reset to original')}</button>}</div>:<div className="ai-empty-case"><BrainCircuit size={31}/><div><strong>{tr("No scenario selected.")}</strong><p>{tr("Calculate a plan or select chart data.")}</p></div><button type="button" className="primary" onClick={onScenario}>{tr("Create scenario")} <ArrowRight size={15}/></button></div>}
      {source?.kind==='custom'&&<button type="button" className="secondary" disabled={busy} onClick={()=>onQuestion(language==='vi'?'Tổng lượt khám = 132, ưu tiên = 12, bác sĩ khả dụng = 10, dự phòng = 2, phòng khám = 10, khám thường 15 phút, khám ưu tiên 25 phút, tỷ lệ hữu dụng 90%, bác sĩ tham chiếu = 8, chi phí tăng thêm = 900000, dự phòng tối thiểu = 1.':'Total visits = 132, urgent = 12, available doctors = 10, reserve doctors = 2, rooms = 10, routine 15 minutes, urgent 25 minutes, utilization 90%, reference doctors = 8, extra cost = 900000, minimum reserve = 1.')}>{tr('Insert custom example')}</button>}
      {visitor&&<div className="ai-guest-note"><UserRound size={17}/><span>{tr("Rule-based preview · Sign in for AI.")}</span><button type="button" className="secondary" onClick={onLogin}>{tr("Sign in")}</button></div>}
      {available&&<>
        <div className="ai-conversation" aria-live="polite" aria-label={tr("AI analysis conversation")}>
          {!messages.length&&<div className="ai-conversation-empty"><BrainCircuit size={23}/><p>{tr("No conversation yet")}</p></div>}
          {messages.map(m=><article className={'ai-chat-bubble '+(m.role==='user'?'from-user':'from-assistant')} key={m.id}>
            <div className="ai-chat-name">{m.role==='user'?tr("You"):m.visual&&!m.response&&!m.origin?translateFor("DSS visualization",m.language??language):m.origin==='OPENAI'||m.response?.source==='OPENAI'?translateFor('OpenAI Operations Advisor',m.language??language):translateFor('DSS Advisor · Rule-based fallback',m.language??language)}</div>
            <div className="ai-chat-text">{m.text.split('\n').filter(Boolean).map((line,i)=><p key={i}>{line}</p>)}</div>
            {(m.response||m.origin)&&<div className="ai-chat-metadata">
              <span className={'dss-tag '+((m.origin??m.response?.source)==='OPENAI'?'good':'neutral')}>{(m.origin??m.response?.source)==='OPENAI'?translateFor("OpenAI response",m.language??language):translateFor("Rule-based",m.language??language)}</span>
              {m.response?.cached&&<span className="ai-cached"><Clock3 size={12}/> {tr("Cached")}</span>}
              {m.response&&m.response.source!=='OPENAI'&&<small>{reasonText[m.response.reason]??m.response.reason}</small>}
            </div>}
            {m.response?.evidence.comparison&&<Preview data={m.response.evidence.comparison}/>}
            {m.visual&&<AiVisual data={m.visual}/>}
            {Boolean(m.response?.warnings.length)&&<div className="ai-chat-warnings"><AlertTriangle size={14}/><span>{m.response?.warnings.join(' ')}</span></div>}
            {Boolean(m.response?.nextActions.length)&&<div className="ai-next-actions"><Lightbulb size={14}/><span>{m.response?.nextActions.join(' · ')}</span></div>}
          </article>)}
        </div>
        <label className="field">{tr("Next question")}<textarea value={question} rows={3} maxLength={600} onChange={e=>onQuestion(e.target.value)} placeholder={tr("Ask for a chart, infographic, risk or demand changes...")}/></label>
        <div className="ai-chart-context"><strong>{tr("Chart context")}</strong><div className="ai-question-row">{(Object.keys(chartSources) as ChartSource[]).filter(k=>chartSources[k]).map(k=><button key={k} type="button" className="ai-prompt" onClick={()=>onQuestion((language==='vi'?'Tạo biểu đồ từ ':'Create a chart from ')+sourceNames[k])}>{tr(sourceNames[k])}</button>)}</div>{chartState&&<p className="tiny muted">{tr("Last chart")}: {tr(sourceNames[chartState.source])} · {tr(chartState.format)} · {tr(chartState.metric)}{chartState.count!==null?" · "+chartState.count+" "+tr("options"):""}. {tr("Assumptions retained.")}</p>}</div>
        <div className="ai-question-row">{presetQuestions.map(q=><button key={q} type="button" className="ai-prompt" onClick={()=>onQuestion(tr(q))}>{tr(q)}</button>)}</div>
        <div className="ai-input-actions"><button type="button" className="primary" disabled={busy||question.trim().length<4||!available} onClick={onAnalyze}>
          {busy?<Clock3 size={15}/>:<Send size={15}/>} {busy?tr("Analyzing…"):visitor?tr("View explanation"):tr("Send question")}</button>
          {messages.length>0&&<button type="button" className="secondary" disabled={busy} onClick={onClear}>{tr("Clear conversation")}</button>}
        </div>
        <p className="tiny muted ai-safety"><ShieldCheck size={14}/> {tr("Unsaved simulation · Manager review")}</p>
      </>}
    </section>
  </div>;
}
