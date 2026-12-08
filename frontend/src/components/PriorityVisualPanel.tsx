import {useState} from 'react';
import AiVisual from './AiVisual';
import {tr} from '../lib/i18n';
import type {VisualData,VisualKind} from '../lib/ai.visuals';
type Row={name:string;doctors:number;reserveIds:string[];routine:number;urgent:number;routineShortfall:number;urgentShortfall:number;workload:number;capacity:number};
type Plan={doctors:number;addedCostVnd:number;urgentShortfall:number;routineShortfall:number;assignments:Row[]};
export default function PriorityVisualPanel({plan,source,mode,reserveFeasible}:{plan:Plan;source:string;mode:'daily'|'shift';reserveFeasible:boolean}){
 const [kind,setKind]=useState<VisualKind|null>(null);
 const choices:{kind:VisualKind;label:string}[]=[{kind:'capacity',label:'Workload versus capacity'},{kind:'shortfall',label:'Unmet visits by priority'},{kind:'brief',label:'Decision infographic'},...(mode==='shift'?[{kind:'shift' as const,label:'Doctors by time window'}]:[])];
 const common={source,categoryLabel:'Time window',rows:[]};
 let data:VisualData|null=null;
 if(kind==='capacity')data={...common,kind,title:'Workload versus capacity',unit:'minutes',primaryLabel:'Workload demand',secondaryLabel:'Planned capacity',rows:plan.assignments.map(a=>({label:a.name,value:a.workload,secondary:a.capacity}))};
 if(kind==='shortfall')data={...common,kind,title:'Unmet visits by priority',unit:'visits',primaryLabel:'Urgent unmet',secondaryLabel:'Routine unmet',rows:plan.assignments.map(a=>({label:a.name,value:a.urgentShortfall,secondary:a.routineShortfall}))};
 if(kind==='shift')data={...common,kind,title:'Doctors by time window',unit:'doctors',primaryLabel:'Outpatient doctors',secondaryLabel:'Reserve on duty',rows:plan.assignments.map(a=>({label:a.name,value:a.doctors,secondary:a.reserveIds.length}))};
 if(kind==='brief')data={...common,kind,title:'Decision infographic',unit:'visits',metrics:[{label:'Total visits',value:String(plan.assignments.reduce((n,a)=>n+a.routine+a.urgent,0))},{label:'Recommended doctors',value:String(plan.doctors)},{label:'Urgent unmet',value:String(plan.urgentShortfall)},{label:'Routine unmet',value:String(plan.routineShortfall)},{label:'Additional cost',value:plan.addedCostVnd.toLocaleString('en-GB')+' ₫'},{label:'Reserve coverage',value:tr(reserveFeasible?'Met':'Not met')}]};
 return <details className="card panel vd-plan-visuals"><summary>{tr('Visualize original plan')}</summary><p className="muted">{tr('Create charts from the original calculated plan. No AI image credits are used.')}</p><div className="ai-question-row">{choices.map(c=><button type="button" className="ai-prompt" key={c.kind} aria-pressed={kind===c.kind} onClick={()=>setKind(c.kind)}>{tr(c.label)}</button>)}</div>{data&&<AiVisual data={data}/>}</details>;
}
