
let shops=[],originPoint=null,leafletMap=null,locating=false,searchError='',shopVersion=0;
let merchant={shops:null,id:null,customers:null,session:null,vehicle:null,loading:false,error:''};
const merchantPath=s=>'/workshop/handover/sessions/'+encodeURIComponent(s.token);
const riderPath=s=>'/handover/sessions/'+encodeURIComponent(s.token);
const expired=s=>s && Date.parse(s.expiresAt)<=Date.now();
const ongoing=s=>!!s&&['pending','connected'].includes(s.status)&&!expired(s);
function resetWorkshops(){
  ++shopVersion;disposeMap();shops=[];originPoint=null;searchError='';locating=false;
  merchant={shops:null,id:null,customers:null,session:null,vehicle:null,loading:false,error:''};
}
function shopPage(){
  const controls=isPartner()?btn('Portal bengkel',"go('portal')",'store'):btn('Pindai QR','scan()','qr');
  const location=originPoint?`Dalam radius ${radius} km dari lokasi pilihan`:'Tentukan titik pencarian';
  return `<div class="pagehead"><h1>Bengkel</h1><div class="row">${controls}</div></div>
    <div class="stack"><section class="card"><div class="cardhead"><h2>Bengkel Terdekat</h2>
      ${originPoint?link(viewMap?'Sembunyikan peta':'Lihat peta','viewMap=!viewMap;render()'):''}</div>
    <div class="between wrap"><button class="row muted small" onclick="chooseOrigin()">${icon('pin',17)}${location}</button>
      <div class="row"><button class="chip ${officialOnly?'on':''}" aria-pressed="${officialOnly}" onclick="officialOnly=!officialOnly;nearby()">
      ${icon('shield',16)}Hanya mitra</button>
      <select class="smallSelect" aria-label="Radius pencarian" onchange="radius=+this.value;nearby()">${[2,5,10,20,50].map(r=>option(r,r+' km',radius)).join('')}</select></div>
    </div>
    ${viewMap&&originPoint?'<div class="shopMap" id="workshopMap" style="margin-top:18px" aria-label="Peta hasil pencarian bengkel"></div>':''}
    <div style="margin-top:14px">${locating?empty('Mencari bengkel…'):searchError?empty(esc(searchError)):!originPoint?
      `<div class="stack tint"><p>Gunakan lokasi saat ini atau masukkan koordinat titik pencarian. Peta OpenStreetMap dimuat hanya jika Anda memilih “Lihat peta”.</p>
      <div class="row wrap">${btn('Gunakan lokasi saya','deviceOrigin()','pin')}${btn('Masukkan koordinat','chooseOrigin()','','secondary')}</div></div>`:
      shops.map((s,i)=>`<button class="listrow workshop" onclick="shopDetail(${i})">${tile('store')}
      <div class="grow"><div class="row rowname">${esc(s.name)}${s.isOfficialPartner?'<span class="badge">Mitra</span>':''}</div>
      <div class="meta">${esc(s.address)}</div><div class="meta">${esc(s.servicesOffered.join(', '))}</div></div>
      <div><b>${num(s.distanceKm,1)} km</b><div class="meta">${icon('star',15)} ${s.reviewCount?num(s.ratingAvg,1):'—'}</div></div>${end}</button>`).join('')||empty('Belum ada bengkel dalam radius ini. Coba perluas pencarian.')}</div>
    ${originPoint||searchError?link('Ganti lokasi','chooseOrigin()'):''}
    </section></div>`;
}
function chooseOrigin(){
  modal('Titik pencarian',`<form class="stack">
    ${btn('Gunakan lokasi saya','deviceOrigin()','pin','secondary')}
    ${field('Lintang','lat',originPoint?.lat,'type="number" step="any" min="-90" max="90" required')}
    ${field('Bujur','lng',originPoint?.lng,'type="number" step="any" min="-180" max="180" required')}
    ${submit('Cari bengkel','search')}
  </form>`);
  onForm(async d=>{
    closeModal();originPoint={lat:+d.lat,lng:+d.lng};await nearby();
  });
}
async function deviceOrigin(){
  closeModal();
  if(!navigator.geolocation){return chooseOrigin()}
  const sequence=++shopVersion;
  searchError='';locating=true;render();
  navigator.geolocation.getCurrentPosition(pos=>{
    if(sequence!==shopVersion)return;
    originPoint={lat:pos.coords.latitude,lng:pos.coords.longitude};nearby();
  },()=>{
    if(sequence!==shopVersion)return;
    locating=false;searchError='Lokasi belum tersedia. Periksa izin GPS atau masukkan koordinat secara manual.';if(page==='shops')render();
  },{maximumAge:60000,timeout:15000});
}
async function nearby(){
  const sequence=++shopVersion;
  if(!originPoint){locating=false;render();return}
  locating=true;shops=[];searchError='';if(page==='shops')render();
  try{
    const q=new URLSearchParams({lat:originPoint.lat.toFixed(6),lng:originPoint.lng.toFixed(6),radius_km:String(radius),official_only:String(officialOnly)});
    const found=await api('/workshops/nearby?'+q);
    if(sequence===shopVersion)shops=found;
  }catch(err){if(sequence===shopVersion)searchError=err.message}
  finally{if(sequence===shopVersion){locating=false;if(page==='shops')render()}}
}
function disposeMap(){if(leafletMap)leafletMap.remove();leafletMap=null}
function drawMap(){
  const container=$('#workshopMap');
  if(!container||!originPoint||!window.L)return;
  const center=[originPoint.lat,originPoint.lng];
  leafletMap=L.map(container,{scrollWheelZoom:false}).setView(center,13);
  L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png',{
    maxZoom:19,attribution:'© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
  }).addTo(leafletMap);
  L.circleMarker(center,{radius:8,color:'#fff',weight:3,fillColor:'#276dea',fillOpacity:1}).addTo(leafletMap).bindTooltip('Titik pencarian');
  const bounds=L.latLngBounds([center]);
  shops.forEach((s,i)=>{
    const point=[s.lat,s.lng],name=document.createElement('span');name.textContent=s.name;
    bounds.extend(point);
    L.circleMarker(point,{radius:9,color:'#182218',weight:2,fillColor:'#c2f960',fillOpacity:1})
      .addTo(leafletMap).bindTooltip(name).on('click',()=>shopDetail(i));
  });
  if(shops.length)leafletMap.fitBounds(bounds,{padding:[22,22],maxZoom:16});
}
async function shopDetail(i){
  const item=shops[i];if(!item)return;
  try{
    const s=await api('/workshops/'+encodeURIComponent(item.slug));
    if(shops[i]!==item||page!=='shops')return;
    const hours=typeof s.operatingHours==='string'?s.operatingHours:Object.entries(s.operatingHours||{}).map(([day,info])=>day+' '+(typeof info==='string'?info:JSON.stringify(info))).join(' · ');
    modal(s.name,`<div class="stack"><div class="row">${tile('store')}<span class="muted">${esc(s.address)}, ${esc(s.city)}</span></div>
      <div>${kv('Jarak',num(item.distanceKm,1)+' km')}${kv('Jam operasional',esc(hours||'Belum tertera'))}${kv('Layanan',esc(s.servicesOffered.join(', ')||'—'))}
      ${kv('Kemitraan',s.isOfficialPartner?'Mitra resmi':'Nonmitra')}${s.phoneWa?kv('WhatsApp',esc(s.phoneWa)):''}</div>
      ${s.isOfficialPartner&&!isPartner()?btn('Pindai QR di bengkel','scan()','qr'):''}</div>`);
  }catch(err){explain(err)}
}
function countdown(s){
 const left=Math.max(0,Math.ceil((Date.parse(s.expiresAt)-Date.now())/1000));
 return [Math.floor(left/60),left%60].map(n=>String(n).padStart(2,'0')).join(':');
}
function scan(){
  if(isPartner()){go('portal');return}
  if(!vehicle()){vehicleForm();return}
  if(ongoing(db.session)){consent();return}
  modal('Pindai QR bengkel',`<form class="stack" id="scanForm">
    <div class="hint">Minta kode dari mekanik. Kamera memproses QR secara lokal. Anda dapat meninjau identitas bengkel sebelum memberikan akses.</div>
    <video id="scanView" playsinline muted hidden style="width:100%;max-height:320px;background:#101215;border-radius:12px"></video>
    <button type="button" id="scanCamera" class="btn secondary">${icon('camera')} Aktifkan kamera</button>
    ${field('Atau, tempel kode sesi','token','','maxlength="43" minlength="43" required autocomplete="off" spellcheck="false"')}
    <div class="warn" role="alert"></div>${submit('Periksa kode','qr')}</form>`);
  const f=$('#scanForm');
  onForm(async d=>{
    const token=d.token.trim();
    if(!/^[A-Za-z0-9_-]{43}$/.test(token))throw new Error('Kode QR bengkel tidak valid.');
    releaseDevices();
    const session=await api(riderPath({token}));
    if(!f.isConnected)return;
    if(!ongoing(session))throw new Error('Sesi telah berakhir. Minta kode baru.');
    db.session={...session,token};consent();
  });
  $('#scanCamera').onclick=submitOnce(async()=>{
    if(!navigator.mediaDevices?.getUserMedia)throw new Error('Kamera belum tersedia. Gunakan koneksi HTTPS atau tempel kode.');
    const video=$('#scanView');
    releaseDevices();
    let stream;
    try{stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:{ideal:'environment'}},audio:false})}
    catch{throw new Error('Izin kamera belum tersedia. Tempel kode sesi untuk melanjutkan.')}
    if(!video.isConnected){stream.getTracks().forEach(t=>t.stop());return}
    const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true});
    let timer;
    releaseDevices=()=>{
      clearInterval(timer);stream.getTracks().forEach(t=>t.stop());video.srcObject=null;video.hidden=true;
      releaseDevices=()=>{};
    };
    video.hidden=false;video.srcObject=stream;
    try{await video.play()}catch{releaseDevices();throw new Error('Kamera tidak dapat ditampilkan.')}
    if(!video.isConnected)return;
    timer=setInterval(()=>{
      if(video.readyState<2||!video.videoWidth)return;
      canvas.width=Math.min(720,video.videoWidth);
      canvas.height=Math.round(canvas.width*video.videoHeight/video.videoWidth);
      ctx.drawImage(video,0,0,canvas.width,canvas.height);
      const data=ctx.getImageData(0,0,canvas.width,canvas.height);
      const code=jsQR(data.data,data.width,data.height,{inversionAttempts:'dontInvert'});
      if(!code)return;
      releaseDevices();
      if(!/^[A-Za-z0-9_-]{43}$/.test(code.data)){f.querySelector('.warn').textContent='Kode QR bukan kode Motiva.';return}
      f.elements.token.value=code.data;f.requestSubmit();
    },230);
  });
}
function consent(){
  const s=db.session;if(!ongoing(s)){db.session=null;return scan()}
  const connected=s.status==='connected';
  modal(connected?'Motor terhubung':'Izin akses bengkel',`<form class="stack" id="sessionConsent">
    <div class="row">${tile('store')}<div class="grow"><b>${esc(s.workshop.name)}</b><div class="meta">${esc(s.workshop.address)} · ${esc(s.workshop.city)}</div>
      <div class="meta">Berlaku <span class="ttl">${countdown(s)}</span> lagi</div></div></div>
    ${connected?'':`<label class="field">Pilih motor<select name="vehicle">${db.vehicles.map(v=>option(v.id,v.name+' · '+(v.plate||v.year),db.active)).join('')}</select></label>`}
    <div class="hint">Mekanik dapat melihat tipe motor, odometer, dan kondisi komponen serta mencatat satu servis. Riwayat perjalanan dan lokasi GPS tetap pribadi.</div>
    <div class="warn" role="alert"></div>
    ${connected?btn('Cabut akses','revoke()','','danger'):submit('Izinkan akses','shield')+btn('Batal','db.session=null;closeModal()','','secondary')}</form>`);
  if(!connected)onForm(async d=>{
    const result=await api(riderPath(s)+'/authorize','POST',{vehicleId:d.vehicle});
    db.session={...s,...result,vehicleId:d.vehicle};consent();
  });
}
async function revoke(){
  const s=isPartner()?merchant.session:db.session;
  if(!ongoing(s)){closeModal();render();return}
  try{
    await api((isPartner()?merchantPath(s):riderPath(s))+'/revoke','POST',{});
    s.status='revoked';merchant.vehicle=null;closeModal();render();toast('Sesi ditutup');
  }catch(e){explain(e)}
}


async function loadMerchant(){
  const m=merchant;
  if(m.loading||m.error||m.customers!==null)return;
  m.loading=true;
  try{
    if(!m.shops)m.shops=await api('/workshop/me');
    m.id=m.id||m.shops[0]?.id;
    const id=m.id;
    const records=id?await api('/workshop/customers?workshopId='+id):[];
    if(m.id===id)m.customers=records;
  }catch(error){m.error=error.message}
  finally{m.loading=false;if(m===merchant&&page==='portal')render()}
}
function changeMerchant(id){
  if(ongoing(merchant.session))return;
  Object.assign(merchant,{id,customers:null,session:null,vehicle:null,error:''});render();
}
async function makeSession(button){
  const m=merchant;
  if(ongoing(m.session)||m.creating||!m.id)return;
  m.creating=true;button.disabled=true;
  try{
    const result=await api('/workshop/handover/sessions','POST',{workshopId:m.id});
    if(m!==merchant)return;
    m.session=result;m.id=result.workshop.id;m.vehicle=null;
    if(page==='portal')render();
  }catch(e){explain(e)}
  finally{button.disabled=false;m.creating=false}
}
function portalPage(){
  if(!isPartner())return `<section class="card stack"><h1>Portal Bengkel</h1><p class="muted">Portal hanya tersedia bagi akun pengelola bengkel mitra.</p>${btn('Kembali ke bengkel',"go('shops')",'store')}</section>`;
  const m=merchant,s=m.session;
  const heading=`<div class="pagehead"><h1>Portal Bengkel</h1>${btn('Direktori',"go('shops')",'garage','secondary')}</div>`;
  if(m.error)return heading+`<div class="stack">${empty(esc(m.error))}${btn('Coba lagi',"merchant.error='';render()",'history')}</div>`;
  if(!m.shops)return heading+empty('Membuka portal bengkel…');
  if(!m.shops.length)return heading+empty('Akun Anda belum terhubung dengan bengkel mitra aktif.');
  let body;
  if(!ongoing(s)){
    const title={revoked:'Sesi dicabut',completed:'Servis selesai'}[s?.status]||(s?'Sesi berakhir':'Sesi baru');
    body=`<div class="stack"><div class="eyebrow">${title}</div><h2>Hubungkan motor pelanggan</h2><p class="muted">Buat kode QR untuk dibagikan ke pengendara. Akses berlaku 15 menit sejak kode dibuat dan ditutup saat servis selesai.</p>${btn('Buat sesi QR','makeSession(this)','qr')}</div>`;
  }else if(s.status==='pending'){
    body=`<div class="stack"><div class="between"><h2>Menunggu pengendara</h2><b class="accent ttl">${countdown(s)}</b></div>
      <div class="qrGraphic"><img width="250" height="250" style="max-width:100%;height:auto;border-radius:12px" src="${esc(s.qrDataUrl)}" alt="QR sesi bengkel"></div>
      <div class="hint">Minta pelanggan memindai QR di aplikasi Motiva. Tetap buka halaman ini sampai servis selesai.</div>
      <button class="btn secondary" id="copySession" onclick="copySession()">Salin kode sesi</button>
      <details class="hint"><summary>Lihat kode sesi</summary><p class="wrap">${esc(s.token)}</p></details>
      ${btn('Batalkan sesi','revoke()','','secondary')}</div>`;
  }else {
    const v=m.vehicle;
    body=`<div class="stack"><div class="between"><div class="eyebrow">Motor terhubung</div><b class="accent ttl">${countdown(s)}</b></div>
      ${v?`<div><h2>${esc(v.name)}</h2><p class="subline">${v.year} · ${odoLabel(v.odo)}</p></div>`:empty('Memuat status komponen…')}
      <div class="row wrap">${v?.odo!=null?btn('Tandai servis',`serviceForm('',true)`,'wrench','grow'):''}${btn('Cabut akses','revoke()','','secondary')}</div>
      ${v&&v.odo==null?'<p>Rider perlu mengonfirmasi pembacaan odometer pertama sebelum servis diselesaikan.</p>':''}
      <div>${v?v.components.map(c=>`<button class="listrow" onclick="serviceForm('${c.id}',true)"><b class="grow">${esc(c.name)}</b><span class="badge ${c.status}">${c.eff==null?'Belum diketahui':percent(c.eff)+' · '+states[c.status]}</span>${end}</button>`).join(''):''}</div></div>`;
  }
  return heading+`<div class="row wrap"><span class="badge">Mitra</span> <select class="smallSelect" aria-label="Bengkel mitra" onchange="changeMerchant(this.value)" ${ongoing(s)||m.loading||m.creating?'disabled':''}>${m.shops.map(w=>option(w.id,w.name,m.id)).join('')}</select></div>
    <div class="split"><section class="card">${body}</section><section class="card"><div class="cardhead"><h2>Riwayat Pelanggan</h2></div>
    ${m.customers===null?empty('Memuat riwayat…'):m.customers.map(c=>`<div class="listrow"><div class="grow"><b>${esc(c.vehicle.brand)} ${esc(c.vehicle.model)}</b><div class="meta">${fmtDate(toDay(c.serviceDate))} · ${num(c.odometerAtService)} km</div></div><b class="small">${money(c.totalCost)}</b></div>`).join('')||empty('Belum ada riwayat servis mitra di bengkel ini.')}</section></div>`;
}
async function copySession(){
  try{await navigator.clipboard.writeText(merchant.session.token);toast('Kode sesi disalin')}
  catch{toast('Salin kode secara manual melalui “Lihat kode sesi”.')}
}
function endSessionView(s,partner){
  if(partner){merchant.vehicle=null;merchant.customers=null}
  if($('#sessionConsent')||$('#partnerService'))closeModal();
  if(partner&&page==='portal')render();
  if(s.status==='completed'){
    if(!partner)reloadData();
    toast('Servis selesai. Sesi ditutup.');
  }else toast('Sesi QR telah berakhir.');
}
let pollRunning=false;
async function pollHandover(s,partner){
  if(pollRunning||!ongoing(s))return;
  pollRunning=true;
  try{
    const current=await api(partner?merchantPath(s):riderPath(s));
    if((partner?merchant.session:db.session)!==s||!ongoing(s))return;
    const changed=s.status!==current.status;
    Object.assign(s,current);
    if(!ongoing(s)){endSessionView(s,partner);return}
    if(partner&&s.status==='connected'&&!merchant.vehicle){
      const v=await api(merchantPath(s)+'/vehicle');
      if(merchant.session!==s||!ongoing(s))return;
      merchant.vehicle={name:v.brand+' '+v.model,year:v.year||'',odo:v.currentOdometer,components:v.components.map(componentView)};
      if(page==='portal')render();
    }else if(!partner&&changed&&$('#sessionConsent'))consent();
  }catch(err){
    if(!ongoing(s)||(partner?merchant.session:db.session)!==s)return;
    if([403,404,409,410].includes(err.status)){
      s.status='expired';endSessionView(s,partner);
    }else if(!s.connectionLost){
      toast('Status sesi belum diperbarui. Periksa koneksi.');s.connectionLost=true;
    }
  }finally{pollRunning=false}
}
let pollCounter=0;
setInterval(()=>{
  if(!db.user)return;
  const partner=isPartner(),s=partner?merchant.session:db.session;
  if(!s||!['pending','connected'].includes(s.status))return;
  if(expired(s)){s.status='expired';endSessionView(s,partner);return}
  $$('.ttl').forEach(el=>el.textContent=countdown(s));
  if(++pollCounter%4===0&&document.visibilityState!=='hidden')pollHandover(s,partner);
},1000);

