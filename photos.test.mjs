import test from 'node:test';
import assert from 'node:assert/strict';
import {onRequest} from './functions/api/[[path]].js';
import {onRequest as serve} from './functions/photos/[[path]].js';
const origin='https://mail.example.com',store=new Map();
const PHOTOS={put:async(k,v,o)=>{store.set(k,{key:k,body:v,size:v.length,uploaded:new Date(),customMetadata:o.customMetadata})},get:async k=>store.get(k)||null,delete:async k=>{store.delete(k)},list:async({prefix})=>({objects:[...store.values()].filter(o=>o.key.startsWith(prefix)),truncated:false})};
const env={APP_ORIGIN:origin,SUPABASE_URL:'https://db.example.com',SUPABASE_PUBLISHABLE_KEY:'p',SUPABASE_SERVICE_ROLE_KEY:'sb_secret_test',RESEND_API_KEY:'r',ADMIN_USER_IDS:'owner',PHOTOS};
let row={payload:{brands:[{id:'a',name:'A',newsletter:'A',color:'#111111',from:'',address:'',segment:'',logo:'https://x.co/old.png'},{id:'b',name:'B'}],campaigns:[]},updated_at:'2026-01-01T00:00:00.000Z'};
const cookie='__Host-jcm_access=t',png=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2]);
const call=(path,{body,signedIn=true,from=origin,e=env,json}={})=>onRequest({env:e,request:new Request(origin+path,{method:body||json?'POST':'GET',headers:{Cookie:signedIn?cookie:'',...(body||json?{Origin:from}:{}),...(json?{'Content-Type':'application/json'}:{})},...(json?{body:JSON.stringify(json)}:body?{body}:{})})});
test('photos: upload, list, serve, limits, delete and brand logo',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(url,o={})=>{const u=new URL(url);if(u.pathname==='/auth/v1/user')return o.headers.Authorization==='Bearer t'?Response.json({id:'owner'}):Response.json({},{status:401});if((o.method||'GET')==='GET')return Response.json([structuredClone(row)]);row=JSON.parse(o.body);return Response.json([row])};
 try{
  assert.deepEqual(await(await call('/api/session')).json(),{signedIn:true});const out=await call('/api/session',{signedIn:false});assert.equal(out.status,200);assert.deepEqual(await out.json(),{signedIn:false});
  assert.equal((await call('/api/photo?brand=a',{body:png,signedIn:false})).status,401);assert.equal((await call('/api/photos?brand=a',{signedIn:false})).status,401);
  assert.equal((await call('/api/photo?brand=a',{body:png,from:'https://evil.example'})).status,403);
  assert.equal((await call('/api/photo?brand=a',{body:png,e:{...env,PHOTOS:undefined}})).status,503);
  assert.equal((await call('/api/photo?brand=zzz',{body:png})).status,404);
  assert.equal((await call('/api/photo?brand=a',{body:new TextEncoder().encode('<svg onload=alert(1)>')})).status,415);
  assert.equal((await call('/api/photo?brand=a',{body:new Uint8Array(5*1024*1024+1)})).status,413);assert.equal(store.size,0);
  const up=await(await call('/api/photo?brand=a&name=Beach.png',{body:png})).json();assert.match(up.url,/^https:\/\/mail\.example\.com\/photos\/a\/[0-9a-f-]{36}\.png$/);
  const list=await(await call('/api/photos?brand=a')).json();assert.equal(list.photos[0].name,'Beach.png');assert.equal(list.used,png.length);
  assert.equal((await(await call('/api/photos?brand=b')).json()).photos.length,0);
  const got=await serve({env,request:new Request(up.url)});assert.equal(got.status,200);assert.equal(got.headers.get('content-type'),'image/png');
  for(const p of ['/photos/a/x.png','/photos/../main','/photos/'])assert.equal((await serve({env,request:new Request(origin+p)})).status,404);
  assert.equal((await serve({env,request:new Request(up.url,{method:'DELETE'})})).status,405);
  store.set('a/big',{key:'a/big',size:500*1024*1024,uploaded:new Date()});assert.equal((await call('/api/photo?brand=a',{body:png})).status,409);store.delete('a/big');
  assert.equal((await call('/api/photo/remove',{json:{brand:'b',key:up.key}})).status,400);assert.equal((await call('/api/photo/remove',{json:{brand:'a',key:up.key}})).status,200);assert.equal(store.size,0);
  const brand={id:'a',name:'A',newsletter:'A',color:'#111111'};
  assert.equal((await(await call('/api/brand',{json:brand})).json()).logo,'https://x.co/old.png');
  assert.equal((await call('/api/brand',{json:{...brand,logo:'javascript:alert(1)'}})).status,400);
  assert.equal((await(await call('/api/brand',{json:{...brand,logo:up.url}})).json()).logo,up.url);assert.equal((await(await call('/api/brand',{json:{...brand,logo:''}})).json()).logo,'');
 }finally{globalThis.fetch=original}
});
