
const $=s=>document.querySelector(s), $$=s=>Array.from(document.querySelectorAll(s));
const esc=t=>String(t??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const odoLabel=n=>n==null?"Belum diketahui":num(n)+" km";
const num=(n,d=2)=>Number(n).toLocaleString('id-ID',{maximumFractionDigits:d}), money=n=>'Rp'+num(n,0);
const uid=()=>crypto.randomUUID();
const DAY=86400000, today=()=>new Date(Date.now()+7*3600000).toISOString().slice(0,10);
const shift=(s,d)=>new Date(Date.parse(s)+d*DAY).toISOString().slice(0,10), ago=d=>shift(today(),-d), days=(a,b=today())=>Math.round((Date.parse(b)-Date.parse(a))/DAY);
const fmtDate=(d,year=true)=>new Date(d+'T12:00:00').toLocaleDateString('id-ID',{day:'numeric',month:'short',year:year?'numeric':undefined});
const presets={matic_cvt:'Matic CVT',bebek_semi:'Bebek',sport_manual:'Sport Manual',electric:'Listrik'};
const zones={engine:'Mesin',cooling_intake:'Pendingin & udara',fluids_battery:'Cairan & aki',wheels_brakes:'Roda & rem',transmission:'Transmisi',fuel:'Bahan bakar'};
const actions={replace:'Ganti',inspect:'Periksa',clean:'Bersihkan',adjust:'Setel'};
const channelNames={web_push:'Web Push',whatsapp:'WhatsApp',email:'Email'};
const states={red:'Jatuh tempo atau terlewat',yellow:'Mendekati jadwal',green:'Sesuai jadwal',unknown:'Belum diketahui'};

const toDay = date => (date || '').slice(0,10);
const localDay = date => new Date(Date.parse(date)+7*3600000).toISOString().slice(0,10);
const partIcons = {
  engine_oil:'oil', front_brake_pads:'disc', air_filter:'filter', battery:'battery',
  v_belt:'belt', coolant:'drop', rear_tire:'tire', fuel_filter:'fuel', spark_plug:'bolt',
  front_tire:'tire', brake_fluid:'drop', rear_brake_pads:'disc', chain:'belt',
  drive_motor:'bolt', traction_battery:'battery', cooling_fan:'filter', drive_belt:'belt'
};
// Read-only view models. Service ages, wear and health come only from the API.
function componentView(c) {
  const m=c.maintenance;
  const colors={overdue:'red',due:'red',soon:'yellow',unknown:'unknown',scheduled:'green'};
  return {
    id:c.id, name:c.customName, ic:partIcons[c.template?.code] || 'wrench',
    z:c.zoneKey, active:c.isActive!==false, desc:c.template?.educationDesc,
    symptoms:c.template?.wearSymptoms, at:c.lastServiceOdo, date:toDay(c.lastServiceDate),
    km:c.kmInterval, interval:c.dayInterval, kmPct:c.lifeKmPct, timePct:c.lifeTimePct,
    maintenance:m, hasReplacement:c.hasReplacement,
    eff:m?m.effectiveLifePct:c.effectiveLifePct, status:m?colors[m.status]:c.healthStatus, dueDate:toDay(c.estimatedDueDate),
    due:c.estimatedDays, leftKm:c.remainingKm, leftDays:c.remainingDays
  };
}
function vehicleView(v) {
  return {
    id:v.id, name:v.nickname||[v.brand,v.model].join(' '), brand:v.brand, model:v.model, year:v.year||'',
    plate:v.plateNumber||'', type:v.transmissionType, pic:v.setupSnapshot?'neutral':v.transmissionType==='sport_manual'?'cbr':'nmax',
    odo:v.currentOdometer, estimateLocked:v.estimateLocked, daily:v.dailyAvgKm, auto:v.autoEstimateEnabled, week:v.autoEstimateDays,
    primary:v.isPrimary, restoredAt:v.restoredAt,attention:v.attention||[],components:[], records:[], trips:[], logs:[]
  };
}
function recordView(r) {
  return {
    id:r.id, date:toDay(r.serviceDate), odo:r.odometerAtService,
    shop:r.workshopNameSnapshot||'Servis mandiri', verified:r.isVerifiedPartner, cost:r.totalCost,
    items:r.items.map(i=>({name:i.componentNameSnapshot, action:i.action, id:i.vehicleComponentId})),
    notes:r.notes
  };
}
function tripView(t) {
  return {
    id:t.id, title:t.title, date:localDay(t.endedAt), km:t.distanceKm, minutes:t.durationSec/60,
    wear:t.wearSnapshotJson, route:t.routeGeojson
  };
}
const blankState=()=>({vehicles:[],active:null,user:null,seen:'',session:null});
let db=blankState(),config={},accessToken='',refreshing=null,sequence=0;
const sessionEventKey='motiva.session.change';
let sessionVersion=0, sessionMarker=readSessionMarker();
const sessionChannel=typeof BroadcastChannel==='function'?new BroadcastChannel(sessionEventKey):null;
let vehicleChannel=null, vehicleChannelAccount=null;
function watchVehicleChanges(accountId){
  if(vehicleChannelAccount===accountId)return;
  vehicleChannel?.close();
  vehicleChannel=null;
  vehicleChannelAccount=accountId;
  if(!accountId||typeof BroadcastChannel!=='function')return;
  vehicleChannel=new BroadcastChannel('motiva.vehicles.'+accountId);
  vehicleChannel.onmessage=({data})=>{
    if(db.user?.id!==accountId||!accessToken||typeof data?.id!=='string')return;
    if(data.id===db.active)closeModal();
    void reloadData();
  };
}
function readSessionMarker(){
  try{return localStorage.getItem(sessionEventKey)}catch{return null}
}
function sessionBlocked(){
  return sessionMarker?.startsWith('logout:')||sessionMarker?.startsWith('confirmed:');
}
function withSessionLock(task){
  return navigator.locks?navigator.locks.request('motiva-refresh',task):task();
}
function publishSessionMarker(kind,id=crypto.randomUUID()){
  sessionMarker=kind+':'+id;sessionVersion++;
  try{localStorage.setItem(sessionEventKey,sessionMarker)}catch{}
  sessionChannel?.postMessage(sessionMarker);
}
function receiveSessionMarker(marker=readSessionMarker()){
  if(marker===sessionMarker)return;
  sessionMarker=marker;sessionVersion++;
  pendingLegacyLogout=null;
  clearAccount();
  if(marker?.startsWith('logout:'))loginScreen('email','Pencabutan sesi belum terkonfirmasi.');
  if(marker?.startsWith('login:'))void boot();
}
window.addEventListener('storage',e=>{if(e.key===sessionEventKey||e.key===null)receiveSessionMarker()});
sessionChannel?.addEventListener('message',e=>{
  if(typeof e.data==='string')receiveSessionMarker(readSessionMarker()??e.data);
});
document.addEventListener('visibilitychange',()=>{
  if(document.visibilityState==='visible')receiveSessionMarker();
});
window.addEventListener('pageshow',e=>{if(e.persisted)receiveSessionMarker()});
const vehicle=()=>db.vehicles.find(v=>v.id===db.active);
const ranked=(v=vehicle())=>(v?.components||[]).filter(c=>c.active);
const part=(id,v=vehicle())=>v.components.find(c=>c.id===id);
const isPartner=()=>db.user?.role==='workshop_admin';
const isPro=()=>db.user?.subscriptionTier==='pro' && (!db.user.subscriptionExpiresAt || Date.parse(db.user.subscriptionExpiresAt)>Date.now());
const vehiclePath=(suffix='',id=db.active)=>'/vehicles/'+encodeURIComponent(id)+suffix;
function explain(error) {
  const msg=error?.message||'Permintaan gagal. Silakan coba lagi.';
  const form=dlg.open?dlg:$('.loginForm');
  if(!form){toast(msg);return}
  let warning=form.querySelector('.warn');
  if(!warning){
    warning=document.createElement('div');warning.className='warn';warning.setAttribute('role','alert');
    (form.querySelector('.modalbody')||form).append(warning);
  }
  warning.textContent=msg;
  warning.scrollIntoView({block:'nearest'});
}
async function request(path,method='GET',body,key,binary=false,authenticated=true,token=accessToken) {
  const headers={Accept:binary?'application/pdf':'application/json'};
  if(body!==undefined) headers['Content-Type']='application/json';
  if(authenticated && token)headers.Authorization='Bearer '+token;
  if(key)headers['Idempotency-Key']=key;
  const abort=new AbortController(), timer=setTimeout(()=>abort.abort(),45000);
  let res;
  try{
    res=await fetch('/api/v1'+path,{
      method,credentials:path==='/auth/session/revoke'?'omit':'same-origin',mode:'same-origin',cache:'no-store',redirect:'error',
      body:body===undefined?undefined:JSON.stringify(body),headers,signal:abort.signal
    });
  }catch{
    throw new Error('Koneksi ke Motiva terputus. Periksa jaringan dan coba lagi.');
  }finally{clearTimeout(timer)}
  if(res.ok && binary && res.headers.get('Content-Type')?.includes('application/pdf'))return res.blob();
  const payload=await res.json().catch(()=>null);
  if(!res.ok||!payload?.success){
    const msg=payload?.error?.message||'Layanan Motiva belum dapat diakses.';
    throw Object.assign(new Error(msg),{status:res.status,code:payload?.error?.code});
  }
  return payload.data;
}
async function refreshToken() {
  if(!refreshing){
    const version=sessionVersion;
    const rotate=async()=>{
      const latest=readSessionMarker();
      if(latest&&latest!==sessionMarker)receiveSessionMarker(latest);
      if(version!==sessionVersion||sessionBlocked())throw sessionChanged();
      const result=await request('/auth/refresh','POST',{},null,false,false);
      if(version!==sessionVersion)throw sessionChanged();
      if(db.user && db.user.id!==result.user.id)throw Object.assign(new Error('Akun telah berubah. Masuk kembali.'),{status:401});
      accessToken=result.accessToken;
    };
    // The browser refresh cookie is shared by tabs. Serialize its rotation as well as local retries.
    refreshing=withSessionLock(rotate).finally(()=>{refreshing=null});
  }
  return refreshing;
}
function sessionChanged(){return Object.assign(new Error('Sesi telah berubah.'),{status:401})}
async function api(path,method='GET',body,key,binary=false) {
  const original=accessToken, owner=db.user?.id, version=sessionVersion;
  const send=async()=>{
    const result=await request(path,method,body,key,binary);
    if(version!==sessionVersion)throw sessionChanged();
    return result;
  };
  try {
    if(!original)throw Object.assign(new Error('Masuk kembali untuk melanjutkan.'),{status:401});
    return await send();
  }catch(e){
    if(e.status!==401)throw e;
    try{
      if(version!==sessionVersion||owner!==db.user?.id||!original||!accessToken)throw e;
      if(original===accessToken)await refreshToken();
      return await send();
    }catch(refreshError){
      if(version===sessionVersion&&refreshError.status===401)clearAccount();
      throw refreshError;
    }
  }
}
async function fetchDashboard(id) {
  const info=await api(vehiclePath('/dashboard',id));
  const v=vehicleView(info.vehicle);
  v.components=info.components.map(componentView);
  v.summary=info.maintenanceSummary;
  v.activities=info.activities;
  v.latestService=info.lastService;
  v.reading=info.odometer;
  v.estimated=info.vehicle.isOdometerEstimated;
  v.pendingHistory=new Set(['logs','records','trips']);
  if(!v.summary)await Promise.all([...v.pendingHistory].map(key=>loadHistory(v,key)));
  return v;
}
const histories={
  logs:['/odometer/logs',l=>({date:localDay(l.loggedAt),odo:l.odometerValue,delta:l.deltaKm,source:l.source})],
  records:['/service-records',recordView],
  trips:['/trips',tripView]
};
async function loadHistory(v,key) {
  const [suffix,convert]=histories[key];
  const rows=await api(vehiclePath(suffix,v.id));
  v[key]=rows.map(convert);
  v.pendingHistory.delete(key);
}
async function showHistory(v,key,display) {
  const ownerPage=page;
  try{
    await loadHistory(v,key);
    if(vehicle()===v&&page===ownerPage)display();
  }catch(error){
    if(vehicle()!==v||page!==ownerPage)return;
    if(key==='logs')explain(error);
    else $('main').innerHTML=empty(esc(error.message))+btn('Coba lagi','render()');
  }
}
async function syncData() {
  const current=++sequence;
  const [user,rows]=await Promise.all([api('/me'),api('/vehicles?attention=true')]);
  if(current!==sequence)return false;
  const vehicles=rows.map(vehicleView), active=vehicles.find(v=>v.primary)||vehicles.find(v=>!v.restoredAt);
  if(active){
    Object.assign(active,await fetchDashboard(active.id));
    const key={service:'records',trips:'trips'}[page];
    if(active.pendingHistory.has(key))await loadHistory(active,key);
  }
  if(current!==sequence)return false;
  Object.assign(db,{user,vehicles,active:active?.id||null});
  watchVehicleChanges(user.role==='rider'?user.id:null);
  if(user.role==='workshop_admin'&&!loc()&&(!active||location.pathname==='/workshop'))page='portal';
  render();
  openReminderLink();
  return true;
}
async function reloadData(){
  try{return await syncData()}
  catch(err){
    if(!accessToken)return false;
    if(!db.user){
      $('main').innerHTML=`<section class="card stack"><p>${esc(err.message)}</p>${btn('Muat ulang','reloadData()','history')}${btn('Keluar','logout()','','secondary')}</section>`;
    } else explain(err);
    return false;
  }
}
async function finish(message,target=''){
  closeModal();
  filter='all';zone='';
  if(target){page=target;history.replaceState(null,'','#'+target);window.scrollTo(0,0)}
  if(await reloadData())toast(message);
  else if(accessToken)toast('Perubahan tersimpan. Muat ulang untuk melihat data terkini.');
}
function clearAccount(){
  sequence++;accessToken='';watchVehicleChanges(null);closeModal();resetWorkshops();
  db=blankState();page='home';filter='all';zone='';serviceYear='all';history.replaceState(null,'',location.pathname);
  loginScreen();
}
function submitOnce(fn) {
  let pending=false;
  return async function(e){
    if(pending)return;
    pending=true;
    const b=this instanceof HTMLButtonElement?this:null;if(b)b.disabled=true;
    try{await fn(e)}catch(error){explain(error)}finally{pending=false;if(b)b.disabled=false}
  }
}
function onForm(fn,selector='#dialog form'){
  const f=$(selector);if(!f)return;
  f.onsubmit=async event=>{
    event.preventDefault();
    if(!f.isConnected||f.dataset.busy||!f.reportValidity())return;
    for(const el of f.querySelectorAll('input[required]')){
      if(el.type==='text'&&!el.value.trim()){
        el.setCustomValidity('Isi bagian ini.');el.oninput=()=>el.setCustomValidity('');el.reportValidity();return;
      }
    }
    const warning=f.querySelector('.warn');if(warning)warning.textContent='';
    f.dataset.busy='1';const submitEl=f.querySelector('[type=submit]');if(submitEl)submitEl.disabled=true;
    try{await fn(Object.fromEntries(new FormData(f)),f)}
    catch(error){explain(error)}
    finally{delete f.dataset.busy;if(submitEl)submitEl.disabled=false}
  };
}
// A retry after a network timeout must reuse the same key for a given request body.
function operationKey() {
  let previous,key;
  return body=>{const serialized=JSON.stringify(body);if(serialized!==previous){key=uid();previous=serialized}return key};
}

