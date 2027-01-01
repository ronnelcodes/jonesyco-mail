import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest as api} from './functions/api/[[path]].js';
import {onRequest} from './functions/unsubscribe/[[path]].js';
import {unsubscribeLinks,unsubscribeHeaders,withLink,openLink,stillWant} from './functions/api/_unsubscribe.mjs';
import {htmlEmail} from './functions/api/_mail.mjs';
import {services,origin} from './fake-services.mjs';
async function setup(){
 const s=services(),real=globalThis.fetch;globalThis.fetch=(...a)=>s.fetch(...a);
 const call=async(who,path,json)=>{const r=await api({env:s.env,request:new Request(origin+'/api/'+path,{method:json?'POST':'GET',headers:{Cookie:who?'__Host-jcm_access=tok-'+s.users.get(who).id:'',...(json?{Origin:origin,'Content-Type':'application/json'}:{})},...(json?{body:JSON.stringify(json)}:{})})}),text=await r.text();return {...JSON.parse(text),text,status:r.status}};
 const company=async(name,email)=>{const r=await call('admin@x.co','companies/add',{company:name,email});await call('','join',{token:r.link.split('#')[1],password:'password-'+name});return r};
 const db=async query=>(await s.fetch('https://db.example.com/rest/v1/jonesyco_mail_workspace'+query,{headers:{apikey:'sb_secret_test'}})).json();
 const links=async id=>{const row={state:s.rows.get(id).payload};return unsubscribeLinks(origin,id,row,async r=>{s.rows.get(id).payload=structuredClone(r.state)})};
 // body: undefined opens the page, a string is posted as a form.
 const visit=async(link,body,type='application/x-www-form-urlencoded')=>{const r=await onRequest({env:s.env,request:new Request(link,body===undefined?{}:{method:'POST',headers:{'Content-Type':type},body})});return {status:r.status,headers:r.headers,text:await r.text()}};
 return {...s,s,call,company,db,links,visit,left:()=>[...s.rows.keys()].filter(k=>k.startsWith('left:')),end:()=>{globalThis.fetch=real}}
}
const R='reader@example.com';
test('leaving one newsletter leaves only that one, and no other company',async()=>{
 const t=await setup();
 try{
  const A=await t.company('Alpha','a@a.co'),B=await t.company('Beta','b@b.co'),two=await t.call('a@a.co','brand',{name:'Second',newsletter:'Alpha Two',color:'#111111'});
  const a1=t.rows.get(A.id).payload.brands[0].id,b1=t.rows.get(B.id).payload.brands[0].id,la=await t.links(A.id),lb=await t.links(B.id),link=await la(a1,' Reader@Example.com ');
  const wants=async()=>[await stillWant(t.db,A.id,a1,[R]),await stillWant(t.db,A.id,two.id,[R]),await stillWant(t.db,B.id,b1,[R])].map(x=>x.length);
  let p=await t.visit(link);assert.equal(p.status,200);assert.match(p.text,/Unsubscribe from Alpha Newsletter\?/);assert.match(p.text,/r•••@example\.com/);assert.ok(!p.text.includes(R),'the whole address is not shown');
  assert.doesNotMatch(p.text,/resend|Beta/i,'readers never see the provider or another company');assert.deepEqual(t.left(),[],'opening the page changes nothing');assert.deepEqual(await wants(),[1,1,1]);
  p=await t.visit(link,'scope=brand');assert.match(p.text,/You’re unsubscribed/);assert.match(p.text,/Stop every newsletter from Alpha/);assert.deepEqual(await wants(),[0,1,1]);
  await t.visit(link,'scope=brand');assert.equal(t.left().length,1,'twice is the same as once');assert.match((await t.visit(link)).text,/You’re unsubscribed/);
  p=await t.visit(link,'scope=all');assert.match(p.text,/any more newsletters from Alpha/);assert.deepEqual(await wants(),[0,0,1],'Beta’s reader is untouched');
  p=await t.visit(await lb(b1,R));assert.match(p.text,/Unsubscribe from Beta Newsletter\?/);assert.doesNotMatch(p.text,/Alpha|every newsletter/);
  assert.deepEqual(await stillWant(t.db,A.id,a1,['other@example.com','READER@example.com']),['other@example.com']);
  assert.ok(!JSON.stringify(t.left().map(k=>t.rows.get(k))).includes('example.com'),'the record holds no address');
  assert.equal(t.mail.length+t.customerMail.length,0,'no email account was used');
 }finally{t.end()}
});
test('an email app’s own unsubscribe button works in one step',async()=>{
 const t=await setup();
 try{
  const A=await t.company('Alpha','a@a.co'),brand=t.rows.get(A.id).payload.brands[0].id,make=await t.links(A.id);
  const h=unsubscribeHeaders(await make(brand,R));assert.equal(h['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');const url=h['List-Unsubscribe'].slice(1,-1);assert.ok(url.startsWith('https://'));
  const p=await t.visit(url,'List-Unsubscribe=One-Click');assert.deepEqual([p.status,p.text],[200,'']);assert.deepEqual(await stillWant(t.db,A.id,brand,[R]),[]);
  for(const [email,body,type] of [['m@example.com','--x\r\nContent-Disposition: form-data; name="List-Unsubscribe"\r\n\r\nOne-Click\r\n--x--','multipart/form-data; boundary=x'],['e@example.com',''],['big@example.com','x'.repeat(50000)]]){assert.equal((await t.visit(await make(brand,email),body,type)).status,200);assert.deepEqual(await stillWant(t.db,A.id,brand,[email]),[])}
  t.rows.get(A.id).payload.status='paused';assert.equal((await t.visit(await make(brand,'p@example.com'),'scope=brand')).status,200);assert.deepEqual(await stillWant(t.db,A.id,brand,['p@example.com']),[],'a paused company’s readers can still leave');
 }finally{t.end()}
});
test('a link can’t be changed, guessed or moved to another company',async()=>{
 const t=await setup();
 try{
  const A=await t.company('Alpha','a@a.co'),B=await t.company('Beta','b@b.co'),la=await t.links(A.id);await t.links(B.id);
  const brand=t.rows.get(A.id).payload.brands[0].id,link=await la(brand,R),token=link.split('/').pop(),raw=Buffer.from(token,'base64url');
  assert.ok(!raw.toString('latin1').includes('reader'),'the address can’t be read from the link');
  const moved=Buffer.from(raw);Buffer.from(B.id.slice(10).replaceAll('-',''),'hex').copy(moved);const bent=Buffer.from(raw);bent[bent.length-1]^=1;
  for(const bad of [moved.toString('base64url'),bent.toString('base64url'),token.slice(0,-4),token+'AAAA','','x','a'.repeat(120),'a'.repeat(5000),'..%2f'+token]){const p=await t.visit(origin+'/unsubscribe/'+bad,'scope=all');assert.equal(p.status,404,bad.slice(0,20));assert.equal((await t.visit(origin+'/unsubscribe/'+bad)).status,404)}
  assert.deepEqual(t.left(),[]);
  const b1=t.rows.get(B.id).payload.brands[0].id;await assert.rejects(la(b1,R),e=>e.status===400,'a company can’t make links for another company’s brand');
  await assert.rejects(unsubscribeLinks(origin,'main',{state:{brands:[]}},()=>{}),e=>e.status===400,'JonesyCo’s own brands never use these');await assert.rejects(stillWant(t.db,'main','x',[R]));
  for(const who of ['a@a.co','b@b.co']){const w=await t.call(who,'workspace');assert.equal(w.status,200);assert.equal(w.leave,undefined);for(const id of [A.id,B.id])assert.ok(!w.text.includes(t.rows.get(id).payload.leave),'the secret stays on the server')}
  await t.call('a@a.co','brand',{...t.rows.get(A.id).payload.brands[0],name:'Renamed'});assert.equal((await t.visit(link)).status,200,'links in old newsletters survive later changes');
  assert.notEqual(t.rows.get(A.id).payload.leave,t.rows.get(B.id).payload.leave);assert.equal((await t.visit(link)).headers.get('referrer-policy'),'no-referrer');
 }finally{t.end()}
});
test('problems never look like success, and names are shown safely',async()=>{
 const t=await setup();
 try{
  const A=await t.company('Alpha','a@a.co'),p=t.rows.get(A.id).payload,brand=p.brands[0];
  await assert.rejects(unsubscribeLinks(origin,A.id,{state:p},async()=>{throw Error('busy')}));assert.equal(p.leave,undefined,'no links are made from a secret that wasn’t saved');
  const link=await (await t.links(A.id))(brand.id,R);Object.assign(t.rows.get(A.id).payload.brands[0],{newsletter:'<script>x</script>',color:'red;}'});
  assert.doesNotMatch((await t.visit(link)).text,/<script|red;/);
  globalThis.fetch=async()=>new Response('{}',{status:500});for(const body of [undefined,'scope=brand','List-Unsubscribe=One-Click']){const r=await t.visit(link,body);assert.equal(r.status,503);assert.match(r.text,body===undefined?/didn’t load/:/haven’t been unsubscribed yet/)}
  await assert.rejects(stillWant(async()=>{throw Error('down')},A.id,brand.id,[R]),'sending stops if the record can’t be read');
  globalThis.fetch=(...a)=>t.s.fetch(...a);const r=await onRequest({env:{},request:new Request(link)});assert.equal(r.status,503);
  const html=withLink(htmlEmail({name:'A',newsletter:'N',color:'#111111',address:'x'},{title:'t',body:'b'}),link);assert.ok(html.includes('href="'+link+'"'));assert.doesNotMatch(html,/RESEND/);assert.throws(()=>withLink('<p>none</p>',link));
  assert.equal(await openLink(t.db,null),null);
 }finally{t.end()}
});
