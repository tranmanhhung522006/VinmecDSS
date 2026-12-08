export type ChartSource='aggregate'|'daily'|'shift'|'history';
export type ChartMetric='capacity'|'cost'|'shortfall'|'demand'|'utilization'|'staff-hours'|'reserve';
export type ChartFormat='bar'|'line'|'scatter'|'heatmap'|'infographic'|'table'|'radar'|'stacked';
export type ChartRequest={source:ChartSource;metric:ChartMetric;format:ChartFormat;count:number|null;expand:boolean;sort:'default'|'cost'|'shortfall'|'capacity'|'score';coveredOnly:boolean;demandPercent:number;absoluteDemand:number|null;doctors:number|null;doctorDelta:number;rooms:number|null;roomDelta:number;productivityPercent:number;costPercent:number;windowIndex:number};
export const chartDefaults=(source:ChartSource='aggregate'):ChartRequest=>({source,metric:'capacity',format:'bar',count:null,expand:false,sort:'default',coveredOnly:false,demandPercent:0,absoluteDemand:null,doctors:null,doctorDelta:0,rooms:null,roomDelta:0,productivityPercent:0,costPercent:0,windowIndex:-1});
const norm=(s:string)=>s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/đ/g,'d').replace(/[−–]/g,'-');
const sourcePatterns:[ChartSource,RegExp][]=[['history',/\b(history|historical|forecast|lich su|du bao)\b/],['shift',/\b(shift allocation|shift|phan bo ca|phan ca|khung gio)\b/],['daily',/\b(daily planning|daily plan|ke hoach ngay|lap ke hoach ngay)\b/],['aggregate',/\b(aggregate|tong hop|scenario|kich ban)\b/]];
export function chartCommand(question:string,previous?:ChartRequest|null,fallback:ChartSource='aggregate'):ChartRequest|null{
 const q=norm(question);
 const explicit=/\b(chart|graph|plot|visualize|visualise|infographic|image|diagram|bieu do|do thi|hinh anh|tao anh|so do|heatmap|radar|scatter|stacked|table|bang so sanh)\b/.test(q)||/vẽ/i.test(question);
 const follow=!!previous&&!/\b(why|explain|giai thich|tai sao|vi sao)\b/.test(q)&&/\b(top\s*\d+|\d+\s*(options?|phuong an)|(?:tang|giam|increases?|decreases?|reduces?|add|remove|them|bot|set|doi|change|switch|chuyen|chi lay|lay|reset|regenerate|ve lai|tao lai|quay ve|neu|if|all options|tat ca phuong an|feasible only|current limits|giu nguyen nguon luc|khoi phuc|dat lai)\b)/.test(q);
 const assignment=!!previous&&/\b(?:demand|nhu cau|luot kham|doctors?|bac si|rooms?|phong kham)\s*(?:=|:|to|la|thanh|con)\s*\d/.test(q);
 if(!explicit&&!follow&&!assignment)return null;
 let next={...(previous??chartDefaults(fallback))};
 if(/\b(reset|quay ve|khoi phuc|dat lai)\b/.test(q))next=chartDefaults(next.source);
 const source=sourcePatterns.find(([,re])=>re.test(q))?.[0];
 if(source&&source!==next.source){next={...chartDefaults(source),format:next.format,metric:source==='history'?'demand':next.metric};}
 if(/\b(heatmap|stress matrix|ma tran|robustness|stress test)\b/.test(q))next.format='heatmap';
 else if(/\b(radar|spider)\b/.test(q))next.format='radar';
 else if(/\b(scatter|scatterplot|phan tan)\b/.test(q))next.format='scatter';
 else if(/\b(stacked|chong)\b/.test(q))next.format='stacked';
 else if(/\b(line chart|line graph|bieu do duong|do thi duong|sang line)\b/.test(q))next.format='line';
 else if(/\b(bar chart|column chart|bieu do cot|sang bar)\b/.test(q))next.format='bar';
 else if(/\b(infographic|image|hinh anh|tao anh)\b/.test(q))next.format='infographic';
 else if(/\b(table|bang so sanh|dang bang)\b/.test(q))next.format='table';
 if(/\b(cost|budget|chi phi|ngan sach)\b/.test(q)&&!/(?:cost|chi phi)\s*(?:tang|giam|increase|decrease)\s*\d/.test(q)&&!/(?:tang|giam|increase|decrease)\s*(?:staff\s+)?(?:cost|chi phi)\s*(?:by\s*)?\d/.test(q))next.metric='cost';
 else if(/\b(shortfall|unmet|gap|thieu hut|qua tai)\b/.test(q))next.metric='shortfall';
 else if(/\b(utilization|ty le su dung|hieu suat su dung)\b/.test(q))next.metric='utilization';
 else if(/\b(staff hours|doctor hours|gio cong)\b/.test(q))next.metric='staff-hours';
 else if(/\b(reserve|du phong)\b/.test(q))next.metric='reserve';
 else if(/\b(capacity|cong suat)\b/.test(q))next.metric='capacity';
 else if(/\b(demand|nhu cau|luot kham)\b/.test(q)&&!/(?:demand|nhu cau)\s*(?:tang|giam|increase|decrease)\s*\d/.test(q)&&!follow)next.metric='demand';
 const count=q.match(/\btop\s*(\d{1,3})\b/)??q.match(/\b(\d{1,3})\s*(?:options?|phuong an|alternatives?)\b/);
 if(count){next.count=Number(count[1]);next.expand=!/\b(top|feasible|kha thi|hien tai|current|re hien|re nhat|cheapest|best|tot nhat)\b/.test(q);}
 if(/\b(all options|tat ca phuong an|all alternatives)\b/.test(q)){next.count=null;next.expand=false;}
 if(/\b(cheapest|lowest cost|re nhat|chi phi thap nhat)\b/.test(q))next.sort='cost';
 else if(/\b(lowest shortfall|least unmet|thieu hut thap nhat|it thieu hut nhat)\b/.test(q))next.sort='shortfall';
 else if(/\b(highest capacity|cong suat cao nhat)\b/.test(q))next.sort='capacity';
 else if(/\b(top|best|tot nhat)\b/.test(q)&&count)next.sort='score';
 if(/\b(covered only|serves demand only|chi.*du nhu cau|chi.*dap ung du)\b/.test(q))next.coveredOnly=true;
 if(/\b(include shortages|all options|tat ca phuong an)\b/.test(q))next.coveredOnly=false;
 const change=(terms:string,percent:boolean)=>{
  const unit=percent?'\\s*%':'\\b';
  const signed='(tang|giam|increase(?:s|d)?|decrease(?:s|d)?|reduce(?:s|d)?|add|remove|them|bot)';
  const n='(\\d+(?:[.,]\\d+)?)';
  const after=q.match(new RegExp('(?:'+terms+')\\s*(?:is\\s+)?'+signed+'\\s*(?:by\\s*|them\\s*)?'+n+unit));
  const before=q.match(new RegExp(signed+'\\s*(?:the\\s+)?(?:'+terms+')\\s*(?:by\\s*|them\\s*)?'+n+unit));
  const trailing=percent?null:q.match(new RegExp(signed+'\\s*'+n+'\\s*(?:'+terms+')\\b'));
  const m=after??before??trailing;
  return m?Number(m[2].replace(',','.'))*(/^(giam|decrease|reduce|remove|bot)/.test(m[1])?-1:1):null;
 };
 const dp=change('demand|nhu cau|luot kham',true),pp=change('productivity|nang suat',true),cp=change('cost|chi phi|staff cost',true);
 if(dp!==null){next.demandPercent=dp;next.absoluteDemand=null;}
 if(pp!==null)next.productivityPercent=pp;
 if(cp!==null)next.costPercent=cp;
 const dd=change('doctors?|bac si',false),rd=change('rooms?|phong kham|phong',false);
 if(dd!==null){next.doctorDelta=next.doctors!==null?next.doctorDelta:next.doctorDelta+dd;if(next.doctors!==null)next.doctors+=dd;next.expand=false;}
 if(rd!==null){next.roomDelta=next.rooms!==null?next.roomDelta:next.roomDelta+rd;if(next.rooms!==null)next.rooms+=rd;next.expand=false;}
 const absolute=(terms:string)=>q.match(new RegExp('(?:'+terms+')\\s*(?:=|:|to|at|la|thanh|len|xuong|con)\\s*(\\d+)\\b'))??q.match(new RegExp('(?:set|doi|chuyen|dat)\\s*(?:'+terms+')\\s*(?:to|thanh|la)?\\s*(\\d+)\\b'));
 const ad=absolute('demand|nhu cau|luot kham'),doc=absolute('available doctors|total doctors|doctors?|tong so bac si|bac si')??q.match(/\b(?:with|using|voi)\s*(\d+)\s*(?:doctors?|bac si)\b/),room=absolute('rooms?|phong kham')??q.match(/\b(?:with|using|voi)\s*(\d+)\s*(?:rooms?|phong kham)\b/);
 if(ad){next.absoluteDemand=Number(ad[1]);next.demandPercent=0;}
 if(doc){next.doctors=Number(doc[1]);next.doctorDelta=0;next.expand=false;}
 if(room){next.rooms=Number(room[1]);next.roomDelta=0;next.expand=false;}
 const win=q.match(/\b(?:window|ca|khung gio)\s*([123])\b/);
 if(win)next.windowIndex=Number(win[1])-1;
 else if(/\b(all windows|tat ca ca|tat ca khung gio)\b/.test(q))next.windowIndex=-1;
 if(/\b(chi phuong an kha thi|feasible only|current limits|giu nguyen nguon luc)\b/.test(q))next.expand=false;
 if(/\b(original resources|nguon luc ban dau|current limits)\b/.test(q)){next.doctors=null;next.rooms=null;next.doctorDelta=0;next.roomDelta=0;next.expand=false;}
 if(next.source==='history'){next.metric='demand';if(!/\b(bar chart|column chart|bieu do cot|table|bang so sanh)\b/.test(q))next.format='line';}
 return next;
}
