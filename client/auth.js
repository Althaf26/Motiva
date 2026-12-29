
let releaseDevices=()=>{};
function showLoginFrame(content=''){
  document.title='Motiva — Masuk';
  $('header').innerHTML=`<div class="container brandbar"><div class="brand">${logo}</div></div>`;
  $('footer').innerHTML='';
  $('main').innerHTML=`<div class="card stack loginForm"><div class="entryArt"><div class="brand">${logo}</div><img src="${images.nmax}" alt=""></div>${content}</div>`;
}
function loginScreen(channel='email',message=''){
  const wa=channel==='whatsapp';
  showLoginFrame(`<h1>Masuk ke Motiva</h1>
    <form class="stack" id="otpStart">
      <label class="field">${wa?'Nomor WhatsApp':'Alamat email'}
        <input type="${wa?'tel':'email'}" autocomplete="${wa?'tel':'email'}" name="destination" maxlength="${wa?25:255}" required placeholder="${wa?'+62…':'nama@domain.id'}"></label>
      <p class="meta">Kami akan mengirim kode sekali pakai. Akun baru dibuat setelah kode berhasil diverifikasi.</p>
      <div class="warn" role="alert">${esc(message)}</div>
      ${submit('Kirim kode OTP','shield')}
      ${btn(wa?'Gunakan email':'Gunakan WhatsApp',wa?"loginScreen('email')":"loginScreen('whatsapp')",'','secondary')}
    </form>
    ${config.googleClientId?'<div class="center" id="googleLogin"></div>':''}`);
  onForm(async d=>{
    const challenge=await request('/auth/otp/request','POST',{channel,destination:d.destination.trim()},null,false,false);
    otpEntry(challenge,channel,d.destination.trim());
  },'#otpStart');
  if(config.googleClientId)googleEntry();
}
function otpEntry(challenge,channel,destination){
  showLoginFrame(`<h2>Masukkan kode OTP</h2>
    <div class="muted wrap">Kode untuk ${esc(destination)} berlaku selama ${num(Math.ceil(challenge.expiresIn/60))} menit.</div>
    ${challenge.devCode?`<div class="hint">Lingkungan pengembangan lokal · Kode uji <b>${esc(challenge.devCode)}</b></div>`:''}
    <form class="stack" id="otpEntry">
      ${field('Kode OTP','code','','inputmode="numeric" autocomplete="one-time-code" required maxlength="6" pattern="[0-9]{6}"')}
      ${field('Nama untuk akun baru (opsional)','name','','maxlength="120" autocomplete="name"')}
      <div role="alert" class="warn"></div>
      ${submit('Verifikasi dan masuk','shield')}
      ${link('Kembali ke halaman masuk',`loginScreen('${channel}')`)}
    </form>`);
  onForm(async d=>{
    const result=await request('/auth/otp/verify','POST',{challengeId:challenge.challengeId,code:d.code,name:d.name.trim()||undefined},null,false,false);
    await establish(result);
  },'#otpEntry');
}
function googleEntry(){
  const slot=$('#googleLogin');
  function setup(){
    if(!slot?.isConnected||!window.google?.accounts?.id)return;
    google.accounts.id.initialize({
      client_id:config.googleClientId,
      callback:async ({credential})=>{
        if(!slot.isConnected)return;
        try{await establish(await request('/auth/google','POST',{idToken:credential},null,false,false))}
        catch(e){explain(e)}
      }
    });
    google.accounts.id.renderButton(slot,{theme:'filled_black',size:'large',locale:'id',type:'standard'});
  }
  if(window.google?.accounts?.id)return setup();
  let script=$('#googleScript');
  if(!script){
    script=document.createElement('script');script.src='https://accounts.google.com/gsi/client';
    script.async=true;script.id='googleScript';document.head.appendChild(script);
  }
  script.addEventListener('load',setup,{once:true});
  script.addEventListener('error',()=>{slot.textContent='Masuk dengan Google tidak tersedia. Gunakan OTP.'},{once:true});
}
async function establish(result){
  accessToken=result.accessToken;
  showLoginFrame('<p role="status">Membuka garasi…</p>');
  await reloadData();
}
async function logout(){
  try{
    if(refreshing)await refreshing;
    const reg=await navigator.serviceWorker?.getRegistration().catch(()=>null);
    const sub=await reg?.pushManager?.getSubscription().catch(()=>null);
    if(sub){
      await api('/me/push-subscriptions','DELETE',{endpoint:sub.endpoint}).catch(()=>{});
      await sub.unsubscribe().catch(()=>{});
    }
    await request('/auth/logout','POST',{});
    window.google?.accounts?.id?.disableAutoSelect();
    clearAccount();
  }catch(e){explain(e)}
}
function prefs(){
  const u=db.user;
  const labels={web_push:'Web Push',email:u.email?'Email':'Email · belum terhubung',whatsapp:u.phoneWa?'WhatsApp':'WhatsApp · belum terhubung'};
  const canPush=!!config.vapidPublicKey && 'serviceWorker'in navigator&&'PushManager'in window&&'Notification'in window;
  const rows=Object.entries(labels).map(([k,n])=>{
    const disabled=(k==='email'&&!u.email)||(k==='whatsapp'&&!u.phoneWa);
    const markup=toggle(k,n,u.notificationChannels.includes(k));
    return disabled?markup.replace('<input ','<input disabled '):markup;
  });
  modal('Pengaturan notifikasi',`<form class="stack"><p class="muted">Pilih saluran pengingat perawatan pukul 08.00 WIB.</p>
    <div>${rows.join('')}</div>
    <div class="hint">${canPush?'Aktifkan Web Push pada perangkat yang ingin menerima pengingat.':'Langganan Web Push belum tersedia pada perangkat atau server ini.'}</div>
    ${canPush?btn('Aktifkan di perangkat ini','subscribePush()','bell','secondary'):''}
    <div class="warn" role="alert"></div>${submit('Simpan preferensi')}</form>`);
  onForm(async d=>{
    const channels=Object.keys(labels).filter(k=>d[k]);
    await api('/me/preferences','PATCH',{notificationChannels:channels});
    await finish('Preferensi notifikasi disimpan');
  });
}
async function subscribePush(){
  try{
    const permission=await Notification.requestPermission();
    if(permission!=='granted')throw new Error('Notifikasi belum diizinkan pada peramban ini.');
    const reg=await navigator.serviceWorker.getRegistration();
    if(!reg?.active)throw new Error('Layanan latar belum aktif. Coba muat ulang.');
    const encoded=config.vapidPublicKey.replace(/-/g,'+').replace(/_/g,'/');
    const applicationServerKey=Uint8Array.from(atob(encoded),s=>s.charCodeAt(0));
    const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});
    await api('/me/push-subscriptions','POST',sub.toJSON());
    const field=$('input[name=web_push]');if(!field)return;
    field.checked=true;
    $('#dialog .hint').textContent='Perangkat terdaftar. Simpan preferensi untuk mengaktifkan pengingat.';
  }catch(e){explain(e)}
}
async function boot(){
  if('serviceWorker'in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  showLoginFrame('<p role="status">Menghubungkan ke garasi…</p>');
  config=await request('/config','GET',undefined,null,false,false).catch(()=>({}));
  try{await refreshToken();await reloadData()}
  catch(e){
    if(e.status===401)return loginScreen();
    showLoginFrame(`<p role="alert" class="warn">${esc(e.message)}</p>${btn('Coba lagi','boot()','history')}${btn('Buka halaman masuk','loginScreen()','','secondary')}`);
  }
}

