import {useEffect,useState,type FormEvent} from 'react';
import {ArrowRight,AlertCircle,ClipboardCheck,CalendarDays,BarChart3,Settings,Monitor,ChevronRight} from 'lucide-react';
import {ApiError,request,type StaffUser,type StaffRole} from '../lib/api';

type Props={onLogin:(token:string,user:StaffUser)=>void;onBack:()=>void};
const roles=[{role:'MANAGER',name:'Hospital Manager',detail:'Phê duyệt và điều hành',Icon:ClipboardCheck},{role:'COORDINATOR',name:'Operations Coordinator',detail:'Dự báo và phân bổ nguồn lực',Icon:CalendarDays},{role:'ANALYST',name:'Data Analyst',detail:'Phân tích dữ liệu và mô hình',Icon:BarChart3},{role:'ADMIN',name:'System Administrator',detail:'Dữ liệu và nhật ký',Icon:Settings},{role:'DEMO',name:'Demo Workspace',detail:'Toàn bộ chức năng · trình diễn',Icon:Monitor}] as const;
export default function StaffLogin({onLogin,onBack}:Props){
  const [status,setStatus]=useState<boolean|null>(null);
  const [working,setWorking]=useState<string|null>(null);
  const [error,setError]=useState('');
  const [email,setEmail]=useState('');
  const [password,setPassword]=useState('');
  useEffect(()=>{let active=true;request<{demoRoleAccess:boolean}>('/auth/status').then(v=>{if(active)setStatus(v.demoRoleAccess===true)}).catch(()=>{if(active){setStatus(false);setError('Không thể kiểm tra chế độ demo.')}});return()=>{active=false}},[]);
  async function signIn(path:string,body:object,key:string){
    if(working)return;
    setWorking(key);setError('');
    try{
      const result=await request<{accessToken:string;user:StaffUser}>(path,'POST',body);
      const user=await request<StaffUser>('/me','GET',undefined,result.accessToken);
      onLogin(result.accessToken,user);
    }catch(err){setError(err instanceof ApiError?err.message:err instanceof Error?err.message:'Không thể đăng nhập.');}
    finally{setWorking(null);}
  }
  function choose(role:StaffRole){if(status)void signIn('/auth/demo-login',{role},role);}
  function submit(e:FormEvent){e.preventDefault();void signIn('/auth/login',{email:email.trim().toLowerCase(),password},'staff');}
  return <main className="login-layout role-login">
    <div className="login-left"><div className="login-identity"><div className="login-logo"><img src="/vinmec-logo.png" alt="Vinmec"/></div><div className="login-hero"><div className="eyebrow light">INS3070 · DECISION SUPPORT SYSTEM</div><h1>Outpatient Operations</h1><p>Demand Forecasting &amp; Resource Planning</p></div></div><div className="login-footnote">Nguyên mẫu học thuật độc lập · Không phải hệ thống chính thức của Vinmec</div></div>
    <div className="login-right"><section className="login-box role-picker">
      <div className="role-picker-brand"><span>Decision Support System</span></div>
      <h2>Chọn vai trò</h2>
      {status===false&&<p className="muted tiny">Chọn vai trò nhanh chưa được bật trên máy chủ.</p>}
      <div className="role-picker-list">{roles.map(({role,name,detail,Icon})=><button type="button" key={role} className={'role-choice '+(role==='DEMO'?'demo-choice':'')} disabled={status!==true||!!working} onClick={()=>choose(role)}><span className="role-choice-icon"><Icon size={20}/></span><span className="role-choice-text"><strong>{name}</strong><small>{working===role?'Đang mở workspace…':detail}</small></span><ChevronRight size={18}/></button>)}</div>
      {error&&<div className="alert error" role="alert"><AlertCircle size={16}/>{error}</div>}
      <details className="role-secure-login"><summary>Đăng nhập tài khoản được cấp</summary><form onSubmit={submit}><label>Email<input type="email" required autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)}/></label><label>Mật khẩu<input type="password" required autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><button className="primary full" disabled={!!working} type="submit">Đăng nhập <ArrowRight size={16}/></button></form></details>
      <button type="button" className="secondary full" onClick={onBack}>Xem công khai</button>
      <small className="login-hint">Demo dùng dữ liệu chung giả lập, không dành cho vận hành thực tế.</small>
    </section></div>
  </main>;
}
