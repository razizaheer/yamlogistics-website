// made-up data for a layout and navigation check only
(function(){var S=sessionStorage;if(location.search==='?start')S.setItem('staff','1');var g=function(k){return S.getItem(k)||''},R=function(o,s){return Promise.resolve(new Response(JSON.stringify(o),{status:s||200,headers:{'content-type':'application/json'}}))};
var A=[{code:'alpha',name:'Alpha Test Company Private Limited',ships:14,docs:14,hidden:0,logins:''},{code:'beta',name:'Beta Test Company',ships:14,docs:14,hidden:0,logins:''}];
window.fetch=function(u,o){o=o||{};var p=String(u).replace('/api/portal','').split('?')[0],b=o.body&&typeof o.body==='string'?JSON.parse(o.body):{};
if(p==='/exit-view'){S.removeItem('view');return R({ok:true})}
if(p==='/admin/login'){S.setItem('staff','1');return R({ok:true})}
if(p==='/admin/logout'){S.clear();return R({ok:true})}
if(p==='/me'){var a=A.filter(function(x){return x.code===g('view')})[0];return a?R({ok:true,client:{username:'',name:a.name,preview:true,mustChange:false,kycStatus:'not_started'}}):R({ok:false,staff:!!g('staff')},401)}
if(p==='/shipments'){if(!g('view'))return R({ok:false},401);var s=[],d=[];for(var i=0;i<14;i++){s.push({id:'a'+i,date:'2026-11-'+(10+i),dir:i%2?'Import':'Export',mode:i%3?'Air':'Sea',refs:[g('view').toUpperCase()+'/'+i],customs:[{t:'SB',no:'12345'+i,d:'2026-11-10',c:''}],awb:['000-1234567'+i],bl:'',containers:[],from:'Delhi',to:'Test City',pkgs:3,weight:120,goods:'Samples',carrier:'',cleared:'',bill:''});d.push({id:'d'+i,ship:'a'+i,kind:'sb',title:'Shipping bill 12345'+i,date:'2026-11-10',pages:1,size:1000,no:'',total:null,currency:''})}return R({ok:true,shipments:s,documents:d})}
if(!g('staff'))return R({ok:false,error:'forbidden',message:'Wrong or missing admin key.'},403);
if(p==='/admin/accounts')return R({ok:true,accounts:A});if(p==='/admin/clients')return R({ok:true,clients:[]});if(p==='/admin/view'){S.setItem('view',b.account);return R({ok:true})}
return R({ok:false,message:'Not in this test'},404)}})();
