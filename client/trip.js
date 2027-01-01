// Route collection stays local until the rider explicitly chooses to save it.
function tripTime(min) {
  if(min<1)return Math.round(min*60)+' dtk';
  const h = Math.floor(Math.round(min) / 60), m = Math.round(min) % 60;
  return h ? h + ' jam' + (m ? ' ' + m + ' mnt' : '') : m + ' mnt';
}
function tripSpeed(t) { return t.minutes ? num(t.km * 60 / t.minutes) + ' km/jam' : '—'; }
function tripPct(value) {
  return value > 0 && value < 0.001 ? '<0,001%' : num(value,3) + '%';
}
function tripWear(t) { return [...(t.wear || [])].sort((a,b)=>b.pct-a.pct); }
function tripsPage() {
  const v = vehicle(), trips = v.trips, total = trips.reduce((s,t)=>s+t.km,0), time = trips.reduce((s,t)=>s+t.minutes,0);
  return `<style>
    .tripcards{display:grid;grid-template-columns:1.18fr 1fr;gap:18px}
    .tripcards>section{display:flex;flex-direction:column;align-items:flex-start;justify-content:space-between;gap:18px}
    .tripcards .triptotal{font:700 clamp(2rem,4vw,3.25rem)/1 'Space Grotesk',sans-serif;letter-spacing:-.055em}
    .triptotal small{font-size:55%;letter-spacing:-.02em;font-weight:400}
    .tripcards .tripsim{background:linear-gradient(112deg,#20271c,#181c1d 70%);position:relative;overflow:hidden;isolation:isolate}
    .tripsim::before{content:"";position:absolute;right:11%;width:13%;height:180%;top:-25%;transform:skew(-27deg);background:#c0f75a09;box-shadow:48px 0 #c0f75a06;z-index:-1}
    .tripline{text-align:left;line-height:1.5}
    .tripline .grow{min-width:0;overflow-wrap:anywhere}
    .tripline .tripend{text-align:right;white-space:nowrap}
    .tripline strong{display:block}
    @media(max-width:760px){.tripcards{grid-template-columns:1fr;gap:14px}.tripline{gap:10px}.tripline .tripend span{display:none}}
    @media(max-width:460px){.tripline .tile{display:none}.tripline .tripend{font-size:.9rem}}
  </style>
  <div class="pagehead"><h1>Perjalanan</h1><button class="btn" onclick="tripForm()">${icon('plus',18)} Catat perjalanan</button></div>
  <div class="stack">
    <div class="tripcards">
      <section class="card">
        <div class="row"><span class="tile">${icon('route',22)}</span><div><h2>Jarak tercatat</h2><div class="muted small">${esc(v.name)}</div></div></div>
        <div class="triptotal">${num(total,2)} <small class="muted">km</small></div>
        <div class="muted row small">${trips.length} perjalanan &nbsp;·&nbsp; ${tripTime(time)} &nbsp;·&nbsp; ${time?tripSpeed({minutes:time,km:total}):'—'}</div>
      </section>
      <section class="card tripsim">
        <div class="eyebrow">Mode aktif</div>
        <div><h2>Rekam perjalanan</h2><p class="muted" style="margin:7px 0 0">GPS menghitung jarak selama halaman terbuka. Anda dapat meninjau angka sebelum menyimpan.</p></div>
        <button class="btn secondary" onclick="tripStart()">${icon('play',17)} Mulai perjalanan</button>
      </section>
    </div>
    <section class="card">
      <div class="cardhead"><h2>Riwayat perjalanan</h2></div>
      ${trips.map((t,i)=>`<button class="listrow tripline" onclick="tripDetail(${i})">
        <span class="tile">${icon('route')}</span>
        <span class="grow"><strong>${esc(t.title || 'Perjalanan')}</strong><span class="muted small">${fmtDate(t.date)} · ${tripTime(t.minutes)}</span></span>
        <span class="tripend"><strong>${num(t.km,2)} km</strong><span class="muted small">${tripSpeed(t)}</span></span>${icon('chevron',17)}
      </button>`).join('')||'<div class="empty">Belum ada perjalanan. Catat perjalanan pertama untuk melihat keausan komponen.</div>'}
    </section>
  </div>`;
}
function tripStart(){
  if(vehicle()?.odo==null){odoForm();return}
  if (!navigator.geolocation) return toast('GPS tidak didukung. Catat jarak secara manual.');
  modal('Rekam perjalanan',`<div class="stack" id="tripMotion">
    <div class="eyebrow">GPS · Perjalanan aktif</div>
    <div class="centertext"><div class="big accent" id="tripDist">0 km</div><div class="muted" id="tripElapsed">0 dtk</div></div>
    <p class="hint" id="gpsStatus">Menunggu lokasi. Pertahankan halaman ini di layar. GPS di latar belakang bisa terhenti.</p>
    <button id="tripStop" class="btn">Selesai dan tinjau</button>
    <button class="btn secondary" onclick="closeModal()">Batalkan perjalanan</button>
  </div>`);
  const start=Date.now(), status=$('#gpsStatus'), points=[];
  let last=null,km=0,topSpeed=0,wake=null,active=true;
  const rad=degree=>degree*Math.PI/180;
  const distance=(a,b)=>{
    const x=Math.sin(rad(b[1]-a[1])/2)**2+Math.cos(rad(a[1]))*Math.cos(rad(b[1]))*Math.sin(rad(b[0]-a[0])/2)**2;
    return 12742*Math.asin(Math.sqrt(Math.min(1,x)));
  };
  const id=navigator.geolocation.watchPosition(position=>{
    if(!active)return;
    const {longitude,latitude,accuracy,speed}=position.coords;
    if(accuracy>50){status.textContent='Sinyal GPS lemah. Menunggu lokasi yang lebih akurat.';return}
    const point=[+longitude.toFixed(6),+latitude.toFixed(6)], time=position.timestamp;
    if(last){
      const delta=distance(last.point,point),seconds=(time-last.time)/1000;
      if(seconds<=0||delta<0.005||delta*3600/seconds>350)return;
      km+=delta;
      if(Number.isFinite(speed)&&speed>0&&speed<100)topSpeed=Math.max(topSpeed,speed*3.6);
    }
    last={point,time};points.push(point);
    if(points.length>=10000)points.splice(0,points.length,...points.filter((p,i)=>i%2===0||i===points.length-1));
    $('#tripDist').textContent=num(km,2)+' km';
    status.textContent='GPS aktif · Ketelitian ±'+num(accuracy,0)+' m. Tetap buka halaman ini.';
  },error=>{
    if(!active)return;
    status.textContent=error.code===1?'Izin lokasi ditolak. Anda dapat mencatat jarak secara manual.':'Lokasi belum tersedia. Menunggu sinyal GPS.';
  },{enableHighAccuracy:true,timeout:15000,maximumAge:1000});
  const tick=setInterval(()=>{$('#tripElapsed').textContent=tripTime((Date.now()-start)/60000)},1000);
  const lock=async()=>{
    if(!active||!navigator.wakeLock||document.visibilityState!=='visible')return;
    try{
      const sentinel=await navigator.wakeLock.request('screen');
      if(active)wake=sentinel;else await sentinel.release();
    }catch{}
  };
  releaseDevices=()=>{
    active=false;clearInterval(tick);navigator.geolocation.clearWatch(id);wake?.release().catch(()=>{});
    document.removeEventListener('visibilitychange',lock);releaseDevices=()=>{};
  };
  document.addEventListener('visibilitychange',lock);lock();
  $('#tripStop').onclick=()=>{
    const durationSec=Math.max(1,Math.round((Date.now()-start)/1000));
    tripForm({durationSec,km:+km.toFixed(2),coordinates:points,topSpeed:+topSpeed.toFixed(1),endedAt:new Date().toISOString()});
  };
}
function tripForm(active=null) {
  const v = vehicle(), key=operationKey();
  if(v.odo==null){odoForm();return}
  modal(active?'Tinjau perjalanan':'Catat perjalanan',`<form id="tripForm" class="stack">
    <div class="muted">${esc(v.name)} · ${fmtDate(today())}</div>
    <label class="field">Nama perjalanan<input name="title" maxlength="120" placeholder="Berangkat kerja"></label>
    <div class="grid2">
      <label class="field">Jarak (km)<input name="distance" type="number" inputmode="decimal" min="0.01" max="999999.99" step="0.01" required placeholder="18,5" value="${active?.km||''}"></label>
      ${active?`<div class="field">Durasi<div class="hint">${tripTime(active.durationSec/60)}</div></div>`:'<label class="field">Durasi (menit)<input name="minutes" type="number" min="1" max="1440" inputmode="numeric" step="1" required placeholder="45"></label>'}
    </div>
    ${active?.coordinates.length>=2?toggle('geo','Simpan rute GPS di akun saya',false):''}
    <div class="hint">Odometer akan bertambah dari ${odoLabel(v.odo)} menjadi <b id="tripOdo"></b>. Masukkan jarak yang belum tercatat.</div>
    <div class="warn" role="alert"></div>${submit('Simpan perjalanan')}
  </form>`);
  const f=$('#tripForm');
  f.oninput=()=>{$('#tripOdo').textContent=num(v.odo+Math.max(0,+f.elements.distance.value))+' km'};f.oninput();
  onForm(async d=>{
    const body={title:d.title.trim()||undefined,distanceKm:+d.distance,durationSec:active?active.durationSec:(+d.minutes*60),
      topSpeedKmh:active?.topSpeed||undefined,endedAt:active?.endedAt,
      routeGeojson:d.geo?{type:'LineString',coordinates:active.coordinates}:undefined};
    const trip=await api(vehiclePath('/trips',v.id),'POST',body,key(body));
    await finish('Perjalanan disimpan. Odometer bertambah '+num(body.distanceKm)+' km.');
    const index=vehicle()?.trips.findIndex(t=>t.id===trip.id);
    if(index>=0&&page==='trips')tripDetail(index);
  });
}
function tripDetail(index) {
  const t = vehicle().trips[index];
  if (!t) return;
  const w = tripWear(t);
  modal('Detail perjalanan',`<div class="stack">
    <div><h2 style="overflow-wrap:anywhere">${esc(t.title||'Perjalanan')}</h2><div class="muted small">${fmtDate(t.date)} · ${esc(vehicle().name)}</div></div>
    <div class="between" style="flex-wrap:wrap">
      <div><div class="small muted">Jarak</div><b>${num(t.km,2)} km</b></div>
      <div><div class="small muted">Durasi</div><b>${tripTime(t.minutes)}</b></div>
      <div><div class="small muted">Rata-rata</div><b>${tripSpeed(t)}</b></div>
    </div>
    <div class="row"><button class="btn grow" onclick="tripReceipt(${index})">${icon('download',18)} Ringkasan PNG</button><button class="iconbtn" aria-label="Hapus perjalanan" title="Hapus perjalanan" onclick="tripDelete(${index})">${icon('trash',19)}</button></div>
    <div id="tripSketch">${link('Lihat jejak rute',`tripRoute(${index})`)}</div>
    <div><h3>Keausan selama perjalanan</h3><p class="muted small" style="margin:6px 0">Persentase interval jarak yang terpakai saat perjalanan ini.</p>
      ${w.map(a=>`<div class="between" style="padding:11px 0;border-bottom:1px solid var(--line)"><span style="overflow-wrap:anywhere">${esc(a.name)}</span><b>${esc(tripPct(a.pct))}</b></div>`).join('')||'<div class="empty">Belum ada komponen aktif saat perjalanan ini dicatat.</div>'}
    </div>
  </div>`);
}
function tripDelete(index) {
  const v = vehicle(), t = v.trips[index];
  if (!t) return;
  modal('Hapus perjalanan?',`<div class="stack"><div style="overflow-wrap:anywhere">“${esc(t.title||'Perjalanan')}” akan dihapus dari riwayat. Odometer tetap ${odoLabel(v.odo)}.</div><button class="btn danger" id="tripDeleteConfirm">Hapus perjalanan</button><button class="btn secondary" onclick="tripDetail(${index})">Batal</button></div>`);
  document.getElementById('tripDeleteConfirm').onclick=submitOnce(async()=>{
    await api(vehiclePath('/trips/'+t.id,v.id),'DELETE');await finish('Perjalanan dihapus');
  });
}
async function tripRoute(index){
  const v=vehicle(), t=v.trips[index], slot=$('#tripSketch');
  try{
    const full=await api(vehiclePath('/trips/'+t.id,v.id));
    if(!slot?.isConnected)return;
    const points=full.routeGeojson?.coordinates;
    if(!points?.length){slot.textContent='Perjalanan ini tidak menyimpan rute GPS.';return}
    // Render only within the rider dialog. Do not disclose private coordinates to map tile providers.
    const px=points.map(p=>p[0]), py=points.map(p=>p[1]);
    const left=Math.min(...px),top=Math.max(...py),w=Math.max(...px)-left,h=top-Math.min(...py);
    const scale=Math.min(380/Math.max(w,1e-7),176/Math.max(h,1e-7));
    const path=points.map(([x,y])=>[(200+(x-left-w/2)*scale).toFixed(2),(100+(top-y-h/2)*scale).toFixed(2)]);
    const dot=(p,col)=>`<circle cx="${p[0]}" cy="${p[1]}" r="5" fill="${col}"/>`;
    slot.innerHTML=`<div class="tint"><svg viewBox="0 0 400 200" width="100%" aria-label="Jejak rute tersimpan" role="img"><polyline points="${path.join(' ')}" fill="none" stroke="var(--lime)" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>${dot(path[0],'white')}${dot(path.at(-1),'var(--yellow)')}</svg><span class="meta">Putih · Awal &nbsp; Kuning · Akhir</span></div>`;
  }catch(error){explain(error)}
}
function tripReceipt(index) {
  const t = vehicle().trips[index];
  if(!t) return;
  modal('Ringkasan perjalanan',`<div class="stack">
    <canvas id="tripCard" width="1080" height="1920" style="justify-self:center;width:min(100%,25vh,264px);height:auto;border-radius:12px;background-color:#24282a;background-image:repeating-conic-gradient(#333738 0 25%,transparent 0 50%);background-size:22px 22px"></canvas>
    <label class="field">Latar gambar<select id="tripStyle"><option value="dark">Gelap</option><option value="transparent">Transparan</option></select></label>
    <button class="btn" id="tripDownload">${icon('download',18)} Unduh PNG 9:16</button>
    <button class="link" onclick="tripDetail(${index})">Kembali ke detail</button>
  </div>`);
  const c = document.getElementById('tripCard'), mode = document.getElementById('tripStyle');
  mode.onchange=()=>tripPaint(c,t,mode.value==='transparent');
  mode.onchange();
  document.getElementById('tripDownload').onclick=()=>{
    const transparent = mode.value==='transparent';
    c.toBlob(blob=>{
      if(!blob) return toast('Gambar belum bisa dibuat. Coba lagi.');
      const a = document.createElement('a');
      a.download = 'Motiva-'+t.date+(transparent?'-transparan':'')+'.png';
      a.href = URL.createObjectURL(blob);
      document.body.append(a); a.click(); a.remove();
      setTimeout(()=>URL.revokeObjectURL(a.href),30000);
    },'image/png');
  };
}
function tripPaint(canvas,t,transparent) {
  const g = canvas.getContext('2d'), lime='#c0f75a', white='#fcfdfb', gray=transparent?'#ecf0ed':'#acb3b7';
  const w=tripWear(t), rows=w.slice(0,12);
  g.shadowColor="transparent";g.shadowBlur=0;g.shadowOffsetY=0;
  g.clearRect(0,0,1080,1920);
  if(!transparent){
    const grad=g.createLinearGradient(0,0,480,1600);
    grad.addColorStop(0,'#24301f'); grad.addColorStop(.37,'#171c1c'); grad.addColorStop(1,'#101314');
    g.fillStyle=grad; g.fillRect(0,0,1080,1920);
    g.fillStyle='#c0f75a0a';
    for(let x=840;x<1300;x+=143){
      g.beginPath();g.moveTo(x,0);g.lineTo(x+108,0);g.lineTo(x-192,650);g.lineTo(x-300,650);g.fill();
    }
  } else {g.shadowColor='rgba(0,0,0,.95)';g.shadowBlur=12;g.shadowOffsetY=3}
  function text(s,x,y,size,color=white,limit=920,align='left',font=`700 ${size}px "Space Grotesk",sans-serif`) {
    g.fillStyle=color;g.textAlign=align;g.font=font;
    let v=String(s);
    if(g.measureText(v).width>limit){
      const letters=Array.from(v);
      while(letters.length>1 && g.measureText(letters.join('')+'…').width>limit) letters.pop();
      v=letters.join('')+'…';
    }
    g.fillText(v,x,y,limit);
  }
  function rule(y){g.fillStyle='#a7b1bb40';g.fillRect(80,y,920,2)}
  text('Motiva',80,130,66,lime,480,'left','italic 700 66px Moto,sans-serif');
  text('WEAR RECEIPT',1000,123,28,white,480,'right');
  rule(178);
  text(fmtDate(t.date).toUpperCase(),80,260,31,lime);
  text(t.title||'Perjalanan',80,350,72);
  text(vehicle().name,80,412,36,gray);
  text(num(t.km,2)+' km',80,609,152,white,920);
  text(tripTime(t.minutes)+'   /   '+tripSpeed(t),80,688,41,gray);
  rule(746);
  text(w.length>12?'12 KOMPONEN PALING TERPAKAI':'PEMAKAIAN INTERVAL JARAK',80,826,31,lime);
  if(!rows.length)text('Tidak ada komponen aktif',80,930,36,gray);
  rows.forEach((a,i)=>{
    const y=912+70*i;
    text(a.name,80,y,37,white,650,'left','400 37px "DM Sans",sans-serif');
    text(tripPct(a.pct),1000,y,37,lime,245,'right');
    rule(y+22);
  });
  text('Estimasi keausan per perjalanan',80,1824,31,gray);
}
