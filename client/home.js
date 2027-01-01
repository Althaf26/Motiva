
const routes={home:['Beranda','grid'],garage:['Garasi','garage'],service:['Servis','wrench'],trips:['Perjalanan','route'],shops:['Bengkel','store']};
const loc=()=>location.hash.slice(1);
const getRoute=()=>[...Object.keys(routes),'parts','portal'].includes(loc())?loc():'home';
let page=getRoute(), filter='all',period=7,zone='',serviceYear='all',viewMap=false,officialOnly=false,radius=10;
const dlg=$('#dialog');
const btn=(label,click,ic='',type='')=>`<button type="button" class="btn ${type}" onclick="${click}">${ic?icon(ic,18):''}${label}</button>`;
const ib=(name,label,click,cls='')=>`<button type="button" class="iconbtn ${cls}" aria-label="${label}" title="${label}" onclick="${click}">${icon(name,21)}</button>`;
const link=(label,click,chev=false)=>`<button class="link" type="button" onclick="${click}">${label}${chev?icon('chevron',15):''}</button>`;
const option=(key,label,def)=>`<option value="${esc(key)}" ${key==def?'selected':''}>${esc(label)}</option>`;
const opts=(obj,def)=>Object.entries(obj).map(([k,l])=>option(k,l,def)).join('');
const field=(label,name,value='',extra='')=>`<label class="field">${label}<input name="${name}" value="${esc(value)}" ${extra}></label>`;
const stripes='<span class="stripes"><i></i><i></i><i></i></span>';
const dot='<i class="dot"></i>', end=`<span class="end">${icon('chevron',18)}</span>`;
const tile=(ic,cls='')=>`<span class="tile ${cls}">${icon(ic,23)}</span>`;
const empty=txt=>`<div class="empty">${txt}</div>`;
const submit=(txt,ic='check')=>`<button type="submit" class="btn">${icon(ic,18)}${txt}</button>`;
function modal(title,body,wide=false){
 releaseDevices();dlg.innerHTML=`<div class="modalhead between"><h2 id="dtitle">${esc(title)}</h2>${ib('close','Tutup','closeModal()')}</div><div class="modalbody">${body}</div>`;
 dlg.className=wide?'wide':'';if(!dlg.open)dlg.showModal();dlg.scrollTop=0;dlg.querySelector('.modalhead button').focus({preventScroll:true});
}
function closeModal(){releaseDevices();if(dlg.open)dlg.close();dlg.innerHTML=''}
dlg.addEventListener('click',e=>{if(e.target===dlg){let b=dlg.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeModal()}});
dlg.addEventListener('cancel',e=>{e.preventDefault();closeModal()});
let toastTimer;
function toast(s){const box=$('#toast');clearTimeout(toastTimer);box.textContent=s;box.className='show';toastTimer=setTimeout(()=>box.className='',3400)}
function ask(text,description,fn,label='Hapus'){
 modal(text,`<div class="stack"><p class="muted">${esc(description)}</p><div class="row">${btn('Batal','closeModal()','','secondary grow')}<button class="btn danger grow" id="confirm">${label}</button></div></div>`);
 $('#confirm').onclick=submitOnce(fn);
}
function go(r){
 closeModal();if(page===r){filter='all';zone='';render();window.scrollTo(0,0)}
 if(loc()!==r)location.hash=r;
}
window.onhashchange=()=>{closeModal();page=getRoute();filter=page==='parts'&&filter==='unknown'?'unknown':'all';zone='';serviceYear='all';render();openReminderLink();window.scrollTo(0,0)};
function statusLabel(c){
 return ({due:'Jatuh tempo',overdue:'Terlewat',soon:'Mendekati jadwal'})[c.maintenance?.status]||states[c.status];
}
function notices(){
 return db.vehicles.flatMap(v=>{
   const entries=v.id===db.active?ranked(v).filter(c=>['red','yellow'].includes(c.status)):v.attention.map(componentView);
   return entries.map(c=>({v,c}));
 });
}
function noticeKey(){
 return notices().map(({v,c})=>[v.id,c.id,c.maintenance?.status||c.status,c.maintenance?.targetKm,c.maintenance?.calendarDueDate].join('/')).join(',');
}
function header(){
 const key=noticeKey(),n=key&&db.seen!==key;
 return `<div class="container brandbar"><button class="brand" onclick="go('home')" aria-label="Motiva, kembali ke beranda">${logo}</button>
 <nav class="nav" aria-label="Navigasi utama">${Object.entries(routes).map(([k,[label,ic]])=>{let on=(page==='parts'?'home':page==='portal'?'shops':page)===k;return `<button class="navitem ${on?'on':''}" ${on?'aria-current="page"':''} onclick="go('${k}')">${icon(ic,19)}${label}</button>`}).join('')}</nav>
 <div class="row utilities">${ib('qr','Pindai QR bengkel','scan()')}<button class="iconbtn" title="Notifikasi" aria-label="Notifikasi${n?', ada pengingat baru':''}" onclick="alerts()">${icon('bell',21)}${n?'<i class="alert"></i>':''}</button><span class="vbar"></span><button class="row profile" aria-label="Profil dan pengaturan" onclick="profile()">${userAvatar()}${icon('down',16)}</button></div></div>`;
}
function render(){
 if(!db.user){loginScreen();return}
 disposeMap();
 $('header').innerHTML=header();
 const pages={home:homePage,garage:garagePage,parts:partsPage,service:servicePage,trips:tripsPage,shops:shopPage,portal:portalPage};
 const switcher=vehicle()&&['parts','service','trips','shops'].includes(page)?`<button class="row switcher" onclick="pickVehicle()">${icon('garage',17)}<span>${esc(vehicle()?.name||"Garasi Saya")}</span>${icon('down',17)}</button>`:'';
 const historyKey={service:'records',trips:'trips'}[page];
 if(vehicle()?.pendingHistory?.has(historyKey)){
   $('main').innerHTML='<p role="status">Memuat riwayat…</p>';
   showHistory(vehicle(),historyKey,render);
   return;
 }
 const needVehicle=!vehicle()&&!['shops','portal'].includes(page)&&!(page==='garage'&&db.vehicles.length);
 $('main').innerHTML=switcher+(needVehicle?(db.vehicles.length?'<div class="stack">'+empty('Pilih motor yang akan digunakan.')+btn('Buka Garasi',"go('garage')")+'</div>':emptyGarage()):pages[page]());
 $('footer').innerHTML=`<div class="between wrap"><span>Motiva &nbsp;·&nbsp; ${esc(db.user.name)}</span>${isPartner()?link(page==='portal'?'Kembali ke beranda':'Portal bengkel',page==='portal'?"go('home')":"go('portal')"):link('Profil dan pengaturan','profile()')}</div>`;
 document.title='Motiva — '+(routes[page]?.[0]||(page==='parts'?'Komponen':'Portal Bengkel'));
 if(page==='portal'&&isPartner())loadMerchant();
 if(page==='shops'&&viewMap)drawMap();
 if(page==='service'&&vehicle()&&isPro())loadCost();
}
function emptyGarage(){
 return `<section class="hero"><div class="heroLeft stack">
 <div class="eyebrow">${stripes}Garasi Saya</div><h1>Tambahkan motor pertama</h1>
 <p class="muted">Pilih tipe motor dan isi odometer saat ini untuk mulai memantau jadwal perawatan.</p>
 <div class="row wrap">${btn('Tambah motor','vehicleForm()','plus')}${isPartner()?btn('Portal bengkel',"go('portal')",'store','secondary'):''}</div></div>
 <div class="stage"><div class="motor"><img src="${images.nmax}" alt="Ilustrasi skuter"></div></div></section>`
}
function pickVehicle(){
 modal('Pilih motor',`<div class="stack"><div>${db.vehicles.map(v=>`<button class="listrow" onclick="selectVehicle('${v.id}')"><img class="thumb" src="${images[v.pic]}" alt=""><span class="grow"><b>${esc(v.name)}</b><div class="meta">${esc(v.plate)||presets[v.type]} · ${odoLabel(v.odo)}</div></span>${v.id===db.active?'<span class="accent">'+icon('check')+'</span>':end}</button>`).join('')}</div>${btn('Tambah motor','vehicleForm()','plus','secondary')}</div>`)
}
let switchQueue=Promise.resolve();
function selectVehicle(id){
 const owner=db.user?.id;
 switchQueue=switchQueue.then(async()=>{
   if(owner && owner===db.user?.id)await switchVehicle(id);
 });
 return switchQueue;
}
async function switchVehicle(id){
 const target=page==='garage'?'home':'';
 try{
   if(id!==db.active)await api(vehiclePath('',id),'PATCH',{isPrimary:true});
   serviceYear='all';await finish('Motor aktif dipilih',target);
 }catch(e){explain(e)}
}
function userAvatar(){
 const initials=db.user.name.split(/\s+/).slice(0,2).map(n=>n[0]).join('').toUpperCase();
 return `<span class="avatar center" aria-hidden="true">${esc(initials)}</span>`
}
function profile(){
 const rows=[['garage','Kelola garasi',"go('garage')"],['bell','Pengaturan notifikasi','prefs()']];
 if(vehicle())rows.push(['gauge','Estimasi harian','estimator()']);
 if(isPartner())rows.push(['store','Portal bengkel',"go('portal')"]);
 rows.push(['history','Muat ulang data','closeModal();reloadData()'],['close','Keluar dari akun','logout()']);
 modal('Profil',`<div class="stack"><div class="row">${userAvatar()}<div class="grow"><b>${esc(db.user.name)}</b><div class="meta">${esc(db.user.email||db.user.phoneWa)} · ${db.vehicles.length} motor</div></div><span class="badge">${isPro()?'Pro':'Gratis'}</span></div>
 <div>${rows.map(([ic,l,c])=>`<button class="listrow" onclick="${c}">${icon(ic)}<span class="grow">${l}</span>${end}</button>`).join('')}</div></div>`);
}
function alerts(){
 const list=notices();
 db.seen=noticeKey();$('header').innerHTML=header();
 modal('Notifikasi',`<div class="stack">${link('Pengaturan','prefs()')}
 ${list.map(({v,c})=>`<button class="listrow" onclick="openReminder('${v.id}','${c.id}')">
 <span class="grow"><b>${esc(v.name)} · ${esc(c.name)}</b><span class="meta"> · ${statusLabel(c)} · ${dueText(c)}</span></span>${end}</button>`).join('')||empty('Belum ada pengingat perawatan.')}</div>`);
}
async function openReminder(vehicleId,componentId){
 if(db.active!==vehicleId)await selectVehicle(vehicleId);
 if(db.active!==vehicleId)return;
 if(part(componentId)?.active)detail(componentId);
 else toast('Komponen sudah tidak tersedia.');
}
function openReminderLink(){
 const match=/^reminder\/([a-f0-9-]{36})\/([a-f0-9-]{36})$/i.exec(loc());
 if(!match||!db.user)return;
 const [,vehicleId,componentId]=match;
 history.replaceState(null,'','#home');
 const v=db.vehicles.find(row=>row.id===vehicleId);
 if(!v){toast('Motor sudah tidak tersedia.');return}
 if(v.id===db.active)openReminder(v.id,componentId);
 else modal('Pengingat perawatan',btn('Buka '+esc(v.name),`openReminder('${v.id}','${componentId}')`));
}
function toggle(name,label,on){return `<label class="between switch"><span>${label}</span><input type="checkbox" name="${name}" ${on?'checked':''}></label>`}
function zonesFor(v){return {...zones,...(v.type==='electric'?{engine:'Motor listrik',fuel:'Baterai traksi'}:{})}}
function motor(v,expanded=false){
 const parts=ranked(v),pos=v.pic==='nmax'?[[37,74],[27,46],[72,36],[84,78],[16,73],[55,57]]:[[49,66],[66,54],[36,42],[84,73],[26,73],[54,28]];
 return `<div class="motor"><img src="${images[v.pic]}" draggable="false" alt="${v.pic==='neutral'?'Foto belum terverifikasi':v.pic==='nmax'?'Ilustrasi skuter':'Ilustrasi motor sport'}">

 ${Object.entries(zonesFor(v)).map(([k,label],i)=>{const c=parts.find(c=>c.z===k);let text=c?statusLabel(c):'Kosong';
 return `<button class="hot ${c?.status||'neutral'}" aria-label="${esc(label)}, ${text}" onclick="openZone('${k}')" style="--x:${pos[i][0]}%;--y:${pos[i][1]}%"><svg viewBox="0 0 42 42" aria-hidden="true" class="indicatorSVG" data-zone="${k}"><g class="pulse" fill="currentColor"><circle cx="21" cy="21" r="17" opacity=".14"/><circle cx="21" cy="21" r="13" fill-opacity=".25" stroke="currentColor" stroke-width="1.25"/></g><circle cx="21" cy="21" r="6.5" fill="currentColor" stroke="#fff8" stroke-width="1"/></svg><span>${label}<b>${c?percent(c.eff):'—'}</b></span></button>`}).join('')}</div>`;
}
function openZone(k){
 const group=ranked().filter(c=>c.z===k);
 modal(zonesFor(vehicle())[k],`<div class="stack"><div class="meta">${esc(vehicle()?.name||"Garasi Saya")} · ${group.length} komponen aktif</div><div>${group.map(c=>partRow(c,true)).join('')||empty('Belum ada komponen aktif di zona ini.')}</div>${btn('Lihat semua zona','expandMotor()','expand','secondary')}</div>`)
}
function expandMotor(){
 const v=vehicle();
 modal('Zona komponen',`<div class="stack"><div class="bigmotor">${motor(v,true)}</div><div class="zonegrid">${Object.entries(zonesFor(v)).map(([k,l])=>{const c=ranked().find(c=>c.z===k);return `<button class="between soft" onclick="openZone('${k}')"><span>${l}</span><b class="${c?.status||'muted'}">${c?percent(c.eff):'—'}</b></button>`}).join('')}</div><div class="meta">Warna titik mengikuti komponen dengan sisa interval paling rendah di setiap zona.</div></div>`,true)
}
function homePage(){
 const v=vehicle(),last=v.logs[0],reading=v.reading;
 const updated=reading?localDay(reading.loggedAt):last?.date;
 const clock=reading?new Date(reading.loggedAt).toLocaleTimeString('id-ID',{timeZone:'Asia/Jakarta',hour:'2-digit',minute:'2-digit'}):'';
 const source={manual:'Manual',restore:'Pulihkan motor',ocr:'Foto odometer',trip:'Perjalanan',service:'Servis',workshop:'Bengkel',auto_estimate:'Estimasi'}[reading?.source||last?.source];
 const stamp=updated?(updated===today()?'hari ini':fmtDate(updated))+(clock?', '+clock:''):'Waktu belum diketahui';
 return `<section class="hero">
 <div class="heroLeft"><div class="motorIdentity"><div class="eyebrow">${stripes}Motor Aktif</div>
 <h1><button class="model" onclick="pickVehicle()" title="Ganti motor aktif"><span>${esc(v.name)}</span>${icon('down',25)}</button></h1>
 <div class="row vehicleMeta">${v.plate?`<span class="plate">${esc(v.plate)}</span>`:''}${v.year}${dot}${presets[v.type]}</div></div>
 <div class="odo"><div class="row odoLabel">${icon('gauge',18)} Odometer ${dot}<button class="meta" onclick="odoHistory()">${v.estimated && source!=='Estimasi'?'Estimasi · ':''}${source||'Diperbarui'} · ${stamp}</button></div><div class="reading">${v.odo==null?'Belum diketahui':num(v.odo)+' <span>km</span>'}</div></div>
 <div class="row heroActions">${btn(v.odo==null?'Catat pembacaan pertama':'Perbarui Odometer','odoForm()','edit')}${btn('Catat Servis','serviceForm()','plus','secondary')}</div></div>
 <div class="stage">${motor(v)}</div>
 ${ib('expand','Perbesar tampilan motor','expandMotor()','expand')}
 <button class="row zonekey" onclick="expandMotor()">${icon('info',15)} 6 zona interaktif</button></section>
 ${v.summary?maintenanceHome(v):`<div class="split">${partsCard(false)}<div class="stack">${chart()}${latestService()}</div></div>`}`;
}
function maintenanceHome(v){
 const {attentionIds,unknownIds,upcomingIds}=v.summary;
 const components=new Map(v.components.map(c=>[c.id,c]));
 const rows=ids=>ids.map(id=>partRow(components.get(id))).join('');
 const activity=(v.activities||[]).map(item=>{
   let label='Odometer diperbarui',value=item.odometer==null?'':num(item.odometer)+' km',open='odoHistory()';
   if(item.type==='trip'){
     label=item.title||'Perjalanan';value=num(item.distanceKm)+' km';open="go('trips')";
   }else if(item.type==='service'){
     label=item.item?actions[item.item.action]+' '+item.item.componentNameSnapshot:'Servis';open="go('service')";
   }else if(item.source==='auto_estimate')label='Estimasi odometer';
   return `<button class="listrow" onclick="${open}"><span class="grow"><b>${esc(label)}</b><span class="meta"> · ${value}</span></span>${fmtDate(item.date)}</button>`;
 }).join('');
 return `<div class="split"><div class="stack">
 <section class="card"><div class="cardhead"><h2>${attentionIds.length} komponen perlu perhatian</h2></div>
 ${rows(attentionIds)}
 ${unknownIds.length?`<button class="listrow" onclick="filter='unknown';go('parts')">${unknownIds.length} komponen perlu dilengkapi acuan servisnya ${end}</button>`:''}</section>
 <section class="card"><div class="cardhead"><h2>Jadwal berikutnya</h2>${link('Lihat semua',"go('parts')",true)}</div>
 ${rows(upcomingIds.slice(0,4))||empty('Belum ada jadwal berikutnya.')}
 ${v.daily>0?`<p class="meta">Estimasi berdasarkan ${num(v.daily)} km per hari.</p>`:''}</section></div>
 <section class="card"><div class="cardhead"><h2>Aktivitas terakhir</h2></div>${activity||empty('Belum ada aktivitas.')}
 ${v.latestService?link('Servis terakhir · '+fmtDate(v.latestService.date),"go('service')",true):''}</section></div>`;
}
function percent(n){
 if(n==null)return '—';
 if(n>0&&n<1)return '&lt;1%';
 if(n>99&&n<100)return '&gt;99%';
 
 return num(n,1)+'%';
}
function dueText(c){
 const m=c.maintenance;
 if(m){
   const km=m.remainingKm,days=m.remainingDays;
   const bounds=[km!=null?(km<0?'Terlewat '+num(-km)+' km':km===0?'Jatuh tempo sekarang':num(km)+' km lagi'):'',
     days!=null?(days<0?'Terlewat '+(-days)+' hari':days===0?'Jatuh tempo hari ini':days+' hari lagi'):''];
   if(m.evidence==='partial')bounds.push('Acuan sebagian');
   if(m.projectedDate&&m.projectedDate!==m.calendarDueDate)bounds.push('Est. '+fmtDate(m.projectedDate));
   return bounds.filter(Boolean).join(' · ')||'Lengkapi acuan servis';
 }
 if(c.leftKm<0||c.leftDays<0)return 'Terlewat '+[c.leftKm<0?num(-c.leftKm)+' km':'',c.leftDays<0?-c.leftDays+' hari':''].filter(Boolean).join(' · ');
 return `Sisa ${num(c.leftKm)} km · ${c.due<=0?'Jatuh tempo hari ini':num(c.due,0)+' hari lagi'}`;
}
function meter(p,st){if(p==null)return "";return `<div class="meter ${st}"><span class="track"><i style="width:${p}%"></i></span><b>${percent(p)}</b></div>`}
function partRow(c,short=false){
 return `<button class="listrow ${short?'shortrow':'partrow'}" onclick="detail('${c.id}')">${tile(c.ic,c.status)}<div class="grow"><div class="rowname">${esc(c.name)}</div><div class="meta">${dueText(c)}</div></div>${short?`<b class="${c.status}">${percent(c.eff)}</b>`:meter(c.eff,c.status)+`<span class="badge ${c.status}">${statusLabel(c)}</span>`}${end}</button>`;
}
function partsCard(full){
 const list=ranked().filter(c=>!full||!zone||c.z===zone),res=list.filter(c=>filter==='all'||c.status===filter);
 return `<section class="card parts"><div class="cardhead"><h2>${full?'Daftar Komponen':'Kondisi Komponen'}</h2>${full?`<select class="smallSelect" aria-label="Pilih zona" onchange="zone=this.value;filter='all';render()">${opts({'':'Semua zona',...zonesFor(vehicle())},zone)}</select>`:link('Lihat semua',"go('parts')",true)}</div>
 <div class="filters">${Object.entries({all:'Semua',...states}).map(([k,l])=>`<button class="chip ${filter===k?'on':''}" aria-pressed="${filter===k}" onclick="filter='${k}';render()">${k==='all'?'':`<i class="${k}"></i>`}${l} <span class="count">${k==='all'?list.length:list.filter(c=>c.status===k).length}</span></button>`).join('')}</div>
 <div>${(full?res:res.slice(0,5)).map(c=>partRow(c)).join('')||empty('Tidak ada komponen dalam kategori ini.')}</div></section>`;
}
function chart(){
 const v=vehicle(),points=period===7?7:6,step=period/points;
 function segment(i){let end=ago((points-1-i)*step),start=shift(end,1-step);return {end,amount:Math.max(0,+v.logs.filter(l=>l.date>=start&&l.date<=end).reduce((a,l)=>a+l.delta,0).toFixed(1))}}
 const data=Array.from({length:points},(_,i)=>segment(i)),sum=arr=>arr.reduce((a,b)=>a+b.amount,0),total=sum(data),before=sum(data.map((_,i)=>segment(i-points))),diff=before?(total-before)/before*100:0;
 const top=Math.max(4,Math.ceil(Math.max(...data.map(p=>p.amount))/20)*20),xs=100/(points-1),ys=data.map(p=>100-100*p.amount/top);
 let d='M0 '+ys[0];for(let i=1;i<points;i++){let x=i*xs;d+=' C'+(x-xs*.57)+' '+ys[i-1]+' '+(x-xs*.43)+' '+ys[i]+' '+x+' '+ys[i]}
 const range=period===7?'minggu lalu':'30 hari sebelumnya';const comparable=before>0&&v.logs.some(l=>l.date<=ago(period*2-1));
 return `<section class="card chartcard"><div class="cardhead"><h2>Jarak Tempuh</h2><button class="row period" onclick="changePeriod()" title="Ubah periode grafik">${period} hari terakhir ${icon('down',15)}</button></div>
 <div class="row wrap"><div class="statnum">${num(total)} <span>km</span></div>${comparable?`<div class="row trend ${diff>=0?'green':'red'}" title="Dibandingkan ${range}"><span style="transform:scaleY(${diff<0?-1:1})">${icon('trend',16)}</span> ${num(Math.abs(diff))}%</div>`:''}</div>
 <div class="plot"><div class="graph">
 <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#bffc52" stop-opacity=".31"/><stop offset="100%" stop-color="#bffc52" stop-opacity=".01"/></linearGradient></defs>
 ${[0,25,50,75,100].map(y=>`<path d="M0 ${y} H100" stroke="#393e42" stroke-dasharray="3 4" fill="none" vector-effect="non-scaling-stroke"/>`).join('')}
 <path d="${d} V100 H0 Z" fill="url(#fill)"/><path d="${d}" fill="none" stroke="var(--lime)" vector-effect="non-scaling-stroke" stroke-linecap="round" stroke-width="2.7"/></svg>
 ${[0,25,50,75,100].map(y=>`<span class="tick" style="top:${y}%">${num(top*(1-y/100))}</span>`).join('')}
 ${data.map(({end,amount},i)=>`<span class="xval" style="left:${i*xs}%">${period===7?['Min','Sen','Sel','Rab','Kam','Jum','Sab'][new Date(end).getUTCDay()]:fmtDate(end,false)}</span><button class="gpt" style="width:${xs}%;left:${i*xs}%;--ty:${ys[i]}%" aria-label="${fmtDate(end)}, ${num(amount)} km" onclick="pinPoint(this)"><span>${step===1?fmtDate(end,false):fmtDate(shift(end,-4),false)+'–'+fmtDate(end,false)} · ${num(amount)} km</span></button>`).join('')}
 </div></div></section>`;
}
function pinPoint(b){$$('.gpt.pin').filter(x=>x!==b).forEach(x=>x.classList.remove('pin'));b.classList.toggle('pin')}
function latestService(){const r=vehicle().records[0];return `<section class="card latest"><div class="cardhead"><h2>Servis Terakhir</h2>${link('Riwayat',"go('service')",true)}</div>${r?`<button class="listrow" onclick="recordDetail('${r.id}')">${tile('wrench')}<div class="grow"><b>${esc(r.shop)}</b><div class="meta">${fmtDate(r.date)} · ${num(r.odo)} km</div></div>${end}</button><div class="between small"><span class="muted">Total biaya</span><b>${money(r.cost)}</b></div>`:empty('Belum ada servis tercatat.')}</section>`}


function changePeriod(){modal('Periode jarak tempuh',`<div>${[7,30].map(p=>`<button class="listrow" onclick="period=${p};if(vehicle().summary)odoHistory();else{closeModal();render()}">${icon('calendar')}<span class="grow">${p} hari terakhir</span>${period===p?'<span class="accent">'+icon('check')+'</span>':''}</button>`).join('')}</div>`)}
