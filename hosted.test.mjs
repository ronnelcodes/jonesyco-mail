import test from 'node:test';
import assert from 'node:assert/strict';
import handler from './netlify/functions/api.mjs';
import {makeBlock,makeRow} from './netlify/design.mjs';
import {htmlEmail} from './netlify/mail.mjs';

const origin='https://mail.example.com';
Object.assign(process.env,{APP_ORIGIN:origin,SUPABASE_URL:'https://db.example.com',SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',RESEND_API_KEY:'re_mock',ADMIN_USER_IDS:'owner-uuid',SEND_ENABLED:'false'});
let workspace=null,broadcasts=0;
const originalFetch=globalThis.fetch;
const out=(data,status=200)=>Response.json(data,{status});
globalThis.fetch=async(url,options={})=>{
 const u=new URL(url),method=options.method||'GET',h=options.headers||{};
 if(u.pathname==='/auth/v1/token'){assert.equal(h.apikey,'sb_publishable_test');const v=JSON.parse(options.body);if(v.password!=='correct')return out({},401);return out({access_token:v.email==='owner@example.com'?'owner-token':'other-token',user:{id:v.email==='owner@example.com'?'owner-uuid':'other-uuid'},expires_in:3600})}
 if(u.pathname==='/auth/v1/user'){if(h.Authorization==='Bearer owner-token')return out({id:'owner-uuid'});if(h.Authorization==='Bearer other-token')return out({id:'other-uuid'});return out({},401)}
 if(u.pathname==='/rest/v1/jonesyco_mail_workspace'){assert.equal(h.apikey,'sb_secret_test');assert.equal(h.Authorization,undefined);if(method==='GET')return out(workspace?[structuredClone(workspace)]:[]);const next=JSON.parse(options.body);if(method==='PATCH'&&u.searchParams.get('updated_at')!=='eq.'+workspace?.updated_at)return out([]);if(method==='POST'&&workspace)return out({},409);workspace=structuredClone(next);return out([workspace])}
 if(u.hostname==='api.resend.com'&&u.pathname==='/broadcasts'){broadcasts++;return out({id:'broadcast-mock'})}
 throw Error('Unexpected mock request '+url)
};
const call=(path,body,cookie='',site=origin,headerOrigin=origin)=>handler(new Request(site+path,{method:body===undefined?'GET':'POST',headers:{Cookie:cookie,...(body===undefined?{}:{Origin:headerOrigin,'Content-Type':'application/json'})},...(body===undefined?{}:{body:JSON.stringify(body)})}));
test('hosted auth, workspace, concurrency safeguards and send controls',async()=>{
 try{
  assert.equal((await call('/api/workspace')).status,401);
  assert.equal((await call('/api/workspace',undefined,'__Host-jcm_access=other-token')).status,403);
  assert.equal((await call('/api/login',{username:'other@example.com',password:'correct'})).status,403);
  assert.equal((await call('/api/login',{username:'owner@example.com',password:'bad'})).status,401);
  assert.equal((await call('/api/login',{username:'owner@example.com',password:'correct'},'',origin,'https://evil.example')).status,403);
  const login=await call('/api/login',{username:'owner@example.com',password:'correct'});
  assert.equal(login.status,200);assert.match(login.headers.get('set-cookie'),/HttpOnly; Secure; SameSite=Strict/);const cookie=login.headers.get('set-cookie').split(';')[0];
  let state=await (await call('/api/workspace',undefined,cookie)).json();assert.equal(state.brands[0].id,'ronn-voyage');assert.equal(state.sendEnabled,false);
  assert.equal((await call('/api/brand',{...state.brands[0],from:'Ronn Voyage <dispatch@mail.ronnvoyage.com>',address:'Example postal address',segment:'test-segment'},cookie)).status,200);
  const draft=await (await call('/api/campaign',{brand:'ronn-voyage',subject:'Test',title:'Test',body:'Test message'},cookie)).json();
  assert.equal(draft.status,'Draft');
  assert.equal((await call('/api/send',{id:draft.id,confirm:'SEND'},cookie)).status,403);
  assert.equal(broadcasts,0);
  const design={rows:[makeRow([1],[{...makeBlock('text'),text:'Visual design test'}])]};
  const savedTemplate=await call('/api/template',{brand:'ronn-voyage',name:'Reusable',design},cookie);
  assert.equal(savedTemplate.status,200);
  assert.equal((await call('/api/template',{brand:'bad',name:'Invalid',design},cookie)).status,400);
  const visual=await (await call('/api/campaign',{brand:'ronn-voyage',subject:'Visual',design},cookie)).json();
  assert.equal(visual.design.rows[0].columns[0][0].text,'Visual design test');
  assert.equal((await call('/api/campaign',{id:visual.id,brand:'ronn-voyage',subject:'Legacy overwrite'},cookie)).status,400);
  const persisted=await (await call('/api/workspace',undefined,cookie)).json();
  assert.equal(persisted.templates[0].name,'Reusable');
  assert.deepEqual(persisted.campaigns.find(c=>c.id===visual.id).design,visual.design);
  process.env.SEND_ENABLED='true';
  assert.equal((await call('/api/send',{id:draft.id,confirm:'SEND'},cookie)).status,200);
  assert.equal((await call('/api/send',{id:draft.id,confirm:'SEND'},cookie)).status,409);
  assert.equal(broadcasts,1);
  assert.equal((await call('/api/send',{id:visual.id,confirm:'SEND'},cookie)).status,200);
  assert.equal(broadcasts,2);
  assert.match((await call('/api/logout',{},cookie)).headers.get('set-cookie'),/Max-Age=0/);
  assert.equal((await call('/api/workspace',undefined,cookie,'https://other.example')).status,403);
 }finally{globalThis.fetch=originalFetch}
});
test('newsletter footer includes unsubscribe placeholder',()=>{assert.match(htmlEmail({name:'Ronn Voyage',newsletter:'Dispatch',address:'Test',color:'#123456'},{subject:'Test',title:'Hello',body:'Test',url:'',cta:''}),/RESEND_UNSUBSCRIBE_URL/)});
