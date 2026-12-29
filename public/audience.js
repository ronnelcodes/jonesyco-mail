import {esc} from './design.mjs';
const good=/^[^\s@,;<>"]+@[^\s@,;<>"]+\.[^\s@,;<>"]+$/;
const full=c=>((c.first_name||'')+' '+(c.last_name||'')).trim();
const date=v=>{const d=new Date(v);return v&&Number.isFinite(+d)?d.toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'}):''};
// Reads a spreadsheet saved as CSV, a pasted table, or one address per line.
export function parseList(text){
 const rows=[];let row=[],cell='',quoted=false;const tab=text.split('\n',1)[0].includes('\t');text=String(text).replace(/^\ufeff/,'');
 for(let i=0;i<text.length;i++){const ch=text[i];if(quoted){if(ch==='"'){if(text[i+1]==='"'){cell+='"';i++}else quoted=false}else cell+=ch}else if(ch==='"'&&!cell.trim()){quoted=true;cell=''}else if(ch===(tab?'\t':',')||(!tab&&ch===';')){row.push(cell);cell=''}else if(ch==='\n'||ch==='\r'){row.push(cell);rows.push(row);row=[];cell=''}else cell+=ch}
 row.push(cell);rows.push(row);
 const clean=rows.map(r=>r.map(c=>c.trim())).filter(r=>r.some(Boolean)),head=(clean[0]||[]).map(h=>h.toLowerCase().replace(/[^a-z]/g,''));
 const has=!(clean[0]||[]).some(c=>c.includes('@')),at=(...n)=>has?head.findIndex(h=>n.includes(h)):-1;
 const email=at('email','emailaddress','mail'),first=at('firstname','first'),last=at('lastname','last','surname'),name=at('name','fullname'),people=new Map();let bad=0;
 for(const r of has?clean.slice(1):clean){
  const found=(email>=0?r[email]:r.find(c=>c.includes('@')))||'',m=found.match(/<([^<>]+)>/),address=(m?m[1]:found).trim().toLowerCase();
  if(!good.test(address)||address.length>254){bad++;continue}
  let a=first>=0?r[first]||'':'',b=last>=0?r[last]||'':'';if(!a&&!b){const n=name>=0?r[name]||'':m?found.slice(0,m.index).trim():'';[a,...b]=n.split(/\s+/);b=b.join(' ')}
  if(!people.has(address))people.set(address,{email:address,first_name:a||'',last_name:b||''})
 }
 return {people:[...people.values()],bad}
}
export function dialog(html){const d=document.createElement('dialog');d.className='photo-dialog people-dialog';d.innerHTML=html;document.body.append(d);d.querySelectorAll('[data-close]').forEach(x=>x.onclick=()=>d.close());d.addEventListener('close',()=>d.remove());d.showModal();return d}
const names=(c={})=>'<div class="name-pair"><label>First name<input name="first_name" maxlength="80" value="'+esc(c.first_name||'')+'"></label><label>Last name<input name="last_name" maxlength="80" value="'+esc(c.last_name||'')+'"></label></div>';
const consent=t=>'<label class="send-choice"><input type="checkbox" name="consent" required> <span>'+t+'</span></label>';
export const foot=label=>'<p role="status" class="test-status"></p><div class="actions"><button class="primary">'+label+'</button><button type="button" data-close>Cancel</button></div>';
export function audience(root,{brand,api,note,onSettings}){
 if(!brand.segment){root.innerHTML='<div class="panel"><h2>'+esc(brand.newsletter)+' subscribers</h2><p class="empty">Add this brand’s Resend segment ID before you add subscribers.</p><div class="actions"><button id="to-settings">Open Brand settings</button></div></div>';root.querySelector('#to-settings').onclick=onSettings;return}
 let people=null,query='',show='all';const q=s=>root.querySelector(s),send=(path,v)=>api('contacts/'+path,{brand:brand.id,...v});
 root.innerHTML='<div class="panel" id="audience"><div class="row"><div><h2>'+esc(brand.newsletter)+' subscribers</h2><p class="muted" id="people-count">Loading…</p></div><button id="people-import">Import a list</button><button class="primary" id="people-add">Add subscriber</button></div><div class="people-tools"><label><span>Search</span><input type="search" id="people-search" placeholder="Name or email"></label><label><span>Show</span><select id="people-show"><option value="all">Everyone</option><option value="on">Subscribed</option><option value="off">Unsubscribed</option></select></label><button id="people-csv">Download list</button></div><div id="people-list"></div></div>';
 const panel=q('#audience'),here=()=>root.contains(panel);
 function shown(){const s=query.trim().toLowerCase();return people.filter(c=>(show==='all'||(show==='off')===!!c.unsubscribed)&&(!s||(c.email+' '+full(c)).toLowerCase().includes(s)))}
 function paint(){
  if(!here()||!people)return;const on=people.filter(c=>!c.unsubscribed).length,off=people.length-on,list=shown();
  q('#people-count').textContent=(on===1?'1 person gets':on+' people get')+' this newsletter'+(off?'. '+off+' unsubscribed.':'.');q('#people-csv').disabled=!people.length;
  q('#people-list').innerHTML=list.length?'<div style="overflow-x:auto"><table><thead><tr><th>Email</th><th>Name</th><th>Status</th><th>Added</th><th></th></tr></thead><tbody>'+list.map(c=>'<tr><td>'+esc(c.email)+'</td><td>'+esc(full(c))+'</td><td>'+(c.unsubscribed?'Unsubscribed':'Subscribed')+'</td><td>'+date(c.created_at)+'</td><td><div class="people-actions" data-id="'+esc(c.id)+'"><button data-do="edit" aria-label="Edit '+esc(c.email)+'">Edit</button><button data-do="'+(c.unsubscribed?'back':'stop')+'" aria-label="'+(c.unsubscribed?'Resubscribe ':'Unsubscribe ')+esc(c.email)+'">'+(c.unsubscribed?'Resubscribe':'Unsubscribe')+'</button><button data-do="remove" aria-label="Remove '+esc(c.email)+'">Remove</button></div></td></tr>').join('')+'</tbody></table></div>':'<p class="empty">'+(people.length?'No one matches that.':'No subscribers yet. Add someone, or import a list.')+'</p>';
  q('#people-list').querySelectorAll('[data-do]').forEach(b=>b.onclick=()=>actions[b.dataset.do](people.find(c=>c.id===b.parentElement.dataset.id)))
 }
 const put=c=>{people=[c,...people.filter(x=>x.id!==c.id&&x.email!==c.email)]};
 function submit(d,busy,work){const f=d.querySelector('form'),b=f.querySelector('.primary'),s=f.querySelector('[role=status]'),label=b.textContent;f.onsubmit=async e=>{e.preventDefault();b.disabled=true;b.textContent=busy;s.textContent='';try{await work(f,s);d.close();paint()}catch(x){s.textContent=x.message;b.disabled=false;b.textContent=label}}}
 const actions={
  edit(c){const d=dialog('<form class="form"><h3>Edit subscriber</h3><p class="muted">'+esc(c.email)+'</p>'+names(c)+'<p class="muted">To change the email address, add the new one and remove this one.</p>'+foot('Save')+'</form>');submit(d,'Saving…',async f=>{const v={first_name:f.first_name.value.trim(),last_name:f.last_name.value.trim()};await send('edit',{contact:c.id,...v});Object.assign(c,v);note('Subscriber saved.')})},
  stop(c){const d=dialog('<form class="form"><h3>Unsubscribe '+esc(c.email)+'?</h3><p>They will stop getting newsletters from <b>every</b> brand in JonesyCo Mail. To take them off only this list, use Remove instead.</p>'+foot('Unsubscribe')+'</form>');submit(d,'Unsubscribing…',async()=>{await send('edit',{contact:c.id,unsubscribed:true});c.unsubscribed=true;note(c.email+' is unsubscribed.')})},
  back(c){const d=dialog('<form class="form"><h3>Resubscribe '+esc(c.email)+'?</h3><p>They opted out, so only do this if they asked to come back. It turns emails back on for every brand list they are on.</p>'+consent('This person asked to get emails again.')+foot('Resubscribe')+'</form>');submit(d,'Resubscribing…',async()=>{await send('edit',{contact:c.id,unsubscribed:false,consent:true});c.unsubscribed=false;note(c.email+' is subscribed again.')})},
  remove(c){const d=dialog('<form class="form"><h3>Remove '+esc(c.email)+'?</h3><p>They come off the '+esc(brand.newsletter)+' list only. You can add them again later.</p>'+foot('Remove')+'</form>');submit(d,'Removing…',async()=>{await send('remove',{contact:c.id});people=people.filter(x=>x!==c);note(c.email+' was removed from this list.')})}
 };
 q('#people-add').onclick=()=>{if(!people)return;const d=dialog('<form class="form"><h3>Add a subscriber</h3><label>Email address<input type="email" name="email" required maxlength="254"></label>'+names()+consent('This person asked to get this newsletter.')+foot('Add subscriber')+'</form>');submit(d,'Adding…',async f=>{const email=f.email.value.trim().toLowerCase(),old=people.find(c=>c.email.toLowerCase()===email);if(old)throw Error(old.unsubscribed?'This person unsubscribed. Find them in the list and choose Resubscribe if they asked to come back.':'This person is already on the list.');put(await send('add',{email,first_name:f.first_name.value,last_name:f.last_name.value,consent:true}));note(email+' was added.')})};
 q('#people-import').onclick=()=>{
  if(!people)return;let list={people:[],bad:0},running=false,cancel=false;
  const d=dialog('<form class="form"><h3>Import a list</h3><p class="muted">Choose a CSV file, or paste your list. Include a column for email, and first and last name if you have them.</p><input type="file" accept=".csv,.txt,text/csv,text/plain" aria-label="CSV file"><label>Or paste it here<textarea name="text" placeholder="email, first name, last name"></textarea></label><p id="import-found" class="muted"></p>'+consent('Everyone on this list asked to get this newsletter.')+foot('Import')+'</form>'),f=d.querySelector('form'),go=f.querySelector('.primary'),s=f.querySelector('[role=status]'),found=d.querySelector('#import-found');go.disabled=true;
  const look=()=>{const all=parseList(f.text.value),have=new Set(people.map(c=>c.email.toLowerCase())),fresh=all.people.filter(p=>!have.has(p.email)),already=all.people.length-fresh.length;list={people:fresh,bad:all.bad};const over=fresh.length>1000;found.textContent=!f.text.value.trim()?'':[fresh.length===1?'1 new person':fresh.length+' new people',already?already+' already on the list':'',all.bad?all.bad+' without a valid email':''].filter(Boolean).join(', ')+'.'+(over?' Import up to 1,000 at a time.':'');go.disabled=!fresh.length||over;go.textContent=fresh.length?'Import '+(fresh.length===1?'1 person':fresh.length+' people'):'Import'};
  f.text.oninput=look;d.querySelector('[type=file]').onchange=async e=>{const file=e.target.files[0];if(!file)return;if(file.size>2e6){s.textContent='That file is too large. Import up to 1,000 people at a time.';return}s.textContent='';f.text.value=await file.text();look()};
  d.addEventListener('close',()=>{cancel=true});
  f.onsubmit=async e=>{e.preventDefault();if(running)return;running=true;go.disabled=f.text.disabled=f.consent.disabled=true;d.querySelector('[data-close]').textContent='Stop';let added=0;const skipped=[];
   for(const [i,p] of list.people.entries()){if(cancel)break;s.textContent='Adding '+(i+1)+' of '+list.people.length+'… Keep this window open.';try{put(await send('add',{...p,consent:true}));added++}catch(x){skipped.push(x.message.includes(p.email)?x.message:p.email+': '+x.message)}await new Promise(r=>setTimeout(r,250))}
   paint();const done=(added===1?'1 person was':added+' people were')+' added.';if(d.open&&!skipped.length){d.close();note(done);return}note(done+(skipped.length?' '+skipped.length+' could not be added.':''),skipped.length>0);
   if(d.open){f.innerHTML='<h3>Import finished</h3><p>'+done+'</p><p><b>Not added</b></p><ul class="skipped">'+skipped.map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul><div class="actions"><button type="button" data-close>Close</button></div>';f.querySelector('[data-close]').onclick=()=>d.close()}
  }
 };
 q('#people-search').oninput=e=>{query=e.target.value;paint()};q('#people-show').onchange=e=>{show=e.target.value;paint()};
 // A leading apostrophe stops a spreadsheet from running a typed value as a formula.
 q('#people-csv').onclick=()=>{const cell=v=>{v=String(v||'');if(/^[=+\-@\t\r]/.test(v))v="'"+v;return '"'+v.replace(/"/g,'""')+'"'},a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\ufeff'+[['Email','First name','Last name','Status','Added'],...shown().map(c=>[c.email,c.first_name,c.last_name,c.unsubscribed?'Unsubscribed':'Subscribed',String(c.created_at||'').slice(0,10)])].map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'}));a.download=brand.id+'-subscribers.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)};
 api('contacts?brand='+encodeURIComponent(brand.id)).then(r=>{people=r.data;paint()}).catch(e=>{if(!here())return;q('#people-count').textContent='Subscribers could not be loaded.';note(e.message,true)})
}
