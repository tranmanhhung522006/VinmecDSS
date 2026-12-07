import {tr} from '../lib/i18n';
import {ArrowRight,CheckCircle2,ClipboardCheck,LineChart,SlidersHorizontal,BookOpen} from 'lucide-react';
type WorkflowTab='overview'|'scenario'|'history'|'methodology'|'capacity'|'studies';
type Props={role:string;current:WorkflowTab;hasScenario:boolean;hasDecision:boolean;onNavigate:(tab:WorkflowTab)=>void};
const steps=[
  {id:1,label:'Review data',detail:'Review demand and capacity',tab:'overview' as const,icon:LineChart},
  {id:2,label:'Forecast demand',detail:'Select date and demand source',tab:'scenario' as const,icon:BookOpen},
  {id:3,label:'Compare options',detail:'Adjust demand and compare options',tab:'capacity' as const,icon:SlidersHorizontal},
  {id:4,label:'Make decision',detail:'Save for manager review',tab:'studies' as const,icon:ClipboardCheck}
];
export default function WorkflowGuide({role,current,hasScenario,onNavigate}:Props){
  return <section className="card panel guided-workflow" aria-label="System workflow">
    <div className="panel-head"><div><h2>{tr("Decision Workflow")}</h2></div><span className="workflow-mode">{role==='VIEWER'?tr("Public preview"):['MANAGER','DEMO'].includes(role)?tr("Approval access"):tr("Analysis access")}</span></div>
    <div className="guided-grid">{steps.map(step=>{
      const done=step.id===1||step.id===2&&hasScenario;
      const Icon=step.icon;
      return <button type="button" className={'guided-step '+(current===step.tab?'is-current':'')} key={step.id} onClick={()=>onNavigate(step.tab==='studies'&&role==='VIEWER'?'capacity':step.tab)}>
        <span className="guided-top"><span className="guided-number">{String(step.id).padStart(2,'0')}</span>{done?<CheckCircle2 size={15}/>:<Icon size={16}/>}</span>
        <strong>{step.tab==='studies'&&role==='VIEWER'?tr("Review (staff only)"):tr(step.label)}</strong><span className="guided-action">{step.tab===current?tr("Current page"):tr("Open module")} <ArrowRight size={13}/></span>
      </button>
    })}</div>
    
  </section>;
}
