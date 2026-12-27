import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from './functions/api/[[path]].js';
const origin='https://mail.example.com',env={APP_ORIGIN:origin,SUPABASE_URL:'https://db.example.com',SUPABASE_PUBLISHABLE_KEY:'p',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',RESEND_API_KEY:'r',ADMIN_USER_IDS:'owner'};
const rows=new Map();
const call=(path,body,{cookie='',from=origin}={})=>onRequest({env,request:new Request(origin+path,{method:body?'POST':'GET',headers:{Cookie:cookie,...(body?{Origin:from,'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})})});
test('waitlist: join, duplicates, validation, privacy, limit and removal',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(url,o={})=>{const u=new URL(url),q=u.searchParams,m=o.method||'GET';
  if(u.pathname==='/auth/v1/user')return o.headers.Authorization==='Bearer t'?Response.json({id:'owner'}):Response.json({},{status:401});
  if(m==='POST'){assert.match(o.headers.Prefer,/ignore-duplicates/);const r=JSON.parse(o.body);if(!rows.has(r.id))rows.set(r.id,r);return new Response(null,{status:201})}
  if(m==='DELETE'){rows.delete(q.get('id').slice(3));return new Response(null,{status:204})}
  assert.equal(q.get('id'),'like.waitlist:*');const after=q.get('updated_at')?.slice(3)||'';return Response.json([...rows.values()].filter(r=>r.updated_at>after).slice(+q.get('offset')||0).slice(0,+q.get('limit')))};
 try{
  const ada={name:'Ada',email:'Ada@Example.com ',use:'Nonprofit'};
  assert.equal((await call('/api/waitlist/join',ada)).status,200);assert.equal((await call('/api/waitlist/join',{...ada,name:'Again'})).status,200);assert.equal(rows.size,1);
  assert.equal((await call('/api/waitlist/join',{name:'',email:'a@b.co'})).status,400);assert.equal((await call('/api/waitlist/join',{name:'A',email:'nope'})).status,400);assert.equal((await call('/api/waitlist/join',{name:'A',email:'a@b.co',use:'x'})).status,400);
  assert.equal((await call('/api/waitlist/join',{...ada,email:'bot@b.co',website:'x'})).status,200);assert.equal(rows.size,1);
  assert.equal((await call('/api/waitlist/join',ada,{from:'https://evil.example'})).status,403);
  assert.equal((await call('/api/waitlist')).status,401);assert.equal((await call('/api/waitlist/remove',{id:[...rows.keys()][0]})).status,401);
  const cookie='__Host-jcm_access=t',{people}=await(await call('/api/waitlist',undefined,{cookie})).json();
  assert.deepEqual([people[0].name,people[0].email,people[0].use],['Ada','ada@example.com','Nonprofit']);
  assert.equal((await call('/api/waitlist/remove',{id:'main'},{cookie})).status,400);assert.equal((await call('/api/waitlist/remove',{id:people[0].id},{cookie})).status,200);assert.equal(rows.size,0);
  for(let i=0;i<60;i++)assert.equal((await call('/api/waitlist/join',{name:'P',email:'p'+i+'@b.co'})).status,200);
  assert.equal((await call('/api/waitlist/join',{name:'P',email:'last@b.co'})).status,429);
 }finally{globalThis.fetch=original}
});
