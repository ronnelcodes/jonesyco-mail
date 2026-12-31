import {esc} from './design.mjs';
import {dialog,foot} from './audience.js';
import {ask} from './people.js';
import {guides,guide,stepsText} from './dns-guides.js';
const badge={ready:'Found',checking:'Checking',waiting:'Not found yet',problem:'Needs a look'};
const headline={ready:['Your domain is ready','Every record is in place.'],checking:['We’re looking for your records','This often takes a few minutes, but can take up to three days. You can leave this page and come back.'],waiting:['Add these records to your domain','Add them where you manage your domain, then select Check now.'],problem:['We couldn’t find every record','Compare each record below with the ones on your domain. Extra spaces and missing letters are the usual cause. Then select Check now.']};
// Only a convenience for this browser, so the choice is still there after a break.
const remembered={get(){try{return localStorage.getItem('dns-provider')||''}catch{return ''}},set(v){try{localStorage.setItem('dns-provider',v)}catch{}}};let chosen=remembered.get();
const kind={MX:'mail server record',TXT:'text record',CNAME:'alias record'};
// The page where a company owner sets up the domain its newsletters come from.
export function sender(root,{api,note,onSaved}){
 root.innerHTML='<div class="panel" id="sender-page"><p class="muted">Loading…</p></div>';const panel=root.querySelector('#sender-page'),names=document.createElement('div');names.className='panel';names.id='sender-names';let drawn='';
 // The name and address readers see, for each brand. Redrawn only when it changed, so checking records never clears typing.
 const drawnAs=d=>JSON.stringify([d.domain,d.open,d.brands.map(({list,...b})=>b)]);
 const listText=(b,d)=>b.list?'Ready.':d.state==='ready'?'Not ready yet. Select Check now to try again. If it still isn’t ready, contact JonesyCo.':'We’ll make this for you when your domain is ready.';
 const showLists=d=>d.brands.forEach((b,i)=>{const x=names.querySelector('[data-list="'+i+'"]');if(x)x.textContent=listText(b,d)});
 function drawNames(d){
  if(!d.domain){names.remove();drawn='';return}
  if(d.state==='ready')panel.before(names);else panel.after(names);
  const key=drawnAs(d);if(key===drawn){showLists(d);return}drawn=key;
  names.innerHTML='<h2>Who your newsletters come from</h2><p>Readers see this name and address in their inbox. Choose an address your company can receive email at, so you get their replies.</p>'+d.brands.map((b,i)=>'<form class="form from-form" data-brand="'+i+'"><h3>'+esc(b.name)+'</h3><div class="from-pair"><label>Name readers see<input name="from" required maxlength="60" value="'+esc(b.from)+'" placeholder="'+esc(b.newsletter)+'" autocomplete="off"></label><label>Email address<span class="from-address"><input name="user" required maxlength="320" value="'+esc(b.user)+'" placeholder="hello" autocapitalize="none" autocomplete="off" spellcheck="false"><span>@'+esc(d.domain)+'</span></span></label></div><p class="from-status" role="status"></p><p class="from-list"><b>Subscriber list:</b> <span data-list="'+i+'"></span></p><div class="actions"><button class="primary"'+(d.open?'':' disabled')+'>Save</button></div></form>').join('');
  showLists(d);
  names.querySelectorAll('form').forEach(f=>{
   const b=d.brands[f.dataset.brand],status=f.querySelector('[role=status]'),button=f.querySelector('button'),line=x=>'Readers will see '+x.from+' <'+x.user+'@'+d.domain+'>.';
   status.textContent=b.user?line(b):'Not set up yet.';f.oninput=()=>{status.className='from-status';status.textContent='Not saved yet.'};
   f.onsubmit=async e=>{e.preventDefault();button.disabled=true;button.textContent='Saving…';
    try{const next=await api('sender/from',{brand:b.id,domain:d.domain,name:f.from.value,user:f.user.value}),x=next.brands.find(y=>y.id===b.id);d.brands=next.brands;drawn=drawnAs(next);f.from.value=x.from;f.user.value=x.user;status.className='from-status';status.textContent='Saved. '+line(x);onSaved()}
    catch(x){status.className='from-status from-problem';status.textContent=x.message}
    button.disabled=false;button.textContent='Save'}
  })
 }
 const copyRow=(label,value,hint='')=>'<div class="dns-line"><span>'+label+'</span><code>'+esc(value)+'</code><button data-copy="'+esc(value)+'" aria-label="Copy '+label.toLowerCase()+'">Copy</button></div>'+(hint?'<p class="muted dns-hint">'+hint+'</p>':'');
 function draw(d){if(!root.contains(panel))return;drawNames(d);
  if(!d.domain){
   panel.innerHTML='<h2>Send from your own domain</h2><p>Readers will see your company’s address, not ours. You need a domain you own, such as yourcompany.com, and a way to change its settings.</p>'+(d.open?'<form class="form" id="add-domain"><label>Your domain<input name="domain" required maxlength="253" placeholder="yourcompany.com" autocapitalize="none" autocomplete="off" spellcheck="false"></label><p role="status" class="test-status"></p><div class="actions"><button class="primary">Continue</button></div></form>':'<p class="empty">Domain setup isn’t open yet. JonesyCo will let you know when it’s ready.</p>');
   const f=panel.querySelector('form');if(f)f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;b.textContent='Adding…';try{draw(await api('sender/add',{domain:f.domain.value}))}catch(x){f.querySelector('[role=status]').textContent=x.message;b.disabled=false;b.textContent='Continue'}};
   return
  }
  const [title,text]=headline[d.state],g=guide(chosen),labels=g?.labels||guide('other').labels;
  panel.innerHTML='<div class="row"><div><h2>'+esc(d.domain)+'</h2><p><b>'+title+'.</b> '+text+'</p>'+(d.checked?'<p class="muted">Last checked '+esc(new Date(d.checked).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}))+'</p>':'')+'</div><button class="primary" id="check"'+(d.open?'':' disabled')+'>Check now</button></div>'+
   (d.state==='ready'?'':'<div class="dns-guide"><label for="dns-provider">Where is your domain managed?</label><div class="dns-pick"><select id="dns-provider"><option value="">Choose your provider</option>'+guides.map(x=>'<option value="'+x.id+'"'+(x.id===g?.id?' selected':'')+'>'+esc(x.name)+'</option>').join('')+'</select><button id="email-steps">Send these steps to someone</button></div>'+(g?(g.warn?'<p class="dns-warn"><b>Read this first.</b> '+esc(g.warn)+'</p>':'')+'<ol class="dns-steps">'+g.steps.map(s=>'<li>'+esc(s)+'</li>').join('')+(g.id==='unsure'?'':'<li>Come back here and select <b>Check now</b>.</li>')+'</ol>':'')+'<p class="muted">Copy each part exactly, and leave the records you already have alone.</p></div>')+
   d.records.map((r,i)=>'<div class="dns-record"><div class="dns-top"><b>Record '+(i+1)+' of '+d.records.length+'</b><span class="badge dns-'+r.state+'">'+badge[r.state]+'</span></div>'+(r.held?'<p>JonesyCo will give you this record.</p>':copyRow('Type',r.type,kind[r.type]?'A '+kind[r.type]+'. Choose '+esc(r.type)+' from the list.':'')+copyRow('Name',r.name,esc(labels.name)+' If your provider asks for the full name, use '+esc(r.full)+'.')+copyRow('Value',r.value,esc(labels.value))+(r.priority===null?'':copyRow('Priority',String(r.priority))))+'</div>').join('')+
   '<div class="actions"><button id="remove-domain"'+(d.open?'':' disabled')+'>Use a different domain</button></div>';
  panel.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Copied'}catch{const s=getSelection(),r=document.createRange();r.selectNodeContents(b.previousElementSibling);s.removeAllRanges();s.addRange(r);b.textContent='Selected'}setTimeout(()=>{b.textContent='Copy'},1500)});
  const pick=panel.querySelector('#dns-provider');if(pick){pick.onchange=()=>{chosen=pick.value;remembered.set(chosen);draw(d);panel.querySelector('#dns-provider').focus()};
   panel.querySelector('#email-steps').onclick=()=>{const body=stepsText(d,g),x=dialog('<h3>Send these steps to someone</h3><p>Copy this message and email it to the person who looks after your domain. They won’t need your password.</p><textarea class="steps-box" readonly aria-label="Message">'+esc(body)+'</textarea><p role="status" class="test-status"></p><div class="actions"><button class="primary" data-copy-steps>Copy message</button><button data-close>Done</button></div>');
    x.querySelector('[data-copy-steps]').onclick=async()=>{try{await navigator.clipboard.writeText(body)}catch{x.querySelector('.steps-box').select();document.execCommand('copy')}x.querySelector('[role=status]').textContent='Copied.'}}}
  panel.querySelector('#check').onclick=async e=>{e.target.disabled=true;e.target.textContent='Checking…';note('');try{draw(await api('sender/check',{}))}catch(x){note(x.message,true);e.target.disabled=false;e.target.textContent='Check now'}};
  panel.querySelector('#remove-domain').onclick=()=>{const x=dialog('<form class="form"><h3>Stop using '+esc(d.domain)+'?</h3><p>You’ll need new records for the next domain, and for this one if you add it again.'+(d.brands.some(b=>b.user)?' The names and addresses your newsletters come from will be cleared too.':'')+'</p>'+foot('Remove domain')+'</form>');ask(x,'Removing…',async()=>{draw(await api('sender/remove',{domain:d.domain}));note(d.domain+' was removed.');onSaved()})}
 }
 api('sender').then(draw).catch(e=>{panel.innerHTML='<p class="empty">Your sending domain could not be loaded.</p>';note(e.message,true)})
}
