import {renderDesign,validateDesign} from './_design.mjs';
export const esc = x => String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function validURL(s){try { const u=new URL(s); return u.protocol==='https:'?u.href:'' }catch{return ''}}
export function htmlEmail(brand,c,preview=false){
  if(c.design)return renderDesign(brand,c.design,preview);
  const url=validURL(c.url), image=validURL(c.image);
  const color=/^#[0-9a-f]{6}$/i.test(brand.color)?brand.color:'#193b35';
  const paragraphs=String(c.body||'').split(/\n\s*\n/).filter(Boolean).map(p=>'<p style="font-size:16px;line-height:1.65;color:#29332f">'+esc(p).replace(/\n/g,'<br>')+'</p>').join('');
  return '<!doctype html><html><body style="margin:0;background:#f2f4f1;font-family:Arial,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:24px 12px"><table role="presentation" width="100%" style="max-width:620px;background:white;border-radius:12px" cellspacing="0" cellpadding="0"><tr><td style="background:'+color+';padding:25px;color:white;font-size:22px;font-weight:bold">'+esc(brand.newsletter)+'</td></tr><tr><td style="padding:30px"><h1 style="font-size:30px;line-height:1.2;color:#172b25;margin-top:0">'+esc(c.title)+'</h1>'+(image?'<img src="'+esc(image)+'" alt="'+esc(c.alt)+'" width="100%" style="display:block;border-radius:8px">':'')+paragraphs+(url&&c.cta?'<p style="margin:28px 0"><a href="'+esc(url)+'" style="background:'+color+';color:white;text-decoration:none;padding:14px 22px;border-radius:6px;display:inline-block">'+esc(c.cta)+'</a></p>':'')+'</td></tr><tr><td style="background:#edf1ee;padding:22px;text-align:center;font-size:12px;color:#45554d">'+esc(brand.name)+'<br>'+esc(brand.address||'Mailing address required before sending')+'<br><br><a href="'+(preview?'#':'{{{RESEND_UNSUBSCRIBE_URL}}}')+'" style="color:#45554d">Unsubscribe</a></td></tr></table></td></tr></table></body></html>';
}
export function validateSend(b,c){
 if(!b.segment||!b.from||!b.address)throw Error('Set the Resend segment, verified sender and postal address in Brand settings.');
 if(c.design){if(!c.subject?.trim())throw Error('Subject is required.');validateDesign(c.design);return}
 if(!c.subject?.trim()||!c.title?.trim()||!c.body?.trim())throw Error('Subject, headline and body are required.');
 if(c.url&&!validURL(c.url))throw Error('CTA URL must use HTTPS.');
 if(c.image&&(!validURL(c.image)||!c.alt.trim()))throw Error('Image requires an HTTPS address and alternative text.');
}
