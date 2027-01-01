import {normalizeDesign} from './_design.mjs';
import {htmlEmail,validateSend} from './_mail.mjs';
import {addContact,editContact,removeContact} from './_contacts.mjs';
import {companies,addCompany,ownerInvite,people,changePeople,lookLink,useLink,member,isWorkspace} from './_companies.mjs';
import {senderView,changeSender,makeLists} from './_sender.mjs';
import {PHOTO_MAX,BRAND_BYTES,BRAND_COUNT,BRANDS_MAX,COMPANY_BYTES,COMPANY_BRANDS,TYPES,keyPattern,sniff,listPhotos} from './_photos.mjs';

let ENV={};
const env=n=>ENV[n];
class HttpError extends Error{constructor(status,message){super(message);this.status=status}}
const fail=(status,message)=>{throw new HttpError(status,message)};
const cookieName='__Host-jcm_access';
function json(status,data,cookie){return Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow',...(cookie?{'Set-Cookie':cookie}:{})}})}
function token(req){return (req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(cookieName+'='))?.slice(cookieName.length+1)||''}
const makeCookie=(value,age)=>cookieName+'='+value+'; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age='+age;
async function body(req){if(!(req.headers.get('content-type')||'').startsWith('application/json'))fail(415,'Expected JSON.');const reader=req.body?.getReader();if(!reader)fail(400,'Missing request body.');let n=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>250000){await reader.cancel();fail(413,'Request too large.')}parts.push(value)}try{return JSON.parse(Buffer.concat(parts).toString('utf8'))}catch{fail(400,'Invalid JSON.')}}
async function bytes(req,max){const reader=req.body?.getReader();if(!reader)fail(400,'Choose a photo.');let n=0,parts=[];while(true){const {done,value}=await reader.read();if(done)break;n+=value.byteLength;if(n>max){await reader.cancel();fail(413,'Photos can be up to 5 MB.')}parts.push(value)}const all=new Uint8Array(n);let at=0;for(const p of parts){all.set(p,at);at+=p.byteLength}return all}
const bucket=()=>ENV.PHOTOS||fail(503,'Photo storage is not connected yet. Add the PHOTOS bucket in Cloudflare.');
const photoItem=(c,o)=>({key:o.key,url:c.origin+'/photos/'+o.key,name:o.customMetadata?.name||'Photo',size:o.size,added:new Date(o.uploaded).toISOString()});
const fields=(obj,keys)=>Object.fromEntries(keys.map(k=>[k,String(obj[k]??'').trim().slice(0,k==='body'?35000:2000)]));
const initial={brands:[{id:'ronn-voyage',name:'Ronn Voyage Travel',newsletter:'The Ronn Voyage Dispatch',color:'#0A1E3F',from:'',address:'',segment:''}],campaigns:[]};

// A company never needs its list ID, so it stays on the server.
const publicBrand=({list,...b})=>b;
const NOT_READY='Sending isn’t set up for your company yet. JonesyCo will let you know when it’s ready.';

function settings(){
 const c={db:env('SUPABASE_URL')?.replace(/\/$/,''),publishable:env('SUPABASE_PUBLISHABLE_KEY'),secret:env('SUPABASE_SERVICE_ROLE_KEY'),resend:env('RESEND_API_KEY'),customer:env('CUSTOMER_RESEND_API_KEY'),origin:env('APP_ORIGIN')?.replace(/\/$/,''),admins:(env('ADMIN_USER_IDS')||'').split(',').map(x=>x.trim()).filter(Boolean),send:env('SEND_ENABLED')==='true'};
 if(!c.db||!c.publishable||!c.secret||!c.resend||!c.origin||!c.admins.length)fail(503,'Hosted configuration is incomplete.');
 if(!c.origin.startsWith('https://')||!c.db.startsWith('https://'))fail(503,'HTTPS configuration required.');
 return c
}
async function provider(url,options,service){const response=await fetch(url,{...options,signal:AbortSignal.timeout(12000)});let result;try{result=await response.json()}catch{result={}}if(!response.ok){if(service==='auth')fail(response.status===429?429:401,response.status===429?'Too many sign-in attempts. Try again later.':'Sign-in failed or session expired.');if(service==='db'&&response.status===409)fail(409,'Workspace changed. Reload and retry.');fail(502,service+' request failed ('+response.status+').')}return result}
const authHeaders=c=>({apikey:c.publishable,'Content-Type':'application/json'});
// Decides which one workspace this person may use. JonesyCo administrators use 'main'. Everyone else must have
// a member row, which names their company and role. Nothing in a request can choose the workspace.
async function access(c,user){
 if(!user?.id)fail(401,'Please sign in.');
 if(c.admins.includes(user.id)){c.workspace='main';return {id:user.id,email:user.email||'',admin:true,role:'owner'}}
 const m=await member(database(c),user.id);if(!m||!isWorkspace(m.workspace))fail(403,'You do not have access to a workspace.');
 c.workspace=m.workspace;c.first=await read(c);
 if(c.first.state.status!=='active')fail(403,'This workspace is paused. Contact JonesyCo.');
 return {id:user.id,email:m.email,admin:false,role:m.role==='owner'?'owner':'editor'}
}
async function signedInUser(c,t){
 if(!t||t.length>5000)fail(401,'Please sign in.');
 return access(c,await provider(c.db+'/auth/v1/user',{headers:{...authHeaders(c),Authorization:'Bearer '+t}},'auth'))
}
const database=c=>async(query,method='GET',data)=>{
 const r=await fetch(table(c)+query,{method,headers:{...dbHeaders(c),Prefer:'return=minimal'},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(12000)});
 if(!r.ok)fail(r.status===409?409:502,r.status===409?'That already exists. Reload and try again.':'The database could not be reached. Try again.');
 return method==='GET'?r.json():null
};
const login=c=>async(path,method,data)=>{
 const admin=path.startsWith('/admin/'),r=await fetch(c.db+'/auth/v1'+path,{method,headers:admin?dbHeaders(c):authHeaders(c),body:JSON.stringify(data),signal:AbortSignal.timeout(12000)});
 let v={};try{v=await r.json()}catch{}return {ok:r.ok,status:r.status,data:v}
};
function dbHeaders(c){return {apikey:c.secret,...(!c.secret.startsWith('sb_secret_')?{Authorization:'Bearer '+c.secret}:{}),'Content-Type':'application/json'}}
const table=c=>c.db+'/rest/v1/jonesyco_mail_workspace';
async function read(c){
 if(c.first){const row=c.first;c.first=null;return row}
 const r=await provider(table(c)+'?id=eq.'+encodeURIComponent(c.workspace)+'&select=payload,updated_at',{headers:dbHeaders(c)},'db');if(c.workspace!=='main'&&!r[0])fail(403,'You do not have access to a workspace.');return {state:r[0]?.payload||structuredClone(initial),version:r[0]?.updated_at||null}}
async function write(c,row){
 const t=Math.max(Date.now(),row.version?Date.parse(row.version)+1:0),stamp=new Date(t).toISOString();
 const data={id:c.workspace,payload:row.state,updated_at:stamp};
 const r=await provider(table(c)+(row.version?'?id=eq.'+encodeURIComponent(c.workspace)+'&updated_at=eq.'+encodeURIComponent(row.version):''),{method:row.version?'PATCH':'POST',headers:{...dbHeaders(c),Prefer:'return=representation'},body:JSON.stringify(data)},'db');
 if(!Array.isArray(r)||r.length!==1)fail(409,'Workspace changed. Reload and retry.');row.version=r[0].updated_at;
}
// Waitlist. Each person is one row in the same private table, with an id of waitlist:<hash of the email>,
// so signing up twice keeps one entry. Only administrators can read the list.
const WAITLIST='id=like.'+encodeURIComponent('waitlist:*'),WAITLIST_HOURLY=60;
const emailId=async email=>'waitlist:'+[...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256',new TextEncoder().encode(email)))].map(b=>b.toString(16).padStart(2,'0')).join('');
async function joinWaitlist(c,v){
 if(v.website)return; // Hidden field that only bots fill in.
 const name=String(v.name||'').trim(),email=String(v.email||'').trim().toLowerCase(),use=String(v.use||'').trim();
 if(!name||name.length>100)fail(400,'Enter your name.');
 if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Enter a valid email address.');
 if(!['','Small business','Author or creator','Nonprofit','Something else'].includes(use))fail(400,'Choose one of the listed options.');
 const recent=await provider(table(c)+'?'+WAITLIST+'&updated_at=gt.'+encodeURIComponent(new Date(Date.now()-3600e3).toISOString())+'&select=id&limit='+WAITLIST_HOURLY,{headers:dbHeaders(c)},'db');
 if(recent.length>=WAITLIST_HOURLY)fail(429,'We are getting a lot of requests. Please try again in an hour.');
 await provider(table(c)+'?on_conflict=id',{method:'POST',headers:{...dbHeaders(c),Prefer:'resolution=ignore-duplicates,return=minimal'},body:JSON.stringify({id:await emailId(email),payload:{name,email,use},updated_at:new Date().toISOString()})},'db');
}
async function readWaitlist(c){
 const people=[];
 for(let offset=0;offset<20000;offset+=1000){const rows=await provider(table(c)+'?'+WAITLIST+'&select=id,payload,updated_at&order=updated_at.desc,id&limit=1000&offset='+offset,{headers:dbHeaders(c)},'db');people.push(...rows.map(r=>({id:r.id,name:r.payload.name,email:r.payload.email,use:r.payload.use,joined:r.updated_at})));if(rows.length<1000)break}
 return people
}
const resend=(c,path,method='GET',data)=>provider('https://api.resend.com'+path,{method,headers:{Authorization:'Bearer '+c.resend,'Content-Type':'application/json'},...(data?{body:JSON.stringify(data)}:{})},'Resend');
export async function onRequest(context){ENV=context.env;const req=context.request;
 try{
  const c=settings(),url=new URL(req.url),path=url.pathname,method=req.method;
  if(url.origin!==c.origin)fail(403,'Use the configured JonesyCo Mail address.');
  if(!['GET','POST'].includes(method))fail(405,'Method not allowed.');
  if(method==='POST'&&req.headers.get('origin')!==c.origin)fail(403,'Origin rejected.');
  if(path==='/api/login'&&method==='POST'){
    const v=await body(req);const email=String(v.username||'').trim().toLowerCase(),password=String(v.password||'');
    if(!email||!password||password.length>512||email.length>320)fail(400,'Enter your email and password.');
    const result=await provider(c.db+'/auth/v1/token?grant_type=password',{method:'POST',headers:authHeaders(c),body:JSON.stringify({email,password})},'auth');
    if(!result.access_token)fail(401,'Sign-in failed or session expired.');await access(c,result.user);
    const age=Math.max(1,Math.min(Number(result.expires_in)||3600,3600));
    return json(200,{ok:true},makeCookie(result.access_token,age))
  }
  if(path==='/api/logout'&&method==='POST')return json(200,{ok:true},makeCookie('',0));
  if(path==='/api/waitlist/join'&&method==='POST'){await joinWaitlist(c,await body(req));return json(200,{ok:true})}
  if(path==='/api/session'&&method==='GET'){
    // Tells the public pages only whether this browser is signed in. Visitors get false, not an error.
    let signedIn=false;if(token(req))try{await signedInUser(c,token(req));signedIn=true}catch{}
    return json(200,{signedIn})
  }
  if(path==='/api/join/look'&&method==='POST')return json(200,await lookLink(database(c),await body(req)));
  if(path==='/api/join'&&method==='POST'){
    const v=await body(req),{email}=await useLink(c,database(c),login(c),v),r=await login(c)('/token?grant_type=password','POST',{email,password:String(v.password)});
    return r.ok&&r.data.access_token?json(200,{ok:true,signedIn:true},makeCookie(r.data.access_token,Math.max(1,Math.min(Number(r.data.expires_in)||3600,3600)))):json(200,{ok:true,signedIn:false})
  }
  const me=await signedInUser(c,token(req)),area=path.split('/')[2];
  if(!me.admin){
    // The company list and waitlist belong to JonesyCo. To a company, they do not exist.
    if(['waitlist','companies'].includes(area))fail(404,'Not found.');
    if(me.role!=='owner'&&['brand','send','contacts','people','sender'].includes(area))fail(403,'Only an owner can do that.');
    // Until a company has its own sender, nothing it does can reach JonesyCo's email account.
    if(['send','contacts','test'].includes(area))fail(409,NOT_READY);
  }
  if(path==='/api/companies'&&method==='GET')return json(200,await companies(database(c)));
  if(path==='/api/people'&&method==='GET'){if(me.admin)fail(404,'Not found.');return json(200,await people(database(c),c.workspace,me))}
  if(path==='/api/sender'&&method==='GET'){if(me.admin)fail(404,'Not found.');return json(200,senderView(c,(await read(c)).state))}
  if(path==='/api/waitlist'&&method==='GET')return json(200,{people:await readWaitlist(c)});
  if(path==='/api/workspace'&&method==='GET'){const {sender,leave,...state}=(await read(c)).state;return json(200,{...state,brands:state.brands.map(publicBrand),live:true,sendEnabled:me.admin&&c.send,me:me.email,access:{admin:me.admin,role:me.role,company:me.admin?'JonesyCo':state.company}})}
  if(path==='/api/contacts'&&method==='GET'){
    const {state}=await read(c);const brand=state.brands.find(b=>b.id===url.searchParams.get('brand'));if(!brand)fail(404,'Unknown brand.');
    if(!brand.segment)return json(200,{data:[]});let data=[],cursor='';
    do {const r=await resend(c,'/segments/'+encodeURIComponent(brand.segment)+'/contacts?limit=100'+(cursor?'&after='+encodeURIComponent(cursor):''));data.push(...(r.data||[]));cursor=r.has_more?r.data.at(-1)?.id:''}while(cursor&&data.length<1000);
    return json(200,{data})
  }
  if(path==='/api/test/status'&&method==='GET'){
    const id=url.searchParams.get('id')||'';if(!/^[0-9a-f-]{36}$/i.test(id))fail(400,'Unknown test.');
    return json(200,{event:String((await resend(c,'/emails/'+id)).last_event||'')})
  }
  if(path==='/api/photos'&&method==='GET'){
    const store=bucket(),{state}=await read(c),id=url.searchParams.get('brand');if(!state.brands.some(b=>b.id===id))fail(404,'Unknown brand.');
    const all=await listPhotos(store,id);
    const counted=me.admin?all:(await Promise.all(state.brands.map(b=>b.id===id?all:listPhotos(store,b.id)))).flat();
    return json(200,{used:counted.reduce((n,o)=>n+o.size,0),limit:me.admin?BRAND_BYTES:COMPANY_BYTES,photos:all.map(o=>photoItem(c,o)).sort((a,b)=>b.added.localeCompare(a.added))})
  }
  if(method!=='POST')fail(404,'Not found.');
  if(area==='companies'){
    const v=await body(req);
    if(path==='/api/companies/add')return json(200,await addCompany(c,database(c),v));
    if(path==='/api/companies/invite')return json(200,await ownerInvite(c,database(c),v));
    if(path==='/api/companies/status'){
      if(!isWorkspace(v.id)||!['active','paused'].includes(v.status))fail(400,'Unknown company.');
      const other={...c,workspace:v.id,first:null},row=await read(other);row.state.status=v.status;await write(other,row);return json(200,{ok:true})
    }
    fail(404,'Not found.')
  }
  if(area==='people'){if(me.admin)fail(404,'Not found.');return json(200,await changePeople(c,database(c),c.workspace,me,path.slice('/api/people/'.length),await body(req)))}
  if(area==='sender'){if(me.admin)fail(404,'Not found.');return json(200,await changeSender(c,{read:()=>read(c),write:row=>write(c,row)},path.slice('/api/sender/'.length),await body(req)))}
  if(['/api/contacts/add','/api/contacts/edit','/api/contacts/remove'].includes(path)){
    const v=await body(req),{state}=await read(c),brand=state.brands.find(b=>b.id===v.brand);if(!brand)fail(404,'Unknown brand.');if(!brand.segment)fail(400,'Add the Resend segment ID in Brand settings first.');
    return json(200,path.endsWith('add')?await addContact(c.resend,brand.segment,v):path.endsWith('edit')?await editContact(c.resend,v):await removeContact(c.resend,brand.segment,v))
  }
  if(path==='/api/test'){
    // One copy to one address. This never uses the segment and never changes the campaign.
    if(!c.send)fail(403,'Sending is turned off. Set SEND_ENABLED to true in Cloudflare.');
    const v=await body(req),{state}=await read(c),campaign=state.campaigns.find(x=>x.id===v.id),brand=state.brands.find(x=>x.id===campaign?.brand);if(!campaign||!brand)fail(404,'Save the newsletter first.');
    const to=typeof v.to==='string'?v.to.trim():'';if(to.length>254||!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(to))fail(400,'Enter one email address.');
    try{validateSend(brand,campaign)}catch(e){fail(400,e.message)}
    // Only broadcasts get a real unsubscribe link, so a test shows it without a working address.
    const html=htmlEmail(brand,campaign).replaceAll('{{{RESEND_UNSUBSCRIBE_URL}}}','#');
    return json(200,{id:(await resend(c,'/emails','POST',{from:brand.from,to:[to],subject:'[Test] '+campaign.subject,html})).id})
  }
  if(path==='/api/photo'){
    const store=bucket(),{state}=await read(c),id=url.searchParams.get('brand'),at=state.brands.findIndex(b=>b.id===id);if(at<0)fail(404,'Unknown brand.');
    if(me.admin&&at>=BRANDS_MAX)fail(409,'Photo storage covers the first '+BRANDS_MAX+' brands.');
    const file=await bytes(req,PHOTO_MAX),type=sniff(file);if(!type)fail(415,'Use a JPG, PNG or GIF photo.');
    // A company's limit covers all of its brands together.
    const all=me.admin?await listPhotos(store,id):(await Promise.all(state.brands.map(b=>listPhotos(store,b.id)))).flat();
    if(all.length>=BRAND_COUNT||all.reduce((n,o)=>n+o.size,0)+file.length>(me.admin?BRAND_BYTES:COMPANY_BYTES))fail(409,(me.admin?'This brand':'Your company')+' has used all of its photo space. Delete photos you no longer need.');
    const key=id+'/'+globalThis.crypto.randomUUID()+'.'+type,name=(url.searchParams.get('name')||'Photo').replace(/[^\x20-\x7e]/g,'').trim().slice(0,120)||'Photo';
    await store.put(key,file,{httpMetadata:{contentType:TYPES[type]},customMetadata:{name}});
    return json(200,photoItem(c,{key,size:file.length,uploaded:new Date(),customMetadata:{name}}))
  }
  if(path==='/api/photo/remove'){
    const store=bucket(),{brand,key}=await body(req);if(typeof key!=='string'||!keyPattern.test(key)||!key.startsWith(brand+'/')||!(await read(c)).state.brands.some(b=>b.id===brand))fail(400,'Unknown photo.');
    await store.delete(key);return json(200,{ok:true})
  }
  if(path==='/api/waitlist/remove'){const {id}=await body(req);if(!/^waitlist:[0-9a-f]{64}$/.test(id||''))fail(400,'Unknown entry.');await provider(table(c)+'?id=eq.'+encodeURIComponent(id),{method:'DELETE',headers:dbHeaders(c)},'db');return json(200,{ok:true})}
  if(!['/api/brand','/api/campaign','/api/send','/api/template'].includes(path))fail(404,'Not found.');
  const v=await body(req),row=await read(c),state=row.state;
  if(path==='/api/brand'){
    const b={...fields(v,['name','newsletter','color','from','address','segment']),id:v.id||globalThis.crypto.randomUUID()};
    const before=state.brands.find(x=>x.id===v.id);b.logo=String((v.logo===undefined?before?.logo:v.logo)||'').trim().slice(0,2000);
    if(!me.admin){b.from=before?.from||'';b.segment=before?.segment||'';if(before?.list)b.list=before.list;if(!before&&state.brands.length>=COMPANY_BRANDS)fail(409,'Your company can have up to '+COMPANY_BRANDS+' brands.')} // JonesyCo sets up sending.
    if(b.logo&&!b.logo.startsWith('https://'))fail(400,'The logo needs an HTTPS address.');
    if(!b.name||!b.newsletter||!/^#[0-9a-f]{6}$/i.test(b.color))fail(400,'Brand name, newsletter and valid color are required.');
    if(b.segment&&state.brands.some(x=>x.id!==b.id&&x.segment===b.segment))fail(400,'Each brand must use a distinct segment.');
    const i=state.brands.findIndex(x=>x.id===b.id);if(v.id&&i<0)fail(404,'Unknown brand.');
    if(i<0)state.brands.push(b);else state.brands[i]=b;await write(c,row);if(!me.admin)await makeLists(c,row,x=>write(c,x));return json(200,publicBrand(b))
  }
  if(path==='/api/template'){
    if(!state.brands.some(b=>b.id===v.brand))fail(400,'Unknown brand.');
    const name=String(v.name||'').trim().slice(0,100);if(!name)fail(400,'Template name required.');
    let design;try{design=normalizeDesign(v.design)}catch(e){fail(400,e.message)}
    state.templates||=[];if(state.templates.length>=100)fail(400,'Template limit reached.');
    const item={id:globalThis.crypto.randomUUID(),brand:v.brand,name,design};state.templates.push(item);await write(c,row);return json(200,item)
  }
  if(path==='/api/campaign'){
    const old=state.campaigns.find(x=>x.id===v.id);if(v.id&&!old)fail(404,'Unknown campaign.');if(old&&old.status!=='Draft')fail(409,'Submitted campaigns cannot be modified.');
    const campaign={...fields(v,['brand','subject','title','body','image','alt','cta','url']),id:old?.id||globalThis.crypto.randomUUID(),status:'Draft',updated:new Date().toISOString()};
    if(!state.brands.some(b=>b.id===campaign.brand))fail(400,'Unknown brand.');if(old&&old.brand!==campaign.brand)fail(400,'Cannot move campaign to another brand.');
    if(v.design!==undefined){try{campaign.design=normalizeDesign(v.design)}catch(e){fail(400,e.message)}}
    else if(old?.design)fail(400,'Existing visual designs must be saved with their layout.');
    if(!me.admin&&!old&&state.campaigns.length>=500)fail(409,'Your company has reached 500 newsletters.');
    state.campaigns=state.campaigns.filter(x=>x.id!==campaign.id).concat(campaign);await write(c,row);return json(200,campaign)
  }
  if(path==='/api/send'){
    if(!c.send)fail(403,'Sending disabled.');if(v.confirm!=='SEND')fail(400,'Explicit confirmation required.');
    const campaign=state.campaigns.find(x=>x.id===v.id),brand=state.brands.find(x=>x.id===campaign?.brand);if(!campaign||!brand||campaign.status!=='Draft')fail(409,'Only saved drafts may be sent.');
    try{validateSend(brand,campaign)}catch(e){fail(400,e.message)}
    const scheduled=v.scheduled?new Date(v.scheduled):null;if(scheduled&&(!Number.isFinite(+scheduled)||+scheduled<=Date.now()))fail(400,'Choose a future schedule.');
    campaign.status='Submitting';await write(c,row);
    let result;
    try{result=await resend(c,'/broadcasts','POST',{segment_id:brand.segment,from:brand.from,name:campaign.subject,subject:campaign.subject,html:htmlEmail(brand,campaign),send:true,...(scheduled?{scheduled_at:scheduled.toISOString()}:{})})}
    catch{try{const next=await read(c),current=next.state.campaigns.find(x=>x.id===campaign.id);if(current?.status==='Submitting'){current.status='Needs review';await write(c,next)}}catch{}fail(502,'Submission outcome uncertain. Check Resend before retrying.')}
    // Finalize against current state so unrelated writes during submission are not lost.
    for(let attempt=0;attempt<3;attempt++){const next=await read(c),current=next.state.campaigns.find(x=>x.id===campaign.id);if(!current||current.status!=='Submitting')fail(409,'Submission requires review in Resend.');Object.assign(current,{resendId:result.id,status:scheduled?'Scheduled':'Submitted',scheduled:scheduled?.toISOString()||null});try{await write(c,next);return json(200,current)}catch(e){if(e.status!==409||attempt===2)fail(409,'Broadcast submitted; check Resend before retrying.')}} 
  }
  fail(404,'Not found.')
 }catch(e){return json(e.status||500,{error:e.status?e.message:'Service unavailable. Check server configuration.'})}
}
