import {tr,LanguageSwitch} from '../lib/i18n';
import {useEffect,useState,type FormEvent} from 'react';
import {ArrowRight,AlertCircle,ClipboardCheck,CalendarDays,BarChart3,Settings,Monitor,ChevronRight} from 'lucide-react';
import {ApiError,request,type StaffUser,type StaffRole} from '../lib/api';

type Props={onLogin:(token:string,user:StaffUser)=>void;onBack:()=>void};
const roles=[{role:'MANAGER',name:'Hospital Manager',detail:'Review and approval',Icon:ClipboardCheck},{role:'COORDINATOR',name:'Operations Coordinator',detail:'Forecasting and resource allocation',Icon:CalendarDays},{role:'ANALYST',name:'Data Analyst',detail:'Data and model analysis',Icon:BarChart3},{role:'ADMIN',name:'System Administrator',detail:'Data and audit logs',Icon:Settings},{role:'DEMO',name:'Demo Workspace',detail:'Full access · Presentation',Icon:Monitor}] as const;
export default function StaffLogin({onLogin,onBack}:Props){
  const [status,setStatus]=useState<boolean|null>(null);
  const [working,setWorking]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  useEffect(()=>{let active=true;request<{demoRoleAccess:boolean}>('/auth/status').then(v=>{if(active)setStatus(v.demoRoleAccess===true)}).catch(()=>{if(active){setStatus(false);setError('Unable to verify demo access.')}});return()=>{active=false}},[]);
  async function signIn(path:string,body:object,key:string){
    if(working)return;
    setWorking(key);setError('');
    try{
      const result=await request<{accessToken:string;user:StaffUser}>(path,'POST',body);
      const user=await request<StaffUser>('/me','GET',undefined,result.accessToken);
      onLogin(result.accessToken,user);
    }catch(err){setError(err instanceof ApiError?err.message:err instanceof Error?err.message:'Unable to sign in.');}
    finally{setWorking(null);}
  }
  function choose(role:StaffRole){if(status)void signIn('/auth/demo-login',{role},role);}
  function submit(e:FormEvent){e.preventDefault();void signIn('/auth/login',{email:email.trim().toLowerCase(),password},'staff');}
  return <main className="login-layout role-login">
    <div className="login-left"><div className="login-identity"><div className="login-logo"><img src="/vietduc-logo.svg" alt="Viet Duc"/></div><div className="login-hero"><div className="eyebrow light">{tr("INS3070 · DECISION SUPPORT SYSTEM")}</div><h1>{tr("Outpatient Operations")}</h1><p>{tr("Demand Forecasting &amp; Resource Planning")}</p></div></div><div className="login-footnote">{tr("Independent academic prototype · Not an official Viet Duc system")}</div></div>
    <div className="login-right"><section className="login-box role-picker"><div className="vd-login-language"><LanguageSwitch/></div>
      <div className="role-picker-brand"><span>{tr("Decision Support System")}</span></div>
      <h2>{tr("Select a role")}</h2>
      {status===false&&<p className="muted tiny">{tr("Passwordless demo access is disabled.")}</p>}
      <div className="role-picker-list">{roles.map(({role,name,detail,Icon})=><button type="button" key={role} className={'role-choice '+(role==='DEMO'?'demo-choice':'')} disabled={status!==true||!!working} onClick={()=>choose(role)}><span className="role-choice-icon"><Icon size={20}/></span><span className="role-choice-text"><strong>{tr(name)}</strong><small>{working===role?tr("Opening workspace…"):tr(detail)}</small></span><ChevronRight size={18}/></button>)}</div>
      {error&&<div className="alert error" role="alert"><AlertCircle size={16}/>{tr(error)}</div>}
      <details className="role-secure-login"><summary>{tr("Staff account sign-in")}</summary><form onSubmit={submit}><label>{tr("Email")}<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>{tr("Password")}<input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary full" disabled={!!working} type="submit">{tr("Sign in")} <ArrowRight size={16}/></button></form></details>
      <button type="button" className="secondary full" onClick={onBack}>{tr("Public preview")}</button>
      <small className="login-hint">{tr("Shared synthetic data · Not for clinical use")}</small>
    </section></div>
  </main>;
}
