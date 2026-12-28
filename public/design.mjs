export const esc=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function https(v){try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
const color=(v,f)=>/^#[0-9a-f]{6}$/i.test(v)?v:f;
const num=(v,f,min,max)=>Number.isFinite(Number(v))?Math.min(max,Math.max(min,Math.round(Number(v)))):f;
const str=(v,max=4000)=>String(v??'').slice(0,max);
const align=v=>['left','center','right'].includes(v)?v:'left';
export const blockTypes=['heading','text','image','button','divider','spacer','logo','video','social'];
export const layouts=[[1],[1,1],[1,1,1],[1,1,1,1],[1,2],[2,1],[1,3],[3,1]];
export const styleDefaults={background:'#F8F5EA',paper:'#ffffff',text:'#24332B',accent:'#174D35',font:'Arial',width:620};
export function makeBlock(type){
 return {type,text:({heading:'Your next newsletter',text:'Write your message here.',button:'Learn more',logo:'Your brand',video:'Watch the video',social:'Follow us'})[type]||'',url:'',image:'',alt:'',align:type==='logo'||type==='button'||type==='social'?'center':'left',size:type==='heading'?32:16,padding:14,color:'',background:'',bold:type==='heading'||type==='button'};
}
export function makeRow(weights=[1],blocks=[]){return {name:'Content section',weights:[...weights],columns:weights.map((_,i)=>i===0?blocks:[]),background:'',padding:10}}
export function normalizeDesign(d){
 if(!d||typeof d!=='object'||!Array.isArray(d.rows)||d.rows.length>40)throw Error('Invalid design or too many sections (40 maximum).');
 let count=0;
 const style=d.style||{}, rows=d.rows.map(r=>{
   if(!r||!Array.isArray(r.columns)||r.columns.length<1||r.columns.length>4)throw Error('Use one to four columns per section.');
   const weights=layouts.find(x=>String(x)===String(r.weights)&&x.length===r.columns.length)||r.columns.map(()=>1);
   return {name:str(r.name,70)||'Content section',weights,background:color(r.background,''),padding:num(r.padding,10,0,40),columns:r.columns.map(col=>{
     if(!Array.isArray(col))throw Error('Invalid column.');
     return col.map(b=>{if(++count>100||!b||!blockTypes.includes(b.type))throw Error('Invalid block or more than 100 blocks.');
       return {type:b.type,text:str(b.text),url:str(b.url,2000),image:str(b.image,2000),alt:str(b.alt,250),align:align(b.align),size:num(b.size,16,10,60),padding:num(b.padding,14,0,60),color:color(b.color,''),background:color(b.background,''),bold:!!b.bold};
     });
   })};
 });
 const result={style:{background:color(style.background,styleDefaults.background),paper:color(style.paper,styleDefaults.paper),text:color(style.text,styleDefaults.text),accent:color(style.accent,styleDefaults.accent),font:['Arial','Georgia','Verdana','Tahoma'].includes(style.font)?style.font:'Arial',width:num(style.width,620,420,720)},rows};
 if(new TextEncoder().encode(JSON.stringify(result)).length>180000)throw Error('Design is too large.');
 return result;
}
const block=(t,text,extra={})=>({...makeBlock(t),text,...extra});
const row=(name,blocks,weights=[1],columns)=>({...makeRow(weights,blocks),name,...(columns?{columns}:{})});
const heading=(s)=>block('heading',s), text=(s)=>block('text',s), button=(s)=>block('button',s), photo=()=>makeBlock('image');
export const templates=[
 {id:'blank',name:'Blank canvas',category:'Layouts',rows:()=>[row('Body',[])]},
 {id:'letter',name:'Simple letter',category:'Layouts',rows:()=>[row('Header',[heading('A note from us')]),row('Message',[text('Share your news with your readers.')])]},
 {id:'hero',name:'Feature story',category:'Layouts',rows:()=>[row('Lead story',[photo(),heading('Something worth sharing'),text('Introduce your story.'),button('Read more')])]},
 {id:'two',name:'Two columns',category:'Layouts',rows:()=>[row('Introduction',[heading('This month')]),row('Featured stories',[],[1,1],[[photo(),heading('First story'),text('Add a description.')],[photo(),heading('Second story'),text('Add a description.')]])]},
 {id:'three',name:'Three columns',category:'Layouts',rows:()=>[row('Introduction',[heading('What’s new')]),row('Highlights',[],[1,1,1],['One','Two','Three'].map(t=>[photo(),heading(t),text('Add details.')]))]},
 {id:'digest',name:'Editorial digest',category:'Layouts',rows:()=>[row('Lead',[heading('The monthly edition'),text('A collection of updates.')]),row('Story',[],[1,2],[[photo()],[heading('In focus'),text('Share the full story.'),button('Read more')]])]},
 {id:'welcome',name:'Welcome email',category:'Marketing',rows:()=>[row('Welcome',[heading('Welcome aboard'),text('We’re glad you’re here. Tell readers what to expect.'),button('Get started')])]},
 {id:'promo',name:'Special offer',category:'Marketing',rows:()=>[row('Offer',[heading('Something special'),photo(),text('Describe your promotion and its terms.'),button('Explore the offer')])]},
 {id:'event',name:'Event invitation',category:'Marketing',rows:()=>[row('Invitation',[heading('You’re invited'),photo(),text('Date, time and location'),button('RSVP')])]},
 {id:'travel',name:'Destination spotlight',category:'Travel',rows:()=>[row('Destination',[photo(),heading('Your next escape'),text('Introduce a destination, travel tips and what to discover.'),button('Plan your trip')]),row('Travel tips',[heading('Before you go'),text('Share useful advice.')])]},
 {id:'dispatch',name:'The Ronn Voyage Dispatch',category:'Travel',brand:'ronn-voyage',style:{background:'#F0F4F7',text:'#0A1E3F',accent:'#087987',font:'Verdana',width:640},rows:()=>{
  const site='https://www.ronnvoyage.com',img=site+'/images/email/',line=(name,said)=>[block('heading',name,{size:19,padding:8}),block('text',said,{size:15,padding:8})];
  const label=s=>block('text',s,{size:14,bold:true,color:'#087987',padding:8}),title=s=>block('heading',s,{size:28,padding:8}),say=s=>block('text',s,{padding:8});
  return [
   {...row('Logo',[block('logo','Ronn Voyage',{image:img+'ronn-voyage-logo.png',alt:'Ronn Voyage',url:site+'/',padding:6})])},
   {...row('Main photo',[block('image','',{image:img+'cruise-deck-sunset.jpg',alt:'A cruise ship deck at sunset over open water',padding:0})]),padding:0},
   {...row('Welcome',[block('heading','Which ship fits your crew?',{size:36,padding:8}),say('Hi, I’m Ronnel. Welcome to the first Ronn Voyage Dispatch.\n\nOnce a month I’ll send you one trip worth considering, Disney dates to know, one place I’ve been, and one tip you can use on your next trip. This month, we’re starting at sea.')]),padding:24},
   {...row('The trip',[label('The trip'),title('Four cruise lines, four different trips'),say('The right cruise isn’t always the newest ship or the lowest fare. It’s the one that fits how you like to travel.')]),background:'#F6E7BA',padding:24},
   {...row('Cruise lines',[],[1,1],[[block('image','',{image:img+'cruise-pool-deck.jpg',alt:'Guests around the pool on a sunny cruise ship deck',padding:8}),...line('Royal Caribbean','Big ships with plenty to do. Good for families and groups with different ages and interests.'),block('image','',{image:img+'dinner-sea-sunset.jpg',alt:'A dinner table looking out at the sun setting over the sea',padding:8}),...line('Norwegian','Flexible dining and an easygoing schedule. Good if you don’t like fixed plans.')],[block('image','',{image:img+'friends-ocean-toast.jpg',alt:'Two friends toasting in front of an ocean sunset',padding:8}),...line('Virgin Voyages','Adults only. Good for couples, friends, and solo travelers who want a grown-up atmosphere.'),block('image','',{image:img+'disney-ship-slides.jpg',alt:'Yellow and red water slides on a Disney cruise ship',padding:8}),...line('Disney Cruise Line','Storytelling, characters, and rotational dining. Good for families and Disney fans of any age.')]]),background:'#F6E7BA',padding:24},
   {...row('Cruise button',[block('button','Find my cruise',{url:site+'/plan/?type=cruise',align:'left',padding:8})]),background:'#F6E7BA',padding:24},
   {...row('Disney dates',[label('Disney dates'),title('Four after-hours parties at Disneyland'),block('image','',{image:img+'galaxys-edge-night.jpg',alt:'The Millennium Falcon at Star Wars: Galaxy’s Edge, lit up at night',padding:8}),say('Disneyland has set its 2027 After Dark nights. The park stays open late for a themed party, and each one needs its own ticket.\n\nSweethearts’ Nite: 10 nights, January 24 to February 16\nDisneylandia Nite: April 11, 13, and 15. It’s new, and it celebrates Hispanic and Latin cultures.\nStar Wars Nite: April 27 and 29, May 4 and 6\nPride Nite: June 17\n\nIf one of these is your reason to go, choose the party first and build the trip around it.'),block('button','Plan a Disneyland trip',{url:site+'/plan/?type=disney',align:'left',padding:8})]),padding:24},
   {...row('From my travels',[label('From my travels'),title('Pike Place Market, Seattle'),block('image','',{image:img+'pike-place-sign.jpg',alt:'The red Public Market Center sign and clock at Pike Place Market in Seattle',padding:8}),say('I took this one on my trip to Seattle in 2023. The city is also a departure port for Alaska cruises, so if Alaska is on your list, consider arriving a day or two early. You get time in the city, and a delayed flight is less likely to cost you the ship.'),block('button','See more of my photos',{url:site+'/inspiration/',align:'left',padding:8})]),background:'#F0F4F7',padding:24},
   {...row('Before You Book (monthly tip)',[label('Before You Book: your monthly tip'),title('Ask for the total, not just the fare'),block('image','',{image:img+'travel-planner-maps.jpg',alt:'A travel planner, passport, and maps laid out on a world map',padding:8}),say('Before you compare two cruises, ask three questions:\n\n1. Are drinks, Wi-Fi, and specialty dining included?\n2. Are gratuities already in the price?\n3. What will the shore time I want cost?\n\nAdd it all up, then compare. The lower fare isn’t always the lower total.')]),padding:24},
   {...row('Plan with me',[title('Where do you want to go in 2027?'),block('image','',{image:img+'harbor-couple.jpg',alt:'Two people embracing by the water with sailboats and mountains behind them',padding:8}),say('You don’t need every answer before we begin. Tell me what you know, and we’ll work out the rest together. Families, couples, solo travelers, friend groups, and LGBTQ+ travelers are all welcome here.\n\nSending a request doesn’t confirm a booking or create a payment obligation.'),block('button','Start my travel request',{url:site+'/plan/',align:'left',padding:8}),say('Ronnel')]),background:'#F6E7BA',padding:24},
   {...row('Instagram and disclosure',[block('social','Follow @ronnvoyagetravel',{url:'https://instagram.com/ronnvoyagetravel',padding:8}),block('text','Questions? Email travel@ronnvoyage.com.\nRonnel Jones is an independent travel advisor affiliated with Main Street Travel.\nAs to Disney properties and artwork: ©Disney.',{size:13,align:'center',padding:8})]),padding:16}
  ]}},
 {id:'studio',name:'Photography showcase',category:'Photography',rows:()=>[row('Portfolio',[photo(),heading('Behind the lens'),text('Introduce a recent session.')]),row('Gallery',[],[1,1],[[photo()],[photo()]]),row('Booking',[button('Book a session')])]},
 {id:'author',name:'Author update',category:'Publishing',rows:()=>[row('From the writing desk',[heading('From the writing desk'),text('Share news with your readers.')]),row('Book spotlight',[],[1,2],[[photo()],[heading('On the bookshelf'),text('Introduce your book.'),button('Discover more')]])]},
 {id:'company',name:'Company news',category:'Marketing',rows:()=>[row('News',[heading('Company news'),text('Share the latest developments.')]),row('Updates',[heading('Around our brands'),text('Add portfolio updates.')])]}
];
export function templateDesign(t,brand){return normalizeDesign({style:{...styleDefaults,accent:brand?.color||styleDefaults.accent,...t.style},rows:t.rows()})}
export function legacyDesign(c,brand){
 if(c.design)return normalizeDesign(c.design);
 const b=[];if(c.title)b.push(heading(c.title));if(c.image)b.push({...photo(),image:c.image,alt:c.alt});if(c.body)b.push(text(c.body));if(c.cta)b.push({...button(c.cta),url:c.url});
 return normalizeDesign({style:{...styleDefaults,accent:brand.color},rows:[row('Body',b)]})
}
const lines=s=>esc(s).replace(/\n/g,'<br>');
export function renderBlock(b,s,preview=false,room=0){
 const fg=b.color||s.text, bg=b.background, align=b.align, style='text-align:'+align+';padding:'+b.padding+'px;'+(bg?'background:'+bg+';':'')+'color:'+fg+';font-family:'+s.font+',sans-serif;font-size:'+b.size+'px;line-height:1.5;font-weight:'+(b.bold?'bold':'normal')+';overflow-wrap:anywhere;';
 const href=https(b.url), image=https(b.image);let content='';
 if(b.type==='heading')content='<h2 style="font-size:'+b.size+'px;line-height:1.15;margin:0;color:'+fg+';font-weight:'+(b.bold?'bold':'normal')+'">'+lines(b.text)+'</h2>';
 if(b.type==='text')content='<p style="margin:0">'+lines(b.text)+'</p>';
 if(b.type==='image'||b.type==='logo'){content=image?'<img src="'+esc(image)+'" alt="'+esc(b.alt)+'"'+(b.type==='image'&&room>2*b.padding?' width="'+Math.round(room-2*b.padding)+'"':'')+' style="width:auto;max-width:100%;height:auto;display:inline-block;'+(b.type==='logo'?'max-height:100px;':'')+'">':(preview?'<div style="background:#e5eae3;color:#607265;padding:25px 8px;font-size:13px;text-align:center">'+(b.type==='logo'?'Add logo URL':'Add image URL')+'</div>':'');if(href&&image)content='<a href="'+esc(href)+'">'+content+'</a>'}
 if(b.type==='button'||b.type==='video'||b.type==='social'){const label=lines(b.text);content=href?'<a href="'+esc(href)+'" style="display:inline-block;background:'+s.accent+';color:#ffffff;padding:12px 20px;border-radius:5px;text-decoration:none;font-weight:bold">'+label+'</a>':(preview?'<span style="display:inline-block;background:'+s.accent+';color:white;padding:12px 20px;border-radius:5px">'+label+'</span>':'')}
 if(b.type==='divider')content='<div style="border-top:1px solid '+(b.color||'#C8DBC0')+';height:1px"></div>';
 if(b.type==='spacer')content='<div style="height:'+b.size+'px;font-size:1px">&nbsp;</div>';
 return '<div style="'+style+'">'+content+'</div>';
}
export function renderDesign(brand,raw,preview=false){
 const d=normalizeDesign(raw),s=d.style;
 const sections=d.rows.map(r=>'<tr><td style="padding:'+r.padding+'px;'+(r.background?'background:'+r.background:'')+'"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr>'+r.columns.map((col,i)=>'<td class="jcm-column" width="'+100*r.weights[i]/r.weights.reduce((a,b)=>a+b,0)+'%" valign="top" style="vertical-align:top;word-break:break-word">'+col.map(b=>renderBlock(b,s,preview,(s.width-2*r.padding)*r.weights[i]/r.weights.reduce((a,b)=>a+b,0))).join('')+'</td>').join('')+'</tr></table></td></tr>').join('');
 return '<!doctype html><html><head><meta name="viewport" content="width=device-width, initial-scale=1"><style>@media only screen and (max-width:480px){.jcm-column{display:block!important;width:100%!important;}}</style></head><body style="margin:0;background:'+s.background+';font-family:'+s.font+',sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0"><tr><td align="center" style="padding:16px 8px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:'+s.width+'px;background:'+s.paper+'">'+sections+'<tr><td style="padding:22px;text-align:center;font-size:12px;line-height:1.5;color:#45554d;background:#edf1ee">'+esc(brand.name)+'<br>'+esc(brand.address||'Mailing address required before sending')+'<br><br><a href="'+(preview?'#':'{{{RESEND_UNSUBSCRIBE_URL}}}')+'" style="color:#45554d">Unsubscribe</a></td></tr></table></td></tr></table></body></html>';
}
export function validateDesign(d){
 d=normalizeDesign(d);let content=false;
 for(const b of d.rows.flatMap(r=>r.columns.flat())){
  if(['heading','text'].includes(b.type)&&b.text.trim())content=true;
  if(['image','logo'].includes(b.type)&&(!https(b.image)||!b.alt.trim()))throw Error('Every image or logo requires a public HTTPS image URL and alternative text.');
  if(['button','video','social'].includes(b.type)&&(!https(b.url)||!b.text.trim()))throw Error('Every button, video or social block requires text and an HTTPS link.');
  if(b.url&&!https(b.url))throw Error('Links must use HTTPS.');
 }
 if(!content)throw Error('Add at least one heading or paragraph before sending.');
}
