import {esc} from './design.mjs';
const remembered=()=>{try{return localStorage.getItem('jcm-test-to')||''}catch{return ''}};
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const bad={bounced:'It bounced. That address refused the email.',complained:'It was delivered, but marked as spam.',failed:'Resend could not send it. Check the email in Resend.',suppressed:'Resend is blocking this address because an earlier email bounced or was marked as spam. You can remove the block in Resend.'};
// Sends one copy to one address. The subscriber list and the campaign's status are never touched.
export function testDialog({campaign,me,api}){
 const d=document.createElement('dialog');let open=true;d.className='photo-dialog test-dialog';
 d.innerHTML='<form class="form"><h3>Send a test</h3><p class="muted">Only this address gets it. Your subscribers don’t, and nothing changes in your schedule.</p><label>Email address<input type="email" name="to" required maxlength="254" value="'+esc(remembered()||me||'')+'"></label><p role="status" class="test-status"></p><div class="actions"><button class="primary">Send test</button><button type="button" data-close>Close</button></div></form>';
 document.body.append(d);const form=d.querySelector('form'),status=d.querySelector('[role=status]'),button=d.querySelector('.primary');
 d.querySelector('[data-close]').onclick=()=>d.close();d.onclose=()=>{open=false;d.remove()};
 form.onsubmit=async e=>{
  e.preventDefault();const to=form.to.value.trim();button.disabled=true;status.textContent='Sending…';
  try{
   const {id}=await api('test',{id:campaign,to});try{localStorage.setItem('jcm-test-to',to)}catch{}
   status.textContent='Sent. Checking delivery…';let event='';
   for(let i=0;i<10&&open;i++){await wait(2000);try{event=(await api('test/status?id='+encodeURIComponent(id))).event}catch{break}if(bad[event]||['delivered','opened','clicked'].includes(event))break}
   status.textContent=bad[event]||(['delivered','opened','clicked'].includes(event)?'Delivered to '+to+'. If you don’t see it, check spam and Promotions.':'Sent to '+to+'. Delivery isn’t confirmed yet, so give it a few minutes.')
  }catch(x){status.textContent=x.message}
  button.disabled=false;button.textContent='Send another test'
 };
 d.showModal()
}
