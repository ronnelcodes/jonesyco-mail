// In-memory stand-ins for the database, login service and photo bucket. Used only by tests.
import {randomUUID} from 'node:crypto';
export const origin='https://mail.example.com';
export function services(){
 const rows=new Map(),users=new Map(),store=new Map(),mail=[],customerMail=[],domains=new Map(),lists=new Map();
 const text=(r,f)=>{const m=f.match(/^payload->>(\w+)$/);return m?(r.payload[m[1]]===undefined?null:String(r.payload[m[1]])):r[f]};
 const pass=(r,q)=>[...q].every(([k,v])=>{if(['select','limit','order','offset','on_conflict'].includes(k))return true;const t=text(r,k);if(v.startsWith('eq.'))return t===v.slice(3);if(v.startsWith('like.'))return String(t).startsWith(v.slice(5).replace(/\*$/,''));if(v.startsWith('gt.'))return t>v.slice(3);throw Error('filter '+k+v)});
 const pick=(r,s)=>!s?r:Object.fromEntries(s.split(',').map(x=>{const [a,b]=x.includes(':')?x.split(':'):[x,x];return [a,structuredClone(text(r,b))]}));
 users.set('admin@x.co',{id:'11111111-1111-4111-8111-111111111111',password:'admin-password'});
 const byToken=h=>[...users].find(([,u])=>'Bearer tok-'+u.id===h);
 async function fetch(url,o={}){
  const u=new URL(url),m=o.method||'GET',b=o.body?JSON.parse(o.body):null,h=o.headers||{};
  // The customer email account: a separate key, with its own domains and lists. Anything else goes to JonesyCo's account.
  if(u.hostname==='api.resend.com'&&h.Authorization==='Bearer customer-key'){
   customerMail.push([m,u.pathname,b]);const [,area,id,verb]=u.pathname.split('/');if(area==='segments'&&!id){
    if(m==='GET')return Response.json({object:'list',has_more:false,data:[...lists.values()]});
    const x={id:randomUUID(),name:b.name};lists.set(x.id,x);return Response.json({object:'segment',...x},{status:201})
   }
   if(area!=='domains')throw Error('Unexpected '+url);
   if(m==='POST'&&!id){
    if([...domains.values()].some(d=>d.name===b.name))return Response.json({name:'validation_error',message:'The '+b.name+' domain has been registered already.'},{status:403});
    const sub=b.name.split('.').slice(0,-2).map(x=>'.'+x).join(''),d={id:randomUUID(),name:b.name,status:'not_started',records:[{record:'DKIM',name:'resend._domainkey'+sub,type:'TXT',value:'p=MIGfMA0GCSqGSIb3',ttl:'Auto',status:'not_started'},{record:'SPF',name:'send'+sub,type:'MX',value:'feedback-smtp.us-east-1.amazonses.com',priority:10,ttl:'Auto',status:'not_started'},{record:'SPF',name:'send'+sub,type:'TXT',value:'"v=spf1 include:amazonses.com ~all"',ttl:'Auto',status:'not_started'}]};
    domains.set(d.id,d);return Response.json(d,{status:201})
   }
   const d=domains.get(id);if(!d)return Response.json({name:'not_found',message:'Domain not found'},{status:404});
   if(verb==='verify'){d.status='pending';d.records.forEach(r=>{r.status='pending'});return Response.json({object:'domain',id})}
   if(m==='DELETE'){domains.delete(id);return Response.json({object:'domain',id,deleted:true})}
   return Response.json({object:'domain',...d})
  }
  if(u.hostname==='api.resend.com'){mail.push([m,u.pathname,b]);return Response.json({id:randomUUID(),data:[],has_more:false})}
  if(u.pathname==='/auth/v1/user'){const x=byToken(h.Authorization);return x?Response.json({id:x[1].id,email:x[0]}):Response.json({},{status:401})}
  if(u.pathname==='/auth/v1/token'){const x=users.get(b.email);return x&&x.password===b.password?Response.json({access_token:'tok-'+x.id,expires_in:3600,user:{id:x.id,email:b.email}}):Response.json({},{status:400})}
  if(u.pathname==='/auth/v1/admin/users'){if(h.apikey!=='sb_secret_test')return Response.json({},{status:401});if(users.has(b.email))return Response.json({error_code:'email_exists'},{status:422});const id=randomUUID();users.set(b.email,{id,password:b.password});return Response.json({id})}
  if(u.pathname.startsWith('/auth/v1/admin/users/')){const x=[...users.values()].find(x=>x.id===u.pathname.split('/').pop());x.password=b.password;return Response.json({id:x.id})}
  if(u.pathname!=='/rest/v1/jonesyco_mail_workspace')throw Error('Unexpected '+url);
  const hit=[...rows.values()].filter(r=>pass(r,u.searchParams));
  if(m==='GET')return Response.json(hit.map(r=>pick(r,u.searchParams.get('select'))));
  if(m==='DELETE'){hit.forEach(r=>rows.delete(r.id));return new Response(null,{status:204})}
  if(m==='POST'){if(rows.has(b.id))return Response.json({},{status:409});rows.set(b.id,structuredClone(b));return Response.json([b],{status:201})}
  if(m==='PATCH'){hit.forEach(r=>Object.assign(r,structuredClone(b)));return Response.json(hit)}
 }
 const PHOTOS={put:async(k,v,o)=>{store.set(k,{key:k,body:v,size:v.length,uploaded:new Date(),customMetadata:o.customMetadata})},get:async k=>store.get(k)||null,delete:async k=>{store.delete(k)},list:async({prefix})=>({objects:[...store.values()].filter(o=>o.key.startsWith(prefix)),truncated:false})};
 return {rows,users,store,mail,customerMail,domains,lists,fetch,env:{APP_ORIGIN:origin,SUPABASE_URL:'https://db.example.com',SUPABASE_PUBLISHABLE_KEY:'p',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',RESEND_API_KEY:'r',ADMIN_USER_IDS:'11111111-1111-4111-8111-111111111111',SEND_ENABLED:'true',PHOTOS}}
}
