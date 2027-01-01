// Footer copyright year updates itself every January 1
document.querySelectorAll('[data-year]').forEach(el=>{el.textContent=new Date().getFullYear();});
const toggle=document.querySelector('.menu-toggle');
const links=document.getElementById('navlinks');
function closeMenu(){links.classList.remove('open');toggle.setAttribute('aria-expanded','false')}
toggle.addEventListener('click',()=>{const open=links.classList.toggle('open');toggle.setAttribute('aria-expanded',String(open))});
links.querySelectorAll('a').forEach(a=>a.addEventListener('click',closeMenu));
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&links.classList.contains('open')){closeMenu();toggle.focus()}});
const panels={
 brand:{description:'Switch between brand workspaces and set your newsletter identity, sender address, and linked audience.',markup:'<p class="preview-caption">Ronn Voyage Travel</p><h3>Brand settings</h3><label>Newsletter name</label><div class="mockfield">Ronn Voyage Newsletter</div><label>Sender identity</label><div class="mockfield">Ronn Voyage Travel</div><label>Audience</label><div class="mockfield">Travel subscribers</div><span class="mockbutton">Save settings</span>'},
 compose:{description:'Choose a template, arrange blocks and columns, then preview your email in desktop or mobile layouts.',markup:'<p class="preview-caption">Ronn Voyage Travel</p><h3>Campaign editor</h3><label>Subject</label><div class="mockfield">Your next adventure awaits</div><div class="mockmail"><div class="mockmail-head">Worth the journey.</div><p>A little inspiration for your next escape. Let’s plan something special.</p></div><span class="mockbutton">Save draft</span>'},
 send:{description:'When your sender, audience and postal address are configured, submit a saved campaign or schedule it for later.',markup:'<p class="preview-caption">Ronn Voyage Travel</p><h3>Delivery setup</h3><label>Sender</label><div class="mockfield">Verified sender required</div><label>Audience</label><div class="mockfield">Configured segment required</div><label>Postal address</label><div class="mockfield">Business address required</div><span class="mockbutton">Send or schedule</span>'}
};
const tabs=[...document.querySelectorAll('[role="tab"]')];
function select(tab,focus=false){tabs.forEach(t=>{const selected=t===tab;t.setAttribute('aria-selected',String(selected));t.tabIndex=selected?0:-1});const panel=panels[tab.dataset.step];document.getElementById('preview-content').innerHTML=panel.markup;document.getElementById('step-description').textContent=panel.description;document.getElementById('workflow-preview').setAttribute('aria-labelledby',tab.id);const nav=[...document.querySelectorAll('.product-sidebar>span')];nav.forEach(x=>x.classList.remove('active'));nav[tab.dataset.step==='brand'?4:tab.dataset.step==='compose'?2:1].classList.add('active');if(focus)tab.focus()}
tabs.forEach((tab,i)=>{tab.addEventListener('click',()=>select(tab));tab.addEventListener('keydown',e=>{let next;if(e.key==='ArrowDown'||e.key==='ArrowRight')next=(i+1)%tabs.length;else if(e.key==='ArrowUp'||e.key==='ArrowLeft')next=(i+tabs.length-1)%tabs.length;else if(e.key==='Home')next=0;else if(e.key==='End')next=tabs.length-1;else return;e.preventDefault();select(tabs[next],true)})});
select(tabs[0]);

// Waitlist: checks the fields, keeps what was typed if something fails, and confirms in place.
const waitlist=document.getElementById('waitlist-form'),waitError=document.getElementById('waitlist-error');
waitlist.addEventListener('submit',async e=>{
 e.preventDefault();waitError.textContent='';
 const button=waitlist.querySelector('button'),data=Object.fromEntries(new FormData(waitlist));
 const problem=(field,text)=>{waitError.textContent=text;if(field){field.setAttribute('aria-invalid','true');field.setAttribute('aria-describedby','waitlist-error');field.focus()}};
 for(const f of waitlist.querySelectorAll('[aria-invalid]')){f.removeAttribute('aria-invalid');f.removeAttribute('aria-describedby')}
 if(!data.name.trim())return problem(waitlist.elements.name,'Enter your name.');
 if(!data.email.trim()||!waitlist.elements.email.checkValidity())return problem(waitlist.elements.email,'Enter an email address, like name@example.com.');
 button.disabled=true;button.textContent='Adding you…';
 try{
  const r=await fetch('/api/waitlist/join',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)});
  if(!r.ok){const v=await r.json().catch(()=>({}));throw Error([400,429].includes(r.status)&&v.error?v.error:'That did not go through. Nothing you typed was lost. Try again, or email office@jonesycoent.com.')}
  document.getElementById('waitlist-email').textContent=data.email.trim();waitlist.hidden=true;const done=document.getElementById('waitlist-done');done.hidden=false;done.focus();
 }catch(x){problem(null,x instanceof TypeError?'No connection. Check your internet and try again.':x.message)}
 button.disabled=false;button.textContent='Join the waitlist';
});
