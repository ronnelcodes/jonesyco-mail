import {esc} from '../api/_mail.mjs';
import {openLink,leave,hasLeft} from '../api/_unsubscribe.mjs';
// Public. The page a reader of an outside company's newsletter opens to unsubscribe. No sign-in and no scripts.
// Opening it changes nothing, because email security tools open links by themselves. Pressing a button does, and so does
// the one-click request an email app sends, which expects a blank page back.
const headers={'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff','X-Frame-Options':'DENY','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"};
const css='body{margin:0;background:#F8F5EA;color:#24332B;font:17px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}main{max-width:460px;margin:12vh auto 40px;padding:0 20px}section{background:#fff;border-radius:14px;padding:32px;border-top:6px solid var(--c)}h1{font-size:28px;line-height:1.2;margin:0 0 14px;overflow-wrap:anywhere}p{margin:0 0 14px;overflow-wrap:anywhere}button{display:block;width:100%;min-height:50px;margin-top:12px;padding:10px 16px;border:2px solid #24332B;border-radius:9px;background:#fff;color:#24332B;font:inherit;font-weight:650;cursor:pointer;overflow-wrap:anywhere}button.main{background:#24332B;color:#fff}button:focus-visible{outline:3px solid #82C341;outline-offset:3px}.small{font-size:14px;color:#505C55;margin:18px 0 0}footer{text-align:center;font-size:13px;color:#505C55;margin-top:20px}';
function page(status,title,inside,color){
 return new Response('<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>:root{--c:'+(/^#[0-9a-f]{6}$/i.test(color||'')?color:'#174D35')+'}'+css+'</style></head><body><main><section><h1>'+esc(title)+'</h1>'+inside+'</section><footer>Sent with JonesyCo Mail</footer></main></body></html>',{status,headers})
}
const button=(scope,text,main)=>'<form method="post"><button name="scope" value="'+scope+'"'+(main?' class="main"':'')+'>'+esc(text)+'</button></form>';
// Enough for the reader to know which of their addresses this is, without showing it to someone they forwarded the email to.
const masked=e=>{const at=e.lastIndexOf('@');return e.slice(0,1)+'•••'+e.slice(at)};
function view(l,left){
 const who='<b>'+esc(masked(l.email))+'</b>',all='Stop every newsletter from '+l.company;
 if(left==='all')return page(200,'You’re unsubscribed','<p>'+who+' won’t get any more newsletters from '+esc(l.company)+'.</p><p class="small">Newsletters you get from anyone else haven’t changed.</p>',l.brand.color);
 if(left)return page(200,'You’re unsubscribed','<p>'+who+' won’t get '+esc(l.brand.newsletter)+' anymore.</p>'+(l.many?button('all',all):'')+'<p class="small">Newsletters you get from anyone else haven’t changed.</p>',l.brand.color);
 return page(200,'Unsubscribe from '+l.brand.newsletter+'?','<p>'+who+' will stop getting this newsletter from '+esc(l.company)+'.</p>'+button('brand','Unsubscribe',true)+(l.many?button('all',all):''),l.brand.color)
}
// Reads only the start of what was posted. A one-click request has no "scope", and nothing here trusts anything else in it.
async function scopeOf(req){
 const reader=req.body?.getReader();if(!reader)return null;let text='';const d=new TextDecoder();
 while(text.length<2000){const {done,value}=await reader.read();if(done)return new URLSearchParams(text).get('scope');text+=d.decode(value,{stream:true})}
 await reader.cancel();return null
}
export async function onRequest({request:req,env}){
 if(!['GET','HEAD','POST'].includes(req.method))return new Response('Method not allowed',{status:405,headers});
 try{
  const base=env.SUPABASE_URL?.replace(/\/$/,''),secret=env.SUPABASE_SERVICE_ROLE_KEY;if(!base||!secret)throw Error('Not set up');
  const db=async(query,method='GET',data)=>{
   const r=await fetch(base+'/rest/v1/jonesyco_mail_workspace'+query,{method,headers:{apikey:secret,...(secret.startsWith('sb_secret_')?{}:{Authorization:'Bearer '+secret}),'Content-Type':'application/json',Prefer:'return=minimal'},...(data?{body:JSON.stringify(data)}:{}),signal:AbortSignal.timeout(12000)});
   if(method==='POST'&&r.status===409)return null; // Already unsubscribed.
   if(!r.ok)throw Error('Database '+r.status);return method==='GET'?r.json():null
  };
  const l=await openLink(db,new URL(req.url).pathname.split('/')[2]);
  if(!l)return page(404,'This link isn’t complete','<p>Open the newsletter again and select Unsubscribe at the bottom. If that doesn’t work, reply to the newsletter and ask to be taken off the list.</p>');
  if(req.method!=='POST')return view(l,await hasLeft(db,l));
  const scope=await scopeOf(req);await leave(db,l,scope==='all');
  return scope?view(l,await hasLeft(db,l)):new Response('',{status:200,headers})
 }catch{return req.method==='POST'?page(503,'That didn’t go through','<p>You haven’t been unsubscribed yet. Wait a minute, then try again.</p>'):page(503,'This page didn’t load','<p>Wait a minute, then open the link again.</p>')}
}
