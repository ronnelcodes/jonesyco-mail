// Companies, their people, and one-time links. Everything lives in the same private table:
//   workspace:<uuid>  one company's brands, newsletters and templates
//   member:<user id>  which single company a login belongs to, and its role
//   link:<hash>       an invitation or password link; only a hash of the secret is stored
const stop=(status,message)=>{throw Object.assign(Error(message),{status})};
const email=v=>{const s=String(v||'').trim().toLowerCase();if(s.length>254||!/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/.test(s))stop(400,'Enter a valid email address.');return s};
const q=encodeURIComponent,uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
export const COMPANIES_MAX=50,PEOPLE_MAX=10,ROLES=['owner','editor'];
export const isWorkspace=v=>typeof v==='string'&&new RegExp('^workspace:'+uuid+'$').test(v);
const isMember=v=>typeof v==='string'&&new RegExp('^member:'+uuid+'$','i').test(v);
const now=()=>new Date().toISOString();
const hash=async s=>[...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s)))].map(b=>b.toString(16).padStart(2,'0')).join('');
const same=(ws)=>'&payload-%3E%3Eworkspace=eq.'+q(ws);
export const member=async(db,id)=>(await db('?id=eq.'+q('member:'+id)+'&select=payload'))[0]?.payload||null;
async function link(c,db,data,days){
 const secret=[...crypto.getRandomValues(new Uint8Array(32))].map(b=>b.toString(16).padStart(2,'0')).join('');
 await db('','POST',{id:'link:'+await hash(secret),payload:{...data,expires:new Date(Date.now()+days*864e5).toISOString()},updated_at:now()});
 return c.origin+'/join#'+secret
}
async function invite(c,db,workspace,address,role){
 const to=email(address);if(!ROLES.includes(role))stop(400,'Choose a role.');
 const [people,links]=await Promise.all([db('?id=like.'+q('member:*')+same(workspace)+'&select=payload'),db('?id=like.'+q('link:*')+same(workspace)+'&payload-%3E%3Ekind=eq.invite&select=id,payload')]);
 if(people.some(p=>p.payload.email===to))stop(409,'That person already has access.');
 const old=links.filter(l=>l.payload.email===to);
 if(people.length+links.length-old.length>=PEOPLE_MAX)stop(409,'A company can have up to '+PEOPLE_MAX+' people.');
 for(const l of old)await db('?id=eq.'+q(l.id),'DELETE');
 return {email:to,link:await link(c,db,{kind:'invite',workspace,email:to,role},7)}
}
// For the JonesyCo administrator only.
export async function companies(db){
 const [rows,people,links]=await Promise.all([db('?id=like.'+q('workspace:*')+'&select=id,updated_at,company:payload-%3E%3Ecompany,status:payload-%3E%3Estatus,created:payload-%3E%3Ecreated&order=id&limit=1000'),db('?id=like.'+q('member:*')+'&select=payload&limit=1000'),db('?id=like.'+q('link:*')+'&payload-%3E%3Ekind=eq.invite&select=payload&limit=1000')]);
 return {limit:COMPANIES_MAX,companies:rows.map(r=>({id:r.id,company:r.company,status:r.status,created:r.created,updated:r.updated_at,people:people.filter(p=>p.payload.workspace===r.id).length,owners:people.filter(p=>p.payload.workspace===r.id&&p.payload.role==='owner').map(p=>p.payload.email),waiting:links.filter(l=>l.payload.workspace===r.id&&l.payload.expires>now()).map(l=>l.payload.email)})).sort((a,b)=>a.company.localeCompare(b.company))}
}
export async function addCompany(c,db,v){
 const company=String(v.company||'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,100);if(!company)stop(400,'Enter the company name.');email(v.email);
 if((await db('?id=like.'+q('workspace:*')+'&select=id&limit=1000')).length>=COMPANIES_MAX)stop(409,'Photo storage has room for '+COMPANIES_MAX+' companies.');
 const id='workspace:'+crypto.randomUUID();
 await db('','POST',{id,payload:{company,status:'active',created:now(),brands:[{id:crypto.randomUUID(),name:company,newsletter:company+' Newsletter',color:'#174D35',from:'',address:'',segment:'',logo:''}],campaigns:[],templates:[]},updated_at:now()});
 return {id,company,...await invite(c,db,id,v.email,'owner')}
}
export async function ownerInvite(c,db,v){if(!isWorkspace(v.id)||!(await db('?id=eq.'+q(v.id)+'&select=id')).length)stop(404,'Unknown company.');return invite(c,db,v.id,v.email,'owner')}
// For the owner of one company. The workspace always comes from the signed-in person, never from the request.
export async function people(db,workspace,me){
 const [rows,links]=await Promise.all([db('?id=like.'+q('member:*')+same(workspace)+'&select=id,payload'),db('?id=like.'+q('link:*')+same(workspace)+'&payload-%3E%3Ekind=eq.invite&select=id,payload')]);
 return {limit:PEOPLE_MAX,people:rows.map(r=>({id:r.id,email:r.payload.email,role:r.payload.role,joined:r.payload.joined,you:r.id==='member:'+me.id})),invites:links.map(l=>({id:l.id,email:l.payload.email,role:l.payload.role,expired:l.payload.expires<=now()}))}
}
export async function changePeople(c,db,workspace,me,action,v){
 if(action==='invite')return invite(c,db,workspace,v.email,v.role);
 if(action==='cancel'){if(!/^link:[0-9a-f]{64}$/.test(v.id||''))stop(400,'Unknown invitation.');await db('?id=eq.'+q(v.id)+same(workspace)+'&payload-%3E%3Ekind=eq.invite','DELETE');return {ok:true}}
 if(!isMember(v.id))stop(400,'Unknown person.');
 const row=(await db('?id=eq.'+q(v.id)+same(workspace)+'&select=id,payload,updated_at'))[0];if(!row)stop(404,'Unknown person.');
 if(action==='reset'){
  if(!row.payload.made)stop(409,'This person used a login they already had, so only they can change its password.');
  for(const l of await db('?id=like.'+q('link:*')+same(workspace)+'&payload-%3E%3Ekind=eq.reset&payload-%3E%3Emember=eq.'+q(v.id)+'&select=id'))await db('?id=eq.'+q(l.id),'DELETE');
  return {email:row.payload.email,link:await link(c,db,{kind:'reset',workspace,member:v.id,email:row.payload.email},1)}
 }
 if(v.id==='member:'+me.id)stop(409,'You can’t change your own access. Ask another owner.');
 if(action==='role'){if(!ROLES.includes(v.role))stop(400,'Choose a role.');await db('?id=eq.'+q(v.id)+same(workspace),'PATCH',{payload:{...row.payload,role:v.role},updated_at:now()});return {ok:true}}
 if(action==='remove'){await db('?id=eq.'+q(v.id)+same(workspace),'DELETE');return {ok:true}}
 stop(404,'Not found.')
}
async function open(db,secret){
 if(!/^[0-9a-f]{64}$/.test(secret||''))stop(400,'This link isn’t complete. Copy the whole link and try again.');
 const id='link:'+await hash(secret),row=(await db('?id=eq.'+q(id)+'&select=payload'))[0]?.payload;
 if(!row||row.expires<=now())stop(410,'This link has expired or was already used. Ask for a new one.');
 const place=(await db('?id=eq.'+q(row.workspace)+'&select=company:payload-%3E%3Ecompany'))[0];if(!place)stop(410,'This link no longer works.');
 return {id,...row,company:place.company}
}
export async function lookLink(db,v){const l=await open(db,v.token);return {kind:l.kind,email:l.email,company:l.company}}
// auth(path, method, data) calls the login service and returns {ok,status,data}.
export async function useLink(c,db,auth,v){
 const l=await open(db,v.token),password=String(v.password||'');if(password.length<10||password.length>200)stop(400,'Use a password with at least 10 characters.');
 if(l.kind==='reset'){
  const row=(await db('?id=eq.'+q(l.member)+same(l.workspace)+'&select=payload'))[0]?.payload;if(!row?.made)stop(410,'This link no longer works.');
  await db('?id=eq.'+q(l.id),'DELETE');
  const r=await auth('/admin/users/'+l.member.slice(7),'PUT',{password});if(!r.ok)stop(r.status===422?400:502,r.status===422?'Choose a stronger password, then ask for a new link.':'The password could not be changed. Ask for a new link.');
  return {email:l.email}
 }
 let made=true,r=await auth('/admin/users','POST',{email:l.email,password,email_confirm:true}),user=r.data?.id;
 if(!r.ok){
  // An address that already has a login must prove it with its current password. A link alone never takes over a login.
  if(!(r.status===422&&/exist|registered/i.test(JSON.stringify(r.data))))stop(r.status===422?400:502,r.status===422?'Choose a stronger password.':'The login could not be created. Contact JonesyCo.');
  r=await auth('/token?grant_type=password','POST',{email:l.email,password});if(!r.ok)stop(409,'This email already has a login. Enter its current password.');user=r.data.user?.id;made=false
 }
 if(!user||c.admins.includes(user))stop(409,'This login can’t join a company.');
 if(await member(db,user))stop(409,'This login already belongs to a company. Use a different email address.');
 await db('','POST',{id:'member:'+user,payload:{workspace:l.workspace,email:l.email,role:l.role,made,joined:now()},updated_at:now()});
 await db('?id=eq.'+q(l.id),'DELETE');
 return {email:l.email}
}
