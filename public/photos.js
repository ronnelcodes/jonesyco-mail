import {esc} from './design.mjs';
export const size=n=>n<1048576?Math.max(1,Math.round(n/1024))+' KB':(n/1048576).toFixed(n<10485760?1:0)+' MB';
const accept='image/jpeg,image/png,image/gif,image/webp,image/heic,image/heif,.heic,.heif';
// Shrinks photos to a good email size before upload. This also removes hidden details such as where a photo was taken.
async function prepare(file,maxWidth){
 if(file.type==='image/gif'){if(file.size>5242880)throw Error(file.name+' is over 5 MB.');return file}
 let image;try{image=await createImageBitmap(file)}catch{throw Error('This browser can’t open '+file.name+'. Save it as a JPG or PNG and try again.')}
 const scale=Math.min(1,maxWidth/image.width,2400/image.height),canvas=document.createElement('canvas');
 canvas.width=Math.max(1,Math.round(image.width*scale));canvas.height=Math.max(1,Math.round(image.height*scale));
 const g=canvas.getContext('2d');g.drawImage(image,0,0,canvas.width,canvas.height);image.close();
 let clear=false;if(file.type!=='image/jpeg'){const p=g.getImageData(0,0,canvas.width,canvas.height).data;for(let i=3;i<p.length;i+=4)if(p[i]<250){clear=true;break}}
 const save=(type,q)=>new Promise(r=>canvas.toBlob(r,type,q));
 if(clear)return save('image/png');
 const jpg=await save('image/jpeg',.86);
 if(file.type==='image/png'){const png=await save('image/png');if(png.size<=jpg.size)return png}
 return jpg
}
export async function upload(brand,file,{maxWidth=1400}={}){
 const ready=await prepare(file,maxWidth);if(!ready)throw Error('Could not read '+file.name+'.');if(ready.size>5242880)throw Error(file.name+' is over 5 MB. Try a smaller photo.');
 const r=await fetch('/api/photo?brand='+encodeURIComponent(brand)+'&name='+encodeURIComponent(file.name.slice(0,120)),{method:'POST',headers:{'Content-Type':'application/octet-stream'},body:ready});
 if(r.status===401){location.assign('/login');throw Error('Please sign in.')}
 const v=await r.json();if(!r.ok)throw Error(v.error);return v
}
export function pickFiles(multiple=false){return new Promise(done=>{const i=document.createElement('input');i.type='file';i.accept=accept;i.multiple=multiple;i.onchange=()=>done([...i.files]);i.oncancel=()=>done([]);i.click()})}
const grid=(photos,action)=>'<div class="photo-grid">'+photos.map((p,i)=>'<figure><img src="'+esc(p.url)+'" alt="" loading="lazy"><figcaption><span title="'+esc(p.name)+'">'+esc(p.name)+'</span><small>'+size(p.size)+'</small></figcaption>'+action(p,i)+'</figure>').join('')+'</div>';
export function library(root,{brand,api,note}){
 let data;
 function paint(){
  root.innerHTML='<div class="panel"><div class="row"><div><h2>'+esc(brand.name)+' photos</h2><p class="muted">'+(data.photos.length===1?'1 photo':data.photos.length+' photos')+', '+size(data.used)+' of '+size(data.limit)+' used</p></div><button class="primary" id="add-photos">Upload photos</button></div><div class="photo-drop" id="photo-drop">Drop photos here to upload them. JPG, PNG, GIF, or WebP.</div>'+(data.photos.length?grid(data.photos,(p,i)=>'<div class="photo-actions"><button data-copy="'+i+'">Copy link</button><button data-delete="'+i+'" aria-label="Delete '+esc(p.name)+'">Delete</button></div>'):'<p class="empty">No photos yet.</p>')+'</div>';
  const drop=root.querySelector('#photo-drop');
  root.querySelector('#add-photos').onclick=async()=>send(await pickFiles(true));
  drop.ondragover=e=>{e.preventDefault();drop.classList.add('over')};drop.ondragleave=()=>drop.classList.remove('over');drop.ondrop=e=>{e.preventDefault();drop.classList.remove('over');send([...e.dataTransfer.files])};
  root.querySelectorAll('[data-copy]').forEach(x=>x.onclick=async()=>{const u=data.photos[x.dataset.copy].url;try{await navigator.clipboard.writeText(u);note('Link copied.')}catch{prompt('Copy this link',u)}});
  root.querySelectorAll('[data-delete]').forEach(x=>x.onclick=async()=>{const p=data.photos[x.dataset.delete];if(!confirm('Delete '+p.name+'? It will also disappear from every email that uses it, including emails already sent. This cannot be undone.'))return;try{await api('photo/remove',{brand:brand.id,key:p.key});await load();note(p.name+' was deleted.')}catch(e){note(e.message,true)}});
 }
 async function send(files){
  if(!files.length)return;const button=root.querySelector('#add-photos'),failed=[];let done=0;button.disabled=true;
  for(const f of files){button.textContent='Uploading '+(done+failed.length+1)+' of '+files.length;try{await upload(brand.id,f);done++}catch(e){failed.push(e.message)}}
  try{await load()}catch(e){failed.push(e.message)}
  note((done?(done===1?'1 photo':done+' photos')+' uploaded. ':'')+[...new Set(failed)].join(' '),failed.length>0)
 }
 async function load(){const next=await api('photos?brand='+encodeURIComponent(brand.id));if(!root.isConnected||root.dataset.photos!==brand.id)return;data=next;paint()}
 root.dataset.photos=brand.id;root.innerHTML='<div class="panel"><p class="muted">Loading photos…</p></div>';load().catch(e=>{root.innerHTML='<div class="panel"><p class="empty">Photos aren’t available yet.</p></div>';note(e.message,true)});
}
// Opens the brand's photos over the editor. Resolves with the chosen address, or an empty string.
export function choosePhoto(brand,api){
 return new Promise(done=>{
  const d=document.createElement('dialog');let result='';d.className='photo-dialog';d.innerHTML='<div class="row"><h3>Choose a photo</h3><div class="actions"><button class="primary" data-new>Upload a photo</button><button data-close>Close</button></div></div><p role="status" class="muted">Loading photos…</p><div data-list></div>';
  document.body.append(d);const status=d.querySelector('[role=status]'),pick=u=>{result=u;d.close()};
  d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>{d.remove();done(result)};
  d.querySelector('[data-new]').onclick=async()=>{const [f]=await pickFiles();if(!f)return;status.textContent='Uploading '+f.name+'…';try{pick((await upload(brand.id,f)).url)}catch(e){status.textContent=e.message}};
  d.showModal();
  api('photos?brand='+encodeURIComponent(brand.id)).then(({photos})=>{status.textContent=photos.length?'':'No photos yet. Upload the first one.';d.querySelector('[data-list]').innerHTML=grid(photos,(p,i)=>'<button data-use="'+i+'">Use photo</button>');d.querySelectorAll('[data-use]').forEach(x=>x.onclick=()=>pick(photos[x.dataset.use].url))}).catch(e=>{status.textContent=e.message});
 })
}
