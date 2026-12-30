
// Evaluate the generated client in an isolated DOM. Never load remote resources or launch boot().
const test=require('node:test');
const {JSDOM,VirtualConsole}=require("jsdom");
const assert=require("node:assert/strict");
const html=require('fs').readFileSync('public/motiva.html','utf8').replace('\nboot();','');
function fixture(t){
const issues=[], vcon=new VirtualConsole();vcon.on('jsdomError',e=>issues.push(e.message));
const ui=new JSDOM(html,{runScripts:'dangerously',url:'https://localhost/',virtualConsole:vcon,beforeParse(w) {
 w.HTMLDialogElement.prototype.showModal=function(){this.setAttribute('open','')};
 w.HTMLDialogElement.prototype.close=function(){this.removeAttribute('open')};
 w.HTMLElement.prototype.scrollIntoView=()=>{};
 w.scrollTo=()=>{};
 w.fetch=()=>{issues.push('unexpected network');throw Error('network disallowed')};
}});
const w=ui.window, d=w.document, $=s=>d.querySelector(s), evalUi=s=>w.eval(s),click=s=>{if(!$(s))throw Error('missing '+s);$(s).click()};
t.after(()=>w.close());
return {issues,w,d,$,evalUi,click};
}
const mocked={name:'Uji <b>Rider</b>',email:'fixture@example.test',id:'test-user',role:'rider',subscriptionTier:'free',notificationChannels:['email']};
const vehicle={id:'test-vehicle',nickname:'Yamaha NMAX 155',brand:'Yamaha',model:'NMAX 155',year:2022,transmissionType:'matic_cvt',currentOdometer:12000,dailyAvgKm:20,autoEstimateDays:[1,2,3,4,5],isPrimary:true};
const part={id:'c',customName:'Oli motor',zoneKey:'engine',lastServiceOdo:11000,lastServiceDate:'2026-01-01',kmInterval:2000,dayInterval:90,lifeKmPct:50,lifeTimePct:8,effectiveLifePct:8,healthStatus:'red',remainingKm:1000,remainingDays:7,estimatedDays:7,estimatedDueDate:'2026-03-31'};
const record={id:'test-service',serviceDate:'2026-01-01',odometerAtService:11000,totalCost:100000,items:[{componentNameSnapshot:'Oli motor',vehicleComponentId:'c',action:'replace'}]};
const trip={id:'test-trip',title:'Pulang <i>body</i>',distanceKm:101.25,durationSec:7200,endedAt:'2026-12-01T00:00:00.000Z',wearSnapshotJson:[{name:'Oli motor',pct:2.5}]};
test('Motiva client renders all views and posts Rider changes to the correct vehicle',async t=>{
 const {w,$,evalUi,click,issues}=fixture(t);
 assert.equal(typeof w.L.map,'function');assert.equal(typeof w.jsQR,'function');
 if(issues.length)throw Error(issues.join());
 w.loginScreen();assert.ok($('#otpStart'));
 w.loginScreen('whatsapp');assert.ok($('input[type=tel]'));
 evalUi("db.user="+JSON.stringify(mocked));w.render();assert.ok($('.hero .btn'));
 evalUi("db.vehicles=[vehicleView("+JSON.stringify(vehicle)+")];db.active='test-vehicle';");
 evalUi("vehicle().logs=[{odo:12000,date:'2026-12-01',delta:5,source:'manual'}]");
 evalUi("vehicle().components=[componentView("+JSON.stringify(part)+")]");
 evalUi("vehicle().records=[recordView("+JSON.stringify(record)+")]");
 evalUi("vehicle().trips=[tripView("+JSON.stringify(trip)+")]");
 w.render();assert.equal($('.model span').textContent,'Yamaha NMAX 155');
 assert.ok($('.partrow').textContent.includes('8%'));
 click('.partrow');assert.equal($('#dtitle').textContent,'Oli motor');
 click('#dialog .btn');assert.ok($('input[name=item]').checked);w.closeModal();
 click('.heroActions .btn');assert.ok($('input[name=odo]'));click('.chip.grow');assert.equal($('input[name=odo]').value,'12010.00');w.closeModal();
 click('.hot');assert.equal($('#dtitle').textContent,'Mesin');w.closeModal();
 w.vehicleForm();assert.ok($('input[name=model]'));w.closeModal();w.vehicleForm(vehicle.id);w.closeModal();
 w.estimator();assert.ok($('input[name=day]'));w.closeModal();
 w.prefs();assert.ok($('input[name=email]'));w.closeModal();
 w.profile();assert.ok($('#dialog').textContent.includes('<b>Rider</b>'));w.closeModal();
 w.editPart('c');assert.ok($('input[name=km]'));w.closeModal();w.editPart();w.closeModal();
 for (const page of ['home','garage','parts','service','trips','shops','portal']){
   evalUi("page='"+page+"';render()");
   if($('main').textContent.includes('undefined'))throw Error(page+' rendered undefined');
   assert.ok(!$('main').textContent.includes('NaN'),page);
   assert.ok(!$('main').innerHTML.includes('<i>body</i>'),page);

 }
 w.tripDetail(0);assert.ok($('#tripSketch'));w.closeModal();
 w.recordDetail(record.id);w.closeModal();
 w.tripForm();assert.ok($('#tripForm'));w.closeModal();
 w.scan();assert.ok($('#scanForm'));w.closeModal();

 // Intercept transport inside the isolated DOM. Fail on any accidental request.
 const calls=[];
 let loseNextResponse=false;
 w.fetch=async (url,options)=>{
   calls.push({url,method:options.method,key:options.headers['Idempotency-Key'],body:JSON.parse(options.body),mode:options.mode});
   if(loseNextResponse){loseNextResponse=false;throw Error('offline')}
   return {ok:true,json:async()=>({success:true,data:{id:'new-row'}})};
 };
 evalUi("page='home'; accessToken='fixture'; finish=async()=>{closeModal()}");
 const submit=async(values={})=>{
   const form=$('#dialog form');
   for(const [name,value] of Object.entries(values))form.elements[name].value=value;
   assert.ok(form.checkValidity(),form.textContent);
   await form.onsubmit({preventDefault(){}});
   return calls.at(-1);
 };
 w.vehicleForm();
 const creation=await submit({brand:'Yamaha',model:'NMAX',odo:'1234.5'});
 assert.equal(creation.url,'/api/v1/vehicles');
 assert.equal(creation.body.transmissionType,'matic_cvt');
 assert.equal(creation.body.currentOdometer,1234.5);

 w.odoForm();w.plusOdo(10);
 const reading=await submit();
 assert.equal(reading.url,'/api/v1/vehicles/test-vehicle/odometer');
 assert.deepEqual(reading.body,{odometerValue:12010,expectedOdometer:12000,forceOverride:false,source:'manual'});

 w.editPart();
 const addition=await submit({name:'Oli gardan',interval:'180',km:'5000'});
 assert.equal(addition.url,'/api/v1/vehicles/test-vehicle/components');
 assert.equal(addition.body.dayInterval,180);
 assert.equal(addition.body.lastServiceOdo,undefined);
 assert.equal(addition.body.lastServiceDate,undefined);

 w.serviceForm('c');
 loseNextResponse=true;
 const attempt=await submit({act_c:'clean',cost:'45000'});
 assert.ok($('#dialog .warn').textContent.includes('terputus'));
 const service=await submit(); // The first write may have reached the server.
 assert.equal(service.url,'/api/v1/vehicles/test-vehicle/service-records');
 assert.equal(service.key,attempt.key);
 assert.deepEqual(service.body.items,[{vehicleComponentId:'c',action:'clean'}]);
 assert.equal(service.body.totalCost,45000);

 w.tripForm();
 const ride=await submit({title:'Perjalanan',distance:'12.35',minutes:'20'});
 assert.equal(ride.url,'/api/v1/vehicles/test-vehicle/trips');
 assert.deepEqual(ride.body,{title:'Perjalanan',distanceKm:12.35,durationSec:1200});
 for(const call of calls){
   assert.equal(call.method,'POST');
   assert.equal(call.mode,'same-origin');
   assert.ok(call.key,call.url);
 }
 assert.equal(calls.length,6);
 assert.equal(new Set(calls.map(c=>c.key)).size,5);
 assert.equal(w.localStorage.length,0);
 // Merchant controls require a distinct role.
 evalUi("page='portal';render()");
 assert.ok(!$('main').textContent.includes('Buat sesi QR'));
 evalUi("db.user.role='workshop_admin';merchant.shops=[{id:'s',name:'test'}];merchant.id='s';merchant.customers=[];render()");
 assert.ok($('main').textContent.includes('Buat sesi QR'));
 assert.deepEqual(issues,[]);
});

test('OTP form uses a challenge, handles rejected codes and rotates an expired token once',async t=>{
 const {w,$,evalUi,issues}=fixture(t);
 const calls=[];
 const response=(data,status=200)=>({
   ok:status===200,status,json:async()=>status===200?{success:true,data}:{success:false,error:{message:'Kode ditolak'}}
 });
 w.fetch=async (url,options)=>{
   const body=options.body?JSON.parse(options.body):undefined;
   const token=options.headers.Authorization;
   calls.push({url,body,token});
   if(url==='/api/v1/auth/otp/request')return response({challengeId:'test',expiresIn:120});
   if(url==='/api/v1/auth/otp/verify')return body.code==='012345'?
     response({user:mocked,accessToken:'expired'}):response(null,401);
   if(url==='/api/v1/auth/refresh')return response({user:mocked,accessToken:'fresh'});
   if(token!=='Bearer fresh')return response(null,401);
   if(url==='/api/v1/me')return response(mocked);
   if(url==='/api/v1/vehicles?attention=true')return response([]);
   issues.push('unexpected '+url);
   return response(null,404);
 };
 w.loginScreen();
 $('input[name=destination]').value=mocked.email;
 await $('#otpStart').onsubmit({preventDefault(){}});
 assert.deepEqual(calls[0].body,{channel:'email',destination:mocked.email});
 const form=$('#otpEntry');
 form.elements.code.value='999999';
 await form.onsubmit({preventDefault(){}});
 assert.equal($('#otpEntry .warn').textContent,'Kode ditolak');
 assert.equal(calls.length,2);
 form.elements.code.value='012345';
 await form.onsubmit({preventDefault(){}});
 assert.deepEqual(calls[2].body,{challengeId:'test',code:'012345'});
 const rotations=calls.filter(c=>c.url.endsWith('/refresh'));
 assert.equal(rotations.length,1);
 assert.equal(rotations[0].token,undefined);
 assert.equal(calls.filter(c=>c.token==='Bearer fresh').length,2);
 assert.deepEqual(Object.keys(w.localStorage),['motiva.session.change']);
 assert.match(w.localStorage.getItem('motiva.session.change'),/^login:[0-9a-f-]{36}$/);
 assert.equal(w.sessionStorage.length,0);
 assert.ok($('.hero .btn'));
 w.clearAccount();
 assert.equal(evalUi('accessToken'),'');
 assert.equal(evalUi('db.user'),null);
 assert.ok($('#otpStart'));
 assert.deepEqual(issues,[]);
});

test('Beranda uses confirmed evidence, defers history and discards a late vehicle response',async t=>{
 const {w,$,evalUi,issues}=fixture(t);
 const second={...vehicle,id:'second',nickname:'Motor kedua'};
 const unknown={...part,maintenance:{status:'unknown',evidence:'unknown',remainingKm:null,remainingDays:null,effectiveLifePct:null,targetKm:null,calendarDueDate:null}};
 const info=v=>({vehicle:v,components:[unknown],maintenanceSummary:{attentionIds:[],unknownIds:['c'],upcomingIds:[]},
   odometer:null,activities:[],lastService:null});
 const response=data=>({ok:true,json:async()=>({success:true,data})});
 let current=vehicle;
 let release;
 const urls=[];
 w.fetch=async url=>{
   urls.push(url);
   if(url.endsWith('/me'))return response(mocked);
   if(url.endsWith('/vehicles?attention=true'))return response([current]);
   if(url.endsWith('/test-vehicle/dashboard'))return new Promise(resolve=>{release=()=>resolve(response(info(vehicle)))});
   if(url.endsWith('/second/dashboard'))return response(info(second));
   if(url.endsWith('/second/trips'))return response([trip]);
   throw Error('unexpected request '+url);
 };
 evalUi("accessToken='test'");
 const first=w.syncData();
 await new Promise(resolve=>setImmediate(resolve));
 current=second;
 await w.syncData();
 release();
 assert.equal(await first,false);
 assert.equal($('.model span').textContent,'Motor kedua');
 assert.match($('main').textContent,/1 komponen perlu dilengkapi/);
 assert.doesNotMatch($('main').textContent,/100%|NaN|undefined/);
 assert.equal(urls.length,6);
 w.detail('c');
 assert.match($('#dialog').textContent,/Belum diketahui/);
 assert.doesNotMatch($('#dialog').textContent,/100%/);
 w.closeModal();
 evalUi("page='trips';render()");
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(urls.at(-1),'/api/v1/vehicles/second/trips');
 assert.ok($('main').textContent.includes(trip.title));
 assert.deepEqual(issues,[]);
});
