// Checks the BIS checker without a browser: node tools/bis/test.js <folder that has node_modules/jsdom>
const {JSDOM,VirtualConsole}=require(require('path').join(process.argv[2]||'.','node_modules/jsdom'));const fs=require('fs');const R=__dirname+'/../../';
const D=JSON.parse(fs.readFileSync(R+'bis-data.json'));let bad=0;const fail=(...a)=>{bad++;console.log('FAIL',...a)};
function open(url,cb){const vc=new VirtualConsole();vc.on('jsdomError',e=>fail('page error',e.message.slice(0,300)));vc.on('error',e=>fail('console',e));
 const html=fs.readFileSync(R+'bis-checker.html','utf8').replace(/<script src=.*?<\/script>/g,'');const w=new JSDOM(html,{runScripts:'outside-only',virtualConsole:vc,url:'https://www.yamlogistics.com'+url}).window;
 w.fetch=f=>Promise.resolve({ok:true,json:()=>Promise.resolve(JSON.parse(fs.readFileSync(R+f.replace(/^\//,'').split('?')[0])))});w.HTMLElement.prototype.scrollIntoView=()=>{};
 for(const f of['bis-rules.js','bis-check.js','bis-page.js'])w.eval(fs.readFileSync(R+f,'utf8'));setTimeout(()=>cb(w),400)}
const T=(w,q)=>(w.document.querySelector(q)?.textContent||'').replace(/\s+/g,' ');
const ask=(w,v,d,t)=>{const $=q=>w.document.querySelector(q);$('#bz-q').value=v;$('#bz-d').value=d||'2026-12-29';$('#bz-t').value=t||'any';$('#bz-f').dispatchEvent(new w.Event('submit',{cancelable:true,bubbles:true}));return T(w,'#bz-out')};
open('/bis-checker',w=>{
 if(process.argv[3]){for(const x of process.argv.slice(3)){const[a,b,c]=x.split('@');console.log('\n##',x,'\n',ask(w,a,b,c).slice(0,1400))}return}
 // every product opens cleanly from its first code
 let n=0;for(const p of D.products){ask(w,p.h[0][0]);const b=[...w.document.querySelectorAll('[data-id]')].find(x=>x.dataset.id===p.id);if(!b){if(w.document.querySelectorAll('[data-id]').length<20)fail('no button',p.id);continue}b.click();n++;const t=T(w,'#bz-out')+T(w,'#bz-sheet');if(/undefined|\[object|NaN|null/.test(t))fail('bad text',p.id,t.match(/.{40}(undefined|\[object|NaN|null).{20}/)?.[0]);if(!w.document.querySelector('#bz-out .ans'))fail('no answer',p.id)}
 // answers that must stay right
 const H=(...a)=>{ask(w,...a);return T(w,'#bz-out .ans h2')||T(w,'#bz-out .topic')};
 for(const[a,re]of[[['39011090'],/^No BIS order in force on this code/],[['robot arm'],/names robots/],[['servo motor'],/one kind of motor/],[['strain wave gearbox'],/names gearboxes/],[['84834000'],/^No BIS order in force/],[['84795000'],/^No BIS order found/],[['90318000'],/It depends/],[['laptop'],/BIS (is )?needed/i],[['force torque sensor'],/names these sensors/],[['zzqq'],/match no listed/]]){const h=H(...a);console.log(a.join(' '),'=>',h.slice(0,160));if(!re.test(h))fail(a,h)}
 for(const c of['84795000','84795090','84834000','84835090','90318000','85011000','85258900'])console.log(c,'=>',H(c).slice(0,140));
 console.log('opened',n,'of',D.products.length,'; failures',bad);
 open('/bis-checker?hsn=84713010&date=2026-12-30&who=aa',w2=>{console.log('link:',w2.document.querySelector('#bz-t').value,w2.document.querySelector('#bz-d').value,T(w2,'#bz-out').slice(0,200));console.log('sheet:',T(w2,'#bz-sheet').slice(0,700))})
});
