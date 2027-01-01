
function serviceForm(selected='',partner=false){
 const session=partner?merchant.session:null;
 if(partner&&(!session||session.status!=='connected'||expired(session)||!merchant.vehicle)){render();return}
 const v=partner?merchant.vehicle:vehicle(),parts=ranked(v);
 if(v.odo==null){if(partner){toast('Rider perlu mengonfirmasi pembacaan odometer pertama.');return}odoForm();return}
 if(!parts.length){modal('Komponen belum tersedia',partner?'<p>Motor ini belum memiliki komponen aktif.</p>':btn('Kelola komponen',"go('parts')",'settings'));return}
 const target=parts.find(c=>c.id===selected);if(target)parts.splice(parts.indexOf(target),1),parts.unshift(target);
 const key=operationKey(),shop=partner?session.workshop.name:'';
 modal(partner?'Selesaikan servis':'Catat Servis',`<form class="stack" ${partner?'id="partnerService"':''}>
 <div class="between wrap"><b>${esc(v.name)}</b><span class="meta">${partner?esc(shop):num(v.odo)+' km saat ini'}</span></div>
 <div class="grid2 fields">${field('Tanggal servis','date',today(),dateAttrs()+(partner?' readonly':''))}${field('Odometer (km)','odo',v.odo,odoAttrs)}</div>
 ${partner?'':field('Bengkel (opsional)','shop','','maxlength="150" placeholder="Servis mandiri"')}
 <fieldset class="fieldgroup"><legend>Komponen dan tindakan</legend><div class="stack slim">
 <div class="hint">Hanya tindakan <b>Ganti</b> yang memperbarui umur komponen. Centang komponen yang dikerjakan, lalu pilih tindakannya.</div>
 <div>${parts.map(c=>`<div class="itempick"><label class="row"><input type="checkbox" name="item" value="${c.id}" ${selected===c.id?'checked':''}>${esc(c.name)}</label><select class="smallSelect" aria-label="Tindakan untuk ${esc(c.name)}" name="act_${c.id}">${opts(actions,'replace')}</select></div>`).join('')}</div></div></fieldset>
 ${field('Total biaya (Rp)','cost','0','type="number" min="0" max="999999999999" inputmode="numeric" required')}
 <label class="field">Catatan (opsional)<textarea name="notes" rows="2" maxlength="1000" placeholder="Merek suku cadang, keterangan mekanik…"></textarea></label>
 <div class="warn" role="alert"></div>${submit(partner?'Tandai selesai':'Simpan servis')}</form>`,true);
 onForm(async (d,f)=>{
 const ids=new FormData(f).getAll('item'),warning=f.querySelector('.warn');
 if(!ids.length){warning.textContent='Pilih setidaknya satu komponen yang diservis.';return false}
 if(partner&&(merchant.session!==session||expired(session)||session.status!=='connected')){
   closeModal();render();toast('Sesi sudah berakhir.');return;
 }
 const items=ids.map(id=>({vehicleComponentId:id,action:d['act_'+id]}));
 const body={serviceDate:d.date,odometerAtService:+d.odo,totalCost:+d.cost,
    workshopNameSnapshot:partner?undefined:d.shop.trim()||undefined,items,notes:d.notes.trim()||undefined};
 if(partner){
   await api(merchantPath(session)+'/complete','POST',body,key(body));
   session.status='completed';merchant.vehicle=null;merchant.customers=null;
   await finish('Servis terverifikasi. Sesi ditutup.');
 }else{
   await api(vehiclePath('/service-records',v.id),'POST',body,key(body));
   serviceYear='all';await finish('Servis berhasil disimpan');
 }
 });
}
const selectedRecords=()=>vehicle().records.filter(r=>serviceYear==='all'||r.date.slice(0,4)===serviceYear);
function serviceStats(){
 const records=selectedRecords();
 return {total:records.reduce((s,r)=>s+r.cost,0),count:records.length};
}
async function loadCost(){
 const v=vehicle(),year=serviceYear==='all'?today().slice(0,4):serviceYear;
 const amount=document.querySelector('#costRate');
 if(!amount)return;
 try{
   const report=await api(vehiclePath('/analytics/cost?year='+year,v.id));
   if(!amount.isConnected)return;
   amount.textContent=report.costPerKm===null?'—':money(report.costPerKm);
   document.querySelector('#costHint').textContent=`Biaya per km untuk tahun ${year} memakai total biaya ${money(report.totalCost)} dan jarak bersih ${num(report.distanceKm)} km.${report.distanceKm<=0?' Belum ada jarak positif yang tercatat.':''}`;
 }catch(error){
   if(!amount.isConnected)return;
   amount.textContent='—';document.querySelector('#costHint').textContent=error.message;
 }
}
function metric(label,value,ic,sub=''){return `<div class="card metric"><div class="row muted small">${icon(ic,18)}${label}</div><div class="big">${value}</div>${sub?`<div class="meta">${sub}</div>`:''}</div>`}
function itemName(r){return r.items.map(i=>actions[i.action]+' '+i.name).join(', ')}
function servicePage(){
 const v=vehicle(),years=[...new Set([today().slice(0,4),...v.records.map(r=>r.date.slice(0,4))])].sort().reverse(),s=serviceStats();
 return `<div class="pagehead"><h1>Servis</h1><div class="row">${isPro()?btn('Unduh PDF','bookPDF()','download','secondary'):''}${btn('Catat Servis','serviceForm()','plus')}</div></div>
 <div class="stack"><div class="grid3 metrics">${metric('Total biaya',money(s.total),'wrench')+metric('Biaya per km · '+(serviceYear==='all'?today().slice(0,4):serviceYear),isPro()?'<span id="costRate">…</span>':'Pro','gauge')+metric('Jumlah servis',num(s.count),'calendar')}</div>
 <section class="card"><div class="cardhead"><h2>Riwayat Servis</h2><select class="smallSelect" onchange="serviceYear=this.value;render()" aria-label="Tahun servis">${option('all','Semua tahun',serviceYear)}${years.map(y=>option(y,y,serviceYear)).join('')}</select></div>
 ${selectedRecords().map(r=>`<button class="listrow recordRow" onclick="recordDetail('${r.id}')">${tile('wrench')}<div class="grow"><div class="rowname">${esc(r.shop)} ${r.verified?'<span class="accent" title="Servis mitra">'+icon('shield',16)+'</span>':''}</div><div class="meta">${fmtDate(r.date)} · ${num(r.odo)} km</div><div class="meta">${esc(itemName(r))}</div></div><b class="money">${money(r.cost)}</b>${end}</button>`).join('')||empty('Belum ada catatan servis pada periode ini.')}</section>
 <div class="hint" id="costHint">${isPro()?'Menghitung biaya per km…':'Analitik biaya per km dan unduhan buku servis PDF tersedia untuk paket Pro.'}</div></div>`
}
function recordDetail(id){
 const v=vehicle(),r=v.records.find(r=>r.id===id);
 modal('Detail servis',`<div class="stack receipt"><div class="between wrap"><h3>${esc(r.shop)}</h3>${r.verified?`<span class="badge">${icon('shield',15)}Mitra terverifikasi</span>`:''}</div>
 <div class="meta">${fmtDate(r.date)} · ${num(r.odo)} km · ${esc(v.name)}</div><div>${r.items.map(i=>kv(esc(i.name),actions[i.action])).join('')}${kv('Total',money(r.cost))}</div>
 ${r.notes?`<p class="hint wrap">${esc(r.notes)}</p>`:''}
 ${btn('Hapus catatan',`deleteService('${id}')`,'trash','danger')}</div>`)
}
function deleteService(id){
 const v=vehicle();
 ask('Hapus catatan servis?','Biaya dan umur komponen akan dihitung ulang. Odometer tidak berubah.',async()=>{
   await api(vehiclePath('/service-records/'+id,v.id),'DELETE');
   await finish('Catatan dihapus');
 });
}
async function bookPDF(){
 try{
   const blob=await api(vehiclePath('/service-records/export-pdf'),'GET',undefined,null,true);
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='Motiva-Servis-'+today()+'.pdf';
   document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
 }catch(err){explain(err)}
}
