import {esc} from './design.mjs';
import {dialog,foot} from './audience.js';
import {ask} from './people.js';
const badge={ready:'Found',checking:'Checking',waiting:'Not found yet',problem:'Needs a look'};
const headline={ready:['Your domain is ready','Every record is in place.'],checking:['We’re looking for your records','This often takes a few minutes, but can take up to three days. You can leave this page and come back.'],waiting:['Add these records to your domain','Add them where you manage your domain, then select Check now.'],problem:['We couldn’t find every record','Compare each record below with the ones on your domain. Extra spaces and missing letters are the usual cause. Then select Check now.']};
const kind={MX:'mail server record',TXT:'text record',CNAME:'alias record'};
// The page where a company owner sets up the domain its newsletters come from.
export function sender(root,{api,note}){
 root.innerHTML='<div class="panel" id="sender-page"><p class="muted">Loading…</p></div>';const panel=root.querySelector('#sender-page');
 const copyRow=(label,value,hint='')=>'<div class="dns-line"><span>'+label+'</span><code>'+esc(value)+'</code><button data-copy="'+esc(value)+'" aria-label="Copy '+label.toLowerCase()+'">Copy</button></div>'+(hint?'<p class="muted dns-hint">'+hint+'</p>':'');
 function draw(d){if(!root.contains(panel))return;
  if(!d.domain){
   panel.innerHTML='<h2>Send from your own domain</h2><p>Readers will see your company’s address, not ours. You need a domain you own, such as yourcompany.com, and a way to change its settings.</p>'+(d.open?'<form class="form" id="add-domain"><label>Your domain<input name="domain" required maxlength="253" placeholder="yourcompany.com" autocapitalize="none" autocomplete="off" spellcheck="false"></label><p role="status" class="test-status"></p><div class="actions"><button class="primary">Continue</button></div></form>':'<p class="empty">Domain setup isn’t open yet. JonesyCo will let you know when it’s ready.</p>');
   const f=panel.querySelector('form');if(f)f.onsubmit=async e=>{e.preventDefault();const b=f.querySelector('button');b.disabled=true;b.textContent='Adding…';try{draw(await api('sender/add',{domain:f.domain.value}))}catch(x){f.querySelector('[role=status]').textContent=x.message;b.disabled=false;b.textContent='Continue'}};
   return
  }
  const [title,text]=headline[d.state],held=d.records.some(r=>r.held);
  panel.innerHTML='<div class="row"><div><h2>'+esc(d.domain)+'</h2><p><b>'+title+'.</b> '+text+'</p>'+(d.checked?'<p class="muted">Last checked '+esc(new Date(d.checked).toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'}))+'</p>':'')+'</div><button class="primary" id="check"'+(d.open?'':' disabled')+'>Check now</button></div>'+
   (d.state==='ready'?'':'<ol class="dns-steps"><li>Sign in to the company where you bought your domain, such as GoDaddy, Namecheap or Cloudflare.</li><li>Open the page called <b>DNS</b>, <b>DNS records</b> or <b>Zone editor</b>.</li><li>Add each record below. Copy each part exactly. Leave the records you already have alone.</li><li>Come back here and select <b>Check now</b>.</li></ol>')+
   d.records.map((r,i)=>'<div class="dns-record"><div class="dns-top"><b>Record '+(i+1)+' of '+d.records.length+'</b><span class="badge dns-'+r.state+'">'+badge[r.state]+'</span></div>'+(r.held?'<p>JonesyCo will give you this record.</p>':copyRow('Type',r.type,kind[r.type]?'A '+kind[r.type]+'. Choose '+esc(r.type)+' from the list.':'')+copyRow('Name',r.name,'Sometimes called Host. If your provider asks for the full name, use '+esc(r.full)+'.')+copyRow('Value',r.value,'Sometimes called Content, Target or Points to.')+(r.priority===null?'':copyRow('Priority',String(r.priority))))+'</div>').join('')+
   '<div class="actions"><button id="remove-domain"'+(d.open?'':' disabled')+'>Use a different domain</button></div>';
  panel.querySelectorAll('[data-copy]').forEach(b=>b.onclick=async()=>{try{await navigator.clipboard.writeText(b.dataset.copy);b.textContent='Copied'}catch{const s=getSelection(),r=document.createRange();r.selectNodeContents(b.previousElementSibling);s.removeAllRanges();s.addRange(r);b.textContent='Selected'}setTimeout(()=>{b.textContent='Copy'},1500)});
  panel.querySelector('#check').onclick=async e=>{e.target.disabled=true;e.target.textContent='Checking…';note('');try{draw(await api('sender/check',{}))}catch(x){note(x.message,true);e.target.disabled=false;e.target.textContent='Check now'}};
  panel.querySelector('#remove-domain').onclick=()=>{const x=dialog('<form class="form"><h3>Stop using '+esc(d.domain)+'?</h3><p>You’ll need new records for the next domain, and for this one if you add it again.</p>'+foot('Remove domain')+'</form>');ask(x,'Removing…',async()=>{draw(await api('sender/remove',{domain:d.domain}));note(d.domain+' was removed.')})}
 }
 api('sender').then(draw).catch(e=>{panel.innerHTML='<p class="empty">Your sending domain could not be loaded.</p>';note(e.message,true)})
}
