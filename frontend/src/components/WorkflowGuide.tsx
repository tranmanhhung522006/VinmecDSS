import {tr} from '../lib/i18n';
import {ArrowRight,ClipboardCheck,CalendarClock,SlidersHorizontal,BookOpen} from 'lucide-react';
type WorkflowTab='overview'|'scenario'|'history'|'methodology'|'capacity'|'shifts'|'studies';
type Props={role:string;current:WorkflowTab;hasScenario:boolean;hasDecision:boolean;onNavigate:(tab:WorkflowTab)=>void};
const steps=[
 {id:1,label:'Forecast',detail:'Estimate visits',tab:'scenario' as const,icon:BookOpen},
 {id:2,label:'Plan',detail:'Calculate doctor needs',tab:'capacity' as const,icon:SlidersHorizontal},
 {id:3,label:'Allocate',detail:'Assign doctors to time windows',tab:'shifts' as const,icon:CalendarClock},
 {id:4,label:'Review',detail:'Save and review the plan',tab:'studies' as const,icon:ClipboardCheck}
];
export default function WorkflowGuide({role,current,onNavigate}:Props){
 return <section className="card panel guided-workflow vd-guide" aria-label={tr('Decision Workflow')}>
  <div className="panel-head"><h2>{tr('Decision Workflow')}</h2><span className="workflow-mode">{role==='VIEWER'?tr('Public preview'):['MANAGER','DEMO'].includes(role)?tr('Approval access'):tr('Analysis access')}</span></div>
  <div className="guided-grid">{steps.map(step=>{
   const Icon=step.icon,disabled=role==='VIEWER'&&step.tab==='studies';
   return <button type="button" disabled={disabled} aria-current={current===step.tab?'step':undefined} className={'guided-step '+(current===step.tab?'is-current':'')} key={step.id} onClick={()=>onNavigate(step.tab)}>
    <span className="guided-top"><span className="guided-number">{String(step.id).padStart(2,'0')}</span><Icon size={16}/></span>
    <strong>{tr(step.label)}</strong><small>{tr(step.detail)}</small><span className="guided-action">{disabled?tr('Staff sign-in'):current===step.tab?tr('Current page'):tr('Open module')} {!disabled&&<ArrowRight size={13}/>}</span>
   </button>
  })}</div>
 </section>;
}
