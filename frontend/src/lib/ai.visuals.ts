import type {ChartFormat} from './chart.request';
import type {AiAlternative,AiPreview} from './ai.types';
export type VisualKind='capacity'|'cost'|'shortfall'|'demand'|'brief'|'shift';
export type VisualData={language?:'en'|'vi';kind:VisualKind;format?:ChartFormat;heatmap?:{x:number;y:number;value:number;critical:boolean;reserveDeficit:boolean}[];radar?:{axes:string[];series:{label:string;values:number[]}[]};title:string;source:string;categoryLabel?:string;unit:'visits'|'VND'|'doctors'|'minutes'|'hours'|'%';rows:{label:string;value:number;secondary?:number}[];secondaryLabel?:string;primaryLabel?:string;reference?:number;referenceLabel?:string;metrics?:{label:string;value:string}[]};
export type VisualScenario={title:string;targetDay:string;baselineDemand:number;demand:number;alternatives:AiAlternative[];recommendation:{recommended:AiAlternative|null}};
const normalized=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d');
export function visualIntent(question:string):VisualKind|null{
 const q=normalized(question);
 if(!/\b(chart|graph|plot|visualize|visualise|visualization|infographic|image|diagram|bieu do|do thi|hinh anh|tao anh|so do)\b/.test(q)&&!/vẽ/i.test(question))return null;
 if(/\b(infographic|image|hinh anh|tao anh|so do|diagram)\b/.test(q))return 'brief';
 if(/\b(shift|ca truc|khung gio|phan ca)\b/.test(q))return 'shift';
 if(/\b(cost|budget|chi phi|ngan sach)\b/.test(q))return 'cost';
 if(/\b(shortfall|unmet|gap|thieu hut|qua tai)\b/.test(q))return 'shortfall';
 if(/\b(capacity|cong suat|bac si|doctor|staffing)\b/.test(q))return 'capacity';
 if(/\b(demand|nhu cau|luot kham)\b/.test(q))return 'demand';
 return 'capacity';
}
export function isVisualHypothesis(question:string):boolean{
 const q=normalized(question);
 return /\b(if|suppose|what.if|assume|neu|gia su|thu tang|thu giam)\b/.test(q)||/\b(tang|giam|increase|decrease|add|remove|them|bot)\b[^\n]{0,30}\d/.test(q);
}
export function scenarioVisual(s:VisualScenario,kind:VisualKind,preview?:AiPreview|null):VisualData|null{
 if(kind==='shift')return null;
 const demand=preview?.projectedDemand??s.demand,options=preview?.alternatives??s.alternatives,rec=preview?preview.recommended:s.recommendation.recommended;
 const source=s.title+' · '+s.targetDay.slice(0,10)+(preview?' · What-if':'');
 const eligible=options.filter(a=>a.eligible);
 const money=(n:number)=>n.toLocaleString('en-GB')+' ₫';
 const rows=eligible.map(a=>({label:String(a.doctors),value:kind==='cost'?a.addedCostVnd:kind==='shortfall'?a.gap:a.capacity}));
 if(kind==='brief')return {kind,title:'Decision infographic',source,unit:'visits',rows:[],metrics:[{label:'Projected demand',value:String(demand)},{label:'Recommended doctors',value:rec?String(rec.doctors):'—'},{label:'Capacity',value:rec?String(rec.capacity):'—'},{label:'Shortfall',value:rec?String(rec.gap):'—'},{label:'Additional cost',value:rec?money(rec.addedCostVnd):'—'}]};
 if(kind==='demand')return {kind,title:'Demand comparison',source,unit:'visits',rows:[{label:'Original demand',value:preview?s.demand:s.baselineDemand},{label:'Projected demand',value:demand}]};
 if(!rows.length)return null;
 return {kind,title:kind==='cost'?'Staffing cost comparison':kind==='shortfall'?'Unmet demand by staffing option':'Capacity versus demand',source,unit:kind==='cost'?'VND':'visits',rows,...(kind==='capacity'?{reference:demand,referenceLabel:'Demand'}:{})};
}
