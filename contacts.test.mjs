import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from './functions/api/[[path]].js';
import {parseList} from './public/audience.js';
const origin='https://mail.example.com',env={APP_ORIGIN:origin,SUPABASE_URL:'https://db.example.com',SUPABASE_PUBLISHABLE_KEY:'p',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',RESEND_API_KEY:'r',ADMIN_USER_IDS:'owner'};
const U=n=>'00000000-0000-4000-8000-00000000000'+n,row={payload:{brands:[{id:'a',name:'A',segment:'seg'},{id:'b',name:'B',segment:''}],campaigns:[]},updated_at:'x'};
const call=(p,json,cookie='__Host-jcm_access=t',from=origin)=>onRequest({env,request:new Request(origin+'/api/contacts/'+p,{method:'POST',headers:{Cookie:cookie,Origin:from,'Content-Type':'application/json'},body:JSON.stringify(json)})});
test('subscribers: add, edit, unsubscribe, resubscribe, remove',async()=>{
 const original=globalThis.fetch,log=[],known={'old@b.co':{id:U(1),email:'old@b.co',unsubscribed:false},'gone@b.co':{id:U(2),email:'gone@b.co',unsubscribed:true}};let busy=1;
 globalThis.fetch=async(url,o={})=>{const u=new URL(url),m=o.method||'GET';if(u.pathname==='/auth/v1/user')return o.headers.Authorization==='Bearer t'?Response.json({id:'owner'}):Response.json({},{status:401});if(u.hostname!=='api.resend.com'){assert.equal(m,'GET');return Response.json([structuredClone(row)])}
  if(m==='GET'){if(busy-->0)return Response.json({},{status:429});const c=known[decodeURIComponent(u.pathname.split('/')[2])];return c?Response.json(c):Response.json({},{status:404})}
  log.push([m,u.pathname,o.body?JSON.parse(o.body):null]);return Response.json({id:U(3)})};
 try{
  const add={brand:'a',email:' New@B.co ',first_name:'Ada',consent:true};
  assert.equal((await call('add',add,'')).status,401);assert.equal((await call('add',add,undefined,'https://evil.example')).status,403);
  assert.equal((await call('add',{...add,consent:false})).status,400);assert.equal((await call('add',{...add,email:'nope'})).status,400);assert.equal((await call('add',{...add,brand:'b'})).status,400);assert.equal((await call('add',{...add,brand:'z'})).status,404);assert.equal(log.length,0);
  assert.equal((await(await call('add',add)).json()).email,'new@b.co');assert.deepEqual(log.pop(),['POST','/contacts',{email:'new@b.co',first_name:'Ada',segments:[{id:'seg'}]}]);
  assert.equal((await call('add',{...add,email:'old@b.co'})).status,200);assert.deepEqual(log.pop(),['POST','/contacts/'+U(1)+'/segments/seg',null]);
  assert.equal((await call('add',{...add,email:'gone@b.co'})).status,409);assert.equal(log.length,0);
  assert.equal((await call('edit',{brand:'a',contact:U(1),unsubscribed:true})).status,200);assert.deepEqual(log.pop(),['PATCH','/contacts/'+U(1),{unsubscribed:true}]);
  assert.equal((await call('edit',{brand:'a',contact:U(2),unsubscribed:false})).status,400);assert.equal((await call('edit',{brand:'a',contact:U(2),unsubscribed:false,consent:true})).status,200);log.pop();
  assert.equal((await call('edit',{brand:'a',contact:'../x',first_name:'a'})).status,400);assert.equal((await call('edit',{brand:'a',contact:U(1)})).status,400);
  assert.equal((await call('remove',{brand:'a',contact:U(1)})).status,200);assert.deepEqual(log.pop(),['DELETE','/contacts/'+U(1)+'/segments/seg',null]);assert.equal(log.length,0);
 }finally{globalThis.fetch=original}
});
test('list import reads common formats',()=>{
 assert.deepEqual(parseList('\ufeffEmail,First Name,Last Name\r\nA@b.co,"Lee, Jr",Ray\r\na@b.co,x,y\r\nbad,,\r\n'),{people:[{email:'a@b.co',first_name:'Lee, Jr',last_name:'Ray'}],bad:1});
 assert.deepEqual(parseList('a@b.co\nAda Love Lace <c@d.co>').people,[{email:'a@b.co',first_name:'',last_name:''},{email:'c@d.co',first_name:'Ada',last_name:'Love Lace'}]);
 assert.deepEqual(parseList('Name\tEmail\nAda Byron\ta@b.co').people,[{email:'a@b.co',first_name:'Ada',last_name:'Byron'}]);assert.equal(parseList('').people.length,0);
});
