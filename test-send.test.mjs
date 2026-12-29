import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from './functions/api/[[path]].js';
const origin='https://mail.example.com',env={APP_ORIGIN:origin,SUPABASE_URL:'https://db.example.com',SUPABASE_PUBLISHABLE_KEY:'p',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',RESEND_API_KEY:'r',ADMIN_USER_IDS:'owner',SEND_ENABLED:'true'};
const id='49a3999c-0ce1-4ea6-ab68-afcd6dc2e794',row={payload:{brands:[{id:'a',name:'A',newsletter:'A',color:'#111111',from:'A <a@b.co>',address:'1 Main',segment:'seg'}],campaigns:[{id:'c1',brand:'a',subject:'Hello',title:'Hi',body:'Text',status:'Scheduled'}]},updated_at:'x'};
const call=(path,json,{cookie='__Host-jcm_access=t',e=env}={})=>onRequest({env:e,request:new Request(origin+path,{method:json?'POST':'GET',headers:{Cookie:cookie,...(json?{Origin:origin,'Content-Type':'application/json'}:{})},...(json?{body:JSON.stringify(json)}:{})})});
test('a test goes to one address and never to the list',async()=>{
 const original=globalThis.fetch,sent=[];
 globalThis.fetch=async(url,o={})=>{const u=new URL(url);if(u.pathname==='/auth/v1/user')return Response.json({id:'owner',email:'me@b.co'});
  if(u.hostname==='api.resend.com'){assert.ok(u.pathname.startsWith('/emails'),'only single emails');if(o.method==='POST'){sent.push(JSON.parse(o.body));return Response.json({id})}return Response.json({last_event:'delivered'})}
  assert.equal(o.method||'GET','GET','the workspace is never changed');return Response.json([structuredClone(row)])};
 try{
  assert.equal((await call('/api/test',{id:'c1',to:'me@b.co'},{cookie:''})).status,401);
  assert.equal((await call('/api/test',{id:'c1',to:'me@b.co'},{e:{...env,SEND_ENABLED:'false'}})).status,403);
  for(const to of ['','nope','a@b.co,c@d.co',['a@b.co','c@d.co'],'X <a@b.co>'])assert.equal((await call('/api/test',{id:'c1',to})).status,400);
  assert.equal((await call('/api/test',{id:'zz',to:'me@b.co'})).status,404);assert.equal(sent.length,0);
  assert.deepEqual(await(await call('/api/test',{id:'c1',to:' me@b.co '})).json(),{id});
  assert.deepEqual(sent[0].to,['me@b.co']);assert.equal(sent[0].subject,'[Test] Hello');assert.ok(!sent[0].html.includes('RESEND_UNSUBSCRIBE_URL'));assert.equal(sent[0].segment_id,undefined);
  assert.deepEqual(await(await call('/api/test/status?id='+id)).json(),{event:'delivered'});assert.equal((await call('/api/test/status?id=../broadcasts')).status,400);
  assert.equal((await(await call('/api/workspace')).json()).me,'me@b.co');
 }finally{globalThis.fetch=original}
});
