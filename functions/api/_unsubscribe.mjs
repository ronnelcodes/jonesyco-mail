// Unsubscribing from an outside company's newsletters. JonesyCo Mail keeps its own record, because the email provider's
// page and its "unsubscribed" mark cover the whole customer account, so leaving one company would mean leaving them all.
//   left:<company uuid>:<brand id>:<hash of the email>   this reader left one newsletter
//   left:<company uuid>:all:<hash of the email>          this reader left everything from that company
// A link holds the company's ID and, locked with that company's own secret (`leave` in its row), the brand and the address.
// It can't be read, changed or made by anyone else, and it has no end date, so links in old newsletters keep working.
import {isWorkspace} from './_companies.mjs';
const stop=(status,message)=>{throw Object.assign(Error(message),{status})};
const q=encodeURIComponent,b64=b=>Buffer.from(b).toString('base64url'),clean=v=>String(v||'').trim().toLowerCase();
const hash=async s=>Buffer.from(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(s))).toString('hex');
const lock=secret=>crypto.subtle.importKey('raw',Buffer.from(secret,'base64url'),'AES-GCM',false,['encrypt','decrypt']);
const rowId=async(workspace,scope,email)=>'left:'+workspace.slice(10)+':'+scope+':'+await hash(clean(email));
// Gives back link(brand,email). Call this before sending: the first call makes the company's secret and must save it,
// or links would stop working. JonesyCo's own brands never use these links.
export async function unsubscribeLinks(origin,workspace,row,write){
 if(!isWorkspace(workspace))stop(400,'Unknown company.');
 if(!row.state.leave){row.state.leave=b64(crypto.getRandomValues(new Uint8Array(32)));try{await write(row)}catch(e){delete row.state.leave;throw e}}
 const key=await lock(row.state.leave),id=Buffer.from(workspace.slice(10).replaceAll('-',''),'hex');
 return async(brand,email)=>{
  if(!row.state.brands.some(b=>b.id===brand)||!clean(email))stop(400,'Unknown brand or reader.');
  const iv=crypto.getRandomValues(new Uint8Array(12)),box=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:id},key,new TextEncoder().encode(JSON.stringify([brand,clean(email)])));
  return origin+'/unsubscribe/'+b64(Buffer.concat([id,iv,Buffer.from(box)]))
 }
}
// The two headers that put an Unsubscribe button in the reader's email app.
export const unsubscribeHeaders=link=>({'List-Unsubscribe':'<'+link+'>','List-Unsubscribe-Post':'List-Unsubscribe=One-Click'});
// Puts one reader's own link into a newsletter. Refuses a newsletter with no place for it.
export function withLink(html,link){const mark='{{{RESEND_UNSUBSCRIBE_URL}}}';if(!html.includes(mark))stop(400,'This newsletter has no unsubscribe link.');return html.replaceAll(mark,link)}
// Who a link belongs to, or null if it isn't a real link. A paused company's links still work.
export async function openLink(db,token){
 if(!/^[\w-]{80,1000}$/.test(token||''))return null;
 const raw=Buffer.from(token,'base64url'),h=raw.subarray(0,16).toString('hex'),workspace='workspace:'+h.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/,'$1-$2-$3-$4-$5');
 const state=(await db('?id=eq.'+q(workspace)+'&select=payload'))[0]?.payload;if(!state?.leave)return null;
 try{
  const [brand,email]=JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:raw.subarray(16,28),additionalData:raw.subarray(0,16)},await lock(state.leave),raw.subarray(28))));
  return {workspace,brand:state.brands.find(b=>b.id===brand)||{id:brand,name:state.company,newsletter:state.company},email,company:state.company,many:state.brands.length>1}
 }catch{return null}
}
export async function leave(db,l,all){await db('','POST',{id:await rowId(l.workspace,all?'all':l.brand.id,l.email),payload:{workspace:l.workspace,brand:all?'all':l.brand.id},updated_at:new Date().toISOString()})}
export async function hasLeft(db,l){
 const [one,all]=await Promise.all([l.brand.id,'all'].map(async s=>(await db('?id=eq.'+q(await rowId(l.workspace,s,l.email))+'&select=id')).length>0));return all?'all':one?'brand':''
}
// Every send must pass its readers through this. It gives back only the people who still want this brand's newsletter,
// and throws if the record can't be read, so a problem can never turn into an unwanted email.
export async function stillWant(db,workspace,brand,emails){
 if(!isWorkspace(workspace)||!brand)stop(400,'Unknown company.');
 const gone=new Set();
 for(const scope of [brand,'all'])for(let offset=0;;offset+=1000){
  const rows=await db('?id=like.'+q('left:'+workspace.slice(10)+':'+scope+':*')+'&select=id&order=id&limit=1000&offset='+offset);rows.forEach(r=>gone.add(r.id.slice(-64)));if(rows.length<1000)break
 }
 const keep=[];for(const e of emails)if(!gone.has(await hash(clean(e))))keep.push(e);return keep
}
