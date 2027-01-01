
const odoAttrs='type="number" min="0" max="999999999.99" step="0.01" inputmode="decimal" required';
const dailyAttrs='type="number" min="0" max="9999.9" step="0.1" inputmode="decimal" required';
const dateAttrs=()=>`type="date" min="1900-01-01" max="${today()}" required`;
function garagePage(){
 return `<div class="pagehead"><h1>Garasi Saya</h1>${btn('Tambah motor','vehicleForm()','plus')}</div>
 <div class="stack"><div class="grid2">${db.vehicles.map(v=>`<section class="card garagecard ${v.id===db.active?'active':''}">
 <div class="between">${v.id===db.active?`<div class="eyebrow">${stripes}Motor aktif</div>`:`<span class="meta">${presets[v.type]}</span>`}${ib('edit','Ubah motor',`vehicleForm('${v.id}')`,'outline')}</div>
 <button class="imageframe" onclick="selectVehicle('${v.id}')" aria-label="Pilih ${esc(v.name)}"><img src="${images[v.pic]}" alt="${v.pic==='neutral'?'Foto belum terverifikasi':''}"></button>
 <div><h2>${esc(v.name)}</h2><p class="meta">${v.summary?.attentionIds.length??v.attention.length} komponen perlu perhatian</p><p class="subline">${v.plate?esc(v.plate)+' · ':''}${v.year} · ${presets[v.type]}</p></div>
 <div class="between"><b>${odoLabel(v.odo)}</b><span class="meta">${num(v.daily)} km/hari</span></div>
 <div class="row">${btn(v.id===db.active?'Buka beranda':'Gunakan motor',`selectVehicle('${v.id}')`,'',v.id===db.active?'grow':'secondary grow')}${v.odo==null?btn('Catat pembacaan pertama',`odoForm(undefined,'${v.id}')`,'gauge','secondary'):btn(v.estimateLocked?'Proyeksi jarak':'Estimasi harian',`estimator('${v.id}')`,'gauge','secondary')}</div>
 </section>`).join('')}</div><div class="hint">Motor baru memakai ilustrasi sesuai kelompok motor. Interval awal adalah contoh. Sesuaikan di menu Komponen setelah memilih motor.</div></div>`
}
function vehicleForm(id){
 const v=id?db.vehicles.find(a=>a.id===id):null,yr=+today().slice(0,4),key=operationKey();
 modal(v?'Ubah motor':'Tambah motor',`<form class="stack">
 <div class="grid2">${field('Merek','brand',v?.brand,'maxlength="60" required placeholder="Yamaha"')}${field('Model','model',v?.model,'maxlength="80" required placeholder="NMAX 155"')}</div>
 ${field('Nama di garasi (opsional)','nickname',v?.name,'maxlength="80" placeholder="Nama panggilan motor"')}
 <div class="grid2"><label class="field">Tipe motor<select name="type" ${v?'disabled':''}>${opts(presets,v?.type||'matic_cvt')}</select></label>${field('Tahun','year',v?.year||yr,`type="number" required min="1900" max="${yr+1}"`)}</div>
 ${field('Nomor polisi (opsional)','plate',v?.plate,'maxlength="20" placeholder="B 1234 ABC"')}
 <div class="grid2">${!v?field('Odometer (km)','odo','',odoAttrs):''}${field('Rata-rata km/hari','daily',v?.daily??20,dailyAttrs)}</div>
 ${!v?'<p class="hint">Tanggal hari ini dan angka odometer menjadi acuan awal semua komponen. Anda dapat menyesuaikan riwayat awal di detail komponen.</p>':''}
 ${submit(v?'Simpan perubahan':'Tambahkan ke garasi')}
 ${v?btn('Hapus motor',`deleteVehicle('${id}')`,'trash','danger'):''}
 </form>`);
 onForm(async d=>{
   const body={brand:d.brand.trim(),model:d.model.trim(),nickname:d.nickname.trim()||(d.brand.trim()+' '+d.model.trim()).slice(0,80),year:+d.year,
     dailyAvgKm:+d.daily,plateNumber:d.plate.toUpperCase().trim()||null};
   if(v){
     await api(vehiclePath('',id),'PATCH',body);
     await finish('Profil motor disimpan');
   }else{
     Object.assign(body,{transmissionType:d.type,currentOdometer:+d.odo,isPrimary:true});
     await api('/vehicles','POST',body,key(body));
     serviceYear='all';
     await finish('Motor ditambahkan ke garasi','home');
   }
 });
}
function deleteVehicle(id){
 const v=db.vehicles.find(v=>v.id===id);
 ask('Hapus motor?',v.name+' beserta catatan servis, odometer, dan perjalanannya akan dihapus permanen.',async ()=>{
   await api(vehiclePath('',id),'DELETE');
   if(db.session?.vehicleId===id)db.session=null;
   await finish('Motor dihapus','garage');
 })
}
function estimator(id=db.active){
 const v=db.vehicles.find(v=>v.id===id);
 modal('Estimasi harian',`<form class="stack"><b>${esc(v.name)}</b>${v.estimateLocked?'':toggle('auto','Tambahkan jarak otomatis',v.auto)}
 ${field('Jarak rata-rata per hari (km)','daily',v.daily,dailyAttrs)}
 <div class="field" ${v.estimateLocked?'hidden':''}>Hari berkendara<div class="week">${['Sen','Sel','Rab','Kam','Jum','Sab','Min'].map((d,i)=>`<label><input type="checkbox" name="day" value="${i+1}" ${v.week.includes(i+1)?'checked':''}><span>${d}</span></label>`).join('')}</div></div>
 <div class="hint">${v.estimateLocked?'Jarak rata-rata hanya dipakai untuk proyeksi.':'Mulai besok, jarak ditambahkan pada hari terpilih pada pukul 00.30 WIB. Periksa kembali angka perkiraan sebelum mencatat perjalanan tambahan.'}</div>
 <div class="warn"></div>${submit('Simpan pengaturan')}</form>`);
 onForm(async(d,f)=>{const week=new FormData(f).getAll('day').map(Number);
 if(d.auto&&(!week.length||+d.daily<=0)){f.querySelector('.warn').textContent='Masukkan jarak di atas nol dan pilih minimal satu hari.';return false}
 await api(vehiclePath('',id),'PATCH',{dailyAvgKm:+d.daily,autoEstimateEnabled:!!d.auto,autoEstimateDays:week});await finish('Estimasi harian disimpan')});
}
function odoForm(draft,id=db.active){
 const v=db.vehicles.find(item=>item.id===id),key=operationKey();
 if(v.odo==null){
   modal('Catat pembacaan pertama',`<form class="stack">${field('Odometer (km)','odo','',odoAttrs)}<div class="warn" role="alert"></div>${submit('Simpan pembacaan')}</form>`);
   onForm(async d=>{const body={odometerValue:+d.odo,firstReading:true};await api(vehiclePath('/odometer',id),'POST',body,key(body));await finish('Pembacaan pertama disimpan')});
   return
 }
 modal('Perbarui odometer',`<form class="stack"><div class="between wrap"><b>${esc(v.name)}</b><span class="meta">Saat ini ${odoLabel(v.odo)}</span></div>
 ${field('Odometer terbaru (km)','odo',draft??v.odo,odoAttrs)}
 <div class="row">${[10,25,50,100].map(d=>`<button type="button" class="chip grow" onclick="plusOdo(${d})">+${d}</button>`).join('')}</div>
 <div id="delta" class="hint"></div>${isPro()?`<label class="btn secondary small">${icon('camera',18)}Kirim foto ke Google Vision (maks. 4 MB)<input type="file" id="odoImage" accept="image/jpeg,image/png,image/webp" capture="environment" hidden onchange="readOcr(this)"></label>`:'<span class="meta">Pembacaan foto odometer tersedia untuk paket Pro.</span>'}<div id="override" hidden><label class="row small"><input type="checkbox" name="force">Saya mengonfirmasi koreksi angka odometer ke nilai lebih kecil.</label></div><div class="warn"></div>
 ${submit('Simpan odometer')}<div class="between wrap">${link('Riwayat odometer','odoHistory()')}${link('Estimasi harian','estimator()')}</div></form>`);
 const f=$('#dialog form'),n=f.elements.odo;
 n.oninput=()=>{let d=+n.value-v.odo;$('#delta').textContent=d>0?'Bertambah '+num(d)+' km dari catatan sebelumnya.':d<0?'Berkurang '+num(-d)+' km. Gunakan koreksi hanya untuk kesalahan input atau estimasi.':'Masukkan angka total yang terlihat pada odometer motor.';$('#override').hidden=d>=0;f.elements.force.required=d<0;f.querySelector('.warn').textContent=''};n.oninput();n.focus();n.select();
 onForm(async(d,f)=>{let value=+d.odo;
 if(value<Math.max(0,...v.components.filter(c=>c.maintenance?.targetKm!==null).map(c=>c.at),...v.records.map(r=>r.odo))){f.querySelector('.warn').textContent='Odometer tidak boleh lebih rendah dari acuan servis komponen. Periksa kembali riwayat servis.';return false}
 if(value===v.odo&&!v.estimated&&v.logs[0]?.source!=='auto_estimate'){closeModal();toast('Odometer tetap '+num(value)+' km');return}
 const body={odometerValue:value,expectedOdometer:v.odo,forceOverride:value<v.odo&&!!d.force,source:f.dataset.ocr===String(value)?'ocr':'manual'};
 try{
   await api(vehiclePath('/odometer',v.id),'POST',body,key(body));
 }catch(error){
   if(error.code!=='STALE_READING')throw error;
   if(await reloadData()&&vehicle()?.id===v.id&&f.isConnected){
     odoForm(value);
     explain(new Error('Angka di server berubah. Periksa odometer terbaru dan konfirmasi kembali.'));
   }
   return;
 }
 await finish('Odometer diperbarui menjadi '+num(value)+' km')})
}
function plusOdo(value){const n=$('#dialog [name=odo]');n.value=(+n.value+value).toFixed(2);n.oninput()}
function odoHistory(){
 if(vehicle().pendingHistory?.has('logs'))return showHistory(vehicle(),'logs',odoHistory);
 const v=vehicle(),labels={manual:'Manual',trip:'Perjalanan',auto_estimate:'Estimasi',service:'Servis',workshop:'Bengkel',ocr:'Foto odometer',initial:'Awal',restore:'Pulihkan motor'};
 modal('Riwayat odometer',`<div class="stack">${chart()}<div class="between"><h3>${esc(v.name)}</h3>${link('Perbarui','odoForm()')}</div><div>${v.logs.map(l=>`<div class="listrow logrow">${tile('gauge')}<div class="grow"><b>${num(l.odo)} km</b><div class="meta">${fmtDate(l.date)} · ${labels[l.source]}</div></div><b class="small ${l.delta<0?'yellow':'green'}">${l.delta>0?'+':''}${num(l.delta)} km</b></div>`).join('')}</div></div>`)
}
function partsPage(){
 const inactive=vehicle().components.filter(c=>!c.active);
 return `<div class="pagehead"><h1>Komponen</h1>${btn('Tambah komponen','editPart()','plus')}</div>
 <div class="stack">${partsCard(true)}
 ${inactive.length?`<section class="card"><h2>Nonaktif</h2>${inactive.map(c=>`<div class="listrow"><b class="grow">${esc(c.name)}</b>${link('Aktifkan',`enablePart('${c.id}')`)}</div>`).join('')}</section>`:''}
 <div class="hint">Jadwal mendekat saat sisa interval jarak atau waktu mencapai 30%. Lengkapi acuan servis untuk melihat kedua batas. Sesuaikan interval dengan buku perawatan motor.</div></div>`
}
async function enablePart(id){try{await api(vehiclePath('/components/'+id),'PATCH',{isActive:true});await finish('Komponen diaktifkan')}catch(err){explain(err)}}
const kv=(left,right)=>`<div class="kv"><span>${left}</span><b>${right}</b></div>`;
function detail(id){
 const v=vehicle(),c=part(id),h=c,{status}=h;
 const m=c.maintenance;
 const bounds=m?`<div class="stack tint"><b>${dueText(c)}</b>
   ${kv('Batas odometer',m.targetKm==null?'Belum diketahui':num(m.targetKm)+' km')}
   ${kv('Batas kalender',m.calendarDueDate?fmtDate(m.calendarDueDate):'Belum diketahui')}
   ${kv('Sumber acuan',({manual:'Input manual',replacement:'Riwayat penggantian',partial:'Input sebagian',unknown:'Belum diketahui'})[m.evidence])}
   ${m.projectedDate&&v.daily>0?`<span class="meta">Estimasi berdasarkan ${num(v.daily)} km per hari.</span>`:''}</div>`:'';
 modal(c.name,`<div class="stack"><div class="between"><span class="badge ${status}">${statusLabel(c)}</span>${link('Ubah interval',`editPart('${id}')`)}</div>
 ${bounds||`<div class="stack tint"><div><div class="meta">Sisa umur efektif</div><div class="big ${status}">${percent(h.eff)}</div></div>
 <div class="stack slim">${[['Jarak',h.kmPct,num(Math.max(0,h.leftKm))+' dari '+num(c.km)+' km'],['Waktu',h.timePct,num(Math.max(0,h.leftDays))+' dari '+num(c.interval)+' hari']].map(([l,p,t])=>`<div><div class="between small"><b>${l}</b><span class="muted">${t}</span></div>${meter(p,status)}</div>`).join('')}</div></div>
 <div class="small">${kv('Acuan servis',fmtDate(c.date)+' · '+num(c.at)+' km')}${kv('Perkiraan jatuh tempo',h.eff<=0?(h.leftDays<0||h.leftKm<0?'Terlewat':'Hari ini'):fmtDate(h.dueDate))}${kv('Batas odometer',num(c.at+c.km)+' km')}${kv('Batas tanggal',fmtDate(shift(c.date,c.interval)))}</div>
 <p class="meta">Perkiraan memakai ${num(v.daily)} km/hari dan batas kalender terdekat. Persentase ini menunjukkan sisa interval perawatan.</p>`}
 ${c.desc?`<div class="stack slim"><h3>Fungsi komponen</h3><p class="small muted">${esc(c.desc)}</p><h3>Tanda keausan</h3><p class="small muted">${esc(c.symptoms)}</p></div>`:''}
 ${btn('Catat Servis',`serviceForm('${id}')`,'plus')}${link('Lihat zona '+zonesFor(v)[c.z],`openZone('${c.z}')`,true)}</div>`)
}
function editPart(id){
 const v=vehicle(),key=operationKey(),c=id?part(id):null,hasService=c?.hasReplacement||c&&v.records.some(r=>r.items.some(i=>i.id===id&&i.action==='replace'));
 const attrs='type="number" min="1" required step="1"';
 modal(c?'Ubah komponen':'Tambah komponen',`<form class="stack">
 ${field('Nama komponen','name',c?.name,'maxlength="100" required placeholder="Misalnya oli gardan"')}
 <label class="field">Zona<select name="zone">${opts(zonesFor(v),c?.z||zone)}</select></label>
 <div class="grid2">${field('Interval (km)','km',c?.km,attrs+' max="10000000"')+field('Interval (hari)','interval',c?.interval,attrs+' max="36500"')}</div>
 ${hasService?'<div class="hint">Acuan penggantian mengikuti riwayat servis.</div>':`<div class="grid2 fields">${field('Odometer acuan','at',c?.maintenance?.targetKm===null?'':c?.at??'',odoAttrs.replace(' required','')+(v.odo==null?' disabled':''))+field('Tanggal acuan','date',c?.maintenance?.calendarDueDate===null?'':c?.date||'',dateAttrs().replace(' required',''))}</div>`}
 <div class="warn"></div>${submit('Simpan komponen')}
 ${c?btn('Nonaktifkan komponen',`disablePart('${id}')`,'','danger'):''}</form>`);
 onForm(async(d,f)=>{
 if(v.components.some(pc=>pc.id!==id&&pc.name.toLowerCase()===d.name.trim().toLowerCase())){f.querySelector('.warn').textContent='Nama komponen sudah digunakan.';return false}
 if(+d.at>v.odo){f.querySelector('.warn').textContent='Acuan melebihi odometer saat ini.';return false}
 const updated={customName:d.name.trim(),zoneKey:d.zone,kmInterval:+d.km,dayInterval:+d.interval};
 if(!hasService){
   if(d.at && (c?.at!==+d.at||c?.maintenance?.targetKm===null))updated.lastServiceOdo=+d.at;
   if(d.date && (c?.date!==d.date||c?.maintenance?.calendarDueDate===null))updated.lastServiceDate=d.date;
 }
 await api(vehiclePath('/components'+(c?'/'+id:''),v.id),c?'PATCH':'POST',updated,c?undefined:key(updated));
 await finish('Komponen disimpan');
 })
}
function disablePart(id){ask('Nonaktifkan komponen?',part(id).name+' akan disembunyikan dari perhitungan. Riwayat tetap tersimpan.',async()=>{await api(vehiclePath('/components/'+id),'PATCH',{isActive:false});await finish('Komponen dinonaktifkan')},'Nonaktifkan')}


async function readOcr(input){
 const f=input.form,file=input.files[0],v=vehicle();
 if(!file)return;
 const submit=f.querySelector('[type=submit]');
 try{
   if(!/^(image\/jpeg|image\/png|image\/webp)$/.test(file.type)||file.size>4*1024*1024)throw new Error('Gunakan foto JPEG, PNG, atau WebP hingga 4 MB.');
   submit.disabled=true;input.disabled=true;$('#delta').textContent='Membaca angka pada foto…';
   const imageBase64=await new Promise((resolve,reject)=>{
     const reader=new FileReader();
     reader.onload=()=>resolve(reader.result);
     reader.onerror=()=>reject(new Error('Foto tidak dapat dibaca.'));
     reader.readAsDataURL(file);
   });
   if(!f.isConnected)return;
   const result=await api(vehiclePath('/odometer/ocr',v.id),'POST',{imageBase64});
   if(!f.isConnected)return;
   f.dataset.ocr=String(result.odometerValue);
   f.elements.odo.value=f.dataset.ocr;
   f.elements.odo.oninput();
   $('#delta').textContent='Konfirmasi hasil pembacaan. '+$('#delta').textContent;
 }catch(err){if(f.isConnected){$('#delta').textContent='Isi angka secara manual atau coba foto lain.';explain(err)}}
 finally{submit.disabled=false;input.disabled=false;input.value=''}
}

