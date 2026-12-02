import test from 'node:test';
import assert from 'node:assert/strict';
import {demoAccessEnabled,demoAccount,isDemoAccount} from '../src/security/demo-access';
import {managerOnly} from '../src/shared/request-context';
test('demo mode requires an explicit true flag',()=>{
  assert.equal(demoAccessEnabled('true'),true);
  for(const v of ['false','','1','TRUE'])assert.equal(demoAccessEnabled(v),false);
});
test('only five fixed demo identities may sign in',()=>{
  for(const role of ['MANAGER','COORDINATOR','ANALYST','ADMIN','DEMO']){
    const account=demoAccount(role);
    assert.equal(account?.role,role);
    assert.equal(isDemoAccount(account!.email),true);
  }
  assert.equal(demoAccount('OWNER'),null);
  assert.equal(demoAccount('__proto__'),null);
  assert.equal(demoAccount('constructor'),null);
  assert.equal(isDemoAccount('manager@demo.local'),false);
});
test('demo can approve; non-manager staff cannot',()=>{
  for(const role of ['MANAGER','DEMO'])assert.doesNotThrow(()=>managerOnly({user:{role}}));
  for(const role of ['ADMIN','ANALYST','COORDINATOR'])assert.throws(()=>managerOnly({user:{role}}));
});
