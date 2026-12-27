// made-up data for a layout and navigation check only
(function(){var S=sessionStorage;if(location.search==='?start'){S.setItem('staff','1');S.setItem('view','alpha')}var g=function(k){return S.getItem(k)||''},R=function(o,s){return Promise.resolve(new Response(JSON.stringify(o),{status:s||200,headers:{'content-type':'application/json'}}))};
var A=[{code:'alpha',name:'Alpha Test Company Private Limited',ships:14,docs:14,hidden:0,logins:''},{code:'beta',name:'Beta Test Company',ships:14,docs:14,hidden:0,logins:''}];
window.fetch=function(u,o){o=o||{};var p=String(u).replace('/api/portal','').split('?')[0],b=o.body&&typeof o.body==='string'?JSON.parse(o.body):{};
if(p==='/exit-view'){S.removeItem('view');return R({ok:true})}
if(p==='/admin/login'){S.setItem('staff','1');return R({ok:true})}
if(p==='/admin/logout'){S.clear();return R({ok:true})}
if(p==='/me'){var a=A.filter(function(x){return x.code===g('view')})[0];return a?R({ok:true,client:{username:'',name:a.name,preview:true,mustChange:false,kycStatus:'not_started'}}):R({ok:false,staff:!!g('staff')},401)}
if(p==='/shipments'){if(!g('view'))return R({ok:false},401);var s=[{id:'a0',date:'2026-11-10',dir:'Export',mode:'Air',refs:['TEST/1'],customs:[],awb:['000-12345670'],bl:'',containers:[],from:'Delhi',to:'Test City',pkgs:3,weight:120,goods:'Samples',carrier:'',cleared:'',bill:''}],d=[['yam','YAM invoice 0000'],['sb','Shipping bill 0000000'],['be','Bill of entry 0000000'],['awb','Airway bill 000-00000000'],['bl','Bill of lading TEST'],['inv','Commercial invoice TEST/1'],['pl','Packing list TEST/1'],['coo','Certificate of origin TEST/1'],['cepa','CEPA certificate TEST/1'],['tc','Terminal charges receipt'],['acm','ACMES charges receipt'],['do','Delivery order receipt'],['oth','Fumigation certificate']].map(function(x,i){return{id:'d'+i,ship:'a0',kind:x[0],title:x[1],date:'2026-11-10',pages:1,size:90000,no:'',total:null,currency:''}});return R({ok:true,shipments:s,documents:d})}
if(!g('staff'))return R({ok:false,error:'forbidden',message:'Wrong or missing admin key.'},403);
if(p==='/admin/accounts')return R({ok:true,accounts:A});if(p==='/admin/clients')return R({ok:true,clients:[]});if(p==='/admin/view'){S.setItem('view',b.account);return R({ok:true})}
return R({ok:false,message:'Not in this test'},404)}})();
