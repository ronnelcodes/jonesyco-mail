import {esc} from './design.mjs';
import {dialog,foot} from './audience.js';
const date=v=>new Date(v).toLocaleDateString('en-US',{year:'numeric',month:'short',day:'numeric'});
const roles='<option value="editor">Editor: writes and designs newsletters</option><option value="owner">Owner: full access, including sending and people</option>';
// Shows a one-time link to copy. It can't be shown again, because only a scrambled copy is kept.
export function showLink(r,{title,text}){
 const d=dialog('<h3>'+esc(title)+'</h3><p>'+esc(text)+'</p><input class="link-box" readonly value="'+esc(r.link)+'" aria-label="Link"><p role="status" class="test-status"></p><div class="actions"><button class="primary" data-copy>Copy link</button><button data-close>Done</button></div>'),box=d.querySelector('.link-box');
 box.onfocus=()=>box.select();d.querySelector('[data-copy]').onclick=async()=>{try{await navigator.clipboard.writeText(r.link)}catch{box.select();document.execCommand('copy')}d.querySelector('[role=status]').textContent='Copied.'}
}
export const inviteText=r=>'Send this link to '+r.email+'. They use it to choose a password. It works once and expires in 7 days.';
export function ask(d,busy,work){const f=d.querySelector('form'),b=f.querySelector('.primary'),s=f.querySelector('[role=status]'),label=b.textContent;f.onsubmit=async e=>{e.preventDefault();b.disabled=true;b.textContent=busy;s.textContent='';try{await work(f);d.close()}catch(x){s.textContent=x.message;b.disabled=false;b.textContent=label}}}
export function people(root,{api,note}){
 let data;root.innerHTML='<div class="panel" id="people-page"><p class="muted">Loading…</p></div>';const panel=root.querySelector('#people-page');
 async function load(){data=await api('people');if(!root.contains(panel))return;const total=data.people.length+data.invites.length;
  panel.innerHTML='<div class="row"><div><h2>People in your workspace</h2><p class="muted">'+total+' of '+data.limit+' places used</p></div><button class="primary" id="invite"'+(total>=data.limit?' disabled':'')+'>Invite someone</button></div><div style="overflow-x:auto"><table><thead><tr><th>Email</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>'+
   data.people.map((p,i)=>'<tr><td>'+esc(p.email)+(p.you?' (you)':'')+'</td><td>'+(p.role==='owner'?'Owner':'Editor')+'</td><td>Joined '+date(p.joined)+'</td><td><div class="people-actions">'+(p.you?'':'<button data-role="'+i+'">Make '+(p.role==='owner'?'editor':'owner')+'</button><button data-reset="'+i+'">Password link</button><button data-remove="'+i+'">Remove</button>')+'</div></td></tr>').join('')+
   data.invites.map((p,i)=>'<tr><td>'+esc(p.email)+'</td><td>'+(p.role==='owner'?'Owner':'Editor')+'</td><td>'+(p.expired?'Invitation expired':'Invited')+'</td><td><div class="people-actions"><button data-again="'+i+'">New link</button><button data-cancel="'+i+'">Cancel</button></div></td></tr>').join('')+'</tbody></table></div>';
  const on=(name,list,run)=>panel.querySelectorAll('[data-'+name+']').forEach(x=>x.onclick=()=>run(list[x.dataset[name]]));
  const post=async(path,v,message)=>{const r=await api('people/'+path,v);await load();if(message)note(message);return r};
  panel.querySelector('#invite').onclick=()=>{const d=dialog('<form class="form"><h3>Invite someone</h3><label>Email address<input type="email" name="email" required maxlength="254"></label><label>Role<select name="role">'+roles+'</select></label>'+foot('Create invitation')+'</form>');ask(d,'Creating…',async f=>{const r=await post('invite',{email:f.email.value,role:f.role.value});showLink(r,{title:'Invitation ready',text:inviteText(r)})})};
  on('again',data.invites,async p=>{try{const r=await post('invite',{email:p.email,role:p.role});showLink(r,{title:'New invitation ready',text:inviteText(r)+' The old link no longer works.'})}catch(e){note(e.message,true)}});
  on('cancel',data.invites,p=>{const d=dialog('<form class="form"><h3>Cancel this invitation?</h3><p>The link sent to '+esc(p.email)+' will stop working.</p>'+foot('Cancel invitation').replace('>Cancel<','>Keep it<')+'</form>');ask(d,'Canceling…',()=>post('cancel',{id:p.id},'Invitation canceled.'))});
  on('role',data.people,p=>{const to=p.role==='owner'?'editor':'owner',d=dialog('<form class="form"><h3>Make '+esc(p.email)+' an '+to+'?</h3><p>'+(to==='owner'?'They will be able to send newsletters, change Brand settings, and manage people, including you.':'They will still write and design newsletters, but can’t send them, manage subscribers or people, or change Brand settings.')+'</p>'+foot('Make '+to)+'</form>');ask(d,'Saving…',()=>post('role',{id:p.id,role:to},'Role changed.'))});
  on('remove',data.people,p=>{const d=dialog('<form class="form"><h3>Remove '+esc(p.email)+'?</h3><p>They lose access right away. The newsletters they made stay.</p>'+foot('Remove')+'</form>');ask(d,'Removing…',()=>post('remove',{id:p.id},p.email+' was removed.'))});
  on('reset',data.people,async p=>{try{const r=await api('people/reset',{id:p.id});showLink(r,{title:'Password link ready',text:'Send this link to '+r.email+' so they can choose a new password. It works once and expires in 24 hours.'})}catch(e){note(e.message,true)}})
 }
 load().catch(e=>{panel.innerHTML='<p class="empty">People could not be loaded.</p>';note(e.message,true)})
}
