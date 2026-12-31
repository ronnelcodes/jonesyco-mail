// A company's own sending domain. This uses only the customer email account (CUSTOMER_RESEND_API_KEY).
// It never falls back to the account JonesyCo's own brands use, and refuses to run if both settings hold the same key.
// The workspace always comes from the signed-in person. No route here accepts a domain ID from the browser.
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const stop=(status,message)=>{throw Object.assign(Error(message),{status})};
export const NOT_OPEN='Domain setup isn’t open yet. JonesyCo will let you know when it’s ready.';
const TROUBLE='We couldn’t reach the email service. Nothing was lost. Try again in a few minutes.';
const PERSONAL=new Set(['gmail.com','googlemail.com','yahoo.com','outlook.com','hotmail.com','live.com','msn.com','icloud.com','me.com','mac.com','aol.com','proton.me','protonmail.com','gmx.com','mail.com','comcast.net']);
export const customerKey=c=>c.customer&&c.customer!==c.resend?c.customer:'';
async function call(c,path,method='GET',data){
 const key=customerKey(c);if(!key)stop(409,NOT_OPEN);
 for(let attempt=0;;attempt++){
  let r;try{r=await fetch('https://api.resend.com'+path,{method,headers:{Authorization:'Bearer '+key,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(12000)})}catch{stop(502,TROUBLE)}
  if(r.status===429&&attempt<2){await pause(1100);continue}
  let v={};try{v=await r.json()}catch{}
  return {ok:r.ok,status:r.status,data:v||{}}
 }
}
export function cleanDomain(v){
 const s=String(v||'').trim().toLowerCase().replace(/^https?:\/\//,'').replace(/[/?#].*$/,'').replace(/^.*@/,'').replace(/^www\./,'').replace(/\.$/,'');
 if(s.length>253||!/^([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]*[a-z0-9]$/.test(s))stop(400,'Enter your website’s domain, such as yourcompany.com.');
 if(PERSONAL.has(s))stop(400,'Use a domain your company owns. Personal email services like '+s+' can’t be used.');
 return s
}
// Record names come back relative to the main domain ("send", or "send.news" for news.example.com).
export function fullName(name,domain){
 if(name===domain||name.endsWith('.'+domain))return name;
 const n=name.split('.'),d=domain.split('.');
 for(let k=Math.min(n.length-1,d.length-1);k>0;k--)if(n.slice(-k).join('.')===d.slice(0,k).join('.'))return n.concat(d.slice(k)).join('.');
 return name+'.'+domain
}
const kept=d=>({status:String(d.status||'not_started'),records:(Array.isArray(d.records)?d.records:[]).slice(0,20).map(r=>({type:String(r.type||''),name:String(r.name||''),value:String(r.value||'').replace(/^"|"$/g,''),priority:Number.isFinite(r.priority)?r.priority:null,status:String(r.status||'not_started')}))});
const STATES={verified:'ready',pending:'checking',not_started:'waiting'};
const state=s=>STATES[s]||'problem';
// What the company sees. Companies never see the email provider's name, with one exception Ronnel approved on 2026-12-29:
// the name of the signing record, which they must type into their domain settings. Any other record containing it is held back.
const held=r=>/resend/i.test(r.name.replace(/^resend\._domainkey(?=\.|$)/,'')+' '+r.value);
// Who a brand's newsletters come from. The address is always built here from the company's own domain, so a request
// can only choose the part before the @. The name leaves out characters that have a special meaning in an email address.
const parts=from=>{const m=String(from||'').match(/^([^<>]+) <([^<>@]+)@([^<>@]+)>$/);return m?{name:m[1],user:m[2],domain:m[3]}:null};
export function fromLine(domain,v){
 const text=x=>typeof x==='string'?x:'',name=text(v.name).replace(/\s+/g,' ').trim();let user=text(v.user).trim().toLowerCase();
 if(!name)stop(400,'Enter the name readers will see.');
 if([...name].length>60)stop(400,'Keep the name to 60 characters or fewer.');
 if(/[\p{C}<>"\\@,;:()[\]]/u.test(name))stop(400,'Use letters, numbers and simple punctuation in the name. Leave out commas, colons, quotation marks, brackets and @.');
 if(user.endsWith('@'+domain))user=user.slice(0,-domain.length-1);
 if(user.includes('@'))stop(400,'The address has to end in @'+domain+'.');
 if(user.length>64||!/^[a-z0-9_+-]+(\.[a-z0-9_+-]+)*$/.test(user))stop(400,'Enter the part before the @, such as hello or news. Use letters, numbers, dots and dashes.');
 return name+' <'+user+'@'+domain+'>'
}
// Each brand gets its own subscriber list in the customer account, made once the domain works, so setups that are never
// finished don't use one up. The list ID is kept as `list` on the brand, never as `segment`, because `segment` always
// means JonesyCo's own account. The brand's ID, which only the server chooses, ends the list's name. If an earlier try
// was cut off before saving, the next one finds that list by its ending instead of making a second.
// This never throws: a list that couldn't be made is simply tried again on the next check.
export async function makeLists(c,row,write){
 const {sender:s,brands,company}=row.state,without=brands.filter(b=>!b.list);
 if(!customerKey(c)||s?.status!=='verified'||!without.length)return;
 const made=[];
 try{
  const found=await call(c,'/segments');if(!found.ok||!Array.isArray(found.data.data))return;
  for(const b of without){
   const end=' ['+b.id+']',old=found.data.data.find(x=>String(x.name||'').endsWith(end));let id=old?.id;
   if(!id){const r=await call(c,'/segments','POST',{name:[...(company+' / '+b.name)].slice(0,60).join('')+end});if(!r.ok||!r.data.id)break;id=r.data.id}
   b.list=String(id);made.push(b)
  }
 }catch{}
 if(made.length)try{await write(row)}catch{made.forEach(b=>{delete b.list})}
}
export function senderView(c,{sender:s,brands}){
 if(!s)return {open:!!customerKey(c),domain:null};
 return {open:!!customerKey(c),domain:s.domain,state:state(s.status),checked:s.checked||null,records:s.records.map(r=>held(r)?{held:true,state:state(r.status)}:{type:r.type,name:r.name,full:fullName(r.name,s.domain),value:r.value,priority:r.priority,state:state(r.status)}),
  brands:brands.map(b=>{const p=parts(b.from),own=p?.domain===s.domain;return {id:b.id,name:b.name,newsletter:b.newsletter,list:!!b.list,from:own?p.name:'',user:own?p.user:''}})}
}
// read and write are bound to the signed-in person's own workspace.
export async function changeSender(c,{read,write},action,v){
 if(!['add','check','remove','from'].includes(action))stop(404,'Not found.');
 if(!customerKey(c))stop(409,NOT_OPEN);
 const row=await read(),s=row.state.sender;
 if(action==='add'){
  if(s)stop(409,'Your company already has a domain. Remove it before adding a different one.');
  const domain=cleanDomain(v.domain),r=await call(c,'/domains','POST',{name:domain});
  if(!r.ok||!r.data.id){
   if(/already/i.test(String(r.data.message||'')))stop(409,'That domain is already in use with an email service. Contact JonesyCo and we’ll sort it out with you.');
   if([400,422].includes(r.status))stop(400,'That domain wasn’t accepted. Check the spelling and try again.');
   stop(502,r.status===429||r.status>=500?TROUBLE:'That domain couldn’t be added. Contact JonesyCo.')
  }
  row.state.sender={domain,id:String(r.data.id),added:new Date().toISOString(),checked:null,...kept(r.data)};
  // If saving fails, undo the first half so the company can simply try again.
  try{await write(row)}catch(e){try{await call(c,'/domains/'+encodeURIComponent(r.data.id),'DELETE')}catch{}throw e}
  return senderView(c,row.state)
 }
 if(!s)stop(404,'Add your domain first.');
 if(action==='from'){
  const b=row.state.brands.find(x=>x.id===v.brand);if(!b)stop(404,'Unknown brand.');
  if(v.domain!==s.domain)stop(409,'Your domain changed. Reload and try again.');
  b.from=fromLine(s.domain,v);await write(row);return senderView(c,row.state)
 }
 const path='/domains/'+encodeURIComponent(s.id);
 if(action==='remove'){
  if(v.domain!==s.domain)stop(409,'Your domain changed. Reload and try again.');
  const r=await call(c,path,'DELETE');if(!r.ok&&r.status!==404)stop(502,TROUBLE);
  // No brand may keep an address on a domain the company has given up. Its subscriber list stays, for the next domain.
  delete row.state.sender;row.state.brands.forEach(b=>{b.from=''});await write(row);return senderView(c,row.state)
 }
 if(s.checked&&Date.now()-Date.parse(s.checked)<10000){await makeLists(c,row,write);return senderView(c,row.state)}
 let r=await call(c,path);
 // Asking for verification marks even a working domain as pending, so only ask when it is not already working or under way.
 if(r.ok&&!['verified','pending'].includes(r.data.status)){const asked=await call(c,path+'/verify','POST');if(!asked.ok)stop(502,TROUBLE);r=await call(c,path)}
 if(r.status===404)stop(409,'This domain is no longer set up. Remove it, then add it again.');
 if(!r.ok)stop(502,TROUBLE);
 Object.assign(s,kept(r.data),{checked:new Date().toISOString()});await write(row);await makeLists(c,row,write);return senderView(c,row.state)
}
