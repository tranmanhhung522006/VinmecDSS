/** Explicit opt-in only for an isolated, synthetic academic deployment. */
export const demoAccessEnabled=(value=process.env.DEMO_ROLE_ACCESS):boolean=>value==='true';
const accounts={
  MANAGER:'Hospital Manager',
  COORDINATOR:'Operations Coordinator',
  ANALYST:'Data Analyst',
  ADMIN:'System Administrator',
  DEMO:'Demo Workspace'
} as const;
export type DemoRole=keyof typeof accounts;
export function demoAccount(role:unknown){
  if(typeof role!=='string'||!Object.prototype.hasOwnProperty.call(accounts,role))return null;
  const key=role as DemoRole;
  return {role:key,name:accounts[key],email:'quick-'+key.toLowerCase()+'@demo.local'};
}
export function isDemoAccount(email:string):boolean{
  return Object.keys(accounts).some(key=>demoAccount(key)?.email===email);
}
