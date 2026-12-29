import {esc,htmlEmail,validateSend} from '/mail.mjs';
// Times are shown and entered in the time zone of this computer.
export const when=v=>new Date(v).toLocaleString('en-US',{weekday:'short',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit',timeZoneName:'short'});
const two=n=>String(n).padStart(2,'0'),day=d=>d.getFullYear()+'-'+two(d.getMonth()+1)+'-'+two(d.getDate());
export function nextTuesday(now=new Date()){const d=new Date(now);d.setHours(9,0,0,0);while(d.getDay()!==2||d<=now)d.setDate(d.getDate()+1);return d}
export function sendPage(root,{brand,campaign,api,sendEnabled,blocked:hold='',note,onTest,onEdit,onSettings,onDone}){
 let problem=hold;if(!hold)try{validateSend(brand,campaign)}catch(e){problem=e.message}
 const start=nextTuesday(),setup=!hold&&(!brand.segment||!brand.from||!brand.address),blocked=!sendEnabled||!!problem;let mode='later',busy=false,people=null;
 root.innerHTML='<div class="send-layout"><div><div class="panel"><h2>Check the details</h2>'+
  [['Subject',campaign.subject||'Missing'],['From',brand.from||(hold?'Not set up yet':'Missing')],['Going to',brand.newsletter+' subscribers']].map(([a,b],i)=>'<div class="row send-row"><span class="muted">'+a+'</span><b'+(i===2?' id="send-people"':'')+'>'+esc(b)+'</b></div>').join('')+
  (problem?'<p class="error">'+esc(problem)+'</p>':'')+(sendEnabled||hold?'':'<p class="error">Sending is turned off. In Cloudflare, set SEND_ENABLED to true for Production, then redeploy.</p>')+
  '<div class="actions"><button id="send-test"'+(blocked?' disabled':'')+'>Send me a test</button><button id="send-edit">Edit newsletter</button>'+(setup?'<button id="send-settings">Open Brand settings</button>':'')+'</div></div>'+
  '<form class="panel form" id="send-form"><h2>When should it go out?</h2><label class="send-choice"><input type="radio" name="mode" value="later" checked> <span>Schedule for later</span></label><div class="send-when" id="send-when"><label>Date<input type="date" name="date" required min="'+day(new Date())+'" value="'+day(start)+'"></label><label>Time<input type="time" name="time" required value="09:00"></label></div><label class="send-choice"><input type="radio" name="mode" value="now"> <span>Send right now</span></label><p id="send-summary" class="send-summary" role="status"></p><div class="actions"><button class="primary" id="send-go"></button></div></form></div>'+
  '<div class="panel send-preview"><h2>Preview</h2><iframe title="Email preview" sandbox></iframe></div></div>';
 const q=s=>root.querySelector(s),form=q('#send-form');
 q('iframe').srcdoc=htmlEmail(brand,campaign,true);
 const chosen=()=>new Date(form.date.value+'T'+(form.time.value||'x')),count=()=>people===null?'your subscribers':people===1?'1 subscriber':people+' subscribers';
 function paint(){
  mode=form.mode.value;const t=chosen(),later=mode==='later',ok=!later||(Number.isFinite(+t)&&t>new Date());
  q('#send-when').hidden=!later;form.date.disabled=form.time.disabled=!later;
  q('#send-summary').textContent=!later?'It goes to '+count()+' as soon as you select the button.':ok?'It goes to '+count()+' on '+when(t)+'.':'Choose a date and time in the future.';
  q('#send-go').textContent=busy?(later?'Scheduling…':'Sending…'):later?'Schedule newsletter':'Send now';q('#send-go').disabled=busy||blocked||!ok||people===0
 }
 form.oninput=paint;paint();
 q('#send-test').onclick=onTest;q('#send-edit').onclick=onEdit;if(setup)q('#send-settings').onclick=onSettings;
 if(brand.segment&&!hold)api('contacts?brand='+encodeURIComponent(brand.id)).then(r=>{if(!root.contains(form)||r.demo)return;people=r.data.filter(x=>!x.unsubscribed).length;q('#send-people').textContent=people===0?'No subscribers yet':count();paint()}).catch(()=>{});
 form.onsubmit=async e=>{
  e.preventDefault();if(busy||blocked)return;const later=mode==='later',t=chosen();
  if(!confirm((later?'Schedule this newsletter for '+when(t):'Send this newsletter right now')+' to '+count()+'?'))return;
  busy=true;paint();
  try{await api('send',{id:campaign.id,scheduled:later?t.toISOString():'',confirm:'SEND'});await onDone(later?'Scheduled for '+when(t)+'.':'Your newsletter is on its way.')}
  catch(x){await onDone(x.message,true)}
 }
}
