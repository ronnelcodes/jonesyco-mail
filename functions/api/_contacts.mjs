// Subscriber changes in Resend. A contact is one person across the account; a segment is one brand's list.
const pause=ms=>new Promise(r=>setTimeout(r,ms));
export const emailPattern=/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const stop=(status,message)=>{throw Object.assign(Error(message),{status})};
async function call(key,path,method='GET',data){
 for(let attempt=0;;attempt++){
  const r=await fetch('https://api.resend.com'+path,{method,headers:{Authorization:'Bearer '+key,...(data?{'Content-Type':'application/json'}:{})},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(12000)});
  if(r.status===429&&attempt<3){await pause(1100);continue}
  let v={};try{v=await r.json()}catch{}
  return {ok:r.ok,status:r.status,data:v}
 }
}
const need=(r)=>r.ok?r.data:stop(502,r.status===429?'Resend is busy. Wait a moment and try again.':'Resend could not make that change ('+r.status+').');
const name=v=>String(v??'').replace(/[\u0000-\u001f<>]/g,'').trim().slice(0,80);
const idPattern=/^[0-9a-f-]{36}$/i;
export async function addContact(key,segment,v){
 const email=String(v.email||'').trim().toLowerCase(),first_name=name(v.first_name),last_name=name(v.last_name);
 if(email.length>254||!emailPattern.test(email))stop(400,'Enter a valid email address.');
 if(v.consent!==true)stop(400,'Confirm that this person asked to get the newsletter.');
 const found=await call(key,'/contacts/'+encodeURIComponent(email));
 if(found.ok&&found.data.id){
  // Someone who opted out stays out. Adding or importing them never turns their emails back on.
  if(found.data.unsubscribed)stop(409,email+' has unsubscribed, so they were not added.');
  need(await call(key,'/contacts/'+found.data.id+'/segments/'+encodeURIComponent(segment),'POST'));
  return {id:found.data.id,email,first_name:found.data.first_name||'',last_name:found.data.last_name||'',unsubscribed:false,created_at:found.data.created_at||''}
 }
 if(found.status!==404)need(found);
 const made=need(await call(key,'/contacts','POST',{email,...(first_name&&{first_name}),...(last_name&&{last_name}),segments:[{id:segment}]}));
 return {id:made.id,email,first_name,last_name,unsubscribed:false,created_at:new Date().toISOString()}
}
export async function editContact(key,v){
 if(!idPattern.test(v.contact||''))stop(400,'Unknown subscriber.');const change={};
 if(v.first_name!==undefined)change.first_name=name(v.first_name);if(v.last_name!==undefined)change.last_name=name(v.last_name);
 if(typeof v.unsubscribed==='boolean'){if(!v.unsubscribed&&v.consent!==true)stop(400,'Confirm that this person asked to come back.');change.unsubscribed=v.unsubscribed}
 if(!Object.keys(change).length)stop(400,'Nothing to change.');
 need(await call(key,'/contacts/'+v.contact,'PATCH',change));return {ok:true}
}
// Takes the person off this brand's list only. Resend keeps the contact, so an earlier unsubscribe is remembered.
export async function removeContact(key,segment,v){
 if(!idPattern.test(v.contact||''))stop(400,'Unknown subscriber.');
 const r=await call(key,'/contacts/'+v.contact+'/segments/'+encodeURIComponent(segment),'DELETE');if(r.status!==404)need(r);return {ok:true}
}
