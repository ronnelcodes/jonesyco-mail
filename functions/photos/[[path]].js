import {TYPES,keyPattern} from '../api/_photos.mjs';
// Public, read-only. Email readers must be able to load these without signing in.
const missing=()=>new Response('Not found',{status:404,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
export async function onRequest({request,env}){
 if(!['GET','HEAD'].includes(request.method))return new Response('Method not allowed',{status:405});
 const key=new URL(request.url).pathname.replace(/^\/photos\//,'');
 if(!env.PHOTOS||!keyPattern.test(key))return missing();
 const object=await env.PHOTOS.get(key);if(!object)return missing();
 return new Response(request.method==='HEAD'?null:object.body,{headers:{'Content-Type':TYPES[key.split('.').pop()],'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'",'Content-Disposition':'inline'}})
}
