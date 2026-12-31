import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from './functions/api/[[path]].js';
import {cleanDomain,fromLine,fullName} from './functions/api/_sender.mjs';
import {guides,guide,stepsText} from './public/dns-guides.js';
import {services,origin} from './fake-services.mjs';
async function setup(key='customer-key'){
 const s=services(),real=globalThis.fetch;globalThis.fetch=(...a)=>s.fetch(...a);if(key)s.env.CUSTOMER_RESEND_API_KEY=key;
 const call=async(who,path,json)=>{const r=await onRequest({env:s.env,request:new Request(origin+'/api/'+path,{method:json?'POST':'GET',headers:{Cookie:who?'__Host-jcm_access=tok-'+s.users.get(who).id:'',...(json?{Origin:origin,'Content-Type':'application/json'}:{})},...(json?{body:JSON.stringify(json)}:{})})}),text=await r.text();
  if(path.startsWith('sender')||(who&&who!=='admin@x.co'))assert.doesNotMatch(text.replace(/"(name|full)":"resend\._domainkey[.\w-]*"/g,''),/resend/i,path+' names the provider only in the signing record');return {...JSON.parse(text),status:r.status}};
 const join=(link,password)=>call('','join',{token:link.split('#')[1],password});
 const company=async(name,email)=>{const r=await call('admin@x.co','companies/add',{company:name,email});await join(r.link,'password-'+name);return r};
 // Lets a second check run without waiting ten seconds.
 const later=id=>{const x=s.rows.get(id).payload.sender;x.checked=new Date(Date.now()-60000).toISOString()};
 return {...s,s,call,join,company,later,end:()=>{globalThis.fetch=real}}
}
test('domain names are cleaned and personal addresses refused',()=>{
 for(const v of ['Example.com',' https://www.example.com/about?x=1 ','hello@example.com','example.com.'])assert.equal(cleanDomain(v),'example.com');
 assert.equal(cleanDomain('news.example.co.uk'),'news.example.co.uk');
 for(const v of ['','example','a b.com','-x.com','1.2.3.4','<b>.com','exa_mple.com','gmail.com','me@yahoo.com',{},'a'.repeat(64)+'.com'])assert.throws(()=>cleanDomain(v),e=>e.status===400,String(v));
 assert.equal(fullName('send','example.com'),'send.example.com');assert.equal(fullName('send.news','news.example.com'),'send.news.example.com');assert.equal(fullName('links.example.com','example.com'),'links.example.com');assert.equal(fullName('send','send.example.com'),'send.send.example.com');
});
test('a company adds a domain, sees its records, checks progress and starts over',async()=>{
 const t=await setup(),{call,domains,customerMail,rows}=t;
 try{
  const A=await t.company('Alpha','a@a.co');assert.deepEqual(await call('a@a.co','sender'),{open:true,domain:null,status:200});
  assert.equal((await call('a@a.co','sender/check',{})).status,404);
  const d=await call('a@a.co','sender/add',{domain:'https://Alpha.com/'});assert.deepEqual([d.status,d.domain,d.state,d.records.length],[200,'alpha.com','waiting',3]);
  assert.deepEqual(d.records[0],{type:'TXT',name:'resend._domainkey',full:'resend._domainkey.alpha.com',value:'p=MIGfMA0GCSqGSIb3',priority:null,state:'waiting'});
  rows.get(A.id).payload.sender.records.push({type:'CNAME',name:'links',value:'links1.resend-dns.com',priority:null,status:'pending'});assert.deepEqual((await call('a@a.co','sender')).records[3],{held:true,state:'checking'},'any other record that names the provider is held back');rows.get(A.id).payload.sender.records.pop();
  assert.deepEqual(d.records[1],{type:'MX',name:'send',full:'send.alpha.com',value:'feedback-smtp.us-east-1.amazonses.com',priority:10,state:'waiting'});assert.equal(d.records[2].value,'v=spf1 include:amazonses.com ~all');
  assert.ok(!JSON.stringify(d).includes([...domains.keys()][0]),'the domain ID stays on the server');
  assert.equal((await call('a@a.co','sender/add',{domain:'other.com'})).status,409);assert.equal(domains.size,1);
  assert.equal((await call('a@a.co','sender/check',{})).state,'checking');const n=customerMail.length;assert.equal((await call('a@a.co','sender/check',{})).state,'checking');assert.equal(customerMail.length,n,'repeat checks within ten seconds ask nobody');
  const live=[...domains.values()][0];live.status='verified';live.records.forEach(r=>{r.status='verified'});t.later(A.id);
  const ok=await call('a@a.co','sender/check',{});assert.equal(ok.state,'ready');assert.ok(ok.records.every(r=>r.state==='ready'));
  t.later(A.id);await call('a@a.co','sender/check',{});assert.equal(live.status,'verified','checking a working domain never restarts it');
  live.status='failed';live.records[1].status='failed';t.later(A.id);assert.equal((await call('a@a.co','sender/check',{})).state,'checking','a failed domain is asked for again');
  const ws=await call('a@a.co','workspace');assert.equal(ws.sender,undefined);assert.equal(ws.sendEnabled,false);
  for(const [p,v] of [['send',{confirm:'SEND'}],['test',{}],['contacts/add',{}]])assert.equal((await call('a@a.co',p,v)).status,409,'a ready domain does not open '+p);
  assert.equal((await call('a@a.co','sender/remove',{domain:'wrong.com'})).status,409);assert.equal(domains.size,1);
  assert.equal((await call('a@a.co','sender/remove',{domain:'alpha.com'})).domain,null);assert.equal(domains.size,0);assert.equal(rows.get(A.id).payload.sender,undefined);
  await call('a@a.co','sender/add',{domain:'alpha.com'});domains.clear();assert.equal((await call('a@a.co','sender/check',{})).status,409);assert.equal((await call('a@a.co','sender/remove',{domain:'alpha.com'})).status,200,'a domain that is already gone can still be cleared');
  assert.equal(t.mail.length,0,'JonesyCo’s own email account was never used');
 }finally{t.end()}
});
test('sender names and addresses are cleaned, and always end in the company’s domain',()=>{
 const ok=(name,user)=>fromLine('alpha.com',{name,user});
 assert.equal(ok('  Alpha   News ',' Hello@Alpha.com '),'Alpha News <hello@alpha.com>');assert.equal(ok('Café & Co. ☕','first.last'),'Café & Co. ☕ <first.last@alpha.com>');
 for(const name of ['','   ',null,{},['x'],'x'.repeat(61),'Alpha, Inc','A <x@y.com>','"A"','A\u0000B','A\u202eB','a@b','A:B','(A)','A\\B'])assert.throws(()=>ok(name,'hello'),e=>e.status===400,String(name));
 for(const user of ['',null,{},'a b','.a','a.','a..b','a@beta.com','a@alpha.com@beta.com','a@sub.alpha.com','a>','a\r\nBcc: x','é','x'.repeat(65)])assert.throws(()=>ok('Alpha',user),e=>e.status===400,String(user));
 assert.equal(ok('Alpha\r\nBcc: x'.replace(':',''),'a'),'Alpha Bcc x <a@alpha.com>','line breaks never reach the address');
});
test('each brand gets its own sender name and address, which go when the domain goes',async()=>{
 const t=await setup(),{call,rows}=t;
 try{
  const A=await t.company('Alpha','a@a.co'),saved=()=>rows.get(A.id).payload.brands.map(b=>b.from),w=await call('a@a.co','workspace'),one=w.brands[0],two=await call('a@a.co','brand',{name:'Second',newsletter:'Two',color:'#111111'});
  assert.equal((await call('a@a.co','sender/from',{brand:one.id,domain:'alpha.com',name:'A',user:'a'})).status,404,'a domain comes first');
  assert.deepEqual((await call('a@a.co','sender/add',{domain:'alpha.com'})).brands,[{id:one.id,name:'Alpha',newsletter:'Alpha Newsletter',list:false,from:'',user:''},{id:two.id,name:'Second',newsletter:'Two',list:false,from:'',user:''}]);
  const asked=t.customerMail.length,r=await call('a@a.co','sender/from',{brand:two.id,domain:'alpha.com',name:'Alpha Two',user:'Two'});
  assert.deepEqual([r.status,r.brands[1].from,r.brands[1].user,r.brands[0].user],[200,'Alpha Two','two','']);assert.deepEqual(saved(),['','Alpha Two <two@alpha.com>']);assert.equal(t.customerMail.length,asked,'choosing a name contacts nobody');
  assert.equal((await call('a@a.co','sender/from',{brand:two.id,domain:'alpha.com',name:'X',user:'x@beta.com'})).status,400);assert.equal((await call('a@a.co','sender/from',{brand:two.id,domain:'old.com',name:'X',user:'x'})).status,409);assert.deepEqual(saved(),['','Alpha Two <two@alpha.com>']);
  await call('a@a.co','brand',{id:two.id,name:'Second',newsletter:'Two',color:'#111111',from:'Fake <x@jonesyco.example>'});assert.equal(saved()[1],'Alpha Two <two@alpha.com>','Brand settings can’t change the sender');
  assert.equal((await call('a@a.co','test',{})).status,409,'a sender name does not open sending');
  await call('a@a.co','sender/remove',{domain:'alpha.com'});assert.deepEqual(saved(),['','']);assert.equal(t.mail.length,0);
 }finally{t.end()}
});
test('each brand gets its own list once the domain works, without anyone asking',async()=>{
 const t=await setup(),{call,rows,lists,domains}=t,normal=t.s.fetch;
 try{
  const A=await t.company('Alpha','a@a.co'),brands=()=>rows.get(A.id).payload.brands,ready=d=>d.brands.map(b=>b.list),work=()=>{[...domains.values()].at(-1).status='verified'};
  assert.deepEqual(ready(await call('a@a.co','sender/add',{domain:'alpha.com'})),[false]);await call('a@a.co','sender/check',{});assert.equal(lists.size,0,'no list until the domain works');
  // Trouble making the list never hides that the domain is ready, and nothing is half saved.
  work();t.later(A.id);t.s.fetch=async(u,o={})=>String(u).endsWith('/segments')&&o.method==='POST'?Response.json({message:'Resend segment limit reached'},{status:403}):normal(u,o);
  let d=await call('a@a.co','sender/check',{});assert.deepEqual([d.status,d.state,ready(d)],[200,'ready',[false]]);assert.equal(brands()[0].list,undefined);
  // The list is made but saving it fails. The next try uses that list instead of making a second.
  t.s.fetch=async(u,o={})=>o.method==='PATCH'?Response.json([]):normal(u,o);assert.deepEqual(ready(await call('a@a.co','sender/check',{})),[false]);assert.equal(lists.size,1);
  t.s.fetch=normal;d=await call('a@a.co','sender/check',{});assert.deepEqual(ready(d),[true]);assert.equal(lists.size,1);
  const [one]=lists.values();assert.equal(brands()[0].list,one.id);assert.equal(brands()[0].segment,'','kept apart from JonesyCo’s own setting');assert.ok(one.name.startsWith('Alpha / Alpha ['));
  const n=t.customerMail.length;await call('a@a.co','sender/check',{});assert.equal(t.customerMail.length,n,'finished lists are left alone');
  // A brand added later gets a list right away, and saving a brand keeps it.
  const two=await call('a@a.co','brand',{name:'Second',newsletter:'Two',color:'#111111'});assert.equal(two.status,200);assert.equal(two.list,undefined);assert.equal(lists.size,2);const kept=brands().map(b=>b.list);assert.equal(new Set(kept).size,2);
  await call('a@a.co','brand',{id:two.id,name:'Renamed',newsletter:'Two',color:'#111111',list:one.id,segment:one.id});assert.deepEqual(brands().map(b=>b.list),kept,'a request can’t choose a list');assert.equal(brands()[1].segment,'');
  for(const p of ['workspace','sender'])for(const id of kept)assert.ok(!JSON.stringify(await call('a@a.co',p)).includes(id),'list IDs stay on the server');
  for(const p of ['send','test','contacts/add'])assert.equal((await call('a@a.co',p,{})).status,409,'a list does not open '+p);
  // Changing domains keeps the subscribers.
  await call('a@a.co','sender/remove',{domain:'alpha.com'});assert.deepEqual(brands().map(b=>b.list),kept);assert.equal(lists.size,2);assert.equal(t.mail.length,0);
 }finally{t.end()}
});
test('lists are never shared between companies, or made in JonesyCo’s account',async()=>{
 const t=await setup(),{call,rows,lists,domains}=t;
 try{
  const A=await t.company('Alpha','a@a.co'),B=await t.company('Beta','b@b.co'),list=x=>rows.get(x.id).payload.brands[0].list,go=async(who,domain)=>{await call(who,'sender/add',{domain});[...domains.values()].at(-1).status='verified';return call(who,'sender/check',{})};
  await go('b@b.co','beta.com');const theirs=rows.get(B.id).payload.brands[0],before=structuredClone(rows.get(B.id));
  // Naming a brand after another company's list doesn't hand it over.
  const mine=rows.get(A.id).payload.brands[0].id;await call('a@a.co','brand',{id:mine,name:'Beta / Beta ['+theirs.id+']',newsletter:'N',color:'#111111',list:theirs.list,segment:theirs.list});await go('a@a.co','alpha.com');
  assert.ok(list(A)&&list(A)!==list(B));assert.equal(lists.size,2);
  for(const p of ['workspace','sender','sender?list='+theirs.list])assert.ok(!JSON.stringify(await call('a@a.co',p)).includes(theirs.list));
  assert.equal((await call('a@a.co','brand',{id:theirs.id,name:'X',newsletter:'X',color:'#111111'})).status,404);assert.equal((await call('a@a.co','contacts?brand='+theirs.id)).status,409);assert.deepEqual(rows.get(B.id),before);
  const n=t.customerMail.length;assert.equal((await call('admin@x.co','brand',{name:'Own',newsletter:'Own',color:'#111111'})).status,200);assert.equal(t.customerMail.length,n,'JonesyCo’s brands never use the customer account');assert.equal(t.mail.length,0);
 }finally{t.end()}
});
test('one company can never see or change another company’s domain, or JonesyCo’s',async()=>{
 const t=await setup(),{call,domains,rows}=t;
 try{
  const A=await t.company('Alpha','a@a.co'),B=await t.company('Beta','b@b.co');await call('b@b.co','sender/add',{domain:'beta.com'});const [id]=domains.keys(),before=structuredClone([...rows].filter(([k])=>k!==A.id));
  const taken=await call('a@a.co','sender/add',{domain:'beta.com'});assert.equal(taken.status,409);assert.doesNotMatch(taken.error,/Beta/);assert.equal((await call('a@a.co','sender')).domain,null);
  const aim={workspace:B.id,company:B.id,id,domain:'beta.com',sender:{id}};
  for(const p of ['sender/check','sender/remove'])assert.equal((await call('a@a.co',p,aim)).status,404);
  assert.equal((await call('a@a.co','sender?workspace='+encodeURIComponent(B.id)+'&id='+id)).domain,null);
  await call('a@a.co','sender/add',{...aim,domain:'alpha.com'});for(const p of ['sender/check','sender/remove'])await call('a@a.co',p,{...aim,domain:'alpha.com'});
  // A sender name can only be set on a brand of your own, whatever else the request claims.
  const theirs=rows.get(B.id).payload.brands[0].id;for(const brand of [theirs,'ronn-voyage',undefined,'__proto__'])assert.equal((await call('a@a.co','sender/from',{...aim,brand,domain:'alpha.com',name:'X',user:'x'})).status,404);
  assert.ok(!JSON.stringify(await call('a@a.co','sender?brand='+theirs)).includes(theirs));
  // Saving a brand can't slip a domain in either.
  const w=await call('a@a.co','workspace');await call('a@a.co','brand',{id:w.brands[0].id,name:'A',newsletter:'N',color:'#111111',sender:{id}});assert.equal(rows.get(A.id).payload.sender,undefined);
  assert.deepEqual([...rows].filter(([k])=>k!==A.id),before,'nothing outside Alpha changed');assert.equal(domains.get(id).status,'not_started');assert.equal(domains.size,1);
  const inv=await call('b@b.co','people/invite',{email:'e@b.co',role:'editor'});await t.join(inv.link,'editor-password');
  assert.equal((await call('e@b.co','sender')).status,403);for(const p of ['add','check','remove','from'])assert.equal((await call('e@b.co','sender/'+p,{domain:'beta.com'})).status,403);
  assert.equal((await call('admin@x.co','sender')).status,404);assert.equal((await call('admin@x.co','sender/add',{domain:'x.co'})).status,404);assert.equal((await call('admin@x.co','sender/from',{brand:'ronn-voyage',domain:'x.co',name:'X',user:'x'})).status,404);assert.equal((await call('','sender/from',{brand:theirs})).status,401);assert.equal((await call('','sender')).status,401);
  await call('admin@x.co','companies/status',{id:B.id,status:'paused'});assert.equal((await call('b@b.co','sender/remove',{domain:'beta.com'})).status,403);assert.equal(t.mail.length,0);
 }finally{t.end()}
});
test('without its own customer account, setup stays closed and never falls back',async()=>{
 for(const key of ['','r']){ // Missing, or the same key JonesyCo's own brands use.
  const t=await setup(key);
  try{await t.company('Alpha','a@a.co');assert.equal((await t.call('a@a.co','sender')).open,false);for(const p of ['add','check','remove','from'])assert.equal((await t.call('a@a.co','sender/'+p,{domain:'alpha.com'})).status,409);assert.equal(t.mail.length+t.customerMail.length,0);assert.equal((await t.call('admin@x.co','workspace')).status,200,'JonesyCo’s workspace is unaffected')}finally{t.end()}
 }
});
test('a failed save leaves nothing behind, and provider trouble is explained plainly',async()=>{
 const t=await setup(),{call,s,domains}=t,normal=s.fetch;
 try{
  await t.company('Alpha','a@a.co');
  s.fetch=async(u,o={})=>o.method==='PATCH'?Response.json([]):normal(u,o);assert.equal((await call('a@a.co','sender/add',{domain:'alpha.com'})).status,409);assert.equal(domains.size,0);
  s.fetch=async(u,o={})=>String(u).includes('api.resend.com')?Response.json({message:'Resend is down'},{status:500}):normal(u,o);assert.equal((await call('a@a.co','sender/add',{domain:'alpha.com'})).status,502);
  s.fetch=async(u,o={})=>{if(String(u).includes('api.resend.com'))throw Error('network');return normal(u,o)};assert.equal((await call('a@a.co','sender/add',{domain:'alpha.com'})).status,502);
  s.fetch=normal;assert.equal((await call('a@a.co','sender/add',{domain:'alpha.com'})).status,200);
 }finally{t.end()}
});
test('every provider has clear steps, and the message to a helper is complete',()=>{
 const d={domain:'alpha.com',records:[{type:'TXT',name:'resend._domainkey',full:'resend._domainkey.alpha.com',value:'p=KEY',priority:null},{type:'MX',name:'send',full:'send.alpha.com',value:'mx.example.net',priority:10},{held:true,state:'waiting'}]};
 assert.equal(new Set(guides.map(g=>g.id)).size,guides.length);assert.equal(guide('nope'),null);
 for(const g of guides){assert.ok(g.name&&g.steps.length>=3&&g.labels.name&&g.labels.value,g.id);assert.doesNotMatch(JSON.stringify(g),/resend|[\u2013\u2014]/i,g.id)}
 for(const g of [null,...guides]){const t=stepsText(d,g);for(const part of ['alpha.com','resend._domainkey','p=KEY','Type: MX','mx.example.net','Priority: 10'])assert.ok(t.includes(part),part);assert.doesNotMatch(t,/undefined|null|password/);if(g?.warn)assert.ok(t.includes(g.warn),'the warning travels with the steps')}
 for(const id of ['namecheap','wix'])assert.match(guide(id).warn,/current email/);
});
