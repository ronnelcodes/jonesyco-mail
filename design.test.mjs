import test from 'node:test';
import assert from 'node:assert/strict';
import {makeBlock,makeRow,templates,templateDesign,renderDesign,normalizeDesign,legacyDesign,validateDesign} from './public/design.mjs';
import {readFileSync} from 'node:fs';
import {htmlEmail,validateSend} from './netlify/mail.mjs';
const brand={id:'one',name:'Brand & Co',newsletter:'Updates',color:'#174D35',segment:'s',from:'example@example.com',address:'123 Example Lane'};
test('browser and server use identical renderer',()=>assert.equal(readFileSync('public/design.mjs','utf8'),readFileSync('netlify/design.mjs','utf8')));
test('templates produce valid designs and responsive email markup',()=>{
 assert.equal(templates.length,14);
 for(const t of templates){const d=templateDesign(t,brand);assert.deepEqual(normalizeDesign(d),d);const html=renderDesign(brand,d);assert.match(html,/RESEND_UNSUBSCRIBE_URL/);assert.match(html,/Brand &amp; Co/);assert.match(html,/max-width:480px/);assert.match(html,/role="presentation"/)}
});
test('visual design content is escaped and invalid links cannot be rendered or sent',()=>{
 const b={...makeBlock('heading'),text:'<script>alert(1)</script>',color:'red;position:fixed'};
 const btn={...makeBlock('button'),url:'javascript:alert(2)'};
 const d={rows:[makeRow([1,2],[b,btn])],style:{font:'x; color:red'}};
 const html=renderDesign(brand,d);
 assert.doesNotMatch(html,/<script>|javascript:|position:fixed|x; color:red/);
 assert.match(html,/&lt;script&gt;/);
 assert.throws(()=>validateDesign(d),/HTTPS/);
 assert.throws(()=>normalizeDesign({rows:Array(41).fill(makeRow())}),/40 maximum/);
 assert.throws(()=>normalizeDesign({rows:[{columns:Array(5).fill([])}]}),/four columns/);
});
test('legacy drafts migrate, valid visual drafts render in backend and footer stays protected',()=>{
 const d=legacyDesign({title:'Headline',body:'Old message',image:'https://example.com/image.jpg',alt:'Example image',cta:'Visit',url:'https://example.com'},brand);
 assert.equal(d.rows[0].columns[0].length,4);
 assert.doesNotThrow(()=>validateSend(brand,{subject:'Test',design:d}));
 const html=htmlEmail(brand,{subject:'Test',design:d});
 assert.match(html,/Old message/);assert.match(html,/https:\/\/example.com\/image.jpg/);assert.match(html,/RESEND_UNSUBSCRIBE_URL/);
 assert.throws(()=>validateSend(brand,{subject:'Test',design:templateDesign(templates[0],brand)}),/heading or paragraph/);
});

test('the Ronn Voyage Dispatch is ready to send and belongs to one brand',()=>{
 const t=templates.find(t=>t.id==='dispatch');assert.equal(t.brand,'ronn-voyage');
 const design=templateDesign(t,brand);assert.equal(design.style.accent,'#087987');
 assert.doesNotThrow(()=>validateSend(brand,{subject:'Which ship fits your crew?',design}));
});
