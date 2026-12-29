import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from './functions/api/[[path]].js';
import {services,origin} from './fake-services.mjs';
const png=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2]);
async function setup(){
 const s=services(),real=globalThis.fetch;globalThis.fetch=s.fetch;
 const call=async(who,path,json,raw)=>{const r=await onRequest({env:s.env,request:new Request(origin+'/api/'+path,{method:json||raw?'POST':'GET',headers:{Cookie:who?'__Host-jcm_access=tok-'+s.users.get(who).id:'',...(json||raw?{Origin:origin}:{}),...(json?{'Content-Type':'application/json'}:{})},...(json?{body:JSON.stringify(json)}:raw?{body:raw}:{})})});return {...(await r.json().catch(()=>({}))),status:r.status,cookie:r.headers.get('set-cookie')}};
 const join=(link,password)=>call('','join',{token:link.split('#')[1],password});
 const company=async(name,email)=>{const r=await call('admin@x.co','companies/add',{company:name,email});assert.equal(r.status,200,r.error);const j=await join(r.link,'password-'+name);assert.equal(j.status,200,j.error);return r};
 return {...s,call,join,company,end:()=>{globalThis.fetch=real}}
}
test('one company can never reach another, or JonesyCo',async()=>{
 const t=await setup(),{call,rows,store,mail}=t;
 try{
  await call('admin@x.co','brand',{name:'Ronn',newsletter:'N',color:'#111111',id:'ronn-voyage',segment:'secret-seg',from:'R <r@ronn.co>',address:'1 Main'});
  const main=await call('admin@x.co','campaign',{brand:'ronn-voyage',subject:'Private',title:'t',body:'b'});
  const A=await t.company('Alpha','a@a.co'),B=await t.company('Beta','b@b.co');
  const a=await call('a@a.co','workspace'),b=await call('b@b.co','workspace'),aBrand=a.brands[0].id,bBrand=b.brands[0].id;
  assert.equal(a.access.company,'Alpha');assert.equal(a.brands.length,1);assert.equal(a.sendEnabled,false);assert.ok(!JSON.stringify(a).includes('secret-seg')&&!JSON.stringify(a).includes('Beta'));
  const draft=await call('b@b.co','campaign',{brand:bBrand,subject:'Beta news',title:'t',body:'b'}),photo=await call('b@b.co','photo?brand='+bBrand,null,png);assert.equal(photo.status,200);
  const before=structuredClone([...rows].filter(([k])=>k!==A.id)),photos=store.size,sent=mail.length;
  for(const [brand,id,key] of [[bBrand,draft.id,photo.key],['ronn-voyage',main.id,photo.key]]){
   for(const [path,json] of [['campaign',{id,brand,subject:'x',title:'x',body:'x'}],['campaign',{brand,subject:'x'}],['brand',{id:brand,name:'x',newsletter:'x',color:'#111111'}],['template',{brand,name:'x',design:{rows:[]}}],['photo/remove',{brand,key}],['photo/remove',{brand:aBrand,key}],['send',{id,confirm:'SEND'}],['test',{id,to:'a@a.co'}],['contacts/add',{brand,email:'z@z.co',consent:true}],['contacts/edit',{brand,contact:B.id.slice(10),unsubscribed:true}],['contacts/remove',{brand,contact:B.id.slice(10)}],['companies/status',{id:B.id,status:'paused'}],['companies/add',{company:'X',email:'x@x.co'}],['companies/invite',{id:B.id,email:'a@a.co'}],['waitlist/remove',{id:'waitlist:'+'0'.repeat(64)}],['people/remove',{id:'member:'+t.users.get('b@b.co').id}],['people/role',{id:'member:'+t.users.get('b@b.co').id,role:'editor'}],['people/reset',{id:'member:'+t.users.get('b@b.co').id}]]){const r=await call('a@a.co',path,{...json,workspace:B.id});assert.ok(r.status>=400&&r.status<500,path+' '+r.status)}
   for(const path of ['photos?brand='+brand,'contacts?brand='+brand,'companies','waitlist','test/status?id='+id])assert.ok((await call('a@a.co',path)).status>=400,path);
   assert.equal((await call('a@a.co','photo?brand='+brand,null,png)).status,404);
  }
  assert.deepEqual([...rows].filter(([k])=>k!==A.id),before,'nothing outside Alpha changed');assert.equal(store.size,photos);assert.equal(mail.length,sent,'no email request was made');
  const own=await call('a@a.co','brand',{id:aBrand,name:'Alpha',newsletter:'N',color:'#222222',from:'R <r@ronn.co>',segment:'secret-seg'});assert.deepEqual([own.status,own.from,own.segment],[200,'','']);
  assert.equal((await call('a@a.co','people')).people.length,1);assert.equal((await call('admin@x.co','people')).status,404);
  assert.equal((await call('admin@x.co','workspace')).campaigns.length,1);
 }finally{t.end()}
});
test('roles, invitations, password links and pausing',async()=>{
 const t=await setup(),{call,join,users,rows}=t;
 try{
  const A=await t.company('Alpha','a@a.co');assert.equal((await join(A.link,'password-again')).status,410,'a link works once');assert.equal((await join('x#'+'0'.repeat(64),'password-again')).status,410);
  const inv=await call('a@a.co','people/invite',{email:'E@a.co',role:'editor'});assert.ok(!JSON.stringify([...rows]).includes(inv.link.split('#')[1]),'the secret is never stored');
  assert.deepEqual(await call('','join/look',{token:inv.link.split('#')[1]}),{status:200,cookie:null,kind:'invite',email:'e@a.co',company:'Alpha'});
  assert.equal((await join(inv.link,'short')).status,400);const j=await join(inv.link,'editor-password');assert.equal(j.status,200);assert.match(j.cookie,/HttpOnly; Secure/);
  const ws=await call('e@a.co','workspace');assert.equal(ws.access.role,'editor');assert.equal((await call('e@a.co','campaign',{brand:ws.brands[0].id,subject:'Hi'})).status,200);
  for(const [p,v] of [['brand',{}],['send',{}],['contacts/add',{}],['people/invite',{email:'q@q.co',role:'owner'}]])assert.equal((await call('e@a.co',p,v)).status,403,p);
  assert.equal((await call('a@a.co','people/invite',{email:'e@a.co',role:'owner'})).status,409);assert.equal((await call('a@a.co','people/invite',{email:'n@a.co',role:'admin'})).status,400);
  const list=await call('a@a.co','people'),e=list.people.find(p=>p.email==='e@a.co'),me=list.people.find(p=>p.you);assert.equal((await call('a@a.co','people/remove',{id:me.id})).status,409);
  const old=await call('a@a.co','people/reset',{id:e.id}),fresh=await call('a@a.co','people/reset',{id:e.id});assert.equal((await join(old.link,'new-password-1')).status,410);assert.equal((await join(fresh.link,'new-password-1')).status,200);assert.equal(users.get('e@a.co').password,'new-password-1');
  // An existing login is never taken over by an invitation, and an administrator can't be pulled into a company.
  users.set('has@x.co',{id:'22222222-2222-4222-8222-222222222222',password:'their-password'});
  const h=await call('a@a.co','people/invite',{email:'has@x.co',role:'editor'});assert.equal((await join(h.link,'attacker-guess')).status,409);assert.equal(users.get('has@x.co').password,'their-password');assert.equal((await join(h.link,'their-password')).status,200);
  assert.equal((await call('a@a.co','people/reset',{id:'member:22222222-2222-4222-8222-222222222222'})).status,409);
  const adm=await call('a@a.co','people/invite',{email:'admin@x.co',role:'editor'});assert.equal((await join(adm.link,'admin-password')).status,409);
  const B=await t.company('Beta','b@b.co'),two=await call('b@b.co','people/invite',{email:'e@a.co',role:'owner'});assert.equal((await join(two.link,'new-password-1')).status,409);
  assert.equal((await call('a@a.co','people/role',{id:e.id,role:'owner'})).status,200);assert.equal((await call('e@a.co','people')).status,200);
  assert.equal((await call('a@a.co','people/remove',{id:e.id})).status,200);assert.equal((await call('e@a.co','workspace')).status,403,'removal takes effect at once');
  const gone=await call('a@a.co','people/invite',{email:'c@a.co',role:'editor'}),c=(await call('a@a.co','people')).invites.find(i=>i.email==='c@a.co');assert.equal((await call('a@a.co','people/cancel',{id:c.id})).status,200);assert.equal((await join(gone.link,'password-xyz')).status,410);
  assert.equal((await call('admin@x.co','companies/status',{id:A.id,status:'paused'})).status,200);assert.equal((await call('a@a.co','workspace')).status,403);assert.equal((await call('b@b.co','workspace')).status,200);assert.equal((await call('','login',{username:'a@a.co',password:'password-Alpha'})).status,403);
  assert.equal((await call('admin@x.co','companies/status',{id:A.id,status:'active'})).status,200);assert.equal((await call('a@a.co','workspace')).status,200);assert.equal((await call('admin@x.co','companies/status',{id:'main',status:'paused'})).status,400);
  const all=await call('admin@x.co','companies');assert.deepEqual(all.companies.map(x=>[x.company,x.people]),[['Alpha',2],['Beta',1]]);assert.ok(B.link.startsWith(origin+'/join#'));
  users.set('stranger@x.co',{id:'33333333-3333-4333-8333-333333333333',password:'stranger-pass'});assert.equal((await call('','login',{username:'stranger@x.co',password:'stranger-pass'})).status,403);assert.equal((await call('stranger@x.co','workspace')).status,403);
  assert.equal((await call('a@a.co','photo?brand='+(await call('a@a.co','workspace')).brands[0].id,null,png)).status,200);t.store.set((await call('a@a.co','workspace')).brands[0].id+'/big',{key:(await call('a@a.co','workspace')).brands[0].id+'/big',size:100*1024*1024,uploaded:new Date()});assert.equal((await call('a@a.co','photo?brand='+(await call('a@a.co','workspace')).brands[0].id,null,png)).status,409);
 }finally{t.end()}
});
