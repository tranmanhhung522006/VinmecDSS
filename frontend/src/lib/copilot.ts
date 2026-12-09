import type {Input} from '../components/PriorityPlanning';
import type {Aggregate} from './chart.builder';
export type Lang='en'|'vi';
export function questionLanguage(text:string):Lang{
 if(/(?:answer|respond|reply)\s+in\s+english|(?:trả lời|tra loi)\s+(?:bằng|bang)?\s*(?:tiếng|tieng)\s+anh/i.test(text))return 'en';
 if(/(?:answer|respond|reply)\s+in\s+vietnamese|(?:trả lời|tra loi)\s+(?:bằng|bang)?\s*(?:tiếng|tieng)\s+việt/i.test(text))return 'vi';
 if(/[ăâđêôơưàáảãạằắẳẵặầấẩẫậèéẻẽẹềếểễệìíỉĩịòóỏõọồốổỗộờớởỡợùúủũụừứửữựỳýỷỹỵ]/i.test(text))return 'vi';
 return /\b(nhu cau|bac si|luot kham|bao nhieu|tai sao|giai thich|gia su|neu|tang|giam|du phong|nang suat|tieng viet|cho toi|hay|phan bo|so sanh|tao|bieu do|thieu hut|phuong an|voi|la sao)\b/i.test(text)?'vi':'en';
}

export type CopilotSource={kind:'priority';input:Input}|{kind:'aggregate';input:{demand:number;assumptions:Aggregate['assumptions']}}|{kind:'forecast';input:{predictedVisits:number;targetDay:string;model:string}}|{kind:'custom'};
export type SavedStudy={id:string;name:string;kind:string;inputSnapshot:Input;createdAt:string};
export type SourceOption={value:string;label:string};
export type CopilotAnswer={answer:string;source:'OPENAI'|'RULE_BASED_FALLBACK';language:Lang;next:CopilotSource|null;summary:Record<string,number|boolean>|null;comparison:{rate:number;doctors:number;shortfall:number;cost:number}[];reason:string};
export function sourceDetails(source:CopilotSource|null,lang:Lang):string{
 if(!source)return '';
 const v=lang==='vi';
 if(source.kind==='priority'){const a=source.input;return (a.mode==='daily'?'Daily Planning':'Shift Allocation')+' · '+a.specialty+' · '+(a.targetDate??'')+' · '+a.windows.reduce((n,w)=>n+w.routine+w.urgent,0)+(v?' lượt · ':' visits · ')+a.routineMinutes+'/'+a.urgentMinutes+(v?' phút/lượt · ':' min/visit · ')+a.utilization+'%';}
 if(source.kind==='aggregate')return 'Aggregate · '+source.input.demand+(v?' lượt · ':' visits · ')+source.input.assumptions.visitsPerDoctor+(v?' lượt/BS/ngày':' visits/doctor/day');
 if(source.kind==='forecast')return 'Forecast · '+source.input.targetDay+' · '+source.input.predictedVisits+(v?' lượt':' visits');
 return v?'Nhập đầy đủ giả định, không có định mức mặc định.':'Enter explicit assumptions; no default productivity.';
}
